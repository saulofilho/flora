// DITHER FLORA — procedural pixel specimens.
// Every specimen is drawn on a small grid of palette indices (-1 = empty),
// then scaled up with nearest-neighbour, or exported as SVG rects.

// ---------- palette ----------
export const C = { ink: 0, red: 1, orange: 2, yellow: 3, green: 4, blue: 5, purple: 6, lilac: 7, pink: 8, lime: 9, white: 10 };
export const PALETTES = {
  paper: ['#17171b', '#ea3a1d', '#f47b20', '#f7d61b', '#1f8a3d', '#2547e0', '#8c3fd6', '#b7a0e8', '#f2788a', '#c9e94b', '#f6f3e8'],
  night: ['#22223a', '#f0401f', '#f6821f', '#f8dc1e', '#22994a', '#2b55f0', '#9a4ae6', '#c0a8f0', '#f5839a', '#cff052', '#f6f3e8'],
};
const { ink, red, orange, yellow, green, blue, purple, lilac, pink, lime, white } = C;

// ---------- randomness & noise ----------
export function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct = 3) {
  let v = 0, a = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { v += a * vnoise(x * f, y * f, s + i * 31); norm += a; f *= 2; a *= 0.5; }
  return v / norm;
}
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bay = (x, y) => (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const TAU = Math.PI * 2;

// ---------- grid ----------
export class Grid {
  constructor(n) { this.n = n; this.c = new Int8Array(n * n).fill(-1); }
  get(x, y) { return x >= 0 && y >= 0 && x < this.n && y < this.n ? this.c[y * this.n + x] : -1; }
  set(x, y, c) { if (x >= 0 && y >= 0 && x < this.n && y < this.n) this.c[y * this.n + x] = c; }
  px(u) { return Math.floor(((u + 1) / 2) * this.n); }
}

// Paint a scalar field: each stop [threshold, colour] wins when value >= threshold.
// Colour: index, -1 to clear, null to skip, or an array to pick from per pixel.
function paint(g, f, stops, o = {}) {
  const n = g.n, s = o.seed | 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = ((x + 0.5) / n) * 2 - 1, v = ((y + 0.5) / n) * 2 - 1;
    let val = f(u, v, x, y);
    if (val === null || Number.isNaN(val)) continue;
    if (o.bayer) val += (bay(x, y) - 0.5) * o.bayer;
    if (o.jitter) val += (hash2(x, y, s) - 0.5) * o.jitter;
    let c;
    for (const st of stops) if (val >= st[0]) c = st[1];
    if (c === undefined || c === null) continue;
    if (Array.isArray(c)) c = c[Math.floor(hash2(x, y, s + 977) * c.length)];
    const i = y * n + x;
    if (o.inside && g.c[i] < 0) continue;
    if (o.outside && g.c[i] >= 0) continue;
    g.c[i] = c;
  }
}

// Ragged halo rings around whatever is filled.
function rim(g, r, cols, p = 0.7) {
  const n = g.n;
  for (const c of cols) {
    const add = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (g.c[y * n + x] >= 0) continue;
      if (g.get(x + 1, y) >= 0 || g.get(x - 1, y) >= 0 || g.get(x, y + 1) >= 0 || g.get(x, y - 1) >= 0)
        if (r() < p) add.push(y * n + x);
    }
    for (const i of add) g.c[i] = c;
  }
}
// Misregistered copies of the shape (chromatic fringes), nearest layer first.
function fringe(g, layers) {
  const n = g.n, orig = g.c.slice();
  for (const { dx, dy, c } of layers)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const sx = x - dx, sy = y - dy;
      if (g.c[y * n + x] < 0 && sx >= 0 && sy >= 0 && sx < n && sy < n && orig[sy * n + sx] >= 0) g.c[y * n + x] = c;
    }
}
// Loose pixels flung out from the body.
function scatter(g, r, count, cols, dist) {
  const n = g.n, filled = [];
  for (let i = 0; i < n * n; i++) if (g.c[i] >= 0) filled.push(i);
  if (!filled.length) return;
  for (let k = 0; k < count; k++) {
    const i = filled[Math.floor(r() * filled.length)];
    const a = r() * TAU, d = 1 + r() * dist;
    const x = (i % n) + Math.round(Math.cos(a) * d), y = Math.floor(i / n) + Math.round(Math.sin(a) * d);
    if (g.get(x, y) < 0) g.set(x, y, cols[Math.floor(r() * cols.length)]);
  }
}
function glitchRows(g, r, amt, prob) {
  const n = g.n;
  for (let y = 0; y < n; y++) {
    const hit = r() < prob, sh = Math.round((r() - 0.5) * 2 * amt);
    if (!hit || !sh) continue;
    const row = g.c.slice(y * n, y * n + n);
    for (let x = 0; x < n; x++) { const sx = x - sh; g.c[y * n + x] = sx >= 0 && sx < n ? row[sx] : -1; }
  }
}
function line(g, x0, y0, x1, y1, c, p = 1, r = Math.random) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (r() < p) g.set(x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
function edgesOnly(g) {
  const n = g.n, out = new Grid(n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = g.get(x, y);
    if (c < 0) continue;
    if (g.get(x + 1, y) < 0 || g.get(x - 1, y) < 0 || g.get(x, y + 1) < 0 || g.get(x, y - 1) < 0) out.set(x, y, c);
  }
  return out;
}

// ---------- field helpers ----------
function balls(r, k, spread, rmin, rmax) {
  const b = [];
  for (let i = 0; i < k; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * spread;
    b.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: rmin + r() * (rmax - rmin), p: r() * TAU });
  }
  return b;
}
function wob(b, t, amp = 0.035) {
  return b.map((o, i) => ({ ...o, x: o.x + amp * Math.sin(t * 1.3 + o.p + i), y: o.y + amp * Math.cos(t * 1.1 + o.p * 1.7) }));
}
function meta(b) {
  return (u, v) => {
    let s = 0;
    for (const o of b) { const dx = u - o.x, dy = v - o.y; s += (o.r * o.r) / (dx * dx + dy * dy + 1e-4); }
    return s;
  };
}
// Field that is 1 on a radial outline R(theta) and grows inward.
function polar(R) { return (u, v) => { const p = Math.hypot(u, v) + 1e-4; return R(Math.atan2(v, u)) / p; }; }
const adiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// ---------- specimens ----------
// each: (r, n, t, seed) -> Grid
export const KINDS = [
  {
    id: 'lobes', name: 'Lobes',
    make(r, n, t, s) {
      const g = new Grid(n), b = wob(balls(r, 5, 0.42, 0.13, 0.24), t);
      paint(g, meta(b), [[1, orange], [1.32, green], [2.4, [green, yellow, yellow]], [3.4, yellow]], { bayer: 0.35, seed: s });
      rim(g, r, [purple], 0.35);
      return g;
    },
  },
  {
    id: 'halo', name: 'Halo',
    make(r, n, t, s) {
      const g = new Grid(n), b = wob(balls(r, 6, 0.38, 0.14, 0.22), t);
      paint(g, meta(b), [[1, red], [1.18, orange], [1.45, green], [1.9, [green, yellow]], [2.25, -1]], { jitter: 0.3, seed: s });
      rim(g, r, [purple, orange], 0.4);
      return g;
    },
  },
  {
    id: 'contour', name: 'Contour',
    make(r, n, t, s) {
      const g = new Grid(n);
      const b = wob(balls(r, 6, 0.42, 0.13, 0.2), t);
      paint(g, meta(b), [[1, ink], [1.1, yellow], [1.2, green], [1.3, red], [1.42, ink], [1.54, blue], [1.66, yellow], [1.8, -1]], { bayer: 0.08, seed: s });
      return g;
    },
  },
  {
    id: 'star', name: 'Star',
    make(r, n, t, s) {
      const g = new Grid(n), k = 6 + Math.floor(r() * 3), ph = r() * TAU + t * 0.15, a = 0.22 + r() * 0.12;
      const f = polar((th) => 0.6 * (1 + a * Math.cos(k * th + ph)) * (0.92 + 0.16 * fbm(Math.cos(th) * 2 + 9, Math.sin(th) * 2, s)));
      paint(g, f, [[1, yellow], [1.1, red], [1.22, ink], [1.55, yellow], [1.75, ink], [2.1, [yellow, white]], [2.35, -1]], { jitter: 0.12, seed: s });
      rim(g, r, [green, yellow], 0.35);
      scatter(g, r, n * 0.6, [yellow, green, red], 3);
      return g;
    },
  },
  {
    id: 'spheres', name: 'Spheres',
    make(r, n, t, s) {
      const g = new Grid(n), k = 5 + Math.floor(r() * 4);
      const ramps = [[ink, blue, blue, red], [ink, blue, red, orange], [ink, red, red, yellow], [ink, ink, blue, red]];
      const sph = [];
      for (let i = 0; i < k; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * 0.42;
        sph.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.14 + r() * 0.2, ramp: ramps[Math.floor(r() * ramps.length)] });
      }
      sph.sort((A, B) => A.y - B.y);
      const L = [-0.55, -0.6, 0.58], Lt = t * 0.4;
      for (const o of sph) {
        const ox = o.x + 0.02 * Math.sin(Lt + o.r * 20);
        paint(g, (u, v) => {
          const dx = (u - ox) / o.r, dy = (v - o.y) / o.r, d2 = dx * dx + dy * dy;
          if (d2 > 1) return null;
          const z = Math.sqrt(1 - d2);
          return Math.max(0, dx * L[0] + dy * L[1] + z * L[2]);
        }, [[-1, o.ramp[0]], [0.3, o.ramp[1]], [0.62, o.ramp[2]], [0.88, o.ramp[3]]], { bayer: 0.3, seed: s });
      }
      rim(g, r, [yellow, green], 0.55);
      return g;
    },
  },
  {
    id: 'mosaic', name: 'Mosaic',
    make(r, n, t, s) {
      const g = new Grid(n), cell = Math.max(3, Math.round(n / 18));
      const cols = [ink, ink, red, orange, red, purple];
      for (let cy = 0; cy < n; cy += cell) for (let cx = 0; cx < n; cx += cell) {
        const u = ((cx + cell / 2) / n) * 2 - 1, v = ((cy + cell / 2) / n) * 2 - 1;
        const d = Math.hypot(u * 1.1, v) + (fbm(u * 3 + t * 0.2, v * 3, s) - 0.5) * 0.5;
        const dens = 1.45 - d * 1.9;
        if (r() > dens) continue;
        const c = d < 0.3 ? (r() < 0.6 ? ink : red) : cols[Math.floor(r() * cols.length)];
        const sz = r() < 0.25 ? cell - 1 : cell, hollow = r() < 0.08;
        for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++)
          if (!hollow || x === 0 || y === 0 || x === sz - 1 || y === sz - 1) g.set(cx + x, cy + y, c);
      }
      scatter(g, r, n * 0.3, [green, purple, red], cell * 2);
      return g;
    },
  },
  {
    id: 'bubbles', name: 'Bubbles',
    make(r, n, t, s) {
      const g = new Grid(n), b = wob(balls(r, 26, 0.6, 0.045, 0.08), t, 0.02);
      paint(g, meta(b), [[1, purple], [1.5, blue], [2.6, green], [4.2, yellow]], { bayer: 0.4, seed: s });
      return g;
    },
  },
  {
    id: 'spiral', name: 'Spiral',
    make(r, n, t, s) {
      const g = new Grid(n), arms = 2 + Math.floor(r() * 2), tw = 2.2 + r(), dir = r() < 0.5 ? 1 : -1;
      const cols = [blue, yellow, green, ink, blue, red];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = ((x + 0.5) / n) * 2 - 1, v = ((y + 0.5) / n) * 2 - 1, p = Math.hypot(u, v);
        const edge = 0.68 + (fbm(u * 3, v * 3, s) - 0.5) * 0.3;
        if (p > edge) continue;
        const dens = Math.min(1, (edge - p) * 6);
        if (hash2(x, y, s) > dens) continue;
        const arm = (((dir * Math.atan2(v, u)) / TAU) * arms + Math.log(p + 0.05) * tw - t * 0.25) % 1;
        const k = Math.floor(((arm + 1) % 1) * cols.length + (hash2(x, y, s + 5) - 0.5) * 1.6);
        g.set(x, y, p < 0.06 ? white : cols[(k + cols.length) % cols.length]);
      }
      scatter(g, r, n * 0.4, [yellow, blue, ink], 4);
      return g;
    },
  },
  {
    id: 'burst', name: 'Burst',
    make(r, n, t, s) {
      const g = new Grid(n), spikes = [];
      for (let i = 0; i < 28; i++) spikes.push({ a: r() * TAU, l: 0.15 + r() * 0.55, w: 0.04 + r() * 0.08 });
      const R = (th) => { let v = 0.24 + 0.02 * Math.sin(t * 2); for (const k of spikes) v += k.l * Math.max(0, 1 - Math.abs(adiff(th, k.a)) / k.w) ** 2; return v; };
      paint(g, polar(R), [[1, yellow], [1.15, red], [1.45, ink], [3.2, red], [6, white]], { jitter: 0.25, seed: s });
      const cx = n / 2, cy = n / 2;
      for (let i = 0; i < 10; i++) {
        const a = r() * TAU, l = (0.5 + r() * 0.45) * n * 0.5;
        line(g, Math.round(cx + Math.cos(a) * n * 0.15), Math.round(cy + Math.sin(a) * n * 0.15),
          Math.round(cx + Math.cos(a) * l), Math.round(cy + Math.sin(a) * l), [yellow, green, ink][i % 3], 0.8, r);
      }
      return g;
    },
  },
  {
    id: 'pollen', name: 'Pollen',
    make(r, n, t, s) {
      const g = new Grid(n), R = 0.6 + 0.03 * Math.sin(t);
      paint(g, (u, v) => { const p = Math.hypot(u, v); return p > R ? null : 1 - p / R; },
        [[0, purple], [0.18, [purple, blue]], [0.3, blue], [0.45, green], [0.62, [green, yellow]], [0.75, yellow]], { jitter: 0.28, seed: s });
      paint(g, (u, v, x, y) => (hash2(x, y, s + 3) < 0.55 * Math.max(0, (Math.hypot(u, v) / R - 0.62) / 0.38) ? 1 : null), [[0, -1]]);
      scatter(g, r, n * 0.5, [purple, lilac], 3);
      return g;
    },
  },
  {
    id: 'dust', name: 'Dust',
    make(r, n, t, s) {
      const g = new Grid(n), ang = -0.4 + r() * 0.8, ca = Math.cos(ang), sa = Math.sin(ang);
      paint(g, (u, v, x, y) => {
        const a = (u * ca + v * sa) / 0.72, b = (-u * sa + v * ca) / 0.38, d = Math.hypot(a, b);
        if (d > 1) return null;
        const dens = (1 - d) ** 0.6 * (0.8 + 0.3 * Math.sin(t * 2 + a * 4));
        if (hash2(x, y, s) > dens) return null;
        return (a + 1) / 2 + (hash2(x, y, s + 1) - 0.5) * 0.35;
      }, [[-1, red], [0.15, [red, orange]], [0.35, orange], [0.6, [orange, yellow]], [0.78, yellow]]);
      paint(g, (u, v, x, y) => (Math.hypot(u * 1.8, v * 2.6) < 0.35 && hash2(x, y, s + 7) < 0.35 ? 1 : null), [[0, ink]]);
      scatter(g, r, n * 0.5, [orange, yellow, pink], 3);
      return g;
    },
  },
  {
    id: 'shards', name: 'Shards',
    make(r, n, t, s) {
      const g = new Grid(n), k = 6 + Math.floor(r() * 4);
      const pal = [[blue, ink], [yellow, blue], [ink, blue], [blue, yellow]];
      for (let i = 0; i < k; i++) {
        const a = r() * TAU + t * 0.05, l = 0.5 + r() * 0.35, w = 0.55 + r() * 0.45;
        const tip = [Math.cos(a) * l, Math.sin(a) * l];
        const b0 = [Math.cos(a + w) * 0.22, Math.sin(a + w) * 0.22], b1 = [Math.cos(a - w) * 0.22, Math.sin(a - w) * 0.22];
        const mid = [(b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2], [cl, cd] = pal[Math.floor(r() * pal.length)];
        paint(g, (u, v) => {
          const cr = (A, B) => (B[0] - A[0]) * (v - A[1]) - (B[1] - A[1]) * (u - A[0]);
          const d1 = cr(tip, b0), d2 = cr(b0, b1), d3 = cr(b1, tip);
          if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) return null;
          return cr(tip, mid) > 0 ? 1 : 0;
        }, [[0, cd], [1, cl]], { bayer: 0.5, seed: s + i });
      }
      paint(g, (u, v, x, y) => hash2(x, y, s + 9), [[0.9, [yellow, ink, blue]]], { inside: true });
      return g;
    },
  },
  {
    id: 'web', name: 'Web',
    make(r, n, t, s) {
      const g = new Grid(n), k = 4 + Math.floor(r() * 2), ph = r() * TAU + t * 0.1;
      const R = (th) => { let v = 0.3; for (let i = 0; i < k; i++) v += 0.5 * Math.max(0, 1 - Math.abs(adiff(th, ph + (i * TAU) / k)) / 0.5) ** 3; return v; };
      paint(g, (u, v) => polar(R)(u, v) + (fbm(u * 5, v * 5, s) - 0.5) * 0.5, [[1, [lilac, pink, lime]]], { seed: s });
      paint(g, (u, v) => fbm(u * 4 + t * 0.2, v * 4, s + 2), [[0, purple], [0.38, lilac], [0.5, pink], [0.62, lime], [0.72, blue]], { inside: true, jitter: 0.12, seed: s });
      const holes = wob(balls(r, 6, 0.32, 0.05, 0.09), t, 0.015);
      paint(g, meta(holes), [[0.75, ink], [1, -1]], { inside: true, bayer: 0.2, seed: s });
      return g;
    },
  },
  {
    id: 'vortex', name: 'Vortex',
    make(r, n, t, s) {
      const g = new Grid(n), ang = r() * 0.6 - 0.3, ca = Math.cos(ang), sa = Math.sin(ang);
      const cols = [green, red, yellow, ink, green, blue, yellow];
      paint(g, (u, v) => {
        const a = (u * ca + v * sa) / 0.75, b = (-u * sa + v * ca) / 0.48, d = Math.hypot(a, b);
        if (d > 1 || d < 0.32) return null;
        return d * 7 + Math.atan2(b, a) * 0.6 + t * 0.5 + (fbm(a * 3, b * 3, s) - 0.5) * 2;
      }, Array.from({ length: 24 }, (_, i) => [i === 0 ? -99 : i * 0.55 - 2, cols[i % cols.length]]), { jitter: 0.5, seed: s });
      glitchRows(g, r, n * 0.08, 0.35);
      scatter(g, r, n * 0.4, [green, red, yellow], 3);
      return g;
    },
  },
  {
    id: 'isles', name: 'Isles',
    make(r, n, t, s) {
      const m = new Grid(n);
      paint(m, (u, v) => fbm(u * 2.6 + 5, v * 2.6 + t * 0.08, s, 4) - Math.hypot(u, v) * 0.45, [[0.33, ink]]);
      const g = edgesOnly(m);
      for (let i = 0; i < g.c.length; i++) if (g.c[i] >= 0) g.c[i] = red;
      fringe(g, [{ dx: 1, dy: 1, c: ink }, { dx: -1, dy: 0, c: yellow }, { dx: 0, dy: -1, c: green }]);
      return g;
    },
  },
  {
    id: 'drip', name: 'Drip',
    make(r, n, t, s) {
      const g = new Grid(n), cols = [yellow, ink, blue, yellow, green, ink, red];
      paint(g, (u, v) => {
        const env = 1 - Math.abs(u) / 0.55;
        if (env < 0) return null;
        const w = v + Math.sin(u * 7 + t) * 0.18 + Math.sin(u * 3.1 + 2) * 0.08;
        if (Math.abs(w) > 0.4 * Math.sqrt(env) + 0.05) return null;
        return w;
      }, Array.from({ length: 16 }, (_, i) => [-0.5 + i * 0.06, cols[i % cols.length]]), { jitter: 0.04, seed: s });
      // drips: falling streams from the lower edge
      for (let x = 0; x < n; x++) {
        if (r() > 0.22) continue;
        let y = n - 1;
        while (y > 0 && g.get(x, y) < 0) y--;
        if (y <= 0) continue;
        const c = g.get(x, y), len = 2 + Math.floor(r() * n * 0.16);
        for (let k = 1; k <= len; k++) g.set(x, y + k, k === len ? yellow : c);
      }
      return g;
    },
  },
  {
    id: 'static', name: 'Static',
    make(r, n, t, s) {
      const g = new Grid(n), k = 7 + Math.floor(r() * 3), ph = r() * TAU;
      const R = (th) => 0.5 * (1 + 0.22 * Math.cos(k * th + ph)) * (0.8 + 0.4 * fbm(Math.cos(th) * 2, Math.sin(th) * 2 + t * 0.1, s));
      paint(g, polar(R), [[1, [yellow, orange, purple]], [1.12, [blue, green, orange, purple, yellow]], [1.3, [blue, green, ink, orange, red, yellow, purple, blue, green]]],
        { jitter: 0.3, seed: s + Math.floor(t * 4) });
      scatter(g, r, n * 1.2, [yellow, orange, purple], 4);
      return g;
    },
  },
  {
    id: 'cheese', name: 'Cheese',
    make(r, n, t, s) {
      const g = new Grid(n), b = wob(balls(r, 6, 0.4, 0.15, 0.24), t);
      paint(g, meta(b), [[1, red], [1.12, orange], [2, [orange, orange, yellow]]], { bayer: 0.3, seed: s });
      const holes = wob(balls(r, 5, 0.38, 0.06, 0.11), t * 0.7, 0.02);
      paint(g, meta(holes), [[0.6, yellow], [0.82, ink], [1, -1]], { inside: true, bayer: 0.15, seed: s });
      rim(g, r, [pink], 0.4);
      return g;
    },
  },
  {
    id: 'peanut', name: 'Peanut',
    make(r, n, t, s) {
      const g = new Grid(n), a = r() * TAU;
      const b = [{ x: Math.cos(a) * 0.28, y: Math.sin(a) * 0.28, r: 0.3, p: 0 }, { x: -Math.cos(a) * 0.3, y: -Math.sin(a) * 0.3, r: 0.24, p: 2 }];
      const f = meta(wob(b, t, 0.02));
      for (let i = 0; i < 9; i++) {
        const th = 1 + i * 0.09, c = i % 3 === 0 ? red : i % 3 === 1 ? blue : ink;
        paint(g, (u, v) => f(u + (i % 2 ? 0.02 : -0.02), v) - th, [[-0.035, c], [0.035, null]], { seed: s + i, jitter: 0.05 });
      }
      paint(g, (u, v) => { const q = f(u, v); return q > 1.9 && q < 2.4 ? 1 : null; }, [[0, -1]]);
      paint(g, (u, v, x, y) => (f(u, v) > 1.9 && hash2(x, y, s) < 0.06 ? 1 : null), [[0, [red, ink, blue]]]);
      return g;
    },
  },
  {
    id: 'splat', name: 'Splat',
    make(r, n, t, s) {
      const g = new Grid(n), b = wob(balls(r, 4, 0.2, 0.18, 0.24), t);
      const sat = [];
      for (let i = 0; i < 9; i++) { const a = r() * TAU, d = 0.55 + r() * 0.3; sat.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.04 + r() * 0.03, p: r() }); }
      const n2 = n / 2;
      for (const o of sat) line(g, Math.round(n2), Math.round(n2), g.px(o.x), g.px(o.y), ink);
      paint(g, meta([...b, ...sat]), [[1, ink], [1.4, [ink, ink, green]], [2.6, [green, yellow, ink]]], { bayer: 0.4, seed: s });
      const spots = balls(r, 6, 0.3, 0.03, 0.05);
      paint(g, meta(spots), [[0.8, lilac], [1.6, ink]], { inside: true });
      rim(g, r, [orange, yellow], 0.45);
      return g;
    },
  },
  {
    id: 'flower', name: 'Flower',
    make(r, n, t, s) {
      const g = new Grid(n), k = 5 + Math.floor(r() * 3), ph = r() * TAU + t * 0.12;
      const f = polar((th) => 0.42 + 0.2 * Math.cos(k * th + ph));
      paint(g, f, [[1, yellow], [1.1, purple], [1.2, blue], [2.2, [blue, green]], [2.8, green], [3.6, yellow]], { jitter: 0.2, seed: s });
      const dots = Array.from({ length: k }, (_, i) => { const a = (i * TAU - ph) / k; return { x: Math.cos(a) * 0.4, y: Math.sin(a) * 0.4, r: 0.05, p: 0 }; });
      paint(g, meta(dots), [[0.7, purple], [1.2, ink], [2.6, green]], { inside: true, bayer: 0.3 });
      rim(g, r, [yellow], 0.5);
      return g;
    },
  },
  {
    id: 'molecule', name: 'Molecule',
    make(r, n, t, s) {
      const g = new Grid(n), ang = -Math.PI / 4 + (r() - 0.5) * 0.4, bs = [];
      for (let i = 0; i < 30; i++) {
        const along = (r() - 0.5) * 1.35, off = (r() - 0.5) * 0.5;
        bs.push({ x: Math.cos(ang) * along - Math.sin(ang) * off, y: Math.sin(ang) * along + Math.cos(ang) * off, r: 0.03 + r() * 0.04, p: r() * TAU, c: r() < 0.55 ? yellow : blue });
      }
      const b = wob(bs, t, 0.02);
      paint(g, (u, v) => {
        let s2 = 0, best = 0, bi = 0;
        for (let i = 0; i < b.length; i++) { const o = b[i], q = (o.r * o.r) / ((u - o.x) ** 2 + (v - o.y) ** 2 + 1e-4); s2 += q; if (q > best) { best = q; bi = i; } }
        if (s2 < 1) return null;
        return bi + (s2 > 3.2 ? 0.5 : 0);
      }, b.flatMap((o, i) => [[i, o.c], [i + 0.5, ink]]), { seed: s });
      return g;
    },
  },
  {
    id: 'trefoil', name: 'Trefoil',
    make(r, n, t, s) {
      const g = new Grid(n), ph = r() * TAU + t * 0.1;
      const loops = [0, 1, 2].map((i) => { const a = ph + (i * TAU) / 3; return { x: Math.cos(a) * 0.38, y: Math.sin(a) * 0.38, r: 0.17 + (i === 0 ? 0.08 : 0) }; });
      paint(g, (u, v, x, y) => {
        let best = 9;
        for (const o of loops) best = Math.min(best, Math.abs(Math.hypot(u - o.x, v - o.y) - o.r));
        best = Math.min(best, Math.max(0, Math.hypot(u, v) - 0.2));
        if (best > 0.09) return null;
        const lattice = (x + y) % 4 === 0 || (x - y + 64) % 4 === 0;
        return best > 0.07 ? 3 : lattice ? 2 : 1;
      }, [[1, [yellow, lime]], [2, ink], [3, pink]], { seed: s });
      return g;
    },
  },
  {
    id: 'blocks', name: 'Blocks',
    make(r, n, t, s) {
      const g = new Grid(n), cell = Math.max(3, Math.round(n / 14));
      for (let cy = 0; cy < n; cy += cell) for (let cx = 0; cx < n; cx += cell) {
        const u = ((cx + cell / 2) / n) * 2 - 1, v = ((cy + cell / 2) / n) * 2 - 1;
        const d = Math.hypot(u * 1.2, v * 1.4) + (fbm(u * 2.5, v * 2.5 + t * 0.15, s) - 0.5) * 0.6;
        if (r() > 1.5 - d * 2) continue;
        const c = d < 0.25 ? blue : d < 0.45 ? (r() < 0.5 ? red : yellow) : [yellow, orange, red][Math.floor(r() * 3)];
        for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) g.set(cx + x, cy + y, c);
      }
      for (let i = 0; i < 4; i++) {
        const x = Math.floor(n * (0.4 + r() * 0.2)); let y = n - 1;
        while (y > 0 && g.get(x, y) < 0) y--;
        const len = Math.floor(n * (0.05 + r() * 0.12));
        for (let k = 1; k <= len; k++) g.set(x, y + k, k > len - 2 ? yellow : orange);
      }
      scatter(g, r, n * 0.25, [red, yellow, blue], cell * 1.5);
      return g;
    },
  },
  {
    id: 'twins', name: 'Twins',
    make(r, n, t, s) {
      const g = new Grid(n), a = r() * TAU;
      const b = wob([{ x: Math.cos(a) * 0.32, y: Math.sin(a) * 0.32, r: 0.25, p: 0 }, { x: -Math.cos(a) * 0.34, y: -Math.sin(a) * 0.34, r: 0.22, p: 1 },
        { x: Math.cos(a + 1.8) * 0.4, y: Math.sin(a + 1.8) * 0.4, r: 0.1, p: 2 }, { x: Math.cos(a - 1.5) * 0.45, y: Math.sin(a - 1.5) * 0.45, r: 0.08, p: 3 }], t);
      paint(g, meta(b), [[1, blue], [1.3, [blue, red]], [1.6, [red, ink, red]], [2.6, red]], { bayer: 0.5, seed: s });
      return g;
    },
  },
  {
    id: 'wreath', name: 'Wreath',
    make(r, n, t, s) {
      const g = new Grid(n), k = 5 + Math.floor(r() * 3), ph = r() * TAU + t * 0.15;
      const f = polar((th) => 0.62 * (1 + 0.13 * Math.cos(k * th + ph)) * (0.9 + 0.2 * fbm(Math.cos(th) * 2, Math.sin(th) * 2, s)));
      paint(g, f, [[1, [red, pink]], [1.08, lilac], [1.18, blue], [1.3, [blue, green]], [1.42, lime], [1.52, yellow], [1.62, -1]], { jitter: 0.12, seed: s });
      fringe(g, [{ dx: 1, dy: 0, c: purple }]);
      return g;
    },
  },
];
export const KIND_BY_ID = Object.fromEntries(KINDS.map((k) => [k.id, k]));

export function generate(kind, seed, n, t = 0) {
  return kind.make(rng(seed * 7919 + kind.id.length * 131 + kind.id.charCodeAt(0)), n, t, seed);
}

// ---------- output ----------
export function drawGrid(ctx, g, pal, scale = 1, ox = 0, oy = 0) {
  const n = g.n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = g.c[y * n + x];
    if (c < 0) continue;
    ctx.fillStyle = pal[c];
    ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
  }
}
// One rect per horizontal run of a colour: the pixels become vector art.
export function toSVG(g, pal) {
  const n = g.n, rects = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      const c = g.c[y * n + x];
      let e = x + 1;
      while (e < n && g.c[y * n + e] === c) e++;
      if (c >= 0) rects.push(`<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${pal[c]}"/>`);
      x = e;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges">\n${rects.join('\n')}\n</svg>\n`;
}
