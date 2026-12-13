// Multichat — caméra avec effets : rendus de couleur façon photo, effets réalistes sur le visage, flou d'arrière-plan,
// stickers. Chaque image de la caméra est redessinée dans un canevas : on peut donc la photographier, la filmer
// (MediaRecorder) ou l'envoyer telle quelle dans un appel vidéo (captureStream). Les mêmes rendus de couleur
// s'appliquent aux photos de la galerie avant publication (gradeImage), cuits dans l'image : tout le monde les voit.

/* ---------- Rendus de couleur (étalonnage, comme en photo et au cinéma) ---------- */
// exp : exposition (diaphragmes) · temp : chaud (+) / froid (−) · tint : magenta (+) / vert (−) · con : courbe en S
// fade : noirs relevés (voile de pellicule) · sat : saturation · vib : couleurs ternes renforcées, la peau épargnée
// sh / hi : teinte ajoutée aux ombres / aux hautes lumières · bw : noir et blanc · bloom / hal : halo des lumières
// (hal : rouge de la pellicule) · leak : voile de lumière chaude sur un bord · grain · vig : vignettage
// css : approximation pour un appareil sans WebGL.
export const COLORS = [
  { id: '', p: {}, css: '' },
  { id: 'gold', p: { exp: 0.08, temp: 0.45, con: 0.22, fade: 0.03, sat: 1.04, vib: 0.25, sh: [0.02, 0.006, -0.018], hi: [0.04, 0.02, -0.02], bloom: 0.22, hal: 0.4, grain: 0.02, vig: 0.22 }, css: 'sepia(.25) saturate(1.2) brightness(1.06) contrast(1.05)' },
  { id: 'film', p: { exp: 0.05, temp: 0.16, tint: -0.06, con: 0.14, fade: 0.06, sat: 0.9, vib: 0.18, sh: [-0.012, 0.01, 0.022], hi: [0.03, 0.016, -0.01], bloom: 0.1, hal: 0.6, grain: 0.045, vig: 0.18 }, css: 'sepia(.12) saturate(.9) contrast(.95) brightness(1.04)' },
  { id: 'cine', p: { exp: 0.0, temp: 0.05, con: 0.34, fade: 0.02, sat: 1.0, vib: 0.18, sh: [-0.03, 0.012, 0.05], hi: [0.05, 0.02, -0.035], grain: 0.02, vig: 0.34 }, css: 'contrast(1.2) saturate(1.1)' },
  { id: 'clair', p: { exp: 0.22, temp: -0.04, con: -0.05, fade: 0.07, sat: 0.95, vib: 0.2, hi: [0.0, 0.01, 0.02], bloom: 0.18, vig: 0.0 }, css: 'brightness(1.12) contrast(.92) saturate(.95)' },
  { id: 'velours', p: { exp: 0.03, temp: 0.06, con: 0.3, sat: 1.12, vib: 0.38, vig: 0.16 }, css: 'contrast(1.12) saturate(1.3)' },
  { id: 'brume', p: { exp: 0.08, temp: 0.08, con: 0.04, fade: 0.05, sat: 0.94, bloom: 0.42, hal: 0.5, vig: 0.1, grain: 0.015 }, css: 'brightness(1.08) contrast(.9) saturate(.95)' },
  { id: 'nuit', p: { exp: -0.12, temp: -0.5, con: 0.3, fade: 0.04, sat: 0.8, vib: 0.1, sh: [-0.025, 0.0, 0.06], hi: [-0.01, 0.0, 0.02], vig: 0.45, grain: 0.03 }, css: 'brightness(.9) contrast(1.15) saturate(.8) hue-rotate(-8deg)' },
  { id: 'bw', p: { exp: 0.03, con: 0.4, fade: 0.03, bw: 1, grain: 0.06, vig: 0.3 }, css: 'grayscale(1) contrast(1.3)' },
  { id: 'retro', p: { exp: 0.04, temp: 0.35, con: 0.1, fade: 0.1, sat: 0.8, sh: [0.04, 0.02, -0.02], hi: [0.05, 0.03, -0.04], leak: 0.35, grain: 0.05, vig: 0.35 }, css: 'sepia(.45) contrast(.9) brightness(1.05) saturate(.8)' },
];
export const cssOf = id => (COLORS.find(c => c.id === id) || COLORS[0]).css || 'none';

const VS = 'attribute vec2 p;varying vec2 uv;uniform float flip;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);if(flip>.5)uv.x=1.-uv.x;gl_Position=vec4(p,0.,1.);}';
const FS = `precision mediump float;varying vec2 uv;uniform sampler2D tex;uniform vec2 px;uniform float t,tl;
uniform float ex,temp,tint,con,fade,sat,vib,bw,bloom,hal,leak,grain,vig;uniform vec3 sh,hi;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 glow(vec2 p){vec3 s=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 d=vec2(cos(a),sin(a));
s+=texture2D(tex,p+d*px*9.).rgb+texture2D(tex,p+d*px*20.).rgb;}return s/16.;}
void main(){vec3 c=texture2D(tex,uv).rgb;
c*=exp2(ex);
c*=vec3(1.+.12*temp,1.-.05*tint,1.-.14*temp);
if(bloom>0.){vec3 g=glow(uv)*exp2(ex);vec3 b=max(g-.55,0.)*2.2;c+=b*bloom*mix(vec3(1.),vec3(1.,.55,.42),hal);}
c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),con);
c=fade+c*(1.-fade*1.3);
float l=luma(c),mx=max(max(c.r,c.g),c.b),mn=min(min(c.r,c.g),c.b),s=mx-mn;
float skin=smoothstep(.02,.12,c.r-c.g)*smoothstep(.0,.08,c.g-c.b)*(1.-smoothstep(.35,.6,s));
c=mix(vec3(l),c,sat+vib*(1.-s)*(1.-.75*skin));
c+=sh*(1.-smoothstep(0.,.55,l))+hi*smoothstep(.45,1.,l);
if(bw>0.){float g=dot(c,vec3(.34,.55,.11));c=mix(c,vec3(g),bw);}
if(leak>0.){vec2 lp=vec2(1.08,.12+.16*sin(tl*6.2832));c+=vec3(1.,.42,.18)*leak*(1.-smoothstep(.0,.8,distance(uv,lp)));}
float d=distance(uv,vec2(.5));c*=1.-vig*smoothstep(.35,.95,d*1.1);
float n=fract(sin(dot(uv*vec2(1013.,1717.)+t*61.7,vec2(12.9898,78.233)))*43758.5453);
c+=(n-.5)*grain*(1.-.6*abs(l-.5)*2.);
gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
const NUM = ['ex', 'temp', 'tint', 'con', 'fade', 'sat', 'vib', 'bw', 'bloom', 'hal', 'leak', 'grain', 'vig'];
// les réglages d'un rendu, avec les valeurs neutres pour ce qui n'est pas précisé
function uniforms(id) {
  const p = (COLORS.find(c => c.id === id) || COLORS[0]).p;
  return { ex: p.exp || 0, temp: p.temp || 0, tint: p.tint || 0, con: p.con || 0, fade: p.fade || 0, sat: p.sat ?? 1, vib: p.vib || 0, bw: p.bw || 0,
    bloom: p.bloom || 0, hal: p.hal || 0, leak: p.leak || 0, grain: p.grain || 0, vig: p.vig || 0, sh: p.sh || [0, 0, 0], hi: p.hi || [0, 0, 0] };
}
function makeGL(canvas, keep = false) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: keep });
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
  const U = n => gl.getUniformLocation(pr, n), u = {};
  for (const n of [...NUM, 'sh', 'hi', 'px', 't', 'tl', 'flip']) u[n] = U(n);
  return {
    // src : une vidéo, une image ou un canevas ; fx : uniforms(id)
    draw(src, W, H, fx, flip, t) {
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.viewport(0, 0, W, H);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
      for (const n of NUM) gl.uniform1f(u[n], fx[n]);
      gl.uniform3fv(u.sh, fx.sh); gl.uniform3fv(u.hi, fx.hi);
      gl.uniform1f(u.t, (t % 1000) / 1000); gl.uniform1f(u.tl, (t % 9000) / 9000);
      gl.uniform2f(u.px, 1 / W, 1 / H); gl.uniform1f(u.flip, flip ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

// Une photo de la galerie avec un rendu de couleur, cuit dans l'image (JPEG) : rend une adresse data:, ou null sans WebGL.
// max : plus grand côté (0 = taille d'origine).
let gradeGL = null, gradeCanvas = null;
export async function gradeImage(src, id, max = 0, q = 0.9) {
  if (!id) return src;
  const img = new Image(); img.src = src;
  await img.decode();
  let W = img.naturalWidth, H = img.naturalHeight;
  const k = max ? Math.min(1, max / Math.max(W, H)) : 1; W = Math.max(1, Math.round(W * k)); H = Math.max(1, Math.round(H * k));
  if (!gradeGL) { gradeCanvas = document.createElement('canvas'); try { gradeGL = makeGL(gradeCanvas, true); } catch { gradeGL = null; } }
  if (!gradeGL) return null;
  let source = img;
  if (k < 1) { const s = document.createElement('canvas'); s.width = W; s.height = H; s.getContext('2d').drawImage(img, 0, 0, W, H); source = s; }
  gradeGL.draw(source, W, H, uniforms(id), false, 2500);
  return gradeCanvas.toDataURL('image/jpeg', q);
}

/* ---------- Effets sur le visage : réalistes et discrets ---------- */
export const FACES = [
  { id: '', e: '∅' }, { id: 'skin', e: '✨' }, { id: 'glow', e: '🌷' }, { id: 'lips', e: '💄' },
  { id: 'freckles', e: '🤎' }, { id: 'shades', e: '🕶️' }, { id: 'studio', e: '💡' }, { id: 'blur', e: '🌫️' },
];
export const EMOJIS = ['❤️', '😂', '😍', '🔥', '✨', '🎉', '😎', '🌍', '🌈', '⭐', '💯', '👋', '🙏', '🍕', '☕', '🐶', '🌸', '🎵', '😮', '🥳'];

// Suivi du visage et découpage de la personne (MediaPipe) : chargés seulement à la première demande.
const VER = '1.3.0';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
let facesP = null, segP = null;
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
export function loadSeg() {
  segP ||= (async () => {
    const { ImageSegmenter, FilesetResolver } = await import(CDN + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(CDN + '/wasm');
    const make = delegate => ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: SEG_MODEL, delegate }, runningMode: 'VIDEO', outputCategoryMask: false, outputConfidenceMasks: true });
    try { return await make('GPU'); } catch { return await make('CPU'); }
  })();
  segP.catch(() => { segP = null; });
  return segP;
}

// Points du maillage du visage (MediaPipe, 478 points)
export const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
export const LIPS_OUT = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
export const LIPS_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const EYE_L = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const EYE_R = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const BROW_L = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const BROW_R = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
// Taches de rousseur : autour de quels points du nez et des pommettes, avec un petit décalage fixe (tirage reproductible)
const FRECKLES = (() => {
  const at = [4, 5, 45, 275, 51, 281, 197, 195, 3, 248, 50, 280, 101, 330, 118, 347, 117, 346, 205, 425, 36, 266, 142, 371, 126, 355, 100, 329, 119, 348];
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return at.flatMap(i => [0, 1].map(() => ({ i, dx: (r() - 0.5) * 0.05, dy: (r() - 0.5) * 0.04, rad: 0.0035 + r() * 0.004, a: 0.3 + r() * 0.3 })));
})();

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
// Repère du visage : largeur, angle (tête penchée), points utiles
function geometry(L, W, H, mirror) {
  const P = i => ({ x: (mirror ? 1 - L[i].x : L[i].x) * W, y: L[i].y * H });
  const a = mirror ? P(263) : P(33), b = mirror ? P(33) : P(263); // œil gauche / droit à l'écran
  const ai = mirror ? P(362) : P(133), bi = mirror ? P(133) : P(362);
  const sa = mirror ? P(454) : P(234), sb = mirror ? P(234) : P(454);
  const w = dist(sa, sb), ang = Math.atan2(b.y - a.y, b.x - a.x);
  return { P, w, ang, top: P(10), chin: P(152), nose: P(1), eyeA: mid(a, ai), eyeB: mid(b, bi), eyeW: dist(a, ai), sideA: sa, sideB: sb };
}
// un contour de points du visage, éventuellement agrandi (k > 1) ou réduit autour de son centre
function outline(c, g, idx, k = 1) {
  const pts = idx.map(g.P);
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  pts.forEach((p, i) => { const x = cx + (p.x - cx) * k, y = cy + (p.y - cy) * k; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
  c.closePath();
}
function at(ctx, p, g, fn) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(g.ang); ctx.scale(g.w, g.w); fn(ctx); ctx.restore(); }
function dot(c, x, y, r, col) { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }

// un verre de lunettes « wayfarer » (plus large en haut), côté s = −1 ou 1, dans le repère du visage
function lens(k, s) {
  const x = s * 0.225, t = -0.11, b = 0.13, wt = 0.185, wb = 0.15;
  k.beginPath(); k.moveTo(x - wt, t + 0.02); k.quadraticCurveTo(x - wt, t, x - wt + 0.03, t); k.lineTo(x + wt - 0.03, t); k.quadraticCurveTo(x + wt, t, x + wt, t + 0.02);
  k.bezierCurveTo(x + wt, b - 0.02, x + wb, b, x + wb - 0.08, b); k.lineTo(x - wb + 0.08, b); k.bezierCurveTo(x - wb, b, x - wt, b - 0.02, x - wt, t + 0.02); k.closePath();
}
const DRAW = {
  // Peau nette : une copie adoucie de l'image posée sur le visage seulement (yeux, sourcils et lèvres restent nets),
  // en trois passes de plus en plus petites : le bord se fond dans le reste du visage.
  skin(c, g, f) {
    const s = f.soft(); if (!s) return;
    for (const k of [1, 0.94, 0.88]) {
      c.save(); c.beginPath(); outline(c, g, OVAL, k);
      for (const e of [EYE_L, EYE_R]) outline(c, g, e, 1.6);
      for (const e of [BROW_L, BROW_R]) outline(c, g, e, 1.25);
      outline(c, g, LIPS_OUT, 1.12);
      c.clip('evenodd'); c.globalAlpha = 0.28; c.drawImage(s, 0, 0, f.W, f.H); c.restore();
    }
  },
  // Bonne mine : un peu de couleur aux joues et de lumière sur les pommettes et l'arête du nez
  glow(c, g) {
    c.save(); c.globalCompositeOperation = 'soft-light';
    for (const i of [50, 280]) dot(c, g.P(i).x, g.P(i).y, g.w * 0.17, 'rgba(255,96,96,.7)');
    c.globalCompositeOperation = 'screen';
    for (const i of [116, 345]) dot(c, g.P(i).x, g.P(i).y, g.w * 0.08, 'rgba(255,240,225,.22)');
    dot(c, g.P(197).x, g.P(197).y, g.w * 0.05, 'rgba(255,244,232,.24)');
    c.restore();
  },
  // Rouge naturel : la couleur suit la forme des lèvres (pas l'intérieur de la bouche), avec un petit reflet
  lips(c, g) {
    c.save(); c.beginPath(); outline(c, g, LIPS_OUT); outline(c, g, LIPS_IN);
    c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgba(178,34,66,.32)'; c.fill('evenodd');
    c.globalCompositeOperation = 'soft-light'; c.fillStyle = 'rgba(220,60,92,.55)'; c.fill('evenodd');
    c.globalCompositeOperation = 'screen';
    const lo = mid(g.P(17), g.P(14));
    at(c, lo, g, k => { const gr = k.createRadialGradient(0, 0, 0, 0, 0, 0.05); gr.addColorStop(0, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); k.fillStyle = gr; k.beginPath(); k.ellipse(0, 0, 0.05, 0.014, 0, 0, Math.PI * 2); k.fill(); });
    c.restore();
  },
  // Taches de rousseur : petites, irrégulières, sur le nez et les pommettes ; elles suivent le visage
  freckles(c, g) {
    c.save(); c.globalCompositeOperation = 'multiply';
    const co = Math.cos(g.ang), si = Math.sin(g.ang);
    for (const d of FRECKLES) {
      const p = g.P(d.i), x = p.x + (d.dx * co - d.dy * si) * g.w, y = p.y + (d.dx * si + d.dy * co) * g.w;
      dot(c, x, y, d.rad * g.w, `rgba(118,66,36,${d.a.toFixed(2)})`);
    }
    c.restore();
  },
  // Lunettes de soleil : verres teintés en dégradé (on devine les yeux), monture, reflet, branches, ombre portée
  shades(c, g) {
    const m = mid(g.eyeA, g.eyeB);
    at(c, m, g, k => {
      k.save(); k.shadowColor = 'rgba(0,0,0,.35)'; k.shadowBlur = 0.03 * g.w; k.shadowOffsetY = 0.012 * g.w;
      k.strokeStyle = '#121216'; k.lineWidth = 0.026;
      k.lineWidth = 0.032;
      for (const s of [-1, 1]) { lens(k, s); k.stroke(); }
      k.beginPath(); k.moveTo(-0.055, -0.05); k.quadraticCurveTo(0, -0.09, 0.055, -0.05); k.stroke();
      k.beginPath(); k.moveTo(-0.405, -0.075); k.lineTo(-0.52, -0.09); k.moveTo(0.405, -0.075); k.lineTo(0.52, -0.09); k.stroke();
      k.restore();
      for (const s of [-1, 1]) {
        k.save(); lens(k, s); k.clip();
        const gr = k.createLinearGradient(0, -0.1, 0, 0.12); gr.addColorStop(0, 'rgba(18,20,28,.9)'); gr.addColorStop(1, 'rgba(46,40,52,.72)');
        k.fillStyle = gr; k.fillRect(-1, -1, 2, 2);
        const r = k.createLinearGradient(s * 0.215 - 0.16, -0.1, s * 0.215 + 0.05, 0.12); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.45, 'rgba(255,255,255,.2)'); r.addColorStop(0.55, 'rgba(255,255,255,0)');
        k.fillStyle = r; k.fillRect(-1, -1, 2, 2);
        k.restore();
      }
    });
  },
  // Lumière studio : le reflet d'une lampe en anneau dans les yeux, et une lumière douce sur le visage
  studio(c, g) {
    c.save(); c.globalCompositeOperation = 'soft-light';
    const ctr = mid(g.top, g.nose), gr = c.createRadialGradient(ctr.x, ctr.y, 0, ctr.x, ctr.y, g.w * 0.8);
    gr.addColorStop(0, 'rgba(255,250,242,.55)'); gr.addColorStop(1, 'rgba(255,250,242,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(ctr.x, ctr.y, g.w * 0.8, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'screen';
    if (g.n >= 478) for (const i of [468, 473]) {
      const p = g.P(i), r = g.eyeW * 0.11;
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = Math.max(1, r * 0.3);
      c.beginPath(); c.arc(p.x - r * 0.25, p.y - r * 0.3, r * 0.5, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  },
};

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
    this.fx = uniforms('');
    this.faces = []; this.lastDetect = 0; this.detectEvery = 1; this.lastSeg = 0; this.segEvery = 1;
    this.on = true; this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
    // si l'onglet est caché, requestAnimationFrame s'arrête : on continue plus lentement (appel en cours)
    this.bg = setInterval(() => { if (document.hidden && this.on) this._frame(performance.now()); }, 100);
  }
  setStream(stream, mirror = this.mirror) {
    this.stream = stream; this.mirror = mirror;
    this.video.srcObject = stream; this.video.play().catch(() => {});
  }
  setColor(id) { this.color = id; this.fx = uniforms(id); }
  async setFace(id) {
    this.face = id;
    if (!id) return;
    const seg = id === 'blur';
    if (seg ? this.seg : this.tracker) return;
    if (seg ? this.segFailed : this.trackerFailed) return this.onFaceState('failed');
    this.onFaceState('loading');
    try {
      if (seg) this.seg = await loadSeg(); else this.tracker = await loadFaces();
      if (this.face === id) this.onFaceState('ready');
    } catch {
      if (seg) this.segFailed = true; else this.trackerFailed = true;
      if (this.face === id) this.onFaceState('failed');
    }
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
  // une copie très adoucie de l'image en cours (réduite puis agrandie : un flou naturel, sans filtre, partout)
  _soft(div = 6) {
    const W = this.canvas.width, H = this.canvas.height, w = Math.max(8, Math.round(W / div)), h = Math.max(8, Math.round(H / div));
    const s = this.softC ||= document.createElement('canvas');
    if (s.width !== w || s.height !== h) { s.width = w; s.height = h; }
    const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(this.canvas, 0, 0, w, h);
    return s;
  }
  // Flou d'arrière-plan : la personne découpée (MediaPipe), nette, sur l'image floutée
  _portrait(v, W, H, t) {
    if (t - this.lastSeg > 1000 / 30 * this.segEvery) {
      const t0 = performance.now();
      try { this.seg.segmentForVideo(v, t0, r => { const m = r.confidenceMasks?.[0]; if (m) this._mask(m); }); } catch { /* image suivante */ }
      const took = performance.now() - t0;
      this.segEvery = took > 45 ? 3 : took > 25 ? 2 : 1; this.lastSeg = t;
    }
    if (!this.maskC) return;
    const c = this.ctx;
    // la personne : l'image nette, gardée seulement là où le masque dit « personne »
    const p = this.personC ||= document.createElement('canvas');
    if (p.width !== W || p.height !== H) { p.width = W; p.height = H; }
    const px = p.getContext('2d');
    px.globalCompositeOperation = 'copy'; px.drawImage(this.canvas, 0, 0);
    px.globalCompositeOperation = 'destination-in'; px.save();
    if (this.mirror) { px.translate(W, 0); px.scale(-1, 1); }
    px.imageSmoothingQuality = 'high'; px.drawImage(this.maskC, 0, 0, W, H); px.restore();
    px.globalCompositeOperation = 'source-over';
    // le fond : réduit en deux fois puis agrandi (flou doux, comme un objectif ouvert)
    const a = this._soft(4), b = this.blurC ||= document.createElement('canvas');
    const bw = Math.max(8, Math.round(W / 14)), bh = Math.max(8, Math.round(H / 14));
    if (b.width !== bw || b.height !== bh) { b.width = bw; b.height = bh; }
    const bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(a, 0, 0, bw, bh);
    c.save(); c.imageSmoothingQuality = 'high'; c.drawImage(b, 0, 0, W, H); c.restore();
    c.drawImage(p, 0, 0);
  }
  _mask(m) {
    const w = m.width, h = m.height, d = m.getAsFloat32Array();
    const mc = this.maskC ||= document.createElement('canvas');
    if (mc.width !== w || mc.height !== h) { mc.width = w; mc.height = h; this.maskImg = null; }
    const img = this.maskImg ||= mc.getContext('2d').createImageData(w, h), px = img.data;
    for (let i = 0; i < d.length; i++) { const a = d[i]; px[i * 4 + 3] = a < 0.2 ? 0 : a > 0.8 ? 255 : (a - 0.2) * 425; }
    mc.getContext('2d').putImageData(img, 0, 0);
  }
  _loop(t) { if (!this.on) return; this._frame(t); this.raf = requestAnimationFrame(this._loop); }
  _frame(t) {
    const v = this.video;
    if (v.readyState < 2 || !v.videoWidth) return;
    let W = v.videoWidth, H = v.videoHeight;
    const k = Math.min(1, 1280 / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k);
    const c = this.ctx;
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    // 1. l'image, avec le rendu de couleur
    if (this.gl && (this.color || this.mirror)) {
      this.gl.draw(v, W, H, this.fx, this.mirror, t);
      c.drawImage(this.glc, 0, 0, W, H);
    } else {
      c.save();
      if (this.mirror) { c.translate(W, 0); c.scale(-1, 1); }
      if (this.color && 'filter' in c) c.filter = cssOf(this.color);
      c.drawImage(v, 0, 0, W, H); c.restore();
    }
    // 2. le fond flou, ou un effet sur le visage
    if (this.face === 'blur') { if (this.seg) this._portrait(v, W, H, t); }
    else if (this.face && DRAW[this.face] && this.tracker) {
      if (t - this.lastDetect > 1000 / 30 * this.detectEvery) {
        const t0 = performance.now();
        try { this.faces = this.tracker.detectForVideo(v, t0).faceLandmarks || []; } catch { this.faces = []; }
        const took = performance.now() - t0;
        this.detectEvery = took > 45 ? 3 : took > 25 ? 2 : 1; // appareil lent : on suit le visage moins souvent
        this.lastDetect = t;
      }
      let soft = null;
      const f = { W, H, t, soft: () => (soft ||= this._soft()) };
      for (const L of this.faces) { const g = geometry(L, W, H, this.mirror); g.n = L.length; DRAW[this.face](c, g, f); }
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
