// Multichat — notre reconnaissance de la voix, sur l'appareil : le micro → notre détecteur de parole → Whisper
// (js/asr.worker.js) écrit la phrase dès qu'on marque une pause. Rien n'est envoyé sur internet (la reconnaissance du
// navigateur, elle, envoie la voix chez Google, Apple ou Microsoft) ; et elle marche aussi là où le navigateur n'en a
// pas (Firefox). Même fonctionnement que Listener (voice.js) : start, stop, pause, resume, flush, onPartial, onFinal…
// Plus lente que celle du navigateur : la phrase s'écrit après la pause (≈ 1,5 s « rapide », ≈ 3 s « précis », sur un
// ordinateur), pas pendant qu'on parle.
import { whisperLang, JUNK } from './stt.js';

export const ASR = {
  fast: { id: 'onnx-community/whisper-tiny', rev: 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7', mb: 41 },
  exact: { id: 'onnx-community/whisper-base', rev: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c', mb: 80 },
};
export const RATE = 16000;

/* ---------- Le son du micro, ramené à 16 000 échantillons par seconde (ce que Whisper attend) ---------- */
export class Down16k {
  constructor(rate) { this.r = rate / RATE; this.pos = 0; this.last = 0; }
  push(x) {
    if (this.r === 1) return Float32Array.from(x);
    const out = [];
    // position (en échantillons d'origine) du prochain échantillon à produire, depuis le début de ce bloc
    let p = this.pos;
    while (p < x.length - 1) {
      const i = Math.floor(p), f = p - i;
      const a = i < 0 ? this.last : x[i], b = x[i + 1];
      if (this.r > 1) { // on moyenne sur le pas pour éviter les sifflements
        const e = Math.min(x.length, Math.floor(p + this.r)); let s = 0, n = 0;
        for (let j = Math.max(0, i); j < e; j++) { s += x[j]; n++; }
        out.push(n ? s / n : a * (1 - f) + b * f);
      } else out.push(a * (1 - f) + b * f);
      p += this.r;
    }
    this.pos = p - x.length; this.last = x[x.length - 1] || 0;
    return Float32Array.from(out);
  }
}

/* ---------- Notre détecteur de parole ---------- */
// Découpe le son en tranches de 20 ms ; le bruit de fond est appris quand personne ne parle. Une phrase commence après
// 60 ms de voix (on garde les 300 ms d'avant, pour ne pas couper le premier mot) et finit après 500 ms de silence.
// Une phrase très longue part à la première petite pause après 7 s (on l'entend plus tôt), au plus tard à 12 s.
// Un bruit trop court (clic, toux) n'est pas une phrase.
export class Vad {
  constructor({ onStart = () => {}, onSegment = () => {}, endMs = 500, startMs = 60, preMs = 300, longMs = 7000, maxMs = 12000, minMs = 250 } = {}) {
    Object.assign(this, { onStart, onSegment });
    this.F = RATE / 50; // 20 ms
    Object.assign(this, { endF: endMs / 20, startF: startMs / 20, preF: preMs / 20, longF: longMs / 20, maxF: maxMs / 20, minF: minMs / 20 });
    this.reset();
  }
  reset() { this.buf = new Float32Array(0); this.noise = 0.006; this.speaking = false; this.frames = []; this.pre = []; this.run = 0; this.quiet = 0; this.voiced = 0; }
  push(x) {
    const all = new Float32Array(this.buf.length + x.length); all.set(this.buf); all.set(x, this.buf.length);
    let o = 0;
    for (; o + this.F <= all.length; o += this.F) this._frame(all.subarray(o, o + this.F));
    this.buf = all.slice(o);
  }
  _frame(f) {
    let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i];
    const rms = Math.sqrt(s / f.length), thr = Math.max(0.01, this.noise * 3), voice = rms > thr, fr = Float32Array.from(f);
    if (!this.speaking) {
      this.noise = this.noise * 0.95 + Math.min(rms, 0.05) * 0.05;
      this.pre.push(fr); if (this.pre.length > this.preF) this.pre.shift();
      this.run = voice ? this.run + 1 : 0;
      if (this.run >= this.startF) { this.speaking = true; this.frames = [...this.pre]; this.pre = []; this.quiet = 0; this.voiced = this.run; this.onStart(); }
      return;
    }
    this.frames.push(fr);
    if (voice) { this.quiet = 0; this.voiced++; } else this.quiet++;
    const n = this.frames.length;
    if (this.quiet >= this.endF || (n >= this.longF && this.quiet >= 10) || n >= this.maxF) this._end();
  }
  _end() {
    const keep = Math.max(0, this.frames.length - Math.max(0, this.quiet - 5)); // on garde 100 ms après la voix
    const frames = this.frames.slice(0, keep), voiced = this.voiced;
    this.speaking = false; this.frames = []; this.run = 0; this.quiet = 0; this.voiced = 0;
    if (voiced < this.minF) return; // un bruit, pas une phrase
    const out = new Float32Array(frames.length * this.F);
    frames.forEach((fr, i) => out.set(fr, i * this.F));
    this.onSegment(out);
  }
  flush() { if (this.speaking) this._end(); }
}

// Ce que Whisper invente sur du bruit, ou ce qui n'est pas une phrase
export const cleanText = t => {
  t = String(t || '').replace(/\[[^\]]*\]|\([^)]*\)|♪/g, ' ').replace(/\s+/g, ' ').trim();
  return t && /[\p{L}\p{N}]/u.test(t) && !JUNK.test(t) ? t : '';
};

/* ---------- Le modèle (téléchargé une fois) et le worker (endormi après 3 minutes sans travail) ---------- */
const KEY = 'mc.asr';
let inst = {};
try { const o = JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) inst = o; } catch { inst = {}; }
const keep = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(inst)); } catch { /* plein */ } };
export const asrReady = kind => !!ASR[kind] && inst[kind] === ASR[kind].rev;
let W = null, seq = 0, nap = 0;
const waits = new Map();
let makeWorker = () => new Worker(new URL('./asr.worker.js', import.meta.url), { type: 'module' });
export const _setWorker = f => { makeWorker = f; W = null; };
function worker() {
  if (W) return W;
  W = makeWorker();
  W.onmessage = ({ data }) => {
    const w = waits.get(data.id); if (!w) return;
    if (data.type === 'progress') return w.onProgress?.(data.pct);
    waits.delete(data.id);
    if (data.ok) w.res(data); else w.rej(new Error(data.err || 'asr'));
  };
  W.onerror = () => { for (const w of waits.values()) w.rej(new Error('asr')); waits.clear(); W = null; };
  return W;
}
const call = (msg, onProgress, transfer) => new Promise((res, rej) => { const id = ++seq; waits.set(id, { res, rej, onProgress }); worker().postMessage({ ...msg, id }, transfer || []); });
function later() { clearTimeout(nap); nap = setTimeout(() => { if (!waits.size && W && !listening) { W.terminate(); W = null; } }, 180000); nap.unref?.(); }
let listening = 0;

export async function installAsr(kind, onProgress) {
  await call({ op: 'load', kind, dl: true }, onProgress);
  inst[kind] = ASR[kind].rev; keep(); later();
}
export async function removeAsr(kind) {
  delete inst[kind]; keep();
  try {
    const c = await caches.open('transformers-cache');
    for (const r of await c.keys()) if (r.url.includes('/' + ASR[kind].id + '/')) await c.delete(r);
    if (kind === 'exact') globalThis.localStorage?.removeItem('mc.stt'); // le même modèle écrivait les vidéos : il faudra le reprendre
  } catch { /* rien à effacer */ }
  if (W && !listening) { W.terminate(); W = null; }
}
export async function transcribe(audio, lang, kind = 'fast') {
  const copy = Float32Array.from(audio);
  const r = await call({ op: 'tr', kind, audio: copy, lang: whisperLang(lang) }, null, [copy.buffer]);
  later();
  return cleanText(r.text);
}

/* ---------- L'écoute, comme Listener ---------- */
// iPhone : un son (AudioContext) créé hors d'un toucher reste « suspendu », et le micro n'est alors pas écouté. Il est
// créé tout de suite au démarrage de l'écoute (pendant le toucher), et s'il est quand même suspendu, il reprend au
// prochain toucher.
const AudioCtx = () => globalThis.AudioContext || globalThis.webkitAudioContext;
function wakeAudio(ac) {
  if (!ac || ac.state === 'running' || typeof document === 'undefined') return;
  ac.resume?.().catch(() => {});
  const EV = ['touchend', 'click', 'keydown'];
  const off = () => EV.forEach(e => document.removeEventListener(e, go, true));
  const go = () => { if (ac.state === 'closed') return off(); ac.resume?.().then(() => { if (ac.state === 'running') off(); }, () => {}); };
  EV.forEach(e => document.addEventListener(e, go, true));
}
export class OwnListener {
  // stream : un flux micro déjà ouvert (appel) ; sinon on ouvre le micro. capture: false = pour les essais (push16k).
  constructor({ lang, onPartial, onFinal, onState, onError, kind = 'fast', stream = null, capture = true } = {}) {
    const nop = () => {};
    Object.assign(this, { lang, kind, stream, capture, onPartial: onPartial || nop, onFinal: onFinal || nop, onState: onState || nop, onError: onError || nop });
    this.want = false; this.paused = false; this.chain = Promise.resolve(); this.last = { text: '', at: 0 };
    this.vad = new Vad({
      onStart: () => this.onPartial('…'), // « je parle » : les autres le voient tout de suite
      onSegment: seg => { this.onPartial(''); this._write(seg); },
    });
  }
  get state() { return !this.want ? 'off' : this.paused ? 'paused' : 'listening'; }
  async start() {
    if (this.want) return;
    if (!asrReady(this.kind)) return this.onError('asr-missing');
    this.want = true; this.paused = false; listening++;
    if (this.capture) try { this._ac = new (AudioCtx())(); this._ac.resume?.().catch(() => {}); } catch { this._ac = null; }
    call({ op: 'load', kind: this.kind }).catch(() => {}); // le modèle se charge pendant qu'on commence à parler
    this.onState(this.state);
    if (!this.capture) return;
    try { await this._open(); } catch (e) {
      this.want = false; listening = Math.max(0, listening - 1);
      this._ac?.close?.().catch(() => {}); this._ac = null;
      this.onError(e?.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture'); this.onState(this.state);
    }
  }
  async _open() {
    const own = !this.stream;
    const stream = this.stream || await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (!this.want) { if (own) stream.getTracks().forEach(t => t.stop()); this._ac?.close?.().catch(() => {}); this._ac = null; return; }
    const ac = this._ac || new (AudioCtx())(); this._ac = null;
    const src = ac.createMediaStreamSource(stream), proc = ac.createScriptProcessor(4096, 1, 1), down = new Down16k(ac.sampleRate);
    proc.onaudioprocess = e => { if (this.want && !this.paused) this.vad.push(down.push(e.inputBuffer.getChannelData(0))); };
    src.connect(proc); proc.connect(ac.destination);
    wakeAudio(ac);
    this.audio = { ac, src, proc, stream, own };
  }
  // pour les essais : du son déjà à 16 kHz
  push16k(x) { if (this.want && !this.paused) this.vad.push(x); }
  _write(seg) {
    const lang = this.lang, at = Date.now();
    this.chain = this.chain.then(() => transcribe(seg, lang, this.kind)).then(text => { if (text) this._final(text, at); }, e => this.onError(String(e?.message || 'asr')));
  }
  // chaque phrase vient d'un son différent : deux « oui » dits coup sur coup sont deux phrases (pas de tri des doublons)
  _final(text) { this.last = { text, at: Date.now() }; this.onFinal(text); }
  flush() { this.vad.flush(); }
  pause() { if (this.paused || !this.want) return; this.vad.flush(); this.paused = true; this.onState(this.state); }
  resume() { if (!this.paused) return; this.paused = false; this.vad.reset(); this.onState(this.state); }
  stop() {
    if (!this.want) return;
    this.vad.flush(); this.want = false; listening = Math.max(0, listening - 1);
    const a = this.audio; this.audio = null;
    this._ac?.close?.().catch(() => {}); this._ac = null; // micro pas encore ouvert
    if (a) { try { a.proc.disconnect(); a.src.disconnect(); } catch { /* déjà */ } a.ac.close?.().catch(() => {}); if (a.own) a.stream.getTracks().forEach(t => t.stop()); }
    later();
    this.onState(this.state);
  }
}
