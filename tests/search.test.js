import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, matches } from '../js/search.js';

test('recherche : sans accents ni majuscules, chaque mot doit se retrouver', () => {
  assert.equal(fold('Élodie  Brûlé'), 'elodie  brule');
  assert.ok(matches('elo', 'Élodie Martin @elodie.m'));
  assert.ok(matches('ÉLODIE mar', 'Élodie Martin @elodie.m'), 'plusieurs mots, dans n’importe quel ordre');
  assert.ok(matches('martin elodie', 'Élodie Martin'));
  assert.ok(!matches('elodie dupont', 'Élodie Martin'), 'tous les mots doivent y être');
  assert.ok(matches('@elodie', 'Élodie Martin @elodie.m'));
  assert.ok(matches('', 'n’importe quoi') && matches('   ', 'x'), 'rien tapé : tout');
});

test('recherche : hébreu avec ou sans signes de voyelles, thaï, japonais', () => {
  assert.ok(matches('שלום', 'שָׁלוֹם דוד'), 'avec les signes de voyelles');
  assert.ok(matches('שָׁלוֹם', 'שלום'), 'et dans l’autre sens');
  assert.ok(matches('日本', '日本語 ユキ'));
  assert.ok(!matches('ユキコ', '日本語 ユキ'));
});
