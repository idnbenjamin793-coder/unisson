import test from 'node:test';
import assert from 'node:assert/strict';
import { Matcher, cleanHall, newIdentity, signHall, verifyHall, pairKey, sealRoom, openRoom, HALL, SID } from '../js/match.js';
import { cleanMsg, roomKeys, seal, unseal } from '../js/net.js';
import { newRoomKey } from '../js/door.js';

// Faux relais : chaque message publié arrive (un peu plus tard) chez tous les abonnés du sujet.
function fakeBus() {
  const subs = new Map();
  return {
    on(topic, fn) { if (!subs.has(topic)) subs.set(topic, new Set()); subs.get(topic).add(fn); return () => subs.get(topic).delete(fn); },
    publish(topic, payload) { for (const fn of subs.get(topic) || []) setTimeout(() => fn(payload), 2 + Math.random() * 8); },
  };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
function person(bus, lang, opts = {}) {
  const got = [];
  // wait : 1,2 s (3,5 s dans l'appli) : signatures et échange de clés prennent quelques dizaines de ms, davantage quand tous les tests tournent ensemble
  const m = new Matcher(bus, { lang }, { every: 80, wait: 1200, onMatch: x => got.push(x), ...opts });
  return { m, got };
}
// Quelqu'un qui écoute le hall : sa clé est dans le code publié, tout le monde peut la calculer.
async function eavesdrop(bus) {
  const { topic, key } = await roomKeys(HALL), seen = [];
  bus.on(topic, async p => { const m = await unseal(key, p); if (m) seen.push(m); });
  return { seen, topic, key };
}

test('deux personnes qui cherchent se retrouvent dans le même salon privé', async () => {
  const bus = fakeBus();
  const a = person(bus, 'fr-FR'), b = person(bus, 'en-US');
  await Promise.all([a.m.seek(), b.m.seek()]);
  await sleep(900);
  assert.equal(a.got.length, 1); assert.equal(b.got.length, 1);
  assert.equal(a.got[0].id, b.m.sid); assert.equal(b.got[0].id, a.m.sid);
  assert.equal(a.got[0].room, b.got[0].room);
  assert.match(a.got[0].room, /^[a-z2-9]{26}$/, 'une vraie clé de salon, pas un code court');
  assert.equal(a.got[0].lang, 'en-US'); assert.equal(b.got[0].lang, 'fr-FR');
  assert.notEqual(a.got[0].proposed, b.got[0].proposed); // une seule des deux a proposé
  a.m.close(); b.m.close();
});

test('à plusieurs : chacun est mis avec une seule personne, et les paires concordent', async () => {
  const bus = fakeBus();
  const all = Array.from({ length: 7 }, (_, i) => person(bus, i % 2 ? 'en-US' : 'es-MX'));
  await Promise.all(all.map(x => x.m.seek()));
  // 3 paires en 2,5 s d'habitude ; davantage quand la machine est chargée (tous les tests en même temps) ou quand une
  // personne occupée par sa propre proposition laisse passer celle d'une autre (elle la retente 8 s plus tard)
  for (let i = 0; i < 200 && all.filter(x => x.got.length).length < 6; i++) await sleep(100);
  await sleep(400); // le temps qu'une éventuelle seconde mise en relation (une erreur) arrive aussi
  const bySid = new Map(all.map(x => [x.m.sid, x.got]));
  let matched = 0;
  for (const x of all) {
    assert.ok(x.got.length <= 1, x.m.sid + ' mis en relation deux fois');
    if (!x.got.length) continue;
    matched++;
    const other = bySid.get(x.got[0].id);
    assert.equal(other.length, 1); assert.equal(other[0].id, x.m.sid); assert.equal(other[0].room, x.got[0].room);
  }
  assert.equal(matched, 6); // 7 personnes : 3 paires, une reste en attente
  all.forEach(x => x.m.close());
});

// Trois personnes, dans l'ordre de leurs identifiants (le plus petit propose au plus grand).
async function three() {
  const bus = fakeBus(), all = [person(bus, 'fr-FR'), person(bus, 'en-US'), person(bus, 'de-DE')];
  await Promise.all(all.map(x => x.m.attach()));
  return all.sort((x, y) => x.m.sid < y.m.sid ? -1 : 1);
}
test('une personne bloquée ou qu’on vient de quitter n’est pas proposée (elle est la plus petite : elle propose)', async () => {
  const [a, b, c] = await three();
  a.m.isBlocked = id => id === b.m.sid;
  a.m.avoid(c.m.sid, 60000);
  await Promise.all([a.m.seek(), b.m.seek(), c.m.seek()]);
  for (let i = 0; i < 60 && !b.got.length; i++) await sleep(100);
  await sleep(300);
  assert.equal(a.got.length, 0, 'ni la personne bloquée ni celle qu’on évite');
  assert.equal(b.got[0]?.id, c.m.sid, 'les deux autres se retrouvent');
  [a, b, c].forEach(x => x.m.close());
});
test('une personne bloquée ou qu’on vient de quitter n’est pas proposée (elle est la plus grande : elle reçoit)', async () => {
  const [b, c, a] = await three();
  a.m.isBlocked = id => id === b.m.sid;
  a.m.avoid(c.m.sid, 60000);
  await Promise.all([a.m.seek(), b.m.seek(), c.m.seek()]);
  await sleep(2500);
  assert.equal(a.got.length, 0, 'leurs propositions sont ignorées');
  [a, b, c].forEach(x => x.m.close());
});

test('éviter quelqu’un 24 h ne se raccourcit pas quand on l’évite ensuite 2 minutes', async () => {
  const bus = fakeBus(), a = person(bus, 'fr-FR');
  a.m.avoid('zabc', 24 * 3600e3); a.m.avoid('zabc', 120000);
  assert.ok(a.m.recent.get('zabc') > Date.now() + 3600e3);
});

test('« seulement une autre langue » : pas de mise en relation dans la même langue', async () => {
  const bus = fakeBus();
  const a = person(bus, 'fr-FR', { otherLang: true }), b = person(bus, 'fr-CA');
  await Promise.all([a.m.seek(), b.m.seek()]);
  await sleep(900);
  assert.equal(a.got.length + b.got.length, 0); // l'autre respecte aussi le choix (x: 1)
  const c = person(bus, 'ja-JP');
  await c.m.seek();
  for (let i = 0; i < 60 && !c.got.length; i++) await sleep(100);
  assert.equal(c.got.length, 1);
  assert.ok([a.m.sid, b.m.sid].includes(c.got[0].id));
  [a, b, c].forEach(x => x.m.close());
});

test('le compte des présents et des chercheurs', async () => {
  const bus = fakeBus();
  const a = person(bus, 'fr-FR'), b = person(bus, 'fr-FR', { otherLang: true });
  await a.m.attach(); await b.m.attach();
  // on attend le résultat (3 s au plus) : chaque message du hall est signé et vérifié, plus lent quand tout tourne en même temps
  const until = async f => { for (let i = 0; i < 60 && !f(); i++) await sleep(50); return f(); };
  assert.ok(await until(() => a.m.count === 2), 'présents : ' + a.m.count);
  await b.m.seek();
  assert.ok(await until(() => a.m.seekers === 1), 'chercheurs : ' + a.m.seekers);
  b.m.pause();
  assert.ok(await until(() => a.m.seekers === 0), 'chercheurs après la pause : ' + a.m.seekers);
  a.m.close(); b.m.close();
});

/* ---------- Ce que voit quelqu'un qui écoute le hall ---------- */

test('le hall ne montre ni le code du salon ni un compte : seulement des identités jetables', async () => {
  const bus = fakeBus(), ear = await eavesdrop(bus);
  const a = person(bus, 'fr-FR'), b = person(bus, 'en-US');
  await Promise.all([a.m.seek(), b.m.seek()]);
  await sleep(900);
  assert.equal(a.got.length, 1);
  const room = a.got[0].room, all = JSON.stringify(ear.seen);
  assert.ok(ear.seen.some(m => m.t === 'prop') && ear.seen.some(m => m.t === 'ok'), 'l’écoute a bien vu la proposition et la réponse');
  assert.ok(!all.includes(room), 'la clé du salon n’apparaît nulle part dans le hall');
  assert.ok(ear.seen.every(m => SID.test(m.from)), 'chaque auteur est une identité jetable');
  assert.notEqual(a.m.sid, b.m.sid);
  a.m.close(); b.m.close();
});

test('qui écoute le hall ne peut pas ouvrir la clé du salon, même avec sa propre identité', async () => {
  const bus = fakeBus(), ear = await eavesdrop(bus);
  const a = person(bus, 'fr-FR'), b = person(bus, 'en-US');
  await Promise.all([a.m.seek(), b.m.seek()]);
  await sleep(900);
  const prop = ear.seen.find(m => m.t === 'prop'), eve = await newIdentity();
  assert.ok(prop);
  const k = await pairKey(eve, prop.k, prop.from, prop.to);         // sa meilleure tentative : un secret entre elle et le proposeur
  assert.equal(await openRoom(k, 'prop', prop.from, prop.to, prop.c), null);
  const k2 = await pairKey(eve, prop.k, prop.to, prop.from);        // et dans l’autre sens
  assert.equal(await openRoom(k2, 'prop', prop.from, prop.to, prop.c), null);
  a.m.close(); b.m.close();
});

test('une fausse réponse « ok » ne fait pas entrer dans le salon', async () => {
  const bus = fakeBus(), { topic, key } = await roomKeys(HALL);
  // A doit pouvoir proposer (le plus petit identifiant propose) : on la tire jusqu'à ce que le sien soit dans la moitié basse
  let a = null;
  for (let i = 0; i < 60; i++) { const x = person(bus, 'fr-FR'); await x.m.attach(); if (x.m.sid < 'z8') { a = x; break; } x.m.close(); }
  await a.m.seek();
  // un chercheur plus grand, pour que A lui propose ; on prend la main pour « répondre » à sa place
  let victim = null;
  for (let i = 0; i < 200 && !victim; i++) { const id = await newIdentity(); if (id.sid > a.m.sid) victim = id; }
  const eve = await newIdentity();
  const say = async (ident, o) => bus.publish(topic, await seal(key, await signHall(ident, { id: 'i' + Math.random(), lang: 'en-US', x: 0, ts: Date.now(), ...o })));
  await say(victim, { t: 'seek' });
  await sleep(150);
  assert.ok(a.m.pending && a.m.pending.to === victim.sid, 'A a proposé à la victime');
  // 1) Eve parle à la place de la victime avec ses propres clés : l’identifiant ne correspond pas à ses clés
  const forged = await signHall(eve, { id: 'f1', t: 'ok', lang: 'en-US', x: 0, ts: Date.now(), to: a.m.sid, c: 'A'.repeat(72) });
  forged.from = victim.sid;
  assert.equal(await verifyHall(forged), false);
  // 2) Eve répond sous sa propre identité, avec un faux scellé
  await say(eve, { t: 'ok', to: a.m.sid, c: await sealRoom(await pairKey(eve, a.m.ident.k, eve.sid, a.m.sid), 'ok', eve.sid, a.m.sid, newRoomKey()) });
  await sleep(150);
  assert.equal(a.got.length, 0, 'aucune mise en relation par une fausse réponse');
  a.m.close();
});

test('un message du hall modifié, rejoué trop tard, ou sans les bonnes clés est refusé', async () => {
  const id = await newIdentity(), other = await newIdentity();
  const m = await signHall(id, { t: 'seek', id: 'x1', lang: 'fr-FR', x: 0, ts: Date.now() });
  assert.equal(await verifyHall(m), true);
  assert.equal(await verifyHall({ ...m, lang: 'ja-JP' }), false, 'langue changée');
  assert.equal(await verifyHall({ ...m, x: 1 }), false, '« seulement une autre langue » changé');
  assert.equal(await verifyHall({ ...m, to: other.sid }), false, 'destinataire ajouté');
  assert.equal(await verifyHall({ ...m, t: 'here' }), false, 'type changé');
  assert.equal(await verifyHall({ ...m, from: other.sid }), false, 'autre identifiant');
  assert.equal(await verifyHall({ ...m, k: other.k }), false, 'autre clé d’échange');
  assert.equal(await verifyHall(m, Date.now() + 5 * 60000), false, 'rejoué 5 minutes plus tard');
  assert.equal(await verifyHall({ ...m, sig: 'A'.repeat(86) }), false, 'fausse signature');
});

test('messages du hall : seuls les messages attendus passent', async () => {
  const ok = l => /^[a-z]{2}-[A-Z]{2}$/.test(l);
  const id = await newIdentity(), to = await newIdentity();
  const seek = await signHall(id, { t: 'seek', id: 'x', lang: 'fr-FR', x: 0, ts: Date.now() });
  assert.equal(cleanHall(seek, ok).t, 'seek');
  assert.equal(cleanHall({ ...seek, lang: undefined }, ok), null); // sans langue
  assert.equal(cleanHall({ ...seek, lang: '<script>' }, ok), null);
  assert.equal(cleanHall({ ...seek, from: 'aaa' }, ok), null);        // pas une identité jetable
  assert.equal(cleanHall({ ...seek, sig: undefined }, ok), null);     // pas signé
  assert.equal(cleanHall({ ...seek, k: 'court' }, ok), null);
  assert.equal(cleanHall({ ...seek, ts: 'hier' }, ok), null);
  const prop = { ...seek, t: 'prop', to: to.sid, c: 'A'.repeat(72) };
  assert.equal(cleanHall(prop, ok).c, 'A'.repeat(72));
  assert.equal(cleanHall({ ...prop, c: 'ABC' }, ok), null);           // scellé trop court
  assert.equal(cleanHall({ ...prop, to: 'b' }, ok), null);
  assert.equal(cleanHall({ ...prop, c: undefined }, ok), null);
  assert.equal(cleanHall({ ...seek, t: 'hack' }, ok), null);
  assert.equal(cleanHall({ ...seek, id: 'x'.repeat(41) }, ok), null);
  assert.equal(cleanHall({ ...seek, evil: 1 }, ok).evil, undefined);
  assert.equal(cleanHall({ ...seek, from: { toString: 1 } }, ok), null); // un objet n'est jamais converti en texte
});

test('la clé du salon vient d’un tirage fort, jamais d’un compte', () => {
  const a = newRoomKey(), b = newRoomKey();
  assert.match(a, /^[a-z2-9]{26}$/); assert.notEqual(a, b);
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
  // tous les chemins d'un coup (v71) : 30 au plus, chacun vérifié comme un seul
  const h = i => ({ candidate: `candidate:${i} 1 udp 1 1.2.3.4 ${i} typ host`, sdpMid: '0', sdpMLineIndex: 0, extra: 1 });
  const cs = cleanMsg({ ...base, cands: [h(1), h(2)] }, ok);
  assert.deepEqual(cs.cands, [{ candidate: 'candidate:1 1 udp 1 1.2.3.4 1 typ host', sdpMid: '0', sdpMLineIndex: 0 }, { candidate: 'candidate:2 1 udp 1 1.2.3.4 2 typ host', sdpMid: '0', sdpMLineIndex: 0 }]);
  assert.equal(cleanMsg({ ...base, cands: Array.from({ length: 31 }, (_, i) => h(i)) }, ok), null);
  assert.equal(cleanMsg({ ...base, cands: [h(1), { candidate: 'x'.repeat(801) }] }, ok), null);
  assert.equal(cleanMsg({ ...base, cands: 'candidate:1' }, ok), null);
  assert.equal(cleanMsg({ ...base, cands: [] }, ok), null); // rien d'autre : message vide
  // connexion refaite à neuf : son numéro, et « reset » seul est un message valable
  assert.deepEqual([cleanMsg({ ...base, reset: 1, e: 2 }, ok).reset, cleanMsg({ ...base, reset: 1, e: 2 }, ok).e], [true, 2]);
  assert.equal(cleanMsg({ ...base, cand: h(1), e: 3 }, ok).e, 3);
  assert.equal(cleanMsg({ ...base, reset: 1, e: -1 }, ok), null);
  assert.equal(cleanMsg({ ...base, reset: 1, e: 1.5 }, ok), null);
  assert.equal(cleanMsg({ ...base, reset: 1, e: 1001 }, ok), null);
  const st = cleanMsg({ ...base, cam: 0, mic: 'yes' }, ok);
  assert.equal(st.cam, false); assert.equal(st.mic, true);
  // appel à plusieurs : « lis mes phrases à voix haute » et « je raccroche avec toi seulement »
  assert.equal(cleanMsg({ ...base, tts: 1 }, ok).tts, true);
  assert.equal(cleanMsg({ ...base, end: 'oui' }, ok).end, true);
  assert.equal(cleanMsg({ ...base, end: 0 }, ok), null); // rien d'autre : message vide
});
