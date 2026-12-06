// Multichat — contenus de démonstration (comptes fictifs). Chaque personne écrit et parle dans sa langue.

// vf : la voix de la personne (hauteur en Hz, syllabes par seconde) : ses phrases traduites sont lues avec une voix qui lui ressemble
export const PEOPLE = {
  'jake.nyc': { name: 'Jake Miller', lang: 'en-US', city: 'New York', color: '#2B3DF5', followers: 2481, bio: 'Basketball, pizza and long walks across bridges.', vf: { f0: 118, sr: 5.0 } },
  'yuki_tokyo': { name: 'Yuki Tanaka', lang: 'ja-JP', city: '東京', color: '#E0457B', followers: 5120, bio: '写真とラーメンが好きです。', vf: { f0: 228, sr: 5.0 } },
  'carlos.mx': { name: 'Carlos Hernández', lang: 'es-MX', city: 'Ciudad de México', color: '#12A150', followers: 1893, bio: 'Música en vivo, tacos y fútbol.', vf: { f0: 112, sr: 5.2 } },
  'amira.cairo': { name: 'Amira Hassan', lang: 'ar-EG', city: 'القاهرة', color: '#C47A00', followers: 3304, bio: 'مصورة وعاشقة للصحراء.', vf: { f0: 205, sr: 4.3 } },
  'noa.tlv': { name: 'Noa Levi', lang: 'he-IL', city: 'תל אביב', color: '#0094C6', followers: 2760, bio: 'ים, קפה ומוזיקה.', vf: { f0: 214, sr: 4.8 } },
  'lena.berlin': { name: 'Lena Schmidt', lang: 'de-DE', city: 'Berlin', color: '#7A5AF8', followers: 1422, bio: 'Grafikdesignerin. Kaffee ist mein Treibstoff.', vf: { f0: 198, sr: 4.2 } },
  'priya.mumbai': { name: 'Priya Sharma', lang: 'hi-IN', city: 'मुंबई', color: '#F0523C', followers: 6018, bio: 'यात्रा, चाय और अच्छी बातें।', vf: { f0: 232, sr: 4.6 } },
  'wei.shanghai': { name: 'Chen Wei', lang: 'zh-CN', city: '上海', color: '#D12B2B', followers: 4210, bio: '喜欢旅行和美食。', vf: { f0: 126, sr: 4.0 } },
  'ana.rio': { name: 'Ana Souza', lang: 'pt-BR', city: 'Rio de Janeiro', color: '#00A88F', followers: 3877, bio: 'Praia, samba e pôr do sol.', vf: { f0: 210, sr: 5.0 } },
  'giulia.roma': { name: 'Giulia Rossi', lang: 'it-IT', city: 'Roma', color: '#B5367F', followers: 2205, bio: 'Cucina della nonna e caffè in piazza.', vf: { f0: 222, sr: 5.1 } },
  'minjun.seoul': { name: 'Kim Min-jun', lang: 'ko-KR', city: '서울', color: '#3F7DE0', followers: 2950, bio: '기타, 카페, 그리고 음악.', vf: { f0: 114, sr: 4.4 } },
  'camille.lyon': { name: 'Camille Martin', lang: 'fr-FR', city: 'Lyon', color: '#E06A1B', followers: 1734, bio: 'Châteaux, marchés et bonnes adresses.', vf: { f0: 204, sr: 4.7 } },
};

const H = 3600e3;
// vid + speech : vidéo qui parle. speech = [seconde, phrase dite dans la langue de la personne] : chacun l'entend
// traduite dans sa langue, au bon moment (la vidéo attend la voix si la traduction est plus longue).
export const POSTS = [
  { id: 'p43', by: 'jake.nyc', img: 'img/p43.jpg', place: 'Brooklyn, New York', ago: 2 * H, likes: 1243,
    text: 'Brooklyn Bridge at night never gets old. Who is visiting New York this winter?',
    comments: [['yuki_tokyo', 'ニューヨーク、いつか行ってみたい！'], ['carlos.mx', '¡Qué fotón, hermano!'], ['camille.lyon', 'Magnifique, j’y étais l’an dernier !']] },
  { id: 'p82', by: 'yuki_tokyo', img: 'img/p82.jpg', vid: 'vid/p82.mp4', speech: [[0.4, 'みなさん、こんにちは！今、目黒川に来ています。'], [3.6, '見てください、桜が満開です。'], [6.6, '夜はライトアップされて、もっときれいなんですよ。']], place: '目黒川, 東京', ago: 5 * H, likes: 3410,
    text: '今年も桜の季節がやってきた。毎年この瞬間が一番好き。',
    comments: [['jake.nyc', 'Beautiful! I need to see this in person someday.'], ['lena.berlin', 'Wunderschön!']] },
  { id: 'p158', by: 'carlos.mx', img: 'img/p158.jpg', vid: 'vid/p158.mp4', speech: [[0.4, '¡Qué onda! Aquí en el Foro Sol, el concierto acaba de terminar.'], [4.2, 'Había como sesenta mil personas cantando al mismo tiempo.'], [7.8, 'Ya casi no tengo voz, jaja.']], place: 'Foro Sol, CDMX', ago: 9 * H, likes: 876,
    text: '¡Qué noche! El concierto estuvo increíble, todavía no tengo voz de tanto cantar.',
    comments: [['ana.rio', 'Que energia! Queria estar aí.'], ['minjun.seoul', '와 분위기 미쳤다!']] },
  { id: 'p184', by: 'amira.cairo', img: 'img/p184.jpg', vid: 'vid/p184.mp4', speech: [[0.4, 'مرحباً! أنا الآن في الصحراء البيضاء.'], [3.6, 'هذه الصخور شكّلتها الرياح عبر آلاف السنين.'], [7.0, 'وعند الغروب، لا شيء يشبه هذا الهدوء.']], place: 'الصحراء البيضاء، مصر', ago: 14 * H, likes: 2104,
    text: 'غروب الشمس في الصحراء… لا شيء يشبه هذا الهدوء.',
    comments: [['noa.tlv', 'איזה שקט, מדהים'], ['wei.shanghai', '太美了！']] },
  { id: 'p108', by: 'noa.tlv', img: 'img/p108.jpg', place: 'חוף גורדון, תל אביב', ago: 20 * H, likes: 1530,
    text: 'יום רגיל בתל אביב: ים, דקלים וקפה קר. מי מצטרף?',
    comments: [['giulia.roma', 'Che invidia, qui piove!'], ['jake.nyc', 'Save me a spot!']] },
  { id: 'p42', by: 'lena.berlin', img: 'img/p42.jpg', place: 'Kreuzberg, Berlin', ago: 26 * H, likes: 642,
    text: 'Sonntagskaffee in meinem Lieblingscafé. Hier könnte ich stundenlang sitzen.',
    comments: [['camille.lyon', 'Ça a l’air tellement cosy'], ['priya.mumbai', 'बहुत सुंदर जगह है!']] },
  { id: 'p174', by: 'priya.mumbai', img: 'img/p174.jpg', place: 'जयपुर, राजस्थान', ago: 31 * H, likes: 4890,
    text: 'सुबह-सुबह गर्म हवा के गुब्बारे की सवारी! ज़िंदगी का सबसे खूबसूरत नज़ारा।',
    comments: [['amira.cairo', 'تجربة رائعة!'], ['lena.berlin', 'Das steht ganz oben auf meiner Liste!']] },
  { id: 'p116', by: 'wei.shanghai', img: 'img/p116.jpg', place: 'Toscana, Italia', ago: 40 * H, likes: 1777,
    text: '第一次来托斯卡纳，每一条路都像一幅画。',
    comments: [['giulia.roma', 'Benvenuto in Italia! Devi assaggiare la ribollita.']] },
  { id: 'p179', by: 'ana.rio', img: 'img/p179.jpg', vid: 'vid/p179.mp4', speech: [[0.4, 'Oi, gente! Fim de tarde no Arpoador.'], [3.4, 'O mar está agitado hoje, mas olha essa vista.'], [6.8, 'Se vierem ao Rio, não percam o pôr do sol daqui!']], place: 'Arpoador, Rio de Janeiro', ago: 52 * H, likes: 2330,
    text: 'Mar agitado hoje, mas a vista compensa tudo.',
    comments: [['carlos.mx', '¡Brutal esa vista!'], ['yuki_tokyo', '海がきれい！']] },
  { id: 'p75', by: 'giulia.roma', img: 'img/p75.jpg', place: 'Frascati, Lazio', ago: 60 * H, likes: 958,
    text: 'Vendemmia con i nonni. Quest’anno il vino sarà speciale!',
    comments: [['wei.shanghai', '看起来好好吃！'], ['noa.tlv', 'איזה כיף עם סבא וסבתא!']] },
  { id: 'p145', by: 'minjun.seoul', img: 'img/p145.jpg', place: '홍대, 서울', ago: 70 * H, likes: 1201,
    text: '새 기타가 도착했어요! 오늘 밤부터 첫 곡 연습 시작합니다.',
    comments: [['jake.nyc', 'Play us something!'], ['ana.rio', 'Toca uma bossa nova!']] },
  { id: 'p142', by: 'camille.lyon', img: 'img/p142.jpg', place: 'Château de Chambord', ago: 80 * H, likes: 1460,
    text: 'Chambord sous le soleil d’hiver. On se croirait dans un conte.',
    comments: [['jake.nyc', 'Straight out of a fairytale!'], ['amira.cairo', 'مكان ساحر!']] },
];

export const STORIES = [
  { by: 'jake.nyc', img: 'img/s57.jpg', text: 'Morning walk in SoHo', live: true },
  { by: 'yuki_tokyo', img: 'img/s63.jpg', text: '朝のコーヒー、最高。' },
  { by: 'carlos.mx', img: 'img/s195.jpg', text: 'Noche de tacos con los amigos' },
  { by: 'noa.tlv', img: 'img/s49.jpg', text: 'חופשה ביוון!' },
  { by: 'lena.berlin', img: 'img/s177.jpg', text: 'Wandern in den Alpen. Endlich frische Luft!' },
  { by: 'priya.mumbai', img: 'img/s129.jpg', text: 'शाम की बातें' },
  { by: 'ana.rio', img: 'img/s124.jpg', text: 'Dia de barco com a família' },
  { by: 'minjun.seoul', img: 'img/s192.jpg', text: '카페에서 공부 중…' },
  { by: 'wei.shanghai', img: 'img/s188.jpg', text: '下雪了！' },
];

export const EXPLORE = [15, 29, 46, 54, 58, 74, 78, 84, 133, 152, 164, 182, 193, 197, 202, 110, 167, 111, 76, 28].map(n => 'img/e' + n + '.jpg');

export const PUBLIC_ROOMS = [
  { id: 'pub-cafe', key: 'lv.r.cafe', hue: '#FF4A1C' },
  { id: 'pub-langues', key: 'lv.r.langues', hue: '#2B3DF5' },
  { id: 'pub-voyage', key: 'lv.r.voyage', hue: '#00A88F' },
  { id: 'pub-foot', key: 'lv.r.foot', hue: '#12A150' },
  { id: 'pub-cuisine', key: 'lv.r.cuisine', hue: '#E0457B' },
  { id: 'pub-musique', key: 'lv.r.musique', hue: '#7A5AF8' },
  { id: 'pub-tech', key: 'lv.r.tech', hue: '#0094C6' },
];

// Ce que disent les personnes simulées (démo du Direct et réponses aux messages).
export const SCRIPTS = {
  'jake.nyc': [
    'Hey! Can you hear me? This is so cool, I am speaking English and you are hearing me in your own language.',
    'I am in New York right now. It is freezing outside, but the city looks amazing.',
    'So where are you talking from?',
    'Wow, really? I have always wanted to go there. What should I eat first?',
    'Honestly, I never thought I could chat with someone without speaking the same language.',
    'What do you do for fun on weekends?',
    'Nice! I mostly play basketball and hunt for the best pizza in Brooklyn.',
    'Okay, I have to go soon, but let us talk again tomorrow!',
  ],
  'yuki_tokyo': [
    'こんにちは！聞こえますか？私は日本語で話していますよ。', '今、東京は夜の十時です。ちょっと眠いけど、楽しいです。', 'どこに住んでいますか？',
    'いいですね！いつか行ってみたいです。おすすめの場所はありますか？', '日本に来たら、一緒にラーメンを食べに行きましょう。',
    '趣味は何ですか？私は写真を撮るのが好きです。', 'すごい、本当に言葉の壁がないみたいですね。', 'そろそろ寝ます。またお話ししましょう、おやすみなさい！',
  ],
  'carlos.mx': [
    '¡Hola! ¿Me escuchas? Te hablo en español desde la Ciudad de México.', 'Aquí hace un sol increíble, como siempre.', '¿Y tú de dónde eres?',
    '¡Qué padre! ¿Has probado alguna vez los tacos al pastor?', 'Tienes que venir, te llevo a comer los mejores tacos de la ciudad.',
    '¿Te gusta el fútbol? Yo soy fan del América.', 'Es increíble poder platicar así, sin hablar el mismo idioma.', 'Bueno, me tengo que ir. ¡Nos hablamos pronto!',
  ],
  'amira.cairo': [
    'مرحبا! هل تسمعني؟ أنا أتكلم بالعربية من القاهرة.', 'الجو هنا جميل جدا اليوم، والشمس مشرقة.', 'من أين أنت؟',
    'رائع! أتمنى أن أزور بلدك يوما ما. ما هو أجمل مكان هناك؟', 'إذا جئت إلى مصر، سأريك الأهرامات والنيل.',
    'ماذا تحب أن تفعل في وقت فراغك؟', 'هذا مذهل، أفهم كل ما تقوله!', 'يجب أن أذهب الآن. إلى اللقاء قريبا!',
  ],
  'noa.tlv': [
    'היי! שומעים אותי? אני מדברת עברית מתל אביב.', 'פה עכשיו ערב, ואני יושבת על החוף עם קפה.', 'מאיפה אתה?',
    'וואו, איזה כיף! תמיד רציתי לבקר שם. מה הכי שווה לראות?', 'אם תבוא לישראל, אני אקח אותך לשוק הכרמל.',
    'מה אתה אוהב לעשות בסופי שבוע?', 'זה מטורף, אנחנו מדברים בלי שפה משותפת!', 'טוב, אני צריכה ללכת. נדבר מחר!',
  ],
  'lena.berlin': [
    'Hallo! Hörst du mich? Ich spreche Deutsch, und du hörst mich in deiner Sprache.', 'In Berlin ist es gerade grau und kalt, typisch Dezember.', 'Woher kommst du?',
    'Cool! Da war ich noch nie. Was muss man unbedingt sehen?', 'Wenn du nach Berlin kommst, zeige ich dir die besten Cafés.',
    'Was machst du so beruflich?', 'Spannend! Ich arbeite als Grafikdesignerin.', 'Ich muss jetzt los. Bis bald, das war richtig schön!',
  ],
  'priya.mumbai': [
    'नमस्ते! क्या आप मुझे सुन सकते हैं? मैं मुंबई से हिंदी में बात कर रही हूँ।', 'यहाँ अभी बहुत गर्मी है, लेकिन शाम बहुत सुंदर है।', 'आप कहाँ से हैं?',
    'वाह! मैं वहाँ ज़रूर जाना चाहूँगी। वहाँ का खाना कैसा है?', 'अगर आप भारत आएँ, तो मैं आपको असली मसाला चाय पिलाऊँगी।',
    'आपको कौन सी फ़िल्में पसंद हैं?', 'यह कमाल है, भाषा अब कोई दीवार नहीं है!', 'अब मुझे जाना होगा। फिर बात करेंगे!',
  ],
  'wei.shanghai': [
    '你好！你能听到我吗？我在上海，用中文跟你说话。', '今天上海下了一点雪，很漂亮。', '你是哪里人？',
    '太好了！我很想去那里旅游。有什么好吃的吗？', '如果你来中国，我请你吃小笼包。', '你周末一般做什么？',
    '真神奇，我们说不同的语言，却能互相听懂。', '我得走了，下次再聊！',
  ],
  'ana.rio': [
    'Oi! Tá me ouvindo? Eu tô falando português, direto do Rio.', 'Aqui tá um calor danado, acabei de voltar da praia.', 'E você, é de onde?',
    'Que legal! Sempre quis conhecer esse lugar. O que tem de bom pra fazer lá?', 'Se vier pro Brasil, te levo pra ver o pôr do sol no Arpoador.',
    'Você curte música? Eu amo samba e bossa nova.', 'Que doideira, a gente se entende sem falar a mesma língua!', 'Preciso ir agora. Beijo, a gente se fala!',
  ],
  'giulia.roma': [
    'Ciao! Mi senti? Ti parlo in italiano da Roma.', 'Oggi c’è un sole bellissimo, sto prendendo un caffè in piazza.', 'Tu di dove sei?',
    'Che bello! Non ci sono mai stata. Cosa mi consigli di vedere?', 'Se vieni a Roma, ti porto a mangiare la vera carbonara.',
    'Che lavoro fai?', 'Incredibile, è come se parlassimo la stessa lingua!', 'Devo scappare. A presto, è stato bellissimo!',
  ],
  'minjun.seoul': [
    '안녕하세요! 제 목소리 들리세요? 저는 서울에서 한국어로 말하고 있어요.', '지금 서울은 정말 추워요. 그래도 카페는 따뜻해요.', '어디에서 오셨어요?',
    '와, 정말 좋네요! 꼭 한번 가보고 싶어요. 뭐가 유명해요?', '한국에 오시면 같이 떡볶이 먹으러 가요.',
    '취미가 뭐예요? 저는 기타 치는 걸 좋아해요.', '신기하네요, 언어가 달라도 대화가 되네요!', '이제 가봐야 해요. 다음에 또 이야기해요!',
  ],
  'camille.lyon': [
    'Coucou ! Tu m’entends ? Je te parle en français depuis Lyon.', 'Ici il fait froid, mais le marché de Noël est magnifique.', 'Et toi, tu viens d’où ?',
    'Trop bien ! J’ai toujours rêvé d’y aller. Qu’est-ce qu’il faut absolument voir ?', 'Si tu passes à Lyon, je t’emmène manger dans un vrai bouchon lyonnais.',
    'Tu fais quoi dans la vie ?', 'C’est fou, on se comprend sans parler la même langue !', 'Bon, je dois filer. On se reparle bientôt !',
  ],
};

// Premiers messages reçus dans la messagerie.
export const THREADS = [
  { with: 'jake.nyc', msgs: ['Hey! I saw your profile, you are on Multichat too.', 'Want to try a translated call? I speak English, you speak your language.'] },
  { with: 'yuki_tokyo', msgs: ['こんにちは！写真、素敵ですね。'] },
  { with: 'carlos.mx', msgs: ['¡Hola! ¿Cómo estás? Vi que también te gusta viajar.'] },
  { with: 'noa.tlv', msgs: ['היי! מתי אתה בא לתל אביב?'] },
  { with: 'priya.mumbai', msgs: ['नमस्ते! आपकी फ़ोटो बहुत अच्छी हैं।'] },
];

// Réponses des comptes de démo à une photo, une vidéo et un message vocal (chacun dans sa langue)
export const REACT = {
  'jake.nyc': { img: 'Wow, great shot! Where is that?', vid: 'Haha, I love this video!', voice: 'Got your voice message. I heard it in English, so cool!' },
  'yuki_tokyo': { img: 'すてきな写真ですね！どこで撮ったの？', vid: 'この動画、最高！', voice: 'ボイスメッセージ、日本語で聞こえたよ。すごいね！' },
  'carlos.mx': { img: '¡Qué foto tan bonita! ¿Dónde es?', vid: '¡Jaja, me encanta este video!', voice: 'Recibí tu mensaje de voz y lo escuché en español. ¡Increíble!' },
  'amira.cairo': { img: 'صورة رائعة! أين التقطتها؟', vid: 'هههه، أحببت هذا الفيديو!', voice: 'وصلتني رسالتك الصوتية وسمعتها بالعربية. رائع!' },
  'noa.tlv': { img: 'איזו תמונה יפה! איפה זה?', vid: 'חחח, אני מתה על הסרטון הזה!', voice: 'קיבלתי את ההודעה הקולית ושמעתי אותה בעברית. מדהים!' },
  'lena.berlin': { img: 'Tolles Foto! Wo ist das?', vid: 'Haha, das Video ist super!', voice: 'Deine Sprachnachricht ist da, ich habe sie auf Deutsch gehört. Genial!' },
  'priya.mumbai': { img: 'कितनी सुंदर तस्वीर है! यह कहाँ की है?', vid: 'हाहा, यह वीडियो बहुत मज़ेदार है!', voice: 'तुम्हारा वॉइस मैसेज मिला, मैंने उसे हिंदी में सुना। कमाल है!' },
  'wei.shanghai': { img: '照片拍得真好！这是在哪里？', vid: '哈哈，这个视频太好玩了！', voice: '收到你的语音消息了，我听到的是中文。太神奇了！' },
  'ana.rio': { img: 'Que foto linda! Onde é isso?', vid: 'Haha, adorei esse vídeo!', voice: 'Recebi sua mensagem de voz e ouvi em português. Incrível!' },
  'giulia.roma': { img: 'Che bella foto! Dov’è?', vid: 'Ahah, adoro questo video!', voice: 'Ho ricevuto il tuo vocale e l’ho sentito in italiano. Fantastico!' },
  'minjun.seoul': { img: '사진 정말 멋지다! 어디야?', vid: 'ㅋㅋ 이 영상 너무 좋아!', voice: '음성 메시지 받았어. 한국어로 들렸어, 신기하다!' },
  'camille.lyon': { img: 'Trop belle ta photo ! C’est où ?', vid: 'Haha, j’adore cette vidéo !', voice: 'J’ai bien reçu ton vocal, je l’ai entendu en français. Trop fort !' },
};
