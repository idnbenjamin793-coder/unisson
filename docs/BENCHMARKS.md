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
