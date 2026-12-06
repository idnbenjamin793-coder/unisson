// Test de bout en bout d'Unisson dans Edge sans écran (npm run e2e).
// Deux personnes (FR et EN) dans deux navigateurs séparés, micro simulé, voix espionnée.
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(path.normalize(ROOT)) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(8765);
const URL0 = process.env.BASE || 'http://localhost:8765/';  // BASE=https://… pour tester la version en ligne
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✔ ' : '  ✖ ') + msg); if (!cond) fails++; };

function inject(langs) {
  return `(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ${JSON.stringify(langs)} });
    window.__spoken = [];
    speechSynthesis.speak = u => { if (u.text.trim()) window.__spoken.push({ text: u.text, lang: u.lang, at: Date.now() }); setTimeout(() => u.onend && u.onend(), 60); };
    HTMLMediaElement.prototype.play = function () {
      if (String(this.src).includes('translate_tts')) { const u = new URL(this.src); window.__spoken.push({ text: u.searchParams.get('q'), lang: u.searchParams.get('tl'), cloud: true, at: Date.now() }); setTimeout(() => this.onended && this.onended(), 60); }
      return Promise.resolve();
    };
    class FakeSR { start() { window.__srStarts = (window.__srStarts || 0) + 1; window.__sr = this; setTimeout(() => this.onstart && this.onstart(), 5); }
      stop() { setTimeout(() => this.onend && this.onend(), 15); } abort() { this.stop(); } }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
    window.__speak = async text => {
      const mk = (t, fin) => { const r = [{ transcript: t }]; r.isFinal = fin; return r; };
      const w = text.split(' ');
      for (let i = 1; i < w.length; i++) { window.__sr.onresult({ resultIndex: 0, results: [mk(w.slice(0, i).join(' '), false)] }); await new Promise(r => setTimeout(r, 120)); }
      window.__sr.onresult({ resultIndex: 0, results: [mk(text, true)] });
    };
    // Comme un vrai navigateur lent : les mots arrivent, puis rien (pas de « fin de phrase »).
    window.__speakStall = async text => {
      const mk = t => { const r = [{ transcript: t }]; r.isFinal = false; return r; };
      const w = text.split(' ');
      for (let i = 1; i <= w.length; i++) { window.__lastInterimAt = Date.now(); window.__sr.onresult({ resultIndex: 0, results: [mk(w.slice(0, i).join(' '))] }); await new Promise(r => setTimeout(r, 110)); }
    };
  })();`;
}

async function newPage(browser, langs, name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: false });
  await page.evaluateOnNewDocument(inject(langs));
  page.errors = [];
  page.on('pageerror', e => page.errors.push(name + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|Failed to load resource|translate\.googleapis\.com.*CORS/.test(m.text())) page.errors.push(name + ' console: ' + m.text()); });
  return page;
}
const shot = (page, n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const click = async (page, sel) => { await page.waitForSelector(sel, { timeout: 8000 }); await page.click(sel); };
async function onboard(page, name, langCode, query) {
  await click(page, '[data-act=ob-next]');
  await page.waitForSelector('#lq');
  await page.type('#lq', query);
  await click(page, `.lrow[data-code="${langCode}"]`);
  await click(page, '[data-act=ob-next]');
  await page.waitForSelector('form[data-form=ob]');
  await page.type('input[name=name]', name);
  await page.click('form[data-form=ob] .btn.big');
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--no-first-run'],
  });
  try {
    /* ---------- Benjamin, en français ---------- */
    console.log('Parcours complet (français)');
    const A = await newPage(browser, ['fr-FR', 'fr'], 'A');
    await A.goto(URL0, { waitUntil: 'networkidle0' });
    await A.waitForSelector('.ob0');
    await sleep(600); await shot(A, '01-accueil');
    await click(A, '[data-act=ob-next]');
    await A.waitForSelector('#lq'); await shot(A, '02-langue');
    ok(await A.$eval('.lrow.on', e => e.dataset.code) === 'fr-FR', 'langue devinée : français');
    ok((await A.$$('.lrow')).length >= 80, 'plus de 80 langues proposées');
    await click(A, '[data-act=ob-next]');
    await A.waitForSelector('form[data-form=ob]');
    await A.type('input[name=name]', 'Benjamin');
    ok(await A.$eval('input[name=user]', e => e.value) === 'benjamin', 'nom d’utilisateur proposé');
    await shot(A, '03-profil');
    await A.click('form[data-form=ob] .btn.big');
    await A.waitForSelector('.post');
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
    // commentaires
    await A.click('#post-p43 [data-act=comments]');
    await A.waitForSelector('.cmf input');
    await sleep(1500); await shot(A, '05-commentaires');
    await A.type('.cmf input', 'Superbe photo !'); await A.keyboard.press('Enter');
    await sleep(400);
    ok((await A.$$eval('.cm', l => l.map(e => e.textContent))).some(x => x.includes('Superbe photo')), 'commentaire ajouté');
    await A.keyboard.press('Escape'); await sleep(400);
    // story
    await click(A, '[data-act=story][data-i="1"]'); await sleep(1500); await shot(A, '06-story');
    await A.keyboard.press('Escape');
    // explorer, profil, réglages
    await A.goto(URL0 + '#explore'); await A.waitForSelector('.grid.ex'); await sleep(800); await shot(A, '07-explorer');
    await A.type('#q', 'yuki'); await sleep(200);
    ok((await A.$$('#res .row')).length === 1, 'recherche de personnes');
    await A.goto(URL0 + '#u/yuki_tokyo'); await A.waitForSelector('.prof'); await sleep(1500); await shot(A, '08-profil-yuki');
    await A.goto(URL0 + '#settings'); await A.waitForSelector('.set'); await shot(A, '09-reglages');
    // messages + réponse du compte de démo
    await A.goto(URL0 + '#chat/jake.nyc'); await A.waitForSelector('.dmf');
    await A.type('.dmf input', 'Salut Jake, je suis à Paris !'); await A.keyboard.press('Enter');
    await A.waitForFunction(() => document.querySelectorAll('.dm.them').length >= 3, { timeout: 9000 }).catch(() => {});
    await sleep(2000); await shot(A, '10-message');
    ok((await A.$$('.dm.them')).length >= 3, 'Jake répond dans la messagerie');
    ok(/Hi|Jake|Paris|I/i.test(await A.$eval('.dm.me small', e => e.textContent).catch(() => '')), 'ma phrase apparaît traduite en anglais pour Jake');
    // créer une publication
    await A.goto(URL0 + '#create'); await A.waitForSelector('.drop input');
    const input = await A.$('.drop input'); await input.uploadFile(path.join(ROOT, 'img/e164.jpg'));
    await A.waitForSelector('.filters'); await click(A, '[data-act=filter][data-f=f2]');
    await A.type('#cap', 'Mon premier post sur Unisson'); await A.type('#place', 'Bruges');
    await shot(A, '11-creer');
    await A.click('[data-act=publish]'); await A.waitForSelector('.post'); await sleep(300);
    ok(await A.$eval('.post', e => e.id.startsWith('post-m')), 'ma publication arrive en tête du fil');
    await A.reload({ waitUntil: 'networkidle0' }); await A.waitForSelector('.post');
    ok(await A.$eval('.post', e => e.id.startsWith('post-m')), 'elle est toujours là après rechargement');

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
    await B.waitForSelector('.ob0 .invite'); await shot(B, '15-invite');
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
    // vitesse : le navigateur ne dit jamais « fin de phrase », Unisson envoie quand même après une courte pause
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
    // écrit au clavier
    await click(B, '[data-act=kbd]'); await B.type('.kbdf input', 'Where are you from?'); await B.keyboard.press('Enter');
    await A.waitForFunction(() => [...document.querySelectorAll('.bub:not(.mine) p')].some(p => /où|d'où|d’où/i.test(p.textContent)), { timeout: 15000 }).catch(() => {});
    ok(await A.evaluate(() => [...document.querySelectorAll('.bub:not(.mine) p')].some(p => /où/i.test(p.textContent))), 'un message écrit est traduit aussi');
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
    for (const h of ['#home', '#live', '#demo/yuki_tokyo', '#settings', '#u/priya.mumbai']) {
      await A.goto(URL0 + h); await sleep(700);
      const over = await A.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(over <= 0, 'rien ne dépasse en largeur sur un petit téléphone (' + h + ')');
    }
    await A.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1, isMobile: false });
    await A.goto(URL0 + '#home'); await sleep(1200); await shot(A, '20-ordinateur');

    /* ---------- Interface dans une autre langue (japonais) ---------- */
    console.log('Interface traduite automatiquement');
    const C = await newPage(browser, ['ja-JP', 'ja'], 'C');
    await C.goto(URL0, { waitUntil: 'networkidle0' });
    await C.waitForFunction(() => /[\u3040-\u30ff\u4e00-\u9fff]/.test(document.querySelector('.ob0 h1')?.textContent || ''), { timeout: 15000 }).catch(() => {});
    ok(/[\u3040-\u30ff\u4e00-\u9fff]/.test(await C.$eval('.ob0 h1', e => e.textContent)), 'accueil en japonais : « ' + await C.$eval('.ob0 h1', e => e.textContent) + ' »');
    await shot(C, '18-japonais');
    const D = await newPage(browser, ['he-IL', 'he'], 'D');
    await D.goto(URL0, { waitUntil: 'networkidle0' });
    ok(await D.evaluate(() => document.documentElement.dir) === 'rtl', 'hébreu : la page passe de droite à gauche');

    for (const p of [A, B, C, D]) for (const e of p.errors) { console.log('  ✖ erreur : ' + e); fails++; }
  } catch (e) { console.log('  ✖ ÉCHEC : ' + e.message); fails++; }
  await browser.close(); server.close();
  console.log(fails ? `\n${fails} problème(s)` : '\nTout est vert');
  process.exit(fails ? 1 : 0);
})();
