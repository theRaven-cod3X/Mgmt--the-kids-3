// Pip's reviewed answers about wallets, staking and voting, for adults who ask on a validator's computer. The owner
// approved the English and Slovak lines on 25 December 2026. They never go into public/pip-chat.js, because children
// ask on the website and never see coins or wallets.
import { clean, closest, words } from '../../public/faq-match.js';

/** The other languages get the English line. @typedef {{ en: string, sk: string, cs: string }} Line */
/** @type {readonly { id: string, question: Line, answer: Line }[]} */
export const CHAIN_FAQ = Object.freeze([
  {
    id: 'wallet-make',
    question: { en: 'How do I make a wallet?', sk: 'Ako si vytvorím peňaženku?', cs: 'Jak si vytvořím peněženku?' },
    answer: {
      en: 'In the Dukát app, open Wallet and make one. You can also use Keplr or the terminal. You see 24 secret words. Write them on paper.',
      sk: 'V aplikácii Dukát otvor Peňaženku a vytvor si ju. Môžeš použiť aj Keplr alebo terminál. Uvidíš 24 tajných slov. Napíš si ich na papier.',
      cs: 'V aplikaci Dukát otevři Peněženku a vytvoř si ji. Můžeš použít i Keplr nebo terminál. Uvidíš 24 tajných slov. Napiš si je na papír.',
    },
  },
  {
    id: 'wallet-words',
    question: { en: 'Who may see my secret words?', sk: 'Kto smie vidieť moje tajné slová?', cs: 'Kdo smí vidět moje tajná slova?' },
    answer: {
      en: 'Nobody. Whoever has the words has the wallet. I never ask for them and neither does anyone from the project. Never type them into a chat.',
      sk: 'Nikto. Kto má slová, má aj peňaženku. Ja sa na ne nikdy nepýtam a nepýta sa ani nikto z projektu. Nikdy ich nepíš do chatu.',
      cs: 'Nikdo. Kdo má slova, má i peněženku. Já se na ně nikdy neptám a neptá se ani nikdo z projektu. Nikdy je nepiš do chatu.',
    },
  },
  {
    id: 'wallet-lost',
    question: { en: 'I lost my secret words. Can you get them back?', sk: 'Stratil som tajné slová. Vieš ich získať späť?', cs: 'Ztratil jsem tajná slova. Umíš je získat zpátky?' },
    answer: {
      en: 'No, nobody can. If the wallet still opens on your computer, make a new one, write down its words and send your coins there.',
      sk: 'Nie, to nedokáže nikto. Ak sa peňaženka na tvojom počítači ešte otvorí, vytvor si novú, zapíš si jej slová a pošli do nej svoje mince.',
      cs: 'Ne, to nedokáže nikdo. Pokud se peněženka na tvém počítači ještě otevře, vytvoř si novou, zapiš si její slova a pošli do ní svoje mince.',
    },
  },
  {
    id: 'coin-worth',
    question: { en: 'What are test dukáty worth?', sk: 'Akú hodnotu majú testovacie dukáty?', cs: 'Jakou hodnotu mají testovací dukáty?' },
    answer: {
      en: 'Nothing. They are for practice, nobody may buy or sell them, and they end with the practice chain.',
      sk: 'Nič. Sú na skúšanie, nikto ich nesmie kupovať ani predávať a skončia spolu so skúšobným reťazcom.',
      cs: 'Žádnou. Jsou na zkoušení, nikdo je nesmí kupovat ani prodávat a skončí spolu se zkušebním řetězcem.',
    },
  },
  {
    id: 'stake-what',
    question: { en: 'What is staking?', sk: 'Čo je staking?', cs: 'Co je staking?' },
    answer: {
      en: 'You lock test dukáty with a validator, a computer that checks the blocks. That helps to secure the chain. The coins stay yours.',
      sk: 'Zamkneš testovacie dukáty u validátora, teda počítača, ktorý kontroluje bloky. Pomáhaš tak chrániť reťazec. Mince zostávajú tvoje.',
      cs: 'Zamkneš testovací dukáty u validátora, tedy počítače, který kontroluje bloky. Pomáháš tak chránit řetězec. Mince zůstávají tvoje.',
    },
  },
  {
    id: 'stake-reward',
    question: { en: 'What do I get for staking?', sk: 'Čo dostanem za staking?', cs: 'Co dostanu za staking?' },
    answer: {
      en: 'Up to 5% a year in test dukáty, less the validator’s share of at most 10% of that. Stake gives you no extra vote.',
      sk: 'Najviac 5 % ročne v testovacích dukátoch, z toho si validátor nechá najviac desatinu. Za vklad nemáš žiadny hlas navyše.',
      cs: 'Nejvýš 5 % ročně v testovacích dukátech, z toho si validátor nechá nejvýš desetinu. Za vklad nemáš žádný hlas navíc.',
    },
  },
  {
    id: 'stake-back',
    question: { en: 'How do I take my stake back?', sk: 'Ako si vezmem vklad späť?', cs: 'Jak si vezmu vklad zpátky?' },
    answer: {
      en: 'Open Staking and take it back. The coins are free after 21 days.',
      sk: 'Otvor Staking a vezmi si vklad späť. Mince budú voľné po 21 dňoch.',
      cs: 'Otevři Staking a vezmi si vklad zpátky. Mince budou volné po 21 dnech.',
    },
  },
  {
    id: 'stake-risk',
    question: { en: 'Can I lose staked coins?', sk: 'Môžem prísť o vložené mince?', cs: 'Můžu přijít o vložené mince?' },
    answer: {
      en: 'Yes, a part. If your validator signs two different blocks at one height, 5% is taken. For each false drawing of new ground after the first, 5% is taken too. Staying away costs nothing.',
      sk: 'Áno, časť. Ak tvoj validátor podpíše dva rôzne bloky v tej istej výške, príde sa o 5 %. Za každý nepravdivý kus novej zeme okrem prvého sa tiež príde o 5 %. Za neprítomnosť sa nestratí nič.',
      cs: 'Ano, o část. Pokud tvůj validátor podepíše dva různé bloky ve stejné výšce, přijde se o 5 %. Za každý nepravdivý kus nové země kromě prvního se také přijde o 5 %. Za nepřítomnost se neztratí nic.',
    },
  },
  {
    id: 'vote-who',
    question: { en: 'Who may vote?', sk: 'Kto smie hlasovať?', cs: 'Kdo smí hlasovat?' },
    answer: {
      en: 'Adult members, one vote each. Coins, stake and NFTs add nothing. A new member’s vote counts after 30 days.',
      sk: 'Dospelí členovia, každý má jeden hlas. Mince, vklad ani NFT nič nepridajú. Hlas nového člena platí po 30 dňoch.',
      cs: 'Dospělí členové, každý má jeden hlas. Mince, vklad ani NFT nic nepřidají. Hlas nového člena platí po 30 dnech.',
    },
  },
  {
    id: 'vote-how',
    question: { en: 'How do I vote?', sk: 'Ako môžem hlasovať?', cs: 'Jak můžu hlasovat?' },
    answer: {
      en: 'Open Assembly, choose a proposal and vote. Your ballot is final and everyone can see it. Elections and recalls are sealed first.',
      sk: 'Otvor Zhromaždenie, vyber návrh a hlasuj. Tvoj hlas je konečný a každý ho vidí. Pri voľbách a odvolaniach je najprv zapečatený.',
      cs: 'Otevři Shromáždění, vyber návrh a hlasuj. Tvůj hlas je konečný a každý ho vidí. Při volbách a odvoláních je nejdřív zapečetěný.',
    },
  },
  {
    id: 'vote-time',
    question: { en: 'How long does a decision take?', sk: 'Ako dlho trvá rozhodnutie?', cs: 'Jak dlouho trvá rozhodnutí?' },
    answer: {
      en: '21 days to talk and 14 to vote. A payment then waits 7 more days. On a quick practice chain each of these days lasts a minute.',
      sk: '21 dní sa diskutuje a 14 dní hlasuje. Platba potom čaká ešte 7 dní. Na rýchlom skúšobnom reťazci trvá každý taký deň minútu.',
      cs: '21 dní se diskutuje a 14 dní hlasuje. Platba pak čeká ještě 7 dní. Na rychlém zkušebním řetězci trvá každý takový den minutu.',
    },
  },
  {
    id: 'vote-cost',
    question: { en: 'Does voting cost anything?', sk: 'Stojí hlasovanie niečo?', cs: 'Stojí hlasování něco?' },
    answer: {
      en: 'No, the treasury pays the fee. If you became a member later, your wallet must have received a coin once.',
      sk: 'Nie, poplatok platí pokladnica. Ak je z teba člen až neskôr, tvoja peňaženka musela aspoň raz dostať mincu.',
      cs: 'Ne, poplatek platí pokladna. Pokud je z tebe člen až později, tvoje peněženka musela aspoň jednou dostat minci.',
    },
  },
]);

/** @type {Map<string, string>} */
const whole = new Map();
for (const { id, question } of CHAIN_FAQ) for (const line of Object.values(question)) whole.set(clean(line), id);
/** @type {[Set<string>, string][]} */
const shapes = [...whole].map(([line, id]) => [words(line), id]);

/** @param {unknown} id */
export const chainTopic = id => CHAIN_FAQ.find(topic => topic.id === id);
/** A whole reviewed question. @param {string} text */
export const chainPrepared = text => chainTopic(whole.get(clean(text)));
/** One that is close enough, by the same rule as in the game (faq-match.js). @param {string} text */
export const chainSimilar = text => chainTopic(closest(text, shapes));
