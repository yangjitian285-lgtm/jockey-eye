/* NeonFX: Photorealistic G1 Broadcast & Cinema Systems for JOCKEY EYE.
   Provides seamless Blender Colab GLB/PBR integration + high-craft procedural fallbacks:
   - PBR Turf/Dirt Shader 2.0 (normal maps, mowed stripe glint, wet puddles, rail grass tufts)
   - Animated Fresnel Infield Water Pond & Fountain
   - 3,200 Instanced 3D Animated Spectators + Homestretch Camera Flashes
   - Volumetric Night Stadium Floodlight Cones
   - Sculpted Racing Tack (Blender GLB or detailed procedural) + 3D Catenary Leather Reins
   - Horse Breath Steam Plumes + 1st-Person Goggle Rain/Mud Splatter & Tear-off Wipe FX
   - Blender Architecture Mounts (Grandstand, Starting Gate, Goal Tower, Jumbotron, Paddock Ring, Trees, Light Towers, Skyboxes) */
(function () {
'use strict';
const TAU = Math.PI * 2;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------- Procedural Normal & Roughness Map Generators (instant fallback before Colab) ----------------
function makeProceduralNormalMap(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); const im = g.createImageData(w, h);
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = fn(x / w, y / h);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h, yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w, xp = (x + 1) % w;
      const dx = (H[y * w + xp] - H[y * w + xm]) * 2.4;
      const dy = (H[yp * w + x] - H[ym * w + x]) * 2.4;
      let nx = -dx, ny = -dy, nz = 1.0;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const i = (y * w + x) * 4;
      im.data[i]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
      im.data[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      im.data[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      im.data[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

let _procTurfNrm = null, _procDirtNrm = null;
function getTrackMaps(surf, fallbackAlbedo) {
  const V = window.AssetVault;
  if (surf === 'ダート') {
    const map = (V && V.textures.dirt_albedo) || fallbackAlbedo;
    if (!_procDirtNrm) {
      _procDirtNrm = makeProceduralNormalMap(256, 256, (u, v) => {
        const rake = Math.sin(u * TAU * 16 + Math.sin(v * TAU * 2) * 0.4) * 0.45;
        const grit = Math.sin(u * TAU * 37 + v * TAU * 29) * 0.25 + Math.cos(u * TAU * 53 - v * TAU * 41) * 0.2;
        return rake + grit;
      });
    }
    const normalMap = (V && V.textures.dirt_normal) || _procDirtNrm;
    const roughnessMap = (V && V.textures.dirt_roughness) || null;
    return { map, normalMap, roughnessMap };
  } else {
    const map = (V && V.textures.turf_albedo) || fallbackAlbedo;
    if (!_procTurfNrm) {
      _procTurfNrm = makeProceduralNormalMap(256, 256, (u, v) => {
        const stripe = Math.floor(v * 4) % 2 ? 1 : -1;
        const blades = Math.sin((u * 48 + stripe * v * 12) * TAU) * 0.35 + Math.cos((u * 71 - v * 63) * TAU) * 0.3 + Math.sin((v * 55 + u * 29) * TAU) * 0.25;
        return blades;
      });
    }
    const normalMap = (V && V.textures.turf_normal) || _procTurfNrm;
    const roughnessMap = (V && V.textures.turf_roughness) || null;
    return { map, normalMap, roughnessMap };
  }
}

// ---------------- Track PBR Shader 2.0 (Wet Puddles, Mowed Sheen, Inner-Rail Wear) ----------------
function upgradeTrackMaterial(mat) {
  const U = {
    uWet: { value: 0.0 },
    uIsDirt: { value: 0.0 },
    uSunDir: { value: V3(0.35, 0.55, 0.75).normalize() },
    uSkyCol: { value: new THREE.Color(0xcfe2f2) },
  };
  mat.userData.U = U;
  mat.normalScale = new THREE.Vector2(0.85, 0.85);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTrackUv; varying vec3 vTrackW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTrackUv = uv; vTrackW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vTrackUv; varying vec3 vTrackW;
        uniform float uWet, uIsDirt; uniform vec3 uSunDir, uSkyCol;
        float th2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float tn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(th2(i), th2(i + vec2(1,0)), f.x), mix(th2(i + vec2(0,1)), th2(i + vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // Subtle inner-rail racing groove wear (horses hug the inner rail: u near 0.08..0.28)
          float groove = exp(-pow((vTrackUv.x - 0.16) / 0.14, 2.0));
          float nMacro = tn2(vTrackW.xz * 0.045);
          if (uIsDirt < 0.5) {
            // Crisp alternating JRA turf mowing bands (every ~11m)
            float stripe = smoothstep(0.46, 0.54, fract(vTrackUv.y * 0.5));
            diffuseColor.rgb *= mix(0.87, 1.09, stripe);
            diffuseColor.rgb *= (0.94 + 0.12 * nMacro);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 0.96, 0.82), groove * 0.22);
          } else {
            diffuseColor.rgb *= (0.90 + 0.18 * nMacro);
            diffuseColor.rgb *= mix(1.0, 0.88, groove * 0.25);
          }
          // Wet-track darkening & rainwater puddles
          if (uWet > 0.01) {
            float pN = tn2(vTrackW.xz * 0.16) * 0.65 + tn2(vTrackW.xz * 0.45) * 0.35;
            float puddle = smoothstep(0.68 - uWet * 0.26, 0.78 - uWet * 0.22, pN) * uWet;
            diffuseColor.rgb *= mix(1.0, 0.64, uWet * 0.55 + puddle * 0.45);
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          if (uWet > 0.01) {
            float pN = tn2(vTrackW.xz * 0.16) * 0.65 + tn2(vTrackW.xz * 0.45) * 0.35;
            float puddle = smoothstep(0.68 - uWet * 0.26, 0.78 - uWet * 0.22, pN) * uWet;
            roughnessFactor = mix(roughnessFactor, 0.07, puddle * 0.92);
          }
        }`)
      .replace('#include <output_fragment>', `
        {
          vec3 V = normalize(vViewPosition);
          if (uWet > 0.01) {
            float pN = tn2(vTrackW.xz * 0.16) * 0.65 + tn2(vTrackW.xz * 0.45) * 0.35;
            float puddle = smoothstep(0.68 - uWet * 0.26, 0.78 - uWet * 0.22, pN) * uWet;
            float fr = pow(1.0 - saturate(dot(V, normal)), 4.0);
            outgoingLight += uSkyCol * puddle * (0.14 + 0.48 * fr);
          }
          if (uIsDirt < 0.5) {
            // Soft grazing grass-blade sunlit sheen
            float grazing = pow(1.0 - saturate(dot(V, normal)), 3.0);
            outgoingLight += vec3(0.08, 0.13, 0.04) * grazing * (1.0 - uWet * 0.6);
          }
        }
        #include <output_fragment>`);
  };
  mat.customProgramCacheKey = () => 'neonTrackPBR_v2';
  return mat;
}

// ---------------- Animated Infield Water Pond & Fountain ----------------
function buildWaterPond(scene) {
  const grp = new THREE.Group();
  grp.position.set(10, 0.04, -30);
  scene.add(grp);

  // Sculpted stone curb border around the elliptical pond
  const curbPts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * TAU;
    curbPts.push(V3(Math.cos(a) * 45.5, 0.18, Math.sin(a) * 120.5));
  }
  const curbCurve = new THREE.CatmullRomCurve3(curbPts, true);
  const curb = new THREE.Mesh(
    new THREE.TubeGeometry(curbCurve, 128, 0.55, 6, true),
    new THREE.MeshStandardMaterial({ color: 0xbcb8ae, roughness: 0.85 })
  );
  curb.scale.set(1, 0.55, 1);
  curb.receiveShadow = true;
  grp.add(curb);

  // Custom GLSL animated Fresnel reflective pond surface
  const waterU = {
    uTime: { value: 0 },
    uSkyCol: { value: new THREE.Color(0x9bc4e8) },
    uDeepCol: { value: new THREE.Color(0x0c3448) },
    uSunDir: { value: V3(0.35, 0.55, 0.75).normalize() },
    uSunCol: { value: new THREE.Color(0xfff1d6) },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uSkyCol, uDeepCol, uSunDir, uSunCol;
      varying vec3 vW; varying vec2 vUv;
      void main(){
        vec2 p = vW.xz * 0.22;
        float w1 = sin(p.x * 2.1 + uTime * 1.4) * cos(p.y * 1.7 - uTime * 1.1);
        float w2 = sin(p.x * 4.8 - p.y * 3.9 + uTime * 2.3) * 0.45;
        vec3 N = normalize(vec3((w1 + w2) * 0.08, 1.0, (w1 - w2) * 0.08));
        vec3 V = normalize(cameraPosition - vW);
        float fr = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        vec3 col = mix(uDeepCol, uSkyCol * 1.15, clamp(0.18 + fr * 0.85, 0.0, 1.0));
        vec3 H = normalize(V + normalize(uSunDir));
        float spec = pow(max(dot(N, H), 0.0), 180.0);
        col += uSunCol * spec * 1.6;
        // Soft edge foam near stone rim
        float edge = smoothstep(0.84, 0.99, length((vUv - 0.5) * 2.0));
        col = mix(col, vec3(0.82, 0.90, 0.92), edge * 0.35);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 56), waterMat);
  pond.rotation.x = -Math.PI / 2;
  pond.scale.set(45, 120, 1);
  grp.add(pond);

  // Decorative infield fountain jets (3 plumes along pond centerline)
  const FN = 180;
  const fPos = new Float32Array(FN * 3);
  const fMeta = new Float32Array(FN * 4); // jetZ, phase, angle, speed
  for (let i = 0; i < FN; i++) {
    fMeta[i * 4]     = ((i % 3) - 1) * 34;
    fMeta[i * 4 + 1] = Math.random();
    fMeta[i * 4 + 2] = Math.random() * TAU;
    fMeta[i * 4 + 3] = rnd(0.8, 1.25);
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fPts = new THREE.Points(fGeo, new THREE.PointsMaterial({ color: 0xeaf6ff, size: 0.55, transparent: true, opacity: 0.72, depthWrite: false }));
  grp.add(fPts);

  return {
    uniforms: waterU,
    update(t) {
      waterU.uTime.value = t;
      for (let i = 0; i < FN; i++) {
        const jz = fMeta[i * 4], ph = (fMeta[i * 4 + 1] + t * 0.55 * fMeta[i * 4 + 3]) % 1;
        const a = fMeta[i * 4 + 2];
        const r = ph * 4.2;
        const y = Math.max(0, 6.2 * ph * (1 - ph) * 4.0);
        fPos[i * 3]     = Math.cos(a) * r;
        fPos[i * 3 + 1] = y;
        fPos[i * 3 + 2] = jz + Math.sin(a) * r;
      }
      fGeo.attributes.position.needsUpdate = true;
    }
  };
}

// ---------------- 3D Instanced Grass Verge Tufts along Inner & Outer Rails ----------------
function buildRailGrass(scene, TR, trackPos) {
  const pos = [], nrm = [], idx = [];
  // 3 crossed tapered grass blades per tuft
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI + 0.2;
    const dx = Math.cos(a) * 0.16, dz = Math.sin(a) * 0.16;
    const base = pos.length / 3;
    pos.push(-dx, 0, -dz,  dx, 0, dz,  dx * 0.4, 0.24, dz * 0.4 + 0.04,  -dx * 0.4, 0.24, -dz * 0.4 + 0.04,  0, 0.36, 0.06);
    for (let k = 0; k < 5; k++) nrm.push(0, 1, 0);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base + 3, base + 2, base + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setIndex(idx);

  const N = 2200;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
  const inst = new THREE.InstancedMesh(geo, mat, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const frac = i / N;
    const inner = i % 2 === 0;
    const d = inner ? rnd(-1.4, -0.55) : rnd(TR.W + 0.5, TR.W + 1.15);
    const p = trackPos(frac * TR.C + rnd(-0.6, 0.6), d, {});
    const k = rnd(0.7, 1.45);
    m.compose(V3(p.x, -0.02, p.z), q.setFromEuler(new THREE.Euler(0, Math.random() * TAU, 0)), s.set(k, k * rnd(0.75, 1.3), k));
    inst.setMatrixAt(i, m);
    col.setHSL(rnd(0.24, 0.30), rnd(0.42, 0.58), rnd(0.24, 0.36));
    inst.setColorAt(i, col);
  }
  inst.receiveShadow = true;
  scene.add(inst);
  return inst;
}

// ---------------- 3,200 Instanced 3D Animated Spectators + Camera Flashes ----------------
function buildCrowdSystem(scene, x0, zc, len) {
  // Simple low-poly torso+head figure merged into one BufferGeometry
  const gBody = new THREE.CylinderGeometry(0.18, 0.22, 0.72, 5);
  gBody.translate(0, 0.36, 0);
  const gHead = new THREE.IcosahedronGeometry(0.15, 0);
  gHead.translate(0, 0.88, 0);
  const pos = [], nrm = [], idx = [];
  let off = 0;
  for (const g of [gBody, gHead]) {
    const P = g.attributes.position, N = g.attributes.normal, I = g.index;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); }
    if (I) for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + off);
    else for (let i = 0; i < P.count; i++) idx.push(i + off);
    off += P.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setIndex(idx);

  const U = { uTime: { value: 0 }, uExcite: { value: 0.1 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uExcite;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float seed = fract(sin(instanceMatrix[3].z * 12.9898 + instanceMatrix[3].x * 78.233) * 43758.5453);
          float jump = abs(sin(uTime * (3.0 + 7.0 * uExcite + seed * 3.0) + seed * 6.283));
          transformed.y += jump * (0.04 + 0.42 * uExcite) * step(0.1, position.y);
        }`);
  };
  mat.customProgramCacheKey = () => 'neonCrowd3D_v1';

  const COUNT = 3200;
  const inst = new THREE.InstancedMesh(geo, mat, COUNT);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color();
  const palette = [0xe8e4da, 0xd64545, 0x2c64c4, 0xf2c94c, 0x23262e, 0x5c6878, 0xe88a3a, 0x3ba664, 0xc9b498, 0x8e56b8, 0xf5f5f5, 0x163828];

  for (let i = 0; i < COUNT; i++) {
    const upper = i >= 2200;
    const tRow = Math.random();
    const x = upper ? (x0 + 22.5 + tRow * 14.5) : (x0 + 3.8 + tRow * 19.5);
    const y = upper ? (25.7 + tRow * 8.0) : (4.5 + tRow * 11.2);
    // Cluster denser near the finish line (z around +80..+160)
    const z = zc + (Math.random() < 0.45 ? rnd(-40, 175) : rnd(-len * 0.48, len * 0.48));
    const sc = rnd(0.85, 1.15);
    m.compose(V3(x, y, z), q.setFromEuler(new THREE.Euler(0, -Math.PI / 2 + rnd(-0.3, 0.3), 0)), s.set(sc, sc, sc));
    inst.setMatrixAt(i, m);
    c.setHex(palette[Math.floor(Math.random() * palette.length)]);
    inst.setColorAt(i, c);
  }
  scene.add(inst);

  // Grandstand Camera Flashes during final stretch!
  const FN = 110;
  const flPos = new Float32Array(FN * 3);
  const flPhase = new Float32Array(FN);
  for (let i = 0; i < FN; i++) {
    const upper = Math.random() < 0.35;
    const tRow = Math.random();
    flPos[i * 3]     = upper ? (x0 + 22 + tRow * 14) : (x0 + 3.5 + tRow * 19);
    flPos[i * 3 + 1] = (upper ? 26.8 + tRow * 8.0 : 5.5 + tRow * 11.2);
    flPos[i * 3 + 2] = zc + rnd(-160, 195);
    flPhase[i] = Math.random() * 100;
  }
  const flGeo = new THREE.BufferGeometry();
  flGeo.setAttribute('position', new THREE.BufferAttribute(flPos, 3));
  flGeo.setAttribute('aPhase', new THREE.BufferAttribute(flPhase, 1));
  const flU = { uTime: { value: 0 }, uIntensity: { value: 0 } };
  const flMat = new THREE.ShaderMaterial({
    uniforms: flU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aPhase; uniform float uTime, uIntensity; varying float vA;
      void main(){
        float blink = pow(max(0.0, sin(uTime * 11.0 + aPhase * 7.3) * sin(uTime * 4.7 + aPhase * 19.1)), 18.0);
        vA = blink * uIntensity;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((180.0 / max(-mv.z, 1.0)) * (0.4 + vA * 1.4), 0.0, 28.0);
      }`,
    fragmentShader: `
      varying float vA;
      void main(){
        if (vA < 0.02) discard;
        vec2 q = gl_PointCoord - 0.5;
        float r = length(q) * 2.0;
        float star = max(exp(-r * 3.8), exp(-abs(q.x) * 22.0) * exp(-abs(q.y) * 5.0) * 0.7 + exp(-abs(q.y) * 22.0) * exp(-abs(q.x) * 5.0) * 0.7);
        gl_FragColor = vec4(1.0, 0.98, 0.92, star * vA);
      }`
  });
  const flashes = new THREE.Points(flGeo, flMat);
  flashes.frustumCulled = false;
  scene.add(flashes);

  return {
    update(t, excitement) {
      U.uTime.value = t;
      U.uExcite.value = excitement;
      flU.uTime.value = t;
      flU.uIntensity.value = Math.max(0, (excitement - 0.35) * 1.6);
    }
  };
}

// ---------------- Blender GLB / Neon Enhanced Architecture Builders ----------------
function buildGrandstand(scene, x0, zc, len, crowdTex, winTex, WAKU_COL) {
  const g = new THREE.Group();
  scene.add(g);

  // If Colab × Blender grandstand.glb is loaded, mount it directly!
  const glb = window.AssetVault && window.AssetVault.cloneModel('grandstand');
  if (glb) {
    glb.position.set(x0, 0, zc);
    g.add(glb);
  } else {
    // High-craft Neon architectural procedural fallback (cantilevered curved roof + LED fascia + VIP glass)
    const concrete = new THREE.MeshStandardMaterial({ color: 0xcbc7be, roughness: 0.82 });
    const darkConc = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.88 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xd0d5dc, metalness: 0.72, roughness: 0.32 });
    const emerald = new THREE.MeshStandardMaterial({ color: 0x0c3d24, roughness: 0.38, metalness: 0.15 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xe4c27a, metalness: 0.88, roughness: 0.22 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x162b3d, metalness: 0.25, roughness: 0.08, clearcoat: 1.0 });
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x104028, emissive: 0xe8c468, emissiveIntensity: 1.8 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(8, 3.8, len), concrete); base.position.set(x0 + 3, 1.9, zc); base.receiveShadow = true; g.add(base);
    const para = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, len), emerald); para.position.set(x0 - 0.6, 3.9, zc); g.add(para);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, len), gold); trim.position.set(x0 - 0.6, 4.3, zc); g.add(trim);

    crowdTex.repeat.set(10, 3);
    const seats = new THREE.Mesh(new THREE.PlaneGeometry(len, 34), new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.9 }));
    seats.position.set(x0 + 15, 14, zc); seats.rotation.order = 'YXZ'; seats.rotation.y = -Math.PI / 2; seats.rotation.x = -0.62; g.add(seats);

    // Mid-level glowing LED ribbon fascia & VIP glass curtain
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, len), emerald); fascia.position.set(x0 + 15.2, 18.2, zc); g.add(fascia);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, len), ledMat); led.position.set(x0 + 14.9, 18.2, zc); g.add(led);
    const vip = new THREE.Mesh(new THREE.BoxGeometry(10, 6.4, len - 6), glass); vip.position.set(x0 + 28, 22, zc); g.add(vip);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, len - 8), darkConc); upper.position.set(x0 + 29, 29, zc); g.add(upper);

    // Sweeping cantilevered steel roof + arched ribs
    const roof = new THREE.Mesh(new THREE.BoxGeometry(50, 1.1, len + 10), new THREE.MeshStandardMaterial({ color: 0xebedf0, roughness: 0.45, metalness: 0.2 }));
    roof.position.set(x0 + 19, 39.5, zc); roof.rotation.z = -0.09; roof.castShadow = true; g.add(roof);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, len + 12), emerald); nose.position.set(x0 - 5.5, 41.8, zc); g.add(nose);
    const noseG = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, len + 12), gold); noseG.position.set(x0 - 6.1, 41.8, zc); g.add(noseG);
    const colGeo = new THREE.CylinderGeometry(0.55, 0.65, 39, 10);
    for (let z = -len / 2 + 20; z <= len / 2 - 20; z += 32) {
      const c = new THREE.Mesh(colGeo, steel); c.position.set(x0 + 37, 19.5, zc + z); g.add(c);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(50, 0.9, 0.55), steel); rib.position.set(x0 + 19, 38.6, zc + z); rib.rotation.z = -0.09; g.add(rib);
    }
    winTex.repeat.set(16, 2);
    const back = new THREE.Mesh(new THREE.BoxGeometry(16, 42, len), [new THREE.MeshStandardMaterial({ map: winTex }), concrete, concrete, concrete, concrete, concrete]);
    back.position.set(x0 + 44, 21, zc); g.add(back);
  }

  // Animated flags along the roofline
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, metalness: 0.7, roughness: 0.3 });
  const flags = [];
  for (let i = 0; i < 9; i++) {
    const z = zc - len / 2 + 30 + i * 45;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 12, 8), poleMat);
    pole.position.set(x0 + 32, 46, z); g.add(pole);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.5, 8, 1), new THREE.MeshStandardMaterial({ color: WAKU_COL[i % 8], side: THREE.DoubleSide, roughness: 0.75 }));
    fl.position.set(x0 + 32, 50.5, z + 2.1); fl.rotation.y = Math.PI / 2; g.add(fl);
    flags.push(fl);
  }
  return { group: g, flags };
}

function buildStartingGate(scene, s0, n, trackPos, textTex) {
  const g = new THREE.Group();
  const p = trackPos(s0 + 1.6, 0, {});
  const doors = [];

  const glb = window.AssetVault && window.AssetVault.cloneModel('starting_gate');
  if (glb && n === 12) {
    g.add(glb);
    // Bind Blender's 24 individually pivoted doors (`Door_01_L` .. `Door_12_R`)
    glb.traverse(o => {
      const m = /^Door_(\d+)_(L|R)$/i.exec(o.name);
      if (m) doors.push({ piv: o, sgn: m[2] === 'R' ? 1 : 0 });
    });
    // Overlay crisp stall numbers on top lightbox faces
    const W = 1.5, H = 3.1;
    for (let i = 0; i < n; i++) {
      const x = 0.4 + i * W;
      const num = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.44), new THREE.MeshBasicMaterial({ map: textTex(String(i + 1), { w: 64, h: 64, size: 46 }) }));
      num.position.set(x + W / 2, H + 0.34, 0.34);
      g.add(num);
    }
  } else {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x165a30, roughness: 0.38, metalness: 0.38 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1a1716, roughness: 0.78 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0xededeb, roughness: 0.4, metalness: 0.25, side: THREE.DoubleSide });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe4c27a, metalness: 0.85, roughness: 0.22 });
    const W = 1.5, H = 3.1, Dp = 3.4, width = n * W;
    for (let i = 0; i <= n; i++) {
      const x = 0.4 + i * W;
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.11, H, Dp), frameMat); side.position.set(x, H / 2, -Dp / 2); g.add(side);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, Dp - 0.3), padMat); pad.position.set(x, 1.38, -Dp / 2); g.add(pad);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 0.56, Dp + 0.35), frameMat); top.position.set(0.4 + width / 2, H + 0.28, -Dp / 2); g.add(top);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, 0.08, Dp + 0.4), goldMat); cap.position.set(0.4 + width / 2, H + 0.6, -Dp / 2); g.add(cap);
    for (let i = 0; i < n; i++) {
      const x = 0.4 + i * W;
      for (const sgn of [0, 1]) {
        const piv = new THREE.Group(); piv.position.set(x + (sgn ? W : 0), 0, 0);
        const dm = new THREE.Mesh(new THREE.BoxGeometry(W / 2 - 0.04, 1.8, 0.06), doorMat); dm.position.set((sgn ? -1 : 1) * (W / 4), 1.3, 0); piv.add(dm); g.add(piv);
        doors.push({ piv, sgn });
        if (!sgn) {
          const num = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.48), new THREE.MeshBasicMaterial({ map: textTex(String(i + 1), { w: 64, h: 64, size: 46 }) }));
          num.position.set(x + W / 2, H + 0.28, 0.2); g.add(num);
        }
      }
    }
  }
  const m = new THREE.Matrix4();
  const fwd = V3(p.dx, 0, p.dz), out = V3(p.nx, 0, p.nz);
  m.makeBasis(out, V3(0, 1, 0), fwd);
  g.quaternion.setFromRotationMatrix(m);
  g.position.set(p.x, 0, p.z);
  scene.add(g);
  return { g, doors, open: 0 };
}

function buildGoalTower(furniture, TR, trackPos) {
  const fp = trackPos(TR.sFinish, -1.0, {});
  const glb = window.AssetVault && window.AssetVault.cloneModel('goal_tower');
  if (glb) {
    glb.position.set(fp.x, 0, fp.z);
    furniture.add(glb);
    return true;
  }
  return false;
}

function buildJumbotron(scene, bigRT) {
  const g = new THREE.Group();
  g.position.set(-30, 0, 40);
  g.rotation.y = Math.PI / 2;
  scene.add(g);

  const scrMat = new THREE.MeshBasicMaterial({ map: bigRT.texture, toneMapped: false });
  const glb = window.AssetVault && window.AssetVault.cloneModel('jumbotron');
  if (glb) {
    let scr = null;
    glb.traverse(o => {
      if (o.isMesh && /ScreenMesh/i.test(o.name)) {
        o.material = scrMat;
        scr = o;
      }
    });
    g.add(glb);
    if (scr) return scr;
  }
  // Fallback
  const frame = new THREE.Mesh(new THREE.BoxGeometry(47, 27.6, 1.8), new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.5, metalness: 0.4 }));
  frame.position.y = 22.5; g.add(frame);
  const goldBar = new THREE.Mesh(new THREE.BoxGeometry(47.6, 0.4, 2.0), new THREE.MeshStandardMaterial({ color: 0xe4c27a, metalness: 0.85, roughness: 0.2 }));
  goldBar.position.y = 36.5; g.add(goldBar);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(43, 24.2), scrMat);
  scr.position.set(0, 22.5, 0.96); g.add(scr);
  for (const x of [-14, 14]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.8, 10, 1.8), new THREE.MeshStandardMaterial({ color: 0x383c44, metalness: 0.7, roughness: 0.4 }));
    leg.position.set(x, 4.5, 0); g.add(leg);
  }
  return scr;
}

function buildLightTowers(scene, TR, trackPos) {
  const lamps = [], beams = [];
  const glbSrc = window.AssetVault && window.AssetVault.models.light_tower;
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x6b7078, metalness: 0.75, roughness: 0.4 });
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uIntensity: { value: 0 }, uColor: { value: new THREE.Color(0xfff4dd) } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uIntensity; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        if (uIntensity <= 0.001) discard;
        float edge = pow(abs(dot(vN, vV)), 1.6);
        float falloff = smoothstep(0.0, 0.88, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        gl_FragColor = vec4(uColor, edge * falloff * uIntensity * 0.16);
      }`
  });
  const beamGeo = new THREE.ConeGeometry(16, 48, 16, 1, true);
  beamGeo.translate(0, -24, 0);

  for (let i = 0; i < 10; i++) {
    const s = i / 10 * TR.C + 40;
    const p = trackPos(s, TR.W + 10, {});
    const tgt = trackPos(s, TR.W * 0.4, {});
    if (glbSrc) {
      const tw = glbSrc.clone(true);
      tw.position.set(p.x, 0, p.z);
      tw.lookAt(tgt.x, 0, tgt.z);
      tw.traverse(o => {
        if (o.isMesh && /LampMesh/i.test(o.name)) {
          o.material = o.material.clone();
          o.material.emissive = new THREE.Color(0xfff4dd);
          o.material.emissiveIntensity = 0;
          lamps.push(o);
        }
      });
      scene.add(tw);
    } else {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 40, 8), towerMat); t.position.set(p.x, 20, p.z); scene.add(t);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(9, 3.2, 0.6), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff4dd, emissiveIntensity: 0 }));
      lamp.position.set(p.x, 41, p.z); lamp.lookAt(tgt.x, 0, tgt.z); scene.add(lamp);
      lamps.push(lamp);
    }
    // Soft volumetric night floodlight beam aimed from lamp head down onto the track
    const bm = new THREE.Mesh(beamGeo, beamMat);
    bm.position.set(p.x, 41, p.z);
    const dir = V3(tgt.x - p.x, -41, tgt.z - p.z).normalize();
    bm.quaternion.setFromUnitVectors(V3(0, -1, 0), dir);
    bm.visible = false;
    scene.add(bm);
    beams.push(bm);
  }
  return { lamps, beams, beamMat };
}

function buildBlenderTrees(scene, spots) {
  const src = window.AssetVault && window.AssetVault.models.stadium_trees;
  if (!src) return false;
  const variants = [];
  src.children.forEach(c => variants.push(c));
  if (!variants.length) return false;

  // Group spots by variant and mount cleanly using cloned LOD groups (or InstancedMesh per primitive!)
  // one instanced mesh per tree part and square of ground: far fewer draw calls than two or three per tree,
  // and squares outside the view (or outside the shadow map) are still skipped
  const grp = new THREE.Group(); grp.name = 'trees'; const CELL = 110, cells = new Map();
  spots.forEach(([x, z, k], i) => {
    const vi = i % variants.length, v = variants[vi], o = new THREE.Object3D();
    o.rotation.copy(v.rotation); o.position.set(x, 0, z); o.rotation.y = (i * 2.39996) % TAU; o.scale.set(k * 0.95, k * (0.95 + (i % 5) * 0.08), k * 0.95); o.updateMatrix();
    const key = vi + '_' + Math.floor(x / CELL) + '_' + Math.floor(z / CELL); (cells.get(key) || cells.set(key, { vi, L: [] }).get(key)).L.push(o.matrix);
  });
  for (const { vi, L } of cells.values()) {
    const v = variants[vi], parts = []; v.updateMatrixWorld(true); const inv = v.matrixWorld.clone().invert();
    v.traverse(o => { if (o.isMesh) parts.push([o, inv.clone().multiply(o.matrixWorld)]); });
    for (const [o, local] of parts) {
      const g = new THREE.BufferGeometry(); for (const a in o.geometry.attributes) g.setAttribute(a, o.geometry.attributes[a]); g.setIndex(o.geometry.index); g.groups = o.geometry.groups;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const im = new THREE.InstancedMesh(g, o.material, L.length), m = new THREE.Matrix4(), box = new THREE.Box3(), sp = new THREE.Sphere();
      L.forEach((M, i) => { m.multiplyMatrices(M, local); im.setMatrixAt(i, m); sp.copy(o.geometry.boundingSphere).applyMatrix4(m); box.expandByPoint(sp.center.clone().addScalar(sp.radius)).expandByPoint(sp.center.clone().addScalar(-sp.radius)); });
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); im.frustumCulled = true; /* three.js turns this off for instances */ im.castShadow = o.castShadow; im.receiveShadow = o.receiveShadow; grp.add(im);
    }
  }
  scene.add(grp);
  return true;
}

// ---------------- Sculpted Thoroughbred Tack + 3D Catenary Leather Reins ----------------
function attachEnhancedTack(fit, headBone, noseP, headRest, tackMat) {
  const glb = window.AssetVault && window.AssetVault.cloneModel('racing_tack');
  if (glb) {
    let sad = null, bri = null;
    glb.traverse(o => {
      if (/SaddleGroup/i.test(o.name)) sad = o;
      if (/BridleGroup/i.test(o.name)) bri = o;
    });
    if (sad) { sad.position.set(0, -0.028, 0.01); sad.scale.set(0.97, 0.97, 0.97); fit.add(sad); }
    if (sad && !headBone) sad.traverse(o => { // stirrups come with the jockey's feet (jockey.js), girths with the horse's skin (horse2.js): drop the loose ones
      if (!o.isMesh) return; const nm = (o.material && o.material.name) || '';
      if (/Stainless|Elastic/i.test(nm)) { o.visible = false; return; }
      const strap = /Leather/i.test(nm), brass = /Brass/i.test(nm); if ((!strap && !brass) || o.geometry.userData.noStirrup || !o.geometry.index) return;
      const p = o.geometry.attributes.position, ix = o.geometry.index.array, keep = [];
      for (let t = 0; t < ix.length; t += 3) {
        let mx = 0, inZone = true, girth = strap;
        for (let k = 0; k < 3; k++) { const i = ix[t + k], x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); mx = Math.max(mx, x); if (z < 0.128 || z > 0.222 || y < 1.2 || y > 1.57) inZone = false; if (z < 0.25 || z > 0.29 || (x < 0.23 && y > 1.0 && y < 1.5)) girth = false; }
        if (!(inZone && mx > 0.24) && !girth) keep.push(ix[t], ix[t + 1], ix[t + 2]);
      }
      o.geometry.setIndex(keep); o.geometry.userData.noStirrup = true;
    });
    if (bri && headBone) headBone.add(bri);
    if (sad && bri) return true;
  }

  // Enhanced procedural leather saddle + stirrups + chrome irons + breastplate + full bridle
  const leather = new THREE.MeshPhysicalMaterial({ color: 0x160e0a, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.28 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdce2e8, metalness: 0.94, roughness: 0.14 });
  const girthW = new THREE.MeshStandardMaterial({ color: 0xeae7df, roughness: 0.8 });

  const sad = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 10, 0, TAU, 0, 0.95), leather);
  sad.scale.set(0.88, 0.28, 1.32); sad.position.set(0, 1.585, 0.06); sad.castShadow = true; fit.add(sad);
  const girth = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 6, 36), leather);
  girth.scale.set(0.305, 0.398, 1); girth.position.set(0, 1.236, 0.28); fit.add(girth);
  const overgirth = new THREE.Mesh(new THREE.TorusGeometry(1, 0.015, 6, 36), girthW);
  overgirth.scale.set(0.312, 0.405, 1); overgirth.position.set(0, 1.236, 0.15); fit.add(overgirth);

  // Stirrup leathers & chrome stirrup irons
  if (!headBone) return false;
  const strapGeo = new THREE.BoxGeometry(0.018, 0.36, 0.022);
  const ironGeo = new THREE.TorusGeometry(0.052, 0.008, 6, 14);
  for (const sgn of [-1, 1]) {
    const st = new THREE.Mesh(strapGeo, leather); st.position.set(sgn * 0.30, 1.38, 0.16); st.rotation.z = sgn * 0.18; fit.add(st);
    const ir = new THREE.Mesh(ironGeo, chrome); ir.position.set(sgn * 0.33, 1.18, 0.18); ir.rotation.y = Math.PI / 2; fit.add(ir);
  }

  // Full bridle (noseband + cheekpieces + browband + stainless snaffle bit rings)
  const ny = noseP[1] - headRest[1], nz = noseP[2] - headRest[2];
  const nb = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.012, 6, 18), leather);
  nb.position.set(0, ny, nz); nb.rotation.x = 0.85; nb.scale.set(0.95, 1.25, 1); headBone.add(nb);
  const bitGeo = new THREE.TorusGeometry(0.036, 0.006, 6, 14);
  const cheekGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.56, 6);
  for (const sgn of [-1, 1]) {
    const ch = new THREE.Mesh(cheekGeo, leather); ch.position.set(sgn * 0.095, ny * 0.4, nz * 0.42); ch.rotation.x = 0.72; headBone.add(ch);
    const br = new THREE.Mesh(bitGeo, chrome); br.position.set(sgn * 0.096, ny - 0.08, nz + 0.05); br.rotation.y = Math.PI / 2; headBone.add(br);
  }
  return false;
}

function create3DReins(root) {
  const segs = 10;
  // Two smooth curved leather ribbons (left & right rein) with real thickness!
  const makeRibbon = () => {
    const pos = new Float32Array((segs + 1) * 2 * 3);
    const idx = [];
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1b120c, roughness: 0.42, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    return m;
  };
  const grp = new THREE.Group();
  const L = makeRibbon(), Rr = makeRibbon();
  grp.add(L, Rr);
  root.add(grp);
  return { grp, L, R: Rr, segs };
}

const _rv1 = new THREE.Vector3(), _rv2 = new THREE.Vector3(), _rm4 = new THREE.Matrix4();
function update3DReins(H) {
  if (!H.reins3D) return;
  H.root.updateMatrixWorld(true);
  const inv = _rm4.copy(H.root.matrixWorld).invert();
  const mouth = H.mouth.getWorldPosition(_rv1).applyMatrix4(inv);
  const hl = H.J.bones.jhandL.localToWorld(_rv2.copy(H.handL)).applyMatrix4(inv).clone();
  const hr = H.J.bones.jhandR.localToWorld(_rv2.copy(H.handR)).applyMatrix4(inv).clone();

  const fill = (mesh, a, b, sag) => {
    const arr = mesh.geometry.attributes.position.array;
    const N = H.reins3D.segs;
    const halfW = 0.0085;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag;
      const z = a.z + (b.z - a.z) * t;
      const k = i * 6;
      arr[k] = x; arr[k + 1] = y - halfW; arr[k + 2] = z;
      arr[k + 3] = x; arr[k + 4] = y + halfW; arr[k + 5] = z;
    }
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  };
  const sag = 0.045 * (1 - (H.push || 0) * 0.55);
  fill(H.reins3D.L, hl, V3(mouth.x - 0.074, mouth.y, mouth.z), sag);
  fill(H.reins3D.R, hr, V3(mouth.x + 0.074, mouth.y, mouth.z), sag);
}

// ---------------- Horse Warm Breath Steam System (Evening / Night / Rain) ----------------
function createBreathSystem(scene) {
  const N = 220;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), age = new Float32Array(N);
  for (let i = 0; i < N; i++) pos[i * 3 + 1] = -100;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aLife', new THREE.BufferAttribute(age, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute float aLife; varying float vL; void main(){ vL = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((130.0 / max(-mv.z, 1.0)) * (0.45 + (1.0 - aLife) * 1.6), 0.0, 44.0); }`,
    fragmentShader: `varying float vL; void main(){ if (vL <= 0.01) discard; float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.2) * sin(vL * 3.14159) * 0.24; gl_FragColor = vec4(0.92, 0.96, 1.0, a); }`
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  let idx = 0;
  return {
    emit(x, y, z, vx, vy, vz) {
      const i = idx = (idx + 1) % N;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      life[i] = rnd(0.55, 0.95); age[i] = 1.0;
    },
    update(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) { age[i] = 0; continue; }
        life[i] -= dt;
        vel[i * 3 + 1] += 0.9 * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        age[i] = Math.max(0, life[i]);
        if (life[i] <= 0) pos[i * 3 + 1] = -100;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aLife.needsUpdate = true;
    }
  };
}

// ---------------- First-Person Jockey Goggle Rain / Mud Splatter & Tear-Off Wipe FX ----------------
const GoggleFX = {
  specks: [],
  wipeX: -1,
  addSplatter(isMud, count = 1) {
    for (let k = 0; k < count; k++) {
      if (this.specks.length > 55) this.specks.shift();
      this.specks.push({
        x: Math.random(),
        y: rnd(0.08, 0.92),
        r: isMud ? rnd(3, 14) : rnd(2, 7),
        mud: isMud,
        life: isMud ? rnd(4.5, 8.0) : rnd(1.4, 2.8),
        maxL: isMud ? 6.5 : 2.2,
        vy: isMud ? rnd(0.002, 0.008) : rnd(0.08, 0.22),
      });
    }
    if (this.specks.filter(s => s.mud).length >= 18 && this.wipeX < 0) {
      this.wipeX = 0; // Trigger jockey tear-off visor strip wipe!
    }
  },
  clear() { this.specks.length = 0; this.wipeX = -1; },
  draw(ctx, w, h, dt, speedNorm) {
    if (this.wipeX >= 0) {
      this.wipeX += dt * 3.2;
      const wx = this.wipeX * w;
      this.specks = this.specks.filter(s => s.x * w > wx);
      const gr = ctx.createLinearGradient(wx - 80, 0, wx + 18, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.75, 'rgba(255,255,255,0.22)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(wx - 80, 0, 98, h);
      if (this.wipeX > 1.15) this.wipeX = -1;
    }
    for (let i = this.specks.length - 1; i >= 0; i--) {
      const s = this.specks[i];
      s.life -= dt;
      s.y += s.vy * dt * (1 + speedNorm * 0.8);
      if (s.life <= 0 || s.y > 1.05) { this.specks.splice(i, 1); continue; }
      const a = clamp(s.life / Math.min(1.0, s.maxL * 0.4), 0, 1);
      const px = s.x * w, py = s.y * h;
      if (s.mud) {
        ctx.fillStyle = `rgba(54,36,22,${(a * 0.68).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(px, py, s.r * 1.2, s.r * 0.85, s.x * 3, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(34,22,12,${(a * 0.45).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(px + s.r * 0.35, py + s.r * 0.25, s.r * 0.45, 0, TAU); ctx.fill();
      } else {
        // Glass raindrop with bright refracted rim
        ctx.fillStyle = `rgba(215,235,255,${(a * 0.22).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(px, py, s.r * 0.7, s.r * 1.9, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${(a * 0.38).toFixed(3)})`;
        ctx.lineWidth = 1; ctx.stroke();
      }
    }
  }
};

// ---------------- Paddock Showcase Arena Builder ----------------
function upgradePaddockScene(paddockScene, dirtTex) {
  const glb = window.AssetVault && window.AssetVault.cloneModel('paddock_ring');
  if (glb) {
    // Remove bare fallback disc/ring if present
    const toRemove = [];
    paddockScene.traverse(o => { if (o.userData && o.userData.fallbackPaddock) toRemove.push(o); });
    toRemove.forEach(o => o.parent && o.parent.remove(o));
    paddockScene.add(glb);
    return true;
  }
  // Enhanced procedural luxury paddock ring if GLB not loaded yet
  const g = new THREE.Group();
  g.userData.fallbackPaddock = true;
  const stone = new THREE.MeshStandardMaterial({ color: 0xbcb8ae, roughness: 0.72 });
  const emerald = new THREE.MeshStandardMaterial({ color: 0x0b3a22, roughness: 0.36, metalness: 0.25 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe4c27a, metalness: 0.9, roughness: 0.2 });
  const hedgeM = new THREE.MeshStandardMaterial({ color: 0x163d14, roughness: 0.92 });
  const curb = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.22, 8, 64), stone);
  curb.rotation.x = Math.PI / 2; curb.position.y = 0.08; g.add(curb);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(8.9, 9.1, 0.65, 48, 1, true), stone);
  wall.position.y = 0.32; g.add(wall);
  const hedge = new THREE.Mesh(new THREE.TorusGeometry(9.8, 0.65, 8, 48), hedgeM);
  hedge.rotation.x = Math.PI / 2; hedge.position.y = 0.45; g.add(hedge);
  const topRail = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.04, 8, 64), gold);
  topRail.rotation.x = Math.PI / 2; topRail.position.y = 1.45; g.add(topRail);
  const midRail = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.03, 6, 64), emerald);
  midRail.rotation.x = Math.PI / 2; midRail.position.y = 1.02; g.add(midRail);
  const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const post = new THREE.Mesh(postGeo, emerald);
    post.position.set(Math.cos(a) * 8.9, 1.05, Math.sin(a) * 8.9);
    g.add(post);
  }
  paddockScene.add(g);
  return false;
}

window.NeonFX = {
  getTrackMaps,
  upgradeTrackMaterial,
  buildWaterPond,
  buildRailGrass,
  buildCrowdSystem,
  buildGrandstand,
  buildStartingGate,
  buildGoalTower,
  buildJumbotron,
  buildLightTowers,
  buildBlenderTrees,
  attachEnhancedTack,
  create3DReins,
  update3DReins,
  createBreathSystem,
  GoggleFX,
  upgradePaddockScene,
};
})();
