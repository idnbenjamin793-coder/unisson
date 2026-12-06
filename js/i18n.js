// Unisson — textes de l'interface. Français et anglais écrits à la main ;
// les autres langues sont traduites depuis l'anglais et vérifiées à l'avance (i18n/*.json, tools/gen-i18n.mjs).
import { translateMany, tlOf } from './voice.js';

const FR = {
  'ob.tag': 'Parle ta langue. Le monde t’entend.',
  'ob.sub': 'Partage tes photos et discute de vive voix avec le monde entier : chacun parle sa langue et entend les autres dans la sienne, en direct.',
  'ob.start': 'Commencer',
  'ob.lang': 'Quelle langue parles-tu ?',
  'ob.langHint': 'Tu parleras dans cette langue, et tu entendras tout le monde dans cette langue.',
  'ob.search': 'Rechercher une langue',
  'ob.next': 'Continuer',
  'ob.you': 'Comment t’appelles-tu ?',
  'ob.name': 'Prénom',
  'ob.user': 'Nom d’utilisateur',
  'ob.photo': 'Ajouter une photo',
  'ob.go': 'C’est parti',
  'ob.invited': 'On t’attend dans un salon en direct. Choisis ta langue, puis entre.',
  'ob.n1': 'Tu parles {lang}',
  'ob.n2': '{name} l’entend en {lang}',
  'nav.home': 'Accueil', 'nav.explore': 'Explorer', 'nav.live': 'Direct', 'nav.msgs': 'Messages', 'nav.me': 'Profil',
  'feed.yourStory': 'Ta story',
  'feed.translated': 'Traduit de : {lang}',
  'feed.original': 'Voir l’original',
  'feed.seeTr': 'Voir la traduction',
  'feed.translating': 'Traduction…',
  'feed.likes': '{n} J’aime',
  'feed.comments': 'Voir les {n} commentaires',
  'feed.addComment': 'Ajouter un commentaire…',
  'feed.post': 'Publier',
  'feed.live': 'EN DIRECT',
  'feed.liveNow': '{name} est en direct. Rejoins la conversation, elle sera traduite pour toi.',
  'feed.join': 'Rejoindre',
  'feed.bannerT': 'Le Direct traduit',
  'feed.bannerX': 'Parle en {lang} : les autres t’entendent dans leur langue, et toi dans la tienne.',
  'feed.try': 'Essayer',
  'feed.share': 'Partager', 'feed.save': 'Enregistrer', 'feed.saved': 'Enregistré', 'feed.delete': 'Supprimer',
  'feed.copied': 'Lien copié',
  'feed.demo': 'Les comptes du fil sont des démos. Tes publications restent sur cet appareil.',
  'feed.end': 'Tu es à jour',
  'cm.title': 'Commentaires',
  'cm.empty': 'Aucun commentaire. Lance la conversation !',
  'ex.search': 'Rechercher des personnes ou des salons',
  'ex.people': 'Personnes', 'ex.rooms': 'Salons', 'ex.none': 'Aucun résultat',
  'cr.title': 'Nouvelle publication',
  'cr.pick': 'Choisir une photo',
  'cr.caption': 'Écris une légende dans ta langue : elle sera traduite pour chacun.',
  'cr.place': 'Ajouter un lieu',
  'cr.share': 'Partager',
  'cr.done': 'Publié !',
  'cr.f0': 'Normal', 'cr.f1': 'Lumière', 'cr.f2': 'Chaud', 'cr.f3': 'Froid', 'cr.f4': 'N&B', 'cr.f5': 'Rétro',
  'pf.posts': 'publications', 'pf.followers': 'abonnés', 'pf.following': 'abonnements',
  'pf.edit': 'Modifier le profil', 'pf.share': 'Partager le profil',
  'pf.empty': 'Partage ta première photo',
  'pf.speaks': 'Parle {lang}',
  'pf.settings': 'Réglages',
  'pf.follow': 'Suivre', 'pf.followed': 'Abonné·e', 'pf.message': 'Message', 'pf.call': 'Appel traduit',
  'ed.title': 'Modifier le profil', 'ed.bio': 'Bio', 'ed.save': 'Enregistrer', 'ed.photo': 'Changer la photo', 'ed.lang': 'Ma langue',
  'st.title': 'Réglages',
  'st.voice': 'Voix de la traduction',
  'st.voiceOn': 'Lire les traductions à voix haute',
  'st.rate': 'Vitesse de la voix',
  'st.mode': 'Micro',
  'st.hands': 'Mains libres',
  'st.handsHint': 'Parle quand tu veux. Le micro se met en pause pendant que la traduction parle.',
  'st.ptt': 'Appuyer pour parler',
  'st.pttHint': 'Garde le bouton appuyé pendant que tu parles. Pratique sans écouteurs ou dans le bruit.',
  'st.orig': 'Afficher aussi le texte original',
  'st.feedTr': 'Traduire automatiquement le fil',
  'st.test': 'Tester la voix',
  'st.testText': 'Bonjour ! Voici comment tu entendras les autres dans les salons.',
  'st.noVoice': 'Pas de voix installée pour cette langue sur l’appareil : la voix en ligne de Google Traduction prend le relais.',
  'st.privacy': 'Confidentialité',
  'st.privText': 'Les salons sont chiffrés de bout en bout : seules les personnes qui ont le lien peuvent les lire. La reconnaissance vocale passe par le service de ton navigateur (Google, Apple ou Microsoft) et la traduction par Google Traduction.',
  'st.reset': 'Effacer mes données',
  'st.resetQ': 'Tout effacer sur cet appareil ? Ton profil et tes publications seront supprimés.',
  'st.credits': 'Photos : Unsplash, via Lorem Picsum.',
  'st.about': 'Unisson · version de démonstration',
  'st.uiAuto': 'Interface traduite automatiquement',
  'st.install': 'Installer l’appli',
  'st.headset': 'J’ai des écouteurs',
  'st.headsetHint': 'Le micro reste ouvert pendant que la traduction parle : tu peux couper la parole, comme dans une vraie conversation.',
  'ms.title': 'Messages',
  'ms.write': 'Écris dans ta langue…',
  'ms.hint': 'Chacun écrit dans sa langue, chacun lit dans la sienne.',
  'ms.call': 'Appel traduit',
  'ms.empty': 'Aucune conversation',
  'lv.title': 'Direct',
  'lv.hero': 'Parle. Ils t’entendent dans leur langue.',
  'lv.heroSub': 'Crée un salon et envoie le lien : chacun parle sa langue et entend les autres traduits à voix haute, en direct.',
  'lv.create': 'Créer un salon',
  'lv.join': 'Rejoindre avec un code',
  'lv.code': 'Code du salon',
  'lv.go': 'Entrer',
  'lv.public': 'Salons ouverts à tous',
  'lv.online': '{n} en ligne',
  'lv.nobody': 'Personne pour l’instant',
  'lv.demo': 'Essayer seul avec {name}',
  'lv.demoSub': 'Démo : {name} parle {lang}, tu l’entends dans ta langue.',
  'lv.recent': 'Tes salons récents',
  'lv.offline': 'Connexion au direct…',
  'lv.noSR': 'Ton navigateur ne reconnaît pas la voix. Ouvre Unisson dans Chrome, Edge ou Safari. En attendant, tu peux écrire : tes messages sont traduits et lus à voix haute chez les autres.',
  'lv.how1': 'Tu parles dans ta langue',
  'lv.how2': 'Ta voix devient du texte, traduit pour chacun',
  'lv.how3': 'Chacun l’entend à voix haute dans sa langue',
  'lv.r.cafe': 'Café du monde', 'lv.r.voyage': 'Voyageurs', 'lv.r.foot': 'Foot', 'lv.r.cuisine': 'Cuisine',
  'lv.r.tech': 'Tech et IA', 'lv.r.musique': 'Musique', 'lv.r.langues': 'Échange de langues',
  'rm.invite': 'Inviter',
  'rm.inviteText': 'Viens parler avec moi sur Unisson : chacun parle sa langue et on se comprend en direct.',
  'rm.copied': 'Lien copié : envoie-le à qui tu veux',
  'rm.code': 'Code',
  'rm.waiting': 'Tu es seul·e ici. Envoie le lien du salon : la personne choisit sa langue et vous vous comprenez tout de suite.',
  'rm.you': 'Toi',
  'rm.listening': 'Je t’écoute…',
  'rm.paused': 'Traduction en cours…',
  'rm.micOff': 'Micro coupé',
  'rm.hold': 'Maintiens pour parler',
  'rm.tapToTalk': 'Touche pour parler',
  'rm.type': 'Écris dans ta langue…',
  'rm.leave': 'Quitter',
  'rm.listen': 'Écouter',
  'rm.mute': 'Ne plus entendre',
  'rm.unmute': 'Réentendre',
  'rm.voiceOff': 'Sous-titres seulement',
  'rm.voiceOn': 'Voix activée',
  'rm.micDenied': 'Le micro est bloqué. Autorise-le dans les réglages du navigateur (le cadenas à côté de l’adresse), puis réessaie.',
  'rm.netErr': 'La reconnaissance vocale a besoin d’internet.',
  'rm.langErr': 'Ton navigateur ne reconnaît pas encore cette langue à l’oral. Tu peux écrire, tes messages seront lus à voix haute chez les autres.',
  'rm.micErr': 'Aucun micro trouvé.',
  'rm.stuck': 'Le micro s’arrête sans cesse. Essaie Chrome, Edge ou Safari.',
  'rm.joined': '{name} est arrivé·e · parle {lang}',
  'rm.left': '{name} est parti·e',
  'rm.tip': 'Avec des écouteurs, la conversation est plus fluide.',
  'rm.trFail': 'Traduction indisponible',
  'rm.demoNote': 'Démo : {name} est simulé·e. Pour parler à une vraie personne, crée un salon et envoie-lui le lien.',
  'rm.start': 'Entrer dans le salon',
  'rm.ready': 'Ton micro va s’allumer. Parle normalement, en {lang}.',
  'rm.people': '{n} dans le salon',
  'rm.typing': 'parle…',
  'rm.offline': 'Connexion perdue, reconnexion…',
  'rm.private': 'Salon privé',
  'rm.handsShort': 'Mains libres', 'rm.pttShort': 'Appuyer pour parler',
  'g.ok': 'OK', 'g.cancel': 'Annuler', 'g.back': 'Retour', 'g.close': 'Fermer', 'g.copy': 'Copier', 'g.send': 'Envoyer',
  'g.yes': 'Oui, effacer',
};

const EN = {
  'ob.tag': 'Speak your language. The world hears you.',
  'ob.sub': 'Share your photos and talk out loud with the whole world: everyone speaks their own language and hears the others in theirs, live.',
  'ob.start': 'Get started',
  'ob.lang': 'Which language do you speak?',
  'ob.langHint': 'You will speak in this language, and you will hear everyone in this language.',
  'ob.search': 'Search for a language',
  'ob.next': 'Continue',
  'ob.you': 'What is your name?',
  'ob.name': 'First name',
  'ob.user': 'Username',
  'ob.photo': 'Add a photo',
  'ob.go': 'Let’s go',
  'ob.invited': 'Someone is waiting for you in a live room. Pick your language, then come in.',
  'ob.n1': 'You speak {lang}',
  'ob.n2': '{name} hears it in {lang}',
  'nav.home': 'Home', 'nav.explore': 'Explore', 'nav.live': 'Live', 'nav.msgs': 'Messages', 'nav.me': 'Profile',
  'feed.yourStory': 'Your story',
  'feed.translated': 'Translated from: {lang}',
  'feed.original': 'See original',
  'feed.seeTr': 'See translation',
  'feed.translating': 'Translating…',
  'feed.likes': '{n} likes',
  'feed.comments': 'View all {n} comments',
  'feed.addComment': 'Add a comment…',
  'feed.post': 'Post',
  'feed.live': 'LIVE',
  'feed.liveNow': '{name} is live. Join the conversation, it will be translated for you.',
  'feed.join': 'Join',
  'feed.bannerT': 'Translated live talk',
  'feed.bannerX': 'Speak {lang}: others hear you in their language, and you hear them in yours.',
  'feed.try': 'Try it',
  'feed.share': 'Share', 'feed.save': 'Save', 'feed.saved': 'Saved', 'feed.delete': 'Delete',
  'feed.copied': 'Link copied',
  'feed.demo': 'Accounts in the feed are demos. Your posts stay on this device.',
  'feed.end': 'You are all caught up',
  'cm.title': 'Comments',
  'cm.empty': 'No comments yet. Start the conversation!',
  'ex.search': 'Search for people or rooms',
  'ex.people': 'People', 'ex.rooms': 'Rooms', 'ex.none': 'No results',
  'cr.title': 'New post',
  'cr.pick': 'Choose a photo',
  'cr.caption': 'Write a caption in your language: it will be translated for everyone.',
  'cr.place': 'Add a location',
  'cr.share': 'Share',
  'cr.done': 'Posted!',
  'cr.f0': 'Normal', 'cr.f1': 'Bright', 'cr.f2': 'Warm', 'cr.f3': 'Cool', 'cr.f4': 'Black and white', 'cr.f5': 'Retro',
  'pf.posts': 'posts', 'pf.followers': 'followers', 'pf.following': 'following',
  'pf.edit': 'Edit profile', 'pf.share': 'Share profile',
  'pf.empty': 'Share your first photo',
  'pf.speaks': 'Speaks {lang}',
  'pf.settings': 'Settings',
  'pf.follow': 'Follow', 'pf.followed': 'Following', 'pf.message': 'Message', 'pf.call': 'Translated call',
  'ed.title': 'Edit profile', 'ed.bio': 'Bio', 'ed.save': 'Save', 'ed.photo': 'Change photo', 'ed.lang': 'My language',
  'st.title': 'Settings',
  'st.voice': 'Translation voice',
  'st.voiceOn': 'Read translations out loud',
  'st.rate': 'Voice speed',
  'st.mode': 'Microphone',
  'st.hands': 'Hands-free',
  'st.handsHint': 'Talk whenever you want. The microphone pauses while the translation is speaking.',
  'st.ptt': 'Push to talk',
  'st.pttHint': 'Hold the button while you speak. Handy without headphones or in a noisy place.',
  'st.orig': 'Also show the original text',
  'st.feedTr': 'Translate the feed automatically',
  'st.test': 'Test the voice',
  'st.testText': 'Hello! This is how you will hear the others in the rooms.',
  'st.noVoice': 'No voice installed for this language on this device: the online Google Translate voice takes over.',
  'st.privacy': 'Privacy',
  'st.privText': 'Rooms are end-to-end encrypted: only people who have the link can read them. Speech recognition goes through your browser’s service (Google, Apple or Microsoft) and translation through Google Translate.',
  'st.reset': 'Delete my data',
  'st.resetQ': 'Delete everything on this device? Your profile and your posts will be removed.',
  'st.credits': 'Photos: Unsplash, via Lorem Picsum.',
  'st.about': 'Unisson · demo version',
  'st.uiAuto': 'Interface translated automatically',
  'st.install': 'Install the app',
  'st.headset': 'I am wearing headphones',
  'st.headsetHint': 'The microphone stays on while the translation is speaking: you can interrupt, like in a real conversation.',
  'ms.title': 'Messages',
  'ms.write': 'Write in your language…',
  'ms.hint': 'Everyone writes in their language and reads in their own.',
  'ms.call': 'Translated call',
  'ms.empty': 'No conversations',
  'lv.title': 'Live',
  'lv.hero': 'Speak. They hear you in their language.',
  'lv.heroSub': 'Create a room and send the link: everyone speaks their language and hears the others translated out loud, live.',
  'lv.create': 'Create a room',
  'lv.join': 'Join with a code',
  'lv.code': 'Room code',
  'lv.go': 'Enter',
  'lv.public': 'Rooms open to everyone',
  'lv.online': '{n} online',
  'lv.nobody': 'Nobody yet',
  'lv.demo': 'Try it alone with {name}',
  'lv.demoSub': 'Demo: {name} speaks {lang}, you hear them in your language.',
  'lv.recent': 'Your recent rooms',
  'lv.offline': 'Connecting to live…',
  'lv.noSR': 'Your browser cannot recognize speech. Open Unisson in Chrome, Edge or Safari. Meanwhile you can type: your messages are translated and read out loud for the others.',
  'lv.how1': 'You speak in your language',
  'lv.how2': 'Your voice becomes text, translated for each person',
  'lv.how3': 'Everyone hears it out loud in their own language',
  'lv.r.cafe': 'World café', 'lv.r.voyage': 'Travelers', 'lv.r.foot': 'Football', 'lv.r.cuisine': 'Cooking',
  'lv.r.tech': 'Tech and AI', 'lv.r.musique': 'Music', 'lv.r.langues': 'Language exchange',
  'rm.invite': 'Invite',
  'rm.inviteText': 'Come talk with me on Unisson: everyone speaks their own language and we understand each other live.',
  'rm.copied': 'Link copied: send it to anyone',
  'rm.code': 'Code',
  'rm.waiting': 'You are alone here. Send the room link: the person picks their language and you understand each other right away.',
  'rm.you': 'You',
  'rm.listening': 'Listening…',
  'rm.paused': 'Translation playing…',
  'rm.micOff': 'Microphone off',
  'rm.hold': 'Hold to talk',
  'rm.tapToTalk': 'Tap to talk',
  'rm.type': 'Write in your language…',
  'rm.leave': 'Leave the room',
  'rm.listen': 'Listen',
  'rm.mute': 'Stop hearing this person',
  'rm.unmute': 'Hear this person again',
  'rm.voiceOff': 'Subtitles only',
  'rm.voiceOn': 'Voice on',
  'rm.micDenied': 'The microphone is blocked. Allow it in your browser settings (the padlock next to the address), then try again.',
  'rm.netErr': 'Speech recognition needs an internet connection.',
  'rm.langErr': 'Your browser cannot recognize this spoken language yet. You can type: your messages will be read out loud for the others.',
  'rm.micErr': 'No microphone found.',
  'rm.stuck': 'The microphone keeps stopping. Try Chrome, Edge or Safari.',
  'rm.joined': '{name} joined · speaks {lang}',
  'rm.left': '{name} left',
  'rm.tip': 'With headphones, the conversation flows better.',
  'rm.trFail': 'Translation unavailable',
  'rm.demoNote': 'Demo: {name} is simulated. To talk to a real person, create a room and send them the link.',
  'rm.start': 'Enter the room',
  'rm.ready': 'Your microphone will turn on. Speak normally, in {lang}.',
  'rm.people': '{n} in the room',
  'rm.typing': 'speaking…',
  'rm.offline': 'Connection lost, reconnecting…',
  'rm.private': 'Private room',
  'rm.handsShort': 'Hands-free', 'rm.pttShort': 'Push to talk',
  'g.ok': 'OK', 'g.cancel': 'Cancel', 'g.back': 'Back', 'g.close': 'Close', 'g.copy': 'Copy', 'g.send': 'Send',
  'g.yes': 'Yes, delete',
};

export const KEYS = Object.keys(FR);

/* ---------- Traduction automatique de l'interface ----------
   Les libellés courts sont ambigus pour une machine (« Live » → « Vivir », « Save » → « Ahorrar »,
   « Close » → « Cerca »). On envoie le sens entre parenthèses, puis on retire la parenthèse traduite.
   Les {variables} deviennent {0}, {1}… (sinon « {lang} » devient « {idioma} ») et « Unisson » est protégé. */
export const HINTS = {
  'nav.home': 'Home (main page of the app)', 'nav.explore': 'Explore (discover new content)', 'nav.live': 'Live (live broadcast)',
  'nav.msgs': 'Messages (private messages)', 'nav.me': 'Profile (my profile page)',
  'feed.live': 'LIVE (live broadcast)', 'feed.post': 'Post (publish the comment)', 'feed.join': 'Enter the live chat',
  'feed.try': 'Try it (test the feature)', 'feed.share': 'Share (the post)', 'feed.save': 'Save (bookmark)', 'feed.saved': 'Saved (bookmarked)',
  'feed.delete': 'Delete (the post)', 'feed.original': 'See original (the untranslated text)', 'feed.yourStory': 'Your story (photo story)',
  'cm.title': 'Comments (on the post)', 'ex.people': 'People (user accounts)', 'ex.rooms': 'Rooms (chat rooms)',
  'cr.title': 'New post (new photo publication)', 'cr.share': 'Share (publish the photo)',
  'cr.f0': 'Normal (photo filter)', 'cr.f1': 'Bright (photo filter)', 'cr.f2': 'Warm (photo filter with warm colors)', 'cr.f3': 'Cold (photo filter with cold colors)',
  'cr.f4': 'Black and white (photo filter)', 'cr.f5': 'Retro (photo filter)',
  'pf.posts': 'posts (number of photos published)', 'pf.followers': 'followers (number of people who follow me)',
  'pf.following': 'Following (social network: accounts I follow)', 'pf.follow': 'Follow (subscribe to this account)',
  'pf.followed': 'Following (I already follow this account)', 'pf.message': 'Message (send a private message)',
  'ed.bio': 'Bio (profile description)', 'ed.save': 'Save (the changes)',
  'st.hands': 'Hands-free (microphone mode)', 'st.ptt': 'Press and hold to talk', 'st.mode': 'Microphone (how the microphone works)',
  'ms.title': 'Messages (private messages)', 'lv.title': 'Live (live broadcast)', 'lv.code': 'Chat room code', 'lv.go': 'Enter (the room)',
  'lv.r.cafe': 'World café (name of a chat room)', 'lv.r.voyage': 'Travelers (name of a chat room)', 'lv.r.foot': 'Football (name of a chat room)',
  'lv.r.cuisine': 'Cooking (name of a chat room)', 'lv.r.tech': 'Tech and AI (name of a chat room)', 'lv.r.musique': 'Music (name of a chat room)',
  'lv.r.langues': 'Language exchange (name of a chat room)',
  'rm.invite': 'Invite (people to the room)', 'rm.code': 'Code (room code)', 'rm.you': 'You (myself, in the list of participants)',
  'rm.listen': 'Listen (play the audio)', 'rm.voiceOn': 'Sound on', 'rm.handsShort': 'Hands-free (microphone mode)',
  'rm.pttShort': 'Press and hold to talk',
  'g.cancel': 'Cancel (the action)', 'g.back': 'Back (previous screen)', 'g.close': 'Close (the window)', 'g.copy': 'Copy (the link)', 'g.send': 'Send (the message)',
  'ob.next': 'Continue (next step)',
  // phrases réécrites pour la machine (même sens, moins de pièges : « room » → « chambre d'hôtel », « left » → « gauche »…)
  'feed.end': 'You have seen all the new posts', 'ex.search': 'Search for people or chat rooms', 'cr.done': 'Your photo is published!',
  'st.testText': 'Hello! This is how you will hear the others in the chat rooms.', 'lv.create': 'Create a chat room',
  'lv.recent': 'Your recent chat rooms', 'lv.offline': 'Connecting to the live conversation…', 'lv.r.cuisine': 'Cooking and recipes (name of a chat room)',
  'rm.hold': 'Press and hold to talk', 'rm.leave': 'Leave the chat room', 'rm.left': '{name} has left the chat room',
  'rm.start': 'Enter the chat room', 'rm.people': '{n} in the chat room', 'rm.typing': 'is speaking…', 'rm.private': 'Private chat room',
  'rm.langErr': 'Your browser cannot recognize this spoken language yet. You can type: the others will hear your messages read out loud.',
  'lv.hero': 'Speak, and they hear you in their language.', 'feed.translating': 'Translation in progress…',
  'feed.liveNow': '{name} is broadcasting live. Join the conversation, it will be translated for you.',
  'rm.mute': 'Mute this person', 'lv.join': 'Enter a chat room with a code',
};
// Pour certaines langues, une autre formulation (vérifiée par retraduction) : « Following » → « œil » en géorgien...
export const HINTS_LANG = {
  ka: { 'pf.following': 'Subscriptions (accounts I follow)', 'pf.followed': 'Subscribed (I follow this account)', 'st.hands': 'Microphone always on', 'rm.handsShort': 'Microphone always on' },
  kk: { 'pf.following': 'Subscriptions (accounts I follow)', 'pf.followed': 'Subscribed (I follow this account)' },
  nl: { 'feed.join': 'Join the live chat' },
};
const SAME = new Set(['g.ok']); // gardés tels quels dans toutes les langues
const KEEP = [['Unisson', '{9}']];
// Texte anglais → texte à envoyer au traducteur ; renvoie aussi les noms des variables.
export function toMT(k, tl) {
  let s = HINTS_LANG[tl]?.[k] || HINTS[k] || EN[k];
  if (SAME.has(k)) s = '{8}';
  const names = [...new Set((EN[k].match(/\{\w+\}/g) || []))];
  names.forEach((n, i) => { s = s.split(n).join('{' + i + '}'); });
  for (const [w, tok] of KEEP) s = s.split(w).join(tok);
  return { s, names };
}
// Résultat du traducteur → texte affichable, ou null s'il est abîmé.
export function fromMT(k, out, names, lang = 'en') {
  if (SAME.has(k)) return EN[k];
  let s = String(out || '').replace(/[｛]/g, '{').replace(/[｝]/g, '}').replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
    .replace(/\{\s*(\d)\s*\}/g, '{$1}');
  if (HINTS[k] || HINTS_LANG[lang]?.[k]) {
    const whole = s.trim().match(/^[(（]([^()（）]+)[)）][.。]?$/); // tout entre parenthèses : on garde le texte
    s = whole ? whole[1] : s.replace(/\s*[(（][^()（）]*[)）]\s*/g, ' ').replace(/[()（）]/g, '');
  }
  s = s.replace(/\s+/g, ' ').trim();
  for (const [w, tok] of KEEP) s = s.split(tok).join(w);
  for (let i = 0; i < names.length; i++) {
    if (s.split('{' + i + '}').length !== 2) return null; // variable perdue ou en double
    s = s.replace('{' + i + '}', names[i]);
  }
  if (!s || /\{\d\}/.test(s)) return null;
  // majuscule au début si l'anglais en a une
  if (lang !== 'ka' && /^\p{Lu}/u.test(EN[k]) && /^\p{Ll}/u.test(s)) { try { s = s.charAt(0).toLocaleUpperCase(lang) + s.slice(1); } catch { s = s.charAt(0).toUpperCase() + s.slice(1); } }
  return s;
}

let dict = FR, ui = 'fr', auto = false;
export const uiLang = () => ui;
export const isAutoUi = () => auto;
export function t(k, vars) {
  let s = dict[k] ?? EN[k] ?? FR[k] ?? k;
  if (vars) for (const [a, b] of Object.entries(vars)) s = s.split('{' + a + '}').join(String(b));
  return s;
}

// Choisit la langue de l'interface. onReady est rappelé quand la traduction arrive.
// 1) la copie gardée sur l'appareil, tout de suite ; 2) le fichier vérifié i18n/<langue>.json
// (préparé avec tools/gen-i18n.mjs) ; 3) en dernier recours, traduction automatique sur place.
export function setUiLang(code, onReady) {
  const base = code.split('-')[0];
  ui = code; auto = false;
  if (base === 'fr') { dict = FR; return; }
  dict = EN;
  if (base === 'en') return;
  const tl = tlOf(code), key = 'un.ui2.' + tl, want = code;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch { saved = null; }
  if (saved?.d) { dict = { ...EN, ...saved.d }; auto = true; }
  const apply = (d, v) => {
    try { localStorage.setItem(key, JSON.stringify({ v, d })); } catch { /* quota */ }
    if (ui !== want) return;
    dict = { ...EN, ...d }; auto = true;
    onReady?.();
  };
  fetch(new URL('../i18n/' + tl + '.json', import.meta.url))
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then(j => { const { _v, ...d } = j; if (!saved || saved.v !== _v) apply(d, _v); })
    .catch(() => {
      if (saved?.d) return;
      const jobs = KEYS.map(k => toMT(k, tl));
      translateMany(jobs.map(j => j.s), 'en-US', code).then(list => {
        const out = {};
        KEYS.forEach((k, i) => { const v = fromMT(k, list[i], jobs[i].names, code); if (v) out[k] = v; });
        apply(out, 'auto');
      }).catch(() => { /* l'anglais reste */ });
    });
}
export const _dicts = { FR, EN };
