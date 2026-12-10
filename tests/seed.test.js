// Mots de secours : les 12 mots redonnent exactement les mêmes clés ; une faute de frappe est repérée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { WORDS } from '../js/words.js';
import { newSeed, toWords, fromWords, pubOf, seedKeys, sealSeed, openSeed, certId } from '../js/seed.js';

const b64uToBig = s => BigInt('0x' + Buffer.from(s, 'base64url').toString('hex'));

test('la liste de mots est bien la liste BIP39 officielle', () => {
  assert.equal(WORDS.length, 2048);
  assert.equal(createHash('sha256').update(WORDS.join('\n') + '\n').digest('hex'), '2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda');
  assert.equal(new Set(WORDS.map(w => w.slice(0, 4))).size, 2048, '4 lettres suffisent');
});

test('vecteur officiel BIP39 : 16 octets à zéro → « abandon … about »', async () => {
  assert.equal((await toWords(new Uint8Array(16))).join(' '), 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
  assert.equal((await toWords(new Uint8Array(16).fill(0x7f))).join(' '), 'legal winner thank year wave sausage worth useful legal winner thank yellow');
});

test('aller-retour, et ce qu’on tape à la main', async () => {
  for (let i = 0; i < 30; i++) {
    const s = newSeed(), w = await toWords(s);
    assert.deepEqual((await fromWords(w.join(' '))).seed, s);
    assert.deepEqual((await fromWords('  ' + w.map((x, k) => `${k + 1}. ${x.toUpperCase()}`).join(',\n'))).seed, s, 'numéros, majuscules, virgules');
    assert.deepEqual((await fromWords(w.map(x => x.slice(0, 4)).join(' '))).seed, s, '4 premières lettres');
  }
});

test('erreurs : nombre de mots, mot inconnu, mot faux (contrôle)', async () => {
  const w = await toWords(newSeed());
  assert.deepEqual(await fromWords(w.slice(0, 11).join(' ')), { error: 'count', n: 11 });
  assert.deepEqual(await fromWords([...w.slice(0, 11), 'qwxyz'].join(' ')), { error: 'word', bad: ['qwxyz'] });
  let wrong = 0;
  for (let i = 0; i < 40; i++) { const v = await toWords(newSeed()); v[3] = v[3] === 'zoo' ? 'zone' : 'zoo'; if ((await fromWords(v.join(' '))).error === 'check') wrong++; }
  assert.ok(wrong >= 30, `un mot changé est presque toujours repéré (${wrong}/40 ; 1 chance sur 16 de passer)`);
});

test('P-256 : notre calcul de clé publique = celui de WebCrypto', async () => {
  for (let i = 0; i < 5; i++) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
    const j = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const [x, y] = pubOf(b64uToBig(j.d));
    assert.equal(x, b64uToBig(j.x)); assert.equal(y, b64uToBig(j.y));
  }
});

test('mêmes mots → mêmes clés ; autres mots → autres clés ; les clés marchent', async () => {
  const s = newSeed(), a = await seedKeys(s), b = await seedKeys(new Uint8Array(s)), c = await seedKeys(newSeed());
  assert.match(a.uid, /^k[0-9a-f]{20}$/);
  assert.equal(a.uid, b.uid); assert.deepEqual(a.dh.pub, b.dh.pub); assert.deepEqual(a.sig.pub, b.sig.pub); assert.equal(a.bkId, b.bkId);
  assert.notEqual(a.uid, c.uid); assert.notDeepEqual(a.dh.pub, c.dh.pub);
  assert.notDeepEqual(a.dh.pub, a.sig.pub, 'une clé par usage');
  // identifiant certifié (v39) : l'empreinte des deux clés publiques, la même partout, impossible à prendre avec d'autres clés
  assert.match(a.cid, /^k[0-9a-f]{32}$/); assert.equal(a.cid, b.cid); assert.notEqual(a.cid, c.cid);
  assert.equal(a.cid, await certId(a.dh.pub, a.sig.pub)); assert.notEqual(a.cid, await certId(a.dh.pub, c.sig.pub));
  assert.equal(a.dh.priv.extractable, false); assert.equal(a.sig.priv.extractable, false);
  // la clé des messages : même secret partagé des deux côtés
  const other = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const op = await crypto.subtle.exportKey('jwk', other.publicKey);
  const mine = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', ...a.dh.pub }, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  const theirs = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: op.x, y: op.y }, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  const k1 = await crypto.subtle.deriveKey({ name: 'ECDH', public: theirs }, a.dh.priv, { name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const k2 = await crypto.subtle.deriveKey({ name: 'ECDH', public: mine }, other.privateKey, { name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  assert.deepEqual(await crypto.subtle.exportKey('raw', k1), await crypto.subtle.exportKey('raw', k2));
  // la signature : vérifiable avec la clé publique, et seulement avec elle
  const data = new TextEncoder().encode('liste des comptes bloqués'), alg = { name: 'ECDSA', hash: 'SHA-256' };
  const sig = await crypto.subtle.sign(alg, a.sig.priv, data);
  const vk = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', ...b.sig.pub }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify(alg, vk, sig, data));
  assert.ok(!await crypto.subtle.verify(alg, vk, sig, new TextEncoder().encode('autre chose')));
});

test('les mots rangés sur l’appareil se relisent', async () => {
  const s = newSeed(), r = await sealSeed(s);
  assert.equal(r.k.extractable, false); assert.notDeepEqual(r.box.slice(0, 16), s);
  assert.deepEqual(await openSeed(r), s);
});
