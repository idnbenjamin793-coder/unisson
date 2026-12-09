// Recherche de personnes : sans accents ni majuscules (aussi en hébreu, en arabe, en thaï : tous les signes combinants sont ignorés).
// Chaque mot tapé doit se retrouver dans le texte (nom, @nom).
export const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function matches(query, text) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const t = fold(text);
  return words.every(w => t.includes(w));
}
