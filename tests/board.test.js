// L'espace partagé : sujets à jokers, validation de ce qui arrive (ça vient d'inconnus), clés, morceaux.
import test from 'node:test';
import assert from 'node:assert/strict';
import { topicMatch, seal, unsealRaw, sealRaw } from '../js/net.js';
import { cleanPost, cleanComment, boardKeys, boardName, chunksOf, CHUNK, MAX_MEDIA, Board } from '../js/board.js';

test('sujets avec jokers « + » et « # »', () => {
  assert.ok(topicMatch('a/b/m/+', 'a/b/m/xyz'));
  assert.ok(!topicMatch('a/b/m/+', 'a/b/m/xyz/1'));
  assert.ok(!topicMatch('a/b/m/+', 'a/b/c/xyz'));
  assert.ok(topicMatch('a/b/c/+/+', 'a/b/c/p1/c9'));
  assert.ok(topicMatch('a/#', 'a/b/c'));
  assert.ok(!topicMatch('a/b', 'a/b/c'));
});

const now = Date.UTC(2026, 11, 6);
const good = {
  v: 1, id: 'mabc123', uid: 'u1x', by: 'alice.t', name: 'Alice', color: '#123456', av: '', lang: 'fr-FR', ts: now - 1000,
  text: 'Bonjour', place: 'Paris', w: 1080, h: 1350, filter: 'f2', thumb: 'data:image/jpeg;base64,AAAA', mt: 'image/jpeg', n: 3, size: 2 * CHUNK + 10,
  speech: [[0.5, 'Salut'], [2, 'tout le monde']],
};
const opts = { validLang: l => /^[a-z]{2}-[A-Z]{2}$/.test(l), reserved: u => u === 'jake.nyc', now };

test('une publication valide est gardée telle quelle', () => {
  const p = cleanPost(good, opts);
  assert.equal(p.id, 'mabc123'); assert.equal(p.by, 'alice.t'); assert.equal(p.n, 3); assert.equal(p.filter, 'f2');
  assert.deepEqual(p.speech, [[0.5, 'Salut'], [2, 'tout le monde']]);
  assert.equal(cleanPost({ ...good, mt: 'video/webm;codecs=vp9,opus', filter: 'f9' }, opts).filter, '');
});

test('une publication piégée ou incohérente est refusée', () => {
  const bad = [
    { ...good, v: 2 }, { ...good, id: 'a/b' }, { ...good, id: '+' }, { ...good, by: 'Alice Majuscule' },
    { ...good, by: 'jake.nyc' },                 // se faire passer pour un compte de démo
    { ...good, lang: 'xx' }, { ...good, ts: now + 3 * 864e5 }, { ...good, mt: 'text/html' },
    { ...good, mt: 'image/svg+xml' },            // une image SVG peut contenir du script
    { ...good, n: 2 },                           // le nombre de morceaux ne correspond pas à la taille
    { ...good, size: MAX_MEDIA + 1, n: chunksOf(MAX_MEDIA + 1) }, null, 'texte', [],
  ];
  for (const b of bad) assert.equal(cleanPost(b, opts), null, JSON.stringify(b)?.slice(0, 80));
});

test('les champs dangereux ou trop longs sont nettoyés', () => {
  const p = cleanPost({ ...good, color: 'red;background:url(x)', av: 'javascript:alert(1)', thumb: 'data:text/html,<script>', text: 'x'.repeat(5000), place: 'y'.repeat(500), speech: [[NaN, 'a'], [-1, 'b'], [1, ''], 'z', [3, 'ok']] }, opts);
  assert.equal(p.color, '#888888'); assert.equal(p.av, ''); assert.equal(p.thumb, '');
  assert.equal(p.text.length, 1000); assert.equal(p.place.length, 60);
  assert.deepEqual(p.speech, [[3, 'ok']]);
});

test('commentaires : valides gardés, vides ou piégés refusés', () => {
  const c = { v: 1, id: 'c1', post: 'p43', uid: 'u2', by: 'bob.t', name: 'Bob', lang: 'en-US', ts: now - 5, text: '  Great!  ' };
  assert.equal(cleanComment(c, opts).text, 'Great!');
  for (const b of [{ ...c, text: '   ' }, { ...c, post: '../x' }, { ...c, by: 'jake.nyc' }, { ...c, lang: '??' }, { ...c, v: 0 }])
    assert.equal(cleanComment(b, opts), null);
});

test('espace partagé : même nom = même clé, autre nom = rien de lisible', async () => {
  assert.equal(boardName(''), 'monde'); assert.equal(boardName('  Mes  Amis '), 'mes amis');
  const a = await boardKeys('monde'), b = await boardKeys('Monde'), c = await boardKeys('amis');
  assert.equal(a.prefix, b.prefix); assert.notEqual(a.prefix, c.prefix);
  assert.match(a.prefix, /^multichat\/v1\/[0-9a-f]{24}$/);
  const box = await sealRaw(a.key, new Uint8Array([1, 2, 3]));
  assert.deepEqual([...await unsealRaw(b.key, box)], [1, 2, 3]);
  assert.equal(await unsealRaw(c.key, box), null);
});

test('morceaux : 48 Ko chacun, au moins un', () => {
  assert.equal(chunksOf(1), 1); assert.equal(chunksOf(CHUNK), 1); assert.equal(chunksOf(CHUNK + 1), 2);
});

// faux relais : garde les messages « retenus » et les redonne aux nouveaux abonnés, comme un vrai
function fakeBus() {
  const kept = new Map(), subs = [];
  const client = { url: 'wss://fake.hivemq/mqtt', state: 'open' };
  return {
    clients: [client], kept,
    onMatch(f, fn) { const s = { f, fn }; subs.push(s); for (const [t, p] of kept) if (topicMatch(f, t)) queueMicrotask(() => fn(t, p, client.url)); return () => subs.splice(subs.indexOf(s), 1); },
    retain(t, p) { if (p.length) kept.set(t, p); else kept.delete(t); for (const s of [...subs]) if (topicMatch(s.f, t)) queueMicrotask(() => s.fn(t, p, client.url)); return true; },
  };
}
const tick = () => new Promise(r => setTimeout(r, 30));

test('publier, voir, aimer, commenter, effacer (relais simulé)', async () => {
  const bus = fakeBus(), meA = { id: 'uA', user: 'alice.t', name: 'Alice', color: '#111111' }, meB = { id: 'uB', user: 'bob.t', name: 'Bob', color: '#222222' };
  const ev = [];
  const A = await new Board(bus, { me: () => meA, validLang: () => true }).open('test');
  const B = await new Board(bus, { me: () => meB, validLang: () => true, onEvent: (k, x) => ev.push(k + ':' + (x.id || x)) }).open('test');
  const bytes = new Uint8Array(CHUNK * 2 + 5).map((_, i) => i % 256);
  assert.ok(await A.put({ id: 'm1', ts: Date.now(), lang: 'fr-FR', text: 'Salut', blob: new Blob([bytes], { type: 'image/jpeg' }) }));
  await tick();
  assert.ok(B.posts.has('m1')); assert.equal(B.posts.get('m1').n, 3);
  const got = new Uint8Array(await (await B.file('m1')).arrayBuffer());
  assert.deepEqual([...got], [...bytes]);
  await B.like('m1', true); await B.comment({ id: 'c1', post: 'm1', text: 'Top', lang: 'en-US', ts: Date.now() }); await tick();
  assert.equal(A.likeCount('m1'), 1); assert.equal(A.comments.get('m1').get('c1').text, 'Top');
  await B.like('m1', false); await tick();
  assert.equal(A.likeCount('m1'), 0);
  A.drop('m1', 3); await tick();
  assert.ok(!B.posts.has('m1')); assert.ok(ev.includes('gone:m1'));
  assert.equal([...bus.kept.keys()].filter(t => t.includes('/m1')).length, 0, 'plus rien de gardé sur le relais');
  // un message chiffré avec une autre clé est ignoré
  const other = await boardKeys('autre');
  bus.retain(B.prefix + '/m/m2', await seal(other.key, { ...good, id: 'm2' })); await tick();
  assert.ok(!B.posts.has('m2'));
});
