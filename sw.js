// Multichat — service worker : l'appli s'ouvre même hors ligne. Changer CACHE à chaque version.
// L'outil d'écriture des vidéos (« transformers-cache », ≈ 80 Mo) n'est jamais effacé : il ne se télécharge qu'une fois.
// Les bibliothèques des moteurs (versions figées, sur cdn.jsdelivr.net) sont gardées aussi (« transformers-lib ») : nos moteurs
// démarrent sans les reprendre sur le réseau (plus vite sur téléphone) et marchent hors connexion.
const CACHE = 'multichat-v57';
const LIBS = 'transformers-lib';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/look.js', 'js/splash.js', 'js/net.js', 'js/voice.js', 'js/idioms.js', 'js/i18n.js', 'js/data.js', 'js/media.js', 'js/fx.js', 'js/match.js', 'js/rtc.js', 'js/board.js', 'js/timbre.js', 'js/stt.js', 'js/stt.worker.js', 'js/ocr.js', 'js/ocr.worker.js', 'js/metrics.js', 'js/taste.js', 'js/topics.js', 'js/see.js', 'js/see.worker.js', 'js/door.js', 'js/qr.js', 'js/mt.js', 'js/mt.worker.js', 'js/asr.js', 'js/asr.worker.js', 'js/hub.js', 'js/search.js', 'js/seed.js', 'js/words.js', 'js/admin.js', 'icon.svg', 'manifest.json'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && !k.startsWith('transformers')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const keep = (req, res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
// Plusieurs cœurs pour nos moteurs (voix écrite, traduction, vidéos) : le navigateur ne les leur donne que si la page est
// « isolée ». GitHub Pages ne permet pas d'envoyer ces en-têtes : c'est le service worker qui les ajoute à la page et aux
// workers. « credentialless » : les sons et polices des autres sites se chargent encore (sans cookies). Mesuré sur PC :
// voix écrite deux fois plus vite. Safari ne connaît pas « credentialless » : il reste comme avant (un seul cœur).
const isolate = res => {
  if (!res || (res.type !== 'basic' && res.type !== 'default') || res.status < 200 || res.status > 599) return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
};
// une bibliothèque à version figée (…/npm/nom@1.2.3/…) ne change jamais : gardée sur l'appareil
const pinned = url => url.hostname === 'cdn.jsdelivr.net' && /^\/npm\/(@[^/]+\/)?[^/@]+@\d[^/]*\//.test(url.pathname);
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (pinned(url)) {
    e.respondWith(caches.open(LIBS).then(c => c.match(req.url).then(hit => hit || fetch(req).then(res => {
      if (res.ok && res.type === 'cors') c.put(req.url, res.clone()).catch(() => {});
      return res;
    }))));
    return;
  }
  if (url.origin !== location.origin) return;
  const wrap = req.mode === 'navigate' || req.destination === 'worker' ? isolate : r => r;
  if (/\.(jpg|png|svg)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => keep(req, res))));
    return;
  }
  // Le reste : réseau d'abord (mises à jour immédiates), cache si hors ligne.
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => keep(req, res)).catch(() => caches.match(req).then(hit => hit || caches.match('index.html'))).then(wrap));
});
