// Multichat — notre moteur de traduction, sur l'appareil. Les phrases ne quittent ni le téléphone ni l'ordinateur, et la
// traduction marche sans connexion. Modèles libres OPUS-MT (université d'Helsinki, licence CC-BY 4.0), versions figées,
// exécutés par transformers.js dans js/mt.worker.js. Chaque langue se télécharge une fois (≈ 100 Mo par sens), seulement
// quand la personne le demande (Réglages → Traduction Multichat), puis le navigateur la garde.
// Par-dessus : nos expressions (js/idioms.js, appliquées avant), le choix du chemin (direct, sinon par l'anglais), le
// découpage des longs textes, la mise en veille du moteur. Google ne sert qu'en secours, ou jamais (réglage « Jamais Google »).

// Un sens de traduction → sa version exacte (une mise à jour chez eux ne change pas notre appli sans qu'on le décide)
export const MODELS = {
  'af-en': '0eba4e40af86c6ad316a58fc9a7ed1134b05fd90',   'ar-en': '09c7556866400dcc53562ba8d7035119e7d9a2c1',   'cs-en': 'c9f7336d1cf49ba5b7a412cba3b86999fa781716',
  'da-de': '3784087953108e4ee9957c8f9eff11c0bf0cabda',   'da-en': '6496d5e47a016552357be8f06294096609256ac4',   'de-en': '399dfd68706739fffd503f876093e455ae268a06',
  'de-es': 'd339419ee3bda301bdcd00249d4436b74664ee7e',   'de-fr': 'e783da03d247c4d16778e938530e9b5d7bd1523d',   'en-af': '3d48312617d092d77cb5aef9f9e9636ad639dd8d',
  'en-ar': '034a684356c19021a187cda4d7f823298b913921',   'en-cs': 'ed163ca109a93297e2f055eb3397bd33230141ad',   'en-da': '33862dc071a5cc43e821e60742553c501c587e77',
  'en-de': '1ca130c44c4c5441ef16d48aae521a424ab644f7',   'en-es': '4b002a4c7edd54a7ced58877258b87f7efd3f892',   'en-fi': '4e5799273dbd7cce94c1e99cc9d3acb9f191b8eb',
  'en-fr': '28726206f80896b90035bd99cccd5cc1e151f916',   'en-hi': '7aad72006a1588a9c3485ed6203aed99eebbc872',   'en-hu': '1b7df958c1bd8f094eff1ce76d536468923ed7e3',
  'en-id': 'b3b41f654c2fb3286d007dee1da7b0f47fd27d82',   'en-it': '075406e3c8c2c30634d4a1bd8f00c21d9e162011',   'en-nl': 'c3a0541231a7329b4492809fc2bd7ab7d2ceb0bc',
  'en-ro': '3d816891778276930df2a45cbfb70689b3fe8981',   'en-ru': 'e050376e960175e8ddc5cff85025dc8436cddd68',   'en-sv': '33d522d806c041cdebecd549c558d22a2b9b4ea4',
  'en-uk': 'e6ca587292984b343fd829b6430ed55858496525',   'en-vi': '30bcd461c0d7338ad106b36314d3eedc2d4e998c',   'en-xh': '1ab9c4f4400ea4805f220ff5d551d3d0169b7a96',
  'en-zh': '046f55aec303cdee3e0318604406d4df20f1e8ea',   'es-de': '7f493e4b81b684478396f37de4c1ebc28ecd5855',   'es-en': 'eadfd7c658a9d8929ac3b8e996b68a68e2c7d480',
  'es-fr': '3bef5f612825d503f6fb85e0527a1fe30f2578c2',   'es-it': '596c67cda7cb919f0d67221f3a31bd7df79f19d0',   'es-ru': '268ccd60bde3cabde17068d482ca6930512f1a85',
  'fi-de': '6d93339597e19574f543259315d2400939067c1e',   'fi-en': 'a623e4812687be788e3ab720c8a950ab64704793',   'fr-de': '7eea1996b4480d073cf560fcba6d4480aaf9a2bb',
  'fr-en': '6b166a182780e118c997879d0ad5be4b53671644',   'fr-es': '962338be51033b548c13dbb6f4da3ddb8c8aba0e',   'fr-ro': 'd2b0db550987291ebb35cdeb3a5394d176ecdcc6',
  'fr-ru': 'c2ec732b045ae9f0e1ae1ea9267840145a8c03fe',   'hi-en': '99853100ed9d932987a6816e8cf7b1b6742a6116',   'hu-en': 'c9e8a7617fb4cb4fca3785c5bb22cfe457cde00b',
  'id-en': 'c38ef36c843b71177da903442835c3c870975fd6',   'it-en': 'fd0b89b9c052adc1f2f64152f555aa17353728be',   'it-es': '0eba27fe6da2208231ea5e7047b0f62241ffc2bb',
  'it-fr': '7843e3b7137d19face19cb32e27256888d26fe84',   'nl-en': '82c42d95d1508037cbe7172d85fd4e940a2f3584',   'nl-fr': '6c8ebb68522ffd80cf3474b2dc44f4b5f741e9cd',
  'ro-fr': '48d206ed25c6f5b869a49a79207906c401334727',   'ru-en': 'afe8c6c738ec81b6d033fd8f44f9678a639a7c67',   'ru-es': '9cb5fb9fae4d5c0c731dcc3ba74c4e0a87f15eb0',
  'ru-fr': 'c7275f468246036d24bfe14ce8465e94e1037af9',   'ru-uk': '6d8a744ed6eafd9003bcc2b052c4575de0485e1e',   'sv-en': '63a40256869b6a2b29a84e47aa7f03524fa5f3a2',
  'uk-en': 'b2ad6afa424aaeff8913ff350860b7a7b7c0a607',   'uk-ru': 'cfb76ccd207734d7847679664fa4538cda5ed597',   'vi-en': '541dfd72ec07e8f1563795e0224408ad8d729e80',
  'xh-en': 'f2950c1503ae17ba532ea858914ea13838bc2ab1',   'zh-en': '39d480d52a9ea3065a1f117adfe4dbc55de10e6f',
  // le portugais : un seul modèle pour toutes les langues romanes, dans chaque sens (voir PAIR et TAG plus bas)
  'en-ROMANCE': '9d2ba69ac80c8e8453c3d9a1e2323a0e7b8ca3cd',   'ROMANCE-en': 'f60feaabe8bb435a5871e7702b25f53a01e770f8',
};
// L'hébreu : personne ne proposait ces modèles pour le navigateur. Nous les avons convertis nous-mêmes, depuis les modèles
// OPUS-MT d'Helsinki (licence Apache 2.0), avec la même recette que les autres (8 bits), et ils sont sur notre site (models/).
// « mc1 » : notre version. Taille en Mo (encodeur + décodeur + découpage en mots).
const HE = { 'fr-he': 146, 'en-he': 150, 'es-he': 146, 'he-es': 146 };
for (const m in HE) MODELS[m] = 'mc1';
export const OURS = new Set(Object.keys(HE));
// les nôtres (sur notre site) et ceux de Xenova (sur Hugging Face) : le nom du dépôt que lit transformers.js
export const repoOf = m => (OURS.has(m) ? 'multichat/opus-mt-' : 'Xenova/opus-mt-') + m;
export const MB_PER_MODEL = 102; // modèle allégé (q8) : encodeur ≈ 48 Mo + décodeur ≈ 55 Mo
export const mbOf = m => HE[m] || (FAMILY[m] ? 119 : MB_PER_MODEL);
export const mbFor = ms => ms.reduce((a, m) => a + mbOf(m), 0);
const VIA = 'en';
// Les modèles « famille » : un modèle pour plusieurs langues. Un sens (anglais → portugais) → le modèle qui le fait ; vers
// une langue romane, la phrase commence par la marque de la langue voulue. Mesuré (FLORES, chrF, 8 bits) : anglais → portugais
// 66, portugais → anglais 67 ; la variante « pt_BR » (portugais du Brésil, le plus répandu) est la meilleure des marques.
const PAIR = { 'en-pt': 'en-ROMANCE', 'pt-en': 'ROMANCE-en' };
const FAMILY = { 'en-ROMANCE': 1, 'ROMANCE-en': 1 };
const TAG = { pt: '>>pt_BR<<' };
export const tagOf = (m, t) => (m === 'en-ROMANCE' ? TAG[code(t)] || '' : '');
const step = (a, b) => (MODELS[a + '-' + b] ? a + '-' + b : PAIR[a + '-' + b] || null);
// codes de l'appli et de Google (zh-CN, iw…) → codes des modèles
const CODE = { 'zh-CN': 'zh', 'zh-TW': 'zh', iw: 'he' };
export const code = c => CODE[c] || String(c || '').split('-')[0].toLowerCase();

// L'hébreu, sans modèle direct vers une langue, passe par l'espagnol : son modèle vers l'espagnol est excellent (mesuré :
// chrF 79,6, Google 80,4), alors que le seul modèle libre de l'hébreu vers l'anglais pèse deux fois plus et calcule trois
// fois moins vite (trop lourd pour un téléphone). Mesuré aussi : vers le français, par l'espagnol vaut par l'anglais.
const GATE = { he: 'es' };
// Le chemin d'une langue à l'autre : un modèle direct, sinon deux par l'anglais (ou par la porte de la langue) ; null si aucun
export function route(s, t) {
  s = code(s); t = code(t);
  if (!s || !t) return null;
  if (s === t) return [];
  if (step(s, t)) return [step(s, t)];
  if (s !== VIA && t !== VIA && step(s, VIA) && step(VIA, t)) return [step(s, VIA), step(VIA, t)];
  const g = GATE[s];
  if (g && g !== t && step(s, g)) { const rest = route(g, t); if (rest?.length) return [step(s, g), ...rest]; }
  return null;
}
// Les langues qu'on peut installer pour échanger avec ma langue, dans les deux sens
export function packsFor(me) {
  const m = code(me), langs = new Set([...Object.keys(MODELS), ...Object.keys(PAIR)].flatMap(k => k.split('-')).filter(l => l !== 'ROMANCE'));
  return [...langs].filter(l => l !== m && route(m, l) && route(l, m)).sort();
}
export const modelsFor = (me, l) => [...new Set([...(route(me, l) || []), ...(route(l, me) || [])])];

/* ---------- Ce qui est installé sur cet appareil ---------- */
const KEY = 'mc.mt';
let inst = {};
try { const o = JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) inst = o; } catch { inst = {}; }
const keep = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(inst)); } catch { /* plein */ } };
export const isInstalled = m => !!MODELS[m] && inst[m] === MODELS[m];
export const ready = (s, t) => { const r = route(s, t); return !!r && r.length > 0 && r.every(isInstalled); };
export const packReady = (me, l) => modelsFor(me, l).every(isInstalled);

/* ---------- Le moteur (un worker, endormi après 3 minutes sans travail : il libère la mémoire) ---------- */
let W = null, seq = 0, nap = 0;
const waits = new Map(), loaded = new Set(); // loaded : modèles déjà prêts dans le moteur en marche
let makeWorker = () => new Worker(new URL('./mt.worker.js', import.meta.url), { type: 'module' });
export const _setWorker = f => { makeWorker = f; W = null; }; // pour les tests
function worker() {
  if (W) return W;
  W = makeWorker();
  W.onmessage = ({ data }) => {
    const w = waits.get(data.id); if (!w) return;
    if (data.type === 'progress') return w.onProgress?.(data.pct);
    waits.delete(data.id);
    if (data.ok) w.res(data); else w.rej(new Error(data.err || 'mt'));
  };
  W.onerror = () => { for (const w of waits.values()) w.rej(new Error('mt')); waits.clear(); W = null; loaded.clear(); };
  return W;
}
const call = (msg, onProgress) => new Promise((res, rej) => { const id = ++seq; waits.set(id, { res, rej, onProgress }); worker().postMessage({ ...msg, id }); });
function later() {
  clearTimeout(nap);
  nap = setTimeout(() => { if (!waits.size && W) { W.terminate(); W = null; loaded.clear(); } }, 180000);
  nap.unref?.();
}

// Télécharge (une fois) les modèles d'une langue ; onProgress(pourcentage de l'ensemble)
export async function install(models, onProgress) {
  const todo = models.filter(m => MODELS[m] && !isInstalled(m));
  for (let i = 0; i < todo.length; i++) {
    const m = todo[i];
    await call({ op: 'load', name: m, rev: MODELS[m], repo: repoOf(m), mb: mbOf(m) }, p => onProgress?.(Math.floor((i + p / 100) / todo.length * 100)));
    inst[m] = MODELS[m]; keep(); loaded.add(m);
    onProgress?.(Math.floor((i + 1) / todo.length * 100));
  }
  later();
}
// Retire des modèles (sauf ceux qu'une autre langue installée utilise encore) et efface leurs fichiers
export async function remove(models, still = []) {
  const gone = models.filter(m => !still.includes(m));
  for (const m of gone) delete inst[m];
  keep();
  try {
    const c = await caches.open('transformers-cache');
    for (const r of await c.keys()) if (gone.some(m => r.url.includes('/' + repoOf(m) + '/'))) await c.delete(r);
  } catch { /* rien à effacer */ }
  if (W) { W.terminate(); W = null; loaded.clear(); }
}

// Les longs textes sont traduits phrase par phrase (un modèle de traduction travaille mieux sur des phrases courtes)
export const pieces = text => String(text).match(/[^.!?。！？\n]+[.!?。！？]*\s*|\n+/g)?.map(x => x) || [String(text)];
// Une traduction n'est jamais beaucoup plus longue que la phrase de départ. Sans limite à sa mesure, une phrase où le modèle
// se met à répéter un mot en calculait jusqu'à 256 (plusieurs secondes sur un téléphone) avant de s'arrêter. Marge large :
// 1,5 « mot de modèle » par caractère (un mot de modèle fait souvent 3 à 4 caractères), plus 24.
export const maxTokens = text => Math.min(256, 24 + Math.ceil(String(text).length * 1.5));
async function one(text, r, t) {
  let x = text;
  for (const m of r) { x = (await call({ op: 'tr', name: m, rev: MODELS[m], repo: repoOf(m), text: x, max: maxTokens(x), tag: tagOf(m, t) })).text; loaded.add(m); if (!x) return ''; }
  return x;
}
// La traduction par notre moteur : null si la langue n'est pas installée (on passe alors au service suivant)
export async function translateOwn(q, s, t) {
  const r = route(s, t);
  if (!r || !r.length || !r.every(isInstalled)) return null;
  const parts = pieces(q), out = [];
  for (const p of parts) {
    if (!p.trim()) { out.push(p); continue; }
    const lead = p.match(/^\s*/)[0], tail = p.match(/\s*$/)[0];
    out.push(lead + (await one(p.trim(), r, t)) + tail);
  }
  later();
  const res = out.join('').trim();
  if (res) try { globalThis.localStorage?.setItem(LAST, code(s) + '>' + code(t)); } catch { /* plein */ }
  return res || null;
}
// À l'ouverture de l'appli : le moteur démarre en arrière-plan avec la dernière langue utilisée (dans les deux sens),
// pour être prêt quand la première phrase arrive (le démarrage à froid prend plusieurs secondes)
const LAST = 'mc.mtlast';
export function warmLast() {
  let v = ''; try { v = globalThis.localStorage?.getItem(LAST) || ''; } catch { v = ''; }
  const [s, t] = v.split('>');
  if (s && t) { warmOwn(s, t); warmOwn(t, s); }
}
// Une conversation commence avec quelqu'un : ses modèles se chargent d'avance (depuis l'appareil, rien à télécharger)
export function warmOwn(s, t) {
  const r = route(s, t);
  if (!r?.length || !r.every(isInstalled)) return;
  for (const m of r) call({ op: 'load', name: m, rev: MODELS[m], repo: repoOf(m) }).then(() => loaded.add(m), () => {});
  later();
}
// Le moteur est-il déjà démarré pour ce chemin ? (sinon, la première phrase attend qu'il démarre : quelques secondes)
export const isWarm = (s, t) => { const r = route(s, t); return !!r && r.every(m => loaded.has(m)); };
