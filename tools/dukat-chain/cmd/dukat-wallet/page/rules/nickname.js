// Nickname rules, the same in the browser and on the server. They are the first check, and the only one until
// ChatGPT is switched on (OPENAI_API_KEY): then the server also asks ChatGPT, which may suggest a friendlier name.
// A nickname passes when it is friendly, or when it is made-up enough that nobody can read anything rude into it.
import { FIRST, SECOND } from './handle.js';

export const NICKNAME_MAX = 20;
// Printable text only (no control or direction-changing characters), single spaces, at most 20 characters.
/** @param {unknown} text @returns {string} */
export const cleanNickname = (text) => (typeof text === 'string' ? text.normalize('NFC').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, NICKNAME_MAX) : '');

// Tricks people use to hide a word: accents, look-alike digits and symbols, repeated letters, spaces and dots between letters.
/** @type {Record<string, string>} */
const LOOKALIKE = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't', '€': 'e' };
/** @param {string} text */
const fold = (text) => [...text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()].map((c) => LOOKALIKE[c] ?? c).join('');
// Letters of other alphabets that look like Latin ones. "Bеep" with a Cyrillic е reads as Beep, so it is checked as Beep.
/** @type {Record<string, string>} */
const TWIN = { а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l', ү: 'y',
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ϲ: 'c', ϳ: 'j' };
/** @param {string} folded */
const twins = (folded) => [...folded].map((c) => TWIN[c] ?? c).join('');
/** @param {string} s @param {1 | 2} n */
const runsOf = (s, n) => s.replace(n === 1 ? /(.)\1+/gu : /(.)\1{2,}/gu, n === 1 ? '$1' : '$1$1');
/** @param {string} s */
const lettersOnly = (s) => s.replace(/[^\p{L}]/gu, '');
/** @param {string} s */
const wordsOf = (s) => s.split(/[^\p{L}]+/u).filter(Boolean);

// Matched anywhere in the name: they almost never hide inside an innocent word.
const ANYWHERE = `fuck fvck phuck phuk fck motherfuck shit cunt bitch whore slut nigger nigga faggot dildo blowjob handjob cumshot porn pussy penis vagina
  pedophil paedophil retard asshole arsehole bastard wanker twat jizz cocksuck dickhead bollock killyourself tranny wetback raghead
  hitler siegheil whitepower terrorist suicide milf hentai onlyfans orgasm erotic fetish bdsm sperm cocaine fentanyl
  kurva kokot curak hovno prdel mrdka mrdat jebat jebnut zmrd debil kreten pojeb vyjeb srac skurvy buzna
  scheiss arschloch fotze wichser hurensohn schlampe missgeburt judensau
  mierda cabron pendejo gilipollas hijodeputa culero maricon chinga
  putain salope connard connasse encule batard
  cazzo vaffanculo stronzo puttana minchia coglione frocio
  caralho buceta arrombado cuzao
  kurwa chuj jebac jebany pierdol skurwysyn pizda
  blyat blyad pizdec nahui nahuy eblan mudak
  klootzak knulle vittu kyrpa geci picsa bazdmeg baszd cacat
  orospu siktir aminakoy yarrak gotveren sikerim
  kontol memek ngentot bangsat pukimak lancau pantek jancok putangina tangina pakyu kantot
  madarchod bhenchod behenchod chutiya chutia gandu bhosdi harami msenge kumamako
  хуй хуе пизд бляд блят ебат ебан ебал долбоеб уеб мудак пидор пидар шлюх гандон залуп
  πουτανα μαλακισμ
  جنده کسکش شرموط منيوك كسمك מניאק שרמוטה כוסאמק
  傻逼 傻屄 操你 肏 屌 婊子 他妈的 鸡巴 王八蛋 狗娘养 去死
  ちんこ ちんぽ まんこ 死ね くたばれ やりまん 売女 ファック
  씨발 시발 병신 개새끼 좆 지랄 썅
  ควย เย็ด मादरचोद भेनचोद बहनचोद चूतिया चुतिया भोसड गांडू খানকি মাগী চুদ đitme đume`.split(/\s+/).filter(Boolean);
// Matched only as a whole word, because inside other words they are innocent (Sussex, peacock, Scunthorpe, grape).
const WHOLE = `ass fuk sex sexy anal anus tits boobs cock dick cum horny nude nudes xxx nsfw fap orgy clit rape rapist pedo paedo kys
  heroin meth mdma heil nazi kkk fag dyke spic chink kike paki gook pica pice pici kunda hure spast kanake puta puto verga
  merde pute nique figa porra foda viado cipa huy kanker kut hoer tering mongool fitta fitte kuk knull huora paska fasz buzi
  pula muie amk malaka γαμω puki gago puke lund malaya کیر کونی זונה сука đit đeo đu`.split(/\s+/).filter(Boolean);
// Names that would pretend to be the game, its characters or its staff.
const RESERVED = ['beep', 'pip', 'admin', 'administrator', 'moderator', 'mod', 'staff', 'support', 'official', 'system', 'root',
  'violentnight', 'violent night', 'violetnight', 'violet night', 'fangoria', 'rtpp',
  // verdictOn also matches the joined letters of dotted signatures and spaced titles.
  'rptp', 'pipthebotllm', 'silentnightx', 'chatgpt', 'openai', 'gameoflife'];

// Real words and places that happen to contain a root.
const ALLOW = ['scunthorpe', 'penistone', 'matsushita', 'shitake', 'shiitake', 'pussycat', 'pussywillow'];
const ROOTS = ANYWHERE.map(fold), WORDS = WHOLE.map(fold), KEEP = RESERVED.map(fold);
/** @param {string} root */
const plain = (root) => root === runsOf(root, 1); // no double letters: safe to compare with every repeat squeezed out

// Reject obvious contact details before a nickname can reach moderation. Check the original
// input, including full-width punctuation and digits in every script, before truncation.
// A nickname can still resemble a person's name. It always needs an explicit sharing choice.
/** @param {string} text */
function containsContact(text) {
  const plain = text.normalize('NFKC').replace(/[\p{C}\s]/gu, '');
  return /@|:\/\/|www\.|mailto:|tel:|\[at\]|\(at\)/i.test(plain)
    || (plain.match(/\p{Nd}/gu) || []).length >= 7
    || /^(?:[a-f0-9]{16}|0x[a-f0-9]{10,}|(?:cosmos|neutron|osmo)1[a-z0-9]{10,})$/i.test(plain);
}

/** @param {unknown} text @returns {{ ok: boolean, name: string, reason: 'short' | 'reserved' | 'rude' | 'contact' | null }} */
export function checkNickname(text) {
  const name = cleanNickname(text);
  if (!name) return { ok: true, name: '', reason: null };
  if (typeof text === 'string' && containsContact(text)) return { ok: false, name, reason: 'contact' };
  if ((name.match(/[\p{L}\p{N}]/gu) || []).length < 2) return { ok: false, name, reason: 'short' };
  // Checked twice: as written, and with look-alike letters of other alphabets read as the Latin ones they imitate.
  const plainFold = fold(name), twinFold = twins(plainFold);
  /** @type {'reserved' | 'rude' | null} */
  let reason = null;
  for (const version of twinFold === plainFold ? [plainFold] : [plainFold, twinFold]) {
    const found = verdictOn(version, name);
    if (found === 'reserved') { reason = 'reserved'; break; }
    if (found) reason = found;
  }
  return reason ? { ok: false, name, reason } : { ok: true, name, reason: null };
}
// Shared by the preview and the public API. Old or malformed records must pass today's
// rules verbatim. Normalising a stored name here could display an unapproved variant.
/** @param {unknown} value @returns {string | null} */
export function safeNickname(value) {
  if (typeof value !== 'string' || !value || value.length > NICKNAME_MAX) return null;
  const verdict = checkNickname(value);
  return verdict.ok && value === verdict.name ? value : null;
}
/** @param {string} foldedName @param {string} name @returns {'reserved' | 'rude' | null} */
function verdictOn(foldedName, name) {
  const folded = ALLOW.reduce((text, word) => text.split(word).join(' '), foldedName);
  const joined = lettersOnly(folded), forms = [joined, runsOf(joined, 2), runsOf(joined, 1)];
  const words = wordsOf(folded), wordForms = words.flatMap((w) => [w, runsOf(w, 2), runsOf(w, 1)]);
  const squeezedName = lettersOnly(folded.replace(/\d+/g, ''));
  if (KEEP.some((k) => words.join(' ') === k || words.join('') === k.replace(' ', '') || squeezedName === k.replace(' ', '') || words.includes(k))) return 'reserved';
  const rude = ROOTS.some((r) => forms[0].includes(r) || forms[1].includes(r) || (plain(r) && forms[2].includes(r)))
    || WORDS.some((w) => wordForms.slice(0).some((f, i) => (i % 3 === 2 ? plain(w) && f === w : f === w)) || forms[0] === w || forms[1] === w)
    || /1488|14\W?88/.test(name);
  return rude ? 'rude' : null;
}

// A friendly made-up nickname, like the names on the leaderboard: "Brave Owl 42".
/** @returns {string} */
export function suggestNickname() {
  const r = new Uint32Array(3);
  crypto.getRandomValues(r);
  return `${FIRST[r[0] % FIRST.length]} ${SECOND[r[1] % SECOND.length]} ${String(r[2] % 100).padStart(2, '0')}`;
}

// The same rules for a chat message: word by word, so innocent words that merely contain a root are not caught
// ("class hit"), and letters spaced apart ("f u c k") count as one word. "Suicide" is not treated as rude here:
// someone who writes it may need care, and gets it (see the chat).
const TEXT_ROOTS = ROOTS.filter((r) => r !== 'suicide');
/** @param {unknown} text @returns {boolean} */
export function rudeText(text) {
  const folded = ALLOW.reduce((t, word) => t.split(word).join(' '), fold(String(text || '').slice(0, 2000)));
  const words = wordsOf(folded), spaced = /** @type {string[]} */ ([]);
  let run = '';
  for (const w of [...words, '..']) { if (w.length === 1) run += w; else { if (run.length > 2) spaced.push(run); run = ''; } }
  return /1488|14\W?88/.test(String(text)) || [...words, ...spaced].some((w) => {
    const forms = [w, runsOf(w, 2), runsOf(w, 1)];
    return TEXT_ROOTS.some((r) => forms[0].includes(r) || forms[1].includes(r) || (plain(r) && forms[2].includes(r)))
      || WORDS.some((x) => forms[0] === x || forms[1] === x || (plain(x) && forms[2] === x));
  });
}

// Names of worlds only: words for drugs and stripping. They are not rude, so nicknames and questions to Pip may have them,
// but a world with such a name is marked 18+. No native speaker has read the 35 languages yet.
// Matched inside a word, so that compounds and endings count. Left out because they also mean something harmless: Polish
// "droga" (road), Arabic "hashish" (grass), "naked" (a bare hill), and heroin where it is spelled like the heroine of a story.
const ADULT_ROOTS = `cocain kokain kokaiin kokein heroiin cannab kannab canabis marihuan marijuan mariuan hashish haschisch haschich haszysz hasjisj
  maconha knark opium fetamin ketamin pervitin mephedron mefedron narcoti narkoti narkoman drogue drogenb drogenk drogeni kabitoszer uyusturucu
  stripper strippor strippar stripter striptea striptiz sztriptiz sztripper striptis stripteuz striptyz stripclub stripklub strippiklub spogliarell
  кокаин кокаїн марихуан каннабис канабіс гашиш опиум опіум амфетамин амфетамін метамфет наркоти наркоман стриптиз стрипклуб стриптёрш стриппер
  κοκαιν ηρωιν μαριχουαν κανναβ χασις ναρκωτικ στριπτιζ στριπερ
  كوكايين كوكاين هيروين ماريجوانا ماريخوانا مخدرات ستربتيز کوکائین کوکایین کوکاین هروئین هرویین ماریجوانا
  קוקאין הרואין מריחואנה קנאביס חשפני חשפנו סטריפטיז סטריפר
  कोकीन कोकेन हेरोइन मारिजुआना अफीम अफ़ीम गांजा गाँजा स्ट्रिपर কোকেন হেরোইন গাঁজা গাঞ্জা ইয়াবা মারিজুয়ানা মাদকদ্রব্য স্ট্রিপার
  โคเคน เฮโรอีน กัญชา ฝิ่น ยาบ้า ยาเสพติด เปลื้องผ้า ระบำเปลือย นักเต้นเปลือย สตริปคลับ สตริปโชว์
  可卡因 海洛因 大麻 冰毒 鸦片 鴉片 毒品 摇头丸 搖頭丸 脱衣舞 脫衣舞
  コカイン ヘロイン マリファナ 覚醒剤 覚せい剤 麻薬 アヘン ストリップ ストリッパー
  코카인 헤로인 대마초 마리화나 필로폰 마약 아편 스트립쇼 스트립클럽 스트리퍼`;
// Matched as a whole word.
const ADULT_WORDS = `drugs drogen drogy drogova drogovy drogove drogas narkoba dadah huumeet huumeiden lsd ecstasy ganja eroin hasis oppio esrar striptease
  نشہ منشیات کوکین چرس افیون تریاک סמים הסמים חשיש אופיום चरस মাদক আফিম`;
// Matched as written, because their words alone are harmless or the accents matter.
const ADULT_PHRASES = ['heroïne', 'heroinei', 'cha bangi', 'ya bangi', 'la bangi', 'strip club', 'strip show', 'strip tease', 'strip-tease', 'lap dance', 'ma túy', 'ma tuý', 'cần sa', 'thuốc phiện', 'thoát y', 'vũ nữ khỏa thân', 'vũ nữ khoả thân',
  'madawa ya kulevya', 'wacheza uchi', 'penari telanjang', 'penari bogel', 'penari bugil', 'hubad na mananayaw', 'راقصات عاريات', 'راقصة عارية', 'رقاصه لخت', 'رقاصه های لخت', 'رقاصههای لخت', 'ننگی رقاص', 'नंगी नर्तक', 'নগ্ন নর্তক'];
// Unlike fold, this keeps the vowel signs of the Indic and Thai scripts: without them "naked" and "snake" are one word in Hindi.
/** @param {string} text */
const foldName = (text) => [...text.normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7\u064b-\u065f\u0640]|\p{Cf}/gu, '').toLowerCase()].map((c) => LOOKALIKE[c] ?? c).join('').normalize('NFC');
/** @param {string} list */
const folded = (list) => list.split(/\s+/).filter(Boolean).map(foldName);
const ROOTS_18 = folded(ADULT_ROOTS), WORDS_18 = folded(ADULT_WORDS), PHRASES_18 = ADULT_PHRASES.map((p) => p.normalize('NFC'));
const HEROIN = /heroin(?![eai])|героин(?![еиюья]|о[ию])|героін(?![еиіюья]|[оє]ю)/u; // and not the heroine, in folded letters
/** Whether the name of a world should be for adults only. @param {unknown} text @returns {boolean} */
export function adultName(text) {
  const name = String(text || '').slice(0, 200);
  if (rudeText(name)) return true;
  const written = name.normalize('NFC').replace(/\p{Cf}/gu, '').toLowerCase().replace(/\s+/g, ' ');
  if (PHRASES_18.some((p) => written.includes(p))) return true;
  const plainName = foldName(name);
  return [plainName, twins(plainName)].some((version) => {
    const words = version.split(/[^\p{L}\p{M}]+/u).filter(Boolean);
    if (words.length > 3 && words.every((w) => w.length === 1)) words.push(words.join(''));
    return words.some((w) => [w, runsOf(w, 2), runsOf(w, 1)].some((form) => HEROIN.test(form) || WORDS_18.includes(form) || ROOTS_18.some((r) => form.includes(r))));
  });
}

// Words that may mean someone is in danger or thinking of hurting themselves. The chat answers them with care, never a telling-off.
const CARE = /suicid|kill (my ?self|me)|end (my|it all)|self[- ]?harm|hurt (my ?self)|want to die|don'?t want to live|sebevra[žz]|zab[ií]t se|zabi[tť] sa|samovra[žz]|nechci [zž][ií]t|selbstmord|suicidio|suicídio|самоуб|убить себя|samob[oó]j/i;
/** @param {unknown} text @returns {boolean} */
export const needsCare = (text) => CARE.test(String(text || ''));
