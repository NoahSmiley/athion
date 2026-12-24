// Phones and tablets for Quinn's Routebook. Athion's addition, added after index.html by
// src/app/routebook/route.ts; like live.js it uses that file's globals and leaves the file alone.
// Any touch screen: two fingers zoom and move the map, taps have finger-sized targets, a tap on a
// hero toggles their ult. Phones also get their own layout (skin.css): the side panel is a sheet that
// opens from its tabs, over a map that fills the screen.
(() => {
'use strict'
if (typeof state !== 'object' || typeof layout !== 'function' || typeof heroDown !== 'function') return

const PHONE = '(max-width:900px),(max-height:500px) and (pointer:coarse)' // as in skin.css
const phone = matchMedia(PHONE)
const add = (tag, props) => document.head.appendChild(Object.assign(document.createElement(tag), props))

document.querySelector('meta[name=viewport]').content = 'width=device-width,initial-scale=1,viewport-fit=cover'
add('meta', { name: 'theme-color', content: '#10130D' })


// ---- Phone layout ----

const nav = document.querySelector('nav')
const shut = on => { document.body.classList.toggle('shut', on); if (on) tab(false) }
nav.addEventListener('click', e => {
  const b = e.target.closest('button')
  if (!b || !phone.matches) return
  const open = !document.body.classList.contains('shut')
  if (open && b.classList.contains('on')) { e.stopPropagation(); shut(true) }
  else document.body.classList.remove('shut')
}, true)
phone.addEventListener('change', () => { if (phone.matches) shut(true); else document.body.classList.remove('shut') })
if (phone.matches) shut(true)
new ResizeObserver(() => layout()).observe(view)

download.onclick = () => RB.picture().toBlob(blob => {
  const name = "Quinn's Routebook.png", file = blob && new File([blob], name, { type: 'image/png' })
  const save = () => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) }
  // A phone's own share sheet saves to Photos or sends the picture on.
  if (!file || !phone.matches || !navigator.canShare?.({ files: [file] })) return save()
  navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') save() })
}, 'image/png')

// ---- Fingers ----

const SLOP = 10 // px a finger may wander and still be a tap
const fingers = new Map()
let pinch = null, start = null, label = null, touched = false

const small = e => start && start.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) < SLOP
function measure() {
  const [a, b] = [...fingers.values()]
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }
}
/** The first finger had begun something; with a second one down it was the start of a pinch. */
function takeBack() {
  if (drag) {
    if (drag.label) placeLabel(drag.label, ...drag.original)
    else if (drag.pan === false && !drag.erase && !drag.building && target === map) { state.map.pop(); past.map.pop() }
    drag = null; render(map); persist()
  }
  moving = null; ghost.hidden = true; label = null; start = null; RB.letGo?.()
}
addEventListener('pointerdown', e => {
  touched = e.pointerType === 'touch'
  if (!touched) return
  if (e.target !== map) { if (e.target.closest?.('#roster')) start = { id: e.pointerId, x: e.clientX, y: e.clientY }; return }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (fingers.size === 2) { takeBack(); pinch = measure() }
  if (pinch) { e.stopPropagation(); e.preventDefault(); return }
  start = { id: e.pointerId, x: e.clientX, y: e.clientY }
  // Wait for the finger to lift before asking for a label's text: it may be the start of a pinch.
  if (tool === 3 && !showing && !selected && !drawTools.hidden && paper.hidden && !labelAt(...coords(e))) {
    label = coords(e); e.stopPropagation()
  }
}, true)
addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId)
  if (f) { f.x = e.clientX; f.y = e.clientY }
  if (pinch && f) {
    e.stopPropagation()
    if (fingers.size < 2) return
    const now = measure()
    x += now.x - pinch.x; y += now.y - pinch.y
    RB.zoomAt(now.d / pinch.d, now.x, now.y)
    pinch = now
    return
  }
  if (!small(e)) { if (start?.id === e.pointerId) { start = null; label = null } return }
  // A finger never holds still, so a tap on a tower, label or hero mustn't turn into a drag.
  if (drag?.building || drag?.label || (moving && !moving.source)) e.stopPropagation()
}, true)
addEventListener('pointerup', e => {
  const tap = small(e)
  fingers.delete(e.pointerId)
  if (pinch) { e.stopPropagation(); if (!fingers.size) pinch = null; return }
  if (!tap) { label = null; return }
  start = null
  if (label) { const at = label; label = null; e.stopPropagation(); setTimeout(() => openLabel(null, at)); return }
  if (moving?.source) { moving.a = e.clientX; moving.b = e.clientY }
  else if (moving && !selected) {
    const m = state.markers.find(m => m.name === moving.name)
    moving = null; ghost.hidden = true
    if (m) { toggleUlt(m); notifyBoard(m.name + "'s ult " + (m.ult ? 'is ready' : 'is down')) }
  }
}, true)
addEventListener('pointercancel', e => { fingers.delete(e.pointerId); if (!fingers.size) pinch = null; start = null; label = null }, true)

const exact = buildingAt
buildingAt = (mx, my) => {
  const t = exact(mx, my)
  if (t || !touched || !lanes.checked || underground.checked) return t
  const px = 2200 / map.getBoundingClientRect().width / 2.09 // map units in one screen pixel
  let best, near = 20 * px
  for (const b of buildings) {
    const d = Math.hypot((mx - 111) / 2.09 - b.a, my / 2.09 - b.b)
    if (d < near) { near = d; best = b }
  }
  return best
}
// Picking a hero on a phone says what to do next, since there is no pointer to drag it with.
const roster0 = document.getElementById('roster')
roster0.addEventListener('pointerup', () => setTimeout(() => { if (touched && selected) notifyBoard('Tap the map to place ' + selected) }))
})()
