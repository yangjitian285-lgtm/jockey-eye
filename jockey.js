/* JockeyKit: skinned jockey built from the MakeHuman base mesh (CC0), racing silks / helmet / goggles / breeches / boots by region */
(function () {
'use strict';
let SH = null;
function dec(b64, T) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new T(u.buffer); }
function shared() {
  if (SH) return SH;
  const D = window.JOCKEY_DATA;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(dec(D.pos, Float32Array), 3));
  const n8 = dec(D.nrm, Int8Array), nf = new Float32Array(n8.length); for (let i = 0; i < n8.length; i++) nf[i] = n8[i] / 127; g.setAttribute('normal', new THREE.BufferAttribute(nf, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(dec(D.si, Uint8Array), 4));
  const w8 = dec(D.sw, Uint8Array), wf = new Float32Array(w8.length); for (let i = 0; i < w8.length; i++) wf[i] = w8[i] / 255; g.setAttribute('skinWeight', new THREE.BufferAttribute(wf, 4));
  const r8 = dec(D.reg, Uint8Array), rf = new Float32Array(r8.length); for (let i = 0; i < r8.length; i++) rf[i] = r8[i]; g.setAttribute('aReg', new THREE.BufferAttribute(rf, 1));
  g.setIndex(new THREE.BufferAttribute(dec(D.idx, Uint16Array), 1));
  let geo = g;
  const uvOf = new Float32Array(g.attributes.position.count * 2); // one uv per vertex, for the distant rider
  if (D.uv) { // the texture has seams: split only the vertices on them, so the rest stay shared
    const u16 = dec(D.uv, Uint16Array), src = g.index.array, seen = new Map(), from = [], uf = [], ix = new Uint16Array(src.length);
    for (let c = 0; c < src.length; c++) {
      const v = src[c], a = u16[c * 2], b = u16[c * 2 + 1], key = (v * 65536 + a) * 65536 + b; let k = seen.get(key);
      if (k === undefined) { k = from.length; seen.set(key, k); from.push(v); uf.push(a / 65535, b / 65535); uvOf[v * 2] = a / 65535; uvOf[v * 2 + 1] = b / 65535; }
      ix[c] = k;
    }
    geo = new THREE.BufferGeometry();
    for (const k in g.attributes) { const at = g.attributes[k], n = at.itemSize, out = new at.array.constructor(from.length * n); from.forEach((v, i) => { for (let j = 0; j < n; j++) out[i * n + j] = at.array[v * n + j]; }); geo.setAttribute(k, new THREE.BufferAttribute(out, n)); }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uf, 2)); geo.setIndex(new THREE.BufferAttribute(from.length > 65535 ? Uint32Array.from(ix) : ix, 1));
  }
  geo.computeBoundingSphere(); geo.boundingSphere.radius += 0.4;
  let skin = null;
  if (D.uv && window.JOCKEY_SKIN) { const img = new Image(); skin = new THREE.Texture(img); img.onload = () => { skin.needsUpdate = true; }; img.src = window.JOCKEY_SKIN; skin.encoding = THREE.sRGBEncoding; skin.anisotropy = 4; }
  // first person: arms and gloves only, so the hidden body around the lens is never drawn
  const arm = new THREE.BufferGeometry(), rg = geo.attributes.aReg.array, all = geo.index ? geo.index.array : null, keep = [], isArm = i => rg[i] === 2 || rg[i] === 8;
  if (all) { for (let t = 0; t < all.length; t += 3) if (isArm(all[t]) && isArm(all[t + 1]) && isArm(all[t + 2])) keep.push(all[t], all[t + 1], all[t + 2]); for (const k in geo.attributes) arm.setAttribute(k, geo.attributes[k]); arm.setIndex(keep); arm.boundingSphere = geo.boundingSphere; }
  SH = { geo, arm: all ? arm : null, D, skin, base: g, uvOf };
  return SH;
}
const PAT = { solid: 0, hoops: 1, stripes: 2, sash: 3, cross: 4, dots: 5, halves: 6 };
function makeMat(silk, capCol) {
  const SK = shared().skin;
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0, sheen: 0.55, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffffff), clearcoat: 0.0, side: THREE.DoubleSide });
  if (SK) m.map = SK;
  const U = { uMain: { value: new THREE.Color(silk.main) }, uSub: { value: new THREE.Color(silk.sub) }, uSleeve: { value: new THREE.Color(silk.sleeve) }, uCap: { value: new THREE.Color(capCol) }, uPat: { value: PAT[silk.pattern] || 0 }, uHideHead: { value: 0 }, uMeshHead: { value: 0 } };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aReg; varying float vReg; varying vec3 vP; varying float vArm; varying vec3 vR0, vR1, vR2; uniform float uHideHead;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vReg = aReg; vR0 = vec3(equal(vec3(aReg), vec3(0., 1., 2.))); vR1 = vec3(equal(vec3(aReg), vec3(3., 4., 5.))); vR2 = vec3(equal(vec3(aReg), vec3(6., 7., 8.))); vP = position; vArm = (aReg > 1.5 && aReg < 2.5) || aReg > 7.5 && aReg < 8.5 ? 1.0 : 0.0;
if (uHideHead > 0.5 && aReg > 1.5 && aReg < 2.5) {
  // first-person arms: slimmer forearm, and the upper arm is re-laid so the sleeve runs off the bottom of the view
  // instead of ending in an open cuff or a cut-off shoulder in front of the lens
  float sd = position.x < 0.0 ? -1.0 : 1.0;
  vec3 S = vec3(0.1593 * sd, 2.0334, 0.3688), E = vec3(0.2071 * sd, 1.9139, 0.5426), W = vec3(0.1165 * sd, 1.8232, 0.7153);
  vec3 fa = W - E, ua = E - S;
  float t = dot(position - E, fa) / dot(fa, fa), tu = clamp(dot(position - S, ua) / dot(ua, ua), -0.4, 1.0);
  vec3 pf = E + fa * t; pf += (position - pf) * 0.80;
  vec3 dn = normalize(vec3(0.50 * sd, 1.70, 0.18) - E), ru = position - (S + ua * tu); ru -= dn * dot(ru, dn);
  vec3 pu = E + dn * (1.0 - tu) * 0.42 + ru * 0.80;
  transformed = mix(pu, pf, smoothstep(-0.30, 0.22, t));
}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uMain; uniform vec3 uSub; uniform vec3 uSleeve; uniform vec3 uCap; uniform float uPat; uniform float uHideHead; uniform float uMeshHead; varying float vReg; varying vec3 vP; varying float vArm; varying vec3 vR0, vR1, vR2;
float jh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float jn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(jh(i), jh(i + vec3(1,0,0)), f.x), mix(jh(i + vec3(0,1,0)), jh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(jh(i + vec3(0,0,1)), jh(i + vec3(1,0,1)), f.x), mix(jh(i + vec3(0,1,1)), jh(i + vec3(1,1,1)), f.x), f.y), f.z); }
// cloth height field: soft folds (silks flap, breeches crease at hip and knee)
float clothH(vec3 p, int R){
  if (R == 1) return 0.55 * sin(p.z * 34.0 + jn(p * 9.0) * 4.0) * (0.6 + 0.4 * jn(p * 5.0)) + 0.25 * jn(p * 40.0);
  if (R == 2) return 0.6 * sin(p.y * 42.0 + p.x * 20.0 + jn(p * 8.0) * 3.0) + 0.2 * jn(p * 45.0);
  if (R == 5) return 0.45 * sin(p.y * 30.0 + jn(p * 7.0) * 5.0) * jn(p * 4.0) + 0.15 * jn(p * 60.0);
  if (R == 3) return 0.12 * jn(p * 70.0);
  return 0.0; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int R = 0; float rb = vR0.x; // the region with the largest share: interpolating the number itself would paint slivers of the regions in between
        if (vR0.y > rb) { rb = vR0.y; R = 1; } if (vR0.z > rb) { rb = vR0.z; R = 2; } if (vR1.x > rb) { rb = vR1.x; R = 3; } if (vR1.y > rb) { rb = vR1.y; R = 4; }
        if (vR1.z > rb) { rb = vR1.z; R = 5; } if (vR2.x > rb) { rb = vR2.x; R = 6; } if (vR2.y > rb) { rb = vR2.y; R = 7; } if (vR2.z > rb) { rb = vR2.z; R = 8; }
        if (uMeshHead > 0.5) { if (R == 4) R = 0; else if (R == 3) R = 9; }   // goggles are a mesh; under the helmet shell there is hair
        if (R >= 5 && R <= 7) R = vP.y < 1.606 ? 6 : vP.y < 1.642 ? 7 : 5;      // straight boot top
        float neck = dot(vP - vec3(0.0, 2.0913, 0.4509), vec3(0.0, 0.379, 0.925)); bool collar = false;
        if (R <= 1 && abs(vP.x) < 0.10 && vP.z > 0.34) { R = neck < 0.0 ? 1 : 0; collar = R == 1 && neck > -0.030; } // straight collar
        if (uHideHead > 0.5 && vArm < 0.98) discard; // first-person: only the rider's own arms (whole sleeve, so no open cuff faces the lens) and gloves
        vec3 c = vec3(0.5, 0.32, 0.24); float rough = 0.55;
        if (R == 1 || R == 2) {
          vec3 base = R == 2 ? uSleeve : uMain; float sub = 0.0;
          if (uPat > 0.5 && uPat < 1.5) sub = step(0.5, fract(vP.z * 7.0));                       // hoops round the body
          else if (uPat < 2.5 && uPat > 1.5) sub = step(0.5, fract(vP.x * 9.0 + 0.25));          // stripes along the back
          else if (uPat < 3.5 && uPat > 2.5) sub = step(abs(vP.x * 1.3 - (vP.z - 0.25) * 0.9), 0.06) * (R == 1 ? 1.0 : 0.0);
          else if (uPat < 4.5 && uPat > 3.5) sub = max(step(abs(vP.x * 1.3 - (vP.z - 0.25) * 0.9), 0.05), step(abs(vP.x * 1.3 + (vP.z - 0.25) * 0.9), 0.05)) * (R == 1 ? 1.0 : 0.0);
          else if (uPat < 5.5 && uPat > 4.5) { vec3 q = vP * 14.0; vec3 f = fract(q) - 0.5; sub = step(length(f), 0.26); }
          else if (uPat > 5.5) sub = step(0.0, vP.x) * (R == 1 ? 1.0 : 0.0);
          c = collar ? uMain * 0.62 : mix(base, uSub, sub); rough = 0.36;
          // satin folds
          float fold = sin(vP.z * 60.0 + sin(vP.x * 40.0) * 2.0 + vP.y * 30.0) * 0.5 + 0.5;
          c *= 0.9 + 0.1 * fold;
        }
        else if (R == 3) { float a = atan(vP.x, vP.z - 0.42); float seam = smoothstep(0.035, 0.0, abs(fract(a * 0.95) - 0.5) - 0.46); c = uCap * (1.0 - 0.25 * seam); rough = 0.4; }
        else if (R == 4) { c = vec3(0.03, 0.035, 0.04); rough = 0.08; }
        else if (R == 5) { c = vec3(0.84, 0.84, 0.81) * (0.94 + 0.06 * jn(vP * 20.0)); rough = 0.72; }
        else if (R == 6) { c = vec3(0.025, 0.022, 0.02); rough = 0.28; }
        else if (R == 7) { c = vec3(0.45, 0.28, 0.14); rough = 0.4; }
        else if (R == 8) { c = vec3(0.03, 0.028, 0.026); rough = 0.5; }
        else if (R == 9) { c = vec3(0.07, 0.05, 0.038) * (0.85 + 0.3 * jn(vP * 90.0)); rough = 0.65; }
        else {
          #ifdef USE_MAP
            c = diffuseColor.rgb; rough = 0.5;
          #else
            c = vec3(0.58, 0.39, 0.29) * (0.92 + 0.12 * jn(vP * 30.0)); c = mix(c, vec3(0.62, 0.33, 0.28), 0.25 * jn(vP * 8.0)); rough = 0.58;
          #endif
        }
        if (!gl_FrontFacing) c *= (uHideHead > 0.5 ? 0.62 : 0.18);   // inside of an open sleeve reads as shadow, not as a hole
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hh = clothH(vP, R) * 0.0035;
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float dhx = dFdx(hh), dhy = dFdy(hh);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - grad); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_SHEEN
          material.sheenColor *= (R == 1 || R == 2) ? 1.0 : (R == 0 || R == 7 ? 0.25 : 0.1);
        #endif`);
  };
  m.customProgramCacheKey = () => 'jockey_v8' + (SK ? 'm' : '');
  return m;
}
function create(silk, capCol) {
  const S = shared(), D = S.D;
  const root = new THREE.Group();
  const mat = makeMat(silk, capCol);
  const mesh = new THREE.SkinnedMesh(S.geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
  const bones = {}, list = [];
  D.bones.forEach((n, i) => {
    const b = new THREE.Bone(); b.name = n; const p = D.joints[n], par = D.parents[i];
    if (par) { const pp = D.joints[par]; b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]); bones[par].add(b); } else { b.position.set(p[0], p[1], p[2]); mesh.add(b); }
    bones[n] = b; list.push(b);
  });
  root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list));
  // helmet peak
  const peakM = new THREE.MeshStandardMaterial({ color: new THREE.Color(capCol), roughness: 0.4, side: THREE.DoubleSide });
  const peak = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 6, Math.PI / 2 - 0.9, 1.8, 0.7, 0.8), peakM); peak.scale.set(1, 0.3, 1.1);
  const hj = D.joints.jhead, eye = D.eye; peak.position.set(0, eye[1] + 0.06 - hj[1], eye[2] - 0.05 - hj[2]); peak.rotation.x = -0.35; bones.jhead.add(peak);
  // real helmet shell + silk cover and goggles as meshes (smooth outlines instead of painted regions)
  const HG = headGeo(); const headProps = [peak];
  if (HG) {
    const capM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(capCol), roughness: 0.38, sheen: 0.6, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffffff) });
    const helm = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.51), capM);
    helm.scale.set(HG.rx * 1.12, HG.ry * 0.99, HG.rz * 1.1); helm.position.set(HG.c[0] - hj[0], HG.c[1] - hj[1] + 0.012, HG.c[2] - hj[2] - 0.004); helm.rotation.x = -0.15; // rim above the goggles, lower at the nape
    helm.castShadow = true; bones.jhead.add(helm);
    // pom on top
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), capM); pom.position.set(0, 1.0, 0); helm.add(pom); pom.scale.set(1 / helm.scale.x * 0.1, 1 / helm.scale.y * 0.1, 1 / helm.scale.z * 0.1);
    peak.position.set(HG.c[0] - hj[0], HG.c[1] - hj[1] + 0.012, HG.c[2] + 0.036 - hj[2]); peak.scale.set(1.08, 0.3, 1.1); peak.rotation.x = 0;
    const gM = new THREE.MeshPhysicalMaterial({ color: 0x0b0d10, roughness: 0.05, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02 });
    const strapM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
    const gog = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.042, 32, 1, true, -1.15, 2.3), gM);
    gog.scale.set(HG.ex * 1.12, 1, HG.ez * 1.12); gog.position.set(HG.c[0] - hj[0], eye[1] - hj[1] + 0.004, HG.c[2] - hj[2]); bones.jhead.add(gog);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.02, 32, 1, true, 1.15, Math.PI * 2 - 2.3), strapM);
    strap.scale.copy(gog.scale).multiplyScalar(1.0); strap.scale.y = 1; strap.position.copy(gog.position); bones.jhead.add(strap);
    headProps.push(helm, gog, strap); mat.userData.U.uMeshHead.value = 1;
  }
  // boot toe caps
  const bootM = new THREE.MeshPhysicalMaterial({ color: 0x060505, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  for (const sd of ['L', 'R']) { const t = D.toes[sd], f = D.toedir[sd]; const c = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), bootM); c.scale.set(0.041, 0.035, 0.080); c.position.set(t[0], t[1] + 0.001, t[2] - 0.010); c.rotation.y = Math.atan2(f[0], f[2]); c.castShadow = true; mesh.add(c); }
  // racing stirrups: the iron sits around the ball of the foot and the leather runs up to the saddle
  const tiny = stirrupGeo(D).map((g, i) => { const m = new THREE.Mesh(g, i ? leatherMat() : ironMat()); mesh.add(m); return m; });
  // distant rider: simplified body, helmet, goggles and boots in one mesh on the same skeleton
  const fg = farGeo(S, headProps, mesh, list); let far = null;
  if (fg) { far = new THREE.SkinnedMesh(fg, mat); far.castShadow = true; far.receiveShadow = true; far.visible = false; root.add(far); far.bind(mesh.skeleton, mesh.bindMatrix); }
  const setArmsOnly = on => { if (S.arm) mesh.geometry = on ? S.arm : S.geo; };
  return { root, mesh, far, setArmsOnly, bones, mat, headProps, tiny, eye: new THREE.Vector3(0, eye[1], eye[2]), hands: [bones.jhandL, bones.jhandR] };
}
let _fg;
function farGeo(S, headProps, mesh, list) {
  if (_fg !== undefined) return _fg; const L = window.LOD_DATA; if (!L || headProps.length < 4) return (_fg = null);
  const D = S.D, B = S.base.attributes, old = dec(L.jockey, Uint16Array), map = new Map(), P = [], N = [], SI = [], SW = [], R = [], UV = [], ix = [];
  const cp = (o, at, v, n) => { for (let j = 0; j < n; j++) o.push(at.array[v * n + j]); };
  for (const v of old) { let k = map.get(v); if (k === undefined) { k = map.size; map.set(v, k); cp(P, B.position, v, 3); cp(N, B.normal, v, 3); cp(SI, B.skinIndex, v, 4); cp(SW, B.skinWeight, v, 4); R.push(B.aReg.array[v]); UV.push(S.uvOf[v * 2], S.uvOf[v * 2 + 1]); } ix.push(k); }
  const add = (geo, obj, bone, reg) => { // bake a rigid part (still in its rest pose) onto one bone
    obj.updateMatrix(); const j = D.joints[bone], m = new THREE.Matrix4().makeTranslation(j[0], j[1], j[2]).multiply(obj.matrix), q = geo.clone().applyMatrix4(m), b = R.length, bi = list.findIndex(x => x.name === bone);
    P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) { SI.push(bi, 0, 0, 0); SW.push(1, 0, 0, 0); R.push(reg); UV.push(0, 0); }
    for (const i of q.index.array) ix.push(b + i);
  };
  const [peak, helm, gog] = headProps;
  add(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.51), helm, 'jhead', 3);
  add(new THREE.SphereGeometry(0.11, 6, 2, Math.PI / 2 - 0.9, 1.8, 0.7, 0.8), peak, 'jhead', 3);
  add(new THREE.CylinderGeometry(1, 1, 0.042, 8, 1, true, -1.15, 2.3), gog, 'jhead', 4);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  g.setAttribute('aReg', new THREE.Float32BufferAttribute(R, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(ix); g.boundingSphere = S.geo.boundingSphere; return (_fg = g);
}
let _ig, _im, _lm;
function ironGeo() {
  if (_ig) return _ig;
  const pts = [[-0.048, -0.056], [0.048, -0.056], [0.058, -0.030], [0.054, 0.012], [0.036, 0.052], [0, 0.076], [-0.036, 0.052], [-0.054, 0.012], [-0.058, -0.030]].map(p => new THREE.Vector3(p[0], p[1], 0));
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 40, 0.006, 6, true), tread = new THREE.BoxGeometry(0.100, 0.008, 0.036).translate(0, -0.056, 0);
  const g = new THREE.BufferGeometry(), n = tube.attributes.position.count;
  for (const k of ['position', 'normal']) { const a = tube.attributes[k].array, b = tread.attributes[k].array, c = new Float32Array(a.length + b.length); c.set(a); c.set(b, a.length); g.setAttribute(k, new THREE.BufferAttribute(c, 3)); }
  g.setIndex([...tube.index.array, ...Array.from(tread.index.array, i => i + n)]); return (_ig = g);
}
let _sg;
function stirrupGeo(D) { // both sides in one mesh each: [irons, leathers]
  if (_sg) return _sg;
  const merge = L => {
    const g = new THREE.BufferGeometry(), ix = []; let n = 0; const P = [], N = [];
    for (const q of L) { P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); ix.push(...Array.from(q.index.array, i => i + n)); n += q.attributes.position.count; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(ix); return g;
  };
  const irons = [], straps = [], one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  for (const sd of ['L', 'R']) {
    const t = D.toes[sd], f = D.toedir[sd], s = t[0] > 0 ? 1 : -1, z = t[2] - 0.022;
    irons.push(ironGeo().clone().rotateY(Math.atan2(f[0], f[2])).translate(t[0], t[1], z));
    const a = new THREE.Vector3(t[0], t[1] + 0.082, z), b = new THREE.Vector3(s * 0.205, 1.585, 0.055), mid = a.clone().add(b).multiplyScalar(0.5);
    straps.push(new THREE.BoxGeometry(0.005, a.distanceTo(b), 0.020).applyMatrix4(new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(up, b.sub(a).normalize()), one)));
  }
  return (_sg = [merge(irons), merge(straps)]);
}
const ironMat = () => _im || (_im = new THREE.MeshStandardMaterial({ color: 0xb9bfc5, metalness: 0.85, roughness: 0.28 }));
const leatherMat = () => _lm || (_lm = new THREE.MeshStandardMaterial({ color: 0x1d120c, roughness: 0.5 }));
let _HG;
function headGeo() {
  if (_HG !== undefined) return _HG;
  const D = window.JOCKEY_DATA; const P = dec(D.pos, Float32Array), Rg = dec(D.reg, Uint8Array); const eye = D.eye;
  let n = 0, c = [0, 0, 0], mn = [9, 9, 9], mx = [-9, -9, -9], ex = 0, ez = 0;
  for (let i = 0; i < Rg.length; i++) { if (Rg[i] !== 3 && Rg[i] !== 4 && Rg[i] !== 0) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y < eye[1] - 0.12) continue;
    n++; c[0] += x; c[1] += y; c[2] += z; mn = [Math.min(mn[0], x), Math.min(mn[1], y), Math.min(mn[2], z)]; mx = [Math.max(mx[0], x), Math.max(mx[1], y), Math.max(mx[2], z)]; }
  if (!n) return (_HG = null);
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;
  for (let i = 0; i < Rg.length; i++) { const y = P[i * 3 + 1]; if (Math.abs(y - eye[1]) < 0.015 && (Rg[i] === 0 || Rg[i] === 3 || Rg[i] === 4)) { ex = Math.max(ex, Math.abs(P[i * 3] - cx)); ez = Math.max(ez, Math.abs(P[i * 3 + 2] - cz)); } }
  _HG = { c: [cx, eye[1] + 0.01, cz], rx: (mx[0] - mn[0]) / 2, ry: mx[1] - eye[1], rz: (mx[2] - mn[2]) / 2, ex: ex || 0.08, ez: ez || 0.1 };
  return _HG;
}
window.JockeyKit = { create, shared };
})();
