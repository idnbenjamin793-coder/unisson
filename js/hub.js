// Les modèles gardés sur l'appareil marchent aussi hors connexion.
// transformers.js 4.3.2 vérifie sur internet l'existence et la taille de certains fichiers d'un modèle (tokenizer_config.json…),
// et cela sans la version figée (« resolve/main ») : sans connexion, un modèle pourtant téléchargé ne démarrait pas, et en ligne
// chaque démarrage coûtait cinq allers-retours de plus (sensible sur un téléphone). Ces vérifications sont servies depuis la copie
// gardée dans « transformers-cache » (la même version du même fichier : seule son existence et sa taille comptent).
export function keepOffline(env) {
  if (!env || env.fetch?._mc) return env;
  const base = env.fetch;
  const f = async (u, o) => {
    const m = o?.headers?.get?.('Range') === 'bytes=0-0' && String(u).match(/^https:\/\/huggingface\.co\/(.+?)\/resolve\/[^/]+\/(.+)$/);
    if (m) {
      try {
        const c = await caches.open('transformers-cache');
        const k = (await c.keys()).find(r => r.url.startsWith(`https://huggingface.co/${m[1]}/resolve/`) && r.url.endsWith('/' + m[2]));
        const hit = k && await c.match(k);
        if (hit) return hit;
      } catch { /* pas de copie : internet */ }
    }
    return base(u, o);
  };
  f._mc = true;
  env.fetch = f;
  return env;
}
