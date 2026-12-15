// Le travail lourd, à part de l'écran : charger Whisper et écrire ce qui est dit dans une vidéo.
// Rien ne quitte l'appareil : seul l'outil se télécharge (une fois, le navigateur le garde ensuite).
import { keepOffline, pin } from './hub.js';
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MODEL = 'onnx-community/whisper-base'; // ≈ 80 Mo en version allégée (q8), bien plus juste que « tiny »
// version exacte du modèle (sinon : la dernière publiée, qui peut changer sans prévenir — elle a changé le 2/11/2026)
const REV = '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c';
const TOTAL = 75e6; // pour que la barre n'arrive pas à 100 % dès le premier petit fichier

let asr = null, cur = 0, shown = 0;
const files = new Map();
function progress(p) {
  if (p.status !== 'progress' || !p.total) return;
  files.set(p.file, [p.loaded, p.total]);
  let a = 0, b = 0;
  for (const [l, t] of files.values()) { a += l; b += t; }
  const pct = Math.min(99, Math.floor(a / Math.max(b, TOTAL) * 100));
  if (pct > shown) { shown = pct; self.postMessage({ id: cur, type: 'load', pct }); }
}
function load() {
  return asr || (asr = import(LIB).then(({ pipeline, env }) => {
    env.allowLocalModels = false; keepOffline(env); pin(MODEL, REV);
    return pipeline('automatic-speech-recognition', MODEL, { revision: REV, dtype: 'q8', device: 'wasm', progress_callback: progress });
  }).catch(e => { asr = null; throw e; }));
}
// une vidéo à la fois (le moteur ne travaille pas sur deux en même temps)
let chain = Promise.resolve();
self.onmessage = ({ data }) => { chain = chain.then(() => work(data)); };
async function work({ id, audio, lang }) {
  cur = id;
  try {
    const run = await load();
    self.postMessage({ id, type: 'work' });
    const opt = { task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 };
    let out;
    try { out = await run(audio, lang ? { ...opt, language: lang } : opt); }
    catch (e) { if (!lang || !/lang/i.test(String(e?.message))) throw e; out = await run(audio, opt); } // langue inconnue de Whisper : il la devine
    const chunks = (out.chunks || []).map(c => [c.timestamp?.[0] ?? 0, c.timestamp?.[1] ?? null, c.text]);
    self.postMessage({ id, type: 'done', text: out.text || '', chunks });
  } catch (e) {
    self.postMessage({ id, type: 'fail', msg: String(e?.message || e) });
  }
}
