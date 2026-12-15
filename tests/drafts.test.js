// Les brouillons (js/drafts.js) : une publication pas finie est gardée avec tout ce qu'on y avait fait, reprise telle
// quelle, et la vidéo n'est pas réécrite quand seule la légende change. Stockage en mémoire (celui de l'appareil est testé
// de bout en bout, dans Edge : tests/e2e.cjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDrafts, DRAFT_MAX } from '../js/drafts.js';

function memStore({ failPut = false } = {}) {
  const metas = new Map(), heavy = new Map(), log = [];
  return {
    log, metas, heavy,
    metas: async () => [...metas.values()].map(m => ({ ...m })),
    async get(id) { return { meta: metas.get(id), heavy: heavy.get(id) }; },
    async put(m, h) { if (failPut) throw new Error('QuotaExceededError'); log.push(h ? 'meta+heavy' : 'meta'); metas.set(m.id, m); if (h) heavy.set(h.id, h); },
    async del(id) { metas.delete(id); heavy.delete(id); },
    async clear() { metas.clear(); heavy.clear(); },
  };
}
const photo = (o = {}) => ({ img: 'data:image/jpeg;base64,AAAA', w: 800, h: 1000, filter: '', text: 'Mon chat', place: 'Bruges', grade: 'gold', gimg: 'data:image/jpeg;base64,BBBB', ...o });
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('une photo gardée en brouillon est reprise telle quelle : légende, lieu, filtre, image', async () => {
  const store = memStore(), d = makeDrafts(store), cr = photo();
  const r = await d.save(cr, async () => 'data:image/jpeg;base64,THUMB');
  assert.equal(r.ok, true);
  assert.equal(cr.draft, r.id, 'la publication sait de quel brouillon elle vient');
  const [m] = await d.list();
  assert.deepEqual([m.kind, m.thumb, m.text, m.place, m.grade, m.w, m.h], ['img', 'data:image/jpeg;base64,THUMB', 'Mon chat', 'Bruges', 'gold', 800, 1000]);
  const back = await d.open(r.id);
  assert.equal(back.img, cr.img); assert.equal(back.gimg, cr.gimg); assert.equal(back.grade, 'gold');
  assert.equal(back.text, 'Mon chat'); assert.equal(back.place, 'Bruges'); assert.equal(back.video, null);
  assert.equal(back.draft, r.id); assert.equal(back.vurl, ''); assert.equal(back.redub, null); assert.equal(back.auto, null);
});

test('une vidéo gardée en brouillon garde sa vidéo, sa durée et ce qui y est dit', async () => {
  const store = memStore(), d = makeDrafts(store), video = new Blob(['x'.repeat(2000)], { type: 'video/mp4' });
  const said = [[0.4, 'Bonjour à tous.'], [3.1, 'Je suis à Paris.']];
  const cr = { img: 'data:image/jpeg;base64,POSTER', video, w: 720, h: 1280, ms: 7400, said, text: '', place: '' };
  const r = await d.save(cr, async () => 'T');
  const [m] = await d.list();
  assert.equal(m.kind, 'vid'); assert.equal(m.ms, 7400); assert.deepEqual(m.said, said);
  const back = await d.open(r.id);
  assert.equal(back.video, video); assert.equal(back.ms, 7400); assert.deepEqual(back.said, said);
});

test('la légende seule change : la vidéo n’est pas réécrite, l’aperçu n’est pas refait', async () => {
  const store = memStore(), d = makeDrafts(store), video = new Blob(['x'], { type: 'video/mp4' });
  const cr = { img: 'data:image/jpeg;base64,POSTER', video, w: 720, h: 1280, ms: 3000, text: 'v1' };
  let thumbs = 0; const thumb = async () => { thumbs++; return 'T' + thumbs; };
  await d.save(cr, thumb);
  cr.text = 'v2 : une légende plus longue';
  await d.save(cr, thumb);
  assert.deepEqual(store.log, ['meta+heavy', 'meta']);
  assert.equal(thumbs, 1);
  assert.equal((await d.list()).length, 1, 'le même brouillon, pas un deuxième');
  assert.equal((await d.list())[0].text, 'v2 : une légende plus longue');
  assert.equal((await d.list())[0].thumb, 'T1');
  // un autre média pour le même brouillon : tout est réécrit, l'aperçu aussi
  cr.video = new Blob(['y'], { type: 'video/mp4' });
  await d.save(cr, thumb);
  assert.deepEqual(store.log, ['meta+heavy', 'meta', 'meta+heavy']);
  assert.equal(thumbs, 2);
  assert.equal((await d.list()).length, 1);
});

test('un brouillon repris puis gardé de nouveau reste le même brouillon', async () => {
  const store = memStore(), d = makeDrafts(store);
  const first = photo(); const { id } = await d.save(first, async () => 'T');
  const again = await d.open(id);
  again.text = 'Légende corrigée';
  assert.equal((await d.save(again, async () => { throw new Error('pas besoin de refaire l’aperçu'); })).id, id);
  assert.equal((await d.list()).length, 1);
  assert.equal((await d.list())[0].text, 'Légende corrigée');
  assert.deepEqual(store.log, ['meta+heavy', 'meta']);
});

test('la liste : les plus récents d’abord ; supprimer et tout effacer', async () => {
  const store = memStore(), d = makeDrafts(store);
  const a = await d.save(photo({ text: 'a' }), async () => 'T'); await sleep(3);
  const b = await d.save(photo({ text: 'b' }), async () => 'T'); await sleep(3);
  const c = await d.save(photo({ text: 'c' }), async () => 'T');
  assert.deepEqual((await d.list()).map(x => x.text), ['c', 'b', 'a']);
  await d.del(b.id);
  assert.deepEqual((await d.list()).map(x => x.text), ['c', 'a']);
  assert.equal(await d.open(b.id), null, 'supprimé : plus là');
  assert.ok(!store.heavy.has(b.id), 'sa photo non plus');
  await d.clear();
  assert.deepEqual(await d.list(), []);
  assert.ok(a.id && c.id);
});

test(`au plus ${DRAFT_MAX} brouillons : le suivant est refusé, mais on peut encore modifier ceux qui existent`, async () => {
  const store = memStore(), d = makeDrafts(store), mine = [];
  for (let i = 0; i < DRAFT_MAX; i++) { const cr = photo({ text: 'n' + i }); assert.equal((await d.save(cr, async () => 'T')).ok, true); mine.push(cr); }
  const extra = photo({ text: 'de trop' });
  assert.deepEqual(await d.save(extra, async () => 'T'), { ok: false, why: 'full' });
  assert.equal(extra.draft, undefined);
  assert.equal((await d.list()).length, DRAFT_MAX);
  mine[3].text = 'modifié';
  assert.equal((await d.save(mine[3], async () => 'T')).ok, true);
  assert.equal((await d.list()).length, DRAFT_MAX);
});

test('plus de place sur l’appareil : refusé proprement, rien n’est à moitié écrit', async () => {
  const store = memStore({ failPut: true }), d = makeDrafts(store), cr = photo();
  assert.deepEqual(await d.save(cr, async () => 'T'), { ok: false, why: 'space' });
  assert.equal(cr.draft, undefined, 'la publication n’est pas marquée comme gardée');
  assert.equal(cr.stored, undefined);
  assert.deepEqual(await d.list(), []);
});

test('un brouillon abîmé (sa fiche lourde manque) n’est pas repris', async () => {
  const store = memStore(), d = makeDrafts(store);
  const { id } = await d.save(photo(), async () => 'T');
  store.heavy.delete(id);
  assert.equal(await d.open(id), null);
  assert.equal(await d.open('inconnu'), null);
});
