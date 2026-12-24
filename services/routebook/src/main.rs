//! Live sessions for Quinn's Routebook (athion.me/routebook): one WebSocket per open board.
//!
//! No account: whoever has a session's link can see and change its board, so the link's code is
//! long and random and the browser keeps it out of requests (it is in the URL's fragment).
//! Boards are kept on disk between visits and thrown away after 30 days without a change.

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
use room::{Doc, Peer, Room, SetError, MAX_PEERS};
use serde::{Deserialize, Serialize};
use serde_json::{json, value::RawValue};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU32, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant, SystemTime},
};
use tokio::sync::mpsc;

const MAX_MESSAGE: usize = 512 * 1024;
const MAX_SOCKETS_PER_IP: usize = 24;
const MAX_NEW_ROOMS_PER_IP_HOUR: usize = 30;
const MAX_ROOM_FILES: usize = 2_000;
const KEEP: Duration = Duration::from_secs(30 * 24 * 3600);
const SAVE_EVERY: Duration = Duration::from_secs(2);
const SILENT_FOR: Duration = Duration::from_secs(60);
const MESSAGES_PER_SECOND: f64 = 90.0;
const BURST: f64 = 300.0;

#[derive(Default)]
struct Ip {
    sockets: usize,
    created: Vec<Instant>,
}

struct App {
    rooms: Mutex<HashMap<String, Room>>,
    ips: Mutex<HashMap<String, Ip>>,
    next_id: AtomicU32,
    dir: PathBuf,
    origins: Vec<String>,
}

/// Every message from a page, told apart by `t`. A flat struct because serde can't pass raw JSON
/// values through a tagged enum.
#[derive(Deserialize)]
struct Wire {
    t: String,
    room: Option<String>,
    name: Option<String>,
    #[serde(default)]
    create: bool,
    n: Option<u64>,
    kv: Option<Doc>,
    d: Option<Box<RawValue>>,
}

enum In {
    Join { room: String, name: String, create: bool },
    Set { n: u64, kv: Doc },
    /// Where this person is and what they are drawing; passed on, never kept.
    P { d: Box<RawValue> },
    Name { name: String },
    Ping,
}

fn parse(text: &str) -> Option<In> {
    let w: Wire = serde_json::from_str(text).ok()?;
    Some(match w.t.as_str() {
        "join" => In::Join { room: w.room?, name: w.name.unwrap_or_default(), create: w.create },
        "set" => In::Set { n: w.n?, kv: w.kv? },
        "p" => In::P { d: w.d? },
        "name" => In::Name { name: w.name? },
        "ping" => In::Ping,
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
struct PresenceOut<'a> {
    t: &'static str,
    from: u32,
    d: &'a RawValue,
}

#[derive(Serialize)]
struct Welcome<'a> {
    t: &'static str,
    you: serde_json::Value,
    created: bool,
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

fn good_room(id: &str) -> bool {
    (16..=40).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric())
}

#[tokio::main]
async fn main() {
    let env = |k: &str, d: &str| std::env::var(k).unwrap_or_else(|_| d.into());
    let dir = PathBuf::from(env("ROUTEBOOK_DIR", "/var/lib/routebook"));
    std::fs::create_dir_all(&dir).expect("create the board folder");
    let app = Arc::new(App {
        rooms: Mutex::default(),
        ips: Mutex::default(),
        next_id: AtomicU32::new(1),
        dir,
        origins: env("ROUTEBOOK_ORIGINS", "https://athion.me,https://www.athion.me")
            .split(',')
            .map(str::to_owned)
            .collect(),
    });
    let keeper = app.clone();
    tokio::spawn(async move {
        let mut last_prune: Option<Instant> = None;
        loop {
            tokio::time::sleep(SAVE_EVERY).await;
            save(&keeper);
            if last_prune.is_none_or(|t| t.elapsed() > Duration::from_secs(3600)) {
                last_prune = Some(Instant::now());
                prune(&keeper);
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

fn file(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("{id}.json"))
}

/// Writes changed boards and lets go of boards nobody has open.
fn save(app: &App) {
    let changed: Vec<(String, String)> = {
        let mut rooms = app.rooms.lock().unwrap();
        rooms
            .iter_mut()
            .filter(|(_, r)| r.dirty)
            .map(|(id, r)| {
                r.dirty = false;
                (id.clone(), serde_json::to_string(&r.doc).unwrap_or_default())
            })
            .collect()
    };
    for (id, text) in changed {
        let tmp = app.dir.join(format!("{id}.tmp"));
        let done = std::fs::write(&tmp, text).and_then(|_| std::fs::rename(&tmp, file(&app.dir, &id)));
        if let Err(e) = done {
            eprintln!("could not save a board: {e}");
            if let Some(r) = app.rooms.lock().unwrap().get_mut(&id) {
                r.dirty = true;
            }
        }
    }
    let mut rooms = app.rooms.lock().unwrap();
    rooms.retain(|_, r| r.dirty || !r.peers.is_empty() || r.touched.elapsed() < Duration::from_secs(60));
}

fn prune(app: &App) {
    let Ok(entries) = std::fs::read_dir(&app.dir) else { return };
    for e in entries.flatten() {
        let old = e
            .metadata()
            .and_then(|m| m.modified())
            .is_ok_and(|t| SystemTime::now().duration_since(t).is_ok_and(|d| d > KEEP));
        let path = e.path();
        let ours = path.extension().is_some_and(|x| x == "json" || x == "tmp");
        let id = path.file_stem().and_then(|s| s.to_str()).unwrap_or_default().to_owned();
        if old && ours && !app.rooms.lock().unwrap().contains_key(&id) {
            let _ = std::fs::remove_file(path);
        }
    }
    app.ips.lock().unwrap().retain(|_, ip| {
        ip.created.retain(|t| t.elapsed() < Duration::from_secs(3600));
        ip.sockets > 0 || !ip.created.is_empty()
    });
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
        let mut ips = app.ips.lock().unwrap();
        let e = ips.entry(ip.clone()).or_default();
        if e.sockets >= MAX_SOCKETS_PER_IP {
            return StatusCode::TOO_MANY_REQUESTS.into_response();
        }
    }
    ws.max_message_size(MAX_MESSAGE)
        .max_frame_size(MAX_MESSAGE)
        .on_upgrade(move |socket| async move {
            app.ips.lock().unwrap().entry(ip.clone()).or_default().sockets += 1;
            session(&app, &ip, socket).await;
            if let Some(e) = app.ips.lock().unwrap().get_mut(&ip) {
                e.sockets -= 1;
            }
        })
}

enum Refused {
    Gone,
    Busy,
}

/// Finds the board, or makes it. On success this person is in the room and `Welcome` is queued.
fn enter(app: &App, ip: &str, id: &str, name: String, create: bool, tx: mpsc::Sender<Arc<str>>) -> Result<u32, Refused> {
    let mut rooms = app.rooms.lock().unwrap();
    let mut created = false;
    if !rooms.contains_key(id) {
        let room = match std::fs::read_to_string(file(&app.dir, id)) {
            Ok(text) => Room::new(serde_json::from_str(&text).map_err(|_| Refused::Gone)?),
            Err(_) if create => {
                let mut ips = app.ips.lock().unwrap();
                let made = &mut ips.entry(ip.to_owned()).or_default().created;
                made.retain(|t| t.elapsed() < Duration::from_secs(3600));
                let files = std::fs::read_dir(&app.dir).map_or(0, |d| d.count());
                if made.len() >= MAX_NEW_ROOMS_PER_IP_HOUR || files >= MAX_ROOM_FILES {
                    return Err(Refused::Busy);
                }
                made.push(Instant::now());
                created = true;
                let mut room = Room::new(Doc::new());
                room.dirty = true;
                room
            }
            Err(_) => return Err(Refused::Gone),
        };
        rooms.insert(id.to_owned(), room);
    }
    let room = rooms.get_mut(id).expect("just added");
    if room.peers.len() >= MAX_PEERS {
        return Err(Refused::Busy);
    }
    let me = Peer { id: app.next_id.fetch_add(1, Ordering::Relaxed), name, color: room.free_color(), tx };
    let welcome = Welcome {
        t: "welcome",
        you: card(&me),
        created,
        doc: &room.doc,
        peers: room.peers.iter().map(card).collect(),
    };
    let _ = me.tx.try_send(serde_json::to_string(&welcome).expect("json").into());
    let hello: Arc<str> = json!({ "t": "join", "peer": card(&me) }).to_string().into();
    let my_id = me.id;
    room.broadcast(my_id, &hello, false);
    room.peers.push(me);
    room.touched = Instant::now();
    Ok(my_id)
}

async fn session(app: &App, ip: &str, socket: WebSocket) {
    let (mut sink, mut stream) = socket.split();
    let first = tokio::time::timeout(Duration::from_secs(10), stream.next()).await;
    let Ok(Some(Ok(Message::Text(first)))) = first else { return };
    let Some(In::Join { room: id, name, create }) = parse(&first) else { return };
    let (tx, mut rx) = mpsc::channel::<Arc<str>>(512);
    let entered = if good_room(&id) { enter(app, ip, &id, clean_name(&name), create, tx.clone()) } else { Err(Refused::Gone) };
    let me = match entered {
        Ok(me) => me,
        Err(why) => {
            let t = if matches!(why, Refused::Gone) { "gone" } else { "busy" };
            let _ = sink.send(Message::Text(json!({ "t": t }).to_string().into())).await;
            let _ = sink.close().await;
            return;
        }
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
            if !handle(app, &id, me, msg, &own) {
                break;
            }
        }
    };
    tokio::select! { _ = writer => {}, _ = reader => {} }
    let mut rooms = app.rooms.lock().unwrap();
    if let Some(room) = rooms.get_mut(&id) {
        room.peers.retain(|p| p.id != me);
        room.touched = Instant::now();
        let bye: Arc<str> = json!({ "t": "leave", "id": me }).to_string().into();
        room.broadcast(me, &bye, false);
    }
}

/// False ends the connection.
fn handle(app: &App, id: &str, me: u32, msg: In, own: &mpsc::Sender<Arc<str>>) -> bool {
    let mut rooms = app.rooms.lock().unwrap();
    let Some(room) = rooms.get_mut(id) else { return false };
    let reply = |v: serde_json::Value| own.try_send(v.to_string().into()).is_ok();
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
        In::Set { n, kv } => match room.set(&kv) {
            Ok(()) => {
                let out: Arc<str> = serde_json::to_string(&SetOut { t: "set", from: me, kv: &kv }).expect("json").into();
                room.broadcast(me, &out, false);
                reply(json!({ "t": "ack", "n": n }))
            }
            Err(SetError::Full) => reply(json!({ "t": "full", "n": n })),
            Err(SetError::BadKey) => false,
        },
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
    fn room_codes_and_names() {
        assert!(good_room("abcdefghij0123456789"));
        assert!(!good_room("../../etc/passwd0000"));
        assert!(!good_room("short"));
        assert_eq!(clean_name(" \u{7}Quinn "), "Quinn");
        assert_eq!(clean_name("  "), "Guest");
    }
}
