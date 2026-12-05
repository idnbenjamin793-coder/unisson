import test from 'node:test';
import assert from 'node:assert/strict';
import { encPublish, encConnect, parse, readPublish, seal, unseal, roomKeys, cleanMsg, newRoomCode, normRoom } from '../js/net.js';

test('un paquet PUBLISH découpé en morceaux se recolle', () => {
  const payload = new Uint8Array(20000).map((_, i) => i % 251);
  const a = encPublish('unisson/v1/abc', payload), b = encPublish('x/y', new Uint8Array([1, 2, 3]));
  const all = new Uint8Array(a.length + b.length); all.set(a); all.set(b, a.length);
  let buf = new Uint8Array(0), got = [];
  for (let i = 0; i < all.length; i += 777) {
    const chunk = all.subarray(i, i + 777), n = new Uint8Array(buf.length + chunk.length);
    n.set(buf); n.set(chunk, buf.length);
    const r = parse(n); buf = r.rest.slice(); got.push(...r.packets.map(p => readPublish(p.h, p.body)));
  }
  assert.equal(got.length, 2);
  assert.equal(got[0].topic, 'unisson/v1/abc');
  assert.deepEqual([...got[0].payload], [...payload]);
  assert.deepEqual([...got[1].payload], [1, 2, 3]);
  assert.equal(buf.length, 0);
});

test('CONNECT bien formé', () => {
  const c = encConnect('abc', 40);
  assert.equal(c[0], 0x10);
  assert.deepEqual([...c.subarray(2, 8)], [0, 4, 77, 81, 84, 84]);
});

test('chiffrement : même code = même clé, autre code = illisible', async () => {
  const a = await roomKeys('ABC-def'), b = await roomKeys('abcdef'), c = await roomKeys('autre');
  assert.equal(a.topic, b.topic);
  const box = await seal(a.key, { t: 'say', text: 'Bonjour' });
  assert.deepEqual(await unseal(b.key, box), { t: 'say', text: 'Bonjour' });
  assert.equal(await unseal(c.key, box), null);
  assert.equal(await unseal(a.key, new Uint8Array(10)), null);
});

test('les messages venus d’inconnus sont filtrés', () => {
  const ok = l => l === 'fr-FR' || l === 'en-US';
  assert.equal(cleanMsg({ t: 'say', id: 'a', from: 'b', lang: 'xx', text: 'hi' }, ok), null);
  assert.equal(cleanMsg({ t: 'evil', id: 'a', from: 'b' }, ok), null);
  assert.equal(cleanMsg({ t: 'say', id: 'a', from: 'b', lang: 'en-US', text: '   ' }, ok), null);
  const m = cleanMsg({ t: 'hello', id: 'a', from: 'b', lang: 'en-US', name: '<b>Jake</b>'.repeat(20), color: 'red', av: 'javascript:alert(1)' }, ok);
  assert.equal(m.name.length, 40); assert.equal(m.color, undefined); assert.equal(m.av, undefined);
  assert.equal(cleanMsg({ t: 'say', id: 'a', from: 'b', lang: 'en-US', text: 'x'.repeat(5000) }, ok).text.length, 1200);
});

test('codes de salon', () => {
  const c = newRoomCode();
  assert.match(c, /^[a-z2-9]{9}$/);
  assert.equal(normRoom(' AbC-12 <x> '), 'abc12x');
});
