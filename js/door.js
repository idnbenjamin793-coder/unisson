// Salons privés : un code court (6 caractères) pour frapper à la porte, et l'accord de la personne qui a créé le salon.
// Le code ne sert qu'à frapper. À lui seul il ne protège rien (31^6 ≈ 900 millions : un ordinateur les essaie tous).
// Le salon a sa vraie clé, longue (26 caractères, environ 128 bits), que personne ne peut deviner. Son créateur l'envoie
// en message privé (chiffré pour un seul compte, ECDH : js/board.js) à chaque personne qu'il accepte.
// Les messages de la porte sont chiffrés avec une clé tirée du code : ce n'est qu'un voile. Qui devine le code peut voir
// qui frappe, et frapper lui-même, mais il n'entre que si le créateur l'accepte.
import { seal, unseal, normRoom, shape } from './net.js';

const enc = new TextEncoder();
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

// pas de 0/o, 1/i/l : on lit et on dicte le code sans se tromper
export const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
function pick(n) {
  const out = [];
  while (out.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n * 2))) if (x < 248 && out.length < n) out.push(ABC[x % 31]); // 248 = 31 × 8 : pas de biais
  return out.join('');
}
export const DOOR_LEN = 6, KEY_LEN = 26;
export const newDoor = () => pick(DOOR_LEN);
export const newRoomKey = () => pick(KEY_LEN);
export const DOOR = shape(/^[a-z0-9]{6}$/), RKEY = shape(/^[a-z2-9]{26}$/);
export const isDoor = code => DOOR.test(normRoom(code));
export const fmtDoor = code => normRoom(code).toUpperCase().replace(/^(...)(...)$/, '$1-$2');

export async function doorKeys(code) {
  const c = normRoom(code);
  const topic = 'unisson/door/' + hex(await sha('door:' + c)).slice(0, 32);
  const key = await crypto.subtle.importKey('raw', await sha('door-key:' + c), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { topic, key };
}

// ce qui arrive sur la porte vient d'inconnus
const ID = shape(/^[\w-]{1,40}$/), USER = shape(/^(?!(?:__proto__|constructor)$)[a-z0-9._]{3,24}$/);
export function cleanDoorMsg(m) {
  if (!m || typeof m !== 'object' || !ID.test(m.id || '')) return null;
  if (m.t === 'knock') {
    if (!ID.test(m.uid || '') || !USER.test(m.user || '')) return null;
    return { t: 'knock', id: m.id, uid: m.uid, user: m.user };
  }
  if (m.t === 'ok' || m.t === 'no') return ID.test(m.to || '') ? { t: m.t, id: m.id, to: m.to } : null;
  return null;
}

// Côté créateur : on ne se laisse pas inonder. Une seule demande à la fois par compte et par salon, au plus 3 demandes
// affichées en même temps, au plus 12 coups par minute et par salon (les autres sont ignorés sans bruit).
export class Gate {
  constructor({ max = 3, perMin = 12 } = {}) { Object.assign(this, { max, perMin }); this.open = new Map(); this.hits = new Map(); this.done = new Map(); }
  admit(code, m, now = Date.now()) {
    const k = code + ':' + m.uid;
    if (this.open.has(k) || now - (this.done.get(k) || 0) < 60e3) return false; // déjà à l'écran, ou réponse à l'instant (il refrappe toutes les 4 s : ça ne compte pas)
    const h = (this.hits.get(code) || []).filter(x => now - x < 60e3); h.push(now); this.hits.set(code, h);
    if (h.length > this.perMin) return false;
    if (this.open.size >= this.max) return false;
    this.open.set(k, m); return true;
  }
  close(code, uid, now = Date.now()) { const k = code + ':' + uid; this.open.delete(k); this.done.set(k, now); }
}

// Une porte : écouter et parler sur le sujet tiré du code
export class Door {
  constructor(bus, code, onMsg) { Object.assign(this, { bus, code: normRoom(code), onMsg }); }
  async open() {
    const { topic, key } = await doorKeys(this.code);
    Object.assign(this, { topic, key });
    if (this.closed) return this;
    this.off = this.bus.on(topic, async p => { const m = cleanDoorMsg(await unseal(key, p)); if (m && !this.closed) this.onMsg(m); });
    return this;
  }
  async send(m) { if (!this.key) await this.open(); return this.bus.publish(this.topic, await seal(this.key, m)); }
  close() { this.closed = true; this.off?.(); }
}
