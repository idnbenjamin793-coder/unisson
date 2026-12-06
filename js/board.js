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
export const chunksOf = size => Math.max(1, Math.ceil(size / CHUNK));
const SYNC_MS = 6000;           // après la connexion à un relais, le temps qu'il redonne tout ce qu'il garde
const GONE_DAYS = 14;           // une publication effacée est ré-effacée à chaque lancement pendant 14 jours
export const DM_DAYS = 14;      // un message privé reste sur les relais 14 jours (le temps que l'autre le reçoive)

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
const DM_KINDS = new Set(['text', 'sticker', 'voice', 'img', 'vid']);
const DMT = /^(image\/(jpeg|png|webp|gif)|video\/(webm|mp4|quicktime|x-matroska)|audio\/(webm|mp4|ogg|mpeg|aac|x-m4a|wav))(;[\w=.,\- ]{0,60})?$/;
// le contenu d'un message privé (déjà déchiffré) : texte, sticker, message vocal, photo, vidéo
export function cleanDmBody(b) {
  if (!b || typeof b !== 'object') return null;
  const kind = b.kind || 'text';
  if (!DM_KINDS.has(kind)) return null;
  const o = { kind }, text = str(b.text, 1000).trim();
  if (text) o.text = text;
  if (kind === 'text' && !text) return null;
  if (kind === 'sticker') {
    if (typeof b.sticker === 'string' && /^[\w-]{1,20}$/.test(b.sticker)) o.sticker = b.sticker;
    else if (typeof b.emoji === 'string' && b.emoji.trim() && b.emoji.length <= 16) o.emoji = b.emoji.trim();
    else return null;
  }
  if (kind === 'voice' || kind === 'vid') o.dur = int(b.dur, 0, 3600e3) ? b.dur : 0;
  if (kind === 'img' || kind === 'vid') { o.w = int(b.w, 1, 20000) ? b.w : 0; o.h = int(b.h, 1, 20000) ? b.h : 0; }
  if (b.mt !== undefined || kind === 'img' || kind === 'vid') {
    if (typeof b.mt !== 'string' || !DMT.test(b.mt) || !int(b.size, 1, MAX_MEDIA) || b.n !== chunksOf(b.size)) return null;
    if ((kind === 'img') !== /^image\//.test(b.mt) || (kind === 'vid' && !/^video\//.test(b.mt)) || (kind === 'voice' && !/^audio\//.test(b.mt))) return null;
    Object.assign(o, { mt: b.mt, n: b.n, size: b.size });
  }
  return o;
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { try { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } catch { return null; } };
const EC = { name: 'ECDH', namedCurve: 'P-256' };
// Ma paire de clés pour les messages privés : la clé secrète ne quitte jamais l'appareil
export async function dhKeys(store) {
  let j = null;
  try { j = JSON.parse(store?.getItem('mc.dh') || 'null'); } catch { j = null; }
  if (!j?.priv?.d || !okPub(j.pub)) {
    const kp = await crypto.subtle.generateKey(EC, true, ['deriveKey']);
    const pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
    j = { priv: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: { x: pub.x, y: pub.y } };
    try { store?.setItem('mc.dh', JSON.stringify(j)); } catch { /* rien */ }
  }
  return { priv: await crypto.subtle.importKey('jwk', j.priv, EC, false, ['deriveKey']), pub: j.pub };
}
async function pairKey(priv, pub) {
  const k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y, ext: true }, EC, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: k }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/* ---------- L'espace partagé ---------- */
// Évènements : post(p), gone(id), comment(postId, c), like(postId), person(fiche), dm(message reçu)
export class Board {
  constructor(bus, { me, mine = {}, validLang, reserved, onEvent, store = globalThis.localStorage } = {}) {
    Object.assign(this, { bus, me, store, onEvent: onEvent || (() => {}) });
    this.mine = { posts: async () => [], comments: () => [], likes: () => [], dms: async () => [], ...mine };
    this.opts = { validLang, reserved };
    this.posts = new Map();     // id → publication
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
  }
  async open(name) {
    Object.assign(this, await boardKeys(name));
    this.dh = await dhKeys(this.store);
    const P = this.prefix, me = this.me();
    this.offs = [
      this.bus.onMatch(P + '/m/+', (t, p, u) => this._post(t.slice(P.length + 3), p, u)),
      this.bus.onMatch(P + '/c/+/+', (t, p, u) => this._comment(t.slice(P.length + 3).split('/'), p, u)),
      this.bus.onMatch(P + '/l/+/+', (t, p, u) => this._like(t.slice(P.length + 3).split('/'), p, u)),
      this.bus.onMatch(P + '/p/+', (t, p, u) => this._profile(t.slice(P.length + 3), p, u)),
    ];
    if (me) {
      const box = `${P}/x/${me.id}/`;
      this.offs.push(this.bus.onMatch(box + '+/+', (t, p, u) => this._dmIn(...t.slice(box.length).split('/'), p, u)));
      for (const d of await this.mine.dms()) this.follow(d.to.uid);
      this.profile().catch(() => {});
    }
    this.tick = setInterval(() => this._watch(), 1500);
    return this;
  }
  close() { this.offs?.forEach(f => f()); this.follows.forEach(f => f()); this.follows.clear(); clearInterval(this.tick); }
  get online() { return this.bus.clients.some(c => KEEPS(c.url) && c.state === 'open'); }

  /* ----- ce que j'envoie ----- */
  // post = { id, ts, lang, text, place, w, h, filter, speech, thumb, blob, mt }
  async put(post, only = KEEPS) {
    if (!this.key || !post?.blob) return false;
    const bytes = new Uint8Array(await post.blob.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_MEDIA) return false;
    const P = this.prefix, n = chunksOf(bytes.length);
    let sent = false;
    // les morceaux d'abord : quand les autres voient la publication, son image est déjà là
    for (let i = 0; i < n; i++) {
      sent = this.bus.retain(`${P}/d/${post.id}/${i}`, await sealRaw(this.key, bytes.subarray(i * CHUNK, (i + 1) * CHUNK)), only) || sent;
      if (i % 4 === 3) await sleep(30);
    }
    const me = this.me();
    const meta = {
      v: 1, id: post.id, uid: me.id, by: me.user, name: me.name, color: me.color, av: me.avSmall || '',
      lang: post.lang, ts: post.ts, text: post.text || '', place: post.place || '', w: post.w || 0, h: post.h || 0,
      filter: post.filter || '', thumb: post.thumb || '', mt: (post.mt || post.blob.type || 'image/jpeg').slice(0, 80), n, size: bytes.length,
    };
    if (post.speech?.length) meta.speech = post.speech;
    if (me.vf) meta.vf = me.vf;
    return this.bus.retain(`${P}/m/${post.id}`, await seal(this.key, meta), only) && sent;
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
    for (const f of ['text', 'sticker', 'emoji', 'dur', 'w', 'h']) if (msg[f] !== undefined && msg[f] !== '') body[f] = msg[f];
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
  // mon compte s'en va : ma fiche disparaît des relais
  forget() { const me = this.me(); if (me && this.key) this.bus.retain(`${this.prefix}/p/${me.id}`, new Uint8Array(0), KEEPS); }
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
    this.follows.set(uid, this.bus.onMatch(base + '+', (t, p, u) => this._mark('x:' + t.slice(base.length), u, p.length > 0)));
  }

  // c = { id, post, text, lang, ts }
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
    const m = this.posts.get(id);
    if (!m || !this.key) return Promise.resolve(null);
    return this._gather(id, `${this.prefix}/d/${id}/`, m, this.key);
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
    if (this.posts.has(id) || this.dead.has(id) || this.gone[id]) return;
    const m = cleanPost(await unseal(this.key, payload), this.opts);
    if (!m || m.id !== id || this.posts.has(id) || this.dead.has(id)) return;
    this.posts.set(id, m);
    if (this.posts.size > 600) { // on garde les plus récentes
      const old = [...this.posts.values()].sort((a, b) => a.ts - b.ts)[0];
      this.posts.delete(old.id); if (old.id === id) return;
    }
    this.onEvent('post', m);
  }
  async _comment([post, cid], payload, url) {
    if (!ID.test(post || '') || !ID.test(cid || '')) return;
    const k = `c:${post}/${cid}`;
    if (!payload.length) { this._mark(k, url, false); if (this.comments.get(post)?.delete(cid)) this.onEvent('comment', post); return; }
    this._mark(k, url);
    if (this.comments.get(post)?.has(cid)) return;
    const c = cleanComment(await unseal(this.key, payload), this.opts);
    if (!c || c.id !== cid || c.post !== post) return;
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
      if (!body) return;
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
