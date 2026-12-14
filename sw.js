// Multichat — service worker : l'appli s'ouvre même hors ligne. Changer CACHE à chaque version.
// L'outil d'écriture des vidéos (« transformers-cache », ≈ 80 Mo) n'est jamais effacé : il ne se télécharge qu'une fois.
const CACHE = 'multichat-v55';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/look.js', 'js/splash.js', 'js/net.js', 'js/voice.js', 'js/idioms.js', 'js/i18n.js', 'js/data.js', 'js/media.js', 'js/fx.js', 'js/match.js', 'js/rtc.js', 'js/board.js', 'js/timbre.js', 'js/stt.js', 'js/stt.worker.js', 'js/ocr.js', 'js/ocr.worker.js', 'js/metrics.js', 'js/taste.js', 'js/topics.js', 'js/see.js', 'js/see.worker.js', 'js/door.js', 'js/qr.js', 'js/mt.js', 'js/mt.worker.js', 'js/asr.js', 'js/asr.worker.js', 'js/search.js', 'js/seed.js', 'js/words.js', 'js/admin.js', 'icon.svg', 'manifest.json'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && !k.startsWith('transformers')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const keep = (req, res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (/\.(jpg|png|svg)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => keep(req, res))));
    return;
  }
  // Le reste : réseau d'abord (mises à jour immédiates), cache si hors ligne.
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => keep(req, res)).catch(() => caches.match(req).then(hit => hit || caches.match('index.html'))));
});
