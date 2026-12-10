// Multichat — le fil partagé : mes publications, mes « j'aime » et mes commentaires vus par les autres comptes.
// Pas de serveur à nous : tout passe par des relais MQTT publics, en messages « retenus » (le relais garde le
// dernier message de chaque sujet et le redonne à chaque nouvel arrivant). Tout est chiffré (AES-GCM, clé tirée du
// nom de l'espace partagé). Une photo ou une vidéo est coupée en morceaux de 48 Ko.
// Chaque compte publie aussi sa fiche (nom, langue, clé publique) : on peut lui écrire en privé. Un message privé est
// chiffré une seconde fois avec une clé que seuls les deux comptes peuvent calculer (ECDH P-256).
// Un relais public peut tout oublier (redémarrage, ménage) : chaque appareil republie ce qui est à lui quand il ne
// le retrouve plus. Il faudra un vrai serveur avant un lancement à grande échelle.
import { cleanVf } from './timbre.js';
import { seal, unseal, sealRaw, unsealRaw } from './net.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Relais qui gardent les gros messages : HiveMQ (jusqu'à 1 Mo) et shiftr (au moins 60 Ko). EMQX ne garde que ~1 Ko.
export const KEEPS = url => !/emqx/.test(url);
export const CHUNK = 48 * 1024;
export const MAX_MEDIA = 8 * 1024 * 1024;
// Le son ajouté à une story (ma voix, ou un son du téléphone) : 30 secondes au plus, 2 Mo au plus
export const SOUND_MS = 30000, MAX_SOUND = 2 * 1024 * 1024;
export const chunksOf = size => Math.max(1, Math.ceil(size / CHUNK));
const SYNC_MS = 6000;           // après la connexion à un relais, le temps qu'il redonne tout ce qu'il garde
const GONE_DAYS = 14;           // une publication effacée est ré-effacée à chaque lancement pendant 14 jours
export const DM_DAYS = 14;      // un message privé reste sur les relais 14 jours (le temps que l'autre le reçoive)
export const MAX_CLOSE = 300;   // au plus 300 « amis proches »
export const MAX_FANS = 1000;   // une story « abonnés » s'ouvre pour 1 000 abonnés au plus (au-delà : il faut un serveur)
const EMB = /^[A-Za-z0-9+/]{683}=$/; // l'empreinte d'une publication (CLIP, 512 octets) : voir js/taste.js

export const boardName = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60) || 'monde';
export async function boardKeys(name) {
  const n = boardName(name);
  const prefix = 'multichat/v1/' + hex(await sha('board:' + n)).slice(0, 24);
  const key = await crypto.subtle.importKey('raw', await sha('board-key:' + n), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { prefix, key };
}

/* ---------- Validation : ce qui arrive vient d'inconnus ---------- */
const ID = /^[\w-]{1,40}$/, USER = /^[a-z0-9._]{3,24}$/, HEXC = /^#[0-9a-f]{6}$/i;
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const MT = /^(image\/(jpeg|png|webp|gif)|video\/(webm|mp4|quicktime|x-matroska))(;[\w=.,\- ]{0,60})?$/;
const AUD = /^audio\/(mp4|mpeg|mp3|aac|x-m4a|webm|ogg|wav|x-wav)(;[\w=.,\- ]{0,60})?$/;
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
  return o;
}
// Un abonnement : « uid suit to » (public dans l'espace partagé, comme sur les autres réseaux)
export function cleanFan(m, { now = Date.now() } = {}) {
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (!ID.test(m.uid ?? '') || !ID.test(m.to ?? '') || m.uid === m.to || !USER.test(m.by ?? '') || !okTs(m.ts, now)) return null;
  return { uid: m.uid, by: m.by, to: m.to, ts: m.ts };
}
// Une story : une photo ou une vidéo courte, visible 24 heures
export const STORY_MS = 24 * 3600e3;
export function cleanStory(m, { validLang = () => true, reserved = () => false, now = Date.now() } = {}) {
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (!ID.test(m.id ?? '') || !ID.test(m.uid ?? '') || !USER.test(m.by ?? '') || reserved(m.by)) return null;
  if (!validLang(m.lang) || !okTs(m.ts, now) || now - m.ts > STORY_MS) return null;
  if (typeof m.mt !== 'string' || !MT.test(m.mt)) return null;
  if (!int(m.size, 1, MAX_MEDIA) || m.n !== chunksOf(m.size)) return null;
  const o = {
    id: m.id, uid: m.uid, by: m.by, lang: m.lang, ts: m.ts, mt: m.mt, n: m.n, size: m.size, ...who(m),
    text: str(m.text, 250).trim(), w: int(m.w, 1, 20000) ? m.w : 0, h: int(m.h, 1, 20000) ? m.h : 0,
    dur: /^video\//.test(m.mt) && int(m.dur, 0, 120e3) ? m.dur : 0,
    thumb: typeof m.thumb === 'string' && m.thumb.length < 30000 && JPEG.test(m.thumb) ? m.thumb : '',
  };
  const vf = cleanVf(m.vf); if (vf) o.vf = vf;
  // son ajouté : un second fichier, en morceaux comme la photo (d/<id>-a/…), chiffré avec la même clé
  const a = m.au;
  if (a && typeof a === 'object' && typeof a.mt === 'string' && AUD.test(a.mt) && int(a.size, 1, MAX_SOUND) && a.n === chunksOf(a.size)) {
    o.au = { mt: a.mt, n: a.n, size: a.size, ms: int(a.ms, 0, SOUND_MS) ? a.ms : 0 };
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
const PUBK = /^[A-Za-z0-9_-]{43}$/;
const okPub = p => !!p && typeof p === 'object' && PUBK.test(p.x || '') && PUBK.test(p.y || '');
export function cleanProfile(m, { validLang = () => true, reserved = () => false, now = Date.now() } = {}) {
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (!ID.test(m.uid ?? '') || !USER.test(m.by ?? '') || reserved(m.by)) return null;
  if (!validLang(m.lang) || !okTs(m.ts, now) || !okPub(m.pub)) return null;
  const o = { uid: m.uid, by: m.by, lang: m.lang, ts: m.ts, pub: { x: m.pub.x, y: m.pub.y }, ...who(m) };
  const vf = cleanVf(m.vf); if (vf) o.vf = vf;
  return o;
}
// Sauvegarde du compte (mots de secours, js/seed.js) : chiffrée avec une clé tirée des 12 mots, donc écrite par le
// compte lui-même ; on vérifie quand même la forme (un bug d'une version passée ne doit pas casser la restauration).
const GIDB = /^g[\w-]{4,40}$/, GKEYB = /^[A-Za-z0-9+/]{43}=$/, BKID = /^[0-9a-f]{32}$/;
export function cleanBackup(b, uid, { validLang = () => true } = {}) {
  if (!b || typeof b !== 'object' || b.v !== 1 || !b.me || b.me.id !== uid) return null;
  const m = b.me;
  if (!USER.test(m.user || '') || !validLang(m.lang)) return null;
  const me = { id: uid, user: m.user, lang: m.lang, name: str(m.name, 40).trim() || m.user, color: HEXC.test(m.color || '') ? m.color : '#888888', bio: str(m.bio, 300) };
  if (int(m.since, 1.6e12, 1e13)) me.since = m.since;
  if (typeof m.av === 'string' && m.av.length < 40000 && JPEG.test(m.av)) me.avSmall = me.av = m.av;
  const names = o => Object.fromEntries(Object.keys(o && typeof o === 'object' ? o : {}).filter(u => USER.test(u)).slice(0, 5000).map(u => [u, 1]));
  const out = { me, follows: Object.fromEntries(Object.keys(names(b.follows)).map(u => [u, true])), close: names(b.close), groups: {}, rooms: {}, contacts: {} };
  for (const [gid, g] of Object.entries(b.groups || {})) {
    const members = cleanMembers(g?.members);
    if (GIDB.test(gid) && GKEYB.test(g?.key || '') && members) out.groups[gid] = { name: str(g.name, 60).trim() || '…', key: g.key, members, by: USER.test(g.by || '') ? g.by : m.user, ts: int(g.ts, 0, 1e13) ? g.ts : 0 };
  }
  for (const [code, r] of Object.entries(b.rooms || {})) if (RDOOR.test(code) && RKEY.test(r?.k || '')) out.rooms[code] = { k: r.k, mine: !!r.mine, v: r.v ? 1 : 0, ts: int(r.ts, 0, 1e13) ? r.ts : 0 };
  for (const [u, c] of Object.entries(b.contacts || {})) if (USER.test(u) && ID.test(c?.uid || '') && okPub(c.pub)) out.contacts[u] = { uid: c.uid, pub: { x: c.pub.x, y: c.pub.y }, name: str(c.name, 40).trim() || u, lang: validLang(c.lang) ? c.lang : m.lang, color: HEXC.test(c.color || '') ? c.color : '#888888' };
  out.ts = int(b.ts, 0, 1e13) ? b.ts : 0;
  return out;
}
// Retrouver un compte depuis ses 12 mots : sa sauvegarde, et sa fiche publique en secours (12 s au plus)
export async function findAccount(bus, name, { uid, bkId, bkKey }, { ms = 12000, validLang, reserved } = {}) {
  if (!BKID.test(bkId || '') || !ID.test(uid || '')) return { backup: null, profile: null };
  const { prefix, key } = await boardKeys(name);
  return new Promise(res => {
    let profile = null, done = false, t = 0, offs = [];
    const end = backup => { if (done) return; done = true; clearTimeout(t); offs.forEach(f => f()); res({ backup, profile }); };
    offs = [
      bus.onMatch(`${prefix}/rb/${bkId}`, async (_, p) => { const b = p?.length ? cleanBackup(await unseal(bkKey, p), uid, { validLang }) : null; if (b) end(b); }),
      bus.onMatch(`${prefix}/p/${uid}`, async (_, p) => { const x = p?.length ? cleanProfile(await unseal(key, p), { validLang, reserved }) : null; if (x?.uid === uid && (!profile || x.ts > profile.ts)) profile = x; }),
    ];
    t = setTimeout(() => end(null), ms);
  });
}
// call : « je t'appelle » (code de l'appel) ; callno : appel refusé ou annulé ; edit / del : je corrige ou j'efface
// un de mes messages (ref) ; grp : je t'ajoute à un groupe (sa clé n'est lisible que par toi)
const DM_KINDS = new Set(['text', 'sticker', 'voice', 'img', 'vid', 'call', 'callno', 'edit', 'del', 'grp', 'room', 'report']);
const RDOOR = /^[a-z0-9]{6}$/, RKEY = /^[a-z2-9]{26}$/; // salon privé : son code (la porte) et sa vraie clé (js/door.js)
const CALLC = /^[a-z0-9]{6,40}$/, GID = /^g[\w-]{4,40}$/, GKEY = /^[A-Za-z0-9+/]{43}=$/;
export const DM_FIELDS = ['text', 'sticker', 'emoji', 'dur', 'w', 'h', 're', 'ref', 'code', 'video', 'gid', 'key', 'gname', 'members', 'reason', 'tu', 'tuid', 'post', 'where'];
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
const DMT = /^(image\/(jpeg|png|webp|gif)|video\/(webm|mp4|quicktime|x-matroska)|audio\/(webm|mp4|ogg|mpeg|aac|x-m4a|wav))(;[\w=.,\- ]{0,60})?$/;
// le contenu d'un message privé (déjà déchiffré) : texte, sticker, message vocal, photo, vidéo
export function cleanDmBody(b) {
  if (!b || typeof b !== 'object') return null;
  const kind = b.kind || 'text';
  if (!DM_KINDS.has(kind)) return null;
  const o = { kind }, text = str(b.text, 1000).trim();
  if (text) o.text = text;
  if ((kind === 'text' || kind === 'edit') && !text) return null;
  if (kind === 'edit' || kind === 'del') { if (!ID.test(b.ref || '')) return null; o.ref = b.ref; }
  if (kind === 'call' || kind === 'callno') { if (!CALLC.test(b.code || '')) return null; o.code = b.code; if (kind === 'call') o.video = b.video !== false; }
  if (kind === 'grp') {
    const members = cleanMembers(b.members), gname = str(b.gname, 60).trim();
    if (!GID.test(b.gid || '') || !GKEY.test(b.key || '') || !members || !gname) return null;
    Object.assign(o, { gid: b.gid, key: b.key, gname, members });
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
  if (kind === 'img' || kind === 'vid') { o.w = int(b.w, 1, 20000) ? b.w : 0; o.h = int(b.h, 1, 20000) ? b.h : 0; }
  if (b.mt !== undefined || kind === 'img' || kind === 'vid') {
    if (typeof b.mt !== 'string' || !DMT.test(b.mt) || !int(b.size, 1, MAX_MEDIA) || b.n !== chunksOf(b.size)) return null;
    if ((kind === 'img') !== /^image\//.test(b.mt) || (kind === 'vid' && !/^video\//.test(b.mt)) || (kind === 'voice' && !/^audio\//.test(b.mt))) return null;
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
  ops[op.from + ':' + op.ref] = { k: op.kind, text: op.text, ts: now };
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
const EC = { name: 'ECDH', namedCurve: 'P-256' };
// Ma paire de clés pour les messages privés : la clé secrète ne quitte jamais l'appareil.
// keys (navigateur) : base IndexedDB à part où la clé secrète est rangée comme CryptoKey NON exportable :
// aucun script (ni extension, ni faille XSS) ne peut en lire les octets, seulement s'en servir sur cette page.
// Avant, elle était en clair (JWK) dans localStorage « mc.dh » : elle y est reprise telle quelle (même identité,
// les épingles des autres restent valables), rangée dans la base, puis effacée de localStorage.
// Sans base (navigation privée stricte, tests sous Node) : comme avant, localStorage.
const okRec = r => r?.priv?.type === 'private' && okPub(r.pub);
export async function dhKeys(store, keys = null) {
  if (keys) {
    try {
      const got = await keys.get('dh');
      if (okRec(got)) { try { store?.removeItem('mc.dh'); } catch { /* rien */ } return { priv: got.priv, pub: got.pub }; }
    } catch { keys = null; }
  }
  let j = null;
  try { j = JSON.parse(store?.getItem('mc.dh') || 'null'); } catch { j = null; }
  const old = j?.priv?.d && okPub(j.pub) ? j : null;
  if (keys) {
    try {
      let rec;
      if (old) rec = { priv: await crypto.subtle.importKey('jwk', old.priv, EC, false, ['deriveKey']), pub: old.pub };
      else {
        const kp = await crypto.subtle.generateKey(EC, false, ['deriveKey']); // la clé publique reste lisible, pas la secrète
        const p = await crypto.subtle.exportKey('jwk', kp.publicKey);
        rec = { priv: kp.privateKey, pub: { x: p.x, y: p.y } };
      }
      try { await keys.add('dh', rec); } catch { /* un autre onglet l'a rangée juste avant : on prend la sienne */ }
      const got = await keys.get('dh');
      if (okRec(got)) {
        try { store?.removeItem('mc.dh'); } catch { /* rien */ } // la copie lisible disparaît une fois la clé bien rangée
        return { priv: got.priv, pub: got.pub };
      }
    } catch { /* base indisponible : comme avant */ }
  }
  if (!old) {
    const kp = await crypto.subtle.generateKey(EC, true, ['deriveKey']);
    const pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
    j = { priv: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: { x: pub.x, y: pub.y } };
    try { store?.setItem('mc.dh', JSON.stringify(j)); } catch { /* rien */ }
  }
  return { priv: await crypto.subtle.importKey('jwk', j.priv, EC, false, ['deriveKey']), pub: j.pub };
}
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
  constructor(bus, { me, mine = {}, validLang, reserved, onEvent, store = globalThis.localStorage, keys = null } = {}) {
    Object.assign(this, { bus, me, store, keys, onEvent: onEvent || (() => {}) });
    this.mine = { posts: async () => [], comments: () => [], likes: () => [], dms: async () => [], stories: async () => [], ...mine };
    this.opts = { validLang, reserved };
    this.banned = () => false;  // (uid, nom, id de publication) → bloqué par l'équipe (liste signée, js/admin.js)
    this.posts = new Map();     // id → publication
    this.stories = new Map();   // id → story (24 h)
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
    const P = this.prefix, me = this.me();
    this.offs = [
      this.bus.onMatch(P + '/m/+', (t, p, u) => this._post(t.slice(P.length + 3), p, u)),
      this.bus.onMatch(P + '/c/+/+', (t, p, u) => this._comment(t.slice(P.length + 3).split('/'), p, u)),
      this.bus.onMatch(P + '/l/+/+', (t, p, u) => this._like(t.slice(P.length + 3).split('/'), p, u)),
      this.bus.onMatch(P + '/p/+', (t, p, u) => this._profile(t.slice(P.length + 3), p, u)),
      this.bus.onMatch(P + '/s/+', (t, p, u) => this._story(t.slice(P.length + 3), p, u)),
      this.bus.onMatch(P + '/f/+/+', (t, p, u) => this._fan(t.slice(P.length + 3).split('/'), p, u)),
      this.bus.onMatch(P + '/ban/+', (t, p) => this._ban(t.slice(P.length + 5), p)),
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
    return this;
  }
  close() { this.offs?.forEach(f => f()); this.follows.forEach(f => f()); this.follows.clear(); this.viewSubs.forEach(f => f()); this.viewSubs.clear(); this.stSubs.forEach(f => f()); this.stSubs.clear(); for (const g of this.groups.values()) g.off?.(); this.groups.clear(); clearInterval(this.tick); }
  get online() { return this.bus.clients.some(c => KEEPS(c.url) && c.state === 'open'); }

  /* ----- ce que j'envoie ----- */
  // post = { id, ts, lang, text, place, w, h, filter, speech, thumb, blob, mt }
  // les morceaux d'abord : quand les autres voient la publication, son image est déjà là
  async _chunks(id, blob, only, key = this.key) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_MEDIA) return null;
    const n = chunksOf(bytes.length);
    let sent = false;
    for (let i = 0; i < n; i++) {
      sent = this.bus.retain(`${this.prefix}/d/${id}/${i}`, await sealRaw(key,bytes.subarray(i * CHUNK, (i + 1) * CHUNK)), only) || sent;
      if (i % 4 === 3) await sleep(30);
    }
    return { n, size: bytes.length, sent };
  }
  async put(post, only = KEEPS) {
    if (!this.key || !post?.blob) return false;
    const c = await this._chunks(post.id, post.blob, only);
    if (!c) return false;
    return await this._postHead(post, c.n, c.size, only) && c.sent;
  }
  // seulement l'en-tête d'une publication déjà envoyée : pour y ajouter son empreinte, arrivée après
  putHead(post, only = KEEPS) {
    if (!this.key || !post?.blob) return false;
    return this._postHead(post, chunksOf(post.blob.size), post.blob.size, only);
  }
  async _postHead(post, n, size, only) {
    const P = this.prefix, c = { size };
    const me = this.me();
    const meta = {
      v: 1, id: post.id, uid: me.id, by: me.user, name: me.name, color: me.color, av: me.avSmall || '',
      lang: post.lang, ts: post.ts, text: post.text || '', place: post.place || '', w: post.w || 0, h: post.h || 0,
      filter: post.filter || '', thumb: post.thumb || '', mt: (post.mt || post.blob.type || 'image/jpeg').slice(0, 80), n, size: c.size,
    };
    if (post.speech?.length) meta.speech = post.speech;
    if (me.vf) meta.vf = me.vf;
    if (typeof post.emb === 'string' && EMB.test(post.emb)) meta.emb = post.emb;
    return this.bus.retain(`${P}/m/${post.id}`, await seal(this.key, meta), only);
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
  async storyHead(st, only = KEEPS) {
    if (!this.key || !st?.blob || !this.me() || !st.ck || !Array.isArray(st.to)) return false;
    const n = chunksOf(st.blob.size), snd = st.sound && st.sound.size <= MAX_SOUND ? { n: chunksOf(st.sound.size), size: st.sound.size } : null;
    if (!await this._myKey(st)) return false;
    return this._storyHead(st, { n, size: st.blob.size }, snd, only);
  }
  async _storyHead(st, c, snd, only) {
    const close = !!st.ck, sk = close ? await this._myKey(st) : this.key;
    const me = this.me();
    const meta = {
      v: 1, id: st.id, uid: me.id, by: me.user, name: me.name, color: me.color, av: me.avSmall || '',
      lang: st.lang, ts: st.ts, text: st.text || '', w: st.w || 0, h: st.h || 0, dur: Math.round(st.dur || 0), thumb: st.thumb || '',
      mt: (st.mt || st.blob.type || 'image/jpeg').slice(0, 80), n: c.n, size: c.size,
    };
    if (snd) meta.au = { mt: (st.sound.type || 'audio/mp4').slice(0, 80), n: snd.n, size: snd.size, ms: Math.min(SOUND_MS, Math.round(st.sms || 0)) };
    if (me.vf) meta.vf = me.vf;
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
    return this.bus.retain(`${this.prefix}/s/${st.id}`, await seal(this.key, out), only);
  }
  // an : nombre de morceaux du son ajouté (0 sans son)
  dropStory(id, n, only = KEEPS, an = 0) {
    const P = this.prefix, none = new Uint8Array(0);
    this.bus.retain(`${P}/s/${id}`, none, only);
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
    const t = `${this.prefix}/k/${id}/${me.id}`;
    if (!on) return this.bus.retain(t, new Uint8Array(0), only);
    return this.bus.retain(t, await seal(this.skeys.get(id) || this.key, { v: 1, uid: me.id, by: me.user, name: me.name, ts: Date.now() }), only);
  }
  // c = { id, story, text, lang, ts }
  async storyComment(c, only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !ID.test(c?.id || '') || !ID.test(c.story || '')) return false;
    const m = { v: 1, id: c.id, post: c.story, uid: me.id, by: me.user, name: me.name, color: me.color, av: (me.avSmall || '').length < 12000 ? me.avSmall || '' : '', lang: c.lang, ts: c.ts, text: c.text };
    let map = this.stComs.get(c.story);
    if (!map) this.stComs.set(c.story, map = new Map());
    map.set(c.id, { ...m }); // le mien : tout de suite à l'écran
    return this.bus.retain(`${this.prefix}/q/${c.story}/${c.id}`, await seal(this.skeys.get(c.story) || this.key, m), only);
  }
  // effacer un commentaire (le mien, ou n'importe lequel sur ma story)
  storyUncomment(story, cid, only = KEEPS) {
    if (!this.key || !ID.test(story || '') || !ID.test(cid || '')) return false;
    if (this.stComs.get(story)?.delete(cid)) this.onEvent('scomment', story);
    return this.bus.retain(`${this.prefix}/q/${story}/${cid}`, new Uint8Array(0), only);
  }
  // suivre les « j'aime » (seulement sur mes stories) et les commentaires d'une story
  watchStory(id, mine = false) {
    if (!this.key || !ID.test(id || '') || this.stSubs.has(id)) return;
    const P = this.prefix, offs = [];
    const qb = `${P}/q/${id}/`;
    offs.push(this.bus.onMatch(qb + '+', async (t, p) => {
      const cid = t.slice(qb.length);
      if (!ID.test(cid)) return;
      if (!p.length) { if (this.stComs.get(id)?.delete(cid)) this.onEvent('scomment', id); return; }
      if (this.stComs.get(id)?.has(cid)) return;
      const c = cleanComment(await unseal(this.skeys.get(id) || this.key, p), this.opts);
      if (!c || c.id !== cid || c.post !== id) return;
      let m = this.stComs.get(id);
      if (!m) this.stComs.set(id, m = new Map());
      if (m.has(cid) || m.size >= 300) return;
      m.set(cid, c);
      this.onEvent('scomment', id, c);
    }));
    if (mine) {
      const kb = `${P}/k/${id}/`;
      offs.push(this.bus.onMatch(kb + '+', async (t, p) => {
        const uid = t.slice(kb.length), me = this.me();
        if (!ID.test(uid) || uid === me?.id) return;
        if (!p.length) { if (this.stLikes.get(id)?.delete(uid)) this.onEvent('slike', id); return; }
        if (this.stLikes.get(id)?.has(uid)) return;
        const l = await unseal(this.skeys.get(id) || this.key, p);
        if (!l || l.v !== 1 || l.uid !== uid || !USER.test(l.by || '') || !okTs(l.ts, Date.now())) return;
        let m = this.stLikes.get(id);
        if (!m) this.stLikes.set(id, m = new Map());
        if (m.size >= 1000) return;
        m.set(uid, { by: l.by, name: str(l.name, 40).trim() || l.by, ts: l.ts });
        this.onEvent('slike', id);
      }));
    }
    this.stSubs.set(id, () => offs.forEach(f => f()));
  }
  _unwatchStory(id) { this.stSubs.get(id)?.(); this.stSubs.delete(id); this.stLikes.delete(id); this.stComs.delete(id); }
  // j'ai vu sa story : il le saura (« vu par »)
  async view(id, only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !ID.test(id || '') || !this.stories.has(id)) return false;
    return this.bus.retain(`${this.prefix}/v/${id}/${me.id}`, await seal(this.skeys.get(id) || this.key, { v: 1, uid: me.id, by: me.user, name: me.name, ts: Date.now() }), only);
  }
  // qui a vu ma story
  watchViews(id) {
    this.watchStory(id, true); // et qui l'a aimée, et ses commentaires
    if (!this.key || !ID.test(id || '') || this.viewSubs.has(id)) return;
    const base = `${this.prefix}/v/${id}/`;
    this.viewSubs.set(id, this.bus.onMatch(base + '+', async (t, p) => {
      const uid = t.slice(base.length), me = this.me();
      if (!ID.test(uid) || !p.length || uid === me?.id || this.views.get(id)?.has(uid)) return;
      const v = await unseal(this.skeys.get(id) || this.key, p);
      if (!v || v.v !== 1 || v.uid !== uid || !USER.test(v.by || '') || !okTs(v.ts, Date.now())) return;
      let m = this.views.get(id);
      if (!m) this.views.set(id, m = new Map());
      if (m.has(uid) || m.size >= 1000) return;
      m.set(uid, { by: v.by, name: str(v.name, 40).trim() || v.by, ts: v.ts });
      this.onEvent('view', id, m.get(uid));
    }));
  }
  drop(id, n) {
    this.gone[id] = { n, ts: Date.now() }; this._saveGone();
    this.dead.add(id); this.posts.delete(id);
    this._erase(id, n, KEEPS);
    // ses commentaires et ses « j'aime » partent avec elle
    const P = this.prefix, none = new Uint8Array(0);
    for (const cid of this.comments.get(id)?.keys() || []) this.bus.retain(`${P}/c/${id}/${cid}`, none, KEEPS);
    for (const uid of this.likes.get(id)?.keys() || []) this.bus.retain(`${P}/l/${id}/${uid}`, none, KEEPS);
    this.comments.delete(id); this.likes.delete(id);
  }
  _erase(id, n, only) {
    const P = this.prefix, none = new Uint8Array(0);
    this.bus.retain(`${P}/m/${id}`, none, only);
    for (let i = 0; i < n; i++) this.bus.retain(`${P}/d/${id}/${i}`, none, only);
  }
  // Ma fiche : les autres comptes peuvent me trouver et m'écrire (ma clé publique est dedans)
  async profile(only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !this.dh) return false;
    const m = { v: 1, uid: me.id, by: me.user, name: me.name, color: me.color, av: (me.avSmall || '').length < 12000 ? me.avSmall || '' : '', lang: me.lang, ts: Date.now(), pub: this.dh.pub };
    if (me.vf) m.vf = me.vf;
    this.profileTs = m.ts;
    return this.bus.retain(`${this.prefix}/p/${me.id}`, await seal(this.key, m), only);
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
    let b; try { b = JSON.parse(dec.decode(raw)); } catch { return; }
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
    const me = this.me(), p = this.people.get(from);
    if (!me || !ID.test(from || '') || !payload?.length) return;
    if (!p) { const w = this.waiting.get(from) || []; if (w.length < 300) w.push(() => this._readIn(from, payload)); this.waiting.set(from, w); return; }
    const h = await unseal(this.key, payload);
    if (!h || h.v !== 1 || h.from !== from || h.to !== me.id || typeof h.box !== 'string' || h.box.length > 400) return;
    const raw = await unsealRaw(await this._pair(from, p.pub), unb64(h.box) || new Uint8Array(0));
    if (!raw) return;
    let b; try { b = JSON.parse(dec.decode(raw)); } catch { return; }
    if (!okTs(b?.ts, Date.now())) return;
    this.onEvent('read', from, b.ts);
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
  // msg = { id, ts, lang, kind: 'text' | 'sticker' | 'add' | 'sys', text, sticker, emoji, members }
  async gsend(gid, msg) {
    const g = this.groups.get(gid), me = this.me();
    if (!g || !me || !ID.test(msg?.id || '')) return false;
    const m = { v: 1, id: msg.id, from: me.id, by: me.user, name: me.name, lang: msg.lang || me.lang, ts: msg.ts || Date.now(), kind: msg.kind || 'text' };
    for (const f of ['text', 'sticker', 'emoji', 'members']) if (msg[f] !== undefined && msg[f] !== '') m[f] = msg[f];
    return this.bus.retain(`${this.prefix}/g/${gid}/${msg.id}`, await sealRaw(g.key, enc.encode(JSON.stringify(m))), KEEPS);
  }
  async _gmsg(gid, id, payload) {
    const g = this.groups.get(gid);
    if (!g || !ID.test(id || '') || !payload?.length || g.seen.has(id)) return;
    const raw = await unsealRaw(g.key, payload);
    if (!raw) return;
    let m; try { m = JSON.parse(dec.decode(raw)); } catch { return; }
    const now = Date.now();
    if (!m || m.v !== 1 || m.id !== id || !ID.test(m.from || '') || !USER.test(m.by || '') || !okTs(m.ts, now) || now - m.ts > DM_DAYS * 864e5) return;
    if (this.opts.validLang?.(m.lang) === false || !['text', 'sticker', 'add', 'sys'].includes(m.kind)) return;
    const o = { id, gid, from: m.from, by: m.by, name: str(m.name, 40).trim() || m.by, lang: m.lang, ts: m.ts, kind: m.kind };
    const text = str(m.text, 1000).trim();
    if (text) o.text = text;
    if (m.kind === 'text' && !text) return;
    if (m.kind === 'sticker') {
      if (typeof m.sticker === 'string' && /^[\w-]{1,20}$/.test(m.sticker)) o.sticker = m.sticker;
      else if (typeof m.emoji === 'string' && m.emoji.trim() && m.emoji.length <= 16) o.emoji = m.emoji.trim();
      else return;
    }
    if (m.kind === 'add') { const l = cleanMembers(m.members); if (!l) return; o.members = l; }
    g.seen.add(id);
    this.onEvent('gmsg', o);
  }
  // mon compte s'en va : ma fiche disparaît des relais
  forget() { const me = this.me(); if (me && this.key) this.bus.retain(`${this.prefix}/p/${me.id}`, new Uint8Array(0), KEEPS); }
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
    for (const m of this.comments.values()) for (const [cid, c] of m) if (this.banned(c.uid, c.by)) m.delete(cid);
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
  async followUser(uid, on, only = KEEPS) {
    const me = this.me();
    if (!this.key || !me || !ID.test(uid || '') || uid === me.id) return false;
    const t = `${this.prefix}/f/${uid}/${me.id}`;
    if (!on) { this.fans.get(uid)?.delete(me.id); return this.bus.retain(t, new Uint8Array(0), only); }
    return this.bus.retain(t, await seal(this.key, { v: 1, uid: me.id, by: me.user, to: uid, ts: Date.now() }), only);
  }
  fansOf(uid) { return this.fans.get(uid) || new Map(); }
  // les comptes que uid suit
  followingOf(uid) { const o = []; for (const [to, m] of this.fans) if (m.has(uid)) o.push(to); return o; }
  async _fan([to, from], payload, url) {
    if (!ID.test(to || '') || !ID.test(from || '')) return;
    const k = `f:${to}/${from}`;
    if (!payload.length) {
      this._mark(k, url, false);
      if (this.fans.get(to)?.delete(from)) this.onEvent('fan', to, from, false);
      return;
    }
    this._mark(k, url);
    if (this.fans.get(to)?.has(from)) return;
    const f = cleanFan(await unseal(this.key, payload));
    if (!f || f.to !== to || f.uid !== from) return; // le sujet et le contenu doivent dire la même chose
    let m = this.fans.get(to);
    if (!m) this.fans.set(to, m = new Map());
    if (m.size >= 50000) return;
    m.set(from, { by: f.by, ts: f.ts });
    this.onEvent('fan', to, from, true);
  }
  async comment(c, only = KEEPS) {
    if (!this.key) return false;
    const me = this.me();
    const m = { v: 1, id: c.id, post: c.post, uid: me.id, by: me.user, name: me.name, color: me.color, av: me.avSmall || '', lang: c.lang, ts: c.ts, text: c.text };
    return this.bus.retain(`${this.prefix}/c/${c.post}/${c.id}`, await seal(this.key, m), only);
  }
  async like(postId, on, only = KEEPS) {
    if (!this.key || !ID.test(postId)) return false;
    const me = this.me(), t = `${this.prefix}/l/${postId}/${me.id}`;
    if (!on) { this.likes.get(postId)?.delete(me.id); return this.bus.retain(t, new Uint8Array(0), only); }
    return this.bus.retain(t, await seal(this.key, { v: 1, uid: me.id, by: me.user, ts: Date.now() }), only);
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
  _mark(k, url, on = true) {
    let s = this.where.get(k);
    if (on) { if (!s) this.where.set(k, s = new Set()); s.add(url); } else s?.delete(url);
  }
  _has(k, url) { return !!this.where.get(k)?.has(url); }
  async _post(id, payload, url) {
    if (!ID.test(id)) return;
    if (!payload.length) {
      this._mark('m:' + id, url, false); this.dead.add(id);
      if (this.posts.delete(id)) this.onEvent('gone', id);
      return;
    }
    this._mark('m:' + id, url);
    const had = this.posts.get(id);
    if (had && !had.emb) { // l'empreinte peut arriver après la publication (analysée un peu plus tard chez son auteur)
      const u = cleanPost(await unseal(this.key, payload), this.opts);
      if (u?.emb && u.id === id && u.uid === had.uid && !had.emb) { had.emb = u.emb; this.onEvent('emb', id, u.emb); }
      return;
    }
    if (had || this.dead.has(id) || this.gone[id]) return;
    const m = cleanPost(await unseal(this.key, payload), this.opts);
    if (!m || m.id !== id || this.posts.has(id) || this.dead.has(id) || this.banned(m.uid, m.by, id)) return;
    this.posts.set(id, m);
    if (this.posts.size > 600) { // on garde les plus récentes
      const old = [...this.posts.values()].sort((a, b) => a.ts - b.ts)[0];
      this.posts.delete(old.id); if (old.id === id) return;
    }
    this.onEvent('post', m);
  }
  async _story(id, payload, url) {
    if (!ID.test(id)) return;
    if (!payload.length) {
      this._mark('s:' + id, url, false);
      if (this.stories.delete(id)) { this.skeys.delete(id); this._unwatchStory(id); this.onEvent('storygone', id); }
      return;
    }
    this._mark('s:' + id, url);
    if (this.stories.has(id)) return;
    const o = await unseal(this.key, payload);
    if (o?.cf) return this._closeStory(id, o);
    const m = cleanStory(o, this.opts);
    if (!m || m.id !== id || this.stories.has(id) || m.uid === this.me()?.id) return;
    this._addStory(m);
  }
  // une story « amis proches » : elle ne s'ouvre que si son auteur m'a mis dans sa liste
  _closeStory(id, o) {
    const me = this.me();
    if (!me || !this.dh || o.v !== 1 || o.id !== id || !ID.test(o.from || '') || o.from === me.id) return;
    if (!o.keys || typeof o.keys !== 'object' || typeof o.keys[me.id] !== 'string' || o.keys[me.id].length > 200) return; // pas pour moi
    if (typeof o.box !== 'string' || o.box.length > 120000) return;
    const go = async () => {
      const p = this.people.get(o.from);
      if (!p || this.stories.has(id)) return;
      const raw = await unsealRaw(await this._pair(o.from, p.pub), unb64(o.keys[me.id]) || new Uint8Array(0));
      if (!raw || raw.length !== 32) return; // pas vraiment de lui
      const k = await storyKey(raw);
      const m = cleanStory(await unseal(k, unb64(o.box) || new Uint8Array(0)), this.opts);
      if (!m || m.id !== id || m.uid !== o.from || this.stories.has(id)) return;
      if (o.fo === 1) m.fo = true; else m.cf = true; // « abonnés » ou « amis proches »
      this.skeys.set(id, k);
      this._addStory(m);
    };
    if (this.people.has(o.from)) return go();
    const w = this.waiting.get(o.from) || [];
    if (w.length < 300) w.push(go);
    this.waiting.set(o.from, w);
  }
  _addStory(m) {
    const id = m.id;
    if (this.banned(m.uid, m.by)) return;
    this.stories.set(id, m);
    if (this.stories.size > 400) { const old = [...this.stories.values()].sort((a, b) => a.ts - b.ts)[0]; this.stories.delete(old.id); this.skeys.delete(old.id); if (old.id === id) return; }
    this.onEvent('story', m);
  }
  async _comment([post, cid], payload, url) {
    if (!ID.test(post || '') || !ID.test(cid || '')) return;
    const k = `c:${post}/${cid}`;
    if (!payload.length) { this._mark(k, url, false); if (this.comments.get(post)?.delete(cid)) this.onEvent('comment', post); return; }
    this._mark(k, url);
    if (this.comments.get(post)?.has(cid)) return;
    const c = cleanComment(await unseal(this.key, payload), this.opts);
    if (!c || c.id !== cid || c.post !== post || this.banned(c.uid, c.by)) return;
    let m = this.comments.get(post);
    if (!m) this.comments.set(post, m = new Map());
    if (m.has(cid) || m.size >= 400) return;
    m.set(cid, c);
    this.onEvent('comment', post, c);
  }
  async _profile(uid, payload, url) {
    if (!ID.test(uid || '')) return;
    if (!payload.length) { this._mark('p:' + uid, url, false); return; }
    const p = cleanProfile(await unseal(this.key, payload), this.opts), me = this.me();
    if (!p || p.uid !== uid) return;
    if (me && uid === me.id) { // ma fiche : est-ce bien la mienne, à jour ?
      this._mark('p:' + uid, url, p.pub.x === this.dh?.pub.x && p.pub.y === this.dh?.pub.y && p.by === me.user && p.ts >= (this.profileTs || 0));
      return;
    }
    // la clé d'un compte ne change pas : sinon, quelqu'un pourrait lire ses messages à sa place
    const pin = p.pub.x + '.' + p.pub.y;
    if (this.pins[uid] && this.pins[uid] !== pin) return;
    if (!this.pins[uid]) { this.pins[uid] = pin; try { this.store?.setItem('mc.pins', JSON.stringify(this.pins)); } catch { /* plein */ } }
    const old = this.people.get(uid);
    if (old && old.ts >= p.ts) return;
    this.people.set(uid, p);
    this.onEvent('person', p);
    const w = this.waiting.get(uid);
    if (w) { this.waiting.delete(uid); for (const f of w) f(); }
  }
  async _dmIn(from, id, payload) {
    if (!ID.test(from || '') || !ID.test(id || '') || !payload?.length || this.dmSeen.has(id)) return;
    const h = await unseal(this.key, payload), me = this.me();
    if (!h || h.v !== 1 || h.id !== id || h.from !== from || h.to !== me?.id || !okTs(h.ts, Date.now()) || typeof h.box !== 'string' || h.box.length > 16000) return;
    const go = async () => {
      const p = this.people.get(from);
      if (!p || this.dmSeen.has(id)) return;
      const raw = await unsealRaw(await this._pair(from, p.pub), unb64(h.box) || new Uint8Array(0));
      if (!raw || this.dmSeen.has(id)) return;  // pas pour moi, ou pas vraiment de lui
      let b; try { b = JSON.parse(dec.decode(raw)); } catch { return; }
      const body = cleanDmBody(b);
      if (!body || (this.banned(from, p.by) && body.kind !== 'report')) return;
      this.dmSeen.add(id);
      const lang = this.opts.validLang?.(h.lang) === false ? p.lang : h.lang;
      this.onEvent('dm', { id, from, by: p.by, name: p.name, color: p.color, av: p.av, lang, ts: h.ts, ...body });
    };
    if (this.people.has(from)) return go();
    const w = this.waiting.get(from) || [];
    if (w.length < 300) w.push(go);
    this.waiting.set(from, w);
  }
  async _like([post, uid], payload, url) {
    if (!ID.test(post || '') || !ID.test(uid || '')) return;
    const k = `l:${post}/${uid}`;
    if (!payload.length) { this._mark(k, url, false); if (this.likes.get(post)?.delete(uid)) this.onEvent('like', post); return; }
    this._mark(k, url);
    if (this.likes.get(post)?.has(uid)) return;
    const l = await unseal(this.key, payload);
    if (!l || l.v !== 1 || l.uid !== uid) return;
    let m = this.likes.get(post);
    if (!m) this.likes.set(post, m = new Map());
    if (m.has(uid)) return;
    m.set(uid, USER.test(l.by || '') ? l.by : '');
    this.onEvent('like', post);
  }

  /* ----- réparation : je republie ce qui est à moi si un relais l'a oublié ----- */
  _watch() {
    for (const c of this.bus.clients) {
      if (!KEEPS(c.url)) continue;
      if (c.state !== 'open') {
        if (this.openAt.has(c.url)) { this.openAt.delete(c.url); this.healed.delete(c.url); for (const s of this.where.values()) s.delete(c.url); }
        continue;
      }
      if (!this.openAt.has(c.url)) this.openAt.set(c.url, Date.now());
      else if (!this.healed.has(c.url) && Date.now() - this.openAt.get(c.url) > SYNC_MS) {
        this.healed.add(c.url);
        this._heal(c.url).catch(() => {});
      }
    }
  }
  async _heal(url) {
    const only = u => u === url, me = this.me(), now = Date.now();
    for (const [id, g] of Object.entries(this.gone)) {
      if (now - g.ts > GONE_DAYS * 864e5) delete this.gone[id];
      else this._erase(id, g.n || 1, only);
    }
    this._saveGone();
    for (const p of await this.mine.posts()) if (!this._has('m:' + p.id, url) && !this.gone[p.id]) await this.put(p, only);
    for (const c of this.mine.comments()) if (!this._has(`c:${c.post}/${c.id}`, url)) await this.comment(c, only);
    for (const id of this.mine.likes()) if (!this._has(`l:${id}/${me.id}`, url)) await this.like(id, true, only);
    if (!this._has('p:' + me.id, url)) await this.profile(only);
    for (const uid of this.mine.follows?.() || []) if (!this._has(`f:${uid}/${me.id}`, url)) await this.followUser(uid, true, only);
    for (const st of await this.mine.stories()) {
      if (now - st.ts > STORY_MS) this.dropStory(st.id, st.n || 1, only, st.an || 0);
      else if (!this._has('s:' + st.id, url) && st.blob) await this.putStory(st, only);
    }
    // mes messages privés : republiés s'ils ont disparu ; effacés des relais après DM_DAYS jours
    let k = 0;
    for (const d of await this.mine.dms()) {
      if (now - d.ts > DM_DAYS * 864e5) this.dmErase(d.to.uid, d.id, d.n || 0, only);
      else if (!this._has('x:' + d.id, url)) await this.dm(d.to, d, only);
      if (++k % 20 === 0) await sleep(50);
    }
  }
  _saveGone() { try { this.store?.setItem('mc.gone', JSON.stringify(this.gone)); } catch { /* plein */ } }
}
