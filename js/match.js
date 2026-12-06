// Multichat — Rencontre : met en relation deux personnes au hasard, sans serveur à nous.
// Tout passe par un « hall » sur les relais MQTT (chiffré comme les salons). Chaque personne qui cherche
// l'annonce toutes les 2,5 s ; des deux, celle qui a le plus petit identifiant propose un salon privé
// tout neuf, l'autre accepte. Une proposition sans réponse expire : on en essaie une autre.
import { roomKeys, seal, unseal, rid, newRoomCode } from './net.js';

export const HALL = 'meet-hall-v1';
const base = l => String(l || '').toLowerCase().split('-')[0];

// Les messages du hall viennent d'inconnus : on ne garde que ce qui est attendu.
export function cleanHall(m, validLang = () => true) {
  if (!m || typeof m !== 'object' || !['seek', 'here', 'prop', 'ok'].includes(m.t)) return null;
  if (typeof m.id !== 'string' || m.id.length > 40 || typeof m.from !== 'string' || !m.from || m.from.length > 40) return null;
  const o = { t: m.t, id: m.id, from: m.from, x: m.x ? 1 : 0 };
  if (m.lang !== undefined) { if (!validLang(m.lang)) return null; o.lang = m.lang; }
  if (m.t === 'prop' || m.t === 'ok') {
    if (typeof m.to !== 'string' || m.to.length > 40 || typeof m.room !== 'string' || !/^[a-z0-9]{6,24}$/.test(m.room)) return null;
    o.to = m.to; o.room = m.room;
  }
  if ((m.t === 'seek' || m.t === 'prop') && !o.lang) return null;
  return o;
}

export class Matcher {
  constructor(bus, me, { onMatch = () => {}, onCount = () => {}, validLang = () => true, isBlocked = () => false, otherLang = false, every = 2500, wait = 3500 } = {}) {
    Object.assign(this, { bus, me, onMatch, onCount, validLang, isBlocked, otherLang, every, wait });
    this.state = 'idle'; // idle (présent dans le hall) | seek (cherche) | matched
    this.others = new Map(); // qui cherche en ce moment : id -> { lang, x, at }
    this.present = new Map(); // qui est dans le hall : id -> at
    this.recent = new Map(); // id -> date jusqu'à laquelle on évite cette personne (on vient de la quitter)
    this.seen = new Set(); this.pending = null;
  }
  async attach() {
    if (this.key || this.closed) return;
    const { topic, key } = await roomKeys(HALL);
    if (this.closed) return;
    Object.assign(this, { topic, key });
    this.off = this.bus.on(topic, p => this._in(p));
    this.hereT = setInterval(() => { if (this.state !== 'seek') this._send({ t: 'here' }); this._count(); }, 10000);
    this._send({ t: 'here' });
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
  avoid(id, ms = 90000) { this.recent.set(id, Date.now() + ms); }
  close() { this.pause(); this.closed = true; clearInterval(this.hereT); this.off?.(); }
  get count() { this._prune(); return this.present.size + 1; }
  get seekers() { this._prune(); return this.others.size; }
  _prune() {
    const now = Date.now();
    for (const [id, at] of this.present) if (now - at > 25000) this.present.delete(id);
    for (const [id, o] of this.others) if (now - o.at > 3 * this.every + 500) this.others.delete(id);
  }
  _count() { this.onCount(this.count, this.seekers); }
  async _send(o) {
    if (!this.key || this.closed) return;
    Object.assign(o, { id: rid(), from: this.me.id, lang: this.me.lang, x: this.otherLang ? 1 : 0 });
    this.seen.add(o.id);
    this.bus.publish(this.topic, await seal(this.key, o));
  }
  ok(id, lang, x) {
    if (!id || id === this.me.id || this.isBlocked(id)) return false;
    if ((this.recent.get(id) || 0) > Date.now()) return false;
    if ((this.otherLang || x) && base(lang) === base(this.me.lang)) return false;
    return true;
  }
  _tryAll() {
    if (this.state !== 'seek' || this.pending) return;
    this._prune();
    const list = [...this.others].filter(([id, o]) => id > this.me.id && this.ok(id, o.lang, o.x));
    if (list.length) this._propose(list[Math.floor(Math.random() * list.length)][0]);
  }
  _propose(id) {
    const room = newRoomCode();
    this.pending = { to: id, room };
    this._send({ t: 'prop', to: id, room });
    clearTimeout(this.pendT);
    this.pendT = setTimeout(() => {
      if (this.pending?.to !== id) return;
      this.pending = null; this.recent.set(id, Date.now() + 8000); // déjà prise : on en essaie une autre
      this._tryAll();
    }, this.wait);
  }
  async _in(payload) {
    const m = cleanHall(await unseal(this.key, payload), this.validLang);
    if (!m || this.seen.has(m.id) || this.closed) return;
    this.seen.add(m.id); if (this.seen.size > 4000) this.seen = new Set([...this.seen].slice(-2000));
    if (m.from === this.me.id) return;
    this.present.set(m.from, Date.now());
    if (m.t === 'seek') {
      const isNew = !this.others.has(m.from);
      this.others.set(m.from, { lang: m.lang, x: m.x, at: Date.now() });
      if (isNew) this._count();
      if (this.state === 'seek' && !this.pending && m.from > this.me.id && this.ok(m.from, m.lang, m.x)) this._propose(m.from);
    } else if (m.t === 'here') {
      if (this.others.delete(m.from)) this._count(); // ne cherche plus
    } else if (m.t === 'prop' && m.to === this.me.id) {
      if (this.state !== 'seek' || this.pending || !this.ok(m.from, m.lang, m.x)) return;
      this._send({ t: 'ok', to: m.from, room: m.room });
      this._done(m.from, m.lang, m.room, false);
    } else if (m.t === 'ok' && m.to === this.me.id) {
      if (this.state !== 'seek' || this.pending?.to !== m.from || this.pending.room !== m.room) return;
      this._done(m.from, m.lang, m.room, true);
    }
  }
  _done(id, lang, room, proposed) {
    clearInterval(this.seekT); clearTimeout(this.pendT);
    this.state = 'matched'; this.pending = null; this.others.delete(id);
    this._send({ t: 'here' }); // les autres savent tout de suite qu'on n'est plus libre
    this.onMatch({ id, lang, room, proposed });
  }
}
