/* AssetVault: Zero-dependency glTF 2.0 (.glb) + Cycles PBR Texture & Skybox Loader for JOCKEY EYE.
   Automatically discovers Blender 4.x Colab assets via assets/manifest.json and gracefully falls back
   to Neon procedural assets if not yet generated or running under file://. */
(function () {
'use strict';

const CT = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
// Materials whose Blender colour came from a noise node lose it in the glTF export and would render white.
// These are the base colours from colab_blender/scripts (linear), used only when the GLB carries none.
const LOST_COLOR = {
  TreeBark: [0.18, 0.13, 0.09, 1],
  Tree_Green_LeafA: [0.13, 0.28, 0.10, 1], Tree_Green_LeafB: [0.20, 0.38, 0.12, 1],
  Tree_Gold_LeafA: [0.56, 0.42, 0.08, 1], Tree_Gold_LeafB: [0.72, 0.56, 0.12, 1],
  Tree_Russet_LeafA: [0.44, 0.16, 0.07, 1], Tree_Russet_LeafB: [0.58, 0.24, 0.09, 1],
  Concrete: [0.68, 0.67, 0.63, 1], DarkConcrete: [0.28, 0.30, 0.32, 1],
  PaddockTurf: [0.12, 0.32, 0.10, 1], PaddockSand: [0.42, 0.35, 0.26, 1], CurbStone: [0.72, 0.70, 0.65, 1], BoxwoodHedge: [0.06, 0.22, 0.06, 1],
  GoalFlowers: [0.86, 0.20, 0.28, 1],
};
const COMP_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function readAccessor(json, bin, idx) {
  const a = json.accessors[idx];
  const bv = json.bufferViews[a.bufferView];
  const T = CT[a.componentType];
  const n = NC[a.type];
  const bpc = COMP_BYTES[a.componentType];
  const baseOff = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const stride = bv.byteStride || 0;
  let arr;
  if (!stride || stride === n * bpc) {
    arr = new T(bin, baseOff, a.count * n).slice();
  } else {
    arr = new T(a.count * n);
    const dv = new DataView(bin);
    for (let i = 0; i < a.count; i++) {
      const o = baseOff + i * stride;
      for (let k = 0; k < n; k++) {
        const p = o + k * bpc;
        if (a.componentType === 5126) arr[i * n + k] = dv.getFloat32(p, true);
        else if (a.componentType === 5123) arr[i * n + k] = dv.getUint16(p, true);
        else if (a.componentType === 5121) arr[i * n + k] = dv.getUint8(p);
        else if (a.componentType === 5125) arr[i * n + k] = dv.getUint32(p, true);
        else if (a.componentType === 5122) arr[i * n + k] = dv.getInt16(p, true);
        else arr[i * n + k] = dv.getInt8(p);
      }
    }
  }
  return { arr, n, count: a.count, norm: !!a.normalized, ct: a.componentType };
}

async function decodeEmbeddedImage(json, bin, imgIdx, isSRGB) {
  const im = json.images[imgIdx];
  if (!im || im.bufferView === undefined) return null;
  const bv = json.bufferViews[im.bufferView];
  const slice = new Uint8Array(bin, bv.byteOffset || 0, bv.byteLength);
  const blob = new Blob([slice], { type: im.mimeType || 'image/png' });
  const url = URL.createObjectURL(blob);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const tex = new THREE.Texture(img);
      tex.flipY = false;
      tex.encoding = isSRGB ? THREE.sRGBEncoding : THREE.LinearEncoding;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

async function parseGLB(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('Invalid GLB header');
  let off = 12, json = null, bin = null;
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)));
    else if (type === 0x004E4942) bin = buf.slice(off + 8, off + 8 + len);
    off += 8 + len;
  }
  if (!json) throw new Error('Missing GLB JSON chunk');

  // Decode embedded textures if any
  const texCache = {};
  async function getTex(texInfo, isSRGB) {
    if (!texInfo || texInfo.index === undefined) return null;
    const key = texInfo.index + (isSRGB ? '_s' : '_l');
    if (texCache[key] !== undefined) return texCache[key];
    const tdef = json.textures && json.textures[texInfo.index];
    if (!tdef || tdef.source === undefined) return (texCache[key] = null);
    const tex = await decodeEmbeddedImage(json, bin, tdef.source, isSRGB);
    texCache[key] = tex;
    return tex;
  }

  // Build materials
  const materials = [];
  for (const md of (json.materials || [])) {
    const pbr = md.pbrMetallicRoughness || {};
    const bc = pbr.baseColorFactor || (!pbr.baseColorTexture && LOST_COLOR[md.name]) || [1, 1, 1, 1];
    const ext = md.extensions || {};
    const emStr = (ext.KHR_materials_emissive_strength && ext.KHR_materials_emissive_strength.emissiveStrength) || 1.0;
    const cc = ext.KHR_materials_clearcoat;

    const map = await getTex(pbr.baseColorTexture, true);
    const mrMap = await getTex(pbr.metallicRoughnessTexture, false);
    const nrmMap = await getTex(md.normalTexture, false);
    const aoMap = await getTex(md.occlusionTexture, false);
    const emMap = await getTex(md.emissiveTexture, true);

    const opts = {
      name: md.name || '',
      color: new THREE.Color(bc[0], bc[1], bc[2]),
      metalness: pbr.metallicFactor !== undefined ? pbr.metallicFactor : 0.0,
      roughness: pbr.roughnessFactor !== undefined ? pbr.roughnessFactor : 0.5,
      side: md.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      transparent: md.alphaMode === 'BLEND' || bc[3] < 0.99,
      opacity: bc[3],
    };
    if (map) opts.map = map;
    if (mrMap) { opts.metalnessMap = mrMap; opts.roughnessMap = mrMap; }
    if (nrmMap) opts.normalMap = nrmMap;
    if (aoMap) opts.aoMap = aoMap;
    if (emMap) opts.emissiveMap = emMap;
    if (md.emissiveFactor) {
      opts.emissive = new THREE.Color(md.emissiveFactor[0], md.emissiveFactor[1], md.emissiveFactor[2]);
      opts.emissiveIntensity = emStr;
    }
    let mat;
    if (cc && cc.clearcoatFactor > 0) {
      opts.clearcoat = cc.clearcoatFactor;
      opts.clearcoatRoughness = cc.clearcoatRoughnessFactor || 0.1;
      mat = new THREE.MeshPhysicalMaterial(opts);
    } else {
      mat = new THREE.MeshStandardMaterial(opts);
    }
    materials.push(mat);
  }
  const defaultMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.6 });

  // Build mesh primitives
  function buildMeshGroup(meshIdx) {
    const md = json.meshes[meshIdx];
    const grp = new THREE.Group();
    grp.name = md.name || `Mesh_${meshIdx}`;
    for (let pi = 0; pi < md.primitives.length; pi++) {
      const p = md.primitives[pi];
      const geo = new THREE.BufferGeometry();
      const pos = readAccessor(json, bin, p.attributes.POSITION);
      geo.setAttribute('position', new THREE.BufferAttribute(pos.arr, 3));
      if (p.attributes.NORMAL !== undefined) {
        geo.setAttribute('normal', new THREE.BufferAttribute(readAccessor(json, bin, p.attributes.NORMAL).arr, 3));
      }
      if (p.attributes.TEXCOORD_0 !== undefined) {
        geo.setAttribute('uv', new THREE.BufferAttribute(readAccessor(json, bin, p.attributes.TEXCOORD_0).arr, 2));
      }
      let hasVCol = false;
      if (p.attributes.COLOR_0 !== undefined) {
        const col = readAccessor(json, bin, p.attributes.COLOR_0);
        const f = new Float32Array(col.count * 3);
        const div = col.ct === 5121 ? 255 : col.ct === 5123 ? 65535 : 1;
        for (let i = 0; i < col.count; i++) {
          // Subtle Cycles AO vertex color lift so shadows stay rich without crushing to pure black
          const r = col.arr[i * col.n] / div;
          const g = col.arr[i * col.n + 1] / div;
          const b = col.arr[i * col.n + 2] / div;
          f[i * 3]     = 0.38 + 0.62 * r;
          f[i * 3 + 1] = 0.38 + 0.62 * g;
          f[i * 3 + 2] = 0.38 + 0.62 * b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(f, 3));
        hasVCol = true;
      }
      if (p.indices !== undefined) {
        geo.setIndex(new THREE.BufferAttribute(readAccessor(json, bin, p.indices).arr, 1));
      }
      if (p.attributes.NORMAL === undefined) geo.computeVertexNormals();
      geo.computeBoundingSphere();

      let mat = p.material !== undefined ? materials[p.material] : defaultMat;
      if (hasVCol && !mat.vertexColors) {
        mat = mat.clone();
        mat.vertexColors = true;
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (md.primitives.length === 1) mesh.name = md.name || '';
      grp.add(mesh);
    }
    return grp.children.length === 1 ? grp.children[0] : grp;
  }

  // Build scene node hierarchy
  const nodes = (json.nodes || []).map((nd, i) => {
    let obj;
    if (nd.mesh !== undefined) {
      obj = buildMeshGroup(nd.mesh);
      if (nd.name) obj.name = nd.name;
    } else {
      obj = new THREE.Group();
      obj.name = nd.name || `Node_${i}`;
    }
    if (nd.matrix) {
      const m = new THREE.Matrix4().fromArray(nd.matrix);
      m.decompose(obj.position, obj.quaternion, obj.scale);
    } else {
      if (nd.translation) obj.position.fromArray(nd.translation);
      if (nd.rotation) obj.quaternion.fromArray(nd.rotation);
      if (nd.scale) obj.scale.fromArray(nd.scale);
    }
    return obj;
  });

  (json.nodes || []).forEach((nd, i) => {
    if (nd.children) nd.children.forEach(c => nodes[i].add(nodes[c]));
  });

  const root = new THREE.Group();
  const sc = json.scenes && json.scenes[json.scene || 0];
  const topNodes = sc && sc.nodes ? sc.nodes : [];
  topNodes.forEach(i => root.add(nodes[i]));
  return root;
}

function b64ToBuf(b64) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

function loadTexture(url, { srgb = true, repeat = true, flipY = true, anisotropy = 8 } = {}) {
  return new Promise((resolve) => {
    const img = new Image();
    if (!/^data:/i.test(url)) img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.encoding = srgb ? THREE.sRGBEncoding : THREE.LinearEncoding;
      tex.flipY = flipY;
      tex.anisotropy = anisotropy;
      if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      else tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

const vault = {
  ready: false,
  manifest: null,
  models: {},
  horsePBR: {},
  textures: {},
  hdri: {},
  loadedCount: 0,
  totalCount: 0,
  sourceMode: 'procedural', // 'blender' when Colab assets are loaded

  async loadFromEmbedded(B, onProgress) {
    const jobs = [];
    for (const [k, b64] of Object.entries(B.models || {})) jobs.push({ type: 'model', k, data: b64 });
    for (const [k, url] of Object.entries(B.horse_pbr || {})) jobs.push({ type: 'horse_pbr', k, data: url });
    for (const [k, url] of Object.entries(B.textures || {})) jobs.push({ type: 'texture', k, data: url });
    for (const [k, url] of Object.entries(B.hdri || {})) jobs.push({ type: 'hdri', k, data: url });
    this.totalCount = jobs.length;
    let done = 0;
    await Promise.all(jobs.map(async (j) => {
      try {
        if (j.type === 'model') {
          this.models[j.k] = await parseGLB(b64ToBuf(j.data));
          this.loadedCount++;
        } else if (j.type === 'horse_pbr') {
          const tex = await loadTexture(j.data, { srgb: false, repeat: false, flipY: false, anisotropy: 8 });
          if (tex) { this.horsePBR[j.k] = tex; this.loadedCount++; }
        } else if (j.type === 'texture') {
          const isAlbedo = j.k.includes('albedo');
          const tex = await loadTexture(j.data, { srgb: isAlbedo, repeat: true, flipY: true, anisotropy: 16 });
          if (tex) { this.textures[j.k] = tex; this.loadedCount++; }
        } else if (j.type === 'hdri') {
          const tex = await loadTexture(j.data, { srgb: true, repeat: false, flipY: true, anisotropy: 4 });
          if (tex) { tex.mapping = THREE.EquirectangularReflectionMapping; this.hdri[j.k] = tex; this.loadedCount++; }
        }
      } catch (err) {
        console.warn('[AssetVault] Embedded load failed:', j.k, err);
      } finally {
        done++;
        if (onProgress) onProgress(done, jobs.length, j.k);
      }
    }));
    if (this.loadedCount > 0) {
      this.ready = true;
      this.sourceMode = `Blender ${B.blender_version || '4.2.3 LTS'} (${this.loadedCount} assets)`;
    }
    return this;
  },

  async init(onProgress) {
    // on the web the embedded copy is already downloaded with the page: do not fetch the same assets again (about 24 MB, too much for phones)
    const onWeb = location.protocol !== 'file:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (location.protocol === 'file:' || (onWeb && window.BLENDER_ASSETS)) {
      if (window.BLENDER_ASSETS) return this.loadFromEmbedded(window.BLENDER_ASSETS, onProgress);
      this.sourceMode = 'procedural (file://)';
      return this;
    }
    try {
      const res = await fetch('assets/manifest.json?_=' + Date.now());
      if (!res.ok) {
        if (window.BLENDER_ASSETS) return this.loadFromEmbedded(window.BLENDER_ASSETS, onProgress);
        return this;
      }
      const manifest = await res.json();
      this.manifest = manifest;

      const jobs = [];
      for (const [k, url] of Object.entries(manifest.models || {})) {
        jobs.push({ type: 'model', k, url });
      }
      for (const [k, url] of Object.entries(manifest.horse_pbr || {})) {
        jobs.push({ type: 'horse_pbr', k, url });
      }
      for (const [k, url] of Object.entries(manifest.textures || {})) {
        jobs.push({ type: 'texture', k, url });
      }
      for (const [k, url] of Object.entries(manifest.hdri || {})) {
        jobs.push({ type: 'hdri', k, url });
      }
      this.totalCount = jobs.length;
      if (!jobs.length) return this;

      let done = 0;
      await Promise.all(jobs.map(async (j) => {
        try {
          if (j.type === 'model') {
            const r = await fetch(j.url);
            if (r.ok) {
              const buf = await r.arrayBuffer();
              this.models[j.k] = await parseGLB(buf);
              this.loadedCount++;
            }
          } else if (j.type === 'horse_pbr') {
            const tex = await loadTexture(j.url, { srgb: false, repeat: false, flipY: false, anisotropy: 8 });
            if (tex) { this.horsePBR[j.k] = tex; this.loadedCount++; }
          } else if (j.type === 'texture') {
            const isAlbedo = j.k.includes('albedo');
            const tex = await loadTexture(j.url, { srgb: isAlbedo, repeat: true, flipY: true, anisotropy: 16 });
            if (tex) { this.textures[j.k] = tex; this.loadedCount++; }
          } else if (j.type === 'hdri') {
            const tex = await loadTexture(j.url, { srgb: true, repeat: false, flipY: true, anisotropy: 4 });
            if (tex) {
              tex.mapping = THREE.EquirectangularReflectionMapping;
              this.hdri[j.k] = tex;
              this.loadedCount++;
            }
          }
        } catch (err) {
          console.warn('[AssetVault] Failed loading', j.url, err);
        } finally {
          done++;
          if (onProgress) onProgress(done, jobs.length, j.k);
        }
      }));

      if (this.loadedCount > 0) {
        this.ready = true;
        this.sourceMode = `Blender ${manifest.blender_version || '4.2'} (${this.loadedCount} assets)`;
      }
    } catch (e) {
      // No manifest yet -> clean procedural fallback
    }
    return this;
  },

  cloneModel(name) {
    const src = this.models[name];
    return src ? src.clone(true) : null;
  },

  hasModel(name) { return !!this.models[name]; },
  hasHorsePBR() { return !!(this.horsePBR.horse_normal || this.horsePBR.horse_ao); },
};

window.AssetVault = vault;
})();
