// What Pip says at his door, in each of the 35 languages. Like his hello (doorstep.js), these words are said before the page
// speaks a language, so they live here and not in the word files. Every answer stays on one line of the bubble.
/** @typedef {'sun' | 'cloud' | 'rain' | 'stars'} Weather */
/** The names of the four pictures, the name of the door, Pip's answer to each picture, and his answer to a knock.
 * @type {Readonly<Record<string, readonly string[]>>} */
const WORDS = Object.freeze({
  en: ['Sun', 'Clouds', 'Rain', 'Stars', 'Knock on Pip’s door', 'Sunshine! Me too!', 'Clouds are fine too!', 'Share my umbrella!', 'Let’s fly to the stars!', 'Our secret knock!'],
  de: ['Sonne', 'Wolken', 'Regen', 'Sterne', 'An Pips Tür klopfen', 'Sonne! Bei mir auch!', 'Wolken sind auch gut!', 'Komm unter den Schirm!', 'Auf zu den Sternen!', 'Unser Klopfzeichen!'],
  nl: ['Zon', 'Wolken', 'Regen', 'Sterren', 'Klop op Pips deur', 'Zon! Bij mij ook!', 'Wolken mogen ook!', 'Kom onder mijn paraplu!', 'Op naar de sterren!', 'Onze geheime klop!'],
  da: ['Sol', 'Skyer', 'Regn', 'Stjerner', 'Bank på Pips dør', 'Sol! Også hos mig!', 'Skyer er også fine!', 'Kom under paraplyen!', 'Op til stjernerne!', 'Vores hemmelige bank!'],
  sv: ['Sol', 'Moln', 'Regn', 'Stjärnor', 'Knacka på Pips dörr', 'Sol! Hos mig också!', 'Moln går också bra!', 'Kom under paraplyet!', 'Upp till stjärnorna!', 'Vår hemliga knackning!'],
  no: ['Sol', 'Skyer', 'Regn', 'Stjerner', 'Bank på Pips dør', 'Sol! Hos meg også!', 'Skyer er også fint!', 'Kom under paraplyen!', 'Opp til stjernene!', 'Vår hemmelige bank!'],
  cs: ['Slunce', 'Mraky', 'Déšť', 'Hvězdy', 'Zaklepat na Pipovy dveře', 'Sluníčko! U mě taky!', 'Mraky nevadí!', 'Pojď pod můj deštník!', 'Poletíme ke hvězdám!', 'Naše tajné zaklepání!'],
  sk: ['Slnko', 'Oblaky', 'Dážď', 'Hviezdy', 'Zaklopať na Pipove dvere', 'Slniečko! Aj u mňa!', 'Oblaky nevadia!', 'Poď pod môj dáždnik!', 'Poletíme ku hviezdam!', 'Naše tajné klopanie!'],
  pl: ['Słońce', 'Chmury', 'Deszcz', 'Gwiazdy', 'Zapukaj do drzwi Pipa', 'Słońce! U mnie też!', 'Chmury też są w porządku!', 'Chodź pod parasol!', 'Lećmy do gwiazd!', 'Nasze tajne pukanie!'],
  uk: ['Сонце', 'Хмари', 'Дощ', 'Зорі', 'Постукати у двері Піпа', 'Сонечко! У мене теж!', 'Хмари — теж добре!', 'Ходи під парасольку!', 'Летімо до зірок!', 'Наш таємний стук!'],
  ru: ['Солнце', 'Облака', 'Дождь', 'Звёзды', 'Постучать в дверь Пипа', 'Солнышко! У меня тоже!', 'Облака — тоже хорошо!', 'Иди под мой зонтик!', 'Полетим к звёздам!', 'Наш тайный стук!'],
  es: ['Sol', 'Nubes', 'Lluvia', 'Estrellas', 'Llama a la puerta de Pip', '¡Sol! ¡Yo también!', '¡Las nubes también valen!', '¡Ven bajo mi paraguas!', '¡Volemos a las estrellas!', '¡Nuestro toque secreto!'],
  fr: ['Soleil', 'Nuages', 'Pluie', 'Étoiles', 'Frapper à la porte de Pip', 'Du soleil ! Moi aussi !', 'Les nuages, ça va aussi !', 'Viens sous mon parapluie !', 'Volons vers les étoiles !', 'Notre toc-toc secret !'],
  it: ['Sole', 'Nuvole', 'Pioggia', 'Stelle', 'Bussa alla porta di Pip', 'Sole! Anche per me!', 'Vanno bene anche le nuvole!', 'Vieni sotto l’ombrello!', 'Voliamo tra le stelle!', 'Il nostro toc toc segreto!'],
  pt: ['Sol', 'Nuvens', 'Chuva', 'Estrelas', 'Bate à porta do Pip', 'Sol! Eu também!', 'Nuvens também são boas!', 'Vem para o guarda-chuva!', 'Vamos até às estrelas!', 'O nosso toque secreto!'],
  ro: ['Soare', 'Nori', 'Ploaie', 'Stele', 'Bate la ușa lui Pip', 'Soare! Și la mine!', 'Și norii sunt buni!', 'Vino sub umbrela mea!', 'Hai să zburăm la stele!', 'Ciocănitul nostru secret!'],
  hu: ['Nap', 'Felhők', 'Eső', 'Csillagok', 'Kopogj Pip ajtaján', 'Napsütés! Nálam is!', 'A felhők is jók!', 'Gyere az ernyőm alá!', 'Repüljünk a csillagokhoz!', 'A titkos kopogásunk!'],
  fi: ['Aurinko', 'Pilviä', 'Sadetta', 'Tähtiä', 'Koputa Pipin oveen', 'Aurinkoa! Minullakin!', 'Pilvetkin ovat kivoja!', 'Tule sateenvarjoni alle!', 'Lennetään tähtiin!', 'Salainen koputuksemme!'],
  el: ['Ήλιος', 'Σύννεφα', 'Βροχή', 'Αστέρια', 'Χτύπα την πόρτα του Πιπ', 'Ήλιος! Κι εγώ!', 'Καλά είναι και τα σύννεφα!', 'Έλα στην ομπρέλα μου!', 'Πάμε στα αστέρια!', 'Το μυστικό μας χτύπημα!'],
  tr: ['Güneş', 'Bulutlar', 'Yağmur', 'Yıldızlar', 'Pip’in kapısını çal', 'Güneşli! Ben de!', 'Bulutlar da güzel!', 'Şemsiyemin altına gel!', 'Haydi yıldızlara uçalım!', 'Gizli vuruşumuz!'],
  ar: ['شمس', 'غيوم', 'مطر', 'نجوم', 'اطرق باب بيب', 'شمس! وأنا أيضًا!', 'الغيوم جميلة أيضًا!', 'تعال تحت مظلتي!', 'لنطر إلى النجوم!', 'طرقتنا السرية!'],
  he: ['שמש', 'עננים', 'גשם', 'כוכבים', 'לדפוק על הדלת של פיפ', 'שמש! גם אצלי!', 'גם עננים זה בסדר!', 'יש מקום מתחת למטרייה!', 'עפים אל הכוכבים!', 'הדפיקה הסודית שלנו!'],
  fa: ['آفتاب', 'ابر', 'باران', 'ستاره‌ها', 'درِ خانهٔ پیپ را بزن', 'آفتابی! من هم!', 'ابرها هم خوب‌اند!', 'بیا زیر چترم!', 'برویم پیش ستاره‌ها!', 'در زدنِ مخفی ما!'],
  ur: ['دھوپ', 'بادل', 'بارش', 'ستارے', 'پِپ کے دروازے پر دستک دیں', 'دھوپ! میرے ہاں بھی!', 'بادل بھی اچھے ہیں!', 'میری چھتری کے نیچے آؤ!', 'چلو ستاروں تک اڑیں!', 'ہماری خفیہ دستک!'],
  hi: ['धूप', 'बादल', 'बारिश', 'तारे', 'पिप का दरवाज़ा खटखटाओ', 'धूप! मेरे यहाँ भी!', 'बादल भी अच्छे हैं!', 'मेरे छाते के नीचे आओ!', 'चलो तारों तक उड़ें!', 'हमारी गुप्त दस्तक!'],
  bn: ['রোদ', 'মেঘ', 'বৃষ্টি', 'তারা', 'পিপের দরজায় টোকা দাও', 'রোদ! আমারও!', 'মেঘও ভালো!', 'আমার ছাতার নিচে এসো!', 'চলো তারার কাছে উড়ি!', 'আমাদের গোপন টোকা!'],
  zh: ['晴天', '多云', '下雨', '星星', '敲敲皮普的门', '晴天！我也是！', '多云也不错！', '来我的伞下吧！', '一起飞向星星！', '我们的秘密敲门声！'],
  ja: ['はれ', 'くもり', 'あめ', 'ほし', 'ピップのドアをノックする', 'はれ！ぼくも！', 'くもりもいいね！', 'かさに入って！', '星まで飛ぼう！', 'ひみつのノック！'],
  ko: ['해', '구름', '비', '별', '핍의 문 두드리기', '햇살! 나도!', '구름도 좋아!', '내 우산 같이 쓰자!', '별까지 날아가자!', '우리만의 비밀 노크!'],
  vi: ['Nắng', 'Mây', 'Mưa', 'Sao', 'Gõ cửa nhà Pip', 'Nắng! Mình cũng vậy!', 'Có mây cũng vui!', 'Vào chung ô nhé!', 'Bay tới các vì sao nào!', 'Tiếng gõ bí mật!'],
  th: ['แดด', 'เมฆ', 'ฝน', 'ดาว', 'เคาะประตูบ้านปิ๊ป', 'แดดออก! เราก็ด้วย!', 'มีเมฆก็ดีนะ!', 'มาอยู่ใต้ร่มด้วยกัน!', 'บินไปหาดวงดาวกัน!', 'เสียงเคาะลับของเรา!'],
  id: ['Cerah', 'Awan', 'Hujan', 'Bintang', 'Ketuk pintu Pip', 'Cerah! Aku juga!', 'Berawan juga asyik!', 'Ayo berbagi payung!', 'Ayo terbang ke bintang!', 'Ketukan rahasia kita!'],
  ms: ['Cerah', 'Awan', 'Hujan', 'Bintang', 'Ketuk pintu Pip', 'Cerah! Saya pun!', 'Awan pun bagus!', 'Mari kongsi payung!', 'Jom terbang ke bintang!', 'Ketukan rahsia kita!'],
  tl: ['Araw', 'Ulap', 'Ulan', 'Mga bituin', 'Kumatok sa pinto ni Pip', 'Maaraw! Ako rin!', 'Ayos din ang maulap!', 'Sukob tayo sa payong!', 'Lipad tayo sa mga bituin!', 'Ang lihim nating katok!'],
  sw: ['Jua', 'Mawingu', 'Mvua', 'Nyota', 'Bisha mlango wa Pip', 'Jua! Mimi pia!', 'Mawingu ni sawa pia!', 'Njoo chini ya mwavuli!', 'Turuke hadi kwenye nyota!', 'Bisha yetu ya siri!'],
});
/** @type {readonly Weather[]} */
export const WEATHERS = Object.freeze(['sun', 'cloud', 'rain', 'stars']);
export const DOOR_LANGUAGES = Object.freeze(Object.keys(WORDS));
/** @param {string} code */
const said = (code) => WORDS[code.slice(0, 2)] || WORDS.en;
/** What a picture or the door is called. @param {string} code @param {Weather | 'knock'} what */
export const nameOf = (code, what) => said(code)[what === 'knock' ? 4 : WEATHERS.indexOf(what)];
/** What Pip answers. @param {string} code @param {Weather | 'knock'} what */
export const answerTo = (code, what) => said(code)[what === 'knock' ? 9 : 5 + WEATHERS.indexOf(what)];
