//! The shared Routebook: a map of keys to JSON values, last write wins, in the order the server sees
//! the writes. The server never looks inside a value; the page checks each one before drawing it.
//!
//! Keys say which plan they belong to, which is all the server needs to know to lock one:
//!   P/<plan>           the plan's name         Q/<plan>.<step>    a step's name, order and time
//!   K/<plan>           there when it's locked  <plan>.<step>/...  what is drawn on that step

use serde_json::value::RawValue;
use std::collections::BTreeMap;
use std::sync::Arc;
use tokio::sync::mpsc;

pub type Doc = BTreeMap<String, Box<RawValue>>;

pub const MAX_PEERS: usize = 60;
const MAX_KEYS: usize = 20_000;
const MAX_KEY_LEN: usize = 80;
const MAX_VALUE_LEN: usize = 256 * 1024;
const MAX_DOC_BYTES: usize = 16 * 1024 * 1024;

pub struct Peer {
    pub id: u32,
    pub name: String,
    pub color: usize,
    pub tx: mpsc::Sender<Arc<str>>,
}

pub struct Room {
    pub doc: Doc,
    pub bytes: usize,
    pub peers: Vec<Peer>,
    pub dirty: bool,
}

#[derive(Debug, PartialEq)]
pub enum SetError {
    BadKey,
    Full,
    Locked,
}

/// The plan a key belongs to, or None for a key that means nothing here.
pub fn plan_of(key: &str) -> Option<&str> {
    let (head, rest) = key.split_once('/')?;
    let place = if matches!(head, "P" | "Q" | "K") { rest } else { head };
    let plan = place.split('.').next().unwrap_or_default();
    let good = (1..=16).contains(&plan.len()) && plan.bytes().all(|b| b.is_ascii_alphanumeric());
    good.then_some(plan)
}

/// Boards from before there were plans: everything on them goes on the first step of the first plan.
pub fn upgrade(doc: Doc) -> Doc {
    doc.into_iter().map(|(k, v)| if k.contains('/') { (k, v) } else { (format!("main.1/{k}"), v) }).collect()
}

impl Room {
    pub fn new(doc: Doc) -> Self {
        let bytes = doc.iter().map(|(k, v)| k.len() + v.get().len()).sum();
        Room { doc, bytes, peers: Vec::new(), dirty: false }
    }

    /// Applies a batch whole or not at all. A null value deletes its key.
    pub fn set(&mut self, batch: &Doc, owner: bool) -> Result<(), SetError> {
        let (mut bytes, mut keys) = (self.bytes, self.doc.len());
        for (k, v) in batch {
            let good = !k.is_empty()
                && k.len() <= MAX_KEY_LEN
                && k.bytes().all(|b| b.is_ascii_graphic() || b == b' ');
            let Some(plan) = plan_of(k).filter(|_| good) else { return Err(SetError::BadKey) };
            if !owner && (k.starts_with("K/") || self.doc.contains_key(&format!("K/{plan}"))) {
                return Err(SetError::Locked);
            }
            if v.get().len() > MAX_VALUE_LEN {
                return Err(SetError::Full);
            }
            if let Some(old) = self.doc.get(k) {
                bytes -= k.len() + old.get().len();
                keys -= 1;
            }
            if v.get() != "null" {
                bytes += k.len() + v.get().len();
                keys += 1;
            }
        }
        // A full board still takes changes that make it smaller.
        if (bytes > MAX_DOC_BYTES && bytes > self.bytes) || (keys > MAX_KEYS && keys > self.doc.len()) {
            return Err(SetError::Full);
        }
        for (k, v) in batch {
            if v.get() == "null" {
                self.doc.remove(k);
            } else {
                self.doc.insert(k.clone(), v.clone());
            }
        }
        self.bytes = bytes;
        self.dirty = true;
        Ok(())
    }

    /// What to set to turn this board into `then`.
    pub fn changes_to(&self, then: &Doc) -> Doc {
        let gone = self.doc.keys().filter(|k| !then.contains_key(*k));
        let mut batch: Doc = gone.map(|k| (k.clone(), RawValue::from_string("null".into()).expect("json"))).collect();
        batch.extend(then.iter().filter(|(k, v)| self.doc.get(*k).is_none_or(|o| o.get() != v.get())).map(|(k, v)| (k.clone(), v.clone())));
        batch
    }

    /// The first color nobody here is using.
    pub fn free_color(&self) -> usize {
        (0..).find(|c| self.peers.iter().all(|p| p.color != *c)).unwrap_or(0)
    }

    /// Sends to everyone but `from`. Cursors may be dropped for a slow connection; a slow
    /// connection that would miss a change is let go instead, and gets the whole board when it
    /// comes back.
    pub fn broadcast(&mut self, from: u32, msg: &Arc<str>, may_drop: bool) {
        self.peers.retain(|p| {
            if p.id == from {
                return true;
            }
            match p.tx.try_send(msg.clone()) {
                Ok(()) => true,
                Err(_) => may_drop,
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn doc(json: &str) -> Doc {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn last_write_wins_and_null_deletes() {
        let mut r = Room::new(Doc::new());
        r.set(&doc(r#"{"m.1/a":1,"m.1/b":{"x":2}}"#), false).unwrap();
        r.set(&doc(r#"{"m.1/a":3,"m.1/b":null,"m.1/c":null}"#), false).unwrap();
        assert_eq!(serde_json::to_string(&r.doc).unwrap(), r#"{"m.1/a":3}"#);
        assert_eq!(r.bytes, 6);
    }

    #[test]
    fn a_bad_batch_changes_nothing() {
        let mut r = Room::new(doc(r#"{"m.1/a":1}"#));
        for bad in [r#"{"m.1/a":2,"":1}"#, "{\"m.1/a\":2,\"m.1/b\\n\":1}", r#"{"m.1/a":2,"loose":1}"#, r#"{"m.1/a":2,"../x":1}"#] {
            assert_eq!(r.set(&doc(bad), true), Err(SetError::BadKey), "{bad}");
        }
        assert_eq!(serde_json::to_string(&r.doc).unwrap(), r#"{"m.1/a":1}"#);
    }

    #[test]
    fn only_the_owner_changes_a_locked_plan() {
        let mut r = Room::new(doc(r#"{"m.1/a":1,"x.1/a":1}"#));
        assert_eq!(r.set(&doc(r#"{"K/m":true}"#), false), Err(SetError::Locked));
        r.set(&doc(r#"{"K/m":true}"#), true).unwrap();
        for no in [r#"{"m.1/a":2}"#, r#"{"P/m":{"n":"x"}}"#, r#"{"Q/m.1":null}"#, r#"{"K/m":null}"#, r#"{"x.1/a":2,"m.2/a":2}"#] {
            assert_eq!(r.set(&doc(no), false), Err(SetError::Locked), "{no}");
        }
        r.set(&doc(r#"{"x.1/a":2}"#), false).unwrap();
        r.set(&doc(r#"{"m.1/a":2,"K/m":null}"#), true).unwrap();
        r.set(&doc(r#"{"m.1/a":3}"#), false).unwrap();
    }

    #[test]
    fn old_boards_become_the_first_plan() {
        let new = upgrade(doc(r#"{"s:abc":1,"f:Enemy Blue Walker":true,"P/x":{}}"#));
        assert_eq!(serde_json::to_string(&new).unwrap(), r#"{"P/x":{},"main.1/f:Enemy Blue Walker":true,"main.1/s:abc":1}"#);
    }

    #[test]
    fn changes_lead_from_one_board_to_another() {
        let mut r = Room::new(doc(r#"{"m.1/a":1,"m.1/b":2,"m.1/c":3}"#));
        let then = doc(r#"{"m.1/a":1,"m.1/b":9,"m.1/d":4}"#);
        let batch = r.changes_to(&then);
        assert_eq!(serde_json::to_string(&batch).unwrap(), r#"{"m.1/b":9,"m.1/c":null,"m.1/d":4}"#);
        r.set(&batch, true).unwrap();
        assert_eq!(serde_json::to_string(&r.doc).unwrap(), serde_json::to_string(&then).unwrap());
    }

    #[test]
    fn a_full_board_refuses_more_but_can_be_cleared() {
        let mut r = Room::new(Doc::new());
        let big = format!("\"{}\"", "x".repeat(250_000));
        let mut n = 0;
        while r.set(&doc(&format!("{{\"m.1/{n}\":{big}}}")), false).is_ok() {
            n += 1;
            assert!(n < 100);
        }
        assert!(r.bytes <= MAX_DOC_BYTES);
        r.set(&doc(r#"{"m.1/0":null}"#), false).unwrap();
        r.set(&doc(&format!("{{\"m.1/0\":{big}}}")), false).unwrap();
    }

    #[test]
    fn colors_are_reused() {
        let mut r = Room::new(Doc::new());
        let (tx, _rx) = mpsc::channel(1);
        for (id, color) in [(1, 0), (2, 2)] {
            r.peers.push(Peer { id, name: String::new(), color, tx: tx.clone() });
        }
        assert_eq!(r.free_color(), 1);
    }

    #[test]
    fn a_connection_too_slow_for_a_change_is_let_go() {
        let mut r = Room::new(Doc::new());
        let (tx, _rx) = mpsc::channel(1);
        r.peers.push(Peer { id: 1, name: String::new(), color: 0, tx });
        let msg: Arc<str> = "x".into();
        r.broadcast(9, &msg, false);
        r.broadcast(9, &msg, true);
        assert_eq!(r.peers.len(), 1);
        r.broadcast(9, &msg, false);
        assert_eq!(r.peers.len(), 0);
    }
}
