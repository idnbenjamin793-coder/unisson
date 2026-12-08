// Prépare js/topics.js : l'empreinte CLIP de chaque sujet (à partir de phrases en anglais) et celle des publications
// de démo. Lancé une fois, ici ; les utilisateurs n'en ont pas besoin (seul le modèle « image » tourne chez eux).
//   node tools/see-build.cjs            → écrit js/topics.js
//   node tools/see-build.cjs --compare  → compare aussi les versions allégées du modèle (q4, q8) à la complète
// Il faut puppeteer-core (npm ci) et Microsoft Edge ; le modèle se télécharge depuis Hugging Face.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const puppeteer = require(path.join(ROOT, 'node_modules/puppeteer-core'));
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

// les sujets : un mot-clé (pour les textes de l'interface : tp.<clé>) et quelques façons de le dire
const TOPICS = {
  food: ['food', 'a delicious dish', 'a meal on a plate', 'street food', 'ramen noodles'],
  cooking: ['someone cooking in a kitchen', 'a recipe being prepared', 'baking a cake'],
  coffee: ['a cup of coffee', 'a cafe', 'a latte with latte art', 'a cup of tea'],
  travel: ['travel', 'a famous tourist landmark', 'a tourist on vacation', 'an old historic town'],
  city: ['a city street', 'a city skyline', 'modern architecture', 'a bridge in a city at night'],
  nature: ['a nature landscape', 'mountains', 'a forest', 'a waterfall', 'a lake'],
  beach: ['a beach', 'the sea', 'ocean waves', 'a tropical island'],
  sky: ['a sunset', 'a sunrise', 'the night sky with stars', 'dramatic clouds'],
  snow: ['snow', 'a winter landscape', 'skiing'],
  flowers: ['flowers', 'cherry blossoms', 'a garden'],
  animals: ['an animal', 'wildlife', 'a bird'],
  pets: ['a cat', 'a dog', 'a pet'],
  sport: ['sports', 'a football match', 'basketball', 'a stadium'],
  fitness: ['a gym workout', 'running', 'yoga'],
  music: ['a concert', 'a musician playing an instrument', 'a guitar', 'a crowd at a music festival'],
  dance: ['people dancing', 'a dancer', 'samba dancers'],
  party: ['a party', 'nightlife', 'friends celebrating'],
  fashion: ['fashion', 'a stylish outfit', 'clothes'],
  beauty: ['makeup', 'a hairstyle', 'skincare products'],
  art: ['a painting', 'street art graffiti', 'an art museum', 'a sculpture'],
  home: ['interior design', 'a cozy living room', 'home decor'],
  cars: ['a car', 'a motorcycle', 'a road trip on a highway'],
  tech: ['technology gadgets', 'a laptop computer', 'a smartphone'],
  gaming: ['video games', 'a gaming setup', 'a game controller'],
  books: ['books', 'reading', 'studying', 'a library'],
  family: ['a family', 'children playing', 'a baby'],
  people: ['a selfie', 'a portrait of a person', 'a group of friends smiling'],
  culture: ['a traditional festival', 'a religious temple', 'a cultural celebration', 'a market'],
};
const DEMO = ['p43', 'p82', 'p158', 'p184', 'p108', 'p42', 'p174', 'p116', 'p179', 'p75', 'p145', 'p142'];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.mp4': 'video/mp4' };
function serve() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      if (q.url.startsWith('/__see')) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!doctype html><meta charset="utf-8"><title>see</title>'); }
      const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => res(s));
  });
}
// int8 + base64 : 512 nombres → 684 caractères (l'échelle n'a pas d'importance : on renormalise en lisant)
function pack(v) {
  const m = Math.max(...v.map(Math.abs)) || 1, b = Buffer.alloc(v.length);
  v.forEach((x, i) => b.writeInt8(Math.max(-127, Math.min(127, Math.round(x / m * 127))), i));
  return b.toString('base64');
}
const unit = a => { const s = Math.sqrt(a.reduce((t, x) => t + x * x, 0)) || 1; return a.map(x => x / s); };
const dot = (a, b) => a.reduce((t, x, i) => t + x * b[i], 0);

(async () => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}/`;
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new', protocolTimeout: 900000 });
  const p = await b.newPage();
  p.on('console', m => { if (m.type() === 'error') console.error('page:', m.text()); });
  await p.goto(base + '__see');
  // dans la page : le même outil que chez les utilisateurs (js/see.worker.js)
  await p.evaluate(() => {
    const w = new Worker('/js/see.worker.js'); let n = 0; const wait = new Map();
    w.onmessage = ({ data }) => { if (data.type === 'done' || data.type === 'fail') { wait.get(data.id)?.(data); wait.delete(data.id); } };
    window.ask = msg => new Promise(r => { const id = ++n; wait.set(id, r); w.postMessage({ ...msg, id }); });
    window.blobOf = async u => (await fetch(u)).blob();
  });
  const call = async (msg, urls) => {
    const r = await p.evaluate(async (msg, urls) => window.ask({ ...msg, frames: urls ? await Promise.all(urls.map(blobOf)) : undefined }), msg, urls);
    if (r.type === 'fail') throw new Error(r.msg);
    return r.embs;
  };
  console.log('sujets : texte → empreinte (modèle complet)…');
  const topics = [];
  for (const [k, list] of Object.entries(TOPICS)) {
    const e = await call({ texts: list.map(x => `a photo of ${x}.`), dtype: 'fp32' });
    topics.push([k, unit(e[0].map((_, i) => e.reduce((s, v) => s + v[i], 0)))]);
  }
  const imgs = DEMO.map(id => `/img/${id}.jpg`);
  console.log('publications de démo : image → empreinte (modèle complet)…');
  const full = await call({ dtype: 'fp32' }, imgs);
  const label = v => topics.map(([k, t]) => [k, dot(v, t)]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, s]) => `${k} ${s.toFixed(3)}`).join(', ');
  DEMO.forEach((id, i) => console.log(`  ${id}: ${label(full[i])}`));
  if (process.argv.includes('--compare')) {
    for (const dt of ['q8', 'q4']) {
      const t0 = Date.now(), e = await call({ dtype: dt }, imgs);
      const sims = e.map((v, i) => dot(v, full[i]));
      const same = e.filter((v, i) => label(v).split(' ')[0] === label(full[i]).split(' ')[0]).length;
      console.log(`  ${dt} : ressemblance à la version complète ${Math.min(...sims).toFixed(3)} (pire) / ${(sims.reduce((a, b) => a + b) / sims.length).toFixed(3)} (moyenne) ; même premier sujet ${same}/${e.length} ; ${Date.now() - t0} ms`);
    }
  }
  const out = `// Généré par tools/see-build.cjs (CLIP ViT-B/32, OpenAI, licence MIT) : ne pas modifier à la main.
// TOPICS : l'empreinte de chaque sujet, tirée de quelques phrases en anglais. DEMO_EMB : celle des publications de démo.
// Une empreinte = 512 nombres, en int8 puis base64.
export const TOPICS = [
${topics.map(([k, v]) => `  ['${k}', '${pack(v)}'],`).join('\n')}
];
export const DEMO_EMB = {
${DEMO.map((id, i) => `  ${id}: '${pack(full[i])}',`).join('\n')}
};
`;
  fs.writeFileSync(path.join(ROOT, 'js/topics.js'), out);
  console.log('écrit : js/topics.js');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
