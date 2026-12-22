// PostFX 2.0 (Neon Photorealistic Broadcast & Cinema Pipeline):
// HDR render target -> Multi-pass Dual-Filter Bloom (1/2 -> 1/4 -> 1/8) + Volumetric Sun God-Rays
// + Cinematic Bokeh DoF + Horse-Masked Depth Motion Blur + Speed Chromatic Aberration + ACES Filmic Grade
(function () {
'use strict';
const FSQ_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT_FS = `
uniform sampler2D tColor; uniform vec2 uTexel; uniform float uExposure, uThresh; varying vec2 vUv;
void main(){
  vec3 c = vec3(0.0);
  c += texture2D(tColor, vUv + uTexel * vec2(-1.0,-1.0)).rgb;
  c += texture2D(tColor, vUv + uTexel * vec2( 1.0,-1.0)).rgb;
  c += texture2D(tColor, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(tColor, vUv + uTexel * vec2( 1.0, 1.0)).rgb;
  c *= 0.25 * uExposure;
  float l = max(max(c.r, c.g), c.b);
  float knee = 0.55;
  float soft = clamp(l - uThresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, l - uThresh) / max(l, 1e-4);
  gl_FragColor = vec4(c * max(contrib, 0.0), 1.0);
}`;

const BLUR_FS = `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 0.227027;
  c += (texture2D(tSrc, vUv + uDir * 1.3846).rgb + texture2D(tSrc, vUv - uDir * 1.3846).rgb) * 0.3162162;
  c += (texture2D(tSrc, vUv + uDir * 3.2308).rgb + texture2D(tSrc, vUv - uDir * 3.2308).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const GODRAY_FS = `
uniform sampler2D tColor, tDepth;
uniform vec2 uSunUV;
uniform vec3 uSunTint;
uniform float uGodRay, uTime;
varying vec2 vUv;
float h12(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uTime) * 43758.5453); }
void main(){
  if (uGodRay <= 0.001) { gl_FragColor = vec4(0.0); return; }
  vec2 delta = (vUv - uSunUV) * (1.0 / 12.0) * 0.85;
  vec2 uv = vUv - delta * h12(vUv * 412.0);
  float illum = 1.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    uv -= delta;
    vec2 suv = clamp(uv, 0.001, 0.999);
    float d = texture2D(tDepth, suv).r;
    float skyMask = step(0.9992, d);
    vec3 s = texture2D(tColor, suv).rgb * skyMask;
    acc += s * illum;
    illum *= 0.84;
  }
  float distFade = exp(-length(vUv - uSunUV) * 1.75);
  gl_FragColor = vec4(acc * (uGodRay * 0.065 * distFade) * uSunTint, 1.0);
}`;

const NB = 10;
const COMP_FS = `
uniform sampler2D tColor, tDepth, tBloom, tBloom2, tGodRay;
uniform mat4 uInvVP, uPrevVP;
uniform float uBlur, uExposure, uBloom, uVig, uNear, uFar, uTime, uGrain, uSat;
uniform float uDof, uFocus, uChroma, uGradeMode;
uniform vec2 uTexel;
uniform vec4 uBox[${NB}]; uniform vec2 uBoxD[${NB}]; uniform int uNBox;
varying vec2 vUv;

float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 pfxRRT(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 color){
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color *= uExposure / 0.6; color = I * color; color = pfxRRT(color); color = O * color; return clamp(color, 0.0, 1.0);
}
vec3 toSRGB(vec3 c){ return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }

void main(){
  float d = texture2D(tDepth, vUv).r;
  float z = linZ(d);
  vec3 col = texture2D(tColor, vUv).rgb;

  // 1. Subtle radial Chromatic Aberration during sprint / whip surge
  if (uChroma > 0.0002) {
    vec2 dir = (vUv - 0.5) * uChroma;
    col.r = texture2D(tColor, vUv + dir).r;
    col.b = texture2D(tColor, vUv - dir).b;
  }

  // 2. Cinematic Bokeh Depth of Field (Paddock / Pre-race Hero / Close-up Replay)
  if (uDof > 0.005) {
    float coc = clamp(abs(z - uFocus) / max(uFocus * 0.95, 2.5), 0.0, 1.0) * uDof;
    if (coc > 0.05) {
      vec3 bAcc = col; float wSum = 1.0;
      float rad = coc * 5.2;
      float ang0 = hash(vUv * 513.0) * 6.28318;
      for (int i = 0; i < 8; i++) {
        float a = ang0 + float(i) * 0.785398;
        float r = (mod(float(i), 2.0) < 0.5 ? 0.55 : 1.0) * rad;
        vec2 suv = clamp(vUv + vec2(cos(a), sin(a)) * uTexel * r, 0.001, 0.999);
        float sz = linZ(texture2D(tDepth, suv).r);
        float scoc = clamp(abs(sz - uFocus) / max(uFocus * 0.95, 2.5), 0.0, 1.0);
        float w = (sz >= z * 0.85 || scoc > 0.2) ? 1.0 : 0.15;
        bAcc += texture2D(tColor, suv).rgb * w; wSum += w;
      }
      col = mix(col, bAcc / wSum, smoothstep(0.05, 0.35, coc));
    }
  }

  // 3. Horse-masked Camera Motion Blur
  if (uBlur > 0.0) {
    float keep = 0.0;
    for (int i = 0; i < ${NB}; i++) {
      if (i >= uNBox) break;
      vec4 b = uBox[i];
      if (vUv.x > b.x && vUv.x < b.z && vUv.y > b.y && vUv.y < b.w && z > uBoxD[i].x && z < uBoxD[i].y) keep = 1.0;
    }
    vec4 wp = uInvVP * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); wp /= wp.w;
    keep *= smoothstep(0.02, 0.09, wp.y); // the turf inside the box still blurs: no sharp rectangle around the horse
    vec4 pp = uPrevVP * wp; vec2 puv = pp.xy / pp.w * 0.5 + 0.5;
    vec2 vel = (vUv - puv) * uBlur * (1.0 - keep);
    if (d >= 0.99999) vel *= 0.35;
    float L = length(vel); if (L > 0.048) vel *= 0.048 / L;
    if (length(vel) > 0.0008) {
      vec3 acc = col; float wsum = 1.0; float j = hash(vUv * 731.0) - 0.5;
      for (int i = 1; i <= 8; i++) {
        float t = (float(i) + j) / 8.0 - 0.5;
        vec2 suv = clamp(vUv + vel * t, 0.001, 0.999);
        float sz = linZ(texture2D(tDepth, suv).r);
        float w = sz < z * 0.75 ? 0.0 : 1.0;
        acc += texture2D(tColor, suv).rgb * w; wsum += w;
      }
      col = acc / wsum;
    }
  }

  // 4. Dual-tier Bloom (tight halo + wide atmospheric glow) + Volumetric Sun Shafts
  vec3 bloom = texture2D(tBloom, vUv).rgb * 0.55 + texture2D(tBloom2, vUv).rgb * 0.65;
  col += bloom * uBloom / max(uExposure, 1e-3);
  col += texture2D(tGodRay, vUv).rgb / max(uExposure, 1e-3);

  // 5. ACES Filmic Tone Mapping & Time-of-Day Broadcast Color Grade
  col = aces(col);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // Subtle split-toning: Day (crisp emerald/warm sun), Evening (golden amber/violet shadow), Night (stadium cool/warm)
  if (uGradeMode > 1.5) {
    // Night: crisp deep blue shadows, crisp warm floodlight highlights
    col = mix(col * vec3(0.92, 0.97, 1.08), col * vec3(1.05, 1.01, 0.96), smoothstep(0.25, 0.80, lum));
  } else if (uGradeMode > 0.5) {
    // Evening: golden-hour cinema
    col = mix(col * vec3(0.95, 0.93, 1.04), col * vec3(1.10, 1.00, 0.88), smoothstep(0.20, 0.78, lum));
  } else {
    // Day: JRA crisp broadcast punch
    col = mix(col * vec3(0.98, 1.00, 1.03), col * vec3(1.03, 1.01, 0.97), smoothstep(0.30, 0.85, lum));
  }
  col = mix(vec3(lum), col, uSat);
  // Subtle S-curve contrast
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);

  vec2 q = vUv - 0.5;
  col *= 1.0 - uVig * dot(q, q) * 1.55;
  col = toSRGB(clamp(col, 0.0, 1.0));
  col += (hash(vUv * 1000.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`;

let R, rt, bA, bB, bC, bD, grRT, quad, sceneQ, camQ, mBright, mBlur, mGod, mComp, enabled = true, w = 1, h = 1;
let features = { bloom: true, godRays: true, dof: true, motionBlur: true };
const prevVP = new THREE.Matrix4(), curVP = new THREE.Matrix4(), invVP = new THREE.Matrix4();
let havePrev = false;

function mkRT(W, H, depth, samples) {
  const t = new THREE.WebGLRenderTarget(W, H, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: !!depth
  });
  if (depth) { t.depthTexture = new THREE.DepthTexture(W, H); t.depthTexture.type = THREE.UnsignedIntType; }
  if (samples) t.samples = samples;
  return t;
}

function init(renderer) {
  R = renderer;
  const gl2 = renderer.capabilities.isWebGL2;
  rt = mkRT(2, 2, true, gl2 ? 4 : 0);
  bA = mkRT(2, 2); bB = mkRT(2, 2);
  bC = mkRT(2, 2); bD = mkRT(2, 2);
  grRT = mkRT(2, 2);
  sceneQ = new THREE.Scene(); camQ = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  mBright = new THREE.ShaderMaterial({
    vertexShader: FSQ_VS, fragmentShader: BRIGHT_FS,
    uniforms: { tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uThresh: { value: 0.98 } },
    depthTest: false, depthWrite: false, toneMapped: false
  });
  mBlur = new THREE.ShaderMaterial({
    vertexShader: FSQ_VS, fragmentShader: BLUR_FS,
    uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } },
    depthTest: false, depthWrite: false, toneMapped: false
  });
  mGod = new THREE.ShaderMaterial({
    vertexShader: FSQ_VS, fragmentShader: GODRAY_FS,
    uniforms: {
      tColor: { value: null }, tDepth: { value: null },
      uSunUV: { value: new THREE.Vector2(0.5, 0.7) },
      uSunTint: { value: new THREE.Color(0xffe6b8) },
      uGodRay: { value: 0.0 }, uTime: { value: 0 }
    },
    depthTest: false, depthWrite: false, toneMapped: false
  });

  const boxes = [], boxd = [];
  for (let i = 0; i < NB; i++) { boxes.push(new THREE.Vector4()); boxd.push(new THREE.Vector2()); }
  mComp = new THREE.ShaderMaterial({
    vertexShader: FSQ_VS, fragmentShader: COMP_FS,
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      tColor: { value: null }, tDepth: { value: null }, tBloom: { value: null }, tBloom2: { value: null }, tGodRay: { value: null },
      uInvVP: { value: invVP }, uPrevVP: { value: prevVP },
      uBlur: { value: 0 }, uExposure: { value: 1 }, uBloom: { value: 0.22 }, uVig: { value: 0.34 },
      uNear: { value: 0.3 }, uFar: { value: 4000 }, uTime: { value: 0 }, uGrain: { value: 0.010 }, uSat: { value: 1.09 },
      uDof: { value: 0.0 }, uFocus: { value: 7.0 }, uChroma: { value: 0.0 }, uGradeMode: { value: 0.0 },
      uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      uBox: { value: boxes }, uBoxD: { value: boxd }, uNBox: { value: 0 }
    }
  });
  quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mComp);
  quad.frustumCulled = false;
  sceneQ.add(quad);
}

function setSize(W, H) {
  w = Math.max(2, W | 0); h = Math.max(2, H | 0);
  rt.setSize(w, h);
  const qw = Math.max(2, w >> 2), qh = Math.max(2, h >> 2);
  const ew = Math.max(2, w >> 3), eh = Math.max(2, h >> 3);
  bA.setSize(qw, qh); bB.setSize(qw, qh);
  bC.setSize(ew, eh); bD.setSize(ew, eh);
  grRT.setSize(qw, qh);
  mBright.uniforms.uTexel.value.set(1 / w, 1 / h);
  mComp.uniforms.uTexel.value.set(1 / w, 1 / h);
}

function pass(mat, target) { quad.material = mat; R.setRenderTarget(target); R.render(sceneQ, camQ); }
const HBOX = new THREE.Box3(new THREE.Vector3(-0.8, -0.1, -1.9), new THREE.Vector3(0.8, 2.75, 2.1));
const _b = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3(), _sunW = new THREE.Vector3();

function render(scene, camera, opts) {
  if (!enabled) { R.setRenderTarget(null); R.render(scene, camera); havePrev = false; return; }
  opts = opts || {};
  R.setRenderTarget(rt); R.render(scene, camera);

  // Dual-tier Kawase-like multi-scale bloom
  const doBloom = features.bloom && (opts.bloom === undefined || opts.bloom > 0.001);
  if (doBloom) {
    mBright.uniforms.tColor.value = rt.texture; mBright.uniforms.uExposure.value = R.toneMappingExposure; pass(mBright, bA);
    mBlur.uniforms.tSrc.value = bA.texture; mBlur.uniforms.uDir.value.set(1.5 / bA.width, 0); pass(mBlur, bB);
    mBlur.uniforms.tSrc.value = bB.texture; mBlur.uniforms.uDir.value.set(0, 1.5 / bA.height); pass(mBlur, bA);
    // Wide 1/8 mip pass
    mBlur.uniforms.tSrc.value = bA.texture; mBlur.uniforms.uDir.value.set(2.2 / bC.width, 0); pass(mBlur, bD);
    mBlur.uniforms.tSrc.value = bD.texture; mBlur.uniforms.uDir.value.set(0, 2.2 / bC.height); pass(mBlur, bC);
  }

  // Screen-space volumetric Sun Shafts (God-Rays)
  let grAmt = 0;
  if (features.godRays && opts.sunDir && opts.godRay > 0.001) {
    camera.updateMatrixWorld();
    _sunW.copy(camera.position).addScaledVector(opts.sunDir, 2000);
    _sunW.project(camera);
    if (_sunW.z < 1.0) {
      const sx = _sunW.x * 0.5 + 0.5, sy = _sunW.y * 0.5 + 0.5;
      const onScr = 1.0 - Math.min(1.0, Math.max(Math.abs(sx - 0.5) - 0.45, Math.abs(sy - 0.5) - 0.45) * 1.4);
      grAmt = Math.max(0, onScr) * opts.godRay;
      mGod.uniforms.uSunUV.value.set(sx, sy);
    }
  }
  mGod.uniforms.tColor.value = rt.texture;
  mGod.uniforms.tDepth.value = rt.depthTexture;
  mGod.uniforms.uGodRay.value = grAmt;
  if (opts.sunTint) mGod.uniforms.uSunTint.value.copy(opts.sunTint);
  mGod.uniforms.uTime.value = (mGod.uniforms.uTime.value + 0.37) % 100;
  pass(mGod, grRT);

  // Motion blur matrices
  camera.updateMatrixWorld();
  curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  invVP.copy(curVP).invert();

  const U = mComp.uniforms;
  U.uBlur.value = (features.motionBlur && havePrev && opts.blur) ? opts.blur : 0;
  if (!havePrev) prevVP.copy(curVP);
  U.uNear.value = camera.near; U.uFar.value = camera.far;

  let n = 0;
  if (opts.boxes && U.uBlur.value > 0) {
    const camPos = camera.getWorldPosition(_c);
    for (const o of opts.boxes) {
      if (n >= NB) break;
      o.updateMatrixWorld(); _b.copy(HBOX).applyMatrix4(o.matrixWorld);
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0, inFront = false;
      for (let i = 0; i < 8; i++) {
        _v.set(i & 1 ? _b.max.x : _b.min.x, i & 2 ? _b.max.y : _b.min.y, i & 4 ? _b.max.z : _b.min.z).applyMatrix4(curVP);
        const behind = _v.z > 1; if (!behind) inFront = true;
        const sx = behind ? (_v.x > 0 ? 0 : 1) : _v.x * 0.5 + 0.5, sy = behind ? (_v.y > 0 ? 0 : 1) : _v.y * 0.5 + 0.5;
        x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
      }
      if (!inFront) continue;
      const near = _b.distanceToPoint(camPos);
      const sz = _b.getSize(_v).length();
      U.uBox.value[n].set(x0, y0, x1, y1); U.uBoxD.value[n].set(Math.max(0, near - 0.5), near + sz + 0.5); n++;
    }
  }
  U.uNBox.value = n;
  U.tColor.value = rt.texture; U.tDepth.value = rt.depthTexture;
  U.tBloom.value = bA.texture; U.tBloom2.value = bC.texture; U.tGodRay.value = grRT.texture;
  U.uExposure.value = R.toneMappingExposure;
  U.uTime.value = (U.uTime.value + 0.618) % 100;
  U.uBloom.value = doBloom ? (opts.bloom !== undefined ? opts.bloom : 0.22) : 0;
  U.uDof.value = features.dof ? (opts.dof || 0) : 0;
  if (opts.focus) U.uFocus.value = opts.focus;
  U.uChroma.value = opts.chroma || 0;
  if (opts.gradeMode !== undefined) U.uGradeMode.value = opts.gradeMode;

  pass(mComp, null);
  prevVP.copy(curVP); havePrev = true;
}

window.PostFX = {
  init, setSize, render, features,
  reset() { havePrev = false; },
  setEnabled(v) { enabled = v; havePrev = false; },
  setSamples(n) { if (rt && R.capabilities.isWebGL2 && rt.samples !== n) { rt.samples = n; rt.dispose(); } }, // edge smoothing of the main picture: 4 / 2 / 0
  get enabled() { return enabled; },
  uniforms() { return mComp.uniforms; }
};
})();
