// Apparence (Réglages → Apparence) : jour, nuit ou comme le téléphone, et les couleurs d'ambiance.
// Un script à part, pas un module : il passe avant le premier affichage, pour qu'il n'y ait pas d'éclair clair la nuit.
// Les choix sont gardés avec les autres réglages (un.v1 → set.theme, set.pal) ; js/app.js appelle mcLook() après un changement.
(() => {
  // la couleur de la barre du téléphone pour chaque ambiance : [jour, nuit] (= --bg dans css/app.css)
  const BAR = { blue: ['#DFE3F6', '#0D1222'], sunset: ['#F7E4DC', '#1B1016'], lagoon: ['#DAEFEA', '#08191A'], rose: ['#F5E2F1', '#190D1C'] };
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    let set = {};
    try { set = JSON.parse(localStorage.getItem('un.v1') || '{}')?.set || {}; } catch { /* stockage fermé : comme le téléphone */ }
    const night = set.theme === 'dark' || (set.theme !== 'light' && dark.matches);
    const pal = Object.hasOwn(BAR, set.pal) ? set.pal : 'blue';
    const root = document.documentElement;
    root.classList.toggle('night', night);
    root.dataset.pal = pal;
    for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = BAR[pal][night ? 1 : 0];
  };
  apply();
  dark.addEventListener?.('change', apply); // le téléphone passe en mode nuit pendant que l'appli est ouverte
  globalThis.mcLook = apply;
})();
