// Les textes de l'interface dans toutes les langues (fichiers i18n/*.json préparés par tools/gen-i18n.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEYS, HINTS, FIXED, toMT, fromMT, _dicts } from '../js/i18n.js';
import { LANGS } from '../js/voice.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'i18n');
const vars = s => (s.match(/\{\w+\}/g) || []).sort().join();

test('français et anglais complets, mêmes variables', () => {
  const { FR, EN } = _dicts;
  assert.deepEqual(Object.keys(EN).sort(), Object.keys(FR).sort());
  for (const k of KEYS) assert.equal(vars(EN[k]), vars(FR[k]), k);
  for (const k of Object.keys(HINTS)) { assert.ok(KEYS.includes(k), 'indice pour une clé inconnue : ' + k); assert.equal(vars(HINTS[k]), vars(EN[k]), 'variables de l’indice ' + k); }
  for (const [l, m] of Object.entries(FIXED)) for (const k of Object.keys(m)) { assert.ok(KEYS.includes(k), 'correction pour une clé inconnue : ' + k); assert.equal(vars(m[k]), vars(EN[k]), 'variables de la correction ' + l + ' ' + k); }
});

test('préparation pour la traduction automatique', () => {
  const j = toMT('ob.n2');
  assert.equal(j.s, '{0} hears it in {1}');
  assert.equal(fromMT('ob.n2', '{0} lo escucha en {1}', j.names, 'es'), '{name} lo escucha en {lang}');
  assert.equal(fromMT('ob.n1', 'Hablas {idioma}', toMT('ob.n1').names), null, 'variable abîmée : écartée');
  assert.equal(fromMT('nav.live', 'En vivo (transmisión en vivo)', []), 'En vivo');
  assert.equal(fromMT('ob.start', 'empezar', [], 'es'), 'Empezar');
  assert.equal(fromMT('g.ok', 'DE ACUERDO', []), 'OK');
  assert.ok(toMT('lv.noSR').s.includes('{9}') && fromMT('lv.noSR', 'Abre {9} en Chrome.', []) === 'Abre Multichat en Chrome.');
});

test('un fichier vérifié pour chaque langue de l’application', () => {
  const tls = [...new Set(LANGS.map(([, tl]) => tl))].filter(tl => tl !== 'en' && tl !== 'fr');
  const { EN } = _dicts;
  let total = 0, kept = 0;
  for (const tl of tls) {
    const f = path.join(DIR, tl + '.json');
    assert.ok(fs.existsSync(f), 'fichier manquant : ' + tl);
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const [k, v] of Object.entries(d)) {
      if (k === '_v') continue;
      assert.ok(KEYS.includes(k), `${tl} : clé inconnue ${k}`);
      assert.equal(typeof v, 'string'); assert.ok(v.trim(), `${tl} : ${k} vide`);
      assert.equal(vars(v), vars(EN[k]), `${tl} : variables de ${k} → ${v}`);
      assert.ok(!/\{\d\}/.test(v), `${tl} : variable non remise dans ${k} → ${v}`);
      if (HINTS[k]) assert.ok(!/[(（]/.test(v) || /[(（]/.test(EN[k]), `${tl} : indice resté dans ${k} → ${v}`);
    }
    total += KEYS.length; kept += Object.keys(d).length - 1;
  }
  assert.ok(kept / total > 0.97, `au moins 97 % des textes traduits (${kept}/${total})`);
});
