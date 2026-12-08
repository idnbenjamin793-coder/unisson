// Ce que montre ma publication, analysé sur mon appareil (js/see.worker.js : CLIP, licence MIT) avant qu'elle parte :
// une photo, ou trois images d'une vidéo (au début, au milieu, vers la fin). Il en sort une empreinte de 512 nombres,
// envoyée avec la publication ; chacun en tire les sujets (js/topics.js) et le fil « pour toi » (js/taste.js).
// L'outil (≈ 63 Mo) se télécharge la première fois, puis le navigateur le garde ; jamais en « économie de données ».
import { mean, encodeEmb } from './taste.js';

export const canSee = typeof Worker === 'function' && typeof WebAssembly === 'object';
export const saveData = () => !!globalThis.navigator?.connection?.saveData;
let worker = null, n = 0;
const wait = new Map();
function ask(frames) {
  if (!worker) {
    worker = new Worker(new URL('./see.worker.js', import.meta.url));
    worker.onmessage = ({ data }) => { if (data.type === 'done' || data.type === 'fail') { wait.get(data.id)?.(data); wait.delete(data.id); } };
    worker.onerror = () => { for (const r of wait.values()) r({ type: 'fail', msg: 'worker' }); wait.clear(); worker = null; };
  }
  return new Promise(r => { const id = ++n; wait.set(id, r); worker.postMessage({ id, frames, dtype: 'q4' }); });
}
// une image réduite (le modèle regarde en 224 × 224 : inutile d'envoyer 12 mégapixels au moteur)
async function small(src) {
  const c = document.createElement('canvas'), k = Math.min(1, 448 / Math.max(src.width || src.videoWidth, src.height || src.videoHeight));
  c.width = Math.max(1, Math.round((src.width || src.videoWidth) * k)); c.height = Math.max(1, Math.round((src.height || src.videoHeight) * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(b => r(b), 'image/jpeg', 0.85));
}
function imgOf(url) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
async function videoFrames(blob, k = 3) {
  const v = document.createElement('video'), url = URL.createObjectURL(blob);
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  try {
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(rej, 15000); });
    const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 1, out = [];
    for (let i = 0; i < k; i++) {
      v.currentTime = Math.min(d - 0.05, d * (0.15 + 0.35 * i));
      await new Promise(res => { v.onseeked = res; setTimeout(res, 4000); });
      const b = await small(v); if (b) out.push(b);
    }
    return out;
  } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); }
}
// p = { img (data: ou url), video (Blob) } → empreinte en base64, ou '' si ça n'a pas marché
export async function seePost(p) {
  const frames = p.video ? await videoFrames(p.video) : [await small(await imgOf(p.img))].filter(Boolean);
  if (!frames.length) return '';
  const r = await ask(frames);
  if (r.type !== 'done' || !r.embs?.length) return '';
  return encodeEmb(mean(r.embs));
}
