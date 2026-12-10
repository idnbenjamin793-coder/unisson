// Cœur du banc de mesure, commun à Node (tools/bench.mjs) et au navigateur (tools/bench.html).
// N'utilise que fetch, WebSocket et performance.
import { providers, translate, Speaker } from '../js/voice.js';
import { BROKERS, MqttClient, Bus, Room, newRoomCode, rid } from '../js/net.js';
import { percentile } from '../js/metrics.js';

let QUICK = false, REP = 3, log = console.log, SALT = '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => performance.now();
const pct = (a, p) => { const v = percentile(a, p); return v == null ? null : Math.round(v); };
const stats = v => ({ n: v.length, p50: pct(v, 0.5), p95: pct(v, 0.95), min: v.length ? Math.round(Math.min(...v)) : null, max: v.length ? Math.round(Math.max(...v)) : null });

// Phrases courtes, comme dans une conversation. Langues : celles de l'équipe et des plus parlées.
const SENT = {
  fr: ['Bonjour, tu m’entends bien ?', 'On se retrouve demain à dix heures.', 'Je ne suis pas sûr d’avoir compris.'],
  en: ['Hi, can you hear me well?', 'Let’s meet tomorrow at ten.', 'I am not sure I understood.'],
  iw: ['שלום, אתה שומע אותי טוב?', 'נתראה מחר בעשר.', 'אני לא בטוח שהבנתי.'],
  es: ['Hola, ¿me oyes bien?', 'Nos vemos mañana a las diez.', 'No estoy seguro de haber entendido.'],
};
const PAIRS = [['fr', 'en'], ['en', 'fr'], ['fr', 'iw'], ['iw', 'fr'], ['en', 'iw'], ['en', 'es'], ['en', 'ar'], ['en', 'zh-CN'], ['en', 'ja'], ['es', 'en']];

async function timed(fn) {
  const t = now();
  try { const r = await fn(); return { ms: now() - t, ok: !!(r && String(r).trim()) }; } catch (e) { return { ms: now() - t, ok: false, err: String(e?.message || e).slice(0, 60) }; }
}

async function benchTranslate() {
  const out = {};
  for (const name of ['viaGoogle', 'viaGoogle5', 'viaMyMemory']) {
    const ms = [], errs = {}; let fail = 0;
    for (const [s, t] of PAIRS) for (const q of SENT[s].slice(0, REP)) {
      const r = await timed(() => providers[name](q, s, t));
      if (r.ok) ms.push(r.ms); else { fail++; errs[r.err || 'vide'] = (errs[r.err || 'vide'] || 0) + 1; }
      await sleep(150); // ne pas se faire bloquer pour « trop de demandes »
    }
    out[name] = { ...stats(ms), fail, errs };
    log(`  ${name.padEnd(12)} p50 ${out[name].p50} ms  p95 ${out[name].p95} ms  échecs ${fail}`);
  }
  // le chemin réel : relais (0,9 s) puis MyMemory, puis la traduction de Chrome (absente sous Node)
  // (translate() range tout en mémoire, et ne tient pas compte des espaces en bout de phrase : une phrase déjà traduite
  // dans ce processus ne se mesurerait pas ; elle est écartée et comptée à part, jamais mêlée aux temps réseau)
  const ms = [], via = {}; let fail = 0;
  for (const [s, t] of PAIRS) for (const q of SENT[s].slice(0, REP)) {
    const info = {}, r = await timed(() => translate(q, s, t, { info }));
    via[r.ok ? info.via || '?' : 'échec'] = (via[r.ok ? info.via || '?' : 'échec'] || 0) + 1;
    if (!r.ok) fail++; else if (info.via !== 'mem' && info.via !== 'disk') ms.push(r.ms);
    await sleep(150);
  }
  const warm = (via.mem || 0) + (via.disk || 0);
  out.app = { ...stats(ms), fail, via, ...(warm ? { dejaEnMemoire: warm } : {}) };
  log(`  ${'translate()'.padEnd(12)} p50 ${out.app.p50} ms  p95 ${out.app.p95} ms  échecs ${fail}  services ${JSON.stringify(via)}`);
  if (warm) log(`  ⚠ ${warm} phrase(s) déjà en mémoire : écartées de ces temps`);
  // en mémoire : la même phrase une 2e fois (seulement si elle y est vraiment : après un échec, ce serait un temps réseau)
  const info = {}, c = await timed(() => translate(SENT.fr[0], 'fr', 'en', { info }));
  out.cached = c.ok && (info.via === 'mem' || info.via === 'disk') ? Math.round(c.ms * 1000) / 1000 : null;
  if (out.cached === null) log('  ⚠ « en mémoire » non mesuré : la phrase n’y était pas (la 1re traduction a échoué ?)');
  return out;
}

// navigateur : la voix en ligne se mesure avec un élément audio (fetch y est bloqué par CORS)
let ttsProbe = null;
async function benchTts() {
  const out = {};
  for (const [tl, q] of [['fr', SENT.fr[0]], ['en', SENT.en[0]], ['iw', SENT.iw[0]], ['es', SENT.es[0]]]) {
    const ttfb = [], full = [], bytes = []; let fail = 0;
    for (let i = 0; i < REP; i++) {
      const t = now();
      if (ttsProbe) { const r = await ttsProbe(tl, q); if (r) { ttfb.push(r.ttfb); full.push(r.full); } else fail++; await sleep(150); continue; }
      try {
        const r = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error('http ' + r.status);
        const rd = r.body.getReader(); let first = 0, n = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; if (!first) first = now(); n += value.length; }
        ttfb.push(first - t); full.push(now() - t); bytes.push(n);
      } catch { fail++; }
      await sleep(150);
    }
    out[tl] = { ttfb: stats(ttfb), full: stats(full), kb: bytes.length ? Math.round(bytes[0] / 1024) : null, fail };
    log(`  ${tl}  1er octet p50 ${out[tl].ttfb.p50} ms  complet p50 ${out[tl].full.p50} ms  (${out[tl].kb} Ko)  échecs ${fail}`);
  }
  return out;
}

function benchBroker(b, n) {
  return new Promise(resolve => {
    const topic = 'unbench/' + Math.random().toString(36).slice(2, 12);
    const rtt = [], sent = new Map(); let conn = null, t0 = now(), done = false;
    const finish = why => { if (done) return; done = true; clearTimeout(to); c.close(); resolve({ connect: conn && Math.round(conn), rtt: stats(rtt), lost: n - rtt.length, why }); };
    const c = new MqttClient(b.url, {
      user: b.user, pass: b.pass,
      onMessage: (tp, payload) => {
        const id = new TextDecoder().decode(payload); const s = sent.get(id);
        if (s !== undefined) { rtt.push(now() - s); sent.delete(id); if (rtt.length === n) finish('ok'); }
      },
      onState: async st => {
        if (st !== 'open' || conn !== null) return;
        conn = now() - t0;
        c.subscribe(topic);
        await sleep(800); // pas d'accusé d'abonnement dans ce client : on laisse le temps au serveur
        for (let i = 0; i < n; i++) { const id = 'm' + i; sent.set(id, now()); c.publish(topic, new TextEncoder().encode(id)); await sleep(250); }
        setTimeout(() => finish('timeout-msgs'), 4000);
      },
    });
    const to = setTimeout(() => finish(conn === null ? 'timeout-connect' : 'timeout'), 20000);
    c.connect();
  });
}
async function benchMqtt() {
  const out = {};
  for (const b of BROKERS) {
    const host = new URL(b.url).host;
    out[host] = await benchBroker(b, QUICK ? 5 : 20);
    const r = out[host];
    log(`  ${host.padEnd(30)} connexion ${r.connect} ms  aller-retour p50 ${r.rtt.p50} ms  p95 ${r.rtt.p95} ms  perdus ${r.lost}`);
  }
  return out;
}

// Chaîne complète, dans le navigateur : deux personnes dans un salon privé (code aléatoire), par les vrais relais.
// A envoie une phrase ; B la reçoit, la traduit, la lit avec la voix en ligne. Une seule horloge (même page) :
// envoi → reçu → traduit → le son démarre chez B. Sans la reconnaissance vocale (elle dépend de la durée de la phrase).
// Phrases différentes de celles du dessus : pas de traduction déjà en mémoire.
const PIPE = [
  ['fr-FR', 'en-US', 'Est-ce que tu veux venir dîner ce soir ?'], ['en-US', 'fr-FR', 'The train is running a bit late today.'],
  ['fr-FR', 'he-IL', 'Merci beaucoup pour ton aide hier.'], ['he-IL', 'fr-FR', 'אני מגיע בעוד חמש דקות.'],
  ['en-US', 'es-ES', 'Could you send me the address again?'], ['es-ES', 'en-US', '¿Qué tal fue tu fin de semana?'],
  ['en-US', 'he-IL', 'I will call you back in an hour.'], ['fr-FR', 'es-ES', 'La réunion est déplacée à jeudi.'],
];
async function benchPipeline() {
  const code = newRoomCode(), busA = new Bus(), busB = new Bus(), sp = new Speaker();
  const rows = [];
  let wait = null;
  const B = new Room(busB, code, { id: 'b' + rid(), name: 'B', lang: 'en-US' }, {
    onEvent: async (k, p, m) => {
      if (k !== 'say' || !wait || m.id !== wait.id) return;
      const w = wait, info = {};
      w.recv = performance.now();
      try { var out = await translate(m.text, m.lang, w.to, { info }); } catch { w.fail = 'tx'; return w.done(); }
      w.tx = performance.now(); w.via = info.via;
      await sp.say(out, w.to, p.id, { cloud: true, onstart: () => { w.voice = performance.now(); } });
      w.end = performance.now(); w.done();
    },
  });
  const A = new Room(busA, code, { id: 'a' + rid(), name: 'A', lang: 'fr-FR' }, {});
  busA.start(); busB.start();
  await A.join(); await B.join();
  const all = b => b.clients.every(c => c.state === 'open');
  for (let i = 0; i < 48 && !(all(busA) && all(busB)); i++) await sleep(250); // jusqu'à 12 s pour les trois relais
  await sleep(1500); // les abonnements partent vers les relais
  for (const [from, to, base] of PIPE.slice(0, QUICK ? 3 : PIPE.length)) {
    const text = SALT ? base + ' ' + SALT : base; // une variante par passage : sinon la traduction est déjà en mémoire (translate() garde tout)
    const w = { to };
    const got = new Promise(res => { w.done = res; setTimeout(() => { w.fail ||= 'timeout'; res(); }, 15000); });
    w.id = rid(); wait = w;
    w.sent = performance.now();
    await A.send({ t: 'say', id: w.id, lang: from, text });
    await got;
    const ms = x => (w[x] ? Math.round(w[x] - w.sent) : null);
    rows.push({ pair: from.slice(0, 2) + '>' + to.slice(0, 2), recv: ms('recv'), tx: ms('tx'), voice: ms('voice'), end: ms('end'), via: w.via, fail: w.fail });
    log(`  ${rows.at(-1).pair}  reçu ${ms('recv')}  traduit ${ms('tx')}  son ${ms('voice')} ms${w.fail ? '  ÉCHEC ' + w.fail : ''}`);
    await sleep(400);
  }
  A.leave(); B.leave(); setTimeout(() => { busA.stop(); busB.stop(); }, 500);
  const span = (a, b) => rows.filter(r => r[b] != null && (a ? r[a] != null : true)).map(r => r[b] - (a ? r[a] : 0));
  return { rows, 'sent→recv': stats(span(null, 'recv')), 'recv→tx': stats(span('recv', 'tx')), 'tx→voice': stats(span('tx', 'voice')), 'sent→voice': stats(span(null, 'voice')), fail: rows.filter(r => r.fail).length };
}

export async function run({ quick = false, logger = console.log, tts = null, pipeline = false } = {}) {
  QUICK = quick; REP = quick ? 1 : 3; log = logger; ttsProbe = tts;
  const res = { date: new Date().toISOString(), quick, rep: REP };
  log('Traduction (ms) :'); res.translate = await benchTranslate();
  log('Voix en ligne :'); res.tts = await benchTts();
  log('Relais MQTT :'); res.mqtt = await benchMqtt();
  if (pipeline) { log('Chaîne complète (envoi → son chez l’autre, ms) :'); res.pipeline = await benchPipeline(); }
  return res;
}

/* ---------- Réseau dégradé (simulation dans la page) ---------- */
// Chaque message WebSocket (dans les deux sens) et chaque requête fetch est retardé, comme sur une mauvaise connexion.
// « stall » : une fraction des messages subit en plus un blocage (retransmission TCP). L'ordre des messages est gardé.
// Ce n'est qu'une simulation côté page : ni perte de paquets réelle, ni coupure ; la voix en ligne (élément audio)
// n'est pas ralentie. Elle mesure donc la partie « envoi → reçu → traduit ».
export const NETS = {
  bon:     null,
  '4g':    { lat: 40,  jit: 30,  stall: 0,    stallMs: 0 },
  '3g':    { lat: 150, jit: 100, stall: 0.03, stallMs: 800 },
  mauvais: { lat: 400, jit: 250, stall: 0.08, stallMs: 1500 },
};
export function degrade(name) {
  if (!Object.hasOwn(NETS, name)) throw new Error(`réseau inconnu : « ${name} » (${Object.keys(NETS).join(', ')})`); // sinon il serait mesuré sans dégradation, sous un autre nom
  const P = NETS[name]; if (!P) return () => {};
  const RealWS = globalThis.WebSocket, realFetch = globalThis.fetch;
  const one = () => Math.max(0, P.lat + (Math.random() * 2 - 1) * P.jit + (Math.random() < P.stall ? P.stallMs : 0));
  const lane = () => { let last = 0; return fn => { const at = Math.max(performance.now() + one(), last + 1); last = at; setTimeout(fn, at - performance.now()); }; };
  globalThis.WebSocket = class extends RealWS {
    constructor(...a) { super(...a); this._out = lane(); this._in = lane(); }
    send(d) { const s = super.send.bind(this); this._out(() => { try { s(d); } catch { /* fermé */ } }); }
    set onmessage(fn) { super.onmessage = fn ? e => this._in(() => fn(e)) : null; }
    get onmessage() { return super.onmessage; }
  };
  globalThis.fetch = async (...a) => { await sleep(one() * 2); const r = await realFetch(...a); await sleep(one()); return r; };
  return () => { globalThis.WebSocket = RealWS; globalThis.fetch = realFetch; };
}
export async function runPipeline({ quick = false, net = 'bon', logger = console.log, salt = '' } = {}) {
  QUICK = quick; log = logger; SALT = salt;
  const restore = degrade(net);
  try { return await benchPipeline(); } finally { restore(); }
}
