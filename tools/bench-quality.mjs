// Qualité des traductions : chaque service traduit le même corpus, on note la ressemblance avec la référence (chrF).
// node tools/bench-quality.mjs [--quick]        écrit docs/bench/<date>-quality.json
// Les références sont écrites par l'assistant de développement (voir tools/quality-corpus.mjs) : outil de comparaison, pas note absolue.
// Pour comparer un nouveau service : l'ajouter dans js/voice.js (providers), puis relancer et comparer les moyennes.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { CORPUS, PAIRS } from './quality-corpus.mjs';
import { chrf } from './chrf.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const BROWSER = process.env.BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
if (!BROWSER) { console.error('Navigateur introuvable : BROWSER=…'); process.exit(1); }
const quick = process.argv.includes('--quick'), sleep = ms => new Promise(r => setTimeout(r, ms));
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const b = await puppeteer.launch({ executablePath: BROWSER, headless: 'new', args: ['--no-first-run'] });
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const res = { date: new Date().toISOString(), quick, os: `${os.platform()} ${os.release()}`, corpus: CORPUS.length, note: 'références écrites par l\'assistant, non relues par des locuteurs natifs', services: {} };
try {
  const pg = await b.newPage();
  await pg.goto(`http://127.0.0.1:${server.address().port}/tools/bench-quality.html`);
  await pg.waitForFunction('window.__ready');
  const names = await pg.evaluate('window.__names');
  const items = quick ? CORPUS.slice(0, 6) : CORPUS;
  for (const name of names) {
    const per = {}; let fail = 0, total = 0, ms = [];
    for (const [s, t] of PAIRS) {
      const sc = [];
      for (const row of items) {
        const t0 = Date.now(), out = await pg.evaluate((n, q, a, c) => window.__tr(n, q, a, c), name, row[s], s, t);
        total++; ms.push(Date.now() - t0);
        if (out == null) { fail++; sc.push(0); } else sc.push(chrf(out, row[t]));
        await sleep(name === 'viaMyMemory' ? 300 : 180);
      }
      per[s + '→' + t] = { moyenne: +mean(sc).toFixed(1), ecart: +sd(sc).toFixed(1), sous50: sc.filter(x => x < 50).length };
    }
    const all = Object.values(per).map(p => p.moyenne);
    res.services[name] = { moyenne: +mean(all).toFixed(1), echecs: fail, requetes: total, ms: Math.round(ms.sort((x, y) => x - y)[Math.floor(ms.length / 2)]), paires: per };
    console.log(`${name.padEnd(12)} chrF moyen ${res.services[name].moyenne}  échecs ${fail}/${total}  ${Object.entries(per).map(([k, v]) => k + ' ' + v.moyenne).join('  ')}`);
  }
} finally { await b.close(); server.close(); }
fs.mkdirSync(path.join(ROOT, 'docs/bench'), { recursive: true });
const f = path.join(ROOT, `docs/bench/${res.date.slice(0, 10)}-quality.json`);
fs.writeFileSync(f, JSON.stringify(res, null, 1));
console.log('→', path.relative(ROOT, f));
process.exit(0);
