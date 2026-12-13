// Multichat — QR code (norme ISO/IEC 18004), écrit ici : la page n'accepte pas de script venu d'ailleurs.
// Mode octets (UTF-8), correction d'erreurs M (≈ 15 % du code peut être abîmé ou caché), versions 1 à 40.
// qrMatrix(texte) → tableau de lignes de booléens (vrai = module sombre) ; qrSvg(texte) → une image SVG prête à afficher.

// Codes de correction par bloc et nombre de blocs, pour chaque version (index 1 à 40), niveaux L et M.
const ECC = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
};
const BLOCKS = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
};
const FORMAT = { L: 1, M: 0 }; // bits du niveau dans l'information de format

// Nombre de modules qui portent des données (tout sauf les motifs fixes), pour une version
function rawModules(v) {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
  return n;
}
const dataCodewords = (v, l) => Math.floor(rawModules(v) / 8) - ECC[l][v] * BLOCKS[l][v];

/* ---------- Reed-Solomon sur GF(256), polynôme 0x11D ---------- */
function gmul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
  return z & 0xFF;
}
function rsDivisor(deg) {
  const r = new Array(deg).fill(0); r[deg - 1] = 1;
  let root = 1;
  for (let i = 0; i < deg; i++) {
    for (let j = 0; j < deg; j++) { r[j] = gmul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; }
    root = gmul(root, 0x02);
  }
  return r;
}
export function rsRemainder(data, div) {
  const r = new Array(div.length).fill(0);
  for (const b of data) {
    const f = b ^ r.shift(); r.push(0);
    div.forEach((d, i) => { r[i] ^= gmul(d, f); });
  }
  return r;
}

// Données → blocs, avec leurs codes de correction, entrelacés comme le veut la norme
function interleave(data, v, l) {
  const nb = BLOCKS[l][v], ecl = ECC[l][v], raw = Math.floor(rawModules(v) / 8);
  const short = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(ecl), blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = data.slice(k, k + shortLen - ecl + (i < short ? 0 : 1)); k += d.length;
    const e = rsRemainder(d, div);
    if (i < short) d.push(0); // place vide : les blocs courts ont un octet de moins
    blocks.push(d.concat(e));
  }
  const out = [];
  for (let i = 0; i < blocks[0].length; i++) for (let j = 0; j < blocks.length; j++) if (i !== shortLen - ecl || j >= short) out.push(blocks[j][i]);
  return out;
}

const bit = (x, i) => ((x >>> i) & 1) !== 0;
function alignPos(v) {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2, size = v * 4 + 17;
  const step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  const r = [6];
  for (let p = size - 7; r.length < n; p -= step) r.splice(1, 0, p);
  return r;
}
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

class Grid {
  constructor(v) {
    this.v = v; this.size = v * 4 + 17;
    this.m = Array.from({ length: this.size }, () => new Array(this.size).fill(false));
    this.fn = Array.from({ length: this.size }, () => new Array(this.size).fill(false));
  }
  set(x, y, dark) { this.m[y][x] = dark; this.fn[y][x] = true; }
  patterns() {
    const s = this.size;
    for (let i = 0; i < s; i++) { this.set(6, i, i % 2 === 0); this.set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [s - 4, 3], [3, s - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < s && y >= 0 && y < s) this.set(x, y, d !== 2 && d !== 4);
      }
    }
    const a = alignPos(this.v), n = a.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) this.set(a[i] + dx, a[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    this.format('M', 0); // réserve la place ; la vraie valeur est écrite avec le masque
    if (this.v >= 7) {
      let r = this.v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const bits = this.v << 12 | r;
      for (let i = 0; i < 18; i++) { const b = bit(bits, i), p = s - 11 + i % 3, q = Math.floor(i / 3); this.set(p, q, b); this.set(q, p, b); }
    }
  }
  format(l, mask) {
    const d = FORMAT[l] << 3 | mask; let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const bits = (d << 10 | r) ^ 0x5412, s = this.size;
    for (let i = 0; i <= 5; i++) this.set(8, i, bit(bits, i));
    this.set(8, 7, bit(bits, 6)); this.set(8, 8, bit(bits, 7)); this.set(7, 8, bit(bits, 8));
    for (let i = 9; i < 15; i++) this.set(14 - i, 8, bit(bits, i));
    for (let i = 0; i < 8; i++) this.set(s - 1 - i, 8, bit(bits, i));
    for (let i = 8; i < 15; i++) this.set(8, s - 15 + i, bit(bits, i));
    this.set(8, s - 8, true); // toujours sombre
  }
  place(cw) {
    const s = this.size; let i = 0;
    for (let right = s - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < s; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? s - 1 - vert : vert;
        if (!this.fn[y][x] && i < cw.length * 8) { this.m[y][x] = bit(cw[i >>> 3], 7 - (i & 7)); i++; }
      }
    }
  }
  mask(k) { const f = MASKS[k]; for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) if (!this.fn[y][x] && f(x, y)) this.m[y][x] = !this.m[y][x]; }
  // pénalité de la norme (suites, carrés, motifs qui ressemblent aux repères, équilibre clair/sombre) : on garde le masque le plus lisible
  penalty() {
    const s = this.size, m = this.m; let p = 0, dark = 0;
    const runs = line => { let run = 1; for (let i = 1; i <= line.length; i++) { if (i < line.length && line[i] === line[i - 1]) run++; else { if (run >= 5) p += run - 2; run = 1; } } };
    const finderLike = line => {
      const str = line.map(b => (b ? '1' : '0')).join('');
      for (const pat of ['10111010000', '00001011101']) { let k = str.indexOf(pat); while (k >= 0) { p += 40; k = str.indexOf(pat, k + 1); } }
    };
    for (let y = 0; y < s; y++) { runs(m[y]); finderLike(m[y]); }
    for (let x = 0; x < s; x++) { const col = m.map(r => r[x]); runs(col); finderLike(col); }
    for (let y = 0; y < s - 1; y++) for (let x = 0; x < s - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    for (const r of m) for (const c of r) if (c) dark++;
    const total = s * s;
    p += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
    return p;
  }
}

// mask : un masque imposé (0 à 7), pour les essais ; sinon le plus lisible des huit
export function qrMatrix(text, level = 'M', mask = -1) {
  const bytes = [...new TextEncoder().encode(String(text))];
  let v = 1;
  for (; v <= 40; v++) { const cap = dataCodewords(v, level) * 8, head = 4 + (v < 10 ? 8 : 16); if (head + bytes.length * 8 <= cap) break; }
  if (v > 40) throw new Error('qr: trop long');
  const cap = dataCodewords(v, level), bits = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xEC; bits.length < cap * 8; pad ^= 0xEC ^ 0x11) put(pad, 8);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  const cw = interleave(data, v, level);
  let best = null, bestP = Infinity;
  for (let k = 0; k < 8; k++) {
    if (mask >= 0 && k !== mask) continue;
    const g = new Grid(v); g.patterns(); g.place(cw); g.mask(k); g.format(level, k);
    const p = g.penalty();
    if (p < bestP) { bestP = p; best = g; }
  }
  return best.m;
}

// Une image SVG : modules sombres sur fond clair, avec la marge blanche de 4 modules que demandent les lecteurs
export function qrSvg(text, { dark = '#10162A', light = '#FFFFFF', label = '' } = {}) {
  const m = qrMatrix(text), n = m.length + 8;
  let d = '';
  m.forEach((row, y) => { for (let x = 0; x < row.length; x++) { if (!row[x]) continue; let w = 1; while (row[x + w]) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w - 1; } });
  const t = label ? `<title>${String(label).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c])}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img">${t}<rect width="${n}" height="${n}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}
