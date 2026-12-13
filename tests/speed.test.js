// Vitesse : le relais Google (la plus rapide d'abord, la seconde lancée tôt) et la voix en ligne préparée d'avance.
import test from 'node:test';
import assert from 'node:assert/strict';

// Faux lecteur audio (Node n'en a pas) : on note ce qui est chargé et joué.
class FakeAudio {
  constructor() { FakeAudio.all.push(this); this.loads = 0; this.plays = 0; this._src = ''; }
  set src(v) { this._src = v; this.srcSets = (this.srcSets || 0) + 1; }
  get src() { return this._src; }
  load() { this.loads++; }
  pause() { this.paused = true; }
  play() {
    this.plays++;
    if (/^data:/.test(this._src)) return Promise.resolve();
    setTimeout(() => this.onplaying?.(), 5); setTimeout(() => this.onended?.(), 15);
    return Promise.resolve();
  }
}
FakeAudio.all = [];
globalThis.Audio = FakeAudio;
const { translate, relayOrder, HEDGE_MS, Speaker } = await import('../js/voice.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const json = d => ({ ok: true, status: 200, json: async () => d });
const slow = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));

test('traduction : si la 1re adresse tarde, la 2e part après 0,35 s (au lieu de 0,9 s) et gagne', async () => {
  const real = globalThis.fetch, calls = [];
  try {
    globalThis.fetch = async url => {
      url = String(url); calls.push(url.includes('clients5') ? 'g5' : 'gtx');
      if (url.includes('translate.googleapis.com')) return slow(1500, json([[['Slow answer']]]));
      return json(['Quick answer']);
    };
    assert.equal(HEDGE_MS, 350);
    const t0 = Date.now();
    assert.equal(await translate('Bonjour la vitesse', 'fr-FR', 'en-US'), 'Quick answer');
    const ms = Date.now() - t0;
    assert.ok(ms >= HEDGE_MS - 20 && ms < 700, 'réponse en ' + ms + ' ms');
    assert.deepEqual(calls, ['gtx', 'g5']);
  } finally { globalThis.fetch = real; }
});

test('traduction : l’adresse la plus rapide passe devant pour les phrases suivantes', async () => {
  const real = globalThis.fetch, calls = [];
  try {
    globalThis.fetch = async url => {
      url = String(url); calls.push(url.includes('clients5') ? 'g5' : 'gtx');
      if (url.includes('translate.googleapis.com')) return slow(900, json([[['Slow']]]));
      return slow(40, json(['Fast']));
    };
    await sleep(1600); // la réponse lente du test précédent est arrivée : elle a été mesurée
    assert.equal(relayOrder()[0], 'viaGoogle5');
    calls.length = 0;
    const t0 = Date.now();
    assert.equal(await translate('Deuxième phrase rapide', 'fr-FR', 'en-US'), 'Fast');
    assert.ok(Date.now() - t0 < 250, 'sans attendre la lente : ' + (Date.now() - t0) + ' ms');
    assert.deepEqual(calls, ['g5'], 'la plus rapide seule');
  } finally { globalThis.fetch = real; }
});

test('traduction : une adresse qui échoue passe derrière', async () => {
  const real = globalThis.fetch, calls = [];
  try {
    globalThis.fetch = async url => {
      url = String(url); calls.push(url.includes('clients5') ? 'g5' : 'gtx');
      if (url.includes('clients5')) return { ok: false, status: 500, json: async () => ({}) };
      return json([[['From gtx']]]);
    };
    assert.equal(await translate('Troisième phrase', 'fr-FR', 'en-US'), 'From gtx');
    assert.equal(relayOrder()[0], 'viaGoogle');
  } finally { globalThis.fetch = real; }
});

test('voix en ligne préparée d’avance : la phrase part sur le lecteur qui l’a déjà chargée', async () => {
  FakeAudio.all = [];
  const sp = new Speaker(); // pas de voix du système sous Node : tout passe par la voix en ligne
  sp.unlock(); await sleep(5); // trois lecteurs débloqués au même geste
  assert.equal(sp.pool.filter(a => a._ok).length, 2);
  assert.equal(sp.willCloud('en-US', 'jake'), true);
  assert.equal(sp.prefetch('Nice to meet you.', 'en-US', 'jake'), true);
  const pre = sp.pool.find(a => /translate_tts/.test(a.src));
  assert.ok(pre && pre.loads === 1 && /q=Nice%20to%20meet%20you/.test(pre.src), 'le son est demandé tout de suite');
  assert.equal(sp.prefetch('Nice to meet you.', 'en-US', 'jake'), true, 'déjà préparé : rien de plus');
  assert.equal(pre.loads, 1);
  const sets = pre.srcSets;
  let started = false;
  await sp.say('Nice to meet you.', 'en-US', 'jake', { onstart: () => { started = true; } });
  assert.ok(started);
  assert.equal(pre.plays, 2, 'joué par le lecteur préparé (déblocage + lecture)');
  assert.equal(pre.srcSets, sets, 'sans recharger le son');
  assert.equal(sp.audio.plays, 1, 'le lecteur habituel n’a servi qu’au déblocage');
});

test('voix en ligne préparée : rien si le téléphone a une voix pour cette langue, et tout est oublié à l’arrêt', async () => {
  const sp = new Speaker();
  sp.unlock(); await sleep(5);
  sp.voices = [{ lang: 'fr-FR', name: 'Amélie' }];
  assert.equal(sp.willCloud('fr-FR', 'x'), false);
  assert.equal(sp.prefetch('Bonjour à toi.', 'fr-FR', 'x'), false, 'la voix du système sera utilisée : rien à préparer');
  assert.equal(sp.prefetch('Hello there.', 'en-US', 'x'), true, 'pas de voix anglaise : la voix en ligne est préparée');
  assert.equal(sp.pre.size, 1);
  sp.stop();
  assert.equal(sp.pre.size, 0);
  // lecteurs pas débloqués (iPhone sans geste) : on ne prépare rien plutôt que de risquer un son refusé
  const sp2 = new Speaker();
  assert.equal(sp2.prefetch('Hello there.', 'en-US', 'x'), false);
});
