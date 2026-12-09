// Corpus du banc de qualité : 20 phrases de conversation, dites en français, avec leur référence en anglais, espagnol et hébreu.
// ATTENTION : les références ont été écrites par l'assistant de développement, pas par des traducteurs professionnels. Elles servent à
// COMPARER des services entre eux et à détecter une régression, pas à noter la traduction dans l'absolu. À faire relire par un
// locuteur natif de chaque langue avant d'en tirer une conclusion définitive. Vingt phrases par paire : un écart de moins de 3 points n'est pas significatif.
export const CORPUS = [
  { fr: 'Bonjour, tu m’entends bien ?', en: 'Hello, can you hear me well?', es: 'Hola, ¿me oyes bien?', he: 'שלום, אתה שומע אותי טוב?' },
  { fr: 'On se retrouve demain à dix heures devant la gare.', en: 'Let’s meet tomorrow at ten o’clock in front of the station.', es: 'Nos vemos mañana a las diez frente a la estación.', he: 'ניפגש מחר בעשר מול התחנה.' },
  { fr: 'Je ne suis pas sûr d’avoir compris ce que tu as dit.', en: 'I’m not sure I understood what you said.', es: 'No estoy seguro de haber entendido lo que dijiste.', he: 'אני לא בטוח שהבנתי מה שאמרת.' },
  { fr: 'Peux-tu répéter plus lentement, s’il te plaît ?', en: 'Can you repeat more slowly, please?', es: '¿Puedes repetir más despacio, por favor?', he: 'אפשר לחזור לאט יותר, בבקשה?' },
  { fr: 'Ce soir, j’ai la flemme de cuisiner.', en: 'Tonight, I can’t be bothered to cook.', es: 'Esta noche no tengo ganas de cocinar.', he: 'הערב אין לי חשק לבשל.' },
  { fr: 'Combien coûte le billet pour Tel-Aviv ?', en: 'How much is the ticket to Tel Aviv?', es: '¿Cuánto cuesta el billete a Tel Aviv?', he: 'כמה עולה הכרטיס לתל אביב?' },
  { fr: 'Mon frère arrive de Paris samedi soir.', en: 'My brother arrives from Paris on Saturday evening.', es: 'Mi hermano llega de París el sábado por la noche.', he: 'אחי מגיע מפריז במוצאי שבת.' },
  { fr: 'Il fait vraiment très chaud aujourd’hui.', en: 'It is really very hot today.', es: 'Hoy hace muchísimo calor.', he: 'חם מאוד היום.' },
  { fr: 'Merci beaucoup pour ton aide hier, c’était parfait.', en: 'Thank you very much for your help yesterday, it was perfect.', es: 'Muchas gracias por tu ayuda de ayer, fue perfecta.', he: 'תודה רבה על העזרה שלך אתמול, זה היה מושלם.' },
  { fr: 'Où est la pharmacie la plus proche ?', en: 'Where is the nearest pharmacy?', es: '¿Dónde está la farmacia más cercana?', he: 'איפה בית המרקחת הקרוב ביותר?' },
  { fr: 'Je voudrais réserver une table pour quatre personnes à vingt heures.', en: 'I would like to book a table for four people at eight o’clock in the evening.', es: 'Quisiera reservar una mesa para cuatro personas a las ocho de la noche.', he: 'הייתי רוצה להזמין שולחן לארבעה אנשים בשמונה בערב.' },
  { fr: 'Désolé, j’ai raté mon bus, je serai en retard de dix minutes.', en: 'Sorry, I missed my bus, I will be ten minutes late.', es: 'Lo siento, perdí el autobús, llegaré diez minutos tarde.', he: 'סליחה, פספסתי את האוטובוס, אאחר בעשר דקות.' },
  { fr: 'Est-ce que tu parles anglais ou hébreu ?', en: 'Do you speak English or Hebrew?', es: '¿Hablas inglés o hebreo?', he: 'אתה מדבר אנגלית או עברית?' },
  { fr: 'La réunion est déplacée à jeudi après-midi.', en: 'The meeting has been moved to Thursday afternoon.', es: 'La reunión se ha cambiado al jueves por la tarde.', he: 'הפגישה נדחתה ליום חמישי אחר הצהריים.' },
  { fr: 'J’ai besoin d’un rendez-vous chez le médecin cette semaine.', en: 'I need a doctor’s appointment this week.', es: 'Necesito una cita con el médico esta semana.', he: 'אני צריך תור לרופא השבוע.' },
  { fr: 'Tu veux venir dîner chez nous dimanche ?', en: 'Do you want to come for dinner at our place on Sunday?', es: '¿Quieres venir a cenar a nuestra casa el domingo?', he: 'רוצה לבוא לארוחת ערב אצלנו ביום ראשון?' },
  { fr: 'Je n’ai pas encore reçu le colis que j’ai commandé.', en: 'I still haven’t received the package I ordered.', es: 'Todavía no he recibido el paquete que pedí.', he: 'עדיין לא קיבלתי את החבילה שהזמנתי.' },
  { fr: 'Il y a un problème avec ma connexion internet depuis ce matin.', en: 'There has been a problem with my internet connection since this morning.', es: 'Tengo un problema con mi conexión a internet desde esta mañana.', he: 'יש בעיה בחיבור לאינטרנט שלי מאז הבוקר.' },
  { fr: 'Ça fait longtemps qu’on ne s’est pas vus, comment vas-tu ?', en: 'It has been a long time since we last saw each other, how are you?', es: 'Hace mucho tiempo que no nos vemos, ¿cómo estás?', he: 'עבר הרבה זמן מאז שנפגשנו, מה שלומך?' },
  { fr: 'Appelle-moi quand tu arrives, je descendrai ouvrir.', en: 'Call me when you arrive, I will come down to open the door.', es: 'Llámame cuando llegues, bajaré a abrir.', he: 'תתקשר אליי כשתגיע, ארד לפתוח.' },
];
// paires mesurées : [langue d'origine, langue d'arrivée]. La référence est toujours la phrase de CORPUS dans la langue d'arrivée.
export const PAIRS = [['fr', 'en'], ['fr', 'es'], ['fr', 'he'], ['en', 'fr'], ['es', 'fr'], ['he', 'fr']];
