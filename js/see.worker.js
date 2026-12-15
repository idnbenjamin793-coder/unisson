// Ce que montre une photo ou une vidéo, sur l'appareil de celui qui la publie : CLIP (OpenAI, licence MIT) par
// transformers.js. Il en sort une « empreinte » (512 nombres) : deux images qui montrent la même chose ont des
// empreintes proches. Rien ne quitte l'appareil ; seul l'outil se télécharge, une fois, puis le navigateur le garde.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MODEL = 'Xenova/clip-vit-base-patch32';
const REV = '6b7c523703ae26e39be4b03774966f8571c7f523'; // version exacte du modèle
let DT = 'q8', vis = null, txt = null, cur = 0, shown = 0;
const files = new Map();
function progress(p) {
  if (p.status !== 'progress' || !p.total) return;
  files.set(p.file, [p.loaded, p.total]);
  let a = 0, b = 0;
  for (const [l, t] of files.values()) { a += l; b += t; }
  const pct = Math.min(99, Math.floor(a / Math.max(b, 6e7) * 100));
  if (pct > shown) { shown = pct; self.postMessage({ id: cur, type: 'load', pct }); }
}
const opt = () => ({ revision: REV, dtype: DT, device: 'wasm', progress_callback: progress });
function lib() { return Promise.all([import(LIB), import('./hub.js')]).then(([m, h]) => { m.env.allowLocalModels = false; h.keepOffline(m.env); h.pin(MODEL, REV); return m; }); }
function loadVis() {
  return vis || (vis = lib().then(async m => ({ m, proc: await m.AutoProcessor.from_pretrained(MODEL, { revision: REV }), model: await m.CLIPVisionModelWithProjection.from_pretrained(MODEL, opt()) }))
    .catch(e => { vis = null; throw e; }));
}
// le texte ne sert qu'à préparer la liste des sujets (tools/see-build.cjs), jamais chez les utilisateurs
function loadTxt() {
  return txt || (txt = lib().then(async m => ({ tok: await m.AutoTokenizer.from_pretrained(MODEL, { revision: REV }), model: await m.CLIPTextModelWithProjection.from_pretrained(MODEL, opt()) }))
    .catch(e => { txt = null; throw e; }));
}
const unit = a => { let s = 0; for (const x of a) s += x * x; s = Math.sqrt(s) || 1; return a.map(x => x / s); };
let chain = Promise.resolve();
self.onmessage = ({ data }) => { chain = chain.then(() => work(data)); };
async function work({ id, frames, texts, dtype }) {
  cur = id;
  try {
    if (dtype && dtype !== DT) { DT = dtype; vis = null; txt = null; }
    if (texts) {
      const { tok, model } = await loadTxt();
      const { text_embeds } = await model(tok(texts, { padding: true, truncation: true }));
      return self.postMessage({ id, type: 'done', embs: text_embeds.tolist().map(unit) });
    }
    const { m, proc, model } = await loadVis();
    self.postMessage({ id, type: 'work' });
    const embs = [];
    for (const f of frames || []) {
      const { image_embeds } = await model(await proc(await m.RawImage.fromBlob(f)));
      embs.push(unit(image_embeds.tolist()[0]));
    }
    self.postMessage({ id, type: 'done', embs });
  } catch (e) {
    self.postMessage({ id, type: 'fail', msg: String(e?.message || e) });
  }
}
