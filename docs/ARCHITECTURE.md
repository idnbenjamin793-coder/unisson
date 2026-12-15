# Architecture

## Aujourd'hui : une application web sans serveur

Une PWA en JavaScript sans framework, servie en fichiers statiques (GitHub Pages). Tout tourne sur l'appareil ; le réseau
sert à trois choses : relayer des messages chiffrés (MQTT public), traduire (Google, non officiel), télécharger des outils
(jsDelivr).

```
 Téléphone A                                   Relais MQTT publics (x3)                Téléphone B
 ───────────                                   ────────────────────────                ───────────
 micro → reconnaissance vocale (navigateur)
       → phrase finie (0,6 s stable)
       → chiffrement AES-GCM ───────────────►  EMQX / HiveMQ / shiftr  ──────────────► déchiffrement
                                               (le premier arrivé gagne)               → traduction (Google → MyMemory → Chrome)
                                                                                       → voix (système, ou Google en ligne)
```

Mesuré (voir `BENCHMARKS.md`) : envoi → le son démarre chez B = **755 ms** (médiane), **1,24 s** (p95), plus le temps de la
reconnaissance vocale chez A.

### Modules (`js/`)

| Module | Rôle | Dépend de |
|---|---|---|
| `app.js` (5 200 lignes) | écrans, état, assemblage de tout le reste | tous |
| `look.js` | apparence (jour, nuit ou comme le téléphone ; ambiances de couleur), appliquée avant le premier affichage ; script classique, pas un module | — |
| `splash.js` | l'ouverture : relief 3D du logo, ciel animé sur un canvas (le mouvement est en CSS) ; un toucher la passe ; script classique | — |
| `voice.js` | langues, **traduction** (en ligne : la traduction de Chrome sur l'appareil, puis Google, avec notre moteur en relais qui démarre si internet tarde ; les phrases demandées au même moment partent en une seule demande, `viaGoogleBatch` ; hors connexion ou « seulement sur l'appareil » : notre moteur d'abord), lecture à voix haute (`Speaker`), micro (`Listener`), phrases prêtes traduites d'un coup (`pretranslate`) | `idioms.js` |
| `qr.js` | QR code (norme ISO/IEC 18004, mode octets, niveau M, versions 1 à 40) en SVG, pour « Inviter » ; écrit ici, la page n'accepte pas de script d'ailleurs | — |
| `idioms.js` | expressions remplacées par leur sens avant traduction | — |
| `net.js` | client MQTT, `Bus` (3 relais), `Room` (salon chiffré), validation des messages ; `parseNet` (lecture du JSON reçu, clés piégées retirées) et `Shape` (une forme attendue ne valide que du texte), utilisés par tous les filtres | `timbre.js` |
| `board.js` | fil, stories, messages privés, amis proches et abonnés (messages retenus + ECDH) ; depuis la v39, tout ce qui est publié est signé (ECDSA, lié au sujet), effacements signés, empreinte de chaque morceau, un nom d'utilisateur = un compte | `net.js`, `seed.js` |
| `taste.js` | ordre du fil « pour toi » (pur, testé sous Node) | — |
| `see.js` + `see.worker.js` | empreinte CLIP d'une photo ou vidéo, sur l'appareil | transformers.js (CDN) |
| `topics.js` | généré par `tools/see-build.cjs` : empreintes des 28 sujets et des publications de démo | — |
| `rtc.js` | appels vidéo WebRTC en maillage | — |
| `timbre.js` | voix ressemblante (hauteur, débit) | — |
| `media.js` | IndexedDB (publications, médias, clés, **brouillons** : base à part `unisson-drafts`), enregistrement, compression | — |
| `drafts.js` | **brouillons** : une publication pas finie gardée sur l'appareil (fiche légère + fiche lourde, au plus 30), reprise telle quelle ; la logique seule, le stockage est `draftDb` de `media.js` | — |
| `stt.js` + `stt.worker.js` | Whisper sur l'appareil (vidéos) | transformers.js (CDN) |
| `hub.js` | sert depuis l'appareil les vérifications de fichiers que transformers.js 4.3.2 fait sur internet au démarrage d'un modèle (sans la version figée) : nos moteurs marchent hors connexion ; chaque worker y épingle la version de ses modèles (`pin`), et le fichier gardé est trouvé directement, sans lister la réserve (Safari relit alors tous les fichiers : 3,4 s par vérification) ; redirige nos propres modèles (`multichat/…`) vers notre site (`models/`) ; choisit le nombre de fils de calcul (`threadsFor`/`useCores` : 3 sur les appareils Apple, qui annoncent moins de cœurs qu'ils n'en ont) ; utilisé par les quatre workers qui chargent des modèles | — |
| `asr.js` + `asr.worker.js` | **notre reconnaissance de la voix**, sur l'appareil : notre détecteur de parole (`Vad` : tranches de 20 ms, bruit de fond appris, phrase après 500 ms de silence, longue phrase coupée à une petite pause après 7 s), son du micro ramené à 16 kHz, Whisper « Rapide » (tiny) ou « Précis » (base) ; `OwnListener` a le même fonctionnement que `Listener` (voice.js), et l'appli choisit l'un ou l'autre (`makeListener`) | transformers.js (CDN), modèles Whisper (Hugging Face) |
| `mt.js` + `mt.worker.js` | **notre moteur de traduction**, sur l'appareil : chemins entre langues (direct, sinon par l'anglais ; l'hébreu par l'espagnol), téléchargement des langues à la demande, découpage en phrases, mise en veille ; modèles libres OPUS-MT aux versions figées ; couche de sortie préparée au chargement pour les deux premiers modèles Xenova (`disable_quant_qdq`, deux fois plus rapide) | transformers.js (CDN), modèles OPUS-MT (Xenova sur Hugging Face ; l'hébreu : nos conversions, dans `models/` sur notre site) |
| `ocr.js` + `ocr.worker.js` | lecture de texte sur photo | tesseract.js (CDN) |
| `fx.js` | caméra : rendus de couleur (WebGL), effets réalistes sur le visage (maillage MediaPipe), flou d'arrière-plan (découpage MediaPipe), `gradeImage` pour les photos publiées | MediaPipe (CDN) |
| `match.js` | la Rencontre (en pause depuis la v46 ; appariement au hasard) : identité jetable signée par recherche, clé du salon scellée entre les deux personnes | `net.js`, `door.js` |
| `door.js` | salons privés : code de 6 caractères pour frapper, vraie clé à part, envoyée en message privé à qui est accepté | `net.js` |
| `seed.js` | 12 mots de récupération (BIP39) → identifiant (certifié depuis la v39 : empreinte des clés publiques), clés ECDH et de signature, sujet et clé de la sauvegarde chiffrée (HKDF) | `words.js` |
| `words.js` | liste BIP39 anglaise de 2 048 mots (MIT), telle quelle | — |
| `admin.js` | administrateurs écrits dans le code, liste de blocage signée (ECDSA), vérification et fusion | — |
| `metrics.js` | mesures de latence (désactivées par défaut) | — |
| `data.js` | les 12 comptes de démonstration, leurs publications, stories, salons publics et conversations d'exemple | — |
| `search.js` | recherche de personnes sans accents ni majuscules (« Chercher un abonné » dans les messages) | — |
| `i18n.js` + `i18n/*.json` | interface en 73 langues (français et anglais dans `i18n.js`, 71 fichiers) | — |

## Le service de traduction : contrat

La traduction est déjà isolée derrière une seule fonction ; le reste de l'application n'appelle que celle-ci.
Pas de déplacement de code dans cette version : le découpage actuel suffit pour brancher un autre service, et déplacer
600 lignes sans bénéfice mesurable ajouterait du risque.

### Ce que l'application appelle

```js
translate(text, from, to, { keep = true, info } = {}) → Promise<string>
```

- `text` : une phrase (≤ 1 200 caractères dans un salon). `from`, `to` : codes de l'application (`fr-FR`, `he-IL`…).
- Même langue (après `tlOf`) → rend le texte tel quel, sans réseau.
- Cache : mémoire du processus puis `localStorage["un.tx2"]` (≤ 800 entrées). `keep: false` = ne pas garder
  (phrase pas finie, traduite pendant qu'on parle).
- Expressions toutes faites remplacées avant envoi (`plain()`, `idioms.js`).
- Rejette (`Error('translate')`) si tous les services échouent : l'écran affiche alors l'original.
- `info.via` (facultatif) : quel service a répondu (`viaGoogle`, `viaGoogle5`, `viaMyMemory`, `viaChrome`, `mem`, `disk`).

### Ce qu'un service doit fournir

```js
async function viaQuelqueChose(q, s, t) → string | null   // s, t : codes courts (fr, en, iw, zh-CN…)
```

- Rend la traduction, ou `null` / une exception pour passer au suivant.
- Depuis la v56, en ligne (et sans « seulement sur l'appareil ») : `raceOwn` lance `[viaDevice, viaGoogleRelay, viaMyMemory, viaChrome]` et démarre notre moteur en parallèle s'ils n'ont pas répondu après `OWN_HEDGE` (0,3 s pour les sens de `OWN_GOOD`, où il égale Google ; 0,8 s sinon) ou s'ils échouent ; la première réponse gagne. Hors connexion (`navigator.onLine === false`) ou en strict : l'ordre ci-dessous.
- Ordre d'essai : `translators` dans `voice.js` (`[viaOwn, viaDevice, viaGoogleBatch, viaMyMemory, viaChrome]` ; `viaGoogleBatch` regroupe les phrases d'une même tâche par paire de langues, une phrase seule passe par `viaGoogleRelay`). `viaOwn` = notre moteur (`js/mt.js`, branché par `setOwn`), seulement pour une langue téléchargée ; démarré, il a 1,5 s pour répondre ; pas encore démarré, 10 s (il démarre aussi en arrière-plan à l'ouverture de l'appli avec la dernière langue utilisée, `warmLast`, et quand quelqu'un arrive dans une conversation) ; sinon le service suivant répond. `setStrict(true)` (« Traduire seulement sur l'appareil ») : Google et MyMemory ne sont jamais appelés, la voix lue est celle de l'appareil (`speaker.localOnly`), et une langue non téléchargée n'est pas traduite. `viaDevice` = la traduction de Chrome sur l'appareil, seulement si la paire est déjà téléchargée, et au plus 1,2 s (premier chargement du modèle) ; `prepareDevice()` télécharge les paires utiles pendant un geste (chaque toucher), comme Chrome l'exige ; `setDevice(false)` (réglage) remet Google en premier.
- Délai : chaque service se coupe lui-même (8 s). Le relais Google commence par l'adresse la plus rapide ces derniers temps (moyenne glissante de ses temps de réponse ; une adresse en échec passe derrière) et lance l'autre si la première n'a pas répondu en 0,35 s (`HEDGE_MS`, v49 ; avant : 0,9 s). `warm()` ouvre la connexion de celle qui partira d'abord.
- Voix en ligne (téléphones) : dès qu'une traduction est connue (y compris celle, faite d'avance, d'une phrase presque finie), `speaker.prefetch()` fait charger son son par un lecteur de réserve, débloqué au même geste que le lecteur principal ; quand vient son tour, il part sans attendre le réseau (≈ 0,15 à 0,45 s gagnées par phrase). Rien n'est préparé si la voix du système sera utilisée.

### Brancher une API payante plus tard (sans toucher au reste)

1. Un petit serveur à nous expose `POST /translate { q, s, t } → { text }` (il garde la clé de l'API, limite le débit par
   utilisateur, ne conserve pas les textes).
2. Dans `voice.js`, une fonction `viaServer(q, s, t)` en tête de `translators`.
3. `npm run bench:browser` avant / après pour comparer (ajouter `viaServer` à `tools/bench-core.mjs`).

Les services gratuits actuels restent en secours.

## Mesurer

- `npm run bench:browser` : banc reproductible (voir `BENCHMARKS.md`).
- `unMetrics.on()` dans la console : mesures des vraies conversations sur l'appareil, rien n'est envoyé.

## Montée en charge (mesurée le 9 décembre 2026)

Le fil s'abonne à **tous** les profils, publications, j'aime, abonnements et commentaires (`P/p/+`, `P/m/+`, `P/l/+/+`, `P/f/+/+`,
`P/c/+/+`) : chaque ouverture de l'appli reçoit l'historique de tous les comptes. Mesure (`npm run bench:load`, détails dans
`BENCHMARKS.md`) : **≈ 55 Ko par compte** (27 Ko sans vidéo) ; 1 000 comptes ≈ 55 Mo à chaque ouverture, 5 000 ≈ 274 Mo et
10 s de traitement sur un PC. Plafond pratique de cette architecture : **1 000 à 2 000 comptes**. Le salon, lui, n'est pas en
cause (47 000 messages par seconde traités, contre ≈ 150 pour 64 personnes qui parlent).

**Plafond de réception (v45).** Le fil a un budget par relais (`Budget` dans `net.js`, `FEED_BUDGET` dans `board.js` : 96 Mo par fenêtre de 10 minutes, un tiers en économie de données). Au-delà, ses abonnements sont coupés chez ce relais (pause d'1 h, puis 6 h, puis 24 h, gardée d'une ouverture à l'autre), l'appli le dit une fois, et les salons, messages privés et appels continuent. Le plafond pratique reste 1 000 à 2 000 comptes, mais un excès ne vide plus le forfait.

Étapes, chacune utile seule : (1) sans serveur : retirer la photo de profil des en-têtes et des commentaires, charger les
miniatures de vidéos à la demande, ne s'abonner qu'aux personnes suivies et aux derniers jours (calcul : ≈ 13 Ko par compte,
à mesurer ; change le format des messages) ; (2) un serveur léger avec fil par pages ; (3) salons répartis, serveur vidéo.

## Vers une version « lancement » (demande un budget — non commencé)

Par ordre, chaque étape étant utile seule :

1. **Relais temps réel à nous** (MQTT ou WebSocket) avec contrôle d'accès : supprime les faiblesses 3 et 5 de `SECURITY.md`.
2. **Comptes** (authentification) et réservation des noms.
3. **Traduction via notre serveur** (contrat ci-dessus) avec une API officielle ; les adresses Google non officielles
   passent en secours ou disparaissent.
4. **Modération** : réception des signalements, bannissement.
5. **TURN**, puis **serveur vidéo (SFU)** pour les appels à plus de 6.

Ces étapes ne sont pas commencées : il faut des comptes chez des fournisseurs et un budget, décisions qui ne sont pas
techniques.
