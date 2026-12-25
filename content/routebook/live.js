// The shared Routebook: everyone who opens the page is on the same plans, with each other's cursor.
// Athion's addition, added after index.html by src/app/routebook/route.ts. It talks to
// services/routebook, which keeps the plans as keys and values (src/room.rs says what they are).
//
// A plan is a row of steps; `state`, Quinn's one board, is whichever step this person has open.
// Shared: plans, steps, and on each the drawings, heroes, labels, waves and structures. Private to
// each person: which step is open, notes, handwriting, marker sizes, the flipped view, zoom, layers.
(() => {
'use strict'
const VERSION = 2 // as in services/routebook/src/main.rs
const COLORS = ['#ff9d5c', '#5cc8ff', '#a4e25f', '#e59bff', '#ffd84d', '#ff8297', '#4fe3c1', '#a9b4ff', '#f3a6d0', '#d9d2a0']
const MAP = RB.MAP
const BATCH = 200000 // characters in one message; the server takes 512 KB
const FRAME = 33 // ms between messages while something moves
const NAME_KEY = 'routebook.name', GUEST_KEY = 'routebook.guest', OWNER_KEY = 'routebook.owner'
const PINGS = RB.PINGS = { generic: 'Look here', going_in: 'Going in', group_up: 'Group up', defend: 'Defend', retreat: 'Get out', help: 'Danger', question: 'Missing' }

const make = RB.make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el }
const code = n => { const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < abc.length * 4 && s.length < n) s += abc[b % abc.length]; return s }
const stored = RB.stored = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { return null } }

const guest = RB.guest = stored(GUEST_KEY) || 'Guest ' + (10 + Math.floor(Math.random() * 90))
RB.firstVisit = !stored(GUEST_KEY); stored(GUEST_KEY, guest)
RB.name = stored(NAME_KEY) || ''
const hash = new URLSearchParams(location.hash.slice(1))
if (hash.get('owner')) stored(OWNER_KEY, hash.get('owner')) // the link that makes this browser the owner's

let ws = null, ready = false, welcomed = false, tries = 0, retry = 0, beat = 0, heard = 0, seq = 0, timer = 0
const personal = JSON.parse(JSON.stringify(state)) // this browser's own board, from before there was a shared one
const docs = new Map() // key -> JSON: everything shared, our own changes included
let here = new Map() // the same for the open step, without its prefix, as snapshot() writes it
let cur = { plan: /^[a-zA-Z0-9]{1,16}$/.test(hash.get('plan') ?? '') ? hash.get('plan') : 'main', step: '1' }, prefix = 'main.1/'
let peek = null // an earlier copy being looked at, in place of docs
const unacked = new Map() // key -> { n, v }: our changes the server hasn't confirmed
const peers = RB.peers = new Map()
RB.me = null; RB.owner = false; RB.following = null; RB.presenting = false
RB.color = p => COLORS[(p?.color ?? 0) % COLORS.length]
/** Set by ui.js: something about plans, steps or people changed. */
RB.changed ??= () => {}

// ---- One step as keys and values ----

const r1 = n => Math.round(n * 10) / 10
const packed = new WeakMap() // a finished stroke never changes
let lastTime = 0
const time = () => lastTime = Math.max(Date.now(), lastTime + 1)
function stamp(o) { if (!o.id) o.id = code(12); if (!o.t) o.t = time(); return o }
function packStroke(s) {
  let v = packed.get(s)
  if (v) return v
  let pts = s.pts
  do {
    v = JSON.stringify({ c: s.c, w: r1(s.w), t: s.t, p: pts.flatMap(([a, b]) => [Math.round(a), Math.round(b)]), ...(s.k ? { k: s.k } : {}), ...(s.erase ? { e: 1 } : {}) })
    pts = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1)
  } while (v.length > BATCH)
  packed.set(s, v)
  return v
}
/** The stroke being drawn on the map right now: shown live to others, shared once it is finished. */
const active = RB.active = () => drag && drag.pan === false && !drag.erase && !drag.label && !drag.building && target === map ? state.map.at(-1) : null
function snapshot() {
  const now = new Map(), drawing = active()
  for (const s of state.map) if (s !== drawing) now.set('s:' + stamp(s).id, packStroke(s))
  for (const m of state.markers) now.set('h:' + m.name, JSON.stringify({ x: r1(m.x), y: r1(m.y), team: m.team, ult: !!m.ult, ...(m.r?.length > 1 ? { r: m.r.flat().map(Math.round) } : {}) }))
  for (const m of state.labels) now.set('l:' + stamp(m).id, JSON.stringify({ x: r1(m.x), y: r1(m.y), text: m.text, color: m.color, bg: m.bg !== false, t: m.t }))
  state.waves.forEach((p, i) => { if (p !== null) now.set('w:' + i, String(p)) })
  for (const k in state.fallen) if (state.fallen[k]) now.set('f:' + k, 'true')
  return now
}

// Anyone can write to the plans, so nothing from them is used unchecked.
const num = (v, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw 0; return Math.min(hi, Math.max(lo, v)) }
const ink = v => { if (typeof v !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(v)) throw 0; return v }
const kind = v => 'adz'.includes(v) && v.length === 1 ? { k: v } : {}
const words = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n) : ''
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
    case 's:': return { id, c: ink(v.c), w: num(v.w, .5, 400), t: num(v.t, 0, 1e14), pts: points(v.p), ...(typeof v.k === 'string' ? kind(v.k) : {}), ...(v.e ? { erase: true } : {}) }
    case 'h:': if (!portraits.has(id)) throw 0; return { name: id, x: num(v.x, 0, MAP), y: num(v.y, 0, MAP), team: v.team === 'red' ? 'red' : 'blue', ult: v.ult === true, r: v.r ? points(v.r).slice(0, 200) : undefined }
    case 'l:': if (typeof v.text !== 'string' || !v.text.trim()) throw 0; return { id, text: v.text.slice(0, 55), x: num(v.x, 0, MAP), y: num(v.y, 0, MAP), color: ink(v.color), bg: v.bg !== false, t: num(v.t, 0, 1e14) }
    case 'w:': if (!/^[012]$/.test(id)) throw 0; return num(v, -200, 200)
    case 'f:': if (!buildingIds.has(id) || v !== true) throw 0; return true
  }
  throw 0
}
const byTime = (a, b) => (a.t || 0) - (b.t || 0) || (a.id < b.id ? -1 : 1)

/** Puts changes from the server into this page. Keys we have changed since are left alone: ours come later. */
function apply(changes) {
  const added = [], gone = new Set(), touched = []
  let structures = false, waves = false, lists = false, before = false
  for (const [full, raw] of changes) {
    if (unacked.has(full)) continue
    if (raw === null) docs.delete(full); else docs.set(full, JSON.stringify(raw))
    if (peek || !full.startsWith(prefix)) { if (/^[PQK]\//.test(full)) lists = true; else before = true; continue }
    const k = full.slice(prefix.length); let v = null
    if (raw !== null) { try { v = check(k, raw) } catch { continue } }
    touched.push(k)
    const id = k.slice(2), type = k[0]
    if (type === 's') {
      if (v) {
        if (state.map.some(s => s.id === id)) continue
        added.push(v)
        for (const p of peers.values()) if (p.ink?.id === id) p.ink = null
      } else gone.add(id)
    } else if (type === 'h') {
      const m = state.markers.find(m => m.name === id)
      if (!v) state.markers = state.markers.filter(x => x !== m)
      else if (!m) state.markers.push(v)
      else {
        if (m.x !== v.x || m.y !== v.y) state.markers = state.markers.filter(x => x !== m).concat(m)
        Object.assign(m, v)
      }
    } else if (type === 'l') {
      const m = state.labels.find(m => m.id === id)
      if (!v) state.labels = state.labels.filter(x => x !== m)
      else if (m) Object.assign(m, v)
      else state.labels = state.labels.concat(v).sort(byTime)
    } else if (type === 'w') { state.waves[id] = v; waves = true }
    else if (type === 'f') { if (v) state.fallen[id] = true; else delete state.fallen[id]; structures = true }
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
  if (touched.length) {
    const now = snapshot()
    for (const k of touched) if (now.has(k)) here.set(k, now.get(k)); else here.delete(k)
    if (structures) background(); else RB.draw()
    refreshRoster()
    if (waves) readWave()
  }
  if (before) cameFrom()
  if (lists) settle()
}

/** Finds what changed on the open step since last time and sends it. */
function flush() {
  if (!welcomed) return
  const now = snapshot(), changes = [], drawing = active()
  // Lines overlap in the order they were begun, on every screen.
  const order = state.map.filter(s => s !== drawing).sort(byTime)
  if (drawing) order.push(drawing)
  if (order.some((s, i) => s !== state.map[i])) { state.map = order; RB.draw() }
  for (const [k, v] of now) if (here.get(k) !== v) changes.push([k, v])
  for (const k of here.keys()) if (!now.has(k)) changes.push([k, 'null'])
  if (!changes.length) return
  if (!RB.canEdit()) { if (!drawing && !drag) { load('now'); notifyBoard(peek ? 'This is an earlier copy. Restore it to change it.' : 'This plan is locked') } return }
  here = now
  put(changes.map(([k, v]) => [prefix + k, v]))
}
/** Changes shared keys: [key, JSON] with 'null' to delete. */
function put(changes) {
  for (const [k, v] of changes) if (v === 'null') docs.delete(k); else docs.set(k, v)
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
function soon() { if (!timer) timer = setTimeout(() => { timer = 0; flush(); present() }, FRAME) }

// ---- Plans and steps ----

const source = () => peek ?? docs
const read = k => { try { return JSON.parse(source().get(k)) } catch { return null } }
const locked = RB.locked = plan => source().has('K/' + plan)
RB.canEdit = () => !peek && (RB.owner || !locked(cur.plan))
RB.cur = () => cur
RB.plans = () => {
  const all = new Map([['main', { id: 'main', name: 'The Board', t: 0 }]])
  for (const k of source().keys()) if (k.startsWith('P/')) {
    const id = k.slice(2), v = read(k)
    if (/^[a-zA-Z0-9]{1,16}$/.test(id) && v) all.set(id, { id, name: words(v.n, 40) || 'Untitled plan', t: Number(v.t) || 0 })
  }
  return [...all.values()].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))
}
RB.steps = (plan = cur.plan) => {
  const list = [], start = 'Q/' + plan + '.'
  for (const k of source().keys()) if (k.startsWith(start)) {
    const id = k.slice(start.length), v = read(k)
    if (/^[a-zA-Z0-9]{1,12}$/.test(id) && v) list.push({ id, name: words(v.n, 32), at: words(v.m, 8), o: Number(v.o) || 0 })
  }
  if (!list.length) list.push({ id: '1', name: '', at: '', o: 0 })
  return list.sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1))
}
RB.stepName = (s, i) => s.name || 'Step ' + (i + 1)
const packStep = s => JSON.stringify({ n: s.name, m: s.at, o: s.o })
const content = place => [...source()].filter(([k]) => k.startsWith(place + '/')).map(([k, v]) => [k.slice(place.length + 1), v])
/** Puts new names on lines and labels, so the copy and what it was copied from stay apart. */
const fresh = k => /^[sl]:/.test(k) ? k.slice(0, 2) + code(12) : k

/** Where the heroes stood a step earlier. */
function cameFrom() {
  const list = RB.steps(), i = list.findIndex(s => s.id === cur.step)
  RB.prev = new Map()
  if (i > 0) for (const [k, v] of content(cur.plan + '.' + list[i - 1].id)) if (k.startsWith('h:')) { try { const m = check(k, JSON.parse(v)); RB.prev.set(m.name, [m.x, m.y]) } catch {} }
  RB.tick()
}
const undos = new Map() // each step keeps its own undo while the page is open
/** What is on a step, checked. */
RB.read = (plan, step) => {
  const next = { map: [], markers: [], labels: [], waves: [null, null, null], fallen: {} }
  for (const [k, raw] of content(plan + '.' + step)) {
    let v; try { v = check(k, JSON.parse(raw)) } catch { continue }
    if (k[0] === 's') next.map.push(v); else if (k[0] === 'h') next.markers.push(v); else if (k[0] === 'l') next.labels.push(v)
    else if (k[0] === 'w') next.waves[k.slice(2)] = v; else next.fallen[k.slice(2)] = true
  }
  next.map.sort(byTime); next.labels.sort(byTime)
  return next
}
/** Shows the open step as the server has it. how: as RB.sync takes it. */
function load(how) {
  selected = null; moving = null; ghost.hidden = true
  Object.assign(state, RB.read(cur.plan, cur.step)); normalizeStructures(); here = snapshot()
  if (how === 'cut') RB.quiet()
  syncBuildings(); background(); RB.sync(how); refreshRoster(); readWave(); cameFrom()
}
RB.go = (plan, step, how) => {
  if (drag || editor.open) return
  flush()
  const list = RB.steps(plan), to = list.find(s => s.id === step) ?? list[0], samePlan = plan === cur.plan
  if (samePlan && to.id === cur.step && !how) return
  undos.set(prefix, [past.map, future.map])
  cur = { plan, step: to.id }; prefix = plan + '.' + to.id + '/'
  ;[past.map, future.map] = undos.get(prefix) ?? [[], []]
  history.replaceState(null, '', plan === 'main' ? location.pathname : '#plan=' + plan)
  load(how ?? (samePlan ? 'step' : 'cut')); RB.changed(); soon()
}
RB.stepBy = n => { const list = RB.steps(), i = list.findIndex(s => s.id === cur.step) + n; if (list[i]) RB.go(cur.plan, list[i].id); return !!list[i] }
/** After plans or steps changed: if the open one is gone, open another. */
function settle() {
  if (!RB.plans().some(p => p.id === cur.plan)) { RB.go('main', null, 'cut'); notifyBoard('That plan was deleted') }
  else if (!RB.steps().some(s => s.id === cur.step)) RB.go(cur.plan, null, 'cut')
  else { cameFrom(); RB.changed() }
}
const allowed = plan => { if (!peek && (RB.owner || !locked(plan))) return true; notifyBoard(peek ? 'This is an earlier copy' : 'This plan is locked'); return false }

/** A step after the open one. Heroes, waves and structures carry over; drawings only when asked. */
RB.addStep = everything => {
  if (!allowed(cur.plan)) return
  flush()
  const list = RB.steps(), i = list.findIndex(s => s.id === cur.step), id = code(6), from = cur.plan + '.' + cur.step
  const o = list[i + 1] ? (list[i].o + list[i + 1].o) / 2 : list[i].o + 1
  const kept = content(from).filter(([k]) => everything || /^[hwf]:/.test(k)).map(([k, v]) => {
    if (k[0] === 'h') { v = JSON.parse(v); delete v.r; v = JSON.stringify(v) } // the way there belongs to the step before
    return [cur.plan + '.' + id + '/' + fresh(k), v]
  })
  put([...list.map(s => ['Q/' + cur.plan + '.' + s.id, packStep(s)]).filter(([k]) => !docs.has(k)), ['Q/' + cur.plan + '.' + id, packStep({ name: '', at: '', o })], ...kept])
  RB.go(cur.plan, id); return id
}
RB.editStep = (id, change) => {
  const s = RB.steps().find(s => s.id === id); if (!s || !allowed(cur.plan)) return
  put([['Q/' + cur.plan + '.' + id, packStep({ ...s, ...change, name: words(change.name ?? s.name, 32), at: words(change.at ?? s.at, 8) })]]); RB.changed()
}
RB.moveStep = (id, by) => {
  const list = RB.steps(), i = list.findIndex(s => s.id === id), j = i + by
  if (!list[j] || !allowed(cur.plan)) return
  list.splice(j, 0, ...list.splice(i, 1)); put(list.map((s, o) => ['Q/' + cur.plan + '.' + s.id, packStep({ ...s, o })])); cameFrom(); RB.changed()
}
/** Deletes keys and returns what puts them back. */
function drop(keys, then) {
  const was = keys.filter(k => docs.has(k)).map(k => [k, docs.get(k)])
  put(was.map(([k]) => [k, 'null']))
  return () => { put(was); then() }
}
RB.removeStep = id => {
  const list = RB.steps(), i = list.findIndex(s => s.id === id)
  if (list.length < 2 || !allowed(cur.plan)) return
  if (id === cur.step) RB.go(cur.plan, (list[i + 1] ?? list[i - 1]).id)
  const plan = cur.plan, back = drop([...docs.keys()].filter(k => k === 'Q/' + plan + '.' + id || k.startsWith(plan + '.' + id + '/')), () => RB.go(plan, id, 'cut'))
  cameFrom(); RB.changed(); return back
}
RB.addPlan = (name, from) => {
  if (peek) return
  flush(); const id = code(8), changes = [['P/' + id, JSON.stringify({ n: words(name, 40), t: Date.now() })]]
  if (from) for (const s of RB.steps(from)) {
    changes.push(['Q/' + id + '.' + s.id, packStep(s)])
    for (const [k, v] of content(from + '.' + s.id)) changes.push([id + '.' + s.id + '/' + k, v])
  }
  put(changes); RB.go(id, null, 'cut')
}
RB.renamePlan = (id, name) => { if (allowed(id) && words(name, 40)) { put([['P/' + id, JSON.stringify({ n: words(name, 40), t: RB.plans().find(p => p.id === id)?.t ?? 0 })]]); RB.changed() } }
RB.removePlan = id => {
  if (id === 'main' || !allowed(id)) return
  if (id === cur.plan) RB.go('main', null, 'cut')
  const back = drop([...docs.keys()].filter(k => k === 'P/' + id || k === 'K/' + id || k.startsWith('Q/' + id + '.') || k.startsWith(id + '.')), () => RB.go(id, null, 'cut'))
  RB.changed(); return back
}
RB.lockPlan = (id, on) => { if (RB.owner) { put([['K/' + id, on ? 'true' : 'null']]); RB.changed() } }

// ---- Hooks into the board ----

persist = () => {
  // The shared part lives on the server; this browser keeps only the private parts.
  stored(key, JSON.stringify({ ...personal, pad: state.pad, text: state.text, flipped: state.flipped, defaultBg: state.defaultBg }))
  soon()
}
RB.inks = () => [...peers.values()].flatMap(p => p.ink && p.at === cur.plan + '.' + cur.step ? [p.ink] : [])
const historyOwn = historyStep
historyStep = back => { if (target === map && !(back ? past : future).map.length) return; historyOwn(back) }
let view0 = ''
RB.afterLayout = () => {
  place()
  const v = [zoom, x, y].join()
  if (v === view0) return
  view0 = v; if (RB.following && !led) RB.follow(null)
  soon()
}

// ---- Cursors, pings, following ----

let mine = null, sent = '', sentStroke = null, sentPoints = 0, trail = [], fresh1 = false, pinged = null, led = false
function present(force) {
  if (!ready) return
  const d = { p: mine, at: cur.plan + '.' + cur.step, v: RB.where() }, s = active()
  if (RB.following) d.f = RB.following
  if (RB.presenting) d.show = 1
  if (moving?.name && !ghost.hidden) d.h = moving.name
  if (s) {
    stamp(s)
    if (s !== sentStroke || force) { sentStroke = s; sentPoints = 0 }
    const add = s.pts.slice(sentPoints, sentPoints + 4000)
    d.k = [s.id, s.c, r1(s.w), sentPoints, add.flat(), s.k ?? '']
    sentPoints += add.length
  } else sentStroke = null
  if (trail.length) { d.z = [fresh1 ? 1 : 0, ...trail.flat().map(Math.round)]; trail = []; fresh1 = false }
  if (pinged) { d.g = pinged; pinged = null }
  const text = JSON.stringify(d)
  if (text === sent && !force) return
  sent = text
  ws.send('{"t":"p","d":' + text + '}')
}
RB.laserAt = (pt, begin) => { RB.laser('me', RB.color(RB.me), [pt], begin); if (begin) fresh1 = true; trail.push(pt); soon() }
RB.ping = (type, pt) => { pinged = [type, Math.round(pt[0]), Math.round(pt[1])]; present(true); RB.showPing(type, pt, RB.me) }
addEventListener('pointermove', e => {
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
  const was = [p.at, p.show, p.f].join()
  try {
    p.at = typeof d.at === 'string' ? d.at.slice(0, 40) : 'main.1'
    p.v = Array.isArray(d.v) ? [num(d.v[0], 1, 6), num(d.v[1], -MAP, 2 * MAP), num(d.v[2], -MAP, 2 * MAP)] : null
    p.f = d.f === RB.me?.id
    const shows = d.show === 1; if (shows && !p.show && !RB.following && !RB.presenting) RB.invite?.(p); p.show = shows
    const to = d.p ? [num(d.p[0], -MAP, 2 * MAP), num(d.p[1], -MAP, 2 * MAP)] : null
    if (to && !p.to) p.spot = to.slice()
    p.to = to
    const hero = typeof d.h === 'string' && portraits.has(d.h) ? d.h : ''
    if (hero !== p.hero) { p.hero = hero; p.pic.hidden = !hero; if (hero) p.pic.src = portraits.get(hero).src }
    const had = p.ink
    if (Array.isArray(d.k)) {
      const [id, c, w, start, add, k] = d.k
      const pts = add.length ? points(add) : []
      if (p.ink?.id !== id) p.ink = { id: String(id), c: ink(c), w: num(w, .5, 400), pts: [], ...(typeof k === 'string' ? kind(k) : {}) }
      p.ink.pts.length = Math.min(p.ink.pts.length, num(start, 0, 1e6))
      if (p.ink.pts.length < 60000) p.ink.pts.push(...pts)
      if (!p.ink.pts.length) p.ink = null
    } else p.ink = null
    if (had || p.ink) RB.draw()
    const together = p.at === cur.plan + '.' + cur.step
    if (together && Array.isArray(d.z) && d.z.length > 2) RB.laser(p.id, RB.color(p), points(d.z.slice(1, 801)), d.z[0] === 1)
    if (together && Array.isArray(d.g) && Object.hasOwn(PINGS, d.g[0])) RB.showPing(d.g[0], [num(d.g[1], 0, MAP), num(d.g[2], 0, MAP)], p)
  } catch { p.ink = null }
  if (was !== [p.at, p.show, p.f].join()) RB.changed()
  if (RB.following === from) keepUp(p)
  glide()
}
function keepUp(p) {
  const [plan, step] = (p.at ?? '').split('.')
  led = true
  try {
    if (step && p.at !== cur.plan + '.' + cur.step && RB.plans().some(q => q.id === plan)) RB.go(plan, step)
    if (p.v) { const at = RB.where(); if (p.v.some((n, i) => Math.abs(n - at[i]) > (i ? 1 : .01))) follow(p.v) }
  } finally { led = false }
}
let chase = 0, aim = null
function follow(v) {
  aim = v; if (chase) return
  const step = () => {
    chase = 0; if (!RB.following || !aim) return
    const at = RB.where(), next = aim.map((n, i) => at[i] + (n - at[i]) * .22), close = aim.every((n, i) => Math.abs(n - at[i]) < (i ? 1.5 : .01))
    led = true; RB.look(...(close ? aim : next), 0); led = false
    if (!close) chase = requestAnimationFrame(step); else aim = null
  }
  chase = requestAnimationFrame(step)
}
RB.follow = id => {
  RB.following = id; aim = null; const p = peers.get(id)
  if (p) keepUp(p)
  RB.changed(); soon()
}
let gliding = 0
function glide() {
  if (gliding) return
  const step = () => {
    let busy = false
    for (const p of peers.values()) if (p.to) for (const i of [0, 1]) {
      const left = p.to[i] - p.spot[i]
      if (Math.abs(left) > .5) { p.spot[i] += left * .4; busy = true } else p.spot[i] = p.to[i]
    }
    place()
    gliding = busy ? requestAnimationFrame(step) : 0
  }
  gliding = requestAnimationFrame(step)
}
function place() {
  for (const p of peers.values()) {
    p.el.hidden = !p.to || p.at !== cur.plan + '.' + cur.step
    if (p.to) p.el.style.transform = `translate(${RB.toView(...p.spot).join('px,')}px)`
  }
  // A ping out of view waits at the edge, on the side it is on.
  const edge = (n, size) => Math.max(34, Math.min(size - 34, n))
  for (const el of view.querySelectorAll('.ping')) { const [a, b] = RB.toView(...el.at); el.style.transform = `translate(${edge(a, view.clientWidth)}px,${edge(b, view.clientHeight)}px)` }
}
RB.place = place

// ---- People ----

function addPeer({ id, name, color }) {
  const tag = make('span', { textContent: name }), pic = make('img', { alt: '', hidden: true })
  const el = make('div', { className: 'liveCursor', hidden: true })
  el.innerHTML = '<svg width="27" height="32" viewBox="0 0 200 240"><path d="M12 10V228Q58 208 76 166Q86 140 122 150Q156 158 194 134Z" fill="var(--c)" stroke="#0d0a08" stroke-width="17" stroke-linejoin="round"/><path d="M14 72L62 92L90 150M62 92L64 44" fill="none" stroke="#0d0a08" stroke-width="10" stroke-linecap="round"/></svg>' // the game's own pointer
  el.style.setProperty('--c', COLORS[color % COLORS.length])
  el.append(tag, pic); view.append(el)
  peers.set(id, { id, name, color, el, tag, pic, hero: '', to: null, spot: [0, 0], ink: null, at: '' })
}
function dropPeers() { for (const p of peers.values()) p.el.remove(); peers.clear() }
RB.rename = n => {
  n = n.trim().slice(0, 24); if (n === RB.name) return
  RB.name = n; stored(NAME_KEY, n); if (RB.me) RB.me.name = n || guest
  if (ready) ws.send(JSON.stringify({ t: 'name', name: n || guest }))
  RB.changed()
}

// ---- Earlier copies, for the owner ----

let copyList = null, peeked = null
const copies = new Map()
RB.copies = () => new Promise(r => { copyList = r; ws.send('{"t":"copies"}') })
RB.peekAt = async at => {
  if (at === null) { if (peek) { peek = null; load('step'); settle() } return true }
  flush()
  const doc = copies.get(at) ?? await new Promise(r => { peeked?.(undefined); peeked = r; ws.send(JSON.stringify({ t: 'peek', at })) })
  if (!doc) return false
  copies.set(at, doc); if (copies.size > 12) copies.delete(copies.keys().next().value)
  peek = new Map(Object.entries(doc).map(([k, v]) => [k, JSON.stringify(v)]))
  if (!RB.plans().some(p => p.id === cur.plan) || !RB.steps().some(s => s.id === cur.step)) { cur = { plan: 'main', step: RB.steps('main')[0].id }; prefix = cur.plan + '.' + cur.step + '/' }
  load('step'); RB.changed(); return true
}
RB.restore = at => { peek = null; load('now'); ws.send(JSON.stringify({ t: 'restore', at })) }

// ---- Connection ----

function connect() {
  clearTimeout(retry)
  const s = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/routebook')
  s.onopen = () => s.send(JSON.stringify({ t: 'join', name: RB.name || guest, key: stored(OWNER_KEY) || '' }))
  s.onmessage = e => { if (s === ws) { heard = Date.now(); hear(JSON.parse(e.data)) } }
  s.onclose = () => {
    if (s !== ws) return
    ready = false; clearInterval(beat); RB.following = null
    dropPeers(); RB.draw()
    retry = setTimeout(connect, Math.min(15000, 400 * 2 ** tries++) * (.7 + Math.random() * .6))
    RB.changed()
  }
}
RB.ready = () => ready
function wake() { if (!ready && ws?.readyState !== WebSocket.CONNECTING && ws?.readyState !== WebSocket.OPEN) { tries = 0; connect() } }
addEventListener('online', wake)
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })

function hear(m) {
  if (m.t === 'welcome') {
    if (m.v !== VERSION && Date.now() - (stored('routebook.reloaded') || 0) > 60000) { stored('routebook.reloaded', Date.now()); return location.reload() }
    const first = !welcomed
    if (!first) flush() // what changed here while the connection was down
    RB.me = m.you; RB.owner = m.owner; ready = true; tries = 0; sent = ''
    if (!m.owner && stored(OWNER_KEY)) stored(OWNER_KEY, null)
    dropPeers(); m.peers.forEach(addPeer)
    welcomed = true
    const doc = new Map(Object.entries(m.doc))
    for (const k of docs.keys()) if (!doc.has(k)) doc.set(k, null)
    if (first) {
      // What was drawn before the connection was there goes on the step that opens.
      const early = snapshot(); prefix = ' '; apply(doc)
      if (!RB.plans().some(p => p.id === cur.plan)) cur.plan = 'main'
      cur.step = RB.steps()[0].id; prefix = cur.plan + '.' + cur.step + '/'
      if (RB.canEdit()) for (const [k, v] of early) if (!docs.has(prefix + k)) put([[prefix + k, v]])
      const mid = drag; load('cut'); drag = mid && mid.pan !== false ? mid : null
      if (hash.get('owner') && m.owner) notifyBoard('This browser can now lock plans and bring back earlier copies. Both are under Plans.')
    } else {
      apply(doc)
      const mineStill = [...unacked].map(([k, { v }]) => [k, v])
      unacked.clear(); send(mineStill); flush()
    }
    clearInterval(beat)
    beat = setInterval(() => {
      if (Date.now() - heard > 32000) ws.close()
      else if (ready) ws.send('{"t":"ping"}')
    }, 15000)
    present(true); settle()
  } else if (m.t === 'set') { flush(); apply(Object.entries(m.kv)) }
  else if (m.t === 'ack') { for (const [k, u] of unacked) if (u.n <= m.n) unacked.delete(k) }
  else if (m.t === 'p') moved(m.from, m.d)
  else if (m.t === 'join') { addPeer(m.peer); present(true); notifyBoard(m.peer.name + ' joined'); RB.changed() }
  else if (m.t === 'leave') {
    const p = peers.get(m.id)
    if (p) { p.el.remove(); peers.delete(m.id); if (RB.following === m.id) RB.follow(null); RB.draw(); notifyBoard(p.name + ' left'); RB.changed() }
  } else if (m.t === 'name') {
    const p = peers.get(m.id)
    if (p) { p.name = p.tag.textContent = m.name; RB.changed() }
  } else if (m.t === 'copies') copyList?.(m.at)
  else if (m.t === 'peek') { peeked?.(m.doc); peeked = null }
  else if (m.t === 'full' || m.t === 'locked') {
    notifyBoard(m.t === 'full' ? 'The Routebook is full. Delete an old plan to make room.' : 'This plan is locked')
    unacked.clear(); ws.close() // comes back with everything as everyone else has it
  } else if (m.t === 'busy') notifyBoard('Too many people are here right now. Trying again.')
}

/** A board someone made here before the board was shared: they can add it, once, as a plan of its own. */
RB.hasOwn = () => ready && !!(personal.map?.length || personal.markers?.length || personal.labels?.length || personal.waves?.some(p => p !== null) || Object.keys(personal.fallen ?? {}).length)
const empty = () => ({ map: [], markers: [], labels: [], waves: [null, null, null], fallen: {} })
RB.addOwn = () => {
  RB.addPlan('My old board')
  Object.assign(state, empty(), JSON.parse(JSON.stringify({ map: personal.map ?? [], markers: personal.markers ?? [], labels: personal.labels ?? [], waves: personal.waves ?? [null, null, null], fallen: personal.fallen ?? {} })))
  for (const o of [...state.map, ...state.labels]) delete o.id
  Object.assign(personal, empty()); normalizeStructures(); syncBuildings(); background(); refreshRoster(); readWave(); persist()
}

Object.assign(state, empty())
syncBuildings(); background(); refreshRoster(); readWave()
history.replaceState(null, '', cur.plan === 'main' ? location.pathname : '#plan=' + cur.plan)
addEventListener('hashchange', () => { const plan = new URLSearchParams(location.hash.slice(1)).get('plan'); if (plan && RB.plans().some(p => p.id === plan)) RB.go(plan, null) })
RB.connect = connect
})()
