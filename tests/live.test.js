// Test réel : deux personnes sur deux connexions séparées, via les serveurs publics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus, Room, MqttClient, BROKERS, newRoomCode } from '../js/net.js';

for (const { url, user, pass } of BROKERS) {
  test('serveur joignable : ' + url, { timeout: 20000 }, async () => {
    const c = new MqttClient(url, { user, pass });
    await new Promise((res, rej) => { c.onState = s => s === 'open' && res(); c.connect(); setTimeout(() => rej(new Error('pas de connexion')), 15000); });
    const topic = 'unisson/test/' + newRoomCode();
    const got = new Promise(res => { c.onMessage = (t, p) => t === topic && res(new TextDecoder().decode(p)); });
    c.subscribe(topic);
    await new Promise(r => setTimeout(r, 800));
    c.publish(topic, new TextEncoder().encode('écho'));
    assert.equal(await got, 'écho');
    c.close();
  });
}

test('deux personnes dans le même salon se parlent', { timeout: 30000 }, async () => {
  const code = newRoomCode();
  const busA = new Bus(), busB = new Bus(); busA.start(); busB.start();
  const evB = [];
  const said = new Promise(res => {
    const b = new Room(busB, code, { id: 'B', name: 'Jake', user: 'jake', lang: 'en-US', color: '#123456' }, {
      onEvent: (k, p, m) => { evB.push(k); if (k === 'say') res({ p, m }); },
    });
    b.join(); globalThis.roomB = b;
  });
  const a = new Room(busA, code, { id: 'A', name: 'Benjamin', user: 'ben', lang: 'fr-FR', color: '#ff4a1c' }, { onEvent: () => {} });
  await a.join();
  const t0 = Date.now();
  while (!(busA.online && busB.online) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 200));
  await new Promise(r => setTimeout(r, 1200));
  a.send({ t: 'say', lang: 'fr-FR', text: 'Salut Jake, tu m’entends ?' });
  const { p, m } = await said;
  assert.equal(p.name, 'Benjamin'); assert.equal(p.lang, 'fr-FR');
  assert.equal(m.text, 'Salut Jake, tu m’entends ?');
  assert.ok(evB.includes('join'));
  await new Promise(r => setTimeout(r, 1500));
  assert.ok(a.people.has('B'), 'A voit aussi B dans le salon');
  a.leave(); globalThis.roomB.leave(); busA.stop(); busB.stop();
});
