// Le numéro de version affiché dans les réglages suit celui du cache (sw.js) : on n'en oublie pas un.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('la version des réglages = la version du cache', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8').match(/multichat-(v\d+)/)[1];
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').match(/const VERSION = '(v\d+)'/)[1];
  assert.equal(app, sw);
});
