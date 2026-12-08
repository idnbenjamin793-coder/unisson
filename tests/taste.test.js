// Le fil « pour toi » : popularité au début, puis ce que j'aime, ce que je regarde, ce qu'aiment mes proches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIM, W, decodeEmb, encodeEmb, unit, dot, mean, topicsOf, newTaste, learn, trust, rank, dwell } from '../js/taste.js';
import { TOPICS, DEMO_EMB } from '../js/topics.js';

// des empreintes de test : un « sujet » = une direction, plus un peu de bruit
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const axis = k => { const v = new Float32Array(DIM); v[k] = 1; return v; };
const near = (k, noise = 0.15) => unit(axis(k).map(x => x + (rnd() - 0.5) * noise));
const NOW = Date.UTC(2026, 11, 8, 12);
function ctxOf(posts, { taste = newTaste(), friends = () => 0, followed = () => false, seen = () => 0 } = {}) {
  const E = new Map(posts.map(p => [p, p.e]));
  return { taste, now: NOW, emb: p => E.get(p) || null, likes: p => p.likes, friends, followed, mine: p => !!p.mine, seen, rand: () => 0.5, topic: p => p.topic };
}
const mk = (id, k, likes, extra = {}) => ({ id, by: 'u' + id, ts: NOW - 3 * 3600e3, likes, e: near(k), topic: 't' + k, ...extra });

test('empreinte : aller-retour en base64, refus de ce qui n’en est pas une', () => {
  const v = near(3), s = encodeEmb(v);
  assert.equal(s.length, 684);
  assert.ok(dot(decodeEmb(s), v) > 0.999);
  for (const bad of ['', 'abc', 'A'.repeat(684), 'A'.repeat(683) + '!', 123, null, 'A'.repeat(2000)]) assert.equal(decodeEmb(bad), null, String(bad).slice(0, 20));
});

test('un nouvel arrivant voit d’abord ce qui est populaire', () => {
  const posts = [mk('a', 1, 3), mk('b', 2, 900), mk('c', 3, 40), mk('d', 4, 5000)];
  const { list } = rank(posts, ctxOf(posts));
  assert.deepEqual(list.map(p => p.id), ['d', 'b', 'c', 'a']);
  assert.equal(trust(newTaste()), 0);
});

test('ce que je regarde longtemps et ce que j’aime remontent, même moins populaire', () => {
  const posts = [mk('cuisine1', 1, 20), mk('sport1', 2, 800), mk('cuisine2', 1, 15), mk('sport2', 2, 700), mk('chat', 3, 600)];
  const t = newTaste();
  for (let i = 0; i < 6; i++) learn(t, near(1), W.like);      // j'aime des vidéos de cuisine
  for (let i = 0; i < 4; i++) learn(t, near(1), W.full);      // et je les regarde jusqu'au bout
  for (let i = 0; i < 3; i++) learn(t, near(2), W.skip);      // je passe le sport tout de suite
  const { list } = rank(posts, ctxOf(posts, { taste: t }));
  assert.deepEqual(list.slice(0, 2).map(p => p.id).sort(), ['cuisine1', 'cuisine2']);
  assert.ok(list.indexOf(posts[1]) > 1 && list.indexOf(posts[3]) > 1, 'le sport descend : ' + list.map(p => p.id));
});

test('mon propre « j’aime » compte plus que celui d’une personne que j’apprécie', () => {
  assert.ok(W.like > W.friend);
  // j'ai aimé du voyage (×3) ; une amie a aimé de la musique (×1) : à popularité égale, le voyage passe devant
  const posts = [mk('voyage', 5, 100), mk('musique', 6, 100), mk('amie', 6, 100), mk('autre', 7, 100)];
  const t = newTaste(); for (let i = 0; i < 8; i++) learn(t, near(5), W.like);
  const ctx = ctxOf(posts, { taste: t, friends: p => p.id === 'amie' ? 1 : 0 });
  const { list, why } = rank(posts, ctx);
  assert.equal(list[0].id, 'voyage');
  assert.ok(list.indexOf(posts[1]) < list.indexOf(posts[3]), 'la musique, aimée par une amie, passe devant le reste');
  assert.ok(why.get(posts[2]).parts.friends > 0);
});

test('aimée par des proches, compte suivi, nouveauté : un coup de pouce ; déjà vue : descend', () => {
  const posts = [mk('a', 1, 100), mk('b', 1, 100), mk('c', 1, 100), mk('d', 1, 100, { ts: NOW - 600e3 })];
  const ctx = ctxOf(posts, { friends: p => p.id === 'a' ? 2 : 0, followed: p => p.id === 'b', seen: p => p.id === 'c' ? 9000 : 0 });
  const { why } = rank(posts, ctx), s = id => why.get(posts.find(p => p.id === id)).total;
  assert.ok(s('a') > s('c') && s('b') > s('c') && s('d') > s('c'));
});

test('mes publications toutes fraîches restent en haut ; pas deux fois de suite le même auteur', () => {
  const posts = [mk('x1', 1, 999, { by: 'jo' }), mk('x2', 1, 998, { by: 'jo' }), mk('y', 2, 500), mk('moi', 3, 0, { mine: true, ts: NOW - 60e3 })];
  const { list } = rank(posts, ctxOf(posts));
  assert.equal(list[0].id, 'moi');
  assert.deepEqual(list.slice(1).map(p => p.id), ['x1', 'y', 'x2']);
});

test('temps passé : passé vite = un peu moins, regardé = plus, jusqu’au bout = encore plus', () => {
  assert.equal(dwell(400, 10000), W.skip);
  assert.equal(dwell(3000, 10000), 0);
  assert.equal(dwell(6000, 10000), W.watch);
  assert.equal(dwell(9800, 10000), W.full);
  assert.ok(dwell(3000, 0) > 0); // une photo regardée 3 s
});

test('les sujets des publications de démo (vrai modèle CLIP) ont du sens', () => {
  const T = TOPICS.map(([k, s]) => [k, decodeEmb(s)]);
  assert.ok(T.every(([, e]) => e), 'chaque sujet a une empreinte');
  const top = id => topicsOf(decodeEmb(DEMO_EMB[id]), T)[0].k;
  assert.equal(top('p43'), 'city');     // le pont de Brooklyn la nuit
  assert.equal(top('p82'), 'flowers');  // les cerisiers en fleur
  assert.equal(top('p158'), 'music');   // le concert
  assert.equal(top('p42'), 'coffee');
  const t = topicsOf(decodeEmb(DEMO_EMB.p158), T);
  assert.ok(Math.abs(t.reduce((s, x) => s + x.p, 0) - 1) < 1 && t.length <= 3);
  assert.ok(dot(mean([decodeEmb(DEMO_EMB.p43), decodeEmb(DEMO_EMB.p43)]), decodeEmb(DEMO_EMB.p43)) > 0.999);
});

test('sondage de la première semaine : « oui » fait remonter ce style, « non » fait descendre son sujet', () => {
  const posts = [mk('cuisine', 1, 100), mk('cuisine2', 1, 100), mk('sport', 2, 100), mk('sport2', 2, 100), mk('chat', 3, 100)];
  assert.equal(W.poll, 2); assert.ok(W.poll < W.like);
  const base = ctxOf(posts);
  // aucun vote : la popularité (égale ici) décide
  const yes = rank(posts, { ...base, votes: [{ e: near(1), w: W.poll, t: 't1' }] });
  assert.deepEqual(yes.list.slice(0, 2).map(p => p.id).sort(), ['cuisine', 'cuisine2']);
  const no = rank(posts, { ...base, votes: [{ e: near(2), w: -W.poll, t: 't2' }] });
  assert.deepEqual(no.list.slice(-2).map(p => p.id).sort(), ['sport', 'sport2'], 'le sport, refusé, part en bas : ' + no.list.map(p => p.id));
  assert.ok(no.why.get(posts[2]).parts.poll < 0);
  // les votes comptent dans la confiance en mon goût
  assert.ok(trust(newTaste(), [{ w: 2 }, { w: -2 }]) > trust(newTaste()));
});
