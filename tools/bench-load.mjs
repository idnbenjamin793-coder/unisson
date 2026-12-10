// Banc de charge du fil : que coûte l'arrivée d'un nouvel utilisateur quand N comptes existent déjà ?
//
// On fait publier N comptes (profil, publications, j'aime, abonnements, commentaires) par le VRAI code de
// js/board.js sur un faux relais qui garde les messages « retenus » comme un vrai. Puis un nouveau client s'y
// connecte, comme à l'ouverture de l'appli, et on mesure : combien d'octets il reçoit, combien de messages,
// combien de temps il met à tout traiter (déchiffrement + validation), et la mémoire utilisée.
//
// Ce que ça mesure : le travail du client, ici (Node, un PC). Ce que ça ne mesure pas : le réseau (les octets
// sont comptés, pas transférés) ni un téléphone (le temps est celui de ce PC : à multiplier, estimation non
// mesurée). Les photos (morceaux de 48 Ko) ne sont pas téléchargées à l'ouverture : seul l'en-tête l'est.
//
// Usage : node tools/bench-load.mjs [N1 N2 …]      (par défaut : 500 2000 5000)
import fs from 'node:fs';
import path from 'node:path';
import { Board } from '../js/board.js';
import { topicMatch, Room, ROOM_LIMITS, roomKeys, seal } from '../js/net.js';

const SIZES = process.argv.slice(2).map(Number).filter(Boolean);
if (!SIZES.length) SIZES.push(500, 2000, 5000);
const PER = { posts: 3, likes: 8, follows: 10, comments: 2 };     // par compte (hypothèses d'usage, pas des mesures)
// Tailles mesurées sur 12 photos de l'appli, avec le code de js/app.js (médianes, en caractères base64) :
//   miniature d'une photo (40 px) 1 595 · miniature d'une vidéo (480 px) 41 523 · petite photo de profil (64 px) ≈ 3 000
// La part de vidéos est une hypothèse : VIDEO_SHARE=0 pour des photos seulement.
const THUMB_PHOTO = 1600, THUMB_VIDEO = 41500, AVATAR = 3000;
const VIDEO_SHARE = Number(process.env.VIDEO_SHARE ?? 0.25);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const validLang = l => /^[a-z]{2}-[A-Z]{2}$/.test(l);
const b64 = n => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let s = ''; for (let i = 0; i < n; i++) s += A[(i * 7 + (i >> 3)) % 64]; return s; };
const JPEG = n => 'data:image/jpeg;base64,' + b64(n);
const rnd = (() => { let x = 12345; return () => (x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32; })();

function fakeBus() {
  const kept = new Map(), subs = [];
  const client = { url: 'wss://fake.hivemq/mqtt', state: 'open' };
  return {
    clients: [client], kept,
    onMatch(f, fn) { const s = { f, fn }; subs.push(s); for (const [t, p] of kept) if (topicMatch(f, t)) queueMicrotask(() => fn(t, p, client.url)); return () => subs.splice(subs.indexOf(s), 1); },
    retain(t, p) { if (p.length) kept.set(t, p); else kept.delete(t); for (const s of [...subs]) if (topicMatch(s.f, t)) queueMicrotask(() => s.fn(t, p, client.url)); return true; },
    publish() { return true; },
  };
}
const kind = t => { const m = t.match(/\/(m|c|l|p|s|f|d|ban)\//); return m ? m[1] : 'autre'; };
const NAMES = { p: 'profils', m: 'publications (en-tête)', l: 'j’aime', f: 'abonnements', c: 'commentaires', s: 'stories' };

async function run(N) {
  const bus = fakeBus();
  let cur = { id: 'u0', user: 'user.0', name: 'User 0', color: '#334455', lang: 'fr-FR', avSmall: JPEG(AVATAR) };
  const pub = new Board(bus, { me: () => cur, validLang, store: mem(), onEvent: () => {} });
  await pub.open('charge-test');
  const t0 = Date.now();
  const ids = [];
  for (let i = 0; i < N; i++) {
    cur = { ...cur, id: 'u' + i, user: 'user.' + i, name: 'User ' + i };
    await pub.profile();
    for (let k = 0; k < PER.posts; k++) {
      const id = `p${i}x${k}`; ids.push(id);
      const video = rnd() < VIDEO_SHARE;
      await pub.put({ id, ts: Date.now() - 1000 * (i + k), lang: 'fr-FR', text: 'Une phrase de légende assez courte pour la photo ' + i, place: 'Paris', w: 1080, h: 1350, thumb: JPEG(video ? THUMB_VIDEO : THUMB_PHOTO), blob: new Blob([new Uint8Array(900)], { type: video ? 'video/mp4' : 'image/jpeg' }) });
    }
  }
  for (let i = 0; i < N; i++) {
    cur = { ...cur, id: 'u' + i, user: 'user.' + i, name: 'User ' + i };
    for (let k = 0; k < PER.likes; k++) await pub.like(ids[Math.floor(rnd() * ids.length)], true);
    for (let k = 0; k < PER.follows; k++) await pub.followUser('u' + Math.floor(rnd() * N), true);
    for (let k = 0; k < PER.comments; k++) await pub.comment({ id: `c${i}x${k}`, post: ids[Math.floor(rnd() * ids.length)], text: 'Très belle photo, merci de la partager !', lang: 'fr-FR', ts: Date.now() });
  }
  pub.close();
  const publishMs = Date.now() - t0;
  // ce que reçoit un nouveau client : tout ce qui est retenu, sauf les morceaux de photo (/d/)
  const by = {};
  let total = 0, count = 0;
  for (const [t, p] of bus.kept) {
    const k = kind(t); if (k === 'd') continue;
    const b = t.length + p.length + 5;
    (by[k] ||= { n: 0, bytes: 0 }); by[k].n++; by[k].bytes += b; total += b; count++;
  }
  // un nouveau client arrive
  if (global.gc) global.gc();
  const before = process.memoryUsage();
  const got = { people: 0, posts: 0 };
  const client = new Board(bus, { me: () => ({ id: 'new1', user: 'new.user', name: 'New', color: '#334455', lang: 'en-US', avSmall: '' }), validLang, store: mem(), onEvent: () => {} });
  const t1 = performance.now();
  await client.open('charge-test');
  let last = -1, stable = 0;
  while (stable < 6) {
    await sleep(25);
    const cnt = client.people.size + client.posts.size + [...client.fans.values()].reduce((a, m) => a + m.size, 0);
    if (cnt === last) stable++; else { stable = 0; last = cnt; }
  }
  const ingestMs = performance.now() - t1 - 150;
  got.people = client.people.size; got.posts = client.posts.size;
  const fans = [...client.fans.values()].reduce((a, m) => a + m.size, 0);
  const after = process.memoryUsage();
  client.close();
  // sans ramasse-miettes forcé avant la mesure (node --expose-gc), les déchets de la publication faussent la différence (elle peut même être négative)
  const heapMB = global.gc ? +((after.heapUsed - before.heapUsed + after.arrayBuffers - before.arrayBuffers) / 1048576).toFixed(1) : null;
  return { N, publishMs, messages: count, bytes: total, by, ingestMs: Math.round(ingestMs), heapMB, people: got.people, posts: got.posts, fans };
}

// Capacité d'un salon : combien de messages par seconde un client déchiffre et traite (limites coupées, pour voir le maximum).
async function salonBench() {
  const subs = new Set(), watchers = new Set();
  const bus = { on(t, fn) { subs.add(fn); return () => subs.delete(fn); }, onState(fn) { watchers.add(fn); return () => watchers.delete(fn); }, publish() { return true; }, online: true };
  const saved = JSON.stringify(ROOM_LIMITS);
  Object.assign(ROOM_LIMITS, { burst: 1e9, perSec: 1e9, perPeer: {}, maxPeople: 1e9 });
  let got = 0;
  const room = new Room(bus, 'banc-salon', { id: 'me', name: 'Moi', lang: 'fr-FR' }, { silent: true, onEvent: k => { if (k === 'part' || k === 'say') got++; } });
  await room.join();
  const { key } = await roomKeys('banc-salon');
  const M = 20000, boxes = [];
  for (let i = 0; i < M; i++) boxes.push(await seal(key, { t: i % 5 ? 'part' : 'say', id: 'b' + i, from: 'p' + (i % 64), lang: 'fr-FR', name: 'P' + (i % 64), text: 'une phrase de conversation assez courte ' + i }));
  const t0 = performance.now();
  for (const b of boxes) for (const fn of subs) fn(b);
  while (got < M) await sleep(5);
  const ms = performance.now() - t0;
  room.leave(); Object.assign(ROOM_LIMITS, JSON.parse(saved));
  return { messages: M, ms: Math.round(ms), parSeconde: Math.round(M / ms * 1000) };
}

const out = { date: new Date().toISOString().slice(0, 10), node: process.version, per: PER, videoShare: VIDEO_SHARE, thumbChars: { photo: THUMB_PHOTO, video: THUMB_VIDEO }, avatarChars: AVATAR, runs: [] };
console.log(`Banc de charge — par compte : 1 profil, ${PER.posts} publications (dont ${Math.round(VIDEO_SHARE * 100)} % de vidéos), ${PER.likes} j'aime, ${PER.follows} abonnements, ${PER.comments} commentaires`);
out.salon = await salonBench();
console.log(`\nSalon : un client traite ${out.salon.parSeconde} messages par seconde (${out.salon.messages} messages en ${out.salon.ms} ms, limites coupées, 64 expéditeurs)`);
console.log('  à comparer : 64 personnes qui parlent toutes en même temps envoient environ 150 messages par seconde.');
for (const N of SIZES) {
  const r = await run(N); out.runs.push(r);
  console.log(`\nN = ${N} comptes : ${r.messages} messages, ${(r.bytes / 1048576).toFixed(1)} Mo reçus à l'ouverture (${(r.bytes / N / 1024).toFixed(0)} Ko par compte), traités en ${r.ingestMs} ms, ${r.heapMB === null ? 'mémoire non mesurée (relancer avec : node --expose-gc tools/bench-load.mjs)' : `mémoire +${r.heapMB} Mo`}`);
  console.log(`  contrôle : ${r.people}/${N} profils, ${r.posts} publications gardées (le client n'en garde que 600, les plus récentes), ${r.fans} abonnements vus`);
  for (const [k, v] of Object.entries(r.by).sort((a, b) => b[1].bytes - a[1].bytes)) console.log(`  ${(NAMES[k] || k).padEnd(26)} ${String(v.n).padStart(7)} messages  ${(v.bytes / 1048576).toFixed(1).padStart(7)} Mo`);
  if (r.people !== N || r.posts !== Math.min(600, N * PER.posts)) console.log('  ⚠ tout n'+"'"+'est pas arrivé : mesure non fiable');
}
const f = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'docs', 'bench', `${out.date}-load${VIDEO_SHARE === 0.25 ? '' : '-videos' + Math.round(VIDEO_SHARE * 100)}.json`);
fs.mkdirSync(path.dirname(f), { recursive: true });
fs.writeFileSync(f, JSON.stringify(out, null, 1));
console.log('\nrésultats écrits dans ' + path.relative(process.cwd(), f));
process.exit(0);
