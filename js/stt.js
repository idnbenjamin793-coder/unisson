// Ce que je dis dans ma vidéo, écrit tout seul, sur mon appareil : Whisper (libre) dans le navigateur, par
// transformers.js, dans js/stt.worker.js. Sur téléphone, la reconnaissance vocale du navigateur n'écoute que le micro,
// jamais une vidéo déjà filmée : sans ça, il faudrait tout redire. Rien n'est envoyé ; seul l'outil se télécharge,
// une fois (≈ 80 Mo), puis le navigateur le garde.
export const RATE = 16000;
const KEY = 'mc.stt';
const OAC = () => globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
const AC = () => globalThis.AudioContext || globalThis.webkitAudioContext;
export const canAuto = typeof Worker === 'function' && typeof WebAssembly === 'object' && !!(OAC() || AC());
// l'outil a déjà servi ici : il est gardé, on peut écrire tout seul sans demander
export const autoReady = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

// plusieurs pistes, n'importe quelle fréquence → une piste à 16 kHz (moyenne sur chaque pas : pas de sifflements)
export function toMono16k(chans, sr, maxSec = 180) {
  const n = Math.min(chans[0]?.length || 0, Math.floor(sr * maxSec)), k = chans.length;
  if (!n) return new Float32Array(0);
  const mono = k === 1 ? chans[0].subarray(0, n) : new Float32Array(n);
  if (k > 1) for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < k; c++) s += chans[c][i]; mono[i] = s / k; }
  if (sr === RATE) return Float32Array.from(mono);
  const r = sr / RATE, m = Math.floor(n / r), out = new Float32Array(m);
  if (r > 1) {
    for (let i = 0; i < m; i++) {
      const a = Math.floor(i * r), b = Math.min(n, Math.floor((i + 1) * r));
      let s = 0; for (let j = a; j < b; j++) s += mono[j];
      out[i] = s / Math.max(1, b - a);
    }
  } else {
    for (let i = 0; i < m; i++) { const x = i * r, a = Math.floor(x), f = x - a; out[i] = mono[a] * (1 - f) + (mono[a + 1] ?? mono[a]) * f; }
  }
  return out;
}
// assez fort pour qu'il y ait une voix (une vidéo muette n'a rien à écrire)
export function loud(x) {
  let peak = 0, s = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; s += v * v; }
  return x.length > RATE / 2 && peak > 0.02 && Math.sqrt(s / x.length) > 0.002;
}
// ce que Whisper invente sur du silence ou de la musique
export const JUNK = /amara\.org|sous-titr|merci d.avoir regard|thanks? for watching|subtitles? by|untertitel|продолжение следует|ご視聴ありがとう|字幕|請不吝點贊/i;
// les morceaux de Whisper → [moment, phrase] ; un morceau de plusieurs phrases est coupé, chacune à son moment
export function linesOf(chunks, max = 40) {
  const out = [];
  for (const [s, e, raw] of chunks || []) {
    const x = String(raw || '').replace(/\[[^\]]*\]|\([^)]*\)|[♪♫*]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!x || !/[\p{L}\p{N}]/u.test(x) || JUNK.test(x)) continue;
    const start = Math.max(0, +s || 0), end = Number.isFinite(e) && e > start ? e : start + x.length / 14;
    const parts = x.split(/(?<=[.!?。！？؟…])\s+/).filter(Boolean), total = parts.reduce((a, p) => a + p.length, 0);
    let before = 0;
    for (const p of parts) {
      const at = Math.round((start + (end - start) * before / total) * 10) / 10;
      before += p.length;
      if (out.length && out[out.length - 1][1] === p) continue; // Whisper qui se répète
      out.push([at, p.slice(0, 300)]);
      if (out.length >= max) return out;
    }
  }
  return out;
}
// la langue de l'appli → le code de Whisper
const WL = { iw: 'he', in: 'id', ji: 'yi', fil: 'tl', nb: 'no', mni: '' };
export function whisperLang(lang) {
  const b = String(lang || '').split(/[-_]/)[0].toLowerCase();
  return b in WL ? WL[b] : b;
}

// le son de la vidéo, à 16 kHz
export async function audioOf(blob) {
  const data = await blob.arrayBuffer();
  let buf = null;
  const O = OAC();
  if (O) try { buf = await new O(1, RATE, RATE).decodeAudioData(data.slice(0)); } catch { buf = null; }
  if (!buf) {
    const ac = new (AC())();
    try { buf = await ac.decodeAudioData(data); } finally { ac.close?.().catch?.(() => {}); }
  }
  const chans = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  return toMono16k(chans, buf.sampleRate);
}

let W = null, seq = 0;
const jobs = new Map();
function job(msg, onStep) {
  if (!W) {
    W = new Worker(new URL('./stt.worker.js', import.meta.url), { type: 'module' });
    W.onmessage = ({ data: d }) => {
      const j = jobs.get(d.id); if (!j) return;
      if (d.type === 'done') { jobs.delete(d.id); j.ok(d); }
      else if (d.type === 'fail') { jobs.delete(d.id); j.ko(new Error(d.msg)); }
      else j.step(d.type, d.pct);
    };
    W.onerror = e => {
      e.preventDefault?.();
      const err = new Error(e.message || 'stt');
      for (const j of jobs.values()) j.ko(err);
      jobs.clear(); W?.terminate(); W = null;
    };
  }
  const id = ++seq;
  return new Promise((ok, ko) => { jobs.set(id, { ok, ko, step: onStep }); W.postMessage({ id, ...msg }, [msg.audio.buffer]); });
}
// onStep('read' | 'load' (avec %) | 'work') ; rend les phrases [[moment, phrase]], [] si rien entendu
export async function transcribe(blob, lang, onStep = () => {}) {
  onStep('read', 0);
  const audio = await audioOf(blob);
  if (!loud(audio)) return [];
  const res = await job({ audio, lang: whisperLang(lang) }, onStep);
  try { localStorage.setItem(KEY, '1'); } catch { /* rien */ }
  return linesOf(res.chunks);
}
