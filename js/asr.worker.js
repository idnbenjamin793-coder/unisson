// Notre reconnaissance de la voix, à part de l'écran : Whisper écrit chaque phrase dite, sur l'appareil.
// Rien ne quitte l'appareil : seul le modèle se télécharge (une fois ; le navigateur le garde ensuite).
import { keepOffline, useCores, pin } from './hub.js';
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
// rapide : whisper-tiny (≈ 41 Mo) ; précis : whisper-base (≈ 80 Mo, le même que pour écrire les vidéos), versions figées
const MODELS = {
  fast: ['onnx-community/whisper-tiny', 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7'],
  exact: ['onnx-community/whisper-base', '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c'],
};
let lib = null;
const pipes = new Map();
const tf = () => lib || (lib = import(LIB).then(m => { m.env.allowLocalModels = false; keepOffline(m.env); useCores(m.env); return m; }).catch(e => { lib = null; throw e; }));
for (const [name, rev] of Object.values(MODELS)) pin(name, rev);
// dl : on télécharge (installAsr) ; sinon pas de suivi du téléchargement (voir mt.worker.js : démarrage bien plus rapide)
function load(kind, id, dl) {
  if (!pipes.has(kind)) {
    const [name, rev] = MODELS[kind] || MODELS.fast, files = new Map();
    const progress = e => {
      if (e.status !== 'progress' || !e.total) return;
      files.set(e.file, [e.loaded, e.total]);
      let a = 0, b = 0; for (const [l, t] of files.values()) { a += l; b += t; }
      self.postMessage({ id, type: 'progress', pct: Math.min(99, Math.floor(a / Math.max(b, kind === 'exact' ? 75e6 : 38e6) * 100)) });
    };
    // une demi-seconde de silence, tout de suite : la toute première phrase écrite prend des secondes de plus (le moteur de
    // calcul se prépare) ; ainsi, la première vraie phrase est écrite aussi vite que les suivantes
    const p = tf().then(({ pipeline }) => pipeline('automatic-speech-recognition', name, { revision: rev, dtype: 'q8', device: 'wasm', ...(dl ? { progress_callback: progress } : {}) }))
      .then(async run => { try { await run(new Float32Array(8000), { task: 'transcribe', language: 'en', max_new_tokens: 2 }); } catch { /* il servira quand même */ } return run; });
    p.catch(() => pipes.delete(kind));
    pipes.set(kind, p);
  }
  return pipes.get(kind);
}
let chain = Promise.resolve();
self.onmessage = ({ data }) => { chain = chain.then(() => work(data)); };
async function work(m) {
  try {
    const run = await load(m.kind, m.id, m.dl);
    if (m.op === 'tr') {
      const opt = { task: 'transcribe' };
      let out;
      try { out = await run(m.audio, m.lang ? { ...opt, language: m.lang } : opt); }
      catch (e) { if (!m.lang || !/lang/i.test(String(e?.message))) throw e; out = await run(m.audio, opt); } // langue inconnue de Whisper : il la devine
      self.postMessage({ id: m.id, type: 'done', ok: true, text: String(out?.text || '').trim() });
    } else self.postMessage({ id: m.id, type: 'done', ok: true });
  } catch (e) {
    self.postMessage({ id: m.id, type: 'done', ok: false, err: String(e?.message || e) });
  }
}
