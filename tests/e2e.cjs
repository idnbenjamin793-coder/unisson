// Test de bout en bout de Multichat dans Edge sans écran (npm run e2e).
// Deux personnes (FR et EN) dans deux navigateurs séparés (et une troisième, ES, pour l'appel à plusieurs),
// micro simulé, voix et son des appels espionnés.
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(path.normalize(ROOT)) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(8765);
const MEET = process.env.MEET === '1'; // la Rencontre est en pause (v46) : MEET=1 relance son scénario complet, sur localhost seulement
const URL0 = process.env.BASE || 'http://localhost:8765/';  // BASE=https://… pour tester la version en ligne
// espace partagé à part pour ce test : les publications de test n'arrivent pas chez les vrais utilisateurs
const NS = 'e2e-' + Math.random().toString(36).slice(2, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Une voix d'homme de synthèse (hauteur f0, syl syllabes par seconde, une pause toutes les 2 s), en WAV pour le faux micro
function voiceWav(f0, syl, sec, rate = 48000) {
  const n = Math.round(rate * sec), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate; ph += 2 * Math.PI * f0 * (1 + 0.01 * Math.sin(2 * Math.PI * 5 * t)) / rate;
    let v = 0; for (let h = 1; h <= 12; h++) v += Math.sin(h * ph) / h;
    const env = t % 2.5 > 2 ? 0 : Math.pow(Math.abs(Math.sin(Math.PI * syl * t)), 1.5);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, 0.18 * v * env)) * 32767), 44 + i * 2);
  }
  return b;
}
// Une vidéo de galerie trop lourde pour être partagée (≈ 11 Mo, en hauteur), faite par ffmpeg s'il est là
function heavyVideo() {
  const file = path.join(require('os').tmpdir(), 'multichat-lourde.mp4');
  try {
    if (!fs.existsSync(file)) require('child_process').execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=9', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=9',
      '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '10M', '-maxrate', '10M', '-bufsize', '20M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', file], { stdio: 'ignore' });
    return { file, mo: (fs.statSync(file).size / 1048576).toFixed(1) };
  } catch { return null; }
}
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✔ ' : '  ✖ ') + msg); if (!cond) fails++; };

function inject(langs) {
  return `(() => {
    try { localStorage.setItem('mc.board', ${JSON.stringify(NS)}); localStorage.setItem('un.demo', '1'); ${MEET ? "localStorage.setItem('mc.meet', '1');" : ''} } catch (e) { /* page sans stockage */ }
    Object.defineProperty(navigator, 'languages', { get: () => ${JSON.stringify(langs)} });
    // La traduction sur l'appareil d'Edge (Translator) est retirée : sinon chaque toucher télécharge un modèle de langue
    // pendant le test (lourd, et des traductions différentes de celles qu'il vérifie). Elle est testée à part (tests/device.test.js).
    try { delete window.Translator; delete window.LanguageDetector; } catch (e) { /* rien */ }
    window.__spoken = [];
    // coupure de connexion simulée : __wsBlock = true refuse toute nouvelle connexion ; __wsAll = celles qui existent
    window.__wsAll = []; window.__wsBlock = false;
    window.WebSocket = new Proxy(window.WebSocket, { construct(T, args) { if (window.__wsBlock) throw new Error('hors ligne (essai)'); const w = new T(...args); window.__wsAll.push(w); return w; } });
    speechSynthesis.speak = u => { if (u.text.trim()) window.__spoken.push({ text: u.text, lang: u.lang, at: Date.now(), voice: u.voice && u.voice.name, pitch: u.pitch, rate: u.rate }); setTimeout(() => u.onend && u.onend(), 60); };
    const realPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (String(this.src).includes('translate_tts')) { const u = new URL(this.src); window.__spoken.push({ text: u.searchParams.get('q'), lang: u.searchParams.get('tl'), cloud: true, at: Date.now(), rate: this.playbackRate, keep: this.preservesPitch }); setTimeout(() => this.onended && this.onended(), 60); return Promise.resolve(); }
      return realPlay.call(this); // vidéos, messages vocaux, appels : lecture réelle
    };
    const RPC = window.RTCPeerConnection; window.__pcs = [];
    if (RPC) { window.RTCPeerConnection = function (...a) { const pc = new RPC(...a); window.__pcs.push(pc); return pc; }; window.RTCPeerConnection.prototype = RPC.prototype; }
    // combien de personnes m'envoient du son en ce moment (paquets audio reçus qui augmentent)
    window.__audioIn = async () => {
      const count = async () => { const m = new Map(); for (const pc of window.__pcs) { if (pc.connectionState !== 'connected') continue; (await pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') m.set(pc, r.packetsReceived || 0); }); } return m; };
      const a = await count(); await new Promise(r => setTimeout(r, 1200)); const b = await count();
      return [...b].filter(([pc, n]) => n > (a.get(pc) || 0)).length;
    };
    // __srQuick = n : les n prochains démarrages s'arrêtent tout de suite (téléphone qui coupe au moindre silence)
    class FakeSR { start() { window.__srStarts = (window.__srStarts || 0) + 1; window.__sr = this; (window.__srAll ||= []).push(this); setTimeout(() => this.onstart && this.onstart(), 5);
        if (window.__srQuick > 0) { window.__srQuick--; setTimeout(() => this.onend && this.onend(), 25); } }
      stop() { setTimeout(() => { this.__ended = true; this.onend && this.onend(); }, 15); } abort() { this.stop(); } }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
    // Comme un vrai navigateur (mode continu) : chaque nouvelle phrase a son propre numéro de résultat,
    // les phrases finies restent dans la liste.
    const mk = (t, fin) => { const r = [{ transcript: t }]; r.isFinal = fin; return r; };
    const send = (t, fin) => { const sr = window.__sr, done = sr.__done ||= [], n = done.length, r = mk(t, fin); if (fin) done.push(r); sr.onresult({ resultIndex: n, results: [...done.slice(0, n), r] }); };
    window.__speak = async text => {
      const w = text.split(' ');
      for (let i = 1; i < w.length; i++) { send(w.slice(0, i).join(' '), false); await new Promise(r => setTimeout(r, 120)); }
      send(text, true);
    };
    // Comme un vrai navigateur lent : les mots arrivent, puis rien (pas de « fin de phrase »).
    window.__speakStall = async text => {
      const w = text.split(' ');
      for (let i = 1; i <= w.length; i++) { window.__lastInterimAt = Date.now(); send(w.slice(0, i).join(' '), false); await new Promise(r => setTimeout(r, 110)); }
    };
  })();`;
}

async function newPage(browser, langs, name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: false });
  await page.evaluateOnNewDocument(inject(langs));
  page.errors = [];
  page.on('pageerror', e => page.errors.push(name + ': ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 6).map(l => l.trim().replace(/https?:\/\/[^/]+\//, '')).join(' < ')));
  // (un serveur public en panne, 5xx, n'est pas un défaut de l'appli : elle en utilise trois et continue avec les autres)
  page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|Failed to load resource|translate\.googleapis\.com.*CORS|TensorFlow Lite|XNNPACK|WebSocket connection to .* Unexpected response code: 50\d/.test(m.text())) page.errors.push(name + ' console: ' + m.text()); });
  return page;
}
const shot = (page, n) => page.screenshot({ path: path.join(OUT, n + '.png') });
// attend qu'une condition devienne vraie (relue toutes les 200 ms : plus sûr que waitForFunction sur un onglet de fond)
const untilP = async (page, fn, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const v = await page.evaluate(fn).catch(() => null); if (v) return v; } return null; };
const click = async (page, sel) => { await page.waitForSelector(sel, { timeout: 8000 }); await page.click(sel); };
// Après l'inscription, l'appli montre « Tes 12 mots de secours » : il faut cocher « Je les ai écrits » puis continuer.
async function dismissWords(page) {
  try {
    await page.waitForSelector('#rcok', { timeout: 8000 });
    await page.$eval('#rcok', e => e.click()); await page.$eval('[data-act=rcdone]', e => e.click());
    await page.waitForFunction(() => !document.querySelector('#rcok'), { timeout: 5000 });
  } catch { /* pas de feuille (compte déjà inscrit) */ }
}
async function onboard(page, name, langCode, query) {
  await click(page, 'form[data-form=ob] [data-act=ob-lang]'); // l'inscription d'abord ; la langue s'y change
  await page.waitForSelector('#lq');
  await page.type('#lq', query);
  await click(page, `.lrow[data-code="${langCode}"]`);
  await click(page, '[data-act=ob-next]');
  await page.waitForSelector('form[data-form=ob]');
  await page.type('input[name=name]', name);
  await page.click('form[data-form=ob] .btn.big');
  await dismissWords(page);
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    // chaque personne a son appli au premier plan sur son téléphone : pas de ralentissement des onglets cachés
    args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  try {
    /* ---------- Benjamin, en français ---------- */
    console.log('Parcours complet (français)');
    const A = await newPage(browser, ['fr-FR', 'fr'], 'A');
    await A.goto(URL0, { waitUntil: 'networkidle0' });
    await A.waitForSelector('form[data-form=ob]'); // un nouvel arrivant arrive directement sur l'inscription
    ok(!await A.$('.ob0'), 'nouvel arrivant : directement l’inscription');
    await sleep(2600); await shot(A, '01-inscription');
    await click(A, '[data-act=ob-lang]');
    await A.waitForSelector('#lq'); await shot(A, '02-langue');
    ok(await A.$eval('.lrow.on', e => e.dataset.code) === 'fr-FR', 'langue devinée : français');
    ok((await A.$$('.lrow')).length >= 80, 'plus de 80 langues proposées');
    await click(A, '[data-act=ob-next]');
    await A.waitForSelector('form[data-form=ob]');
    await A.type('input[name=name]', 'Benjamin');
    ok(await A.$eval('input[name=user]', e => e.value) === 'benjamin', 'nom d’utilisateur proposé');
    await shot(A, '03-profil');
    await A.click('form[data-form=ob] .btn.big');
    await A.waitForSelector('.post'); await dismissWords(A);
    await A.waitForFunction(() => !document.querySelector('.ctext.pending'), { timeout: 15000 }).catch(() => {});
    await sleep(500); await shot(A, '04-fil');
    const jp = await A.$eval('#post-p82 .ctext', e => e.textContent);
    ok(/[a-zé]/i.test(jp) && !/[\u3040-\u30ff]/.test(jp), 'légende japonaise traduite en français : « ' + jp + ' »');
    await A.click('#post-p82 .trnote');
    ok(/[\u3040-\u30ff]/.test(await A.$eval('#post-p82 .ctext', e => e.textContent)), '« Voir l’original » montre le japonais');
    // double-tap = j'aime
    await A.click('#post-p43 .pimg'); await A.click('#post-p43 .pimg');
    await sleep(300);
    ok(await A.$eval('#post-p43 [data-act=like]', e => e.classList.contains('liked')), 'double-tap sur la photo = j’aime');
    // vidéo qui parle : Yuki (japonais) écoutée en français, phrase par phrase au fil de la vidéo
    await A.evaluate(() => { window.__spoken = []; });
    await A.$eval('#post-p82', e => e.scrollIntoView({ block: 'center' }));
    ok(/fran/i.test(await A.$eval('#post-p82 .talkb', e => e.textContent).catch(() => '')), 'vidéo de Yuki : bouton « Écouter en français »');
    await A.$eval('#post-p82 .talkb', e => e.click());
    await A.waitForFunction(() => window.__spoken.length >= 2, { timeout: 15000 }).catch(() => {});
    const vs = await A.evaluate(() => window.__spoken.map(x => x.lang + ' ' + x.text));
    ok(vs.length >= 2 && vs.every(x => /^fr/i.test(x)) && /^\S+ [A-ZÀ-Ý]/.test(vs[0]), 'sa vidéo se dit en français, au fil de l’image : « ' + vs.map(x => x.slice(6)).join(' / ') + ' »');
    ok(await A.$eval('#post-p82 .tsub', e => !e.hidden && e.textContent.length > 3), 'avec les sous-titres sur la vidéo');
    await A.$eval('#post-p82 .talkb.on', e => e.click());
    ok(await A.$eval('#post-p82 .tsub', e => e.hidden) && !await A.$('#post-p82 .talkb.on'), 'et s’arrête d’un geste');
    // « Écouter » sur une photo : la légende de Jake (anglais) lue en français
    await A.evaluate(() => { window.__spoken = []; });
    await A.$eval('#post-p43 [data-act=readcap]', e => e.click());
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 10000 }).catch(() => {});
    const capS = await A.evaluate(() => window.__spoken[0] || {});
    ok(/^fr/i.test(capS.lang || '') && /pont|Brooklyn|New York/i.test(capS.text || ''), '« Écouter » lit la légende de Jake en français : « ' + (capS.text || '') + ' »');
    ok(await A.evaluate(() => getComputedStyle(document.querySelector('#post-p43 .ctext')).position) === 'static', 'les légendes sont bien dans la publication');
    // commentaires
    await A.click('#post-p43 [data-act=comments]');
    await A.waitForSelector('.cmf input');
    await sleep(1500); await shot(A, '05-commentaires');
    await A.type('.cmf input', 'Superbe photo !'); await A.keyboard.press('Enter');
    await sleep(400);
    ok((await A.$$eval('.cm', l => l.map(e => e.textContent))).some(x => x.includes('Superbe photo')), 'commentaire ajouté');
    await A.keyboard.press('Escape'); await sleep(400);
    // l'espace d'une publication : la conversation sous l'image, on y répond directement
    await A.goto(URL0 + '#post/p43'); await A.waitForSelector('.post.solo'); await sleep(900); await shot(A, '05b-espace');
    ok((await A.$$('#pcms .cm')).length >= 4 && !!await A.$('.pauth [data-act=follow]'), 'espace de la publication : auteur à suivre + conversation');
    await A.type('.pcf input', 'Je veux y aller aussi'); await A.keyboard.press('Enter'); await sleep(500);
    ok(await A.$eval('#pcms .cm.me:last-child', e => /y aller aussi/.test(e.textContent)).catch(() => false) && await A.$eval('#pcn', e => e.textContent) === '5', 'réponse ajoutée à la conversation (5 commentaires)');
    await A.goto(URL0 + '#home'); await A.waitForSelector('.post');
    // story
    await click(A, '.st[data-act=story]:not(.mine)'); await A.waitForSelector('.story header b', { timeout: 8000 }); await sleep(1500); await shot(A, '06-story');
    ok(!!await A.$('.story .bars i'), 'story d’un compte de démo : elle s’ouvre, avec sa barre de progression');
    await A.keyboard.press('Escape'); await A.waitForFunction(() => !document.querySelector('.story'), { timeout: 5000 }).catch(() => {});
    // le profil de quelqu'un qui a une story : sa photo est là, et rien ne recouvre l'écran
    await A.goto(URL0 + '#u/yuki_tokyo'); await A.waitForSelector('.prof .av.ring'); await sleep(1200);
    ok(await A.evaluate(() => { const av = document.querySelector('.prof .av.ring'), r = av.getBoundingClientRect(), back = document.querySelector('.top [data-act=back]').getBoundingClientRect(); return r.width < 200 && getComputedStyle(av).opacity === '1' && !!document.elementFromPoint(back.x + back.width / 2, back.y + back.height / 2)?.closest('[data-act=back]'); }), 'profil avec story : photo visible, boutons touchables');
    await A.goto(URL0 + '#home'); await A.waitForSelector('.post');
    // explorer, profil, réglages
    await A.goto(URL0 + '#explore'); await A.waitForSelector('.grid.ex'); await sleep(800); await shot(A, '07-explorer');
    await A.$eval('.lfil [data-l=ja]', e => e.click());
    ok(await A.evaluate(() => { const v = [...document.querySelectorAll('#eg .grid a')].filter(a => !a.hidden); return v.length > 0 && v.every(a => a.dataset.l === 'ja'); }), 'Explorer : filtre par langue (japonais seulement)');
    await A.$eval('.lfil [data-l=""]', e => e.click());
    ok(await A.evaluate(() => [...document.querySelectorAll('#eg .grid a')].every(a => !a.hidden)), 'et « Toutes » remet tout');
    await A.type('#q', 'yuki'); await sleep(200);
    ok((await A.$$('#res .row')).length === 1, 'recherche de personnes');
    await A.goto(URL0 + '#u/yuki_tokyo'); await A.waitForSelector('.prof'); await sleep(1500); await shot(A, '08-profil-yuki');
    await A.goto(URL0 + '#settings'); await A.waitForSelector('.set'); await shot(A, '09-reglages');
    // messages + réponse du compte de démo
    await A.goto(URL0 + '#chat/jake.nyc'); await A.waitForSelector('.dmf');
    await A.type('.dmf input[name=m]', 'Salut Jake, je suis à Paris !'); await A.keyboard.press('Enter');
    await A.waitForFunction(() => document.querySelectorAll('.dm.them').length >= 3, { timeout: 9000 }).catch(() => {});
    await sleep(2000); await shot(A, '10-message');
    ok((await A.$$('.dm.them')).length >= 3, 'Jake répond dans la messagerie');
    ok(/Hi|Jake|Paris|I/i.test(await A.$eval('.dm.me small', e => e.textContent).catch(() => '')), 'ma phrase apparaît traduite en anglais pour Jake');

    /* ---------- Messages : sticker, photo, message vocal ---------- */
    console.log('Messages : stickers, photos, vocaux traduits');
    const nThem = () => A.$$eval('.dm.them', l => l.length);
    let before = await nThem();
    await click(A, '[data-act=sktray]'); await sleep(200);
    await click(A, '[data-act=sticker][data-s=thanks]');
    await A.waitForSelector('.dm.me.k-sticker');
    ok(/Merci/.test(await A.$eval('.dm.me.k-sticker', e => e.textContent)), 'sticker envoyé, son texte dans ma langue (« Merci ! »)');
    await A.waitForFunction(n => document.querySelectorAll('.dm.them').length > n, { timeout: 9000 }, before).catch(() => {});
    ok(await A.$('.dm.them.k-sticker') !== null, 'Jake répond par un sticker');
    before = await nThem();
    const pick = await A.$('input[data-pick=dm]'); await pick.uploadFile(path.join(ROOT, 'img/e74.jpg'));
    await A.waitForFunction(() => { const i = document.querySelector('.dm.me.k-img img'); return i && i.naturalWidth > 0; }, { timeout: 8000 }).catch(() => {});
    ok(await A.evaluate(() => { const i = document.querySelector('.dm.me.k-img img'); return !!i && i.src.startsWith('blob:') && i.naturalWidth > 0; }), 'photo envoyée dans la conversation');
    await A.waitForFunction(n => document.querySelectorAll('.dm.them').length > n, { timeout: 9000 }, before).catch(() => {});
    await A.waitForFunction(() => !document.querySelector('.dm.them .pending'), { timeout: 8000 }).catch(() => {});
    const react = await A.evaluate(() => [...document.querySelectorAll('.dm.them p')].pop()?.textContent || '');
    ok(/photo|où|cliché/i.test(react) && !/shot/i.test(react), 'Jake réagit à la photo, traduit en français : « ' + react + ' »');
    // message vocal : enregistré, transcrit, traduit
    before = await nThem();
    await click(A, '[data-act=vrec]');
    await A.waitForSelector('#vrbar');
    await sleep(300);
    await A.evaluate(() => window.__speak('Coucou Jake je t’envoie un message vocal depuis Paris'));
    await sleep(900); await shot(A, '21-vocal-enregistrement');
    await click(A, '[data-act=vsend]');
    await A.waitForSelector('.dm.me.k-voice', { timeout: 8000 }).catch(() => {});
    ok(/message vocal/i.test(await A.$eval('.dm.me.k-voice .vtx', e => e.textContent).catch(() => '')), 'mon vocal est transcrit : « ' + await A.$eval('.dm.me.k-voice .vtx', e => e.textContent).catch(() => '') + ' »');
    await A.waitForFunction(() => /voice|message/i.test(document.querySelector('.dm.me.k-voice [data-dmto]')?.textContent || ''), { timeout: 10000 }).catch(() => {});
    ok(/voice|message/i.test(await A.$eval('.dm.me.k-voice [data-dmto]', e => e.textContent).catch(() => '')), 'et traduit pour Jake : « ' + await A.$eval('.dm.me.k-voice [data-dmto]', e => e.textContent).catch(() => '') + ' »');
    await A.click('.dm.me.k-voice [data-act=vplay]'); await sleep(250);
    ok(await A.evaluate(() => { const a = [...document.querySelectorAll('.vm.on')]; return a.length === 1; }), 'je peux réécouter mon vocal (vraie lecture du son)');
    await A.waitForFunction(n => document.querySelector('.dm.them.k-voice'), { timeout: 9000 }).catch(() => {});
    await A.waitForFunction(() => !document.querySelector('.dm.them.k-voice .pending'), { timeout: 8000 }).catch(() => {});
    const vtx = await A.$eval('.dm.them.k-voice .vtx', e => e.textContent).catch(() => '');
    ok(/vocal|message|reçu|entendu/i.test(vtx) && !/Got your/i.test(vtx), 'Jake répond par un vocal, transcrit en français : « ' + vtx + ' »');
    await A.evaluate(() => { window.__spoken = []; });
    await A.click('.dm.them.k-voice [data-act=vplay]'); await sleep(400);
    ok(await A.evaluate(() => window.__spoken.some(s => /^en/i.test(s.lang))), 'son vocal se lit avec sa voix, en anglais');
    await A.evaluate(() => { window.__spoken = []; });
    await A.click('.dm.them.k-voice [data-act=vhear]');
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 8000 }).catch(() => {});
    const vh = await A.evaluate(() => window.__spoken[0] || {});
    ok(/^fr/i.test(vh.lang || '') && /vocal|message/i.test(vh.text || ''), '« L’entendre en français » : « ' + (vh.text || '') + ' »');
    await sleep(500); await shot(A, '22-messages-medias');
    await A.reload({ waitUntil: 'networkidle0' }); await A.waitForSelector('.dms');
    await A.waitForFunction(() => { const i = document.querySelector('.dm.me.k-img img'); return i && i.naturalWidth > 0; }, { timeout: 8000 }).catch(() => {});
    ok(await A.evaluate(() => (document.querySelector('.dm.me.k-img img')?.naturalWidth || 0) > 0), 'photos et vocaux restent après rechargement (rangés sur l’appareil)');

    /* ---------- Bloquer, débloquer ---------- */
    console.log('Bloquer un compte');
    await A.goto(URL0 + '#u/priya.mumbai'); await A.waitForSelector('.prof');
    await click(A, '[data-act=usermenu]'); await sleep(450); await click(A, '.menu [data-a=block]');
    await sleep(450); await click(A, '.sheet [data-a=yes]');
    await A.waitForSelector('.blockedp', { timeout: 5000 }).catch(() => {});
    ok(!!await A.$('.blockedp'), 'profil bloqué : plus rien n’est montré');
    await A.goto(URL0 + '#home'); await A.waitForSelector('.post');
    ok(await A.$$eval('.post .who[href="#u/priya.mumbai"]', l => l.length) === 0, 'ses publications disparaissent du fil');
    await A.goto(URL0 + '#settings'); await A.waitForSelector('.set');
    ok((await A.$$('.row.blk')).length === 1, 'elle apparaît dans Réglages → Comptes bloqués');
    await A.$eval('.row.blk [data-act=unblock]', e => e.click()); await sleep(300); // (un clic souris tomberait sur la barre d'onglets)
    ok((await A.$$('.row.blk')).length === 0, 'et peut être débloquée');
    // créer une publication
    await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
    const input = await A.$('.drop input'); await input.uploadFile(path.join(ROOT, 'img/e164.jpg'));
    await A.waitForSelector('.filters'); await click(A, '[data-act=filter][data-f=gold]');
    await A.type('#cap', 'Mon premier post sur Multichat'); await A.type('#place', 'Bruges');
    await shot(A, '11-creer');
    await A.click('[data-act=publish]'); await A.waitForSelector('.post'); await sleep(300);
    ok(await A.$eval('.post', e => e.id.startsWith('post-m')), 'ma publication arrive en tête du fil');
    await A.reload({ waitUntil: 'networkidle0' }); await A.waitForSelector('.post');
    ok(await A.$eval('.post', e => e.id.startsWith('post-m')), 'elle est toujours là après rechargement');

    /* ---------- Brouillons : ce qu'on n'a pas fini, gardé sur l'appareil ---------- */
    console.log('Brouillons');
    // le volet monte du bas de l'écran : un clic de souris trop tôt tombe hors de l'écran (on attend, puis on clique dans la page)
    const sheetClick = async (page, sel) => { await page.waitForSelector(sel, { timeout: 8000 }); await sleep(600); await page.$eval(sel, e => e.click()); };
    const dn = () => A.$$eval('.dtile', l => l.length).catch(() => 0);
    const toast0 = () => A.$$eval('.toast', l => l.map(e => e.textContent).join('|')).catch(() => '');
    await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
    ok(!await A.$('#drrow .pwl'), 'pas de brouillon : pas de rangée « Brouillons »');
    await (await A.$('.drop input')).uploadFile(path.join(ROOT, 'img/e111.jpg'));
    await A.waitForSelector('.filters'); await click(A, '[data-act=filter][data-f=gold]');
    await A.type('#cap', 'Pas finie, à reprendre'); await A.type('#place', 'Gand');
    await click(A, '[data-act=crdraft]');
    await A.waitForFunction(() => location.hash === '#drafts' && document.querySelectorAll('.dtile').length === 1, { timeout: 8000 }).catch(() => {});
    ok(await dn() === 1, '« Brouillon » : la photo est gardée, et on arrive dans la liste des brouillons');
    ok(await A.$eval('.dtile .dfoot i', e => e.textContent).catch(() => '') === 'Pas finie, à reprendre', 'chaque brouillon montre sa légende');
    ok(await A.$eval('.dtile img', e => /^data:image\//.test(e.src)).catch(() => false), 'et un aperçu de la photo');
    await shot(A, '11b-brouillons');
    await A.reload({ waitUntil: 'networkidle0' }); await A.waitForSelector('.dtile', { timeout: 8000 }).catch(() => {});
    ok(await dn() === 1, 'le brouillon est toujours là après rechargement (gardé sur l’appareil)');
    await click(A, '.dopen'); await A.waitForSelector('#cap', { timeout: 8000 });
    ok(await A.$eval('#cap', e => e.value) === 'Pas finie, à reprendre' && await A.$eval('#place', e => e.value) === 'Gand', 'reprendre : la légende et le lieu sont là');
    ok(await A.$eval('.filters .on', e => e.dataset.f).catch(() => '') === 'gold', 'et le filtre choisi');
    await A.$eval('#cap', e => { e.focus(); e.setSelectionRange(e.value.length, e.value.length); }); // sinon, on écrit au début
    await A.type('#cap', ' (suite)');
    // retour : « Garder / Supprimer / Continuer »
    await click(A, '.top [data-act=crback]'); await A.waitForSelector('.sheet [data-a=keep]');
    ok(!!await A.$('.sheet [data-a=drop]') && !!await A.$('.sheet [data-a=stay]'), 'retour depuis une publication en cours : garder, supprimer ou continuer');
    await sheetClick(A, '.sheet [data-a=stay]'); await sleep(400);
    ok(!await A.$('.sheet [data-a=keep]') && !!await A.$('#cap'), '« Continuer » : on reste sur la publication');
    await click(A, '.top [data-act=crback]'); await sheetClick(A, '.sheet [data-a=keep]');
    await A.waitForFunction(() => !location.hash.startsWith('#create'), { timeout: 8000 }).catch(() => {});
    await A.goto(URL0 + '#drafts'); await A.waitForSelector('.dtile', { timeout: 8000 });
    ok(await dn() === 1 && await A.$eval('.dtile .dfoot i', e => e.textContent) === 'Pas finie, à reprendre (suite)', '« Garder » : le même brouillon, avec la suite de la légende (pas un deuxième)');
    // départ sans rien choisir : ce qui est en cours va tout seul dans les brouillons
    await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
    ok(!!await A.$('#drrow .pwl'), 'la rangée « Brouillons » apparaît sur la page de création');
    await (await A.$('.drop input')).uploadFile(path.join(ROOT, 'img/e164.jpg'));
    await A.waitForSelector('.filters'); await A.type('#cap', 'Partie sans prévenir');
    await A.goto(URL0 + '#home'); await A.waitForSelector('.post');
    await A.goto(URL0 + '#drafts'); await A.waitForSelector('.dtile', { timeout: 8000 });
    ok(await dn() === 2, 'quitter sans publier : la photo en cours est gardée toute seule');
    // supprimer : demande confirmation
    await click(A, '.dtile .ddel'); await A.waitForSelector('.sheet [data-a=yes]');
    await sheetClick(A, '.sheet [data-a=no]'); await sleep(300);
    ok(await dn() === 2, 'supprimer : « Annuler » ne supprime rien');
    await click(A, '.dtile .ddel'); await sheetClick(A, '.sheet [data-a=yes]'); await sleep(500);
    ok(await dn() === 1, 'supprimer : confirmé, le brouillon part');
    // « Supprimer » au retour : rien n'est gardé
    await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
    await (await A.$('.drop input')).uploadFile(path.join(ROOT, 'img/e110.jpg'));
    await A.waitForSelector('.filters');
    await click(A, '.top [data-act=crback]'); await sheetClick(A, '.sheet [data-a=drop]'); await sleep(500);
    await A.goto(URL0 + '#drafts'); await A.waitForSelector('.dtile', { timeout: 8000 });
    ok(await dn() === 1, '« Supprimer » au retour : rien n’est gardé');
    // publier un brouillon repris : il quitte les brouillons et arrive dans le fil
    await click(A, '.dopen'); await A.waitForSelector('#cap');
    await A.click('[data-act=publish]'); await A.waitForSelector('.post'); await sleep(500);
    ok((await A.$eval('.post .ctext', e => e.textContent).catch(() => '')).includes('Pas finie, à reprendre (suite)'), 'publier un brouillon : il arrive en tête du fil');
    await A.goto(URL0 + '#drafts'); await A.waitForSelector('#dempty');
    ok(await dn() === 0 && await A.$eval('#dempty', e => !e.hidden), 'et il n’est plus dans les brouillons (page vide : message)');
    // une vidéo en brouillon : la vidéo elle-même est gardée (pas seulement l'aperçu), et reprise après rechargement
    await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
    await (await A.$('.drop input')).uploadFile(path.join(__dirname, 'parle.webm'));
    await A.waitForSelector('.crimg video', { timeout: 15000 });
    await A.type('#cap', 'Vidéo à finir');
    await click(A, '[data-act=crdraft]');
    await A.waitForFunction(() => location.hash === '#drafts' && document.querySelectorAll('.dtile').length === 1, { timeout: 8000 }).catch(() => {});
    ok(await A.$eval('.dtile .dkind', e => /\d+:\d\d/.test(e.textContent)).catch(() => false), 'vidéo en brouillon : sa durée est affichée');
    await A.reload({ waitUntil: 'networkidle0' }); await A.waitForSelector('.dtile', { timeout: 8000 });
    await click(A, '.dopen'); await A.waitForSelector('.crimg video', { timeout: 8000 });
    ok(await A.waitForFunction(() => { const v = document.querySelector('.crimg video'); return v && v.readyState >= 1 && v.duration > 1; }, { timeout: 15000 }).then(() => true, () => false), 'reprise après rechargement : la vidéo est là et se lit');
    ok(await A.$eval('#cap', e => e.value) === 'Vidéo à finir', 'avec sa légende');
    await click(A, '.top [data-act=crback]'); await sheetClick(A, '.sheet [data-a=drop]'); await sleep(500);
    await A.goto(URL0 + '#drafts'); await A.waitForSelector('#dempty');
    ok(await dn() === 0, 'brouillons de l’essai supprimés');

    /* ---------- Caméra à effets : photo et vidéo ---------- */
    console.log('Caméra à effets');
    await A.goto(URL0 + '#cam');
    await A.waitForSelector('#camstage canvas', { timeout: 10000 });
    await A.waitForFunction(() => { const c = document.querySelector('#camstage canvas'); return c && c.width !== 720; }, { timeout: 10000 }).catch(() => {});
    ok(await A.$eval('#camstage canvas', c => c.width !== 720), 'la caméra s’ouvre et l’image passe par les effets');
    await click(A, '[data-act=fxcolor][data-c=retro]');
    await click(A, '[data-act=camsticker]'); await click(A, '[data-act=camemoji]');
    await click(A, '[data-act=fxface][data-f=lips]');
    await A.waitForFunction(() => { const s = document.querySelector('#camstate'); return s && (s.hidden || s.dataset.st === 'failed'); }, { timeout: 90000 }).catch(() => {});
    const faceSt = await A.$eval('#camstate', s => s.hidden ? 'ready' : s.textContent);
    ok(faceSt === 'ready', 'le suivi du visage (effets réalistes : peau, rouge à lèvres, lunettes…) se charge : ' + faceSt);
    await click(A, '[data-act=fxface][data-f=blur]');
    await A.waitForFunction(() => { const s = document.querySelector('#camstate'); return s && (s.hidden || s.dataset.st === 'failed'); }, { timeout: 90000 }).catch(() => {});
    ok(await A.$eval('#camstate', s => s.hidden), 'le flou d’arrière-plan (découpage de la personne) se charge');
    await sleep(800); await shot(A, '23-camera');
    await A.click('#shutter');
    await A.waitForSelector('.camprev img', { timeout: 6000 }).catch(() => {});
    ok(!!await A.$('.camprev img'), 'touche = photo, avec aperçu');
    await shot(A, '24-camera-photo');
    await click(A, '[data-act=camuse]');
    await A.waitForSelector('#cap', { timeout: 6000 });
    await A.type('#cap', 'Photo prise avec un filtre');
    await A.click('[data-act=publish]'); await A.waitForSelector('.post'); await sleep(300);
    ok(await A.$eval('.post .cap', e => /filtre/.test(e.textContent)).catch(() => false), 'la photo à filtre est publiée');
    await A.goto(URL0 + '#cam'); await A.waitForSelector('#shutter');
    await A.waitForFunction(() => { const c = document.querySelector('#camstage canvas'); return c && c.width !== 720; }, { timeout: 10000 }).catch(() => {});
    const sb = await (await A.$('#shutter')).boundingBox();
    await A.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await A.mouse.down();
    await sleep(600); await A.evaluate(() => window.__speak('Coucou tout le monde je suis à Paris'));
    await sleep(800);
    ok(await A.$eval('#shutter', e => e.classList.contains('rec')), 'maintenir = on filme');
    await A.mouse.up();
    await A.waitForSelector('.camprev video', { timeout: 8000 }).catch(() => {});
    ok(!!await A.$('.camprev video'), 'aperçu de la vidéo filmée');
    await click(A, '[data-act=camuse]');
    await A.waitForSelector('#cap', { timeout: 8000 });
    ok(await A.$$eval('#said2 .saidl li', l => l.length).catch(() => 0) === 1, 'ce que je dis en filmant est écrit (pour être traduit à l’oral)');
    // « L'écrire » : je corrige et je complète ce que je dis dans la vidéo
    await click(A, '[data-act=saidwrite]'); await A.waitForSelector('#saidtx'); await sleep(400);
    ok(/Paris/.test(await A.$eval('#saidtx', e => e.value)), 'ce qui a été entendu est proposé, à corriger');
    await A.$eval('#saidtx', e => { e.value = ''; });
    await A.type('#saidtx', 'Coucou tout le monde. Je suis à Paris et il fait beau !');
    await click(A, '.sheet [data-a=ok]'); await sleep(400);
    ok(await A.$$eval('#said2 .saidl li', l => l.length) === 2, '« L’écrire » : deux phrases, placées dans la vidéo');
    await A.type('#cap', 'Ma première vidéo');
    await A.click('[data-act=publish]'); await A.waitForSelector('.post'); await sleep(600);
    ok(await A.$eval('.post', e => !!e.querySelector('video')), 'la vidéo est publiée dans le fil');
    ok(await A.$eval('.post', e => !!e.querySelector('.talkb')), 'et elle a son bouton de voix / sous-titres');
    await A.reload({ waitUntil: 'networkidle0' }); await A.waitForSelector('.post'); await sleep(800);
    ok(await A.$eval('.post', e => { const v = e.querySelector('video'); return !!v && v.readyState >= 1; }), 'elle se lit encore après rechargement');

    /* ---------- Vidéo de la galerie : l'appli écrit seule ce que je dis (Whisper, sur l'appareil) ---------- */
    // tests/parle.webm et parle.mp4 : une voix française (« Bonjour à tous ! Je suis à Paris… restaurant… »)
    console.log('Vidéo qui parle, écrite toute seule');
    await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
    await (await A.$('.drop input')).uploadFile(path.join(__dirname, 'parle.webm'));
    await A.waitForSelector('#said2 [data-act=autogo]', { timeout: 10000 }).catch(() => {});
    ok(!!await A.$('#said2 [data-act=autogo]'), 'la première fois, l’appli propose d’écrire toute seule ce que je dis');
    await click(A, '#said2 [data-act=autogo]');
    await A.waitForSelector('#said2 .saidlive.auto', { timeout: 5000 }).catch(() => {});
    ok(!!await A.$('#said2 .saidlive.auto'), 'elle écrit, en montrant où elle en est');
    let ta = Date.now();
    await A.waitForSelector('#said2 .saidl li', { timeout: 300000 }).catch(() => {});
    const auto1 = await A.$$eval('#said2 .saidl li span', l => l.map(e => e.textContent)).catch(() => []);
    ok(auto1.length >= 2 && /Paris/.test(auto1.join(' ')) && /restaurant/.test(auto1.join(' ')), `ce que dit la vidéo est écrit tout seul (${Math.round((Date.now() - ta) / 1000)} s, outil téléchargé) : « ${auto1.join(' / ')} »`);
    await shot(A, '25b-video-ecrite');
    await A.type('#cap', 'Vidéo de ma galerie');
    await A.click('[data-act=publish]'); await A.waitForSelector('.post'); await sleep(600);
    ok(await A.evaluate(() => localStorage.getItem('mc.stt')) === '1', 'l’outil est gardé : la prochaine fois, c’est automatique');
    // la fois suivante : tout seul ; et si je publie avant la fin, la vidéo attend ce que je dis
    await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
    await (await A.$('.drop input')).uploadFile(path.join(__dirname, 'parle.mp4'));
    await A.waitForSelector('#said2 .saidlive.auto', { timeout: 8000 }).catch(() => {});
    ok(!!await A.$('#said2 .saidlive.auto'), 'deuxième vidéo (mp4, comme sur iPhone) : écrite toute seule, sans rien demander');
    await A.type('#cap', 'Encore une vidéo');
    ta = Date.now();
    await A.click('[data-act=publish]');
    await A.waitForFunction(() => location.hash === '#home' && document.querySelector('.post'), { timeout: 120000 }).catch(() => {});
    await sleep(600);
    const last = await A.evaluate(async () => { const e = document.querySelector('.post'); return { cap: e?.querySelector('.cap')?.textContent || '', talk: !!e?.querySelector('.talkb') }; });
    ok(/Encore/.test(last.cap) && last.talk, `publiée avant la fin : elle attend (${Math.round((Date.now() - ta) / 1000)} s) puis part avec ce que je dis`);
    await A.goto(URL0 + '#cam/jake.nyc'); await A.waitForSelector('#shutter');
    await A.waitForFunction(() => { const c = document.querySelector('#camstage canvas'); return c && c.width !== 720; }, { timeout: 10000 }).catch(() => {});
    const nImg = await A.evaluate(() => JSON.parse(localStorage.getItem('un.v1')).threads['jake.nyc'].filter(m => m.kind === 'img').length);
    await A.click('#shutter'); await click(A, '[data-act=camuse]');
    await A.waitForSelector('.dms', { timeout: 6000 }); await sleep(600);
    ok(await A.evaluate(() => JSON.parse(localStorage.getItem('un.v1')).threads['jake.nyc'].filter(m => m.kind === 'img').length) === nImg + 1, 'photo à filtre envoyée directement à Jake');

    /* ---------- Direct : démo avec Jake ---------- */
    console.log('Direct : démo seul avec Jake');
    await A.goto(URL0 + '#live'); await A.waitForSelector('.rooms'); await sleep(2500); await shot(A, '12-direct');
    ok(await A.$eval('#net', e => e.classList.contains('on')), 'connecté au serveur du direct');
    await A.goto(URL0 + '#demo/jake.nyc'); await A.waitForSelector('[data-act=enter]'); await shot(A, '13-avant-salon');
    await A.click('[data-act=enter]');
    await A.waitForFunction(() => [...document.querySelectorAll('.bub:not(.mine) p:not(.orig)')].some(p => !p.classList.contains('pending')), { timeout: 15000 });
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 10000 }).catch(() => {});
    const spokenA = await A.evaluate(() => window.__spoken);
    ok(spokenA.length > 0 && /[a-zé]/i.test(spokenA[0].text) && /^fr/i.test(spokenA[0].lang), 'Jake parle anglais, on l’entend en français : « ' + (spokenA[0]?.text || '') + ' »');
    await sleep(500);
    await A.evaluate(() => window.__speak('Salut Jake, moi je suis à Paris et il fait beau'));
    await A.waitForFunction(() => document.querySelector('.bub.mine .heard'), { timeout: 10000 }).catch(() => {});
    ok(/Paris/i.test(await A.$eval('.bub.mine .heard', e => e.textContent).catch(() => '')), 'ma voix devient du texte, traduit en anglais pour Jake');
    await A.waitForFunction(() => document.querySelectorAll('.bub:not(.mine)').length >= 2, { timeout: 12000 }).catch(() => {});
    ok((await A.$$('.bub:not(.mine)')).length >= 2, 'Jake répond à voix haute');
    await sleep(1200); await shot(A, '14-salon-demo');

    /* ---------- Deux vraies personnes, deux navigateurs ---------- */
    console.log('Deux personnes : français <-> anglais, via le serveur réel');
    const code = 'e2e' + Math.random().toString(36).slice(2, 8);
    await A.goto(URL0 + '#room/' + code); await click(A, '[data-act=enter]'); await A.waitForSelector('#wait');
    const B = await newPage(browser, ['en-US', 'en'], 'B');
    await B.goto(URL0 + '#room/' + code, { waitUntil: 'networkidle0' });
    await B.waitForSelector('.ob2 .invite'); await shot(B, '15-invite');
    ok(true, 'la personne invitée voit « on t’attend dans un salon »');
    await onboard(B, 'Jake', 'en-US', 'english');
    await B.waitForSelector('[data-act=enter]');
    await B.waitForFunction(() => document.querySelector('#pjwho .who'), { timeout: 15000 }).catch(() => {});
    ok(!!await B.$('#pjwho .who'), 'avant d’entrer, Jake voit qui est déjà dans le salon');
    await B.click('[data-act=enter]');
    await A.waitForFunction(() => document.querySelectorAll('#people .pp').length === 2, { timeout: 15000 });
    await B.waitForFunction(() => document.querySelectorAll('#people .pp').length === 2, { timeout: 15000 });
    ok(true, 'les deux se voient dans le salon');
    await A.evaluate(() => { window.__spoken = []; });
    await B.evaluate(() => { window.__spoken = []; });
    await A.evaluate(() => window.__speak('Bonjour Jake, est-ce que tu m’entends bien ?'));
    await B.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const heardB = await B.evaluate(() => window.__spoken);
    ok(heardB.length > 0 && /hear|Jake/i.test(heardB[0].text) && /^en/i.test(heardB[0].lang), 'Benjamin parle français, Jake l’entend en anglais : « ' + (heardB[0]?.text || '') + ' »');
    ok(await B.$eval('.bub:not(.mine) .orig', e => /entends/.test(e.textContent)).catch(() => false), 'Jake voit aussi l’original en français');
    await sleep(800);
    await B.evaluate(() => window.__speak('Yes I can hear you perfectly, this is amazing'));
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const heardA = await A.evaluate(() => window.__spoken);
    ok(heardA.length > 0 && /^fr/i.test(heardA[0].lang) && /entend|incroyable|parfaitement/i.test(heardA[0].text), 'Jake parle anglais, Benjamin l’entend en français : « ' + (heardA[0]?.text || '') + ' »');
    // vitesse : le navigateur ne dit jamais « fin de phrase », Multichat envoie quand même après une courte pause
    await sleep(800);
    await A.evaluate(() => { window.__spoken = []; });
    await B.evaluate(() => { window.__spoken = []; });
    await A.evaluate(() => window.__speakStall("ce soir j'ai la flemme de cuisiner"));
    await B.waitForFunction(() => window.__spoken.length > 0, { timeout: 10000 }).catch(() => {});
    const fast = await B.evaluate(() => window.__spoken[0]);
    const t0 = await A.evaluate(() => window.__lastInterimAt);
    const delay = fast ? fast.at - t0 : 99999;
    ok(fast && delay < 2500, `phrase envoyée sans attendre le navigateur : Jake l'entend ${(delay / 1000).toFixed(2)} s après le dernier mot`);
    ok(fast && /(don't|do not) (really )?(want|feel like)|not in the mood|lazy/i.test(fast.text), 'l’expression « j’ai la flemme » est bien traduite : « ' + (fast?.text || '') + ' »');
    await sleep(1500);
    ok(await A.evaluate(() => [...document.querySelectorAll('.bub.mine p')].filter(p => /flemme/.test(p.textContent)).length) === 1, 'la phrase n’est envoyée qu’une fois');
    ok(await A.evaluate(() => [...document.querySelectorAll('.bub.mine p')].some(p => /^Ce soir j'ai la flemme de cuisiner\.$/.test(p.textContent))), 'majuscule et point ajoutés à la phrase dite');
    // instantané : pendant que Benjamin parle encore, Jake lit déjà la traduction de ce qu'il dit
    await sleep(800);
    const longue = 'demain matin je vais courir au bord de la mer avec mon frère et ensuite nous irons manger des croissants';
    const avant = await A.evaluate(() => (document.querySelector('#mstate')?.textContent || '∅') + ' | démarrages ' + window.__srStarts + ' | en cours ' + (window.__srAll || []).filter(r => !r.__ended).length);
    const vu = []; const t0v = Date.now();
    const veille = setInterval(async () => { try { vu.push(((Date.now() - t0v) / 1000).toFixed(1) + 's A[' + await A.evaluate(() => (document.querySelector('#caps')?.innerText || '').replace(/\s+/g, ' ')) + '] B[' + await B.evaluate(() => (document.querySelector('#caps')?.innerText || '').replace(/\s+/g, ' ')) + ']'); } catch { /* rien */ } }, 500);
    // (comme un vrai navigateur : la phrase restée en suspens finit par arriver « finie », la suivante a son propre numéro)
    const said = A.evaluate(t => (async () => { const sr0 = window.__sr, d0 = sr0.__done ||= [], f = [{ transcript: "ce soir j'ai la flemme de cuisiner" }]; f.isFinal = true; d0.push(f); sr0.onresult({ resultIndex: d0.length - 1, results: [...d0] }); const w = t.split(' '); for (let i = 1; i <= w.length; i++) { window.__lastInterimAt = Date.now(); const sr = window.__sr, done = sr.__done ||= [], r = [{ transcript: w.slice(0, i).join(' ') }]; r.isFinal = false; sr.onresult({ resultIndex: done.length, results: [...done, r] }); await new Promise(r => setTimeout(r, 230)); } })(), longue);
    let live = ''; // (relu toutes les 0,15 s : l'attente de puppeteer rate parfois ce changement quand plusieurs navigateurs tournent)
    for (const end = Date.now() + 9000; !live && Date.now() < end; await sleep(150)) live = await B.evaluate(() => { const e = document.querySelector('#caps .cap.live .ltr'); return e && /(tomorrow|morning|run|sea|beach|brother)/i.test(e.textContent) ? e.textContent : ''; }).catch(() => '');
    const stillTalking = await A.evaluate(() => Date.now() - window.__lastInterimAt < 400);
    ok(!!live && stillTalking, `pendant qu’il parle encore, Jake lit déjà en anglais : « ${live} »`);
    clearInterval(veille);
    if (!live || !stillTalking) console.log('  (diagnostic) avant : ' + avant + ' | après : ' + await A.evaluate(() => (document.querySelector('#mstate')?.textContent || '∅') + ' | démarrages ' + window.__srStarts) + ' — ' + vu.join(' / '));
    if (!live || !stillTalking) console.log('  (diagnostic) Jake voit : ' + await B.evaluate(() => (document.querySelector('#caps')?.innerText || '∅').replace(/\s+/g, ' ') + ' | caché : ' + document.hidden) + ' — Benjamin : ' + await A.evaluate(() => (document.querySelector('#caps')?.innerText || '∅').replace(/\s+/g, ' ') + ' | caché : ' + document.hidden + ' | dernier mot il y a ' + (Date.now() - window.__lastInterimAt) + ' ms'));
    await said; await sleep(2500);
    // écrit au clavier
    await click(B, '[data-act=kbd]'); await B.type('.kbdf input', 'Where are you from?', { delay: 70 });
    // pendant qu'il tape (avant d'envoyer), Benjamin lit déjà la phrase en français
    const typedLive = await A.waitForFunction(() => [...document.querySelectorAll('#caps .cap.live')].some(c => /où/i.test(c.querySelector('.ltr')?.textContent || '') && /écrit/.test(c.textContent)), { timeout: 10000, polling: 150 }).then(() => true, () => false);
    ok(typedLive, 'pendant que Jake tape, Benjamin lit déjà sa phrase en français (« écrit… »)');
    await B.keyboard.press('Enter');
    await A.waitForFunction(() => [...document.querySelectorAll('.bub:not(.mine) p')].some(p => /où|d'où|d’où/i.test(p.textContent)), { timeout: 15000 }).catch(() => {});
    ok(await A.evaluate(() => [...document.querySelectorAll('.bub:not(.mine) p')].some(p => /où/i.test(p.textContent))), 'un message écrit est traduit aussi');
    ok(await A.waitForFunction(() => !document.querySelector('#caps .cap'), { timeout: 5000 }).then(() => true, () => false), 'une fois envoyé, l’aperçu en cours disparaît');
    // coupure de connexion : la phrase est gardée (« en attente du réseau »), puis arrive toute seule au retour
    await A.evaluate(() => { window.__wsBlock = true; window.__wsAll.forEach(w => { try { w.close(); } catch { /* rien */ } }); });
    ok(!!await untilP(A, () => document.querySelector('#rnet') && !document.querySelector('#rnet').hidden, 10000), 'connexion coupée : le salon le dit');
    await A.evaluate(() => window.__speak('On se retrouve devant la gare à huit heures'));
    ok(!!await untilP(A, () => document.querySelector('.bub.mine .pend'), 8000), 'ma phrase est marquée « en attente du réseau »');
    await sleep(3000); await A.evaluate(() => { window.__wsBlock = false; });
    const retour = await untilP(B, () => [...document.querySelectorAll('.bub:not(.mine) p')].some(p => /station|eight|8/i.test(p.textContent)), 45000);
    ok(!!retour, 'la connexion revient : Jake reçoit la phrase gardée, traduite en anglais');
    ok(!!await untilP(A, () => !document.querySelector('.bub.mine .pend'), 10000), 'et la marque « en attente » disparaît chez Benjamin');
    await sleep(800); await shot(A, '16-salon-A'); await shot(B, '17-salon-B');
    // départ
    await B.click('[data-act=back]');
    await A.waitForFunction(() => document.querySelectorAll('#people .pp').length === 1, { timeout: 10000 }).catch(() => {});
    ok((await A.$$('#people .pp')).length === 1, 'quand Jake quitte, il disparaît du salon');

    /* ---------- Appuyer pour parler ---------- */
    console.log('Appuyer pour parler');
    await A.evaluate(() => { window.__spoken = []; });
    await click(A, '[data-act=mode][data-v=ptt]');
    await A.waitForSelector('#mic');
    const box = await (await A.$('#mic')).boundingBox();
    await A.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await A.mouse.down();
    await sleep(150);
    ok(await A.$eval('#mic', e => e.classList.contains('on')), 'le micro s’allume tant qu’on appuie');
    await A.evaluate(() => window.__speak('Je reste appuyé pendant que je parle'));
    await A.mouse.up(); await sleep(400);
    ok(await A.$eval('#mic', e => e.classList.contains('off')), 'il se coupe quand on relâche');
    ok(await A.evaluate(() => [...document.querySelectorAll('.bub.mine p')].some(p => /appuyé/.test(p.textContent))), 'la phrase dite en appuyant est envoyée');
    await click(A, '[data-act=mode][data-v=hands]');

    /* ---------- Espace partagé : ce que Benjamin publie, Jake le voit ---------- */
    console.log('Publications partagées entre les deux comptes');
    await B.goto(URL0 + '#home'); await B.waitForSelector('.post');
    await B.waitForFunction(() => document.querySelectorAll('.post .who[href="#u/benjamin"]').length >= 3, { timeout: 25000 }).catch(() => {});
    const shared = await B.$$eval('.post', l => l.filter(e => e.querySelector('.who[href="#u/benjamin"]')).map(e => ({ id: e.id, vid: !!e.querySelector('video, .vwait') })));
    ok(shared.length >= 3, `Jake voit les 3 publications de Benjamin dans son fil (${shared.length})`);
    const pid = shared.filter(x => !x.vid).pop()?.id || 'post-none', vpid = shared.find(x => x.vid)?.id || 'post-none';
    await B.$eval('#' + pid, e => e.scrollIntoView({ block: 'center' })).catch(() => {}); // une photo se charge en arrivant à l'écran
    const sharp = await B.waitForFunction(id => { const i = document.querySelector('#' + id + ' .pimg img'); return i && i.src.startsWith('blob:') && !i.classList.contains('netph') && i.naturalWidth > 100; }, { timeout: 25000 }, pid).then(() => true, () => false);
    ok(sharp, 'la photo arrive en entier chez Jake (rassemblée morceau par morceau)');
    await B.$eval('#' + vpid, e => e.scrollIntoView({ block: 'center' })).catch(() => {});
    ok(await B.waitForFunction(id => { const v = document.querySelector('#' + id + ' video'); return v && v.src.startsWith('blob:') && v.readyState >= 1; }, { timeout: 25000 }, vpid).then(() => true, () => false), 'la vidéo aussi, et elle se lit');
    // ce que Benjamin dit dans sa vidéo, Jake l'écoute en anglais
    ok(await B.$eval('#' + vpid + ' .talkb', () => true).catch(() => false), 'la vidéo de Benjamin a son bouton « Écouter en anglais » chez Jake');
    await B.evaluate(() => { window.__spoken = []; });
    await B.$eval('#' + vpid + ' .talkb', e => e.click()).catch(() => {});
    await B.waitForFunction(() => window.__spoken.length >= 2, { timeout: 20000 }).catch(() => {});
    const vt = await B.evaluate(() => window.__spoken.map(x => x.lang + ' ' + x.text));
    ok(vt.length >= 2 && vt.every(x => /^en/i.test(x)) && /Paris/.test(vt.join(' ')), 'la vidéo de Benjamin se dit en anglais : « ' + vt.join(' / ') + ' »');
    await B.$eval('#' + vpid + ' .talkb', e => e.click()).catch(() => {});
    await B.$eval('#' + pid + ' [data-act=like]', e => e.click());
    await B.goto(URL0 + '#u/benjamin'); await B.waitForSelector('.prof');
    ok((await B.$$('.grid.pg a')).length >= 3, 'le profil de Benjamin montre ses publications');
    await B.goto(URL0 + '#post/' + pid.slice(5)); await B.waitForSelector('.pcf input');
    await B.type('.pcf input', 'Great photo, I love Bruges!'); await B.keyboard.press('Enter'); await sleep(300);
    await A.goto(URL0 + '#home'); await A.waitForSelector('#' + pid);
    ok(await A.waitForFunction(id => document.querySelector('#' + id + ' [data-act=like] .likes')?.textContent === '1', { timeout: 15000 }, pid).then(() => true, () => false), 'Benjamin voit le « j’aime » de Jake');
    await A.goto(URL0 + '#post/' + pid.slice(5)); await A.waitForSelector('#pcms');
    ok(await A.waitForFunction(() => !!document.querySelector('#pcms .cm a[href="#u/jake"]'), { timeout: 15000 }).then(() => true, () => false), 'et son commentaire, sous la photo');
    await A.waitForFunction(() => !document.querySelector('#pcms .pending'), { timeout: 10000 }).catch(() => {});
    ok(/Bruges/.test(await A.$eval('#pcms .cm:last-child', e => e.textContent).catch(() => '')), 'commentaire traduit en français : « ' + await A.$eval('#pcms .cm:last-child p', e => e.textContent).catch(() => '') + ' »');
    await shot(A, '17b-partage');
    await B.goto(URL0 + '#home'); await B.waitForSelector('#' + pid);
    await A.$eval('#' + pid + ' [data-act=postmenu]', e => e.click());
    await A.waitForSelector('.sheet-wrap.in [data-a=del]', { timeout: 8000 }); await sleep(450); // v62 : le menu (épingler, effacer)
    await A.$eval('.sheet-wrap.in [data-a=del]', e => e.click()); await sleep(500);
    await A.waitForSelector('.sheet-wrap.in [data-a=yes]', { timeout: 8000 }); await sleep(450);
    await A.$eval('.sheet-wrap.in [data-a=yes]', e => e.click());
    ok(await B.waitForFunction(id => !document.querySelector('#' + id), { timeout: 15000 }, pid).then(() => true, () => false), 'Benjamin l’efface : elle disparaît aussi chez Jake');

    /* ---------- Vidéo trop lourde de la galerie : allégée sur l'appareil, puis partagée ---------- */
    const heavy = heavyVideo();
    if (!heavy) console.log('  (ffmpeg absent : pas d’essai de vidéo lourde)');
    else {
      console.log('Vidéo lourde de la galerie');
      await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
      await (await A.$('.drop input')).uploadFile(heavy.file);
      await A.waitForSelector('.sheet-wrap.in .svbar', { timeout: 8000 }).catch(() => {});
      ok(!!await A.$('.sheet-wrap.in .svbar'), `trop lourde pour être partagée (${heavy.mo} Mo) : l’appli l’allège, avec une barre qui avance`);
      await sleep(3000); await shot(A, '17c-video-allegee');
      const p1 = await A.$eval('.svbar', e => +e.getAttribute('aria-valuenow')).catch(() => 0);
      ok(p1 > 5 && p1 < 100, `la barre avance (${p1} %)`);
      // en temps réel : ~10 s seule ; bien plus quand les deux navigateurs du test travaillent en même temps (appels, transcription)
      await A.waitForFunction(() => !document.querySelector('.sheet-wrap .svbar') && document.querySelector('#cap'), { timeout: 150000 }).catch(async () => console.log('    allègement encore en cours :', await A.$eval('.svbar', e => e.getAttribute('aria-valuenow') + ' %').catch(() => '?')));
      await A.type('#cap', 'Vidéo lourde');
      await A.click('[data-act=publish]');
      await A.waitForFunction(() => location.hash === '#home' && [...document.querySelectorAll('.post')].some(e => /lourde/.test(e.textContent)), { timeout: 120000 }).catch(() => {});
      const hid = await A.evaluate(() => [...document.querySelectorAll('.post')].find(e => /lourde/.test(e.textContent))?.id || 'post-none');
      await B.goto(URL0 + '#home');
      await B.waitForSelector('#' + hid, { timeout: 25000 }).catch(() => {});
      await B.$eval('#' + hid, e => e.scrollIntoView({ block: 'center' })).catch(() => {});
      const got = await B.waitForFunction(id => { const v = document.querySelector('#' + id + ' video'); return v && v.src.startsWith('blob:') && v.readyState >= 1 && v.videoWidth > 0; }, { timeout: 40000 }, hid).then(() => true, () => false);
      ok(got, 'Jake la reçoit, et elle se lit');
      const vb = await B.$eval('#' + hid + ' video', v => ({ w: v.videoWidth, h: v.videoHeight, d: Math.round(v.duration) })).catch(() => ({}));
      ok(vb.h > vb.w && vb.h <= 1280, `toujours en hauteur, plus petite (${vb.w}×${vb.h})`);
      await B.evaluate(() => window.scrollTo(0, 0)); await sleep(400); // la barre du haut revient
    }

    /* ---------- Messages privés entre les deux vrais comptes ---------- */
    console.log('Messages privés entre vrais comptes (chiffrés, traduits)');
    await A.goto(URL0 + '#u/jake'); await A.waitForSelector('.prof');
    await A.waitForSelector('.prof a[href="#chat/jake"]', { timeout: 15000 }).catch(() => {});
    ok(!!await A.$('.prof a[href="#chat/jake"]'), 'profil de Jake : bouton « Message »');
    await A.$eval('.prof a[href="#chat/jake"]', e => e.click()).catch(() => {});
    if (!await A.waitForSelector('form[data-form=dm]', { timeout: 10000 }).then(() => true, () => false)) {
      console.log('  (diagnostic) ' + await A.evaluate(() => location.hash + ' | ' + (document.querySelector('#main')?.innerText || '').slice(0, 300).replace(/\s+/g, ' ')));
      await A.evaluate(() => { location.hash = '#chat/jake'; }); await A.waitForSelector('form[data-form=dm]', { timeout: 10000 });
    }
    ok(!!await A.$('.dmlock') && !await A.$('a[href="#vcall/jake"]'), 'conversation chiffrée, sans les appels de démo');
    await A.type('form[data-form=dm] input[name=m]', 'Salut Jake, tu as bien reçu ma vidéo ?'); await A.keyboard.press('Enter');
    ok(await A.waitForFunction(() => document.querySelector('.dm.me') && !document.querySelector('.dm.me .pend'), { timeout: 15000 }).then(() => true, () => false), 'message envoyé (plus « en attente du réseau »)');
    await B.goto(URL0 + '#home'); await B.waitForSelector('.post');
    ok(await B.waitForFunction(() => document.querySelector('a[href="#msgs"] .badge')?.textContent === '1', { timeout: 20000 }).then(() => true, () => false), 'Jake voit une pastille « 1 » sur les messages');
    await click(B, 'a[href="#msgs"]');
    await B.waitForSelector('.row.thread[href="#chat/benjamin"]', { timeout: 8000 }).catch(() => {});
    ok(!!await B.$('.row.thread.unread[href="#chat/benjamin"]'), 'la conversation avec Benjamin est là, non lue');
    await click(B, '.row.thread[href="#chat/benjamin"]');
    await B.waitForFunction(() => document.querySelector('.dm.them p') && !document.querySelector('.dm.them .pending'), { timeout: 15000 }).catch(() => {});
    const dmB = await B.$eval('.dm.them p', e => e.textContent).catch(() => '');
    ok(/video/i.test(dmB) && !/reçu/.test(dmB), 'Jake lit le message en anglais : « ' + dmB + ' »');
    ok(!await B.$('a[href="#msgs"] .badge'), 'la pastille disparaît une fois lu');
    await B.type('form[data-form=dm] input[name=m]', 'Yes I loved it, see you soon!', { delay: 40 });
    ok(await A.waitForFunction(() => document.querySelector('#typing')?.hidden === false, { timeout: 10000, polling: 150 }).then(() => true, () => false), 'Benjamin voit « … » pendant que Jake écrit');
    await shot(A, '17b-ecrit');
    await B.keyboard.press('Enter');
    await A.waitForFunction(() => document.querySelector('.dm.them p') && !document.querySelector('.dm.them .pending'), { timeout: 20000 }).catch(() => {});
    const dmA = await A.$eval('.dm.them p', e => e.textContent).catch(() => '');
    ok(dmA && !/loved/i.test(dmA), 'Benjamin reçoit la réponse en français : « ' + dmA + ' »');
    ok(await A.evaluate(() => document.querySelector('#typing')?.hidden !== false), 'les « … » disparaissent quand le message arrive');
    await shot(B, '17c-messages');

    /* ---------- Stories : Benjamin en publie une, Jake la voit, la lit en anglais, y répond ---------- */
    console.log('Stories entre vrais comptes');
    // une story ordinaire ne s'ouvre que chez les abonnés : Jake s'abonne d'abord
    await B.bringToFront(); await B.goto(URL0 + '#u/benjamin'); await click(B, '.pbtns [data-act=follow]');
    await A.bringToFront(); await A.goto(URL0 + '#me');
    ok(await A.waitForFunction(() => document.querySelectorAll('.prof .stats b')[1]?.textContent === '1', { timeout: 30000, polling: 500 }).then(() => true, () => false)
      || (await A.goto(URL0 + '#home'), await A.goto(URL0 + '#me'), await A.waitForFunction(() => document.querySelectorAll('.prof .stats b')[1]?.textContent === '1', { timeout: 15000 }).then(() => true, () => false)), 'Jake s’abonne à Benjamin : Benjamin a 1 abonné');
    // chercher un abonné dans les messages : Jake, qui vient de s'abonner, se retrouve et on lui écrit
    await A.goto(URL0 + '#msgs'); await A.waitForSelector('#msq');
    await A.click('#msq');
    ok(!!await untilP(A, () => document.querySelector('#mres a.row[href="#chat/jake"]'), 15000), 'Messages : en ouvrant la recherche, mes abonnés sont proposés (Jake)');
    await A.type('#msq', 'jak');
    ok(!!await untilP(A, () => document.querySelector('#mres a.row[href="#chat/jake"]') && document.querySelector('#mlist').hidden, 8000), 'taper « jak » retrouve Jake parmi les abonnés');
    await shot(A, '17i-recherche-abonne');
    await A.type('#msq', 'zzz'); await sleep(300);
    ok(!await A.$('#mres a.row[href="#chat/jake"]') && /Aucun résultat/.test(await A.$eval('#mres', e => e.textContent)), 'un nom qui n’existe pas : « Aucun résultat »');
    await A.$eval('#msq', e => { e.value = 'jak'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await A.$eval('#mres a.row[href="#chat/jake"]', e => e.click());
    ok(!!await A.waitForSelector('form[data-form=dm]', { timeout: 8000 }).catch(() => null), 'toucher son nom ouvre la conversation avec lui');
    await A.goto(URL0 + '#home'); await A.waitForSelector('.st.mine');
    await A.click('.st.mine'); await A.waitForSelector('.sheet-wrap.in input[data-pick=story]');
    await (await A.$('.sheet-wrap.in input[data-pick=story]')).uploadFile(path.join(ROOT, 'img/e164.jpg'));
    await A.waitForSelector('.stc.in #stctx', { timeout: 8000 });
    await A.type('#stctx', 'Une belle journée à la montagne avec mes amis');
    await A.click('.stc [data-sc=go]');
    ok(await A.waitForSelector('.st.mine.has', { timeout: 8000 }).then(() => true, () => false), 'Benjamin publie une story (photo + texte)');
    await B.bringToFront(); await B.goto(URL0 + '#home');
    ok(await B.waitForSelector('.st.real[data-g="benjamin"]', { timeout: 30000 }).then(() => true, () => false), 'Jake voit sa story arriver dans sa barre');
    await B.click('.st.real[data-g="benjamin"]');
    await B.waitForFunction(() => { const e = document.querySelector('.story .stext'); return document.querySelector('.story .smedia img') && e && !e.classList.contains('pending') && /day|mountain/i.test(e.textContent); }, { timeout: 30000 }).catch(() => {});
    const stx = await B.$eval('.story .stext', e => e.textContent).catch(() => '');
    ok(/mountain|day/i.test(stx) && !!await B.$('.story .smedia img'), 'Jake la voit en entier, texte en anglais : « ' + stx + ' »');
    await sleep(500); await shot(B, '17d-story');
    await B.click('.story .sreply input'); await B.type('.story .sreply input', 'Wow, beautiful!'); await B.keyboard.press('Enter'); await sleep(800);
    await B.keyboard.press('Escape'); await B.waitForFunction(() => !document.querySelector('.story'), { timeout: 5000 }).catch(() => {});
    ok(await B.$eval('.st[data-g="benjamin"]', e => e.classList.contains('seen')).catch(() => false), 'une fois vue, sa bulle passe en « vue »');
    await A.bringToFront();
    ok(await A.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('un.v1')).threads).flat().some(m => !m.me && m.re), { timeout: 25000 }).then(() => true, () => false), 'Benjamin reçoit la réponse dans ses messages, avec l’image de sa story');
    await A.goto(URL0 + '#home'); await A.waitForSelector('.st.mine.has .stv'); await A.click('.st.mine.has .stv');
    ok(await A.waitForFunction(() => /1/.test(document.querySelector('.story .sviews')?.textContent || ''), { timeout: 15000 }).then(() => true, () => false), 'Benjamin voit « Vu par 1 »');
    await sleep(600);
    await A.click('.story [data-sx=del]'); await A.waitForSelector('.sheet-wrap.in [data-a=yes]'); await sleep(300);
    await A.$eval('.sheet-wrap.in [data-a=yes]', e => e.click()); await sleep(800);
    ok(!await A.$('.st.mine.has'), 'il l’efface');
    await B.bringToFront();
    let gone = await B.waitForFunction(() => !document.querySelector('.st.real[data-g="benjamin"]'), { timeout: 15000 }).then(() => true, () => false);
    if (!gone) { await B.goto(URL0 + '#explore'); await B.goto(URL0 + '#home'); await sleep(800); gone = !await B.$('.st.real[data-g="benjamin"]'); }
    ok(gone, 'elle disparaît aussi chez Jake');

    /* ---------- « Vu », corriger, effacer, appeler, groupe (vrais comptes) ---------- */
    console.log('Vu, corriger, effacer, appeler, groupe');
    const until = async (pg, fn, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const v = await pg.evaluate(fn).catch(() => null); if (v) return v; } return null; };
    const longPress = async (pg, sel) => { const r = await pg.$$eval(sel, l => { const e = l[l.length - 1]; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }); await pg.mouse.move(r.x, r.y); await pg.mouse.down(); await sleep(700); await pg.mouse.up(); await sleep(400); };
    await A.goto(URL0 + '#chat/jake'); await A.waitForSelector('form[data-form=dm]');
    await A.type('form[data-form=dm] input[name=m]', 'On se voit demain au marché ?'); await A.keyboard.press('Enter');
    await until(A, () => document.querySelector('#dmseen') && !document.querySelector('.dm.me .pend'));
    await B.goto(URL0 + '#chat/benjamin');
    ok(!!await until(A, () => /Vu/.test(document.querySelector('#dmseen')?.textContent || ''), 20000), 'Jake ouvre la conversation : Benjamin voit « Vu »');
    await longPress(A, '.dm.me[data-i]');
    ok(!!await A.$('.sheet-wrap.in .mmi[data-a=edit]'), 'appui long sur mon message : copier, modifier, supprimer');
    await A.$eval('.sheet-wrap.in .mmi[data-a=edit]', e => e.click()); await A.waitForSelector('.sheet-wrap.in textarea'); await sleep(400);
    await A.$eval('.sheet-wrap.in textarea', e => { e.value = 'On se voit demain à la plage ?'; });
    await A.$eval('.sheet-wrap.in .edf .btn', e => e.click());
    const edB = await until(B, () => { const d = [...document.querySelectorAll('.dm.them')].find(x => x.querySelector('.edited')); const p = d?.querySelector('p span'); return p && !p.classList.contains('pending') && p.textContent; }, 20000);
    ok(/beach/i.test(edB || ''), 'message corrigé, chez Jake aussi (en anglais) : « ' + edB + ' »');
    await longPress(B, '.dm.them[data-i]');
    await B.$eval('.sheet-wrap.in .mmi[data-a=learn]', e => e.click()).catch(() => {});
    await B.waitForSelector('.sheet-wrap.in .wchip[data-w="plage"]', { timeout: 5000 }).catch(() => {});
    await B.$eval('.sheet-wrap.in .wchip[data-w="plage"]', e => e.click()).catch(() => {});
    const wt = await until(B, () => { const e = document.querySelector('#wdet .wt'); return e && !e.classList.contains('pending') && e.textContent; }, 10000);
    ok(/beach/i.test(wt || ''), 'Jake apprend les mots : « plage » → « ' + wt + ' »');
    await B.keyboard.press('Escape'); await sleep(300);
    await longPress(A, '.dm.me[data-i]');
    await A.$eval('.sheet-wrap.in .mmi[data-a=del]', e => e.click()); await A.waitForSelector('.sheet-wrap.in [data-a=yes]'); await sleep(350);
    await A.$eval('.sheet-wrap.in [data-a=yes]', e => e.click());
    ok(!!await until(B, () => document.querySelector('.dm.them.del'), 20000), 'Benjamin l’efface : effacé chez Jake aussi');
    await until(A, () => !document.querySelector('.sheet-wrap'), 3000);
    await A.$eval('[data-act=dmcall][data-v="0"]', e => e.click());
    ok(!!await until(B, () => document.querySelector('.ringov.in'), 20000), 'Benjamin appelle : chez Jake, ça sonne');
    await shot(B, '17e-sonnerie');
    await B.$eval('.ringov [data-act=ringyes]', e => e.click());
    ok(!!await until(A, () => document.querySelector('.callv') && /Jake/.test(document.querySelector('main')?.innerText || ''), 25000), 'Jake répond : ils sont en appel');
    await B.evaluate(() => history.back()); await A.evaluate(() => history.back()); await sleep(1500);
    await A.goto(URL0 + '#msgs'); await A.$eval('[data-act=newgrp]', e => e.click());
    await A.waitForSelector('.sheet-wrap.in form[data-form=newgrp]'); await A.type('.sheet-wrap.in input[name=n]', 'Plage');
    await A.$eval('.sheet-wrap.in input[name=u][value="jake"]', e => e.click()).catch(() => {});
    await A.$eval('.sheet-wrap.in form[data-form=newgrp] .btn', e => e.click());
    await until(A, () => document.querySelector('form[data-form=gmsg]'));
    await A.type('form[data-form=gmsg] input[name=m]', 'Rendez-vous à midi sous le grand parasol'); await A.keyboard.press('Enter');
    await B.goto(URL0 + '#msgs'); await until(B, () => document.querySelector('a.row.thread[href^="#grp/"]'), 25000);
    await B.$eval('a.row.thread[href^="#grp/"]', e => e.click()).catch(() => {});
    const gtx = await until(B, () => { const p = [...document.querySelectorAll('.gms .dm.them p span')].find(x => !x.classList.contains('pending')); return p && p.textContent; }, 20000);
    ok(/noon|umbrella|parasol/i.test(gtx || ''), 'groupe : Jake lit le message de Benjamin en anglais : « ' + gtx + ' »');
    await shot(B, '17f-groupe');
    // face à face et photo traduite (Benjamin)
    await A.goto(URL0 + '#face'); await A.waitForSelector('.ff');
    await A.type('.ffh.bot form[data-form=fftype] input', 'Où est la gare la plus proche ?'); await A.keyboard.press('Enter');
    const ffo = await until(A, () => /station/i.test(document.querySelector('#ffo0')?.textContent || '') && document.querySelector('#ffo0').textContent, 15000);
    ok(!!ffo, 'face à face : en haut, l’autre lit « ' + ffo + ' »');
    await shot(A, '17g-face');
    const png = await A.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 420; const g = c.getContext('2d'); g.fillStyle = '#f4efe2'; g.fillRect(0, 0, 900, 420); g.fillStyle = '#222'; g.font = 'bold 64px Arial'; g.fillText('Emergency exit', 60, 150); g.font = '48px Arial'; g.fillText('No smoking here', 60, 290); return c.toDataURL('image/png').split(',')[1]; });
    const pimg = path.join(require('os').tmpdir(), 'multichat-texte.png'); fs.writeFileSync(pimg, Buffer.from(png, 'base64'));
    await A.goto(URL0 + '#lens'); await A.waitForSelector('#lnlang'); await A.select('#lnlang', 'eng');
    await (await A.$('input[data-pick=lens]:not([capture])')).uploadFile(pimg);
    const lens = await until(A, () => document.querySelector('.ltext')?.textContent || (document.querySelector('#lres .warn') && 'ÉCHEC'), 90000);
    ok(/secours|urgence|fumer/i.test(lens || ''), 'photo traduite (lue sur l’appareil) : « ' + (lens || '').replace(/\s+/g, ' ').slice(0, 90) + ' »');
    await shot(A, '17h-photo');

    /* ---------- Rencontre : en pause depuis la v46 ; le scénario complet se lance avec MEET=1 (localhost) ---------- */
    const callLive = pg => pg.waitForFunction(() => document.querySelector('.call.ph-live'), { timeout: 40000 });
    const videoOk = (pg, n = 1) => pg.waitForFunction(n => { const v = [...document.querySelectorAll('.tile video')]; return v.length === n && v.every(x => x.videoWidth > 0); }, { timeout: 25000 }, n).then(() => true, () => false);
    if (!MEET) {
      console.log('Rencontre en pause');
      await A.goto(URL0 + '#meet'); await sleep(700);
      ok(!!await A.$('.pausec') && !await A.$('.mhero') && !await A.$('#meetgo'), 'la page de la Rencontre dit qu’elle est en pause : aucun bouton pour lancer une recherche');
      ok(!await A.$('.nav a.live') && !await A.$('a[href="#meet"]'), 'plus de bouton Rencontre dans la barre du bas');
      await A.goto(URL0 + '#live'); await sleep(600);
      ok(!await A.$('.meetcard') && !await A.$('a[href="#meet"]'), 'le Direct ne propose plus la Rencontre');
      await A.goto(URL0 + '#home'); await sleep(600);
      ok(!await A.$('a[href="#meet"]'), 'l’accueil non plus');
      await A.goto(URL0 + '#settings'); await sleep(600);
      ok(!await A.$('[data-set=meetBlur]'), 'les réglages de la Rencontre sont cachés');
      // notre moteur de traduction : la liste des langues à télécharger (le téléchargement lui-même est essayé à part : ≈ 200 Mo)
      await A.goto(URL0 + '#mt'); await A.waitForSelector('.mtrow', { timeout: 8000 }).catch(() => {});
      const mtl = await A.$$eval('.mtrow[data-l]', l => l.map(e => e.dataset.l)).catch(() => []);
      ok(mtl.length >= 15 && mtl[0] === 'en' && !!await A.$('input[data-set=mtStrict]'), 'Traduction Multichat : ' + mtl.length + ' langues à télécharger (l’anglais d’abord), et « seulement sur l’appareil »');
      const heRow = await A.$eval('.mtrow[data-l=he] small', e => e.textContent).catch(() => '');
      ok(mtl[1] === 'he' && /\d/.test(heRow), 'l’hébreu (nos modèles, sur notre site) juste après : « ' + heRow + ' »');
      ok(!!await A.$('.mtrow[data-k=fast] [data-act=asrget]') && !!await A.$('.mtrow[data-k=exact] [data-act=asrget]'), 'et « Écrire ta voix sur l’appareil » : Rapide ou Précis, à télécharger (essayé à part avec un faux micro qui parle)');
      // plusieurs cœurs pour nos moteurs : le service worker « isole » la page (en-têtes ajoutés) ; la voix en ligne de Google
      // (un son d'un autre site) doit encore se charger dans une page isolée
      const A2 = await A.browserContext().newPage();
      await A2.goto(URL0 + '#home', { waitUntil: 'networkidle0' }).catch(() => {});
      const iso = await A2.evaluate(() => new Promise(r => {
        const out = { iso: self.crossOriginIsolated, sw: !!navigator.serviceWorker.controller, app: !!document.querySelector('nav') };
        const a = new Audio(); a.onloadedmetadata = () => r({ ...out, tts: 'ok' }); a.onerror = () => r({ ...out, tts: 'err ' + a.error?.code });
        setTimeout(() => r({ ...out, tts: 'trop long' }), 10000);
        a.src = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=fr&q=bonjour'; a.load();
      })).catch(e => ({ err: e.message }));
      ok(iso.iso === true && iso.sw && iso.app && iso.tts === 'ok', 'page isolée par le service worker (plusieurs cœurs pour nos moteurs), et la voix en ligne se charge encore : ' + JSON.stringify(iso));
      await A2.close();
    }
    if (MEET) {
    console.log('Rencontre au hasard (vidéo traduite)');
    for (const P of [A, B]) {
      await P.goto(URL0 + '#meet'); await P.waitForSelector('.mhero');
    }
    await shot(A, '25-rencontre');
    ok(await A.$eval('#meetgo', b => b.disabled), 'il faut d’abord accepter les règles (18 ans et plus)');
    for (const P of [A, B]) { await P.$eval('#m18', e => e.click()); await P.$eval('#meetgo', e => e.click()); }
    await A.waitForSelector('.call.ph-search', { timeout: 8000 }).catch(() => {}); await shot(A, '26-recherche');
    await callLive(A); await callLive(B);
    ok(true, 'les deux inconnus sont mis en relation');
    await A.waitForFunction(() => /Jake/.test(document.querySelector('#cwho')?.textContent || ''), { timeout: 8000 }).catch(() => {});
    ok(/Jake/.test(await A.$eval('#cwho', e => e.textContent)) && /EN|anglais|🇺🇸/i.test(await A.$eval('#cwho', e => e.textContent)), 'on voit son prénom et sa langue : ' + await A.$eval('#cwho', e => e.textContent.trim()));
    ok(await videoOk(A) && await videoOk(B), 'la vidéo passe dans les deux sens (WebRTC)');
    await sleep(2600);
    ok(await A.$eval('.tile video', v => !v.classList.contains('blur')), 'le flou de sécurité du début s’enlève tout seul');
    await A.evaluate(() => { window.__spoken = []; }); await B.evaluate(() => { window.__spoken = []; });
    await A.evaluate(() => window.__speak('Salut, je viens de France et toi tu viens d’où ?'));
    await B.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const mB = await B.evaluate(() => window.__spoken[0] || {});
    ok(/^en/i.test(mB.lang || '') && /France|where/i.test(mB.text || ''), 'Benjamin parle français, l’inconnu l’entend en anglais : « ' + (mB.text || '') + ' »');
    ok(/France|where/i.test(await B.$eval('.sub.them b', e => e.textContent).catch(() => '')), 'et le lit en sous-titres');
    await sleep(800);
    await B.evaluate(() => window.__speak('I am from New York nice to meet you'));
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const mA = await A.evaluate(() => window.__spoken[0] || {});
    ok(/^fr/i.test(mA.lang || '') && /New York|ravi|enchanté/i.test(mA.text || ''), 'et Benjamin l’entend en français : « ' + (mA.text || '') + ' »');
    // Sans écouteurs, le micro de Benjamin capte la voix de l'inconnu qui sort du haut-parleur : cet écho ne doit pas repartir.
    await sleep(1500);
    await A.evaluate(() => { window.__spoken = []; }); await B.evaluate(() => { window.__spoken = []; });
    const talkB = B.evaluate(() => window.__speak('so what do you do for a living'));
    await A.waitForFunction(() => document.querySelector('.sub.them.part'), { timeout: 5000 }).catch(() => {}); // sa voix arrive chez Benjamin
    await A.evaluate(() => window.__speak('so what do you do for a living')); await talkB;
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    await sleep(2500);
    const eA = await A.evaluate(() => window.__spoken[0] || {});
    ok(/^fr/i.test(eA.lang || '') && /vie|travail|métier|fais/i.test(eA.text || ''), 'Benjamin entend bien la question en français : « ' + (eA.text || '') + ' »');
    ok(await B.evaluate(() => window.__spoken.length === 0) && !await A.evaluate(() => [...document.querySelectorAll('.sub.me')].some(e => /living/.test(e.textContent))), 'l’écho de cette voix, capté par le micro de Benjamin, n’est pas renvoyé');
    await A.evaluate(() => window.__speak('Je travaille dans le cinéma'));
    await B.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const rB = await B.evaluate(() => window.__spoken[0] || {});
    ok(/cinema|movie|film/i.test(rB.text || ''), 'quand Benjamin répond juste après, sa phrase passe : « ' + (rB.text || '') + ' »');
    await click(A, '[data-act=cfx]'); await click(A, '#cpanel [data-act=fxcolor][data-c=bw]');
    await A.waitForSelector('#local canvas', { timeout: 5000 }).catch(() => {});
    ok(!!await A.$('#local canvas'), 'effets pendant l’appel (filtre noir et blanc)');
    await sleep(1500);
    ok(await B.evaluate(() => (document.querySelector('.tile video')?.videoWidth || 0) > 0), 'l’autre reçoit toujours l’image, avec l’effet');
    await sleep(500); await shot(A, '27-rencontre-A'); await shot(B, '28-rencontre-B');
    // signaler : l'appel s'arrête, la personne est bloquée, on passe à quelqu'un d'autre
    await click(B, '[data-act=callreport]');
    await B.waitForSelector('.report'); await sleep(500); await shot(B, '29-signaler');
    await B.click('.reasons input[value=spam]'); await B.click('.report .btn.danger');
    await B.waitForSelector('.call.ph-search', { timeout: 8000 }).catch(() => {});
    ok(!!await B.$('.call.ph-search'), 'après le signalement, on passe à quelqu’un d’autre');
    // depuis la v45 la Rencontre ne connaît pas les comptes : la personne signalée est évitée pour la session, elle n'entre pas dans la liste des comptes bloqués
    ok(await B.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('un.v1')).blocked).length === 0), 'la personne signalée (identité jetable) n’est pas rangée parmi les comptes bloqués');
    await A.waitForSelector('.call.ph-search', { timeout: 15000 }).catch(() => {});
    ok(!!await A.$('.call.ph-search'), 'de l’autre côté, l’appel se termine et la recherche reprend');
    await sleep(7000);
    ok(!!await A.$('.call.ph-search') && !!await B.$('.call.ph-search'), 'une personne bloquée n’est plus proposée');
    // en attendant : une personne de démo
    await A.evaluate(() => { window.__spoken = []; document.querySelector('[data-act=meetdemo]').click(); });
    await A.waitForSelector('.call.demo.ph-live', { timeout: 8000 });
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const dm = await A.evaluate(() => window.__spoken[0] || {});
    ok(/^fr/i.test(dm.lang || ''), 'Rencontre de démo : la personne parle sa langue, on l’entend en français : « ' + (dm.text || '') + ' »');
    await click(A, '[data-act=meetnext]');
    await A.waitForSelector('.call.ph-search', { timeout: 5000 }).catch(() => {});
    ok(!!await A.$('.call.ph-search'), '« Suivant » relance la recherche');
    await click(A, '[data-act=meetstop]'); await click(B, '[data-act=meetstop]');
    await A.waitForSelector('.mhero');
    } // fin de la Rencontre (MEET=1)

    /* ---------- Appel vidéo privé, par lien ---------- */
    console.log('Appel vidéo privé');
    await B.goto(URL0 + '#settings'); await sleep(300);
    ok((await B.$$('.row.blk')).length === 0, 'la personne signalée dans la Rencontre ne bloque pas un compte : rien à débloquer, l’appel privé entre les deux comptes reste possible');
    const vc = 'vc' + Math.random().toString(36).slice(2, 8);
    await A.goto(URL0 + '#vc/' + vc);
    const srA = await A.evaluate(() => window.__srStarts || 0);
    await click(A, '[data-act=callgo]');
    await A.waitForSelector('.call.ph-wait'); await sleep(2500);
    ok(await A.evaluate(() => window.__srStarts || 0) === srA, 'en attendant seul, le micro n’écoute pas encore (certains téléphones le coupent à chaque silence)');
    await B.goto(URL0 + '#vc/' + vc); await click(B, '[data-act=callgo]');
    await callLive(A); await callLive(B);
    await A.waitForFunction(n => (window.__srStarts || 0) > n, { timeout: 5000 }, srA).catch(() => {});
    ok(await A.evaluate(() => window.__srStarts || 0) > srA, 'dès que l’autre arrive, il écoute');
    ok(await videoOk(A) && await videoOk(B), 'appel privé : les deux se voient');
    ok(await A.evaluate(() => window.__audioIn()) === 1 && await B.evaluate(() => window.__audioIn()) === 1, 'et chacun reçoit le son de l’autre');
    // une troisième personne arrive par le même lien : tout le monde se voit et s'entend
    const G = await newPage(browser, ['es-ES', 'es'], 'G');
    await G.goto(URL0 + '#vc/' + vc, { waitUntil: 'networkidle0' });
    await onboard(G, 'Lucía', 'es-ES', 'españ');
    await click(G, '[data-act=callgo]');
    await callLive(G);
    const all3 = [A, B, G];
    const see3 = await Promise.all(all3.map(P => videoOk(P, 2)));
    ok(see3.every(Boolean), 'à trois : chacun voit les deux autres (' + see3.map(Boolean).join(', ') + ')');
    await sleep(1500);
    const hear3 = await Promise.all(all3.map(P => P.evaluate(() => window.__audioIn())));
    ok(hear3.every(n => n === 2), 'à trois : chacun reçoit le son des deux autres (' + hear3.join(', ') + ')');
    ok((await Promise.all(all3.map(P => P.evaluate(() => [...document.querySelectorAll('.tile video')].every(v => !v.muted && !v.paused))))).every(Boolean), 'et aucun son n’est coupé ni en pause');
    ok(/3/.test(await A.$eval('#cwho', e => e.textContent)), 'l’en-tête dit combien on est : ' + await A.$eval('#cwho', e => e.textContent.trim()));
    await sleep(800); await shot(G, '30b-appel-a-trois');
    for (const P of all3) await P.evaluate(() => { window.__spoken = []; });
    await A.evaluate(() => window.__speak('Bonjour à vous deux, on commence la réunion'));
    await Promise.all([B, G].map(P => P.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {})));
    const gB = await B.evaluate(() => window.__spoken[0] || {}), gG = await G.evaluate(() => window.__spoken[0] || {});
    ok(/^en/i.test(gB.lang || '') && /^es/i.test(gG.lang || ''), 'Benjamin parle : Jake l’entend en anglais (« ' + (gB.text || '') + ' »), Lucía en espagnol (« ' + (gG.text || '') + ' »)');
    // le téléphone de Lucía ne peut pas filmer et reconnaître sa voix en même temps : le micro passe à la reconnaissance
    await G.evaluate(() => window.__sr.onerror({ error: 'audio-capture' }));
    await G.waitForFunction(() => !document.querySelector('#local video')?.srcObject?.getAudioTracks().length && window.__sr && /Lucía|teléfono|phone|voz/i.test(document.body.textContent), { timeout: 8000 }).catch(() => {});
    await sleep(900);
    ok(await G.evaluate(() => document.querySelector('#local video')?.srcObject?.getAudioTracks().length === 0), 'micro pris par l’appel : il est rendu à la reconnaissance vocale');
    for (const P of all3) await P.evaluate(() => { window.__spoken = []; });
    await G.evaluate(() => window.__speak('Hola a todos desde Madrid'));
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const gA = await A.evaluate(() => window.__spoken[0] || {});
    ok(/^fr/i.test(gA.lang || '') && /Madrid/.test(gA.text || ''), 'et sa phrase arrive toujours, traduite et lue à voix haute : « ' + (gA.text || '') + ' »');
    await click(G, '[data-act=callend]');
    await A.waitForSelector('.tiles.n1', { timeout: 15000 }).catch(() => {});
    ok(!!await A.$('.tiles.n1') && !!await B.$('.tiles.n1'), 'quand Lucía raccroche, les deux autres restent en appel');
    await G.close();
    // le micro de Benjamin se coupe 9 fois de suite (silence, téléphone capricieux) : l'écoute ne lâche pas
    await A.evaluate(() => { window.__srQuick = 9; window.__sr.stop(); });
    await A.waitForFunction(() => window.__srQuick === 0, { timeout: 20000 }).catch(() => {});
    await sleep(3000);
    for (const P of [A, B]) await P.evaluate(() => { window.__spoken = []; });
    await A.evaluate(() => window.__speak('Le micro est revenu tout seul'));
    await B.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const back = await B.evaluate(() => window.__spoken[0]?.text || '');
    ok(/micro|mic/i.test(back) && !await A.$('.cerr'), 'après une série de coupures du micro, l’écoute reprend toute seule : « ' + back + ' »');
    ok(await A.evaluate(() => document.querySelector('#local video')?.srcObject?.getAudioTracks().length === 1), 'et l’autre entend toujours sa vraie voix (le micro reste à l’appel)');
    await click(A, '[data-act=ccam]');
    await B.waitForFunction(() => !document.querySelector('.tile .nocam')?.hidden, { timeout: 8000 }).catch(() => {});
    ok(/Camera off/i.test(await B.$eval('.tile .nocam', e => e.hidden ? '' : e.textContent).catch(() => '')), 'caméra coupée : l’autre le voit');
    await click(A, '[data-act=ccam]');
    await click(A, '[data-act=ctext]'); await A.type('form[data-form=csay] input', 'On se voit demain ?'); await A.keyboard.press('Enter');
    const lastThem = () => [...document.querySelectorAll('.sub.them b')].pop()?.textContent || '';
    await B.waitForFunction(() => /tomorrow/i.test([...document.querySelectorAll('.sub.them b')].pop()?.textContent || ''), { timeout: 12000 }).catch(() => {});
    const typed = await B.evaluate(lastThem);
    ok(/tomorrow/i.test(typed), 'un message écrit pendant l’appel est traduit : « ' + typed + ' »');
    await shot(B, '30-appel-prive');
    await click(A, '[data-act=callend]');
    await B.waitForSelector('.call.ph-wait', { timeout: 10000 }).catch(() => {});
    ok(!!await B.$('.call.ph-wait'), 'quand l’un raccroche, l’autre le voit');
    await click(B, '[data-act=callend]');

    /* ---------- Appel vidéo de démo ---------- */
    await A.evaluate(() => { window.__spoken = []; });
    await A.goto(URL0 + '#vcall/yuki_tokyo'); await click(A, '[data-act=callgo]');
    await A.waitForSelector('.call.demo.ph-live', { timeout: 8000 });
    await A.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
    const yk = await A.evaluate(() => window.__spoken[0] || {});
    ok(/^fr/i.test(yk.lang || '') && !/[\u3040-\u30ff]/.test(yk.text || ''), 'appel vidéo avec Yuki : elle parle japonais, on l’entend en français : « ' + (yk.text || '') + ' »');
    await sleep(600); await shot(A, '31-appel-demo');
    await click(A, '[data-act=callend]');

    /* ---------- Salons publics : on voit qui est là ---------- */
    console.log('Salons ouverts à tous');
    const J = await newPage(browser, ['ja-JP', 'ja'], 'J');
    await J.goto(URL0 + '#room/pub-langues', { waitUntil: 'networkidle0' });
    await onboard(J, 'Yuki', 'ja-JP', '日本');
    await click(J, '[data-act=enter]');
    await A.goto(URL0 + '#live'); await A.waitForSelector('.rooms');
    await A.waitForFunction(() => document.querySelector('[data-count="pub-langues"]')?.classList.contains('on'), { timeout: 20000 }).catch(() => {});
    ok(await A.$eval('[data-count="pub-langues"]', e => e.classList.contains('on')), 'le salon « Échange de langues » affiche 1 personne en ligne : ' + await A.$eval('[data-count="pub-langues"]', e => e.textContent));
    ok(/JA/.test(await A.$eval('[data-langs="pub-langues"]', e => e.textContent)), 'et sa langue (JA)');
    await sleep(500); await shot(A, '19-salons-publics');
    await J.close();

    /* ---------- Petit écran et ordinateur ---------- */
    await A.setViewport({ width: 360, height: 740, deviceScaleFactor: 1, isMobile: true });
    for (const h of ['#home', '#live', '#meet', '#msgs', '#chat/jake.nyc', '#cam', '#vcall/jake.nyc', '#demo/yuki_tokyo', '#settings', '#u/priya.mumbai']) {
      await A.goto(URL0 + h); await sleep(700);
      const over = await A.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(over <= 0, 'rien ne dépasse en largeur sur un petit téléphone (' + h + ')');
    }
    await A.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1, isMobile: false });
    await A.goto(URL0 + '#home'); await sleep(1200); await shot(A, '20-ordinateur');

    /* ---------- Une ancienne version restée ouverte ne bloque pas le démarrage ---------- */
    console.log('Mise à jour avec une ancienne version ouverte');
    /* ---------- Voix ressemblante : un micro qui a une voix grave ---------- */
    console.log('Voix ressemblante (micro : une voix d’homme, grave)');
    const wav = path.join(require('os').tmpdir(), 'multichat-voix-grave.wav');
    fs.writeFileSync(wav, voiceWav(118, 4.5, 15));
    const browser2 = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
      args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav, '--no-first-run'],
    });
    try {
      const V = await newPage(browser2, ['fr-FR', 'fr'], 'V');
      await V.goto(URL0, { waitUntil: 'networkidle0' });
      await V.waitForSelector('form[data-form=ob]');
      await onboard(V, 'Victor', 'fr-FR', 'fran');
      await V.waitForSelector('.post');
      await V.evaluate(() => { location.hash = '#live'; });
      await click(V, '.vxcard');
      ok(true, 'Direct : « Ta voix, dans toutes les langues » (pas encore mesurée)');
      await V.waitForSelector('.sheet-wrap.in #vx [data-act=vxgo]'); // la feuille finit de monter (avec son petit rebond)
      await V.waitForFunction(() => { const s = document.querySelector('.sheet-wrap.in .sheet'); return s && getComputedStyle(s).transform === 'none'; }, { timeout: 5000 }).catch(() => {}); await sleep(100);
      await click(V, '#vx [data-act=vxgo]');
      await V.waitForSelector('#vxbar'); await sleep(2500); await shot(V, '24-voix-mesure');
      await V.waitForSelector('.vxres', { timeout: 35000 });
      const res = await V.evaluate(() => ({ b: document.querySelector('.vxres b').textContent, s: document.querySelector('.vxres span').textContent, n: document.querySelector('.vxnum').textContent }));
      const hz = parseInt(res.n, 10);
      ok(/grave/i.test(res.b) && hz >= 105 && hz <= 132, `voix mesurée : « ${res.b} · ${res.s} » (${res.n})`);
      await shot(V, '25-voix-resultat');
      await V.evaluate(() => { window.__spoken = []; });
      await V.click('[data-act=vxhear]');
      await V.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
      const try1 = await V.evaluate(() => window.__spoken[0]);
      ok(!!try1 && /^en/i.test(try1.lang) && (try1.cloud ? try1.rate < 0.95 && try1.keep === false : try1.pitch <= 0.8), 'essai en anglais avec une voix plus grave : ' + JSON.stringify(try1));
      await V.click('[data-act=vxok]');
      await sleep(400);
      const vf = await V.evaluate(() => JSON.parse(localStorage.getItem('un.v1')).me.vf);
      ok(!!vf && vf.f0 >= 105 && vf.f0 <= 132 && vf.sr > 2.5 && vf.sr < 7, 'ma voix est gardée : ' + JSON.stringify(vf));
      ok(!await V.$('.vxcard'), 'la carte du Direct disparaît une fois la voix mesurée');
      await V.evaluate(() => { location.hash = '#settings'; });
      await V.waitForSelector('#vxl');
      ok(/grave/i.test(await V.$eval('#vxl', e => e.textContent)), 'Réglages : « Ma voix » ' + await V.$eval('#vxl', e => e.textContent));
      ok(await V.$eval('[data-set=likeVoice]', e => e.checked), 'Réglages : « Voix ressemblante » activée');
      // Wendy (anglais) entend Victor avec une voix plus grave que d'habitude
      const code2 = 'e2evx' + Math.random().toString(36).slice(2, 8);
      await V.goto(URL0 + '#room/' + code2); await click(V, '[data-act=enter]'); await V.waitForSelector('#wait');
      const W = await newPage(browser2, ['en-US', 'en'], 'W');
      await W.goto(URL0 + '#room/' + code2, { waitUntil: 'networkidle0' });
      await W.waitForSelector('.ob2 .invite');
      await onboard(W, 'Wendy', 'en-US', 'english');
      await W.waitForSelector('[data-act=enter]'); await W.click('[data-act=enter]');
      await V.waitForFunction(() => document.querySelectorAll('#people .pp').length === 2, { timeout: 15000 });
      await W.waitForFunction(() => document.querySelectorAll('#people .pp').length === 2, { timeout: 15000 });
      await W.evaluate(() => { window.__spoken = []; });
      await V.evaluate(() => window.__speak('Bonjour Wendy, tu entends ma voix grave en anglais'));
      await W.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
      const hw = await W.evaluate(() => window.__spoken[0]);
      ok(!!hw && /^en/i.test(hw.lang) && (hw.cloud ? hw.rate < 0.95 : hw.pitch <= 0.8), 'Wendy entend Victor en anglais, avec une voix grave comme la sienne : ' + JSON.stringify(hw));
      // et une voix aiguë (Wendy n'a pas mesuré la sienne) reste comme avant
      await V.evaluate(() => { window.__spoken = []; });
      await W.evaluate(() => window.__speak('Yes I can hear you, this is a nice deep voice'));
      await V.waitForFunction(() => window.__spoken.length > 0, { timeout: 15000 }).catch(() => {});
      const hv = await V.evaluate(() => window.__spoken[0]);
      ok(!!hv && (hv.cloud ? !(hv.rate < 0.95) : hv.pitch >= 0.9), 'sans voix mesurée, la voix habituelle : ' + JSON.stringify(hv));
      for (const p of [V, W]) for (const e of p.errors) { console.log('  ✖ erreur : ' + e); fails++; }
    } finally { await browser2.close(); }

    const ctxO = await browser.createBrowserContext();
    const O1 = await ctxO.newPage();
    await O1.goto(URL0 + 'icon.svg');
    // comme l'ancienne version : base « unisson » v1 ouverte, sans jamais la libérer
    await O1.evaluate(() => new Promise(res => { const r = indexedDB.open('unisson', 1); r.onupgradeneeded = () => r.result.createObjectStore('posts', { keyPath: 'id' }); r.onsuccess = () => { window.__keep = r.result; res(); }; }));
    const O2 = await ctxO.newPage();
    await O2.goto(URL0);
    const started = await O2.waitForSelector('form[data-form=ob]', { timeout: 6000 }).then(() => true, () => false);
    ok(started, 'l’appli démarre même si une ancienne version est encore ouverte (appli installée, autre onglet)');
    await ctxO.close();

    /* ---------- Interface dans une autre langue (japonais) ---------- */
    console.log('Interface traduite automatiquement');
    const C = await newPage(browser, ['ja-JP', 'ja'], 'C');
    await C.goto(URL0, { waitUntil: 'networkidle0' });
    await C.waitForFunction(() => /[\u3040-\u30ff\u4e00-\u9fff]/.test(document.querySelector('.ob2 h1')?.textContent || ''), { timeout: 15000 }).catch(() => {});
    ok(/[\u3040-\u30ff\u4e00-\u9fff]/.test(await C.$eval('.ob2 h1', e => e.textContent)), 'inscription en japonais : « ' + await C.$eval('.ob2 h1', e => e.textContent) + ' »');
    await shot(C, '18-japonais');
    const D = await newPage(browser, ['he-IL', 'he'], 'D');
    await D.goto(URL0, { waitUntil: 'networkidle0' });
    ok(await D.evaluate(() => document.documentElement.dir) === 'rtl', 'hébreu : la page passe de droite à gauche');

    /* ---------- Sur un téléphone Android : la vidéo se dit par la voix en ligne (la voix du téléphone en secours) ---------- */
    console.log('Sur téléphone Android');
    const P = await newPage(browser, ['es-ES', 'es'], 'P');
    await P.setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36');
    await P.goto(URL0, { waitUntil: 'networkidle0' });
    await onboard(P, 'Paco', 'es-ES', 'españ');
    await P.goto(URL0 + '#home');
    // comme quelqu'un qui fait défiler son fil : chaque vidéo de Benjamin passe à l'écran (elle se charge en approchant)
    let pv = '';
    for (const end = Date.now() + 45000; !pv && Date.now() < end;) {
      pv = await P.evaluate(() => {
        const mine = [...document.querySelectorAll('.post')].filter(e => e.querySelector('.who[href="#u/benjamin"]'));
        const hit = mine.find(e => e.querySelector('.talkb') && !(window.__bad || []).includes(e.id));
        if (hit) return hit.id;
        const vids = mine.filter(e => e.querySelector('.vwait, video'));
        vids[(window.__pi = ((window.__pi ?? -1) + 1) % Math.max(1, vids.length))]?.scrollIntoView({ block: 'center' });
        return '';
      }).catch(() => '');
      if (!pv) await sleep(1500);
    }
    ok(!!pv, 'Paco (Android, espagnol) voit une vidéo de Benjamin avec « Écouter en espagnol »');
    // +wait : la vidéo attend encore ses morceaux ; +vid : arrivée ; +talk : avec ce qui y est dit
    if (!pv) console.log('    chez Paco :', await P.evaluate(() => location.hash + ' | ' + [...document.querySelectorAll('.post')].map(e => e.id + (e.querySelector('.who[href="#u/benjamin"]') ? '(B' + (e.querySelector('.talkb') ? '+talk' : '') + (e.querySelector('video') ? '+vid' : '') + (e.querySelector('.vwait') ? '+wait' : '') + ')' : '')).join(' ') + ' | chip:' + !!document.querySelector('.newposts')));
    if (pv) {
      await P.$eval('#' + pv, e => e.scrollIntoView({ block: 'center' }));
      await P.waitForFunction(id => { const v = document.querySelector('#' + id + ' video'); return v && v.readyState >= 1; }, { timeout: 25000 }, pv).catch(() => {});
      // une petite vidéo d'un autre scénario (≈ 2 s, une seule phrase) arrive parfois avant celle-ci, ou sans ses morceaux : elle ne
      // peut pas donner deux phrases dites. On la met de côté et on prend la suivante (jusqu'à 3 fois).
      for (let i = 0; i < 3; i++) {
        const dur = await P.evaluate(id => { const v = document.querySelector('#' + id + ' video'); return v && v.readyState >= 1 ? v.duration : 0; }, pv).catch(() => 0);
        if (dur >= 6) break;
        await P.evaluate(id => { (window.__bad = window.__bad || []).push(id); }, pv);
        let next = '';
        for (const end = Date.now() + 25000; !next && Date.now() < end;) {
          next = await P.evaluate(() => [...document.querySelectorAll('.post')].filter(e => e.querySelector('.who[href="#u/benjamin"]') && e.querySelector('.talkb') && !window.__bad.includes(e.id)).map(e => e.id)[0] || '').catch(() => '');
          if (!next) await sleep(1000);
        }
        if (!next) break;
        pv = next;
        await P.$eval('#' + pv, e => e.scrollIntoView({ block: 'center' }));
        await P.waitForFunction(id => { const v = document.querySelector('#' + id + ' video'); return v && v.readyState >= 1; }, { timeout: 25000 }, pv).catch(() => {});
      }
      await P.evaluate(() => { window.__spoken = []; });
      await P.$eval('#' + pv + ' .talkb', e => e.click());
      // la vidéo se lit à son rythme : sur une machine chargée (les autres pages travaillent encore), elle avance parfois à 1/6 de sa vitesse
      await P.waitForFunction(() => window.__spoken.length >= 2, { timeout: 70000 }).catch(() => {});
      const ps = await P.evaluate(() => window.__spoken);
      ok(ps.length >= 2 && ps.every(x => x.cloud && /^es/i.test(x.lang)), 'sur Android, la vidéo se dit en espagnol par la voix en ligne : « ' + ps.map(x => x.text).join(' / ') + ' »');
      // en cas d'échec : où en est la vidéo (position, pause, fin), et les traductions demandées à Google
      if (ps.length < 2) console.log('    caches :', await P.evaluate(async () => JSON.stringify(await Promise.all((await caches.keys()).map(async k => [k, (await (await caches.open(k)).keys()).length]))) + ' sw=' + (navigator.serviceWorker.controller ? 'oui' : 'non') + ' iso=' + self.crossOriginIsolated + ' coeurs=' + navigator.hardwareConcurrency).catch(e => String(e)));
      if (ps.length < 2) console.log('    vidéo :', await P.evaluate(id => { const b = document.querySelector('#' + id), v = b?.querySelector('video'); return v ? JSON.stringify({ t: +v.currentTime.toFixed(2), d: +(v.duration || 0).toFixed(2), paused: v.paused, ended: v.ended, rs: v.readyState, err: v.error?.code || 0, talking: !!b.querySelector('.pimg.talking'), connected: v.isConnected, spoken: window.__spoken.map(x => x.at), now: Math.round(performance.now()), goog: performance.getEntriesByType('resource').filter(e => /clients5|translate_a|translate_tts/.test(e.name)).slice(-8).map(e => e.name.slice(8, 30) + ' ' + Math.round(e.startTime) + '+' + Math.round(e.duration)) }) : 'pas de vidéo'; }, pv));
      const sub = await P.$eval('#' + pv + ' .tsub', e => e.textContent).catch(() => '');
      ok(/[a-záéíóúñ]/i.test(sub), 'avec les sous-titres en espagnol : « ' + sub + ' »');
    }

    for (const p of [A, B, C, D, P]) for (const e of p.errors) { console.log('  ✖ erreur : ' + e); fails++; }
  } catch (e) { console.log('  ✖ ÉCHEC : ' + e.message); fails++; }
  await browser.close(); server.close();
  console.log(fails ? `\n${fails} problème(s)` : '\nTout est vert');
  process.exit(fails ? 1 : 0);
})();
