/* JOCKEY EYE 〜伝説への挑戦〜  (all races, horses and people are fictional) */
(() => {
'use strict';
THREE.ColorManagement.legacyMode = false;

// ================= utils =================
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const rnd = (a, b) => a + Math.random() * (b - a);
const irnd = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const $ = id => document.getElementById(id);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function wpick(list) { let s = 0; for (const x of list) s += x.w; let r = Math.random() * s; for (const x of list) { r -= x.w; if (r <= 0) return x; } return list[list.length - 1]; }
function damp(a, b, lambda, dt) { return lerp(a, b, 1 - Math.exp(-lambda * dt)); }
function fmtTime(t) { const m = Math.floor(t / 60); const s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ================= DATA =================
const COATS = [
  { name: '鹿毛', body: 0x6e3b1d, mane: 0x15100d, leg: 0x17110e, w: 30 },
  { name: '黒鹿毛', body: 0x3b2316, mane: 0x0d0a08, leg: 0x100c0a, w: 18 },
  { name: '青鹿毛', body: 0x221813, mane: 0x0a0807, leg: 0x0b0908, w: 10 },
  { name: '青毛', body: 0x141417, mane: 0x08080a, leg: 0x0a0a0c, w: 5 },
  { name: '栗毛', body: 0x9c5023, mane: 0x8c4520, leg: 0x914b22, w: 22 },
  { name: '栃栗毛', body: 0x6f3a1b, mane: 0xd0ae74, leg: 0x6c391b, w: 6 },
  { name: '芦毛', body: 0xbab7b1, mane: 0x8e8b86, leg: 0x6e6b67, w: 10 },
  { name: '白毛', body: 0xf1eee7, mane: 0xf3f0e9, leg: 0xebe7df, w: 2 },
];
const SEXES = [{ name: '牡', w: 50 }, { name: '牝', w: 40 }, { name: 'セン', w: 10 }];
const DISTS = [
  { name: '短距離', key: 0, w: 24 }, { name: 'マイル', key: 1, w: 28 },
  { name: '中距離', key: 2, w: 30 }, { name: '長距離', key: 3, w: 18 }];
const SURFS = [{ name: '芝', w: 55 }, { name: 'ダート', w: 30 }, { name: '万能', w: 15 }];
const RANKS = [
  { name: 'S', base: 88, w: 6 }, { name: 'A', base: 79, w: 16 }, { name: 'B', base: 70, w: 28 },
  { name: 'C', base: 61, w: 30 }, { name: 'D', base: 52, w: 20 }];
const TRAITS = {
  '逃げ脚': '序盤のダッシュ力が高い',
  '鬼の末脚': '最後の直線で爆発的に伸びる',
  '鉄の心臓': 'スタミナが15%多い',
  '雨の申し子': '道悪でむしろ速くなる',
  '不屈の闘志': '競り合うと粘り強くなる',
  '内ラチ巧者': '内側を走るとスタミナ消費減',
  '大外一気': '直線で外を走ると伸びる',
  '風よけ上手': '他馬の後ろで消耗が少ない',
  'ゲート名人': '好スタートの判定が広い',
  '鞭に応える': '鞭の効果が大きい',
  '気分屋': '日によって能力が大きく揺れる',
  'ロングスパート': '早めに仕掛けても止まらない',
};
const STAT_KEYS = [['spd', 'スピード'], ['sta', 'スタミナ'], ['pow', 'パワー'], ['kire', '瞬発力'], ['guts', '根性']];
const STYLES = ['逃げ', '先行', '差し', '追込'];
const WAKU_COL = [0xf5f5f5, 0x1a1a1a, 0xd92b2b, 0x2456c9, 0xf2cf1d, 0x1f9a4a, 0xf08a1c, 0xf27aa6];
const WAKU_TXT = ['#111', '#fff', '#fff', '#fff', '#111', '#fff', '#111', '#111'];

const RACES = [
  { name: '疾風スプリントステークス', surf: '芝', dist: 1200, cat: 0 },
  { name: '暁光カップ', surf: '芝', dist: 1400, cat: 0 },
  { name: '翠嵐マイルチャンピオンシップ', surf: '芝', dist: 1600, cat: 1 },
  { name: '蒼天賞', surf: '芝', dist: 1800, cat: 1 },
  { name: '白銀記念', surf: '芝', dist: 2000, cat: 2 },
  { name: '月華賞', surf: '芝', dist: 2200, cat: 2 },
  { name: '天翔ダービー', surf: '芝', dist: 2400, cat: 3 },
  { name: '星霜ステークス', surf: '芝', dist: 3000, cat: 3 },
  { name: '砂嵐スプリント', surf: 'ダート', dist: 1200, cat: 0 },
  { name: '雷鳴ダートマイル', surf: 'ダート', dist: 1600, cat: 1 },
  { name: '砂塵チャンピオンカップ', surf: 'ダート', dist: 1800, cat: 1 },
  { name: '紅蓮ナイトクラシック', surf: 'ダート', dist: 2000, cat: 2 },
  { name: '大樹記念', surf: 'ダート', dist: 2400, cat: 3 },
];
const LEGENDS = [
  ['ソウテンノキバ', '12戦無敗。影すら踏ませぬ逃げで時代を支配した怪物。', '逃げ'],
  ['ギンガイッセン', '直線一気の銀の閃光。大外から全頭を撫で斬りにした伝説。', '追込'],
  ['ハヤテノミコト', '好位から抜け出す完璧なレース運び。負けを知らない優等生。', '先行'],
  ['コクヨウノオウ', '漆黒の馬体に底なしのスタミナ。泥の中でも衰えぬ王者。', '先行'],
  ['テンマノツルギ', '中団から鋭く伸びる剣の末脚。三冠を獲った歴史的名馬。', '差し'],
  ['ホウオウノツバサ', '飛ぶように走ると言われた天才。上がり最速を連発した。', '差し'],
  ['クレナイノカクメイ', '紅の馬体が先頭で輝く。並ばれてから二度伸びる勝負根性。', '逃げ'],
  ['シンキロウノヒメ', '牝馬ながら牡馬を蹴散らした女王。蜃気楼のように差し切る。', '差し'],
];
const FILLER = ['リンドウブルー', 'カゼノシルベ', 'ナギサノウタ', 'ホシフルヨル', 'トキノハグルマ', 'アオイホノオ', 'ミナモノツバサ', 'ヒバナステップ',
  'シロガネノソラ', 'コハクノヒカリ', 'ユキワリソウ', 'ツムジカゼ', 'サクラノコダマ', 'イナズマバレット', 'ハルカゼロンド', 'クロガネトリガー',
  'モエギノミチ', 'アカツキノカネ', 'ヨゾラノトビラ', 'ルリイロノユメ', 'ハガネノココロ', 'カスミノムコウ', 'ソラノオクリモノ', 'タイヨウノカケラ',
  'ミドリノセイザ', 'ウミカゼライン', 'ハナビラフラッグ', 'ツキミヤグラ', 'ヒカリノワダチ', 'ギンノスズラン', 'カエデノミライ', 'ホムラノマイ',
  'フブキノトモシビ', 'ムラサキノカゼ', 'アマオトリズム', 'テンクウノウタゲ', 'ナナイロパレード', 'オボロヅキヨ', 'シノノメハート', 'ホウキボシ'];
const NAME_A = ['ハヤテ', 'ソラ', 'ホシ', 'カゼ', 'ヒカリ', 'イカズチ', 'ツキ', 'アカネ', 'シロガネ', 'ミライ', 'コハク', 'ヨアケ', 'サクラ', 'アオ', 'グレン'];
const NAME_B = ['ノツバサ', 'ノキセキ', 'ランナー', 'ブレイブ', 'ノホコリ', 'マーチ', 'ノユウキ', 'スター', 'ノカナタ', 'ストーム', 'ノチカイ', 'ロード', 'ハート'];
const CONDS = [{ name: '良', m: 1, w: 55 }, { name: '稍重', m: 0.993, w: 22 }, { name: '重', m: 0.985, w: 14 }, { name: '不良', m: 0.975, w: 9 }];

// ================= audio =================
const AU = {
  ctx: null, on: true, master: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = C;
      this.master = C.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(C.destination);
      const len = C.sampleRate * 2; const b = C.createBuffer(1, len, C.sampleRate); const d = b.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 3; }
      this.noise = b;
      const mk = (type, f, q, g) => {
        const s = C.createBufferSource(); s.buffer = b; s.loop = true;
        const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const gn = C.createGain(); gn.gain.value = g; s.connect(fl); fl.connect(gn); gn.connect(this.master); s.start();
        return { f: fl, g: gn };
      };
      this.crowd = mk('bandpass', 900, 0.7, 0); this.crowd2 = mk('bandpass', 2200, 1.2, 0);
      this.wind = mk('highpass', 1200, 0.5, 0); this.rumble = mk('lowpass', 140, 0.8, 0);
    } catch (e) { this.ctx = null; }
  },
  setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? 0.8 : 0; if (!v && window.speechSynthesis) speechSynthesis.cancel(); },
  t() { return this.ctx ? this.ctx.currentTime : 0; },
  set(node, v, tc = 0.2) { if (this.ctx && node) node.g.gain.setTargetAtTime(v, this.ctx.currentTime, tc); },
  hoof(vol, pitch = 1, isDirt = false) {
    const C = this.ctx; if (!C) return; const t = C.currentTime;
    const s = C.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = (isDirt ? 1.15 : 0.62) * pitch;
    const f = C.createBiquadFilter(); f.type = isDirt ? 'bandpass' : 'lowpass'; f.frequency.value = (isDirt ? 980 : 400) * pitch; f.Q.value = isDirt ? 0.9 : 1.0;
    const g = C.createGain(); g.gain.setValueAtTime(vol * (isDirt ? 1.15 : 1.0), t); g.gain.exponentialRampToValueAtTime(0.001, t + (isDirt ? 0.11 : 0.09));
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.12);
    const o = C.createOscillator(); o.frequency.setValueAtTime((isDirt ? 115 : 88) * pitch, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.09);
    const g2 = C.createGain(); g2.gain.setValueAtTime(vol * (isDirt ? 0.72 : 1.05), t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(g2); g2.connect(this.master); o.start(t); o.stop(t + 0.13);
  },
  tone(freq, dur, type = 'square', vol = 0.15, when = 0, slide = 0) {
    const C = this.ctx; if (!C) return; const t = C.currentTime + when;
    const o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3000;
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  brass(freq, dur, when, vol = 0.09) {
    const C = this.ctx; if (!C) return; const t = C.currentTime + when;
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(2600, t + 0.06); f.frequency.linearRampToValueAtTime(1400, t + dur);
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.04); g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    f.connect(g); g.connect(this.master);
    for (const det of [-6, 0, 7]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.1); }
  },
  fanfare() { // original melody
    const N = n => 261.63 * Math.pow(2, n / 12);
    const seq = [[7, .18], [7, .18], [12, .36], [11, .18], [12, .18], [16, .54], [14, .18], [12, .18], [14, .18], [19, .36], [16, .18], [19, .18], [24, .9]];
    let t = 0; for (const [n, d] of seq) { this.brass(N(n), d * 0.95, t); this.brass(N(n - 12), d * 0.95, t, 0.05); t += d; }
    this.tone(N(0) / 2, 0.9, 'triangle', 0.12, t - 0.9); return t;
  },
  clang() { const C = this.ctx; if (!C) return; for (const f of [180, 271, 413, 620]) this.tone(f, 0.5, 'square', 0.05, 0, 0.6); const t = C.currentTime; const s = C.createBufferSource(); s.buffer = this.noise; const g = C.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); const f = C.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900; s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 0.4); },
  whoosh(vol = 0.35) { const C = this.ctx; if (!C) return; const t = C.currentTime; const s = C.createBufferSource(); s.buffer = this.noise; const f = C.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.22); const g = C.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.16); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.32); },
  crack(vol = 1) { const C = this.ctx; if (!C) return; const t = C.currentTime; const s = C.createBufferSource(); s.buffer = this.noise; const f = C.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; const g = C.createGain(); g.gain.setValueAtTime(0.9 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.06);
    const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.09); const g2 = C.createGain(); g2.gain.setValueAtTime(0.45 * vol, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g2); g2.connect(this.master); o.start(t); o.stop(t + 0.13); },
  whip() { const C = this.ctx; if (!C) return; const t = C.currentTime; const s = C.createBufferSource(); s.buffer = this.noise; const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.08); const g = C.createGain(); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.12); },
  blip(f = 880) { this.tone(f, 0.08, 'square', 0.08); },
  ding() { this.tone(1318, 0.12, 'triangle', 0.15); this.tone(1760, 0.25, 'triangle', 0.12, 0.08); },
  heart() { this.tone(60, 0.12, 'sine', 0.5); this.tone(55, 0.14, 'sine', 0.4, 0.16); },
  jingle(win) {
    const N = n => 523.25 * Math.pow(2, n / 12);
    const seq = win ? [0, 4, 7, 12, 7, 12, 16] : [0, -2, -5, -7];
    seq.forEach((n, i) => this.brass(N(n), win && i === seq.length - 1 ? 0.8 : 0.16, i * 0.15, 0.07));
  },
};
// Commentary voice
const VOICE = {
  v: null, on: true,
  init() { if (!window.speechSynthesis) return; const set = () => { const vs = speechSynthesis.getVoices(); this.v = vs.find(v => /ja/i.test(v.lang) && /Nanami|Keita|Google/i.test(v.name)) || vs.find(v => /ja/i.test(v.lang)) || null; }; set(); speechSynthesis.onvoiceschanged = set; },
  say(text, urgent) {
    if (!window.speechSynthesis || !AU.on || !this.on || !this.v) return;
    if (urgent) speechSynthesis.cancel(); else if (speechSynthesis.speaking || speechSynthesis.pending) return;
    const u = new SpeechSynthesisUtterance(text); u.voice = this.v; u.lang = 'ja-JP'; u.rate = 1.35; u.pitch = 1.05; u.volume = 0.9; speechSynthesis.speak(u);
  },
};

// ================= renderer & scene =================
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const HAS_POST = !!window.PostFX && new URLSearchParams(location.search).get('post') !== '0' && renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')); if (HAS_POST) PostFX.init(renderer);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 4000);
const tvCam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 4000);
const photoCam = new THREE.PerspectiveCamera(12, 16 / 9, 0.5, 4000);
const fx = $('fx'); const fxc = fx.getContext('2d');
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (HAS_POST) { const sz = renderer.getDrawingBufferSize(new THREE.Vector2()); PostFX.setSize(sz.x, sz.y); }
  fx.width = w; fx.height = h;
}
window.addEventListener('resize', resize); resize();
const isTouch = matchMedia('(pointer:coarse)').matches;

// ---------- textures ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function speckle(g, w, h, n, cols, smin, smax) { for (let i = 0; i < n; i++) { g.fillStyle = pick(cols); const s = rnd(smin, smax); g.fillRect(Math.random() * w, Math.random() * h, s, s); } }
const turfTex = canvasTex(512, 512, (g, w, h) => {
  for (let y = 0; y < h; y += 1) { const band = Math.floor(y / 128) % 2; g.fillStyle = band ? '#3c7a2a' : '#5b9f3d'; g.fillRect(0, y, w, 1); }
  speckle(g, w, h, 26000, ['#2f6a22', '#5aa03d', '#3a7a29', '#62a844', '#356f26'], 1, 2.4);
  g.globalAlpha = 0.08; for (let i = 0; i < 40; i++) { g.fillStyle = '#7a6a3a'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, rnd(4, 14), rnd(2, 6), 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
}, true);
const dirtTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#6a4c32'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 30000, ['#5c412a', '#7a5a3e', '#523a26', '#86664a', '#664a31'], 1, 2.6);
  g.globalAlpha = 0.18; for (let i = 0; i < 260; i++) { g.fillStyle = '#5a4028'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, rnd(2, 5), rnd(3, 7), 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
}, true);
const grassTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#3d6e2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a8034'; g.fillRect(0, 0, w / 2, h); speckle(g, w, h, 9000, ['#335f22', '#4b7d34', '#2d561e', '#557f38'], 1, 3); }, true);
const crowdTex = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#1d1f26'; g.fillRect(0, 0, w, h);
  const cols = ['#e8e3d8', '#d9534f', '#3b6fd8', '#f2c94c', '#2d2d33', '#7a7f8a', '#e28a3b', '#5bb36a', '#c9c3b6', '#111'];
  for (let y = 4; y < h; y += 9) for (let x = 2; x < w; x += 6) { if (Math.random() < 0.88) { g.fillStyle = pick(cols); g.fillRect(x + rnd(-1, 1), y + rnd(-1, 1), 4, 4); g.fillStyle = '#e6c3a3'; g.fillRect(x + 0.5, y - 3, 3, 3); } }
}, true);
const winTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8f949c'; g.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 32) for (let x = 6; x < w; x += 24) { g.fillStyle = Math.random() < 0.7 ? '#28323f' : '#5e7389'; g.fillRect(x, y, 16, 20); } }, true);
const fenceTex = canvasTex(1024, 64, (g, w, h) => {
  const cols = ['#1f6f43', '#155a35']; for (let i = 0; i < 8; i++) { g.fillStyle = cols[i % 2]; g.fillRect(i * 128, 0, 128, h); }
  g.fillStyle = '#f2efe6'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = ['JOCKEY EYE', '伝説への挑戦', 'TURF', 'G1', 'JOCKEY EYE', 'RACE DAY', '全力疾走', 'FINISH'];
  words.forEach((t, i) => g.fillText(t, i * 128 + 64, h / 2 + 2));
}, true);
const cloudTex = canvasTex(256, 128, (g, w, h) => {
  for (let i = 0; i < 26; i++) { const x = rnd(40, w - 40), y = rnd(50, h - 30), r = rnd(18, 42); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
});
function textTex(text, opts = {}) {
  const w = opts.w || 256, h = opts.h || 128;
  return canvasTex(w, h, (g) => { g.fillStyle = opts.bg || '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = opts.fg || '#111'; g.font = `900 ${opts.size || 80}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); if (opts.sub) { g.font = `700 ${opts.subSize || 18}px sans-serif`; g.fillText(opts.sub, w / 2, h - 16); } });
}

// ---------- sky / lights ----------
const skyUniforms = { cloud: { value: 0.55 }, cloudCol: { value: new THREE.Color(0xffffff) }, cloudShade: { value: new THREE.Color(0x8d9db3) }, sTime: { value: 0 }, top: { value: new THREE.Color(0x3a78c9) }, hor: { value: new THREE.Color(0xcfe3f2) }, bot: { value: new THREE.Color(0x8aa0a8) }, sunDir: { value: V3(0.3, 0.5, 0.8).normalize() }, sunCol: { value: new THREE.Color(0xfff2d0) }, sunSize: { value: 0.9993 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
  fragmentShader: `uniform vec3 top,hor,bot,sunDir,sunCol,cloudCol,cloudShade; uniform float sunSize, cloud, sTime; varying vec3 vP;
    float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * ns(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
    void main(){ vec3 d = normalize(vP); float h=d.y; vec3 c = h>0.0 ? mix(hor, top, pow(clamp(h,0.0,1.0),0.55)) : mix(hor, bot, clamp(-h*6.0,0.0,1.0));
      float sd = dot(d, normalize(sunDir));
      c += sunCol*pow(max(sd,0.0),64.0)*0.35 + sunCol*pow(max(sd,0.0),6.0)*0.10;
      // cumulus layer: project onto a flat cloud deck so clouds shrink toward the horizon
      if (h > 0.01 && cloud > 0.0) {
        vec2 uv = d.xz / (h + 0.06) * 1.1 + vec2(sTime * 0.004, sTime * 0.0015);
        float n = fbm(uv * 1.3);
        float cov = smoothstep(1.0 - cloud * 0.82, 1.0 - cloud * 0.82 + 0.22, n);
        float lit = clamp(fbm(uv * 1.3 + normalize(sunDir.xz + 1e-4) * 0.07) - n + 0.55, 0.0, 1.0);     // brighter edge toward the sun
        vec3 cc = mix(cloudShade, cloudCol, lit) + sunCol * pow(max(sd, 0.0), 8.0) * 0.25 * cov;
        float fade = smoothstep(0.01, 0.12, h);
        c = mix(c, cc, cov * fade * 0.95);
      }
      c += sunCol*smoothstep(sunSize,1.0,sd)*1.5;
      gl_FragColor = vec4(c,1.0); }`
}));
sky.renderOrder = -1; scene.add(sky);
const skyHdriMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, depthWrite: false, fog: false });
const skyHdri = new THREE.Mesh(new THREE.SphereGeometry(2950, 48, 24), skyHdriMat);
skyHdri.visible = false; skyHdri.renderOrder = -1; scene.add(skyHdri);
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
const envSkyMesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), sky.material);
envScene.add(envSkyMesh);
const envGround = new THREE.Mesh(new THREE.CircleGeometry(100, 32), new THREE.MeshBasicMaterial({ color: 0x3e5a2c })); envGround.rotation.x = -Math.PI / 2; envGround.position.y = -3; envScene.add(envGround);
let envRT = null;
function updateEnvMap(surf) {
  envGround.material.color.set(surf === 'ダート' ? 0x5a4632 : 0x3e5a2c);
  envSkyMesh.material = (skyHdri.visible && skyHdriMat.map) ? skyHdriMat : sky.material;
  if (envRT) envRT.dispose();
  envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  if (typeof paddock !== 'undefined') paddock.scene.environment = envRT.texture;
}
scene.fog = new THREE.Fog(0xcfe3f2, 250, 2200);
const hemi = new THREE.HemisphereLight(0xdfeeff, 0x4b5a32, 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);
const nightLights = new THREE.Group(); scene.add(nightLights);
const stars = (() => { const n = 1500, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = Math.random() * TAU, v = Math.acos(rnd(0.05, 1)); pos.set([Math.sin(v) * Math.cos(u) * 2500, Math.cos(v) * 2500, Math.sin(v) * Math.sin(u) * 2500], i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, depthWrite: false })); p.visible = false; p.renderOrder = 0; scene.add(p); return p; })();

// ================= TRACK =================
const TR = { Ls: 420, R: 115, W: 26 };
TR.C = 2 * TR.Ls + 2 * Math.PI * TR.R;
TR.sFinish = TR.Ls - 70;
const _tp = { x: 0, z: 0, dx: 0, dz: 1, nx: 1, nz: 0, turn: false };
function trackPos(s, d, o = _tp) {
  const { Ls, R, C } = TR; s = ((s % C) + C) % C; const r = R + d;
  if (s < Ls) { o.x = r; o.z = -Ls / 2 + s; o.dx = 0; o.dz = 1; o.nx = 1; o.nz = 0; o.turn = false; }
  else if (s < Ls + Math.PI * R) { const th = (s - Ls) / R; o.x = r * Math.cos(th); o.z = Ls / 2 + r * Math.sin(th); o.dx = -Math.sin(th); o.dz = Math.cos(th); o.nx = Math.cos(th); o.nz = Math.sin(th); o.turn = true; }
  else if (s < 2 * Ls + Math.PI * R) { const u = s - Ls - Math.PI * R; o.x = -r; o.z = Ls / 2 - u; o.dx = 0; o.dz = -1; o.nx = -1; o.nz = 0; o.turn = false; }
  else { const th = Math.PI + (s - 2 * Ls - Math.PI * R) / R; o.x = r * Math.cos(th); o.z = -Ls / 2 + r * Math.sin(th); o.dx = -Math.sin(th); o.dz = Math.cos(th); o.nx = Math.cos(th); o.nz = Math.sin(th); o.turn = true; }
  return o;
}
const env = {};
function ribbon(d0, d1, y0, y1, N, mat, vScale = 20, uMode = 'w') {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N * TR.C;
    const a = trackPos(s, d0, {}); const b = trackPos(s, d1, {});
    pos.push(a.x, y0, a.z, b.x, y1, b.z);
    const v = s / vScale; if (uMode === 'w') uv.push(0, v, 1, v); else uv.push(v, 0, v, 1);
    if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
function buildTrack() {
  // ground
  grassTex.repeat.set(300, 300);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, color: 0xb8c8a8 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.4; ground.receiveShadow = true; scene.add(ground);
  // track surface (NeonFX PBR Shader 2.0 + Cycles Turf/Dirt normal/roughness maps)
  env.trackMat = new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (window.NeonFX) NeonFX.upgradeTrackMaterial(env.trackMat);
  turfTex.repeat.set(1, 1);
  const track = ribbon(-1.2, TR.W + 1.2, 0, 0, 900, env.trackMat, 22);
  track.receiveShadow = true; scene.add(track); env.track = track;
  // infield
  const shape = new THREE.Shape();
  for (let i = 0; i <= 300; i++) { const p = trackPos(i / 300 * TR.C, -1.2, {}); if (i === 0) shape.moveTo(p.x, -p.z); else shape.lineTo(p.x, -p.z); }
  const inf = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, color: 0xd0dcc0 }));
  inf.rotation.x = -Math.PI / 2; inf.position.y = 0.01; inf.receiveShadow = true; scene.add(inf);
  // animated Fresnel pond & fountains + 3D grass verge along rails
  if (window.NeonFX) {
    env.water = NeonFX.buildWaterPond(scene);
    env.railGrass = NeonFX.buildRailGrass(scene, TR, trackPos);
    env.breath = NeonFX.createBreathSystem(scene);
  } else {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0x3a6f8f, roughness: 0.15, metalness: 0.3 }));
    pond.rotation.x = -Math.PI / 2; pond.scale.set(45, 120, 1); pond.position.set(10, 0.03, -30); scene.add(pond);
  }
  // rails
  const railMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.4 });
  for (const [d, h] of [[-0.6, 1.05], [TR.W + 0.6, 1.1]]) {
    const pts = []; for (let i = 0; i < 600; i++) { const p = trackPos(i / 600 * TR.C, d, {}); pts.push(V3(p.x, h, p.z)); }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 1200, 0.07, 6, true), railMat); rail.castShadow = true; scene.add(rail);
    const n = Math.floor(TR.C / 2.5); const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.05, h, 6), railMat, n);
    const m = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const p = trackPos(i * 2.5, d, {}); m.makeTranslation(p.x, h / 2, p.z); posts.setMatrixAt(i, m); }
    scene.add(posts);
  }
  // outer fence boards
  fenceTex.repeat.set(1, 1);
  const fence = ribbon(TR.W + 1.0, TR.W + 1.0, 0, 0, 900, new THREE.MeshStandardMaterial({ map: fenceTex, roughness: 0.7, side: THREE.FrontSide }), 128, 'l');
  { const p = fence.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (i % 2 === 1) p.setY(i, 0.9); p.needsUpdate = true; fence.geometry.computeVertexNormals(); }
  scene.add(fence);
  const fenceTex2 = fenceTex.clone(); fenceTex2.needsUpdate = true; fenceTex2.wrapS = THREE.RepeatWrapping; fenceTex2.repeat.set(-1, 1);
  scene.add(new THREE.Mesh(fence.geometry, new THREE.MeshStandardMaterial({ map: fenceTex2, roughness: 0.7, side: THREE.BackSide })));
  // apron in front of stands
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(30, 560), new THREE.MeshStandardMaterial({ color: 0x9c9a92, roughness: 0.9 }));
  apron.rotation.x = -Math.PI / 2; apron.position.set(TR.R + TR.W + 16, 0.02, 20); apron.receiveShadow = true; scene.add(apron);
  buildStands(); buildScenery(); buildBigScreen();
}
function buildStands() {
  const x0 = TR.R + TR.W + 30;
  const len = 420, zc = 30;
  env.crowdTex = crowdTex;
  if (window.NeonFX) {
    const res = NeonFX.buildGrandstand(scene, x0, zc, len, crowdTex, winTex, WAKU_COL);
    env.flags = res.flags;
    env.crowd3D = NeonFX.buildCrowdSystem(scene, x0, zc, len);
    return;
  }
  const g = new THREE.Group(); scene.add(g);
  const concrete = new THREE.MeshStandardMaterial({ color: 0xc9c6bd, roughness: 0.85 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(6, 4, len), concrete); base.position.set(x0 + 1, 2, zc); g.add(base);
  crowdTex.repeat.set(10, 3);
  const seatsGeo = new THREE.PlaneGeometry(len, 34); const seats = new THREE.Mesh(seatsGeo, new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.9 }));
  seats.position.set(x0 + 15, 14, zc); seats.rotation.order = 'YXZ'; seats.rotation.y = -Math.PI / 2; seats.rotation.x = -0.62; g.add(seats);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(40, 1.2, len + 10), new THREE.MeshStandardMaterial({ color: 0xe9e9ea, roughness: 0.5, metalness: 0.2 }));
  roof.position.set(x0 + 16, 34, zc); roof.rotation.z = -0.06; roof.castShadow = true; g.add(roof);
  const colGeo = new THREE.CylinderGeometry(0.5, 0.5, 34, 8);
  for (let z = -len / 2 + 20; z <= len / 2 - 20; z += 40) { const c = new THREE.Mesh(colGeo, concrete); c.position.set(x0 + 33, 17, zc + z); g.add(c); }
  winTex.repeat.set(16, 2);
  const back = new THREE.Mesh(new THREE.BoxGeometry(18, 40, len), [new THREE.MeshStandardMaterial({ map: winTex }), concrete, concrete, concrete, concrete, concrete]);
  back.position.set(x0 + 40, 20, zc); g.add(back);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xdddddd });
  env.flags = [];
  for (let i = 0; i < 9; i++) {
    const z = zc - len / 2 + 30 + i * 45; const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12, 6), poleMat); pole.position.set(x0 + 30, 41, z); g.add(pole);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.4, 8, 1), new THREE.MeshStandardMaterial({ color: WAKU_COL[i % 8], side: THREE.DoubleSide, roughness: 0.8 })); fl.position.set(x0 + 30, 45.5, z + 2); fl.rotation.y = Math.PI / 2; g.add(fl); env.flags.push(fl);
  }
}
function buildScenery() {
  // trees
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 4, 6);
  const leafGeo = (() => { // several overlapping noisy blobs merged into one canopy
    const parts = [[0, 0, 0, 3.2], [1.6, -0.6, 0.6, 2.2], [-1.5, -0.4, -0.5, 2.3], [0.3, 1.5, -0.3, 2.1], [-0.4, -0.8, 1.5, 2.0], [0.6, -0.5, -1.6, 2.0]];
    const pos = [], nrm = [], idx = []; let base = 0;
    for (const [cx, cy, cz, r] of parts) {
      const g = new THREE.IcosahedronGeometry(r, 3); const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const k = 1 + 0.16 * Math.sin(x * 2.1 + y * 1.3) * Math.sin(z * 1.9 - y * 0.7) + 0.08 * Math.sin(x * 5.3 + z * 4.1); P.setXYZ(i, x * k + cx, y * k * 0.92 + cy, z * k + cz); }
      g.computeVertexNormals(); const N = g.attributes.normal; const I = g.index ? g.index.array : null;
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); }
      if (I) for (const v of I) idx.push(v + base); else for (let i = 0; i < P.count; i++) idx.push(i + base);
      base += P.count;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); return g;
  })();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3524 }); const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const spots = [];
  for (let i = 0; i < 140; i++) { const a = Math.random() * TAU; const s = Math.random() * TR.C; const p = trackPos(s, rnd(-70, -22), {}); if (Math.abs(p.x - 10) < 52 && Math.abs(p.z + 30) < 125) continue; if (Math.abs(p.x + 40) < 30 && Math.abs(p.z - 40) < 30) continue; spots.push([p.x, p.z, rnd(0.7, 1.5)]); }
  for (let i = 0; i < 260; i++) { const s = Math.random() * TR.C; const p = trackPos(s, rnd(40, 160), {}); if (p.x > TR.R + 20 && Math.abs(p.z - 30) < 260) continue; spots.push([p.x, p.z, rnd(0.9, 2.0)]); }
  if (!window.NeonFX || !NeonFX.buildBlenderTrees(scene, spots)) {
    const tr = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length), lf = new THREE.InstancedMesh(leafGeo, leafMat, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); const col = new THREE.Color();
    spots.forEach(([x, z, k], i) => {
      m.compose(V3(x, 2 * k, z), q, sc.set(k, k, k)); tr.setMatrixAt(i, m);
      m.compose(V3(x, 6 * k, z), q.setFromEuler(new THREE.Euler(0, Math.random() * 3, 0)), sc.set(k, k * rnd(1, 1.5), k)); lf.setMatrixAt(i, m);
      const r = Math.random(); if (r < 0.5) col.setHSL(rnd(0.22, 0.3), rnd(0.35, 0.5), rnd(0.26, 0.36)); else if (r < 0.72) col.setHSL(rnd(0.14, 0.18), rnd(0.55, 0.7), rnd(0.4, 0.5)); else if (r < 0.9) col.setHSL(rnd(0.1, 0.13), rnd(0.6, 0.75), rnd(0.42, 0.5)); else col.setHSL(rnd(0.04, 0.08), rnd(0.5, 0.65), rnd(0.32, 0.4));
      lf.setColorAt(i, col);
    });
    lf.castShadow = true; scene.add(tr); scene.add(lf);
  }
  // mountains
  // horizon: a ring of distant tree canopies and city blocks, hazed by fog (no cartoon cone mountains)
  const bandTex = canvasTex(2048, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const x = Math.random() * w, bw = rnd(14, 60), bh = rnd(18, 70); g.fillStyle = pick(['#9aa4ad', '#a9b1b8', '#8f99a3', '#b8bec4']); g.fillRect(x, h - bh, bw, bh); g.fillStyle = 'rgba(60,80,100,.25)'; for (let yy = h - bh + 4; yy < h - 4; yy += 6) g.fillRect(x + 2, yy, bw - 4, 2); }
    for (let i = 0; i < 900; i++) { const x = Math.random() * w, r = rnd(6, 18), y = h - rnd(4, 34); g.fillStyle = pick(['#4c6b3c', '#5a7a44', '#6f8a4a', '#a08a3c', '#b8913a', '#8c6a34', '#3f5d34']); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.fillStyle = '#4a633a'; g.fillRect(0, h - 6, w, 6);
  }, true);
  bandTex.repeat.set(5, 1);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(900, 900, 70, 96, 1, true), new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, side: THREE.BackSide, depthWrite: false, fog: true, alphaTest: 0.02 }));
  band.position.set(0, 30, 0); scene.add(band);
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x7c8f86, roughness: 1 });
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * TAU + rnd(-0.08, 0.08), r = rnd(1500, 2000), w = rnd(260, 520), hh = rnd(40, 110);
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, Math.PI / 2), hillMat); hill.scale.set(w, hh, w * 0.6); hill.position.set(Math.cos(a) * r, -5, Math.sin(a) * r); scene.add(hill);
  }
  // clouds
  env.clouds = [];
  for (let i = 0; i < 26; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    const a = Math.random() * TAU, r = rnd(500, 1600); sp.position.set(Math.cos(a) * r, rnd(220, 480), Math.sin(a) * r); const s = rnd(220, 480); sp.scale.set(s, s / 2, 1); scene.add(sp); env.clouds.push(sp);
  }
  // light towers (night) + volumetric floodlight cones
  if (window.NeonFX) {
    const lt = NeonFX.buildLightTowers(scene, TR, trackPos);
    env.lamps = lt.lamps; env.beams = lt.beams; env.beamMat = lt.beamMat;
  } else {
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x777777 });
    env.lamps = [];
    for (let i = 0; i < 10; i++) {
      const s = i / 10 * TR.C + 40; const p = trackPos(s, TR.W + 10, {});
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 40, 6), towerMat); t.position.set(p.x, 20, p.z); scene.add(t);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 0.6), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff4dd, emissiveIntensity: 0 }));
      lamp.position.set(p.x, 41, p.z); lamp.lookAt(0, 0, 0); scene.add(lamp); env.lamps.push(lamp);
    }
  }
}
let bigRT = null;
function buildBigScreen() {
  bigRT = new THREE.WebGLRenderTarget(640, 360); bigRT.texture.encoding = THREE.sRGBEncoding;
  if (window.NeonFX) {
    env.bigScr = NeonFX.buildJumbotron(scene, bigRT);
    return;
  }
  const g = new THREE.Group(); g.position.set(-30, 0, 40); g.rotation.y = Math.PI / 2; scene.add(g);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(46, 27, 1.5), new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: 0.6 })); frame.position.y = 22; g.add(frame);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(43, 24.2), new THREE.MeshBasicMaterial({ map: bigRT.texture, toneMapped: false })); scr.position.set(0, 22, 0.8); g.add(scr); env.bigScr = scr;
  for (const x of [-14, 14]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 10, 1.5), new THREE.MeshStandardMaterial({ color: 0x333333 })); leg.position.set(x, 4, 0); g.add(leg); }
}

// ---------- per-race track furniture ----------
const furniture = new THREE.Group(); scene.add(furniture);
function clearGroup(gr) { while (gr.children.length) { const c = gr.children.pop(); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } }
function buildFurniture(D, s0) {
  clearGroup(furniture);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  // finish posts (Blender G1 Goal Tower or fallback)
  const fp = trackPos(TR.sFinish, -1.0, {});
  if (!window.NeonFX || !NeonFX.buildGoalTower(furniture, TR, trackPos)) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.5, 8), poleMat); post.position.set(fp.x, 2.25, fp.z); furniture.add(post);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.12, 24), new THREE.MeshStandardMaterial({ color: 0xd92b2b })); disc.rotation.z = Math.PI / 2; disc.position.set(fp.x, 4.9, fp.z); furniture.add(disc);
    const fp2 = trackPos(TR.sFinish, TR.W + 1.6, {});
    const post2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 0.5), poleMat); post2.position.set(fp2.x, 3, fp2.z); furniture.add(post2);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.4, 1.4), new THREE.MeshStandardMaterial({ color: 0xaaccee, metalness: 0.9, roughness: 0.1 })); mirror.position.set(fp2.x - 0.4, 5.4, fp2.z); furniture.add(mirror);
  }
  const line = new THREE.Mesh(new THREE.PlaneGeometry(TR.W + 2, 0.18), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  line.rotation.x = -Math.PI / 2; line.position.set(TR.R + TR.W / 2, 0.03, fp.z); furniture.add(line);
  // remaining distance poles
  for (let rem = 1600; rem >= 200; rem -= 200) {
    if (rem >= D) continue;
    const p = trackPos(s0 + D - rem, -1.0, {});
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), poleMat); pl.position.set(p.x, 1.6, p.z); furniture.add(pl);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshBasicMaterial({ map: textTex(String(rem), { w: 256, h: 128, size: 92, bg: rem <= 400 ? '#d92b2b' : '#ffffff', fg: rem <= 400 ? '#fff' : '#d92b2b' }), side: THREE.DoubleSide }));
    sign.position.set(p.x, 3.4, p.z); sign.rotation.y = Math.atan2(p.dx, p.dz) + Math.PI / 2; furniture.add(sign);
  }
}
// starting gate
let gate = null;
function buildGate(s0, n) {
  if (gate) { scene.remove(gate.g); }
  if (window.NeonFX) {
    gate = NeonFX.buildStartingGate(scene, s0, n, trackPos, textTex);
    return;
  }
  const g = new THREE.Group(); const p = trackPos(s0 + 1.6, 0, {});
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2c8a4a, roughness: 0.5, metalness: 0.3 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide });
  const W = 1.5, H = 3.1, Dp = 3.4; const doors = [];
  const width = n * W;
  for (let i = 0; i <= n; i++) { const x = 0.4 + i * W; const side = new THREE.Mesh(new THREE.BoxGeometry(0.12, H, Dp), frameMat); side.position.set(x, H / 2, -Dp / 2); g.add(side); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.5, Dp + 0.3), frameMat); top.position.set(0.4 + width / 2, H + 0.25, -Dp / 2); g.add(top);
  for (let i = 0; i < n; i++) {
    const x = 0.4 + i * W;
    for (const sgn of [0, 1]) {
      const piv = new THREE.Group(); piv.position.set(x + (sgn ? W : 0), 0, 0);
      const dm = new THREE.Mesh(new THREE.BoxGeometry(W / 2 - 0.04, 1.8, 0.06), doorMat); dm.position.set((sgn ? -1 : 1) * (W / 4), 1.3, 0); piv.add(dm); g.add(piv); doors.push({ piv, sgn });
      const num = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: textTex(String(i + 1), { w: 64, h: 64, size: 46 }) }));
      if (!sgn) { num.position.set(x + W / 2, H + 0.25, 0.17); g.add(num); }
    }
  }
  const m = new THREE.Matrix4(); const fwd = V3(p.dx, 0, p.dz), out = V3(p.nx, 0, p.nz); m.makeBasis(out, V3(0, 1, 0), fwd); g.quaternion.setFromRotationMatrix(m);
  g.position.set(p.x, 0, p.z);
  scene.add(g); gate = { g, doors, open: 0 };
}

// ================= HORSE MODEL =================
const geoCache = {};
function G(key, fn) { return geoCache[key] || (geoCache[key] = fn()); }
const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.6 });
const sockMat = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.6 });
const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0b896, roughness: 0.7 });
const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.6 });
const bootMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });
const tackMat = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.5 });
function silkTex(main, sub, pattern) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = main; g.fillRect(0, 0, w, h); g.fillStyle = sub;
    if (pattern === 'hoops') for (let y = 0; y < h; y += 32) g.fillRect(0, y + 10, w, 12);
    else if (pattern === 'stripes') for (let x = 0; x < w; x += 24) g.fillRect(x + 6, 0, 10, h);
    else if (pattern === 'sash') { g.save(); g.translate(w / 2, h / 2); g.rotate(0.7); g.fillRect(-w, -10, w * 2, 20); g.restore(); }
    else if (pattern === 'cross') { g.save(); g.translate(w / 2, h / 2); g.rotate(0.7); g.fillRect(-w, -8, w * 2, 16); g.rotate(-1.4); g.fillRect(-w, -8, w * 2, 16); g.restore(); }
    else if (pattern === 'dots') for (let y = 12; y < h; y += 30) for (let x = 12; x < w; x += 30) { g.beginPath(); g.arc(x + (y % 60 ? 15 : 0), y, 7, 0, TAU); g.fill(); }
    else if (pattern === 'halves') g.fillRect(w / 2, 0, w / 2, h);
  });
}
function clothTex(num, frame) {
  return canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#' + WAKU_COL[frame].toString(16).padStart(6, '0'); g.fillRect(0, 0, w, 16); g.fillRect(0, h - 16, w, 16);
    g.fillStyle = '#111'; g.font = '900 96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), w / 2, h / 2 + 4);
  });
}
function mesh(geo, mat, parent, x = 0, y = 0, z = 0, cast = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; if (parent) parent.add(m); return m; }
function orientY(m, dir) { m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize()); }
function makeLimb(len, r1, r2, mat) { const geo = G(`limb${len}_${r1}_${r2}`, () => { const g = new THREE.CylinderGeometry(r1, r2, len, 10, 1); g.translate(0, -len / 2, 0); return g; }); return new THREE.Mesh(geo, mat); }
function capsuleBetween(a, b, r, mat, parent) { const len = a.distanceTo(b); const geo = G(`cap${r}_${len.toFixed(2)}`, () => new THREE.CapsuleGeometry(r, Math.max(0.01, len - r * 2 + r * 0.5), 6, 10)); const m = mesh(geo, mat, parent); m.position.copy(a).add(b).multiplyScalar(0.5); orientY(m, b.clone().sub(a)); return m; }

function coatParams(c) {
  const sock = (c.socks || [0, 0, 0, 0]).map(v => v ? (Math.random() < 0.5 ? rnd(0.16, 0.24) : rnd(0.3, 0.44)) : 0);
  const grey = c.name === '芦毛', white = c.name === '白毛';
  return { body: c.body, points: c.leg, mane: c.mane, sockH: sock, blaze: !!c.blaze, dapple: grey ? 0.75 : 0,
    sheen: white || grey ? 0xffffff : 0xffd9b0, muzzle: white ? 0xc9a9a0 : grey ? 0x3a3533 : 0x2a2420 };
}
let _blobMat = null;
function blobMat() {
  if (_blobMat) return _blobMat;
  const t = canvasTex(64, 128, (g, w, h) => { g.clearRect(0, 0, w, h); const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x / (w - 1) - 0.5) * 2, v = (y / (h - 1) - 0.5) * 2; const r = Math.sqrt(u * u * 1.3 + v * v); const a = Math.pow(Math.max(0, 1 - r), 1.6); const i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 0; im.data[i + 3] = Math.round(255 * Math.min(1, a * 1.1)); } g.putImageData(im, 0, 0); });
  _blobMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
  return _blobMat;
}
function buildHorse(o) {
  const H = HorseKit.create(coatParams(o.coat));
  const root = H.root; const B = H.bones; const R0 = HorseKit.REST.body;
  H.body = H.bodyG;
  // soft contact shadow under the belly and legs: grounds the horse where the sun shadow map is too coarse
  const blob = new THREE.Mesh(G('blob', () => { const g = new THREE.PlaneGeometry(1.5, 3.4); g.rotateX(-Math.PI / 2); return g; }), blobMat());
  blob.position.set(0, 0.035, 0.05); blob.renderOrder = 1; root.add(blob); H.blob = blob;
  const tack = new THREE.Group(); tack.position.set(-R0[0], -R0[1], -R0[2]); B.body.add(tack); H.tack = tack;
  // fit group: maps the tack (built for the old trunk ellipse) onto this horse's barrel
  const fit = new THREE.Group(); tack.add(fit); let jkY = 1.66;
  if (H.trunk) { const T = H.trunk, sy = ((T.top - T.bot) / 2 + 0.008) / 0.395, sx = (T.half + 0.01) / 0.307, cy = (T.top + T.bot) / 2; fit.scale.set(sx, sy, 1); fit.position.set(0, cy - 1.236 * sy, -0.06); jkY = cy + (1.645 - 1.236) * sy + 0.015; }
  H.jkY = jkY;
  // saddle cloth: thin, draped over the back and both sides, number on each side
  const cloth = new THREE.Mesh(G('cloth3', () => {
    const pos = [], uv = [], idx = [], NU = 28, NV = 8;
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const u = i / NU * 2 - 1, v = j / NV, ph = u * 1.32, z = -0.22 + v * 0.58;
      const ry = 0.385 + 0.01 * Math.cos(ph * 2), rx = 0.298;
      pos.push(rx * Math.sin(ph) * 1.03, 1.236 + ry * Math.cos(ph) + 0.012, z - Math.abs(Math.sin(ph)) * 0.03);
      const ty = Math.min(1, Math.max(0, (Math.abs(ph) - 0.3) / 1.0));
      uv.push(u > 0 ? 1 - v : v, 1 - ty);
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b2 = a + NV + 1; idx.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }), new THREE.MeshStandardMaterial({ map: clothTex(o.num, o.frame), roughness: 0.85, side: THREE.DoubleSide }));
  cloth.castShadow = true; cloth.receiveShadow = true; fit.add(cloth);
  // racing saddle, stirrups, girth & full bridle (Blender GLB or Neon enhanced)
  const hd = HorseKit.REST.head;
  const np = H.noseP || [0, 1.64, 1.6];
  if (window.NeonFX) {
    NeonFX.attachEnhancedTack(fit, H.bridle ? null : B.head, np, hd, tackMat); // the skinned bridle comes with the horse
  } else {
    const sad = mesh(G('saddle3', () => { const g = new THREE.SphereGeometry(0.2, 18, 8, 0, TAU, 0, 0.9); g.scale(0.85, 0.28, 1.25); return g; }), tackMat, fit, 0, 1.585, 0.06); sad.receiveShadow = true;
    const girth = mesh(G('girth3', () => new THREE.TorusGeometry(1, 0.022, 6, 40)), tackMat, fit, 0, 1.236, 0.3, false); girth.scale.set(0.3, 0.395, 1);
    const nb = mesh(G('noseband2', () => { const g = new THREE.TorusGeometry(0.1, 0.012, 6, 18); return g; }), tackMat, B.head, 0, np[1] - hd[1], np[2] - hd[2], false); nb.rotation.x = 0.85; nb.scale.set(0.95, 1.25, 1);
  }
  // jockey: MakeHuman-derived skinned body in a racing crouch
  const J = JockeyKit.create(o.silk, WAKU_COL[o.frame]); H.J = J; if (H.tiny && J.tiny) H.tiny.push(...J.tiny);
  const jk = new THREE.Group(); jk.position.set(0, jkY, 0.0); tack.add(jk); H.jockey = jk;
  const jin = new THREE.Group(); const JS = HorseKit.model ? 1.13 : 1; jin.scale.setScalar(JS); jin.position.set(0, -1.66 * JS, 0.02); jk.add(jin); jin.add(J.root); H.jin = jin;
  H.handL = V3(0, -0.025, 0.07); H.handR = V3(0, -0.025, 0.07);
  H.whip = mesh(G('whip', () => { const g = new THREE.CylinderGeometry(0.006, 0.011, 0.68, 5); g.translate(0, 0.34, 0); return g; }), bootMat, J.bones.jhandR, 0.0, -0.02, 0.07, false);
  H.whip.rotation.x = -2.2;
  if (window.NeonFX) {
    H.reins3D = NeonFX.create3DReins(root);
    H.reins = H.reins3D.grp;
    if (H.farOff) H.farOff.push(H.reins, ...fit.children.filter(c => c !== cloth)); // saddle and reins are not drawn on distant horses
  } else {
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    H.reins = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x2a1d14 })); H.reins.frustumCulled = false; root.add(H.reins);
  }
  return H;
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m4 = new THREE.Matrix4();
function animHorse(H, g, amp, dt, lat) {
  HorseKit.anim(H, g, amp, dt, lat);
  const a = clamp(amp, 0, 1);
  // jockey absorbs motion: stays level while the horse bobs
  H.jockey.position.y = (H.jkY || 1.66) - H.bobY * 0.7 + a * 0.03 * Math.sin(TAU * (g + 0.25)) - (1 - a) * 0.14;
  H.jockey.position.z = -0.02 * Math.cos(TAU * g) * a - (1 - a) * 0.04;
  H.jockey.rotation.x = -H.pitch * 0.85 + (1 - a) * -0.32;
  // hands follow the horse's head nod (rein contact); bigger "push" when driving
  const JB = H.J.bones, push = (H.push || 0) * a, ph = Math.sin(TAU * (g + 0.72));
  const sw = a * (0.06 + 0.16 * push) * ph;
  JB.jupL.rotation.x = -sw * 1.2 - (1 - a) * 0.5; JB.jupR.rotation.x = -sw * 1.2 - (1 - a) * 0.5;
  JB.jloL.rotation.x = sw * 0.9 + (1 - a) * 0.6; JB.jloR.rotation.x = sw * 0.9 + (1 - a) * 0.6;
  JB.jchest.rotation.x = -a * 0.03 * ph - push * 0.05; JB.jhead.rotation.x = a * 0.04 * ph + (1 - a) * 0.15;
  // ---- whip: wind-up over the shoulder, fast strike to the quarters, follow-through ----
  let lift = 0;
  if (H.wa >= 0) {
    const t = H.wa; H.wa += dt;
    if (t < 0.30) lift = 1.25 * smooth(t / 0.30);
    else if (t < 0.40) lift = lerp(1.25, -0.9, smooth((t - 0.30) / 0.10));
    else lift = lerp(-0.9, 0, smooth(clamp((t - 0.40) / 0.32, 0, 1)));
    if (t < 0.36 && H.wa >= 0.36 && H.onStrike) { const f = H.onStrike; H.onStrike = null; f(); }
    if (H.wa > 0.75) H.wa = -1;
  }
  H.whipLift = lift;
  // (jupR: -x raises the arm overhead, +x sweeps it back to the quarters)
  JB.jupR.rotation.x -= lift; JB.jloR.rotation.x += Math.max(0, lift) * 0.25;
  JB.jchest.rotation.y = lift * 0.08; JB.jhead.rotation.y = Math.max(0, lift) * 0.1;
  H.whip.rotation.x = -2.2 + Math.max(0, lift) * 0.4 - Math.max(0, -lift) * 0.5;
  // horse reacts to the stick: ears pin, neck stretches, tail flicks; decays over ~1 s
  if (H.react > 0) {
    const r = H.react; H.react = Math.max(0, r - dt * 1.1);
    const B = H.bones, e = Math.sin(Math.min(1, (1 - r) * 6) * Math.PI * 0.5) * r;
    B.earL.rotation.x -= e * 0.7; B.earR.rotation.x -= e * 0.7;
    B.neck1.rotation.x -= e * 0.07; B.head.rotation.x += e * 0.12;
    B.tail1.rotation.z += Math.sin((1 - r) * 30) * r * 0.35; B.tail2.rotation.z += Math.sin((1 - r) * 30 - 0.8) * r * 0.3;
  }
}
// start a whip action on any horse; effect lands at the strike frame
function startWhip(h, onStrike) {
  const H = h.H; if (H.wa >= 0 && H.wa < 0.5) return false;
  H.wa = 0; H.onStrike = () => {
    H.react = 1;
    if (onStrike) onStrike();
    if (R && R.player && !R.demo) { const dist = camera.position.distanceTo(H.root.position); if (h.isPlayer) AU.crack(1); else if (dist < 25) AU.crack(clamp(1 - dist / 25, 0, 1) * 0.5); }
  };
  if (h.isPlayer) AU.whoosh(0.3);
  return true;
}
function updateReins(H) {
  if (H.isFar) return;
  if (H.reins3D && window.NeonFX) { NeonFX.update3DReins(H); return; }
  H.root.updateMatrixWorld(true);
  const inv = _m4.copy(H.root.matrixWorld).invert();
  const arr = H.reins.geometry.attributes.position.array;
  const mouth = H.mouth.getWorldPosition(_v1).applyMatrix4(inv);
  const hl = H.J.bones.jhandL.localToWorld(_v2.copy(H.handL)); hl.applyMatrix4(inv);
  arr[0] = hl.x; arr[1] = hl.y; arr[2] = hl.z; arr[3] = mouth.x - 0.1; arr[4] = mouth.y; arr[5] = mouth.z;
  const hr = H.J.bones.jhandR.localToWorld(_v2.copy(H.handR)); hr.applyMatrix4(inv);
  arr[6] = hr.x; arr[7] = hr.y; arr[8] = hr.z; arr[9] = mouth.x + 0.1; arr[10] = mouth.y; arr[11] = mouth.z;
  H.reins.geometry.attributes.position.needsUpdate = true;
}
function disposeHorse(H) {
  HorseKit.dispose(H); scene.remove(H.root);
  H.root.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m && m.map && m.map !== turfTex && m.map !== HorseKit.shared().strand && !(window.AssetVault && Object.values(AssetVault.horsePBR).includes(m.map))) m.map.dispose(); if (m && m !== hoofMat && m !== sockMat && m !== skinMat && m !== whiteMat && m !== bootMat && m !== tackMat) m.dispose(); }); } });
  if (H.reins3D) { H.reins3D.L.geometry.dispose(); H.reins3D.R.geometry.dispose(); }
  else if (H.reins && H.reins.geometry) H.reins.geometry.dispose();
}

// ================= particles (turf / dust) & rain =================
const PN = 900;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3); const pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
for (let i = 0; i < PN; i++) pPos[i * 3 + 1] = -100;
const pMat = new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
const parts = new THREE.Points(pGeo, pMat); parts.frustumCulled = false; scene.add(parts);
let pIdx = 0;
const dustCol = new THREE.Color(0x7a5a3a), turfCol = new THREE.Color(0x4b6a2a), turfCol2 = new THREE.Color(0x5a4630);
function emit(x, y, z, vx, vy, vz, col) { const i = pIdx = (pIdx + 1) % PN; pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z; pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz; pLife[i] = rnd(0.5, 1.0); pCol[i * 3] = col.r; pCol[i * 3 + 1] = col.g; pCol[i * 3 + 2] = col.b; }
function updateParticles(dt) {
  for (let i = 0; i < PN; i++) {
    if (pLife[i] <= 0) continue; pLife[i] -= dt;
    pVel[i * 3 + 1] -= 9.8 * dt;
    pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    if (pPos[i * 3 + 1] < 0 || pLife[i] <= 0) { pLife[i] = 0; pPos[i * 3 + 1] = -100; }
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
}
const RN = 2500; const rGeo = new THREE.BufferGeometry(); const rPos = new Float32Array(RN * 6);
for (let i = 0; i < RN; i++) { const x = rnd(-40, 40), y = rnd(0, 40), z = rnd(-40, 40); rPos.set([x, y, z, x + 0.05, y - 0.7, z + 0.15], i * 6); }
rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
const rain = new THREE.LineSegments(rGeo, new THREE.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0.45 })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
function updateRain(dt, center) {
  if (!rain.visible) return;
  rain.position.set(center.x, 0, center.z);
  for (let i = 0; i < RN; i++) { const k = i * 6; let y = rPos[k + 1] - 28 * dt; if (y < 0) y += 40; rPos[k + 1] = y; rPos[k + 4] = y - 0.7; }
  rGeo.attributes.position.needsUpdate = true;
}

// ================= environment presets =================
function setEnvironment(timeOfDay, cond, surf) {
  const wet = cond !== '良'; const rainy = cond === '重' || cond === '不良';
  const P = {
    day: { top: 0x2f6fc4, hor: 0xcfe2f2, bot: 0x8aa0a8, fog: 0xcfe2f2, sun: [0.35, 0.55, 0.75], sunC: 0xfff1d6, sunI: 2.4, hemiI: 0.75, exp: 1.0, hemiS: 0xdfeeff },
    evening: { top: 0x2b3f78, hor: 0xf4a261, bot: 0x6a5048, fog: 0xe8a878, sun: [-0.8, 0.12, 0.35], sunC: 0xffb070, sunI: 2.2, hemiI: 0.55, exp: 1.05, hemiS: 0xffd1b0 },
    night: { top: 0x04060f, hor: 0x1a2340, bot: 0x05060a, fog: 0x0e1426, sun: [0.2, 0.9, 0.3], sunC: 0xdfe8ff, sunI: 1.6, hemiI: 0.55, exp: 1.15, hemiS: 0x9fb2ff },
  }[timeOfDay];
  let top = new THREE.Color(P.top), hor = new THREE.Color(P.hor), fog = new THREE.Color(P.fog);
  if (wet && timeOfDay !== 'night') { const grey = new THREE.Color(0x8a9098); top.lerp(grey, rainy ? 0.75 : 0.45); hor.lerp(new THREE.Color(0xa8adb3), rainy ? 0.7 : 0.4); fog.lerp(new THREE.Color(0x9aa0a6), rainy ? 0.75 : 0.4); }
  skyUniforms.top.value.copy(top); skyUniforms.hor.value.copy(hor); skyUniforms.bot.value.set(P.bot);
  skyUniforms.sunDir.value.set(...P.sun).normalize(); skyUniforms.sunCol.value.set(P.sunC).multiplyScalar(rainy || timeOfDay === 'night' ? 0.0 : (wet ? 0.3 : 1));
  scene.fog.color.copy(fog); scene.fog.near = rainy ? 120 : 250; scene.fog.far = rainy ? 900 : 2200;
  sun.color.set(P.sunC); sun.intensity = P.sunI * (rainy ? 0.35 : wet ? 0.65 : 1); hemi.intensity = P.hemiI * (rainy ? 1.3 : 1); hemi.color.set(P.hemiS);
  renderer.toneMappingExposure = P.exp;
  env.sunDir = V3(...P.sun).normalize(); if (timeOfDay === 'night') env.sunDir.set(0.15, 1, 0.2).normalize();
  rain.visible = rainy; stars.visible = timeOfDay === 'night' && !rainy;
  skyUniforms.cloud.value = timeOfDay === 'night' ? 0.15 : rainy ? 0.95 : wet ? 0.8 : 0.55;
  skyUniforms.cloudCol.value.set(timeOfDay === 'evening' ? 0xffd2b0 : timeOfDay === 'night' ? 0x2a3350 : wet ? 0xb4b9c0 : 0xffffff);
  skyUniforms.cloudShade.value.set(timeOfDay === 'evening' ? 0x8a6070 : timeOfDay === 'night' ? 0x0c1020 : wet ? 0x6d737c : 0x9aa8bd);
  env.clouds.forEach(c => { c.visible = false; c.material.opacity = timeOfDay === 'night' ? 0.08 : (wet ? 0.95 : 0.8); c.material.color.set(wet ? 0x9aa0a8 : (timeOfDay === 'evening' ? 0xffc8a0 : 0xffffff)); });
  env.lamps.forEach(l => l.material.emissiveIntensity = timeOfDay === 'night' ? 4.2 : 0);
  if (env.beams && env.beamMat) {
    const onN = timeOfDay === 'night';
    env.beamMat.uniforms.uIntensity.value = onN ? (rainy ? 1.35 : 0.95) : 0;
    env.beams.forEach(b => b.visible = onN);
  }
  // Cycles 360° Nishita Skybox from Colab when present (dry/clear conditions)
  const hdriKey = timeOfDay === 'evening' ? 'sky_evening' : timeOfDay === 'night' ? 'sky_night' : 'sky_day';
  const hdriTex = window.AssetVault && AssetVault.hdri[hdriKey];
  if (hdriTex && !rainy) {
    skyHdriMat.map = hdriTex;
    skyHdriMat.color.set(wet ? 0xb4bcc6 : 0xffffff);
    skyHdriMat.needsUpdate = true;
    skyHdri.visible = true;
    sky.visible = false;
  } else {
    skyHdri.visible = false;
    sky.visible = true;
  }
  // Track PBR maps (Cycles 3D-blade turf / harrowed dirt or procedural normal fallback)
  const wetAmt = cond === '不良' ? 1.0 : cond === '重' ? 0.72 : cond === '稍重' ? 0.35 : 0.0;
  if (window.NeonFX) {
    const maps = NeonFX.getTrackMaps(surf, surf === 'ダート' ? dirtTex : turfTex);
    const isCyclesTex = !!(window.AssetVault && (AssetVault.textures.turf_albedo || AssetVault.textures.dirt_albedo));
    const repX = isCyclesTex ? 7 : 1, repY = isCyclesTex ? 5 : 1;
    for (const t of [maps.map, maps.normalMap, maps.roughnessMap]) { if (t) t.repeat.set(repX, repY); }
    env.trackMat.map = maps.map;
    env.trackMat.normalMap = maps.normalMap;
    env.trackMat.roughnessMap = maps.roughnessMap;
    env.trackMat.needsUpdate = true;
    if (env.trackMat.userData.U) {
      env.trackMat.userData.U.uWet.value = wetAmt;
      env.trackMat.userData.U.uIsDirt.value = surf === 'ダート' ? 1.0 : 0.0;
      env.trackMat.userData.U.uSunDir.value.copy(env.sunDir);
      env.trackMat.userData.U.uSkyCol.value.copy(hor);
    }
  } else {
    env.trackMat.map = surf === 'ダート' ? dirtTex : turfTex; env.trackMat.needsUpdate = true;
  }
  if (env.water) {
    env.water.uniforms.uSkyCol.value.copy(hor);
    env.water.uniforms.uSunDir.value.copy(env.sunDir);
    env.water.uniforms.uSunCol.value.set(P.sunC);
    env.water.uniforms.uDeepCol.value.set(timeOfDay === 'night' ? 0x050d1a : timeOfDay === 'evening' ? 0x2a1d28 : 0x0c364a);
  }
  env.trackMat.color.set(wet ? (surf === 'ダート' ? 0x9a8a7a : 0xb8c4b0) : 0xffffff); env.trackMat.roughness = wet ? 0.68 : 0.92;
  env.surf = surf; env.tod = timeOfDay; env.wetAmt = wetAmt; env.rainy = rainy;
  env.gradeMode = timeOfDay === 'night' ? 2.0 : timeOfDay === 'evening' ? 1.0 : 0.0;
  env.godRay = (rainy || timeOfDay === 'night') ? 0.0 : (timeOfDay === 'evening' ? 1.15 : wet ? 0.25 : 0.55);
  hemi.intensity *= 0.55; updateEnvMap(surf);
  env.hairLight = [env.sunDir.clone(), sun.color.clone().multiplyScalar(sun.intensity * 0.8), hemi.color.clone().multiplyScalar(hemi.intensity * 1.8), hemi.groundColor.clone().multiplyScalar(hemi.intensity * 1.2)];
}

// ================= GAME STATE =================
const state = { pace: 'cruise', guide: (() => { try { return localStorage.getItem('jockeyeye_guide') !== '0'; } catch (e) { return true; } })(), trial: false, easy: (() => { try { return localStorage.getItem('jockeyeye_easy') !== '0'; } catch (e) { return true; } })(), screen: 'title', player: null, races: [], idx: 0, results: [], camMode: 0, paused: false };
let R = null; // current race
const keys = {};

function genHorse(overrides = {}) {
  const coat = Object.assign({}, wpick(COATS));
  coat.blaze = Math.random() < 0.45; coat.socks = [0, 1, 2, 3].map(() => Math.random() < 0.25);
  const sex = wpick(SEXES).name, dist = wpick(DISTS), surf = wpick(SURFS).name, rank = wpick(RANKS);
  const st = {}; for (const [k] of STAT_KEYS) st[k] = clamp(Math.round(rank.base + rnd(-14, 12)), 25, 100);
  if (dist.key === 0) { st.spd = clamp(st.spd + 6, 1, 100); st.sta = clamp(st.sta - 10, 1, 100); }
  if (dist.key === 3) { st.sta = clamp(st.sta + 10, 1, 100); st.spd = clamp(st.spd - 4, 1, 100); }
  if (sex === '牝') st.kire = clamp(st.kire + 4, 1, 100);
  const tk = shuffle(Object.keys(TRAITS)).slice(0, 2);
  const style = st.kire > st.spd + 6 ? pick(['差し', '追込']) : st.spd > st.sta ? pick(['逃げ', '先行']) : pick(STYLES);
  return Object.assign({ coat, sex, dist: dist.name, distKey: dist.key, surf, rank: rank.name, stats: st, traits: tk, style }, overrides);
}
function letter(v) { return v >= 90 ? 'S' : v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : v >= 50 ? 'D' : v >= 40 ? 'E' : v >= 30 ? 'F' : 'G'; }
function letterCol(l) { return { S: '#ffd36a', A: '#ff8a5b', B: '#f472b6', C: '#7dd3fc', D: '#86efac', E: '#cbd5e1', F: '#94a3b8', G: '#64748b' }[l]; }

function chooseRaces(p) {
  const okSurf = r => p.surf === '万能' || r.surf === p.surf;
  let pool = RACES.filter(r => okSurf(r) && r.cat === p.distKey);
  let spread = 1;
  while (pool.length < 3 && spread < 4) { pool = RACES.filter(r => okSurf(r) && Math.abs(r.cat - p.distKey) <= spread); spread++; }
  if (pool.length < 3) pool = RACES.slice();
  const chosen = shuffle(pool.slice()).slice(0, 3);
  const legends = shuffle(LEGENDS.slice());
  return chosen.map((r, i) => {
    const cond = wpick(CONDS).name;
    let tod = i === 0 ? 'day' : i === 1 ? (Math.random() < 0.5 ? 'day' : 'evening') : 'evening';
    if (r.surf === 'ダート' && i === 2) tod = 'night';
    if (r.name.includes('ナイト')) tod = 'night';
    return Object.assign({}, r, { cond, tod, legend: legends[i], round: i });
  });
}

function makeRivalStats(base, spread) { const s = {}; for (const [k] of STAT_KEYS) s[k] = clamp(Math.round(base + rnd(-spread, spread)), 20, 100); return s; }
function randSilk() { const cols = ['#d92b2b', '#1d4ed8', '#16a34a', '#f59e0b', '#7c3aed', '#0f172a', '#f8fafc', '#db2777', '#0891b2', '#ea580c', '#65a30d', '#a16207']; const main = pick(cols); let sub = pick(cols); while (sub === main) sub = pick(cols); return { main, sub, pattern: pick(['solid', 'hoops', 'stripes', 'sash', 'cross', 'dots', 'halves']), sleeve: new THREE.Color(pick([main, sub])).getHex() }; }
function frameOf(i, n) { // JRA style frame mapping
  if (n <= 8) return i; const doubles = n - 8; const singles = 8 - doubles; if (i < singles) return i; return singles + Math.floor((i - singles) / 2);
}

function setupRace(def, opts = {}) {
  if (R) teardownRace();
  const N = 12; const k = def.round || 0; const D = def.dist;
  const entries = [];
  if (!opts.demo) {
    const p = state.player;
    entries.push({ name: p.name, isPlayer: true, stats: Object.assign({}, p.stats), traits: p.traits.slice(), style: p.style, coat: p.coat, surfApt: p.surf, distKey: p.distKey, silk: { main: '#14213d', sub: '#e9c46a', pattern: 'hoops', sleeve: 0xe9c46a } });
    const L = def.legend;
    entries.push({ name: L[0], isLegend: true, legendText: L[1], stats: makeRivalStats(69 + k * 4, 3), traits: [pick(['鬼の末脚', '不屈の闘志', 'ロングスパート', '鉄の心臓', '風よけ上手'])], style: L[2], coat: Object.assign({}, pick(COATS), { blaze: Math.random() < 0.5, socks: [0, 1, 2, 3].map(() => Math.random() < 0.3) }), surfApt: def.surf === 'ダート' ? 'ダート' : '芝', distKey: def.cat, silk: randSilk() });
    entries[1].stats.guts = Math.max(entries[1].stats.guts, 80);
  }
  const names = shuffle(FILLER.slice());
  let ni = 0;
  while (entries.length < N) {
    const strong = entries.length < 4;
    const base = (strong ? 66 : 56) + k * 2 + (opts.demo ? 8 : 0);
    entries.push({ name: names[ni++], stats: makeRivalStats(base, 6), traits: shuffle(Object.keys(TRAITS)).slice(0, Math.random() < 0.5 ? 1 : 0), style: pick(STYLES), coat: Object.assign({}, wpick(COATS), { blaze: Math.random() < 0.45, socks: [0, 1, 2, 3].map(() => Math.random() < 0.25) }), surfApt: Math.random() < 0.8 ? (def.surf === 'ダート' ? 'ダート' : '芝') : '万能', distKey: Math.random() < 0.7 ? def.cat : clamp(def.cat + pick([-1, 1]), 0, 3), silk: randSilk() });
  }
  shuffle(entries);
  const condM = CONDS.find(c => c.name === def.cond).m;
  const horses = entries.map((e, i) => {
    const h = Object.assign({}, e);
    h.num = i + 1; h.frame = frameOf(i, N);
    // aptitude
    let vmax = 16.7 + h.stats.spd * 0.013;
    if (def.surf === 'ダート') vmax *= 0.962;
    if (h.surfApt === '万能') vmax *= 0.992; else if ((h.surfApt === 'ダート') !== (def.surf === 'ダート')) vmax *= 0.955;
    const dd = Math.abs(h.distKey - def.cat); vmax *= 1 - 0.012 * dd; let staMul = 1 - 0.08 * dd;
    if (def.cond !== '良') { if (h.traits.includes('雨の申し子')) vmax *= 1.012; else vmax *= 1 - (1 - condM) * (1.4 - h.stats.pow / 100); }
    if (h.traits.includes('気分屋')) vmax *= rnd(0.975, 1.03);
    if (h.traits.includes('鉄の心臓')) staMul *= 1.15;
    vmax *= rnd(0.994, 1.006);
    if (h.isPlayer) vmax *= 1.008;
    // paddock condition (気配): read it on the race card; it nudges the day's top speed
    const kh = wpick([{ w: 2, k: ['◎', '#ffd36a', 1.006, '絶好の気配'] }, { w: 4, k: ['○', '#a7f3d0', 1.002, '好気配'] }, { w: 3, k: ['▲', '#cbd5e1', 0.999, '平凡'] }, { w: 1, k: ['△', '#94a3b8', 0.995, 'イレ込み気味'] }]).k;
    h.kehai = kh; vmax *= kh[2];
    if (!h.isPlayer && !opts.demo && state.diff === 'easy') vmax *= 0.984;
    h.vmax = vmax;
    h.staMax = (70 + h.stats.sta * 0.5) * (0.35 + 0.65 * D / 2000) * staMul; h.sta = h.staMax;
    h.p = 0; h.v = 0; h.lat = 0; h.g = Math.random(); h.tame = 0; h.whipT = 0; h.whipCD = 0; h.whips = 0; h.whipLeft = 5; h.perfectWhips = 0; h.passes = 0;
    h.finished = false; h.ft = 0; h.t600 = null; h.place = 0;
    h.gateD = 1.15 + i * 1.5; h.d = h.gateD; h.prefD = h.style === '逃げ' ? 1.0 : 1.0 + rnd(0.2, 3.2); h.laneT = null; h.laneHold = 0;
    h.reaction = Math.random() < 0.06 ? rnd(0.6, 1.0) : rnd(0.05, 0.3);
    if (h.traits.includes('ゲート名人')) h.reaction *= 0.6;
    h.noise = Math.random() * 100; h.started = false; h.spurtD = { '逃げ': 450, '先行': 520, '差し': 620, '追込': 720 }[h.style] + rnd(-60, 60);
    if (h.traits.includes('ロングスパート')) h.spurtD += 150;
    h.rating = (h.stats.spd * 1.2 + h.stats.sta * 0.6 + h.stats.kire * 0.7 + h.stats.pow * 0.3 + h.stats.guts * 0.3) / 3.1 + (vmax - 17.4) * 22;
    h.H = buildHorse({ coat: h.coat, silk: h.silk, num: h.num, frame: h.frame });
    scene.add(h.H.root);
    return h;
  });
  // odds
  const ws = horses.map(h => Math.exp(h.rating / 4.5)); const tot = ws.reduce((a, b) => a + b, 0);
  horses.forEach((h, i) => { h.odds = clamp(0.8 / (ws[i] / tot), 1.1, 499.9); });
  [...horses].sort((a, b) => a.odds - b.odds).forEach((h, i) => h.pop = i + 1);
  const s0 = ((TR.sFinish - D) % TR.C + TR.C) % TR.C;
  R = { def, D, s0, horses, N, t: 0, phase: 'pre', phaseT: 0, demo: !!opts.demo, player: horses.find(h => h.isPlayer) || null, legend: horses.find(h => h.isLegend) || null,
    order: horses.slice(), finishOrder: [], rec: [], recT: 0, timeScale: 1, tsTarget: 1, events: {}, comment: [], startTime: 0, photoTaken: false, endT: 0, lastAnn: 0 };
  setEnvironment(def.tod, def.cond, def.surf);
  buildFurniture(D, s0); buildGate(s0, N);
  placeHorses(0);
  return R;
}
function teardownRace() { if (!R) return; R.horses.forEach(h => disposeHorse(h.H)); R = null; hideLabels(); }

// ================= RACE SIM =================
const TIME_SCALE = 1.0;
const SUB = 1 / 120;
// Pacing rule: driving close to top speed between the opening dash and the run-in burns stamina much faster,
// so the race is about when to go, not about holding the button.
const EARLY = { mul: 2.1, mulLong: 1.4, v: 0.94 };
const runIn = D => Math.min(700, 0.40 * D);
function earlyZone(p, D) { return p > Math.min(300, 0.13 * D) && D - p > runIn(D); }
function inFinalStraight(h) { return R.D - h.p <= TR.sFinish; }
function stepRace(dt) {
  const D = R.D; R.t += dt;
  const T = R.t - R.startTime;
  const hs = R.horses;
  for (const h of hs) { h.p0 = h.p; h.d0 = h.d; h.g0 = h.g; }
  // targets
  for (const h of hs) {
    const rem = D - h.p;
    if (!h.started) { if (R.phase === 'run' && T >= h.reaction) h.started = true; else { h.target = 0; continue; } }
    let e;
    if (h.finished) e = 0.62;
    else if (h.isPlayer && !R.demo) {
      // 追う (hold) overrides the cruising mode: ためる / 巡航 / 上げる
      const tameMode = keys.down || state.pace === 'tame';
      e = keys.up ? 1.0 : tameMode ? 0.89 : state.pace === 'up' ? 0.952 : 0.915;
      if (keys.up && rem < 600) e += 0.015 * (h.stats.kire - 50) / 50;
      if (!keys.up && tameMode && rem > 500) h.tame = Math.min(1, h.tame + dt / 10);
    } else {
      const early = h.p < 350;
      const st = h.style;
      e = early ? { '逃げ': 0.97, '先行': 0.95, '差し': 0.925, '追込': 0.905 }[st] : { '逃げ': 0.925, '先行': 0.915, '差し': 0.905, '追込': 0.897 }[st];
      e += 0.006 * Math.sin(R.t * 0.21 + h.noise);
      if (rem < h.spurtD) { e = 1.0 + { '逃げ': 0.0, '先行': 0.01, '差し': 0.022, '追込': 0.032 }[st] + 0.022 * (h.stats.kire - 50) / 50; if (h.whipCD <= 0 && rem < 400 && Math.random() < dt * 0.9) { h.whipCD = 1.6; startWhip(h, () => { h.whipT = 1.2; h.whipPow = 1; h.sta = Math.max(0, h.sta - 0.8); }); } }
      if (st === '差し' || st === '追込') { if (rem > h.spurtD) h.tame = Math.min(0.6, h.tame + dt / 40); }
    }
    let tgt = h.vmax * e;
    if (h.traits.includes('逃げ脚') && h.p < 300) tgt *= 1.025;
    if (h.whipT > 0) tgt *= 1 + (h.traits.includes('鞭に応える') ? 0.055 : 0.035) * (h.whipPow == null ? 1 : h.whipPow);
    if (rem < 500 && h.tame > 0 && !h.finished) { tgt *= 1 + (h.isPlayer ? 0.07 : 0.06) * h.tame; h.tame = Math.max(0, h.tame - dt / 30); }
    if (h.traits.includes('鬼の末脚') && rem < 400 && !h.finished) tgt *= 1.018;
    if (h.traits.includes('大外一気') && inFinalStraight(h) && h.d > 8) tgt *= 1.02;
    if (h.traits.includes('不屈の闘志') && rem < 300) { for (const o of hs) if (o !== h && Math.abs(o.p - h.p) < 2 && Math.abs(o.d - h.d) < 2.2) { tgt *= 1.015; break; } }
    if (h.sta <= 0 && !h.finished) tgt = Math.min(tgt, h.vmax * (0.76 + 0.07 * h.stats.guts / 100));
    h.target = tgt;
  }
  // blocking
  const ord = R.order;
  ord.sort((a, b) => b.p - a.p);
  for (let i = 0; i < ord.length; i++) {
    const h = ord[i]; h.blocked = false; h.drafting = false;
    for (let j = 0; j < i; j++) {
      const o = ord[j]; const gap = o.p - h.p; if (gap > 6) continue; const dd = Math.abs(o.d - h.d);
      if (dd < 1.05 && gap < 2.7) { h.target = Math.min(h.target, o.v - 0.15); h.blocked = true; }
      if (dd < 1.2 && gap < 5 && gap > 1) h.drafting = true;
      if (dd < 1.2 && gap < 6) h.blockedAhead = o;
    }
  }
  // integrate
  for (const h of hs) {
    const accel = h.v < 10 ? 4.2 + h.stats.pow * 0.02 : 0.9 + h.stats.pow * 0.012;
    const dv = h.target - h.v; h.v += dv > 0 ? Math.min(dv, accel * dt) : Math.max(dv, -2.6 * dt);
    if (h.v < 0) h.v = 0;
    // stamina
    if (h.started && !h.finished) {
      let rate = 0.95 * Math.pow(h.v / h.vmax, 6);
      if (earlyZone(h.p, D) && h.v > h.vmax * EARLY.v) rate *= h.traits.includes('ロングスパート') ? EARLY.mulLong : EARLY.mul;
      if (h.drafting) rate *= h.traits.includes('風よけ上手') ? 0.78 : 0.88;
      if (h.traits.includes('内ラチ巧者') && h.d < 2.5) rate *= 0.9;
      if (h.traits.includes('ロングスパート') && D - h.p < h.spurtD) rate *= 0.85;
      h.sta = Math.max(0, h.sta - rate * dt);
    }
    if (h.whipT > 0) h.whipT -= dt; if (h.whipCD > 0) h.whipCD -= dt;
    // lateral
    if (h.isPlayer && !R.demo && !h.finished && (state.autopilot || (state.easy && !(keys.left || keys.right) && R.t - (R.manualT || -9) > 1.5))) { if (h.started) aiLane(h, dt); }
    else if (h.isPlayer && !R.demo && !h.finished) {
      const want = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); if (want) R.manualT = R.t;
      // right key -> towards inside? decide by screen: camera faces forward; inner rail is on the right (right-handed course)
      // two-stage smoothing: the wanted sideways speed eases in, and the horse eases into it (no jerk when a key goes down/up)
      h.latT = damp(h.latT || 0, -want * 2.2, 3.2, dt); h.lat = damp(h.lat, h.latT, 4.5, dt);
    } else if (h.started) {
      aiLane(h, dt);
    }
    { const nd = h.d + h.lat * dt, lo = 0.75, hi = TR.W - 0.8; if (nd < lo || nd > hi) { h.lat = damp(h.lat, 0, 10, dt); h.latT = damp(h.latT || 0, 0, 10, dt); } h.d = clamp(nd, lo, hi); }
    const tp = trackPos(R.s0 + h.p, 0);
    const f = tp.turn ? TR.R / (TR.R + h.d) : 1;
    const pPrev = h.p; h.p += h.v * dt * f;
    h.g = (h.g + dt * (h.v > 1 ? clamp(h.v / 7.0, 0.8, 2.6) : 0)) % 1;
    if (h.t600 === null && h.p >= D - 600) h.t600 = R.t - (h.p - (D - 600)) / Math.max(1, h.v * f);
    if (!h.finished && h.p >= D) { h.finished = true; h.ft = (R.t - R.startTime) - (h.p - D) / Math.max(1, h.v * f); R.finishOrder.push(h); h.place = R.finishOrder.length; onFinish(h); }
  }
  // lateral separation
  for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
    const a = hs[i], b = hs[j]; const dp = Math.abs(a.p - b.p); if (dp > 2.4) continue; const dd = b.d - a.d; const ad = Math.abs(dd);
    if (ad < 1.05) { const push = (1.05 - ad) * 0.5 * Math.min(1, dt * 12) * 4; const s = dd >= 0 ? 1 : -1; a.d -= s * push * 0.15; b.d += s * push * 0.15; a.lat -= s * push * 1.6; b.lat += s * push * 1.6; if (dp < 2.2 && ad < 0.6) { if (a.p > b.p) b.p = Math.min(b.p, a.p - 2.2); else a.p = Math.min(a.p, b.p - 2.2); } }
  }
}
function aiLane(h, dt) {
  const rem = R.D - h.p;
  let target = h.p < 300 ? lerp(h.gateD, h.prefD, smooth(clamp(h.p / 300, 0, 1))) : h.prefD;
  if ((h.style === '差し' || h.style === '追込') && rem < 650 && !h.swung) { h.swung = true; h.prefD += rnd(2.5, 7); }
  if (h.laneHold > 0) { h.laneHold -= dt; target = h.laneT; }
  else if (h.blocked && h.p > 250 && (rem < 900 || Math.random() < dt * 0.3)) {
    const cands = [1.3, 2.6, -1.3, 3.9, 5.2, -2.6, 6.5];
    for (const c of cands) {
      const nd = h.d + c; if (nd < 0.8 || nd > TR.W - 1) continue;
      let free = true; for (const o of R.horses) { if (o === h) continue; const gp = o.p - h.p; if (gp > -2.5 && gp < 7 && Math.abs(o.d - nd) < 1.15) { free = false; break; } }
      if (free) { h.laneT = nd; h.laneHold = 2.2; target = nd; break; }
    }
  }
  h.latT = damp(h.latT || 0, clamp((target - h.d) * 0.8, -1.6, 1.6), 2.6, dt); h.lat = damp(h.lat, h.latT, 3.5, dt);
}
function placeHorses(dt, alpha) {
  // hair detail budget: only the few horses nearest the camera get full strand counts
  // distance as it looks on screen: a long lens brings a horse closer
  const zoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(35 * Math.PI / 180);
  const ranked = R.horses.map(h => [h, camera.position.distanceTo(h.H.root.position) * zoom - (h.isPlayer && state.screen === 'race' ? 1e3 : 0)]).sort((a, b) => a[1] - b[1]);
  const low = perf.level >= 2; // slow machine: fewer full models and less hair
  ranked.forEach(([h, d], i) => {
    h.hairFrac = d < 5 ? (low && !h.isPlayer ? 0.5 : 1) : i < 4 && d < 10 ? (low ? 0.3 : 0.55) : d < 20 ? (low ? 0.14 : 0.3) : d < 45 ? (low ? 0.08 : 0.14) : 0.06;
    h.far = i > (low ? 1 : 3) || d > (h.H.isFar ? 9.5 : 11) * (low ? 0.6 : 1); h.farJ = h.far || i > 1 || d > (h.H.riderFar ? 5 : 6); // full model only for the few horses close by (a small gap between the two limits avoids flicker)
  });
  for (const h of R.horses) {
    // render-time interpolation between fixed physics steps (removes stepping judder)
    let rp = h.p, rd = h.d, rg = h.g;
    if (alpha !== undefined && h.p0 !== undefined) { rp = h.p0 + (h.p - h.p0) * alpha; rd = h.d0 + (h.d - h.d0) * alpha; let g1 = h.g; if (g1 < h.g0) g1 += 1; rg = (h.g0 + (g1 - h.g0) * alpha) % 1; }
    h.rp = rp;
    const tp = trackPos(R.s0 + rp, rd);
    const H = h.H; H.root.position.set(tp.x, 0, tp.z);
    const yaw = Math.atan2(tp.dx, tp.dz) + Math.atan2(-h.lat, Math.max(4, h.v)) * 0.8;
    // smooth yaw
    if (H.yaw === undefined) H.yaw = yaw; else { let dy = yaw - H.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); H.yaw += dy * Math.min(1, dt * 6); }
    H.root.rotation.y = H.yaw;
    h.hi = camera.position.distanceTo(H.root.position) < 22 || (h.isPlayer && state.screen === 'race'); HorseKit.setLOD(H, h.hi, h.hairFrac, h.far, h.farJ);
    if (!h.isPlayer) H.push = (R.D - h.p) < 600 && R.phase === 'run' ? 1 : 0;
    const amp = clamp((h.v - 1) / 11, 0, 1);
    animHorse(H, rg, amp, dt, clamp(h.lat / 2, -1, 1));
    // Dynamic sweat, white lather foam & mud/dirt leg splatter
    if (HorseKit.setExertion) {
      const exertion = clamp((1 - h.sta / Math.max(1, h.staMax)) * 1.15 + clamp(h.p / Math.max(400, R.D), 0, 1) * 0.35, 0, 1);
      const mudFactor = (env.surf === 'ダート' ? 0.75 : (env.wetAmt || 0) * 0.65) * clamp(h.p / 700, 0, 1);
      HorseKit.setExertion(H, R.phase === 'run' ? exertion : 0.08, R.phase === 'run' ? mudFactor : 0);
    }
    // Warm breath steam plumes in evening / night / rainy air
    if (env.breath && (env.tod === 'night' || env.tod === 'evening' || env.rainy) && dt > 0 && Math.random() < dt * (2.5 + amp * 3.5)) {
      const dCam = camera.position.distanceTo(H.root.position);
      if (dCam < 38) {
        const mp = H.mouth.getWorldPosition(_v1);
        env.breath.emit(mp.x, mp.y + 0.04, mp.z, tp.dx * (h.v * 0.35) + rnd(-0.35, 0.35), rnd(0.25, 0.65), tp.dz * (h.v * 0.35) + rnd(-0.35, 0.35));
      }
    }
    // footfall / particles / goggle splatter
    if (amp > 0.5 && dt > 0) {
      const isDirt = env.surf === 'ダート';
      for (const L of H.legs) {
        const ph = ((rg - L.off) % 1 + 1) % 1; const prev = L.prevPh === undefined ? ph : L.prevPh; L.prevPh = ph;
        if (ph < prev) { // touchdown
          if (h.isPlayer && !R.demo && state.camMode === 0 && state.screen === 'race') {
            AU.hoof(0.34, rnd(0.9, 1.12), isDirt);
            camState.hoofShake = 0.018 * amp;
          }
          if (Math.random() < 0.75) {
            const c = isDirt ? dustCol : (Math.random() < 0.5 ? turfCol : turfCol2);
            const bx = H.root.position.x, bz = H.root.position.z; const back = -h.v * 0.35;
            for (let n = 0; n < (isDirt ? 5 : 2); n++) emit(bx + rnd(-0.32, 0.32), 0.15, bz + rnd(-0.32, 0.32), tp.dx * back + rnd(-1.1, 1.1), rnd(2.4, 5.8), tp.dz * back + rnd(-1.1, 1.1), c);
          }
        }
      }
    }
  }
}
function recordFrame() {
  const fr = new Float32Array(R.horses.length * 4 + 1); fr[0] = R.t - R.startTime;
  R.horses.forEach((h, i) => { fr[1 + i * 4] = h.p; fr[2 + i * 4] = h.d; fr[3 + i * 4] = h.g; fr[4 + i * 4] = h.v; });
  R.rec.push(fr);
}

// ================= race flow =================
const bigmsg = $('bigmsg'); let bigT = 0;
function showBig(html, dur = 1.4) { bigmsg.innerHTML = html; bigmsg.classList.add('on'); bigT = dur; }
const ticker = $('ticker'); let tickT = 0;
function comment(text, speak = true, urgent = false) { ticker.textContent = text; ticker.classList.add('on'); tickT = 4.5; if (speak) VOICE.say(text, urgent); }

function startRaceSequence() {
  state.screen = 'race'; showScreen('hud'); $('replay-tag').style.display = 'none';
  $('touch').style.display = isTouch && !state.easy ? 'block' : 'none'; $('keys').innerHTML = state.easy ? '<b style="color:var(--gold)">かんたん操作</b><br>長押し(またはSpace)= 追う<br>残り600mからタップ = 鞭<br>進路は自動(←→で手動も可)' : '<kbd>↑</kbd> 追う　<kbd>↓</kbd> 抑える(ためる)<br><kbd>←</kbd><kbd>→</kbd> 進路　<kbd>Space</kbd> 鞭<br><kbd>C</kbd> カメラ　<kbd>P</kbd> 一時停止'; if (state.easy && isTouch) $('keys').style.display = 'block';
  R.phase = 'pre'; R.phaseT = 0; state.camMode = state.camMode || 0; state.pace = 'cruise'; $('touch').style.display = 'none';
  const def = R.def;
  $('hud-race-name').textContent = def.name;
  $('hud-race-info').textContent = `${def.surf} ${def.dist}m 右 / ${def.cond}`;
  if ($('lf-live-name')) $('lf-live-name').textContent = def.name;
  if ($('lf-live-meta')) $('lf-live-meta').textContent = `${def.surf} ${def.dist}m・${def.cond}`;
  if (window.NeonFX) NeonFX.GoggleFX.clear();
  AU.init(); const len = AU.fanfare(); R.preLen = Math.max(3.2, len + 0.6);
  comment(`${def.name}、${R.N}頭のゲートインです。`, true);
}
function updateFlow(dt) {
  R.phaseT += dt;
  if (R.phase === 'pre') {
    if (R.phaseT > R.preLen) { R.phase = 'gate'; R.phaseT = 0; R.gateDelay = 3.0 + rnd(0.05, 0.6); R.early = false; R.pressT = null; R.countShown = -1; }
  } else if (R.phase === 'gate') {
    { const n = 3 - Math.floor(R.phaseT); if (n >= 1 && n !== R.countShown && R.player) { R.countShown = n; const el = $('lf-count'); el.textContent = n; el.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(1.35)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.92)' }], { duration: 950, easing: 'ease-out' }); AU.tone && AU.tone(n === 1 ? 880 : 660, 0.12, 'sine', 0.12); } }
    if (R.phaseT > R.gateDelay) {
      R.phase = 'run'; R.phaseT = 0; R.startTime = R.t; AU.clang();
      if (R.player) {
        const P = R.player; const win = P.traits.includes('ゲート名人') ? 0.42 : 0.26;
        if (R.early) { P.reaction = 0.75; showBig('出遅れ…<small>フライング気味で立ち遅れた</small>'); comment(`${P.name}、出遅れた!`, true, true); }
        else { P.reaction = 0.62; R.awaitPress = true; }
        P.startWin = win;
      }
      if (!R.player || !R.awaitPress) comment('スタートしました!', true, !R.player);
    }
  } else if (R.phase === 'run') {
    const P = R.player; const T = R.t - R.startTime;
    if (P && R.awaitPress) {
      if (R.pressT !== null) { R.awaitPress = false; const rt = R.pressT; if (rt <= P.startWin) { P.reaction = rt * 0.3; P.v = 4; R.goodStart = true; showBig('好スタート!<small>最高の飛び出し</small>'); comment(`スタートしました!${P.name}、好スタート!`, true, true); AU.ding(); } else { P.reaction = rt; showBig('スタート'); comment('スタートしました!', true, true); } }
      else if (T > 0.6) { R.awaitPress = false; P.reaction = 0.65; showBig('出遅れ…', 1.2); comment(`スタートしました!${P.name}は出遅れ!`, true, true); }
    }
    announce();
  }
}
function announce() {
  const D = R.D; const T = R.t - R.startTime; const ord = R.order; const lead = ord[0]; const P = R.player;
  const ev = R.events; const remL = D - lead.p;
  if (!ev.first && T > 9) { ev.first = 1; comment(`先頭は${lead.name}、2番手に${ord[1].name}。${P ? P.name + 'は' + (ord.indexOf(P) + 1) + '番手。' : ''}`); }
  if (T - R.lastAnn > 16 && remL > 700 && T > 18) { R.lastAnn = T; const gap = ((lead.p - ord[1].p) / 2.4); const gl = gap < 0.6 ? 'リードはわずか' : `${Math.round(gap)}馬身のリード`; comment(`${lead.name}が先頭、${gl}。${P ? P.name + 'は' + (ord.indexOf(P) + 1) + '番手。' : ''}`); }
  if (!ev.c4 && remL < TR.sFinish + 120) { ev.c4 = 1; comment('4コーナーをカーブして最後の直線へ!'); }
  if (!ev.r400 && remL < 400) { ev.r400 = 1; if (P) showBig('残り400m', 1.1); comment(`残り400!${lead.name}先頭!`, true, true); }
  if (!ev.r200 && remL < 200) { ev.r200 = 1; if (P) showBig('残り200m', 1.0); const L = R.legend; const s = L && ord.indexOf(L) < 3 ? `${L.name}が迫る!` : `${ord[1].name}が迫る!`; comment(`残り200!${s}`, true, true); }
  if (R.legend && !ev.lg && D - R.legend.p < 600 && D - R.legend.p > 250) { const li = ord.indexOf(R.legend); if (li > 0 && li < 5 && R.legend.v > lead.v) { ev.lg = 1; comment(`外から${R.legend.name}!伝説の末脚!`, true, true); } }
}
function onFinish(h) {
  if (R.demo) return;
  if (h.place === 1) {
    AU.set(AU.crowd, 0.5, 0.1);
    const P = R.player; let txt;
    if (h === P) txt = R.legend ? `${P.name}、ゴールイン!伝説の${R.legend.name}を打ち破った!` : `${P.name}、ゴールイン!`;
    else txt = `${h.name}、ゴールイン!`;
    comment(txt, true, true);
  }
  if (h.isPlayer) { R.playerDoneT = R.t; showBig(h.place === 1 ? '1着!!<small>VICTORY</small>' : `${h.place}着<small>FINISH</small>`, 2.6); AU.jingle(h.place === 1); }
}
// first-person view hides the player's own rider except the arms; every other camera must see the whole rider
function setRiderHidden(h, hide) {
  h.riderHidden = !!hide; h.H.J.mat.userData.U.uHideHead.value = hide ? 1 : 0; if (h.H.J.setArmsOnly) h.H.J.setArmsOnly(!!hide);
  if (h.H.J.headProps) h.H.J.headProps.forEach(o => o.visible = !hide);
}
const NOSE = 1.3; // metres from the horse's origin to its nose at full stretch
function takePhoto() {
  const lead = R.order[0];
  // side camera at finish line
  const fp = trackPos(TR.sFinish, TR.W + 18, {});
  const W = 960, Hh = 540;
  photoCam.position.set(fp.x, 3.2, fp.z); photoCam.lookAt(TR.R + 6, 1.4, fp.z);
  photoCam.near = 17.8; // starts just inside the outer rail: the goal pillar and rail in front of the lens are cut away
  photoCam.setViewOffset(W, Hh, W * 0.16, 0, W, Hh); // the field is still arriving from the right: give it the room
  const lineX = W * 0.34; const rt = new THREE.WebGLRenderTarget(W, Hh, { samples: 4 }); rt.texture.encoding = THREE.sRGBEncoding;
  hideLabels();
  for (const h of R.horses) if (Math.abs(R.D - h.p) < 16) { HorseKit.setLOD(h.H, true, 1, false); updateReins(h.H); } // full models in the picture
  const wasHidden = R.player && R.player.riderHidden; if (wasHidden) setRiderHidden(R.player, false);
  env.bigScr.visible = false; renderer.setRenderTarget(rt); renderer.render(scene, photoCam); renderer.setRenderTarget(null); env.bigScr.visible = true;
  if (wasHidden) setRiderHidden(R.player, true);
  const buf = new Uint8Array(W * Hh * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, Hh, buf); rt.dispose();
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'); const img = g.createImageData(W, Hh);
  for (let y = 0; y < Hh; y++) { const src = (Hh - 1 - y) * W * 4; img.data.set(buf.subarray(src, src + W * 4), y * W * 4); }
  g.putImageData(img, 0, 0);
  // Official G1 Photo-Finish slit line & broadcast lower-third bar
  g.strokeStyle = 'rgba(235,55,55,.92)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(lineX, 0); g.lineTo(lineX, Hh); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(lineX + 2, 0); g.lineTo(lineX + 2, Hh); g.stroke();
  g.fillStyle = 'rgba(8,26,18,.82)'; g.fillRect(0, Hh - 44, W, 44);
  g.fillStyle = '#e4c27a'; g.fillRect(0, Hh - 44, W, 2);
  g.fillStyle = '#fff'; g.font = 'bold 19px sans-serif'; g.fillText(`G1 PHOTO FINISH   ${R.def.name}  (${R.def.surf}${R.def.dist}m・${R.def.cond})`, 16, Hh - 15);
  g.fillStyle = '#e4c27a'; g.font = 'bold 22px monospace'; g.textAlign = 'right'; g.fillText(fmtTime(R.t - R.startTime + (lead ? Math.max(0, R.D - lead.p) / Math.max(8, lead.v) : 0)), W - 16, Hh - 14);
  R.photo = c.toDataURL('image/jpeg', 0.90);
  const fl = $('flash'); fl.style.transition = 'none'; fl.style.opacity = 0; if (fl.animate) fl.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
}

// ================= cameras =================
const camState = { pos: V3(0, 5, 0), look: V3(0, 0, 0), fov: 70, roll: 0, init: false };
function camFirstPerson(h, dt) {
  const H = h.H; H.root.updateMatrixWorld(true);
  const bodyY = H.bobY;
  H.J.bones.jhead.updateMatrixWorld(true); const p = H.J.bones.jhead.localToWorld(_v1.set(0, H.J.eye.y - window.JOCKEY_DATA.joints.jhead[1] + 0.0, H.J.eye.z - window.JOCKEY_DATA.joints.jhead[2] - 0.36));
  camState.kick = Math.max(0, (camState.kick || 0) - dt * 4);
  camState.hoofShake = Math.max(0, (camState.hoofShake || 0) - dt * 0.14);
  const gl = Math.max(0, H.whipLift || 0), kk = camState.kick, hs = camState.hoofShake;
  const look = H.root.localToWorld(_v2.set(-h.lat * 0.6 - gl * 1.6, -0.6 + bodyY * 0.2 - kk * kk * 0.5 - hs * 2.2 + Math.sin(kk * 40) * kk * 0.08, 12));
  // spring-filter the eye in the horse's local frame: keeps the gallop rhythm, drops bone-level jitter
  const lp = H.root.worldToLocal(_v3.copy(p));
  if (!camState.lp || !camState.init) camState.lp = lp.clone(); else { const k = 1 - Math.exp(-22 * dt); camState.lp.lerp(lp, k); }
  p.copy(H.root.localToWorld(_v3.copy(camState.lp)));
  camState.pos.copy(p); camState.look.lerp(look, camState.init && camState.look.distanceTo(look) < 4 ? 1 - Math.exp(-14 * dt) : 1); camState.init = true;
  camera.position.copy(camState.pos); camera.lookAt(camState.look);
  camState.roll = damp(camState.roll, h.lat * 0.035 + Math.sin(TAU * h.g) * 0.006 * clamp(h.v / 16, 0, 1), 8, dt); camera.rotateZ(camState.roll);
}
function camChase(h, dt) {
  const H = h.H; const p = H.root.localToWorld(_v1.set(0, 3.8, -8.5)); const look = H.root.localToWorld(_v2.set(0, 1.8, 6));
  if (!camState.init) { camState.pos.copy(p); camState.look.copy(look); camState.init = true; }
  if (camState.pos.distanceTo(p) > 15) { camState.pos.copy(p); camState.look.copy(look); }
  camState.pos.lerp(p, 1 - Math.exp(-6 * dt)); camState.look.lerp(look, 1 - Math.exp(-10 * dt));
  camera.position.copy(camState.pos); camera.lookAt(camState.look);
}
const RP_ = h => h.rp !== undefined ? h.rp : h.p;
function packCenter(focus) { const ord = R.order; const lead = ord[0]; const f = focus || lead; return f; }
function tvCamUpdate(cam, focus, dt, st) {
  const ord = R.order; if (!ord.length) return;
  const lead = ord[0]; const f = focus || lead;
  const midP = (RP_(lead) + RP_(f)) / 2 - 3;
  const tp = trackPos(R.s0 + midP, TR.W + 34, {}); const tgt = trackPos(R.s0 + midP + 4, 6, {});
  const want = V3(tp.x, 9, tp.z), look = V3(tgt.x, 1.5, tgt.z);
  if (!st.init) { st.pos = want.clone(); st.look = look.clone(); st.init = true; }
  st.pos.lerp(want, 1 - Math.exp(-3 * dt)); st.look.lerp(look, 1 - Math.exp(-5 * dt));
  cam.position.copy(st.pos); cam.lookAt(st.look);
  const spread = Math.max(14, Math.abs(RP_(lead) - RP_(f)) + 14); cam.fov = clamp(Math.atan(spread / 2 / 36) * 2 * 180 / Math.PI * 1.2, 14, 50); cam.updateProjectionMatrix();
}
const tvState = { init: false }, bigState = { init: false };
function directorCam(dt, t) { // cinematic cuts for replay / demo
  const ord = R.order; const lead = ord[0]; const focus = R.player || lead;
  const shot = Math.floor(t / 6) % 4; const rem = R.D - RP_(lead);
  if (rem < 260 && rem > -40) { // head-on finish
    const fp = trackPos(TR.sFinish + 30, 12, {}); camera.position.set(fp.x + 6, 4, fp.z); camera.lookAt(trackPos(R.s0 + RP_(lead), 8, {}).x, 1.5, trackPos(R.s0 + RP_(lead), 8, {}).z); camera.fov = 26; camera.updateProjectionMatrix(); return;
  }
  if (shot === 0 || shot === 2) { tvCamUpdate(camera, focus, dt, tvState); return; }
  if (shot === 1) { const tp = trackPos(R.s0 + RP_(lead) + 18, -2.5, {}); const lk = trackPos(R.s0 + RP_(lead) - 6, 6, {}); camera.position.set(tp.x, 1.8, tp.z); camera.lookAt(lk.x, 1.4, lk.z); camera.fov = 34; camera.updateProjectionMatrix(); return; }
  if (Math.floor(t / 6) % 8 === 3) { // low tracking close-up alongside the focus horse
    const H = focus.H; H.root.updateMatrixWorld(true); const u = (t % 6) / 6;
    camera.position.copy(H.root.localToWorld(_v1.set(-4.2, 1.1, 1.8 - u * 2.5))); camera.lookAt(H.root.localToWorld(_v2.set(0, 1.4, 0.4))); camera.fov = 34; camera.updateProjectionMatrix(); return;
  }
  const c = trackPos(R.s0 + RP_(focus), 6, {}); const a = t * 0.15; camera.position.set(c.x + Math.cos(a) * 40, 26, c.z + Math.sin(a) * 40); camera.lookAt(c.x, 0, c.z); camera.fov = 45; camera.updateProjectionMatrix();
}

// ================= labels / HUD =================
const labelsEl = $('labels'); const labelPool = [];
function hideLabels() { labelPool.forEach(l => l.style.display = 'none'); }
function getLabel(i) { if (!labelPool[i]) { const d = document.createElement('div'); d.className = 'hl'; labelsEl.appendChild(d); labelPool[i] = d; } return labelPool[i]; }
function updateLabels() {
  if (!R || R.demo || state.screen !== 'race') { hideLabels(); return; }
  const list = []; const lead = R.order[0];
  if (lead && !lead.isPlayer) list.push([lead, 'lead', '先頭']);
  if (R.legend && R.legend !== lead) list.push([R.legend, 'legend', '伝説']);
  else if (R.legend === lead) list[0] = [lead, 'legend', '先頭・伝説'];
  let n = 0; const W = window.innerWidth, Hh = window.innerHeight;
  for (const [h, cls, tag] of list) {
    const el = getLabel(n++); const p = h.H.root.position; _v1.set(p.x, 3.15, p.z).project(camera);
    const dist = camera.position.distanceTo(p);
    if (_v1.z > 1 || _v1.z < -1 || Math.abs(_v1.x) > 1.1 || Math.abs(_v1.y) > 1.1 || dist > 220) { el.style.display = 'none'; continue; }
    el.style.display = 'block'; el.className = 'hl ' + cls; el.innerHTML = `<small>${tag}</small>${h.name}`;
    el.style.left = ((_v1.x + 1) / 2 * W) + 'px'; el.style.top = ((1 - _v1.y) / 2 * Hh - 6) + 'px'; el.style.opacity = clamp(1.4 - dist / 160, 0.35, 1);
  }
  for (let i = n; i < labelPool.length; i++) labelPool[i].style.display = 'none';
}
const mm = $('minimap'); const mmc = mm.getContext('2d');
function hexCss(h) { return '#' + h.toString(16).padStart(6, '0'); }
let hudT = 0;
// one-line recommended action for the current situation (ガイド)
function guideText(P) {
  if (R.phase !== 'run') return state.easy ? 'ゲートが開いたら画面を長押しして好スタートを切ろう' : 'ゲートが開いたら ↑ で好スタートを切ろう';
  if (P.finished) return '';
  const rem = R.D - P.p, push = state.easy ? '長押し' : '↑', hold = state.easy ? '「ためる」' : '↓';
  const lane = state.easy ? '◀▶' : '←→';
  if (P.blocked && rem < 900) return `前が壁！ ${lane} で進路を外へ持ち出そう`;
  if (rem < 200) return `ラスト${Math.round(rem)}m、${push}で追い続けろ！`;
  if (inFinalStraight(P) || rem < 600) {
    if ((P.whipChain || 0) >= 2 && R.t - (P.lastWhip || -99) < 4) return 'ムチの連打は効きが落ちる。少し間をあけて入れよう';
    return `直線！ ${push}で追い出して、タップでムチ`;
  }
  if (keys.up && earlyZone(P.p, R.D)) return `まだ早い！ 追うと一気に消耗する。残り${Math.round(runIn(R.D) / 100) * 100}mまで我慢`;
  if (P.p < 300) return { '逃げ': 'ハナを奪おう。序盤は追って前へ', '先行': '好位につけよう。前から3〜5番手が理想', '差し': '中団で脚をためよう。慌てず馬なりで', '追込': '後方で脚をためよう。焦らず控える' }[P.style] || '位置を取ろう';
  if (P.sta / P.staMax < 0.45) return `スタミナが減っている。${hold}で控えて温存しよう`;
  if (P.tame < 0.6 && rem > 700) return `${hold}で控えると脚がたまり、直線の伸びが増す`;
  return '馬なりで折り合いをつけよう（何も押さない）';
}
const lfm = $('lf-map'), lfc = lfm.getContext('2d');
function updateLF(dt) {
  const P = R.player, N = R.N, pos = P.finished ? P.place : R.order.indexOf(P) + 1;
  $('lf-rank').textContent = R.phase === 'run' ? pos : '—'; $('lf-n').textContent = N;
  const rem = Math.max(0, Math.ceil(R.D - P.p)); $('lf-remv').textContent = P.finished ? 0 : rem;
  if ($('lf-kmh')) $('lf-kmh').textContent = Math.round(P.v * 3.6);
  $('lf-prog').firstElementChild.style.width = clamp(P.p / R.D * 100, 0, 100) + '%';
  const yr = P.sta / P.staMax; $('lf-yrv').textContent = Math.round(yr * 100); const ring = $('lf-ringv'); ring.setAttribute('stroke-dashoffset', (289 * (1 - yr)).toFixed(1)); ring.setAttribute('stroke', yr < 0.2 ? '#ff8a5b' : '#e4c27a');
  $('lf-push').classList.toggle('on', !!keys.up);
  const pc = keys.down ? 'tame' : state.pace; if (pc !== R.lfPace) { R.lfPace = pc; document.querySelectorAll('#lf-pace button').forEach(b => b.classList.toggle('on', b.dataset.p === pc)); }
  $('lf-l').classList.toggle('on', !!keys.left); $('lf-r').classList.toggle('on', !!keys.right);
  const wl = P.whipLeft ?? 5; $('lf-whipn').textContent = wl; const wb = $('lf-whip');
  wb.classList.toggle('off', wl <= 0 || R.phase !== 'run'); wb.classList.toggle('good', wl > 0 && R.phase === 'run' && P.started && !P.finished && R.D - P.p < 800 && whipWindow(P));
  const tags = []; if (P.drafting && R.phase === 'run' && !P.finished) tags.push('風よけ'); if (P.blocked && R.phase === 'run') tags.push('前が壁'); const th = tags.map(t => `<span>${t}</span>`).join(''); if (th !== R.lfTags) { R.lfTags = th; $('lf-tags').innerHTML = th; }
  // overtakes ("N頭抜き")
  if (R.phase === 'run' && P.p > 60 && !P.finished) {
    if (R.lfLastPos !== undefined && pos < R.lfLastPos) { const k = R.lfLastPos - pos; P.passes += k; R.passRun = (R.t - (R.passT || -9) < 2.5 ? R.passRun || 0 : 0) + k; R.passT = R.t; const el = $('lf-pass'); el.textContent = R.passRun + '頭抜き'; el.animate([{ opacity: 0, transform: 'translateX(20px)' }, { opacity: 1, transform: 'none', offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 1600, easing: 'ease-out' }); }
    R.lfLastPos = pos;
  }
  // formation map: who is around you (lateral position across, distance ahead/behind up/down)
  R.lfMapT = (R.lfMapT || 0) - dt; if (R.lfMapT > 0) return; R.lfMapT = 0.08;
  const w = lfm.clientWidth * 2, h = lfm.clientHeight * 2; if (lfm.width !== w || lfm.height !== h) { lfm.width = w; lfm.height = h; } lfc.clearRect(0, 0, w, h);
  const span = 34, pxm = h / span, mx = w * 0.12;
  lfc.strokeStyle = 'rgba(255,255,255,.75)'; lfc.lineWidth = 3; lfc.beginPath(); lfc.moveTo(mx * 0.6, h * 0.06); lfc.lineTo(mx * 0.6, h * 0.94); lfc.stroke();
  lfc.fillStyle = 'rgba(255,255,255,.75)'; lfc.font = `${Math.round(h * 0.09)}px sans-serif`; lfc.textAlign = 'right'; lfc.fillText('10m', w - 8, h * 0.62); lfc.fillRect(w - 6, h * 0.5 - 10 * pxm / 2, 2, 10 * pxm);
  for (const o of R.horses) { const dp = o.p - P.p; if (Math.abs(dp) > span / 2) continue; const X = mx + (w - mx * 1.8) * clamp(o.d / TR.W, 0, 1), Y = h / 2 - dp * pxm; lfc.fillStyle = o.isPlayer ? '#e4c27a' : o.isLegend ? '#ff8c8c' : '#fff'; lfc.beginPath(); lfc.arc(X, Y, o.isPlayer ? 7 : 5.5, 0, TAU); lfc.fill(); }
}
function updateHUD(dt) {
  if (!R || R.demo) return;
  updateLF(dt);
  const P = R.player; const T = R.phase === 'run' ? R.t - R.startTime : 0;
  const rem = Math.max(0, Math.ceil(R.D - P.p));
  $('hud-rem-n').innerHTML = (P.finished ? 'GOAL' : rem + '<small>m</small>');
  $('hud-time').textContent = fmtTime(P.finished ? P.ft : T);
  $('g-sta').querySelector('i').style.width = (P.sta / P.staMax * 100) + '%'; $('g-sta-v').textContent = Math.round(P.sta / P.staMax * 100) + '%';
  $('g-tame').querySelector('i').style.width = (P.tame * 100) + '%'; $('g-tame-v').textContent = P.tame > 0.01 ? Math.round(P.tame * 100) + '%' : '';
  $('hud-kmh').textContent = Math.round(P.v * 3.6);
  const pk = keys.up ? 'up' : keys.down ? 'down' : 'none';
  if (pk !== R.paceShown) { R.paceShown = pk; document.querySelectorAll('#pace span').forEach(e => e.classList.toggle('on', e.dataset.k === pk)); }
  R.guideT = (R.guideT || 0) - dt; if (R.guideT <= 0) { R.guideT = 0.5; const g = state.guide ? guideText(P) : ''; const el = $('guide'); if (g !== R.guideShown) { R.guideShown = g; el.innerHTML = g ? '<b>GUIDE</b>' + g : ''; el.classList.toggle('on', !!g); } }
  const pos = R.order.indexOf(P) + 1; $('hud-pos').innerHTML = (P.finished ? P.place : pos) + `<small>/${R.N}</small>`;
  hudT -= dt; if (hudT <= 0) {
    hudT = 0.25;
    const ord = R.order; let html = ''; const show = new Set(ord.slice(0, 6)); show.add(P); if (R.legend) show.add(R.legend);
    ord.forEach((h, i) => { if (!show.has(h)) return; html += `<div class="${h.isPlayer ? 'me' : ''} ${h.isLegend ? 'lg' : ''}"><span class="pos">${i + 1}</span><span class="cap" style="background:${hexCss(WAKU_COL[h.frame])}"></span><span class="nm">${h.name}</span></div>`; });
    $('order').innerHTML = html;
  }
  // minimap
  if (!mm.offsetParent) return; // hidden in the current layout
  const w = mm.width = mm.clientWidth * 2, h = mm.height = mm.clientHeight * 2; mmc.clearRect(0, 0, w, h);
  const sx = (w - 30) / (TR.Ls + 2 * (TR.R + TR.W)), sz = sx; const toS = (x, z) => [w / 2 + z * sx, h / 2 - x * sz];
  mmc.strokeStyle = 'rgba(255,255,255,.35)'; mmc.lineWidth = 7; mmc.beginPath();
  for (let i = 0; i <= 120; i++) { const p = trackPos(i / 120 * TR.C, TR.W / 2, {}); const [X, Y] = toS(p.x, p.z); i ? mmc.lineTo(X, Y) : mmc.moveTo(X, Y); } mmc.stroke();
  const fp = trackPos(TR.sFinish, 0, {}); let [fx1, fy1] = toS(fp.x, fp.z); mmc.fillStyle = '#e5484d'; mmc.fillRect(fx1 - 2, fy1 - 10, 4, 14);
  for (const ho of R.horses) { if (ho.isPlayer) continue; const p = trackPos(R.s0 + ho.p, ho.d, {}); const [X, Y] = toS(p.x, p.z); mmc.fillStyle = ho.isLegend ? '#ff4d4d' : hexCss(WAKU_COL[ho.frame]); mmc.beginPath(); mmc.arc(X, Y, ho.isLegend ? 5 : 3.6, 0, TAU); mmc.fill(); }
  { const p = trackPos(R.s0 + P.p, P.d, {}); const [X, Y] = toS(p.x, p.z); mmc.fillStyle = '#e9c46a'; mmc.strokeStyle = '#000'; mmc.lineWidth = 2; mmc.beginPath(); mmc.arc(X, Y, 6.5, 0, TAU); mmc.fill(); mmc.stroke(); }
}
let fxBusy = true;
function drawFX(intensity, dt) {
  const GF = window.NeonFX && NeonFX.GoggleFX, busy = intensity > 0.02 || !!(GF && state.camMode === 0 && state.screen === 'race' && (GF.specks.length || GF.wipeX >= 0));
  if (busy !== fxBusy) { fxBusy = busy; fx.style.display = busy ? '' : 'none'; if (!busy) fxc.clearRect(0, 0, fx.width, fx.height); }
  if (!busy) return;
  const w = fx.width, h = fx.height; fxc.clearRect(0, 0, w, h);
  if (window.NeonFX && state.camMode === 0 && state.screen === 'race') {
    NeonFX.GoggleFX.draw(fxc, w, h, dt, intensity);
  }
  if (intensity <= 0.02) return;
  fxc.save(); fxc.translate(w / 2, h * 0.45);
  for (let i = 0; i < 60 * intensity; i++) {
    const a = Math.random() * TAU; const r0 = rnd(0.35, 0.6) * Math.max(w, h); const len = rnd(40, 160) * intensity;
    fxc.strokeStyle = `rgba(255,255,255,${0.12 * intensity})`; fxc.lineWidth = rnd(1, 2.5);
    fxc.beginPath(); fxc.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.7); fxc.lineTo(Math.cos(a) * (r0 + len), Math.sin(a) * (r0 + len) * 0.7); fxc.stroke();
  }
  fxc.restore();
}

// ================= screens =================
const screens = ['title', 'trial', 'create', 'name', 'intro', 'hud', 'result', 'summary', 'hof', 'help', 'pause', 'gfx'];
function showScreen(name, keep) { if (name === 'title' && typeof renderHome === 'function') setTimeout(renderHome, 0); screens.forEach(s => { const el = $('scr-' + s) || $(s); if (!el) return; if (s === name) el.classList.add('on'); else if (!keep || !keep.includes(s)) el.classList.remove('on'); }); if (name !== 'hud') { $('touch').style.display = 'none'; } }

// ---- paddock (horse preview) ----
const _v3 = new THREE.Vector3(); const PADDOCK_LIGHT = [new THREE.Color(0xfff0d8).multiplyScalar(2.6), new THREE.Color(0xcfe0ff).multiplyScalar(1.1), new THREE.Color(0x302820).multiplyScalar(1.0)];
const paddock = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(32, 1, 0.1, 200), H: null, t: 0 };
(() => {
  const s = paddock.scene; s.background = new THREE.Color(0x13202a); s.fog = new THREE.Fog(0x13202a, 18, 52);
  s.add(new THREE.HemisphereLight(0xdfeeff, 0x3b4d34, 1.05));
  const key = new THREE.SpotLight(0xfff2dc, 3.4, 48, 0.72, 0.5, 1); key.position.set(5, 10, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); s.add(key); s.add(key.target);
  const fill = new THREE.DirectionalLight(0xcce2ff, 1.15); fill.position.set(-7, 6, 5); s.add(fill);
  const rim = new THREE.DirectionalLight(0x98baff, 1.35); rim.position.set(-6, 5, -6); s.add(rim);
  // warm kicker from behind-right: draws a gloss line along topline, croup and forearm
  const kick = new THREE.SpotLight(0xffdca8, 1.5, 36, 0.75, 0.6, 1); kick.position.set(6, 4.2, -7); s.add(kick); s.add(kick.target);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 1, color: 0x8a8070 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; fl.userData.fallbackPaddock = true; s.add(fl);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.06, 6, 80), new THREE.MeshStandardMaterial({ color: 0xe9c46a, emissive: 0x6b4a10 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.6; ring.userData.fallbackPaddock = true; s.add(ring);
})();
function setPaddockHorse(p) {
  if (paddock.H) { paddock.scene.remove(paddock.H.root); }
  paddock.H = buildHorse({ coat: p.coat, silk: { main: '#14213d', sub: '#e9c46a', pattern: 'hoops', sleeve: 0xe9c46a }, num: 1, frame: 0 });
  paddock.H.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  // paddock = show the horse itself: led without the rider
  paddock.H.jockey.visible = false; paddock.H.reins.visible = false;
  paddock.scene.add(paddock.H.root);
}
function renderPaddock(dt) {
  paddock.t += dt; const H = paddock.H; if (!H) return;
  if (HT) { const ph = parseFloat(HT); animHorse(H, ph, 1, 0.016, 0); H.root.rotation.y = Math.PI / 2; const w = window.innerWidth, h = window.innerHeight; paddock.cam.aspect = w / h; paddock.cam.fov = 30; paddock.cam.updateProjectionMatrix(); paddock.cam.position.set(0, 1.3, 9); paddock.cam.lookAt(0, 1.2, 0); renderer.render(paddock.scene, paddock.cam); return; }
  const walking = 0; paddock.g = ((paddock.g || 0) + dt * 0.9) % 1;
  animHorse(H, paddock.g, walking, dt, 0);
  H.root.rotation.y = 0;
  const w = window.innerWidth, h = window.innerHeight; paddock.cam.aspect = w / h;
  // camera tour: slow dolly between hero angles that show the conformation (blend 1.6 s between shots)
  // [azimuth (0 = horse's right side), height, distance, look-at y, look-at z, fov]
  const SH = [[0.55, 1.9, 7.6, 1.25, 0.15, 32], [1.25, 1.75, 3.2, 1.75, 1.0, 30], [-0.15, 1.0, 6.4, 1.05, 0.0, 34], [-2.5, 1.7, 6.2, 1.3, -0.2, 32], [2.25, 2.6, 7.2, 1.2, 0.1, 32]];
  const DUR = 5.5, tt = paddock.t / DUR, i0 = Math.floor(tt) % SH.length, i1 = (i0 + 1) % SH.length, fr = tt - Math.floor(tt);
  const bl = smooth(clamp((fr - (1 - 1.6 / DUR)) / (1.6 / DUR), 0, 1));
  const A = SH[i0], Bs = SH[i1], m = k => lerp(A[k], Bs[k], bl);
  const az = m(0) + fr * 0.12, dist = m(2) * (1 - fr * 0.04), ly = m(3), lz = m(4);
  const wide = w > 760, narrow = !wide;
  const cx = -Math.cos(az) * dist, cz = Math.sin(az) * dist;
  paddock.cam.position.set(cx, m(1), lz + cz); paddock.cam.fov = m(5) + (narrow ? 8 : 0); paddock.cam.updateProjectionMatrix();
  // wide screens: put the horse on the right third (UI panel sits on the left)
  const fwd = _v1.set(-cx, ly - m(1), -cz).normalize(), right = _v2.crossVectors(fwd, V3(0, 1, 0)).normalize();
  const sh = wide ? dist * 0.26 : 0;
  paddock.cam.lookAt(-right.x * sh, ly - (narrow ? 0.45 : 0), lz - right.z * sh);
  if (HAS_POST && perf.level < 3) PostFX.render(paddock.scene, paddock.cam, { blur: 0, bloom: 0.24, dof: perf.level < 2 ? 0.56 : 0, focus: dist, gradeMode: 0 }); else renderer.render(paddock.scene, paddock.cam);
  drawVignette();
}

// ---- create screen ----
const REEL_DEF = [['毛色', () => wpick(COATS).name], ['性別', () => wpick(SEXES).name], ['距離適性', () => wpick(DISTS).name], ['馬場適性', () => wpick(SURFS).name], ['特性1', () => pick(Object.keys(TRAITS))], ['特性2', () => pick(Object.keys(TRAITS))]];
let spinning = false, spinCount = 0, draft = null;
function buildReels() { $('reels').innerHTML = REEL_DEF.map(([l]) => `<div class="reel"><div class="lab">${l}</div><div class="val">-</div></div>`).join(''); $('stats').innerHTML = STAT_KEYS.map(([k, n]) => `<div class="stat"><span>${n}</span><div class="bar"><i id="bar-${k}"></i></div><b id="let-${k}">-</b></div>`).join(''); }
function spin() {
  if (spinning) return; spinning = true; spinCount++; AU.init();
  $('spin-count').textContent = `${spinCount}回目`;
  const dec = $('b-decide'); dec.disabled = true; dec.style.opacity = .5;
  draft = genHorse();
  const finals = [draft.coat.name, draft.sex, draft.dist, draft.surf, draft.traits[0], draft.traits[1]];
  const reels = [...document.querySelectorAll('.reel')];
  $('rank-badge').textContent = '?'; $('rank-badge').style.color = 'var(--gold)';
  STAT_KEYS.forEach(([k]) => { $('bar-' + k).style.width = '0%'; $('let-' + k).textContent = '-'; });
  $('traits').innerHTML = '';
  reels.forEach(r => r.classList.add('spin'));
  let t0 = performance.now();
  const iv = setInterval(() => {
    const el = (performance.now() - t0) / 1000;
    reels.forEach((r, i) => { if (r.classList.contains('spin')) r.querySelector('.val').textContent = REEL_DEF[i][1](); });
    AU.blip(600 + Math.random() * 300);
    reels.forEach((r, i) => {
      if (r.classList.contains('spin') && el > 0.5 + i * 0.32) {
        r.classList.remove('spin'); r.querySelector('.val').textContent = finals[i]; r.classList.remove('hit'); void r.offsetWidth; r.classList.add('hit'); AU.tone(1200, 0.09, 'triangle', 0.15);
        if (i === 0) setPaddockHorse(draft);
      }
    });
    if (reels.every(r => !r.classList.contains('spin'))) {
      clearInterval(iv);
      setTimeout(() => {
        const rb = $('rank-badge'); rb.textContent = draft.rank; rb.style.color = letterCol(draft.rank); AU.ding();
        STAT_KEYS.forEach(([k], i) => setTimeout(() => { $('bar-' + k).style.width = draft.stats[k] + '%'; const L = letter(draft.stats[k]); const e = $('let-' + k); e.textContent = L; e.style.color = letterCol(L); }, i * 90));
        $('traits').innerHTML = draft.traits.map(t => `<div class="trait"><b>${t}</b><small>${TRAITS[t]}</small></div>`).join('') + `<div class="trait"><b>脚質:${draft.style}</b><small>AIが想定する得意な位置取り</small></div>`;
        spinning = false; dec.disabled = false; dec.style.opacity = 1;
      }, 250);
    }
  }, 60);
}

// ---- intro ----
function showIntro() {
  const def = state.races[state.idx];
  if (def.seed) withSeed(def.seed, () => setupRace(def)); else setupRace(def);
  state.screen = 'intro'; showScreen('intro');
  $('intro-kicker').textContent = `ROUND ${state.idx + 1} / 3`;
  $('intro-name').textContent = def.name;
  const todName = { day: '晴れ・昼', evening: '夕暮れ', night: 'ナイター' }[def.tod];
  const weather = def.cond === '重' || def.cond === '不良' ? '雨' : def.cond === '稍重' ? '曇り' : '晴れ';
  $('intro-info').textContent = `${def.surf} ${def.dist}m(右回り) / 馬場:${def.cond} / 天候:${def.tod === 'night' ? weather + '・ナイター' : weather} / ${R.N}頭立て`;
  $('intro-legend-text').innerHTML = `<b>${def.legend[0]}</b>(${def.legend[2]})— ${def.legend[1]}<br>この伝説の名馬に勝てば、歴史が変わる。<br><span style="color:${R.player.kehai[1]}">あなたの馬のパドック気配: ${R.player.kehai[0]} ${R.player.kehai[3]}</span>`;
  if (state.trial) $('intro-kicker').textContent = state.recordKey ? (state.mode === 'weekly' ? '今週のレース' : '今日のレース') : '試走';
  const rows = R.horses.map(h => `<tr class="${h.isPlayer ? 'me' : h.isLegend ? 'lg' : ''}"><td><span class="waku" style="background:${hexCss(WAKU_COL[h.frame])};color:${WAKU_TXT[h.frame]}">${h.frame + 1}</span></td><td>${h.num}</td><td>${h.name}${h.isPlayer ? ' (あなた)' : ''}${h.isLegend ? ' <span style="color:#ff8c8c">★伝説</span>' : ''}</td><td>${h.style}</td><td style="color:${h.kehai[1]}">${h.kehai[0]}</td><td>${h.pop}</td><td>${h.odds.toFixed(1)}</td></tr>`).join('');
  $('intro-field').innerHTML = rows;
  introCamT = 0;
}
let introCamT = 0;
// showcase cuts: only your horse on screen (neighbours and the gate would block a close camera)
function heroSolo(on) {
  if (!R || !!R.heroOn === on) return; R.heroOn = on;
  R.horses.forEach(h => { if (!h.isPlayer) h.H.root.visible = !on; });
  if (gate && gate.g) gate.g.visible = !on;
}
function introCam(dt) {
  introCamT += dt;
  // pre-race: alternate close "hero" shots of your own horse with the wide view of the field
  const P = R.player, slot = Math.floor(introCamT / 4.5) % 4, f = (introCamT % 4.5) / 4.5;
  const hero = P && slot !== 0 && state.screen === 'intro';
  heroSolo(hero);
  if (hero) {
    const H = P.H; H.root.updateMatrixWorld(true);
    const C = [null, [-5.6, 1.6, 4.6, 0, 1.3, 0.2, 32], [-7.6, 1.15, -0.2, 0, 1.15, 0.0, 32], [-2.6, 1.95, 4.0, 0, 1.8, 1.3, 28]][slot];
    camera.position.copy(H.root.localToWorld(_v1.set(C[0] - f * 0.5, C[1] + f * 0.1, C[2] - f * 0.4)));
    const tg = H.root.localToWorld(_v2.set(C[3], C[4], C[5]));
    // the race card covers the right side on wide screens: frame the horse on the left third
    if (window.innerWidth > 760) { const d = camera.position.distanceTo(tg); const fw = _v3.subVectors(tg, camera.position).normalize(); const rt = fw.cross(V3(0, 1, 0)).normalize(); tg.addScaledVector(rt, d * 0.3); }
    camera.lookAt(tg); camera.fov = C[6]; camera.updateProjectionMatrix(); return;
  }
  const g = trackPos(R.s0, 8, {}); const a = introCamT * 0.12 + 1;
  camera.position.set(g.x + Math.cos(a) * 34, 12 + Math.sin(introCamT * 0.2) * 3, g.z + Math.sin(a) * 34); camera.lookAt(g.x, 1.5, g.z); camera.fov = 45; camera.updateProjectionMatrix();
}

// ---- results ----
function marginText(dm) {
  const L = dm / 2.4;
  if (L < 0.05) return '同着'; if (L < 0.12) return 'ハナ'; if (L < 0.25) return 'アタマ'; if (L < 0.45) return 'クビ';
  if (L < 0.62) return '1/2'; if (L < 0.87) return '3/4'; if (L < 1.12) return '1'; if (L < 1.37) return '1 1/4'; if (L < 1.62) return '1 1/2'; if (L < 1.87) return '1 3/4';
  if (L < 2.25) return '2'; if (L < 2.75) return '2 1/2'; if (L < 3.25) return '3'; if (L < 3.75) return '3 1/2'; if (L < 4.5) return '4'; if (L < 5.5) return '5';
  if (L < 10) return Math.round(L) + ''; return '大差';
}
function finalizeOrder() {
  // extrapolate unfinished
  const T = R.t - R.startTime;
  R.horses.forEach(h => { if (!h.finished) { h.finished = true; h.ft = T + (R.D - h.p) / Math.max(8, h.v); R.finishOrder.push(h); } });
  R.finishOrder.sort((a, b) => a.ft - b.ft); R.finishOrder.forEach((h, i) => h.place = i + 1);
}
function showResult() {
  finalizeOrder();
  state.screen = 'result'; showScreen('result'); hideLabels(); fxc.clearRect(0, 0, fx.width, fx.height);
  const P = R.player; const fo = R.finishOrder; const win = fo[0];
  const rows = fo.map((h, i) => { const prev = fo[i - 1]; const m = i === 0 ? '' : marginText((h.ft - prev.ft) * Math.max(14, h.v || 15)); const up3 = h.t600 !== null ? (h.ft - (h.t600 - R.startTime)).toFixed(1) : '-'; return `<tr class="${h.isPlayer ? 'me' : h.isLegend ? 'lg' : ''}"><td>${i + 1}</td><td>${h.num}</td><td>${h.name}${h.isLegend ? ' ★' : ''}</td><td>${fmtTime(h.ft)}</td><td>${m}</td><td>${up3}</td></tr>`; }).join('');
  $('result-table').innerHTML = rows;
  $('result-place').innerHTML = `${P.place}<small>着</small>`;
  $('result-kicker').textContent = `ROUND ${state.idx + 1} / 3 ・ ${R.def.name}`;
  const beatLegend = R.legend && P.place < R.legend.place;
  let title, cm;
  if (P.place === 1) { title = '歴史が書き換わった!'; cm = `${R.legend.name}を${marginText((R.legend.ft - P.ft) * 15)}差で退け、${R.def.name}を制覇。`; }
  else if (beatLegend) { title = `${P.place}着、伝説には先着!`; cm = `勝ったのは${win.name}。それでも${R.legend.name}より前でゴールした。`; }
  else if (P.place <= 3) { title = `惜しい!${P.place}着`; cm = `勝ったのは${win.name}。あと少しで届いた。`; }
  else { title = `${P.place}着…`; cm = `勝ったのは${win.name}。仕掛けどころとスタミナ配分を見直そう。`; }
  if (P.sta <= 0.5 && P.place > 1) cm += ' 最後はスタミナ切れ。中盤は抑えて脚をためよう。';
  $('result-title').textContent = title; $('result-comment').textContent = cm;
  { // LAST-FURLONG style summary: margin, time, overtakes, reserve, XP, perfect sticks, goals
    const mg = P.place === 1 ? (fo[1] ? marginText((fo[1].ft - P.ft) * 15) : '-') : marginText((P.ft - win.ft) * 15);
    $('rs-margin').textContent = P.place === 1 ? (mg === '-' ? '-' : mg + ' 差勝ち') : mg + ' 遅れ'; $('rs-time').textContent = fmtTime(P.ft); $('rs-pass').textContent = P.passes || 0; $('rs-yr').textContent = Math.round(P.sta / P.staMax * 100) + '%';
    if (!R.xpGiven) {
      R.xpGiven = true;
      let xp = ([80, 50, 35][P.place - 1] || 15) + Math.min(6, P.passes || 0) * 5 + Math.min(5, P.perfectWhips || 0) * 6;
      if (state.diff === 'easy') xp = Math.round(xp * 0.6);
      const before = PROG.xp; PROG.xp += xp; R.xpGain = xp; R.xpBefore = before;
      const dk = dayKey(); const gl = todaysGoals(); const done = PROG.goals[dk] || (PROG.goals[dk] = []); R.newGoals = [];
      gl.forEach(i => { if (!done.includes(i) && GOALS[i][1](P, R)) { done.push(i); R.newGoals.push(GOALS[i][0]); } });
      if (state.recordKey && (!PROG.best[state.recordKey] || P.ft < PROG.best[state.recordKey])) { R.newBest = !!PROG.best[state.recordKey] || true; PROG.best[state.recordKey] = P.ft; }
      saveProg();
    }
    const g = grade(PROG.xp), nx = g === 'G3' ? 800 : g === 'G2' ? 2000 : 2000, lo = g === 'G3' ? 0 : g === 'G2' ? 800 : 0;
    $('rs-xp').textContent = '+' + R.xpGain + ' XP'; $('rs-xpnext').textContent = g === 'G1' ? 'G1 到達' : `${g === 'G3' ? 'G2' : 'G1'}まであと${nx - PROG.xp} XP`;
    const bar = $('rs-xpbar'); bar.style.transition = 'none'; bar.style.width = (g === 'G1' ? 100 : clamp((R.xpBefore - lo) / (nx - lo), 0, 1) * 100) + '%'; requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = ''; bar.style.width = (g === 'G1' ? 100 : clamp((PROG.xp - lo) / (nx - lo), 0, 1) * 100) + '%'; }));
    const notes = [`ぴったりの鞭 ${P.perfectWhips || 0}回`]; if (state.recordKey && R.newBest) notes.push('自己ベスト更新！'); R.newGoals.forEach(t => notes.push('目標達成: ' + t));
    $('rs-notes').innerHTML = notes.map(t => `<span>${t}</span>`).join('');
  }
  $('photo').src = R.photo || ''; $('stamp').style.display = beatLegend ? 'block' : 'none'; $('stamp').textContent = P.place === 1 ? '伝説撃破' : '伝説に先着';
  $('b-next').textContent = state.trial ? 'タイトルへ' : state.idx < 2 ? '次のレースへ' : '最終成績を見る';
  if (state.trial) $('result-kicker').textContent = (state.recordKey ? (state.mode === 'weekly' ? '今週のレース' : '今日のレース') : '試走') + ' ・ ' + R.def.name;
  if (!state.results[state.idx] || state.lastRecorded !== R) { state.results[state.idx] = { race: R.def.name, surf: R.def.surf, dist: R.def.dist, cond: R.def.cond, place: P.place, time: P.ft, legend: R.legend.name, beat: beatLegend, winner: win.name }; state.lastRecorded = R; }
  AU.set(AU.crowd, 0.12, 1); AU.set(AU.wind, 0, 0.5); AU.set(AU.rumble, 0, 0.5);
}
function showSummary() {
  state.screen = 'summary'; showScreen('summary');
  const rs = state.results; const wins = rs.filter(r => r.place === 1).length; const beats = rs.filter(r => r.beat).length;
  let t, d;
  if (wins === 3) { t = '伝説を超えし者'; d = '3戦全勝。歴史はあなたの名を刻む。'; }
  else if (beats === 3) { t = '歴史の破壊者'; d = '3頭の伝説すべてに先着した。'; }
  else if (wins === 2) { t = 'G1二冠の名手'; d = '二つの伝説を打ち破った。'; }
  else if (wins === 1) { t = '歴史に爪痕'; d = '一度は伝説を超えた。'; }
  else if (rs.some(r => r.place <= 3)) { t = '掲示板の常連'; d = '勝利まであと一歩。'; }
  else { t = '挑戦者'; d = '伝説の壁は厚い。次の一頭で再挑戦だ。'; }
  $('sum-horse').textContent = `${state.player.name}(${state.player.coat.name}・${state.player.sex}・${state.player.rank}ランク)`;
  $('sum-title').textContent = t; $('sum-desc').textContent = d;
  $('sum-list').innerHTML = rs.map(r => `<div class="sum-row"><div class="pl">${r.place}着</div><div class="info"><b>${r.race}</b><small>${r.surf}${r.dist}m・${r.cond} / 勝ち馬:${r.winner} / ${fmtTime(r.time)}${r.beat ? ' / <span style="color:#ff9c9c">伝説${r.legend}に先着</span>' : ''}</small></div></div>`).join('');
  try { const hof = JSON.parse(localStorage.getItem('jockeyeye_hof') || '[]'); hof.unshift({ name: state.player.name, coat: state.player.coat.name, sex: state.player.sex, rank: state.player.rank, title: t, results: rs.map(r => r.place), date: new Date().toLocaleDateString('ja-JP') }); localStorage.setItem('jockeyeye_hof', JSON.stringify(hof.slice(0, 50))); } catch (e) { }
  AU.jingle(wins > 0);
  startDemo();
  showScreen('summary');
}
function showHof() {
  let hof = []; try { hof = JSON.parse(localStorage.getItem('jockeyeye_hof') || '[]'); } catch (e) { }
  $('hof-list').innerHTML = hof.length ? hof.map(h => `<div class="sum-row"><div class="pl" style="font-size:18px;width:auto">${h.results.map(x => x + '着').join(' ')}</div><div class="info"><b>${h.name} — ${h.title}</b><small>${h.coat}・${h.sex}・${h.rank}ランク / ${h.date}</small></div></div>`).join('') : '<p>まだ記録がありません。最初の一頭を育てよう。</p>';
  showScreen('hof', ['title']);
}

// ---- replay ----
let RP = null;
function startReplay() {
  if (!R || !R.rec.length) return;
  RP = { t: 0, i: 0, dur: R.rec[R.rec.length - 1][0], camT: 0 };
  state.screen = 'replay'; showScreen('hud'); $('replay-tag').style.display = 'flex';
  if (R.player) setRiderHidden(R.player, false); camera.near = 0.3; camera.updateProjectionMatrix();
  ['hud-bottom', 'order', 'hud-rem', 'keys', 'hud-top', 'pace', 'guide', 'lf'].forEach(id => $(id).style.visibility = 'hidden');
  R.order = R.horses.slice(); tvState.init = false; R.photoTakenReplay = false;
}
function endReplay() { RP = null; ['hud-bottom', 'order', 'hud-rem', 'keys', 'hud-top', 'pace', 'guide', 'lf'].forEach(id => $(id).style.visibility = ''); $('replay-tag').style.display = 'none'; state.screen = 'result'; showScreen('result'); }
function updateReplay(dt) {
  RP.t += dt; const rec = R.rec;
  while (RP.i < rec.length - 2 && rec[RP.i + 1][0] < RP.t) RP.i++;
  const a = rec[RP.i], b = rec[Math.min(RP.i + 1, rec.length - 1)]; const f = clamp((RP.t - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1);
  R.horses.forEach((h, i) => { const k = 1 + i * 4; const prevD = h.d; h.p = lerp(a[k], b[k], f); h.d = lerp(a[k + 1], b[k + 1], f); let g0 = a[k + 2], g1 = b[k + 2]; if (g1 < g0) g1 += 1; h.g = (lerp(g0, g1, f)) % 1; h.v = lerp(a[k + 3], b[k + 3], f); h.lat = dt > 0 ? (h.d - prevD) / dt : 0; });
  R.order.sort((x, y) => y.p - x.p);
  placeHorses(dt);
  directorCam(dt, RP.t);
  if (RP.t > RP.dur + 1.5) endReplay();
}

// ---- demo (title background) ----
function startDemo() {
  const def = Object.assign({}, pick(RACES.filter(r => r.surf === '芝')), { cond: '良', tod: pick(['day', 'day', 'evening']), legend: LEGENDS[0], round: 1 });
  setupRace(def, { demo: true });
  R.phase = 'run'; R.startTime = R.t; R.horses.forEach(h => h.started = false);
  tvState.init = false; R.demoT = 0;
}

// ================= input =================
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
window.addEventListener('keydown', e => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') { if (e.code === 'Enter') $('b-name-ok').click(); return; }
  const k = KEYMAP[e.code]; if (k) { keys[k] = true; e.preventDefault(); }
  if (state.screen === 'race' && R && !state.paused) {
    if ((e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') && !e.repeat) startPress();
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) doWhip(); }
    if (e.code === 'KeyC') cycleCam();
    if (e.code === 'Digit1') state.pace = 'tame'; if (e.code === 'Digit2') state.pace = 'cruise'; if (e.code === 'Digit3') state.pace = 'up';
  }
  if (state.screen === 'replay' && (e.code === 'Space' || e.code === 'Escape')) { e.preventDefault(); endReplay(); }
  if ((e.code === 'KeyP' || e.code === 'Escape') && state.screen === 'race') togglePause();
  if (e.code === 'KeyM') toggleSound();
});
window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
function startPress() {
  if (!R || !R.player) return;
  if (R.phase === 'gate') { if (R.gateDelay - R.phaseT < 0.35) R.early = true; }
  else if (R.phase === 'run' && R.awaitPress && R.pressT === null) R.pressT = R.t - R.startTime;
}
function doWhip() {
  const P = R && R.player; if (!P || R.phase !== 'run' || !P.started || P.finished || P.whipCD > 0) return;
  if ((P.whipLeft ?? 5) <= 0) { lfPop('ムチはもう残っていない', 0.9); return; }
  P.whipLeft = (P.whipLeft ?? 5) - 1;
  const perfect = whipWindow(P);
  P.whipCD = 0.8;
  startWhip(P, () => {
    // repeated sticks in quick succession lose effect; an empty tank barely responds
    P.whipChain = (R.t - (P.lastWhip || -99) < 4) ? (P.whipChain || 0) + 1 : 0; P.lastWhip = R.t;
    let pow = [1, 0.85, 0.7, 0.55, 0.45, 0.35][Math.min(5, P.whipChain)];
    if (perfect) { pow = Math.min(1.35, pow * 1.3); P.perfectWhips = (P.perfectWhips || 0) + 1; }
    if (P.sta <= 0) pow *= 0.3;
    P.whipPow = pow; P.whipT = 1.5; P.sta = Math.max(0, P.sta - 0.8); P.whips++;
    camState.kick = 1;
    whipPop(perfect ? 'ぴったり！' : pow >= 0.8 ? '反応◎' : pow >= 0.55 ? '反応○' : '反応△', perfect ? 1 : pow);
  });
}
let whipAnim = 0;
// good moment for the stick: as the leading foreleg strikes the ground (about a third of each stride)
function whipWindow(P) { const ph = (((P.g - 0.38) % 1) + 1) % 1; return ph < 0.34; }
function lfPop(txt, dur = 1.1) { const el = $('lf-pop'); el.textContent = txt; el.animate([{ opacity: 0, transform: 'translate(-50%,8px)' }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: dur * 1000, easing: 'ease-out' }); }
function whipPop(txt, pow) {
  let el = $('whippop'); if (!el) { el = document.createElement('div'); el.id = 'whippop'; el.style.cssText = 'position:fixed;right:22%;top:38%;font:900 34px/1 system-ui,sans-serif;font-style:italic;color:#fff;text-shadow:0 2px 0 #000,0 0 18px rgba(255,120,40,.9);pointer-events:none;z-index:30;opacity:0;transition:none'; document.body.appendChild(el); }
  el.innerHTML = 'ムチ！<span style="font-size:20px;margin-left:8px;color:' + (pow >= 0.8 ? '#ffd36a' : pow >= 0.55 ? '#a7f3d0' : '#cbd5e1') + '">' + txt + '</span>';
  el.animate([{ opacity: 0, transform: 'translate(-30px,10px) scale(1.4)' }, { opacity: 1, transform: 'translate(0,0) scale(1)', offset: 0.15 }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: 'translate(20px,-14px) scale(.95)' }], { duration: 900, easing: 'ease-out' });
}
function cycleCam() { state.camMode = (state.camMode + 1) % 3; camState.init = false; tvState.init = false; showBig(['騎手目線', '後方カメラ', '中継カメラ'][state.camMode], 0.8); }
function togglePause() { state.paused = !state.paused; if (state.paused) { showScreen('pause', ['hud']); if (window.speechSynthesis) speechSynthesis.cancel(); } else { $('scr-pause').classList.remove('on'); } }
function toggleSound() { AU.setOn(!AU.on); $('b-sound').textContent = 'サウンド: ' + (AU.on ? 'ON' : 'OFF'); }
// one-touch (easy) input: hold anywhere = push, quick tap in the final 600m = whip
let pressAt = 0;
window.addEventListener('pointerdown', e => {
  if (state.screen !== 'race' || state.paused || !state.easy) return;
  if (e.target.closest && (e.target.closest('button') || e.target.closest('.modal'))) return;
  keys.up = true; pressAt = performance.now(); startPress(); AU.init();
});
window.addEventListener('pointerup', () => {
  if (!state.easy || pressAt === 0) return;
  keys.up = false;
  if (pressAt && performance.now() - pressAt < 230 && R && R.player && R.D - R.player.p < 600) doWhip();
  pressAt = 0;
});
// touch
function bindHold(id, k) { const el = $(id); const on = e => { e.preventDefault(); keys[k] = true; el.classList.add('on'); if (k === 'up') startPress(); }; const off = e => { e.preventDefault(); keys[k] = false; el.classList.remove('on'); }; el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off); }
bindHold('t-left', 'left'); bindHold('t-right', 'right'); bindHold('t-hold', 'down'); bindHold('t-push', 'up');
bindHold('lf-l', 'left'); bindHold('lf-r', 'right'); bindHold('lf-push', 'up');
document.querySelectorAll('#lf-pace button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); state.pace = b.dataset.p; }));
$('lf-whip').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); startPress(); doWhip(); });
$('lf-cam').addEventListener('click', e => { e.stopPropagation(); cycleCam(); });
$('lf-view').addEventListener('click', e => { e.stopPropagation(); state.camMode = state.camMode === 0 ? 1 : 0; camState.init = false; $('lf-view').textContent = state.camMode === 0 ? '目線' : '後方'; });
$('lf-pause').addEventListener('click', e => { e.stopPropagation(); togglePause(); });
$('t-whip').addEventListener('pointerdown', e => { e.preventDefault(); startPress(); doWhip(); });
$('t-cam').addEventListener('pointerdown', e => { e.preventDefault(); cycleCam(); });

// buttons
const startNormal = () => { AU.init(); VOICE.init(); state.trial = false; state.recordKey = null; state.results = []; state.idx = 0; spinCount = 0; state.screen = 'create'; showScreen('create'); buildReels(); spin(); };
$('b-help').onclick = () => showScreen('help', ['title']);
$('b-help-close').onclick = () => { $('scr-help').classList.remove('on'); };
$('b-hof').onclick = showHof; $('b-hof-close').onclick = () => $('scr-hof').classList.remove('on');
$('b-hof-clear').onclick = () => { try { localStorage.removeItem('jockeyeye_hof'); } catch (e) { } showHof(); };
$('b-sound').onclick = toggleSound;
function syncEasy() { $('b-easy').textContent = '操作: ' + (state.easy ? 'かんたん(長押しだけ)' : 'こだわり(キー操作)'); }
$('b-easy').onclick = () => { state.easy = !state.easy; try { localStorage.setItem('jockeyeye_easy', state.easy ? '1' : '0'); } catch (e) { } syncEasy(); };
syncEasy();
$('b-spin').onclick = spin;
$('b-decide').onclick = () => { if (!draft || spinning) return; state.screen = 'name'; showScreen('name'); $('name-input').value = ''; $('name-err').textContent = ''; setTimeout(() => $('name-input').focus(), 50); };
$('name-input').addEventListener('input', e => { const v = e.target.value.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)); if (v !== e.target.value) e.target.value = v; });
$('b-randname').onclick = () => { $('name-input').value = (pick(NAME_A) + pick(NAME_B)).slice(0, 9); };
$('b-name-ok').onclick = () => {
  const v = $('name-input').value.trim();
  if (!/^[ァ-ヶー]{2,9}$/.test(v)) { $('name-err').textContent = 'カタカナ2〜9文字で入力してください'; return; }
  if (LEGENDS.some(l => l[0] === v) || FILLER.includes(v)) { $('name-err').textContent = 'その名前は他の馬が使っています'; return; }
  state.player = Object.assign({}, draft, { name: v }); state.races = chooseRaces(state.player); state.idx = 0; state.results = [];
  document.activeElement.blur(); showIntro();
};
$('b-go').onclick = () => { AU.init(); VOICE.init(); startRaceSequence(); };
$('b-next').onclick = () => { if (state.trial) { state.trial = false; teardownRace(); startDemo(); state.screen = 'title'; showScreen('title'); return; } if (state.idx < 2) { state.idx++; showIntro(); } else showSummary(); };
$('b-retry').onclick = () => { state.results[state.idx] = null; showIntro(); };
$('b-replay').onclick = startReplay; $('b-skip').onclick = endReplay;
$('b-sum-title').onclick = () => { state.screen = 'title'; showScreen('title'); };
function syncGuide() { $('b-guide').textContent = 'ガイド: ' + (state.guide ? 'ON' : 'OFF'); }
$('b-guide').onclick = () => { state.guide = !state.guide; try { localStorage.setItem('jockeyeye_guide', state.guide ? '1' : '0'); } catch (e) { } syncGuide(); }; syncGuide();
$('b-trial').onclick = () => {
  $('tr-list').innerHTML = RACES.map((r, i) => `<button class="btn ghost small" data-i="${i}" style="text-align:left;line-height:1.35"><b>${r.name}</b><br><span style="color:var(--sub);font-size:12px">${r.surf} ${r.dist}m</span></button>`).join('');
  $('tr-list').querySelectorAll('button').forEach(b => b.onclick = () => startTrial(RACES[+b.dataset.i]));
  state.screen = 'trial'; showScreen('trial');
};
$('b-trial-close').onclick = () => { state.screen = 'title'; showScreen('title'); };
function startTrial(r) {
  AU.init();
  if (!state.player) { const d = genHorse(); state.player = Object.assign({}, d, { name: pick(['シソウノホシ', 'ハシリゾメ', 'ターフノカゼ', 'ハヤテノユメ']) }); }
  state.trial = true; state.recordKey = null; state.idx = 0; state.results = [];
  state.races = [Object.assign({}, r, { cond: $('tr-cond').value, tod: $('tr-tod').value, legend: pick(LEGENDS), round: 0 })];
  showIntro();
}
$('b-sum-new').onclick = () => startNormal();
// ================= home: ladder, daily / weekly races, goals, difficulty =================
const PROG = (() => { let d = {}; try { d = JSON.parse(localStorage.getItem('jockeyeye_prog') || '{}'); } catch (e) { } d.xp = d.xp || 0; d.best = d.best || {}; d.goals = d.goals || {}; return d; })();
function saveProg() { try { localStorage.setItem('jockeyeye_prog', JSON.stringify(PROG)); } catch (e) { } }
function dayKey(t = new Date()) { return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); }
function weekKey(t = new Date()) { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return 'w' + dayKey(d); }
function hashStr(x) { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function withSeed(seed, fn) { const r = Math.random; Math.random = mulberry(seed); try { return fn(); } finally { Math.random = r; } }
function grade(xp) { return xp >= 2000 ? 'G1' : xp >= 800 ? 'G2' : 'G3'; }
const GOALS = [['1着をとる', (P) => P.place === 1], ['3着以内に入る', (P) => P.place <= 3], ['ぴったりの鞭を2回決める', (P) => (P.perfectWhips || 0) >= 2], ['3頭以上抜く', (P) => (P.passes || 0) >= 3], ['余力20%以上でゴール', (P) => P.sta / P.staMax >= 0.2], ['好スタートを決める', (P, R) => !!R.goodStart]];
function todaysGoals() { return withSeed(hashStr(dayKey() + 'g'), () => shuffle([0, 1, 2, 3, 4, 5]).slice(0, 3)); }
function seededDef(key) { return withSeed(hashStr(key), () => { const r = pick(RACES); return Object.assign({}, r, { cond: wpick(CONDS.filter(c => c.name !== '不良')).name, tod: pick(['day', 'day', 'evening']), legend: pick(LEGENDS), round: 0, seed: hashStr(key + 'f') }); }); }
state.mode = 'normal'; state.diff = (() => { try { return localStorage.getItem('jockeyeye_diff') || 'normal'; } catch (e) { return 'normal'; } })();
function renderHome() {
  const xp = PROG.xp, g = grade(xp);
  $('home-xp').textContent = xp.toLocaleString() + ' XP';
  const L = [['G3', 0, 800], ['G2', 800, 2000], ['G1', 2000, 2000]];
  document.querySelectorAll('#ladder div').forEach((el, i) => { const [n, a, b] = L[i]; el.classList.toggle('cur', n === g); el.querySelector('i').style.setProperty('--f', (n === 'G1' ? (xp >= 2000 ? 100 : 0) : clamp((xp - a) / (b - a), 0, 1) * 100) + '%'); if (i === 0) el.querySelector('em').textContent = xp >= 800 ? '突破' : ''; });
  $('home-next').textContent = g === 'G1' ? '最高峰 G1 に到達。記録更新を狙おう' : `${g === 'G3' ? 'G2' : 'G1'}まであと${(g === 'G3' ? 800 : 2000) - xp} XP`;
  const dk = dayKey(), wk = weekKey(), dd = seededDef(dk), wd = seededDef(wk);
  $('hm-normal').textContent = state.player ? `相棒: ${state.player.name}` : 'スロットで相棒を決める';
  $('hm-daily').textContent = `${dd.name}\n自己ベスト ${PROG.best[dk] ? fmtTime(PROG.best[dk]) : '記録なし'}`;
  $('hm-weekly').textContent = `${wd.name}\n週間ベスト ${PROG.best[wk] ? fmtTime(PROG.best[wk]) : '記録なし'}`;
  const gs = todaysGoals(), done = PROG.goals[dk] || [];
  $('home-goallist').innerHTML = gs.map(i => `<li class="${done.includes(i) ? 'ok' : ''}">${GOALS[i][0]}</li>`).join(''); $('home-goaln').textContent = gs.filter(i => done.includes(i)).length + '/3';
  document.querySelectorAll('.hmode').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
  document.querySelectorAll('#home-diff button').forEach(b => b.classList.toggle('on', b.dataset.d === state.diff));
  const c = state.mode === 'normal' ? null : state.mode === 'daily' ? dd : wd;
  $('hc-name').textContent = c ? c.name : '相棒と3つのG1へ';
  $('hc-info').textContent = c ? `${c.surf} ${c.dist}m・右回り / 馬場:${c.cond}` : '距離と馬場の適性で出走レースが決まります';
  $('hc-img').style.background = c && c.surf === 'ダート' ? 'linear-gradient(180deg,#8fb7d8,#cfe2ee 55%,#8a6a48 56%,#6a4c32)' : 'linear-gradient(180deg,#8fb7d8,#cfe2ee 55%,#5f8f45 56%,#3f7a2c)';
}
document.querySelectorAll('.hmode').forEach(b => b.onclick = () => { state.mode = b.dataset.m; renderHome(); });
document.querySelectorAll('#home-diff button').forEach(b => b.onclick = () => { state.diff = b.dataset.d; try { localStorage.setItem('jockeyeye_diff', state.diff); } catch (e) { } renderHome(); });
$('b-start').onclick = () => {
  if (state.mode === 'normal') return startNormal();
  AU.init(); VOICE.init();
  const key = state.mode === 'daily' ? dayKey() : weekKey();
  if (!state.player) { const d = withSeed(hashStr(key + 'h'), () => genHorse()); state.player = Object.assign({}, d, { name: 'ハヤテノアイボウ' }); }
  state.trial = true; state.recordKey = key; state.idx = 0; state.results = [];
  state.races = [seededDef(key)];
  showIntro();
};
renderHome();
$('b-resume').onclick = togglePause;
$('b-restart').onclick = () => { state.paused = false; $('scr-pause').classList.remove('on'); showIntro(); };
$('b-quit').onclick = () => { state.paused = false; $('scr-pause').classList.remove('on'); startDemo(); state.screen = 'title'; showScreen('title'); };

// ================= main loop =================
let last = performance.now(); let frameN = 0; let acc = 0;
const perf = { acc: 0, n: 0, level: 0, bigEvery: 2, base: 0, lock: false, slow: 0 };
function applyQuality() {
  const L = perf.level, dpr = window.devicePixelRatio || 1, sm = L >= 2 ? 1024 : 2048;
  if (HAS_POST) PostFX.setSamples(L ? 2 : 4);
  renderer.setPixelRatio(L === 0 ? Math.min(dpr, 2) : L === 1 ? Math.min(dpr, 1.25) : L === 2 ? 1 : 0.8); resize();
  if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  perf.bigEvery = [2, 3, 6, 0][L];
}
// every 3 s of 3D racing: too slow -> one step down. If even the lowest step is hardly faster than full quality
// (the picture was not what held the machine back), go back to full quality and stay there.
function tuneQuality(fps) {
  if (perf.lock) { if (perf.level === 0 && fps < 20 && ++perf.slow >= 2) { perf.level = 3; applyQuality(); } return; }
  if (perf.level === 0) perf.base = fps;
  if (perf.level < 3) { if (fps < 42) { perf.level++; applyQuality(); } return; }
  perf.lock = true; if (perf.base >= 22 && fps < perf.base * 1.15) { perf.level = 0; applyQuality(); }
}
const DEBUG_DT = parseFloat(new URLSearchParams(location.search).get('dt') || '0');
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = (now - last) / 1000; let rdt = Math.min(0.05, realDt); last = now; frameN++;
  if (DEBUG_DT) rdt = DEBUG_DT;
  else if (state.screen === 'race' || state.screen === 'title' || state.screen === 'replay') { perf.acc += Math.min(0.25, realDt); perf.n++; if (perf.acc > 3) { const fps = perf.n / perf.acc; perf.acc = 0; perf.n = 0; tuneQuality(fps); } }
  if (bigT > 0) { bigT -= rdt; if (bigT <= 0) bigmsg.classList.remove('on'); }
  if (tickT > 0) { tickT -= rdt; if (tickT <= 0) ticker.classList.remove('on'); }
  if (state.screen === 'create' || state.screen === 'name') { HorseKit.setLight(_v3.set(5, 10, 6), PADDOCK_LIGHT[0], PADDOCK_LIGHT[1], PADDOCK_LIGHT[2]); HorseKit.setView(paddock.cam, renderer.domElement.height); renderPaddock(rdt); return; }
  if (env.hairLight) HorseKit.setLight(...env.hairLight); HorseKit.setView(camera, renderer.domElement.height);
  if (!R) { renderMain(rdt); drawVignette(); return; }
  const scr = state.screen;
  if (scr !== 'intro' && R.heroOn) heroSolo(false);
  let dt = rdt;
  if (scr === 'race' && !state.paused) {
    // slow motion near a close finish
    const P = R.player; const remP = R.D - P.p;
    let close = false; if (remP < 22 && remP > -2 && !R.photoTaken) for (const h of R.horses) if (h !== P && Math.abs(h.p - P.p) < 3.5) close = true;
    R.tsTarget = close ? 0.3 : 1; R.timeScale = damp(R.timeScale, R.tsTarget, 6, rdt);
    if (close && frameN % 30 === 0) AU.heart();
    dt = rdt * R.timeScale * TIME_SCALE;
    updateFlow(dt);
    if (R.phase === 'run') {
      acc += dt; while (acc >= SUB) { stepRace(SUB); acc -= SUB; R.recT += SUB; if (R.recT >= 1 / 30) { R.recT = 0; recordFrame(); } }
    } else { R.t += dt; }
    // photo
    const lead = R.order[0]; if (!R.photoTaken && lead && lead.p >= R.D - NOSE) { R.photoTaken = true; takePhoto(); }
    placeHorses(dt, R.phase === 'run' ? acc / SUB : undefined);
    if (gate) { const tgtOpen = R.phase === 'run' ? 1 : 0; gate.open = damp(gate.open, tgtOpen, 10, dt); gate.doors.forEach(d => d.piv.rotation.y = (d.sgn ? 1 : -1) * gate.open * 1.5); }
    // cameras
    if (R.phase === 'pre') { introCam(rdt); }
    else if (state.camMode === 0) { camFirstPerson(P, rdt); }
    else if (state.camMode === 1) { camChase(P, rdt); }
    else tvCamUpdate(camera, P, rdt, tvState);
    if (window.__camOverride) window.__camOverride(camera, P);
    if (R.phase !== 'pre' && state.camMode !== 2) { const boost = P.whipT > 0 ? 6 : 0; camState.fov = damp(camState.fov, (state.camMode === 0 ? 74 : 66) + clamp((P.v - 14) * 1.3, -6, 8) + boost, 4, rdt); camera.fov = camState.fov; camera.updateProjectionMatrix(); }
    setRiderHidden(P, state.camMode === 0 && R.phase !== 'pre');
    { const nr = state.camMode === 0 && R.phase !== 'pre' ? 0.06 : 0.3; if (camera.near !== nr) { camera.near = nr; camera.updateProjectionMatrix(); } }
    P.H.push = keys.up ? 1 : 0;
    updateReins(P.H);
    // audio
    if (AU.ctx) {
      const remL = R.D - R.order[0].p; const nearby = R.horses.filter(h => h !== P && Math.abs(h.p - P.p) < 15).length;
      AU.set(AU.crowd, R.phase === 'pre' ? 0.15 : (inFinalStraight(P) ? 0.22 + 0.35 * clamp(1 - remL / 350, 0, 1) : 0.06), 0.5);
      AU.set(AU.crowd2, inFinalStraight(P) ? 0.12 * clamp(1 - remL / 350, 0, 1) : 0, 0.5);
      AU.set(AU.wind, state.camMode === 0 ? clamp((P.v - 8) / 10, 0, 1) * 0.12 : 0.02, 0.3);
      AU.set(AU.rumble, R.phase === 'run' ? clamp(nearby / 6, 0, 1) * 0.5 + 0.1 : 0, 0.3);
    }
    if (P.finished) { R.doneTimer = (R.doneTimer || 0) + rdt; if (R.doneTimer > 4.5) showResult(); }
    // First-person Goggle Rain & Mud Splatter FX
    if (window.NeonFX && state.camMode === 0 && R.phase === 'run' && !P.finished) {
      if (env.rainy && Math.random() < rdt * 9) NeonFX.GoggleFX.addSplatter(false, 1);
      if ((P.drafting || P.blocked) && (env.surf === 'ダート' || env.wetAmt > 0.3) && Math.random() < rdt * (env.surf === 'ダート' ? 6.5 : 3.2)) {
        NeonFX.GoggleFX.addSplatter(true, 1);
      }
    }
    drawFX(state.camMode === 0 ? clamp((P.v - 16.2) / 2, 0, 1) * 0.8 + (P.whipT > 0 ? 0.4 : 0) : 0, rdt);
    updateHUD(rdt); updateLabels();
  } else if (scr === 'replay') {
    updateReplay(rdt);
  } else if (scr === 'intro') {
    placeHorses(rdt); introCam(rdt);
  } else if (scr === 'title' || scr === 'summary' || state.paused === false && (scr === 'result')) {
    if (scr !== 'result') {
      if (R.demo) {
        R.demoT += rdt; if (R.demoT > 2 && R.phase === 'run') { }
        acc += rdt; while (acc >= SUB) { stepRace(SUB); acc -= SUB; }
        placeHorses(rdt, acc / SUB); directorCam(rdt, R.demoT);
        if (gate) { gate.open = damp(gate.open, 1, 8, rdt); gate.doors.forEach(d => d.piv.rotation.y = (d.sgn ? 1 : -1) * gate.open * 1.5); }
        if (R.order[R.order.length - 1].p > R.D + 60 || R.demoT > 200) startDemo();
      }
    } else { placeHorses(0); }
  }
  // common environment
  updateParticles(rdt * (R ? R.timeScale : 1));
  updateRain(rdt, camera.position);
  if (env.water) env.water.update(now / 1000);
  if (env.breath) env.breath.update(rdt * (R ? R.timeScale : 1));
  if (env.crowd3D && R) {
    const lead = R.order && R.order[0];
    const rem = lead ? (R.D - lead.p) : 999;
    const exc = (scr === 'race' || scr === 'replay' || scr === 'title') ? clamp(0.15 + (rem < 420 ? (1 - rem / 420) * 0.85 : 0), 0.12, 1.0) : 0.15;
    env.crowd3D.update(now / 1000, exc);
  }
  if (env.flags) env.flags.forEach((f, i) => { f.rotation.x = Math.sin(now / 500 + i) * 0.15; });
  if (env.crowdTex && R && scr === 'race' && inFinalStraight(R.player)) { env.crowdTex.offset.y = Math.sin(now / 90) * 0.004; }
  // sun shadow follow
  const focus = R.player && !R.demo ? R.player.H.root.position : (R.order[0] ? R.order[0].H.root.position : V3(0, 0, 0));
  const sd = env.sunDir || V3(0.3, 0.6, 0.7);
  sun.position.set(focus.x + sd.x * 150, sd.y * 150, focus.z + sd.z * 150); sun.target.position.copy(focus);
  sky.position.copy(camera.position); skyHdri.position.copy(camera.position); stars.position.copy(camera.position); skyUniforms.sTime.value += rdt;
  // big screen
  const bigD = bigRT && perf.bigEvery ? bigScreenDist() : 0; // 0 = not in the picture: nothing to draw
  if (bigD && frameN % (perf.bigEvery * (bigD > 220 ? 2 : 1)) === 0 && (scr === 'race' || scr === 'replay' || scr === 'title' || scr === 'intro')) {
    tvCamUpdate(tvCam, R.player || R.order[0], rdt * 2, bigState);
    const vis = labelsEl.style.display; env.bigScr.visible = false; const hid = R.player && R.player.riderHidden; if (hid) setRiderHidden(R.player, false); renderer.setRenderTarget(bigRT); const sa = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; R.horses.forEach(h => HorseKit.setLOD(h.H, false, 0.14, true, true)); renderer.render(scene, tvCam);
    R.horses.forEach(h => HorseKit.setLOD(h.H, h.hi, h.hairFrac, h.far, h.farJ)); renderer.shadowMap.autoUpdate = sa; // small picture: simplified horses, and the shadows of the last frame
    renderer.setRenderTarget(null); env.bigScr.visible = true; if (hid) setRiderHidden(R.player, true);
  }
  renderMain(rdt); drawVignette();
}
const _camPrev = new THREE.Vector3(); let _camInit = false;
// dark corners, same curve as the old CSS layer
const vigScene = new THREE.Scene(), vigCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{ const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'varying vec2 vP; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, 0.55 * clamp((length(vP) * 0.70711 - 0.55) / 0.45, 0.0, 1.0)); }' })); q.frustumCulled = false; vigScene.add(q); }
function drawVignette() { const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(vigScene, vigCam); renderer.autoClear = ac; }
const _bf = new THREE.Frustum(), _bm = new THREE.Matrix4(), _bs = new THREE.Sphere();
{ const draw = renderer.shadowMap.render; renderer.shadowMap.render = function (lights, sc, cam) {
  const L = this.enabled && this.autoUpdate && sc === scene && R ? R.horses : []; for (const h of L) HorseKit.shadowModels(h.H, true);
  draw.call(this, lights, sc, cam); for (const h of L) HorseKit.shadowModels(h.H, false);
}; }
function bigScreenDist() {
  const o = env.bigScr; if (!o) return 0; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  _bs.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (camera.position.x < _bs.center.x) return 0; // it faces +x
  camera.updateMatrixWorld(); _bf.setFromProjectionMatrix(_bm.multiplyMatrices(camera.projectionMatrix, _bm.copy(camera.matrixWorld).invert()));
  return _bf.intersectsSphere(_bs) ? Math.max(1, camera.position.distanceTo(_bs.center)) : 0;
}
function renderMain(rdt) {
  if (!HAS_POST || perf.level >= 3) { if (HAS_POST && PostFX.enabled) PostFX.setEnabled(false); renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
  if (!PostFX.enabled) PostFX.setEnabled(true);
  if (_camInit && camera.position.distanceTo(_camPrev) > 8) PostFX.reset(); _camPrev.copy(camera.position); _camInit = true;
  const boxes = R ? R.horses.map(h => h.H.root).sort((a, b) => a.position.distanceToSquared(camera.position) - b.position.distanceToSquared(camera.position)).slice(0, 10) : [];
  const moving = state.screen === 'race' || state.screen === 'replay' || state.screen === 'title';
  const P = R && R.player;
  const sprint = (state.screen === 'race' && P && R.phase === 'run') ? (clamp((P.v - 16.0) / 2.2, 0, 1) * 0.0045 + (P.whipT > 0 ? 0.0055 : 0)) : 0;
  const isHeroDof = (state.screen === 'intro' && R && R.heroOn) && perf.level < 2;
  const focusDist = (isHeroDof && P) ? camera.position.distanceTo(P.H.root.position) : 10;
  PostFX.render(scene, camera, {
    blur: moving && !state.paused && perf.level < 2 ? 0.55 : 0,
    boxes,
    bloom: env.tod === 'night' ? 0.34 : env.tod === 'evening' ? 0.26 : 0.18,
    sunDir: env.sunDir,
    sunTint: sun.color,
    godRay: perf.level < 2 ? (env.godRay || 0) : 0,
    dof: isHeroDof ? 0.52 : 0,
    focus: focusDist,
    chroma: sprint,
    gradeMode: env.gradeMode || 0,
  });
}

// ================= graphics settings & asset badge =================
function updateAssetBadge() {
  const pill = $('asset-pill'), txt = $('asset-pill-txt'), info = $('gfx-asset-info');
  const V = window.AssetVault;
  if (V && V.ready) {
    if (pill) pill.classList.add('blender');
    const msg = `BLENDER 4.x CYCLES PBR: ${V.loadedCount} アセット適用中`;
    if (txt) txt.textContent = msg;
    if (info) info.textContent = `✓ ${V.sourceMode} — 高精細GLB & 2K Cycles PBRベイク稼働中`;
  } else {
    const msg = `NEON PBR リアルタイム描画中（Colab×Blender素材を追加で超絶強化）`;
    if (txt) txt.textContent = msg;
    if (info) info.textContent = `現在: Neon PBRモード（colab_blender/JOCKEY_EYE_Blender_Factory.ipynb の生成ZIPを assets/ に展開すると自動でBlender PBR版に切り替わります）`;
  }
}
if ($('b-gfx')) {
  const syncGfx = () => {
    if (!window.PostFX) return;
    const F = PostFX.features;
    const setB = (id, v) => { const el = $(id); if (el) { el.textContent = v ? 'ON' : 'OFF'; el.classList.toggle('ghost', !v); } };
    setB('g-godray', F.godRays); setB('g-dof', F.dof); setB('g-bloom', F.bloom); setB('g-blur', F.motionBlur);
  };
  $('b-gfx').onclick = () => { updateAssetBadge(); syncGfx(); showScreen('gfx', ['title']); };
  $('b-gfx-close').onclick = () => $('scr-gfx').classList.remove('on');
  $('g-godray').onclick = () => { PostFX.features.godRays = !PostFX.features.godRays; syncGfx(); };
  $('g-dof').onclick = () => { PostFX.features.dof = !PostFX.features.dof; syncGfx(); };
  $('g-bloom').onclick = () => { PostFX.features.bloom = !PostFX.features.bloom; syncGfx(); };
  $('g-blur').onclick = () => { PostFX.features.motionBlur = !PostFX.features.motionBlur; syncGfx(); };
}

// ================= boot =================
const HT = new URLSearchParams(location.search).get('horsetest');
(async () => {
  const lt = $('loading-txt'), ls = $('loading-sub');
  if (window.AssetVault) {
    await AssetVault.init((done, tot, key) => {
      if (lt) lt.textContent = `BLENDER PBR アセット読込中… (${done}/${tot})`;
      if (ls) ls.textContent = key;
    });
  }
  if (lt) lt.textContent = '馬体・G1スタジアムを生成中…';
  if (ls) ls.textContent = window.AssetVault && AssetVault.ready ? AssetVault.sourceMode : 'Neon Photorealistic Engine';
  await new Promise(r => setTimeout(r, 20));
  HorseKit.shared();
  if (window.NeonFX) NeonFX.upgradePaddockScene(paddock.scene, dirtTex);
  buildTrack();
  VOICE.init();
  setEnvironment('day', '良', '芝');
  updateAssetBadge();
  startDemo();
  showScreen('title');
  if (HT) { state.screen = 'create'; showScreen('none'); setPaddockHorse(genHorse()); }
  const ld = $('loading'); if (ld) ld.remove();
  requestAnimationFrame(frame);
})();
window.__game = { paddock, setIntroT: v => { introCamT = v; }, animHorse, placeHorses, startWhip, camera, env, dirtTex, turfTex, state, get R() { return R; }, keys, stepRace, setupRace, RACES, LEGENDS, genHorse, chooseRaces };
})();
