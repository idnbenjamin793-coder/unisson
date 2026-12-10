# Audit technique — 8 décembre 2026

Point de départ : le dépôt tel qu'il était au commit `be1f96a` (stories : j'aime et commentaires).
Méthode : lecture du code, tests automatiques (Node), essais dans Edge sans écran, mesures réelles (`BENCHMARKS.md`).

## Ce qui marche réellement (vérifié)

- Salons et appels traduits entre vraies personnes, par trois relais publics ; voix traduite ; mains libres.
- Fil, stories, amis proches, messages privés, « Vu », j'aime et commentaires entre vrais comptes, sans serveur.
- Lecture de texte sur photo (Tesseract) et transcription des vidéos (Whisper) sur l'appareil.
- Interface en 73 langues. 124 tests automatiques (`npm test`).
- Chaîne complète mesurée : **envoi → le son démarre chez l'autre : 755 ms médiane, 1,24 s p95**, plus la reconnaissance vocale.

## Ce qui est une démo (et désormais affiché comme tel)

- Les 12 comptes de `data.js` (Jake, Yuki, Carlos…), leurs publications, stories, abonnés : marqués **« Démo »**.
- Salons et appels de démonstration : déjà annoncés comme simulés.

## Constats, par gravité

| # | Constat | Gravité | Statut |
|---|---|---|---|
| 1 | Codes de salons privés : ≈ 45 bits, SHA-256 sans dérivation lente, sur relais publics → cassables hors ligne | haute | **documenté**, correction à décider (change le protocole) |
| 2 | Traduction et voix dépendent d'adresses Google **non officielles**, sans contrat | haute (produit) | documenté ; contrat de service prêt pour une API officielle |
| 3 | Le texte des phrases traduites part en clair chez Google / MyMemory | moyenne (vie privée) | documenté ; à dire dans la politique de confidentialité |
| 4 | Clé secrète ECDH lisible dans localStorage | moyenne | **corrigé** (CryptoKey non exportable, IndexedDB) |
| 5 | Dépendances CDN non épinglées (tesseract core `@6`, modèle Whisper « dernier ») | moyenne | **corrigé** |
| 6 | Comptes de démo pas marqués individuellement | moyenne (honnêteté) | **corrigé** |
| 7 | N'importe qui peut effacer du contenu retenu | moyenne | documenté ; demande un serveur |
| 8 | Pas de comptes, noms non réservés, âge déclaratif | moyenne | documenté ; demande un serveur |
| 9 | Signalements non transmis (pas de modération) | haute avant lancement public | documenté ; demande un serveur |
| 10 | Aucune mesure de latence | moyenne | **corrigé** (mesures dans l'app + banc) |
| 11 | Pas de fichier LICENSE ; propriété du code non écrite ; origine de `vid/*.mp4` inconnue | haute (juridique) | documenté (`DEPENDENCIES.md`) ; à régler entre associés |
| 12 | Les tests de `board.js` ne se terminaient pas sous Node (minuteries) | faible | **corrigé** |

## Observations de mesure à creuser

- Dans une vraie conversation, la traduction varie de 86 ms à 1 s, contre ≈ 110 ms en enchaîné. Cause non établie.
- Depuis Node, Google refuse l'adresse 1 (429) alors que le navigateur passe : les mesures valables sont celles du navigateur.
- La voix en ligne exige `<meta name="referrer" content="no-referrer">` (vérifié) : ne pas l'enlever d'`index.html`.

## Priorités proposées

Sans budget (possible tout de suite) :
1. Décider de la correction n° 1 (codes plus longs + dérivation lente, avec transition pour les anciens liens).
2. Mesurer sur de vrais téléphones (`unMetrics`) avant d'optimiser quoi que ce soit.
3. Régler le n° 11 (licence, propriété, vidéos).

Avec budget (voir `ARCHITECTURE.md`, « Vers une version lancement ») : relais à nous, comptes, traduction officielle via
notre serveur, modération, TURN.

## Documents

- `BENCHMARKS.md` : chiffres mesurés et comment les refaire.
- `ARCHITECTURE.md` : modules, chaîne de traduction, contrat du service de traduction, étapes suivantes.
- `SECURITY.md` : ce qui est protégé, faiblesses connues, ce qui a changé.
- `DEPENDENCIES.md` : ce qui est à nous, bibliothèques et services externes, licences.
