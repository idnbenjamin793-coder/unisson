// L'espace partagé : sujets à jokers, validation de ce qui arrive (ça vient d'inconnus), clés, morceaux.
import test from 'node:test';
import assert from 'node:assert/strict';
import { topicMatch, seal, unseal, unsealRaw, sealRaw } from '../js/net.js';
import { cleanPost, cleanComment, cleanProfile, cleanPinned, MAX_PINNED, cleanOpts, cleanPicks, MAX_OPTS, cleanDmBody, cleanStory, STORY_MS, dhKeys, boardKeys, boardName, chunksOf, CHUNK, MAX_MEDIA, Board, newStoryKey, mayOp, holdOp, takeOp, OPS_MAX, cleanBackup } from '../js/board.js';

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
    publish(t, p) { for (const s of [...subs]) if (topicMatch(s.f, t)) queueMicrotask(() => s.fn(t, p, client.url)); return true; }, // pas retenu
  };
}
const tick = () => new Promise(r => setTimeout(r, 30));
// les sujets gardés sur le relais (filtre) qui ne contiennent qu'un effacement signé { del: 1, s }
async function tombs(bus, key, f) {
  const out = [];
  for (const [t, p] of bus.kept) if (t.includes(f)) { const o = await unseal(key, p); if (o?.del === 1 && typeof o.s === 'string') out.push(t.replace(/^multichat\/v1\/[0-9a-f]{24}/, '')); }
  return out.sort();
}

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
  await A.drop('m1', 3);
  for (let i = 0; i < 40 && B.posts.has('m1'); i++) await tick(); // l'effacement signé est vérifié chez B : parfois plus de 30 ms
  assert.ok(!B.posts.has('m1')); assert.ok(ev.includes('gone:m1'));
  // depuis la v39 : plus aucun morceau ; à la place de la publication, de son commentaire et du « j'aime », un effacement signé
  assert.equal([...bus.kept.keys()].filter(t => t.includes('/d/m1/')).length, 0, 'les morceaux sont vidés');
  assert.deepEqual(await tombs(bus, B.key, '/m1'), ['/c/m1/c1', '/l/m1/uB', '/m/m1'], 'il ne reste que des effacements signés');
  // un message chiffré avec une autre clé est ignoré
  const other = await boardKeys('autre');
  bus.retain(B.prefix + '/m/m2', await seal(other.key, { ...good, id: 'm2' })); await tick();
  assert.ok(!B.posts.has('m2'));
});

/* ---------- Stories : 24 heures, « vu par » ---------- */
test('une story : valide gardée, trop vieille ou piégée refusée', () => {
  const st = { v: 1, id: 'sab12', uid: 'u1', by: 'alice.t', name: 'Alice', color: '#123456', lang: 'fr-FR', ts: now - 3600e3, text: ' Au soleil ', mt: 'video/mp4', n: 1, size: 900, w: 720, h: 1280, dur: 8000, thumb: 'data:image/jpeg;base64,AAAA' };
  const o = cleanStory(st, opts);
  assert.equal(o.text, 'Au soleil'); assert.equal(o.dur, 8000); assert.equal(o.h, 1280);
  assert.equal(cleanStory({ ...st, mt: 'image/jpeg' }, opts).dur, 0, 'une photo n’a pas de durée');
  for (const b of [{ ...st, ts: now - STORY_MS - 1 }, { ...st, by: 'jake.nyc' }, { ...st, mt: 'text/html' }, { ...st, n: 2 }, { ...st, id: 'a/b' }, { ...st, v: 2 }, null])
    assert.equal(cleanStory(b, opts), null, JSON.stringify(b)?.slice(0, 70));
});

test('story publiée : les autres la voient et la regardent, je sais qui l’a vue, puis elle s’efface', async () => {
  const bus = fakeBus(), evA = [], evB = [];
  const A = await new Board(bus, { me: () => ({ id: 'uA', user: 'alice.t', name: 'Alice', color: '#111111' }), validLang: () => true, store: mem(), onEvent: (k, ...x) => evA.push([k, ...x]) }).open('st');
  const B = await new Board(bus, { me: () => ({ id: 'uB', user: 'bob.t', name: 'Bob', color: '#222222' }), validLang: () => true, store: mem(), onEvent: (k, x) => evB.push([k, x]) }).open('st');
  const bytes = new Uint8Array(CHUNK + 7).map((_, i) => (i * 7) % 256);
  assert.ok(await A.putStory({ id: 's1', ts: Date.now(), lang: 'fr-FR', text: 'Coucou', w: 720, h: 1280, blob: new Blob([bytes], { type: 'image/jpeg' }) }));
  await tick();
  assert.ok(B.stories.has('s1')); assert.ok(!A.stories.has('s1'), 'ma propre story n’arrive pas comme celle d’un autre');
  assert.equal(evB.find(e => e[0] === 'story')[1].text, 'Coucou');
  assert.ok(!B.posts.has('s1'), 'une story n’est pas une publication');
  assert.deepEqual([...new Uint8Array(await (await B.file('s1')).arrayBuffer())], [...bytes]);
  assert.ok(await B.view('s1')); await tick();
  assert.equal(A.views.get('s1').get('uB').by, 'bob.t');
  assert.ok(evA.some(e => e[0] === 'view' && e[1] === 's1'));
  await A.dropStory('s1', 2);
  for (let i = 0; i < 40 && B.stories.has('s1'); i++) await tick(); // l'effacement signé est vérifié chez B : parfois plus de 30 ms
  assert.ok(!B.stories.has('s1')); assert.ok(evB.some(e => e[0] === 'storygone' && e[1] === 's1'));
  assert.deepEqual([...bus.kept.keys()].filter(t => t.includes('/s1')).map(t => t.slice(A.prefix.length)), ['/s/s1'], 'plus rien : morceaux et vues vidés');
  assert.deepEqual(await tombs(bus, B.key, '/s1'), ['/s/s1'], 'à la place de la story : son effacement signé');
});

test('story « amis proches » : seul le compte choisi l’ouvre, les autres ne voient rien', async () => {
  const bus = fakeBus(), evA = [], evC = [];
  const mk = (id, user, ev = []) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem(), onEvent: (k, ...x) => ev.push([k, ...x]) }).open('cf');
  const A = await mk('uA', 'alice.t', evA), B = await mk('uB', 'bob.t'), C = await mk('uC', 'carl.t', evC);
  await tick();
  const bytes = new Uint8Array(CHUNK + 3).map((_, i) => (i * 5) % 256);
  assert.ok(await A.putStory({ id: 'sc1', ts: Date.now(), lang: 'fr-FR', text: 'Rien que pour toi', ck: newStoryKey(), to: [{ uid: 'uB', pub: B.dh.pub }], blob: new Blob([bytes], { type: 'image/jpeg' }) }));
  await tick(); await tick();
  assert.ok(B.stories.has('sc1')); assert.ok(B.stories.get('sc1').cf); assert.equal(B.stories.get('sc1').text, 'Rien que pour toi');
  assert.deepEqual([...new Uint8Array(await (await B.file('sc1')).arrayBuffer())], [...bytes]);
  assert.ok(!C.stories.has('sc1'), 'pas dans la liste : rien'); assert.ok(!evC.some(e => e[0] === 'story'));
  // même avec la clé de l'espace partagé, ni le texte ni les morceaux ne s'ouvrent
  const k = (await boardKeys('cf')).key;
  assert.equal(JSON.stringify(await unseal(k, bus.kept.get(A.prefix + '/s/sc1'))).includes('Rien que pour toi'), false);
  assert.equal(await unsealRaw(k, bus.kept.get(A.prefix + '/d/sc1/0')), null);
  assert.ok(await B.view('sc1')); assert.ok(!await C.view('sc1')); await tick();
  assert.equal(A.views.get('sc1').get('uB').by, 'bob.t');
  // quelqu'un qui se fait passer pour Alice : sa clé ne s'ouvre pas
  const fake = await seal(k, { v: 1, cf: 1, id: 'sc2', from: 'uA', keys: { uB: 'AAAA'.repeat(20) }, box: 'AAAA' });
  bus.retain(A.prefix + '/s/sc2', fake); await tick();
  assert.ok(!B.stories.has('sc2'));
  await A.dropStory('sc1', 2);
  for (let i = 0; i < 40 && B.stories.has('sc1'); i++) await tick();
  assert.ok(!B.stories.has('sc1'));
});

test('story : « j’aime » et commentaires ; ceux d’une story « amis proches » restent entre amis proches', async () => {
  const bus = fakeBus();
  const mk = id => new Board(bus, { me: () => ({ id, user: id.slice(1).toLowerCase() + '.t', name: id, color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem() }).open('likes');
  const A = await mk('uAli'), B = await mk('uBob'), C = await mk('uCar');
  await tick();
  const blob = new Blob([new Uint8Array(100)], { type: 'image/jpeg' });
  assert.ok(await A.putStory({ id: 'cf1', ts: Date.now(), lang: 'fr-FR', ck: newStoryKey(), to: [{ uid: 'uBob', pub: B.dh.pub }], blob }));
  await tick(); await tick();
  B.watchStory('cf1'); C.watchStory('cf1');
  assert.ok(await B.storyLike('cf1', true)); await B.storyComment({ id: 'q1', story: 'cf1', text: 'Trop bien', lang: 'fr-FR', ts: Date.now() }); await tick();
  assert.equal(A.stLikes.get('cf1').get('uBob').by, 'bob.t', 'l’auteur voit le « j’aime »');
  assert.equal(A.stComs.get('cf1').get('q1').text, 'Trop bien', 'l’auteur voit le commentaire');
  assert.ok(!C.stComs.get('cf1')?.size, 'pas dans la liste : le commentaire ne se lit pas');
  await B.storyLike('cf1', false); await tick();
  assert.ok(!A.stLikes.get('cf1')?.has('uBob'), '« je n’aime plus »');
  await A.storyUncomment('cf1', 'q1'); await tick();
  assert.ok(!B.stComs.get('cf1')?.has('q1'), 'l’auteur de la story efface un commentaire : parti chez tous');
  await A.dropStory('cf1', 1); await tick();
  assert.deepEqual([...bus.kept.keys()].filter(t => t.includes('/cf1')).map(t => t.slice(A.prefix.length)).sort(), ['/k/cf1/uBob', '/q/cf1/q1', '/s/cf1'], 'plus de morceaux : seulement des effacements');
});

/* ---------- Fiches des comptes et messages privés ---------- */
test('épinglées (v62) : 3 identifiants au plus, sans double ni piège, gardés dans la fiche', () => {
  assert.equal(MAX_PINNED, 3);
  assert.deepEqual(cleanPinned(['a1', 'a1', 'b/2', 7, null, 'c3', 'd4', 'e5']), ['a1', 'c3', 'd4']);
  assert.deepEqual(cleanPinned('a1'), []); assert.deepEqual(cleanPinned({ 0: 'a1' }), []); assert.deepEqual(cleanPinned(['x'.repeat(41)]), []);
  const f = { v: 1, uid: 'u1', by: 'alice.t', name: 'Alice', color: '#123456', lang: 'fr-FR', ts: Date.now() - 5, pub: { x: 'A'.repeat(43), y: 'B'.repeat(43) } };
  assert.deepEqual(cleanProfile({ ...f, pinned: ['p1', 'p2', 'p3', 'p4'] }).pinned, ['p1', 'p2', 'p3']);
  assert.equal(cleanProfile({ ...f, pinned: ['<img>'] }).pinned, undefined);
  assert.equal(cleanProfile(f).pinned, undefined);
});
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const pub = { x: 'A'.repeat(43), y: 'B'.repeat(43) };

test('fiche d’un compte : valide gardée, piégée refusée', () => {
  const f = { v: 1, uid: 'u1', by: 'alice.t', name: 'Alice', color: '#123456', lang: 'fr-FR', ts: now - 5, pub, vf: { f0: 210, sr: 4.4 } };
  const p = cleanProfile(f, opts);
  assert.equal(p.by, 'alice.t'); assert.deepEqual(p.pub, pub); assert.deepEqual(p.vf, { f0: 210, sr: 4.4 });
  for (const b of [{ ...f, pub: { x: 'court', y: pub.y } }, { ...f, pub: null }, { ...f, by: 'jake.nyc' }, { ...f, uid: 'a/b' }, { ...f, lang: 'xx' }, { ...f, v: 2 }])
    assert.equal(cleanProfile(b, opts), null, JSON.stringify(b).slice(0, 60));
});

test('contenu d’un message privé : texte, sticker, vocal, photo ; le reste refusé', () => {
  assert.deepEqual(cleanDmBody({ text: '  Salut  ' }), { kind: 'text', text: 'Salut' });
  assert.equal(cleanDmBody({ kind: 'sticker', sticker: 'hug' }).sticker, 'hug');
  const voice = cleanDmBody({ kind: 'voice', text: 'coucou', dur: 3000, mt: 'audio/webm;codecs=opus', n: 1, size: 900 });
  assert.equal(voice.n, 1); assert.equal(voice.dur, 3000);
  assert.equal(cleanDmBody({ kind: 'voice', text: 'lu par la voix', dur: 2000 }).mt, undefined, 'vocal sans son : lu à voix haute');
  for (const b of [null, { text: '   ' }, { kind: 'html', text: 'x' }, { kind: 'img', mt: 'image/svg+xml', n: 1, size: 10 }, { kind: 'img' },
    { kind: 'img', mt: 'image/jpeg', n: 2, size: 10 }, { kind: 'voice', mt: 'image/jpeg', n: 1, size: 10 }, { kind: 'sticker', sticker: '<b>' }])
    assert.equal(cleanDmBody(b), null, JSON.stringify(b));
});

test('messages privés : seuls les deux comptes les lisent, un faux expéditeur est ignoré', async () => {
  const bus = fakeBus(), ev = { A: [], B: [], C: [] }, sentA = [];
  const mk = (id, user, name, lang, k, mine) => new Board(bus, { me: () => ({ id, user, name, color: '#111111', lang }), validLang: () => true, store: mem(), mine, onEvent: (e, x) => ev[k].push([e, x]) }).open('prive');
  const A = await mk('uA', 'alice.t', 'Alice', 'fr-FR', 'A', { dms: async () => sentA });
  const B = await mk('uB', 'bob.t', 'Bob', 'en-US', 'B');
  const C = await mk('uC', 'carol.t', 'Carol', 'es-ES', 'C');
  await tick();
  assert.ok(A.people.has('uB') && B.people.has('uA') && C.people.has('uA'), 'chacun voit la fiche des autres');
  assert.equal(B.people.get('uA').lang, 'fr-FR');
  const toB = { uid: 'uB', pub: A.people.get('uB').pub };
  const m1 = { id: 'x1', ts: Date.now(), text: 'Salut Bob', lang: 'fr-FR', to: toB };
  assert.ok(await A.dm(toB, m1)); sentA.push(m1);
  await tick();
  const dmsOf = k => ev[k].filter(([e]) => e === 'dm').map(([, x]) => x);
  assert.equal(dmsOf('B').length, 1);
  assert.deepEqual([dmsOf('B')[0].text, dmsOf('B')[0].by, dmsOf('B')[0].lang, dmsOf('B')[0].kind], ['Salut Bob', 'alice.t', 'fr-FR', 'text']);
  assert.equal(dmsOf('C').length, 0, 'Carol ne reçoit rien');
  // Carol lit le message sur le relais : sans la clé de Bob ou d'Alice, le contenu reste illisible
  const head = await unseal(C.key, bus.kept.get([...bus.kept.keys()].find(t => t.endsWith('/x/uB/uA/x1'))));
  const box = Uint8Array.from(atob(head.box), ch => ch.charCodeAt(0));
  assert.equal(await unsealRaw(await C._pair('uA', C.people.get('uA').pub), box), null);
  // Carol se fait passer pour Alice : Bob l'ignore (la clé commune Alice-Bob ne s'ouvre pas)
  const kCB = await C._pair('uB', C.people.get('uB').pub);
  const fake = await sealRaw(kCB, new TextEncoder().encode(JSON.stringify({ kind: 'text', text: 'Je suis Alice' })));
  bus.retain(`${B.prefix}/x/uB/uA/x9`, await seal(B.key, { v: 1, id: 'x9', from: 'uA', to: 'uB', lang: 'fr-FR', ts: Date.now(), box: btoa(String.fromCharCode(...fake)) }));
  await tick();
  assert.ok(!dmsOf('B').some(m => m.id === 'x9'), 'faux message ignoré');
  // un message vocal avec son : rassemblé chez Bob
  const bytes = new Uint8Array(CHUNK + 300).map((_, i) => (i * 7) % 256);
  assert.ok(await A.dm(toB, { id: 'x2', ts: Date.now(), kind: 'voice', dur: 2500, text: 'coucou', blob: new Blob([bytes], { type: 'audio/webm;codecs=opus' }) }));
  await tick();
  const v = dmsOf('B').find(m => m.id === 'x2');
  assert.equal(v.kind, 'voice'); assert.equal(v.n, 2);
  assert.deepEqual([...new Uint8Array(await (await B.dmFile(v)).arrayBuffer())], [...bytes]);
  // quelqu'un publie une autre clé pour Alice : Bob garde la première (sinon il écrirait à l'imposteur)
  const other = await dhKeys(mem());
  bus.retain(`${B.prefix}/p/uA`, await seal(B.key, { v: 1, uid: 'uA', by: 'alice.t', name: 'Mallory', lang: 'fr-FR', ts: Date.now() + 5000, pub: other.pub }));
  await tick();
  assert.equal(B.people.get('uA').name, 'Alice');
  // … et Alice voit que sa fiche n'est plus la sienne : elle la republie
  const url = bus.clients[0].url;
  assert.ok(!A._has('p:uA', url));
  await A._heal(url); await tick();
  assert.equal(B.people.get('uA').name, 'Alice'); assert.ok(A._has('p:uA', url));
  // le relais oublie le message d'Alice : elle le republie à la connexion suivante
  bus.kept.delete([...bus.kept.keys()].find(t => t.endsWith('/x/uB/uA/x1'))); A.where.get('x:x1')?.clear();
  await A._heal(url); await tick();
  assert.ok([...bus.kept.keys()].some(t => t.endsWith('/x/uB/uA/x1')), 'message republié');
});

test('« … écrit » : seul le destinataire le voit, rien n’est retenu, un faux est ignoré', async () => {
  const bus = fakeBus(), ev = { A: [], B: [], C: [] };
  const mk = (id, user, lang, k) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang }), validLang: () => true, store: mem(), onEvent: (e, ...x) => ev[k].push([e, ...x]) }).open('ecrit');
  const A = await mk('uA', 'alice.t', 'fr-FR', 'A'), B = await mk('uB', 'bob.t', 'en-US', 'B'), C = await mk('uC', 'carol.t', 'es-ES', 'C');
  await tick();
  const n0 = bus.kept.size;
  assert.ok(await A.typing({ uid: 'uB', pub: A.people.get('uB').pub }, true));
  await tick();
  const typ = k => ev[k].filter(([e]) => e === 'typing').map(([, from, on]) => [from, on]);
  assert.deepEqual(typ('B'), [['uA', true]]);
  assert.deepEqual(typ('C'), [], 'Carol ne voit rien');
  assert.equal(bus.kept.size, n0, 'rien n’est gardé sur le relais');
  await A.typing({ uid: 'uB', pub: A.people.get('uB').pub }, false); await tick();
  assert.deepEqual(typ('B').at(-1), ['uA', false]);
  // Carol se fait passer pour Alice : ignoré
  const k = await C._pair('uB', C.people.get('uB').pub);
  const box = btoa(String.fromCharCode(...await sealRaw(k, new TextEncoder().encode(JSON.stringify({ on: true, ts: Date.now() })))));
  bus.publish(`${B.prefix}/t/uB/uA`, await seal(B.key, { v: 1, from: 'uA', to: 'uB', box })); await tick();
  assert.equal(typ('B').length, 2, 'faux signal ignoré');
});

test('appel, correction, effacement, invitation de groupe : validés ; le reste refusé', () => {
  assert.deepEqual(cleanDmBody({ kind: 'call', code: 'abc123def' }), { kind: 'call', code: 'abc123def', video: true });
  assert.deepEqual(cleanDmBody({ kind: 'call', code: 'abc123def', video: false }), { kind: 'call', code: 'abc123def', video: false });
  assert.equal(cleanDmBody({ kind: 'call', code: 'AB-<script>' }), null);
  assert.deepEqual(cleanDmBody({ kind: 'edit', ref: 'x123', text: ' Corrigé ' }), { kind: 'edit', text: 'Corrigé', ref: 'x123' });
  assert.equal(cleanDmBody({ kind: 'edit', ref: 'x123' }), null, 'correction sans texte');
  assert.equal(cleanDmBody({ kind: 'del', ref: '../x' }), null);
  const key = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
  const g = cleanDmBody({ kind: 'grp', gid: 'gfamille1', key, gname: 'Famille', members: [{ uid: 'uA', by: 'alice.t', name: 'Alice' }] });
  assert.equal(g.gname, 'Famille'); assert.equal(g.members.length, 1);
  assert.equal(cleanDmBody({ kind: 'grp', gid: 'gfamille1', key: 'court', gname: 'F', members: [{ uid: 'uA', by: 'alice.t' }] }), null);
  assert.equal(cleanDmBody({ kind: 'grp', gid: 'gfamille1', key, gname: 'F', members: [{ uid: 'uA', by: 'Pas Valide' }] }), null);
});

test('« Vu » et groupes : seuls les bons comptes lisent', async () => {
  const bus = fakeBus(), ev = { A: [], B: [], C: [] };
  const mk = (id, user, lang, k) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang }), validLang: () => true, store: mem(), onEvent: (e, ...x) => ev[k].push([e, ...x]) }).open('vu');
  const A = await mk('uA', 'alice.t', 'fr-FR', 'A'), B = await mk('uB', 'bob.t', 'en-US', 'B'), C = await mk('uC', 'carol.t', 'es-ES', 'C');
  await tick();
  const ts = Date.now() - 1000;
  assert.ok(await B.read({ uid: 'uA', pub: B.people.get('uA').pub }, ts));
  await tick();
  assert.deepEqual(ev.A.filter(([e]) => e === 'read').map(([, f, t]) => [f, t]), [['uB', ts]]);
  assert.equal(ev.C.filter(([e]) => e === 'read').length, 0);
  // un groupe : Alice et Bob ont la clé, Carol non
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  assert.ok(await A.joinGroup('gtest01', key)); assert.ok(await B.joinGroup('gtest01', key));
  await C.joinGroup('gtest01', btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))));
  assert.ok(await A.gsend('gtest01', { id: 'm1', text: 'Salut le groupe', lang: 'fr-FR' }));
  await tick();
  const gm = k => ev[k].filter(([e]) => e === 'gmsg').map(([, m]) => m);
  assert.equal(gm('B').length, 1); assert.equal(gm('B')[0].text, 'Salut le groupe'); assert.equal(gm('B')[0].by, 'alice.t');
  assert.equal(gm('A').length, 1, 'Alice voit aussi le sien (autre appareil)');
  assert.equal(gm('C').length, 0, 'sans la clé, rien');
  // un nouveau membre arrive plus tard : il reçoit l'historique (retenu)
  const D = await mk('uD', 'dan.t', 'de-DE', 'C'); await D.joinGroup('gtest01', key); await tick();
  assert.equal(ev.C.filter(([e, m]) => e === 'gmsg' && m.id === 'm1').length, 1);
});

test('un message arrivé avant la fiche de son auteur attend, puis s’affiche', async () => {
  const busG = fakeBus(), busB = fakeBus(), got = [];
  const B = await new Board(busB, { me: () => ({ id: 'uB', user: 'bob.t', name: 'Bob', color: '#222222', lang: 'en-US' }), validLang: () => true, store: mem(), onEvent: (e, x) => e === 'dm' && got.push(x) }).open('attente');
  const G = await new Board(busG, { me: () => ({ id: 'uG', user: 'gina.t', name: 'Gina', color: '#333333', lang: 'it-IT' }), validLang: () => true, store: mem() }).open('attente');
  await G.dm({ uid: 'uB', pub: B.dh.pub }, { id: 'x5', ts: Date.now(), text: 'Ciao Bob' });
  await tick();
  const dmT = [...busG.kept.keys()].find(t => t.endsWith('/x/uB/uG/x5')), pT = [...busG.kept.keys()].find(t => t.endsWith('/p/uG'));
  await B._dmIn('uG', 'x5', busG.kept.get(dmT));
  assert.equal(got.length, 0);
  await B._profile('uG', busG.kept.get(pT), 'wss://fake');
  await tick();
  assert.equal(got.length, 1); assert.equal(got[0].text, 'Ciao Bob'); assert.equal(got[0].lang, 'it-IT');
});

test('clé des messages privés : reprise de localStorage vers une clé non exportable, même identité', async () => {
  const { dhKeys } = await import('../js/board.js');
  const ls = mem();
  const v1 = await dhKeys(ls);                          // ancienne façon : en clair dans localStorage
  assert.ok(ls.getItem('mc.dh'));
  const box = new Map();
  const keys = { get: async k => box.get(k), add: async (k, v) => { if (box.has(k)) throw new Error('existe'); box.set(k, v); } };
  const v2 = await dhKeys(ls, keys);                    // reprise
  assert.deepEqual(v2.pub, v1.pub, 'même clé publique : les autres la reconnaissent toujours');
  assert.equal(ls.getItem('mc.dh'), null, 'plus de copie lisible dans localStorage');
  assert.equal(v2.priv.extractable, false);
  await assert.rejects(crypto.subtle.exportKey('jwk', v2.priv), 'la clé secrète ne peut pas être lue');
  const v3 = await dhKeys(ls, keys);                    // ouverture suivante : depuis la base
  assert.deepEqual(v3.pub, v1.pub);
  // la clé reprise sert toujours : même secret commun qu'avec l'ancienne
  const other = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const op = await crypto.subtle.exportKey('jwk', other.publicKey);
  const pubK = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: op.x, y: op.y }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const aes = priv => crypto.subtle.deriveKey({ name: 'ECDH', public: pubK }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = new Uint8Array(12), box1 = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(v1.priv), new TextEncoder().encode('salut'));
  assert.equal(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aes(v3.priv), box1)), 'salut');
  // nouvel appareil : générée directement non exportable, jamais écrite dans localStorage
  const ls2 = mem(), box2 = new Map();
  const n = await dhKeys(ls2, { get: async k => box2.get(k), add: async (k, v) => { box2.set(k, v); } });
  assert.equal(ls2.getItem('mc.dh'), null); assert.equal(n.priv.extractable, false);
  // base en panne : on garde l'ancienne façon, sans rien perdre
  const ls3 = mem(); const a = await dhKeys(ls3);
  const b = await dhKeys(ls3, { get: async () => { throw new Error('panne'); }, add: async () => { throw new Error('panne'); } });
  assert.deepEqual(b.pub, a.pub); assert.ok(ls3.getItem('mc.dh'), 'copie gardée tant que la base ne marche pas');
});

test('story avec un son ajouté : il arrive avec elle, chiffré pareil (amis proches compris), et part avec elle', async () => {
  const { cleanStory: clean, MAX_SOUND } = await import('../js/board.js');
  const bus = fakeBus();
  const mk = (id, user) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem() }).open('son');
  const A = await mk('uA', 'alice.t'), B = await mk('uB', 'bob.t'), C = await mk('uC', 'carl.t');
  await tick();
  const img = new Blob([new Uint8Array(500).fill(7)], { type: 'image/jpeg' });
  const snd = new Uint8Array(CHUNK * 2 + 10).map((_, i) => (i * 3) % 256);
  // story pour tous, avec ma voix
  assert.ok(await A.putStory({ id: 'sa1', ts: Date.now(), lang: 'fr-FR', blob: img, sound: new Blob([snd], { type: 'audio/mp4' }), sms: 12000 }));
  await tick(); await tick();
  const { hs: auHs, ...au } = B.stories.get('sa1').au;
  assert.deepEqual(au, { mt: 'audio/mp4', n: 3, size: snd.length, ms: 12000 }); assert.equal(auHs.length, 3, 'l’empreinte de chaque morceau du son');
  assert.deepEqual([...new Uint8Array(await (await B.storySound('sa1')).arrayBuffer())], [...snd]);
  // story sans son : pas de son, rien à attendre
  assert.ok(await A.putStory({ id: 'sa2', ts: Date.now(), lang: 'fr-FR', blob: img }));
  await tick(); await tick();
  assert.equal(B.stories.get('sa2').au, undefined); assert.equal(await B.storySound('sa2'), null);
  // amis proches : le son ne s'ouvre que pour l'ami choisi
  assert.ok(await A.putStory({ id: 'sa3', ts: Date.now(), lang: 'fr-FR', blob: img, sound: new Blob([snd], { type: 'audio/wav' }), sms: 5000, ck: newStoryKey(), to: [{ uid: 'uB', pub: B.dh.pub }] }));
  await tick(); await tick();
  assert.deepEqual([...new Uint8Array(await (await B.storySound('sa3')).arrayBuffer())], [...snd]);
  assert.ok(!C.stories.has('sa3'));
  const k = (await boardKeys('son')).key;
  assert.equal(await unsealRaw(k, bus.kept.get(A.prefix + '/d/sa3-a/0')), null, 'la clé de l’espace ne suffit pas');
  // effacée : le son part aussi
  await A.dropStory('sa1', 1, undefined, 3); await A.dropStory('sa3', 1, undefined, 3); await tick();
  assert.deepEqual([...bus.kept.keys()].filter(t => /\/sa[13]/.test(t)).map(t => t.slice(A.prefix.length)).sort(), ['/s/sa1', '/s/sa3'], 'morceaux et son vidés ; la story devient un effacement');
  // ce qui arrive d'inconnus : son trop gros, mauvais type ou morceaux faux → ignoré, la story reste
  const base = { v: 1, id: 'x1', uid: 'uZ', by: 'zed.t', lang: 'fr-FR', ts: Date.now(), mt: 'image/jpeg', n: 1, size: 10 };
  assert.equal(clean({ ...base, au: { mt: 'audio/mp4', n: 1, size: 100, ms: 999999 } }).au.ms, 0);
  assert.equal(clean({ ...base, au: { mt: 'text/html', n: 1, size: 100 } }).au, undefined);
  assert.equal(clean({ ...base, au: { mt: 'audio/mp4', n: chunksOf(MAX_SOUND + 1), size: MAX_SOUND + 1 } }).au, undefined);
  assert.equal(clean({ ...base, au: { mt: 'audio/mp4', n: 5, size: 100 } }).au, undefined);
});

/* ---------- Abonnements : une story « abonnés » ne s'ouvre que chez ceux qui me suivent ---------- */
test('abonnement : publié, retiré ; un faux (sujet et contenu qui ne disent pas la même chose) est ignoré', async () => {
  const bus = fakeBus(), ev = [];
  const mk = (id, user, on = () => {}) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem(), onEvent: on }).open('fans');
  const A = await mk('uA', 'alice.t', (...e) => ev.push(e)), B = await mk('uB', 'bob.t');
  assert.ok(await B.followUser('uA', true)); await tick();
  assert.equal(A.fansOf('uA').get('uB').by, 'bob.t'); assert.deepEqual(A.followingOf('uB'), ['uA']);
  assert.ok(ev.some(e => e[0] === 'fan' && e[1] === 'uA' && e[2] === 'uB' && e[3] === true));
  assert.ok(!await B.followUser('uB', true), 'pas soi-même');
  const k = (await boardKeys('fans')).key;
  bus.retain(A.prefix + '/f/uA/uZ', await seal(k, { v: 1, uid: 'uB', by: 'bob.t', to: 'uA', ts: Date.now() })); await tick();
  assert.ok(!A.fansOf('uA').has('uZ'));
  assert.ok(await B.followUser('uA', false)); await tick();
  assert.ok(!A.fansOf('uA').has('uB')); assert.ok(ev.some(e => e[0] === 'fan' && e[3] === false));
});

test('story « abonnés » : mes abonnés l’ouvrent, les autres non ; un nouvel abonné l’ouvre sans renvoyer la photo', async () => {
  const bus = fakeBus();
  const mk = (id, user) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem(), onEvent: () => {} }).open('fo');
  const A = await mk('uA', 'alice.t'), B = await mk('uB', 'bob.t'), C = await mk('uC', 'carl.t');
  await tick();
  const bytes = new Uint8Array(CHUNK + 9).map((_, i) => (i * 3) % 256);
  const st = { id: 'sf1', ts: Date.now(), lang: 'fr-FR', text: 'Pour mes abonnés', fo: true, ck: newStoryKey(), to: [{ uid: 'uB', pub: B.dh.pub }], blob: new Blob([bytes], { type: 'image/jpeg' }) };
  assert.ok(await A.putStory(st)); await tick(); await tick();
  assert.ok(B.stories.has('sf1')); assert.ok(B.stories.get('sf1').fo); assert.ok(!B.stories.get('sf1').cf, 'pas marquée « amis proches »');
  assert.ok(!C.stories.has('sf1'), 'Carl ne suit pas Alice : rien');
  const k = (await boardKeys('fo')).key;
  assert.equal(JSON.stringify(await unseal(k, bus.kept.get(A.prefix + '/s/sf1'))).includes('Pour mes abonnés'), false);
  // Carl s'abonne : Alice republie seulement l'en-tête, avec sa clé à lui
  const sent = [], retain = bus.retain; bus.retain = (t, p) => { sent.push(t); return retain(t, p); };
  assert.ok(await A.storyHead({ ...st, to: [...st.to, { uid: 'uC', pub: C.dh.pub }] })); await tick(); await tick();
  bus.retain = retain;
  assert.deepEqual(sent, [A.prefix + '/s/sf1'], 'les morceaux ne repartent pas');
  assert.ok(C.stories.has('sf1')); assert.deepEqual([...new Uint8Array(await (await C.file('sf1')).arrayBuffer())], [...bytes]);
});

test('empreinte d’une publication : transmise si elle est bien formée, oubliée sinon', async () => {
  const emb = 'A'.repeat(683) + '=';
  assert.equal(cleanPost({ ...good, emb }, opts).emb, emb);
  for (const bad of ['A'.repeat(684), 'x', 42, '<script>'.repeat(90)]) assert.equal(cleanPost({ ...good, emb: bad }, opts).emb, undefined);
  const bus = fakeBus();
  const A = await new Board(bus, { me: () => ({ id: 'uA', user: 'alice.t', name: 'A', color: '#111111' }), validLang: () => true }).open('emb');
  const B = await new Board(bus, { me: () => ({ id: 'uB', user: 'bob.t', name: 'B', color: '#222222' }), validLang: () => true }).open('emb');
  assert.ok(await A.put({ id: 'me1', ts: Date.now(), lang: 'fr-FR', emb, blob: new Blob([new Uint8Array(10)], { type: 'image/jpeg' }) })); await tick();
  assert.equal(B.posts.get('me1').emb, emb);
});

test('empreinte arrivée après la publication : seul l’en-tête repart, les autres la reçoivent', async () => {
  const bus = fakeBus(), ev = [], emb = 'B'.repeat(683) + '=';
  const A = await new Board(bus, { me: () => ({ id: 'uA', user: 'alice.t', name: 'A', color: '#111111' }), validLang: () => true }).open('emb2');
  const B = await new Board(bus, { me: () => ({ id: 'uB', user: 'bob.t', name: 'B', color: '#222222' }), validLang: () => true, onEvent: (...e) => ev.push(e) }).open('emb2');
  const post = { id: 'me2', ts: Date.now(), lang: 'fr-FR', blob: new Blob([new Uint8Array(CHUNK + 1)], { type: 'image/jpeg' }) };
  assert.ok(await A.put(post)); await tick();
  assert.equal(B.posts.get('me2').emb, undefined);
  const sent = [], retain = bus.retain; bus.retain = (t, p) => { sent.push(t); return retain(t, p); };
  assert.ok(await A.putHead({ ...post, emb })); await tick();
  bus.retain = retain;
  assert.deepEqual(sent, [A.prefix + '/m/me2']);
  assert.equal(B.posts.get('me2').emb, emb); assert.ok(ev.some(e => e[0] === 'emb' && e[1] === 'me2'));
});

test('corriger ou effacer un message : seul son auteur le peut, même si la demande arrive avant le message', () => {
  // l'identifiant d'un message se lit dans le nom du sujet sur les relais : un autre compte peut le connaître
  const mine = { id: 'x1', from: 'alice-uid', text: 'bonjour' };
  assert.ok(mayOp(mine, { from: 'alice-uid', ref: 'x1', kind: 'del' }), 'son auteur : oui');
  assert.ok(!mayOp(mine, { from: 'mallory-uid', ref: 'x1', kind: 'del' }), 'un autre compte : non');
  assert.ok(mayOp({ id: 'x0', text: 'ancien message, auteur pas noté' }, { from: 'alice-uid', ref: 'x0', kind: 'del' }), 'un ancien message sans auteur noté reste modifiable');
  // la demande arrive avant le message
  const ops = {};
  holdOp(ops, { from: 'mallory-uid', ref: 'x2', kind: 'del' });                    // un faux « efface x2 »
  holdOp(ops, { from: 'alice-uid', ref: 'x2', kind: 'edit', text: 'corrigé' });    // la vraie correction d'Alice
  assert.equal(takeOp(ops, { id: 'x2', from: 'bob-uid' }), null, 'un message d’un autre compte ne reçoit rien');
  const op = takeOp(ops, { id: 'x2', from: 'alice-uid' });
  assert.equal(op.k, 'edit'); assert.equal(op.text, 'corrigé', 'seule la demande d’Alice s’applique à son message');
  assert.equal(takeOp(ops, { id: 'x2', from: 'alice-uid' }), null, 'une seule fois');
  // le faux « efface » n'a jamais touché le message d'Alice, et la mémoire reste bornée
  assert.deepEqual(Object.keys(ops), ['mallory-uid:x2']);
  for (let i = 0; i < OPS_MAX + 50; i++) holdOp(ops, { from: 'mallory-uid', ref: 'r' + i, kind: 'del' });
  assert.equal(Object.keys(ops).length, OPS_MAX);
});

test('mon message privé : « dmsent » quand le relais l’a, même renvoyé plus tard par la réparation (plus d’« en attente » bloqué)', async () => {
  const bus = fakeBus(), evA = [], sentA = [];
  const mk = (id, user, onEvent, mine) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem(), mine, onEvent }).open('envoye');
  const A = await mk('uA', 'alice.t', (e, x) => evA.push([e, x]), { dms: async () => sentA });
  const B = await mk('uB', 'bob.t', () => {});
  await tick();
  const toB = { uid: 'uB', pub: A.people.get('uB').pub };
  const m = { id: 'x1', ts: Date.now(), text: 'Salut', lang: 'fr-FR', to: toB };
  // le relais ne le garde pas (hors connexion) : rien n'est parti
  const url = bus.clients[0].url, retain = bus.retain;
  bus.retain = () => false;
  assert.equal(await A.dm(toB, m), false); sentA.push(m);
  await tick();
  assert.ok(!evA.some(([e]) => e === 'dmsent'), 'pas encore chez le relais');
  // la connexion revient : la réparation renvoie le message ; l'appli doit le savoir
  bus.retain = retain;
  await A._heal(url); await tick();
  assert.deepEqual(evA.filter(([e]) => e === 'dmsent').map(([, id]) => id).slice(0, 1), ['x1']);
});

/* ---------- « À la une » (highlights) : une story gardée après 24 heures, pour les mêmes personnes ---------- */
test('à la une : une vieille story n’est acceptée que « à la une », avec un nom propre et court', async () => {
  const { cleanHl, HL_LEN } = await import('../js/board.js');
  const st = { v: 1, id: 'shl1', uid: 'u1', by: 'alice.t', lang: 'fr-FR', ts: now - 3 * STORY_MS, mt: 'image/jpeg', n: 1, size: 900 };
  assert.equal(cleanStory(st, opts), null, 'sans « à la une » : trop vieille');
  assert.equal(cleanStory({ ...st, hl: 'Voyages' }, opts).hl, 'Voyages');
  assert.equal(cleanStory({ ...st, hl: '   ' }, opts), null, 'un nom vide ne compte pas');
  assert.equal(cleanHl('  a\u0000b\n\n c  '), 'ab c');
  assert.equal(cleanHl('x'.repeat(80)).length, HL_LEN);
  assert.equal(cleanHl(42), '');
  assert.equal(cleanStory({ ...st, hl: 'V', ts: now + 3 * 864e5 }, opts), null, 'pas de date dans le futur');
});

test('à la une : mes abonnés voient le changement sans que la photo reparte ; un nouvel abonné l’ouvre après 24 h ; retirée, elle redevient une story normale', async () => {
  const bus = fakeBus(), ev = [];
  const mk = (id, user, on = () => {}) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang: 'fr-FR' }), validLang: () => true, store: mem(), onEvent: on }).open('hl');
  const A = await mk('uA', 'alice.t'), B = await mk('uB', 'bob.t', (...e) => ev.push(e)), C = await mk('uC', 'carl.t');
  await tick();
  const bytes = new Uint8Array(CHUNK + 5).map((_, i) => (i * 7) % 256);
  const st = { id: 'sh1', ts: Date.now() - 3600e3, lang: 'fr-FR', text: 'Plage', fo: true, ck: newStoryKey(), to: [{ uid: 'uB', pub: B.dh.pub }], blob: new Blob([bytes], { type: 'image/jpeg' }) };
  assert.ok(await A.putStory(st)); await tick(); await tick();
  assert.ok(B.stories.has('sh1') && !B.stories.get('sh1').hl);
  // Alice la garde « à la une » : seul l'en-tête repart, Bob le voit
  const sent = [], retain = bus.retain; bus.retain = (t, p) => { sent.push(t); return retain(t, p); };
  assert.ok(await A.storyHead({ ...st, hl: 'Été' })); await tick(); await tick();
  bus.retain = retain;
  assert.deepEqual(sent, [A.prefix + '/s/sh1'], 'la photo ne repart pas');
  assert.equal(B.stories.get('sh1').hl, 'Été'); assert.ok(ev.some(e => e[0] === 'story' && e[1]?.id === 'sh1' && e[1].hl === 'Été'));
  // le même en-tête redonné (autre relais) : rien ne change, pas d'événement de plus
  const n = ev.length; bus.retain(A.prefix + '/s/sh1', bus.kept.get(A.prefix + '/s/sh1')); await tick();
  assert.equal(ev.length, n);
  // trois jours plus tard, Carl s'abonne : la story « à la une » s'ouvre chez lui, avec sa photo
  const old = { ...st, ts: Date.now() - 3 * STORY_MS, hl: 'Été', to: [...st.to, { uid: 'uC', pub: C.dh.pub }] };
  assert.ok(await A.putStory(old)); await tick(); await tick();
  assert.equal(C.stories.get('sh1')?.hl, 'Été', 'Carl la voit « à la une »');
  assert.deepEqual([...new Uint8Array(await (await C.file('sh1')).arrayBuffer())], [...bytes]);
  // retirée de la une (encore dans ses 24 h) : chez Bob, l'étiquette s'en va
  assert.ok(await A.storyHead({ ...st })); await tick(); await tick();
  assert.equal(B.stories.get('sh1').hl, undefined);
});

test('sondage de groupe : 2 à 6 réponses différentes, pas vides', () => {
  assert.deepEqual(cleanOpts([' Pizza ', 'Sushi']), ['Pizza', 'Sushi']);
  assert.equal(cleanOpts(['Pizza']), null);
  assert.equal(cleanOpts(['Pizza', 'pizza']), null);
  assert.equal(cleanOpts(['Pizza', ' ']), null);
  assert.equal(cleanOpts(['a', 'b', 'c', 'd', 'e', 'f', 'g']), null);
  assert.equal(cleanOpts('ab'), null);
  assert.equal(cleanOpts(['a', 5]), null);
  assert.equal(cleanOpts(['x'.repeat(200), 'b'])[0].length, 80);
  assert.equal(MAX_OPTS, 6);
});

test('vote de sondage : plusieurs réponses, ou l’ancien « pick »', () => {
  assert.deepEqual(cleanPicks({ picks: [2, 0] }), [0, 2]);
  assert.deepEqual(cleanPicks({ picks: [] }), []);
  assert.equal(cleanPicks({ picks: [1, 1] }), null);
  assert.equal(cleanPicks({ picks: [6] }), null);
  assert.equal(cleanPicks({ picks: [-1] }), null);
  assert.equal(cleanPicks({ picks: [0.5] }), null);
  assert.equal(cleanPicks({ picks: [0, 1, 2, 3, 4, 5, 0] }), null);
  assert.deepEqual(cleanPicks({ pick: 3 }), [3]);
  assert.deepEqual(cleanPicks({ pick: -1 }), []);
  assert.equal(cleanPicks({ pick: 9 }), null);
  assert.equal(cleanPicks({}), null);
});

test('v74 : réaction et réponse dans un message privé', () => {
  assert.deepEqual(cleanDmBody({ kind: 'react', ref: 'x123', emoji: '❤️', text: 'non' }), { kind: 'react', ref: 'x123', emoji: '❤️' });
  assert.deepEqual(cleanDmBody({ kind: 'react', ref: 'x123' }), { kind: 'react', ref: 'x123', emoji: '' }, 'sans emoji : réaction retirée');
  assert.equal(cleanDmBody({ kind: 'react', ref: 'x123', emoji: '<img>' }), null, 'seulement les emojis prévus');
  assert.equal(cleanDmBody({ kind: 'react', ref: '../x', emoji: '👍' }), null);
  const r = cleanDmBody({ kind: 'text', text: 'oui !', rp: 'x9', rpt: 'On se voit demain ?'.repeat(20) });
  assert.equal(r.rp, 'x9'); assert.ok(r.rpt.length <= 120 && r.rpt.length > 100, 'quelques mots seulement');
  assert.equal(cleanDmBody({ kind: 'text', text: 'oui', rp: 'a b', rpt: 'z' }).rp, undefined, 'identifiant invalide : pas de citation');
  assert.equal(cleanDmBody({ kind: 'text', text: 'oui', rp: 'a b', rpt: 'z' }).rpt, undefined);
  assert.equal(cleanDmBody({ kind: 'call', code: 'abcdef', rp: 'x9' }).rp, undefined, 'un appel ne cite rien');
});

test('v74 : groupe — réaction, réponse, correction, effacement', async () => {
  const bus = fakeBus(), ev = { A: [], B: [] };
  const mk = (id, user, lang, k) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang }), validLang: () => true, store: mem(), onEvent: (e, ...x) => ev[k].push([e, ...x]) }).open('g74');
  const A = await mk('uA', 'alice.t', 'fr-FR', 'A'), B = await mk('uB', 'bob.t', 'en-US', 'B');
  await tick();
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  await A.joinGroup('gtest74', key); await B.joinGroup('gtest74', key);
  assert.ok(await A.gsend('gtest74', { id: 'm1', text: 'Qui vient samedi ?', lang: 'fr-FR' }));
  assert.ok(await B.gsend('gtest74', { id: 'm2', text: 'Me!', lang: 'en-US', rp: 'm1', rpt: 'Qui vient samedi ?' }));
  assert.ok(await B.gsend('gtest74', { id: 'm3', kind: 'react', ref: 'm1', emoji: '👍', lang: 'en-US' }));
  assert.ok(await B.gsend('gtest74', { id: 'm4', kind: 'react', ref: 'm1', lang: 'en-US' }));
  assert.ok(await A.gsend('gtest74', { id: 'm5', kind: 'edit', ref: 'm1', text: 'Qui vient dimanche ?', lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest74', { id: 'm6', kind: 'del', ref: 'm1', lang: 'fr-FR' }));
  assert.ok(await B.gsend('gtest74', { id: 'm7', kind: 'react', ref: 'm1', emoji: '💩', lang: 'en-US' }));
  assert.ok(await A.gsend('gtest74', { id: 'm8', kind: 'edit', ref: 'm1', lang: 'fr-FR' }));
  await tick();
  const gm = Object.fromEntries(ev.A.filter(([e]) => e === 'gmsg').map(([, m]) => [m.id, m]));
  assert.equal(gm.m2.rp, 'm1'); assert.equal(gm.m2.rpt, 'Qui vient samedi ?');
  assert.equal(gm.m3.emoji, '👍'); assert.equal(gm.m3.ref, 'm1');
  assert.equal(gm.m4.emoji, '', 'réaction retirée');
  assert.equal(gm.m5.text, 'Qui vient dimanche ?'); assert.equal(gm.m5.from, 'uA');
  assert.equal(gm.m6.kind, 'del'); assert.equal(gm.m6.ref, 'm1');
  assert.equal(gm.m7, undefined, 'emoji non prévu : refusé');
  assert.equal(gm.m8, undefined, 'correction sans texte : refusée');
  // l'effacement : le relais oublie le message (un membre qui arrive plus tard ne le reçoit plus)
  const t1 = [...bus.kept.keys()].find(t => t.endsWith('/g/gtest74/m1'));
  assert.ok(A.gErase('gtest74', 'm1'));
  assert.equal(bus.kept.get(t1)?.length || 0, 0);
  assert.equal(A.gErase('gautre', 'm1'), false, 'pas dans ce groupe');
});

test('v76 : une correction arrivée après l’effacement ne fait pas revenir le message', () => {
  const ops = {};
  holdOp(ops, { from: 'uA', ref: 'm1', kind: 'del' });
  holdOp(ops, { from: 'uA', ref: 'm1', kind: 'edit', text: 'revenu' });
  assert.equal(takeOp(ops, { from: 'uA', id: 'm1' }).k, 'del');
  holdOp(ops, { from: 'uA', ref: 'm2', kind: 'edit', text: 'a' });
  holdOp(ops, { from: 'uA', ref: 'm2', kind: 'del' });
  assert.equal(takeOp(ops, { from: 'uA', id: 'm2' }).k, 'del');
});

test('v77 : messages privés — éphémère, transféré, épinglé, réglage « éphémères », invitation avec administrateurs', () => {
  assert.deepEqual(cleanDmBody({ kind: 'text', text: 'salut', ttl: 3600, fw: true }), { kind: 'text', text: 'salut', ttl: 3600, fw: true });
  assert.equal(cleanDmBody({ kind: 'text', text: 'x', ttl: 42 }).ttl, undefined, 'durée non prévue : ignorée');
  assert.equal(cleanDmBody({ kind: 'text', text: 'x', fw: 'oui' }).fw, undefined);
  assert.deepEqual(cleanDmBody({ kind: 'timer', ttl: 86400 }), { kind: 'timer', ttl: 86400 });
  assert.deepEqual(cleanDmBody({ kind: 'timer', ttl: 0 }), { kind: 'timer', ttl: 0 });
  assert.equal(cleanDmBody({ kind: 'timer', ttl: 5 }), null);
  assert.deepEqual(cleanDmBody({ kind: 'pin', ref: 'x123' }), { kind: 'pin', ref: 'x123' });
  assert.deepEqual(cleanDmBody({ kind: 'pin' }), { kind: 'pin', ref: '' }, 'sans message : désépinglé');
  assert.equal(cleanDmBody({ kind: 'pin', ref: '../x' }), null);
  const members = [{ uid: 'uA', by: 'alice.t', name: 'A' }, { uid: 'uB', by: 'bob.t', name: 'B' }];
  const g = cleanDmBody({ kind: 'grp', gid: 'gabcdef', key: 'A'.repeat(43) + '=', gname: 'Club', members, admins: ['uA'], gav: 'data:image/jpeg;base64,AAAA' });
  assert.deepEqual(g.admins, ['uA']); assert.equal(g.gav, 'data:image/jpeg;base64,AAAA');
  const g2 = cleanDmBody({ kind: 'grp', gid: 'gabcdef', key: 'A'.repeat(43) + '=', gname: 'Club', members, admins: ['../x'], gav: 'javascript:alert(1)' });
  assert.equal(g2.admins, undefined); assert.equal(g2.gav, undefined, 'photo qui n’est pas une image JPEG : ignorée');
});

test('v77 : groupe — gestion (nom, photo, admins, retrait), éphémère, épinglé, transféré', async () => {
  const bus = fakeBus(), ev = { A: [], B: [] };
  const mk = (id, user, lang, k) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang }), validLang: () => true, store: mem(), onEvent: (e, ...x) => ev[k].push([e, ...x]) }).open('g77');
  const A = await mk('uA', 'alice.t', 'fr-FR', 'A'), B = await mk('uB', 'bob.t', 'en-US', 'B');
  await tick();
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  await A.joinGroup('gtest77', key); await B.joinGroup('gtest77', key);
  const jpg = 'data:image/jpeg;base64,' + 'A'.repeat(200);
  assert.ok(await A.gsend('gtest77', { id: 'm1', kind: 'meta', text: 'Club du samedi', gav: jpg, lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm2', kind: 'meta', text: 'Club', gav: '-', lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm3', kind: 'meta', text: 'Club', gav: 'data:text/html,<b>', lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm4', kind: 'admin', admins: ['uA', 'uB'], lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm5', kind: 'kick', members: [{ uid: 'uC', by: 'carl.t', name: 'C' }], lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm6', kind: 'timer', ttl: 604800, lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm7', kind: 'timer', ttl: 99, lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm8', text: 'éphémère', ttl: 3600, fw: true, lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm9', kind: 'pin', ref: 'm8', lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm10', kind: 'pin', lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm11', kind: 'admin', admins: [], lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest77', { id: 'm12', kind: 'poll', text: 'Quand ?', opts: ['sam', 'dim'], ttl: 86400, lang: 'fr-FR' }));
  await tick();
  const gm = Object.fromEntries(ev.B.filter(([e]) => e === 'gmsg').map(([, m]) => [m.id, m]));
  assert.equal(gm.m1.text, 'Club du samedi'); assert.equal(gm.m1.gav, jpg); assert.equal(gm.m1.from, 'uA');
  assert.equal(gm.m2.gav, '-', 'photo retirée');
  assert.equal(gm.m3, undefined, 'photo qui n’est pas une image JPEG : refusé');
  assert.deepEqual(gm.m4.admins, ['uA', 'uB']);
  assert.equal(gm.m5.members[0].uid, 'uC');
  assert.equal(gm.m6.ttl, 604800); assert.equal(gm.m7, undefined, 'durée non prévue : refusé');
  assert.equal(gm.m8.ttl, 3600); assert.equal(gm.m8.fw, true);
  assert.equal(gm.m9.ref, 'm8'); assert.equal(gm.m10.ref, '', 'désépinglé');
  assert.equal(gm.m11, undefined, 'aucun administrateur : refusé');
  assert.equal(gm.m12.ttl, 86400);
});

test('v77 : la sauvegarde garde les administrateurs et l’état connu du groupe', () => {
  const members = [{ uid: 'uA', by: 'alice.t', name: 'A' }, { uid: 'uB', by: 'bob.t', name: 'B' }];
  const b = { v: 1, me: { id: 'uA', user: 'alice.t', lang: 'fr-FR', name: 'A' }, groups: {
    gabcdef: { name: 'Club', key: 'A'.repeat(43) + '=', members, by: 'alice.t', ts: 1.7e12, admins: ['uA'], snap: 1.75e12, keyTs: 1.76e12 },
    gzzzzzz: { name: 'Autre', key: 'B'.repeat(43) + '=', members, admins: ['<x>'], snap: 'hier' } } };
  const o = cleanBackup(b, 'uA');
  assert.deepEqual(o.groups.gabcdef.admins, ['uA']); assert.equal(o.groups.gabcdef.snap, 1.75e12); assert.equal(o.groups.gabcdef.keyTs, 1.76e12);
  assert.equal(o.groups.gzzzzzz.admins, undefined); assert.equal(o.groups.gzzzzzz.snap, undefined);
});

test('v80 : messages privés — fichier (toujours octet-stream, nom nettoyé), position, demande pour entrer dans un groupe', () => {
  const f = { kind: 'file', fn: 'Rapport final.pdf', mt: 'application/octet-stream', size: 1200, n: chunksOf(1200), ttl: 3600, rp: 'x1', rpt: 'hé' };
  assert.deepEqual(cleanDmBody(f), { kind: 'file', fn: 'Rapport final.pdf', mt: 'application/octet-stream', size: 1200, n: 1, ttl: 3600, rp: 'x1', rpt: 'hé' });
  assert.equal(cleanDmBody({ ...f, mt: 'text/html' }), null, 'un fichier qui se dit page web : refusé');
  assert.equal(cleanDmBody({ ...f, mt: undefined }), null, 'sans son contenu : refusé');
  assert.equal(cleanDmBody({ ...f, fn: '   ' }), null, 'sans nom : refusé');
  assert.equal(cleanDmBody({ ...f, fn: '../../etc/passwd' }).fn, '_.._etc_passwd', 'pas de chemin dans le nom');
  assert.equal(cleanDmBody({ ...f, fn: 'photo‮gpj.exe' }).fn, 'photo_gpj.exe', 'pas d’inversion du sens du texte (nom trompeur)');
  assert.equal(cleanDmBody({ kind: 'text', text: 'hé', mt: 'application/octet-stream', size: 10, n: 1 }), null, 'un texte n’emporte pas de fichier');
  assert.equal(cleanDmBody({ kind: 'img', mt: 'application/octet-stream', size: 10, n: 1 }), null);
  assert.deepEqual(cleanDmBody({ kind: 'loc', lat: 32.0853412, lon: 34.7818064, acc: 12 }), { kind: 'loc', lat: 32.08534, lon: 34.78181, acc: 12 });
  assert.deepEqual(cleanDmBody({ kind: 'loc', lat: -33.9, lon: 151.2, acc: 1.5 }), { kind: 'loc', lat: -33.9, lon: 151.2 }, 'précision non entière : laissée de côté');
  for (const bad of [{ lat: 91, lon: 0 }, { lat: 0, lon: -181 }, { lat: '32', lon: 34 }, { lat: NaN, lon: 1 }, { lat: Infinity, lon: 1 }, {}]) assert.equal(cleanDmBody({ kind: 'loc', ...bad }), null);
  assert.deepEqual(cleanDmBody({ kind: 'gjoin', gid: 'gabc123', code: 'a1b2c3d4e5f6', text: 'x', key: 'k' }), { kind: 'gjoin', gid: 'gabc123', code: 'a1b2c3d4e5f6' });
  for (const bad of [{ gid: 'gabc123', code: 'short' }, { gid: 'bad', code: 'a1b2c3d4e5f6' }, { gid: 'gabc123', code: 'A1B2C3D4E5F6' }]) assert.equal(cleanDmBody({ kind: 'gjoin', ...bad }), null);
});

test('v80 : groupe — fichier (morceaux vérifiés, octet-stream seulement) et position', async () => {
  const bus = fakeBus(), ev = { A: [], B: [] };
  const mk = (id, user, lang, k) => new Board(bus, { me: () => ({ id, user, name: user, color: '#111111', lang }), validLang: () => true, store: mem(), onEvent: (e, ...x) => ev[k].push([e, ...x]) }).open('g80');
  const A = await mk('uA', 'alice.t', 'fr-FR', 'A'), B = await mk('uB', 'bob.t', 'en-US', 'B');
  await tick();
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  await A.joinGroup('gtest80', key); await B.joinGroup('gtest80', key);
  const bytes = new Uint8Array(70000); for (let i = 0; i < 70000; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
  assert.ok(await A.gsend('gtest80', { id: 'f1', kind: 'file', fn: 'plan:v2?.pdf', blob: new Blob([bytes], { type: 'application/octet-stream' }), ttl: 86400, lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest80', { id: 'f2', kind: 'file', fn: 'page.html', blob: new Blob([bytes], { type: 'text/html' }), lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest80', { id: 'f3', kind: 'file', fn: 'vide.pdf', lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest80', { id: 'l1', kind: 'loc', lat: 48.8566, lon: 2.3522, acc: 30, lang: 'fr-FR' }));
  assert.ok(await A.gsend('gtest80', { id: 'l2', kind: 'loc', lat: 120, lon: 2, lang: 'fr-FR' }));
  await tick();
  const gm = Object.fromEntries(ev.B.filter(([e]) => e === 'gmsg').map(([, m]) => [m.id, m]));
  assert.equal(gm.f1.fn, 'plan_v2_.pdf'); assert.equal(gm.f1.mt, 'application/octet-stream'); assert.equal(gm.f1.size, 70000); assert.equal(gm.f1.ttl, 86400);
  assert.equal(gm.f2, undefined, 'fichier qui se dit page web : refusé');
  assert.equal(gm.f3, undefined, 'fichier sans contenu : refusé');
  assert.deepEqual([gm.l1.lat, gm.l1.lon, gm.l1.acc], [48.8566, 2.3522, 30]);
  assert.equal(gm.l2, undefined, 'latitude impossible : refusé');
  const got = await B.gFile('gtest80', { id: 'f1', mt: gm.f1.mt, n: gm.f1.n, size: gm.f1.size, hs: gm.f1.hs });
  assert.deepEqual(new Uint8Array(await got.arrayBuffer()), bytes, 'le fichier arrive entier');
  assert.equal(got.type, 'application/octet-stream');
});

test('v82 : photo à voir une fois — seulement une photo, et seulement « true »', () => {
  const p = { kind: 'img', mt: 'image/jpeg', size: 5000, n: chunksOf(5000), w: 800, h: 600 };
  assert.equal(cleanDmBody({ ...p, once: true }).once, true);
  assert.equal(cleanDmBody(p).once, undefined, 'une photo ordinaire reste ordinaire');
  for (const v of ['true', 1, {}, 'yes']) assert.equal(cleanDmBody({ ...p, once: v }).once, undefined, 'pas d’autre valeur que true');
  assert.equal(cleanDmBody({ kind: 'text', text: 'hé', once: true }).once, undefined, 'un texte ne devient pas « une fois »');
  assert.equal(cleanDmBody({ kind: 'vid', mt: 'video/mp4', size: 5000, n: chunksOf(5000), once: true }).once, undefined);
  assert.equal(cleanDmBody({ kind: 'file', fn: 'a.pdf', mt: 'application/octet-stream', size: 10, n: 1, once: true }).once, undefined);
});
