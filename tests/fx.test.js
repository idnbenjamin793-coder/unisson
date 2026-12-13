// Filtres de la caméra : rendus de couleur bien formés, effets du visage réalistes (plus de dessins d'animaux).
// (Le rendu lui-même — WebGL, suivi du visage, découpage de la personne — est vérifié dans le navigateur par l'e2e.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, FACES, cssOf, OVAL, LIPS_OUT, LIPS_IN } from '../js/fx.js';

test('dix rendus de couleur, chacun avec un nom unique et une solution de secours sans WebGL', () => {
  assert.equal(COLORS.length, 10);
  assert.equal(new Set(COLORS.map(c => c.id)).size, 10);
  assert.equal(COLORS[0].id, '', 'le premier est « Normal » (aucun rendu)');
  for (const c of COLORS.slice(1)) assert.ok(c.css && c.css !== 'none', c.id + ' a une approximation CSS');
  assert.equal(cssOf(''), 'none');
  assert.equal(cssOf('inconnu'), 'none');
});

test('réglages dans des limites raisonnables (un rendu réaliste, jamais excessif)', () => {
  for (const { id, p } of COLORS.slice(1)) {
    const inR = (v, lo, hi) => v === undefined || (v >= lo && v <= hi);
    assert.ok(inR(p.exp, -0.3, 0.3), id + ' exposition');
    assert.ok(inR(p.temp, -0.6, 0.6), id + ' température');
    assert.ok(inR(p.con, -0.2, 0.45), id + ' contraste');
    assert.ok(inR(p.fade, 0, 0.12), id + ' voile');
    assert.ok(inR(p.sat, 0.75, 1.2), id + ' saturation');
    assert.ok(inR(p.vib, 0, 0.4), id + ' couleurs ternes renforcées');
    assert.ok(inR(p.bloom, 0, 0.5), id + ' halo');
    assert.ok(inR(p.grain, 0, 0.07), id + ' grain');
    assert.ok(inR(p.vig, 0, 0.5), id + ' vignettage');
    for (const t of [p.sh, p.hi]) if (t) assert.ok(t.length === 3 && t.every(x => Math.abs(x) <= 0.07), id + ' teintes ombres / lumières');
  }
});

test('les rendus utilisés ailleurs existent toujours (noir et blanc des appels, rétro)', () => {
  for (const id of ['bw', 'retro', 'gold']) assert.ok(COLORS.some(c => c.id === id), id);
});

test('effets du visage : réalistes, plus de chien, chat, lapin ni couronne', () => {
  const ids = FACES.map(f => f.id);
  assert.deepEqual(ids, ['', 'skin', 'glow', 'lips', 'freckles', 'shades', 'studio', 'blur']);
  for (const old of ['dog', 'cat', 'bunny', 'crown', 'hearts', 'flowers']) assert.ok(!ids.includes(old), old);
});

test('contours du maillage du visage : bons points (MediaPipe, 478 points)', () => {
  assert.equal(OVAL.length, 36); assert.equal(LIPS_OUT.length, 20); assert.equal(LIPS_IN.length, 20);
  for (const i of [...OVAL, ...LIPS_OUT, ...LIPS_IN]) assert.ok(Number.isInteger(i) && i >= 0 && i < 478);
  assert.equal(new Set(OVAL).size, OVAL.length);
});
