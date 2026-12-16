# Multichat

Réseau social de photos où chacun parle sa langue. Les deux « plus » :

- **La Rencontre** (onglet du milieu) : un appel vidéo avec une personne au hasard, n'importe où dans le monde, avec **traduction instantanée**. Tu parles ta langue, elle parle la sienne : sous-titres traduits et voix traduite, en direct. « Suivant » pour passer à quelqu'un d'autre.
- **Le Direct traduit** : des salons vocaux où chacun parle sa langue et entend les autres à voix haute dans la sienne.

Plus de 80 langues et variantes.

## Arriver sur le site

- **Nouvel arrivant** : directement le formulaire d'inscription (prénom, nom d'utilisateur, photo, couleur). La langue est devinée d'après le navigateur et se change d'un toucher sur le formulaire (liste des langues, puis retour au formulaire, rien de perdu). Une fois inscrit : directement l'accueil (ou le salon / la publication du lien d'invitation).
- **Déjà inscrit** : en arrivant sur le site, toujours l'accueil, quelle que soit la dernière page ouverte. Exceptions : un lien partagé (salon, appel, publication) s'ouvre tel quel, et « actualiser » garde la page où l'on était.
- Il n'y a pas de mot de passe : le compte vit sur l'appareil (stockage du navigateur). Un autre navigateur ou téléphone = une nouvelle inscription.

## Le fil « pour toi »

L'ordre du fil se calcule **sur l'appareil** (`js/taste.js`) ; ce que je regarde et aime n'en sort pas.
- **Ce que montre chaque publication** : à la publication, l'appareil de l'auteur analyse la photo (ou trois images de la vidéo) avec **CLIP** (modèle d'OpenAI, licence MIT, par transformers.js ; `js/see.js`). Il en sort une empreinte de 512 nombres, envoyée avec la publication ; chacun en tire les sujets parmi 28 (cuisine, voyage, musique, sport, animaux…, préparés par `tools/see-build.cjs` dans `js/topics.js`). L'outil se télécharge la première fois (≈ 63 Mo), jamais en mode « économie de données » ; publication longue à analyser : elle part sans, et son empreinte suit.
- **Nouvel arrivant** : d'abord ce qui est populaire (« j'aime » et commentaires, un peu moins quand c'est ancien). Les publications des vrais comptes passent toujours avant les démos (dont les « j'aime » sont inventés), chacune rangée de la même façon.
- **Ensuite, de plus en plus, mon goût** : une empreinte apprise de ce que je fais — mon « j'aime » (+3), une vidéo regardée longtemps (+1) ou jusqu'au bout (+1,5), une publication passée tout de suite (−0,3). Plus un « j'aime » d'une personne que j'apprécie (celles que je suis, dont j'ai aimé une publication, à qui j'écris) : +1, donc **moins que mon propre « j'aime »**.
- Coups de pouce : compte suivi, toute nouvelle ; déjà vue (ou déjà aimée) : descend. Pas deux fois de suite le même auteur. Mes publications de moins de 10 minutes restent en haut.
- **Sondage de la première semaine** : pendant les 7 jours après l'inscription (réglage « Pour toi »), toutes les 20 publications, une petite carte demande « Cette vidéo t'a intéressé·e ? » sur celle qu'on vient de passer (pas une des miennes, une qu'on sait analyser). « Oui » : merci, on te proposera ce style, et le fil passe à la publication suivante. « Non » : merci, on ne te proposera plus ce style. Sous la réponse, « Changer mon vote » ramène à la question. Dans le fil, oui = +2, non = −2 (moins qu'un « j'aime », +3), et un « non » fait nettement descendre les publications du même sujet. Les réponses restent sur l'appareil ; « Effacer ce que le fil a appris » les efface aussi.
- **Réglages → Fil d'accueil** : « Pour toi » ou « Plus récentes d'abord » (sans personnalisation), analyser ou non mes photos, effacer ce que le fil a appris.
- Limites : la popularité vient de « j'aime » qui peuvent être gonflés (pas de serveur pour vérifier) ; l'empreinte est calculée chez l'auteur. Voir `docs/SECURITY.md`.

## Le fil

- **Partagé entre vrais comptes** (`js/board.js`) : ce que je publie, aime ou commente est vu par les autres comptes Multichat, en direct.
  - Pas de serveur à nous : tout passe par les relais MQTT publics en messages **« retenus »** (le relais garde le dernier message de chaque sujet et le redonne à chaque nouvel arrivant), chiffrés en AES-GCM avec une clé tirée du nom de l'espace (`monde` par défaut, `localStorage["mc.board"]` pour un autre espace).
  - Une photo ou une vidéo est coupée en **morceaux de 48 Ko**, gardés par HiveMQ et shiftr (EMQX ne garde que ~1 Ko) ; une petite image floue part avec la publication et s'affiche pendant que les morceaux arrivent. Vidéo jusqu'à 8 Mo : une vidéo plus lourde (galerie du téléphone) est d'abord **allégée sur l'appareil** (`shrinkVideo` dans `js/media.js` : rejouée sans bruit dans une image plus petite, avec un débit calculé pour tenir dans 8 Mo ; cela prend le temps de la vidéo, 2 minutes gardées au plus). Si on annule, elle reste sur l'appareil.
  - Sujets : `multichat/v1/<espace>/m/<id>` (publication), `/d/<id>/<n>` (morceaux), `/c/<id>/<commentaire>`, `/l/<id>/<compte>` (j'aime). Effacer = message vide.
  - **Réparation** : un relais public peut tout oublier. À chaque connexion, l'appareil vérifie ce que le relais redonne et republie ce qui est à lui (publications, commentaires, j'aime) ; une publication effacée est ré-effacée pendant 14 jours.
  - Tout ce qui arrive est vérifié (`cleanPost`, `cleanComment`) : identifiants, langue, dates, taille, type d'image (pas de SVG), on ne peut pas se faire passer pour un compte de démo.
  - Les anciennes publications de l'appareil sont partagées elles aussi à la première connexion.
- **Une identité à nous, pas celle d'Instagram**, « l'heure bleue » (le moment où il fait jour quelque part et nuit ailleurs) : brume et encre de nuit, indigo pour mes gestes, lagon pour ce qui est traduit, une seule lumière dorée (le point de la marque, l'onglet ouvert), titres et légendes en caractères d'imprimerie (Instrument Serif), repères en petites capitales, des filets fins à la place des cartes et des ombres.
  - **Ouverture** : les « … » de quelqu'un qui écrit (le dernier point doré), le nom, puis « bonjour » dans plusieurs langues (1,7 s, dans `index.html` pour s'afficher avant tout le reste ; plus courte si le téléphone demande moins d'animations).
  - **La une** : la langue à gauche, « multichat » et la date du jour au centre, les messages à droite.
  - **En ce moment** : des cartes portrait (la photo du moment, la personne, sa langue écrite dans sa langue), un filet indigo si on ne l'a pas encore vue.
  - **Publications** : la signature au-dessus (nom en italique d'imprimerie, lieu, heure, « JA → FR »), l'image, la légende comme une **citation**, « Écouter » et la note de traduction, puis j'aime / commentaires / partager / enregistrer sous un filet. Les nouvelles publications des autres apparaissent en haut (ou un bouton « Nouvelles publications » si on a déjà descendu).
  - **L'encart du Direct traduit** : une page d'encre au milieu du fil, « Salut, ça va ? » puis la même phrase dans une autre langue.
  - **Barre du bas (v47)** : cinq entrées, une icône et un mot chacune : Accueil, Explorer, **Direct en gros bouton rond de couleur vive au centre** (il dépasse de la barre), Messages et Activité (leurs pastilles de nouveautés sont là). Mon profil : l'avatar en haut à droite de chaque page principale. La Rencontre (en pause) n'a plus de bouton.
  - **L'espace d'une publication** : l'image en grand sur son reflet flou, la signature avec « Suivre », puis la **conversation** et un champ pour répondre, collé en bas.
  - **Explorer** en 2 colonnes, avec les langues en onglets typographiques (Toutes, English, 日本語…). **Profil** comme un carnet : médaillon, nom en grand, @nom, chiffres entre deux filets, publications en 3 colonnes.
  - **Mouvement** : chaque page entre en douceur, les éléments glissent en arrivant à l'écran, les images apparaissent en fondu (celles des autres comptes passent de floues à nettes), le cœur éclate quand on aime, la barre du haut s'efface quand on descend. Tout est coupé si le téléphone demande moins d'animations.
  - **Changer de page comme dans une vraie appli** (View Transitions) : la page suivante glisse par-dessus depuis le bord, l'ancienne recule un peu dans l'ombre ; le retour fait l'inverse (de gauche à droite en hébreu et en arabe) ; entre deux onglets, un fondu, et le point doré glisse d'un onglet à l'autre. Sur grand écran, un glissement court en fondu. Au retour, on retrouve l'endroit où on était dans la page. Pas de glissement vers les écrans d'appel, de salon, de caméra et de Rencontre. Les navigateurs pilotés par un automate (tests) ne glissent pas, sauf `localStorage["mc.vt"] = "1"`.
  - **Volets** : ils arrivent avec un léger rebond et se ferment en les tirant vers le bas (par la poignée, ou de n'importe où s'ils ne défilent pas) ; lâchés trop tôt, ils reviennent en place.
  - **Double toucher** : le cœur jaillit sous le doigt, un peu penché, puis s'envole ; une petite vibration sur Android.
  - **Réglages** en cartes groupées : ma langue d'abord, puis la voix, le micro, la sécurité, le fil d'accueil, la confidentialité.
- **« Écouter »** sur une publication : sa légende est lue à voix haute dans ta langue, avec la voix de la personne.
- **Vidéos qui parlent** : ce que je dis dans ma vidéo est écrit, avec le moment de chaque phrase. Sur ordinateur, c'est écrit pendant que je filme. Sur téléphone, non : la reconnaissance vocale y prend le micro, et la vidéo serait enregistrée **muette** (Android) ou coupée (iPhone). Après avoir filmé (ou choisi une vidéo de la galerie), l'écran de publication propose « **Ce que tu dis dans la vidéo** » : « **Écrire tout seul ce que je dis** » (voir plus bas), « Le dire pendant la vidéo » (la vidéo repasse sans le son, je redis mes phrases, chacune prend le moment où je la commence) ou « L'écrire » (une phrase par ligne, placées dans la vidéo selon leur longueur ; on peut corriger ce qui a été entendu). Les autres touchent « Écouter en français » (ou leur langue) : chaque phrase est traduite et dite au bon moment, avec des sous-titres sur la vidéo ; si la traduction est plus longue que la phrase d'origine, la vidéo attend la voix. « Voix traduite / Voix d'origine » pour basculer. Le vrai son d'une vidéo filmée baisse pendant la traduction (sur iPhone, où le volume ne se règle pas, il est coupé le temps de la phrase). La vidéo démarre pendant le toucher (sinon l'iPhone la garde muette) ; une traduction pas encore prête la fait attendre. Sur téléphone, la traduction est lue par la **voix en ligne d'abord** (un vrai son, comme une musique : il passe même si l'iPhone est en mode silencieux et pendant que la vidéo joue), la voix du téléphone en secours ; idem pour « Écouter » une légende, les messages vocaux et l'essai de voix. Les quatre vidéos de démo (`vid/`, sans son) parlent japonais, espagnol, arabe et portugais.

- **Écrit tout seul** (`js/stt.js`, `js/stt.worker.js`) : sur téléphone, la reconnaissance vocale du navigateur n'écoute que le micro, jamais une vidéo déjà filmée (sur ordinateur, seul Chrome 135+ sait le faire). L'appli fait donc tourner **Whisper** (libre, modèle `onnx-community/whisper-base` allégé, ≈ 80 Mo) dans le navigateur, avec transformers.js, à part de l'écran (worker). Le son de la vidéo est décodé et ramené à 16 kHz sur l'appareil ; **rien n'est envoyé**. La première fois, un bouton le propose (téléchargement ≈ 80 Mo, gardé ensuite dans le cache « transformers-cache », que le service worker n'efface jamais) ; ensuite, chaque nouvelle vidéo est écrite toute seule. Phrases et moments viennent de Whisper ; ce qu'il invente sur du silence ou de la musique (« Sous-titres réalisés par… », « [Musique] ») est écarté. Publier avant la fin : la vidéo attend la fin de l'écriture. Sur ordinateur, une vidéo de 10 s s'écrit en 5 à 10 s (plus lent sur téléphone).

## Voix ressemblante (gratuite)

- Chaque traduction est lue avec une voix **proche de celle de la personne** : voix d'homme ou de femme, plus grave ou plus aiguë, plus posée ou plus rapide. Ce n'est **pas** sa vraie voix (un clonage de voix demande un service payant et un serveur) : c'est la voix du téléphone la plus proche, réglée pour lui ressembler.
- **Mesure sur l'appareil** (`js/timbre.js`) : la hauteur de la voix (méthode YIN, 70 à 400 Hz) et le débit (« bosses » d'énergie, à peu près une par syllabe). Rien n'est enregistré : seuls ces deux nombres sont gardés et partagés. Réglé sur une vraie voix lue lentement, normalement et vite (3,3 / 4,4 / 5,2 syllabes par seconde).
- **« Ma voix »** (Réglages, et une carte dans le Direct tant qu'elle n'est pas mesurée) : lire une phrase 6 secondes, voir « Voix grave · Débit normal », l'écouter dans une autre langue, la garder. La voix se mesure aussi pendant les appels vidéo (seulement quand c'est moi qui parle) et les messages vocaux.
- Le profil part avec le « bonjour » des salons et des appels, avec mes publications et avec ma fiche : mes amis entendent mes traductions, mes vidéos et mes messages vocaux avec cette voix. Les comptes de démo ont leur voix aussi.
- Choix de la voix : homme ou femme d'après le nom de la voix (Windows, Edge, Apple, Chrome) ; les voix « pour rire » du Mac sont écartées. Voix en ligne (une seule voix par langue) : rendue plus grave en la ralentissant. Interrupteur « Voix ressemblante » dans les Réglages.

## Stories (24 heures)

- « Ta story » dans la barre du haut : une photo ou une vidéo (galerie ou caméra à effets), avec une phrase. Elle part sur l'espace partagé (`/s/<id>`, morceaux comme une publication) et **s'efface d'elle-même après 24 heures** (sur l'appareil et sur les relais).
- Les autres la voient arriver avec un anneau de couleur ; la phrase est **traduite dans leur langue** (« Écouter » la lit avec la voix ressemblante). Toucher à droite / à gauche : suivante / précédente ; garder le doigt : pause ; glisser sur le côté : personne suivante ; glisser vers le bas : fermer.
- **Activité (v42)** : un onglet de la barre du bas (le cœur, depuis la v47), avec un badge pour ce qui est nouveau. Une page : qui a aimé ma publication (« Dana et 3 autres » sur une seule ligne), qui l'a commentée (le commentaire, traduit), qui me suit maintenant (bouton « Suivre aussi »), qui a aimé ou commenté ma story ; la photo concernée à droite ; « Nouveau » puis « Plus tôt ». Rien de plus sur le réseau : ce que les relais apportent déjà est gardé sur l'appareil, avec sa vraie date, 30 jours et 150 lignes au plus. Les comptes bloqués n'y apparaissent pas. Limite : rien quand l'appli est fermée (il faudra un serveur pour des notifications).
- **Mentions @nom (v44)** : écrire « @nom » (son nom d'utilisateur) dans une publication, un commentaire, une bio ou un message en fait un lien vers son profil (aussi dans la traduction, si le @nom y reste). La personne citée le voit dans « Activité » (« Dana t'a cité dans une publication / un commentaire », avec le texte) ; un commentaire sur sa propre publication n'y fait qu'une ligne, « a commenté ». Pas de lien dans les aperçus qui sont déjà des liens (liste des conversations, Activité). Rien de plus sur le réseau : chacun repère son @nom dans ce qui arrive déjà. Limite : pas de suggestion de noms en tapant @.
- **Suggestions @nom (v57)** : en tapant « @ » dans une légende, un commentaire, la bio, un message ou une réponse à une story, une petite liste de personnes s'ouvre au-dessus du champ ; chaque lettre la resserre (le nom d'utilisateur, ou un mot du nom, qui commence par ces lettres). D'abord ceux que je suis, à qui j'écris ou qui me suivent, puis les autres comptes connus de l'appli ; 6 au plus ; ni moi, ni les comptes bloqués. Un doigt, Entrée ou Tab écrit « @nom » suivi d'un espace ; Échap ferme la liste (sans fermer la feuille ni envoyer). Pas au milieu d'un mot (adresse e-mail). Rien ne part sur le réseau.
- **#mots (v61)** : un « #mot » dans une légende, un commentaire, une bio ou un message devient un lien vers sa page : toutes les publications dont la légende le porte, la plus récente d'abord, avec leur nombre. Toutes les langues (#voyage, #טיול) ; majuscules et accents comptent pour un même mot (#Été = #été) ; au moins une lettre (#1 n'en est pas un) ; pas collé à un mot (C#) ni dans une adresse. Dans une traduction, seuls les #mots de l'original restent des liens (un mot traduit mènerait ailleurs). La page montre les publications que l'appli connaît (les miennes et celles que les relais ont apportées) : rien de plus n'est demandé au réseau.
- **Épinglées (v62)** : le menu « ⋯ » de ma publication propose maintenant « Épingler sur mon profil » (ou « Ne plus épingler ») avant « Supprimer ». Trois au plus (une quatrième est refusée avec un message), la dernière épinglée en premier ; elles passent en tête de mon profil avec une punaise, chez tout le monde. La liste part dans ma fiche signée (champ `pinned`, vérifié : 3 identifiants au plus, sans double) : personne d'autre ne peut la changer, et chacun n'y montre que mes propres publications. Une publication effacée sort de la liste ; la liste est dans la sauvegarde des 12 mots.
- **Appel à deux : raccrocher (v64)** : dans un appel lancé depuis une conversation, quand l'autre raccroche, l'appel se termine aussi de mon côté (« Dana a raccroché ») et je reviens à la conversation. Avant, je restais seul sur l'écran d'appel, « en attente », comme dans un salon à plusieurs. Les appels à plusieurs ne changent pas.
- **Appels de groupe (v66)** : dans un groupe, les boutons 📞 et 🎥 en haut lancent un appel pour tout le groupe. Un message « appel » part dans le groupe (chiffré comme les autres, avec un code de salon tiré au hasard) : chez les membres présents dans l'appli, ça sonne avec le nom du groupe ; dans la conversation, une bulle « Rejoindre » reste 2 heures, pour entrer même après avoir refusé ou en arrivant plus tard. Chacun entre et sort quand il veut, l'appel continue tant qu'il reste quelqu'un ; 6 personnes à la fois au plus (comme avant). Le code est vérifié à la réception (12 lettres ou chiffres). Même occasion : la mise en relation réessaie plus fort (à 5, 9, 14 et 20 s : renvoi de nos chemins réseau perdus par un relais, puis nouvelle recherche des deux côtés) ; le premier appel restait parfois bloqué sans jamais se connecter.
- **La sonnerie se voit et s'entend (v65)** : un appel qui arrive alors que l'appli n'est pas sous les yeux (autre onglet, fenêtre réduite, appli en arrière-plan mais pas fermée) fait une notification du système (« Dana — Appel audio entrant… ») ; un clic la ramène, elle s'efface quand on revient ou que ça s'arrête. Le titre de l'onglet clignote (« 📞 Dana t'appelle »). Le son : un seul lecteur, débloqué au premier toucher de l'appli (avant, il était créé au moment de sonner et restait souvent muet). La permission des notifications est demandée une fois, à un geste (j'appelle, je réponds, j'écris). Limite : appli fermée ou téléphone verrouillé, rien ne sonne ; il faudra les notifications « push » (un serveur).
- **Enregistrés (v48)** : le signet sous une publication existait mais ne menait nulle part ; il y a maintenant la page « Enregistrés » (l'icône signet en haut de mon profil). Plus récente d'abord ; un clic ouvre la publication. Chaque enregistrement garde une petite copie (auteur, date, début du texte, petite image de 200 px) : si les relais oublient la publication, sa tuile reste (effacée), et un clic propose de la retirer. Si l'auteur efface sa publication, elle part aussi des enregistrements. 300 au plus. Rien ne quitte l'appareil : personne, pas même l'auteur, ne sait qui a enregistré quoi.
- **À la une (highlights, v41)** : sur une de mes stories, le bouton 🔖 « Garder à la une » la range sous un nom (« Été », « Voyages »…). Elle reste alors sur mon profil après 24 heures, dans une bulle à son nom, **pour les mêmes personnes qu'avant** (mes abonnés, ou mes amis proches) : même clé, même chiffrement, seule la limite de 24 heures saute (`hl` dans l'en-tête, `cleanHl`). La mettre à la une ou l'en retirer ne renvoie que l'en-tête, pas la photo. Retirée après 24 heures, elle est effacée des relais et de l'appareil. Un nouvel abonné voit aussi mes stories à la une.
- **Pour mes abonnés seulement** : une story ordinaire ne s'ouvre que chez les comptes qui me suivent (bouton « Suivre » sur un profil ou une publication). Comme les amis proches, elle a sa propre clé, envoyée chiffrée à chacun d'eux ; quand quelqu'un s'abonne, mon appareil la lui ouvre en republiant seulement l'en-tête (pas la photo). « Visible par tes abonnés (n) » avant de partager. Le nombre d'abonnés d'un vrai compte est le vrai (les abonnements sont publics dans l'espace partagé, `/f/<compte suivi>/<abonné>`). Les stories des comptes de démo restent visibles par tous.
- **Répondre** (texte ou réaction ❤️ 😂 …) : la réponse arrive dans les messages privés, chiffrée, avec une petite image de la story (« A répondu à ta story »).
- **En privé / Pour tous** : en écrivant sous une story, deux boutons choisissent à qui va le texte : à l'auteur seul (message privé), ou en commentaire visible par tous ceux qui voient la story (sur une story amis proches, le bouton dit « Amis proches » : le commentaire est chiffré avec sa clé). Pendant qu'on écrit, la story est en pause et reste visible en entier au-dessus du champ (et du clavier, mesuré par `visualViewport`) ; après l'envoi, on reste sur la même story, le champ ouvert : on peut répondre en privé puis commenter. Les commentaires s'affichent en petit sur la story ; s'il y en a plusieurs, chacun reste **2 secondes**, puis le suivant.
- **Vu par** : chacun qui l'ouvre laisse une trace chiffrée (`/v/<story>/<compte>`) ; l'auteur voit « Vu par n » et la liste. Il peut l'effacer : elle disparaît aussi chez les autres.
- **Amis proches** : une story que seuls les comptes choisis peuvent voir (bouton vert « Amis proches » au moment de partager ; liste modifiable, gardée sur l'appareil). Elle a sa propre clé, tirée au hasard, envoyée chiffrée à chacun des comptes choisis comme un message privé (ECDH) ; la story, ses morceaux et ses « vu par » sont chiffrés avec cette clé : avec la seule clé de l'espace partagé, on ne lit rien. Anneau et étiquette verts. La liste est figée au moment de la publication (la réparation la republie pour les mêmes comptes).
- **Son** (« Ajouter un son », en haut de l'écran de création) : ma voix enregistrée, ou un son du téléphone (les 30 premières secondes, en WAV mono, lu partout). Il part à côté de la story (`/d/<id>-a/…`), chiffré avec la même clé : amis proches compris. Une photo avec un son reste à l'écran le temps du son ; sur une vidéo, il remplace son son. Bouton pour couper / remettre le son.

## Son des vidéos du fil

Une vidéo filmée par quelqu'un garde son **son d'origine** : tant qu'on n'a pas demandé la traduction, on l'entend (celle qui est le plus à l'écran, une seule à la fois). Son bouton coupe le son du fil, ou le donne à cette vidéo-là ; le choix est gardé. Silence pendant une story, une traduction ou la lecture d'une légende. Les navigateurs n'autorisent le son qu'après un premier toucher sur la page (sur iPhone, parfois seulement pendant un toucher : la vidéo reste muette et son bouton remet le son).

## Notre moteur de traduction, sur l'appareil (v53)

- Réglages → **« Traduction Multichat (sur l'appareil) »** : notre moteur traduit sur le téléphone ou l'ordinateur lui-même, et ça marche **sans connexion** (avec « Traduire seulement sur l'appareil », aucune phrase ne part chez Google). Chaque langue se télécharge une fois (≈ 200 Mo pour une langue reliée directement à la tienne, ≈ 400 Mo pour une langue qui passe par l'anglais), en wifi ou après accord.
- 21 langues avec le français (afrikaans, allemand, anglais, arabe, chinois, danois, espagnol, finnois, hébreu depuis la v58, hindi, hongrois, indonésien, italien, néerlandais, roumain, russe, suédois, tchèque, ukrainien, vietnamien, xhosa).
- Il sert partout : messages, publications, commentaires, et la **traduction de l'oral** (Direct, appels). Ses modèles se chargent d'avance quand quelqu'un arrive dans une conversation.
- **Depuis la v56, en ligne, il sert de relais** : Google répond plus vite (0,1 à 0,2 s contre 0,3 s sur un ordinateur, davantage sur un téléphone) et mieux vers l'anglais. Notre moteur démarre dès qu'internet tarde (0,3 s pour les sens où il égale Google, 0,8 s pour les autres) ou refuse, et la première réponse gagne. Hors connexion, il passe d'abord.
- **« Traduire seulement sur l'appareil »** : aucune phrase n'est envoyée sur internet pour être traduite, et la voix lue est celle de l'appareil. Une langue non téléchargée n'est pas traduite. La reconnaissance de la voix reste celle du navigateur.
- Ce qui est à nous : le moteur (`js/mt.js`, `js/mt.worker.js`), le choix du chemin entre langues, nos expressions toutes faites (`js/idioms.js`), le découpage, la gestion des langues, le secours. Les modèles eux-mêmes sont libres (OPUS-MT, université d'Helsinki, CC-BY 4.0) : entraîner les nôtres demanderait des données et une puissance de calcul hors de portée pour l'instant. Mesures : `docs/BENCHMARKS.md`.

## Notre reconnaissance de la voix, sur l'appareil (v55)

- Réglages → Traduction Multichat → **« Écrire ta voix sur l'appareil »** : Whisper écrit ce que tu dis directement sur ton appareil. Ta voix ne part plus sur internet (la reconnaissance du navigateur, elle, passe par Google, Apple ou Microsoft), et ça marche aussi dans Firefox, qui n'en a pas.
- Deux choix : **Rapide** (≈ 41 Mo, moins d'une seconde par phrase sur un ordinateur depuis la v56, un peu moins juste, conseillé sur téléphone) ou **Précis** (≈ 80 Mo, ≈ 1,5 s, le même outil qui écrit les vidéos).
- Notre détecteur de parole découpe les phrases : la phrase s'écrit après une courte pause (0,5 s), pas pendant qu'on parle ; une très longue phrase part en morceaux.
- Avec notre moteur de traduction et la voix de l'appareil, **tout l'oral se fait alors sans internet ni Google** : la voix est écrite, traduite et lue sur l'appareil. Seul le transport des phrases entre les personnes passe encore par les relais (chiffré).
- Limite : plus lent que la reconnaissance du navigateur, qui écrit pendant qu'on parle. À essayer sur un vrai téléphone.

## Plus rapide, surtout sur téléphone (v56)

- **Plusieurs cœurs pour nos moteurs** : le navigateur ne les donne qu'à une page « isolée », et GitHub Pages ne permet pas d'envoyer les en-têtes qu'il faut. Le service worker (`sw.js`) les ajoute lui-même à la page et aux workers (`Cross-Origin-Embedder-Policy: credentialless`, pour que les sons et polices des autres sites se chargent encore). Mesuré sur PC : voix écrite **deux fois plus vite** (Précis : 3,0 → 1,4 s pour 6 s de parole ; Rapide : 1,6 → 0,8 s), traduction ≈ 20 % plus rapide. Un téléphone Android (8 cœurs) en profite aussi ; l'iPhone aussi depuis la v58 (voir plus bas). Effet à partir de la deuxième ouverture après la mise à jour.
- **Première phrase sans attente** : un modèle perdait ≈ 3 s à sa toute première phrase (le moteur de calcul se prépare). Il fait maintenant cette préparation au chargement, avec une phrase pour rien : la première vraie phrase passe en 0,27 s au lieu de 3 s.
- **Hors connexion, pour de bon** : transformers.js vérifiait des fichiers du modèle sur internet à chaque démarrage, sans la version figée ; sans connexion, un modèle pourtant téléchargé ne démarrait pas. Ces vérifications sont servies depuis la copie gardée sur l'appareil (`js/hub.js`) : nos moteurs marchent sans réseau, et démarrent sans ces allers-retours en ligne.
- **Bibliothèques gardées sur l'appareil** : celles de nos moteurs (versions figées, sur cdn.jsdelivr.net) sont gardées par le service worker (« transformers-lib ») : pas de nouveau téléchargement, et pas de vérification réseau à chaque démarrage.
- **Le meilleur traducteur d'abord** (voir plus haut) : en ligne, Google ; notre moteur en relais immédiat si internet tarde ou coupe.

## L'hébreu sur l'appareil, et l'iPhone d'abord (v58)

- **L'hébreu dans notre moteur** : aucun modèle de traduction hébreu n'existait dans un format que le navigateur sait lire. Nous avons converti nous-mêmes quatre modèles libres OPUS-MT (université d'Helsinki, licence Apache 2.0) : **français → hébreu, anglais → hébreu, espagnol → hébreu, hébreu → espagnol**. Ils sont servis par notre site (dossier `models/`, ≈ 145 Mo chacun ; crédits et licence dans `models/README.md`), pas par Hugging Face. L'hébreu vers le français, l'anglais et les autres langues passe par l'espagnol (son modèle vers l'espagnol est le meilleur des quatre) ; les autres langues vers l'hébreu passent par l'anglais. Une personne qui parle hébreu peut ainsi télécharger 20 langues.
- Qualité mesurée (chrF, même corpus de 20 phrases, ce que l'appli exécute) : anglais → hébreu 76,3 (Google 78,5), français → hébreu 70,8 (73,9), espagnol → hébreu 70,7 (78,8), hébreu → espagnol 79,6 (80,4) ; par l'espagnol, hébreu → français 63,8 (69,3) et hébreu → anglais 60,5 (71,8). Avant, notre moteur ne savait pas traduire l'hébreu du tout (le seul modèle essayé donnait 43 de l'hébreu vers le français, et rien d'utilisable vers l'hébreu). Environ 0,1 s par phrase sur un ordinateur pour un sens direct. En ligne, Google reste devant pour l'hébreu depuis le français ; notre moteur prend le relais si internet tarde, et traduit seul hors connexion.
- **Deux fois plus rapide, toutes langues** : les modèles que nous utilisions recalculaient toute leur couche de sortie à chaque mot produit. Le moteur la prépare maintenant une fois au chargement : **525 → 269 ms par phrase** dans Edge, traductions identiques au mot près. Elle prend ≈ 170 Mo de mémoire en plus par modèle : seulement pour les deux premiers modèles chargés (une conversation : un sens et l'autre), pour ménager la mémoire d'un téléphone. Nos modèles hébreux sont construits sans ce défaut : **0,24 s par phrase**, sans mémoire en plus.
- **iPhone** :
  - **plusieurs cœurs aussi sur iPhone** : le service worker isole maintenant la page avec `Cross-Origin-Embedder-Policy: require-corp`, que Safari connaît (la v56 utilisait `credentialless`, que Safari ignore). Tout ce que l'appli charge d'autres sites l'autorise (vérifié : voix de Google, polices, cdn.jsdelivr.net, modèles des effets caméra). Vérifié avec le moteur de Safari (WebKit, profil iPhone 13) : page isolée, mémoire partagée disponible, voix écrite et traduction qui marchent.
  - **voix écrite sur l'appareil** : le son du micro est préparé pendant le toucher qui lance l'écoute (sinon Safari le laisse « suspendu » et le micro n'est pas écouté), et reprend au toucher suivant s'il le faut.
  - **langues et voix téléchargées gardées** : l'appli demande au navigateur de ne pas les effacer (`navigator.storage.persist`) ; et, sur iPhone, la page Traduction Multichat explique d'ajouter Multichat à l'écran d'accueil : sinon Safari peut effacer ce qu'un site a gardé s'il n'est pas ouvert pendant une semaine.
- Limites : **rien n'a été essayé sur un vrai iPhone** (le moteur WebKit sous Windows n'est pas iOS : mémoire, vitesse et micro peuvent différer). Les modèles hébreux font ≈ 145 Mo par sens (contre ≈ 102 Mo pour les autres) : français ↔ hébreu demande ≈ 390 Mo (dont l'espagnol ↔ français), à télécharger en wifi.

## Plus vite sur iPhone (v59)

- **Nos moteurs démarrent 6 fois plus vite dans Safari** : au démarrage d'un modèle déjà téléchargé, transformers.js vérifie l'existence de plusieurs fichiers ; `hub.js` répondait depuis l'appareil en **listant toute la réserve de modèles**, et Safari relit alors chaque fichier gardé (des centaines de Mo) : 3,4 s par vérification dans le moteur de Safari, contre presque rien dans Chrome (c'est pour ça que ça ne se voyait pas). Maintenant le fichier est cherché directement (on connaît sa version exacte), et les vérifications qui servent seulement à la barre de téléchargement ne sont faites que pendant un téléchargement. Mesuré dans le moteur de Safari (profil iPhone 13), première traduction quand le modèle doit démarrer : **17 à 19 s → 2,3 à 3,2 s** ; télécharger le français ↔ hébreu (2 modèles, serveur local) : **122 s → 10 s**. Vaut pour la traduction et pour notre voix écrite (Whisper) ; les autres outils (vidéos écrites, ce que montre une photo) trouvent aussi leurs fichiers directement.
- **Une seule demande pour plusieurs phrases** : un fil qui s'affiche, une conversation qui s'ouvre, des messages arrivés ensemble demandaient une traduction par phrase ; sur un réseau de téléphone, chacune partait souvent deux fois (la deuxième adresse de Google prend le relais après 0,35 s). Les phrases demandées au même moment partent maintenant **en une seule demande** (40 phrases au plus, par paire de langues). Mesuré dans le moteur de Safari (profil iPhone 13), 12 phrases à la fois : **24 demandes → 1**, et toutes traduites en **0,55 à 0,68 s** au lieu de 0,6 à 3,3 s. Si la demande groupée échoue ou tarde (0,8 s ; 1,5 s pour la toute première, le temps d'ouvrir la connexion, depuis la v60), chaque phrase repart seule, comme avant. Une phrase seule part comme avant.
- **Les messages traduits avant qu'on les ouvre** : un message privé ou de groupe est traduit dès son arrivée ; la conversation s'ouvre avec la traduction déjà là. En ouvrant une conversation avec quelqu'un qui parle une autre langue, ou dès qu'il commence à écrire (« … »), la connexion à Google s'ouvre et notre moteur démarre (langue téléchargée), avant que sa phrase n'arrive.
- **Plus de cœurs pour nos moteurs sur iPhone** : pour ne pas aider à reconnaître un appareil, Safari annonce 4 cœurs (2 sur les iPhone d'avant), et le moteur de calcul n'en prenait que la moitié : 2 fils de calcul (1 seul sur un iPhone plus ancien), alors qu'un iPhone a 6 cœurs. Sur les appareils Apple, nos moteurs (traduction et voix écrite) en prennent maintenant 3. Mesuré dans le moteur de Safari, 20 phrases français → hébreu : 1 fil 6,5 s, 2 fils 4,4 à 4,6 s, **3 fils 3,8 à 3,9 s**.
- **Notre moteur ne s'emballe plus** : une traduction est limitée à la mesure de sa phrase de départ (avant : jusqu'à 256 mots de modèle, plusieurs secondes sur un téléphone, quand un modèle se mettait à répéter un mot).
- « Jamais Google » : la petite demande qui ouvre la connexion à Google avant la première phrase ne part plus non plus.
- Essayé : traduire plusieurs phrases d'un seul passage dans notre moteur (2,5 fois plus vite), mais 4 phrases sur 16 sortaient différentes, pas toujours mieux : pas retenu.
- Limites : toujours **pas essayé sur un vrai iPhone** ; le meilleur nombre de fils sur iPhone (2 cœurs rapides, 4 économes) n'est pas mesuré, 3 est un choix prudent.

## Traduction instantanée, pendant qu'on parle

- Dans le Direct et les appels, les sous-titres de l'autre **se traduisent pendant qu'il parle** : au plus une demande à la fois par personne, au moins toutes les 0,7 s, sur la phrase en cours ; la phrase finie est ensuite traduite et lue à voix haute comme avant. Les traductions partielles ne sont pas gardées en mémoire (et n'ont pas de point final : la phrase n'est pas finie).
- **À l'écrit aussi** : ce qu'on tape dans un salon ou pendant un appel part en direct (champ `typed`), et les autres le lisent traduit **avant même l'envoi**, marqué « écrit… » au lieu de « parle… ». Sans frappe pendant 10 s, l'aperçu s'efface chez eux.
- **Messages privés** : « … » quand l'autre est en train d'écrire (signal éphémère sur `/t/<destinataire>/<expéditeur>`, jamais retenu par les relais, chiffré pour les deux comptes seulement ; envoyé au plus toutes les 3 s, effacé à l'envoi ou après 5 s sans taper ; chez l'autre, les points disparaissent d'eux-mêmes après 6 s).

## Appels, « Vu », corriger, effacer (vrais comptes)

- **Appeler depuis la conversation** (téléphone = audio, caméra coupée au départ ; caméra = vidéo) : l'appel part en message privé chiffré (`kind: 'call'`, code tiré au hasard par `crypto.getRandomValues`) et l'appel privé démarre aussitôt. Chez l'autre, **ça sonne** en plein écran (Répondre / Refuser, sonnerie et vibration si le navigateur l'autorise, 45 s au plus). Refuser, ou raccrocher avant la réponse, envoie `callno` : « Appel manqué » / « Sans réponse ». Un appel terminé montre sa durée.
- **« Vu »** sous mon dernier message : chacun publie, retenu et chiffré pour les deux (`/r/<destinataire>/<lecteur>`), jusqu'où il a lu. Réglage « Confirmations de lecture » (coupé : je n'envoie plus et je ne vois plus).
- **Appui long sur un message** (ou clic droit) : Copier ; **Modifier** et **Supprimer pour tous** pour les miens (messages `edit` / `del` avec `ref`, appliqués chez l'autre même s'ils arrivent avant le message ; l'original est aussi effacé des relais) ; **Apprendre les mots** pour un message reçu dans une autre langue ; **Traduire le texte de la photo** pour une photo.

## Apprendre en discutant

- « Apprendre les mots » découpe le message en mots (`Intl.Segmenter`, aussi pour le japonais, le chinois, le thaï) : toucher un mot le traduit, « Écouter » le dit dans sa langue, « Garder » le range dans **Mes mots** (profil). « Réviser » : des cartes (le mot, puis sa traduction ; « Je savais » / « À revoir », les moins sus d'abord).

## Groupes

- « Nouveau groupe » (en haut des messages) : un nom, des personnes avec qui on a déjà parlé (32 au plus). Le groupe a sa **propre clé** (AES-GCM, 256 bits, tirée au hasard), donnée à chaque membre dans un message privé chiffré (`kind: 'grp'`) ; ses messages sont chiffrés avec elle sur `/g/<groupe>/<message>` (retenus 14 jours : un membre ajouté plus tard voit les derniers messages). Chacun écrit dans sa langue et lit les autres traduits. Ajouter des personnes, quitter le groupe.
- Limite : tout membre a la clé ; un membre pourrait écrire « au nom » d'un autre membre du groupe (pas de signature par personne).

## Inviter par QR code, phrases prêtes, garder la conversation (v50)

- **Inviter** (salon, appel) montre un **QR code** à faire scanner avec l'appareil photo : la personne arrive directement, dans sa langue (elle s'inscrit d'abord si elle n'a pas de compte). Celui d'un salon à porte porte aussi la vraie clé : on entre sans frapper, c'est pour ça qu'il ne se montre qu'en personne ; la clé est retirée de l'adresse dès l'arrivée. Le lien envoyé de loin, lui, demande toujours l'accord du créateur. QR code écrit ici (`js/qr.js`, aucune bibliothèque extérieure), vérifié par un vrai lecteur.
- **Phrases prêtes** (Direct → « Phrases prêtes ») : politesse, restaurant, taxi et transports, hôtel, magasin, urgence et santé (8 phrases chacune). Un toucher : la phrase est traduite dans la langue de l'autre, dite à voix haute, et peut être montrée en grand. Toutes sont traduites d'un coup à l'ouverture et gardées : ensuite elles répondent tout de suite, même sans connexion.
- **Garder la conversation** (bouton ⤓ en haut d'un salon ou d'un appel) : chaque phrase avec l'heure, qui l'a dite, sa langue et sa traduction ; partager, télécharger (.txt) ou copier. Rien n'est envoyé.
- **Traduction sur l'appareil** (Chrome sur ordinateur, et Android récent ; pas l'iPhone) : quand la paire de langues y est, la phrase est traduite sans quitter l'appareil (gratuit, privé). La paire se télécharge toute seule pendant qu'on touche les boutons ; sinon, et si l'appareil tarde plus de 1,2 s, Google traduit. Réglages → « Traduire sur l'appareil quand c'est possible ».

## Face à face

- Un seul téléphone posé entre deux personnes (Direct → « Face à face ») : la moitié du haut est tournée vers l'autre. Chacun choisit sa langue, touche son micro (ou écrit) : sa phrase apparaît en grand, traduite, du côté de l'autre (déjà pendant qu'il parle), et se lit à voix haute. Pas besoin de compte pour l'autre.

## Traduire une photo

- Direct → « Traduire une photo » (ou appui long sur une photo reçue) : le texte est lu **sur l'appareil** par Tesseract (`js/ocr.js`, chargé la première fois depuis jsDelivr : ≈ 3 Mo + 2 à 4 Mo par langue ; le « worker » passe par `js/ocr.worker.js` pour respecter les règles de sécurité de la page), chaque ligne est traduite et **posée sur l'image** à sa place (fond pris sur la photo, taille ajustée). « Voir l'original », copier, écouter.

## Messages privés entre vrais comptes

- Chaque compte publie sa **fiche** sur l'espace partagé (nom, langue, photo, voix, **clé publique**) : on le trouve dans Explorer, on ouvre son profil, « Message ».
- **Chiffrés pour les deux seulement** : en plus de la clé de l'espace partagé, chaque message est chiffré avec une clé que seuls les deux comptes peuvent calculer (ECDH P-256 ; la clé secrète ne quitte jamais l'appareil). Un message envoyé « au nom » de quelqu'un d'autre ne s'ouvre pas et est ignoré. La clé d'un compte est retenue la première fois qu'on la voit : une autre clé publiée plus tard pour ce compte est ignorée.
- Texte, stickers, photos, vidéos (8 Mo au plus : une vidéo plus lourde est allégée avant de partir), messages vocaux : chacun écrit dans sa langue et lit dans la sienne ; un message vocal se lit aussi traduit, avec la voix ressemblante. Sur Android, si le son du message vocal est resté muet (micro pris par la reconnaissance vocale), le message part en texte et se lit avec la voix ressemblante.
- Les messages restent 14 jours sur les relais (le temps que l'autre les reçoive) ; l'expéditeur les republie si un relais les a oubliés. Pastille « nouveaux messages », conversations non lues en tête. Les appels depuis la conversation sont décrits dans la section « Appels » plus haut ; le lien d'appel vidéo privé marche aussi.

## La Rencontre (vidéo au hasard, traduite)

- **La Rencontre est en pause depuis la v46** (décision du 12 décembre 2026) : plus de bouton, plus de recherche ; l'adresse `#meet` affiche une page qui l'explique. Elle reviendra avec une vraie modération par un serveur. Un seul interrupteur : `MEET_LAUNCHED` dans `js/app.js` ; pour les essais, `localStorage mc.meet = 1` la rallume sur localhost seulement, et `MEET=1 npm run e2e` rejoue son scénario complet.
- **Mise en relation sans serveur à nous** (`js/match.js`, en pause) : les personnes qui cherchent s'annoncent dans un « hall » chiffré sur les relais MQTT ; des deux, celle qui a le plus petit identifiant propose un salon privé tout neuf, l'autre accepte. Une proposition sans réponse expire au bout de 3,5 s. **Depuis la v45, la Rencontre ne connaît pas le compte** : chaque recherche a une identité jetable (deux clés tirées au hasard, l'identifiant en est l'empreinte), chaque message du hall est signé, et la clé du salon (26 caractères) n'est jamais écrite dans le hall : elle est scellée avec un secret que seules les deux personnes partagent. Option « seulement une autre langue ».
- **Image et son d'égal à égal** (`js/rtc.js`, WebRTC) : la mise en relation des deux appareils passe par le salon chiffré, puis la vidéo va directement de l'un à l'autre. Serveurs STUN publics (Google, Cloudflare).
- **Traduction** : la reconnaissance vocale écrit ce que tu dis, l'autre appareil le traduit, l'affiche en grand (sous-titres) et le lit à voix haute pendant que la vraie voix baisse. On peut aussi écrire.
- **Sécurité** : 18 ans et plus (case à cocher), règles affichées, seul le prénom est montré (jamais la photo de profil), image floutée 2 s au début (ou jusqu'à « Afficher », dans les Réglages), bouton drapeau = signaler + bloquer + passer à la suite. Une personne bloquée n'est plus jamais proposée.
- Personne de libre ? On attend qu'une vraie personne cherche aussi (la personne de démo n'existe plus que pour les tests, voir plus bas).
- Aussi : **appel vidéo privé** par lien (Direct → « Appel vidéo privé »), **jusqu'à 6 personnes** : chacun est relié à chacun (une case vidéo par personne, son de tout le monde, sous-titres avec le prénom de qui parle), et la qualité d'image baisse un peu à plusieurs pour que les téléphones suivent. Appel vidéo de démo depuis un profil.
- **Téléphones difficiles** : certains coupent la reconnaissance vocale à chaque silence. Le micro n'écoute donc que quand quelqu'un d'autre est dans l'appel, et l'écoute ne s'arrête jamais pour de bon (essais espacés), dans les appels comme dans le Direct. Si un téléphone ne peut pas filmer et reconnaître la voix en même temps (micro pris par l'appel, la reconnaissance n'a encore jamais rien entendu), l'appli rend le micro à la reconnaissance vocale ; les autres entendent alors la phrase traduite, lue à voix haute (même s'ils parlent la même langue). Sur iPhone, la voix de traduction utilise la voix en ligne pendant les appels (la voix du système se tait en mode silencieux) ; si une voix ne démarre pas, l'autre prend le relais. Son bloqué par le navigateur : bouton « Toucher pour le son ».
- **Écho sans écouteurs** : ce que le micro capte en même temps que la voix d'un autre (sa voix qui sort du haut-parleur) n'est pas renvoyé. Une coupure réseau dans la Rencontre fait passer à quelqu'un d'autre après 12 s.

## Brouillons (v63)

Des photos et des vidéos qu'on veut publier mais qui ne sont pas finies, comme les brouillons de TikTok. **Gardés sur l'appareil seulement** : rien n'est envoyé (ni sur les relais, ni ailleurs) tant qu'on ne publie pas ; ils partent avec le compte quand on le supprime.

- **Les garder** : le bouton **Brouillon** à côté de « Partager » ; le retour (flèche) demande *Garder en brouillon / Supprimer / Continuer à modifier* ; et si on quitte autrement (retour du téléphone, un autre écran), la publication en cours est gardée toute seule, avec un message. L'appli qui passe en arrière-plan pendant qu'on écrit (un appel, l'iPhone qui ferme la page) garde aussi le travail tout de suite.
- **Les retrouver** : la page `#drafts` (une grille avec l'aperçu, la légende, la durée d'une vidéo et « il y a 2 j »), par la rangée **Brouillons** de la page de création et du profil ; un toucher reprend là où on s'était arrêté (média, filtre, légende, lieu, ce qui est dit dans la vidéo). La corbeille supprime, après confirmation. Publier un brouillon le retire de la liste.
- **Limites** : 30 brouillons au plus (message au 31e) ; s'il n'y a plus de place sur l'appareil, le message le dit au lieu de perdre le travail en silence. L'appli demande au navigateur de ne pas effacer ses données (`navigator.storage.persist`) dès le premier brouillon : sur iPhone, hors de l'écran d'accueil, Safari peut quand même effacer après une semaine sans ouverture. Les stories n'ont pas de brouillons.
- **Technique** : `js/drafts.js` (la logique, testée sans navigateur) et `draftDb` dans `js/media.js` : une base à part (`unisson-drafts`, pour ne pas bloquer la mise à niveau de `unisson` par un vieil onglet) avec deux fiches par brouillon, une légère (aperçu, légende, filtre : la liste s'affiche d'un coup) et une lourde (photo en pleine taille, vidéo : lue seulement à la reprise). Modifier la légende ne réécrit pas la vidéo.

## Messages, caméra à effets

- Messages : **photos et vidéos** (galerie ou caméra), **messages vocaux** enregistrés, transcrits et traduits (« L'entendre en français » les lit dans ta langue), **stickers** dont le texte s'affiche dans la langue de chacun, emoji.
- **Caméra à effets (v52, réalistes)** : 10 **rendus de couleur** façon photo et cinéma (Lumière dorée, Pellicule, Cinéma, Lumineux, Velours, Brume, Nuit, Noir et blanc argentique, Rétro) calculés en WebGL (exposition, balance des blancs, courbe en S, voile, teintes des ombres et des lumières, peau épargnée quand les couleurs sont renforcées, halo, grain, vignettage, voile de lumière) ; on glisse sur l'image pour passer de l'un à l'autre. **Effets réalistes sur le visage** : Peau nette, Bonne mine, Rouge naturel, Taches de rousseur, Lunettes de soleil, Lumière studio (reflet d'une lampe en anneau dans les yeux), et **Flou d'arrière-plan** (la personne découpée par MediaPipe, le fond flou, aussi pendant les appels). Les photos de la galerie reçoivent les mêmes rendus, appliqués dans l'image publiée : tout le monde les voit.
- Ancien texte, gardé pour l'historique : **filtres visage** façon Snapchat (chien, chat, lapin, lunettes, couronne de fleurs…) grâce au suivi du visage MediaPipe (chargé seulement quand on choisit un filtre visage), stickers emoji à placer. Touche = photo, maintenir = vidéo (30 s). Les mêmes effets marchent **pendant un appel**.
- Vidéos et vocaux enregistrés en **mp4 (H.264 + AAC)** quand le navigateur sait le faire : le seul format que tous les téléphones lisent, iPhone compris (webm en secours). Caméra à 1,6 Mbit/s : 30 secondes ≈ 6,5 Mo, donc toujours partageables.
- Photos, vidéos et vocaux sont rangés sur l'appareil (IndexedDB).
- **Signaler / bloquer** depuis un profil, une conversation, un salon ou un appel ; liste des comptes bloqués dans les Réglages.

## Comment marche le Direct

1. Le micro transforme ta voix en texte (reconnaissance vocale du navigateur : Chrome, Edge, Safari).
2. Le texte part, chiffré, aux autres personnes du salon (relais MQTT publics, trois à la fois).
3. Chaque téléphone traduit le texte dans la langue de son utilisateur (Google Traduction), puis le lit à voix haute.

Ce qui rend le Direct rapide et juste :

- **Pas d'attente du navigateur** : dès que la phrase ne bouge plus pendant 0,6 s, elle part (0,45 s pour une longue phrase ; le navigateur attend souvent 1 à 2 s de silence). Dès 0,25 s de pause, les autres commencent déjà à la traduire.
- **Deux adresses Google en relais** : la plus rapide ces derniers temps part d'abord ; si elle tarde (plus de 0,35 s, depuis la v49 : avant 0,9 s) ou est bloquée, l'autre répond.
- **Sur téléphone (v49)** : la voix en ligne de chaque traduction est préparée d'avance (elle part sans attendre le réseau) ; l'écran reste allumé pendant le Direct et les appels ; en revenant sur l'appli ou en changeant de réseau (wifi ↔ 4G), les relais sont vérifiés et rappelés tout de suite (avant : jusqu'à 30 s d'attente, et une connexion morte pouvait passer pour ouverte).
- **Expressions toutes faites** (`js/idioms.js`) : « J'ai la flemme », « Break a leg », « Ich verstehe nur Bahnhof », « 猫の手も借りたい »… sont remplacées par leur sens avant la traduction, en 14 langues (français, anglais, espagnol, allemand, italien, portugais, russe, japonais, chinois, arabe, hébreu, hindi, coréen, turc). Sinon la traduction se fait mot à mot.
- **Ponctuation remise** : majuscule, point, et « ? » quand la phrase est une question (sinon elle serait traduite comme une affirmation).

- Mode **mains libres** : le micro se met en pause pendant que la traduction parle, pour ne pas s'entendre soi-même.
- Mode **appuyer pour parler** : pratique sans écouteurs ou dans le bruit.
- On peut aussi écrire : le message est traduit et lu à voix haute chez les autres.
- Salons privés, salons ouverts à tous.
- **Pas de faux contenu pour les vrais utilisateurs (v37)** : les comptes, publications, stories, conversations et personnes simulées de démonstration sont cachés. Un nouveau compte voit un fil vide qui propose « Trouver des personnes » et « Inviter des amis ». Ce qui restait des démos sur un appareil (conversations, abonnements) est effacé. Pour les tests et les présentations seulement : `localStorage.setItem('un.demo', '1')` sur un appareil les rallume (marquées « Démo »). Les noms des comptes de démo restent réservés.
- **Salon ou appel vidéo privé : code de 6 caractères + accord de la créatrice** (`js/door.js`). Le code (ex. `K7M-2X9`) ne sert qu’à frapper : la personne qui ouvre le lien touche « Demander à entrer », la créatrice voit son nom et accepte ou refuse. Acceptée, elle reçoit la vraie clé du salon (26 caractères, jamais dans le lien) en message privé chiffré pour elle seule. La créatrice doit avoir l’appli ouverte pour répondre. Les anciens liens (codes de 9 caractères) marchent comme avant. Détails et limites : [docs/SECURITY.md](docs/SECURITY.md).
- **12 mots de récupération** (`js/seed.js`) : montrés à l'inscription, ils redonnent le même compte sur un autre appareil (« J'ai déjà un compte : mes 12 mots »), avec profil, abonnements et salons. Seulement pour les comptes créés depuis la v32.
- **Administration** (`js/admin.js`) : les signalements arrivent, chiffrés, chez les administrateurs écrits dans le code ; ils peuvent supprimer une publication ou bloquer un compte par une liste signée que chaque appareil vérifie. Sans serveur : notifications seulement quand l'appli est ouverte. Limites : [docs/SECURITY.md](docs/SECURITY.md).
- **Stories** : pendant qu'on écrit une réponse, la story reste ouverte et en pause. Réglages → « Signaler un problème » donne un journal (sans contenu) à copier si ça arrive encore.

## Lancer en local

```
npx serve .        # ou : python -m http.server
```

Le micro ne marche qu'en `https://` ou sur `localhost`.

## Langues de l'interface

Français et anglais sont écrits à la main. Les 77 autres langues et variantes (71 fichiers) sont traduites depuis l'anglais **à l'avance** et contrôlées (variables intactes, pas d'anglais oublié, longueur raisonnable) : fichiers `i18n/*.json`. Les libellés courts sont envoyés avec leur sens (« Live (diffusion en direct) »), sinon « Live » devient « Vivir ». Après avoir changé un texte :

```
npm run i18n                         # refait tous les fichiers (ou : npm run i18n -- es de ja)
npm run i18n -- --keys lv.code,g.ok  # refait seulement ces textes, dans toutes les langues
```

Le rapport `i18n/_rapport.txt` liste, pour chaque langue, les textes écartés (l'appli affiche alors l'anglais pour ceux-là). Quand la traduction automatique se trompe malgré tout (« استمع بعد » = « écouter après » en arabe), la bonne version va dans `FIXED` (`js/i18n.js`) : le générateur la remet à chaque fois.

## Tests

```
npm test           # transport, chiffrement, espace partagé (validation, publier/aimer/commenter/effacer),
                   # fiches et messages privés (seuls les deux lisent, faux expéditeur ignoré, clé retenue),
                   # voix ressemblante (hauteur, débit, choix et réglage de la voix), voix en ligne d'abord sur
                   # téléphone et voix du système en secours, vidéo écrite toute seule (son à 16 kHz, phrases et
                   # moments, inventions de Whisper écartées, langue),
                   # mise en relation, messages d'appel, expressions, micro, langues
npm run e2e        # parcours complet dans Edge (fausse caméra, faux micro) : vidéo qui parle écoutée en français,
                   # « Écouter » une légende, vidéo filmée en parlant, messages photo/vocal/sticker,
                   # caméra à effets, Rencontre entre deux navigateurs (vidéo + traduction, écho), signalement,
                   # appel privé à trois (vidéo et son reçus de chacun, micro rendu à la reconnaissance),
                   # Direct FR <-> EN avec vitesse mesurée, publications partagées entre les deux comptes
                   # (photo et vidéo rassemblées, vidéo écoutée en anglais, j'aime et commentaire traduit,
                   # effacement), messages privés traduits entre les deux, voix ressemblante (faux micro
                   # à voix grave : mesure, essai, l'autre l'entend avec une voix grave), vidéo qui parle
                   # (tests/parle.webm et parle.mp4) écrite toute seule par Whisper, publiée pendant l'écriture,
                   # puis écoutée en espagnol sur un faux téléphone Android (voix en ligne), vidéo de galerie
                   # trop lourde (faite par ffmpeg, s'il est installé) allégée, publiée et lue chez l'autre,
                   # traduction instantanée (Jake lit déjà en anglais pendant que Benjamin parle encore, et
                   # Benjamin lit en français ce que Jake tape avant l'envoi), « … » quand l'autre écrit un message privé,
                   # story entre les deux comptes (vue, texte traduit, réponse en message, « Vu par 1 », effacée),
                   # « Vu », message corrigé puis effacé chez l'autre, mots appris, appel qui sonne et décroché,
                   # groupe traduit, face à face, photo traduite (Tesseract)
                   # Le test utilise un espace partagé à lui (rien n'arrive chez les vrais utilisateurs).
```

## Documentation technique

`docs/AUDIT.md` (état et priorités), `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/DEPENDENCIES.md` (licences, ce qui est à nous), `docs/BENCHMARKS.md` (latences mesurées ; `npm run bench:browser` pour les refaire, et `npm run bench:load`, `bench:net`, `bench:quality` pour la charge, le réseau dégradé et la qualité de traduction).

## Limites de cette version

- Les publications, j'aime et commentaires sont **partagés entre vrais comptes**, mais sur des relais publics gratuits, sans garantie : ils peuvent oublier des messages (l'appareil republie alors les siens à sa prochaine connexion) ou limiter le volume. Avant un vrai lancement, il faut un serveur à nous (stockage des photos, comptes, modération). Les stories et une partie des comptes du fil restent des **démos**.
- Les noms d'utilisateur ne sont pas réservés : deux personnes peuvent choisir le même.
- Traduction et voix de secours : services gratuits de Google, sans garantie de volume (Google bloque une adresse quelques minutes si on lui envoie trop de phrases ; le relais vers la seconde adresse évite la panne). Pour beaucoup d'utilisateurs, passer à une API payante. La meilleure qualité pour les expressions et le ton viendrait d'une traduction par IA (Claude, DeepL), via un petit serveur à nous.
- Relais temps réel publics : bien pour tester, pas pour un lancement. Les messages sont chiffrés, mais il faudra un relais à nous.
- Firefox ne reconnaît pas la voix : on peut y écrire seulement.
- Écriture toute seule des vidéos : ≈ 80 Mo à télécharger la première fois, et quelques dizaines de secondes de travail sur un téléphone ancien. Whisper « base » se trompe parfois (bruit, accent, plusieurs personnes) : « L'écrire » permet de corriger avant de publier. L'iPhone peut effacer l'outil gardé si l'appli n'est pas ouverte pendant plusieurs semaines.
- **Signalements gardés sur l'appareil** : sans serveur, personne ne les reçoit. Le blocage, lui, marche tout de suite. Pour une vraie modération de la Rencontre (indispensable avant un lancement public), il faut un serveur : réception des signalements, bannissement, et idéalement détection automatique de nudité.
- Pas de relais TURN : sur certains réseaux très fermés (entreprise, certains réseaux mobiles), l'image ne passe pas ; la conversation traduite continue (sous-titres et voix). Un relais TURN payant (ou à nous) règle ça : `localStorage["un.turn"]`.
- Sur certains téléphones, l'appel vidéo et la reconnaissance vocale se disputent le micro : l'appli le détecte et passe en « voix traduite » (les autres n'entendent plus la vraie voix, mais la phrase lue) ; si même ça échoue, elle propose d'écrire. Sans écouteurs, une phrase dite en même temps qu'un autre est ignorée (on ne peut pas la distinguer de l'écho) : avec des écouteurs (Réglages → « J'ai des écouteurs »), rien n'est filtré.
- Appel à plusieurs sans serveur vidéo : au-delà de 6, chaque téléphone devrait envoyer trop d'images à la fois. Pour de grands groupes, il faudrait un serveur vidéo (SFU).
- Alléger une vidéo trop lourde prend le temps de la vidéo, et l'appli doit rester ouverte (en arrière-plan, tout s'arrête et reprend au retour). Firefox n'enregistre qu'en webm, que certains iPhone ne lisent pas.
- L'âge n'est pas vérifié (simple déclaration).

Photos : Unsplash, via Lorem Picsum (auteurs dans `img/credits.json`).
