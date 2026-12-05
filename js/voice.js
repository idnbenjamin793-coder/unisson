// Unisson — la voix : langues, reconnaissance vocale, traduction, lecture à voix haute.

/* ---------- Langues ----------
   [code de reconnaissance/lecture (BCP-47), code Google Traduction, nom dans la langue] */
export const LANGS = [
  ['af-ZA', 'af', 'Afrikaans'], ['am-ET', 'am', 'አማርኛ'], ['ar-SA', 'ar', 'العربية'], ['ar-EG', 'ar', 'العربية (مصر)'],
  ['ar-MA', 'ar', 'العربية (المغرب)'], ['az-AZ', 'az', 'Azərbaycan'], ['bg-BG', 'bg', 'Български'], ['bn-BD', 'bn', 'বাংলা'],
  ['bs-BA', 'bs', 'Bosanski'], ['ca-ES', 'ca', 'Català'], ['cs-CZ', 'cs', 'Čeština'], ['da-DK', 'da', 'Dansk'],
  ['de-DE', 'de', 'Deutsch'], ['el-GR', 'el', 'Ελληνικά'], ['en-US', 'en', 'English (US)'], ['en-GB', 'en', 'English (UK)'],
  ['en-AU', 'en', 'English (Australia)'], ['en-IN', 'en', 'English (India)'], ['es-ES', 'es', 'Español (España)'],
  ['es-MX', 'es', 'Español (México)'], ['es-AR', 'es', 'Español (Argentina)'], ['et-EE', 'et', 'Eesti'], ['eu-ES', 'eu', 'Euskara'],
  ['fa-IR', 'fa', 'فارسی'], ['fi-FI', 'fi', 'Suomi'], ['fil-PH', 'tl', 'Filipino'], ['fr-FR', 'fr', 'Français'],
  ['fr-CA', 'fr', 'Français (Canada)'], ['gl-ES', 'gl', 'Galego'], ['gu-IN', 'gu', 'ગુજરાતી'], ['he-IL', 'iw', 'עברית'],
  ['hi-IN', 'hi', 'हिन्दी'], ['hr-HR', 'hr', 'Hrvatski'], ['hu-HU', 'hu', 'Magyar'], ['hy-AM', 'hy', 'Հայերեն'],
  ['id-ID', 'id', 'Bahasa Indonesia'], ['is-IS', 'is', 'Íslenska'], ['it-IT', 'it', 'Italiano'], ['ja-JP', 'ja', '日本語'],
  ['jv-ID', 'jw', 'Basa Jawa'], ['ka-GE', 'ka', 'ქართული'], ['kk-KZ', 'kk', 'Қазақ тілі'], ['km-KH', 'km', 'ខ្មែរ'],
  ['kn-IN', 'kn', 'ಕನ್ನಡ'], ['ko-KR', 'ko', '한국어'], ['lo-LA', 'lo', 'ລາວ'], ['lt-LT', 'lt', 'Lietuvių'],
  ['lv-LV', 'lv', 'Latviešu'], ['mk-MK', 'mk', 'Македонски'], ['ml-IN', 'ml', 'മലയാളം'], ['mn-MN', 'mn', 'Монгол'],
  ['mr-IN', 'mr', 'मराठी'], ['ms-MY', 'ms', 'Bahasa Melayu'], ['my-MM', 'my', 'မြန်မာ'], ['nb-NO', 'no', 'Norsk'],
  ['ne-NP', 'ne', 'नेपाली'], ['nl-NL', 'nl', 'Nederlands'], ['pa-IN', 'pa', 'ਪੰਜਾਬੀ'], ['pl-PL', 'pl', 'Polski'],
  ['pt-BR', 'pt', 'Português (Brasil)'], ['pt-PT', 'pt', 'Português (Portugal)'], ['ro-RO', 'ro', 'Română'],
  ['ru-RU', 'ru', 'Русский'], ['si-LK', 'si', 'සිංහල'], ['sk-SK', 'sk', 'Slovenčina'], ['sl-SI', 'sl', 'Slovenščina'],
  ['sq-AL', 'sq', 'Shqip'], ['sr-RS', 'sr', 'Српски'], ['su-ID', 'su', 'Basa Sunda'], ['sv-SE', 'sv', 'Svenska'],
  ['sw-KE', 'sw', 'Kiswahili'], ['ta-IN', 'ta', 'தமிழ்'], ['te-IN', 'te', 'తెలుగు'], ['th-TH', 'th', 'ไทย'],
  ['tr-TR', 'tr', 'Türkçe'], ['uk-UA', 'uk', 'Українська'], ['ur-PK', 'ur', 'اردو'], ['uz-UZ', 'uz', 'Oʻzbek'],
  ['vi-VN', 'vi', 'Tiếng Việt'], ['yue-HK', 'zh-TW', '粵語'], ['zh-CN', 'zh-CN', '中文（普通话）'], ['zh-TW', 'zh-TW', '中文（台灣）'],
  ['zu-ZA', 'zu', 'isiZulu'],
];
export const LANG = Object.fromEntries(LANGS.map(([code, tl, name]) => [code, {
  code, tl, name, base: code.split('-')[0], rtl: /^(ar|fa|he|ur)-/.test(code),
}]));
export const validLang = c => typeof c === 'string' && Object.hasOwn(LANG, c);
export const tlOf = c => LANG[c]?.tl || String(c).split('-')[0];
export const isRtl = c => !!LANG[c]?.rtl;

export function guessLang(list = globalThis.navigator?.languages || ['en-US']) {
  for (const l of list) {
    const exact = LANGS.find(([c]) => c.toLowerCase() === String(l).toLowerCase());
    if (exact) return exact[0];
  }
  for (const l of list) {
    const b = String(l).split('-')[0].toLowerCase();
    const base = LANGS.find(([c]) => c.split('-')[0] === (b === 'iw' ? 'he' : b === 'no' ? 'nb' : b));
    if (base) return base[0];
  }
  return 'en-US';
}

// Nom d'une langue, dit dans la langue de l'interface (« japonais », « Japanese »…).
const dnCache = new Map();
export function langLabel(code, ui, inline = false) {
  const k = code + '|' + ui + '|' + inline;
  if (dnCache.has(k)) return dnCache.get(k);
  let out = LANG[code]?.name || code;
  try {
    const dn = new Intl.DisplayNames([ui], { type: 'language' });
    const v = dn.of(code === 'yue-HK' ? 'yue' : LANG[code]?.base === 'fil' ? 'fil' : code.split('-')[0]);
    if (v && v !== code) {
      const region = code.split('-')[1];
      const sameBase = LANGS.filter(([c]) => c.split('-')[0] === code.split('-')[0]).length > 1;
      out = inline ? v : v.charAt(0).toLocaleUpperCase(ui) + v.slice(1);
      if (sameBase && region) {
        const rn = new Intl.DisplayNames([ui], { type: 'region' }).of(region);
        if (rn) out += ' (' + rn + ')';
      }
    }
  } catch { /* nom natif */ }
  dnCache.set(k, out);
  return out;
}

/* ---------- Traduction ---------- */
const GTX = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t';
const MM = { iw: 'he', jw: 'jv', no: 'nb', tl: 'fil' };
const mem = new Map();
let disk = {};
try { disk = JSON.parse(localStorage.getItem('un.tx') || '{}'); } catch { disk = {}; }
let saveT;
function remember(k, v) {
  disk[k] = v;
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const keys = Object.keys(disk);
    if (keys.length > 800) for (const x of keys.slice(0, keys.length - 600)) delete disk[x];
    try { localStorage.setItem('un.tx', JSON.stringify(disk)); } catch { /* quota */ }
  }, 800);
}
const timeout = ms => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined;

async function viaGoogle(q, s, t) {
  const url = `${GTX}&sl=${s}&tl=${t}`;
  const r = q.length > 1200
    ? await fetch(url, { method: 'POST', body: new URLSearchParams({ q }), signal: timeout(8000) })
    : await fetch(url + '&q=' + encodeURIComponent(q), { signal: timeout(8000) });
  if (!r.ok) throw new Error('gtx ' + r.status);
  const d = await r.json();
  return (d[0] || []).map(x => x[0] || '').join('');
}
async function viaMyMemory(q, s, t) {
  if (q.length > 480) return null;
  const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${MM[s] || s}|${MM[t] || t}`, { signal: timeout(8000) });
  const d = await r.json();
  const out = d?.responseData?.translatedText;
  return d?.responseStatus === 200 && out && !/MYMEMORY WARNING/i.test(out) ? out : null;
}
const chromeTr = new Map();
async function viaChrome(q, s, t) {
  const T = globalThis.Translator; if (!T) return null;
  const sl = MM[s] || s, tl = MM[t] || t, k = sl + '>' + tl;
  if (!chromeTr.has(k)) {
    if (await T.availability({ sourceLanguage: sl, targetLanguage: tl }) !== 'available') return null;
    chromeTr.set(k, await T.create({ sourceLanguage: sl, targetLanguage: tl }));
  }
  return chromeTr.get(k).translate(q);
}
export const translators = [viaGoogle, viaMyMemory, viaChrome];

export function translate(text, from, to) {
  text = String(text || '').trim();
  const s = tlOf(from), t = tlOf(to);
  if (!text || s === t || (s.startsWith('zh') && t.startsWith('zh') && s === t)) return Promise.resolve(text);
  const k = s + '>' + t + ':' + text;
  if (mem.has(k)) return mem.get(k);
  if (disk[k]) return Promise.resolve(disk[k]);
  const p = (async () => {
    for (const f of translators) {
      try { const r = await f(text, s, t); if (r && r.trim()) return r.trim(); } catch { /* service suivant */ }
    }
    throw new Error('translate');
  })();
  mem.set(k, p);
  p.then(r => remember(k, r), () => mem.delete(k));
  return p;
}

// Traduit une liste de phrases en un seul appel (pour l'interface). Renvoie null si le découpage ne tombe pas juste.
export async function translateMany(list, from, to) {
  const s = tlOf(from), t = tlOf(to), out = [];
  let chunk = [];
  const flush = async () => {
    if (!chunk.length) return;
    const res = await viaGoogle(chunk.join('\n'), s, t);
    const lines = res.split('\n');
    if (lines.length !== chunk.length) throw new Error('mismatch');
    out.push(...lines.map(x => x.trim()));
    chunk = [];
  };
  for (const item of list) {
    if (chunk.join('\n').length + item.length > 3500) await flush();
    chunk.push(String(item).replace(/\n/g, ' '));
  }
  await flush();
  return out;
}

/* ---------- Lecture à voix haute ---------- */
const ALIAS = { he: ['he', 'iw'], nb: ['nb', 'no'], fil: ['fil', 'tl'], jv: ['jv', 'jw'], yue: ['yue', 'zh-hk'] };
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
function chunks(text, max) {
  const parts = String(text).match(/[^.!?。！？\n؟]+[.!?。！？؟]*\s*/g) || [text];
  const out = []; let cur = '';
  for (let p of parts) {
    while (p.length > max) { const cut = p.lastIndexOf(' ', max) > 20 ? p.lastIndexOf(' ', max) : max; out.push(p.slice(0, cut)); p = p.slice(cut); }
    if ((cur + p).length > max && cur) { out.push(cur); cur = ''; }
    cur += p;
  }
  if (cur.trim()) out.push(cur);
  return out.map(x => x.trim()).filter(Boolean);
}
export { chunks as _chunks };

export class Speaker {
  constructor() {
    this.q = []; this.busy = false; this.rate = 1; this.onbusy = () => {}; this.voices = [];
    this.synth = globalThis.speechSynthesis || null;
    if (this.synth) {
      const load = () => { this.voices = this.synth.getVoices() || []; };
      load(); this.synth.addEventListener?.('voiceschanged', load);
    }
  }
  // À appeler pendant un geste (clic) : iPhone et Chrome n'autorisent le son qu'après une action.
  unlock() {
    try { if (this.synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; this.synth.speak(u); } } catch { /* rien */ }
    try {
      this.audio = this.audio || new Audio();
      this.audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
      this.audio.play().catch(() => {});
    } catch { /* rien */ }
  }
  voiceFor(lang, key = '') {
    if (!this.voices.length) return null;
    const lc = lang.toLowerCase(), base = lc.split('-')[0], names = ALIAS[base] || [base];
    const norm = v => v.lang.replace('_', '-').toLowerCase();
    let vs = this.voices.filter(v => norm(v) === lc || (base === 'yue' && norm(v) === 'zh-hk'));
    if (!vs.length) vs = this.voices.filter(v => names.some(n => norm(v) === n || norm(v).startsWith(n + '-')));
    if (!vs.length) return null;
    const score = v => (/natural|neural|online|premium|enhanced/i.test(v.name) ? 2 : 0) + (/google/i.test(v.name) ? 1 : 0);
    const best = Math.max(...vs.map(score));
    const top = vs.filter(v => score(v) === best);
    return top[hash(key) % top.length];
  }
  say(text, lang, key) {
    return new Promise(res => { this.q.push({ text, lang, key, res }); this._next(); });
  }
  get pending() { return this.busy || this.q.length > 0; }
  stop() {
    const q = this.q; this.q = [];
    q.forEach(i => i.res());
    try { this.synth?.cancel(); } catch { /* rien */ }
    try { this.audio?.pause(); } catch { /* rien */ }
    this._abort?.();
  }
  async _next() {
    if (this.busy) return;
    const it = this.q.shift();
    if (!it) { this.onbusy(false); return; }
    this.busy = true; this.onbusy(true);
    try { await this._speak(it); } catch { /* on passe */ }
    it.res(); this.busy = false;
    this._next();
  }
  async _speak({ text, lang, key }) {
    const v = this.voiceFor(lang, key);
    if (v) {
      // même voix pour deux personnes ? une hauteur différente pour les distinguer
      const pitch = 0.92 + (hash(key) % 4) * 0.05;
      for (const c of chunks(text, 180)) await this._utter(c, v, lang, pitch);
    } else {
      for (const c of chunks(text, 180)) await this._cloud(c, lang);
    }
  }
  _utter(text, voice, lang, pitch) {
    return new Promise(res => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = voice.lang || lang; u.rate = this.rate; u.pitch = pitch;
      let done = false;
      const end = () => { if (!done) { done = true; clearTimeout(t); this._abort = null; res(); } };
      const t = setTimeout(end, 4000 + text.length * 110 / this.rate);
      this._abort = end;
      u.onend = end; u.onerror = end;
      this.synth.speak(u);
    });
  }
  _cloud(text, lang) {
    return new Promise(res => {
      const a = this.audio || (this.audio = new Audio());
      let done = false;
      const end = () => { if (!done) { done = true; clearTimeout(t); a.onended = a.onerror = null; this._abort = null; res(); } };
      const t = setTimeout(end, 5000 + text.length * 120);
      this._abort = end;
      a.onended = end; a.onerror = end;
      a.src = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tlOf(lang))}&q=${encodeURIComponent(text)}`;
      a.playbackRate = this.rate;
      a.play().catch(end);
    });
  }
}

/* ---------- Reconnaissance vocale ---------- */
const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const canListen = !!SR;
const MOBILE = /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || '');

export class Listener {
  constructor({ lang, onPartial, onFinal, onState, onError } = {}) {
    Object.assign(this, { lang, onPartial: onPartial || (() => {}), onFinal: onFinal || (() => {}), onState: onState || (() => {}), onError: onError || (() => {}) });
    this.want = false; this.paused = false; this.rec = null; this.fails = 0; this.last = { text: '', at: 0 };
  }
  get state() { return !this.want ? 'off' : this.paused ? 'paused' : 'listening'; }
  start() { if (!SR) return this.onError('unsupported'); this.want = true; this.paused = false; this.fails = 0; this._go(); this.onState(this.state); }
  stop() { this.want = false; this._halt(); this.onState(this.state); }
  pause() { if (this.paused) return; this.paused = true; this._halt(); this.onState(this.state); }
  resume() { if (!this.paused) return; this.paused = false; if (this.want) this._go(); this.onState(this.state); }
  _go() {
    if (this.rec || !this.want || this.paused) return;
    const r = new SR();
    r.lang = this.lang; r.continuous = !MOBILE; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = e => {
      if (this.rec !== r && !this.flushing?.has(r)) return;
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i], txt = (res[0]?.transcript || '').trim();
        if (res.isFinal) this._final(txt); else interim += ' ' + txt;
      }
      this.onPartial(interim.trim());
    };
    r.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (['not-allowed', 'service-not-allowed', 'language-not-supported', 'audio-capture'].includes(e.error)) this.want = false;
      this.onError(e.error);
    };
    r.onend = () => {
      this.flushing?.delete(r);
      if (this.rec !== r) return;
      this.rec = null;
      if (this.want && !this.paused) {
        this.fails = Date.now() - this.started < 1200 ? this.fails + 1 : 0;
        if (this.fails > 6) { this.want = false; this.onError('restart'); this.onState(this.state); return; }
        setTimeout(() => this._go(), this.fails ? 500 : 80);
      } else this.onState(this.state);
    };
    this.rec = r; this.started = Date.now();
    try { r.start(); } catch { this.rec = null; setTimeout(() => this._go(), 400); }
  }
  _final(txt) {
    if (!txt) return;
    const now = Date.now();
    if (txt === this.last.text && now - this.last.at < 2500) return; // doublon (Android)
    this.last = { text: txt, at: now };
    this.onFinal(txt);
  }
  // stop() et non abort() : la fin de phrase déjà dite est quand même transcrite.
  _halt() {
    const r = this.rec; this.rec = null;
    if (!r) return;
    (this.flushing ||= new Set()).add(r);
    setTimeout(() => this.flushing?.delete(r), 3000);
    try { r.stop(); } catch { /* déjà arrêté */ }
  }
}
