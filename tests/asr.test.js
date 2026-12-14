// Notre reconnaissance de la voix (js/asr.js) : le détecteur de parole, le son ramené à 16 kHz, le tri de ce que Whisper
// invente, et l'écoute complète avec un faux Whisper.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vad, Down16k, cleanText, OwnListener, asrReady, installAsr, _setWorker, ASR, RATE } from '../js/asr.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// du son de synthèse : du souffle léger (silence d'une pièce), ou une « voix » (son modulé, assez fort)
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const quiet = ms => Float32Array.from({ length: RATE * ms / 1000 }, () => (rnd() - 0.5) * 0.004);
const voice = ms => Float32Array.from({ length: RATE * ms / 1000 }, (_, i) => 0.2 * Math.sin(i * 2 * Math.PI * 220 / RATE) * (0.6 + 0.4 * Math.sin(i / 900)));
const join = (...a) => { const n = a.reduce((s, x) => s + x.length, 0), o = new Float32Array(n); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; };
function run(audio, opts) { const segs = []; let starts = 0; const v = new Vad({ onStart: () => starts++, onSegment: s => segs.push(s.length / RATE), ...opts }); for (let i = 0; i < audio.length; i += 2048) v.push(audio.subarray(i, i + 2048)); return { segs, starts, v }; }

test('une phrase entre deux silences : une seule phrase, avec le début gardé (pas de premier mot coupé)', () => {
  const { segs, starts } = run(join(quiet(1000), voice(1200), quiet(900)));
  assert.equal(starts, 1); assert.equal(segs.length, 1);
  assert.ok(segs[0] > 1.3 && segs[0] < 1.8, 'durée ' + segs[0].toFixed(2) + ' s (voix 1,2 s + 0,3 s avant + 0,1 s après)');
});

test('une courte respiration (200 ms) ne coupe pas la phrase ; une vraie pause (800 ms) en fait deux', () => {
  assert.equal(run(join(quiet(500), voice(800), quiet(200), voice(800), quiet(800))).segs.length, 1);
  assert.equal(run(join(quiet(500), voice(800), quiet(800), voice(800), quiet(800))).segs.length, 2);
});

test('un clic ou un bruit très court n’est pas une phrase', () => {
  const { segs } = run(join(quiet(800), voice(100), quiet(900)));
  assert.equal(segs.length, 0);
});

test('une très longue phrase part à la première petite pause après 7 s (on l’entend plus tôt), au plus tard à 12 s', () => {
  const a = run(join(quiet(300), voice(7500), quiet(250), voice(2000), quiet(800)));
  assert.equal(a.segs.length, 2); assert.ok(a.segs[0] >= 7 && a.segs[0] < 8.5, a.segs[0]);
  const b = run(join(quiet(300), voice(15000), quiet(800)));
  assert.ok(b.segs[0] <= 12.01, 'coupée à 12 s : ' + b.segs[0]);
});

test('le bruit de fond est appris : un fond plus fort ne déclenche pas de phrase', () => {
  const hum = ms => Float32Array.from({ length: RATE * ms / 1000 }, (_, i) => 0.008 * Math.sin(i / 7));
  assert.equal(run(join(hum(3000))).segs.length, 0);
});

test('son du micro ramené à 16 kHz (48 kHz et 44,1 kHz), bloc après bloc', () => {
  for (const rate of [48000, 44100]) {
    const d = new Down16k(rate); let n = 0;
    for (let k = 0; k < 20; k++) n += d.push(new Float32Array(4096).fill(0.5)).length;
    const want = 20 * 4096 * RATE / rate;
    assert.ok(Math.abs(n - want) < 3, rate + ' : ' + n + ' au lieu de ' + want);
  }
  const x = new Down16k(48000).push(Float32Array.from({ length: 4800 }, () => 0.25));
  assert.ok(x.every(v => Math.abs(v - 0.25) < 1e-6), 'le niveau est conservé');
});

test('ce que Whisper invente sur du bruit est jeté', () => {
  assert.equal(cleanText(' Bonjour à tous ! '), 'Bonjour à tous !');
  assert.equal(cleanText('[Musique]'), '');
  assert.equal(cleanText('Sous-titrage ST’ 501'), '');
  assert.equal(cleanText('Merci d’avoir regardé'), '');
  assert.equal(cleanText('...'), '');
  assert.equal(cleanText('(rires) On y va'), 'On y va');
});

// Faux Whisper : « écrit » une phrase selon la durée du son reçu
const sent = [];
_setWorker(() => {
  const w = { terminate() {} };
  w.postMessage = m => { sent.push(m); setTimeout(() => {
    if (m.op === 'load') { w.onmessage({ data: { id: m.id, type: 'progress', pct: 60 } }); w.onmessage({ data: { id: m.id, type: 'done', ok: true } }); }
    else w.onmessage({ data: { id: m.id, type: 'done', ok: true, text: m.audio.length / RATE > 1 ? ` Bonjour, je suis à Paris · ${m.lang}` : ' [Musique]' } });
  }, 5); };
  return w;
});

test('modèle à télécharger d’abord ; ensuite l’écoute écrit chaque phrase sur l’appareil', async () => {
  const L0 = new OwnListener({ lang: 'fr-FR', capture: false, onError: e => { L0.err = e; } });
  await L0.start();
  assert.equal(L0.err, 'asr-missing'); assert.equal(L0.state, 'off');
  const steps = []; await installAsr('fast', p => steps.push(p));
  assert.ok(asrReady('fast') && !asrReady('exact') && steps.includes(60));
  const got = [], parts = [];
  const L = new OwnListener({ lang: 'fr-FR', capture: false, onPartial: t => parts.push(t), onFinal: t => got.push(t) });
  await L.start();
  assert.equal(L.state, 'listening');
  L.push16k(join(quiet(600), voice(1500), quiet(800)));
  await sleep(50);
  assert.deepEqual(got, ['Bonjour, je suis à Paris · fr'], 'la langue part vers Whisper sous son code (fr)');
  assert.deepEqual(parts, ['…', ''], '« je parle » pendant la phrase, puis plus rien');
  // pause (la traduction est lue) : la fin de phrase en cours part, puis plus rien n'est écouté
  L.push16k(join(voice(1300)));
  L.pause(); assert.equal(L.state, 'paused');
  L.push16k(join(voice(1500), quiet(800)));
  await sleep(50);
  assert.equal(got.length, 2, 'la phrase coupée par la pause est écrite, rien pendant la pause');
  L.resume(); L.push16k(join(quiet(500), voice(600), quiet(900))); await sleep(50);
  assert.equal(got.length, 2, 'un bruit écrit « [Musique] » est jeté');
  L.stop(); assert.equal(L.state, 'off');
});

test('chaque modèle a une version figée', () => {
  for (const k of ['fast', 'exact']) assert.match(ASR[k].rev, /^[0-9a-f]{40}$/);
  assert.equal(ASR.exact.id, 'onnx-community/whisper-base', 'le même modèle que pour écrire les vidéos (un seul téléchargement)');
});
