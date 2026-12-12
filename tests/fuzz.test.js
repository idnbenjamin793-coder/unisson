// Fuzz : des milliers d'entrées piégées (types faux, champs en trop, chaînes immenses, nombres bizarres, « __proto__ »…)
// envoyées à chaque filtre de ce qui arrive des relais. Aucun ne doit planter, ni laisser passer un champ invalide.
// Le tirage est fixé (graine) : un échec se rejoue à l'identique ; FUZZ_SEED=… pour en essayer d'autres.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPost, cleanStory, cleanComment, cleanProfile, cleanFan, cleanDmBody, cleanBackup, cleanMembers, canon, verifyRec, chunksOf, CHUNK, MAX_MEDIA } from '../js/board.js';
import { cleanMsg, unseal, unsealRaw, parseNet, shape } from '../js/net.js';
import { cleanBans } from '../js/admin.js';
import { cleanDoorMsg } from '../js/door.js';
import { cleanHall } from '../js/match.js';

const SEED = Number(process.env.FUZZ_SEED) || 0x5eed39;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(SEED);
const pick = l => l[Math.floor(R() * l.length)];
const int = n => Math.floor(R() * n);
const NASTY = ['', ' ', '<script>alert(1)</script>', 'javascript:alert(1)', '../../x', 'a/b', '+', '#', '\u0000', '‮', '😀'.repeat(50),
  'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html,<b>', 'image/svg+xml', 'text/html', '__proto__', 'constructor', 'prototype',
  'alice.t', 'Alice Majuscule', 'fr-FR', '#123456', 'red;background:url(x)', 'A'.repeat(43), 'x'.repeat(70000), '1e309', 'NaN'];
const NUMS = [0, -1, 1, 1.5, NaN, Infinity, -Infinity, 2 ** 53, -(2 ** 31), 1e300, 1.6e12, Date.now(), Date.now() + 9e9, CHUNK, CHUNK + 1, MAX_MEDIA + 1];
// Des clés piégées, comme les écrirait un message forgé : « toString » ou « valueOf » qui ne sont pas des fonctions
// (une conversion en texte planterait), « __proto__ » (polluer les objets de l'appli)…
const TRAPS = ['toString', 'valueOf', '__proto__', 'constructor', 'hasOwnProperty', 'toJSON', 'then', 'length'];
// pose un champ comme le ferait JSON.parse : une vraie propriété, même « __proto__ » (jamais le prototype)
const put = (o, k, v) => Array.isArray(o) && k === 'length' ? o : Object.defineProperty(o, k, { value: v, enumerable: true, configurable: true, writable: true });
function trap() {
  const o = {};
  for (const k of TRAPS) if (R() < 0.5) put(o, k, pick([1, 'x', null, { polluted: 1 }, [1]]));
  return o;
}
function val(d = 0) {
  const r = R();
  if (r < 0.22) return pick(NASTY);
  if (r < 0.4) return pick(NUMS);
  if (r < 0.46) return pick([true, false, null, undefined]);
  if (r < 0.54) return String.fromCharCode(...Array.from({ length: int(40) }, () => int(0xffff)));
  if (r < 0.62) return trap();
  if (d > 2) return pick(NASTY);
  if (r < 0.76) return Array.from({ length: int(6) }, () => val(d + 1));
  const o = {};
  for (let i = int(6); i--;) put(o, pick([...NASTY.slice(0, 22), ...TRAPS, 'v', 'id', 'uid', 'x', 'y', 'n', 'ts', 'by', 's']), val(d + 1));
  return o;
}
// une entrée valide, puis 1 à 4 champs changés, effacés ou ajoutés
function mutate(good) {
  const o = JSON.parse(JSON.stringify(good)), keys = Object.keys(o);
  for (let i = 1 + int(4); i--;) {
    const r = R(), k = pick(keys);
    if (r < 0.6) put(o, k, val()); else if (r < 0.8) delete o[k]; else put(o, pick([...NASTY, ...TRAPS]) || 'z', val());
    if (R() < 0.15 && o[k] && typeof o[k] === 'object') { const sub = o[k], sk = Object.keys(sub); if (sk.length) put(sub, pick(sk), val()); }
  }
  return o;
}
// ce qui arrive vraiment des relais : du JSON (jamais de fonction, de undefined ni de NaN ; « __proto__ » y est une clé)
const wire = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const N = 2500;
const ID = /^[\w-]{1,40}$/, USER = /^[a-z0-9._]{3,24}$/, HEXC = /^#[0-9a-f]{6}$/i, JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, PUBK = /^[A-Za-z0-9_-]{43}$/;
const okPub = p => p && PUBK.test(p.x) && PUBK.test(p.y) && Object.keys(p).length === 2;
const json = o => assert.doesNotThrow(() => JSON.stringify(o)); // sérialisable (pas de cycle, pas de fonction)
const only = (o, allowed, what) => { for (const k of Object.keys(o)) assert.ok(allowed.includes(k), `${what} : champ inattendu ${k}`); };
const opts = { validLang: l => typeof l === 'string' && /^[a-z]{2}-[A-Z]{2}$/.test(l), reserved: u => u === 'jake.nyc' };
const who = o => { assert.ok(HEXC.test(o.color)); assert.ok(o.av === '' || (JPEG.test(o.av) && o.av.length < 24000)); assert.ok(typeof o.name === 'string' && o.name.length <= 40 && o.name.trim()); };
const pub = { x: 'A'.repeat(43), y: 'B'.repeat(43) };
const now = Date.now();

function run(name, good, clean, check) {
  test('fuzz : ' + name, () => {
    let kept = 0;
    for (let i = 0; i < N; i++) {
      const input = wire(i % 5 === 0 ? val() : mutate(good)), shown = () => JSON.stringify(input)?.slice(0, 300);
      let out;
      try { out = clean(input); } catch (e) { assert.fail(`${name} plante (${e.message}) sur : ${shown()}`); }
      assert.equal(({}).polluted, undefined, 'prototype pollué');
      if (out == null) continue;
      kept++;
      try { json(out); check(out, input); } catch (e) { assert.fail(`${name} laisse passer : ${JSON.stringify(out)?.slice(0, 300)}\n  venu de : ${shown()}\n  (${e.message})`); }
    }
    assert.ok(kept > 0, 'au moins quelques entrées encore valides gardées');
    assert.ok(clean(wire(good)), 'l’entrée valide est gardée');
  });
}

const post = { v: 1, id: 'mabc', uid: 'u1', by: 'alice.t', name: 'Alice', color: '#123456', av: '', lang: 'fr-FR', ts: now - 1000, text: 'Salut', place: 'Paris', w: 10, h: 10, filter: 'f2', thumb: 'data:image/jpeg;base64,AAAA', mt: 'image/jpeg', n: 1, size: 100, speech: [[1, 'a']], hs: ['AAAAAAAAAAAAAAAAAAAAAA=='] };
run('publication', post, m => cleanPost(m, opts), o => {
  only(o, ['id', 'uid', 'by', 'lang', 'ts', 'mt', 'n', 'size', 'name', 'color', 'av', 'text', 'place', 'w', 'h', 'filter', 'thumb', 'speech', 'vf', 'emb', 'hs'], 'publication');
  assert.ok(ID.test(o.id) && ID.test(o.uid) && USER.test(o.by) && o.by !== 'jake.nyc');
  assert.ok(Number.isInteger(o.size) && o.size >= 1 && o.size <= MAX_MEDIA && o.n === chunksOf(o.size));
  assert.ok(!/svg|html/.test(o.mt)); assert.ok(o.text.length <= 1000 && o.place.length <= 60);
  assert.ok(o.thumb === '' || (JPEG.test(o.thumb) && o.thumb.length < 60000)); who(o);
  if (o.speech) for (const [s, t] of o.speech) assert.ok(Number.isFinite(s) && s >= 0 && s < 3600 && typeof t === 'string' && t.length <= 300);
  if (o.hs) assert.equal(o.hs.length, o.n);
});
const story = { v: 1, id: 'sabc', uid: 'u1', by: 'alice.t', name: 'Alice', color: '#123456', lang: 'fr-FR', ts: now - 1000, text: 'x', mt: 'video/mp4', n: 1, size: 100, dur: 5000, au: { mt: 'audio/mp4', n: 1, size: 50, ms: 1000 } };
run('story', story, m => cleanStory(m, opts), o => {
  only(o, ['id', 'uid', 'by', 'lang', 'ts', 'mt', 'n', 'size', 'name', 'color', 'av', 'text', 'w', 'h', 'dur', 'thumb', 'vf', 'hs', 'au'], 'story');
  assert.ok(ID.test(o.id) && USER.test(o.by) && o.text.length <= 250 && o.n === chunksOf(o.size)); who(o);
  if (o.au) { only(o.au, ['mt', 'n', 'size', 'ms', 'hs'], 'son'); assert.ok(/^audio\//.test(o.au.mt) && o.au.n === chunksOf(o.au.size)); }
});
const com = { v: 1, id: 'c1', post: 'p1', uid: 'u2', by: 'bob.t', name: 'Bob', lang: 'en-US', ts: now - 5, text: 'Great' };
run('commentaire', com, m => cleanComment(m, opts), o => {
  only(o, ['id', 'post', 'uid', 'by', 'lang', 'ts', 'text', 'name', 'color', 'av'], 'commentaire');
  assert.ok(ID.test(o.id) && ID.test(o.post) && USER.test(o.by) && o.text.trim() && o.text.length <= 500); who(o);
});
const prof = { v: 1, uid: 'u1', by: 'alice.t', name: 'Alice', color: '#123456', lang: 'fr-FR', ts: now - 5, pub, sk: pub };
run('fiche', prof, m => cleanProfile(m, opts), o => {
  only(o, ['uid', 'by', 'lang', 'ts', 'pub', 'sk', 'name', 'color', 'av', 'vf'], 'fiche');
  assert.ok(ID.test(o.uid) && USER.test(o.by) && okPub(o.pub) && (o.sk === undefined || okPub(o.sk))); who(o);
});
run('abonnement', { v: 1, uid: 'u1', by: 'alice.t', to: 'u2', ts: now - 5 }, m => cleanFan(m), o => {
  only(o, ['uid', 'by', 'to', 'ts'], 'abonnement'); assert.ok(ID.test(o.uid) && ID.test(o.to) && o.uid !== o.to);
});
const KINDS = ['text', 'sticker', 'voice', 'img', 'vid', 'call', 'callno', 'edit', 'del', 'grp', 'room', 'report'];
const bodies = [{ kind: 'text', text: 'Salut' }, { kind: 'img', mt: 'image/jpeg', n: 1, size: 10, w: 1, h: 1 }, { kind: 'call', code: 'abc123def' },
  { kind: 'grp', gid: 'gfamille1', key: 'A'.repeat(43) + '=', gname: 'F', members: [{ uid: 'u1', by: 'alice.t', name: 'A' }] },
  { kind: 'report', reason: 'spam', tu: 'bob.t', where: 'post', post: 'p1' }, { kind: 'room', code: 'abc123', key: 'a'.repeat(26) }];
for (const b of bodies) run('message privé ' + b.kind, b, cleanDmBody, o => {
  assert.ok(KINDS.includes(o.kind));
  only(o, ['kind', 'text', 'ref', 'code', 'video', 'gid', 'key', 'gname', 'members', 'reason', 'tu', 'where', 'tuid', 'post', 'sticker', 'emoji', 'dur', 're', 'w', 'h', 'mt', 'n', 'size'], 'message privé');
  if (o.text !== undefined) assert.ok(o.text.trim() && o.text.length <= 1000);
  if (o.mt !== undefined) assert.ok(!/svg|html/.test(o.mt) && o.n === chunksOf(o.size));
  if (o.members) assert.ok(o.members.length <= 32 && o.members.every(m => ID.test(m.uid) && USER.test(m.by)));
});
run('membres d’un groupe', [{ uid: 'u1', by: 'alice.t', name: 'A' }], l => cleanMembers(Array.isArray(l) ? l : [l]), l => {
  assert.ok(l.length >= 1 && l.length <= 32); for (const m of l) { only(m, ['uid', 'by', 'name'], 'membre'); assert.ok(ID.test(m.uid) && USER.test(m.by)); }
});
const backup = { v: 1, me: { id: 'u1', user: 'alice.t', lang: 'fr-FR', name: 'Alice' }, follows: { 'bob.t': true }, close: {}, groups: {}, rooms: {}, contacts: { 'bob.t': { uid: 'u2', pub } }, ts: now };
run('sauvegarde', backup, b => cleanBackup(b, 'u1', opts), o => {
  assert.equal(o.me.id, 'u1'); assert.ok(USER.test(o.me.user));
  for (const u of [...Object.keys(o.follows), ...Object.keys(o.close), ...Object.keys(o.contacts)]) assert.ok(USER.test(u));
  for (const c of Object.values(o.contacts)) assert.ok(ID.test(c.uid) && okPub(c.pub));
});
run('message de salon', { t: 'say', id: 'x1', from: 'u1', lang: 'fr-FR', text: 'Bonjour', name: 'A', user: 'alice.t' }, m => cleanMsg(m, opts.validLang), o => {
  assert.ok(typeof o.id === 'string' && o.id.length <= 40 && typeof o.from === 'string' && o.from.length <= 40);
  if (o.text !== undefined) assert.ok(o.text.length <= 1200);
  if (o.user !== undefined) assert.ok(/^[\w.-]*$/.test(o.user));
});
run('porte d’un salon', { t: 'knock', id: 'k1', uid: 'u1', user: 'alice.t' }, cleanDoorMsg, o => { assert.ok(['knock', 'ok', 'no'].includes(o.t) && ID.test(o.id)); });
run('hall de la Rencontre', { t: 'prop', id: 'h1', from: 'z' + 'a1'.repeat(12), lang: 'fr-FR', x: 0, ts: 1e12, to: 'z' + 'b2'.repeat(12), c: 'C'.repeat(72), k: 'K'.repeat(87), sk: 'S'.repeat(87), sig: 'G'.repeat(86) }, m => cleanHall(m, opts.validLang), o => {
  assert.ok(['seek', 'here', 'prop', 'ok'].includes(o.t)); assert.match(o.from, /^z[0-9a-f]{24}$/);
  if (o.c !== undefined) assert.match(o.c, /^[A-Za-z0-9_-]{40,200}$/); if (o.to !== undefined) assert.match(o.to, /^z[0-9a-f]{24}$/);
  assert.match(o.k, /^[A-Za-z0-9_-]{86,88}$/); assert.match(o.sig, /^[A-Za-z0-9_-]{85,88}$/); assert.ok(Number.isFinite(o.ts));
});
run('liste de l’équipe', { by: 'u1', ts: now, users: { u9: { u: 'bad.t', ts: now, why: '' } }, posts: { p1: { u: 'bad.t', ts: now } }, revoke: {} }, o => cleanBans(o, 'u1'), o => {
  assert.equal(o.by, 'u1'); for (const [k, v] of Object.entries(o.users)) assert.ok(ID.test(k) && USER.test(v.u));
  assert.ok(!Object.hasOwn(o.revoke, 'u1'), 'un administrateur ne se retire pas lui-même');
});

// le même objet, champs dans l'ordre inverse à tous les niveaux
const rev = v => Array.isArray(v) ? v.map(rev) : v && typeof v === 'object' ? Object.keys(v).reverse().reduce((o, k) => put(o, k, rev(v[k])), {}) : v;
test('fuzz : forme canonique et vérification de signature ne plantent jamais', async () => {
  for (let i = 0; i < 1500; i++) {
    const v = wire({ a: val(), b: val(), c: trap() });
    const c = canon(v);
    assert.equal(typeof c, 'string');
    assert.equal(canon(rev(v)), c, 'l’ordre des champs ne change rien');
  }
  for (let i = 0; i < 300; i++) assert.equal(await verifyRec(i % 3 ? pub : wire(val()), 't', wire({ a: val(), s: val() })), false);
});

test('fuzz : la lecture du réseau retire les clés piégées, à tous les niveaux', () => {
  const traps = v => v && typeof v === 'object' && (['__proto__', 'toString', 'valueOf'].some(k => Object.hasOwn(v, k)) || Object.values(v).some(traps));
  for (let i = 0; i < 2000; i++) {
    const text = JSON.stringify({ a: val(), b: trap(), c: [trap(), val()] });
    const o = parseNet(text);
    assert.ok(!traps(o), 'clé piégée restée : ' + text.slice(0, 200));
    assert.doesNotThrow(() => `${JSON.stringify(o)}${String(o.b)}${o.c.join()}`);
  }
  assert.equal(({}).polluted, undefined);
  // une forme attendue ne lit que du texte
  const ID = shape(/^[\w-]{1,40}$/);
  for (const x of [JSON.parse('{"toString":1,"valueOf":1}'), [JSON.parse('{"toString":null}')], ['abc'], 12, null, undefined]) assert.equal(ID.test(x), false);
  assert.equal(ID.test('abc'), true);
  assert.equal('a-b'.replace(ID, 'x'), 'x'); // reste une vraie expression régulière
});

test('fuzz : déchiffrer n’importe quoi donne « rien », jamais une erreur', async () => {
  const key = await crypto.subtle.importKey('raw', new Uint8Array(32).fill(3), 'AES-GCM', false, ['encrypt', 'decrypt']);
  for (let i = 0; i < 400; i++) {
    const bytes = new Uint8Array(int(200)).map(() => int(256));
    assert.equal(await unseal(key, bytes), null); assert.equal(await unsealRaw(key, bytes), null);
  }
});
