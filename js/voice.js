// Multichat — la voix : langues, reconnaissance vocale, traduction, lecture à voix haute.
import { plain } from './idioms.js';
import { genderOf, wantGender, oddVoice, shapeFor, cloudShift, cleanVf } from './timbre.js';

/* ---------- Langues ----------
   [code de reconnaissance/lecture (BCP-47), code Google Traduction, nom dans la langue] */
export const LANGS = [
  ['af-ZA', 'af', 'Afrikaans'], ['am-ET', 'am', 'አማርኛ'], ['ar-SA', 'ar', 'العربية'], ['ar-EG', 'ar', 'العربية (مصر)'],
  ['ar-MA', 'ar', 'العربية (المغرب)'], ['az-AZ', 'az', 'Azərbaycan'], ['bg-BG', 'bg', 'Български'], ['bn-BD', 'bn', 'বাংলা'],
  ['bs-BA', 'bs', 'Bosanski'], ['ca-ES', 'ca', 'Català'], ['cs-CZ', 'cs', 'Čeština'], ['da-DK', 'da', 'Dansk'],
  ['de-DE', 'de', 'Deutsch'], ['el-GR', 'el', 'Ελληνικά'], ['en-US', 'en', 'English (US)'], ['en-GB', 'en', 'English (UK)'],
  ['en-AU', 'en', 'English (Australia)'], ['en-IN', 'en', 'English (India)'], ['es-ES', 'es', 'Español (España)'],
  ['es-MX', 'es', 'Español (México)'], ['es-AR', 'es', 'Español (Argentina)'], ['et-EE', 'et', 'Eesti'], ['eu-ES', 'eu', 'Euskara'],
  ['fa-IR', 'fa', 'فارسی'], ['fi-FI', 'fi', 'Suomi'], ['fil-PH', 'tl', 'Filipino'], ['fr-FR', 'fr', 'Français'],
  ['fr-CA', 'fr', 'Français (Canada)'], ['gl-ES', 'gl', 'Galego'], ['gu-IN', 'gu', 'ગુજરાતી'], ['he-IL', 'iw', 'עברית'],
  ['hi-IN', 'hi', 'हिन्दी'], ['hr-HR', 'hr', 'Hrvatski'], ['hu-HU', 'hu', 'Magyar'], ['hy-AM', 'hy', 'Հայերեն'],
  ['id-ID', 'id', 'Bahasa Indonesia'], ['is-IS', 'is', 'Íslenska'], ['it-IT', 'it', 'Italiano'], ['ja-JP', 'ja', '日本語'],
  ['jv-ID', 'jw', 'Basa Jawa'], ['ka-GE', 'ka', 'ქართული'], ['kk-KZ', 'kk', 'Қазақ тілі'], ['km-KH', 'km', 'ខ្មែរ'],
  ['kn-IN', 'kn', 'ಕನ್ನಡ'], ['ko-KR', 'ko', '한국어'], ['lo-LA', 'lo', 'ລາວ'], ['lt-LT', 'lt', 'Lietuvių'],
  ['lv-LV', 'lv', 'Latviešu'], ['mk-MK', 'mk', 'Македонски'], ['ml-IN', 'ml', 'മലയാളം'], ['mn-MN', 'mn', 'Монгол'],
  ['mr-IN', 'mr', 'मराठी'], ['ms-MY', 'ms', 'Bahasa Melayu'], ['my-MM', 'my', 'မြန်မာ'], ['nb-NO', 'no', 'Norsk'],
  ['ne-NP', 'ne', 'नेपाली'], ['nl-NL', 'nl', 'Nederlands'], ['pa-IN', 'pa', 'ਪੰਜਾਬੀ'], ['pl-PL', 'pl', 'Polski'],
  ['pt-BR', 'pt', 'Português (Brasil)'], ['pt-PT', 'pt', 'Português (Portugal)'], ['ro-RO', 'ro', 'Română'],
  ['ru-RU', 'ru', 'Русский'], ['si-LK', 'si', 'සිංහල'], ['sk-SK', 'sk', 'Slovenčina'], ['sl-SI', 'sl', 'Slovenščina'],
  ['sq-AL', 'sq', 'Shqip'], ['sr-RS', 'sr', 'Српски'], ['su-ID', 'su', 'Basa Sunda'], ['sv-SE', 'sv', 'Svenska'],
  ['sw-KE', 'sw', 'Kiswahili'], ['ta-IN', 'ta', 'தமிழ்'], ['te-IN', 'te', 'తెలుగు'], ['th-TH', 'th', 'ไทย'],
  ['tr-TR', 'tr', 'Türkçe'], ['uk-UA', 'uk', 'Українська'], ['ur-PK', 'ur', 'اردو'], ['uz-UZ', 'uz', 'Oʻzbek'],
  ['vi-VN', 'vi', 'Tiếng Việt'], ['yue-HK', 'zh-TW', '粵語'], ['zh-CN', 'zh-CN', '中文（普通话）'], ['zh-TW', 'zh-TW', '中文（台灣）'],
  ['zu-ZA', 'zu', 'isiZulu'],
];
export const LANG = Object.fromEntries(LANGS.map(([code, tl, name]) => [code, {
  code, tl, name, base: code.split('-')[0], rtl: /^(ar|fa|he|ur)-/.test(code),
}]));
export const validLang = c => typeof c === 'string' && Object.hasOwn(LANG, c);
export const tlOf = c => LANG[c]?.tl || String(c).split('-')[0];
export const isRtl = c => !!LANG[c]?.rtl;

export function guessLang(list = globalThis.navigator?.languages || ['en-US']) {
  for (const l of list) {
    const exact = LANGS.find(([c]) => c.toLowerCase() === String(l).toLowerCase());
    if (exact) return exact[0];
  }
  for (const l of list) {
    const b = String(l).split('-')[0].toLowerCase();
    const base = LANGS.find(([c]) => c.split('-')[0] === (b === 'iw' ? 'he' : b === 'no' ? 'nb' : b));
    if (base) return base[0];
  }
  return 'en-US';
}

// Nom d'une langue, dit dans la langue de l'interface (« japonais », « Japanese »…).
const dnCache = new Map();
export function langLabel(code, ui, inline = false) {
  const k = code + '|' + ui + '|' + inline;
  if (dnCache.has(k)) return dnCache.get(k);
  let out = LANG[code]?.name || code;
  try {
    const dn = new Intl.DisplayNames([ui], { type: 'language' });
    const v = dn.of(code === 'yue-HK' ? 'yue' : LANG[code]?.base === 'fil' ? 'fil' : code.split('-')[0]);
    if (v && v !== code) {
      const region = code.split('-')[1];
      const sameBase = LANGS.filter(([c]) => c.split('-')[0] === code.split('-')[0]).length > 1;
      out = inline ? v : v.charAt(0).toLocaleUpperCase(ui) + v.slice(1);
      if (sameBase && region) {
        const rn = new Intl.DisplayNames([ui], { type: 'region' }).of(region);
        if (rn) out += ' (' + rn + ')';
      }
    }
  } catch { /* nom natif */ }
  dnCache.set(k, out);
  return out;
}

/* ---------- Mise au propre de la phrase dite ----------
   La reconnaissance vocale rend souvent un texte sans majuscule ni ponctuation. Une question sans « ? »
   est traduite comme une affirmation : on remet la ponctuation, et le point d'interrogation quand la
   phrase commence clairement comme une question. */
const QUESTION = {
  en: [
    /^(who|why|whose|which)\b/i,
    /^(what|how)\b(?!\s+(a|an|nice|beautiful|great|cool|amazing|lovely|wonderful|awful|terrible|sad|funny|strange|weird|kind|cute|sweet|crazy)\b)/i,
    /^(when|where)('s|\s+(do|does|did|is|are|was|were|can|could|would|will|should|have|has|shall)\b)/i,
    /^(do|don't|have|haven't)\s+(i|you|we|they)\b/i,
    /^(does|did|doesn't|didn't|has|hasn't|had)\s+(i|you|we|they|he|she|it|there|anyone|anybody|someone|somebody|everyone|your|his|her|their|my|our|the)\b/i,
    /^(is|are|was|were|am|can|could|would|will|should|shall|may|might|isn't|aren't|wasn't|weren't|won't|wouldn't|can't|couldn't|shouldn't)\s+(i|you|we|they|he|she|it|there|this|that|these|those|your|my|his|her|our|their|the|a|an|anyone|anybody|someone|somebody|everyone)\b/i,
    /,?\s+(right|isn't it|aren't you|don't you|didn't you|won't you|okay)$/i,
  ],
  fr: [
    /^(est-ce|qu'est-ce|pourquoi|combien|lequel|laquelle|lesquels|lesquelles)(?![\p{L}])/iu,
    /^(quel|quelle|quels|quelles)(?![\p{L}])(?!\s+(beau|belle|beaux|belles|chance|bonheur|horreur|dommage|plaisir|joie|bonne|bon|surprise|idiot|idiote|honte|galère|journée|soirée|merveille))/iu,
    /^(comment|où|qui)\s+(est|es|sont|va|vas|vont|tu|vous|on|il|elle|ils|elles|ça|c'est|t'|s'|j'|je|peux|peut|faire|dire|aller|savoir|veux|veut|avez|as|a)(?![\p{L}])/iu,
    /^quand\s+(est-ce|tu|vous|on|est|es|seras|sera|viens|vient|venez|pars|part|partez|arrive|arrives|arrivez|commence|finit)(?![\p{L}])/iu,
    /^\p{L}+-(t-)?(tu|vous|il|elle|on|ils|elles|je|nous)(?![\p{L}])/iu,
    /(,|\s)\s*(non|hein|n'est-ce pas|ou quoi|ou pas|tu crois|t'es sûr)$/iu,
    /^((salut|coucou|bonjour|hey|yo|wesh)[ ,]+)?(ça va|ça roule|quoi de neuf)$/iu,
  ],
  es: [
    /^(por qué|cómo|dónde|adónde|cuándo|cuál|cuáles|cuánto|cuánta|cuántos|cuántas|quién|quiénes)(?![\p{L}])/iu,
    /^qué\s+(es|son|tal|hora|haces|hiciste|pasa|pasó|quieres|piensas|opinas|te|me|le|vas|va|vamos|significa|tienes|dices)(?![\p{L}])/iu,
    /,\s*(verdad|no|vale)$/iu,
  ],
  de: [
    /^(wer|wo|wohin|woher|wann|warum|wieso|weshalb|welche|welcher|welches|wem|wen|wessen)(?![\p{L}])/iu,
    /^was(?!\s+für\s+ein)(?![\p{L}])/iu,
    /^wie(?!\s+(schön|toll|cool|geil|süß|nett|lustig|traurig|blöd|schade))(?![\p{L}])/iu,
    /^(hast|hat|habt|haben|bist|ist|sind|seid|kannst|kann|können|könnt|willst|will|wollen|möchtest|möchten|magst|mag|gehst|geht|kommst|kommt|machst|macht|weißt|weiß|wisst|darf|darfst|soll|sollen|sollte|würdest|würde|wäre|hättest|gibt|gibst)\s+(du|ihr|sie|er|es|man|wir|ich|das|der|die|den|dem|jemand|ihnen)(?![\p{L}])/iu,
    /,?\s+(oder|ne|nicht wahr|gell|oder nicht)$/iu,
  ],
  it: [
    /^(cosa|che cosa|chi|dove|quando|quale|quali|quanto|quanta|quanti|quante|perché non)(?![\p{L}])/iu,
    /^come\s+(stai|state|sta|va|ti chiami|si chiama|mai|è|sei|hai|vuoi|si dice|si fa)(?![\p{L}])/iu,
    /,\s*(vero|no|giusto)$/iu,
  ],
  pt: [
    /^(o que|quem|onde|aonde|qual|quais|quantos|quantas|quanto|quanta|por que|por quê)(?![\p{L}])/iu,
    /^como\s+(vai|vais|está|estás|foi|é|você|se chama|assim|que)(?![\p{L}])/iu,
    /^quando\s+(você|vai|vem|é|foi|a gente)(?![\p{L}])/iu,
    /,\s*(né|não é|certo|tá)$/iu,
    /^((oi|olá|e aí|eaí)[ ,]+)?tudo (bem|bom|certo|joia)$/iu,
  ],
  ru: [
    /^(кто|где|куда|откуда|почему|зачем|какой|какая|какое|какие|сколько|чей|чья|чьё|что)(?![\p{L}])/iu,
    /^как(?!\s+(здорово|круто|хорошо|прекрасно|жаль|красиво|классно))(?![\p{L}])/iu,
    /^\p{L}+\s+ли(?![\p{L}])/iu,
    /,\s*(да|правда|нет|ведь)$/iu,
  ],
  ar: [/^(كيف|ماذا|لماذا|متى|أين|وين|هل|شو|ليش|كم|ايش|إيش|فين|ازاي|إزاي|امتى|ليه|مين)/u],
  he: [/^(מה|מי|איפה|למה|מתי|איך|האם|לאן|מאיפה)(?![\p{L}])/u],
  hi: [/(^|\s)(क्या|कहाँ|कहां|कब|क्यों|कैसे|कैसा|कैसी|कौन|कितना|कितने|कितनी)(?=\s|$)/u],
  ja: [/(か|かな|かい|だっけ)$/u],
  zh: [/(吗|呢|么)$/u, /(为什么|怎么|什么(?![都也])|哪里|哪儿|多少)/u],
  ko: [/(까|니|냐|나요)$/u, /^(뭐|어디|언제|왜|누구|어떻게|얼마)/u],
  tr: [/\s(mi|mı|mu|mü)(\p{L}*)$/iu, /^(nasıl\p{L}*|nerede\p{L}*|neden|niye|kaç\p{L}*|hangi\p{L}*|ne|kim)(?![\p{L}])/iu],
};
QUESTION.yue = QUESTION.zh;
const BASE_OF = c => String(c || '').split('-')[0].toLowerCase();
export function polish(text, lang) {
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return s;
  const base = BASE_OF(lang);
  try { s = s.charAt(0).toLocaleUpperCase(lang) + s.slice(1); } catch { s = s.charAt(0).toUpperCase() + s.slice(1); }
  if (/[.!?…。！？؟।¿¡]$/.test(s)) return s;
  const q = (QUESTION[base] || []).some(re => re.test(s));
  if (['ja', 'zh', 'yue'].includes(base)) return s + (q ? '？' : '。');
  if (['ar', 'fa', 'ur'].includes(base)) return s + (q ? '؟' : '.');
  if (['hi', 'mr', 'ne'].includes(base)) return s + (q ? '?' : '।');
  if (['th', 'lo', 'km', 'my'].includes(base)) return s;
  if (base === 'es' && q) return '¿' + s + '?';
  return s + (q ? '?' : '.');
}

/* ---------- Traduction ---------- */
const GTX = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t';
const MM = { iw: 'he', jw: 'jv', no: 'nb', tl: 'fil' };
const mem = new Map();
// v2 : les traductions faites avant le dictionnaire d'expressions ne sont pas reprises.
const TX_KEY = 'un.tx2';
let disk = {};
try { localStorage.removeItem('un.tx'); disk = JSON.parse(localStorage.getItem(TX_KEY) || '{}'); } catch { disk = {}; }
let saveT;
function remember(k, v) {
  disk[k] = v;
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const keys = Object.keys(disk);
    if (keys.length > 800) for (const x of keys.slice(0, keys.length - 600)) delete disk[x];
    try { localStorage.setItem(TX_KEY, JSON.stringify(disk)); } catch { /* quota */ }
  }, 800);
}
const timeout = ms => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined;

async function viaGoogle(q, s, t) {
  const url = `${GTX}&sl=${s}&tl=${t}`;
  const r = q.length > 1200
    ? await fetch(url, { method: 'POST', body: new URLSearchParams({ q }), signal: timeout(8000) })
    : await fetch(url + '&q=' + encodeURIComponent(q), { signal: timeout(8000) });
  if (!r.ok) throw new Error('gtx ' + r.status);
  const d = await r.json();
  return (d[0] || []).map(x => x[0] || '').join('');
}
// Deuxième adresse de Google Traduction (celle de l'extension Chrome). Accepte plusieurs phrases d'un coup.
const G5 = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex';
async function viaGoogle5Many(list, s, t) {
  const body = new URLSearchParams(); for (const q of list) body.append('q', q);
  const r = await fetch(`${G5}&sl=${s}&tl=${t}`, { method: 'POST', body, signal: timeout(8000) });
  if (!r.ok) throw new Error('g5 ' + r.status);
  const d = await r.json();
  const out = (Array.isArray(d) ? d : []).map(x => (Array.isArray(x) ? x[0] : x));
  if (out.length !== list.length || out.some(x => typeof x !== 'string')) throw new Error('g5 format');
  return out;
}
const viaGoogle5 = async (q, s, t) => (await viaGoogle5Many([q], s, t))[0];

// Les deux adresses Google en relais. Celle qui a répondu le plus vite ces derniers temps part d'abord ; si elle tarde
// (> 0,35 s, alors qu'une réponse normale prend 0,1 à 0,2 s) ou refuse, l'autre part aussi, et la première réponse gagne.
// Avant, la seconde n'attendait pas moins de 0,9 s : dans les vraies conversations, une traduction sur huit dépassait la seconde.
// Une adresse qui répond « trop de demandes » est mise de côté 2 minutes.
const GOOGLE = [viaGoogle, viaGoogle5];
export const HEDGE_MS = 350;
const cool = new Map();
const lat = new Map(); // adresse → temps de réponse récent (moyenne glissante, ms)
let relayWon = ''; // quelle adresse Google a répondu la dernière (pour les mesures)
// la plus rapide d'abord ; une adresse jamais mesurée passe avant une lente (on la découvre), l'adresse habituelle d'abord au départ
const speedOf = f => lat.has(f) ? lat.get(f) : f === viaGoogle ? 0 : 1;
export const relayOrder = () => [...GOOGLE].sort((a, b) => speedOf(a) - speedOf(b)).map(f => f.name);
function measured(f, ms) { lat.set(f, lat.has(f) ? lat.get(f) * 0.6 + ms * 0.4 : ms); }
function viaGoogleRelay(q, s, t) {
  const byspeed = [...GOOGLE].sort((a, b) => speedOf(a) - speedOf(b));
  const ok = byspeed.filter(f => !((cool.get(f) || 0) > Date.now()));
  const list = ok.length ? ok : byspeed;
  return new Promise((resolve, reject) => {
    let i = 0, pending = 0, done = false, timer;
    const next = () => {
      if (done || i >= list.length) return;
      const f = list[i++], t0 = Date.now(); pending++;
      clearTimeout(timer); timer = setTimeout(next, HEDGE_MS);
      f(q, s, t).then(r => {
        if (!r || !r.trim()) throw new Error('vide');
        measured(f, Date.now() - t0); // même arrivée seconde : sa vitesse compte pour la prochaine fois
        if (!done) { done = true; relayWon = f.name; clearTimeout(timer); resolve(r); }
      }).catch(e => {
        measured(f, 3000); // une adresse qui échoue passe derrière
        // 429/403 = trop de demandes. Dans un navigateur, ce refus arrive souvent comme « Failed to fetch »
        // (pas d'en-tête CORS sur la réponse d'erreur) : on met aussi cette adresse de côté un moment.
        if (/\b(429|403)\b/.test(e?.message || '')) cool.set(f, Date.now() + 120000);
        else if (e?.name === 'TypeError') cool.set(f, Date.now() + 60000);
        if (done) return;
        if (--pending === 0 && i >= list.length) { clearTimeout(timer); reject(e); } else if (pending === 0) next();
      });
    };
    next();
  });
}
// Plusieurs phrases demandées en même temps (un fil qui s'affiche, une conversation qui s'ouvre, des messages arrivés
// ensemble) partent en une seule demande, par la deuxième adresse qui en accepte plusieurs. Mesuré : 20 phrases en 91 à
// 116 ms d'un coup, contre 150 à 660 ms en 20 demandes séparées ; et 20 fois moins de demandes, donc moins de refus
// « trop de demandes ». Une phrase seule part comme avant (le relais des deux adresses). Si la demande groupée échoue,
// ou tarde (BATCH_WAIT), chaque phrase repart seule, et la première réponse gagne.
export const BATCH_WAIT = 800;
// Tant que cette adresse n'a jamais répondu, 1,5 s : la première demande ouvre la connexion, plus lente sur un téléphone
// (mesuré sur le site en ligne : 1 s, et les 12 phrases relancées une à une pour rien). Une adresse lente ces derniers
// temps a droit à 3 fois son temps habituel, 2 s au plus.
export const batchWait = () => lat.has(viaGoogle5) ? Math.min(2000, Math.max(BATCH_WAIT, Math.round(lat.get(viaGoogle5) * 3))) : 1500;
const BATCH_MAX = 40, BATCH_CHARS = 4000;
const pend = new Map(); // « fr>en » → phrases en attente du départ
function viaGoogleBatch(q, s, t) {
  return new Promise((res, rej) => {
    const k = s + '>' + t;
    let l = pend.get(k);
    // toutes les demandes faites pendant la même tâche (le même affichage) sont prises ensemble ; le départ attend ~1 ms
    if (!l) { pend.set(k, l = []); setTimeout(() => flushBatch(k, s, t), 0); }
    l.push({ q, res, rej });
  });
}
function flushBatch(k, s, t) {
  const l = pend.get(k) || []; pend.delete(k);
  for (let i = 0; i < l.length;) {
    const g = []; let n = 0;
    while (i < l.length && g.length < BATCH_MAX && (!g.length || n + l[i].q.length <= BATCH_CHARS)) { n += l[i].q.length; g.push(l[i++]); }
    sendBatch(g, s, t);
  }
}
let batchWon = 0; // phrases arrivées par une demande groupée (pour les mesures)
export const batchCount = () => batchWon;
function sendBatch(g, s, t) {
  const solo = x => viaGoogleRelay(x.q, s, t);
  if (g.length === 1 || (cool.get(viaGoogle5) || 0) > Date.now()) { for (const x of g) solo(x).then(x.res, x.rej); return; }
  const st = g.map(x => ({ x, done: false, err: null }));
  let over = false, alone = false;
  const ok = (o, v) => { if (!o.done && v && v.trim()) { o.done = true; o.x.res(v); return true; } return false; };
  const ko = (o, e) => { if (o.done) return; o.err = e; if (over) { o.done = true; o.x.rej(e); } };
  const each = () => { if (alone) return; alone = true; for (const o of st) if (!o.done) solo(o.x).then(v => ok(o, v) || ko(o, new Error('vide')), e => ko(o, e)); };
  const timer = setTimeout(each, batchWait());
  const t0 = Date.now();
  viaGoogle5Many(g.map(x => x.q), s, t).then(out => {
    measured(viaGoogle5, (Date.now() - t0) / 2); // une demande groupée est plus lourde : sa durée compte pour moitié
    out.forEach((v, i) => { if (ok(st[i], v)) { batchWon++; relayWon = viaGoogle5.name; } });
  }, e => {
    if (/\b(429|403)\b/.test(e?.message || '')) cool.set(viaGoogle5, Date.now() + 120000);
    else if (e?.name === 'TypeError') cool.set(viaGoogle5, Date.now() + 60000);
  }).finally(() => {
    over = true; clearTimeout(timer);
    if (!alone) each(); // échec, ou réponses vides : ces phrases repartent seules
    else for (const o of st) if (!o.done && o.err) { o.done = true; o.x.rej(o.err); }
  });
}
async function viaMyMemory(q, s, t) {
  if (q.length > 480) return null;
  const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${MM[s] || s}|${MM[t] || t}`, { signal: timeout(8000) });
  const d = await r.json();
  const out = d?.responseData?.translatedText;
  return d?.responseStatus === 200 && out && !/MYMEMORY WARNING/i.test(out) ? out : null;
}
/* Traduction sur l'appareil : celle de Chrome (ordinateur depuis Chrome 138, Android depuis Chrome 161 ; pas l'iPhone).
   Gratuite, privée (la phrase ne quitte pas l'appareil), et indépendante des adresses non officielles de Google. Elle passe
   en premier quand la paire de langues est déjà téléchargée ; une paire se télécharge pendant un geste (prepareDevice),
   comme Chrome l'exige. Coupée dans les réglages (setDevice(false)) : Google d'abord, comme avant. */
const DEV = { ...MM, 'zh-CN': 'zh', 'zh-TW': 'zh-Hant' };
const devCode = c => DEV[c] || c;
const chromeTr = new Map(), chromeSt = new Map();
let deviceOn = true;
export const setDevice = on => { deviceOn = !!on; };
async function chromeState(sl, tl) {
  const k = sl + '>' + tl, c = chromeSt.get(k);
  if (c && Date.now() - c.at < 60000) return c.st;
  let st = 'unavailable';
  try { st = await globalThis.Translator.availability({ sourceLanguage: sl, targetLanguage: tl }); } catch { /* paire inconnue */ }
  chromeSt.set(k, { st, at: Date.now() });
  return st;
}
function chromeOf(sl, tl) {
  const k = sl + '>' + tl;
  if (!chromeTr.has(k)) {
    const p = globalThis.Translator.create({ sourceLanguage: sl, targetLanguage: tl });
    chromeTr.set(k, p);
    p.catch(() => { chromeTr.delete(k); chromeSt.delete(k); });
  }
  return chromeTr.get(k);
}
// wait : combien de temps on attend l'appareil (la toute première phrase charge le modèle) avant de passer à Google
async function viaChrome(q, s, t, wait = 0) {
  const T = globalThis.Translator; if (!T || q.length > 4000) return null;
  const sl = devCode(s), tl = devCode(t);
  if (!chromeTr.has(sl + '>' + tl) && await chromeState(sl, tl) !== 'available') return null;
  const run = chromeOf(sl, tl).then(tr => tr.translate(q));
  if (!wait) return run;
  run.catch(() => {});
  return Promise.race([run, new Promise(r => setTimeout(() => r(null), wait))]);
}
const viaDevice = (q, s, t) => deviceOn ? viaChrome(q, s, t, 1200) : null;
// Pendant un geste (toucher un bouton) : télécharge une paire de langues qui manque sur l'appareil. pairs : [[de, vers], …]
// Une paire pèse des dizaines de Mo : seulement hors réseau mobile et hors économie de données, et une à la fois (un
// téléchargement occupe l'appareil : pendant un test, il ralentissait l'allègement d'une vidéo en temps réel).
export const canDownload = () => {
  const c = globalThis.navigator?.connection;
  return !c?.saveData && c?.type !== 'cellular' && !/^(slow-2g|2g|3g)$/.test(c?.effectiveType || '');
};
let dlBusy = false;
export function prepareDevice(pairs) {
  if (!deviceOn || !globalThis.Translator?.create || dlBusy || !canDownload()) return;
  for (const [from, to] of pairs || []) {
    const sl = devCode(tlOf(from)), tl = devCode(tlOf(to)), k = sl + '>' + tl;
    if (!sl || !tl || sl === tl || chromeTr.has(k)) continue;
    chromeState(sl, tl).then(st => {
      if ((st !== 'downloadable' && st !== 'downloading') || dlBusy || chromeTr.has(k)) return;
      dlBusy = true; chromeSt.delete(k);
      chromeOf(sl, tl).then(() => chromeSt.set(k, { st: 'available', at: Date.now() }), () => {}).finally(() => { dlBusy = false; });
    });
  }
}
// Notre moteur (js/mt.js), branché par l'appli, quand la langue est téléchargée sur l'appareil.
// En ligne, il double les autres (raceOwn) : Google répond en 0,1 à 0,2 s, notre moteur en 0,3 s sur un ordinateur et
// davantage sur un téléphone, et Google est meilleur vers l'anglais (mesuré, chrF : français → anglais 81 contre 69,
// espagnol → anglais 79 contre 71). Notre moteur démarre donc si les autres tardent (OWN_HEDGE) ou échouent, et la
// première réponse gagne : un réseau lent ou coupé ne fait plus attendre.
// Hors connexion, ou « Traduire seulement sur l'appareil » (strict) : lui d'abord. Démarré, il a 1,5 s pour répondre ; pas
// encore démarré (juste après l'ouverture de l'appli), 10 s pour charger ses modèles. En strict, aucune phrase ne part chez
// Google ni MyMemory ; sans langue téléchargée, pas de traduction.
let ownEngine = null, ownWarm = () => true, strict = false;
export const setOwn = (fn, warm) => { ownEngine = typeof fn === 'function' ? fn : null; ownWarm = typeof warm === 'function' ? warm : () => true; };
export const setStrict = on => { strict = !!on; };
export const isStrict = () => strict;
const viaOwn = (q, s, t) => {
  if (!ownEngine) return null;
  const run = Promise.resolve(ownEngine(q, s, t));
  if (strict) return run;
  run.catch(() => {});
  return Promise.race([run, new Promise(r => setTimeout(() => r(null), ownWarm(s, t) ? 1500 : 10000))]);
};
const ONLINE = new Set([viaGoogleBatch, viaMyMemory]);
export const translators = [viaOwn, viaDevice, viaGoogleBatch, viaMyMemory, viaChrome];
const OTHERS = translators.filter(f => f !== viaOwn);
// Sens où notre moteur égale Google (écart mesuré de 3,5 points chrF au plus) : il démarre plus tôt. Les autres sens
// (vers l'anglais, et ceux qui passent par l'anglais) : il ne sert que si internet tarde vraiment. « iw » : l'hébreu (v58).
export const OWN_GOOD = new Set(['fr>es', 'en>fr', 'es>fr', 'en>es', 'en>iw', 'fr>iw', 'iw>es']);
export const OWN_HEDGE = { good: 300, other: 800 };
const offline = () => globalThis.navigator?.onLine === false;
const viaName = f => f === viaGoogleBatch ? relayWon : f === viaDevice ? 'device' : f === viaOwn ? 'multichat' : f.name;
async function chain(list, q, s, t) {
  for (const f of list) {
    if (strict && ONLINE.has(f)) continue;
    try {
      const r = await f(q, s, t);
      if (r && r.trim()) return { r: r.trim(), via: viaName(f) };
    } catch { /* service suivant */ }
  }
  throw new Error('translate');
}
function raceOwn(q, s, t) {
  return new Promise((resolve, reject) => {
    let done = false, left = 2, own = null;
    const win = o => { if (!done) { done = true; clearTimeout(timer); resolve(o); } };
    const lose = e => { if (--left === 0 && !done) reject(e); };
    const startOwn = () => {
      if (own || done) return;
      own = Promise.resolve().then(() => ownEngine(q, s, t)).then(r => {
        if (!r || !String(r).trim()) throw new Error('own');
        win({ r: String(r).trim(), via: 'multichat' });
      });
      own.catch(lose);
    };
    const timer = setTimeout(startOwn, OWN_HEDGE[OWN_GOOD.has(s + '>' + t) ? 'good' : 'other']);
    chain(OTHERS, q, s, t).then(win, e => { startOwn(); lose(e); });
  });
}
// Chaque service seul : pour les mesures (tools/bench.mjs), pas pour l'application
export const providers = { viaGoogle, viaGoogle5, viaMyMemory, viaChrome };

// keep: false = ne pas garder la traduction (une phrase pas finie, traduite pendant qu'on parle)
// info : objet facultatif, rempli avec le service qui a répondu (via) — pour les mesures de latence
export function translate(text, from, to, { keep = true, info } = {}) {
  text = String(text || '').trim();
  const s = tlOf(from), t = tlOf(to);
  if (!text || s === t) return Promise.resolve(text);
  const k = s + '>' + t + ':' + text;
  if (mem.has(k)) { if (info) info.via = 'mem'; return mem.get(k); }
  if (disk[k]) { if (info) info.via = 'disk'; return Promise.resolve(disk[k]); }
  lastCall = Date.now();
  // les expressions toutes faites sont d'abord remplacées par leur sens (voir idioms.js)
  const q = plain(text, from);
  const p = (async () => {
    const o = ownEngine && !strict && !offline() ? await raceOwn(q, s, t) : await chain(translators, q, s, t);
    if (info) info.via = o.via;
    return o.r;
  })();
  if (!keep) return p;
  mem.set(k, p);
  p.then(r => remember(k, r), () => mem.delete(k));
  return p;
}

// Remplit la mémoire de traduction en un seul appel (phrases prêtes) : ensuite, un toucher = la traduction déjà là,
// même hors connexion. Rend le nombre de phrases ajoutées.
export async function pretranslate(list, from, to) {
  const s = tlOf(from), t = tlOf(to);
  if (s === t || typeof fetch !== 'function' || strict) return 0; // « Jamais Google » : rien n'est envoyé d'avance
  const key = x => s + '>' + t + ':' + x;
  const todo = [...new Set(list.map(x => String(x || '').trim()).filter(Boolean))].filter(x => !disk[key(x)] && !mem.has(key(x)));
  if (!todo.length) return 0;
  let out = null;
  try { out = await viaGoogle5Many(todo.map(x => plain(x, from)), s, t); } catch { return 0; }
  let n = 0;
  todo.forEach((x, i) => { const v = String(out[i] || '').trim(); if (v) { mem.set(key(x), Promise.resolve(v)); remember(key(x), v); n++; } });
  return n;
}

// Ouvre la connexion au service de traduction avant la première phrase (gagne ~0,1 à 0,3 s).
let lastCall = 0;
// Celle des deux adresses qui partira d'abord (la plus rapide ces derniers temps).
// « Jamais Google » (strict) : rien, pas même ce « ok ».
export function warm(to) {
  if (strict || Date.now() - lastCall < 45000 || typeof fetch !== 'function') return;
  const first = [...GOOGLE].sort((a, b) => speedOf(a) - speedOf(b)).find(f => !((cool.get(f) || 0) > Date.now()));
  if (!first) return;
  lastCall = Date.now();
  const t = tlOf(to || 'fr-FR'), s = t === 'en' ? 'fr' : 'en';
  const req = first === viaGoogle5
    ? fetch(`${G5}&sl=${s}&tl=${t}`, { method: 'POST', body: new URLSearchParams({ q: 'ok' }), signal: timeout(5000) })
    : fetch(`${GTX}&sl=${s}&tl=${t}&q=ok`, { signal: timeout(5000) });
  req.then(r => { if (r.status === 429 || r.status === 403) cool.set(first, Date.now() + 120000); })
    .catch(e => { if (e?.name === 'TypeError') cool.set(first, Date.now() + 60000); });
}

// Traduit une liste de phrases (pour l'interface) : chaque phrase séparément, en quelques appels.
export async function translateMany(list, from, to) {
  const s = tlOf(from), t = tlOf(to), out = [];
  const texts = list.map(x => String(x).replace(/\n/g, ' '));
  for (let i = 0; i < texts.length; i += 60) {
    const part = texts.slice(i, i + 60);
    let res;
    try { res = await viaGoogle5Many(part, s, t); } catch {
      res = (await viaGoogle(part.join('\n'), s, t)).split('\n');
      if (res.length !== part.length) throw new Error('mismatch');
    }
    out.push(...res.map(x => x.trim()));
  }
  return out;
}

/* ---------- Lecture à voix haute ---------- */
const ttsUrl = (text, lang) => `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tlOf(lang))}&q=${encodeURIComponent(text)}`;
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const ALIAS = { he: ['he', 'iw'], nb: ['nb', 'no'], fil: ['fil', 'tl'], jv: ['jv', 'jw'], yue: ['yue', 'zh-hk'] };
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
function chunks(text, max) {
  const parts = String(text).match(/[^.!?。！？\n؟]+[.!?。！？؟]*\s*/g) || [text];
  const out = []; let cur = '';
  for (let p of parts) {
    while (p.length > max) { const cut = p.lastIndexOf(' ', max) > 20 ? p.lastIndexOf(' ', max) : max; out.push(p.slice(0, cut)); p = p.slice(cut); }
    if ((cur + p).length > max && cur) { out.push(cur); cur = ''; }
    cur += p;
  }
  if (cur.trim()) out.push(cur);
  return out.map(x => x.trim()).filter(Boolean);
}
export { chunks as _chunks };

export class Speaker {
  constructor() {
    this.q = []; this.busy = false; this.rate = 1; this.onbusy = () => {}; this.voices = [];
    // preferCloud : voix en ligne d'abord (appel sur iPhone) ; synthDead : la voix du système ne démarre pas ici
    // mutes : combien de fois de suite elle n'a pas démarré (une fois peut être un démarrage lent, deux non)
    this.preferCloud = false; this.synthDead = false; this.gen = 0; this.mutes = 0; this.warm = false;
    // voix en ligne préparée d'avance : deux lecteurs de plus, débloqués au même geste que le premier (l'iPhone ne laisse
    // jouer que ceux-là) ; pre : adresse du son → lecteur qui l'a déjà chargé
    this.pool = []; this.pre = new Map();
    this.localOnly = false; // « Jamais Google » : la voix de l'appareil seulement
    // voix ressemblante : la voix de chaque personne (hauteur, débit), par clé (son id ou son @nom)
    this.profiles = new Map(); this.likeness = true;
    this.synth = globalThis.speechSynthesis || null;
    if (this.synth) {
      const load = () => { this.voices = this.synth.getVoices() || []; };
      load(); this.synth.addEventListener?.('voiceschanged', load);
    }
  }
  // À appeler pendant un geste (clic) : iPhone et Chrome n'autorisent le son qu'après une action.
  unlock() {
    try { if (this.synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; this.synth.speak(u); } } catch { /* rien */ }
    try {
      this.audio = this.audio || new Audio();
      this.audio.src = SILENT_WAV; this.audio._url = '';
      this.audio.play().catch(() => {});
      for (let i = 0; i < 2; i++) {
        const a = this.pool[i] || (this.pool[i] = new Audio());
        if (a._ok || a._busy) continue;
        a.src = SILENT_WAV; a._url = '';
        a.play().then(() => { a._ok = true; }, () => {});
      }
    } catch { /* rien */ }
  }
  // Cette phrase sera-t-elle lue par la voix en ligne ? (téléphone sans voix pour cette langue, iPhone en appel…)
  willCloud(lang, key, cloud = false) { return !this.localOnly && !!(cloud || this.preferCloud || !this.tune(lang, key).v); }
  // Prépare le son en ligne d'une phrase pas encore lue : quand vient son tour, il démarre sans attendre le réseau.
  // Rend vrai si un lecteur s'en charge (ou s'en chargeait déjà).
  prefetch(text, lang, key = '', { cloud = false } = {}) {
    try {
      if (!text || typeof Audio === 'undefined' || !this.willCloud(lang, key, cloud)) return false;
      const first = chunks(text, 180)[0]; if (!first) return false;
      const url = ttsUrl(first, lang);
      if (this.pre.has(url)) return true;
      const held = new Set(this.pre.values());
      const a = this.pool.find(x => x._ok && !x._busy && !held.has(x));
      if (!a) return false;
      a.preload = 'auto'; a.src = url; a._url = url;
      try { a.load(); } catch { /* rien */ }
      this.pre.set(url, a);
      return true;
    } catch { return false; }
  }
  setProfile(key, vf) {
    const v = cleanVf(vf);
    if (key && v) this.profiles.set(String(key), v); else if (key) this.profiles.delete(String(key));
  }
  // une clé qui commence par « ! » (un essai) garde sa voix même si la voix ressemblante est coupée
  profileOf(key) { key = String(key); return this.likeness || key[0] === '!' ? this.profiles.get(key) || null : null; }
  // la voix du téléphone pour cette langue : la meilleure, et si on connaît la voix de la personne,
  // une voix d'homme pour une voix grave, de femme pour une voix aiguë
  voiceFor(lang, key = '', vf = null) {
    if (!this.voices.length) return null;
    const lc = lang.toLowerCase(), base = lc.split('-')[0], names = ALIAS[base] || [base];
    const norm = v => v.lang.replace('_', '-').toLowerCase();
    let vs = this.voices.filter(v => norm(v) === lc || (base === 'yue' && norm(v) === 'zh-hk'));
    if (!vs.length) vs = this.voices.filter(v => names.some(n => norm(v) === n || norm(v).startsWith(n + '-')));
    if (!vs.length) return null;
    const want = wantGender(vf);
    const sex = v => { if (!want) return 0; const g = genderOf(v); return g === want ? 3 : g ? -3 : 0; };
    const score = v => (/natural|neural|online|premium|enhanced/i.test(v.name) ? 2 : 0) + (/google/i.test(v.name) ? 1 : 0) - oddVoice(v) + sex(v);
    const best = Math.max(...vs.map(score));
    const top = vs.filter(v => score(v) === best);
    return top[hash(key) % top.length];
  }
  // cloud : la voix en ligne d'abord (sur téléphone, la voix du système peut se taire : bouton silence de
  // l'iPhone, vidéo qui joue, moteur Android trop lent) ; celle du système reste en secours
  // onstart : appelé une fois, quand le son démarre vraiment (mesure de latence)
  say(text, lang, key, { cloud = false, onstart } = {}) {
    return new Promise(res => { this.q.push({ text, lang, key, cloud, res, onstart }); this._next(); });
  }
  get pending() { return this.busy || this.q.length > 0; }
  stop() {
    this.gen++; // une phrase longue en cours ne lit pas ses morceaux suivants
    const q = this.q; this.q = [];
    q.forEach(i => i.res());
    try { this.synth?.cancel(); } catch { /* rien */ }
    try { this.audio?.pause(); } catch { /* rien */ }
    try { this.cur?.pause(); } catch { /* rien */ }
    this.pre.clear(); // ce qui était préparé ne sera plus lu
    this._abort?.();
  }
  async _next() {
    if (this.busy) return;
    const it = this.q.shift();
    if (!it) { this.onbusy(false); return; }
    this.busy = true; this.onbusy(true);
    try { await this._speak(it); } catch { /* on passe */ }
    it.res(); this.busy = false;
    this._next();
  }
  // comment lire les phrases de cette personne : quelle voix, quelle hauteur, quelle vitesse
  tune(lang, key, force = null) {
    const vf = this.profileOf(key), v = force || (this.synthDead ? null : this.voiceFor(lang, key, vf));
    const sh = shapeFor(vf, v ? genderOf(v) : '');
    // sans profil : même voix pour deux personnes ? une hauteur différente pour les distinguer
    return { v, vf, pitch: sh ? sh.pitch : 0.92 + (hash(key) % 4) * 0.05, rk: sh ? sh.rate : 1, shift: cloudShift(vf) };
  }
  async _speak({ text, lang, key, cloud, onstart }) {
    const k = this.tune(lang, key), v = k.v, g = this.gen;
    let fired = false;
    k.onstart = () => { if (!fired) { fired = true; try { onstart?.(); } catch { /* rien */ } } };
    for (const c of chunks(text, 180)) {
      if (g !== this.gen) return;
      if (this.localOnly) { const w = v || this.voiceFor(lang, key, k.vf); if (w) await this._utter(c, w, lang, k); continue; }
      if (v && !this.preferCloud && !cloud) {
        if (await this._utter(c, v, lang, k) === 'mute' && g === this.gen) await this._cloud(c, lang, k);
      } else if (await this._cloud(c, lang, k) === 'fail' && g === this.gen) {
        // pas de voix en ligne : celle du système, même si elle a paru muette une fois
        const w = v || this.voiceFor(lang, key, k.vf);
        if (w) await this._utter(c, w, lang, w === v ? k : { ...this.tune(lang, key, w), onstart: k.onstart });
      }
    }
  }
  // rend 'mute' si la voix du système n'a jamais démarré (certains téléphones) : on passe alors à la voix en ligne
  _utter(text, voice, lang, { pitch = 1, rk = 1, onstart } = {}) {
    return new Promise(res => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = voice.lang || lang; u.rate = Math.min(2, this.rate * rk); u.pitch = pitch;
      let done = false, started = false;
      const end = r => {
        if (done) return;
        done = true; clearTimeout(t); clearTimeout(w); this._abort = null;
        if (r === 'mute' && ++this.mutes >= 2) this.synthDead = true;
        res(r);
      };
      const t = setTimeout(end, 4000 + text.length * 110 / u.rate);
      // la toute première phrase peut mettre du temps (le moteur du téléphone se réveille)
      const w = setTimeout(() => {
        if (started || this.synth.speaking) return;
        try { this.synth.cancel(); } catch { /* rien */ }
        end('mute');
      }, this.warm ? 2500 : 4000);
      this._abort = end;
      u.onstart = () => { started = true; this.warm = true; this.mutes = 0; onstart?.(); };
      u.onend = () => end();
      // une erreur avant d'avoir parlé (voix indisponible…) : on passe à la voix en ligne ; arrêtée par nous : rien
      u.onerror = e => end(!started && !/cancel|interrupt/i.test(e?.error || '') ? 'mute' : undefined);
      this.synth.speak(u);
    });
  }
  // rend 'fail' si le son en ligne n'a pas pu être joué (hors ligne, refusé)
  // une seule voix par langue : pour une voix grave, on la ralentit sans garder la hauteur (elle devient plus grave)
  _cloud(text, lang, { rk = 1, shift = 1, onstart } = {}) {
    return new Promise(res => {
      const url = ttsUrl(text, lang);
      // déjà préparé par un autre lecteur ? il part tout de suite ; sinon, le lecteur habituel
      let a = this.pre.get(url);
      if (a) this.pre.delete(url); else a = this.audio || (this.audio = new Audio());
      a._busy = true; this.cur = a;
      let done = false, played = false;
      const end = r => { if (!done) { done = true; clearTimeout(t); a._busy = false; a.onended = a.onerror = a.onplaying = null; this._abort = null; res(r); } };
      // jamais commencé (réseau trop lent, son refusé) : comme un échec, la voix du système prend le relais
      const t = setTimeout(() => { if (!played) try { a.pause(); } catch { /* rien */ } end(played ? undefined : 'fail'); }, 5000 + text.length * 120);
      this._abort = end;
      a.onplaying = () => { played = true; onstart?.(); };
      a.onended = () => end(); a.onerror = () => end('fail');
      if (a._url !== url) { a.src = url; a._url = url; }
      const keep = shift === 1;
      try { a.preservesPitch = keep; a.mozPreservesPitch = keep; a.webkitPreservesPitch = keep; } catch { /* rien */ }
      a.playbackRate = Math.min(2, Math.max(0.5, this.rate * rk * shift));
      a.play().catch(() => end('fail'));
    });
  }
}

/* ---------- Reconnaissance vocale ---------- */
const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const canListen = !!SR;
const MOBILE = /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || '');

/* Découpage en « unités » pour savoir ce qui a déjà été envoyé : des mots, ou des caractères
   pour les langues écrites sans espace (japonais, chinois, thaï…). La ponctuation ne compte pas. */
const CHAR_LANGS = new Set(['ja', 'zh', 'yue', 'th', 'lo', 'km', 'my']);
const unitRe = lang => (CHAR_LANGS.has(BASE_OF(lang)) ? /[\p{L}\p{N}]/gu : /[^\s]*[\p{L}\p{N}][^\s]*/gu);
export function countUnits(txt, lang) { return (String(txt).match(unitRe(lang)) || []).length; }
export function dropUnits(txt, n, lang) {
  txt = String(txt);
  if (n <= 0) return txt.trim();
  const re = unitRe(lang); let k = 0, m;
  while ((m = re.exec(txt))) { if (++k === n) return txt.slice(m.index + m[0].length).replace(/^[\s\p{P}]+/u, '').trim(); }
  return '';
}

export class Listener {
  // commitMs : si le texte provisoire ne bouge plus pendant ce temps, on l'envoie sans attendre que le
  // navigateur décide que la phrase est finie (il attend souvent 1 à 2 s de silence).
  // steadyMs : plus tôt encore, on prévient (onSteady) pour que les autres préparent la traduction.
  // persist : ne jamais abandonner (appel, salon) : sur certains téléphones, un simple silence coupe la
  // reconnaissance au bout d'une seconde ; on espace alors les essais au lieu de s'arrêter pour de bon.
  // Une phrase longue part encore plus tôt (longMs) : on parle par morceaux de pensée, l'autre entend le début
  // pendant qu'on continue.
  constructor({ lang, onPartial, onFinal, onSteady, onState, onError, commitMs = 600, steadyMs = 250, longMs = 450, persist = false } = {}) {
    const nop = () => {};
    Object.assign(this, { lang, commitMs, steadyMs, longMs, persist, onPartial: onPartial || nop, onFinal: onFinal || nop, onSteady: onSteady || nop, onState: onState || nop, onError: onError || nop });
    this.want = false; this.paused = false; this.rec = null; this.fails = 0; this.last = { text: '', at: 0 }; this.shown = '';
  }
  get state() { return !this.want ? 'off' : this.paused ? 'paused' : 'listening'; }
  start() { if (!SR) return this.onError('unsupported'); this.want = true; this.paused = false; this.fails = 0; this._go(); this.onState(this.state); }
  stop() { this.want = false; this._halt(); this.onState(this.state); }
  // envoie tout de suite le texte provisoire (fin d'un enregistrement)
  flush() { if (this.rec) this._commit(this.rec); }
  pause() { if (this.paused) return; this.paused = true; this._halt(); this.onState(this.state); }
  resume() { if (!this.paused) return; this.paused = false; if (this.want) this._go(); this.onState(this.state); }
  _go() {
    if (this.rec || !this.want || this.paused) return;
    const r = new SR();
    r.lang = this.lang; r.continuous = !MOBILE; r.interimResults = true; r.maxAlternatives = 1;
    r._sent = new Map(); // n° de résultat → unités déjà envoyées
    r._cur = new Map();  // n° de résultat → texte provisoire
    r.onresult = e => {
      if (this.rec !== r && !this.flushing?.has(r)) return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i], txt = (res[0]?.transcript || '').trim();
        if (res.isFinal) {
          r._cur.delete(i);
          const rest = dropUnits(txt, r._sent.get(i) || 0, this.lang);
          r._sent.set(i, Infinity);
          if (rest) this._final(rest);
        } else r._cur.set(i, txt);
      }
      for (const i of r._cur.keys()) if (i >= e.results.length) r._cur.delete(i);
      this._show(r);
    };
    r.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (['not-allowed', 'service-not-allowed', 'language-not-supported', 'audio-capture'].includes(e.error)) this.want = false;
      this.onError(e.error);
    };
    r.onend = () => {
      this.flushing?.delete(r);
      if (this.rec !== r) return;
      this.rec = null; this._clear();
      if (this.want && !this.paused) {
        this.fails = Date.now() - this.started < 1200 ? this.fails + 1 : 0;
        if (this.fails > 6 && !this.persist) { this.want = false; this.onError('restart'); this.onState(this.state); return; }
        if (this.fails === 7) this.onError('restart'); // une fois par série : l'appli décide quoi en dire
        setTimeout(() => this._go(), this.fails > 6 ? Math.min(4000, 400 * (this.fails - 5)) : this.fails ? 500 : 80);
      } else this.onState(this.state);
    };
    this.rec = r; this.started = Date.now();
    try { r.start(); } catch { this.rec = null; setTimeout(() => this._go(), 400); }
  }
  // Texte provisoire, sans ce qui est déjà parti.
  _pending(r) {
    return [...r._cur].sort((a, b) => a[0] - b[0])
      .map(([i, txt]) => dropUnits(txt, r._sent.get(i) || 0, this.lang)).filter(Boolean).join(' ').trim();
  }
  _show(r) {
    const txt = this._pending(r);
    this.onPartial(txt);
    if (txt === this.shown) return; // rien de neuf : les minuteurs continuent
    this.shown = txt; this._clear();
    if (!txt || !this.commitMs || this.rec !== r) return;
    this.tSteady = setTimeout(() => { if (this.rec === r && this.shown === txt) this.onSteady(txt); }, this.steadyMs);
    const wait = countUnits(txt, this.lang) >= (CHAR_LANGS.has(BASE_OF(this.lang)) ? 20 : 10) ? Math.min(this.longMs, this.commitMs) : this.commitMs;
    this.tCommit = setTimeout(() => this._commit(r), wait);
  }
  _commit(r) {
    if (this.rec !== r) return;
    const txt = this._pending(r);
    for (const [i, t] of r._cur) r._sent.set(i, Math.max(r._sent.get(i) || 0, countUnits(t, this.lang)));
    this.shown = '';
    if (txt) { this._final(txt); this.onPartial(''); }
  }
  _clear() { clearTimeout(this.tSteady); clearTimeout(this.tCommit); }
  _final(txt) {
    if (!txt) return;
    const now = Date.now();
    if (txt === this.last.text && now - this.last.at < 2500) return; // doublon (Android)
    this.last = { text: txt, at: now };
    this.onFinal(txt);
  }
  // stop() et non abort() : la fin de phrase déjà dite est quand même transcrite.
  _halt() {
    const r = this.rec; this.rec = null; this._clear(); this.shown = '';
    if (!r) return;
    (this.flushing ||= new Set()).add(r);
    setTimeout(() => this.flushing?.delete(r), 3000);
    try { r.stop(); } catch { /* déjà arrêté */ }
  }
}

/* ---------- Rattraper le retard ---------- */
// Quand les phrases s'accumulent (plusieurs personnes parlent, ou le service de traduction a ralenti), lire tout dans
// l'ordre ferait entendre du passé. D'abord la voix accélère (1,3 puis 1,45 au plus : encore compréhensible) ; au-delà
// de 14 s de retard avec au moins 3 phrases derrière, la plus ancienne n'est plus lue : elle reste écrite, traduite.
// ageMs : depuis quand la phrase est arrivée ; queue : combien de phrases attendent leur tour (celle-ci comprise).
export const CATCHUP = { slowMs: 6000, fastMs: 9000, skipMs: 14000, skipQueue: 3 };
export function catchUp(ageMs, queue, baseRate = 1) {
  if (ageMs > CATCHUP.skipMs && queue >= CATCHUP.skipQueue) return { skip: true, rate: baseRate };
  let k = queue > 2 ? 1.25 : queue > 1 ? 1.12 : 1;
  if (ageMs > CATCHUP.fastMs) k = Math.max(k, 1.45); else if (ageMs > CATCHUP.slowMs) k = Math.max(k, 1.3);
  return { skip: false, rate: Math.min(2, baseRate * k) };
}

// La file de lecture : les phrases arrivées sont lues une par une, dans l'ordre.
//   play(item, texte) lit une phrase (ou la saute : elle reste écrite) ;
//   idle() est appelé quand la file est vide, après la dernière phrase QUOI QU'IL LUI SOIT ARRIVÉ (lue, sautée, ou
//   traduction ratée) : c'est là qu'on rend ce que les phrases d'avant ont gardé (micro coupé, volume de la vidéo
//   baissé). Une phrase qui n'était pas la dernière ne le rend pas ; si la dernière était sautée et ne le rendait
//   pas non plus, le micro restait coupé pour de bon.
//   reset() : nouvelle conversation (autre personne) ; les phrases de l'ancienne ne sont plus lues et ne comptent plus
//   (sinon elles auraient retiré des places à la file de la nouvelle : file négative).
// queue : phrases qui attendent leur tour, celle qui passe comprise (c'est ce que veut catchUp).
export class Turns {
  constructor({ play, idle } = {}) {
    this.play = play || (() => {}); this.idle = idle || (() => {});
    this.queue = 0; this.gen = 0; this.chain = Promise.resolve();
  }
  add(text, item) {
    const g = this.gen; this.queue++;
    Promise.resolve(text).catch(() => {}); // le refus est traité plus bas, quand son tour vient : pas d'alerte « non gérée » en attendant
    this.chain = this.chain
      .then(() => text)
      .then(out => g === this.gen ? this.play(item, out) : undefined, () => {})
      .catch(e => { console.error(e); }) // une phrase qui plante ne doit pas faire perdre la suivante
      .finally(() => {
        if (g !== this.gen) return;
        this.queue--;
        if (!this.queue) Promise.resolve().then(() => this.idle()).catch(() => {});
      });
  }
  reset() { this.gen++; this.queue = 0; this.chain = Promise.resolve(); }
}
