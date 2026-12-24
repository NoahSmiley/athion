// Live sessions for Quinn's Routebook: one board, everyone's cursor. Athion's addition, added to
// the end of index.html by src/app/routebook/route.ts, so Quinn's file stays as Quinn made it.
// It shares that file's globals (state, render, persist, layout, ...) and talks to
// services/routebook. Shared: drawings, heroes, labels, waves and structures. Private to each
// person: notes, handwriting, marker sizes, the flipped view, zoom and layers.
(() => {
'use strict'
if (typeof state !== 'object' || typeof persist !== 'function' || typeof render !== 'function' || typeof past !== 'object') return

const COLORS = ['#ff9d5c', '#5cc8ff', '#a4e25f', '#e59bff', '#ffd84d', '#ff8297', '#4fe3c1', '#a9b4ff', '#f3a6d0', '#d9d2a0']
const MAP = 2200
const BATCH = 200000 // characters in one message; the server takes 512 KB
const FRAME = 33 // ms between messages while something moves
const NAME_KEY = 'routebook.name'

const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el }
const code = n => { const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < abc.length * 4 && s.length < n) s += abc[b % abc.length]; return s }
const stored = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v) } catch { return null } }

let room = (location.hash.match(/^#live=([A-Za-z0-9]{16,40})$/) || [])[1] || null
let myName = stored(NAME_KEY) || ''
let me = null, ws = null, ready = false, welcomed = false, host = false, tries = 0, retry = 0, beat = 0, heard = 0
let personal = null // this person's own board, as it was before the session
let seq = 0, timer = 0
const known = new Map() // key -> JSON: what the shared board holds, our own changes included
const unacked = new Map() // key -> { n, v }: our changes the server hasn't confirmed
const peers = new Map()

// ---- The shared part of the board as keys and values ----

const r1 = n => Math.round(n * 10) / 10
const packed = new WeakMap() // a finished stroke never changes
let lastTime = 0
function stamp(o) {
  if (!o.id) o.id = code(12)
  if (!o.t) o.t = lastTime = Math.max(Date.now(), lastTime + 1)
  return o
}
function packStroke(s) {
  let v = packed.get(s)
  if (v) return v
  let pts = s.pts
  do {
    v = JSON.stringify({ c: s.c, w: r1(s.w), t: s.t, p: pts.flatMap(([a, b]) => [Math.round(a), Math.round(b)]), ...(s.erase ? { e: 1 } : {}) })
    pts = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1)
  } while (v.length > BATCH)
  packed.set(s, v)
  return v
}
/** The stroke being drawn on the map right now: shown live to others, shared once it is finished. */
function active() {
  return drag && drag.pan === false && !drag.erase && !drag.label && !drag.building && target === map ? state.map.at(-1) : null
}
function snapshot() {
  const now = new Map(), drawing = active()
  for (const s of state.map) if (s !== drawing) now.set('s:' + stamp(s).id, packStroke(s))
  for (const m of state.markers) now.set('h:' + m.name, JSON.stringify({ x: r1(m.x), y: r1(m.y), team: m.team, ult: !!m.ult }))
  for (const m of state.labels) now.set('l:' + stamp(m).id, JSON.stringify({ x: r1(m.x), y: r1(m.y), text: m.text, color: m.color, bg: m.bg !== false, t: m.t }))
  state.waves.forEach((p, i) => { if (p !== null) now.set('w:' + i, String(p)) })
  for (const k in state.fallen) if (state.fallen[k]) now.set('f:' + k, 'true')
  return now
}

// Everyone with the link can write to the board, so nothing from it is used unchecked.
const num = (v, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw 0; return Math.min(hi, Math.max(lo, v)) }
const ink = v => { if (typeof v !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(v)) throw 0; return v }
function points(p) {
  if (!Array.isArray(p) || p.length < 2) throw 0
  const pts = []
  for (let i = 0; i + 1 < p.length; i += 2) pts.push([num(p[i], -MAP, 2 * MAP), num(p[i + 1], -MAP, 2 * MAP)])
  return pts
}
const buildingIds = new Set(buildings.map(t => t.id))
function check(k, v) {
  const id = k.slice(2)
  switch (k.slice(0, 2)) {
    case 's:': return { id, c: ink(v.c), w: num(v.w, .5, 400), t: num(v.t, 0, 1e14), pts: points(v.p), ...(v.e ? { erase: true } : {}) }
    case 'h:': if (!portraits.has(id)) throw 0; return { name: id, x: num(v.x, 0, MAP), y: num(v.y, 0, MAP), team: v.team === 'red' ? 'red' : 'blue', ult: v.ult === true }
    case 'l:': if (typeof v.text !== 'string' || !v.text.trim()) throw 0; return { id, text: v.text.slice(0, 55), x: num(v.x, 0, MAP), y: num(v.y, 0, MAP), color: ink(v.color), bg: v.bg !== false, t: num(v.t, 0, 1e14) }
    case 'w:': if (!/^[012]$/.test(id)) throw 0; return Math.round(num(v, -200, 200))
    case 'f:': if (!buildingIds.has(id) || v !== true) throw 0; return true
  }
  throw 0
}
const byTime = (a, b) => (a.t || 0) - (b.t || 0) || (a.id < b.id ? -1 : 1)

/** Puts changes from the board into this page. Keys we have changed since are left alone: ours come later. */
function apply(changes) {
  const added = [], gone = new Set(), touched = []
  let structures = false, waves = false
  for (const [k, raw] of changes) {
    if (unacked.has(k)) continue
    let v = null
    if (raw !== null) { try { v = check(k, raw) } catch { continue } }
    touched.push(k)
    const id = k.slice(2), kind = k[0]
    if (kind === 's') {
      if (v) {
        if (state.map.some(s => s.id === id)) continue
        added.push(v)
        for (const p of peers.values()) if (p.ink?.id === id) p.ink = null
      } else gone.add(id)
    } else if (kind === 'h') {
      const m = state.markers.find(m => m.name === id)
      if (!v) state.markers = state.markers.filter(x => x !== m)
      else if (!m) state.markers.push(v)
      else {
        if (m.x !== v.x || m.y !== v.y) state.markers = state.markers.filter(x => x !== m).concat(m)
        Object.assign(m, v)
      }
    } else if (kind === 'l') {
      const m = state.labels.find(m => m.id === id)
      if (!v) state.labels = state.labels.filter(x => x !== m)
      else if (m) Object.assign(m, v)
      else state.labels = state.labels.concat(v).sort(byTime)
    } else if (kind === 'w') { state.waves[id] = v; waves = true }
    else if (kind === 'f') { if (v) state.fallen[id] = true; else delete state.fallen[id]; structures = true }
  }
  if (added.length || gone.size) {
    const drawing = active()
    const merge = list => list.filter(s => !gone.has(s.id)).concat(added)
    state.map = merge(state.map).filter(s => s !== drawing).sort(byTime)
    if (drawing) state.map.push(drawing)
    // Undo steps are whole copies of the drawing. Keep them up to date, so undo takes back only
    // this person's own changes.
    for (const steps of [past.map, future.map]) steps.forEach((s, i) => { steps[i] = merge(s) })
  }
  if (structures) { normalizeStructures(); syncBuildings() }
  const now = snapshot()
  for (const k of touched) { if (now.has(k)) known.set(k, now.get(k)); else known.delete(k) }
  if (structures) background()
  else draw()
  refreshRoster()
  if (waves) readWave()
}

/** Finds what changed here since last time and sends it. */
function flush() {
  if (!room || !welcomed) return
  const now = snapshot(), changes = [], drawing = active()
  // Lines overlap in the order they were begun, on every screen.
  const order = state.map.filter(s => s !== drawing).sort(byTime)
  if (drawing) order.push(drawing)
  if (order.some((s, i) => s !== state.map[i])) { state.map = order; draw() }
  for (const [k, v] of now) if (known.get(k) !== v) changes.push([k, v])
  for (const k of known.keys()) if (!now.has(k)) changes.push([k, 'null'])
  for (const [k, v] of changes) { if (v === 'null') known.delete(k); else known.set(k, v) }
  send(changes)
}
function send(changes) {
  let part = [], size = 0
  const out = () => {
    if (!part.length) return
    const n = ++seq
    for (const [k, v] of part) unacked.set(k, { n, v })
    if (ready) ws.send('{"t":"set","n":' + n + ',"kv":{' + part.map(([k, v]) => JSON.stringify(k) + ':' + v).join(',') + '}}')
    part = []; size = 0
  }
  for (const c of changes) {
    if (size + c[1].length > BATCH) out()
    part.push(c); size += c[1].length + c[0].length + 6
  }
  out()
}
function soon() { if (room && !timer) timer = setTimeout(() => { timer = 0; flush(); present() }, FRAME) }

// ---- Hooks into the board ----

const persistOwn = persist, renderOwn = render, layoutOwn = layout, historyOwn = historyStep
persist = () => {
  if (!room) return persistOwn()
  // In a session, keep this person's own board as it was and save only their private parts.
  stored(key, JSON.stringify({ ...personal, pad: state.pad, text: state.text, flipped: state.flipped, defaultBg: state.defaultBg }))
  soon()
}
render = el => {
  const inks = el === map ? [...peers.values()].flatMap(p => p.ink ? [p.ink] : []) : []
  if (!inks.length) return renderOwn(el)
  const own = state.map
  state.map = own.concat(inks)
  try { renderOwn(el) } finally { state.map = own }
}
layout = () => { layoutOwn(); place() }
addEventListener('resize', () => place())
historyStep = back => {
  if (room && target === map && !(back ? past : future).map.length) return
  historyOwn(back)
}
let frame = 0
function draw() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(map) }) }

// ---- Cursors ----

let mine = null, sent = '', sentStroke = null, sentPoints = 0
function present(force) {
  if (!ready) return
  const d = { p: mine }, s = active()
  if (moving?.name) d.h = moving.name
  if (s) {
    stamp(s)
    if (s !== sentStroke || force) { sentStroke = s; sentPoints = 0 }
    const add = s.pts.slice(sentPoints, sentPoints + 4000)
    d.k = [s.id, s.c, r1(s.w), sentPoints, add.flat()]
    sentPoints += add.length
  } else sentStroke = null
  const text = JSON.stringify(d)
  if (text === sent && !force) return
  sent = text
  ws.send('{"t":"p","d":' + text + '}')
}
addEventListener('pointermove', e => {
  if (!room) return
  const v = view.getBoundingClientRect()
  const inside = e.clientX >= v.left && e.clientX <= v.right && e.clientY >= v.top && e.clientY <= v.bottom
  mine = inside ? coords(e).map(r1) : null
  soon()
})
addEventListener('pointerup', e => { if (e.pointerType === 'touch') mine = null; soon() })
document.documentElement.addEventListener('pointerleave', () => { mine = null; soon() })

function moved(from, d) {
  const p = peers.get(from)
  if (!p || typeof d !== 'object' || !d) return
  try {
    const to = d.p ? [num(d.p[0], -MAP, 2 * MAP), num(d.p[1], -MAP, 2 * MAP)] : null
    if (to && !p.to) p.at = to.slice()
    p.to = to
    const hero = typeof d.h === 'string' && portraits.has(d.h) ? d.h : ''
    if (hero !== p.hero) { p.hero = hero; p.pic.hidden = !hero; if (hero) p.pic.src = portraits.get(hero).src }
    const had = p.ink
    if (Array.isArray(d.k)) {
      const [id, c, w, start, add] = d.k
      const pts = add.length ? points(add) : []
      if (p.ink?.id !== id) p.ink = { id: String(id), c: ink(c), w: num(w, .5, 400), pts: [] }
      p.ink.pts.length = Math.min(p.ink.pts.length, num(start, 0, 1e6))
      if (p.ink.pts.length < 60000) p.ink.pts.push(...pts)
      if (!p.ink.pts.length) p.ink = null
    } else p.ink = null
    if (had || p.ink) draw()
  } catch { p.ink = null }
  glide()
}
let gliding = 0
function glide() {
  if (gliding) return
  const step = () => {
    let busy = false
    for (const p of peers.values()) if (p.to) for (const i of [0, 1]) {
      const left = p.to[i] - p.at[i]
      if (Math.abs(left) > .5) { p.at[i] += left * .4; busy = true } else p.at[i] = p.to[i]
    }
    place()
    gliding = busy ? requestAnimationFrame(step) : 0
  }
  gliding = requestAnimationFrame(step)
}
function place() {
  if (!peers.size) return
  const m = map.getBoundingClientRect(), v = view.getBoundingClientRect()
  for (const p of peers.values()) {
    p.el.hidden = !p.to
    if (p.to) p.el.style.transform = `translate(${m.left - v.left + oriented(p.at[0]) * m.width / MAP}px,${m.top - v.top + oriented(p.at[1]) * m.height / MAP}px)`
  }
}
function goTo(p) {
  if (!p.to) return notifyBoard(p.name + "'s cursor isn't on the map")
  liveBox.close()
  const m = map.getBoundingClientRect(), v = view.getBoundingClientRect()
  x += v.left + v.width / 2 - m.left - oriented(p.to[0]) * m.width / MAP
  y += v.top + v.height / 2 - m.top - oriented(p.to[1]) * m.height / MAP
  layout()
}

// ---- People ----

function addPeer({ id, name, color }) {
  const tag = make('span', { textContent: name }), pic = make('img', { alt: '', hidden: true })
  const el = make('div', { className: 'liveCursor', hidden: true })
  el.innerHTML = '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M2 2l5.2 16.5 3.4-6.6 7-2.6z" fill="var(--c)" stroke="#0b1315" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  el.style.setProperty('--c', COLORS[color % COLORS.length])
  el.append(tag, pic)
  view.append(el)
  peers.set(id, { id, name, color, el, tag, pic, hero: '', to: null, at: [0, 0], ink: null })
}
function dropPeers() { for (const p of peers.values()) p.el.remove(); peers.clear() }

// ---- Connection ----

function connect() {
  clearTimeout(retry)
  const s = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/routebook')
  s.onopen = () => s.send(JSON.stringify({ t: 'join', room, name: myName, create: host || welcomed }))
  s.onmessage = e => { if (s === ws) { heard = Date.now(); hear(JSON.parse(e.data)) } }
  s.onclose = () => {
    if (s !== ws || !room) return
    ready = false; clearInterval(beat)
    dropPeers(); draw()
    retry = setTimeout(connect, Math.min(15000, 400 * 2 ** tries++) * (.7 + Math.random() * .6))
    show()
  }
}
function wake() { if (room && !ready && ws?.readyState !== WebSocket.CONNECTING && ws?.readyState !== WebSocket.OPEN) { tries = 0; connect() } }
addEventListener('online', wake)
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })

function hear(m) {
  if (m.t === 'welcome') {
    const again = welcomed
    if (again) flush() // what changed here while the connection was down
    me = m.you; ready = true; tries = 0; sent = ''
    dropPeers(); m.peers.forEach(addPeer)
    if (m.created) {
      // A new board: everything here goes on it.
      welcomed = true; known.clear(); unacked.clear(); flush()
    } else {
      welcomed = true
      const doc = new Map(Object.entries(m.doc))
      for (const k of known.keys()) if (!doc.has(k)) doc.set(k, null)
      apply(doc)
      const mineStill = [...unacked].map(([k, { v }]) => [k, v])
      unacked.clear(); send(mineStill)
    }
    host = false
    clearInterval(beat)
    beat = setInterval(() => {
      if (Date.now() - heard > 32000) ws.close()
      else if (ready) ws.send('{"t":"ping"}')
    }, 15000)
    present(true); show()
  } else if (m.t === 'set') {
    flush()
    apply(Object.entries(m.kv))
  } else if (m.t === 'ack') {
    for (const [k, u] of unacked) if (u.n <= m.n) unacked.delete(k)
  } else if (m.t === 'p') moved(m.from, m.d)
  else if (m.t === 'join') { addPeer(m.peer); present(true); notifyBoard(m.peer.name + ' joined'); show() }
  else if (m.t === 'leave') {
    const p = peers.get(m.id)
    if (p) { p.el.remove(); peers.delete(m.id); draw(); notifyBoard(p.name + ' left'); show() }
  } else if (m.t === 'name') {
    const p = peers.get(m.id)
    if (p) { p.name = p.tag.textContent = m.name; show() }
  } else if (m.t === 'full') {
    notifyBoard('This board is full. Erase some drawings to add more.')
    unacked.clear(); ws.close() // comes back with the board as everyone else has it
  } else if (m.t === 'busy') notifyBoard('This session is full right now. Trying again.')
  else if (m.t === 'gone') {
    room = null; ws.close()
    history.replaceState(null, '', location.pathname)
    Object.assign(state, personal); personal = null
    syncBuildings(); background(); refreshRoster(); readWave(); show()
    if (liveBox.open) liveBox.close()
    notifyBoard('That session has ended. This is your own board.')
  }
}

const shared = () => ({ map: [], markers: [], labels: [], waves: [null, null, null], fallen: {} })
const copy = o => JSON.parse(JSON.stringify(o))
function begin() {
  room = code(22); host = true
  personal = copy(state)
  history.replaceState(null, '', '#live=' + room)
  connect(); show()
}
function leave() {
  room = null; ws?.close()
  history.replaceState(null, '', location.pathname)
  location.reload() // back to this person's own board, from their browser
}
addEventListener('hashchange', () => location.reload())

// ---- Header button and dialog ----

document.head.append(make('style', { textContent: `
#liveBtn{border-color:#ffbb79;color:#ffbb79;white-space:nowrap}#liveBtn.on{color:#231f1d}
#liveFaces{display:flex}#liveFaces button{width:28px;height:28px;padding:0;margin-left:-6px;border-radius:50%;border:2px solid #10181a;color:#10181a;font:700 12px system-ui;background:var(--c)}
.liveCursor{position:absolute;left:0;top:0;z-index:1;pointer-events:none;will-change:transform}.liveCursor[hidden]{display:none}.liveCursor svg{display:block;margin:-2px 0 0 -2px}
.liveCursor span{position:absolute;left:15px;top:17px;background:var(--c);color:#10181a;font:600 12px/1 system-ui;padding:5px 8px;border-radius:3px 9px 9px 9px;white-space:nowrap}
.liveCursor img{position:absolute;left:-19px;top:-46px;width:38px;height:38px;border-radius:50%;object-fit:cover;object-position:top;border:2px solid var(--c)}.liveCursor img[hidden]{display:none}
#liveBox{width:min(380px,92vw)}#liveBox h2{margin:0 0 8px;font-size:24px}#liveBox p{margin:0 0 14px;color:#aabbbb;line-height:1.5;font-size:13px}
#liveBox label{display:block;padding:0;border:0;font-weight:600;font-size:13px;cursor:default}#liveBox input{display:block;width:100%;margin:6px 0 14px;padding:11px;background:#101819;color:#fff;border:1px solid #526366;border-radius:6px;font:15px system-ui}
#liveBox .row button{border-color:#405052}#liveBox .row button.on{border-color:#ffbb79}#livePeople{margin:0 0 14px;padding:0;list-style:none}#livePeople button{display:flex;align-items:center;gap:9px;width:100%;padding:8px 4px;text-align:left}
#livePeople button:before{content:'';width:11px;height:11px;border-radius:50%;background:var(--c)}#livePeople button:disabled{cursor:default;background:none}#liveBox [hidden]{display:none}
@media(max-width:740px),(max-height:500px) and (pointer:coarse){#liveFaces{display:none}#liveBox input{font-size:16px}#liveBox .row button,#livePeople button{min-height:44px}}
` }))

const liveBtn = make('button', { id: 'liveBtn', onclick: () => open() })
const liveFaces = make('div', { id: 'liveFaces' })
document.getElementById('present').before(liveFaces, liveBtn)
const title = make('h2'), about = make('p')
const nameIn = make('input', { maxLength: 24, autocomplete: 'off', placeholder: 'So people know which cursor is yours', value: myName })
const linkIn = make('input', { readOnly: true, onclick() { this.select() } })
const linkLabel = make('label', {}, 'Link to this session', linkIn)
const people = make('ul', { id: 'livePeople' })
const main1 = make('button', { className: 'on' }), quit = make('button', { type: 'button', textContent: 'Leave' }), keep = make('button', { type: 'button', textContent: 'Save to mine' })
const form = make('form', {}, title, about, make('label', {}, 'Your name', nameIn), linkLabel, people, make('div', { className: 'row' }, quit, keep, main1))
const liveBox = make('dialog', { id: 'liveBox' }, form)
liveBox.onkeydown = e => e.stopPropagation()
liveBox.onclick = e => { if (e.target === liveBox) liveBox.close() }
document.body.append(liveBox)

let joining = false
const link = () => location.origin + location.pathname + '#live=' + room
function saveName() {
  const n = nameIn.value.trim().slice(0, 24)
  if (n === myName) return
  myName = n; stored(NAME_KEY, n)
  if (me) me.name = n || 'Guest'
  if (ready) ws.send(JSON.stringify({ t: 'name', name: n }))
  show()
}
nameIn.onchange = saveName
liveBox.onclose = () => { joining = false; saveName(); show() }
function copyLink() {
  const done = () => notifyBoard('Link copied. Anyone who opens it can edit this board.')
  const byHand = () => { linkIn.focus(); linkIn.select() }
  try { navigator.clipboard.writeText(link()).then(done, byHand) } catch { byHand() }
}
form.onsubmit = e => {
  e.preventDefault(); saveName()
  if (joining) return liveBox.close()
  if (!room) begin()
  copyLink()
}
quit.onclick = leave
keep.onclick = () => {
  if (!confirm('Replace your own board with a copy of this one?')) return
  personal = copy(state); persist()
  notifyBoard('Saved. It opens at athion.me/routebook.')
}
function open(join) {
  joining = !!join; show()
  if (!liveBox.open) liveBox.showModal()
  if (joining || !room) nameIn.focus()
}
function show() {
  const n = peers.size + 1
  liveBtn.textContent = !room ? 'Share live' : ready ? 'Live · ' + n : 'Connecting…'
  liveBtn.classList.toggle('on', !!room && ready)
  if (room) save.textContent = ready ? 'Live session' : 'Connecting…'
  else save.textContent = 'Local board'
  title.textContent = joining ? 'Join the session' : room ? 'Live session' : 'Share live'
  about.textContent = joining ? "You'll see everyone's cursor and drawings, and they'll see yours."
    : room ? 'Anyone with the link can see and edit this board. Your notes stay private.'
    : "Plan on one board together. Everyone who opens your link sees each other's cursor and drawings, and can edit. Your notes stay private."
  linkLabel.hidden = people.hidden = !room || joining
  quit.hidden = keep.hidden = !room || joining
  main1.textContent = joining ? 'Join' : room ? 'Copy link' : 'Start and copy link'
  if (room) linkIn.value = link()
  const everyone = me && room && ready ? [me, ...peers.values()] : []
  people.replaceChildren(...everyone.map(p => {
    const b = make('button', { type: 'button', textContent: p.name + (p === me ? ' (you)' : ''), disabled: p === me, title: p === me ? '' : 'Go to ' + p.name + "'s cursor", onclick: () => goTo(p) })
    b.style.setProperty('--c', COLORS[p.color % COLORS.length])
    return make('li', {}, b)
  }))
  liveFaces.replaceChildren(...everyone.filter(p => p !== me).slice(0, 5).map(p => {
    const b = make('button', { textContent: [...p.name][0].toUpperCase(), title: 'Go to ' + p.name + "'s cursor", onclick: () => goTo(p) })
    b.style.setProperty('--c', COLORS[p.color % COLORS.length])
    return b
  }))
}

if (room) {
  personal = copy(state)
  Object.assign(state, shared())
  syncBuildings(); background(); refreshRoster()
  connect()
  if (!myName) open(true)
}
show()
})()
