// Multichat — expressions toutes faites et argot.
// La traduction automatique les rend souvent mot à mot (« Break a leg » → « Casse-toi une jambe »,
// « J'ai la pêche » → « I'm fishing »). Avant de traduire, on remplace l'expression par ce qu'elle
// veut dire, dans la même langue : la phrase devient alors juste vers TOUTES les langues d'arrivée.
// Le texte affiché reste celui que la personne a dit. Chaque règle a été vérifiée avec Google Traduction.

const END = String.raw`(?=\s*[.!?…,;:。！？।؟،]*\s*$)`; // fin de la phrase (ponctuation permise)
const START = String.raw`^\s*`;
const low = s => (s || '').toLowerCase();
const pick = map => (m, k) => map[low(k)] ?? m;

/* ---------- Français ---------- */
const FR_SUBJ = "(j'ai|t'as|tu as|il a|elle a|on a|nous avons|vous avez|ils ont|elles ont)";
const FR_ETRE = { "j'ai": 'je suis', "t'as": 'tu es', 'tu as': 'tu es', 'il a': 'il est', 'elle a': 'elle est', 'on a': 'on est', 'nous avons': 'nous sommes', 'vous avez': 'vous êtes', 'ils ont': 'ils sont', 'elles ont': 'elles sont' };
const FR_NEG = { "j'ai": "je n'ai", "t'as": "tu n'as", 'tu as': "tu n'as", 'il a': "il n'a", 'elle a': "elle n'a", 'on a': "on n'a", 'nous avons': "nous n'avons", 'vous avez': "vous n'avez", 'ils ont': "ils n'ont", 'elles ont': "elles n'ont" };
const FR_OBJ = { "j'ai": 'me', "t'as": 'te', 'tu as': 'te', 'il a': 'le', 'elle a': 'la', 'on a': 'nous', 'nous avons': 'nous', 'vous avez': 'vous', 'ils ont': 'les', 'elles ont': 'les' };
const FR_EST = "(je suis|j'suis|t'es|tu es|il est|elle est|on est|nous sommes|vous êtes|ils sont|elles sont)";
const ADV = '(trop |grave |vraiment |tellement |carrément |complètement |un peu |)';
const fem = s => /^elles?(\s|$)/.test(low(s));
const etre = s => FR_ETRE[low(s)] || s;

const FR = [
  [FR_SUBJ + ' ' + ADV + 'la flemme de', (m, s) => FR_NEG[low(s)] + ' vraiment pas envie de'],
  [FR_SUBJ + ' ' + ADV + "la flemme d'", (m, s) => FR_NEG[low(s)] + " vraiment pas envie d'"],
  [FR_SUBJ + ' ' + ADV + 'la flemme', (m, s) => FR_NEG[low(s)] + " vraiment pas envie de faire d'effort"],
  ['quelle flemme', "je n'ai vraiment pas envie de faire d'effort"],
  ["(c'est|ça c'est) le bouquet", 'il ne manquait plus que ça'],
  ['les doigts dans le nez', 'très facilement'],
  ['(je )?donne ma langue au chat', "j'abandonne, je ne trouve pas la réponse"],
  ['(mis|mets|met|mettre|mettez) les pieds dans le plat', pick({ mis: 'fait une gaffe', mets: 'fais une gaffe', met: 'fait une gaffe', mettre: 'faire une gaffe', mettez: 'faites une gaffe' })],
  [FR_EST + ' (complètement |encore |toujours |vraiment |)dans la lune', (m, s, a) => s + ' ' + a + (fem(s) ? 'distraite' : 'distrait')],
  [START + '(ok |okay |bon )?ça marche' + String.raw`(?=\s*[,!.]|\s*$)`, "d'accord"],
  ['(salut|coucou|hey|yo|bonjour|wesh)(,)? ça roule', '$1$2 ça va'],
  [START + String.raw`ça roule(?=\s*\?)`, 'ça va'],
  [START + '(ok |okay )?ça roule' + END, "d'accord"],
  ['(c\'est|ce serait|ça va être) la fin des haricots', 'c\'est la catastrophe, tout est perdu'],
  [FR_SUBJ + ' ' + ADV + 'la (pêche|frite|patate)', (m, s, a) => etre(s) + ' ' + a + 'en pleine forme'],
  ["(c'est|c'était|ce serait) " + ADV + 'ouf', '$1 $2incroyable'],
  ['(un|une) (truc|délire|dinguerie|histoire|soirée|match) de ouf', '$1 $2 incroyable'],
  [FR_SUBJ + ' ' + ADV + 'le seum', (m, s, a) => 'ça ' + FR_OBJ[low(s)] + ' frustre ' + (a.trim() || 'vraiment')],
  ["tu m'étonnes", "évidemment, ça ne m'étonne pas"],
  [START + 'grave' + END, 'carrément'],
  [FR_SUBJ + ' grave', '$1 vraiment'],
  ["(je suis|j'suis|t'es|tu es|il est|elle est|on est|vous êtes|nous sommes|ils sont|elles sont) grave(?= \\p{L})", '$1 vraiment'],
  ['(kiffe|kiffes|kiffent|kiffez|aime|aimes|aiment) grave', '$1 vraiment'],
  ['à la bourre', 'en retard'],
  ["(me|m'|te|t'|nous|vous|le|la|les) ?(saoule|saoules|saoulent|saoulez|soûle|soûles|soûlent|soûlez|gave|gaves|gavent|gavez)", (m, o, v) => {
    const obj = { me: "m'", "m'": "m'", te: "t'", "t'": "t'", nous: 'nous ', vous: 'vous ', le: "l'", la: "l'", les: 'les ' }[low(o)];
    return obj + 'énerv' + low(v).replace(/^(saoul|soûl|gav)/, '');
  }],
  [FR_SUBJ + ' un poil dans la main', (m, s) => etre(s) + ' très paresseu' + (fem(s) ? 'se' : 'x')],
  ['quand les poules auront des dents', 'jamais'],
  [FR_EST + ' (trop |grave |vraiment |à fond |)au taquet', (m, s) => s + ' très motivé' + (fem(s) ? 'e' : '')],
  ['(je te|je vous|on te|on vous) (dis|dit) merde', (m, s) => s + ' souhaite bonne chance'],
  ["merde pour (ton|ta|tes|votre|vos|demain|ce soir|l'examen|le|la|les)", 'bonne chance pour $1'],
  [START + 'merde\\s*[,!.]?\\s*bonne chance', 'bonne chance'],
  ['(ça|cela) (me|te|nous|vous|lui|leur) fait une belle jambe', (m, c, o) => 'ça ne ' + ({ me: "m'", te: "t'" }[low(o)] || low(o) + ' ') + 'aide pas du tout'],
  ['(pris|prendre|prends|prend|prenez) (un|des) râteaux?', pick({ pris: 'fait rejeter', prendre: 'faire rejeter', prends: 'fais rejeter', prend: 'fait rejeter', prenez: 'faites rejeter' })],
  ['(ça|il) caille', 'il fait très froid'],
  ['bête comme (ses|mes|tes|leurs|nos|vos) pieds', 'vraiment bête'],
  ['(tombe|tombes|tombez|tombent|tombé|tombée|tomber) à pic', (m, v) => ({ tombe: 'arrive', tombes: 'arrives', tombez: 'arrivez', tombent: 'arrivent', tombé: 'arrivé', tombée: 'arrivée', tomber: 'arriver' })[low(v)] + ' au bon moment'],
  ["mon petit doigt m'a dit( que| qu')?", (m, q) => "j'ai entendu dire" + (q || '')],
  [FR_SUBJ + ' ' + ADV + 'le cafard', (m, s, a) => etre(s) + ' ' + a + 'triste'],
  ["(c'est|ce n'est|c'était|ce n'était) pas la mer à boire", (m, v) => (/tait/.test(v) ? "ce n'était" : "ce n'est") + ' pas si difficile'],
  ['un chat dans la gorge', 'la voix enrouée'],
  ['(raconte|racontes|racontez|racontent|raconter|raconté) des salades', '$1 des mensonges'],
  ["(on|nous) (n'est|est|ne sommes|sommes) pas (encore )?sortie?s? de l'auberge", 'on a encore beaucoup de problèmes à régler'],
  ['relou(e|s|es)?', (m, e) => 'agaçant' + (e || '')],
  [FR_EST + ' ' + ADV + 'chaud(e|s|es)?(?= (pour|de) )', (m, s, a, e) => s + ' partant' + (fem(s) || /e/.test(e || '') ? 'e' : '')],
  ["(t'es|tu es|vous êtes|on est) (trop |grave |)chaud(e|s|es)?" + String.raw`(?=\s*\?|\s*$)`, (m, s, a, e) => s + ' partant' + (/e/.test(e || '') ? 'e' : '')],
  [START + '(oh )?la vache' + String.raw`(?=\s*[!,.]|\s*$)`, 'waouh'],
  [FR_SUBJ + ' ' + ADV + 'la dalle', '$1 $2très faim'],
  ['(tu|il|elle|on|vous) (gères|gère|gérez)( grave| trop| à fond| de ouf)?' + END, (m, s, v) => s + ' ' + ({ gères: 'te débrouilles', gère: 'se débrouille', gérez: 'vous débrouillez' })[low(v)] + ' super bien'],
  ['sans (déconner|déc|blague)', 'sérieusement'],
  ["j'en ai rien à (faire|foutre|cirer|battre|carrer)", "je m'en fiche"],
  [FR_EST + ' ' + ADV + "(claqué|claquée|vanné|vannée|lessivé|lessivée|rincé|rincée|naze|nase|mort de fatigue|morte de fatigue)", (m, s, a, w) => s + ' ' + a + (fem(s) || /ée$|morte/.test(low(w)) ? 'épuisée' : 'épuisé')],
  ['(on se fait|se faire) une bouffe', (m, v) => (low(v) === 'on se fait' ? 'on mange ensemble' : 'manger ensemble')],
  [FR_SUBJ + ' pas un rond', (m, s) => FR_NEG[low(s)] + " pas d'argent"],
  ['pleut comme (une )?vache qui pisse', 'pleut très fort'],
  ['(je me|on se|tu te|il se|elle se) (casse|casses)' + String.raw`(?=\s*[,!.]|\s*$| d'ici| de là)`, (m, s) => ({ 'je me': "je m'en vais", 'on se': "on s'en va", 'tu te': "tu t'en vas", 'il se': "il s'en va", 'elle se': "elle s'en va" })[low(s)]],
  ["(?<!ne )t'inquiète( pas)?", "ne t'inquiète pas"],
  ['(faut|il ne faut) pas pousser mémé dans les orties', 'il ne faut pas exagérer'],
  ["(c'est|c'était) du (très )?lourd", '$1 vraiment impressionnant'],
  ['(coûte|coûtent|coûter|coûté|coûtait|coûtaient) (les yeux de la tête|la peau des fesses|un bras|une blinde)', '$1 une fortune'],
  ['p?tdr|mdr', 'haha'],
  [START + 'wesh', 'salut'],
  ["(c'est|c'était) " + ADV + 'stylé', '$1 $2cool'],
  [FR_SUBJ + ' ' + ADV + 'la haine', (m, s, a) => etre(s) + ' ' + (a || 'vraiment ') + 'en colère'],
  ['(au|le|du|mon|ton|son|de) taf', '$1 travail'],
  ['ça déchire', "c'est génial"],
  [FR_SUBJ + ' (un |)(gros |petit |)coup de barre', '$1 soudain très sommeil'],
  ['(ça|cela) (me|te|nous|vous|lui) botte', '$1 $2 plaît'],
  ['coucou', 'salut'],
  [START + '(trop bien|trop cool|trop stylé)' + String.raw`(?=\s*[!.,]|\s*$)`, 'génial'],
  // « trop » familier = « très » (mais « trop fort », « trop chaud », « trop cher » gardent leur sens)
  ["(c'est |c'était |t'es |tu es |il est |elle est |je suis |on est |j'ai |ça a l'air |)trop (bien|cool|beau|belle|mignon|mignonne|drôle|marrant|marrante|bon|bonne|chou|content|contente|stylé|stylée|classe|hâte)", '$1vraiment $2'],
  ['bouchons? lyonnais', 'restaurant traditionnel lyonnais'],
  [START + 'laisse tomber' + String.raw`(?=\s*[.!?…,]|\s*$)`, 'oublie ça'],
  [START + 'laissez tomber' + String.raw`(?=\s*[.!?…,]|\s*$)`, 'oubliez ça'],
  [START + "c'est mort" + String.raw`(?=\s*[.!?…,]|\s*$)`, 'ça ne se fera pas'],
  ['(ai|as|a|avons|avez|ont) pris la grosse tête', '$1 maintenant un ego démesuré'],
  ['(ai|as|a|avons|avez|ont) la grosse tête', '$1 un ego démesuré'],
  [START + 'bref' + String.raw`(?=\s*[.!?…]*\s*$)`, 'enfin bref'],
];

/* ---------- Anglais ---------- */
const EN = [
  ['break a leg', 'good luck'],
  ["(let's|let us) call it a (day|night)", "let's stop for today"],
  ['(spill|spills|spilled|spilt|spilling) the beans', pick({ spill: 'reveal the secret', spills: 'reveals the secret', spilled: 'revealed the secret', spilt: 'revealed the secret', spilling: 'revealing the secret' })],
  ["(spill|spilling) the tea", (m, v) => (low(v) === 'spill' ? 'tell me the gossip' : 'telling the gossip')],
  ["what's the tea", "what's the gossip"],
  ['an arm and a leg', 'a fortune'],
  ['(hit|hits) the nail on the head', (m, v) => (low(v) === 'hits' ? 'gets it exactly right' : 'got it exactly right')],
  ["(we'll|we will|i'll|i will) cross that bridge when (we|i) (come|get) to it", '$1 deal with that problem when it happens'],
  ['my bad', 'my mistake, sorry'],
  ['(that\'s|that is|this is|that was|this was) (so |really |totally |)sick(?! (of|and tired|people|person))', '$1 $2awesome'],
  ['once in a blue moon', 'very rarely'],
  ['(bite|bit) the bullet', (m, v) => (low(v) === 'bit' ? 'faced it with courage' : 'face it with courage')],
  ["(are you|you're|you are|stop|quit) pulling my leg", (m, s) => ({ 'are you': 'are you joking', "you're": "you're joking", 'you are': 'you are joking', stop: 'stop joking', quit: 'stop joking' })[low(s)]],
  ['not (really )?my cup of tea', 'not really my thing'],
  ['no cap', 'honestly'],
  ["(i'm|i am|i|it's|it is|that's|that is|he's|she's|we're|they're|you're|this is) low ?key(?= \\p{L})", '$1 kind of'],
  ["(i'm|i am|i|it's|it is|that's|that is|he's|she's|we're|they're|you're|this is) high ?key(?= \\p{L})", '$1 really'],
  ['grab a bite( to eat)?', 'get something to eat'],
  ['speak(ing)? of the devil', 'we were just talking about you'],
  ['(take|took) a rain ?check', (m, v) => (low(v) === 'took' ? 'decided to do it another time' : 'do it another time')],
  ['nailed it', 'did it perfectly'],
  ['nail it', 'do it perfectly'],
  ["(i'm|i am|i was) (so |totally |completely |really |)beat" + String.raw`(?=\s*[,.!?]|\s*$)`, '$1 $2exhausted'],
  ['hold your horses', 'wait, be patient'],
  ['that ship has sailed', "it's too late for that now"],
  ["(that's|that is|it's|it is) a long shot", '$1 unlikely to work'],
  [START + 'fair enough', 'okay, that makes sense'],
  ['(that |it |this )?sounds (good|great)( to me)?', (m, s, a) => (low(a) === 'great' ? "that's great" : "that's fine with me")],
  ['whatever floats your boat', 'do whatever makes you happy'],
  ['i owe you one', 'I owe you a favor'],
  ['you rock' + String.raw`(?=\s*[,.!?]|\s*$|\s+(man|dude|bro|girl|guys))`, "you're amazing"],
  ['(ghost|ghosted|ghosting) (me|him|her|them|us|you)', (m, v, o) => ({ ghost: 'stop answering ', ghosted: 'stopped answering ', ghosting: 'ignoring ' })[low(v)] + o],
  ["(that's|that is|this is|it's|it is|that was|it was|the party is|the party was) (so |really |totally |)lit", '$1 $2awesome'],
  ["(i'm|i am) so done with", "I've had enough of"],
  ["(i'm|i am) so done", "I've had enough"],
  ['(see you|see ya) later,? alligator', 'see you later'],
  ['(in|after) a while,? crocodile', 'see you soon'],
  ['under the weather', 'a bit sick'],
  ['on the fence', 'undecided'],
  ["(not|isn't|ain't) rocket science", '$1 complicated'],
  ['(beat|beating) around the bush', (m, v) => (low(v) === 'beating' ? 'avoiding the subject' : 'avoid the subject')],
  ["(don't|do not|not to|to|will|won't|didn't|did not|can't|cannot) let the cat out of the bag", '$1 reveal the secret'],
  ['let the cat out of the bag', 'revealed the secret'],
  ['touch base', 'talk again'],
  ['no biggie', "it's no big deal"],
  [START + 'bet' + String.raw`(?=\s*[,.!]|\s*$)`, 'okay'],
  ['what a bummer', "that's really disappointing"],
  ["(that's|that is|it's|it is) a bummer", '$1 really disappointing'],
  ["(i'm|i am) all ears", "I'm listening"],
  ['on the house', 'free of charge'],
  ["(it's|it is) (totally |entirely |)up to you", 'you decide'],
  ["(i'm|i am) (so |totally |completely |really |)swamped", '$1 $2very busy'],
  ['play it by ear', 'improvise'],
  ["(you're|you are|he's|she's|they're|we're|i'm) (so |)on fire", '$1 doing amazingly'],
  ["(you're|you are|he's|she's|they're|we're) (totally |)killing it", '$1 doing amazingly'],
  ['give (me|us|him|her|them) a hand', 'help $1'],
  [START + 'same here', 'me too'],
  ['long story short', 'in short'],
  ["(i'm|i am) in" + String.raw`(?=\s*[,.!]|\s*$)`, 'count me in'],
  ['hit the hay', 'go to bed'],
  ["(i'm|i am|we're|we are|he's|she's|they're|you're|so) (so |super |really |)stoked", '$1 $2excited'],
  ["(that's|that is|it's|it is|that was|it was) (so |)dope", '$1 $2great'],
  ["(that's|that is|it's|that was|it was|this is|is|was) (straight |)fire" + String.raw`(?=\s*[,.!?]|\s*$)`, '$1 amazing'],
  ['(this|that|it) (song |track |beat |)slaps', '$1 $2is really great'],
  ["(i'm|i am) (literally |)dead" + String.raw`(?=\s*[,.!😂🤣]|\s*$)`, "I'm dying of laughter"],
  ['catch you later', 'see you later'],
  ["(that's|it's|that is|it is) a steal", '$1 a great bargain'],
  ['shoot me a (text|message|email|line)', 'send me a $1'],
  [START + 'you bet' + END, 'of course'],
  ['my two cents', 'my opinion'],
  ['get the ball rolling', 'get started'],
  ["(i'll|let me) sleep on it", '$1 think about it until tomorrow'],
  ['the elephant in the room', 'the obvious problem nobody talks about'],
  ['cut to the chase', 'get to the point'],
  ['back to square one', 'back to the beginning'],
  ['a blessing in disguise', 'a good thing that first looked bad'],
  ["(i'm|i am) (so |)hangry", "I'm so hungry that I'm irritable"],
  ['lmao|lmfao|lol', 'haha'],
  [START + 'nice' + String.raw`(?=\s*[!.]|\s*$)`, 'great'],
  ["(i'm|i am) (so |totally |really |)down for (that|it|this)", "I'd really like to do $3"],
  ['on cloud nine', 'extremely happy'],
  ['long time no see', "it's been a long time since we last saw each other"],
];

/* ---------- Espagnol ---------- */
const ES = [
  ['(ponte|ponerse|ponerte|ponerme|ponernos|pónganse|poneos|me pongo|nos ponemos|se pone|te pones) las pilas', pick({ ponte: 'esfuérzate más', ponerse: 'esforzarse más', ponerte: 'esforzarte más', ponerme: 'esforzarme más', ponernos: 'esforzarnos más', 'pónganse': 'esfuércense más', poneos: 'esforzaos más', 'me pongo': 'me esfuerzo más', 'nos ponemos': 'nos esforzamos más', 'se pone': 'se esfuerza más', 'te pones': 'te esfuerzas más' })],
  ['(estoy|estás|está|estamos|estáis|están|estaba|estabas) en las nubes', '$1 distraído'],
  ['no hay mal que por bien no venga', 'de todo lo malo sale algo bueno'],
  ['no (manches|mames)', 'no lo puedo creer'],
  ['güey|guey|wey', 'amigo'],
  ['como una cabra', 'loco'],
  ['hablando del rey de roma( y (él )?(por la puerta )?(se )?asoma)?', 'justo estábamos hablando de ti'],
  ['qué padre', 'qué genial'],
  ['chid(o|a|os|as)', (m, e) => (/s$/.test(e) ? 'geniales' : 'genial')],
  ['qué onda', 'qué tal'],
  [START + 'órale', 'de acuerdo'],
  [START + String.raw`¿?\s*(la )?neta(?=\s*\?|\s*$)`, '¿en serio'],
  ['la neta', 'la verdad'],
  ['(me|te|nos|le|les) mola(n)?', (m, o, n) => o + ' gusta' + (n || '')],
  ['(esto|eso|esta|este) mola( mucho| mazo)?', '$1 es genial'],
  ['me (estás|estáis|están) tomando el pelo', 'te estás burlando de mí'],
  ['tomar el pelo', 'burlarse'],
  ['(me|te|nos|le|les) (tomó|tomaron|toma|tomas|tomaste) el pelo', (m, o, v) => ({ 'tomó': 'se burló de ', tomaron: 'se burlaron de ', toma: 'se burla de ', tomas: 'te burlas de ', tomaste: 'te burlaste de ' })[low(v)] + ({ me: 'mí', te: 'ti', nos: 'nosotros', le: 'él', les: 'ellos' })[low(o)]],
  ['(metí|metiste|metió|metimos|metieron|meter|he metido|has metido|ha metido) la pata', pick({ 'metí': 'me equivoqué', metiste: 'te equivocaste', 'metió': 'se equivocó', metimos: 'nos equivocamos', metieron: 'se equivocaron', meter: 'equivocarse', 'he metido': 'me he equivocado', 'has metido': 'te has equivocado', 'ha metido': 'se ha equivocado' })],
  ['un ojo de la cara', 'muchísimo dinero'],
  ['(es|era|fue|será) (un )?pan comido', '$1 muy fácil'],
  ['se me fue el santo al cielo', 'se me olvidó por completo'],
  ['(son|somos|ser|eran|éramos) uña y carne', '$1 inseparables'],
  ['(tirar|tiró|tiraron|tiramos|tiraste) la casa por la ventana', pick({ tirar: 'gastar muchísimo dinero', 'tiró': 'gastó muchísimo dinero', tiraron: 'gastaron muchísimo dinero', tiramos: 'gastamos muchísimo dinero', tiraste: 'gastaste muchísimo dinero' })],
  ['qué fuerte', 'qué increíble'],
  ['(estoy|estás|está|estamos|están) hech(o|a|os|as) polvo', (m, v, e) => v + ' agotad' + e],
  ['me la (suda|pela|refanfinfla)', 'me da igual'],
  [START + String.raw`¡?\s*ojo\s*!?` + END, '¡cuidado!'],
  ['mucho ojo', 'mucho cuidado'],
  ['qué pasada', 'qué increíble'],
  ['(es|fue) una pasada', '$1 increíble'],
  ['ni de (coña|broma)', 'de ninguna manera'],
  ['(lo pasamos|lo pasé|lo pasaste|lo pasó|lo pasaron|pasarlo) bomba', '$1 genial'],
  ['(estoy|estás|está|estate|estamos) al loro', '$1 atento'],
  ['(cuesta|costó|cuestan|costaron|vale) un huevo', '$1 muchísimo'],
  ['(fan|aficionado|aficionada|hincha) del américa', '$1 del Club América'],
  ['órale', 'vamos'],
  ['(estoy|estás|está|estamos|están) flipando', pick({ estoy: 'no me lo puedo creer', 'estás': 'no te lo puedes creer', 'está': 'no se lo puede creer', estamos: 'no nos lo podemos creer', 'están': 'no se lo pueden creer' })],
];

/* ---------- Allemand ---------- */
const DE = [
  ['nur bahnhof', 'gar nichts'],
  ['(das ist|das war|ist) nicht mein bier', '$1 nicht meine Angelegenheit'],
  ['(da|hier) steppt der bär', '$1 ist richtig viel los'],
  ['(jetzt|da) haben wir den salat', '$1 haben wir das Problem'],
  ['(hast du|du hast|er hat|sie hat|ich habe|ich hab|ihr habt|hab ich) tomaten auf den augen', pick({ 'hast du': 'siehst du das denn nicht', 'du hast': 'du siehst das Offensichtliche nicht', 'er hat': 'er sieht das Offensichtliche nicht', 'sie hat': 'sie sieht das Offensichtliche nicht', 'ich habe': 'ich sehe das Offensichtliche nicht', 'ich hab': 'ich sehe das Offensichtliche nicht', 'ihr habt': 'ihr seht das Offensichtliche nicht', 'hab ich': 'sehe ich das Offensichtliche nicht' })],
  ['alles in butter', 'alles in Ordnung'],
  ['(ich glaub|ich glaube),? mein schwein pfeift', 'das ist ja unglaublich'],
  ['hals-? und beinbruch', 'viel Glück'],
  ['(nur )?ein katzensprung', 'ganz in der Nähe'],
  ['(das ist|ist|das war|war) mir (total |völlig |)(wurst|wurscht|schnuppe|latte|schnurz)', '$1 mir $2egal'],
  ['(ich|wir) (drücke|drück|drücken) (dir|euch|ihnen|ihm|ihr) (fest |ganz fest |)die daumen', (m, s, v, o) => s + (low(s) === 'wir' ? ' wünschen ' : ' wünsche ') + o + ' viel Glück'],
  ['fix und fertig', 'total erschöpft'],
  ['schwein gehabt', 'Glück gehabt'],
  ['da liegt der hund begraben', 'das ist der Kern des Problems'],
  [START + '(moin moin|moin)' + String.raw`(?=\s*[,!.]|\s*$)`, 'hallo'],
  [START + 'servus' + String.raw`(?=\s*[,!.]|\s*$)`, 'hallo'],
  ['(ich bin|bin ich|du bist|bist du|wir sind|er ist|sie ist) (total |völlig |komplett |)im eimer', '$1 $2erschöpft'],
  ['im eimer', 'kaputt'],
  ['(er|sie|du|ihr) (hat|hast|habt) (doch |wohl |)einen vogel', (m, s, v, a) => s + ' ' + ({ hat: 'ist', hast: 'bist', habt: 'seid' })[low(v)] + ' ' + a + 'verrückt'],
  ['schnee von gestern', 'längst vorbei'],
  ['(ich mache|ich mach|machst du|er macht|sie macht|wir machen) (heute |morgen |)blau', '$1 $2frei'],
  ['lass (mal |doch |)die kirche im dorf', 'übertreib nicht'],
  ['(ich stehe|ich steh|du stehst|stehst du) (gerade |grad |)auf dem schlauch', pick({ 'ich stehe': 'ich verstehe es gerade nicht', 'ich steh': 'ich verstehe es gerade nicht', 'du stehst': 'du verstehst es gerade nicht', 'stehst du': 'verstehst du es gerade nicht' })],
  ['(das ist|es ist|ist) mir zu hoch', '$1 mir zu kompliziert'],
  ['(mir|ihm|ihr|dir|uns) einen korb gegeben', (m, o) => ({ mir: 'mich', ihm: 'ihn', ihr: 'sie', dir: 'dich', uns: 'uns' })[low(o)] + ' abgewiesen'],
  ['einen korb (bekommen|gekriegt)', 'eine Absage bekommen'],
];

/* ---------- Italien ---------- */
const IT = [
  ['(ho|hai|ha|abbiamo|avete|hanno|avere) le mani bucate', pick({ ho: 'spendo troppi soldi', hai: 'spendi troppi soldi', ha: 'spende troppi soldi', abbiamo: 'spendiamo troppi soldi', avete: 'spendete troppi soldi', hanno: 'spendono troppi soldi', avere: 'spendere troppi soldi' })],
  ['acqua in bocca', 'non dirlo a nessuno'],
  ['(mi|ti|ci|gli|le) fa un baffo', (m, o) => 'non ' + low(o) + ' importa per niente'],
  ['in bocca al lupo', 'buona fortuna'],
  [START + 'crepi( il lupo)?', 'grazie'],
  ['che palle', 'che noia'],
  ['stanc(o|a|hi|he) mort(o|a|i|e)', (m, a) => 'stanchissim' + ({ o: 'o', a: 'a', hi: 'i', he: 'e' })[low(a)]],
  ['(costa|costano|è costato|costava|costare) un occhio della testa', '$1 tantissimo'],
  ['(ho|hai|ha|abbiamo|avete|hanno) preso un granchio', pick({ ho: 'mi sono sbagliato', hai: 'ti sei sbagliato', ha: 'si è sbagliato', abbiamo: 'ci siamo sbagliati', avete: 'vi siete sbagliati', hanno: 'si sono sbagliati' })],
  ['(ha|hai|ho|hanno) un diavolo per capello', pick({ ha: 'è molto arrabbiato', hai: 'sei molto arrabbiato', ho: 'sono molto arrabbiato', hanno: 'sono molto arrabbiati' })],
  ['(mi|ti|ci|gli|le) ha tirato (il |un )?pacco', (m, o) => "non si è presentato all'appuntamento " + ({ mi: 'con me', ti: 'con te', ci: 'con noi', gli: 'con lui', le: 'con lei' })[low(o)]],
  ['(sei|è|siete|siamo) fuori come un balcone', (m, v) => v + ' completamente ' + (/^(siete|siamo)$/i.test(v) ? 'pazzi' : 'pazzo')],
  [START + 'magari' + END, 'lo spero tanto'],
  [START + 'figurati' + END, 'di niente'],
  ['che figo', 'che bello'],
  [START + 'ci sta' + END, 'va bene, ha senso'],
  ['che sfiga', 'che sfortuna'],
  [START + 'daje', 'dai, forza'],
];

/* ---------- Portugais ---------- */
const PT = [
  ['chov(e|endo|eu|ia|er) canivetes?', 'chov$1 muito forte'],
  ['(é|foi|era|vai ser) mamão com açúcar', '$1 muito fácil'],
  ['(fica|fique) frio', (m, v) => v + ' calmo'],
  ['mão-? ?de-? ?vaca', 'pão-duro'],
  [String.raw`(?<=^\s*|,\s*)tá ligad[oa](?=\s*\?|\s*$)`, 'entendeu'],
  [START + 'nossa senhora' + String.raw`(?=\s*[!,.]|\s*$)`, 'meu Deus'],
  [START + 'nossa' + String.raw`(?=\s*[!,.]|\s*$)`, 'uau'],
  ['(que|muito) massa', '$1 legal'],
  ['(bateu|bater|bateram|batendo) as botas', pick({ bateu: 'morreu', bater: 'morrer', bateram: 'morreram', batendo: 'morrendo' })],
  ['(engolir|engoli|engoliu|engole|engolindo|engolimos) sapos?', pick({ engolir: 'aguentar calado', engoli: 'aguentei calado', engoliu: 'aguentou calado', engole: 'aguenta calado', engolindo: 'aguentando calado', engolimos: 'aguentamos calados' })],
  ['(enfiei|enfiou|enfiar|enfiamos|enfiaram|enfia|enfiando) o pé na jaca', pick({ enfiei: 'exagerei', enfiou: 'exagerou', enfiar: 'exagerar', enfiamos: 'exageramos', enfiaram: 'exageraram', enfia: 'exagera', enfiando: 'exagerando' })],
  ['(paguei|pagou|pagar|pagamos|pagaram|pagando) (o maior |um |o |)mico', pick({ paguei: 'passei muita vergonha', pagou: 'passou muita vergonha', pagar: 'passar vergonha', pagamos: 'passamos muita vergonha', pagaram: 'passaram muita vergonha', pagando: 'passando vergonha' })],
  ['(pode |podem |)tirar o cavalo(zinho)? da chuva', '$1desistir, não vai acontecer'],
  ['(está |tá |)enchendo linguiça', '$1falando sem dizer nada importante'],
  ['(deu|vai dar|pode dar|dá) zebra', pick({ deu: 'aconteceu algo inesperado', 'vai dar': 'vai acontecer algo inesperado', 'pode dar': 'pode acontecer algo inesperado', 'dá': 'acontece algo inesperado' })],
  ['gente boa', 'muito legal'],
  ['valeu,? falou', 'obrigado, até mais'],
  [START + 'falou' + END, 'até mais'],
  ['(chutou|chutar|chutei|chutaram|chutamos) o balde', pick({ chutou: 'desistiu de tudo', chutar: 'desistir de tudo', chutei: 'desisti de tudo', chutaram: 'desistiram de tudo', chutamos: 'desistimos de tudo' })],
  ['que saco', 'que chato'],
  ['(é|foi|tá|está) um saco', '$1 muito chato'],
  ['cara de pau', 'sem vergonha'],
  ['(tô|estou|está|tá) (de|com o) saco cheio', '$1 farto'],
  ['(fiquei|ficou|ficamos|fiquemos) de cara', '$1 surpreso'],
  ['(a ficha caiu|caiu a ficha)', 'finalmente entendi'],
  ['kkk+', 'haha'],
];

/* ---------- Russe ---------- */
const RU = [
  ['ни пуха,? ни пера', 'удачи'],
  ['когда рак на горе свистнет', 'никогда'],
  ['проще пареной репы', 'очень просто'],
  ['(бьёт|бьет|бьёшь|бьешь|бью|бьют|бьём|бьем|бить|бил|била|били) баклуши', (m, v) => ({ 'бьёт': 'бездельничает', 'бьет': 'бездельничает', 'бьёшь': 'бездельничаешь', 'бьешь': 'бездельничаешь', 'бью': 'бездельничаю', 'бьют': 'бездельничают', 'бьём': 'бездельничаем', 'бьем': 'бездельничаем', 'бить': 'бездельничать', 'бил': 'бездельничал', 'била': 'бездельничала', 'били': 'бездельничали' })[low(v)]],
  ['не вешай(те)? нос(а)?', (m, t) => (t ? 'не унывайте' : 'не унывай')],
  ['(вешать|вешаешь|вешает|вешай|вешайте) (мне |ему |ей |нам |)лапшу на уши', (m, v, o) => ({ 'вешать': 'обманывать', 'вешаешь': 'обманываешь', 'вешает': 'обманывает', 'вешай': 'обманывай', 'вешайте': 'обманывайте' })[low(v)] + ({ 'мне ': ' меня', 'ему ': ' его', 'ей ': ' её', 'нам ': ' нас' }[low(o)] || '')],
  ['руки не доходят', 'нет времени этим заняться'],
  ['[ёе]лки[- ]палки', 'вот это да'],
  ['(делать|делай|делаешь|делает|делают) из мухи слона', (m, v) => ({ 'делать': 'преувеличивать', 'делай': 'преувеличивай', 'делаешь': 'преувеличиваешь', 'делает': 'преувеличивает', 'делают': 'преувеличивают' })[low(v)]],
  ['офигеть', 'невероятно'],
  ['ништяк', 'отлично'],
  ['(мне|ему|ей|нам|им|тебе|вам) (фиолетово|по барабану|пофиг|параллельно)', '$1 всё равно'],
  ['(я|ты|он|она|мы|вы|они) (сегодня |)(чувствую себя |)не в своей тарелке', (m, s, t) => ({ 'я': 'мне', 'ты': 'тебе', 'он': 'ему', 'она': 'ей', 'мы': 'нам', 'вы': 'вам', 'они': 'им' })[low(s)] + ' ' + t + 'не по себе'],
  ['смотреть сквозь пальцы', 'не обращать внимания'],
  ['вод(ит|ишь|ят|ил|ила|или) (меня|тебя|его|её|ее|нас|вас|их) за нос', (m, v, o) => ({ 'ит': 'обманывает', 'ишь': 'обманываешь', 'ят': 'обманывают', 'ил': 'обманывал', 'ила': 'обманывала', 'или': 'обманывали' })[low(v)] + ' ' + o],
  ['как два пальца об асфальт', 'очень легко'],
  ['ну ты (даёшь|даешь)', 'ну ты меня удивил'],
  ['на халяву', 'бесплатно'],
  ['кайфово', 'очень приятно'],
  ['у (меня|него|неё|нее|тебя) крыша (едет|поехала)', (m, o) => ({ 'меня': 'я схожу с ума', 'него': 'он сходит с ума', 'неё': 'она сходит с ума', 'нее': 'она сходит с ума', 'тебя': 'ты сходишь с ума' })[low(o)]],
];

/* ---------- Japonais (pas d'espaces entre les mots) ---------- */
const JA = [
  ['猫の手も借りたいほど忙しい', 'とても忙しい'],
  ['猫の手も借りたい', 'とても忙しい'],
  [String.raw`^\s*いただきます[！!。]?\s*$`, 'さあ、食べましょう！'],
  ['顔が広い', '知り合いが多い'],
  ['猫をかぶって', '本当の性格を隠して'],
  ['猫をかぶる', '本当の性格を隠す'],
  ['猫をかぶった', '本当の性格を隠した'],
  ['頭に(くる|来る)', '腹が立つ'],
  ['頭に(きた|来た)', '腹が立った'],
  ['猿も木から落ちる', '誰でも失敗することがある'],
  ['七転び八起き', '何度失敗してもあきらめない'],
  ['花より団子', '見た目より実用が大事'],
  ['猫舌', '熱い食べ物が苦手'],
  ['ドタキャンされた', '直前にキャンセルされた'],
  ['ドタキャンした', '直前にキャンセルした'],
  ['ドタキャン', '直前のキャンセル'],
  ['空気(を)?読めない', '場の雰囲気がわからない'],
  ['空気(を)?読めよ', '場の雰囲気を考えてよ'],
  ['空気(を)?読んで', '場の雰囲気を考えて'],
  ['(超|ちょー)?ウケる', '超笑える'],
  [String.raw`^\s*微妙[。！!]?\s*$`, 'いまいちです。'],
];

/* ---------- Chinois ---------- */
const ZH = [
  ['马马虎虎', '还行'],
  ['给我画大饼', '对我做空洞的承诺'],
  ['画大饼', '做空洞的承诺'],
  ['包在我身上', '交给我吧'],
  ['躺平', '放弃努力，过轻松的生活'],
  ['太内卷了', '竞争太激烈了'],
  ['内卷', '过度竞争'],
  ['吃瓜群众', '看热闹的人'],
  ['吃瓜', '看热闹'],
  [String.raw`^\s*666+\s*[!！]?\s*$`, '太厉害了！'],
  ['666+', '厉害'],
  ['只是(来)?打酱油的', '只是路过的'],
  ['打酱油', '路过'],
  ['放我鸽子', '没来赴我的约'],
  ['放你鸽子', '没来赴你的约'],
  ['放鸽子', '失约'],
  ['是?(yyds|永远的神)', '是最棒的'],
  ['小菜一碟', '非常容易'],
  ['没门', '不可能'],
  ['牛逼|牛b', '厉害'],
  ['马大哈', '粗心的人'],
  ['扎心了', '太伤人了'],
  ['没毛病', '完全正确'],
  ['破防了', '被深深触动了'],
];

/* ---------- Arabe ---------- */
const AR = [
  ['على (عيني و)?راسي( وعيني)?', 'بكل سرور'],
  ['على عيني', 'بكل سرور'],
  ['صح النوم', 'صباح الخير، أخيرا استيقظت'],
  ['كلام فاضي', 'كلام بلا معنى'],
  ['يا ريت', 'أتمنى ذلك'],
  ['يا حرام', 'يا للأسف'],
  ['زي الفل', 'ممتاز'],
  ['ولا يهمك', 'لا تقلق'],
  ['عامل(ة)? (ايه|إيه|اية)', 'كيف حالك'],
  ['(إزيك|ازيك|ازيّك|إزيّك)', 'كيف حالك'],
  ['(ايه|إيه) الأخبار', 'ما الأخبار'],
  ['تسلم (إيدك|ايدك|إيديك|ايديك|يداك|يدك)', 'شكرا على مجهودك'],
  ['(الله )?يعطي(ك|كم) العافية', 'شكرا على مجهودك'],
  ['شو في ما في', 'ما الأخبار'],
  ['ابن حلال', 'شخص طيب'],
  ['يا سلام', 'رائع جدا'],
  ['(اشطة|أشطا|اشطا|أشطة)', 'تمام'],
  ['يا عم', 'يا صديقي'],
  ['(جامد|جامدة) (أوي|اوي|قوي)', 'رائع جدا'],
  ['(أوي|اوي)', 'جدا'],
  ['ليش', 'لماذا'],
  ['مرحب(ا|اً|ًا)', 'أهلا'],
  ['يا عيني على', 'ما أجمل'],
  ['يخرب بيتك', 'يا لك من رائع'],
];

/* ---------- Hébreu ---------- */
const HE = [
  ['חבל על הזמן' + String.raw`(?=\s*[!.,?…]|\s*$)`, 'מדהים'],
  ['(סחתיין|סחטיין)', 'בראבו'],
  ['כל הכבוד', 'בראבו'],
  ['אני (ממש |)על הפנים', 'אני $1מרגיש נורא'],
  ['(היה|זה|הייתה|היא|הוא|ממש) על הפנים', '$1 גרוע מאוד'],
  ['על הפנים' + END, 'גרוע מאוד'],
  ['(?<!רק )בקטנה', 'אין בעיה'],
  ['זזתי', 'אני הולך'],
  ['(בוא|בואו) נזוז', '$1 נלך'],
  ['חלאס', 'די, מספיק'],
  [START + '(אז |)סגרנו' + END, 'סיכמנו'],
  [START + 'סגור' + END, 'מוסכם'],
  ['תכלס', 'בעצם'],
  ['כפרה עלייך', 'את מקסימה'],
  ['כפרה עליך', 'אתה מקסים'],
  ['(יא|יה) כפרה', 'יקירי'],
  ['איזה פדיחה', 'איזה מביך'],
  ['פדיחה', 'מבוכה'],
  ['באסה', 'מבאס'],
  [START + 'בול' + END, 'בדיוק'],
  ['בול בזמן', 'בדיוק בזמן'],
  ['איזה קטע', 'איזה מצחיק'],
  [START + 'וואלה', 'באמת'],
  ['(הוא|היא|אתה|את|אני) (ממש |)פראייר(ית)?', (m, s) => ({ 'הוא': 'קל לעבוד עליו', 'היא': 'קל לעבוד עליה', 'אתה': 'קל לעבוד עליך', 'את': 'קל לעבוד עלייך', 'אני': 'קל לעבוד עליי' })[s]],
  ['אין לי כוח ל', 'אין לי חשק ל'],
  ['אין לי כוח' + END, 'אני עייף ואין לי חשק'],
  ['זה (ממש |)קורע' + END, 'זה $1מצחיק מאוד'],
  ['(דיר באלאק|דיר בלאק)', 'תיזהר'],
  ['אשכרה', 'באמת'],
  [START + 'יאללה ביי', 'טוב, ביי'],
];

/* ---------- Hindi ---------- */
const HI = [
  ['अपने मु[ँं]ह मिया[ँं] मिट्ठू (बन|बनना|बनता|बनती|बनते)', 'अपनी ही तारीफ़ कर'],
  ['अपने मु[ँं]ह मिया[ँं] मिट्ठू', 'अपनी तारीफ़ खुद करने वाला'],
  ['दाल में (कुछ )?काला है', 'कुछ गड़बड़ है'],
  ['नौ दो ग्यारह (हो )?(गया|गई|गए)', 'भाग $2'],
  [START + 'चलता है' + END, 'ठीक है'],
  ['जुगाड़ कर', 'कोई तरीका निकाल'],
  ['एक पंथ दो काज', 'एक काम से दो फायदे'],
  ['(आँखों|आंखों) का तारा', 'बहुत प्यारा'],
  ['नाक में दम', 'बहुत परेशान'],
  ['(मुझे )?मत पका(ओ)?', 'मुझे बोर मत करो'],
  ['(झक्कास|झकास)', 'बहुत बढ़िया'],
  ['क्या बात है(?=\s*!)', 'वाह, बहुत बढ़िया'],
];

/* ---------- Coréen (les particules se collent aux mots) ---------- */
const KO = [
  ['그림의 떡', '가질 수 없는 것'],
  [START + '대박' + END, '정말 대단해'],
  ['대박(이다|이야|이네)', '정말 대단하다'],
  ['(화이팅|파이팅)', '힘내, 할 수 있어'],
  [START + '헐' + END, '세상에'],
  ['눈이 높아요', '까다로워요'],
  ['눈이 높다', '까다롭다'],
  ['눈이 높아', '까다로워'],
  ['발이 넓(어요|다|어|네요)', (m, e) => '아는 사람이 많' + ({ '어요': '아요', '다': '다', '어': '아', '네요': '네요' })[e]],
  ['식은 죽 먹기(예요|야|다|지|)', (m, e) => ({ '예요': '아주 쉬워요', '야': '아주 쉬워', '다': '아주 쉽다', '지': '아주 쉽지', '': '아주 쉬운 일' })[e]],
  ['꿀잼(이다|이야|이에요|)', (m, e) => ({ '이다': '정말 재미있다', '이야': '정말 재미있어', '이에요': '정말 재미있어요', '': '정말 재미있어' })[e]],
  ['썸 타는 중', '서로 알아가는 중'],
  ['썸남', '호감 가는 남자'],
  ['썸녀', '호감 가는 여자'],
  ['갑분싸', '갑자기 분위기가 어색해졌어'],
  ['(존맛탱|존맛|JMT)', '정말 맛있어'],
  ['인싸', '인기 많은 사람'],
  ['아싸', '혼자 지내는 사람'],
  ['멘붕', '정신이 멍한 상태'],
  ['ㅋㅋ+|ㅎㅎ+', '하하'],
  ['심쿵', '가슴이 설레'],
  ['꿀팁', '유용한 팁'],
];

/* ---------- Turc ---------- */
const TR = [
  ['(ellerine|eline|ellerinize|elinize) (emeğine |)sağlık', 'çok güzel olmuş, teşekkür ederim'],
  [START + 'hadi ya' + END, 'gerçekten mi'],
  ['ağzına sağlık', 'çok güzel söyledin'],
  ['gözün(üz)? aydın', 'sevindim, tebrikler'],
];

export const IDIOMS = { fr: FR, en: EN, es: ES, de: DE, it: IT, pt: PT, ru: RU, ja: JA, zh: ZH, ar: AR, he: HE, hi: HI, ko: KO, tr: TR };

// Langues écrites sans espace entre les mots (ou avec des particules collées) : pas de limite de mot.
const NOSPACE = new Set(['ja', 'zh', 'yue', 'ko', 'th', 'lo', 'km', 'my']);
const B = String.raw`(?<![\p{L}\p{N}])`, E = String.raw`(?![\p{L}\p{N}])`;
const compiled = new Map();
function rules(base) {
  if (!compiled.has(base)) {
    const key = base === 'yue' ? 'zh' : base === 'iw' ? 'he' : base;
    const list = (IDIOMS[key] || []).map(([src, rep]) => {
      // pas de limite de mot après une apostrophe ou une espace finale (« d' », « de »)
      const re = new RegExp(NOSPACE.has(base) ? src : B + '(?:' + src + ')' + (/['\s]$/.test(src) ? '' : E), 'giu');
      return [re, rep];
    });
    compiled.set(base, list);
  }
  return compiled.get(base);
}

// Remplace les expressions par leur sens. `lang` : code BCP-47 (« fr-FR ») ou de base (« fr »).
export function plain(text, lang) {
  const base = String(lang || '').split('-')[0].toLowerCase();
  const list = rules(base);
  let out = String(text ?? '');
  if (!list.length || !out) return out;
  const before = out = out.replace(/[’‘ʼ`´]/g, "'");
  for (const [re, rep] of list) {
    out = out.replace(re, (...args) => {
      const m = args[0];
      let r = typeof rep === 'function' ? rep(...args) : rep.replace(/\$(\d)/g, (_, i) => args[+i] ?? '');
      if (typeof r !== 'string') return m;
      // majuscule seulement en début de phrase (en allemand, tous les noms en ont une)
      const i = args.findIndex(x => typeof x === 'number');
      const head = /(^|[.!?¡¿…])\s*$/.test(args[i + 1].slice(0, args[i]));
      const c = m.trimStart().charAt(0);
      if (c && c !== c.toLowerCase() && r && head) {
        const lead = r.match(/^[\s¡¿]*/)[0];
        r = lead + r.charAt(lead.length).toUpperCase() + r.slice(lead.length + 1);
      }
      return m.match(/^\s*/)[0] + r.trimStart();
    });
  }
  return out === before ? String(text) : out.replace(/ {2,}/g, ' ').replace(/ ([,.])/g, '$1');
}
