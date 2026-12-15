// Multichat — les brouillons : des photos et des vidéos qu'on veut publier mais qui ne sont pas finies. Gardés sur
// l'appareil seulement (rien n'est envoyé tant qu'on ne publie pas), à reprendre là où on s'était arrêté : le média,
// le filtre, la légende, le lieu, ce qui est dit dans la vidéo.
//
// Deux fiches par brouillon : une légère (aperçu, légende, filtre : de quoi afficher la liste d'un coup) et une lourde
// (la photo en pleine taille, la vidéo), lue seulement quand on reprend le brouillon. Pour une modification de la légende
// seule, la lourde n'est pas réécrite (une vidéo fait des dizaines de Mo).
// makeDrafts(store) : store = { metas(), get(id), put(meta, heavy|null), del(id), clear() } ; celui de l'appareil est
// draftDb dans js/media.js (les tests en donnent un en mémoire).

export const DRAFT_MAX = 30;
const newId = () => 'dr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function makeDrafts(store) {
  return {
    // les plus récents d'abord
    async list() { return (await store.metas()).sort((a, b) => (b.ts || 0) - (a.ts || 0)); },
    // cr : la publication en cours d'écriture (voir CR dans app.js) ; getThumb : fabrique l'aperçu, appelé seulement si le
    // média a changé. Rend { ok: true, id } ou { ok: false, why: 'full' | 'space' }
    async save(cr, getThumb) {
      const id = cr.draft || newId();
      if (!cr.draft && (await store.metas()).length >= DRAFT_MAX) return { ok: false, why: 'full' };
      const st = cr.stored, same = !!st && st.id === id && st.video === cr.video && st.img === cr.img && st.gimg === cr.gimg;
      const thumb = same ? st.thumb : String(await getThumb?.().catch(() => '') || '');
      const meta = {
        id, ts: Date.now(), kind: cr.video ? 'vid' : 'img', thumb, w: cr.w || 0, h: cr.h || 0, ms: cr.ms || 0,
        text: String(cr.text || '').slice(0, 1000), place: String(cr.place || '').slice(0, 60), grade: cr.grade || '',
        said: Array.isArray(cr.said) && cr.said.length ? cr.said : undefined,
      };
      const heavy = same ? null : { id, img: cr.img || '', gimg: cr.gimg || '', video: cr.video || null };
      try { await store.put(meta, heavy); } catch { return { ok: false, why: 'space' }; }
      cr.draft = id; cr.stored = { id, video: cr.video, img: cr.img, gimg: cr.gimg, thumb };
      return { ok: true, id };
    },
    // le brouillon prêt à être repris (l'état de l'écran de création), ou null s'il n'est plus là
    async open(id) {
      const r = await store.get(id);
      if (!r?.meta || !r.heavy || (!r.heavy.img && !r.heavy.video)) return null;
      const { meta, heavy } = r, video = heavy.video || null;
      return {
        img: heavy.img, gimg: heavy.gimg || '', video, vurl: '', w: meta.w, h: meta.h, ms: meta.ms, filter: '', grade: meta.grade || '',
        text: meta.text || '', place: meta.place || '', said: meta.said, redub: null, auto: null,
        draft: id, stored: { id, video, img: heavy.img, gimg: heavy.gimg || '', thumb: meta.thumb },
      };
    },
    del: id => store.del(id),
    clear: () => store.clear(),
  };
}
