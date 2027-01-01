/* Eyad Mahmoudi · portfolio: the android in the hero.
   Source of android.js. Body: MakeHuman base mesh (CC0), cut into plates offline (android.bin).
   Plates lift where the pointer is, a patch "goes missing" now and then, and as you scroll the
   figure breaks up and its plates rebuild into one object per section (shapes.bin, see shapes.mjs). Everything moves on the GPU in a handful of draw calls. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Points, LineSegments, Sprite, BufferGeometry, BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, SpriteMaterial, CanvasTexture, Color, Vector2, Vector3, Matrix4,
  SphereGeometry, TorusGeometry, CylinderGeometry, CircleGeometry, RingGeometry, TubeGeometry, BoxGeometry, CatmullRomCurve3,
  DirectionalLight, PointLight, PMREMGenerator, ACESFilmicToneMapping, CustomBlending, SrcAlphaFactor, OneFactor, ZeroFactor,
  AddEquation, BackSide, DoubleSide, FrontSide, DataTexture, FloatType, RGBAFormat, Quaternion, Euler,
} from "three";

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/* frame-rate independent follow: interruptible at any moment */
const follow = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));
const rngFrom = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const WARM = new Color("#ff7a45"), EMBER = new Color("#ff4d14"), HOT = new Color("#ffd9b8"), CYAN = new Color("#38d6ff");
const GLOW = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, transparent: true, depthWrite: false };

/* ---------- shared vertex code: pose, plates coming and going ---------- */
const RIG = /* glsl */ `
uniform float uT, uBuild, uBreak, uPtrA, uWaveT, uBreath, uFailA;
uniform vec3 uRay, uWaveRay, uFailC;
uniform vec2 uHead;
uniform mat4 uShapeM; uniform float uMix; uniform vec2 uRows;
vec3 rotAx(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
float headW(float y) { return smoothstep(-.3, .95, y); }
vec3 pose(vec3 p, float w) {
  vec3 piv = vec3(0., .3, -.1);
  p -= piv;
  p = rotAx(p, vec3(1., 0., 0.), uHead.y * w);
  p = rotAx(p, vec3(0., 1., 0.), uHead.x * w);
  p += piv;
  p.y += uBreath * .022 * (1. - w * .4);
  p.z += uBreath * .03 * (1. - w) * smoothstep(-3.4, -1.2, p.y);
  return p;
}
vec3 poseN(vec3 n, float w) { n = rotAx(n, vec3(1., 0., 0.), uHead.y * w); return rotAx(n, vec3(0., 1., 0.), uHead.x * w); }
float rayDist(vec3 viewPos, vec3 ray) { return length(cross(viewPos, ray)); }
`;

const PLATE_HEAD = /* glsl */ `
attribute vec3 aC, aN; attribute vec4 aR; attribute float aTop, aI;
varying float vHeat, vTop, vRnd, vFade, vLit, vStory;
uniform sampler2D uShapes;
` + RIG;

const PLATE_BODY = /* glsl */ `
float w = headW(aC.y);
vec3 ctr = pose(aC, w);
vec3 nrm = poseN(aN, w);
vec3 loc = poseN(position - aC, w);

/* pointer, click wave and the random patch: how far this plate is pushed out */
vec3 vc = (modelViewMatrix * vec4(ctr, 1.)).xyz;
float near = smoothstep(1.15, .1, rayDist(vc, uRay)) * uPtrA;
float ring = rayDist(vc, uWaveRay) - uWaveT * 5.2;
float wave = exp(-ring * ring * 7.) * exp(-uWaveT * 2.2) * step(.0001, uWaveT);
float gone = smoothstep(.72, .2, distance(aC, uFailC)) * uFailA;
float lift = near * (.16 + .3 * aR.x) + wave * .5 + gone * (.3 + .45 * aR.y);
float idle = sin(uT * (.5 + aR.z * .7) + aR.w * 6.283) * .5 + .5;
lift += .012 * idle;

/* entrance: plates arrive from the network, chest first, face last */
float ord = clamp((aC.y + 3.4) / 6.1, 0., 1.) * .62 + aR.w * .2;
float tb = clamp((uBuild * 1.25 - ord) / .42, 0., 1.);
float away = pow(1. - tb, 3.);
/* scroll: the same plates leave, from the back of the head and the arms first */
float oo = aR.y * .45 + smoothstep(1.2, -1., aC.z) * .2;
float tx = clamp((uBreak * 1.5 - oo) / .85, 0., 1.);
float go = tx * tx * (3. - 2. * tx);
/* the bust has no hard cut: low plates drift apart */
float low = smoothstep(-1.55, -3.3, aC.y + (aR.x - .5) * .9) ;

vec3 rd = normalize(aR.xyz * 2. - 1. + 1e-3);
vec3 fly = normalize(nrm + rd * .9);
vec3 back = vec3(.557, 0., -.83); // screen right, where the network is
vec3 off = nrm * lift + (fly * (1.2 + 2.6 * aR.x) + back * 1.5 * aR.z) * away + (fly * (.7 + 2. * aR.z) + back * (1. + 2.2 * aR.x) + vec3(0., 1.1 * go, 0.)) * go;
off += (nrm * .5 + rd * .4 + vec3(0., -.35, 0.)) * low * low * (.5 + 1.1 * aR.z);
float spin = lift * 1.1 + away * 5. + go * 4. + low * 1.3 * (aR.w - .3) + low * .25 * sin(uT * .5 + aR.x * 9.);
loc = rotAx(loc, rd, spin);
#ifdef SHARD
float size = (1. - away * .55) * mix(1., .4, smoothstep(.2, .8, go))
#else
float size = (1. - away * .55) * (1. - smoothstep(.4, .95, go))
#endif
  * (1. - low * (.35 + .5 * aR.y)) * step(aR.y * .55, 1.001 - low * .62);
size *= smoothstep(0., .04, tb);
vec3 transformed = ctr + loc * size + off;
vLit = 0.; vStory = 0.;
vHeat = clamp(near * .55 + wave * 1.3 + gone * .9 + (1. - abs(tb * 2. - 1.)) * .5 * step(uBuild, .999) + go * .1, 0., 1.6);
vTop = aTop; vRnd = aR.w; vFade = low;

#ifdef SHARD
/* the same plates rebuild into one object per section: rows uRows.x -> uRows.y of the table, uMix between them */
float g = smoothstep(.3, 1., tx);
if (g > 0.) {
  float tk = clamp(uMix * 1.6 - aR.w * .6, 0., 1.); tk = tk * tk * tk * (tk * (tk * 6. - 15.) + 10.);
  ivec2 A = ivec2(int(aI), int(uRows.x) * 2), B = ivec2(int(aI), int(uRows.y) * 2);
  vec4 p4 = mix(texelFetch(uShapes, A, 0), texelFetch(uShapes, B, 0), tk), n4 = mix(texelFetch(uShapes, A + ivec2(0, 1), 0), texelFetch(uShapes, B + ivec2(0, 1), 0), tk);
  vec3 sc = p4.xyz, sn = normalize(n4.xyz + 1e-4), an = normalize(aN);
  float air = sin(3.14159 * tk);
  sc += (rd * (.25 + .5 * aR.x) + vec3(-sc.y, sc.x, 0.) * .5 + sn * .2) * air;
  float far = length(sc); if (far > 1.2) sc *= mix(1., (1.2 + .65 * (1. - exp((1.2 - far) / .65))) / far, air); // stay inside the small canvas
  vec3 sv = (modelViewMatrix * uShapeM * vec4(sc, 1.)).xyz;
  float sNear = smoothstep(.62, .05, rayDist(sv, uRay)) * uPtrA, sRing = rayDist(sv, uWaveRay) - uWaveT * 3.4, sWave = exp(-sRing * sRing * 14.) * exp(-uWaveT * 2.4) * step(.0001, uWaveT);
  sc += sn * (sNear * (.1 + .3 * aR.x) + sWave * .45 + .01 * idle);
  vec3 pl = position - aC, ax = cross(an, sn); float cs = dot(an, sn);
  pl = pl * cs + cross(ax, pl) + ax * dot(ax, pl) / (1.001 + cs);
  pl = rotAx(pl, rd, air * (2. + 3. * aR.y) + sNear * .7 + sWave);
  vec3 shaped = (uShapeM * vec4(sc + pl * p4.w * tb, 1.)).xyz;
  /* between the two, a plate keeps its size and arcs over */
  transformed = mix(transformed, shaped, g) + vec3(0., sin(3.14159 * g) * .5 * aR.x, 0.);
  vHeat = mix(vHeat, sNear * .5 + sWave + air * .12, g); vLit = n4.w * g * (1. - .8 * air); vFade *= 1. - g; vStory = g;
}
#endif
`;

const INNER_BODY = /* glsl */ `
float w = headW(position.y);
vec3 transformed = pose(position, w);
vP = position;
vec3 vc = (modelViewMatrix * vec4(transformed, 1.)).xyz;
float ring = rayDist(vc, uWaveRay) - uWaveT * 5.2;
vHeat = smoothstep(1.3, .1, rayDist(vc, uRay)) * uPtrA + exp(-ring * ring * 4.) * exp(-uWaveT * 2.) * step(.0001, uWaveT) + smoothstep(.9, .15, distance(position, uFailC)) * uFailA;
`;

const NOISE = /* glsl */ `
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

/* ---------- data ---------- */
function decode(buf) {
  const [magic, nP, nV, nT, nIV, nIF, nM, nMV, nMT] = new Uint32Array(buf, 0, 9);
  if (magic !== 0x32444e41) throw new Error("android.bin: wrong file");
  let o = 36; const S = 1 / 4000;
  const take = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; return a; };
  const centers = take(Int16Array, nP * 3), verts = take(Int16Array, nV * 3), inner = take(Int16Array, nIV * 3);
  const maskC = take(Int16Array, nM * 3), maskV = take(Int16Array, nMV * 3);
  const innerIdx = take(Uint16Array, nIF * 3), maskIdx = take(Uint16Array, nMT * 3);
  const normals = take(Int8Array, nP * 3), maskCN = take(Int8Array, nM * 3), maskN = take(Int8Array, nMV * 3);
  const maskP = take(Uint8Array, nMV), counts = take(Uint8Array, nP * 3), tris = take(Uint8Array, nT * 3);
  return { nP, S, centers, verts, normals, counts, tris, inner, innerIdx, maskC, maskCN, maskV, maskN, maskP, maskIdx };
}

const attrs = (g, o) => { for (const [name, [a, n]] of Object.entries(o)) g.setAttribute(name, new BufferAttribute(new Float32Array(a), n)); return g; };

/* the face: curved plates that keep the real surface normals, closed by a thin rim along the seams */
function buildMask(d, rand) {
  const nv = d.maskP.length, rnds = Array.from({ length: d.maskC.length / 3 }, () => [rand(), rand(), rand(), rand()]);
  const pos = [], nor = [], ctr = [], cn = [], rnd = [], top = [], idx = Array.from(d.maskIdx);
  const add = (i, down, t, side) => {
    const p = d.maskP[i], n = [0, 1, 2].map((k) => d.maskN[i * 3 + k] / 127);
    for (let k = 0; k < 3; k++) pos.push(d.maskV[i * 3 + k] * d.S - n[k] * down);
    nor.push(...(side || n)); for (let k = 0; k < 3; k++) { ctr.push(d.maskC[p * 3 + k] * d.S); cn.push(d.maskCN[p * 3 + k] / 127); }
    rnd.push(...rnds[p]); top.push(t); return pos.length / 3 - 1;
  };
  for (let i = 0; i < nv; i++) add(i, 0, 1);
  const open = new Map(), key = (a, b) => a * 65536 + b;
  for (let i = 0; i < idx.length; i += 3) for (let e = 0; e < 3; e++) open.set(key(idx[i + e], idx[i + ((e + 1) % 3)]), 1);
  for (const k of [...open.keys()]) {
    const a = Math.floor(k / 65536), b = k % 65536; if (open.has(key(b, a))) continue;
    const A = [0, 1, 2].map((q) => d.maskV[a * 3 + q]), B = [0, 1, 2].map((q) => d.maskV[b * 3 + q]), n = [0, 1, 2].map((q) => d.maskN[a * 3 + q]);
    const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], s = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]], L = Math.hypot(...s) || 1, side = s.map((v) => v / L);
    const q = [add(a, 0, 0.5, side), add(b, 0, 0.5, side), add(a, 0.055, 0, side), add(b, 0.055, 0, side)];
    idx.push(q[0], q[2], q[3], q[0], q[3], q[1]);
  }
  const g = attrs(new BufferGeometry(), { position: [pos, 3], normal: [nor, 3], aC: [ctr, 3], aN: [cn, 3], aR: [rnd, 4], aTop: [top, 1] });
  g.setIndex(idx); return g;
}

/* outline + triangles of each plate -> a thin slab with a bevelled edge */
function buildPlates(d, rand) {
  const pos = [], ctr = [], nor = [], rnd = [], top = [], who = [], idx = [];
  let v0 = 0, t0 = 0;
  for (let p = 0; p < d.nP; p++) {
    const [nv, nt, edge] = d.counts.subarray(p * 3, p * 3 + 3);
    const c = [0, 1, 2].map((k) => d.centers[p * 3 + k] * d.S), n = [0, 1, 2].map((k) => d.normals[p * 3 + k] / 127);
    const r = [rand(), rand(), rand(), rand()];
    const P = []; let size = 0;
    for (let i = 0; i < nv; i++) { const q = [0, 1, 2].map((k) => d.verts[(v0 + i) * 3 + k] * d.S); P.push(q); size = Math.max(size, Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2])); }
    const thick = Math.min(0.05, size * 0.3), bev = Math.min(0.02, size * 0.12), base = pos.length / 3;
    const raise = r[1] < 0.12 ? 0.035 : r[1] > 0.85 ? -0.012 : 0;
    const push = (q, h, inset, t) => {
      const L = Math.hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2]) || 1, k = inset / L;
      for (let a = 0; a < 3; a++) pos.push(q[a] + (c[a] - q[a]) * k + n[a] * (h + raise));
      ctr.push(...c); nor.push(...n); rnd.push(...r); top.push(t); who.push(p);
    };
    P.forEach((q, i) => push(q, thick * 0.5, i < edge ? bev : 0, 1));          // face
    for (let i = 0; i < edge; i++) push(P[i], thick * 0.5 - bev * 0.8, 0, 0.75); // bevel
    for (let i = 0; i < edge; i++) push(P[i], -thick, bev * 0.8, 0);             // underside rim
    for (let i = 0; i < nt; i++) idx.push(base + d.tris[(t0 + i) * 3], base + d.tris[(t0 + i) * 3 + 1], base + d.tris[(t0 + i) * 3 + 2]);
    for (let i = 0; i < edge; i++) {
      const j = (i + 1) % edge, A = base + nv, B = A + edge;
      idx.push(base + i, A + i, A + j, base + i, A + j, base + j, A + i, B + i, B + j, A + i, B + j, A + j);
    }
    for (let i = 0; i < nt; i++) { const B = base + nv + edge, q = (t0 + i) * 3; idx.push(B + d.tris[q], B + d.tris[q + 2], B + d.tris[q + 1]); } // back, seen when it spins
    v0 += nv; t0 += nt;
  }
  const g = attrs(new BufferGeometry(), { position: [pos, 3], aC: [ctr, 3], aN: [nor, 3], aR: [rnd, 4], aTop: [top, 1], aI: [who, 1] });
  g.setIndex(idx); return g;
}

/* ---------- look ---------- */
function studio(renderer) {
  const s = new Scene(), box = new BoxGeometry();
  const panel = (color, power, x, y, z, w, h, d) => { const m = new Mesh(box, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
  s.add(new Mesh(new SphereGeometry(30, 16, 8), new MeshBasicMaterial({ color: new Color("#071018"), side: BackSide })));
  panel("#dff4ff", 9, -7, 7, 7, 5, 4, 0.4);    // soft key, front left
  panel("#38d6ff", 14, 9, 3, -6, 0.6, 9, 4);   // cyan rim, back right
  panel("#8b5cf6", 5, -9, 0, -7, 0.6, 7, 3);   // violet rim, back left
  panel("#ff8a55", 2.2, 3, -7, 6, 7, 0.4, 4);  // warm floor
  panel("#9fdcf5", 3, 0, 12, 0, 8, 0.3, 5);    // top strip
  const pm = new PMREMGenerator(renderer), tex = pm.fromScene(s, 0.03).texture;
  pm.dispose(); s.traverse((o) => o.material?.dispose()); box.dispose();
  return tex;
}
function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.08, "rgba(255,255,255,.75)"); g.addColorStop(0.25, "rgba(255,255,255,.22)"); g.addColorStop(0.55, "rgba(255,255,255,.05)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/* ---------- network: some nodes sit on the body, the rest fan out behind the head ---------- */
function buildNetwork(d, rand, uniforms) {
  const nodes = [];
  const add = (p, body, kind, out) => nodes.push({ p, body, kind, s: rand(), out });
  /* on the body: spread over the plates */
  const picked = [];
  for (let tries = 0; tries < 4000 && picked.length < 46; tries++) {
    const i = Math.floor(rand() * d.nP), c = [0, 1, 2].map((k) => d.centers[i * 3 + k] * d.S), n = [0, 1, 2].map((k) => d.normals[i * 3 + k] / 127);
    if (c[1] < -2.3 || (c[2] > 0.85 && c[1] > 0.3)) continue;
    const gap = c[1] > 0.4 ? 0.42 : 0.62;
    if (picked.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < gap)) continue;
    picked.push(c); add(c.map((v, k) => v + n[k] * 0.07), 1, rand() < 0.72 ? 1 : 0, 0);
  }
  const bodyCount = nodes.length;
  /* in space: behind the head (model -z) and around the shoulders */
  for (let i = 0; i < 74; i++) {
    const a = -0.5 + rand() * 2.1, r = 1.7 + Math.pow(rand(), 0.8) * 5.4, side = (rand() - 0.5) * 2.6;
    add([side + Math.sin(a * 2) * 0.3, 0.7 + Math.sin(a) * r * 0.62, -0.2 - Math.cos(a * 0.8) * r], 0, rand() < 0.34 ? 1 : rand() < 0.16 ? 2 : 0, smooth(1.5, 7, r));
  }
  const D = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
  const seen = new Set(), edges = [];
  nodes.forEach((a, i) => {
    const near = nodes.map((b, j) => [D(a, b), j]).filter(([, j]) => j !== i).sort((x, y) => x[0] - y[0]);
    const max = a.body ? 1 : 2 + (rand() < 0.4); let k = 0;
    for (const [dist, j] of near) {
      if (k >= max || dist > (a.body ? 1.3 : 2.7)) break;
      if (a.body && nodes[j].body && rand() < 0.45) continue;
      const key = Math.min(i, j) + "_" + Math.max(i, j); if (seen.has(key)) continue;
      seen.add(key); edges.push([i, j]); k++;
    }
  });
  /* a few long links from the back of the skull into space */
  const back = nodes.slice(0, bodyCount).map((n, i) => [n, i]).filter(([n]) => n.p[1] > 0.6 && n.p[2] < 0.3);
  const space = nodes.map((n, i) => [n, i]).filter(([n]) => !n.body);
  back.forEach(([n, i]) => { const t = space.map(([m, j]) => [D(n, m), j]).sort((x, y) => x[0] - y[0]); for (let k = 0; k < 2; k++) edges.push([t[k * 2][1], i]); });

  const lp = [], lb = [], lt = [], ls = [], lo = [];
  edges.forEach(([i, j]) => {
    /* pulses run towards the body */
    let a = nodes[i], b = nodes[j]; if (a.body && !b.body) [a, b] = [b, a]; if (!a.body && !b.body && a.out < b.out) [a, b] = [b, a];
    const s = rand();
    [[a, 0], [b, 1]].forEach(([n, t]) => { lp.push(...n.p); lb.push(n.body); lt.push(t); ls.push(s); lo.push(n.out); });
  });
  const f = (a, n) => new BufferAttribute(new Float32Array(a), n);
  const lines = new BufferGeometry();
  lines.setAttribute("position", f(lp, 3)); lines.setAttribute("aBody", f(lb, 1)); lines.setAttribute("aT", f(lt, 1)); lines.setAttribute("aS", f(ls, 1)); lines.setAttribute("aO", f(lo, 1));
  const pts = new BufferGeometry();
  pts.setAttribute("position", f(nodes.flatMap((n) => n.p), 3)); pts.setAttribute("aBody", f(nodes.map((n) => n.body), 1)); pts.setAttribute("aKind", f(nodes.map((n) => n.kind), 1)); pts.setAttribute("aS", f(nodes.map((n) => n.s), 1)); pts.setAttribute("aO", f(nodes.map((n) => n.out), 1));

  const place = /* glsl */ `
    vec3 place(vec3 p, float body, float s) {
      float w = headW(p.y);
      vec3 q = body > .5 ? pose(p, w) : pose(p, .35 * smoothstep(.5, 2., p.y)) + vec3(sin(uT * .31 + s * 40.), cos(uT * .27 + s * 70.), sin(uT * .23 + s * 90.)) * .09;
      vec3 away = normalize(p - vec3(0., .3, 0.) + 1e-3);
      return q + away * uBreak * uBreak * (1.5 + 3.5 * s);
    }`;
  const lineMat = new ShaderMaterial({
    uniforms: { ...uniforms, uCyan: { value: CYAN }, uWarm: { value: WARM } }, ...GLOW,
    vertexShader: RIG + place + /* glsl */ `attribute float aBody, aT, aS, aO; uniform float uNet; varying float vT, vS, vA;
      void main() { vT = aT; vS = aS; vA = smoothstep(aO * .7, aO * .7 + .3, uNet) * (1. - .55 * aO); gl_Position = projectionMatrix * modelViewMatrix * vec4(place(position, aBody, aS), 1.); }`,
    fragmentShader: /* glsl */ `uniform vec3 uCyan, uWarm; uniform float uT, uFadeAll; varying float vT, vS, vA;
      void main() {
        float head = fract(uT * (.1 + vS * .13) + vS * 17.) * 1.7 - .35;
        float d = head - vT, pulse = smoothstep(.3, 0., d) * step(0., d);
        vec3 col = mix(uCyan * .75, uWarm * 1.5, clamp(pulse * 1.4, 0., 1.));
        gl_FragColor = vec4(col, (.34 + pulse * .8) * vA * uFadeAll);
        #include <colorspace_fragment>
      }`,
  });
  const ptMat = new ShaderMaterial({
    uniforms: { ...uniforms, uCyan: { value: CYAN }, uWarm: { value: WARM }, uHot: { value: HOT } }, ...GLOW,
    vertexShader: RIG + place + /* glsl */ `attribute float aBody, aKind, aS, aO; uniform float uNet, uPx; varying float vK, vA, vTw;
      void main() {
        vec4 mv = modelViewMatrix * vec4(place(position, aBody, aS), 1.);
        vTw = .55 + .45 * sin(uT * (.8 + aS * 1.6) + aS * 50.); vK = aKind;
        vA = smoothstep(aO * .7, aO * .7 + .25, uNet) * (1. - .4 * aO);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * (aKind > 1.5 ? .17 : aKind > .5 ? .36 + .2 * aS : .17 + .12 * aS) * (.85 + .3 * vTw) / -mv.z;
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uCyan, uWarm, uHot; uniform float uFadeAll; varying float vK, vA, vTw;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard;
        vec3 col; float a;
        if (vK > 1.5) { a = smoothstep(.22, .0, abs(r - .7)) * .8; col = uCyan; }
        else { float core = smoothstep(.26, .1, r), halo = pow(1. - r, 2.6); col = mix(vK > .5 ? uWarm : uCyan, vK > .5 ? uHot : vec3(1.), core); a = core + halo * (.45 + .35 * vTw); }
        gl_FragColor = vec4(col, a * vA * uFadeAll);
        #include <colorspace_fragment>
      }`,
  });
  const L = new LineSegments(lines, lineMat), P = new Points(pts, ptMat);
  L.frustumCulled = P.frustumCulled = false; L.renderOrder = 2; P.renderOrder = 3;
  return [L, P];
}

/* ---------- story: one object per element with data-figure="name" ---------- */
const SHAPES = ["network", "federated", "camera", "chat", "code", "reel", "burger", "whisper", "mic", "shirt", "calendar", "gear", "cap", "plane"];
function decodeShapes(buf) {
  const [magic, R, nP, nG, nL] = new Uint32Array(buf, 0, 5); if (magic !== 0x31504853) throw new Error("shapes.bin: wrong file");
  let o = 20; const take = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; return a; }, S = 1 / 8000;
  const pos = take(Int16Array, R * nP * 3), glow = take(Int16Array, nG * 5), line = take(Int16Array, nL * 7), n = new Int8Array(buf, o), u = new Uint8Array(buf, o);
  const px = new Float32Array(nP * R * 2 * 4);
  for (let r = 0; r < R; r++) for (let i = 0; i < nP; i++) {
    const k = r * nP + i, a = (r * 2 * nP + i) * 4, b = a + nP * 4;
    for (let c = 0; c < 3; c++) { px[a + c] = pos[k * 3 + c] * S; px[b + c] = n[k * 5 + c] / 127; }
    px[a + 3] = u[k * 5 + 3] / 128; px[b + 3] = (u[k * 5 + 4] / 255) * 3 - 1;
  }
  const tex = new DataTexture(px, nP, R * 2, RGBAFormat, FloatType); tex.needsUpdate = true;
  return { tex, glow, line, S };
}
function buildStoryGlow(st, uniforms) {
  const show = /* glsl */ `uniform vec2 uRows; uniform float uMix, uStory, uT;
    float shown(float row) { float a = (1. - smoothstep(.0, .3, uMix)) * step(abs(row - uRows.x), .1), b = smoothstep(.7, 1., uMix) * step(abs(row - uRows.y), .1); return max(a, b) * uStory; }`;
  const u = { ...uniforms, uCyan: { value: CYAN }, uWarm: { value: WARM }, uEmber: { value: EMBER }, uHot: { value: HOT } };
  const p = [], s = [], r = []; for (let i = 0; i < st.glow.length; i += 5) { p.push(st.glow[i] * st.S, st.glow[i + 1] * st.S, st.glow[i + 2] * st.S); s.push(st.glow[i + 3] * st.S); r.push(st.glow[i + 4]); }
  const halo = new Points(attrs(new BufferGeometry(), { position: [p, 3], aSize: [s, 1], aRow: [r, 1] }), new ShaderMaterial({ uniforms: u, ...GLOW,
    vertexShader: show + /* glsl */ `attribute float aSize, aRow; uniform float uPxS; varying float vA; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vA = shown(aRow) * (.8 + .2 * sin(uT * 1.7 + position.x * 5.)); gl_Position = projectionMatrix * mv; gl_PointSize = vA > .003 ? uPxS * aSize / -mv.z : 0.; }`,
    fragmentShader: /* glsl */ `uniform vec3 uEmber; varying float vA; void main() { float q = length(gl_PointCoord - .5) * 2.; if (q > 1.) discard; gl_FragColor = vec4(uEmber, pow(1. - q, 2.2) * .5 * vA);\n#include <colorspace_fragment>\n}` }));
  const lp = [], lt = [], lr = [], ls = []; for (let i = 0; i < st.line.length; i += 7) { const k = (i * 0.37) % 1; for (let e = 0; e < 2; e++) { for (let c = 0; c < 3; c++) lp.push(st.line[i + e * 3 + c] * st.S); lt.push(e); lr.push(st.line[i + 6]); ls.push(k); } }
  const lines = new LineSegments(attrs(new BufferGeometry(), { position: [lp, 3], aT: [lt, 1], aRow: [lr, 1], aS: [ls, 1] }), new ShaderMaterial({ uniforms: u, ...GLOW,
    vertexShader: show + /* glsl */ `attribute float aT, aRow, aS; varying float vT, vS, vA; void main() { vT = aT; vS = aS; vA = shown(aRow); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `uniform vec3 uCyan, uWarm; uniform float uT; varying float vT, vS, vA; void main() { if (vA < .003) discard; float d = fract(uT * (.35 + vS * .2) + vS * 7.) * 1.6 - .3 - vT, pulse = smoothstep(.3, 0., d) * step(0., d); gl_FragColor = vec4(mix(uCyan * .8, uWarm * 1.5, clamp(pulse * 1.4, 0., 1.)), (.7 + pulse * .5) * vA);\n#include <colorspace_fragment>\n}` }));
  const g = new Group(); halo.frustumCulled = lines.frustumCulled = false; halo.renderOrder = 5; lines.renderOrder = 4; g.add(lines, halo); g.matrixAutoUpdate = false; return g;
}

/* ---------- mount ---------- */
export async function mount({ canvas, stage, data, shapes, reduced }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const get = async (u) => { const q = await fetch(u); if (!q.ok) throw new Error(u); return q.arrayBuffer(); };
  const [bufA, bufS] = await Promise.all([get(data), get(shapes)]), d = decode(bufA), story = decodeShapes(bufS), rand = rngFrom(7);

  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 0.5, 60), DIST = 17;
  camera.position.z = DIST;
  scene.environment = studio(renderer);
  const key = new DirectionalLight("#eaf8ff", 1.5), rim = new DirectionalLight("#38d6ff", 3.4), rim2 = new DirectionalLight("#8b5cf6", 0.9);
  key.position.set(-5, 6, 8); rim.position.set(7, 3, -6); rim2.position.set(-8, -1, -5); scene.add(key, rim, rim2);

  const U = {
    uT: { value: 0 }, uBuild: { value: 0 }, uBreak: { value: 0 }, uPtrA: { value: 0 }, uRay: { value: new Vector3(0, 0, -1) },
    uWaveRay: { value: new Vector3(0, 0, -1) }, uWaveT: { value: 0 }, uBreath: { value: 0 }, uHead: { value: new Vector2() },
    uFailC: { value: new Vector3(0, 9, 0) }, uFailA: { value: 0 }, uNet: { value: 0 }, uFadeAll: { value: 1 }, uPx: { value: 1 },
    uShapes: { value: story.tex }, uShapeM: { value: new Matrix4() }, uMix: { value: 0 }, uRows: { value: new Vector2() }, uStory: { value: 0 }, uPxS: { value: 1 },
  };
  const rig = new Group(); scene.add(rig);
  const BODY_YAW = -0.98; rig.rotation.y = BODY_YAW;

  /* plates */
  const plateMaterial = (mask) => {
    const m = new MeshStandardMaterial({ color: mask ? "#a9c3cd" : "#7fa9b8", metalness: mask ? 0.86 : 0.84, roughness: mask ? 0.36 : 0.33, flatShading: !mask, side: mask ? DoubleSide : FrontSide });
    if (!mask) m.defines.SHARD = "";
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, { uWarm: { value: WARM }, uEmber: { value: EMBER }, uCyan: { value: CYAN } });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + PLATE_HEAD);
      /* the smooth plates need their displaced normal too, so the motion is worked out before the normal */
      s.vertexShader = mask
        ? s.vertexShader.replace("#include <beginnormal_vertex>", PLATE_BODY + "\nvec3 objectNormal = rotAx(poseN(normal, w), rd, spin);").replace("#include <begin_vertex>", "")
        : s.vertexShader.replace("#include <begin_vertex>", PLATE_BODY);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vHeat, vTop, vRnd, vFade, vLit, vStory; uniform vec3 uWarm, uEmber, uCyan; uniform float uT;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb *= mix(.14, 1., vTop)` + (mask ? " * mix(.86, 1.06, fract(vRnd * 7.3));" : ` * mix(.45, 1.15, fract(vRnd * 7.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.5, .72, 1.), step(.72, fract(vRnd * 3.7)));
          /* small objects sit on a dark page: lighter, more even metal; negative tones are the dark parts */
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .66, .78) * mix(.25, 1., vTop) * mix(.8, 1.2, fract(vRnd * 7.3)) * mix(1., .16, clamp(-vLit, 0., 1.)), vStory * .8);`))
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.02, .05, .065) * vStory * vTop * (1. - clamp(-vLit, 0., 1.)) + uWarm * vHeat * (.07 + 1.5 * (1. - vTop)) + (uEmber * clamp(vLit, 0., 1.) * clamp(2. - vLit, 0., 1.) + uCyan * .5 * clamp(vLit - 1., 0., 1.)) * (.5 + .45 * vTop) * (.85 + .15 * sin(uT * 2. + vRnd * 6.3));");
      if (!mask) s.fragmentShader = s.fragmentShader.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (fract(vRnd * 11.7) - .5) * .3, .16, .8);");
    };
    m.customProgramCacheKey = () => (mask ? "mask" : "shard");
    return m;
  };
  const shards = new Mesh(buildPlates(d, rand), plateMaterial(false)), mask = new Mesh(buildMask(d, rand), plateMaterial(true));
  [shards, mask].forEach((m) => { m.frustumCulled = false; rig.add(m); });

  /* under-skin: dark, with glowing veins that show through the gaps */
  const ig = new BufferGeometry(), ip = new Float32Array(d.inner.length);
  for (let i = 0; i < ip.length; i++) ip[i] = d.inner[i] * d.S;
  ig.setAttribute("position", new BufferAttribute(ip, 3)); ig.setIndex(new BufferAttribute(d.innerIdx, 1)); ig.computeVertexNormals();
  const innerMat = new MeshStandardMaterial({ color: "#0b1a22", metalness: 0.7, roughness: 0.5, flatShading: true });
  innerMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uWarm: { value: WARM }, uCyan: { value: CYAN } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP; varying float vHeat;\n" + RIG).replace("#include <begin_vertex>", INNER_BODY);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP; varying float vHeat; uniform float uT, uBuild, uBreak; uniform vec3 uWarm, uCyan;" + NOISE)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float nz = vnoise(vP * 4.2) * .7 + vnoise(vP * 11.) * .3;
        float ord = clamp((vP.y + 3.4) / 6.1, 0., 1.);
        float cut = min((uBuild * 1.35 - ord * .85 - .12) * 3.2, 1.2 - uBreak * 3.2);
        cut = min(cut, 1.15 - smoothstep(-1.5, -2.9, vP.y) * 1.2);
        if (nz > cut) discard;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float vein = smoothstep(.045, .0, abs(vnoise(vP * 3.1 + 4.) - .5));
        float beat = .55 + .45 * sin(uT * 1.5 - vP.y * 1.9);
        totalEmissiveRadiance += uWarm * vein * (.5 + .9 * beat) + uWarm * vHeat * (.35 + vein * 3.) + uCyan * .025;
        totalEmissiveRadiance += uWarm * smoothstep(.07, 0., cut - nz) * 2.5;`);
  };
  const inner = new Mesh(ig, innerMat); inner.frustumCulled = false; rig.add(inner);

  const net = buildNetwork(d, rand, U); rig.add(...net);
  const storyGlow = buildStoryGlow(story, U); scene.add(storyGlow);

  /* head parts that are real objects: eyes and ear hubs. The group copies the shader's head pose */
  const headPivot = new Group(), headParts = new Group(); headPivot.position.set(0, 0.3, -0.1); headParts.position.set(0, -0.3, 0.1); headPivot.add(headParts); rig.add(headPivot);
  headPivot.rotation.order = "YXZ";
  const metal = new MeshStandardMaterial({ color: "#a9c3cd", metalness: 0.95, roughness: 0.25 }), hubMat = new MeshStandardMaterial({ color: "#1b2d37", metalness: 0.9, roughness: 0.35 }), dark = new MeshStandardMaterial({ color: "#05090d", metalness: 0.9, roughness: 0.12 });
  const glowTex = glowTexture(), lit = new MeshBasicMaterial({ color: EMBER.clone() }), litHot = new MeshBasicMaterial({ color: HOT.clone().multiplyScalar(2.5) });
  const eyes = [1, -1].map((s) => {
    const g = new Group(); g.position.set(0.294 * s, 1.519, 1.164 - 0.01); g.rotation.order = "YXZ";
    g.add(new Mesh(new SphereGeometry(0.152, 24, 16), dark));
    const iris = new Mesh(new RingGeometry(0.046, 0.082, 40), lit), pupil = new Mesh(new CircleGeometry(0.026, 24), litHot), ticks = new Mesh(new RingGeometry(0.094, 0.102, 40), lit);
    [iris, pupil, ticks].forEach((m, i) => { m.position.z = 0.142 + 0.004 * (2 - i); g.add(m); });
    iris.position.z = 0.138; ticks.position.z = 0.124; pupil.position.z = 0.153;
    const halo = new Sprite(new SpriteMaterial({ map: glowTex, color: EMBER, ...GLOW, depthTest: false })); halo.position.z = 0.2; halo.renderOrder = 5; g.add(halo);
    headParts.add(g); return { g, halo, s };
  });
  const hubG = new CylinderGeometry(0.3, 0.33, 0.17, 48), ringG = new TorusGeometry(0.2, 0.014, 10, 64), capG = new CylinderGeometry(0.12, 0.14, 0.05, 40), rimG = new TorusGeometry(0.3, 0.02, 10, 64);
  const hubs = [1, -1].map((s) => {
    const g = new Group(); g.position.set(0.735 * s, 1.35, 0.23); g.rotation.z = (-Math.PI / 2) * s; g.rotation.y = 0.12 * s;
    const ring = new Mesh(ringG, lit), cap = new Mesh(capG, hubMat), rim = new Mesh(rimG, metal);
    ring.rotation.x = rim.rotation.x = Math.PI / 2; ring.position.y = 0.086; cap.position.y = 0.1; rim.position.y = 0.08;
    g.add(new Mesh(hubG, hubMat), ring, cap, rim); headParts.add(g); return g;
  });
  const eyeLight = new PointLight("#ff8a55", 0, 2.4, 1.6); eyeLight.position.set(0.5, 1.5, 1.75); headParts.add(eyeLight);

  /* ---------- size and place ---------- */
  /* wide screens, past the hero: the objects live in one corner, so the canvas shrinks to it (far fewer pixels to draw and blend) */
  let boxKey = "";
  const unbox = () => { boxKey = ""; camera.clearViewOffset(); canvas.style.cssText = ""; };
  const fitCanvas = () => {
    const on = brk === 1 && !spot.narrow && stops.length > 0, s = Math.round(spot.size * 1.7), x = Math.round(spot.x - s / 2), y = Math.round(spot.y - s / 2), key = on ? `${x} ${y} ${s} ${dpr}` : "";
    if (key === boxKey) return;
    if (!on) { unbox(); renderer.setSize(W, H, false); return; }
    boxKey = key; camera.setViewOffset(W, H, x, y, s, s); canvas.style.cssText = `inset:auto;left:${x}px;top:${y}px;width:${s}px;height:${s}px`; renderer.setSize(s, s, false);
  };
  let t = 0, last = 0, raf = 0, build = 0, brk = 0, alive = true;
  const head = { x: 0, y: 0 };
  let W = 0, H = 0, dpr = 1, unit = 1, baseX = 0, baseY = 0;
  const MAXD = Math.min(window.devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.6 : 1.8);
  dpr = MAXD;
  const layout = () => {
    unbox(); W = innerWidth; H = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    unit = (2 * Math.tan((camera.fov * Math.PI) / 360) * DIST) / H; // world units per CSS pixel at z = 0
    const r = stage.getBoundingClientRect(), top = r.top + scrollY;
    const narrow = W < 1100, px = narrow ? Math.min(r.height * 1.12, W * 1.25) : Math.min(r.height * 1.02, r.width * 1.12);
    const s = (px * unit) / 6.3; rig.scale.setScalar(s);
    baseX = (r.left + r.width * (narrow ? 0.46 : 0.44) - W / 2) * unit;
    baseY = -(top + r.height * (narrow ? 0.55 : 0.5) - H / 2) * unit + 0.15 * s;
    U.uPx.value = (H * dpr * s) / (2 * Math.tan((camera.fov * Math.PI) / 360)); measure();
  };

  /* ---------- story: which object, and where ----------
     Wide screens: a fixed spot beside the section nav. Narrow ones: a gap left above each section, so it scrolls with the page. */
  const stops = [...document.querySelectorAll("[data-figure]")].map((el) => ({ el, row: SHAPES.indexOf(el.dataset.figure), top: 0, a: 0, b: 1, y: 0 })).filter((s) => s.row >= 0);
  const SLOT = 200, spot = { x: 0, y: 0, size: 0, narrow: false }, now3 = { x: 0, y: 0 };
  const measure = () => {
    spot.narrow = W < 1100;
    const room = document.documentElement.scrollHeight - innerHeight;
    stops.forEach((s) => {
      s.top = s.el.getBoundingClientRect().top + scrollY; s.y = s.top + (s.el.matches("section") ? SLOT / 2 + 8 : -SLOT / 2 - 4);
    });
    /* an object holds while its section is being read, and the next one is complete before its section reaches the top */
    stops.forEach((s, i) => {
      if (spot.narrow) { s.b = Math.min(s.y - H * 0.72, room - 4); s.a = s.b - H * 0.4; return; }
      const prev = i ? stops[i - 1].top - 10 : 0;
      s.a = Math.max(s.top - H * 0.66, prev); s.b = Math.min(Math.max(s.top - H * 0.28, s.a + H * 0.24), s.top - 36, room - 4); s.a = Math.min(s.a, s.b - H * 0.16);
    });
    const nav = document.querySelector(".snav"), act = document.querySelector(".side__actions"), side = document.querySelector(".side"), soc = document.querySelector(".socials");
    if (spot.narrow || !nav || !act || !side) { spot.size = Math.min(SLOT - 6, W * 0.52); spot.x = W / 2; }
    else {
      const n = nav.getBoundingClientRect(), x0 = n.left + 238, x1 = side.getBoundingClientRect().right + 30, y0 = act.getBoundingClientRect().bottom + 4, y1 = Math.min(soc ? soc.getBoundingClientRect().top + 8 : innerHeight - 14, y0 + 400);
      spot.size = Math.min(x1 - x0, y1 - y0); spot.x = (x0 + x1) / 2; spot.y = (y0 + y1) / 2;
    }
  };
  /* scroll position -> place in the list of stops (2.4 = on the way from the 3rd to the 4th) */
  const target = () => stops.reduce((n, s, i) => (i ? n + smooth(s.a, s.b, scrollY) : 0), 0);
  let at = 0, jump = null;
  const walk = (dt) => {
    const to = target(), n = stops.length; let a, b, m;
    if (brk < 0.02 || reduced) { at = to; jump = null; }
    if (jump) { jump.m += dt / 1.15; if (jump.m >= 1) { at = jump.b; jump = null; } }
    else if (Math.abs(to - at) > 1.5) { const near = Math.round(at); if (Math.abs(at - near) < 0.04) jump = { a: near, b: Math.round(to), m: 0 }; else at = follow(at, near, 16, dt); } // far away (a nav click): go straight there
    else { at = follow(at, to, 8, dt); if (Math.abs(to - at) < 0.0006) at = to; }
    if (reduced) at = Math.round(to);
    if (jump) [a, b, m] = [jump.a, jump.b, jump.m]; else { a = Math.min(Math.floor(at), Math.max(0, n - 2)); b = Math.min(a + 1, n - 1); m = at - a; }
    U.uRows.value.set(stops[a].row, stops[b].row); U.uMix.value = m;
    const yOf = (s) => clamp(s.y - scrollY, -spot.size, H + spot.size);
    now3.x = spot.x; now3.y = spot.narrow ? yOf(stops[a]) + (yOf(stops[b]) - yOf(stops[a])) * smooth(0.1, 0.9, m) : spot.y; return m;
  };
  const sq = new Quaternion(), se = new Euler(), sp = new Vector3(), ss = new Vector3(), sm = new Matrix4();
  const placeStory = (m) => {
    const k = (spot.size * unit) / 2.4;
    se.set(Math.sin(t * 0.43) * 0.07 + head.y * 0.5, Math.sin(t * 0.55) * 0.26 + head.x * 0.4, Math.sin(t * 0.31) * 0.03); sq.setFromEuler(se);
    sp.set((now3.x - W / 2) * unit, -(now3.y - H / 2) * unit + Math.sin(t * 0.9) * 0.025 * k, 0); ss.setScalar(k);
    sm.compose(sp, sq, ss); storyGlow.matrix.copy(sm); storyGlow.matrixWorldNeedsUpdate = true;
    rig.updateMatrixWorld(); U.uShapeM.value.copy(rig.matrixWorld).invert().multiply(sm);
    U.uPxS.value = (H * dpr * k) / (2 * Math.tan((camera.fov * Math.PI) / 360)); U.uStory.value = smooth(0.86, 1, brk) * smooth(0.7, 1, build);
  };

  /* ---------- pointer ---------- */
  const ray = new Vector3(), toRay = (x, y, v) => v.set(((x / W) * 2 - 1) * camera.aspect, -((y / H) * 2 - 1), -1 / Math.tan((camera.fov * Math.PI) / 360)).normalize();
  const ptr = { x: 0, y: 0, on: false, seen: false, last: 0 };
  const onMove = (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true; ptr.seen = true; ptr.last = performance.now(); };
  const onLeave = () => { ptr.on = false; };
  const inStage = (e) => { const r = stage.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
  const overStory = (x, y) => brk > 0.6 && Math.hypot(x - now3.x, y - now3.y) < spot.size * 0.6;
  const onDown = (e) => { onMove(e); if ((overStory(e.clientX, e.clientY) || (brk < 0.6 && inStage(e))) && !e.target.closest("a,button,input,summary")) { toRay(e.clientX, e.clientY, U.uWaveRay.value); U.uWaveT.value = 0.001; } };

  /* ---------- loop ---------- */
  let nextFail = 7, failT = -1, blink = 3, skip = false, touched = 0;
  const gaze = { x: 0, y: 0 };
  const scrollP = () => clamp(scrollY / (stage.offsetHeight * (W < 1100 ? 1 : 0.72)));
  const apply = (dt) => {
    brk = reduced ? +(scrollP() > 0.5) : follow(brk, scrollP(), brk > 0.9 ? 5 : 9, dt); if (Math.abs(brk - scrollP()) < 0.0005) brk = scrollP();
    U.uBreak.value = brk; U.uFadeAll.value = 1 - smooth(0.55, 1, brk);
    rig.position.set(baseX, baseY + Math.min(scrollY, stage.offsetHeight * 1.1) * unit * 0.55, 0);
    inner.visible = brk < 0.5; mask.visible = brk < 0.99; net.forEach((o) => { o.visible = U.uFadeAll.value > 0.002; });
    if (stops.length) placeStory(walk(dt)); fitCanvas(); storyGlow.visible = U.uStory.value > 0.002;
    headPivot.rotation.set(U.uHead.value.y, U.uHead.value.x, 0); headPivot.position.y = 0.3 + U.uBreath.value * 0.013;
    const on = smooth(0.8, 1, build) * (1 - smooth(0.06, 0.3, brk)); headParts.visible = on > 0.001; hubs.forEach((g) => g.scale.setScalar(Math.max(0.001, on)));
    const lid = blink < 0.16 ? Math.abs(blink / 0.08 - 1) : 1, flick = 0.9 + 0.1 * Math.sin(t * 2.1);
    eyes.forEach(({ g, halo }) => {
      g.scale.setScalar(Math.max(0.001, on)); g.rotation.set(gaze.y, gaze.x, 0);
      halo.scale.setScalar(0.95 * flick * (0.35 + 0.65 * lid)); halo.material.opacity = 0.62 * on * lid;
    });
    const glow = 0.25 + 0.75 * lid; lit.color.copy(EMBER).multiplyScalar(1.55 * glow); litHot.color.copy(HOT).multiplyScalar(1.7 * glow);
    eyeLight.intensity = 1.6 * on * flick * lid * rig.scale.x;
  };
  /* Resolution follows the device: judged on the median of 50 frames, never while the page is still settling.
     Two slow windows in a row lower it; if that doesn't help, pixels aren't the problem and it goes back up. */
  const win = []; let settle = 0, slowWins = 0, fastWins = 0, before = 0, raises = 0, locked = false;
  const tune = (now, dt) => {
    if (locked) return; if (!settle) settle = now + 3000; if (now < settle || dt >= 0.05) return;
    win.push(dt); if (win.length < 50) return;
    const med = win.sort((a, b) => a - b)[25]; win.length = 0;
    const set = (v) => { dpr = v; settle = now + 400; layout(); };
    if (before) { const helped = med < before * 0.88; before = 0; if (!helped) { locked = true; return set(MAXD); } }
    slowWins = med > 0.022 ? slowWins + 1 : 0; fastWins = med < 0.0178 ? fastWins + 1 : 0;
    if (slowWins >= 2 && dpr > 0.9) { before = med; slowWins = 0; set(Math.max(0.9, dpr - 0.3)); }
    else if (fastWins >= 4 && dpr < MAXD && raises < 2) { raises++; fastWins = 0; set(Math.min(MAXD, dpr + 0.3)); }
  };
  const frame = (now) => {
    raf = 0; if (!alive) return;
    /* nobody has touched the page for a while: an object that only sways is fine at half the frames */
    const calm = brk === 1 && !jump && now - Math.max(touched, ptr.last) > 4000; if (calm && (skip = !skip)) return schedule();
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; t += dt; U.uT.value = t;
    build = Math.min(1, build + dt / 2.6); U.uBuild.value = 1 - Math.pow(1 - build, 1.6); U.uNet.value = smooth(0.45, 1, build) * 1.0;
    U.uBreath.value = Math.sin(t * 1.15);
    /* look at the pointer; with no pointer, look around slowly */
    const active = ptr.on && now - ptr.last < 6000, r = stage.getBoundingClientRect(), cx = r.left + r.width * 0.42, cy = r.top + r.height * 0.3;
    const tx = active ? clamp((ptr.x - cx) / (W * 0.45), -1, 1) * 0.62 : Math.sin(t * 0.31) * 0.16 + 0.05, ty = active ? clamp((ptr.y - cy) / (H * 0.6), -1, 1) * 0.26 : Math.sin(t * 0.43) * 0.04;
    head.x = follow(head.x, tx, 3.2, dt); head.y = follow(head.y, ty, 3.2, dt); gaze.x = follow(gaze.x, clamp((tx - head.x) * 1.4, -0.5, 0.5), 9, dt); gaze.y = follow(gaze.y, clamp((ty - head.y) * 1.4, -0.3, 0.3), 9, dt);
    U.uHead.value.set(head.x, head.y); rig.rotation.y = BODY_YAW + head.x * 0.16;
    const hit = active && (overStory(ptr.x, ptr.y) || (brk < 0.6 && inStage({ clientX: ptr.x, clientY: ptr.y }))) ? 1 : 0;
    if (ptr.seen) { toRay(ptr.x, ptr.y, ray); U.uRay.value.lerp(ray, 1 - Math.exp(-14 * dt)).normalize(); }
    U.uPtrA.value = follow(U.uPtrA.value, hit * smooth(0.9, 1, build), hit ? 7 : 3, dt);
    if (U.uWaveT.value > 0) { U.uWaveT.value += dt; if (U.uWaveT.value > 3) U.uWaveT.value = 0; }
    /* now and then a patch goes missing, and comes back */
    nextFail -= dt;
    if (nextFail < 0 && !hit && brk < 0.05) { nextFail = 6 + rand() * 4; failT = 0; for (let k = 0; k < 40; k++) { const i = Math.floor(rand() * d.nP), y = d.centers[i * 3 + 1] * d.S, x = d.centers[i * 3] * d.S; if (y > -1.6 && x > -0.1 && !(y > 0.9 && d.centers[i * 3 + 2] * d.S > 0.9)) { U.uFailC.value.set(x, y, d.centers[i * 3 + 2] * d.S); break; } } }
    if (failT >= 0) { failT += dt; U.uFailA.value = smooth(0, 0.7, failT) * (1 - smooth(1.9, 3.1, failT)); if (failT > 3.1) failT = -1; }
    blink -= dt; if (blink < 0) blink = 3 + rand() * 4;
    apply(dt); renderer.render(scene, camera);
    if (build === 1 && !calm) tune(now, dt);
    schedule();
  };
  /* nothing to draw: on a phone the object sits between sections, so it is often off screen */
  const gone = () => brk > 0.995 && scrollP() >= 1 && (!stops.length || (spot.narrow && !jump && Math.abs(target() - at) < 0.002 && (now3.y < -spot.size * 0.7 || now3.y > H + spot.size * 0.7)));
  const schedule = () => { if (raf || !alive || document.hidden) return; if (gone()) canvas.style.visibility = "hidden"; else raf = requestAnimationFrame(frame); };
  const wake = () => { touched = performance.now(); canvas.style.visibility = ""; if (!raf) { last = touched; raf = document.hidden || !alive ? 0 : requestAnimationFrame(frame); } };
  const still = () => { build = 1; t = 2; U.uT.value = t; U.uBuild.value = 1; U.uNet.value = 1; U.uHead.value.set(0.05, 0); rig.rotation.y = BODY_YAW; at = Math.round(target()); jump = null; brk = 1; apply(1); renderer.render(scene, camera); };

  layout(); brk = scrollP(); at = target();
  await renderer.compileAsync(scene, camera);
  storyGlow.visible = true; renderer.render(scene, camera); // first use is what costs: pay for it now, not on the first scroll
  new ResizeObserver(() => { measure(); reduced ? still() : wake(); }).observe(document.getElementById("main") || document.body);
  let rt, lw = innerWidth;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (innerWidth === lw && matchMedia("(pointer: coarse)").matches) return; lw = innerWidth; layout(); reduced ? still() : wake(); }, 120); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); alive = false; });
  canvas.addEventListener("webglcontextrestored", () => { alive = true; layout(); reduced ? still() : wake(); });
  if (reduced) { addEventListener("scroll", () => requestAnimationFrame(still), { passive: true }); still(); }
  else {
    addEventListener("scroll", wake, { passive: true }); document.addEventListener("visibilitychange", wake);
    addEventListener("pointermove", onMove, { passive: true }); addEventListener("pointerdown", onDown, { passive: true }); document.documentElement.addEventListener("pointerleave", onLeave);
    addEventListener("pointerup", (e) => { if (e.pointerType === "touch") onLeave(); }, { passive: true }); addEventListener("pointercancel", onLeave, { passive: true });
    last = performance.now(); schedule();
  }
  return { info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, dpr }) };
}
