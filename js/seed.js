// Mots de secours : 12 mots (128 bits tirés au hasard + 4 bits de contrôle, comme BIP39) dont tout le compte découle.
// Des 12 mots, on tire (HKDF-SHA-256, chaque usage sa clé) : l'identifiant du compte, la clé des messages privés
// (ECDH P-256), une clé de signature (ECDSA P-256, pour les rôles comme « administrateur ») et la clé de la sauvegarde
// chiffrée gardée sur les relais. Sur un autre appareil, les mêmes 12 mots redonnent exactement les mêmes clés.
// Les clés secrètes sont rangées comme CryptoKey NON exportables : les mots, eux, sont la seule copie lisible.
import { WORDS } from './words.js';

const enc = new TextEncoder();
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const b64u = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

/* ---------- 12 mots <-> 16 octets ---------- */
export const newSeed = () => crypto.getRandomValues(new Uint8Array(16));
async function checkBits(seed) { return new Uint8Array(await crypto.subtle.digest('SHA-256', seed))[0] >> 4; }
export async function toWords(seed) {
  if (!(seed instanceof Uint8Array) || seed.length !== 16) throw new Error('seed');
  let bits = [...seed].map(b => b.toString(2).padStart(8, '0')).join('') + (await checkBits(seed)).toString(2).padStart(4, '0');
  return Array.from({ length: 12 }, (_, i) => WORDS[parseInt(bits.slice(i * 11, i * 11 + 11), 2)]);
}
// Ce que la personne tape : espaces, majuscules, virgules, numéros… ; un mot se reconnaît à ses 4 premières lettres.
export function splitWords(text) {
  return String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
}
export function findWord(w) {
  if (WORDS.includes(w)) return WORDS.indexOf(w);
  if (w.length >= 4) { const l = WORDS.filter(x => x.startsWith(w.slice(0, 4))); if (l.length === 1) return WORDS.indexOf(l[0]); }
  return -1;
}
// → { seed } ou { error: 'count' | 'word' (+ bad : les mots inconnus) | 'check' (un mot faux ou dans le désordre) }
export async function fromWords(text) {
  const l = splitWords(text);
  if (l.length !== 12) return { error: 'count', n: l.length };
  const idx = l.map(findWord), bad = l.filter((_, i) => idx[i] < 0);
  if (bad.length) return { error: 'word', bad };
  const bits = idx.map(i => i.toString(2).padStart(11, '0')).join('');
  const seed = new Uint8Array(16);
  for (let i = 0; i < 16; i++) seed[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  if (parseInt(bits.slice(128), 2) !== await checkBits(seed)) return { error: 'check' };
  return { seed };
}

/* ---------- P-256 : la clé publique à partir de la clé secrète (WebCrypto ne sait pas le faire seul) ---------- */
const P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const G = [0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n, 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n];
const md = a => { const r = a % P; return r < 0n ? r + P : r; };
function inv(a) { let [r0, r1, s0, s1] = [md(a), P, 1n, 0n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return md(s0); }
// coordonnées jacobiennes (X, Y, Z) ; a = -3
function dbl([X, Y, Z]) {
  if (!Y || !Z) return [0n, 1n, 0n];
  const d = md(Y * Y), b = md(X * d), zz = md(Z * Z), m = md(3n * (X - zz) * (X + zz));
  const x = md(m * m - 8n * b);
  return [x, md(m * (4n * b - x) - 8n * d * d), md(2n * Y * Z)];
}
function add(p, q) {
  if (!p[2]) return q; if (!q[2]) return p;
  const [X1, Y1, Z1] = p, [X2, Y2, Z2] = q, z1 = md(Z1 * Z1), z2 = md(Z2 * Z2);
  const u1 = md(X1 * z2), u2 = md(X2 * z1), s1 = md(Y1 * Z2 * z2), s2 = md(Y2 * Z1 * z1);
  if (u1 === u2) return s1 === s2 ? dbl(p) : [0n, 1n, 0n];
  const h = md(u2 - u1), r = md(s2 - s1), hh = md(h * h), hhh = md(h * hh), v = md(u1 * hh);
  const x = md(r * r - hhh - 2n * v);
  return [x, md(r * (v - x) - s1 * hhh), md(Z1 * Z2 * h)];
}
export function pubOf(d) {
  let R = [0n, 1n, 0n];
  const Q = [G[0], G[1], 1n];
  for (let i = 255; i >= 0; i--) { R = dbl(R); if ((d >> BigInt(i)) & 1n) R = add(R, Q); }
  const zi = inv(R[2]), zi2 = md(zi * zi);
  return [md(R[0] * zi2), md(R[1] * zi2 * zi)];
}
const be32 = n => { const b = new Uint8Array(32); for (let i = 31; i >= 0; i--) { b[i] = Number(n & 255n); n >>= 8n; } return b; };

/* ---------- Tout ce qui découle des 12 mots ---------- */
async function hkdf(seed, label, bytes) {
  const k = await crypto.subtle.importKey('raw', seed, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('unisson-mots-v1'), info: enc.encode(label) }, k, bytes * 8));
}
async function ecKey(seed, label, alg, usages) {
  const r = await hkdf(seed, label, 48);
  const d = BigInt('0x' + hex(r)) % (N - 1n) + 1n; // 1 ≤ d < N (le biais d'un tirage sur 384 bits est négligeable)
  const [x, y] = pubOf(d);
  const jwk = { kty: 'EC', crv: 'P-256', d: b64u(be32(d)), x: b64u(be32(x)), y: b64u(be32(y)), ext: false };
  return { priv: await crypto.subtle.importKey('jwk', jwk, alg, false, usages), pub: { x: jwk.x, y: jwk.y } };
}
// Identifiant « certifié » : l'empreinte des deux clés publiques du compte. Qui voit une fiche pour cet identifiant
// vérifie que ses clés donnent bien cette empreinte : une fausse fiche est impossible (il faudrait trouver d'autres clés
// avec la même empreinte de 128 bits), même chez quelqu'un qui n'a jamais vu le vrai compte.
export const CERT = /^k[0-9a-f]{32}$/;
export async function certId(dh, sig) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(['multichat-id-v1', dh.x, dh.y, sig.x, sig.y].join('|'))));
  return 'k' + hex(d.subarray(0, 16));
}
export async function seedKeys(seed) {
  const [id, bkId, bkRaw] = await Promise.all([hkdf(seed, 'compte', 10), hkdf(seed, 'sauvegarde-sujet', 16), hkdf(seed, 'sauvegarde-cle', 32)]);
  const dh = await ecKey(seed, 'messages', { name: 'ECDH', namedCurve: 'P-256' }, ['deriveKey']);
  const sig = await ecKey(seed, 'signature', { name: 'ECDSA', namedCurve: 'P-256' }, ['sign']);
  return {
    uid: 'k' + hex(id),                       // l'identifiant des comptes créés avant la v39 (21 caractères)
    cid: await certId(dh.pub, sig.pub),       // l'identifiant certifié des comptes créés depuis (33 caractères)
    dh, sig,
    bkId: hex(bkId),                          // où la sauvegarde est rangée sur les relais
    bkKey: await crypto.subtle.importKey('raw', bkRaw, 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}

/* ---------- Les mots sur l'appareil, pour les revoir dans les réglages ---------- */
// Rangés chiffrés avec une clé AES non exportable (même base que les autres clés). Un script malveillant sur la page
// pourrait quand même les déchiffrer tant que la page est ouverte : c'est le prix de « revoir mes mots » (voir SECURITY.md).
export async function sealSeed(seed) {
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { k, iv, box: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, seed)) };
}
export async function openSeed(rec) {
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, rec.k, rec.box)); } catch { return null; }
}
