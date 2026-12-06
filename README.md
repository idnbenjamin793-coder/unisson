# Unisson

Réseau social de photos où chacun parle sa langue. Les deux « plus » :

- **La Rencontre** (onglet du milieu) : un appel vidéo avec une personne au hasard, n'importe où dans le monde, avec **traduction instantanée**. Tu parles ta langue, elle parle la sienne : sous-titres traduits et voix traduite, en direct. « Suivant » pour passer à quelqu'un d'autre.
- **Le Direct traduit** : des salons vocaux où chacun parle sa langue et entend les autres à voix haute dans la sienne.

Plus de 80 langues et variantes.

## La Rencontre (vidéo au hasard, traduite)

- **Mise en relation sans serveur à nous** (`js/match.js`) : les personnes qui cherchent s'annoncent dans un « hall » chiffré sur les relais MQTT ; des deux, celle qui a le plus petit identifiant propose un salon privé tout neuf, l'autre accepte. Une proposition sans réponse expire au bout de 3,5 s. Option « seulement une autre langue ».
- **Image et son d'égal à égal** (`js/rtc.js`, WebRTC) : la mise en relation des deux appareils passe par le salon chiffré, puis la vidéo va directement de l'un à l'autre. Serveurs STUN publics (Google, Cloudflare).
- **Traduction** : la reconnaissance vocale écrit ce que tu dis, l'autre appareil le traduit, l'affiche en grand (sous-titres) et le lit à voix haute pendant que la vraie voix baisse. On peut aussi écrire.
- **Sécurité** : 18 ans et plus (case à cocher), règles affichées, seul le prénom est montré (jamais la photo de profil), image floutée 2 s au début (ou jusqu'à « Afficher », dans les Réglages), bouton drapeau = signaler + bloquer + passer à la suite. Une personne bloquée n'est plus jamais proposée.
- Personne de libre ? Une **personne de démo** (simulée) en attendant.
- Aussi : **appel vidéo privé** par lien (Direct → « Appel vidéo privé ») et appel vidéo de démo depuis un profil.

## Messages, caméra à effets

- Messages : **photos et vidéos** (galerie ou caméra), **messages vocaux** enregistrés, transcrits et traduits (« L'entendre en français » les lit dans ta langue), **stickers** dont le texte s'affiche dans la langue de chacun, emoji.
- **Caméra à effets** (`js/fx.js`) : filtres de couleur (WebGL), **filtres visage** façon Snapchat (chien, chat, lapin, lunettes, couronne de fleurs…) grâce au suivi du visage MediaPipe (chargé seulement quand on choisit un filtre visage), stickers emoji à placer. Touche = photo, maintenir = vidéo (30 s). Les mêmes effets marchent **pendant un appel**.
- Photos, vidéos et vocaux sont rangés sur l'appareil (IndexedDB).
- **Signaler / bloquer** depuis un profil, une conversation, un salon ou un appel ; liste des comptes bloqués dans les Réglages.

## Comment marche le Direct

1. Le micro transforme ta voix en texte (reconnaissance vocale du navigateur : Chrome, Edge, Safari).
2. Le texte part, chiffré, aux autres personnes du salon (relais MQTT publics, trois à la fois).
3. Chaque téléphone traduit le texte dans la langue de son utilisateur (Google Traduction), puis le lit à voix haute.

Ce qui rend le Direct rapide et juste :

- **Pas d'attente du navigateur** : dès que la phrase ne bouge plus pendant 0,75 s, elle part (le navigateur attend souvent 1 à 2 s de silence). Dès 0,35 s de pause, les autres commencent déjà à la traduire.
- **Deux adresses Google en relais** : si la première est lente (plus de 0,9 s) ou bloquée, la seconde répond.
- **Expressions toutes faites** (`js/idioms.js`) : « J'ai la flemme », « Break a leg », « Ich verstehe nur Bahnhof », « 猫の手も借りたい »… sont remplacées par leur sens avant la traduction, en 14 langues (français, anglais, espagnol, allemand, italien, portugais, russe, japonais, chinois, arabe, hébreu, hindi, coréen, turc). Sinon la traduction se fait mot à mot.
- **Ponctuation remise** : majuscule, point, et « ? » quand la phrase est une question (sinon elle serait traduite comme une affirmation).

- Mode **mains libres** : le micro se met en pause pendant que la traduction parle, pour ne pas s'entendre soi-même.
- Mode **appuyer pour parler** : pratique sans écouteurs ou dans le bruit.
- On peut aussi écrire : le message est traduit et lu à voix haute chez les autres.
- Salons privés (lien ou code), salons ouverts à tous, démo seul avec une personne simulée.

## Lancer en local

```
npx serve .        # ou : python -m http.server
```

Le micro ne marche qu'en `https://` ou sur `localhost`.

## Langues de l'interface

Français et anglais sont écrits à la main. Les 77 autres langues sont traduites depuis l'anglais **à l'avance** et contrôlées (variables intactes, pas d'anglais oublié, longueur raisonnable) : fichiers `i18n/*.json`. Les libellés courts sont envoyés avec leur sens (« Live (diffusion en direct) »), sinon « Live » devient « Vivir ». Après avoir changé un texte :

```
npm run i18n                         # refait tous les fichiers (ou : npm run i18n -- es de ja)
npm run i18n -- --keys lv.code,g.ok  # refait seulement ces textes, dans toutes les langues
```

Le rapport `i18n/_rapport.txt` liste, pour chaque langue, les textes écartés (l'appli affiche alors l'anglais pour ceux-là).

## Tests

```
npm test           # transport, chiffrement, mise en relation, messages d'appel, expressions, micro, langues
npm run e2e        # parcours complet dans Edge (fausse caméra, faux micro) : messages photo/vocal/sticker,
                   # caméra à effets, Rencontre entre deux navigateurs (vidéo + traduction), signalement,
                   # appel privé, Direct FR <-> EN avec vitesse mesurée
```

## Limites de cette version

- Le fil, les stories et les messages sont des **démos** (comptes fictifs) ; tes publications restent sur ton appareil. Pour de vrais comptes partagés, il faut un serveur (Firebase par exemple).
- Traduction et voix de secours : services gratuits de Google, sans garantie de volume (Google bloque une adresse quelques minutes si on lui envoie trop de phrases ; le relais vers la seconde adresse évite la panne). Pour beaucoup d'utilisateurs, passer à une API payante. La meilleure qualité pour les expressions et le ton viendrait d'une traduction par IA (Claude, DeepL), via un petit serveur à nous.
- Relais temps réel publics : bien pour tester, pas pour un lancement. Les messages sont chiffrés, mais il faudra un relais à nous.
- Firefox ne reconnaît pas la voix : on peut y écrire seulement.
- **Signalements gardés sur l'appareil** : sans serveur, personne ne les reçoit. Le blocage, lui, marche tout de suite. Pour une vraie modération de la Rencontre (indispensable avant un lancement public), il faut un serveur : réception des signalements, bannissement, et idéalement détection automatique de nudité.
- Pas de relais TURN : sur certains réseaux très fermés (entreprise, certains réseaux mobiles), l'image ne passe pas ; la conversation traduite continue (sous-titres et voix). Un relais TURN payant (ou à nous) règle ça : `localStorage["un.turn"]`.
- Sur Android, l'appel vidéo et la reconnaissance vocale se disputent parfois le micro : l'appli le détecte et propose d'écrire. Avec des écouteurs, tout est plus fluide (pas d'écho).
- L'âge n'est pas vérifié (simple déclaration).

Photos : Unsplash, via Lorem Picsum (auteurs dans `img/credits.json`).
