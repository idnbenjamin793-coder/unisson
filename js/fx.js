// Multichat — caméra avec effets : filtres de couleur, filtres sur le visage et stickers.
// Chaque image de la caméra est redessinée dans un canevas : on peut donc la photographier,
// la filmer (MediaRecorder) ou l'envoyer telle quelle dans un appel vidéo (captureStream).

/* ---------- Filtres de couleur (mêmes calculs que les filtres CSS) ---------- */
// Une couleur [r, g, b] devient M·[r, g, b] + o. On enchaîne les opérations comme en CSS.
const I3 = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul3 = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };
const lerp3 = (a, k) => I3().map((v, i) => v * (1 - k) + a[i] * k);
function opMatrix([op, v]) {
  if (op === 'saturate') return { m: [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v], o: [0, 0, 0] };
  if (op === 'hue') {
    const a = v * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return { m: [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
      0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
      0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072], o: [0, 0, 0] };
  }
  if (op === 'sepia') return { m: lerp3([0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131], v), o: [0, 0, 0] };
  if (op === 'gray') return { m: lerp3([0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722], v), o: [0, 0, 0] };
  if (op === 'bright') return { m: [v, 0, 0, 0, v, 0, 0, 0, v], o: [0, 0, 0] };
  if (op === 'contrast') { const k = 0.5 - 0.5 * v; return { m: [v, 0, 0, 0, v, 0, 0, 0, v], o: [k, k, k] }; }
  if (op === 'tint') return { m: [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]], o: [0, 0, 0] };
  return { m: I3(), o: [0, 0, 0] };
}
export function colorMatrix(ops) {
  let m = I3(), o = [0, 0, 0];
  for (const op of ops) {
    const b = opMatrix(op);
    o = [0, 1, 2].map(r => b.m[r * 3] * o[0] + b.m[r * 3 + 1] * o[1] + b.m[r * 3 + 2] * o[2] + b.o[r]);
    m = mul3(b.m, m);
  }
  return { m, o };
}
const CSSOP = { saturate: v => `saturate(${v})`, hue: v => `hue-rotate(${v}deg)`, sepia: v => `sepia(${v})`, gray: v => `grayscale(${v})`, bright: v => `brightness(${v})`, contrast: v => `contrast(${v})` };
export const cssFilter = ops => ops.map(([op, v]) => CSSOP[op]?.(v) || '').filter(Boolean).join(' ') || 'none';

// id → opérations, vignettage, grain, halo doux
export const COLORS = [
  { id: '', ops: [] },
  { id: 'vivid', ops: [['bright', 1.05], ['contrast', 1.1], ['saturate', 1.35]] },
  { id: 'warm', ops: [['sepia', 0.22], ['saturate', 1.3], ['hue', -10], ['bright', 1.04]] },
  { id: 'cool', ops: [['tint', [0.9, 1, 1.12]], ['saturate', 1.05], ['bright', 1.04]] },
  { id: 'bw', ops: [['gray', 1], ['contrast', 1.15]] },
  { id: 'retro', ops: [['sepia', 0.45], ['contrast', 0.92], ['bright', 1.06], ['saturate', 0.85]], vig: 0.55, grain: 0.07 },
  { id: 'pop', ops: [['saturate', 1.8], ['contrast', 1.15]] },
  { id: 'rose', ops: [['tint', [1.1, 0.94, 1.02]], ['bright', 1.05]], soft: 0.35 },
  { id: 'dream', ops: [['bright', 1.08], ['saturate', 1.1]], soft: 0.6, vig: 0.25 },
];

/* ---------- Filtres sur le visage ---------- */
export const FACES = [
  { id: '', e: '∅' }, { id: 'dog', e: '🐶' }, { id: 'cat', e: '🐱' }, { id: 'bunny', e: '🐰' },
  { id: 'shades', e: '😎' }, { id: 'flowers', e: '🌸' }, { id: 'crown', e: '👑' }, { id: 'hearts', e: '💕' },
];
export const EMOJIS = ['❤️', '😂', '😍', '🔥', '✨', '🎉', '😎', '🌍', '🌈', '⭐', '💯', '👋', '🙏', '🍕', '☕', '🐶', '🌸', '🎵', '😮', '🥳'];

// Bibliothèque de suivi du visage (MediaPipe, ~19 Mo) : chargée seulement à la première demande.
const VER = '1.3.0';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
let facesP = null;
export function loadFaces() {
  facesP ||= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import(CDN + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(CDN + '/wasm');
    const make = delegate => FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 3 });
    try { return await make('GPU'); } catch { return await make('CPU'); }
  })();
  facesP.catch(() => { facesP = null; });
  return facesP;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
// Repère du visage : largeur, angle (tête penchée), points utiles, bouche ouverte
function geometry(L, W, H, mirror) {
  const P = i => ({ x: (mirror ? 1 - L[i].x : L[i].x) * W, y: L[i].y * H });
  const a = mirror ? P(263) : P(33), b = mirror ? P(33) : P(263); // œil gauche / droit à l'écran
  const ai = mirror ? P(362) : P(133), bi = mirror ? P(133) : P(362);
  const sa = mirror ? P(454) : P(234), sb = mirror ? P(234) : P(454);
  const w = dist(sa, sb), ang = Math.atan2(b.y - a.y, b.x - a.x), top = P(10), chin = P(152);
  return { w, ang, top, chin, nose: P(1), eyeA: mid(a, ai), eyeB: mid(b, bi), eyeW: dist(a, ai), mouth: mid(P(13), P(14)), lip: P(14),
    open: dist(P(13), P(14)) / Math.max(1, dist(top, chin)), cheekA: mirror ? P(280) : P(50), cheekB: mirror ? P(50) : P(280) };
}
// Visage par défaut (au centre) si le suivi n'est pas disponible
function fallbackGeo(W, H) {
  const w = Math.min(W, H) * 0.42, cx = W / 2, cy = H * 0.5;
  const g = { w, ang: 0, top: { x: cx, y: cy - w * 0.62 }, chin: { x: cx, y: cy + w * 0.62 }, nose: { x: cx, y: cy + w * 0.05 },
    eyeA: { x: cx - w * 0.2, y: cy - w * 0.12 }, eyeB: { x: cx + w * 0.2, y: cy - w * 0.12 }, eyeW: w * 0.17, mouth: { x: cx, y: cy + w * 0.33 }, lip: { x: cx, y: cy + w * 0.36 },
    open: 0, cheekA: { x: cx - w * 0.3, y: cy + w * 0.15 }, cheekB: { x: cx + w * 0.3, y: cy + w * 0.15 } };
  return g;
}
// Dessine à partir d'un point, dans le repère tourné du visage (unité = largeur du visage)
function at(ctx, p, g, fn) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(g.ang); ctx.scale(g.w, g.w); fn(ctx); ctx.restore(); }
const ell = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };
function heart(c, x, y, s) {
  c.beginPath(); c.moveTo(x, y + s * 0.3);
  c.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3); c.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  c.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3); c.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3); c.fill();
}
const DRAW = {
  dog(c, g, t) {
    at(c, g.top, g, k => {
      for (const s of [-1, 1]) {
        k.fillStyle = '#8B5A2B'; ell(k, s * 0.5, 0.12, 0.17, 0.34, s * 0.35); k.fill();
        k.fillStyle = '#C98B5B'; ell(k, s * 0.5, 0.16, 0.1, 0.24, s * 0.35); k.fill();
      }
    });
    at(c, g.nose, g, k => {
      k.fillStyle = '#1B1B1B'; ell(k, 0, -0.02, 0.12, 0.085); k.fill();
      k.fillStyle = 'rgba(255,255,255,.55)'; ell(k, -0.035, -0.05, 0.035, 0.018, -0.3); k.fill();
    });
    if (g.open > 0.07) at(c, g.lip, g, k => {
      const l = 0.12 + Math.min(0.2, (g.open - 0.07) * 2.5);
      k.fillStyle = '#F06B8B'; k.beginPath(); k.moveTo(-0.09, 0); k.lineTo(-0.09, l); k.arc(0, l, 0.09, Math.PI, 0, true); k.lineTo(0.09, 0); k.closePath(); k.fill();
      k.strokeStyle = '#C94A6A'; k.lineWidth = 0.012; k.beginPath(); k.moveTo(0, 0.02); k.lineTo(0, l * 0.8); k.stroke();
    });
  },
  cat(c, g) {
    at(c, g.top, g, k => {
      for (const s of [-1, 1]) {
        k.fillStyle = '#3A3A3A'; k.beginPath(); k.moveTo(s * 0.16, -0.02); k.lineTo(s * 0.36, -0.42); k.lineTo(s * 0.5, 0.02); k.closePath(); k.fill();
        k.fillStyle = '#F4A6C1'; k.beginPath(); k.moveTo(s * 0.23, -0.03); k.lineTo(s * 0.36, -0.3); k.lineTo(s * 0.44, -0.01); k.closePath(); k.fill();
      }
    });
    at(c, g.nose, g, k => {
      k.fillStyle = '#F07AA0'; k.beginPath(); k.moveTo(-0.05, -0.03); k.lineTo(0.05, -0.03); k.lineTo(0, 0.03); k.closePath(); k.fill();
      k.strokeStyle = 'rgba(30,30,30,.85)'; k.lineWidth = 0.008; k.lineCap = 'round';
      for (const s of [-1, 1]) for (const d of [-0.05, 0, 0.05]) { k.beginPath(); k.moveTo(s * 0.1, 0.04 + d * 0.3); k.lineTo(s * 0.42, 0.01 + d * 1.4); k.stroke(); }
    });
  },
  bunny(c, g) {
    at(c, g.top, g, k => {
      for (const s of [-1, 1]) {
        k.fillStyle = '#FAFAFA'; ell(k, s * 0.2, -0.42, 0.11, 0.42, s * 0.12); k.fill();
        k.fillStyle = '#F7B6CB'; ell(k, s * 0.2, -0.4, 0.06, 0.32, s * 0.12); k.fill();
      }
    });
    at(c, g.nose, g, k => { k.fillStyle = '#F07AA0'; ell(k, 0, -0.01, 0.06, 0.04); k.fill(); });
  },
  shades(c, g) {
    const m = mid(g.eyeA, g.eyeB);
    at(c, m, g, k => {
      const grad = k.createLinearGradient(0, -0.12, 0, 0.12);
      grad.addColorStop(0, '#1E1E28'); grad.addColorStop(1, '#3B3B55');
      for (const s of [-1, 1]) {
        k.fillStyle = grad; k.beginPath(); k.roundRect(s * 0.215 - 0.17, -0.1, 0.34, 0.22, 0.08); k.fill();
        k.fillStyle = 'rgba(255,255,255,.28)'; k.beginPath(); k.moveTo(s * 0.215 - 0.12, -0.07); k.lineTo(s * 0.215 - 0.05, -0.07); k.lineTo(s * 0.215 - 0.11, 0.08); k.lineTo(s * 0.215 - 0.15, 0.08); k.closePath(); k.fill();
      }
      k.strokeStyle = '#1E1E28'; k.lineWidth = 0.03; k.beginPath(); k.moveTo(-0.05, -0.05); k.quadraticCurveTo(0, -0.09, 0.05, -0.05); k.stroke();
      k.beginPath(); k.moveTo(-0.38, -0.06); k.lineTo(-0.5, -0.08); k.moveTo(0.38, -0.06); k.lineTo(0.5, -0.08); k.stroke();
    });
  },
  flowers(c, g) {
    const COL = ['#FF8FB1', '#FFD166', '#C3A6FF', '#FF6B6B', '#8FD3FF'];
    at(c, g.top, g, k => {
      for (let i = -4; i <= 4; i++) {
        const x = i * 0.12, y = -0.04 + i * i * 0.012;
        k.fillStyle = '#5BAE5B'; ell(k, x + 0.05, y + 0.04, 0.05, 0.022, 0.6); k.fill();
        k.fillStyle = COL[(i + 4) % COL.length];
        for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2; ell(k, x + Math.cos(a) * 0.035, y + Math.sin(a) * 0.035, 0.032, 0.032); k.fill(); }
        k.fillStyle = '#FFF3B0'; ell(k, x, y, 0.022, 0.022); k.fill();
      }
    });
  },
  crown(c, g) {
    at(c, g.top, g, k => {
      const grad = k.createLinearGradient(0, -0.45, 0, -0.05);
      grad.addColorStop(0, '#FFE27A'); grad.addColorStop(1, '#E0A100');
      k.fillStyle = grad; k.beginPath(); k.moveTo(-0.34, -0.06);
      const pts = [[-0.34, -0.36], [-0.17, -0.2], [0, -0.44], [0.17, -0.2], [0.34, -0.36], [0.34, -0.06]];
      for (const [x, y] of pts) k.lineTo(x, y);
      k.closePath(); k.fill();
      k.strokeStyle = '#B57F00'; k.lineWidth = 0.012; k.stroke();
      for (const [x, y, col] of [[-0.2, -0.12, '#E5372A'], [0, -0.13, '#2B3DF5'], [0.2, -0.12, '#00A88F']]) { k.fillStyle = col; ell(k, x, y, 0.035, 0.035); k.fill(); }
    });
  },
  hearts(c, g, t) {
    for (const p of [g.cheekA, g.cheekB]) {
      const r = g.w * 0.13, grad = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      grad.addColorStop(0, 'rgba(255,105,140,.45)'); grad.addColorStop(1, 'rgba(255,105,140,0)');
      c.fillStyle = grad; c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
    }
    const ctr = { x: (g.top.x + g.chin.x) / 2, y: (g.top.y * 1.4 + g.chin.y * 0.6) / 2 };
    at(c, ctr, g, k => {
      k.fillStyle = '#FF4D7E';
      for (let i = 0; i < 6; i++) {
        const a = t / 1400 + i / 6 * Math.PI * 2, x = Math.cos(a) * 0.62, y = Math.sin(a) * 0.22 - 0.42;
        const s = 0.09 + 0.03 * Math.sin(t / 300 + i);
        if (Math.sin(a) < 0 || i % 2) heart(k, x, y - s / 2, s);
      }
    });
  },
};

/* ---------- Rendu WebGL (filtres de couleur rapides) ---------- */
const VS = 'attribute vec2 p;varying vec2 uv;uniform float flip;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);if(flip>.5)uv.x=1.-uv.x;gl_Position=vec4(p,0.,1.);}';
const FS = `precision mediump float;varying vec2 uv;uniform sampler2D tex;uniform mat3 M;uniform vec3 O;uniform float vig,grain,soft,t;uniform vec2 px;
void main(){vec3 c=texture2D(tex,uv).rgb;
if(soft>0.){vec3 b=(texture2D(tex,uv+vec2(px.x*4.,0.)).rgb+texture2D(tex,uv-vec2(px.x*4.,0.)).rgb+texture2D(tex,uv+vec2(0.,px.y*4.)).rgb+texture2D(tex,uv-vec2(0.,px.y*4.)).rgb)*.25;c=mix(c,max(c,b),soft);}
c=M*c+O;float d=distance(uv,vec2(.5));c*=1.-vig*smoothstep(.3,.85,d);
float n=fract(sin(dot(uv*(t+1.),vec2(12.9898,78.233)))*43758.5453);c+=(n-.5)*grain;gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
function makeGL(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return null;
  const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const U = n => gl.getUniformLocation(pr, n);
  const u = { M: U('M'), O: U('O'), vig: U('vig'), grain: U('grain'), soft: U('soft'), t: U('t'), px: U('px'), flip: U('flip') };
  return {
    draw(video, W, H, fx, flip, t) {
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.viewport(0, 0, W, H);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      const { m, o } = fx.mat;
      gl.uniformMatrix3fv(u.M, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]); // par colonnes
      gl.uniform3fv(u.O, o); gl.uniform1f(u.vig, fx.vig || 0); gl.uniform1f(u.grain, fx.grain || 0); gl.uniform1f(u.soft, fx.soft || 0);
      gl.uniform1f(u.t, (t % 1000) / 1000); gl.uniform2f(u.px, 1 / W, 1 / H); gl.uniform1f(u.flip, flip ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

/* ---------- La caméra à effets ---------- */
export class FxCam {
  // mirror : effet miroir (comme un selfie) dans l'image produite
  constructor(stream, { mirror = true, onFaceState = () => {} } = {}) {
    this.color = ''; this.face = ''; this.stickers = []; this.mirror = mirror; this.onFaceState = onFaceState;
    this.canvas = document.createElement('canvas'); this.canvas.width = 720; this.canvas.height = 1280;
    this.ctx = this.canvas.getContext('2d');
    this.glc = document.createElement('canvas');
    try { this.gl = makeGL(this.glc); } catch { this.gl = null; }
    this.video = document.createElement('video');
    Object.assign(this.video, { muted: true, playsInline: true, autoplay: true });
    this.video.setAttribute('playsinline', '');
    this.setStream(stream, mirror);
    this.fx = this._fx('');
    this.faces = []; this.lastDetect = 0; this.detectEvery = 1;
    this.on = true; this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
    // si l'onglet est caché, requestAnimationFrame s'arrête : on continue plus lentement (appel en cours)
    this.bg = setInterval(() => { if (document.hidden && this.on) this._frame(performance.now()); }, 100);
  }
  setStream(stream, mirror = this.mirror) {
    this.stream = stream; this.mirror = mirror;
    this.video.srcObject = stream; this.video.play().catch(() => {});
  }
  _fx(id) {
    const f = COLORS.find(c => c.id === id) || COLORS[0];
    return { ...f, mat: colorMatrix(f.ops), css: cssFilter(f.ops) };
  }
  setColor(id) { this.color = id; this.fx = this._fx(id); }
  async setFace(id) {
    this.face = id;
    if (!id || this.tracker || this.trackerFailed) return;
    this.onFaceState('loading');
    try { this.tracker = await loadFaces(); this.onFaceState('ready'); } catch { this.trackerFailed = true; this.onFaceState('failed'); }
  }
  get busy() { return !!(this.color || this.face || this.stickers.length); }
  addSticker(e) { const s = { e, x: 0.5, y: 0.42, s: 0.16, r: (Math.random() - 0.5) * 0.4 }; this.stickers.push(s); return s; }
  // position dans l'image (0..1) d'un point de l'écran, pour une image affichée en « cover »
  toImage(clientX, clientY, el = this.canvas) {
    const r = el.getBoundingClientRect(), W = this.canvas.width, H = this.canvas.height;
    const k = Math.max(r.width / W, r.height / H), ox = (r.width - W * k) / 2, oy = (r.height - H * k) / 2;
    return { x: (clientX - r.left - ox) / (W * k), y: (clientY - r.top - oy) / (H * k) };
  }
  stickerAt(x, y) {
    const H = this.canvas.height, W = this.canvas.width, m = Math.min(W, H);
    for (let i = this.stickers.length - 1; i >= 0; i--) { const s = this.stickers[i]; if (Math.hypot((s.x - x) * W, (s.y - y) * H) < s.s * m * 0.6) return s; }
    return null;
  }
  _loop(t) { if (!this.on) return; this._frame(t); this.raf = requestAnimationFrame(this._loop); }
  _frame(t) {
    const v = this.video;
    if (v.readyState < 2 || !v.videoWidth) return;
    let W = v.videoWidth, H = v.videoHeight;
    const k = Math.min(1, 1280 / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k);
    const c = this.ctx;
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    // 1. l'image, avec le filtre de couleur
    if (this.gl && (this.color || this.mirror)) {
      this.gl.draw(v, W, H, this.fx, this.mirror, t);
      c.drawImage(this.glc, 0, 0, W, H);
    } else {
      c.save();
      if (this.mirror) { c.translate(W, 0); c.scale(-1, 1); }
      if (this.color && 'filter' in c) c.filter = this.fx.css;
      c.drawImage(v, 0, 0, W, H); c.restore();
    }
    // 2. le visage
    if (this.face && DRAW[this.face]) {
      if (this.tracker) {
        if (t - this.lastDetect > 1000 / 30 * this.detectEvery) {
          const t0 = performance.now();
          try { this.faces = this.tracker.detectForVideo(v, t0).faceLandmarks || []; } catch { this.faces = []; }
          const took = performance.now() - t0;
          this.detectEvery = took > 45 ? 3 : took > 25 ? 2 : 1; // appareil lent : on suit le visage moins souvent
          this.lastDetect = t;
        }
        for (const L of this.faces) DRAW[this.face](c, geometry(L, W, H, this.mirror), t);
      } else if (this.trackerFailed) DRAW[this.face](c, fallbackGeo(W, H), t);
    }
    // 3. les stickers
    const m = Math.min(W, H);
    for (const s of this.stickers) {
      c.save(); c.translate(s.x * W, s.y * H); c.rotate(s.r);
      c.font = `${Math.round(s.s * m)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = s.s * m * 0.08;
      c.fillText(s.e, 0, 0); c.restore();
    }
  }
  // flux vidéo à envoyer (appel) ou à filmer
  captureStream(fps = 30) { return (this.out ||= this.canvas.captureStream(fps)); }
  photo(q = 0.9) { return new Promise(r => this.canvas.toBlob(r, 'image/jpeg', q)); }
  stop() {
    this.on = false; cancelAnimationFrame(this.raf); clearInterval(this.bg);
    this.out?.getTracks().forEach(t => t.stop());
    this.video.srcObject = null;
  }
}
