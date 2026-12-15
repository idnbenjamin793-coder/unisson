// Plus vite sur téléphone (v59) : phrases demandées ensemble → une seule demande à Google ; 3 fils de calcul sur les
// appareils Apple (Safari annonce moins de cœurs qu'il n'y en a) ; une traduction de notre moteur limitée à la mesure de
// la phrase de départ ; « Jamais Google » : pas même la demande qui ouvre la connexion.
import test from 'node:test';
import assert from 'node:assert/strict';

const { translate, BATCH_WAIT, batchWait, batchCount, warm, setStrict } = await import('../js/voice.js');
const { threadsFor, useCores } = await import('../js/hub.js');
const MT = await import('../js/mt.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Faux Google : la 2e adresse (clients5) accepte plusieurs phrases ; chaque réponse = la phrase en majuscules
function fakeGoogle({ g5 = 'ok', delay = 0 } = {}) {
  const calls = [];
  globalThis.fetch = async (url, o) => {
    url = String(url);
    if (url.includes('clients5.google.com')) {
      const qs = o?.body ? [...o.body.getAll('q')] : [];
      calls.push({ to: 'g5', qs, pair: url.match(/sl=([\w-]+)&tl=([\w-]+)/).slice(1).join('>') });
      if (qs.length > 1 && delay) await sleep(delay);
      if (g5 === 'fail' && qs.length > 1) return { ok: false, status: 500, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => qs.map(q => q.toUpperCase()) };
    }
    if (url.includes('translate.googleapis.com')) {
      const q = new URL(url).searchParams.get('q') || '';
      calls.push({ to: 'gtx', qs: [q] });
      return { ok: true, status: 200, json: async () => [[[q.toUpperCase(), q]]] };
    }
    throw new Error('inattendu ' + url);
  };
  return calls;
}

test('première demande groupée (connexion pas encore ouverte) : 1,5 s avant de relancer chaque phrase seule', () => {
  assert.equal(batchWait(), 1500);
});

test('plusieurs phrases demandées ensemble : une seule demande à Google, chaque réponse à sa place', async () => {
  const real = globalThis.fetch;
  try {
    const calls = fakeGoogle();
    const texts = ['une phrase', 'deux phrases', 'trois phrases', 'quatre phrases', 'cinq phrases'];
    const before = batchCount();
    const out = await Promise.all(texts.map(x => translate(x, 'fr-FR', 'en-US')));
    assert.deepEqual(out, texts.map(x => x.toUpperCase()));
    assert.equal(calls.length, 1, JSON.stringify(calls));
    assert.equal(calls[0].to, 'g5');
    assert.deepEqual(calls[0].qs, texts);
    assert.equal(batchCount() - before, 5);
  } finally { globalThis.fetch = real; }
});

test('deux paires de langues en même temps : une demande par paire ; la même phrase deux fois : une seule fois', async () => {
  const real = globalThis.fetch;
  try {
    const calls = fakeGoogle();
    const out = await Promise.all([
      translate('bonjour paire', 'fr-FR', 'en-US'), translate('au revoir paire', 'fr-FR', 'en-US'),
      translate('hola par', 'es-ES', 'en-US'), translate('adiós par', 'es-ES', 'en-US'),
      translate('bonjour paire', 'fr-FR', 'en-US'),
    ]);
    assert.deepEqual(out, ['BONJOUR PAIRE', 'AU REVOIR PAIRE', 'HOLA PAR', 'ADIÓS PAR', 'BONJOUR PAIRE']);
    assert.equal(calls.length, 2, JSON.stringify(calls));
    assert.deepEqual(calls.map(c => c.pair).sort(), ['es>en', 'fr>en']);
    assert.ok(calls.every(c => c.qs.length === 2));
  } finally { globalThis.fetch = real; }
});

test('une phrase seule part comme avant (pas d’attente de groupe)', async () => {
  const real = globalThis.fetch;
  try {
    const calls = fakeGoogle();
    const t0 = Date.now();
    assert.equal(await translate('toute seule', 'fr-FR', 'de-DE'), 'TOUTE SEULE');
    assert.ok(Date.now() - t0 < 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].qs.length, 1);
  } finally { globalThis.fetch = real; }
});

test('la demande groupée échoue : chaque phrase repart seule, rien n’est perdu', async () => {
  const real = globalThis.fetch;
  try {
    const calls = fakeGoogle({ g5: 'fail' });
    const texts = ['échec un', 'échec deux', 'échec trois'];
    const out = await Promise.all(texts.map(x => translate(x, 'fr-FR', 'it-IT')));
    assert.deepEqual(out, texts.map(x => x.toUpperCase()));
    assert.equal(calls.filter(c => c.qs.length > 1).length, 1);
    assert.equal(calls.filter(c => c.qs.length === 1).length, 3);
  } finally { globalThis.fetch = real; }
});

test('la demande groupée tarde : les phrases repartent seules après BATCH_WAIT, la première réponse gagne', async () => {
  const real = globalThis.fetch;
  try {
    const W = batchWait();
    assert.equal(W, BATCH_WAIT, 'adresse rapide : 0,8 s');
    const calls = fakeGoogle({ delay: W + 1500 });
    const t0 = Date.now();
    const out = await Promise.all(['lente un', 'lente deux'].map(x => translate(x, 'fr-FR', 'nl-NL')));
    const ms = Date.now() - t0;
    assert.deepEqual(out, ['LENTE UN', 'LENTE DEUX']);
    assert.ok(ms >= W - 20 && ms < W + 1000, 'réponse en ' + ms + ' ms');
    assert.equal(calls.filter(c => c.qs.length === 1).length, 2);
  } finally { globalThis.fetch = real; }
});

test('« Jamais Google » : aucune demande, pas même celle qui ouvre la connexion', async () => {
  const real = globalThis.fetch;
  try {
    const calls = fakeGoogle();
    setStrict(true);
    warm('fr-FR');
    await assert.rejects(Promise.all(['strict un', 'strict deux'].map(x => translate(x, 'fr-FR', 'pt-PT'))));
    await sleep(20);
    assert.equal(calls.length, 0, JSON.stringify(calls));
  } finally { setStrict(false); globalThis.fetch = real; }
});

test('fils de calcul : 3 sur iPhone, iPad et Mac avec Safari (qui annoncent 4 cœurs ou 2), sinon le choix du moteur', () => {
  const nav = (userAgent, hardwareConcurrency) => ({ userAgent, hardwareConcurrency });
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const CRIOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0 Mobile/15E148 Safari/604.1';
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
  const MACCHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
  assert.equal(threadsFor(nav(IPHONE, 4), true), 3);
  assert.equal(threadsFor(nav(IPHONE, 2), true), 3, 'iPhone d’avant : annonce 2');
  assert.equal(threadsFor(nav(CRIOS, 4), true), 3, 'Chrome sur iPhone, c’est Safari dedans');
  assert.equal(threadsFor(nav(MAC, 4), true), 3, 'iPad en mode ordinateur, ou petit Mac');
  assert.equal(threadsFor(nav(MAC, 8), true), 0, '8 cœurs annoncés : le moteur en prend déjà 4');
  assert.equal(threadsFor(nav(IPHONE, 4), false), 0, 'sans isolation, un seul fil possible');
  assert.equal(threadsFor(nav(MACCHROME, 4), true), 0);
  assert.equal(threadsFor(nav(ANDROID, 8), true), 0);
  const env = { backends: { onnx: { wasm: { numThreads: 0 } } } };
  assert.equal(useCores(env), env, 'sans navigateur (ici) : rien ne change');
  assert.equal(env.backends.onnx.wasm.numThreads, 0);
});

test('notre moteur : une traduction ne dépasse jamais la mesure de sa phrase (une boucle ne dure plus 256 mots)', async () => {
  assert.equal(MT.maxTokens('Bonjour.'), 24 + 12);
  assert.equal(MT.maxTokens('x'.repeat(1000)), 256);
  const sent = [];
  MT._setWorker(() => {
    const w = { terminate() {} };
    w.postMessage = m => { sent.push(m); setTimeout(() => w.onmessage({ data: { id: m.id, type: 'done', ok: true, text: m.op === 'tr' ? 'Hello everyone.' : '' } }), 1); };
    return w;
  });
  await MT.install(['fr-en']);
  assert.equal(await MT.translateOwn('Bonjour à tous.', 'fr-FR', 'en-US'), 'Hello everyone.');
  const tr = sent.find(m => m.op === 'tr');
  assert.equal(tr.max, MT.maxTokens('Bonjour à tous.'));
  await MT.remove(['fr-en']);
});

test('vérification d’un fichier gardé : trouvé directement par sa version (Safari ne relit plus toute la réserve)', async () => {
  const { keepOffline, pin, cacheKey } = await import('../js/hub.js');
  const store = new Map(), log = [];
  const res = (n) => ({ ok: true, status: 200, headers: new Map([['content-length', String(n)]]) });
  store.set(cacheKey('Xenova/opus-mt-fr-en', 'abc123', 'tokenizer_config.json'), res(42));
  store.set(cacheKey('onnx-community/autre', 'zzz', 'tokenizer_config.json'), res(7));
  const realCaches = globalThis.caches;
  globalThis.caches = { open: async () => ({
    keys: async () => { log.push('keys'); return [...store.keys()].map(url => ({ url })); },
    match: async k => { log.push('match ' + (k.url || k)); return store.get(k.url || k); },
  }) };
  try {
    const net = [];
    const env = keepOffline({ fetch: async u => { net.push(String(u)); return { ok: false, status: 404 }; } });
    const range = { headers: new Headers({ Range: 'bytes=0-0' }) };
    pin('Xenova/opus-mt-fr-en', 'abc123');
    const a = await env.fetch('https://huggingface.co/Xenova/opus-mt-fr-en/resolve/main/tokenizer_config.json', range);
    assert.equal(a.headers.get('content-length'), '42');
    assert.ok(!log.includes('keys'), 'pas de liste : ' + log.join(', '));
    assert.equal(net.length, 0);
    // fichier absent de la réserve (modèle épinglé) : internet, sans liste non plus
    log.length = 0;
    await env.fetch('https://huggingface.co/Xenova/opus-mt-fr-en/resolve/main/preprocessor_config.json', range);
    assert.ok(!log.includes('keys'));
    assert.equal(net.length, 1);
    // modèle sans version connue : la liste, comme avant
    log.length = 0;
    const b = await env.fetch('https://huggingface.co/onnx-community/autre/resolve/main/tokenizer_config.json', range);
    assert.equal(b.headers.get('content-length'), '7');
    assert.ok(log.includes('keys'));
  } finally { globalThis.caches = realCaches; }
});
