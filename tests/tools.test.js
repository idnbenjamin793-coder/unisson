// Les bancs de mesure (tools/) : leurs calculs doivent être justes, et un réglage faux doit se voir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chrf } from '../tools/chrf.mjs';
import { degrade, NETS } from '../tools/bench-core.mjs';

test('chrF : identique = 100, rien en commun = 0, valeur calculée à la main', () => {
  assert.equal(chrf('Bonjour, tu m’entends ?', 'Bonjour, tu m’entends ?'), 100);
  assert.equal(chrf('abc', 'xyz'), 0);
  assert.equal(chrf('', 'abc'), 0);
  // « abc » contre « abd » : n=1 → 2/3, n=2 → 1/2, n=3 → 0 (n=4 à 6 : aucun n-gramme, ignorés) ; moyenne 7/18, précision = rappel
  assert.ok(Math.abs(chrf('abc', 'abd') - 100 * 7 / 18) < 1e-9);
  assert.equal(chrf('a b c', 'abc'), 100, 'les espaces ne comptent pas');
  assert.ok(chrf('Hello', 'hello') < 100, 'sensible à la casse, comme la version d’origine');
  // β = 2 : le rappel pèse plus que la précision (une traduction qui oublie un morceau perd plus qu’une qui en ajoute)
  const ref = 'on se retrouve demain a dix heures', court = 'on se retrouve demain', long = 'on se retrouve demain a dix heures devant la gare du nord';
  assert.ok(chrf(long, ref) > chrf(court, ref));
});

test('réseau dégradé : un nom inconnu est refusé (sinon il serait mesuré « bon » sous un autre nom)', () => {
  assert.throws(() => degrade('3gg'), /réseau inconnu/);
  assert.throws(() => degrade('constructor'), /réseau inconnu/);
  assert.equal(typeof degrade('bon'), 'function', 'le réseau normal ne change rien');
  assert.ok(NETS['4g'] && NETS['3g'] && NETS.mauvais);
});
