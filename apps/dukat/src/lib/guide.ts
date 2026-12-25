// What Pip says. He speaks about what is really so, one thing at a time, and he never tells anybody how to vote or that
// something is worth money. He gives no advice about coins and hurries nobody.
import { t } from './tongue.ts';

export type Sees = {
	room: string;
	wallet: boolean;
	chain: boolean;
	running: boolean;
	/** The chain stands still until this node has its new version. */
	waits: boolean;
	answers: boolean;
	signs: boolean;
	late: boolean;
	jailed: boolean;
	noBackup: boolean;
	lowDisk: boolean;
	toVote: number;
	toAnswer: number;
	toOpen: number;
	worlds: number;
	fossils: number;
	kinds: number;
	level: string;
	birthday: boolean;
	christmas: boolean;
	next?: { name: string; how: string };
};
/** "care" is something that needs a hand. It is said first. "id" keeps Pip from saying the same thing twice. */
export type Line = { id: string; text: string; at?: string; go?: string; care?: true };

export function lines(s: Sees): Line[] {
	const all: (Line | false)[] = [
		s.jailed && { id: 'jailed', care: true, text: t('Your light was out for too long, and the chain counts without you now. “My validator” says how to come back.'), at: '/node', go: t('Show me') },
		s.waits && { id: 'waits', care: true, text: t('Your chain has stopped for its new version, as its members decided. Nothing is lost, it only waits.'), at: '/node', go: t('Go there') },
		s.chain && !s.running && !s.waits && { id: 'asleep', care: true, text: t('It is dark in the tower. Your node stands still. Shall we light the lamp?'), at: '/node', go: t('To the tower') },
		s.lowDisk && { id: 'disk', care: true, text: t('It is getting tight on this disk. A chain likes to have 20 GB of room.'), at: '/node?view=cockpit', go: t('Have a look') },
		s.late && !s.waits && { id: 'late', care: true, text: t('No new block for a while. Perhaps another validator sleeps. Then the chain waits, and your coins are safe.'), at: '/network', go: t('Who is there') },
		s.toAnswer > 0 && { id: 'jury' + s.toAnswer, text: t('The lot fell on you: a jury waits for your answer. Take your time to read the case.'), at: '/juries', go: t('To the jury') },
		s.toOpen > 0 && { id: 'unseal' + s.toOpen, text: t('You sealed an answer as a juror, and now it can be opened. While it stays closed it does not count.'), at: '/juries', go: t('To the jury') },
		s.toVote > 0 && { id: 'vote' + s.toVote, text: t('There is something to vote about. Read it, and decide for yourself. I won’t tell you what I think.'), at: '/assembly', go: t('Read it') },
		s.signs && !s.waits && s.noBackup && { id: 'backup', text: t('You have no backup yet. It takes a moment, and then I sleep better.'), at: '/node?view=details', go: t('Make one') },
		s.birthday && { id: 'birthday', text: t('It is my birthday! Thank you for being here. There is no cake in this wallet, I looked.') },
		s.christmas && { id: 'christmas', text: t('Merry Christmas! The lamp in your tower is the best star on this coast.') },
		!s.wallet && { id: 'hello', text: t('Hello, I am Pip. First you need a purse. You write down 24 words, and only you ever see them. Not even I do.') },
		s.wallet && !s.chain && { id: 'nochain', text: t('There is no chain on this computer yet. You can begin one or join a friend’s.'), at: '/node', go: t('Let’s go') },
		s.room === '/life' && { id: 'life', text: t('On the six boards I am on your side, if you want. Against Beep you are on your own!') },
		s.room === '/worlds' && (s.worlds ? { id: 'worlds', text: t('Press “Watch its life” on one of your worlds, and then “Play its tune”. Each one sounds different.') } : { id: 'noworlds', text: t('Your first world begins with a match against me. I play fair, and the chain checks it.') }),
		s.room === '/land' && { id: 'land', text: t('Type your name as a seed. Whoever types the same word gets the same coast.') },
		s.room === '/world' && { id: 'world', text: t('Out there the sea is rising. Take a boat’s eye view first, and remember where the temples are.') },
		s.room === '/network' && { id: 'network', text: t('Send one of the validators to sleep in the picture, and see what happens. It is only a picture.') },
		s.room === '/stake' && { id: 'stake', text: t('These are test coins, so here you can learn what staking does without risking anything.') },
		s.room === '/assembly' && { id: 'assembly', text: t('One person, one vote. It does not matter here how many coins somebody has.') },
		s.room === '/museum' && { id: 'museum', text: s.kinds ? t('Every fossil here was in the fingerprint of a block that your own computer made.') : t('The glass cases are still empty. When your validator makes blocks, I dig in them for you.') },
		s.room === '/node' && s.signs && { id: 'node', text: s.fossils ? t('Your blocks have left {0} kinds of fossils so far. The rare ones take patience.', s.kinds) : t('Every block you make has a fingerprint. I grow it, and see what is left.') },
		s.next !== undefined && { id: 'next-' + s.next.name, text: t('If you like, try “{0}”. {1}', t(s.next.name), t(s.next.how)), at: '/quests', go: t('All quests') },
		{ id: 'level-' + s.level, text: t('You are a {0} at the moment. I think it suits you.', t(s.level)) }
	];
	return all.filter((l): l is Line => Boolean(l));
}
