# Unisson

Réseau social de photos où chacun parle sa langue. Le « plus » : le **Direct traduit**. Chacun parle dans sa langue et entend les autres à voix haute dans la sienne, en temps réel, dans plus de 80 langues et variantes.

## Comment marche le Direct

1. Le micro transforme ta voix en texte (reconnaissance vocale du navigateur : Chrome, Edge, Safari).
2. Le texte part, chiffré, aux autres personnes du salon (relais MQTT publics, trois à la fois).
3. Chaque téléphone traduit le texte dans la langue de son utilisateur (Google Traduction), puis le lit à voix haute.

- Mode **mains libres** : le micro se met en pause pendant que la traduction parle, pour ne pas s'entendre soi-même.
- Mode **appuyer pour parler** : pratique sans écouteurs ou dans le bruit.
- On peut aussi écrire : le message est traduit et lu à voix haute chez les autres.
- Salons privés (lien ou code), salons ouverts à tous, démo seul avec une personne simulée.

## Lancer en local

```
npx serve .        # ou : python -m http.server
```

Le micro ne marche qu'en `https://` ou sur `localhost`.

## Tests

```
npm test           # transport, chiffrement, filtrage (dont un test réel sur les 3 relais)
npm run e2e        # parcours complet dans Edge : deux personnes FR et EN se parlent
```

## Limites de cette version

- Le fil, les stories et les messages sont des **démos** (comptes fictifs) ; tes publications restent sur ton appareil. Pour de vrais comptes partagés, il faut un serveur (Firebase par exemple).
- Traduction et voix de secours : services gratuits de Google, sans garantie de volume. Pour beaucoup d'utilisateurs, passer à une API payante (Google Cloud Translation, DeepL).
- Relais temps réel publics : bien pour tester, pas pour un lancement. Les messages sont chiffrés, mais il faudra un relais à nous.
- Firefox ne reconnaît pas la voix : on peut y écrire seulement.
- Salons publics : pas encore de modération (seulement « ne plus entendre » quelqu'un).

Photos : Unsplash, via Lorem Picsum (auteurs dans `img/credits.json`).
