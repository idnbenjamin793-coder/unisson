// Traduction sur l'appareil (Chrome) : d'abord quand la paire est là, Google sinon ; téléchargement pendant un geste ;
// phrases prêtes traduites d'un coup et gardées.
import test from 'node:test';
import assert from 'node:assert/strict';

// Faux traducteur de Chrome : l'état de chaque paire, et ce qui a été demandé
const DEV = { st: new Map(), created: [], slow: 0, calls: 0 };
globalThis.Translator = {
  availability: async ({ sourceLanguage: s, targetLanguage: t }) => DEV.st.get(s + '>' + t) || 'unavailable',
  create: async ({ sourceLanguage: s, targetLanguage: t }) => {
    DEV.created.push(s + '>' + t); DEV.st.set(s + '>' + t, 'available');
    return { translate: async q => { DEV.calls++; if (DEV.slow) await new Promise(r => setTimeout(r, DEV.slow)); return '[appareil] ' + q; } };
  },
};
const { translate, setDevice, prepareDevice, pretranslate } = await import('../js/voice.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const google = () => {
  const calls = [];
  globalThis.fetch = async (url, o) => {
    url = String(url); calls.push(url);
    if (url.includes('clients5')) { const n = o?.body ? [...o.body.getAll('q')].length : 1; return { ok: true, status: 200, json: async () => Array.from({ length: n }, (_, i) => '[google] ' + i) }; }
    return { ok: true, status: 200, json: async () => [[['[google]']]] };
  };
  return calls;
};

test('paire déjà sur l’appareil : la phrase ne part pas sur internet', async () => {
  const calls = google();
  DEV.st.set('fr>en', 'available');
  const info = {};
  assert.equal(await translate('Bonjour depuis l’appareil', 'fr-FR', 'en-US', { info }), '[appareil] Bonjour depuis l’appareil');
  assert.equal(info.via, 'device');
  assert.equal(calls.length, 0);
});

test('paire pas encore téléchargée : Google, puis l’appareil une fois la paire téléchargée pendant un geste', async () => {
  const calls = google();
  DEV.st.set('fr>ja', 'downloadable');
  assert.equal(await translate('Première phrase en japonais', 'fr-FR', 'ja-JP'), '[google]');
  assert.equal(calls.length, 1);
  prepareDevice([['fr-FR', 'ja-JP'], ['fr-FR', 'fr-CA']]); // même langue : rien
  await sleep(20);
  assert.deepEqual(DEV.created.filter(x => x === 'fr>ja'), ['fr>ja']);
  calls.length = 0;
  assert.equal(await translate('Deuxième phrase en japonais', 'fr-FR', 'ja-JP'), '[appareil] Deuxième phrase en japonais');
  assert.equal(calls.length, 0);
});

test('codes de langue : hébreu et chinois traditionnel sous leur nom pour Chrome', async () => {
  google();
  DEV.st.set('fr>he', 'downloadable'); DEV.st.set('fr>zh-Hant', 'downloadable');
  prepareDevice([['fr-FR', 'he-IL'], ['fr-FR', 'zh-TW']]);
  await sleep(20);
  assert.ok(DEV.created.includes('fr>he') && !DEV.created.includes('fr>zh-Hant'), 'une paire à la fois : ' + DEV.created.join(' '));
  prepareDevice([['fr-FR', 'zh-TW']]); await sleep(20);
  assert.ok(DEV.created.includes('fr>zh-Hant'), 'puis la suivante, au geste suivant : ' + DEV.created.join(' '));
});

test('jamais de téléchargement sur le réseau mobile ni en économie de données', async () => {
  google();
  DEV.st.set('fr>ko', 'downloadable');
  const before = DEV.created.length, nav = globalThis.navigator;
  for (const c of [{ type: 'cellular' }, { saveData: true }, { effectiveType: '3g' }]) {
    Object.defineProperty(nav, 'connection', { value: c, configurable: true });
    prepareDevice([['fr-FR', 'ko-KR']]); await sleep(20);
    assert.equal(DEV.created.length, before, JSON.stringify(c));
  }
  Object.defineProperty(nav, 'connection', { value: { type: 'wifi', effectiveType: '4g' }, configurable: true });
  prepareDevice([['fr-FR', 'ko-KR']]); await sleep(20);
  assert.ok(DEV.created.includes('fr>ko'), 'en wifi : oui');
  delete nav.connection;
});

test('appareil trop lent (premier chargement du modèle) : Google répond au bout de 1,2 s', async () => {
  google();
  DEV.st.set('fr>de', 'available'); DEV.slow = 3000;
  const t0 = Date.now();
  assert.equal(await translate('Phrase pendant le chargement', 'fr-FR', 'de-DE'), '[google]');
  const ms = Date.now() - t0;
  assert.ok(ms >= 1100 && ms < 2000, ms + ' ms');
  DEV.slow = 0;
});

test('réglage coupé : Google d’abord, même si la paire est sur l’appareil', async () => {
  const calls = google();
  DEV.st.set('fr>it', 'available');
  setDevice(false);
  try {
    assert.equal(await translate('Réglage coupé', 'fr-FR', 'it-IT'), '[google]');
    assert.equal(calls.length, 1);
    const before = DEV.created.length; DEV.st.set('fr>pt', 'downloadable');
    prepareDevice([['fr-FR', 'pt-PT']]); await sleep(20);
    assert.equal(DEV.created.length, before, 'rien n’est téléchargé non plus');
  } finally { setDevice(true); }
});

test('phrases prêtes : toutes traduites en un seul appel, puis chaque toucher répond sans réseau', async () => {
  const calls = google();
  const list = ['Une table pour deux.', 'La carte, s’il vous plaît.', 'L’addition.'];
  assert.equal(await pretranslate(list, 'fr-FR', 'ko-KR'), 3);
  assert.equal(calls.length, 1, 'un seul appel pour toutes');
  calls.length = 0;
  globalThis.fetch = async () => { throw new TypeError('hors connexion'); };
  assert.equal(await translate('La carte, s’il vous plaît.', 'fr-FR', 'ko-KR'), '[google] 1');
  assert.equal(await pretranslate(list, 'fr-FR', 'ko-KR'), 0, 'déjà prêtes : rien à refaire');
});
