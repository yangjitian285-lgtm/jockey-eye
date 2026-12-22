/* HorseKit: procedural skinned thoroughbred (SDF sculpt -> surface nets -> skinning) */
(function () {
'use strict';
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------- skeleton (rest positions, horse faces +Z, +X = horse's left) ----------------
const BONES = [
  ['body', null, [0, 1.38, 0.0]],
  ['chest', 'body', [0, 1.40, 0.42]],
  ['neck1', 'chest', [0, 1.44, 0.70]],
  ['neck2', 'neck1', [0, 1.74, 1.00]],
  ['head', 'neck2', [0, 2.02, 1.27]],
  ['earL', 'head', [0.065, 2.09, 1.25]], ['earR', 'head', [-0.065, 2.09, 1.25]],
  ['hind', 'body', [0, 1.42, -0.42]],
  ['tail1', 'hind', [0, 1.50, -0.86]], ['tail2', 'tail1', [0, 1.38, -0.98]], ['tail3', 'tail2', [0, 1.14, -1.05]], ['tail4', 'tail3', [0, 0.88, -1.08]],
];
for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
  BONES.push(['scap' + n, 'chest', [s * 0.14, 1.50, 0.46]], ['hum' + n, 'scap' + n, [s * 0.17, 1.22, 0.76]], ['rad' + n, 'hum' + n, [s * 0.17, 0.98, 0.60]],
    ['fcan' + n, 'rad' + n, [s * 0.165, 0.52, 0.64]], ['fpas' + n, 'fcan' + n, [s * 0.16, 0.17, 0.655]], ['ftoe' + n, 'fpas' + n, [s * 0.16, 0.0, 0.735]]);
  BONES.push(['fem' + n, 'hind', [s * 0.19, 1.27, -0.58]], ['tib' + n, 'fem' + n, [s * 0.21, 0.94, -0.38]], ['hcan' + n, 'tib' + n, [s * 0.18, 0.56, -0.71]],
    ['hpas' + n, 'hcan' + n, [s * 0.165, 0.17, -0.68]], ['htoe' + n, 'hpas' + n, [s * 0.165, 0.0, -0.61]]);
}
const REST = {}; BONES.forEach(b => REST[b[0]] = b[2]);

// ---------------- sculpt primitives ----------------
// E: ellipsoid {c,r,rx(pitch)}, C: round cone {a,b,r1,r2,sx}, L: loft along a sagittal path; sub = carve
const P = [];
const E = (c, r, b, k = 0.08, rx = 0, sub = false) => P.push({ t: 0, c, r, b, k, rx, cs: Math.cos(rx), sn: Math.sin(rx), sub });
const C = (a, bb, r1, r2, b, k = 0.06, sx = 1) => P.push({ t: 1, a, b2: bb, r1, r2, b, k, sx });
const Esub = (c, r, b, k, rx = 0) => E(c, r, b, k, rx, true);
// loft station: [y, z, hUp, hDown, halfWidth, taperUp, taperDown, n, bone]
function Loft(st, k, res = 6) {
  const S = []; const N = st.length;
  for (let i = 0; i < N - 1; i++) for (let s = 0; s < res; s++) {
    const t = s / res, a = st[Math.max(0, i - 1)], b = st[i], c = st[i + 1], d = st[Math.min(N - 1, i + 2)];
    const v = []; for (let j = 0; j < 8; j++) v.push(cr(a[j], b[j], c[j], d[j], t)); v.push(b[8], c[8], t); S.push(v);
  }
  const l = st[N - 1]; S.push([l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8], l[8], 0]);
  for (let i = 0; i < S.length; i++) {
    const A = S[Math.max(0, i - 1)], B = S[Math.min(S.length - 1, i + 1)];
    let ty = B[0] - A[0], tz = B[1] - A[1]; const tl = Math.hypot(ty, tz) || 1; ty /= tl; tz /= tl;
    S[i].push(tz, -ty); // dorsal normal (y,z) at index 11,12
  }
  P.push({ t: 2, S, k, b: st[0][8], cy: NaN, cz: NaN, r: null });
}
// --- trunk (side profile: topline / underline, half width; Thoroughbred ~1.65 m at withers) ---
(() => {
  const T = [ // z, top, bottom, w, tu, td, n, bone
    [-1.00, 1.43, 1.27, 0.05, .3, .3, 2.2, 'hind'], [-0.95, 1.51, 1.17, 0.13, .3, .3, 2.3, 'hind'], [-0.86, 1.57, 1.08, 0.19, .35, .35, 2.4, 'hind'],
    [-0.72, 1.605, 1.02, 0.235, .3, .4, 2.5, 'hind'], [-0.55, 1.615, 1.00, 0.255, .25, .45, 2.6, 'hind'], [-0.40, 1.615, 1.00, 0.255, .3, .5, 2.6, 'hind'],
    [-0.22, 1.605, 0.92, 0.27, .35, .45, 2.5, 'body'], [0.00, 1.60, 0.875, 0.285, .4, .4, 2.4, 'body'], [0.22, 1.62, 0.85, 0.275, .5, .4, 2.3, 'body'],
    [0.40, 1.675, 0.865, 0.235, .62, .4, 2.3, 'chest'], [0.55, 1.665, 0.90, 0.205, .62, .4, 2.3, 'chest'], [0.68, 1.57, 0.98, 0.185, .55, .4, 2.3, 'chest'],
    [0.80, 1.43, 1.06, 0.155, .5, .4, 2.3, 'chest'], [0.88, 1.31, 1.12, 0.10, .4, .4, 2.2, 'chest'], [0.92, 1.25, 1.16, 0.04, .4, .4, 2.2, 'chest']];
  Loft(T.map(([z, top, bot, w, tu, td, n, b]) => { const cy = top - 0.52 * (top - bot); return [cy, z, top - cy, cy - bot, w, tu, td, n, b]; }), 0.1);
})();
// --- neck: tall teardrop section, narrow crest, clean throatlatch ---
Loft([
  [1.40, 0.62, 0.27, 0.25, 0.19, .55, .2, 2.2, 'neck1'], [1.60, 0.84, 0.21, 0.205, 0.15, .6, .25, 2.2, 'neck1'], [1.76, 1.00, 0.17, 0.165, 0.12, .6, .3, 2.2, 'neck2'],
  [1.88, 1.13, 0.14, 0.13, 0.10, .55, .35, 2.2, 'neck2'], [1.96, 1.22, 0.105, 0.11, 0.09, .5, .4, 2.2, 'neck2'], [2.00, 1.265, 0.075, 0.085, 0.08, .4, .4, 2.2, 'head']], 0.07);
const NECK = P[P.length - 1];
// --- head: wedge profile (deep jowl, flat cheek, fine muzzle), axis poll -> muzzle ---
const HA = [1.99, 1.25], HT = [-0.746, 0.667], HN = [0.667, 0.746], HL = 0.63;
const hp = (t, a = 0) => [HA[0] + HT[0] * HL * t + HN[0] * a, HA[1] + HT[1] * HL * t + HN[1] * a]; // (y,z) on head axis, a = toward face front
Loft([[0, .085, .09, .085, .2, .3, 2.4], [.10, .10, .14, .105, .15, .55, 2.6], [.20, .102, .172, .108, .15, .6, 2.7], [.30, .095, .162, .10, .15, .6, 2.7],
  [.42, .085, .115, .085, .2, .5, 2.5], [.56, .077, .087, .072, .25, .4, 2.4], [.72, .07, .073, .062, .25, .35, 2.3], [.85, .072, .078, .068, .25, .35, 2.3],
  [.94, .062, .074, .064, .3, .35, 2.2], [1.0, .042, .056, .05, .3, .3, 2.1], [1.035, .012, .018, .016, .3, .3, 2.0]]
  .map(([t, hu, hd, w, tu, td, n]) => { const c = hp(t); return [c[0], c[1], hu, hd, w, tu, td, n, 'head']; }), 0.04, 5);
const EYE = (() => { const c = hp(0.2, 0.036); return [0.098, c[0], c[1]]; })();
const MUZ = hp(0.93, -0.005), NOSE = hp(0.855, 0.0);
for (const s of [1, -1]) {
  const j = hp(0.25, -0.075); E([s * 0.068, j[0], j[1]], [0.04, 0.115, 0.115], 'head', 0.035);           // masseter / round cheek
  const z1 = hp(0.17, -0.005), z2 = hp(0.42, -0.03); C([s * 0.093, z1[0], z1[1]], [s * 0.078, z2[0], z2[1]], 0.016, 0.01, 'head', 0.03); // facial crest
  const br = hp(0.19, 0.075); E([s * 0.085, br[0], br[1]], [0.03, 0.022, 0.04], 'head', 0.03, 0.8);      // brow over the eye
  E([s * 0.058, NOSE[0], NOSE[1]], [0.022, 0.03, 0.045], 'head', 0.02, 0.84);                            // nostril wing
  const ch = hp(0.86, -0.075); E([0, ch[0], ch[1]], [0.036, 0.026, 0.036], 'head', 0.035);                     // chin
  C([s * 0.07, 2.06, 1.265], [s * 0.084, 2.19, 1.245], 0.036, 0.013, s > 0 ? 'earL' : 'earR', 0.03, 0.75); // ear
}
// --- forelimb: scapula, point of shoulder, triceps, forearm, knee, cannon + tendons, fetlock, pastern, hoof ---
for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
  C([s * 0.14, 1.50, 0.50], [s * 0.15, 1.22, 0.78], 0.10, 0.08, 'scap' + n, 0.1, 0.5);
  E([s * 0.145, 1.18, 0.83], [0.065, 0.08, 0.07], 'hum' + n, 0.05);
  C([s * 0.15, 1.20, 0.80], [s * 0.15, 1.00, 0.62], 0.10, 0.085, 'hum' + n, 0.08);
  E([s * 0.14, 1.10, 0.62], [0.07, 0.14, 0.12], 'hum' + n, 0.08);
  E([s * 0.06, 1.09, 0.775], [0.07, 0.1, 0.075], 'chest', 0.09);
  C([s * 0.158, 0.99, 0.62], [s * 0.165, 0.58, 0.643], 0.085, 0.047, 'rad' + n, 0.06);
  E([s * 0.165, 0.535, 0.648], [0.054, 0.062, 0.052], 'fcan' + n, 0.025);
  C([s * 0.165, 0.50, 0.655], [s * 0.16, 0.20, 0.662], 0.033, 0.031, 'fcan' + n, 0.02);
  C([s * 0.165, 0.47, 0.627], [s * 0.16, 0.21, 0.628], 0.021, 0.023, 'fcan' + n, 0.018);
  E([s * 0.16, 0.17, 0.652], [0.047, 0.05, 0.058], 'fpas' + n, 0.02);
  C([s * 0.16, 0.16, 0.66], [s * 0.16, 0.075, 0.708], 0.032, 0.036, 'fpas' + n, 0.015);
  C([s * 0.16, 0.08, 0.713], [s * 0.16, 0.012, 0.743], 0.040, 0.056, 'fpas' + n, 0.01);
  // hindlimb: gluteal mass, biceps femoris, semitendinosus, stifle, gaskin, calcaneal tendon, hock, cannon + tendons
  E([s * 0.165, 1.24, -0.56], [0.115, 0.28, 0.30], 'fem' + n, 0.1);
  E([s * 0.175, 1.04, -0.47], [0.1, 0.2, 0.2], 'fem' + n, 0.1);
  C([s * 0.15, 1.38, -0.86], [s * 0.18, 0.92, -0.68], 0.13, 0.085, 'fem' + n, 0.08, 0.85);
  C([s * 0.09, 1.32, -0.95], [s * 0.115, 0.86, -0.76], 0.085, 0.055, 'fem' + n, 0.05);
  E([s * 0.2, 0.99, -0.345], [0.05, 0.065, 0.06], 'tib' + n, 0.05);
  C([s * 0.195, 0.97, -0.43], [s * 0.18, 0.62, -0.69], 0.095, 0.048, 'tib' + n, 0.05);
  C([s * 0.18, 0.88, -0.63], [s * 0.18, 0.62, -0.79], 0.026, 0.028, 'tib' + n, 0.035);
  E([s * 0.18, 0.565, -0.72], [0.048, 0.072, 0.072], 'hcan' + n, 0.03);
  E([s * 0.18, 0.62, -0.785], [0.033, 0.038, 0.033], 'hcan' + n, 0.02);
  C([s * 0.18, 0.53, -0.71], [s * 0.165, 0.20, -0.688], 0.035, 0.033, 'hcan' + n, 0.02);
  C([s * 0.18, 0.50, -0.738], [s * 0.165, 0.21, -0.714], 0.021, 0.023, 'hcan' + n, 0.018);
  E([s * 0.165, 0.17, -0.685], [0.047, 0.05, 0.058], 'hpas' + n, 0.02);
  C([s * 0.165, 0.165, -0.68], [s * 0.165, 0.07, -0.634], 0.033, 0.036, 'hpas' + n, 0.015);
  C([s * 0.165, 0.078, -0.63], [s * 0.165, 0.012, -0.607], 0.042, 0.055, 'hpas' + n, 0.01);
  // neck: brachiocephalic band from point of shoulder toward the jaw
  C([s * 0.10, 1.24, 0.80], [s * 0.085, 1.52, 1.00], 0.065, 0.055, 'neck1', 0.05);
  C([s * 0.085, 1.52, 1.00], [s * 0.07, 1.80, 1.22], 0.055, 0.045, 'neck2', 0.05);
}
// tail dock
C([0, 1.55, -0.83], [0, 1.39, -0.98], 0.062, 0.046, 'tail1', 0.05);
C([0, 1.39, -0.98], [0, 1.22, -1.035], 0.046, 0.034, 'tail2', 0.03);
// carving: eye socket, nostrils, mouth slit, ear cups
for (const s of [1, -1]) {
  Esub([s * (EYE[0] + 0.012), EYE[1], EYE[2]], [0.03, 0.026, 0.034], 'head', 0.012);
  Esub([s * 0.07, NOSE[0] + 0.003, NOSE[1] + 0.006], [0.016, 0.017, 0.032], 'head', 0.012, 0.84);
  Esub([s * 0.076, 2.14, 1.272], [0.019, 0.05, 0.014], s > 0 ? 'earL' : 'earR', 0.012, -0.15);
}
(() => { const a = hp(1.0, -0.022), b = hp(0.84, -0.048); const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  Esub([0, c[0], c[1]], [0.09, 0.009, 0.095], 'head', 0.014, Math.atan2(a[0] - b[0], a[1] - b[1]) * -1); })();

// precompute
for (const p of P) {
  let mn, mx; const m = p.k + 0.03;
  if (p.t === 0) { const R = p.rx ? Math.max(p.r[1], p.r[2]) : 0; const rr = p.rx ? [p.r[0], R, R] : p.r; mn = p.c.map((v, i) => v - rr[i] - m); mx = p.c.map((v, i) => v + rr[i] + m); }
  else if (p.t === 1) { const R = Math.max(p.r1, p.r2) + m; mn = [0, 1, 2].map(i => Math.min(p.a[i], p.b2[i]) - R); mx = [0, 1, 2].map(i => Math.max(p.a[i], p.b2[i]) + R); }
  else { mn = [1e9, 1e9, 1e9]; mx = [-1e9, -1e9, -1e9]; for (const v of p.S) { const R = Math.max(v[2], v[3], v[4]) + m; mn[0] = Math.min(mn[0], -v[4] - m); mx[0] = Math.max(mx[0], v[4] + m); mn[1] = Math.min(mn[1], v[0] - R); mx[1] = Math.max(mx[1], v[0] + R); mn[2] = Math.min(mn[2], v[1] - R); mx[2] = Math.max(mx[2], v[1] + R); } }
  p.mn = mn; p.mx = mx;
  if (p.t === 1) { const ba = [p.b2[0] - p.a[0], p.b2[1] - p.a[1], p.b2[2] - p.a[2]]; p.ba = ba; p.l2 = ba[0] * ba[0] + ba[1] * ba[1] + ba[2] * ba[2]; p.rr = p.r1 - p.r2; p.a2 = p.l2 - p.rr * p.rr; p.il2 = 1 / p.l2; }
}
// nearest point on a loft path (cached per (y,z) row: the grid sweeps x innermost)
function loftProj(p, y, z) {
  if (y === p.cy && z === p.cz) return p.r;
  const S = p.S; let best = 1e9, bj = 0, bu = 0;
  for (let j = 0; j < S.length - 1; j++) {
    const A = S[j], B = S[j + 1]; const dy = B[0] - A[0], dz = B[1] - A[1]; const l2 = dy * dy + dz * dz || 1e-9;
    let u = ((y - A[0]) * dy + (z - A[1]) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
    const qy = A[0] + dy * u - y, qz = A[1] + dz * u - z; const d2 = qy * qy + qz * qz;
    if (d2 < best) { best = d2; bj = j; bu = u; }
  }
  const A = S[bj], B = S[bj + 1], u = bu, iu = 1 - u;
  const cy = A[0] * iu + B[0] * u, cz = A[1] * iu + B[1] * u;
  let ny = A[11] * iu + B[11] * u, nz = A[12] * iu + B[12] * u; const nl = Math.hypot(ny, nz) || 1; ny /= nl; nz /= nl;
  const a = (y - cy) * ny + (z - cz) * nz;
  let e = 0; // axial overshoot beyond the path ends
  if ((bj === 0 && u === 0) || (bj === S.length - 2 && u === 1)) { e = Math.abs((y - cy) * nz - (z - cz) * ny); }
  const r = p.r || (p.r = {});
  r.a = a; r.e = e; for (let k = 2; k < 8; k++) r[k] = A[k] * iu + B[k] * u;
  r.bA = A[8]; r.bB = A[9]; r.f = A[10] + ((B[10] === 0 ? 1 : B[10]) - A[10]) * u;
  if (A[8] === A[9]) r.f = 0;
  p.cy = y; p.cz = z; return r;
}
function sdPrim(p, x, y, z) {
  if (p.t === 2) {
    const r = loftProj(p, y, z);
    const up = r.a >= 0, h = up ? r[2] : r[3], tap = up ? r[5] : r[6], n = r[7];
    const an = Math.min(Math.abs(r.a) / h, 1);
    const ww = r[4] * (1 - tap * an * an);
    const B = Math.abs(x) / ww, A = Math.abs(r.a) / h;
    const Bn = Math.pow(B, n), An = Math.pow(A, n); const rho = Math.pow(Bn + An, 1 / n);
    let d;
    if (rho < 1e-6) d = -Math.min(ww, h);
    else { const cm = Math.pow(rho, 1 - n); const gb = cm * Math.pow(B, n - 1) / ww, ga = cm * Math.pow(A, n - 1) / h; d = (rho - 1) / Math.max(Math.hypot(gb, ga), 1e-6); }
    if (r.e > 0) d = d > 0 ? Math.hypot(d, r.e) : Math.max(d, r.e);
    return d;
  }
  if (p.t === 0) {
    let dy = y - p.c[1], dz = z - p.c[2];
    if (p.rx) { const ty = p.cs * dy + p.sn * dz; dz = -p.sn * dy + p.cs * dz; dy = ty; }
    const qx = (x - p.c[0]) / p.r[0], qy = dy / p.r[1], qz = dz / p.r[2];
    const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    const k1 = Math.sqrt(qx * qx / (p.r[0] * p.r[0]) + qy * qy / (p.r[1] * p.r[1]) + qz * qz / (p.r[2] * p.r[2]));
    return k1 < 1e-9 ? -Math.min(p.r[0], p.r[1], p.r[2]) : k0 * (k0 - 1) / k1;
  }
  // round cone (Inigo Quilez), with lateral squash
  const ax = p.a[0]; const px = (p.sx !== 1) ? ax + (x - ax) / p.sx : x;
  const pax = px - p.a[0], pay = y - p.a[1], paz = z - p.a[2];
  const ba = p.ba, l2 = p.l2;
  const yy = pax * ba[0] + pay * ba[1] + paz * ba[2]; const zz = yy - l2;
  const wx = pax * l2 - ba[0] * yy, wy = pay * l2 - ba[1] * yy, wz = paz * l2 - ba[2] * yy;
  const x2 = wx * wx + wy * wy + wz * wz, y2 = yy * yy * l2, z2 = zz * zz * l2;
  const k = Math.sign(p.rr) * p.rr * p.rr * x2;
  let d;
  if (Math.sign(zz) * p.a2 * z2 > k) d = Math.sqrt(x2 + z2) * p.il2 - p.r2;
  else if (Math.sign(yy) * p.a2 * y2 < k) d = Math.sqrt(x2 + y2) * p.il2 - p.r1;
  else d = (Math.sqrt(x2 * p.a2 * p.il2) + yy * p.rr) * p.il2 - p.r1;
  return p.sx !== 1 ? d * p.sx : d;
}
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
function sdf(x, y, z, list) {
  let d = 1e9;
  for (let i = 0; i < list.length; i++) { const p = list[i]; if (x < p.mn[0] || x > p.mx[0] || y < p.mn[1] || y > p.mx[1] || z < p.mn[2] || z > p.mx[2]) continue; if (p.sub) { if (d !== 1e9) d = -smin(-d, sdPrim(p, x, y, z), p.k); continue; } d = d === 1e9 ? sdPrim(p, x, y, z) : smin(d, sdPrim(p, x, y, z), p.k); }
  return d === 1e9 ? 0.2 : d;
}

// ---------------- polygonize (surface nets) ----------------
function buildGeometry(H) {
  const x0 = -0.44, y0 = -0.03, z0 = -1.14, x1 = 0.44, y1 = 2.34, z1 = 1.8;
  const nx = Math.ceil((x1 - x0) / H) + 1, ny = Math.ceil((y1 - y0) / H) + 1, nz = Math.ceil((z1 - z0) / H) + 1;
  const F = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) {
    const z = z0 + k * H; const lz = P.filter(p => z >= p.mn[2] && z <= p.mx[2]);
    for (let j = 0; j < ny; j++) {
      const y = y0 + j * H; const ly = lz.filter(p => y >= p.mn[1] && y <= p.mx[1]);
      const base = nx * (j + ny * k);
      if (!ly.length) { for (let i = 0; i < nx; i++) F[base + i] = 0.2; continue; }
      for (let i = 0; i < nx; i++) F[base + i] = sdf(x0 + i * H, y, z, ly);
    }
  }
  const vidx = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const cornerOff = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const o = cornerOff[c]; const v = F[id(i + o[0], j + o[1], k + o[2])]; cv[c] = v; if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const va = cv[a], vb = cv[b]; if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb); const oa = cornerOff[a], ob = cornerOff[b];
      sx += oa[0] + (ob[0] - oa[0]) * t; sy += oa[1] + (ob[1] - oa[1]) * t; sz += oa[2] + (ob[2] - oa[2]) * t; n++;
    }
    vidx[id(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + sx / n) * H, y0 + (j + sy / n) * H, z0 + (k + sz / n) * H);
  }
  const idx = [];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = F[id(i, j, k)]; const in0 = v0 < 0;
    // x-edge
    if ((F[id(i + 1, j, k)] < 0) !== in0) { const a = vidx[id(i, j - 1, k - 1)], b = vidx[id(i, j, k - 1)], c = vidx[id(i, j, k)], d = vidx[id(i, j - 1, k)]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0) { if (in0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); } }
    if ((F[id(i, j + 1, k)] < 0) !== in0) { const a = vidx[id(i - 1, j, k - 1)], b = vidx[id(i, j, k - 1)], c = vidx[id(i, j, k)], d = vidx[id(i - 1, j, k)]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0) { if (in0) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); } }
    if ((F[id(i, j, k + 1)] < 0) !== in0) { const a = vidx[id(i - 1, j - 1, k)], b = vidx[id(i, j - 1, k)], c = vidx[id(i, j, k)], d = vidx[id(i - 1, j, k)]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0) { if (in0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); } }
  }
  const nv = pos.length / 3;
  const P3 = new Float32Array(pos), N3 = new Float32Array(nv * 3);
  // project to surface + gradient normals
  const e = 0.003;
  for (let v = 0; v < nv; v++) {
    let x = P3[v * 3], y = P3[v * 3 + 1], z = P3[v * 3 + 2];
    for (let it = 0; it < 2; it++) {
      const d = sdf(x, y, z, P);
      let gx = sdf(x + e, y, z, P) - sdf(x - e, y, z, P), gy = sdf(x, y + e, z, P) - sdf(x, y - e, z, P), gz = sdf(x, y, z + e, P) - sdf(x, y, z - e, P);
      const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
      if (it === 0) { const s = clamp(d, -H, H); x -= gx * s; y -= gy * s; z -= gz * s; }
      else { N3[v * 3] = gx; N3[v * 3 + 1] = gy; N3[v * 3 + 2] = gz; }
    }
    P3[v * 3] = x; P3[v * 3 + 1] = y; P3[v * 3 + 2] = z;
  }
  // Taubin smoothing (removes surface-net ripples without shrinking), then area-weighted normals
  {
    const nb = new Array(nv); for (let v = 0; v < nv; v++) nb[v] = [];
    for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; nb[a].push(b, c); nb[b].push(a, c); nb[c].push(a, b); }
    const tmp = new Float32Array(nv * 3);
    for (let it = 0; it < 4; it++) {
      const lam = it % 2 === 0 ? 0.5 : -0.53;
      for (let v = 0; v < nv; v++) { const L = nb[v]; if (!L.length) { tmp[v * 3] = P3[v * 3]; tmp[v * 3 + 1] = P3[v * 3 + 1]; tmp[v * 3 + 2] = P3[v * 3 + 2]; continue; } let sx = 0, sy = 0, sz = 0; for (const u of L) { sx += P3[u * 3]; sy += P3[u * 3 + 1]; sz += P3[u * 3 + 2]; } const n = L.length;
        tmp[v * 3] = P3[v * 3] + lam * (sx / n - P3[v * 3]); tmp[v * 3 + 1] = P3[v * 3 + 1] + lam * (sy / n - P3[v * 3 + 1]); tmp[v * 3 + 2] = P3[v * 3 + 2] + lam * (sz / n - P3[v * 3 + 2]); }
      P3.set(tmp);
    }
    const NN = new Float32Array(nv * 3);
    for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = P3[b] - P3[a], uy = P3[b + 1] - P3[a + 1], uz = P3[b + 2] - P3[a + 2], wx = P3[c] - P3[a], wy = P3[c + 1] - P3[a + 1], wz = P3[c + 2] - P3[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      for (const q of [a, b, c]) { NN[q] += nx; NN[q + 1] += ny; NN[q + 2] += nz; } }
    CURVQ.push(() => {
      // signed mean curvature (+ = groove, - = ridge), blurred to muscle scale; drives cavity shading
      const cv = new Float32Array(nv), t2 = new Float32Array(nv);
      for (let v = 0; v < nv; v++) { const L = nb[v]; if (!L.length) continue; let sx = 0, sy = 0, sz = 0, el = 0; for (const u of L) { const dx = P3[u * 3] - P3[v * 3], dy = P3[u * 3 + 1] - P3[v * 3 + 1], dz = P3[u * 3 + 2] - P3[v * 3 + 2]; sx += dx; sy += dy; sz += dz; el += Math.hypot(dx, dy, dz); } const n = L.length; el /= n; cv[v] = (sx * N3[v * 3] + sy * N3[v * 3 + 1] + sz * N3[v * 3 + 2]) / n / (el * el + 1e-9); }
      for (let it = 0; it < 6; it++) { for (let v = 0; v < nv; v++) { const L = nb[v]; let a = cv[v] * 2, w = 2; for (const u of L) { a += cv[u]; w++; } t2[v] = a / w; } cv.set(t2); }
      for (let v = 0; v < nv; v++) cv[v] = Math.max(-1, Math.min(1, cv[v] * 0.045));
      return cv;
    });
    for (let v = 0; v < nv; v++) { const x = NN[v * 3], y = NN[v * 3 + 1], z = NN[v * 3 + 2]; const l = Math.hypot(x, y, z); if (l > 1e-12) { const gx = N3[v * 3], gy = N3[v * 3 + 1], gz = N3[v * 3 + 2]; const sg = (x * gx + y * gy + z * gz) < 0 ? -1 : 1; N3[v * 3] = sg * x / l; N3[v * 3 + 1] = sg * y / l; N3[v * 3 + 2] = sg * z / l; } }
  }
  // skin weights & masks
  const boneIndex = {}; BONES.forEach((b, i) => boneIndex[b[0]] = i);
  const SI = new Uint16Array(nv * 4), SW = new Float32Array(nv * 4), MASK = new Float32Array(nv * 4), LEG = new Float32Array(nv * 4);
  const wb = new Float32Array(BONES.length);
  const muzzle = [0, MUZ[0], MUZ[1]];
  const AO = new Float32Array(nv), FL = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    const x = P3[v * 3], y = P3[v * 3 + 1], z = P3[v * 3 + 2];
    wb.fill(0);
    for (const p of P) {
      if (p.sub) continue;
      const d = sdPrim(p, x, y, z); const sig = p.b.startsWith('f') || p.b.startsWith('h') && p.b !== 'hind' && p.b !== 'head' || p.b.startsWith('rad') || p.b.startsWith('tib') ? 0.022 : p.b === 'head' || p.b.startsWith('ear') ? 0.035 : 0.05;
      const w = Math.exp(-Math.max(d, 0) / sig) * (d < 0 ? 1 + Math.min(1, -d / 0.05) * 0.3 : 1);
      if (p.t === 2) { const r = p.r; wb[boneIndex[r.bA]] += w * (1 - r.f); wb[boneIndex[r.bB]] += w * r.f; }
      else wb[boneIndex[p.b]] += p.b.startsWith('tail') ? w * 4 : w;
    }
    // top 4
    const order = []; for (let i = 0; i < wb.length; i++) if (wb[i] > 1e-4) order.push(i);
    order.sort((a, b) => wb[b] - wb[a]);
    let tot = 0; for (let q = 0; q < 4 && q < order.length; q++) tot += wb[order[q]];
    for (let q = 0; q < 4; q++) { if (q < order.length) { SI[v * 4 + q] = order[q]; SW[v * 4 + q] = wb[order[q]] / tot; } }
    const headW = (order[0] === boneIndex.head) ? 1 : 0;
    const nxv = N3[v * 3], nyv = N3[v * 3 + 1], nzv = N3[v * 3 + 2];
    // masks: points(lower legs, mane crest, ear tips), hoof, blaze, muzzle
    let points = 0;
    if (y < 0.7) points = smoothstep(z > 0 ? 0.6 : 0.64, z > 0 ? 0.46 : 0.5, y);
    // mane crest: top surface of the neck
    if (y > 2.16) points = Math.max(points, smoothstep(2.16, 2.21, y));
    const hoof = smoothstep(0.098, 0.082, y);
    let blaze = 0;
    if (headW || (z > 1.25 && y > 1.5)) {
      // facial front: normal pointing forward/up in head direction
      const fwd = nzv * 0.746 + nyv * 0.667;
      if (fwd > 0.25 && z > 1.28) blaze = smoothstep(0.045, 0.022, Math.abs(x)) * smoothstep(0.25, 0.45, fwd) * smoothstep(1.5, 1.58, y);
    }
    const dm = Math.hypot(x - muzzle[0], y - muzzle[1], z - muzzle[2]);
    const muz = smoothstep(0.14, 0.08, dm);
    // ambient occlusion from the distance field (creases: elbow, throat, under jaw, between legs)
    let occ = 0;
    for (let q = 1; q <= 5; q++) { const h = 0.008 * q * q; const d = sdf(x + nxv * h, y + nyv * h, z + nzv * h, P); occ += Math.max(0, h - d) / h * Math.pow(0.6, q - 1); }
    AO[v] = clamp(1 - occ * 0.42, 0.35, 1);
    // hair flow direction (rest space): head -> toward muzzle, neck -> down/back, trunk -> back, legs -> down
    const wHead = headW ? 1 : 0, wLeg = smoothstep(1.02, 0.82, y) * (1 - wHead), wNeck = (1 - wHead) * (1 - wLeg) * smoothstep(0.5, 0.7, z) * smoothstep(1.2, 1.4, y);
    const wTr = Math.max(0, 1 - wHead - wLeg - wNeck);
    let fx = 0, fy = -0.746 * wHead - wLeg - 0.82 * wNeck - 0.28 * wTr, fz = 0.667 * wHead - 0.57 * wNeck - wTr;
    if (z < -0.82 && wLeg < 0.5) { const r = smoothstep(-0.82, -0.95, z); fy = fy * (1 - r) - r; fz = fz * (1 - r) + 0.2 * r; }
    let dn = fx * nxv + fy * nyv + fz * nzv; fx -= dn * nxv; fy -= dn * nyv; fz -= dn * nzv;
    let fl = Math.hypot(fx, fy, fz);
    if (fl < 0.2) { fx = 0; fy = -1; fz = 0; dn = fy * nyv; fx -= dn * nxv; fy -= dn * nyv; fz -= dn * nzv; fl = Math.hypot(fx, fy, fz) || 1; }
    FL[v * 3] = fx / fl; FL[v * 3 + 1] = fy / fl; FL[v * 3 + 2] = fz / fl;
    MASK[v * 4] = points; MASK[v * 4 + 1] = hoof; MASK[v * 4 + 2] = blaze; MASK[v * 4 + 3] = muz;
    if (y < 0.7) { const li = (z > 0 ? 0 : 2) + (x > 0 ? 0 : 1); LEG[v * 4 + li] = 1; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P3, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N3, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  g.setAttribute('aMask', new THREE.BufferAttribute(MASK, 4));
  g.setAttribute('aLeg', new THREE.BufferAttribute(LEG, 4));
  g.setAttribute('aAO', new THREE.BufferAttribute(AO, 1));
  g.setAttribute('aCurv', new THREE.BufferAttribute(CURVQ.pop()(), 1)); CURVQ.length = 0;
  g.setAttribute('aFlow', new THREE.BufferAttribute(FL, 3));
  g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.boundingSphere.radius += 0.6;
  return g;
}

// ---------------- textures ----------------
function hairDetailTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, l = 4 + Math.random() * 10, v = Math.floor(90 + Math.random() * 90);
    g.strokeStyle = `rgba(${v},${v},${v},0.55)`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 2, y + l); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function strandTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 512);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 128, w = 0.6 + Math.random() * 1.6, len = 380 + Math.random() * 132, v = Math.floor(150 + Math.random() * 105);
    const grad = g.createLinearGradient(0, 0, 0, len); grad.addColorStop(0, `rgba(${v},${v},${v},1)`); grad.addColorStop(0.85, `rgba(${v},${v},${v},0.9)`); grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.strokeStyle = grad; g.lineWidth = w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (Math.random() - 0.5) * 10, len * 0.4, x + (Math.random() - 0.5) * 16, len * 0.7, x + (Math.random() - 0.5) * 20, len); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// ---------------- coat material ----------------
const CURVQ = [];
const COAT_VERT_DECL = 'attribute float aCurv; varying float vCurv; attribute vec4 aMask; attribute vec4 aLeg; attribute float aAO; attribute vec3 aFlow; varying vec4 vMask; varying vec4 vLeg; varying vec3 vRest; varying vec3 vRestN; varying float vAO; varying vec3 vFlow;\n';
const COAT_FRAG_DECL = `varying float vCurv; uniform vec3 uRim; uniform vec3 uPoints; uniform vec3 uHoof; uniform vec3 uMuzzle; uniform vec4 uSockH; uniform float uBlaze; uniform float uDapple; uniform sampler2D uHair;
varying vec4 vMask; varying vec4 vLeg; varying vec3 vRest; varying vec3 vRestN; varying float vAO; varying vec3 vFlow; uniform float uGloss;
vec3 gFlow; float gAO;
float h3(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 perturbH(vec3 sp, vec3 sn, vec2 dH, float fd){ vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx); float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2); return normalize(abs(det) * sn - g); }
float vn3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec2 worley(vec3 p){ vec3 i = floor(p), f = fract(p); float F1 = 8.0, F2 = 8.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = vec3(h3(i + g), h3(i + g + 17.13), h3(i + g + 31.71)); vec3 r = g + o - f; float d = dot(r, r);
    if (d < F1) { F2 = F1; F1 = d; } else if (d < F2) F2 = d; }
  return sqrt(vec2(F1, F2)); }
`;
const COAT_LIGHT = `
void RE_Direct_Hair(const in IncidentLight directLight, const in GeometricContext geometry, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometry, material, reflectedLight);
  vec3 N = geometry.normal; vec3 V = geometry.viewDir; vec3 L = directLight.direction;
  vec3 T = gFlow - dot(gFlow, N) * N; float tl = length(T); T = tl > 1e-4 ? T / tl : vec3(0.0, 1.0, 0.0);
  float NoL = saturate(dot(N, L)); vec3 Hh = normalize(L + V);
  float t1 = dot(T, Hh); float s1 = sqrt(max(0.0, 1.0 - t1 * t1));
  vec3 T2 = normalize(T - N * 0.2); float t2 = dot(T2, Hh); float s2 = sqrt(max(0.0, 1.0 - t2 * t2));
  vec3 sp = vec3(pow(s1, 180.0) * 0.14) + material.diffuseColor * pow(s2, 30.0) * 1.1;
  reflectedLight.directSpecular += directLight.color * NoL * sp * uGloss * gAO;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;
function makeCoatMaterial(o, hairTex) {
  const m = new THREE.MeshPhysicalMaterial({ color: o.body, roughness: 0.56, metalness: 0.0, clearcoat: 0.06, clearcoatRoughness: 0.4, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(o.sheen || 0xffe0c0), envMapIntensity: 0.9 });
  const U = { uRim: RIM_U, uPoints: { value: new THREE.Color(o.points) }, uHoof: { value: new THREE.Color(0x24201c) }, uMuzzle: { value: new THREE.Color(o.muzzle || 0x2a2522) }, uSockH: { value: new THREE.Vector4(...o.sockH) }, uBlaze: { value: o.blaze ? 1 : 0 }, uDapple: { value: o.dapple || 0 }, uHair: { value: hairTex }, uGloss: { value: o.gloss != null ? o.gloss : 1 } };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + COAT_VERT_DECL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMask = aMask; vLeg = aLeg; vRest = position; vRestN = normal; vAO = aAO; vCurv = aCurv;')
      .replace('#include <normal_vertex>', `#include <normal_vertex>
        vec3 objFlow = aFlow;
        #ifdef USE_SKINNING
          objFlow = (skinMatrix * vec4(aFlow, 0.0)).xyz;
        #endif
        vFlow = normalize(normalMatrix * objFlow);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COAT_FRAG_DECL)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + COAT_LIGHT)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO * gAO;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bw = abs(normalize(vRestN)); bw = pow(bw, vec3(3.0)); bw /= (bw.x + bw.y + bw.z);
        vec3 rp = vRest * vec3(7.0, 5.0, 7.0);
        float hair = texture2D(uHair, rp.zy).r * bw.x + texture2D(uHair, rp.xz).r * bw.y + texture2D(uHair, rp.xy).r * bw.z;
        vec3 col = diffuseColor.rgb;
        float cav = smoothstep(0.0, 0.8, vCurv), rdg = smoothstep(0.0, 0.8, -vCurv);
        gAO = vAO * (1.0 - 0.45 * cav); gFlow = normalize(vFlow);
        if (uDapple > 0.0) {
          vec3 wp = vRest * 10.0 + vec3(vn3(vRest * 6.0), vn3(vRest * 6.0 + 5.0), vn3(vRest * 6.0 + 9.0)) * 1.1;
          vec2 F = worley(wp);
          float ring = smoothstep(0.0, 0.22, F.y - F.x);                // dark net between round dapples
          float spot = smoothstep(0.62, 0.1, F.x) * (0.55 + 0.45 * vn3(vRest * 17.0));
          float region = smoothstep(0.85, 1.15, vRest.y) * (1.0 - smoothstep(1.2, 1.45, vRest.z)); // dapples on trunk/quarters, not lower legs or face
          vec3 dark = col * 0.66, light = col * 1.08 + vec3(0.02);
          vec3 dc = mix(dark, light, clamp(spot * (0.4 + 0.6 * ring), 0.0, 1.0));
          col = mix(col * mix(0.6, 1.05, smoothstep(0.4, 1.0, vRest.y)), dc, region * uDapple);
        }
        float lowF = vn3(vRest * 3.1);
        col *= 0.9 + 0.12 * smoothstep(1.0, 1.45, vRest.y) + (lowF - 0.5) * 0.1;
        col *= mix(1.0, vAO, 0.6);
        col *= 1.0 - 0.34 * cav + 0.13 * rdg;   // grooves between muscles read darker, the bellies of the muscles catch light
        col = mix(col, uPoints, clamp(vMask.x, 0.0, 1.0));
        col = mix(col, uMuzzle, clamp(vMask.w, 0.0, 1.0) * 0.8);
        vec4 s4 = smoothstep(vec4(vRest.y) - 0.025, vec4(vRest.y) + 0.025, uSockH);
        float white = clamp(dot(vLeg, s4) + vMask.z * uBlaze, 0.0, 1.0);
        col = mix(col, vec3(0.86, 0.84, 0.80), white);
        col = mix(col, uHoof, clamp(vMask.y, 0.0, 1.0));
        col *= 0.86 + 0.28 * hair;
        diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float bf = 0.0035 * (1.0 - smoothstep(4.0, 14.0, length(vViewPosition)));
        // superficial veins: neck (jugular branches), girth/belly vein, inner forearm, legs
        vec3 vp = vRest * vec3(7.0, 3.2, 7.0) + vec3(vn3(vRest * 5.0)) * 0.8;
        float rid = 1.0 - abs(2.0 * vn3(vp) - 1.0); float rid2 = 1.0 - abs(2.0 * vn3(vp * 2.1 + 3.7) - 1.0);
        float vein = smoothstep(0.86, 0.98, rid) + 0.5 * smoothstep(0.9, 0.985, rid2);
        float vm = max(max(smoothstep(0.6, 0.8, vRest.z) * smoothstep(1.2, 1.4, vRest.y) * (1.0 - smoothstep(1.15, 1.3, vRest.z)),          // neck
                    smoothstep(1.15, 0.95, vRest.y) * smoothstep(0.85, 0.95, vRest.y) * smoothstep(-0.3, 0.1, vRest.z) * (1.0 - smoothstep(0.35, 0.5, vRest.z))), // girth vein
                    smoothstep(0.95, 0.75, vRest.y) * smoothstep(0.18, 0.1, vRest.y));                                                   // legs
        float vh = vein * vm * (1.0 - smoothstep(3.0, 9.0, length(vViewPosition)));
        normal = perturbH(-vViewPosition, normal, vec2(dFdx(hair), dFdy(hair)) * bf + vec2(dFdx(vh), dFdy(vh)) * 0.0013, faceDirection);`)
      .replace('#include <output_fragment>', `
        { float fr = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.5);
          outgoingLight += uRim * fr * gAO * (0.35 + 0.65 * saturate(normal.y * 0.5 + 0.6)); }
        #include <output_fragment>`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (hair - 0.5) * 0.25 + - vMask.y * 0.3 + vMask.w * 0.2 - rdg * 0.05 + vMask.x * 0.06, 0.08, 1.0);`);
  };
  m.customProgramCacheKey = () => 'horseCoat_v4';
  return m;
}

// ---------------- hair cards (mane, forelock, tail) ----------------
function cardGeo(strips, v0 = 0, v1 = 1) { // strips: array of quads [p0 top-left, p1 top-right, p2 bottom-right, p3 bottom-left] in horse space
  const pos = [], uv = [], idx = [];
  strips.forEach((q, i) => { const b = i * 4; q.forEach(p => pos.push(...p)); uv.push(0, 1 - v0, 1, 1 - v0, 1, 1 - v1, 0, 1 - v1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function subRest(g, bone) { const r = REST[bone]; g.translate(-r[0], -r[1], -r[2]); return g; }
let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const t0 = performance.now();
  const geo = buildGeometry(0.0135);
  const geoLo = buildGeometry(0.03);
  const hairTex = hairDetailTex(), strand = strandTex();
  // mane: along crest, hanging to the right side (-x)
  const maneQuads = (z0, z1, bone, layers) => {
    const out = [];
    for (let l = 0; l < layers; l++) {
      const off = l * 0.012;
      const at = z => { const t = clamp((z - 0.58) / (1.19 - 0.58), 0, 1); return [0.01 - off, 1.58 + t * 0.47 + 0.085 - off * 0.5, z]; };
      const n = 4;
      for (let s = 0; s < n; s++) {
        const za = z0 + (z1 - z0) * s / n, zb = z0 + (z1 - z0) * (s + 1) / n; const a = at(za), b = at(zb);
        const len = 0.11 + 0.02 * Math.sin(s * 2.1 + l);
        out.push([[a[0], a[1] + 0.012, a[2]], [b[0], b[1] + 0.012, b[2]], [b[0] - 0.085 - off, b[1] - len, b[2] + 0.03], [a[0] - 0.085 - off, a[1] - len, a[2] + 0.03]]);
      }
    }
    return subRest(cardGeo(out), bone);
  };
  const mane1 = maneQuads(0.58, 0.9, 'neck1', 3), mane2 = maneQuads(0.88, 1.2, 'neck2', 3);
  const forelock = subRest(cardGeo([[[0.04, 2.1, 1.24], [-0.04, 2.1, 1.24], [-0.035, 1.95, 1.38], [0.035, 1.95, 1.38]]]), 'head');
  // tail: crossed cards per segment
  const tailSegs = [['tail1', [0, 1.50, -0.86], [0, 1.38, -0.98], 0.1, 0.16], ['tail2', [0, 1.38, -0.98], [0, 1.14, -1.05], 0.16, 0.22], ['tail3', [0, 1.14, -1.05], [0, 0.88, -1.08], 0.22, 0.27], ['tail4', [0, 0.88, -1.08], [0, 0.58, -1.1], 0.27, 0.3]];
  const tails = tailSegs.map(([b, a, c, w0, w1], ti) => {
    const q = [];
    for (const ang of [0, Math.PI / 2, Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3]) {
      const dx = Math.cos(ang), dz = Math.sin(ang) * 0.5;
      q.push([[a[0] - dx * w0 / 2, a[1], a[2] - dz * w0 / 2], [a[0] + dx * w0 / 2, a[1], a[2] + dz * w0 / 2], [c[0] + dx * w1 / 2, c[1], c[2] + dz * w1 / 2], [c[0] - dx * w1 / 2, c[1], c[2] - dz * w1 / 2]]);
    }
    return [b, subRest(cardGeo(q, ti / 4, (ti + 1) / 4), b)];
  });
  const hair = buildHairDefs();
  SHARED = { geo, geoLo, hairTex, strand, mane1, mane2, forelock, tails, hair, buildMs: performance.now() - t0, verts: geo.attributes.position.count };
  return SHARED;
}

// ---------------- strand hair: guide strands (verlet + shape memory + collisions) -> thousands of ribbon hairs ----------------
const HAIR_VS = `
attribute vec4 aG; attribute vec3 aOff; attribute float aSide; attribute vec3 aCol; attribute float aV; attribute float aNp;
uniform float uW; uniform float uPx; uniform sampler2D uGuide; uniform vec2 uGSize;
varying vec3 vT; varying vec3 vCol; varying float vV; varying vec3 vVP;
#include <fog_pars_vertex>
vec3 gp(float row, float k){ return texture2D(uGuide, vec2((k + 0.5) / uGSize.x, (row + 0.5) / uGSize.y)).xyz; }
void main(){
  float f = aV * aG.w * (aNp - 1.0); float k0 = min(floor(f), aNp - 2.0); float fr = f - k0;
  vec3 a0 = gp(aG.x, k0), a1 = gp(aG.x, k0 + 1.0), b0 = gp(aG.y, k0), b1 = gp(aG.y, k0 + 1.0);
  vec3 pos = mix(mix(a0, a1, fr), mix(b0, b1, fr), aG.z) + aOff * aV;
  vec3 tw = mix(a1 - a0, b1 - b0, aG.z);
  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  vec3 t = normalize(mat3(modelViewMatrix) * tw + vec3(1e-6));
  vec3 sd = cross(t, normalize(mvPosition.xyz)); float sl = length(sd); sd = sl > 1e-4 ? sd / sl : vec3(1.0, 0.0, 0.0);
  float w = max(uW * (1.0 - 0.75 * aV), uPx * -mvPosition.z);
  mvPosition.xyz += sd * aSide * w * 0.5;
  vT = t; vCol = aCol; vV = aV; vVP = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const HAIR_FS = `
uniform vec3 uColor; uniform vec3 uLightDir; uniform vec3 uLightCol; uniform vec3 uAmb; uniform vec3 uGround;
varying vec3 vT; varying vec3 vCol; varying float vV; varying vec3 vVP;
#include <fog_pars_fragment>
void main(){
  vec3 T = normalize(vT); vec3 V = normalize(-vVP); vec3 L = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
  float TL = dot(T, L); float diff = sqrt(max(0.0, 1.0 - TL * TL));
  vec3 Hh = normalize(L + V); float TH = dot(T, Hh); float s = sqrt(max(0.0, 1.0 - TH * TH));
  float TH2 = dot(T, normalize(L + V + T * 0.35)); float s2 = sqrt(max(0.0, 1.0 - TH2 * TH2));
  vec3 base = uColor * vCol;
  float occl = mix(0.45, 1.0, smoothstep(0.0, 0.35, vV));
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 amb = mix(uGround, uAmb, 0.5 + 0.5 * dot(normalize(cross(T, cross(up, T)) + up * 0.001), up));
  vec3 c = base * (amb + uLightCol * (0.25 + 0.75 * diff) * 0.85) * occl
         + uLightCol * occl * (pow(s, 110.0) * 0.14 + base * pow(s2, 22.0) * 0.55);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}`;
const HAIR_U = { uLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() }, uLightCol: { value: new THREE.Color(1.6, 1.5, 1.35) }, uAmb: { value: new THREE.Color(0.35, 0.4, 0.48) }, uGround: { value: new THREE.Color(0.16, 0.15, 0.12) }, uPx: { value: 0.0012 }, uW: { value: 0.00075 } };
const RIM_U = { value: new THREE.Color(0.2, 0.23, 0.28) };
function setLight(dir, col, amb, ground) { if (amb) RIM_U.value.copy(amb).multiplyScalar(0.32); HAIR_U.uLightDir.value.copy(dir).normalize(); if (col) HAIR_U.uLightCol.value.copy(col); if (amb) HAIR_U.uAmb.value.copy(amb); if (ground) HAIR_U.uGround.value.copy(ground); }
function setView(cam, heightPx) { HAIR_U.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, heightPx) * 0.85; }
function makeHairMaterial(color, tex, w, h) {
  const m = new THREE.ShaderMaterial({ vertexShader: HAIR_VS, fragmentShader: HAIR_FS, fog: true, side: THREE.DoubleSide,
    uniforms: Object.assign({ uColor: { value: new THREE.Color(color) }, uGuide: { value: tex }, uGSize: { value: new THREE.Vector2(w, h) } }, THREE.UniformsLib.fog, HAIR_U) });
  m.uniforms.uLightDir = HAIR_U.uLightDir; m.uniforms.uLightCol = HAIR_U.uLightCol; m.uniforms.uAmb = HAIR_U.uAmb; m.uniforms.uGround = HAIR_U.uGround; m.uniforms.uPx = HAIR_U.uPx; m.uniforms.uW = HAIR_U.uW;
  return m;
}
let RNG = 12345; const rnd = () => ((RNG = (RNG * 16807) % 2147483647) / 2147483647);
// collision spheres in rest space [x,y,z,r,bone]
function hairColliders() {
  const out = [];
  const S = NECK.S;
  for (let i = 0; i < S.length; i += 2) { const v = S[i]; const sh = Math.max(0, v[2] - v[4]); out.push([0, v[0] + v[11] * sh, v[1] + v[12] * sh, v[4] * 1.04, v[8], 'mane']); out.push([0, v[0] - v[11] * Math.max(0, v[3] - v[4]), v[1] - v[12] * Math.max(0, v[3] - v[4]), v[4] * 1.04, v[8], 'mane']); }
  for (const [t, r] of [[0.04, 0.09], [0.2, 0.1], [0.36, 0.095], [0.52, 0.08], [0.68, 0.068], [0.84, 0.066]]) { const c = hp(t, -0.01); out.push([0, c[0], c[1], r, 'head', 'fore']); if (t < 0.25) out.push([0, c[0], c[1], r, 'head', 'mane']); }
  for (const s of [1, -1]) { out.push([s * 0.11, 1.33, -0.80, 0.17, 'hind', 'tail'], [s * 0.15, 1.02, -0.74, 0.13, 'fem' + (s > 0 ? 'L' : 'R'), 'tail'], [s * 0.17, 0.74, -0.71, 0.075, 'tib' + (s > 0 ? 'L' : 'R'), 'tail']); }
  out.push([0, 1.42, -0.83, 0.13, 'hind', 'tail'], [0, 1.18, -0.86, 0.12, 'hind', 'tail']);
  return out;
}
function settle(G, cols, steps, grav) { // drape guides in rest space under gravity
  for (let it = 0; it < steps; it++) for (const g of G) {
    const n = g.np;
    for (let k = 1; k < n; k++) { const i = k * 3; const vx = (g.p[i] - g.q[i]) * 0.9, vy = (g.p[i + 1] - g.q[i + 1]) * 0.9, vz = (g.p[i + 2] - g.q[i + 2]) * 0.9; g.q[i] = g.p[i]; g.q[i + 1] = g.p[i + 1]; g.q[i + 2] = g.p[i + 2]; g.p[i] += vx + grav[0]; g.p[i + 1] += vy + grav[1]; g.p[i + 2] += vz + grav[2]; }
    for (let k = 1; k < n; k++) {
      const i = k * 3, j = i - 3; let dx = g.p[i] - g.p[j], dy = g.p[i + 1] - g.p[j + 1], dz = g.p[i + 2] - g.p[j + 2]; const d = Math.hypot(dx, dy, dz) || 1e-6; const f = g.L / d;
      g.p[i] = g.p[j] + dx * f; g.p[i + 1] = g.p[j + 1] + dy * f; g.p[i + 2] = g.p[j + 2] + dz * f;
      for (const c of cols) { const ex = g.p[i] - c[0], ey = g.p[i + 1] - c[1], ez = g.p[i + 2] - c[2]; const e = Math.hypot(ex, ey, ez); const R = c[3] + 0.006; if (e < R && e > 1e-6) { const m = R / e; g.p[i] = c[0] + ex * m; g.p[i + 1] = c[1] + ey * m; g.p[i + 2] = c[2] + ez * m; } }
    }
  }
}
function buildHairDefs() {
  RNG = 777;
  const cols = hairColliders();
  const mk = (root, dir, len, np, bone, stiff) => { const g = { np, L: len / (np - 1), bone, stiff, p: new Float32Array(np * 3), q: null }; for (let k = 0; k < np; k++) { g.p[k * 3] = root[0] + dir[0] * g.L * k; g.p[k * 3 + 1] = root[1] + dir[1] * g.L * k; g.p[k * 3 + 2] = root[2] + dir[2] * g.L * k; } g.q = g.p.slice(); return g; };
  // mane roots along the crest (dorsal line of the neck loft)
  const S = NECK.S, crest = [];
  for (const v of S) crest.push([0, v[0] + v[11] * (v[2] - 0.006), v[1] + v[12] * (v[2] - 0.006), v[8]]);
  const acc = [0]; for (let i = 1; i < crest.length; i++) acc.push(acc[i - 1] + Math.hypot(crest[i][1] - crest[i - 1][1], crest[i][2] - crest[i - 1][2]));
  const at = (u) => { const L = acc[acc.length - 1] * u; let i = 1; while (i < acc.length - 1 && acc[i] < L) i++; const f = (L - acc[i - 1]) / (acc[i] - acc[i - 1]); const a = crest[i - 1], b = crest[i]; return [0, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, f < 0.5 ? a[3] : b[3]]; };
  const mane = [];
  for (let i = 0; i < 30; i++) { const u = 0.1 + 0.86 * i / 29; const r = at(u); const len = 0.12 + 0.05 * Math.sin(u * 3.0) + rnd() * 0.02; mane.push(mk(r, [-0.75, 0.25, -0.1], len, 6, r[3] === 'head' ? 'neck2' : r[3], [1, 0.6, 0.45, 0.36, 0.3, 0.26])); }
  settle(mane, cols.filter(c => c[5] === 'mane'), 260, [-0.00002, -0.00009, 0]);
  const fore = [];
  for (let i = 0; i < 6; i++) { const x = -0.03 + 0.06 * i / 5; const r = hp(-0.02, 0.09); fore.push(mk([x, r[0] + 0.01, r[1] - 0.01], [x * 0.5, 0.2, 1], 0.15 + rnd() * 0.03, 5, 'head', [1, 0.35, 0.2, 0.12, 0.08])); }
  settle(fore, cols.filter(c => c[5] === 'fore'), 200, [0, -0.00009, 0.00001]);
  const tail = [];
  for (let i = 0; i < 30; i++) {
    const u = 0.3 + 0.7 * rnd(); const ang = (rnd() * 1.1 - 0.55) * Math.PI; // around the dock, mostly back/sides
    const a = [1.55, -0.83], b = [1.22, -1.035]; const y = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u; const rr = 0.05 - 0.015 * u;
    const ny = 0.53, nz = -0.85; // dock rear normal (y,z)
    const root = [Math.sin(ang) * rr, y + ny * Math.cos(ang) * rr, z + nz * Math.cos(ang) * rr];
    tail.push(mk(root, [Math.sin(ang) * 0.2, -0.6, -0.5], 0.72 + 0.25 * u + rnd() * 0.08, 10, u < 0.5 ? 'tail1' : 'tail2', [1, 0.2, 0.09, 0.05, 0.03, 0.02, 0.014, 0.01, 0.008, 0.006]));
  }
  settle(tail, cols.filter(c => c[5] === 'tail'), 420, [0, -0.0003, -0.00001]);
  // render strands: interpolate neighbouring guides with clumping noise
  const strands = (G, count, spread, neighbor) => { const out = []; for (let i = 0; i < count; i++) { const a = Math.floor(rnd() * G.length); const b = neighbor(a); out.push({ a, b, t: rnd(), off: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5].map(v => v * spread), ls: 0.72 + rnd() * 0.3, col: 0.72 + rnd() * 0.5 }); } return out; };
  const near = (G) => (a) => { let best = a, bd = 1e9; for (let j = 0; j < G.length; j++) { if (j === a) continue; const d = Math.hypot(G[j].p[0] - G[a].p[0], G[j].p[1] - G[a].p[1], G[j].p[2] - G[a].p[2]) + rnd() * 0.02; if (d < bd) { bd = d; best = j; } } return best; };
  const groups = [
    { name: 'mane', G: mane, R: strands(mane, 1100, 0.022, near(mane)) },
    { name: 'fore', G: fore, R: strands(fore, 180, 0.02, near(fore)) },
    { name: 'tail', G: tail, R: strands(tail, 2600, 0.16, near(tail)) }];
  for (const gr of groups) {
    for (const g of gr.G) { const r = REST[g.bone]; g.loc = new Float32Array(g.np * 3); for (let k = 0; k < g.np; k++) { g.loc[k * 3] = g.p[k * 3] - r[0]; g.loc[k * 3 + 1] = g.p[k * 3 + 1] - r[1]; g.loc[k * 3 + 2] = g.p[k * 3 + 2] - r[2]; } }
  }
  let row = 0; const W = Math.max(...groups.map(g => g.G[0].np));
  for (const gr of groups) {
    const np = gr.G[0].np, nS = gr.R.length; gr.np = np; gr.row0 = row; row += gr.G.length;
    const nv = nS * np * 2;
    const side = new Float32Array(nv), vv = new Float32Array(nv), col = new Float32Array(nv * 3), G4 = new Float32Array(nv * 4), off = new Float32Array(nv * 3), npA = new Float32Array(nv).fill(np), idx = [];
    gr.R.forEach((s, si) => { const c1 = 0.97 + 0.03 * rnd(), c2 = 0.94 + 0.06 * rnd(); for (let k = 0; k < np; k++) { const b = (si * np + k) * 2; side[b] = -1; side[b + 1] = 1; vv[b] = vv[b + 1] = k / (np - 1);
      for (const q of [b, b + 1]) { col[q * 3] = s.col; col[q * 3 + 1] = s.col * c1; col[q * 3 + 2] = s.col * c2; G4[q * 4] = gr.row0 + s.a; G4[q * 4 + 1] = gr.row0 + s.b; G4[q * 4 + 2] = s.t; G4[q * 4 + 3] = s.ls; off[q * 3] = s.off[0]; off[q * 3 + 1] = s.off[1]; off[q * 3 + 2] = s.off[2]; }
      if (k < np - 1) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } });
    gr.attrs = { aSide: new THREE.BufferAttribute(side, 1), aV: new THREE.BufferAttribute(vv, 1), aCol: new THREE.BufferAttribute(col, 3), aG: new THREE.BufferAttribute(G4, 4), aOff: new THREE.BufferAttribute(off, 3), aNp: new THREE.BufferAttribute(npA, 1), position: new THREE.BufferAttribute(new Float32Array(nv * 3), 3) };
    gr.index = (nv > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  }
  return { groups, cols, texW: W, texH: row };
}
function createHair(H, color) {
  const D = SHARED.hair;
  const data = new Float32Array(D.texW * D.texH * 4); const tex = new THREE.DataTexture(data, D.texW, D.texH, THREE.RGBAFormat, THREE.FloatType); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const mat = makeHairMaterial(color, tex, D.texW, D.texH);
  const hair = { mat, tex, data, groups: [], cols: D.cols.map(c => ({ c, w: new THREE.Vector3() })), init: false, last: new THREE.Vector3(), t: 0 };
  for (const gr of D.groups) {
    const geo = new THREE.BufferGeometry();
    for (const k in gr.attrs) geo.setAttribute(k, gr.attrs[k]);
    geo.setIndex(gr.index);
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.updateMatrixWorld = function () { this.matrixWorld.identity(); };
    H.root.add(mesh);
    const guides = gr.G.map(g => ({ g, p: new Float32Array(g.np * 3), q: new Float32Array(g.np * 3), w: new Float32Array(g.np * 3) }));
    hair.groups.push({ gr, geo, mesh, guides, count: gr.R.length });
  }
  return hair;
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();
function stepHair(H, dt) {
  const hair = H.hair; if (!hair) return;
  dt = Math.min(Math.max(dt, 1e-4), 1 / 30);
  H.root.updateMatrixWorld(true);
  const B = H.bones; const rp = H.root.position;
  const jump = !hair.init || hair.last.distanceTo(rp) > 3;
  const spd = hair.init ? hair.last.distanceTo(rp) / dt : 0; hair.last.copy(rp); hair.t += dt;
  for (const c of hair.cols) { const r = REST[c.c[4]]; c.w.set(c.c[0] - r[0], c.c[1] - r[1], c.c[2] - r[2]).applyMatrix4(B[c.c[4]].matrixWorld); }
  const sub = dt > 1 / 45 ? 2 : 1, h = dt / sub, g2 = -9.8 * h * h, dragK = { mane: 0.45, fore: 0.8, tail: 0.75 };
  for (const G of hair.groups) {
    const cd = Math.exp(-dragK[G.gr.name] * h), flut = G.gr.name === 'tail' ? 0.5 : 1.4, gname = G.gr.name === 'fore' ? 'fore' : G.gr.name, cols = G.cols || (G.cols = hair.cols.filter(c => c.c[5] === gname));
    for (const gd of G.guides) {
      const g = gd.g, n = g.np, mw = B[g.bone].matrixWorld.elements;
      for (let k = 0; k < n; k++) { const x = g.loc[k * 3], y = g.loc[k * 3 + 1], z = g.loc[k * 3 + 2]; gd.w[k * 3] = mw[0] * x + mw[4] * y + mw[8] * z + mw[12]; gd.w[k * 3 + 1] = mw[1] * x + mw[5] * y + mw[9] * z + mw[13]; gd.w[k * 3 + 2] = mw[2] * x + mw[6] * y + mw[10] * z + mw[14]; }
      if (jump) { gd.p.set(gd.w); gd.q.set(gd.w); continue; }
      for (let s = 0; s < sub; s++) {
        gd.p[0] = gd.w[0]; gd.p[1] = gd.w[1]; gd.p[2] = gd.w[2];
        for (let k = 1; k < n; k++) {
          const i = k * 3; const vx = (gd.p[i] - gd.q[i]) * cd, vy = (gd.p[i + 1] - gd.q[i + 1]) * cd, vz = (gd.p[i + 2] - gd.q[i + 2]) * cd;
          gd.q[i] = gd.p[i]; gd.q[i + 1] = gd.p[i + 1]; gd.q[i + 2] = gd.p[i + 2];
          const fl = Math.min(spd, 18) * flut * h * h * 0.5 * Math.sin(hair.t * (23 + k * 3.1) + i * 1.7 + gd.w[2] * 9.0) * (k / n);
          gd.p[i] += vx + fl * 0.6; gd.p[i + 1] += vy + g2 + fl; gd.p[i + 2] += vz;
          const sk = 1 - Math.pow(1 - g.stiff[k], h * 60);
          gd.p[i] += (gd.w[i] - gd.p[i]) * sk; gd.p[i + 1] += (gd.w[i + 1] - gd.p[i + 1]) * sk; gd.p[i + 2] += (gd.w[i + 2] - gd.p[i + 2]) * sk;
        }
        for (let k = 1; k < n; k++) {
          const i = k * 3, j = i - 3; let dx = gd.p[i] - gd.p[j], dy = gd.p[i + 1] - gd.p[j + 1], dz = gd.p[i + 2] - gd.p[j + 2]; const d = Math.hypot(dx, dy, dz) || 1e-6; const f = g.L / d;
          const nx = gd.p[j] + dx * f, ny = gd.p[j + 1] + dy * f, nz = gd.p[j + 2] + dz * f;
          gd.q[i] += (nx - gd.p[i]) * 0.9; gd.q[i + 1] += (ny - gd.p[i + 1]) * 0.9; gd.q[i + 2] += (nz - gd.p[i + 2]) * 0.9; // DFTL velocity correction
          gd.p[i] = nx; gd.p[i + 1] = ny; gd.p[i + 2] = nz;
          for (const c of cols) { const ex = gd.p[i] - c.w.x, ey = gd.p[i + 1] - c.w.y, ez = gd.p[i + 2] - c.w.z; const R = c.c[3] + 0.005; const e2 = ex * ex + ey * ey + ez * ez; if (e2 < R * R && e2 > 1e-10) { const m = R / Math.sqrt(e2); gd.p[i] = c.w.x + ex * m; gd.p[i + 1] = c.w.y + ey * m; gd.p[i + 2] = c.w.z + ez * m; } }
        }
      }
    }
    // upload guide points; strands are interpolated on the GPU
    const W = SHARED.hair.texW, D = hair.data;
    G.guides.forEach((gd, gi) => { const r = (G.gr.row0 + gi) * W * 4; for (let k = 0; k < gd.g.np; k++) { D[r + k * 4] = gd.p[k * 3]; D[r + k * 4 + 1] = gd.p[k * 3 + 1]; D[r + k * 4 + 2] = gd.p[k * 3 + 2]; D[r + k * 4 + 3] = 1; } });
    G.geo.setDrawRange(0, G.count * (G.gr.np - 1) * 6);
  }
  hair.tex.needsUpdate = true;
  hair.init = true;
}
function disposeHair(H) { if (!H.hair) return; for (const G of H.hair.groups) G.geo.dispose(); H.hair.mat.dispose(); H.hair.tex.dispose(); }

// ---------------- create a horse ----------------
function create(o) {
  const S = shared();
  const root = new THREE.Group();
  const bodyG = new THREE.Group(); bodyG.position.set(0, 1.3, 0.1); root.add(bodyG);
  const inner = new THREE.Group(); inner.position.set(0, -1.3, -0.1); bodyG.add(inner);
  const coat = makeCoatMaterial(o, S.hairTex);
  const mesh = new THREE.SkinnedMesh(S.geo, coat); mesh.castShadow = true; mesh.receiveShadow = true;
  inner.add(mesh);
  const bones = {}; const list = [];
  for (const [name, parent, p] of BONES) {
    const b = new THREE.Bone(); b.name = name;
    if (parent) { const pp = REST[parent]; b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]); bones[parent].add(b); }
    else { b.position.set(p[0], p[1], p[2]); mesh.add(b); }
    bones[name] = b; list.push(b);
  }
  root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(list); mesh.bind(skel);
  const meshLo = new THREE.SkinnedMesh(S.geoLo, coat); meshLo.castShadow = true; meshLo.visible = false; inner.add(meshLo); meshLo.bind(skel);
  // hair cards
  const hairM = null;
  // eyes
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x0c0806, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
  const eyeG = new THREE.SphereGeometry(0.021, 16, 12);
  for (const s of [1, -1]) { const e = new THREE.Mesh(eyeG, eyeM); const h = REST.head; e.position.set(s * (EYE[0] - 0.011), EYE[1] - h[1], EYE[2] - h[2]); bones.head.add(e); }
  // bit/mouth anchor
  const mouth = new THREE.Object3D(); const mp = hp(0.86, -0.05); mouth.position.set(0, mp[0] - REST.head[1], mp[1] - REST.head[2]); bones.head.add(mouth);
  const H = { root, bodyG, inner, mesh, meshLo, bones, coat, hairM, mouth, idleT: Math.random() * 10, bobY: 0, pitch: 0,
    legs: [{ n: 'L', fore: false, off: 0.0 }, { n: 'R', fore: false, off: 0.1 }, { n: 'L', fore: true, off: 0.32 }, { n: 'R', fore: true, off: 0.43 }],
    groundY: 0 };
  H.hair = createHair(H, o.mane);
  return H;
}

// ---------------- gait (keyframes from gallop kinematics) ----------------
// absolute segment pitch deltas (rad, + = distal end swings backward) at leg phase 0,1/8..7/8 ; 0 = hoof touchdown
const FORE = [
  [-0.62, -0.62, -0.60, -0.35], [0.00, 0.02, 0.05, -0.62], [0.62, 0.66, 0.80, 0.50], [0.45, 0.25, 1.75, 2.30],
  [0.05, -0.55, 1.45, 1.90], [-0.35, -1.05, 0.35, 0.70], [-0.60, -0.95, -0.45, -0.20], [-0.68, -0.75, -0.70, -0.50]];
const HIND = [
  [-0.45, -0.50, -0.45, -0.35], [0.05, 0.00, 0.00, -0.60], [0.50, 0.60, 0.70, 0.40], [0.45, 0.75, 1.30, 1.50],
  [0.10, 0.35, 1.00, 1.20], [-0.35, -0.15, 0.45, 0.55], [-0.55, -0.55, -0.10, 0.00], [-0.55, -0.65, -0.45, -0.35]];
function cr(p0, p1, p2, p3, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
const _out = [0, 0, 0, 0];
// keyframes -> dense periodic tables, low-passed so joint velocity AND acceleration are continuous (no robotic kinks at the keys)
const GN = 128;
function gaitTable(K) {
  const T = new Float32Array(GN * 4), tmp = new Float32Array(GN);
  const ker = [], SIG = 2.2; let ks = 0; for (let k = -6; k <= 6; k++) { const w = Math.exp(-k * k / (2 * SIG * SIG)); ker.push(w); ks += w; }
  for (let j = 0; j < 4; j++) {
    for (let n = 0; n < GN; n++) { const f = n / GN * 8, i = Math.floor(f) % 8, t = f - Math.floor(f); tmp[n] = cr(K[(i + 7) % 8][j], K[i][j], K[(i + 1) % 8][j], K[(i + 2) % 8][j], t); }
    for (let n = 0; n < GN; n++) { let a = 0; for (let k = -6; k <= 6; k++) a += tmp[(n + k + GN) % GN] * ker[k + 6]; T[n * 4 + j] = a / ks; }
  }
  return T;
}
let TFORE = null, THIND = null;
function sample(fore, ph) {
  if (!TFORE) { TFORE = gaitTable(FORE); THIND = gaitTable(HIND); }
  const T = fore ? TFORE : THIND; const f = ph * GN, i0 = Math.floor(f) % GN, i1 = (i0 + 1) % GN, t = f - Math.floor(f);
  for (let j = 0; j < 4; j++) _out[j] = T[i0 * 4 + j] + (T[i1 * 4 + j] - T[i0 * 4 + j]) * t;
  return _out;
}
// smooth stance window (1 in stance, 0 in swing) for ground contact
function stanceW(ph) { const e = 0.035; if (ph < 0.25 - e) return ph < e ? 0.5 + 0.5 * ph / e : 1; if (ph < 0.25 + e) return 0.5 - 0.5 * (ph - 0.25) / e; return ph > 1 - e ? 0.5 * (ph - (1 - e)) / e : 0; }
// ground-contact height as a periodic function of (speed amplitude, stride phase): computed once, then looked up.
// (deterministic and frame-rate independent: no per-frame snapping when a hoof lands or leaves)
const GA = 11, GP = 96; let GTAB = null;
function buildGroundTable(H) {
  const tab = new Float32Array(GA * GP), B = H.bones, rootY = H.root.position.y;
  for (let ai = 0; ai < GA; ai++) {
    const a = ai / (GA - 1), raw = new Float32Array(GP), has = new Uint8Array(GP), low = new Float32Array(GP);
    for (let pi = 0; pi < GP; pi++) {
      const g = pi / GP; poseGait(H, g, a, 0); H.bodyG.position.y = 1.3; H.root.updateMatrixWorld(true);
      let num = 0, den = 0, mn = 1e9;
      for (const L of H.legs) { const toe = B[(L.fore ? 'ftoe' : 'htoe') + L.n].getWorldPosition(_v).y - rootY; const w = a < 0.05 ? 1 : stanceW(L.ph); mn = Math.min(mn, toe); num += w * toe; den += w; }
      low[pi] = -mn; if (den > 0.3) { raw[pi] = -mn; has[pi] = 1; }
    }
    // aerial phase: bridge the gap with a ballistic arc (never letting a hoof dip below the ground)
    const bridge = new Float32Array(GP);
    for (let pi = 0; pi < GP; pi++) if (!has[pi]) {
      let l = pi, r = pi, nl = 0, nr = 0; while (!has[(l + GP) % GP] && nl < GP) { l--; nl++; } while (!has[r % GP] && nr < GP) { r++; nr++; }
      const u = nl / (nl + nr), span = (nl + nr) / GP; const hgt = 9.8 * Math.pow(span * 0.45, 2) / 8 * a;
      bridge[pi] = Math.max(low[pi], raw[(l + GP) % GP] * (1 - u) + raw[r % GP] * u + 4 * u * (1 - u) * hgt);
    }
    for (let pi = 0; pi < GP; pi++) if (!has[pi]) raw[pi] = bridge[pi];
    // smooth upper envelope: the trunk follows a gentle curve; a hoof may hover for an instant at touchdown, but never sinks in and the body never jolts
    const gauss = (src, sig) => { const o = new Float32Array(GP), K = Math.ceil(sig * 3); for (let pi = 0; pi < GP; pi++) { let acc = 0, ws = 0; for (let k = -K; k <= K; k++) { const w = Math.exp(-k * k / (2 * sig * sig)); acc += src[(pi + k + GP) % GP] * w; ws += w; } o[pi] = acc / ws; } return o; };
    let e = raw.slice();
    for (let it = 0; it < 6; it++) { e = gauss(e, 4); for (let pi = 0; pi < GP; pi++) e[pi] = Math.max(e[pi], raw[pi] - 0.008); }
    e = gauss(e, 1.6);
    for (let pi = 0; pi < GP; pi++) tab[ai * GP + pi] = e[pi];
  }
  return tab;
}
function groundLookup(a, g) {
  const fa = a * (GA - 1), a0 = Math.min(GA - 2, Math.floor(fa)), ta = fa - a0, fp = g * GP, p0 = Math.floor(fp) % GP, p1 = (p0 + 1) % GP, tp = fp - Math.floor(fp);
  const r0 = GTAB[a0 * GP + p0] + (GTAB[a0 * GP + p1] - GTAB[a0 * GP + p0]) * tp, r1 = GTAB[(a0 + 1) * GP + p0] + (GTAB[(a0 + 1) * GP + p1] - GTAB[(a0 + 1) * GP + p0]) * tp;
  return r0 + (r1 - r0) * ta;
}
// trunk + legs for a given stride phase (no time-dependent parts)
function poseGait(H, g, a, lat) {
  const B = H.bones, c = Math.cos, s = Math.sin;
  const pitch = a * 0.035 * s(TAU * (g - 0.25));
  // the back works like a bow: rounds (pelvis tucks, withers drop) as the legs gather in the air, opens out in the stretch
  const flex = c(TAU * (g - 0.9)) + 0.22 * c(2 * TAU * (g - 0.9));
  H.bodyG.rotation.x = pitch; H.pitch = pitch;
  H.bodyG.rotation.z = lat * 0.05 + a * 0.016 * s(TAU * (g - 0.15));
  H.bodyG.rotation.y = a * 0.012 * s(TAU * (g - 0.4));
  B.hind.rotation.x = -a * 0.08 * flex; B.hind.rotation.z = a * 0.03 * s(TAU * (g - 0.05));
  B.chest.rotation.x = a * 0.04 * flex; B.chest.rotation.z = -a * 0.026 * s(TAU * (g - 0.38));
  for (const L of H.legs) {
    const ph = ((g - L.off) % 1 + 1) % 1;
    const k = sample(L.fore, ph);
    const d0 = k[0] * a, d1 = k[1] * a, d2 = k[2] * a, d3 = k[3] * a;
    if (L.fore) {
      // shoulder blade glides and rotates with the reach of the limb
      const sc = B['scap' + L.n]; sc.rotation.x = d0 * 0.34 - B.chest.rotation.x; sc.position.z = (sc.userData.z0 !== undefined ? sc.userData.z0 : (sc.userData.z0 = sc.position.z)) - d0 * 0.03; sc.position.y = (sc.userData.y0 !== undefined ? sc.userData.y0 : (sc.userData.y0 = sc.position.y)) + Math.abs(d0) * 0.012;
      B['hum' + L.n].rotation.x = d0 - d0 * 0.34; B['rad' + L.n].rotation.x = d1 - d0; B['fcan' + L.n].rotation.x = d2 - d1; B['fpas' + L.n].rotation.x = d3 - d2;
    } else {
      B['fem' + L.n].rotation.x = d0 - B.hind.rotation.x; B['tib' + L.n].rotation.x = d1 - d0; B['hcan' + L.n].rotation.x = d2 - d1; B['hpas' + L.n].rotation.x = d3 - d2;
    }
    L.ph = ph;
  }
}
const _v = new THREE.Vector3();
function anim(H, g, amp, dt, lat) {
  H.idleT += dt;
  const a = clamp(amp, 0, 1), B = H.bones, idle = 1 - a;
  const c = Math.cos, s = Math.sin;
  if (!GTAB) GTAB = buildGroundTable(H);
  poseGait(H, g, a, lat);
  H.bodyG.rotation.x += idle * 0.01 * s(H.idleT * 0.5); H.pitch = H.bodyG.rotation.x;
  // breathing at rest
  const br = idle * 0.012 * s(H.idleT * 1.6); B.chest.scale.set(1 + br, 1 + br * 0.6, 1);
  // idle weight shift: rest one hind leg
  if (a < 0.12) { const rest = (1 - a / 0.12) * (0.5 + 0.5 * s(H.idleT * 0.13)); B.hcanR.rotation.x += rest * 0.25; B.hpasR.rotation.x += rest * 0.35; B.tibR.rotation.x -= rest * 0.06; }
  // neck/head pendulum: neck retracts from leading-fore contact into early aerial, protracts late aerial
  const nk = -0.075 * c(TAU * (g - 0.72)) * a;
  B.neck1.rotation.x = a * 0.22 + nk + idle * (0.04 * s(H.idleT * 0.31) - 0.02);
  B.neck2.rotation.x = a * 0.12 + nk * 0.6;
  B.head.rotation.x = -a * 0.18 - nk * 0.9 + idle * 0.05 * s(H.idleT * 0.73);
  B.neck1.rotation.y = idle * 0.15 * s(H.idleT * 0.21) + lat * 0.06; B.neck2.rotation.y = idle * 0.1 * s(H.idleT * 0.27);
  // ears: forward when calm, back when racing; occasional twitch
  const tw = Math.pow(Math.max(0, s(H.idleT * 1.7)), 12);
  B.earL.rotation.x = -0.15 - a * 0.55; B.earR.rotation.x = -0.15 - a * 0.5;
  B.earL.rotation.z = -tw * 0.4; B.earR.rotation.z = tw * 0.25 * s(H.idleT * 0.9);
  // tail: lifts and streams at speed, swishes at rest
  const sw = idle * 0.25 * s(H.idleT * 1.3) + a * 0.06 * s(TAU * g);
  B.tail1.rotation.x = a * 0.14 + 0.05 * s(TAU * (g + 0.2)) * a; B.tail1.rotation.z = sw;
  B.tail2.rotation.x = a * 0.15 + 0.08 * s(TAU * (g - 0.1)) * a; B.tail2.rotation.z = sw * 0.8;
  B.tail3.rotation.x = a * 0.1 + 0.1 * s(TAU * (g - 0.2)) * a; B.tail3.rotation.z = sw * 0.6;
  B.tail4.rotation.x = a * 0.05 + 0.12 * s(TAU * (g - 0.3)) * a; B.tail4.rotation.z = sw * 0.5;
  // ground contact from the precomputed table; at a standstill use the live hoof heights
  let gy = groundLookup(a, ((g % 1) + 1) % 1);
  if (a < 0.15) {
    H.bodyG.position.y = 1.3; H.root.updateMatrixWorld(true); const rootY = H.root.position.y; let mn = 1e9;
    for (const L of H.legs) mn = Math.min(mn, B[(L.fore ? 'ftoe' : 'htoe') + L.n].getWorldPosition(_v).y - rootY);
    const k = a / 0.15; gy = -mn * (1 - k) + gy * k;
  }
  H.groundY = gy; H.bodyG.position.y = 1.3 + gy; H.bobY = gy;
  if (dt > 0) stepHair(H, dt);
}
function setLOD(H, hi, hairFrac) { H.mesh.visible = hi; H.meshLo.visible = !hi; const f = hairFrac != null ? hairFrac : hi ? 1 : 0.14; if (H.hair) for (const G of H.hair.groups) G.count = Math.max(8, Math.ceil(G.gr.R.length * f)); }
function setCoat(H, o) {
  const U = H.coat.userData.U; H.coat.color.set(o.body); U.uPoints.value.set(o.points); U.uSockH.value.set(...o.sockH); U.uBlaze.value = o.blaze ? 1 : 0; U.uDapple.value = o.dapple || 0; if (H.hair) H.hair.mat.uniforms.uColor.value.set(o.mane);
}
window.HorseKit = { create, anim, setCoat, setLOD, shared, REST, step: stepHair, setLight, setView, dispose: disposeHair };
})();
