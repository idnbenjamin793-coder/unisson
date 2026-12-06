// Ce que je dis dans ma vidéo, écrit tout seul : préparation du son, découpage en phrases, langue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toMono16k, loud, linesOf, whisperLang, RATE } from '../js/stt.js';

const tone = (f, sr, sec, amp = 0.3) => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => amp * Math.sin(2 * Math.PI * f * i / sr));

test('le son de la vidéo passe en une piste à 16 kHz, sans changer de durée ni de hauteur', () => {
  for (const sr of [48000, 44100, 16000, 8000]) {
    const x = tone(440, sr, 1), y = toMono16k([x, x], sr);
    assert.ok(Math.abs(y.length - RATE) <= 1, `${sr} Hz → ${y.length} points`);
    let cross = 0; for (let i = 1; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0) cross++;
    assert.ok(Math.abs(cross - 440) <= 3, `${sr} Hz : 440 Hz retrouvés (${cross})`);
  }
  // deux pistes opposées s'annulent ; une seule piste est copiée (on ne touche pas au son d'origine)
  const a = tone(300, 16000, 0.1), b = a.map(v => -v);
  assert.ok(toMono16k([a, b], 16000).every(v => Math.abs(v) < 1e-6));
  const c = toMono16k([a], 16000); c[0] = 9; assert.notEqual(a[0], 9);
  assert.equal(toMono16k([new Float32Array(0)], 48000).length, 0);
  assert.equal(toMono16k([tone(200, 16000, 400)], 16000).length, RATE * 180, 'trois minutes au plus');
});

test('une vidéo muette n’a rien à écrire', () => {
  assert.equal(loud(new Float32Array(RATE * 3)), false);
  assert.equal(loud(tone(200, RATE, 3, 0.004)), false, 'souffle très faible');
  assert.equal(loud(tone(200, RATE, 0.2)), false, 'trop court');
  assert.equal(loud(tone(200, RATE, 3)), true);
});

test('les morceaux de Whisper deviennent des phrases, chacune à son moment', () => {
  const l = linesOf([
    [0, 4.9, ' Bonjour à tous, je suis à Paris et il fait très beau aujourd\'hui.'],
    [5.4, 11.2, ' Ce soir, je vais au restaurant. Avec mes amis !'],
  ]);
  assert.deepEqual(l.map(x => x[1]), ['Bonjour à tous, je suis à Paris et il fait très beau aujourd\'hui.', 'Ce soir, je vais au restaurant.', 'Avec mes amis !']);
  assert.equal(l[0][0], 0); assert.equal(l[1][0], 5.4);
  assert.ok(l[2][0] > 8 && l[2][0] < 11.2, 'la 2e phrase du morceau commence plus tard : ' + l[2][0]);
});

test('ce que Whisper invente sur du silence ou de la musique est écarté', () => {
  const l = linesOf([
    [0, 2, ' [Musique]'], [2, 3, ' ♪ ♪'], [3, 5, ' Sous-titres réalisés par la communauté d\'Amara.org'],
    [5, 7, ' Salut !'], [7, 9, ' Salut !'], [9, 10, ' (rires) On y va.'], [10, null, ' Thanks for watching!'], [11, 12, ' ...'],
  ]);
  assert.deepEqual(l, [[5, 'Salut !'], [9, 'On y va.']]);
  assert.deepEqual(linesOf(null), []);
  assert.equal(linesOf(Array.from({ length: 60 }, (_, i) => [i, i + 1, 'Phrase ' + i + '.'])).length, 40, '40 phrases au plus');
  assert.equal(linesOf([[0, 1, 'x'.repeat(500)]])[0][1].length, 300);
});

test('la langue de l’appli → celle de Whisper', () => {
  assert.equal(whisperLang('fr-FR'), 'fr'); assert.equal(whisperLang('en-US'), 'en');
  assert.equal(whisperLang('iw-IL'), 'he'); assert.equal(whisperLang('he-IL'), 'he');
  assert.equal(whisperLang('zh-CN'), 'zh'); assert.equal(whisperLang('fil-PH'), 'tl');
  assert.equal(whisperLang(''), '');
});
