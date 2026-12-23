// The page behind an address that leads nowhere: its words in the visitor's language, and the look this site was left
// in. One plain script at the end of the page, so nothing is drawn twice. It only reads what the site's own pages keep on
// this device (language, night or cream, Christmas). It keeps nothing and sends nothing.
(() => {
  /** Title, what happened, the button. Without this script the page says it in English. @type {Record<string, [string, string, string]>} */
  const WORDS = {
    en: ['Page not found', 'Nothing lives at this address. Maybe a letter is wrong, or the page has moved.', 'Go to the home page'],
    de: ['Seite nicht gefunden', 'Unter dieser Adresse lebt nichts. Vielleicht stimmt ein Buchstabe nicht, oder die Seite ist umgezogen.', 'Zur Startseite'],
    nl: ['Pagina niet gevonden', 'Op dit adres leeft niets. Misschien klopt een letter niet, of is de pagina verhuisd.', 'Naar de startpagina'],
    da: ['Siden blev ikke fundet', 'Der lever ikke noget på denne adresse. Måske er et bogstav forkert, eller siden er flyttet.', 'Til forsiden'],
    sv: ['Sidan hittades inte', 'Inget lever på den här adressen. Kanske är en bokstav fel, eller så har sidan flyttat.', 'Till startsidan'],
    no: ['Fant ikke siden', 'Ingenting lever på denne adressen. Kanskje er en bokstav feil, eller siden har flyttet.', 'Til forsiden'],
    cs: ['Stránka nenalezena', 'Na této adrese nic nežije. Možná je v ní překlep, nebo se stránka přestěhovala.', 'Na úvodní stránku'],
    sk: ['Stránka sa nenašla', 'Na tejto adrese nič nežije. Možno je v nej preklep alebo sa stránka presťahovala.', 'Na úvodnú stránku'],
    pl: ['Nie znaleziono strony', 'Pod tym adresem nic nie żyje. Może jest w nim literówka albo strona się przeniosła.', 'Na stronę główną'],
    uk: ['Сторінку не знайдено', 'За цією адресою ніхто не живе. Можливо, у ній помилка або сторінка переїхала.', 'На головну сторінку'],
    ru: ['Страница не найдена', 'По этому адресу никто не живёт. Возможно, в нём опечатка или страница переехала.', 'На главную страницу'],
    es: ['Página no encontrada', 'Nada vive en esta dirección. Quizá hay una letra mal, o la página se ha mudado.', 'Ir a la página de inicio'],
    fr: ['Page introuvable', 'Rien ne vit à cette adresse. Il y a peut-être une lettre fausse, ou la page a déménagé.', 'Aller à la page d’accueil'],
    it: ['Pagina non trovata', 'A questo indirizzo non vive nulla. Forse c’è una lettera sbagliata, o la pagina si è trasferita.', 'Vai alla pagina iniziale'],
    pt: ['Página não encontrada', 'Nada vive neste endereço. Talvez uma letra esteja errada, ou a página tenha mudado de lugar.', 'Ir para a página inicial'],
    ro: ['Pagina nu a fost găsită', 'La această adresă nu trăiește nimic. Poate o literă este greșită sau pagina s-a mutat.', 'La pagina principală'],
    hu: ['Az oldal nem található', 'Ezen a címen nem él semmi. Talán hibás egy betű, vagy az oldal elköltözött.', 'A kezdőlapra'],
    fi: ['Sivua ei löytynyt', 'Tässä osoitteessa ei elä mitään. Ehkä jokin kirjain on väärin tai sivu on muuttanut.', 'Etusivulle'],
    el: ['Η σελίδα δεν βρέθηκε', 'Τίποτα δεν ζει σε αυτή τη διεύθυνση. Ίσως ένα γράμμα είναι λάθος ή η σελίδα μετακόμισε.', 'Στην αρχική σελίδα'],
    tr: ['Sayfa bulunamadı', 'Bu adreste hiçbir şey yaşamıyor. Belki bir harf yanlış ya da sayfa taşındı.', 'Ana sayfaya git'],
    ar: ['الصفحة غير موجودة', 'لا شيء يعيش في هذا العنوان. ربما هناك حرف خاطئ، أو انتقلت الصفحة.', 'إلى الصفحة الرئيسية'],
    he: ['הדף לא נמצא', 'שום דבר לא חי בכתובת הזאת. אולי יש אות שגויה, או שהדף עבר מקום.', 'לדף הבית'],
    fa: ['صفحه پیدا نشد', 'در این نشانی چیزی زندگی نمی‌کند. شاید حرفی اشتباه است یا صفحه جابه‌جا شده.', 'رفتن به صفحهٔ اصلی'],
    ur: ['صفحہ نہیں ملا', 'اس پتے پر کچھ نہیں رہتا۔ شاید کوئی حرف غلط ہے، یا صفحہ کہیں اور چلا گیا ہے۔', 'مرکزی صفحے پر جائیں'],
    hi: ['पेज नहीं मिला', 'इस पते पर कोई नहीं रहता। शायद कोई अक्षर गलत है, या पेज कहीं और चला गया है।', 'मुख्य पेज पर जाएँ'],
    bn: ['পাতাটি পাওয়া যায়নি', 'এই ঠিকানায় কেউ থাকে না। হয়তো কোনো অক্ষর ভুল, অথবা পাতাটি সরে গেছে।', 'মূল পাতায় যান'],
    zh: ['找不到页面', '这个地址没有任何生命。可能有个字母写错了，或者页面搬走了。', '前往首页'],
    ja: ['ページが見つかりません', 'このアドレスには何も住んでいません。文字がまちがっているか、ページが引っ越したのかもしれません。', 'ホームページへ'],
    ko: ['페이지를 찾을 수 없어요', '이 주소에는 아무것도 살지 않아요. 글자가 틀렸거나 페이지가 이사했을지도 몰라요.', '첫 페이지로 가기'],
    vi: ['Không tìm thấy trang', 'Không có gì sống ở địa chỉ này. Có thể sai một chữ cái, hoặc trang đã chuyển đi.', 'Về trang chủ'],
    th: ['ไม่พบหน้านี้', 'ไม่มีอะไรอาศัยอยู่ที่ที่อยู่นี้ อาจมีตัวอักษรผิด หรือหน้านี้ย้ายไปแล้ว', 'ไปหน้าแรก'],
    id: ['Halaman tidak ditemukan', 'Tidak ada yang hidup di alamat ini. Mungkin ada huruf yang salah, atau halamannya sudah pindah.', 'Ke halaman utama'],
    ms: ['Halaman tidak ditemui', 'Tiada apa-apa yang hidup di alamat ini. Mungkin ada huruf yang salah, atau halaman ini sudah berpindah.', 'Ke halaman utama'],
    tl: ['Hindi nahanap ang pahina', 'Walang nakatira sa address na ito. Baka may maling letra, o lumipat na ang pahina.', 'Pumunta sa home page'],
    sw: ['Ukurasa haukupatikana', 'Hakuna kinachoishi kwenye anwani hii. Labda herufi moja si sahihi, au ukurasa umehama.', 'Nenda ukurasa wa mwanzo'],
  };
  const ALIASES = /** @type {Record<string, string>} */ ({ nb: 'no', nn: 'no', fil: 'tl', iw: 'he', in: 'id' });
  const root = document.documentElement, body = document.body, site = body.dataset.site || '';
  const kept = (/** @type {string} */ key) => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
  // The game keeps its choices as JSON, the other sites as plain words.
  const word = (/** @type {string} */ text) => text.replace(/^"|"$/g, '');
  const game = site === 'game', raven = site === 'raven';

  // An address with a language in it (/de/) says it first, then the language chosen on this site, then the browser's.
  const address = /^\/([a-z]{2})(?=\/)/.exec(location.pathname)?.[1] || '';
  const named = Object.hasOwn(WORDS, address) ? address : '';
  const chosen = raven ? '' : word(kept(game ? 'gol.lang' : 'pip.language'));
  const asked = named ? [named] : Object.hasOwn(WORDS, chosen) ? [chosen] : navigator.languages?.length ? navigator.languages : [navigator.language];
  const code = asked.map((tag) => String(tag || '').toLowerCase().split('-')[0]).map((base) => ALIASES[base] || base).find((base) => Object.hasOwn(WORDS, base)) || 'en';
  const [title, says, go] = WORDS[code];
  const put = (/** @type {string} */ selector, /** @type {string} */ text) => { const at = document.querySelector(selector); if (at) at.textContent = text; };
  root.lang = code;
  root.dir = ['ar', 'he', 'fa', 'ur'].includes(code) ? 'rtl' : 'ltr';
  document.title = title;
  put('h1', title); put('.lost-says', says); put('.go-on', go);
  // The way home stays on this site and in the language of the address. Raven's addresses carry no language.
  if (named && !raven) document.querySelector('.go-on')?.setAttribute('href', '/' + named + '/');

  if (kept('gol.slow') === 'true' || new URLSearchParams(location.search).get('slow') === '1') root.classList.add('slow');
  if (raven) return; // night only
  // Christmas comes on by itself from 24 to 31 December and is a night look (christmas.js, shell.js).
  const now = new Date(), [year, state] = kept(game ? 'gol.christmas' : 'pip.christmas').split(':');
  const christmas = year === String(now.getFullYear()) ? state === 'on' : now.getMonth() === 11 && now.getDate() >= 24;
  const theme = word(kept(game ? 'gol.theme' : 'pip.theme'));
  const day = !christmas && (game ? theme ? theme === 'day' : !matchMedia('(prefers-color-scheme: dark)').matches : theme === 'cream');
  if (game) { root.dataset.theme = day ? 'day' : 'night'; root.toggleAttribute('data-xmas', christmas); }
  else { body.classList.toggle('vn-night', !day); body.classList.toggle('vn-cream', day); body.classList.toggle('vn-xmas', christmas); }
  if (christmas) {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet'; sheet.href = '/christmas.css';
    document.head.append(sheet);
  }
})();
