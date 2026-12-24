//! A shared board: a map of keys to JSON values, last write wins, in the order the server sees
//! the writes. The server never looks inside a value; the page checks each one before drawing it.

use serde_json::value::RawValue;
use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::mpsc;

pub type Doc = BTreeMap<String, Box<RawValue>>;

pub const MAX_PEERS: usize = 24;
const MAX_KEYS: usize = 8_000;
const MAX_KEY_LEN: usize = 80;
const MAX_VALUE_LEN: usize = 256 * 1024;
const MAX_DOC_BYTES: usize = 8 * 1024 * 1024;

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
    pub touched: Instant,
}

#[derive(Debug, PartialEq)]
pub enum SetError {
    BadKey,
    Full,
}

impl Room {
    pub fn new(doc: Doc) -> Self {
        let bytes = doc.iter().map(|(k, v)| k.len() + v.get().len()).sum();
        Room { doc, bytes, peers: Vec::new(), dirty: false, touched: Instant::now() }
    }

    /// Applies a batch whole or not at all. A null value deletes its key.
    pub fn set(&mut self, batch: &Doc) -> Result<(), SetError> {
        let (mut bytes, mut keys) = (self.bytes, self.doc.len());
        for (k, v) in batch {
            let good = !k.is_empty()
                && k.len() <= MAX_KEY_LEN
                && k.bytes().all(|b| b.is_ascii_graphic() || b == b' ');
            if !good {
                return Err(SetError::BadKey);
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
        self.touched = Instant::now();
        Ok(())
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
        r.set(&doc(r#"{"a":1,"b":{"x":2}}"#)).unwrap();
        r.set(&doc(r#"{"a":3,"b":null,"never":null}"#)).unwrap();
        assert_eq!(serde_json::to_string(&r.doc).unwrap(), r#"{"a":3}"#);
        assert_eq!(r.bytes, 2);
    }

    #[test]
    fn a_bad_batch_changes_nothing() {
        let mut r = Room::new(doc(r#"{"a":1}"#));
        assert_eq!(r.set(&doc(r#"{"a":2,"":1}"#)), Err(SetError::BadKey));
        assert_eq!(r.set(&doc("{\"a\":2,\"b\\n\":1}")), Err(SetError::BadKey));
        assert_eq!(serde_json::to_string(&r.doc).unwrap(), r#"{"a":1}"#);
    }

    #[test]
    fn a_full_board_refuses_more_but_can_be_cleared() {
        let mut r = Room::new(Doc::new());
        let big = format!("\"{}\"", "x".repeat(250_000));
        let mut n = 0;
        while r.set(&doc(&format!("{{\"k{n}\":{big}}}"))).is_ok() {
            n += 1;
            assert!(n < 100);
        }
        assert!(r.bytes <= MAX_DOC_BYTES);
        r.set(&doc(r#"{"k0":null}"#)).unwrap();
        r.set(&doc(&format!("{{\"k0\":{big}}}"))).unwrap();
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
