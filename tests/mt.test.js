// Notre moteur de traduction (js/mt.js) : chemins entre langues, téléchargement, traduction phrase par phrase,
// et sa place dans la traduction de l'appli (d'abord ; « seulement sur l'appareil » : rien ne part sur internet).
import test from 'node:test';
import assert from 'node:assert/strict';

const MT = await import('../js/mt.js');
const { translate, setOwn, setStrict } = await import('../js/voice.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Faux moteur : charge un modèle en 2 étapes de progression, traduit en préfixant le nom du modèle
const seen = [];
let slow = 0;
MT._setWorker(() => {
  const w = { terminate() { w.dead = true; } };
  w.postMessage = m => {
    seen.push(m.op + ':' + m.name);
    setTimeout(() => {
      if (m.op === 'load') { w.onmessage({ data: { id: m.id, type: 'progress', pct: 50 } }); w.onmessage({ data: { id: m.id, type: 'done', ok: true } }); }
      else setTimeout(() => w.onmessage({ data: { id: m.id, type: 'done', ok: true, text: `[${m.name}] ${m.text}` } }), slow);
    }, 2);
  };
  return w;
});

test('chemins : direct quand le modèle existe, sinon par l’anglais ; rien pour l’hébreu (pas de bon modèle libre)', () => {
  assert.deepEqual(MT.route('fr-FR', 'es-ES'), ['fr-es']);
  assert.deepEqual(MT.route('fr-FR', 'zh-CN'), ['fr-en', 'en-zh']);
  assert.deepEqual(MT.route('de-DE', 'en-US'), ['de-en']);
  assert.deepEqual(MT.route('fr-FR', 'fr-CA'), []);
  assert.equal(MT.route('fr-FR', 'he-IL'), null);
  assert.equal(MT.route('iw', 'fr'), null);
  assert.ok(MT.packsFor('fr-FR').includes('en') && MT.packsFor('fr-FR').includes('es') && MT.packsFor('fr-FR').length >= 15);
  assert.deepEqual(MT.packsFor('he-IL'), []);
  assert.deepEqual(MT.modelsFor('fr-FR', 'es').sort(), ['es-fr', 'fr-es']);
  assert.deepEqual(MT.modelsFor('fr-FR', 'zh').sort(), ['en-fr', 'en-zh', 'fr-en', 'zh-en']);
});

test('chaque modèle a une version figée (40 caractères)', () => {
  for (const [k, v] of Object.entries(MT.MODELS)) assert.match(v, /^[0-9a-f]{40}$/, k);
});

test('rien n’est traduit par le moteur tant que la langue n’est pas téléchargée', async () => {
  assert.equal(MT.ready('fr', 'es'), false);
  assert.equal(await MT.translateOwn('Bonjour', 'fr', 'es'), null);
});

test('télécharger une langue : les deux sens, avec la progression ; puis traduction sur l’appareil, phrase par phrase', async () => {
  const steps = [];
  await MT.install(MT.modelsFor('fr', 'es'), p => steps.push(p));
  assert.ok(MT.packReady('fr', 'es') && MT.ready('fr', 'es') && MT.ready('es', 'fr'));
  assert.equal(steps.at(-1), 100); assert.ok(steps.some(p => p > 0 && p < 100), 'la barre avance : ' + steps.join(' '));
  const out = await MT.translateOwn('Bonjour. Ça va ?', 'fr', 'es');
  assert.equal(out, '[fr-es] Bonjour. [fr-es] Ça va ?');
});

test('chemin par l’anglais : deux modèles à la suite', async () => {
  await MT.install(MT.modelsFor('fr', 'zh'));
  assert.equal(await MT.translateOwn('Salut', 'fr', 'zh-CN'), '[en-zh] [fr-en] Salut');
});

const offline = on => Object.defineProperty(globalThis.navigator, 'onLine', { value: !on, configurable: true });

test('en ligne : Google répond d’abord (plus rapide), notre moteur ne démarre pas pour rien', async () => {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async u => { calls.push(String(u)); return { ok: true, status: 200, json: async () => [[['google']]] }; };
  try {
    setOwn(MT.translateOwn);
    const info = {};
    assert.equal(await translate('Une phrase en ligne', 'fr-FR', 'es-ES', { info }), 'google');
    assert.notEqual(info.via, 'multichat');
    assert.equal(await translate('Une phrase en hébreu', 'fr-FR', 'he-IL'), 'google');
  } finally { globalThis.fetch = real; }
});

test('en ligne, internet qui tarde : notre moteur démarre après 0,3 s (sens où il égale Google) et gagne', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = () => new Promise(r => setTimeout(() => r({ ok: true, status: 200, json: async () => [[['google']]] }), 3000));
  try {
    const info = {}, t0 = Date.now();
    assert.equal(await translate('Réseau très lent', 'fr-FR', 'es-ES', { info }), '[fr-es] Réseau très lent');
    assert.equal(info.via, 'multichat');
    assert.ok(Date.now() - t0 < 1500, 'pas besoin d’attendre internet : ' + (Date.now() - t0) + ' ms');
  } finally { globalThis.fetch = real; }
});

test('en ligne, internet qui refuse : notre moteur répond tout de suite', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  try {
    const info = {}, t0 = Date.now();
    assert.equal(await translate('Google refuse', 'fr-FR', 'en-US', { info }), '[fr-en] Google refuse');
    assert.equal(info.via, 'multichat');
    assert.ok(Date.now() - t0 < 600, 'sans attendre les 0,8 s : ' + (Date.now() - t0) + ' ms');
  } finally { globalThis.fetch = real; }
});

test('hors connexion : notre moteur d’abord, rien n’est envoyé', async () => {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async u => { calls.push(String(u)); return { ok: true, status: 200, json: async () => [[['google']]] }; };
  offline(true);
  try {
    const info = {};
    assert.equal(await translate('Sans connexion', 'fr-FR', 'es-ES', { info }), '[fr-es] Sans connexion');
    assert.equal(info.via, 'multichat');
    assert.equal(calls.length, 0);
  } finally { offline(false); globalThis.fetch = real; }
});

test('« seulement sur l’appareil » : jamais Google ; sans la langue, pas de traduction', async () => {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async u => { calls.push(String(u)); return { ok: true, status: 200, json: async () => [[['google']]] }; };
  setStrict(true);
  try {
    assert.equal(await translate('Toujours sur l’appareil', 'fr-FR', 'es-ES'), '[fr-es] Toujours sur l’appareil');
    await assert.rejects(translate('Langue absente', 'fr-FR', 'he-IL'));
    assert.equal(calls.length, 0, 'rien n’est parti sur internet');
  } finally { setStrict(false); globalThis.fetch = real; }
});

test('en ligne, moteur lent : Google répond sans l’attendre ; en mode strict, on attend le moteur', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => [[['google']]] });
  slow = 2500;
  try {
    const t0 = Date.now();
    assert.equal(await translate('Lent la première fois', 'fr-FR', 'es-ES'), 'google');
    assert.ok(Date.now() - t0 < 500);
    setStrict(true);
    assert.equal(await translate('Lent mais strict', 'fr-FR', 'es-ES'), '[fr-es] Lent mais strict');
  } finally { slow = 0; setStrict(false); globalThis.fetch = real; }
});

test('hors connexion, moteur pas encore démarré : la première phrase l’attend (10 s au plus)', async () => {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async u => { calls.push(String(u)); return { ok: true, status: 200, json: async () => [[['google']]] }; };
  const { setOwn: so, translate: tr } = await import('../js/voice.js');
  so(MT.translateOwn, () => false); // « pas démarré »
  slow = 2500; offline(true);
  try {
    const t0 = Date.now();
    assert.equal(await tr('Première phrase après l’ouverture', 'fr-FR', 'es-ES'), '[fr-es] Première phrase après l’ouverture');
    assert.ok(Date.now() - t0 >= 2400, 'elle a attendu le moteur');
    assert.equal(calls.length, 0, 'rien n’est parti sur internet');
  } finally { slow = 0; offline(false); so(MT.translateOwn); globalThis.fetch = real; }
  assert.equal(MT.isWarm('fr', 'es'), true, 'après une traduction, le moteur est démarré pour ce chemin');
});

test('retirer une langue garde les modèles qu’une autre langue utilise encore', async () => {
  await MT.install(MT.modelsFor('fr', 'en'));
  await MT.remove(MT.modelsFor('fr', 'zh'), MT.modelsFor('fr', 'en'));
  assert.ok(MT.packReady('fr', 'en'), 'français ↔ anglais reste là');
  assert.equal(MT.packReady('fr', 'zh'), false);
  assert.equal(MT.isInstalled('en-zh'), false);
});

test('découpage des longs textes en phrases', () => {
  assert.deepEqual(MT.pieces('Bonjour. Ça va ? Oui!'), ['Bonjour. ', 'Ça va ? ', 'Oui!']);
  assert.deepEqual(MT.pieces('Sans point'), ['Sans point']);
});
