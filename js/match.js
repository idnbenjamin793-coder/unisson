// Multichat — Rencontre : met en relation deux personnes au hasard, sans serveur à nous.
// Tout passe par un « hall » sur les relais MQTT. Chaque personne qui cherche l'annonce toutes les 2,5 s ; des deux,
// celle qui a le plus petit identifiant propose un salon privé tout neuf, l'autre accepte. Une proposition sans
// réponse expire : on en essaie une autre.
//
// Ce que le hall protège (v45) :
// - Le hall est lisible par tous (sa clé est dans le code publié). On n'y met donc ni le code du salon ni le compte :
//   · chaque recherche a une identité jetable : deux clés tirées au hasard (échange ECDH + signature ECDSA), et un
//     identifiant qui en est l'empreinte (« z » + 24 chiffres hexadécimaux). Il ne mène à aucun compte ;
//   · chaque message du hall est signé par cette identité : on ne peut pas parler à la place d'une autre recherche ;
//   · le salon a une vraie clé (26 caractères, ≈ 128 bits), envoyée scellée avec le secret ECDH entre les deux
//     personnes seulement. Qui écoute le hall voit qu'une proposition a lieu, jamais la clé, donc jamais la conversation.
import { roomKeys, seal, unseal, normRoom, shape } from './net.js';
import { newRoomKey, RKEY } from './door.js';

export const HALL = 'meet-hall-v2'; // v2 : l'ancien hall (v1) laissait voir le code du salon à tout le monde
const base = l => String(l || '').toLowerCase().split('-')[0];
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const b64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); const r = atob(s); return Uint8Array.from(r, c => c.charCodeAt(0)); };
const rnd = () => hex(crypto.getRandomValues(new Uint8Array(8)));

export const SID = shape(/^z[0-9a-f]{24}$/);                 // identifiant jetable d'une recherche
const KEY64 = shape(/^[A-Za-z0-9_-]{86,88}$/);               // clé publique P-256 brute (65 octets) en base 64
const SIG64 = shape(/^[A-Za-z0-9_-]{85,88}$/);               // signature ECDSA P-256 (64 octets) en base 64
const SEALED = shape(/^[A-Za-z0-9_-]{40,200}$/);             // le code du salon, scellé
const FRESH = 120000;                                        // un message signé plus ancien ou plus lointain que ça est refusé

// Les messages du hall viennent d'inconnus : on ne garde que ce qui est attendu (la signature se vérifie à part).
export function cleanHall(m, validLang = () => true) {
  if (!m || typeof m !== 'object' || !['seek', 'here', 'prop', 'ok'].includes(m.t)) return null;
  if (typeof m.id !== 'string' || m.id.length > 40 || !SID.test(m.from)) return null;
  const o = { t: m.t, id: m.id, from: m.from, x: m.x ? 1 : 0 };
  if (!KEY64.test(m.k) || !KEY64.test(m.sk) || !SIG64.test(m.sig) || !Number.isFinite(m.ts)) return null;
  Object.assign(o, { k: m.k, sk: m.sk, sig: m.sig, ts: m.ts });
  if (m.lang !== undefined) { if (!validLang(m.lang)) return null; o.lang = m.lang; }
  if (m.t === 'prop' || m.t === 'ok') {
    if (!SID.test(m.to) || !SEALED.test(m.c)) return null;
    o.to = m.to; o.c = m.c;
  }
  if ((m.t === 'seek' || m.t === 'prop') && !o.lang) return null;
  return o;
}

// Ce que la signature couvre : tout, dans un ordre fixe, avec un préfixe propre au hall.
const signed = m => enc.encode(['multichat-hall-v2', m.t, m.id, m.from, m.lang || '', m.x ? 1 : 0, m.ts, m.to || '', m.c || '', m.k, m.sk].join('|'));
const AAD = (t, from, to) => enc.encode(['multichat-hall-v2', t, from, to].join('|'));

// Identité jetable d'une recherche : clés tirées maintenant, jamais gardées, jamais liées à un compte.
export async function newIdentity() {
  const dh = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const sg = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const k = new Uint8Array(await crypto.subtle.exportKey('raw', dh.publicKey)), sk = new Uint8Array(await crypto.subtle.exportKey('raw', sg.publicKey));
  return { dh, sg, k: b64(k), sk: b64(sk), sid: await sidOf(k, sk) };
}
async function sidOf(k, sk) {
  const all = new Uint8Array(k.length + sk.length); all.set(k); all.set(sk, k.length);
  return 'z' + hex(new Uint8Array(await crypto.subtle.digest('SHA-256', all))).slice(0, 24);
}
// Le message vient-il bien de l'identité qu'il annonce ? (l'identifiant est l'empreinte des deux clés, la signature les prouve)
export async function verifyHall(m, now = Date.now()) {
  try {
    if (Math.abs(now - m.ts) > FRESH) return false;
    const k = unb64(m.k), sk = unb64(m.sk);
    if (k.length !== 65 || sk.length !== 65 || await sidOf(k, sk) !== m.from) return false;
    const key = await crypto.subtle.importKey('raw', sk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64(m.sig), signed(m));
  } catch { return false; }
}
// Signe un message du hall avec l'identité de la recherche (ajoute id, ts, k, sk et sig si absents).
export async function signHall(ident, o) {
  o.sk = ident.sk; o.k = ident.k; o.from = ident.sid;
  o.sig = b64(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ident.sg.privateKey, signed(o))));
  return o;
}
// Clé AES des deux personnes : ECDH entre mon identité jetable et la clé de l'autre, liée à la paire (proposeur, destinataire).
export async function pairKey(mine, theirK, from, to) {
  const pub = await crypto.subtle.importKey('raw', unb64(theirK), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, mine.dh.privateKey, 256));
  const ctx = enc.encode('multichat-meet-v2|' + from + '|' + to + '|'), all = new Uint8Array(ctx.length + bits.length); all.set(ctx); all.set(bits, ctx.length);
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', all), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function sealRoom(key, t, from, to, room) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD(t, from, to) }, key, enc.encode(room)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
}
export async function openRoom(key, t, from, to, c) {
  try {
    const b = unb64(c);
    const pt = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: AAD(t, from, to) }, key, b.subarray(12)));
    return RKEY.test(pt) ? pt : null;
  } catch { return null; }
}

export class Matcher {
  constructor(bus, me, { onMatch = () => {}, onCount = () => {}, validLang = () => true, isBlocked = () => false, otherLang = false, every = 2500, wait = 3500, now = () => Date.now() } = {}) {
    Object.assign(this, { bus, me: { ...me }, onMatch, onCount, validLang, isBlocked, otherLang, every, wait, now });
    this.state = 'idle'; // idle (présent dans le hall) | seek (cherche) | matched
    this.others = new Map(); // qui cherche en ce moment : id -> { lang, x, k, at }
    this.present = new Map(); // qui est dans le hall : id -> at
    this.recent = new Map(); // id -> date jusqu'à laquelle on évite cette personne (on vient de la quitter)
    this.seen = new Set(); this.pending = null;
    this.tokens = 300; this.tokAt = now();
  }
  // Mon identifiant dans le hall et dans le salon : celui de cette recherche, jamais celui du compte.
  get sid() { return this.me.id; }
  async attach() {
    if (this.key || this.closed) return;
    if (!this.attaching) this.attaching = (async () => {
      const [{ topic, key }, ident] = await Promise.all([roomKeys(HALL), newIdentity()]);
      if (this.closed) return;
      this.ident = ident; this.me.id = ident.sid;
      Object.assign(this, { topic, key });
      this.off = this.bus.on(topic, p => this._in(p));
      this.hereT = setInterval(() => { if (this.state !== 'seek') this._send({ t: 'here' }); this._count(); }, 10000);
      this._send({ t: 'here' });
    })();
    await this.attaching;
  }
  async seek() {
    await this.attach();
    if (this.closed) return;
    this.state = 'seek'; this.pending = null;
    clearInterval(this.seekT); clearTimeout(this.pendT);
    this._send({ t: 'seek' });
    this.seekT = setInterval(() => { this._send({ t: 'seek' }); this._count(); }, this.every);
    this._tryAll();
  }
  // en appel (ou sur l'écran d'accueil) : on ne cherche plus, mais on reste compté présent
  pause() {
    const was = this.state === 'seek';
    this.state = 'idle'; this.pending = null; clearInterval(this.seekT); clearTimeout(this.pendT);
    if (was) this._send({ t: 'here' });
  }
  avoid(id, ms = 90000) { this.recent.set(id, Math.max(this.recent.get(id) || 0, this.now() + ms)); }
  close() { this.pause(); this.closed = true; clearInterval(this.hereT); this.off?.(); }
  get count() { this._prune(); return this.present.size + 1; }
  get seekers() { this._prune(); return this.others.size; }
  _prune() {
    const now = this.now();
    for (const [id, at] of this.present) if (now - at > 25000) this.present.delete(id);
    for (const [id, o] of this.others) if (now - o.at > 3 * this.every + 500) this.others.delete(id);
    for (const [id, until] of this.recent) if (until < now) this.recent.delete(id);
  }
  _count() { this.onCount(this.count, this.seekers); }
  async _send(o) {
    if (!this.key || this.closed) return;
    Object.assign(o, { id: rid(), lang: this.me.lang, x: this.otherLang ? 1 : 0, ts: this.now() });
    await signHall(this.ident, o);
    this.seen.add(o.id);
    this.bus.publish(this.topic, await seal(this.key, o));
  }
  ok(id, lang, x) {
    if (!id || id === this.me.id || this.isBlocked(id)) return false;
    if ((this.recent.get(id) || 0) > this.now()) return false;
    if ((this.otherLang || x) && base(lang) === base(this.me.lang)) return false;
    return true;
  }
  _tryAll() {
    if (this.state !== 'seek' || this.pending) return;
    this._prune();
    const list = [...this.others].filter(([id, o]) => id > this.me.id && this.ok(id, o.lang, o.x));
    if (list.length) this._propose(list[Math.floor(Math.random() * list.length)][0]);
  }
  async _propose(id) {
    const room = newRoomKey(), to = this.others.get(id);
    if (!to) return;
    const p = this.pending = { to: id, room };
    clearTimeout(this.pendT);
    this.pendT = setTimeout(() => {
      if (this.pending !== p) return;
      this.pending = null; this.recent.set(id, this.now() + 8000); // déjà prise : on en essaie une autre
      this._tryAll();
    }, this.wait);
    try {
      const c = await sealRoom(await pairKey(this.ident, to.k, this.me.id, id), 'prop', this.me.id, id, room);
      if (this.pending === p) this._send({ t: 'prop', to: id, c });
    } catch { /* clé de l'autre inutilisable : la proposition expirera */ }
  }
  // « seau à jetons » : le hall est public, et chaque message coûte une vérification de signature
  _allow() {
    const t = this.now();
    this.tokens = Math.min(300, this.tokens + Math.max(0, t - this.tokAt) * 0.1); this.tokAt = t; // 100 messages par seconde, rafale de 300
    if (this.tokens < 1) return false;
    this.tokens -= 1; return true;
  }
  async _in(payload) {
    try { await this._handle(payload); } catch { /* un message du hall inutilisable (clé qui n'en est pas une…) : jeté */ }
  }
  async _handle(payload) {
    if (payload.length > 2000 || !this._allow()) return;
    const m = cleanHall(await unseal(this.key, payload), this.validLang);
    if (!m || this.seen.has(m.id) || this.closed || m.from === this.me.id) return;
    if (!await verifyHall(m, this.now()) || this.closed) return;
    this.seen.add(m.id); if (this.seen.size > 4000) this.seen = new Set([...this.seen].slice(-2000));
    this.present.set(m.from, this.now());
    if (this.present.size > 2000) this._prune();
    if (m.t === 'seek') {
      const isNew = !this.others.has(m.from);
      if (isNew && this.others.size >= 500) return; // le hall n'a pas autant de chercheurs : ce sont de faux
      this.others.set(m.from, { lang: m.lang, x: m.x, k: m.k, at: this.now() });
      if (isNew) this._count();
      if (this.state === 'seek' && !this.pending && m.from > this.me.id && this.ok(m.from, m.lang, m.x)) this._propose(m.from);
    } else if (m.t === 'here') {
      if (this.others.delete(m.from)) this._count(); // ne cherche plus
    } else if (m.t === 'prop' && m.to === this.me.id) {
      if (this.state !== 'seek' || this.pending || !this.ok(m.from, m.lang, m.x)) return;
      let room = null;
      try { room = await openRoom(await pairKey(this.ident, m.k, m.from, this.me.id), 'prop', m.from, this.me.id, m.c); } catch { /* clé inutilisable */ }
      if (!room || this.state !== 'seek' || this.pending || this.closed) return; // pas scellé pour moi, ou je ne cherche plus
      const c = await sealRoom(await pairKey(this.ident, m.k, m.from, this.me.id), 'ok', this.me.id, m.from, room);
      if (this.state !== 'seek' || this.pending || this.closed) return;
      this._send({ t: 'ok', to: m.from, c });
      this._done(m.from, m.lang, room, false);
    } else if (m.t === 'ok' && m.to === this.me.id) {
      if (this.state !== 'seek' || this.pending?.to !== m.from) return;
      const p = this.pending;
      const room = await openRoom(await pairKey(this.ident, m.k, this.me.id, m.from), 'ok', m.from, this.me.id, m.c);
      if (room !== p.room || this.pending !== p || this.state !== 'seek' || this.closed) return; // seule la personne visée connaît la clé
      this._done(m.from, m.lang, room, true);
    }
  }
  _done(id, lang, room, proposed) {
    clearInterval(this.seekT); clearTimeout(this.pendT);
    this.state = 'matched'; this.pending = null; this.others.delete(id);
    this._send({ t: 'here' }); // les autres savent tout de suite qu'on n'est plus libre
    this.onMatch({ id, lang, room: normRoom(room), proposed });
  }
}
const rid = () => Date.now().toString(36) + rnd();
