// Lance tools/bench.html dans Edge (ou Chrome) sans écran et écrit docs/bench/<date>-browser.json.
// node tools/bench-browser.mjs [--quick]     Navigateur : variable BROWSER=chemin\vers\msedge.exe (ou chrome.exe)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const BROWSER = process.env.BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
if (!BROWSER) { console.error('Navigateur introuvable : BROWSER=…'); process.exit(1); }

let proc;
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (q.method === 'POST' && p === '/bench-result') {
    let body = ''; q.on('data', d => { body += d; if (body.length > 1e6) q.destroy(); });
    q.on('end', () => {
      r.end('ok');
      const res = JSON.parse(body); res.os = `${os.platform()} ${os.release()}`;
      fs.mkdirSync(path.join(ROOT, 'docs/bench'), { recursive: true });
      const f = path.join(ROOT, `docs/bench/${res.date.slice(0, 10)}-browser.json`);
      fs.writeFileSync(f, JSON.stringify(res, null, 1));
      console.log('→', path.relative(ROOT, f));
      try { proc.kill(); } catch { /* déjà fermé */ }
      server.close(); setTimeout(() => process.exit(0), 300);
    });
    return;
  }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/tools/bench.html${process.argv.includes('--quick') ? '?quick' : ''}#auto`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unbench-'));
  console.log('Edge sans écran :', url);
  proc = spawn(BROWSER, ['--headless=new', `--user-data-dir=${dir}`, '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', url], { stdio: 'ignore' });
  setTimeout(() => { console.error('trop long : abandon'); try { proc.kill(); } catch { /* rien */ } process.exit(1); }, 600000);
});
