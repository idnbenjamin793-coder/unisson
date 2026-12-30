// Multichat — le fil partagé : mes publications, mes « j'aime » et mes commentaires vus par les autres comptes.
// Pas de serveur à nous : tout passe par des relais MQTT publics, en messages « retenus » (le relais garde le
// dernier message de chaque sujet et le redonne à chaque nouvel arrivant). Tout est chiffré (AES-GCM, clé tirée du
// nom de l'espace partagé). Une photo ou une vidéo est coupée en morceaux de 48 Ko.
// Chaque compte publie aussi sa fiche (nom, langue, clé publique) : on peut lui écrire en privé. Un message privé est
// chiffré une seconde fois avec une clé que seuls les deux comptes peuvent calculer (ECDH P-256).
// Un relais public peut tout oublier (redémarrage, ménage) : chaque appareil republie ce qui est à lui quand il ne
// le retrouve plus. Il faudra un vrai serveur avant un lancement à grande échelle.
// Depuis la v39, tout ce qu'un compte publie est SIGNÉ par sa clé (voir « Signatures » plus bas) : la clé de l'espace
// se calcule depuis un nom public, elle cache le contenu aux relais mais ne prouve pas qui l'a écrit.
import { cleanVf } from './timbre.js';
import { seal, unseal, sealRaw, unsealRaw, rid, shape, parseNet } from './net.js';
import { CERT, certId } from './seed.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Relais qui gardent les gros messages : HiveMQ (jusqu'à 1 Mo) et shiftr (au moins 60 Ko). EMQX ne garde que ~1 Ko.
export const KEEPS = url => !/emqx/.test(url);
export const CHUNK = 48 * 1024;
// Ce qu'un relais peut envoyer au fil en 10 minutes avant d'être mis en pause (≈ 1 700 comptes ; un tiers en économie de données).
export const FEED_BUDGET = 96e6;
export const MAX_MEDIA = 8 * 1024 * 1024;
// Le son ajouté à une story (ma voix, ou un son du téléphone) : 30 secondes au plus, 2 Mo au plus
export const SOUND_MS = 30000, MAX_SOUND = 2 * 1024 * 1024;
export const chunksOf = size => Math.max(1, Math.ceil(size / CHUNK));
const SYNC_MS = 6000;           // après la connexion à un relais, le temps qu'il redonne tout ce qu'il garde
const GONE_DAYS = 60;           // une publication effacée : son effacement signé est republié pendant 60 jours si un relais l'oublie
// Transition vers les signatures : un compte resté sur une ancienne version (fiche sans clé de signature) reste lisible
// jusqu'à cette date ; ses publications non signées aussi. Ensuite, tout ce qui n'est pas signé est ignoré.
export const LEGACY_UNTIL = Date.UTC(2027, 0, 15);
// Messages de groupe et réactions aux stories écrits avant les signatures (une semaine pour que tout le monde passe à la
// v39) : encore lisibles. Ils disparaissent seuls (14 jours pour les messages de groupe, 24 heures pour les stories).
export const SIGNED_SINCE = Date.UTC(2026, 11, 18);
// Mémoire bornée : n'importe qui peut publier des milliers de fausses fiches sur les relais publics
const MAX_PEOPLE = 2000, MAX_PINS = 3000, MAX_NAMES = 3000, MAX_WAIT = 2000;
// ce qui attend la fiche de son auteur : au plus 8 Mo (estimés) pendant 30 s ; ensuite (ou sans place) seulement son
// sujet, 20 000 au plus, gardés 10 min pour être redemandés aux relais si la fiche finit par arriver
const MAX_WAIT_BYTES = 8e6, WAIT_MS = 30e3, MAX_MISSED = 20000, MISSED_MS = 600e3;
// en tout (pas seulement par publication) : au-delà, ce qui arrive en plus est ignoré
const MAX_ALL = { likes: 200000, comments: 20000, fans: 100000 };
export const DM_DAYS = 14;      // un message privé reste sur les relais 14 jours (le temps que l'autre le reçoive)
export const MAX_CLOSE = 300;   // au plus 300 « amis proches »
export const MAX_FANS = 1000;   // une story « abonnés » s'ouvre pour 1 000 abonnés au plus (au-delà : il faut un serveur)
const EMB = shape(/^[A-Za-z0-9+/]{683}=$/); // l'empreinte d'une publication (CLIP, 512 octets) : voir js/taste.js

export const boardName = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60) || 'monde';
export async function boardKeys(name) {
  const n = boardName(name);
  const prefix = 'multichat/v1/' + hex(await sha('board:' + n)).slice(0, 24);
  const key = await crypto.subtle.importKey('raw', await sha('board-key:' + n), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { prefix, key };
}

/* ---------- Validation : ce qui arrive vient d'inconnus ---------- */
// (shape : un champ qui n'est pas du texte est refusé tel quel ; « __proto__ » et « constructor » ne sont pas des noms :
// ce sont des clés spéciales de tout objet JavaScript)
const ID = shape(/^[\w-]{1,40}$/), USER = shape(/^(?!(?:__proto__|constructor)$)[a-z0-9._]{3,24}$/), HEXC = shape(/^#[0-9a-f]{6}$/i);
const JPEG = shape(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/);
const MT = shape(/^(image\/(jpeg|png|webp|gif)|video\/(webm|mp4|quicktime|x-matroska))(;[\w=.,\- ]{0,60})?$/);
const AUD = shape(/^audio\/(mp4|mpeg|mp3|aac|x-m4a|webm|ogg|wav|x-wav)(;[\w=.,\- ]{0,60})?$/);
const FILTERS = new Set(['', 'f1', 'f2', 'f3', 'f4', 'f5']);
const str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const okTs = (ts, now) => int(ts, 1.6e12, now + 864e5);
const who = m => ({
  name: str(m.name, 40).trim() || m.by,
  color: HEXC.test(m.color || '') ? m.color : '#888888',
  av: typeof m.av === 'string' && m.av.length < 24000 && JPEG.test(m.av) ? m.av : '',
});

export function cleanPost(m, { validLang = () => true, reserved = () => false, now = Date.now() } = {}) {
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (!ID.test(m.id ?? '') || !ID.test(m.uid ?? '') || !USER.test(m.by ?? '') || reserved(m.by)) return null;
  if (!validLang(m.lang) || !okTs(m.ts, now)) return null;
  if (typeof m.mt !== 'string' || !MT.test(m.mt)) return null;
  if (!int(m.size, 1, MAX_MEDIA) || m.n !== chunksOf(m.size)) return null;
  const o = {
    id: m.id, uid: m.uid, by: m.by, lang: m.lang, ts: m.ts, mt: m.mt, n: m.n, size: m.size, ...who(m),
    text: str(m.text, 1000), place: str(m.place, 60),
    w: int(m.w, 1, 20000) ? m.w : 0, h: int(m.h, 1, 20000) ? m.h : 0,
    filter: FILTERS.has(m.filter) ? m.filter : '',
    thumb: typeof m.thumb === 'string' && m.thumb.length < 60000 && JPEG.test(m.thumb) ? m.thumb : '',
  };
  if (Array.isArray(m.speech)) {
    const sp = m.speech.slice(0, 80).filter(x => Array.isArray(x) && Number.isFinite(x[0]) && x[0] >= 0 && x[0] < 3600 && typeof x[1] === 'string' && x[1].trim())
      .map(([s, t]) => [Math.round(s * 100) / 100, t.slice(0, 300)]);
    if (sp.length) o.speech = sp;
  }
  const vf = cleanVf(m.vf);  // sa voix (hauteur, débit) : ses légendes traduites sont lues avec une voix qui lui ressemble
  if (vf) o.vf = vf;
  if (typeof m.emb === 'string' && EMB.test(m.emb)) o.emb = m.emb; // ce que montre la publication (pour le fil « pour toi »)
  if (okHs(m.hs, m.n)) o.hs = m.hs.slice(); // l'empreinte de chaque morceau : une photo remplacée en route est refusée
  return o;
}
// Empreinte d'un morceau : les 16 premiers octets de son SHA-256 (en base 64)
const HS = shape(/^[A-Za-z0-9+/]{22}==$/);
const okHs = (hs, n) => Array.isArray(hs) && hs.length === n && hs.every(h => typeof h === 'string' && HS.test(h));
// Un abonnement : « uid suit to » (public dans l'espace partagé, comme sur les autres réseaux)
export function cleanFan(m, { now = Date.now() } = {}) {
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (!ID.test(m.uid ?? '') || !ID.test(m.to ?? '') || m.uid === m.to || !USER.test(m.by ?? '') || !okTs(m.ts, now)) return null;
  return { uid: m.uid, by: m.by, to: m.to, ts: m.ts };
}
// Une story : une photo ou une vidéo courte, visible 24 heures
export const STORY_MS = 24 * 3600e3;
// « À la une » (highlights) : une story que son auteur garde sur son profil après 24 heures, sous un nom.
// Même chiffrement, mêmes personnes (abonnés ou amis proches) : seule la limite de 24 heures saute.
export const HL_LEN = 24;
export const cleanHl = h => typeof h === 'string' ? h.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, HL_LEN) : '';
export function cleanStory(m, { validLang = () => true, reserved = () => false, now = Date.now() } = {}) {
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (!ID.test(m.id ?? '') || !ID.test(m.uid ?? '') || !USER.test(m.by ?? '') || reserved(m.by)) return null;
  const hl = cleanHl(m.hl);
  if (!validLang(m.lang) || !okTs(m.ts, now) || (!hl && now - m.ts > STORY_MS)) return null;
  if (typeof m.mt !== 'string' || !MT.test(m.mt)) return null;
  if (!int(m.size, 1, MAX_MEDIA) || m.n !== chunksOf(m.size)) return null;
  const o = {
    id: m.id, uid: m.uid, by: m.by, lang: m.lang, ts: m.ts, mt: m.mt, n: m.n, size: m.size, ...who(m),
    text: str(m.text, 250).trim(), w: int(m.w, 1, 20000) ? m.w : 0, h: int(m.h, 1, 20000) ? m.h : 0,
    dur: /^video\//.test(m.mt) && int(m.dur, 0, 120e3) ? m.dur : 0,
    thumb: typeof m.thumb === 'string' && m.thumb.length < 30000 && JPEG.test(m.thumb) ? m.thumb : '',
  };
  const vf = cleanVf(m.vf); if (vf) o.vf = vf;
  if (hl) o.hl = hl;
  if (okHs(m.hs, m.n)) o.hs = m.hs.slice();
  // son ajouté : un second fichier, en morceaux comme la photo (d/<id>-a/…), chiffré avec la même clé
  const a = m.au;
  if (a && typeof a === 'object' && typeof a.mt === 'string' && AUD.test(a.mt) && int(a.size, 1, MAX_SOUND) && a.n === chunksOf(a.size)) {
    o.au = { mt: a.mt, n: a.n, size: a.size, ms: int(a.ms, 0, SOUND_MS) ? a.ms : 0 };
    if (okHs(a.hs, a.n)) o.au.hs = a.hs.slice();
  }
  return o;
}
export function cleanComment(m, { validLang = () => true, reserved = () => false, now = Date.now() } = {}) {
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (!ID.test(m.id ?? '') || !ID.test(m.post ?? '') || !ID.test(m.uid ?? '') || !USER.test(m.by ?? '') || reserved(m.by)) return null;
  if (!validLang(m.lang) || !okTs(m.ts, now)) return null;
  const text = str(m.text, 500).trim();
  if (!text) return null;
  return { id: m.id, post: m.post, uid: m.uid, by: m.by, lang: m.lang, ts: m.ts, text, ...who(m) };
}

/* ---------- Fiches des comptes, messages privés ---------- */
const PUBK = shape(/^[A-Za-z0-9_-]{43}$/);
const okPub = p => !!p && typeof p === 'object' && PUBK.test(p.x || '') && PUBK.test(p.y || '');
// mes publications épinglées (en tête de mon profil) : des identifiants, 3 au plus, sans double
export const MAX_PINNED = 3;
export const cleanPinned = a => Array.isArray(a) ? [...new Set(a.filter(x => typeof x === 'string' && ID.test(x)))].slice(0, MAX_PINNED) : [];
export function cleanProfile(m, { validLang = () => true, reserved = () => false, now = Date.now() } = {}) {
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (!ID.test(m.uid ?? '') || !USER.test(m.by ?? '') || reserved(m.by)) return null;
  if (!validLang(m.lang) || !okTs(m.ts, now) || !okPub(m.pub)) return null;
  const o = { uid: m.uid, by: m.by, lang: m.lang, ts: m.ts, pub: { x: m.pub.x, y: m.pub.y }, ...who(m) };
  if (okPub(m.sk)) o.sk = { x: m.sk.x, y: m.sk.y }; // sa clé de signature (v39)
  const vf = cleanVf(m.vf); if (vf) o.vf = vf;
  const pinned = cleanPinned(m.pinned); if (pinned.length) o.pinned = pinned;
  return o;
}
// Sauvegarde du compte (mots de secours, js/seed.js) : chiffrée avec une clé tirée des 12 mots, donc écrite par le
// compte lui-même ; on vérifie quand même la forme (un bug d'une version passée ne doit pas casser la restauration).
const GIDB = shape(/^g[\w-]{4,40}$/), GKEYB = shape(/^[A-Za-z0-9+/]{43}=$/), BKID = shape(/^[0-9a-f]{32}$/);
export function cleanBackup(b, uid, { validLang = () => true } = {}) {
  if (!b || typeof b !== 'object' || b.v !== 1 || !b.me || b.me.id !== uid) return null;
  const m = b.me;
  if (!USER.test(m.user || '') || !validLang(m.lang)) return null;
  const me = { id: uid, user: m.user, lang: m.lang, name: str(m.name, 40).trim() || m.user, color: HEXC.test(m.color || '') ? m.color : '#888888', bio: str(m.bio, 300) };
  if (int(m.since, 1.6e12, 1e13)) me.since = m.since;
  const pinned = cleanPinned(m.pinned); if (pinned.length) me.pinned = pinned;
  if (typeof m.av === 'string' && m.av.length < 40000 && JPEG.test(m.av)) me.avSmall = me.av = m.av;
  const names = o => Object.fromEntries(Object.keys(o && typeof o === 'object' ? o : {}).filter(u => USER.test(u)).slice(0, 5000).map(u => [u, 1]));
  const out = { me, follows: Object.fromEntries(Object.keys(names(b.follows)).map(u => [u, true])), close: names(b.close), groups: {}, rooms: {}, contacts: {} };
  for (const [gid, g] of Object.entries(b.groups || {})) {
    const members = cleanMembers(g?.members);
    if (GIDB.test(gid) && GKEYB.test(g?.key || '') && members) out.groups[gid] = { name: str(g.name, 60).trim() || '…', key: g.key, members, by: USER.test(g.by || '') ? g.by : m.user, ts: int(g.ts, 0, 1e13) ? g.ts : 0 };
    if (!GIDB.test(gid) || !Object.hasOwn(out.groups, gid)) continue; // groupe refusé juste au-dessus
    const og = out.groups[gid];
    const ad = cleanAdmins(g.admins); if (ad) og.admins = ad;
    for (const k of ['snap', 'keyTs']) if (int(g[k], 0, 1e13)) og[k] = g[k];
  }
  for (const [code, r] of Object.entries(b.rooms || {})) if (RDOOR.test(code) && RKEY.test(r?.k || '')) out.rooms[code] = { k: r.k, mine: !!r.mine, v: r.v ? 1 : 0, ts: int(r.ts, 0, 1e13) ? r.ts : 0 };
  for (const [u, c] of Object.entries(b.contacts || {})) if (USER.test(u) && ID.test(c?.uid || '') && okPub(c.pub)) out.contacts[u] = { uid: c.uid, pub: { x: c.pub.x, y: c.pub.y }, name: str(c.name, 40).trim() || u, lang: validLang(c.lang) ? c.lang : m.lang, color: HEXC.test(c.color || '') ? c.color : '#888888' };
  out.ts = int(b.ts, 0, 1e13) ? b.ts : 0;
  return out;
}
// Retrouver un compte depuis ses 12 mots : sa sauvegarde, et sa fiche publique en secours (12 s au plus).
// Les mêmes mots donnent deux identifiants possibles (avant la v39 : uid ; depuis : cid, certifié) : on cherche les deux.
export async function findAccount(bus, name, { uid, cid, bkId, bkKey, dh }, { ms = 12000, validLang, reserved } = {}) {
  const ids = [cid, uid].filter(x => ID.test(x || '')), mine = p => !dh?.pub || samePub(p.pub, dh.pub); // une fiche avec d'autres clés n'est pas la mienne
  if (!BKID.test(bkId || '') || !ids.length) return { backup: null, profile: null };
  const { prefix, key } = await boardKeys(name);
  return new Promise(res => {
    let profile = null, done = false, t = 0, offs = [];
    const end = backup => { if (done) return; done = true; clearTimeout(t); offs.forEach(f => f()); res({ backup, profile }); };
    offs = [
      bus.onMatch(`${prefix}/rb/${bkId}`, async (_, p) => {
        const raw = p?.length ? await unseal(bkKey, p) : null;
        const b = ids.map(id => cleanBackup(raw, id, { validLang })).find(Boolean);
        if (b) end(b);
      }),
      ...ids.map(id => bus.onMatch(`${prefix}/p/${id}`, async (_, p) => { const x = p?.length ? cleanProfile(await unseal(key, p), { validLang, reserved }) : null; if (x?.uid === id && mine(x) && (!profile || x.ts > profile.ts)) profile = x; })),
    ];
    t = setTimeout(() => end(null), ms);
  });
}
// call : « je t'appelle » (code de l'appel) ; callno : appel refusé ou annulé ; edit / del : je corrige ou j'efface
// un de mes messages (ref) ; grp : je t'ajoute à un groupe (sa clé n'est lisible que par toi)
const DM_KINDS = new Set(['text', 'sticker', 'voice', 'img', 'vid', 'call', 'callno', 'edit', 'del', 'grp', 'room', 'report', 'react', 'timer', 'pin', 'file', 'loc', 'gjoin']);
const RDOOR = shape(/^[a-z0-9]{6}$/), RKEY = shape(/^[a-z2-9]{26}$/); // salon privé : son code (la porte) et sa vraie clé (js/door.js)
const CALLC = shape(/^[a-z0-9]{6,40}$/), GID = shape(/^g[\w-]{4,40}$/), GKEY = shape(/^[A-Za-z0-9+/]{43}=$/);
export const DM_FIELDS = ['text', 'sticker', 'emoji', 'dur', 'w', 'h', 're', 'ref', 'code', 'video', 'gid', 'key', 'gname', 'members', 'reason', 'tu', 'tuid', 'post', 'where', 'rp', 'rpt', 'ttl', 'fw', 'admins', 'gav', 'fn', 'lat', 'lon', 'acc', 'once'];
// les réactions possibles à un message (une par personne et par message)
export const REACTS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
// une réponse à un message : son identifiant, et quelques mots de lui (s'il n'est pas sur l'appareil de l'autre)
// messages éphémères : effacés de l'appareil au bout d'une heure, d'un jour ou d'une semaine (0 : jamais)
export const TTLS = [0, 3600, 86400, 604800];
// les administrateurs d'un groupe (leurs comptes) ; la photo d'un groupe : une petite image JPEG
export const cleanAdmins = l => Array.isArray(l) && l.length && l.length <= 32 && l.every(x => typeof x === 'string' && ID.test(x)) ? [...new Set(l)] : null;
export const okGav = v => typeof v === 'string' && v.length < 40000 && JPEG.test(v);
// ce qui accompagne un message : éphémère (ttl), transféré (fw)
// un fichier envoyé (PDF, document…) : son nom, sans chemin ni caractère qui gêne ; il voyage toujours en
// « application/octet-stream » (jamais ouvert dans la page : seulement enregistré)
export const FILE_MT = 'application/octet-stream';
export function cleanFn(s) {
  const v = str(s, 120).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').trim();
  return v.slice(0, 100);
}
// une position partagée une fois : latitude, longitude (5 décimales : à peu près le mètre) et sa précision en mètres
export function cleanLoc(b, o) {
  const ok = (v, m) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m;
  if (!ok(b.lat, 90) || !ok(b.lon, 180)) return null;
  o.lat = Math.round(b.lat * 1e5) / 1e5; o.lon = Math.round(b.lon * 1e5) / 1e5;
  if (int(b.acc, 0, 100000)) o.acc = b.acc;
  return o;
}
export function cleanExtra(b, o) {
  if (TTLS.includes(b.ttl) && b.ttl) o.ttl = b.ttl;
  if (b.fw === true) o.fw = true;
}
export function cleanReply(b, o) {
  if (!ID.test(b?.rp || '')) return o;
  o.rp = b.rp;
  const s = str(b.rpt, 120).trim(); if (s) o.rpt = s;
  return o;
}
// signalement envoyé aux administrateurs (js/admin.js)
export const REPORT_REASONS = ['nudity', 'minor', 'harass', 'hate', 'violence', 'spam', 'other'];
const REPORT_WHERE = new Set(['profile', 'post', 'story', 'live', 'meet', 'vc', 'comment']);
export function cleanMembers(l) {
  if (!Array.isArray(l) || !l.length || l.length > 32) return null;
  const out = [];
  for (const m of l) {
    if (!m || !ID.test(m.uid || '') || !USER.test(m.by || '')) return null;
    out.push({ uid: m.uid, by: m.by, name: str(m.name, 40).trim() || m.by });
  }
  return out;
}
const DMT = shape(/^(application\/octet-stream|image\/(jpeg|png|webp|gif)|video\/(webm|mp4|quicktime|x-matroska)|audio\/(webm|mp4|ogg|mpeg|aac|x-m4a|wav))(;[\w=.,\- ]{0,60})?$/);
// le contenu d'un message privé (déjà déchiffré) : texte, sticker, message vocal, photo, vidéo
export function cleanDmBody(b) {
  if (!b || typeof b !== 'object') return null;
  const kind = b.kind || 'text';
  if (!DM_KINDS.has(kind)) return null;
  const o = { kind }, text = str(b.text, 1000).trim();
  if (text) o.text = text;
  if ((kind === 'text' || kind === 'edit') && !text) return null;
  if (kind === 'edit' || kind === 'del') { if (!ID.test(b.ref || '')) return null; o.ref = b.ref; }
  // une réaction à un message (sans emoji : je retire la mienne)
  if (kind === 'react') { if (!ID.test(b.ref || '') || (b.emoji !== undefined && !REACTS.includes(b.emoji))) return null; return { kind, ref: b.ref, emoji: b.emoji || '' }; }
  if (['text', 'voice', 'sticker', 'file', 'loc'].includes(kind)) cleanReply(b, o);
  if (['text', 'voice', 'sticker', 'img', 'vid', 'file', 'loc'].includes(kind)) cleanExtra(b, o);
  if (kind === 'loc' && !cleanLoc(b, o)) return null;
  if (kind === 'file') { const fn = cleanFn(b.fn); if (!fn || b.mt !== FILE_MT) return null; o.fn = fn; }
  // je voudrais entrer dans ton groupe (lien d'invitation) : le groupe et le code du lien
  if (kind === 'gjoin') { if (!GID.test(b.gid || '') || typeof b.code !== 'string' || !/^[a-z0-9]{12}$/.test(b.code)) return null; return { kind, gid: b.gid, code: b.code }; }
  if (kind === 'timer') { if (!TTLS.includes(b.ttl)) return null; return { kind, ttl: b.ttl }; }
  if (kind === 'pin') { if (b.ref !== undefined && !ID.test(b.ref)) return null; return { kind, ref: b.ref || '' }; }
  if (kind === 'call' || kind === 'callno') { if (!CALLC.test(b.code || '')) return null; o.code = b.code; if (kind === 'call') o.video = b.video !== false; }
  if (kind === 'grp') {
    const members = cleanMembers(b.members), gname = str(b.gname, 60).trim();
    if (!GID.test(b.gid || '') || !GKEY.test(b.key || '') || !members || !gname) return null;
    Object.assign(o, { gid: b.gid, key: b.key, gname, members });
    const ad = cleanAdmins(b.admins); if (ad) o.admins = ad;
    if (okGav(b.gav)) o.gav = b.gav;
  }
  if (kind === 'report') { // pour les administrateurs : qui est signalé, pourquoi, où
    if (!REPORT_REASONS.includes(b.reason) || !USER.test(b.tu || '')) return null;
    Object.assign(o, { reason: b.reason, tu: b.tu, where: REPORT_WHERE.has(b.where) ? b.where : 'profile' });
    if (ID.test(b.tuid || '')) o.tuid = b.tuid;
    if (ID.test(b.post || '')) o.post = b.post;
  }
  if (kind === 'room') { // la personne qui a créé le salon m'a accepté·e : voici sa clé
    if (!RDOOR.test(b.code || '') || !RKEY.test(b.key || '')) return null;
    Object.assign(o, { code: b.code, key: b.key, video: b.video === true });
  }
  if (kind === 'sticker') {
    if (typeof b.sticker === 'string' && /^[\w-]{1,20}$/.test(b.sticker)) o.sticker = b.sticker;
    else if (typeof b.emoji === 'string' && b.emoji.trim() && b.emoji.length <= 16) o.emoji = b.emoji.trim();
    else return null;
  }
  if (kind === 'voice' || kind === 'vid') o.dur = int(b.dur, 0, 3600e3) ? b.dur : 0;
  if (typeof b.re === 'string' && b.re.length < 7000 && JPEG.test(b.re)) o.re = b.re; // réponse à une story : sa petite image
  if (kind === 'img' && b.once === true) o.once = true; // photo à voir une fois
  if (kind === 'img' || kind === 'vid') { o.w = int(b.w, 1, 20000) ? b.w : 0; o.h = int(b.h, 1, 20000) ? b.h : 0; }
  if (b.mt !== undefined || kind === 'img' || kind === 'vid') {
    if (typeof b.mt !== 'string' || !DMT.test(b.mt) || !int(b.size, 1, MAX_MEDIA) || b.n !== chunksOf(b.size)) return null;
    if ((kind === 'file') !== (b.mt === FILE_MT) || (kind === 'img') !== /^image\//.test(b.mt) || (kind === 'vid' && !/^video\//.test(b.mt)) || (kind === 'voice' && !/^audio\//.test(b.mt))) return null;
    Object.assign(o, { mt: b.mt, n: b.n, size: b.size });
  }
  return o;
}
/* ---------- Corriger ou effacer un message reçu : seul son auteur le peut ---------- */
// L'identifiant d'un message se lit sur les relais (il est dans le nom du sujet) : n'importe quel compte peut donc
// envoyer « efface le message x ». Il faut que la demande vienne du compte (from) qui a écrit x.
export const mayOp = (msg, op) => !msg.from || msg.from === op.from;
export const OPS_MAX = 300;
// la demande arrive avant le message : on la garde, liée à son auteur, et en nombre borné (n'importe qui peut en envoyer)
export function holdOp(ops, op, now = Date.now()) {
  const k = op.from + ':' + op.ref;
  if (ops[k]?.k === 'del') return; // effacé : une correction arrivée après ne le fait pas revenir
  ops[k] = { k: op.kind, text: op.text, ts: now };
  const ks = Object.keys(ops);
  if (ks.length > OPS_MAX) for (const k of ks.slice(0, ks.length - OPS_MAX)) delete ops[k];
}
// le message arrive : la demande qui l'attendait, si elle vient du même compte, lui est appliquée
export function takeOp(ops, msg) {
  const k = msg.from + ':' + msg.id, op = ops[k];
  delete ops[k];
  return op || null;
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { try { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } catch { return null; } };
const EC = { name: 'ECDH', namedCurve: 'P-256' }, ES = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };

/* ---------- Signatures : qui a vraiment écrit ce qui arrive ---------- */
// Chaque compte a une clé de signature ECDSA P-256 (tirée de ses 12 mots, ou créée sur l'appareil pour les comptes
// plus anciens). Ce qu'il publie porte « s » : la signature du contenu ET du sujet où il est publié (une signature
// recopiée sur un autre sujet, par exemple un « j'aime » déplacé sur une autre publication, ne vaut plus rien).
// Le contenu est mis sous une forme unique (clés triées) avant d'être signé : l'ordre des champs n'y change rien.
export const SIGV = 'multichat-sig-v1';
export function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(x => x === undefined ? 'null' : canon(x)).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}
const sigInput = (topic, o) => { const { s, ...rest } = o; return enc.encode(SIGV + '\n' + topic + '\n' + canon(rest)); };
// → une copie de o, signée (o passe d'abord par JSON : on signe exactement ce que l'autre recevra)
export async function signRec(priv, topic, o) {
  const plain = JSON.parse(JSON.stringify(o)); delete plain.s;
  plain.s = b64(new Uint8Array(await crypto.subtle.sign(SIGN, priv, sigInput(topic, plain))));
  return plain;
}
const VKEYS = new Map();
const vkey = pub => {
  const k = pub.x + '.' + pub.y;
  if (!VKEYS.has(k)) {
    if (VKEYS.size > 4000) VKEYS.clear();
    VKEYS.set(k, crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y, ext: true }, ES, false, ['verify']).catch(() => null));
  }
  return VKEYS.get(k);
};
export async function verifyRec(pub, topic, o) {
  if (!okPub(pub) || typeof o?.s !== 'string' || o.s.length !== 88) return false;
  const sig = unb64(o.s); if (!sig || sig.length !== 64) return false;
  const k = await vkey(pub); if (!k) return false;
  try { return await crypto.subtle.verify(SIGN, k, sig, sigInput(topic, o)); } catch { return false; }
}
const samePub = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;
const pinOf = p => p.x + '.' + p.y;
// Un identifiant « lié » (depuis la v39) : …_<16 chiffres hexadécimaux> = l'empreinte du compte qui l'a créé.
// Recopié sous un autre compte (pour prendre la place d'une publication sur les relais), il est refusé.
// Les identifiants plus anciens (sans empreinte) restent admis.
const BOUND = /^(.+)_([0-9a-f]{16})$/;
const TAGS = new Map();
export function idTag(uid) {
  if (!TAGS.has(uid)) { if (TAGS.size > 5000) TAGS.clear(); TAGS.set(uid, sha('multichat-id|' + uid).then(d => hex(d).slice(0, 16))); }
  return TAGS.get(uid);
}
// réponses d'un sondage de groupe : 2 à 6, chacune 1 à 80 caractères, toutes différentes
export const MAX_OPTS = 6;
export function cleanOpts(a) {
  if (!Array.isArray(a) || a.length < 2 || a.length > MAX_OPTS) return null;
  const l = a.map(x => typeof x === 'string' ? x.trim().slice(0, 80) : '');
  if (l.some(x => !x) || new Set(l.map(x => x.toLowerCase())).size !== l.length) return null;
  return l;
}
// les réponses d'un vote : une liste (0 à 5, sans doublon), ou l'ancien « pick » (une réponse, -1 = aucune)
export function cleanPicks(m) {
  if (Array.isArray(m?.picks)) {
    const l = m.picks;
    if (l.length > MAX_OPTS || !l.every(i => Number.isInteger(i) && i >= 0 && i < MAX_OPTS) || new Set(l).size !== l.length) return null;
    return [...l].sort((a, b) => a - b);
  }
  if (Number.isInteger(m?.pick) && m.pick >= -1 && m.pick < MAX_OPTS) return m.pick < 0 ? [] : [m.pick];
  return null;
}
export async function ownsId(uid, id) { const m = BOUND.exec(id || ''); return !m || m[2] === await idTag(uid); }
// empreinte d'un morceau de photo ou de vidéo (16 octets de SHA-256)
const chunkHash = async b => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', b)).subarray(0, 16));
async function hashesOf(bytes) {
  const out = [];
  for (let i = 0; i < chunksOf(bytes.length); i++) out.push(await chunkHash(bytes.subarray(i * CHUNK, (i + 1) * CHUNK)));
  return out;
}

// Les clés de l'appareil : la clé secrète ne quitte jamais l'appareil.
// keys (navigateur) : base IndexedDB à part où la clé secrète est rangée comme CryptoKey NON exportable :
// aucun script (ni extension, ni faille XSS) ne peut en lire les octets, seulement s'en servir sur cette page.
// Avant, la clé des messages était en clair (JWK) dans localStorage « mc.dh » : elle y est reprise telle quelle (même
// identité, les épingles des autres restent valables), rangée dans la base, puis effacée de localStorage.
// Sans base (navigation privée stricte, tests sous Node) : comme avant, localStorage.
const okRec = r => r?.priv?.type === 'private' && okPub(r.pub);
async function deviceKey(name, alg, usages, genUsages, store, keys) {
  const ls = 'mc.' + name;
  if (keys) {
    try {
      const got = await keys.get(name);
      if (okRec(got)) { try { store?.removeItem(ls); } catch { /* rien */ } return { priv: got.priv, pub: got.pub }; }
    } catch { keys = null; }
  }
  let j = null;
  try { j = JSON.parse(store?.getItem(ls) || 'null'); } catch { j = null; }
  const old = j?.priv?.d && okPub(j.pub) ? j : null;
  if (keys) {
    try {
      let rec;
      if (old) rec = { priv: await crypto.subtle.importKey('jwk', old.priv, alg, false, usages), pub: old.pub };
      else {
        const kp = await crypto.subtle.generateKey(alg, false, genUsages); // la clé publique reste lisible, pas la secrète
        const p = await crypto.subtle.exportKey('jwk', kp.publicKey);
        rec = { priv: kp.privateKey, pub: { x: p.x, y: p.y } };
      }
      try { await keys.add(name, rec); } catch { /* un autre onglet l'a rangée juste avant : on prend la sienne */ }
      const got = await keys.get(name);
      if (okRec(got)) {
        try { store?.removeItem(ls); } catch { /* rien */ } // la copie lisible disparaît une fois la clé bien rangée
        return { priv: got.priv, pub: got.pub };
      }
    } catch { /* base indisponible : comme avant */ }
  }
  if (!old) {
    const kp = await crypto.subtle.generateKey(alg, true, genUsages);
    const pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
    j = { priv: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: { x: pub.x, y: pub.y } };
    try { store?.setItem(ls, JSON.stringify(j)); } catch { /* rien */ }
  }
  return { priv: await crypto.subtle.importKey('jwk', j.priv, alg, false, usages), pub: j.pub };
}
// la clé des messages privés (ECDH) et la clé de signature (ECDSA) ; les comptes à 12 mots les ont déjà dans la base
export const dhKeys = (store, keys = null) => deviceKey('dh', EC, ['deriveKey'], ['deriveKey'], store, keys);
export const sigKeys = (store, keys = null) => deviceKey('sig', ES, ['sign'], ['sign', 'verify'], store, keys);
// Story « amis proches » : une clé à elle, tirée au hasard ; seuls les comptes choisis la reçoivent
export const newStoryKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const storyKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function pairKey(priv, pub) {
  const k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y, ext: true }, EC, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: k }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/* ---------- L'espace partagé ---------- */
// Évènements : post(p), gone(id), comment(postId, c), like(postId), person(fiche), dm(message reçu), dmsent(id d'un de mes messages que le relais a reçu)
export class Board {
  // strong : les administrateurs écrits dans le code ({ user, uid, dh, sig }) : leurs clés sont connues d'avance
  constructor(bus, { me, mine = {}, validLang, reserved, onEvent, store = globalThis.localStorage, keys = null, strong = [] } = {}) {
    Object.assign(this, { bus, me, store, keys, onEvent: onEvent || (() => {}) });
    this.mine = { posts: async () => [], comments: () => [], likes: () => [], dms: async () => [], stories: async () => [], ...mine };
    this.opts = { validLang, reserved };
    const load = (k, d) => { try { return JSON.parse(store?.getItem(k) || 'null') || d; } catch { return d; } };
    this.spins = load('mc.spins', {});        // uid → sa clé de signature, épinglée à la première rencontre (comme pins)
    this.names = new Map(load('mc.names', [])); // nom d'utilisateur → uid du compte qui l'a (le premier vu, ou mon contact)
    this.keep = new Set();                    // comptes à ne jamais oublier (mes contacts, l'équipe)
    this.strong = new Map();                  // uid → administrateur (clés écrites dans le code)
    for (const a of strong || []) if (ID.test(a?.uid || '') && USER.test(a.user || '') && okPub(a.dh) && okPub(a.sig)) { this.strong.set(a.uid, a); this.names.set(a.user, a.uid); this.keep.add(a.uid); }
    this.own = new Set();                     // mes choses publiées ('m:id', 'c:post/id'…) : republiées si quelqu'un les efface
    this.tombs = new Map();                   // 'm:id'… → uid de qui l'a effacée (signé), arrivé avant la chose elle-même
    this.lastTs = new Map();                  // 'l:post/uid', 'f:to/from' → heure du plus récent (« j'aime » puis « je n'aime plus »)
    this.soonT = new Map(); this.soonAt = new Map(); this.healing = new Set();
    this.queued = 0; this.waitBytes = 0;      // ce qui attend la fiche de son auteur, en tout (nombre, taille estimée)
    this.missed = new Map(); this.missedN = 0; // uid → { at, topics } : sans place pour attendre, redemandé plus tard
    this.refetchQ = [];                       // sujets à redemander aux relais (la fiche de leur auteur est arrivée)
    this.count = { likes: 0, comments: 0, fans: 0 }; // ce qui est gardé en mémoire, en tout (voir MAX_ALL)
    this.legacyK = new Set();                 // admis sans signature (ancienne version) : un sujet vidé l'efface, comme avant
    this.seen = new Map();                    // mes choses vues sur un relais, même périmées : leurs morceaux y sont encore
    this.leaving = false;                     // mon compte s'en va : plus rien n'est republié
    this.tag = ''; this.tagOf = '';           // l'empreinte de mon compte (identifiants liés) et l'uid qu'elle concerne
    this.banned = () => false;  // (uid, nom, id de publication) → bloqué par l'équipe (liste signée, js/admin.js)
    this.posts = new Map();     // id → publication
    this.stories = new Map();   // id → story (24 h, ou « à la une »)
    this.sheads = new Map();    // id → empreinte du dernier en-tête lu (pour ne relire que ce qui change)
    this.views = new Map();     // id de ma story → Map(uid → { by, name, ts })
    this.viewSubs = new Map();  // id de ma story → désabonnement
    this.stLikes = new Map();   // id de ma story → Map(uid → { by, name, ts }) : qui l'a aimée
    this.stComs = new Map();    // id d'une story → Map(id → commentaire) : visibles par tous ceux qui la voient
    this.stSubs = new Map();    // id d'une story → désabonnement (j'aime, commentaires)
    this.skeys = new Map();     // id d'une story « amis proches » → sa clé (les miennes et celles qu'on m'a ouvertes)
    this.comments = new Map();  // id de publication → Map(id → commentaire)
    this.likes = new Map();     // id de publication → Map(uid → nom d'utilisateur)
    this.dead = new Set();      // effacées pendant cette session
    this.where = new Map();     // 'm:id', 'c:post/id', 'l:post/uid' → relais qui l'ont
    this.files = new Map();     // id → Promise<Blob|null>
    this.openAt = new Map(); this.healed = new Set();
    try { this.gone = JSON.parse(store?.getItem('mc.gone') || '{}') || {}; } catch { this.gone = {}; }
    this.people = new Map();    // uid → fiche
    try { this.pins = JSON.parse(store?.getItem('mc.pins') || '{}') || {}; } catch { this.pins = {}; }
    this.waiting = new Map();   // uid → messages arrivés avant sa fiche
    this.pairs = new Map();     // uid → clé commune (messages privés)
    this.follows = new Map();   // uid → abonnement à mes messages chez lui (pour savoir s'ils y sont encore)
    this.dmSeen = new Set();
    this.groups = new Map();    // id de groupe → { key, off, seen }
    this.fans = new Map();      // uid → Map(uid de l'abonné → { by, ts }) : qui suit qui
  }
  async open(name) {
    Object.assign(this, await boardKeys(name));
    this.dh = await dhKeys(this.store, this.keys);
    this.sk = await sigKeys(this.store, this.keys);
    const P = this.prefix, me = this.me();
    if (me) { this.names.set(me.user, me.id); this.keep.add(me.id); this.tag = await idTag(me.id); this.tagOf = me.id; } // mon nom est à moi
    // Plafond de réception du fil (voir Budget, net.js) : sur des relais publics, n'importe qui peut y déposer des milliers
    // de messages retenus, et chaque appareil qui s'ouvre les recevrait tous. Au-delà, ce relais est mis en pause pour le fil
    // (1 h, puis 6 h, puis 24 h) ; les salons, les messages privés et les appels ne passent pas par là.
    const lite = !!globalThis.navigator?.connection?.saveData;
    const flood = this.flood = this.bus.budget?.({ name: 'board', limit: lite ? FEED_BUDGET / 3 : FEED_BUDGET, store: this.store, onTrip: (url, until, n) => this.onEvent('flood', { url, until, n }) });
    const lim = flood ? { budget: flood } : undefined;
    this.offs = [
      // les fiches d'abord : les relais les redonnent avant le reste, qui n'a alors presque jamais à attendre
      this.bus.onMatch(P + '/p/+', (t, p, u) => this._profile(t.slice(P.length + 3), p, u), lim),
      this.bus.onMatch(P + '/m/+', (t, p, u) => this._post(t.slice(P.length + 3), p, u), lim),
      this.bus.onMatch(P + '/c/+/+', (t, p, u) => this._comment(t.slice(P.length + 3).split('/'), p, u), lim),
      this.bus.onMatch(P + '/l/+/+', (t, p, u) => this._like(t.slice(P.length + 3).split('/'), p, u), lim),
      this.bus.onMatch(P + '/s/+', (t, p, u) => this._story(t.slice(P.length + 3), p, u), lim),
      this.bus.onMatch(P + '/f/+/+', (t, p, u) => this._fan(t.slice(P.length + 3).split('/'), p, u), lim),
      this.bus.onMatch(P + '/ban/+', (t, p) => this._ban(t.slice(P.length + 5), p), lim),
    ];
    if (me) for (const st of await this.mine.stories()) { if (st.ck) await this._myKey(st); this.watchViews(st.id); }
    if (me) {
      const box = `${P}/x/${me.id}/`;
      this.offs.push(this.bus.onMatch(box + '+/+', (t, p, u) => this._dmIn(...t.slice(box.length).split('/'), p, u)));
      const tb = `${P}/t/${me.id}/`;
      this.offs.push(this.bus.onMatch(tb + '+', (t, p) => this._typing(t.slice(tb.length), p)));
      const rb = `${P}/r/${me.id}/`;
      this.offs.push(this.bus.onMatch(rb + '+', (t, p) => this._readIn(t.slice(rb.length), p)));
      for (const d of await this.mine.dms()) this.follow(d.to.uid);
      this.profile().catch(() => {});
    }
    this.tick = setInterval(() => this._watch(), 1500);
    this.tick.unref?.(); // sous Node (tests) : ne retient pas le programme ; sans effet dans le navigateur
    this.onHide = () => { if (this.namesT) this._flushNames(); }; // la page se ferme : les noms appris sont gardés
    globalThis.addEventListener?.('pagehide', this.onHide);
    return this;
  }
  close() { this.offs?.forEach(f => f()); this.follows.forEach(f => f()); this.follows.clear(); this.viewSubs.forEach(f => f()); this.viewSubs.clear(); this.stSubs.forEach(f => f()); this.stSubs.clear(); for (const g of this.groups.values()) g.off?.(); this.groups.clear(); clearInterval(this.tick); this.soonT.forEach(t => clearTimeout(t)); this.soonT.clear(); if (this.namesT) this._flushNames(); globalThis.removeEventListener?.('pagehide', this.onHide); }
  get online() { return this.bus.clients.some(c => KEEPS(c.url) && c.state === 'open'); }

  /* ----- qui est qui ----- */
  _isMe(uid) { const me = this.me(); return !!me && uid === me.id; }
  // Un nom d'utilisateur appartient à un seul compte sur cet appareil : le mien, ceux de l'équipe, mes contacts (bind),
  // sinon le premier compte vu avec ce nom. Un autre compte qui prend le même nom garde son nom, suivi de « ~ » et de la
  // fin de son identifiant (« ben~3fa9c2d1 ») : il ne peut ni recevoir les messages écrits au premier, ni écrire dans
  // ses conversations, ni prendre sa photo. bind = false : seulement lire (un nom affirmé par un tiers ne lie rien).
  handle(uid, by, bind = true) {
    if (!USER.test(by || '') || !ID.test(uid || '') || this._isMe(uid)) return by;
    let b = this.names.get(by);
    if (!b && bind) { this.names.set(by, uid); this._saveNames(); return by; }
    return !b || b === uid ? by : by + '~' + uid.slice(-8).toLowerCase();
  }
  // l'appli : ce nom est celui de ce compte (un contact, quelqu'un que je suis) ; plus fort que « le premier vu »
  bind(user, uid) {
    const cur = this.names.get(user);
    if (!USER.test(user || '') || !ID.test(uid || '') || this._isMe(uid) || this._isMe(cur) || this.strong.has(cur)) return;
    this.keep.add(uid);
    if (this.names.get(user) !== uid) { this.names.set(user, uid); this._saveNames(); }
  }
  _saveNames() {
    clearTimeout(this.namesT);
    this.namesT = setTimeout(() => this._flushNames(), 800);
    this.namesT.unref?.();
  }
  _flushNames() {
    clearTimeout(this.namesT); this.namesT = 0;
    if (this.names.size > MAX_NAMES) for (const [u, id] of this.names) { if (this.names.size <= MAX_NAMES) break; if (!this.keep.has(id)) this.names.delete(u); }
    try { this.store?.setItem('mc.names', JSON.stringify([...this.names])); } catch { /* plein */ }
  }
  // épingles (clé des messages, clé de signature) : gardées sur l'appareil, en nombre borné
  _pin(map, key, uid, val) {
    map[uid] = val;
    const ks = Object.keys(map);
    if (ks.length > MAX_PINS) for (const k of ks.slice(0, ks.length - MAX_PINS)) if (!this.keep.has(k)) delete map[k];
    try { this.store?.setItem(key, JSON.stringify(map)); } catch { /* plein */ }
  }
  // Ce qui arrive d'un compte attend sa fiche (sa clé de signature est dedans). N'importe qui peut en envoyer : la file
  // est bornée en nombre, en taille (held : ce que l'attente garde en mémoire) et en temps (_expire). Sans place, seul
  // son sujet est gardé (quelques octets) : il sera redemandé aux relais quand la fiche arrivera (_release).
  _author(uid, topic, held, fn) {
    if (this._isMe(uid) || this.people.has(uid)) return fn();
    if (!ID.test(uid || '')) return;
    const w = this.waiting.get(uid) || [], size = 2 * (JSON.stringify(held ?? null)?.length || 0) + 512;
    if (w.length >= 300 || this.queued >= MAX_WAIT || this.waitBytes + size > MAX_WAIT_BYTES) return this._miss(uid, topic);
    w.push({ fn, size, topic, at: Date.now() }); this.waiting.set(uid, w); this.queued++; this.waitBytes += size;
  }
  _miss(uid, topic, at = Date.now()) {
    if (typeof topic !== 'string' || !topic || this.missedN >= MAX_MISSED) return;
    let m = this.missed.get(uid);
    if (!m) this.missed.set(uid, m = { at, topics: new Set() });
    if (m.topics.size >= 300 || m.topics.has(topic)) return;
    m.topics.add(topic); this.missedN++;
  }
  // la fiche de uid est arrivée : ce qui l'attendait passe ; ce qui n'a pas pu attendre est redemandé aux relais
  _release(uid) {
    const w = this.waiting.get(uid);
    if (w) { this.waiting.delete(uid); this.queued -= w.length; for (const e of w) { this.waitBytes -= e.size; e.fn(); } }
    const m = this.missed.get(uid);
    if (m) { this.missed.delete(uid); this.missedN -= m.topics.size; this.refetchQ.push(...m.topics); }
  }
  // (toutes les 1,5 s) ce qui attend depuis trop longtemps (un compte sans fiche : sans doute inventé) ne garde que
  // son sujet ; les sujets oubliés au bout de 10 min ; au plus 60 sujets redemandés à la fois
  _expire(now = Date.now()) {
    for (const [uid, w] of this.waiting) {
      if (now - w[0].at < WAIT_MS) continue;
      this.waiting.delete(uid); this.queued -= w.length;
      for (const e of w) { this.waitBytes -= e.size; this._miss(uid, e.topic, e.at); }
    }
    for (const [uid, m] of this.missed) if (now - m.at > MISSED_MS) { this.missed.delete(uid); this.missedN -= m.topics.size; }
    for (let n = 0; n < 60 && this.refetchQ.length; n++) this.bus.refetch?.(this.refetchQ.shift());
  }
  // 'ok' : signé par ce compte ; 'legacy' : pas signé, mais admis (compte resté sur une ancienne version, ou écrit
  // avant les signatures : old = son heure, pour les messages de groupe et les réactions aux stories) ; false : refusé
  async _authentic(uid, topic, raw, old = 0) {
    const mine = this._isMe(uid), sk = mine ? this.sk?.pub : this.people.get(uid)?.sk;
    if (typeof raw?.s === 'string') return sk && await verifyRec(sk, topic, raw) ? 'ok' : false;
    if (old && old < SIGNED_SINCE) return 'legacy';
    if (mine) return false; // le mien, pas signé : écrit par une ancienne version de l'appli, il sera republié signé
    return !sk && this.people.has(uid) && !this.spins[uid] && Date.now() < LEGACY_UNTIL ? 'legacy' : false;
  }
  async _signed(topic, o) { return this.sk ? signRec(this.sk.priv, topic, o) : o; }
  // un nouvel identifiant (publication, story, commentaire, message de groupe), lié à mon compte
  newId(p) { const me = this.me(); return p + rid() + (me && this.tag && this.tagOf === me.id ? '_' + this.tag : ''); }
  // une de mes choses vue (ou pas) sur un relais : si elle manque ou a été remplacée, elle repart bientôt
  _own(k, url, ok) { this.own.add(k); this._mark(k, url, ok); this._mark(k, url, true, this.seen); if (!ok) this._soon(url); }
  _lost(k, url) { this._mark(k, url, false); if (this.own.has(k)) this._soon(url); }
  // republier ce qui m'appartient sur ce relais, vite mais pas plus d'une fois par minute (pas de guerre sans fin).
  // Avant la première réparation complète (SYNC_MS après la connexion), rien : elle s'en chargera.
  _soon(url) {
    if (!url || this.leaving || !this.healed.has(url) || this.soonT.has(url) || !this.me()) return;
    const wait = Math.max(2000 + Math.random() * 3000, (this.soonAt.get(url) || 0) + 60000 - Date.now());
    const t = setTimeout(() => {
      this.soonT.delete(url);
      if (!this.healed.has(url) || this.leaving) return;   // relais perdu entre-temps : la réparation complète suivra
      if (this.healing.has(url)) return this._soon(url);  // une réparation est en cours : on repasse après
      this.soonAt.set(url, Date.now()); this._heal(url, true).catch(() => {});
    }, wait);
    t.unref?.(); this.soonT.set(url, t);
  }
  _newer(k, ts) {
    const t = this.lastTs.get(k) || 0;
    if (ts < t) return false;
    if (this.lastTs.size > 20000) this.lastTs.clear();
    this.lastTs.set(k, ts); return true;
  }
  // ce qui a été admis sans signature (compte resté sur une ancienne version) : un sujet vidé l'efface, comme avant
  _legacy(k, a) { if (a === 'legacy') { if (this.legacyK.size > 50000) this.legacyK.clear(); this.legacyK.add(k); } else this.legacyK.delete(k); }
  // un sujet vide : le relais a oublié, ou quelqu'un l'a vidé. Ce qui était signé reste ; le reste part, comme avant.
  _empty(k, url, drop) { this._lost(k, url); if (this.legacyK.delete(k)) drop(); }
  // un effacement arrivé avant la chose elle-même (deux relais ne disent pas la même chose) : retenu, en nombre borné
  _early(k, uid) { if (this.tombs.size >= 5000) this.tombs.delete(this.tombs.keys().next().value); this.tombs.set(k, uid); }
  // un effacement signé : seul le compte qui en a le droit compte (apply décide qui, selon la chose effacée)
  _tomb(k, topic, raw, url, apply) {
    if (raw.v !== 1 || !ID.test(raw.uid || '') || !okTs(raw.ts, Date.now())) return this._lost(k, url);
    if (!this._isMe(raw.uid)) this._lost(k, url); // si c'était ma place, un autre compte l'a prise : elle repart
    this._author(raw.uid, topic, raw, async () => {
      if (await this._authentic(raw.uid, topic, raw) !== 'ok') return this._lost(k, url); // un effacement n'est jamais admis sans signature
      if (this._isMe(raw.uid)) {
        if (this.own.has(k)) return this._lost(k, url); // un vieil effacement à moi, alors que je l'ai remise : elle repart
        this._mark('t:' + k, url);
      }
      apply(raw.uid, raw.ts);
    });
  }
  // La fiche d'un autre compte : peut-on la croire ?
  async _trustProfile(uid, topic, raw, p) {
    const strong = this.strong.get(uid);
    if (strong && (!samePub(strong.dh, p.pub) || !samePub(strong.sig, p.sk))) return false; // l'équipe : ses clés sont écrites dans le code
    if (CERT.test(uid) && (!p.sk || await certId(p.pub, p.sk) !== uid)) return false;   // identifiant certifié : il vient de ses clés
    if (this.pins[uid] && this.pins[uid] !== pinOf(p.pub)) return false;                // la clé des messages d'un compte ne change pas
    if (p.sk) return (!this.spins[uid] || this.spins[uid] === pinOf(p.sk)) && verifyRec(p.sk, topic, raw); // ni sa clé de signature
    // pas de clé de signature : un compte resté sur une ancienne version (admis jusqu'à LEGACY_UNTIL), jamais un retour en arrière
    return !strong && !CERT.test(uid) && !this.spins[uid] && Date.now() < LEGACY_UNTIL;
  }
  // Sa clé de signature, reçue dans un de ses messages privés (chiffrés avec notre clé commune : c'est bien lui qui l'a
  // écrite). Plus sûr que « la première fiche vue » : elle remplace une épingle prise sur une fausse fiche.
  _proven(uid, sk) {
    if (!okPub(sk) || this.strong.has(uid) || CERT.test(uid) || this.spins[uid] === pinOf(sk)) return; // déjà sûres
    this.keep.add(uid);
    this._pin(this.spins, 'mc.spins', uid, pinOf(sk));
    const p = this.people.get(uid);
    if (p && !samePub(p.sk, sk)) this.people.set(uid, { ...p, sk: { x: sk.x, y: sk.y } });
  }
  // plus de place : on oublie la fiche la plus ancienne qui n'est ni un contact ni l'équipe
  _evict() { for (const id of this.people.keys()) if (!this.keep.has(id)) { this.people.delete(id); return true; } return false; }
  async _tombstone(topic, only) {
    const me = this.me(); if (!me || !this.key) return false;
    return this.bus.retain(topic, await seal(this.key, await this._signed(topic, { v: 1, del: 1, uid: me.id, ts: Date.now() })), only);
  }
  // qui a publié ceci (pour savoir s'il peut effacer les commentaires et les « j'aime » qui vont avec)
  _ownerOf(id) { return this.own.has('m:' + id) || this.own.has('s:' + id) ? this.me()?.id : this.posts.get(id)?.uid || this.stories.get(id)?.uid || null; }

  /* ----- ce que j'envoie ----- */
  // post = { id, ts, lang, text, place, w, h, filter, speech, thumb, blob, mt }
  // les morceaux d'abord : quand les autres voient la publication, son image est déjà là
  async _chunks(id, blob, only, key = this.key) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_MEDIA) return null;
    const n = chunksOf(bytes.length);
    let sent = false;
    for (let i = 0; i < n; i++) {
      sent = this.bus.retain(`${this.prefix}/d/${id}/${i}`, await sealRaw(key, bytes.subarray(i * CHUNK, (i + 1) * CHUNK)), only) || sent;
      if (i % 4 === 3) await sleep(30);
    }
    return { n, size: bytes.length, sent, hs: await hashesOf(bytes) };
  }
  // la taille et l'empreinte de chaque morceau d'un fichier déjà envoyé (pour republier seulement l'en-tête)
  async _sizes(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return bytes.length && bytes.length <= MAX_MEDIA ? { n: chunksOf(bytes.length), size: bytes.length, hs: await hashesOf(bytes) } : null;
  }
  async put(post, only = KEEPS) {
    if (!this.key || !post?.blob) return false;
    const c = await this._chunks(post.id, post.blob, only);
    if (!c) return false;
    return await this._postHead(post, c, only) && c.sent;
  }
  // seulement l'en-tête d'une publication déjà envoyée : pour y ajouter son empreinte, arrivée après
  async putHead(post, only = KEEPS) {
    if (!this.key || !post?.blob) return false;
    const c = await this._sizes(post.blob);
    return !!c && this._postHead(post, c, only);
  }
  async _postHead(post, c, only) {
    const me = this.me(), topic = `${this.prefix}/m/${post.id}`;
    const meta = {
      v: 1, id: post.id, uid: me.id, by: me.user, name: me.name, color: me.color, av: me.avSmall || '',
      lang: post.lang, ts: post.ts, text: post.text || '', place: post.place || '', w: post.w || 0, h: post.h || 0,
      filter: post.filter || '', thumb: post.thumb || '', mt: (post.mt || post.blob.type || 'image/jpeg').slice(0, 80), n: c.n, size: c.size, hs: c.hs,
    };
    if (post.speech?.length) meta.speech = post.speech;
    if (me.vf) meta.vf = me.vf;
    if (typeof post.emb === 'string' && EMB.test(post.emb)) meta.emb = post.emb;
    this.own.add('m:' + post.id);
    return this.bus.retain(topic, await seal(this.key, await this._signed(topic, meta)), only);
  }
  // la clé d'une de mes stories « amis proches » (gardée sur l'appareil avec elle)
  async _myKey(st) {
    if (this.skeys.has(st.id)) return this.skeys.get(st.id);
    const raw = unb64(st.ck || '');
    if (!raw || raw.length !== 32) return null;
    const k = await storyKey(raw); this.skeys.set(st.id, k);
    return k;
  }
  // story = { id, ts, lang, text, w, h, dur, thumb, blob }
  // « amis proches » : st.ck (sa clé) et st.to = [{ uid, pub }]. La clé part chiffrée pour chacun d'eux seulement
  // (comme un message privé) ; la story, ses morceaux et ses « vu par » sont chiffrés avec elle.
  // « abonnés » (st.fo) : pareil, la liste étant celle de mes abonnés ; elle est republiée quand elle change.
  async putStory(st, only = KEEPS) {
    if (!this.key || !st?.blob || !this.me()) return false;
    const close = !!st.ck;
    const sk = close ? await this._myKey(st) : this.key;
    if (!sk || (close && (!this.dh || !Array.isArray(st.to)))) return false;
    const c = await this._chunks(st.id, st.blob, only, sk);
    if (!c) return false;
    // le son ajouté (facultatif) part à côté, en morceaux, avec la même clé : amis proches compris
    const snd = st.sound && st.sound.size <= MAX_SOUND ? await this._chunks(st.id + '-a', st.sound, only, sk) : null;
    return await this._storyHead(st, c, snd, only) && c.sent;
  }
  // seulement l'en-tête d'une story déjà envoyée (ses morceaux ne changent pas) : pour une nouvelle liste de destinataires
  // (ou pour la republier, signée, quand ses morceaux sont encore sur le relais)
  async storyHead(st, only = KEEPS) {
    if (!this.key || !st?.blob || !this.me() || (st.ck && !Array.isArray(st.to))) return false;
    const c = await this._sizes(st.blob), snd = st.sound && st.sound.size <= MAX_SOUND ? await this._sizes(st.sound) : null;
    if (!c || (st.ck && !await this._myKey(st))) return false;
    return this._storyHead(st, c, snd, only);
  }
  async _storyHead(st, c, snd, only) {
    const close = !!st.ck, sk = close ? await this._myKey(st) : this.key;
    const me = this.me(), topic = `${this.prefix}/s/${st.id}`;
    const meta = {
      v: 1, id: st.id, uid: me.id, by: me.user, name: me.name, color: me.color, av: me.avSmall || '',
      lang: st.lang, ts: st.ts, text: st.text || '', w: st.w || 0, h: st.h || 0, dur: Math.round(st.dur || 0), thumb: st.thumb || '',
      mt: (st.mt || st.blob.type || 'image/jpeg').slice(0, 80), n: c.n, size: c.size, hs: c.hs,
    };
    if (snd) meta.au = { mt: (st.sound.type || 'audio/mp4').slice(0, 80), n: snd.n, size: snd.size, ms: Math.min(SOUND_MS, Math.round(st.sms || 0)), hs: snd.hs };
    if (me.vf) meta.vf = me.vf;
    if (cleanHl(st.hl)) meta.hl = cleanHl(st.hl);
    this.watchViews(st.id);
    let out = meta;
    if (close) {
      const raw = unb64(st.ck), keys = {};
      for (const p of st.to.slice(0, st.fo ? MAX_FANS : MAX_CLOSE)) {
        if (!ID.test(p?.uid || '') || !okPub(p.pub) || p.uid === me.id) continue;
        keys[p.uid] = b64(await sealRaw(await this._pair(p.uid, p.pub), raw));
      }
      out = { v: 1, cf: 1, id: st.id, from: me.id, keys, box: b64(await seal(sk, meta)) };
      if (st.fo) out.fo = 1;
    }
    this.own.add('s:' + st.id);
    return this.bus.retain(topic, await seal(this.key, await this._signed(topic, out)), only);
  }
  // an : nombre de morceaux du son ajouté (0 sans son) ; tomb = false : story arrivée au bout de ses 24 h (rien à dire aux autres)
  async dropStory(id, n, only = KEEPS, an = 0, tomb = true) {
    const P = this.prefix, none = new Uint8Array(0);
    this.own.delete('s:' + id);
    if (tomb) await this._tombstone(`${P}/s/${id}`, only); else this.bus.retain(`${P}/s/${id}`, none, only);
    for (let i = 0; i < n; i++) this.bus.retain(`${P}/d/${id}/${i}`, none, only);
    for (let i = 0; i < an; i++) this.bus.retain(`${P}/d/${id}-a/${i}`, none, only);
    for (const uid of this.views.get(id)?.keys() || []) this.bus.retain(`${P}/v/${id}/${uid}`, none, only);
    for (const uid of this.stLikes.get(id)?.keys() || []) this.bus.retain(`${P}/k/${id}/${uid}`, none, only);
    for (const cid of this.stComs.get(id)?.keys() || []) this.bus.retain(`${P}/q/${id}/${cid}`, none, only);
    this.viewSubs.get(id)?.(); this.viewSubs.delete(id); this.views.delete(id); this.skeys.delete(id);
    this._unwatchStory(id);
  }
  /* ----- « J'aime » et commentaires d'une story ----- */
  // Chiffrés avec la clé de la story : ceux d'une story « amis proches » ne se lisent qu'entre amis proches.
  // Le « j'aime » ne compte que pour l'auteur ; les commentaires, tous ceux qui voient la story les voient.
  async storyLike(id, on, only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !ID.test(id || '')) return false;
    const t = `${this.prefix}/k/${id}/${me.id}`, k = this.skeys.get(id) || this.key;
    const rec = on ? { v: 1, uid: me.id, by: me.user, name: me.name, ts: Date.now() } : { v: 1, del: 1, uid: me.id, ts: Date.now() };
    return this.bus.retain(t, await seal(k, await this._signed(t, rec)), only);
  }
  // c = { id, story, text, lang, ts }
  async storyComment(c, only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !ID.test(c?.id || '') || !ID.test(c.story || '')) return false;
    const m = { v: 1, id: c.id, post: c.story, uid: me.id, by: me.user, name: me.name, color: me.color, av: (me.avSmall || '').length < 12000 ? me.avSmall || '' : '', lang: c.lang, ts: c.ts, text: c.text };
    let map = this.stComs.get(c.story);
    if (!map) this.stComs.set(c.story, map = new Map());
    map.set(c.id, { ...m }); // le mien : tout de suite à l'écran
    const t = `${this.prefix}/q/${c.story}/${c.id}`;
    return this.bus.retain(t, await seal(this.skeys.get(c.story) || this.key, await this._signed(t, m)), only);
  }
  // effacer un commentaire (le mien, ou n'importe lequel sur ma story) : un effacement signé
  async storyUncomment(story, cid, only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !ID.test(story || '') || !ID.test(cid || '')) return false;
    if (this.stComs.get(story)?.delete(cid)) this.onEvent('scomment', story);
    const t = `${this.prefix}/q/${story}/${cid}`;
    return this.bus.retain(t, await seal(this.skeys.get(story) || this.key, await this._signed(t, { v: 1, del: 1, uid: me.id, ts: Date.now() })), only);
  }
  // une réaction à une story (vue, « j'aime », commentaire) : chiffrée avec la clé de la story, signée par son auteur
  async _reaction(id, p) {
    if (!p?.length) return null; // un relais qui oublie n'efface rien
    const r = await unseal(this.skeys.get(id) || this.key, p);
    return r && typeof r === 'object' && r.v === 1 ? r : null;
  }
  // suivre les « j'aime » (seulement sur mes stories) et les commentaires d'une story
  watchStory(id, mine = false) {
    if (!this.key || !ID.test(id || '') || this.stSubs.has(id)) return;
    const P = this.prefix, offs = [];
    const qb = `${P}/q/${id}/`;
    // une réaction n'a de sens que pendant la vie d'une story (24 h) : plus vieille, elle est ignorée
    const fresh = ts => Date.now() - ts <= STORY_MS + 36e5;
    offs.push(this.bus.onMatch(qb + '+', async (t, p) => {
      const cid = t.slice(qb.length);
      if (!ID.test(cid)) return;
      const r = await this._reaction(id, p); if (!r) return;
      if (r.del === 1) return this._tomb('q:' + id + '/' + cid, t, r, null, signer => {
        const c = this.stComs.get(id)?.get(cid);
        if (c && (signer === c.uid || signer === this._ownerOf(id)) && this.stComs.get(id).delete(cid)) this.onEvent('scomment', id);
      });
      if (this.stComs.get(id)?.has(cid)) return;
      const c = cleanComment(r, this.opts);
      if (!c || c.id !== cid || c.post !== id || !fresh(c.ts) || !await ownsId(c.uid, cid)) return;
      this._author(c.uid, t, r, async () => {
        if (!await this._authentic(c.uid, t, r, c.ts) || this.banned(c.uid, c.by)) return;
        let m = this.stComs.get(id);
        if (!m) this.stComs.set(id, m = new Map());
        if (m.has(cid) || m.size >= 300) return;
        c.by = this.handle(c.uid, c.by);
        m.set(cid, c);
        this.onEvent('scomment', id, c);
      });
    }));
    if (mine) {
      const kb = `${P}/k/${id}/`;
      offs.push(this.bus.onMatch(kb + '+', async (t, p) => {
        const uid = t.slice(kb.length);
        if (!ID.test(uid) || this._isMe(uid)) return;
        const l = await this._reaction(id, p); if (!l) return;
        if (l.del === 1) return this._tomb('k:' + id + '/' + uid, t, l, null, (signer, ts) => {
          if (signer === uid && this._newer('k:' + id + '/' + uid, ts) && this.stLikes.get(id)?.delete(uid)) this.onEvent('slike', id);
        });
        if (l.uid !== uid || !USER.test(l.by || '') || !okTs(l.ts, Date.now()) || !fresh(l.ts) || this.stLikes.get(id)?.has(uid)) return;
        this._author(uid, t, l, async () => {
          if (!await this._authentic(uid, t, l, l.ts) || !this._newer('k:' + id + '/' + uid, l.ts)) return;
          let m = this.stLikes.get(id);
          if (!m) this.stLikes.set(id, m = new Map());
          if (m.size >= 1000 || m.has(uid)) return;
          m.set(uid, { by: this.handle(uid, l.by), name: str(l.name, 40).trim() || l.by, ts: l.ts });
          this.onEvent('slike', id, uid);
        });
      }));
    }
    this.stSubs.set(id, () => offs.forEach(f => f()));
  }
  _unwatchStory(id) { this.stSubs.get(id)?.(); this.stSubs.delete(id); this.stLikes.delete(id); this.stComs.delete(id); }
  // j'ai vu sa story : il le saura (« vu par »)
  async view(id, only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !ID.test(id || '') || !this.stories.has(id)) return false;
    const t = `${this.prefix}/v/${id}/${me.id}`;
    return this.bus.retain(t, await seal(this.skeys.get(id) || this.key, await this._signed(t, { v: 1, uid: me.id, by: me.user, name: me.name, ts: Date.now() })), only);
  }
  // qui a vu ma story
  watchViews(id) {
    this.watchStory(id, true); // et qui l'a aimée, et ses commentaires
    if (!this.key || !ID.test(id || '') || this.viewSubs.has(id)) return;
    const base = `${this.prefix}/v/${id}/`;
    this.viewSubs.set(id, this.bus.onMatch(base + '+', async (t, p) => {
      const uid = t.slice(base.length);
      if (!ID.test(uid) || this._isMe(uid) || this.views.get(id)?.has(uid)) return;
      const v = await this._reaction(id, p);
      if (!v || v.uid !== uid || !USER.test(v.by || '') || !okTs(v.ts, Date.now()) || Date.now() - v.ts > STORY_MS + 36e5) return;
      this._author(uid, t, v, async () => {
        if (!await this._authentic(uid, t, v, v.ts)) return;
        let m = this.views.get(id);
        if (!m) this.views.set(id, m = new Map());
        if (m.has(uid) || m.size >= 1000) return;
        m.set(uid, { by: this.handle(uid, v.by), name: str(v.name, 40).trim() || v.by, ts: v.ts });
        this.onEvent('view', id, m.get(uid));
      });
    }));
  }
  // effacer ma publication : un effacement signé à sa place (les autres ne prennent que celui de l'auteur),
  // ses morceaux vidés ; ses commentaires et ses « j'aime » partent avec elle (effacés par moi, l'auteure de la publication)
  async drop(id, n) {
    this.gone[id] = { n, ts: Date.now() }; this._saveGone();
    this.dead.add(id); this.posts.delete(id); this.own.delete('m:' + id);
    const P = this.prefix, jobs = [this._erase(id, n, KEEPS)];
    for (const cid of this.comments.get(id)?.keys() || []) jobs.push(this._tombstone(`${P}/c/${id}/${cid}`, KEEPS));
    for (const uid of this.likes.get(id)?.keys() || []) jobs.push(this._tombstone(`${P}/l/${id}/${uid}`, KEEPS));
    this.count.comments -= this.comments.get(id)?.size || 0; this.count.likes -= this.likes.get(id)?.size || 0;
    this.comments.delete(id); this.likes.delete(id);
    await Promise.all(jobs);
  }
  async _erase(id, n, only) {
    const P = this.prefix, none = new Uint8Array(0);
    await this._tombstone(`${P}/m/${id}`, only);
    for (let i = 0; i < n; i++) this.bus.retain(`${P}/d/${id}/${i}`, none, only);
  }
  // Ma fiche : les autres comptes peuvent me trouver et m'écrire (ma clé des messages et ma clé de signature sont
  // dedans). Elle est signée par ma clé de signature : une fiche modifiée en route ne passe pas.
  async profile(only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !this.dh || !this.sk) return false;
    const m = { v: 1, uid: me.id, by: me.user, name: me.name, color: me.color, av: (me.avSmall || '').length < 12000 ? me.avSmall || '' : '', lang: me.lang, ts: Date.now(), pub: this.dh.pub, sk: this.sk.pub };
    if (me.vf) m.vf = me.vf;
    const pinned = cleanPinned(me.pinned); if (pinned.length) m.pinned = pinned;
    this.profileTs = m.ts;
    const t = `${this.prefix}/p/${me.id}`;
    this.own.add('p:' + me.id);
    return this.bus.retain(t, await seal(this.key, await this._signed(t, m)), only);
  }
  _pair(uid, pub) {
    const k = uid + ':' + pub.x;
    if (!this.pairs.has(k)) this.pairs.set(k, pairKey(this.dh.priv, pub));
    return this.pairs.get(k);
  }
  // to = { uid, pub } ; msg = { id, ts, lang, kind, text, sticker, emoji, dur, w, h, blob }
  async dm(to, msg, only = KEEPS) {
    const me = this.me();
    if (!this.key || !this.dh || !me || !ID.test(to?.uid || '') || !okPub(to.pub) || !ID.test(msg?.id || '')) return false;
    const k = await this._pair(to.uid, to.pub), P = this.prefix;
    const body = { kind: msg.kind || 'text' };
    for (const f of DM_FIELDS) if (msg[f] !== undefined && msg[f] !== '') body[f] = msg[f];
    if (this.sk) body.sk = this.sk.pub; // ma clé de signature, prouvée par notre clé commune (voir _proven)
    let sent = true;
    if (msg.blob) {
      const bytes = new Uint8Array(await msg.blob.arrayBuffer());
      if (!bytes.length || bytes.length > MAX_MEDIA) return false;
      const n = chunksOf(bytes.length);
      Object.assign(body, { mt: (msg.blob.type || '').slice(0, 80), n, size: bytes.length });
      sent = false;
      for (let i = 0; i < n; i++) {
        sent = this.bus.retain(`${P}/xd/${msg.id}/${i}`, await sealRaw(k, bytes.subarray(i * CHUNK, (i + 1) * CHUNK)), only) || sent;
        if (i % 4 === 3) await sleep(30);
      }
    }
    const head = { v: 1, id: msg.id, from: me.id, to: to.uid, lang: msg.lang || me.lang, ts: msg.ts || Date.now(), box: b64(await sealRaw(k, enc.encode(JSON.stringify(body)))) };
    this.follow(to.uid);
    return this.bus.retain(`${P}/x/${to.uid}/${me.id}/${msg.id}`, await seal(this.key, head), only) && sent;
  }
  // « … écrit » : un signal éphémère (jamais retenu par les relais), lisible par les deux comptes seulement
  async typing(to, on) {
    const me = this.me();
    if (!this.key || !this.dh || !me || !ID.test(to?.uid || '') || !okPub(to.pub)) return false;
    const k = await this._pair(to.uid, to.pub);
    const box = b64(await sealRaw(k, enc.encode(JSON.stringify({ on: !!on, ts: Date.now() }))));
    return this.bus.publish(`${this.prefix}/t/${to.uid}/${me.id}`, await seal(this.key, { v: 1, from: me.id, to: to.uid, box }));
  }
  async _typing(from, payload) {
    const me = this.me(), p = this.people.get(from);
    if (!me || !p || !ID.test(from || '') || !payload?.length) return;
    const h = await unseal(this.key, payload);
    if (!h || h.v !== 1 || h.from !== from || h.to !== me.id || typeof h.box !== 'string' || h.box.length > 400) return;
    const raw = await unsealRaw(await this._pair(from, p.pub), unb64(h.box) || new Uint8Array(0));
    if (!raw) return; // pas vraiment de lui
    let b; try { b = parseNet(dec.decode(raw)); } catch { return; }
    if (typeof b?.on !== 'boolean' || !Number.isFinite(b.ts) || Math.abs(Date.now() - b.ts) > 30e3) return; // trop vieux : ignoré
    this.onEvent('typing', from, b.on);
  }
  // « Vu » : jusqu'où j'ai lu ses messages (retenu : il le saura même s'il n'est pas là), lisible par nous deux seulement
  async read(to, ts) {
    const me = this.me();
    if (!this.key || !this.dh || !me || !ID.test(to?.uid || '') || !okPub(to.pub) || !okTs(ts, Date.now())) return false;
    const k = await this._pair(to.uid, to.pub);
    const box = b64(await sealRaw(k, enc.encode(JSON.stringify({ ts, at: Date.now() }))));
    return this.bus.retain(`${this.prefix}/r/${to.uid}/${me.id}`, await seal(this.key, { v: 1, from: me.id, to: to.uid, box }), KEEPS);
  }
  async _readIn(from, payload) {
    const me = this.me();
    if (!me || !ID.test(from || '') || !payload?.length) return;
    const h = await unseal(this.key, payload);
    if (!h || h.v !== 1 || h.from !== from || h.to !== me.id || typeof h.box !== 'string' || h.box.length > 400) return;
    this._author(from, `${this.prefix}/r/${me.id}/${from}`, h, async () => {
      const p = this.people.get(from); if (!p) return;
      const raw = await unsealRaw(await this._pair(from, p.pub), unb64(h.box) || new Uint8Array(0));
      if (!raw) return; // pas vraiment de lui
      let b; try { b = parseNet(dec.decode(raw)); } catch { return; }
      if (!okTs(b?.ts, Date.now())) return;
      this.onEvent('read', from, b.ts);
    });
  }

  /* Groupes : une clé à eux (donnée à chacun dans un message privé), un sujet par message, retenu 14 jours */
  async joinGroup(gid, keyB64) {
    if (!GID.test(gid || '') || !GKEY.test(keyB64 || '') || this.groups.has(gid) || !this.key) return false;
    const key = await crypto.subtle.importKey('raw', unb64(keyB64), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const g = { key, seen: new Set() }, base = `${this.prefix}/g/${gid}/`;
    this.groups.set(gid, g);
    g.off = this.bus.onMatch(base + '+', (t, p) => this._gmsg(gid, t.slice(base.length), p));
    return true;
  }
  leaveGroup(gid) { const g = this.groups.get(gid); g?.off?.(); this.groups.delete(gid); }
  // un de mes messages effacé : les relais l'oublient (ceux qui arrivent plus tard ne le reçoivent plus)
  gErase(gid, id) {
    if (!this.groups.has(gid) || !ID.test(id || '')) return false;
    return this.bus.retain(`${this.prefix}/g/${gid}/${id}`, new Uint8Array(0), KEEPS);
  }
  // msg = { id, ts, lang, kind: 'text' | 'sticker' | 'add' | 'sys', text, sticker, emoji, members }
  // Un message de groupe est chiffré avec la clé du groupe (seuls les membres le lisent) ET signé par son auteur :
  // un membre ne peut pas écrire au nom d'un autre.
  async gsend(gid, msg) {
    const g = this.groups.get(gid), me = this.me();
    if (!g || !me || !ID.test(msg?.id || '')) return false;
    const m = { v: 1, id: msg.id, from: me.id, by: me.user, name: me.name, lang: msg.lang || me.lang, ts: msg.ts || Date.now(), kind: msg.kind || 'text' };
    for (const f of ['text', 'sticker', 'emoji', 'members', 'code', 'video', 'opts', 'multi', 'ref', 'pick', 'picks', 'dur', 'rp', 'rpt', 'ttl', 'fw', 'admins', 'gav', 'fn', 'lat', 'lon', 'acc']) if (msg[f] !== undefined && msg[f] !== '') m[f] = msg[f];
    // un message vocal : le son part en morceaux chiffrés avec la clé du groupe (comme dans un message privé), avant l'en-tête
    if (msg.blob) {
      const bytes = new Uint8Array(await msg.blob.arrayBuffer());
      if (!bytes.length || bytes.length > MAX_MEDIA) return false;
      const n = chunksOf(bytes.length);
      Object.assign(m, { mt: (msg.blob.type || '').slice(0, 80), n, size: bytes.length, hs: await hashesOf(bytes) });
      for (let i = 0; i < n; i++) {
        this.bus.retain(`${this.prefix}/g/${gid}/f/${msg.id}/${i}`, await sealRaw(g.key, bytes.subarray(i * CHUNK, (i + 1) * CHUNK)), KEEPS);
        if (i % 4 === 3) await sleep(30);
      }
    }
    const t = `${this.prefix}/g/${gid}/${msg.id}`;
    return this.bus.retain(t, await sealRaw(g.key, enc.encode(JSON.stringify(await this._signed(t, m)))), KEEPS);
  }
  async _gmsg(gid, id, payload) {
    const g = this.groups.get(gid);
    if (!g || !ID.test(id || '') || !payload?.length || g.seen.has(id)) return;
    const raw = await unsealRaw(g.key, payload);
    if (!raw) return;
    let m; try { m = parseNet(dec.decode(raw)); } catch { return; }
    const now = Date.now();
    if (!m || m.v !== 1 || m.id !== id || !ID.test(m.from || '') || !USER.test(m.by || '') || !okTs(m.ts, now) || now - m.ts > DM_DAYS * 864e5) return;
    if (this.opts.validLang?.(m.lang) === false || !['text', 'sticker', 'add', 'sys', 'call', 'poll', 'vote', 'voice', 'react', 'edit', 'del', 'timer', 'pin', 'meta', 'admin', 'kick', 'file', 'loc'].includes(m.kind)) return;
    const o = { id, gid, from: m.from, by: m.by, name: str(m.name, 40).trim() || m.by, lang: m.lang, ts: m.ts, kind: m.kind };
    const text = str(m.text, 1000).trim();
    if (text) o.text = text;
    if (m.kind === 'text' && !text) return;
    if (m.kind === 'sticker') {
      if (typeof m.sticker === 'string' && /^[\w-]{1,20}$/.test(m.sticker)) o.sticker = m.sticker;
      else if (typeof m.emoji === 'string' && m.emoji.trim() && m.emoji.length <= 16) o.emoji = m.emoji.trim();
      else return;
    }
    // un appel de groupe : son code (tiré au hasard, 12 caractères) et vocal ou vidéo
    if (m.kind === 'call') { if (typeof m.code !== 'string' || !/^[a-z0-9]{12}$/.test(m.code)) return; o.code = m.code; o.video = m.video === true; }
    // un sondage : la question, 2 à 6 réponses différentes, et si on peut en choisir plusieurs ;
    // un vote : quel sondage, et toutes mes réponses (vide = je retire mon vote ; « pick » seul : ancienne version, une réponse ou -1)
    if (m.kind === 'poll') { const l = cleanOpts(m.opts); if (!text || !l) return; o.opts = l; if (m.multi === true) o.multi = true; }
    if (m.kind === 'vote') { const p = cleanPicks(m); if (!ID.test(m.ref || '') || !p) return; o.ref = m.ref; o.picks = p; }
    // une réaction (sans emoji : retirée) ; corriger ou effacer un de mes messages (l'appli vérifie que c'est bien le mien)
    if (m.kind === 'react') { if (!ID.test(m.ref || '') || (m.emoji !== undefined && !REACTS.includes(m.emoji))) return; o.ref = m.ref; o.emoji = m.emoji || ''; }
    if (m.kind === 'edit' || m.kind === 'del') { if (!ID.test(m.ref || '') || (m.kind === 'edit' && !text)) return; o.ref = m.ref; }
    if (['text', 'voice', 'sticker', 'file', 'loc'].includes(m.kind)) cleanReply(m, o);
    if (['text', 'voice', 'sticker', 'poll', 'file', 'loc'].includes(m.kind)) cleanExtra(m, o);
    if (m.kind === 'loc' && !cleanLoc(m, o)) return;
    // un fichier : son nom, et le fichier lui-même en morceaux vérifiés (toujours « application/octet-stream »)
    if (m.kind === 'file') {
      const fn = cleanFn(m.fn);
      if (!fn || m.mt !== FILE_MT || !int(m.size, 1, MAX_MEDIA) || m.n !== chunksOf(m.size) || !okHs(m.hs, m.n)) return;
      Object.assign(o, { fn, mt: m.mt, n: m.n, size: m.size, hs: m.hs });
    }
    // la gestion du groupe (l'appli vérifie que l'auteur en est administrateur) : messages éphémères, message épinglé,
    // nom et photo, administrateurs, membres retirés
    if (m.kind === 'timer') { if (!TTLS.includes(m.ttl)) return; o.ttl = m.ttl; }
    if (m.kind === 'pin') { if (m.ref !== undefined && !ID.test(m.ref)) return; o.ref = m.ref || ''; }
    if (m.kind === 'meta') {
      const name = str(m.text, 60).trim(); if (!name) return; o.text = name;
      if (m.gav === '-') o.gav = '-'; else if (m.gav !== undefined) { if (!okGav(m.gav)) return; o.gav = m.gav; }
    }
    if (m.kind === 'admin') { const l = cleanAdmins(m.admins); if (!l) return; o.admins = l; }
    if (m.kind === 'kick') { const l = cleanMembers(m.members); if (!l) return; o.members = l; }
    // un message vocal : sa durée, ce qui a été dit (pour le traduire) et son fichier (un son, en morceaux vérifiés) ;
    // sans fichier (Android muet pendant la reconnaissance), il faut au moins le texte
    if (m.kind === 'voice') {
      o.dur = int(m.dur, 0, 3600e3) ? m.dur : 0;
      if (m.n !== undefined) {
        if (typeof m.mt !== 'string' || !AUD.test(m.mt) || !int(m.size, 1, MAX_MEDIA) || m.n !== chunksOf(m.size) || !okHs(m.hs, m.n)) return;
        Object.assign(o, { mt: m.mt, n: m.n, size: m.size, hs: m.hs });
      } else if (!text) return;
    }
    if (m.kind === 'add') { const l = cleanMembers(m.members); if (!l) return; o.members = l.map(x => ({ ...x, by: this.handle(x.uid, x.by, false) })); }
    const t = `${this.prefix}/g/${gid}/${id}`;
    if (!await ownsId(m.from, id)) return; // un membre ne prend pas la place du message d'un autre
    this._author(m.from, t, m, async () => {
      if (g.seen.has(id) || !await this._authentic(m.from, t, m, m.ts)) return; // signé par celui qu'il dit être
      g.seen.add(id);
      o.by = this.handle(m.from, m.by);
      this.onEvent('gmsg', o);
    });
  }
  // mon compte s'en va : à la place de ma fiche, un effacement signé (les autres appareils l'oublient aussi), et plus
  // rien n'est republié d'ici
  async forget() {
    const me = this.me(); if (!me || !this.key) return false;
    this.leaving = true; this.own.clear();
    this.soonT.forEach(t => clearTimeout(t)); this.soonT.clear();
    return this._tombstone(`${this.prefix}/p/${me.id}`, KEEPS);
  }
  // La liste des comptes et publications bloqués par un administrateur : signée par lui (vérifiée par l'appli,
  // js/admin.js), chiffrée avec la clé de l'espace comme le reste. N'importe qui peut la republier telle quelle
  // si les relais l'ont oubliée : la signature ne change pas.
  async _ban(uid, payload) {
    if (!ID.test(uid || '') || !payload?.length || payload.length > 600000) return;
    const o = await unseal(this.key, payload);
    if (o && typeof o.d === 'string' && typeof o.sig === 'string' && o.d.length < 500000 && o.sig.length < 200) this.onEvent('ban', uid, { d: o.d, sig: o.sig });
  }
  async putBan(uid, signed, only = KEEPS) {
    if (!this.key || !ID.test(uid || '')) return false;
    return this.bus.retain(`${this.prefix}/ban/${uid}`, await seal(this.key, { d: signed.d, sig: signed.sig }), only);
  }
  // ce qui est déjà là d'un compte qu'on vient de bloquer
  dropBanned() {
    for (const [id, m] of this.posts) if (this.banned(m.uid, m.by, id)) this.posts.delete(id);
    for (const [id, m] of this.stories) if (this.banned(m.uid, m.by)) { this.stories.delete(id); this.skeys.delete(id); }
    for (const m of this.comments.values()) for (const [cid, c] of m) if (this.banned(c.uid, c.by)) { m.delete(cid); this.count.comments--; }
  }
  // la sauvegarde de mon compte (chiffrée avec la clé tirée de mes 12 mots) ; data vide = l'effacer
  async putBackup(bkId, bkKey, data, only = KEEPS) {
    if (!this.key || !BKID.test(bkId || '')) return false;
    return this.bus.retain(`${this.prefix}/rb/${bkId}`, data ? await seal(bkKey, { v: 1, ts: Date.now(), ...data }) : new Uint8Array(0), only);
  }
  dmErase(toUid, id, n = 0, only = KEEPS) {
    const me = this.me(), P = this.prefix, none = new Uint8Array(0);
    if (!me || !this.key) return;
    this.bus.retain(`${P}/x/${toUid}/${me.id}/${id}`, none, only);
    for (let i = 0; i < n; i++) this.bus.retain(`${P}/xd/${id}/${i}`, none, only);
  }
  // je regarde si mes messages sont encore chez lui (sinon, je les republie : voir _heal)
  follow(uid) {
    const me = this.me();
    if (!me || !this.key || !ID.test(uid || '') || this.follows.has(uid)) return;
    const base = `${this.prefix}/x/${uid}/${me.id}/`;
    // le relais redonne mon message : il est chez lui (évènement « dmsent » : l'appli retire « en attente du réseau », y compris
    // quand c'est la réparation qui l'a renvoyé plus tard, après la reconnexion)
    this.follows.set(uid, this.bus.onMatch(base + '+', (t, p, u) => { const id = t.slice(base.length); this._mark('x:' + id, u, p.length > 0); if (p.length) this.onEvent('dmsent', id); }));
  }

  // c = { id, post, text, lang, ts }
  /* ----- abonnements ----- */
  // je suis (ou ne suis plus) le compte uid ; public dans l'espace partagé, comme le nombre d'abonnés ailleurs
  // « je ne suis plus » est un effacement signé : personne d'autre ne peut me désabonner
  async followUser(uid, on, only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !ID.test(uid || '') || uid === me.id) return false;
    const t = `${this.prefix}/f/${uid}/${me.id}`, k = `f:${uid}/${me.id}`;
    if (!on) { if (this.fans.get(uid)?.delete(me.id)) this.count.fans--; this.own.delete(k); return this._tombstone(t, only); }
    this.own.add(k);
    return this.bus.retain(t, await seal(this.key, await this._signed(t, { v: 1, uid: me.id, by: me.user, to: uid, ts: Date.now() })), only);
  }
  fansOf(uid) { return this.fans.get(uid) || new Map(); }
  // les comptes que uid suit
  followingOf(uid) { const o = []; for (const [to, m] of this.fans) if (m.has(uid)) o.push(to); return o; }
  async _fan([to, from], payload, url) {
    if (!ID.test(to || '') || !ID.test(from || '')) return;
    const k = `f:${to}/${from}`, t = `${this.prefix}/f/${to}/${from}`;
    if (!payload.length) return this._lost(k, url); // un relais qui oublie ne désabonne personne
    const raw = await unseal(this.key, payload);
    if (raw?.del === 1) return this._tomb(k, t, raw, url, (signer, ts) => {
      if (signer !== from || !this._newer(k, ts)) return; // seul l'abonné lui-même se désabonne
      if (this.fans.get(to)?.delete(from)) { this.count.fans--; this.onEvent('fan', to, from, false); }
    });
    const f = cleanFan(raw);
    if (!f || f.to !== to || f.uid !== from) return this._lost(k, url); // le sujet et le contenu doivent dire la même chose
    if (this.fans.get(to)?.get(from)?.ts >= f.ts && !this._isMe(from)) return; // déjà vu (un autre relais le redonne)
    this._author(from, t, raw, async () => {
      const a = await this._authentic(from, t, raw);
      if (!a) return this._lost(k, url);
      if (!this._newer(k, f.ts)) return; // plus vieux que le dernier vu (désabonnement venu après) : rejoué, ignoré
      if (this._isMe(from)) this._own(k, url, a === 'ok');
      let m = this.fans.get(to);
      if (!m) { if (this.fans.size >= 20000) return; this.fans.set(to, m = new Map()); }
      if (m.size >= 50000 || m.has(from) || (this.count.fans >= MAX_ALL.fans && !this._isMe(to))) return;
      m.set(from, { by: this.handle(from, f.by), ts: f.ts }); this.count.fans++;
      this.onEvent('fan', to, from, true);
    });
  }
  async comment(c, only = KEEPS) {
    if (!this.key) return false;
    const me = this.me(), t = `${this.prefix}/c/${c.post}/${c.id}`;
    const m = { v: 1, id: c.id, post: c.post, uid: me.id, by: me.user, name: me.name, color: me.color, av: me.avSmall || '', lang: c.lang, ts: c.ts, text: c.text };
    this.own.add(`c:${c.post}/${c.id}`);
    return this.bus.retain(t, await seal(this.key, await this._signed(t, m)), only);
  }
  // effacer un de mes commentaires (ou un commentaire sur ma publication)
  async uncomment(post, cid, only = KEEPS) {
    if (!this.key || !ID.test(post || '') || !ID.test(cid || '')) return false;
    this.own.delete(`c:${post}/${cid}`);
    if (this.comments.get(post)?.delete(cid)) { this.count.comments--; this.onEvent('comment', post); }
    return this._tombstone(`${this.prefix}/c/${post}/${cid}`, only);
  }
  async like(postId, on, only = KEEPS) {
    if (!this.key || !ID.test(postId)) return false;
    const me = this.me(), t = `${this.prefix}/l/${postId}/${me.id}`, k = `l:${postId}/${me.id}`;
    if (!on) { if (this.likes.get(postId)?.delete(me.id)) this.count.likes--; this.own.delete(k); return this._tombstone(t, only); }
    this.own.add(k);
    return this.bus.retain(t, await seal(this.key, await this._signed(t, { v: 1, uid: me.id, by: me.user, post: postId, ts: Date.now() })), only);
  }
  // nombre de « j'aime » venus des autres comptes
  likeCount(postId) { const m = this.likes.get(postId), me = this.me()?.id; let n = 0; if (m) for (const u of m.keys()) if (u !== me) n++; return n; }

  /* ----- la photo ou la vidéo d'une publication, rassemblée depuis ses morceaux ----- */
  file(id) {
    if (this.files.has(id)) return this.files.get(id);
    const m = this.posts.get(id) || this.stories.get(id);
    if (!m || !this.key) return Promise.resolve(null);
    return this._gather(id, `${this.prefix}/d/${id}/`, m, this.skeys.get(id) || this.key);
  }
  // le son ajouté à une story d'un autre compte (null : pas de son, ou pas encore arrivé)
  storySound(id) {
    const k = id + '-a';
    if (this.files.has(k)) return this.files.get(k);
    const m = this.stories.get(id);
    if (!m?.au || !this.key) return Promise.resolve(null);
    return this._gather(k, `${this.prefix}/d/${k}/`, m.au, this.skeys.get(id) || this.key);
  }
  // le son d'un message vocal de groupe : m = { id, n, size, mt, hs }
  gFile(gid, m) {
    const g = this.groups.get(gid), k = 'g:' + m?.id;
    if (!g || !ID.test(m?.id || '') || !m.n) return Promise.resolve(null);
    if (this.files.has(k)) return this.files.get(k);
    return this._gather(k, `${this.prefix}/g/${gid}/f/${m.id}/`, m, g.key);
  }
  // la photo, la vidéo ou le son d'un message privé reçu : m = { id, from, n, size, mt }
  async dmFile(m) {
    const p = this.people.get(m.from);
    if (!p || !this.key || !this.dh) return null;
    if (this.files.has(m.id)) return this.files.get(m.id);
    return this._gather(m.id, `${this.prefix}/xd/${m.id}/`, m, await this._pair(m.from, p.pub));
  }
  _gather(id, base, m, key) {
    const pr = new Promise(res => {
      const parts = new Array(m.n);
      let left = m.n, done = false, to = 0, off = () => {};
      const fin = v => {
        if (done) return; done = true; clearTimeout(to); off(); res(v);
        if (!v) setTimeout(() => { if (this.files.get(id) === pr) this.files.delete(id); }, 15000); // on pourra réessayer
      };
      off = this.bus.onMatch(base + '+', async (t, p) => {
        const i = Number(t.slice(base.length));
        if (!Number.isInteger(i) || i < 0 || i >= m.n || parts[i] || !p.length) return;
        const b = await unsealRaw(key, p);
        if (!b || parts[i] || done) return;
        if (m.hs && await chunkHash(b) !== m.hs[i]) return; // morceau remplacé en route : on attend le bon (un autre relais)
        if (parts[i] || done) return;
        parts[i] = b;
        if (--left) return;
        const size = parts.reduce((s, x) => s + x.length, 0);
        fin(size === m.size ? new Blob(parts, { type: m.mt }) : null);
      });
      to = setTimeout(() => fin(null), 30000 + m.n * 300);
    });
    this.files.set(id, pr);
    return pr;
  }

  /* ----- ce qui arrive ----- */
  // where : mes choses bien là (à jour, signées) sur chaque relais ; seen : là, même périmées (leurs morceaux y sont)
  _mark(k, url, on = true, map = this.where) {
    if (!url) return;
    let s = map.get(k);
    if (on) { if (!s) map.set(k, s = new Set()); s.add(url); } else s?.delete(url);
  }
  _has(k, url, map = this.where) { return !!map.get(k)?.has(url); }
  async _post(id, payload, url) {
    if (!ID.test(id)) return;
    const k = 'm:' + id, topic = `${this.prefix}/m/${id}`;
    if (!payload.length) return this._empty(k, url, () => { this.dead.add(id); if (this.posts.delete(id)) this.onEvent('gone', id); });
    const raw = await unseal(this.key, payload);
    if (raw?.del === 1) return this._tomb(k, topic, raw, url, signer => {
      const had = this.posts.get(id);
      if (!had) return this._early(k, signer);
      if (had.uid !== signer) return; // seul son auteur efface une publication (l'équipe, elle, la bloque : js/admin.js)
      this.dead.add(id); this.posts.delete(id); this.legacyK.delete(k); this.onEvent('gone', id);
    });
    const m = cleanPost(raw, this.opts);
    if (!m || m.id !== id) return this._lost(k, url); // illisible : si c'était ma place, elle repart
    if (this.own.has(k) && !this._isMe(m.uid)) this._lost(k, url); // ma place prise par un autre compte
    const had = this.posts.get(id);
    if (had && !this.own.has(k) && (had.emb || !m.emb)) return; // déjà là (un autre relais la redonne)
    if (!await ownsId(m.uid, id)) return;
    this._author(m.uid, topic, raw, async () => {
      const a = await this._authentic(m.uid, topic, raw);
      if (this._isMe(m.uid)) {
        if (this.gone[id]) return this._soon(url); // effacée, mais encore là sur ce relais : elle sera réeffacée
        this._own(k, url, a === 'ok');
      }
      if (!a) return;
      const old = this.posts.get(id);
      if (old) { // déjà là : seule son empreinte peut arriver après (analysée un peu plus tard chez son auteur)
        if (old.uid === m.uid && m.emb && !old.emb) { old.emb = m.emb; this.onEvent('emb', id, m.emb); }
        return;
      }
      if (this.dead.has(id) || this.gone[id] || this.tombs.get(k) === m.uid || this.banned(m.uid, m.by, id)) return;
      m.by = this.handle(m.uid, m.by);
      this._legacy(k, a);
      this.posts.set(id, m);
      if (this.posts.size > 600) { // on garde les plus récentes
        const o = [...this.posts.values()].sort((x, y) => x.ts - y.ts)[0];
        this.posts.delete(o.id); if (o.id === id) return;
      }
      this.onEvent('post', m);
    });
  }
  async _story(id, payload, url) {
    if (!ID.test(id)) return;
    const k = 's:' + id, topic = `${this.prefix}/s/${id}`;
    const gone = () => { this.sheads.delete(id); if (this.stories.delete(id)) { this.skeys.delete(id); this._unwatchStory(id); this.onEvent('storygone', id); } };
    if (!payload.length) return this._empty(k, url, gone);
    const o = await unseal(this.key, payload);
    if (o?.del === 1) return this._tomb(k, topic, o, url, signer => {
      const had = this.stories.get(id);
      if (!had) return this._early(k, signer);
      if (had.uid === signer) { this.legacyK.delete(k); gone(); }
    });
    // déjà là : on ne la relit que si son en-tête a changé (mise « à la une » ou retirée), pas quand un autre relais
    // redonne le même (l'étiquette de chiffrement, à la fin, change à chaque envoi) ; les miennes n'y sont jamais
    const fp = payload.length + ':' + b64(payload.subarray(Math.max(0, payload.length - 16)));
    if (this.stories.has(id) && this.sheads.get(id) === fp) return;
    this.sheads.set(id, fp);
    if (o?.cf) return this._closeStory(id, o, topic, k, url);
    const m = cleanStory(o, this.opts);
    if (!m || m.id !== id) return this._lost(k, url);
    if (this.own.has(k) && !this._isMe(m.uid)) this._lost(k, url);
    if (!await ownsId(m.uid, id)) return;
    this._author(m.uid, topic, o, async () => {
      const a = await this._authentic(m.uid, topic, o);
      if (this._isMe(m.uid)) return this._own(k, url, a === 'ok'); // les miennes ne s'affichent pas d'ici
      if (a) this._addStory(m, k, a);
    });
  }
  // une story « amis proches » ou « abonnés » : elle ne s'ouvre que si son auteur m'a mis dans sa liste
  _closeStory(id, o, topic, k, url) {
    const me = this.me();
    if (!me || !this.dh) return;
    if (o.v !== 1 || o.id !== id || !ID.test(o.from || '') || !o.keys || typeof o.keys !== 'object' || typeof o.box !== 'string' || o.box.length > 120000) return this._lost(k, url);
    if (this.own.has(k) && o.from !== me.id) this._lost(k, url);
    if (o.from === me.id) return this._author(o.from, topic, o, async () => this._own(k, url, await this._authentic(o.from, topic, o) === 'ok'));
    const mine = o.keys[me.id];
    if (typeof mine !== 'string' || mine.length > 200) return; // pas pour moi
    this._author(o.from, topic, o, async () => {
      const p = this.people.get(o.from);
      if (!p || !await ownsId(o.from, id)) return;
      const a = await this._authentic(o.from, topic, o);
      if (!a) return;
      const raw = await unsealRaw(await this._pair(o.from, p.pub), unb64(mine) || new Uint8Array(0));
      if (!raw || raw.length !== 32) return; // pas vraiment de lui
      const sk = await storyKey(raw);
      const m = cleanStory(await unseal(sk, unb64(o.box) || new Uint8Array(0)), this.opts);
      if (!m || m.id !== id || m.uid !== o.from) return;
      if (o.fo === 1) m.fo = true; else m.cf = true; // « abonnés » ou « amis proches »
      this.skeys.set(id, sk);
      if (!this._addStory(m, k, a)) this.skeys.delete(id);
    });
  }
  _addStory(m, k, a) {
    const id = m.id, had = this.stories.get(id);
    if (had) { // déjà là : seul « à la une » peut changer
      if (had.uid === m.uid && (had.hl || '') !== (m.hl || '')) { if (m.hl) had.hl = m.hl; else delete had.hl; this.onEvent('story', had); }
      return true;
    }
    if (this.tombs.get(k) === m.uid || this.banned(m.uid, m.by)) return false;
    m.by = this.handle(m.uid, m.by);
    this._legacy(k, a);
    this.stories.set(id, m);
    if (this.stories.size > 400) { const o = [...this.stories.values()].sort((x, y) => x.ts - y.ts)[0]; this.stories.delete(o.id); this.skeys.delete(o.id); this.sheads.delete(o.id); if (o.id === id) return false; }
    this.onEvent('story', m);
    return true;
  }
  async _comment([post, cid], payload, url) {
    if (!ID.test(post || '') || !ID.test(cid || '')) return;
    const k = `c:${post}/${cid}`, topic = `${this.prefix}/c/${post}/${cid}`;
    const gone = () => { if (this.comments.get(post)?.delete(cid)) { this.count.comments--; this.onEvent('comment', post); } };
    if (!payload.length) return this._empty(k, url, gone);
    const raw = await unseal(this.key, payload);
    if (raw?.del === 1) return this._tomb(k, topic, raw, url, signer => {
      const c = this.comments.get(post)?.get(cid);
      if (!c) return this._early(k, signer);
      if (signer === c.uid || signer === this._ownerOf(post)) { this.legacyK.delete(k); gone(); } // son auteur, ou celui de la publication
    });
    const c = cleanComment(raw, this.opts);
    if (!c || c.id !== cid || c.post !== post) return this._lost(k, url);
    if (this.own.has(k) && !this._isMe(c.uid)) this._lost(k, url);
    if ((!this.own.has(k) && this.comments.get(post)?.has(cid)) || !await ownsId(c.uid, cid)) return;
    this._author(c.uid, topic, raw, async () => {
      const a = await this._authentic(c.uid, topic, raw);
      if (this._isMe(c.uid)) this._own(k, url, a === 'ok');
      const early = this.tombs.get(k);
      if (!a || this.banned(c.uid, c.by) || (early && (early === c.uid || early === this._ownerOf(post)))) return;
      let m = this.comments.get(post);
      if (!m) { if (this.comments.size >= 3000 && !this.posts.has(post)) return; this.comments.set(post, m = new Map()); }
      if (m.has(cid) || m.size >= 400 || this.count.comments >= MAX_ALL.comments) return;
      c.by = this.handle(c.uid, c.by);
      this._legacy(k, a);
      m.set(cid, c); this.count.comments++;
      this.onEvent('comment', post, c);
    });
  }
  async _profile(uid, payload, url) {
    if (!ID.test(uid || '')) return;
    const k = 'p:' + uid, topic = `${this.prefix}/p/${uid}`, me = this.me();
    if (!payload.length) return this._lost(k, url); // un relais qui oublie n'efface pas un compte
    const raw = await unseal(this.key, payload);
    if (raw?.del === 1) return this._tomb(k, topic, raw, url, (signer, ts) => { // ce compte s'en va (forget) : lui seul peut le dire
      const p = this.people.get(uid);
      if (signer === uid && p && ts > p.ts) { this.people.delete(uid); this.onEvent('persongone', uid); }
    });
    const p = cleanProfile(raw, this.opts);
    if (!p || p.uid !== uid) return this._lost(k, url);
    if (me && uid === me.id) { // ma fiche : est-ce bien la mienne, à jour ?
      const ok = !!this.sk && samePub(p.pub, this.dh?.pub) && samePub(p.sk, this.sk.pub) && p.by === me.user && p.ts >= (this.profileTs || 0) && await verifyRec(this.sk.pub, topic, raw);
      return this._own(k, url, ok);
    }
    if ((this.people.get(uid)?.ts || 0) >= p.ts) return; // déjà vue (un autre relais la redonne)
    if (!await this._trustProfile(uid, topic, raw, p)) return;
    if ((this.people.get(uid)?.ts || 0) >= p.ts) return; // une plus récente est arrivée pendant la vérification
    if (!this.pins[uid]) this._pin(this.pins, 'mc.pins', uid, pinOf(p.pub));
    if (p.sk && !this.spins[uid]) this._pin(this.spins, 'mc.spins', uid, pinOf(p.sk));
    if (!this.people.has(uid) && this.people.size >= MAX_PEOPLE && !this._evict()) return;
    p.by = this.handle(uid, p.by);
    this.people.set(uid, p);
    this.onEvent('person', p);
    this._release(uid);
  }
  async _dmIn(from, id, payload) {
    if (!ID.test(from || '') || !ID.test(id || '') || !payload?.length || this.dmSeen.has(id)) return;
    const h = await unseal(this.key, payload), me = this.me();
    if (!h || h.v !== 1 || h.id !== id || h.from !== from || h.to !== me?.id || !okTs(h.ts, Date.now()) || typeof h.box !== 'string' || h.box.length > 16000) return;
    this._author(from, `${this.prefix}/x/${me.id}/${from}/${id}`, h, async () => {
      const p = this.people.get(from);
      if (!p || this.dmSeen.has(id)) return;
      const raw = await unsealRaw(await this._pair(from, p.pub), unb64(h.box) || new Uint8Array(0));
      if (!raw || this.dmSeen.has(id)) return;  // pas pour moi, ou pas vraiment de lui
      let b; try { b = parseNet(dec.decode(raw)); } catch { return; }
      const body = cleanDmBody(b);
      if (!body || (this.banned(from, p.by) && body.kind !== 'report')) return;
      this.dmSeen.add(id);
      if (b.sk) this._proven(from, b.sk);
      if (body.members) body.members = body.members.map(x => ({ ...x, by: this.handle(x.uid, x.by, false) })); // un nom affirmé par lui ne lie rien
      const q = this.people.get(from) || p, lang = this.opts.validLang?.(h.lang) === false ? q.lang : h.lang;
      this.onEvent('dm', { id, from, by: q.by, name: q.name, color: q.color, av: q.av, lang, ts: h.ts, ...body });
    });
  }
  async _like([post, uid], payload, url) {
    if (!ID.test(post || '') || !ID.test(uid || '')) return;
    const k = `l:${post}/${uid}`, topic = `${this.prefix}/l/${post}/${uid}`;
    const gone = () => { if (this.likes.get(post)?.delete(uid)) { this.count.likes--; this.onEvent('like', post); } };
    if (!payload.length) return this._empty(k, url, gone);
    const l = await unseal(this.key, payload);
    if (l?.del === 1) return this._tomb(k, topic, l, url, (signer, ts) => {
      if ((signer === uid || signer === this._ownerOf(post)) && this._newer(k, ts)) { this.legacyK.delete(k); gone(); }
    });
    if (!l || l.v !== 1 || l.uid !== uid || (l.post !== undefined && l.post !== post) || !okTs(l.ts, Date.now())) return this._lost(k, url);
    if (!this.own.has(k) && this.likes.get(post)?.has(uid)) return;
    this._author(uid, topic, l, async () => {
      const a = await this._authentic(uid, topic, l);
      if (!a) return this._lost(k, url);
      if (!this._newer(k, l.ts)) return; // plus vieux que le dernier vu (« je n'aime plus » venu après) : rejoué, ignoré
      if (this._isMe(uid)) this._own(k, url, a === 'ok');
      let m = this.likes.get(post);
      if (!m) { if (this.likes.size >= 3000 && !this.posts.has(post)) return; this.likes.set(post, m = new Map()); }
      if (m.has(uid) || m.size >= 5000 || this.count.likes >= MAX_ALL.likes) return;
      this._legacy(k, a);
      m.set(uid, USER.test(l.by || '') ? this.handle(uid, l.by) : ''); this.count.likes++;
      this.onEvent('like', post, uid, l.ts); // qui, et quand (pour « Activité »)
    });
  }

  /* ----- réparation : je republie ce qui est à moi si un relais l'a oublié ----- */
  _watch() {
    this._expire();
    for (const c of this.bus.clients) {
      if (!KEEPS(c.url)) continue;
      if (c.state !== 'open') {
        if (this.openAt.has(c.url)) {
          this.openAt.delete(c.url); this.healed.delete(c.url);
          for (const s of this.where.values()) s.delete(c.url);
          for (const s of this.seen.values()) s.delete(c.url);
        }
        continue;
      }
      if (!this.openAt.has(c.url)) this.openAt.set(c.url, Date.now());
      else if (!this.healed.has(c.url) && Date.now() - this.openAt.get(c.url) > SYNC_MS) {
        this.healed.add(c.url);
        this._heal(c.url).catch(() => {});
      }
    }
  }
  // quick : réparation rapide (une de mes choses a été vidée ou remplacée) : seulement les en-têtes, leurs morceaux
  // sont encore là. Sinon (SYNC_MS après une connexion) : tout ce qui manque, morceaux compris.
  async _heal(url, quick = false) {
    const me = this.me();
    if (!me || this.leaving || this.healing.has(url)) return;
    this.healing.add(url);
    try {
      const only = u => u === url, now = Date.now(), head = k => quick || this._has(k, url, this.seen);
      for (const [id, g] of Object.entries(this.gone)) {
        if (now - g.ts > GONE_DAYS * 864e5) delete this.gone[id];
        else if (!this._has('t:m:' + id, url)) await this._erase(id, quick ? 0 : g.n || 1, only); // mon effacement n'y est plus
      }
      this._saveGone();
      for (const p of await this.mine.posts()) {
        if (!this._has('m:' + p.id, url) && !this.gone[p.id]) await (head('m:' + p.id) ? this.putHead(p, only) : this.put(p, only));
      }
      for (const c of this.mine.comments()) if (!this._has(`c:${c.post}/${c.id}`, url)) await this.comment(c, only);
      for (const id of this.mine.likes()) if (!this._has(`l:${id}/${me.id}`, url)) await this.like(id, true, only);
      if (!this._has('p:' + me.id, url)) await this.profile(only);
      for (const uid of this.mine.follows?.() || []) if (!this._has(`f:${uid}/${me.id}`, url)) await this.followUser(uid, true, only);
      for (const st of await this.mine.stories()) {
        if (now - st.ts > STORY_MS && !st.hl) { if (!quick) await this.dropStory(st.id, st.n || 1, only, st.an || 0, false); }
        else if (!this._has('s:' + st.id, url) && st.blob) await (head('s:' + st.id) ? this.storyHead(st, only) : this.putStory(st, only));
      }
      if (quick) return;
      // mes messages privés : republiés s'ils ont disparu ; effacés des relais après DM_DAYS jours
      let k = 0;
      for (const d of await this.mine.dms()) {
        if (now - d.ts > DM_DAYS * 864e5) this.dmErase(d.to.uid, d.id, d.n || 0, only);
        else if (!this._has('x:' + d.id, url)) await this.dm(d.to, d, only);
        if (++k % 20 === 0) await sleep(50);
      }
    } finally { this.healing.delete(url); }
  }
  _saveGone() { try { this.store?.setItem('mc.gone', JSON.stringify(this.gone)); } catch { /* plein */ } }
}
