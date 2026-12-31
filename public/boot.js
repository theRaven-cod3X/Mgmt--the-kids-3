// Refresh after editing these lines in i18n.js with node scripts/boot-copy.mjs.
/** @type {Record<string, [string, string, string]>} */
export const startup = {
  en: ["Pip the Bot is coming.","The game could not open. Check your connection and try again.","Try again"],
  cs: ["Pip the Bot už je na cestě.","Hru se nepodařilo otevřít. Zkontroluj připojení a zkus to znovu.","Zkusit znovu"],
  sk: ["Pip the Bot je už na ceste.","Hru sa nepodarilo otvoriť. Skontroluj pripojenie a skús to znova.","Skúsiť znova"],
  pl: ["Pip the Bot już jest w drodze.","Nie udało się otworzyć gry. Sprawdź połączenie i spróbuj ponownie.","Spróbuj ponownie"],
  uk: ["Pip the Bot уже в дорозі.","Не вдалося відкрити гру. Перевір підключення та спробуй ще раз.","Спробувати ще"],
  ru: ["Pip the Bot уже в пути.","Не удалось открыть игру. Проверь подключение и попробуй ещё раз.","Попробовать ещё раз"],
  de: ["Pip the Bot ist unterwegs.","Das Spiel konnte nicht geöffnet werden. Prüfe deine Verbindung und versuche es noch einmal.","Erneut versuchen"],
  nl: ["Pip the Bot komt eraan.","Het spel kon niet worden geopend. Controleer je verbinding en probeer het opnieuw.","Opnieuw proberen"],
  da: ["Pip the Bot er på vej.","Spillet kunne ikke åbnes. Tjek din forbindelse, og prøv igen.","Prøv igen"],
  sv: ["Pip the Bot är på väg.","Det gick inte att öppna spelet. Kontrollera anslutningen och försök igen.","Försök igen"],
  es: ["Pip the Bot está en camino.","No se pudo abrir el juego. Comprueba tu conexión e inténtalo de nuevo.","Reintentar"],
  fr: ["Pip the Bot arrive.","Impossible d’ouvrir le jeu. Vérifie ta connexion et réessaie.","Réessayer"],
  it: ["Pip the Bot sta arrivando.","Impossibile aprire il gioco. Controlla la connessione e riprova.","Riprova"],
  pt: ["O Pip the Bot está a chegar.","Não foi possível abrir o jogo. Verifica a ligação e tenta de novo.","Tentar de novo"],
  zh: ["Pip the Bot 要来了。","无法打开游戏。请检查网络连接，然后重试。","重试"],
  ja: ["Pip the Bot がやってきます。","ゲームを開けませんでした。接続を確認して、もう一度お試しください。","もう一度試す"],
  ar: ["Pip the Bot في الطريق.","تعذّر فتح اللعبة. تحقّق من الاتصال وحاول مجددًا.","حاول مجددًا"],
  he: ["Pip the Bot בדרך.","לא ניתן לפתוח את המשחק. יש לבדוק את החיבור ולנסות שוב.","לנסות שוב"],
  vi: ["Pip the Bot sắp đến rồi.","Không mở được trò chơi. Hãy kiểm tra kết nối và thử lại.","Thử lại"],
  id: ["Pip the Bot sedang menuju ke sini.","Gim tidak bisa dibuka. Periksa koneksimu dan coba lagi.","Coba lagi"],
  tr: ["Pip the Bot geliyor.","Oyun açılamadı. Bağlantını kontrol edip tekrar dene.","Tekrar dene"],
  el: ["Ο Pip the Bot έρχεται.","Το παιχνίδι δεν άνοιξε. Έλεγξε τη σύνδεσή σου και δοκίμασε ξανά.","Δοκίμασε ξανά"],
  ro: ["Pip the Bot e pe drum.","Jocul nu s-a putut deschide. Verifică legătura la internet și încearcă din nou.","Încearcă din nou"],
  hu: ["Pip the Bot már úton van.","Nem sikerült megnyitni a játékot. Ellenőrizd a kapcsolatot, és próbáld újra.","Újra"],
  fi: ["Pip the Bot on tulossa.","Peliä ei voitu avata. Tarkista yhteys ja yritä uudelleen.","Yritä uudelleen"],
  ko: ["Pip the Bot이 오고 있어요.","게임을 열 수 없습니다. 연결을 확인하고 다시 시도하세요.","다시 시도"],
  hi: ["Pip the Bot आ रहा है।","खेल नहीं खुला। अपना कनेक्शन जाँचें और फिर कोशिश करें।","फिर कोशिश करें"],
  bn: ["Pip the Bot আসছে।","খেলা খোলা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।","আবার চেষ্টা করুন"],
  sw: ["Pip the Bot anakuja.","Mchezo haukufunguka. Angalia muunganisho wako kisha ujaribu tena.","Jaribu tena"],
  no: ["Pip the Bot er på vei.","Kunne ikke åpne spillet. Sjekk tilkoblingen og prøv igjen.","Prøv igjen"],
  tl: ["Paparating na si Pip the Bot.","Hindi mabuksan ang laro. Tingnan ang koneksyon at subukang muli.","Subukang muli"],
  th: ["Pip the Bot กำลังมา","เปิดเกมไม่ได้ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง","ลองอีกครั้ง"],
  fa: ["Pip the Bot در راه است.","بازی باز نشد. اتصالت را بررسی کن و دوباره امتحان کن.","تلاش دوباره"],
  ur: ["Pip the Bot آ رہا ہے۔","کھیل نہیں کھل سکا۔ کنکشن چیک کر کے دوبارہ کوشش کریں۔","دوبارہ کوشش کریں"],
  ms: ["Pip the Bot sedang dalam perjalanan.","Permainan tidak dapat dibuka. Semak sambungan anda dan cuba lagi.","Cuba lagi"],
};

// Match whole language subtags. A locale like ca-ES is never the playful cat voice.
// Keep this independent of the full dictionary so even a failed download has the right retry text.
/** @param {readonly string[] | undefined} languages @param {string} primary */
export function preferredLanguages(languages, primary) {
  /** @type {Set<string>} */
  const found = new Set();
  for (const tag of [...(languages ?? []), primary]) {
    if (!tag) continue;
    try {
      const language = new Intl.Locale(tag).language;
      const code = language === 'fil' ? 'tl' : ['nb', 'nn'].includes(language) ? 'no' : language;
      if (Object.hasOwn(startup, code)) found.add(code);
    } catch { /* Skip malformed language tags and try the next preference. */ }
  }
  return found.size ? [...found] : ['en'];
}

function start() {
  const panel = document.getElementById('boot');
  const message = panel?.querySelector('p'), retry = panel?.querySelector('a');
  if (!panel || !message || !retry) return;
  let code = preferredLanguages(navigator.languages, navigator.language)[0];
  // Only the existing language preference. Never load a player just to open the game.
  if (location.hash !== '#pip') {
    try {
      const language = JSON.parse(localStorage.getItem('gol.lang') || 'null');
      if (typeof language === 'string') code = language;
    } catch { /* storage unavailable */ }
  }
  // An address that starts with a language (/de/) speaks first. An unknown one falls back to English below.
  code = /^\/([a-z]{2})\//.exec(location.pathname)?.[1] ?? code;
  // Bigger and slower keeps the first frame still, just like the rest of the game.
  try { if (localStorage.getItem('gol.slow') === 'true') panel.classList.add('boot-calm'); } catch { /* storage unavailable */ }
  if (!Object.hasOwn(startup, code)) code = 'en';
  panel.lang = code;
  panel.dir = ['ar', 'he', 'fa', 'ur'].includes(code) ? 'rtl' : 'ltr';
  const [loading, failed, again] = startup[code];
  message.textContent = loading;
  retry.textContent = retry.dataset.tip = again;
  retry.addEventListener('click', event => { event.preventDefault(); location.reload(); });
  retry.hidden = true;
  // Offer a way out on a slow connection without pretending a slow download has failed.
  const timeout = setTimeout(() => { retry.hidden = false; }, 10000);
  // Fetch the visitor's language next to the game. app.js waits for it and reports a failure.
  if (code !== 'en') import('./words-' + code + '.js').catch(() => {});
  import('./app.js').then(() => {
    clearTimeout(timeout);
    const focused = document.activeElement === retry;
    const gone = () => {
      panel.remove();
      if (focused && document.getElementById('intro')?.hidden) document.getElementById('view')?.focus();
    };
    // A short fade into the game, unless the visitor asked for less motion.
    if (focused || panel.classList.contains('boot-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return gone();
    panel.classList.add('boot-leaving');
    setTimeout(gone, 340);
  }, () => {
    clearTimeout(timeout);
    message.textContent = failed;
    retry.hidden = false;
  });
}

// ---------- the age hop ----------
// The game is for adults. Once a day its front page asks malign.io which age group this device keeps: the visitor is
// sent to malign.io/age-answer.html and straight back, with the answer after the # (the age group alone, or "none").
// A child's or a teenager's device goes back to Mars before the game loads. The same rule as ageHop in
// crossroads/navigation.js, which test/passport-core.test.js compares with this one. Only on gameoflife.digital itself
// and only online: the desktop app, a local copy and the offline game never hop.
/** @param {{ hash: string, kept: string | null, asked: boolean, here: string }} now
 * @returns {{ keep: string | null, clean: boolean, back: string, go: string }} */
export function ageHop({ hash, kept, asked, here }) {
  const found = /^#pip-age-(kids|teens|youngadults|adults|none)(?:~([\w-]{1,60}))?$/.exec(hash), answer = found?.[1] || '', back = found?.[2] ? '#' + found[2] : '';
  const young = (/** @type {string | null} */ age) => age === 'kids' || age === 'teens';
  if (young(answer)) return { keep: answer, clean: true, back, go: 'https://malign.io/' };
  if (answer) return { keep: young(kept) ? '' : null, clean: true, back, go: '' };
  return { keep: null, clean: false, back: '', go: asked && !young(kept) ? '' : 'https://malign.io/age-answer.html?to=' + encodeURIComponent(here) };
}

/** @returns {Promise<boolean>} whether the visitor is leaving, so the game does not start */
async function hop() {
  if (location.hostname !== 'gameoflife.digital' || location.protocol !== 'https:' || !navigator.onLine || location.hash === '#pip') return false;
  try {
    const today = new Date().toISOString().slice(0, 10);
    // malign.io hears the page alone. What follows it (a private invitation, a shared game) waits in this tab.
    const next = ageHop({ hash: location.hash, kept: localStorage.getItem('pip.age'), asked: localStorage.getItem('pip.asked') === today, here: location.origin + location.pathname });
    if (next.keep) localStorage.setItem('pip.age', next.keep); else if (next.keep === '') localStorage.removeItem('pip.age');
    if (next.clean) {
      const place = sessionStorage.getItem('pip.place') ?? location.search + next.back;
      sessionStorage.removeItem('pip.place');
      history.replaceState(null, '', location.pathname + place);
    } else if (next.go) {
      // "Online" can also mean a network that leads nowhere. Then the saved game plays, and the question waits.
      // no-store passes the service worker by, so only the real server can answer.
      if (!(await fetch('/manifest.webmanifest', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(3000) })).ok) return false;
      sessionStorage.setItem('pip.place', location.search + location.hash);
    }
    localStorage.setItem('pip.asked', today);
    if (next.go) location.replace(next.go);
    return !!next.go;
  } catch { return false; } // no real connection, or a browser that keeps nothing: play without the hop
}

// Bigger and slower moves nothing: a page left in it, or for it, does not melt into the next (lands.css).
if (typeof document !== 'undefined') addEventListener('pageswap', (event) => {
  const next = event.activation?.entry?.url;
  if (document.documentElement.matches('.slow, .calm') || (next && new URL(next).searchParams.get('slow') === '1')) event.viewTransition?.skipTransition();
});
if (typeof document !== 'undefined') hop().then((leaving) => { if (!leaving) start(); });
