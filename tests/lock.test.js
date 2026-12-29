// Le verrou de l'appli (js/lock.js) : le code (PBKDF2) et la vérification locale de l'empreinte (WebAuthn, ES256).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pinRecord, pinCheck, waitFor, derToRaw, verifyAssertion, b64url, PIN_OK } from '../js/lock.js';

test('le code : gardé en empreinte, jamais en clair ; seulement 4 à 8 chiffres', async () => {
  const r = await pinRecord('482913');
  assert.ok(!JSON.stringify(r).includes('482913'));
  assert.ok(await pinCheck(r, '482913'));
  assert.ok(!await pinCheck(r, '482914'));
  assert.ok(!await pinCheck(r, ''));
  assert.ok(!await pinCheck(null, '482913'));
  const r2 = await pinRecord('482913');
  assert.notEqual(r2.hash, r.hash, 'sel différent : empreinte différente');
  await assert.rejects(pinRecord('12a4'));
  for (const p of ['123', '123456789', '12 34', 'abcd']) assert.ok(!PIN_OK.test(p));
});

test('trop d’essais faux : il faut attendre (de plus en plus, une heure au plus)', () => {
  assert.equal(waitFor(4), 0);
  assert.equal(waitFor(5), 30e3);
  assert.equal(waitFor(6), 60e3);
  assert.equal(waitFor(30), 3600e3);
});

// une réponse WebAuthn fabriquée comme le ferait l'appareil : clé P-256, données de l'authentificateur, signature DER
async function fake({ rpId = 'example.org', origin = 'https://example.org', flags = 0x05, count = 7, alterSig = false, otherKey = false, type = 'webauthn.get' } = {}) {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const other = otherKey ? await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) : kp;
  const spki = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('spki', other.publicKey))));
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const clientData = new TextEncoder().encode(JSON.stringify({ type, challenge: b64url(challenge), origin }));
  const ad = new Uint8Array(37);
  ad.set(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rpId))));
  ad[32] = flags; new DataView(ad.buffer).setUint32(33, count);
  const msg = new Uint8Array(37 + 32); msg.set(ad); msg.set(new Uint8Array(await crypto.subtle.digest('SHA-256', clientData)), 37);
  const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, msg));
  if (alterSig) raw[5] ^= 1;
  // r||s → DER
  const int = b => { let i = 0; while (i < 31 && b[i] === 0) i++; let v = b.slice(i); if (v[0] & 0x80) v = Uint8Array.from([0, ...v]); return [0x02, v.length, ...v]; };
  const body = [...int(raw.slice(0, 32)), ...int(raw.slice(32))];
  const sig = Uint8Array.from([0x30, body.length, ...body]);
  return { spki, challenge, origin: 'https://example.org', rpId: 'example.org', authData: ad.buffer, clientData: clientData.buffer, sig: sig.buffer };
}

test('l’empreinte : la signature de l’appareil est vérifiée ici (bonne clé, bon défi, ce site, personne vérifiée)', async () => {
  assert.deepEqual(await verifyAssertion(await fake()), { count: 7 });
  assert.equal(await verifyAssertion(await fake({ alterSig: true })), null, 'signature abîmée');
  assert.equal(await verifyAssertion(await fake({ otherKey: true })), null, 'une autre clé');
  assert.equal(await verifyAssertion(await fake({ flags: 0x01 })), null, 'personne non vérifiée (pas d’empreinte ni de code)');
  assert.equal(await verifyAssertion(await fake({ rpId: 'evil.org' })), null, 'pour un autre site');
  assert.equal(await verifyAssertion(await fake({ origin: 'https://evil.org' })), null, 'demandé par un autre site');
  assert.equal(await verifyAssertion(await fake({ type: 'webauthn.create' })), null);
  const a = await fake(); a.challenge = crypto.getRandomValues(new Uint8Array(32));
  assert.equal(await verifyAssertion(a), null, 'un autre défi (réponse rejouée)');
  assert.equal(await verifyAssertion({ ...await fake({ count: 7 }), lastCount: 9 }), null, 'compteur qui recule : clé recopiée');
  assert.equal(derToRaw(new Uint8Array([1, 2, 3])), null);
});
