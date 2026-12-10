import test from 'node:test';
import assert from 'node:assert/strict';
import { Matcher, cleanHall } from '../js/match.js';
import { cleanMsg } from '../js/net.js';

// Faux relais : chaque message publié arrive (un peu plus tard) chez tous les abonnés du sujet.
function fakeBus() {
  const subs = new Map();
  return {
    on(topic, fn) { if (!subs.has(topic)) subs.set(topic, new Set()); subs.get(topic).add(fn); return () => subs.get(topic).delete(fn); },
    publish(topic, payload) { for (const fn of subs.get(topic) || []) setTimeout(() => fn(payload), 2 + Math.random() * 8); },
  };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
function person(bus, id, lang, opts = {}) {
  const got = [];
  const m = new Matcher(bus, { id, lang }, { every: 80, wait: 250, onMatch: x => got.push(x), ...opts });
  return { m, got };
}

test('deux personnes qui cherchent se retrouvent dans le même salon privé', async () => {
  const bus = fakeBus();
  const a = person(bus, 'aaa', 'fr-FR'), b = person(bus, 'bbb', 'en-US');
  await Promise.all([a.m.seek(), b.m.seek()]);
  await sleep(700);
  assert.equal(a.got.length, 1); assert.equal(b.got.length, 1);
  assert.equal(a.got[0].id, 'bbb'); assert.equal(b.got[0].id, 'aaa');
  assert.equal(a.got[0].room, b.got[0].room);
  assert.match(a.got[0].room, /^[a-z0-9]{6,24}$/);
  assert.equal(a.got[0].lang, 'en-US'); assert.equal(b.got[0].lang, 'fr-FR');
  assert.notEqual(a.got[0].proposed, b.got[0].proposed); // une seule des deux a proposé
  a.m.close(); b.m.close();
});

test('à plusieurs : chacun est mis avec une seule personne, et les paires concordent', async () => {
  const bus = fakeBus();
  const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
  const all = ids.map((id, i) => person(bus, id, i % 2 ? 'en-US' : 'es-MX'));
  await Promise.all(all.map(x => x.m.seek()));
  // 3 paires en 2,5 s d'habitude ; jusqu'à 8 s quand la machine est chargée (tous les tests en même temps)
  for (let i = 0; i < 80 && all.filter(x => x.got.length).length < 6; i++) await sleep(100);
  await sleep(400); // le temps qu'une éventuelle seconde mise en relation (une erreur) arrive aussi
  const byId = Object.fromEntries(all.map((x, i) => [ids[i], x.got]));
  let matched = 0;
  for (const id of ids) {
    const g = byId[id];
    assert.ok(g.length <= 1, id + ' mis en relation deux fois');
    if (!g.length) continue;
    matched++;
    const other = byId[g[0].id];
    assert.equal(other.length, 1); assert.equal(other[0].id, id); assert.equal(other[0].room, g[0].room);
  }
  assert.equal(matched, 6); // 7 personnes : 3 paires, une reste en attente
  all.forEach(x => x.m.close());
});

test('une personne bloquée ou qu’on vient de quitter n’est pas proposée', async () => {
  const bus = fakeBus();
  const a = person(bus, 'aaa', 'fr-FR', { isBlocked: id => id === 'bbb' }), b = person(bus, 'bbb', 'en-US');
  const c = person(bus, 'ccc', 'de-DE');
  a.m.avoid('ccc', 60000);
  await Promise.all([a.m.seek(), b.m.seek(), c.m.seek()]);
  await sleep(900);
  assert.equal(a.got.length, 0);
  assert.equal(b.got[0]?.id, 'ccc');
  [a, b, c].forEach(x => x.m.close());
});

test('« seulement une autre langue » : pas de mise en relation dans la même langue', async () => {
  const bus = fakeBus();
  const a = person(bus, 'aaa', 'fr-FR', { otherLang: true }), b = person(bus, 'bbb', 'fr-CA');
  await Promise.all([a.m.seek(), b.m.seek()]);
  await sleep(700);
  assert.equal(a.got.length + b.got.length, 0); // l'autre respecte aussi le choix (x: 1)
  const c = person(bus, 'ccc', 'ja-JP');
  await c.m.seek();
  await sleep(900);
  assert.equal(c.got.length, 1);
  assert.ok(['aaa', 'bbb'].includes(c.got[0].id));
  [a, b, c].forEach(x => x.m.close());
});

test('le compte des présents et des chercheurs', async () => {
  const bus = fakeBus();
  const a = person(bus, 'aaa', 'fr-FR'), b = person(bus, 'bbb', 'fr-FR', { otherLang: true });
  await a.m.attach(); await b.m.attach();
  await sleep(100);
  assert.equal(a.m.count, 2);
  await b.m.seek();
  await sleep(200);
  assert.equal(a.m.seekers, 1);
  b.m.pause();
  await sleep(100);
  assert.equal(a.m.seekers, 0);
  a.m.close(); b.m.close();
});

test('messages du hall : seuls les messages attendus passent', () => {
  const ok = l => /^[a-z]{2}-[A-Z]{2}$/.test(l);
  assert.equal(cleanHall({ t: 'seek', id: 'x', from: 'a', lang: 'fr-FR' }, ok).t, 'seek');
  assert.equal(cleanHall({ t: 'seek', id: 'x', from: 'a' }, ok), null); // sans langue
  assert.equal(cleanHall({ t: 'seek', id: 'x', from: 'a', lang: '<script>' }, ok), null);
  assert.equal(cleanHall({ t: 'prop', id: 'x', from: 'a', lang: 'fr-FR', to: 'b', room: 'ABC' }, ok), null); // code de salon invalide
  assert.equal(cleanHall({ t: 'prop', id: 'x', from: 'a', lang: 'fr-FR', to: 'b', room: 'abc234def' }, ok).room, 'abc234def');
  assert.equal(cleanHall({ t: 'hack', id: 'x', from: 'a' }, ok), null);
  assert.equal(cleanHall({ t: 'here', id: 'x'.repeat(41), from: 'a' }, ok), null);
  const o = cleanHall({ t: 'here', id: 'x', from: 'a', evil: 1 }, ok);
  assert.equal(o.evil, undefined);
});

test('messages d’appel vidéo (WebRTC) : validés avant d’être utilisés', () => {
  const ok = () => true, base = { t: 'rtc', id: 'i1', from: 'a', to: 'b' };
  const offer = cleanMsg({ ...base, sdp: { type: 'offer', sdp: 'v=0\r\n', extra: 1 } }, ok);
  assert.deepEqual(offer.sdp, { type: 'offer', sdp: 'v=0\r\n' });
  assert.equal(offer.to, 'b');
  assert.equal(cleanMsg({ ...base, sdp: { type: 'rollback', sdp: '' } }, ok), null);
  assert.equal(cleanMsg({ ...base, sdp: { type: 'offer', sdp: 'x'.repeat(24001) } }, ok), null);
  assert.equal(cleanMsg({ t: 'rtc', id: 'i1', from: 'a', sdp: { type: 'offer', sdp: 'v=0' } }, ok), null); // sans destinataire
  assert.equal(cleanMsg({ ...base }, ok), null); // vide
  const c = cleanMsg({ ...base, cand: { candidate: 'candidate:1 1 udp 1 1.2.3.4 5 typ host', sdpMid: '0', sdpMLineIndex: 0, usernameFragment: 'zz' } }, ok);
  assert.deepEqual(c.cand, { candidate: 'candidate:1 1 udp 1 1.2.3.4 5 typ host', sdpMid: '0', sdpMLineIndex: 0 });
  assert.equal(cleanMsg({ ...base, cand: { candidate: 'x'.repeat(801) } }, ok), null);
  const st = cleanMsg({ ...base, cam: 0, mic: 'yes' }, ok);
  assert.equal(st.cam, false); assert.equal(st.mic, true);
  // appel à plusieurs : « lis mes phrases à voix haute » et « je raccroche avec toi seulement »
  assert.equal(cleanMsg({ ...base, tts: 1 }, ok).tts, true);
  assert.equal(cleanMsg({ ...base, end: 'oui' }, ok).end, true);
  assert.equal(cleanMsg({ ...base, end: 0 }, ok), null); // rien d'autre : message vide
});
