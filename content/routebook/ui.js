// The controls of Quinn's Routebook: the tool rail, steps, the shelf of plans, pings, following and
// presenting. Athion's addition, added last by src/app/routebook/route.ts; looks are in skin.css.
(() => {
'use strict'
const { make, MAP, stored } = RB
const phone = matchMedia('(max-width:900px),(max-height:500px) and (pointer:coarse)')
const sideways = matchMedia('(max-height:500px) and (pointer:coarse) and (orientation:landscape)')
const on = (el, name, yes) => el.classList.toggle(name, !!yes)

// ---- Icons: the game's own, and a few it has no need for, drawn to match ----

const DRAWN = {
  line: '<path d="M4 18.5C8 5 13 23 20 6" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>',
  arrow: '<path d="M3.2 18.4L14.6 7H8.4V3.5h12.1v12.1H17V9.4L5.6 20.8Z"/>',
  dash: '<path d="M4 20L20 4" fill="none" stroke="currentColor" stroke-width="3.6" stroke-dasharray="5.4 3.2"/>',
  zone: '<path d="M5 8l8-4.4L20.4 10l-3 9.4L6.6 20.4Z" fill-opacity=".35" stroke="currentColor" stroke-width="2.2" stroke-dasharray="4 2.2"/>',
  pen: '<path d="M2.6 21.4l1.7-6.6L15.8 3.3a2.2 2.2 0 0 1 3.1 0l1.8 1.8a2.2 2.2 0 0 1 0 3.1L9.2 19.7Z"/>',
  erase: '<path fill-rule="evenodd" d="M9 20.6L2.8 14.4a2 2 0 0 1 0-2.8l8.8-8.8a2 2 0 0 1 2.8 0l6.8 6.8a2 2 0 0 1 0 2.8L15.6 18H22v2.6ZM5.4 13l4.7 4.7h1.8l1.7-1.7-6.1-6.1Z"/>',
  text: '<path d="M4 3.6h16V9h-2.5L17 6.6h-3.3v10.9l2.4.7v2.2H7.9v-2.2l2.4-.7V6.6H7L6.5 9H4Z"/>',
  laser: '<path d="M2 21.4C6.6 19 9.8 15.2 13.8 8.4l3 2C12.3 17.2 8 20.6 2 21.4Z"/><circle cx="17.6" cy="6.2" r="4"/>',
  undo: '<path d="M9.2 2.6L2 9.2l7.2 6.6v-4.4h4a4.1 4.1 0 0 1 0 8.2H7.6v3h5.6a7.1 7.1 0 0 0 0-14.2h-4Z"/>',
  lock: '<path fill-rule="evenodd" d="M6 10V7.6a6 6 0 0 1 12 0V10h1.6v11.4H4.4V10Zm3 0h6V7.6a3 3 0 0 0-6 0Z"/>',
  fit: '<path d="M3 3h7v3H6v4H3ZM14 3h7v7h-3V6h-4ZM3 14h3v4h4v3H3ZM18 14h3v7h-7v-3h4Z"/>',
  minus: '<path d="M4 10.3h16v3.4H4Z"/>', plus: '<path d="M4 10.3h6.3V4h3.4v6.3H20v3.4h-6.3V20h-3.4v-6.3H4Z"/>',
}
DRAWN.redo = DRAWN.undo
function icon(name) {
  const el = make('i', { className: 'ic' }); el.dataset.i = name
  if (DRAWN[name]) el.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor">' + DRAWN[name] + '</svg>'
  else el.style.setProperty('--i', `url(/routebook/i/${name}.svg)`)
  return el
}
/** Gives a button a picture; its words stay for screen readers and, where there is room, on screen. */
function dress(b, name, words, title) { b.replaceChildren(icon(name), make('span', { textContent: words })); b.title = title ?? words; b.setAttribute('aria-label', words); return b }
const button = (name, words, onclick, title) => Object.assign(dress(make('button', { type: 'button' }), name, words, title), { onclick })

// ---- Header ----

// The side panel is a page of the shop's catalogue: tabs down its edge, a torn strip across the top.
const nav = document.querySelector('nav'), aside = nav.parentElement
const page = make('div', { id: 'page' }, ...[...aside.children].filter(c => c !== nav)), strip = make('div', { id: 'strip', ariaHidden: 'true' }, make('strong'))
aside.append(strip, page)

const planBtn = make('button', { id: 'planBtn', title: 'All plans', onclick: () => openShelf() })
document.querySelector('header b').after(planBtn)
const faces = make('div', { id: 'liveFaces' }), liveBtn = make('button', { id: 'liveBtn', title: "Who's here, and your name", onclick: () => { paintPeople(); people.showModal() } })
present.before(faces, liveBtn)
dress(present, 'play', 'Present'); dress(download, 'download', 'Export', 'Save this step as a picture')
for (const [b, i] of [[board, 'eye'], [wavesTab, 'lanes'], [heroesTab, 'player'], [notes, 'book'], [sizesTab, 'gear']]) dress(b, i, b.textContent)
const TABS = [[board, 'eye'], [wavesTab, 'lanes'], [heroesTab, 'player'], [notes, 'book'], [sizesTab, 'gear']]
let stamped = null
const stampStrip = () => { const i = TABS.find(([b]) => b.classList.contains('on'))?.[1]; if (!i || i === stamped) return; stamped = i; strip.replaceChildren(icon(i), strip.querySelector('strong'), icon(i)); page.scrollTop = 0 }
new MutationObserver(stampStrip).observe(nav, { attributes: true, subtree: true, attributeFilter: ['class'] }); stampStrip()

// ---- Quinn's panels, in the game's words and colors: allies are cream, enemies red ----

const [ally, enemy] = newTeam.children
ally.textContent = 'Allies'; enemy.textContent = 'Enemies'
ally.style.color = teamInk.blue; enemy.style.color = teamInk.red
station.querySelectorAll('p:last-child span').forEach((s, i) => { s.style.color = i ? teamInk.red : teamInk.blue })
;[...lanePick.children].forEach((b, i) => { b.style.color = ''; b.style.setProperty('--coin', `url(/routebook/i/lane-${['yellow', 'blue', 'green'][i]}.svg)`) })
const quinnsWave = readWave
readWave = () => { quinnsWave(); waveSlider.style.setProperty('--lane', laneInk[lane]) }
// The list of what the map shows, each with the very marker it turns on.
for (const id of ['lanes', 'camps', 'vaults', 'boxes', 'boss', 'buffs', 'shops', 'underground', 'tunnels', 'underBoxes']) document.getElementById(id).parentElement.querySelector('i')?.replaceWith(RB.mark(id))
elements.querySelector('div').replaceWith(make('div', { id: 'tiers' }, ...[1, 2, 3].map(n => make('span', {}, RB.mark('tier' + n), 'Tier ' + n))))
if (!phone.matches) elements.open = true
for (const [t, b] of controls) b.style.setProperty('--c', t.c)
const quinnsSync = syncBuildings
syncBuildings = () => { quinnsSync(); const n = Object.keys(state.fallen).length; defenseCount.textContent = 'Structures' + (n ? ' · ' + n + ' down' : '') }
syncBuildings()
;['yellow', 'blue', 'green'].forEach((lane, i) => dress(jumps.children[i], 'lane-' + lane, lane[0].toUpperCase() + lane.slice(1) + ' lane').classList.add('lane'))
dress(minus, 'minus', 'Zoom out'); dress(plus, 'plus', 'Zoom in'); dress(fit, 'fit', 'Fit the map'); focusMap.hidden = true
const zoomer = document.querySelector('footer'); zoomer.classList.add('over'); zoomer.append(fit, plus, pct, minus)
document.querySelector('#help p').append(make('br'), 'Middle-click, or hold still with the hand, to ping.', make('br'), 'Arrow keys go from step to step. Keys: V hand, P pen, A arrow, D dashes, Z zone, E eraser, T text, G ping, L fading pen.')
document.querySelector('#help').append(make('p', { textContent: 'Lettering, icons and art from Deadlock, © Valve. A fan page; not made by Valve.' }))

const pathsBox = make('input', { type: 'checkbox', id: 'pathsBox', checked: stored('routebook.paths') !== '0' })
RB.trails = pathsBox.checked
pathsBox.onchange = () => { RB.trails = pathsBox.checked; stored('routebook.paths', pathsBox.checked ? '1' : '0'); RB.tick() }
newTeam.after(make('label', { id: 'pathsRow' }, 'Show where heroes came from', pathsBox))
for (const b of roster.children) { b.style.setProperty('--card', `url(${RB.card(b.title)})`); b.lastChild.replaceWith(make('em', { textContent: b.title })) }
const quinnsRoster = refreshRoster
refreshRoster = () => {
  quinnsRoster()
  ;[...placed.children].forEach((row, i) => {
    const m = state.markers[i]; if (!m) return
    row.children[0].title = (m.team === 'red' ? 'Enemy' : 'Ally') + ' · press to switch'
    row.children[1].textContent = m.ult ? 'Ult ready' : 'Ult down'; on(row.children[1], 'ready', m.ult); row.children[1].style.color = ''
    row.style.setProperty('--head', `url(${RB.head(m.name)})`)
    row.lastChild.replaceChildren(icon('x'))
    if (m.r?.length > 1) row.children[1].after(make('button', { textContent: 'Clear path', onclick: () => { delete m.r; updateMarkers() } }))
  })
  counter.textContent = state.markers.length ? 'On the map · ' + state.markers.length : ''
}

// ---- Notices, with an undo where one makes sense ----

const quinnsNotice = notifyBoard
notifyBoard = (text, act, run) => {
  quinnsNotice(text); on(notice, 'act', act)
  if (act) { notice.append(make('button', { textContent: act, onclick: () => { notice.hidden = true; run() } })); clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice.hidden = true }, 7000) }
}
clearBtn.onclick = () => {
  if (drag || !state[target.id].length) return
  remember(target.id); state[target.id] = []; render(target); persist()
  notifyBoard('Drawings on this step cleared', 'Undo', () => historyStep(true))
}

// ---- Tool rail ----

let mode = 'pan', kind = ''
const rail = document.getElementById('drawTools'); rail.classList.add('over')
const byId = id => tools.querySelector(`[data-id="${id}"]`)
dress(byId(2), 'cursor', 'Hand', 'Move the map (V)'); dress(byId(0), 'pen', 'Draw', 'Draw (P)'); dress(byId(1), 'erase', 'Eraser', 'Eraser (E)'); dress(byId(3), 'text', 'Text', 'Label (T)')
const pingTool = button('ping-generic', 'Ping', () => pick('ping'), 'Ping a spot; hold for more (G)'), laserTool = button('laser', 'Fading pen', () => pick('laser'), 'A line that fades (L)')
tools.append(pingTool, laserTool)
dress(undo, 'undo', 'Undo'); dress(redo, 'redo', 'Redo'); clearBtn.textContent = 'Clear all'
const kinds = make('div', { id: 'kinds', className: 'row' })
for (const [k, i, words] of [['', 'line', 'Line'], ['a', 'arrow', 'Arrow'], ['d', 'dash', 'Dashes'], ['z', 'zone', 'Zone']]) { const b = button(i, words, () => { kind = k; pick('pen') }); b.dataset.k = k; kinds.append(b) }
penSettings.prepend(kinds)
const undoRow = undo.parentElement; undoRow.id = 'undoRow'
rail.append(clearBtn); view.append(rail)
const quinnsTools = { pan: 2, pen: 0, erase: 1, text: 3, ping: 2, laser: 2 }, quinnsClick = [...tools.children].map(b => b.onclick)
function pick(m) {
  if (m === 'pen' && mode === 'pen' && RB.picked && phone.matches && RB.penOpen) RB.penOpen = false; else RB.penOpen = m === 'pen'
  RB.picked = true
  if (rail.hidden && !(showing)) tab(false)
  mode = m
  const n = quinnsTools[m]; quinnsClick[[2, 0, 1, 3].indexOf(n)]?.()
  for (const b of tools.children) b.className = ''
  ;({ pan: byId(2), pen: byId(0), erase: byId(1), text: byId(3), ping: pingTool, laser: laserTool })[m].className = 'on'
  for (const b of kinds.children) on(b, 'on', b.dataset.k === kind)
  penSettings.hidden = !RB.penOpen; clearBtn.hidden = m !== 'erase'
  if (m === 'ping' || m === 'laser') map.style.cursor = 'crosshair'
  noteHelp.hidden = true
}
for (const [id, m] of [[2, 'pan'], [0, 'pen'], [1, 'erase'], [3, 'text']]) byId(id).onclick = () => pick(m)
for (const b of colors.children) { const c = b.title; b.onclick = () => { color = c; for (const t of colors.children) on(t, 'chosen', t === b); pick('pen'); RB.penOpen = true; penSettings.hidden = false } }
pick('pan')
/** Keys. */
const KEYS = { v: 'pan', p: 'pen', a: 'pen', d: 'pen', z: 'pen', e: 'erase', t: 'text', g: 'ping', l: 'laser' }
addEventListener('keydown', e => {
  if (e.target.closest?.('input:not([type=range]):not([type=checkbox]),textarea') || document.querySelector('dialog[open]')) return
  if (e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!drag) historyStep(!e.shiftKey); return }
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.key.toLowerCase()
  if (KEYS[k]) { if (k in { p: 1, a: 1, d: 1, z: 1 }) kind = k === 'p' ? '' : k; pick(KEYS[k]) }
  else if ((k === 'arrowleft' || k === 'arrowright') && e.target.type !== 'range') { stop(); RB.stepBy(k === 'arrowleft' ? -1 : 1) }
  else if (k === ' ' && showing && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle() }
  else if (k === 'escape') { closeWheel(); if (RB.following) RB.follow(null) }
})
// A new line takes the kind that is picked. Quinn's code makes the stroke; this names it.
for (const h of ['onpointerdown', 'onpointermove']) { const own = map[h]; map[h] = e => { own(e); const s = RB.active(); if (s && s.k === undefined) { s.k = kind || null; if (kind) RB.draw() } } }

// ---- Pings: a tap with the ping tool, a middle click, or holding still with the hand ----

const HOLD = 420
let press = null, wheel = null
function openWheel(px, py, pt, held) {
  closeWheel()
  const v = view.getBoundingClientRect(), names = Object.keys(RB.PINGS), R = 94
  const cx = Math.max(R + 34, Math.min(v.width - R - 34, px - v.left)), cy = Math.max(R + 34, Math.min(v.height - R - 40, py - v.top))
  const el = make('div', { className: 'wheel over' }); el.style.left = cx + 'px'; el.style.top = cy + 'px'
  const word = make('b', { textContent: 'Ping' }), items = names.map((n, i) => {
    const a = i / names.length * 2 * Math.PI - Math.PI / 2, b = make('button', { type: 'button', title: RB.PINGS[n], onclick: () => { RB.ping(n, pt); closeWheel() } }, icon('ping-' + n), make('span', { textContent: RB.PINGS[n] }))
    b.style.setProperty('--dx', Math.cos(a)); b.style.setProperty('--dy', Math.sin(a)); b.dataset.n = n; b.onpointerenter = () => aim(n); return b
  })
  const wedge = make('i', { className: 'wedge', hidden: true })
  const aim = n => { wheel.on = n; word.textContent = n ? RB.PINGS[n] : 'Ping'; wedge.hidden = !n; if (n) wedge.style.setProperty('--turn', names.indexOf(n) / names.length * 360 + 'deg'); for (const b of items) on(b, 'on', b.dataset.n === n) }
  el.append(wedge, word, ...items); view.append(el)
  wheel = { el, pt, held, on: null, aim, over(x1, y1) { const dx = x1 - v.left - cx, dy = y1 - v.top - cy; aim(Math.hypot(dx, dy) < 40 ? null : names[Math.round((Math.atan2(dy, dx) + Math.PI / 2 + 2 * Math.PI) / (2 * Math.PI) * names.length) % names.length]) } }
}
function closeWheel() { wheel?.el.remove(); wheel = null }
RB.showPing = (type, pt, who) => {
  const el = make('div', { className: 'ping ' + type }, icon('ping-' + type), make('span', { textContent: RB.PINGS[type] + (who && who !== RB.me ? ' · ' + who.name : '') }))
  el.style.setProperty('--c', RB.color(who)); el.at = pt; view.append(el); RB.place()
  setTimeout(() => el.classList.add('out'), 3600); setTimeout(() => el.remove(), 3900)
}
const letGo = RB.letGo = () => { if (press) clearTimeout(press.timer); press = null; if (wheel?.held) closeWheel() }
view.addEventListener('pointerdown', e => {
  if (e.target !== map) { return }
  if (wheel) { closeWheel(); e.stopPropagation(); return }
  const middle = e.button === 1, left = e.button === 0
  if (left && mode === 'laser') {
    e.stopPropagation(); map.setPointerCapture(e.pointerId)
    press = { id: e.pointerId, laser: true }; RB.laserAt(coords(e), true); return
  }
  if (!middle && !(left && (mode === 'ping' || mode === 'pan'))) return
  const pt = coords(e), quick = middle || mode === 'ping'
  if (quick && !middle) { e.stopPropagation(); map.setPointerCapture(e.pointerId) }
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, pt, quick, middle }
  press.timer = setTimeout(() => {
    if (!press || (moving && !press.quick) || drag?.label) return
    if (drag) drag = null
    openWheel(press.x, press.y, pt, true)
  }, HOLD)
}, true)
addEventListener('pointermove', e => {
  if (press?.id !== e.pointerId) return
  if (press.laser) { for (const c of e.getCoalescedEvents?.() ?? [e]) RB.laserAt(coords(c)); return }
  if (wheel) { e.stopPropagation(); wheel.over(e.clientX, e.clientY); return }
  if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) { clearTimeout(press.timer); if (press.quick && !press.middle) { press.x = e.clientX; press.y = e.clientY; press.pt = coords(e) } else press = null }
}, true)
addEventListener('pointerup', e => {
  if (press?.id !== e.pointerId) return
  const p = press; clearTimeout(p.timer); press = null
  if (p.laser) return
  if (wheel) { if (!p.quick) e.stopPropagation(); if (wheel.on) { RB.ping(wheel.on, wheel.pt); closeWheel() } else wheel.held = false }
  else if (p.quick) RB.ping('generic', p.pt)
}, true)
addEventListener('pointercancel', letGo, true)

// ---- Hero paths: dragging a hero that is on the map leaves the way they went ----

let way = null
addEventListener('pointermove', e => {
  if (!moving || moving.source || moving.id !== e.pointerId) { if (!moving) way = null; return }
  const p = coords(e).map(Math.round); way ??= { name: moving.name, pts: [] }
  const last = way.pts.at(-1); if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 26) way.pts.push(p)
}, true)
/** Fewer points for the same shape. */
function thin(pts, tol) {
  if (pts.length < 3) return pts
  let far = 0, at = 0; for (let i = 1; i < pts.length - 1; i++) { const d = distanceSq(pts[i], pts[0], pts.at(-1)); if (d > far) { far = d; at = i } }
  return far <= tol * tol ? [pts[0], pts.at(-1)] : [...thin(pts.slice(0, at + 1), tol).slice(0, -1), ...thin(pts.slice(at), tol)]
}
addEventListener('pointerup', e => {
  if (moving?.id !== e.pointerId) return
  const { name, source, a, b } = moving, far = Math.hypot(e.clientX - a, e.clientY - b) >= 5
  // Let go over a panel, not the map: nothing happens.
  if (far && e.clientX && document.elementFromPoint(e.clientX, e.clientY)?.closest('aside,header,.over')) { moving = null; ghost.hidden = true; refreshRoster(); RB.tick(); way = null; return }
  RB.placed = name
  const m = state.markers.find(m => m.name === name)
  if (m && way?.name === name && !source) {
    const to = coords(e).map(Math.round), from = m.r?.length > 1 ? m.r : [[m.x, m.y].map(Math.round)], start = RB.prev.get(name) ?? from[0]
    if (Math.hypot(to[0] - start[0], to[1] - start[1]) < radius * 1.4) delete m.r // back where they began
    else if (Math.hypot(to[0] - m.x, to[1] - m.y) > radius * 1.4) m.r = thin([...from, ...way.pts, to], 14).slice(0, 180)
    else if (m.r) m.r[m.r.length - 1] = to
  }
  way = null
}, true)

// ---- Steps ----

const stepBar = make('div', { id: 'stepBar', className: 'over' }), chips = make('div', { id: 'chips' })
const addBtn = button('add', 'Add step', () => { if (RB.addStep(false)) notifyBoard('New step. Move the heroes to where they go next.') }, 'Add a step after this one')
addBtn.id = 'addStep'
const prevBtn = button('west', 'Back', () => { stop(); RB.stepBy(-1) }), playBtn = button('play', 'Play', () => toggle()), nextBtn = button('east', 'Next', () => { stop(); RB.stepBy(1) }), wavesBtn = button('lanes', 'Waves', () => { station.hidden = !station.hidden; on(wavesBtn, 'on', !station.hidden) }, 'Wave controls')
const stage = make('div', { id: 'stage' }, prevBtn, playBtn, nextBtn, wavesBtn)
stepBar.append(stage, chips, addBtn); view.append(stepBar)
const stepName = make('input', { maxLength: 32, autocomplete: 'off', enterKeyHint: 'done' }), stepAt = make('input', { maxLength: 8, autocomplete: 'off', placeholder: '8:00', enterKeyHint: 'done' })
const earlier = make('button', { type: 'button', textContent: 'Earlier', onclick: () => { RB.moveStep(editing1, -1); fillStep() } }), later = make('button', { type: 'button', textContent: 'Later', onclick: () => { RB.moveStep(editing1, 1); fillStep() } })
const removeStep = make('button', { type: 'button', textContent: 'Delete', onclick: () => { stepBox.close(); const back = RB.removeStep(editing1); if (back) notifyBoard('Step deleted', 'Undo', back) } })
const stepBox = make('dialog', { id: 'stepBox' }, make('form', { method: 'dialog' }, make('h2', { textContent: 'Step' }),
  make('div', { className: 'pair' }, make('label', {}, 'Name', stepName), make('label', {}, 'Game time', stepAt)),
  make('div', { className: 'row' }, earlier, later, make('button', { type: 'button', textContent: 'Copy step', onclick: () => { stepBox.close(); if (RB.addStep(true)) notifyBoard('Step copied, drawings and all') } }), removeStep),
  make('button', { className: 'main', textContent: 'Done' })))
let editing1 = null
function fillStep() {
  const list = RB.steps(), i = list.findIndex(s => s.id === editing1); if (i < 0) return
  stepBox.querySelector('h2').textContent = 'Step ' + (i + 1); stepName.placeholder = 'First Walker'; earlier.disabled = !i; later.disabled = i === list.length - 1; removeStep.disabled = list.length < 2
  return list[i]
}
function openStep(id) { if (!RB.canEdit()) return; editing1 = id; const s = fillStep(); stepName.value = s.name; stepAt.value = s.at; stepBox.showModal() }
stepBox.onclose = () => { const s = RB.steps().find(s => s.id === editing1); if (s && (s.name !== stepName.value.trim() || s.at !== stepAt.value.trim())) RB.editStep(editing1, { name: stepName.value, at: stepAt.value }) }
let shown = ''
function paintSteps() {
  const list = RB.steps(), { plan, step } = RB.cur(), edit = RB.canEdit()
  chips.replaceChildren(...list.map((s, i) => {
    const here = [...RB.peers.values()].filter(p => p.at === plan + '.' + s.id)
    const b = make('button', { type: 'button', title: s.id === step ? 'Name, time, order' : RB.stepName(s, i), onclick: () => { stop(); if (s.id !== step) RB.go(plan, s.id); else if (!showing) openStep(s.id) } }, make('b', { textContent: i + 1 }), make('span', { textContent: [s.at, s.name].filter(Boolean).join('  ') || 'Step ' + (i + 1) }))
    if (here.length) b.append(make('u', {}, ...here.slice(0, 4).map(p => { const d = make('s'); d.style.setProperty('--c', RB.color(p)); return d })))
    on(b, 'on', s.id === step); if (s.id === step) b.setAttribute('aria-current', 'step'); return b
  }))
  addBtn.hidden = !edit; on(stepBar, 'one', list.length < 2)
  const i = list.findIndex(s => s.id === step); prevBtn.disabled = i <= 0; nextBtn.disabled = i >= list.length - 1; playBtn.hidden = prevBtn.hidden = nextBtn.hidden = list.length < 2
  if (shown !== plan + step) { shown = plan + step; const c = chips.children[i]; if (c) chips.scrollTo({ left: c.offsetLeft - chips.offsetLeft - (chips.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' }) }
}

// ---- Presenting ----

let playing = 0
function toggle() {
  if (playing) return stop()
  const list = RB.steps(); if (list.length < 2) return
  const next = () => { playing = setTimeout(next, 3400); if (!RB.stepBy(1)) stop(); else if (RB.steps().at(-1).id === RB.cur().step) stop() }
  if (list.at(-1).id === RB.cur().step) { RB.go(RB.cur().plan, list[0].id); playing = setTimeout(next, 1800) } else next()
  dress(playBtn, 'pause', 'Pause')
}
function stop() { clearTimeout(playing); playing = 0; dress(playBtn, 'play', 'Play') }
const quinnsPresent = present.onclick, quinnsExit = exitShow.onclick
present.onclick = () => {
  if (RB.following) RB.follow(null)
  quinnsPresent(); station.classList.add('over'); station.hidden = RB.steps().length > 1 || state.waves.every(p => p === null); on(wavesBtn, 'on', !station.hidden)
  pick('laser') // to point with
  RB.presenting = true; RB.look(1, MAP / 2, MAP / 2, 0); paintSteps(); relayout(); RB.changed()
}
dress(exitShow, 'x', 'Exit', 'Stop presenting')
exitShow.onclick = () => { stop(); quinnsExit(); pick('pan'); if (!rail.hidden && phone.matches) document.body.classList.add('shut'); RB.presenting = false; paintSteps(); relayout(); RB.changed() }

// ---- Who's here ----

const nameBox = make('input', { maxLength: 24, autocomplete: 'nickname', placeholder: RB.guest, value: RB.name }), list = make('ul', { id: 'livePeople' })
const people = make('dialog', { id: 'liveBox' }, make('form', { method: 'dialog' }, make('h2', { textContent: "Who's here" }), make('p', { textContent: 'Everyone on this page shares the same plans. Follow someone to see what they see.' }), list, make('label', {}, 'Your name', nameBox), make('button', { className: 'main', textContent: 'Done' })))
people.onclose = () => RB.rename(nameBox.value)
const whereabouts = p => { const [plan, step] = (p.at || '').split('.'), at = RB.plans().find(q => q.id === plan), steps = RB.steps(plan), i = steps.findIndex(s => s.id === step); return at ? at.name + (steps.length > 1 && i >= 0 ? ', ' + RB.stepName(steps[i], i).replace(/^Step/, 'step') : '') : '' }
const follow = id => { people.close(); RB.follow(RB.following === id ? null : id) }
const letter = name => [...name.replace(/^Guest /, '')][0]?.toUpperCase() ?? '?'
function paintPeople() {
  const row = (p, mine) => {
    const el = make('li', {}, make('s', { textContent: letter(p.name) }), make('div', {}, make('strong', { textContent: p.name + (mine ? ' (you)' : '') }), make('small', { textContent: mine ? '' : (p.show ? 'Presenting ' : '') + whereabouts(p) + (p.f ? ' · follows you' : '') })))
    el.style.setProperty('--c', RB.color(p)); if (!mine) el.append(make('button', { type: 'button', textContent: RB.following === p.id ? 'Stop' : 'Follow', onclick: () => follow(p.id) })); return el
  }
  list.replaceChildren(...(RB.me ? [row({ ...RB.me, name: RB.name || RB.guest }, true)] : []), ...[...RB.peers.values()].map(p => row(p)))
}

// ---- What the map is showing, when it isn't simply yours ----

const banner = make('div', { id: 'banner', className: 'over', hidden: true }); view.append(banner)
let invited = null
RB.invite = p => { invited = p.id; RB.changed(); setTimeout(() => { if (invited === p.id) { invited = null; RB.changed() } }, 15000) }
function paintBanner() {
  const say = (color, text, act, run) => { banner.style.setProperty('--c', color); banner.replaceChildren(make('span', { textContent: text }), ...(act ? [make('button', { textContent: act, onclick: run })] : [])); banner.hidden = false }
  const p = RB.peers.get(RB.following), q = RB.peers.get(invited)
  on(view, 'led', p); if (p) view.style.setProperty('--led', RB.color(p))
  if (p) say(RB.color(p), 'Following ' + p.name, 'Stop', () => RB.follow(null))
  else if (q?.show) say(RB.color(q), q.name + ' is presenting', 'Watch', () => { invited = null; RB.follow(q.id) })
  else if (!past1 && !RB.canEdit()) say('#E7B659', 'This plan is locked', 'Make a copy', () => copyPlan())
  else banner.hidden = true
}

// ---- The shelf of plans ----

const copyPlan = () => { const p = RB.plans().find(p => p.id === RB.cur().plan); RB.addPlan(p.name.slice(0, 33) + ' (copy)', p.id); shelf.close(); notifyBoard('This copy is a plan of its own') }
const rows = make('div', { id: 'plans' }), oldBtn = make('button', { type: 'button', textContent: 'Add my old board', title: 'The board you had in this browser before it was shared', onclick: () => { RB.addOwn(); shelf.close() } })
const pastBtn = button('time_early', 'Earlier copies', () => openPast())
const shelf = make('dialog', { id: 'shelf' }, make('div', { className: 'head' }, make('h2', { textContent: 'Plans' }), button('x', 'Close', () => shelf.close())), rows,
  make('div', { className: 'foot' }, make('button', { type: 'button', className: 'main', textContent: 'New plan', onclick: () => { RB.addPlan('New plan'); paintShelf(); const n = rows.querySelector('.open input'); n?.select() } }), oldBtn, pastBtn, make('button', { type: 'button', className: 'back', onclick: () => shelf.close() }, make('kbd', { textContent: 'Esc' }), 'Back')))
function openShelf() { stop(); paintShelf(); shelf.showModal(); rows.querySelector('.open')?.scrollIntoView({ block: 'nearest' }) }
function paintShelf() {
  const cur = RB.cur().plan; let typing = shelf.contains(document.activeElement) && document.activeElement.tagName === 'INPUT'
  if (typing) return
  rows.replaceChildren(...RB.plans().map(p => {
    const steps = RB.steps(p.id), open = p.id === cur, locked = RB.locked(p.id), here = [...RB.peers.values()].filter(q => q.at?.split('.')[0] === p.id)
    const pic = make('canvas', { width: 258, height: 258 }); RB.thumb(pic, RB.read(p.id, steps[0].id))
    const sub = make('small', {}, (steps.length === 1 ? '1 step' : steps.length + ' steps') + (here.length ? ' · ' + here.slice(0, 3).map(q => q.name).join(', ') + (here.length > 3 ? ' and ' + (here.length - 3) + ' more' : '') : ''))
    const name = open && RB.canEdit() ? make('input', { value: p.name, maxLength: 40, title: 'Rename', enterKeyHint: 'done', onchange: e => RB.renamePlan(p.id, e.target.value), onkeydown: e => { if (e.key === 'Enter') e.target.blur() } }) : make('strong', { textContent: p.name })
    const el = make('div', { className: 'plan' + (open ? ' open' : '') }, pic, make('div', { className: 'what' }, name, sub))
    if (locked) el.append(icon('lock'))
    if (!open) { el.tabIndex = 0; el.role = 'button'; el.onclick = () => { shelf.close(); RB.go(p.id, null) }; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.onclick() } }; return el }
    const acts = make('div', { className: 'acts' }, make('button', { type: 'button', textContent: 'Copy', title: 'Make a plan like this one', onclick: copyPlan }), make('button', { type: 'button', textContent: 'Link', title: 'Copy a link that opens this plan', onclick: () => { navigator.clipboard?.writeText(location.origin + '/routebook' + (p.id === 'main' ? '' : '#plan=' + p.id)); shelf.close(); notifyBoard('Link copied') } }))
    if (RB.owner) acts.append(make('button', { type: 'button', textContent: locked ? 'Unlock' : 'Lock', title: locked ? 'Let everyone change it again' : 'Only you can change it', onclick: () => { RB.lockPlan(p.id, !locked); paintShelf() } }))
    if (p.id !== 'main' && RB.canEdit()) acts.append(make('button', { type: 'button', textContent: 'Delete', onclick: () => { shelf.close(); const back = RB.removePlan(p.id); if (back) notifyBoard('“' + p.name + '” deleted', 'Undo', back) } }))
    el.append(acts); return el
  }))
  oldBtn.hidden = !RB.hasOwn(); pastBtn.hidden = !RB.owner
}

// ---- Earlier copies, for the owner: slide back through them, see each one, bring one back ----

let past1 = null
const slider = make('input', { type: 'range', min: 0, step: 1, ariaLabel: 'Earlier copies' }), when = make('strong')
const pastBar = make('div', { id: 'pastBar', className: 'over', hidden: true }, make('div', {}, when, make('small', { textContent: 'Every plan, as it was' })), slider, make('div', { className: 'row' }, make('button', { textContent: 'Close', onclick: () => closePast() }), make('button', { className: 'main', textContent: 'Bring this back', onclick: () => { const at = past1[slider.value]; RB.restore(at); closePast(true); notifyBoard('Brought back ' + stampOf(at) + '. What was here before is now the newest copy.') } })))
view.append(pastBar)
const stampOf = at => new Date(at * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
let asking = false
async function showPast() {
  when.textContent = stampOf(past1[slider.value])
  if (asking) return
  asking = true
  for (let at; past1 && at !== past1[slider.value];) { at = past1[slider.value]; await RB.peekAt(at) }
  asking = false; if (!past1) RB.peekAt(null)
}
slider.oninput = showPast
async function openPast() {
  shelf.close(); const all = await RB.copies()
  if (!all.length) return notifyBoard('No earlier copies yet. One is kept every few minutes while things change.')
  past1 = all; relayout(); slider.max = all.length - 1; slider.value = all.length - 1; pastBar.hidden = false; document.body.classList.add('past'); showPast()
}
function closePast(kept) { past1 = null; relayout(); pastBar.hidden = true; document.body.classList.remove('past'); if (!kept) RB.peekAt(null) }

for (const d of [people, shelf, stepBox]) { d.addEventListener('keydown', e => e.stopPropagation()); d.addEventListener('click', e => { if (e.target === d) d.close() }); document.body.append(d) }

// ---- All of it, whenever something changes ----

let painting = 0
RB.changed = () => { painting ||= requestAnimationFrame(paint) }
function paint() {
  painting = 0
  const n = RB.peers.size + 1, plan = RB.plans().find(p => p.id === RB.cur().plan)
  liveBtn.textContent = RB.ready() ? 'Live · ' + n : 'Connecting…'; on(liveBtn, 'on', RB.ready())
  planBtn.replaceChildren(make('span', { textContent: plan?.name ?? '' }), ...(plan && RB.locked(plan.id) ? [icon('lock')] : []), icon('down'))
  faces.replaceChildren(...[...RB.peers.values()].slice(0, 5).map(p => {
    const b = make('button', { textContent: letter(p.name), title: 'Follow ' + p.name, onclick: () => follow(p.id) })
    b.style.setProperty('--c', RB.color(p)); on(b, 'on', RB.following === p.id); return b
  }))
  paintSteps(); paintBanner(); if (people.open) paintPeople(); if (shelf.open) paintShelf()
}

// ---- Room for the map between the controls. It glides when that changes. ----

function room() {
  const top = document.querySelector('header').offsetHeight, side = aside.offsetWidth
  if (showing) return sideways.matches ? { l: 66, t: 8, r: 66, b: 72 } : phone.matches ? { l: 4, t: 60, r: 4, b: 150 } : { l: 84, t: 18, r: 84, b: 88 }
  if (past1) return phone.matches ? { l: 10, t: top + 8, r: 10, b: sideways.matches ? 90 : 250 } : { l: 84, t: top, r: side + 66, b: 150 }
  const h = view.clientHeight, shut = document.body.classList.contains('shut')
  if (sideways.matches) return shut ? { l: 300, t: 8, r: 124, b: 8 } : { l: 66, t: top + 4, r: side + 6, b: 8 }
  if (phone.matches) return { l: 4, t: top + 58, r: 4, b: shut ? 128 : Math.min(h * .58, 450) + 4 }
  return { l: 84, t: top - 4, r: side + 66, b: 82 }
}
let now = null, going = 0
RB.insets = () => now ??= room()
function relayout() {
  cancelAnimationFrame(going)
  const from = { ...RB.insets() }, to = room(), t0 = performance.now(), ms = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 260
  const step = () => {
    const t = ms ? Math.min(1, (performance.now() - t0) / ms) : 1, e = 1 - (1 - t) ** 3
    now = Object.fromEntries(Object.keys(to).map(k => [k, from[k] + (to[k] - from[k]) * e])); layout()
    if (t < 1) going = requestAnimationFrame(step)
  }
  step()
}
let was = document.body.className
new MutationObserver(() => { const is = document.body.className; if (is !== was) { was = is; relayout() } }).observe(document.body, { attributeFilter: ['class'] })
new ResizeObserver(() => { cancelAnimationFrame(going); now = room(); layout() }).observe(view)

now = room(); RB.look(1, MAP / 2, MAP / 2, 0); refreshRoster(); paint()
RB.connect()
if (RB.firstVisit) notifyBoard('Everyone here shares these plans, live')
})()
