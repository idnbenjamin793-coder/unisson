// Notre moteur de traduction, à part de l'écran : il charge les modèles et traduit, une phrase après l'autre.
// Rien ne quitte l'appareil : seuls les modèles se téléchargent (une fois ; le navigateur les garde ensuite).
import { keepOffline } from './hub.js';
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
let lib = null;
const pipes = new Map();
const tf = () => lib || (lib = import(LIB).then(m => { m.env.allowLocalModels = false; keepOffline(m.env); return m; }).catch(e => { lib = null; throw e; }));
// un modèle = un sens de traduction (« fr-en ») ; rev : sa version exacte ; progress : où en est le téléchargement
function load(name, rev, id) {
  if (!pipes.has(name)) {
    const files = new Map();
    const progress = e => {
      if (e.status !== 'progress' || !e.total) return;
      files.set(e.file, [e.loaded, e.total]);
      let a = 0, b = 0; for (const [l, t] of files.values()) { a += l; b += t; }
      self.postMessage({ id, type: 'progress', pct: Math.min(99, Math.floor(a / Math.max(b, 95e6) * 100)) }); // ≈ 100 Mo par modèle
    };
    // une phrase pour rien, tout de suite : la toute première traduction d'un modèle prend des secondes de plus (le moteur de
    // calcul se prépare) ; mesuré : 3 s sur un ordinateur, alors que les suivantes prennent 0,2 à 0,3 s
    const p = tf().then(({ pipeline }) => pipeline('translation', 'Xenova/opus-mt-' + name, { revision: rev, dtype: 'q8', device: 'wasm', progress_callback: progress }))
      .then(async run => { try { await run('Hello.', { max_new_tokens: 4 }); } catch { /* il servira quand même */ } return run; });
    p.catch(() => pipes.delete(name));
    pipes.set(name, p);
  }
  return pipes.get(name);
}
// une demande à la fois : le moteur ne traduit pas deux phrases en même temps
let chain = Promise.resolve();
self.onmessage = ({ data }) => { chain = chain.then(() => work(data)); };
async function work(m) {
  try {
    const run = await load(m.name, m.rev, m.id);
    if (m.op === 'tr') {
      const out = await run(m.text, { max_new_tokens: 256 });
      self.postMessage({ id: m.id, type: 'done', ok: true, text: String(out?.[0]?.translation_text || '').trim() });
    } else self.postMessage({ id: m.id, type: 'done', ok: true });
  } catch (e) {
    self.postMessage({ id: m.id, type: 'done', ok: false, err: String(e?.message || e) });
  }
}
