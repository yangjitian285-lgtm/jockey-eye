// Minimal GLB reader for the rigged horse (skinned mesh + node TRS + sampled animations).
// Model: "Horse Rigged All Gaits" by fdoss001 (CC0), mesh originally by Tarnyloo (CC-BY), via BlendSwap.
(function () {
  const CT = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array, 5125: Uint32Array, 5122: Int16Array, 5120: Int8Array };
  const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const san = s => s.replace(/[\[\]\.:\/\s]/g, '_');
  function b64ToBuf(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  function parse(buf) {
    const dv = new DataView(buf); let off = 12; let json = null, bin = null;
    while (off < buf.byteLength) { const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true); if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len))); else if (type === 0x004E4942) bin = buf.slice(off + 8, off + 8 + len); off += 8 + len; }
    const acc = i => { const a = json.accessors[i], bv = json.bufferViews[a.bufferView]; const T = CT[a.componentType], n = NC[a.type]; const o = (bv.byteOffset || 0) + (a.byteOffset || 0); const arr = new T(bin, o, a.count * n); return { arr: arr.slice(), n, norm: !!a.normalized, ct: a.componentType }; };
    const skinNode = json.nodes.findIndex(n => n.skin !== undefined); const sn = json.nodes[skinNode]; const skin = json.skins[sn.skin];
    const mesh = json.meshes[sn.mesh];
    // merge primitives into one indexed geometry with groups
    const prims = mesh.primitives.map(p => ({ pos: acc(p.attributes.POSITION), nrm: acc(p.attributes.NORMAL), uv: p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : null, j: acc(p.attributes.JOINTS_0), w: acc(p.attributes.WEIGHTS_0), idx: acc(p.indices), mat: json.materials[p.material] ? json.materials[p.material].name : '' }));
    const nv = prims.reduce((s, p) => s + p.pos.arr.length / 3, 0), ni = prims.reduce((s, p) => s + p.idx.arr.length, 0);
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), J = new Uint16Array(nv * 4), W = new Float32Array(nv * 4), I = new Uint32Array(ni), MI = new Float32Array(nv);
    const geo = new THREE.BufferGeometry(); let vo = 0, io = 0; const matNames = [];
    prims.forEach((p, k) => {
      const c = p.pos.arr.length / 3; P.set(p.pos.arr, vo * 3); N.set(p.nrm.arr, vo * 3); if (p.uv) UV.set(p.uv.arr, vo * 2); J.set(p.j.arr, vo * 4);
      const w = p.w.arr; for (let i = 0; i < w.length; i++) W[vo * 4 + i] = p.w.ct === 5126 ? w[i] : w[i] / (p.w.ct === 5121 ? 255 : 65535);
      for (let i = 0; i < c; i++) MI[vo + i] = k;
      for (let i = 0; i < p.idx.arr.length; i++) I[io + i] = p.idx.arr[i] + vo;
      geo.addGroup(io, p.idx.arr.length, k); matNames.push(p.mat); vo += c; io += p.idx.arr.length;
    });
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); geo.setAttribute('aMat', new THREE.BufferAttribute(MI, 1));
    geo.setIndex(new THREE.BufferAttribute(nv > 65535 ? I : new Uint16Array(I), 1));
    geo.computeBoundingSphere();
    // bone template
    const parentOf = {}; json.nodes.forEach((n, i) => (n.children || []).forEach(c => parentOf[c] = i));
    const jointSet = new Set(skin.joints);
    const bones = skin.joints.map(ni => { const n = json.nodes[ni]; return { name: san(n.name), node: ni, parent: jointSet.has(parentOf[ni]) ? skin.joints.indexOf(parentOf[ni]) : -1, t: n.translation || [0, 0, 0], r: n.rotation || [0, 0, 0, 1], s: n.scale || [1, 1, 1] }; });
    const ibm = acc(skin.inverseBindMatrices).arr; const inv = bones.map((b, i) => new THREE.Matrix4().fromArray(ibm, i * 16));
    // armature (root) transform: ancestor of the joints that isn't a joint
    const rootNode = parentOf[skin.joints.find(j => !jointSet.has(parentOf[j]))]; const rn = rootNode !== undefined ? json.nodes[rootNode] : {};
    const root = { t: rn.translation || [0, 0, 0], r: rn.rotation || [0, 0, 0, 1], s: rn.scale || [1, 1, 1] };
    // clips
    const clips = {};
    (json.animations || []).forEach(an => {
      const tracks = [];
      an.channels.forEach(ch => {
        const nd = json.nodes[ch.target.node]; if (!jointSet.has(ch.target.node)) return; const smp = an.samplers[ch.sampler];
        const tIn = acc(smp.input).arr, out = acc(smp.output).arr; const nm = san(nd.name);
        if (ch.target.path === 'rotation') tracks.push(new THREE.QuaternionKeyframeTrack(nm + '.quaternion', tIn, out));
        else if (ch.target.path === 'translation') tracks.push(new THREE.VectorKeyframeTrack(nm + '.position', tIn, out));
        else if (ch.target.path === 'scale') tracks.push(new THREE.VectorKeyframeTrack(nm + '.scale', tIn, out));
      });
      const name = an.name.replace(/^horse\./, '');
      clips[name] = new THREE.AnimationClip(name, -1, tracks);
    });
    const drop = {}; ['walk', 'trot', 'canter', 'gallop'].forEach(k => { if (clips[k]) drop[k] = rigidLegs(clips[k], bones, inv); });
    return { geo, bones, inv, root, clips, matNames, drop };
  }
  // The gait clips were exported from a stretchy rig: leg bones lengthen by up to 65% and the knees never open.
  // Rebuild every leg key with real bone lengths: the shoulder / hip and the hoof path stay as animated,
  // and the knee (points forward) and hock (points back) are solved between them.
  const LEGS = [
    { u: 'upper_arm', l: 'forearm', c: 'forefoot', t: 'f_toe', h: 'f_hoof', pole: 1, fold: 1.22 },
    { u: 'thigh', l: 'lower_leg', c: 'hind_foot', t: 'r_toe', h: 'r_hoof', pole: -1, fold: 1.42 },
  ];
  function rigidLegs(clip, bones, inv) {
    const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
    const idx = {}; bones.forEach((b, i) => idx[b.name] = i);
    const track = {}; clip.tracks.forEach(t => track[t.name] = t);
    const rest = i => { const p = V(), q = Q(), sc = V(); inv[i].clone().invert().decompose(p, q, sc); return { p, q }; };
    const drop = new Set(), add = [], short = []; let sink = 0;
    for (const pass of [0, 1]) { if (pass) { short.sort((a, b) => a - b); sink = Math.min(0.16, Math.max(0, short.length ? short[Math.floor(short.length * 0.85)] : 0)); }
    for (const L of LEGS) for (const sd of ['L', 'R']) {
      const N = [L.u, L.u + '1', L.l, L.l + '1', L.c, L.c + '1', L.t, L.h].map(n => 'DEF-' + n.replace(/1$/, '') + '_' + sd + (/1$/.test(n) ? '_001' : ''));
      if (N.some(n => idx[n] === undefined || !track[n + '.quaternion'])) continue;
      const B = N.map(n => idx[n]), Rst = B.map(rest);
      const len = (i, j) => Rst[i].p.distanceTo(Rst[j].p), Lu = len(0, 2), Ll = len(2, 4), Lc = len(4, 6), Lt = len(6, 7);
      const lp = [], lq = []; // rest offsets inside the chain
      for (let k = 1; k < 8; k++) { const iq = Rst[k - 1].q.clone().invert(); lp[k] = Rst[k].p.clone().sub(Rst[k - 1].p).applyQuaternion(iq); lq[k] = iq.multiply(Rst[k].q); }
      const times = track[N[2] + '.quaternion'].times, out = N.map(() => []);
      const it = N.map((n, k) => ['position', 'quaternion', 'scale'].map(w => track[n + '.' + w] ? track[n + '.' + w].createInterpolant() : null));
      const prev = N.map(() => null);
      for (const tm of times) {
        // 1. the pose as animated
        const P = [], R = []; let W = new THREE.Matrix4();
        N.forEach((n, k) => {
          const b = bones[B[k]], g = (j, d) => it[k][j] ? Array.from(it[k][j].evaluate(tm)) : d;
          const m = new THREE.Matrix4().compose(V().fromArray(g(0, b.t)), Q().fromArray(g(1, b.r)).normalize(), V().fromArray(g(2, b.s)));
          W = W.clone().multiply(m); const p = V(), q = Q(), sc = V(); W.decompose(p, q, sc); P.push(p); R.push(q);
        });
        const yOf = k => V().setFromMatrixColumn(new THREE.Matrix4().makeRotationFromQuaternion(R[k]), 1);
        const dir = (i, j) => P[j].clone().sub(P[i]).normalize();
        // 2. same shoulder and hoof, true lengths
        const dU = dir(0, 2), dT = dir(6, 7);
        P[0].y -= sink;
        const E = P[0].clone().addScaledVector(dU, Lu), F = P[7].clone().addScaledVector(dT, -Lt);
        if (!pass) { // how far must the trunk come down for a hoof on the ground to be within reach?
          if (P[7].y < 0.13) { const hz = Math.hypot(F.x - E.x, F.z - E.z), mx = (Ll + Lc) * 0.985; short.push(hz < mx ? Math.max(0, E.y - F.y - Math.sqrt(mx * mx - hz * hz)) : 0.16); }
          continue;
        }
        const d = F.sub(E); const far = (Ll + Lc) * 0.995, near = Math.sqrt(Ll * Ll + Lc * Lc - 2 * Ll * Lc * Math.cos(L.fold)), raw = d.length(), soft = 0.10;
        const hs = Math.max(0, soft - Math.abs(raw - near)) / soft; // smooth max: joints never fold tighter than L.fold, where the skin would crumple
        const dist = Math.min(far, Math.max(near, raw) + hs * hs * soft / 4); d.normalize();
        const pole = new THREE.Vector3(0, 0, L.pole); pole.addScaledVector(d, -pole.dot(d)).normalize();
        const x = (Ll * Ll - Lc * Lc + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, Ll * Ll - x * x));
        const K = E.clone().addScaledVector(d, x).addScaledVector(pole, h), Fc = E.clone().addScaledVector(d, dist);
        const aim = (k, v) => Q().setFromUnitVectors(yOf(k), v.normalize()).multiply(R[k]);
        const wq = [aim(0, dU.clone()), null, aim(2, K.clone().sub(E)), null, aim(4, Fc.clone().sub(K)), null, aim(6, dT.clone()), R[7].clone()];
        for (const k of [1, 3, 5]) wq[k] = wq[k - 1].clone().multiply(lq[k]);
        wq.forEach((q, k) => { const o = k ? wq[k - 1].clone().invert().multiply(q) : q.clone(); if (prev[k] && prev[k].dot(o) < 0) o.set(-o.x, -o.y, -o.z, -o.w); prev[k] = o; out[k].push(o.x, o.y, o.z, o.w); });
      }
      if (pass) N.forEach((n, k) => {
        ['quaternion', 'scale'].concat(k ? ['position'] : []).forEach(w => drop.add(n + '.' + w));
        add.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, out[k]), new THREE.VectorKeyframeTrack(n + '.scale', [0], ONE.toArray()));
        if (k) add.push(new THREE.VectorKeyframeTrack(n + '.position', [0], lp[k].toArray()));
      });
    }
    }
    clip.tracks = clip.tracks.filter(t => !drop.has(t.name)).concat(add);
    bones.forEach(b => { if (b.parent >= 0) return; const t = track[b.name + '.position']; if (t) { const v = t.values = t.values.slice(); for (let i = 1; i < v.length; i += 3) v[i] -= sink; } });
    return sink;
  }
  let M = null;
  function model() { if (!M && window.HORSE_GLB_B64) M = parse(b64ToBuf(window.HORSE_GLB_B64)); return M; }
  // builds a skinned instance: returns { root, mesh, bones (by name), mixer, actions }
  function instance(materials) {
    const m = model(); if (!m) return null;
    const arm = new THREE.Group(); arm.position.fromArray(m.root.t); arm.quaternion.fromArray(m.root.r); arm.scale.fromArray(m.root.s);
    const bs = m.bones.map(b => { const o = new THREE.Bone(); o.name = b.name; o.position.fromArray(b.t); o.quaternion.fromArray(b.r); o.scale.fromArray(b.s); return o; });
    m.bones.forEach((b, i) => { if (b.parent >= 0) bs[b.parent].add(bs[i]); else arm.add(bs[i]); });
    if (!m.geo.userData.cull) { m.geo.computeBoundingSphere(); m.geo.boundingSphere.radius *= 1.35; m.geo.userData.cull = true; } // room for the stride, so horses out of view can be skipped
    const mesh = new THREE.SkinnedMesh(m.geo, materials);
    arm.add(mesh); arm.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bs, m.inv.map(x => x.clone())));
    const byName = {}; bs.forEach(b => byName[b.name] = b);
    const mixer = new THREE.AnimationMixer(arm); const actions = {};
    Object.keys(m.clips).forEach(k => { actions[k] = mixer.clipAction(m.clips[k]); });
    return { root: arm, mesh, bones: byName, mixer, actions, matNames: m.matNames };
  }
  window.HorseModel = { model, instance, parse, b64ToBuf };
})();
