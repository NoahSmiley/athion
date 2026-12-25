"""Turns the game's 1024-pixel street and tunnel maps into shapes, so Quinn's Routebook stays sharp
at any zoom: content/routebook/shapes.js. Run: python3 trace.py <folder with the pictures> <out.js>.
Needs Pillow and numpy. The pictures are the three inside Quinn's index.html."""
import sys, json, math, re
import numpy as np
from PIL import Image

def contours(f, level):
    """Marching squares: closed lines where the field crosses the level, corners to a fraction of a pixel."""
    f = np.pad(f, 1, constant_values=0).astype(float); up = f >= level; h, w = f.shape; nxt = {}
    mix = lambda a, b: (level - a) / (b - a)
    ys, xs = np.nonzero((up[:-1, :-1] != up[1:, 1:]) | (up[1:, :-1] != up[:-1, 1:]) | (up[:-1, :-1] != up[:-1, 1:]))
    for y, x in zip(ys.tolist(), xs.tolist()):
        a, b, c, d = up[y, x], up[y, x + 1], up[y + 1, x + 1], up[y + 1, x]
        T, R, B, L = ('h', y, x), ('v', y, x + 1), ('h', y + 1, x), ('v', y, x)
        k = a * 8 + b * 4 + c * 2 + d
        for s, e in {1: [(L, B)], 2: [(B, R)], 3: [(L, R)], 4: [(R, T)], 5: [(L, T), (R, B)], 6: [(B, T)], 7: [(L, T)], 8: [(T, L)], 9: [(T, B)], 10: [(T, R), (B, L)], 11: [(T, R)], 12: [(R, L)], 13: [(R, B)], 14: [(B, L)]}.get(k, []):
            nxt[s] = e
    def at(e):
        o, y, x = e
        return (x + mix(f[y, x], f[y, x + 1]) - .5, y - .5) if o == 'h' else (x - .5, y + mix(f[y, x], f[y + 1, x]) - .5)
    out = []
    while nxt:
        s = next(iter(nxt)); ring = []; e = s
        while e in nxt: ring.append(at(e)); e = nxt.pop(e)
        if len(ring) > 7: out.append(ring)
    return out

def dp(p, tol):
    if len(p) < 3: return p
    (ax, ay), (bx, by) = p[0], p[-1]; dx, dy = bx - ax, by - ay; n = math.hypot(dx, dy)
    d = [abs((x - ax) * dy - (y - ay) * dx) / n if n > 1e-9 else math.hypot(x - ax, y - ay) for x, y in p]
    i = max(range(len(d)), key=d.__getitem__)
    return [p[0], p[-1]] if d[i] <= tol else dp(p[:i + 1], tol)[:-1] + dp(p[i:], tol)

def tidy(ring, tol, cut=2.4):
    k = max(range(len(ring)), key=lambda i: ring[i][0] + ring[i][1]); ring = ring[k:] + ring[:k]
    far = max(range(len(ring)), key=lambda i: math.dist(ring[i], ring[0]))
    p = dp(ring[:far + 1], tol)[:-1] + dp(ring[far:] + ring[:1], tol)[:-1]
    # Walls that run straight across or straight down do so exactly.
    for _ in range(2):
        for i in range(len(p)):
            (ax, ay), (bx, by) = p[i], p[(i + 1) % len(p)]; j = (i + 1) % len(p); L = math.hypot(bx - ax, by - ay)
            if L < 1.6: continue
            if abs(ay - by) < min(1.05, L * .4): m = (ay + by) / 2; p[i] = (ax, m); p[j] = (bx, m)
            elif abs(ax - bx) < min(1.05, L * .4): m = (ax + bx) / 2; p[i] = (m, ay); p[j] = (m, by)
    # The blur of the picture cuts corners off; put them back where the two walls meet.
    i = 0
    while i < len(p) and len(p) > 4:
        n = len(p); a, b, c, d = p[i - 1], p[i], p[(i + 1) % n], p[(i + 2) % n]
        s = math.dist(b, c)
        if s < cut and math.dist(a, b) > s * 1.1 and math.dist(c, d) > s * 1.1:
            x1, y1, x2, y2 = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]; den = x1 * y2 - y1 * x2
            if abs(den) > .35 * math.hypot(x1, y1) * math.hypot(x2, y2):
                t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / den; q = (a[0] + x1 * t, a[1] + y1 * t)
                if math.dist(q, b) < cut * 1.1 and math.dist(q, c) < cut * 1.1: p[i] = q; p.pop((i + 1) % n); continue
        i += 1
    # Points in the middle of a wall say nothing.
    q = [b for i, b in enumerate(p) if abs((b[0] - p[i - 1][0]) * (p[(i + 1) % len(p)][1] - b[1]) - (b[1] - p[i - 1][1]) * (p[(i + 1) % len(p)][0] - b[0])) > .15]
    return q if len(q) > 2 else p

def d_of(rings):
    out = []; num = lambda v: re.sub(r'\.0$', '', f'{v:.1f}')
    for p in rings:
        n = len(p); soft = []
        for i in range(n):
            a, b, c = p[i - 1], p[i], p[(i + 1) % n]; u, v = math.dist(a, b), math.dist(b, c)
            turn = abs((math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0]) + math.pi) % (2 * math.pi) - math.pi)
            soft.append(turn < .8 and min(u, v) < 9 and max(u, v) < 60)
        # A bend is a curve only among bends, four in a row; a lone cut corner is a cut corner.
        soft = [s and n > 6 and any(all(soft[(i - k + j) % n] for j in range(4)) for k in range(4)) for i, s in enumerate(soft)]
        s = ''
        for i in range(n):
            b = p[i]
            if soft[i]:
                a, c = p[i - 1], p[(i + 1) % n]; A = [(b[k] + a[k]) / 2 if soft[i - 1] else b[k] + (a[k] - b[k]) * min(.5, 4 / max(.01, math.dist(a, b))) for k in (0, 1)]; C = [(b[k] + c[k]) / 2 if soft[(i + 1) % n] else b[k] + (c[k] - b[k]) * min(.5, 4 / max(.01, math.dist(c, b))) for k in (0, 1)]
                s += f"{'L' if s else 'M'}{num(A[0])} {num(A[1])}Q{num(b[0])} {num(b[1])} {num(C[0])} {num(C[1])}"
            else: s += f"{'L' if s else 'M'}{num(b[0])} {num(b[1])}"
        out.append(s + 'Z')
    return ''.join(out)

if __name__ == '__main__':
    src, dst = sys.argv[1:3]; res = {}
    pic = lambda n: np.array(Image.open(f'{src}/{n}').convert('RGBA')).astype(float)
    street = pic('q-img.png')[..., 3]
    fields = {'street': (street, 105)}
    for name, f in (('rooms', 'q-nelMap.png'), ('tunnels', 'q-ratMap.png')):
        # A room is plain gray; the glow around it is green.
        v = pic(f); solid = np.clip(np.minimum((v[..., 3] - 195) / 40, (74 - v[..., 1]) / 30), 0, 1)
        fields[name] = ((np.where(v[..., 3] > 190, np.clip(1 - (v[..., 1] - v[..., 0]) / 12, 0, 1), 0) if name == 'rooms' else solid) * 255, 150 if name == 'rooms' else 110)
    boss = Image.open(f'{src}/q-boss.png').convert('RGBA'); v = np.array(boss.resize((1024, 1024), Image.LANCZOS)).astype(float)
    fields['boss'] = (v[..., 0] * v[..., 3] / 255, 150)
    for name, (f, level) in fields.items():
        rings = [tidy(r, 1.6 if name == 'boss' else .42, 4 if name == 'rooms' else 2.4) for r in contours(f, level)]
        area = lambda p: abs(sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))) / 2
        rings = [r for r in rings if area(r) > (60 if name == 'boss' else 5)]; res[name] = d_of(rings); print(name, len(rings), 'shapes', sum(map(len, rings)), 'corners', len(res[name]), 'bytes')
    extra = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else {}
    open(dst, 'w').write("// The streets, rooms and tunnels of the city and the marks on it, as shapes: sharp at any zoom.\n// Made by scripts/routebook-trace.py from the game's own pictures (ART.md); don't edit by hand.\nconst SHAPES = " + json.dumps({**res, **extra}, indent=0) + '\n')
