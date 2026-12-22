// The muses of PIP THE BOT LLM on malign.io: who and what inspires the game, each with a page of their own
// (muse-<key>.html, written by scripts/heroes.mjs) and all of them on muses.html. SAUL, the muse of the music, has his
// shrine on the music page. Why each is a muse comes only from what the project already says about them (the credits,
// the owner's profile, the coin, the books, the Charter) or from the owner's own words (Tayo). Mythic muses get a letter from one myth to another: the
// Raven, the owner's own name, writes to them. A symbol drawn in cells, never a likeness. No DOM here.

import { SAUL } from './heroes.js';

/** @typedef {typeof SAUL & { why: string, whyGrown?: string, letter: string, letterGrown?: string, mythic?: boolean, page?: string, also?: [string, string] }} Muse */

/** @type {readonly Muse[]} */
export const MUSES = Object.freeze([
  { ...SAUL, page: 'music.html',
    why: 'The maker’s favourite Slovak artist, and the muse of the music: the music page is his shrine.',
    letter: 'Every tune here is played for my favourite Slovak artist.' },
  { key: 'conway', icon: '🟩', who: 'John Conway', title: 'Mathematician, who made the Game of Life in 1970', drawn: 'A glider, the little shape that walks',
    why: 'Every board in PIP THE BOT LLM runs on the three rules he wrote: a living square with two or three neighbours stays, an empty square with exactly three comes alive, every other square sleeps. The game, Pip’s garden, the workshop and the music are all his rules at play. The credits name him under the rules of life.',
    letter: 'For John Conway. Thank you for the three rules. Pip plays them every day, and they still surprise him.',
    art: `
................
................
.......llll.....
.......llll.....
.......llll.....
.......llll.....
...........llll.
...........llll.
...........llll.
...........llll.
...llllllllllll.
...llllllllllll.
...llllllllllll.
...llllllllllll.
................
................` },
  { key: 'ghost', icon: '👻', who: 'The Ghost', title: 'A series on Netflix', drawn: 'A friendly ghost',
    why: 'The end credits dedicate the game to the first pilot episode of The Ghost, and they open with a child’s words: “Daddy, I’m not afraid of ghosts anymore. You helped me through that. Thanks a lot.” Pip is a little ghost too, and he is not scary at all.',
    letter: 'For The Ghost, for its first pilot episode. The ghost haunts our Tuesdays now. Please keep the ghost.',
    art: `
................
......wwww......
....wwwwwwww....
...wwwwwwwwww...
...wwwwwwwwww...
..wwwkwwwwkwww..
..wwwkwwwwkwww..
..wwwwwwwwwwww..
..wwwwwkkwwwww..
..wwwwwwwwwwww..
..wwwwwwwwwwww..
..wwwwwwwwwwww..
..wwwwwwwwwwww..
..ww.www.www.w..
..w...w...w.....
................` },
  { key: 'mentalist', icon: '🔮', who: 'The Mentalist', title: 'The last name in the credits', drawn: 'A crystal ball',
    why: 'The end credits close with The Mentalist and one name, Fangoria, just before the family and the end. And the whole game is a prophecy: look closely at what is there, and say what comes next.',
    letter: 'For The Mentalist. Every prophecy in this game is a little of your trade: look closely, and guess what comes next.',
    art: `
................
.....pppppp.....
...ppppppppPp...
..pppppppppPPp..
..ppppppppppPp..
.pppppppppppppp.
.ppppppppppppPp.
.pppppppppppppp.
..pppppppppppp..
..pppppppppppp..
...pppppppppp...
.....pppppp.....
....oooooooo....
...oooooooooo...
..oooooooooooo..
................` },
  { key: 'odin', icon: '🐦‍⬛', who: 'Odin', title: 'The All-Father of the old north', mythic: true, drawn: 'A raven looking up at a star, under the moon',
    why: 'The raven looking for his Odin: that is the maker’s name on GitHub and on X, and the Raven is his picture. In the old stories Odin’s ravens fly out over the world every day and come back to tell him what they saw. This raven flies out over a world of squares.',
    letter: 'All-Father, the Raven greets you. I have flown far over a world of squares that live and die by three rules, and I am still looking for you. When I find you, I will tell you everything I saw: the prophecies, the worlds that woke and slept, the little ghost from Mars who cannot land. Until then I keep flying.',
    art: `
...........y....
..........yyy...
...........y....
....mmmmmmmk....
..mmmmmmmmkkmm..
.mmmmmmmkkkmmmm.
.mmmmmmkkwkmmmm.
mmmmmmmkkkkmmmmm
mmmmmmkkkkkmmmmm
mmmmkkkkkkkkmmmm
mmmkkkkkkkkkmmmm
.mkkkkkkkkkkmmm.
.kkkkkkkkkkmmmm.
kkkmmmmkmkmmmm..
kk...mmkmkmm....
.......k.k......` },
  { key: 'slovacko', icon: '🌷', who: 'Slovácko', title: 'A land of folk ornament in Moravia, on the border with Slovakia', drawn: 'A red tulip rising from a heart',
    whyGrown: 'The dukát’s coin is painted in Slovácko’s manner: a red tulip rising from a heart, green leaves and vines that curl back on themselves, blue rosettes and rows of painted dots.',
    why: 'Slovakia is the game’s soul and Czechia its heart, and Slovácko is where the two meet.',
    letter: 'For Slovácko, for its tulips and its painted walls.',
    letterGrown: 'The game’s coin wears your ornament, so every dukát carries a little of your spring.',
    art: `
................
......r..r......
.....rrrrrr.....
.....rrrrrr.....
......rrrr......
.......ll.......
..ll...ll...ll..
...ll..ll..ll...
....lllllll.....
.......ll.......
...rr..ll..rr...
..rrrr.ll.rrrr..
..rrrrrrrrrrrr..
...rrrrrrrrrr...
.....rrrrrr.....
.......rr.......` },
  { key: 'gaia', icon: '🌍', who: 'Gaia', title: 'Mother Earth of the old Greek stories', mythic: true, also: ['./#adults-earth', 'Gaia, the DAO’s patron of Earth · 18+ via Mars'], drawn: 'Earth, blue and green',
    why: 'Pip flew all the way from Mars to reach Earth, and he cannot land on his own: Earth is where the whole journey goes.',
    whyGrown: 'In the DAO’s Charter she is the patron of the Senate’s seat for Earth, climate and environment.',
    letter: 'Mother Gaia, the Raven brings you a small ghost. He has flown all the way from Mars and hovers just above your fields, and he cannot land without help. Let him down gently when the players have done their part.',
    letterGrown: 'In return the game keeps a seat for you in its Senate, and a fifth of every gift plants trees on you.',
    art: `
................
.....bbbbbb.....
...bbbllbbbbb...
..bbllllbbbbbb..
..bblllllbbbbb..
.bbbllllbbbllbb.
.bbbbllbbbllllb.
.bbbbbbbbllllbb.
.bbbbbbbbbllbbb.
.bblllbbbbbbbbb.
..bllllbbbbbbb..
..bbllllbbbbbb..
...bbllbbbbbb...
.....bbbbbb.....
................
................` },
  { key: 'tayo', icon: '📖', who: 'Tayo', title: 'A childhood friend', drawn: 'An open book',
    why: 'Tayo is my childhood friend, and we lost contact long ago. One of the game’s books carries Tayo’s name, so that the friendship has a place to come back to.',
    letter: 'For Tayo, my childhood friend. We lost touch, but not the memory. A book is waiting with your name on it, and Pip keeps its first page open, in case you ever find your way here.',
    art: `
................
................
................
..wwwwww.wwwwww.
.wwkkkww.wwkkkww
.wwwwwww.wwwwwww
.wwkkkkw.wkkkkww
.wwwwwww.wwwwwww
.wwkkkww.wwkkkww
.wwwwwww.wwwwwww
.wwkkkkw.wkkkkww
.wwwwwwwwwwwwwww
..oooooooooooo..
................
................
................` },
]);
