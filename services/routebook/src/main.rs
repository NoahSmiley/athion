//! The shared board of Quinn's Routebook (athion.me/routebook): one WebSocket per open page.
//!
//! No account: everyone who opens the page sees and changes the same plans. Because anyone can also
//! empty them, a copy is set aside every few minutes while they change (see `back_up`). Whoever has
//! the owner's key (ROUTEBOOK_OWNER; Quinn) can lock a plan and bring an earlier copy back.

mod room;

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use futures_util::{SinkExt, StreamExt};
use room::{upgrade as upgrade_doc, Doc, Peer, Room, SetError, MAX_PEERS};
use serde::{Deserialize, Serialize};
use serde_json::{json, value::RawValue};
use std::{
    collections::{HashMap, HashSet},
    path::PathBuf,
    sync::{
        atomic::{AtomicU32, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant, SystemTime},
};
use tokio::sync::mpsc;

const MAX_MESSAGE: usize = 512 * 1024;
const MAX_SOCKETS_PER_IP: usize = 24;
const COPY_EVERY: Duration = Duration::from_secs(180);
const KEEP_COPIES: usize = 200;
const KEEP_DAYS: usize = 60;
const SAVE_EVERY: Duration = Duration::from_secs(2);
const SILENT_FOR: Duration = Duration::from_secs(60);
const MESSAGES_PER_SECOND: f64 = 90.0;
const BURST: f64 = 300.0;
/// The page reloads itself when this isn't the version it was written for.
const VERSION: u32 = 2;

struct App {
    room: Mutex<Room>,
    /// Open connections per address.
    ips: Mutex<HashMap<String, usize>>,
    next_id: AtomicU32,
    dir: PathBuf,
    origins: Vec<String>,
    owner: String,
}

/// Every message from a page, told apart by `t`. A flat struct because serde can't pass raw JSON
/// values through a tagged enum.
#[derive(Deserialize)]
struct Wire {
    t: String,
    name: Option<String>,
    key: Option<String>,
    at: Option<u64>,
    n: Option<u64>,
    kv: Option<Doc>,
    d: Option<Box<RawValue>>,
}

enum In {
    Join { name: String, key: String },
    Set { n: u64, kv: Doc },
    /// Where this person is and what they are drawing; passed on, never kept.
    P { d: Box<RawValue> },
    Name { name: String },
    Ping,
    /// The owner's: which copies there are, what one holds, and putting one back.
    Copies,
    Peek { at: u64 },
    Restore { at: u64 },
}

fn parse(text: &str) -> Option<In> {
    let w: Wire = serde_json::from_str(text).ok()?;
    Some(match w.t.as_str() {
        "join" => In::Join { name: w.name.unwrap_or_default(), key: w.key.unwrap_or_default() },
        "set" => In::Set { n: w.n?, kv: w.kv? },
        "p" => In::P { d: w.d? },
        "name" => In::Name { name: w.name? },
        "ping" => In::Ping,
        "copies" => In::Copies,
        "peek" => In::Peek { at: w.at? },
        "restore" => In::Restore { at: w.at? },
        _ => return None,
    })
}

#[derive(Serialize)]
struct SetOut<'a> {
    t: &'static str,
    from: u32,
    kv: &'a Doc,
}

#[derive(Serialize)]
struct Peeked {
    t: &'static str,
    at: u64,
    doc: Option<Doc>,
}

#[derive(Serialize)]
struct PresenceOut<'a> {
    t: &'static str,
    from: u32,
    d: &'a RawValue,
}

#[derive(Serialize)]
struct Welcome<'a> {
    t: &'static str,
    v: u32,
    owner: bool,
    you: serde_json::Value,
    doc: &'a Doc,
    peers: Vec<serde_json::Value>,
}

fn card(p: &Peer) -> serde_json::Value {
    json!({ "id": p.id, "name": p.name, "color": p.color })
}

fn clean_name(name: &str) -> String {
    let name: String = name.chars().filter(|c| !c.is_control()).take(24).collect();
    let name = name.trim();
    if name.is_empty() { "Guest".into() } else { name.into() }
}

#[tokio::main]
async fn main() {
    let env = |k: &str, d: &str| std::env::var(k).unwrap_or_else(|_| d.into());
    let dir = PathBuf::from(env("ROUTEBOOK_DIR", "/var/lib/routebook"));
    std::fs::create_dir_all(&dir).expect("create the board folder");
    // A board that can't be read stops the start, rather than being replaced by an empty one.
    let doc = match std::fs::read_to_string(dir.join("board.json")) {
        Ok(text) => upgrade_doc(serde_json::from_str(&text).expect("read board.json")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Doc::new(),
        Err(e) => panic!("could not open board.json: {e}"),
    };
    let app = Arc::new(App {
        room: Mutex::new(Room::new(doc)),
        ips: Mutex::default(),
        next_id: AtomicU32::new(1),
        dir,
        origins: env("ROUTEBOOK_ORIGINS", "https://athion.me,https://www.athion.me")
            .split(',')
            .map(str::to_owned)
            .collect(),
        owner: env("ROUTEBOOK_OWNER", ""),
    });
    let keeper = app.clone();
    tokio::spawn(async move {
        let mut copied = Instant::now();
        loop {
            tokio::time::sleep(SAVE_EVERY).await;
            save(&keeper);
            if copied.elapsed() > COPY_EVERY {
                copied = Instant::now();
                if let Err(e) = back_up(&keeper.dir) {
                    eprintln!("could not set a copy aside: {e}");
                }
            }
        }
    });
    let addr = env("ROUTEBOOK_ADDR", "127.0.0.1:3002");
    let listener = tokio::net::TcpListener::bind(&addr).await.expect("bind");
    println!("routebook-live on {addr}");
    let router = Router::new()
        .route("/ws/routebook", get(upgrade))
        .route("/health", get(|| async { "ok" }))
        .with_state(app.clone());
    // Open sockets never finish by themselves, so stop at the signal instead of draining them.
    let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()).expect("signal");
    tokio::select! {
        r = axum::serve(listener, router) => r.expect("serve"),
        _ = term.recv() => {}
        _ = tokio::signal::ctrl_c() => {}
    }
    save(&app);
}

fn save(app: &App) {
    let text = {
        let mut room = app.room.lock().unwrap();
        if !room.dirty {
            return;
        }
        room.dirty = false;
        serde_json::to_string(&room.doc).expect("json")
    };
    let tmp = app.dir.join("board.tmp");
    if let Err(e) = std::fs::write(&tmp, text).and_then(|_| std::fs::rename(&tmp, app.dir.join("board.json"))) {
        eprintln!("could not save the board: {e}");
        app.room.lock().unwrap().dirty = true;
    }
}

/// When each copy was made.
fn copies(dir: &std::path::Path) -> std::io::Result<Vec<u64>> {
    Ok(std::fs::read_dir(dir.join("history"))?
        .flatten()
        .filter_map(|e| e.file_name().to_str()?.strip_suffix(".json")?.parse().ok())
        .collect())
}

fn copy(dir: &std::path::Path, at: u64) -> Option<Doc> {
    let text = std::fs::read_to_string(dir.join("history").join(format!("{at}.json"))).ok()?;
    Some(upgrade_doc(serde_json::from_str(&text).ok()?))
}

/// Copies the board to `history/<seconds>.json` if it changed since the last copy, then thins the
/// copies out: the newest 200, and one a day for 60 days.
fn back_up(dir: &std::path::Path) -> std::io::Result<()> {
    let (board, history) = (dir.join("board.json"), dir.join("history"));
    let Ok(meta) = board.metadata() else { return Ok(()) };
    std::fs::create_dir_all(&history)?;
    let changed = meta.modified()?.duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_secs();
    let mut copies = copies(dir)?;
    if !copies.contains(&changed) {
        std::fs::copy(&board, history.join(format!("{changed}.json")))?;
        copies.push(changed);
    }
    for old in surplus(copies) {
        std::fs::remove_file(history.join(format!("{old}.json")))?;
    }
    Ok(())
}

/// Which copies to let go, given when each was made.
fn surplus(mut copies: Vec<u64>) -> Vec<u64> {
    copies.sort_unstable_by(|a, b| b.cmp(a));
    let mut days = HashSet::new();
    let mut n = 0;
    copies.retain(|t| {
        n += 1;
        let last_of_day = days.insert(t / 86_400) && days.len() <= KEEP_DAYS;
        n > KEEP_COPIES && !last_of_day
    });
    copies
}

/// The visitor's address as Caddy, the only way in, saw it: the last one in the header.
fn address(headers: &HeaderMap) -> String {
    headers
        .get_all("x-forwarded-for")
        .iter()
        .filter_map(|v| v.to_str().ok())
        .next_back()
        .and_then(|v| v.rsplit(',').next())
        .map_or_else(|| "local".into(), |s| s.trim().to_owned())
}

async fn upgrade(State(app): State<Arc<App>>, headers: HeaderMap, ws: WebSocketUpgrade) -> Response {
    let origin = headers.get("origin").and_then(|v| v.to_str().ok()).unwrap_or_default();
    if !app.origins.iter().any(|o| o == origin) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let ip = address(&headers);
    {
        let ips = app.ips.lock().unwrap();
        if ips.get(&ip).is_some_and(|n| *n >= MAX_SOCKETS_PER_IP) {
            return StatusCode::TOO_MANY_REQUESTS.into_response();
        }
    }
    ws.max_message_size(MAX_MESSAGE)
        .max_frame_size(MAX_MESSAGE)
        .on_upgrade(move |socket| async move {
            *app.ips.lock().unwrap().entry(ip.clone()).or_default() += 1;
            session(&app, socket).await;
            let mut ips = app.ips.lock().unwrap();
            if let Some(n) = ips.get_mut(&ip) {
                *n -= 1;
                if *n == 0 {
                    ips.remove(&ip);
                }
            }
        })
}

/// Compares without giving away, by how long it takes, how much of a guess was right.
fn same(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0, |d, (x, y)| d | (x ^ y)) == 0
}

/// Puts this person on the board and queues its `Welcome`. None when it is full of people.
fn enter(app: &App, name: String, owner: bool, tx: mpsc::Sender<Arc<str>>) -> Option<u32> {
    let mut room = app.room.lock().unwrap();
    if room.peers.len() >= MAX_PEERS {
        return None;
    }
    let me = Peer { id: app.next_id.fetch_add(1, Ordering::Relaxed), name, color: room.free_color(), tx };
    let welcome = Welcome {
        t: "welcome",
        v: VERSION,
        owner,
        you: card(&me),
        doc: &room.doc,
        peers: room.peers.iter().map(card).collect(),
    };
    let _ = me.tx.try_send(serde_json::to_string(&welcome).expect("json").into());
    let hello: Arc<str> = json!({ "t": "join", "peer": card(&me) }).to_string().into();
    let my_id = me.id;
    room.broadcast(my_id, &hello, false);
    room.peers.push(me);
    Some(my_id)
}

async fn session(app: &App, socket: WebSocket) {
    let (mut sink, mut stream) = socket.split();
    let first = tokio::time::timeout(Duration::from_secs(10), stream.next()).await;
    let Ok(Some(Ok(Message::Text(first)))) = first else { return };
    let Some(In::Join { name, key }) = parse(&first) else { return };
    let (tx, mut rx) = mpsc::channel::<Arc<str>>(512);
    let owner = !app.owner.is_empty() && same(&key, &app.owner);
    let Some(me) = enter(app, clean_name(&name), owner, tx.clone()) else {
        let _ = sink.send(Message::Text(json!({ "t": "busy" }).to_string().into())).await;
        let _ = sink.close().await;
        return;
    };
    // Only the room and this loop's `own` can send; when the room lets this person go for being
    // too slow, the writer has to stop as well, so the loop holds a weak handle.
    let own = tx.downgrade();
    drop(tx);
    let writer = async {
        while let Some(m) = rx.recv().await {
            let sent = tokio::time::timeout(Duration::from_secs(20), sink.send(Message::Text(m.as_ref().into()))).await;
            if !matches!(sent, Ok(Ok(()))) {
                break;
            }
        }
        let _ = tokio::time::timeout(Duration::from_secs(2), sink.close()).await;
    };
    let reader = async {
        let (mut tokens, mut at) = (BURST, Instant::now());
        // The page pings every 15 seconds, so a minute of silence is a dead connection.
        while let Ok(Some(Ok(msg))) = tokio::time::timeout(SILENT_FOR, stream.next()).await {
            let text = match msg {
                Message::Text(t) => t,
                Message::Close(_) | Message::Binary(_) => break,
                _ => continue,
            };
            tokens = (tokens + at.elapsed().as_secs_f64() * MESSAGES_PER_SECOND).min(BURST) - 1.0;
            at = Instant::now();
            if tokens < 0.0 {
                break;
            }
            let Some(msg) = parse(&text) else { break };
            let Some(own) = own.upgrade() else { break };
            if !handle(app, me, owner, msg, &own) {
                break;
            }
        }
    };
    tokio::select! { _ = writer => {}, _ = reader => {} }
    let mut room = app.room.lock().unwrap();
    room.peers.retain(|p| p.id != me);
    let bye: Arc<str> = json!({ "t": "leave", "id": me }).to_string().into();
    room.broadcast(me, &bye, false);
}

/// False ends the connection.
fn handle(app: &App, me: u32, owner: bool, msg: In, own: &mpsc::Sender<Arc<str>>) -> bool {
    let reply = |v: serde_json::Value| own.try_send(v.to_string().into()).is_ok();
    if let In::Restore { .. } = msg {
        // What is there now becomes a copy too, so this can be taken back.
        save(app);
        let _ = back_up(&app.dir);
    }
    let mut room = app.room.lock().unwrap();
    match msg {
        In::Join { .. } => false,
        In::Ping => reply(json!({ "t": "pong" })),
        In::P { d } => {
            let out = PresenceOut { t: "p", from: me, d: &d };
            let out: Arc<str> = serde_json::to_string(&out).expect("json").into();
            room.broadcast(me, &out, true);
            true
        }
        In::Name { name } => {
            let name = clean_name(&name);
            let out: Arc<str> = json!({ "t": "name", "id": me, "name": name }).to_string().into();
            if let Some(p) = room.peers.iter_mut().find(|p| p.id == me) {
                p.name = name;
            }
            room.broadcast(me, &out, false);
            true
        }
        In::Set { n, kv } => match room.set(&kv, owner) {
            Ok(()) => {
                let out: Arc<str> = serde_json::to_string(&SetOut { t: "set", from: me, kv: &kv }).expect("json").into();
                room.broadcast(me, &out, false);
                reply(json!({ "t": "ack", "n": n }))
            }
            Err(SetError::Full) => reply(json!({ "t": "full", "n": n })),
            Err(SetError::Locked) => reply(json!({ "t": "locked", "n": n })),
            Err(SetError::BadKey) => false,
        },
        In::Copies | In::Peek { .. } | In::Restore { .. } if !owner => false,
        In::Copies => {
            let mut at = copies(&app.dir).unwrap_or_default();
            at.sort_unstable();
            reply(json!({ "t": "copies", "at": at }))
        }
        In::Peek { at } => {
            let doc = copy(&app.dir, at);
            own.try_send(serde_json::to_string(&Peeked { t: "peek", at, doc }).expect("json").into()).is_ok()
        }
        In::Restore { at } => {
            let Some(then) = copy(&app.dir, at) else { return reply(json!({ "t": "peek", "at": at, "doc": null })) };
            let kv = room.changes_to(&then);
            if room.set(&kv, true).is_err() {
                return reply(json!({ "t": "full" }));
            }
            let out: Arc<str> = serde_json::to_string(&SetOut { t: "set", from: me, kv: &kv }).expect("json").into();
            room.broadcast(me, &out, false);
            own.try_send(out).is_ok()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn messages_keep_their_values_as_written() {
        let Some(In::Set { n: 4, kv }) = parse(r#"{"t":"set","n":4,"kv":{"a":{"y":1.50},"b":null}}"#) else { panic!() };
        assert_eq!(kv["a"].get(), r#"{"y":1.50}"#);
        assert_eq!(kv["b"].get(), "null");
        assert!(parse(r#"{"t":"set","kv":{}}"#).is_none());
        assert!(parse(r#"{"t":"else"}"#).is_none());
    }

    #[test]
    fn names_are_cleaned() {
        assert_eq!(clean_name(" \u{7}Quinn "), "Quinn");
        assert_eq!(clean_name("  "), "Guest");
    }

    #[test]
    fn copies_thin_out_to_one_a_day() {
        let every_ten_minutes: Vec<u64> = (0..90 * 144).map(|i| i * 600).collect();
        let gone: HashSet<u64> = surplus(every_ten_minutes.clone()).into_iter().collect();
        let kept: Vec<u64> = every_ten_minutes.into_iter().filter(|t| !gone.contains(t)).collect();
        assert_eq!(kept.len(), KEEP_COPIES + KEEP_DAYS - 2);
        assert_eq!(kept[0], 30 * 86_400 + 143 * 600);
        assert!(surplus(vec![1, 2, 3]).is_empty());
    }

    #[test]
    fn a_changed_board_is_copied_once() {
        let dir = std::env::temp_dir().join(format!("routebook-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        back_up(&dir).unwrap(); // no board yet
        std::fs::write(dir.join("board.json"), "{\"a\":1}").unwrap();
        back_up(&dir).unwrap();
        back_up(&dir).unwrap();
        let copies: Vec<_> = std::fs::read_dir(dir.join("history")).unwrap().flatten().collect();
        assert_eq!(copies.len(), 1);
        assert_eq!(std::fs::read_to_string(copies[0].path()).unwrap(), "{\"a\":1}");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
