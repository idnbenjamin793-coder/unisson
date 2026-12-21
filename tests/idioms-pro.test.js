// Jargon de bureau et anglais parlé (v64) : chaque expression est remplacée par son sens avant la traduction, et les phrases
// ordinaires qui lui ressemblent ne sont pas touchées. Mesuré avec Google et notre moteur : tous deux les rendaient mot à mot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { plain } from '../js/idioms.js';

const YES = [
  ["Let's touch base tomorrow.", "Let's talk again tomorrow."],
  ["I'll circle back to you on that.", "I'll get back to you on that."],
  ['We will circle back on the budget next week.', 'We will get back to you about the budget next week.'],
  ['Can you loop me in on the email thread?', 'Can you include me in the email thread?'],
  ['Please loop in the legal team.', 'Please include the legal team.'],
  ['Keep me in the loop.', 'Keep me informed.'],
  ["Let's take this offline.", "Let's discuss this separately, after this meeting."],
  ['I need this by EOD.', 'I need this by the end of the day.'],
  ['Send it before COB.', 'Send it before the end of the day.'],
  ['Please reply ASAP.', 'Please reply as soon as possible.'],
  ['FYI, the meeting moved.', 'For your information, the meeting moved.'],
  ['Just a heads up: the client is unhappy.', 'Just letting you know: the client is unhappy.'],
  ['He gave me a heads-up about the layoffs.', 'He gave me advance notice about the layoffs.'],
  ["I don't have the bandwidth for another project.", "I don't have enough time or capacity for another project."],
  ['Go over the action items.', 'Go over the tasks to do.'],
  ['Can I get a quick sync?', 'Can I get a short call?'],
  ['Ping me when you are done.', 'Message me when you are done.'],
  ["That's low-hanging fruit.", "That's a quick and easy win."],
  ['This will move the needle.', 'This will make a real difference.'],
  ["I'll run it by my manager.", "I'll check it with my manager."],
  ['Sorry, you cut out for a second.', 'Sorry, I lost you for a second.'],
  ['Keep it short and sweet.', 'Keep it brief and to the point.'],
  ["That's out of scope.", "That's not included."],
  ["It is outside the scope of this project.", 'It is not part of this project.'],
  ['Kind regards, Sarah', 'Best regards, Sarah'],
  ['We are not on the same page.', 'We are not in agreement.'],
  ['We need to think outside the box.', 'We need to think creatively.'],
  ["Let's not reinvent the wheel.", "Let's not start from scratch unnecessarily."],
  ['It is a game changer.', 'It is a major breakthrough.'],
  ['This is a real pain point.', 'This is a real problem.'],
  ['Can you give me a ballpark figure?', 'Can you give me a rough estimate?'],
  ['Feel free to reach out if you need anything.', 'Feel free to get in touch if you need anything.'],
  ['He was let go last week.', 'He was laid off last week.'],
  ['We need someone who can hit the ground running.', 'We need someone who can start working effectively immediately.'],
  ['The plans are still up in the air.', 'The plans are still undecided.'],
  ['We need buy-in from management.', 'We need support from management.'],
  ["Let's ramp up production.", "Let's increase production."],
  ['I took a deep dive into the data.', 'I analyzed the data.'],
  ["I'm gonna grab a coffee.", "I'm going to grab a coffee."],
  ['Wanna hang out?', 'Want to hang out?'],
  ['idk, maybe tmrw', "I don't know, maybe tomorrow"],
  ['brb', 'I will be right back'],
  ['Tell me about it.', 'I know exactly what you mean.'],
  ['That makes sense.', 'That is logical.'],
  ['It makes perfect sense.', 'It is completely logical.'],
  ['Never mind, it is not important.', 'Forget it, it is not important.'],
  ["It's a deal!", 'Agreed!'],
  ['Bear with me for a moment.', 'Be patient with me for a moment.'],
  ['Give me a break!', "Stop, that's too much!"],
  ["It's raining cats and dogs.", "It's raining very heavily."],
  ['His grandfather kicked the bucket.', 'His grandfather died.'],
  ["It was a piece of cake.", 'It was very easy.'],
  ["You're welcome, anytime.", "You're welcome, I'm always happy to help."],
  ['Can I get the check, please?', 'Can I have the bill, please?'],
  ['I feel blue today.', 'I feel sad today.'],
  ["He's always showing off.", "He's always bragging."],
  ['I was totally blown away.', 'I was extremely impressed.'],
  ['Get well soon!', 'I hope you recover quickly!'],
  ["I can't stand waiting in line.", 'I really dislike waiting in line.'],
  ["She's the apple of his eye.", "She's the person he loves most."],
];
// des phrases ordinaires qui ressemblent à une expression : elles ne changent pas
const FR = [
  ['Bien cordialement, Marie', 'Cordialement, Marie'],
  ["Dans l'attente de votre retour.", "Dans l'attente de votre réponse."],
  ["J'ai besoin de ton retour avant ce soir.", "J'ai besoin de ta réponse avant ce soir."],
  ['On se fait un point demain ?', "On discute de l'état d'avancement demain ?"],
  ['Faisons un point rapide.', "Discutons de l'état d'avancement."],
  ["C'est dans les tuyaux.", "C'est en préparation."],
  ['Il faut mettre les bouchées doubles.', 'Il faut accélérer beaucoup le rythme.'],
  ['On est dans les temps.', 'On respecte le calendrier prévu.'],
  ["Il faut qu'on se cale une réunion.", "Il faut qu'on fixe une réunion."],
  ["J'ai un empêchement.", "Je ne suis pas disponible à cause d'un imprévu."],
  ["C'est dans mes cordes.", 'Je sais très bien le faire.'],
  ['Je prends la main sur ce sujet.', 'Je prends le contrôle de ce sujet.'],
  ['Je te laisse la main sur ce dossier.', 'Je te laisse la responsabilité de ce dossier.'],
  ['Tu as rempli ta note de frais ?', 'Tu as rempli ta demande de remboursement de frais professionnels ?'],
  ["Il faut remonter l'information à la hiérarchie.", 'Il faut informer la hiérarchie.'],
  ['On est à flux tendu.', 'On a très peu de marge de manœuvre.'],
  ['La balle est dans votre camp.', "C'est à vous d'agir."],
  ['On avance à petits pas.', 'On avance lentement mais sûrement.'],
  ['Prenons de la hauteur sur ce dossier.', 'Prenons du recul sur ce dossier.'],
  ['Je pose un jour de RTT vendredi.', 'Je prends un jour de RTT vendredi.'],
  ["J'ai un CDI depuis trois ans.", "J'ai un contrat à durée indéterminée depuis trois ans."],
  ['Mon entretien annuel est demain.', 'Mon évaluation annuelle est demain.'],
  ['On a un call à 14 heures.', 'On a un appel à 14 heures.'],
  ['On fait le point en visio.', "On discute de l'état d'avancement en visioconférence."],
  ['On va au restau ce midi ?', 'On va au restaurant ce midi ?'],
  ["C'est la galère pour se garer ici.", "C'est très difficile pour se garer ici."],
  ['Il est pété de thunes.', 'Il est très riche.'],
];
const OTHER = [
  ['es-ES', 'Estoy hasta arriba de trabajo.', 'Estoy muy ocupado con el trabajo.'],
  ['es-ES', 'Dame un toque cuando llegues.', 'Avísame cuando llegues.'],
  ['es-ES', 'Esto es un marrón.', 'Es un problema muy grande.'],
  ['es-ES', 'Le doy una vuelta y te digo algo.', 'Lo voy a pensar y te digo algo.'],
  ['pt-BR', 'Estou em cima da hora.', 'Estou com muito pouco tempo.'],
  ['pt-BR', 'Tô de boa.', 'Estou tranquilo.'],
  ['zh-CN', '我先走一步了。', '我先走了，回头见了。'],
  ['zh-CN', '辛苦了！', '谢谢你的辛勤付出！'],
  ['he-IL', 'על הכיפק.', 'מצוין.'],
  ['he-IL', 'אני בישיבה עכשיו, אחזור אליך.', 'אני בפגישה עכשיו, אחזור אליך.'],
  ['he-IL', 'בכיף, מתי שתרצה.', 'בשמחה, מתי שתרצה.'],
];
const FR_NO = [
  'Je pose mon sac sur la table.', 'Il a posé la question hier.', 'Le call center ferme à midi.', 'Nous mangeons au restaurant.',
  'Elle a perdu la main au piano.', 'Je prends la parole demain.', 'Le point sur la carte est rouge.', 'Il fait un point de suture.',
];
const NO = [
  'The loop in the code runs twice.', 'We were stuck in the loop.', 'I live in the U.S. now.', 'I ate corn on the cob.',
  'Throw the ball up in the air.', 'It is chilling to watch.', "I can't stand up.", 'Give my best regards to your mother.',
  'I ate a piece of cake yesterday.', 'The network bandwidth is limited.', 'NP-hard problems are difficult.', 'Please stand by the door.',
  'He sat on the bench and waited.', 'The U2 concert was great.', 'We never mind waiting for you.',
];

test('jargon de bureau et anglais parlé : remplacés par leur sens', () => {
  for (const [from, to] of YES) assert.equal(plain(from, 'en-US'), to, from);
});
test('français professionnel : remplacé par son sens', () => {
  for (const [from, to] of FR) assert.equal(plain(from, 'fr-FR'), to, from);
});
test('espagnol, portugais, chinois, hébreu : remplacés par leur sens', () => {
  for (const [l, from, to] of OTHER) assert.equal(plain(from, l), to, from);
});
test('français : les phrases ordinaires ne sont pas touchées', () => {
  for (const s of FR_NO) assert.equal(plain(s, 'fr-FR'), s, s);
});
test('les phrases ordinaires ne sont pas touchées', () => {
  for (const s of NO) assert.equal(plain(s, 'en-US'), s, s);
});
