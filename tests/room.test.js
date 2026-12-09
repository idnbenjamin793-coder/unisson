import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, ROOM_LIMITS, roomKeys, seal } from '../js/net.js';

// faux relais : les messages d'un sujet vont à tous ses abonnés ; on peut le « couper »
function fakeBus() {
  const subs = new Map(), watchers = new Set();
  const bus = {
    up: true, sent: [],
    on(t, fn) { (subs.get(t) || subs.set(t, new Set()).get(t)).add(fn); return () => subs.get(t).delete(fn); },
    onState(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    publish(t, p) { if (!bus.up) return false; bus.sent.push(p); for (const fn of subs.get(t) || []) queueMicrotask(() => fn(p)); return true; },
    setUp(v) { bus.up = v; watchers.forEach(fn => fn(v)); },
    get online() { return bus.up; },
  };
  return bus;
}
const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));
ROOM_LIMITS.flushGap = 5; // le test n'attend pas 250 ms entre deux phrases
const me = id => ({ id, name: id, user: id, lang: 'fr-FR', color: '#123456' });
async function pair() {
  const bus = fakeBus(), ev = { A: [], B: [] };
  let clock = 1e12; const now = () => clock;
  const A = new Room(bus, 'salon-test-1', me('A'), { onEvent: (...a) => ev.A.push(a), now });
  const B = new Room(bus, 'salon-test-1', me('B'), { onEvent: (...a) => ev.B.push(a), now });
  await A.join(); await B.join(); await tick(60);
  return { bus, A, B, ev, adv: ms => { clock += ms; } };
}
const says = ev => ev.filter(([k]) => k === 'say').map(([, , m]) => m.text);

test('une phrase envoyée hors connexion est gardée, puis part toute seule au retour', async () => {
  const { bus, A, ev } = await pair();
  bus.setUp(false);
  const o = await A.send({ t: 'say', lang: 'fr-FR', text: 'Tu me reçois ?' });
  assert.equal(o.queued, true, 'l’expéditeur sait que ce n’est pas parti');
  await tick();
  assert.deepEqual(says(ev.B), []);
  bus.setUp(true); await tick(60);
  assert.deepEqual(says(ev.B), ['Tu me reçois ?'], 'arrivée une fois la connexion revenue');
  assert.ok(ev.A.some(([k, id]) => k === 'sent' && id === o.id), 'l’expéditeur est prévenu : « envoyé »');
  bus.setUp(false); bus.setUp(true); await tick(40);
  assert.deepEqual(says(ev.B), ['Tu me reçois ?'], 'pas envoyée deux fois');
});

test('une phrase trop ancienne n’est pas renvoyée ; la file est bornée ; la présence n’est pas gardée', async () => {
  const { bus, A, ev, adv } = await pair();
  bus.setUp(false);
  await A.send({ t: 'say', lang: 'fr-FR', text: 'vieille' });
  adv(ROOM_LIMITS.outboxMs + 1000);
  for (let i = 0; i < 20; i++) await A.send({ t: 'say', lang: 'fr-FR', text: 'm' + i });
  assert.equal((await A.send({ t: 'ping', name: 'A', lang: 'fr-FR' })).queued, undefined, 'une présence en retard n’a plus de sens');
  assert.equal(A.outbox.length, ROOM_LIMITS.outbox);
  bus.setUp(true); await tick(200);
  const got = says(ev.B);
  assert.ok(!got.includes('vieille'));
  assert.deepEqual(got, Array.from({ length: ROOM_LIMITS.outbox }, (_, i) => 'm' + (20 - ROOM_LIMITS.outbox + i)), 'les plus récentes, dans l’ordre, toutes reçues');
});

test('trop gros : jeté sans être déchiffré', async () => {
  const { bus, A, B } = await pair();
  const { topic, key } = await roomKeys('salon-test-1');
  const big = await seal(key, { t: 'say', id: 'x1', from: 'Z', lang: 'fr-FR', text: 'a'.repeat(ROOM_LIMITS.maxBytes) });
  assert.ok(big.length > ROOM_LIMITS.maxBytes);
  bus.publish(topic, big); await tick();
  assert.equal(B.dropped.size, 1); assert.equal(B.people.has('Z'), false);
});

test('une rafale de messages est freinée pour tout le salon, la conversation normale passe', async () => {
  const { bus, A, B, ev, adv } = await pair();
  const { topic, key } = await roomKeys('salon-test-1');
  const boxes = [];
  for (let i = 0; i < 1000; i++) boxes.push(await seal(key, { t: 'part', id: 'f' + i, from: 'F' + (i % 4), lang: 'fr-FR', text: 'spam ' + i }));
  for (const b of boxes) bus.publish(topic, b);
  await tick(150);
  assert.ok(B.dropped.flood > 300, 'la rafale est freinée : ' + B.dropped.flood);
  // une vraie conversation : 14 phrases en 10 s
  adv(3000); // les jetons se remplissent
  for (let i = 0; i < 6; i++) await A.send({ t: 'say', lang: 'fr-FR', text: 'phrase ' + i });
  await tick(100);
  assert.equal(says(ev.B).length, 6);
});

test('un seul compte qui inonde de « part » est limité, sans gêner les autres', async () => {
  const { bus, A, B, ev, adv } = await pair();
  const { topic, key } = await roomKeys('salon-test-1');
  for (let i = 0; i < 40; i++) { bus.publish(topic, await seal(key, { t: 'part', id: 'p' + i, from: 'S', lang: 'fr-FR', text: 'texte ' + i })); adv(20); }
  await tick(150);
  const parts = ev.B.filter(([k, p]) => k === 'part' && p.id === 'S').length;
  assert.ok(parts <= ROOM_LIMITS.perPeer.part[0], 'au plus ' + ROOM_LIMITS.perPeer.part[0] + ' : ' + parts);
  assert.ok(B.dropped.peer > 0);
  await A.send({ t: 'say', lang: 'fr-FR', text: 'toujours là' }); await tick(50);
  assert.deepEqual(says(ev.B), ['toujours là']);
});

test('de faux participants en masse : le salon s’arrête à 64 personnes', async () => {
  const { bus, B } = await pair();
  const { topic, key } = await roomKeys('salon-test-1');
  for (let i = 0; i < 100; i++) { bus.publish(topic, await seal(key, { t: 'hello', id: 'h' + i, from: 'fake' + i, name: 'Faux ' + i, lang: 'fr-FR' })); if (i % 40 === 39) await tick(300); }
  await tick(400);
  assert.ok(B.people.size <= ROOM_LIMITS.maxPeople, 'personnes : ' + B.people.size);
  assert.ok(B.people.size >= 30, 'les premières entrent bien : ' + B.people.size);
});
