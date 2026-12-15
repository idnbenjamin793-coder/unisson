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
    delMedia: id => run('media', 'readwrite', s => s.delete(id)),
  };
})();

// Brouillons (voir js/drafts.js) : « meta » = la fiche légère (aperçu, légende…), « heavy » = la photo en pleine taille ou la
// vidéo. Base à part, comme celle des clés : pas de mise à niveau de « unisson », qu'un vieil onglet peut bloquer.
export const draftDb = (() => {
  let dbp = null;
  const db = () => dbp ||= new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('pas de base'));
    const r = indexedDB.open('unisson-drafts', 1);
    r.onupgradeneeded = () => { for (const s of ['meta', 'heavy']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onblocked = () => setTimeout(() => { if (r.readyState !== 'done') { dbp = null; rej(new Error('base bloquée')); } }, 2500);
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); dbp = null; }; res(d); };
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  // une seule transaction sur les deux fiches : un brouillon est écrit en entier ou pas du tout (place qui manque : rien de coupé)
  const run = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction(['meta', 'heavy'], mode);
      let out;
      try { out = fn(tx.objectStore('meta'), tx.objectStore('heavy')); } catch (e) { try { tx.abort(); } catch { /* déjà finie */ } return rej(e); }
      tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('abandonné'));
    });
  };
  return {
    metas: async () => (await run('readonly', m => m.getAll())).result || [],
    get: async id => { const r = await run('readonly', (m, h) => ({ a: m.get(id), b: h.get(id) })); return { meta: r.a.result, heavy: r.b.result }; },
    put: (meta, heavy) => run('readwrite', (m, h) => { m.put(meta); if (heavy) h.put(heavy); }),
    del: id => run('readwrite', (m, h) => { m.delete(id); h.delete(id); }),
    clear: () => run('readwrite', (m, h) => { m.clear(); h.clear(); }),
  };
})();

// Clés secrètes de l'appareil (clé des messages privés), rangées comme CryptoKey non exportables (voir dhKeys
// dans board.js). Base à part : ne demande pas de mise à niveau de « unisson », qu'un vieil onglet peut bloquer.
export const keyDb = (() => {
  let dbp = null;
  const db = () => dbp ||= new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('pas de base'));
    const r = indexedDB.open('unisson-keys', 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('k')) r.result.createObjectStore('k'); };
    r.onblocked = () => setTimeout(() => { if (r.readyState !== 'done') { dbp = null; rej(new Error('base bloquée')); } }, 2500);
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); dbp = null; }; res(d); };
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  const run = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction('k', mode), req = fn(tx.objectStore('k'));
      tx.oncomplete = () => res(req?.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    });
  };
  return {
    get: id => run('readonly', s => s.get(id)),
    add: (id, v) => run('readwrite', s => s.add(v, id)), // refusé si elle existe déjà
    put: (id, v) => run('readwrite', s => s.put(v, id)),
    clear: () => run('readwrite', s => s.clear()),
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
// mp4 (H.264 + AAC) d'abord : c'est le seul que tous les téléphones savent lire, iPhone compris.
// Les navigateurs qui ne l'enregistrent pas (Firefox...) prennent le webm.
const MIMES = {
  audio: ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'],
  video: ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'],
};
// 1,6 Mbit/s : une vidéo de 30 secondes (le plus long à la caméra) pèse environ 6,5 Mo et peut être partagée
const CAM_BPS = 1_600_000;
export function pickMime(kind) {
  if (typeof MediaRecorder === 'undefined') return null;
  return MIMES[kind].find(m => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || '';
}
export const canRecord = typeof MediaRecorder !== 'undefined';

// Enregistre un flux ; stop() rend { blob, ms }. maxMs : arrêt automatique.
export function recorder(stream, kind, { maxMs = 120000, onTick = () => {}, onAuto = () => {} } = {}) {
  const mime = pickMime(kind);
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, ...(kind === 'video' ? { videoBitsPerSecond: CAM_BPS, audioBitsPerSecond: 96000 } : { audioBitsPerSecond: 48000 }) } : undefined);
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
/* ---------- Vidéo trop lourde pour être partagée : on l'allège, sur l'appareil ---------- */
// La vidéo est rejouée dans une image plus petite, avec un débit calculé pour tenir dans maxBytes.
// Son son part droit dans l'enregistrement : on n'entend rien. Cela prend le temps de la vidéo.
// À lancer pendant un toucher : les iPhone ne laissent lire une vidéo avec son son qu'à ce moment-là.
// Rend { done, cancel } ; done → { blob, cut } (cut : la vidéo était trop longue, la fin n'est pas gardée).
// Erreurs : 'blocked' (il faut un toucher pour commencer), 'read' (format illisible), 'big', 'cancel'.
export const SHRINK_MAX_S = 120;
const AC = () => globalThis.AudioContext || globalThis.webkitAudioContext;
export const canShrink = () => canRecord && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && !!AC();
const even = x => Math.max(2, Math.round(x / 2) * 2);
const once = (el, ev, ms = 8000) => new Promise((res, rej) => {
  const ok = () => { off(); res(); }, ko = () => { off(); rej(new Error('read')); }, tm = setTimeout(ok, ms);
  const off = () => { clearTimeout(tm); el.removeEventListener(ev, ok); el.removeEventListener('error', ko); };
  el.addEventListener(ev, ok); el.addEventListener('error', ko);
});
export function shrinkVideo(file, maxBytes, { onStep = () => {}, maxSec = SHRINK_MAX_S } = {}) {
  const v = document.createElement('video'), url = URL.createObjectURL(file);
  v.playsInline = true; v.preload = 'auto'; v.src = url;
  // dans la page (mais invisible), sinon certains navigateurs cessent de décoder les images
  v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none';
  document.body.append(v);
  let ac = null, rec = null, stop = false, kick = null;
  try { ac = new (AC())(); ac.resume?.().catch(() => {}); } catch { ac = null; }
  const first = v.play(); // tout de suite, pendant le toucher
  const fail = m => { const e = new Error(m); e.code = m; return e; };
  const onVis = () => { if (!document.hidden && !stop && v.paused && !v.ended) v.play().catch(() => {}); };
  const done = (async () => {
    try {
      const chk = () => { if (stop) throw fail('cancel'); };
      try { await first; } catch (e) { chk(); throw fail(e?.name === 'NotAllowedError' ? 'blocked' : 'read'); }
      chk(); v.pause();
      if (v.readyState < 1) await once(v, 'loadedmetadata');
      if (!isFinite(v.duration)) { v.currentTime = 1e9; await once(v, 'durationchange', 3000).catch(() => {}); } // webm sans durée écrite
      chk();
      const full = isFinite(v.duration) && v.duration > 0 ? v.duration : maxSec, dur = Math.min(full, maxSec);
      if (ac && ac.state !== 'running') { await Promise.race([ac.resume?.(), new Promise(r => setTimeout(r, 800))]).catch(() => {}); chk(); if (ac.state !== 'running') throw fail('blocked'); }
      // le débit qui tient dans la place (avec de la marge : l'encodeur ne tombe jamais pile)
      const total = maxBytes * 8 * 0.82 / dur, abr = total > 900e3 ? 96000 : 64000;
      const vbr = Math.round(Math.max(120e3, Math.min(2.2e6, total - abr)));
      const long = vbr > 1.3e6 ? 1280 : vbr > 750e3 ? 960 : vbr > 400e3 ? 720 : 540;
      const W = v.videoWidth || 720, H = v.videoHeight || 1280, k = Math.min(1, long / Math.max(W, H));
      const c = document.createElement('canvas'); c.width = even(W * k); c.height = even(H * k);
      const g = c.getContext('2d');
      const tracks = [...c.captureStream(30).getVideoTracks()];
      if (ac) { const dst = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(dst); tracks.push(...dst.stream.getAudioTracks()); }
      const mime = pickMime('video');
      rec = new MediaRecorder(new MediaStream(tracks), { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: vbr, audioBitsPerSecond: abr });
      const parts = [], stopped = new Promise(r => { rec.onstop = r; });
      rec.ondataavailable = e => { if (e.data?.size) parts.push(e.data); };
      if (v.currentTime > 0.05) { v.currentTime = 0; await once(v, 'seeked', 3000).catch(() => {}); }
      chk();
      const draw = () => { if (v.readyState >= 2) g.drawImage(v, 0, 0, c.width, c.height); };
      if (v.requestVideoFrameCallback) { const f = () => { if (stop) return; draw(); v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
      else { const f = () => { if (stop) return; draw(); requestAnimationFrame(f); }; requestAnimationFrame(f); }
      draw();
      // l'appli passe en arrière-plan : la vidéo s'arrête, l'enregistrement aussi, et tout reprend au retour
      v.onpause = () => { if (rec.state === 'recording') rec.pause(); };
      v.onplaying = () => { if (rec.state === 'paused') rec.resume(); };
      document.addEventListener('visibilitychange', onVis);
      rec.start(1000);
      await v.play();
      await new Promise(res => {
        kick = res; v.onended = res; if (stop) res();
        v.ontimeupdate = () => { onStep(Math.min(99, Math.floor(v.currentTime / dur * 100))); if (v.currentTime >= dur) res(); };
      });
      v.onpause = null; v.pause();
      if (rec.state !== 'inactive') rec.stop();
      await stopped;
      if (stop) throw fail('cancel');
      const blob = new Blob(parts, { type: (rec.mimeType || mime || 'video/webm').split(';')[0] });
      if (!blob.size) throw fail('read');
      if (blob.size > maxBytes) throw fail('big');
      onStep(100);
      return { blob, cut: full > maxSec + 0.5 };
    } catch (e) {
      throw e?.code ? e : fail(stop ? 'cancel' : 'read');
    } finally {
      stop = true; kick = null;
      document.removeEventListener('visibilitychange', onVis);
      if (rec && rec.state !== 'inactive') try { rec.stop(); } catch { /* déjà arrêté */ }
      v.ontimeupdate = v.onended = v.onpause = v.onplaying = null;
      v.pause(); v.remove(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url);
      ac?.close?.().catch(() => {});
    }
  })();
  return { done, cancel: () => { if (stop) return; stop = true; kick?.(); v.pause(); } };
}
export const fmtDur = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- Son ajouté à une story ---------- */
// WAV 16 bits mono : lu par tous les téléphones (iPhone compris), et se fabrique sans encodeur.
export function wav(pcm, rate) {
  const b = new ArrayBuffer(44 + pcm.length * 2), d = new DataView(b);
  const s = (o, x) => { for (let i = 0; i < x.length; i++) d.setUint8(o + i, x.charCodeAt(i)); };
  s(0, 'RIFF'); d.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rate, true);
  d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) d.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, pcm[i])) * 0x7fff), true);
  return new Blob([b], { type: 'audio/wav' });
}
// Un son très court et muet : lancé pendant le toucher qui ouvre une story, il « réveille » le lecteur
// (sans cela, l'iPhone refuse ensuite de jouer le son de la story, arrivé plus tard par le réseau)
export const SILENT = (() => {
  const n = 220, b = new Uint8Array(44 + n * 2), d = new DataView(b.buffer);
  const s = (o, x) => { for (let i = 0; i < x.length; i++) b[o + i] = x.charCodeAt(i); };
  s(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true);
  d.setUint16(22, 1, true); d.setUint32(24, 22050, true); d.setUint32(28, 44100, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
  s(36, 'data'); d.setUint32(40, n * 2, true);
  let t = ''; for (const x of b) t += String.fromCharCode(x);
  return 'data:audio/wav;base64,' + btoa(t);
})();
// Un son choisi dans le téléphone (souvent une chanson de plusieurs minutes) ou ma voix enregistrée :
// on garde les maxMs premières millisecondes, en mono 22 kHz (≈ 1,3 Mo pour 30 s), avec un petit fondu si on coupe.
// Tout se fait sur l'appareil, en un instant. Rend { blob, ms, cut } ; erreur 'read' si le son ne se lit pas.
export async function soundClip(blob, maxMs = 30000, rate = 22050) {
  const C = AC(), O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!C || !O) throw new Error('read');
  const data = await blob.arrayBuffer(), ac = new C();
  let buf;
  try { buf = await new Promise((res, rej) => { const p = ac.decodeAudioData(data, res, rej); if (p?.then) p.then(res, rej); }); }
  catch { throw new Error('read'); }
  finally { ac.close?.().catch(() => {}); }
  if (!buf?.duration) throw new Error('read');
  const full = buf.duration * 1000, sec = Math.min(buf.duration, maxMs / 1000), n = Math.max(1, Math.round(sec * rate));
  const off = new O(1, n, rate); // une seule voie : le son stéréo est mélangé
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start(0);
  const out = await new Promise((res, rej) => { off.oncomplete = e => res(e.renderedBuffer); const p = off.startRendering(); if (p?.then) p.then(res, rej); });
  const pcm = out.getChannelData(0), cut = full > maxMs + 300;
  if (cut) { const f = Math.min(pcm.length, Math.round(rate * 0.8)); for (let i = 0; i < f; i++) pcm[pcm.length - 1 - i] *= i / f; }
  return { blob: wav(pcm, rate), ms: Math.round(sec * 1000), cut };
}

/* ---------- Caméra et micro ---------- */
export async function openCam({ facing = 'user', audio = true, hd = true } = {}) {
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: facing, width: { ideal: hd ? 1280 : 640 }, height: { ideal: hd ? 720 : 480 } },
    audio: audio ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false,
  });
}
export const stopStream = s => s?.getTracks().forEach(t => t.stop());
