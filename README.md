# Unisson

Réseau social de photos où chacun parle sa langue. Le « plus » : le **Direct traduit**. Chacun parle dans sa langue et entend les autres à voix haute dans la sienne, en temps réel, dans plus de 80 langues et variantes.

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
npm test           # transport, chiffrement, expressions, ponctuation, micro, fichiers de langue
npm run e2e        # parcours complet dans Edge : deux personnes FR et EN se parlent, vitesse mesurée
```

## Limites de cette version

- Le fil, les stories et les messages sont des **démos** (comptes fictifs) ; tes publications restent sur ton appareil. Pour de vrais comptes partagés, il faut un serveur (Firebase par exemple).
- Traduction et voix de secours : services gratuits de Google, sans garantie de volume (Google bloque une adresse quelques minutes si on lui envoie trop de phrases ; le relais vers la seconde adresse évite la panne). Pour beaucoup d'utilisateurs, passer à une API payante. La meilleure qualité pour les expressions et le ton viendrait d'une traduction par IA (Claude, DeepL), via un petit serveur à nous.
- Relais temps réel publics : bien pour tester, pas pour un lancement. Les messages sont chiffrés, mais il faudra un relais à nous.
- Firefox ne reconnaît pas la voix : on peut y écrire seulement.
- Salons publics : pas encore de modération (seulement « ne plus entendre » quelqu'un).

Photos : Unsplash, via Lorem Picsum (auteurs dans `img/credits.json`).
