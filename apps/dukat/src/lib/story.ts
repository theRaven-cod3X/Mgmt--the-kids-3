// The lighthouse keeper: the validator's story. A chapter opens when something really happened, and says what it means.
import type { Facts } from './quests.ts';

export type Chapter = { id: string; name: string; tells: string; means: string; /** What opens it. */ until: string; is: (f: Facts) => boolean };
export const STORY: Chapter[] = [
	{ id: 'coast', name: 'The dark coast', until: 'Run a node on this computer.', is: (f) => f.node,
		tells: 'There is a tower on the cliff, and nobody has climbed it for years. You find the stairs, a chair and a lamp without a flame.',
		means: 'Your node runs. It follows the chain and checks every block for itself.' },
	{ id: 'light', name: 'First light', until: 'Sign blocks as a validator.', is: (f) => f.signs,
		tells: 'You turn the wheel, and the beam goes out over the water. Far away a ship changes its course, and nobody on board knows your name.',
		means: 'Your validator signs. Others can now trust a block because you checked it too.' },
	{ id: 'book', name: 'The logbook', until: 'Write a backup.', is: (f) => Boolean(f.counts.backup),
		tells: 'The keeper before you left a book with a blank last page. You write down the night, copy it, and put the copy in a dry place.',
		means: 'A backup holds the chain and the key that signs. Never let two computers sign with one key.' },
	{ id: 'letters', name: 'Letters at sea', until: 'Send test coins to somebody.', is: (f) => Boolean(f.counts.send) || f.carried > 0,
		tells: 'A boat comes close, and a hand holds up a letter. It goes from light to light along the coast, and every keeper stamps it.',
		means: 'A payment is in a block, and every validator has worked it out again before signing.' },
	{ id: 'nights', name: 'A thousand nights', until: 'Sign on a chain that has 1,000 blocks.', is: (f) => f.signs && f.height >= 1000,
		tells: 'You no longer count the stairs. The lamp hums, the gulls know you, and the sea has worn a new step into the rock.',
		means: 'Every block names the one before it. Whoever wanted to change an old one would have to change all that follow.' },
	{ id: 'storm', name: 'Through the storm', until: 'Miss nothing in a whole window of blocks.', is: (f) => f.clean,
		tells: 'It rained for three days. In the harbour they say that your light never went out, not even for a breath.',
		means: 'You missed no block that counts. A validator that is away too long loses a little of its stake.' },
	{ id: 'tide', name: 'What the tide brings', until: 'Find eight kinds of fossils in your blocks.', is: (f) => f.kinds >= 8,
		tells: 'At low tide there are shapes in the sand below the tower. You carry them up one by one, and the shelf by the window is full.',
		means: 'A block’s fingerprint looks like chance. Yet the same block gives the same shapes on every computer.' },
	{ id: 'second', name: 'A second light', until: 'Sign together with a second validator.', is: (f) => f.signs && f.company >= 2,
		tells: 'One evening there is another beam on the far side of the bay. It blinks twice. You blink back.',
		means: 'Two validators agree on every block. With only two, both have to be awake.' },
	{ id: 'coastline', name: 'The whole coast', until: 'Be one of four validators.', is: (f) => f.signs && f.company >= 4,
		tells: 'There are lights as far as you can see. Tonight one of them is dark, and the ships find their way all the same. For the first time you sleep.',
		means: 'With four equal validators the chain goes on when one is away.' }
];
