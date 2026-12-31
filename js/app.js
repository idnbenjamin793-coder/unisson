// Multichat — l'application.
import { Bus, Room, normRoom, rid } from './net.js';
import { LANGS, LANG, validLang, guessLang, langLabel, translate, Speaker, Listener, canListen, isRtl, tlOf, polish, warm, catchUp, Turns, setDevice, prepareDevice, pretranslate } from './voice.js';
import { qrSvg } from './qr.js';
import { pinRecord, pinCheck, waitFor, canBio, bioCreate, bioCheck, PIN_OK, LOCK_AFTER } from './lock.js';
import { OwnListener, asrReady, installAsr, removeAsr, ASR } from './asr.js';
import { setOwn, setStrict, canDownload } from './voice.js';
import { makeDrafts, DRAFT_MAX } from './drafts.js';
import { packsFor, modelsFor, packReady, isInstalled, install as mtInstall, remove as mtRemove, translateOwn, warmOwn, isWarm, warmLast, route as mtRoute, mbFor } from './mt.js';
import { t, setUiLang, uiLang, isAutoUi } from './i18n.js';
import { PEOPLE, POSTS as DEMO_POSTS, STORIES, EXPLORE, PUBLIC_ROOMS, SCRIPTS, THREADS, REACT } from './data.js';
import { idb, keyDb, draftDb, mediaURL, saveMedia, recorder, canRecord, shrinkImage, videoInfo, fmtDur, openCam, stopStream, canShrink, shrinkVideo, soundClip, SILENT } from './media.js';
import { FxCam, COLORS as FXC, FACES, EMOJIS, gradeImage } from './fx.js';
import { Matcher, SID } from './match.js';
import { newDoor, newRoomKey, isDoor, fmtDoor, Door, Gate, RKEY } from './door.js';
import { newSeed, toWords, fromWords, seedKeys, sealSeed, openSeed } from './seed.js';
import { ADMINS, ADMIN_CANDIDATES, adminCode, okAdmin, emptyBans, signBans, verifyBans, mergeBans, isBanned } from './admin.js';
import { matches } from './search.js';
import { Board, findAccount, chunksOf, MAX_MEDIA, DM_DAYS, STORY_MS, cleanHl, HL_LEN, DM_FIELDS, MAX_CLOSE, MAX_FANS, newStoryKey, SOUND_MS, mayOp, holdOp, takeOp, MAX_PINNED, cleanOpts, REACTS, TTLS, okGav, FILE_MT, cleanFn } from './board.js';
import { Peer, canCall } from './rtc.js';
import { voiceMeter, mergeVf, describeVf, cleanVf } from './timbre.js';
import { canAuto, autoReady, transcribe } from './stt.js';
import { decodeEmb, topicsOf, newTaste, learn, rank, dwell, W as TW } from './taste.js';
import { TOPICS, DEMO_EMB } from './topics.js';
import { seePost, canSee, saveData } from './see.js';
import * as M from './metrics.js';
// Console : unMetrics.on() puis parler/écouter ; unMetrics.summary() (médiane, p95) ; unMetrics.dump() (export JSON)
globalThis.unMetrics = { on: () => M.setOn(true), off: () => M.setOn(false), summary: () => M.summary(), dump: M.dump, clear: M.clear };

/* ---------- Outils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sameLang = (a, b) => tlOf(a) === tlOf(b);
const ll = (code, inline) => langLabel(code, uiLang(), inline);
const lc = code => String(code).split('-')[0].toUpperCase();
const fmtN = n => new Intl.NumberFormat(uiLang(), n >= 10000 ? { notation: 'compact' } : {}).format(n);
// « il y a 2 h », « hier », « il y a 3 semaines » ; une horloge en avance ne donne pas « dans 2 min »
function ago(ts, style = 'long') {
  const s = Math.max(0, (Date.now() - ts) / 1000), f = new Intl.RelativeTimeFormat(uiLang(), { numeric: 'auto', style });
  const [n, u] = s < 60 ? [0, 'second'] : s < 3600 ? [s / 60, 'minute'] : s < 86400 ? [s / 3600, 'hour']
    : s < 604800 ? [s / 86400, 'day'] : s < 2629800 ? [s / 604800, 'week'] : [s / 2629800, 'month'];
  return f.format(-Math.round(n), u).replace(/\s*\(\d+\)/, ''); // hébreu : « לפני שעתיים (2) »
}
const agoShort = ts => ago(ts, 'short');
const today = () => { try { return new Intl.DateTimeFormat(uiLang(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()); } catch { return ''; } };
const app = $('#app'), layer = $('#layer');

const I = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/>',
  moon: '<path d="M20 14.2A8.3 8.3 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2z"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  chat: '<path d="M21 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.3-4.8A8.5 8.5 0 1 1 21 12z"/>',
  plus: '<rect x="3" y="3" width="18" height="18" rx="5.5"/><path d="M12 8v8M8 12h8"/>',
  heart: '<path d="M12 20.5s-7.5-4.6-9.3-9.4A5.1 5.1 0 0 1 12 7.2a5.1 5.1 0 0 1 9.3 3.9c-1.8 4.8-9.3 9.4-9.3 9.4z"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2.2H4.4z"/><path d="M10 21.2h4"/>',
  send: '<path d="M21.5 2.5 10.6 13.4M21.5 2.5 14.6 21.5l-4-8.1-8.1-4z"/>',
  bookmark: '<path d="M6 3.5h12v17l-6-4.2-6 4.2z"/>',
  reply: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  up: '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  volume: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9.5 5 5M22 9.5l-5 5"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7.5 14h9"/>',
  phone: '<path d="M5 3h3.5l2 5-2.5 1.6a11 11 0 0 0 6.4 6.4L16 13.5l5 2V19a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  waves: '<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6 6 0 0 1 3.5 6"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/>',
  translate: '<path d="M3.5 5.5h9M8 3.5v2M5.5 5.5c.5 3.5 3 6.5 6.5 8M10.5 5.5c-.8 3.6-3.4 6.8-7 8.5M12.5 21l4-10 4 10M13.8 17.8h5.4"/>',
  video: '<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.8"/>',
  flip: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/>',
  micoff: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 11.5 5.4M12 18v3M3 3l18 18"/>',
  camoff: '<path d="M15.5 10.5 21.5 7v10l-6-3.5M3 3l18 18M8.5 6h4a3 3 0 0 1 3 3v4M15.5 18H5.5a3 3 0 0 1-3-3V9a3 3 0 0 1 2-2.8"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  next: '<path d="M5 5.5 14 12l-9 6.5zM18.5 5v14"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
  sparkle: '<path d="M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  play: '<path d="M7.5 5v14l11-7z"/>',
  pin: '<path d="M9.5 3.5h5l-.8 5.3 3.8 3.7h-11l3.8-3.7z"/><path d="M12 12.5v8"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  star: '<path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 10v3.5l2.5 2M9.5 2.5h5M18.5 6.5l1.5-1.5"/>',
  screen: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  poll: '<path d="M4.5 20.5h15"/><rect x="5.5" y="11" width="3" height="6.5" rx=".8"/><rect x="10.5" y="5" width="3" height="12.5" rx=".8"/><rect x="15.5" y="8.5" width="3" height="9" rx=".8"/>',
  draft: '<path d="M5 4.5h9l5 5v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-14a1 1 0 0 1 1-1z"/><path d="M13.5 4.5v5h5M8 14h8M8 17.5h5"/>',
  hangup: '<path d="M3 14.5c5-4.7 13-4.7 18 0l-2.4 2.6-3.6-1.8v-2.5a12 12 0 0 0-6 0v2.5L5.4 17.1z"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  once: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="40 4"/><path d="M10.5 9.5 12.5 8v8"/>',
  clip: '<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8.2 8.2a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4"/>',
  file: '<path d="M6 3.5h8l4.5 4.5v12a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5v-16a.5.5 0 0 1 .5-.5z"/><path d="M13.5 3.5v5h5"/>',
  archive: '<rect x="3.5" y="4.5" width="17" height="4.5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  finger: '<path d="M8 20c1.5-2 2-4.5 2-7a2 2 0 0 1 4 0c0 3-.6 5.8-2 8M5.5 17c.8-1.5 1.2-3 1.2-4.5a5.3 5.3 0 0 1 10.6 0c0 1.2-.1 2.4-.4 3.5M4 9.5A8.5 8.5 0 0 1 20 10"/>',
  exportf: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>',
  shuffle: '<path d="M3 7h3.5c4 0 5.5 10 10 10H21M3 17h3.5c1.6 0 2.7-1.6 3.6-3.6M13.9 9.6C14.8 8.1 15.6 7 17 7h4M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>',
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>`;
// la marque : « multichat » en caractères d'imprimerie, « chat » en italique, un point vermillon
const WM = '<span class="wm" dir="ltr" translate="no">multi<em>chat</em></span>';
// Le logo : deux guillemets qui se répondent (ivoire = mes mots, or = leur traduction) sur bleu nuit, comme l'icône de
// l'appli sur l'écran d'accueil ou le bureau. Le même dessin que icon.svg (le fond reste sombre, même en mode jour).
const QUOTE = 'M260 192C261.3 276.5 216.4 328 149.1 346.4C132 351.1 122.7 326.6 138.6 318.7C174.2 300.9 196.6 279.8 195.3 255.4Z';
const LOGO = `<svg class="logo" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="116" fill="#10162A"/><circle cx="194" cy="192" r="66" fill="#F6F1E7"/><path d="${QUOTE}" fill="#F6F1E7"/><g transform="rotate(180 256 256)"><circle cx="194" cy="192" r="66" fill="#E6B26C"/><path d="${QUOTE}" fill="#E6B26C"/></g></svg>`;
// nom d'utilisateur refusé : on dit pourquoi, dans la langue de la personne
function userBad(f, key) {
  f.user.setCustomValidity(t(key)); f.user.reportValidity();
  f.user.addEventListener('input', () => f.user.setCustomValidity(''), { once: true });
}
const GREET = {
  fr: 'Salut, ça va ?', en: 'Hi, how are you?', es: 'Hola, ¿qué tal?', pt: 'Oi, tudo bem?', de: 'Hallo, wie geht’s?', it: 'Ciao, come va?',
  ja: 'こんにちは、元気？', zh: '你好，最近好吗？', ko: '안녕, 잘 지내?', ar: 'مرحبا، كيف حالك؟', he: 'היי, מה שלומך?', hi: 'नमस्ते, कैसे हो?',
  ru: 'Привет, как дела?', tr: 'Merhaba, nasılsın?', nl: 'Hoi, hoe gaat het?', pl: 'Cześć, jak się masz?', uk: 'Привіт, як справи?',
};
const greet = code => GREET[LANG[code]?.base] || null;
const COLORS = ['#3F50A8', '#1F6F72', '#6D5490', '#8E4C6B', '#3C6A94', '#8C6A3E'];

/* ---------- État (sur l'appareil) ---------- */
const KEY = 'un.v1';
const DEF = { device: true, voice: true, likeVoice: true, rate: 1, mode: 'hands', orig: true, feedTr: true, headset: false, meetOther: false, meetBlur: false, receipts: true, feed: 'for', see: true, theme: 'auto', pal: 'blue' };
const S = (() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { saved = {}; }
  return { me: null, likes: {}, saved: {}, follows: {}, comments: {}, threads: {}, tidx: {}, recent: [], seen: {}, blocked: {}, reports: [], meetOk: 0, contacts: {}, unread: {}, stories: [], seenSt: {}, stLiked: {}, readIn: {}, readOut: {}, dmOps: {}, words: [], groups: {}, gthreads: {}, gvotes: {}, greacts: {}, dreacts: {}, gOps: {}, gleft: {}, ttl: {}, pins: {}, stars: [], ment: {}, arch: {}, cpin: {}, wall: {}, cdraft: {}, gjreq: {}, gjsent: {}, close: {}, taste: null, seenP: {}, poll: {}, rooms: {}, asked: {}, ...saved, set: { ...DEF, ...(saved.set || {}) } };
})();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('⚠'); } }


// Contenu de démonstration (comptes, publications, stories, conversations, personnes simulées) : caché pour les vrais
// utilisateurs, qui ne doivent pas le prendre pour de vraies personnes. Visible seulement si on l'allume sur un appareil
// (localStorage « un.demo » = « 1 ») : tests et présentations. Les noms des démos restent réservés (personne ne les prend).
const DEMO = (() => { try { return localStorage.getItem('un.demo') === '1'; } catch { return false; } })();
const demoU = u => DEMO && !!PEOPLE[u];
// Démos coupées : ce qui en restait sur l'appareil (conversations de démo, abonnements à des démos) s'en va
if (!DEMO) { let ch = 0; for (const u of Object.keys(PEOPLE)) for (const k of ['threads', 'follows', 'unread', 'seen']) if (S[k]?.[u] !== undefined) { delete S[k][u]; ch = 1; } if (ch) save(); }
const H = 3600e3, T0 = Date.now();
const KEYS12 = Object.keys(PEOPLE);
const POSTS = !DEMO ? [] : DEMO_POSTS.map(p => ({ ...p, lang: PEOPLE[p.by].lang, ts: T0 - p.ago }));
const EXTRA = !DEMO ? [] : EXPLORE.map((img, i) => ({ id: 'e' + i, by: KEYS12[(i * 5) % 12], img, text: '', lang: PEOPLE[KEYS12[(i * 5) % 12]].lang, ts: T0 - (90 + i * 13) * H, likes: 310 + i * 57, comments: [] }));
let MY = [];
// Publications des autres comptes, arrivées par l'espace partagé (js/board.js), et les personnes vues là-bas
const NET = new Map(), NETP = new Map();
const isBlocked = id => !!S.blocked[id];
const netList = () => [...NET.values()].filter(p => !isBlocked(p.by)).sort((a, b) => b.ts - a.ts);
const findPost = id => MY.find(p => p.id === id) || NET.get(id) || POSTS.find(p => p.id === id) || EXTRA.find(p => p.id === id);
function allComments(p) {
  const demo = (p.comments || []).map(([by, text]) => ({ by, text, lang: PEOPLE[by]?.lang }));
  const mine = S.comments[p.id] || [], ids = new Set(mine.map(c => c.id));
  const net = [...(board.comments.get(p.id)?.values() || [])].filter(c => !ids.has(c.id) && c.uid !== S.me?.id);
  return [...demo, ...[...mine, ...net].sort((a, b) => (a.ts || 0) - (b.ts || 0))].filter(c => !isBlocked(c.by));
}
const meP = () => ({ ...S.me });
function person(user) {
  if (S.me && user === S.me.user) return meP();
  const p = PEOPLE[user];
  if (p) return { ...p, user };
  const n = NETP.get(user) || S.contacts[user];
  return n ? { ...n, user, net: true } : { name: user, user, lang: 'en-US', color: '#888888' };
}

/* ---------- Voix, réseau ---------- */
const speaker = new Speaker();
const bus = new Bus();
setDevice(S.set.device !== false); // traduction sur l'appareil (Chrome) d'abord, quand la paire de langues y est
// notre moteur (js/mt.js) : en premier pour les langues téléchargées ; « seulement sur l'appareil » : rien ne part sur internet
setOwn(translateOwn, isWarm); setStrict(!!S.set.mtStrict); speaker.localOnly = !!S.set.mtStrict;
setTimeout(() => drRefresh(), 1500); // combien de brouillons (la rangée du profil)
if (!navigator.connection?.saveData) setTimeout(() => warmLast(), 3000); // notre moteur démarre en arrière-plan (langue déjà téléchargée)
// Notre reconnaissance de la voix (js/asr.js) : activée et son modèle téléchargé, le Direct, les appels et le Face à face
// l'utilisent à la place de celle du navigateur (la voix ne part plus sur internet) ; elle marche aussi sans celle du navigateur.
const ownAsrOn = () => !!S.set?.ownAsr && asrReady(S.set.asrKind || 'fast');
const canHear = () => canListen || ownAsrOn();
// Ce qui est téléchargé (modèles de nos moteurs, des centaines de Mo) ne doit pas être effacé par le navigateur : Safari efface
// les données d'un site qu'on n'a pas ouvert depuis 7 jours, et tout navigateur peut effacer quand la place manque. On demande
// au navigateur de les garder (pendant le toucher « Télécharger » : Safari et Chrome tiennent compte du geste).
const keepStorage = () => { try { navigator.storage?.persist?.().catch(() => {}); } catch { /* ancien navigateur */ } };
const makeListener = o => ownAsrOn() ? new OwnListener({ ...o, kind: S.set.asrKind || 'fast' }) : new Listener(o);
// Téléphone : l'appli revient au premier plan, ou le réseau revient (wifi ↔ 4G) : les relais sont vérifiés tout de suite
// (avant : jusqu'à 30 s d'attente, et une connexion morte pouvait passer pour ouverte), et l'écran reste allumé si une
// conversation est en cours.
const backOn = () => { if (document.hidden) return; bus.wake(); awake(); };
document.addEventListener('visibilitychange', backOn);
addEventListener('online', backOn); addEventListener('pageshow', backOn); addEventListener('focus', backOn);
// Pendant le Direct ou un appel, l'écran du téléphone ne s'éteint pas : en veille, le micro et la voix s'arrêtent.
// Le navigateur rend ce verrou quand la page passe derrière ; il est repris au retour (backOn).
let WL = null, wlBusy = false;
async function awake() {
  const want = !!(R || CALL) && !document.hidden;
  if (wlBusy || !navigator.wakeLock || want === !!WL) return;
  wlBusy = true;
  try {
    if (want) { const w = await navigator.wakeLock.request('screen'); WL = w; w.addEventListener?.('release', () => { if (WL === w) WL = null; }); }
    else { const w = WL; WL = null; await w?.release(); }
  } catch { WL = null; } finally { wlBusy = false; }
  if (want !== (!!(R || CALL) && !document.hidden)) awake(); // ça a changé pendant la demande
}

/* ---------- Voix ressemblante (js/timbre.js) ---------- */
// Chaque personne a un profil de voix { f0 : hauteur en Hz, sr : syllabes par seconde }. Ses phrases traduites
// sont lues par la voix du téléphone la plus proche (homme ou femme), réglée à sa hauteur et à son débit.
speaker.likeness = S.set.likeVoice !== false;
for (const [u, p] of Object.entries(PEOPLE)) if (p.vf) { speaker.setProfile(u, p.vf); speaker.setProfile('demo-' + u, p.vf); }
const myVf = () => cleanVf(S.me?.vf) || undefined;
// ma voix : pour mes propres publications (lues à quelqu'un d'autre sur cet appareil) et l'essai
function myVoice() { if (S.me) { speaker.setProfile(S.me.user, S.me.vf); speaker.setProfile(S.me.id, S.me.vf); } }
// une nouvelle mesure de ma voix : gardée, et envoyée aux personnes avec qui je parle
function setMyVf(v, { merge = false } = {}) {
  if (!S.me || !v) return;
  S.me.vf = merge ? mergeVf(S.me.vf, v) : v;
  save(); myVoice();
  R?.room?.hello?.(false); CALL?.room?.hello?.(false);
  boardOn && board.profile().catch(() => {});
}
const vxLabel = v => { const d = describeVf(v); return d ? `${t('vx.p.' + d.pitch)} · ${t('vx.s.' + d.pace)}` : t('vx.none'); };

/* ---------- Espace partagé : mes publications vues par les autres comptes ---------- */
// Ce que je publie, aime ou commente part (chiffré) sur les relais ; ce que les autres publient arrive dans NET.
const board = new Board(bus, {
  me: () => S.me && { id: S.me.id, user: S.me.user, name: S.me.name, color: S.me.color, lang: S.me.lang, avSmall: S.me.avSmall || '', vf: myVf(), pinned: myPins() },
  validLang, reserved: u => !!PEOPLE[u], keys: keyDb,
  strong: ADMINS, // l'équipe : ses clés sont écrites dans le code (js/admin.js), une fausse fiche à son nom ne passe pas
  mine: {
    posts: async () => (await Promise.all(MY.filter(p => !p.local).map(p => shareable(p).catch(() => null)))).filter(Boolean),
    comments: () => Object.entries(S.comments).flatMap(([post, l]) => findPost(post) ? l.filter(c => c.id && c.by === S.me.user).map(c => ({ ...c, post })) : []),
    likes: () => Object.keys(S.likes).filter(id => findPost(id)),
    // les comptes (réels) que je suis : republiés si un relais les a oubliés
    follows: () => Object.keys(S.follows).filter(u => S.follows[u] && !PEOPLE[u]).map(uidOf).filter(Boolean),
    // mes stories (celles de plus de 24 heures aussi : la réparation les efface des relais)
    stories: async () => Promise.all((S.stories || []).map(st => fullStory(st))),
    // mes messages privés des derniers jours (avec leur son ou leur photo s'ils ont moins de 3 jours)
    dms: async () => {
      const out = [], now = Date.now();
      for (const l of Object.values(S.threads)) for (const m of l) {
        if (!m.me || !m.to || !m.id || m.del || now - m.ts > (DM_DAYS + 7) * 864e5) continue;
        if (m.mid && now - m.ts <= DM_DAYS * 864e5) {
          if (now - m.ts > 3 * 864e5) continue;
          const r = await idb.getMedia(m.mid).catch(() => null);
          if (!r?.blob) continue;
          out.push({ ...m, blob: r.blob });
        } else out.push(m);
      }
      return out;
    },
  },
  onEvent: (...a) => netEvent(...a),
});
let boardOn = null;
const openBoard = () => boardOn ||= seedSig().then(() => board.open(localStorage.getItem('mc.board'))).catch(() => { boardOn = null; });
// Mes contacts : leur nom est le leur (un autre compte qui prend le même nom apparaît « nom~… », voir board.handle)
for (const [u, c] of Object.entries(S.contacts || {})) if (c?.uid) board.bind(u, c.uid);
function dataBlob(u) {
  const m = /^data:([\w/+.-]+);base64,(.+)$/.exec(u || ''); if (!m) return null;
  const b = atob(m[2]), a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return new Blob([a], { type: m[1] });
}
// Image d'attente envoyée avec la publication : floue pour une photo (40 px), l'aperçu pour une vidéo (480 px)
async function thumbOf(src, max, q) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const w = img.naturalWidth || max, h = img.naturalHeight || max, k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}
async function shareable(p) {
  const blob = p.video || dataBlob(p.img);
  if (!blob || blob.size > MAX_MEDIA) return null;
  if (typeof p.thumb !== 'string') {
    p.thumb = await thumbOf(p.img, p.video ? 480 : 40, p.video ? 0.6 : 0.5).catch(() => '');
    if (p.thumb.length > 50000) p.thumb = await thumbOf(p.img, 300, 0.5).catch(() => '');
    idb.put(p).catch(() => {});
  }
  return { id: p.id, ts: p.ts, lang: p.lang, text: p.text, place: p.place, w: p.w, h: p.h, filter: p.filter, speech: p.speech, thumb: p.thumb, blob, mt: p.video ? p.video.type || 'video/mp4' : blob.type, emb: p.emb };
}
const mediaSize = p => p.video ? p.video.size : dataBlob(p.img)?.size || 1;

/* ---------- Composants ---------- */
function avatar(p, size = 32, cls = '') {
  const ini = String(p?.name || '?').trim().split(/\s+/).map(w => [...w][0] || '').slice(0, 2).join('').toUpperCase();
  const inner = p?.av ? `<img src="${esc(p.av)}" alt="">` : `<i>${esc(ini)}</i>`;
  return `<span class="av ${cls}" style="--s:${size}px;--c:${esc(p?.color || '#888')}">${inner}</span>`;
}
/* ---------- Mots de secours : 12 mots dont tout le compte découle (js/seed.js) ---------- */
let SEEDK = null; // mes clés tirées des mots (pour la sauvegarde), si mon compte en a
// Nouveau compte, ou compte retrouvé : ses clés sont rangées sur l'appareil avant que l'espace partagé s'ouvre
async function useSeed(seed) {
  const k = await seedKeys(seed);
  await keyDb.clear().catch(() => {});
  await keyDb.put('dh', k.dh); await keyDb.put('sig', k.sig); await keyDb.put('seed', await sealSeed(seed));
  try { localStorage.removeItem('mc.dh'); } catch { /* rien */ }
  SEEDK = k; return k;
}
async function mySeed() { try { const r = await keyDb.get('seed'); return r ? await openSeed(r) : null; } catch { return null; } }
async function seedLoad() {
  if (SEEDK) return SEEDK;
  const s = await mySeed(); if (!s) return null;
  const k = await seedKeys(s);
  return SEEDK = S.me && (k.uid === S.me.id || k.cid === S.me.id) ? k : null; // compte d'avant la v39 (uid) ou certifié (cid)
}
// Les comptes à 12 mots signent avec la clé tirée des mots (la même sur tous leurs appareils) : rangée avant que
// l'espace partagé s'ouvre, si elle manquait (compte créé avant que la clé de signature soit gardée).
async function seedSig() {
  const k = await seedLoad().catch(() => null); if (!k) return;
  const r = await keyDb.get('sig').catch(() => null);
  if (r?.pub?.x !== k.sig.pub.x || r?.pub?.y !== k.sig.pub.y) await keyDb.put('sig', k.sig).catch(() => {});
}
// La sauvegarde (chiffrée, sur les relais) : ce qu'il faut pour tout retrouver sur un autre appareil. Pas les messages
// (les relais les gardent 14 jours, adressés à mon compte), pas mes publications (elles sont déjà sur les relais).
let bkLast = '', bkBusy = false;
function backupData() {
  const m = S.me, keep = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v));
  const groups = Object.fromEntries(Object.entries(S.groups || {}).filter(([g, x]) => !S.gleft?.[g] && !x.out).map(([g, x]) => [g, { name: x.name, key: x.key, members: x.members, by: x.by, ts: x.ts, admins: x.admins, snap: x.snap, keyTs: x.keyTs }]));
  const contacts = Object.fromEntries(Object.entries(S.contacts || {}).filter(([, c]) => c?.uid && c?.pub).slice(-150).map(([u, c]) => [u, { uid: c.uid, pub: c.pub, name: c.name, lang: c.lang, color: c.color }]));
  const d = { me: { id: m.id, user: m.user, name: m.name, lang: m.lang, color: m.color, bio: m.bio || '', since: m.since, av: m.avSmall || '', pinned: m.pinned || [] }, follows: keep(S.follows), close: keep(S.close), groups, rooms: S.rooms || {}, contacts };
  if (JSON.stringify(d).length > 50000) d.me.av = ''; // shiftr garde au moins 60 Ko
  return d;
}
async function backupNow(force) {
  if (!S.me || !boardOn || bkBusy) return;
  bkBusy = true;
  try {
    if (!await seedLoad()) return;
    await boardOn;
    const d = backupData(), j = JSON.stringify(d);
    if (!force && j === bkLast) return;
    if (await board.putBackup(SEEDK.bkId, SEEDK.bkKey, d)) { bkLast = j; dbg('sauvegarde envoyée (' + j.length + ' o)'); }
    else { clearTimeout(bkRetry); bkRetry = setTimeout(() => backupNow(force), 5000); } // relais pas encore joints : on réessaie
  } catch { /* hors ligne : au prochain tour */ } finally { bkBusy = false; }
}
let bkRetry = 0;
bus.onState(on => { if (on && S.me) setTimeout(() => backupNow(false), 2500); }); // un relais vient de répondre
async function seedSheet(first) {
  const s = await mySeed();
  if (!s) return sheet(`<h3>${esc(t('rc.title'))}</h3><p>${esc(t('rc.old'))}</p>`);
  const w = await toWords(s);
  const el = sheet(`<h3>${esc(t(first ? 'rc.firstT' : 'rc.title'))}</h3><p>${esc(t('rc.why'))}</p>
    <ol class="seedw${first ? '' : ' hide'}" dir="ltr">${w.map(x => `<li><span>${esc(x)}</span></li>`).join('')}</ol>
    ${first ? '' : `<button class="btn soft" data-act="rcshow">${esc(t('rc.show'))}</button>`}
    <p class="rcwarn" role="note">${icon('lock')} <span>${esc(t('rc.secret'))}</span></p>
    ${first ? `<label class="rcok"><input type="checkbox" id="rcok"> ${esc(t('rc.wrote'))}</label><button class="btn big" data-act="rcdone" disabled>${esc(t('rc.cont'))}</button>`
      : `<button class="btn soft" data-act="rccopy">${esc(t('g.copy'))}</button>`}`, { cls: 'tall' });
  if (first) { const c = $('#rcok', el), b = $('[data-act=rcdone]', el); c?.addEventListener('change', () => { b.disabled = !c.checked; }); }
}

/* ---------- L'équipe : signalements, comptes et publications bloqués (js/admin.js) ---------- */
// Les administrateurs reconnus sont écrits dans le code (ADMINS). En local seulement (pour les tests), on peut en ajouter.
const trustedAdmins = () => {
  let l = ADMINS;
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) try { l = [...l, ...JSON.parse(localStorage.getItem('un.testAdmins') || '[]').filter(okAdmin)]; } catch { /* rien */ }
  return l;
};
const ADM_ME = () => S.me && trustedAdmins().find(a => a.uid === S.me.id && !BAN.revoked.has(a.uid));
const BANL = new Map(), BANSEEN = new Set(); // administrateur → { data, signed } ; listes reçues des relais cette fois-ci
let BAN = mergeBans(new Map(), []), banT = 0;
const banned = (uid, user, post) => isBanned(BAN, uid, user, post);
board.banned = (uid, by, id) => banned(uid, by, id);
async function banIn(uid, signed, stored = false) {
  const a = trustedAdmins().find(x => x.uid === uid); if (!a) return;
  const data = await verifyBans(a, signed); if (!data) return;
  if (!stored) BANSEEN.add(uid);
  const had = BANL.get(uid);
  if (had && had.data.ts >= data.ts) return;
  BANL.set(uid, { data, signed });
  try { const st = JSON.parse(localStorage.getItem('un.bans') || '{}'); st[uid] = signed; localStorage.setItem('un.bans', JSON.stringify(st)); } catch { /* plein */ }
  if (uid === S.me?.id && (S.ban?.ts || 0) < data.ts) { S.ban = data; save(); } // mon autre appareil, ou après « retrouver mon compte »
  banApply();
}
function banApply() {
  const wasMe = S.me && banned(S.me.id, S.me.user);
  BAN = mergeBans(new Map([...BANL].map(([k, v]) => [k, v.data])), trustedAdmins());
  board.dropBanned();
  for (const [id, p] of NET) if (banned(p.uid, p.by, id)) NET.delete(id);
  const isMe = S.me && banned(S.me.id, S.me.user);
  clearTimeout(banT);
  banT = setTimeout(() => { if (isMe !== wasMe || (!curSheet && !story && !document.activeElement?.matches?.('input, textarea'))) render(); }, 300);
}
// au lancement : les listes déjà vérifiées (si les relais les ont oubliées, on les republie telles quelles : signées)
try { for (const [uid, s] of Object.entries(JSON.parse(localStorage.getItem('un.bans') || '{}'))) banIn(uid, s, true); } catch { /* rien */ }
function banHeal() { for (const [uid, v] of BANL) if (!BANSEEN.has(uid)) board.putBan(uid, v.signed).catch(() => {}); }
// administrateur : je change ma liste, je la signe, je la publie
async function banPublish(change) {
  if (!ADM_ME()) return false;
  const rec = await keyDb.get('sig').catch(() => null);
  if (!rec?.priv) { toast(t('ad.noKey')); return false; }
  const cur = S.ban?.by === S.me.id ? JSON.parse(JSON.stringify(S.ban)) : emptyBans(S.me.id);
  change(cur); cur.ts = Math.max(Date.now(), (S.ban?.ts || 0) + 1);
  const signed = await signBans(rec.priv, cur);
  await openBoard();
  const sent = await board.putBan(S.me.id, signed);
  await banIn(S.me.id, signed);
  if (BANL.get(S.me.id)?.signed !== signed) { toast(t('ad.noKey')); return false; } // ma clé ne correspond pas à celle écrite dans le code
  if (!sent) toast(t('ad.later'));
  return true;
}
const banKey = (uid, user) => uid || 'n-' + user.replace(/\./g, '-');
async function adBanUser(uid, user) {
  if (!user || !await ask(t('ad.banQ', { u: user }), t('ad.banGo'))) return;
  if (await banPublish(b => { b.users[banKey(uid, user)] = { u: user, ts: Date.now(), why: '' }; })) toast(t('ad.banned', { u: user }));
}
async function adDelPost(id, user) {
  if (!await ask(t('ad.delQ'), t('ad.delGo'))) return;
  const n = board.posts.get(id)?.n;
  if (!await banPublish(b => { b.posts[id] = { u: user || '', ts: Date.now() }; })) return;
  if (n) board.drop(id, n); // effacée aussi des relais (son auteur peut la republier : les applis l'ignorent quand même)
  toast(t('ad.deleted'));
}
// signaler : chiffré, en message privé, à chaque administrateur (les comptes de démo : rien à envoyer)
function reportSend(r) {
  if (!r.user || PEOPLE[r.user]) return;
  openBoard()?.then(() => {
    for (const a of trustedAdmins()) if (a.uid !== S.me.id && !BAN.revoked.has(a.uid)) board.dm({ uid: a.uid, pub: a.dh }, { id: 'x' + rid(), ts: Date.now(), lang: S.me.lang, kind: 'report', reason: r.reason, tu: r.user, tuid: r.uid || undefined, post: r.post || undefined, where: r.where, text: r.details || undefined }).catch(() => {});
  });
}
const adUnread = () => (S.adminRep || []).filter(r => !r.seen && !r.done).length;
function reportIn(m) {
  if (!ADM_ME()) return;
  const l = S.adminRep ||= [];
  if (l.some(x => x.id === m.id)) return;
  l.unshift({ id: m.id, ts: Math.min(m.ts, Date.now()), from: m.by, reason: m.reason, tu: m.tu, tuid: m.tuid || '', post: m.post || '', where: m.where, text: m.text || '' });
  if (l.length > 500) l.length = 500;
  save(); toast(t('ad.newRep', { u: m.tu })); buzz(200);
  if (/^#(admin|settings)$/.test(location.hash) && !curSheet) render();
}
function adminPage() {
  const me = ADM_ME(); if (!me) { location.hash = '#settings'; return; }
  const reps = (S.adminRep || []).filter(r => !r.done);
  if (reps.some(r => !r.seen)) { reps.forEach(r => { r.seen = true; }); save(); }
  const users = Object.entries(S.ban?.users || {}), posts = Object.entries(S.ban?.posts || {});
  const rep = r => {
    const p = person(r.tu), isB = banned(r.tuid, r.tu), postGone = r.post && banned(null, null, r.post);
    return `<div class="adrep card"><div class="adh">${avatar(p, 40)}<span><b dir="ltr">@${esc(r.tu)}</b><small>${esc(t('rp.r_' + r.reason))} · ${esc(t('ad.w_' + r.where))} · ${esc(ago(r.ts))}</small></span>${isB ? `<span class="adtag">${esc(t('ad.isBanned'))}</span>` : ''}</div>
      ${r.text ? `<p class="adtx" dir="auto">${esc(r.text)}</p>` : ''}<small class="adby">${esc(t('ad.by', { u: r.from }))}</small>
      <div class="adb"><a class="btn sm soft" href="${esc(r.post && !postGone ? '#post/' + r.post : '#u/' + r.tu)}">${esc(t('ad.view'))}</a>
        ${r.post && !postGone ? `<button class="btn sm soft" data-act="adpost" data-id="${esc(r.post)}" data-u="${esc(r.tu)}">${esc(t('ad.delPost'))}</button>` : ''}
        ${isB ? '' : `<button class="btn sm danger" data-act="aduser" data-uid="${esc(r.tuid)}" data-u="${esc(r.tu)}">${esc(t('ad.banUser', { u: r.tu }))}</button>`}
        <button class="btn sm ghost" data-act="addone" data-rid="${esc(r.id)}">${esc(t('ad.dismiss'))}</button></div></div>`;
  };
  shell({
    head: topBar(esc(t('ad.title')), { back: true }),
    body: `<div class="pad adm">
      <h4 class="sec">${esc(t('ad.reports'))} · ${reps.length}</h4>
      ${reps.length ? reps.map(rep).join('') : `<p class="hint">${esc(t('ad.none'))}</p>`}
      <h4 class="sec">${esc(t('ad.bans'))} · ${users.length + posts.length}</h4>
      <section class="grp">${users.map(([k, v]) => `<div class="gi adrow">${avatar(person(v.u), 32)}<span dir="ltr">@${esc(v.u)}</span><button class="btn sm soft" data-act="adunuser" data-k="${esc(k)}" data-u="${esc(v.u)}">${esc(t('ad.unban'))}</button></div>`).join('')}
        ${posts.map(([id, v]) => `<div class="gi adrow">${icon('trash')}<span>${esc(t('ad.postOf', { u: v.u || '?' }))} · ${esc(ago(v.ts))}</span><button class="btn sm soft" data-act="adunpost" data-id="${esc(id)}">${esc(t('ad.restore'))}</button></div>`).join('')}
        ${users.length + posts.length ? '' : `<p class="gi hint">${esc(t('ad.noBans'))}</p>`}</section>
      <h4 class="sec">${esc(t('ad.admins'))}</h4>
      <section class="grp">${trustedAdmins().map(a => `<div class="gi adrow">${avatar(person(a.user), 32)}<span dir="ltr">@${esc(a.user)}${a.uid === me.uid ? ` · ${esc(t('ad.me'))}` : ''}</span>${BAN.revoked.has(a.uid) ? `<span class="adtag">${esc(t('ad.revoked'))}</span>` : a.uid === me.uid ? '' : `<button class="btn sm ghost danger" data-act="adrevoke" data-uid="${esc(a.uid)}" data-u="${esc(a.user)}">${esc(t('ad.revoke'))}</button>`}</div>`).join('')}</section>
      <p class="hint small">${esc(t('ad.limits'))}</p>
    </div>`,
  });
}
function bannedPage() {
  app.className = '';
  app.innerHTML = `<section class="pad bannedv"><span class="kdoor">${icon('block')}</span><h1>${esc(t('ad.blockedMe'))}</h1><p>${esc(t('ad.blockedX'))}</p></section>`;
}

/* ---------- Version et journal de diagnostic ---------- */
// La version affichée dans les réglages (même numéro que le cache de sw.js : vérifié par tests/version.test.js).
const VERSION = 'v83';
// La Rencontre (vidéo au hasard avec un inconnu) est EN PAUSE : elle reviendra avec une vraie modération par un serveur.
// Pour la rallumer : MEET_LAUNCHED = true. Pour les essais, « mc.meet = 1 » la rallume aussi, mais seulement sur localhost.
const MEET_LAUNCHED = false;
const MEET_ON = MEET_LAUNCHED || (() => { try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('mc.meet') === '1'; } catch { return false; } })();
// Journal sur l'appareil : ce qui arrive aux stories, au clavier et à la page (jamais de texte ni de contenu).
// Sert aux bugs qu'on ne voit que sur un vrai téléphone : Réglages → Rapport de problème → Copier.
const DBG = (() => { try { const l = JSON.parse(localStorage.getItem('un.dbg')); return Array.isArray(l) ? l.slice(-80) : []; } catch { return []; } })();
let dbgT = 0;
function dbg(ev) {
  DBG.push(new Date().toISOString().slice(5, 23).replace('T', ' ') + ' ' + ev);
  if (DBG.length > 80) DBG.splice(0, DBG.length - 80);
  clearTimeout(dbgT); dbgT = setTimeout(() => { try { localStorage.setItem('un.dbg', JSON.stringify(DBG)); } catch { /* plein */ } }, 400);
}
// d'où vient l'appel (noms de fonctions seulement)
const dbgWho = () => (new Error().stack || '').split('\n').slice(3, 6).map(l => (l.trim().match(/^at (\S+)/) || [])[1] || '').filter(Boolean).join('<');
const dbgVV = () => { const v = window.visualViewport; return `${innerWidth}×${innerHeight}` + (v ? ` vv ${Math.round(v.width)}×${Math.round(v.height)}+${Math.round(v.offsetTop)}` : ''); };
function dbgReport() {
  return [`Unisson ${VERSION}`, navigator.userAgent, `écran ${screen.width}×${screen.height} ×${devicePixelRatio} · page ${dbgVV()}`,
    `installée : ${matchMedia('(display-mode: standalone)').matches ? 'oui' : 'non'}`, '', ...DBG].join('\n');
}
addEventListener('resize', () => { if (story) dbg('resize ' + dbgVV()); });
addEventListener('hashchange', () => { if (story) dbg('page ' + location.hash); });
document.addEventListener('visibilitychange', () => { if (story) dbg(document.hidden ? 'cachée' : 'visible'); });

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
  layer.append(el);
  setTimeout(() => el.classList.add('out'), 2400); setTimeout(() => el.remove(), 2800);
}
let curSheet = null;
function sheet(html, { cls = '', onClose } = {}) {
  closeSheet();
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `<div class="scrim" data-act="close-sheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  layer.append(el); curSheet = { el, onClose };
  requestAnimationFrame(() => { el.classList.add('in'); sheetStill(el.querySelector('.sheet')); });
  sheetDrag(el);
  return el;
}
// Un volet se ferme en le tirant vers le bas (par sa poignée, ou de n'importe où s'il ne défile pas) ;
// lâché trop tôt, il revient en place.
function scrolls(el) {
  for (const e of [el, ...el.querySelectorAll('*')]) {
    const o = getComputedStyle(e);
    if ((/auto|scroll/.test(o.overflowY) && e.scrollHeight > e.clientHeight + 1) || (/auto|scroll/.test(o.overflowX) && e.scrollWidth > e.clientWidth + 1)) return true;
  }
  return false;
}
function sheetStill(sh) { if (sh?.isConnected) sh.classList.toggle('still', !scrolls(sh)); }
function sheetDrag(el) {
  const sh = el.querySelector('.sheet'), scrim = el.querySelector('.scrim');
  let st = null, still = 0;
  // le contenu change (commentaires qui arrivent, liste filtrée) : on revoit s'il défile
  const again = () => { cancelAnimationFrame(still); still = requestAnimationFrame(() => sheetStill(sh)); };
  new MutationObserver(again).observe(sh, { childList: true, subtree: true, characterData: true });
  if ('ResizeObserver' in window) new ResizeObserver(again).observe(sh);
  const end = e => {
    if (!st || e.pointerId !== st.id) return;
    const s = st; st = null;
    if (!s.on) return;
    sh.classList.remove('drag');
    sh.style.removeProperty('transform'); scrim.style.removeProperty('opacity');
    if (e.type !== 'pointercancel' && (s.d > Math.min(140, sh.offsetHeight * .32) || (s.v > .55 && s.d > 24))) {
      const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; // le doigt levé ne doit rien toucher
      addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 80);
      if (curSheet?.el === el) closeSheet();
    } else sheetStill(sh);
  };
  sh.addEventListener('pointerdown', e => {
    if (e.button || st || e.target.closest('input, textarea, select, [contenteditable], .nodrag')) return;
    const top = e.target.closest('.grab, h3') || e.clientY - sh.getBoundingClientRect().top < 34;
    if (!top && (sh.scrollTop > 0 || (e.pointerType === 'touch' && !sh.classList.contains('still')))) return;
    st = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0, v: 0, ly: e.clientY, lt: e.timeStamp, on: false };
  });
  sh.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    const dy = e.clientY - st.y, dx = e.clientX - st.x;
    if (!st.on) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { st = null; return; }
      if (dy < 8) return;
      st.on = true; sh.classList.add('drag');
      try { sh.setPointerCapture(e.pointerId); } catch {}
    }
    const dt = e.timeStamp - st.lt;
    if (dt > 0) { st.v = st.v * .4 + ((e.clientY - st.ly) / dt) * .6; st.ly = e.clientY; st.lt = e.timeStamp; }
    st.d = dy > 0 ? dy : dy / 6; // vers le haut : il résiste
    sh.style.transform = `translateY(${st.d}px)`;
    scrim.style.opacity = Math.max(0, 1 - Math.max(0, st.d) / (sh.offsetHeight * 1.2));
    e.preventDefault();
  });
  sh.addEventListener('pointerup', end);
  sh.addEventListener('pointercancel', end);
}
function closeSheet() {
  if (!curSheet) return;
  const { el, onClose } = curSheet; curSheet = null;
  el.classList.remove('in'); setTimeout(() => el.remove(), 260);
  onClose?.();
}

/* ---------- Micro refusé : on redemande, puis on montre où l'autoriser ---------- */
// Une page web ne peut pas ouvrir elle-même les réglages du téléphone. On redemande donc le micro (certains
// navigateurs reposent la question) ; sinon on montre le chemin exact pour ce téléphone et ce navigateur, et
// dès que le micro est autorisé (même ailleurs), la feuille se ferme et l'action reprend.
const micBlocked = e => !e || e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'PermissionDeniedError';
async function micTry() {
  try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); stopStream(s); return true; } catch { return false; }
}
// Petit dessin de l'écran (pas une capture) : la barre d'adresse ou les réglages, l'endroit à toucher qui pulse,
// et l'interrupteur « Micro » allumé. ios : barre en bas, « aA » ; and : barre en haut, réglages du site ;
// pc : le cadenas ; set : les réglages (appli installée).
function micPic(kind) {
  const inner = `<span>${icon('mic')} ${esc(t('mic.word'))}</span><i class="msw"></i>`, row = `<div class="mprow">${inner}</div>`;
  if (kind === 'set') return `<div class="mpic set" aria-hidden="true"><div class="mph">
    <div class="mphd">${icon('sliders')} ${IOS ? 'Safari' : 'Chrome'}</div><div class="mprow dim"><span>${icon('camera')}</span><i class="msw off"></i></div>
    <div class="mprow hl">${inner}</div><div class="mprow dim"><span>${icon('globe')}</span><i class="msw off"></i></div></div></div>`;
  const chip = kind === 'ios' ? '<b class="maa">aA</b>' : kind === 'pc' ? icon('lock') : icon('sliders');
  return `<div class="mpic ${kind}" aria-hidden="true"><div class="mph">
    <div class="mbar" dir="ltr"><span class="mchip">${chip}</span><span class="murl">multichat</span></div>
    <div class="mpop" dir="${document.documentElement.dir || 'ltr'}">${row}</div></div></div>`;
}
// à appeler quand le micro a été refusé ; retry : l'action à refaire une fois le micro autorisé
function micHelp(retry) {
  if (curSheet?.el?.querySelector('.mich')) return; // déjà affichée
  let done = false, perm = null;
  const ok = () => { if (done) return; done = true; closeSheet(); toast(t('mic.ok')); retry?.(); };
  const el = sheet(`<div class="mich">${icon('micoff', 'micx')}<h3>${esc(t('mic.title'))}</h3><p class="ask">${esc(t('mic.ask'))}</p>
    <div class="stpick"><button class="btn big" data-m="yes">${icon('mic')} ${esc(t('mic.yes'))}</button><button class="btn soft" data-m="no">${esc(t('mic.no'))}</button></div></div>`,
  { onClose: () => { done = true; if (perm) perm.onchange = null; } });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const k = b.dataset.m;
    if (k === 'no') return closeSheet();
    if (k === 'reload') return location.reload();
    b.disabled = true;
    if (await micTry()) return ok();
    b.disabled = false;
    if (k === 'again') return toast(t('mic.still'));
    // toujours bloqué : une image de l'écran avec l'endroit où toucher, et une phrase
    const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const key = IOS ? (app ? 'mic.iosApp' : 'mic.ios') : ANDROID ? (app ? 'mic.andApp' : 'mic.and') : 'mic.pc';
    $('.mich', el).innerHTML = `${micPic(IOS ? (app ? 'set' : 'ios') : ANDROID ? (app ? 'set' : 'and') : 'pc')}
      <h3>${esc(t('mic.how'))}</h3><p class="ask micline">${esc(t(key))}</p>
      <div class="stpick"><button class="btn big" data-m="again">${icon('check')} ${esc(t('mic.again'))}</button>${IOS || ANDROID ? '' : `<button class="btn soft" data-m="reload">${esc(t('mic.reload'))}</button>`}</div>`;
    sheetStill($('.sheet', el));
  });
  // autorisé pendant que la feuille est ouverte (dans les réglages) : on reprend tout seul
  navigator.permissions?.query({ name: 'microphone' }).then(p => { if (done) return; perm = p; p.onchange = () => { if (p.state === 'granted') ok(); }; }).catch(() => {});
}
// Vidéo trop lourde pour l'espace partagé : on l'allège sur l'appareil avant de l'envoyer.
// Rend le fichier allégé, ou null (annulé, ou impossible : un message le dit).
const BIG_IN = 600e6; // au-delà, même allégée elle prendrait trop longtemps
function lighten(file) {
  return new Promise(res => {
    let job = null, out = null;
    const el = sheet(`<h3>${esc(t('sv.title'))}</h3><p class="ask">${esc(t('sv.text'))}</p>
      <div class="svbar" role="progressbar" aria-label="${esc(t('sv.title'))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
      <p class="svcut" hidden>${esc(t('sv.cut'))}</p>
      <div class="btns"><button class="btn ghost" data-a="no">${esc(t('g.cancel'))}</button><button class="btn" data-a="go" hidden>${esc(t('sv.go'))}</button></div>`,
    { onClose: () => { job?.cancel(); res(out); } });
    const bar = el.querySelector('.svbar'), go = el.querySelector('[data-a=go]');
    const start = () => {
      go.hidden = true;
      const j = job = shrinkVideo(file, MAX_MEDIA, { onStep: p => { bar.style.setProperty('--p', p / 100); bar.setAttribute('aria-valuenow', p); } });
      j.done.then(r => {
        if (job !== j) return;
        out = r;
        if (r.cut) { el.querySelector('.svcut').hidden = false; setTimeout(() => { if (curSheet?.el === el) closeSheet(); }, 1600); }
        else if (curSheet?.el === el) closeSheet();
      }, e => {
        if (job !== j || e.code === 'cancel') return;
        if (e.code === 'blocked') { go.hidden = false; go.focus(); return; } // il faut un toucher pour lancer la vidéo
        toast(t('sv.fail'));
        if (curSheet?.el === el) closeSheet();
      });
    };
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'go') start(); else closeSheet();
    });
    start();
  });
}
function ask(text, yes) {
  return new Promise(res => {
    const el = sheet(`<p class="ask">${esc(text)}</p><div class="btns"><button class="btn ghost" data-a="no">${esc(t('g.cancel'))}</button><button class="btn danger" data-a="yes">${esc(yes)}</button></div>`, { onClose: () => res(false) });
    el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const ok = b.dataset.a === 'yes'; if (curSheet) curSheet.onClose = null; closeSheet(); res(ok); });
  });
}

// Texte traduit à la volée : on affiche l'original, puis la traduction dès qu'elle arrive.
const TRC = new Map(), TRQ = new Map();
let trSeq = 0;
const trKey = (text, lang) => lang + '>' + S.me.lang + ':' + text;
const trNote = lang => t('feed.translated', { lang: ll(lang, true) }) + ' · ' + t('feed.original');
// Un @nom dans un texte : un lien vers son profil. Sur du texte déjà échappé ; pas au milieu d'un mot, d'une adresse ou d'un lien.
const MENT = /(^|[^\w.@\/-])@([a-z0-9._]{2,23}[a-z0-9_])(?![\w@])/gi;
// #mot : des lettres (toutes les langues), des chiffres, « _ » ; au moins une lettre ; pas collé à un mot (« C# »), ni dans une adresse
const TAG = /(^|[^\p{L}\p{M}\p{N}_&\/#])#([\p{L}\p{M}\p{N}_]{1,40})(?![\p{L}\p{M}\p{N}_])/gu;
const tagNorm = s => String(s).normalize('NFC').toLowerCase();
const tagsOf = text => new Set([...String(text || '').matchAll(TAG)].filter(m => /\p{L}/u.test(m[2])).map(m => tagNorm(m[2])));
// le texte (pas encore échappé) en HTML : les @nom et les #mot deviennent des liens. ok : les #mot permis (ceux de l'original,
// quand c'est une traduction : un mot traduit mènerait à une autre page)
function richHtml(raw, ok = null) {
  const text = String(raw ?? ''), hits = [];
  for (const m of text.matchAll(MENT)) hits.push({ i: m.index + m[1].length, n: 1 + m[2].length, h: `<a class="ment" href="#u/${m[2].toLowerCase()}" dir="ltr">@${esc(m[2])}</a>` });
  for (const m of text.matchAll(TAG)) {
    const w = tagNorm(m[2]);
    if (!/\p{L}/u.test(m[2]) || (ok && !ok.has(w))) continue;
    hits.push({ i: m.index + m[1].length, n: 1 + m[2].length, h: `<a class="tag" href="#tag/${encodeURIComponent(w)}" dir="auto">#${esc(m[2])}</a>` });
  }
  hits.sort((a, b) => a.i - b.i);
  let out = '', at = 0;
  for (const x of hits) { if (x.i < at) continue; out += esc(text.slice(at, x.i)) + x.h; at = x.i + x.n; }
  return out + esc(text.slice(at));
}
const mentionsOf = text => new Set([...String(text || '').matchAll(MENT)].map(m => m[2].toLowerCase()));
// links : seulement là où le texte n'est pas déjà dans un lien (pas dans l'aperçu d'une conversation, par exemple)
function tr(text, lang, cls = '', links = false) {
  if (!text) return { body: '', note: '' };
  const h = x => links ? richHtml(x, x === text ? null : tagsOf(text)) : esc(x), ml = links ? ' data-ml="1"' : '';
  if (!S.set.feedTr || sameLang(lang, S.me.lang)) return { body: `<span class="${cls}" dir="auto">${h(text)}</span>`, note: '' };
  const id = 't' + (++trSeq), done = TRC.get(trKey(text, lang));
  TRQ.set(id, { text, lang });
  return {
    body: `<span class="${cls}${done ? '' : ' pending'}" dir="auto" data-tr="${id}"${ml}>${h(done || text)}</span>`,
    note: `<button class="trnote" data-act="trflip" data-for="${id}">${icon('translate')}<span>${esc(done ? trNote(lang) : t('feed.translating'))}</span></button>`,
  };
}
// Traduit d'avance (un message qui arrive) : la conversation s'ouvrira avec la traduction déjà là, sans attendre
// Conversations (v69) : un message reste dans sa langue ; « Traduire » le traduit, « Voir l'original » le rend.
// Le choix tient pour ce message tant que l'appli est ouverte (TRON), même quand la conversation se redessine.
const TRT = new Map(), TRON = new Set(); let trtSeq = 0;
function mtx(text, lang, on, links = false) {
  const id = 'm' + (++trtSeq); TRT.set(id, { text, lang, links });
  if (TRT.size > 4000) TRT.delete(TRT.keys().next().value);
  const v = on ? TRC.get(trKey(text, lang)) || text : text;
  return `<span dir="auto" data-trt="${id}">${links ? richHtml(v, v === text ? null : tagsOf(text)) : esc(v)}</span>`;
}
const trOn = (key, lang, texts) => TRON.has(key) && texts.every(x => TRC.has(trKey(x, lang)));
const needTr = (lang, texts) => !!lang && !sameLang(lang, S.me.lang) && texts.some(Boolean);
const trBtn = (key, on) => `<button class="trnote trm" data-act="trm" data-k="${esc(key)}">${icon('translate')}<span>${esc(t(on ? 'tr.orig' : 'tr.do'))}</span></button>`;
function pretr(text, lang) {
  if (!text || !lang || !S.set.feedTr || sameLang(lang, S.me.lang) || TRC.has(trKey(text, lang))) return;
  translate(text, lang, S.me.lang).then(out => { TRC.set(trKey(text, lang), out); }, () => {});
}
// Une conversation avec quelqu'un qui parle une autre langue (ouverte, ou l'autre commence à écrire) : la connexion à Google
// s'ouvre et notre moteur démarre (langue téléchargée), dans les deux sens, avant que la première phrase n'arrive
function readyFor(lang) {
  if (!lang || sameLang(lang, S.me.lang)) return;
  warm(S.me.lang); warmOwn(lang, S.me.lang); warmOwn(S.me.lang, lang);
}
function hydrate(root = document) {
  for (const el of $$('[data-tr].pending', root)) {
    const id = el.dataset.tr, q = TRQ.get(id);
    if (!q) continue;
    translate(q.text, q.lang, S.me.lang).then(out => {
      TRC.set(trKey(q.text, q.lang), out);
      if (el.dataset.state === 'orig') return;
      if (el.dataset.ml) el.innerHTML = richHtml(out, tagsOf(q.text)); else el.textContent = out;
      el.classList.remove('pending');
      const n = $(`[data-for="${id}"] span`); if (n) n.textContent = trNote(q.lang);
    }, () => { el.classList.remove('pending'); $(`[data-for="${id}"]`)?.remove(); });
  }
  for (const el of $$('[data-tx]', root)) {
    const src = el.dataset.tx, to = el.dataset.to; el.removeAttribute('data-tx');
    translate(src, 'en-US', to).then(out => { el.textContent = out; }, () => {});
  }
  hydrateImages(root);
  hydrateNet(root);
  for (const v of $$('video[data-snd]', root)) feedWatch(v);
}
const say2 = code => greet(code) ? esc(greet(code)) : `<span data-tx="Hi, how are you?" data-to="${esc(code)}">Hi, how are you?</span>`;

function langList(cur, q = '') {
  q = q.trim().toLowerCase();
  return LANGS.filter(([c, , n]) => !q || (n + ' ' + ll(c) + ' ' + c).toLowerCase().includes(q))
    .map(([c, , n]) => `<button class="lrow ${c === cur ? 'on' : ''}" data-code="${c}"><span class="lc">${lc(c)}</span><span class="ln"><b dir="auto">${esc(n)}</b><small>${esc(ll(c))}</small></span>${c === cur ? icon('check') : ''}</button>`).join('')
    || `<p class="empty">${esc(t('ex.none'))}</p>`;
}
function langSheet(cur, onPick) {
  const el = sheet(`<h3>${esc(t('ed.lang'))}</h3><input class="field" type="search" placeholder="${esc(t('ob.search'))}" aria-label="${esc(t('ob.search'))}"><div class="llist">${langList(cur)}</div>`, { cls: 'tall' });
  const input = $('input', el), list = $('.llist', el);
  input.addEventListener('input', () => { list.innerHTML = langList(cur, input.value); });
  list.addEventListener('click', e => { const b = e.target.closest('[data-code]'); if (!b) return; closeSheet(); onPick(b.dataset.code); });
}
function applyLang(code) {
  setUiLang(code, () => render());
  document.documentElement.lang = LANG[code]?.base || 'en';
  document.documentElement.dir = isRtl(code) ? 'rtl' : 'ltr';
}
function setMyLang(code) {
  S.me.lang = code; save(); applyLang(code); TRC.clear(); render();
  boardOn && board.profile().catch(() => {});
}

/* ---------- Coquille ---------- */
let lastPage = '';
// Une conversation qui se redessine (message ou réaction qui arrive, « Répondre ») garde ce que j'étais en train d'écrire
const dmfKey = f => f.dataset.form + ':' + (f.dataset.u || f.dataset.g || '');
function keepTyping() {
  const i = $('.dmf input[name=m]'); if (!i?.form) return null;
  const focus = document.activeElement === i;
  return i.value || focus ? { k: dmfKey(i.form), v: i.value, focus, a: i.selectionStart, b: i.selectionEnd } : null;
}
function restoreTyping(o) {
  const i = $('.dmf input[name=m]'); if (!i?.form || dmfKey(i.form) !== o.k) return;
  if (o.v) { i.value = o.v; i.form.classList.toggle('typing', !!o.v.trim()); }
  if (o.focus) { i.focus({ preventScroll: true }); try { i.setSelectionRange(o.a, o.b); } catch { /* rien */ } }
}
function shell({ head = '', body = '', nav = true, cls = '' }) {
  const page = location.hash.split('/').slice(0, 2).join('/'), fresh = page !== lastPage;
  lastPage = page;
  app.className = cls;
  const kept = keepTyping();
  const slide = /fwd|back/.test(document.documentElement.dataset.nav || '');
  app.innerHTML = `${head}<main id="main" class="${fresh && !document.documentElement.dataset.nav ? 'enter' : ''}">${body}</main>${nav ? navBar() : ''}`;
  hydrate(app);
  if (kept) restoreTyping(kept);
  if (fresh && !slide) reveal(app);
  badgeUI();
}
/* ---------- Mouvement ---------- */
// Les éléments arrivent en glissant quand ils entrent à l'écran (en cascade au chargement de la page).
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const RV = !CALM && 'IntersectionObserver' in window ? new IntersectionObserver(list => {
  for (const e of list) if (e.isIntersecting) { e.target.classList.add('in'); RV.unobserve(e.target); }
}, { rootMargin: '0px 0px -6% 0px' }) : null;
function reveal(root) {
  if (!RV) return;
  const born = performance.now(); let k = 0;
  for (const el of $$('main .post, main .grid a, main .st, main .row, main .composer, main .duo, main .pauth, main .pconv .cm, main .prof > *, main .drop', root)) {
    el.classList.add('rv');
    el.style.setProperty('--rvd', Math.min(k++, 8) * 55 + 'ms');
    RV.observe(el);
  }
  setTimeout(() => { for (const el of $$('.rv:not(.in)', root)) el.style.removeProperty('--rvd'); }, 700 + Math.max(0, born - performance.now()));
}
// Images : un reflet animé pendant le chargement, puis l'image apparaît en fondu. La carte prend la couleur de sa photo.
const LOADED = new Set(), AMB = new Map();
function ambient(src, img, post) {
  if (!post) return;
  let c = AMB.get(src);
  if (!c) {
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 6;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 6, 6);
      const d = g.getImageData(0, 0, 6, 6).data; let r = 0, gr = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4; c = `rgb(${r / n | 0} ${gr / n | 0} ${b / n | 0})`; AMB.set(src, c);
    } catch { return; }
  }
  post.style.setProperty('--amb', c);
}
function imgReady(im) { im.classList.add('ld'); LOADED.add(im.getAttribute('src')); ambient(im.getAttribute('src'), im, im.closest('.post')); }
function hydrateImages(root) {
  for (const im of $$('.pimg img, .grid img', root)) {
    if (im.classList.contains('ld') || (im.complete && im.naturalWidth)) imgReady(im);
    else { im.addEventListener('load', () => imgReady(im), { once: true }); im.addEventListener('error', () => im.classList.add('ld'), { once: true }); }
  }
  for (const v of $$('.pimg video[poster]', root)) {
    const src = v.getAttribute('poster'), post = v.closest('.post');
    if (AMB.has(src)) { ambient(src, null, post); continue; }
    const i = new Image(); i.onload = () => ambient(src, i, post); i.src = src;
  }
}
// En descendant dans le fil, la barre du haut s'efface ; elle revient dès qu'on remonte.
let lastY = 0;
addEventListener('scroll', () => {
  const y = scrollY, b = document.body.classList;
  if (y > lastY + 4 && y > 140) b.add('hidehead'); else if (y < lastY - 4 || y < 140) b.remove('hidehead');
  lastY = y;
}, { passive: true });
function tabOf(h) {
  const a = h.split('/')[0];
  return ({ '': 'home', home: 'home', post: 'home', activity: 'activity', explore: 'explore', live: 'live', room: 'live', demo: 'live', vc: 'live', meet: MEET_ON ? 'meet' : 'live', msgs: 'msgs', chat: 'msgs', vcall: 'msgs', grp: 'msgs', cam: 'home', me: 'me', edit: 'me', settings: 'me', admin: 'me', saved: 'me', tag: 'explore', u: 'explore', create: 'home', words: 'me', face: 'live', lens: 'live', phrases: 'live', mt: 'me' })[a] || 'home';
}
// Dock : cinq entrées (une icône et un mot) dans une barre flottante : Accueil, Explorer, le Direct en gros bouton rond de
// couleur au centre, puis Messages et Activité (leurs pastilles de nouveautés y sont). Mon profil : l'avatar en haut à droite de chaque page.
// (La Rencontre, en pause, n'a plus de bouton ici : quand elle reviendra, sa carte est dans le Direct.)
const meBtn = () => `<a class="ib mebtn" href="#me" aria-label="${esc(t('nav.me'))}" title="${esc(t('nav.me'))}">${avatar(meP(), 32)}</a>`;
let lastTab = '';
function navBar() {
  const cur = tabOf(location.hash.slice(1)), moved = cur !== lastTab;
  lastTab = cur;
  const it = (tab, ic, label) => `<a href="#${tab}" class="${cur === tab ? 'on' : ''}" ${cur === tab ? 'aria-current="page"' : ''} aria-label="${esc(label)}" title="${esc(label)}"><b class="dki">${ic}</b><span>${esc(label)}</span>${cur === tab ? '<i class="dkdot"></i>' : ''}</a>`;
  const live = `<a href="#live" class="dkc${cur === 'live' ? ' on' : ''}" ${cur === 'live' ? 'aria-current="page"' : ''} aria-label="${esc(t('nav.live'))}" title="${esc(t('nav.live'))}"><b class="dkcb">${icon('waves')}</b><span>${esc(t('nav.live'))}</span></a>`;
  return `<nav class="nav${moved ? ' moved' : ''}"><div class="dk">${it('home', icon('home'), t('nav.home'))}${it('explore', icon('search'), t('nav.explore'))}${live}${it('msgs', icon('chat'), t('nav.msgs'))}${it('activity', icon('bell'), t('act.title'))}</div></nav>`;
}
// Toucher l'onglet où l'on est déjà remonte en haut de la page (comme partout)
document.addEventListener('click', e => {
  const a = e.target.closest?.('.dk a[aria-current]'); if (!a) return;
  const here = location.hash.slice(1) || 'home';
  if (a.getAttribute('href') !== '#' + here) return; // sur une page de cet onglet (un profil, les réglages…) : on y retourne
  e.preventDefault();
  scrollTo({ top: 0, behavior: CALM ? 'auto' : 'smooth' });
});
const topBar = (title, { back = false, right = '', act = 'back' } = {}) =>
  `<header class="top">${back ? `<button class="ib" data-act="${act}" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button>` : ''}<h1 class="tt" dir="auto">${title}</h1><span class="sp"></span>${right}</header>`;

/* ---------- Routeur ---------- */
let cleanup = [];
const trail = [location.hash || '#'];
// Changer de page comme dans une vraie appli : la page suivante glisse par-dessus, le retour la fait repartir,
// et entre deux onglets c'est un fondu. Au retour, on retrouve l'endroit où on était dans la page.
const SCROLLS = new Map();
const VT = 'startViewTransition' in document && !CALM && (!navigator.webdriver || localStorage.getItem('mc.vt') === '1');
const ROOTS = /^#?(home|explore|live|me|meet)?$/, HEAVY = /^#?(room|demo|vc|vcall|cam|meet)/;
function navKind(prev, h) {
  if (prev === h) return '';
  if (!ROOTS.test(h)) return 'fwd';
  if (tabOf(h.slice(1)) !== tabOf(prev.slice(1))) return 'tab';
  return ROOTS.test(prev) ? '' : 'back';
}
let vtN = 0;
function go(kind, y, prev = '', h = '') {
  const run = () => { render(); if (y) scrollTo(0, y); };
  if (!VT || !kind || !S.me || document.hidden || HEAVY.test(prev) || HEAVY.test(h) || document.querySelector('.story, .stc, .sheet-wrap.in')) return run();
  const r = document.documentElement, n = ++vtN;
  r.dataset.nav = kind;
  const v = document.startViewTransition(run);
  v.updateCallbackDone.catch(e => setTimeout(() => { throw e; })); // une erreur de la page reste visible
  v.ready.catch(() => {});
  v.finished.catch(() => {}).finally(() => { if (vtN === n) delete r.dataset.nav; });
}
let pendingRoom = null;
function render() {
  closeSheet(); closeStory(false, 'render'); talkStop(); capStop();
  if (S.me && banned(S.me.id, S.me.user)) return bannedPage();
  if (STC && Date.now() - STC.at > 800) closeCompose(true);
  cleanup.forEach(f => f()); cleanup = [];
  TRQ.clear();
  let h = decodeURIComponent(location.hash.slice(1));
  // Un QR code montré en personne porte la vraie clé du salon (#room/<code>/<clé>) : on la garde sur l'appareil, puis on
  // l'enlève de l'adresse (elle ne doit finir ni dans un favori, ni dans un lien recopié). La personne entre sans frapper.
  const qk = h.match(/^(room|vc)\/([a-z0-9]{6})\/([a-z2-9]{26})$/);
  if (qk && isDoor(qk[2]) && RKEY.test(qk[3])) {
    if (!S.rooms[qk[2]]?.mine) { S.rooms[qk[2]] = { ...(S.rooms[qk[2]] || {}), k: qk[3], v: qk[1] === 'vc' ? 1 : 0, ts: Date.now(), by: 'qr' }; save(); }
    h = qk[1] + '/' + qk[2];
    history.replaceState(null, '', '#' + h);
  }
  if (!S.me) {
    const m = h.match(/^(room|demo|vc|post)\/([\w.-]+)/); // ouvert après l'inscription
    if (m) pendingRoom = '#' + m[1] + '/' + m[2];
    if (/^gj\/g[\w-]{4,40}\/[a-z0-9]{12}\/[a-z0-9._]{3,24}$/.test(h)) pendingRoom = '#' + h;
    return onboarding();
  }
  const [a, b] = h.split('/');
  if (R && !((a === 'room' && R.key === 'room:' + normRoom(b)) || (a === 'demo' && R.key === 'demo:' + b))) leaveRoom();
  if (CALL && CALL.key !== callKey(a, b)) endCall();
  window.scrollTo(0, 0);
  if (a === 'gj') return gjPage(...h.split('/').slice(1));
  switch (a) {
    case 'explore': return explore();
    case 'live': return liveHub();
    case 'room': return b ? roomScreen('room', b) : liveHub();
    case 'demo': return demoU(b) ? roomScreen('demo', b) : liveHub();
    case 'msgs': return messages();
    case 'activity': return activityPage();
    case 'chat': return demoU(b) || netTo(b) || S.threads[b]?.length ? chat(b) : messages();
    case 'meet': return MEET_ON ? meetScreen() : meetPaused();
    case 'phrases': return phrasesPage();
    case 'mt': return mtPage();
    case 'vc': return b ? callScreen('vc', b) : liveHub();
    case 'vcall': return demoU(b) ? callScreen('demo', b) : messages();
    case 'cam': return camScreen(b === 'story' ? 'story' : demoU(b) ? b : '');
    case 'me': return profile(S.me.user);
    case 'u': return profile(b);
    case 'post': return postPage(b);
    case 'create': return create();
    case 'drafts': return draftsPage();
    case 'edit': return editProfile();
    case 'settings': return settings();
    case 'admin': return adminPage();
    case 'words': return wordsScreen();
    case 'saved': return savedPage();
    case 'tag': return tagPage(b);
    case 'face': return faceScreen();
    case 'lens': return lensScreen();
    case 'grp': return b && S.groups[b] ? groupChat(b) : messages();
    default: return feed();
  }
}

/* ---------- Accueil (premier lancement) ---------- */
const OB = { step: 2, lang: guessLang(), name: '', user: '', av: '', avSmall: '', color: COLORS[Math.floor(Math.random() * COLORS.length)] };
function onboarding() {
  app.className = 'ob';
  const other = OB.lang.startsWith('en') ? 'fr-FR' : 'en-US', otherName = other === 'fr-FR' ? 'Camille' : 'Jake';
  if (OB.step === 0) {
    app.innerHTML = `<section class="ob0">
      <div class="brand">${LOGO}${WM}</div>
      ${pendingRoom && !pendingRoom.startsWith('#post/') && !pendingRoom.startsWith('#gj/') ? `<p class="invite">${icon('waves')} ${esc(t('ob.invited'))}</p>` : ''}
      <div class="duo big" aria-hidden="true">
        <div class="v o"><span class="bl" dir="auto">${say2(OB.lang)}</span><small>${esc(t('ob.n1', { lang: ll(OB.lang, true) }))}</small></div>
        <div class="wave"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="v b"><span class="bl" dir="auto">${say2(other)}</span><small>${esc(t('ob.n2', { name: otherName, lang: ll(other, true) }))}</small></div>
      </div>
      <h1>${esc(t('ob.tag'))}</h1>
      <p class="sub">${esc(t('ob.sub'))}</p>
      <button class="btn big" data-act="ob-next">${esc(t('ob.start'))}</button>
    </section>`;
    hydrate(app);
  } else if (OB.step === 1) { // la liste des langues, ouverte depuis le formulaire d'inscription
    app.innerHTML = `<section class="ob1">
      <header class="top"><button class="ib" data-act="ob-next" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button></header>
      <h1>${esc(t('ob.lang'))}</h1><p class="sub">${esc(t('ob.langHint'))}</p>
      <input class="field" id="lq" type="search" placeholder="${esc(t('ob.search'))}" aria-label="${esc(t('ob.search'))}">
      <div class="llist" id="ll">${langList(OB.lang)}</div>
      <div class="dock"><button class="btn big" data-act="ob-next">${esc(t('ob.next'))} · ${esc(LANG[OB.lang].name)}</button></div>
    </section>`;
    const q = $('#lq'), list = $('#ll');
    q.addEventListener('input', () => { list.innerHTML = langList(OB.lang, q.value); });
    list.addEventListener('click', e => {
      const b = e.target.closest('[data-code]'); if (!b) return;
      OB.lang = b.dataset.code; applyLang(OB.lang);
      const y = list.scrollTop, qv = q.value; onboarding();
      const q2 = $('#lq'); q2.value = qv; $('#ll').innerHTML = langList(OB.lang, qv); $('#ll').scrollTop = y;
    });
  } else if (OB.step === 3) { // « J'ai déjà un compte » : les 12 mots
    app.innerHTML = `<section class="ob2 obw">
      <header class="top"><button class="ib" data-act="ob-prev" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button></header>
      <h1>${esc(t('rc.restoreT'))}</h1>
      <p class="sub">${esc(t('rc.restoreX'))}</p>
      <form data-form="obw" class="stack">
        <textarea class="field rcw" name="w" rows="5" dir="ltr" autocapitalize="none" autocomplete="off" spellcheck="false" aria-label="${esc(t('rc.restoreT'))}" placeholder="1. … 2. … 3. …" required></textarea>
        <p class="rcerr warn" role="alert" hidden></p>
        <button class="btn big">${esc(t('rc.go'))}</button>
      </form></section>`;
  } else {
    // nouvel arrivant : directement l'inscription (la langue devinée, modifiable), puis l'accueil
    app.innerHTML = `<section class="ob2">
      <header class="obtop"><div class="brand">${LOGO}${WM}</div></header>
      ${pendingRoom && !pendingRoom.startsWith('#post/') && !pendingRoom.startsWith('#gj/') ? `<p class="invite">${icon('waves')} ${esc(t('ob.invited'))}</p>` : ''}
      ${OB.found ? '' : obHero()}
      <h1>${esc(t('ob.you'))}</h1>
      ${OB.found ? `<p class="hint rcnote">${esc(t('rc.noProfile'))}</p>` : ''}
      <form data-form="ob" class="stack">
        <div class="lbl">${esc(t('ob.lang'))}<button type="button" class="field oblang" data-act="ob-lang">${icon('globe')} <span dir="auto">${esc(LANG[OB.lang].name)}</span></button></div>
        <label class="avpick">${avatar({ name: OB.name || '?', color: OB.color, av: OB.av }, 76)}<span>${esc(t('ob.photo'))}</span><input type="file" accept="image/*" data-pick="ob" hidden></label>
        <div class="swatches">${COLORS.map(c => `<button type="button" class="sw ${c === OB.color ? 'on' : ''}" style="--c:${c}" data-act="ob-color" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>
        <label class="lbl">${esc(t('ob.name'))}<input class="field" name="name" maxlength="30" required autocomplete="given-name" value="${esc(OB.name)}" dir="auto"></label>
        <label class="lbl">${esc(t('ob.user'))}<span class="at"><b>@</b><input class="field" name="user" maxlength="24" required pattern="[a-z0-9._]{3,24}" autocomplete="username" autocapitalize="none" value="${esc(OB.user)}"></span></label>
        <button class="btn big">${esc(t('ob.go'))}</button>
      </form>
      ${OB.found ? '' : `<button type="button" class="linkb" data-act="ob-restore">${icon('lock')} ${esc(t('rc.have'))}</button>`}</section>`;
    obDemo();
    const f = $('form[data-form=ob]');
    f.name.addEventListener('input', () => {
      OB.name = f.name.value;
      if (!f.user.dataset.touched) f.user.value = slug(f.name.value);
      $('.avpick .av i') && ($('.avpick .av i').textContent = (OB.name.trim()[0] || '?').toUpperCase());
    });
    f.user.addEventListener('input', () => { f.user.dataset.touched = 1; f.user.value = f.user.value.toLowerCase().replace(/[^a-z0-9._]/g, ''); });
  }
}
// Inscription : ce que fait l'appli, d'un coup d'œil. Ma phrase dans ma langue, et la même chez quelqu'un d'autre,
// dans la sienne (une autre langue toutes les deux secondes ; une seule, fixe, si on préfère peu d'animations).
const OB_SHOW = ['en', 'ja', 'es', 'ar', 'ko', 'he', 'pt', 'zh', 'hi', 'de', 'ru', 'it', 'tr', 'fr'];
let obTimer = 0;
function obHero() {
  const mine = greet(OB.lang);
  return `<div class="obhero">
    <p class="obtag" dir="auto">${esc(t('ob.tag'))}</p>
    <div class="obdemo" aria-hidden="true">${mine ? `<p class="obme" dir="auto">${esc(mine)}</p>` : ''}<p class="obthem"></p></div>
  </div>`;
}
function obDemo() {
  clearInterval(obTimer);
  const box = $('.obthem'); if (!box) return;
  const langs = OB_SHOW.filter(l => l !== LANG[OB.lang]?.base);
  let i = 0;
  const next = () => {
    if (!box.isConnected) return clearInterval(obTimer); // page quittée
    const l = langs[i++ % langs.length];
    box.innerHTML = `<b>${l.toUpperCase()}</b><span lang="${l}" dir="auto">${esc(GREET[l])}</span>`;
    box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
  };
  next();
  if (!CALM) obTimer = setInterval(next, 2000);
}
// un nom d'utilisateur à partir du prénom, quel que soit l'alphabet : hébreu, arabe, russe, grec… sont transcrits ;
// sinon (japonais, coréen…) ou trop court, on complète avec des chiffres (toujours le même pour un même prénom)
const TRANSLIT = (() => {
  const m = {}, add = (src, dst) => { const b = dst.split(' '); [...src].forEach((c, i) => { m[c] = b[i] === '-' ? '' : b[i]; }); };
  add('абвгдеёжзийклмнопрстуфхцчшщъыьэюяіїєґў', 'a b v g d e e zh z i y k l m n o p r s t u f kh ts ch sh shch - y - e yu ya i yi ye g u');
  add('αβγδεζηθικλμνξοπρσςτυφχψω', 'a v g d e z i th i k l m n x o p r s s t y f ch ps o');
  add('אבגדהוזחטיכךלמםנןסעפףצץקרשת', 'a b g d a o z h t i k k l m m n n s a p f ts ts k r sh t');
  add('ابتثجحخدذرزسشصضطظعغفقكلمنهويىةأإآؤئ', 'a b t th j h kh d dh r z s sh s d t z a gh f q k l m n h w y a a a i a w y');
  return m;
})();
function slug(s) {
  const base = x => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 18);
  if (!s.trim()) return '';
  let u = base(s);
  if (u.replace(/\./g, '').length < 3) u = base([...s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()].map(c => TRANSLIT[c] ?? c).join('')) || u;
  if (u.replace(/\./g, '').length < 3) u = (u || 'user') + ([...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7) % 900 + 100);
  return u.slice(0, 24);
}

/* ---------- Espace partagé : ce qui arrive des autres comptes ---------- */
function seePerson(m) {
  const o = NETP.get(m.by);
  if (o?.uid && m.uid && o.uid !== m.uid) return; // ce nom est déjà celui d'un autre compte (seule sa fiche peut le changer)
  if (!o || o.ts <= m.ts) {
    NETP.set(m.by, { ...o, name: m.name, lang: m.lang, color: m.color, av: m.av || o?.av || '', vf: m.vf || o?.vf, uid: o?.uid || m.uid, ts: m.ts });
    if (m.vf && !PEOPLE[m.by] && m.by !== S.me?.user) speaker.setProfile(m.by, m.vf);
  }
}
function netPost(m) {
  const vid = /^video\//.test(m.mt);
  return { id: m.id, net: true, by: m.by, uid: m.uid, img: m.thumb || '', isVid: vid, w: m.w, h: m.h, filter: vid ? '' : m.filter, text: m.text, place: m.place, lang: m.lang, ts: m.ts, likes: 0, comments: [], speech: m.speech, ready: false, emb: m.emb };
}
// la fiche d'un compte : on la garde aussi sur l'appareil si on lui parle (pour lui écrire hors connexion)
function seeProfile(p) {
  if (PEOPLE[p.by] || p.by === S.me?.user) return;
  const o = NETP.get(p.by);
  // deux comptes avec le même nom : l'espace partagé a déjà tranché (le second s'appelle « nom~… ») ; un nom ne change de
  // compte que si l'espace partagé le dit (mon contact, par exemple), jamais parce qu'une fiche est plus récente
  if (o?.uid && o.uid !== p.uid && board.names.get(p.by) !== p.uid) return;
  const c = S.contacts[p.by];
  if (c?.uid && c.uid !== p.uid) return; // mon contact garde son compte
  const pinsWas = (o?.pinned || []).join(), pinsNow = (p.pinned || []).join();
  if (pinsWas !== pinsNow && location.hash === '#u/' + p.by) setTimeout(() => { if (location.hash === '#u/' + p.by && !curSheet) render(); }, 300);
  NETP.set(p.by, { ...(o?.uid === p.uid ? o : {}), pinned: p.pinned || [], name: p.name, lang: p.lang, color: p.color, av: p.av || (o?.uid === p.uid ? o.av : '') || '', vf: p.vf || (o?.uid === p.uid ? o.vf : undefined), uid: p.uid, pub: p.pub, ts: Math.max(p.ts, o?.uid === p.uid ? o.ts || 0 : 0) });
  if (p.vf) speaker.setProfile(p.by, p.vf);
  if (c && (c.uid === p.uid || !c.uid)) { S.contacts[p.by] = contactOf(p.by); board.bind(p.by, p.uid); save(); }
}
// un contact garde le compte (uid, clé) avec lequel j'ai commencé à parler
const contactOf = user => { const c = S.contacts[user], n = c?.uid && NETP.get(user)?.uid !== c.uid ? c : NETP.get(user) || c || {}; return { uid: n.uid, pub: n.pub, name: n.name, lang: n.lang, color: n.color, av: n.av || '', vf: n.vf }; };
const netTo = user => { if (PEOPLE[user]) return null; const c = S.contacts[user], n = c?.uid && c?.pub ? c : NETP.get(user); return n?.uid && n?.pub ? { uid: n.uid, pub: n.pub } : null; };
// le compte de ce nom devient un contact : son nom est lié à lui sur cet appareil
function addContact(user) { if (!S.contacts[user]) S.contacts[user] = contactOf(user); if (S.contacts[user]?.uid) board.bind(user, S.contacts[user].uid); }
let netNew = 0, netT = 0;
// Le fil reçoit trop de données d'un relais public : il est mis en pause chez lui (net.js, Budget), on le dit une fois.
let floodSaid = false;
function floodIn(x) {
  dbg('flood ' + String(x?.url || '').replace(/^wss:\/\//, '').split('/')[0] + ' n=' + (x?.n || 1));
  if (floodSaid) return; floodSaid = true;
  toast(t('fl.paused'));
}
function netEvent(k, x, c, d) {
  if (!S.me) return;
  if (k === 'flood') return floodIn(x);
  actHook(k, x, c, d);
  if (k === 'person') { if (boardOn && board.fansOf(S.me.id).has(x.uid)) fansSoon(); return seeProfile(x); }
  if (k === 'persongone') { for (const [u, n] of NETP) if (n.uid === x && !S.contacts[u]) NETP.delete(u); return; } // ce compte a été supprimé par son auteur
  if (k === 'fan') { if (x === S.me.id) fansSoon(); return; }
  if (k === 'emb') { const p = NET.get(x); if (p) { p.emb = c; EMBC.delete(x); } return; }
  if (k === 'dm') return dmIn(x);
  if (k === 'dmsent') return dmSent(x);
  if (k === 'ban') return banIn(x, c);
  if (k === 'typing') return typingIn(x, c);
  if (k === 'read') return readIn(x, c);
  if (k === 'gmsg') return gIn(x);
  if (k === 'story') { seePerson(x); if (x?.by) hlSoon(x.by); return stBarSoon(); }
  if (k === 'scomment') { const it = story?.G[story.gi]?.items[story.ii]; if (it?.id === x) stComDraw(); return; }
  if (k === 'slike') { const it = story?.G[story.gi]?.items[story.ii], b = story?.G[story.gi]?.me && $('.sviews', story.el); if (b && it?.id === x) { $('.slk', b)?.remove(); b.insertAdjacentHTML('beforeend', stLikesChip(x)); } return; }
  if (k === 'storygone') { const u = SURL.get(x); if (u) { URL.revokeObjectURL(u); SURL.delete(x); } return stBarSoon(); }
  if (k === 'view') { const b = story?.G[story.gi]?.me && $('.sviews span', story.el); if (b && story.G[story.gi].items[story.ii]?.id === x) b.textContent = t('sy.views', { n: fmtN(board.views.get(x)?.size || 0) }); return; }
  if (k === 'post') {
    if (MY.some(p => p.id === x.id)) return; // la mienne : déjà là (sur un compte retrouvé, les miennes reviennent du réseau)
    seePerson(x); NET.set(x.id, netPost(x));
    netNew++; clearTimeout(netT); netT = setTimeout(netFlush, 450);
  } else if (k === 'gone') {
    if (S.saved[x]) { delete S.saved[x]; save(); }
    if (!NET.delete(x)) return;
    $('#post-' + CSS.escape(x))?.remove();
    $$(`a[href="#post/${x}"]`).forEach(a => a.remove());
    if (location.hash === '#post/' + x) location.hash = '#home';
  } else if (k === 'comment') { if (c) seePerson(c); bump(x, true); }
  else if (k === 'like') bump(x);
}
// Nouvelles publications : en haut du fil elles apparaissent tout de suite, sinon un bouton propose de remonter.
function netFlush() {
  const n = netNew; netNew = 0;
  if (!n || !S.me) return;
  const h = location.hash.replace(/^#/, ''), calm = !curSheet && !story && !TALK && !capOn && !document.activeElement?.matches?.('input, textarea');
  if (/^(home)?$/.test(h)) return scrollY < 140 && calm ? render() : newChip();
  if (((h === 'explore' && !$('#q')?.value) || /^(u|tag)\//.test(h) || h === 'saved') && scrollY < 140 && calm) render();
}
function newChip() {
  if ($('.newposts')) return;
  const b = document.createElement('button');
  b.className = 'newposts'; b.dataset.act = 'newposts';
  b.innerHTML = `${icon('up')}<span>${esc(t('feed.new'))}</span>`;
  app.append(b);
}
// « j'aime » et commentaires des autres : les compteurs bougent sur place (sans redessiner la publication)
const bumps = new Map();
function bump(id, cm) {
  const o = bumps.get(id);
  if (o) { o.cm ||= cm; return; }
  bumps.set(id, { cm });
  setTimeout(() => { const x = bumps.get(id); bumps.delete(id); countsUI(id, x.cm); }, 250);
}
function countsUI(id, cm) {
  const p = findPost(id); if (!p || !S.me) return;
  const el = $('#post-' + CSS.escape(id));
  if (el) {
    const n = (p.likes || 0) + board.likeCount(id) + (S.likes[id] ? 1 : 0), lb = $('[data-act=like]', el);
    if (lb) { $('.likes', lb).textContent = fmtN(n); lb.setAttribute('aria-label', t('feed.likes', { n: fmtN(n) })); lb.classList.add('tick'); setTimeout(() => lb.classList.remove('tick'), 500); }
    const cb = $('[data-act=comments]', el), k = allComments(p).length;
    if (cb) { let b = $('b', cb); if (k && !b) { b = document.createElement('b'); cb.append(b); } if (b) { if (k) b.textContent = fmtN(k); else b.remove(); } }
  }
  if (!cm) return;
  const box = $('#pcms');
  if (box && location.hash === '#post/' + id) { box.innerHTML = commentRows(p); hydrate(box); $('#pcn').textContent = allComments(p).length || ''; }
  const sh = curSheet?.el, f = sh && $('form[data-form=comment]', sh);
  if (f && f.dataset.id === id) { const l = $('.cms', sh); l.innerHTML = commentRows(p); hydrate(l); }
}
// Photos et vidéos des autres comptes : rassemblées morceau par morceau quand elles approchent de l'écran
const NETIO = 'IntersectionObserver' in window ? new IntersectionObserver(list => {
  for (const e of list) if (e.isIntersecting) { NETIO.unobserve(e.target); loadNet(e.target.dataset.net); }
}, { rootMargin: '900px 0px' }) : null;
function hydrateNet(root) {
  for (const el of $$('[data-net]', root)) {
    const p = NET.get(el.dataset.net); if (!p) continue;
    if (p.ready) showNet(p); else if (NETIO) NETIO.observe(el); else loadNet(p.id);
  }
}
async function loadNet(id) {
  const p = NET.get(id); if (!p || p.ready || p.loading) return;
  p.loading = true;
  const blob = await board.file(id);
  p.loading = false;
  if (NET.get(id) !== p) return;
  if (!blob) { setTimeout(() => hydrateNet(document), 16000); return; } // un morceau manque : on réessaiera
  const url = URL.createObjectURL(blob);
  if (p.isVid) p.vid = url; else p.img = url;
  p.ready = true; showNet(p);
}
function showNet(p) {
  for (const el of $$(`[data-net="${p.id}"]`)) {
    if (p.isVid) { if (el.closest('.pimg')) refreshPost(p.id); else el.removeAttribute('data-net'); continue; }
    el.removeAttribute('data-net');
    const sharp = new Image();
    sharp.onload = () => { el.src = p.img; el.classList.remove('netph'); imgReady(el); };
    sharp.src = p.img;
  }
  if (!p.isVid && location.hash === '#post/' + p.id) { const bg = $('.psbg'); if (bg) bg.style.backgroundImage = `url('${p.img}')`; }
}

/* ---------- Fil ---------- */
// nom de la langue dans la langue elle-même, sans la variante : « 日本語 », « Español »
const langSelf = code => String(LANG[code]?.name || lc(code)).replace(/\s*\(.*\)$/, '');
function storiesBar() {
  const G = storyGroups(), mine = G[0]?.me ? G[0] : null, mt = mine?.items.at(-1);
  const me = mine
    ? `<div class="st mine has${mine.cf ? ' cf' : ''}" role="listitem"><button class="stv" data-act="story" data-g="me" aria-label="${esc(t('feed.yourStory'))}"><span class="stimg" style="background-image:url('${esc(mt.thumb || '')}')">${avatar(meP(), 24)}${mine.items.length > 1 ? `<i class="stn">${mine.items.length}</i>` : ''}</span><b>${esc(t('feed.yourStory'))}</b><small>${esc(agoShort(mt.ts))}</small></button><button class="stadd" data-act="storyadd" aria-label="${esc(t('sy.add'))}" title="${esc(t('sy.add'))}">${icon('add')}</button></div>`
    : `<button class="st mine" data-act="storyadd" role="listitem"><span class="stimg"><span class="stplus">${icon('add')}</span></span><b>${esc(t('feed.yourStory'))}</b><small dir="auto">${esc(langSelf(S.me.lang))}</small></button>`;
  // amis proches : en un geste, une photo ou une vidéo pour eux seulement
  const nc = closeTo().length;
  const cfst = `<button class="st cfst" data-act="storyaddcf" role="listitem" aria-label="${esc(t('cf.new'))}"><span class="stimg"><span class="stplus">${icon('star')}</span>${closeStack(3)}</span><b>${esc(t('cf.title'))}</b><small dir="auto">${esc(nc ? t('cf.count', { n: fmtN(nc) }) : t('cf.pick'))}</small></button>`;
  return `<section class="now"><h2 class="kick">${esc(t('feed.now'))}</h2><div class="stories" role="list">
    ${me}${cfst}
    ${G.filter(g => !g.me).map(g => {
      const a = person(g.by), last = g.items.at(-1), img = g.demo ? last.img : last.thumb;
      return `<button class="st${g.seen ? ' seen' : ''}${g.live ? ' lv' : ''}${g.net ? ' real' : ''}${g.cf ? ' cf' : ''}" data-act="story" data-g="${esc(g.key)}" role="listitem" aria-label="${esc(a.name)}"><span class="stimg" style="background-image:url('${esc(img || '')}')">${avatar(a, 24)}${g.live ? `<i class="lvb">${esc(t('feed.live'))}</i>` : ''}${g.items.length > 1 ? `<i class="stn">${g.items.length}</i>` : ''}</span><b dir="auto">${esc(a.name.split(' ')[0])}</b><small dir="auto">${g.live ? `<i class="dot"></i>` : ''}${esc(g.net ? agoShort(last.ts) : langSelf(a.lang))}</small></button>`;
    }).join('')}
  </div></section>`;
}
// En haut du fil : publier, dans sa langue
const composer = () => `<div class="composer">${avatar(meP(), 34)}<a href="#create" class="cmpt">${esc(t('feed.compose'))}</a>`
  + `<a class="ib" href="#cam" aria-label="${esc(t('cam.open'))}" title="${esc(t('cam.open'))}">${icon('camera')}</a><a class="ib" href="#create" aria-label="${esc(t('cr.pick'))}" title="${esc(t('cr.pick'))}">${icon('image')}</a></div>`;
// Fil vide (pas encore d'abonnements ni de publications) : on dit quoi faire, sans rien inventer
const emptyFeed = () => `<section class="card feedempty"><h2 class="kick">${esc(t('feed.emptyT'))}</h2><p>${esc(t('feed.emptyX'))}</p>
  <div class="duob"><a class="btn" href="#explore">${icon('search')} ${esc(t('feed.emptyFind'))}</a><button class="btn soft" data-act="invitefriends">${icon('link')} ${esc(t('feed.emptyInvite'))}</button></div></section>`;
function duoCard() {
  const me = S.me.lang, other = me.startsWith('en') ? 'fr-FR' : 'en-US';
  return `<section class="duo card">
    <h2 class="kick">${esc(t('feed.bannerT'))}</h2>
    <div class="pair" aria-hidden="true"><span class="bl o" dir="auto">${say2(me)}</span><span class="wave"><i></i><i></i><i></i><i></i><i></i></span><span class="bl b" dir="auto">${say2(other)}</span></div>
    <p class="duox">${esc(t('feed.bannerX', { lang: ll(me, true) }))}</p>
    <div class="duob">${MEET_ON ? `<a class="btn" href="#meet">${icon('shuffle')} ${esc(t('mt.title'))}</a>` : ''}<a class="btn${MEET_ON ? ' soft' : ''}" href="#live">${icon('waves')} ${esc(t('feed.try'))}</a></div>
  </section>`;
}
const ratio = p => p.w && p.h ? `${Math.max(0.8, Math.min(1.91, p.w / p.h)).toFixed(3)}` : '1';
const vidURL = new Map();
const postVid = p => { if (!vidURL.has(p.id)) vidURL.set(p.id, URL.createObjectURL(p.video)); return vidURL.get(p.id); };
const postMedia = p => p.net && !p.ready
  ? `<img ${p.img ? `src="${esc(p.img)}" ` : ''}alt="" class="netph ${esc(p.filter || '')}" data-net="${esc(p.id)}">${p.isVid ? `<span class="vwait">${icon('play')}</span>` : ''}`
  : p.video || p.vid
  ? `<video src="${esc(p.video ? postVid(p) : p.vid)}" poster="${esc(p.img)}" muted loop playsinline autoplay preload="metadata"${realSound(p) ? ' data-snd="1"' : ''}></video>${p.speech?.length
    ? `<div class="talkbar">${talkBarHTML(p)}</div><div class="tsub" hidden></div>${realSound(p) ? soundBtnHTML() : ''}`
    : soundBtnHTML()}`
  : `<img src="${esc(p.img)}" alt="" loading="lazy" class="${esc(p.filter || '')}${LOADED.has(p.img) ? ' ld' : ''}">`;
let justLiked = null; // la publication qu'on vient d'aimer : son cœur éclate une fois
// Comptes de démonstration (data.js) : toujours marqués « Démo », pour ne jamais passer pour de vraies personnes.
// Leurs noms sont réservés (Board : reserved) : un vrai compte ne peut pas les prendre.
const demoTag = by => PEOPLE[by] ? `<span class="demotag" title="${esc(t('g.demoX'))}">${esc(t('g.demo'))}</span>` : '';
function postHTML(p, solo = false) {
  const a = person(p.by), liked = !!S.likes[p.id], saved = !!S.saved[p.id];
  const likes = (p.likes || 0) + board.likeCount(p.id) + (liked ? 1 : 0), n = allComments(p).length, c = tr(p.text, p.lang || a.lang, 'ctext', true);
  const lang = p.lang || a.lang, other = !sameLang(lang, S.me.lang), id = esc(p.id);
  // « Écouter » : la légende lue comme un message vocal (une vidéo qui parle a déjà son bouton sur l'image)
  const hear = p.text && !p.speech?.length ? `<button class="pbtn hear" data-act="readcap" data-id="${id}" aria-label="${esc(t('vp.listen', { lang: langName(S.me.lang) }))}">${icon('volume')}<span class="wv" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>${esc(t('feed.listen'))}</span></button>` : '';
  return `<article class="post${solo ? ' solo' : ''}${justLiked === p.id ? ' justliked' : ''}" id="post-${id}">
    <header class="ph"><a href="#u/${esc(p.by)}" class="who">${avatar(a, 36)}<span><b dir="auto">${esc(a.name || p.by)}</b><small dir="auto">${demoTag(p.by)}${p.place ? `${esc(p.place)} · ` : ''}${esc(agoShort(p.ts))}</small></span></a>
      <div class="pcorner"><span class="lc${other ? ' pair' : ''}" title="${esc(other ? t('feed.translated', { lang: ll(lang, true) }) : ll(lang))}">${lc(lang)}${other ? `<svg class="arr flip" viewBox="0 0 12 10" aria-hidden="true"><path d="M1 5h9M6.5 1.5 10 5 6.5 8.5"/></svg>${lc(S.me.lang)}` : ''}</span>${p.mine ? `<button class="ib sm" data-act="postmenu" data-id="${id}" aria-label="${esc(t('feed.delete'))}">${icon('more')}</button>` : `<button class="ib sm" data-act="postmore" data-id="${id}" aria-label="${esc(t('rp.post'))}">${icon('more')}</button>`}</div></header>
    ${p.text ? `<div class="say"><p class="cap">${c.body}</p>${hear || c.note ? `<div class="sayf">${hear}${c.note}</div>` : ''}</div>` : ''}
    <div class="pfr">
      <div class="pimg" data-act="dbl" data-id="${id}" style="aspect-ratio:${ratio(p)}">${postMedia(p)}<span class="burst">${icon('heart')}</span></div>
    </div>
    <div class="pa"><div class="acts">
        <button class="pbtn ${liked ? 'liked' : ''}" data-act="like" data-id="${id}" aria-pressed="${liked}" aria-label="${esc(t('feed.likes', { n: fmtN(likes) }))}">${icon('heart')}<b class="likes">${fmtN(likes)}</b></button>
        <button class="pbtn" data-act="comments" data-id="${id}" aria-label="${esc(t('cm.title'))}">${icon('chat')}${n ? `<b>${fmtN(n)}</b>` : ''}</button>
        <button class="pbtn" data-act="sharepost" data-id="${id}" aria-label="${esc(t('feed.share'))}">${icon('share')}</button>
        <button class="pbtn ${saved ? 'saved' : ''}" data-act="save" data-id="${id}" aria-pressed="${saved}" aria-label="${esc(t('feed.save'))}">${icon('bookmark')}</button>
    </div></div>
  </article>`;
}
/* ---------- Fil « pour toi » (js/taste.js) : l'ordre se calcule sur l'appareil ; mes goûts y restent ---------- */
const TOPICS_E = TOPICS.map(([k, s]) => [k, decodeEmb(s)]);
const EMBC = new Map();
function embOf(p) {
  if (EMBC.has(p.id)) return EMBC.get(p.id);
  const s = p.emb || DEMO_EMB[p.id], e = s ? decodeEmb(s) : null;
  if (e) EMBC.set(p.id, e);
  return e;
}
const topicOf = p => { const e = embOf(p); return e ? topicsOf(e, TOPICS_E, { max: 1 })[0]?.k || null : null; };
// les personnes que j'apprécie : celles que je suis, celles dont j'ai aimé une publication, celles à qui j'écris
function fondOf() {
  const f = new Set(Object.keys(S.follows).filter(u => S.follows[u]));
  for (const id of Object.keys(S.likes)) { const p = findPost(id); if (p && p.by !== S.me.user) f.add(p.by); }
  for (const [u, l] of Object.entries(S.threads)) if (l.some(m => m.me)) f.add(u);
  return f;
}
const likesOf = p => (p.likes || 0) + board.likeCount(p.id) + (S.likes[p.id] ? 1 : 0) + allComments(p).length;
const fondLikes = (p, F) => [...(board.likes.get(p.id)?.values() || [])].filter(u => u && u !== S.me.user && F.has(u));
const SEED = Math.random();
const jitter = p => { let h = 2166136261; for (const ch of String(p.id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) / 4294967296 + SEED) % 1; };
let FOND = new Set();
// mes réponses au sondage de la première semaine : une empreinte et un poids (+2 oui, -2 non), et son sujet
const pollVotes = () => Object.entries(S.poll || {}).map(([id, v]) => { const p = findPost(id), e = p && embOf(p); return e ? { e, w: v * TW.poll, t: topicOf(p) } : null; }).filter(Boolean);
function feedOrder(posts) {
  if (S.set.feed === 'new') return posts; // « plus récentes d'abord » : sans personnalisation
  FOND = fondOf();
  const ctx = { taste: S.taste, votes: pollVotes(), now: Date.now(), emb: embOf, likes: likesOf, friends: p => fondLikes(p, FOND).length, followed: p => !!S.follows[p.by], mine: p => !!p.mine, seen: p => S.likes[p.id] ? 9e3 : S.seenP[p.id] || 0, rand: jitter, topic: topicOf };
  // les vraies publications d'abord (rangées entre elles), puis les démos : leurs « j'aime » sont inventés et
  // passeraient toujours devant ceux des vrais comptes
  const real = rank(posts.filter(p => p.mine || p.net), ctx), demo = rank(posts.filter(p => !p.mine && !p.net), ctx);
  return [...real.list, ...demo.list];
}
/* ----- Sondage de la première semaine : toutes les 20 publications, « Cette vidéo t'a intéressé·e ? » sur celle
         qu'on vient de passer. La réponse compte dans le fil (js/taste.js : W.poll) et reste sur l'appareil. ----- */
const POLL_EVERY = 20, POLL_DAYS = 7;
const pollOn = () => !!S.me?.since && Date.now() - S.me.since < POLL_DAYS * 864e5 && S.set.feed !== 'new';
// la publication du sondage : celle juste au-dessus, ou la plus proche avant elle qu'on peut analyser (pas la mienne)
function pollTarget(list, i) {
  for (let j = i; j > i - POLL_EVERY && j >= 0; j--) { const p = list[j]; if (!p.mine && embOf(p)) return p; }
  return null;
}
function pollHTML(p) {
  const v = S.poll?.[p.id], id = esc(p.id);
  const body = !v
    ? `<p class="plq">${esc(t('pl.ask'))}</p><div class="plb"><button class="btn" data-act="poll" data-id="${id}" data-v="1">${icon('heart')} ${esc(t('pl.yes'))}</button><button class="btn soft" data-act="poll" data-id="${id}" data-v="-1">${icon('close')} ${esc(t('pl.no'))}</button></div>`
    : `<p class="plt">${icon('check')} ${esc(t(v > 0 ? 'pl.thxYes' : 'pl.thxNo'))}</p><button class="plc" data-act="poll" data-id="${id}" data-v="0">${esc(t('pl.change'))}</button>`;
  return `<aside class="poll${v ? ' done' : ''}" data-poll="${id}" aria-live="polite"><small class="pltag">${icon('sparkle')} ${esc(t('pl.tag'))}</small>${body}</aside>`;
}
function feedHTML(list) {
  const on = pollOn();
  return list.map((p, i) => {
    let h = postHTML(p);
    if (on && (i + 1) % POLL_EVERY === 0 && i + 1 < list.length) { const q = pollTarget(list, i); if (q) h += pollHTML(q); }
    return h;
  }).join('');
}
let tasteT = 0;
function learnFrom(p, w) {
  const e = p && embOf(p); if (!e || !w) return;
  S.taste = learn(S.taste?.v ? S.taste : newTaste(), e, w);
  clearTimeout(tasteT); tasteT = setTimeout(save, 1500);
}
// le temps passé sur chaque publication du fil (au moins 60 % à l'écran, ou de l'écran pour une très grande) : regardée longtemps, ou passée tout de suite
const DWELL = new Map(), DWOK = new Set(), DWSKIP = new Set();
const DWIO = 'IntersectionObserver' in window ? new IntersectionObserver(list => {
  const now = performance.now();
  for (const e of list) {
    const id = e.target.id.slice(5);
    if (e.isIntersecting && e.intersectionRect.height >= 0.6 * Math.min(e.boundingClientRect.height, innerHeight)) { if (!DWELL.has(id)) DWELL.set(id, now); }
    else if (DWELL.has(id)) dwellEnd(id, now - DWELL.get(id), e.target);
  }
}, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] }) : null;
function dwellEnd(id, ms, el) {
  DWELL.delete(id);
  const p = findPost(id); if (!p || p.mine || document.hidden) return;
  S.seenP[id] = Math.min(6e5, (S.seenP[id] || 0) + Math.round(ms));
  const ks = Object.keys(S.seenP); if (ks.length > 600) for (const k of ks.slice(0, ks.length - 500)) delete S.seenP[k];
  const v = el?.querySelector('video'), dur = v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration * 1000 : p.video || p.vid || p.isVid ? 10000 : 0;
  const w = dwell(ms, dur);
  if (w > 0 && !DWOK.has(id)) { DWOK.add(id); learnFrom(p, w); }
  else if (w < 0 && !DWSKIP.has(id) && !DWOK.has(id)) { DWSKIP.add(id); learnFrom(p, w); }
  clearTimeout(tasteT); tasteT = setTimeout(save, 1500);
}
function dwellAll() { const now = performance.now(); for (const [id, t0] of [...DWELL]) dwellEnd(id, now - t0, $('#post-' + CSS.escape(id))); }
document.addEventListener('visibilitychange', () => { if (document.hidden) dwellAll(); });
// mes abonnés (avec leur clé publique) : ceux pour qui part ma story « abonnés »
function fansTo() {
  const out = [];
  if (!boardOn || !S.me) return out;
  for (const uid of board.fansOf(S.me.id).keys()) { const p = board.people.get(uid); if (p?.pub && !isBlocked(p.by)) out.push({ uid, pub: p.pub }); }
  return out.slice(0, MAX_FANS);
}
const uidOf = u => NETP.get(u)?.uid || S.contacts[u]?.uid || null;
// quelqu'un s'abonne (ou se désabonne) : mes stories « abonnés » du moment repartent pour la nouvelle liste
// (seulement leur en-tête : la photo ne repart pas)
let fansT = 0;
function fansSoon() { clearTimeout(fansT); fansT = setTimeout(() => fansPush().catch(() => {}), 2500); }
// une de mes stories, prête à partir : sa photo ou sa vidéo, son son ajouté, et pour qui (mes abonnés du moment).
// Plus de 24 heures et pas « à la une » : sans sa photo (la réparation l'efface alors des relais).
async function fullStory(st) {
  const keep = Date.now() - st.ts < STORY_MS || !!st.hl, get = async id => id && keep ? (await idb.getMedia(id).catch(() => null))?.blob || null : null;
  return { ...st, blob: await get(st.mid), sound: await get(st.sid), ...(st.fo ? { to: fansTo() } : {}) };
}
async function fansPush() {
  const to = fansTo(), sig = to.map(x => x.uid).sort().join(',');
  for (const st of S.stories || []) {
    if (!st.fo || (Date.now() - st.ts > STORY_MS && !st.hl) || st.toSig === sig) continue;
    const r = await idb.getMedia(st.mid).catch(() => null); if (!r?.blob) continue;
    const snd = st.sid ? (await idb.getMedia(st.sid).catch(() => null))?.blob || null : null;
    if (await board.storyHead({ ...st, blob: r.blob, sound: snd, to }).catch(() => false)) { st.toSig = sig; save(); }
  }
}
function feed() {
  // « pour toi » : rangé par js/taste.js ; « plus récentes » : les vraies publications de la plus récente, puis les démos
  const posts = feedOrder([...MY, ...netList()].sort((a, b) => b.ts - a.ts).concat(POSTS).filter(p => !isBlocked(p.by)));
  shell({
    head: `<header class="top home"><button class="chip" data-act="mylang" aria-label="${esc(t('ed.lang'))}">${icon('globe')}${lc(S.me.lang)}</button>
      <span class="mast"><span class="brand">${LOGO}${WM}</span><small>${esc(today())}</small></span>
      ${meBtn()}</header>`,
    body: storiesBar() + composer() + duoCard() + (posts.length
      ? feedHTML(posts) + `<p class="end">${icon('check')} ${esc(t('feed.end'))}<br><small>${esc(t(DEMO ? 'feed.demo' : 'feed.public'))}</small></p>`
      : emptyFeed()),
    cls: 'feedv',
  });
  if (DWIO) { for (const el of $$('.post', app)) DWIO.observe(el); cleanup.push(() => { dwellAll(); DWIO.disconnect(); }); }
}
function postPage(id) {
  const p = findPost(id);
  if (!p) return feed();
  const a = person(p.by), by = esc(p.by), n = allComments(p).length, mine = p.by === S.me.user;
  shell({
    head: `<header class="top float"><button class="ib glass" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button><span class="sp"></span></header>`,
    nav: false, cls: 'feedv postv',
    body: `<div class="psbg" style="background-image:url('${esc(p.img)}')" aria-hidden="true"></div>
      ${postHTML(p, true)}
      <section class="pauth"><a href="#u/${by}" class="who">${avatar(a, 46)}<span><b>${by}</b><small dir="auto">${esc(a.name)} · ${esc(langSelf(a.lang))} · ${esc(ago(p.ts))}</small></span></a>
        ${mine ? '' : `<button class="btn ${S.follows[p.by] ? 'soft' : ''}" data-act="follow" data-u="${by}">${esc(t(S.follows[p.by] ? 'pf.followed' : 'pf.follow'))}</button>${PEOPLE[p.by] ? `<a class="ib" href="#chat/${by}" aria-label="${esc(t('pf.message'))}" title="${esc(t('pf.message'))}">${icon('chat')}</a>` : ''}`}</section>
      <section class="pconv"><h2 class="convt">${icon('chat')}<span>${esc(t('cm.title'))}</span><b id="pcn">${n || ''}</b></h2><div class="cms" id="pcms">${commentRows(p)}</div></section>
      <form class="cmf pcf" data-form="comment" data-id="${esc(id)}">${avatar(meP(), 32)}<input class="field" name="c" maxlength="500" placeholder="${esc(t('feed.addComment'))}" aria-label="${esc(t('feed.addComment'))}" autocomplete="off" dir="auto" required><button class="tbtn">${esc(t('feed.post'))}</button></form>`,
  });
}
function refreshPost(id) {
  const el = $('#post-' + CSS.escape(id)), p = findPost(id);
  if (el && p) { el.outerHTML = postHTML(p, el.classList.contains('solo')); hydrate($('#post-' + CSS.escape(id))); }
}

/* ---------- Le son des vidéos du fil ---------- */
// Une vidéo filmée par quelqu'un a son vrai son. Tant qu'on n'a pas demandé la traduction, on entend ce son
// d'origine : celui de la vidéo la plus visible (une seule à la fois). Son bouton coupe le son du fil, ou le
// donne à cette vidéo-là. Silence quand une story, la traduction ou la lecture d'une légende passe.
// Les navigateurs ne laissent jouer un son qu'après un premier toucher sur la page ; l'iPhone parfois seulement
// pendant un toucher : la vidéo reste alors muette, et son bouton remet le son.
const soundBtnHTML = () => `<button class="ib sm vsound" data-act="vsound" aria-label="${esc(t('feed.sound'))}">${icon('mute')}</button>`;
const VIS = new Map();
let SNDPREF = null; // la vidéo à qui on a donné le son en touchant son bouton
const SOUNDIO = 'IntersectionObserver' in window ? new IntersectionObserver(list => { for (const e of list) VIS.set(e.target, e.intersectionRatio); feedSound(); }, { threshold: [0, 0.3, 0.6, 0.9] }) : null;
function feedWatch(v) { if (SOUNDIO && !VIS.has(v)) { VIS.set(v, 0); SOUNDIO.observe(v); } }
const touched = () => navigator.userActivation ? navigator.userActivation.hasBeenActive : true;
function feedSound() {
  const quiet = S.set.feedMute || !touched() || document.hidden || story || STC || capOn || TALK;
  let best = null, r = 0.55;
  for (const [v, x] of VIS) {
    if (!v.isConnected) { VIS.delete(v); SOUNDIO?.unobserve(v); if (SNDPREF === v) SNDPREF = null; continue; }
    if (!quiet && x >= r) { best = v; r = x; }
  }
  if (!quiet && SNDPREF && (VIS.get(SNDPREF) || 0) >= 0.3) best = SNDPREF;
  for (const v of VIS.keys()) {
    if (TALK?.v === v) continue; // la traduction s'en occupe
    const on = v === best;
    if (v.muted === !on) continue;
    v.muted = !on;
    if (on) v.play().catch(e => { if (e?.name !== 'NotAllowedError') return; v.muted = true; v.play().catch(() => {}); soundBtns(); });
  }
  soundBtns();
}
function soundBtns() {
  for (const v of VIS.keys()) {
    const b = v.parentElement?.querySelector('.vsound'); if (!b) continue;
    const on = !v.muted;
    b.innerHTML = icon(on ? 'volume' : 'mute'); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', t(on ? 'feed.mute' : 'feed.sound'));
  }
}
document.addEventListener('visibilitychange', () => feedSound());
// le premier toucher sur la page permet le son : la vidéo à l'écran le prend tout de suite
document.addEventListener('pointerup', () => setTimeout(feedSound, 0), { once: true });

/* ---------- Vidéos qui parlent ---------- */
// Ce que dit la personne (écrit pendant qu'elle filmait, avec le moment) est lu dans ma langue, au bon moment.
// Si la traduction dure plus longtemps que la phrase d'origine, la vidéo attend la voix. « Voix d'origine » : sa
// langue à elle. Ses propres vidéos ont leur vrai son (baissé pendant la traduction) ; celles de démo n'en ont pas.
let TALK = null;
const langName = code => { try { return new Intl.DisplayNames([uiLang()], { type: 'language' }).of(String(code).split('-')[0]); } catch { return lc(code); } };
const postLang = p => p.lang || person(p.by).lang;
// une vidéo filmée par quelqu'un (la mienne ou celle d'un autre compte) a son vrai son ; celles de démo n'en ont pas
const realSound = p => !!(p.video || (p.net && p.isVid));
function talkBarHTML(p, k = null) {
  const lang = postLang(p), same = sameLang(lang, S.me.lang), id = esc(p.id);
  if (!k) return `<button class="talkb" data-act="talk" data-id="${id}">${icon(same ? 'chat' : 'translate')}<span>${esc(same ? t('vp.subs') : t('vp.listen', { lang: langName(S.me.lang) }))}</span></button>`;
  return `<button class="talkb on" data-act="talk" data-id="${id}" aria-label="${esc(t('vp.stop'))}">${icon('pause')}</button>`
    + (same ? '' : `<button class="talkb" data-act="talkmode" data-id="${id}">${icon(k.mode === 'tr' ? 'translate' : 'volume')}<span>${esc(t(k.mode === 'tr' ? 'vp.tr' : 'vp.orig'))} · ${lc(k.mode === 'tr' ? S.me.lang : lang)}</span></button>`);
}
async function talkStart(id) {
  if (TALK?.id === id) return talkStop();
  talkStop(); capStop();
  const p = findPost(id), box = $(`#post-${CSS.escape(id)} .pimg`), v = box && $('video', box);
  if (!p?.speech?.length || !v) return;
  speaker.unlock(); speaker.stop(); speaker.rate = S.set.rate;
  const lang = postLang(p), same = sameLang(lang, S.me.lang);
  const k = TALK = { id, p, box, v, lang, same, mode: same ? 'orig' : 'tr', next: 0, busy: false, lines: p.speech.map(([at, text]) => ({ at, text })) };
  if (!same) for (const l of k.lines) {
    l.trp = translate(l.text, lang, S.me.lang).then(x => polish(x, S.me.lang) || l.text, () => l.text).then(x => { l.tr = x; if (TALK === k && k.cur === l) talkSub(k); return x; });
  }
  box.classList.add('talking'); talkUI(k);
  // la vidéo part tout de suite, pendant le geste : sur iPhone, c'est la seule façon d'avoir son vrai son.
  // Si une traduction n'est pas encore là, la vidéo l'attend (talkTick).
  v.loop = false; v.currentTime = 0; v.volume = 1;
  v.muted = !realSound(p);
  v.onended = () => { if (TALK !== k) return; if (k.busy) k.endAfter = true; else talkStop(); };
  v.play().catch(e => { if (TALK !== k || e?.name !== 'NotAllowedError') return; v.muted = true; if (!k.held) v.play().catch(() => {}); });
  k.iv = setInterval(() => talkTick(k), 100);
  feedSound(); // les autres vidéos se taisent
}
// démo : la voix est toujours lue ; ma vidéo : seule la traduction est lue (sa vraie voix est dans le son)
const talkReads = k => !realSound(k.p) || k.mode === 'tr';
function talkTick(k) {
  if (TALK !== k) return;
  const due = k.lines[k.next];
  if (!due || k.v.currentTime < due.at) return;
  if (k.busy) { if (!k.v.paused) { k.v.pause(); k.held = true; } return; } // la phrase d'avant se dit encore : on attend
  k.next++;
  talkLine(k, due);
}
async function talkLine(k, l) {
  k.cur = l; talkSub(k);
  if (!talkReads(k)) return;
  k.busy = true;
  if (realSound(k.p)) duck(k, true);
  const text = k.mode === 'tr' ? (l.tr ?? await l.trp) : l.text;
  if (TALK !== k) return;
  await speaker.say(text, k.mode === 'tr' ? S.me.lang : k.lang, k.p.by, { cloud: PHONE });
  if (TALK !== k) return;
  k.busy = false; duck(k, false);
  if (k.endAfter) return talkStop();
  // la vidéo attendait la voix (ou le téléphone l'a arrêtée pour la lire) : elle repart
  if (k.held || (k.v.paused && !k.v.ended)) { k.held = false; k.v.play().catch(() => {}); }
}
// le vrai son de la vidéo baisse pendant la traduction ; sur iPhone, le volume ne se règle pas : on le coupe
function duck(k, on) {
  const v = k.v;
  if (on) { v.volume = 0.15; if (v.volume > 0.5 && !v.muted) { v.muted = true; k.ducked = true; } }
  else { v.volume = 1; if (k.ducked) { k.ducked = false; v.muted = false; } }
}
function talkSub(k) {
  const el = $('.tsub', k.box), l = k.cur; if (!el || !l) return;
  const tr = k.mode === 'tr', main = tr ? (l.tr ?? l.text) : l.text;
  el.hidden = false;
  el.innerHTML = `<b dir="auto">${esc(main)}</b>${tr && S.set.orig && l.tr && l.tr !== l.text ? `<small dir="auto">${esc(l.text)}</small>` : ''}`;
}
function talkUI(k, off = false) { const bar = $('.talkbar', k.box); if (bar) bar.innerHTML = talkBarHTML(k.p, off ? null : k); }
function talkStop() {
  const k = TALK; if (!k) return;
  TALK = null; clearInterval(k.iv); speaker.stop();
  const v = k.v; v.onended = null; v.loop = true; v.muted = true; v.volume = 1;
  if (v.isConnected) v.play().catch(() => {});
  k.box.classList.remove('talking');
  const s = $('.tsub', k.box); if (s) { s.hidden = true; s.innerHTML = ''; }
  talkUI(k, true);
  feedSound(); // plus de traduction : le son d'origine revient
}
function talkMode(id) {
  const k = TALK; if (!k || k.id !== id || k.same) return;
  k.mode = k.mode === 'tr' ? 'orig' : 'tr';
  speaker.stop(); // la phrase en cours s'arrête ; la suivante est dans l'autre voix
  talkUI(k); talkSub(k);
}

// « Écouter » sur une publication : sa légende lue dans ma langue, avec la voix de la personne.
let capOn = null;
function capStop() { if (capOn) { capOn.classList.toggle('on', false); capOn = null; speaker.stop(); } }
async function readCap(el) {
  const was = capOn; capOn = null; speaker.stop();
  for (const b of $$('.pbtn.hear.on')) b.classList.toggle('on', false);
  if (was === el) return;
  const p = findPost(el.dataset.id); if (!p?.text) return;
  talkStop(); speaker.unlock(); speaker.rate = S.set.rate;
  capOn = el; el.classList.add('on'); feedSound();
  const lang = postLang(p), same = sameLang(lang, S.me.lang);
  const text = same ? p.text : polish(await translate(p.text, lang, S.me.lang).catch(() => p.text), S.me.lang) || p.text;
  if (capOn === el) await speaker.say(text, same ? lang : S.me.lang, p.by, { cloud: PHONE });
  if (capOn === el) { capOn = null; el.classList.toggle('on', false); feedSound(); }
}

/* ---------- Stories : les miennes, celles des vrais comptes (24 heures) et celles de démo ---------- */
// Une story : une photo ou une vidéo, avec un texte que chacun lit dans sa langue. Elle part chiffrée sur
// l'espace partagé (js/board.js : putStory), s'efface d'elle-même au bout de 24 heures, et je sais qui l'a vue.
const myStories = () => (S.stories || []).filter(s => Date.now() - s.ts < STORY_MS);
const SURL = new Map(); // id d'une story d'un autre compte → adresse de sa photo ou de sa vidéo
function storyGroups() {
  const now = Date.now(), G = [], mine = myStories(), by = new Map();
  if (mine.length) G.push({ key: 'me', by: S.me.user, me: true, seen: true, cf: mine.some(s => s.cf), items: mine.map(s => ({ ...s, by: S.me.user, mine: true })) });
  for (const s of board.stories.values()) {
    if (now - s.ts >= STORY_MS || isBlocked(s.by) || s.by === S.me.user || PEOPLE[s.by]) continue;
    if (!by.has(s.by)) by.set(s.by, []);
    by.get(s.by).push({ ...s, net: true });
  }
  const net = [...by].map(([u, items]) => {
    items.sort((a, b) => a.ts - b.ts);
    return { key: u, by: u, net: true, items, last: items.at(-1).ts, seen: items.every(i => S.seenSt[i.id]), cf: items.some(i => i.cf && !S.seenSt[i.id]) };
  });
  net.sort((a, b) => a.seen - b.seen || b.last - a.last);
  G.push(...net);
  if (DEMO) for (const s of STORIES) if (!isBlocked(s.by)) G.push({ key: s.by, by: s.by, demo: true, live: !!s.live, seen: !!S.seen[s.by], items: [{ ...s, id: 'demo-' + s.by, demo: true, lang: person(s.by).lang }] });
  return G;
}
// « À la une » d'un compte : ses stories gardées, rangées par nom (la plus récente d'abord), chacune comme un groupe
function hlGroups(user) {
  const me = user === S.me?.user, by = new Map();
  const list = me ? (S.stories || []).filter(s => s.hl).map(s => ({ ...s, by: user, mine: true }))
    : [...board.stories.values()].filter(s => s.hl && s.by === user && !isBlocked(user)).map(s => ({ ...s, net: true }));
  for (const s of list) { if (!by.has(s.hl)) by.set(s.hl, []); by.get(s.hl).push(s); }
  return [...by].map(([name, items]) => {
    items.sort((a, b) => a.ts - b.ts);
    return { key: 'hl:' + name, by: user, me, net: !me, hl: name, seen: true, items, last: items.at(-1).ts };
  }).sort((a, b) => b.last - a.last);
}
const hlRow = user => {
  const G = hlGroups(user); if (!G.length) return '';
  return `<div class="hlrow" role="list" aria-label="${esc(t('hl.title'))}">${G.map(g => { const c = g.items.at(-1);
    return `<button class="hlc" role="listitem" data-act="hlopen" data-u="${esc(user)}" data-g="${esc(g.key)}"><span class="hli" style="background-image:url('${esc(c.thumb || '')}')"></span><b dir="auto">${esc(g.hl)}</b></button>`; }).join('')}</div>`;
};
// garder une de mes stories « à la une » : un nom déjà utilisé, ou un nouveau ; '' = la retirer, null = rien
function hlPick(cur) {
  const names = [...new Set((S.stories || []).map(s => s.hl).filter(Boolean))];
  return new Promise(res => {
    const el = sheet(`<h3>${esc(t('hl.add'))}</h3><p class="hint">${esc(t('hl.x'))}</p>
      ${names.length ? `<div class="hlnames">${names.map(n => `<button type="button" class="chip${n === cur ? ' on' : ''}" data-hl="${esc(n)}" dir="auto">${esc(n)}</button>`).join('')}</div>` : ''}
      <form class="hlnew" data-hlform><input class="field" name="n" maxlength="${HL_LEN}" autocomplete="off" dir="auto" placeholder="${esc(t('hl.newPh'))}" aria-label="${esc(t('hl.new'))}"><button class="btn">${esc(t('hl.new'))}</button></form>
      ${cur ? `<button type="button" class="btn ghost" data-hl="">${esc(t('hl.remove', { name: cur }))}</button>` : ''}`, { onClose: () => res(null) });
    const done = v => { if (curSheet) curSheet.onClose = null; closeSheet(); res(v); };
    el.addEventListener('click', e => { const b = e.target.closest('[data-hl]'); if (b) done(b.dataset.hl); });
    el.querySelector('[data-hlform]').addEventListener('submit', e => { e.preventDefault(); const v = cleanHl(e.target.n.value); if (v) done(v); else e.target.n.focus(); });
  });
}
let hlT = 0;
const hlSoon = user => { clearTimeout(hlT); hlT = setTimeout(() => { if (!story && decodeURIComponent(location.hash) === '#u/' + user) render(); }, 600); };
function storyRing(user) {
  const g = storyGroups().find(x => x.by === user);
  return g ? (g.seen && !g.me ? 'ring seen' : g.cf ? 'ring cf' : 'ring') : '';
}
const storyKey = user => user === S.me?.user ? 'me' : user;
let stBarT = 0;
function stBarSoon() { clearTimeout(stBarT); stBarT = setTimeout(refreshStoriesBar, 350); }
function refreshStoriesBar() {
  const el = $('.now'); if (!el || story) return;
  const html = storiesBar(), box = document.createElement('div'); box.innerHTML = html;
  const fresh = box.firstElementChild, list = $('.stories', el), x = list?.scrollLeft || 0;
  if (fresh && el.innerHTML !== fresh.innerHTML) { el.replaceWith(fresh); const l = $('.stories', fresh); if (l) l.scrollLeft = x; }
}
// mes stories de plus de 24 heures : effacées des relais et de l'appareil ; ce que j'ai vu, oublié après 2 jours
function purgeStories() {
  if (!S.me) return;
  const now = Date.now(), old = (S.stories || []).filter(s => now - s.ts >= STORY_MS && !s.hl); // « à la une » : gardées
  let ch = false;
  if (old.length && board.key) {
    for (const s of old) { board.dropStory(s.id, s.n || 1, undefined, s.an || 0); idb.delMedia(s.mid).catch(() => {}); if (s.sid) idb.delMedia(s.sid).catch(() => {}); }
    S.stories = S.stories.filter(s => !old.includes(s)); ch = true;
  }
  for (const [id, ts] of Object.entries(S.seenSt)) if (now - ts > 2 * STORY_MS) { delete S.seenSt[id]; ch = true; }
  for (const [id, ts] of Object.entries(S.stLiked || {})) if (now - ts > 2 * STORY_MS) { delete S.stLiked[id]; ch = true; }
  if (ch) { save(); stBarSoon(); }
}

/* ----- Ajouter une story : caméra ou galerie, puis un texte ----- */
// ST_CF : la story en préparation est pour les amis proches (bulle verte « Amis proches »)
let ST_CF = false;
function storyAdd(cf = false) {
  ST_CF = cf;
  if (cf && !closeTo().length) return closeFriends(() => { if (closeTo().length) storyAdd(true); }, true);
  if (cf) {
    const n = closeTo().length;
    return sheet(`<h3>${icon('star', 'cfi')} ${esc(t('cf.new'))}</h3>
      <button class="cfwho" data-act="closefriends">${closeStack(5)}<span>${esc(t('cf.newX', { n: fmtN(n) }))}</span><u>${esc(t('cf.change'))}</u></button>
      <div class="stpick"><label class="btn big cfgo">${icon('image')} ${esc(t('cf.gallery'))}<input type="file" accept="image/*,video/*" data-pick="story" hidden></label>
      <a class="btn big soft" href="#cam/story">${icon('camera')} ${esc(t('cam.open'))}</a></div>`);
  }
  sheet(`<h3>${esc(t('sy.new'))}</h3><p class="ask">${esc(t('sy.newX'))}</p>
    <div class="stpick"><a class="btn big" href="#cam/story">${icon('camera')} ${esc(t('cam.open'))}</a>
    <label class="btn big soft">${icon('image')} ${esc(t('cr.pick'))}<input type="file" accept="image/*,video/*" data-pick="story" hidden></label>
    <button class="btn soft cfopen" data-act="storyaddcf">${icon('star')} ${esc(t('cf.new'))}</button></div>`);
}
// les visages des amis proches, en petite pile
function closeStack(max) {
  const us = Object.keys(S.close || {}).filter(u => !isBlocked(u) && netTo(u));
  if (!us.length) return '';
  return `<span class="cfstack">${us.slice(0, max).map(u => avatar(person(u), 22)).join('')}${us.length > max ? `<i>+${us.length - max}</i>` : ''}</span>`;
}
async function storyFromFile(file) {
  if (/^image\//.test(file.type)) { const r = await shrinkImage(file, 1440); return storyCompose({ blob: r.blob, kind: 'img', w: r.w, h: r.h }); }
  if (!/^video\//.test(file.type)) return toast('✕');
  let f = file;
  if (f.size > MAX_MEDIA) {
    if (!canShrink() || f.size > BIG_IN) return toast(t('dm.tooBig'));
    const r = await lighten(f); if (!r) return;
    f = r.blob;
  }
  const v = await videoInfo(f);
  storyCompose({ blob: f, kind: 'vid', w: v.w, h: v.h, ms: v.ms, poster: v.poster });
}
let STC = null;
function storyCompose(m) {
  const cf = ST_CF; closeCompose(true); ST_CF = cf;
  const url = URL.createObjectURL(m.blob), el = document.createElement('div');
  el.className = 'stc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('sy.new'));
  el.innerHTML = `<div class="stcm">${m.kind === 'vid' ? `<video src="${url}" autoplay loop muted playsinline></video>` : `<img src="${url}" alt="">`}</div>
    <header><button class="ib" data-sc="x" aria-label="${esc(t('g.close'))}">${icon('close')}</button><span class="sp"></span><button class="stsb" data-sc="snd">${icon('music')} <span>${esc(t('snd.add'))}</span></button><span class="lc">${esc(lc(S.me.lang))}</span></header>
    <div class="stsnd" hidden></div><audio loop preload="auto" hidden></audio>
    <div class="stct"><textarea id="stctx" rows="1" maxlength="250" dir="auto" placeholder="${esc(t('sy.write'))}" aria-label="${esc(t('sy.write'))}"></textarea><small>${icon('translate')} ${esc(t('sy.writeX'))}</small></div>
    <footer>${ST_CF
      ? `<button class="cfwho dark" data-sc="cfl">${closeStack(5)}<span>${esc(t('cf.only'))}</span><u>${esc(t('cf.change'))}</u></button>
        <button class="btn big cfb" data-sc="cf">${icon('star')} <span class="cfbt">${esc(t('cf.share', { n: fmtN(closeTo().length) }))}</span> ${icon('send', 'flip')}</button>
        <button class="cfall" data-sc="go">${esc(t('cf.everyone'))}</button>`
      : `<div class="stcf"><button class="btn big cfb" data-sc="cf">${icon('star')} <span>${esc(t('cf.title'))}</span></button><button class="ib cfl" data-sc="cfl" aria-label="${esc(t('cf.edit'))}" title="${esc(t('cf.edit'))}">${icon('users')}</button></div>
      <button class="btn big" data-sc="go">${esc(t('sy.share'))} ${icon('send', 'flip')}</button>
      <small class="fohint">${icon('users')} ${esc(t('fo.who', { n: fmtN(boardOn ? board.fansOf(S.me.id).size : 0) }))}</small>`}</footer>`;
  layer.append(el);
  STC = { el, m, url, at: Date.now(), sound: null };
  requestAnimationFrame(() => el.classList.add('in'));
  feedSound();
  // ma vidéo, avec son son (on vient de toucher l'écran : c'est permis ; sinon elle reste muette)
  const pv = $('.stcm video', el);
  if (pv) { pv.muted = false; pv.play().catch(() => { pv.muted = true; pv.play().catch(() => {}); }); }
  const ta = $('#stctx', el), grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 180) + 'px'; };
  ta.addEventListener('input', grow);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-sc]'); if (!b) return;
    const k = b.dataset.sc;
    if (k === 'x') return closeCompose();
    if (k === 'go') return storyPublish(false);
    if (k === 'snd') return stcSoundSheet();
    if (k === 'snddel') return stcSetSound(null);
    if (k === 'cfl') return closeFriends(() => { // la liste a changé : le bouton et les visages suivent
      const b = $('.cfbt', el); if (b) b.textContent = t('cf.share', { n: fmtN(closeTo().length) });
      const s = $('.cfwho .cfstack', el), h = closeStack(5); if (s) s.outerHTML = h || ''; else if (h) $('.cfwho', el)?.insertAdjacentHTML('afterbegin', h);
    });
    if (k === 'cf') return closeTo().length ? storyPublish(true) : closeFriends(() => { if (closeTo().length) storyPublish(true); });
  });
}

/* ----- Amis proches : une story que seuls les comptes choisis peuvent voir ----- */
// Seuls les vrais comptes dont on connaît la clé publique peuvent recevoir la clé de la story.
const closeTo = () => Object.keys(S.close || {}).filter(u => !isBlocked(u)).map(netTo).filter(Boolean).slice(0, MAX_CLOSE);
function closeCandidates() {
  const seen = new Set(), out = [];
  for (const u of [...NETP.keys(), ...Object.keys(S.contacts), ...Object.keys(S.close || {})]) {
    if (seen.has(u) || u === S.me.user || PEOPLE[u] || isBlocked(u) || !netTo(u)) continue;
    seen.add(u); out.push(u);
  }
  return out.sort((a, b) => (!!S.close[b] - !!S.close[a]) || person(a).name.localeCompare(person(b).name));
}
function closeFriends(onDone, first = false) {
  const list = closeCandidates();
  const rows = list.map(u => { const p = person(u); return `<label class="cfrow" data-u="${esc(u)}" data-q="${esc((p.name + ' ' + u).toLowerCase())}">${avatar(p, 40)}<span><b dir="auto">${esc(p.name)}</b><small>@${esc(u)}</small></span><input type="checkbox" data-cf="${esc(u)}" ${S.close[u] ? 'checked' : ''}><i class="cfck">${icon('check')}</i></label>`; }).join('');
  const n = () => Object.keys(S.close).length;
  const el = sheet(`<h3>${icon('star', 'cfi')} ${esc(t('cf.title'))}</h3><p class="ask">${esc(t('cf.hint'))}</p>
    ${list.length > 6 ? `<input class="field cfq" type="search" placeholder="${esc(t('cf.search'))}" aria-label="${esc(t('cf.search'))}" autocomplete="off" dir="auto">` : ''}
    <div class="cfl">${rows || `<p class="empty">${esc(t('cf.none'))}</p>`}</div>
    <button class="btn big cfdone" data-cfdone>${esc(t(first ? 'cf.next' : 'cf.done'))} <span class="cfn">${n() ? n() : ''}</span></button>`, { cls: 'tall', onClose: () => { const f = onDone; onDone = null; f?.(); } });
  el.addEventListener('change', e => {
    const u = e.target.dataset.cf; if (!u) return;
    if (e.target.checked) S.close[u] = 1; else delete S.close[u];
    save(); $('.cfn', el).textContent = n() || ''; stBarSoon();
  });
  $('.cfq', el)?.addEventListener('input', e => { const q = e.target.value.trim().toLowerCase(); $$('.cfrow', el).forEach(r => { r.hidden = !!q && !r.dataset.q.includes(q); }); });
  $('[data-cfdone]', el).addEventListener('click', () => closeSheet());
}
function closeCompose(now) {
  const c = STC; if (!c) return;
  STC = null; ST_CF = false; c.el.classList.remove('in');
  for (const x of $$('audio, video', c.el)) x.pause();
  setTimeout(() => { c.el.remove(); URL.revokeObjectURL(c.url); if (c.sound) URL.revokeObjectURL(c.sound.url); }, now ? 0 : 300);
  feedSound();
}
/* ----- Le son d'une story : ma voix, ou un son du téléphone (30 secondes au plus) ----- */
// Il part avec la story (amis proches compris, même chiffrement) ; sur une vidéo, il remplace son son à elle.
function stcSoundUI() {
  const c = STC; if (!c) return;
  const box = $('.stsnd', c.el), a = $('audio', c.el), v = $('.stcm video', c.el), snd = c.sound;
  box.hidden = !snd;
  box.innerHTML = snd ? `${icon(snd.kind === 'voice' ? 'mic' : 'music')}<span dir="auto">${esc(snd.kind === 'voice' ? t('snd.mine') : snd.name || t('snd.title'))}</span><small>${esc(fmtDur(snd.ms))}</small><button class="ib sm" data-sc="snddel" aria-label="${esc(t('snd.del'))}">${icon('close')}</button>` : '';
  $('[data-sc=snd] span', c.el).textContent = t(snd ? 'snd.change' : 'snd.add');
  if (snd) { a.src = snd.url; a.currentTime = 0; a.play().catch(() => {}); if (v) { v.muted = true; v.currentTime = 0; } }
  else { a.pause(); a.removeAttribute('src'); if (v) { v.muted = false; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); } }
}
function stcSetSound(snd) {
  const c = STC; if (!c) return;
  if (c.sound) URL.revokeObjectURL(c.sound.url);
  c.sound = snd ? { ...snd, url: URL.createObjectURL(snd.blob) } : null;
  stcSoundUI();
}
function stcSoundSheet() {
  const c = STC; if (!c) return;
  const el = sheet(`<h3>${icon('music')} ${esc(t('snd.title'))}</h3><p class="ask">${esc(t('snd.ask'))}</p>
    <div class="stpick">${canRecord ? `<button class="btn big" data-sn="voice">${icon('mic')} ${esc(t('snd.voice'))}</button>` : ''}
    <label class="btn big soft">${icon('music')} ${esc(t('snd.file'))}<input type="file" accept="audio/*" data-sn="file" hidden></label>
    ${c.sound ? `<button class="btn soft" data-sn="del">${icon('trash')} ${esc(t('snd.del'))}</button>` : ''}</div>`);
  el.addEventListener('click', e => {
    const b = e.target.closest('button[data-sn]'); if (!b) return;
    if (b.dataset.sn === 'voice') return stcRecord();
    if (b.dataset.sn === 'del') { closeSheet(); stcSetSound(null); }
  });
  el.addEventListener('change', async e => {
    const f = e.target.files?.[0]; if (!f || !STC) return;
    closeSheet();
    if (f.size > 80 * 1024 * 1024) return toast(t('snd.big'));
    const r = await soundClip(f, SOUND_MS).catch(() => null);
    if (!r) return toast(t('snd.bad'));
    if (!STC) return;
    if (r.cut) toast(t('snd.cut'));
    stcSetSound({ blob: r.blob, ms: r.ms, kind: 'file', name: f.name.replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 40) });
  });
}
async function stcRecord() {
  closeSheet();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { if (micBlocked(e)) micHelp(() => { if (STC) stcRecord(); }); else toast(t('snd.bad')); return; }
  if (!STC) return stopStream(stream);
  $('audio', STC.el)?.pause();
  const pv = $('.stcm video', STC.el); if (pv) pv.muted = true;
  let done = false, el = null;
  const finish = async keep => {
    if (done) return; done = true;
    const r = await rec.stop(); stopStream(stream);
    if (curSheet?.el === el) closeSheet();
    if (!STC) return;
    if (!keep) return stcSoundUI();
    if (r.ms < 700 || !r.blob.size) { toast(t('snd.short')); return stcSoundUI(); }
    // le mp4 (Chrome, Safari) reste tel quel, bien plus léger ; le webm (Firefox), que l'iPhone lit mal, passe en WAV
    let blob = r.blob, ms = Math.min(r.ms, SOUND_MS);
    if (!/^audio\/mp4/.test(blob.type)) {
      const x = await soundClip(blob, SOUND_MS).catch(() => null);
      if (!x) { toast(t('snd.bad')); return stcSoundUI(); }
      blob = x.blob; ms = x.ms;
    }
    if (STC) stcSetSound({ blob, ms, kind: 'voice' });
  };
  const rec = recorder(stream, 'audio', {
    maxMs: SOUND_MS, onAuto: () => finish(true),
    onTick: ms => { const x = el && $('.sndt', el); if (x) x.textContent = fmtDur(ms); el?.querySelector('.sndrec')?.style.setProperty('--p', Math.min(1, ms / SOUND_MS)); },
  });
  el = sheet(`<div class="sndrec"><span class="sndpulse">${icon('mic')}</span><b class="sndt">0:00</b><small>${esc(t('snd.rec'))}</small><i class="sndbar"><b></b></i>
    <button class="btn big" data-sn="stop">${icon('check')} ${esc(t('snd.stop'))}</button></div>`, { onClose: () => finish(false) });
  $('[data-sn=stop]', el).addEventListener('click', () => finish(true));
}
async function storyPublish(close) {
  const c = STC; if (!c || c.busy) return;
  const to = close ? closeTo() : [];
  if (close && !to.length) return toast(t('cf.none'));
  c.busy = true; $$('[data-sc=go], [data-sc=cf]', c.el).forEach(b => { b.disabled = true; });
  const { m } = c, text = $('#stctx', c.el).value.trim();
  const src = m.kind === 'vid' ? m.poster || '' : c.url;
  let thumb = src ? await thumbOf(src, 200, 0.62).catch(() => '') : '';
  if (thumb.length > 28000) thumb = await thumbOf(src, 120, 0.5).catch(() => '');
  const st = { id: board.newId('s'), ts: Date.now(), mid: await saveMedia(m.blob), mt: m.blob.type || (m.kind === 'vid' ? 'video/mp4' : 'image/jpeg'), w: m.w || 0, h: m.h || 0, dur: m.kind === 'vid' ? Math.round(m.ms || 0) : 0, text, lang: S.me.lang, thumb, n: chunksOf(m.blob.size) };
  if (close) Object.assign(st, { cf: true, ck: newStoryKey(), to }); // sa clé et la liste du moment : la réparation la republie pour les mêmes
  else Object.assign(st, { fo: true, ck: newStoryKey() }); // « abonnés » : sa clé, pour mes abonnés (la liste suit les abonnements)
  const nFans = boardOn ? board.fansOf(S.me.id).size : 0;
  const snd = c.sound; // le son ajouté : gardé sur l'appareil à côté de la photo, et envoyé avec elle
  if (snd) Object.assign(st, { sid: await saveMedia(snd.blob), sms: snd.ms, an: chunksOf(snd.blob.size) });
  S.stories = [...(S.stories || []), st]; save();
  closeCompose();
  if (/^#?(home)?$/.test(location.hash)) refreshStoriesBar(); else location.hash = '#home';
  toast(close ? t('cf.sent', { n: fmtN(to.length) }) : nFans > 1 ? t('fo.sent', { n: fmtN(nFans) }) : nFans ? t('fo.sent1') : t('fo.none'));
  if (m.blob.size > MAX_MEDIA) return;
  await openBoard();
  const fans = close ? to : fansTo();
  if (!await board.putStory({ ...st, to: fans, blob: m.blob, sound: snd?.blob }).catch(() => false)) toast(t('cr.later'));
  else if (!close) { st.toSig = fans.map(x => x.uid).sort().join(','); save(); }
}

/* ----- Regarder : toucher à droite = suivante, à gauche = précédente, garder le doigt = pause,
         glisser vers le bas = fermer, sur le côté = personne suivante ----- */
let story = null;
// une animation qui se termine toujours : si le navigateur la gèle (page en arrière-plan, économie d'énergie),
// elle est menée à sa fin, sinon la story resterait coupée à la taille de sa bulle
function anim(el, kf, opt) {
  const a = el.animate(kf, opt);
  setTimeout(() => { try { if (a.playState === 'running') a.finish(); } catch { /* déjà fini */ } }, (opt.duration || 300) + 300);
  return a;
}
const RTL = () => document.documentElement.dir === 'rtl';
// le son ajouté à une story : le mien est sur l'appareil, celui des autres arrive en morceaux
async function storySnd(it) {
  if (it.mine) return mediaURL(it.sid);
  const k = it.id + '-a';
  if (SURL.has(k)) return SURL.get(k);
  const b = await board.storySound(it.id).catch(() => null);
  if (!b) return '';
  const u = URL.createObjectURL(b); SURL.set(k, u);
  return u;
}
// le son démarre quand la photo est là (ou quand la vidéo joue), et pas avant d'être arrivé
function stSndGo(seq) {
  const s = story; if (!s || s.seq !== seq || !s.ready || !s.sndSrc || s.paused.size) return;
  const a = s.aud; a.muted = s.muted;
  try { a.currentTime = s.isVid ? s.vid.currentTime : s.elapsed / 1000; } catch { /* pas encore prêt */ }
  a.play().catch(e => { if (e?.name !== 'NotAllowedError' || story?.seq !== seq) return; s.muted = true; a.muted = true; muteUI(); a.play().catch(() => {}); });
}
async function storySrc(it) {
  if (it.demo) return it.img;
  if (it.mine) return mediaURL(it.mid);
  if (SURL.has(it.id)) return SURL.get(it.id);
  const b = await board.file(it.id).catch(() => null);
  if (!b) return '';
  const u = URL.createObjectURL(b); SURL.set(it.id, u);
  return u;
}
function openStory(key, from, groups) {
  const G = groups || storyGroups(), gi = G.findIndex(g => g.key === key);
  if (gi < 0) return;
  closeStory(true, 'replace');
  const el = document.createElement('div');
  el.className = 'story';
  dbg('story ouverte ' + dbgVV()); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  layer.append(el);
  const vid = document.createElement('video');
  vid.playsInline = true; vid.preload = 'auto'; vid.muted = !!S.set.stMute;
  // le lecteur du son ajouté, « réveillé » pendant ce toucher : l'iPhone le laissera jouer le son arrivé plus tard
  const aud = new Audio(); aud.preload = 'auto'; aud.src = SILENT; aud.play().then(() => aud.pause(), () => {});
  const g = G[gi], first = g.net ? Math.max(0, g.items.findIndex(i => !S.seenSt[i.id])) : 0;
  story = { el, G, gi, ii: first, vid, aud, muted: !!S.set.stMute, hasSnd: false, sndSrc: '', paused: new Set(), elapsed: 0, last: 0, dur: 6000, ready: false, raf: 0, seq: 0 };
  feedSound();
  stShow(0);
  // elle s'ouvre depuis sa bulle
  const r = from?.getBoundingClientRect?.(), b = el.getBoundingClientRect();
  if (r && r.width && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ins = `inset(${Math.max(0, r.top - b.top)}px ${Math.max(0, b.right - r.right)}px ${Math.max(0, b.bottom - r.bottom)}px ${Math.max(0, r.left - b.left)}px round 14px)`;
    anim(el, [{ clipPath: ins, opacity: 0.6 }, { clipPath: 'inset(0 0 0 0 round 0px)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
  } else anim(el, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' });
  bindStoryGestures(el);
  story.raf = requestAnimationFrame(stTick);
  story.comT = setInterval(stComTick, SC_MS);
  document.addEventListener('visibilitychange', stVis);
}
const stVis = () => stPause('hidden', document.hidden);
function stPause(why, on) {
  const s = story; if (!s) return;
  if (on) s.paused.add(why); else s.paused.delete(why);
  s.el.classList.toggle('held', s.paused.has('hold'));
  if (s.sndSrc) { if (s.paused.size) s.aud.pause(); else if (s.ready && !s.aud.ended) s.aud.play().catch(() => {}); }
  if (!s.isVid) return;
  if (s.paused.size) s.vid.pause();
  else if (s.vid.getAttribute('src') && !s.vid.ended) s.vid.play().catch(() => {});
}
function stTick(now) {
  const s = story; if (!s) return;
  s.raf = requestAnimationFrame(stTick);
  const dt = Math.min(120, now - (s.last || now)); s.last = now;
  let p;
  if (s.isVid) p = s.vid.duration > 0 && isFinite(s.vid.duration) ? s.vid.currentTime / s.vid.duration : (s.dur ? s.vid.currentTime * 1000 / s.dur : 0);
  else { if (s.ready && !s.paused.size) s.elapsed += dt; p = s.elapsed / s.dur; }
  if (s.bar) s.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, p))})`;
  if (s.ready && !s.paused.size && (p >= 1 || (s.isVid && s.vid.ended)) && !stTyping()) stNext();
}
function stShow(dir) {
  const s = story; if (!s) return;
  const g = s.G[s.gi], it = g?.items[s.ii];
  if (!it) return closeStory(false, 'end');
  const seq = ++s.seq, a = person(g.by), lang = it.lang || a.lang, isVid = !it.demo && /^video\//.test(it.mt || '');
  s.isVid = isVid; s.ready = false; s.elapsed = 0;
  s.dur = isVid ? (it.dur || 15000) : Math.min(9000, 5200 + (it.text || '').length * 35) + (g.live ? 3000 : 0);
  s.vid.pause(); s.vid.onended = s.vid.onplaying = s.vid.onloadedmetadata = null;
  s.aud.pause(); s.aud.onloadedmetadata = null; s.sndSrc = '';
  s.hasSnd = !it.demo && !!(it.mine ? it.sid : it.au);
  // une photo avec un son reste le temps du son (30 s au plus)
  if (s.hasSnd && !isVid) s.dur = Math.max(s.dur, Math.min(SOUND_MS, it.sms || it.au?.ms || 0));
  // vue : retenue (anneau gris), et la personne le saura
  if (it.demo) { if (!S.seen[g.by]) { S.seen[g.by] = 1; save(); } }
  else if (it.net && !S.seenSt[it.id]) { S.seenSt[it.id] = Date.now(); save(); openBoard().then(() => board.view(it.id)).catch(() => {}); }
  const x = it.text ? tr(it.text, lang, 'stext') : null;
  const views = g.me ? board.views.get(it.id)?.size || 0 : 0;
  s.ci = 0; s.el.classList.remove('pub');
  if (!it.demo && !g.me) openBoard().then(() => board.watchStory(it.id)).catch(() => {}); // ses commentaires
  const liked = !!S.stLiked?.[it.id], dm = t('sy.reply', { name: a.name.split(' ')[0] });
  const foot = g.me
    ? `<button class="sviews" data-sx="views">${icon('users')} <span>${esc(t('sy.views', { n: fmtN(views) }))}</span>${stLikesChip(it.id)}</button><span class="sp"></span><button class="ib" data-sx="add" aria-label="${esc(t('sy.add'))}" title="${esc(t('sy.add'))}">${icon('add')}</button>`
    : `${g.live ? `<a class="btn golive" href="#demo/${esc(g.by)}">${icon('waves')} ${esc(t('feed.liveNow', { name: a.name.split(' ')[0] }))}</a>` : ''}
       <div class="sreact" aria-label="${esc(t('sk.title'))}">${['❤️', '😂', '😮', '😢', '👏', '🔥'].map(e => `<button type="button" data-sx="emo" data-e="${e}" aria-label="${e}">${e}</button>`).join('')}</div>
       ${it.demo ? '' : `<div class="smode" role="group" aria-label="${esc(t('sc.who'))}"><button type="button" data-sx="mode" data-m="dm" aria-pressed="true">${icon('lock')} ${esc(t('sc.priv'))}</button><button type="button" data-sx="mode" data-m="pub" aria-pressed="false">${icon('users')} ${esc(t(it.cf ? 'sc.allCf' : 'sc.all'))}</button></div>`}
       <form class="sreply" data-form="sreply" data-dm="${esc(dm)}"><input name="r" maxlength="500" autocomplete="off" dir="auto" placeholder="${esc(dm)}" aria-label="${esc(dm)}"><button class="ib" aria-label="${esc(t('g.send'))}">${icon('send', 'flip')}</button></form>
       <button type="button" class="ib slike${liked ? ' on' : ''}" data-sx="like" aria-pressed="${liked}" aria-label="${esc(t('sc.like'))}" title="${esc(t('sc.like'))}">${icon('heart')}</button>
       ${it.demo ? '' : `<button type="button" class="ib scom" data-sx="com" aria-pressed="false" aria-label="${esc(t('sc.write'))}" title="${esc(t('sc.write'))}">${icon('chat')}</button>`}`;
  s.el.innerHTML = `<div class="sbox">
    <div class="smedia${isVid || !it.demo ? ' wait' : ''}" ${it.thumb ? `style="--th:url('${esc(it.thumb)}')"` : ''}><span class="spin"></span></div>
    <div class="bars">${g.items.map((_, k) => `<i class="${k < s.ii ? 'done' : ''}"><b></b></i>`).join('')}</div>
    <header><a href="#u/${esc(g.by)}">${avatar(a, 32)}<b dir="auto">${esc(g.me ? t('feed.yourStory') : a.name.split(' ')[0])}</b></a>${it.ts ? `<time>${esc(agoShort(it.ts))}</time>` : ''}<span class="lc">${esc(lc(lang))}</span>${g.me ? '' : demoTag(g.by)}${it.cf ? `<span class="cfbadge" title="${esc(t(g.me ? 'cf.mineX' : 'cf.theirsX'))}">${icon('star')} ${esc(t('cf.title'))}</span>` : ''}<span class="sp"></span>
      ${isVid || s.hasSnd ? `<button class="ib" data-sx="mute" aria-label="${esc(t(s.hasSnd ? 'snd.title' : 'sy.sound'))}" aria-pressed="${!s.muted}">${icon(s.muted ? 'mute' : 'volume')}</button>` : ''}
      ${g.me ? `<button class="ib${it.hl ? ' on' : ''}" data-sx="hl" aria-label="${esc(t('hl.add'))}" title="${esc(t('hl.add'))}" aria-pressed="${!!it.hl}">${icon('bookmark')}</button><button class="ib" data-sx="del" aria-label="${esc(t('feed.delete'))}" title="${esc(t('feed.delete'))}">${icon('trash')}</button>` : ''}
      <button class="ib" data-sx="close" aria-label="${esc(t('g.close'))}">${icon('close')}</button></header>
    <button class="tap prev" data-sx="prev" aria-label="${esc(t('sy.prev'))}"></button><button class="tap next" data-sx="next" aria-label="${esc(t('sy.next'))}"></button>
    ${x ? `<div class="scap">${x.body}${x.note}<button class="slisten" data-sx="listen">${icon('volume')} ${esc(t('feed.listen'))}</button></div>` : ''}
    <div class="scoms" aria-live="polite"></div>
    <footer class="sfoot">${foot}</footer></div>`;
  s.bar = $$('.bars i', s.el)[s.ii]?.firstElementChild || null;
  stComDraw();
  hydrate(s.el);
  const box = $('.sbox', s.el);
  if (dir && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const d = dir * (RTL() ? -1 : 1);
    anim(box, [{ transform: `perspective(1100px) translateX(${d * 46}%) rotateY(${d * -38}deg) scale(.9)`, opacity: 0.35 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.85,.25,1)' });
  }
  const media = $('.smedia', s.el);
  storySrc(it).then(src => {
    if (!story || story.seq !== seq) return;
    if (!src) { media.classList.add('fail'); s.ready = true; return; }
    if (isVid) {
      const v = s.vid;
      v.onloadedmetadata = () => { if (isFinite(v.duration) && v.duration > 0) s.dur = v.duration * 1000; media.classList.toggle('fit', v.videoWidth / (v.videoHeight || 1) > 0.7); };
      v.onplaying = () => { if (story?.seq !== seq) return; s.ready = true; media.classList.remove('wait'); stSndGo(seq); };
      v.onended = () => { if (story?.seq === seq && !s.paused.size) stNext(); };
      v.muted = s.muted || s.hasSnd; // un son ajouté remplace celui de la vidéo
      v.src = src; v.currentTime = 0; media.prepend(v);
      // le son n'est pas permis sans toucher (iPhone) : la vidéo part sans le son, un bouton le remet
      if (!s.paused.size) v.play().catch(e => { if (e?.name !== 'NotAllowedError' || story?.seq !== seq) return; s.muted = true; v.muted = true; muteUI(); if (!story.paused.size) v.play().catch(() => {}); });
    } else {
      const img = new Image(); img.alt = '';
      img.onload = () => { if (story?.seq !== seq) return; media.classList.remove('wait'); media.classList.toggle('fit', img.naturalWidth / img.naturalHeight > 0.7); media.prepend(img); s.ready = true; stSndGo(seq); };
      img.onerror = () => { if (story?.seq === seq) { media.classList.add('fail'); s.ready = true; } };
      img.src = src;
    }
  });
  if (s.hasSnd) storySnd(it).then(u => {
    if (!story || story.seq !== seq || !u) return;
    s.sndSrc = u; s.aud.src = u;
    s.aud.onloadedmetadata = () => { if (story?.seq === seq && !isVid && isFinite(s.aud.duration) && s.aud.duration > 0) s.dur = Math.max(s.dur, Math.min(SOUND_MS, s.aud.duration * 1000)); };
    stSndGo(seq);
  });
  // la suivante est préparée pendant qu'on regarde celle-ci
  const nx = g.items[s.ii + 1] || s.G[s.gi + 1]?.items[0];
  if (nx && !nx.mine && !/^video\//.test(nx.mt || '')) storySrc(nx).then(u => { if (u) new Image().src = u; });
}
function muteUI() { const b = $('[data-sx=mute]', story?.el); if (b) { b.innerHTML = icon(story.muted ? 'mute' : 'volume'); b.setAttribute('aria-pressed', String(!story.muted)); } }
function stNext() {
  const s = story; if (!s) return;
  if (s.ii < s.G[s.gi].items.length - 1) { s.ii++; stShow(0); } else stGroup(1);
}
function stPrev() {
  const s = story; if (!s) return;
  if (s.ii > 0) { s.ii--; stShow(0); }
  else if (s.gi > 0) stGroup(-1);
  else { s.elapsed = 0; if (s.isVid) s.vid.currentTime = 0; if (s.sndSrc) s.aud.currentTime = 0; }
}
function stGroup(d) {
  const s = story; if (!s) return;
  const gi = s.gi + d;
  if (gi < 0 || gi >= s.G.length) return closeStory(false, 'end');
  s.gi = gi;
  const g = s.G[gi];
  s.ii = g.net ? Math.max(0, g.items.findIndex(i => !S.seenSt[i.id])) : 0;
  stShow(d);
}
// En train d'écrire une réponse : le champ de la story a le focus (le clavier est ouvert)
const stTyping = () => { const s = story, a = document.activeElement; return !!s && !!a && s.el.contains(a) && a.matches('input'); };
// Ce qui ferme une story sans que la personne l'ait demandé : jamais pendant qu'elle écrit
const ST_AUTO = new Set(['render', 'end', '?']);
function closeStory(now, why = '?') {
  const s = story; if (!s) return;
  if (ST_AUTO.has(why) && stTyping()) { dbg(`story gardée (${why}, en train d'écrire) ${dbgWho()}`); return; }
  dbg(`story fermée (${why}) ${dbgWho()}`);
  story = null;
  cancelAnimationFrame(s.raf); clearInterval(s.comT); s.vid.pause(); s.vid.removeAttribute('src');
  s.aud.pause(); s.aud.removeAttribute('src');
  document.removeEventListener('visibilitychange', stVis);
  feedSound();
  if (s.paused.has('speak')) speaker.stop();
  const key = s.G[s.gi]?.key, bub = key && $(`.stories [data-g="${CSS.escape(key)}"]`);
  let gone = false;
  const done = () => { if (gone) return; gone = true; s.el.remove(); if (!R && /^#?(home)?$/.test(location.hash)) refreshStoriesBar(); };
  if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  s.el.style.pointerEvents = 'none';
  const r = bub?.getBoundingClientRect(), b = s.el.getBoundingClientRect(), box = $('.sbox', s.el);
  const from = box?.style.transform || 'none';
  if (box) box.style.transform = '';
  const a = r && r.width && r.bottom > 0 && r.top < innerHeight
    ? s.el.animate([{ clipPath: 'inset(0 0 0 0 round 0px)', transform: from, opacity: 1 }, { clipPath: `inset(${r.top - b.top}px ${b.right - r.right}px ${b.bottom - r.bottom}px ${r.left - b.left}px round 14px)`, transform: 'none', opacity: 0.4 }], { duration: 320, easing: 'cubic-bezier(.3,.7,.2,1)' })
    : s.el.animate([{ transform: from, opacity: 1 }, { transform: 'translateY(30%) scale(.86)', opacity: 0 }], { duration: 260, easing: 'ease-in' });
  a.onfinish = done; a.oncancel = done; setTimeout(done, 700);
}
function bindStoryGestures(el) {
  let x0 = 0, y0 = 0, axis = null, down = false, holdT = 0, held = false, dx = 0, dy = 0;
  const box = () => $('.sbox', el);
  el.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('header, .sfoot, .scap button, a')) return;
    down = true; axis = null; held = false; dx = dy = 0; x0 = e.clientX; y0 = e.clientY;
    clearTimeout(holdT);
    holdT = setTimeout(() => { held = true; stPause('hold', true); }, 200);
  });
  el.addEventListener('pointermove', e => {
    if (!down) return;
    dx = e.clientX - x0; dy = e.clientY - y0;
    if (!axis && Math.hypot(dx, dy) > 12) { axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x'; clearTimeout(holdT); stPause('hold', true); try { el.setPointerCapture(e.pointerId); } catch { /* rien */ } }
    const b = box(); if (!b || !axis) return;
    if (axis === 'y') { const k = Math.max(0, dy); b.style.transform = `translateY(${k}px) scale(${1 - Math.min(k, 600) / 1600})`; el.style.setProperty('--dim', String(Math.max(0, 1 - k / 500))); }
    else b.style.transform = `translateX(${dx * 0.9}px) rotateY(${dx / -24}deg)`;
  });
  const up = () => {
    if (!down) return;
    down = false; clearTimeout(holdT);
    const b = box();
    if (axis === 'y' && dy > 110) { stPause('hold', false); return closeStory(false, 'swipe'); }
    if (axis === 'x' && Math.abs(dx) > 70) { if (b) b.style.transform = ''; stPause('hold', false); return stGroup((dx < 0) !== RTL() ? 1 : -1); }
    if (axis && b) { const f = b.style.transform; b.style.transform = ''; el.style.removeProperty('--dim'); anim(b, [{ transform: f }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,1.3,.4,1)' }); }
    stPause('hold', false);
    if (axis || held) return;
    const r = el.getBoundingClientRect(), left = (x0 - r.left) < r.width * 0.33;
    if (left !== RTL()) stPrev(); else stNext();
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', () => { if (down) { dx = dy = 0; axis = axis || 'x'; up(); } });
  el.addEventListener('contextmenu', e => e.preventDefault());
  // le clavier qui s'ouvre ne doit pas faire glisser la story hors de l'écran
  el.addEventListener('scroll', e => { if (e.target !== document && e.target.scrollTop) e.target.scrollTop = 0; }, true);
  // en écrivant, la story reste visible, en entier, au-dessus du clavier (--kb : la hauteur du clavier)
  const vv = window.visualViewport;
  const kb = () => el.style.setProperty('--kb', (vv ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0) + 'px');
  el.addEventListener('focusin', e => { if (e.target.matches('input')) { dbg('clavier : champ touché ' + dbgVV()); stPause('input', true); el.classList.add('typing'); kb(); vv?.addEventListener('resize', kb); } });
  el.addEventListener('focusout', e => { if (e.target.matches('input')) setTimeout(() => { if (!el.contains(document.activeElement) || !document.activeElement?.matches('input, [data-sx=mode], [data-sx=emo]')) { dbg('clavier : champ quitté'); stPause('input', false); el.classList.remove('typing'); vv?.removeEventListener('resize', kb); el.style.removeProperty('--kb'); } }, 120); });
  // « En privé » / « Pour tous » : on choisit sans fermer le clavier
  el.addEventListener('mousedown', e => { if (e.target.closest('[data-sx=mode]')) e.preventDefault(); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-sx]'); if (!b || !story) return;
    const k = b.dataset.sx, s = story, g = s.G[s.gi], it = g.items[s.ii];
    if (b.classList.contains('tap') && e.detail !== 0) return; // le doigt est déjà géré (pointerup)
    if (k === 'close') return closeStory(false, 'x');
    if (k === 'next') return stNext();
    if (k === 'prev') return stPrev();
    if (k === 'mute') {
      s.muted = !s.muted; S.set.stMute = s.muted; save();
      s.vid.muted = s.muted || s.hasSnd; s.aud.muted = s.muted;
      if (!s.muted && !s.paused.size) { // pendant le toucher : le son est permis partout
        if (s.isVid && !s.hasSnd) s.vid.play().catch(() => {});
        if (s.sndSrc && s.ready && !s.aud.ended) s.aud.play().catch(() => {});
      }
      return muteUI();
    }
    if (k === 'add') { closeStory(true, 'add'); return storyAdd(); }
    if (k === 'emo') { buzz(10); return stReply('', b.dataset.e); }
    if (k === 'like') {
      const on = !S.stLiked[it.id];
      if (on) S.stLiked[it.id] = Date.now(); else delete S.stLiked[it.id];
      save(); buzz(on ? 15 : 8);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      if (on) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
      if (!it.demo) openBoard().then(() => board.storyLike(it.id, on)).catch(() => {});
      return;
    }
    if (k === 'com') return stMode(!s.el.classList.contains('pub')); // le champ du bas : message privé <-> commentaire que tous voient
    if (k === 'mode') return stMode(b.dataset.m === 'pub');
    if (k === 'cdel') {
      const c = board.stComs.get(it.id)?.get(b.dataset.c); if (!c) return;
      stPause('sheet', true);
      const yes = await ask(t('sc.delQ'), t('feed.delete'));
      stPause('sheet', false);
      if (yes) { board.storyUncomment(it.id, c.id); stComDraw(); }
      return;
    }
    if (k === 'listen') {
      const text = $('.stext', s.el)?.textContent || it.text; if (!text) return;
      speaker.unlock(); speaker.stop(); stPause('speak', true); b.classList.add('on');
      const same = sameLang(it.lang || person(g.by).lang, S.me.lang);
      await speaker.say(text, same ? it.lang || person(g.by).lang : S.me.lang, g.by, { cloud: PHONE }).catch(() => {});
      b.classList.remove('on'); return stPause('speak', false);
    }
    if (k === 'views') {
      stPause('sheet', true);
      const lk = board.stLikes.get(it.id), l = [...(board.views.get(it.id)?.entries() || [])].map(([uid, v]) => ({ ...v, lk: !!lk?.has(uid) })).sort((a, b2) => b2.lk - a.lk || b2.ts - a.ts);
      sheet(`<h3>${esc(t('sy.viewsT'))}</h3><div class="svl">${l.map(v => `<a class="row" href="#u/${esc(v.by)}">${avatar(person(v.by), 36)}<span><b dir="auto">${esc(v.name)}</b><small>@${esc(v.by)} · ${esc(agoShort(v.ts))}</small></span>${v.lk ? `<span class="svlk" title="${esc(t('sc.liked'))}">${icon('heart')}</span>` : ''}</a>`).join('') || `<p class="empty">${esc(t('sy.noViews'))}</p>`}</div>`, { onClose: () => stPause('sheet', false) });
      return;
    }
    if (k === 'hl') {
      stPause('sheet', true);
      const name = await hlPick(it.hl || '');
      stPause('sheet', false);
      if (name === null) return;
      const mine = (S.stories || []).find(x => x.id === it.id); if (!mine) return;
      if (name) mine.hl = name; else delete mine.hl;
      it.hl = mine.hl; save();
      toast(name ? t('hl.added', { name }) : t('hl.removed'));
      b.classList.toggle('on', !!name); b.setAttribute('aria-pressed', String(!!name));
      // l'en-tête repart, avec ou sans « à la une » (la photo ne repart pas) ; retirée et vieille de plus de 24 h : effacée
      if (!name && Date.now() - mine.ts >= STORY_MS) {
        g.items.splice(s.ii, 1); purgeStories();
        if (!g.items.length) { s.G.splice(s.gi, 1); return closeStory(false, 'del'); }
        s.ii = Math.min(s.ii, g.items.length - 1); return stShow(0);
      }
      if (boardOn) fullStory(mine).then(f => f.blob && board.storyHead(f)).catch(() => {});
      return;
    }
    if (k === 'del') {
      stPause('sheet', true);
      if (!await ask(t('sy.delQ'), t('feed.delete'))) return stPause('sheet', false);
      stPause('sheet', false);
      const mine = (S.stories || []).find(x => x.id === it.id);
      if (mine) { if (boardOn) board.dropStory(mine.id, mine.n || 1, undefined, mine.an || 0); idb.delMedia(mine.mid).catch(() => {}); if (mine.sid) idb.delMedia(mine.sid).catch(() => {}); S.stories = S.stories.filter(x => x.id !== it.id); save(); }
      g.items.splice(s.ii, 1);
      if (!g.items.length) { s.G.splice(s.gi, 1); return closeStory(false, 'del'); }
      s.ii = Math.min(s.ii, g.items.length - 1); return stShow(0);
    }
  });
  el.addEventListener('submit', e => {
    e.preventDefault();
    // le clavier reste ouvert et la story reste là : on peut répondre en privé, puis commenter pour tous
    const f = e.target, v = f.r.value.trim(); if (!v) return;
    f.r.value = ''; f.r.focus();
    if (el.classList.contains('pub')) return stComment(v);
    stReply(v);
  });
}
/* ----- Commentaires d'une story : en petit, en bas à droite ; plusieurs : chacun 2 secondes, puis le suivant ----- */
const SC_MS = 2000;
function stComList(it) {
  if (!it || it.demo) return [];
  return [...(board.stComs.get(it.id)?.values() || [])].filter(c => !isBlocked(c.by)).sort((a, b) => a.ts - b.ts);
}
function stComDraw() {
  const s = story, box = s && $('.scoms', s.el); if (!box) return;
  const g = s.G[s.gi], it = g?.items[s.ii], l = stComList(it);
  if (!l.length) { box.innerHTML = ''; return; }
  s.ci = (s.ci || 0) % l.length;
  const c = l[s.ci], mine = c.uid === S.me.id, a = mine ? meP() : person(c.by), x = tr(c.text, c.lang || a.lang);
  const del = mine || g.me; // l'auteur du commentaire, ou celui de la story
  box.innerHTML = `<div class="scm${del ? ' can' : ''}"${del ? ` data-sx="cdel" data-c="${esc(c.id)}" role="button" tabindex="0" title="${esc(t('sc.del'))}"` : ''}>${avatar(a, 22)}<span><b dir="auto">${esc((a.name || c.by).split(' ')[0])}</b> ${x.body}</span>${l.length > 1 ? `<i>${s.ci + 1}/${l.length}</i>` : ''}${del ? icon('trash', 'scx') : ''}</div>`;
}
function stComTick() {
  const s = story; if (!s || s.paused.size) return;
  if (stComList(s.G[s.gi]?.items[s.ii]).length < 2) return;
  s.ci = (s.ci || 0) + 1; stComDraw();
}
async function stComment(text) {
  const s = story; if (!s) return;
  const it = s.G[s.gi].items[s.ii]; if (it.demo) return;
  await openBoard().catch(() => {});
  const c = { id: board.newId('q'), story: it.id, text, lang: S.me.lang, ts: Date.now() };
  board.storyComment(c).catch(() => {});
  if (story !== s) return;
  s.ci = Math.max(0, stComList(it).findIndex(x => x.id === c.id)); stComDraw();
  toast(t('sc.sent'));
}
// à qui va ce que j'écris sous une story : à son auteur seul (message privé), ou à tous ceux qui la voient
function stMode(pub) {
  const s = story; if (!s) return;
  const f = $('.sreply', s.el); if (!f) return;
  s.el.classList.toggle('pub', pub);
  $('[data-sx=com]', s.el)?.setAttribute('aria-pressed', String(pub));
  for (const x of $$('[data-sx=mode]', s.el)) x.setAttribute('aria-pressed', String((x.dataset.m === 'pub') === pub));
  f.r.placeholder = pub ? t('sc.write') : f.dataset.dm; f.r.setAttribute('aria-label', f.r.placeholder);
  f.r.focus();
}
// sur ma story : combien l'ont aimée
function stLikesChip(id) { const n = board.stLikes.get(id)?.size || 0; return n ? ` <span class="slk">${icon('heart')} ${esc(fmtN(n))}</span>` : ''; }
// une réponse à sa story part en message privé, avec une petite image de la story
async function stReply(text, emoji) {
  const s = story; if (!s) return;
  const g = s.G[s.gi], it = g.items[s.ii];
  const src = it.thumb || (it.demo ? it.img : '');
  const re = src ? await thumbOf(src, 96, 0.55).catch(() => '') : '';
  const m = emoji ? { kind: 'sticker', emoji } : { text };
  if (re && re.length < 7000) m.re = re;
  if (!PEOPLE[g.by] && !netTo(g.by)) return toast(t('ms.notYet', { name: person(g.by).name }));
  pushDm(g.by, m);
  toast(t('sy.sent', { name: person(g.by).name.split(' ')[0] }));
  if (emoji) { const fx = document.createElement('span'); fx.className = 'semo'; fx.textContent = emoji; s.el.append(fx); setTimeout(() => fx.remove(), 1100); }
}

/* ---------- Commentaires ---------- */
function commentRows(p) {
  return allComments(p).map(c => {
    const a = person(c.by), x = tr(c.text, c.lang || a.lang, '', true);
    return `<div class="cm${c.by === S.me.user ? ' me' : ''}">${avatar(a, 32)}<div><p><a href="#u/${esc(c.by)}"><b>${esc(c.by)}</b></a> ${x.body}</p>${x.note}</div></div>`;
  }).join('') || `<p class="empty">${esc(t('cm.empty'))}</p>`;
}
function commentsSheet(id) {
  const p = findPost(id); if (!p) return;
  const el = sheet(`<h3>${esc(t('cm.title'))}</h3><div class="cms">${commentRows(p)}</div>
    <form class="cmf" data-form="comment" data-id="${esc(id)}">${avatar(meP(), 32)}<input class="field" name="c" maxlength="500" placeholder="${esc(t('feed.addComment'))}" aria-label="${esc(t('feed.addComment'))}" autocomplete="off" dir="auto" required><button class="tbtn">${esc(t('feed.post'))}</button></form>`, { cls: 'tall', onClose: () => refreshPost(id) });
  hydrate(el);
}

/* ---------- Explorer ---------- */
function explore() {
  const tiles = [];
  tiles.push(...netList());
  POSTS.forEach((p, i) => { tiles.push(p); if (EXTRA[i]) tiles.push(EXTRA[i]); if (EXTRA[i + 12]) tiles.push(EXTRA[i + 12]); });
  tiles.splice(0, tiles.length, ...tiles.filter(p => !isBlocked(p.by)));
  const seen = new Map(); // langues présentes, dans l'ordre d'apparition : [code court, nom dans la langue]
  for (const p of tiles) { const L = p.lang || person(p.by).lang; if (!seen.has(tlOf(L))) seen.set(tlOf(L), langSelf(L)); }
  const langs = [...seen];
  shell({
    head: `<header class="top"><label class="searchbar">${icon('search')}<input id="q" type="search" placeholder="${esc(t('ex.search'))}" aria-label="${esc(t('ex.search'))}" autocomplete="off"></label>${meBtn()}</header>`,
    body: `<div id="res"></div><div id="eg"><div class="lfil" role="group" aria-label="${esc(t('ed.lang'))}">${[['', t('ex.all')], ...langs].map(([l, name], i) => `<button class="chip${i ? '' : ' on'}" data-act="exlang" data-l="${esc(l)}" aria-pressed="${!i}" dir="auto">${esc(name)}</button>`).join('')}</div>`
      + (tiles.length ? '' : `<p class="empty">${esc(t('ex.empty'))}</p>`)
      + `<div class="grid ex">${tiles.map((p, i) => { const L = p.lang || person(p.by).lang; return `<a href="#post/${esc(p.id)}" class="${i % 6 === 1 || i % 6 === 3 ? 'tall' : ''}" data-l="${esc(tlOf(L))}">${tileImg(p)}<span class="lc">${lc(L)}</span></a>`; }).join('')}</div></div>`,
  });
  const q = $('#q'), res = $('#res'), grid = $('#eg');
  q.addEventListener('input', () => {
    const s = q.value.trim().toLowerCase();
    grid.hidden = !!s;
    if (!s) { res.innerHTML = ''; return; }
    const people = [...[...NETP.keys()].map(u => [u, person(u)]), ...(DEMO ? Object.entries(PEOPLE) : [])].filter(([u, p]) => !isBlocked(u) && (u + ' ' + p.name + ' ' + (p.city || '') + ' ' + ll(p.lang)).toLowerCase().includes(s));
    const rooms = PUBLIC_ROOMS.filter(r => t(r.key).toLowerCase().includes(s));
    res.innerHTML = (people.length ? `<h4 class="sec">${esc(t('ex.people'))}</h4>` + people.map(([u, p]) => `<a class="row" href="#u/${esc(u)}">${avatar({ ...p, user: u }, 44)}<span><b>${esc(u)}</b><small>${esc(p.name)} · ${esc(ll(p.lang))}</small></span></a>`).join('') : '')
      + (rooms.length ? `<h4 class="sec">${esc(t('ex.rooms'))}</h4>` + rooms.map(r => `<a class="row" href="#room/${r.id}"><span class="rdot" style="--c:${r.hue}">${icon('waves')}</span><span><b>${esc(t(r.key))}</b></span></a>`).join('') : '')
      || `<p class="empty">${esc(t('ex.none'))}</p>`;
  });
}

/* ---------- Profil ---------- */
// vignette d'une grille : la photo d'une autre personne arrive floue, puis nette
const tileImg = p => p.net && !p.ready && !p.isVid
  ? `<img ${p.img ? `src="${esc(p.img)}" ` : ''}alt="" class="netph ${esc(p.filter || '')}" data-net="${esc(p.id)}">`
  : `<img src="${esc(p.img)}" alt="" loading="lazy" class="${esc(p.filter || '')}">`;
function profile(user) {
  const mine = user === S.me.user, net = !mine && !PEOPLE[user] && NETP.has(user);
  if (!mine && !demoU(user) && !net) return explore();
  const p = person(user);
  const all = mine ? MY : net ? netList().filter(x => x.by === user) : [...POSTS, ...EXTRA].filter(x => x.by === user);
  const pinned = (mine ? myPins() : p.pinned || []).map(id => all.find(x => x.id === id)).filter(Boolean);
  const posts = [...pinned, ...all.filter(x => !pinned.includes(x))];
  // abonnés : les vrais pour un vrai compte (publiés dans l'espace partagé) ; inventés pour les comptes de démo
  const uid = mine ? S.me.id : net ? uidOf(user) : null, fans = uid && boardOn ? board.fansOf(uid) : new Map();
  const followers = mine ? fans.size : net ? fans.size + (S.follows[user] && !fans.has(S.me.id) ? 1 : 0) : p.followers + (S.follows[user] ? 1 : 0);
  const following = mine ? Object.values(S.follows).filter(Boolean).length : net ? (uid && boardOn ? board.followingOf(uid).length : 0) : 120 + (p.followers % 280);
  const bio = mine ? { body: `<span dir="auto">${richHtml(S.me.bio || '')}</span>`, note: '' } : tr(p.bio || '', p.lang, '', true);
  const more = `<button class="ib" data-act="usermenu" data-u="${esc(user)}" aria-label="${esc(t('rp.more'))}">${icon('more')}</button>`;
  if (!mine && isBlocked(user)) {
    return shell({
      head: topBar(esc(p.user), { back: true, right: more }),
      body: `<section class="prof blockedp">${avatar(p, 86)}<b class="pname" dir="auto">${esc(p.name)}</b><p class="hint">${icon('block')} ${esc(t('rp.youBlocked'))}</p>
        <button class="btn soft" data-act="unblock" data-u="${esc(user)}">${esc(t('rp.unblock'))}</button></section>`,
    });
  }
  shell({
    head: topBar(esc(p.user), { back: !mine, right: mine ? `<a class="ib" href="#saved" aria-label="${esc(t('sv.title'))}" title="${esc(t('sv.title'))}">${icon('bookmark')}</a><a class="ib" href="#settings" aria-label="${esc(t('pf.settings'))}">${icon('sliders')}</a>` : more }),
    body: `<section class="prof">
      <div class="ptop">${storyRing(user) ? `<button class="plain" data-act="story" data-g="${esc(storyKey(user))}" aria-label="${esc(t('sy.see', { name: p.name.split(' ')[0] }))}">${avatar(p, 92, storyRing(user))}</button>` : avatar(p, 92)}</div>
      <div class="pid"><b class="pname" dir="auto">${esc(p.name)}</b><span class="handle" dir="ltr">@${esc(user)}</span>${mine ? '' : demoTag(user)}<span class="speaks">${icon('globe')} ${esc(t('pf.speaks', { lang: ll(p.lang, true) }))}</span></div>
      ${net && user.includes('~') ? `<p class="hint twin" role="note">${icon('flag')} ${esc(t('pf.twin', { u: user.split('~')[0] }))}</p>` : ''}
      ${bio.body ? `<p class="bio">${bio.body}</p>${bio.note}` : ''}
      <div class="stats"><span><b>${fmtN(posts.length)}</b>${esc(t('pf.posts'))}</span><span><b>${fmtN(followers)}</b>${esc(t('pf.followers'))}</span><span><b>${fmtN(following)}</b>${esc(t('pf.following'))}</span></div>
      ${hlRow(user)}
      <div class="pbtns">${mine
        ? `<a class="btn soft" href="#edit">${esc(t('pf.edit'))}</a><a class="btn soft" href="#settings">${esc(t('pf.settings'))}</a><div id="drpf" class="dwrap">${drLink()}</div><a class="pwl" href="#words">${icon('translate')}<span>${esc(t('wd.title'))}</span><b>${fmtN(S.words.length)}</b>${icon('back', 'rot')}</a>`
        : net ? `<button class="btn ${S.follows[user] ? 'soft' : ''}" data-act="follow" data-u="${esc(user)}">${esc(t(S.follows[user] ? 'pf.followed' : 'pf.follow'))}</button>${netTo(user) ? `<a class="btn soft" href="#chat/${esc(user)}">${esc(t('pf.message'))}</a>` : ''}`
        : `<button class="btn ${S.follows[user] ? 'soft' : ''}" data-act="follow" data-u="${esc(user)}">${esc(t(S.follows[user] ? 'pf.followed' : 'pf.follow'))}</button><a class="btn soft" href="#chat/${esc(user)}">${esc(t('pf.message'))}</a><a class="btn soft" href="#vcall/${esc(user)}" aria-label="${esc(t('call.video'))}" title="${esc(t('call.video'))}">${icon('video')}</a><a class="btn soft" href="#demo/${esc(user)}" aria-label="${esc(t('pf.call'))}" title="${esc(t('pf.call'))}">${icon('phone')}</a>`}</div>
    </section>
    <h2 class="gtab">${icon('grid')}<span>${esc(t('pf.posts'))}</span></h2>
    ${posts.length ? `<div class="grid pg">${posts.map(x => `<a href="#post/${esc(x.id)}">${tileImg(x)}${x.video || x.isVid || x.vid ? `<span class="vbadge">${icon('play')}</span>` : ''}${pinned.includes(x) ? `<span class="pinb" title="${esc(t('pn.label'))}" aria-label="${esc(t('pn.label'))}">${icon('pin')}</span>` : ''}</a>`).join('')}</div>`
      : `<a class="emptyp" href="#create">${icon('image')}<b>${esc(t('pf.empty'))}</b></a>`}`,
  });
  if (mine) drRefresh();
}

/* ---------- #mot : les publications qui le portent (dans leur légende) ---------- */
// Celles que l'appli connaît : les miennes et celles que les relais ont apportées (rien de plus n'est demandé).
function tagPage(enc) {
  let w = ''; try { w = tagNorm(decodeURIComponent(enc || '')); } catch {}
  if (!/^[\p{L}\p{M}\p{N}_]{1,40}$/u.test(w)) return explore();
  const posts = [...MY, ...netList(), ...POSTS].filter(p => !isBlocked(p.by) && tagsOf(p.text).has(w)).sort((a, b) => b.ts - a.ts);
  shell({
    head: topBar(`<span dir="auto">#${esc(w)}</span>`, { back: true }),
    body: posts.length
      ? `<p class="hint pad tagh">${esc(t('tg.count', { n: fmtN(posts.length) }))}</p><div class="grid pg">${posts.map(x => `<a href="#post/${esc(x.id)}">${tileImg(x)}${x.video || x.isVid || x.vid ? `<span class="vbadge">${icon('play')}</span>` : ''}</a>`).join('')}</div>`
      : `<p class="empty">#<br>${esc(t('tg.empty', { tag: '#' + w }))}</p>`,
    cls: 'tagv',
  });
}

/* ---------- Épinglées : 3 de mes publications en tête de mon profil, chez tout le monde (dans ma fiche signée) ---------- */
// seulement les miennes qui sont parties sur le réseau ; une publication effacée sort de la liste
// « function » et non « const » : le réseau lit me() (donc les épinglées) dès le démarrage, pour mes contacts, avant cette
// ligne. En « const », l'appli ne démarrait plus du tout chez qui avait des contacts (v62).
function myPins() { return (S.me?.pinned || []).filter(id => MY.some(p => p.id === id && !p.local)).slice(0, MAX_PINNED); }
function pinPost(id) {
  const cur = myPins(), on = cur.includes(id);
  if (!on && cur.length >= MAX_PINNED) return toast(t('pn.max'));
  S.me.pinned = on ? cur.filter(x => x !== id) : [id, ...cur];
  save(); boardOn && board.profile().catch(() => {}); backupNow(false).catch(() => {});
  toast(t(on ? 'pn.unpinned' : 'pn.pinned'));
  render();
}
async function delPost(id) {
  if (!await ask(t('feed.delete') + ' ?', t('feed.delete'))) return;
  const p = MY.find(x => x.id === id);
  await idb.del(id).catch(() => {}); MY = MY.filter(x => x.id !== id);
  if (p && !p.local) board.drop(id, chunksOf(mediaSize(p))); // effacée aussi chez les autres
  if (S.me.pinned?.includes(id)) { S.me.pinned = S.me.pinned.filter(x => x !== id); save(); boardOn && board.profile().catch(() => {}); }
  render();
}

/* ---------- Enregistrés : rien ne quitte l'appareil ---------- */
// S.saved[id] : true (avant la v48) ou { at, by, ts, text, thumb } ; 300 au plus
const SAVED_MAX = 300;
async function savePost(id) {
  if (S.saved[id]) { delete S.saved[id]; save(); refreshPost(id); return; }
  const p = findPost(id); if (!p) return;
  const keys = Object.keys(S.saved);
  if (keys.length >= SAVED_MAX) { const old = keys.sort((a, b) => (S.saved[a].at || 0) - (S.saved[b].at || 0))[0]; delete S.saved[old]; }
  const snap = { at: Date.now(), by: p.by, ts: p.ts || 0, text: (p.text || '').slice(0, 140) };
  S.saved[id] = snap; save(); refreshPost(id); toast(t('feed.saved'));
  // la petite image : depuis la photo si elle est là (sinon l'aperçu flou qu'elle avait déjà)
  const src = (p.ready || !p.net) && !p.isVid && !p.video && !p.vid ? p.img : '';
  let th = src ? await thumbOf(src, 200, 0.6).catch(() => '') : '';
  if (!th && typeof p.thumb === 'string' && /^data:image\//.test(p.thumb)) th = p.thumb;
  if (!th && /^data:image\//.test(p.img || '')) th = p.img;
  if (th && th.length < 30000 && S.saved[id] === snap) { snap.thumb = th; save(); }
}
function savedPage() {
  const ids = Object.keys(S.saved).sort((a, b) => (S.saved[b].at || 0) - (S.saved[a].at || 0));
  const tile = id => {
    const p = findPost(id), s = S.saved[id];
    if (p && isBlocked(p.by)) return '';
    if (p) return `<a href="#post/${esc(id)}">${tileImg(p)}${p.video || p.isVid || p.vid ? `<span class="vbadge">${icon('play')}</span>` : ''}</a>`;
    if (s?.by && isBlocked(s.by)) return '';
    // pas (encore) arrivée : sa petite copie, un peu effacée
    return `<a href="#saved" class="svgone" data-act="savedgone" data-id="${esc(id)}" role="button" aria-label="${esc(t('sv.gone'))}">${s?.thumb ? `<img src="${esc(s.thumb)}" alt="">` : ''}<span>${icon('bookmark')}${s?.by ? `<b dir="ltr">@${esc(s.by)}</b>` : ''}</span></a>`;
  };
  const tiles = ids.map(tile).filter(Boolean);
  shell({
    head: topBar(esc(t('sv.title')), { back: true }),
    body: tiles.length ? `<p class="hint pad svh">${icon('lock')} ${esc(t('sv.private'))}</p><div class="grid pg">${tiles.join('')}</div>`
      : `<p class="empty">${icon('bookmark')}<br>${esc(t('sv.empty'))}</p>`,
    cls: 'savedv',
  });
}

/* ---------- Modifier le profil ---------- */
let EDIT = null;
function editProfile() {
  EDIT = EDIT || { av: S.me.av, avSmall: S.me.avSmall, lang: S.me.lang, color: S.me.color };
  shell({
    head: topBar(esc(t('ed.title')), { back: true }),
    nav: false,
    body: `<form class="stack pad" data-form="edit">
      <label class="avpick">${avatar({ ...S.me, av: EDIT.av, color: EDIT.color }, 96)}<span>${esc(t('ed.photo'))}</span><input type="file" accept="image/*" data-pick="edit" hidden></label>
      <div class="swatches">${COLORS.map(c => `<button type="button" class="sw ${c === EDIT.color ? 'on' : ''}" style="--c:${c}" data-act="ed-color" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>
      <label class="lbl">${esc(t('ob.name'))}<input class="field" name="name" maxlength="30" required value="${esc(S.me.name)}" dir="auto"></label>
      <label class="lbl">${esc(t('ob.user'))}<span class="at"><b>@</b><input class="field" name="user" maxlength="24" required pattern="[a-z0-9._]{3,24}" autocapitalize="none" value="${esc(S.me.user)}"></span></label>
      <label class="lbl">${esc(t('ed.bio'))}<textarea class="field" name="bio" maxlength="150" rows="3" dir="auto">${esc(S.me.bio || '')}</textarea></label>
      <div class="lbl">${esc(t('ed.lang'))}<button type="button" class="field pickl" data-act="ed-lang"><span class="lc">${lc(EDIT.lang)}</span> ${esc(LANG[EDIT.lang].name)} · ${esc(ll(EDIT.lang))}</button></div>
      <button class="btn big">${esc(t('ed.save'))}</button>
    </form>`,
  });
  cleanup.push(() => { if (!/^#edit/.test(location.hash)) EDIT = null; });
}

/* ---------- Réglages ---------- */
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function settings() {
  const s = S.set, hasVoice = !!speaker.voiceFor(S.me.lang);
  const tog = (k, label, hint = '') => `<label class="tog gi"><span><b>${esc(label)}</b>${hint ? `<small>${esc(hint)}</small>` : ''}</span><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}><i></i></label>`;
  shell({
    head: topBar(esc(t('st.title')), { back: true }),
    body: `<div class="pad set">
      ${installEvt ? `<button class="grp gi setapp" data-act="install"><span class="appic">${icon('download')}</span><span><b>${esc(t('st.install'))}</b></span>${icon('back', 'rot')}</button>` : ''}
      <h4 class="sec">${esc(t('ed.lang'))}</h4>
      <section class="grp">
        <button class="gi pickl" data-act="mylang"><span class="lc">${lc(S.me.lang)}</span><span><b dir="auto">${esc(LANG[S.me.lang].name)}</b><small dir="auto">${esc(ll(S.me.lang))}</small></span>${icon('back', 'rot')}</button>
        ${tog('orig', t('st.orig'))}
        ${tog('feedTr', t('st.feedTr'))}
        ${'Translator' in globalThis ? tog('device', t('st.device'), t('st.deviceHint')) : ''}
        <a class="gi pickl" href="#mt"><span class="lc">${icon('translate')}</span><span><b>${esc(t('st.mt'))}</b><small>${esc(t('st.mtX'))}</small></span>${icon('back', 'rot')}</a>
      </section>
      ${isAutoUi() ? `<p class="hint gh">${icon('translate')} ${esc(t('st.uiAuto'))}</p>` : ''}
      <h4 class="sec">${esc(t('st.look'))}</h4>
      <section class="grp">
        <div class="gi lk">
          <div class="lk-themes" role="radiogroup" aria-label="${esc(t('st.look'))}">${[['auto', 'contrast', 'st.thAuto'], ['light', 'sun', 'st.thDay'], ['dark', 'moon', 'st.thNight']].map(([v, ic, k]) =>
            `<label><input type="radio" name="theme" value="${v}" data-set="theme" ${(s.theme || 'auto') === v ? 'checked' : ''}>${icon(ic)}<span>${esc(t(k))}</span></label>`).join('')}</div>
          <div class="lk-pals" role="radiogroup" aria-label="${esc(t('st.colors'))}">${[['blue', 'st.pBlue'], ['sunset', 'st.pSunset'], ['lagoon', 'st.pLagoon'], ['rose', 'st.pRose']].map(([v, k]) =>
            `<label><input type="radio" name="pal" value="${v}" data-set="pal" ${(s.pal || 'blue') === v ? 'checked' : ''}><i class="pal-${v}"></i><span>${esc(t(k))}</span></label>`).join('')}</div>
        </div>
      </section>
      <h4 class="sec">${esc(t('st.voice'))}</h4>
      <section class="grp">
        ${tog('voice', t('st.voiceOn'))}
        <div class="gi rrow"><label class="rng"><span>${esc(t('st.rate'))} <output id="rv">${s.rate.toFixed(1)}×</output></span><input type="range" min="0.7" max="1.5" step="0.1" value="${s.rate}" data-set="rate"></label>
          <button class="btn soft sm" data-act="testvoice">${icon('volume')} ${esc(t('st.test'))}</button></div>
        ${tog('likeVoice', t('vx.like'), t('vx.likeHint'))}
        <button class="gi myvx" data-act="myvoice">${icon('mic')}<span><b>${esc(t('vx.mine'))}</b><small id="vxl">${esc(vxLabel(S.me.vf))}</small></span>${icon('back', 'rot')}</button>
      </section>
      ${hasVoice ? '' : `<p class="hint gh">${esc(t('st.noVoice'))}</p>`}
      <h4 class="sec">${esc(t('st.mode'))}</h4>
      <section class="grp">
        <div class="radio">
          <label class="gi"><input type="radio" name="mode" value="hands" data-set="mode" ${s.mode === 'hands' ? 'checked' : ''}><span><b>${esc(t('st.hands'))}</b><small>${esc(t('st.handsHint'))}</small></span></label>
          <label class="gi"><input type="radio" name="mode" value="ptt" data-set="mode" ${s.mode === 'ptt' ? 'checked' : ''}><span><b>${esc(t('st.ptt'))}</b><small>${esc(t('st.pttHint'))}</small></span></label>
        </div>
        ${tog('headset', t('st.headset'), t('st.headsetHint'))}
      </section>
      <h4 class="sec">${esc(t('st.safety'))}</h4>
      <section class="grp">
        ${MEET_ON ? tog('meetBlur', t('st.meetBlur'), t('st.meetBlurHint')) : ''}
        ${tog('receipts', t('st.receipts'), t('st.receiptsHint'))}
        <button class="gi pickl" data-act="lockset"><span class="lc">${icon('lock')}</span><span><b>${esc(t('lk.title'))}</b><small>${esc(t(S.lock?.hash ? 'lk.isOn' : 'lk.isOff'))}</small></span>${icon('back', 'rot')}</button>
        <div class="gi blks"><b class="lbl2">${esc(t('st.blocked'))}</b>
        ${Object.keys(S.blocked).length ? Object.entries(S.blocked).map(([id, b]) => `<div class="row blk">${avatar({ name: PEOPLE[id]?.name || b.name, color: PEOPLE[id]?.color || '#888' }, 36)}<span><b dir="auto">${esc(PEOPLE[id]?.name || b.name)}</b><small>${esc(ago(b.ts))}</small></span><button class="btn soft sm" data-act="unblock" data-u="${esc(id)}">${esc(t('rp.unblock'))}</button></div>`).join('') : `<p class="hint">${esc(t('st.noBlocked'))}</p>`}
        ${S.reports?.length ? `<p class="hint">${icon('flag')} ${esc(t('st.reports', { n: S.reports.length }))}</p>` : ''}</div>
      </section>
      <h4 class="sec">${esc(t('st.feed'))}</h4>
      <section class="grp">
        <div class="radio">
          <label class="gi"><input type="radio" name="feed" value="for" data-set="feed" ${s.feed !== 'new' ? 'checked' : ''}><span><b>${esc(t('st.feedFor'))}</b><small>${esc(t('st.feedForHint'))}</small></span></label>
          <label class="gi"><input type="radio" name="feed" value="new" data-set="feed" ${s.feed === 'new' ? 'checked' : ''}><span><b>${esc(t('st.feedNew'))}</b><small>${esc(t('st.feedNewHint'))}</small></span></label>
        </div>
        ${tog('see', t('st.see'), t('st.seeHint'))}
        <button class="gi gdanger" data-act="tastereset">${icon('trash')}<span>${esc(t('st.tasteReset'))}</span></button>
      </section>
      <h4 class="sec">${esc(t('st.privacy'))}</h4>
      <section class="grp">
        <p class="gi hint">${esc(t('st.privText'))}</p>
        <button class="gi gdanger" data-act="reset">${icon('trash')}<span>${esc(t('st.reset'))}</span></button>
        <button class="gi" data-act="words">${icon('lock')}<span>${esc(t('rc.title'))}</span></button>
        ${ADM_ME() ? `<button class="gi" data-act="goadmin">${icon('flag')}<span>${esc(t('ad.title'))}</span>${adUnread() ? `<b class="adbadge">${adUnread()}</b>` : ''}</button>`
          : ADMIN_CANDIDATES.includes(S.me.user) ? `<button class="gi" data-act="adcode">${icon('users')}<span>${esc(t('ad.code'))}</span></button>` : ''}
        <button class="gi" data-act="dbgsheet">${icon('flag')}<span>${esc(t('st.dbg'))}</span></button>
      </section>
      <div class="aboutl">${LOGO}${WM}</div>
      <p class="hint small gh">${esc(t('st.version', { v: VERSION }))} · ${esc(t('st.about'))} · ${esc(t('st.credits'))} <a href="img/credits.json" target="_blank" rel="noopener">credits</a></p>
    </div>`,
  });
}

/* ---------- Ma voix : la mesurer (6 secondes de lecture à voix haute) ---------- */
const VX_SEC = 6;
let VX = null;
function voiceSheet() {
  vxStop();
  VX = { state: S.me.vf ? 'done' : 'intro', res: S.me.vf || null, old: true };
  sheet(`<div class="vx" id="vx" aria-live="polite"></div>`, { cls: 'vxs', onClose: () => vxStop() });
  vxDraw();
}
function vxStop() {
  const v = VX; VX = null;
  if (!v) return;
  clearInterval(v.iv); v.m?.stop(); if (v.stream) stopStream(v.stream);
}
const vxOther = () => (LANG[S.me.lang]?.base === 'en' ? 'fr-FR' : 'en-US');
function vxDraw() {
  const v = VX, el = $('#vx'); if (!v || !el) return;
  const read = `<blockquote class="vxread" dir="auto">${esc(t('vx.read'))}</blockquote>`;
  if (v.state === 'intro' || v.state === 'fail') {
    el.innerHTML = `<h3>${esc(t('vx.mine'))}</h3>
      <p class="vxp">${esc(t(v.state === 'fail' ? 'vx.fail' : 'vx.intro'))}</p>${read}
      <button class="btn big" data-act="vxgo">${icon('mic')} ${esc(t(v.state === 'fail' ? 'vx.again' : 'vx.go'))}</button>
      <p class="hint small">${esc(t('vx.honest'))}</p>`;
  } else if (v.state === 'rec') {
    el.innerHTML = `<h3>${esc(t('vx.listening'))}</h3>${read}
      <div class="vxlvl" id="vxlvl" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <div class="vxbar" id="vxbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
      <button class="btn soft" data-act="vxstop">${esc(t('vx.stop'))}</button>`;
  } else {
    const d = describeVf(v.res), g = v.res.f0 < 165 ? 'm' : 'f';
    el.innerHTML = `<h3>${esc(t('vx.mine'))}</h3>
      <p class="vxres"><b>${esc(t('vx.p.' + d.pitch))}</b><span>${esc(t('vx.s.' + d.pace))}</span></p>
      <p class="vxnum">${v.res.f0} Hz · ${String(v.res.sr).replace('.', ',')} ${esc(t('vx.sps'))}</p>
      <p class="vxp">${esc(t(g === 'm' ? 'vx.doneM' : 'vx.doneF'))}</p>
      <div class="vxb"><button class="btn soft" data-act="vxhear">${icon('volume')} ${esc(t('vx.hear', { lang: ll(vxOther(), true) }))}</button>
      <button class="btn soft" data-act="vxgo">${esc(t('vx.redo'))}</button>
      ${v.old ? '' : `<button class="btn" data-act="vxok">${esc(t('vx.ok'))}</button>`}</div>
      <p class="hint small">${esc(t('vx.honest'))}</p>`;
  }
}
async function vxStart() {
  if (!navigator.mediaDevices?.getUserMedia) return toast(t('vm.noRec'));
  const prev = VX; if (!prev) return;
  clearInterval(prev.iv); prev.m?.stop(); if (prev.stream) stopStream(prev.stream);
  speaker.stop(); stopPlay();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { if (!micBlocked(e)) return toast(t('rm.micErr')); return micHelp(() => voiceSheet()); }
  if (VX !== prev) { stopStream(stream); return; } // la feuille a été fermée entre-temps
  const v = VX = { state: 'rec', stream, t0: Date.now(), lvl: 0 };
  v.m = voiceMeter(stream, { onLevel: l => { v.lvl = l; } });
  if (!v.m) { stopStream(stream); VX = { state: 'fail' }; vxDraw(); return toast(t('vm.noRec')); }
  vxDraw();
  v.iv = setInterval(() => {
    if (VX !== v) return clearInterval(v.iv);
    const p = Math.min(1, v.m.voiced / VX_SEC), bar = $('#vxbar');
    if (bar) { bar.style.setProperty('--p', p); bar.setAttribute('aria-valuenow', Math.round(p * 100)); }
    $('#vxlvl')?.style.setProperty('--l', Math.min(1, v.lvl * 9).toFixed(2));
    if (p >= 1 || Date.now() - v.t0 > 25000) vxFinish(v);
  }, 100);
}
function vxFinish(v) {
  clearInterval(v.iv);
  const r = v.m.stop(); stopStream(v.stream);
  if (VX !== v) return;
  VX = r ? { state: 'done', res: r } : { state: 'fail' };
  vxDraw();
}
async function vxHear() {
  const v = VX; if (!v?.res) return;
  speaker.unlock(); speaker.stop(); speaker.rate = S.set.rate;
  // « ! » : l'essai fait entendre la voix ressemblante, même si elle est coupée dans les réglages
  speaker.setProfile('!try', v.res);
  const to = vxOther(), text = t('vx.sample');
  const out = await translate(text, uiLang(), to).catch(() => null);
  if (VX !== v) return;
  speaker.say(out || text, out ? to : uiLang(), '!try', { cloud: PHONE });
}

/* ---------- Créer une publication ---------- */
let CR = null;
// Les filtres d'une photo à publier : les mêmes rendus que la caméra, appliqués à l'image elle-même (gradeImage) ; les
// anciennes publications gardent leur ancien filtre (classes .f1 à .f5).
function crThumbs() {
  const cr = CR; if (!cr?.img || cr.video || cr.thumbsOf === cr.img) return;
  cr.thumbsOf = cr.img; cr.thumbs = {};
  for (const c of FXC) if (c.id) gradeImage(cr.img, c.id, 220, 0.82).then(u => {
    if (CR !== cr || !u || cr.thumbsOf !== cr.img) return;
    cr.thumbs[c.id] = u; const im = $(`.filters [data-f="${c.id}"] img`); if (im) im.src = u;
  }, () => {});
}
function create() {
  CR = CR || { img: '', w: 0, h: 0, filter: '' };
  const pick = `<input type="file" accept="image/*,video/*" data-pick="post" hidden>`;
  if (CR.video && !CR.vurl) CR.vurl = URL.createObjectURL(CR.video);
  shell({
    head: topBar(esc(t('cr.title')), { back: true, act: 'crback', right: CR.img ? `<button class="tbtn" data-act="publish">${esc(t('cr.share'))}</button>` : '' }),
    nav: false,
    body: CR.img
      ? `<div class="crimg" style="aspect-ratio:${ratio(CR)}">${CR.video ? `<video src="${CR.vurl}" autoplay loop muted playsinline></video>` : `<img src="${CR.gimg || CR.img}" alt="">`}</div>
         ${CR.video ? `<section class="said2 pad" id="said2">${saidBox()}</section>` : ''}
         ${CR.video ? '' : `<div class="filters">${FXC.map(f => `<button class="${f.id === (CR.grade || '') ? 'on' : ''}" data-act="filter" data-f="${f.id}"><img src="${(f.id && CR.thumbs?.[f.id]) || CR.img}" alt=""><span>${esc(t('cam.c_' + (f.id || 'none')))}</span></button>`).join('')}</div>`}
         <div class="pad stack"><textarea class="field" id="cap" rows="3" maxlength="1000" placeholder="${esc(t('cr.caption'))}" aria-label="${esc(t('cr.caption'))}" dir="auto">${esc(CR.text || '')}</textarea>
         <input class="field" id="place" maxlength="60" placeholder="${esc(t('cr.place'))}" aria-label="${esc(t('cr.place'))}" value="${esc(CR.place || '')}" dir="auto">
         <div class="btns"><label class="btn soft">${icon('image')} ${esc(t('cr.pick'))}${pick}</label><a class="btn soft" href="#cam">${icon('camera')} ${esc(t('cam.open'))}</a></div>
         <div class="btns"><button class="btn soft" data-act="crdraft">${icon('draft')} ${esc(t('dr.save'))}</button><button class="btn big" data-act="publish">${icon('send', 'flip')} ${esc(t('cr.share'))}</button></div></div>`
      : `<div class="picks"><div id="drrow" class="dwrap">${drLink()}</div><label class="drop">${icon('image')}<b>${esc(t('cr.pick'))}</b><small>${esc(t('cr.pickHint'))}</small>${pick}</label>`
        + `<a class="drop cam" href="#cam">${icon('camera')}<b>${esc(t('cam.open'))}</b><small>${icon('sparkle')} ${esc(t('cam.hint'))}</small></a></div>`,
  });
  if (CR.img && !CR.video) crThumbs();
  drRefresh();
  // l'outil d'écriture a déjà servi ici : il écrit tout seul ce que je dis dans la vidéo
  if (CR.video && !CR.said?.length && !CR.auto && !CR.redub && canAuto && autoReady()) autoSaid();
  cleanup.push(() => {
    if (!CR) return;
    if (CR.redub) { CR.redub.L.stop(); CR.redub = null; }
    CR.text = $('#cap')?.value ?? CR.text; CR.place = $('#place')?.value ?? CR.place;
    if (!/^#(create|cam)/.test(location.hash)) {
      // on part sans avoir publié (retour du téléphone, autre onglet) : rien n'est perdu, ça va dans les brouillons
      const cr = CR; CR = null;
      if (cr.img) draftSave(cr, { quiet: true }).then(ok => { if (ok) toast(t('dr.saved')); });
    }
  });
}
/* ---------- Brouillons : ce qu'on n'a pas fini, gardé sur l'appareil (js/drafts.js) ---------- */
const drafts = makeDrafts(draftDb);
const DR = { n: 0, top: '' }; // combien de brouillons, et l'aperçu du plus récent (pour les rangées de la création et du profil)
// la rangée « Brouillons » (page de création, profil) : rien tant qu'il n'y en a pas
const drLink = () => DR.n
  ? `<a class="pwl dr" href="#drafts">${DR.top ? `<img class="drth" src="${esc(DR.top)}" alt="">` : icon('draft')}<span>${esc(t('dr.title'))}</span><b>${fmtN(DR.n)}</b>${icon('back', 'rot')}</a>` : '';
async function drRefresh() {
  try { const l = await drafts.list(); DR.n = l.length; DR.top = l[0]?.thumb || ''; } catch { DR.n = 0; DR.top = ''; }
  for (const id of ['drrow', 'drpf']) { const el = document.getElementById(id); if (el) el.innerHTML = drLink(); }
}
// Garde la publication en cours d'écriture. quiet : sans message d'erreur (départ automatique). Rend vrai si c'est gardé.
async function draftSave(cr, { quiet = false } = {}) {
  if (!cr?.img) return false;
  if (cr.grade && !cr.gimg && cr.gp) await cr.gp; // le rendu choisi finit de s'appliquer à la photo
  const r = await drafts.save(cr, () => thumbOf(cr.gimg || cr.img, 240, 0.7)).catch(() => ({ ok: false, why: 'space' }));
  if (!r.ok) { if (!quiet) toast(r.why === 'full' ? t('dr.full', { n: DRAFT_MAX }) : t('dr.noroom')); return false; }
  keepStorage(); // un brouillon est du travail : l'appareil ne doit pas l'effacer (iPhone : sinon, après une semaine sans ouvrir l'appli)
  drRefresh();
  return true;
}
// L'appli passe en arrière-plan pendant qu'on écrit une publication (un appel, un autre onglet, l'iPhone qui ferme la page) :
// le travail est gardé tout de suite (une publication gardée de nouveau sans changer de média ne réécrit pas la vidéo)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !CR?.img || !/^#create/.test(location.hash)) return;
  CR.text = $('#cap')?.value ?? CR.text; CR.place = $('#place')?.value ?? CR.place;
  draftSave(CR, { quiet: true });
});
function draftsPage() {
  shell({
    head: topBar(esc(t('dr.title')), { back: true }),
    nav: false,
    body: `<p class="hint pad svh">${icon('lock')} ${esc(t('dr.private'))}</p><div class="dgrid" id="dgrid"></div><p class="empty" id="dempty" hidden>${icon('draft')}<br>${esc(t('dr.empty'))}</p>`,
    cls: 'savedv',
  });
  drafts.list().catch(() => []).then(list => {
    const g = $('#dgrid'); if (!g) return;
    DR.n = list.length; DR.top = list[0]?.thumb || '';
    g.innerHTML = list.map(d => `<div class="dtile"><button class="dopen" data-act="draftopen" data-id="${esc(d.id)}" aria-label="${esc(t('dr.open'))}">${d.thumb ? `<img src="${esc(d.thumb)}" alt="">` : `<span class="dnone">${icon(d.kind === 'vid' ? 'play' : 'image')}</span>`}
      <small class="dwhen">${esc(agoShort(d.ts))}</small>
      <span class="dfoot">${d.kind === 'vid' ? `<b class="dkind">${icon('play')}${d.ms ? esc(fmtDur(d.ms)) : ''}</b>` : ''}<i dir="auto">${d.text ? esc(d.text) : esc(t('dr.nocap'))}</i></span></button>
      <button class="ddel" data-act="draftdel" data-id="${esc(d.id)}" aria-label="${esc(t('dr.del'))}">${icon('trash')}</button></div>`).join('');
    $('#dempty').hidden = list.length > 0;
  });
}
/* ---------- Ce que je dis dans ma vidéo : chacun l'écoutera traduit dans sa langue ---------- */
function saidBox() {
  const n = CR.said?.length || 0, r = CR.redub, a = CR.auto;
  const head = `<h4 class="kick">${esc(t('cr.saidT'))}</h4>`;
  if (r) return `${head}<p class="saidlive" id="saidlive" dir="auto">${esc(r.part || t('rm.listening'))}</p>
    <button class="btn soft" data-act="saidstop">${esc(t('vx.stop'))}</button>`;
  if (a?.busy) return `${head}<p class="saidlive auto" aria-live="polite"><span class="spin"></span><span id="autotx">${esc(autoLabel(a))}</span></p>
    <p class="hint">${esc(t('cr.autoPriv'))}</p>
    <button class="btn soft" data-act="autostop">${esc(t('g.cancel'))}</button>`;
  const go = canAuto && !n ? `<button class="btn" data-act="autogo">${icon('sparkle')} ${esc(t('cr.autoGo'))}</button>` : '';
  return `${head}${n ? `<ol class="saidl">${CR.said.map(([at, x]) => `<li><time>${fmtDur(at * 1000)}</time><span dir="auto">${esc(x)}</span></li>`).join('')}</ol>
      <p class="hint">${icon('translate')} ${esc(t('cr.said', { n }))}</p>` : `<p class="hint">${esc(t(canAuto && !autoReady() ? 'cr.autoX' : 'cr.saidX'))}</p>`}
    <div class="btns">${go}${canListen ? `<button class="btn soft" data-act="saidrec">${icon('mic')} ${esc(t(n ? 'cr.saidRedo' : 'cr.saidRec'))}</button>` : ''}<button class="btn soft" data-act="saidwrite">${icon('keyboard')} ${esc(t('cr.saidWrite'))}</button></div>`;
}
const autoLabel = a => a.step === 'load' ? t('cr.autoLoad', { pct: a.pct || 0 }) : t(a.step === 'work' ? 'cr.autoWork' : 'cr.autoRead');
// l'appli écrit seule ce que je dis dans ma vidéo (Whisper, sur l'appareil : rien n'est envoyé)
function autoSaid() {
  const cr = CR; if (!cr?.video || cr.auto?.busy || cr.redub || !canAuto) return;
  const a = cr.auto = { busy: true, step: 'read', pct: 0 };
  const stopped = new Promise(r => { a.stop = r; });
  drawSaid();
  const work = transcribe(cr.video, S.me.lang, (step, pct) => {
    if (cr.auto !== a) return;
    a.step = step; if (pct) a.pct = Math.max(a.pct, pct);
    const el = $('#autotx'); if (el && CR === cr) el.textContent = autoLabel(a);
  }).then(lines => {
    if (cr.auto !== a) return;
    if (!lines.length) toast(t('cr.saidNone'));
    else if (!cr.said?.length) cr.said = lines; // déjà écrit à la main entre-temps : on le garde
  }, () => { if (cr.auto === a) toast(t('cr.autoFail')); }).finally(() => { a.busy = false; if (CR === cr) drawSaid(); });
  a.p = Promise.race([work, stopped]);
}
function autoStop() {
  const a = CR?.auto; if (!a?.busy) return;
  CR.auto = { busy: false }; a.stop(); drawSaid(); // le travail continue à part ; son résultat est ignoré
}
const drawSaid = () => { const el = $('#said2'); if (el && CR) el.innerHTML = saidBox(); };
const crVideo = () => $('.crimg video');
const crDur = () => { const v = crVideo(); return v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : (CR?.ms || 15000) / 1000; };
// la vidéo repasse sans le son, et je redis ce que je dis : chaque phrase prend le moment où je la commence
function saidRec() {
  const v = crVideo();
  if (!v || !canListen || !CR || CR.redub) return;
  speaker.stop();
  const r = CR.redub = { out: [], at: -1, part: '' };
  v.loop = false; v.muted = true; v.currentTime = 0; v.play().catch(() => {});
  r.L = new Listener({
    lang: S.me.lang, commitMs: 800,
    onPartial: x => { if (CR?.redub !== r) return; if (x && r.at < 0) r.at = v.currentTime; r.part = x; const el = $('#saidlive'); if (el) el.textContent = x || t('rm.listening'); },
    onFinal: x => { const txt = polish(x, S.me.lang); if (txt) r.out.push([Math.round(Math.max(0, r.at >= 0 ? r.at : v.currentTime - 1.2) * 10) / 10, txt.slice(0, 300)]); r.at = -1; r.part = ''; },
    onError: () => {},
  });
  r.L.start();
  r.onEnd = () => saidStop();
  v.addEventListener('ended', r.onEnd, { once: true });
  drawSaid();
}
async function saidStop() {
  const r = CR?.redub; if (!r) return;
  r.L.flush(); r.L.stop();
  await sleep(700); // la fin de la dernière phrase
  if (!CR || CR.redub !== r) return;
  CR.redub = null;
  const v = crVideo(); if (v) { v.removeEventListener('ended', r.onEnd); v.loop = true; v.play().catch(() => {}); }
  if (r.out.length) CR.said = r.out.sort((a, b) => a[0] - b[0]).slice(0, 40);
  else toast(t('cr.saidNone'));
  drawSaid();
}
// ou je l'écris : une phrase par ligne, placées dans la vidéo selon leur longueur
function saidWrite() {
  if (!CR) return;
  const el = sheet(`<h3>${esc(t('cr.saidT'))}</h3><p class="hint">${esc(t('cr.saidWX'))}</p>
    <textarea class="field" id="saidtx" rows="6" maxlength="3000" aria-label="${esc(t('cr.saidT'))}" dir="auto">${esc((CR.said || []).map(x => x[1]).join('\n'))}</textarea>
    <div class="btns"><button class="btn ghost" data-a="no">${esc(t('g.cancel'))}</button><button class="btn" data-a="ok">${esc(t('g.ok'))}</button></div>`);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'ok' && CR) CR.said = timeLines($('#saidtx', el).value, crDur(), CR.said);
    closeSheet(); drawSaid();
  });
}
function timeLines(text, dur, old = []) {
  const lines = String(text).split(/\n+/).flatMap(l => l.split(/(?<=[.!?。！？؟…])\s+/)).map(x => x.trim()).filter(Boolean).map(x => x.slice(0, 300)).slice(0, 40);
  if (!lines.length) return undefined;
  if (old?.length === lines.length) return lines.map((x, i) => [old[i][0], x]); // même nombre de phrases : on garde les moments
  const total = lines.reduce((n, x) => n + x.length, 0);
  let before = 0;
  return lines.map(x => { const at = Math.round(dur * 0.92 * before / total * 10) / 10; before += x.length; return [at, x]; });
}
async function readImage(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return { data: c.toDataURL('image/jpeg', 0.84), w, h, img };
  } finally { URL.revokeObjectURL(url); }
}
function square(img, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.8);
}

/* ---------- Messages ---------- */
// Stickers : le texte s'affiche dans la langue de la personne qui regarde (ex. « Merci ! » / « Thanks! »).
const STICKERS = [
  { id: 'hi', e: '👋', c: '#FFD166' }, { id: 'thanks', e: '🙏', c: '#8FD3FF' }, { id: 'love', e: '😍', c: '#FF8FB1' },
  { id: 'lol', e: '😂', c: '#FFE27A' }, { id: 'wow', e: '🤩', c: '#C3A6FF' }, { id: 'ok', e: '👍', c: '#7BE0AD' },
  { id: 'party', e: '🥳', c: '#FF9F6B' }, { id: 'miss', e: '🥺', c: '#A7C7FF' }, { id: 'hug', e: '🤗', c: '#FFC4A3' },
  { id: 'coffee', e: '☕', c: '#D9B38C' }, { id: 'night', e: '😴', c: '#B7B4FF' }, { id: 'world', e: '🌍', c: '#7FD6C9' },
];
function stickerHTML(m) {
  if (m.emoji) return `<span class="stk emo" role="img" aria-label="${esc(m.emoji)}">${esc(m.emoji)}</span>`;
  const k = STICKERS.find(x => x.id === m.sticker) || STICKERS[0];
  return `<span class="stk" style="--c:${k.c}"><b aria-hidden="true">${k.e}</b><i dir="auto">${esc(t('sk.' + k.id))}</i></span>`;
}
const stickerTray = () => `<div class="sks">${STICKERS.map(k => `<button type="button" class="skb" data-act="sticker" data-s="${k.id}" aria-label="${esc(t('sk.' + k.id))}">${stickerHTML({ sticker: k.id })}</button>`).join('')}</div>
  <div class="emos">${EMOJIS.map(e => `<button type="button" class="emb" data-act="sticker" data-e="${e}" aria-label="${e}">${e}</button>`).join('')}</div>
  <p class="hint">${icon('translate')} ${esc(t('sk.hint'))}</p>`;
// aperçu d'un message dans la liste des conversations
function preview(m) {
  if (m.del) return '🚫 ' + t('ms.deleted');
  if (m.kind === 'ttl') return '⏱ ' + (m.ttl ? ttlName(m.ttl) : t('dz.off0'));
  if (m.kind === 'call') return (m.video ? '🎥 ' : '📞 ') + t(m.video ? 'cl.video' : 'cl.audio');
  if (m.kind === 'poll') return '📊 ' + m.text;
  if (m.kind === 'img' && m.once) return '📷 ' + t('vo.photo');
  if (m.kind === 'img') return '📷 ' + t('dm.photo');
  if (m.kind === 'vid') return '🎥 ' + t('dm.video');
  if (m.kind === 'voice') return '🎤 ' + t('vm.title');
  if (m.kind === 'file') return '📎 ' + (m.fn || t('af.file'));
  if (m.kind === 'loc') return '📍 ' + t('lc.title');
  if (m.kind === 'sticker') return m.emoji || ((STICKERS.find(x => x.id === m.sticker)?.e || '') + ' ' + t('sk.' + m.sticker));
  return null;
}
function threads() {
  if (DEMO) for (const th of THREADS) if (!S.threads[th.with]) S.threads[th.with] = th.msgs.map((text, i) => ({ me: false, text, ts: T0 - (THREADS.indexOf(th) + 1) * 47 * 60e3 + i * 60e3 }));
  const lastTs = l => l[l.length - 1].ts;
  return Object.entries(S.threads).filter(([u, l]) => l.length && !isBlocked(u)).sort((a, b) => lastTs(b[1]) - lastTs(a[1]));
}
// Chercher parmi mes abonnés (ceux qui me suivent et à qui je peux écrire) : on tape un nom ou un @nom.
// L'état de la recherche survit au redessin de l'écran (un message arrive pendant qu'on tape).
let MSQ = { v: '', on: false };
function myFollowers() {
  if (!boardOn || !S.me) return [];
  return [...board.fansOf(S.me.id)]
    .filter(([uid, f]) => f.by && f.by !== S.me.user && !isBlocked(f.by) && !PEOPLE[f.by] && netTo(f.by)?.uid === uid) // le nom qu'il prétend avoir doit être le sien
    .map(([uid, f]) => ({ uid, by: f.by, ts: f.ts, p: person(f.by) })).sort((a, b) => b.ts - a.ts);
}
function messages(keep = false) {
  // un message arrive pendant qu'on cherche : la liste se met à jour sur place (le champ garde le clavier, le curseur et ce qui est tapé)
  if (keep && MSQ.paint && MSQ.q?.isConnected) return MSQ.paint();
  if (!keep) MSQ = { v: '', on: false };
  let all = [];
  const compute = () => {
    all = [...threads().map(([u, msgs]) => ({ u, msgs, ts: msgs[msgs.length - 1].ts })),
      ...Object.entries(S.groups).map(([gid, g]) => { const l = S.gthreads[gid] || []; return { gid, g, last: l[l.length - 1], ts: l.length ? l[l.length - 1].ts : g.ts }; })].sort((a, b) => b.ts - a.ts);
    const pin = x => S.cpin[x.gid ? 'g:' + x.gid : x.u] || 0;
    all.sort((a, b) => (pin(b) - pin(a)) || 0); // les épinglées en haut (la dernière épinglée en premier), les autres gardent leur ordre
  };
  compute();
  const AR = location.hash === '#msgs/arch';
  const draftOf = k => { const d = S.cdraft[k]; return d?.v ? `<em class="drf">${esc(t('cd.draft'))}</em> <span dir="auto">${esc(d.v)}</span>` : ''; };
  const row = x => {
    if (x.gid) {
      const last = x.last; let prev = draftOf('g:' + x.gid);
      if (prev) { /* mon brouillon d'abord */ }
      else if (GSYS.includes(last?.kind)) prev = esc(gSys(last));
      else if (last) { const pv = last.kind === 'sticker' || last.kind === 'call' || last.kind === 'poll' || last.kind === 'voice' || last.kind === 'file' || last.kind === 'loc' ? preview(last) : null; prev = `${esc(last.me ? t('gr.you') : last.name.split(' ')[0])} : ` + (pv ? esc(pv) : `<span dir="auto">${esc(last.text)}</span>`); }
      return `<a class="row thread${S.unread['g:' + x.gid] ? ' unread' : ''}" href="#grp/${esc(x.gid)}">${groupAv(x.gid, 50)}<span><span class="tn"><b dir="auto">${esc(x.g.name)}</b><span class="lc">${esc(t('gr.members', { n: x.g.members.length }))}</span>${x.g.mute ? icon('mute', 'gmut') : ''}${S.ment['g:' + x.gid] ? '<i class="gment">@</i>' : ''}${S.cpin['g:' + x.gid] ? icon('pin', 'cpi') : ''}<time>${esc(agoShort(x.ts))}</time></span><small class="one tb">${prev}</small></span></a>`;
    }
    const { u, msgs } = x, p = person(u), last = msgs[msgs.length - 1], pv = preview(last);
    const dr = draftOf('d:' + u), prev = dr ? { body: dr } : pv ? { body: esc(pv) } : { body: `<span dir="auto">${esc(last.text)}</span>` };
    return `<a class="row thread${S.unread[u] ? ' unread' : ''}" href="#chat/${esc(u)}">${avatar(p, 50)}<span><span class="tn"><b>${esc(p.name)}</b><span class="lc">${lc(p.lang)}</span>${S.cpin[u] ? icon('pin', 'cpi') : ''}<time>${esc(agoShort(last.ts))}</time></span><small class="one tb">${prev.body}</small></span></a>`;
  };
  const listHTML = () => {
    const l = all.filter(x => !!S.arch[x.gid ? 'g:' + x.gid : x.u] === AR), n = AR ? 0 : all.length - l.length;
    const un = all.filter(x => !l.includes(x)).reduce((s, x) => s + (S.unread[x.gid ? 'g:' + x.gid : x.u] || 0), 0);
    return (n ? `<a class="row arch" href="#msgs/arch"><span class="arci">${icon('archive')}</span><span><b>${esc(t('ar.title'))}</b><small>${esc(t('ar.n', { n }))}</small></span>${un ? `<i class="arun">${un > 9 ? '9+' : un}</i>` : ''}</a>` : '')
      + (l.map(row).join('') || `<p class="empty">${esc(t(AR ? 'ar.empty' : 'ms.empty'))}</p>`);
  };
  const fanRow = f => `<a class="row" href="#chat/${esc(f.by)}">${avatar(f.p, 44)}<span><b dir="auto">${esc(f.p.name)}</b><small>@${esc(f.by)} · ${esc(ll(f.p.lang))}</small></span></a>`;
  shell({
    head: AR ? topBar(esc(t('ar.title')), { back: true }) : topBar(esc(t('ms.title')), { right: `<button class="ib" data-act="stars" aria-label="${esc(t('sm.title'))}" title="${esc(t('sm.title'))}">${icon('star')}</button><button class="ib" data-act="newgrp" aria-label="${esc(t('gr.new'))}" title="${esc(t('gr.new'))}">${icon('users')}</button>${meBtn()}` }),
    body: `<p class="hint pad">${AR ? `${icon('archive')} ${esc(t('ar.hint'))}` : `${icon('translate')} ${esc(t('ms.hint'))}`}</p>`
      + `<div class="msearch"><label class="searchbar">${icon('search')}<input id="msq" type="search" placeholder="${esc(t('mh.ph'))}" aria-label="${esc(t('mh.ph'))}" autocomplete="off" dir="auto"></label></div><div id="mres" aria-live="polite" hidden></div>`
      + `<div id="mlist">${listHTML()}</div>`,
    cls: 'feedv',
  });
  const q = $('#msq'), res = $('#mres'), list = $('#mlist');
  let keepOpen = false;
  const draw = () => {
    const s = q.value.trim();
    MSQ.v = q.value;
    if (!s && !MSQ.on) { res.hidden = true; list.hidden = false; res.innerHTML = ''; return; }
    list.hidden = true; res.hidden = false;
    const fans = myFollowers();
    if (!s) { // champ ouvert, rien tapé : mes derniers abonnés
      res.innerHTML = fans.length ? `<h4 class="sec">${esc(t('ms.fans'))}</h4>` + fans.slice(0, 8).map(fanRow).join('') : `<p class="empty">${esc(t('ms.fanNone'))}</p>`;
      hydrate(res);
      return;
    }
    const f = fans.filter(x => matches(s, x.p.name + ' ' + x.by)).slice(0, 30);
    const c = all.filter(x => x.gid ? matches(s, x.g.name) : matches(s, person(x.u).name + ' ' + x.u));
    const mh = msgHits(s);
    res.innerHTML = (f.length ? `<h4 class="sec">${esc(t('ms.fans'))}</h4>` + f.map(fanRow).join('') : '')
      + (c.length ? `<h4 class="sec">${esc(t('ms.convs'))}</h4>` + c.map(row).join('') : '')
      + (mh.length ? `<h4 class="sec">${esc(t('mh.title'))}</h4>` + mh.map(x => hitRow(x, s)).join('') : '')
      || `<p class="empty">${esc(fans.length ? t('ex.none') : t('ms.fanNone'))}</p>`;
    hydrate(res); // les aperçus traduits des conversations trouvées
  };
  q.value = MSQ.v;
  MSQ.q = q; MSQ.paint = () => { compute(); list.innerHTML = listHTML(); hydrate(list); draw(); };
  q.addEventListener('focus', () => { keepOpen = false; MSQ.on = true; draw(); });
  q.addEventListener('input', draw);
  q.addEventListener('blur', () => setTimeout(() => {
    if (MSQ.q !== q) return; // l'écran a changé entre-temps
    if (!q.value.trim() && !keepOpen && document.activeElement !== q) { MSQ.on = false; draw(); }
    keepOpen = false;
  }, 180));
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#mres a.row')?.click(); } });
  res.addEventListener('pointerdown', () => { keepOpen = true; });
  res.addEventListener('click', e => { const h = e.target.closest('a.mhit'); if (h) JUMP = { h: h.getAttribute('href'), id: h.dataset.id }; });
  if (MSQ.v || MSQ.on) { draw(); if (MSQ.on && document.activeElement !== q) q.focus({ preventScroll: true }); }
}
async function newGroup(f) {
  const name = f.n.value.trim(), users = [...f.querySelectorAll('input[name=u]:checked')].map(x => x.value).slice(0, 31); // 32 membres au plus, moi compris
  if (!name) return f.n.focus();
  if (!users.length) return toast(t('gr.pick'));
  const gid = 'g' + rid(), key = b64k(crypto.getRandomValues(new Uint8Array(32)));
  const mem = u => { const c = contactOf(u); return { uid: c.uid, by: u, name: String(c.name || u).slice(0, 40) }; };
  const members = [{ uid: S.me.id, by: S.me.user, name: S.me.name.slice(0, 40) }, ...users.slice(0, 31).map(mem)];
  const now = Date.now(), admins = [S.me.id]; // celui qui crée le groupe en est l'administrateur
  S.groups[gid] = { name, key, members, by: S.me.user, ts: now, admins, snap: now, keyTs: now }; S.gthreads[gid] = []; save();
  closeSheet();
  await openBoard(); await board.joinGroup(gid, key);
  for (const u of users) { addContact(u); dmControl(u, { kind: 'grp', gid, key, gname: name, members, admins }); }
  gPush(gid, { kind: 'sys', text: 'new' });
  location.hash = '#grp/' + gid;
}
function addToGroup(f) {
  const gid = f.dataset.g;
  if (gAddUsers(gid, [...f.querySelectorAll('input[name=u]:checked')].map(x => x.value))) { closeSheet(); groupChat(gid); }
}
function gAddUsers(gid, list) {
  const g = S.groups[gid]; if (!g || g.out || !amAdmin(gid)) return false;
  const users = list.filter(u => !g.members.some(y => y.by === u)).slice(0, 32 - g.members.length);
  if (!users.length) return false;
  const add = users.map(u => { const c = contactOf(u); return { uid: c.uid, by: u, name: String(c.name || u).slice(0, 40) }; });
  g.members.push(...add); save();
  for (const u of users) dmControl(u, { kind: 'grp', gid, key: g.key, gname: g.name, members: g.members, admins: g.admins, gav: g.av });
  gPush(gid, { kind: 'add', members: add });
  if (location.hash === '#grp/' + gid && !VR) gRedraw(gid);
  return true;
}
const vbars = seed => { let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return Array.from({ length: 22 }, (_, i) => `<i style="--h:${25 + ((h >> (i % 24)) + i * 37) % 70}%"></i>`).join(''); };
function voiceHTML(m, p, i, user, gid = '') {
  const lang = m.lang || p.lang, src = gid ? `data-g="${esc(gid)}"` : `data-u="${esc(user)}"`, key = gid ? 'g:' + gid + ':' + m.id : 'd:' + user + ':' + (m.id || m.ts);
  const other = !m.me && m.text && !sameLang(lang, S.me.lang), on = other && trOn(key, lang, [m.text]);
  const tx = (!m.text ? `<em>${esc(t('vm.noText'))}</em>` : m.me ? `<span dir="auto">${esc(m.text)}</span>` : mtx(m.text, lang, on)) + (m.ttx && m.text ? `<small class="vtag">${esc(t('vt.tag'))}</small>` : '');
  return `<div class="vm${m.net ? ' wait' : ''}"><button class="vplay" data-act="vplay" ${src} data-i="${i}" aria-label="${esc(t('vm.play'))}">${icon('play')}</button><span class="vbars" aria-hidden="true">${vbars(m.ts)}</span><small>${fmtDur(m.dur || 0)}</small></div>
    <p class="vtx">${tx}</p>${vtBtn(m, src, i)}${other ? trBtn(key, on) : ''}
    ${other ? `<button class="vhear" data-act="vhear" ${src} data-i="${i}">${icon('volume')} ${esc(t('vm.hearIn', { lang: ll(S.me.lang, true) }))}</button>` : ''}`;
}
function dmHTML(m, p, i, user, tail = '') {
  if (m.kind === 'ttl') return `<p class="gsys">${icon('timer')} ${esc(m.ttl ? t('dz.on', { name: m.me ? t('gr.you') : p.name, d: ttlName(m.ttl) }) : t('dz.off', { name: m.me ? t('gr.you') : p.name }))}</p>`;
  let inner;
  if (m.del) inner = `<p class="gone"><em>${icon('block')} ${esc(t('ms.deleted'))}</em></p>`;
  else if (m.kind === 'call') inner = callPill(m, user);
  else if (m.kind === 'img' && m.once) inner = onceHTML(m, user, i);
  else if ((m.kind === 'img' || m.kind === 'vid') && m.net) inner = `<div class="dmwait" style="aspect-ratio:${((m.w || 1) / (m.h || 1)).toFixed(3)}"><span class="spin"></span></div>`;
  else if (m.kind === 'img') inner = `<button class="dmimg" data-act="viewimg" data-mid="${esc(m.mid)}" style="aspect-ratio:${((m.w || 1) / (m.h || 1)).toFixed(3)}"><img data-mid="${esc(m.mid)}" alt="${esc(t('dm.photo'))}"></button>`;
  else if (m.kind === 'vid') inner = `<video class="dmvid" data-mid="${esc(m.mid)}" controls playsinline preload="metadata" style="aspect-ratio:${((m.w || 9) / (m.h || 16)).toFixed(3)}"></video>`;
  else if (m.kind === 'voice') inner = voiceHTML(m, p, i, user);
  else if (m.kind === 'sticker') inner = stickerHTML(m);
  else if (m.kind === 'file') inner = fileHTML(m);
  else if (m.kind === 'loc') inner = locHTML(m);
  else if (m.me) inner = `<p dir="auto">${richHtml(m.text)}</p>`;
  else { const lang = m.lang || p.lang, key = 'd:' + user + ':' + (m.id || m.ts), on = trOn(key, lang, [m.text]); inner = `<p>${mtx(m.text, lang, on, true)}</p>` + (needTr(lang, [m.text]) ? trBtn(key, on) : ''); }
  const to = m.me && (!m.kind || m.kind === 'voice') && m.text && !m.del ? `<small dir="auto" data-dmto="${i}"></small>` : '';
  const pend = m.me && m.pend ? `<small class="pend">${esc(t('ms.pending'))}</small>` : '';
  // une réponse à une story : la petite image de la story au-dessus
  const re = typeof m.re === 'string' && /^data:image\/jpeg;base64,/.test(m.re) ? `<span class="dmre"><img src="${esc(m.re)}" alt=""><small>${esc(t(m.me ? 'sy.reMe' : 'sy.re'))}</small></span>` : '';
  const ed = m.edited && !m.del ? `<small class="edited">${esc(t('ms.edited'))}</small>` : '';
  const q = quoteHTML(m, S.threads[user] || [], p.name), rx = m.del ? '' : rxHTML(S.dreacts[user]?.[m.id || 't' + m.ts], 'me', k => k === 'me' ? t('gr.you') : p.name);
  return `<div class="dm ${m.me ? 'me' : 'them'}${m.kind ? ' k-' + m.kind : ''}${re ? ' hasre' : ''}${m.del ? ' del' : ''}" data-i="${i}" data-id="${esc(m.id || '')}">${re}${fwHTML(m)}${q}${inner}${m.del ? '' : to}${ed}${starHTML('d:' + user, m)}${rx}${pend}${tail}</div>`;
}
// photos, vidéos et sons rangés sur l'appareil : on les branche une fois la page dessinée
function fillMedia(root = document) {
  for (const el of $$('img[data-mid]:not([src]), video[data-mid]:not([src])', root)) {
    mediaURL(el.dataset.mid).then(u => { if (u) el.src = u; else el.closest('.dm')?.classList.add('gone'); });
  }
}
const dmForm = user => `<div class="dmtray" id="dmtray" hidden>${stickerTray()}</div>
  <form class="dmf" data-form="dm" data-u="${esc(user)}">
    <label class="ib" aria-label="${esc(t('dm.gallery'))}" title="${esc(t('dm.gallery'))}">${icon('image')}<input type="file" accept="image/*,video/*" data-pick="dm" data-u="${esc(user)}" hidden></label>
    <a class="ib" href="#cam/${esc(user)}" aria-label="${esc(t('cam.open'))}" title="${esc(t('cam.open'))}">${icon('camera')}</a>
    <button type="button" class="ib" data-act="attach" data-u="${esc(user)}" aria-label="${esc(t('af.attach'))}" title="${esc(t('af.attach'))}">${icon('clip')}</button>
    <input class="field" name="m" maxlength="1000" placeholder="${esc(t('ms.write'))}" aria-label="${esc(t('ms.write'))}" autocomplete="off" dir="auto">
    <button type="button" class="ib" data-act="sktray" aria-label="${esc(t('sk.title'))}" title="${esc(t('sk.title'))}">${icon('smile')}</button>
    <button type="button" class="ib accent dmmic" data-act="vrec" data-u="${esc(user)}" aria-label="${esc(t('vm.record'))}" title="${esc(t('vm.record'))}">${icon('mic')}</button>
    <button class="ib accent dmsend" aria-label="${esc(t('g.send'))}">${icon('send', 'flip')}</button>
  </form>`;
function chat(user) {
  const p = person(user); threads();
  const msgs = S.threads[user] ||= [];
  const blocked = isBlocked(user), real = !PEOPLE[user];
  if (S.unread[user]) { delete S.unread[user]; save(); }
  if (real) for (const m of msgs) if (m.net) dmMedia(user, m);
  shell({
    head: `<header class="top"><button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button>
      <a class="who" href="#u/${esc(user)}">${avatar(p, 34)}<span><b>${esc(p.name)}</b><small>${esc(t('pf.speaks', { lang: ll(p.lang, true) }))}</small></span></a>
      ${!blocked && real && netTo(user) ? `<button class="ib accent" data-act="dmcall" data-u="${esc(user)}" data-v="0" aria-label="${esc(t('cl.audio'))}" title="${esc(t('cl.audio'))}">${icon('phone')}</button><button class="ib accent" data-act="dmcall" data-u="${esc(user)}" data-v="1" aria-label="${esc(t('cl.video'))}" title="${esc(t('cl.video'))}">${icon('video')}</button>` : ''}
      ${blocked || real ? '' : `<a class="ib accent" href="#demo/${esc(user)}" aria-label="${esc(t('ms.call'))}" title="${esc(t('ms.call'))}">${icon('phone')}</a><a class="ib accent" href="#vcall/${esc(user)}" aria-label="${esc(t('call.video'))}" title="${esc(t('call.video'))}">${icon('video')}</a>`}
      <button class="ib" data-act="csearch" data-u="${esc(user)}" aria-label="${esc(t('sr.title'))}" title="${esc(t('sr.title'))}">${icon('search')}</button><button class="ib" data-act="usermenu" data-u="${esc(user)}" aria-label="${esc(t('rp.more'))}">${icon('more')}</button></header>`,
    nav: false, cls: 'chatv',
    body: `${pinBar('d:' + user, msgs)}${schedBar('d:' + user)}<div class="dms" id="dms">${real ? `<p class="dmlock">${esc(t('ms.private'))}</p>` : ''}${ttlNote('d:' + user)}${msgs.map((m, i) => dmHTML(m, p, i, user, real && i === lastMine(msgs) ? `<small class="seen" id="dmseen">${seenText(user, m)}</small>` : '')).join('')}<div class="typing" id="typing" hidden><i></i><i></i><i></i></div></div>
      ${blocked ? `<div class="dmblocked"><span>${icon('block')} ${esc(t('rp.youBlocked'))}</span><button class="btn soft" data-act="unblock" data-u="${esc(user)}">${esc(t('rp.unblock'))}</button></div>` : replyBar('d:' + user) + dmForm(user)}`,
  });
  fillDmTo(user); fillMedia(app); readyFor(p.lang);
  const box = $('#dms'), down = () => { box.scrollTop = box.scrollHeight; };
  down();
  $$('img[data-mid], video[data-mid]', box).forEach(el => { el.addEventListener('load', down, { once: true }); el.addEventListener('loadedmetadata', down, { once: true }); });
  const input = $('.dmf input[name=m]');
  draftWire('d:' + user, input);
  input?.addEventListener('input', () => { $('.dmf')?.classList.toggle('typing', !!input.value.trim()); if (real) typeOut(user, !!input.value.trim()); });
  if (real) { typingUI(user, true); readOut(user); }
  flashPending('d:' + user, msgs);
  wallApply('d:' + user); jumpDo();
  cleanup.push(() => { stopVoice(true); stopPlay(); if (real) typeOut(user, false); if (REPLY?.key === 'd:' + user && location.hash !== '#chat/' + user) REPLY = null; });
}
// « … écrit » entre vrais comptes : j'envoie « j'écris » (au plus toutes les 3 s), puis « j'ai fini » (message envoyé,
// champ vidé, ou 5 s sans taper). Chez l'autre, les trois points s'effacent d'eux-mêmes au bout de 6 s.
const TYP = new Map(); // compte → minuterie : il est en train d'écrire
let TOUT = { user: '', on: false, at: 0, idle: 0 };
function typeOut(user, on) {
  const to = netTo(user); if (!to || !boardOn) return;
  clearTimeout(TOUT.idle);
  if (on) {
    TOUT.idle = setTimeout(() => typeOut(user, false), 5000);
    if (TOUT.on && TOUT.user === user && Date.now() - TOUT.at < 3000) return;
    Object.assign(TOUT, { user, on: true, at: Date.now() });
    board.typing(to, true).catch(() => {});
  } else if (TOUT.on && TOUT.user === user) {
    TOUT.on = false; board.typing(to, false).catch(() => {});
  }
}
function typingIn(uid, on) {
  const user = board.people.get(uid)?.by; if (!user || isBlocked(user)) return;
  clearTimeout(TYP.get(user)); TYP.delete(user);
  if (on) { TYP.set(user, setTimeout(() => { TYP.delete(user); typingUI(user); }, 6000)); readyFor(person(user).lang); }
  typingUI(user);
}
function typingUI(user, now) {
  if (location.hash !== '#chat/' + user) return;
  const el = $('#typing'), box = $('#dms'); if (!el || !box) return;
  const on = TYP.has(user);
  if (el.hidden === !on) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
  el.hidden = !on;
  if (on && !now) el.animate?.([{ opacity: 0, transform: 'translateY(8px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
  if (on && near) box.scrollTop = box.scrollHeight;
}
/* ---------- Appeler depuis une conversation (vrais comptes) ---------- */
// L'appel part en message privé (chiffré) avec un code d'appel tiré au hasard ; chez l'autre, ça sonne.
let AUTOCALL = null, RING = null, LENS = null;
const callCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => (b % 36).toString(36)).join('');
function dmCall(user, video) {
  const to = netTo(user); if (!to) return toast(t('ms.notYet', { name: person(user).name }));
  notifAsk();
  const code = callCode();
  speaker.unlock();
  pushDm(user, { kind: 'call', code, video });
  AUTOCALL = { code, audio: !video, user };
  location.hash = '#vc/' + code;
}
// Appel de groupe : le code part dans le groupe (chiffré avec sa clé) ; chez les autres membres, ça sonne. Pas d'« appel à
// deux » ici : quand quelqu'un raccroche, les autres restent (c'est un salon à plusieurs, 6 au plus : MAXV).
function gCall(gid, video) {
  const g = S.groups[gid]; if (!g) return;
  notifAsk();
  const code = callCode();
  speaker.unlock();
  gPush(gid, { kind: 'call', code, video });
  AUTOCALL = { code, audio: !video };
  location.hash = '#vc/' + code;
}
function joinGroupCall(code, video) {
  speaker.unlock();
  AUTOCALL = { code, audio: !video };
  location.hash = '#vc/' + code;
}
function joinDmCall(user, code, video) {
  speaker.unlock();
  AUTOCALL = { code, audio: !video, user };
  location.hash = '#vc/' + code;
}
// un message « de service » (appel refusé, correction, effacement, groupe) : il ne s'affiche pas tel quel
function dmControl(user, body) {
  const to = netTo(user); if (!to) return;
  openBoard()?.then(() => board.dm(to, { id: 'x' + rid(), ts: Date.now(), lang: S.me.lang, ...body })).catch(() => {});
}
function callPill(m, user) {
  const fresh = !m.me && !m.no && !m.done && Date.now() - m.ts < 10 * 60e3;
  const st = m.no ? t(m.me ? 'cl.noAnswer' : 'cl.missed') : m.done ? `${agoShort(m.ts)} · ${fmtDur(m.dur || 0)}` : agoShort(m.ts);
  return `<div class="callp${m.no ? ' no' : ''}"><span class="cpi">${icon(m.video ? 'video' : 'phone')}</span><span><b>${esc(t(m.video ? 'cl.video' : 'cl.audio'))}</b><small>${esc(st)}</small></span>`
    + (fresh ? `<button class="btn sm" data-act="joincall" data-u="${esc(user)}" data-code="${esc(m.code)}" data-v="${m.video ? 1 : 0}">${esc(t('cl.join'))}</button>` : '') + '</div>';
}
function callNo(user, code) {
  const c = (S.threads[user] || []).find(x => x.kind === 'call' && x.code === code);
  if (RING?.code === code) ringStop();
  if (!c || c.no) return;
  c.no = true; save();
  if (location.hash === '#chat/' + user && !VR) chat(user);
  if (c.me && CALL && CALL.dmCode === code && !CALL.met) toast(t('cl.noAnswer'));
}
// La sonnerie : en plein écran, « Répondre » ou « Refuser » ; elle s'arrête seule au bout de 45 s.
function ringShow(user, code, video, gid = '') {
  ringStop();
  const p = person(user), el = document.createElement('div'), g = gid && S.groups[gid];
  el.className = 'ringov'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', t(video ? 'cl.inVideo' : 'cl.inAudio'));
  el.innerHTML = `<div class="ringc"><span class="ringav">${avatar(p, 104)}</span><b dir="auto">${esc(p.name)}</b><small>${esc(t(video ? 'cl.inVideo' : 'cl.inAudio'))}</small>${g ? `<small class="ringg" dir="auto">${groupAv(gid, 18)} ${esc(t('gc.in', { g: g.name }))}</small>` : ''}
    <div class="ringb"><button class="rno" data-act="ringno"><span>${icon('hangup')}</span>${esc(t('cl.decline'))}</button><button class="ryes" data-act="ringyes"><span>${icon(video ? 'video' : 'phone')}</span>${esc(t('cl.answer'))}</button></div></div>`;
  layer.append(el); requestAnimationFrame(() => el.classList.add('in'));
  RING = { el, user, code, video, gid, t: setTimeout(() => ringStop(), 45e3), stop: ringTone(), title: ringTitle(p.name), note: ringNote(user, p, video, g ? g.name : '') };
  buzz(400);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && RING) navigator.serviceWorker?.ready.then(reg => reg.getNotifications({ tag: 'ring-' + RING?.user })).then(l => l.forEach(x => x.close())).catch(() => {}); });
function ringStop() {
  const r = RING; if (!r) return;
  RING = null; clearTimeout(r.t); r.stop?.(); r.title?.(); r.note?.();
  r.el.classList.remove('in'); setTimeout(() => r.el.remove(), 300);
}
// Le son de la sonnerie : le navigateur ne laisse jouer un son qu'à une page déjà touchée. Avant, la sonnerie créait son
// lecteur au moment de sonner (souvent muet : personne n'avait encore touché la page) ; maintenant un seul lecteur, débloqué
// au premier toucher (clic, touche, doigt), sert à toutes les sonneries.
let RING_AC = null;
function ringAc() {
  try { RING_AC ||= new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  if (RING_AC.state === 'suspended') RING_AC.resume().catch(() => {});
  return RING_AC;
}
for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, function first() { ringAc(); removeEventListener(ev, first, true); }, { capture: true });
function ringTone() {
  const ac = ringAc(); let iv = 0, out = null;
  try {
    if (!ac) throw 0;
    out = ac.createGain(); out.connect(ac.destination);
    const beep = () => {
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      for (const [f, at] of [[880, 0], [660, .22], [880, .9], [660, 1.12]]) {
        const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + at;
        o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.12, t0 + .02); g.gain.linearRampToValueAtTime(0, t0 + .2);
        o.connect(g).connect(out); o.start(t0); o.stop(t0 + .22);
      }
    };
    beep(); iv = setInterval(() => { beep(); buzz(300); }, 2600);
  } catch { /* pas de son : la sonnerie reste visible */ }
  return () => { clearInterval(iv); try { out?.disconnect(); } catch {} };
}
// le titre de l'onglet clignote : « 📞 Dana t'appelle » (on le voit d'un autre onglet, ou dans la barre des tâches)
function ringTitle(name) {
  const was = document.title, msg = '📞 ' + t('cl.ringT', { name: String(name || '').split(' ')[0] });
  let on = false; const iv = setInterval(() => { on = !on; document.title = on ? msg : was; }, 1000);
  document.title = msg;
  return () => { clearInterval(iv); document.title = was; };
}
// une notification du système, si l'appli n'est pas sous les yeux (autre onglet, fenêtre réduite, appli en arrière-plan) ;
// un clic dessus ramène l'appli. Par le service worker (Android ne connaît que celle-là), sinon directement.
function ringNote(user, p, video, gname = '') {
  if (!('Notification' in window) || Notification.permission !== 'granted' || (!document.hidden && document.hasFocus())) return null;
  const tag = 'ring-' + user, o = { body: t(video ? 'cl.inVideo' : 'cl.inAudio') + (gname ? ' · ' + t('gc.in', { g: gname }) : ''), tag, renotify: true, requireInteraction: true, icon: 'icon-192.png', badge: 'icon-192.png', data: { hash: '#chat/' + user } };
  let n = null;
  navigator.serviceWorker?.ready.then(reg => reg.showNotification(p.name, o)).catch(() => {
    try { n = new Notification(p.name, o); n.onclick = () => { focus(); n.close(); }; } catch {}
  });
  return () => { n?.close(); navigator.serviceWorker?.ready.then(reg => reg.getNotifications({ tag })).then(l => l.forEach(x => x.close())).catch(() => {}); };
}
// la permission : demandée une fois, à un geste (j'appelle, je réponds, j'écris à quelqu'un) ; jamais en arrivant
function notifAsk() {
  try { if ('Notification' in window && Notification.permission === 'default' && !S.set.notifAsked) { S.set.notifAsked = 1; save(); Notification.requestPermission().catch(() => {}); } } catch {}
}

/* ---------- « Vu » ---------- */
const lastMine = l => { for (let i = l.length - 1; i >= 0; i--) if (l[i].me && !l[i].del && l[i].kind !== 'call' && l[i].kind !== 'ttl') return i; return -1; };
function seenText(user, m) {
  if (m.pend) return '';
  return S.set.receipts !== false && (S.readIn[user] || 0) >= m.ts ? `${icon('check')} ${esc(t('ms.seen'))}` : esc(t('ms.sent'));
}
function readOut(user) {
  if (S.set.receipts === false || document.hidden || location.hash !== '#chat/' + user) return;
  const l = S.threads[user] || [];
  let last = null; for (let i = l.length - 1; i >= 0 && !last; i--) if (!l[i].me) last = l[i];
  const ts = last && (last.sts || last.ts), to = netTo(user);
  if (!ts || !to || (S.readOut[user] || 0) >= ts) return;
  const before = S.readOut[user];
  S.readOut[user] = ts; save();
  const undo = () => { if (S.readOut[user] === ts) { if (before) S.readOut[user] = before; else delete S.readOut[user]; save(); } };
  openBoard()?.then(() => board.read(to, ts)).then(ok => { if (!ok) undo(); }).catch(undo);
}
function readIn(uid, ts) {
  const user = board.people.get(uid)?.by; if (!user || (S.readIn[user] || 0) >= ts) return;
  S.readIn[user] = ts; save();
  if (location.hash !== '#chat/' + user) return;
  const l = S.threads[user] || [], i = lastMine(l), el = $('#dmseen');
  if (el && i >= 0) { el.innerHTML = seenText(user, l[i]); el.classList.add('pop'); }
}
document.addEventListener('visibilitychange', () => { const m = location.hash.match(/^#chat\/(.+)$/); if (m && !document.hidden) { readOut(decodeURIComponent(m[1])); readyFor(person(decodeURIComponent(m[1])).lang); } });

/* ---------- Corriger, effacer, copier : le menu d'un message (appui long) ---------- */
const DROP = ['text', 'mid', 'sticker', 'emoji', 'dur', 're', 'net', 'kind', 'w', 'h', 'code', 'video', 'edited', 'rp', 'rpt', 'opts', 'multi', 'fw', 'ttl', 'fn', 'lat', 'lon', 'acc', 'sz', 'ttx', 'once', 'op1'];
function applyOp(x, k, text) {
  if (k === 'edit' && !x.del && (!x.kind || x.kind === 'text')) { x.text = text; x.edited = true; }
  if (k === 'del') { if (x.mid) idb.delMedia(x.mid).catch(() => {}); x.del = true; for (const f of DROP) delete x[f]; }
}
function dmOp(by, op) {
  const x = (S.threads[by] || []).find(y => y.id === op.ref && !y.me);
  if (x && !mayOp(x, op)) return; // seul le compte qui a écrit un message peut le corriger ou l'effacer
  if (!x) { // le message n'est pas encore là : la demande l'attend (liée à son auteur)
    holdOp(S.dmOps, op); save();
    if (op.kind === 'del' && location.hash === '#chat/' + by && !VR && (S.threads[by] || []).some(y => y.rp === op.ref)) dRedraw(by);
    return;
  }
  applyOp(x, op.kind, op.text); save();
  if (location.hash === '#chat/' + by && !VR) chat(by); else if (onMsgs()) messages(true);
}
function msgCtx(el) {
  const i = +el.dataset.i, g = location.hash.match(/^#grp\/(.+)$/), c = location.hash.match(/^#chat\/(.+)$/);
  if (g) { const gid = decodeURIComponent(g[1]); return { gid, i, m: S.gthreads[gid]?.[i] }; }
  if (c) { const user = decodeURIComponent(c[1]); return { user, i, m: S.threads[user]?.[i] }; }
  return null;
}
// réagir et répondre : à tout message qui en est un (pas aux appels ni aux lignes « X a rejoint le groupe »)
const canRx = (x, m) => !m.del && !notMsg(m) && (x.gid ? !!m.id && !S.groups[x.gid]?.out : true);
const myRx = (x, m) => (x.gid ? S.greacts[x.gid]?.[m.id]?.[S.me.id]?.[0] : S.dreacts[x.user]?.[m.id || 't' + m.ts]?.me?.[0]) || '';
function msgMenu(el) {
  const x = msgCtx(el); if (!x?.m || x.m.del) return;
  const { m } = x, real = x.gid || (x.user && !PEOPLE[x.user]), text = m.text && (!m.kind || m.kind === 'text' || m.kind === 'voice') ? m.text : '';
  const lang = m.lang || (x.user ? person(x.user).lang : S.me.lang);
  const rx = canRx(x, m), cur = rx ? myRx(x, m) : '';
  // dans un groupe, on corrige ou on efface ses propres messages (pas les lignes du groupe ni les appels)
  const canDel = x.user ? m.me : m.me && !!m.id && !notMsg(m) && !S.groups[x.gid]?.out;
  const k = x.gid ? 'g:' + x.gid : 'd:' + x.user, pinned = S.pins[k]?.id === msgKey(m), canPin = rx && (x.gid ? amAdmin(x.gid) : true);
  buzz(12);
  const row = (a, ic, label, cls = '') => `<button class="mmi${cls}" data-a="${a}">${icon(ic)}<span>${esc(label)}</span></button>`;
  const el2 = sheet(`${rx ? `<div class="mmrx" role="group" aria-label="${esc(t('rx.title'))}">${REACTS.map(e => `<button class="${cur === e ? 'on' : ''}" data-rx="${e}" aria-label="${e}" aria-pressed="${cur === e}">${e}</button>`).join('')}</div>` : ''}<div class="mmprev" dir="auto">${esc(text || preview(m) || '')}</div><div class="mm">
    ${rx ? row('reply', 'reply', t('mm.reply')) : ''}
    ${canFw(m) ? row('fw', 'share', t('mm.fwd2')) : ''}
    ${canPin ? row('pin', 'pin', t(pinned ? 'pm.unpin' : 'pm.pin')) : ''}
    ${!notMsg(m) ? row('star', 'star', t(isStar(k, m) ? 'sm.unstar' : 'sm.star')) : ''}
    ${text ? row('copy', 'link', t('mm.copy')) : ''}
    ${!m.me && text && !sameLang(lang, S.me.lang) ? row('learn', 'translate', t('mm.learn')) : ''}
    ${m.kind === 'img' && m.mid && !m.once ? row('lens', 'camera', t('mm.lens')) : ''}
    ${canDel && (!m.kind || m.kind === 'text') ? row('edit', 'keyboard', t('mm.edit')) : ''}
    ${canDel ? row('del', 'trash', t(real ? 'mm.del' : 'mm.delMe'), ' danger') : ''}</div>`, { cls: 'mms' });
  el2.addEventListener('click', async e => {
    const r = e.target.closest('[data-rx]')?.dataset.rx; if (r) { closeSheet(); return react(x, r); }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'reply') { closeSheet(); return setReply(x); }
    if (a === 'fw') return fwSheet(x);
    if (a === 'pin') { closeSheet(); return pinMsg(x); }
    if (a === 'star') { closeSheet(); return starMsg(x); }
    if (a === 'copy') { closeSheet(); try { await navigator.clipboard.writeText(text); toast(t('mm.copied')); } catch { toast('✕'); } }
    if (a === 'learn') wordsSheet(text, lang);
    if (a === 'lens') { closeSheet(); const r = await idb.getMedia(m.mid).catch(() => null); if (r?.blob) { LENS = { blob: r.blob }; location.hash = '#lens'; } }
    const at = () => (x.gid ? S.gthreads[x.gid] : S.threads[x.user])?.indexOf(x.m) ?? -1; // un message arrivé entre-temps peut avoir décalé les places
    if (a === 'edit') editSheet(x, at());
    if (a === 'del') { const ok = await ask(t('mm.delQ'), t(real ? 'mm.del' : 'mm.delMe')); if (ok) { if (x.gid) gDel(x.gid, at()); else delDm(x.user, at()); } }
  });
}
function editSheet(x, i) {
  const m = (x.gid ? S.gthreads[x.gid] : S.threads[x.user])?.[i]; if (!m?.me) return;
  const el = sheet(`<h3>${esc(t('mm.edit'))}</h3><form class="edf"><textarea class="field" rows="3" maxlength="1000" dir="auto">${esc(m.text)}</textarea><button class="btn big">${esc(t('mm.save'))}</button></form>`);
  const ta = el.querySelector('textarea'); setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 350);
  el.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const text = ta.value.trim(); closeSheet();
    if (!text || text === m.text) return;
    m.text = text; m.edited = true; save();
    if (x.gid) { if (m.id) gSend(x.gid, { id: board.newId('m'), ts: Date.now(), lang: S.me.lang, kind: 'edit', ref: m.id, text }); return gRedraw(x.gid); }
    if (netTo(x.user) && m.id) dmControl(x.user, { kind: 'edit', ref: m.id, text });
    dRedraw(x.user);
  });
}
function delDm(user, i) {
  const m = S.threads[user]?.[i]; if (!m?.me) return; // on n'efface que ses propres messages
  const to = netTo(user);
  if (to && m.id) { dmControl(user, { kind: 'del', ref: m.id }); openBoard()?.then(() => board.dmErase(to.uid, m.id, m.n || 0)); }
  applyOp(m, 'del'); delete m.pend; save();
  dRedraw(user);
}
/* ----- Groupes : corriger ou effacer un de mes messages ----- */
// La demande est un message signé du groupe ; chacun vérifie qu'elle vient bien du compte qui a écrit le message.
function gDel(gid, i) {
  const m = S.gthreads[gid]?.[i]; if (!m?.me || !m.id) return;
  gSend(gid, { id: board.newId('m'), ts: Date.now(), lang: S.me.lang, kind: 'del', ref: m.id });
  openBoard()?.then(() => board.gErase(gid, m.id));
  applyOp(m, 'del'); save(); gRedraw(gid);
}
function gOpIn(m) {
  const x = (S.gthreads[m.gid] || []).find(y => y.id === m.ref);
  if (!x) { // le message n'est pas encore là (ou plus) : la demande l'attend ; une réponse qui le cite ne montre plus ses mots
    holdOp(S.gOps, { from: m.from, ref: m.ref, kind: m.kind, text: m.text }); save();
    if (m.kind === 'del' && location.hash === '#grp/' + m.gid && !VR && (S.gthreads[m.gid] || []).some(y => y.rp === m.ref)) gRedraw(m.gid);
    return;
  }
  if (x.from ? x.from !== m.from : x.by !== m.by) return; // seul son auteur
  if (notMsg(x)) return;
  applyOp(x, m.kind, m.text); save();
  if (location.hash === '#grp/' + m.gid && !VR) gRedraw(m.gid); else if (onMsgs()) messages(true);
}
// redessine la conversation privée sans sauter en bas
function dRedraw(user) { const box = $('#dms'), y = box?.scrollTop; chat(user); if (box && $('#dms')) $('#dms').scrollTop = y; }

/* ----- Réactions : un emoji par personne et par message ----- */
// S.dreacts[compte][message] = { me: [emoji, heure], them: [emoji, heure] } ; S.greacts[groupe][message][compte] = [emoji, heure, prénom]
// (emoji vide : retirée ; la plus récente de chaque personne compte, même si elle arrive avant le message)
function rxSet(all, ref, who, emoji, ts, name = '') {
  const v = all[ref] ||= {};
  if ((v[who]?.[1] || 0) >= ts) return false;
  v[who] = [emoji, ts, String(name || '').slice(0, 40)];
  const ks = Object.keys(all); if (ks.length > 400) for (const k of ks.slice(0, ks.length - 400)) delete all[k];
  return true;
}
function react(x, e) {
  const m = x.m; if (!m || !canRx(x, m) || !REACTS.includes(e)) return;
  const emoji = myRx(x, m) === e ? '' : e, ts = Date.now(); // toucher ma réaction la retire
  buzz(10);
  if (x.gid) {
    if (!S.groups[x.gid]) return;
    rxSet(S.greacts[x.gid] ||= {}, m.id, S.me.id, emoji, ts, S.me.name); save(); gRedraw(x.gid);
    gSend(x.gid, { id: board.newId('m'), ts, lang: S.me.lang, kind: 'react', ref: m.id, emoji: emoji || undefined });
    return;
  }
  rxSet(S.dreacts[x.user] ||= {}, m.id || 't' + m.ts, 'me', emoji, ts); save(); dRedraw(x.user);
  if (m.id && !PEOPLE[x.user] && netTo(x.user)) dmControl(x.user, emoji ? { kind: 'react', ref: m.id, emoji } : { kind: 'react', ref: m.id });
}
function rxHTML(v, me, nameOf) {
  if (!v) return '';
  const by = new Map();
  for (const [k, x] of Object.entries(v)) if (x?.[0] && REACTS.includes(x[0])) { if (!by.has(x[0])) by.set(x[0], []); by.get(x[0]).push(k); }
  if (!by.size) return '';
  return `<div class="rxs">${[...by].map(([e, ks]) => `<button type="button" class="rx${ks.includes(me) ? ' on' : ''}" data-act="rxt" data-e="${e}" title="${esc(ks.map(nameOf).join(', '))}" aria-label="${e} ${esc(ks.map(nameOf).join(', '))}">${e}${ks.length > 1 ? `<b>${ks.length}</b>` : ''}</button>`).join('')}</div>`;
}

/* ----- Répondre à un message : il est cité au-dessus de ma réponse ----- */
let REPLY = null; // la réponse en cours : { key: 'd:compte' | 'g:groupe', id, text, who }
const snip = m => String((m.kind === 'voice' ? '🎤 ' + (m.text || t('vm.title')) : (m.kind && m.kind !== 'text' ? preview(m) : null) || m.text) || '').slice(0, 120);
function setReply(x) {
  const m = x.m;
  REPLY = { key: x.gid ? 'g:' + x.gid : 'd:' + x.user, id: m.id || '', text: snip(m), who: m.me ? t('gr.you') : x.gid ? m.name : person(x.user).name };
  if (x.gid) gRedraw(x.gid); else dRedraw(x.user);
  $('.dmf input[name=m]')?.focus();
}
const replyBar = key => REPLY?.key === key ? `<div class="rpbar">${icon('reply')}<span><b dir="auto">${esc(REPLY.who)}</b><small dir="auto">${esc(REPLY.text)}</small></span><button type="button" class="ib sm" data-act="rpx" aria-label="${esc(t('vm.cancel'))}">${icon('close')}</button></div>` : '';
// au moment d'envoyer (un texte, un message vocal, un sticker) : la réponse en cours part avec, puis elle s'efface
function takeReply(key, kind) {
  if (REPLY?.key !== key || !['text', 'voice', 'sticker', 'file', 'loc'].includes(kind)) return null;
  const r = REPLY, o = {}; REPLY = null;
  if (r.id) o.rp = r.id;
  if (r.text) o.rpt = r.text;
  return o;
}
function quoteHTML(m, list, other) {
  if ((!m.rp && !m.rpt) || m.del) return '';
  const o = m.rp ? list.find(y => y.id === m.rp) : null;
  const who = o ? (o.me ? t('gr.you') : o.name || other) : '';
  // le message cité n'est pas (ou plus) sur l'appareil mais son effacement est arrivé : ses mots ne s'affichent pas
  const gone = !o && m.rp && [S.gOps, S.dmOps].some(ops => Object.entries(ops || {}).some(([k, x]) => x.k === 'del' && k.endsWith(':' + m.rp)));
  const txt = o ? (o.del ? '🚫 ' + t('ms.deleted') : snip(o)) : gone ? '🚫 ' + t('ms.deleted') : m.rpt;
  return `<button type="button" class="dmq" data-act="rpgo" data-r="${esc(m.rp || '')}">${who ? `<b dir="auto">${esc(who)}</b>` : ''}<span dir="auto">${esc(String(txt || '').slice(0, 120))}</span></button>`;
}
function flashMsg(el) {
  el.scrollIntoView({ block: 'center', behavior: CALM ? 'auto' : 'smooth' });
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
}

/* ----- Chercher dans une conversation (le texte d'origine, et sa traduction si elle est déjà faite) ----- */
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function srMark(s, q) {
  const j = s.toLowerCase().indexOf(q.toLowerCase());
  if (j < 0) return esc(s.length > 140 ? s.slice(0, 140) + '…' : s);
  const a = Math.max(0, j - 40), pre = (a ? '…' : '') + s.slice(a, j), b = j + q.length;
  return esc(pre) + '<mark>' + esc(s.slice(j, b)) + '</mark>' + esc(s.slice(b, b + 80)) + (s.length > b + 80 ? '…' : '');
}
function searchSheet(kind, id) {
  const p = kind === 'g' ? null : person(id);
  const el = sheet(`<h3>${icon('search')} ${esc(t('sr.title'))}</h3><input class="field" type="search" maxlength="80" placeholder="${esc(t('sr.ph'))}" aria-label="${esc(t('sr.ph'))}" dir="auto" enterkeyhint="search"><p class="hint" id="srn" aria-live="polite"></p><div class="srl" id="srl"></div>`, { cls: 'tall srs' });
  const inp = el.querySelector('input'), out = el.querySelector('#srl'), n = el.querySelector('#srn');
  const run = () => {
    const raw = inp.value.trim(), q = fold(raw), list = (kind === 'g' ? S.gthreads[id] : S.threads[id]) || [];
    if (q.length < 2) { out.innerHTML = ''; n.textContent = ''; return; }
    const hits = [];
    for (let i = list.length - 1; i >= 0 && hits.length < 60; i--) {
      const m = list[i]; if (m.del || !m.text || notMsg(m)) continue;
      const lang = m.lang || (m.me ? S.me.lang : p?.lang), all = m.kind === 'poll' && m.opts ? m.text + ' · ' + m.opts.join(' · ') : m.text;
      const tr = m.me ? '' : TRC.get(trKey(m.text, lang)) || '';
      if (fold(all).includes(q)) hits.push({ i, m, s: all }); else if (tr && fold(tr).includes(q)) hits.push({ i, m, s: tr });
    }
    n.textContent = hits.length ? t('sr.n', { n: hits.length }) : t('sr.none');
    out.innerHTML = hits.map(h => `<button type="button" class="srr" data-i="${h.i}"><span class="srh"><b dir="auto">${esc(h.m.me ? t('gr.you') : h.m.name || p?.name || '')}</b><small>${esc(agoShort(h.m.ts))}</small></span><span class="srt" dir="auto">${srMark(h.s, raw)}</span></button>`).join('');
  };
  inp.addEventListener('input', run);
  out.addEventListener('click', e => {
    const b = e.target.closest('.srr'); if (!b) return;
    closeSheet();
    setTimeout(() => { const d = $(`#dms .dm[data-i="${b.dataset.i}"]`); if (d) flashMsg(d); }, 320);
  });
  setTimeout(() => inp.focus(), 300);
}
// appui long sur un message (ou clic droit) : son menu
let mmT = 0, mmAt = null, mmDone = false;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest?.('.dms .dm[data-i]'); if (!el || e.button) return;
  mmDone = false; mmAt = { x: e.clientX, y: e.clientY };
  clearTimeout(mmT); mmT = setTimeout(() => { mmDone = true; msgMenu(el); }, 480);
});
document.addEventListener('pointermove', e => { if (mmAt && Math.hypot(e.clientX - mmAt.x, e.clientY - mmAt.y) > 10) { clearTimeout(mmT); mmAt = null; } }, { passive: true });
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { clearTimeout(mmT); mmAt = null; });
document.addEventListener('click', e => { if (mmDone && e.target.closest?.('.dms .dm')) { mmDone = false; e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('contextmenu', e => { const el = e.target.closest?.('.dms .dm[data-i]'); if (!el || e.target.closest('video')) return; e.preventDefault(); clearTimeout(mmT); msgMenu(el); });

/* ---------- Apprendre les mots d'un message ---------- */
function wordsOf(text, lang) {
  try {
    const seg = new Intl.Segmenter(lang, { granularity: 'word' }), seen = new Set(), out = [];
    for (const s of seg.segment(text)) { const w = s.segment.trim(); if (s.isWordLike && w && !/^\d+$/.test(w) && !seen.has(w.toLowerCase())) { seen.add(w.toLowerCase()); out.push(w); } }
    return out.slice(0, 60);
  } catch { return [...new Set(text.split(/[\s.,!?;:«»"()¿¡、。！？]+/).filter(Boolean))].slice(0, 60); }
}
const kept = (w, lang) => S.words.find(x => x.w.toLowerCase() === w.toLowerCase() && sameLang(x.lang, lang));
function wordsSheet(text, lang) {
  const ws = wordsOf(text, lang);
  const el = sheet(`<h3>${esc(t('wd.words'))}</h3><p class="hint">${esc(t('wd.tap'))}</p>
    <div class="wchips" dir="auto">${ws.map(w => `<button class="wchip${kept(w, lang) ? ' on' : ''}" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>
    <div class="wdet" id="wdet" aria-live="polite"></div>`, { cls: 'wds' });
  const det = el.querySelector('#wdet');
  const show = async w => {
    for (const b of el.querySelectorAll('.wchip')) b.classList.toggle('cur', b.dataset.w === w);
    det.innerHTML = `<b class="ww" dir="auto">${esc(w)}</b><span class="wt pending" dir="auto">…</span>
      <div class="wact"><button class="btn soft sm" data-a="say">${icon('volume')} ${esc(t('wd.listen'))}</button><button class="btn sm" data-a="keep">${esc(t(kept(w, lang) ? 'wd.kept' : 'wd.keep'))}</button></div>`;
    det.dataset.w = w;
    const out = await translate(w, lang, S.me.lang).catch(() => '');
    if (det.dataset.w !== w) return;
    const sp = det.querySelector('.wt'); sp.textContent = out || '—'; sp.classList.remove('pending'); det.dataset.tr = out;
  };
  el.addEventListener('click', e => {
    const c = e.target.closest('.wchip'); if (c) return show(c.dataset.w);
    const a = e.target.closest('[data-a]')?.dataset.a, w = det.dataset.w; if (!a || !w) return;
    if (a === 'say') speaker.say(w, lang, null, { cloud: PHONE }).catch(() => {});
    if (a === 'keep') {
      const k = kept(w, lang);
      if (k) S.words.splice(S.words.indexOf(k), 1); else S.words.unshift({ w, lang, tr: det.dataset.tr || '', ts: Date.now(), ok: 0 });
      save(); buzz(10);
      e.target.closest('[data-a]').textContent = t(k ? 'wd.keep' : 'wd.kept');
      el.querySelector(`.wchip[data-w="${CSS.escape(w)}"]`)?.classList.toggle('on', !k);
    }
  });
  if (ws[0]) show(ws[0]);
}
function wordsScreen() {
  const by = new Map();
  for (const w of S.words) { const k = tlOf(w.lang); if (!by.has(k)) by.set(k, []); by.get(k).push(w); }
  shell({
    head: topBar(esc(t('wd.title')), { back: true, right: S.words.length ? `<button class="btn sm" data-act="wreview">${esc(t('wd.review'))}</button>` : '' }),
    body: `<div class="pad wlist">${S.words.length ? [...by].map(([k, l]) => `<h4 class="sec">${esc(ll(l[0].lang, true))} · ${esc(t('wd.n', { n: l.length }))}</h4><div class="grp">${l.map(w => {
      const i = S.words.indexOf(w);
      return `<div class="gi wrow"><span><b dir="auto">${esc(w.w)}</b><small dir="auto">${esc(w.tr || '')}</small></span><button class="ib" data-act="wsay" data-i="${i}" aria-label="${esc(t('wd.listen'))}">${icon('volume')}</button><button class="ib" data-act="wdel" data-i="${i}" aria-label="${esc(t('wd.remove'))}">${icon('close')}</button></div>`;
    }).join('')}</div>`).join('') : `<p class="empty">${esc(t('wd.empty'))}</p>`}</div>`,
  });
  // les traductions pas encore faites (mot gardé hors ligne)
  for (const w of S.words) if (!w.tr) translate(w.w, w.lang, S.me.lang).then(o => { w.tr = o; save(); }).catch(() => {});
}
function reviewSheet() {
  const deck = [...S.words].sort((a, b) => (a.ok || 0) - (b.ok || 0) || Math.random() - .5).slice(0, 12);
  let i = 0;
  const el = sheet(`<h3>${esc(t('wd.review'))}</h3><div class="card wcard" id="wcard"></div>`, { cls: 'wds' });
  const draw = (open = false) => {
    const w = deck[i], box = el.querySelector('#wcard');
    if (!w) { box.innerHTML = `<p class="wdone">🎉 ${esc(t('wd.done'))}</p>`; return; }
    box.innerHTML = `<small>${i + 1} / ${deck.length} · ${esc(ll(w.lang, true))}</small><b class="ww" dir="auto">${esc(w.w)}</b>
      <button class="ib" data-a="say" aria-label="${esc(t('wd.listen'))}">${icon('volume')}</button>
      ${open ? `<span class="wt" dir="auto">${esc(w.tr || '—')}</span><div class="wact"><button class="btn soft" data-a="again">${esc(t('wd.again'))}</button><button class="btn" data-a="knew">${esc(t('wd.knew'))}</button></div>`
        : `<button class="btn" data-a="show">${esc(t('wd.show'))}</button>`}`;
    box.classList.remove('flip'); void box.offsetWidth; box.classList.add('flip');
  };
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a, w = deck[i]; if (!a || !w) return;
    if (a === 'say') speaker.say(w.w, w.lang, null, { cloud: PHONE }).catch(() => {});
    if (a === 'show') draw(true);
    if (a === 'knew' || a === 'again') { w.ok = Math.max(0, (w.ok || 0) + (a === 'knew' ? 1 : -1)); save(); i++; draw(); }
  });
  draw();
}

/* ---------- Groupes : chacun écrit dans sa langue, chacun lit dans la sienne ---------- */
// La clé du groupe est donnée à chaque membre dans un message privé chiffré ; les messages du groupe
// sont chiffrés avec elle (les relais et les autres comptes n'y lisent rien).
const b64k = u => btoa(String.fromCharCode(...u));
const gColor = gid => COLORS[[...gid].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % COLORS.length];
const groupAv = (gid, s = 40) => { const av = S.groups[gid]?.av; return `<span class="av gav" style="--s:${s}px;--c:${gColor(gid)}" aria-hidden="true">${av && okGav(av) ? `<img src="${esc(av)}" alt="">` : icon('users')}</span>`; };
function groupsOn() { for (const [gid, g] of Object.entries(S.groups)) if (!g.out) board.joinGroup(gid, g.key).catch(() => {}); }
function knownPeople(except = []) {
  const out = new Map();
  for (const [u, c] of [...Object.entries(S.contacts), ...NETP]) {
    if (PEOPLE[u] || u === S.me.user || isBlocked(u) || except.includes(u) || out.has(u)) continue;
    const n = netTo(u); if (!n) continue;
    out.set(u, { by: u, uid: n.uid, name: c.name || u, lang: c.lang, color: c.color, av: c.av, talked: !!S.threads[u]?.length });
  }
  return [...out.values()].sort((a, b) => b.talked - a.talked || a.name.localeCompare(b.name)).slice(0, 60);
}
const pickList = l => l.length ? `<div class="gpick">${l.map(c => `<label class="row"><input type="checkbox" name="u" value="${esc(c.by)}">${avatar(c, 40)}<span><b dir="auto">${esc(c.name)}</b><small>@${esc(c.by)} · ${esc(ll(c.lang))}</small></span></label>`).join('')}</div>`
  : `<p class="hint">${esc(t('gr.noContacts'))}</p>`;
function newGroupSheet() {
  sheet(`<h3>${esc(t('gr.new'))}</h3><form class="gform" data-form="newgrp"><input class="field" name="n" maxlength="60" placeholder="${esc(t('gr.name'))}" aria-label="${esc(t('gr.name'))}" required dir="auto">${pickList(knownPeople())}<button class="btn big">${esc(t('gr.create'))}</button></form>`, { cls: 'tall' });
}
async function gSend(gid, m) {
  let blob = null;
  if (m.mid) { blob = (await idb.getMedia(m.mid).catch(() => null))?.blob || null; if (!blob) return false; if (blob.size > MAX_MEDIA) { toast(t('dm.tooBig')); return false; } }
  await openBoard();
  return board.gsend(gid, blob ? { ...m, blob } : m).catch(() => false);
}
function gPush(gid, m) {
  const e = { id: board.newId('m'), me: true, from: S.me.id, by: S.me.user, name: S.me.name, lang: S.me.lang, ts: Date.now(), ...m, ...takeReply('g:' + gid, m.kind || 'text') };
  const tt = ttlOf('g:' + gid); if (tt && ['text', 'voice', 'sticker', 'poll', 'file', 'loc'].includes(e.kind || 'text')) e.ttl = tt; // éphémère
  (S.gthreads[gid] ||= []).push(e); save();
  gSend(gid, { ...e, kind: e.kind || 'text' });
  return e;
}
function groupInvite(m) {
  if (S.groups[m.gid]) return gUpdate(m.gid, S.groups[m.gid], m);
  if (S.gleft[m.gid]) return;
  // l'invitation donne l'état du groupe à ce moment-là (snap) : ses membres, ses administrateurs, sa photo
  S.groups[m.gid] = { name: m.gname, key: m.key, members: m.members, by: m.by, ts: Date.now(), snap: Math.min(m.ts, Date.now()), keyTs: Math.min(m.ts, Date.now()), ...(m.admins ? { admins: m.admins } : {}), ...(m.gav ? { av: m.gav } : {}) };
  S.gthreads[m.gid] ||= [];
  if (Date.now() - m.ts < DM_DAYS * 864e5) S.unread['g:' + m.gid] = (S.unread['g:' + m.gid] || 0) + 1;
  save();
  openBoard()?.then(() => board.joinGroup(m.gid, m.key)).catch(() => {});
  badgeUI();
  if (onMsgs()) messages(true);
  toast(t('gr.invited', { name: m.name || m.by, g: m.gname }));
  delete S.gjsent[m.gid];
  if (location.hash.startsWith('#gj/' + m.gid + '/')) location.hash = '#grp/' + m.gid;
}
function gIn(m) {
  const g = S.groups[m.gid]; if (!g || isBlocked(m.by)) return;
  if (m.kind === 'vote') return gVoteIn(m.gid, m.ref, m.from, m.picks, m.ts, m.name);
  if (m.kind === 'react') { if (rxSet(S.greacts[m.gid] ||= {}, m.ref, m.from, m.emoji || '', m.ts, m.name)) { save(); if (location.hash === '#grp/' + m.gid && !VR) gRedraw(m.gid); } return; }
  if (m.kind === 'edit' || m.kind === 'del') return gOpIn(m);
  if (g.out) return;
  const l = S.gthreads[m.gid] ||= [];
  if (l.some(x => x.id === m.id)) return;
  const mine = m.from === S.me.id;
  if ((m.kind === 'add' || GMGMT.includes(m.kind)) && !gApply(m.gid, g, m)) return; // pas administrateur : ignoré
  if (m.kind === 'sys' && m.text === 'left') {
    g.members = g.members.filter(y => y.uid !== m.from);
    // il garde la clé du groupe : il ne le gère plus (s'il était le seul administrateur, le premier membre le devient)
    if (g.admins?.includes(m.from)) { g.admins = g.admins.filter(u => u !== m.from); if (!g.admins.length && g.members[0]) g.admins = [g.members[0].uid]; }
  }
  const e = { id: m.id, me: mine, from: m.from, by: m.by, name: m.name, lang: m.lang, ts: Math.min(m.ts, Date.now()) };
  if (m.kind !== 'text') e.kind = m.kind;
  for (const f of ['text', 'sticker', 'emoji', 'members', 'code', 'video', 'opts', 'multi', 'dur', 'rp', 'rpt', 'ttl', 'fw', 'gav', 'fn', 'lat', 'lon', 'acc']) if (m[f] !== undefined) e[f] = m[f];
  if (m.kind === 'pin') e.ref = m.ref;
  if (e.ttl && !notMsg(e) && e.ts + e.ttl * 1000 <= Date.now()) return; // éphémère, et son temps est déjà passé
  if (e.gav) e.gav = 1; // la photo est rangée dans le groupe, pas dans chaque ligne
  if ((m.kind === 'voice' || m.kind === 'file') && m.n) e.net = { mt: m.mt, n: m.n, size: m.size, hs: m.hs };
  if (m.kind === 'file') e.sz = m.size;
  const op = takeOp(S.gOps, m); if (op && !notMsg(m)) applyOp(e, op.k, op.text); // corrigé ou effacé avant d'arriver
  l.push(e);
  if (e.net) gMedia(m.gid, e); l.sort((a, b) => a.ts - b.ts); if (l.length > 500) l.splice(0, l.length - 500);
  // un appel de groupe qui commence : ça sonne (pas chez moi, pas si je suis déjà en appel, pas s'il est vieux)
  if (m.kind === 'call' && !mine && Date.now() - m.ts < 45e3 && !CALL) ringShow(m.by, m.code, m.video, m.gid);
  if (!mine && m.kind === 'text') pretr(e.text, e.lang);
  const here = location.hash === '#grp/' + m.gid, content = ['text', 'sticker', 'call', 'poll', 'voice', 'file', 'loc'].includes(m.kind);
  // cité·e (@moi) : je suis prévenu·e même si le groupe est en sourdine
  const ment = !mine && content && !!e.text && mentionsOf(e.text).has(S.me.user);
  if (!here && !mine && content) { S.unread['g:' + m.gid] = (S.unread['g:' + m.gid] || 0) + 1; if (ment) S.ment['g:' + m.gid] = 1; }
  save();
  if (here) { if (!VR) groupChat(m.gid); return; }
  badgeUI();
  if (onMsgs()) messages(true);
  if (mine || !content || m.kind === 'call' || Date.now() - m.ts > 5 * 60e3) return;
  if (ment) { const s = t('gm.mentioned', { name: m.name, g: g.name }); toast(s); noteShow(g.name, s, '#grp/' + m.gid, 'g-' + m.gid); }
  else if (!g.mute && Date.now() - dmToastAt > 3000) { dmToastAt = Date.now(); toast(t('gm.newIn', { g: g.name })); }
}
// le son d'un message vocal de groupe : il arrive en morceaux, puis il est rangé sur l'appareil
const gLoading = new Set();
async function gMedia(gid, e) {
  if (!e.net || gLoading.has(e.id)) return;
  gLoading.add(e.id);
  await openBoard();
  const blob = await board.gFile(gid, { id: e.id, ...e.net }).catch(() => null);
  gLoading.delete(e.id);
  if (!blob || !e.net) return;
  e.mid = await saveMedia(blob); delete e.net; save();
  if (location.hash === '#grp/' + gid && !VR) gRedraw(gid);
}
function gSys(m, g) {
  const who = (m.members || []).map(x => x.name).join(', '), name = m.me ? t('gr.you') : m.name;
  if (m.kind === 'timer') return m.ttl ? t('dz.on', { name, d: ttlName(m.ttl) }) : t('dz.off', { name });
  if (m.kind === 'pin') return t(m.ref ? 'pm.did' : 'pm.undid', { name });
  if (m.kind === 'meta') return t('gm.changed', { name, g: m.text || '' });
  if (m.kind === 'admin') return t('gm.admins', { name });
  if (m.kind === 'kick') return (m.members || []).some(x => x.uid === S.me.id) ? t('gm.kickedMe', { name }) : t('gm.kicked', { name, who });
  if (m.text === 'new') return m.me ? t('gr.createdMe') : t('gr.created', { name: m.name });
  if (m.text === 'left') return t('gr.left', { name: m.name });
  if (m.kind === 'add') return m.me ? t('gr.addedMe', { who }) : t('gr.added', { name: m.name, who });
  return '';
}
/* ----- Sondages de groupe : une question, 2 à 6 réponses. Chaque vote est un petit message signé du groupe
         (le dernier de chaque personne compte) : les membres voient qui a voté quoi, personne d'autre. ----- */
// S.gvotes[gid][id du sondage][compte] = [[réponses], heure, prénom]  (v67 : une seule réponse, un nombre, -1 = aucune)
const picksOf = x => Array.isArray(x?.[0]) ? x[0] : Number.isInteger(x?.[0]) && x[0] >= 0 ? [x[0]] : [];
function gVoteIn(gid, ref, uid, picks, ts, name) {
  const all = S.gvotes[gid] ||= {}, v = all[ref] ||= {}, old = v[uid];
  if (old && old[1] >= ts) return;
  v[uid] = [picks, ts, String(name || '').slice(0, 40)];
  const ids = Object.keys(all);
  if (ids.length > 200) { const keep = new Set((S.gthreads[gid] || []).map(x => x.id)); for (const k of ids) if (!keep.has(k)) delete all[k]; }
  save();
  if (location.hash === '#grp/' + gid && !VR) gRedraw(gid);
}
// redessine la conversation sans sauter en bas (un vote sur un vieux sondage)
function gRedraw(gid) { const box = $('#dms'), y = box?.scrollTop; groupChat(gid); if (box && $('#dms')) $('#dms').scrollTop = y; }
function gVote(gid, pid, i) {
  const p = (S.gthreads[gid] || []).find(x => x.id === pid && x.kind === 'poll'); if (!p || !S.groups[gid]) return;
  const mine = S.gvotes[gid]?.[pid]?.[S.me.id], had = picksOf(mine), ts = Math.max(Date.now(), (mine?.[1] || 0) + 1);
  // une seule réponse : toucher la mienne la retire, une autre la remplace ; plusieurs : chaque touche ajoute ou retire celle-là
  const picks = p.multi ? (had.includes(i) ? had.filter(x => x !== i) : [...had, i].sort((a, b) => a - b)) : had.includes(i) ? [] : [i];
  gVoteIn(gid, pid, S.me.id, picks, ts, S.me.name);
  const msg = { id: board.newId('m'), ts, lang: S.me.lang, kind: 'vote', ref: pid, picks };
  if (!p.multi) msg.pick = picks.length ? picks[0] : -1; // compris aussi par la v67 (pas encore mise à jour)
  gSend(gid, msg);
}
function gPollCard(gid, m) {
  // pourcentage : part des personnes qui ont voté (à plusieurs réponses, le total peut dépasser 100 %)
  const ok = x => x.filter(i => i < m.opts.length), v = Object.values(S.gvotes[gid]?.[m.id] || {}).map(x => [ok(picksOf(x)), x[1], x[2]]).filter(x => x[0].length), n = v.length;
  const mine = ok(picksOf(S.gvotes[gid]?.[m.id]?.[S.me.id]));
  const key = 'g:' + gid + ':' + m.id, tx = !m.me && needTr(m.lang, [m.text]), on = tx && trOn(key, m.lang, [m.text, ...m.opts]);
  const q = m.me ? `<span dir="auto">${esc(m.text)}</span>` : mtx(m.text, m.lang, on);
  return `<div class="gpoll${m.multi ? ' multi' : ''}"><b class="gpq">${icon('poll')} ${q}</b>${tx ? trBtn(key, on) : ''}${m.multi ? `<small class="gpmh">${esc(t('gp.multiH'))}</small>` : ''}${m.opts.map((o, i) => {
    const me = mine.includes(i), who = v.filter(x => x[0].includes(i)), k = who.length, pc = n ? Math.round(k * 100 / n) : 0;
    const names = who.map(x => x[2].split(' ')[0]).slice(0, 3).join(', ') + (k > 3 ? ` +${k - 3}` : '');
    return `<button class="gpo${me ? ' on' : ''}" data-act="gvote" data-g="${esc(gid)}" data-p="${esc(m.id)}" data-o="${i}" aria-pressed="${me}" style="--p:${pc}%">
      <span class="gpt">${me ? icon('check') : ''}${m.me ? `<span dir="auto">${esc(o)}</span>` : mtx(o, m.lang, on)}</span><span class="gpn">${k ? pc + '%' : ''}</span>${k ? `<small dir="auto">${esc(names)}</small>` : ''}</button>`;
  }).join('')}<small class="gpc">${esc(t('gp.votes', { n }))}</small></div>`;
}
function gPollSheet(gid) {
  const row = i => `<input class="field" name="o" maxlength="80" placeholder="${esc(t('gp.opt', { n: i }))}" aria-label="${esc(t('gp.opt', { n: i }))}" dir="auto">`;
  const el = sheet(`<h3>${icon('poll')} ${esc(t('gp.new'))}</h3><form class="gform gpf"><input class="field" name="q" maxlength="200" placeholder="${esc(t('gp.q'))}" aria-label="${esc(t('gp.q'))}" required dir="auto">
    <div class="gpos">${row(1)}${row(2)}</div><button type="button" class="btn soft" data-a="add">${icon('add')} ${esc(t('gp.add'))}</button>
    <label class="row gpm"><input type="checkbox" name="multi"><span>${esc(t('gp.multi'))}</span></label>
    <p class="hint">${esc(t('gp.hint'))}</p><button class="btn big">${esc(t('gp.send'))}</button></form>`, { cls: 'tall' });
  const f = el.querySelector('form'), box = f.querySelector('.gpos'), add = f.querySelector('[data-a=add]');
  add.addEventListener('click', () => { const n = box.children.length; if (n >= 6) return; box.insertAdjacentHTML('beforeend', row(n + 1)); box.lastElementChild.focus(); if (n + 1 >= 6) add.hidden = true; });
  f.addEventListener('submit', e => {
    e.preventDefault(); e.stopPropagation();
    const text = f.q.value.trim(), opts = [...box.querySelectorAll('input')].map(x => x.value.trim()).filter(Boolean);
    if (!text || !cleanOpts(opts)) return toast(t('gp.need'));
    closeSheet(); gPush(gid, f.multi.checked ? { kind: 'poll', text, opts, multi: true } : { kind: 'poll', text, opts }); groupChat(gid);
  });
  f.q.focus();
}
const GCALL_MS = 2 * 3600e3;
function gCallPill(m) {
  const open = Date.now() - m.ts < GCALL_MS && m.code;
  return `<div class="callp gcp"><span class="cpi">${icon(m.video ? 'video' : 'phone')}</span><span><b>${esc(t(m.video ? 'gc.video' : 'gc.audio'))}</b><small>${esc(agoShort(m.ts))}</small></span>`
    + (open ? `<button class="btn sm" data-act="gjoin" data-code="${esc(m.code)}" data-v="${m.video ? 1 : 0}">${esc(t('cl.join'))}</button>` : '') + '</div>';
}
function gmHTML(m, i, prev, gid) {
  if (GSYS.includes(m.kind)) return `<p class="gsys">${m.kind === 'timer' ? icon('timer') + ' ' : m.kind === 'pin' ? icon('pin') + ' ' : ''}${esc(gSys(m))}</p>`;
  let inner;
  if (m.del) inner = `<p class="gone"><em>${icon('block')} ${esc(t('ms.deleted'))}</em></p>`;
  else if (m.kind === 'call') inner = gCallPill(m);
  else if (m.kind === 'poll' && m.opts) inner = gPollCard(gid, m);
  else if (m.kind === 'voice') inner = voiceHTML(m, { lang: m.lang }, i, '', gid);
  else if (m.kind === 'sticker') inner = stickerHTML(m);
  else if (m.kind === 'file') inner = fileHTML(m);
  else if (m.kind === 'loc') inner = locHTML(m);
  else if (m.me) inner = `<p dir="auto">${richHtml(m.text)}</p>`;
  else { const key = 'g:' + gid + ':' + m.id, on = trOn(key, m.lang, [m.text]); inner = `<p>${mtx(m.text, m.lang, on, true)}</p>` + (needTr(m.lang, [m.text]) ? trBtn(key, on) : ''); }
  const head = !m.me && prev?.by !== m.by ? `<b class="gwho" style="color:${esc(person(m.by).color || '#888')}" dir="auto">${esc(m.name)}</b>` : '';
  const q = quoteHTML(m, S.gthreads[gid] || [], ''), v = S.greacts[gid]?.[m.id];
  const ed = m.edited && !m.del ? `<small class="edited">${esc(t('ms.edited'))}</small>` : '';
  const rx = m.del ? '' : rxHTML(v, S.me.id, k => k === S.me.id ? t('gr.you') : v[k][2] || '?');
  const mme = !m.me && !m.del && m.text && mentionsOf(m.text).has(S.me.user) ? ' mentme' : '';
  return `<div class="dm ${m.me ? 'me' : 'them'}${m.kind ? ' k-' + m.kind : ''}${m.del ? ' del' : ''}${mme}" data-i="${i}" data-id="${esc(m.id || '')}">${head}${fwHTML(m)}${q}${inner}${ed}${starHTML('g:' + gid, m)}${rx}</div>`;
}
function groupChat(gid) {
  const g = S.groups[gid]; if (!g) return messages();
  const msgs = S.gthreads[gid] ||= [];
  if (S.unread['g:' + gid] || S.ment['g:' + gid]) { delete S.unread['g:' + gid]; delete S.ment['g:' + gid]; save(); }
  const out = !!g.out;
  shell({
    head: `<header class="top"><button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button>
      <button class="who gwhoh" data-act="ginfo" data-g="${esc(gid)}">${groupAv(gid, 34)}<span><b dir="auto">${esc(g.name)}</b><small>${esc(t('gr.members', { n: g.members.length }))}</small></span></button>
      ${out ? '' : `<button class="ib accent" data-act="gcall" data-g="${esc(gid)}" data-v="0" aria-label="${esc(t('gc.audio'))}" title="${esc(t('gc.audio'))}">${icon('phone')}</button><button class="ib accent" data-act="gcall" data-g="${esc(gid)}" data-v="1" aria-label="${esc(t('gc.video'))}" title="${esc(t('gc.video'))}">${icon('video')}</button>`}<button class="ib" data-act="csearch" data-g="${esc(gid)}" aria-label="${esc(t('sr.title'))}" title="${esc(t('sr.title'))}">${icon('search')}</button></header>`,
    nav: false, cls: 'chatv',
    body: `${gjBar(gid)}${pinBar('g:' + gid, msgs)}${schedBar('g:' + gid)}<div class="dms gms" id="dms"><p class="dmlock">${esc(t('ms.private'))}</p>${ttlNote('g:' + gid)}${msgs.map((m, i) => gmHTML(m, i, msgs[i - 1], gid)).join('')}</div>
      ${out ? `<div class="dmblocked"><span>${icon('block')} ${esc(t('gm.out'))}</span></div>` : `${replyBar('g:' + gid)}<div class="mnt" id="mnt" hidden></div><form class="dmf" data-form="gmsg" data-g="${esc(gid)}"><button type="button" class="ib" data-act="gpoll" data-g="${esc(gid)}" aria-label="${esc(t('gp.new'))}" title="${esc(t('gp.new'))}">${icon('poll')}</button><button type="button" class="ib" data-act="attach" data-g="${esc(gid)}" aria-label="${esc(t('af.attach'))}" title="${esc(t('af.attach'))}">${icon('clip')}</button><input class="field" name="m" maxlength="1000" placeholder="${esc(t('gr.write'))}" aria-label="${esc(t('gr.write'))}" autocomplete="off" dir="auto"><button type="button" class="ib accent dmmic" data-act="vrec" data-g="${esc(gid)}" aria-label="${esc(t('vm.record'))}" title="${esc(t('vm.record'))}">${icon('mic')}</button><button class="ib accent dmsend" aria-label="${esc(t('g.send'))}">${icon('send', 'flip')}</button></form>`}`,
  });
  const box = $('#dms'); box.scrollTop = box.scrollHeight;
  for (const m of msgs) if (m.net) gMedia(gid, m);
  if (!out) mentionWire(gid);
  flashPending('g:' + gid, msgs);
  fillMedia(app);
  wallApply('g:' + gid); jumpDo();
  const input = $('.dmf input[name=m]');
  draftWire('g:' + gid, input);
  input?.addEventListener('input', () => $('.dmf')?.classList.toggle('typing', !!input.value.trim()));
  cleanup.push(() => { stopVoice(true); stopPlay(); if (REPLY?.key === 'g:' + gid && location.hash !== '#grp/' + gid) REPLY = null; });
}
function groupInfo(gid) {
  const g = S.groups[gid]; if (!g) return;
  const adm = amAdmin(gid) && !g.out, admins = gAdmins(gid), others = adm ? knownPeople(g.members.map(m => m.by)) : [], ttl = ttlOf('g:' + gid);
  const mem = m => {
    const me = m.uid === S.me.id, isA = admins?.includes(m.uid);
    return `<div class="gmem"><a class="row" href="${me ? '#me' : '#u/' + esc(m.by)}">${avatar(me ? meP() : person(m.by), 36)}<span><b dir="auto">${esc(me ? t('gr.you') : m.name)}</b><small>@${esc(m.by)}</small></span>${isA ? `<em class="gadm">${esc(t('gm.admin'))}</em>` : ''}</a>${adm && !me ? `<button class="ib sm" data-a="mem" data-uid="${esc(m.uid)}" aria-label="${esc(t('rp.more'))}">${icon('more')}</button>` : ''}</div>`;
  };
  const el = sheet(`<div class="ginfo">${groupAv(gid, 72)}<h3 dir="auto">${esc(g.name)}</h3>${adm ? `<button class="btn soft sm" data-a="edit">${icon('keyboard')} ${esc(t('gm.edit'))}</button>` : ''}</div>
    ${g.out ? `<p class="hint">${esc(t('gm.out'))}</p>` : `<label class="tog"><span><b>${esc(t('gm.mute'))}</b><small>${esc(t('gm.muteH'))}</small></span><input type="checkbox" data-a="mute" ${g.mute ? 'checked' : ''}><i></i></label>
    <button type="button" class="ttlrow" data-a="ttl" ${amAdmin(gid) ? '' : 'disabled'}>${icon('timer')}<span><b>${esc(t('dz.title'))}</b><small>${esc(ttlName(ttl))}</small></span></button>`}
    ${adm ? `<button type="button" class="ttlrow" data-a="link">${icon('link')}<span><b>${esc(t('gj.link'))}</b><small>${esc(t('gj.linkS'))}</small></span></button>` : ''}
    ${adm && S.gjreq[gid]?.length ? `<h4 class="sec">${esc(t('gj.reqs'))}</h4><div class="svl">${S.gjreq[gid].map(r => `<div class="gmem gjr"><a class="row" href="#u/${esc(r.by)}">${avatar(person(r.by), 36)}<span><b dir="auto">${esc(r.name)}</b><small>@${esc(r.by)}</small></span></a><button class="btn sm" data-a="jok" data-uid="${esc(r.uid)}">${esc(t('gj.yes'))}</button><button class="btn soft sm" data-a="jno" data-uid="${esc(r.uid)}">${esc(t('gj.no'))}</button></div>`).join('')}</div>` : ''}
    <h4 class="sec">${esc(t('gr.members', { n: g.members.length }))}</h4>
    <div class="svl">${g.members.map(mem).join('')}</div>
    ${adm ? `<details class="gadd"><summary class="btn soft">${icon('add')} ${esc(t('gr.add'))}</summary><form class="gform" data-form="gaddp" data-g="${esc(gid)}">${pickList(others)}${others.length ? `<button class="btn">${esc(t('gr.add'))}</button>` : ''}</form></details>` : ''}
    <div class="gmore"><button class="btn soft" data-a="cpin">${icon('pin')} ${esc(t(S.cpin['g:' + gid] ? 'cp.out' : 'cp.in'))}</button><button class="btn soft" data-a="wall">${icon('image')} ${esc(t('wp.title'))}</button><button class="btn soft" data-a="arch">${icon('archive')} ${esc(t(S.arch['g:' + gid] ? 'ar.out' : 'ar.in'))}</button><button class="btn soft" data-a="xp">${icon('exportf')} ${esc(t('xp.title'))}</button></div>
    <button class="btn danger soft" data-a="leave">${esc(t(g.out ? 'gm.remove' : 'gr.leave'))}</button>`, { cls: 'tall gis' });
  el.addEventListener('change', e => {
    if (e.target.dataset.a !== 'mute') return;
    e.stopPropagation(); g.mute = e.target.checked; save(); badgeUI();
  });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'), a = b?.dataset.a; if (!a || a === 'mute') return;
    if (a === 'edit') return gEditSheet(gid);
    if (a === 'ttl') return ttlSheet('g:' + gid);
    if (a === 'mem') return memMenu(gid, b.dataset.uid);
    if (a === 'link') return gLinkSheet(gid);
    if (a === 'jok' || a === 'jno') { gjDecide(gid, b.dataset.uid, a === 'jok'); return groupInfo(gid); }
    if (a === 'arch') { closeSheet(); archToggle('g:' + gid); return; }
    if (a === 'cpin') { closeSheet(); cpinToggle('g:' + gid); return; }
    if (a === 'wall') return wallSheet('g:' + gid);
    if (a === 'xp') { closeSheet(); return exportChat('g:' + gid); }
    if (a !== 'leave') return;
    if (!await ask(t(g.out ? 'gm.remove' : 'gr.leaveQ'), t(g.out ? 'gm.remove' : 'gr.leave'))) return;
    if (!g.out) {
      // le seul administrateur s'en va : un autre membre le devient
      const next = g.members.find(y => y.uid !== S.me.id);
      if (g.admins?.length === 1 && g.admins[0] === S.me.id && next) await gSend(gid, { id: board.newId('m'), ts: Date.now(), lang: S.me.lang, kind: 'admin', admins: [next.uid] });
      await gSend(gid, { id: board.newId('m'), ts: Date.now(), lang: S.me.lang, kind: 'sys', text: 'left' });
    }
    board.leaveGroup(gid);
    for (const o of [S.groups, S.gthreads, S.gvotes, S.greacts]) delete o[gid];
    wallDrop('g:' + gid);
    for (const o of [S.ttl, S.pins, S.ment, S.unread, S.arch, S.cpin, S.cdraft]) delete o['g:' + gid];
    delete S.gjreq[gid];
    S.gleft[gid] = 1; save();
    location.hash = '#msgs';
  });
}
/* ----- v77 : gérer un groupe, messages éphémères, épingler, étoiles, transférer, citer (@), partager l'écran ----- */
// les lignes « de service » d'un groupe (pas des messages : on n'y répond pas, on ne les transfère pas)
const GSYS = ['sys', 'add', 'timer', 'pin', 'meta', 'admin', 'kick'];
const GMGMT = ['timer', 'pin', 'meta', 'admin', 'kick'];
const notMsg = m => GSYS.includes(m.kind) || m.kind === 'call' || m.kind === 'ttl';
const msgKey = m => m.id || 't' + m.ts;

/* Les administrateurs d'un groupe : ses comptes (g.admins). Un groupe créé avant la v77 n'en a pas : son créateur
   (la ligne signée « a créé le groupe ») l'est ; si elle n'est plus là, tout le monde, comme avant. */
function gAdmins(gid) {
  const g = S.groups[gid]; if (!g) return null;
  if (g.admins?.length) return g.admins;
  const c = (S.gthreads[gid] || []).find(x => x.kind === 'sys' && x.text === 'new' && x.from);
  return c && g.members.some(y => y.uid === c.from) ? [c.from] : null; // parti : plus personne ne gère (tout le monde, comme avant)
}
const isAdmin = (gid, uid) => { const a = gAdmins(gid); return !a || a.includes(uid); };
const amAdmin = gid => !!S.groups[gid] && !S.groups[gid].out && isAdmin(gid, S.me.id);
// un message de gestion arrive (signé par son auteur, js/board.js) : seulement d'un administrateur ; et pas plus ancien
// que l'état donné par l'invitation (g.snap : membres, administrateurs, nom et photo) ni que ce que je sais déjà
function gApply(gid, g, m) {
  if (!isAdmin(gid, m.from)) return false;
  const newer = k => { if ((g[k] || 0) >= m.ts) return false; g[k] = m.ts; return true; };
  if (m.kind === 'timer') { setTtl('g:' + gid, m.ttl, m.ts); return true; }
  if (m.kind === 'pin') { setPin('g:' + gid, m.ref, m.ts); return true; }
  if (m.ts <= (g.snap || 0)) return true; // déjà compris dans l'invitation : la ligne reste, sans effet
  if (m.kind === 'add') for (const x of m.members) if (g.members.length < 32 && !g.members.some(y => y.uid === x.uid) && (g.kicked?.[x.uid] || 0) < m.ts) g.members.push(x);
  if (m.kind === 'meta' && newer('metaTs')) { g.name = m.text; if (m.gav === '-') delete g.av; else if (m.gav && okGav(m.gav)) g.av = m.gav; }
  if (m.kind === 'admin' && newer('admTs')) g.admins = m.admins;
  if (m.kind === 'kick') for (const x of m.members) {
    (g.kicked ||= {})[x.uid] = m.ts;
    if (x.uid === S.me.id) { g.out = 1; board.leaveGroup(gid); } // retiré·e : je ne lis plus le groupe (sa clé va changer)
    else { g.members = g.members.filter(y => y.uid !== x.uid); if (g.admins) g.admins = g.admins.filter(u => u !== x.uid); }
  }
  return true;
}
// un administrateur m'envoie l'état du groupe (après avoir retiré quelqu'un : une nouvelle clé, que le retiré n'a pas)
function gUpdate(gid, g, m) {
  const ts = Math.min(m.ts, Date.now());
  if (ts <= (g.keyTs || g.snap || 0) || !isAdmin(gid, m.from)) return;
  g.keyTs = ts; g.snap = Math.max(g.snap || 0, ts);
  g.name = m.gname; g.members = m.members; if (m.admins) g.admins = m.admins; if (m.gav) g.av = m.gav;
  const was = g.out; delete g.out;
  if (m.key !== g.key || was) { g.key = m.key; board?.leaveGroup(gid); openBoard()?.then(() => board.joinGroup(gid, m.key)).catch(() => {}); }
  save();
  if (location.hash === '#grp/' + gid && !VR) groupChat(gid); else if (onMsgs()) messages(true);
}
// écrire en privé à un membre (même s'il n'est pas dans mes contacts : sa clé, vue sur le réseau)
function memTo(x) { const n = netTo(x.by); if (n) return n; const p = boardOn && board.people.get(x.uid); return p?.pub ? { uid: x.uid, pub: p.pub } : null; }
// Retirer quelqu'un : la ligne part (avec l'ancienne clé : il la voit), puis le groupe change de clé, donnée en privé
// à chacun des autres. Le retiré garde l'ancienne : il ne lit plus rien de nouveau.
async function gKick(gid, uid) {
  const g = S.groups[gid], x = g?.members.find(y => y.uid === uid); if (!x || !amAdmin(gid) || uid === S.me.id) return;
  if (!g.admins?.length) g.admins = gAdmins(gid) || [S.me.id]; // groupe d'avant la v77 : il a désormais des administrateurs
  const e = { id: board.newId('m'), me: true, from: S.me.id, by: S.me.user, name: S.me.name, lang: S.me.lang, ts: Date.now(), kind: 'kick', members: [x] };
  (S.gthreads[gid] ||= []).push(e);
  (g.kicked ||= {})[uid] = e.ts; g.members = g.members.filter(y => y.uid !== uid); g.admins = g.admins.filter(u => u !== uid);
  save(); gRedraw(gid);
  await gSend(gid, { ...e });
  const key = b64k(crypto.getRandomValues(new Uint8Array(32)));
  g.key = key; g.keyTs = g.snap = Date.now(); save();
  board.leaveGroup(gid); await board.joinGroup(gid, key);
  const need = g.members.filter(y => y.uid !== S.me.id);
  for (const y of need) if (!memTo(y)) board.follow(y.uid);
  for (let i = 0; i < 25 && need.some(y => !memTo(y)); i++) await sleep(200);
  let miss = 0;
  for (const y of need) {
    const to = memTo(y); if (!to) { miss++; continue; }
    board.dm(to, { id: 'x' + rid(), ts: Date.now(), lang: S.me.lang, kind: 'grp', gid, key, gname: g.name, members: g.members, admins: g.admins, gav: g.av }).catch(() => {});
  }
  if (miss) toast(t('gm.missKey', { n: miss }));
}
function memMenu(gid, uid) {
  const g = S.groups[gid], x = g?.members.find(y => y.uid === uid); if (!x || !amAdmin(gid)) return;
  const isA = (gAdmins(gid) || []).includes(uid);
  const s = sheet(`<div class="menu"><div class="mhead">${avatar(person(x.by), 40)}<b dir="auto">${esc(x.name)}</b></div>
    <button data-a="adm">${icon('star')}<span>${esc(t(isA ? 'gm.unadmin' : 'gm.mkadmin'))}</span></button>
    <button data-a="kick" class="danger">${icon('block')}<span>${esc(t('gm.kick'))}</span></button>
    <button data-a="close">${icon('close')}<span>${esc(t('g.cancel'))}</span></button></div>`);
  s.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'close') return closeSheet();
    if (a === 'adm') {
      const cur = gAdmins(gid) || [S.me.id], next = isA ? cur.filter(u => u !== uid) : [...new Set([...cur, uid])];
      if (!next.length) return;
      g.admins = next; const m = gPush(gid, { kind: 'admin', admins: next }); g.admTs = m.ts; save();
      closeSheet(); return groupChat(gid);
    }
    if (a === 'kick') {
      if (!await ask(t('gm.kickQ', { name: x.name }), t('gm.kick'))) return;
      closeSheet(); await gKick(gid, uid);
    }
  });
}
// le nom et la photo du groupe (une petite image, 128 × 128)
function gEditSheet(gid) {
  const g = S.groups[gid]; if (!g || !amAdmin(gid)) return;
  const old = g.av || ''; let av = old;
  const pv = () => `<span class="av gav gavp" style="--s:76px;--c:${gColor(gid)}">${av ? `<img src="${esc(av)}" alt="">` : icon('users')}</span>`;
  const el = sheet(`<h3>${esc(t('gm.edit'))}</h3><form class="gform gedf"><label class="avpick"><span class="gavw">${pv()}</span><span>${esc(t('gm.photo'))}</span><input type="file" accept="image/*" hidden></label>
    <button type="button" class="btn soft sm" data-a="noav" ${av ? '' : 'hidden'}>${esc(t('gm.noPhoto'))}</button>
    <input class="field" name="n" maxlength="60" value="${esc(g.name)}" required dir="auto" aria-label="${esc(t('gr.name'))}"><button class="btn big">${esc(t('mm.save'))}</button></form>`);
  const f = el.querySelector('form'), nb = el.querySelector('[data-a=noav]'), draw = () => { el.querySelector('.gavw').innerHTML = pv(); nb.hidden = !av; };
  f.querySelector('input[type=file]').addEventListener('change', async e => {
    e.stopPropagation(); const file = e.target.files?.[0]; if (!file) return;
    try { const r = await readImage(file, 512); av = square(r.img, 128); if (!okGav(av)) { av = old; return toast('✕'); } draw(); } catch { toast('✕'); }
  });
  nb.addEventListener('click', () => { av = ''; draw(); });
  f.addEventListener('submit', e => {
    e.preventDefault(); e.stopPropagation();
    const name = f.n.value.trim(); if (!name) return;
    closeSheet();
    if (name === g.name && av === old) return;
    g.name = name; if (av) g.av = av; else delete g.av;
    const m = gPush(gid, av === old ? { kind: 'meta', text: name } : { kind: 'meta', text: name, gav: av || '-' });
    g.metaTs = m.ts; if (m.gav) m.gav = 1; save();
    groupChat(gid);
  });
}

/* ----- Messages éphémères : chaque message porte sa durée (ttl, en secondes) ; chaque appareil l'efface à l'heure dite.
         Le réglage d'une conversation (S.ttl[clé] = { v, ts }) : le plus récent l'emporte, des deux côtés. ----- */
const TTL_NAMES = { 0: 'dz.off0', 3600: 'dz.h1', 86400: 'dz.d1', 604800: 'dz.w1' };
const ttlName = v => t(TTL_NAMES[v] || 'dz.off0');
const ttlOf = k => S.ttl[k]?.v || 0;
function setTtl(k, v, ts) { if (!TTLS.includes(v) || (S.ttl[k]?.ts || 0) >= ts) return false; S.ttl[k] = { v, ts }; return true; }
const ttlNote = k => ttlOf(k) ? `<p class="dmlock ttln">${icon('timer')} ${esc(t('dz.note', { d: ttlName(ttlOf(k)) }))}</p>` : '';
function ttlSheet(k) {
  const cur = ttlOf(k);
  const el = sheet(`<h3>${icon('timer')} ${esc(t('dz.title'))}</h3><p class="hint">${esc(t('dz.hint'))}</p><div class="reasons" role="radiogroup">${TTLS.map(v => `<label><input type="radio" name="ttl" value="${v}" ${v === cur ? 'checked' : ''}><span>${esc(ttlName(v))}</span></label>`).join('')}</div>`);
  el.addEventListener('change', e => {
    e.stopPropagation();
    const v = +e.target.value; closeSheet();
    if (v === cur || !TTLS.includes(v)) return;
    if (k.startsWith('g:')) {
      const gid = k.slice(2); if (!amAdmin(gid)) return;
      const m = gPush(gid, { kind: 'timer', ttl: v }); setTtl(k, v, m.ts); save();
      return groupChat(gid);
    }
    const user = k.slice(2), ts = Date.now();
    setTtl(k, v, ts);
    (S.threads[user] ||= []).push({ kind: 'ttl', ttl: v, me: true, ts }); save();
    if (netTo(user)) dmControl(user, { kind: 'timer', ttl: v });
    location.hash === '#chat/' + user ? chat(user) : (location.hash = '#chat/' + user);
  });
}
function ttlIn(m) {
  const ts = Math.min(m.ts, Date.now());
  if (!setTtl('d:' + m.by, m.ttl, ts)) return;
  const l = S.threads[m.by] ||= [];
  l.push({ kind: 'ttl', ttl: m.ttl, me: false, ts, id: m.id }); l.sort((a, b) => a.ts - b.ts); save();
  if (location.hash === '#chat/' + m.by && !VR) dRedraw(m.by);
}
// les messages dont le temps est passé : effacés de l'appareil (avec leur photo, vidéo ou son)
function purgeTtl() {
  if (!S.me) return;
  const now = Date.now(), gone = m => m.ttl && !notMsg(m) && m.ts + m.ttl * 1000 <= now;
  let any = false, here = false;
  const cut = (l, h) => {
    if (!l?.some(gone)) return;
    for (const m of l) if (gone(m) && m.mid) idb.delMedia(m.mid).catch(() => {});
    const keep = l.filter(m => !gone(m)); l.length = 0; l.push(...keep);
    any = true; if (location.hash === h) here = true;
  };
  for (const [u, l] of Object.entries(S.threads)) cut(l, '#chat/' + u);
  for (const [g, l] of Object.entries(S.gthreads)) cut(l, '#grp/' + g);
  if (!any) return;
  save();
  if (here && !VR) { const u = location.hash.match(/^#chat\/(.+)$/), g = location.hash.match(/^#grp\/(.+)$/); if (u) dRedraw(decodeURIComponent(u[1])); else if (g) gRedraw(decodeURIComponent(g[1])); }
  else if (onMsgs()) messages(true);
}

/* ----- Épingler : un message en haut de la conversation, pour les deux (dans un groupe : un administrateur) ----- */
function setPin(k, id, ts) { if ((S.pins[k]?.ts || 0) >= ts) return false; S.pins[k] = { id: id || '', ts }; return true; }
function pinBar(k, list) {
  const id = S.pins[k]?.id; if (!id) return '';
  const m = list.find(x => msgKey(x) === id); if (!m || m.del) return '';
  return `<button type="button" class="pinbar" data-act="pingo" data-r="${esc(id)}">${icon('pin')}<span dir="auto">${esc(snip(m))}</span></button>`;
}
function pinMsg(x) {
  const m = x.m, k = x.gid ? 'g:' + x.gid : 'd:' + x.user, id = msgKey(m), on = S.pins[k]?.id === id;
  if (x.gid) {
    if (!m.id || !amAdmin(x.gid)) return;
    const e = gPush(x.gid, on ? { kind: 'pin' } : { kind: 'pin', ref: id }); e.ref = on ? '' : id;
    setPin(k, on ? '' : id, e.ts); save(); return gRedraw(x.gid);
  }
  setPin(k, on ? '' : id, Date.now()); save();
  if (m.id && !PEOPLE[x.user] && netTo(x.user)) dmControl(x.user, on ? { kind: 'pin' } : { kind: 'pin', ref: m.id });
  dRedraw(x.user);
}
// la conversation ouverte et sa liste de messages
function curChat() {
  const g = location.hash.match(/^#grp\/(.+)$/), c = location.hash.match(/^#chat\/(.+)$/);
  if (g) { const gid = decodeURIComponent(g[1]); return { k: 'g:' + gid, list: S.gthreads[gid] || [] }; }
  if (c) { const u = decodeURIComponent(c[1]); return { k: 'd:' + u, list: S.threads[u] || [] }; }
  return null;
}
function goMsg(id) {
  const c = curChat(); if (!c) return;
  const i = c.list.findIndex(m => msgKey(m) === id), d = i >= 0 && $(`#dms .dm[data-i="${i}"]`);
  if (d) flashMsg(d);
}

/* ----- Étoiles : les messages que je garde (sur cet appareil seulement) ----- */
const isStar = (k, m) => (S.stars || []).some(s => s.k === k && s.id === msgKey(m));
const starHTML = (k, m) => !m.del && isStar(k, m) ? `<i class="stm" title="${esc(t('sm.starred'))}">★</i>` : '';
function starMsg(x) {
  const k = x.gid ? 'g:' + x.gid : 'd:' + x.user, id = msgKey(x.m), l = S.stars ||= [], i = l.findIndex(s => s.k === k && s.id === id);
  if (i >= 0) l.splice(i, 1); else { l.unshift({ k, id, at: Date.now() }); if (l.length > 300) l.length = 300; }
  save(); toast(t(i >= 0 ? 'sm.removed' : 'sm.added'));
  if (x.gid) gRedraw(x.gid); else dRedraw(x.user);
}
let FLASH = null; // le message à montrer en arrivant dans la conversation
function flashPending(k, list) {
  if (FLASH?.k !== k) return;
  const id = FLASH.id; FLASH = null;
  const i = list.findIndex(m => msgKey(m) === id), d = i >= 0 && $(`#dms .dm[data-i="${i}"]`);
  if (d) setTimeout(() => flashMsg(d), 350);
}
function starsSheet() {
  const rows = [];
  S.stars = (S.stars || []).filter(s => {
    const l = s.k[0] === 'g' ? S.gthreads[s.k.slice(2)] : S.threads[s.k.slice(2)], m = l?.find(y => msgKey(y) === s.id);
    if (!m || m.del) return false; // effacé, éphémère passé, groupe quitté
    rows.push({ s, m }); return true;
  });
  save();
  const where = s => s.k[0] === 'g' ? S.groups[s.k.slice(2)]?.name || '' : person(s.k.slice(2)).name;
  const who = (s, m) => m.me ? t('gr.you') : s.k[0] === 'g' ? m.name : person(s.k.slice(2)).name;
  const el = sheet(`<h3>${icon('star')} ${esc(t('sm.title'))}</h3>${rows.length ? `<div class="srl">${rows.map(({ s, m }, j) => `<button type="button" class="srr" data-j="${j}"><span class="srh"><b dir="auto">${esc(who(s, m))}</b><small dir="auto">${esc(where(s))} · ${esc(agoShort(m.ts))}</small></span><span class="srt" dir="auto">${esc(snip(m))}</span></button>`).join('')}</div>` : `<p class="empty">${esc(t('sm.empty'))}</p>`}`, { cls: 'tall srs' });
  el.addEventListener('click', e => {
    const b = e.target.closest('.srr'); if (!b) return;
    const { s } = rows[+b.dataset.j], h = (s.k[0] === 'g' ? '#grp/' : '#chat/') + s.k.slice(2);
    closeSheet(); FLASH = { k: s.k, id: s.id };
    if (location.hash === h) { const c = curChat(); flashPending(s.k, c?.list || []); } else location.hash = h;
  });
}

/* ----- Transférer : une copie du message (texte, sticker, message vocal, photo, vidéo), marquée « transféré » ----- */
const fwHTML = m => m.fw && !m.del ? `<small class="fwd">↪ ${esc(t('mm.fwd'))}</small>` : '';
const canFw = m => !m.del && !m.once && (!m.kind || m.kind === 'text' || m.kind === 'sticker' || (m.kind === 'voice' && !!(m.mid || m.text)) || ((m.kind === 'img' || m.kind === 'vid' || m.kind === 'file') && !!m.mid) || m.kind === 'loc');
function fwSheet(x) {
  const m = x.m, media = m.kind === 'img' || m.kind === 'vid'; // photos et vidéos : en privé seulement (un groupe n'en reçoit pas)
  const ts = threads().map(([u]) => u);
  const rows = [...[...ts, ...knownPeople(ts).map(c => c.by)].map(u => ({ k: 'd:' + u, name: person(u).name, av: avatar(person(u), 40) })),
    ...(media ? [] : Object.entries(S.groups).filter(([, g]) => !g.out).map(([gid, g]) => ({ k: 'g:' + gid, name: g.name, av: groupAv(gid, 40) })))];
  const el = sheet(`<h3>↪ ${esc(t('fw.title'))}</h3><div class="svl fwl">${rows.map(r => `<button type="button" class="row" data-k="${esc(r.k)}">${r.av}<span><b dir="auto">${esc(r.name)}</b></span></button>`).join('') || `<p class="empty">${esc(t('ms.empty'))}</p>`}</div>`, { cls: 'tall' });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    closeSheet(); if (await fwSend(m, b.dataset.k)) toast(t('fw.done'));
  });
}
async function fwSend(m, k) {
  const o = { fw: true };
  if (m.kind) o.kind = m.kind;
  for (const f of ['text', 'sticker', 'emoji', 'dur', 'w', 'h', 'fn', 'lat', 'lon', 'acc', 'sz']) if (m[f] !== undefined) o[f] = m[f];
  // sa propre copie du fichier : effacer l'original n'efface pas le message transféré
  if (m.mid) { const r = await idb.getMedia(m.mid).catch(() => null); if (!r?.blob) { toast('✕'); return false; } o.mid = await saveMedia(r.blob); }
  const keep = REPLY; REPLY = null; // une réponse en cours ailleurs ne part pas avec
  if (k[0] === 'g') { const gid = k.slice(2); if (S.groups[gid] && !S.groups[gid].out) gPush(gid, o); }
  else pushDm(k.slice(2), o);
  REPLY = keep;
  return true;
}

/* ----- v80 : fichiers, position, transcrire un message vocal, lien d'invitation d'un groupe, verrou, archives,
         brouillons de conversation, exporter une conversation ----- */
const chatKey = to => to.gid ? 'g:' + to.gid : 'd:' + to.user;
const fmtSize = n => !n ? '' : n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1) + ' MB';
// joindre : un fichier ou ma position (dans une conversation ou un groupe)
function attachSheet(to) {
  const d = to.gid ? `data-g="${esc(to.gid)}"` : `data-u="${esc(to.user)}"`;
  const el = sheet(`<div class="menu attm">
    <label class="mmi">${icon('file')}<span><b>${esc(t('af.file'))}</b><small>${esc(t('af.fileH', { n: 8 }))}</small></span><input type="file" data-pick="file" ${d} hidden></label>
    <button data-a="loc">${icon('pin')}<span><b>${esc(t('lc.title'))}</b><small>${esc(t('lc.short'))}</small></span></button>
    ${to.user && netTo(to.user) ? `<label class="mmi">${icon('once')}<span><b>${esc(t('vo.title'))}</b><small>${esc(t('vo.hint'))}</small></span><input type="file" accept="image/*" data-pick="once" ${d} hidden></label>` : ''}
    <button data-a="sched">${icon('timer')}<span><b>${esc(t('sq.title'))}</b><small>${esc(t('sq.short'))}</small></span></button>
    <button data-a="close">${icon('close')}<span>${esc(t('g.cancel'))}</span></button></div>`);
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'close') return closeSheet();
    if (a === 'loc') return locSheet(to);
    if (a === 'sched') return schedSheet(to);
  });
}
// Un fichier (PDF, document, archive…) : 8 Mo au plus. Il voyage chiffré comme une photo, toujours en
// « application/octet-stream » ; chez l'autre, il n'est jamais ouvert dans la page : seulement enregistré.
async function sendDoc(to, file) {
  if (!file) return;
  if (!file.size) return toast('✕');
  if (file.size > MAX_MEDIA) return toast(t('af.big', { n: 8 }));
  if (to.gid && (!S.groups[to.gid] || S.groups[to.gid].out)) return;
  const fn = cleanFn(file.name) || 'file';
  const o = { kind: 'file', mid: await saveMedia(new Blob([file], { type: FILE_MT })), fn, sz: file.size };
  if (to.gid) { gPush(to.gid, o); if (location.hash === '#grp/' + to.gid) groupChat(to.gid); }
  else pushDm(to.user, o);
}
function fileHTML(m) {
  if (m.net || !m.mid) return `<div class="filec wait">${m.net ? '<span class="spin"></span>' : icon('file')}<span><b dir="auto">${esc(m.fn || '')}</b><small><bdi dir="ltr">${esc(fmtSize(m.sz))}</bdi></small></span></div>`;
  return `<button class="filec" data-act="fdl" data-mid="${esc(m.mid)}" data-fn="${esc(m.fn || '')}">${icon('file')}<span><b dir="auto">${esc(m.fn || '')}</b><small><bdi dir="ltr">${esc(fmtSize(m.sz))}</bdi> · ${esc(t('af.save'))}</small></span>${icon('download')}</button>`;
}
async function fileSave(mid, fn) {
  const r = await idb.getMedia(mid).catch(() => null);
  if (!r?.blob) return toast(t('af.gone'));
  const u = URL.createObjectURL(new Blob([r.blob], { type: FILE_MT })), a = document.createElement('a');
  a.href = u; a.download = cleanFn(fn) || 'file'; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60e3);
}
// Ma position, une seule fois (pas de suivi) : demandée au moment de l'envoyer, montrée avant de partir.
// Chez l'autre : les coordonnées et un lien vers la carte (OpenStreetMap, ouvert seulement s'il le touche).
function locSheet(to) {
  if (!navigator.geolocation) return toast(t('lc.fail'));
  const el = sheet(`<h3>${icon('pin')} ${esc(t('lc.title'))}</h3><p class="hint">${esc(t('lc.hint'))}</p>
    <p class="locw" id="locw" aria-live="polite"><span class="spin"></span> ${esc(t('lc.finding'))}</p>
    <button class="btn big" data-a="send" disabled>${icon('send', 'flip')} ${esc(t('lc.send'))}</button>`);
  let pos = null;
  navigator.geolocation.getCurrentPosition(p => {
    if (!el.isConnected) return;
    const c = p.coords;
    pos = { lat: Math.round(c.latitude * 1e5) / 1e5, lon: Math.round(c.longitude * 1e5) / 1e5, acc: Math.min(100000, Math.round(c.accuracy || 0)) };
    $('#locw', el).innerHTML = `${icon('pin')} <span dir="ltr">${esc(locTxt(pos))}</span>`;
    $('[data-a=send]', el).disabled = false;
  }, err => { const w = $('#locw', el); if (w) w.textContent = t(err?.code === 1 ? 'lc.denied' : 'lc.fail'); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
  el.addEventListener('click', e => {
    if (!e.target.closest('[data-a=send]') || !pos) return;
    closeSheet();
    const o = { kind: 'loc', ...pos };
    if (to.gid) { if (!S.groups[to.gid] || S.groups[to.gid].out) return; gPush(to.gid, o); if (location.hash === '#grp/' + to.gid) groupChat(to.gid); }
    else pushDm(to.user, o);
  });
}
const locTxt = m => `${Number(m.lat).toFixed(5)}, ${Number(m.lon).toFixed(5)}${m.acc ? ` · ±${m.acc} m` : ''}`;
const locUrl = m => `https://www.openstreetmap.org/?mlat=${Number(m.lat)}&mlon=${Number(m.lon)}#map=17/${Number(m.lat)}/${Number(m.lon)}`;
const locHTML = m => `<a class="locc" href="${esc(locUrl(m))}" target="_blank" rel="noopener noreferrer">${icon('pin')}<span><b>${esc(t('lc.title'))}</b><small dir="ltr">${esc(locTxt(m))}</small><small class="lco">${esc(t('lc.open'))}</small></span></a>`;

// Transcrire un message vocal arrivé sans texte (la reconnaissance vocale n'était pas là pendant l'enregistrement) :
// Whisper, sur l'appareil (js/stt.js : le son ne part nulle part ; l'outil se télécharge une fois)
const VTX = new Map();
async function vtrans(btn) {
  const g = btn.dataset.g, user = btn.dataset.u, m = (g ? S.gthreads[g] : S.threads[user])?.[+btn.dataset.i];
  if (!m || m.text || !m.mid || VTX.has(m)) return;
  const r = await idb.getMedia(m.mid).catch(() => null);
  if (!r?.blob) return toast(t('vt.fail'));
  const lang = m.lang || (m.me ? S.me.lang : g ? S.me.lang : person(user).lang);
  const redraw = () => { if (g ? location.hash === '#grp/' + g : location.hash === '#chat/' + user) { if (VR) return; if (g) gRedraw(g); else dRedraw(user); } };
  VTX.set(m, t('vt.busy')); redraw();
  try {
    const lines = await transcribe(r.blob, lang, (step, pct) => {
      VTX.set(m, step === 'load' ? t('vt.load', { n: pct || 0 }) : t('vt.busy'));
      const b = $(`.vtb[data-i="${btn.dataset.i}"]`); if (b) b.lastChild.textContent = ' ' + VTX.get(m);
    });
    const text = lines.map(x => x[1]).join(' ').replace(/\s+/g, ' ').trim().slice(0, 1000);
    if (text) { m.text = text; m.ttx = 1; save(); } else toast(t('vt.none'));
  } catch { toast(t('vt.fail')); }
  VTX.delete(m); redraw();
}
const vtBtn = (m, src, i) => !m.text && m.mid && canAuto
  ? `<button class="vhear vtb" data-act="vtrans" ${src} data-i="${i}" ${VTX.has(m) ? 'disabled' : ''}>${icon('keyboard')}<span> ${esc(VTX.get(m) || t('vt.do'))}</span></button>` : '';

/* ----- Lien d'invitation d'un groupe (et son QR code) : la personne qui l'ouvre demande à entrer ; l'administrateur
   qui a fait le lien accepte ou non. Le lien porte un code tiré au hasard ; « Nouveau lien » rend l'ancien inutile. ----- */
const gjUrl = (gid, g) => location.origin + location.pathname + '#gj/' + gid + '/' + g.inv + '/' + S.me.user;
function gLinkSheet(gid) {
  const g = S.groups[gid]; if (!g || !amAdmin(gid)) return;
  if (!g.inv) { g.inv = callCode(); save(); }
  const url = gjUrl(gid, g);
  const el = sheet(`<div class="qrs"><h3>${esc(t('gj.link'))}</h3>
    <div class="qrbox">${qrSvg(url, { label: t('gj.link') })}</div>
    <p class="qrx">${esc(t('gj.linkH'))}</p>
    <div class="qrb">${navigator.share ? `<button class="btn" data-a="share">${icon('share')} ${esc(t('qr.share'))}</button>` : ''}<button class="btn soft" data-a="copy">${icon('link')} ${esc(t('qr.copy'))}</button></div>
    <input class="field gjurl" readonly value="${esc(url)}" aria-label="${esc(t('gj.link'))}" dir="ltr">
    <button class="btn danger soft" data-a="reset">${esc(t('gj.reset'))}</button></div>`, { cls: 'tall' });
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'share') navigator.share({ title: g.name, url }).catch(() => {});
    if (a === 'copy') { try { await navigator.clipboard.writeText(url); toast(t('mm.copied')); } catch { $('.gjurl', el)?.select(); } }
    if (a === 'reset') { if (!await ask(t('gj.resetQ'), t('gj.reset'))) return; g.inv = callCode(); save(); gLinkSheet(gid); toast(t('gj.resetD')); }
  });
}
// la page qu'ouvre le lien
let GJT = 0;
function gjPage(gid, code, admin) {
  clearTimeout(GJT);
  if (!/^g[\w-]{4,40}$/.test(gid || '') || !/^[a-z0-9]{12}$/.test(code || '') || !/^[a-z0-9._]{3,24}$/.test(admin || '')) return messages();
  const g = S.groups[gid];
  if (g && !g.out) { history.replaceState(null, '', '#grp/' + gid); return groupChat(gid); }
  const p = person(admin), sent = S.gjsent[gid], can = admin !== S.me.user && !!netTo(admin);
  shell({
    head: topBar(esc(t('gj.title')), { back: true }),
    body: `<div class="pad gjp">${avatar(p, 72)}<h3 dir="auto">${esc(t('gj.ask', { name: p.name || admin }))}</h3><p class="hint">${esc(t('gj.askH'))}</p>
      ${sent ? `<p class="hint gjok">${icon('check')} ${esc(t('gj.sent'))}</p>` : ''}
      ${admin === S.me.user ? '' : can ? `<button class="btn big" data-act="gjask" data-g="${esc(gid)}" data-c="${esc(code)}" data-u="${esc(admin)}">${esc(t(sent ? 'gj.again' : 'gj.send'))}</button>` : `<p class="hint"><span class="spin"></span> ${esc(t('gj.wait'))}</p>`}</div>`,
    cls: 'feedv',
  });
  // le compte de l'administrateur n'est pas encore arrivé des relais : on regarde de nouveau
  if (!can && admin !== S.me.user) GJT = setTimeout(() => { if (location.hash === '#gj/' + gid + '/' + code + '/' + admin) gjPage(gid, code, admin); }, 2500);
}
function gjAsk(gid, code, admin) {
  if (!netTo(admin)) return toast(t('ms.notYet', { name: person(admin).name || admin }));
  delete S.gleft[gid]; // je l'avais quitté : je demande à y revenir
  S.gjsent[gid] = Date.now(); save();
  dmControl(admin, { kind: 'gjoin', gid, code });
  toast(t('gj.sentT'));
  gjPage(gid, code, admin);
}
// chez l'administrateur : une demande arrive (seulement avec le code de mon lien en cours)
function gjoinIn(m) {
  const g = S.groups[m.gid];
  if (!g || g.out || !g.inv || g.inv !== m.code || !amAdmin(m.gid)) return;
  if (g.members.some(x => x.uid === m.from) || g.members.length >= 32) return;
  const l = S.gjreq[m.gid] ||= [];
  if (l.some(x => x.uid === m.from) || l.length >= 30) return;
  l.push({ uid: m.from, by: m.by, name: String(m.name || m.by).slice(0, 40), ts: Date.now() }); save();
  const s = t('gj.reqIn', { name: m.name || m.by, g: g.name });
  toast(s); noteShow(g.name, s, '#grp/' + m.gid, 'gj-' + m.gid);
  if (location.hash === '#grp/' + m.gid && !VR) gRedraw(m.gid);
}
// accepter : la personne entre comme si je l'ajoutais (elle reçoit la clé du groupe, en privé) ; son compte doit
// être bien celui qui a demandé
function gjDecide(gid, uid, yes) {
  const g = S.groups[gid], l = S.gjreq[gid] || [], r = l.find(x => x.uid === uid); if (!g || !r) return;
  if (yes) {
    if (!amAdmin(gid)) return;
    if (netTo(r.by)?.uid !== uid) return toast(t('ms.notYet', { name: r.name }));
    if (!g.members.some(x => x.uid === uid)) { addContact(r.by); gAddUsers(gid, [r.by]); }
    toast(t('gj.added', { name: r.name }));
  }
  S.gjreq[gid] = l.filter(x => x.uid !== uid); if (!S.gjreq[gid].length) delete S.gjreq[gid];
  save();
}
const gjBar = gid => amAdmin(gid) && S.gjreq[gid]?.length ? `<button class="gjbar" data-act="ginfo" data-g="${esc(gid)}">${icon('users')} ${esc(t('gj.n', { n: S.gjreq[gid].length }))}</button>` : '';

/* ----- Archives : une conversation rangée à part (sans l'effacer) ; elle y reste quand un message arrive,
   et ne compte plus dans la pastille ----- */
const arKey = k => k.startsWith('d:') ? k.slice(2) : k; // les clés de S.unread : le compte, ou « g:groupe »
const isArch = k => !!S.arch[arKey(k)];
const onMsgs = () => location.hash === '#msgs' || location.hash === '#msgs/arch'; // la liste, ou les archives : à redessiner quand un message arrive
function archToggle(k) {
  const a = arKey(k);
  if (S.arch[a]) delete S.arch[a]; else { S.arch[a] = Date.now(); delete S.cpin[a]; }
  save(); badgeUI(); toast(t(S.arch[a] ? 'ar.done' : 'ar.undone'));
}

/* ----- Brouillons de conversation : ce que j'ai commencé à écrire reste, conversation par conversation ----- */
let CDK = '', CDT = 0;
function draftWire(k, input) {
  if (!input) return;
  CDK = k;
  const d = S.cdraft[k];
  if (d?.v && !input.value) { input.value = d.v; input.form?.classList.toggle('typing', !!d.v.trim()); }
  input.addEventListener('input', () => { draftSet(k, input.value, false); });
  cleanup.push(() => { if (CDK !== k) return; const i = $('.dmf input[name=m]'); if (i) draftSet(k, i.value, true); CDK = ''; });
}
function draftSet(k, v, now) {
  const had = S.cdraft[k]?.v || '';
  if (v.trim()) S.cdraft[k] = { v: v.slice(0, 1000), ts: Date.now() }; else delete S.cdraft[k];
  if (had === (S.cdraft[k]?.v || '')) return;
  clearTimeout(CDT);
  if (now) save(); else CDT = setTimeout(save, 600);
}
const draftDrop = k => { clearTimeout(CDT); delete S.cdraft[k]; };
document.addEventListener('visibilitychange', () => { if (document.hidden && CDK) { const i = $('.dmf input[name=m]'); if (i) draftSet(CDK, i.value, true); } });

/* ----- Exporter une conversation : un fichier texte, sur cet appareil (il n'est plus chiffré : c'est dit) ----- */
async function exportChat(k) {
  const gid = k.startsWith('g:') ? k.slice(2) : '', user = gid ? '' : k.slice(2), g = gid && S.groups[gid];
  const l = (gid ? S.gthreads[gid] : S.threads[user]) || [], title = g ? g.name : person(user).name || user;
  if (!l.length) return toast(t('xp.empty'));
  if (!await ask(t('xp.q'), t('xp.do'))) return;
  const who = m => m.me ? S.me.name : gid ? m.name : person(user).name || user;
  const body = m => m.del ? '(' + t('ms.deleted') + ')'
    : m.kind === 'file' ? '📎 ' + (m.fn || '')
    : m.kind === 'loc' ? '📍 ' + locTxt(m) + ' ' + locUrl(m)
    : m.kind === 'voice' ? '🎤 ' + t('vm.title') + (m.text ? ' : ' + m.text : '')
    : m.kind === 'poll' ? '📊 ' + m.text + ' — ' + (m.opts || []).join(' / ')
    : preview(m) || m.text || '';
  const when = ts => new Date(ts).toLocaleString(S.me.lang);
  const lines = l.map(m => GSYS.includes(m.kind) || m.kind === 'ttl' ? `[${when(m.ts)}] — ${GSYS.includes(m.kind) ? gSys(m) : preview(m)}` : `[${when(m.ts)}] ${who(m)}: ${(m.fw ? '↪ ' : '') + body(m)}`);
  const text = `Multichat — ${title}\n${t('xp.made', { d: when(Date.now()) })}\n\n${lines.join('\n')}\n`;
  const u = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/plain;charset=utf-8' })), a = document.createElement('a');
  a.href = u; a.download = (cleanFn('Multichat - ' + title) || 'Multichat') + '.txt';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60e3);
  toast(t('xp.done'));
}

/* ----- Verrou de l'appli (js/lock.js) : au lancement, et en revenant après un moment (réglable) ----- */
let LOCKED = false, HIDDEN_AT = 0;
function lockShow() {
  if (LOCKED || !S.lock?.hash || !S.me) return;
  LOCKED = true; closeSheet(); onceClose();
  app.inert = true; layer.inert = true; document.documentElement.classList.add('locked');
  const el = document.createElement('div');
  el.className = 'lockov'; el.id = 'lockov'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('lk.locked'));
  el.innerHTML = `<div class="lockc"><span class="lockic">${icon('lock')}</span><h2>${esc(t('lk.locked'))}</h2>
    <form class="lockf"><input class="field" name="p" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="${esc(t('lk.enter'))}" aria-label="${esc(t('lk.enter'))}"><button class="btn big">${esc(t('lk.open'))}</button></form>
    <p class="lockerr" aria-live="assertive"></p>
    ${S.lock.bio ? `<button type="button" class="btn soft" data-a="bio">${icon('finger')} ${esc(t('lk.bioUse'))}</button>` : ''}
    <details class="lockfg"><summary>${esc(t('lk.forgot'))}</summary><p>${esc(t('lk.forgotH'))}</p></details></div>`;
  document.body.append(el);
  const f = $('form', el), err = $('.lockerr', el);
  f.addEventListener('submit', async e => {
    e.preventDefault(); e.stopPropagation();
    const r = await pinTry(f.p.value); f.p.value = '';
    if (r === 'ok') return lockHide();
    err.textContent = r === 'wait' ? t('lk.wait', { n: Math.ceil((S.lock.until - Date.now()) / 1000) }) : t('lk.wrong');
    f.p.focus();
  });
  $('[data-a=bio]', el)?.addEventListener('click', async () => {
    const ok = await bioCheck(S.lock.bio).catch(() => null);
    if (ok && S.lock?.bio) { S.lock.bio.count = ok.count; S.lock.fails = 0; S.lock.until = 0; save(); return lockHide(); }
    err.textContent = t('lk.bioFail');
  });
  setTimeout(() => f.p.focus(), 50);
}
function lockHide() {
  $('#lockov')?.remove(); LOCKED = false;
  app.inert = false; layer.inert = false; document.documentElement.classList.remove('locked');
}
// un essai : 'ok', 'bad' ou 'wait' (trop d'essais faux : il faut attendre)
async function pinTry(v) {
  const L = S.lock; if (!L) return 'ok';
  if ((L.until || 0) > Date.now()) return 'wait';
  if (await pinCheck(L, v)) { L.fails = 0; L.until = 0; save(); return 'ok'; }
  L.fails = (L.fails || 0) + 1; const w = waitFor(L.fails); L.until = w ? Date.now() + w : 0; save();
  return w ? 'wait' : 'bad';
}
document.addEventListener('visibilitychange', () => {
  if (!S.lock?.hash) return;
  if (document.hidden) HIDDEN_AT = Date.now();
  else if (HIDDEN_AT && Date.now() - HIDDEN_AT >= (S.lock.after ?? 60) * 1000) lockShow();
});
async function lockSheet() {
  const L = S.lock, bio = await canBio();
  const pinIn = (n, ph) => `<input class="field" name="${n}" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="${esc(t(ph))}" aria-label="${esc(t(ph))}">`;
  if (!L?.hash) {
    const el = sheet(`<h3>${icon('lock')} ${esc(t('lk.title'))}</h3><p class="hint">${esc(t('lk.hint'))}</p>
      <form class="gform lkf">${pinIn('a', 'lk.new')}${pinIn('b', 'lk.again')}<button class="btn big">${esc(t('lk.set'))}</button></form>`);
    $('form', el).addEventListener('submit', async e => {
      e.preventDefault(); e.stopPropagation();
      const f = e.target, a = f.a.value, b = f.b.value;
      if (!PIN_OK.test(a)) return toast(t('lk.bad'));
      if (a !== b) return toast(t('lk.diff'));
      S.lock = { ...await pinRecord(a), after: 60 }; save();
      closeSheet(); toast(t('lk.on')); if (location.hash === '#settings') settings();
    });
    return;
  }
  const el = sheet(`<h3>${icon('lock')} ${esc(t('lk.title'))}</h3><p class="hint">${esc(t('lk.hint'))}</p>
    <h4 class="sec">${esc(t('lk.when'))}</h4><div class="lkafter" role="radiogroup" aria-label="${esc(t('lk.when'))}">${LOCK_AFTER.map(v => `<label><input type="radio" name="after" value="${v}" ${(L.after ?? 60) === v ? 'checked' : ''}><span>${esc(v ? t('lk.afterN', { n: v / 60 }) : t('lk.after0'))}</span></label>`).join('')}</div>
    ${bio || L.bio ? `<label class="tog"><span><b>${esc(t('lk.bio'))}</b><small>${esc(t('lk.bioH'))}</small></span><input type="checkbox" data-a="bio" ${L.bio ? 'checked' : ''}><i></i></label>` : ''}
    <button type="button" class="btn soft" data-a="now">${icon('lock')} ${esc(t('lk.now'))}</button>
    <form class="gform lkoff">${pinIn('p', 'lk.cur')}<button class="btn danger soft">${esc(t('lk.off'))}</button></form>`, { cls: 'tall' });
  el.addEventListener('change', async e => {
    e.stopPropagation();
    if (e.target.name === 'after') { L.after = +e.target.value; save(); return; }
    if (e.target.dataset.a !== 'bio') return;
    if (!e.target.checked) { delete L.bio; save(); return; }
    try { L.bio = await bioCreate(S.me.user, S.me.name); save(); toast(t('lk.bioOn')); }
    catch { e.target.checked = false; toast(t('lk.bioFail')); }
  });
  $('[data-a=now]', el).addEventListener('click', () => lockShow());
  $('form', el).addEventListener('submit', async e => {
    e.preventDefault(); e.stopPropagation();
    const r = await pinTry(e.target.p.value); e.target.p.value = '';
    if (r !== 'ok') return toast(r === 'wait' ? t('lk.wait', { n: Math.ceil((S.lock.until - Date.now()) / 1000) }) : t('lk.wrong'));
    delete S.lock; save(); closeSheet(); toast(t('lk.offD')); if (location.hash === '#settings') settings();
  });
}

/* ----- Photo à voir une fois : elle s'ouvre une seule fois, puis elle est effacée de l'appareil ----- */
// Chez moi, elle est effacée dès que le relais l'a (je ne peux plus la revoir). Chez l'autre, elle n'est pas
// montrée dans la conversation : un bouton l'ouvre en plein écran, et à l'ouverture elle quitte l'appareil.
// Rien n'empêche une capture d'écran ou une photo de l'écran : c'est écrit au moment de l'envoyer.
async function sendOnce(user, file) {
  if (!file || !user || !netTo(user)) return;
  if (!/^image\//.test(file.type)) return toast('✕');
  try { const r = await shrinkImage(file, 1440); pushDm(user, { kind: 'img', once: true, mid: await saveMedia(r.blob), w: r.w, h: r.h }); }
  catch { toast('✕'); }
}
// envoyée : ma copie s'en va
function onceSent(m) { if (m?.once && m.me && m.mid && !m.pend) { idb.delMedia(m.mid).catch(() => {}); delete m.mid; } }
function onceHTML(m, user, i) {
  const box = (ic, b, s, extra = '') => `<${extra ? 'button' : 'div'} class="oncec${m.net ? ' wait' : ''}"${extra}>${ic}<span><b>${esc(b)}</b><small>${esc(s)}</small></span></${extra ? 'button' : 'div'}>`;
  if (m.me) return box(icon('once'), t('vo.photo'), t(m.mid ? 'vo.sending' : 'vo.mine'));
  if (m.net) return box('<span class="spin"></span>', t('vo.photo'), t('vo.loading'));
  if (m.mid) return box(icon('once'), t('vo.photo'), t('vo.tap'), ` data-act="vopen" data-u="${esc(user)}" data-i="${i}"`);
  return box(icon('once'), t('vo.photo'), t('vo.opened'));
}
let ONCE = null;
async function onceOpen(user, i) {
  const m = S.threads[user]?.[i];
  if (!m || m.me || !m.once || !m.mid) return;
  const mid = m.mid, r = await idb.getMedia(mid).catch(() => null);
  // ouverte : elle n'est plus sur l'appareil (même si la page se ferme pendant qu'on la regarde)
  delete m.mid; m.op1 = true; save(); idb.delMedia(mid).catch(() => {});
  dRedraw(user);
  if (!r?.blob) return toast(t('af.gone'));
  onceClose();
  const url = URL.createObjectURL(r.blob), el = document.createElement('div');
  el.className = 'oncev'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('vo.photo'));
  el.innerHTML = `<img alt="${esc(t('vo.photo'))}" draggable="false"><p>${icon('once')} ${esc(t('vo.closeH'))}</p><button class="ib" data-a="x" aria-label="${esc(t('g.close'))}">${icon('close')}</button>`;
  $('img', el).src = url;
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('click', e => { if (e.target.closest('[data-a=x]') || e.target === el) onceClose(); });
  document.body.append(el);
  ONCE = { el, url };
  $('button', el).focus();
}
function onceClose() {
  if (!ONCE) return;
  const { el, url } = ONCE; ONCE = null;
  $('img', el).removeAttribute('src'); el.remove(); URL.revokeObjectURL(url);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) onceClose(); });
document.addEventListener('keydown', e => { if (ONCE && e.key === 'Escape') { e.preventDefault(); onceClose(); } }, true);

/* ----- Message programmé : il part à l'heure choisie… si Multichat est ouvert à ce moment-là ----- */
// Sans serveur, personne d'autre ne peut l'envoyer pour moi : s'il est fermé, le message part à la prochaine
// ouverture. La liste est rangée à part (pas dans S) et relue à chaque fois : deux onglets ouverts ne
// l'envoient pas deux fois (un seul onglet à la fois l'envoie, grâce à un verrou du navigateur).
const SCHED_MAX = 50, SCHED_FAR = 366 * 864e5;
const schedKey = () => 'un.sched.' + (S.me?.user || '');
function schedAll() { try { const l = JSON.parse(localStorage.getItem(schedKey()) || '[]'); return Array.isArray(l) ? l.filter(x => x && typeof x.text === 'string' && /^[dg]:/.test(x.k) && Number.isFinite(x.at)) : []; } catch { return []; } }
function schedPut(l) { try { localStorage.setItem(schedKey(), JSON.stringify(l)); return true; } catch { toast('⚠'); return false; } }
const schedOf = k => schedAll().filter(x => x.k === k).sort((a, b) => a.at - b.at);
const fmtWhen = ts => new Date(ts).toLocaleString(S.me?.lang || undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function schedBar(k) {
  const l = schedOf(k); if (!l.length) return '';
  return `<button type="button" class="schbar" data-act="schlist" data-k="${esc(k)}">${icon('timer')}<span>${esc(t('sq.n', { n: l.length }))} · <bdi>${esc(fmtWhen(l[0].at))}</bdi></span></button>`;
}
const localDT = ts => { const d = new Date(ts - new Date(ts).getTimezoneOffset() * 60e3); return d.toISOString().slice(0, 16); };
function schedSheet(to) {
  const k = to.gid ? 'g:' + to.gid : 'd:' + to.user;
  const typed = $('.dmf input[name=m]')?.value || '', at = Math.ceil((Date.now() + 3600e3) / 300e3) * 300e3;
  const el = sheet(`<h3>${icon('timer')} ${esc(t('sq.title'))}</h3>
    <form class="schf" data-k="${esc(k)}"><textarea class="field" name="t" rows="3" maxlength="1000" dir="auto" placeholder="${esc(t('ms.write'))}" aria-label="${esc(t('ms.write'))}" required>${esc(typed)}</textarea>
    <label class="schw"><span>${esc(t('sq.when'))}</span><input class="field" type="datetime-local" name="at" value="${localDT(at)}" min="${localDT(Date.now())}" required></label>
    <p class="hint">${esc(t('sq.note'))}</p>
    <button class="btn big">${icon("timer")} ${esc(t("sq.do"))}</button></form>`);
  el.addEventListener('click', e => { if (e.target.closest('[data-a=close]')) closeSheet(); });
  $('form', el).addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, text = f.t.value.trim(), when = new Date(f.at.value).getTime();
    if (!text) return f.t.focus();
    if (!Number.isFinite(when) || when < Date.now() + 30e3) { toast(t('sq.past')); return f.at.focus(); }
    if (when > Date.now() + SCHED_FAR) { toast(t('sq.far')); return f.at.focus(); }
    const l = schedAll(); if (l.length >= SCHED_MAX) return toast(t('sq.max', { n: SCHED_MAX }));
    l.push({ id: rid(), k, text: text.slice(0, 1000), at: when, ts: Date.now() });
    if (!schedPut(l)) return;
    // ce qui était écrit en bas part dans le message programmé
    const i = $('.dmf input[name=m]'); if (i && typed && i.value === typed) { i.value = ''; draftDrop(k); }
    closeSheet(); toast(t('sq.ok', { when: fmtWhen(when) }));
    schedRedraw(k);
  });
}
function schedList(k) {
  const l = schedOf(k); if (!l.length) return;
  const el = sheet(`<h3>${icon('timer')} ${esc(t('sq.list'))}</h3><div class="grp schl">${l.map(x => `<div class="gi"><span><b><bdi>${esc(fmtWhen(x.at))}</bdi></b><small dir="auto">${esc(x.text)}</small></span><button class="btn soft sm" data-a="now" data-id="${esc(x.id)}">${esc(t('sq.now'))}</button><button class="ib" data-a="del" data-id="${esc(x.id)}" aria-label="${esc(t('sq.del'))}" title="${esc(t('sq.del'))}">${icon('trash')}</button></div>`).join('')}</div>
    <p class="hint">${esc(t('sq.note'))}</p>`, { cls: 'tall' });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const id = b.dataset.id;
    if (b.dataset.a === 'del') { schedPut(schedAll().filter(x => x.id !== id)); closeSheet(); schedRedraw(k); if (schedOf(k).length) schedList(k); }
    if (b.dataset.a === 'now') { const all = schedAll(), x = all.find(y => y.id === id); if (!x) return; x.at = Date.now(); schedPut(all); closeSheet(); schedTick(); }
  });
}
function schedRedraw(k) {
  if (VR) return;
  if (k.startsWith('d:') && location.hash === '#chat/' + k.slice(2)) dRedraw(k.slice(2));
  if (k.startsWith('g:') && location.hash === '#grp/' + k.slice(2)) gRedraw(k.slice(2));
}
// un message programmé n'emporte pas la réponse en cours (celle qu'on prépare en bas)
function schedSend(x) {
  const keep = REPLY; REPLY = null;
  try {
    if (x.k.startsWith('d:')) { const u = x.k.slice(2); if (isBlocked(u) || (!PEOPLE[u] && !netTo(u))) return; pushDm(u, { text: x.text }); }
    else { const g = x.k.slice(2); if (!S.groups[g] || S.groups[g].out) return; gPush(g, { text: x.text }); }
  } finally { REPLY = keep; }
  schedRedraw(x.k);
}
let schedBusy = false;
function schedTick() {
  if (!S.me || schedBusy) return;
  const run = () => {
    const now = Date.now(), all = schedAll(), due = all.filter(x => x.at <= now);
    if (!due.length) return;
    if (!schedPut(all.filter(x => x.at > now))) return; // retiré d'abord : jamais envoyé deux fois
    for (const x of due.sort((a, b) => a.at - b.at)) { try { schedSend(x); } catch { /* le suivant part quand même */ } }
    if (due.some(x => x.k.startsWith('g:')) && onMsgs()) messages(true);
  };
  if (!navigator.locks) return run();
  schedBusy = true;
  navigator.locks.request('un.sched', { ifAvailable: true }, async l => { if (l) run(); }).catch(() => {}).finally(() => { schedBusy = false; });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) schedTick(); });
// un autre onglet a envoyé (ou changé) un message programmé : le bandeau de la conversation ouverte suit
addEventListener('storage', e => {
  if (!S.me || e.key !== schedKey()) return;
  const u = location.hash.match(/^#chat\/(.+)$/), g = location.hash.match(/^#grp\/(.+)$/);
  if (u) schedRedraw('d:' + decodeURIComponent(u[1])); else if (g) schedRedraw('g:' + decodeURIComponent(g[1]));
});

/* ----- Conversations épinglées : trois au plus, en haut de la liste (sur cet appareil) ----- */
const CPIN_MAX = 3;
const isCpin = k => !!S.cpin[arKey(k)];
function cpinToggle(k) {
  const a = arKey(k);
  if (S.cpin[a]) { delete S.cpin[a]; save(); toast(t('cp.undone')); return true; }
  if (Object.keys(S.cpin).length >= CPIN_MAX) { toast(t('cp.max', { n: CPIN_MAX })); return false; }
  S.cpin[a] = Date.now(); delete S.arch[a]; // épinglée : elle sort des archives
  save(); badgeUI(); toast(t('cp.done'));
  return true;
}

/* ----- Chercher dans toutes les conversations : les mots des messages (et les noms de fichiers) ----- */
const MHIT_MAX = 40;
function msgHits(q) {
  if (fold(q).trim().length < 2) return [];
  const out = [], see = (m, x) => {
    if (m.del || notMsg(m) || m.kind === 'poll') return;
    const txt = [m.text, m.fn].filter(Boolean).join(' · ');
    if (txt && matches(q, txt)) out.push({ ...x, m, txt });
  };
  for (const [u, l] of Object.entries(S.threads)) if (!isBlocked(u)) for (const m of l) see(m, { h: '#chat/' + u, u });
  for (const [gid, l] of Object.entries(S.gthreads)) if (S.groups[gid]) for (const m of l) see(m, { h: '#grp/' + gid, gid });
  return out.sort((a, b) => b.m.ts - a.m.ts).slice(0, MHIT_MAX);
}
// le morceau du message autour du premier mot trouvé, ce mot en évidence
function hitSnip(txt, q) {
  const w = fold(q).split(/\s+/).filter(Boolean)[0] || '', f = fold(txt);
  // fold garde la longueur pour la plupart des écritures ; sinon, on montre le début
  const i = f.length === txt.length ? f.indexOf(w) : -1;
  if (i < 0) return esc(txt.slice(0, 120));
  const a = Math.max(0, i - 30), pre = (a ? '…' : '') + txt.slice(a, i);
  return esc(pre) + '<mark>' + esc(txt.slice(i, i + w.length)) + '</mark>' + esc(txt.slice(i + w.length, i + w.length + 80));
}
function hitRow(x, q) {
  const who = x.m.me ? t('gr.you') : x.gid ? String(x.m.name || '').split(' ')[0] : person(x.u).name;
  const title = x.gid ? S.groups[x.gid].name : person(x.u).name;
  const av = x.gid ? groupAv(x.gid, 44) : avatar(person(x.u), 44);
  return `<a class="row mhit" href="${esc(x.h)}" data-id="${esc(x.m.id || '')}">${av}<span><span class="tn"><b dir="auto">${esc(title)}</b><time>${esc(agoShort(x.m.ts))}</time></span><small class="one" dir="auto">${x.gid ? esc(who) + ' : ' : x.m.me ? esc(who) + ' : ' : ''}${hitSnip(x.txt, q)}</small></span></a>`;
}
// ouvrir la conversation sur le message trouvé
let JUMP = null;
function jumpDo() {
  const j = JUMP; if (!j || location.hash !== j.h) return;
  JUMP = null; if (!j.id) return;
  const d = $(`#dms .dm[data-id="${CSS.escape(j.id)}"]`); if (d) flashMsg(d);
}

/* ----- Fond d'écran d'une conversation (sur cet appareil seulement) ----- */
const WALLS = {
  sun: 'linear-gradient(165deg,#ffe0b8,#ffb8b8)', sea: 'linear-gradient(165deg,#b8e4ff,#c9c2ff)', mint: 'linear-gradient(165deg,#d4f7dc,#b9e8e0)',
  sand: 'radial-gradient(circle at 1px 1px,rgba(120,90,40,.18) 1px,transparent 0) 0 0/18px 18px,#f4ead8', rose: 'linear-gradient(165deg,#ffd9e8,#e7d4ff)',
  dusk: 'linear-gradient(165deg,#3b2b63,#b0517a)', night: 'radial-gradient(circle at 1px 1px,rgba(255,255,255,.14) 1px,transparent 0) 0 0/22px 22px,#141b2d', forest: 'linear-gradient(165deg,#1f3d33,#3f6b4e)',
};
const WALL_DARK = new Set(['dusk', 'night', 'forest']);
const wallKey = k => k; // 'd:compte' ou 'g:groupe'
function wallApply(k) {
  const box = $('#dms'), w = S.wall[wallKey(k)]; if (!box) return;
  box.classList.remove('wall', 'wdark'); box.style.removeProperty('--wall');
  if (!w) return;
  if (w.p && WALLS[w.p]) { box.style.setProperty('--wall', WALLS[w.p]); box.classList.add('wall'); if (WALL_DARK.has(w.p)) box.classList.add('wdark'); return; }
  if (w.mid) mediaURL(w.mid).then(u => { if (!u || !box.isConnected) return; box.style.setProperty('--wall', `center/cover no-repeat url("${u}")`); box.classList.add('wall', 'wdark'); });
}
function wallDrop(k) { const w = S.wall[wallKey(k)]; if (w?.mid) idb.delMedia(w.mid).catch(() => {}); delete S.wall[wallKey(k)]; }
function wallSet(k, w) { wallDrop(k); if (w) S.wall[wallKey(k)] = w; save(); wallApply(k); }
function wallSheet(k) {
  const cur = S.wall[wallKey(k)] || {};
  const el = sheet(`<h3>${icon('image')} ${esc(t('wp.title'))}</h3><p class="hint">${esc(t('wp.hint'))}</p>
    <div class="wpg">${Object.entries(WALLS).map(([id, bg]) => `<button class="wps${cur.p === id ? ' on' : ''}" data-p="${id}" style="background:${bg}" aria-label="${esc(t('wp.pick'))} ${id}" aria-pressed="${cur.p === id}"></button>`).join('')}</div>
    <label class="btn soft">${icon('image')} ${esc(t('wp.photo'))}<input type="file" accept="image/*" data-pick="wall" data-k="${esc(k)}" hidden></label>
    ${cur.p || cur.mid ? `<button class="btn soft" data-a="none">${icon('close')} ${esc(t('wp.none'))}</button>` : ''}`);
  el.addEventListener('click', e => {
    const p = e.target.closest('[data-p]')?.dataset.p;
    if (p && WALLS[p]) { wallSet(k, { p }); closeSheet(); return; }
    if (e.target.closest('[data-a=none]')) { wallSet(k, null); closeSheet(); }
  });
}
async function wallPhoto(k, file) {
  if (!file || !/^image\//.test(file.type) || !/^[dg]:/.test(k)) return toast('✕');
  try { const r = await shrinkImage(file, 1440); wallSet(k, { mid: await saveMedia(r.blob) }); }
  catch { toast('✕'); }
}

/* ----- Citer un membre (@nom) en écrivant dans un groupe : les membres proposés sous le doigt ----- */
function mentionWire(gid) {
  const inp = $('form[data-form=gmsg] input[name=m]'), box = $('#mnt'), g = S.groups[gid]; if (!inp || !box || !g) return;
  const tok = () => { const v = inp.value.slice(0, inp.selectionStart ?? inp.value.length), m = v.match(/(^|\s)@([a-z0-9._]{0,23})$/i); return m ? { q: m[2].toLowerCase(), at: v.length - m[2].length - 1 } : null; };
  const draw = () => {
    const k = tok(), l = k ? g.members.filter(x => x.uid !== S.me.id && (x.by.startsWith(k.q) || fold(x.name).includes(fold(k.q)))).slice(0, 6) : [];
    box.hidden = !l.length;
    box.innerHTML = l.map(x => `<button type="button" class="row" data-by="${esc(x.by)}">${avatar(person(x.by), 28)}<span><b dir="auto">${esc(x.name)}</b><small>@${esc(x.by)}</small></span></button>`).join('');
  };
  inp.addEventListener('input', draw);
  box.addEventListener('pointerdown', e => e.preventDefault()); // le clavier reste ouvert
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-by]'), k = tok(); if (!b || !k) return;
    const end = inp.selectionStart ?? inp.value.length, ins = '@' + b.dataset.by + ' ';
    inp.value = inp.value.slice(0, k.at) + ins + inp.value.slice(end);
    const c = k.at + ins.length; inp.focus(); inp.setSelectionRange(c, c);
    inp.dispatchEvent(new Event('input'));
  });
}
// une notification du système (appli pas sous les yeux) : pour un message où l'on me cite
function noteShow(title, body, hash, tag) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || (!document.hidden && document.hasFocus())) return;
    const o = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png', data: { hash } };
    navigator.serviceWorker?.ready.then(reg => reg.showNotification(title, o)).catch(() => { try { new Notification(title, o); } catch { /* rien */ } });
  } catch { /* rien */ }
}

/* ----- Partager l'écran pendant un appel (ordinateur : les navigateurs des téléphones ne le permettent pas) ----- */
const canScreen = !!navigator.mediaDevices?.getDisplayMedia;
async function screenShare(c) {
  if (CALL !== c || c.demo) return;
  if (c.screen) return screenStop(c);
  let s; try { s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); } catch { return; }
  const tr = s.getVideoTracks()[0];
  if (CALL !== c || !tr) return stopStream(s);
  c.screen = tr; tr.onended = () => { if (c.screen === tr) screenStop(c); }; // « Arrêter le partage » du navigateur
  for (const mm of c.ms.values()) await mm.peer?.replace('video', tr);
  sendCallState(c); barUI(); toast(t('call.sharing'));
}
async function screenStop(c) {
  const tr = c.screen; if (!tr) return;
  c.screen = null; tr.onended = null; tr.stop();
  if (CALL !== c) return;
  for (const mm of c.ms.values()) await mm.peer?.replace('video', c.sendVideo || null);
  sendCallState(c); barUI();
}


/* ---------- Face à face : un seul téléphone posé entre deux personnes ---------- */
// La moitié du haut est tournée vers l'autre (à l'envers pour moi). Chacun touche son micro, parle sa langue ;
// sa phrase s'écrit traduite (en grand) du côté de l'autre, et se lit à voix haute.
const FF = { langs: null, side: -1, L: null, sound: true, said: ['', ''], out: ['', ''], part: ['', ''] };
function faceScreen() {
  FF.langs ||= [S.faceOther || (tlOf(S.me.lang) === 'en' ? 'es-ES' : 'en-US'), S.me.lang];
  const half = s => {
    const l = FF.langs[s];
    return `<section class="ffh ${s ? 'bot' : 'fftop'}" data-side="${s}" lang="${esc(l)}">
      <button class="chip ffl" data-act="fflang" data-side="${s}">${icon('globe')} ${esc(LANG[l]?.name || l)}</button>
      <div class="ffout" id="ffo${s}" dir="auto" aria-live="polite">${esc(FF.out[s] || '')}</div>
      <p class="ffsaid" id="ffs${s}" dir="auto">${esc(FF.part[s] || FF.said[s] || '')}</p>
      <div class="ffbar">
        <form class="fftype" data-form="fftype" data-side="${s}"><input class="field" name="t" maxlength="300" autocomplete="off" dir="auto" aria-label="${esc(t('ff.type'))}" placeholder="⌨"></form>
        <button class="ffmic${FF.side === s ? ' on' : ''}" data-act="ffmic" data-side="${s}" aria-label="${esc(t('ff.tap'))}">${icon('mic')}<span class="fftap" data-k="ff.tap" data-l="${esc(l)}">${esc(t('ff.tap'))}</span></button>
      </div></section>`;
  };
  shell({
    cls: 'facev', nav: false,
    body: `<div class="ff">${half(0)}<div class="ffmid"><button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('close')}</button><b>${esc(t('ff.title'))}</b>
      <button class="ib" data-act="ffswap" aria-label="${esc(t('ff.swap'))}" title="${esc(t('ff.swap'))}">${icon('shuffle')}</button>
      <button class="ib${FF.sound ? '' : ' off'}" data-act="ffsound" aria-label="${esc(t('ff.sound'))}" title="${esc(t('ff.sound'))}">${icon(FF.sound ? 'volume' : 'mute')}</button></div>${half(1)}</div>`,
  });
  // les mots de chaque côté, dans la langue de ce côté
  for (const el of $$('.fftap')) if (!sameLang(el.dataset.l, uiLang())) translate('Tap to speak', 'en-US', el.dataset.l).then(o => { if (el.isConnected) el.textContent = o; }, () => {});
  cleanup.push(() => ffStop());
}
function ffStop() { const L = FF.L; FF.L = null; FF.side = -1; FF.part = ['', '']; L?.stop(); for (const b of $$('.ffmic')) b.classList.remove('on'); }
function ffShow() {
  for (const s of [0, 1]) {
    const o = $('#ffo' + s), p = $('#ffs' + s);
    if (o) { o.textContent = FF.out[s] || ''; o.classList.toggle('live', !!FF.livePart?.[s]); }
    if (p) p.textContent = FF.part[s] || FF.said[s] || '';
  }
}
async function ffSaid(side, text) {
  text = polish(text, FF.langs[side]); if (!text) return;
  const other = 1 - side, from = FF.langs[side], to = FF.langs[other];
  FF.said[side] = text; FF.part[side] = ''; FF.livePart = null; ffShow();
  const out = sameLang(from, to) ? text : await translate(text, from, to).catch(() => '');
  FF.out[other] = out || text; ffShow();
  const o = $('#ffo' + other); o?.classList.remove('new'); void o?.offsetWidth; o?.classList.add('new');
  if (FF.sound && out && $('#ffo' + other)) speaker.say(out, to, null, { cloud: PHONE }).catch(() => {}); // plus à l'écran : on ne parle pas dans le vide
}
function ffMic(side) {
  if (FF.side === side) return ffStop();
  ffStop(); speaker.stop(); speaker.unlock();
  if (!canHear()) { toast(t('ff.noMic')); $(`.fftype[data-side="${side}"] input`)?.focus(); return; }
  FF.side = side;
  $(`.ffmic[data-side="${side}"]`)?.classList.add('on'); buzz(10);
  const other = 1 - side, key = 'ff:' + side;
  const L = FF.L = makeListener({
    lang: FF.langs[side], commitMs: 1300,
    onPartial: x => {
      if (FF.L !== L) return;
      FF.part[side] = x;
      const l = x ? liveTr(key, x, FF.langs[side], () => { if (FF.L === L) ffPart(); }, FF.langs[other]) : '';
      FF.livePart = { [other]: l }; if (l) FF.out[other] = l;
      ffShow();
    },
    onFinal: x => { if (FF.L !== L) return; ffStop(); LIVE.delete(key); ffSaid(side, x); },
    onError: () => { if (FF.L === L) { ffStop(); toast(t('ff.noMic')); } },
  });
  const ffPart = () => { const x = FF.part[side]; if (!x) return; const l = liveTr(key, x, FF.langs[side], () => {}, FF.langs[other]); if (l) { FF.out[other] = l; ffShow(); } };
  L.start();
}

/* ---------- Traduire une photo : le texte lu sur l'image (Tesseract, sur l'appareil), traduit, posé dessus ---------- */
const OCR = { eng: 'en-US', fra: 'fr-FR', spa: 'es-ES', deu: 'de-DE', ita: 'it-IT', por: 'pt-PT', nld: 'nl-NL', pol: 'pl-PL', tur: 'tr-TR', rus: 'ru-RU', ukr: 'uk-UA', ara: 'ar-SA', heb: 'he-IL', hin: 'hi-IN', tha: 'th-TH', vie: 'vi-VN', ind: 'id-ID', chi_sim: 'zh-CN', chi_tra: 'zh-TW', jpn: 'ja-JP', kor: 'ko-KR' };
const ocrLang = code => { for (const [k, v] of Object.entries(OCR)) if (sameLang(v, code)) return k; return 'eng'; };
function lensScreen() {
  const cur = S.lensLang || (tlOf(S.me.lang) === 'en' ? 'fra' : 'eng');
  shell({
    head: topBar(esc(t('ln.title')), { back: true }),
    body: `<section class="pad lens"><p class="hint">${esc(t('ln.hint', { lang: ll(S.me.lang, true) }))}</p>
      <label class="lsel"><span>${esc(t('ln.lang'))}</span><select class="field" id="lnlang">${Object.entries(OCR).filter(([, v]) => LANG[v] || validLang(v)).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(LANG[v]?.name || v)}</option>`).join('')}</select></label>
      <div class="lpick"><label class="btn">${icon('camera')} ${esc(t('ln.take'))}<input type="file" accept="image/*" capture="environment" data-pick="lens" hidden></label>
      <label class="btn soft">${icon('image')} ${esc(t('ln.pick'))}<input type="file" accept="image/*" data-pick="lens" hidden></label></div>
      <div id="lres"></div></section>`,
  });
  $('#lnlang')?.addEventListener('change', e => { S.lensLang = e.target.value; save(); if (LENS?.blob) lensRun(LENS.blob); });
  if (LENS?.blob) lensRun(LENS.blob);
}
async function lensRun(file) {
  const res = $('#lres'); if (!res) return;
  const run = LENS = { blob: file, n: (LENS?.n || 0) + 1 };
  const code = $('#lnlang')?.value || 'eng', from = OCR[code];
  let img;
  try { img = await shrinkImage(file, 1800); } catch { return void (res.innerHTML = `<p class="warn">${esc(t('ln.fail'))}</p>`); }
  const url = URL.createObjectURL(img.blob);
  res.innerHTML = `<div class="lstage"><img src="${url}" alt=""><div class="lscan"></div></div>
    <div class="svbar" role="progressbar" aria-label="${esc(t('ln.reading'))}" aria-valuemin="0" aria-valuemax="100"><i></i></div><p class="hint" id="lstate">${esc(t('ln.reading'))} ${esc(t('ln.first'))}</p>`;
  const bar = res.querySelector('.svbar');
  let lines;
  try {
    const { read } = await import('./ocr.js');
    lines = await read(img.blob, code, p => bar.style.setProperty('--p', p));
  } catch (e) { if (LENS === run) res.querySelector('#lstate').textContent = t('ln.fail'); return; }
  if (LENS !== run || !res.isConnected) return;
  lines = lines.filter(l => l.conf > 35 && /\p{L}/u.test(l.text));
  if (!lines.length) { res.innerHTML = `<div class="lstage"><img src="${url}" alt=""></div><p class="warn">${esc(t('ln.none'))}</p>`; return; }
  const outs = await Promise.all(lines.map(l => sameLang(from, S.me.lang) ? l.text : translate(l.text, from, S.me.lang).catch(() => l.text)));
  if (LENS !== run || !res.isConnected) return;
  // l'image avec la traduction posée sur chaque ligne
  const im = new Image(); im.src = url; await im.decode().catch(() => {});
  const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  lines.forEach((l, i) => {
    const { x0, y0, x1, y1 } = l.box, w = x1 - x0, h = y1 - y0; if (w < 4 || h < 4) return;
    const d = g.getImageData(Math.max(0, x0 - 2), Math.max(0, y0 - 2), Math.min(cv.width - x0, w + 4), 2).data;
    let r = 0, gg = 0, b = 0; for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; }
    const n = d.length / 4 || 1; r /= n; gg /= n; b /= n;
    g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`; g.fillRect(x0 - 3, y0 - 3, w + 6, h + 6);
    g.fillStyle = (r * .299 + gg * .587 + b * .114) > 140 ? '#111' : '#fff';
    let fs = Math.max(9, h * .82); g.textBaseline = 'middle';
    do { g.font = `600 ${fs}px system-ui, sans-serif`; } while (g.measureText(outs[i]).width > w * 1.05 && (fs -= 1) > 8);
    g.direction = isRtl(S.me.lang) ? 'rtl' : 'ltr'; g.textAlign = isRtl(S.me.lang) ? 'right' : 'left';
    g.fillText(outs[i], isRtl(S.me.lang) ? x1 : x0, y0 + h / 2, w * 1.15);
  });
  const done = cv.toDataURL('image/jpeg', .88);
  res.innerHTML = `<div class="lstage on"><img id="limg" src="${done}" alt="${esc(outs.join(' '))}"></div>
    <div class="lbtns"><button class="btn soft sm" data-act="lflip" data-o="${url}" data-t="${done}">${esc(t('ln.orig'))}</button><button class="btn soft sm" data-act="lcopy">${icon('link')} ${esc(t('ln.copy'))}</button><button class="btn soft sm" data-act="lsay">${icon('volume')} ${esc(t('wd.listen'))}</button></div>
    <div class="grp ltext">${lines.map((l, i) => `<div class="gi"><small dir="auto">${esc(l.text)}</small><b dir="auto">${esc(outs[i])}</b></div>`).join('')}</div>`;
  LENS.out = outs;
}

function fillDmTo(user) {
  const p = person(user), msgs = S.threads[user] || [];
  for (const el of $$('[data-dmto]')) {
    const m = msgs[+el.dataset.dmto]; if (!m || sameLang(m.lang || S.me.lang, p.lang)) continue;
    translate(m.text, m.lang || S.me.lang, p.lang).then(out => { el.innerHTML = `${icon('translate')} <span class="lc">${lc(p.lang)}</span> ${esc(out)}`; }, () => {});
  }
}
function pushDm(user, m) {
  const to = netTo(user);
  if (!PEOPLE[user] && !to) { toast(t('ms.notYet', { name: person(user).name })); return; }
  const e = { ...m, ...takeReply('d:' + user, m.kind || 'text'), me: true, lang: S.me.lang, ts: Date.now() };
  const tt = ttlOf('d:' + user); if (tt && ['text', 'voice', 'sticker', 'img', 'vid', 'file', 'loc'].includes(e.kind || 'text')) e.ttl = tt; // éphémère
  if (to) { e.id = 'x' + rid(); e.to = to; e.pend = true; S.contacts[user] = contactOf(user); addContact(user); }
  (S.threads[user] ||= []).push(e); save();
  if (location.hash === '#chat/' + user) chat(user);
  if (to) sendDm(user, e); else botReply(user, m.kind);
}
async function sendFile(user, file) {
  if (!file || !user) return;
  try {
    if (/^image\//.test(file.type)) {
      const r = await shrinkImage(file, 1440);
      pushDm(user, { kind: 'img', mid: await saveMedia(r.blob), w: r.w, h: r.h });
    } else if (/^video\//.test(file.type)) {
      if (netTo(user) && file.size > MAX_MEDIA) {
        if (!canShrink() || file.size > BIG_IN) return toast(t('dm.tooBig'));
        const r = await lighten(file); if (!r) return;
        file = r.blob;
      } else if (file.size > 80e6) return toast(t('dm.tooBig'));
      const v = await videoInfo(file);
      pushDm(user, { kind: 'vid', mid: await saveMedia(file), w: v.w, h: v.h, dur: v.ms });
    } else toast('✕');
  } catch { toast('✕'); }
}
let dmTimers = [];
// Les comptes de démo répondent : à une photo, à une vidéo, par un message vocal, par un sticker...
function botReply(user, kind) {
  const lines = SCRIPTS[user], re = REACT[user] || {}; if (!lines) return;
  let msg;
  if ((kind === 'img' || kind === 'vid') && re[kind]) msg = { text: re[kind] };
  else if (kind === 'voice' && re.voice) msg = { kind: 'voice', text: re.voice, dur: Math.max(1800, re.voice.length * 70) };
  else if (kind === 'sticker') msg = { kind: 'sticker', sticker: STICKERS[Math.floor(Math.random() * STICKERS.length)].id };
  else {
    const i = S.tidx[user] ?? 2;
    S.tidx[user] = i + 1 >= lines.length ? 2 : i + 1;
    msg = { text: lines[i] };
  }
  const show = () => { const el = $('#typing'); if (el) { el.hidden = false; $('#dms').scrollTop = 1e9; } };
  dmTimers.push(setTimeout(show, 900));
  dmTimers.push(setTimeout(() => {
    if (isBlocked(user)) return;
    S.threads[user].push({ me: false, ...msg, ts: Date.now() }); save();
    if (location.hash === '#chat/' + user && !VR) chat(user);
  }, 2600 + Math.random() * 1200));
}

/* ---------- Messages privés entre vrais comptes (js/board.js : chiffrés pour les deux seulement) ---------- */
let dmToastAt = 0;
// un groupe en sourdine ne compte pas (sauf si on m'y a cité·e)
const unreadN = () => Object.entries(S.unread).reduce((n, [u, k]) => n + (isBlocked(u) || S.arch[u] || (u.startsWith('g:') && S.groups[u.slice(2)]?.mute && !S.ment[u]) ? 0 : k), 0);
function badgeUI() {
  for (const [sel, n] of [['a[href="#msgs"]', unreadN()], ['a[href="#activity"]', actUnread()]]) for (const a of $$(sel)) {
    let b = $('.badge', a);
    if (!n) { b?.remove(); continue; }
    if (!b) { b = document.createElement('i'); b.className = 'badge'; a.append(b); }
    b.textContent = n > 9 ? '9+' : n;
  }
}

/* ---------- Activité : ce qui m'arrive (j'aime, commentaires, nouveaux abonnés, réactions à mes stories) ---------- */
// Rien de plus sur le réseau : les relais apportent déjà tout ça ; on le garde sur l'appareil, avec sa vraie date,
// 30 jours au plus. « Nouveau » = arrivé depuis la dernière visite de la page (at), pas d'après sa date.
const ACT_MAX = 150, ACT_DAYS = 30;
const myPost = id => MY.some(p => p.id === id) || (boardOn && board.posts.get(id)?.uid === S.me.id);
const myStory = id => (S.stories || []).some(s => s.id === id);
const actUnread = () => (S.act || []).filter(a => a.at > (S.actSeen || 0) && !isBlocked(a.by)).length;
let actT = 0;
function actAdd(e) {
  if (!S.me || !e.uid || e.uid === S.me.id || !e.by || isBlocked(e.by) || !e.ts || Date.now() - e.ts > ACT_DAYS * 864e5) return;
  const key = [e.k, e.ref || '', e.uid, e.cid || ''].join(':');
  S.act ||= [];
  if (S.act.some(a => a.key === key)) return;
  S.act.push({ ...e, key, at: Date.now() });
  S.act.sort((a, b) => b.ts - a.ts);
  if (S.act.length > ACT_MAX) S.act.length = ACT_MAX;
  clearTimeout(actT); actT = setTimeout(() => { save(); badgeUI(); if (location.hash === '#activity' && !curSheet) activityPage(true); }, 400);
}
// branché sur les événements de l'espace partagé (js/board.js)
function actHook(k, x, c, d) {
  if (!boardOn || !S.me) return;
  if (k === 'like' && c && d && myPost(x)) return actAdd({ k: 'like', ref: x, uid: c, by: board.likes.get(x)?.get(c) || '', ts: d });
  // cité (@moi) : dans une publication, ou dans un commentaire (sur ma publication, la ligne « a commenté » suffit)
  if (k === 'post' && x?.uid && x.id && mentionsOf(x.text).has(S.me.user)) return actAdd({ k: 'ment', ref: x.id, uid: x.uid, by: x.by, ts: x.ts, text: (x.text || '').slice(0, 140), lang: x.lang });
  if (k === 'comment' && c?.uid && !myPost(x) && mentionsOf(c.text).has(S.me.user)) return actAdd({ k: 'mentc', ref: x, uid: c.uid, by: c.by, ts: c.ts, cid: c.id, text: (c.text || '').slice(0, 140), lang: c.lang });
  if (k === 'comment' && c?.uid && myPost(x)) return actAdd({ k: 'com', ref: x, uid: c.uid, by: c.by, ts: c.ts, cid: c.id, text: (c.text || '').slice(0, 140), lang: c.lang });
  if (k === 'fan' && x === S.me.id && d === true) { const f = board.fansOf(x).get(c); if (f) actAdd({ k: 'fan', uid: c, by: f.by, ts: f.ts }); return; }
  if (k === 'slike' && c && myStory(x)) { const l = board.stLikes.get(x)?.get(c); if (l) actAdd({ k: 'slike', ref: x, uid: c, by: l.by, ts: l.ts }); return; }
  if (k === 'scomment' && c?.uid && myStory(x)) return actAdd({ k: 'scom', ref: x, uid: c.uid, by: c.by, ts: c.ts, cid: c.id, text: (c.text || '').slice(0, 140), lang: c.lang });
}
function activityPage(again = false) {
  const seen = again ? S.actPrev || 0 : S.actSeen || 0;
  if (!again) { S.actPrev = seen; S.actSeen = Date.now(); save(); }
  const list = (S.act || []).filter(a => !isBlocked(a.by));
  // les « j'aime » d'une même publication (ou story) : une seule ligne, « Dana et 3 autres »
  const rows = [], grp = new Map();
  for (const a of list) {
    if (a.k === 'like' || a.k === 'slike') {
      const g = grp.get(a.k + a.ref);
      if (g) { g.more.push(a); if (a.at > seen) g.fresh = true; continue; }
      const r = { ...a, more: [], fresh: a.at > seen }; grp.set(a.k + a.ref, r); rows.push(r);
    } else rows.push({ ...a, fresh: a.at > seen });
  }
  const nm = u => esc((person(u).name || u).split(' ')[0]);
  const row = r => {
    const who = `<b dir="auto">${nm(r.by)}</b>`, n = r.more?.length || 0;
    const many = k => tx(n > 1 ? k + '2' : n ? k + '1' : k, { name: who, n: fmtN(n) });
    const txt = r.k === 'like' ? many('act.like') : r.k === 'slike' ? many('act.slike')
      : r.k === 'com' ? tx('act.com', { name: who }) : r.k === 'ment' ? tx('act.ment', { name: who }) : r.k === 'mentc' ? tx('act.mentc', { name: who }) : r.k === 'scom' ? tx('act.scom', { name: who }) : tx('act.fan', { name: who });
    const quote = r.text ? `<span class="actq">${tr(r.text, r.lang).body}</span>` : '';
    const onPost = ['like', 'com', 'ment', 'mentc'].includes(r.k);
    const href = r.k === 'fan' ? '#u/' + r.by : onPost ? '#post/' + r.ref : '#u/' + S.me.user;
    const p = r.ref && onPost ? findPost(r.ref) : null, st = r.ref && !p ? (S.stories || []).find(s => s.id === r.ref) : null;
    const th = p ? `<a class="actth" href="${esc(href)}">${tileImg(p)}</a>` : st?.thumb ? `<a class="actth" href="${esc(href)}"><img src="${esc(st.thumb)}" alt=""></a>` : '';
    const back = r.k === 'fan' && !S.follows[r.by] && netTo(r.by) ? `<button class="btn small" data-act="follow" data-u="${esc(r.by)}">${esc(t('act.followBack'))}</button>` : '';
    return `<div class="actr${r.fresh ? ' new' : ''}"><a href="#u/${esc(r.by)}">${avatar(person(r.by), 44)}</a>
      <a class="actx" href="${esc(href)}"><span>${txt}</span>${quote}<small>${esc(agoShort(r.ts))}</small></a>${back || th}</div>`;
  };
  const fresh = rows.filter(r => r.fresh), old = rows.filter(r => !r.fresh);
  shell({
    head: topBar(esc(t('act.title')), { right: meBtn() }),
    body: rows.length
      ? (fresh.length ? `<h4 class="sec pad">${esc(t('act.new'))}</h4>${fresh.map(row).join('')}` : '') + (old.length ? `<h4 class="sec pad">${esc(t('act.older'))}</h4>${old.map(row).join('')}` : '')
      : `<p class="empty">${icon('heart')}<br>${esc(t('act.empty'))}</p>`,
    cls: 'actv',
  });
}
// un texte traduit où {name} est déjà du HTML sûr (le nom, échappé) : le reste du texte est échappé
const tx = (key, v) => { const mark = '\u0001N\u0001', s = esc(t(key, { ...v, name: mark })); return s.split(mark).join(v.name); };
function dmIn(m) {
  if (isBlocked(m.by) || PEOPLE[m.by] || m.by === S.me.user) return;
  if (m.kind === 'callno') return callNo(m.by, m.code);
  if (m.kind === 'edit' || m.kind === 'del') return dmOp(m.by, m);
  if (m.kind === 'react') { if (rxSet(S.dreacts[m.by] ||= {}, m.ref, 'them', m.emoji || '', m.ts)) { save(); if (location.hash === '#chat/' + m.by && !VR) dRedraw(m.by); } return; }
  if (m.kind === 'grp') return groupInvite(m);
  if (m.kind === 'gjoin') return gjoinIn(m);
  if (m.kind === 'timer') return ttlIn(m);
  if (m.kind === 'pin') { if (setPin('d:' + m.by, m.ref, Math.min(m.ts, Date.now()))) { save(); if (location.hash === '#chat/' + m.by && !VR) dRedraw(m.by); } return; }
  if (m.kind === 'room') return roomGrant(m);
  if (m.kind === 'report') return reportIn(m);
  const l = S.threads[m.by] ||= [];
  if (l.some(x => x.id === m.id)) return;
  const e = { id: m.id, me: false, from: m.from, lang: m.lang, ts: Math.min(m.ts, Date.now()) };
  if (e.ts !== m.ts) e.sts = m.ts; // son heure à lui (pour lui dire jusqu'où j'ai lu)
  if (m.kind !== 'text') e.kind = m.kind;
  for (const f of DM_FIELDS) if (m[f] !== undefined && !['ref', 'gid', 'key', 'gname', 'members', 'admins', 'gav'].includes(f)) e[f] = m[f];
  if (e.ttl && e.ts + e.ttl * 1000 <= Date.now()) return; // éphémère, et son temps est déjà passé
  const op = takeOp(S.dmOps, m); if (op) applyOp(e, op.k, op.text);
  if (m.kind === 'call' && Date.now() - m.ts < 45e3 && !CALL) ringShow(m.by, m.code, m.video);
  if (m.n) e.net = { n: m.n, size: m.size, mt: m.mt };
  if (m.kind === 'file') e.sz = m.size;
  l.push(e); l.sort((a, b) => a.ts - b.ts);
  if (e.text) pretr(e.text, e.lang || person(m.by).lang);
  addContact(m.by);
  const here = location.hash === '#chat/' + m.by;
  clearTimeout(TYP.get(m.by)); TYP.delete(m.by); // son message est arrivé : il n'écrit plus
  if (!here) S.unread[m.by] = (S.unread[m.by] || 0) + 1;
  save();
  if (e.net) dmMedia(m.by, e);
  if (here) { if (!VR) chat(m.by); return; }
  badgeUI();
  if (onMsgs()) messages(true);
  // une seule notification à la fois (au lancement, plusieurs messages peuvent arriver d'un coup)
  if (Date.now() - m.ts < 5 * 60e3 && Date.now() - dmToastAt > 3000) { dmToastAt = Date.now(); toast(t('ms.newFrom', { name: m.name || m.by })); }
}
const dmLoading = new Set();
async function dmMedia(user, e) {
  if (!e.net || dmLoading.has(e.id)) return;
  dmLoading.add(e.id);
  await openBoard();
  const blob = await board.dmFile({ id: e.id, from: e.from, ...e.net }).catch(() => null);
  dmLoading.delete(e.id);
  if (!blob || !e.net) return;
  e.mid = await saveMedia(blob); delete e.net; save();
  if (location.hash === '#chat/' + user && !VR) chat(user);
}
// messages privés : envoyer (le message est gardé tout de suite ; il part dès que le réseau est là)
async function sendDm(user, e) {
  let blob = null;
  if (e.mid) {
    blob = (await idb.getMedia(e.mid).catch(() => null))?.blob || null;
    if (!blob) return;
    if (blob.size > MAX_MEDIA) { toast(t('dm.tooBig')); return; }
    e.n = chunksOf(blob.size);
  }
  await openBoard();
  const ok = await board.dm(e.to, { ...e, blob }).catch(() => false);
  if (ok) delete e.pend; else e.pend = true;
  onceSent(e);
  save();
  if (location.hash === '#chat/' + user && !VR) chat(user);
}

// Le relais a mon message (parti tout de suite, ou renvoyé plus tard par la réparation après une reconnexion) :
// il n'est plus « en attente du réseau » (sans cela le mot restait, et « Envoyé / Vu » ne s'affichait jamais).
function dmSent(id) {
  for (const [user, l] of Object.entries(S.threads)) {
    const m = l.find(y => y.id === id && y.me && y.pend);
    if (!m) continue;
    delete m.pend; onceSent(m); save();
    if (location.hash === '#chat/' + user && !VR) chat(user);
    return;
  }
}

/* ---------- Messages vocaux (enregistrés, transcrits, traduits) ---------- */
let VR = null;
async function startVoice(user, gid = '') {
  if (VR) return;
  if (!canRecord || !navigator.mediaDevices?.getUserMedia) return toast(t('vm.noRec'));
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { if (!micBlocked(e)) return toast(t('rm.micErr')); return micHelp(() => startVoice(user, gid)); }
  stopPlay(); speaker.stop();
  const v = VR = { user, gid, stream, text: '', part: '' };
  if (!IOS) v.vx = voiceMeter(stream, { gate: () => !speaker.pending });
  v.rec = recorder(stream, 'audio', { maxMs: 120000, onTick: ms => { const el = $('#vrt'); if (el) el.textContent = fmtDur(ms); }, onAuto: () => stopVoice(false) });
  // en même temps, la reconnaissance vocale écrit ce qui est dit (pour le traduire)
  if (canListen) {
    v.listener = new Listener({
      lang: S.me.lang, commitMs: 1100,
      onPartial: x => { v.part = x; vrUI(v); },
      onFinal: x => { v.text = (v.text + ' ' + x).trim(); v.part = ''; vrUI(v); },
    });
    v.listener.start();
  }
  const f = $(gid ? 'form[data-form=gmsg]' : 'form[data-form=dm]');
  f?.classList.add('rec');
  f?.insertAdjacentHTML('beforeend', `<div class="vrbar" id="vrbar"><button type="button" class="ib" data-act="vcancel" aria-label="${esc(t('vm.cancel'))}">${icon('trash')}</button><span class="vrdot"></span><b id="vrt">0:00</b><span class="vrtx" id="vrtx" dir="auto">${esc(t(canListen ? 'rm.listening' : 'vm.recording'))}</span><button type="button" class="ib accent" data-act="vsend" aria-label="${esc(t('g.send'))}">${icon('send', 'flip')}</button></div>`);
}
function vrUI(v) { const el = $('#vrtx'); if (el && VR === v) el.textContent = (v.text + ' ' + v.part).trim() || t('rm.listening'); }
async function stopVoice(cancel) {
  const v = VR; if (!v) return;
  VR = null;
  const done = v.rec.stop();
  v.listener?.stop();
  const vr = v.vx?.stop();
  if (cancel) { await done; stopStream(v.stream); return; }
  if (vr && vr.sec >= 3) setMyVf(vr, { merge: true });
  // on laisse un instant à la reconnaissance vocale pour rendre la fin de la phrase
  const [{ blob, ms }] = await Promise.all([done, sleep(700)]);
  stopStream(v.stream);
  if (ms < 700 || !blob.size) { toast(t('vm.short')); if (v.gid) { if (location.hash === '#grp/' + v.gid) groupChat(v.gid); } else if (location.hash === '#chat/' + v.user) chat(v.user); return; }
  const raw = (v.text + ' ' + v.part).trim(), text = raw ? polish(raw, S.me.lang) : '';
  // Android : pendant que la reconnaissance vocale écoute, l'enregistrement reste muet. Le message part alors
  // sans son, et il est lu avec la voix qui me ressemble.
  const out = ANDROID && v.vx?.live && v.vx.frames > 20 && v.vx.peak < 0.004 && text ? { kind: 'voice', dur: ms, text } : { kind: 'voice', mid: await saveMedia(blob), dur: ms, text };
  if (!v.gid) return pushDm(v.user, out);
  if (!S.groups[v.gid]) return;
  gPush(v.gid, out);
  if (location.hash === '#grp/' + v.gid) groupChat(v.gid);
}
let VP = null;
function vplay(btn) {
  const g = btn.dataset.g, user = btn.dataset.u, m = (g ? S.gthreads[g] : S.threads[user])?.[+btn.dataset.i]; if (!m) return;
  const key = (g ? 'g:' + g : user) + ':' + btn.dataset.i, sel = g ? `[data-g="${CSS.escape(g)}"]` : `[data-u="${CSS.escape(user)}"]`;
  if (VP?.key === key) return stopPlay();
  if (!m.mid && m.net) { if (g) gMedia(g, m); return toast(t('vm.wait')); } // le son n'est pas encore arrivé
  stopPlay(); speaker.unlock();
  const setIcon = on => { const b = $(`[data-act=vplay]${sel}[data-i="${btn.dataset.i}"]`); if (b) { b.innerHTML = icon(on ? 'pause' : 'play'); b.closest('.vm')?.classList.toggle('on', on); } };
  const vp = VP = { key, setIcon };
  setIcon(true);
  if (m.mid) {
    vp.a = new Audio(); vp.a.onended = () => { if (VP === vp) stopPlay(); };
    mediaURL(m.mid).then(u => { if (VP !== vp || !u) return; vp.a.src = u; vp.a.play().catch(() => stopPlay()); });
  } else { // message vocal d'un compte de démo : sa voix (synthèse) dans sa langue
    vp.tts = true; speaker.stop();
    speaker.say(m.text, m.lang || (m.me ? S.me.lang : person(user).lang), m.me ? S.me.user : g ? m.by : user, { cloud: PHONE }).then(() => { if (VP === vp) stopPlay(); });
  }
}
function stopPlay() { const v = VP; VP = null; if (!v) return; try { v.a?.pause(); } catch { /* rien */ } if (v.tts) speaker.stop(); v.setIcon(false); }
function viewImage(mid) {
  const el = document.createElement('div');
  el.className = 'viewer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<img alt=""><button class="ib" aria-label="${esc(t('g.close'))}">${icon('close')}</button>`;
  layer.append(el);
  mediaURL(mid).then(u => { $('img', el).src = u; });
  el.addEventListener('click', () => el.remove());
}

/* ---------- Caméra à effets (photo, vidéo) ---------- */
let CAM = null;
const fxColors = sel => FXC.map(c => `<button class="fxc ${c.id === sel ? 'on' : ''}" role="radio" aria-checked="${c.id === sel}" data-act="fxcolor" data-c="${c.id}"><i class="sw sw-${c.id || 'none'}" aria-hidden="true"></i>${esc(t('cam.c_' + (c.id || 'none')))}</button>`).join('');
const fxFaces = (sel, mid = '') => FACES.map((f, i) => `${i === Math.ceil(FACES.length / 2) ? mid : ''}<button class="fxf ${f.id === sel ? 'on' : ''}" data-act="fxface" data-f="${f.id}" aria-label="${esc(t('cam.f_' + (f.id || 'none')))}" title="${esc(t('cam.f_' + (f.id || 'none')))}">${f.e}</button>`).join('');
function camScreen(user) {
  stopCam();
  const toStory = user === 'story';
  if (toStory) user = '';
  CAM = { user, story: toStory, facing: 'user', shot: null };
  shell({
    cls: 'camv', nav: false,
    body: `<section class="cam" id="cam">
      <div class="camstage" id="camstage"><p class="camwait">${icon('camera')}<span>${esc(t('cam.starting'))}</span></p></div>
      <header class="camtop"><button class="ib" data-act="back" aria-label="${esc(t('g.close'))}">${icon('close')}</button>
        ${user ? `<span class="camto">${avatar(person(user), 26)} ${esc(person(user).name.split(' ')[0])}</span>` : toStory ? `<span class="camto">${avatar(meP(), 26)} ${esc(t('feed.yourStory'))}</span>` : ''}<span class="sp"></span>
        <button class="ib" data-act="camsticker" aria-label="${esc(t('cam.stickers'))}" title="${esc(t('cam.stickers'))}">${icon('smile')}</button>
        <button class="ib" data-act="camflip" aria-label="${esc(t('cam.flip'))}" title="${esc(t('cam.flip'))}">${icon('flip')}</button></header>
      <p class="camstate" id="camstate" hidden></p>
      <div class="emotray" id="emotray" hidden>${EMOJIS.map(e => `<button data-act="camemoji" data-e="${e}" aria-label="${e}">${e}</button>`).join('')}<small>${esc(t('cam.stickHint'))}</small></div>
      <div class="cambottom">
        <div class="fxcolors" role="radiogroup" aria-label="${esc(t('cam.colors'))}">${fxColors('')}</div>
        <div class="fxfaces" id="fxfaces">${fxFaces('', `<button class="shutter" id="shutter" aria-label="${esc(t('cam.shoot'))}"><i></i></button>`)}</div>
        <p class="camhint">${esc(t('cam.howto'))} · ${esc(t('cam.swipe'))}</p>
      </div>
    </section>`,
  });
  startCam();
  cleanup.push(() => stopCam());
}
async function startCam() {
  const c = CAM; if (!c) return;
  let stream;
  try { stream = await openCam({ facing: c.facing, audio: true }); }
  catch { try { stream = await openCam({ facing: c.facing, audio: false }); } catch { stream = null; } }
  if (CAM !== c) return stopStream(stream);
  if (!stream) {
    $('#camstage').innerHTML = `<div class="camerr">${icon('camoff')}<p>${esc(t('cam.denied'))}</p><label class="btn">${icon('image')} ${esc(t('cr.pick'))}<input type="file" accept="image/*,video/*" data-pick="${c.story ? 'story' : c.user ? 'dm' : 'post'}" data-u="${esc(c.user)}" hidden></label></div>`;
    return;
  }
  c.stream = stream;
  if (c.fx) c.fx.setStream(stream, c.facing === 'user');
  else {
    c.fx = new FxCam(stream, { mirror: c.facing === 'user', onFaceState: st => camState(st) });
    const stage = $('#camstage'); stage.innerHTML = ''; stage.append(c.fx.canvas);
    bindStickers(c.fx.canvas, c.fx);
    bindSwipe(c.fx.canvas, c.fx);
    bindShutter();
  }
}
function camState(st) {
  const el = $('#camstate'); if (!el) return;
  el.hidden = st === 'ready';
  el.dataset.st = st;
  el.textContent = st === 'loading' ? t('cam.loadingFx') : st === 'failed' ? t('cam.fxFail') : '';
  if (st === 'failed') setTimeout(() => { if (el.textContent === t('cam.fxFail')) el.hidden = true; }, 4000);
}
// Le nom du rendu ou de l'effet choisi, en grand au milieu de l'image, un instant (comme sur Snapchat)
function fxName(text) {
  const st = $('#camstage'); if (!st || !text) return;
  let el = $('.fxname', st);
  if (!el) { el = document.createElement('p'); el.className = 'fxname'; el.setAttribute('aria-live', 'polite'); st.append(el); }
  el.textContent = text; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
// Glisser le doigt sur l'image vers la gauche ou la droite : rendu suivant ou précédent
function bindSwipe(canvas, fx) {
  let s = null;
  canvas.addEventListener('pointerdown', e => { if (e.isPrimary && !fx.stickerAt(...Object.values(fx.toImage(e.clientX, e.clientY)))) s = { x: e.clientX, y: e.clientY, at: Date.now() }; });
  canvas.addEventListener('pointerup', e => {
    if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y, quick = Date.now() - s.at < 700; s = null;
    if (!quick || Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const ids = FXC.map(c => c.id), i = ids.indexOf(fx.color), n = (i + (dx < 0 ? 1 : -1) + ids.length) % ids.length;
    pickColor(fx, ids[n]);
  });
  canvas.addEventListener('pointercancel', () => { s = null; });
}
function pickColor(fx, id) {
  fx.setColor(id);
  $$('.fxc').forEach(b => { const on = b.dataset.c === id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: CALM ? 'auto' : 'smooth' }); });
  fxName(t('cam.c_' + (id || 'none')));
}
// glisser un sticker pour le déplacer, double-clic pour l'enlever
function bindStickers(canvas, fx) {
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    const p = fx.toImage(e.clientX, e.clientY), s = fx.stickerAt(p.x, p.y);
    if (!s) return;
    drag = { s, dx: s.x - p.x, dy: s.y - p.y }; canvas.setPointerCapture(e.pointerId); e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => { if (!drag) return; const p = fx.toImage(e.clientX, e.clientY); drag.s.x = Math.min(1, Math.max(0, p.x + drag.dx)); drag.s.y = Math.min(1, Math.max(0, p.y + drag.dy)); });
  const up = () => { drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('dblclick', e => { const p = fx.toImage(e.clientX, e.clientY), s = fx.stickerAt(p.x, p.y); if (s) fx.stickers.splice(fx.stickers.indexOf(s), 1); });
  canvas.addEventListener('wheel', e => { const p = fx.toImage(e.clientX, e.clientY), s = fx.stickerAt(p.x, p.y); if (!s) return; e.preventDefault(); s.s = Math.min(0.5, Math.max(0.06, s.s * (e.deltaY < 0 ? 1.1 : 0.9))); }, { passive: false });
}
// appuyer = photo ; maintenir = vidéo (30 s au plus)
function bindShutter() {
  const b = $('#shutter'); if (!b) return;
  let hold = null, rec = null, said = null;
  b.addEventListener('pointerdown', e => {
    if (!CAM?.fx || CAM.shot) return;
    e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* rien */ }
    hold = setTimeout(() => {
      hold = null;
      if (!canRecord) return;
      const c = CAM, tracks = [...c.fx.captureStream(30).getVideoTracks(), ...(c.stream?.getAudioTracks() || [])];
      b.classList.add('rec'); b.style.setProperty('--p', 0);
      rec = recorder(new MediaStream(tracks), 'video', { maxMs: 30000, onTick: ms => b.style.setProperty('--p', Math.min(1, ms / 30000)), onAuto: () => finish() });
      said = startSaid();
    }, 320);
  });
  const finish = async () => {
    if (hold) { clearTimeout(hold); hold = null; const blob = await CAM?.fx?.photo(); if (blob) camPreview({ blob, kind: 'img' }); return; }
    if (!rec) return;
    const r = rec; rec = null; b.classList.remove('rec');
    const { blob, ms } = await r.stop();
    const words = await said?.stop(); said = null;
    if (ms < 500 || !blob.size) return;
    camPreview({ blob, kind: 'vid', ms, said: words?.length ? words : undefined });
  };
  b.addEventListener('pointerup', finish); b.addEventListener('pointercancel', finish);
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); CAM?.fx?.photo().then(blob => blob && camPreview({ blob, kind: 'img' })); } });
}
// Pendant qu'on filme, ce qu'on dit est écrit, avec le moment : les autres pourront écouter la vidéo dans leur
// langue. Pas sur téléphone : la reconnaissance vocale y prend le micro, et la vidéo serait muette (Android)
// ou coupée (iPhone). Là, on le redit ou on l'écrit après avoir filmé (« Ce que tu dis dans la vidéo »).
function startSaid() {
  if (!canListen || IOS || ANDROID) return null;
  const t0 = Date.now(), out = []; let at = 0;
  const L = new Listener({
    lang: S.me.lang, commitMs: 800,
    onPartial: txt => { if (txt && !at) at = Date.now(); },
    onFinal: txt => { const x = polish(txt, S.me.lang); if (x) out.push([Math.max(0, Math.round(((at || Date.now() - 1200) - t0) / 100) / 10), x]); at = 0; },
    onError: () => {},
  });
  L.start();
  return { stop: async () => { L.flush(); L.stop(); await sleep(700); return out.slice(0, 40); } };
}
async function camPreview(shot) {
  const c = CAM; if (!c) return;
  c.shot = shot; shot.url = URL.createObjectURL(shot.blob);
  const W = c.fx.canvas.width, H = c.fx.canvas.height;
  shot.w = W; shot.h = H;
  const to = c.user ? person(c.user) : null;
  const el = document.createElement('div');
  el.className = 'camprev'; el.id = 'camprev';
  el.innerHTML = `${shot.kind === 'vid' ? `<video src="${shot.url}" autoplay loop playsinline></video>` : `<img src="${shot.url}" alt="">`}
    <div class="camacts"><button class="btn soft" data-act="camretake">${icon('back', 'flip')} ${esc(t('cam.retake'))}</button>
      <button class="ib round" data-act="camsave" aria-label="${esc(t('cam.save'))}" title="${esc(t('cam.save'))}">${icon('download')}</button>
      <button class="btn" data-act="camuse">${to ? `${esc(t('cam.sendTo', { name: to.name.split(' ')[0] }))}` : c.story ? esc(t('feed.yourStory')) : esc(t('cam.next'))} ${icon('send', 'flip')}</button></div>`;
  $('#cam')?.append(el);
}
async function camUse() {
  const c = CAM, s = c?.shot; if (!s) return;
  if (c.story) { // une story : on ajoute un texte, puis elle part
    const v = s.kind === 'vid' ? await videoInfo(s.blob) : null;
    const m = { blob: s.blob, kind: s.kind, w: v?.w || s.w, h: v?.h || s.h, ms: s.ms || v?.ms, poster: v?.poster };
    stopCam(); location.hash = '#home';
    await sleep(120);
    return storyCompose(m);
  }
  if (c.user) {
    const user = c.user;
    const mid = await saveMedia(s.blob);
    const m = s.kind === 'vid' ? { kind: 'vid', mid, w: s.w, h: s.h, dur: s.ms } : { kind: 'img', mid, w: s.w, h: s.h };
    stopCam(); location.hash = '#chat/' + user;
    setTimeout(() => pushDm(user, m), 50);
    return;
  }
  // pour une publication : on passe à la légende
  if (s.kind === 'vid') {
    const v = await videoInfo(s.blob);
    CR = { ...(CR || {}), img: v.poster || 'icon.svg', video: s.blob, vurl: '', w: v.w || s.w, h: v.h || s.h, ms: s.ms || v.ms, filter: '', said: s.said, redub: null, auto: null };
  } else {
    const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(s.blob); });
    CR = { ...(CR || {}), img: data, video: null, vurl: '', w: s.w, h: s.h, filter: '' };
  }
  location.hash = '#create';
}
async function camFlip() {
  const c = CAM; if (!c?.fx) return;
  const facing = c.facing === 'user' ? 'environment' : 'user';
  let s;
  try { s = await openCam({ facing, audio: true }); } catch { try { s = await openCam({ facing, audio: false }); } catch { return toast(t('cam.noFlip')); } }
  if (CAM !== c) return stopStream(s);
  stopStream(c.stream); c.stream = s; c.facing = facing;
  c.fx.setStream(s, facing === 'user');
}
function stopCam() {
  const c = CAM; if (!c) return;
  CAM = null;
  c.fx?.stop(); stopStream(c.stream);
}

/* ---------- Direct : accueil ---------- */
const demoBuddy = () => S.me.lang.startsWith('en') ? 'camille.lyon' : 'jake.nyc';
function liveHub() {
  bus.start();
  const buddy = person(demoBuddy());
  const fmt = fmtCode;
  shell({
    cls: 'livev',
    head: `<header class="top night"><h1 class="tt">${esc(t('lv.title'))}</h1><span class="sp"></span><span class="net" id="net"></span>${meBtn()}</header>`,
    body: `<section class="hero night">
        <h2>${esc(t('lv.hero'))}</h2><p>${esc(t('lv.heroSub'))}</p>
        <ol class="how"><li>${icon('mic')}<span>${esc(t('lv.how1'))}</span></li><li>${icon('translate')}<span>${esc(t('lv.how2'))}</span></li><li>${icon('volume')}<span>${esc(t('lv.how3'))}</span></li></ol>
        <div class="heroBtns"><button class="btn big" data-act="newroom">${icon('waves')} ${esc(t('lv.create'))}</button>
        <button class="btn big soft" data-act="newvc">${icon('video')} ${esc(t('lv.createVideo'))}</button>
        <form class="codef" data-form="code"><input class="field" name="code" placeholder="${esc(t('lv.code'))}" aria-label="${esc(t('lv.join'))}" autocapitalize="none" autocomplete="off" maxlength="20"><button class="btn soft">${esc(t('lv.go'))}</button></form></div>
        ${canHear() ? '' : `<p class="warn">${esc(t('lv.noSR'))}</p>`}
      </section>
      ${S.me.vf ? '' : `<button class="vxcard card" data-act="myvoice"><span class="mic2">${icon('mic')}</span><span><b>${esc(t('vx.cardT'))}</b><small>${esc(t('vx.cardX'))}</small></span>${icon('back', 'rot')}</button>`}
      <a class="toolc card" href="#face"><span class="mic2">${icon('users')}</span><span><b>${esc(t('ff.title'))}</b><small>${esc(t('ff.cardX'))}</small></span>${icon('back', 'rot')}</a>
      <a class="toolc card" href="#lens"><span class="mic2">${icon('camera')}</span><span><b>${esc(t('ln.title'))}</b><small>${esc(t('ln.cardX'))}</small></span>${icon('back', 'rot')}</a>
      <a class="toolc card" href="#phrases"><span class="mic2">${icon('chat')}</span><span><b>${esc(t('ph.title'))}</b><small>${esc(t('ph.cardX'))}</small></span>${icon('back', 'rot')}</a>
      ${MEET_ON ? `<a class="meetcard card" href="#meet"><span class="mic2">${icon('shuffle')}</span><span><b>${esc(t('mt.title'))}</b><small>${esc(t('mt.cardSub'))}</small></span>${icon('back', 'rot')}</a>` : ''}
      ${DEMO ? `<a class="demo card" href="#demo/${esc(demoBuddy())}">${avatar(buddy, 52, 'ring live')}<span><b>${esc(t('lv.demo', { name: buddy.name.split(' ')[0] }))}</b><small>${esc(t('lv.demoSub', { name: buddy.name.split(' ')[0], lang: ll(buddy.lang, true) }))}</small></span>${icon('back', 'rot')}</a>` : ''}
      ${S.recent.length ? `<h4 class="sec pad">${esc(t('lv.recent'))}</h4>` + S.recent.map(r => `<a class="row" href="#room/${esc(r.code)}"><span class="rdot" style="--c:#2B3DF5">${icon('users')}</span><span><b>${esc(fmt(r.code))}</b><small>${esc((r.names || []).join(', ') || t('rm.private'))} · ${esc(ago(r.ts))}</small></span></a>`).join('') : ''}
      <h4 class="sec pad">${esc(t('lv.public'))}</h4>
      <div class="rooms">${PUBLIC_ROOMS.map(r => `<a class="room" href="#room/${r.id}" style="--c:${r.hue}"><span class="rdot">${icon('waves')}</span><b>${esc(t(r.key))}</b><small data-count="${r.id}">${esc(t('lv.nobody'))}</small><span class="langs" data-langs="${r.id}"></span></a>`).join('')}</div>`,
  });
  const watchers = PUBLIC_ROOMS.map(r => { const w = new Room(bus, r.id, { id: S.me.id }, { silent: true, validLang }); w.join(); return [r.id, w]; });
  const upd = () => {
    for (const [id, w] of watchers) {
      const n = w.people.size, el = $(`[data-count="${id}"]`), lg = $(`[data-langs="${id}"]`);
      if (el) { el.textContent = n ? t('lv.online', { n }) : t('lv.nobody'); el.classList.toggle('on', n > 0); }
      if (lg) lg.innerHTML = [...new Set([...w.people.values()].map(p => lc(p.lang)))].slice(0, 5).map(x => `<span class="lc">${x}</span>`).join('');
    }
    const net = $('#net'); if (net) { net.className = 'net ' + (bus.online ? 'on' : ''); net.textContent = bus.online ? '●' : t('lv.offline'); }
  };
  const iv = setInterval(upd, 2000); upd();
  cleanup.push(() => { clearInterval(iv); watchers.forEach(([, w]) => w.leave()); });
}

/* ---------- Direct : salon ---------- */
let R = null;
const roomTitle = (kind, id) => {
  if (kind === 'demo') return person(id).name;
  const pub = PUBLIC_ROOMS.find(r => normRoom(r.id) === normRoom(id));
  return pub ? t(pub.key) : t('rm.private') + ' · ' + fmtCode(normRoom(id));
};
const fmtCode = c => isDoor(c) ? fmtDoor(c) : c.match(/.{1,3}/g).join('-');

/* ---------- Salons privés : un code de 6 caractères pour frapper, et l'accord de qui a créé le salon (js/door.js) ---------- */
// La vraie clé d'un salon privé n'est jamais dans le lien : son créateur l'envoie en message privé chiffré à chaque
// personne qu'il accepte. Les anciens codes (9 caractères) et les salons publics marchent comme avant : le code est la clé.
const isPub = id => PUBLIC_ROOMS.some(r => normRoom(r.id) === normRoom(id));
const roomSecret = id => { const c = normRoom(id); return isPub(c) || !isDoor(c) ? c : S.rooms[c]?.k || null; };
function newPrivate(video) {
  let code; do code = newDoor(); while (S.rooms[code]);
  S.rooms[code] = { k: newRoomKey(), mine: true, v: video ? 1 : 0, ts: Date.now() }; save();
  gateWatch(code);
  return code;
}
// Côté créateur : j'écoute à la porte de mes salons tant que l'appli est ouverte
const GATE = new Gate(), DOORS = new Map(), ASKS = new Map();
function gatesOn() { for (const [c, r] of Object.entries(S.rooms)) if (r.mine) gateWatch(c); }
function gateWatch(code) {
  if (DOORS.has(code)) return;
  const d = new Door(bus, code, m => { if (m.t === 'knock') knockIn(code, m); });
  DOORS.set(code, d); d.open().catch(() => {});
}
function knockIn(code, m) {
  if (!S.rooms[code]?.mine || m.uid === S.me.id || !boardOn) return;
  // le nom et la photo viennent de sa fiche (signée par sa clé), pas de la demande : on ne peut pas se faire passer pour un autre.
  // Fiche pas encore arrivée : on ignore, il refrappe toutes les 4 s.
  const p = board.people.get(m.uid);
  if (!p || p.by !== m.user || isBlocked(p.by) || PEOPLE[p.by]) return;
  if (!GATE.admit(code, m)) return;
  seeProfile(p);
  let box = $('#asks', layer);
  if (!box) { box = document.createElement('div'); box.id = 'asks'; layer.append(box); }
  const k = code + ':' + m.uid, el = document.createElement('div');
  el.className = 'knockc'; el.dataset.k = k; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', p.name + ' · ' + t('dr.asks', { code: fmtDoor(code) }));
  el.innerHTML = `${avatar({ name: p.name, color: p.color, av: p.av }, 44)}<span class="kct"><b dir="auto">${esc(p.name)}</b> <small dir="ltr">@${esc(p.by)}</small><small>${esc(t('dr.asks', { code: fmtDoor(code) }))}</small></span>`
    + `<span class="kcb"><button class="btn soft sm" data-act="knockno">${esc(t('dr.no'))}</button><button class="btn sm" data-act="knockyes">${esc(t('dr.yes'))}</button></span>`;
  box.append(el); requestAnimationFrame(() => el.classList.add('in'));
  ASKS.set(k, { el, code, m, p, t: setTimeout(() => askDrop(k), 180e3) });
  buzz(200);
}
function askDrop(k) {
  const a = ASKS.get(k); if (!a) return null;
  ASKS.delete(k); clearTimeout(a.t); GATE.close(a.code, a.m.uid);
  a.el.classList.remove('in'); setTimeout(() => a.el.remove(), 300);
  return a;
}
async function knockAnswer(el, yes) {
  const a = askDrop(el.closest('.knockc')?.dataset.k); if (!a) return;
  const r = S.rooms[a.code], d = DOORS.get(a.code); if (!r) return;
  if (!yes) return d?.send({ t: 'no', id: rid(), to: a.m.id });
  const sent = await board.dm({ uid: a.p.uid, pub: a.p.pub }, { id: 'x' + rid(), ts: Date.now(), lang: S.me.lang, kind: 'room', code: a.code, key: r.k, video: !!r.v }).catch(() => false);
  if (sent) d?.send({ t: 'ok', id: rid(), to: a.m.id });
  toast(sent ? t('dr.let', { name: a.p.name }) : t('dr.fail'));
}
// Côté visiteur : frapper, attendre la réponse ; la clé arrive en message privé
let KNOCK = null;
function knockScreen(kind, code) {
  bus.start(); openBoard();
  const k = KNOCK?.code === code ? KNOCK : null, st = k?.st || '';
  const msg = { no: ['warn', 'dr.refused'], late: ['warn', 'dr.late'], fail: ['warn', 'dr.noNet'] }[st];
  shell({
    cls: 'roomv', nav: false,
    head: `<header class="top night"><button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button><h1 class="tt">${esc(t('rm.private'))}</h1></header>`,
    body: `<section class="prejoin knock">
      <span class="kdoor">${icon('lock')}</span>
      <b class="code" dir="ltr">${esc(fmtDoor(code))}</b>
      <p>${esc(t('dr.locked'))}</p>
      ${st === 'wait' || st === 'okk'
        ? `<p class="kwait" role="status"><span class="kspin" aria-hidden="true"></span>${esc(t(st === 'okk' ? 'dr.okk' : 'dr.waiting'))}</p><button class="btn soft" data-act="knockstop">${esc(t('g.cancel'))}</button>`
        : `${msg ? `<p class="${msg[0]}" role="status">${esc(t(msg[1]))}</p>` : ''}<button class="btn big" data-act="knock" data-kind="${kind}" data-code="${esc(code)}">${icon('users')} ${esc(t('dr.ask'))}</button>`}
      <p class="hint">${esc(t('dr.how'))}</p>
    </section>`,
  });
}
const knockHere = code => location.hash === '#room/' + code || location.hash === '#vc/' + code;
function knockEnd(k, st) { clearInterval(k.iv); clearTimeout(k.to); k.door?.close(); if (st) k.st = st; if (KNOCK === k && knockHere(k.code)) render(); }
function knockStop() { const k = KNOCK; KNOCK = null; if (k) { knockEnd(k); if (knockHere(k.code)) render(); } }
async function knockGo(kind, code) {
  if (KNOCK) knockEnd(KNOCK);
  const k = KNOCK = { kind, code, id: rid(), st: 'wait', n: 0 };
  S.asked[code] = Date.now(); save();
  render();
  await openBoard();
  if (KNOCK !== k) return;
  if (!boardOn) return knockEnd(k, 'fail');
  k.door = new Door(bus, code, m => {
    if (KNOCK !== k || m.to !== k.id || k.st !== 'wait') return;
    if (m.t === 'no') return knockEnd(k, 'no');
    // accepté : la clé arrive par message privé ; sans elle au bout d'une minute, on le dit
    clearInterval(k.iv); k.st = 'okk'; k.to = setTimeout(() => knockEnd(k, 'late'), 60e3);
    if (knockHere(code)) render();
  });
  await k.door.open();
  // on refrappe toutes les 4 s pendant 3 minutes : le créateur vient peut-être d'ouvrir l'appli
  const send = () => { if (KNOCK !== k || k.st !== 'wait') return; if (++k.n > 45) return knockEnd(k, 'late'); k.door.send({ t: 'knock', id: k.id, uid: S.me.id, user: S.me.user }); };
  send(); k.iv = setInterval(send, 4000);
}
// La clé d'un salon arrive : seulement si j'ai frappé à cette porte (dans les dernières 24 h)
function roomGrant(m) {
  const code = m.code;
  if (!S.asked[code] || Date.now() - S.asked[code] > 864e5 || S.rooms[code]?.mine) return;
  delete S.asked[code];
  S.rooms[code] = { k: m.key, v: m.video ? 1 : 0, ts: Date.now(), by: m.by };
  save();
  const k = KNOCK?.code === code ? KNOCK : null;
  if (k) { KNOCK = null; knockEnd(k); }
  toast(t('dr.in', { name: m.name || m.by, code: fmtDoor(code) }));
  if (k || knockHere(code)) { const h = (m.video ? '#vc/' : '#room/') + code; if (location.hash === h) render(); else location.hash = h; }
}
const roomMe = () => ({ id: S.me.id, name: S.me.name, user: S.me.user, lang: S.me.lang, color: S.me.color, avSmall: S.me.avSmall || '', vf: myVf() });

class DemoRoom {
  constructor(user, { onEvent }) {
    const p = PEOPLE[user];
    this.p = { id: 'demo-' + user, name: p.name, user, lang: p.lang, color: p.color, av: '', vf: p.vf };
    this.user = user; this.onEvent = onEvent; this.people = new Map(); this.muted = new Set(); this.i = 0; this.timers = [];
  }
  later(fn, ms) { this.timers.push(setTimeout(fn, ms)); }
  async join() { this.later(() => { this.people.set(this.p.id, this.p); this.onEvent('join', this.p); this.later(() => this.speak(), 1300); }, 600); }
  speak() {
    if (this.busy) return;
    this.busy = true; clearTimeout(this.idle); clearTimeout(this.replyT);
    const lines = SCRIPTS[this.user], text = lines[this.i % lines.length];
    this.i = this.i + 1 >= lines.length ? 1 : this.i + 1;
    const steps = 7;
    for (let k = 1; k <= steps; k++) this.later(() => this.onEvent('part', this.p, text.slice(0, Math.round(text.length * k / steps)), { st: k === steps }), k * 230);
    this.later(() => {
      this.busy = false;
      this.onEvent('part', this.p, '');
      this.onEvent('say', this.p, { id: rid(), text, lang: this.p.lang });
      if (this.reply) { this.reply = false; this.replyT = setTimeout(() => this.speak(), 1800); }
      else this.idle = setTimeout(() => this.speak(), 26000);
    }, steps * 230 + 250);
  }
  send(o) {
    o.id = o.id || rid();
    if (o.t === 'say') {
      clearTimeout(this.idle); clearTimeout(this.replyT);
      if (this.busy) this.reply = true; else this.replyT = setTimeout(() => this.speak(), 1700);
    }
    return Promise.resolve(o);
  }
  leave() { clearTimeout(this.idle); clearTimeout(this.replyT); this.timers.forEach(clearTimeout); }
}

function roomScreen(kind, id) {
  const key = kind === 'demo' ? 'demo:' + id : 'room:' + normRoom(id);
  if (R && R.key === key) return drawRoom();
  if (kind === 'room' && isDoor(normRoom(id)) && !isPub(id)) {
    const c = normRoom(id);
    if (!roomSecret(c)) return knockScreen('room', c);
    if (S.rooms[c].v) { location.hash = '#vc/' + c; return; } // ce code est celui d'un appel vidéo
  }
  // Écran d'entrée : il faut un clic pour allumer le micro et le son.
  bus.start();
  const watch = kind === 'room' ? new Room(bus, roomSecret(id), { id: S.me.id }, { silent: true, validLang }) : null;
  watch?.join();
  const demo = kind === 'demo' ? person(id) : null;
  const who = () => {
    const list = demo ? [demo] : [...(watch?.people.values() || [])];
    return list.length ? list.map(p => `<span class="who">${avatar(p, 40)}<b>${esc(p.name.split(' ')[0])}</b><span class="lc">${lc(p.lang)}</span></span>`).join('') : `<small>${esc(t('lv.nobody'))}</small>`;
  };
  shell({
    cls: 'roomv', nav: false,
    head: `<header class="top night"><button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button><h1 class="tt">${esc(roomTitle(kind, id))}</h1>${demo ? '' : `<button class="tbtn light" data-act="invite" data-h="#room/${esc(normRoom(id))}">${icon('link')} ${esc(t('rm.invite'))}</button>`}</header>`,
    body: `<section class="prejoin">
      <div class="who-list" id="pjwho">${who()}</div>
      <div class="me-card">${avatar(meP(), 64)}<b>${esc(S.me.name)}</b><button class="chip" data-act="mylang">${icon('globe')} ${esc(LANG[S.me.lang].name)}</button></div>
      <p>${esc(t('rm.ready', { lang: ll(S.me.lang, true) }))}</p>
      <div class="seg" role="radiogroup">${['hands', 'ptt'].map(m => `<button role="radio" aria-checked="${S.set.mode === m}" class="${S.set.mode === m ? 'on' : ''}" data-act="pjmode" data-v="${m}">${esc(t(m === 'hands' ? 'rm.handsShort' : 'rm.pttShort'))}</button>`).join('')}</div>
      <p class="hint">${esc(t(S.set.mode === 'hands' ? 'st.handsHint' : 'st.pttHint'))}</p>
      ${canHear() ? '' : `<p class="warn">${esc(t('lv.noSR'))}</p>`}
      <button class="btn big" data-act="enter" data-kind="${kind}" data-id="${esc(id)}">${icon('mic')} ${esc(t('rm.start'))}</button>
      ${demo ? `<p class="hint">${esc(t('rm.demoNote', { name: demo.name.split(' ')[0] }))}</p>` : `<p class="hint">🎧 ${esc(t('rm.tip'))}</p>`}
    </section>`,
  });
  const iv = setInterval(() => { const el = $('#pjwho'); if (el) el.innerHTML = who(); }, 1500);
  cleanup.push(() => { clearInterval(iv); watch?.leave(); });
}

function enterRoom(kind, id) {
  if (kind === 'room' && !roomSecret(id)) return render();
  cleanup.forEach(f => f()); cleanup = [];
  speaker.unlock(); speaker.rate = S.set.rate;
  const key = kind === 'demo' ? 'demo:' + id : 'room:' + normRoom(id);
  R = { key, kind, id: kind === 'demo' ? id : normRoom(id), msgs: [], partials: new Map(), talking: new Set(), micOn: false, holding: false, myPart: '', myPartAt: 0, err: '', kbd: !canHear() };
  const onEvent = (k, p, m, x) => roomEvent(k, p, m, x);
  const rr = R; // la file de lecture de CE salon (une phrase qui arrive après qu'on a changé de salon ne se lit pas dans l'autre)
  R.turns = new Turns({ play: (m, out) => speakMsg(rr, m, out), idle: () => micBack(rr) });
  R.room = kind === 'demo' ? new DemoRoom(id, { onEvent }) : new Room(bus, roomSecret(id), roomMe(), { onEvent, validLang });
  for (const b of Object.keys(S.blocked)) R.room.muted.add(b);
  R.room.join();
  warm(S.me.lang);
  if (canHear()) {
    R.listener = makeListener({
      lang: S.me.lang,
      onPartial: txt => { if (!R) return; if (txt) { heardR(); R.mxFirst ||= M.stamp(); if (interrupts(txt)) { R.barge = Date.now(); speaker.stop(); } } else R.mxFirst = 0; R.myPart = txt; R.myPartAt = txt ? Date.now() : 0; capsUI(); peopleUI(); sendPart(txt); },
      // phrase posée : les autres commencent déjà à la traduire
      onSteady: txt => { if (R) sendPart(txt, true); },
      onFinal: txt => { if (!R) return; heardR(); R.myPart = ''; R.myPartAt = 0; capsUI(); sendPart(''); const f = R.mxFirst; R.mxFirst = 0; if (!isEcho(txt)) sayMine(txt, false, f); },
      onState: () => micUI(),
      persist: true,
      onError: code => {
        if (!R) return;
        // le micro se coupe sans cesse (silence sur certains téléphones) : il continue d'essayer ; on ne prévient
        // que s'il n'a encore jamais rien entendu
        if (code === 'restart') { if (!R.heard && !R.err) { R.err = t('rm.stuck'); drawRoom(); } return; }
        const msg = { 'not-allowed': 'rm.micDenied', 'service-not-allowed': 'rm.micDenied', network: 'rm.netErr', 'language-not-supported': 'rm.langErr', 'audio-capture': 'rm.micErr', restart: 'rm.stuck' }[code];
        if (msg) { R.err = t(msg); if (code !== 'network') { R.micOn = false; R.kbd = true; } drawRoom(); }
        if (code === 'not-allowed') { const r = R; micHelp(() => { if (R !== r || !r.listener) return; r.err = ''; r.micOn = true; r.kbd = false; r.listener.start(); drawRoom(); }); }
      },
    });
    if (S.set.mode === 'hands') { R.micOn = true; R.listener.start(); }
  }
  if (kind === 'room') {
    const code = normRoom(id);
    if (!PUBLIC_ROOMS.some(r => normRoom(r.id) === code)) {
      S.recent = [{ code, ts: Date.now(), names: S.recent.find(r => r.code === code)?.names || [] }, ...S.recent.filter(r => r.code !== code)].slice(0, 6); save();
    }
  }
  const sweep = setInterval(() => {
    if (!R) return;
    let ch = false;
    for (const [pid, x] of R.partials) if (Date.now() - x.at > 6000) { R.partials.delete(pid); ch = true; }
    if (ch) { capsUI(); peopleUI(); }
  }, 2000);
  R.offNet = bus.onState(() => netUI());
  R.stopSweep = () => clearInterval(sweep);
  drawRoom();
}
function heardR() {
  if (R.heard) return;
  R.heard = true;
  if (R.err === t('rm.stuck')) { R.err = ''; drawRoom(); }
}
function leaveRoom() {
  if (!R) return;
  const r = R; R = null; r.ended = true; awake();
  r.listener?.stop(); speaker.stop(); r.room.leave(); r.stopSweep?.(); r.offNet?.(); clearTimeout(r.partTimer); clearTimeout(r.typeIdle);
}
addEventListener('pagehide', () => { if (R) R.room.leave(); });

function roomEvent(k, p, m, x) {
  if (!R) return;
  if (k === 'sent') { const mm = R.msgs.find(y => y.id === p); if (mm?.pend) { mm.pend = false; updateMsg(mm); } return; } // la phrase gardée est partie
  if (k === 'join' || k === 'update') speaker.setProfile(p.id, p.vf);
  if (k === 'join' || k === 'part') warm(S.me.lang);
  if (k === 'join') warmOwn(p.lang, S.me.lang);
  // Quelqu'un a marqué une pause : sa phrase est sans doute finie. On la traduit dès maintenant,
  // pour que la traduction soit prête (en cache) quand la phrase arrive pour de bon.
  // Sur téléphone, la voix en ligne de cette traduction est aussi demandée tout de suite : elle partira sans attendre le réseau.
  if (k === 'part' && m && x?.st && !sameLang(p.lang, S.me.lang) && !R.room.muted.has(p.id)) translate(polish(m, p.lang), p.lang, S.me.lang).then(out => { if (S.set.voice) speaker.prefetch(out, S.me.lang, p.id); }, () => {});
  if (k === 'join') {
    sys(t('rm.joined', { name: p.name, lang: ll(p.lang, true) }));
    if (R.kind === 'room') { const r = S.recent.find(x => x.code === R.id); if (r && !r.names.includes(p.name)) { r.names = [...r.names, p.name].slice(-4); save(); } }
  }
  if (k === 'leave') { R.partials.delete(p.id); R.talking.delete(p.id); sys(t('rm.left', { name: p.name })); }
  if (k === 'part') { if (m) R.partials.set(p.id, { p, text: m, at: Date.now(), ty: !!x?.typed }); else R.partials.delete(p.id); capsUI(); }
  if (k === 'say') onSay(p, m);
  if (k === 'join' || k === 'leave' || k === 'update' || k === 'part') { peopleUI(); waitUI(); headUI(); }
}
/* ---------- Traduction Multichat : notre moteur, sur l'appareil (js/mt.js) ---------- */
let MTDL = null; // téléchargement en cours : { l, pct }
let ASRDL = null; // téléchargement du modèle d'écriture de la voix : { k, pct }
function asrRow(k) {
  const ok = asrReady(k), dl = ASRDL?.k === k, use = ok && S.set.ownAsr && (S.set.asrKind || 'fast') === k;
  const st = ok ? t(use ? 'asr.inUse' : 'mt2.ready') : dl ? t('mt2.loading', { pct: ASRDL.pct || 0 }) : t('mt2.size', { mb: fmtN(ASR[k].mb) });
  const btn = ok ? `<span class="mtbtns">${use ? '' : `<button class="btn sm" data-act="asruse" data-k="${k}">${esc(t('asr.use'))}</button>`}<button class="btn soft sm" data-act="asrdel" data-k="${k}">${esc(t('mt2.del'))}</button></span>`
    : `<button class="btn sm" data-act="asrget" data-k="${k}" ${ASRDL ? 'disabled' : ''}>${icon('download')} ${esc(t('mt2.get'))}</button>`;
  return `<div class="gi mtrow${use ? ' ok' : ''}" data-k="${k}"><span class="lc">${icon('mic')}</span>
    <span class="mtl"><b>${esc(t('asr.' + k))}</b><small>${esc(t('asr.' + k + 'X'))}</small><small class="mtst">${esc(st)}</small>${dl ? `<i class="mtbar" style="--p:${(ASRDL.pct || 0) / 100}"></i>` : ''}</span>${btn}</div>`;
}
// les langues les plus parlées d'abord (après celles déjà sur l'appareil), puis les autres par leur nom
const MT_FIRST = ['en', 'he', 'es', 'pt', 'zh', 'de', 'it', 'ar', 'ru', 'hi', 'nl', 'uk', 'vi', 'id'];
function mtPage() {
  const me = S.me.lang, rank = l => (packReady(me, l) ? -100 : 0) + (MT_FIRST.includes(l) ? MT_FIRST.indexOf(l) : 50);
  const packs = packsFor(me).sort((a, b) => rank(a) - rank(b) || langName(a).localeCompare(langName(b), uiLang()));
  const row = l => {
    const ms = modelsFor(me, l), ok = packReady(me, l), dl = MTDL?.l === l, todo = ms.filter(m => !isInstalled(m));
    const r = mtRoute(me, l) || [], via = r.length > 1 && !ok && !dl ? ' · ' + t('mt2.via', { lang: r.slice(0, -1).map(m => langName(m.split('-')[1])).join(' → ') }) : '';
    const st = (ok ? t('mt2.ready') : dl ? t('mt2.loading', { pct: MTDL.pct || 0 }) : t('mt2.size', { mb: fmtN(mbFor(todo)) })) + via;
    return `<div class="gi mtrow${ok ? ' ok' : ''}" data-l="${esc(l)}"><span class="lc">${esc(l.toUpperCase())}</span>
      <span class="mtl"><b>${esc(langName(l))}</b><small>${esc(st)}</small>${dl ? `<i class="mtbar" style="--p:${(MTDL.pct || 0) / 100}"></i>` : ''}</span>
      ${ok ? `<button class="btn soft sm" data-act="mtdel" data-l="${esc(l)}">${esc(t('mt2.del'))}</button>`
        : `<button class="btn sm" data-act="mtget" data-l="${esc(l)}" ${MTDL ? 'disabled' : ''}>${icon('download')} ${esc(t('mt2.get'))}</button>`}</div>`;
  };
  shell({
    head: topBar(esc(t('mt2.title')), { back: true }),
    body: `<div class="pad set mtp">
      <section class="card mthero">${LOGO}<div><h2>${esc(t('mt2.heroT'))}</h2><p>${esc(t('mt2.heroX'))}</p></div></section>
      ${IOS && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) ? `<p class="hint gh mtios">${esc(t('mt2.ios'))}</p>` : ''}
      <h4 class="sec">${esc(t('asr.sec'))}</h4>
      <p class="hint gh">${esc(t('asr.x'))}</p>
      <section class="grp">${['fast', 'exact'].map(asrRow).join('')}
        ${asrReady(S.set.asrKind || 'fast') ? `<label class="tog gi"><span><b>${esc(t('asr.on'))}</b><small>${esc(t('asr.onX'))}</small></span><input type="checkbox" data-set="ownAsr" ${S.set.ownAsr ? 'checked' : ''}><i></i></label>` : ''}</section>
      <h4 class="sec">${esc(t('mt2.langs', { lang: langName(me) }))}</h4>
      ${packs.length ? `<section class="grp">${packs.map(row).join('')}</section>` : `<p class="hint">${esc(t('mt2.none'))}</p>`}
      <section class="grp"><label class="tog gi"><span><b>${esc(t('mt2.strict'))}</b><small>${esc(t('mt2.strictX'))}</small></span><input type="checkbox" data-set="mtStrict" ${S.set.mtStrict ? 'checked' : ''}><i></i></label></section>
      <p class="hint small gh">${esc(t('mt2.quality'))}</p>
      <p class="hint small gh">${esc(t('mt2.credits'))}</p>
    </div>`,
  });
}
function sys(text) { const m = { kind: 'sys', id: rid(), text, at: Date.now() }; R.msgs.push(m); appendMsg(m); }
function onSay(p, msg) {
  R.partials.delete(p.id); capsUI();
  const m = { kind: 'say', id: msg.id, mine: false, p: { id: p.id, name: p.name, color: p.color, av: p.av, lang: p.lang }, text: msg.text, lang: msg.lang, recvAt: Date.now() };
  M.mark(msg.id, 'recv', { side: 'room-in', from: msg.lang, to: S.me.lang, len: msg.text.length });
  R.msgs.push(m); appendMsg(m);
  const info = {};
  const trp = sameLang(msg.lang, S.me.lang) ? Promise.resolve(msg.text) : translate(msg.text, msg.lang, S.me.lang, { info });
  trp.then(out => { M.mark(msg.id, 'tx', { via: info.via || 'same' }); if (!S.set.voice) M.finish(msg.id); m.tr = out; updateMsg(m); }, () => { M.finish(msg.id, 'txfail'); m.tr = null; m.fail = true; updateMsg(m); });
  if (S.set.voice) { R.turns.add(trp, m); trp.then(out => speaker.prefetch(out, S.me.lang, m.p.id), () => {}); } // préparée pendant que la précédente est lue
}
// Plus rien à lire : le micro, coupé pendant la lecture, repart. C'est la dernière phrase de la file qui le rend,
// qu'elle ait été lue, sautée (en retard, ou j'ai parlé depuis) ou jamais traduite : sinon il restait coupé.
async function micBack(r) {
  await sleep(320);
  if (!r.ended && r.micOn && !r.turns.queue && !speaker.pending) r.listener?.resume();
}
async function speakMsg(r, m, text) {
  if (r.ended || !text) return;
  const t0 = Date.now();
  while (!r.ended && (r.holding || (r.myPartAt && Date.now() - r.myPartAt < 1300)) && Date.now() - t0 < 8000) await sleep(200);
  if (r.ended) return;
  // en retard sur la conversation, ou j'ai commencé à parler depuis (avec écouteurs) : on n'entend plus du passé, la phrase reste écrite
  const cu = catchUp(Date.now() - (m.recvAt || Date.now()), r.turns.queue, S.set.rate);
  if (cu.skip || (r.barge && m.recvAt < r.barge)) { M.finish(m.id, 'skip'); return; }
  const pause = r.micOn && !S.set.headset;
  if (pause) r.listener?.pause();
  m.speaking = true; r.talking.add(m.p.id); updateMsg(m); peopleUI();
  speaker.rate = cu.rate;
  M.mark(m.id, 'say');
  await speaker.say(text, S.me.lang, m.p.id, { onstart: () => M.mark(m.id, 'voice') });
  M.finish(m.id, 'end');
  r.lastSpoken = { text, at: Date.now() };
  m.speaking = false; r.talking.delete(m.p.id);
  if (r.ended) return;
  updateMsg(m); peopleUI();
}
const words = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
// Avec des écouteurs, le micro reste ouvert pendant la traduction : si je me mets à parler (au moins deux mots),
// la voix s'arrête et ce qui est arrivé avant n'est plus lu. Sans écouteurs, le micro est coupé pendant la lecture
// (sinon il entendrait la traduction) : pas d'interruption possible, c'est voulu.
const interrupts = txt => S.set.headset && speaker.pending && words(txt).length >= 2;
function isEcho(txt, ls = R?.lastSpoken) {
  if (!ls || Date.now() - ls.at > 5000 || S.set.headset) return false;
  const a = words(txt), b = new Set(words(ls.text));
  if (!a.length) return false;
  return a.filter(w => b.has(w)).length / a.length >= 0.6;
}
function sendPart(txt, steady, typed) {
  if (!R || R.kind === 'demo') return;
  const now = Date.now();
  if (txt === R.partLast && !steady) return;
  if (txt && !steady && now - (R.partAt || 0) < 450) { clearTimeout(R.partTimer); R.partTimer = setTimeout(() => sendPart(typed ? R?.myType || '' : R?.myPart || '', false, typed), 470); return; }
  clearTimeout(R.partTimer);
  R.partAt = now; R.partLast = txt;
  R.room.send({ t: 'part', lang: S.me.lang, text: txt.slice(-300), st: steady ? 1 : undefined, typed: typed || undefined });
}
// Écrire au clavier dans un salon : les autres lisent la phrase, traduite, pendant qu'on la tape (comme la voix).
// Sans rien taper pendant 10 s, elle s'efface chez eux.
function typePart(v) {
  if (!R || R.kind === 'demo') return;
  const txt = v.replace(/\s+/g, ' ').trim();
  R.myType = txt;
  clearTimeout(R.typeIdle);
  if (txt) R.typeIdle = setTimeout(() => { if (R?.myType) { R.partLast = null; sendPart('', false, true); } }, 10e3);
  sendPart(txt, false, true);
}
// first : l'instant du premier mot entendu (mesures de latence, voir metrics.js)
function sayMine(text, typed, first) {
  text = typed ? text.trim() : polish(text, S.me.lang); if (!text || !R) return;
  const m = { kind: 'say', id: rid(), mine: true, text, lang: S.me.lang, others: [], at: Date.now() };
  if (first) M.mark(m.id, 'first', { side: 'room-out', lang: S.me.lang, len: text.length }, first);
  M.mark(m.id, 'commit', { side: 'room-out', typed: typed ? 1 : undefined });
  R.msgs.push(m); appendMsg(m);
  const room = R;
  // sans connexion, la phrase est gardée et repart toute seule : en attendant, on le dit (« en attente du réseau »)
  room.room.send({ t: 'say', id: m.id, lang: S.me.lang, text, typed: typed || undefined }).then(o => { if (o?.queued && R === room) { m.pend = true; updateMsg(m); } });
  M.finish(m.id, 'sent');
  const langs = [], seen = new Set([tlOf(S.me.lang)]);
  for (const p of R.room.people.values()) if (!seen.has(tlOf(p.lang))) { seen.add(tlOf(p.lang)); langs.push(p.lang); }
  for (const l of langs.slice(0, 3)) translate(text, S.me.lang, l).then(out => { m.others.push({ lang: l, text: out }); updateMsg(m); }, () => {});
}

function msgHTML(m) {
  if (m.kind === 'sys') return `<div class="sys" id="m-${m.id}">${esc(m.text)}</div>`;
  if (m.mine) {
    return `<div class="bub mine" id="m-${esc(m.id)}"><p dir="auto">${esc(m.text)}</p>${m.pend ? `<small class="pend">${esc(t('ms.pending'))}</small>` : ''}${m.others.map((o, i) => `<div class="heard"><span class="lc">${lc(o.lang)}</span><span dir="auto">${esc(o.text)}</span><button class="ib sm" data-act="hear" data-mid="${esc(m.id)}" data-i="${i}" aria-label="${esc(t('rm.listen'))}">${icon('volume')}</button></div>`).join('')}</div>`;
  }
  const diff = !sameLang(m.lang, S.me.lang);
  return `<div class="bub ${m.speaking ? 'speaking' : ''}" id="m-${esc(m.id)}">${avatar(m.p, 30)}<div class="bc">
    <div class="bn"><b>${esc(m.p.name)}</b><span class="lc">${lc(m.lang)}</span>${m.speaking ? `<span class="eq"><i></i><i></i><i></i></span>` : ''}</div>
    <p dir="auto" class="${m.tr === undefined && diff ? 'pending' : ''}">${esc(m.tr || m.text)}</p>
    ${diff && m.tr && S.set.orig ? `<p class="orig" dir="auto">${esc(m.text)}</p>` : ''}
    ${m.fail ? `<small class="fail">${esc(t('rm.trFail'))}</small>` : ''}
    <button class="ib sm replay" data-act="replay" data-mid="${esc(m.id)}" aria-label="${esc(t('rm.listen'))}">${icon('volume')}</button></div></div>`;
}
const nearBottom = el => el.scrollHeight - el.scrollTop - el.clientHeight < 120;
function appendMsg(m) {
  const box = $('#talk'); if (!box) return;
  const stick = nearBottom(box);
  box.insertAdjacentHTML('beforeend', msgHTML(m));
  if (R.msgs.length > 300) { R.msgs.splice(0, 50); drawRoom(); return; }
  if (stick || m.mine) box.scrollTop = box.scrollHeight;
}
function updateMsg(m) {
  const el = document.getElementById('m-' + m.id); if (!el) return;
  const box = $('#talk'), stick = box && nearBottom(box);
  el.outerHTML = msgHTML(m);
  if (stick) box.scrollTop = box.scrollHeight;
}
function peopleHTML() {
  const list = [{ ...meP(), id: 'me', you: true }, ...R.room.people.values()];
  return list.map(p => {
    const talk = p.you ? !!R.myPartAt || R.holding : (R.partials.has(p.id) && !R.partials.get(p.id).ty) || R.talking.has(p.id);
    return `<button class="pp ${talk ? 'talk' : ''} ${R.room.muted.has(p.id) ? 'muted' : ''}" ${p.you ? 'disabled' : `data-act="person" data-id="${esc(p.id)}"`}>${avatar(p, 50)}<b dir="auto">${esc(p.you ? t('rm.you') : p.name.split(' ')[0])}</b><span class="lc">${lc(p.lang)}</span></button>`;
  }).join('');
}
const peopleUI = () => { const el = $('#people'); if (el && R) el.innerHTML = peopleHTML(); };
/* ----- Ce que l'autre est en train de dire, traduit pendant qu'il parle ----- */
// Au plus une demande à la fois par personne, espacées d'au moins 0,7 s : on suit sa phrase sans inonder le service.
// La phrase finie arrive ensuite, déjà traduite (voir « st » : traduite dès qu'il marque une pause).
const LIVE = new Map();
function liveTr(key, text, from, redraw, to = S.me.lang) {
  if (!text) { LIVE.delete(key); return ''; }
  if (sameLang(from, to)) return '';
  let o = LIVE.get(key);
  if (!o) LIVE.set(key, o = { busy: false, at: 0, src: '', out: '', want: '', timer: 0 });
  o.want = text;
  const go = () => {
    if (LIVE.get(key) !== o || o.busy || !o.want || o.want === o.src) return;
    const wait = 700 - (Date.now() - o.at);
    if (wait > 0) { clearTimeout(o.timer); o.timer = setTimeout(go, wait); return; }
    const q = o.want; o.busy = true; o.at = Date.now();
    translate(polish(q, from), from, to, { keep: false })
      .then(out => { if (LIVE.get(key) === o && out) { o.out = out.replace(/\s*[.。．]+$/u, ''); o.src = q; } }, () => { o.src = q; }) // phrase pas finie : pas de point
      .finally(() => { o.busy = false; if (LIVE.get(key) === o) { redraw(); go(); } });
  };
  if (words(text).length >= 2) go();
  return o.out;
}
const liveGone = (pre, alive) => { for (const k of LIVE.keys()) if (k.startsWith(pre) && !alive(k.slice(pre.length))) { clearTimeout(LIVE.get(k).timer); LIVE.delete(k); } };
function capsUI() {
  const el = $('#caps'); if (!el || !R) return;
  liveGone('r:', id => R.partials.has(id));
  const rows = [...R.partials.values()].map(x => {
    const l = liveTr('r:' + x.p.id, x.text, x.p.lang, capsUI);
    return `<div class="cap${l ? ' live' : ''}"><b>${esc(x.p.name.split(' ')[0])}</b> ${l ? `<span dir="auto" class="ltr">${esc(l)}</span><small dir="auto">${esc(x.text)}</small>` : `<span dir="auto">${esc(x.text)}</span>`} <em>${esc(t(x.ty ? 'rm.writing' : 'rm.typing'))}</em></div>`;
  });
  if (R.myPart) rows.push(`<div class="cap me"><b>${esc(t('rm.you'))}</b> <span dir="auto">${esc(R.myPart)}</span></div>`);
  el.innerHTML = rows.join('');
}
function waitUI() {
  const el = $('#wait'); if (!el || !R) return;
  el.hidden = R.kind === 'demo' || R.room.people.size > 0;
}
function headUI() {
  const el = $('#rcount'); if (!el || !R) return;
  el.textContent = t('rm.people', { n: R.room.people.size + 1 });
}
function netUI() {
  const el = $('#rnet'); if (!el || !R) return;
  const off = R.kind !== 'demo' && !bus.online;
  el.hidden = !off; el.textContent = t('rm.offline');
}
function micUI() {
  const b = $('#mic'), l = $('#mstate'); if (!b || !R) return;
  const st = R.listener?.state || 'off';
  let cls = 'off', label = t('rm.micOff') + ' · ' + t('rm.tapToTalk');
  if (!R.listener) { label = t('rm.type'); cls = 'off dis'; }
  else if (S.set.mode === 'ptt') { cls = R.holding ? 'on' : 'off'; label = R.holding ? t('rm.listening') : t('rm.hold'); }
  else if (R.micOn) { cls = st === 'paused' ? 'paused' : 'on'; label = st === 'paused' ? t('rm.paused') : t('rm.listening'); }
  b.className = 'mic ' + cls; b.setAttribute('aria-pressed', String(cls === 'on'));
  l.textContent = label;
}
function drawRoom() {
  awake();
  if (!R) return;
  const demo = R.kind === 'demo', code = R.id, pub = PUBLIC_ROOMS.some(r => normRoom(r.id) === R.id);
  shell({
    cls: 'roomv', nav: false,
    head: `<header class="top night"><button class="ib" data-act="back" aria-label="${esc(t('rm.leave'))}">${icon('back', 'flip')}</button>
      <div class="rt"><h1 class="tt">${esc(roomTitle(R.kind, R.id))}</h1><small id="rcount"></small></div><span class="sp"></span>
      <button class="ib" data-act="keeptalk" data-k="room" aria-label="${esc(t('tk.keep'))}" title="${esc(t('tk.keep'))}">${icon('download')}</button>
      ${demo ? '' : `<button class="tbtn light" data-act="invite">${icon('link')} ${esc(t('rm.invite'))}</button>`}</header>`,
    body: `<div class="people" id="people"></div>
      <p class="rnet" id="rnet" hidden></p>
      ${R.err ? `<p class="rerr">${esc(R.err)} <button class="ib sm" data-act="dismiss" aria-label="${esc(t('g.close'))}">${icon('close')}</button></p>` : ''}
      <div class="talk" id="talk" aria-live="polite">
        ${demo ? `<p class="sys">${esc(t('rm.demoNote', { name: person(R.id).name.split(' ')[0] }))}</p>` : ''}
        <div class="wait" id="wait" hidden><p>${esc(t('rm.waiting'))}</p>${pub ? '' : `<b class="code" dir="ltr">${esc(fmtCode(code))}</b>`}${S.rooms[code]?.mine ? `<p class="hint">${esc(t('dr.mine'))}</p>` : ''}<div class="btns"><button class="btn" data-act="invite">${icon('share')} ${esc(t('rm.invite'))}</button></div></div>
        ${R.msgs.map(msgHTML).join('')}
      </div>
      <div class="caps" id="caps"></div>
      <div class="ctl">
        <div class="seg">${['hands', 'ptt'].map(m => `<button class="${S.set.mode === m ? 'on' : ''}" data-act="mode" data-v="${m}" ${R.listener ? '' : 'disabled'}>${esc(t(m === 'hands' ? 'rm.handsShort' : 'rm.pttShort'))}</button>`).join('')}</div>
        <div class="crow">
          <button class="ib round ${R.kbd ? 'on' : ''}" data-act="kbd" aria-label="${esc(t('rm.type'))}" aria-pressed="${R.kbd}">${icon('keyboard')}</button>
          <button class="mic" id="mic" ${R.listener ? '' : 'disabled'} aria-label="${esc(t('rm.tapToTalk'))}"><span class="rings"><i></i><i></i></span>${icon('mic')}</button>
          <button class="ib round ${S.set.voice ? '' : 'off'}" data-act="voice" aria-pressed="${S.set.voice}" aria-label="${esc(t(S.set.voice ? 'rm.voiceOn' : 'rm.voiceOff'))}" title="${esc(t(S.set.voice ? 'rm.voiceOn' : 'rm.voiceOff'))}">${icon(S.set.voice ? 'volume' : 'mute')}</button>
        </div>
        <p class="mstate" id="mstate"></p>
        <form class="kbdf" data-form="say" ${R.kbd ? '' : 'hidden'}><input class="field" name="t" maxlength="1000" placeholder="${esc(t('rm.type'))}" aria-label="${esc(t('rm.type'))}" autocomplete="off" dir="auto" required><button class="ib accent" aria-label="${esc(t('g.send'))}">${icon('send', 'flip')}</button></form>
      </div>`,
  });
  peopleUI(); capsUI(); waitUI(); headUI(); netUI(); micUI();
  const box = $('#talk'); box.scrollTop = box.scrollHeight;
  const mic = $('#mic');
  mic.addEventListener('click', () => {
    if (!R?.listener || S.set.mode !== 'hands') return;
    R.micOn = !R.micOn;
    if (R.micOn) { R.err = ''; $('.rerr')?.remove(); R.listener.start(); } else R.listener.stop();
    micUI();
  });
  mic.addEventListener('pointerdown', e => {
    if (!R?.listener || S.set.mode !== 'ptt') return;
    e.preventDefault(); try { mic.setPointerCapture(e.pointerId); } catch { /* rien */ }
    speaker.stop(); R.holding = true; R.listener.start(); micUI(); peopleUI();
  });
  const up = () => { if (!R?.holding) return; R.holding = false; R.listener.stop(); micUI(); peopleUI(); };
  mic.addEventListener('pointerup', up); mic.addEventListener('pointercancel', up);
  mic.addEventListener('contextmenu', e => e.preventDefault());
}
// Inviter : un QR code à montrer à quelqu'un à côté de soi, et le lien à envoyer de loin.
// Le QR code d'un salon à porte porte aussi sa vraie clé : la personne entre directement, sans frapper (c'est pour ça
// qu'on ne le montre qu'en personne). Le lien, lui, ne la porte jamais : de loin, il faut toujours l'accord du créateur.
function invite(hash = R ? '#room/' + R.id : '') {
  if (!hash) return;
  const url = location.origin + location.pathname + hash;
  const [, , code] = hash.match(/^#(room|vc)\/(.+)$/) || [];
  const key = code && isDoor(normRoom(code)) ? S.rooms[normRoom(code)]?.k : null;
  const el = sheet(`<div class="qrs"><h3>${esc(t('qr.title'))}</h3>
    <div class="qrbox">${qrSvg(key ? url + '/' + key : url, { label: t('qr.title') })}</div>
    <p class="qrx">${esc(t('qr.scan'))}</p>
    ${key ? `<p class="hint small">${icon('lock')} ${esc(t('qr.warn'))}</p>` : ''}
    <div class="qrb">${navigator.share ? `<button class="btn" data-a="share">${icon('share')} ${esc(t('qr.share'))}</button>` : ''}<button class="btn soft" data-a="copy">${icon('link')} ${esc(t('qr.copy'))}</button></div>
    ${key ? `<p class="hint small">${esc(t('qr.linkNote'))}</p>` : ''}</div>`, { cls: 'tall' });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'share') { try { await navigator.share({ title: 'Multichat', text: t('rm.inviteText'), url }); } catch { /* annulé */ } return; }
    try { await navigator.clipboard.writeText(t('rm.inviteText') + ' ' + url); toast(t('rm.copied')); }
    catch { b.outerHTML = `<input class="field" readonly value="${esc(url)}" aria-label="${esc(t('qr.copy'))}" dir="ltr">`; }
  });
}

/* ---------- Appels vidéo traduits : Rencontre (au hasard), appel privé, appel de démo ---------- */
// Chacun parle sa langue : la reconnaissance vocale écrit, le salon chiffré transporte le texte,
// l'autre appareil traduit, l'affiche en sous-titres et le lit à voix haute (la vraie voix baisse un peu).
let CALL = null, HALL = null;
const callKey = (a, b) => a === 'meet' ? 'meet' : a === 'vc' ? 'vc:' + normRoom(b) : a === 'vcall' ? 'demo:' + b : '';
// Windows n'affiche pas les drapeaux en emoji (il écrit « US ») : on n'en met pas.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/i.test(navigator.userAgent);
const PHONE = IOS || ANDROID; // hors appels, la voix lue passe d'abord par la voix en ligne (voir Speaker.say)
const flag = code => { if (/Windows/.test(navigator.userAgent)) return ''; const r = String(code || '').split('-')[1]; return r && /^[A-Z]{2}$/.test(r) ? String.fromCodePoint(...[...r].map(ch => 0x1F1A5 + ch.charCodeAt(0))) : ''; };
// Dans la Rencontre, l'identifiant est celui de la recherche en cours (jetable), jamais celui du compte : l'autre ne peut pas retrouver mon profil.
const meetMe = () => ({ id: HALL.sid, name: S.me.name.split(' ')[0], user: '', lang: S.me.lang, color: S.me.color, avSmall: '', vf: myVf() });
// Les autres personnes de l'appel : une seule dans la Rencontre et la démo, jusqu'à 5 dans un appel privé.
// Chacun envoie son image et sa voix directement à chacun des autres : au-delà de 6, un téléphone ne suit plus.
const MAXV = 6;
const mates = c => [...c.ms.values()];
const mate = c => c.ms.values().next().value || null;
// le prénom arrive avec le « bonjour », parfois juste après les premiers messages vidéo
const firstName = p => !p?.name || p.name === '?' ? '…' : p.name.split(' ')[0];
function ensureHall() {
  if (!HALL) {
    bus.start();
    HALL = new Matcher(bus, { lang: S.me.lang }, { validLang, isBlocked, onMatch: m => onMatch(m), onCount: () => countUI() }); // identité jetable : le hall ne connaît pas mon compte
    HALL.attach();
  }
  HALL.otherLang = !!S.set.meetOther; HALL.me.lang = S.me.lang;
  return HALL;
}
function closeHall() { HALL?.close(); HALL = null; }
function countUI() {
  const el = $('#mcount'); if (!el || !HALL) return;
  el.textContent = t('mt.online', { n: HALL.count });
}

/* ---------- Phrases prêtes (restaurant, taxi, hôtel, magasin, urgence) ---------- */
// Écrites dans ma langue (l'interface) ; un toucher : traduite dans la langue de l'autre, dite à voix haute, montrée en
// grand. Toutes les phrases sont traduites d'un coup à l'ouverture (un seul appel) et gardées : ensuite, un toucher
// répond tout de suite, même hors connexion.
const PH_CATS = ['basic', 'food', 'move', 'hotel', 'shop', 'help'], PH_N = 8;
let PH = null;
const phFrom = () => sameLang(uiLang(), S.me.lang) ? S.me.lang : uiLang();
const phAll = () => PH_CATS.flatMap(c => Array.from({ length: PH_N }, (_, i) => t('ph.' + c + (i + 1))));
function phrasesPage() {
  PH ||= { cat: 'basic', to: S.phTo || S.faceOther || (tlOf(S.me.lang) === 'en' ? 'es-ES' : 'en-US'), last: null, ready: '' };
  const toName = LANG[PH.to]?.name || PH.to;
  shell({
    head: topBar(esc(t('ph.title')), { back: true }),
    body: `<div class="pad phr">
      <button class="chip phto" data-act="phto">${icon('globe')} ${esc(t('ph.to', { lang: toName }))}</button>
      <div class="phout" id="phout" aria-live="polite">${phOutHTML()}</div>
      <div class="phcats" role="tablist">${PH_CATS.map(c => `<button class="chip${c === PH.cat ? ' on' : ''}" role="tab" aria-selected="${c === PH.cat}" data-act="phcat" data-c="${c}">${esc(t('ph.c_' + c))}</button>`).join('')}</div>
      <div class="phlist">${Array.from({ length: PH_N }, (_, i) => { const k = PH.cat + (i + 1); return `<button class="phb" data-act="phsay" data-k="${k}" dir="auto">${esc(t('ph.' + k))}</button>`; }).join('')}</div>
      <p class="hint small" id="phready">${PH.ready === PH.to ? `${icon('check')} ${esc(t('ph.ready'))}` : ''}</p>
    </div>`,
  });
  const to = PH.to;
  if (PH.ready !== to) pretranslate(phAll(), phFrom(), to).then(n => {
    if (n >= 0 && PH?.to === to) { PH.ready = to; const r = $('#phready'); if (r) r.innerHTML = `${icon('check')} ${esc(t('ph.ready'))}`; }
  }, () => {});
}
function phOutHTML() {
  const l = PH?.last;
  if (!l) return `<p class="hint">${esc(t('ph.tap'))}</p>`;
  if (l.wait) return `<p class="phsrc" dir="auto">${esc(l.src)}</p><p class="phtr pending" dir="auto">…</p>`;
  return `<p class="phtr" dir="auto" lang="${esc(tlOf(l.to))}">${esc(l.out)}</p><p class="phsrc" dir="auto">${esc(l.src)}</p>
    <div class="phbtns"><button class="btn soft sm" data-act="phagain">${icon('volume')} ${esc(t('ph.again'))}</button><button class="btn soft sm" data-act="phshow">${esc(t('ph.show'))}</button></div>`;
}
function phDraw() { const o = $('#phout'); if (o) o.innerHTML = phOutHTML(); }
function phSpeak() { const l = PH?.last; if (!l?.out) return; speaker.stop(); speaker.say(l.out, l.to, null, { cloud: PHONE }).catch(() => {}); }

/* ---------- Garder la conversation (salon ou appel) ---------- */
// Chaque phrase avec l'heure, qui l'a dite, et sa traduction. Rien n'est envoyé : partager, télécharger ou copier.
function talkText(kind) {
  const when = ts => { try { return new Date(ts).toLocaleTimeString(uiLang(), { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const out = [];
  let title = '';
  if (kind === 'room' && R) {
    title = roomTitle(R.kind, R.id);
    for (const m of R.msgs) {
      if (m.kind === 'sys') { out.push(`— ${m.text}`); continue; }
      if (m.kind !== 'say') continue;
      out.push(`[${when(m.at || m.recvAt)}] ${m.mine ? S.me.name : m.p.name} · ${langName(m.lang)} : ${m.text}`);
      const trs = m.mine ? m.others || [] : m.tr && m.tr !== m.text ? [{ lang: S.me.lang, text: m.tr }] : [];
      for (const o of trs) out.push(`      → ${langName(o.lang)} : ${o.text}`);
    }
  } else if (kind === 'call' && CALL) {
    title = CALL.mode === 'demo' ? person(CALL.id).name : t('call.private');
    for (const l of CALL.log || []) {
      out.push(`[${when(l.at)}] ${l.me ? S.me.name : l.name || '?'} · ${langName(l.lang)} : ${l.text}`);
      if (l.tr && l.tr !== l.text) out.push(`      → ${langName(l.me ? l.tl : S.me.lang)} : ${l.tr}`);
    }
  }
  if (!out.some(x => x.startsWith('['))) return '';
  let date = ''; try { date = new Date().toLocaleDateString(uiLang(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch { /* rien */ }
  return `Multichat · ${title}\n${date}\n\n` + out.join('\n') + '\n';
}
function keepTalk(kind) {
  const text = talkText(kind);
  if (!text) return toast(t('tk.empty'));
  const name = 'multichat-' + new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-') + '.txt';
  const el = sheet(`<h3>${esc(t('tk.keep'))}</h3><p class="hint">${esc(t('tk.x'))}</p><pre class="tkpre" dir="auto">${esc(text.length > 6000 ? text.slice(0, 6000) + '…' : text)}</pre>
    <div class="qrb">${navigator.share ? `<button class="btn" data-a="share">${icon('share')} ${esc(t('tk.share'))}</button>` : ''}<button class="btn soft" data-a="save">${icon('download')} ${esc(t('tk.save'))}</button><button class="btn soft" data-a="copy">${icon('link')} ${esc(t('tk.copy'))}</button></div>`, { cls: 'tall' });
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'share') {
      const file = typeof File === 'function' ? new File([text], name, { type: 'text/plain' }) : null;
      try { if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Multichat' }); else await navigator.share({ title: 'Multichat', text }); } catch { /* annulé */ }
      return;
    }
    if (a === 'save') {
      const u = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const l = document.createElement('a'); l.href = u; l.download = name; document.body.append(l); l.click(); l.remove();
      setTimeout(() => URL.revokeObjectURL(u), 10000);
      return toast(t('tk.saved'));
    }
    try { await navigator.clipboard.writeText(text); toast(t('tk.copied')); } catch { toast('⚠'); }
  });
}

// La Rencontre est en pause : cette page répond aux anciens liens, aux raccourcis et aux onglets déjà ouverts.
function meetPaused() {
  shell({
    head: topBar(esc(t('mt.title')), { back: true }),
    body: `<div class="pad"><section class="pausec card"><span class="mic2">${icon('shuffle')}</span>
      <h2>${esc(t('mt.pausedT'))}</h2><p>${esc(t('mt.pausedX'))}</p>
      <a class="btn big" href="#live">${icon('waves')} ${esc(t('mt.pausedGo'))}</a></section></div>`,
  });
}
// Accueil de la Rencontre : règles, langue, et c'est parti
function meetScreen() {
  if (CALL?.mode === 'meet') return drawCall();
  ensureHall();
  const ok = !!S.meetOk, other = S.me.lang.startsWith('en') ? 'es-MX' : 'en-US';
  shell({
    cls: 'meetv',
    head: `<header class="top night"><h1 class="tt">${esc(t('mt.title'))}</h1><span class="sp"></span><span class="mcount" id="mcount"></span></header>`,
    body: `<section class="mhero night">
      <div class="mglobe" aria-hidden="true"><span class="bl o" dir="auto">${say2(S.me.lang)}</span>${icon('globe')}<span class="bl b" dir="auto">${say2(other)}</span></div>
      <h2>${esc(t('mt.hero'))}</h2><p>${esc(t('mt.heroSub'))}</p>
      <button class="chip dark" data-act="mylang">${icon('globe')} ${esc(t('mt.youSpeak', { lang: ll(S.me.lang, true) }))}</button>
      <label class="tog dark"><span><b>${esc(t('mt.other'))}</b><small>${esc(t('mt.otherHint'))}</small></span><input type="checkbox" data-set="meetOther" ${S.set.meetOther ? 'checked' : ''}><i></i></label>
      <div class="rules"><b>${icon('flag')} ${esc(t('mt.rulesT'))}</b><ul>${['mt.rule1', 'mt.rule2', 'mt.rule3', 'mt.rule4'].map(k => `<li>${esc(t(k))}</li>`).join('')}</ul>
        ${ok ? '' : `<label class="agree"><input type="checkbox" id="m18"><span>${esc(t('mt.agree'))}</span></label>`}</div>
      ${canCall ? '' : `<p class="warn">${esc(t('mt.noCall'))}</p>`}
      <button class="btn big" data-act="meetgo" id="meetgo" ${ok ? '' : 'disabled'}>${icon('video')} ${esc(t('mt.start'))}</button>
      ${DEMO ? `<button class="tbtn light" data-act="meetdemo">${esc(t('mt.tryDemo'))}</button>` : ''}
      <p class="hint">${icon('check')} ${esc(t('mt.privacy'))}</p>
      <p class="hint">🎧 ${esc(t('rm.tip'))}</p>
    </section>`,
  });
  hydrate(app);
  $('#m18')?.addEventListener('change', e => { $('#meetgo').disabled = !e.target.checked; });
  countUI();
  const iv = setInterval(countUI, 3000);
  cleanup.push(() => { clearInterval(iv); if (!CALL) closeHall(); });
}

function newCall(mode, id) {
  speaker.unlock(); speaker.rate = S.set.rate; warm(S.me.lang);
  // iPhone : pendant un appel, la voix de synthèse du système se tait (mode silencieux, micro de l'appel ouvert) ;
  // la voix en ligne passe, elle, comme le son de l'appel.
  speaker.preferCloud = IOS;
  let ac = null; // mesure du micro (créée pendant le clic, sinon le navigateur la laisse en pause)
  if (mode !== 'demo' && !IOS && canListen) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; }
  CALL = { ac, mode, id, key: mode === 'meet' ? 'meet' : mode + ':' + id, phase: 'start', lines: [], myPart: '', mic: true, cam: true, facing: 'user',
    ms: new Map(), gone: new Set(), text: !canHear(), panel: '', log: [] };
  const c = CALL; // sa file de lecture : les phrases de l'appel d'avant ne se lisent pas dans celui-ci
  c.turns = new Turns({ play: (line, out) => dub(c, line, out), idle: () => callBack(c) });
  return CALL;
}
async function callMedia(c) {
  if (!canCall) return false;
  try { c.local = await openCam({ facing: 'user', audio: true, hd: false }); }
  catch (e) { try { c.local = await openCam({ facing: 'user', audio: false, hd: false }); c.noMic = true; } catch { c.local = null; } if (c.noMic && micBlocked(e)) micHelp(); }
  // pas de micro pour l'appel : la reconnaissance vocale garde le sien, et les autres entendent ma phrase traduite
  if (!c.local?.getAudioTracks().length) c.trVoice = true;
  if (CALL !== c) { stopStream(c.local); return false; }
  c.sendVideo = c.local?.getVideoTracks()[0] || null;
  if (!c.local) c.err = t('call.noCam');
  vxAuto(c);
  return !!c.local;
}
function vxAuto(c) {
  if (IOS || c.vx || !c.local?.getAudioTracks().length) return;
  c.vxBase = S.me.vf || null;
  c.vx = voiceMeter(c.local, { ac: c.ac || undefined, gate: () => CALL === c && c.mic && c.phase === 'live' && !speaker.pending && !mates(c).some(m => m.talkOn) });
  if (!c.vx) return;
  // première mesure de ma voix : dès qu'il y a assez de parole, les autres l'entendent déjà
  c.vxT = setInterval(() => {
    if (CALL !== c || S.me.vf) return clearInterval(c.vxT);
    const r = c.vx.read(); if (r && r.sec >= 8) setMyVf(r);
  }, 15000);
}
function vxAutoEnd(c) {
  clearInterval(c.vxT);
  const r = c.vx?.stop(); c.vx = null;
  if (r && r.sec >= 5) { S.me.vf = c.vxBase; setMyVf(r, { merge: true }); }
}
async function startMeet({ demo = false } = {}) {
  if (!MEET_ON) return;
  endCall(true);
  const c = newCall('meet', 'meet');
  cleanup.forEach(f => f()); cleanup = []; // l'écran d'accueil se ferme (le hall reste : un appel est en cours)
  c.phase = 'search'; c.searchAt = Date.now();
  drawCall();
  await callMedia(c);
  if (CALL !== c) return;
  localUI(); barUI(); if (c.err) drawCall();
  startMeter(c);
  c.searchT = setInterval(() => searchUI(), 1000);
  if (demo) return meetDemo();
  ensureHall().seek();
}
function onMatch(m) {
  const c = CALL;
  if (!c || c.mode !== 'meet' || c.phase !== 'search') { HALL?.pause(); return; }
  c.partnerId = m.id; c.phase = 'connecting';
  joinCallRoom(c, m.room);
  // l'autre ne vient pas (il a fermé entre-temps) : on cherche quelqu'un d'autre
  c.noShow = setTimeout(() => { if (CALL === c && c.phase === 'connecting') meetNext(false); }, 9000);
  drawCall();
}
function meetDemo() {
  const c = CALL; if (!c) return;
  HALL?.pause();
  const pool = KEYS12.filter(u => !isBlocked(u) && !sameLang(PEOPLE[u].lang, S.me.lang) && u !== c.lastDemo);
  const u = pool[Math.floor(Math.random() * pool.length)] || 'jake.nyc';
  Object.assign(c, { lastDemo: u, phase: 'connecting' });
  drawCall();
  startDemo(c, u);
}
function meetNext(manual = true) {
  const c = CALL; if (!c || c.mode !== 'meet') return;
  if (c.partnerId) HALL?.avoid(c.partnerId, manual ? 120000 : 30000);
  closePeers(c); c.room?.leave(); c.listener?.stop(); speaker.stop();
  clearTimeout(c.noShow); clearTimeout(c.veilT); clearTimeout(c.partTimer);
  c.turns.reset(); // les phrases en attente de l'ancienne personne ne sont plus lues et ne comptent plus dans la file
  Object.assign(c, { room: null, listener: null, partnerId: null, lines: [], myPart: '', uttFrom: 0, phase: 'search', searchAt: Date.now(),
    demo: null, veil: false, veilT: 0, srErr: '' });
  drawCall();
  ensureHall().seek();
}
function joinCallRoom(c, code) {
  c.room = new Room(bus, code, c.mode === 'meet' ? meetMe() : roomMe(), { validLang, onEvent: (k, p, m, x) => callEvent(c, k, p, m, x) });
  for (const id of Object.keys(S.blocked)) c.room.muted.add(id);
  c.room.join();
  callListen(c);
}
function startDemo(c, user) {
  c.demo = user;
  c.room = new DemoRoom(user, { onEvent: (k, p, m, x) => callEvent(c, k, p, m, x) });
  c.room.join();
  callListen(c);
}
function callEvent(c, k, p, m, x) {
  if (k === 'sent') { const l = c.lines.find(y => y.id === p); if (l?.pend) { l.pend = false; subsUI(); } return; }
  if (CALL !== c) return;
  if (k === 'join' || k === 'update') speaker.setProfile(p.id, p.vf);
  if (k === 'join') warmOwn(p.lang, S.me.lang);
  if (k === 'join') {
    if (c.ms.has(p.id) || c.gone.has(p.id) || isBlocked(p.id)) return;
    if (c.mode !== 'vc' && (c.ms.size || (c.partnerId && p.id !== c.partnerId))) return; // Rencontre et démo : à deux
    if (c.ms.size >= MAXV - 1) { if (!c.fullSaid) { c.fullSaid = true; toast(t('call.full', { n: MAXV })); } return; }
    const mm = { p, cam: true, mic: true, partial: '', wins: [] };
    if (!c.met) { c.met = true; c.metAt = Date.now(); }
    c.ms.set(p.id, mm); clearTimeout(c.noShow);
    if (c.phase !== 'live') { c.phase = 'live'; c.veil = c.mode === 'meet' && !c.demo; c.autoUnveil = c.veil && !S.set.meetBlur; }
    else if (firstName(p) === '…') mm.hi = true; else toast(t('call.joined', { name: firstName(p) }));
    startPeer(c, mm);
    syncListen(c);
    drawCall();
    return;
  }
  const mm = c.ms.get(p.id); if (!mm) return;
  if (k === 'update') {
    mm.p = p; whoUI(); remoteUI();
    if (mm.hi && firstName(p) !== '…') { mm.hi = false; toast(t('call.joined', { name: firstName(p) })); }
  }
  if (k === 'leave') return memberLeft(c, mm);
  if (k === 'part') {
    if (m && !x?.typed) { if (!mm.talkOn) { mm.talkOn = true; mm.talkFrom = Date.now(); } } else if (!m) endTalk(mm); // taper n'est pas parler
    mm.partial = m || ''; mm.partialTy = !!(m && x?.typed);
    if (m && x?.st && !sameLang(p.lang, S.me.lang)) translate(polish(m, p.lang), p.lang, S.me.lang).then(out => { if (S.set.voice) speaker.prefetch(out, S.me.lang, p.id); }, () => {});
    subsUI();
  }
  if (k === 'say') { endTalk(mm); callHear(c, mm, m); }
  if (k === 'rtc') {
    if (m.end) { c.gone.add(p.id); return memberLeft(c, mm); } // elle raccroche avec moi (elle m'a bloqué) : les autres restent
    // l'autre a refait la connexion à neuf (même si son message « reset » s'est perdu) : moi aussi ; un message
    // d'avant (ancienne connexion) arrive en retard : ignoré. Une ancienne version n'envoie pas de numéro.
    if (m.e !== undefined) {
      if (m.e > (mm.epoch || 0)) { mm.epoch = m.e; peerReset(c, mm, false); }
      else if (m.e < (mm.epoch || 0) && (m.sdp || m.cand || m.cands)) return;
    }
    if (m.reset) return;
    if (m.tts !== undefined) mm.tts = m.tts;
    if (m.cam !== undefined) { mm.cam = m.cam; remoteUI(); }
    if (m.scr !== undefined) { mm.scr = m.scr; remoteUI(); }
    if (m.mic !== undefined) { mm.mic = m.mic; whoUI(); remoteUI(); }
    if (m.sdp || m.cand || m.cands) mm.peer?.signal(m);
  }
}
// Quand chacun a parlé (les dernières phrases) : sert à reconnaître l'écho de sa voix dans mon micro.
function endTalk(mm) {
  if (!mm.talkOn) return;
  mm.talkOn = false; mm.wins.push([mm.talkFrom, Date.now()]);
  if (mm.wins.length > 4) mm.wins.shift();
}
function startPeer(c, mm) {
  if (mm.peer || c.demo || !canCall) return;
  const id = mm.p.id, here = () => CALL === c && c.ms.get(id) === mm;
  const tracks = [c.screen || c.sendVideo, ...(c.local?.getAudioTracks() || [])].filter(Boolean);
  mm.peer = new Peer({
    polite: (c.room?.me?.id || S.me.id) > id, // l'identifiant du salon (jetable dans la Rencontre), pas celui du compte
    stream: tracks.length ? new MediaStream(tracks) : null,
    send: o => c.room?.send({ t: 'rtc', to: id, e: mm.epoch || 0, ...o }),
    onStream: s => { if (!here()) return; mm.remote = s; remoteUI(); },
    onState: st => {
      if (!here()) return;
      if (st === 'connected') {
        if (!mm.connected) { mm.connected = true; capVideo(c); }
        mm.rtcFail = false; clearTimeout(mm.rtcT); clearTimeout(mm.dropT); mm.dropT = 0;
      } else if ((st === 'disconnected' || st === 'failed') && mm.connected) {
        mm.connected = false; // l'image est figée : on le montre
        // coupure réseau chez l'autre : sans retour au bout de 12 s, la Rencontre passe à quelqu'un d'autre
        if (c.mode === 'meet' && !mm.dropT) mm.dropT = setTimeout(() => { mm.dropT = 0; if (here() && !mm.connected) memberLeft(c, mm); }, 12000);
      }
      remoteUI(); netCallUI();
    },
  });
  if (!c.cam || !c.mic || c.trVoice || c.screen) c.room.send({ t: 'rtc', to: id, cam: c.cam || !!c.screen, mic: c.mic, tts: c.trVoice || undefined, scr: c.screen ? true : undefined });
  // toujours rien au bout de 5 s, 9 s, 14 s puis 20 s (un message de mise en relation perdu par les relais) : on relance ;
  // à 24 s, on refait la connexion à neuf (peerReset)
  const kick = n => { mm.retryT = setTimeout(() => { if (!here() || mm.connected) return; if (n < 4) { mm.peer?.kick(); kick(n + 1); } else peerReset(c, mm, true); }, [5000, 4000, 5000, 6000, 4000][n]); };
  kick(0);
  // au bout de 6 s, la mise en relation a commencé mais je n'ai trouvé aucun chemin réseau : ma connexion est coincée
  // (vu en test : elle ne s'en remet pas) ; on la refait à neuf tout de suite, sans attendre 24 s
  mm.stuckT = setTimeout(() => { if (here() && !mm.connected && mm.peer?.stuck) peerReset(c, mm, true); }, 6000);
  // pas d'image au bout de 26 s (après la connexion refaite) : réseau trop fermé ; la conversation traduite continue quand même
  mm.rtcT = setTimeout(() => { if (here() && !mm.connected) { mm.rtcFail = true; netCallUI(); remoteUI(); } }, 26000);
}
// À plusieurs, mon image part autant de fois qu'il y a d'autres personnes : on la rend plus légère.
function capVideo(c) {
  const n = c.ms.size, kb = n >= 4 ? 250 : n === 3 ? 350 : n === 2 ? 550 : 0;
  for (const mm of c.ms.values()) if (mm.connected) mm.peer?.cap(kb);
}
// Toujours rien au bout de 24 s : la connexion elle-même est coincée (vu en test : un côté ne trouvait plus aucun
// chemin réseau, même relancé). On la refait à neuf des deux côtés (deux fois au plus), avec un nouveau numéro.
function peerReset(c, mm, tell) {
  if (tell) {
    if ((mm.resets = (mm.resets || 0) + 1) > 2) return;
    mm.epoch = (mm.epoch || 0) + 1;
    c.room?.send({ t: 'rtc', to: mm.p.id, reset: true, e: mm.epoch });
  }
  closePeer(mm); startPeer(c, mm); remoteUI();
}
function closePeer(mm) { mm.peer?.close(); mm.peer = null; mm.remote = null; mm.connected = false; clearTimeout(mm.rtcT); clearTimeout(mm.dropT); clearTimeout(mm.retryT); clearTimeout(mm.stuckT); }
function closePeers(c) { for (const mm of c.ms.values()) closePeer(mm); c.ms.clear(); }
function memberLeft(c, mm, quiet = false) {
  const name = firstName(mm.p);
  if (c.mode === 'meet') { toast(t('mt.left', { name })); return meetNext(false); }
  closePeer(mm); c.ms.delete(mm.p.id);
  // un appel à deux (depuis une conversation) : l'autre raccroche, l'appel se termine ici aussi (avant : on restait seul,
  // « en attente », comme dans un salon). Retour à la conversation.
  if (c.dmUser && !c.ms.size) {
    if (!quiet) toast(t('cl.ended', { name }));
    const u = c.dmUser; endCall();
    if (location.hash.startsWith('#vc/')) location.hash = '#chat/' + u; else render();
    return;
  }
  if (!c.ms.size) { c.phase = 'wait'; syncListen(c); }
  if (!quiet) toast(t('rm.left', { name }));
  capVideo(c);
  drawCall();
}
function callListen(c) {
  if (!canHear() || c.listener) return;
  const L = c.listener = makeListener({
    lang: S.me.lang,
    stream: c.local?.getAudioTracks().length ? new MediaStream(c.local.getAudioTracks()) : null, // notre écoute reprend le micro de l'appel
    onPartial: txt => {
      if (CALL !== c || c.listener !== L) return;
      const now = Date.now();
      if (txt && c.srErr) { c.srErr = ''; $('.cerr')?.remove(); } // elle marche à nouveau
      if (txt) { c.srAt = now; c.mxFirst ||= M.stamp(); if (!c.uttFrom) { c.uttFrom = now; c.uttTicks = c.uttLoud = 0; } if (interrupts(txt)) { c.barge = now; speaker.stop(); } } else c.uttFrom = c.mxFirst = 0;
      c.myPart = txt; c.myPartAt = txt ? now : 0; subsUI();
      if (!overTalk(c)) callPart(c, txt);
    },
    onSteady: txt => { if (CALL === c && c.listener === L && !overTalk(c)) callPart(c, txt, true); },
    onFinal: txt => {
      if (CALL !== c || c.listener !== L) return;
      const now = Date.now(), echo = heardOver(c, c.uttFrom || now, now) || isEcho(txt, c.lastSpoken);
      c.srAt = now; c.uttFrom = 0; c.myPart = ''; c.myPartAt = 0; callPart(c, '');
      const f = c.mxFirst; c.mxFirst = 0;
      if (!echo) callSay(c, txt, false, f);
      subsUI();
    },
    onState: st => { if (st === 'listening') c.srSince = Date.now(); },
    persist: true,
    onError: code => {
      if (CALL !== c || c.listener !== L) return;
      const shared = !c.trVoice && c.local?.getAudioTracks().length;
      // Elle s'arrête sans cesse. Si elle a déjà marché pendant cet appel, ce n'est qu'un silence : elle continue
      // d'essayer. Sinon, le micro est sans doute pris par l'appel : on le rend à la reconnaissance vocale.
      if (code === 'restart') {
        if (c.srAt) return;
        if (shared && !c.keepVoice) return voiceByText(c);
        if (!c.srErr) { c.srErr = t('call.srFail'); c.text = true; drawCall(); }
        return;
      }
      if (code === 'audio-capture' && shared && !c.keepVoice) return voiceByText(c);
      const k = { 'not-allowed': 'rm.micDenied', 'service-not-allowed': 'rm.micDenied', 'audio-capture': 'call.srFail', restart: 'call.srFail', network: 'rm.netErr', 'language-not-supported': 'rm.langErr' }[code];
      if (k) { c.srErr = t(k); c.text = true; drawCall(); }
      if (code === 'not-allowed') micHelp();
    },
  });
  syncListen(c);
}
// Le micro n'écoute que quand quelqu'un d'autre est dans l'appel (comme dans la Rencontre) : en attendant seul,
// certains téléphones coupent la reconnaissance à chaque silence.
function syncListen(c) {
  const L = c.listener; if (!L) return;
  if (c.mic && c.ms.size > 0) { if (L.state === 'off') L.start(); }
  else if (L.state !== 'off') { L.stop(); c.myPart = ''; c.uttFrom = 0; }
}
// Sans écouteurs, mon micro entend aussi la voix des autres qui sort du haut-parleur, et la reconnaissance
// vocale l'écrirait comme si je l'avais dite. Une phrase qui commence en même temps que celle d'un autre et
// dure à peu près comme elle est son écho… ou deux personnes qui parlent en même temps. La preuve qui tranche :
// le micro de l'appel, lui, retire l'écho ; s'il n'a presque rien entendu pendant « ma » phrase, ce n'était pas
// moi. Sans cette preuve (iPhone, micro rendu à la reconnaissance), on envoie toujours : mieux vaut un écho
// qu'une vraie phrase perdue. (Avec « J'ai des écouteurs », rien n'est filtré.)
const echoGuard = c => !S.set.headset && !c.demo && c.ms.size > 0;
function overTalk(c) {
  if (!echoGuard(c) || !c.uttFrom) return false;
  return mates(c).some(m => m.talkOn && Math.abs(m.talkFrom - c.uttFrom) <= 2000);
}
function heardOver(c, from, to) {
  if (!echoGuard(c) || !c.meterT || (c.uttTicks || 0) < 4 || c.uttLoud / c.uttTicks >= 0.4) return false;
  return mates(c).some(m => {
    const ws = [...m.wins, ...(m.talkOn ? [[m.talkFrom, to]] : [])];
    if (!ws.some(([a]) => Math.abs(a - from) <= 2000)) return false; // j'ai commencé après lui : je lui réponds ou je le coupe
    const over = ws.reduce((s, [a, b]) => s + Math.max(0, Math.min(b + 400, to) - Math.max(a, from)), 0);
    return over >= (to - from) * 0.6;
  });
}
// Certains téléphones ne laissent pas l'appel vidéo et la reconnaissance vocale utiliser le micro en même temps :
// on le rend à la reconnaissance. Les autres n'entendent plus ma vraie voix, mais ma phrase traduite, lue à voix haute.
// Revenir à ma vraie voix (après un passage au texte décidé par l'appli) : un micro tout neuf pour l'appel ;
// l'appli ne repasse plus au texte toute seule pendant cet appel.
async function voiceBack(c) {
  if (CALL !== c || !c.trVoice || !c.autoText) return;
  let s;
  try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { return toast(t('rm.micErr')); }
  const tr = s.getAudioTracks()[0];
  if (CALL !== c || !tr) return stopStream(s);
  tr.enabled = c.mic;
  if (c.local) c.local.addTrack(tr); else c.local = s;
  c.trVoice = false; c.autoText = false; c.keepVoice = true;
  for (const mm of c.ms.values()) await mm.peer?.replace('audio', tr);
  sendCallState(c);
  c.listener?.stop(); c.listener = null; c.srErr = '';
  setTimeout(() => { if (CALL === c) { callListen(c); startMeter(c); drawCall(); } }, 300);
  toast(t('call.voiceBack'));
}
function voiceByText(c) {
  if (CALL !== c || c.trVoice || c.keepVoice) return;
  c.trVoice = true; c.autoText = true; // décidé par l'appli : on peut revenir à sa vraie voix (bouton dans la barre)
  stopMeter(c);
  for (const tr of c.local?.getAudioTracks() || []) { tr.stop(); c.local.removeTrack(tr); }
  for (const mm of c.ms.values()) mm.peer?.replace('audio', null);
  sendCallState(c);
  c.listener?.stop(); c.listener = null; c.srErr = '';
  toast(t('call.trVoice'));
  setTimeout(() => { if (CALL === c) { callListen(c); drawCall(); } }, 500);
}
// Mesure du micro de l'appel, 8 fois par seconde. Sert à deux choses : savoir si c'est bien moi qui parle (écho),
// et voir quand il entend quelqu'un parler (moi) alors que la reconnaissance vocale ne rend rien depuis 8 s :
// elle n'a pas accès au micro sur ce téléphone. (Pas sur iPhone : là, c'est l'appel qui perd le micro.)
function startMeter(c) {
  const tr = c.local?.getAudioTracks()[0];
  if (!tr || !c.ac || c.meterT || IOS || !canListen) return;
  try {
    const an = c.ac.createAnalyser(); an.fftSize = 1024;
    c.ac.createMediaStreamSource(new MediaStream([tr])).connect(an);
    const buf = new Float32Array(an.fftSize), loud = [];
    c.meterT = setInterval(() => {
      if (CALL !== c) return;
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const x of buf) s += x * x;
      const now = Date.now(), L = c.listener, isLoud = Math.sqrt(s / buf.length) > 0.02;
      if (c.uttFrom) { c.uttTicks++; if (isLoud) c.uttLoud++; } // pendant une de mes phrases : est-ce bien moi qui parle ?
      // seulement quand l'appel passe vraiment (avant, le son de quelqu'un qui attend, musique ou bruit, déclenchait le
      // passage au texte et coupait sa vraie voix pour tout l'appel), et pas si j'ai choisi de garder ma voix
      const fair = c.phase === 'live' && c.mic && !c.keepVoice && L?.state === 'listening' && !speaker.pending && mates(c).some(m => m.connected) && !mates(c).some(m => m.talkOn);
      loud.push(fair && isLoud); if (loud.length > 64) loud.shift();
      if (fair && now - (c.srSince || now) > 8000 && now - (c.srAt || 0) > 8000 && loud.filter(Boolean).length >= 28) voiceByText(c);
    }, 125);
  } catch { /* pas de mesure : tant pis */ }
}
function stopMeter(c) { clearInterval(c.meterT); c.meterT = 0; }
function callPart(c, txt, steady, typed) {
  if (!c.room) return;
  const now = Date.now();
  if (txt === c.partLast && !steady) return;
  if (txt && !steady && now - (c.partAt || 0) < 450) { clearTimeout(c.partTimer); c.partTimer = setTimeout(() => callPart(c, typed ? c.myType || '' : c.myPart || '', false, typed), 470); return; }
  clearTimeout(c.partTimer); c.partAt = now; c.partLast = txt;
  c.room.send({ t: 'part', lang: S.me.lang, text: txt.slice(-300), st: steady ? 1 : undefined, typed: typed || undefined });
}
// Pendant un appel aussi, ce qu'on tape se lit traduit chez l'autre avant même d'être envoyé.
function callType(v) {
  const c = CALL; if (!c?.room) return;
  const txt = v.replace(/\s+/g, ' ').trim();
  c.myType = txt;
  clearTimeout(c.typeIdle);
  if (txt) c.typeIdle = setTimeout(() => { if (CALL === c && c.myType) { c.partLast = null; callPart(c, '', false, true); } }, 10e3);
  callPart(c, txt, false, true);
}
function pushLine(c, l) {
  l.at ||= Date.now(); c.lines.push(l); if (c.lines.length > 40) c.lines.splice(0, 10);
  c.log?.push(l); if (c.log?.length > 600) c.log.splice(0, 100); // pour « Garder la conversation »
  subsUI();
}
function callSay(c, text, typed, first) {
  text = typed ? text.trim() : polish(text, S.me.lang); if (!text || !c.room) return;
  // sous ma phrase : sa traduction dans la langue d'une des autres personnes
  const tl = mates(c).map(m => m.p.lang).find(l => !sameLang(l, S.me.lang));
  const line = { id: rid(), me: true, text, lang: S.me.lang, tl };
  if (first) M.mark(line.id, 'first', { side: 'call-out', lang: S.me.lang, len: text.length }, first);
  M.mark(line.id, 'commit', { side: 'call-out', typed: typed ? 1 : undefined });
  pushLine(c, line);
  c.room.send({ t: 'say', id: line.id, lang: S.me.lang, text, typed: typed || undefined }).then(o => { if (o?.queued && CALL === c) { line.pend = true; subsUI(); } });
  M.finish(line.id, 'sent');
  if (tl) translate(text, S.me.lang, tl).then(out => { line.tr = out; subsUI(); }, () => {});
}
function callHear(c, mm, msg) {
  mm.partial = '';
  const same = sameLang(msg.lang, S.me.lang);
  const line = { id: msg.id, me: false, from: mm.p.id, name: mm.p.name, text: msg.text, lang: msg.lang, tr: same ? msg.text : undefined, recvAt: Date.now() };
  M.mark(msg.id, 'recv', { side: 'call-in', from: msg.lang, to: S.me.lang, len: msg.text.length });
  pushLine(c, line);
  const info = {};
  const trp = same ? Promise.resolve(msg.text) : translate(msg.text, msg.lang, S.me.lang, { info });
  const spoken = S.set.voice && (c.demo || msg.typed || !same || mm.tts);
  trp.then(out => { M.mark(msg.id, 'tx', { via: info.via || 'same' }); if (!spoken) M.finish(msg.id); line.tr = out; subsUI(); }, () => { M.finish(msg.id, 'txfail'); line.fail = true; subsUI(); });
  // même langue : on entend déjà la vraie voix ; sinon (ou démo, message écrit, ou téléphone dont la vraie
  // voix ne passe pas) on lit la traduction
  if (spoken) { c.turns.add(trp, line); trp.then(out => speaker.prefetch(out, S.me.lang, line.from || 'p'), () => {}); }
}
// Plus rien à lire : la vidéo de l'autre reprend sa voix et mon micro repart. C'est la dernière phrase de la file qui
// le rend, qu'elle ait été lue, sautée ou jamais traduite : sinon la vidéo restait à 20 % et le micro coupé.
async function callBack(c) {
  if (CALL !== c) return;
  $$('#remote video').forEach(v => { v.volume = 1; });
  await sleep(300);
  if (CALL === c && c.mic && !c.turns.queue && !speaker.pending) c.listener?.resume();
}
async function dub(c, line, text) {
  if (CALL !== c || !text || !S.set.voice) return;
  const t0 = Date.now();
  while (CALL === c && c.myPartAt && Date.now() - c.myPartAt < 1300 && Date.now() - t0 < 6000) await sleep(200);
  if (CALL !== c) return;
  const cu = catchUp(Date.now() - (line.recvAt || Date.now()), c.turns.queue, S.set.rate);
  if (cu.skip || (c.barge && line.recvAt < c.barge)) { M.finish(line.id, 'skip'); return; } // en retard, ou j'ai parlé depuis : reste écrit
  const pause = c.mic && c.listener && !S.set.headset;
  if (pause) c.listener.pause();
  $$('#remote video').forEach(v => { v.volume = 0.2; });
  line.speaking = true; subsUI();
  speaker.rate = cu.rate;
  M.mark(line.id, 'say');
  await speaker.say(text, S.me.lang, line.from || 'p', { onstart: () => M.mark(line.id, 'voice') });
  M.finish(line.id, 'end');
  c.lastSpoken = { text, at: Date.now() };
  line.speaking = false;
  if (CALL !== c) return;
  subsUI();
}

// Écran d'avant l'appel (appel privé, appel de démo) : un clic allume caméra, micro et son
function callScreen(kind, id) {
  const key = kind === 'demo' ? 'demo:' + id : 'vc:' + normRoom(id);
  if (CALL?.key === key) return drawCall();
  if (kind === 'vc' && AUTOCALL?.code === normRoom(id)) { const a = AUTOCALL; AUTOCALL = null; return startCall('vc', id, a); }
  const p = kind === 'demo' ? person(id) : null, code = normRoom(id);
  if (kind === 'vc' && isDoor(code)) {
    if (!roomSecret(code)) return knockScreen('vc', code);
    if (!S.rooms[code].v) { location.hash = '#room/' + code; return; }
  }
  shell({
    cls: 'roomv callpre', nav: false,
    head: `<header class="top night"><button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button><h1 class="tt">${esc(p ? t('call.with', { name: p.name.split(' ')[0] }) : t('call.private'))}</h1></header>`,
    body: `<section class="prejoin">
      ${p ? `<div class="who-list"><span class="who">${avatar(p, 64)}<b>${esc(p.name)}</b><span class="lc">${lc(p.lang)}</span></span></div><p class="hint">${esc(t('call.demoNote', { name: p.name.split(' ')[0] }))}</p>`
        : `<p>${esc(t('call.privHint'))}</p><b class="code" dir="ltr">${esc(fmtCode(code))}</b>${S.rooms[code]?.mine ? `<p class="hint">${esc(t('dr.mine'))}</p>` : ''}`}
      <div class="me-card">${avatar(meP(), 64)}<b>${esc(S.me.name)}</b><button class="chip" data-act="mylang">${icon('globe')} ${esc(LANG[S.me.lang].name)}</button></div>
      <p>${esc(t('rm.ready', { lang: ll(S.me.lang, true) }))}</p>
      ${canCall ? '' : `<p class="warn">${esc(t('mt.noCall'))}</p>`}
      <button class="btn big" data-act="callgo" data-kind="${kind}" data-id="${esc(id)}">${icon('video')} ${esc(t('call.start'))}</button>
      ${p ? '' : `<button class="btn soft" data-act="vcinvite" data-id="${esc(code)}">${icon('link')} ${esc(t('rm.invite'))}</button>`}
      <p class="hint">🎧 ${esc(t('rm.tip'))}</p>
    </section>`,
  });
}
async function startCall(kind, id, opts = {}) {
  endCall();
  cleanup.forEach(f => f()); cleanup = [];
  const c = newCall(kind, kind === 'vc' ? normRoom(id) : id);
  c.phase = kind === 'vc' ? 'wait' : 'connecting';
  if (opts.user) { c.dmUser = opts.user; c.dmCode = normRoom(id); }
  drawCall();
  await callMedia(c);
  if (CALL !== c) return;
  if (opts.audio && c.local) { // appel audio : la caméra reste coupée (on peut l'allumer pendant l'appel)
    c.cam = false; c.local.getVideoTracks().forEach(x => { x.enabled = false; });
    if (c.sendVideo) c.sendVideo.enabled = false;
  }
  localUI(); barUI(); if (c.err) drawCall();
  startMeter(c);
  if (kind === 'demo') startDemo(c, id);
  else { const s = roomSecret(id); if (s) joinCallRoom(c, s); else { endCall(); render(); } }
}
function endCall(keepHall = false) {
  const c = CALL; if (!c) return;
  CALL = null; awake();
  if (c.dmUser && !c.met) callNo(c.dmUser, c.dmCode), dmControl(c.dmUser, { kind: 'callno', code: c.dmCode }); // personne n'a répondu
  else if (c.dmUser) { const x = (S.threads[c.dmUser] || []).find(y => y.kind === 'call' && y.code === c.dmCode); if (x) { x.done = true; x.dur = Date.now() - (c.metAt || Date.now()); save(); } }
  clearTimeout(c.noShow); clearTimeout(c.veilT); clearInterval(c.searchT); clearTimeout(c.partTimer);
  closePeers(c); c.room?.leave(); c.listener?.stop(); speaker.stop(); speaker.preferCloud = false;
  stopMeter(c); vxAutoEnd(c); c.ac?.close().catch(() => {});
  c.fx?.stop(); stopStream(c.local); c.screen?.stop();
  if (c.mode === 'meet') { if (keepHall) HALL?.pause(); else closeHall(); }
}
addEventListener('pagehide', () => { if (CALL) CALL.room?.leave(); HALL?.close(); });

// Dessin de l'appel
function remoteHTML(c) {
  const p = mate(c)?.p;
  if (c.phase === 'search') {
    return `<div class="searching"><div class="radar"><i></i><i></i>${icon('globe')}</div><b>${esc(t('mt.searching'))}</b><small id="mcount"></small>
      <div class="nobody" id="mnobody" hidden><p>${esc(t(DEMO ? 'mt.nobody' : 'mt.nobodyReal'))}</p>${DEMO ? `<button class="btn" data-act="meetdemo">${esc(t('mt.tryDemo'))}</button>` : ''}</div></div>`;
  }
  if (c.phase === 'wait') {
    return `<div class="searching"><b>${esc(t('call.waiting'))}</b><b class="code">${esc(c.id.match(/.{1,3}/g).join('-'))}</b><button class="btn" data-act="vcinvite" data-id="${esc(c.id)}">${icon('share')} ${esc(t('rm.invite'))}</button></div>`;
  }
  if (c.phase === 'connecting' || !p) return `<div class="searching"><div class="radar"><i></i><i></i>${icon('video')}</div><b>${esc(t(c.mode === 'meet' && !c.demo ? 'mt.found' : 'call.connecting'))}</b></div>`;
  if (c.demo) return `<div class="fake" style="--c:${esc(p.color)}"><div class="fakeav">${avatar(p, 150)}<span class="ring"></span></div><small>${esc(t('call.simulated'))}</small></div>`;
  // une case par personne, chacune avec sa vidéo et son son
  const ms = mates(c);
  return `<div class="tiles n${ms.length}">${ms.map(m => `<div class="tile" data-id="${esc(m.p.id)}"><video autoplay playsinline></video>
      <div class="nocam">${avatar(m.p, ms.length > 1 ? 64 : 120)}<small class="nct">${esc(t('call.connecting'))}</small></div><span class="tname"></span></div>`).join('')}</div>
    <button class="chip dark tapsound" id="tapsound" data-act="sound" hidden>${icon('volume')} ${esc(t('call.tapSound'))}</button>
    <div class="veil" id="veil" ${c.veil ? '' : 'hidden'}><p>${esc(t('mt.veil'))}</p><button class="btn soft" data-act="unveil">${esc(t('mt.show'))}</button></div>`;
}
function whoHTML(c) {
  const ms = mates(c);
  if (ms.length > 1) return `<span><b>${esc(t('call.private'))}</b><small>${esc(t('call.people', { n: ms.length + 1 }))} · ${ms.map(m => lc(m.p.lang)).join(' ')}</small></span>`;
  const mm = ms[0], p = mm?.p;
  if (!p) return `<b>${esc(t(c.mode === 'meet' ? 'mt.title' : 'call.private'))}</b>`;
  return `${avatar(p, 30)}<span><b dir="auto">${esc(firstName(p))}</b><small>${flag(p.lang)} ${esc(t('pf.speaks', { lang: ll(p.lang, true) }))}</small></span>${mm.mic ? '' : icon('micoff', 'mut')}`;
}
const whoUI = () => { const el = $('#cwho'); if (el && CALL) el.innerHTML = whoHTML(CALL); };
function barHTML(c) {
  const meet = c.mode === 'meet';
  const b = (act, ic, label, cls = '', extra = '') => `<button class="cb ${cls}" data-act="${act}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${icon(ic)}</button>`;
  return b('cmic', c.mic ? 'mic' : 'micoff', t(c.mic ? 'call.micOff' : 'call.micOn'), c.mic ? '' : 'off', c.noMic && !canListen ? 'disabled' : '')
    + b('ccam', c.cam ? 'video' : 'camoff', t(c.cam ? 'call.camOff' : 'call.camOn'), c.cam ? '' : 'off', c.local ? '' : 'disabled')
    + b('cflip', 'flip', t('cam.flip'), '', c.local ? '' : 'disabled')
    + (canScreen && !meet && !c.demo ? b('cscreen', 'screen', t(c.screen ? 'call.screenStop' : 'call.screen'), c.screen ? 'on' : '') : '')
    + b('cfx', 'sparkle', t('call.effects'), c.panel === 'fx' ? 'on' : '', c.local ? '' : 'disabled')
    + b('ctext', 'keyboard', t('rm.type'), c.text ? 'on' : '')
    + b('cdub', S.set.voice ? 'volume' : 'mute', t(S.set.voice ? 'rm.voiceOn' : 'rm.voiceOff'), S.set.voice ? '' : 'off')
    + (meet ? `<button class="cb next" data-act="meetnext" ${c.phase === 'search' ? 'disabled' : ''}>${icon('next')}<span>${esc(t('mt.next'))}</span></button>`
      : `<button class="cb hang" data-act="callend" aria-label="${esc(t('call.hangup'))}" title="${esc(t('call.hangup'))}">${icon('hangup')}</button>`);
}
const barUI = () => { const el = $('#cbar'); if (el && CALL) el.innerHTML = barHTML(CALL); };
function panelHTML(c) {
  if (c.panel !== 'fx') return '';
  return `<div class="fxcolors">${fxColors(c.fx?.color || '')}</div><div class="fxfaces">${fxFaces(c.fx?.face || '')}</div>`;
}
function drawCall() {
  awake();
  const c = CALL; if (!c) return;
  const meet = c.mode === 'meet', live = c.phase === 'live';
  shell({
    cls: 'callv', nav: false,
    body: `<section class="call ph-${c.phase}${c.demo ? ' demo' : ''}" id="call">
      <div class="remote" id="remote">${remoteHTML(c)}</div>
      <div class="local ${c.cam ? '' : 'off'}" id="local"></div>
      <header class="ctop"><button class="ib" data-act="${meet ? 'meetstop' : 'callend'}" aria-label="${esc(t(meet ? 'mt.stop' : 'call.hangup'))}">${icon('back', 'flip')}</button>
        <div class="cwho" id="cwho">${whoHTML(c)}</div><span class="sp"></span>
        ${meet ? '' : `<button class="ib" data-act="keeptalk" data-k="call" aria-label="${esc(t('tk.keep'))}" title="${esc(t('tk.keep'))}">${icon('download')}</button>`}
        ${live && !c.demo ? `<button class="ib" data-act="callreport" aria-label="${esc(t('rp.report'))}" title="${esc(t('rp.report'))}">${icon('flag')}</button>` : ''}
        ${!meet && c.phase === 'wait' ? '' : !meet && !c.demo ? `<button class="ib" data-act="vcinvite" data-id="${esc(c.id)}" aria-label="${esc(t('rm.invite'))}">${icon('link')}</button>` : ''}</header>
      <p class="cnet" id="cnet" hidden></p>
      ${c.autoText && c.trVoice ? `<button class="realv" data-act="crealv">${icon('mic')}<span>${esc(t('call.realVoice'))}</span></button>` : ''}
      ${c.err || c.srErr ? `<p class="cerr">${esc(c.err || c.srErr)}</p>` : ''}
      <div class="subs" id="subs" aria-live="polite"></div>
      <div class="cpanel" id="cpanel" ${c.panel ? '' : 'hidden'}>${panelHTML(c)}</div>
      <form class="ctext" data-form="csay" ${c.text ? '' : 'hidden'}><input class="field" name="t" maxlength="500" placeholder="${esc(t('rm.type'))}" aria-label="${esc(t('rm.type'))}" autocomplete="off" dir="auto"><button class="ib accent" aria-label="${esc(t('g.send'))}">${icon('send', 'flip')}</button></form>
      <div class="cbar" id="cbar">${barHTML(c)}</div>
    </section>`,
  });
  localUI(); remoteUI(); subsUI(); netCallUI(); searchUI(); countUI();
}
function localUI() {
  const c = CALL, box = $('#local'); if (!c || !box) return;
  box.innerHTML = ''; box.hidden = !c.local;
  if (!c.local) return;
  let el;
  if (c.fx) el = c.fx.canvas;
  else { el = document.createElement('video'); el.muted = true; el.playsInline = true; el.autoplay = true; el.setAttribute('playsinline', ''); el.srcObject = c.local; el.play().catch(() => {}); }
  el.classList.toggle('mirror', c.facing === 'user');
  box.append(el);
  box.classList.toggle('off', !c.cam);
}
function remoteUI() {
  const c = CALL; if (!c) return;
  for (const mm of c.ms.values()) {
    const tile = $(`.tile[data-id="${CSS.escape(mm.p.id)}"]`); if (!tile) continue;
    const v = $('video', tile);
    if (mm.remote && v.srcObject !== mm.remote) { v.srcObject = mm.remote; playRemote(v); }
    $('.nocam', tile).hidden = !!mm.remote && mm.connected && mm.cam;
    $('.nct', tile).textContent = !mm.cam ? t('call.theirCamOff') : mm.rtcFail ? '' : t('call.connecting');
    $('.tname', tile).innerHTML = `<b dir="auto">${esc(firstName(mm.p))}</b>${mm.mic ? '' : icon('micoff', 'mut')}`;
    v.classList.toggle('blur', !!c.veil);
    tile.classList.toggle('scr', !!mm.scr); // un écran partagé : en entier, pas recadré
  }
  if (c.veil && mate(c)?.connected && c.autoUnveil) {
    c.autoUnveil = false;
    c.veilT = setTimeout(() => { if (CALL === c && c.veil) { c.veil = false; remoteUI(); } }, 2200);
  }
  const veil = $('#veil'); if (veil) veil.hidden = !c.veil;
}
// Son bloqué par le navigateur (iPhone, certains Android) : l'image démarre sans le son, et un bouton
// « Toucher pour le son » le rallume (n'importe quel toucher suffit).
function playRemote(v) {
  v.muted = false;
  v.play().catch(() => {
    v.muted = true; v.play().catch(() => {});
    const b = $('#tapsound'); if (b) b.hidden = false;
    addEventListener('pointerdown', unmuteRemote, { once: true, capture: true });
  });
}
function unmuteRemote() {
  $$('#remote video').forEach(x => { x.muted = false; x.play().catch(() => {}); });
  const b = $('#tapsound'); if (b) b.hidden = true;
}
function subsUI() {
  const c = CALL, el = $('#subs'); if (!c || !el) return;
  const many = c.ms.size > 1, who = id => many && c.ms.get(id) ? `<i class="sn" dir="auto">${esc(firstName(c.ms.get(id).p))}</i> ` : '';
  const rows = c.lines.slice(-3).map(l => l.me
    ? `<div class="sub me${l.pend ? ' wait' : ''}"><span dir="auto">${esc(l.text)}</span>${l.tr ? `<small dir="auto"><span class="lc">${lc(l.tl)}</span> ${esc(l.tr)}</small>` : ''}</div>`
    : `<div class="sub them${l.speaking ? ' speaking' : ''}"><b dir="auto" class="${l.tr === undefined ? 'pending' : ''}">${who(l.from)}${esc(l.tr ?? l.text)}</b>${S.set.orig && l.tr && l.tr !== l.text ? `<small dir="auto">${esc(l.text)}</small>` : ''}${l.fail ? `<small>${esc(t('rm.trFail'))}</small>` : ''}</div>`);
  liveGone('c:', id => !!c.ms.get(id)?.partial);
  for (const mm of mates(c).filter(m => m.partial).slice(0, 2)) {
    const l = liveTr('c:' + mm.p.id, mm.partial, mm.p.lang, subsUI);
    rows.push(l ? `<div class="sub them part live"><b dir="auto">${who(mm.p.id)}${esc(l)}</b><small dir="auto">${esc(mm.partial)}</small></div>`
      : `<div class="sub them part"><small dir="auto">${who(mm.p.id)}${esc(mm.partial)}</small> <em>${esc(t(mm.partialTy ? 'rm.writing' : 'rm.typing'))}</em></div>`);
  }
  if (c.myPart) rows.push(`<div class="sub me part"><span dir="auto">${esc(c.myPart)}</span></div>`);
  el.innerHTML = rows.join('');
}
function netCallUI() {
  const c = CALL, el = $('#cnet'); if (!c || !el) return;
  const msg = !bus.online && !c.demo ? t('rm.offline') : mates(c).some(m => m.rtcFail && !m.connected) ? t('call.rtcFail') : '';
  el.hidden = !msg; el.textContent = msg;
}
function searchUI() {
  const c = CALL; if (!c) return;
  const nb = $('#mnobody'); if (nb) nb.hidden = !(c.phase === 'search' && Date.now() - (c.searchAt || 0) > 12000);
  countUI();
}
async function ensureFx(c) {
  if (c.fx || !c.local) return c.fx;
  c.fx = new FxCam(c.local, { mirror: false, onFaceState: st => { if (st === 'loading') toast(t('cam.loadingFx')); if (st === 'failed') toast(t('cam.fxFail')); } });
  c.sendVideo = c.fx.captureStream(24).getVideoTracks()[0];
  c.sendVideo.enabled = c.cam;
  if (!c.screen) for (const mm of c.ms.values()) await mm.peer?.replace('video', c.sendVideo);
  localUI();
  return c.fx;
}
async function callFlip() {
  const c = CALL; if (!c?.local) return;
  const facing = c.facing === 'user' ? 'environment' : 'user';
  let s;
  try { s = await openCam({ facing, audio: false, hd: false }); } catch { return toast(t('cam.noFlip')); }
  if (CALL !== c) return stopStream(s);
  const old = c.local.getVideoTracks()[0], nv = s.getVideoTracks()[0];
  c.local.removeTrack(old); old.stop(); c.local.addTrack(nv); nv.enabled = c.cam;
  c.facing = facing;
  if (c.fx) c.fx.setStream(c.local, false);
  else { c.sendVideo = nv; if (!c.screen) for (const mm of c.ms.values()) await mm.peer?.replace('video', nv); }
  localUI();
}

/* ---------- Actions ---------- */
/* ---------- Signaler, bloquer ---------- */
// Multichat n'a pas de serveur à lui : un signalement est gardé sur cet appareil et la personne est
// bloquée ici (plus de publications, messages, voix ni appels d'elle ; la Rencontre ne la propose plus).
const REASONS = ['nudity', 'minor', 'harass', 'hate', 'violence', 'spam', 'other'];
function blockUser(id, name) {
  if (SID.test(id)) { HALL?.avoid(id, 24 * 3600e3); CALL?.room?.muted.add(id); return; } // une recherche de la Rencontre : évitée pour cette session, pas un compte
  S.blocked[id] = { name: String(name || id).slice(0, 40), ts: Date.now() }; save();
  R?.room.muted.add(id); CALL?.room?.muted.add(id);
  if (boardOn) fansSoon(); // mes stories « abonnés » repartent sans lui
}
function unblockUser(id) { delete S.blocked[id]; save(); R?.room.muted.delete(id); CALL?.room?.muted.delete(id); if (boardOn) fansSoon(); }
function userMenu(user) {
  const p = person(user), blocked = isBlocked(user);
  const s = sheet(`<div class="menu"><div class="mhead">${avatar(p, 40)}<b>${esc(p.name)}</b></div>
    ${S.threads[user]?.length || netTo(user) ? `<button data-a="ttl">${icon('timer')}<span>${esc(t('dz.title'))} · ${esc(ttlName(ttlOf('d:' + user)))}</span></button>` : ''}
    ${S.threads[user]?.length ? `<button data-a="cpin">${icon('pin')}<span>${esc(t(S.cpin[user] ? 'cp.out' : 'cp.in'))}</span></button>` : ''}
    ${S.threads[user]?.length || netTo(user) ? `<button data-a="wall">${icon('image')}<span>${esc(t('wp.title'))}</span></button>` : ''}
    ${S.threads[user]?.length ? `<button data-a="arch">${icon('archive')}<span>${esc(t(S.arch[user] ? 'ar.out' : 'ar.in'))}</span></button><button data-a="xp">${icon('exportf')}<span>${esc(t('xp.title'))}</span></button>` : ''}
    <button data-a="report">${icon('flag')}<span>${esc(t('rp.report'))}</span></button>
    <button data-a="block" class="danger">${icon('block')}<span>${esc(t(blocked ? 'rp.unblock' : 'rp.block'))}</span></button>
    <button data-a="close">${icon('close')}<span>${esc(t('g.cancel'))}</span></button></div>`);
  s.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'close') return closeSheet();
    if (a === 'ttl') return ttlSheet('d:' + user);
    if (a === 'arch') { closeSheet(); archToggle('d:' + user); return; }
    if (a === 'cpin') { closeSheet(); cpinToggle('d:' + user); return; }
    if (a === 'wall') return wallSheet('d:' + user);
    if (a === 'xp') { closeSheet(); return exportChat('d:' + user); }
    if (a === 'report') return reportSheet({ id: user, user, uid: uidOf(user), name: p.name, where: 'profile', onDone: () => render() });
    if (blocked) { unblockUser(user); closeSheet(); toast(t('rp.unblocked', { name: p.name })); return render(); }
    if (!await ask(t('rp.blockQ', { name: p.name }), t('rp.block'))) return;
    blockUser(user, p.name); toast(t('rp.blocked', { name: p.name })); render();
  });
}
function reportSheet({ id, user, uid, post, name, where, onDone = () => {}, onCancel = () => {} }) {
  let sent = false;
  const s = sheet(`<form class="report">
    <h3>${icon('flag')} ${esc(t('rp.title', { name }))}</h3>
    <p class="hint">${esc(t('rp.why'))}</p>
    <div class="reasons" role="radiogroup">${REASONS.map(r => `<label><input type="radio" name="r" value="${r}" required><span>${esc(t('rp.r_' + r))}</span></label>`).join('')}</div>
    <textarea class="field" name="d" maxlength="500" rows="2" placeholder="${esc(t('rp.details'))}" aria-label="${esc(t('rp.details'))}" dir="auto"></textarea>
    <label class="tog"><span><b>${esc(t('rp.alsoBlock', { name }))}</b></span><input type="checkbox" name="b" checked><i></i></label>
    <p class="hint small">${esc(t('rp.localNote'))}</p>
    <button class="btn danger big">${esc(t('rp.send'))}</button>
  </form>`, { onClose: () => { if (!sent) onCancel(); } });
  $('form', s).addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, reason = f.r.value; if (!reason) return;
    sent = true;
    S.reports = [{ id, name, where, reason, details: f.d.value.trim(), ts: Date.now() }, ...(S.reports || [])].slice(0, 50);
    reportSend({ reason, details: f.d.value.trim(), user, uid, post, where });
    if (f.b.checked) blockUser(id, name); else save();
    closeSheet(); toast(t('rp.thanks'));
    onDone(f.b.checked);
  });
}
function callReport() {
  const c = CALL; if (!c || c.demo || !c.ms.size) return;
  const ms = mates(c);
  if (ms.length === 1) return reportMate(c, ms[0]);
  // à plusieurs : d'abord, qui ?
  const s = sheet(`<div class="menu"><div class="mhead"><b>${esc(t('call.whoReport'))}</b></div>
    ${ms.map(m => `<button data-id="${esc(m.p.id)}">${avatar(m.p, 32)}<span dir="auto">${esc(m.p.name)}</span></button>`).join('')}
    <button data-a="close">${icon('close')}<span>${esc(t('g.cancel'))}</span></button></div>`);
  s.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'close') return closeSheet();
    const mm = c.ms.get(b.dataset.id);
    if (mm && CALL === c) reportMate(c, mm); else closeSheet();
  });
}
function reportMate(c, mm) {
  const p = mm.p, veil = c.veil;
  clearTimeout(c.veilT); c.autoUnveil = false;
  c.veil = true; remoteUI(); // on ne voit plus l'image pendant le signalement
  reportSheet({
    id: p.id, user: p.user, uid: p.id, name: p.name, where: c.mode,
    onCancel: () => { if (CALL === c) { c.veil = veil; remoteUI(); } },
    onDone: blocked => {
      if (CALL !== c) return;
      if (c.mode === 'meet') return meetNext(true);
      c.veil = veil;
      if (!blocked || !c.ms.has(p.id)) return remoteUI();
      if (c.ms.size === 1) { endCall(); location.hash = '#live'; return; }
      c.room?.send({ t: 'rtc', to: p.id, end: true }); // je raccroche avec elle seulement : les autres restent
      memberLeft(c, mm, true);
    },
  });
}
function sendCallState(c) {
  if (c.demo) return;
  for (const mm of c.ms.values()) c.room?.send({ t: 'rtc', to: mm.p.id, cam: c.cam || !!c.screen, mic: c.mic, tts: c.trVoice || undefined, scr: !!c.screen });
}

let lastTap = { id: null, at: 0 };
// Une petite vibration sous le doigt (téléphones Android ; ailleurs, rien)
function buzz(ms = 8) { try { navigator.userActivation?.hasBeenActive !== false && navigator.vibrate?.(ms); } catch {} }
function toggleLike(id, on) {
  const was = !!S.likes[id];
  S.likes[id] = on === undefined ? !S.likes[id] : on; if (!S.likes[id]) delete S.likes[id];
  if (was !== !!S.likes[id]) learnFrom(findPost(id), S.likes[id] ? TW.like : -TW.like); // mon « j'aime » : ce qui compte le plus
  if (S.likes[id] && on === undefined) buzz();
  justLiked = S.likes[id] ? id : null;
  save(); refreshPost(id); justLiked = null;
  board.like(id, !!S.likes[id]);
}
const ACT = {
  'close-sheet': () => closeSheet(),
  back: () => { if (trail.length > 1) history.back(); else location.hash = R || /^#(room|demo)/.test(location.hash) ? '#live' : '#home'; },
  'ob-next': () => {
    OB.step = 2; applyLang(OB.lang);
    onboarding();
  },
  'ob-prev': () => { OB.step = 2; onboarding(); },
  'ob-restore': () => { const f = $('form[data-form=ob]'); if (f) { OB.name = f.name.value; OB.user = f.user.value; } OB.step = 3; onboarding(); scrollTo(0, 0); $('.rcw')?.focus(); },
  words: () => seedSheet(false),
  goadmin: () => { location.hash = '#admin'; },
  adcode: async () => {
    const k = await seedLoad();
    if (!k) return sheet(`<h3>${esc(t('ad.code'))}</h3><p>${esc(t('ad.codeOld'))}</p>`);
    const code = adminCode(S.me.user, { ...k, uid: S.me.id }); // l'identifiant du compte (d'avant la v39, ou certifié)
    sheet(`<h3>${esc(t('ad.code'))}</h3><p>${esc(t('ad.codeX'))}</p><textarea class="field dbgt" readonly rows="5" dir="ltr" aria-label="${esc(t('ad.code'))}">${esc(code)}</textarea><button class="btn" data-act="adcopy">${esc(t('g.copy'))}</button>`);
  },
  adcopy: async () => { const v = $('.dbgt')?.value; if (!v) return; try { await navigator.clipboard.writeText(v); toast(t('st.dbgCopied')); } catch { $('.dbgt').select(); } },
  postmore: el => {
    const p = findPost(el.dataset.id); if (!p) return;
    const a = person(p.by), adm = !!ADM_ME() && !PEOPLE[p.by];
    const s = sheet(`<div class="menu"><div class="mhead">${avatar(a, 40)}<b>${esc(a.name)}</b></div>
      <button data-a="report">${icon('flag')}<span>${esc(t('rp.post'))}</span></button>
      ${adm ? `<button data-a="del" class="danger">${icon('trash')}<span>${esc(t('ad.delPost'))}</span></button><button data-a="ban" class="danger">${icon('block')}<span>${esc(t('ad.banUser', { u: p.by }))}</span></button>` : ''}
      <button data-a="close">${icon('close')}<span>${esc(t('g.cancel'))}</span></button></div>`);
    s.addEventListener('click', e => {
      const b = e.target.closest('[data-a]')?.dataset.a; if (!b) return;
      if (b === 'close') return closeSheet();
      if (b === 'report') return reportSheet({ id: p.by, user: p.by, uid: p.uid || uidOf(p.by), post: p.id, name: a.name, where: 'post', onDone: () => render() });
      closeSheet();
      if (b === 'del') return adDelPost(p.id, p.by);
      if (b === 'ban') return adBanUser(p.uid || uidOf(p.by), p.by);
    });
  },
  aduser: el => adBanUser(el.dataset.uid, el.dataset.u),
  adpost: el => adDelPost(el.dataset.id, el.dataset.u),
  adunuser: async el => { if (await banPublish(b => { delete b.users[el.dataset.k]; })) toast(t('ad.unbanned', { u: el.dataset.u })); render(); },
  adunpost: async el => { if (await banPublish(b => { delete b.posts[el.dataset.id]; })) toast(t('ad.restored')); render(); },
  addone: el => { const r = (S.adminRep || []).find(x => x.id === el.dataset.rid); if (r) { r.done = true; save(); } render(); },
  adrevoke: async el => { if (!await ask(t('ad.revokeQ', { u: el.dataset.u }), t('ad.revoke'))) return; if (await banPublish(b => { b.revoke[el.dataset.uid] = Date.now(); })) toast(t('ad.revoked')); render(); },
  rcshow: el => { $('.seedw')?.classList.remove('hide'); el.remove(); },
  rcdone: () => closeSheet(),
  rccopy: async () => { const s = await mySeed(); if (!s) return; try { await navigator.clipboard.writeText((await toWords(s)).join(' ')); toast(t('rc.copied')); } catch { /* rien */ } },
  'ob-lang': () => { const f = $('form[data-form=ob]'); if (f) { OB.name = f.name.value; OB.user = f.user.value; } OB.step = 1; onboarding(); scrollTo(0, 0); },
  'ob-color': el => { OB.color = el.dataset.c; const f = $('form[data-form=ob]'); OB.name = f.name.value; OB.user = f.user.value; onboarding(); },
  'ed-color': el => { EDIT.color = el.dataset.c; keepEdit(); editProfile(); },
  'ed-lang': () => langSheet(EDIT.lang, code => { EDIT.lang = code; keepEdit(); editProfile(); }),
  mylang: () => langSheet(S.me.lang, code => setMyLang(code)),
  dmcall: el => dmCall(el.dataset.u, el.dataset.v === '1'),
  gcall: el => gCall(el.dataset.g, el.dataset.v === '1'),
  gjoin: el => joinGroupCall(el.dataset.code, el.dataset.v === '1'),
  gpoll: el => gPollSheet(el.dataset.g),
  gvote: el => gVote(el.dataset.g, el.dataset.p, +el.dataset.o),
  joincall: el => joinDmCall(el.dataset.u, el.dataset.code, el.dataset.v === '1'),
  ringyes: () => { const r = RING; if (!r) return; ringStop(); notifAsk(); if (r.gid) joinGroupCall(r.code, r.video); else joinDmCall(r.user, r.code, r.video); },
  ringno: () => { const r = RING; if (!r) return; ringStop(); if (r.gid) return; callNo(r.user, r.code); dmControl(r.user, { kind: 'callno', code: r.code }); },
  wreview: () => reviewSheet(),
  wsay: el => { const w = S.words[+el.dataset.i]; if (w) speaker.say(w.w, w.lang, null, { cloud: PHONE }).catch(() => {}); },
  wdel: el => { S.words.splice(+el.dataset.i, 1); save(); wordsScreen(); },
  newgrp: () => newGroupSheet(),
  ginfo: el => groupInfo(el.dataset.g),
  ffmic: el => ffMic(+el.dataset.side),
  ffswap: () => { ffStop(); for (const k of ['langs', 'out', 'said']) FF[k].reverse(); S.faceOther = FF.langs[0]; save(); faceScreen(); },
  ffsound: () => { FF.sound = !FF.sound; if (!FF.sound) speaker.stop(); faceScreen(); },
  fflang: el => { const sd = +el.dataset.side; langSheet(FF.langs[sd], code => { ffStop(); FF.langs[sd] = code; if (!sd) { S.faceOther = code; save(); } faceScreen(); }); },
  lflip: el => { const i = $('#limg'); if (!i) return; const tr = i.src === el.dataset.t; i.src = tr ? el.dataset.o : el.dataset.t; el.textContent = t(tr ? 'ln.tr' : 'ln.orig'); i.parentElement.classList.toggle('on', !tr); },
  lcopy: async () => { try { await navigator.clipboard.writeText((LENS?.out || []).join('\n')); toast(t('mm.copied')); } catch { toast('✕'); } },
  lsay: () => { if (LENS?.out) speaker.say(LENS.out.join('. '), S.me.lang, null, { cloud: PHONE }).catch(() => {}); },
  story: el => openStory(el.dataset.g, el.closest('.st') || el),
  hlopen: el => openStory(el.dataset.g, el, hlGroups(el.dataset.u)),
  storyadd: () => storyAdd(),
  storyaddcf: () => storyAdd(true),
  closefriends: () => closeFriends(() => { if (closeTo().length) storyAdd(true); }),
  like: el => toggleLike(el.dataset.id),
  dbl: (el, e) => {
    const now = Date.now(), id = el.dataset.id;
    if (lastTap.id === id && now - lastTap.at < 360) {
      lastTap = {};
      if (!S.likes[id]) toggleLike(id, true);
      buzz(12);
      const box = $('#post-' + CSS.escape(id) + ' .pimg');
      if (box) { // le cœur jaillit sous le doigt, un peu penché, puis s'envole
        const r = box.getBoundingClientRect(), at = e?.clientX || e?.clientY;
        box.style.setProperty('--bx', (at ? e.clientX - r.left : r.width / 2) + 'px');
        box.style.setProperty('--by', (at ? e.clientY - r.top : r.height / 2) + 'px');
        box.style.setProperty('--rot', (Math.random() * 34 - 17).toFixed(1) + 'deg');
        box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
        clearTimeout(box._pop); box._pop = setTimeout(() => box.classList.remove('pop'), 950);
      }
    } else lastTap = { id, at: now };
  },
  save: el => savePost(el.dataset.id),
  savedgone: el => { const id = el.dataset.id; ask(t('sv.goneX'), t('sv.remove')).then(y => { if (!y) return; delete S.saved[id]; save(); render(); }); },
  comments: el => commentsSheet(el.dataset.id),
  sharepost: async el => {
    // le lien mène à la publication (sauf une publication restée sur cet appareil, que les autres ne peuvent pas ouvrir)
    const p = findPost(el.dataset.id), url = location.origin + location.pathname + (p && !p.local ? '#post/' + p.id : '');
    try { if (navigator.share) return await navigator.share({ title: 'Multichat', text: p?.text || 'Multichat', url }); } catch { return; }
    try { await navigator.clipboard.writeText(url); toast(t('feed.copied')); } catch { /* rien */ }
  },
  postmenu: el => {
    const id = el.dataset.id, on = myPins().includes(id), p = MY.find(x => x.id === id);
    const s = sheet(`<div class="menu">
      ${p && !p.local ? `<button data-a="pin">${icon('pin')}<span>${esc(t(on ? 'pn.unpin' : 'pn.pin'))}</span></button>` : ''}
      <button data-a="del" class="danger">${icon('trash')}<span>${esc(t('feed.delete'))}</span></button>
      <button data-a="close">${icon('close')}<span>${esc(t('g.cancel'))}</span></button></div>`);
    s.addEventListener('click', e => {
      const b = e.target.closest('[data-a]')?.dataset.a; if (!b) return;
      closeSheet();
      if (b === 'pin') return pinPost(id);
      if (b === 'del') return delPost(id);
    });
  },

  // Traduire ↔ Voir l'original (conversations) : tout ce qui se traduit dans ce message (texte, question et réponses d'un sondage)
  rxt: el => { const x = msgCtx(el.closest('.dm')); if (x?.m) react(x, el.dataset.e); },
  rpx: () => { REPLY = null; $('.rpbar')?.remove(); $('.dmf input[name=m]')?.focus(); },
  rpgo: el => { const id = el.dataset.r, d = id && $(`#dms .dm[data-id="${CSS.escape(id)}"]`); if (d) flashMsg(d); },
  csearch: el => searchSheet(el.dataset.g ? 'g' : 'd', el.dataset.g || el.dataset.u),
  pingo: el => goMsg(el.dataset.r),
  stars: () => starsSheet(),
  vopen: el => onceOpen(el.dataset.u, +el.dataset.i),
  schlist: el => schedList(el.dataset.k),
  attach: el => attachSheet({ user: el.dataset.u, gid: el.dataset.g }),
  vtrans: el => vtrans(el),
  fdl: el => fileSave(el.dataset.mid, el.dataset.fn),
  lockset: () => lockSheet(),
  gjask: el => gjAsk(el.dataset.g, el.dataset.c, el.dataset.u),
  cscreen: () => CALL && screenShare(CALL),
  trm: async el => {
    const key = el.dataset.k, box = el.closest('.dm') || el.parentElement, lab = $('span', el);
    const parts = [...box.querySelectorAll('[data-trt]')].map(s => [s, TRT.get(s.dataset.trt)]).filter(x => x[1]);
    const show = on => {
      for (const [s, q] of parts) { const v = on ? TRC.get(trKey(q.text, q.lang)) || q.text : q.text; if (q.links) s.innerHTML = richHtml(v, v === q.text ? null : tagsOf(q.text)); else s.textContent = v; }
      lab.textContent = t(on ? 'tr.orig' : 'tr.do');
    };
    if (TRON.has(key)) { TRON.delete(key); return show(false); }
    if (el.dataset.busy || !parts.length) return;
    el.dataset.busy = '1'; lab.textContent = t('feed.translating');
    try {
      await Promise.all(parts.map(async ([, q]) => { const k = trKey(q.text, q.lang); if (!TRC.has(k)) TRC.set(k, await translate(q.text, q.lang, S.me.lang)); }));
      TRON.add(key); if (el.isConnected) show(true);
    } catch { toast(t('rm.trFail')); if (el.isConnected) lab.textContent = t('tr.do'); }
    delete el.dataset.busy;
  },
  trflip: el => {
    const id = el.dataset.for, span = $(`[data-tr="${id}"]`), q = TRQ.get(id);
    if (!span || !q || span.classList.contains('pending')) return;
    const orig = span.dataset.state !== 'orig';
    span.dataset.state = orig ? 'orig' : 'tr';
    const v = orig ? q.text : (TRC.get(trKey(q.text, q.lang)) || q.text);
    if (span.dataset.ml) span.innerHTML = richHtml(v, v === q.text ? null : tagsOf(q.text)); else span.textContent = v;
    $('span', el).textContent = orig ? t('feed.seeTr') : trNote(q.lang);
  },
  // suivre : un vrai compte le sait (publié dans l'espace partagé) et ses stories « abonnés » s'ouvrent pour moi
  follow: el => {
    const u = el.dataset.u, on = !S.follows[u];
    if (on) S.follows[u] = true; else delete S.follows[u];
    save();
    const uid = !PEOPLE[u] && uidOf(u);
    if (uid) openBoard().then(() => board.followUser(uid, on)).catch(() => {});
    toast(t(on ? 'fo.followed' : 'fo.unfollowed', { name: person(u).name.split(' ')[0] }));
    render();
  },
  // sondage : oui / non → merci, et la publication suivante ; « Changer mon vote » → de nouveau la question
  poll: el => {
    const id = el.dataset.id, v = +el.dataset.v, card = el.closest('.poll');
    S.poll ||= {};
    if (v) S.poll[id] = v; else delete S.poll[id];
    save();
    if (!card) return;
    const p = findPost(id); if (!p) return;
    const nc = document.createRange().createContextualFragment(pollHTML(p)).firstElementChild;
    card.replaceWith(nc);
    if (v) { let n = nc.nextElementSibling; while (n && !n.classList.contains('post')) n = n.nextElementSibling; (n || nc).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
    else $('[data-v="1"]', nc)?.focus();
  },
  dbgsheet: () => {
    sheet(`<h3>${esc(t('st.dbg'))}</h3><p class="hint">${esc(t('st.dbgX'))}</p><textarea class="field dbgt" readonly rows="10" dir="ltr" aria-label="${esc(t('st.dbg'))}">${esc(dbgReport())}</textarea><button class="btn" data-act="dbgcopy">${esc(t('g.copy'))}</button>`);
  },
  dbgcopy: async () => {
    try { await navigator.clipboard.writeText(dbgReport()); toast(t('st.dbgCopied')); }
    catch { const a = $('.dbgt'); a?.focus(); a?.select(); }
  },
  tastereset: async () => {
    if (!await ask(t('st.tasteQ'), t('g.yes'))) return;
    S.taste = newTaste(); S.seenP = {}; S.poll = {}; DWOK.clear(); DWSKIP.clear(); save();
    closeSheet(); toast(t('st.tasteDone'));
    if (location.hash === '#settings') render();
  },
  filter: el => {
    const cr = CR, id = el.dataset.f; if (!cr) return;
    cr.grade = id; cr.gimg = ''; cr.text = $('#cap')?.value; cr.place = $('#place')?.value;
    cr.gp = id ? gradeImage(cr.img, id, 0, 0.9).then(u => { if (CR === cr && cr.grade === id && u) { cr.gimg = u; const im = $('.crimg img'); if (im) im.src = u; } }, () => {}) : null;
    create();
  },
  // « Brouillon » : la publication est gardée pour plus tard, on la retrouve dans la liste
  crdraft: async () => {
    const cr = CR; if (!cr?.img) return;
    cr.text = $('#cap')?.value ?? cr.text; cr.place = $('#place')?.value ?? cr.place;
    if (!await draftSave(cr)) return;
    CR = null; toast(t('dr.saved')); location.hash = '#drafts';
  },
  // retour depuis la création : si une photo ou une vidéo est en cours, on demande quoi en faire
  crback: () => {
    if (!CR?.img) return ACT.back();
    const cr = CR; cr.text = $('#cap')?.value ?? cr.text; cr.place = $('#place')?.value ?? cr.place;
    const el = sheet(`<h3>${esc(t('dr.keepQ'))}</h3><p class="ask">${esc(t('dr.keepHint'))}</p>
      <div class="stack"><button class="btn big" data-a="keep">${icon('draft')} ${esc(t('dr.keep'))}</button><button class="btn danger soft" data-a="drop">${icon('trash')} ${esc(t('dr.drop'))}</button><button class="btn ghost" data-a="stay">${esc(t('dr.stay'))}</button></div>`);
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-a]'); if (!b || CR !== cr) return;
      if (b.dataset.a === 'stay') return closeSheet();
      if (b.dataset.a === 'keep' && !await draftSave(cr)) return; // pas de place : on reste, pour pouvoir choisir « Supprimer »
      if (b.dataset.a === 'drop' && cr.draft) { await drafts.del(cr.draft).catch(() => {}); drRefresh(); }
      CR = null; closeSheet();
      if (b.dataset.a === 'keep') toast(t('dr.saved'));
      ACT.back();
    });
  },
  draftopen: async el => {
    const cr = await drafts.open(el.dataset.id).catch(() => null);
    if (!cr) { toast(t('dr.gone')); await drafts.del(el.dataset.id).catch(() => {}); drRefresh(); if (location.hash === '#drafts') draftsPage(); return; }
    CR = cr; location.hash = '#create';
  },
  draftdel: async el => {
    if (!await ask(t('dr.delQ'), t('dr.delYes'))) return;
    await drafts.del(el.dataset.id).catch(() => {});
    if (location.hash === '#drafts') draftsPage();
    drRefresh();
  },
  publish: async () => {
    if (!CR?.img) return;
    const cr = CR;
    if (cr.auto?.busy) { // ce que je dis n'est pas encore écrit : la vidéo part juste après
      if (cr.waiting) return;
      cr.waiting = true; toast(t('cr.autoWait'));
      await cr.auto.p;
      cr.waiting = false;
      if (CR !== cr || !$('#cap')) return;
    }
    const text = $('#cap').value.trim(), place = $('#place').value.trim();
    if (cr.grade && !cr.gimg && cr.gp) await cr.gp; // le rendu choisi finit de s'appliquer à la photo
    if (CR !== cr || !$('#cap')) return;
    const p = { id: board.newId('m'), mine: true, by: S.me.user, img: CR.gimg || CR.img, w: CR.w, h: CR.h, filter: '', text, place, lang: S.me.lang, ts: Date.now(), likes: 0, comments: [] };
    if (CR.video) p.video = CR.video;
    if (CR.video && CR.said?.length) p.speech = CR.said;
    const sh = await shareable(p).catch(() => null);
    if (!sh) p.local = true; // trop lourde pour l'espace partagé : seulement sur cet appareil
    try { await idb.put(p); } catch { /* reste en mémoire */ }
    MY.unshift(p); CR = null;
    if (cr.draft) drafts.del(cr.draft).then(drRefresh, () => {});
    location.hash = '#home';
    if (!sh) return toast(t('cr.local'));
    toast(t('cr.done'));
    await openBoard();
    // ce que montre la publication (js/see.js), sur cet appareil, avant qu'elle parte ; si c'est long (le premier
    // téléchargement de l'outil), elle part sans, et son empreinte suit dès qu'elle est prête (l'en-tête seul)
    if (S.set.see !== false && canSee && !saveData()) {
      const job = seePost(p).catch(() => '');
      const e = await Promise.race([job, sleep(20000).then(() => '')]);
      const keep = e => { p.emb = e; sh.emb = e; EMBC.delete(p.id); idb.put(p).catch(() => {}); };
      if (e) keep(e);
      else job.then(e => { if (!e) return; keep(e); board.putHead(sh).catch(() => {}); });
    }
    if (!await board.put(sh).catch(() => false)) toast(t('cr.later')); // partira dès que le réseau revient
  },
  myvoice: () => voiceSheet(),
  vxgo: () => vxStart(),
  vxstop: () => { if (VX?.m) vxFinish(VX); },
  vxhear: () => vxHear(),
  vxok: () => { const v = VX; if (!v?.res) return; setMyVf(v.res); VX = null; closeSheet(); toast(t('vx.saved')); if (/^#(settings|live)$/.test(location.hash)) render(); },
  testvoice: () => { speaker.unlock(); speaker.rate = S.set.rate; speaker.stop(); speaker.say(t('st.testText'), S.me.lang, 'test', { cloud: PHONE }); },
  install: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; render(); },
  reset: async () => {
    if (!await ask(t('st.resetQ'), t('g.yes'))) return;
    // mes publications partent aussi de l'espace partagé (effacements signés), puis ma fiche (le temps qu'ils partent : 5 s au plus)
    if (boardOn) {
      const jobs = [...MY.filter(p => !p.local).map(p => board.drop(p.id, chunksOf(mediaSize(p)))), ...(S.stories || []).map(st => board.dropStory(st.id, st.n || 1, undefined, st.an || 0))];
      await Promise.race([Promise.allSettled(jobs).then(() => board.forget()), sleep(5000)]).catch(() => {});
    }
    await sleep(800);
    try { localStorage.clear(); await idb.clear(); } catch { /* rien */ }
    try { await draftDb.clear(); } catch { /* rien */ }
    try { await keyDb.clear(); } catch { /* rien */ } // nouvelle identité : la clé des messages privés part aussi
    location.hash = ''; location.reload();
  },
  newroom: () => { location.hash = '#room/' + newPrivate(false); },
  knock: el => knockGo(el.dataset.kind, el.dataset.code),
  knockstop: () => knockStop(),
  knockyes: el => knockAnswer(el, true),
  knockno: el => knockAnswer(el, false),
  newposts: () => { $('.newposts')?.remove(); render(); },
  pjmode: el => { S.set.mode = el.dataset.v; save(); render(); },
  enter: el => enterRoom(el.dataset.kind, el.dataset.id),
  mode: el => {
    if (!R?.listener) return;
    S.set.mode = el.dataset.v; save();
    R.holding = false;
    if (S.set.mode === 'hands') { R.micOn = true; R.listener.start(); } else { R.micOn = false; R.listener.stop(); }
    drawRoom();
  },
  kbd: () => { if (!R) return; R.kbd = !R.kbd; drawRoom(); if (R.kbd) $('.kbdf input')?.focus(); },
  voice: () => { S.set.voice = !S.set.voice; save(); if (!S.set.voice) speaker.stop(); drawRoom(); },
  invite: el => invite(el.dataset.h || undefined), // avant d'entrer dans le salon aussi
  dismiss: () => { if (R) { R.err = ''; $('.rerr')?.remove(); } },
  replay: el => {
    const m = R?.msgs.find(x => x.id === el.dataset.mid); if (!m) return;
    speaker.unlock(); speaker.say(m.tr || m.text, S.me.lang, m.p.id);
  },
  hear: el => {
    const m = R?.msgs.find(x => x.id === el.dataset.mid), o = m?.others[+el.dataset.i]; if (!o) return;
    speaker.unlock(); speaker.say(o.text, o.lang, m.p.id);
  },
  person: el => {
    if (!R) return;
    const p = R.room.people.get(el.dataset.id); if (!p) return;
    const muted = R.room.muted.has(p.id);
    const s = sheet(`<div class="pcard">${avatar(p, 72)}<b>${esc(p.name)}</b><span class="speaks">${icon('globe')} ${esc(t('pf.speaks', { lang: ll(p.lang, true) }))}</span>
      <button class="btn ${muted ? '' : 'soft'}" data-a="mute">${icon(muted ? 'volume' : 'mute')} ${esc(t(muted ? 'rm.unmute' : 'rm.mute'))}</button>
      <button class="btn ghost danger" data-a="report">${icon('flag')} ${esc(t('rp.report'))}</button></div>`);
    $('[data-a=mute]', s).addEventListener('click', () => { if (muted) R.room.muted.delete(p.id); else R.room.muted.add(p.id); closeSheet(); peopleUI(); });
    $('[data-a=report]', s).addEventListener('click', () => reportSheet({ id: p.id, user: p.user, uid: p.id, name: p.name, where: 'live', onDone: () => peopleUI() }));
  },
  // messages : stickers, vocaux, photos
  sktray: () => { const el = $('#dmtray'); if (el) el.hidden = !el.hidden; },
  sticker: el => { const u = $('form[data-form=dm]')?.dataset.u; if (u) pushDm(u, el.dataset.e ? { kind: 'sticker', emoji: el.dataset.e } : { kind: 'sticker', sticker: el.dataset.s }); },
  vrec: el => startVoice(el.dataset.u, el.dataset.g),
  vcancel: async () => { const u = VR?.user, g = VR?.gid; await stopVoice(true); if (g) { if (location.hash === '#grp/' + g) groupChat(g); } else if (u && location.hash === '#chat/' + u) chat(u); },
  vsend: () => stopVoice(false),
  vplay: el => vplay(el),
  vhear: el => {
    const g = el.dataset.g, u = el.dataset.u, m = (g ? S.gthreads[g] : S.threads[u])?.[+el.dataset.i]; if (!m?.text) return;
    stopPlay(); speaker.unlock(); speaker.stop();
    translate(m.text, m.lang || person(u).lang, S.me.lang).then(out => speaker.say(out, S.me.lang, g ? m.by : u, { cloud: PHONE }), () => toast(t('rm.trFail')));
  },
  viewimg: el => viewImage(el.dataset.mid),
  vsound: el => {
    const v = el.parentElement.querySelector('video'); if (!v) return;
    if (!v.hasAttribute('data-snd')) { v.muted = !v.muted; if (!v.muted) v.play().catch(() => {}); el.innerHTML = icon(v.muted ? 'mute' : 'volume'); return; }
    // vidéo du fil avec son vrai son : celle qu'on entend → silence pour tout le fil ; une autre → elle prend le son
    if (!v.muted) S.set.feedMute = true;
    else { S.set.feedMute = false; SNDPREF = v; v.muted = false; v.play().catch(() => {}); } // pendant le toucher : permis partout
    save(); feedSound();
  },
  usermenu: el => userMenu(el.dataset.u),
  unblock: el => { unblockUser(el.dataset.u); render(); },
  // caméra à effets (et effets pendant un appel)
  fxcolor: async el => {
    const fx = CAM ? CAM.fx : CALL ? await ensureFx(CALL) : null; if (!fx) return;
    pickColor(fx, el.dataset.c);
  },
  fxface: async el => {
    const fx = CAM ? CAM.fx : CALL ? await ensureFx(CALL) : null; if (!fx) return;
    $$('.fxf').forEach(b => b.classList.toggle('on', b.dataset.f === el.dataset.f));
    fx.setFace(el.dataset.f);
    fxName(t('cam.f_' + (el.dataset.f || 'none')));
  },
  camsticker: () => { const el = $('#emotray'); if (el) el.hidden = !el.hidden; },
  camemoji: el => { CAM?.fx?.addSticker(el.dataset.e); const tr = $('#emotray'); if (tr) tr.hidden = true; },
  camflip: () => camFlip(),
  camretake: () => { const c = CAM; if (!c?.shot) return; URL.revokeObjectURL(c.shot.url); c.shot = null; $('#camprev')?.remove(); },
  camsave: () => {
    const s = CAM?.shot; if (!s) return;
    const a = document.createElement('a');
    a.href = s.url; a.download = 'multichat-' + Date.now() + (s.kind === 'vid' ? (/mp4/.test(s.blob.type) ? '.mp4' : '.webm') : '.jpg');
    document.body.append(a); a.click(); a.remove();
  },
  camuse: () => camUse(),
  saidrec: () => saidRec(),
  saidstop: () => saidStop(),
  saidwrite: () => saidWrite(),
  autogo: () => autoSaid(),
  autostop: () => autoStop(),
  // appels vidéo
  newvc: () => { location.hash = '#vc/' + newPrivate(true); },
  meetgo: () => {
    if (!MEET_ON) return;
    if (!S.meetOk) { if (!$('#m18')?.checked) return; S.meetOk = Date.now(); save(); }
    startMeet();
  },
  meetdemo: () => { if (!DEMO || !MEET_ON) return; if (CALL?.mode === 'meet') meetDemo(); else startMeet({ demo: true }); },
  invitefriends: () => invite('#home'),
  meetnext: () => meetNext(true),
  meetstop: () => { endCall(); render(); },
  callgo: el => startCall(el.dataset.kind, el.dataset.id),
  callend: () => { endCall(); if (trail.length > 1) history.back(); else location.hash = '#live'; },
  vcinvite: el => invite('#vc/' + el.dataset.id),
  keeptalk: el => keepTalk(el.dataset.k),
  // notre reconnaissance de la voix : télécharger un modèle (puis il sert), choisir lequel, le retirer
  asrget: async el => {
    const k = el.dataset.k; if (ASRDL || !ASR[k]) return;
    keepStorage();
    if (!canDownload() && !await ask(t('mt2.cellular', { mb: fmtN(ASR[k].mb) }), t('mt2.getAnyway'))) return;
    ASRDL = { k, pct: 0 }; mtPage();
    try {
      await installAsr(k, pct => {
        if (!ASRDL) return; ASRDL.pct = pct;
        const r = $(`.mtrow[data-k="${k}"]`); if (!r) return;
        $('.mtst', r).textContent = t('mt2.loading', { pct }); $('.mtbar', r)?.style.setProperty('--p', pct / 100);
      });
      S.set.asrKind = k; S.set.ownAsr = true; save(); toast(t('asr.done'));
    } catch { toast(t('mt2.fail')); }
    ASRDL = null;
    if (location.hash === '#mt') mtPage();
  },
  asruse: el => { S.set.asrKind = el.dataset.k; S.set.ownAsr = true; save(); mtPage(); },
  asrdel: async el => {
    const k = el.dataset.k; await removeAsr(k);
    if ((S.set.asrKind || 'fast') === k) { const other = ['fast', 'exact'].find(x => x !== k && asrReady(x)); if (other) S.set.asrKind = other; else S.set.ownAsr = false; }
    save(); if (location.hash === '#mt') mtPage();
  },
  // notre moteur : télécharger une langue (en wifi, ou après accord), la retirer
  mtget: async el => {
    const l = el.dataset.l, me = S.me.lang; if (MTDL || !l) return;
    keepStorage();
    const ms = modelsFor(me, l), mb = mbFor(ms.filter(m => !isInstalled(m)));
    if (!canDownload() && !await ask(t('mt2.cellular', { mb: fmtN(mb) }), t('mt2.getAnyway'))) return;
    MTDL = { l, pct: 0 }; mtPage();
    try {
      await mtInstall(ms, pct => {
        if (!MTDL) return; MTDL.pct = pct;
        const r = $(`.mtrow[data-l="${l}"]`); if (!r) return;
        $('small', r).textContent = t('mt2.loading', { pct }); $('.mtbar', r)?.style.setProperty('--p', pct / 100);
      });
      toast(t('mt2.done', { lang: langName(l) }));
    } catch { toast(t('mt2.fail')); }
    MTDL = null; TRC.clear();
    if (location.hash === '#mt') mtPage();
  },
  mtdel: async el => {
    const l = el.dataset.l, me = S.me.lang, still = packsFor(me).filter(x => x !== l && packReady(me, x)).flatMap(x => modelsFor(me, x));
    await mtRemove(modelsFor(me, l), still); TRC.clear();
    if (location.hash === '#mt') mtPage();
  },
  // phrases prêtes
  phcat: el => { if (!PH) return; PH.cat = el.dataset.c; phrasesPage(); },
  phto: () => langSheet(PH?.to, code => { if (!PH) return; PH.to = code; PH.last = null; S.phTo = code; save(); phrasesPage(); }),
  phsay: el => {
    if (!PH) return;
    speaker.unlock(); speaker.rate = S.set.rate;
    const src = t('ph.' + el.dataset.k), to = PH.to, l = PH.last = { src, to, wait: true };
    phDraw();
    translate(src, phFrom(), to).then(out => { if (PH?.last !== l) return; l.out = out; l.wait = false; phDraw(); phSpeak(); },
      () => { if (PH?.last === l) { PH.last = null; phDraw(); } toast(t('rm.trFail')); });
  },
  phagain: () => { speaker.unlock(); phSpeak(); },
  phshow: () => { const l = PH?.last; if (l?.out) sheet(`<p class="phbigt" dir="auto" lang="${esc(tlOf(l.to))}">${esc(l.out)}</p><p class="phsrc" dir="auto">${esc(l.src)}</p>`, { cls: 'tall' }); },
  sound: () => unmuteRemote(),
  talk: el => talkStart(el.dataset.id),
  exlang: el => {
    const l = el.dataset.l;
    for (const b of $$('.lfil .chip')) { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); }
    let k = 0;
    for (const a of $$('#eg .grid a')) {
      a.hidden = !!l && a.dataset.l !== l;
      if (!a.hidden && !CALM && a.animate) a.animate([{ opacity: 0, transform: 'translateY(14px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: Math.min(k++, 10) * 35, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    }
  },
  readcap: el => readCap(el),
  talkmode: el => talkMode(el.dataset.id),
  unveil: () => { const c = CALL; if (!c) return; c.veil = false; clearTimeout(c.veilT); remoteUI(); },
  callreport: () => callReport(),
  crealv: () => voiceBack(CALL),
  cmic: () => {
    const c = CALL; if (!c || (c.noMic && !canListen)) return;
    c.mic = !c.mic;
    c.local?.getAudioTracks().forEach(tr => { tr.enabled = c.mic; });
    syncListen(c); if (!c.mic) callPart(c, '');
    sendCallState(c); barUI(); subsUI();
  },
  ccam: () => {
    const c = CALL; if (!c?.local) return;
    c.cam = !c.cam;
    c.local.getVideoTracks().forEach(tr => { tr.enabled = c.cam; });
    if (c.sendVideo) c.sendVideo.enabled = c.cam;
    $('#local')?.classList.toggle('off', !c.cam);
    sendCallState(c); barUI();
  },
  cflip: () => callFlip(),
  cfx: () => {
    const c = CALL; if (!c?.local) return;
    c.panel = c.panel === 'fx' ? '' : 'fx';
    const el = $('#cpanel'); if (el) { el.hidden = !c.panel; el.innerHTML = panelHTML(c); }
    barUI();
  },
  ctext: () => {
    const c = CALL; if (!c) return;
    c.text = !c.text;
    const f = $('form[data-form=csay]'); if (f) { f.hidden = !c.text; if (c.text) f.t.focus(); }
    barUI();
  },
  cdub: () => { S.set.voice = !S.set.voice; save(); if (!S.set.voice) speaker.stop(); barUI(); },
};
function keepEdit() {
  const f = $('form[data-form=edit]'); if (!f || !EDIT) return;
  EDIT.name = f.name.value; EDIT.user = f.user.value; EDIT.bio = f.bio.value;
  queueMicrotask(() => { const g = $('form[data-form=edit]'); if (!g) return; g.name.value = EDIT.name; g.user.value = EDIT.user; g.bio.value = EDIT.bio; });
}

const FORMS = {
  gmsg: f => { const text = f.m.value.trim(), gid = f.dataset.g; if (!text || !S.groups[gid]) return; f.m.value = ''; draftDrop('g:' + gid); gPush(gid, { text }); groupChat(gid); $('form[data-form=gmsg] input')?.focus(); },
  newgrp: f => newGroup(f),
  gaddp: f => addToGroup(f),
  fftype: f => { const v = f.t.value.trim(); f.t.value = ''; f.t.blur(); if (v) ffSaid(+f.dataset.side, v); },
  ob: async f => {
    const name = f.name.value.trim(), user = f.user.value.trim().toLowerCase();
    if (!name) return f.reportValidity();
    if (!/^[a-z0-9._]{3,24}$/.test(user) || PEOPLE[user]) return userBad(f, PEOPLE[user] ? 'ob.userTaken' : 'ob.userBad');
    if (f.dataset.busy) return; f.dataset.busy = 1;
    // le compte découle de 12 mots tirés au hasard (js/seed.js) ; compte retrouvé sans profil : ses clés sont déjà là
    let id = OB.found, seed = null;
    // identifiant certifié (v39) : l'empreinte de mes clés publiques, personne ne peut publier une fiche à ma place
    if (!id) { try { seed = newSeed(); id = (await useSeed(seed)).cid; } catch { seed = null; id = rid() + rid(); } } // appareil sans base : comme avant, sans mots
    S.me = { id, name, user, lang: OB.lang, color: OB.color, av: OB.av, avSmall: OB.avSmall, bio: '', since: OB.found ? OB.since || Date.now() : Date.now() }; // since : la première semaine (sondage)
    OB.found = null;
    save(); applyLang(S.me.lang); bus.start(); openBoard()?.then(() => backupNow(true));
    const go = pendingRoom || '#home'; pendingRoom = null;
    if (location.hash === go) render(); else location.hash = go;
    if (seed) setTimeout(() => seedSheet(true), 700);
  },
  obw: async f => {
    const err = $('.rcerr'), btn = f.querySelector('button.btn');
    const bad = msg => { err.textContent = msg; err.hidden = false; btn.disabled = false; btn.textContent = t('rc.go'); };
    const r = await fromWords(f.w.value);
    if (r.error) return bad(r.error === 'count' ? t('rc.count', { n: r.n }) : r.error === 'word' ? t('rc.word', { w: r.bad.slice(0, 3).join(', ') }) : t('rc.check'));
    err.hidden = true; btn.disabled = true; btn.textContent = t('rc.looking');
    let k; try { k = await useSeed(r.seed); } catch { return bad(t('rc.noStore')); }
    bus.start();
    const { backup, profile } = await findAccount(bus, localStorage.getItem('mc.board'), k, { validLang, reserved: u => !!PEOPLE[u] });
    if (backup) {
      S.me = { ...backup.me, since: backup.me.since || Date.now() };
      Object.assign(S, { follows: backup.follows, close: backup.close, groups: { ...S.groups, ...backup.groups }, rooms: { ...S.rooms, ...backup.rooms }, contacts: { ...backup.contacts, ...S.contacts } });
    } else if (profile) S.me = { id: profile.uid, name: profile.name, user: profile.by, lang: profile.lang, color: profile.color, av: profile.av, avSmall: profile.av, bio: '', since: Date.now() };
    if (!S.me) { OB.found = k.cid; OB.step = 2; onboarding(); scrollTo(0, 0); return; } // clés retrouvées, profil oublié par les relais : on le refait (certifié)
    save(); applyLang(S.me.lang);
    openBoard()?.then(() => { groupsOn(); backupNow(true); }); gatesOn();
    toast(t('rc.back', { name: S.me.name }));
    if (location.hash === '#home') render(); else location.hash = '#home';
  },
  edit: f => {
    const user = f.user.value.trim().toLowerCase();
    const owner = user !== S.me.user && board.names.get(user); // ce nom est déjà celui d'un autre compte vu ici
    if (!/^[a-z0-9._]{3,24}$/.test(user) || (PEOPLE[user] && user !== S.me.user) || (owner && owner !== S.me.id)) return userBad(f, PEOPLE[user] || owner ? 'ob.userTaken' : 'ob.userBad');
    const old = S.me.user, langChanged = EDIT.lang !== S.me.lang;
    Object.assign(S.me, { name: f.name.value.trim() || S.me.name, user, bio: f.bio.value.trim(), av: EDIT.av, avSmall: EDIT.avSmall, color: EDIT.color, lang: EDIT.lang });
    if (old !== user) { MY.forEach(p => { p.by = user; idb.put(p).catch(() => {}); }); for (const k in S.comments) S.comments[k].forEach(c => { if (c.by === old) c.by = user; }); }
    save(); EDIT = null; boardOn && board.profile().catch(() => {});
    if (langChanged) { applyLang(S.me.lang); TRC.clear(); }
    location.hash = '#me';
  },
  comment: f => {
    const text = f.c.value.trim(), id = f.dataset.id; if (!text) return;
    const c = { id: board.newId('c'), by: S.me.user, text, lang: S.me.lang, ts: Date.now() };
    (S.comments[id] ||= []).push(c); save();
    board.comment({ ...c, post: id });
    if (f.closest('.sheet')) return commentsSheet(id);
    const p = findPost(id), box = $('#pcms'); if (!p || !box) return;
    box.innerHTML = commentRows(p); hydrate(box); f.reset();
    $('#pcn').textContent = allComments(p).length; refreshPost(id);
    box.lastElementChild?.classList.add('new'); box.lastElementChild?.scrollIntoView({ block: 'center', behavior: CALM ? 'auto' : 'smooth' });
  },
  dm: f => {
    const text = f.m.value.trim(), user = f.dataset.u; if (!text) return;
    f.m.value = ''; // avant que la conversation se redessine (elle garde ce qui est écrit)
    draftDrop('d:' + user);
    notifAsk();
    typeOut(user, false);
    pushDm(user, { text });
    $('form[data-form=dm] input[name=m]')?.focus();
  },
  csay: f => { const v = f.t.value; f.t.value = ''; if (CALL?.myType) callType(''); if (CALL && v.trim()) callSay(CALL, v, true); f.t.focus(); },
  code: f => {
    const code = normRoom(f.code.value);
    if (code.length < 4) { f.code.focus(); return; }
    location.hash = (S.rooms[code]?.v ? '#vc/' : '#room/') + code;
  },
  say: f => { const v = f.t.value; f.t.value = ''; if (R?.myType) typePart(''); sayMine(v, true); f.t.focus(); },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(el, e);
  try { prepareDevice(devicePairs()); } catch { /* rien */ }
});
// Les paires de langues de ce qui est ouvert (salon, appel, Face à face, phrases prêtes), dans les deux sens
function devicePairs() {
  const me = S.me?.lang; if (!me) return [];
  const langs = new Set();
  if (R?.room?.people) for (const p of R.room.people.values()) langs.add(p.lang);
  if (CALL?.ms) for (const mm of CALL.ms.values()) langs.add(mm.p.lang);
  if (location.hash === '#face' && FF?.langs) FF.langs.forEach(l => langs.add(l));
  if (location.hash === '#phrases' && PH?.to) langs.add(PH.to);
  return [...langs].filter(l => l && !sameLang(l, me)).flatMap(l => [[l, me], [me, l]]);
}
document.addEventListener('input', e => { if (e.target.matches?.('.kbdf input')) typePart(e.target.value); else if (e.target.matches?.('.ctext input')) callType(e.target.value); });
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault(); FORMS[f.dataset.form]?.(f);
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.set) {
    const k = el.dataset.set;
    S.set[k] = el.type === 'checkbox' ? el.checked : k === 'rate' ? +el.value : el.value;
    save();
    if (k === 'theme' || k === 'pal') return void globalThis.mcLook?.(); // les couleurs changent tout de suite, sans redessiner la page
    if (k === 'feedTr' || k === 'orig') TRC.clear();
    if (k === 'mode' || k === 'headset') return;
    if (k === 'meetOther') { if (HALL) HALL.otherLang = el.checked; return; }
    if (k === 'likeVoice') speaker.likeness = el.checked;
    if (k === 'device') { setDevice(el.checked); return; }
    if (k === 'mtStrict') { setStrict(el.checked); speaker.localOnly = el.checked; TRC.clear(); return; }
    if (k !== 'rate') render();
    return;
  }
  if (el.dataset.pick && el.files?.[0]) {
    const kind = el.dataset.pick;
    try {
      if (kind === 'dm') return await sendFile(el.dataset.u, el.files[0]);
      if (kind === 'wall') { const fl = el.files[0], k = el.dataset.k; el.value = ''; closeSheet(); return await wallPhoto(k, fl); }
      if (kind === 'once') { const fl = el.files[0], u = el.dataset.u; el.value = ''; closeSheet(); return await sendOnce(u, fl); }
      if (kind === 'file') { const fl = el.files[0], to = { user: el.dataset.u, gid: el.dataset.g }; el.value = ''; closeSheet(); return await sendDoc(to, fl); }
      if (kind === 'story') { const f = el.files[0]; closeSheet(); return await storyFromFile(f); }
      if (kind === 'lens') { const f = el.files[0]; el.value = ''; if (f) lensRun(f); return; }
      if (kind === 'post' && /^video\//.test(el.files[0].type)) {
        let f = el.files[0];
        // trop lourde pour être partagée : on l'allège d'abord (si on annule, elle reste sur cet appareil)
        if (f.size > MAX_MEDIA && f.size <= BIG_IN && canShrink()) {
          const from = location.hash, r = await lighten(f);
          if (r) f = r.blob; else if (location.hash !== from) return; // partie ailleurs pendant ce temps
        }
        if (f.size > 80e6) return toast(t('dm.tooBig'));
        const v = await videoInfo(f);
        CR = { ...(CR || {}), img: v.poster || 'icon.svg', video: f, vurl: '', w: v.w, h: v.h, ms: v.ms, filter: '', said: undefined, redub: null, auto: null, text: $('#cap')?.value || CR?.text || '', place: $('#place')?.value || CR?.place || '' };
        return create();
      }
      const r = await readImage(el.files[0], kind === 'post' ? 1080 : 512);
      if (kind === 'post') { CR = { ...(CR || {}), img: r.data, video: null, vurl: '', w: r.w, h: r.h, filter: CR?.filter || '', text: $('#cap')?.value || CR?.text || '', place: $('#place')?.value || CR?.place || '' }; create(); }
      else {
        const av = square(r.img, 256), small = square(r.img, 64);
        if (kind === 'ob') { const f = $('form[data-form=ob]'); OB.name = f.name.value; OB.user = f.user.value; OB.av = av; OB.avSmall = small; onboarding(); }
        else { keepEdit(); EDIT.av = av; EDIT.avSmall = small; editProfile(); }
      }
    } catch { toast('✕'); }
  }
});
document.addEventListener('input', e => {
  if (e.target.dataset.set === 'rate') { const o = $('#rv'); if (o) o.textContent = (+e.target.value).toFixed(1) + '×'; S.set.rate = +e.target.value; speaker.rate = S.set.rate; save(); }
});
document.addEventListener('keydown', e => {
  if (story && !curSheet && !e.target.matches?.('input, textarea') && /^Arrow(Left|Right)$/.test(e.key)) return (e.key === 'ArrowRight') !== RTL() ? stNext() : stPrev();
  if (e.key !== 'Escape') return;
  if (curSheet) closeSheet(); else if (STC) closeCompose(); else if (story) closeStory(false, 'esc');
});
addEventListener('beforeunload', () => cleanup.forEach(f => f()));

/* ---------- @nom : suggestions en tapant ---------- */
// Là où un @nom devient un lien (légende, commentaires, bio, messages, réponse à une story), taper « @ » ouvre une petite
// liste de personnes ; chaque lettre la resserre : le nom d'utilisateur, ou un mot du nom, qui commence par ces lettres.
// D'abord ceux que je suis ou à qui je parle, puis les autres comptes que l'appli connaît. Rien ne part sur le réseau.
const MENT_IN = '#cap, #saidtx, input[name=c], textarea[name=bio], input[name=m], input[name=r]';
const MENT_MAX = 6, MENT_U = /^[a-z0-9._]{3,24}$/;
let MP = null; // { el, start, list, i }
function mentPeople(q) {
  const me = S.me?.user, best = new Map();
  const add = (u, rank) => {
    if (!u || u === me || !MENT_U.test(u) || isBlocked(u) || (PEOPLE[u] && !DEMO)) return;
    if (!best.has(u) || best.get(u) > rank) best.set(u, rank);
  };
  for (const u of Object.keys(S.follows || {})) if (S.follows[u]) add(u, 0);
  for (const u of Object.keys(S.threads || {})) if (S.threads[u]?.length) add(u, 0);
  for (const f of myFollowers()) add(f.by, 0);
  for (const u of Object.keys(S.contacts || {})) add(u, 1);
  for (const u of NETP.keys()) add(u, 1);
  if (DEMO) for (const u of Object.keys(PEOPLE)) add(u, 1);
  const out = [];
  for (const [u, rank] of best) {
    const p = person(u), words = String(p.name || '').toLowerCase().split(/s+/);
    const hit = !q ? 0 : u.startsWith(q) ? 0 : words.some(w => w.startsWith(q)) ? 1 : -1;
    if (hit >= 0) out.push({ u, p, k: rank * 2 + hit });
  }
  return out.sort((a, b) => a.k - b.k || a.u.localeCompare(b.u)).slice(0, MENT_MAX);
}
function mentClose() { MP = null; $('#mentpop')?.remove(); }
function mentCheck(el) {
  if (!S.me || !el?.isConnected || el.selectionStart !== el.selectionEnd) return mentClose();
  const before = el.value.slice(0, el.selectionStart), m = before.match(/(^|[^\w.@\/-])@([a-z0-9._]{0,24})$/i);
  if (!m) return mentClose();
  const q = m[2].toLowerCase(), list = mentPeople(q);
  if (!list.length) return mentClose();
  MP = { el, start: before.length - q.length - 1, list, i: 0 };
  mentDraw();
}
function mentDraw() {
  const { el, list, i } = MP;
  let box = $('#mentpop');
  if (!box) {
    box = document.createElement('div'); box.id = 'mentpop'; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', t('at.pick'));
    // garder le clavier : le doigt sur la liste ne fait pas perdre le champ
    box.addEventListener('pointerdown', e => e.preventDefault());
    box.addEventListener('click', e => { const b = e.target.closest('[data-mu]'); if (b) mentPick(b.dataset.mu); });
    document.body.append(box);
  }
  box.innerHTML = list.map((x, n) => `<button type="button" class="mp${n === i ? ' on' : ''}" role="option" aria-selected="${n === i}" data-mu="${esc(x.u)}">${avatar(x.p, 30)}<span><b dir="auto">${esc(x.p.name || x.u)}</b><small dir="ltr">@${esc(x.u)}</small></span></button>`).join('');
  // au-dessus du champ (le clavier est dessous) ; sous lui s'il est trop haut
  const r = el.getBoundingClientRect(), vv = window.visualViewport, top = vv ? vv.offsetTop : 0, h = vv ? vv.height : innerHeight;
  box.style.left = Math.max(8, Math.min(r.left, innerWidth - 8 - Math.min(320, innerWidth - 16))) + 'px';
  if (r.top - top > 200 || r.bottom + 200 > top + h) { box.style.top = ''; box.style.bottom = Math.max(8, innerHeight - r.top + 6) + 'px'; }
  else { box.style.bottom = ''; box.style.top = (r.bottom + 6) + 'px'; }
}
function mentPick(u) {
  if (!MP) return;
  const { el, start } = MP, v = el.value, end = el.selectionStart, after = v.slice(end);
  const ins = '@' + u + (/^\s/.test(after) ? '' : ' ');
  const max = +el.getAttribute('maxlength') || Infinity, nv = v.slice(0, start) + ins + after;
  mentClose();
  if (nv.length > max) return;
  el.value = nv; const c = start + ins.length; el.setSelectionRange(c, c); el.focus();
  el.dispatchEvent(new Event('input', { bubbles: true }));
  mentClose();
}
document.addEventListener('input', e => { if (e.target.matches?.(MENT_IN)) mentCheck(e.target); else if (MP) mentClose(); });
document.addEventListener('keyup', e => { if (MP && e.target === MP.el && /^(Arrow(Left|Right)|Home|End)$/.test(e.key)) mentCheck(e.target); });
document.addEventListener('focusout', e => { if (MP && e.target === MP.el) setTimeout(() => { if (MP && document.activeElement !== MP.el) mentClose(); }, 150); });
// le clavier dans la liste : flèches, Entrée ou Tab pour choisir, Échap pour fermer (sans fermer la feuille ni envoyer)
document.addEventListener('keydown', e => {
  if (!MP || e.target !== MP.el || e.isComposing) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { MP.i = (MP.i + (e.key === 'ArrowDown' ? 1 : MP.list.length - 1)) % MP.list.length; mentDraw(); }
  else if (e.key === 'Enter' || e.key === 'Tab') mentPick(MP.list[MP.i].u);
  else if (e.key === 'Escape') mentClose();
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
addEventListener('hashchange', mentClose);
addEventListener('resize', () => { if (MP?.el.isConnected) mentDraw(); else if (MP) mentClose(); });
window.visualViewport?.addEventListener('resize', () => { if (MP?.el.isConnected) mentDraw(); });

/* ---------- Démarrage ---------- */
// Mes publications (base de l'appareil) : l'appli s'affiche sans les attendre, elles arrivent ensuite.
async function loadMine(wait) {
  const got = idb.all().then(list => (list || []).map(p => ({ ...p, mine: true })).sort((a, b) => b.ts - a.ts), () => null);
  const list = await Promise.race([got, sleep(wait).then(() => undefined)]);
  if (Array.isArray(list)) { MY = list; return; }
  got.then(l => {
    if (l) { MY = l; if (S.me && /^#?(home)?$|^#(me|post\/)/.test(location.hash) && !curSheet && !story) render(); }
    else setTimeout(() => loadMine(15000), 4000); // base bloquée : on réessaie
  });
}
(async function boot() {
  setTimeout(() => $('#splash')?.remove(), 5000); // js/splash.js le retire à la fin de l'ouverture ; ceci s'il n'a pas chargé
  await loadMine(700);
  if (S.me && !validLang(S.me.lang)) S.me.lang = guessLang();
  // anciens commentaires : un identifiant pour pouvoir les partager
  let fixed = false;
  for (const k in S.comments) for (const c of S.comments[k]) if (!c.id) { c.id = 'c' + rid(); fixed = true; }
  if (fixed) save();
  applyLang(S.me ? S.me.lang : OB.lang);
  if (S.me && S.lock?.hash) lockShow(); // avant d'afficher quoi que ce soit
  addEventListener('hashchange', () => {
    const h = location.hash || '#', prev = trail[trail.length - 1];
    SCROLLS.set(prev, scrollY);
    const back = trail.length > 1 && trail[trail.length - 2] === h;
    if (back) trail.pop(); else trail.push(h);
    go(back ? 'back' : navKind(prev, h), back ? SCROLLS.get(h) || 0 : 0, prev, h);
  });
  // déjà inscrit : en arrivant sur le site, toujours l'accueil (sauf un lien partagé : salon, appel, publication ;
  // et un simple « actualiser » garde la page où l'on était)
  if (S.me && performance.getEntriesByType?.('navigation')[0]?.type !== 'reload' && !/^#(room|demo|vc|post|gj)\/./.test(location.hash) && !/^#?(home)?$/.test(location.hash)) { history.replaceState(null, '', location.pathname + location.search + '#home'); trail[0] = '#home'; }
  render();
  if (S.me) setTimeout(() => { bus.start(); openBoard()?.then(() => { purgeStories(); groupsOn(); backupNow(true); setTimeout(banHeal, 12e3); }); gatesOn(); }, 1200);
  setInterval(() => backupNow(false), 30e3); // la sauvegarde suit mes changements (abonnements, groupes, salons, profil)
  for (const ops of [S.dmOps, S.gOps]) for (const [k, o] of Object.entries(ops)) if (Date.now() - o.ts > (DM_DAYS + 1) * 864e5) delete ops[k];
  setInterval(purgeStories, 60e3); // une story vit 24 heures
  purgeTtl(); setInterval(purgeTtl, 30e3); // les messages éphémères
  if (S.me) { setTimeout(schedTick, 4000); setInterval(schedTick, 15e3); } // les messages programmés
  myVoice();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('online', () => { if (R) netUI(); });
})();
