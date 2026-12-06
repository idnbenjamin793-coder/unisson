// Multichat — photos, vidéos et messages vocaux : enregistrement et rangement sur l'appareil (IndexedDB).

/* ---------- Base de données de l'appareil ---------- */
// « posts » : mes publications ; « media » : photos, vidéos et sons des messages ({ id, blob, type }).
export const idb = (() => {
  let dbp = null;
  // Une ancienne version de l'appli encore ouverte (onglet, appli installée en arrière-plan) peut
  // bloquer la mise à niveau de la base : on n'attend pas indéfiniment, on réessaiera plus tard.
  const db = () => dbp ||= new Promise((res, rej) => {
    let gaveUp = false;
    const r = indexedDB.open('unisson', 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('posts')) d.createObjectStore('posts', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('media')) d.createObjectStore('media', { keyPath: 'id' });
    };
    r.onblocked = () => setTimeout(() => { if (r.readyState !== 'done') { gaveUp = true; dbp = null; rej(new Error('base bloquée par une autre fenêtre')); } }, 2500);
    r.onsuccess = () => {
      const d = r.result;
      if (gaveUp) { d.close(); return; }
      // une version plus récente de l'appli demande la base : on la lui laisse
      d.onversionchange = () => { d.close(); dbp = null; };
      res(d);
    };
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  const run = async (store, mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, mode), req = fn(tx.objectStore(store));
      tx.oncomplete = () => res(req?.result); tx.onerror = () => rej(tx.error);
    });
  };
  return {
    all: () => run('posts', 'readonly', s => s.getAll()),
    put: p => run('posts', 'readwrite', s => s.put(p)),
    del: id => run('posts', 'readwrite', s => s.delete(id)),
    clear: async () => { await run('posts', 'readwrite', s => s.clear()); await run('media', 'readwrite', s => s.clear()); },
    putMedia: m => run('media', 'readwrite', s => s.put(m)),
    getMedia: id => run('media', 'readonly', s => s.get(id)),
  };
})();

const urls = new Map();
// Adresse locale (blob:) d'un média rangé, créée une seule fois
export async function mediaURL(id) {
  if (urls.has(id)) return urls.get(id);
  const m = await idb.getMedia(id).catch(() => null);
  if (!m?.blob) return '';
  const u = URL.createObjectURL(m.blob); urls.set(id, u);
  return u;
}
export async function saveMedia(blob, extra = {}) {
  const id = 'md' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await idb.putMedia({ id, blob, type: blob.type, ...extra });
  urls.set(id, URL.createObjectURL(blob));
  return id;
}

/* ---------- Formats d'enregistrement ---------- */
const MIMES = {
  audio: ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'],
  video: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm'],
};
export function pickMime(kind) {
  if (typeof MediaRecorder === 'undefined') return null;
  return MIMES[kind].find(m => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || '';
}
export const canRecord = typeof MediaRecorder !== 'undefined';

// Enregistre un flux ; stop() rend { blob, ms }. maxMs : arrêt automatique.
export function recorder(stream, kind, { maxMs = 120000, onTick = () => {}, onAuto = () => {} } = {}) {
  const mime = pickMime(kind);
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, ...(kind === 'video' ? { videoBitsPerSecond: 2_500_000 } : { audioBitsPerSecond: 48000 }) } : undefined);
  const parts = [], t0 = Date.now();
  let done, stopped = false;
  const end = new Promise(r => { done = r; });
  rec.ondataavailable = e => { if (e.data?.size) parts.push(e.data); };
  rec.onstop = () => done({ blob: new Blob(parts, { type: rec.mimeType || mime || (kind + '/webm') }), ms: Date.now() - t0 });
  rec.start(250);
  const tick = setInterval(() => onTick(Date.now() - t0), 200);
  const auto = setTimeout(() => { if (!stopped) onAuto(); }, maxMs);
  const finish = () => { if (stopped) return end; stopped = true; clearInterval(tick); clearTimeout(auto); try { rec.stop(); } catch { done({ blob: new Blob(parts), ms: Date.now() - t0 }); } return end; };
  return { stop: finish, cancel: () => { finish(); }, get ms() { return Date.now() - t0; } };
}

/* ---------- Images et vidéos choisies dans la galerie ---------- */
export async function shrinkImage(file, max = 1280, q = 0.84) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    return { blob, w, h };
  } finally { URL.revokeObjectURL(url); }
}
// Taille, durée et première image d'une vidéo
export function videoInfo(blob) {
  return new Promise(res => {
    const v = document.createElement('video'), url = URL.createObjectURL(blob);
    let done = false;
    const fin = (o) => { if (done) return; done = true; URL.revokeObjectURL(url); res(o); };
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    v.onloadeddata = () => {
      const w = v.videoWidth || 720, h = v.videoHeight || 1280;
      let poster = '';
      try {
        const k = Math.min(1, 720 / Math.max(w, h)), c = document.createElement('canvas');
        c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        poster = c.toDataURL('image/jpeg', 0.75);
      } catch { /* pas d'aperçu */ }
      fin({ w, h, ms: isFinite(v.duration) ? Math.round(v.duration * 1000) : 0, poster });
    };
    v.onerror = () => fin({ w: 720, h: 1280, ms: 0, poster: '' });
    setTimeout(() => fin({ w: v.videoWidth || 720, h: v.videoHeight || 1280, ms: 0, poster: '' }), 5000);
  });
}
export const fmtDur = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- Caméra et micro ---------- */
export async function openCam({ facing = 'user', audio = true, hd = true } = {}) {
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: facing, width: { ideal: hd ? 1280 : 640 }, height: { ideal: hd ? 720 : 480 } },
    audio: audio ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false,
  });
}
export const stopStream = s => s?.getTracks().forEach(t => t.stop());
