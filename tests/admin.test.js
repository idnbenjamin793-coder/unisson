// L'équipe : seule une liste signée par un administrateur reconnu est acceptée ; retrait des droits ; signalements.
import test from 'node:test';
import assert from 'node:assert/strict';
import { adminCode, parseAdminCode, signBans, verifyBans, mergeBans, isBanned, cleanBans, emptyBans, ADMINS, ADMIN_CANDIDATES } from '../js/admin.js';
import { seedKeys, newSeed } from '../js/seed.js';
import { cleanDmBody } from '../js/board.js';

async function mkAdmin(user) { const k = await seedKeys(newSeed()); return { k, a: parseAdminCode(adminCode(user, k)) }; }
const list = (by, extra = {}) => ({ ...emptyBans(by), ts: Date.now(), ...extra });

test('le code d’administrateur : seulement des clés publiques, relu à l’identique', async () => {
  const { k, a } = await mkAdmin('lavithegote');
  assert.equal(a.user, 'lavithegote'); assert.equal(a.uid, k.uid); assert.deepEqual(a.sig, k.sig.pub); assert.deepEqual(a.dh, k.dh.pub);
  assert.ok(!/"d"/.test(adminCode('x.y', k)));
  assert.equal(parseAdminCode('unisson-admin:x'), null); assert.equal(parseAdminCode('autre:' + adminCode('abc', k).split(':').slice(1).join(':')), null);
  assert.deepEqual(ADMIN_CANDIDATES, ['lavithegote']); assert.ok(Array.isArray(ADMINS));
});

test('une liste signée par l’administrateur est acceptée ; modifiée, ou signée par un autre : refusée', async () => {
  const A = await mkAdmin('ana.adm'), X = await mkAdmin('pirate.x');
  const data = list(A.a.uid, { users: { u9: { u: 'spam.bot', ts: 1, why: 'spam' } }, posts: { p1: { u: 'spam.bot', ts: 1 } } });
  const s = await signBans(A.k.sig.priv, data);
  const ok = await verifyBans(A.a, s);
  assert.equal(ok.users.u9.u, 'spam.bot'); assert.ok(ok.posts.p1);
  assert.equal(await verifyBans(A.a, { ...s, d: s.d.replace('spam.bot', 'innocent') }), null, 'modifiée après signature');
  assert.equal(await verifyBans(A.a, await signBans(X.k.sig.priv, data)), null, 'signée par quelqu’un d’autre');
  assert.equal(await verifyBans(X.a, await signBans(X.k.sig.priv, data)), null, 'liste au nom d’un autre administrateur');
  assert.equal(await verifyBans(A.a, { d: s.d, sig: 'AAAA' }), null);
});

test('fusion : les listes des administrateurs reconnus seulement ; retrait des droits', async () => {
  const A = await mkAdmin('ana.adm'), B = await mkAdmin('ben.adm'), admins = [A.a, B.a];
  const lists = new Map([
    [A.a.uid, cleanBans(list(A.a.uid, { users: { u1: { u: 'bad.one', ts: 1 } } }), A.a.uid)],
    [B.a.uid, cleanBans(list(B.a.uid, { posts: { p7: { u: 'x.y', ts: 1 } } }), B.a.uid)],
    ['inconnu', cleanBans(list('inconnu', { users: { u2: { u: 'victime', ts: 1 } } }), 'inconnu')],
  ]);
  let m = mergeBans(lists, admins);
  assert.ok(isBanned(m, 'u1')); assert.ok(isBanned(m, null, 'bad.one')); assert.ok(isBanned(m, null, null, 'p7'));
  assert.ok(!isBanned(m, 'u2'), 'liste d’un inconnu : ignorée');
  // le téléphone de B est volé : A lui retire ses droits → la liste de B ne compte plus
  lists.set(A.a.uid, cleanBans(list(A.a.uid, { users: { u1: { u: 'bad.one', ts: 1 } }, revoke: { [B.a.uid]: Date.now() } }), A.a.uid));
  m = mergeBans(lists, admins);
  assert.ok(m.revoked.has(B.a.uid)); assert.ok(!isBanned(m, null, null, 'p7')); assert.ok(isBanned(m, 'u1'));
  // on ne se retire pas ses propres droits
  assert.deepEqual(cleanBans(list(A.a.uid, { revoke: { [A.a.uid]: 1 } }), A.a.uid).revoke, {});
});

test('un signalement : seuls des champs connus passent', () => {
  assert.deepEqual(cleanDmBody({ kind: 'report', reason: 'spam', tu: 'bad.one', tuid: 'u1', post: 'p7', where: 'post', text: 'pub en boucle', extra: 'x' }),
    { kind: 'report', text: 'pub en boucle', reason: 'spam', tu: 'bad.one', where: 'post', tuid: 'u1', post: 'p7' });
  assert.equal(cleanDmBody({ kind: 'report', reason: 'je-veux', tu: 'bad.one' }), null);
  assert.equal(cleanDmBody({ kind: 'report', reason: 'spam', tu: 'B A D' }), null);
  assert.equal(cleanDmBody({ kind: 'report', reason: 'hate', tu: 'bad.one', where: 'ailleurs' }).where, 'profile');
});
