/* Builds shapes.bin: where each of the android's plates sits in every object shown while scrolling.
   Run:  node figure/shapes.mjs   (needs `npm i three`). The order of NAMES is the order of the rows. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import * as T from "three";
const here = fileURLToPath(new URL(".", import.meta.url));
let seed = 21; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const V = (x, y, z = 0) => new T.Vector3(x, y, z);

/* ---------- the plates, read from android.bin ---------- */
const raw = fs.readFileSync(here + "android.bin"), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const [, nP, nV, nT, nIV, nIF, nM, nMV, nMT] = new Uint32Array(buf, 0, 9);
let o = 36; const take = (A, n) => { const a = new A(buf, o, n); o += a.byteLength; return a; };
const cen = take(Int16Array, nP * 3), ver = take(Int16Array, nV * 3); take(Int16Array, (nIV + nM + nMV) * 3); take(Uint16Array, (nIF + nMT) * 3); take(Int8Array, (nP + nM + nMV) * 3); take(Uint8Array, nMV);
const cnt = take(Uint8Array, nP * 3), tri = take(Uint8Array, nT * 3);
const plates = []; for (let p = 0, v0 = 0, t0 = 0; p < nP; p++) {
  const P = (i) => V(ver[(v0 + i) * 3], ver[(v0 + i) * 3 + 1], ver[(v0 + i) * 3 + 2]).divideScalar(4000); let area = 0;
  for (let t = 0; t < cnt[p * 3 + 1]; t++) { const [a, b, c] = [0, 1, 2].map((k) => P(tri[(t0 + t) * 3 + k])); area += b.sub(a).cross(c.sub(a)).length() / 2; }
  let far = 0; const C = V(cen[p * 3], cen[p * 3 + 1], cen[p * 3 + 2]).divideScalar(4000); for (let i = 0; i < cnt[p * 3 + 2]; i++) far = Math.max(far, P(i).distanceTo(C));
  plates.push({ i: p, r: Math.sqrt(area / Math.PI), far, y: cen[p * 3 + 1] / 4000 }); v0 += cnt[p * 3]; t0 += cnt[p * 3 + 1];
}

/* ---------- small modelling kit ----------
   heat: -1 dark, 0 metal, 1 ember glow, 2 cyan glow. w: weight, more and smaller plates on fine details */
const part = (geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], heat = 0, w = 1, clip = true } = {}) => {
  const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), V(...s))); return { g, heat, w, clip };
};
const box = (x, y, z, q) => part(new T.BoxGeometry(x, y, z), q), ball = (r, q) => part(new T.SphereGeometry(r, 32, 20), q);
const cyl = (a, b, h, q) => part(new T.CylinderGeometry(a, b, h, 48), q), ring = (R, t, q, arc = Math.PI * 2) => part(new T.TorusGeometry(R, t, 12, 64, arc), q);
const lathe = (pts, q) => part(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 48), q);
const slab = (shape, d, q) => { const g = new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 20 }); g.translate(0, 0, -d / 2); return part(g, q); };
const poly = (pts) => { const s = new T.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s.closePath(), s; };
const round = (w, h, r, tail) => { const s = new T.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); if (tail) { s.lineTo(-x + r + 0.08, -y); s.lineTo(-x + 0.12, -y - 0.42); s.lineTo(-x + r + 0.55, -y); } s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };
/* a thick stroke through points */
const stroke = (pts, t) => { const L = [], R = []; pts.forEach(([x, y], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d0 = new T.Vector2(x - a[0], y - a[1]), d1 = new T.Vector2(b[0] - x, b[1] - y); if (!i) d0.copy(d1); if (i === pts.length - 1) d1.copy(d0); d0.normalize(); d1.normalize(); const n = new T.Vector2(-d0.y - d1.y, d0.x + d1.x).normalize(), k = t / 2 / n.dot(new T.Vector2(-d0.y, d0.x)); L.push([x + n.x * k, y + n.y * k]); R.unshift([x - n.x * k, y - n.y * k]); }); return poly([...L, ...R]); };

/* ---------- the objects: parts, glow points [x,y,z,size], lines [a,b], view angle, plates used ---------- */
const O = {
  network() {
    const col = [[-0.98, [0.62, 0, -0.62]], [0, [0.9, 0.3, -0.3, -0.9]], [0.98, [0.34, -0.34]]].map(([x, ys]) => ys.map((y) => [x, y, 0])), hot = [[0, 1], [1, 1], [2, 0]];
    const parts = [], glow = [], lines = [];
    col.forEach((c, i) => c.forEach((n, j) => { const h = hot.some(([a, b]) => a === i && b === j); parts.push(ball(0.19, { p: n, heat: h ? 1 : 0 })); if (h) glow.push([...n, 0.95]); if (i < 2) col[i + 1].forEach((m) => lines.push([n, m])); }));
    return { parts, glow, lines, view: [0.05, -0.3, 0], n: 560 };
  },
  federated() {
    const q = 0.125, e = 0.36, plus = () => poly([[-q, -e], [q, -e], [q, -q], [e, -q], [e, q], [q, q], [q, e], [-q, e], [-q, q], [-e, q], [-e, -q], [-q, -q]]);
    const parts = [ball(0.38), ring(0.52, 0.035, { r: [1.25, 0.25, 0], heat: 1, w: 2 })], glow = [[0, 0, 0, 1.7]], lines = [];
    for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i * Math.PI * 2) / 5, c = [Math.cos(a) * 1.16, Math.sin(a) * 1.08, 0]; parts.push(slab(plus(), 0.2, { p: c, w: 1.25 })); lines.push([[c[0] * 0.7, c[1] * 0.7, 0], [c[0] * 0.36, c[1] * 0.36, 0]], [[c[0] * 0.36, c[1] * 0.36, 0], [c[0] * 0.7, c[1] * 0.7, 0]]); }
    return { parts, glow, lines, view: [0.08, -0.2, 0] };
  },
  camera() {
    const c = [], X = 1.3, Y = 0.98, k = 0.3; [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => c.push([[a * X, b * (Y - k), 0.3], [a * X, b * Y, 0.3]], [[a * X, b * Y, 0.3], [a * (X - k), b * Y, 0.3]]));
    return { parts: [box(1.95, 1.15, 0.5, { p: [0, -0.1, 0] }), box(0.66, 0.26, 0.42, { p: [0, 0.6, 0] }), cyl(0.5, 0.54, 0.4, { p: [0, -0.1, 0.42], r: [Math.PI / 2, 0, 0], w: 1.3, heat: -0.5 }), ball(0.33, { p: [0, -0.1, 0.5], heat: 1, w: 1.6 }), cyl(0.12, 0.12, 0.12, { p: [-0.7, 0.52, 0], w: 1.6 }), box(0.34, 0.18, 0.06, { p: [0.68, 0.26, 0.27], heat: 2, w: 2.4 })], glow: [[0, -0.1, 0.9, 1.9]], lines: c, view: [0.14, -0.42, 0] };
  },
  chat() { return { parts: [slab(round(2.2, 1.35, 0.36, true), 0.34), ...[-0.5, 0, 0.5].map((x) => ball(0.15, { p: [x, 0, 0.17], heat: 1, w: 2 }))], glow: [-0.5, 0, 0.5].map((x) => [x, 0, 0.35, 0.8]), view: [0.06, 0.36, 0] }; },
  code() { const a = (s) => [[s * 0.74, 0.62], [s * 1.36, 0], [s * 0.74, -0.62]]; return { parts: [slab(stroke(a(-1), 0.25), 0.28), slab(stroke([[-0.25, -0.86], [0.25, 0.86]], 0.19), 0.26, { heat: 1 }), slab(stroke(a(1), 0.25), 0.28)], glow: [[0, 0, 0.2, 1.7]], view: [0.08, -0.2, 0], n: 700 }; },
  reel() { return { parts: [slab(round(1.16, 2.1, 0.2), 0.16), slab(round(0.98, 1.56, 0.06), 0.04, { p: [0, 0.03, 0.09], heat: -0.8 }), slab(poly([[-0.2, 0.28], [0.3, 0], [-0.2, -0.28]]), 0.14, { p: [0, 0.08, 0.15], heat: 1, w: 2.2 }), box(0.8, 0.06, 0.05, { p: [0, -0.88, 0.1], heat: 2, w: 3 }), box(0.3, 0.05, 0.05, { p: [0, 0.92, 0.1], w: 3, heat: 2 })], glow: [[0.03, 0.08, 0.3, 1.7]], view: [0.04, -0.5, 0.06] }; },
  burger() {
    const top = (r) => 0.3 + 0.62 * Math.sqrt(Math.max(0, 1 - (r / 1.2) ** 2.4)), seeds = [];
    for (let i = 0; i < 17; i++) { const a = i * 2.4, r = 0.15 + 0.85 * Math.sqrt(i / 17); seeds.push(ball(0.062, { p: [Math.cos(a) * r, top(r) + 0.02, Math.sin(a) * r], s: [1, 0.7, 1.5], w: 3, heat: 1 })); }
    const dome = [[0, 0.24], [1.08, 0.24], [1.18, 0.3]]; for (let i = 12; i >= 0; i--) dome.push([1.2 * (i / 12.01), top(1.2 * (i / 12.01))]);
    const leaf = new T.TorusGeometry(1.16, 0.085, 8, 100); { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)); p.setZ(i, p.getZ(i) * 0.6 + 0.06 * Math.sin(a * 12)); } leaf.computeVertexNormals(); }
    return { parts: [lathe(dome), ...seeds, part(leaf, { p: [0, 0.12, 0], r: [Math.PI / 2, 0, 0], w: 1.8, heat: 2 }), box(1.86, 0.08, 1.86, { p: [0, -0.06, 0], r: [0, 0.62, 0], heat: 1, w: 1.6 }), lathe([[0, -0.42], [1.06, -0.42], [1.16, -0.34], [1.16, -0.2], [1.06, -0.13], [0, -0.13]], { heat: -1 }), lathe([[0, -0.94], [0.94, -0.94], [1.12, -0.82], [1.14, -0.52], [0, -0.52]])], glow: [[0, -0.1, 1, 1.7]], view: [0.2, 0, 0] };
  },
  whisper() { const h = [0.16, 0.3, 0.52, 0.34, 0.7, 1.0, 0.62, 0.92, 0.5, 0.66, 0.36, 0.22, 0.12]; return { parts: h.map((k, i) => part(new T.CapsuleGeometry(0.072, k * 1.7, 6, 16), { p: [(i - 6) * 0.19, 0, 0], heat: i >= 4 && i <= 7 ? 1 : 0 })), glow: [[-0.1, 0, 0.1, 2]], view: [0.05, -0.4, 0], n: 700 }; },
  mic() { return { parts: [part(new T.CapsuleGeometry(0.4, 0.52, 10, 32), { p: [0, 0.48, 0] }), ring(0.415, 0.04, { p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0], heat: 1, w: 2.4 }), ring(0.66, 0.065, { p: [0, 0.36, 0], r: [0, 0, Math.PI], w: 2 }, Math.PI), cyl(0.065, 0.065, 0.42, { p: [0, -0.5, 0], w: 2 }), cyl(0.44, 0.5, 0.12, { p: [0, -0.76, 0], w: 1.4 })], glow: [[0, 0.3, 0.4, 1.5]], view: [0.16, -0.35, 0.1] }; },
  shirt() {
    const s = new T.Shape(); s.moveTo(0.26, 0.9); s.lineTo(0.56, 0.84); s.lineTo(1.16, 0.34); s.lineTo(0.86, -0.02); s.lineTo(0.62, 0.2); s.lineTo(0.62, -0.96); s.lineTo(-0.62, -0.96); s.lineTo(-0.62, 0.2); s.lineTo(-0.86, -0.02); s.lineTo(-1.16, 0.34); s.lineTo(-0.56, 0.84); s.lineTo(-0.26, 0.9); s.quadraticCurveTo(0, 0.48, 0.26, 0.9);
    return { parts: [slab(s, 0.34), cyl(0.15, 0.15, 0.06, { p: [0.28, 0.3, 0.19], r: [Math.PI / 2, 0, 0], heat: 1, w: 2.4 })], glow: [[0.28, 0.3, 0.3, 0.95]], view: [0.06, -0.38, 0] };
  },
  calendar() { const cells = []; for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { const hot = x === 2 && y === 1; cells.push(box(0.27, 0.24, 0.1, { p: [(x - 1.5) * 0.41, 0.13 - y * 0.39, 0.13], heat: hot ? 1 : 0, w: hot ? 2.4 : 2 })); } return { parts: [box(1.86, 1.72, 0.16, { p: [0, -0.1, 0], heat: -0.8 }), box(1.86, 0.34, 0.24, { p: [0, 0.6, 0.04], heat: 1 }), ...[-0.5, 0.5].map((x) => ring(0.13, 0.04, { p: [x, 0.84, 0.02], r: [0, Math.PI / 2, 0], w: 2.6 })), ...cells], glow: [[0.2, -0.26, 0.3, 0.9]], view: [0.08, -0.4, 0] }; },
  gear() {
    const s = new T.Shape(), N = 9, a = (i, f) => ((i + f) / N) * Math.PI * 2, P = (r, t) => [r * Math.cos(t), r * Math.sin(t)]; for (let i = 0; i < N; i++) [[0.84, 0], [0.84, 0.22], [1.1, 0.32], [1.1, 0.68], [0.84, 0.78]].forEach(([r, f], k) => { const q = P(r, a(i, f)); i || k ? s.lineTo(...q) : s.moveTo(...q); }); s.closePath(); s.holes.push(new T.Path().absarc(0, 0, 0.42, 0, Math.PI * 2, true));
    return { parts: [slab(s, 0.36), ring(0.52, 0.045, { p: [0, 0, 0.18], heat: 1, w: 2.4 })], glow: [[0, 0, 0.1, 1.9]], view: [0.16, -0.46, 0] };
  },
  cap() { return { parts: [box(1.62, 0.09, 1.62, { p: [0, 0.34, 0], r: [0, Math.PI / 4, 0] }), cyl(0.6, 0.64, 0.5, { p: [0, 0.06, 0] }), ball(0.07, { p: [0, 0.42, 0], heat: 1, w: 3 }), box(0.86, 0.035, 0.05, { p: [0.43, 0.41, 0], heat: 1, w: 3 }), box(0.045, 0.62, 0.045, { p: [0.98, 0.1, 0.02], heat: 1, w: 3 }), cyl(0.05, 0.1, 0.26, { p: [0.98, -0.3, 0.02], heat: 1, w: 2.6 })], glow: [[0.98, -0.3, 0.1, 0.9]], view: [0.46, -0.3, 0] }; },
  plane() {
    const t = (...v) => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v.flat(), 3)); g.computeVertexNormals(); return g; }, N = [1.25, 0, 0], L = [-0.95, 0.3, 0.95], R = [-0.95, 0.3, -0.95], a = [-0.72, 0.1, 0.1], b = [-0.72, 0.1, -0.1], K = [-0.8, -0.5, 0];
    const lines = []; for (let i = 0; i < 5; i++) { const f = (u) => [-0.95 - u * 0.95, -0.12 - u * 0.32 + 0.22 * Math.sin(u * 3), 0]; lines.push([f(i / 5 + 0.1), f(i / 5)]); }
    return { parts: [part(t(N, L, a), { clip: false }), part(t(N, b, R), { clip: false }), part(t(N, a, K), { clip: false, heat: 0.8 }), part(t(N, K, b), { clip: false })], glow: [[-0.7, -0.1, 0, 1.1]], lines, view: [0.62, -0.5, 0.34], n: 560, fit: 1 };
  },
};
export const NAMES = Object.keys(O);

/* ---------- cover each object with plates ---------- */
const ray = new T.Raycaster(), rows = [], glows = [], lines = [];
NAMES.forEach((name, row) => {
  const d = O[name](), view = new T.Matrix4().makeRotationFromEuler(new T.Euler(...d.view)), n = Math.min(nP, d.n || nP);
  const meshes = d.parts.map((p) => new T.Mesh(p.g, new T.MeshBasicMaterial({ side: T.DoubleSide })));
  /* a dense pool of surface points, only those that can be seen: objects sway, they never turn round */
  const inv = view.clone().invert(), eyes = [[-0.6, 0], [-0.2, 0.25], [0.2, 0.25], [0.6, 0], [0, -0.15]].map(([y, x]) => V(Math.sin(y) * Math.cos(x), Math.sin(x), Math.cos(y) * Math.cos(x)).transformDirection(inv));
  const seen = (q, n) => eyes.some((e) => { if (n.dot(e) < 0.06) return false; ray.set(q, e); return !ray.intersectObjects(meshes).length; });
  const pool = []; let area = 0; const A = V(0, 0), B = V(0, 0), C = V(0, 0);
  const tris = d.parts.flatMap((p, pi) => { const q = p.g.attributes.position, out = []; for (let i = 0; i < q.count; i += 3) { A.fromBufferAttribute(q, i); B.fromBufferAttribute(q, i + 1); C.fromBufferAttribute(q, i + 2); const nn = B.clone().sub(A).cross(C.clone().sub(A)), a = nn.length() / 2; if (a > 1e-8) out.push({ a: A.clone(), b: B.clone(), c: C.clone(), n: nn.normalize(), area: a * p.w, real: a, pi }); } return out; });
  const sum = tris.reduce((s, t) => s + t.area, 0);
  for (const t of tris) { const m = (t.area / sum) * 9000; let k = Math.floor(m) + (rnd() < m % 1 ? 1 : 0), kept = 0, tot = k; while (k--) { let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const p = t.a.clone().addScaledVector(t.b.clone().sub(t.a), u).addScaledVector(t.c.clone().sub(t.a), v), q = p.clone().addScaledVector(t.n, 2e-3);
      let nn = t.n; if (!d.parts[t.pi].clip && nn.dot(eyes[2]) < 0) { nn = nn.clone().negate(); q.copy(p).addScaledVector(nn, 2e-3); } if (!seen(q, nn)) continue; kept++; pool.push({ p, n: nn, w: d.parts[t.pi].w, heat: d.parts[t.pi].heat }); } if (tot) area += (t.area * kept) / tot; }
  /* farthest-point pick: even spacing, tighter on small details */
  const dist = new Float32Array(pool.length).fill(1e9), pick = []; let cur = Math.floor(rnd() * pool.length);
  for (let i = 0; i < n; i++) { const c = pool[cur]; pick.push(c); let best = -1, bi = 0; for (let j = 0; j < pool.length; j++) { const e = pool[j].p.distanceToSquared(c.p) * pool[j].w; if (e < dist[j]) dist[j] = e; if (dist[j] > best) { best = dist[j]; bi = j; } } cur = bi; }
  const rad = Math.sqrt(area / (n * Math.PI)) * 1.0;
  /* keep a loose top-to-bottom order between objects, so plates travel in streams */
  const byY = [...plates].sort((a, b) => a.y + rnd() * 1.6 - (b.y + rnd() * 1.6)).slice(0, n); pick.sort((a, b) => a.p.y - b.p.y);
  const all = [...pick.map((c) => c.p.clone().applyMatrix4(view)), ...(d.lines || []).flat().map((q) => V(...q).applyMatrix4(view))], bb = new T.Box3().setFromPoints(d.fit ? all.slice(0, n) : all), ctr = bb.getCenter(V(0, 0)), sz = bb.getSize(V(0, 0)), k = Math.min(2.3 / sz.x, 2.3 / sz.y);
  const put = (v) => v.applyMatrix4(view).sub(ctr).multiplyScalar(k), out = Array.from({ length: nP }, () => ({ p: V((rnd() - 0.5) * 2, (rnd() - 0.5) * 2, (rnd() - 0.5) * 2), n: V(0, 0, 1), s: 0, heat: 0 }));
  byY.forEach((pl, i) => { const c = pick[i]; out[pl.i] = { p: put(c.p.clone()), n: c.n.clone().transformDirection(view), s: Math.min(1.98, ((rad * k) / Math.sqrt(c.w)) * Math.min(1 / pl.r, 1.38 / pl.far)), heat: c.heat }; });
  rows.push(out); (d.glow || []).forEach((g) => { const v = put(V(g[0], g[1], g[2])); glows.push([v.x, v.y, v.z, g[3] * k, row]); }); (d.lines || []).forEach(([a, b]) => { a = put(V(...a)); b = put(V(...b)); lines.push([a.x, a.y, a.z, b.x, b.y, b.z, row]); });
  console.log(name.padEnd(10), "plates", n, "pool", pool.length, "scale", k.toFixed(2), "radius", (rad * k).toFixed(3));
});
/* file: header, plate rows, glow points, lines */
const q = (v) => Math.round(v * 8000), R = rows.length, head = Buffer.alloc(20), a16 = Buffer.alloc(R * nP * 6), a8 = Buffer.alloc(R * nP * 5), g16 = Buffer.alloc(glows.length * 10), l16 = Buffer.alloc(lines.length * 14);
[0x31504853, R, nP, glows.length, lines.length].forEach((v, i) => head.writeUInt32LE(v, i * 4));
rows.flat().forEach((c, i) => { ["x", "y", "z"].forEach((k, j) => { a16.writeInt16LE(q(c.p[k]), i * 6 + j * 2); a8.writeInt8(Math.round(c.n[k] * 127), i * 5 + j); }); a8.writeUInt8(Math.round(c.s * 128), i * 5 + 3); a8.writeUInt8(Math.round(((c.heat + 1) / 3) * 255), i * 5 + 4); });
glows.forEach((g, i) => g.forEach((v, j) => g16.writeInt16LE(j === 4 ? v : q(v), i * 10 + j * 2))); lines.forEach((l, i) => l.forEach((v, j) => l16.writeInt16LE(j === 6 ? v : q(v), i * 14 + j * 2)));
fs.writeFileSync(here + "shapes.bin", Buffer.concat([head, a16, g16, l16, a8])); console.log(NAMES.join(","), fs.statSync(here + "shapes.bin").size, "bytes");
