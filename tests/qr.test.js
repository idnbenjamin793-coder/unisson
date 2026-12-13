// QR code d'invitation : structure conforme à la norme et codes de correction justes.
// (Les mêmes codes ont été lus par un vrai lecteur de QR code, jsQR, pour les 8 masques, les niveaux L et M,
// les versions 1 à 21 et un code abîmé à 5 % : les empreintes ci-dessous figent ces codes vérifiés.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { qrMatrix, qrSvg, rsRemainder } from '../js/qr.js';

const URL = 'https://idnbenjamin793-coder.github.io/unisson/#room/k7m2x9/abcdefghjkmnpqrstuvwxyz234';
const print = m => createHash('sha256').update(m.map(r => r.map(b => (b ? 1 : 0)).join('')).join('\n')).digest('hex').slice(0, 16);

test('la taille suit la longueur : un lien de salon tient en version 6 (41 × 41)', () => {
  assert.equal(qrMatrix('A').length, 21);
  assert.equal(qrMatrix(URL).length, 41);
  assert.equal(qrMatrix('x'.repeat(300)).length, 69);
  assert.throws(() => qrMatrix('x'.repeat(3000)), /trop long/);
});

test('les trois repères, les lignes de synchronisation et le module toujours sombre sont en place', () => {
  const m = qrMatrix(URL), n = m.length;
  const finder = (x0, y0) => { for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) { const d = Math.max(Math.abs(x - 3), Math.abs(y - 3)); if (m[y0 + y][x0 + x] !== (d !== 2)) return false; } return true; };
  assert.ok(finder(0, 0) && finder(n - 7, 0) && finder(0, n - 7));
  for (let i = 8; i < n - 8; i++) { assert.equal(m[6][i], i % 2 === 0); assert.equal(m[i][6], i % 2 === 0); }
  assert.equal(m[n - 8][8], true);
});

test('l’information de format est une des 32 combinaisons valides (niveau M), écrite deux fois à l’identique', () => {
  const m = qrMatrix(URL), n = m.length, bit = (x, y) => (m[y][x] ? 1 : 0);
  let a = 0, b = 0;
  const first = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  first.forEach(([x, y], i) => { a |= bit(x, y) << i; });
  for (let i = 0; i < 8; i++) b |= bit(n - 1 - i, 8) << i;
  for (let i = 8; i < 15; i++) b |= bit(8, n - 15 + i) << i;
  assert.equal(a, b);
  const valid = [];
  for (let mask = 0; mask < 8; mask++) { const d = 0 << 3 | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); valid.push((d << 10 | r) ^ 0x5412); }
  assert.ok(valid.includes(a), 'format ' + a.toString(2));
});

test('Reed-Solomon : un bloc suivi de ses codes de correction se divise exactement', () => {
  // division par le même générateur : reste nul (vérifie le calcul sur GF(256))
  const div = (() => { const d = new Array(10).fill(0); d[9] = 1; let root = 1;
    const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; };
    for (let i = 0; i < 10; i++) { for (let j = 0; j < 10; j++) { d[j] = mul(d[j], root); if (j + 1 < 10) d[j] ^= d[j + 1]; } root = mul(root, 2); } return d; })();
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  const ecc = rsRemainder(data, div);
  assert.deepEqual(ecc, [196, 35, 39, 119, 235, 215, 231, 226, 93, 23], 'exemple de la norme (« 01234567 », version 1-M)');
  assert.deepEqual(rsRemainder(data.concat(ecc), div), new Array(10).fill(0));
});

test('les codes vérifiés par un vrai lecteur ne changent pas', () => {
  assert.equal(print(qrMatrix(URL)), '0316cfed28f3d1b3');
  assert.equal(print(qrMatrix('Multichat')), 'f5ce3b9a5b28ae67');
});

test('image SVG : marge blanche, modules sombres, titre échappé', () => {
  const svg = qrSvg('Multichat', { label: '<Inviter & "toi">' });
  assert.match(svg, /^<svg [^>]*viewBox="0 0 29 29"/); // 21 modules + 4 de marge de chaque côté
  assert.match(svg, /<title>&lt;Inviter &amp; &quot;toi&quot;&gt;<\/title>/);
  assert.ok(!/<script|on\w+=/i.test(svg));
});
