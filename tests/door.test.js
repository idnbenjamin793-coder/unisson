// Salons privés : code de 6 caractères pour frapper, vraie clé longue envoyée seulement à qui est accepté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newDoor, newRoomKey, isDoor, fmtDoor, doorKeys, cleanDoorMsg, Gate, Door, ABC, DOOR, RKEY } from '../js/door.js';
import { roomKeys } from '../js/net.js';
import { cleanDmBody } from '../js/board.js';

test('le code a 6 caractères, la clé 26 (environ 128 bits), sans lettres qu’on confond', () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const c = newDoor(), k = newRoomKey();
    assert.match(c, DOOR); assert.equal(c.length, 6); assert.match(k, RKEY); assert.equal(k.length, 26);
    assert.ok(![...c + k].some(x => 'oil01'.includes(x)));
    seen.add(c);
  }
  assert.ok(seen.size > 1990, 'des codes tirés au hasard');
  assert.ok(26 * Math.log2(ABC.length) > 128);
  // tous les caractères sortent à peu près aussi souvent (pas de biais du modulo)
  const n = new Map(); for (let i = 0; i < 4000; i++) for (const x of newRoomKey()) n.set(x, (n.get(x) || 0) + 1);
  const v = [...n.values()], avg = 4000 * 26 / 31;
  assert.equal(n.size, 31); assert.ok(Math.min(...v) > avg * 0.9 && Math.max(...v) < avg * 1.1);
});

test('reconnaître et afficher un code', () => {
  assert.ok(isDoor('k7m-2x9')); assert.ok(isDoor('K7M2X9'));
  assert.ok(!isDoor('abcdefghj')); assert.ok(!isDoor('pub-cafe'));
  assert.equal(fmtDoor('k7m2x9'), 'K7M-2X9');
});

test('la porte et le salon n’ont pas la même clé : connaître le code ne fait pas entrer', async () => {
  const c = newDoor(), k = newRoomKey();
  const d1 = await doorKeys(c), d2 = await doorKeys(c.toUpperCase()), r = await roomKeys(k), rc = await roomKeys(c);
  assert.equal(d1.topic, d2.topic); assert.match(d1.topic, /^unisson\/door\/[0-9a-f]{32}$/);
  assert.notEqual(d1.topic, r.topic); assert.notEqual(rc.topic, r.topic);
});

test('les messages de la porte viennent d’inconnus : on ne garde que ce qui est valide', () => {
  assert.deepEqual(cleanDoorMsg({ t: 'knock', id: 'k1', uid: 'u1', user: 'bob.x', name: 'Faux nom', av: 'x' }), { t: 'knock', id: 'k1', uid: 'u1', user: 'bob.x' });
  assert.equal(cleanDoorMsg({ t: 'knock', id: 'k1', uid: 'u1', user: 'B' }), null);
  assert.equal(cleanDoorMsg({ t: 'knock', id: 'k1', user: 'bob.x' }), null);
  assert.deepEqual(cleanDoorMsg({ t: 'ok', id: 'a', to: 'k1', key: 'secret' }), { t: 'ok', id: 'a', to: 'k1' });
  assert.equal(cleanDoorMsg({ t: 'come', id: 'a', to: 'k1' }), null);
  assert.equal(cleanDoorMsg(null), null); assert.equal(cleanDoorMsg('x'), null);
});

test('chez le créateur : une demande à la fois par compte, 3 à l’écran au plus, pas d’inondation', () => {
  const g = new Gate(), t0 = 1e12, m = uid => ({ uid });
  assert.ok(g.admit('aaa111', m('u1'), t0));
  assert.ok(!g.admit('aaa111', m('u1'), t0 + 4000), 'il refrappe : pas de deuxième demande');
  assert.ok(g.admit('aaa111', m('u2'), t0)); assert.ok(g.admit('bbb222', m('u1'), t0));
  assert.ok(!g.admit('bbb222', m('u3'), t0), 'déjà 3 à l’écran');
  g.close('aaa111', 'u1', t0 + 5000);
  assert.ok(!g.admit('aaa111', m('u1'), t0 + 9000), 'juste refusé : il ne revient pas tout de suite');
  for (let s = 10000; s < 66000; s += 4000) g.admit('aaa111', m('u1'), t0 + s); // il refrappe toutes les 4 s pendant ce temps
  assert.ok(g.admit('aaa111', m('u1'), t0 + 70000), 'ses coups répétés ne l’ont pas bloqué');
  const g2 = new Gate();
  let n = 0; for (let i = 0; i < 40; i++) if (g2.admit('ccc333', m('x' + i), t0 + i)) { n++; g2.close('ccc333', 'x' + i, t0 + i); }
  assert.equal(n, 12, '12 coups par minute au plus');
});

test('frapper, puis la réponse, par la porte (relais simulé)', async () => {
  const subs = new Map();
  const bus = { on: (t, fn) => { subs.set(t, [...(subs.get(t) || []), fn]); return () => subs.set(t, subs.get(t).filter(f => f !== fn)); }, publish: (t, p) => { for (const f of subs.get(t) || []) f(p); return true; } };
  const code = newDoor(), got = [], heard = [];
  const owner = await new Door(bus, code, m => got.push(m)).open();
  const guest = await new Door(bus, code.toUpperCase(), m => heard.push(m)).open();
  const other = await new Door(bus, newDoor(), m => heard.push(['autre', m])).open();
  await guest.send({ t: 'knock', id: 'k9', uid: 'u2', user: 'bob.x' });
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual(got.at(-1), { t: 'knock', id: 'k9', uid: 'u2', user: 'bob.x' });
  await owner.send({ t: 'no', id: 'r1', to: 'k9' });
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual(heard.at(-1), { t: 'no', id: 'r1', to: 'k9' });
  assert.ok(!heard.some(x => x[0] === 'autre'), 'une autre porte n’entend rien');
  owner.close(); guest.close(); other.close();
});

test('la clé du salon, en message privé : seulement un code et une clé valides', () => {
  const k = newRoomKey();
  assert.deepEqual(cleanDmBody({ kind: 'room', code: 'k7m2x9', key: k, video: true }), { kind: 'room', code: 'k7m2x9', key: k, video: true });
  assert.equal(cleanDmBody({ kind: 'room', code: 'k7m2x9', key: k }).video, false);
  assert.equal(cleanDmBody({ kind: 'room', code: 'k7m2x9', key: 'court' }), null);
  assert.equal(cleanDmBody({ kind: 'room', code: 'trop-long-code', key: k }), null);
});
