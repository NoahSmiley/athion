// Phones and tablets for Quinn's Routebook. Athion's addition, added after index.html by
// src/app/routebook/route.ts; like live.js it uses that file's globals and leaves the file alone.
// Any touch screen: two fingers zoom and move the map, taps have finger-sized targets, a tap on a
// hero toggles their ult. Phones also get their own layout: the map fills the screen, the drawing
// tools float over it, and the side panel is a sheet that opens from its tabs.
(() => {
'use strict'
if (typeof state !== 'object' || typeof layout !== 'function' || typeof heroDown !== 'function') return

const PHONE = '(max-width:740px),(max-height:500px) and (pointer:coarse)'
const SIDEWAYS = '(max-height:500px) and (pointer:coarse) and (orientation:landscape)'
const phone = matchMedia(PHONE)
const add = (tag, props) => document.head.appendChild(Object.assign(document.createElement(tag), props))

document.querySelector('meta[name=viewport]').content = 'width=device-width,initial-scale=1,viewport-fit=cover'
add('meta', { name: 'theme-color', content: '#10181a' })
add('style', { textContent: `
html,body{overflow:hidden;overscroll-behavior:none}
button,label,summary{touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#view,header,nav,#drawTools{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
aside{overscroll-behavior:contain}
@media(pointer:coarse){#roster button{touch-action:pan-y}#layers>details summary{padding:6px 0}#layers details label{padding:11px 0}input[type=range]{height:28px}}

header b,header button{white-space:nowrap}@media(max-width:1000px){header small:not(#save){display:none}}
@media ${PHONE}{
  body{grid-template-rows:auto minmax(0,1fr)}
  header{gap:6px;padding:calc(6px + env(safe-area-inset-top)) calc(10px + env(safe-area-inset-right)) 6px calc(12px + env(safe-area-inset-left))}
  header b{white-space:normal;font-size:14px;line-height:1.1;width:min-content;letter-spacing:.6px;margin-right:auto;display:grid;grid-template-columns:auto auto;column-gap:7px;align-items:center}
  header small{display:none}
  header button,#liveBtn{min-height:40px;padding:0 11px;font-size:13px;white-space:nowrap}
  #present{font-size:13px;padding:0 11px}
  #download{font-size:0;padding:0 11px}#download:after{content:'Export';font-size:13px}
  main{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto}

  aside{padding:0 14px calc(14px + env(safe-area-inset-bottom));max-height:46dvh;border-left:0;border-top:1px solid #334144;border-radius:16px 16px 0 0;margin-top:-14px;z-index:3;position:relative}
  nav{margin:0 -14px;padding:6px 8px;gap:2px}
  nav button{min-height:44px;font-size:13px;padding:0 2px}
  body.shut aside{overflow:hidden;padding-bottom:env(safe-area-inset-bottom)}
  body.shut aside>:not(nav){display:none!important}
  body.shut nav{border-bottom:0}
  body.shut nav button.on{background:none;color:#b9c9c8}

  #view #drawTools{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);z-index:2;width:min(430px,calc(100% - 16px));padding:5px;background:#0d1517f2;border:1px solid #344143;border-radius:14px;display:grid;grid-template-columns:4fr 3fr;gap:0 4px}
  #view #drawTools[hidden]{display:none}
  #drawTools h4{display:none}
  #drawTools .row{margin:0!important;gap:2px}
  #drawTools .row button{min-height:44px;padding:0 2px;font-size:13px;border-color:transparent}
  #drawTools #undo,#drawTools #redo{font-size:0}#undo:before,#redo:before{font-size:22px;line-height:1;content:'\\21B6'}#redo:before{content:'\\21B7'}
  #penSettings{grid-column:1/-1;grid-row:1;display:flex;align-items:center;gap:10px;padding:3px 6px 7px}#penSettings[hidden]{display:none}
  #colors{flex:none;padding:0;gap:9px!important}
  #drawTools #colors button{width:27px;height:27px;min-height:0;padding:0;margin:0}
  #penSettings label{flex:1;font-size:0;padding:0;gap:6px;min-width:0}#num{font-size:12px;min-width:16px;text-align:right}
  #penSettings #size{flex:1;width:0;min-width:0}
  #noteHelp{grid-column:1/-1;grid-row:1;margin:4px 8px 7px;font-size:12px!important}

  #view footer{top:8px;bottom:auto;left:50%;transform:translateX(-50%);flex-direction:row;padding:2px;gap:0;background:#0d1517e6}
  #minus,#pct,#plus,#focusMap{display:none}
  #jumps{flex-direction:row;border:0;border-left:1px solid #405052}
  #view footer button,#view #jumps button{min-height:40px;padding:0 12px;font-size:13px;width:auto}
  #notice{top:62px;bottom:auto;z-index:3}
  #view #station{top:calc(8px + env(safe-area-inset-top));left:8px;max-height:none;width:min(300px,calc(100% - 96px))}
  #exitShow{top:calc(8px + env(safe-area-inset-top));right:8px;min-height:44px;z-index:3;font-size:0}#exitShow:after{content:'Exit';font-size:14px}
  body.show footer{display:none}body.show #view #drawTools{bottom:calc(10px + env(safe-area-inset-bottom))}
  body.show aside{margin:0}body.show #notice{top:auto;bottom:calc(84px + env(safe-area-inset-bottom))}

  #memo,#findHero,.scaleRow input[type=number]{font-size:16px!important}
  .scaleRow{grid-template-columns:1fr 72px 12px}.scaleRow input[type=number]{width:72px;min-height:40px}
  #layers input[type=checkbox],#sizePanel input[type=checkbox]{width:42px;height:24px;border-radius:14px;padding:4px;flex:none}
  #layers input[type=checkbox]:before{width:16px;height:16px}#layers input:checked:before{transform:translateX(18px)}
  #layers details label{min-height:44px;font-size:14px}#layers details summary,#layers #defenses summary{font-size:15px;padding:6px 0}
  #defenses section{grid-template-columns:1fr repeat(3,64px)}#defenses section button{min-height:42px;font-size:15px}
  #restoreAll,#flipMap,.row button,#resetWave,#hideWaves{min-height:42px}
  #station .row button{min-height:44px;font-size:14px}#ends button,#extraStops button{min-height:38px;font-size:12px;padding:0 6px}
  #waveSlider{height:34px;margin:6px 0 0}
  #pad{max-width:none}

  #heroesPanel:not([hidden]){display:flex;flex-direction:column;gap:10px;padding-top:10px}
  #heroesPanel>p{display:none}#heroesPanel h4{margin:0}#newTeam{margin:0}
  #heroesPanel>a{order:9;padding:6px 0}
  #counter,#placed{order:5}#placed{max-height:none}#placed .heroRow button{min-height:42px;font-size:14px;padding:0 12px}
  #roster{margin:0 -14px;padding:2px 14px 4px;display:grid;grid-template-columns:none;grid-template-rows:auto auto;grid-auto-flow:column;grid-auto-columns:66px;gap:6px;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}
  #roster button{touch-action:pan-x;overflow:hidden;white-space:nowrap}
  #editor,#liveBox{width:calc(100vw - 28px);max-width:420px}
  #editor .row button{min-height:46px}
}
@media(max-width:340px){#present{display:none}}
@media(max-width:375px){
  header{gap:4px}header b{font-size:12px;column-gap:4px}header button,#liveBtn,#present,#download{padding:0 7px;font-size:12px}#download{font-size:0}#download:after{font-size:12px}
  nav button,#drawTools .row button{font-size:12px}#view footer button,#view #jumps button{padding:0 9px}#colors{gap:6px!important}#drawTools #colors button{width:24px;height:24px}
}
@media ${SIDEWAYS}{
  header b{width:auto;display:block}
  main{grid-template-columns:minmax(0,1fr) 300px;grid-template-rows:minmax(0,1fr)}
  body.shut main{grid-template-columns:minmax(0,1fr) calc(76px + env(safe-area-inset-right))}
  aside{max-height:none;margin:0;border-radius:0;border-top:0;border-left:1px solid #334144;padding-right:calc(14px + env(safe-area-inset-right))}
  body.shut nav{flex-direction:column;position:static;height:100%}
  body.shut nav button{width:100%}
  #view #drawTools{bottom:calc(8px + env(safe-area-inset-bottom))}
  #view footer,#jumps{flex-direction:column}#view footer{top:8px;left:calc(8px + env(safe-area-inset-left));transform:none}#jumps{border:0;border-top:1px solid #405052}
  #view footer button,#view #jumps button{min-height:36px;padding:0 10px}
  #notice{top:10px}
  #roster{margin:0;padding:0;grid-template-rows:none;grid-template-columns:repeat(4,1fr);grid-auto-flow:row;grid-auto-columns:auto;overflow:visible}#roster button{touch-action:pan-y}
  body.show main{grid-template-columns:minmax(0,1fr)!important}
}` })

// ---- Phone layout ----

const nav = document.querySelector('nav'), toolsHome = document.getElementById('layers')
const shut = on => { document.body.classList.toggle('shut', on); if (on) tab(false) }
nav.addEventListener('click', e => {
  const b = e.target.closest('button')
  if (!b || !phone.matches) return
  const open = !document.body.classList.contains('shut')
  if (open && b.classList.contains('on')) { e.stopPropagation(); shut(true) }
  else document.body.classList.remove('shut')
}, true)
function arrange() {
  if (phone.matches) { view.append(drawTools); shut(true); zoom = innerWidth < innerHeight ? 1.12 : 1; x = y = 0 }
  else { toolsHome.before(drawTools); document.body.classList.remove('shut') }
  layout()
}
phone.addEventListener('change', arrange)
arrange()
new ResizeObserver(() => layout()).observe(view)

const saveImage = download.onclick
download.onclick = () => {
  // A phone's own share sheet saves to Photos or sends the picture on.
  if (!phone.matches || !navigator.canShare) return saveImage()
  const out = document.createElement('canvas'); out.width = out.height = 2200
  const g = out.getContext('2d'); g.fillStyle = '#233032'; g.fillRect(0, 0, 2200, 2200); g.drawImage(map, 0, 0)
  out.toBlob(blob => {
    const file = blob && new File([blob], 'Midtown.png', { type: 'image/png' })
    if (!file || !navigator.canShare({ files: [file] })) return saveImage()
    navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') saveImage() })
  })
}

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
  moving = null; ghost.hidden = true; label = null; start = null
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
    const now = measure(), v = view.getBoundingClientRect()
    x += now.x - pinch.x; y += now.y - pinch.y
    scale(now.d / pinch.d, now.x - v.left - v.width / 2, now.y - v.top - (v.height - gap() + 6) / 2)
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
