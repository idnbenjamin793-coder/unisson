// Unisson — l'application.
import { Bus, Room, normRoom, rid } from './net.js';
import { LANGS, LANG, validLang, guessLang, langLabel, translate, Speaker, Listener, canListen, isRtl, tlOf, polish, warm } from './voice.js';
import { t, setUiLang, uiLang, isAutoUi } from './i18n.js';
import { PEOPLE, POSTS as DEMO_POSTS, STORIES, EXPLORE, PUBLIC_ROOMS, SCRIPTS, THREADS } from './data.js';

/* ---------- Outils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sameLang = (a, b) => tlOf(a) === tlOf(b);
const ll = (code, inline) => langLabel(code, uiLang(), inline);
const lc = code => String(code).split('-')[0].toUpperCase();
const fmtN = n => new Intl.NumberFormat(uiLang(), n >= 10000 ? { notation: 'compact' } : {}).format(n);
function ago(ts) {
  const s = (Date.now() - ts) / 1000, f = new Intl.RelativeTimeFormat(uiLang(), { numeric: 'auto' });
  if (s < 60) return f.format(0, 'second');
  if (s < 3600) return f.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return f.format(-Math.round(s / 3600), 'hour');
  return f.format(-Math.round(s / 86400), 'day');
}
const app = $('#app'), layer = $('#layer');

const I = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  chat: '<path d="M21 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.3-4.8A8.5 8.5 0 1 1 21 12z"/>',
  plus: '<rect x="3" y="3" width="18" height="18" rx="5.5"/><path d="M12 8v8M8 12h8"/>',
  heart: '<path d="M12 20.5s-7.5-4.6-9.3-9.4A5.1 5.1 0 0 1 12 7.2a5.1 5.1 0 0 1 9.3 3.9c-1.8 4.8-9.3 9.4-9.3 9.4z"/>',
  send: '<path d="M21.5 2.5 10.6 13.4M21.5 2.5 14.6 21.5l-4-8.1-8.1-4z"/>',
  bookmark: '<path d="M6 3.5h12v17l-6-4.2-6 4.2z"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  volume: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9.5 5 5M22 9.5l-5 5"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7.5 14h9"/>',
  phone: '<path d="M5 3h3.5l2 5-2.5 1.6a11 11 0 0 0 6.4 6.4L16 13.5l5 2V19a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  waves: '<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6 6 0 0 1 3.5 6"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/>',
  translate: '<path d="M3.5 5.5h9M8 3.5v2M5.5 5.5c.5 3.5 3 6.5 6.5 8M10.5 5.5c-.8 3.6-3.4 6.8-7 8.5M12.5 21l4-10 4 10M13.8 17.8h5.4"/>',
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>`;
const LOGO = '<svg class="mark" viewBox="0 0 40 28" aria-hidden="true"><circle cx="14" cy="14" r="11" fill="#FF4A1C"/><circle cx="26" cy="14" r="11" fill="#2B3DF5"/><path d="M20 4.78A11 11 0 0 1 20 23.22A11 11 0 0 1 20 4.78Z" fill="#fff"/></svg>';
const GREET = {
  fr: 'Salut, ça va ?', en: 'Hi, how are you?', es: 'Hola, ¿qué tal?', pt: 'Oi, tudo bem?', de: 'Hallo, wie geht’s?', it: 'Ciao, come va?',
  ja: 'こんにちは、元気？', zh: '你好，最近好吗？', ko: '안녕, 잘 지내?', ar: 'مرحبا، كيف حالك؟', he: 'היי, מה שלומך?', hi: 'नमस्ते, कैसे हो?',
  ru: 'Привет, как дела?', tr: 'Merhaba, nasılsın?', nl: 'Hoi, hoe gaat het?', pl: 'Cześć, jak się masz?', uk: 'Привіт, як справи?',
};
const greet = code => GREET[LANG[code]?.base] || null;
const COLORS = ['#FF4A1C', '#2B3DF5', '#00A88F', '#E0457B', '#7A5AF8', '#C47A00'];

/* ---------- État (sur l'appareil) ---------- */
const KEY = 'un.v1';
const DEF = { voice: true, rate: 1, mode: 'hands', orig: true, feedTr: true, headset: false };
const S = (() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { saved = {}; }
  return { me: null, likes: {}, saved: {}, follows: {}, comments: {}, threads: {}, tidx: {}, recent: [], seen: {}, ...saved, set: { ...DEF, ...(saved.set || {}) } };
})();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('⚠'); } }

const idb = (() => {
  let dbp;
  const db = () => dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('unisson', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('posts', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const run = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction('posts', mode), req = fn(tx.objectStore('posts'));
      tx.oncomplete = () => res(req?.result); tx.onerror = () => rej(tx.error);
    });
  };
  return { all: () => run('readonly', s => s.getAll()), put: p => run('readwrite', s => s.put(p)), del: id => run('readwrite', s => s.delete(id)), clear: () => run('readwrite', s => s.clear()) };
})();

const H = 3600e3, T0 = Date.now();
const KEYS12 = Object.keys(PEOPLE);
const POSTS = DEMO_POSTS.map(p => ({ ...p, lang: PEOPLE[p.by].lang, ts: T0 - p.ago }));
const EXTRA = EXPLORE.map((img, i) => ({ id: 'e' + i, by: KEYS12[(i * 5) % 12], img, text: '', lang: PEOPLE[KEYS12[(i * 5) % 12]].lang, ts: T0 - (90 + i * 13) * H, likes: 310 + i * 57, comments: [] }));
let MY = [];
const findPost = id => MY.find(p => p.id === id) || POSTS.find(p => p.id === id) || EXTRA.find(p => p.id === id);
const allComments = p => [...(p.comments || []).map(([by, text]) => ({ by, text, lang: PEOPLE[by]?.lang })), ...(S.comments[p.id] || [])];
const meP = () => ({ ...S.me });
function person(user) {
  if (S.me && user === S.me.user) return meP();
  const p = PEOPLE[user];
  return p ? { ...p, user } : { name: user, user, lang: 'en-US', color: '#888888' };
}

/* ---------- Voix, réseau ---------- */
const speaker = new Speaker();
const bus = new Bus();

/* ---------- Composants ---------- */
function avatar(p, size = 32, cls = '') {
  const ini = String(p?.name || '?').trim().split(/\s+/).map(w => [...w][0] || '').slice(0, 2).join('').toUpperCase();
  const inner = p?.av ? `<img src="${esc(p.av)}" alt="">` : `<i>${esc(ini)}</i>`;
  return `<span class="av ${cls}" style="--s:${size}px;--c:${esc(p?.color || '#888')}">${inner}</span>`;
}
function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
  layer.append(el);
  setTimeout(() => el.classList.add('out'), 2400); setTimeout(() => el.remove(), 2800);
}
let curSheet = null;
function sheet(html, { cls = '', onClose } = {}) {
  closeSheet();
  const el = document.createElement('div');
  el.className = 'sheet-wrap';
  el.innerHTML = `<div class="scrim" data-act="close-sheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  layer.append(el); curSheet = { el, onClose };
  requestAnimationFrame(() => el.classList.add('in'));
  return el;
}
function closeSheet() {
  if (!curSheet) return;
  const { el, onClose } = curSheet; curSheet = null;
  el.classList.remove('in'); setTimeout(() => el.remove(), 260);
  onClose?.();
}
function ask(text, yes) {
  return new Promise(res => {
    const el = sheet(`<p class="ask">${esc(text)}</p><div class="btns"><button class="btn ghost" data-a="no">${esc(t('g.cancel'))}</button><button class="btn danger" data-a="yes">${esc(yes)}</button></div>`, { onClose: () => res(false) });
    el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const ok = b.dataset.a === 'yes'; if (curSheet) curSheet.onClose = null; closeSheet(); res(ok); });
  });
}

// Texte traduit à la volée : on affiche l'original, puis la traduction dès qu'elle arrive.
const TRC = new Map(), TRQ = new Map();
let trSeq = 0;
const trKey = (text, lang) => lang + '>' + S.me.lang + ':' + text;
const trNote = lang => t('feed.translated', { lang: ll(lang, true) }) + ' · ' + t('feed.original');
function tr(text, lang, cls = '') {
  if (!text) return { body: '', note: '' };
  if (!S.set.feedTr || sameLang(lang, S.me.lang)) return { body: `<span class="${cls}" dir="auto">${esc(text)}</span>`, note: '' };
  const id = 't' + (++trSeq), done = TRC.get(trKey(text, lang));
  TRQ.set(id, { text, lang });
  return {
    body: `<span class="${cls}${done ? '' : ' pending'}" dir="auto" data-tr="${id}">${esc(done || text)}</span>`,
    note: `<button class="trnote" data-act="trflip" data-for="${id}">${icon('translate')}<span>${esc(done ? trNote(lang) : t('feed.translating'))}</span></button>`,
  };
}
function hydrate(root = document) {
  for (const el of $$('[data-tr].pending', root)) {
    const id = el.dataset.tr, q = TRQ.get(id);
    if (!q) continue;
    translate(q.text, q.lang, S.me.lang).then(out => {
      TRC.set(trKey(q.text, q.lang), out);
      if (el.dataset.state === 'orig') return;
      el.textContent = out; el.classList.remove('pending');
      const n = $(`[data-for="${id}"] span`); if (n) n.textContent = trNote(q.lang);
    }, () => { el.classList.remove('pending'); $(`[data-for="${id}"]`)?.remove(); });
  }
  for (const el of $$('[data-tx]', root)) {
    const src = el.dataset.tx, to = el.dataset.to; el.removeAttribute('data-tx');
    translate(src, 'en-US', to).then(out => { el.textContent = out; }, () => {});
  }
}
const say2 = code => greet(code) ? esc(greet(code)) : `<span data-tx="Hi, how are you?" data-to="${esc(code)}">Hi, how are you?</span>`;

function langList(cur, q = '') {
  q = q.trim().toLowerCase();
  return LANGS.filter(([c, , n]) => !q || (n + ' ' + ll(c) + ' ' + c).toLowerCase().includes(q))
    .map(([c, , n]) => `<button class="lrow ${c === cur ? 'on' : ''}" data-code="${c}"><span class="lc">${lc(c)}</span><span class="ln"><b dir="auto">${esc(n)}</b><small>${esc(ll(c))}</small></span>${c === cur ? icon('check') : ''}</button>`).join('')
    || `<p class="empty">${esc(t('ex.none'))}</p>`;
}
function langSheet(cur, onPick) {
  const el = sheet(`<h3>${esc(t('ed.lang'))}</h3><input class="field" type="search" placeholder="${esc(t('ob.search'))}" aria-label="${esc(t('ob.search'))}"><div class="llist">${langList(cur)}</div>`, { cls: 'tall' });
  const input = $('input', el), list = $('.llist', el);
  input.addEventListener('input', () => { list.innerHTML = langList(cur, input.value); });
  list.addEventListener('click', e => { const b = e.target.closest('[data-code]'); if (!b) return; closeSheet(); onPick(b.dataset.code); });
}
function applyLang(code) {
  setUiLang(code, () => render());
  document.documentElement.lang = LANG[code]?.base || 'en';
  document.documentElement.dir = isRtl(code) ? 'rtl' : 'ltr';
}
function setMyLang(code) {
  S.me.lang = code; save(); applyLang(code); TRC.clear(); render();
}

/* ---------- Coquille ---------- */
function shell({ head = '', body = '', nav = true, cls = '' }) {
  app.className = cls;
  app.innerHTML = `${head}<main id="main">${body}</main>${nav ? navBar() : ''}`;
  hydrate(app);
}
function tabOf(h) {
  const a = h.split('/')[0];
  return ({ '': 'home', home: 'home', post: 'home', explore: 'explore', live: 'live', room: 'live', demo: 'live', msgs: 'msgs', chat: 'msgs', me: 'me', edit: 'me', settings: 'me', u: 'explore', create: 'home' })[a] || 'home';
}
function navBar() {
  const cur = tabOf(location.hash.slice(1));
  const it = (tab, ic, label) => `<a href="#${tab}" class="${cur === tab ? 'on' : ''}" ${cur === tab ? 'aria-current="page"' : ''}>${icon(ic)}<span>${esc(label)}</span></a>`;
  return `<nav class="nav">${it('home', 'home', t('nav.home'))}${it('explore', 'search', t('nav.explore'))}`
    + `<a href="#live" class="live ${cur === 'live' ? 'on' : ''}"><span class="livebtn">${icon('waves')}</span><span>${esc(t('nav.live'))}</span></a>`
    + `${it('msgs', 'chat', t('nav.msgs'))}<a href="#me" class="${cur === 'me' ? 'on' : ''}">${avatar(meP(), 26)}<span>${esc(t('nav.me'))}</span></a></nav>`;
}
const topBar = (title, { back = false, right = '' } = {}) =>
  `<header class="top">${back ? `<button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button>` : ''}<h1 class="tt" dir="auto">${title}</h1><span class="sp"></span>${right}</header>`;

/* ---------- Routeur ---------- */
let cleanup = [];
const trail = [location.hash || '#'];
let pendingRoom = null;
function render() {
  closeSheet(); closeStory();
  cleanup.forEach(f => f()); cleanup = [];
  TRQ.clear();
  const h = decodeURIComponent(location.hash.slice(1));
  if (!S.me) {
    const m = h.match(/^(room|demo)\/([\w.-]+)/);
    if (m) pendingRoom = '#' + m[1] + '/' + m[2];
    return onboarding();
  }
  const [a, b] = h.split('/');
  if (R && !((a === 'room' && R.key === 'room:' + normRoom(b)) || (a === 'demo' && R.key === 'demo:' + b))) leaveRoom();
  window.scrollTo(0, 0);
  switch (a) {
    case 'explore': return explore();
    case 'live': return liveHub();
    case 'room': return b ? roomScreen('room', b) : liveHub();
    case 'demo': return PEOPLE[b] ? roomScreen('demo', b) : liveHub();
    case 'msgs': return messages();
    case 'chat': return PEOPLE[b] ? chat(b) : messages();
    case 'me': return profile(S.me.user);
    case 'u': return profile(b);
    case 'post': return postPage(b);
    case 'create': return create();
    case 'edit': return editProfile();
    case 'settings': return settings();
    default: return feed();
  }
}

/* ---------- Accueil (premier lancement) ---------- */
const OB = { step: 0, lang: guessLang(), name: '', user: '', av: '', avSmall: '', color: COLORS[Math.floor(Math.random() * COLORS.length)] };
function onboarding() {
  app.className = 'ob';
  const other = OB.lang.startsWith('en') ? 'fr-FR' : 'en-US', otherName = other === 'fr-FR' ? 'Camille' : 'Jake';
  if (OB.step === 0) {
    app.innerHTML = `<section class="ob0">
      <div class="brand">${LOGO}<b>unisson</b></div>
      ${pendingRoom ? `<p class="invite">${icon('waves')} ${esc(t('ob.invited'))}</p>` : ''}
      <div class="duo big" aria-hidden="true">
        <div class="v o"><span class="bl" dir="auto">${say2(OB.lang)}</span><small>${esc(t('ob.n1', { lang: ll(OB.lang, true) }))}</small></div>
        <div class="wave"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="v b"><span class="bl" dir="auto">${say2(other)}</span><small>${esc(t('ob.n2', { name: otherName, lang: ll(other, true) }))}</small></div>
      </div>
      <h1>${esc(t('ob.tag'))}</h1>
      <p class="sub">${esc(t('ob.sub'))}</p>
      <button class="btn big" data-act="ob-next">${esc(t('ob.start'))}</button>
    </section>`;
    hydrate(app);
  } else if (OB.step === 1) {
    app.innerHTML = `<section class="ob1">
      <header class="top"><button class="ib" data-act="ob-prev" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button></header>
      <h1>${esc(t('ob.lang'))}</h1><p class="sub">${esc(t('ob.langHint'))}</p>
      <input class="field" id="lq" type="search" placeholder="${esc(t('ob.search'))}" aria-label="${esc(t('ob.search'))}">
      <div class="llist" id="ll">${langList(OB.lang)}</div>
      <div class="dock"><button class="btn big" data-act="ob-next">${esc(t('ob.next'))} · ${esc(LANG[OB.lang].name)}</button></div>
    </section>`;
    const q = $('#lq'), list = $('#ll');
    q.addEventListener('input', () => { list.innerHTML = langList(OB.lang, q.value); });
    list.addEventListener('click', e => {
      const b = e.target.closest('[data-code]'); if (!b) return;
      OB.lang = b.dataset.code; applyLang(OB.lang);
      const y = list.scrollTop, qv = q.value; onboarding();
      const q2 = $('#lq'); q2.value = qv; $('#ll').innerHTML = langList(OB.lang, qv); $('#ll').scrollTop = y;
    });
  } else {
    app.innerHTML = `<section class="ob2">
      <header class="top"><button class="ib" data-act="ob-prev" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button></header>
      <h1>${esc(t('ob.you'))}</h1>
      <form data-form="ob" class="stack">
        <label class="avpick">${avatar({ name: OB.name || '?', color: OB.color, av: OB.av }, 96)}<span>${esc(t('ob.photo'))}</span><input type="file" accept="image/*" data-pick="ob" hidden></label>
        <div class="swatches">${COLORS.map(c => `<button type="button" class="sw ${c === OB.color ? 'on' : ''}" style="--c:${c}" data-act="ob-color" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>
        <label class="lbl">${esc(t('ob.name'))}<input class="field" name="name" maxlength="30" required autocomplete="given-name" value="${esc(OB.name)}" dir="auto"></label>
        <label class="lbl">${esc(t('ob.user'))}<span class="at"><b>@</b><input class="field" name="user" maxlength="24" required pattern="[a-z0-9._]{3,24}" autocomplete="username" autocapitalize="none" value="${esc(OB.user)}"></span></label>
        <button class="btn big">${esc(t('ob.go'))}</button>
      </form></section>`;
    const f = $('form[data-form=ob]');
    f.name.addEventListener('input', () => {
      OB.name = f.name.value;
      if (!f.user.dataset.touched) f.user.value = slug(f.name.value);
      $('.avpick .av i') && ($('.avpick .av i').textContent = (OB.name.trim()[0] || '?').toUpperCase());
    });
    f.user.addEventListener('input', () => { f.user.dataset.touched = 1; f.user.value = f.user.value.toLowerCase().replace(/[^a-z0-9._]/g, ''); });
  }
}
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 18) || '';

/* ---------- Fil ---------- */
function storyRing(user) { return STORIES.some(s => s.by === user) ? (S.seen[user] ? 'ring seen' : 'ring') : ''; }
function storiesBar() {
  return `<div class="stories" role="list">
    <a class="st" href="#create" role="listitem">${avatar(meP(), 62)}<b class="add">+</b><span>${esc(t('feed.yourStory'))}</span></a>
    ${STORIES.map((s, i) => { const a = person(s.by); return `<button class="st" data-act="story" data-i="${i}" role="listitem">${avatar(a, 62, storyRing(s.by) + (s.live ? ' live' : ''))}${s.live ? `<b class="lv">${esc(t('feed.live'))}</b>` : ''}<span>${esc(s.by)}</span></button>`; }).join('')}
  </div>`;
}
function duoCard() {
  const me = S.me.lang, other = me.startsWith('en') ? 'fr-FR' : 'en-US';
  return `<section class="duo card">
    <div class="duo-t"><b>${esc(t('feed.bannerT'))}</b><p>${esc(t('feed.bannerX', { lang: ll(me, true) }))}</p></div>
    <div class="pair" aria-hidden="true"><span class="bl o" dir="auto">${say2(me)}</span><span class="wave"><i></i><i></i><i></i><i></i><i></i></span><span class="bl b" dir="auto">${say2(other)}</span></div>
    <a class="btn" href="#live">${icon('waves')} ${esc(t('feed.try'))}</a>
  </section>`;
}
const ratio = p => p.w && p.h ? `${Math.max(0.8, Math.min(1.91, p.w / p.h)).toFixed(3)}` : '1';
function postHTML(p) {
  const a = person(p.by), liked = !!S.likes[p.id], saved = !!S.saved[p.id];
  const likes = (p.likes || 0) + (liked ? 1 : 0), n = allComments(p).length, c = tr(p.text, p.lang || a.lang, 'ctext');
  return `<article class="post" id="post-${esc(p.id)}">
    <header class="ph"><a href="#u/${esc(p.by)}" class="who">${avatar(a, 34, storyRing(p.by))}<span><b>${esc(p.by)}</b>${p.place ? `<small dir="auto">${esc(p.place)}</small>` : ''}</span></a>
      <span class="lc" title="${esc(ll(a.lang))}">${lc(a.lang)}</span>${p.mine ? `<button class="ib" data-act="postmenu" data-id="${esc(p.id)}" aria-label="${esc(t('feed.delete'))}">${icon('more')}</button>` : ''}</header>
    <div class="pimg" data-act="dbl" data-id="${esc(p.id)}" style="aspect-ratio:${ratio(p)}"><img src="${esc(p.img)}" alt="" loading="lazy" class="${esc(p.filter || '')}"><span class="burst">${icon('heart')}</span></div>
    <div class="pa">
      <button class="ib ${liked ? 'liked' : ''}" data-act="like" data-id="${esc(p.id)}" aria-pressed="${liked}" aria-label="♥">${icon('heart')}</button>
      <button class="ib" data-act="comments" data-id="${esc(p.id)}" aria-label="${esc(t('cm.title'))}">${icon('chat')}</button>
      <button class="ib" data-act="sharepost" data-id="${esc(p.id)}" aria-label="${esc(t('feed.share'))}">${icon('send')}</button>
      <span class="sp"></span>
      <button class="ib ${saved ? 'saved' : ''}" data-act="save" data-id="${esc(p.id)}" aria-pressed="${saved}" aria-label="${esc(t('feed.save'))}">${icon('bookmark')}</button>
    </div>
    <div class="pb"><b class="likes">${esc(t('feed.likes', { n: fmtN(likes) }))}</b>
      ${p.text ? `<p class="cap"><a href="#u/${esc(p.by)}"><b>${esc(p.by)}</b></a> ${c.body}</p>${c.note}` : ''}
      ${n ? `<button class="more" data-act="comments" data-id="${esc(p.id)}">${esc(t('feed.comments', { n }))}</button>` : ''}
      <time>${esc(ago(p.ts))}</time></div>
  </article>`;
}
function feed() {
  const posts = [...MY, ...POSTS];
  shell({
    head: `<header class="top home"><span class="brand">${LOGO}<b>unisson</b></span><span class="sp"></span>
      <button class="chip" data-act="mylang" aria-label="${esc(t('ed.lang'))}">${icon('globe')}${lc(S.me.lang)}</button>
      <a class="ib" href="#create" aria-label="${esc(t('cr.title'))}">${icon('plus')}</a></header>`,
    body: storiesBar() + duoCard() + posts.map(postHTML).join('') + `<p class="end">${icon('check')} ${esc(t('feed.end'))}<br><small>${esc(t('feed.demo'))}</small></p>`,
  });
}
function postPage(id) {
  const p = findPost(id);
  if (!p) return feed();
  shell({ head: topBar(esc(p.by), { back: true }), body: postHTML(p) });
}
function refreshPost(id) {
  const el = $('#post-' + CSS.escape(id)), p = findPost(id);
  if (el && p) { el.outerHTML = postHTML(p); hydrate($('#post-' + CSS.escape(id))); }
}

/* ---------- Stories ---------- */
let story = null;
function openStory(i) {
  closeStory();
  const el = document.createElement('div');
  el.className = 'story'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  layer.append(el);
  story = { el, i, timer: 0 };
  const show = () => {
    const s = STORIES[story.i];
    if (!s) return closeStory();
    S.seen[s.by] = 1; save();
    const a = person(s.by), x = tr(s.text, a.lang, 'stext');
    el.classList.toggle('live', !!s.live);
    el.innerHTML = `<div class="bars">${STORIES.map((_, k) => `<i class="${k < story.i ? 'done' : k === story.i ? 'run' : ''}"><b></b></i>`).join('')}</div>
      <header><a href="#u/${esc(s.by)}">${avatar(a, 32)}<b>${esc(s.by)}</b></a><span class="lc">${lc(a.lang)}</span><span class="sp"></span><button class="ib" data-sx="close" aria-label="${esc(t('g.close'))}">${icon('close')}</button></header>
      <img src="${esc(s.img)}" alt="">
      <button class="tap prev" data-sx="prev" aria-label="‹"></button><button class="tap next" data-sx="next" aria-label="›"></button>
      <div class="scap">${x.body}${x.note}</div>
      ${s.live ? `<a class="btn golive" href="#demo/${esc(s.by)}">${icon('waves')} ${esc(t('feed.liveNow', { name: a.name.split(' ')[0] }))}</a>` : ''}`;
    hydrate(el);
    clearTimeout(story.timer);
    story.timer = setTimeout(() => { story.i++; show(); }, s.live ? 9000 : 6000);
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-sx]'); if (!b) return;
    const k = b.dataset.sx;
    if (k === 'close') return closeStory();
    story.i += k === 'next' ? 1 : -1;
    if (story.i < 0) story.i = 0;
    show();
  });
  show();
}
function closeStory() {
  if (!story) return;
  clearTimeout(story.timer); story.el.remove(); story = null;
  if (!R && /^#?(home)?$/.test(location.hash)) $$('.stories .av').forEach((el, k) => { const s = STORIES[k - 1]; if (s && S.seen[s.by]) el.classList.add('seen'); });
}

/* ---------- Commentaires ---------- */
function commentsSheet(id) {
  const p = findPost(id); if (!p) return;
  const rows = allComments(p).map(c => {
    const a = person(c.by), x = tr(c.text, c.lang || a.lang);
    return `<div class="cm">${avatar(a, 32)}<div><p><a href="#u/${esc(c.by)}"><b>${esc(c.by)}</b></a> ${x.body}</p>${x.note}</div></div>`;
  }).join('') || `<p class="empty">${esc(t('cm.empty'))}</p>`;
  const el = sheet(`<h3>${esc(t('cm.title'))}</h3><div class="cms">${rows}</div>
    <form class="cmf" data-form="comment" data-id="${esc(id)}">${avatar(meP(), 32)}<input class="field" name="c" maxlength="500" placeholder="${esc(t('feed.addComment'))}" aria-label="${esc(t('feed.addComment'))}" autocomplete="off" dir="auto" required><button class="tbtn">${esc(t('feed.post'))}</button></form>`, { cls: 'tall', onClose: () => refreshPost(id) });
  hydrate(el);
}

/* ---------- Explorer ---------- */
function explore() {
  const tiles = [];
  POSTS.forEach((p, i) => { tiles.push(p); if (EXTRA[i]) tiles.push(EXTRA[i]); if (EXTRA[i + 12]) tiles.push(EXTRA[i + 12]); });
  shell({
    head: `<header class="top"><label class="searchbar">${icon('search')}<input id="q" type="search" placeholder="${esc(t('ex.search'))}" aria-label="${esc(t('ex.search'))}" autocomplete="off"></label></header>`,
    body: `<div id="res"></div><div class="grid ex" id="eg">${tiles.map((p, i) => `<a href="#post/${esc(p.id)}" class="${i % 10 === 2 ? 'tall' : ''}"><img src="${esc(p.img)}" alt="" loading="lazy"></a>`).join('')}</div>`,
  });
  const q = $('#q'), res = $('#res'), grid = $('#eg');
  q.addEventListener('input', () => {
    const s = q.value.trim().toLowerCase();
    grid.hidden = !!s;
    if (!s) { res.innerHTML = ''; return; }
    const people = Object.entries(PEOPLE).filter(([u, p]) => (u + ' ' + p.name + ' ' + p.city + ' ' + ll(p.lang)).toLowerCase().includes(s));
    const rooms = PUBLIC_ROOMS.filter(r => t(r.key).toLowerCase().includes(s));
    res.innerHTML = (people.length ? `<h4 class="sec">${esc(t('ex.people'))}</h4>` + people.map(([u, p]) => `<a class="row" href="#u/${esc(u)}">${avatar({ ...p, user: u }, 44)}<span><b>${esc(u)}</b><small>${esc(p.name)} · ${esc(ll(p.lang))}</small></span></a>`).join('') : '')
      + (rooms.length ? `<h4 class="sec">${esc(t('ex.rooms'))}</h4>` + rooms.map(r => `<a class="row" href="#room/${r.id}"><span class="rdot" style="--c:${r.hue}">${icon('waves')}</span><span><b>${esc(t(r.key))}</b></span></a>`).join('') : '')
      || `<p class="empty">${esc(t('ex.none'))}</p>`;
  });
}

/* ---------- Profil ---------- */
function profile(user) {
  const mine = user === S.me.user;
  if (!mine && !PEOPLE[user]) return explore();
  const p = person(user);
  const posts = mine ? MY : [...POSTS, ...EXTRA].filter(x => x.by === user);
  const followers = mine ? 0 : p.followers + (S.follows[user] ? 1 : 0);
  const following = mine ? Object.values(S.follows).filter(Boolean).length : 120 + (p.followers % 280);
  const bio = mine ? { body: `<span dir="auto">${esc(S.me.bio || '')}</span>`, note: '' } : tr(p.bio, p.lang);
  const st = STORIES.findIndex(s => s.by === user);
  shell({
    head: topBar(esc(p.user), { back: !mine, right: mine ? `<a class="ib" href="#settings" aria-label="${esc(t('pf.settings'))}">${icon('sliders')}</a>` : '' }),
    body: `<section class="prof">
      <div class="ptop">${st >= 0 ? `<button class="plain" data-act="story" data-i="${st}">${avatar(p, 86, storyRing(user))}</button>` : avatar(p, 86)}
        <div class="stats"><span><b>${fmtN(posts.length)}</b>${esc(t('pf.posts'))}</span><span><b>${fmtN(followers)}</b>${esc(t('pf.followers'))}</span><span><b>${fmtN(following)}</b>${esc(t('pf.following'))}</span></div></div>
      <b class="pname" dir="auto">${esc(p.name)}</b>
      ${bio.body ? `<p class="bio">${bio.body}</p>${bio.note}` : ''}
      <span class="speaks">${icon('globe')} ${esc(t('pf.speaks', { lang: ll(p.lang, true) }))}</span>
      <div class="pbtns">${mine
        ? `<a class="btn soft" href="#edit">${esc(t('pf.edit'))}</a><a class="btn soft" href="#settings">${esc(t('pf.settings'))}</a>`
        : `<button class="btn ${S.follows[user] ? 'soft' : ''}" data-act="follow" data-u="${esc(user)}">${esc(t(S.follows[user] ? 'pf.followed' : 'pf.follow'))}</button><a class="btn soft" href="#chat/${esc(user)}">${esc(t('pf.message'))}</a><a class="btn soft" href="#demo/${esc(user)}">${icon('phone')} ${esc(t('pf.call'))}</a>`}</div>
    </section>
    <div class="gtab">${icon('grid')}</div>
    ${posts.length ? `<div class="grid">${posts.map(x => `<a href="#post/${esc(x.id)}"><img src="${esc(x.img)}" alt="" loading="lazy" class="${esc(x.filter || '')}"></a>`).join('')}</div>`
      : `<a class="emptyp" href="#create">${icon('image')}<b>${esc(t('pf.empty'))}</b></a>`}`,
  });
}

/* ---------- Modifier le profil ---------- */
let EDIT = null;
function editProfile() {
  EDIT = EDIT || { av: S.me.av, avSmall: S.me.avSmall, lang: S.me.lang, color: S.me.color };
  shell({
    head: topBar(esc(t('ed.title')), { back: true }),
    nav: false,
    body: `<form class="stack pad" data-form="edit">
      <label class="avpick">${avatar({ ...S.me, av: EDIT.av, color: EDIT.color }, 96)}<span>${esc(t('ed.photo'))}</span><input type="file" accept="image/*" data-pick="edit" hidden></label>
      <div class="swatches">${COLORS.map(c => `<button type="button" class="sw ${c === EDIT.color ? 'on' : ''}" style="--c:${c}" data-act="ed-color" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>
      <label class="lbl">${esc(t('ob.name'))}<input class="field" name="name" maxlength="30" required value="${esc(S.me.name)}" dir="auto"></label>
      <label class="lbl">${esc(t('ob.user'))}<span class="at"><b>@</b><input class="field" name="user" maxlength="24" required pattern="[a-z0-9._]{3,24}" autocapitalize="none" value="${esc(S.me.user)}"></span></label>
      <label class="lbl">${esc(t('ed.bio'))}<textarea class="field" name="bio" maxlength="150" rows="3" dir="auto">${esc(S.me.bio || '')}</textarea></label>
      <div class="lbl">${esc(t('ed.lang'))}<button type="button" class="field pickl" data-act="ed-lang"><span class="lc">${lc(EDIT.lang)}</span> ${esc(LANG[EDIT.lang].name)} · ${esc(ll(EDIT.lang))}</button></div>
      <button class="btn big">${esc(t('ed.save'))}</button>
    </form>`,
  });
  cleanup.push(() => { if (!/^#edit/.test(location.hash)) EDIT = null; });
}

/* ---------- Réglages ---------- */
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function settings() {
  const s = S.set, hasVoice = !!speaker.voiceFor(S.me.lang);
  const tog = (k, label, hint = '') => `<label class="tog"><span><b>${esc(label)}</b>${hint ? `<small>${esc(hint)}</small>` : ''}</span><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}><i></i></label>`;
  shell({
    head: topBar(esc(t('st.title')), { back: true }),
    body: `<div class="pad set">
      <h4 class="sec">${esc(t('st.voice'))}</h4>
      ${tog('voice', t('st.voiceOn'))}
      <label class="rng"><span>${esc(t('st.rate'))} <output id="rv">${s.rate.toFixed(1)}×</output></span><input type="range" min="0.7" max="1.5" step="0.1" value="${s.rate}" data-set="rate"></label>
      <button class="btn soft" data-act="testvoice">${icon('volume')} ${esc(t('st.test'))}</button>
      ${hasVoice ? '' : `<p class="hint">${esc(t('st.noVoice'))}</p>`}
      <h4 class="sec">${esc(t('st.mode'))}</h4>
      <div class="radio">
        <label><input type="radio" name="mode" value="hands" data-set="mode" ${s.mode === 'hands' ? 'checked' : ''}><span><b>${esc(t('st.hands'))}</b><small>${esc(t('st.handsHint'))}</small></span></label>
        <label><input type="radio" name="mode" value="ptt" data-set="mode" ${s.mode === 'ptt' ? 'checked' : ''}><span><b>${esc(t('st.ptt'))}</b><small>${esc(t('st.pttHint'))}</small></span></label>
      </div>
      ${tog('headset', t('st.headset'), t('st.headsetHint'))}
      <h4 class="sec">${esc(t('ed.lang'))}</h4>
      <button class="field pickl" data-act="mylang"><span class="lc">${lc(S.me.lang)}</span> ${esc(LANG[S.me.lang].name)} · ${esc(ll(S.me.lang))}</button>
      ${isAutoUi() ? `<p class="hint">${icon('translate')} ${esc(t('st.uiAuto'))}</p>` : ''}
      ${tog('orig', t('st.orig'))}
      ${tog('feedTr', t('st.feedTr'))}
      ${installEvt ? `<button class="btn" data-act="install">${esc(t('st.install'))}</button>` : ''}
      <h4 class="sec">${esc(t('st.privacy'))}</h4>
      <p class="hint">${esc(t('st.privText'))}</p>
      <button class="btn danger soft" data-act="reset">${esc(t('st.reset'))}</button>
      <p class="hint small">${esc(t('st.about'))} · ${esc(t('st.credits'))} <a href="img/credits.json" target="_blank" rel="noopener">credits</a></p>
    </div>`,
  });
}

/* ---------- Créer une publication ---------- */
let CR = null;
const FILTERS = ['', 'f1', 'f2', 'f3', 'f4', 'f5'];
function create() {
  CR = CR || { img: '', w: 0, h: 0, filter: '' };
  const pick = `<input type="file" accept="image/*" data-pick="post" hidden>`;
  shell({
    head: topBar(esc(t('cr.title')), { back: true, right: CR.img ? `<button class="tbtn" data-act="publish">${esc(t('cr.share'))}</button>` : '' }),
    nav: false,
    body: CR.img
      ? `<div class="crimg" style="aspect-ratio:${ratio(CR)}"><img src="${CR.img}" alt="" class="${CR.filter}"></div>
         <div class="filters">${FILTERS.map((f, i) => `<button class="${f === CR.filter ? 'on' : ''}" data-act="filter" data-f="${f}"><img src="${CR.img}" alt="" class="${f}"><span>${esc(t('cr.f' + i))}</span></button>`).join('')}</div>
         <div class="pad stack"><textarea class="field" id="cap" rows="3" maxlength="1000" placeholder="${esc(t('cr.caption'))}" dir="auto">${esc(CR.text || '')}</textarea>
         <input class="field" id="place" maxlength="60" placeholder="${esc(t('cr.place'))}" value="${esc(CR.place || '')}" dir="auto">
         <label class="btn soft">${icon('image')} ${esc(t('cr.pick'))}${pick}</label></div>`
      : `<label class="drop">${icon('image')}<b>${esc(t('cr.pick'))}</b><small>${esc(t('cr.caption'))}</small>${pick}</label>`,
  });
  cleanup.push(() => {
    if (!CR) return;
    CR.text = $('#cap')?.value ?? CR.text; CR.place = $('#place')?.value ?? CR.place;
    if (!/^#create/.test(location.hash)) CR = null;
  });
}
async function readImage(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return { data: c.toDataURL('image/jpeg', 0.84), w, h, img };
  } finally { URL.revokeObjectURL(url); }
}
function square(img, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.8);
}

/* ---------- Messages ---------- */
function threads() {
  for (const th of THREADS) if (!S.threads[th.with]) S.threads[th.with] = th.msgs.map((text, i) => ({ me: false, text, ts: T0 - (THREADS.indexOf(th) + 1) * 47 * 60e3 + i * 60e3 }));
  return Object.entries(S.threads).sort((a, b) => b[1].at(-1).ts - a[1].at(-1).ts);
}
function messages() {
  const list = threads();
  shell({
    head: topBar(esc(t('ms.title'))),
    body: `<p class="hint pad">${icon('translate')} ${esc(t('ms.hint'))}</p>` + (list.map(([u, msgs]) => {
      const p = person(u), last = msgs.at(-1);
      const prev = last.me ? { body: `<span dir="auto">${esc(last.text)}</span>` } : tr(last.text, p.lang);
      return `<a class="row thread" href="#chat/${esc(u)}">${avatar(p, 52, storyRing(u))}<span><b>${esc(p.name)}</b><small class="one">${prev.body} · ${esc(ago(last.ts))}</small></span><span class="lc">${lc(p.lang)}</span></a>`;
    }).join('') || `<p class="empty">${esc(t('ms.empty'))}</p>`),
  });
}
function dmHTML(m, p, i) {
  if (m.me) return `<div class="dm me"><p dir="auto">${esc(m.text)}</p><small dir="auto" data-dmto="${i}"></small></div>`;
  const x = tr(m.text, p.lang);
  return `<div class="dm them"><p>${x.body}</p>${x.note}</div>`;
}
function chat(user) {
  const p = person(user); threads();
  const msgs = S.threads[user] ||= [];
  shell({
    head: `<header class="top"><button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button>
      <a class="who" href="#u/${esc(user)}">${avatar(p, 34)}<span><b>${esc(p.name)}</b><small>${esc(t('pf.speaks', { lang: ll(p.lang, true) }))}</small></span></a><span class="sp"></span>
      <a class="ib accent" href="#demo/${esc(user)}" aria-label="${esc(t('ms.call'))}" title="${esc(t('ms.call'))}">${icon('phone')}</a></header>`,
    nav: false, cls: 'chatv',
    body: `<div class="dms" id="dms">${msgs.map((m, i) => dmHTML(m, p, i)).join('')}<div class="typing" id="typing" hidden><i></i><i></i><i></i></div></div>
      <form class="dmf" data-form="dm" data-u="${esc(user)}"><input class="field" name="m" maxlength="1000" placeholder="${esc(t('ms.write'))}" aria-label="${esc(t('ms.write'))}" autocomplete="off" dir="auto" required><button class="ib accent" aria-label="${esc(t('g.send'))}">${icon('send', 'flip')}</button></form>`,
  });
  fillDmTo(user);
  const box = $('#dms'); box.scrollTop = box.scrollHeight;
}
function fillDmTo(user) {
  const p = person(user), msgs = S.threads[user] || [];
  for (const el of $$('[data-dmto]')) {
    const m = msgs[+el.dataset.dmto]; if (!m || sameLang(m.lang || S.me.lang, p.lang)) continue;
    translate(m.text, m.lang || S.me.lang, p.lang).then(out => { el.innerHTML = `${icon('translate')} <span class="lc">${lc(p.lang)}</span> ${esc(out)}`; }, () => {});
  }
}
let dmTimers = [];
function botReply(user) {
  const lines = SCRIPTS[user]; if (!lines) return;
  const i = S.tidx[user] ?? 2;
  S.tidx[user] = i + 1 >= lines.length ? 2 : i + 1;
  const show = () => { const el = $('#typing'); if (el) { el.hidden = false; $('#dms').scrollTop = 1e9; } };
  dmTimers.push(setTimeout(show, 900));
  dmTimers.push(setTimeout(() => {
    S.threads[user].push({ me: false, text: lines[i], ts: Date.now() }); save();
    if (location.hash === '#chat/' + user) chat(user);
  }, 2600 + Math.random() * 1200));
}

/* ---------- Direct : accueil ---------- */
const demoBuddy = () => S.me.lang.startsWith('en') ? 'camille.lyon' : 'jake.nyc';
function liveHub() {
  bus.start();
  const buddy = person(demoBuddy());
  const fmt = c => c.match(/.{1,3}/g).join('-');
  shell({
    cls: 'livev',
    head: `<header class="top night"><h1 class="tt">${esc(t('lv.title'))}</h1><span class="sp"></span><span class="net" id="net"></span></header>`,
    body: `<section class="hero night">
        <h2>${esc(t('lv.hero'))}</h2><p>${esc(t('lv.heroSub'))}</p>
        <ol class="how"><li>${icon('mic')}<span>${esc(t('lv.how1'))}</span></li><li>${icon('translate')}<span>${esc(t('lv.how2'))}</span></li><li>${icon('volume')}<span>${esc(t('lv.how3'))}</span></li></ol>
        <div class="heroBtns"><button class="btn big" data-act="newroom">${icon('waves')} ${esc(t('lv.create'))}</button>
        <form class="codef" data-form="code"><input class="field" name="code" placeholder="${esc(t('lv.code'))}" aria-label="${esc(t('lv.join'))}" autocapitalize="none" autocomplete="off" maxlength="20"><button class="btn soft">${esc(t('lv.go'))}</button></form></div>
        ${canListen ? '' : `<p class="warn">${esc(t('lv.noSR'))}</p>`}
      </section>
      <a class="demo card" href="#demo/${esc(demoBuddy())}">${avatar(buddy, 52, 'ring live')}<span><b>${esc(t('lv.demo', { name: buddy.name.split(' ')[0] }))}</b><small>${esc(t('lv.demoSub', { name: buddy.name.split(' ')[0], lang: ll(buddy.lang, true) }))}</small></span>${icon('back', 'rot')}</a>
      ${S.recent.length ? `<h4 class="sec pad">${esc(t('lv.recent'))}</h4>` + S.recent.map(r => `<a class="row" href="#room/${esc(r.code)}"><span class="rdot" style="--c:#2B3DF5">${icon('users')}</span><span><b>${esc(fmt(r.code))}</b><small>${esc((r.names || []).join(', ') || t('rm.private'))} · ${esc(ago(r.ts))}</small></span></a>`).join('') : ''}
      <h4 class="sec pad">${esc(t('lv.public'))}</h4>
      <div class="rooms">${PUBLIC_ROOMS.map(r => `<a class="room" href="#room/${r.id}" style="--c:${r.hue}"><span class="rdot">${icon('waves')}</span><b>${esc(t(r.key))}</b><small data-count="${r.id}">${esc(t('lv.nobody'))}</small><span class="langs" data-langs="${r.id}"></span></a>`).join('')}</div>`,
  });
  const watchers = PUBLIC_ROOMS.map(r => { const w = new Room(bus, r.id, { id: S.me.id }, { silent: true, validLang }); w.join(); return [r.id, w]; });
  const upd = () => {
    for (const [id, w] of watchers) {
      const n = w.people.size, el = $(`[data-count="${id}"]`), lg = $(`[data-langs="${id}"]`);
      if (el) { el.textContent = n ? t('lv.online', { n }) : t('lv.nobody'); el.classList.toggle('on', n > 0); }
      if (lg) lg.innerHTML = [...new Set([...w.people.values()].map(p => lc(p.lang)))].slice(0, 5).map(x => `<span class="lc">${x}</span>`).join('');
    }
    const net = $('#net'); if (net) { net.className = 'net ' + (bus.online ? 'on' : ''); net.textContent = bus.online ? '●' : t('lv.offline'); }
  };
  const iv = setInterval(upd, 2000); upd();
  cleanup.push(() => { clearInterval(iv); watchers.forEach(([, w]) => w.leave()); });
}

/* ---------- Direct : salon ---------- */
let R = null;
const roomTitle = (kind, id) => {
  if (kind === 'demo') return person(id).name;
  const pub = PUBLIC_ROOMS.find(r => normRoom(r.id) === normRoom(id));
  return pub ? t(pub.key) : t('rm.private') + ' · ' + normRoom(id).match(/.{1,3}/g).join('-');
};
const roomMe = () => ({ id: S.me.id, name: S.me.name, user: S.me.user, lang: S.me.lang, color: S.me.color, avSmall: S.me.avSmall || '' });

class DemoRoom {
  constructor(user, { onEvent }) {
    const p = PEOPLE[user];
    this.p = { id: 'demo-' + user, name: p.name, user, lang: p.lang, color: p.color, av: '' };
    this.user = user; this.onEvent = onEvent; this.people = new Map(); this.muted = new Set(); this.i = 0; this.timers = [];
  }
  later(fn, ms) { this.timers.push(setTimeout(fn, ms)); }
  async join() { this.later(() => { this.people.set(this.p.id, this.p); this.onEvent('join', this.p); this.later(() => this.speak(), 1300); }, 600); }
  speak() {
    if (this.busy) return;
    this.busy = true; clearTimeout(this.idle); clearTimeout(this.replyT);
    const lines = SCRIPTS[this.user], text = lines[this.i % lines.length];
    this.i = this.i + 1 >= lines.length ? 1 : this.i + 1;
    const steps = 7;
    for (let k = 1; k <= steps; k++) this.later(() => this.onEvent('part', this.p, text.slice(0, Math.round(text.length * k / steps)), { st: k === steps }), k * 230);
    this.later(() => {
      this.busy = false;
      this.onEvent('part', this.p, '');
      this.onEvent('say', this.p, { id: rid(), text, lang: this.p.lang });
      if (this.reply) { this.reply = false; this.replyT = setTimeout(() => this.speak(), 1800); }
      else this.idle = setTimeout(() => this.speak(), 26000);
    }, steps * 230 + 250);
  }
  send(o) {
    o.id = o.id || rid();
    if (o.t === 'say') {
      clearTimeout(this.idle); clearTimeout(this.replyT);
      if (this.busy) this.reply = true; else this.replyT = setTimeout(() => this.speak(), 1700);
    }
    return Promise.resolve(o);
  }
  leave() { clearTimeout(this.idle); clearTimeout(this.replyT); this.timers.forEach(clearTimeout); }
}

function roomScreen(kind, id) {
  const key = kind === 'demo' ? 'demo:' + id : 'room:' + normRoom(id);
  if (R && R.key === key) return drawRoom();
  // Écran d'entrée : il faut un clic pour allumer le micro et le son.
  bus.start();
  const watch = kind === 'room' ? new Room(bus, id, { id: S.me.id }, { silent: true, validLang }) : null;
  watch?.join();
  const demo = kind === 'demo' ? person(id) : null;
  const who = () => {
    const list = demo ? [demo] : [...(watch?.people.values() || [])];
    return list.length ? list.map(p => `<span class="who">${avatar(p, 40)}<b>${esc(p.name.split(' ')[0])}</b><span class="lc">${lc(p.lang)}</span></span>`).join('') : `<small>${esc(t('lv.nobody'))}</small>`;
  };
  shell({
    cls: 'roomv', nav: false,
    head: `<header class="top night"><button class="ib" data-act="back" aria-label="${esc(t('g.back'))}">${icon('back', 'flip')}</button><h1 class="tt">${esc(roomTitle(kind, id))}</h1></header>`,
    body: `<section class="prejoin">
      <div class="who-list" id="pjwho">${who()}</div>
      <div class="me-card">${avatar(meP(), 64)}<b>${esc(S.me.name)}</b><button class="chip" data-act="mylang">${icon('globe')} ${esc(LANG[S.me.lang].name)}</button></div>
      <p>${esc(t('rm.ready', { lang: ll(S.me.lang, true) }))}</p>
      <div class="seg" role="radiogroup">${['hands', 'ptt'].map(m => `<button role="radio" aria-checked="${S.set.mode === m}" class="${S.set.mode === m ? 'on' : ''}" data-act="pjmode" data-v="${m}">${esc(t(m === 'hands' ? 'rm.handsShort' : 'rm.pttShort'))}</button>`).join('')}</div>
      <p class="hint">${esc(t(S.set.mode === 'hands' ? 'st.handsHint' : 'st.pttHint'))}</p>
      ${canListen ? '' : `<p class="warn">${esc(t('lv.noSR'))}</p>`}
      <button class="btn big" data-act="enter" data-kind="${kind}" data-id="${esc(id)}">${icon('mic')} ${esc(t('rm.start'))}</button>
      ${demo ? `<p class="hint">${esc(t('rm.demoNote', { name: demo.name.split(' ')[0] }))}</p>` : `<p class="hint">🎧 ${esc(t('rm.tip'))}</p>`}
    </section>`,
  });
  const iv = setInterval(() => { const el = $('#pjwho'); if (el) el.innerHTML = who(); }, 1500);
  cleanup.push(() => { clearInterval(iv); watch?.leave(); });
}

function enterRoom(kind, id) {
  cleanup.forEach(f => f()); cleanup = [];
  speaker.unlock(); speaker.rate = S.set.rate;
  const key = kind === 'demo' ? 'demo:' + id : 'room:' + normRoom(id);
  R = { key, kind, id: kind === 'demo' ? id : normRoom(id), msgs: [], partials: new Map(), talking: new Set(), chain: Promise.resolve(), queue: 0, micOn: false, holding: false, myPart: '', myPartAt: 0, err: '', kbd: !canListen };
  const onEvent = (k, p, m, x) => roomEvent(k, p, m, x);
  R.room = kind === 'demo' ? new DemoRoom(id, { onEvent }) : new Room(bus, id, roomMe(), { onEvent, validLang });
  R.room.join();
  warm(S.me.lang);
  if (canListen) {
    R.listener = new Listener({
      lang: S.me.lang,
      onPartial: txt => { if (!R) return; R.myPart = txt; R.myPartAt = txt ? Date.now() : 0; capsUI(); peopleUI(); sendPart(txt); },
      // phrase posée : les autres commencent déjà à la traduire
      onSteady: txt => { if (R) sendPart(txt, true); },
      onFinal: txt => { if (!R) return; R.myPart = ''; R.myPartAt = 0; capsUI(); sendPart(''); if (!isEcho(txt)) sayMine(txt, false); },
      onState: () => micUI(),
      onError: code => {
        if (!R) return;
        const msg = { 'not-allowed': 'rm.micDenied', 'service-not-allowed': 'rm.micDenied', network: 'rm.netErr', 'language-not-supported': 'rm.langErr', 'audio-capture': 'rm.micErr', restart: 'rm.stuck' }[code];
        if (msg) { R.err = t(msg); if (code !== 'network') { R.micOn = false; R.kbd = true; } drawRoom(); }
      },
    });
    if (S.set.mode === 'hands') { R.micOn = true; R.listener.start(); }
  }
  if (kind === 'room') {
    const code = normRoom(id);
    if (!PUBLIC_ROOMS.some(r => normRoom(r.id) === code)) {
      S.recent = [{ code, ts: Date.now(), names: S.recent.find(r => r.code === code)?.names || [] }, ...S.recent.filter(r => r.code !== code)].slice(0, 6); save();
    }
  }
  const sweep = setInterval(() => {
    if (!R) return;
    let ch = false;
    for (const [pid, x] of R.partials) if (Date.now() - x.at > 6000) { R.partials.delete(pid); ch = true; }
    if (ch) { capsUI(); peopleUI(); }
  }, 2000);
  R.offNet = bus.onState(() => netUI());
  R.stopSweep = () => clearInterval(sweep);
  drawRoom();
}
function leaveRoom() {
  if (!R) return;
  const r = R; R = null; r.ended = true;
  r.listener?.stop(); speaker.stop(); r.room.leave(); r.stopSweep?.(); r.offNet?.(); clearTimeout(r.partTimer);
}
addEventListener('pagehide', () => { if (R) R.room.leave(); });

function roomEvent(k, p, m, x) {
  if (!R) return;
  if (k === 'join' || k === 'part') warm(S.me.lang);
  // Quelqu'un a marqué une pause : sa phrase est sans doute finie. On la traduit dès maintenant,
  // pour que la traduction soit prête (en cache) quand la phrase arrive pour de bon.
  if (k === 'part' && m && x?.st && !sameLang(p.lang, S.me.lang) && !R.room.muted.has(p.id)) translate(polish(m, p.lang), p.lang, S.me.lang).catch(() => {});
  if (k === 'join') {
    sys(t('rm.joined', { name: p.name, lang: ll(p.lang, true) }));
    if (R.kind === 'room') { const r = S.recent.find(x => x.code === R.id); if (r && !r.names.includes(p.name)) { r.names = [...r.names, p.name].slice(-4); save(); } }
  }
  if (k === 'leave') { R.partials.delete(p.id); R.talking.delete(p.id); sys(t('rm.left', { name: p.name })); }
  if (k === 'part') { if (m) R.partials.set(p.id, { p, text: m, at: Date.now() }); else R.partials.delete(p.id); capsUI(); }
  if (k === 'say') onSay(p, m);
  if (k === 'join' || k === 'leave' || k === 'update' || k === 'part') { peopleUI(); waitUI(); headUI(); }
}
function sys(text) { const m = { kind: 'sys', id: rid(), text }; R.msgs.push(m); appendMsg(m); }
function onSay(p, msg) {
  R.partials.delete(p.id); capsUI();
  const m = { kind: 'say', id: msg.id, mine: false, p: { id: p.id, name: p.name, color: p.color, av: p.av, lang: p.lang }, text: msg.text, lang: msg.lang };
  R.msgs.push(m); appendMsg(m);
  const trp = sameLang(msg.lang, S.me.lang) ? Promise.resolve(msg.text) : translate(msg.text, msg.lang, S.me.lang);
  trp.then(out => { m.tr = out; updateMsg(m); }, () => { m.tr = null; m.fail = true; updateMsg(m); });
  if (S.set.voice) {
    R.queue++;
    const r = R;
    R.chain = R.chain.then(() => trp).then(out => speakMsg(m, out), () => {}).finally(() => { r.queue--; });
  }
}
async function speakMsg(m, text) {
  const r = R;
  if (!r || r.ended || !text) return;
  const t0 = Date.now();
  while (!r.ended && (r.holding || (r.myPartAt && Date.now() - r.myPartAt < 1300)) && Date.now() - t0 < 8000) await sleep(200);
  if (r.ended) return;
  const pause = r.micOn && !S.set.headset;
  if (pause) r.listener?.pause();
  m.speaking = true; r.talking.add(m.p.id); updateMsg(m); peopleUI();
  // du retard à rattraper ? la voix accélère un peu
  speaker.rate = Math.min(2, S.set.rate * (r.queue > 2 ? 1.25 : r.queue > 1 ? 1.12 : 1));
  await speaker.say(text, S.me.lang, m.p.id);
  r.lastSpoken = { text, at: Date.now() };
  m.speaking = false; r.talking.delete(m.p.id);
  if (r.ended) return;
  updateMsg(m); peopleUI();
  if (pause && r.queue <= 1) { await sleep(320); if (!r.ended && r.micOn && r.queue <= 1 && !speaker.pending) r.listener?.resume(); }
}
const words = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
function isEcho(txt) {
  const ls = R?.lastSpoken;
  if (!ls || Date.now() - ls.at > 5000 || S.set.headset) return false;
  const a = words(txt), b = new Set(words(ls.text));
  if (!a.length) return false;
  return a.filter(w => b.has(w)).length / a.length >= 0.6;
}
function sendPart(txt, steady) {
  if (!R || R.kind === 'demo') return;
  const now = Date.now();
  if (txt === R.partLast && !steady) return;
  if (txt && !steady && now - (R.partAt || 0) < 450) { clearTimeout(R.partTimer); R.partTimer = setTimeout(() => sendPart(R?.myPart || ''), 470); return; }
  clearTimeout(R.partTimer);
  R.partAt = now; R.partLast = txt;
  R.room.send({ t: 'part', lang: S.me.lang, text: txt.slice(-300), st: steady ? 1 : undefined });
}
function sayMine(text, typed) {
  text = typed ? text.trim() : polish(text, S.me.lang); if (!text || !R) return;
  const m = { kind: 'say', id: rid(), mine: true, text, lang: S.me.lang, others: [] };
  R.msgs.push(m); appendMsg(m);
  R.room.send({ t: 'say', id: m.id, lang: S.me.lang, text, typed: typed || undefined });
  const langs = [], seen = new Set([tlOf(S.me.lang)]);
  for (const p of R.room.people.values()) if (!seen.has(tlOf(p.lang))) { seen.add(tlOf(p.lang)); langs.push(p.lang); }
  for (const l of langs.slice(0, 3)) translate(text, S.me.lang, l).then(out => { m.others.push({ lang: l, text: out }); updateMsg(m); }, () => {});
}

function msgHTML(m) {
  if (m.kind === 'sys') return `<div class="sys" id="m-${m.id}">${esc(m.text)}</div>`;
  if (m.mine) {
    return `<div class="bub mine" id="m-${esc(m.id)}"><p dir="auto">${esc(m.text)}</p>${m.others.map((o, i) => `<div class="heard"><span class="lc">${lc(o.lang)}</span><span dir="auto">${esc(o.text)}</span><button class="ib sm" data-act="hear" data-mid="${esc(m.id)}" data-i="${i}" aria-label="${esc(t('rm.listen'))}">${icon('volume')}</button></div>`).join('')}</div>`;
  }
  const diff = !sameLang(m.lang, S.me.lang);
  return `<div class="bub ${m.speaking ? 'speaking' : ''}" id="m-${esc(m.id)}">${avatar(m.p, 30)}<div class="bc">
    <div class="bn"><b>${esc(m.p.name)}</b><span class="lc">${lc(m.lang)}</span>${m.speaking ? `<span class="eq"><i></i><i></i><i></i></span>` : ''}</div>
    <p dir="auto" class="${m.tr === undefined && diff ? 'pending' : ''}">${esc(m.tr || m.text)}</p>
    ${diff && m.tr && S.set.orig ? `<p class="orig" dir="auto">${esc(m.text)}</p>` : ''}
    ${m.fail ? `<small class="fail">${esc(t('rm.trFail'))}</small>` : ''}
    <button class="ib sm replay" data-act="replay" data-mid="${esc(m.id)}" aria-label="${esc(t('rm.listen'))}">${icon('volume')}</button></div></div>`;
}
const nearBottom = el => el.scrollHeight - el.scrollTop - el.clientHeight < 120;
function appendMsg(m) {
  const box = $('#talk'); if (!box) return;
  const stick = nearBottom(box);
  box.insertAdjacentHTML('beforeend', msgHTML(m));
  if (R.msgs.length > 300) { R.msgs.splice(0, 50); drawRoom(); return; }
  if (stick || m.mine) box.scrollTop = box.scrollHeight;
}
function updateMsg(m) {
  const el = document.getElementById('m-' + m.id); if (!el) return;
  const box = $('#talk'), stick = box && nearBottom(box);
  el.outerHTML = msgHTML(m);
  if (stick) box.scrollTop = box.scrollHeight;
}
function peopleHTML() {
  const list = [{ ...meP(), id: 'me', you: true }, ...R.room.people.values()];
  return list.map(p => {
    const talk = p.you ? !!R.myPartAt || R.holding : R.partials.has(p.id) || R.talking.has(p.id);
    return `<button class="pp ${talk ? 'talk' : ''} ${R.room.muted.has(p.id) ? 'muted' : ''}" ${p.you ? 'disabled' : `data-act="person" data-id="${esc(p.id)}"`}>${avatar(p, 50)}<b dir="auto">${esc(p.you ? t('rm.you') : p.name.split(' ')[0])}</b><span class="lc">${lc(p.lang)}</span></button>`;
  }).join('');
}
const peopleUI = () => { const el = $('#people'); if (el && R) el.innerHTML = peopleHTML(); };
function capsUI() {
  const el = $('#caps'); if (!el || !R) return;
  const rows = [...R.partials.values()].map(x => `<div class="cap"><b>${esc(x.p.name.split(' ')[0])}</b> <span dir="auto">${esc(x.text)}</span> <em>${esc(t('rm.typing'))}</em></div>`);
  if (R.myPart) rows.push(`<div class="cap me"><b>${esc(t('rm.you'))}</b> <span dir="auto">${esc(R.myPart)}</span></div>`);
  el.innerHTML = rows.join('');
}
function waitUI() {
  const el = $('#wait'); if (!el || !R) return;
  el.hidden = R.kind === 'demo' || R.room.people.size > 0;
}
function headUI() {
  const el = $('#rcount'); if (!el || !R) return;
  el.textContent = t('rm.people', { n: R.room.people.size + 1 });
}
function netUI() {
  const el = $('#rnet'); if (!el || !R) return;
  const off = R.kind !== 'demo' && !bus.online;
  el.hidden = !off; el.textContent = t('rm.offline');
}
function micUI() {
  const b = $('#mic'), l = $('#mstate'); if (!b || !R) return;
  const st = R.listener?.state || 'off';
  let cls = 'off', label = t('rm.micOff') + ' · ' + t('rm.tapToTalk');
  if (!R.listener) { label = t('rm.type'); cls = 'off dis'; }
  else if (S.set.mode === 'ptt') { cls = R.holding ? 'on' : 'off'; label = R.holding ? t('rm.listening') : t('rm.hold'); }
  else if (R.micOn) { cls = st === 'paused' ? 'paused' : 'on'; label = st === 'paused' ? t('rm.paused') : t('rm.listening'); }
  b.className = 'mic ' + cls; b.setAttribute('aria-pressed', String(cls === 'on'));
  l.textContent = label;
}
function drawRoom() {
  if (!R) return;
  const demo = R.kind === 'demo', code = R.id, pub = PUBLIC_ROOMS.some(r => normRoom(r.id) === R.id);
  shell({
    cls: 'roomv', nav: false,
    head: `<header class="top night"><button class="ib" data-act="back" aria-label="${esc(t('rm.leave'))}">${icon('back', 'flip')}</button>
      <div class="rt"><h1 class="tt">${esc(roomTitle(R.kind, R.id))}</h1><small id="rcount"></small></div><span class="sp"></span>
      ${demo ? '' : `<button class="tbtn light" data-act="invite">${icon('link')} ${esc(t('rm.invite'))}</button>`}</header>`,
    body: `<div class="people" id="people"></div>
      <p class="rnet" id="rnet" hidden></p>
      ${R.err ? `<p class="rerr">${esc(R.err)} <button class="ib sm" data-act="dismiss" aria-label="${esc(t('g.close'))}">${icon('close')}</button></p>` : ''}
      <div class="talk" id="talk" aria-live="polite">
        ${demo ? `<p class="sys">${esc(t('rm.demoNote', { name: person(R.id).name.split(' ')[0] }))}</p>` : ''}
        <div class="wait" id="wait" hidden><p>${esc(t('rm.waiting'))}</p>${pub ? '' : `<b class="code">${esc(code.match(/.{1,3}/g).join('-'))}</b>`}<div class="btns"><button class="btn" data-act="invite">${icon('share')} ${esc(t('rm.invite'))}</button></div></div>
        ${R.msgs.map(msgHTML).join('')}
      </div>
      <div class="caps" id="caps"></div>
      <div class="ctl">
        <div class="seg">${['hands', 'ptt'].map(m => `<button class="${S.set.mode === m ? 'on' : ''}" data-act="mode" data-v="${m}" ${R.listener ? '' : 'disabled'}>${esc(t(m === 'hands' ? 'rm.handsShort' : 'rm.pttShort'))}</button>`).join('')}</div>
        <div class="crow">
          <button class="ib round ${R.kbd ? 'on' : ''}" data-act="kbd" aria-label="${esc(t('rm.type'))}" aria-pressed="${R.kbd}">${icon('keyboard')}</button>
          <button class="mic" id="mic" ${R.listener ? '' : 'disabled'} aria-label="${esc(t('rm.tapToTalk'))}"><span class="rings"><i></i><i></i></span>${icon('mic')}</button>
          <button class="ib round ${S.set.voice ? '' : 'off'}" data-act="voice" aria-pressed="${S.set.voice}" aria-label="${esc(t(S.set.voice ? 'rm.voiceOn' : 'rm.voiceOff'))}" title="${esc(t(S.set.voice ? 'rm.voiceOn' : 'rm.voiceOff'))}">${icon(S.set.voice ? 'volume' : 'mute')}</button>
        </div>
        <p class="mstate" id="mstate"></p>
        <form class="kbdf" data-form="say" ${R.kbd ? '' : 'hidden'}><input class="field" name="t" maxlength="1000" placeholder="${esc(t('rm.type'))}" aria-label="${esc(t('rm.type'))}" autocomplete="off" dir="auto" required><button class="ib accent" aria-label="${esc(t('g.send'))}">${icon('send', 'flip')}</button></form>
      </div>`,
  });
  peopleUI(); capsUI(); waitUI(); headUI(); netUI(); micUI();
  const box = $('#talk'); box.scrollTop = box.scrollHeight;
  const mic = $('#mic');
  mic.addEventListener('click', () => {
    if (!R?.listener || S.set.mode !== 'hands') return;
    R.micOn = !R.micOn;
    if (R.micOn) { R.err = ''; $('.rerr')?.remove(); R.listener.start(); } else R.listener.stop();
    micUI();
  });
  mic.addEventListener('pointerdown', e => {
    if (!R?.listener || S.set.mode !== 'ptt') return;
    e.preventDefault(); try { mic.setPointerCapture(e.pointerId); } catch { /* rien */ }
    speaker.stop(); R.holding = true; R.listener.start(); micUI(); peopleUI();
  });
  const up = () => { if (!R?.holding) return; R.holding = false; R.listener.stop(); micUI(); peopleUI(); };
  mic.addEventListener('pointerup', up); mic.addEventListener('pointercancel', up);
  mic.addEventListener('contextmenu', e => e.preventDefault());
}
async function invite() {
  if (!R) return;
  const url = location.origin + location.pathname + '#room/' + R.id;
  try {
    if (navigator.share) { await navigator.share({ title: 'Unisson', text: t('rm.inviteText'), url }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(t('rm.inviteText') + ' ' + url); toast(t('rm.copied')); }
  catch { sheet(`<h3>${esc(t('rm.invite'))}</h3><input class="field" readonly value="${esc(url)}">`); }
}

/* ---------- Actions ---------- */
let lastTap = { id: null, at: 0 };
function toggleLike(id, on) {
  S.likes[id] = on === undefined ? !S.likes[id] : on; if (!S.likes[id]) delete S.likes[id];
  save(); refreshPost(id);
}
const ACT = {
  'close-sheet': () => closeSheet(),
  back: () => { if (trail.length > 1) history.back(); else location.hash = R || /^#(room|demo)/.test(location.hash) ? '#live' : '#home'; },
  'ob-next': () => {
    if (OB.step === 0) { OB.step = 1; applyLang(OB.lang); }
    else OB.step = 2;
    onboarding();
  },
  'ob-prev': () => { OB.step--; onboarding(); },
  'ob-color': el => { OB.color = el.dataset.c; const f = $('form[data-form=ob]'); OB.name = f.name.value; OB.user = f.user.value; onboarding(); },
  'ed-color': el => { EDIT.color = el.dataset.c; keepEdit(); editProfile(); },
  'ed-lang': () => langSheet(EDIT.lang, code => { EDIT.lang = code; keepEdit(); editProfile(); }),
  mylang: () => langSheet(S.me.lang, code => setMyLang(code)),
  story: el => openStory(+el.dataset.i),
  like: el => toggleLike(el.dataset.id),
  dbl: el => {
    const now = Date.now(), id = el.dataset.id;
    if (lastTap.id === id && now - lastTap.at < 360) {
      lastTap = {};
      if (!S.likes[id]) toggleLike(id, true);
      const box = $('#post-' + CSS.escape(id) + ' .pimg'); box?.classList.add('pop'); setTimeout(() => box?.classList.remove('pop'), 900);
    } else lastTap = { id, at: now };
  },
  save: el => { const id = el.dataset.id; S.saved[id] = !S.saved[id]; if (!S.saved[id]) delete S.saved[id]; save(); refreshPost(id); if (S.saved[id]) toast(t('feed.saved')); },
  comments: el => commentsSheet(el.dataset.id),
  sharepost: async el => {
    const p = findPost(el.dataset.id), url = location.origin + location.pathname;
    try { if (navigator.share) return await navigator.share({ title: 'Unisson', text: p?.text || 'Unisson', url }); } catch { return; }
    try { await navigator.clipboard.writeText(url); toast(t('feed.copied')); } catch { /* rien */ }
  },
  postmenu: async el => {
    const id = el.dataset.id;
    if (!await ask(t('feed.delete') + ' ?', t('feed.delete'))) return;
    await idb.del(id).catch(() => {}); MY = MY.filter(p => p.id !== id);
    render();
  },
  trflip: el => {
    const id = el.dataset.for, span = $(`[data-tr="${id}"]`), q = TRQ.get(id);
    if (!span || !q || span.classList.contains('pending')) return;
    const orig = span.dataset.state !== 'orig';
    span.dataset.state = orig ? 'orig' : 'tr';
    span.textContent = orig ? q.text : (TRC.get(trKey(q.text, q.lang)) || q.text);
    $('span', el).textContent = orig ? t('feed.seeTr') : trNote(q.lang);
  },
  follow: el => { const u = el.dataset.u; S.follows[u] = !S.follows[u]; save(); render(); },
  filter: el => { CR.filter = el.dataset.f; CR.text = $('#cap')?.value; CR.place = $('#place')?.value; create(); },
  publish: async () => {
    if (!CR?.img) return;
    const text = $('#cap').value.trim(), place = $('#place').value.trim();
    const p = { id: 'm' + Date.now().toString(36), mine: true, by: S.me.user, img: CR.img, w: CR.w, h: CR.h, filter: CR.filter, text, place, lang: S.me.lang, ts: Date.now(), likes: 0, comments: [] };
    try { await idb.put(p); } catch { /* reste en mémoire */ }
    MY.unshift(p); CR = null; toast(t('cr.done'));
    location.hash = '#home';
  },
  testvoice: () => { speaker.unlock(); speaker.rate = S.set.rate; speaker.stop(); speaker.say(t('st.testText'), S.me.lang, 'test'); },
  install: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; render(); },
  reset: async () => {
    if (!await ask(t('st.resetQ'), t('g.yes'))) return;
    try { localStorage.clear(); await idb.clear(); } catch { /* rien */ }
    location.hash = ''; location.reload();
  },
  newroom: () => { location.hash = '#room/' + newCode(); },
  pjmode: el => { S.set.mode = el.dataset.v; save(); render(); },
  enter: el => enterRoom(el.dataset.kind, el.dataset.id),
  mode: el => {
    if (!R?.listener) return;
    S.set.mode = el.dataset.v; save();
    R.holding = false;
    if (S.set.mode === 'hands') { R.micOn = true; R.listener.start(); } else { R.micOn = false; R.listener.stop(); }
    drawRoom();
  },
  kbd: () => { if (!R) return; R.kbd = !R.kbd; drawRoom(); if (R.kbd) $('.kbdf input')?.focus(); },
  voice: () => { S.set.voice = !S.set.voice; save(); if (!S.set.voice) speaker.stop(); drawRoom(); },
  invite: () => invite(),
  dismiss: () => { if (R) { R.err = ''; $('.rerr')?.remove(); } },
  replay: el => {
    const m = R?.msgs.find(x => x.id === el.dataset.mid); if (!m) return;
    speaker.unlock(); speaker.say(m.tr || m.text, S.me.lang, m.p.id);
  },
  hear: el => {
    const m = R?.msgs.find(x => x.id === el.dataset.mid), o = m?.others[+el.dataset.i]; if (!o) return;
    speaker.unlock(); speaker.say(o.text, o.lang, 'preview');
  },
  person: el => {
    if (!R) return;
    const p = R.room.people.get(el.dataset.id); if (!p) return;
    const muted = R.room.muted.has(p.id);
    const s = sheet(`<div class="pcard">${avatar(p, 72)}<b>${esc(p.name)}</b><span class="speaks">${icon('globe')} ${esc(t('pf.speaks', { lang: ll(p.lang, true) }))}</span>
      <button class="btn ${muted ? '' : 'soft'}" data-a="mute">${icon(muted ? 'volume' : 'mute')} ${esc(t(muted ? 'rm.unmute' : 'rm.mute'))}</button></div>`);
    $('[data-a=mute]', s).addEventListener('click', () => { if (muted) R.room.muted.delete(p.id); else R.room.muted.add(p.id); closeSheet(); peopleUI(); });
  },
};
function keepEdit() {
  const f = $('form[data-form=edit]'); if (!f || !EDIT) return;
  EDIT.name = f.name.value; EDIT.user = f.user.value; EDIT.bio = f.bio.value;
  queueMicrotask(() => { const g = $('form[data-form=edit]'); if (!g) return; g.name.value = EDIT.name; g.user.value = EDIT.user; g.bio.value = EDIT.bio; });
}
function newCode() {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(9));
  return [...r].map(x => A[x % A.length]).join('');
}

const FORMS = {
  ob: f => {
    const name = f.name.value.trim(), user = f.user.value.trim().toLowerCase();
    if (!name || !/^[a-z0-9._]{3,24}$/.test(user)) return f.reportValidity();
    S.me = { id: rid() + rid(), name, user, lang: OB.lang, color: OB.color, av: OB.av, avSmall: OB.avSmall, bio: '' };
    save(); applyLang(S.me.lang); bus.start();
    const go = pendingRoom || '#home'; pendingRoom = null;
    if (location.hash === go) render(); else location.hash = go;
  },
  edit: f => {
    const user = f.user.value.trim().toLowerCase();
    if (!/^[a-z0-9._]{3,24}$/.test(user) || (PEOPLE[user] && user !== S.me.user)) { f.user.setCustomValidity('✕'); f.reportValidity(); f.user.setCustomValidity(''); return; }
    const old = S.me.user, langChanged = EDIT.lang !== S.me.lang;
    Object.assign(S.me, { name: f.name.value.trim() || S.me.name, user, bio: f.bio.value.trim(), av: EDIT.av, avSmall: EDIT.avSmall, color: EDIT.color, lang: EDIT.lang });
    if (old !== user) { MY.forEach(p => { p.by = user; idb.put(p).catch(() => {}); }); for (const k in S.comments) S.comments[k].forEach(c => { if (c.by === old) c.by = user; }); }
    save(); EDIT = null;
    if (langChanged) { applyLang(S.me.lang); TRC.clear(); }
    location.hash = '#me';
  },
  comment: f => {
    const text = f.c.value.trim(), id = f.dataset.id; if (!text) return;
    (S.comments[id] ||= []).push({ by: S.me.user, text, lang: S.me.lang, ts: Date.now() }); save();
    commentsSheet(id);
  },
  dm: f => {
    const text = f.m.value.trim(), user = f.dataset.u; if (!text) return;
    S.threads[user].push({ me: true, text, lang: S.me.lang, ts: Date.now() }); save();
    chat(user); botReply(user);
    $('form[data-form=dm] input')?.focus();
  },
  code: f => {
    const code = normRoom(f.code.value);
    if (code.length < 4) { f.code.focus(); return; }
    location.hash = '#room/' + code;
  },
  say: f => { const v = f.t.value; f.t.value = ''; sayMine(v, true); f.t.focus(); },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(el, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault(); FORMS[f.dataset.form]?.(f);
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.set) {
    const k = el.dataset.set;
    S.set[k] = el.type === 'checkbox' ? el.checked : k === 'rate' ? +el.value : el.value;
    save();
    if (k === 'feedTr' || k === 'orig') TRC.clear();
    if (k === 'mode' || k === 'headset') return;
    if (k !== 'rate') render();
    return;
  }
  if (el.dataset.pick && el.files?.[0]) {
    const kind = el.dataset.pick;
    try {
      const r = await readImage(el.files[0], kind === 'post' ? 1080 : 512);
      if (kind === 'post') { CR = { ...(CR || {}), img: r.data, w: r.w, h: r.h, filter: CR?.filter || '', text: $('#cap')?.value || CR?.text || '', place: $('#place')?.value || CR?.place || '' }; create(); }
      else {
        const av = square(r.img, 256), small = square(r.img, 64);
        if (kind === 'ob') { const f = $('form[data-form=ob]'); OB.name = f.name.value; OB.user = f.user.value; OB.av = av; OB.avSmall = small; onboarding(); }
        else { keepEdit(); EDIT.av = av; EDIT.avSmall = small; editProfile(); }
      }
    } catch { toast('✕'); }
  }
});
document.addEventListener('input', e => {
  if (e.target.dataset.set === 'rate') { const o = $('#rv'); if (o) o.textContent = (+e.target.value).toFixed(1) + '×'; S.set.rate = +e.target.value; speaker.rate = S.set.rate; save(); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (story) closeStory(); else if (curSheet) closeSheet();
});
addEventListener('beforeunload', () => cleanup.forEach(f => f()));

/* ---------- Démarrage ---------- */
(async function boot() {
  try { MY = ((await idb.all()) || []).map(p => ({ ...p, mine: true })).sort((a, b) => b.ts - a.ts); } catch { MY = []; }
  if (S.me && !validLang(S.me.lang)) S.me.lang = guessLang();
  applyLang(S.me ? S.me.lang : OB.lang);
  addEventListener('hashchange', () => {
    const h = location.hash || '#';
    if (trail.length > 1 && trail[trail.length - 2] === h) trail.pop(); else trail.push(h);
    render();
  });
  render();
  if (S.me) setTimeout(() => bus.start(), 1200);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('online', () => { if (R) netUI(); });
})();
