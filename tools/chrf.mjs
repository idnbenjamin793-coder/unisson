// chrF : score de ressemblance entre une traduction et une référence, par n-grammes de caractères (n = 1 à 6, β = 2).
// De 0 à 100. Sensible à la casse et à la ponctuation, comme la version d'origine (Popović, 2015). Sans dépendance.
const grams = (s, n) => { const t = s.normalize('NFC').replace(/\s+/g, ''), m = new Map(); for (let i = 0; i + n <= t.length; i++) { const g = t.slice(i, i + n); m.set(g, (m.get(g) || 0) + 1); } return m; };
export function chrf(hyp, ref, N = 6, beta = 2) {
  let P = 0, R = 0, k = 0;
  for (let n = 1; n <= N; n++) {
    const h = grams(hyp, n), r = grams(ref, n);
    const hn = [...h.values()].reduce((a, b) => a + b, 0), rn = [...r.values()].reduce((a, b) => a + b, 0);
    if (!hn || !rn) continue;
    let hit = 0; for (const [g, c] of h) hit += Math.min(c, r.get(g) || 0);
    P += hit / hn; R += hit / rn; k++;
  }
  if (!k) return 0;
  P /= k; R /= k;
  return P + R === 0 ? 0 : 100 * (1 + beta * beta) * P * R / (beta * beta * P + R);
}
