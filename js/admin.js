// L'équipe : qui est administrateur, et la liste signée des comptes et publications bloqués.
// Pas de serveur : un administrateur signe sa liste avec sa clé de signature (tirée de ses 12 mots, js/seed.js) ;
// chaque appli vérifie la signature avec la clé publique écrite ICI, dans le code. Personne d'autre ne peut faire
// une liste acceptée. Limite : c'est l'appli qui obéit. Quelqu'un qui écrit son propre programme peut l'ignorer
// (voir docs/SECURITY.md) ; il faudra un serveur pour une vraie suppression.
import { shape, parseNet } from './net.js';

// Les administrateurs reconnus. Pour en ajouter un : il crée son compte (avec mots de secours), copie
// « Mon code d'administrateur » dans les réglages, et on colle ici ce que donne parseAdminCode(code).
export const ADMINS = [
  // @lavithegote, ajouté le 10/12/2026 (code copié depuis ses réglages)
  { user: 'lavithegote', uid: 'k2aaa1b513746bb969216',
    dh: { x: 'Qd1QHtKvl3CbIzxgFZPkPoXCFuQzMVp8dBoY0x9QXpA', y: 'KULmi0rId-W4kB8999oXGEWU2CzLpQaN-n4MXO5PaAY' },
    sig: { x: 'vIPHDNjleW5zIr5LD9DoqTvWBTHmWyqUEsEqXJWOGno', y: 'BJU_LszAKVovE78zMHVRWgYghMCe8o9a0d_c0TVBLhE' } },
];
// Comptes à qui les réglages proposent « Mon code d'administrateur »
export const ADMIN_CANDIDATES = ['lavithegote'];

const enc = new TextEncoder();
const b64 = u => { let s = ''; for (const x of new Uint8Array(u)) s += String.fromCharCode(x); return btoa(s); };
const unb64 = s => { try { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); } catch { return null; } };
const ID = shape(/^[\w-]{1,40}$/), USER = shape(/^(?!(?:__proto__|constructor)$)[a-z0-9._]{3,24}$/), PUBK = shape(/^[A-Za-z0-9_-]{43}$/);
const okPub = p => !!p && PUBK.test(p.x || '') && PUBK.test(p.y || '');

// « Mon code d'administrateur » : rien de secret (identifiant et clés publiques)
export const adminCode = (user, k) => ['unisson-admin', user, k.uid, k.dh.pub.x, k.dh.pub.y, k.sig.pub.x, k.sig.pub.y].join(':');
export function parseAdminCode(code) {
  const p = String(code || '').trim().split(':');
  if (p.length !== 7 || p[0] !== 'unisson-admin' || !USER.test(p[1]) || !ID.test(p[2])) return null;
  const a = { user: p[1], uid: p[2], dh: { x: p[3], y: p[4] }, sig: { x: p[5], y: p[6] } };
  return okPub(a.dh) && okPub(a.sig) ? a : null;
}
export const okAdmin = a => !!a && USER.test(a.user || '') && ID.test(a.uid || '') && okPub(a.dh) && okPub(a.sig);

/* ---------- La liste : { by, ts, users: { uid: { u, ts, why } }, posts: { id: { u, ts } }, revoke: { uid: ts } } ---------- */
export const emptyBans = by => ({ by, ts: 0, users: {}, posts: {}, revoke: {} });
const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
export function cleanBans(o, uid) {
  if (!o || typeof o !== 'object' || o.by !== uid || !int(o.ts, 1.6e12, 1e13)) return null;
  const out = emptyBans(uid); out.ts = o.ts;
  for (const [k, v] of Object.entries(o.users || {}).slice(0, 20000)) if (ID.test(k) && USER.test(v?.u || '')) out.users[k] = { u: v.u, ts: int(v.ts, 0, 1e13) ? v.ts : 0, why: typeof v.why === 'string' ? v.why.slice(0, 20) : '' };
  for (const [k, v] of Object.entries(o.posts || {}).slice(0, 50000)) if (ID.test(k)) out.posts[k] = { u: USER.test(v?.u || '') ? v.u : '', ts: int(v?.ts, 0, 1e13) ? v.ts : 0 };
  for (const [k, v] of Object.entries(o.revoke || {})) if (ID.test(k) && k !== uid) out.revoke[k] = int(v, 0, 1e13) ? v : 0;
  return out;
}
export async function signBans(sigPriv, data) {
  const d = JSON.stringify(data);
  return { d, sig: b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, sigPriv, enc.encode(d))) };
}
// → la liste, si elle est bien signée par cet administrateur ; sinon null
export async function verifyBans(admin, signed) {
  if (!okAdmin(admin) || typeof signed?.d !== 'string' || typeof signed?.sig !== 'string') return null;
  const sig = unb64(signed.sig); if (!sig || sig.length !== 64) return null;
  try {
    const k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: admin.sig.x, y: admin.sig.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, sig, enc.encode(signed.d))) return null;
    return cleanBans(parseNet(signed.d), admin.uid);
  } catch { return null; }
}
// Toutes les listes vérifiées → ce qui est bloqué. Un administrateur dont un AUTRE a retiré les droits (téléphone
// volé) ne compte plus : ni sa liste, ni ses retraits. S'ils se retirent les droits l'un l'autre, aucun des deux ne
// compte : il faut alors corriger ADMINS dans le code.
export function mergeBans(lists, admins = ADMINS) {
  const known = new Set(admins.map(a => a.uid)), revoked = new Set();
  for (const [uid, l] of lists) if (known.has(uid)) for (const r of Object.keys(l.revoke)) if (r !== uid && known.has(r)) revoked.add(r);
  const out = { users: new Set(), names: new Set(), posts: new Set(), revoked, by: new Map() };
  for (const [uid, l] of lists) {
    if (!known.has(uid) || revoked.has(uid)) continue;
    for (const [k, v] of Object.entries(l.users)) { out.users.add(k); out.names.add(v.u); out.by.set(k, uid); }
    for (const k of Object.keys(l.posts)) out.posts.add(k);
  }
  return out;
}
export const isBanned = (B, uid, user, post) => !!B && ((uid && B.users.has(uid)) || (user && B.names.has(user)) || (post && B.posts.has(post)));
