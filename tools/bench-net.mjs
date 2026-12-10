// Chaîne complète (envoi → reçu → traduit) sur un réseau dégradé simulé : bon, 4g, 3g, mauvais.
// node tools/bench-net.mjs [--quick] [bon 4g 3g mauvais]       écrit docs/bench/<date>-net.json
// Utilise le vrai code de l'application (js/net.js, js/voice.js) dans Edge, vers les vrais relais et le vrai service de traduction ;
// seule la vitesse du réseau est simulée (voir NETS dans bench-core.mjs). La voix en ligne n'est pas ralentie : elle n'est pas comptée.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { percentile } from '../js/metrics.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const BROWSER = process.env.BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
if (!BROWSER) { console.error('Navigateur introuvable : BROWSER=…'); process.exit(1); }
const quick = process.argv.includes('--quick');
const asked = process.argv.slice(2).filter(a => !a.startsWith('--'));
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const b = await puppeteer.launch({ executablePath: BROWSER, headless: 'new', args: ['--no-first-run', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const res = { date: new Date().toISOString(), quick, os: `${os.platform()} ${os.release()}`, note: 'réseau simulé dans la page ; la voix en ligne n\'est pas ralentie', nets: {} };
const pct = (a, p) => { const v = percentile(a, p); return v == null ? null : Math.round(v); };
try {
  const pg = await b.newPage();
  await pg.goto(`http://127.0.0.1:${server.address().port}/tools/bench-net.html`);
  await pg.waitForFunction('window.__ready');
  const known = await pg.evaluate('window.__nets');
  const names = asked.length ? asked : known;
  const bad = names.filter(n => !known.includes(n));
  if (bad.length) { console.error(`réseau inconnu : ${bad.join(', ')} (choix : ${known.join(', ')})`); process.exitCode = 1; throw new Error('réseau inconnu'); } // sinon mesuré sans dégradation, sous un autre nom
  console.log('Chaîne complète sur réseau dégradé (ms) :');
  let idx = 0;
  for (const net of names) {
    const out = await pg.evaluate(async (n, qk, salt) => window.__run(n, qk, salt), net, quick, String(++idx)); // idx : variante de phrase propre à ce passage
    const rows = out.rows, ok = rows.filter(r => !r.fail);
    // une phrase déjà traduite dans cette page (mémoire) n'a pas de temps de traduction : écartée de ces deux mesures, et signalée
    const warm = ok.filter(r => r.via === 'mem' || r.via === 'disk').length, fresh = ok.filter(r => r.via !== 'mem' && r.via !== 'disk');
    const span = k => ok.filter(r => r[k] != null).map(r => r[k]);
    const tx = fresh.filter(r => r.tx != null).map(r => r.tx), rc = span('recv'), tr = fresh.filter(r => r.tx != null && r.recv != null).map(r => r.tx - r.recv);
    if (warm) console.log(`  ⚠ ${net} : ${warm} phrase(s) déjà en mémoire, écartées de « reçu→traduit » et « envoi→traduit »`);
    res.nets[net] = { phrases: rows.length, echecs: rows.length - ok.length, ...(warm ? { dejaEnMemoire: warm } : {}), 'envoi→reçu': { p50: pct(rc, .5), p95: pct(rc, .95) }, 'reçu→traduit': { p50: pct(tr, .5), p95: pct(tr, .95) }, 'envoi→traduit': { p50: pct(tx, .5), p95: pct(tx, .95) }, rows };
    const r = res.nets[net];
    console.log(`  ${net.padEnd(8)} envoi→reçu p50 ${r['envoi→reçu'].p50}  reçu→traduit p50 ${r['reçu→traduit'].p50}  envoi→traduit p50 ${r['envoi→traduit'].p50} / p95 ${r['envoi→traduit'].p95}  échecs ${r.echecs}/${r.phrases}`);
  }
} finally { await b.close(); server.close(); }
fs.mkdirSync(path.join(ROOT, 'docs/bench'), { recursive: true });
const f = path.join(ROOT, `docs/bench/${res.date.slice(0, 10)}-net.json`);
fs.writeFileSync(f, JSON.stringify(res, null, 1));
console.log('→', path.relative(ROOT, f));
process.exit(0);
