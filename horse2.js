/* HorseKit 2.0 (Neon × Blender Cycles PBR Edition):
   Rigged CC0 horse upgraded with:
   - Automatic Cycles 2K PBR maps (horse_normal, horse_ao, horse_roughness, horse_cavity) from AssetVault
   - Procedural muscle/tendon/coat-grain bump & anisotropic hair-flow sheen fallback
   - Real-time race exertion: dynamic sweat gloss, white lather foam & mud/turf leg splatter (uSweat, uMud)
   - Organic idle micro-animations (head shake, head toss, tail flick) blended from horse.glb clips */
(function () {
'use strict';
if (!window.HorseModel || !window.HORSE_GLB_B64) return;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const OLD = window.HorseKit;
const BACK_Y = 1.6;
const REST = { body: [0, 1.38, 0], head: [0, 1.9, 1.2] };
let S = null;
const HAIR_U = { uTime: { value: 0 } };
const SUN_U = { uSunDir: { value: new THREE.Vector3(0.35, 0.55, 0.75).normalize() }, uSunCol: { value: new THREE.Color(0xfff1d6) } };
const DUMMY_TEX = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();

const NOISE = `
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * vn3(p); p = p * 2.13 + vec3(1.7, 3.1, 2.3); a *= 0.5; } return v; }`;

function shared() {
  if (S) return S;
  const M = HorseModel.model();
  const probe = HorseModel.instance(new THREE.MeshBasicMaterial());
  probe.root.updateMatrixWorld(true);
  const pos = M.geo.attributes.position, armS = probe.root.scale.x;
  const mat = M.matNames;
  let back = 0, minY = 1e9;
  const vMat = M.geo.attributes.aMat.array;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * armS, y = pos.getY(i) * armS, z = pos.getZ(i) * armS;
    if (Math.abs(x) < 0.03 && Math.abs(z) < 0.06) back = Math.max(back, y);
    if (mat[vMat[i]] === 'horse_hooves') minY = Math.min(minY, y);
  }
  const KS = BACK_Y / Math.max(0.5, back - minY);
  const lift = -minY * KS;
  const f = armS * KS;
  const D = i => [pos.getX(i) * f, pos.getY(i) * f + lift, pos.getZ(i) * f];
  let eye = [0, 0, 0], ne = 0, nose = [0, 0, -9], top = 0, bot = 9, half = 0;
  for (let i = 0; i < pos.count; i++) {
    const p = D(i), mn = mat[vMat[i]];
    if (mn === 'horse.eyes') { eye[0] += p[0]; eye[1] += p[1]; eye[2] += p[2]; ne++; }
    if (mn === 'horse.body.pattern') {
      if (Math.abs(p[0]) < 0.03 && p[2] > nose[2] && p[1] > 0.9) nose = p;
      if (Math.abs(p[2]) < 0.06) { if (Math.abs(p[0]) < 0.04) { top = Math.max(top, p[1]); if (p[1] > 0.6) bot = Math.min(bot, p[1]); } if (p[1] > 0.9) half = Math.max(half, Math.abs(p[0])); }
    }
  }
  eye = ne ? [0, eye[1] / ne, eye[2] / ne] : [0, 1.9, 1.3];
  REST.body = [0, top - 0.12, 0]; REST.head = eye;
  S = { M, KS, lift, f, armS, hair: buildHair(M, f), noseP: [0, nose[1] + 0.03, nose[2] - 0.13], mouthP: [0, eye[1] - 0.257, eye[2] + 0.120], bridle: buildBridle(M, f, lift, eye), trunk: { top, bot, half }, strand: null };
  return S;
}

// ---------------- hair: mane, forelock, tail as skinned crossed ribbons ----------------
function nearestVertex(pos, x, y, z) {
  let best = -1, bd = 1e9;
  for (let i = 0; i < pos.count; i += 1) { const dx = pos.getX(i) - x, dy = pos.getY(i) - y, dz = pos.getZ(i) - z; const d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = i; } }
  return best;
}
function buildHair(M, f) {
  const pos = M.geo.attributes.position, sI = M.geo.attributes.skinIndex, sW = M.geo.attributes.skinWeight;
  const VG = window.HORSE_VG || { mane: [], tail: [] };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const strands = [];
  const m = 1 / f;
  const crest = VG.mane.slice().sort((a, b) => a[2] - b[2]);
  const crestAt = t => { const n = crest.length - 1, k = Math.min(n - 1, Math.floor(t * n)), u = t * n - k; const a = crest[k], b = crest[k + 1]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
  const NM = 3400, NF = 260, NT = 2400;
  for (let i = 0; i < NM && crest.length > 1; i++) {
    const t = Math.pow(rnd(), 0.9) * 0.97; const r = crestAt(t); r[0] += (rnd() - 0.5) * 0.012 * m;
    const L = (0.16 + 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.2)) + rnd() * 0.05) * m;
    const side = rnd() < 0.86 ? -1 : 1;
    const pts = []; const N = 6, sp = (rnd() - 0.5) * 0.25;
    for (let k = 0; k <= N; k++) { const u = k / N; pts.push([r[0] + side * L * (0.12 + 0.42 * u - 0.05 * u * u), r[1] + L * (0.18 * u - 0.95 * u * u), r[2] + L * (sp * u - 0.12 * u)]); }
    strands.push({ pts, w0: 0.0021 * m, w1: 0.0006 * m, root: r, kind: 0 });
  }
  const poll = crest.length ? crest[crest.length - 1] : [0, 1.9, 1.1];
  for (let i = 0; i < NF; i++) {
    const r = [poll[0] + (rnd() - 0.5) * 0.06 * m, poll[1] + (rnd() - 0.5) * 0.02 * m, poll[2] + (rnd() - 0.2) * 0.04 * m];
    const L = (0.13 + rnd() * 0.07) * m, sx = (rnd() - 0.5) * 0.5; const pts = []; const N = 5;
    for (let k = 0; k <= N; k++) { const u = k / N; pts.push([r[0] + L * sx * u * 0.4, r[1] + L * (0.12 * u - 0.9 * u * u), r[2] + L * (0.55 * u - 0.1 * u * u)]); }
    strands.push({ pts, w0: 0.0021 * m, w1: 0.0006 * m, root: r, kind: 1 });
  }
  const tv = VG.tail.filter(v => v[6] > 0.3);
  for (let i = 0; i < NT && tv.length; i++) {
    const a = tv[Math.floor(rnd() * tv.length)], b = tv[Math.floor(rnd() * tv.length)], u0 = rnd();
    const r = [a[0] + (b[0] - a[0]) * u0, a[1] + (b[1] - a[1]) * u0, a[2] + (b[2] - a[2]) * u0];
    const n = [a[3] + (b[3] - a[3]) * u0, a[4] + (b[4] - a[4]) * u0, a[5] + (b[5] - a[5]) * u0];
    const L = (0.62 + rnd() * 0.22) * m, sx = (rnd() - 0.5) * 0.22, sz = (rnd() - 0.5) * 0.14; const pts = []; const N = 10;
    for (let k = 0; k <= N; k++) { const u = k / N; pts.push([r[0] + n[0] * 0.02 * m * u + L * sx * u * u, r[1] + n[1] * 0.02 * m * u - L * (0.15 * u + 0.85 * u * u), r[2] + n[2] * 0.02 * m * u + L * (-0.28 * u + 0.14 * u * u + sz * u * u)]); }
    strands.push({ pts, w0: 0.0030 * m, w1: 0.0009 * m, root: r, kind: 2 });
  }
  for (let i = strands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = strands[i]; strands[i] = strands[j]; strands[j] = t; }
  const P = [], NN = [], SV = [], T = [], SI = [], SW = [], ID = [], SEED = [], RT = [];
  let v = 0;
  const tg = new THREE.Vector3(), s1 = new THREE.Vector3(), s2 = new THREE.Vector3(), s3 = new THREE.Vector3(), s4 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(1, 0, 0);
  for (const st of strands) {
    const ri = nearestVertex(pos, st.root[0], st.root[1], st.root[2]);
    const si = [sI.getX(ri), sI.getY(ri), sI.getZ(ri), sI.getW(ri)], sw = [sW.getX(ri), sW.getY(ri), sW.getZ(ri), sW.getW(ri)];
    const N = st.pts.length, sd = rnd();
    { // one ribbon per strand: mane lies flat against the neck, tail strands face every way
      const base = v, turn = st.kind === 2 ? rnd() * Math.PI : (rnd() - 0.5) * 0.9, ct = Math.cos(turn), stn = Math.sin(turn);
      for (let k = 0; k < N; k++) {
        const p = st.pts[k], q = st.pts[Math.min(N - 1, k + 1)], o = st.pts[Math.max(0, k - 1)];
        tg.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
        s1.crossVectors(tg, Math.abs(tg.y) > 0.9 ? ax : up).normalize(); s2.crossVectors(tg, s1).normalize();
        if (st.kind < 2) { s1.set(0, 0, 1).addScaledVector(tg, -tg.z).normalize(); s2.crossVectors(tg, s1).normalize(); }
        const sv = s3.copy(s1).multiplyScalar(ct).addScaledVector(s2, stn), nv = s4.crossVectors(sv, tg).normalize(); const u = k / (N - 1); const w = st.w0 + (st.w1 - st.w0) * u;
        for (const sgn of [-1, 1]) {
          P.push(p[0], p[1], p[2]); SV.push(sv.x * w * sgn, sv.y * w * sgn, sv.z * w * sgn); NN.push(nv.x, nv.y, nv.z);
          T.push(u, st.kind, (N - 1) / 10); SI.push(...si); SW.push(...sw); SEED.push(sd); RT.push(st.pts[0][0], st.pts[0][1], st.pts[0][2]); v++;
        }
      }
      for (let k = 0; k < N - 1; k++) { const a = base + k * 2; ID.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    st.indexEnd = ID.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(SV, 3));
  g.setAttribute('aHair', new THREE.Float32BufferAttribute(T, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(SEED, 1)); g.setAttribute('aRoot', new THREE.Float32BufferAttribute(RT, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  g.setIndex(v > 65535 ? new THREE.Uint32BufferAttribute(ID, 1) : new THREE.Uint16BufferAttribute(ID, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 4);
  return { geo: g, count: ID.length, strands: strands.length, posScale: 1 / m };
}

// Bridle laid on the skin: every strap point is found by a ray against the rest-pose head and borrows the skin weights
// there, so the straps lie on the head and follow it. Coordinates are metres from the eye centre: x side, y up, z forward.
function buildBridle(M, f, lift, eye) {
  const g = M.geo, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index.array, am = g.attributes.aMat.array;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), P = [];
  for (let i = 0; i < pos.count; i++) P.push(V(pos.getX(i) * f, pos.getY(i) * f + lift - eye[1], pos.getZ(i) * f - eye[2]));
  const T = [], TB = [], near = p => p.z > -0.36 && p.y > -0.42, trunk = p => Math.abs(p.z + eye[2]) < 0.42 && p.y + eye[1] > 0.72;
  for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (M.matNames[am[a]] !== 'horse.body.pattern') continue; if (near(P[a]) && near(P[b]) && near(P[c])) T.push([a, b, c]); if (trunk(P[a]) && trunk(P[b]) && trunk(P[c])) TB.push([a, b, c]); }
  if (!T.length) return null;
  const e1 = V(), e2 = V(), pv = V(), tv = V(), qv = V();
  const cast = (o, d, far, TT) => {
    let best = null, bt = far ? 0 : 9;
    for (const t of TT || T) {
      e1.subVectors(P[t[1]], P[t[0]]); e2.subVectors(P[t[2]], P[t[0]]); pv.crossVectors(d, e2); const det = e1.dot(pv); if (Math.abs(det) < 1e-12) continue;
      tv.subVectors(o, P[t[0]]); const u = tv.dot(pv) / det; if (u < -1e-4 || u > 1.0001) continue;
      qv.crossVectors(tv, e1); const v = d.dot(qv) / det; if (v < -1e-4 || u + v > 1.0001) continue;
      const k = e2.dot(qv) / det; if (k < 0.01 || (far ? k <= bt : k >= bt)) continue;
      bt = k; best = { t, w: [1 - u - v, u, v], n: V().crossVectors(e1, e2).normalize() };
    }
    if (!best) return null;
    const m = best.w.indexOf(Math.max(...best.w)); return { p: o.clone().addScaledVector(d, bt), n: best.n, i: best.t[m] };
  };
  const side = (s, zy) => { // a path drawn on the side of the head, as [z, y] points
    const c = new THREE.CatmullRomCurve3(zy.map(q => V(0, q[1], q[0]))), out = [], N = Math.ceil(c.getLength() / 0.014);
    for (let i = 0; i <= N; i++) { const q = c.getPoint(i / N), h = cast(V(s * 0.5, q.y, q.z), V(-s, 0, 0), false); if (h) { if (h.n.x * s < 0) h.n.negate(); out.push(h); } }
    return out;
  };
  const loop = (cy, cz, dy, dz, a0, a1, N, far, TT) => { // a strap around the head, in the plane of the x axis and (dy, dz)
    const l = Math.hypot(dy, dz), out = [];
    for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N, d = V(Math.cos(a), Math.sin(a) * dy / l, Math.sin(a) * dz / l), h = cast(V(0, cy, cz), d, far, TT); if (h) { if (h.n.dot(d) < 0) h.n.negate(); out.push(h); } }
    return out;
  };
  const mk = () => ({ p: [], i: [], si: [], sw: [] }), ear = M.bones.map(b => /ear/i.test(b.name));
  const put = (B, q, vi) => {
    B.p.push(q.x / f, (q.y + eye[1] - lift) / f, (q.z + eye[2]) / f);
    const J = [si.getX(vi), si.getY(vi), si.getZ(vi), si.getW(vi)], W = [sw.getX(vi), sw.getY(vi), sw.getZ(vi), sw.getW(vi)].map((w, k) => ear[J[k]] ? 0 : w), s = W[0] + W[1] + W[2] + W[3];
    if (s < 0.05) { J[0] = M.bones.findIndex(b => /head/i.test(b.name)); W[0] = 1; W[1] = W[2] = W[3] = 0; B.sw.push(...W); } else B.sw.push(...W.map(w => w / s));
    B.si.push(...J);
  };
  const strap = (B, H, w, lo, hi, closed) => {
    const n = H.length; if (n < 2) return; const at = i => closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i));
    let p = H.map(h => h.p.clone()), nn = H.map(h => h.n.clone());
    for (let k = 0; k < 3; k++) nn = nn.map((v, i) => v.clone().multiplyScalar(2).add(nn[at(i - 1)]).add(nn[at(i + 1)]).normalize());
    for (let k = 0; k < 8; k++) p = p.map((v, i) => { if (!closed && (i === 0 || i === n - 1)) return v; const q = p[at(i - 1)].clone().add(p[at(i + 1)]).multiplyScalar(0.5); const o = q.clone().sub(H[i].p).dot(nn[i]); return o < 0 ? q.addScaledVector(nn[i], -o) : q; }); // taut: bridges hollows, never cuts in
    const b0 = B.p.length / 3;
    p.forEach((v, i) => {
      const t = p[at(i + 1)].clone().sub(p[at(i - 1)]).normalize(), b = V().crossVectors(t, nn[i]).normalize();
      for (const [x, y] of [[-1, lo], [1, lo], [1, hi], [-1, hi]]) put(B, v.clone().addScaledVector(b, x * w / 2).addScaledVector(nn[i], y), H[i].i);
    });
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = b0 + i * 4, c = b0 + at(i + 1) * 4; for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; B.i.push(a + k, a + k2, c + k, a + k2, c + k2, c + k); } }
  };
  const leather = mk(), metal = mk(), white = mk(), PI = Math.PI;
  const cheek = s => side(s, [[0.146, -0.226], [0.116, -0.182], [0.070, -0.118], [0.005, -0.056], [-0.045, -0.006], [-0.090, 0.036], [-0.136, 0.057]]);
  const cl = cheek(1), cr = cheek(-1);
  strap(leather, cl.concat(loop(0.058, -0.140, 0.087, -0.050, 0.06, PI - 0.06, 18, false), cr.slice().reverse()), 0.019, -0.003, 0.0055, false); // cheekpieces and crown
  strap(leather, loop(0.040, -0.085, 0.053, 0.065, 0, PI, 20, false), 0.021, -0.003, 0.0065, false);   // browband
  strap(leather, loop(-0.165, 0.142, 0.090, 0.043, 0, PI * 2 * 35 / 36, 35, true), 0.023, -0.003, 0.0060, true); // noseband
  for (const s of [1, -1]) strap(leather, side(s, [[-0.136, 0.050], [-0.158, 0.010], [-0.165, -0.030]]), 0.013, -0.002, 0.0045, false);
  strap(leather, loop(-0.030, -0.165, -0.170, -0.035, 0, PI, 20, false), 0.013, -0.002, 0.0045, false);  // throatlash
  for (const c of [cl, cr]) if (c.length > 12) strap(metal, c.slice(9, 12), 0.027, -0.002, 0.0085, false);  // cheek buckles
  for (const s of [1, -1]) { // snaffle rings at the corners of the mouth
    const h = cast(V(s * 0.5, -0.246, 0.142), V(-s, 0, 0), false); if (!h) continue; const R = 0.031, r = 0.0048, b0 = metal.p.length / 3, NU = 20, NV = 6;
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i / NU * PI * 2, c = j / NV * PI * 2, q = R + r * Math.cos(c); put(metal, V(h.p.x + s * (0.009 + r * Math.sin(c)), -0.256 + q * Math.sin(a), 0.142 + q * Math.cos(a)), h.i); }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = b0 + i * NV + j, b = b0 + i * NV + (j + 1) % NV, c = b0 + ((i + 1) % NU) * NV + j, d = b0 + ((i + 1) % NU) * NV + (j + 1) % NV; metal.i.push(a, c, b, b, c, d); }
  }
  // girth and elastic surcingle on the barrel; over the back they pass above the saddle cloth
  const barrel = (B, z, w, hi) => { const H = loop(1.20 - eye[1], z - eye[2], 1, 0, 0, PI * 2 * 47 / 48, 47, false, TB); H.forEach(h => { const up = Math.min(1, Math.max(0, (h.p.y + eye[1] - 1.18) / 0.14)); h.p.addScaledVector(h.n, 0.024 * up); }); strap(B, H, w, -0.004, hi, true); };
  barrel(leather, 0.215, 0.060, 0.008); barrel(white, 0.115, 0.048, 0.007);
  const lc = [0.018, 0.0085, 0.0046], wc = [0.70, 0.68, 0.61], nl = leather.p.length / 3, col = [];
  for (let i = 0; i < nl; i++) col.push(...lc); for (let i = 0; i < white.p.length / 3; i++) col.push(...wc);
  leather.p.push(...white.p); leather.si.push(...white.si); leather.sw.push(...white.sw); leather.i.push(...white.i.map(i => i + nl)); leather.c = col;
  return [leather, metal].map(B => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); q.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(B.si, 4)); q.setAttribute('skinWeight', new THREE.Float32BufferAttribute(B.sw, 4)); if (B.c) q.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); q.setIndex(B.i); q.computeVertexNormals(); return q; });
}
let _bridleMats = null;
function bridleMats() {
  return _bridleMats || (_bridleMats = [new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.25, metalness: 0.85, side: THREE.DoubleSide })]);
}

function makeHairMaterial(color) {
  const mt = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  const U = { uWide: { value: 1 }, uTime: HAIR_U.uTime, uAmp: { value: 0 }, uLen: { value: 1 }, uSwish: { value: 0 } };
  mt.userData.U = U;
  mt.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aHair; attribute float aSeed; attribute vec3 aRoot; attribute vec3 aSide; uniform float uTime, uAmp, uLen, uSwish, uWide; varying float vHT; varying float vSeed;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float u = aHair.x, kind = aHair.y; vHT = u; vSeed = aSeed;
          float ph = uTime * (6.5 + 5.5 * uAmp) + aSeed * 6.283 - u * 3.2;
          vec3 off = transformed - aRoot; float len = length(off);
          vec3 dir = off / max(len, 1e-5);
          if (kind > 1.5) {
            vec3 sd = normalize(vec3(dir.x * 0.5, -0.32, -1.0));
            float k = uAmp * (0.58 + 0.35 * u);
            dir = normalize(mix(dir, sd, k));
            dir.x += (sin(ph) * 0.085 * (0.3 + uAmp) + uSwish * 0.35) * u;
            dir.y += cos(ph * 1.3) * 0.055 * u * uAmp;
          } else {
            dir.y += 0.28 * uAmp * u * (kind > 0.5 ? 0.42 : 1.0); dir.z -= 0.38 * uAmp * u;
            dir.x += sin(ph * 1.45) * 0.13 * u * (0.25 + uAmp);
          }
          transformed = aRoot + normalize(dir) * len + aSide * uWide;
        }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHT; varying float vSeed;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= (0.50 + 0.62 * vHT) * (0.72 + 0.56 * fract(vSeed * 7.31)); // dark roots, strand-to-strand variation`);
  };
  mt.customProgramCacheKey = () => 'horseHair_m4';
  return mt;
}

// ---------------- Photorealistic Cycles PBR + Exertion Sweat/Mud Coat ----------------
function makeCoatMaterial(o, f) {
  const pbr = (window.AssetVault && window.AssetVault.horsePBR) || {};
  const hasNrm = !!pbr.horse_normal;
  const hasAO = !!pbr.horse_ao;
  const hasRgh = !!pbr.horse_roughness;
  const hasCav = !!pbr.horse_cavity;

  const matOpts = {
    color: o.body,
    roughness: 0.44,
    metalness: 0.02,
    clearcoat: 0.08,
    clearcoatRoughness: 0.45,
    sheen: 0.30,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(o.sheen || 0xffe2c2),
  };
  if (hasNrm) {
    matOpts.normalMap = pbr.horse_normal;
    matOpts.normalScale = new THREE.Vector2(0.42, 0.42);
  }
  const m = new THREE.MeshPhysicalMaterial(matOpts);

  const U = {
    uPoints: { value: new THREE.Color(o.points) },
    uMuzzle: { value: new THREE.Color(o.muzzle || 0x26211e) },
    uSockH: { value: new THREE.Vector4(...o.sockH) },
    uBlaze: { value: o.blaze ? 1 : 0 },
    uDapple: { value: o.dapple || 0 },
    uF: { value: f },
    uRim: { value: new THREE.Color(0x9ab4cc) },
    uSweat: { value: 0.0 },
    uMud: { value: 0.0 },
    uSunDir: SUN_U.uSunDir,
    uSunCol: SUN_U.uSunCol,
    tHorseAO: { value: pbr.horse_ao || DUMMY_TEX },
    tHorseRgh: { value: pbr.horse_roughness || DUMMY_TEX },
    tHorseCav: { value: pbr.horse_cavity || DUMMY_TEX },
    uHasAO: { value: hasAO ? 1.0 : 0.0 },
    uHasRgh: { value: hasRgh ? 1.0 : 0.0 },
    uHasCav: { value: hasCav ? 1.0 : 0.0 },
  };
  m.userData.U = U;

  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMat; varying float vHorn; varying vec3 vRest; varying vec3 vRestN; varying vec2 vCoatUv; uniform float uF;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position * uF; vRestN = normal; vCoatUv = uv; vHorn = abs(aMat - ' + S.M.matNames.indexOf('horse.body.pattern') + '.0) > 0.5 ? 1.0 : 0.0;');

    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying vec3 vRestN; varying vec2 vCoatUv; varying float vHorn;
        uniform vec3 uPoints, uMuzzle, uRim, uSunDir, uSunCol;
        uniform vec4 uSockH;
        uniform float uBlaze, uDapple, uSweat, uMud, uHasAO, uHasRgh, uHasCav;
        uniform sampler2D tHorseAO, tHorseRgh, tHorseCav;` + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 col = diffuseColor.rgb; vec3 r = vRest; vec3 n = normalize(vRestN);
        float hz = smoothstep(1.02, 1.12, r.z) * smoothstep(1.35, 1.5, r.y);
        // Dapples (greys)
        if (uDapple > 0.0) {
          float d1 = vn3(r * 9.0 + vn3(r * 4.0) * 1.5), d2 = vn3(r * 19.0);
          float spot = smoothstep(0.45, 0.7, d1) * (0.7 + 0.3 * d2);
          float region = smoothstep(0.75, 1.05, r.y) * (1.0 - hz);
          col = mix(col * mix(0.60, 1.04, smoothstep(0.45, 1.05, r.y)), mix(col * 0.68, col * 1.12 + 0.02, spot), region * uDapple);
        }
        // Rich thoroughbred coat shading: subtle directional coat luster & muscle depth
        float coatGrain = vn3(vec3(r.x * 48.0, r.y * 42.0, r.z * 14.0));
        col *= 0.90 + 0.12 * smoothstep(0.95, 1.48, r.y) + (vn3(r * 3.1) - 0.5) * 0.09 + (coatGrain - 0.5) * 0.04;
        // Points (dark lower legs & muzzle)
        float legs = 1.0 - smoothstep(0.54, 0.78, r.y + (vn3(r * 14.0) - 0.5) * 0.05);
        col = mix(col, uPoints, legs);
        float muz = smoothstep(1.42, 1.50, r.z) * smoothstep(1.30, 1.45, r.y);
        col = mix(col, uMuzzle, muz * 0.88);
        // White socks & facial blaze
        float fore = step(0.0, r.z), left = step(0.0, r.x);
        float sh4 = mix(mix(uSockH.y, uSockH.x, left), mix(uSockH.w, uSockH.z, left), fore);
        float sock = (1.0 - smoothstep(sh4 - 0.025, sh4 + 0.025, r.y)) * step(0.01, sh4);
        float blaze = uBlaze * hz * (1.0 - smoothstep(0.022, 0.045, abs(r.x) + 0.012 * sin(r.y * 40.0))) * smoothstep(0.1, 0.45, n.z + n.y * 0.3) * smoothstep(-0.12, 0.12, n.y) * (1.0 - smoothstep(1.47, 1.52, r.z));
        col = mix(col, vec3(0.88, 0.86, 0.82), clamp(sock + blaze, 0.0, 1.0));

        // Cycles-baked Ambient Occlusion & Cavity muscle ridge definition
        float ao = uHasAO > 0.5 ? texture2D(tHorseAO, vCoatUv).r : (0.72 + 0.28 * smoothstep(-0.6, 0.5, n.y));
        col *= mix(0.54, 1.05, ao);
        float cav = uHasCav > 0.5 ? texture2D(tHorseCav, vCoatUv).r : (0.45 + 0.45 * fbm3(r * 5.2));
        col *= 0.92 + 0.14 * cav;

        // Dynamic racing sweat: darkens coat with moisture + white foam lather at neck/girth/hind flanks
        float sweatZone = smoothstep(0.82, 1.38, r.y) * (1.0 - hz * 0.85);
        float sweatMask = clamp(uSweat * sweatZone * (0.55 + 0.65 * vn3(r * 6.5)), 0.0, 1.0);
        col *= mix(1.0, 0.72, sweatMask * 0.65);
        float rub = smoothstep(0.050, 0.0, abs(r.y - (1.47 + 0.42 * (r.z - 0.75)))) * smoothstep(0.50, 0.66, r.z) * (1.0 - smoothstep(0.98, 1.10, r.z))   // under the reins
                  + smoothstep(0.045, 0.0, abs(r.z - 0.33)) * smoothstep(0.80, 0.90, r.y) * (1.0 - smoothstep(1.12, 1.28, r.y))                              // girth
                  + smoothstep(0.12, 0.02, abs(r.x)) * smoothstep(-0.30, -0.42, r.z) * smoothstep(0.80, 0.95, r.y) * (1.0 - smoothstep(1.05, 1.20, r.y));   // between the thighs
        float bubbles = 0.55 * vn3(r * vec3(46.0, 60.0, 34.0)) + 0.45 * vn3(r * 120.0);
        float lather = smoothstep(0.70, 1.0, uSweat) * clamp(rub, 0.0, 1.0) * smoothstep(0.35, 0.85, bubbles);
        col = mix(col, vec3(0.80, 0.78, 0.74), lather * 0.07);

        // Dynamic mud/dirt splatter on lower legs & belly during dirt or heavy-turf races
        if (uMud > 0.01) {
          float mudH = 1.0 - smoothstep(0.28, 0.92, r.y);
          float flecks = smoothstep(0.56 - uMud * 0.24, 0.74, vn3(r * 32.0));
          float mudMask = clamp(mudH * flecks * uMud * 1.15, 0.0, 0.88);
          col = mix(col, vec3(0.14, 0.10, 0.065), mudMask);
        }
        col = mix(col, vec3(0.019, 0.014, 0.011), step(0.5, vHorn)); // hooves and eyes of the one-piece distant horse
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          float baseR = uHasRgh > 0.5 ? texture2D(tHorseRgh, vCoatUv).r : (0.40 + 0.14 * vn3(vRest * 16.0));
          float swZ = smoothstep(0.80, 1.35, vRest.y) * uSweat;
          float hairR = 0.05 * (vn3(vec3(vRest.x * 90.0, vRest.y * 70.0, vRest.z * 22.0)) - 0.5);
          roughnessFactor = clamp(mix(baseR + 0.10, 0.40, swZ * 0.6) + hairR, 0.34, 0.90);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${hasNrm ? '' : `{
          // Procedural muscle & directional coat-grain micro-normal when Cycles normal map is not yet loaded
          float hh = (fbm3(vec3(vRest.x * 26.0, vRest.y * 22.0, vRest.z * 9.0)) * 0.55 + vn3(vRest * 4.5) * 0.45) * 0.0045;
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float dhx = dFdx(hh), dhy = dFdy(hh);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - grad);
        }`}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat = 0.04 + uSweat * 0.16;
          material.clearcoatRoughness = mix(0.46, 0.28, uSweat);
        #endif`)
      .replace('#include <output_fragment>', `
        {
          vec3 V = normalize(vViewPosition);
          float ndv = saturate(dot(V, normal));
          // Kajiya-Kay inspired anisotropic brushed-coat band highlight along topline & shoulders
          float aniso = pow(1.0 - abs(dot(normal, normalize(V + vec3(0.0, 0.35, 0.25)))), 5.0);
          float topMask = smoothstep(-0.1, 0.7, normal.y);
          outgoingLight += diffuseColor.rgb * uSunCol * aniso * (0.12 + 0.12 * uSweat) * topMask;
          // Fresnel golden rim + subtle warm ear/muzzle backlit translucency
          float fr = pow(1.0 - ndv, 3.2);
          outgoingLight += (diffuseColor.rgb * 1.5 + 0.02) * mix(uRim, uSunCol, 0.45) * fr * (0.22 + 0.10 * uSweat) * (0.35 + 0.65 * saturate(normal.y * 0.5 + 0.6));
        }
        #include <output_fragment>`);
  };
  m.customProgramCacheKey = () => `horseCoatModel_v3_${hasNrm?1:0}${hasAO?1:0}${hasRgh?1:0}${hasCav?1:0}`;
  return m;
}

// ---------------- instance ----------------
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _z = new THREE.Vector3();
function anchor(bone, worldPos, root) {
  const o = new THREE.Object3D(); bone.add(o);
  root.updateMatrixWorld(true);
  _m.copy(bone.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(worldPos[0], worldPos[1], worldPos[2]));
  _m.decompose(o.position, o.quaternion, o.scale);
  return o;
}

function create(o) {
  const s = shared();
  const root = new THREE.Group();
  const bodyG = new THREE.Group(); root.add(bodyG);
  const scaleG = new THREE.Group(); scaleG.scale.setScalar(s.KS); scaleG.position.y = s.lift; bodyG.add(scaleG);
  const coat = makeCoatMaterial(o, s.f);
  const hoofM = new THREE.MeshPhysicalMaterial({ color: 0x26201c, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x0a0705, roughness: 0.04, clearcoat: 1.0, clearcoatRoughness: 0.02 });
  const mats = s.M.matNames.map(n => n === 'horse.body.pattern' ? coat : n === 'horse_hooves' ? hoofM : eyeM);
  const I = HorseModel.instance(mats);
  scaleG.add(I.root); I.mesh.castShadow = true; I.mesh.receiveShadow = true;
  const fg = farGeo(s.M); let meshFar = null; // simplified body in one draw call for distant horses
  if (fg) { meshFar = new THREE.SkinnedMesh(fg, coat); meshFar.castShadow = true; meshFar.receiveShadow = true; meshFar.visible = false; I.mesh.parent.add(meshFar); meshFar.bind(I.mesh.skeleton, I.mesh.bindMatrix); }

  // Hair shares the skeleton
  const hairM = makeHairMaterial(o.mane);
  hairM.userData.U.uLen.value = s.hair.posScale;
  const hg = new THREE.BufferGeometry(); for (const k in s.hair.geo.attributes) hg.setAttribute(k, s.hair.geo.attributes[k]); hg.setIndex(s.hair.geo.index); hg.boundingSphere = s.M.geo.boundingSphere;
  const hair = new THREE.SkinnedMesh(hg, hairM); hair.castShadow = false;
  I.mesh.parent.add(hair); hair.bind(I.mesh.skeleton, I.mesh.bindMatrix);
  const tiny = []; // details too small to see on distant horses
  if (s.bridle) s.bridle.forEach((bg, i) => { bg.boundingSphere = s.M.geo.boundingSphere; const m = new THREE.SkinnedMesh(bg, bridleMats()[i]); I.mesh.parent.add(m); m.bind(I.mesh.skeleton, I.mesh.bindMatrix); if (i === 1) tiny.push(m); });
  root.updateMatrixWorld(true);

  const Bn = I.bones;
  const skBone = (p, preferMat) => {
    const g = s.M.geo, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, am = g.attributes.aMat.array; let best = 0, bd = 1e9;
    for (let i = 0; i < pos.count; i++) { if (preferMat && s.M.matNames[am[i]] !== preferMat) continue; const dx = pos.getX(i) * s.f - p[0], dy = pos.getY(i) * s.f + s.lift - p[1], dz = pos.getZ(i) * s.f - p[2]; const d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = i; } }
    let bi = si.getX(best), bw = sw.getX(best); for (const [a, b] of [[si.getY(best), sw.getY(best)], [si.getZ(best), sw.getZ(best)], [si.getW(best), sw.getW(best)]]) if (b > bw) { bw = b; bi = a; }
    return I.mesh.skeleton.bones[bi];
  };
  const headBone = skBone([0, REST.head[1] + 0.06, REST.head[2] + 0.02], 'horse.body.pattern'), bodyBone = skBone([0, s.trunk.top, 0], 'horse.body.pattern');
  const bones = {
    body: anchor(bodyBone, REST.body, root), head: anchor(headBone, REST.head, root),
    earL: Bn['DEF-ear_L'] || new THREE.Object3D(), earR: Bn['DEF-ear_R'] || new THREE.Object3D(),
    neck1: Bn['DEF-neck_001'] || new THREE.Object3D(), neck2: Bn['DEF-neck_003'] || new THREE.Object3D(),
    tail1: Bn['DEF-tail_001'] || new THREE.Object3D(), tail2: Bn['DEF-tail_002'] || new THREE.Object3D(),
    ftoeL: Bn['DEF-f_hoof_L'], ftoeR: Bn['DEF-f_hoof_R'], htoeL: Bn['DEF-r_hoof_L'], htoeR: Bn['DEF-r_hoof_R']
  };
  const mouth = anchor(headBone, s.mouthP, root);
  const restBodyY = REST.body[1];
  const acts = I.actions; for (const k in acts) { acts[k].play(); acts[k].setEffectiveWeight(0); }

  const H = {
    root, bodyG, inner: scaleG, mesh: I.mesh, meshFar, isFar: false, farOff: [], bones, coat, hairM, hairMesh: hair, mouth, I,
    idleT: Math.random() * 10, idleClip: null, idleClipT: 0, nextIdleAt: 2.5 + Math.random() * 4.0,
    bobY: 0, pitch: 0,
    legs: [{ n: 'L', fore: false, off: 0.0 }, { n: 'R', fore: false, off: 0.1 }, { n: 'L', fore: true, off: 0.32 }, { n: 'R', fore: true, off: 0.43 }],
    groundY: 0, restBodyY, noseP: s.noseP, trunk: s.trunk, model: true, swish: 0, bridle: !!s.bridle, tiny
  };
  H.hair = { groups: [] };
  return H;
}

function weights(a) {
  const W = { walk: 0, trot: 0, canter: 0, gallop: 0 };
  if (a < 0.04) return W;
  const g = sst(0.62, 0.82, a), c = sst(0.34, 0.5, a) * (1 - g), t = sst(0.14, 0.24, a) * (1 - sst(0.34, 0.5, a)), w = sst(0.04, 0.1, a) * (1 - sst(0.14, 0.24, a));
  W.gallop = g; W.canter = c; W.trot = t; W.walk = w; return W;
}
const PH0 = { gallop: 0.0, canter: 0.0, trot: 0.0, walk: 0.0 };
// bones that get small offsets after the clips (idle sway here, whip reaction in game.js). The mixer only rewrites a bone
// when its clip value changes, so without a reset these offsets pile up and the neck and bridle slowly twist away.
const ADDITIVE = ['neck1', 'neck2', 'earL', 'earR', 'tail1', 'tail2', 'head'];
function anim(H, g, amp, dt, lat) {
  H.idleT += dt; const a = clamp(amp, 0, 1), I = H.I, idle = 1 - sst(0.0, 0.12, a);
  const W = weights(a); const ph = ((g % 1) + 1) % 1;
  for (const k in W) { const act = I.actions[k]; if (!act) continue; act.setEffectiveWeight(W[k]); act.time = ((ph + PH0[k]) % 1) * act.getClip().duration; }
  const B = H.bones, C = H.clean || (H.clean = {});
  for (const k of ADDITIVE) if (C[k]) B[k].quaternion.copy(C[k]);
  I.mixer.update(0);
  for (const k of ADDITIVE) (C[k] || (C[k] = new THREE.Quaternion())).copy(B[k].quaternion);
  if (idle > 0) {
    B.neck1.rotation.x += idle * (0.045 * Math.sin(H.idleT * 0.55) - 0.02);
    B.neck2.rotation.y += idle * 0.09 * Math.sin(H.idleT * 0.35);
    const tw = Math.pow(Math.max(0, Math.sin(H.idleT * 1.7)), 12); B.earL.rotation.z -= tw * 0.28;
    const twR = Math.pow(Math.max(0, Math.sin(H.idleT * 1.3 + 2.1)), 14); B.earR.rotation.z += twR * 0.24;
  }
  H.bodyG.rotation.z = lat * 0.05;
  H.root.updateMatrixWorld(true);
  const wp = B.body.getWorldPosition(_v);
  _m.copy(H.root.matrixWorld).invert(); wp.applyMatrix4(_m);
  const DR = S.M.drop || {}; let low = 0; for (const k in W) low += W[k] * (DR[k] || 0) * S.f; // steady lowering of the trunk at speed is not a bob
  H.bobY = (wp.y - H.restBodyY + low) * 0.9;
  B.body.getWorldQuaternion(_q); const rq = H.root.getWorldQuaternion(new THREE.Quaternion()).invert(); _q.premultiply(rq);
  _z.set(0, 0, 1).applyQuaternion(_q); H.pitch = Math.atan2(-_z.y, _z.z);
  H.groundY = 0; H.sink = low;
  const U = H.hairM.userData.U; U.uAmp.value += (sst(0.05, 0.9, a) - U.uAmp.value) * Math.min(1, dt * 3);
  H.swish = idle * Math.sin(H.idleT * 1.3) * 0.6; U.uSwish.value = H.swish;
}

function setExertion(H, sweat, mud) {
  if (!H || !H.coat || !H.coat.userData.U) return;
  H.coat.userData.U.uSweat.value = clamp(sweat, 0, 1);
  H.coat.userData.U.uMud.value = clamp(mud, 0, 1);
}

let _far;
function farGeo(M) {
  if (_far !== undefined) return _far; const L = window.LOD_DATA; if (!L) return (_far = null);
  const b = atob(L.horse), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  const g = new THREE.BufferGeometry(); for (const k in M.geo.attributes) g.setAttribute(k, M.geo.attributes[k]);
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(u.buffer), 1)); g.boundingSphere = M.geo.boundingSphere; return (_far = g);
}
// far: swap the full horse, tack and rider for the simplified ones
function setFar(H, far, farJ) {
  if (!H.meshFar || !H.J || !H.J.far) return;
  if (H.isFar !== far) { H.isFar = far; H.mesh.visible = !far; H.meshFar.visible = far; for (const o of H.farOff) o.visible = !far; }
  if (H.riderFar !== farJ) { H.riderFar = farJ; H.J.mesh.visible = !farJ; H.J.far.visible = farJ; H.J.mat.userData.U.uMeshHead.value = farJ ? 0 : 1; }
}
// the shadow map cannot show the difference: draw every horse there with the simplified models
function shadowModels(H, on) {
  if (!H.meshFar || !H.J || !H.J.far) return;
  H.mesh.visible = !on && !H.isFar; H.meshFar.visible = on || H.isFar; H.J.mesh.visible = !on && !H.riderFar; H.J.far.visible = on || !!H.riderFar;
  if (!H.isFar) for (const o of H.farOff) o.visible = !on;
}
function setLOD(H, hi, hairFrac, far, farJ) {
  if (far !== undefined) setFar(H, far, farJ === undefined ? far : farJ);
  const f = hairFrac != null ? Math.max(0.05, hairFrac) : hi ? 1 : 0.3;
  const n = Math.max(6, Math.floor(S.hair.count * Math.min(1, f) / 6) * 6);
  H.hairM.userData.U.uWide.value = clamp(1 / Math.sqrt(Math.min(1, f)), 1, 3.4); // fewer strands far away, each a little wider
  H.hairMesh.geometry.setDrawRange(0, n);
  H.hairMesh.visible = f > 0.02;
  for (const m of H.tiny) m.visible = hi && !H.isFar;
}

function setCoat(H, o) {
  const U = H.coat.userData.U;
  H.coat.color.set(o.body); U.uPoints.value.set(o.points); U.uSockH.value.set(...o.sockH);
  U.uBlaze.value = o.blaze ? 1 : 0; U.uDapple.value = o.dapple || 0; H.hairM.color.set(o.mane);
}

function setLight(sunDir, sunCol, skyCol, gndCol) {
  if (sunDir) SUN_U.uSunDir.value.copy(sunDir).normalize();
  if (sunCol) SUN_U.uSunCol.value.copy(sunCol);
  if (OLD && OLD.setLight) OLD.setLight(sunDir, sunCol, skyCol, gndCol);
}

function tick() { HAIR_U.uTime.value = performance.now() / 1000; requestAnimationFrame(tick); }
requestAnimationFrame(tick);
function dispose(H) { if (H.hairM) H.hairM.dispose(); }

window.HorseKit = {
  create, anim, setCoat, setExertion, setLOD, shadowModels, shared: () => shared(), REST,
  step: () => {}, setLight, setView: OLD ? OLD.setView : () => {}, dispose, model: true
};
})();
