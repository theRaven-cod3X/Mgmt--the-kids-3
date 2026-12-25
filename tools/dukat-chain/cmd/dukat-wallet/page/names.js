// The names and stories of the big world. The chain keeps gods, monsters, animals and labours by their number, and its own
// tables still have the older Greek names. This page puts the Slavic ones in their place, in the same order. Every rule and
// every gift stays as the chain has it. Some of the figures are old, some are late or come from folk tales, and a few
// stories are the game's own (docs/REALM.md, "Names").

/** Pictures keep the names they had first: they are shared with art.js and with the world drawn with Godot. */
export const KIN = ['satyr', 'centaur', 'minotaur', 'cyclops']; // who guards a land, by its level
export const FOES = { satyr: ['Škriatok', 'Škriatkovia'], centaur: ['Polkan', 'Polkans'], minotaur: ['Turoň', 'Turoňs'], cyclops: ['Licho', 'Lichos'], harpy: ['Poludnica', 'Poludnicas'], hoplite: ['sworn guard', 'sworn guards'] };

const TEMPLES = ['Perun', 'the Rodjenice', 'Vodník', 'Živa', 'Mokoš', 'Dažbog', 'Devana', 'Jarovit', 'Lada', 'Svarog', 'Veles', 'Kupala', 'Domovik', 'Leší', 'Bohyňa', 'Morana'];
export const PATRONS = ['Mokoš', 'Devana', 'Veles', 'Živa', 'Bohyňa', 'Vodník', 'Svarog', 'Leší'];
const AGES = ['First hills', 'Wide fields', 'Reeds', 'Islands', 'Great water', 'Last fires'];

const BEASTS = [
  { name: 'Vlkolak', does: 'It is almost as quick as you', myth: 'By day it is a man. The wolf’s skin makes it strong' },
  { name: 'Drak with nine heads', does: 'It is slow and reaches two squares. If you let it rest, its heads grow back', myth: 'In the tales it picks its heads up and puts them on again' },
  { name: 'Boar of Retra', does: 'It charges as fast as you run and takes two hearts. Then it is out of breath', myth: 'It rose out of the lake beside the temple when a war was near' },
  { name: 'Raroh birds', does: 'They see you from far away, and their feathers reach two squares', myth: 'A raroh is a bird of fire. It hatches behind the stove' },
  { name: 'Tur', does: 'It is strong and takes two hearts', myth: 'The wild ox of the old forests. The last one died in 1627' },
  { name: 'Čudo-Judo', does: 'It has three heads and hardly rests between its bites', myth: 'It waits at the burning bridge, where the land of the dead begins' },
];
const ANIMALS = [
  ['Hedgehog', 'It knows the herb that opens every lock'],
  ['Bee', 'Its honey becomes mead, and no feast begins without it'],
  ['Hare', 'It runs before Devana through the woods'],
  ['Otter', 'It swims with the Vodník and tells him the news'],
  ['Goat', 'It dances with the masks at carnival'],
  ['Frog', 'Be polite. It may be an enchanted princess'],
  ['Ant', 'Ants picked up the spilled grain for somebody who had been kind to them'],
  ['Little owl', 'At night people heard it call “poď, poď”: come, come'],
  ['Raven', 'It fetches the water of life'],
];
const LABOURS = [
  ['The skin of the Vlkolak', 'Beat the Vlkolak in its lair and come home', 'Wearer of the wolf’s skin'],
  ['The Drak with nine heads', 'Beat the Drak in its lair and come home', 'Faster than nine heads'],
  ['The deer with golden antlers', 'Lead animals of five kinds home', 'Friend of Devana'],
  ['The Boar of Retra', 'Beat the boar in its lair and come home', 'Boar catcher'],
  ['Ježibaba’s yard', 'Make a building as big as it gets', 'Done before sunset'],
  ['The Raroh birds', 'Beat the birds in their lair and come home', 'Catcher of sparks'],
  ['The Tur', 'Beat the Tur in its lair and come home', 'Tamer of the Tur'],
  ['Ježibaba’s mares', 'Give an animal you won over to somebody else, or conquer a rival’s camp', 'Horse herder'],
  ['The belt of Vlasta', 'Free a land where Lichos live', 'Guest of the women warriors'],
  ['The herd beyond Bujan', 'Reach this planet on your own ship', 'Crosser of the ocean'],
  ['The golden apples of the Firebird', 'Bring in 500 goods with one harvest', 'Gardener of the king'],
  ['Čudo-Judo at the burning bridge', 'Beat the Čudo-Judo in its lair and come home', 'Back over the burning bridge'],
];
const PHALANX = { name: 'Shield wall', does: 'They stand close together, and all fight at once' };

/** What an animal is called now, by the name of its picture. */
export const animalName = (art) => ({ Tortoise: ANIMALS[0][0], Seal: ANIMALS[3][0], Owl: ANIMALS[7][0] })[art] || art;

/** The chain's answer in the clothes of the game. `art` is the picture's name. A table that has grown keeps its new rows as they are. */
export function dress(seen) {
  const each = (all, change) => (all || []).map((one, i) => change(one, i) || one);
  return { ...seen,
    temples: each(seen.temples, (_, i) => TEMPLES[i]), ages: each(seen.ages, (_, i) => AGES[i]),
    species: each(seen.species, (s, i) => ({ ...s, art: s.name, ...(ANIMALS[i] && { name: ANIMALS[i][0], myth: ANIMALS[i][1] }) })),
    patrons: each(seen.patrons, (p, i) => ({ ...p, art: p.god, god: PATRONS[i] || p.god })),
    beasts: each(seen.beasts, (b, i) => ({ ...b, ...BEASTS[i] })),
    labours: each(seen.labours, (l, i) => LABOURS[i] && { ...l, name: LABOURS[i][0], deed: LABOURS[i][1], title: LABOURS[i][2] }),
    formations: each(seen.formations, (f) => f.name === 'Phalanx' && PHALANX) };
}

/** What the chain says in its own words, when it refuses something. */
const WORDS = [[/\bhoplites\b/g, 'sworn guards'], [/\bhoplite\b/g, 'sworn guard'], [/\bharpy\b/g, 'Poludnica'], [/\bharpies\b/g, 'Poludnicas'],
  ...[['Athena', 0], ['Artemis', 1], ['Hermes', 2], ['Demeter', 3], ['Asclepius', 4], ['Poseidon', 5], ['Hephaestus', 6], ['Pan', 7]].map(([old, i]) => [new RegExp(`\\b${old}\\b`, 'g'), PATRONS[i]])];
export const reword = (text) => WORDS.reduce((all, [old, now]) => all.replace(old, now), String(text));
