# Sécurité : état réel (12 décembre 2026, v45)

Ce document dit ce qui est protégé, ce qui ne l'est pas, et ce qui a changé. Il ne remplace pas un audit externe.

## Ce qui est protégé

| Donnée | Protection | Qui peut lire |
|---|---|---|
| Messages d'un salon / appel privé (créé depuis cette version) | AES-GCM, clé = SHA-256 d'une clé aléatoire de 26 caractères (≈ 128 bits), **jamais dans le lien ni dans le code** ; remise par la créatrice, en message privé ECDH, à chaque personne qu'elle accepte | les personnes acceptées |
| Messages d'un ancien salon (code de 9 caractères) | comme avant : clé = SHA-256 du code | les personnes qui ont le code (voir faiblesse n° 1) |
| Messages privés entre comptes | chiffrés **deux fois** : clé de l'espace + clé ECDH P-256 propre aux deux comptes | les deux comptes seulement |
| Stories « amis proches » | clé aléatoire par story, remise à chaque ami choisi via ECDH | les amis choisis |
| Fil public, profils | AES-GCM avec une clé tirée du nom de l'espace (« monde ») | **tout le monde** : c'est un fil public, le chiffrement empêche seulement la lecture par les relais |
| **Qui a écrit quoi** (depuis la v39) : fiches, publications, stories, commentaires, « j'aime », abonnements, vues, messages de groupe, effacements | **signature ECDSA P-256** du compte, liée au sujet où le message est publié | tout le monde peut **vérifier** l'auteur ; personne ne peut écrire, modifier ou effacer à la place d'un autre |
| Clé secrète ECDH de l'appareil | **depuis cette version** : CryptoKey non exportable dans IndexedDB | personne ne peut en lire les octets, même un script sur la page |
| Photos OCR, vidéos transcrites | traitées sur l'appareil (Tesseract, Whisper) | rien ne sort |

Tout message reçu est validé champ par champ (`cleanMsg`, `cleanPost`…) : longueurs, formats, types de fichiers ; les
clés piégées sont retirées dès la lecture, et chaque filtre est éprouvé par un fuzz (`tests/fuzz.test.js`).
Clés publiques des autres : épinglées à la première rencontre (TOFU) ; un changement de clé est refusé.

## Ce qui a changé dans la v45 (12 décembre 2026) : la Rencontre sans compte, et un plafond pour le fil

**La Rencontre est en pause depuis la v46** : aucun bouton, aucune recherche, aucun message dans le hall (interrupteur `MEET_LAUNCHED`, `js/app.js`). Ce qui suit décrit le protocole tel qu'il sera à son retour.

**La Rencontre** (`js/match.js`, testée par `tests/match.test.js`). Le « hall » où les personnes se cherchent est lisible
par tous : sa clé se calcule depuis le code publié. Il ne contient donc plus rien de privé.
1. **Pas de compte dans la Rencontre.** Chaque recherche tire deux clés jetables (échange ECDH et signature ECDSA, jamais
   gardées) ; son identifiant est l'empreinte de ces deux clés (« z » + 24 chiffres hexadécimaux). Le hall, le salon et
   l'appel ne portent plus l'identifiant du compte : l'autre personne ne peut pas retrouver ton profil, tes publications ni
   ton @nom. Le prénom reste le seul élément montré.
2. **Chaque message du hall est signé** par l'identité de la recherche, liée au message entier (type, destinataire,
   langue…) : on ne peut pas parler à la place d'une autre recherche, modifier un message ou rejouer un message de plus
   de deux minutes.
3. **La clé du salon n'est plus écrite dans le hall.** Elle est tirée au hasard (26 caractères, ≈ 128 bits, comme les
   salons à porte), puis **scellée avec le secret ECDH entre les deux recherches** : qui écoute le hall voit passer une
   proposition, jamais la clé, donc jamais la conversation. La réponse prouve que l'autre personne a bien ouvert la clé.
4. **Bloquer quelqu'un de la Rencontre** l'évite pour la session en cours, plus longtemps qu'un simple « Suivant » ; il
   n'entre pas dans la liste des comptes bloqués (son identifiant est jetable).
5. L'ancien hall (`meet-hall-v1`) n'est plus utilisé : une version plus ancienne de l'appli ne rencontre pas une v45 tant
   qu'elle n'est pas rechargée.

*Limite qui reste* : l'image et le son passent d'un appareil à l'autre ; l'autre personne voit donc l'adresse réseau (IP) de
l'appareil, comme dans tout appel direct. Un relais TURN la cacherait (voir « Ce qui demande un budget »).

**Plafond de réception du fil.** Les relais publics laissent n'importe qui publier des messages retenus sur les sujets du
fil, et chaque appareil qui s'abonne les reçoit. Depuis la v45, le fil a un budget par relais : 96 Mo par fenêtre de
10 minutes (un tiers si l'appareil est en économie de données). Au-delà, **ses abonnements sont coupés chez ce relais**
pendant 1 h, puis 6 h, puis 24 h en cas de récidive (la pause est gardée d'une ouverture de l'appli à l'autre), un message le
dit, et les messages reçus de ce relais ne sont plus déchiffrés. Les salons, les messages privés et les appels ne passent
pas par ce plafond. Testé par `tests/flood.test.js`.

## Ce qui a changé dans la v39 (10 décembre 2026) : identité signée, contenu infalsifiable

Avant, la clé de l'espace partagé se calculait depuis un nom public : elle cachait le contenu aux relais, mais **n'importe
qui pouvait publier au nom de n'importe qui** (fausse publication, faux commentaire, faux « j'aime »), ou effacer le
contenu des autres en vidant leurs sujets. C'est corrigé (`js/board.js`, testé par `tests/sign.test.js`, 18 attaques
jouées contre l'appli, toutes refusées) :

1. **Tout est signé.** Chaque compte a une clé de signature ECDSA P-256 (tirée de ses 12 mots, la même sur tous ses
   appareils ; créée sur l'appareil pour les comptes plus anciens), rangée comme `CryptoKey` non exportable. Ce qu'il
   publie porte la signature du contenu **et du sujet** (forme canonique, clés triées) : une signature recopiée ailleurs
   (un « j'aime » déplacé sur une autre publication) ne vaut plus rien. Sa clé publique est dans sa fiche, elle-même
   signée, et **épinglée** comme la clé des messages : une fiche avec une autre clé, ou sans clé (retour en arrière), est
   refusée.
2. **Identifiant certifié** pour les comptes créés depuis la v39 : `k` + 32 chiffres = l'empreinte SHA-256 de ses deux
   clés publiques. Une fausse fiche pour cet identifiant est refusée **même chez quelqu'un qui n'a jamais vu le vrai
   compte** (il faudrait trouver d'autres clés avec la même empreinte de 128 bits).
3. **Effacer = un effacement signé.** Un sujet vidé veut seulement dire « le relais a oublié » : rien ne disparaît de
   l'écran. Seul l'auteur (ou, pour un commentaire, l'auteur de la publication) peut effacer. L'appareil de l'auteur
   voit quand sa publication, sa fiche ou son « j'aime » a été vidé ou remplacé et les **republie en moins d'une minute**
   (en-tête seulement : les morceaux sont encore là). Un « j'aime » ou un abonnement ancien rejoué après son retrait est
   ignoré (horodatage).
4. **Photos et vidéos vérifiées morceau par morceau** : l'en-tête signé contient l'empreinte (SHA-256) de chaque morceau
   de 48 Ko ; un morceau remplacé en route est refusé et l'appli attend le bon.
5. **Un nom d'utilisateur = un compte** sur chaque appareil : le mien, ceux de l'équipe, mes contacts, sinon le premier vu.
   Un autre compte qui prend le même nom s'affiche « nom~1a2b3c4d » (la fin de son identifiant), avec un avertissement
   sur son profil : il ne peut ni recevoir les messages écrits au premier, ni écrire dans ses conversations. Changer de
   nom pour celui d'un compte déjà vu est refusé.
6. **L'équipe** (`ADMINS`) : ses clés sont dans le code ; une fiche à son nom avec d'autres clés est refusée, son nom
   d'utilisateur ne peut être pris par personne.
7. **Clé confirmée par message privé** : chaque message privé (chiffré avec la clé commune des deux comptes) porte la
   clé de signature de son auteur ; elle remplace une clé épinglée sur une fausse fiche.
8. **Identifiants liés** : une publication, story, commentaire ou message de groupe créé depuis la v39 a un identifiant
   qui porte l'empreinte de son auteur ; recopié sous un autre compte pour prendre sa place sur les relais, il est refusé.
9. **Un membre d'un groupe ne peut plus écrire au nom d'un autre** (messages de groupe signés).
10. **Mémoire bornée** contre l'inondation (fiches, épingles, noms, « j'aime », commentaires, abonnements). Ce qui
    attend la fiche de son auteur est borné en nombre (2 000), en taille (8 Mo) et en temps (30 s). Au-delà, seul son
    sujet est gardé, et il est redemandé aux relais quand la fiche arrive : une inondation de faux comptes ne fait rien
    perdre aux vrais. Les fiches sont demandées en premier, avant tout le reste.
11. **Supprimer mon compte** publie un effacement signé de ma fiche : les autres appareils l'oublient aussi.
12. **Lecture du réseau sans piège.** Tout ce qui arrive en JSON passe par `parseNet` (`js/net.js`), qui retire à tous
    les niveaux les clés qui piègent un programme JavaScript (`__proto__`, `toString`, `valueOf`). Et chaque filtre ne
    valide que du texte (`Shape`) : un champ qui n'en est pas (liste, objet) est refusé tel quel, jamais converti.
    Éprouvé par `tests/fuzz.test.js` : plus de 45 000 entrées piégées par passage, envoyées à tous les filtres (tirage
    fixé, rejouable ; `FUZZ_SEED=…` pour en essayer d'autres). Trouvé et corrigé ainsi : un message forgé
    `{"id": {"toString": 1}}` faisait planter un filtre au lieu d'être simplement refusé.
13. **Règle de sécurité de la page (CSP) resserrée.** Scripts externes acceptés seulement depuis les deux bibliothèques
    exactes qui en ont besoin (suivi du visage MediaPipe 1.3.0, lecture de texte Tesseract 6.0.1), au lieu de tout
    jsDelivr. Aucun gestionnaire d'évènement écrit dans la page, aucune balise `<style>` injectée, aucun objet
    (`object-src 'none'`). Vérifié dans Edge : ce qui doit marcher marche, un script d'un autre paquet est bloqué.

**Transition** : un compte pas encore passé à la v39 (fiche sans clé de signature) reste lisible jusqu'au
15 janvier 2027 ; les messages de groupe et réactions aux stories écrits avant le 18 décembre 2026 aussi (ils
disparaissent seuls en 14 jours et 24 heures).

## Ce qui avait changé avant (début décembre 2026)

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

**QR code (v50).** « Inviter » montre aussi un QR code qui, lui, porte la vraie clé (`#room/<code>/<clé>`) : il est fait pour
être montré **en personne**, et qui le scanne entre sans frapper (l'appli le dit à côté du code). La clé est gardée sur
l'appareil qui scanne et **retirée de l'adresse** aussitôt (ni favori, ni lien recopié). Le lien à envoyer de loin ne la porte
jamais.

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
- Les appels lancés depuis une conversation (code de 12 caractères, envoyé en message privé ECDH) ne changent pas.
  La Rencontre au hasard a changé dans la v45 (voir plus haut).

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
  de quelqu'un d'autre ne fait qu'envoyer la clé à ce quelqu'un (lui seul peut l'ouvrir). Depuis la v39, abonnements et
  désabonnements sont signés : un faux est refusé.
- **Fil « pour toi »** : ce que je regarde, aime ou passe reste sur mon appareil (`localStorage`) ; rien n'est envoyé.
  Seule l'**empreinte CLIP** d'une publication part avec elle (512 nombres : on ne peut pas reconstruire l'image avec,
  mais elle dit à peu près ce que l'image montre, ce que la publication dit déjà à qui la voit). Elle est calculée chez
  l'auteur : un auteur malhonnête peut en envoyer une fausse pour toucher d'autres personnes ; le temps passé et les
  « j'aime » corrigent vite. Le nombre de « j'aime » (popularité) peut être gonflé par de faux comptes : sans serveur, pas
  de parade. Aucun trait sensible (religion, santé, opinions…) n'est déduit : seulement 28 sujets visuels.
- **Réglages → Fil d'accueil** : « Plus récentes d'abord » (sans personnalisation), désactiver l'analyse, effacer ce que
  le fil a appris (y compris les réponses au sondage de la première semaine, gardées sur l'appareil).

### 3. N'importe qui peut vider un sujet retenu — corrigé dans l'appli (v39)

Les relais publics acceptent toujours qu'on vide un sujet. Depuis la v39, l'appli n'y voit plus un effacement (voir
plus haut) : seul l'effacement **signé** par l'auteur compte, et l'appareil de l'auteur republie ce qui a été vidé en
moins d'une minute. Tant que l'auteur n'est pas en ligne, un appareil qui arrive **pendant** que le sujet est vide ne
voit pas la publication. La vraie correction reste un serveur à nous (ou des relais avec contrôle d'accès par compte).

### 4. Pas de vrais comptes — en partie corrigé : 12 mots de récupération (9 décembre 2026, v32)

Pas de mot de passe ni de vérification : un compte = des paires de clés sur l'appareil. Depuis la v39, un nom
d'utilisateur est lié à un seul compte **sur chaque appareil** (voir plus haut) ; sans serveur, il n'y a pas de registre
commun des noms. Âge déclaratif.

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

**Avant un lancement public** (surtout la Rencontre, vidéo au hasard, en pause depuis la v46) : un vrai serveur de modération reste nécessaire.

### 6 bis. Diagnostic du clavier dans les stories

Réglages → « Signaler un problème » montre un journal des 80 derniers événements de l'appli (ouverture/fermeture de
story et pourquoi, focus, taille de l'écran, changement d'adresse). **Aucun contenu** (ni texte tapé, ni message) :
seulement des noms d'événements et des tailles. Il reste sur l'appareil ; l'utilisateur le copie s'il veut l'envoyer.

### 7. Dépendances chargées depuis des CDN sans contrôle d'intégrité

Voir `DEPENDENCIES.md`. Versions épinglées, mais la confiance repose sur jsDelivr / Hugging Face. Depuis la v39, la
page n'accepte de scripts externes que depuis les chemins exacts de ses deux bibliothèques (voir plus haut, point 13).

## Ce qui demande un budget (non fait, volontairement)

| Besoin | Pourquoi | Coût |
|---|---|---|
| Relais temps réel à nous | faiblesses 3, 5 ; contrôle d'accès | serveur + exploitation |
| Comptes (authentification) | faiblesse 4 | serveur ou service tiers |
| API de traduction officielle via un serveur à nous | faiblesse 2 + dépendance non officielle | facturé au caractère (tarifs à vérifier selon le fournisseur) |
| Serveur de modération | faiblesse 6 | serveur + personnes |
| Relais TURN | appels sur réseaux fermés | facturé au trafic |

Aucun de ces chiffres n'est estimé ici : il faut les devis réels des fournisseurs.
