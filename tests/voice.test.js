// Tests sans réseau : expressions, ponctuation, micro (reconnaissance vocale simulée).
import test from 'node:test';
import assert from 'node:assert/strict';

// Faux micro, installé AVANT de charger voice.js
class FakeSR {
  constructor() { FakeSR.last = this; }
  start() { this.started = true; }
  stop() { this.stopped = true; setTimeout(() => this.onend?.(), 5); }
  abort() { this.stop(); }
}
globalThis.SpeechRecognition = FakeSR;
const { plain } = await import('../js/idioms.js');
const { polish, Listener, dropUnits, countUnits, translate } = await import('../js/voice.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('les expressions sont remplacées par leur sens', () => {
  const cases = [
    ['en', 'Good luck tonight, break a leg!', 'Good luck tonight, good luck!'],
    ['en', "Let's call it a day.", "Let's stop for today."],
    ['en', 'He spilled the beans.', 'He revealed the secret.'],
    ['en', 'It costs an arm and a leg.', 'It costs a fortune.'],
    ['en', 'My bad.', 'My mistake, sorry.'],
    ['en', "I'm beat.", "I'm exhausted."],
    ['en', 'No cap, that was the best pizza ever.', 'Honestly, that was the best pizza ever.'],
    ['en', 'He ghosted me.', 'He stopped answering me.'],
    ['en', "I'm in.", 'Count me in.'],
    ['fr', "J'ai la flemme.", "Je n'ai vraiment pas envie de faire d'effort."],
    ['fr', "j'ai la flemme de cuisiner", "je n'ai vraiment pas envie de cuisiner"],
    ['fr', 'Elle a la pêche aujourd’hui.', "Elle est en pleine forme aujourd'hui."],
    ['fr', 'Je suis dans la lune.', 'Je suis distrait.'],
    ['fr', 'Elle est dans la lune.', 'Elle est distraite.'],
    ['fr', 'Ça me saoule.', "Ça m'énerve."],
    ['fr', 'Je te dis merde pour ton examen.', 'Je te souhaite bonne chance pour ton examen.'],
    ['fr', 'Tu tombes à pic !', 'Tu arrives au bon moment !'],
    ['fr', 'Ça coûte la peau des fesses.', 'Ça coûte une fortune.'],
    ['fr', "T'inquiète.", "Ne t'inquiète pas."],
    ['fr', 'Salut, ça roule ?', 'Salut, ça va ?'],
    ['es', '¡Ponte las pilas!', '¡Esfuérzate más!'],
    ['es', 'Metí la pata.', 'Me equivoqué.'],
    ['es', '¡No manches, güey!', '¡No lo puedo creer, amigo!'],
    ['de', 'Ich verstehe nur Bahnhof.', 'Ich verstehe gar nichts.'],
    ['de', 'Das ist doch Schnee von gestern.', 'Das ist doch längst vorbei.'],
    ['de', 'Ich drücke dir die Daumen.', 'Ich wünsche dir viel Glück.'],
    ['it', 'Mi fa un baffo.', 'Non mi importa per niente.'],
    ['it', 'In bocca al lupo!', 'Buona fortuna!'],
    ['pt', 'Está chovendo canivete.', 'Está chovendo muito forte.'],
    ['pt', 'Ele é um mão de vaca.', 'Ele é um pão-duro.'],
    ['ru', 'Ни пуха ни пера!', 'Удачи!'],
    ['ru', 'Он бьёт баклуши.', 'Он бездельничает.'],
    ['ja', '猫の手も借りたいです。', 'とても忙しいです。'],
    ['ja', 'いただきます！', 'さあ、食べましょう！'],
    ['zh', '马马虎虎吧。', '还行吧。'],
    ['zh', '这首歌yyds！', '这首歌是最棒的！'],
    ['ar', 'على راسي', 'بكل سرور'],
    ['he', 'חבל על הזמן!', 'מדהים!'],
    ['he', 'כל הכבוד!', 'בראבו!'],
    ['hi', 'दाल में कुछ काला है।', 'कुछ गड़बड़ है।'],
    ['ko', '그림의 떡이에요.', '가질 수 없는 것이에요.'],
    ['ko', '식은 죽 먹기예요.', '아주 쉬워요.'],
    ['tr', 'Ellerine sağlık!', 'Çok güzel olmuş, teşekkür ederim!'],
    // phrases des comptes de démo, mal traduites mot à mot avant
    ['fr', 'Coucou ! Tu m’entends ?', "Salut ! Tu m'entends ?"],
    ['fr', 'Trop bien ! J’ai toujours rêvé d’y aller.', "Génial ! J'ai toujours rêvé d'y aller."],
    ['fr', "C'est trop bon !", "C'est vraiment bon !"],
    ['fr', 'Un vrai bouchon lyonnais.', 'Un vrai restaurant traditionnel lyonnais.'],
    ['en', 'Nice! I mostly play basketball.', 'Great! I mostly play basketball.'],
    ['ar', 'مرحبا! هل تسمعني؟', 'أهلا! هل تسمعني؟'],
    ['es', 'Yo soy fan del América.', 'Yo soy fan del Club América.'],
    // expressions mal comprises par la traduction automatique (vérifiées une à une)
    ['fr', 'Laisse tomber.', 'Oublie ça.'],
    ['fr', "C'est mort.", 'Ça ne se fera pas.'],
    ['fr', 'Il a pris la grosse tête.', 'Il a maintenant un ego démesuré.'],
    ['fr', 'Bref.', 'Enfin bref.'],
    ['en', "I'm so down for that!", "I'd really like to do that!"],
    ['en', "I'm on cloud nine.", "I'm extremely happy."],
    ['en', 'Long time no see!', "It's been a long time since we last saw each other!"],
    ['es', '¡Órale!', '¡Vamos!'],
    ['es', 'Estoy flipando.', 'No me lo puedo creer.'],
    ['zh', '我破防了。', '我被深深触动了。'],
    ['ar', 'يا عيني على الحب', 'ما أجمل الحب'],
    ['he', 'יאללה ביי.', 'טוב, ביי.'],
    ['hi', 'क्या बात है!', 'वाह, बहुत बढ़िया!'],
    ['hi', 'चलता है।', 'ठीक है।'],
  ];
  for (const [lang, input, want] of cases) assert.equal(plain(input, lang), want, `${lang} : ${input}`);
});

test('les phrases ordinaires ne sont pas touchées', () => {
  const same = [
    ['fr', "C'est pas grave."], ['fr', 'Ça marche bien, ton téléphone ?'], ['fr', 'Je me casse la jambe au ski.'],
    ['fr', "Ne t'inquiète pas."], ['fr', "C'est grave ?"], ['fr', 'Je suis dans le train.'], ['fr', 'Il fait chaud.'],
    ['en', "I'm in the kitchen."], ['en', 'The candle is lit by my sister.'], ['en', "I'm sick today."], ['en', 'Do it now.'],
    ['en', 'That sounds weird.'], ['en', 'Keep it low-key.'], ['en', 'Bet you can not do it.'],
    ['de', 'Ich bin im Büro.'], ['de', 'Das Bier ist kalt.'], ['es', 'Mi padre es alto.'],
    ['pt', 'Nossa casa é grande.'], ['pt', 'O computador tá ligado na tomada.'], ['he', 'חבל על הזמן לחכות.'],
    ['it', 'Magari domani vengo.'], ['ja', '使わせていただきます。'], ['zh', '什么都可以。'],
    ['fr', 'Il parle trop fort.'], ['fr', 'Il fait trop chaud.'], ['fr', "C'est trop cher pour moi."], ['en', 'Nice to meet you.'],
    ['fr', 'Laisse tomber le vase.'], ['fr', 'Bref, on y va.'], ['hi', 'क्या बात है?'], ['hi', 'वह रोज़ चलता है।'],
  ];
  for (const [lang, s] of same) assert.equal(plain(s, lang), s, `${lang} : ${s}`);
});

test('ponctuation et questions', () => {
  const cases = [
    ['how are you', 'en-US', 'How are you?'], ['what a nice day', 'en-US', 'What a nice day.'],
    ['do it now', 'en-US', 'Do it now.'], ['have a nice day', 'en-US', 'Have a nice day.'],
    ['can you hear me', 'en-US', 'Can you hear me?'], ['est-ce que tu viens ce soir', 'fr-FR', 'Est-ce que tu viens ce soir?'],
    ['salut ça va', 'fr-FR', 'Salut ça va?'], ['quel beau temps', 'fr-FR', 'Quel beau temps.'],
    ['veux-tu venir', 'fr-FR', 'Veux-tu venir?'], ['dónde está el baño', 'es-ES', '¿Dónde está el baño?'],
    ['wie geht es dir', 'de-DE', 'Wie geht es dir?'], ['wie schön', 'de-DE', 'Wie schön.'],
    ['元気ですか', 'ja-JP', '元気ですか？'], ['كيف حالك', 'ar-EG', 'كيف حالك؟'], ['Déjà fini !', 'fr-FR', 'Déjà fini !'],
  ];
  for (const [t, l, want] of cases) assert.equal(polish(t, l), want, t);
});

test('découpage en mots ou en caractères', () => {
  assert.equal(dropUnits('je vais au cinéma ce soir', 3, 'fr-FR'), 'cinéma ce soir');
  assert.equal(dropUnits('Je vais au cinéma.', 4, 'fr-FR'), '');
  assert.equal(countUnits('今日はいい天気ですね。', 'ja-JP'), 10);
  assert.equal(dropUnits('今日はいい天気ですね。', 3, 'ja-JP'), 'いい天気ですね。');
});

const ev = (r, idx, list) => r.onresult({ resultIndex: idx, results: list.map(([t, fin]) => Object.assign([{ transcript: t }], { isFinal: fin })) });

test('le micro envoie la phrase après une courte pause, sans doublon', async () => {
  const finals = [], steady = [];
  const L = new Listener({ lang: 'fr-FR', onFinal: t => finals.push(t), onSteady: t => steady.push(t), commitMs: 120, steadyMs: 50 });
  L.start(); const r = FakeSR.last;
  ev(r, 0, [['bonjour', false]]); await sleep(30);
  ev(r, 0, [['bonjour je suis', false]]); await sleep(30);
  ev(r, 0, [['bonjour je suis là', false]]);
  await sleep(80);
  assert.deepEqual(steady, ['bonjour je suis là'], 'les autres sont prévenus tôt');
  assert.deepEqual(finals, [], 'pas encore envoyée');
  await sleep(80);
  assert.deepEqual(finals, ['bonjour je suis là'], 'envoyée sans attendre le navigateur');
  // on continue à parler dans le même résultat, puis le navigateur conclut
  ev(r, 0, [['bonjour je suis là et toi', false]]);
  ev(r, 0, [['Bonjour, je suis là. Et toi', true]]);
  assert.deepEqual(finals, ['bonjour je suis là', 'Et toi'], 'seule la suite part');
  // nouveau résultat : envoyé par la pause, puis la fin du navigateur n'ajoute rien
  ev(r, 1, [['Bonjour, je suis là. Et toi', true], ['ça va', false]]);
  await sleep(160);
  ev(r, 1, [['Bonjour, je suis là. Et toi', true], ['Ça va ?', true]]);
  assert.deepEqual(finals, ['bonjour je suis là', 'Et toi', 'ça va']);
  L.stop();
});

test('le micro en pause transcrit quand même la fin de la phrase', async () => {
  const finals = [];
  const L = new Listener({ lang: 'en-US', onFinal: t => finals.push(t), commitMs: 500 });
  L.start(); const r = FakeSR.last;
  ev(r, 0, [['hello there', false]]);
  L.pause();
  ev(r, 0, [['Hello there.', true]]);
  assert.deepEqual(finals, ['Hello there.']);
  await sleep(20);
  L.resume(); assert.notEqual(FakeSR.last, r, 'un nouveau micro repart');
  L.stop();
});

test('le japonais se découpe par caractères', async () => {
  const finals = [];
  const L = new Listener({ lang: 'ja-JP', onFinal: t => finals.push(t), commitMs: 60 });
  L.start(); const r = FakeSR.last;
  ev(r, 0, [['こんにちは', false]]); await sleep(100);
  ev(r, 0, [['こんにちは元気ですか', false]]);
  ev(r, 0, [['こんにちは、元気ですか。', true]]);
  assert.deepEqual(finals, ['こんにちは', '元気ですか。']);
  L.stop();
});

test('même langue : pas de traduction', async () => {
  assert.equal(await translate('Salut', 'fr-FR', 'fr-CA'), 'Salut');
});

test('traduction : si la 1re adresse Google refuse ou tarde, la 2e prend le relais', async () => {
  const real = globalThis.fetch, calls = [];
  const json = d => ({ ok: true, status: 200, json: async () => d });
  try {
    // 1) la première répond « trop de demandes »
    globalThis.fetch = async url => {
      url = String(url); calls.push(url);
      if (url.includes('translate.googleapis.com')) return { ok: false, status: 429, json: async () => ({}) };
      if (url.includes('clients5.google.com')) return json(['Hello from relay']);
      throw new Error('inattendu ' + url);
    };
    assert.equal(await translate('Bonjour relais un', 'fr-FR', 'en-US'), 'Hello from relay');
    // 2) elle est mise de côté : la phrase suivante part directement par la seconde
    calls.length = 0;
    assert.equal(await translate('Bonjour relais deux', 'fr-FR', 'en-US'), 'Hello from relay');
    assert.ok(calls.every(u => u.includes('clients5')), 'pas de nouvel essai sur l’adresse bloquée');
  } finally { globalThis.fetch = real; }
});

test('mesure : la traduction dit quel service a répondu (ou la mémoire)', async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async url => {
      url = String(url);
      if (url.includes('clients5.google.com')) return { ok: true, status: 200, json: async () => ['Measured'] };
      return { ok: false, status: 429, json: async () => ({}) };
    };
    const a = {};
    assert.equal(await translate('Bonjour mesure', 'fr-FR', 'en-US', { info: a }), 'Measured');
    assert.equal(a.via, 'viaGoogle5');
    const b = {};
    await translate('Bonjour mesure', 'fr-FR', 'en-US', { info: b });
    assert.ok(['mem', 'disk'].includes(b.via), b.via);
  } finally { globalThis.fetch = real; }
});

test('mesures de latence : rien sans accord, puis médiane et p95 par étape', async () => {
  const M = await import('../js/metrics.js');
  M.mark('x0', 'recv'); M.finish('x0', 'tx');
  assert.deepEqual(M.summary(), {}, 'désactivé : rien n’est noté');
  M.setOn(true);
  try {
    for (let i = 0; i < 10; i++) {
      const t = M.stamp();
      M.mark('r' + i, 'recv', { via: 'viaGoogle' }, t);
      M.mark('r' + i, 'tx', null, t + 100 + i * 10);
      M.mark('r' + i, 'tx', null, t + 9999); // une étape n'est notée qu'une fois
      M.mark('r' + i, 'voice', null, t + 300 + i * 10);
      M.finish('r' + i);
    }
    const s = M.summary();
    assert.equal(s['recv→tx'].n, 10);
    assert.equal(s['recv→tx'].p50, 145, 'médiane de 100…190 : le milieu des deux valeurs centrales');
    assert.ok(Math.abs(s['recv→tx'].p95 - 185.5) < 1e-9, 'p95 interpolé : ' + s['recv→tx'].p95);
    assert.equal(s['recv→voice'].max, 390);
    assert.equal(s.via.viaGoogle, 10);
    assert.equal(JSON.parse(M.dump()).length, 10);
    M.clear();
    assert.deepEqual(M.summary(), {});
  } finally { M.setOn(false); }
});

test('rattraper le retard : la voix accélère, puis les phrases trop anciennes ne sont plus lues', async () => {
  const { catchUp, CATCHUP } = await import('../js/voice.js');
  assert.deepEqual(catchUp(1500, 1), { skip: false, rate: 1 }, 'conversation normale : rien ne change');
  assert.equal(catchUp(1500, 2).rate, 1.12); assert.equal(catchUp(1500, 3).rate, 1.25);
  assert.equal(catchUp(7000, 1).rate, 1.3, 'en retard de 7 s : un peu plus vite');
  assert.equal(catchUp(10000, 1).rate, 1.45, 'en retard de 10 s : encore plus vite, sans dépasser ce qui reste compréhensible');
  assert.equal(catchUp(20000, 1).skip, false, 'seule dans la file : on la lit quand même, même en retard');
  assert.equal(catchUp(20000, 2).skip, false);
  assert.equal(catchUp(20000, CATCHUP.skipQueue).skip, true, 'très en retard avec du monde derrière : elle reste écrite');
  assert.equal(catchUp(CATCHUP.skipMs, 5).skip, false, 'pas avant 14 s');
  assert.equal(catchUp(10000, 1, 1.5).rate, 2, 'jamais plus de 2 fois la vitesse normale');
});

// La file de lecture : ce que la dernière phrase doit rendre (micro, volume), quel que soit son sort.
test('file de lecture : la dernière phrase rend le micro même si elle est sautée ou jamais traduite', async () => {
  const { Turns, catchUp } = await import('../js/voice.js');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // le micro, coupé pendant qu'une phrase est lue ; skip : la phrase est sautée (j'ai parlé depuis), elle reste écrite
  const rig = () => {
    const mic = { paused: false, gave: 0 };
    const turns = new Turns({
      play: async (it) => { if (it.skip) return; mic.paused = true; await wait(5); },
      idle: () => { mic.paused = false; mic.gave++; },
    });
    return { mic, turns };
  };
  // 1. l'ancienne logique (le micro n'était rendu que par la phrase lue, et seulement si elle était la dernière) : bloqué
  let queue = 0, chain = Promise.resolve(); const old = { paused: false };
  const oldAdd = (text, it) => {
    queue++;
    chain = chain.then(() => text).then(async out => {
      if (it.skip) return;                       // sautée : on sortait avant de rendre le micro
      old.paused = true; await wait(5);
      if (queue <= 1) old.paused = false;        // « la dernière » : rend le micro
    }, () => {}).finally(() => { queue--; });
  };
  oldAdd(Promise.resolve('a'), { n: 'a' }); oldAdd(Promise.resolve('b'), { n: 'b', skip: true });
  await chain;
  assert.equal(old.paused, true, 'ancienne logique : le micro restait coupé (le défaut)');
  // 2. maintenant : la phrase lue n'était pas la dernière, la dernière est sautée : le micro est rendu
  const a = rig();
  a.turns.add(Promise.resolve('un'), { n: 1 }); a.turns.add(Promise.resolve('deux'), { n: 2, skip: true });
  await wait(60);
  assert.equal(a.mic.paused, false); assert.equal(a.mic.gave, 1, 'une seule fois, à la fin de la file');
  // 3. la dernière n'a pas pu être traduite : idem
  const b = rig();
  b.turns.add(Promise.resolve('un'), { n: 1 }); b.turns.add(Promise.reject(new Error('translate')), { n: 2 });
  await wait(60);
  assert.equal(b.mic.paused, false); assert.equal(b.mic.gave, 1);
  // 4. rien n'est rendu tant qu'une phrase attend : et le nombre vu par catchUp compte la phrase qui passe
  const seen = [], c = new Turns({ play: async (it) => { seen.push(c.queue); await wait(3); }, idle: () => seen.push('fin') });
  for (let i = 0; i < 3; i++) c.add(Promise.resolve('x'), i);
  await wait(60);
  assert.deepEqual(seen, [3, 2, 1, 'fin']);
  assert.equal(catchUp(20000, seen[0]).skip, true, 'trois en attente et très en retard : la plus ancienne est sautée');
});

test('file de lecture : une phrase qui plante ne fait pas perdre la suivante ; une nouvelle conversation repart de zéro', async () => {
  const { Turns } = await import('../js/voice.js');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const err = console.error; console.error = () => {};
  try {
    const played = [];
    const t = new Turns({ play: async it => { if (it === 'boum') throw new Error('écran'); played.push(it); } });
    t.add(Promise.resolve('x'), 'boum'); t.add(Promise.resolve('y'), 'suivante');
    await wait(30);
    assert.deepEqual(played, ['suivante']); assert.equal(t.queue, 0);
    // l'autre personne a changé : les phrases de l'ancienne, encore en cours de traduction, ne sont ni lues ni décomptées
    let slow; const waits = new Promise(r => { slow = r; });
    const log = [], idles = [];
    const m = new Turns({ play: async it => { log.push(it); }, idle: () => idles.push(1) });
    m.add(waits, 'ancienne'); m.add(waits, 'ancienne 2');
    assert.equal(m.queue, 2);
    m.reset();
    assert.equal(m.queue, 0);
    m.add(Promise.resolve('x'), 'nouvelle');
    assert.equal(m.queue, 1);
    slow('traduit'); await wait(40);
    assert.deepEqual(log, ['nouvelle'], 'seule la nouvelle est lue');
    assert.equal(m.queue, 0, 'jamais négative');
    assert.equal(idles.length, 1);
  } finally { console.error = err; }
});

test('centile : médiane au milieu, p95 interpolé, jamais la valeur du dessus', async () => {
  const { percentile } = await import('../js/metrics.js');
  assert.equal(percentile([], 0.5), null);
  assert.equal(percentile([7], 0.95), 7);
  assert.equal(percentile([900, 100], 0.5), 500, 'la médiane de deux mesures est leur milieu (l’ancienne version rendait 900)');
  assert.equal(percentile([1, 2, 3], 0.5), 2);
  assert.equal(percentile([1, 2, 3, 4], 0.5), 2.5);
  assert.ok(percentile([10, 20, 30, 40, 50, 60, 70, 80], 0.95) < 80, 'sur 8 mesures le p95 n’est pas simplement la plus grande');
  assert.equal(percentile([5, 1, 3], 1), 5); assert.equal(percentile([5, 1, 3], 0), 1);
});
