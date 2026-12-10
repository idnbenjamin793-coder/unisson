// Multichat — la voix d'une personne, mesurée sur l'appareil (rien n'est enregistré ni envoyé, sauf deux nombres) :
// sa hauteur (grave ou aiguë, en Hz) et son débit (syllabes par seconde).
// Avec ça, ses phrases traduites sont lues par la voix du téléphone la plus proche (homme ou femme),
// réglée pour lui ressembler : plus grave ou plus aiguë, plus posée ou plus rapide.
// Ce n'est PAS sa vraie voix (ce serait un clonage, payant et sur un serveur) : c'est une voix qui lui ressemble.

export const F0_LO = 70, F0_HI = 400;
export const SR_MID = 4.4;  // débit « normal » mesuré par cette méthode (syllabes par seconde de parole)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const r1 = x => Math.round(x * 10) / 10;

/* ---------- Hauteur ---------- */
// Hauteur d'un bout de son (~40 ms), méthode YIN simplifiée. Rend 0 s'il n'y a pas de voix nette.
export function pitchOf(buf, rate) {
  // ramené à ~16 kHz : moins de calculs, bien assez pour une voix
  const k = Math.max(1, Math.floor(rate / 16000)), sr = rate / k, n = Math.floor(buf.length / k);
  const x = new Float32Array(n);
  let e = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += buf[i * k + j]; x[i] = s / k; e += x[i] * x[i]; }
  if (Math.sqrt(e / n) < 0.006) return 0;
  const lo = Math.floor(sr / F0_HI), hi = Math.min(Math.ceil(sr / F0_LO), Math.floor(n / 2));
  if (hi <= lo + 2) return 0;
  const W = n - hi - 1, c = new Float32Array(hi + 2);
  // différence moyenne normalisée cumulée : proche de 0 quand le son se répète après « tau » échantillons
  let run = 0; c[0] = 1;
  for (let tau = 1; tau <= hi + 1; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const v = x[i] - x[i + tau]; s += v * v; }
    run += s; c[tau] = run ? s * tau / run : 1;
  }
  let tau = -1;
  for (let t = lo; t <= hi; t++) if (c[t] < 0.22) { while (t < hi && c[t + 1] < c[t]) t++; tau = t; break; }
  if (tau < 0) return 0;
  let best = tau;
  if (tau > 1 && tau <= hi) { const a = c[tau - 1], b = c[tau], g = c[tau + 1], den = a - 2 * b + g; if (den > 0) best = tau + (a - g) / (2 * den); }
  const f = sr / best;
  return f >= F0_LO && f <= F0_HI ? f : 0;
}

// Médiane, sans les erreurs d'octave (une mesure au double ou à la moitié de la vraie hauteur)
export function steadyPitch(list) {
  const v = list.filter(x => x > 0).sort((a, b) => a - b);
  if (!v.length) return 0;
  const m = v[v.length >> 1], ok = v.filter(x => x > m * 0.7 && x < m * 1.45);
  return ok[ok.length >> 1] || m;
}

/* ---------- Débit ---------- */
// env : énergie du son toutes les dt secondes (NaN = coupure : quelqu'un d'autre parlait).
// On compte les « bosses » d'énergie (à peu près une par syllabe) pendant qu'on parle.
export function syllableRate(env, dt) {
  const vals = env.filter(x => Number.isFinite(x)).sort((a, b) => a - b);
  if (vals.length < 20) return null;
  const floor = vals[Math.floor(vals.length * 0.1)], top = vals[Math.floor(vals.length * 0.95)];
  if (top < 0.012 || top < floor * 2.5) return null;
  const thr = floor + (top - floor) * 0.2;
  const at = i => (Number.isFinite(env[i]) ? env[i] : 0);
  const sm = env.map((x, i) => Number.isFinite(x) ? (at(i - 1) + 2 * x + at(i + 1)) / 4 : NaN);
  const minGap = Math.ceil(0.1 / dt), bridge = Math.round(0.3 / dt);
  let peaks = 0, last = -1e9, lastVal = 0, valley = Infinity, voiced = 0, quiet = 0;
  for (let i = 0; i < sm.length; i++) {
    const y = sm[i];
    if (!Number.isFinite(y)) { valley = 0; quiet = bridge + 1; continue; }
    // temps de parole : au-dessus du seuil, plus les petits silences entre deux mots
    if (y > thr) { if (quiet <= bridge) voiced += quiet; voiced++; quiet = 0; } else quiet++;
    valley = Math.min(valley, y);
    const prev = Number.isFinite(sm[i - 1]) ? sm[i - 1] : 0, next = Number.isFinite(sm[i + 1]) ? sm[i + 1] : 0;
    if (y > thr && y >= prev && y > next && i - last >= minGap && valley < 0.82 * Math.min(y, lastVal || y * 2)) {
      peaks++; last = i; lastVal = y; valley = y;
    }
  }
  const sec = voiced * dt;
  if (sec < 1 || peaks < 3) return null;
  return { sr: clamp(peaks / sec, 1.5, 10), voiced: sec };
}

/* ---------- Le profil d'une voix : { f0, sr } (+ sec : secondes de voix mesurées) ---------- */
export function cleanVf(v) {
  if (!v || typeof v !== 'object') return null;
  const f0 = typeof v.f0 === 'number' ? v.f0 : NaN, sr = typeof v.sr === 'number' ? v.sr : NaN; // jamais converti : un objet piégé ferait planter
  if (!Number.isFinite(f0) || !Number.isFinite(sr) || f0 < 60 || f0 > 400 || sr < 1.5 || sr > 10) return null;
  return { f0: Math.round(f0), sr: r1(sr) };
}
// ancienne mesure + nouvelle : moyenne pondérée par le temps de voix (les vieilles mesures comptent moins)
export function mergeVf(a, b) {
  if (!b) return a || null;
  if (!a) return b;
  const wa = Math.min(a.sec || 2, 90), wb = b.sec || 2, w = wa + wb;
  return { f0: Math.round((a.f0 * wa + b.f0 * wb) / w), sr: r1((a.sr * wa + b.sr * wb) / w), sec: Math.min(900, Math.round((a.sec || 0) + (b.sec || 0))) };
}
// en mots : hauteur (très grave → très aiguë) et débit (posé, normal, rapide)
export function describeVf(v) {
  if (!v) return null;
  const pitch = v.f0 < 100 ? 'vlow' : v.f0 < 140 ? 'low' : v.f0 < 180 ? 'mid' : v.f0 < 240 ? 'high' : 'vhigh';
  const pace = v.sr < SR_MID * 0.85 ? 'slow' : v.sr > SR_MID * 1.15 ? 'fast' : 'normal';
  return { pitch, pace };
}

/* ---------- Choisir et régler une voix du téléphone ---------- */
export const wantGender = v => (v ? (v.f0 < 165 ? 'm' : 'f') : '');

// Homme ou femme, d'après le nom de la voix (Windows/Edge, Apple, Chrome). '' = on ne sait pas.
const F_NAMES = `denise eloise vivienne brigitte celeste coralie jacqueline josephine yvette sylvie charline ariane hortense julie
  jenny aria ana michelle sonia libby maisie natasha clara neerja emily leah molly asilia imani rehema luna rosa zira hazel susan catherine heera linda
  katja amala seraphina elke gisela klarissa louisa maja tanja hedda elvira ximena dalia irene laia lia helena laura sabina abril arnau
  elsa isabella fiamma imelda palmira pierina nanami aoi mayu shiori haruka ayumi sayaka xiaoxiao xiaoyi xiaohan xiaomo xiaoqiu xiaorui xiaoshuang xiaoxuan xiaoyan xiaozhen huihui yaoyao hiumaan hiugaai
  sunhi jimin seohyeon soonbok yujin heami hila salma zariyah amany fatima hoda francisca thalita brenda elza giovanna leila leticia manuela raquel fernanda
  swara kalpana svetlana dariya colette fenna zofia agnieszka emel sofie hillevi polina hoaimy premwadee achara gadis athina
  samantha karen moira tessa victoria allison ava kate serena fiona veena joelle noelle zoe martha nicky amelie audrey aurelie marie
  monica paulina marisol angelica isabela soledad anna petra alice federica paola emma kyoko oren tingting sinji meijia yushu yuna sora carmit laila
  luciana joana catarina milena katya lekha ellen claire zosia ewa yelda alva klara melina kanya narisa damayanti linh lesya sara satu tunde mariska ioana maria irina heloisa zuzana vlasta`;
const M_NAMES = `henri remy alain claude jerome maurice yves antoine jean thierry gerard fabrice paul
  guy christopher eric roger steffan ryan thomas william liam prabhat connor luke mitchell abeo elimu wayne james sam david mark george richard ravi
  conrad killian florian kasper klaus ralf bernd christoph alvaro jorge gerardo liberto luciano pelayo pablo raul enric
  diego giuseppe benigno calimero cataldo gianni lisandro rinaldo cosimo keita daichi naoki ichiro yunjian yunxi yunxia yunyang yunye yunze kangkang wanlung
  injoon hyunsu bongjin gookmin minsu avri asaf shakir hamed naayf antonio donato fabio humberto julio nicolau duarte daniel
  madhur hemant dmitry pavel maarten marek ahmet mattias ostap namminh niwat ardi nestoras
  alex fred tom rishi evan nathan oliver arthur aaron gordon lee jacques nicolas juan carlos markus yannick martin luca otoya hattori
  maged tarik felipe yuri xander krzysztof cem oskar nikos stefan limu jakub filip`;
const setOf = s => new Set(s.split(/\s+/).filter(Boolean));
const FN = setOf(F_NAMES), MN = setOf(M_NAMES);
const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function genderOf(v) {
  const n = fold(v?.name || '');
  if (/\b(female|woman|femme|frau|mujer|donna|mulher|kobieta)\b/.test(n)) return 'f';
  if (/\b(male|man|homme|mann|hombre|uomo|homem)\b/.test(n)) return 'm';
  const w = n.replace(/^(microsoft|google|apple|com\.apple\.\S+)\s+/, '').match(/[a-z]+(?:-[a-z]+)?/);
  if (!w) return '';
  const k = w[0].replace('-', '');
  return FN.has(k) ? 'f' : MN.has(k) ? 'm' : '';
}
// voix « pour rire » ou très robotiques (Mac) : jamais pour quelqu'un qui parle
export const oddVoice = v => /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|pipe organ)\b/i.test(v?.name || '') ? 6
  : /^(grandma|grandpa|junior|ralph|kathy|princess|eddy|flo|reed|rocko|sandy|shelley)\b/i.test(v?.name || '') ? 3 : 0;

// Réglage d'une voix pour ressembler à quelqu'un : hauteur (0,7 à 1,35) et vitesse (0,88 à 1,15)
export function shapeFor(vf, voiceGender = '') {
  if (!vf) return null;
  const base = voiceGender === 'm' ? 120 : voiceGender === 'f' ? 205 : 190; // hauteur habituelle de la voix du téléphone
  return { pitch: r2(clamp(vf.f0 / base, 0.7, 1.35)), rate: r2(clamp(Math.pow(vf.sr / SR_MID, 0.6), 0.88, 1.15)) };
}
const r2 = x => Math.round(x * 100) / 100;
// Voix en ligne (une seule voix, plutôt féminine) : on la rend plus grave en la ralentissant sans garder la hauteur
export const cloudShift = vf => (vf ? r2(clamp(vf.f0 / 200, 0.84, 1.06)) : 1);

/* ---------- Mesurer ---------- */
// Le calcul, image par image (toutes les 25 ms) : séparé du micro pour pouvoir le tester sans navigateur.
export const DT = 0.025;
export class VoiceStats {
  constructor() { this.env = []; this.f0s = []; this.n = 0; this.loud = 0; this.cut = false; this.peak = 0; this.frames = 0; }
  // buf : les ~40 dernières ms de son ; ok : faux quand ce n'est pas moi qui parle
  frame(buf, rate, ok = true) {
    const step = Math.min(buf.length, Math.max(64, Math.round(rate * DT)));
    let s = 0; for (let i = buf.length - step; i < buf.length; i++) s += buf[i] * buf[i];
    const rms = Math.sqrt(s / step);
    this.peak = Math.max(this.peak, rms);  // le plus fort entendu (0 : le micro ne donne que du silence)
    this.frames++;
    if (!ok) { if (!this.cut) { this.env.push(NaN); this.cut = true; } return rms; }
    this.cut = false; this.env.push(rms); this.n++;
    if (rms > 0.015) this.loud++;
    if (this.n % 2 === 0 && rms > 0.012) { const f = pitchOf(buf, rate); if (f) this.f0s.push(f); }
    if (this.env.length > 9600) this.env.splice(0, 2400);  // on garde les 4 dernières minutes
    if (this.f0s.length > 4000) this.f0s.splice(0, 1000);
    return rms;
  }
  get voiced() { return this.loud * DT; }  // secondes où l'on parle (approximatif, pour la barre de progression)
  read() {
    const f0 = steadyPitch(this.f0s), r = syllableRate(this.env, DT);
    if (!f0 || this.f0s.length < 16 || !r) return null;
    return { f0: Math.round(f0), sr: r1(r.sr), sec: Math.round(r.voiced) || 1 };
  }
}
// Mesure un enregistrement entier (tests, fichiers)
export function measureSamples(x, rate, win = 2048) {
  const st = new VoiceStats(), hop = Math.round(rate * DT);
  for (let end = win; end <= x.length; end += hop) st.frame(x.subarray(end - win, end), rate);
  return st.read();
}

/* ---------- Mesurer en direct, depuis un micro ---------- */
// stream : le flux du micro. ac : un AudioContext déjà ouvert (sinon on en crée un).
// gate() : faux quand ce n'est pas moi qui parle (une traduction est lue, quelqu'un d'autre parle…).
export function voiceMeter(stream, { ac, gate = () => true, onLevel } = {}) {
  const track = stream?.getAudioTracks?.()[0];
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!track || (!ac && !AC)) return null;
  const own = !ac;
  let src, an;
  try {
    ac = ac || new AC();
    src = ac.createMediaStreamSource(new MediaStream([track]));
    an = ac.createAnalyser(); an.fftSize = 2048; src.connect(an);
  } catch { if (own) try { ac?.close(); } catch { /* rien */ } return null; }
  if (ac.state === 'suspended') ac.resume?.().catch(() => {});
  const buf = new Float32Array(an.fftSize), st = new VoiceStats();
  const iv = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    onLevel?.(st.frame(buf, ac.sampleRate, gate()));
  }, DT * 1000);
  return {
    read: () => st.read(),
    get voiced() { return st.voiced; },
    get peak() { return st.peak; },
    get frames() { return st.frames; },
    get live() { return ac.state === 'running'; },  // un son mesuré pour de vrai (pas en pause)
    stop() {
      clearInterval(iv);
      try { src.disconnect(); } catch { /* rien */ }
      if (own) try { ac.close(); } catch { /* rien */ }
      return st.read();
    },
  };
}
