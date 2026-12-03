// Pluck with a round top and, optionally, Neuralink's dip: the fall runs past the
// line into a rounded trough and comes back up to it before the line carries on.
// No clipping: the left leg's flat end is drawn as geometry so every browser
// (Safari included) renders it the same. 35 units high; the outer edge stays put as
// the stroke grows inward. Shipped: steeper rise, sw 3 (site), 5.6 (tab icon), 4.4 (home screen).
const NEURALINK = '<path fill="#fff" fill-rule="evenodd" d="M30.8777 22.4886H0.705078L22.5011 2.28693C24.3585 0.565492 27.0293 -0.000275522 29.47 0.809903C31.9102 1.62058 33.6439 3.6498 33.994 6.10498L37.476 30.5019C37.5803 31.2306 38.0767 31.8049 38.8036 32.0367C39.5305 32.2696 40.2868 32.0946 40.8255 31.572L50.1712 22.4886H39.4676L39.1096 20.2688H55.7051L42.4717 33.131C41.6499 33.9302 40.5593 34.3566 39.4367 34.3566C38.9823 34.3566 38.5221 34.2862 38.073 34.1429C36.5143 33.6455 35.4074 32.3656 35.1842 30.8031L31.7021 6.40672C31.4673 4.75921 30.3499 3.45166 28.7127 2.90802C27.0759 2.36337 25.3548 2.72899 24.108 3.88365L6.42923 20.2688H30.5522L30.8777 22.4886Z"/>';
const f2 = (v) => +v.toFixed(2);
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]], add = (p, q) => [p[0] + q[0], p[1] + q[1]], mul = (p, s) => [p[0] * s, p[1] * s];
const len = (p) => Math.hypot(p[0], p[1]), unit = (p) => mul(p, 1 / len(p));
// Corners rounded with a quadratic whose ends sit r along each side.
function corners(pts, radii) {
  let d = "";
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1], r = radii[i] || 0;
    if (!r) { d += ` L${f2(x)},${f2(y)}`; continue; }
    const a = Math.hypot(x - px, y - py), b = Math.hypot(nx - x, ny - y), k = Math.min(r, a / 2, b / 2);
    d += ` L${f2(x + (px - x) * k / a)},${f2(y + (py - y) * k / a)} Q${f2(x)},${f2(y)} ${f2(x + (nx - x) * k / b)},${f2(y + (ny - y) * k / b)}`;
  }
  const e = pts[pts.length - 1]; return d + ` L${f2(e[0])},${f2(e[1])}`;
}
// o: x0 left foot, ax apex x, tx where the fall meets its lowest point, R top radius, dip depth below the line,
// back = how far right the return climbs back to the line, rt/rb trough and return radii, rf foot radius, sw stroke.
function mark(o) {
  const vb = o.vb ?? 56, sw = o.sw ?? 2.2, LOW = 35 - sw / 2, TOP = 0.5 + sw / 2, R = o.R, dip = o.dip ?? 0, base = LOW - dip, end = vb - 0.6;
  const cut = base + sw / 2;
  function make(ay) {
    const V = [o.ax, ay], low = [o.tx, LOW];
    const u1 = unit(sub([o.x0, base], V)), u2 = unit(sub(low, V));
    const th = Math.acos(u1[0] * u2[0] + u1[1] * u2[1]), t = R / Math.tan(th / 2);
    const T1 = add(V, mul(u1, t)), T2 = add(V, mul(u2, t));
    const centre = add(V, mul(unit(add(u1, u2)), R / Math.sin(th / 2)));
    // The left leg ends flat on the bottom edge of the line: stop the stroke where its
    // square end clears that edge, then fill the small wedge down to it.
    const n = [-u1[1], u1[0]], h = sw / 2, sy = cut - Math.abs(n[1]) * h;
    const S = add(V, mul(u1, (sy - V[1]) / u1[1]));
    const Ca = add(S, mul(n, h)), Cb = sub(S, mul(n, h));
    const ext = (C) => add(C, mul(u1, (cut - C[1]) / u1[1]));
    const back = mul(u1, -0.35);
    const wedge = [add(Ca, back), ext(Ca), ext(Cb), add(Cb, back)];
    let tail;
    if (dip) tail = corners([T2, low, [o.tx + o.back, base], [end, base]], [0, o.rt ?? 3.4, o.rb ?? 3.2, 0]);
    else tail = corners([T2, low, [end, base]], [0, o.rf ?? 2.8, 0]);
    const d = `M${f2(S[0])},${f2(S[1])} L${f2(T1[0])},${f2(T1[1])} A${R},${R} 0 0 1 ${f2(T2[0])},${f2(T2[1])}` + tail;
    return { d, wedge, ytop: centre[1] - R };
  }
  let ay = TOP, r;
  for (let i = 0; i < 8; i++) { r = make(ay); ay -= r.ytop - TOP; }
  r = make(ay);
  return { vb, svg: `<path fill="none" stroke="#fff" stroke-width="${sw}" stroke-linejoin="round" d="${r.d}"/><path fill="#fff" d="M${r.wedge.map((p) => `${f2(p[0])},${f2(p[1])}`).join(" L")}Z"/>` };
}
const P = { x0: 1.2, ax: 9.5, tx: 35.2, R: 5.6 };
const ST = { x0: 1.2, ax: 6.8, tx: 34, R: 5.6 };
const VARIANTS = [
  { key: "neuralink", name: "Neuralink", note: "Reference: the fall runs well below the line and comes back.", m: { vb: 56, svg: NEURALINK } },
  { key: "rounder", name: "Rounder", note: "No dip, for comparison.", m: mark(P) },
  { key: "steep", name: "Rounder, steeper rise", note: "No dip, for comparison.", m: mark(ST) },
  { key: "d1", name: "Slight dip", note: "The fall just overshoots the line, then settles onto it.", m: mark({ ...P, dip: 3, back: 6 }) },
  { key: "d2", name: "Dip", note: "A clear dip below the line before it comes back.", m: mark({ ...P, dip: 6.5, back: 7.5 }) },
  { key: "d3", name: "Deep dip", note: "As deep as Neuralink's, about a third of the height.", m: mark({ ...P, dip: 10.5, back: 9 }) },
  { key: "s2", name: "Steeper rise, dip", note: "The near-vertical rise with a clear dip.", m: mark({ ...ST, dip: 6.5, back: 7.5 }) },
  { key: "s3", name: "Steeper rise, deep dip", note: "The near-vertical rise with Neuralink's depth.", m: mark({ ...ST, dip: 10.5, back: 9 }) },
  { key: "sharp", name: "Dip, pointed trough", note: "The bottom of the dip comes to a point while the top stays round.", m: mark({ ...P, dip: 6.5, back: 7.5, rt: 1 }) },
  { key: "quick", name: "Dip, quick return", note: "It climbs back to the line steeply.", m: mark({ ...P, dip: 6.5, back: 4.2 }) },
  { key: "bold", name: "Dip, bold", note: "A heavier stroke that holds up at tab size.", m: mark({ ...P, dip: 6.5, back: 7.5, sw: 3.1 }) },
];
