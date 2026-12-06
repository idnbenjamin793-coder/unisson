// Prépare les textes de l'interface dans toutes les langues : node tools/gen-i18n.mjs [es de ...]
// Traduit depuis l'anglais (avec le sens des libellés courts entre parenthèses, voir HINTS dans
// js/i18n.js), contrôle chaque texte, et écrit i18n/<langue>.json. Un texte douteux est écarté :
// l'application affiche alors l'anglais pour ce texte-là. À relancer quand un texte change.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS } from '../js/voice.js';
import { KEYS, toMT, fromMT, _dicts, FIXED } from '../js/i18n.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'i18n');
fs.mkdirSync(OUT, { recursive: true });
const EN = _dicts.EN;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const G5 = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex';
const GTX = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t';

async function batch(list, tl) {
  for (let k = 0; k < 5; k++) {
    try {
      const body = new URLSearchParams(); for (const q of list) body.append('q', q);
      const r = await fetch(`${G5}&sl=en&tl=${tl}`, { method: 'POST', body });
      if (r.ok) {
        const d = await r.json();
        const out = d.map(x => (Array.isArray(x) ? x[0] : x));
        if (out.length === list.length) return out;
      }
    } catch { /* on réessaie */ }
    await sleep(2000 * (k + 1));
  }
  throw new Error('traduction impossible : ' + tl);
}
async function one(q, tl) {
  try {
    const r = await fetch(`${GTX}&sl=en&tl=${tl}&q=${encodeURIComponent(q)}`);
    if (!r.ok) return null;
    return (await r.json())[0].map(x => x[0]).join('');
  } catch { return null; }
}

// Langues écrites dans un autre alphabet que le latin : il ne doit pas rester de phrase anglaise.
const NON_LATIN = /^(am|ar|bg|bn|el|fa|gu|hi|hy|iw|ja|ka|kk|km|kn|ko|lo|mk|ml|mn|mr|my|ne|pa|ru|si|sr|ta|te|th|uk|ur|zh-CN|zh-TW)$/;
const ALLOWED = /\b(Multichat|Google|Chrome|Edge|Safari|Apple|Microsoft|Unsplash|Lorem|Picsum|OK|AI|LIVE|Live)\b/g;
function doubt(k, v, tl, s) {
  const src = EN[k], plainSrc = s.replace(/\s*\([^)]*\)/g, '');
  if (v.length > Math.max(48, Math.max(src.length, plainSrc.length) * 3.2)) return 'trop long';
  if (NON_LATIN.test(tl) && /[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(v.replace(ALLOWED, ''))) return 'anglais resté';
  if (!NON_LATIN.test(tl) && v === src && src.length > 14) return 'pas traduit';
  return null;
}

const LC = { iw: 'he', jw: 'jv', no: 'nb', tl: 'fil' }; // codes Google → codes de langue standard
// Options : des codes de langue (es de ...) et/ou --keys k1,k2 pour ne refaire que ces textes.
const args = process.argv.slice(2);
const ki = args.indexOf('--keys');
const onlyKeys = ki >= 0 ? args.splice(ki, 2)[1].split(',') : null;
const targets = [...new Set(LANGS.map(([, tl]) => tl))].filter(tl => tl !== 'en' && tl !== 'fr' && (!args.length || args.includes(tl)));
const version = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '') + '-' + KEYS.length;
// Rapport : une entrée par langue, on garde celles qui ne sont pas refaites cette fois-ci
const RP = path.join(OUT, '_rapport.txt');
const rep = Object.fromEntries((fs.existsSync(RP) ? fs.readFileSync(RP, 'utf8') : '').split(/\n(?=\S)/).filter(b => b.trim()).map(b => [b.split(':')[0], b.trimEnd()]));
// Textes douteux : on reformule la source (« chat room » laissé tel quel en anglais...)
const ALTS = [s => s.replace(/chat rooms?/gi, m => (m.endsWith('s') ? 'conversation rooms' : 'conversation room'))];
for (const tl of targets) {
  const file = path.join(OUT, tl + '.json'), lc = LC[tl] || tl;
  const jobs = (onlyKeys || KEYS).map(k => ({ k, ...toMT(k, tl) }));
  const prev = onlyKeys && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const d = { ...prev, _v: version };
  for (const k of onlyKeys || []) delete d[k];
  const bad = onlyKeys ? (rep[tl] || '').split('\n').slice(1).map(x => x.trim()).filter(x => x && !onlyKeys.includes(x.split(' ')[0])) : [];
  const res = [];
  for (let i = 0; i < jobs.length; i += 50) { res.push(...await batch(jobs.slice(i, i + 50).map(j => j.s), tl)); await sleep(400); }
  const check = (j, out) => { const v = fromMT(j.k, out, j.names, lc); return { v, why: v ? doubt(j.k, v, tl, j.s) : 'variable perdue' }; };
  let todo = [];
  jobs.forEach((j, i) => { const r = check(j, res[i]); if (r.why) todo.push({ j, first: res[i], why: r.why }); else d[j.k] = r.v; });
  for (const alt of ALTS) {
    const list = todo.filter(t => alt(t.j.s) !== t.j.s);
    if (!list.length) continue;
    const out = await batch(list.map(t => alt(t.j.s)), tl); await sleep(400);
    list.forEach((t, i) => { const r = check(t.j, out[i]); if (!r.why) { d[t.j.k] = r.v; t.ok = true; } });
    todo = todo.filter(t => !t.ok);
  }
  for (const t of todo) { // dernier essai, par l'autre adresse de Google
    const r = check(t.j, await one(t.j.s, tl));
    if (!r.why) d[t.j.k] = r.v; else bad.push(`${t.j.k} (${t.why}) : ${t.first}`);
    await sleep(250);
  }
  for (const [k, v] of Object.entries(FIXED[lc] || FIXED[tl] || {})) if (!onlyKeys || onlyKeys.includes(k)) d[k] = v;
  for (const k of Object.keys(d)) if (k !== '_v' && !KEYS.includes(k)) delete d[k];
  fs.writeFileSync(file, JSON.stringify(d, null, 0).replace(/","/g, '",\n"') + '\n', 'utf8');
  rep[tl] = `${tl}: ${Object.keys(d).length - 1}/${KEYS.length}` + (bad.length ? '\n   ' + bad.join('\n   ') : '');
  console.log(rep[tl]);
}
fs.writeFileSync(RP, Object.keys(rep).sort().map(k => rep[k]).join('\n') + '\n', 'utf8');
