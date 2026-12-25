// How Quinn's Routebook is drawn. Athion's addition, added after index.html by
// src/app/routebook/route.ts; it uses that file's globals (state, buildings, tracks, ...) and puts
// its own drawing in place of theirs, in the manner of the game's own map.
//
// Nothing here is a stretched picture: the city is drawn from shapes (shapes.js), again for every
// zoom, at the screen's own resolution. Three sheets the size of the view lie on top of each other:
// #ground (the city), #ink (what people drew) and #fx (what moves: waves, heroes, labels, the fading
// pen, sparks). Quinn's #map lies over them, clear, and still takes the mouse and the fingers.
// RB is what these scripts share.
const RB = (() => {
'use strict'
const MAP = 2200, UNIT = 2.09 // Quinn's lane coordinates are 1052 to a side, inset by 111
const still = matchMedia('(prefers-reduced-motion:reduce)')
const sheet = id => { const c = document.createElement('canvas'); c.id = id; c.className = 'sheet'; return c }
const ground = sheet('ground'), ink = sheet('ink'), fx = sheet('fx')
map.before(ground, ink); map.after(fx)
// #map only takes the pointer now, and measures text: no need for 2200 real pixels, but Quinn's
// pen still goes by that width.
map.width = map.height = 4; Object.defineProperty(map, 'width', { value: MAP }); base.width = base.height = 1
const RB = { MAP, fx, ink, now: () => performance.now(), insets: () => ({ l: 10, t: 10, r: 10, b: 10 }), prev: new Map(), trails: true, afterLayout() {}, inks: () => [], lasers: [] }

// The game's own colors: panorama/styles/hud_minimap.css and citadel_base_styles.css, and its map.
const CREAM = '#FFEFD7', ENEMY = '#FF5A2C', OBJECTIVE = '#DC4D30', BLACK = '#0d0a08'
const LANES = ['#FFE042', '#30C8E7', '#6BB349'], WIRES = ['#c9b04a', '#5a9fcb', '#68a567'], HEARTS = ['#4d4108', '#0b3b45', '#1d3a10']
Object.assign(teamInk, { blue: CREAM, red: ENEMY })
laneInk.splice(0, 3, ...LANES)
// As on the game's map: your side in the lane's color, the other side in red.
buildings.forEach((t, i) => { const lane = Math.floor(i / 3) % 3; t.lane = i < 18 ? lane : -1; t.c = t.side === 'Enemy' ? OBJECTIVE : i < 18 ? LANES[lane] : CREAM; t.heart = t.side === 'Enemy' ? '#4a1509' : i < 18 ? HEARTS[lane] : '#54483a' })

// Heroes as the game cuts them out for its own map.
RB.slug = name => name.toLowerCase().replace(/[^a-z]+/g, '-')
RB.head = name => '/routebook/h/' + RB.slug(name) + '.webp'
RB.card = name => '/routebook/c/' + RB.slug(name) + '.webp'
cropCard = () => '' // Quinn's portraits, cut from cards inside the page, give way to these
for (const [name, pic] of portraits) {
  const src = RB.head(name); pic.onload = null
  new MutationObserver(() => { if (pic.getAttribute('src') !== src) pic.src = src }).observe(pic, { attributeFilter: ['src'] })
  pic.addEventListener('load', () => tick()); pic.src = src
}

// ---- The view: where the map sits between the tools around it ----

const box = () => { const i = RB.insets(), w = view.clientWidth, h = view.clientHeight; return { cx: i.l + (w - i.l - i.r) / 2, cy: i.t + (h - i.t - i.b) / 2, d: Math.max(80, Math.min(w - i.l - i.r, h - i.t - i.b)) } }
let spot = { left: 0, top: 0, k: 1 } // the map's corner and scale in #view
layout = () => {
  const { cx, cy, d: base } = box(), d = base * zoom
  x = Math.max(-d / 2, Math.min(d / 2, x)); y = Math.max(-d / 2, Math.min(d / 2, y))
  Object.assign(map.style, { width: d + 'px', height: d + 'px', left: cx + x + 'px', top: cy + y + 'px' })
  pct.textContent = Math.round(zoom * 100) + '%'
  spot = { left: cx + x - d / 2, top: cy + y - d / 2, k: d / MAP }
  const w = Math.round(view.clientWidth * dpr()), h = Math.round(view.clientHeight * dpr())
  if (fx.width !== w || fx.height !== h) for (const c of [ground, ink, fx]) { c.width = w; c.height = h; c.seen = '' }
  sizeUp()
  paintGround(); paintInk(); cancelAnimationFrame(ticking); frame() // now, not next frame: the sheets move as one
  RB.afterLayout()
}
/** Device pixels to a css pixel, as sharp as the screen is, within reason on a very large one. */
const dpr = () => Math.min(3, devicePixelRatio || 1, Math.sqrt(16e6 / Math.max(1, view.clientWidth * view.clientHeight)))
/** Portraits keep a readable size however far out the map is, and never outgrow their pictures. */
function sizeUp() {
  const own = Math.sqrt(scales.hero / .8)
  radius = Math.min(Math.max(34.4 * scales.hero, (innerWidth > 740 ? 16 : 14) * own / spot.k), Math.min(34, 66 / dpr()) * own / spot.k)
  RB.text = Math.min(Math.max(1, 12.5 / (33 * spot.k)), 25 / (33 * spot.k))
}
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

const OUTLINE = 'M431 67 C480 -12 612 -9 646 99 C1070 270 1031 922 517 982 C464 1069 330 1049 303 952 C-145 774 -58 124 431 67Z', field = new Path2D(OUTLINE)
const shapeOf = {}, form = name => shapeOf[name] ??= new Path2D(SHAPES[name])
// The game's pictures of the city are 1024 to a side; Quinn's lanes put them here.
const cityOf = (...names) => { const id = 'city ' + names; if (!shapeOf[id]) { const p = shapeOf[id] = new Path2D(); for (const n of names) p.addPath(form(n), new DOMMatrix([920 / 1024, 0, 0, 852 / 1024, 15, 105])) } return shapeOf[id] }
/** Quinn's joins between the two tunnel maps. */
const joins = [[725.5, 590, 725.5, 576, 5], [298.5, 433, 298.5, 448, 5], [649, 566, 664, 566, 9], [375, 458, 360, 458, 9], [585.5, 403, 585.5, 419, 7], [438.5, 621, 438.5, 605, 7], [585.5, 419, 598, 419, 7], [438.5, 605, 426, 605, 7], [692, 452, 706, 452, 10], [332, 572, 318, 572, 10], [582, 491, 582, 504, 7], [442, 533, 442, 520, 7]]

/** Draws upright at a place, whichever way round the board is. */
const put = (g, a, b, size, draw) => { g.save(); g.translate(a, b); if (state.flipped) g.rotate(Math.PI); g.scale(size, size); draw(g); g.restore() }
const MINT = '#90B4A5'
// The game's camp markers, in a box 16 wide: a triangle, with a bar under it for each tier.
const CAMP = [0, 1, 2].map(k => { const up = -k * 3, p = new Path2D(`M0 ${-8 + up}L7.8 ${6 + up}H-7.8Z`); for (let i = 0; i < k; i++) p.rect(-7.8, 9 + up + i * 7, 15.6, 4.2); return p })
const drawCamp = k => g => { g.lineJoin = 'round'; g.lineWidth = 4.4; g.strokeStyle = BLACK; g.stroke(CAMP[k]); g.fillStyle = MINT; g.fill(CAMP[k]) }
const drawVault = g => {
  g.fillStyle = BLACK; g.beginPath(); g.roundRect(-9.6, -11.6, 19.2, 23.2, 2.6); g.fill(); g.fillStyle = MINT; g.beginPath(); g.roundRect(-7.6, -9.6, 15.2, 19.2, 1); g.fill()
  g.lineWidth = 3.4; g.strokeStyle = BLACK; g.beginPath(); g.arc(0, 0, 4.7, 0, 7); g.stroke()
}
const stall = shut => g => {
  const tone = (a, b, u, v) => { const l = g.createLinearGradient(0, u, 0, v); l.addColorStop(0, shut ? '#b9b6ab' : a); l.addColorStop(1, shut ? '#77746b' : b); return l }
  const roof = new Path2D('M-6 -13H6V-9H10L15 -3.4V-2H-15V-3.4L-10 -9H-6Z'), foot = new Path2D(); foot.roundRect(-15.5, 5.5, 31, 6, 2.6); const legs = new Path2D('M-11 -2H-7V6H-11ZM7 -2H11V6H7Z')
  g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = BLACK; for (const p of [roof, legs, foot]) g.stroke(p); g.fillStyle = BLACK; g.fillRect(-8, -3, 16, 9)
  g.fillStyle = tone('#5fe0a0', '#4fc78a', -2, 6); g.fill(legs); g.fillStyle = tone('#a9ffc2', '#5ee79d', -13, -3); g.fill(roof); g.fillStyle = tone('#a9ffc2', '#35ab72', 5, 11.5); g.fill(foot)
}
/** The game's gold winged marker for the Mid Boss. */
const drawBoss = g => {
  const glow = g.createRadialGradient(0, 0, 60, 0, 0, 430); glow.addColorStop(0, '#ffd42a66'); glow.addColorStop(1, '#ffd42a00'); g.fillStyle = glow; g.fillRect(-430, -430, 860, 860)
  g.translate(-512, -512); const p = form('boss'), l = g.createLinearGradient(0, 290, 0, 760); l.addColorStop(0, '#fff27a'); l.addColorStop(.5, '#ffd92e'); l.addColorStop(1, '#c98f05')
  g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#2b1a02'; g.stroke(p); g.fillStyle = l; g.fill(p)
}
const drawBuff = (name, c) => g => { g.fillStyle = '#0d0a08b0'; g.beginPath(); g.arc(86, 87, 84, 0, 7); g.fill(); g.fillStyle = c; g.fill(form(name), 'evenodd') }
const letters = name => {
  const king = name === 'king', w = king ? 1280 : 1373
  return g => { g.translate(-w / 2, king ? -95 : -127); g.fillStyle = king ? '#E7B659' : '#8CA2F5'; g.fill(form(name)); if (!king) for (const [u, v, a, b, line] of [[785.04, 6.76, 91.83, 95.4, 1], [784.48, 56.09, 24.2, 25.1]]) { g.save(); g.translate(u, v); g.rotate(Math.PI / 4); g.lineWidth = 5; g.strokeStyle = g.fillStyle; line ? g.strokeRect(0, 0, a, b) : g.fillRect(0, 0, a, b); g.restore() } }
}
/** An objective: a plain diamond for a guardian, one with a dark heart for a walker or a shrine. */
function gem(g, r, c, heart, edge = 3.4) {
  const d = q => { g.beginPath(); g.moveTo(0, -q); g.lineTo(q, 0); g.lineTo(0, q); g.lineTo(-q, 0); g.closePath() }
  g.lineJoin = 'miter'; g.fillStyle = BLACK; d(r + edge * 1.1); g.fill()
  if (heart) { g.fillStyle = heart; d(r + .4); g.fill(); g.fillStyle = c; d(r - r * .085); g.fill(); g.fillStyle = heart; d(r * .43); g.fill() }
  else { g.fillStyle = c; d(r); g.fill() }
}
drawBuilding = (t, g) => put(g, t.a, t.b, towerFactor(t), () => {
  if (!state.fallen[t.id]) return gem(g, t.r, t.c, t.kind === 'Walker' || t.kind === 'Shrine' ? t.heart : null)
  g.globalAlpha *= .8; gem(g, t.r * .8, '#5d574d'); const d = t.r * .27; g.lineCap = 'round'
  for (const [c, w] of [[BLACK, 6.5], ['#cfc5b2', 3]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-d, -d); g.lineTo(d, d); g.moveTo(-d, d); g.lineTo(d, -d); g.stroke() }
})
/** A lane's wire, each side of it in its own color as far as that side has come. */
drawRail = (i, g) => {
  const { pts } = rails[i], ends = railEnds(i), overlap = ends[0] > ends[1], lines = [0, 1].map(side => {
    const dir = side ? -1 : 1, last = ends[side], line = new Path2D(); let u, v
    for (let j = side ? pts.length - 1 : 0; ; j += dir) {
      u = pts[j].x; v = pts[j].y
      if (overlap) {
        const off = dir * 4.3 * Math.min(1, Math.max(0, (j - ends[1] + 9) / 9), Math.max(0, (ends[0] + 9 - j) / 9)), a = pts[Math.max(0, j - 4)], b = pts[Math.min(pts.length - 1, j + 4)], len = Math.hypot(b.x - a.x, b.y - a.y) || 1
        u -= (b.y - a.y) * off / len; v += (b.x - a.x) * off / len
      }
      line.lineTo(u, v); if (j === last) break
    }
    return { line, at: [u, v], c: side ? '#b8412b' : WIRES[i], loose: depth(chains[i + side * 3]) > 0 }
  })
  for (const { line } of lines) { g.strokeStyle = '#0d0a08a8'; g.lineWidth = 8.4; g.stroke(line) }
  for (const { line, at, c, loose } of lines) {
    g.strokeStyle = c; g.lineWidth = 4.6; g.stroke(line)
    if (loose) { g.beginPath(); g.arc(...at, 6, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = BLACK; g.lineWidth = 2.4; g.stroke() }
  }
}
const BOXES = data.points.filter(p => p.layer === 'crates' || p.layer === 'toughCrates').map(p => ({ a: 15 + 920 * p.x, b: 105 + 852 * p.y, hard: p.layer === 'toughCrates', under: !!p.under }))
const crates = (g, below) => { for (const { a, b, hard, under } of BOXES) if (under === below) {
  const r = (hard ? 4.2 : 3.2) * scales.box; g.fillStyle = BLACK; g.fillRect(a - r - 1.1, b - r - 1.1, 2 * r + 2.2, 2 * r + 2.2)
  g.fillStyle = hard ? '#F08B3E' : '#EDC27C'; g.fillRect(a - r, b - r, 2 * r, 2 * r); if (under) { g.fillStyle = '#1d1712'; g.fillRect(a - r * .55, b - r * .55, r * 1.1, r * 1.1) }
} }
const VAULTS = [[383, 400], [383, 441], [383, 489], [231, 480], [224, 582], [336, 601], [655, 412], [731, 473], [572, 571], [618, 610], [727, 586]]

/** Waves, each with its lane lit behind it as far as it has pushed, as on the game's map. */
/** Markers grow a little slower than the map, so that zooming in opens up the streets. */
const closer = k => Math.min(1, (1.75 / k) ** .38)
const nearTower = (pts, near) => pts.map(p => Math.abs(p.x - 423) + Math.abs(p.y - 920) < 31 * near || Math.abs(p.x - 532) + Math.abs(p.y - 143) < 31 * near || buildings.some(t => Math.abs(p.x - t.a) + Math.abs(p.y - t.b) < (t.r + 3) * towerFactor(t) * near + 1))
const kept = {}
paintWaves = g => {
  g.save(); g.transform(UNIT, 0, 0, UNIT, 111, 0); g.lineJoin = 'round'
  const m = g.getTransform(), near = Math.ceil(closer(Math.hypot(m.a, m.b)) * 12) / 12
  state.waves.forEach((p, i) => {
    if (p === null) return
    for (const team of [1, -1]) {
      if (p * team < 0 && shoved(i, p)) continue
      const { pts } = rails[i], at = waveAt(i, p, team), [a, b, turn] = wavePose(i, at, team), size = scales.tower + '/' + scales.shrine + '/' + near, c = team > 0 ? LANES[i] : '#ff5a38'
      const shut = lanes.checked ? (kept[i]?.size === size ? kept[i] : kept[i] = { size, on: nearTower(pts, near) }).on : null
      const way = new Path2D(); let pen = false
      for (let j = team > 0 ? 0 : pts.length - 1; team > 0 ? j * 2 < at : j * 2 > at; j += team) { if (shut?.[j]) { pen = false; continue } pen ? way.lineTo(pts[j].x, pts[j].y) : way.moveTo(pts[j].x, pts[j].y); pen = true }
      g.lineCap = 'butt'; g.strokeStyle = '#0d0a08a8'; g.lineWidth = 8.6; g.stroke(way); g.strokeStyle = c; g.lineWidth = 5; g.stroke(way)
      g.save(); g.translate(a, b); g.rotate(turn); g.scale(.8 * scales.wave, .8 * scales.wave)
      g.strokeStyle = BLACK; g.lineWidth = 9; g.stroke(waveShape); g.fillStyle = LANES[i]; g.strokeStyle = team > 0 ? CREAM : ENEMY; g.lineWidth = 4; g.fill(waveShape); g.stroke(waveShape); g.fillStyle = BLACK; g.beginPath(); g.moveTo(9, 0); g.lineTo(-2, -6); g.lineTo(-2, 6); g.fill(); g.restore()
    }
  })
  g.restore()
}

/** The rim of the city, laid on with a brush. */
const rim = (() => {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', OUTLINE); const all = p.getTotalLength(), n = 420, d = new Path2D()
  const rough = i => { const a = i / n * 2 * Math.PI; return 5.4 + 2.5 * Math.sin(a * 3 + 1) + 1.7 * Math.sin(a * 11 + 2) + 1.1 * Math.sin(a * 29) + (Math.sin(a * 5 + 4) > .82 ? 3.4 : 0) }
  for (let i = 0; i <= n; i++) { const u = p.getPointAtLength(all * (i % n) / n), v = p.getPointAtLength(all * ((i + .5) % n) / n), l = Math.hypot(v.x - u.x, v.y - u.y) || 1, r = rough(i % n); d.lineTo(u.x + (v.y - u.y) / l * r, u.y - (v.x - u.x) / l * r) }
  d.closePath(); return d
})()

/** The whole city, in map units, for k pixels to a unit. plain: only the streets and lanes, for small pictures. */
function city(g, k, plain) {
  g.save(); g.transform(UNIT, 0, 0, UNIT, 111, 0); g.lineJoin = g.lineCap = 'round'; k *= UNIT
  const near = plain ? 1 : closer(k)
  // Blocks lit from the middle, as if someone stood there with a lamp; streets nearly black.
  const lamp = (...stops) => { const l = g.createRadialGradient(478, 531, 40, 478, 531, 600); stops.forEach((c, i) => l.addColorStop(i / (stops.length - 1), c)); return l }
  g.save(); g.translate(9, 12); g.fillStyle = '#00000040'; g.fill(rim); g.restore(); g.fillStyle = '#c9b48e'; g.fill(rim)
  g.save(); g.clip(field)
  g.fillStyle = lamp('#756d59', '#6a614e', '#564c3e', '#2f2822', '#1d1815'); g.fillRect(-60, -30, 1100, 1120)
  const streets = cityOf('street'); g.fillStyle = lamp('#2b2620', '#231c17', '#1a1411', '#140f0d'); g.fill(streets)
  g.save(); g.clip(streets); for (const [w, a] of [[13, .16], [7.5, .2], [3.4, .34]]) { g.lineWidth = w; g.strokeStyle = `rgba(7,4,3,${a})`; g.stroke(streets) } g.restore()
  g.lineWidth = .7; g.strokeStyle = '#8f856b55'; g.stroke(streets); g.restore()
  g.lineWidth = 2.6; g.strokeStyle = '#100c0b'; g.stroke(field)
  if (!plain) { put(g, 333, 158, 168 / 1373, letters('mother')); put(g, 628, 890, 178 / 1280, letters('king')) }
  if (lanes.checked) for (let i = 0; i < 3; i++) drawRail(i, g)
  if (!plain) {
    if (camps.checked) campsByTier.forEach((pts, t) => { for (const [a, b] of pts) put(g, a, b, .8 * scales.camp * near, drawCamp(t)) })
    if (boxes.checked) crates(g, false)
    if (vaults.checked) for (const [a, b] of VAULTS) put(g, a, b, .72 * scales.vault * near, drawVault)
    if (shops.checked) for (const [a, b, post] of [...laneShops, ...undergroundPoints('shops')]) put(g, a, b, 1.35 * scales.shop * near, stall(post && state.fallen[post]))
    if (buffs.checked) { put(g, 309, 524, .3 * near, g => { g.translate(-86, -87); drawBuff('gun', '#DB9E42')(g) }); put(g, 648, 533, .3 * near, g => { g.translate(-86, -87); drawBuff('run', '#71CCFF')(g) }) }
    if (boss.checked) put(g, 478, 531, .125 * near, drawBoss)
  }
  if (lanes.checked) {
    for (const [a, b, c, heart, turn] of [[532, 143, OBJECTIVE, '#4a1509', Math.PI], [423, 920, CREAM, '#54483a', 0]]) {
      g.save(); g.translate(a, b); g.rotate(turn); g.lineCap = 'butt'
      for (const [ink, w, gap] of [[BLACK, 21, 0], [c, 13, .05]]) { g.strokeStyle = ink; g.lineWidth = w; for (const [from, to] of [[0, .33], [.36, .64], [.67, 1]]) { g.beginPath(); g.arc(0, 0, 50, Math.PI * from + gap, Math.PI * to - gap); g.stroke() } }
      gem(g, 27, c, heart, 4); g.restore()
    }
    for (const t of buildings) drawBuilding(t, g)
  }
  if (!plain && underground.checked) { g.fillStyle = 'rgba(9,7,6,.86)'; g.fill(field) }
  if (!plain && underground.checked) {
    const rooms = cityOf('rooms'); g.lineWidth = 7; g.strokeStyle = '#7fd6b41c'; g.stroke(rooms); g.fillStyle = '#4a4438'; g.fill(rooms, 'evenodd'); g.lineWidth = 1.5; g.strokeStyle = '#90b4a5'; g.stroke(rooms)
  }
  if (!plain && tunnels.checked) {
    const ways = cityOf('tunnels'); g.lineWidth = 5; g.strokeStyle = '#06161acc'; g.stroke(ways); g.fillStyle = '#4fd8c2'; g.fill(ways, 'evenodd')
    g.save(); g.transform(920 / 1024, 0, 0, 852 / 1024, 15, 105); g.lineCap = 'butt'; g.strokeStyle = '#4fd8c2'; for (const [a, b, c, d, w] of joins) { const n = Math.hypot(c - a, d - b), u = (c - a) / n * 1.5, v = (d - b) / n * 1.5; g.lineWidth = w; g.beginPath(); g.moveTo(a - u, b - v); g.lineTo(c + u, d + v); g.stroke() } g.restore()
  }
  if (!plain && underground.checked) {
    if (camps.checked) for (const [a, b] of undergroundPoints('campMedium')) put(g, a, b, .8 * scales.camp * near, drawCamp(1))
    if (shops.checked) for (const [a, b] of undergroundPoints('shops')) put(g, a, b, 1.35 * scales.shop * near, stall(false))
  }
  if (!plain && underBoxes.checked) crates(g, true)
  g.restore()
}
/** One of the map's own markers, small, for the list that turns them on and off. */
const LOOKS = {
  lanes: g => { g.strokeStyle = BLACK; g.lineWidth = 6; g.beginPath(); g.moveTo(-12, 9); g.quadraticCurveTo(-4, 7, 0, 0); g.quadraticCurveTo(4, -7, 12, -9); g.stroke(); g.strokeStyle = LANES[1]; g.lineWidth = 3; g.stroke(); gem(g, 6.5, LANES[1], null, 2) },
  camps: drawCamp(1), tier1: drawCamp(0), tier2: drawCamp(1), tier3: drawCamp(2), vaults: drawVault, shops: stall(false),
  boxes: g => { g.fillStyle = BLACK; g.fillRect(-10, -7, 14, 14); g.fillRect(3, -3, 10, 10); g.fillStyle = '#EDC27C'; g.fillRect(-8, -5, 10, 10); g.fillStyle = '#F08B3E'; g.fillRect(5, -1, 6, 6) },
  underBoxes: g => { g.fillStyle = BLACK; g.fillRect(-8, -8, 16, 16); g.fillStyle = '#EDC27C'; g.fillRect(-6, -6, 12, 12); g.fillStyle = '#1d1712'; g.fillRect(-3.2, -3.2, 6.4, 6.4) },
  boss: g => { g.scale(.062, .062); drawBoss(g) }, buffs: g => { g.scale(.155, .155); g.translate(-86, -87); drawBuff('run', '#71CCFF')(g) },
  underground: g => { g.fillStyle = '#4a4438'; g.strokeStyle = BLACK; g.lineWidth = 5; const p = new Path2D('M-12 -4H-5L-2 -8H5L9 -4H12V4H9L5 8H-2L-5 4H-12Z'); g.stroke(p); g.strokeStyle = MINT; g.lineWidth = 2; g.stroke(p); g.fill(p) },
  tunnels: g => { const p = new Path2D('M-11 7H-3Q1 7 1 3V-3Q1 -7 5 -7H11'); g.strokeStyle = BLACK; g.lineWidth = 7.5; g.stroke(p); g.strokeStyle = '#4fd8c2'; g.lineWidth = 3.6; g.stroke(p) },
}
RB.mark = name => {
  const c = document.createElement('canvas'), k = 3; c.width = c.height = 27 * k; c.className = 'mark'
  const g = c.getContext('2d'); g.setTransform(k * .84, 0, 0, k * .84, 13.5 * k, (name === 'tier2' || name === 'camps' ? 13.2 : name === 'tier3' ? 12.6 : 13.5) * k); g.lineJoin = 'round'; LOOKS[name](g); return c
}
background = () => { ground.seen = ''; small = null; paintGround(); watchTowers(); if (scales.hero) sizeUp(); render(map) }
img.onload = tunnelMap.onload = ratMap.onload = null // Quinn's pictures of all this, not needed any more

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
  if (el === pad) { const g = el.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); for (const s of state.pad) paintStroke(g, paper[s.c] ? { ...s, c: paper[s.c] } : s); return }
  ink.seen = ''; paintInk(); RB.sync()
}
/** Turns a sheet so that map units land where the map is, k pixels to a unit. */
const aim = (g, left, top, k) => state.flipped ? g.setTransform(-k, 0, 0, -k, left + MAP * k, top + MAP * k) : g.setTransform(k, 0, 0, k, left, top)
const wipe = c => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); return g }
const where = () => { const q = dpr(); return [spot.left * q, spot.top * q, spot.k * q] }
/** Draws a sheet again only if the map has moved since, or something on it changed (seen is empty). */
const stale = c => { const now = [...where(), c.width, c.height, !!state.flipped].join(); return c.seen !== now && (c.seen = now, true) }
function paintInk() {
  if (!stale(ink)) return
  const g = wipe(ink); aim(g, ...where())
  for (const s of state.map) paintStroke(g, s)
  for (const s of RB.inks()) paintStroke(g, s)
}
function paintGround() { if (stale(ground)) { const g = wipe(ground), at = where(); aim(g, ...at); city(g, at[2]) } }
/** A small picture of a step. */
let small = null
RB.thumb = (el, step) => {
  const g = el.getContext('2d'), k = el.width / MAP
  if (small?.width !== el.width) { small = document.createElement('canvas'); small.width = small.height = el.width; const h = small.getContext('2d'); h.setTransform(k, 0, 0, k, 0, 0); city(h, k, true) }
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); g.drawImage(small, 0, 0); g.setTransform(k, 0, 0, k, 0, 0)
  for (const s of step.map) if (!s.erase) paintStroke(g, s.k ? s : { ...s, w: Math.max(s.w, 14) })
  for (const m of step.markers) { g.fillStyle = BLACK; g.beginPath(); g.arc(m.x, m.y, 82, 0, 7); g.fill(); g.fillStyle = teamInk[m.team]; g.beginPath(); g.arc(m.x, m.y, 60, 0, 7); g.fill() }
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
/** A hero as on the game's map: the cut-out head on a coin in the team's color, a little too big for it. */
function paintHero(g, m, [a, b], size, alpha) {
  const pic = portraits.get(m.name), r = radius * size, red = m.team === 'red', px = 1 / g.getTransform().a
  g.save(); g.globalAlpha = alpha; g.translate(oriented(a), oriented(b))
  g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, r * .22, r * 1.12, r * 1.1, 0, 0, 7); g.fill()
  g.fillStyle = BLACK; g.beginPath(); g.arc(0, 0, r * 1.09, 0, 7); g.fill()
  g.fillStyle = teamInk[m.team]; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill()
  g.fillStyle = red ? '#c93411' : '#cdb994'; g.beginPath(); g.arc(0, r * .1, r * .84, 0, 7); g.fill()
  if (pic?.naturalWidth) { g.imageSmoothingQuality = 'high'; const s = r * 1.06, up = r * .12; g.beginPath(); g.rect(-r * 2, -r * 2, r * 4, r * 2); g.arc(0, 0, r, 0, Math.PI); g.clip(); g.drawImage(pic, -s, -s - up, s * 2, s * 2) }
  g.restore(); g.save(); g.globalAlpha = alpha; g.translate(oriented(a) + r * .76, oriented(b) - r * .76); g.scale(r / 34, r / 34); g.lineJoin = 'round'
  if (m.ult) { const glow = g.createRadialGradient(0, 0, 6, 0, 0, 24); glow.addColorStop(0, '#ffcc00aa'); glow.addColorStop(1, '#ffcc0000'); g.fillStyle = glow; g.fillRect(-24, -24, 48, 48) }
  g.lineWidth = Math.max(5, 1.5 * px * 34 / r); g.strokeStyle = BLACK; g.stroke(BADGE); g.fillStyle = m.ult ? '#FFCC00' : '#8b867b'; g.fill(BADGE); g.fillStyle = BLACK; g.fill(BOLT); g.restore()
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

// ---- Labels: like the game's place names, a black slab with cream capitals ----

const LETTERS = '700 31px Pulp, "Arial Narrow", sans-serif', say = t => t.toUpperCase()
labelWidth = (g, text) => Math.min(2080, (g.measureText(say(text)).width + 36) * RB.text)
paintLabels = g => {
  g.save(); g.font = LETTERS; g.textBaseline = 'middle'; g.textAlign = 'center'
  for (const m of state.labels) {
    const w = labelWidth(g, m.text) / RB.text
    g.save(); g.translate(oriented(m.x), oriented(m.y)); g.scale(RB.text, RB.text); g.rotate(-.018)
    if (m.bg !== false) {
      const slab = () => { g.beginPath(); g.moveTo(-w / 2, -23); g.lineTo(w / 2 + 2, -26); g.lineTo(w / 2 - 3, 24); g.lineTo(-w / 2 + 4, 26); g.closePath() }
      g.save(); g.translate(4, 5); g.fillStyle = '#0005'; slab(); g.fill(); g.restore(); g.fillStyle = '#12100e'; slab(); g.fill()
    } else { g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = '#0d0a08'; g.strokeText(say(m.text), 0, 1) }
    g.fillStyle = m.color === '#fff9e7' ? CREAM : m.color; g.fillText(say(m.text), 0, 1); g.restore()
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
  const upright = () => g.setTransform(k, 0, 0, k, left, top), turned = () => aim(g, left, top, k)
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
  if (overlay(wipe(fx), ...where(), RB.now())) tick()
}
RB.tick = tick
/** The whole board as one picture, drawn for its own size. */
RB.picture = (size = 3000) => {
  const k = size / MAP, make = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c }, c = make(), marks = make()
  const g = c.getContext('2d'), h = marks.getContext('2d'); g.fillStyle = '#0c0e0d'; g.fillRect(0, 0, size, size)
  aim(g, 0, 0, k); city(g, k); aim(h, 0, 0, k); for (const s of state.map) paintStroke(h, s)
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(marks, 0, 0)
  const was = [radius, RB.text]; radius = 34.4 * scales.hero * 1.25; RB.text = 1
  overlay(g, 0, 0, k, RB.now()); [radius, RB.text] = was; return c
}
document.fonts?.ready.then(() => tick())
return RB
})()
