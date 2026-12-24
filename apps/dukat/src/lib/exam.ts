// The validator's exam. "right" is the place of the right answer. The words say why.
export type Question = { ask: string; answers: [string, string, string]; right: 0 | 1 | 2; why: string };
export const EXAM: Question[] = [
	{ ask: 'Your laptop breaks. You put a backup of your validator on a second computer, and then the laptop starts again. What now?', answers: ['Good, two are safer than one', 'Stop one of them at once', 'They take turns'], right: 1, why: 'Two computers with one key sign two different blocks sooner or later. This costs 5% of the stake and the licence, for good.' },
	{ ask: 'Four validators weigh the same, and one is away. What does the chain do?', answers: ['It goes on', 'It stands still', 'It begins anew'], right: 0, why: 'Three of four are 75%, and that is more than two thirds.' },
	{ ask: 'Two validators weigh the same, and one is away. What does the chain do?', answers: ['It goes on with half the speed', 'It goes on', 'It stands still'], right: 2, why: 'Half is not more than two thirds. The chain waits, and goes on when the other one is back. Nothing is lost.' },
	{ ask: 'You take back some of your own stake, and 900 DUKT are left. What happens?', answers: ['Your validator is out at once', 'You earn a little less', 'Nothing, 900 is plenty'], right: 0, why: 'An operator needs 1,000 DUKT of their own stake at all times.' },
	{ ask: 'Somebody asks for your 24 words, to “repair your validator”. What do you do?', answers: ['Send them, quickly', 'Send only half of them', 'Give them to nobody'], right: 2, why: 'The words are the wallet. No repair needs them, and this app never asks for them except to bring a wallet back.' }
];
