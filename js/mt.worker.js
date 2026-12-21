// Notre moteur de traduction, à part de l'écran : il charge les modèles et traduit, une phrase après l'autre.
// Rien ne quitte l'appareil : seuls les modèles se téléchargent (une fois ; le navigateur les garde ensuite).
import { keepOffline, useCores, pin } from './hub.js';
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
let lib = null;
const pipes = new Map();
// Les modèles Xenova recalculent toute leur couche de sortie (≈ 120 Mo) à chaque mot produit. « disable_quant_qdq » laisse le
// moteur de calcul la préparer une fois au chargement : deux fois plus rapide (mesuré dans Edge : 525 → 269 ms par phrase), mais
// ≈ 170 Mo de mémoire en plus par modèle. Seulement pour les deux premiers modèles chargés (une conversation : un sens et
// l'autre), pour ménager la mémoire d'un téléphone. Les nôtres (l'hébreu) n'en ont pas besoin : leur couche de sortie est déjà
// prête, en 8 bits (aussi rapide, sans mémoire en plus).
const FOLD_MAX = 2;
let folded = 0;
const tf = () => lib || (lib = import(LIB).then(m => { m.env.allowLocalModels = false; keepOffline(m.env); useCores(m.env); return m; }).catch(e => { lib = null; throw e; }));
// un modèle = un sens de traduction (« fr-en ») ; rev : sa version exacte ; repo : où il se trouve (Xenova sur Hugging Face, ou
// les nôtres, servis par notre site : voir hub.js) ; mb : sa taille attendue ; progress : où en est le téléchargement
function load(name, rev, id, repo, mb) {
  if (!pipes.has(name)) {
    const files = new Map();
    const progress = e => {
      if (e.status !== 'progress' || !e.total) return;
      files.set(e.file, [e.loaded, e.total]);
      let a = 0, b = 0; for (const [l, t] of files.values()) { a += l; b += t; }
      self.postMessage({ id, type: 'progress', pct: Math.min(99, Math.floor(a / Math.max(b, (mb || 100) * 0.95e6) * 100)) });
    };
    const id2 = /^(Xenova|multichat)\/opus-mt-[A-Za-z-]+$/.test(repo || '') ? repo : 'Xenova/opus-mt-' + name;
    // le suivi du téléchargement (progress_callback) seulement quand on télécharge (mb, donné par install) : avec lui,
    // transformers.js vérifie d'abord chaque fichier du modèle, même déjà gardé sur l'appareil (sous Node : démarrage
    // 14,3 s avec, 0,8 s sans)
    const opts = { revision: rev, dtype: 'q8', device: 'wasm', ...(mb ? { progress_callback: progress } : {}) };
    pin(id2, rev);
    if (id2.startsWith('Xenova/') && folded < FOLD_MAX) { folded++; opts.session_options = { extra: { session: { disable_quant_qdq: '1' } } }; }
    // une phrase pour rien, tout de suite : la toute première traduction d'un modèle prend des secondes de plus (le moteur de
    // calcul se prépare) ; mesuré : 3 s sur un ordinateur, alors que les suivantes prennent 0,2 à 0,3 s
    const p = tf().then(({ pipeline }) => pipeline('translation', id2, opts))
      .then(async run => { try { await run('Hello.', { max_new_tokens: 4 }); } catch { /* il servira quand même */ } return run; });
    p.catch(() => pipes.delete(name));
    pipes.set(name, p);
  }
  return pipes.get(name);
}
// Un modèle à plusieurs langues d'arrivée (anglais → romanes) veut en tête la marque de la langue (« >>pt_BR<< »). Le découpage
// en mots de transformers.js ne la reconnaît pas comme un seul mot (le modèle la recopierait, en espagnol) : on la pose nous-mêmes.
async function tagged(run, tag, text, max) {
  const { Tensor } = await tf(), tk = run.tokenizer, id = tk.convert_tokens_to_ids(tag);
  if (!(id >= 0)) throw new Error('mt-tag');
  const ids = Array.from(tk(text, { padding: true, truncation: true }).input_ids.data, Number), n = ids.length + 1;
  const input_ids = new Tensor('int64', BigInt64Array.from([BigInt(id), ...ids.map(BigInt)]), [1, n]);
  const attention_mask = new Tensor('int64', new BigInt64Array(n).fill(1n), [1, n]);
  return tk.batch_decode(await run.model.generate({ input_ids, attention_mask, max_new_tokens: max }), { skip_special_tokens: true })[0];
}
// une demande à la fois : le moteur ne traduit pas deux phrases en même temps
let chain = Promise.resolve();
self.onmessage = ({ data }) => { chain = chain.then(() => work(data)); };
async function work(m) {
  try {
    const run = await load(m.name, m.rev, m.id, m.repo, m.mb);
    if (m.op === 'tr') {
      // m.max : la longueur que la traduction ne dépassera pas (voir maxTokens dans mt.js)
      const max = Math.min(256, m.max || 256);
      const text = m.tag ? await tagged(run, m.tag, m.text, max) : (await run(m.text, { max_new_tokens: max }))?.[0]?.translation_text;
      self.postMessage({ id: m.id, type: 'done', ok: true, text: String(text || '').trim() });
    } else self.postMessage({ id: m.id, type: 'done', ok: true });
  } catch (e) {
    self.postMessage({ id: m.id, type: 'done', ok: false, err: String(e?.message || e) });
  }
}
