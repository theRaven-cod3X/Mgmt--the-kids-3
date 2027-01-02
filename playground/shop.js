// The shop's entrance, with the free books, and the start of the separately hosted adult bookshop.
import { bookInPageLanguage } from './life-toy.js';
import { seasonLine } from './season.js';
import { mountHelp } from './pip-help.js';

/** Every language of the free books, in its own words. @type {Record<string, string>} */
export const TONGUES = { en: 'English', sk: 'Slovenčina', cs: 'Čeština', ru: 'Русский', uk: 'Українська', de: 'Deutsch', es: 'Español', fr: 'Français', it: 'Italiano', pt: 'Português', pl: 'Polski', nl: 'Nederlands', sv: 'Svenska', ro: 'Română', hu: 'Magyar', el: 'Ελληνικά', fi: 'Suomi', lt: 'Lietuvių', tr: 'Türkçe', ar: 'العربية', he: 'עברית', fa: 'فارسی', hi: 'हिन्दी', bn: 'বাংলা', ta: 'தமிழ்', zh: '中文', ja: '日本語', ko: '한국어', vi: 'Tiếng Việt', th: 'ไทย', id: 'Bahasa Indonesia', sw: 'Kiswahili', cat: '🐱 Meow', dog: '🐶 Woof' };
/** The books anyone may download: what each is, its title in each language, and its file's name. `file` is one name for
 * all languages, or one for each. The files and their list are the books page's own (pip-books.html); a test compares them.
 * @type {Record<string, { about: string, file: string | Record<string, string>, titles: Record<string, string> }>} */
export const FREE_BOOKS = {
  dreams: {
    about: 'A bridge to the moon, hops, stomps and one brave little step. Read it on a lap. 50 pages.',
    file: 'Pip-Dreams-3-to-5',
    titles: { en: 'Pip Dreams', sk: 'Pip sníva', cs: 'Pip sní', ru: 'Пип мечтает', uk: 'Піп мріє', de: 'Pip träumt', es: 'Pip sueña', fr: 'Pip rêve', it: 'Pip sogna', pt: 'O Pip sonha', pl: 'Pip marzy', nl: 'Pip droomt', sv: 'Pip drömmer', ro: 'Pip visează', hu: 'Pip álmodik', el: 'Ο Pip ονειρεύεται', fi: 'Pip unelmoi', lt: 'Pipas svajoja', tr: 'Pip Hayal Kuruyor', ar: 'بيب يحلم', he: 'פיפ חולם', fa: 'رؤیاهای پیپ', hi: 'पिप के सपने', bn: 'পিপের স্বপ্ন', ta: 'பிப்பின் கனவுகள்', zh: '皮普有个梦', ja: 'ピップのゆめ', ko: '핍의 꿈', vi: 'Giấc mơ của Pip', th: 'ความฝันของพิป', id: 'Pip Bermimpi', sw: 'Pip Anaota Ndoto', cat: 'Meow Meow', dog: 'Woof Woof' },
  },
  weather: {
    about: 'The weather inside, four ways to cool down, and brave steps. 50 pages.',
    file: 'Pip-and-the-Weather-Inside-6-to-8',
    titles: { en: 'Pip and the Weather Inside', sk: 'Pip a počasie vo vnútri', cs: 'Pip a počasí uvnitř', ru: 'Пип и погода внутри', uk: 'Піп і погода всередині', de: 'Pip und das Wetter im Bauch', es: 'Pip y el tiempo que hace dentro', fr: 'Pip et la météo du dedans', it: 'Pip e il tempo che fa dentro', pt: 'O Pip e o tempo cá dentro', pl: 'Pip i pogoda w środku', nl: 'Pip en het weer vanbinnen', sv: 'Pip och vädret inuti', ro: 'Pip și vremea dinăuntru', hu: 'Pip és a belső időjárás', el: 'Ο Pip και ο καιρός μέσα μας', fi: 'Pip ja sisäinen sää', lt: 'Pipas ir orai viduje', tr: 'Pip ve İçimizdeki Hava', ar: 'بيب والطقس في الداخل', he: 'פיפ ומזג האוויר שבפנים', fa: 'پیپ و هوای دل', hi: 'पिप और मन का मौसम', bn: 'পিপ আর মনের আবহাওয়া', ta: 'பிப்பும் மனதின் வானிலையும்', zh: '皮普和心里的天气', ja: 'ピップと心の天気', ko: '핍과 마음속 날씨', vi: 'Pip và thời tiết trong lòng', th: 'พิปกับอากาศในใจ', id: 'Pip dan Cuaca di Dalam Hati', sw: 'Pip na Hali ya Hewa ya Moyoni', cat: 'Meow meow meow Meow Meow', dog: 'Woof woof woof Woof Woof' },
  },
  map: {
    about: 'A map to write in: dreams, storms, a quiet lake and a ladder for fears. 50 pages.',
    file: 'Pips-Map-of-Brave-9-to-12',
    titles: { en: 'Pip’s Map of Brave', sk: 'Pipova mapa odvahy', cs: 'Pipova mapa odvahy', ru: 'Карта смелости Пипа', uk: 'Мапа сміливості Піпа', de: 'Pips Karte zum Mut', es: 'El mapa valiente de Pip', fr: 'La carte du courage de Pip', it: 'La mappa del coraggio di Pip', pt: 'O mapa da coragem do Pip', pl: 'Mapa odwagi Pipa', nl: 'Pips kaart naar moed', sv: 'Pips karta till modet', ro: 'Harta curajului lui Pip', hu: 'Pip bátorságtérképe', el: 'Ο χάρτης θάρρους του Pip', fi: 'Pipin rohkeuskartta', lt: 'Pipo drąsos žemėlapis', tr: 'Pip’in Cesaret Haritası', ar: 'خريطة بيب للشجاعة', he: 'מפת האומץ של פיפ', fa: 'نقشهٔ شجاعت پیپ', hi: 'पिप का बहादुरी वाला नक्शा', bn: 'পিপের সাহসের মানচিত্র', ta: 'பிப்பின் தைரிய வரைபடம்', zh: '皮普的勇敢地图', ja: 'ピップの勇気の地図', ko: '핍의 용기 지도', vi: 'Bản đồ can đảm của Pip', th: 'แผนที่ความกล้าของพิป', id: 'Peta Keberanian Pip', sw: 'Ramani ya Ujasiri ya Pip', cat: 'Meow Meow meow Meow', dog: 'Woof Woof woof Woof' },
  },
  still: {
    about: 'Dreams, loud emotions, and fears that don’t get to drive. With numbers to call. 50 pages.',
    file: 'Still-Dreaming-13-to-17',
    titles: { en: 'Still Dreaming', sk: 'Stále snívam', cs: 'Pořád sním', ru: 'Всё ещё мечтаю', uk: 'Досі мрію', de: 'Immer noch am Träumen', es: 'Seguimos soñando', fr: 'On rêve encore', it: 'Si sogna ancora', pt: 'Ainda a sonhar', pl: 'Wciąż marzę', nl: 'Nog steeds aan het dromen', sv: 'Drömmer fortfarande', ro: 'Încă visez', hu: 'Még mindig álmodom', el: 'Ακόμα ονειρεύομαι', fi: 'Unelmoin yhä', lt: 'Vis dar svajoju', tr: 'Hâlâ Hayal Kuruyorum', ar: 'ما زلنا نحلم', he: 'עדיין חולמים', fa: 'هنوز رؤیا داریم', hi: 'सपने अब भी', bn: 'স্বপ্ন এখনো', ta: 'இன்னும் கனவு', zh: '梦还在', ja: 'まだ夢の途中', ko: '아직 꿈꾸는 중', vi: 'Vẫn đang mơ', th: 'ยังฝันอยู่', id: 'Masih Bermimpi', sw: 'Bado Naota', cat: 'Meow Meow', dog: 'Woof Woof' },
  },
  ai: {
    about: 'A Christmas picture book: an AI is nothing to be afraid of. 19 pages.',
    file: { en: 'Pip-and-the-Not-So-Scary-AI', sk: 'Pip-a-nie-az-taka-strasidelna-AI', cs: 'Pip-a-ne-tak-strasidelna-AI', ru: 'Pip-i-ne-takoy-uzh-strashny-II', uk: 'Pip-i-ne-takyi-uzhe-i-strashnyi-ShI', de: 'Pip-und-die-gar-nicht-so-gruselige-KI', es: 'Pip-y-la-IA-que-no-da-tanto-miedo', fr: 'Pip-et-l-IA-qui-ne-fait-pas-si-peur', it: 'Pip-e-l-IA-che-non-fa-cosi-paura', pt: 'O-Pip-e-a-IA-que-nao-mete-tanto-medo', pl: 'Pip-i-nie-taka-straszna-AI', nl: 'Pip-en-de-niet-zo-enge-AI', sv: 'Pip-och-den-inte-sa-laskiga-AI-n', ro: 'Pip-si-AI-ul-nu-chiar-asa-de-infricosator', hu: 'Pip-es-a-nem-is-olyan-ijeszto-MI', el: 'O-Pip-kai-i-ochi-kai-toso-tromaktiki-TN', fi: 'Pip-ja-ei-niin-pelottava-tekoaly', lt: 'Pipas-ir-ne-toks-jau-baisus-DI', tr: 'Pip-ve-O-Kadar-da-Korkunc-Olmayan-Yapay-Zeka', ar: 'Pip-wal-Dhaka-al-Istinai-Ghayr-al-Mukhif-Jiddan', he: 'Pip-veHaBina-HaMelachutit-HaLo-Kol-Kach-Mafchida', fa: 'Pip-va-Hush-e-Masnui-ye-Na-Chandan-Tarsnak', hi: 'Pip-aur-AI-jo-Utna-Daravna-Nahin', bn: 'Pip-ar-Toto-Bhoyer-Noy-Emon-AI', ta: 'Pippum-Avvalavu-Bayamillatha-AI-yum', zh: 'Pipu-he-Mei-Name-Kepa-de-Rengong-Zhineng', ja: 'Pippu-to-Sonnani-Kowakunai-AI', ko: 'Pip-gwa-Geureoke-Museopji-Aneun-Ingongjineung', vi: 'Pip-va-AI-khong-dang-so-lam-dau', th: 'Pip-kap-AI-thi-Mai-Na-Klua-Khanat-Nan', id: 'Pip-dan-AI-yang-Tidak-Terlalu-Menakutkan', sw: 'Pip-na-AI-Isiyoogopesha-Sana', cat: 'Pip-and-the-Not-So-Scary-AI', dog: 'Pip-and-the-Not-So-Scary-AI' },
    titles: { en: 'Pip and the Not-So-Scary AI', sk: 'Pip a nie až taká strašidelná AI', cs: 'Pip a ne tak strašidelná AI', ru: 'Пип и не такой уж страшный ИИ', uk: 'Піп і не такий уже й страшний ШІ', de: 'Pip und die gar nicht so gruselige KI', es: 'Pip y la IA que no da tanto miedo', fr: 'Pip et l\'IA qui ne fait pas si peur', it: 'Pip e l\'IA che non fa così paura', pt: 'O Pip e a IA que não mete tanto medo', pl: 'Pip i nie taka straszna AI', nl: 'Pip en de niet-zo-enge AI', sv: 'Pip och den inte så läskiga AI:n', ro: 'Pip și AI-ul nu chiar așa de înfricoșător', hu: 'Pip és a nem is olyan ijesztő MI', el: 'Ο Πιπ και η όχι και τόσο τρομακτική ΤΝ', fi: 'Pip ja ei-niin-pelottava tekoäly', lt: 'Pipas ir ne toks jau baisus DI', tr: 'Pip ve O Kadar da Korkunç Olmayan Yapay Zekâ', ar: 'بيب والذكاء الاصطناعي غير المخيف جدًا', he: 'פיפ והבינה המלאכותית הלא כל כך מפחידה', fa: 'پیپ و هوش مصنوعیِ نه‌چندان ترسناک', hi: 'पिप और एआई, जो उतना डरावना नहीं', bn: 'পিপ আর তত ভয়ের নয় এমন এআই', ta: 'பிப்பும் அவ்வளவு பயமில்லாத ஏஐ-யும்', zh: '皮普和没那么可怕的人工智能', ja: 'ピップと、そんなにこわくないAI', ko: '핍과 그렇게 무섭지 않은 인공지능', vi: 'Pip và AI không đáng sợ lắm đâu', th: 'พิปกับเอไอที่ไม่น่ากลัวขนาดนั้น', id: 'Pip dan AI yang Tidak Terlalu Menakutkan', sw: 'Pip na AI Isiyoogopesha Sana', cat: 'Meow meow meow Meow-Meow-Meow MEOW', dog: 'Woof woof woof Woof-Woof-Woof WOOF' },
  },
  pets: {
    about: 'A joke book to read to your pet in a silly voice. 65 pages.',
    file: { en: 'Pip-for-Cats-and-Dogs', sk: 'Mala-knizka-o-Pipovi-pre-macky-a-psy', cs: 'Mala-knizka-o-Pipovi-pro-kocky-a-psy', ru: 'Malenkaya-knizhka-pro-Pipa-dlya-koshek-i-sobak', uk: 'Malenka-knyzhka-pro-Pipa-dlia-kotiv-i-sobak', de: 'Das-kleine-Buch-von-Pip-fur-Katzen-und-Hunde', es: 'El-pequeno-libro-de-Pip-para-gatos-y-perros', fr: 'Le-petit-livre-de-Pip-pour-les-chats-et-les-chiens', it: 'Il-piccolo-libro-di-Pip-per-gatti-e-cani', pt: 'O-pequeno-livro-do-Pip-para-gatos-e-caes', pl: 'Mala-ksiazeczka-o-Pipie-dla-kotow-i-psow', nl: 'Het-kleine-boek-van-Pip-voor-katten-en-honden', sv: 'Den-lilla-boken-om-Pip-for-katter-och-hundar', ro: 'Carticica-lui-Pip-pentru-pisici-si-caini', hu: 'Pip-kis-konyve-macskaknak-es-kutyaknak', el: 'To-mikro-vivlio-tou-Pip-gia-gates-kai-skylous', fi: 'Pipin-pieni-kirja-kissoille-ja-koirille', lt: 'Mazoji-Pipo-knygele-katems-ir-sunims', tr: 'Kediler-ve-Kopekler-icin-Pipin-Kucuk-Kitabi', ar: 'Kitab-Pip-al-Saghir-lil-Qitat-wal-Kilab', he: 'HaSefer-HaKatan-shel-Pip-leChatulim-uliChlavim', fa: 'Ketab-e-Kuchak-e-Pip-baraye-Gorbeha-va-Sagha', hi: 'Billiyon-aur-Kutton-ke-liye-Pip-ki-Chhoti-Kitab', bn: 'Biral-ar-Kukurer-Jonno-Piper-Chhotto-Boi', ta: 'Poonaigalukkum-Naaigalukkum-Pippin-Kuttip-Puthagam', zh: 'Pipu-de-Xiaoshu-Maogou-Ban', ja: 'Neko-to-Inu-no-tame-no-Pippu-no-Chiisana-Hon', ko: 'Goyangi-wa-Gangaji-reul-wihan-Pip-ui-Jageun-Chaek', vi: 'Cuon-sach-nho-cua-Pip-danh-cho-meo-va-cho', th: 'Nangsue-Lem-Lek-khong-Pip-samrap-Maeo-lae-Ma', id: 'Buku-Kecil-Pip-untuk-Kucing-dan-Anjing', sw: 'Kitabu-Kidogo-cha-Pip-kwa-Paka-na-Mbwa', cat: 'The-Little-Book-of-Pip-for-Cats-and-Dogs', dog: 'The-Little-Book-of-Pip-for-Cats-and-Dogs' },
    titles: { en: 'Pip for Cats and Dogs', sk: 'Malá knižka o Pipovi pre mačky a psy', cs: 'Malá knížka o Pipovi pro kočky a psy', ru: 'Маленькая книжка про Пипа для кошек и собак', uk: 'Маленька книжка про Піпа для котів і собак', de: 'Das kleine Buch von Pip für Katzen und Hunde', es: 'El pequeño libro de Pip para gatos y perros', fr: 'Le petit livre de Pip pour les chats et les chiens', it: 'Il piccolo libro di Pip per gatti e cani', pt: 'O pequeno livro do Pip para gatos e cães', pl: 'Mała książeczka o Pipie dla kotów i psów', nl: 'Het kleine boek van Pip voor katten en honden', sv: 'Den lilla boken om Pip för katter och hundar', ro: 'Cărticica lui Pip pentru pisici și câini', hu: 'Pip kis könyve macskáknak és kutyáknak', el: 'Το μικρό βιβλίο του Πιπ για γάτες και σκύλους', fi: 'Pipin pieni kirja kissoille ja koirille', lt: 'Mažoji Pipo knygelė katėms ir šunims', tr: 'Kediler ve Köpekler için Pip\'in Küçük Kitabı', ar: 'كتاب بيب الصغير للقطط والكلاب', he: 'הספר הקטן של פיפ לחתולים ולכלבים', fa: 'کتاب کوچک پیپ برای گربه‌ها و سگ‌ها', hi: 'बिल्लियों और कुत्तों के लिए पिप की छोटी किताब', bn: 'বিড়াল আর কুকুরের জন্য পিপের ছোট্ট বই', ta: 'பூனைகளுக்கும் நாய்களுக்கும் பிப்பின் குட்டிப் புத்தகம்', zh: '皮普的小书：猫狗版', ja: 'ねこと犬のための ピップの小さな本', ko: '고양이와 강아지를 위한 핍의 작은 책', vi: 'Cuốn sách nhỏ của Pip dành cho mèo và chó', th: 'หนังสือเล่มเล็กของพิป สำหรับแมวและหมา', id: 'Buku Kecil Pip untuk Kucing dan Anjing', sw: 'Kitabu Kidogo cha Pip kwa Paka na Mbwa', cat: 'Meow Meow Meow meow Meow meow Meow meow Meow', dog: 'Woof Woof Woof woof Woof woof Woof woof Woof' },
  },
};

/** Where one edition is kept. The books page on malign.me keeps its addresses, so every older link still works.
 * @param {string} key @param {string} code */
export function bookAddress(key, code) {
  const { file } = FREE_BOOKS[key];
  return `https://malign.me/books/${typeof file === 'string' ? file : file[code]}-${code.toUpperCase()}.pdf`;
}

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
$('season').textContent = seasonLine();
const picker = document.getElementById('free-picker');
if (picker) showFreeBooks(picker);

/** One picker for the free books: a cover, a language, the PDF. Nothing is counted, kept or sent. Without this script each
 * cover leads to its book on the books page. @param {HTMLElement} box */
function showFreeBooks(box) {
  const covers = /** @type {HTMLAnchorElement[]} */ ([...document.querySelectorAll('.free-books a')]);
  const language = /** @type {HTMLSelectElement} */ ($('free-language'));
  const get = /** @type {HTMLAnchorElement} */ ($('free-pdf'));
  const page = document.documentElement.lang;
  const rtl = ['ar', 'he', 'fa'];
  const order = Object.entries(TONGUES).sort(([a, x], [b, y]) => Number(a.length > 2) - Number(b.length > 2) || x.localeCompare(y, 'en'));
  language.replaceChildren(...order.map(([code, name]) => Object.assign(new Option(name, code), { translate: false, lang: code.length > 2 ? 'en' : code })));
  language.value = TONGUES[page] ? page : 'en';
  // The site speaks a few languages that the books do not speak yet.
  $('free-english').hidden = !!TONGUES[page];
  let open = covers[0].dataset.book || '';
  const show = () => {
    const code = language.value;
    for (const a of covers) {
      const key = a.dataset.book || '';
      const title = /** @type {HTMLElement} */ (a.querySelector('b'));
      Object.assign(title, { textContent: FREE_BOOKS[key].titles[code], lang: code.length > 2 ? 'en' : code, dir: rtl.includes(code) ? 'rtl' : 'ltr' });
      if (key === open) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    }
    $('free-about').textContent = FREE_BOOKS[open].about;
    get.href = bookAddress(open, code);
    get.setAttribute('aria-label', 'Get PDF · ' + TONGUES[code]);
  };
  for (const a of covers) a.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    open = a.dataset.book || open;
    show();
    box.scrollIntoView({ block: 'nearest' });
  });
  language.addEventListener('change', () => { $('free-english').hidden = true; show(); });
  show();
  box.hidden = false;
}
// An older Caddy configuration also rewrites both youth shop roots to the entrance.
// Use the idea box on those hosts while the operator installs the new routes.
if (location.hostname === 'shop.malign.me' || location.hostname === 'shop.malign.tech') {
  location.replace('ideas.html');
} else if (document.getElementById('book-list')) {
  // Only the separately served bookshop includes a book list.
  mountHelp({ audience: 'adults' });
  // Once the shelves are filled, the free Little Book wears its cover in the page's language there too.
  addEventListener('DOMContentLoaded', () => {
    for (const book of document.querySelectorAll('.shelf-book:has(.cover-EN), .open-book:has(.cover-EN)')) bookInPageLanguage(book, '.book-name');
  }, { once: true });
} else {
  mountHelp({ audience: 'kids' });
}
