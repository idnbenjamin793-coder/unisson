// Mesures de latence du pipeline parole → traduction → voix lue.
// Désactivé par défaut. Activer : localStorage['un.metrics'] = '1' (ou unMetrics.on() dans la console).
// Rien n'est envoyé sur le réseau : les mesures restent dans ce navigateur (unMetrics.dump() pour les exporter).
//
// Une ligne = une phrase, repérée par l'id du message. Les temps sont en ms depuis la première étape vue
// SUR CET APPAREIL (les horloges de deux téléphones ne sont pas comparables, donc pas de « bout en bout »
// entre deux appareils : côté émetteur on mesure parole → envoi, côté récepteur réception → voix lue).
//
// Étapes émetteur : first (premier mot reconnu), commit (phrase terminée), sent (envoyée au relais)
// Étapes récepteur : recv (reçue), tx (traduite), say (voix demandée), voice (le son démarre), end (fini)

const KEY = 'un.metrics', LOG = 'un.metrics.log', MAX = 300;
const now = () => (globalThis.performance?.now ? performance.now() : Date.now());
let on = false;
try { on = globalThis.localStorage?.getItem(KEY) === '1'; } catch { /* rien */ }

const live = new Map();
let rows = [];
try { if (on) rows = JSON.parse(localStorage.getItem(LOG) || '[]'); } catch { rows = []; }
let saveT;
function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem(LOG, JSON.stringify(rows.slice(-MAX))); } catch { /* quota */ } }, 1000);
}

export const enabled = () => on;

export const stamp = now;
// Note une étape pour la phrase `id`. `extra` : informations utiles (langues, service de traduction, longueur).
// at : l'instant de l'étape (stamp()) s'il est antérieur — ex. le premier mot entendu, avant que la phrase ait un id.
export function mark(id, stage, extra, at) {
  if (!on || !id) return;
  const t = at ?? now();
  let r = live.get(id);
  if (!r) {
    r = { id: String(id).slice(0, 40), at: Date.now(), t0: t, ms: {} };
    live.set(id, r);
    if (live.size > 60) live.delete(live.keys().next().value);
  }
  if (r.ms[stage] === undefined) r.ms[stage] = Math.round(t - r.t0);
  if (extra) for (const [k, v] of Object.entries(extra)) if (v !== undefined) r[k] = v;
}

// La phrase est finie (envoyée côté émetteur, lue ou abandonnée côté récepteur) : on la range.
export function finish(id, stage) {
  if (!on || !id) return;
  if (stage) mark(id, stage);
  const r = live.get(id); if (!r) return;
  live.delete(id);
  delete r.t0;
  rows.push(r);
  if (rows.length > MAX) rows = rows.slice(-MAX);
  persist();
}

// Centile par interpolation entre les deux mesures voisines (comme NumPy ou un tableur) : la médiane de [100, 900] est 500
// (et non 900), et le p95 de 8 mesures n'est pas simplement la plus grande. Sert aussi aux bancs de mesure (tools/).
export function percentile(a, p) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), i = p * (s.length - 1), lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
}
const pct = percentile;
// Intervalles qui comptent pour la personne qui écoute ou qui parle
export const SPANS = [
  ['first→commit', 'first', 'commit'],
  ['commit→sent', 'commit', 'sent'],
  ['recv→tx', 'recv', 'tx'],
  ['tx→say', 'tx', 'say'],       // attente : phrase précédente encore lue, ou je parle moi-même
  ['say→voice', 'say', 'voice'], // démarrage de la voix (système ou en ligne)
  ['recv→voice', 'recv', 'voice'],
  ['voice→end', 'voice', 'end'],
];
export function summary(list = rows) {
  const out = {};
  for (const [name, a, b] of SPANS) {
    const v = list.filter(r => r.ms[a] !== undefined && r.ms[b] !== undefined).map(r => r.ms[b] - r.ms[a]);
    if (v.length) out[name] = { n: v.length, p50: pct(v, 0.5), p95: pct(v, 0.95), max: Math.max(...v) };
  }
  const via = {};
  for (const r of list) if (r.via) via[r.via] = (via[r.via] || 0) + 1;
  if (Object.keys(via).length) out.via = via;
  return out;
}
export const dump = () => JSON.stringify(rows, null, 1);
export function clear() { rows = []; live.clear(); try { localStorage.removeItem(LOG); } catch { /* rien */ } }
export function setOn(v) {
  on = !!v;
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* rien */ }
}
