# Ce qui est à nous, ce qui ne l'est pas

But : savoir exactement ce que l'équipe a écrit, ce qui vient d'ailleurs, et sous quelle licence.
Rien ici n'est présenté comme une invention propriétaire s'il s'agit d'une technologie publique.

## Écrit par l'équipe (dépôt `multichat`)

Tout le code de `js/`, `css/`, `index.html`, `sw.js`, `tools/`, `tests/` : environ 15 000 lignes de JavaScript (dont 11 000 dans `js/`), sans framework
et sans bibliothèque intégrée au dépôt (sauf une liste de mots, voir plus bas). Historique git : Benjamin IDAN et le compte `laviszym-bot`.

Ce qui est propre à Multichat (l'assemblage et les réglages, pas les briques de base) :

| Partie | Fichier | Ce que c'est |
|---|---|---|
| Chaîne parole → traduction → voix | `js/voice.js`, `js/app.js` | envoi de la phrase dès 0,6 s de stabilité, relais entre deux adresses Google, file de lecture qui accélère quand du retard s'accumule, pause du micro pendant la lecture, filtre d'écho |
| Expressions toutes faites | `js/idioms.js` | dictionnaire écrit à la main, 14 langues, remplacé par le sens avant traduction |
| Voix ressemblante | `js/timbre.js` | mesure de la hauteur et du débit de la voix, choix et réglage d'une voix de synthèse proche |
| Salons chiffrés sur relais publics | `js/net.js` | client MQTT minimal écrit à la main, chiffrement AES-GCM des messages |
| Fil, stories, messages privés sans serveur | `js/board.js` | messages « retenus » sur relais publics, chiffrement, clé ECDH par compte, stories « amis proches » et « abonnés » |
| Fil « pour toi » | `js/taste.js`, `js/see.js`, `tools/see-build.cjs` | ordre du fil calculé sur l'appareil (popularité, goût appris des « j'aime » et du temps passé, « j'aime » des proches) ; analyse des photos et vidéos avec CLIP (modèle d'OpenAI, pas le nôtre) |
| Appels vidéo | `js/rtc.js` | WebRTC en maillage (≤ 6 personnes) |
| Mesures | `js/metrics.js`, `tools/bench*` | voir `docs/BENCHMARKS.md` |

Les briques de base (WebRTC, Web Speech API, WebCrypto, MQTT, AES-GCM, ECDH) sont des **standards publics** :
nous les utilisons, nous ne les avons pas inventées.

## Repris tel quel dans le dépôt

| Quoi | Licence | Fichier | Vérification |
|---|---|---|---|
| Liste de mots BIP39 anglaise (2 048 mots, bitcoin/bips) | MIT | `js/words.js` | SHA-256 de la liste = `2f5eed53…dbda`, comme l'officielle ; testé par `tests/seed.test.js` |

## Bibliothèques chargées à la demande (jamais dans le dépôt)

Toutes depuis jsDelivr, **version exacte épinglée** (vérifié le 8/12/2026).

| Bibliothèque | Version | Licence | Usage | Fichier |
|---|---|---|---|---|
| tesseract.js | 6.0.1 | Apache-2.0 | lire le texte d'une photo, sur l'appareil | `js/ocr.js`, `js/ocr.worker.js` |
| tesseract.js-core | 6.1.2 (était `@6`, non épinglé) | Apache-2.0 | moteur de tesseract.js (WebAssembly) | `js/ocr.js` |
| Données de langue Tesseract (`@tesseract.js-data`) | fixée par tesseract.js 6.0.1 | Apache-2.0 | | |
| @huggingface/transformers (transformers.js) | 4.3.2 | Apache-2.0 | faire tourner Whisper et notre moteur de traduction dans le navigateur | `js/stt.worker.js`, `js/mt.worker.js` |
| Modèles de traduction OPUS-MT (Helsinki-NLP, version ONNX Xenova/opus-mt-*, 59 sens de traduction, version allégée q8 ≈ 102 Mo chacun) | une révision figée par modèle (`MODELS` dans `js/mt.js`) | **CC-BY 4.0** (citer : Jörg Tiedemann et Santhosh Thottingal, « OPUS-MT — Building open translation services for the World », EAMT 2020 ; université d'Helsinki) | notre moteur de traduction, sur l'appareil, seulement pour les langues que la personne télécharge | `js/mt.js`, `js/mt.worker.js` |
| Modèle Whisper tiny (onnx-community/whisper-tiny, ≈ 41 Mo) | révision `ff417702` | MIT (OpenAI) | notre reconnaissance de la voix « Rapide », sur l'appareil, seulement si la personne la télécharge | `js/asr.js`, `js/asr.worker.js` |
| Modèle Whisper base (onnx-community/whisper-base) | révision `27a07b4b` (était « la dernière ») | MIT (OpenAI) | écrire ce qui est dit dans une vidéo, sur l'appareil | `js/stt.worker.js` |
| Modèle CLIP ViT-B/32 (Xenova/clip-vit-base-patch32, partie « image », version 4 bits, ≈ 63 Mo) | révision `6b7c5237` | MIT (OpenAI) | ce que montre une photo ou une vidéo, sur l'appareil de celui qui publie | `js/see.worker.js` |
| Modèle CLIP ViT-B/32, partie « texte » | même révision | MIT (OpenAI) | seulement chez nous, une fois, pour préparer `js/topics.js` (jamais chez les utilisateurs) | `tools/see-build.cjs` |
| @mediapipe/tasks-vision | 1.3.0 | Apache-2.0 | effets de visage (caméra) | `js/fx.js` |
| Modèle face_landmarker (float16, v1) | 1 | Apache-2.0 | | `js/fx.js` |
| Police Instrument Serif (Google Fonts) | | SIL OFL 1.1 | titres | `index.html` |

**Pourquoi pas MobileCLIP (Apple), 5 fois plus léger ?** Sa licence (« Apple Machine Learning Research Model ») ne
l'autorise que pour la recherche, pas dans un produit. CLIP est sous licence MIT. Note : la fiche du modèle d'OpenAI
recommande de le tester sur ses propres images avant un usage en production ; c'est ce que font `tests/taste.test.js`
(sujets des publications de démo) et `tools/see-build.cjs --compare` (la version 4 bits retrouve le même premier sujet
que la version complète sur 12 images sur 12 ; ressemblance moyenne 0,97).

Pas de vérification d'intégrité (SRI) possible sur ces chargements dynamiques (`import()`, `Worker`) :
la confiance repose sur jsDelivr. Pour aller plus loin : copier ces fichiers sur notre propre domaine (coût : stockage et
bande passante, ≈ 100 Mo pour Whisper).

## Services externes utilisés en production

| Service | Officiel ? | Contrat | Ce qui y part | Risque |
|---|---|---|---|---|
| Google Traduction `translate.googleapis.com` (client `gtx`) | **non** (adresse interne) | aucun | **le texte des phrases, en clair** | peut être coupé ou limité à tout moment ; conditions d'utilisation de Google |
| Google Traduction `clients5.google.com` (`dict-chrome-ex`) | **non** | aucun | idem | idem |
| Google `translate_tts` (voix en ligne) | **non** | aucun | le texte traduit, en clair | idem |
| MyMemory (`api.mymemory.translated.net`) | oui, gratuit | quota gratuit limité | le texte, en clair (phrases < 480 caractères) | quota journalier |
| Traduction intégrée de Chrome (`Translator`) | oui | | rien ne sort de l'appareil | seulement Chrome récent |
| Relais MQTT publics : EMQX, HiveMQ, shiftr.io | publics de démonstration | aucun | messages **chiffrés** ; métadonnées (sujets, heures, adresse IP) visibles | aucune garantie de service, pas faits pour une production |
| STUN Google et Cloudflare | publics | aucun | adresse IP (normal pour WebRTC) | faible |
| jsDelivr, Hugging Face, Google Storage | publics | | téléchargement des outils ci-dessus | indisponibilité |
| Unsplash via Lorem Picsum | | licence Unsplash | photos de démonstration (auteurs : `img/credits.json`) | faible |

## Points à régler (non techniques)

1. **Aucun fichier LICENSE** dans le dépôt : par défaut, tous droits réservés à leurs auteurs. La propriété du code entre
   les personnes qui l'ont écrit (Benjamin IDAN, le titulaire du compte `laviszym-bot`) n'est écrite nulle part : à formaliser
   (accord entre associés, cession à une société) avant toute levée de fonds ou vente.
2. **Vidéos `vid/*.mp4`** : origine et licence non documentées. À vérifier, ou à remplacer.
3. **Services Google non officiels** : l'usage commercial des adresses internes n'est pas couvert par un contrat. Avant un
   lancement : API officielle (Google Cloud Translation, DeepL, ou autre) via un serveur à nous.
4. **Le nom « Whisper »** et les autres noms de produits appartiennent à leurs propriétaires ; les présenter comme des outils
   utilisés, jamais comme les nôtres.
