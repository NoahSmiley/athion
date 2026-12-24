// How Quinn's Routebook is drawn. Athion's addition, added after index.html by
// src/app/routebook/route.ts; it uses that file's globals (state, buildings, tracks, ...) and puts
// its own drawing in place of theirs, in Deadlock's colors and with its markers.
//
// #map holds what stands still: the city and the ink. #fx, above it and as sharp as the screen,
// holds what moves: waves, heroes, labels, the fading pen, sparks. RB is what these scripts share.
const RB = (() => {
'use strict'
const MAP = 2200, UNIT = 2.09 // Quinn's lane coordinates are 1052 to a side, inset by 111
const still = matchMedia('(prefers-reduced-motion:reduce)')
const fx = Object.assign(document.createElement('canvas'), { id: 'fx' })
map.after(fx)
const art = Object.fromEntries(['neutral_small.png', 'neutral_medium.png', 'neutral_large.png', 'neutral_vault.png', 'super_neutral_marker.png', 'powerup_gun.svg', 'powerup_movement.svg', 'hidden-king.svg', 'archmother.svg'].map(f => {
  const i = new Image(); i.onload = () => background(); i.src = '/routebook/' + f
  return [f.split('.')[0], i]
}))
const RB = { MAP, fx, now: () => performance.now(), insets: () => ({ l: 10, t: 10, r: 10, b: 10 }), prev: new Map(), trails: true, afterLayout() {}, inks: () => [], lasers: [] }

// The game's own colors: panorama/styles/hud_minimap.css and citadel_base_styles.css.
const CREAM = '#FFEFD7', ENEMY = '#FF410D', OBJECTIVE = '#DC4C2F', KING = '#E7B659', MOTHER = '#8CA2F5'
Object.assign(teamInk, { blue: CREAM, red: ENEMY })
laneInk.splice(0, 3, '#FFDF40', '#2EC7E6', '#6BB247')
buildings.forEach((t, i) => { t.c = i < 18 ? laneInk[Math.floor(i / 3) % 3] : t.side === 'Enemy' ? OBJECTIVE : CREAM })

// ---- The view: where the map sits between the tools around it ----

const box = () => { const i = RB.insets(), w = view.clientWidth, h = view.clientHeight; return { cx: i.l + (w - i.l - i.r) / 2, cy: i.t + (h - i.t - i.b) / 2, d: Math.max(80, Math.min(w - i.l - i.r, h - i.t - i.b)) } }
let spot = { left: 0, top: 0, k: 1 } // the map's corner and scale in #view
layout = () => {
  const { cx, cy, d: base } = box(), d = base * zoom
  x = Math.max(-d / 2, Math.min(d / 2, x)); y = Math.max(-d / 2, Math.min(d / 2, y))
  Object.assign(map.style, { width: d + 'px', left: cx + x + 'px', top: cy + y + 'px' })
  pct.textContent = Math.round(zoom * 100) + '%'
  spot = { left: cx + x - d / 2, top: cy + y - d / 2, k: d / MAP }
  const w = Math.round(view.clientWidth * dpr()), h = Math.round(view.clientHeight * dpr())
  if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h }
  sizeUp()
  const far = zoom < 1.45
  if (far !== RB.far) { RB.far = far; background() }
  cancelAnimationFrame(ticking); frame() // now, not next frame: the two layers move as one
  RB.afterLayout()
}
const dpr = () => Math.min(2.5, devicePixelRatio || 1)
/** Portraits keep a readable size on the screen however far out the map is. */
function sizeUp() { radius = Math.max(34.4 * scales.hero, (innerWidth > 740 ? 15 : 13.5) * Math.sqrt(scales.hero / .8) / spot.k); RB.text = Math.max(1, 12 / (33 * spot.k)) }
scale = (f, a = 0, b = 0) => { const z = Math.min(6, Math.max(1, zoom * f)); x = a + (x - a) * z / zoom; y = b + (y - b) * z / zoom; zoom = z; layout() }
/** Zooms around a point of the screen. */
RB.zoomAt = (f, px, py) => { const v = view.getBoundingClientRect(), { cx, cy } = box(); scale(f, px - v.left - cx, py - v.top - cy) }
view.onwheel = e => { if (!e.target.closest('#map,#fx,#view')?.matches('#map,#view') || e.target.closest('.over')) return; e.preventDefault(); RB.zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .012 : .0035)), e.clientX, e.clientY) }
let sliding = 0
/** Moves the view there; it glides unless something else moves it first. */
RB.look = (z, u, v, ms = 420) => {
  cancelAnimationFrame(sliding)
  const from = [zoom, x, y], to = () => { const d = box().d * z / MAP; return [z, -(oriented(u) - MAP / 2) * d, -(oriented(v) - MAP / 2) * d] }
  const t0 = RB.now(); let last = from
  const step = () => {
    if (last[0] !== zoom || last[1] !== x || last[2] !== y) return
    const t = still.matches || !ms ? 1 : Math.min(1, (RB.now() - t0) / ms), e = 1 - (1 - t) ** 3, goal = to()
    ;[zoom, x, y] = from.map((a, i) => a + (goal[i] - a) * e); layout(); last = [zoom, x, y]
    if (t < 1) sliding = requestAnimationFrame(step)
  }
  step()
}
RB.where = () => { const d = box().d * zoom / MAP; return [zoom, oriented(MAP / 2 - x / d), oriented(MAP / 2 - y / d)].map(n => Math.round(n * 100) / 100) }
RB.toView = (u, v) => [spot.left + oriented(u) * spot.k, spot.top + oriented(v) * spot.k]
focusBoard = () => RB.look(innerWidth > 740 ? 1.55 : 1.35, MAP / 2, MAP / 2)
focusMap.onclick = () => focusBoard()
fit.onclick = () => RB.look(1, MAP / 2, MAP / 2)
Array.from(jumps.children).forEach((b, i) => { b.onclick = () => RB.look(innerWidth > 740 ? 2.1 : 2.4, 111 + UNIT * [178, 478, 770][i], UNIT * 530) })
onresize = () => layout()

// ---- The city ----

const tinted = new Map()
function tint(pic, ink, w = pic.naturalWidth, h = pic.naturalHeight) {
  const id = pic.src.slice(-40) + ink
  if (tinted.has(id)) return tinted.get(id)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d'); g.drawImage(pic, 0, 0, w, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = ink; g.fillRect(0, 0, w, h)
  tinted.set(id, c); return c
}
const field = new Path2D('M431 67 C480 -12 612 -9 646 99 C1070 270 1031 922 517 982 C464 1069 330 1049 303 952 C-145 774 -58 124 431 67Z')
const stamp = (pic, a, b, size, alpha = 1) => {
  const w = pic.naturalWidth ?? pic.width; if (!w) return
  const h = size * (pic.naturalHeight ?? pic.height) / w
  ctx.save(); ctx.translate(a, b); if (state.flipped) ctx.rotate(Math.PI); ctx.globalAlpha *= alpha; ctx.drawImage(pic, -size / 2, -h / 2, size, h); ctx.restore()
}
drawCamps = tiers => tiers.forEach((pts, k) => { for (const [a, b] of pts) stamp(art['neutral_' + ['small', 'medium', 'large'][k]], a, b, 46 * scales.camp, RB.far ? .62 : 1) })
drawPatron = (name, a, b) => {
  const king = name === 'Hidden King', pic = art[king ? 'hidden-king' : 'archmother']
  if (pic.naturalWidth) stamp(tint(pic, king ? KING : MOTHER, 1280, 1280 * pic.naturalHeight / pic.naturalWidth), a, b, king ? 178 : 168, .95)
}
const quinnsRail = drawRail, quinnsBuilding = drawBuilding
drawRail = i => { ctx.save(); ctx.shadowColor = '#000c'; ctx.shadowBlur = 14; quinnsRail(i); ctx.restore() }
drawBuilding = t => { ctx.save(); if (state.fallen[t.id]) ctx.globalAlpha = .55; else { ctx.shadowColor = '#000d'; ctx.shadowBlur = 12 } quinnsBuilding(t); ctx.restore() }

background = () => {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, MAP, MAP)
  ctx.setTransform(UNIT, 0, 0, UNIT, 111, 0)
  // Blocks in worn stone, warmer toward the Hidden King and colder toward the Archmother.
  const stone = ctx.createLinearGradient(0, 0, 0, 1052)
  stone.addColorStop(0, '#383a44'); stone.addColorStop(.45, '#433e36'); stone.addColorStop(1, '#43372a')
  ctx.save(); ctx.shadowColor = '#000'; ctx.shadowBlur = 60; ctx.fillStyle = stone; ctx.fill(field); ctx.restore()
  if (img.naturalWidth) {
    const edge = tint(img, '#8d7d62'), street = tint(img, '#13110e')
    ctx.save(); ctx.clip(field); ctx.globalAlpha = .55
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.drawImage(edge, 15 + dx, 105 + dy, 920, 852)
    ctx.globalAlpha = 1; for (let i = 0; i < 2; i++) ctx.drawImage(street, 15, 105, 920, 852); ctx.restore()
  }
  ctx.strokeStyle = '#0b0908'; ctx.lineWidth = 7; ctx.stroke(field); ctx.strokeStyle = '#8d7d62'; ctx.lineWidth = 1.6; ctx.stroke(field)
  ctx.lineJoin = ctx.lineCap = 'round'
  drawPatron('Archmother', 333, 158); drawPatron('Hidden King', 628, 890)
  if (camps.checked) drawCamps(campsByTier)
  if (boxes.checked) drawBoxes(false)
  if (vaults.checked) for (const [a, b] of [[383, 400], [383, 441], [383, 489], [231, 480], [224, 582], [336, 601], [655, 412], [731, 473], [572, 571], [618, 610], [727, 586]]) stamp(art.neutral_vault, a, b, 46 * scales.vault)
  if (shops.checked) { ctx.save(); ctx.globalAlpha = RB.far ? .8 : 1; drawShops([...laneShops, ...undergroundPoints('shops')]); ctx.restore() }
  if (buffs.checked) { stamp(art.powerup_gun, 309, 524, 54); stamp(art.powerup_movement, 648, 533, 54) }
  if (boss.checked) stamp(art.super_neutral_marker, 478, 531, 108)
  if (lanes.checked) {
    for (let i = 0; i < 3; i++) drawRail(i)
    for (const [a, b, c, start] of [[532, 143, OBJECTIVE, Math.PI], [423, 920, CREAM, 0]]) {
      ctx.save(); ctx.shadowColor = '#000d'; ctx.shadowBlur = 20; ctx.lineCap = 'butt'
      ctx.strokeStyle = '#10130D'; ctx.lineWidth = 36; ctx.beginPath(); ctx.arc(a, b, 54, start, start + Math.PI); ctx.stroke()
      ctx.strokeStyle = c; ctx.lineWidth = 26; ctx.beginPath(); ctx.arc(a, b, 54, start + .035, start + Math.PI - .035); ctx.stroke()
      diamond(a, b, 25, c); diamond(a, b, 9, '#10130D', '#10130D'); ctx.restore()
    }
    for (const t of buildings) drawBuilding(t)
  }
  if (underground.checked) {
    ctx.save(); ctx.fillStyle = 'rgba(11,10,8,.88)'; ctx.fill(field)
    if (tunnelMap.naturalWidth) { ctx.filter = 'brightness(1.7) saturate(1.3)'; ctx.drawImage(tunnelMap, 15, 105, 920, 852) }
    ctx.restore()
  }
  if (tunnels.checked && ratMap.naturalWidth) { ctx.save(); ctx.shadowColor = '#061619'; ctx.shadowBlur = 5; ctx.drawImage(ratPaths, 15, 105, 920, 852); ctx.restore() }
  if (underground.checked) {
    if (camps.checked) drawCamps([[], undergroundPoints('campMedium'), []])
    if (shops.checked) drawShops(undergroundPoints('shops'))
  }
  if (underBoxes.checked) drawBoxes(true)
  watchTowers(); if (scales.hero) sizeUp()
  render(map)
}
// Quinn's images were given the first background() to call when they load.
img.onload = tunnelMap.onload = () => background()

// ---- Ink ----

const shapes = new WeakMap()
const smooth = (p, pts, from = 0, to = pts.length - 1) => {
  p.moveTo(...pts[from])
  for (let i = from + 1; i < to; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
  p.lineTo(...pts[to]); return p
}
/** A pen line starts and ends thin, like a nib put down and lifted. */
function shape(s) {
  const old = shapes.get(s)
  if (old && old.n === s.pts.length && old.k === s.k) return old
  const pts = s.pts.filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]), at = [0]
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const all = at.at(-1), out = { n: s.pts.length, k: s.k, pts, all, thin: [] }
  if (pts.length > 1 && !s.erase && !s.k) {
    const taper = Math.min(all * .3, 4 * s.w + 14); let a = 0, b = pts.length - 1
    const width = d => s.w * (.3 + .7 * Math.sqrt(Math.min(1, Math.min(d, all - d) / taper)))
    while (a < b && at[a] < taper) { out.thin.push([pts[a], pts[a + 1], width((at[a] + at[a + 1]) / 2)]); a++ }
    while (b > a && all - at[b] < taper) { out.thin.push([pts[b - 1], pts[b], width((at[b] + at[b - 1]) / 2)]); b-- }
    if (b > a) out.path = smooth(new Path2D(), pts, a, b)
  } else if (pts.length > 1) out.path = smooth(new Path2D(), pts)
  shapes.set(s, out); return out
}
/** The direction a line ends in, looking back far enough to ignore the hand's last twitch. */
function heading(pts, back) {
  const [a, b] = pts.at(-1); let i = pts.length - 1
  while (i > 0 && Math.hypot(pts[i][0] - a, pts[i][1] - b) < back) i--
  return Math.atan2(b - pts[i][1], a - pts[i][0])
}
function arrowhead(g, [a, b], turn, size) {
  g.save(); g.translate(a, b); g.rotate(turn); g.beginPath(); g.moveTo(size * .75, 0); g.lineTo(-size, -size * .82); g.lineTo(-size * .55, 0); g.lineTo(-size, size * .82); g.closePath(); g.fill(); g.restore()
}
function paintStroke(g, s) {
  if (!s.pts.length) return
  const q = shape(s)
  g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = s.c; g.lineWidth = s.w
  if (s.erase) g.globalCompositeOperation = 'destination-out'
  if (q.pts.length < 2) { g.beginPath(); g.arc(...q.pts[0], s.w / 2, 0, 7); g.fill() }
  else if (s.k === 'z') {
    const p = new Path2D(q.path); p.closePath()
    g.globalAlpha = .2; g.fill(p); g.globalAlpha = .9; g.lineWidth = Math.max(3, s.w * .55); g.setLineDash([g.lineWidth * 3, g.lineWidth * 2.4]); g.stroke(p)
  } else {
    if (s.k === 'd') { g.lineCap = 'butt'; g.setLineDash([s.w * 2.4, s.w * 1.7]) }
    if (q.path) g.stroke(q.path)
    for (const [a, b, w] of q.thin) { g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke() }
    if (s.k === 'a') arrowhead(g, q.pts.at(-1), heading(q.pts, s.w * 3 + 12), s.w * 1.7 + 9)
  }
  g.restore()
}
const paper = { '#ff7569': '#a8321f', '#fff9e7': '#2b2119', '#ffce4f': '#94640b', '#63e6cf': '#1d7263', '#72afff': '#28509c', '#d798ff': '#6b3a92' } // ink that reads on paper
render = el => {
  const g = el.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height)
  if (el === pad) { for (const s of state.pad) paintStroke(g, paper[s.c] ? { ...s, c: paper[s.c] } : s); return }
  const ink = el.ink ??= document.createElement('canvas')
  if (ink.width !== el.width) { ink.width = el.width; ink.height = el.height }
  const h = ink.getContext('2d'); h.clearRect(0, 0, el.width, el.height)
  for (const s of state.map) paintStroke(h, s)
  for (const s of RB.inks()) paintStroke(h, s)
  if (state.flipped) g.setTransform(-1, 0, 0, -1, MAP, MAP)
  g.drawImage(base, 0, 0); g.drawImage(ink, 0, 0)
  RB.sync()
}
/** A small picture of a step. */
RB.thumb = (el, step) => {
  const g = el.getContext('2d'), k = el.width / MAP
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, MAP, MAP); g.drawImage(base, 0, 0)
  for (const s of step.map) if (!s.erase) paintStroke(g, s.k ? s : { ...s, w: Math.max(s.w, 14) })
  for (const m of step.markers) { g.fillStyle = '#10130D'; g.beginPath(); g.arc(m.x, m.y, 82, 0, 7); g.fill(); g.fillStyle = teamInk[m.team]; g.beginPath(); g.arc(m.x, m.y, 60, 0, 7); g.fill() }
}
let queued = 0
RB.draw = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; render(map) }) }

// ---- Heroes and waves, and how they get from one place to the next ----

const actors = new Map(), rolling = [null, null, null]
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, out = t => 1 - (1 - t) ** 3, drop = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2
const part = (a, now) => a.ms && !still.matches ? Math.min(1, (now - a.t0) / a.ms) : 1
function along(pts, f) {
  let all = 0; const at = pts.map((p, i) => all += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0)
  const d = f * all; let i = 1; while (i < pts.length - 1 && at[i] < d) i++
  const u = (d - at[i - 1]) / (at[i] - at[i - 1] || 1); return [0, 1].map(j => pts[i - 1][j] + (pts[i][j] - pts[i - 1][j]) * u)
}
const pose = (a, now) => { const t = part(a, now); return t >= 1 ? a.path.at(-1) : along(a.path, a.step ? ease(t) : out(t)) }
/** Sets heroes and waves on their way to where the board has them. how: 'step' (a new step), 'cut' (no motion). */
RB.sync = how => {
  const now = RB.now(), here = new Set()
  for (const m of state.markers) {
    here.add(m.name); let a = actors.get(m.name); const goal = [m.x, m.y]
    if (!a || a.gone) { actors.set(m.name, a = { path: [goal], t0: now, ms: 0, born: how === 'cut' ? -1e4 : now }) }
    else if (a.path.at(-1)[0] !== m.x || a.path.at(-1)[1] !== m.y || a.at !== m) {
      const from = pose(a, now), moved = from[0] !== m.x || from[1] !== m.y
      if (RB.placed === m.name || how === 'cut') { a.path = [goal]; a.ms = 0; if (how !== 'cut') a.born = now - 90 }
      else if (moved) { a.path = how === 'step' && m.r?.length > 1 ? [from, ...m.r.slice(1), goal] : [from, goal]; a.t0 = now; a.ms = how === 'step' ? 950 : 170; a.step = how === 'step' }
    }
    a.at = m
  }
  RB.placed = null
  for (const [name, a] of actors) if (!here.has(name) && !a.gone) { a.gone = how === 'cut' ? -1e4 : now; a.path = [pose(a, now)]; a.ms = 0 }
  state.waves.forEach((p, i) => {
    const w = rolling[i]
    if (p === null) rolling[i] = null
    else if (!w || how === 'cut') rolling[i] = { from: p, to: p, t0: now, ms: 0 }
    else if (w.to !== p) rolling[i] = { from: roll(w, now), to: p, t0: now, ms: how === 'step' ? 950 : how === 'mine' ? 0 : 170 }
  })
  tick()
}
const roll = (w, now) => { const t = part(w, now); return t >= 1 ? w.to : w.from + (w.to - w.from) * ease(t) }

const BADGE = new Path2D('M0 -13L11 0L0 13L-11 0Z'), BOLT = new Path2D('M2 -8L-5 1H-1L-2 8L5 -1H1Z')
function paintHero(g, m, [a, b], size, alpha) {
  const pic = portraits.get(m.name); if (!pic?.naturalWidth) return
  const r = radius * size, ring = teamInk[m.team]
  g.save(); g.globalAlpha = alpha; g.translate(oriented(a), oriented(b))
  g.save(); g.shadowColor = '#000c'; g.shadowBlur = r * .5 * g.getTransform().a; g.shadowOffsetY = r * .16 * g.getTransform().a; g.fillStyle = '#10130D'; g.beginPath(); g.arc(0, 0, r * 1.15, 0, 7); g.fill(); g.restore()
  g.save(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip(); g.fillStyle = m.team === 'red' ? '#5b2015' : '#4a4236'; g.fillRect(-r, -r, 2 * r, 2 * r); g.drawImage(pic, 0, 0, pic.naturalWidth, pic.naturalWidth, -r, -r, 2 * r, 2 * r); g.restore()
  g.lineWidth = r * .16; g.strokeStyle = ring; g.beginPath(); g.arc(0, 0, r * 1.01, 0, 7); g.stroke()
  g.translate(r * .76, -r * .76); g.scale(r / 34, r / 34); g.lineJoin = 'round'
  if (m.ult) { g.shadowColor = '#ffcc00'; g.shadowBlur = 9 * g.getTransform().a }
  g.lineWidth = 4; g.strokeStyle = '#10130D'; g.stroke(BADGE); g.fillStyle = m.ult ? '#FFCC00' : '#77736a'; g.fill(BADGE); g.shadowBlur = 0; g.fillStyle = '#10130D'; g.fill(BOLT); g.restore()
}
/** Where each hero came from: the way that was drawn for them, or straight from the step before. */
function paintTrails(g, now) {
  if (!RB.trails) return
  for (const m of state.markers) {
    const was = RB.prev.get(m.name), way = m.r?.length > 1 ? m.r : was && [was, [m.x, m.y]]
    if (!way || (moving && !moving.source && moving.name === m.name)) continue
    const pts = [...way.slice(0, -1), [m.x, m.y]], end = pts.at(-1)
    let i = pts.length - 1; while (i > 0 && Math.hypot(pts[i - 1][0] - end[0], pts[i - 1][1] - end[1]) < radius * 1.5) i--
    if (!i) continue
    const from = pts[i - 1], to = pts[i], gapTo = radius * 1.55, len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
    // Stop short of the portrait, on the last bit that is outside it.
    let u = 1; while (u > 0 && Math.hypot(from[0] + (to[0] - from[0]) * u - end[0], from[1] + (to[1] - from[1]) * u - end[1]) < gapTo) u -= 4 / len
    const tip = [from[0] + (to[0] - from[0]) * Math.max(0, u), from[1] + (to[1] - from[1]) * Math.max(0, u)], line = [...pts.slice(0, i), tip]
    const a = actors.get(m.name), t = a?.step ? part(a, now) : 1, w = Math.max(6, radius * .17)
    g.save(); g.globalAlpha = .25 + .65 * t; g.lineCap = g.lineJoin = 'round'
    const p = smooth(new Path2D(), line), drawn = m.r?.length > 1
    g.strokeStyle = '#10130Dcc'; g.lineWidth = w * 2; g.stroke(p)
    g.strokeStyle = g.fillStyle = teamInk[m.team]; g.lineWidth = w; if (!drawn) g.setLineDash([w * .1, w * 2.1]); g.stroke(p); g.setLineDash([])
    arrowhead(g, tip, heading(line, w * 3), w * 2.3)
    g.beginPath(); g.arc(...pts[0], w * 1.1, 0, 7); g.fill(); g.restore()
  }
}

// ---- Labels: a callout on a torn strip, big enough to read from far out ----

const LETTERS = '600 33px Reaver, Georgia, serif'
labelWidth = (g, text) => Math.min(2080, (g.measureText(text).width + 34) * RB.text)
paintLabels = g => {
  g.save(); g.font = LETTERS; g.textBaseline = 'middle'; g.textAlign = 'center'
  for (const m of state.labels) {
    const w = labelWidth(g, m.text) / RB.text
    g.save(); g.translate(oriented(m.x), oriented(m.y)); g.scale(RB.text, RB.text)
    if (m.bg !== false) { g.fillStyle = '#10130Dee'; g.beginPath(); g.moveTo(-w / 2, -25); g.lineTo(w / 2 + 3, -27); g.lineTo(w / 2 - 4, 26); g.lineTo(-w / 2 + 5, 28); g.closePath(); g.fill() }
    else { g.lineWidth = 7; g.lineJoin = 'round'; g.strokeStyle = '#10130Dcc'; g.strokeText(m.text, 0, 2) }
    g.fillStyle = m.color; g.fillText(m.text, 0, 2); g.restore()
  }
  g.restore()
}
const measured = f => { const g = map.getContext('2d'); g.save(); g.font = LETTERS; const r = f(g); g.restore(); return r }
labelAt = (a, b) => measured(g => state.labels.findLast(m => Math.abs(m.y - b) <= 28 * RB.text && Math.abs(m.x - a) <= labelWidth(g, m.text) / 2))
placeLabel = (m, a, b) => { const half = measured(g => labelWidth(g, m.text) / 2); m.x = Math.max(half, Math.min(MAP - half, a)); m.y = Math.max(38, Math.min(MAP - 38, b)) }

// ---- Sparks when something falls ----

let sparks = [], standing = null
RB.quiet = () => { standing = null }
function watchTowers() {
  const down = new Set(Object.keys(state.fallen).filter(k => state.fallen[k]))
  if (standing && !still.matches) for (const t of buildings) if (down.has(t.id) && !standing.has(t.id)) {
    const at = [111 + UNIT * t.a, UNIT * t.b], t0 = RB.now()
    sparks.push({ at, t0, ring: true, c: t.c })
    for (let i = 0; i < 16; i++) { const a = Math.random() * 7, v = 60 + Math.random() * 190; sparks.push({ at, t0, v: [Math.cos(a) * v, Math.sin(a) * v - 60], spin: Math.random() * 9, size: 8 + Math.random() * 13, c: i % 3 ? t.c : '#77736a' }) }
  }
  standing = down
}
function paintSparks(g, now) {
  sparks = sparks.filter(s => now - s.t0 < 800)
  for (const s of sparks) {
    const t = (now - s.t0) / 800
    g.save(); g.globalAlpha = 1 - t ** 2
    if (s.ring) { g.strokeStyle = s.c; g.lineWidth = 14 * (1 - t); g.beginPath(); g.arc(oriented(s.at[0]), oriented(s.at[1]), 30 + 130 * out(t), 0, 7); g.stroke() }
    else { g.translate(oriented(s.at[0]) + s.v[0] * out(t), oriented(s.at[1]) + s.v[1] * out(t) + 150 * t * t); g.rotate(s.spin * t); g.fillStyle = s.c; const q = s.size * (1 - t * .6); g.beginPath(); g.moveTo(0, -q); g.lineTo(q * .7, 0); g.lineTo(0, q); g.lineTo(-q * .7, 0); g.fill() }
    g.restore()
  }
}

// ---- The fading pen ----

const GLOW = 1500
/** begin: a new line. who: whose, so two people's lines stay apart. */
RB.laser = (who, color, pts, begin) => {
  const now = RB.now(); let l = !begin && RB.lasers.findLast(l => l.who === who)
  if (!l) RB.lasers.push(l = { who, color, pts: [] })
  for (const [i, p] of pts.entries()) l.pts.push([...p, now - (pts.length - 1 - i) * 4])
  tick()
}
function paintLasers(g, now) {
  for (const l of RB.lasers) l.pts = l.pts.filter(p => now - p[2] < GLOW)
  RB.lasers = RB.lasers.filter(l => l.pts.length || now - l.t < 200)
  g.save(); g.lineCap = 'round'
  for (const l of RB.lasers) for (const pass of [0, 1]) {
    g.strokeStyle = pass ? '#fff' : l.color
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1], b = l.pts[i], life = 1 - (now - b[2]) / GLOW
      g.globalAlpha = pass ? life : life * .8; g.lineWidth = (pass ? 3 : 9) * (.3 + .7 * life) / spot.k; g.beginPath(); g.moveTo(oriented(a[0]), oriented(a[1])); g.lineTo(oriented(b[0]), oriented(b[1])); g.stroke()
    }
  }
  g.restore()
}

// ---- Putting the moving layer together ----

/** Paints it with the map's corner at left, top and k pixels to a map unit. Returns whether it is still moving. */
function overlay(g, left, top, k, now) {
  let busy = false
  const upright = () => g.setTransform(k, 0, 0, k, left, top), turned = () => state.flipped ? g.setTransform(-k, 0, 0, -k, left + MAP * k, top + MAP * k) : upright()
  if (!underground.checked) {
    const own = state.waves
    state.waves = own.map((p, i) => { const w = rolling[i]; if (p === null || !w) return p; if (part(w, now) < 1) busy = true; return roll(w, now) })
    turned(); try { paintWaves(g) } finally { state.waves = own }
  }
  turned(); paintTrails(g, now); upright()
  for (const [name, a] of actors) {
    const born = Math.min(1, (now - a.born) / 260), gone = a.gone ? Math.min(1, (now - a.gone) / 170) : 0
    if (gone >= 1 || (gone && still.matches)) { actors.delete(name); continue }
    if (born < 1 || gone || part(a, now) < 1) busy = true
    const held = moving && !moving.source && moving.name === name && !ghost.hidden
    paintHero(g, a.at, pose(a, now), still.matches ? 1 : (born < 1 ? Math.max(.1, 1.7 - .7 * drop(born)) : 1) * (1 - gone), held ? .3 : Math.min(1, born * 2.5) * (1 - gone))
  }
  paintLabels(g); paintSparks(g, now); paintLasers(g, now)
  return busy || sparks.length > 0 || RB.lasers.length > 0
}
let ticking = 0
function tick() { if (!ticking) ticking = requestAnimationFrame(frame) }
function frame() {
  ticking = 0
  const g = fx.getContext('2d'), q = dpr()
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, fx.width, fx.height)
  if (overlay(g, spot.left * q, spot.top * q, spot.k * q, RB.now())) tick()
}
RB.tick = tick
/** The whole board as one picture. */
RB.picture = () => {
  const c = document.createElement('canvas'); c.width = c.height = MAP
  const g = c.getContext('2d'); g.fillStyle = '#10130D'; g.fillRect(0, 0, MAP, MAP); g.drawImage(map, 0, 0)
  const size = [radius, RB.text]; radius = 34.4 * scales.hero * 1.25; RB.text = 1
  overlay(g, 0, 0, 1, RB.now()); [radius, RB.text] = size; return c
}
document.fonts?.ready.then(() => tick())
return RB
})()
