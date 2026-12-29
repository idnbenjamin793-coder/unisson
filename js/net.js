// Multichat — transport temps réel.
// Un petit client MQTT 3.1.1 (QoS 0) sur WebSocket, branché sur deux serveurs publics à la fois,
// et des salons chiffrés de bout en bout (AES-GCM, clé tirée du code du salon, jamais envoyée).
import { cleanVf } from './timbre.js';
const enc = new TextEncoder(), dec = new TextDecoder();

// Trois relais publics à la fois : si un réseau (école, bureau) bloque un port, un autre passe.
export const BROKERS = [
  { url: 'wss://broker.emqx.io:8084/mqtt' },
  { url: 'wss://broker.hivemq.com:8884/mqtt' },
  { url: 'wss://public.cloud.shiftr.io/mqtt', user: 'public', pass: 'public' },
];

/* ---------- MQTT : encodage / décodage ---------- */
const u16 = n => [(n >> 8) & 255, n & 255];
const mstr = s => { const b = enc.encode(s); return [...u16(b.length), ...b]; };
function varLen(n) { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; o.push(b); } while (n > 0); return o; }
function pkt(h, parts) {
  let len = 0; for (const p of parts) len += p.length;
  const vl = varLen(len), out = new Uint8Array(1 + vl.length + len);
  out[0] = h; out.set(vl, 1);
  let o = 1 + vl.length; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
export const encConnect = (id, keep, user, pass) => pkt(0x10, [
  mstr('MQTT'), [4, 0x02 | (user ? 0x80 : 0) | (pass ? 0x40 : 0), ...u16(keep)], mstr(id),
  user ? mstr(user) : [], pass ? mstr(pass) : [],
]);
export const encSubscribe = (pid, t) => pkt(0x82, [u16(pid), mstr(t), [0]]);
export const encUnsubscribe = (pid, t) => pkt(0xA2, [u16(pid), mstr(t)]);
export const encPublish = (t, payload, retain) => pkt(0x30 | (retain ? 1 : 0), [mstr(t), payload]);
const PING = new Uint8Array([0xC0, 0]), DISCONNECT = new Uint8Array([0xE0, 0]);

// Découpe un flux d'octets en paquets complets ; renvoie aussi le reste incomplet.
export function parse(buf) {
  const packets = []; let i = 0;
  while (buf.length - i >= 2) {
    let mult = 1, len = 0, j = i + 1, b;
    do {
      if (j >= buf.length) return { packets, rest: buf.subarray(i) };
      b = buf[j++]; len += (b & 127) * mult; mult *= 128;
    } while (b & 128);
    if (j + len > buf.length) break;
    packets.push({ h: buf[i], body: buf.subarray(j, j + len) });
    i = j + len;
  }
  return { packets, rest: buf.subarray(i) };
}
export function readPublish(h, body) {
  const tl = (body[0] << 8) | body[1];
  const topic = dec.decode(body.subarray(2, 2 + tl));
  let o = 2 + tl; if ((h >> 1) & 3) o += 2;
  return { topic, payload: body.slice(o) };
}

/* ---------- Client MQTT avec reconnexion ---------- */
export class MqttClient {
  constructor(url, { onMessage, onState, user, pass } = {}) {
    Object.assign(this, { url, onMessage, onState, user, pass });
    this.subs = new Set(); this.pid = 1; this.state = 'idle'; this.buf = new Uint8Array(0); this.retry = 0; this.closed = true;
  }
  connect() { if (!this.closed) return; this.closed = false; this._open(); }
  _set(s) { if (this.state !== s) { this.state = s; this.onState?.(s); } }
  _id() { this.pid = (this.pid % 65000) + 1; return this.pid; }
  _open() {
    let ws;
    try { ws = new WebSocket(this.url, ['mqtt']); } catch { return this._again(); }
    ws.binaryType = 'arraybuffer'; this.ws = ws; this.buf = new Uint8Array(0); this._set('connecting');
    const cid = 'un' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
    ws.onopen = () => ws.send(encConnect(cid, 40, this.user, this.pass));
    ws.onmessage = e => this._data(new Uint8Array(e.data));
    ws.onerror = () => { try { ws.close(); } catch { /* déjà fermé */ } };
    ws.onclose = () => {
      clearInterval(this.ping); clearTimeout(this.cto); clearTimeout(this.pto);
      if (this.ws === ws) this.ws = null;
      this._set('down');
      if (!this.closed) this._again();
    };
    clearTimeout(this.cto);
    this.cto = setTimeout(() => { if (this.state !== 'open') try { ws.close(); } catch { /* rien */ } }, 9000);
  }
  _again() {
    clearTimeout(this.rt);
    const d = Math.min(30000, 1000 * 2 ** this.retry++) * (0.7 + Math.random() * 0.6);
    this.rt = setTimeout(() => { if (!this.closed) this._open(); }, d);
  }
  _data(chunk) {
    this.lastRx = Date.now();
    const all = new Uint8Array(this.buf.length + chunk.length);
    all.set(this.buf); all.set(chunk, this.buf.length);
    const { packets, rest } = parse(all);
    this.buf = rest.slice();
    for (const p of packets) this._packet(p);
  }
  _packet({ h, body }) {
    const type = h >> 4;
    if (type === 2) { // CONNACK
      if (body[1] !== 0) { try { this.ws.close(); } catch { /* rien */ } return; }
      clearTimeout(this.cto); this.retry = 0; this._set('open');
      clearInterval(this.ping); this.ping = setInterval(() => this._probe(8000), 30000);
      for (const t of this.subs) this._send(encSubscribe(this._id(), t));
    } else if (type === 3) {
      const { topic, payload } = readPublish(h, body);
      this.onMessage?.(topic, payload);
    }
  }
  _send(b) { const ws = this.ws; if (ws && ws.readyState === 1) { ws.send(b); return true; } return false; }
  // Le relais répond-il encore ? Un téléphone qui sort de veille, ou qui passe du wifi au réseau mobile, garde souvent
  // une connexion morte qui a l'air ouverte : sans réponse au « ping » dans le délai, on en ouvre une autre.
  _probe(ms) {
    if (this.state !== 'open') return;
    const sent = Date.now();
    this._send(PING);
    clearTimeout(this.pto);
    this.pto = setTimeout(() => { if (this.state === 'open' && !(this.lastRx > sent)) this._drop(); }, ms);
  }
  // Abandonne cette connexion tout de suite (sans attendre que le navigateur s'en aperçoive) et en rouvre une.
  _drop() {
    const ws = this.ws;
    if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch { /* déjà fermée */ } }
    this.ws = null; clearInterval(this.ping); clearTimeout(this.cto); clearTimeout(this.pto);
    this._set('down');
    if (!this.closed) { clearTimeout(this.rt); this.retry = 0; this._open(); }
  }
  // L'appli revient au premier plan, ou le réseau revient : on vérifie tout de suite au lieu d'attendre la prochaine
  // tentative (jusqu'à 30 s après plusieurs échecs) ou le prochain « ping » (30 s).
  wake() {
    if (this.closed) return;
    if (this.state === 'open') return this._probe(4000);
    if (this.state === 'connecting' && this.ws) return;
    clearTimeout(this.rt); this.retry = 0; this._open();
  }
  subscribe(t) { this.subs.add(t); if (this.state === 'open') this._send(encSubscribe(this._id(), t)); }
  unsubscribe(t) { this.subs.delete(t); if (this.state === 'open') this._send(encUnsubscribe(this._id(), t)); }
  publish(t, payload, retain = false) { return this.state === 'open' && this._send(encPublish(t, payload, retain)); }
  close() {
    this.closed = true; clearTimeout(this.rt); clearTimeout(this.cto); clearTimeout(this.pto); clearInterval(this.ping);
    if (this.ws) { this._send(DISCONNECT); try { this.ws.close(); } catch { /* rien */ } }
    this._set('idle');
  }
}

/* ---------- Bus : plusieurs serveurs, mêmes sujets ---------- */
// Sujet MQTT avec jokers : « + » = un niveau, « # » = tout le reste.
export function topicMatch(filter, topic) {
  const f = filter.split('/'), t = topic.split('/');
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true;
    if (i >= t.length || (f[i] !== '+' && f[i] !== t[i])) return false;
  }
  return f.length === t.length;
}
/* ---------- Plafond de réception ---------- */
// Les relais publics laissent n'importe qui publier des milliers de messages « retenus » sur les sujets du fil :
// chaque appareil qui s'abonne les reçoit tous (forfait, batterie, lenteur). Un groupe d'abonnements a donc un budget
// d'octets par relais et par fenêtre de temps. Au-delà, ses abonnements sont coupés chez ce relais pour une pause de plus
// en plus longue (1 h, 6 h, 24 h), gardée d'une ouverture de l'appli à l'autre ; le reste (salons, messages privés,
// appels) continue. Un relais qui se reconnecte sans cesse en renvoyant tout l'historique est arrêté de la même façon.
export class Budget {
  constructor({ name = 'b', limit = 96e6, windowMs = 600000, pauses = [3600e3, 21600e3, 86400e3], store = null, now = Date.now, onTrip } = {}) {
    Object.assign(this, { name, limit, windowMs, pauses, store, now, onTrip });
    this.win = new Map();                   // relais → { at, bytes } : ce qui est arrivé dans la fenêtre en cours
    this.filters = new Set(); this.timers = new Map();
    this.st = {};                           // relais → { until, strikes, at } : pauses en cours, gardées entre deux ouvertures
    try { this.st = JSON.parse(store?.getItem('mc.flood.' + name) || '{}') || {}; } catch { this.st = {}; }
    if (!this.st || typeof this.st !== 'object' || Array.isArray(this.st)) this.st = {};
  }
  _save() { try { this.store?.setItem('mc.flood.' + this.name, JSON.stringify(this.st)); } catch { /* stockage plein ou absent */ } }
  untilOf(url) { const u = this.st[url]?.until; return Number.isFinite(u) ? u : 0; }
  paused(url) { return this.untilOf(url) > this.now(); }
  // vrai = le message peut être traité ; faux = jeté (pause en cours, ou budget dépassé à l'instant)
  charge(url, bytes) {
    if (this.paused(url)) return false;
    const t = this.now(); let w = this.win.get(url);
    if (!w || t - w.at > this.windowMs) { w = { at: t, bytes: 0 }; this.win.set(url, w); }
    w.bytes += bytes;
    if (w.bytes <= this.limit) return true;
    this.trip(url); return false;
  }
  trip(url) {
    const t = this.now(), o = this.st[url] && typeof this.st[url] === 'object' ? this.st[url] : { strikes: 0, at: 0 };
    if (t - (o.at || 0) > 7 * 86400e3) o.strikes = 0; // une semaine calme : on repart de zéro
    o.strikes = (o.strikes || 0) + 1; o.at = t; o.until = t + this.pauses[Math.min(o.strikes, this.pauses.length) - 1];
    this.st[url] = o; this.win.delete(url); this._save();
    this.onTrip?.(url, o.until, o.strikes);
  }
}

export class Bus {
  constructor(urls = BROKERS) {
    this.handlers = new Map(); this.filters = new Map(); this.watchers = new Set(); this.budgets = new Map();
    this.clients = urls.map(b => new MqttClient(b.url, {
      user: b.user, pass: b.pass,
      onMessage: (t, p) => {
        this.handlers.get(t)?.forEach(fn => fn(p));
        for (const [f, set] of this.filters) if (topicMatch(f, t)) {
          const g = this.budgets.get(f);
          if (g && !g.charge(b.url, t.length + p.length + 8)) continue; // ce relais envoie trop : jeté avant tout déchiffrement
          set.forEach(fn => fn(t, p, b.url));
        }
      },
      onState: () => this.watchers.forEach(fn => fn(this.online)),
    }));
  }
  // Abonnement avec jokers : fn(sujet, contenu, relais). Les messages « retenus » arrivent tout de suite.
  // Avec { budget } (voir budget() plus bas), l'abonnement a un plafond de réception par relais.
  onMatch(filter, fn, { budget = null } = {}) {
    if (!this.filters.has(filter)) {
      this.filters.set(filter, new Set());
      if (budget) { budget.filters.add(filter); this.budgets.set(filter, budget); }
      this.clients.forEach(c => { if (!budget || !budget.paused(c.url)) c.subscribe(filter); });
      if (budget) for (const c of this.clients) if (budget.paused(c.url)) this._resume(budget, c); // encore en pause d'une ouverture précédente
    }
    this.filters.get(filter).add(fn);
    return () => {
      const set = this.filters.get(filter); if (!set) return;
      set.delete(fn);
      if (!set.size) {
        this.filters.delete(filter); this.budgets.get(filter)?.filters.delete(filter); this.budgets.delete(filter);
        this.clients.forEach(c => c.unsubscribe(filter));
      }
    };
  }
  // Un plafond pour un groupe d'abonnements : au-delà, ils sont coupés chez ce relais, puis repris tout seuls à la fin de la pause.
  budget(opts = {}) {
    const g = new Budget({
      ...opts,
      onTrip: (url, until, strikes) => {
        const c = this.clients.find(x => x.url === url);
        if (c) { for (const f of g.filters) c.unsubscribe(f); this._resume(g, c); }
        opts.onTrip?.(url, until, strikes);
      },
    });
    return g;
  }
  _resume(g, c) {
    clearTimeout(g.timers.get(c.url));
    const wait = Math.min(2 ** 31 - 1, Math.max(0, g.untilOf(c.url) - g.now()) + 50);
    const tm = setTimeout(() => { if (g.paused(c.url)) return this._resume(g, c); for (const f of g.filters) c.subscribe(f); }, wait);
    tm.unref?.(); g.timers.set(c.url, tm);
  }
  // Redemander un message retenu déjà passé (il n'avait pas pu être traité) : un abonnement à ce seul sujet, le temps
  // que les relais le redonnent. Il passe par les abonnements habituels (les jokers qui couvrent ce sujet).
  refetch(topic, ms = 8000) {
    this.again ||= new Set();
    if (typeof topic !== 'string' || !topic || this.again.has(topic) || this.handlers.has(topic) || this.filters.has(topic)) return;
    this.again.add(topic); this.clients.forEach(c => c.subscribe(topic));
    const t = setTimeout(() => {
      this.again.delete(topic);
      if (!this.handlers.has(topic) && !this.filters.has(topic)) this.clients.forEach(c => c.unsubscribe(topic));
    }, ms);
    t.unref?.();
  }
  // Message « retenu » : le relais le garde et le donne à chaque nouvel abonné (contenu vide = effacé).
  retain(topic, payload, only = null) { let ok = false; for (const c of this.clients) if (!only || only(c.url)) ok = c.publish(topic, payload, true) || ok; return ok; }
  start() { this.clients.forEach(c => c.connect()); }
  // retour au premier plan, réseau revenu : chaque relais est vérifié (ou rappelé) tout de suite
  wake() { this.clients.forEach(c => c.wake()); }
  stop() { for (const g of new Set(this.budgets.values())) { g.timers.forEach(clearTimeout); g.timers.clear(); } this.clients.forEach(c => c.close()); }
  get online() { return this.clients.some(c => c.state === 'open'); }
  onState(fn) { this.watchers.add(fn); return () => this.watchers.delete(fn); }
  on(topic, fn) {
    if (!this.handlers.has(topic)) { this.handlers.set(topic, new Set()); this.clients.forEach(c => c.subscribe(topic)); }
    this.handlers.get(topic).add(fn);
    return () => {
      const set = this.handlers.get(topic); if (!set) return;
      set.delete(fn);
      if (!set.size) { this.handlers.delete(topic); this.clients.forEach(c => c.unsubscribe(topic)); }
    };
  }
  publish(topic, payload) { let ok = false; for (const c of this.clients) ok = c.publish(topic, payload) || ok; return ok; }
}

/* ---------- Chiffrement des salons ---------- */
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export const normRoom = id => String(id || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
export async function roomKeys(roomId) {
  const id = normRoom(roomId);
  const topic = 'unisson/v1/' + hex(await sha('topic:' + id)).slice(0, 32);
  const key = await crypto.subtle.importKey('raw', await sha('key:' + id), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { topic, key };
}
export async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return out;
}
// Même chose pour des octets bruts (morceaux de photo ou de vidéo).
export async function sealRaw(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return out;
}
export async function unsealRaw(key, bytes) {
  try {
    if (bytes.length < 29) return null;
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)));
  } catch { return null; }
}
export async function unseal(key, bytes) {
  try {
    if (bytes.length < 29) return null;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
    return parseNet(dec.decode(pt));
  } catch { return null; }
}
/* ---------- Ce qui arrive du réseau : du JSON écrit par n'importe qui ---------- */
// Les clés qui piègent un programme JavaScript sont retirées dès la lecture, à tous les niveaux : « __proto__ »
// (recopiée champ par champ, elle changerait le prototype d'un objet de l'appli), « toString » et « valueOf » (un objet
// qui les redéfinit fait planter toute conversion en texte ou en nombre). Aucun message de l'appli ne s'en sert.
const TRAPS = new Set(['__proto__', 'toString', 'valueOf']);
export const parseNet = text => JSON.parse(text, (k, v) => TRAPS.has(k) ? undefined : v);
// Une forme attendue (identifiant, nom, couleur, clé…) ne valide que du texte : une liste ou un objet est refusé tel
// quel, sans être converti en texte (en plus de parseNet : un filtre reste sûr, d'où que vienne ce qu'il lit).
export class Shape extends RegExp {
  test(s) { return typeof s === 'string' && super.test(s); }
}
export const shape = re => new Shape(re.source, re.flags);
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newRoomCode() {
  const r = crypto.getRandomValues(new Uint8Array(9));
  return [...r].map(x => ALPHA[x % ALPHA.length]).join('');
}
export const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---------- Validation de ce qui arrive (les messages viennent d'inconnus) ---------- */
const TYPES = new Set(['hello', 'ping', 'part', 'say', 'bye', 'rtc']);
const AV = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const short = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
export function cleanMsg(m, validLang) {
  if (!m || typeof m !== 'object' || !TYPES.has(m.t)) return null;
  if (typeof m.id !== 'string' || typeof m.from !== 'string' || m.id.length > 40 || m.from.length > 40) return null;
  const o = { t: m.t, id: m.id, from: m.from };
  if (m.lang !== undefined) { if (!validLang(m.lang)) return null; o.lang = m.lang; }
  if (m.name !== undefined) o.name = short(m.name, 40).trim() || '?';
  if (m.user !== undefined) o.user = short(m.user, 30).replace(/[^\w.\-]/g, '');
  if (typeof m.color === 'string' && /^#[0-9a-f]{6}$/i.test(m.color)) o.color = m.color;
  if (typeof m.av === 'string' && m.av.length < 24000 && AV.test(m.av)) o.av = m.av;
  if (m.text !== undefined) o.text = short(m.text, 1200);
  if (m.typed) o.typed = true;
  if (m.st) o.st = 1;
  if (m.vf !== undefined) { const v = cleanVf(m.vf); if (v) o.vf = v; } // sa voix (hauteur, débit), pour la voix ressemblante
  if ((o.t === 'say' || o.t === 'part') && (!o.lang || typeof o.text !== 'string')) return null;
  if (o.t === 'say' && !o.text.trim()) return null;
  if (o.t === 'rtc' && !cleanRtc(m, o)) return null;
  return o;
}
// Appel vidéo : offre/réponse (SDP), chemins réseau (ICE) et état caméra/micro, adressés à une seule personne.
export const MAX_CANDS = 30;
function cleanCand(c) {
  if (!c || typeof c !== 'object' || typeof c.candidate !== 'string' || c.candidate.length > 800) return null;
  return { candidate: c.candidate, sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid.slice(0, 32) : null, sdpMLineIndex: Number.isInteger(c.sdpMLineIndex) ? c.sdpMLineIndex : null };
}
function cleanRtc(m, o) {
  if (typeof m.to !== 'string' || !m.to || m.to.length > 40) return false;
  o.to = m.to;
  if (m.sdp !== undefined) {
    const d = m.sdp;
    if (!d || typeof d !== 'object' || !['offer', 'answer'].includes(d.type) || typeof d.sdp !== 'string' || d.sdp.length > 24000) return false;
    o.sdp = { type: d.type, sdp: d.sdp };
  }
  if (m.cand !== undefined) { o.cand = cleanCand(m.cand); if (!o.cand) return false; }
  // tous mes chemins réseau d'un coup (un relais perd parfois des messages : un seul message a plus de chances d'arriver)
  if (m.cands !== undefined) {
    if (!Array.isArray(m.cands) || m.cands.length > MAX_CANDS) return false;
    o.cands = m.cands.map(cleanCand);
    if (o.cands.some(c => !c)) return false;
  }
  if (m.cam !== undefined) o.cam = !!m.cam;
  if (m.mic !== undefined) o.mic = !!m.mic;
  if (m.tts !== undefined) o.tts = !!m.tts; // ma vraie voix ne passe pas : lis mes phrases à voix haute
  if (m.scr !== undefined) o.scr = !!m.scr; // je partage mon écran (à montrer en entier)
  if (m.end) o.end = true;                  // je raccroche avec toi (les autres restent dans l'appel)
  // la connexion refaite à neuf : son numéro (les messages d'une connexion plus ancienne sont ignorés)
  if (m.e !== undefined) { if (!Number.isInteger(m.e) || m.e < 0 || m.e > 1000) return false; o.e = m.e; }
  if (m.reset) o.reset = true;
  return o.reset || o.sdp || o.cand || o.cands?.length || o.cam !== undefined || o.mic !== undefined || o.tts !== undefined || o.scr !== undefined || !!o.end;
}

/* ---------- Salon ---------- */
// Protection contre les abus : les relais sont publics, n'importe qui peut écrire sur le sujet d'un salon.
// Rien de ce qui suit ne gêne une vraie conversation (mesuré : une personne qui parle envoie ~2 messages par seconde).
export const ROOM_LIMITS = {
  maxBytes: 70000,        // un message légitime pèse moins (photo de profil 24 000 caractères au plus) : plus gros = jeté sans être déchiffré
  burst: 600, perSec: 300, // au plus 300 messages par seconde déchiffrés pour tout le salon (rafale de 600) : protège le processeur, pas la conversation (64 personnes qui parlent toutes = ~150 par seconde)
  maxPeople: 64,          // un salon n'a pas plus de 64 personnes : au-delà, ce sont de faux participants
  perPeer: { part: [12, 3000], hello: [16, 10000], ping: [6, 10000], rtc: [120, 10000], say: [14, 10000] }, // [messages, fenêtre en ms] par personne
  outbox: 12, outboxMs: 90000, flushGap: 250, // phrases gardées pendant une coupure : 12 au plus (le destinataire en accepte 14 par 10 s), 90 s au plus, renvoyées une toutes les 250 ms
};

// Évènements : join(p), update(p), leave(p), part(p, text), say(p, msg), rtc(p, msg), online(bool), sent(id)
export class Room {
  constructor(bus, roomId, me, { onEvent, validLang, silent = false, now = () => Date.now() } = {}) {
    Object.assign(this, { bus, id: normRoom(roomId), me, onEvent: onEvent || (() => {}), validLang: validLang || (() => true), silent, now });
    this.people = new Map(); this.seen = new Set(); this.rate = new Map(); this.muted = new Set();
    this.outbox = []; this.tokens = ROOM_LIMITS.burst; this.tokAt = now(); this.dropped = { size: 0, flood: 0, peer: 0, people: 0 };
  }
  async join() {
    const { topic, key } = await roomKeys(this.id);
    if (this.left) return; // parti pendant que le salon s'ouvrait : rien ne doit rester branché (ni minuteur, ni abonnement, ni présence)
    Object.assign(this, { topic, key });
    this.off = this.bus.on(topic, p => this._in(p));
    this.offState = this.bus.onState(on => { this.onEvent('online', on); if (on && !this.silent) this.hello(true); if (on) this._flush(); });
    if (!this.silent) {
      // « au revoir » préparé d'avance : il part tout de suite, même si on ferme la page
      this.byeBox = await seal(key, { t: 'bye', id: rid(), from: this.me.id });
      if (this.left) return; // idem : leave() est déjà passé, il n'a rien trouvé à arrêter ici
      this.hello(true);
      this.hb = setInterval(() => this.send({ t: 'ping', name: this.me.name, lang: this.me.lang }), 12000);
    }
    this.sweep = setInterval(() => {
      const now = Date.now();
      for (const [id, p] of this.people) if (now - p.last > 40000) { this.people.delete(id); this.onEvent('leave', p); }
      for (const [k, l] of this.rate) if (!l.length || now - l[l.length - 1] > 12000) this.rate.delete(k); // pas de mémoire qui grossit
    }, 5000);
  }
  hello(full) {
    const m = this.me;
    return this.send({ t: 'hello', name: m.name, user: m.user, lang: m.lang, color: m.color, vf: m.vf || undefined, av: full ? m.avSmall || undefined : undefined });
  }
  // Rend le message ; message.queued = true si aucun relais n'était joignable : une phrase (« say ») est alors gardée
  // et repart toute seule dès que la connexion revient (évènement « sent »). Le reste (présence, « en train de
  // parler ») n'a plus de sens une fois en retard : il n'est pas gardé.
  async send(o) {
    if (!this.key) return o;
    o.id = o.id || rid(); o.from = this.me.id;
    this.seen.add(o.id);
    const box = await seal(this.key, o);
    // parti pendant le chiffrement : une présence qui part après le « au revoir » ferait revenir la personne chez les autres
    if (this.left && (o.t === 'hello' || o.t === 'ping' || o.t === 'part')) return o;
    // une phrase ne double jamais celles qui attendent encore leur tour (la reprise les renvoie une à une) : elle passe derrière
    if (!(o.t === 'say' && this.outbox.length) && this.bus.publish(this.topic, box)) return o;
    if (o.t === 'say') {
      this.outbox.push({ id: o.id, box, at: this.now() });
      if (this.outbox.length > ROOM_LIMITS.outbox) this.outbox.shift();
      Object.defineProperty(o, 'queued', { value: true, enumerable: false });
      // si la connexion est là et que personne ne vide la file, on la relance (pas tout de suite : l'appelant doit d'abord savoir « en attente »)
      setTimeout(() => this._flush().catch(() => {}), 0);
    }
    return o;
  }
  async _flush() {
    if (this.flushing) return;
    this.flushing = true;
    try {
      while (this.outbox.length && !this.left) {
        const m = this.outbox[0];
        if (this.now() - m.at > ROOM_LIMITS.outboxMs) { this.outbox.shift(); continue; } // trop vieux : la conversation a continué sans lui
        if (!this.bus.publish(this.topic, m.box)) break;                                // la connexion est repartie : on réessaiera
        this.outbox.shift();
        try { this.onEvent('sent', m.id); } catch { /* une erreur de l'écran ne doit pas bloquer les phrases suivantes */ }
        await new Promise(r => setTimeout(r, ROOM_LIMITS.flushGap));                    // une à la fois : les autres en acceptent 14 par 10 s
      }
    } finally { this.flushing = false; }
  }
  // « seau à jetons » pour tout le salon : rend faux quand trop de messages arrivent d'un coup
  // (l'horloge qui recule, par exemple après une mise à l'heure du téléphone, ne doit pas vider le seau : durée jamais négative)
  _allow() {
    const t = this.now(), L = ROOM_LIMITS;
    this.tokens = Math.min(L.burst, this.tokens + Math.max(0, t - this.tokAt) * L.perSec / 1000); this.tokAt = t;
    if (this.tokens < 1) return false;
    this.tokens -= 1; return true;
  }
  _peerOk(from, kind) {
    const lim = ROOM_LIMITS.perPeer[kind]; if (!lim) return true;
    // une trace « dans le futur » (l'horloge a reculé) n'a plus de sens : elle est oubliée, sinon la personne resterait bloquée jusqu'à ce que l'horloge la rattrape
    const key = from + '|' + kind, now = this.now(), list = (this.rate.get(key) || []).filter(x => now >= x && now - x < lim[1]);
    list.push(now); this.rate.set(key, list);
    return list.length <= lim[0];
  }
  async _in(payload) {
    // avant tout déchiffrement : trop gros, ou trop de messages à la fois (le sujet est public, n'importe qui peut y écrire)
    if (payload.length > ROOM_LIMITS.maxBytes) { this.dropped.size++; return; }
    if (!this._allow()) { this.dropped.flood++; return; }
    const raw = await unseal(this.key, payload);
    const m = cleanMsg(raw, this.validLang);
    if (!m || this.seen.has(m.id)) return;
    this.seen.add(m.id); if (this.seen.size > 3000) this.seen = new Set([...this.seen].slice(-1500));
    if (m.from === this.me.id) return;
    // anti-flood par personne (« say » : 14 par 10 s, comme avant ; « part », présence et appel aussi)
    if (!this._peerOk(m.from, m.t)) { this.dropped.peer++; return; }
    let p = this.people.get(m.from);
    if (m.t === 'bye') { if (p) { this.people.delete(m.from); this.onEvent('leave', p); } return; }
    if (!p && this.people.size >= ROOM_LIMITS.maxPeople) { this.dropped.people++; return; }
    const isNew = !p;
    if (!p) { p = { id: m.from, name: m.name || '?', user: '', lang: m.lang || 'en-US', color: '#888888', av: '' }; this.people.set(m.from, p); }
    p.last = Date.now();
    let changed = false;
    for (const k of ['name', 'user', 'lang', 'color', 'av']) if (m[k] && p[k] !== m[k]) { p[k] = m[k]; changed = true; }
    if (m.vf && (p.vf?.f0 !== m.vf.f0 || p.vf?.sr !== m.vf.sr)) { p.vf = m.vf; changed = true; }
    if (isNew) {
      this.onEvent('join', p);
      if (!this.silent) { clearTimeout(this.helloT); this.helloT = setTimeout(() => this.hello(true), 300 + Math.random() * 700); }
    } else if (changed) this.onEvent('update', p);
    if (this.muted.has(m.from)) return;
    if (m.t === 'part') this.onEvent('part', p, m.text, m);
    if (m.t === 'say') this.onEvent('say', p, m);
    if (m.t === 'rtc' && m.to === this.me.id) this.onEvent('rtc', p, m);
  }
  leave() {
    this.left = true;
    if (!this.silent && this.byeBox) this.bus.publish(this.topic, this.byeBox);
    clearInterval(this.hb); clearInterval(this.sweep); clearTimeout(this.helloT);
    this.off?.(); this.offState?.();
    this.people.clear();
  }
}
