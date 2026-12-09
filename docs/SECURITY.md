# Sécurité : état réel (9 décembre 2026)

Ce document dit ce qui est protégé, ce qui ne l'est pas, et ce qui a changé. Il ne remplace pas un audit externe.

## Ce qui est protégé

| Donnée | Protection | Qui peut lire |
|---|---|---|
| Messages d'un salon / appel privé (créé depuis cette version) | AES-GCM, clé = SHA-256 d'une clé aléatoire de 26 caractères (≈ 128 bits), **jamais dans le lien ni dans le code** ; remise par la créatrice, en message privé ECDH, à chaque personne qu'elle accepte | les personnes acceptées |
| Messages d'un ancien salon (code de 9 caractères) | comme avant : clé = SHA-256 du code | les personnes qui ont le code (voir faiblesse n° 1) |
| Messages privés entre comptes | chiffrés **deux fois** : clé de l'espace + clé ECDH P-256 propre aux deux comptes | les deux comptes seulement |
| Stories « amis proches » | clé aléatoire par story, remise à chaque ami choisi via ECDH | les amis choisis |
| Fil public, profils | AES-GCM avec une clé tirée du nom de l'espace (« monde ») | **tout le monde** : c'est un fil public, le chiffrement empêche seulement la lecture par les relais |
| Clé secrète ECDH de l'appareil | **depuis cette version** : CryptoKey non exportable dans IndexedDB | personne ne peut en lire les octets, même un script sur la page |
| Photos OCR, vidéos transcrites | traitées sur l'appareil (Tesseract, Whisper) | rien ne sort |

Tout message reçu est validé champ par champ (`cleanMsg`, `cleanPost`…) : longueurs, formats, types de fichiers.
Clés publiques des autres : épinglées à la première rencontre (TOFU) ; un changement de clé est refusé.

## Ce qui a changé dans cette version

1. **Clé secrète non exportable.** Avant : la clé ECDH (JWK) en clair dans `localStorage["mc.dh"]`, lisible par n'importe
   quel script de la page (extension, faille XSS). Maintenant : rangée comme `CryptoKey` non exportable dans une base
   IndexedDB à part (`unisson-keys`). L'ancienne clé est reprise (même identité, les épingles des autres restent valables),
   puis effacée de localStorage. Sans IndexedDB : comportement d'avant. Testé (Node) et vérifié dans Edge.
   *Limite* : un script malveillant sur la page peut toujours **utiliser** la clé tant que la page est ouverte ; il ne peut
   plus la **copier** pour s'en servir ailleurs, plus tard.
2. **Versions épinglées** : tesseract.js-core (`@6` → `6.1.2`), modèle Whisper (révision fixe). Une mise à jour chez eux
   ne change plus notre application sans qu'on le décide.
3. **Comptes de démonstration marqués « Démo »** partout (publications, profils, stories). Depuis la v37 (10/12/2026) : **cachés** pour les vrais utilisateurs ; seulement avec `un.demo = 1` sur un appareil, pour les tests.

## Faiblesses connues, par ordre de priorité

### 1. Codes de salons privés trop courts pour des relais publics — corrigé pour les nouveaux salons (9 décembre 2026)

**Ce qui a changé** (`js/door.js`). Un salon ou un appel vidéo privé créé maintenant a deux choses distinctes :
- un **code de 6 caractères** (ex. `K7M-2X9`), dans le lien d'invitation. Il ne sert qu'à **frapper à la porte** ;
- une **clé de 26 caractères** (≈ 128 bits) tirée au hasard, qui chiffre le salon. Elle n'est ni dans le lien ni dans le code.

Qui ouvre le lien voit « Demander à entrer ». La demande (son identifiant de compte) arrive chez la créatrice, avec le nom et
la photo pris dans **la fiche du compte** (clé épinglée), pas dans la demande : on ne peut pas se faire passer pour quelqu'un.
Si elle accepte, la clé part **en message privé ECDH vers ce compte-là** : même si un autre a deviné le code et envoyé une
demande au nom de quelqu'un, seul le vrai compte peut lire la clé. Le visiteur n'accepte une clé que pour une porte à laquelle
il a frappé dans les dernières 24 h. Anti-inondation : une demande à la fois par compte, 3 à l'écran au plus, 12 nouvelles
demandes par minute et par salon au plus ; après un refus, le même compte ne peut redemander qu'une minute plus tard.

**Limites, dites honnêtement :**
- Le code (31⁶ ≈ 9 × 10⁸) **se devine** : quelqu'un de motivé peut trouver les portes actives et voir **qui frappe**
  (identifiant et nom d'utilisateur), ou frapper lui-même. Il n'entre que si la créatrice l'accepte.
- Il peut aussi répondre « refusé » à la place de la créatrice (gêne, pas d'accès), ou envoyer à un visiteur la clé d'un
  **autre** salon (le visiteur voit alors « X t'a laissé·e entrer » avec le nom de X).
- **Seule la créatrice** peut accepter, et seulement si l'appli est ouverte chez elle (pas de serveur pour garder les
  demandes). Une personne acceptée garde la clé sur son appareil et peut revenir sans redemander.
- **Anciens salons** (codes de 9 caractères) : leurs liens marchent comme avant, donc avec la faiblesse ci-dessous. Taper
  à la main un code d'une autre longueur que 6 ouvre aussi un salon de l'ancien type. Les boutons « Créer » ne font plus que
  des salons à porte. Couper les anciens salons est une décision à prendre (les vieux liens ne marcheraient plus).
- Les appels lancés depuis une conversation (code de 12 caractères, envoyé en message privé ECDH) et la Rencontre au hasard
  ne changent pas.

**La faiblesse d'avant, qui reste pour les anciens salons :**
- Code : 9 caractères parmi 31 → environ 2,6 × 10¹³ possibilités (≈ 45 bits).
- Le sujet MQTT et la clé sont des SHA-256 simples du code, sans sel ni dérivation lente.
- Les relais publics laissent s'abonner à tous les sujets (`unisson/v1/#`) : un attaquant peut collecter les sujets,
  puis essayer tous les codes hors ligne. **Estimation (non mesurée)** : de l'ordre de quelques dizaines de minutes sur une
  carte graphique grand public pour tout l'espace des codes.
- Conséquence : la confidentialité d'un salon privé est faible face à un attaquant motivé. Les **messages privés entre
  comptes** et les **stories amis proches** ne sont pas concernés (ECDH).


### 2. Le texte part en clair chez les services de traduction

Chiffrer de bout en bout puis envoyer la phrase en clair à Google pour la traduire : les deux sont vrais en même temps.
Google (et MyMemory en secours) voient le texte de toutes les phrases traduites. Seule la traduction intégrée de Chrome
reste sur l'appareil. À dire clairement aux utilisateurs (politique de confidentialité) ; à long terme : traduction sur
l'appareil quand c'est possible, ou un serveur à nous avec engagement de non-conservation.

### Abonnements et fil « pour toi » (ajoutés le 8 décembre 2026)

- **Une story ordinaire ne s'ouvre que chez mes abonnés** : elle a sa propre clé, envoyée chiffrée (ECDH) à chacun d'eux,
  comme une story « amis proches ». Avec la seule clé de l'espace partagé, on ne lit ni le texte ni la photo
  (`tests/board.test.js`).
- **Limites honnêtes.** S'abonner est libre (compte public, pas de demande à accepter) : la story protège contre ceux
  qui ne suivent pas, pas contre quelqu'un qui décide de suivre. Un ancien abonné garde la clé des stories qu'il a déjà
  reçues (elles s'effacent en 24 h) ; les suivantes ne partent plus pour lui. Au-delà de 1 000 abonnés, la liste ne
  tient plus dans un message : il faudra un serveur. L'appareil de l'auteur doit être en ligne pour ouvrir une story à
  un nouvel abonné (il republie seulement l'en-tête, pas la photo).
- **Les abonnements sont publics** dans l'espace partagé (comme le nombre d'abonnés ailleurs). Un faux abonnement au nom
  de quelqu'un d'autre ne fait qu'envoyer la clé à ce quelqu'un (lui seul peut l'ouvrir) ; un faux désabonnement peut
  être publié (voir point 3 ci-dessous) : l'appareil de l'abonné le republie à sa connexion suivante.
- **Fil « pour toi »** : ce que je regarde, aime ou passe reste sur mon appareil (`localStorage`) ; rien n'est envoyé.
  Seule l'**empreinte CLIP** d'une publication part avec elle (512 nombres : on ne peut pas reconstruire l'image avec,
  mais elle dit à peu près ce que l'image montre, ce que la publication dit déjà à qui la voit). Elle est calculée chez
  l'auteur : un auteur malhonnête peut en envoyer une fausse pour toucher d'autres personnes ; le temps passé et les
  « j'aime » corrigent vite. Le nombre de « j'aime » (popularité) peut être gonflé par de faux comptes : sans serveur, pas
  de parade. Aucun trait sensible (religion, santé, opinions…) n'est déduit : seulement 28 sujets visuels.
- **Réglages → Fil d'accueil** : « Plus récentes d'abord » (sans personnalisation), désactiver l'analyse, effacer ce que
  le fil a appris (y compris les réponses au sondage de la première semaine, gardées sur l'appareil).

### 3. N'importe qui peut effacer du contenu retenu

Un message « retenu » s'efface en publiant un contenu vide sur son sujet. Les sujets du fil public se calculent depuis
le nom de l'espace : n'importe qui peut effacer les publications des autres (pas les lire si elles sont privées).
L'appareil de l'auteur republie ses publications à sa connexion suivante, ce qui limite les dégâts sans les empêcher.
Correction : un serveur à nous (ou des relais avec contrôle d'accès par compte).

### 4. Pas de vrais comptes — en partie corrigé : 12 mots de récupération (9 décembre 2026, v32)

Pas de mot de passe ni de vérification : un compte = une paire de clés sur l'appareil. Les noms d'utilisateur ne sont
pas réservés (sauf ceux des démos). Âge déclaratif.

**Nouveaux comptes : 12 mots** (`js/seed.js`, liste BIP39 anglaise `js/words.js`). À l'inscription, l'appareil tire
128 bits au hasard (`crypto.getRandomValues`), les montre en 12 mots (+ 4 bits de contrôle : une faute de frappe est
signalée). Tout en découle par HKDF-SHA256 : l'identifiant du compte, la clé ECDH des messages, la clé de signature,
et une clé AES qui chiffre une **sauvegarde** (profil, abonnements, épingles, réglages) retenue sur les relais à un
sujet lui aussi tiré des mots. Sur un autre appareil, « J'ai déjà un compte » + les 12 mots = même identité (les
épingles des autres restent valables), la sauvegarde revient ; les publications encore retenues sur les relais réapparaissent (non vérifié de bout en bout).
- Les clés recalculées sont importées **non exportables**. Les mots restent sur l'appareil, scellés par une clé AES
  non exportable (IndexedDB) pour pouvoir les remontrer dans Réglages ; compromis assumé : un script malveillant sur la
  page pourrait les déchiffrer tant qu'elle est ouverte (comme il peut déjà utiliser les clés).
- Qui a les 12 mots a le compte. Aucune réinitialisation possible : mots perdus + appareil perdu = compte perdu.
- **Comptes créés avant la v32** : leur clé est non exportable, on ne peut pas en tirer de mots. Pour en avoir, il
  faut recréer un compte (l'appli le dit dans Réglages).
- Testé : `tests/seed.test.js` (vecteurs BIP39 officiels, mêmes clés depuis les mêmes mots, mot faux, contrôle),
  et dans le navigateur : inscription → mots → autre navigateur → récupération (identité, bio, abonnements, salon privé).

### 5. Relais publics de démonstration

EMQX, HiveMQ et shiftr.io voient les métadonnées (sujets, heures, adresses IP), peuvent limiter ou couper le service,
et n'offrent aucune garantie. Les contenus restent chiffrés.

### 6. Modération — signalements reçus par l'équipe, blocage par liste signée (9 décembre 2026, v32)

**Administrateurs** (`js/admin.js`) : la liste `ADMINS` est écrite dans le code (nom, identifiant, clés publiques).
Un compte ne devient pas administrateur en se donnant le nom : il faut que sa clé soit dans le code publié.
Pour ajouter quelqu'un : il crée un compte (avec mots), copie « Mon code d'administrateur » dans Réglages (seulement
des clés **publiques**), et on le colle dans `ADMINS`.

**Signalements** : « ⋯ » sur une publication (ou un profil, une story, un salon) → raison + détail → message privé
chiffré (ECDH) **à chaque administrateur**, retenu sur les relais : il arrive même si l'administrateur était hors
ligne, dès qu'il ouvre l'appli (notification dans l'appli + page « Administration »).

**Blocage** : l'administrateur publie une liste (comptes bloqués, publications supprimées) **signée ECDSA P-256**
avec sa clé ; chaque appareil la vérifie avec la clé écrite dans le code et applique l'union des listes valides :
publications, stories, commentaires et messages des comptes bloqués ne s'affichent plus, le compte bloqué voit
« Ton compte a été bloqué par l'équipe ». Une liste falsifiée ou modifiée est refusée (testé). Un administrateur peut
débloquer. Les signalements eux-mêmes passent toujours (sinon un compte bloqué ne pourrait pas contester).

**Limites, à dire clairement** :
- Sans serveur, c'est **l'appli** qui obéit à la liste. Quelqu'un qui écrit son propre programme peut l'ignorer et
  continuer à publier sur les relais ; les utilisateurs de l'appli ne le verront pas, c'est tout.
- « Supprimer » = cacher partout dans l'appli ; le message chiffré peut rester sur les relais.
- Pas de notification quand l'appli est fermée (il faudrait un petit serveur : Cloudflare gratuit, prévu plus tard).
- Un administrateur dont la clé est volée peut tout bloquer : la liste peut révoquer un autre administrateur
  (`revoke`), et la vraie correction est de l'enlever de `ADMINS` et de republier.
- Testé : `tests/admin.test.js` (code, signature, falsification, fusion, révocation) et à trois navigateurs sur les
  vrais relais : signalement reçu, publication supprimée, compte bloqué puis débloqué.

**Avant un lancement public** (surtout la Rencontre, vidéo au hasard) : un vrai serveur de modération reste nécessaire.

### 6 bis. Diagnostic du clavier dans les stories

Réglages → « Signaler un problème » montre un journal des 80 derniers événements de l'appli (ouverture/fermeture de
story et pourquoi, focus, taille de l'écran, changement d'adresse). **Aucun contenu** (ni texte tapé, ni message) :
seulement des noms d'événements et des tailles. Il reste sur l'appareil ; l'utilisateur le copie s'il veut l'envoyer.

### 7. Dépendances chargées depuis des CDN sans contrôle d'intégrité

Voir `DEPENDENCIES.md`. Versions épinglées, mais la confiance repose sur jsDelivr / Hugging Face.

## Ce qui demande un budget (non fait, volontairement)

| Besoin | Pourquoi | Coût |
|---|---|---|
| Relais temps réel à nous | faiblesses 3, 5 ; contrôle d'accès | serveur + exploitation |
| Comptes (authentification) | faiblesse 4 | serveur ou service tiers |
| API de traduction officielle via un serveur à nous | faiblesse 2 + dépendance non officielle | facturé au caractère (tarifs à vérifier selon le fournisseur) |
| Serveur de modération | faiblesse 6 | serveur + personnes |
| Relais TURN | appels sur réseaux fermés | facturé au trafic |

Aucun de ces chiffres n'est estimé ici : il faut les devis réels des fournisseurs.
