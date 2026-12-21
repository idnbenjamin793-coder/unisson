# Mesures de latence (benchmarks)

Tous les chiffres ci-dessous ont été **mesurés**, pas estimés. Résultats bruts : [`docs/bench/`](bench/).
Mesure du 8 décembre 2026, depuis un PC Windows 11 sur une connexion domestique (une seule machine, un seul réseau).
**Ce ne sont pas des chiffres de téléphone ni d'utilisateurs réels** : à refaire sur des appareils et réseaux variés.

## Comment refaire les mesures

| Commande | Ce qu'elle mesure | Fichier écrit |
|---|---|---|
| `npm run bench:browser` | Dans Edge (sans écran) : traduction, voix en ligne, relais MQTT, **chaîne complète** entre deux personnes | `docs/bench/<date>-browser.json` |
| `npm run bench` | Les mêmes services depuis Node (sans voix ni chaîne complète) | `docs/bench/<date>-node.json` |
| Dans l'application : console → `unMetrics.on()` | Les vraies conversations sur cet appareil (voir plus bas) | rien : `unMetrics.summary()`, `unMetrics.dump()` |

Le banc utilise le code de l'application lui-même (`js/voice.js`, `js/net.js`) : ce qui est mesuré est ce qui tourne en production.
Phrases fixes et courtes (style conversation), salon privé à code aléatoire : aucune donnée réelle.

## Résultats — navigateur (Edge 158, sans écran)

### 1. Traduction d'une phrase courte (30 phrases, 10 paires de langues)

| Service | Médiane | p95 | Échecs |
|---|---|---|---|
| Google, adresse 1 (`translate.googleapis.com`, non officielle) | 112 ms | 143 ms | 0 / 30 |
| Google, adresse 2 (`clients5.google.com`, non officielle) | 105 ms | 147 ms | 2 / 30 (réponse vide) |
| MyMemory (secours) | 728 ms | 1 698 ms | 0 / 30 |
| **Chemin réel de l'application** (`translate()` : relais Google 0,9 s, puis secours) | **106 ms** | **210 ms** | **0 / 30** |
| Phrase déjà traduite (mémoire) | < 1 ms | | |

### 2. Voix en ligne (Google `translate_tts`, non officielle) — jusqu'à ce que le son soit prêt

| Langue | Médiane | p95 |
|---|---|---|
| anglais | 135 ms | 190 ms |
| espagnol | 203 ms | 274 ms |
| hébreu | 256 ms | 257 ms |
| français | 263 ms | 435 ms |

(3 essais par langue : indicatif seulement.)

### 3. Relais MQTT publics — aller-retour d'un message (20 messages par relais)

| Relais | Connexion | Aller-retour médian | p95 | Perdus |
|---|---|---|---|---|
| broker.hivemq.com | 1,5 s | 65 ms | 81 ms | 0 |
| public.cloud.shiftr.io | 1,2 s | 69 ms | 71 ms | 0 |
| broker.emqx.io | 3,0 s | 222 ms | 224 ms | 0 |

L'application publie sur les trois à la fois et garde le premier arrivé : c'est le plus rapide qui compte.
La connexion (1 à 3 s) ne se paie qu'une fois, à l'ouverture.

### 4. Chaîne complète : A envoie une phrase → le son démarre chez B (8 phrases, salon privé, vrais relais)

Deux personnes dans la même page : une seule horloge, donc une vraie mesure de bout en bout.

| Étape | Médiane | p95 |
|---|---|---|
| envoi → reçu chez B (chiffrement + relais + déchiffrement) | 68 ms | 78 ms |
| reçu → traduit | 456 ms | 1 006 ms |
| traduit → le son démarre (voix en ligne) | 249 ms | 259 ms |
| **envoi → le son démarre chez B** | **755 ms** | **1 244 ms** |

Ce qui n'est **pas** dans ce chiffre : le temps de la reconnaissance vocale chez A. Aujourd'hui, la phrase part
quand la personne a fini de parler (fin de phrase détectée par le navigateur, ou 600 ms sans changement).
Ce temps dépend de la longueur de la phrase ; il se mesure dans l'application (`first→commit`, voir plus bas).

**Observation non expliquée** : dans la chaîne, la traduction varie de 86 ms à 1 006 ms, alors qu'enchaînée
(tableau 1) elle reste vers 110 ms. Hypothèse non vérifiée : connexion refroidie entre deux phrases espacées de
quelques secondes. À vérifier avant toute optimisation.

## Résultats — Node 26 (même machine)

- Google adresse 1 : **30 / 30 refus « 429 trop de demandes »** depuis Node, alors que le navigateur obtient 30 / 30
  au même moment. Cause non établie. Le chemin réel de l'application n'a pas échoué (relais → adresse 2 → MyMemory).
- Google adresse 2 : médiane 694 ms, 8 / 30 réponses vides (en→iw, en→ja notamment).
- Relais MQTT depuis Node : emqx 77 ms, hivemq 63 ms, shiftr 69 ms (aller-retour médian).

Conclusion : **les chiffres de Node ne représentent pas l'application** ; ceux du navigateur, si.

## Constats utiles

1. **Le relais entre les deux adresses Google fonctionne** : réponses vides et refus sont rattrapés sans échec visible.
2. **La voix en ligne exige `<meta name="referrer" content="no-referrer">`** : sans elle, Google refuse le son
   (vérifié : 12 refus sur 12, puis 12 succès sur 12 avec). `index.html` l'a déjà ; ne pas l'enlever.
3. **Dépendance forte à des services non officiels et gratuits** (Google Traduction, `translate_tts`) :
   aucun contrat, aucune garantie de disponibilité, refus possibles sous charge. C'est le premier risque produit.
4. Le transport (68 ms) n'est pas le problème ; **la traduction et la fin de phrase le sont**.

## Mesure dans l'application (vraies conversations)

Désactivée par défaut. Rien n'est envoyé : les mesures restent dans le navigateur.

```js
unMetrics.on()       // puis recharger, parler dans un salon ou un appel
unMetrics.summary()  // médiane / p95 / max par étape, et quel service a traduit
unMetrics.dump()     // export JSON (les 300 dernières phrases)
unMetrics.clear(); unMetrics.off()
```

Étapes notées (`js/metrics.js`) :

| Côté | Étapes |
|---|---|
| Je parle | `first` (premier mot reconnu) → `commit` (phrase finie) → `sent` |
| J'écoute | `recv` → `tx` (traduite) → `say` (au tour de la voix) → `voice` (le son démarre) → `end` |

Les horloges de deux téléphones ne sont pas comparables : on ne calcule pas d'« envoi chez A → son chez B »
entre deux appareils ; le banc ci-dessus le fait dans une seule page.


## Notre moteur de traduction (13 décembre 2026, v53)

Modèles libres OPUS-MT (version allégée q8), même corpus que le banc de qualité (`tools/quality-corpus.mjs`, 20 phrases,
références écrites par l'assistant de développement : outil de comparaison, pas note absolue). Qualité mesurée sous Node
(transformers.js 4.3.2, processeur) ; Google : banc du 9 décembre.

| Sens | chrF moteur Multichat | chrF Google | Chemin |
|---|---|---|---|
| français → espagnol | 80,1 | 80,6 | direct |
| anglais → français | 72,8 | 74,0 | direct |
| espagnol → français | 66,9 | ≈ 70 | direct |
| français → anglais | 68,7 | 81,3 | direct |
| hébreu → français | 43,0 | 69,3 | multilingue (non retenu) |
| français → hébreu | inutilisable | 72,8 | multilingue (non retenu) |

Dans le navigateur (Edge 159, WebAssembly, ce PC) : téléchargement de français ↔ espagnol (2 modèles, ≈ 204 Mo) en
**92 s** ; ensuite **0,22 à 0,39 s par phrase** une fois le moteur chargé. Démarrage à froid (bibliothèque, moteur de calcul et deux modèles) : **≈ 6 à 7 s** sur ce PC. Depuis la v54, le moteur
démarre en arrière-plan à l'ouverture de l'appli avec la dernière langue utilisée, et la première phrase l'attend jusqu'à
10 s au lieu de partir chez Google (en ligne, avec la v53, les trois premières phrases étaient parties chez Google).
Pas encore mesuré sur un vrai téléphone.

Conclusion (v53) : l'hébreu n'a pas de bon modèle libre prêt pour le navigateur ; il reste traduit par internet. (v58 : nous avons converti
nous-mêmes des modèles hébreux pour le navigateur, voir plus bas.)

## Notre reconnaissance de la voix (14 décembre 2026, v55)

Whisper dans le navigateur (Edge 159, WebAssembly, ce PC), sur une vraie voix française enregistrée (`tests/parle.webm`) :

| Modèle | Taille | 3 s de parole | 6 s de parole | Ce qui est écrit |
|---|---|---|---|---|
| Rapide (whisper-tiny) | ≈ 41 Mo | 1,27 s | 1,52 s | « Bonjour à tous! Je suis appareil et il fait très beau aujourd'hui! » (une erreur) |
| Précis (whisper-base) | ≈ 80 Mo | 2,65 s | 2,99 s | « Bonjour à tous, je suis à Paris et il fait très beau aujourd'hui. » (juste) |

La puce graphique (WebGPU, Intel intégrée) a été essayée : 7,7 s pour 6 s de parole, plus lente que le processeur ; elle
n'est pas utilisée. Essai complet dans l'appli (faux micro qui joue l'enregistrement, salon vide) : modèles téléchargés en
24 s (Rapide) et 26 s (Précis) ; toutes les phrases écrites sur l'appareil, la reconnaissance du navigateur n'a pas servi.
La première phrase arrive ≈ 8 à 10 s après l'entrée dans le salon (démarrage du moteur compris), les suivantes environ
1,5 s (Rapide) ou 3 s (Précis) après la fin de la phrase, plus les 0,5 s de silence qui la terminent. Pas encore mesuré
sur un vrai téléphone (compter deux à trois fois plus).

## Plus rapide, meilleure qualité (14 décembre 2026, v56)

### Plusieurs cœurs (page « isolée » par le service worker)

Même PC (16 cœurs logiques ; le moteur de calcul en prend 4), Edge 159, WebAssembly, même voix enregistrée. Chaque chiffre est
la deuxième exécution (la première prépare le moteur).

| | Un cœur (avant) | Plusieurs cœurs (v56) |
|---|---|---|
| Voix écrite, Rapide, 3 s de parole | 1 318 ms | 589 ms |
| Voix écrite, Rapide, 6 s de parole | 1 558 ms | 764 ms |
| Voix écrite, Précis, 3 s de parole | 2 689 ms | 1 056 ms |
| Voix écrite, Précis, 6 s de parole | 3 032 ms | 1 359 ms |
| Traduction français → espagnol (4 phrases) | 514 / 400 / 336 / 266 ms | 394 / 326 / 277 / 210 ms |

### Première phrase

Un modèle de traduction tout juste chargé mettait **3 019 ms** pour sa première phrase, puis 266 et 146 ms. Avec la phrase
pour rien faite au chargement : **267**, 265, 153 ms.

### Qualité : notre moteur face à Google, six sens (même corpus de 20 phrases, chrF)

| Sens | Notre moteur | Google | Écart |
|---|---|---|---|
| français → espagnol | 80,1 | 80,6 | −0,5 |
| anglais → français | 72,8 | 74,0 | −1,2 |
| anglais → espagnol | 83,9 | 86,2 | −2,3 |
| espagnol → français | 66,9 | 70,2 | −3,3 |
| espagnol → anglais | 70,7 | 78,6 | −7,9 |
| français → anglais | 68,7 | 81,3 | −12,6 |

La recherche en faisceau (`num_beams: 4`) a été essayée : transformers.js 4.3.2 l'ignore (résultats identiques au mot près).
Conséquence (v56) : en ligne, Google d'abord ; notre moteur démarre après 0,3 s (les quatre premiers sens, `OWN_GOOD`) ou 0,8 s
(les autres), ou dès que les services en ligne échouent.

### Essai dans le navigateur (`mt-browser`, profil avec français ↔ espagnol téléchargé, page isolée)

| Situation | Qui traduit | Médiane |
|---|---|---|
| En ligne | Google | 177 à 210 ms |
| Internet qui refuse (requêtes bloquées) | notre moteur | 273 à 310 ms |
| Internet très lent (2,5 s de retard) | notre moteur | 563 à 584 ms |
| Sans aucune connexion (avant la v56 : le modèle ne démarrait pas) | notre moteur | 5,1 s la première fois (démarrage), puis 0,2 à 0,3 s |

Voix écrite sans aucune connexion (après la correction) : Rapide 0,97 s, Précis 1,5 s pour 6 s de parole, une fois démarrée.
**Pas mesuré sur un vrai téléphone.**

## L'hébreu, et deux fois plus vite (14 décembre 2026, v58)

### Nos modèles hébreux (convertis par nous, 8 bits, transformers.js 4.3.2 sous Node, même corpus de 20 phrases, chrF)

| Sens | Notre moteur | Google | Écart | Médiane par phrase (PC) |
|---|---|---|---|---|
| anglais → hébreu | 76,3 | 78,5 | −2,2 | 99 ms |
| français → hébreu | 70,8 | 73,9 | −3,1 | 104 ms |
| espagnol → hébreu | 70,7 | 78,8 | −8,1 | 93 ms |
| hébreu → espagnol | 79,6 | 80,4 | −0,8 | 116 ms |
| hébreu → français (par l'espagnol) | 63,8 | 69,3 | −5,5 | 796 ms |
| hébreu → anglais (par l'espagnol) | 60,5 | 71,8 | −11,3 | 700 ms |

Avant la compression (PyTorch, 32 bits), mêmes phrases : français → hébreu 67,8, anglais → hébreu 78,8, espagnol → hébreu
75,5, hébreu → espagnol 81,3 ; de l'hébreu vers le français par l'anglais (grand modèle tc-big) 62,0, par l'espagnol 62,7.
Le grand modèle hébreu → anglais (tc-big, 65,7) n'est pas retenu : ≈ 300 Mo en 8 bits (fichiers de plus de 100 Mo) et
trois fois plus de calcul. Sens retenus comme « égaux à Google » (`OWN_GOOD`, écart ≤ 3,5) : anglais → hébreu, français →
hébreu, hébreu → espagnol.

Tailles : ≈ 146 Mo par sens (encodeur 52 Mo, décodeur 91 à 94 Mo, découpage en mots 2,4 Mo).

### La couche de sortie (Edge 159, WebAssembly, page isolée, 20 phrases françaises, médiane par phrase)

| Modèle | Comme avant | Couche de sortie préparée au chargement |
|---|---|---|
| Xenova français → anglais | 525 ms (2e essai 530) | **269 ms** (2e essai 343, PC occupé par d'autres tests) |
| Notre français → hébreu (couche de sortie à part, 8 bits) | **241 ms** (2e essai 236) | — |

Les modèles Xenova partagent la matrice du vocabulaire entre l'entrée et la sortie : le moteur la décompresse et la retourne
(≈ 120 Mo) à chaque mot produit. Avec `disable_quant_qdq`, il le fait une fois au chargement : traductions identiques au mot
près, ≈ 170 Mo de mémoire en plus par modèle (mesuré sous Node : 506 → 690 Mo). Nos modèles hébreux gardent une copie 8 bits
de la couche de sortie (≈ 32 Mo de plus à télécharger) : aussi rapides, sans mémoire en plus. Essai fait aussi avec la
version « partagée » de notre modèle : 317 ms contre 98 ms sous Node.

### iPhone (WebKit 26 sous Windows, profil iPhone 13 ; **pas un vrai iPhone**)

Page isolée (`crossOriginIsolated` vrai, `SharedArrayBuffer` présent, 8 cœurs annoncés) avec `require-corp` ; voix en ligne de Google
chargée en 1,0 s. Hébreu : français → hébreu et hébreu → espagnol téléchargés depuis notre site (≈ 292 Mo) en 122 s (serveur
local ; la barre de progression arrive à 100 %), puis 0,45 à 0,59 s par phrase vers l'hébreu et 0,39 à 0,76 s vers l'espagnol.
Aucune erreur de l'appli (seul avertissement : le mot `interactive-widget` de la balise viewport, inconnu de ce WebKit).

## Comparaison de modèles libres : portugais, hébreu, chinois (21 décembre 2026, v69)

Pour savoir quoi ajouter, sans deviner : les mêmes 300 premières phrases de FLORES-200 (devtest, CC-BY-SA, 1012 phrases parallèles dans les 6 langues), traduites par chaque modèle libre candidat (PyTorch, 32 bits, recherche en faisceau à 4, carte graphique), score chrF (0 à 100, plus haut = plus proche de la référence humaine). Ce n'est pas notre moteur (8 bits, un seul candidat à chaque mot) : environ 2 à 3 points de moins dans l'appli (vérifié sur le portugais, ci-dessous). Sert à comparer les modèles entre eux, pas à promettre un score.

| Sens | Chemin actuel / retenu | chrF | Meilleur modèle libre trouvé | chrF | Décision |
|---|---|---|---|---|---|
| anglais → portugais | (rien avant v69) | | en-ROMANCE `>>pt_BR<<` (base, 8 bits ≈ 119 Mo) | 69,4 (appli 8 bits : 66,4) | **retenu** |
| | | | tc-big-en-pt (grand, ≈ 3 fois plus lourd) | 71,6 | trop lourd |
| portugais → anglais | (rien avant v69) | | ROMANCE-en (base) | 69,1 (appli 8 bits : 66,7) | **retenu** |
| français → portugais | par l'anglais | 60,7 | tc-big-itc-itc (grand) / itc-itc (base) | 62,3 / 55,2 | par l'anglais (le grand gagne 1,6 pour ≈ 3 fois la taille ; le petit perd) |
| portugais → français | par l'anglais | 63,1 | tc-big-itc-itc / itc-itc | 64,3 / 57,6 | par l'anglais |
| espagnol → portugais | par l'anglais | 55,0 | tc-big-itc-itc / itc-itc | 57,0 / 51,6 | par l'anglais |
| portugais → espagnol | par l'anglais | 52,8 | tc-big-itc-itc / itc-itc | 53,8 / 51,2 | par l'anglais |
| hébreu → anglais | par l'espagnol | 56,9 | tc-bible-big-afa (grand) / afa-en (base) | **63,0** / 51,1 | grand non retenu (poids), base pire |
| hébreu → français | par l'espagnol | 53,9 | tc-bible-big-afa / tc-big-he-itc | **58,7** / 57,2 | non retenu (poids) |
| hébreu → portugais | par l'espagnol et l'anglais | | tc-big-he-itc | 57,9 | non retenu (poids) |
| anglais → hébreu | direct (nôtre) | 56,0 | tc-bible-big-…-afa | 57,7 | gain trop faible |
| français / espagnol / portugais → hébreu | direct (nôtre) ou par l'anglais | 46,7 / 43,8 / 49,8 | tc-big-itc-he (grand) | **52,6 / 47,7 / 53,9** | non retenu (poids) |
| chinois → anglais | direct | 54,1 | tc-bible-big-zhx | 51,5 | direct gardé |
| chinois → français / espagnol / portugais | par l'anglais | 52,4 / 45,8 / 50,2 | tc-bible-big-zhx | 33,0 / 29,3 / 32,1 | par l'anglais (le modèle libre est bien pire) |
| chinois → hébreu | par l'anglais | 43,2 | zh-he | 32,6 | par l'anglais |
| français / espagnol / hébreu → chinois | par l'anglais | 26,6 / 25,3 / 22,7 | (aucun modèle libre direct) | | par l'anglais |

Ce qu'on en tire :
- **Le portugais est ajouté** : deux modèles « famille » de 119 Mo (un par sens), qui servent aussi à toutes les langues romanes ; vers ou depuis le français, l'espagnol, l'hébreu ou le chinois, on passe par l'anglais comme pour les autres langues. Les modèles « grands » (tc-big) font 1 à 2 points de mieux mais pèsent environ 300 Mo chacun et calculent 3 fois moins vite : trop pour un téléphone et pour un dossier `models/` qui fait déjà 560 Mo (GitHub Pages : 1 Go au plus).
- **L'hébreu** : les meilleurs modèles libres (tc-bible-big-afa vers l'anglais et le français, tc-big-itc-he vers l'hébreu) gagnent 4 à 6 points, mais pèsent environ 300 Mo chacun. Même constat que pour v58 : trop lourd tant qu'on ne les héberge pas ailleurs (Hugging Face) et qu'on n'en fait pas un téléchargement à part (« haute qualité »).
- **Le chinois** : aucun modèle libre ne bat les chemins actuels (direct vers l'anglais, par l'anglais pour le reste). Le chinois vers le français ou l'espagnol direct est 20 points plus bas.
- La recherche en faisceau est sans effet dans transformers.js 4.3.2 (`num_beams` est ignoré : même sortie, même durée) ; notre moteur calcule donc toujours au plus probable à chaque mot.
- Pour aller plus loin que ces modèles libres (fine-tuning de nos propres modèles avec une carte de 8 Go) : possible à petite échelle, mais la licence des données d'entraînement et du modèle « professeur » est le vrai verrou.

## Ajouts du 9 décembre 2026 : charge, réseau dégradé, qualité

Trois bancs de plus, tous reproductibles et écrits dans `docs/bench/`. Même réserve que plus haut : un seul PC, un seul réseau,
**pas des chiffres de téléphone**.

| Commande | Ce qu'elle mesure | Fichier |
|---|---|---|
| `npm run bench:load` | Ce que coûte l'ouverture de l'appli quand N comptes existent déjà (octets, messages, temps, mémoire) ; capacité d'un salon | `<date>-load.json` |
| `npm run bench:net` | La chaîne « envoi → reçu → traduit » sur un réseau simulé : bon, 4g, 3g, mauvais | `<date>-net.json` |
| `npm run bench:quality` | La ressemblance des traductions avec des références (chrF), service par service | `<date>-quality.json` |

### Charge du fil (`tools/bench-load.mjs`)

Le vrai code de `js/board.js` publie N comptes sur un faux relais qui garde les messages « retenus » ; un nouveau client s'y
connecte et on mesure ce qu'il reçoit et traite. Par compte : 1 profil, 3 publications (dont 25 % de vidéos : **hypothèse**),
8 j'aime, 10 abonnements, 2 commentaires. Tailles de miniatures **mesurées** sur 12 photos de l'appli : photo 1 600 caractères,
vidéo 41 500, petite photo de profil ≈ 3 000 à 3 700.

| Comptes | Reçu à l'ouverture | Par compte | Traitement (PC) | Mémoire |
|---|---|---|---|---|
| 500 | 26,9 Mo | 55 Ko | 0,55 s | +1 Mo |
| 2 000 | 111 Mo | 57 Ko | 2,9 s | +140 Mo |
| 5 000 | 274 Mo | 56 Ko | 10,4 s | +267 Mo |
| 2 000, sans vidéo | 52,7 Mo | 27 Ko | 2,9 s | +162 Mo |

- Le coût grandit **en ligne droite** avec le nombre de comptes (chaque ouverture reçoit tout) : à 1 000 comptes ≈ 55 Mo, à
  100 000 ≈ 5,5 Go (extrapolation, non mesurée).
- Le banc compte **un** relais ; l'appli en écoute deux qui gardent les messages (EMQX ne garde rien : `KEEPS`) : les octets
  réellement reçus sont probablement doublés (non mesuré).
- Ce qui pèse : l'en-tête des publications (miniature de vidéo, photo de profil de l'auteur recopiée), puis les commentaires
  (la photo de profil y est aussi recopiée).
- Un salon : un client déchiffre et traite **47 000 messages par seconde** (limites coupées) ; 64 personnes qui parlent toutes
  envoient ≈ 150 messages par seconde.

### Réseau dégradé (`tools/bench-net.mjs`)

Même chaîne que le banc navigateur, avec un retard simulé dans la page sur chaque message WebSocket (dans les deux sens, ordre
gardé) et chaque requête de traduction. **Simulation** : pas de vraie perte de paquets, pas de coupure ; la voix en ligne n'est
pas ralentie et n'est pas comptée. 8 phrases par profil, une variante de phrase par profil (sinon la traduction est déjà en
mémoire et le résultat est faux).

| Réseau | Retard ajouté (par sens) | Envoi → reçu | Reçu → traduit | Envoi → traduit (médiane / p95) |
|---|---|---|---|---|
| bon | aucun | 63 ms | 105 ms | 166 / 278 ms |
| 4g | 40 ± 30 ms | 144 ms | 222 ms | 352 / 478 ms |
| 3g | 150 ± 100 ms, 3 % de blocages de 0,8 s | 361 ms | 685 ms | 1 024 / 1 728 ms |
| mauvais | 400 ± 250 ms, 8 % de blocages de 1,5 s | 851 ms | 1 480 ms | 2 246 / 3 289 ms |

Aucune phrase perdue (0 sur 8 par profil).

### Qualité de traduction (`tools/bench-quality.mjs`)

20 phrases de conversation (`tools/quality-corpus.mjs`), 6 paires (fr→en, fr→es, fr→he, en→fr, es→fr, he→fr), mesure chrF
(`tools/chrf.mjs`, de 0 à 100). **Les références ont été écrites par l'assistant de développement, pas par des traducteurs
professionnels** : l'outil sert à comparer des services et à détecter une baisse de qualité, pas à noter dans l'absolu. À faire
relire par un locuteur natif de chaque langue.

| Service | chrF moyen | Échecs |
|---|---|---|
| chemin réel de l'appli (`translate()`, avec expressions) | 75,1 | 0 / 120 |
| Google, adresse 1 | 74,7 | 0 / 120 |
| MyMemory (secours) | 79,6 | 0 / 120 |

Ne pas conclure que MyMemory est meilleur : 20 phrases par paire, références non relues, et ces phrases courantes sont
probablement dans sa mémoire de traduction. Un écart de moins de 3 points n'est pas significatif. Pour comparer un nouveau
service : l'ajouter à `providers` dans `js/voice.js`, puis relancer.

## Plus vite sur iPhone (15 décembre 2026, v59)

### Démarrage d'un modèle déjà téléchargé, dans le moteur de Safari (WebKit 26 sous Windows, profil iPhone 13)

Lire la réserve de modèles (Cache Storage, 31 fichiers gardés, ≈ 600 Mo) : `keys()` 3 381 ms (WebKit relit les contenus),
`match()` du décodeur de 91,5 Mo 734 ms. `hub.js` faisait un `keys()` à chaque vérification de fichier, et transformers.js
4.3.2 en fait une par fichier du modèle quand on lui passe un suivi de téléchargement (`progress_callback`), plus celle de
`tokenizer_config.json` (sans version : `resolve/main`). Sous Node, démarrage de Xenova fr → en : 14,3 s avec suivi, 0,8 s sans.

| | v58 | v59 |
|---|---|---|
| 1re traduction français → hébreu, modèle à démarrer | 17,3 à 18,9 s | **2,9 à 3,2 s** |
| 1re traduction hébreu → espagnol, modèle à démarrer | 17,0 s | **2,3 s** |
| Télécharger français → hébreu + hébreu → espagnol (serveur local) | 122 s | **10 s** |
| Traductions suivantes | 60 à 240 ms | 75 à 240 ms |
| Site en ligne, modèles déjà gardés : 1re traduction fr → he / he → es | (pas mesuré) | **3,2 s / 2,3 s** |

### Une demande pour plusieurs phrases (Google, 2e adresse qui accepte plusieurs phrases)

Sous Node, depuis un PC, 20 phrases françaises vers l'anglais, 4 essais : 20 demandes séparées 150 à 662 ms (1re adresse)
ou 197 à 310 ms (2e adresse) ; **une demande groupée 91 à 116 ms** (20 réponses, dans l'ordre) ; une phrase seule 80 à 251 ms.

Dans l'appli, moteur de Safari (WebKit 26 sous Windows, profil iPhone 13), 12 phrases anglaises demandées en même temps
vers le français, 4 essais :

| | Demandes à Google | Toutes traduites en | Première traduction en |
|---|---|---|---|
| v58 (en ligne) | 24 (chaque phrase relancée par la 2e adresse après 0,35 s) | 0,61 à 3,31 s | 0,44 à 1,38 s |
| v59 | **1** | **0,55 à 0,68 s** | 0,55 à 0,68 s (toutes ensemble) |
| v59 sur le site en ligne | 13 au 1er essai (connexion à ouvrir : la demande groupée dépasse 0,8 s, chaque phrase repart seule), puis **1** | 1,02 s au 1er essai, puis **0,29 à 0,38 s** | idem |

v60 : la toute première demande groupée a 1,5 s (au lieu de 0,8) avant que les phrases ne repartent seules.

### Nombre de fils de calcul (notre moteur, 20 phrases françaises, page isolée)

| Fils | Edge, notre fr → he (médiane) | Edge, Xenova fr → en (médiane) | WebKit, notre fr → he (total) | WebKit, Xenova fr → en (total) |
|---|---|---|---|---|
| 1 | 211 ms | 176 ms | 6,5 s | — |
| 2 | 126 à 128 ms | 127 à 131 ms | 4,4 à 4,6 s | 4,1 s |
| 3 | 87 à 100 ms | 118 à 124 ms | 3,8 à 3,9 s | 3,7 s |
| 4 | 82 à 99 ms | 111 à 139 ms | 3,3 s | — |

Le moteur de calcul prend par défaut la moitié des cœurs annoncés (4 au plus). Safari en annonce 4 quand l'appareil en a
moins de 8 (code de WebKit, `NavigatorBase::hardwareConcurrency`), et 2 dans les versions plus anciennes sur iPhone : 2 fils,
ou 1. Un iPhone récent a 6 cœurs (2 rapides, 4 économes) : v59 en prend 3 sur les appareils Apple. Sur ce PC, 4 fils
valent 3 ; sur iPhone, ce n'est pas mesuré.

### Plusieurs phrases d'un seul passage dans notre moteur (pas retenu)

Sous Node, 16 phrases par groupes de 4 : 1 375 ms une à une, 519 à 584 ms par 4 (2,5 fois plus vite), mais 4 traductions
sur 16 différentes (le remplissage des phrases courtes change le calcul), pas toujours meilleures (« Tonight I'm so fond of
cooking » → « Tonight I'm a little flungy to cook ») : la qualité d'abord.
