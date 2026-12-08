// Voix ressemblante : mesure de la voix (hauteur, débit), choix et réglage de la voix du téléphone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pitchOf, steadyPitch, measureSamples, VoiceStats, cleanVf, mergeVf, describeVf, genderOf, oddVoice, shapeFor, wantGender, cloudShift, SR_MID } from '../js/timbre.js';
import { cleanMsg } from '../js/net.js';
import { cleanPost, CHUNK } from '../js/board.js';

// Une « voix » de synthèse : un son riche en harmoniques à la hauteur f0, avec syl syllabes par seconde
// et une pause d'une demi-seconde toutes les 2 secondes.
function voice(f0, { rate = 48000, sec = 1, syl = 0, amp = 0.3 } = {}) {
  const n = Math.round(rate * sec), x = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    ph += 2 * Math.PI * f0 * (1 + 0.01 * Math.sin(2 * Math.PI * 5 * t)) / rate;
    let s = 0; for (let h = 1; h <= 12; h++) s += Math.sin(h * ph) / h;
    const pause = syl && t % 2.5 > 2;
    const env = !syl ? 1 : pause ? 0 : Math.pow(Math.abs(Math.sin(Math.PI * syl * t)), 1.5);
    x[i] = amp * 0.5 * s * env;
  }
  return x;
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≉ ${b} (±${tol})`);

test('hauteur : voix graves et aiguës, à 48 kHz et 44,1 kHz', () => {
  for (const rate of [48000, 44100]) for (const f of [85, 110, 150, 210, 300]) {
    near(pitchOf(voice(f, { rate, sec: 2048 / rate }), rate), f, f * 0.02, `${f} Hz à ${rate}`);
  }
});

test('hauteur : silence et souffle ne donnent rien', () => {
  assert.equal(pitchOf(new Float32Array(2048), 48000), 0);
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  const noise = Float32Array.from({ length: 2048 }, () => rnd() * 0.4);
  assert.equal(pitchOf(noise, 48000), 0);
});

test('les erreurs d’octave sont écartées', () => {
  near(steadyPitch([120, 121, 240, 119, 60, 122, 118, 0, 0]), 120, 2);
  assert.equal(steadyPitch([]), 0);
});

test('une voix entière : hauteur et débit retrouvés, plus vite = plus de syllabes', () => {
  const lent = measureSamples(voice(118, { sec: 10, syl: 3 }), 48000);
  const vif = measureSamples(voice(118, { sec: 10, syl: 6 }), 48000);
  const femme = measureSamples(voice(215, { sec: 10, syl: 4.5 }), 48000);
  for (const r of [lent, vif, femme]) assert.ok(r, 'mesure obtenue');
  near(lent.f0, 118, 5); near(femme.f0, 215, 8);
  near(lent.sr, 3, 0.8, 'lent'); near(vif.sr, 6, 1.2, 'vif');
  assert.ok(vif.sr > lent.sr + 1.5);
  assert.ok(lent.sec >= 5 && lent.sec <= 9, 'temps de parole sans les pauses : ' + lent.sec);
  assert.equal(wantGender(lent), 'm'); assert.equal(wantGender(femme), 'f');
});

test('ce qui n’est pas ma voix ne compte pas (traduction lue, autre personne)', () => {
  const st = new VoiceStats(), x = voice(120, { sec: 6, syl: 4 }), y = voice(260, { sec: 6, syl: 4 }), hop = 1200;
  for (let e = 2048; e <= x.length; e += hop) {
    st.frame(x.subarray(e - 2048, e), 48000, true);
    st.frame(y.subarray(e - 2048, e), 48000, false); // en même temps, une voix aiguë qu'on ne doit pas mesurer
  }
  near(st.read().f0, 120, 5);
  assert.equal(measureSamples(new Float32Array(48000 * 3), 48000), null, 'rien entendu : pas de mesure');
});

test('profil : nettoyé, fusionné, décrit', () => {
  assert.deepEqual(cleanVf({ f0: 118.4, sr: 4.46, x: 'piège' }), { f0: 118, sr: 4.5 });
  for (const b of [null, 'x', { f0: 30, sr: 4 }, { f0: 500, sr: 4 }, { f0: 120, sr: 0.5 }, { f0: '120', sr: 'a' }, { f0: NaN, sr: 4 }]) assert.equal(cleanVf(b), null);
  assert.deepEqual(mergeVf(null, { f0: 120, sr: 4, sec: 6 }), { f0: 120, sr: 4, sec: 6 });
  const m = mergeVf({ f0: 120, sr: 4, sec: 30 }, { f0: 130, sr: 5, sec: 10 });
  assert.equal(m.f0, 123); assert.equal(m.sr, 4.3); assert.equal(m.sec, 40);
  assert.deepEqual(describeVf({ f0: 95, sr: 3 }), { pitch: 'vlow', pace: 'slow' });
  assert.deepEqual(describeVf({ f0: 160, sr: SR_MID }), { pitch: 'mid', pace: 'normal' });
  assert.deepEqual(describeVf({ f0: 260, sr: 6 }), { pitch: 'vhigh', pace: 'fast' });
});

test('homme ou femme, d’après le nom de la voix', () => {
  const g = n => genderOf({ name: n });
  assert.equal(g('Microsoft Denise Online (Natural) - French (France)'), 'f');
  assert.equal(g('Microsoft Henri Online (Natural) - French (France)'), 'm');
  assert.equal(g('Microsoft Hortense - French (France)'), 'f');
  assert.equal(g('Microsoft Paul - French (France)'), 'm');
  assert.equal(g('Google UK English Female'), 'f');
  assert.equal(g('Google UK English Male'), 'm');
  assert.equal(g('Amélie'), 'f'); assert.equal(g('Thomas'), 'm'); assert.equal(g('Ting-Ting'), 'f');
  assert.equal(g('Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)'), 'f');
  assert.equal(g('Microsoft Avri Online (Natural) - Hebrew (Israel)'), 'm');
  assert.equal(g('Google français'), ''); assert.equal(g('Google Deutsch'), '');
  assert.ok(oddVoice({ name: 'Bells' }) > oddVoice({ name: 'Grandma (French (France))' }));
  assert.equal(oddVoice({ name: 'Amélie' }), 0);
});

test('réglage : hauteur et vitesse proches de la personne, sans excès', () => {
  const homme = { f0: 118, sr: SR_MID }, femme = { f0: 230, sr: 6 };
  near(shapeFor(homme, 'm').pitch, 0.98, 0.02);
  assert.equal(shapeFor(homme, 'f').pitch, 0.7);   // voix de femme seulement : on descend, sans la déformer
  near(shapeFor(femme, 'f').pitch, 1.12, 0.02);
  assert.equal(shapeFor(homme, 'm').rate, 1);
  assert.ok(shapeFor(femme, 'f').rate > 1 && shapeFor(femme, 'f').rate <= 1.15);
  assert.equal(shapeFor({ f0: 120, sr: 1.5 }, 'm').rate, 0.88);
  assert.equal(shapeFor(null), null);
  assert.ok(cloudShift(homme) < 1 && cloudShift(homme) >= 0.84); assert.equal(cloudShift(null), 1);
});

test('la voix voyage avec mon « bonjour » et mes publications, nettoyée', () => {
  const hello = cleanMsg({ t: 'hello', id: 'a1', from: 'u1', name: 'A', lang: 'fr-FR', vf: { f0: 121.6, sr: 4.44 } }, () => true);
  assert.deepEqual(hello.vf, { f0: 122, sr: 4.4 });
  assert.equal(cleanMsg({ t: 'hello', id: 'a1', from: 'u1', vf: { f0: 9999, sr: 4 } }, () => true).vf, undefined);
  const now = Date.now(), post = { v: 1, id: 'm1', uid: 'u1', by: 'alice.t', lang: 'fr-FR', ts: now - 5, mt: 'image/jpeg', n: 1, size: CHUNK - 1 };
  assert.deepEqual(cleanPost({ ...post, vf: { f0: 210, sr: 5 } }, { now }).vf, { f0: 210, sr: 5 });
  assert.equal(cleanPost({ ...post, vf: '<script>' }, { now }).vf, undefined);
});

/* ---------- Le lecteur : quelle voix pour qui ---------- */
const spoken = [];
const VOICES = [
  { name: 'Microsoft Denise Online (Natural) - French (France)', lang: 'fr-FR' },
  { name: 'Microsoft Henri Online (Natural) - French (France)', lang: 'fr-FR' },
  { name: 'Microsoft Hortense - French (France)', lang: 'fr-FR' },
  { name: 'Bells', lang: 'fr-FR' },
  { name: 'Microsoft Zira - English (United States)', lang: 'en-US' },
];
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.speechSynthesis = {
  speaking: false, getVoices: () => VOICES, addEventListener() {}, cancel() {},
  speak(u) { spoken.push(u); setTimeout(() => { u.onstart?.(); u.onend?.(); }, 2); },
};
const { Speaker } = await import('../js/voice.js');

test('le lecteur choisit une voix d’homme pour une voix grave, de femme pour une voix aiguë', async () => {
  const sp = new Speaker();
  sp.setProfile('jake', { f0: 115, sr: 5.2 }); sp.setProfile('yuki', { f0: 228, sr: 4.4 });
  await sp.say('Bonjour à tous.', 'fr-FR', 'jake');
  await sp.say('Bonjour à tous.', 'fr-FR', 'yuki');
  const [a, b] = spoken.splice(0);
  assert.match(a.voice.name, /Henri/); assert.match(b.voice.name, /Denise/);
  near(a.pitch, 115 / 120, 0.02); assert.ok(a.rate > 1, 'Jake parle vite : ' + a.rate);
  near(b.pitch, 228 / 205, 0.02); near(b.rate, 1, 0.01);
  // anglais : une seule voix (de femme) ; pour Jake, elle descend
  await sp.say('Hello there.', 'en-US', 'jake');
  const c = spoken.pop(); assert.match(c.voice.name, /Zira/); assert.equal(c.pitch, 0.7);
});

test('voix ressemblante coupée : comme avant (hauteur selon la personne), sauf pour l’essai', async () => {
  const sp = new Speaker();
  sp.setProfile('jake', { f0: 115, sr: 5.2 }); sp.setProfile('!try', { f0: 115, sr: 5.2 });
  sp.likeness = false;
  await sp.say('Salut.', 'fr-FR', 'jake');
  const a = spoken.pop();
  assert.ok(/Denise|Henri/.test(a.voice.name)); assert.ok(a.pitch >= 0.92 && a.pitch <= 1.07); assert.equal(a.rate, 1);
  await sp.say('Salut.', 'fr-FR', '!try');
  assert.match(spoken.pop().voice.name, /Henri/);
  // sans profil : jamais une voix « pour rire »
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) await sp.say('x', 'fr-FR', k);
  assert.ok(spoken.splice(0).every(u => u.voice.name !== 'Bells'));
});

/* ---------- Sur téléphone : la voix en ligne d'abord, celle du système en secours ---------- */
let cloudOk = true;
const played = [];
globalThis.Audio = class {
  play() {
    played.push(this.src);
    setTimeout(() => { if (cloudOk) { this.onplaying?.(); this.onended?.(); } else this.onerror?.(); }, 2);
    return Promise.resolve();
  }
  pause() {}
};

test('voix en ligne d’abord quand on le demande (téléphone), et la voix du système si elle échoue', async () => {
  const sp = new Speaker();
  sp.setProfile('jake', { f0: 115, sr: 5.2 });
  spoken.length = 0; played.length = 0; cloudOk = true;
  await sp.say('Bonjour à tous.', 'fr-FR', 'jake', { cloud: true });
  assert.equal(played.length, 1); assert.match(played[0], /translate_tts.*tl=fr.*Bonjour/);
  assert.equal(spoken.length, 0, 'la voix du système n’a pas parlé en plus');
  cloudOk = false;
  await sp.say('Il fait beau.', 'fr-FR', 'jake', { cloud: true });
  assert.equal(played.length, 2);
  assert.equal(spoken.length, 1, 'la voix du système prend le relais'); assert.match(spoken[0].voice.name, /Henri/);
  // sans la demande : la voix du système, comme avant
  await sp.say('Salut.', 'fr-FR', 'jake');
  assert.equal(played.length, 2); assert.equal(spoken.length, 2);
  cloudOk = true;
});

test('une voix du système qui rate une fois n’est pas abandonnée ; deux fois, si', async () => {
  const real = globalThis.speechSynthesis;
  let fail = true;
  globalThis.speechSynthesis = { ...real, speak(u) { if (fail) setTimeout(() => u.onerror?.({ error: 'synthesis-failed' }), 2); else real.speak(u); } };
  try {
    const sp = new Speaker();
    spoken.length = 0; played.length = 0;
    await sp.say('Un.', 'fr-FR', 'a');
    assert.equal(played.length, 1, 'ratée : la phrase passe par la voix en ligne'); assert.equal(sp.synthDead, false);
    fail = false;
    await sp.say('Deux.', 'fr-FR', 'a');
    assert.equal(spoken.length, 1, 'elle revient'); assert.equal(sp.mutes, 0);
    fail = true;
    await sp.say('Trois.', 'fr-FR', 'a'); await sp.say('Quatre.', 'fr-FR', 'a');
    assert.equal(sp.synthDead, true, 'deux ratés de suite : voix en ligne seulement');
    // même abandonnée, elle sert encore si la voix en ligne échoue
    fail = false; cloudOk = false; spoken.length = 0;
    await sp.say('Cinq.', 'fr-FR', 'a');
    assert.equal(spoken.length, 1);
    // arrêtée par nous : ce n'est pas un raté
    const sp2 = new Speaker();
    globalThis.speechSynthesis.speak = u => setTimeout(() => u.onerror?.({ error: 'interrupted' }), 2);
    sp2.synth = globalThis.speechSynthesis; played.length = 0;
    await sp2.say('Six.', 'fr-FR', 'a');
    assert.equal(played.length, 0); assert.equal(sp2.mutes, 0);
  } finally { globalThis.speechSynthesis = real; cloudOk = true; }
});

test('mesure : le lecteur signale une seule fois le vrai début du son (voix du système ou en ligne)', async () => {
  const sp = new Speaker();
  let n = 0;
  cloudOk = true;
  await sp.say('Une phrase. Puis une autre.', 'fr-FR', 'm1', { cloud: true, onstart: () => n++ });
  assert.equal(n, 1, 'en ligne : une fois, même en plusieurs morceaux');
  n = 0;
  await sp.say('Encore une.', 'fr-FR', 'm1', { onstart: () => n++ });
  assert.equal(n, 1, 'voix du système : une fois');
  n = 0; cloudOk = false;
  await sp.say('Sans réseau.', 'fr-FR', 'm1', { cloud: true, onstart: () => n++ });
  assert.equal(n, 1, 'en ligne refusée, la voix du système démarre : une fois');
  cloudOk = true;
});
