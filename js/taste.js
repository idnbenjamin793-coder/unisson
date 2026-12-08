// Le fil « pour toi » : dans quel ordre montrer les publications. Tout se calcule sur l'appareil ; ce que j'aime,
// ce que je regarde longtemps et ce que je passe vite reste chez moi (rien n'est envoyé).
//
// Chaque publication a une « empreinte » (CLIP, 512 nombres, voir js/see.worker.js) : deux publications qui
// montrent la même chose ont des empreintes proches. Mon goût est une empreinte aussi, apprise de ce que je fais :
//   - j'aime une publication ............................ +3 (je retire mon « j'aime » : -3)
//   - je reste longtemps dessus (vidéo regardée) ......... +1 à +1,5
//   - je la passe tout de suite ......................... -0,3
//   - une personne que j'apprécie l'aime ................ +1 (moins que mon propre « j'aime »)
//   - sondage de la première semaine « Cette vidéo t'a intéressé·e ? » : oui +2, non -2, et « non » fait aussi
//     descendre nettement les publications du même sujet (ctx.votes : [{ e, w, t }])
// Score d'une publication = popularité (surtout au début, quand on ne sait encore rien de moi)
//                         + ressemblance avec mon goût (de plus en plus, à mesure que j'agis)
//                         + aimée par des personnes que j'apprécie, compte suivi, nouveauté ; − déjà vue.
export const DIM = 512;
export const W = { like: 3, friend: 1, watch: 1, full: 1.5, skip: -0.3, poll: 2 };
const EMB = /^[A-Za-z0-9+/]{683}=$/; // 512 octets en base64

export function decodeEmb(s) {
  if (typeof s !== 'string' || !EMB.test(s)) return null;
  let b;
  try { b = typeof atob === 'function' ? Uint8Array.from(atob(s), c => c.charCodeAt(0)) : new Uint8Array(Buffer.from(s, 'base64')); } catch { return null; }
  if (b.length !== DIM) return null;
  const v = new Float32Array(DIM);
  for (let i = 0; i < DIM; i++) v[i] = b[i] > 127 ? b[i] - 256 : b[i];
  return unit(v);
}
export function encodeEmb(v) {
  let m = 0; for (const x of v) m = Math.max(m, Math.abs(x));
  const b = new Uint8Array(DIM);
  for (let i = 0; i < DIM; i++) b[i] = (Math.max(-127, Math.min(127, Math.round((v[i] || 0) / (m || 1) * 127))) + 256) % 256;
  if (typeof btoa === 'function') { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }
  return Buffer.from(b).toString('base64');
}
export function unit(v) {
  let s = 0; for (const x of v) s += x * x;
  s = Math.sqrt(s);
  const o = new Float32Array(v.length);
  if (s) for (let i = 0; i < v.length; i++) o[i] = v[i] / s;
  return o;
}
export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
// plusieurs images d'une vidéo → une empreinte
export function mean(list) {
  const o = new Float32Array(DIM);
  for (const v of list) for (let i = 0; i < DIM; i++) o[i] += v[i];
  return unit(o);
}

// les sujets d'une empreinte : comme CLIP les classe (proportions qui font 1), les plus nets d'abord
export function topicsOf(v, topics, { max = 3, min = 0.12 } = {}) {
  if (!v || !topics?.length) return [];
  const s = topics.map(([k, e]) => [k, 100 * dot(v, e)]), top = Math.max(...s.map(x => x[1]));
  const ex = s.map(([k, x]) => [k, Math.exp(x - top)]), sum = ex.reduce((a, x) => a + x[1], 0);
  return ex.map(([k, x]) => ({ k, p: x / sum })).sort((a, b) => b.p - a.p).filter((x, i) => i === 0 || x.p >= min).slice(0, max);
}

// mon goût : la somme pondérée des empreintes de ce que j'ai fait (gardée sur l'appareil)
export const newTaste = () => ({ v: new Array(DIM).fill(0), n: 0, w: 0 });
export function learn(t, emb, w) {
  if (!t || !emb || !w) return t;
  for (let i = 0; i < DIM; i++) t.v[i] = Math.round((t.v[i] + w * emb[i]) * 1e4) / 1e4;
  t.n += 1; t.w += Math.abs(w);
  return t;
}
// combien je compte sur mon goût plutôt que sur la popularité : 0 au début, 0,8 au plus
export const trust = (t, votes = []) => Math.min(0.8, ((t?.w || 0) + votes.reduce((s, x) => s + Math.abs(x.w), 0)) / 25);

// ctx : { taste, now, emb(p) → Float32Array|null, likes(p) → nombre, friends(p) → nombre de personnes que
//         j'apprécie qui l'aiment, followed(p), mine(p), seen(p) → ms déjà passées dessus, rand() }
export function score(p, ctx, sims) {
  const ageH = Math.max(0, (ctx.now - (p.ts || ctx.now)) / 3600e3);
  const pop = Math.log1p(Math.max(0, ctx.likes(p))) / Math.log1p(Math.max(1, ctx.maxLikes)) * (0.6 + 0.4 * 0.5 ** (ageH / 72));
  const s = sims.get(p);
  const like = s == null ? 0.5 : sims.hi > sims.lo ? (s - sims.lo) / (sims.hi - sims.lo) : 0.5;
  const b = trust(ctx.taste, ctx.votes), f = ctx.friends(p), tp = ctx.topic?.(p);
  const parts = {
    pop: (1 - b) * pop,
    taste: b * like,
    friends: 0.25 * (1 - 0.6 ** f),
    follow: ctx.followed(p) ? 0.12 : 0,
    fresh: ageH < 6 ? 0.1 * (1 - ageH / 6) : 0,
    seen: ctx.seen(p) > 4000 ? -0.3 : ctx.seen(p) > 0 ? -0.1 : 0,
    poll: tp && ctx.votes?.some(x => x.w < 0 && x.t === tp) ? -0.4 : 0, // « pas ce style-là »
  };
  let total = 0; for (const k in parts) total += parts[k];
  return { total: total + 0.04 * ctx.rand(p), parts, like: s };
}

// l'ordre du fil ; mes publications de moins de 10 minutes restent en haut. Pas deux fois de suite le même auteur,
// ni trois fois le même sujet si autre chose s'en approche.
export function rank(posts, ctx) {
  const tv = tasteVec(posts, ctx);
  const sims = new Map(); let lo = Infinity, hi = -Infinity;
  if (tv) for (const p of posts) { const e = ctx.emb(p); if (!e) continue; const s = dot(tv, e); sims.set(p, s); lo = Math.min(lo, s); hi = Math.max(hi, s); }
  sims.lo = lo; sims.hi = hi;
  ctx = { ...ctx, maxLikes: Math.max(1, ...posts.map(p => ctx.likes(p))) };
  const top = posts.filter(p => ctx.mine(p) && ctx.now - p.ts < 600e3).sort((a, b) => b.ts - a.ts);
  const rest = posts.filter(p => !top.includes(p)).map(p => ({ p, s: score(p, ctx, sims), t: ctx.topic?.(p) }));
  const out = [...top], why = new Map();
  let last = top[top.length - 1], t1 = null, t2 = null;
  while (rest.length) {
    let bi = 0, bv = -Infinity;
    for (let i = 0; i < rest.length; i++) {
      const r = rest[i];
      const v = r.s.total - (last && r.p.by === last.by ? 0.2 : 0) - (r.t && r.t === t1 && r.t === t2 ? 0.1 : 0);
      if (v > bv) { bv = v; bi = i; }
    }
    const [r] = rest.splice(bi, 1);
    out.push(r.p); why.set(r.p, r.s); last = r.p; t2 = t1; t1 = r.t;
  }
  return { list: out, why };
}
// le goût du moment : le mien (j'aime ×3, regardé, passé) + ce qu'aiment les personnes que j'apprécie (×1)
function tasteVec(posts, ctx) {
  const v = new Float32Array(DIM); let any = false;
  if (ctx.taste?.w) { for (let i = 0; i < DIM; i++) v[i] = ctx.taste.v[i]; any = true; }
  for (const x of ctx.votes || []) { for (let i = 0; i < DIM; i++) v[i] += x.w * x.e[i]; any = true; }
  for (const p of posts) {
    const f = ctx.friends(p), e = f && ctx.emb(p);
    if (!e) continue;
    const w = W.friend * Math.min(3, f);
    for (let i = 0; i < DIM; i++) v[i] += w * e[i];
    any = true;
  }
  return any ? unit(v) : null;
}
// ce que vaut le temps passé sur une publication (ms visible ; vidéo : durée en ms, 0 pour une photo)
export function dwell(ms, dur) {
  if (ms < 1000) return W.skip;
  if (dur) return ms >= dur * 0.95 ? W.full : ms >= Math.min(6000, dur * 0.5) ? W.watch : 0;
  return ms >= 2500 ? W.watch * 0.7 : 0;
}
