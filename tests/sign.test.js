// Signatures (v39) : qui a vraiment écrit ce qui arrive des relais publics. Chaque test joue une attaque
// (fausse publication, faux effacement, nom usurpé, morceau remplacé, « j'aime » rejoué…) et vérifie qu'elle échoue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { topicMatch, seal, sealRaw } from '../js/net.js';
import { Board, boardKeys, canon, signRec, verifyRec, ownsId, CHUNK, LEGACY_UNTIL, SIGNED_SINCE } from '../js/board.js';
import { seedKeys, newSeed, certId, CERT } from '../js/seed.js';

// faux relais : garde les messages « retenus » et les redonne aux nouveaux abonnés, comme un vrai
function fakeBus() {
  const kept = new Map(), subs = [];
  const client = { url: 'wss://fake.hivemq/mqtt', state: 'open' };
  return {
    clients: [client], kept,
    onMatch(f, fn) { const s = { f, fn }; subs.push(s); for (const [t, p] of kept) if (topicMatch(f, t)) queueMicrotask(() => fn(t, p, client.url)); return () => subs.splice(subs.indexOf(s), 1); },
    retain(t, p) { if (p.length) kept.set(t, p); else kept.delete(t); for (const s of [...subs]) if (topicMatch(s.f, t)) queueMicrotask(() => s.fn(t, p, client.url)); return true; },
    publish(t, p) { for (const s of [...subs]) if (topicMatch(s.f, t)) queueMicrotask(() => s.fn(t, p, client.url)); return true; },
    // comme Bus.refetch : le message retenu repasse par les abonnements qui couvrent ce sujet
    refetch(t) { const p = kept.get(t); if (p) for (const s of [...subs]) if (topicMatch(s.f, t)) queueMicrotask(() => s.fn(t, p, client.url)); },
  };
}
const tick = (n = 1) => new Promise(r => setTimeout(r, 40 * n));
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const enc = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...u));
const img = (n = 100, f = 1) => new Blob([new Uint8Array(n).map((_, i) => (i * f) % 256)], { type: 'image/jpeg' });
async function pair(name, usages) {
  const kp = await crypto.subtle.generateKey({ name, namedCurve: 'P-256' }, true, usages);
  const j = await crypto.subtle.exportKey('jwk', kp.publicKey);
  return { priv: kp.privateKey, pub: { x: j.x, y: j.y } };
}
const ecdsa = () => pair('ECDSA', ['sign', 'verify']), ecdh = () => pair('ECDH', ['deriveKey']);
const store = m => ({ get: async n => m.get(n), add: async (n, v) => { m.set(n, v); } });
const mk = (bus, id, user, extra = {}) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem(), ...extra }).open('signe');
const fakePost = (id, uid, by, more = {}) => ({ v: 1, id, uid, by, name: by, lang: 'fr-FR', ts: Date.now(), mt: 'image/jpeg', n: 1, size: 10, ...more });

test('signature : forme unique, liée au sujet, refusée si un seul caractère change', async () => {
  assert.equal(canon({ b: 1, a: [1, { d: 2, c: 'x' }] }), canon({ a: [1, { c: 'x', d: 2 }], b: 1 }));
  assert.notEqual(canon({ a: '1' }), canon({ a: 1 }));
  const k = await ecdsa(), o = { v: 1, uid: 'uA', text: 'Salut', n: 2 };
  const s = await signRec(k.priv, 't/m/1', o);
  assert.ok(await verifyRec(k.pub, 't/m/1', s));
  assert.ok(await verifyRec(k.pub, 't/m/1', { n: 2, text: 'Salut', s: s.s, uid: 'uA', v: 1 }), 'l’ordre des champs ne compte pas');
  assert.ok(!await verifyRec(k.pub, 't/m/2', s), 'recopiée sur un autre sujet : refusée');
  assert.ok(!await verifyRec(k.pub, 't/m/1', { ...s, text: 'Salut!' }), 'contenu changé : refusée');
  assert.ok(!await verifyRec(k.pub, 't/m/1', { ...s, extra: 1 }), 'champ ajouté : refusée');
  assert.ok(!await verifyRec((await ecdsa()).pub, 't/m/1', s), 'une autre clé : refusée');
  for (const bad of [undefined, '', 'A'.repeat(88), s.s.slice(0, 87), 42]) assert.ok(!await verifyRec(k.pub, 't/m/1', { ...s, s: bad }), String(bad));
  assert.ok(!await verifyRec({ x: 'court', y: 'x' }, 't/m/1', s));
});

test('une publication au nom d’un autre compte est refusée (signée par un autre, ou pas signée)', async () => {
  const bus = fakeBus();
  const A = await mk(bus, 'uA', 'alice.t'), B = await mk(bus, 'uB', 'bob.t'), M = await mk(bus, 'uM', 'mallory.t');
  await tick();
  assert.deepEqual(B.people.get('uA').sk, A.sk.pub, 'la fiche d’Alice porte sa clé de signature');
  const P = A.prefix;
  bus.retain(P + '/m/mf1', await seal(A.key, await signRec(M.sk.priv, P + '/m/mf1', fakePost('mf1', 'uA', 'alice.t', { text: 'Faux' }))));
  bus.retain(P + '/m/mf2', await seal(A.key, fakePost('mf2', 'uA', 'alice.t', { text: 'Faux' })));
  await tick();
  assert.ok(!B.posts.has('mf1'), 'signée par Mallory'); assert.ok(!B.posts.has('mf2'), 'pas signée, alors qu’Alice signe');
  const id = A.newId('m');
  assert.ok(await A.put({ id, ts: Date.now(), lang: 'fr-FR', text: 'Vraiment moi', blob: img() })); await tick();
  assert.equal(B.posts.get(id)?.text, 'Vraiment moi', 'la vraie passe');
});

test('transition : un compte resté sur une ancienne version (sans clé de signature) reste lisible, puis plus', async () => {
  const bus = fakeBus();
  const B = await mk(bus, 'uB', 'bob.t'); await tick();
  const P = B.prefix, dh = await ecdh();
  bus.retain(P + '/p/uL', await seal(B.key, { v: 1, uid: 'uL', by: 'leo.t', name: 'Léo', lang: 'fr-FR', ts: Date.now(), pub: dh.pub }));
  bus.retain(P + '/m/ml1', await seal(B.key, fakePost('ml1', 'uL', 'leo.t')));
  await tick();
  if (Date.now() < LEGACY_UNTIL) {
    assert.ok(B.people.has('uL') && B.posts.has('ml1'), 'admis jusqu’au ' + new Date(LEGACY_UNTIL).toISOString().slice(0, 10));
    bus.retain(P + '/m/ml1', new Uint8Array(0)); await tick();
    assert.ok(!B.posts.has('ml1'), 'son effacement à l’ancienne (sujet vidé) marche encore');
  } else assert.ok(!B.people.has('uL') && !B.posts.has('ml1'), 'après la transition : plus rien sans signature');
});

test('une fiche sans signature, ou avec une autre clé, ne remplace pas celle d’un compte qui signe', async () => {
  const bus = fakeBus(), url = bus.clients[0].url;
  const A = await mk(bus, 'uA', 'alice.t'), B = await mk(bus, 'uB', 'bob.t'); await tick();
  const t = `${A.prefix}/p/uA`;
  bus.retain(t, await seal(A.key, { v: 1, uid: 'uA', by: 'alice.t', name: 'Mallory', lang: 'fr-FR', ts: Date.now() + 5000, pub: A.dh.pub }));
  await tick();
  assert.equal(B.people.get('uA').name, 'alice.t', 'pas de retour à une fiche sans signature');
  const k2 = await ecdsa();
  bus.retain(t, await seal(A.key, await signRec(k2.priv, t, { v: 1, uid: 'uA', by: 'alice.t', name: 'Mallory', lang: 'fr-FR', ts: Date.now() + 6000, pub: A.dh.pub, sk: k2.pub })));
  await tick();
  assert.equal(B.people.get('uA').name, 'alice.t'); assert.deepEqual(B.people.get('uA').sk, A.sk.pub, 'sa clé de signature est épinglée');
  // Alice voit que sa fiche n'est plus la sienne : elle la republie
  assert.ok(!A._has('p:uA', url));
  await A._heal(url, true); await tick();
  assert.ok(A._has('p:uA', url));
  assert.equal(B.people.get('uA').name, 'alice.t');
});

test('effacer la publication d’un autre : impossible (sujet vidé, faux effacement, effacement signé par un autre)', async () => {
  const bus = fakeBus(), url = bus.clients[0].url, mineA = [];
  const A = await mk(bus, 'uA', 'alice.t', { mine: { posts: async () => mineA } }), B = await mk(bus, 'uB', 'bob.t'), M = await mk(bus, 'uM', 'mallory.t');
  await tick();
  const post = { id: A.newId('m'), ts: Date.now(), lang: 'fr-FR', text: 'À moi', blob: img(CHUNK + 5) };
  mineA.push(post);
  assert.ok(await A.put(post)); await tick();
  const t = `${A.prefix}/m/${post.id}`;
  assert.ok(B.posts.has(post.id));
  A.healed.add(url); // la première réparation complète est passée
  const stop = () => { A.soonT.forEach(x => clearTimeout(x)); A.soonT.clear(); };
  // 1. quelqu'un vide le sujet
  bus.retain(t, new Uint8Array(0)); await tick();
  assert.ok(B.posts.has(post.id), 'un sujet vidé n’efface rien');
  assert.ok(A.soonT.has(url), 'Alice va la republier'); stop();
  const sent = [], retain = bus.retain; bus.retain = (x, p) => { sent.push(x); return retain(x, p); };
  await A._heal(url, true); await tick();
  bus.retain = retain;
  assert.ok(bus.kept.has(t), 'republiée'); assert.deepEqual(sent, [t], 'seulement l’en-tête : les morceaux sont encore là');
  // 2. effacements signés par Mallory (à son nom ou à celui d'Alice), ou pas signés du tout
  bus.retain(t, await seal(A.key, await signRec(M.sk.priv, t, { v: 1, del: 1, uid: 'uM', ts: Date.now() })));
  bus.retain(t, await seal(A.key, await signRec(M.sk.priv, t, { v: 1, del: 1, uid: 'uA', ts: Date.now() })));
  bus.retain(t, await seal(A.key, { v: 1, del: 1, uid: 'uA', ts: Date.now() }));
  bus.retain(t, await seal(A.key, { v: 1, del: 1, uid: 'uA', ts: Date.now(), s: 'A'.repeat(86) + '==' }));
  await tick(2);
  assert.ok(B.posts.has(post.id), 'aucun de ces effacements ne compte');
  assert.ok(A.soonT.has(url), 'et Alice va la remettre à sa place'); stop();
  // 3. Alice, elle, peut
  await A.drop(post.id, 2);
  for (let i = 0; i < 30 && B.posts.has(post.id); i++) await tick(); // vérifié chez B : parfois plus de 40 ms
  assert.ok(!B.posts.has(post.id));
});

test('effacement arrivé avant la publication (deux relais en désaccord) : elle ne réapparaît pas', async () => {
  const bus = fakeBus();
  const A = await mk(bus, 'uA', 'alice.t'); await tick();
  const id = A.newId('m');
  assert.ok(await A.put({ id, ts: Date.now(), lang: 'fr-FR', blob: img() })); await tick();
  const t = `${A.prefix}/m/${id}`, rec = bus.kept.get(t);
  await A.drop(id, 1); await tick();
  const B = await mk(bus, 'uB', 'bob.t'); await tick();
  bus.retain(t, rec); await tick(); // un autre relais redonne l'ancienne
  assert.ok(!B.posts.has(id));
});

test('un morceau de photo remplacé en route est refusé : on attend le bon', async () => {
  const bus = fakeBus();
  const A = await mk(bus, 'uA', 'alice.t'), B = await mk(bus, 'uB', 'bob.t'); await tick();
  const bytes = new Uint8Array(CHUNK + 50).map((_, i) => (i * 13) % 256), id = A.newId('m');
  assert.ok(await A.put({ id, ts: Date.now(), lang: 'fr-FR', blob: new Blob([bytes], { type: 'image/jpeg' }) })); await tick();
  assert.equal(B.posts.get(id).hs.length, 2, 'l’empreinte de chaque morceau est dans l’en-tête signé');
  const t0 = `${A.prefix}/d/${id}/0`, good = bus.kept.get(t0);
  bus.retain(t0, await sealRaw(A.key, new Uint8Array(CHUNK).fill(66))); // même taille, autre contenu, chiffré avec la clé (publique) de l'espace
  const pr = B.file(id); await tick();
  bus.retain(t0, good); // le bon morceau arrive (un autre relais, ou republié)
  assert.deepEqual([...new Uint8Array(await (await pr).arrayBuffer())], [...bytes]);
});

test('un « j’aime » recopié sur une autre publication ne compte pas ; un vieux « j’aime » rejoué non plus', async () => {
  const bus = fakeBus();
  const A = await mk(bus, 'uA', 'alice.t'), B = await mk(bus, 'uB', 'bob.t'); await tick();
  const p1 = A.newId('m'), p2 = A.newId('m'), P = A.prefix;
  for (const id of [p1, p2]) assert.ok(await A.put({ id, ts: Date.now(), lang: 'fr-FR', blob: img() }));
  await tick();
  await B.like(p1, true); await tick();
  assert.equal(A.likeCount(p1), 1);
  const old = bus.kept.get(`${P}/l/${p1}/uB`);
  bus.retain(`${P}/l/${p2}/uB`, old); await tick();
  assert.equal(A.likeCount(p2), 0, 'recopié ailleurs : refusé');
  await tick(); await B.like(p1, false); await tick();
  assert.equal(A.likeCount(p1), 0);
  bus.retain(`${P}/l/${p1}/uB`, old); await tick();
  assert.equal(A.likeCount(p1), 0, 'l’ancien « j’aime » rejoué après « je n’aime plus » : ignoré');
  // un abonnement : pareil
  await B.followUser('uA', true); await tick();
  const f = bus.kept.get(`${P}/f/uA/uB`);
  await tick(); await B.followUser('uA', false); await tick();
  bus.retain(`${P}/f/uA/uB`, f); await tick();
  assert.ok(!A.fansOf('uA').has('uB'), 'un ancien abonnement rejoué : ignoré');
});

test('un autre compte qui prend le même nom garde son nom suivi de « ~ » : il ne peut pas se faire passer pour le premier', async () => {
  const bus = fakeBus();
  const A = await mk(bus, 'uAlice001', 'alice.t'); await tick();
  const B = await mk(bus, 'uB', 'bob.t'); await tick();
  const M = await mk(bus, 'uMallory9', 'alice.t'); await tick(2);
  assert.equal(B.people.get('uAlice001').by, 'alice.t');
  assert.equal(B.people.get('uMallory9').by, 'alice.t~mallory9');
  const id = M.newId('m');
  assert.ok(await M.put({ id, ts: Date.now(), lang: 'fr-FR', blob: img() })); await tick();
  assert.equal(B.posts.get(id).by, 'alice.t~mallory9', 'ses publications aussi');
  // sur un nouvel appareil où l'imposteur arrive en premier : mon contact (lié par l'appli) garde son nom
  const bus2 = fakeBus();
  const M2 = await mk(bus2, 'uMallory9', 'alice.t'); await tick();
  const A2 = await mk(bus2, 'uAlice001', 'alice.t'); await tick();
  const D = new Board(bus2, { me: () => ({ id: 'uD', user: 'dan.t', name: 'Dan', color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem() });
  D.bind('alice.t', 'uAlice001');
  await D.open('signe'); await tick(2);
  assert.equal(D.people.get('uAlice001').by, 'alice.t'); assert.equal(D.people.get('uMallory9').by, 'alice.t~mallory9');
  assert.ok(M2 && A2);
  // ce que l'appareil a appris reste (localStorage) : à la prochaine ouverture, même chose
  const st = mem(), E1 = new Board(bus, { me: () => ({ id: 'uE', user: 'eve.t', name: 'E', color: '#111111' }), validLang: () => true, store: st });
  await E1.open('signe'); await tick(2); E1.close(); await new Promise(r => setTimeout(r, 900));
  assert.ok(JSON.parse(st.getItem('mc.names')).some(([u, id]) => u === 'alice.t' && id === 'uAlice001'));
});

test('groupe : un membre ne peut pas écrire au nom d’un autre', async () => {
  const bus = fakeBus(), ev = [];
  const A = await mk(bus, 'uA', 'alice.t'), M = await mk(bus, 'uM', 'mallory.t'), B = await mk(bus, 'uB', 'bob.t', { onEvent: (e, x) => e === 'gmsg' && ev.push(x) });
  await tick();
  const key = b64(crypto.getRandomValues(new Uint8Array(32)));
  for (const x of [A, M, B]) assert.ok(await x.joinGroup('gtest01', key));
  const gk = B.groups.get('gtest01').key, P = B.prefix;
  const fake = id => ({ v: 1, id, from: 'uA', by: 'alice.t', name: 'Alice', lang: 'fr-FR', ts: Date.now(), kind: 'text', text: 'Je quitte tout' });
  const t1 = `${P}/g/gtest01/m666`, t2 = `${P}/g/gtest01/m667`;
  bus.retain(t1, await sealRaw(gk, enc.encode(JSON.stringify(await signRec(M.sk.priv, t1, fake('m666'))))));
  bus.retain(t2, await sealRaw(gk, enc.encode(JSON.stringify(fake('m667')))));
  await tick();
  assert.ok(!ev.some(m => m.id === 'm666'), 'signé par Mallory au nom d’Alice : refusé');
  if (Date.now() >= SIGNED_SINCE) assert.ok(!ev.some(m => m.id === 'm667'), 'pas signé : refusé (après la semaine de transition)');
  // Mallory reprend l'identifiant (lié) d'un message d'Alice : refusé aussi
  const id = A.newId('m'), t3 = `${P}/g/gtest01/${id}`;
  bus.retain(t3, await sealRaw(gk, enc.encode(JSON.stringify(await signRec(M.sk.priv, t3, { ...fake(id), from: 'uM', by: 'mallory.t' })))));
  await tick();
  assert.ok(!ev.some(m => m.id === id));
  assert.ok(await A.gsend('gtest01', { id, text: 'Coucou', lang: 'fr-FR' })); await tick();
  assert.deepEqual(ev.filter(m => m.id === id).map(m => [m.by, m.text]), [['alice.t', 'Coucou']]);
});

test('identifiant certifié (comptes créés depuis la v39) : une fiche qui ne correspond pas à ses clés est refusée', async () => {
  const bus = fakeBus(), k = await seedKeys(newSeed());
  assert.match(k.cid, CERT); assert.equal(k.cid, await certId(k.dh.pub, k.sig.pub));
  const A = await mk(bus, k.cid, 'alice.t', { keys: store(new Map([['dh', k.dh], ['sig', k.sig]])) });
  const B = await mk(bus, 'uB', 'bob.t'), M = await mk(bus, 'uM', 'mallory.t'); await tick();
  assert.ok(B.people.has(k.cid), 'la vraie fiche passe'); assert.deepEqual(A.sk.pub, k.sig.pub);
  // une fiche pour un identifiant certifié jamais vu, avec d'autres clés : refusée, même sans épingle
  const fakeId = 'k' + 'ab'.repeat(16), t = `${B.prefix}/p/${fakeId}`;
  bus.retain(t, await seal(B.key, await signRec(M.sk.priv, t, { v: 1, uid: fakeId, by: 'eve.t', name: 'Eve', lang: 'fr-FR', ts: Date.now(), pub: M.dh.pub, sk: M.sk.pub })));
  // et une fiche pour le vrai identifiant d'Alice, chez quelqu'un qui ne l'a jamais vue : refusée aussi
  const t2 = `${B.prefix}/p/${k.cid}`;
  bus.retain(t2, await seal(B.key, await signRec(M.sk.priv, t2, { v: 1, uid: k.cid, by: 'alice.t', name: 'Fausse', lang: 'fr-FR', ts: Date.now() + 1000, pub: M.dh.pub, sk: M.sk.pub })));
  const C = await mk(bus, 'uC', 'carl.t'); await tick();
  assert.ok(!B.people.has(fakeId) && !C.people.has(fakeId));
  assert.ok(!C.people.has(k.cid), 'jamais vue avant : la fausse ne passe pas pour autant');
  assert.notEqual(B.people.get(k.cid).name, 'Fausse');
});

test('l’équipe : ses clés sont écrites dans le code ; une fausse fiche à son nom est refusée, son nom est à elle', async () => {
  const bus = fakeBus(), sig = await ecdsa(), dh = await ecdh();
  const strong = [{ user: 'boss.t', uid: 'uBoss', dh: dh.pub, sig: sig.pub }];
  const M = await mk(bus, 'uM', 'boss.t'); await tick(); // l'imposteur arrive avant
  await mk(bus, 'uBoss', 'boss.t', { keys: store(new Map([['dh', dh], ['sig', sig]])), strong });
  const B = await mk(bus, 'uB', 'bob.t', { strong }); await tick(2);
  assert.equal(B.people.get('uBoss')?.by, 'boss.t');
  assert.equal(B.people.get('uM').by, 'boss.t~um', 'le nom de l’équipe ne se prend pas, même en arrivant avant');
  const t = `${B.prefix}/p/uBoss`;
  bus.retain(t, await seal(B.key, await signRec(M.sk.priv, t, { v: 1, uid: 'uBoss', by: 'boss.t', name: 'Faux', lang: 'fr-FR', ts: Date.now() + 1000, pub: dh.pub, sk: M.sk.pub })));
  const C = await mk(bus, 'uC', 'carl.t', { strong }); await tick(2);
  assert.notEqual(B.people.get('uBoss').name, 'Faux');
  assert.ok(!C.people.has('uBoss'), 'chez quelqu’un qui ne l’a jamais vue non plus');
  B.bind('boss.t', 'uM'); assert.equal(B.handle('uM', 'boss.t'), 'boss.t~um', 'même l’appli ne peut pas donner ce nom à un autre');
});

test('une clé de signature épinglée sur une fausse fiche est corrigée par un message privé du vrai compte', async () => {
  const bus = fakeBus();
  const A = await mk(bus, 'uA', 'alice.t'), M = await mk(bus, 'uM', 'mallory.t'); await tick();
  const t = `${A.prefix}/p/uA`;
  bus.retain(t, await seal(A.key, await signRec(M.sk.priv, t, { v: 1, uid: 'uA', by: 'alice.t', name: 'Alice', lang: 'fr-FR', ts: Date.now() + 1000, pub: A.dh.pub, sk: M.sk.pub })));
  const B = await mk(bus, 'uB', 'bob.t'); await tick();
  assert.deepEqual(B.people.get('uA').sk, M.sk.pub, 'Bob est tombé sur la fausse (première vue)');
  assert.ok(await A.dm({ uid: 'uB', pub: B.dh.pub }, { id: 'x1', ts: Date.now(), text: 'Salut' })); await tick();
  assert.deepEqual(B.people.get('uA').sk, A.sk.pub, 'corrigée par son message (chiffré avec notre clé commune)');
  const id = A.newId('m');
  assert.ok(await A.put({ id, ts: Date.now(), lang: 'fr-FR', text: 'Moi', blob: img() })); await tick();
  assert.equal(B.posts.get(id)?.text, 'Moi');
  const t2 = `${A.prefix}/m/mfx`;
  bus.retain(t2, await seal(A.key, await signRec(M.sk.priv, t2, fakePost('mfx', 'uA', 'alice.t')))); await tick();
  assert.ok(!B.posts.has('mfx'), 'et celles de Mallory à son nom sont refusées');
});

test('identifiant lié : recopié sous un autre compte pour prendre la place d’une publication, il est refusé', async () => {
  const bus = fakeBus();
  const A = await mk(bus, 'uA', 'alice.t'), B = await mk(bus, 'uB', 'bob.t'), M = await mk(bus, 'uM', 'mallory.t'); await tick();
  const id = A.newId('m');
  assert.match(id, /^m[0-9a-z]+_[0-9a-f]{16}$/); assert.ok(id.length <= 40);
  assert.ok(await ownsId('uA', id)); assert.ok(!await ownsId('uM', id)); assert.ok(await ownsId('uM', 'mancien1'), 'un ancien identifiant reste admis');
  assert.ok(await M.put({ id, ts: Date.now(), lang: 'fr-FR', text: 'Prise', blob: img() })); await tick();
  assert.ok(!B.posts.has(id), 'Mallory la publie la première : refusée');
  assert.ok(await A.put({ id, ts: Date.now(), lang: 'fr-FR', text: 'La vraie', blob: img() })); await tick();
  assert.equal(B.posts.get(id)?.text, 'La vraie');
});

test('commentaire : effacé par son auteur ou par l’auteur de la publication, pas par un autre', async () => {
  const bus = fakeBus();
  const A = await mk(bus, 'uA', 'alice.t'), B = await mk(bus, 'uB', 'bob.t'), M = await mk(bus, 'uM', 'mallory.t'); await tick();
  const pid = A.newId('m'), P = A.prefix;
  assert.ok(await A.put({ id: pid, ts: Date.now(), lang: 'fr-FR', blob: img() })); await tick();
  const c1 = B.newId('c'), c2 = B.newId('c');
  for (const id of [c1, c2]) await B.comment({ id, post: pid, text: 'Bravo ' + id, lang: 'fr-FR', ts: Date.now() });
  await tick();
  assert.ok(A.comments.get(pid).has(c1) && A.comments.get(pid).has(c2));
  const t1 = `${P}/c/${pid}/${c1}`;
  bus.retain(t1, await seal(A.key, await signRec(M.sk.priv, t1, { v: 1, del: 1, uid: 'uM', ts: Date.now() }))); await tick();
  assert.ok(A.comments.get(pid).has(c1), 'Mallory : ignoré');
  await A.uncomment(pid, c1); await B.uncomment(pid, c2); await tick();
  assert.ok(!B.comments.get(pid)?.has(c1), 'l’auteur de la publication');
  assert.ok(!A.comments.get(pid)?.has(c2), 'l’auteur du commentaire');
});

test('mon compte s’en va : les autres oublient ma fiche ; personne d’autre ne peut le dire à ma place', async () => {
  const bus = fakeBus(), ev = [];
  const A = await mk(bus, 'uA', 'alice.t'), M = await mk(bus, 'uM', 'mallory.t'), B = await mk(bus, 'uB', 'bob.t', { onEvent: (e, x) => ev.push([e, x]) }); await tick();
  const t = `${B.prefix}/p/uA`;
  bus.retain(t, await seal(B.key, await signRec(M.sk.priv, t, { v: 1, del: 1, uid: 'uM', ts: Date.now() + 2000 })));
  bus.retain(t, await seal(B.key, { v: 1, del: 1, uid: 'uA', ts: Date.now() + 2000 }));
  await tick();
  assert.ok(B.people.has('uA'), 'faux départs ignorés');
  await tick(); assert.ok(await A.forget()); await tick();
  assert.ok(!B.people.has('uA')); assert.ok(ev.some(([e, x]) => e === 'persongone' && x === 'uA'));
  assert.ok(A.leaving && !A.own.size, 'plus rien n’est republié d’ici');
});

test('mémoire bornée : épingles et messages en attente (n’importe qui peut en envoyer des milliers)', async () => {
  const bus = fakeBus();
  const B = await mk(bus, 'uB', 'bob.t'); await tick();
  const map = {};
  for (let i = 0; i < 3200; i++) B._pin(map, 'mc.test', 'u' + i, 'x');
  assert.ok(Object.keys(map).length <= 3000);
  let n = 0;
  for (let i = 0; i < 2600; i++) B._author('inconnu' + i, 't/x/' + i, { a: 1 }, () => n++);
  assert.ok(B.queued <= 2000); assert.equal(n, 0);
  for (let i = 0; i < 400; i++) B._author('inconnu0', 't/y/' + i, null, () => n++);
  assert.ok(B.waiting.get('inconnu0').length <= 300);
  // en taille aussi : des messages énormes ne font pas grossir la mémoire sans fin
  const big = { text: 'x'.repeat(250000) };
  for (let i = 0; i < 60; i++) B._author('gros' + i, 't/g/' + i, big, () => n++);
  assert.ok(B.waitBytes <= 8e6, 'au plus 8 Mo en attente : ' + B.waitBytes);
  // en temps : au bout de 30 s sans fiche, seul le sujet reste (borné) ; au bout de 10 min, plus rien
  B._expire(Date.now() + 31e3);
  assert.equal(B.queued, 0); assert.equal(B.waitBytes, 0); assert.equal(B.waiting.size, 0);
  assert.ok(B.missedN > 0 && B.missedN <= 20000);
  B._expire(Date.now() + 700e3);
  assert.equal(B.missedN, 0); assert.equal(B.missed.size, 0);
});

test('file d’attente pleine (inondée par de faux comptes) : la publication d’un vrai compte arrive quand même', async () => {
  // Alice publie sur un autre relais : on choisit l'ordre d'arrivée chez Bob (sa publication, puis sa fiche)
  const busA = fakeBus(), A = await mk(busA, 'uA', 'alice.t'); await tick();
  const id = A.newId('m');
  assert.ok(await A.put({ id, ts: Date.now(), lang: 'fr-FR', text: 'Salut', blob: img(), mt: 'image/jpeg' })); await tick();
  const bus = fakeBus(), B = await mk(bus, 'uB', 'bob.t'); await tick();
  const P = B.prefix;
  // 2 100 « j'aime » de comptes inventés (sans fiche) : la file est pleine
  for (let i = 0; i < 2100; i++) bus.retain(`${P}/l/px/uJ${i}`, await seal(B.key, { v: 1, uid: 'uJ' + i, by: 'junk.t', post: 'px', ts: Date.now() }));
  await tick(4);
  assert.equal(B.queued, 2000, 'file pleine');
  for (const [t, p] of busA.kept) if (t.includes('/m/') || t.includes('/d/')) bus.retain(t, p);
  await tick(2);
  assert.ok(!B.posts.has(id), 'sa fiche n’est pas encore là : la publication ne peut pas être vérifiée');
  assert.ok(B.missed.get('uA')?.topics.has(`${P}/m/${id}`), 'gardée : son sujet seulement');
  bus.retain(`${P}/p/uA`, busA.kept.get(`${P}/p/uA`)); await tick(2); // sa fiche arrive
  B._expire(); await tick(3);                                         // (toutes les 1,5 s) redemandée aux relais
  assert.ok(B.posts.has(id), 'la publication d’Alice arrive, vérifiée');
  assert.equal(B.posts.get(id).text, 'Salut');
});

test('ma publication d’avant la v39 (pas signée) est republiée signée, seulement son en-tête', async () => {
  const bus = fakeBus(), url = bus.clients[0].url, mineA = [];
  const { key, prefix } = await boardKeys('signe');
  const post = { id: 'mvieille1', ts: Date.now(), lang: 'fr-FR', text: 'Avant', blob: img(CHUNK + 1) };
  // l'ancienne version l'avait publiée sans signature (morceaux compris)
  bus.retain(`${prefix}/m/${post.id}`, await seal(key, fakePost(post.id, 'uA', 'alice.t', { n: 2, size: CHUNK + 1, text: 'Avant' })));
  bus.retain(`${prefix}/d/${post.id}/0`, new Uint8Array([1])); bus.retain(`${prefix}/d/${post.id}/1`, new Uint8Array([1]));
  mineA.push(post);
  const A = await mk(bus, 'uA', 'alice.t', { mine: { posts: async () => mineA } }); await tick();
  assert.ok(!A._has('m:' + post.id, url) && A._has('m:' + post.id, url, A.seen), 'vue, mais pas signée');
  const sent = [], retain = bus.retain; bus.retain = (x, p) => { sent.push(x); return retain(x, p); };
  await A._heal(url); await tick();
  bus.retain = retain;
  assert.ok(sent.includes(`${A.prefix}/m/${post.id}`) && !sent.some(x => x.includes('/d/' + post.id)), 'seulement l’en-tête');
  assert.ok(A._has('m:' + post.id, url), 'maintenant signée');
});
