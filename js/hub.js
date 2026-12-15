// Les modèles gardés sur l'appareil marchent aussi hors connexion.
// transformers.js 4.3.2 vérifie sur internet l'existence et la taille de certains fichiers d'un modèle (tokenizer_config.json…),
// et cela sans la version figée (« resolve/main ») : sans connexion, un modèle pourtant téléchargé ne démarrait pas, et en ligne
// chaque démarrage coûtait cinq allers-retours de plus (sensible sur un téléphone). Ces vérifications sont servies depuis la copie
// gardée dans « transformers-cache » (la même version du même fichier : seule son existence et sa taille comptent).
// Nos propres modèles (« multichat/… », l'hébreu) ne sont pas sur Hugging Face mais sur notre site, dossier models/ : leurs
// adresses y sont redirigées (transformers.js les garde ensuite sous leur nom habituel, comme les autres).
export const ownUrl = u => {
  const m = String(u).match(/^https:\/\/huggingface\.co\/multichat\/(opus-mt-[a-z-]+)\/resolve\/[^/]+\/([\w./-]+)$/);
  return m && !m[2].includes('..') ? new URL('../models/' + m[1] + '/' + m[2], import.meta.url).href : null;
};
// La version exacte de chaque modèle qu'un worker charge (pin) : la vérification est servie par la copie de cette version-là,
// trouvée directement. Avant, on listait toute la réserve à chaque vérification ; Safari relit alors tous les fichiers gardés
// (des centaines de Mo) : mesuré dans WebKit, 3,4 s par vérification, ≈ 17 s de plus au démarrage d'un modèle. Un modèle
// sans version connue ici : la liste, comme avant.
const PINS = new Map();
export const pin = (repo, rev) => { if (repo && rev) PINS.set(String(repo), String(rev)); };
export const cacheKey = (repo, rev, file) => `https://huggingface.co/${repo}/resolve/${rev}/${file}`;
async function cached(repo, file) {
  const c = await caches.open('transformers-cache'), rev = PINS.get(repo);
  if (rev) return c.match(cacheKey(repo, rev, file));
  const k = (await c.keys()).find(r => r.url.startsWith(`https://huggingface.co/${repo}/resolve/`) && r.url.endsWith('/' + file));
  return k && c.match(k);
}
export function keepOffline(env) {
  if (!env || env.fetch?._mc) return env;
  const base = env.fetch;
  const f = async (u, o) => {
    const m = o?.headers?.get?.('Range') === 'bytes=0-0' && String(u).match(/^https:\/\/huggingface\.co\/(.+?)\/resolve\/[^/]+\/(.+)$/);
    if (m) {
      try {
        const hit = await cached(m[1], m[2]);
        if (hit) return hit;
      } catch { /* pas de copie : internet */ }
    }
    return base(ownUrl(u) || u, o);
  };
  f._mc = true;
  env.fetch = f;
  return env;
}

// Combien de cœurs pour nos moteurs. Pour ne pas aider à reconnaître un appareil, Safari annonce toujours 4 cœurs
// (2 sur les iPhone d'avant) quand l'appareil en a moins de 8. Le moteur de calcul en prend la moitié : 2 fils de calcul
// sur un iPhone récent, 1 seul sur un plus ancien. Or un iPhone a 6 cœurs. Mesuré dans un navigateur : 1 fil → 211 ms par
// phrase, 2 → 126 ms, 3 → 87 à 100 ms. Sur les appareils Apple (et tous les navigateurs de l'iPhone, qui sont Safari
// dedans), on en prend donc 3. Ailleurs, le navigateur dit le vrai nombre : le choix habituel du moteur reste.
// Sans « isolation » (voir sw.js), un seul fil est possible : on ne change rien.
export function threadsFor(nav = globalThis.navigator, isolated = globalThis.crossOriginIsolated) {
  const ua = String(nav?.userAgent || ''), n = nav?.hardwareConcurrency || 0;
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua));
  return isolated && apple && n > 0 && n <= 4 ? 3 : 0;
}
export function useCores(env) {
  const n = threadsFor();
  if (n && env?.backends?.onnx?.wasm) env.backends.onnx.wasm.numThreads = n;
  return env;
}
