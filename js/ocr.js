// Lire le texte d'une photo, sur l'appareil : Tesseract (libre), chargé la première fois depuis jsDelivr
// (programme ≈ 3 Mo + ≈ 2 à 4 Mo par langue, gardés ensuite par le navigateur). Rien n'est envoyé.
const V = '6.0.1', CDN = `https://cdn.jsdelivr.net/npm/tesseract.js@${V}`;
let W = null, cur = '', busy = Promise.resolve();
// le « worker » doit venir de l'appli (règles de sécurité de la page) : ocr.worker.js charge celui de Tesseract
const workerPath = new URL('./ocr.worker.js', import.meta.url).href;

// image : Blob ; lang : code Tesseract (eng, fra, jpn…) ; onStep(0..1)
// rend [{ text, conf, box: { x0, y0, x1, y1 } }] (une entrée par ligne de texte)
export function read(image, lang, onStep) {
  const job = busy.then(async () => {
    const T = (await import(`${CDN}/dist/tesseract.esm.min.js`)).default;
    if (!W || cur !== lang) {
      await W?.terminate().catch(() => {});
      W = null;
      W = await T.createWorker(lang, 1, {
        workerPath, workerBlobURL: false,
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.1.2', // version exacte (« @6 » suivait la dernière)
        logger: m => onStep?.(m.status === 'recognizing text' ? .5 + m.progress / 2 : Math.min(.5, (m.progress || 0) / 2)),
      });
      cur = lang;
    }
    const { data } = await W.recognize(image, {}, { blocks: true, text: true });
    onStep?.(1);
    const lines = data.lines || (data.blocks || []).flatMap(b => (b.paragraphs || []).flatMap(p => p.lines || []));
    return lines.map(l => ({ text: (l.text || '').replace(/\s+/g, ' ').trim(), conf: l.confidence ?? 0, box: l.bbox })).filter(l => l.text && l.box);
  });
  busy = job.catch(() => {});
  return job;
}
