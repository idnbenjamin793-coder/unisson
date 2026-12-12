// Plafond de réception : un relais public qui envoie trop est coupé (pour le fil seulement), puis repris tout seul.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus, Budget } from '../js/net.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const A = 'wss://a.test/mqtt', B = 'wss://b.test/mqtt';
// Un bus dont les deux « relais » ne se connectent pas : on note les abonnements, et on y fait arriver des messages à la main.
function rig(opts = {}) {
  const bus = new Bus([{ url: A }, { url: B }]), calls = [];
  for (const c of bus.clients) {
    c.subscribe = f => calls.push(['sub', c.url, f]);
    c.unsubscribe = f => calls.push(['unsub', c.url, f]);
  }
  const mem = {}, store = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
  const trips = [];
  const budget = bus.budget({ name: 't', limit: 1000, windowMs: 5000, store, onTrip: (u, until, n) => trips.push([u, n]), ...opts });
  const got = [];
  bus.onMatch('x/+', (t, p, u) => got.push([t, p.length, u]), { budget });
  const give = (url, topic, n) => bus.clients.find(c => c.url === url).onMessage(topic, new Uint8Array(n));
  return { bus, calls, mem, store, trips, budget, got, give };
}

test('sous le plafond : tout est traité, rien n’est coupé', () => {
  const r = rig();
  for (let i = 0; i < 10; i++) r.give(A, 'x/' + i, 50);
  assert.equal(r.got.length, 10);
  assert.equal(r.trips.length, 0);
  assert.deepEqual(r.calls.filter(c => c[0] === 'sub').map(c => c[1]).sort(), [A, B]);
});

test('au-delà du plafond : ce relais est coupé et ses messages jetés, l’autre continue', () => {
  const r = rig();
  for (let i = 0; i < 40; i++) r.give(A, 'x/' + i, 100); // 4 000 octets venus de A
  assert.equal(r.trips.length, 1); assert.equal(r.trips[0][0], A);
  assert.ok(r.got.filter(g => g[2] === A).length < 12, 'le surplus n’est pas traité');
  assert.ok(r.calls.some(c => c[0] === 'unsub' && c[1] === A && c[2] === 'x/+'), 'abonnement coupé chez A');
  assert.ok(!r.calls.some(c => c[0] === 'unsub' && c[1] === B), 'B n’est pas touché');
  const nA = r.got.length; r.give(A, 'x/late', 10); assert.equal(r.got.length, nA, 'plus rien de A pendant la pause');
  r.give(B, 'x/b', 100); assert.equal(r.got.at(-1)[2], B, 'B continue');
  r.bus.stop();
});

test('les salons et les messages ciblés ne sont jamais concernés', () => {
  const r = rig();
  const seen = []; r.bus.on('room/1', p => seen.push(p.length));
  for (let i = 0; i < 40; i++) r.give(A, 'x/' + i, 100); // A est coupé pour le fil
  r.give(A, 'room/1', 500); r.give(A, 'room/1', 500);
  assert.deepEqual(seen, [500, 500]);
  r.bus.stop();
});

test('la pause est gardée : une nouvelle ouverture ne s’abonne pas chez le relais coupé', () => {
  const r = rig();
  for (let i = 0; i < 40; i++) r.give(A, 'x/' + i, 100);
  assert.ok(JSON.parse(r.mem['mc.flood.t'])[A].until > Date.now());
  // « nouvelle ouverture » : un autre bus, même stockage
  const bus2 = new Bus([{ url: A }, { url: B }]), calls = [];
  for (const c of bus2.clients) c.subscribe = f => calls.push([c.url, f]);
  const g = bus2.budget({ name: 't', limit: 1000, store: r.store });
  bus2.onMatch('x/+', () => {}, { budget: g });
  assert.deepEqual(calls, [[B, 'x/+']], 'seul B reçoit l’abonnement');
  r.bus.stop(); bus2.stop();
});

test('la pause finie, l’abonnement revient tout seul ; chaque récidive dure plus longtemps', async () => {
  const r = rig({ pauses: [40, 80, 160], windowMs: 5000 });
  for (let i = 0; i < 40; i++) r.give(A, 'x/' + i, 100);
  assert.equal(r.budget.paused(A), true);
  const subs = () => r.calls.filter(c => c[0] === 'sub' && c[1] === A).length;
  const before = subs();
  await sleep(120);
  assert.equal(r.budget.paused(A), false);
  assert.equal(subs(), before + 1, 'réabonné');
  const first = r.budget.st[A].until - r.budget.st[A].at;
  for (let i = 0; i < 40; i++) r.give(A, 'x/' + i, 100); // il recommence
  assert.equal(r.trips.length, 2); assert.equal(r.trips[1][1], 2, 'deuxième pause');
  assert.ok(r.budget.st[A].until - r.budget.st[A].at > first, 'plus longue que la première');
  r.bus.stop();
});

test('la fenêtre se vide : un trafic normal étalé dans le temps ne coupe rien', async () => {
  const r = rig({ windowMs: 60, limit: 1000 });
  for (let k = 0; k < 6; k++) { for (let i = 0; i < 8; i++) r.give(A, 'x/' + i, 100); await sleep(80); } // 800 octets par fenêtre
  assert.equal(r.trips.length, 0);
  assert.equal(r.got.length, 48);
  r.bus.stop();
});

test('après une semaine calme, on repart de la première pause', () => {
  let t = 1e12; const b = new Budget({ limit: 10, now: () => t, pauses: [1000, 5000, 9000] });
  b.charge(A, 100); const u1 = b.untilOf(A) - t;
  t += 2000; b.charge(A, 100); const u2 = b.untilOf(A) - t;
  t += 8 * 86400e3; b.charge(A, 100); const u3 = b.untilOf(A) - t;
  assert.equal(u1, 1000); assert.equal(u2, 5000); assert.equal(u3, 1000);
});

test('un stockage abîmé ne fait pas planter', () => {
  for (const bad of ['null', '[1,2]', '{"a":', '"texte"', '{"wss://a.test/mqtt":{"until":"demain"}}']) {
    const b = new Budget({ name: 'z', store: { getItem: () => bad, setItem() { throw new Error('plein'); } } });
    assert.equal(b.paused(A), false);
    b.trip(A); // même avec un stockage qui refuse d'écrire
    assert.equal(b.paused(A), true);
  }
});
