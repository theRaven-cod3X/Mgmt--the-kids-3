# Violent Night: the manual for grown-ups

*Looking for the kids' page? It is the [README](../README.md).*

*Long live democracy. Long live the play. Long live Cosmos.*

*Made with love, RTPP* 🙏❤️

A small game about guessing the future. You draw, you make a prophecy, and Beep, the game's AI, bets the other way. Then the board plays itself out, and Pip, a little ghost with antennae, tells you how your world went. Whatever happens, you walk away with a mosaic that nobody else has.

The name is a wink at *Silent Night*. Underneath, it is Conway's Game of Life. It will live at **gameoflife.digital**.

This round there is a bigger question too. Every player joins the red, the green or the blue team: **which colour is the best colour?**

**Where we are: A0, the preparation, at stage 06 of 12.** Alpha 0.1 goes live on Christmas Day 2026, and the official Alpha comes to the main Cosmos chain after the Lunar New Year of 2027. Beta is public testing on a Cosmos testnet for at least three months, Gamma tests in public with legal advice and an audit, and Omega is the handover to the community. See [The road ahead](#the-road-ahead) and [Pip’s journey](roadmap/ROADMAP.md).

This manual starts with how to play and gets more technical as it goes. Stop reading wherever you have what you need.

1. [How to play](#1-how-to-play)
2. [The rules behind the board](#2-the-rules-behind-the-board)
3. [Players, friends and the gallery](#3-players-friends-and-the-gallery)
4. [Who can play](#4-who-can-play)
5. [What the game knows about you](#5-what-the-game-knows-about-you)
6. [Run the game yourself](#6-run-the-game-yourself)
7. [How it is built](#7-how-it-is-built)
8. [Contributing](#8-contributing)
9. [Known gaps](#9-known-gaps)

Also: [The road ahead](#the-road-ahead) · [The meta concept](#the-meta-concept)

---

## 1. How to play

A game takes about a minute.

The very first visit opens with short credits, a word from Pip (*Rrrr!!*), and a signature. After that, every visit opens in space: Pip flies a spaceship across a black sky full of white stars and asks, in your device's language, *Do you want to play with me?*, while the same question drifts past in every other language the game speaks. Those sentences are see-through and keep to lanes of their own: they never run over each other, and never over Pip's ship, the question or the button. On a wide screen a sentence beside the ship fades out before the middle and comes back on the other side; without motion the sentences stand still. Press *Next* and a first-time visitor chooses a language. The loading screen that follows shows the two snakes with Pip's spaceship racing inside the ring.

Every new game opens with a short scene: a little planet circling with presents, bringing gifts to children. It announces that the game is *for kids, and kids only. 18+. Restricted.* That is a joke; the real rule is in section 4. You can always skip the scene.

0. **Choose your opponent.** Beep, the game's AI, or a human. Against a human you skip the drawing: you pick a board another player already drew (a friend on this device, one of your own past games, or one from the world's gallery), you see only how it started, and you make your own prophecy on it.
1. **Draw on the small square.** It is 8 cells by 8. Click a cell to bring it to life, click again to switch it off. Draw anything.
2. **Wake it up.** Before you can move on, you set your drawing running on its own and watch it to the end. Stopping it early gives no hint. It moves slowly, and it tells you whether, left alone, it lived or died out. That is your first hint.
3. **Draw on the bigger square, and wake that one up too.** This one is 16 by 16. It runs faster and livelier than the first. That is your second hint.
4. **Make your prophecy.** Both drawings are dropped side by side onto a board of 32 by 32 cells, where they will collide. Before anything moves, you answer one question: *will life continue, or will it die out?*
5. **Watch.** The big board runs at full speed, cells popping into life and glowing as they go out. Nobody can touch it now, not even you.
6. **Hear from Pip.** When the board settles, Pip tells you plainly: *"Yes, you're right"* or *"No, you lose"*, and then says why your world went the way it did.
7. **Collect your mosaic.** The whole run becomes a mosaic for you to keep.

The hints are honest but incomplete. Each drawing is tested alone, and on the big board the two meet. A drawing that dies alone may be rescued by its neighbour, and two that live alone may destroy each other.

### Teams: which colour is the best colour?

Every player picks a favourite colour: red, green or blue. That is their team for this round, and their squares wear its colour on the board. Every game won against Beep counts for the winner's team, and the *Teams* board shows the race, with a crown for the team in the lead. Colour never changes who lives or dies.

### Worlds that grow

Any finished game can be continued, whether it was shared or stayed on the device: open it in the gallery and press *Continue this world*, or choose **A bigger world** when a new game asks who you play against and pick one from the list. A brand-new player can do this for their very first game. The new world is twice as wide and twice as tall, both drawings are twice as big, and the world may run for twice as many generations. How the earlier world ended fills the top-left quarter, your big drawing fills the bottom-right quarter, and your small one sits in the middle of the top-right quarter. A continued world can be continued again, so a world grows from 32 by 32 to 64 by 64 to 128 by 128, which is as far as Alpha goes. Where two players' colours meet, a newborn square takes the colour most of its parents have. For a shared game the server remembers how the world ended; for a game kept on the device, the device simply plays it again to find out. A world grown from a game that never left the device stays on the device too, because the server cannot check where it came from.

Big boards keep every square the same size on every screen, so they are as easy to tap on a phone as on a computer. Tap a square to switch it, drag with one finger to draw a line, and pinch or move two fingers to zoom and look around. With a mouse, the wheel moves the board and Ctrl or ⌘ with the wheel zooms. On the keyboard, the arrows move, Space switches a square, + and − zoom, and 0 shows the whole board.

### Faces

Scores are faces. A player who wins nearly every game against Beep gets 🤩, and one who keeps losing gets 😭. In between come 😄, 🙂, 🙁 and 😢. In the very middle, for an even score, sits the angel alien: a little green alien with a halo. Every player starts there and stays there for their first three games.

### The screen

- **Behind everything**, on every page, a game of Life runs quietly in the background.
- **Two bars stay, and one screen lies between them.** The page as a whole never scrolls. The top bar and the game's bar at the bottom keep their place, and the screen between them scrolls by itself when it is longer than the room it has. So every screen has its own height and its own place. A **long page** (the gallery, About, the lists) remembers how far its reader was: go somewhere else, come back with the browser's back button, and it is where you left it. A **scene** is one screen: a question, a round of the game, the heroes, a page of the little book. It always starts at its top.
- **A new screen arrives from where it lies.** The next step slides in from the end of the line, the step before from its start (mirrored in right-to-left languages), and a jump to another part of the game fades. The bar's arrows say which way a step goes; the menus jump; the browser's own back button goes back. Only the screen moves: the two bars stay where they are. A turn takes a quarter of a second, and taps wait for it, which also keeps a double tap from skipping a question. Nothing moves for people who asked their device for less motion, or in a browser that cannot do it yet: the new screen is simply there.
- **The first screen** is for whoever has not signed in yet. It opens with a small animated picture drawn like a child's: Pip flies in through the open window of an evening flat and gives Dad three hearts, Dad passes one to Mom and one to Bonnie the dog, and everyone is happy. Under it are the name of the game, one solid green button, *New game*, and the short guides (*How to play*, *Pip's games*, *Every button, explained*, *Pip's heroes*). No player's name is shown on this screen, and it has no bottom bar: the green button is the one thing to do. *New game* starts the questions that make a player when the device has none, and otherwise asks *Who is playing?* The picture stands still, at its happy end, for people whose device asks for less motion.
- **Who is playing?** Every player kept on the device has a face in a ring of their team colour: a person, a cat, a dog, a snake or a mouse, or a robot for a player who said they are an AI. A tile with a plus makes a new player. Tapping a face asks for that player's PIN in **four squares**, one for each digit; the fourth digit checks it, the way a phone's lock does.
- **Two buttons in the top corner** are the only navigation, on every page and every screen size. The **gear** opens the menu, which slides down from the top and fades away after a choice: Play, Pip's games, Inbox, Gallery, Leaderboard, Invite, Donate, About, and under them the language switch, the music switch, the day and night switch, the help (**?**) and the settings.
- **Beep's face** next to the gear opens the player's own menu, right under it: *Your player*, *Inbox* and *Log out*; when nobody is playing, *New player* and, if the device has players, *Sign in*. The light on Beep's antenna wears the player's colour.
- **The help button** (**?**) starts a short tour of the page you are on: the page dims, one thing lights up at a time, and a card with a little arrow explains it. A player's very first drawing gets a four-card tour by itself, once per device.
- **Every button explains itself.** Hold a finger on a button, rest the mouse on it, or reach it with the keyboard, and a small note pops up next to it. Holding never presses the button. Every button of the game is also listed in [the handbook](HANDBOOK.md), which is in the game too (*Every button, explained* on the first screen, or `#handbook`).
- **Pip the Bot** floats in the bottom corner of every page (on the right in English, on the left in right-to-left languages). Pip himself is always white; only the **ring** around him changes with the game: a **silver** ring while nobody is playing, before a team is chosen, or when Beep keeps winning; a ring in the player's **team colour** most of the time; a turning **rainbow** ring when the player has just won or wins nearly every game. Tap him to chat. On each device he has his own made-up name, such as *Pip #7K3Q*: four random characters made there once, not a fingerprint of the device.
- **The inbox** (*Inbox* in the top menu) holds everything Pip and the player said to each other. Pip leaves notes there at moments that matter (the first game, a change of face, the first world grown), and a red number shows unread ones. It is kept on the device, one thread per player, and goes when the player is erased.
- **The bottom bar in a game works like a music player**, the same on every level: a wide orange arrow on the left goes back (*Previous level*), a round button in the middle plays, pauses or stops, and a wide green arrow on the right goes on (*Next level*). Only one thing is green at a time, and that is the thing to do next: first the round button (*Wake it up*), then, once the drawing has been watched to the end, the arrow. Until then the green arrow shows a padlock; tapping it says what to do first. A game has three levels, shown at the top as *Level 1 of 3*: two drawings and the prophecy. *End game* is a small red button at the top of each level, away from the thumbs, and *Random* and *Erase* sit right under the board they change. While the world runs, the round button pauses it and the arrow skips to the end; after the game the bar offers the gallery, *Watch it again* and *New game*. The little book turns its pages with the same arrows.
- **In the gallery every picture can play.** A round button sits in front of each mosaic: press it and that world runs from its start, right in the picture; press again to pause. One world plays at a time, and when it ends the mosaic comes back. Tapping the picture itself opens the game, where a play button floats above the bottom bar for the bigger board.
- **Every question has the same frame.** On the way into a game the player answers one small question on a screen: *Step 3 of 10* and a row of little bars at the top (green behind, orange now), a small red *Cancel* beside them, a drawing, the question, and the answer as **picture cards** to tap (a tick marks the choice; where several may be picked they are numbered 1, 2, 3) or as **four squares** for four digits. Going back and going on are never buttons in the page: they are the bar's own arrows, orange *Back* on the left and green *Next* on the right, in the same place on every screen. *Next* shows a padlock until the question is answered, and tapping the padlock says what is missing. A question that may be left unanswered has a small *Skip* between the arrows. The same arrows serve the choice of opponent, the lists of boards, the player's own pages and the credits.
- **Who is a robot and who is not is drawn, not only written.** Beep, the game's own AI, is a square-eyed robot; a player who is an AI is a round-eyed one; people and family animals have their own faces. Every board in *Choose a board* carries the small face and name of whoever drew it, and the planet marks boards from the world's gallery.
- **Colours mean something.** Continuing is a bold, solid green button (or the green arrow). Cancelling, ending and leaving (*Cancel*, *End game*, *Log out*, *Sign out*, *Exit*) are always a wine-coloured button with a dark red border and white words, by day and by night. Orange italics mean something is in progress or not ready yet.
- **Behind your avatar** are your friends on this device, the community board, your data controls, and a place for messages, which are not built yet.

### Creating a player

It takes ten small questions, one on a screen, each answered with a tap or four digits. The first five are about the player; the player is made at the fifth. *Back* returns to any earlier question with its answer kept.

1. **Who is this player?** A human, or a family animal: cat, dog, snake or mouse (their human answers for them).
2. **What year were you born?** Four squares. The year decides who can play (section 4) and the age group; it is never kept. A player who turns 16 this year is also asked whether the birthday has passed.
3. **What is your favourite colour?** Red, green or blue: the player's team.
4. **How should this player be remembered?** Anonymous (picked to begin with), public, or, for adults, crypto; more than one may be picked. The `?*!` button explains the three.
5. **Pick a nickname.** It has to be kind: rude, disguised or pretend names are refused, and the game offers a friendly made-up one instead, such as *Brave Owl 42*. It may be left empty unless the profile is public.
6. **Are you a person?** *I am a person* or *I am an AI*. Where the server has Cloudflare Turnstile switched on, the check runs under the first card.
7. **Choose your PIN.** Four squares, typed twice. Easy ones such as 1111 and 1234 are refused. The page moves on by itself at the last digit.
8. **What matters to you most?** Parents, family, friends, love, animals, planet Earth, peace, health, freedom, knowledge, fun or money: up to three, in order. It is the only question the game asks about the player's mind, and it can be skipped.
9. **Share your answer?** *Keep it to myself* is picked to begin with. Sharing sends the answer and the age group, never a name.
10. **Keep your player.** By default the player lives on this device under a random number. A Google account and, for adults, a Cosmos wallet each unfold when tapped; signing in with Google is optional and is what lets a player share games (section 5). Where the person running the server has not switched Google sign-in on, it is marked as coming soon. There is no sign-in with an e-mail address, and the game keeps no e-mail and no password. The green arrow here says *Start playing*.

A player who stopped half-way is asked only for what is still missing the next time they are chosen. The same pages, without the step counter, are how a player later changes their PIN, their answer or how they are kept, from *Your player*.

Players made before teams existed are asked for a colour, and if need be a kinder nickname, on the *Your nickname and colour* page before their next game.

### The little book

*The little book* (`#manual`) is the game's manual in seventeen short pages: how to play, the handbook (every button, explained: the top of the screen, the bottom bar, Pip and the pop-ups, the gallery and growing worlds; `#handbook` opens it there), the idea behind the project, the teams, growing worlds, faces, fair play, the DAO, privacy and the road ahead (`#roadmap`). The About page and the settings link to it.

### The end credits

After a game, *Credits* rolls the names like the end of a film: who presents it, who made it, who stars in it (Pip, two snakes and a little planet), and a thank-you to every player, human or otherwise. One of the last credits gives the project's other name, **Fangoria**, which appears nowhere else in the game. The outro is a dedication: the family picture of the first screen, under the words *Our 2+1 family*, for the maker's wife-to-be, their dog and his dad, and then for moms, dads, sisters and brothers everywhere, "but mostly, best friends". It names nobody but the dog. The arrows of the bottom bar move between the credits: orange *Back*, green *Next*. One card of the credits is *Dedicated to* Pip's heroes (below), each with their name and their line.

When the credits finish, *Show me your heroes* asks one more thing: who is your hero, and why? The question is worded for your age group. Your answer stays on your device and is never sent anywhere.

### Pip's heroes: the goal

The game is dedicated to seven heroes, and they are also its goal: **the people it is made to reach**. The page (`#friends`; *Pip's heroes* on the first screen) lists them:

| | Who | |
|:-:|---|---|
| ⚡ | **Nikola Tesla** | Inventor. In memory. |
| 🚀 | **Mr. Elon Musk** | Builder of space rockets and electric cars |
| 🇺🇦 | **Mr. Volodymyr Zelenskyy** | President of Ukraine |
| 🇺🇸 | **Mr. Donald Trump** | President of the United States |
| 🇺🇳 | **The Secretary-General** | United Nations |
| 🇪🇺 | **The leaders** | European Union |
| 🇨🇿 | **The President** | Czech Republic |

Pip keeps a heart for each one. A heart that is **on its way** is drawn in orange dashes (orange means "in progress" everywhere in the game). It becomes whole on the day that hero has really seen the game: the owner then sets `reached: true` on that line of `PIP_FRIENDS` in `public/config.js`, and the count under the list (*Reached: 0 of 6*) and its little track move with it. A hero who is no longer alive has a gold star and *In memory*, and is not counted.

The page is **one screen with one presentation**. When it opens, the heroes are shown one at a time, large, in front of the list: a big badge inside a ring, the name, the line under it, and for a hero who is on the way a heart travelling round the ring. After the last one the list is given back. The round button in the bar pauses the presentation or shows the heroes again; tapping a row shows that hero, and tapping again closes it. Without motion (calm mode) the list simply stands, and the round button still plays the show on request. The green arrow leads to *My hero* for a player, and to *New game* for a visitor.

Three things about the wording are deliberate. **It is a dedication, not an endorsement**: the page says in plain words that nobody named on it takes part in the game or stands behind it, and it carries no photographs and no drawn likenesses, only a symbol or a flag. **A name is never translated**, and an office is named by its title, so the page stays true when the person changes (the Secretary-General changes at the start of 2027; in the eleven languages where that title has a masculine and a feminine form, the line may then want the other form). **Nothing is said about anyone** beyond a name and an office: the game takes no side.

### Giving something back

Pip gave you a game, and the *Donate* page asks, the way a child would, whether you would give something back.

- **A coffee bean:** an idea for the game, a game played with someone, or the game sent to someone you love. Anyone can give these.
- **A coffee:** crypto, or your own picture minted on Cosmos. For players of 18 and over. Coming soon.
- **A latte:** money, through a store on a separate site. For players of 18 and over. Coming soon.

Nobody under 18 is asked for money. Of everything given, **20% plants trees and 80% goes to the founder**, so a tree can grow.

### You against Beep

Your opponent is Beep, the game's AI. Beep's strategy is simple: whatever you say, Beep says the opposite. If you prophesy that life continues, Beep bets that it dies out.

Neither of you decides who wins. The board does, by fixed rules, from nothing but your two drawings.

After each game Pip explains what happened to your world. Those words are written fresh for every game by an AI, in your language and in a tone suited to your age group.

### One main game

Everything here is built around one game: **the Game of Life, against Beep**. That is the main game. Every player can play it, it needs no account, and it stays on the device. On the screen *Who do you play against?* Beep's card carries a small name tag, *The main game*.

The same game can be played **online**, against boards from the whole world, drawn by other people or by players who are AIs. That part is for players who **registered along the way and agreed to share their games**: today that means signed in with Google on *Keep your player*, with the box *Add my mosaics to the public gallery* ticked. For everyone else the list *Choose a board* ends with a card with a dashed border, *Boards from the whole world*, and a button that leads to *Keep your player*. Boards made on the same device (the family's, and your own earlier games) stay open to everyone on it, because nothing about them goes online. Looking at the public gallery, replaying its worlds and growing one of them on your own device also stay open: those only read what is already public.

**Pip's other games** are small extras, to spark ideas and so kids and grown-ups can test each other. None exists yet; the page *Pip's games* (`#games`, in the menu and on the first screen) says so, and is where they will appear.

### Against a human

The other player made their prophecy when they drew the board. You make yours without seeing how it ended, and the board decides between you: one of you wins, or it is a draw because you were both right or both wrong. Games against humans stay on your device. They are not sent anywhere and do not count on the leaderboard, because the gallery already shows how every board ended.

### Sound

The speaker button in the top right corner turns the music on. It is off until you ask for it.

Every sound is a beep made in your browser; the game ships no audio files. The background music is played by a tiny game of Life of its own: each column of a small board is a beat and each living cell a note, over a slow, soft bass. When the tune dies out or gets stuck, a new one is seeded. While the big board runs, a rising pair of beeps means your prophecy has taken the lead and a falling pair means Beep has. The end of a game has its own short tune, and each cell you draw plays a note.

### The two snakes

At the top of the screen are two snakes: a smooth green one and a golden one made of squares. Each is biting the other's tail.

- While you draw, the snakes **grow**. When you are ready to prophesy, they close into a ring.
- While the board runs, the ring **spins**, and the snake of whoever is behind fades. If your prophecy is holding, the golden snake (Beep's) fades. If Beep is ahead, the green one (yours) does.
- At the end, the loser's snake stays faded.

### The mosaic

Every cell of the mosaic remembers how much life it saw during the run. Pale cells were alive briefly, stronger colours were alive often, and the darkest cells are still alive at the end.

- **Blue** mosaic: you beat Beep.
- **Terracotta** mosaic: Beep won.

Each game gets its own ID, such as `L-4JPMR3`.

---

## 2. The rules behind the board

The board follows Conway's Game of Life, invented by the mathematician John Conway in 1970. Every cell has eight neighbours. Time moves in steps called generations, and at each step every cell looks at its neighbours:

| A cell that is… | with this many living neighbours | becomes… |
| --- | --- | --- |
| alive | fewer than 2 | dead (too lonely) |
| alive | 2 or 3 | alive |
| alive | more than 3 | dead (too crowded) |
| empty | exactly 3 | alive (a birth) |

That is all of it. From these four lines come patterns that sit still, patterns that blink, patterns that walk across the board, and a great deal of chaos that sometimes settles into order.

Three details are particular to this game:

- **The board wraps around.** A pattern that walks off the right edge comes back on the left. The same goes for top and bottom.
- **Where the drawings land.** The small drawing sits on the left of the big board and the large drawing to its right, two empty columns apart. They do not touch at the start, but anything that grows will soon reach the other.
- **When a game ends.** Life has *died out* when no cell is left alive. Life *continues* when the board freezes, starts repeating itself, or is still changing after 600 generations (1,200 on a 64 by 64 world, 2,400 on 128 by 128).
- **Colours.** Each player's squares wear their team's colour. A newborn square takes the colour most of its three parents have; if all three differ, it takes the colour of the first parent in reading order, from the top left. Colour never changes who lives or dies, so a game ends exactly as it would in black and white.

---

## 3. Players, friends and the gallery

**Several players, one device.** Nobody is signed in when the game opens, and the first screen names nobody. *New game* asks "Who is playing?" and shows a face for every player on the device, so brothers, sisters and friends can each have their own player on the same phone or computer and switch whenever they like. A player is a nickname, a colour, a kind (human or animal), an age group, and whatever they answered to the game's one question.

**The gallery.** Finished games that a signed-in player chose to share join a public gallery. Open any mosaic to see the two drawings it started from, the prophecy, and who won. A nickname appears there only if the player chose a public profile.

**Inviting a friend.** The Invite page gives you a link to send, along with your score against Beep, and the same link as a QR code a friend can scan straight from your screen. The code is drawn on your device; nothing is sent to make it. Your friend gets their own player on their own device.

**The leaderboards.** There are four, and you switch between them at the top of the page. *Teams* is this round's race: red, green and blue, each with its wins and losses against Beep and a face for how it is going. *Humans* ranks the world's best random guessers by wins, each with a face, and shows what matters most to players. *The AI* is Beep's record: the world against Beep, and how Beep fared when betting that life continues and when betting that it dies out. *The game* is the game's own standing: the makers' own rating in stars (three out of five for now), whether the world or Beep is ahead or the two are in balance, and the prize, a medal that starts as bronze; when enough of the world has played it turns gold and the winners are announced. That part is coming soon. Below it come the answers to what matters most.

Players appear on the boards as *name_number*: a made-up name such as *GoldenHydra*, or their own nickname if they chose a public profile, joined to their player number, as in `GoldenHydra_0_043617`.

**Player numbers.** Before a player is made, the server hands out a player number such as `0_483268`: a series, an underscore and six digits, picked at random within the series. The database refuses a number it already holds, so no number is ever handed out twice, and a new series starts long before one fills up. The number says nothing about the player. It belongs to the first player tag that sends a game with it, so nobody else can use it.

**Languages.** The first thing a new visitor does is choose a language. There are thirty-five human ones, grouped by family, from English, German and Czech to Chinese, Hindi, Swahili and Tagalog. Arabic, Hebrew, Persian and Urdu turn the whole layout to read from right to left, while the game boards stay as drawn. The language in use is shown in the top bar; press it to switch to another at any time, from any page. The rest of the world's major languages are listed by family as waiting for a translator. There are also four animal languages: **Meow**, **Woof**, **Hiss** and **Squeak**. They are English with a wag in it, so the human holding the phone can still read everything, but the planet now brings gifts to kittens, puppies, hatchlings or little mice, players become cats or dogs, and Pip congratulates a good dog.

**Players who cannot see the screen.** The game is not ready for you yet, and the language page says so in large letters. We are working on it.

**Family animals.** A player can be a human, a cat, a dog, a snake or a mouse. *Planet Earth* is listed too, with a big question mark: coming soon. Their human answers the age question for them.

**A key or a Google sign-in, if you want one.** The game keeps no e-mail and no password. If you want, you can sign in with Google, which is optional and lets you share your games (section 5), or connect a Cosmos wallet (Keplr or Leap) so your games are tied to its address. You can also skip both and just play on your device.

---

## 4. Who can play

The game is for adults: players aged **18 and over**.

A new player is asked for their year of birth (the second question, four squares). Younger players are not let in. Instead they get a Christmas scene in which Santa delivers Pip, and they are sent on to the children's site.

The year is used once to decide, and then forgotten. This is an honesty check; the game has no way of verifying anyone's age. The age gate is self-declared: anyone can pass it by choosing another year.

A player under 18 is kept on the device only, with the fact that they cannot play here and the same plain defaults every player record has (a colour, a kind, and random numbers). They are not asked for a nickname or anything else: the questions stop at the year. Nothing about them is sent to the server, and their birth year is not kept.

---

## 5. What the game knows about you

**Kept on your device only**

- Your players: nickname, colour, age group, and whether they may play
- Your language choice (it is also sent with each shared game, so Pip can answer in it)
- Your own past games
- Your messages with Pip the Bot (the inbox), and Pip's made-up name for this device
- Your answer to "who is your hero, and why?"

**Only registered players' games are kept.** A player who has not signed in with Google plays on the device only: nothing about their games reaches the server (set `ALLOW_ANONYMOUS_GAMES=1` to bring back anonymous sharing). Each player on a shared device has their own 4-digit **PIN**, kept on the device as a PBKDF2 hash with a random salt. New players take a **Cloudflare Turnstile** bot check; its verdict (*possibly human*, *not verified*, *an AI by its own word* after *I am an AI*, or *not checked*) is kept only if the player registers. **Registering is Google sign-in**: Google checks the password and two-step verification; we keep a keyed hash of the Google account number, the player's random tag and number, the bot-check verdict with its time, and the dates of creation and last sign-in. Never the email, name or photo. Sessions last 30 days and only their hash is stored. Nobody is fingerprinted.

**Sent to the server when a game ends** (registered players who chose to share)

- The two drawings, the prophecy, the outcome, the mosaic, and the date
- Your team colour, and for a continued world, which world it continues
- A random player tag, so the leaderboard can count your wins. It is not your nickname, and it is never shown; the board shows a made-up name worked out from it
- Your player number, such as `0_483268`, so the leaderboard can show *name_number*. It is random and says nothing about you

**Sent only if you choose to give it**

- What matters to you most, together with your age group (18-24, 25-44 and so on), if you chose *Share my answer* (keeping it to yourself is what is picked to begin with)
- Your wallet address, if you connected one (players of 18 and over)
- Your nickname, if you chose a public profile. It is then shown with your games in the gallery and on the leaderboard. First the server checks that it is kind. The check keeps nothing: a kind nickname gets a signed approval, and your device sends it back with your games. A nickname that stays private is checked on your device only

The gallery never shows the first two. What matters most appears only as totals for the whole world, an answer is listed only once at least five players have chosen it, and if you later choose to keep your answer to yourself it drops out of the totals with your next game.

**Sent to an AI service, to write Pip's reply**

- Your prophecy, how many cells the board started and ended with, how many generations it ran, your language and, if you shared it, your age group

Nothing else goes there: no nickname, no wallet address, no drawing, and nothing you typed. The service is OpenAI's.

**Sent to an AI service, only when you write to Pip the Bot**

- The last twelve messages of your chat with Pip (at most 500 characters each), your language and Pip's made-up name. They pass through our server to OpenAI, which first checks the message (its moderation service) and then writes Pip's answer. Our server keeps none of it. The conversation itself stays on your device
- Before anything leaves the device, a message with unkind words is answered by Pip right there, and so is one that sounds like someone needs help, with a reminder to talk to someone they trust or call 112

**Sent to an AI service, to check a public nickname**

- A nickname that will be shown to others, on its own, when the ChatGPT check is switched on. Nothing else is sent with it, and nobody can tell whose it is

**Public only if you join the DAO**

- Your wallet address, a made-up name (or your nickname, for a public profile), your wallet's public key and the date you joined. Joining and leaving each take a signature from your wallet; no funds move and no key ever leaves it
- From Beta on, members are also written to a Cosmos blockchain. A blockchain never forgets: after you leave, the game no longer lists you, but the chain's history still shows that your address was a member

**Fingerprints**

- Every shared game gets a fingerprint, a hash of its drawings, prophecy and outcome, and each day's fingerprints are combined into one published number so anyone can check the games were fair. When you erase a game, its fingerprint stays in that day's record, but it no longer leads to anything

**Where it is kept**

- On our own server, in its own database or in Google Firebase (Firestore) in an EU location. Your browser only ever talks to our server, never to Google, except the Cloudflare bot check and the Google sign-in screen, when the person running the server has switched them on

**Never collected**

- Real names, email addresses, birth years, gender, country
- IP addresses, device fingerprints, tracking cookies
- Anything at all about a player under 18

**Fonts.** The game loads no fonts or anything else from other companies' servers, except the Cloudflare bot check and the Google sign-in screen, when the person running the server has switched them on, so otherwise no third party learns that you visited.

**Your controls.** Behind your avatar you can stop your mosaics going to the gallery, and you can erase a player. Erasing removes every game that player ever sent from the server, and their player number, as well as the player from the device. A day's fingerprint keeps counting an erased game, but it no longer leads to anything. A server set up with `deploy/HOSTINGER.md` keeps nightly copies of its database for 14 days and then deletes them, so an erased game can remain in those copies for up to 14 days; whoever runs a server should say so in their privacy notice. A player who turned out to be under 18 can be removed from the device on the Christmas page; nothing about them was ever sent, so there is nothing to remove from the server.

---

## 6. Run the game yourself

You need [Node.js](https://nodejs.org) version 22.13 or newer. There is nothing else to install.

```
git clone https://github.com/theRaven-cod3X/mgmt--the-kids-3.git
cd mgmt--the-kids-3
npm start
```

Then open <http://localhost:8080>.

To run the tests:

```
npm test
```

### Settings

| Setting | What it does | Default |
| --- | --- | --- |
| `PORT` | The port the server listens on | `8080` |
| `TRUST_PROXY` | Set to `1` when the server sits behind nginx or Caddy, so the request limit counts real visitors rather than the proxy | off |
| `ADMIN_TOKEN` | Switches on the totals endpoint (`/api/stats`) and is the password for it. At least 24 characters, or the endpoint stays off | off |
| `OPENAI_API_KEY` | Your OpenAI API key. Together with `OPENAI_MODEL`, lets Pip's replies be written by AI and lets ChatGPT check public nicknames | off |
| `OPENAI_MODEL` | Which OpenAI model writes Pip's replies and checks nicknames. Pick a current small one from OpenAI's model list | off |
| `PIP_DAILY_CAP` | How many AI replies Pip may ask for in one UTC day | `500` |
| `PIP_CHAT_DAILY_CAP` | How many chat answers ChatGPT may give as Pip the Bot in one UTC day; past that Pip answers with his own words | `1000` |
| `PIP_CHAT_VISITOR_CAP` | How many of those one visitor may use in a day, so one visitor cannot use up everybody's | `100` |
| `GAMES_DAILY_CAP` | How many games one registered player may share in one UTC day; more stay on their device | `200` |
| `DAO_MAX_JOINS_PER_DAY` | The most new DAO members written to the chain in a day (each costs the operator a fee); the rest wait for the next day | `200` |
| `GOOGLE_CLIENT_ID` | Switches on Google sign-in (registration). Without it nobody can register, so no games are kept | off |
| `ACCOUNT_SECRET` | Keys the hash of Google account numbers and signs bot-check verdicts. At least 32 characters; required with `GOOGLE_CLIENT_ID`. Never change it once accounts exist | none |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile, the bot check for new players. Without them the check is skipped and marked *not checked* | off |
| `ALLOW_ANONYMOUS_GAMES` | `1` lets players who have not signed in share games again, as before accounts | off |
| `NICKNAME_DAILY_CAP` | How many nicknames ChatGPT may check in one UTC day; past that the built-in rules decide alone | `2000` |
| `NICKNAME_SECRET` | Signs nickname approvals. A long random string; without it a new one is made at each start, and players' public nicknames are simply checked again | random |
| `STORAGE` | Where games are kept: `sqlite` (one file on this server) or `firestore` (Google Firebase) | `sqlite` |
| `SQLITE_PATH` | The SQLite file | `data/life.db` |
| `FIREBASE_PROJECT_ID` | The Firebase project, for `STORAGE=firestore` | from the key file |
| `FIREBASE_CREDENTIALS_FILE` | Path to the service-account key file, for `STORAGE=firestore`. Keep it outside the repository | none |
| `FIRESTORE_DATABASE` | The Firestore database name | `(default)` |
| `FIRESTORE_EMULATOR_HOST` | Use the local Firebase emulator instead (no key needed), e.g. `127.0.0.1:8085` | off |
| `FIRESTORE_ALLOW_LOCATION` | The game refuses to start on a Firestore database outside the EU. Name a location here to accept it on purpose | none |
| `DAO_PREFIXES` | The address prefixes the DAO accepts signatures from, comma-separated, e.g. `cosmos,yourchain` | `cosmos` |
| `CHAIN_ENABLED` | `1` links the game to a Cosmos chain: day roots are anchored there and DAO members kept in a contract. See [The chain](#the-chain) | off |
| `CHAIN_NETWORK` | What the chain is, shown to players: `testnet` or `mainnet` | `testnet` |
| `CHAIN_ID` | The chain ID, e.g. `provider` for the Cosmos Hub testnet or `cosmoshub-4` | none |
| `CHAIN_REST_URL` | A REST (LCD) endpoint of the chain | none |
| `CHAIN_PREFIX` | The chain's address prefix | `cosmos` |
| `CHAIN_DENOM` | The fee token, e.g. `uatom` | none |
| `CHAIN_GAS_PRICE` | Fee per unit of gas, in `CHAIN_DENOM` | `0.005` |
| `CHAIN_OPERATOR_KEY_FILE` | Path to the operator's key: 12 to 24 secret words, or 64 hexadecimal characters. Keep it outside the repository, readable only by root and the game user | none |
| `CHAIN_OPERATOR_ADDRESS` | The operator's address. The game refuses to start if the key gives another one | none |
| `DAO_CW4_CONTRACT` | The cw4-group contract that holds the DAO's members. Without it, only day roots are anchored | none |
| `DAO_FOUNDER_ADDRESS` | The Founder's address, the member contract's admin during the founding term. The server writes members only through his grant | none |
| `CHAIN_EXPLORER_TX` | A block-explorer link with `{hash}` in it, so players can see an anchor | none |
| `CHAIN_ANCHOR` | `0` stops anchoring day roots and only keeps members | on |
| `CHAIN_SYNC_SECONDS` | How often the chain work runs | `300` |

Without the two OpenAI settings the game still works: Pip uses a small set of built-in lines.

`STORE_URL` in `public/config.js` is empty until the store exists; set it and the Donate page sends givers there with the gift they chose and whether they are an adult. `FUNDING` in the same file holds the 20/80 split shown on that page.

Other settings, such as the minimum age, the children's site address and the list of languages, are in `public/config.js`.

### Moving the game to another address

The game's address is written in four files: the setting itself (`SITE_URL` in `public/config.js`), the header of `public/index.html`, and `public/robots.txt` and `public/sitemap.xml`. One command moves all four together, and `test/site.test.js` fails if they ever disagree:

```bash
node scripts/site.mjs https://the.new.address        # add --dry to see what would change
```

Two things stay yours to do by hand: the names given to the server (`DOMAINS="…"`, below), and the allowed addresses at Google sign-in and Cloudflare Turnstile. The Android app keeps its identifier, which cannot change once it is in the store.

The owner has given the family of sites their roles (`SITES` in `public/config.js`): a **crossroads**, which is also to be the home of this game, made with kids in mind; and **gameoflife.digital** for the crypto community, with the book as a PDF and the NFT. Nothing reads that setting yet, the game is still served from `SITE_URL`, and nothing links to those addresses until the owner says each one is his and live.

### Putting it on a server

**The short way: [`deploy/HOSTINGER.md`](../deploy/HOSTINGER.md).** It takes a fresh Ubuntu or Debian VPS (written for Hostinger, but nothing in it is Hostinger-only) from an empty server to *push to GitHub and the game is live a few minutes later*. One script, `deploy/vps-setup.sh`, installs Node.js and Caddy, makes the user `game`, writes the root-only secrets file with fresh secrets, sets the firewall and automatic security updates, and switches on three things: the game (`game.service`), a timer that fetches `main` every few minutes (`game-deploy`), and a nightly copy of the database (`game-backup`). A new commit goes live only after the game's own tests pass on the server, run as a user with no rights; the server asks the game whether it is well afterwards and goes back to the version before if it is not. Nothing that arrives by a push ever runs as root: the tools in `deploy/` are installed by hand and are not updated by a push. None of this has been run on a real server yet; the guide says so at the top and lists what is not covered.

By hand, the same pieces: run `npm start` under a process manager so it restarts by itself, and put a web server such as nginx or Caddy in front of it to provide HTTPS. `deploy/` has a systemd unit and a Caddyfile. Settings and secrets go in `/etc/game/game.env`, which only root can read; start from `deploy/game.env.example`. Set `TRUST_PROXY=1`, and turn off the proxy's access log or strip addresses from it: the game itself never stores IP addresses, but a proxy logs them by default.

With SQLite, all data is in one file, `data/life.db`, created on first start. Back that file up. To keep games in Firebase instead, see [Storage](#storage).

---

## 7. How it is built

The game is deliberately plain: no framework, no build step, no dependencies. The browser loads the files in `public/` as they are, and one Node.js program serves both the site and the API.

### Layout

```
public/          the game, as the browser loads it
  index.html     the single page
  app.js         every view, and the routing between them
  life.js        the rules of Life and of this game, at any board size (also used by the server)
  store.js       players, kept on the device
  api.js         talks to the server
  wallet.js      reads a public address from Keplr or Leap, and signs the DAO message
  platform.js    installing the game, offline play, and running inside the Android app
  inbox.js       the messages between the player and Pip the Bot, on the device
  pip-chat.js    Pip's own answers in the chat, for when ChatGPT is off
  sw.js          the service worker: the game opens offline once it has been visited
  manifest.webmanifest  name, colours and icons for installing; icons/ holds them
  bech32.js      Cosmos addresses (also used by the server)
  nickname.js    the rules for kind nicknames, and friendly made-up ones (also used by the server)
  zoomboard.js   big boards: same-size squares, pinch, zoom and draw
  faces.js       the faces for scores, and the angel alien
  popups.js      every pop-up: the button tips (hover, keyboard, a held finger), the guided tour, short messages
  handbook.js    every button and what it does: the words behind the tips, the book's handbook pages and docs/HANDBOOK.md
  book.js        the little book and the road ahead
  i18n.js        translations
  gate.js        the age check
  config.js      settings
  snakes.js      draws the two-snake logo at any stage of growth
  handle.js      the made-up leaderboard names (also used by the server)
  sound.js       every beep, and the music played by a small game of Life
  scenes.js      Pip, the little planet, the Christmas scene, the welcome picture and the sticker drawings
  qr.js          a QR code maker: text in, a square of modules or an SVG out
  tags.js        a tag: a unique identifier with a place, a quality and a price, packed into an address
  codes.html     the page for grown-ups that makes and reads tags (codes.js, codes.css); it stands outside the game
  traits.js      world facts: what a finished world did, measured from its run (also used by the server)
  pip-help.js    Pip needs help: Pip in the corner, nearly on Earth, and the card of games (the same file in crossroads/ and playground/)
  wolf.svg       RTPP's wolf in cells, written by scripts/wolf.mjs
  styles.css     the look
server/
  server.js      the site and the API
  pip.js         asks OpenAI for Pip's reply
  nickname.js    the nickname check, with ChatGPT when it is switched on
  dao.js         fingerprints, the day ledger and wallet signatures
  chain.js       anchoring and the DAO's members on a Cosmos chain
  cosmos/        a small Cosmos client: keys, transactions and the REST calls
  storage/       SQLite and Firestore, behind one interface
  firestore-rest.js  Firestore's REST API, signed in with a service account
firebase/        Firestore rules (deny all) and indexes
src-tauri/       the Android app (Tauri 2, Rust): the game's files inside a native shell
scripts/         android-signing.mjs adds release signing to the generated Android project; handbook.mjs writes docs/HANDBOOK.md;
                 untranslated.mjs lists the sentences that wait for a translation; tags.mjs makes QR tags in a batch;
                 site.mjs moves the game to another address in one go; roadmap.mjs writes docs/roadmap/ from crossroads/roadmap.js;
                 wolf.mjs draws the wolf and writes its copies
crossroads/      malign.io: Pip on Mars (index.html, crossroads.js) and Pip's journey, the roadmap drawn (roadmap.html, journey.js,
                 roadmap.js holds the roadmap itself)
playground/      malign.me, malign.tech, malign.shop: Pip's garden, workshop and shop. They keep nothing and send nothing
brand/           the Raven's profile picture, and RTPP's wolf
docs/            this manual, HANDBOOK.md (every button, explained), CHARTER.md, CHAIN.md, roadmap/ (the roadmap and the zodiac
                 presets) and the README's pictures
.github/workflows/android.yml   builds the APK and the Google Play bundle on GitHub
.github/workflows/test.yml      runs the tests on every push and pull request
deploy/          a server from scratch: HOSTINGER.md (the guide), vps-setup.sh, game-deploy.sh, game-backup.sh,
                 the systemd units and timers, a Caddyfile and the settings file to copy
test/            tests for the rules, the API, the storage, the DAO, the chain, the pop-ups, the deploy scripts,
                 the QR codes and tags, and the game's address
```

### Views

The site is one page. The part of the address after `#` chooses the view. The bar at the top is the only navigation; everything below it belongs to the game.

| Address | View |
| --- | --- |
| `#home` | The welcome picture, the green *New game* button and the short guides |
| `#games` | Pip's games: the one main game, the same game online, and the shelf for Pip's other games |
| `#who` | Who is playing? A face for every player on this device, and *New player* |
| `#you` | Your nickname and colour, asked before play when either is missing |
| `#new` | Making a player, questions 1 to 5: who, year of birth, colour, how to be remembered, nickname |
| `#profiles` | The three ways to be remembered, explained (the `?*!` button) |
| `#human` | Question 6: a person or an AI (the bot check, where it is switched on) |
| `#pin` | Question 7: the PIN, typed twice in four squares. Also how a PIN is changed |
| `#matters` | Questions 8 and 9: what matters to you most, and whether to share it |
| `#wallet` | Question 10, keep your player: this device, a Google account, or a Cosmos wallet (optional) |
| `#play` | The game |
| `#gallery` | Everyone's past games |
| `#invite` | The invite link, and the same link as a QR code |
| `#players` | Behind the avatar: friends, community board, messages (not built), your data |
| `#leaderboard` | Four boards: teams, humans, the AI, and the game itself |
| `#language` | Every language, grouped by family, and the ones still waiting for a translator |
| `#donate` | Giving back: ideas, kindness, love and, for adults, a coffee or a latte |
| `#credits` | The end credits |
| `#hero` | Who is your hero, and why? Kept on the device |
| `#about` | What is kept and what is not, and the licence in plain words |
| `#inbox` | Messages with Pip the Bot, kept on the device |
| `#manual` | The little book: the game and the idea behind it |
| `#friends` | Pip's heroes, the goal: the dedication, as one screen with one presentation |
| `#roadmap` | The road ahead, the last page of the little book |
| `#handbook` | The handbook inside the little book: every button, explained |
| `#pip` | The page for players under 18 |

Every view is one of two kinds (`SCENES` in `public/app.js`). A **scene** is one screen and starts at its top; a **long page** scrolls inside the frame and remembers its place. One more page stands outside the game, with no menu and no bar: **`/codes.html`**, the tool for grown-ups that makes and reads QR tags (below).

### One set of rules, two places

`public/life.js` holds the rules. The browser uses it to animate the board and the two hint runs. The server imports the same file and replays every submitted game from the two drawings (and, for a continued world, from how the earlier world ended), so the outcome, the mosaic and the game ID in the gallery always come from the server and cannot be faked by a browser. The rules work at any board size; on the classic 32 by 32 board they give exactly the results they always have, which a test checks.

### The API

| Call | What it does |
| --- | --- |
| `POST /api/mosaics` | Send `{ small, big, guess, team?, parent?, tag?, userId?, language?, answers?: { value, ageGroup }, wallet?, public?, name?, nameToken? }`. `small` is 64 characters of `0` and `1`, `big` is 256, `guess` is `lives` or `dies`, `team` is `red`, `green` or `blue`. With `parent`, the ID of a shared game, the game continues that world, and each drawing is twice as wide as on the world before (256 and 1,024 characters for a 64 by 64 world, 1,024 and 4,096 for 128 by 128). `name` is kept only with `public: true` and the `nameToken` the nickname check gave it. Returns the game ID, outcome, mosaic, its `proof` (fingerprint), a one-time `deleteToken`, and `pip`, Pip's reply (or `null`) |
| `GET /api/mosaics?before=&kinds=` | 24 games, newest first, each with `proof`, `crypto` (true for a wallet player), `name` (only for public profiles), `userId` (only for public profiles), `team`, `level`, `size` and `parent`. Classic games carry their two drawings; bigger worlds carry a mosaic shrunk to 32 by 32 and `preview: true`. `before` pages backwards; `kinds=crypto`, `public` or `crypto,public` filters |
| `GET /api/mosaics/:id` | One game, including its two drawings, its full mosaic and how it ended |
| `DELETE /api/mosaics/:id` | Erases a game. Needs the `x-delete-token` header |
| `DELETE /api/players` | Erases every game sent under the player tag given in the `x-player-tag` header. The tag is known only to that player's device |
| `GET /api/world` | Every game counted for the world or for Beep, the red, green and blue teams' games and wins, and how many players chose each answer to what matters most (answers with fewer than five players are left out) |
| `GET /api/leaderboard` | The 20 players with the most wins, each as `{ handle, named, wins, games }`. `handle` is *name_number* once the player has a number. `named` is true when the name is the player's own public nickname |
| `POST /api/player-ids` | A new player number, `{ id: "0_483268" }`, never handed out before |
| `GET /api/config` | The public keys for the bot check and Google sign-in, and whether accounts are required |
| `POST /api/human/check` | `{ token }` from Turnstile, or `{ ai: true }`. Returns `{ verdict, proof }`, the verdict signed for 24 hours. Nothing is stored |
| `POST /api/account/google` | `{ credential, human, tag }`: Google's ID token, the signed verdict and the device's tag. Makes the account the first time; returns `{ session, expiresAt, tag, userId, human, created }` |
| `GET /api/account`, `DELETE /api/account` | With `Authorization: Bearer <session>`: what is kept about the account, or erase it with every game it shared |
| `DELETE /api/session` | Sign out this device |
| `POST /api/pip/chat` | Send `{ messages: [{ from: 'you' \| 'pip', text }], language, pipName }`. Returns `{ reply }` from ChatGPT, `{ moderated: 'unkind' \| 'care' }` when the message is stopped, or `{ reply: null }` when the chat AI is off: then the browser answers with Pip's own words. Nothing is stored |
| `POST /api/nickname/check` | Send `{ name }`. Returns `{ ok, name, token }` for a kind nickname, or `{ ok: false, reason, suggestion }`. Nothing is stored |
| `GET /api/chain` | The milestone (`alpha` for now) and, when the chain is on, the network, chain ID, operator address, cw4 contract, member count and last anchor |
| `GET /api/stats` | Totals by age group and by what matters most. Needs the `x-admin-token` header |
| `GET /api/ledger/:day` | The day's ledger root, e.g. `/api/ledger/2026-12-13` → `{ day, games, root, closed, anchor }`. A day is closed once it is over in UTC. `anchor` says where the root was written on a chain (`chainId`, `txHash`, `height`, `url`), or is `null` |
| `GET /api/ledger/proof/:id` | One game's path to its day's root: `{ id, day, proof, root, path, anchor }` |
| `GET /api/dao/challenge?address=&action=join\|leave&name=&nameToken=` | The exact words a wallet must sign, with a one-time nonce valid for five minutes. A name is included only with its nickname approval |
| `PUT /api/dao/profiles/:address` | Join the DAO: `{ nonce, publicKey, signature }` from the wallet's `signArbitrary` |
| `DELETE /api/dao/profiles/:address` | Leave the DAO: the same, signed for `leave` |
| `GET /api/dao/profiles/:address` | One member's public profile: `{ address, handle, name, joinedAt }` |
| `GET /api/dao/export` | Every member with their public key, for the DAO chain to import. `?format=cw4&prefix=&admin=` gives the members as a cw4-group contract's `InstantiateMsg`, with addresses for that chain's prefix |

The public calls never return a player's age group, answer, tag or wallet address; `/api/world` returns only totals. DAO profiles are the one place an address is public, because the player chose to join and signed for it.

### Beep's rule and Pip's words

Beep's brain is a rule: take the opposite side. It runs in the browser and needs nothing. Pip then says "Yes, you're right" or "No, you lose".

Pip's explanation is written by AI. `server/pip.js` sends OpenAI's chat completions API a short brief: who Pip is, what the player and Beep each predicted, how the board ended, the language to reply in, and the player's age group. The brief tells the model to write for a 16-year-old unless the player has said they are older. The reply is cut to 400 characters and is shown, not stored. If the call fails or takes more than eight seconds, the browser uses one of Pip's built-in lines instead.

### Storage

The server keeps games in one of two places, chosen with `STORAGE`. Both give exactly the same answers: `test/storage.test.js` runs one scenario against SQLite, against Firestore in memory, and against Firestore over HTTP through the real client.

**SQLite** (`STORAGE=sqlite`, the default) is one file on the server. Table `mosaics` has one row per finished game: the two drawings, the prophecy, the outcome, the number of generations, the mosaic, the optional shared answer and age group, the optional wallet address, the optional player tag, whether the player was a wallet player or a public profile (with the public nickname), the fingerprint, the date, a hash of the delete token, the team and the player number, and for a continued world the game it continues, its level, its board size and how it ended. Two older columns, `gender` and `country`, remain but are always empty. Table `ledger` keeps each game's fingerprint and day, and `ledger_anchors` where each closed day was written on a chain. Table `player_ids` keeps every player number handed out and the player tag it belongs to. Table `dao_profiles` keeps the DAO members, and `dao_leavers` remembers who left, only while the chain keeps members and only until the chain no longer lists them.

**Firebase Firestore** (`STORAGE=firestore`) keeps the same data in collections: `mosaics`, `ledger`, `ledger_anchors`, `player_ids` (each number is created only if it does not exist yet, so none is handed out twice), `dao_profiles`, `dao_leavers`, `players` (each player's running totals for the leaderboard) and `world` (counters for the world scoreboard, the teams and the owner's totals). The counters change with atomic increments in the same commit as the game, so no page ever has to read every game. Only the server talks to Firestore, with a service account, through Firestore's REST API: no Google code is ever sent to a browser, and the security rules refuse every browser and app.

To set it up:

1. Create a Firebase project with Google Analytics **off**, and a Firestore database in an EU location (`eur3`, or one region such as `europe-west3`). The location cannot be changed later, and the game checks it at every start: it refuses to run on a database outside the EU.
2. Deploy the rules and indexes in `firebase/`: `cd firebase && firebase deploy --only firestore --project <your-project-id>`.
3. In the Firebase console, under Project settings > Service accounts, create a private key. Put the file on the server outside the repository, for example `/etc/game/firebase-service-account.json`, readable only by root and the game user.
4. In `/etc/game/game.env` set `STORAGE=firestore`, `FIREBASE_PROJECT_ID` and `FIREBASE_CREDENTIALS_FILE`, then restart the game.

For development, the Firebase emulator works too: set `FIRESTORE_EMULATOR_HOST` and no key is needed.

The delete token itself is only ever held by the player's device; storage keeps its hash. The server limits each visitor (an IPv4 address, or an IPv6 /64 network) to 300 API calls and 30 changes a minute: games, player numbers, nickname checks, DAO joins and erasing. A continued world counts as 4 changes at 64 by 64 and 16 at 128 by 128, and the whole server grows at most 240 units of big worlds a minute, so nobody can keep it busy. Addresses are kept in memory for that minute and never written down. Slow requests are cut off after 30 seconds.

### Fair play and the DAO

Beep never sees a board before the player's prophecy, and the server decides every game from the two drawings alone. Anyone can check that:

- **A game's fingerprint** (`proof`) is the SHA-256 of these lines joined with newlines: `violent-night/game/v1`, the game ID, the small drawing, the big drawing, the prophecy, `1` or `0` for whether life continued, the number of generations, and the date. A continued world uses `violent-night/game/v2` and adds, after the game ID, the ID of the world it continues and its level. Everything in it is shown in the gallery, so anyone can recompute it and replay the game.
- **A day's ledger** is a Merkle tree over that day's fingerprints, sorted by game ID. A leaf is SHA-256 of the byte `0x00` and the fingerprint; an inner node is SHA-256 of `0x01`, its left child and its right child; a lone node at the end of a level moves up unchanged. The root is published at `/api/ledger/:day`, and `/api/ledger/proof/:id` gives the path from one game to it. A fingerprint stays in the ledger when its game is erased, so a closed day's root never changes and can be anchored on a chain (see [The chain](#the-chain)).
- **In the gallery**, *Check this game* does all of this in the browser: it recomputes the fingerprint, replays the game on the device, and follows the path to the day's root. For a continued world it first replays every world it grew from. Once a day is anchored, it links to the transaction on the chain.

**The DAO** is where wallet players (18 and over) can choose to be listed. Joining takes a signature from the wallet over a plain message (ADR-036 `signArbitrary`, as in Keplr and Leap), so it costs nothing, moves no funds, and no key or secret words ever leave the wallet. The server checks that the public key belongs to the address and the signature fits the message, then keeps only public facts: the address, a made-up handle (or the player's nickname, for a public profile), the public key and the date. Leaving takes a signature too. A name shown with a member must have passed the nickname check. Addresses are kept in their `cosmos1…` form whatever prefix the wallet signed with (`DAO_PREFIXES` lists the prefixes accepted), so a wallet keeps its membership if the DAO moves to another Cosmos chain. `/api/dao/export` hands the members over.

### The chain

The game is ready for a public Cosmos chain, and linking it needs settings, not code. In Alpha the link is off. In Beta it points at a Cosmos testnet, and in Gamma at the Cosmos public chain. Everything happens on the server, with one operator account, and only when `CHAIN_ENABLED=1`.

- **Anchoring.** When a UTC day has closed, the server writes the day's ledger root into the memo of a tiny transaction: one micro-token from the operator to itself. The memo reads `violent-night/ledger/v1 <day> <root> <games>`. Anyone can find it on a block explorer, so not even we could change a past day without everyone seeing. The last seven days are caught up after a restart.
- **DAO members.** When `DAO_CW4_CONTRACT` names a [cw4-group](https://github.com/CosmWasm/cw-plus/tree/main/contracts/cw4-group) contract, players who join the DAO are added to it with weight 1, and players who leave are removed. Members the DAO adds itself, on the chain, are never touched. The admin key is never on the server: during the founding term the contract's admin is the Founder's own key (`DAO_FOUNDER_ADDRESS`), and he gives the operator one permission he can take back at any time, an authz grant to call `update_members` on this contract and nothing else. The game writes through it (`MsgExec`). If the operator itself is the admin, it refuses to write; once the DAO takes the admin role over, the game stops writing. Both are said at `/api/chain`.
- **Moving to another chain.** `/api/dao/export?format=cw4&prefix=<prefix>&admin=<address>` gives every member as a cw4-group `InstantiateMsg`, with addresses for the new chain's prefix.

Why a cw4-group contract and not the SDK's own group module: from Cosmos SDK v0.54, `x/group` is part of the licensed Cosmos Enterprise, while CosmWasm contracts could be deployed on the Cosmos Hub without permission since governance proposal 1007. That may be ending: a Hub vote to restrict uploads to an allowlist was planned for 14 to 21 December 2026. See [the chain design](CHAIN.md), which also explains why the project plans its own chain.

The chain client is written for this game on Node's own crypto, like the rest of the server: BIP39 and BIP32 keys on the Cosmos path `m/44'/118'/0'/0/0`, low-S secp256k1 signatures, the protobuf `Tx` with `SIGN_MODE_DIRECT`, and the chain's REST endpoints for accounts, simulation, broadcast and CosmWasm queries. Its keys pass the BIP32 test vectors and give the same addresses as wallets, and its transactions encode byte for byte as the official protobuf library does. It has not yet sent anything to a real chain.

To link a testnet (the Cosmos Hub's is chain ID `provider`):

1. Make an operator key in a wallet, and put its secret words, or its 64-character private key, in a file outside the repository, such as `/etc/game/chain-operator.key`, readable only by root and the game user. Never put it in `game.env` or in the repository.
2. Send the operator a little of the chain's token for fees. Testnets have faucets.
3. If the DAO's members should live on the chain, the Founder deploys a cw4-group contract with **his own address** as its admin, from his own machine. Then, also from his machine, he grants the operator a `ContractExecutionAuthorization` for that contract that accepts only the message key `update_members` (wasmd's `AcceptedMessageKeysFilter`), with a call limit if he wants one. The exact command depends on the chain's software version; check it on the testnet first. Set `DAO_CW4_CONTRACT` and `DAO_FOUNDER_ADDRESS`. To stop the server writing at any moment, he revokes the grant.
4. Set the `CHAIN_` settings in `/etc/game/game.env` (see [Settings](#settings)) and restart. `GET /api/chain` shows the network, the operator, the last anchor and any error.

### The crossroads and Pip's two pages on Earth

- **malign.io** (`crossroads/`): Pip alone on Mars. Four flight paths: kids land on **malign.me**, teenagers on **malign.tech**, adults and seniors on **gameoflife.digital**. Each path is a real link, so it also works with the keyboard, in a new tab and without scripts. Coming back with Back puts Pip on Mars again.
- **malign.me** (`playground/kids.html`): *Pip's garden*. An 8 by 8 board, four big buttons, four shapes, the rules in three short lines, and Pip saying what he sees.
- **malign.tech** (`playground/teens.html`): *Pip's workshop*. A 16 by 16 board, speed, seven patterns, the three rules, a little history, and the prophecy the adults' game is built on, judged on the device.
- **Nothing kept, nothing sent.** No storage, no cookies, no network call, no form, nothing loaded from elsewhere (`test/playground.test.js` checks it). The server also tells the browser to allow no sending at all (`connect-src 'none'`). Both pages share `playground/life-toy.js`, which plays by the same rules as the game (tested square for square against `public/life.js`).

- **malign.shop** (`playground/shop.html`): *Pip's shop*. A visitor says who they are. **Kids never pay**: their shelf has no price, no money word and nothing to buy. They bring an idea instead: they choose what it is about, draw it on an 8 by 8 board, add a few words (and are asked not to write their name, school or where they live), and get a postcard saved on their device to show a grown-up, who can send it to the game's ideas corner. **Grown-ups** see the books and the print qualities with their prices, which a test keeps the same as the game's; buying is not open yet.
- **Pip's places**: the garden, the workshop and the shop end with the same small map (Mars, Garden, Workshop, Shop). None of them links straight to the adults' game; grown-ups find it from Mars.

### The Charter: the Assembly, the Senate and the Founder

[The Charter](CHARTER.md) is the DAO's constitution, and `public/governance.js` is the same text as code, so the chain, the server and the browser count the same way. In short:

- **The Assembly** is every member (adults only), one member one vote, the Founder and senators included. It votes on everything. Members can put a question on the ballot themselves with the signatures of 1% of members (at least 10).
- **The Senate** has 27 seats, one for each field of human life, one person each. It proposes, deliberates for up to 21 days and publishes its reasons, then the vote opens whether or not it agrees. It is elected by the whole Assembly every three years (approval voting, a runoff when nobody has more than half), and nobody serves more than two terms in a row.
- **The Founder** steers in the Senate's place during the first three years and holds the contracts' admin key only to carry out what the Assembly decides. Then the key passes to the DAO's own contract and he keeps an honorary chair and one vote. Nobody has a veto, ever.
- **Majorities:** ordinary decisions need 10% turnout and more than half; a change to the Charter needs 20% turnout and two thirds, twice, 30 days apart; a recall or censure needs 20% and two thirds. Part I of the Charter cannot be changed at all, and the code refuses rule changes outside their bounds.
- **Worlds as NFTs:** a shared world is one NFT that gains a revision each time it grows; the Assembly approves the kinds of facts it can carry, and juries of 25 members drawn by lot decide each fact as true, false or contested. A world's rank grows with its generations and its true facts; it is an honour, never money.

- **The dukát** (`public/economy.js`): the DAO's coin, counted in whole micro-dukáty (`udukat`, BigInt, never floating point). 99 million at genesis: 70% treasury, 20% security (staking), 10% for the Founder, released day by day over the founding term. New dukáty go to those who stake, 2% a year to start, never above 5%. The treasury is spent only by vote, and a spend above 5% of it needs two thirds, twice. Voting and every other democratic act are free. The game never sells dukáty, never pays for play, and never gives any to a child. In the beta they live on a testnet and are worth nothing.

- **Guards against a captured vote:** a new member's vote starts after 30 days and 7 different days of shared games; members asleep for a year are not counted for turnout; decisions wait 3, 7 or 14 days before they are carried out; all spends in a year stay under a fifth of the treasury; any member can petition the Senate; a panel of 99 drawn by lot advises on every change to the Charter.
- **Validators and the three proofs** (`public/consensus.js`, [the chain design](CHAIN.md)): proof of stake (bonded dukáty, slashing, no validator near a third of the stake), proof of NFT (a licence the Assembly grants by vote, never sold or passed on, never for a senator), proof of game (every validator replays every shared game with `proveGame()`, which uses `public/life.js`). At least 4 validators, at most 99.

- **Honours, field grants and the Games of Life** (`public/civic.js`): nine honours for service that cannot be sold or passed on and add nothing to a vote; an equal yearly budget for each of the 27 fields (5% of the treasury together), spent through programmes the Assembly votes on, for work published for everyone; and the Games once a term, with three events decided from games the chain replays (`longLife`, `sharedWorld`, `mosaicWinner`), an olive wreath for the winners and no dukáty. They are not called Olympic on purpose: those words are protected by law.

None of this runs on a chain yet: it is the model the chain's software and contracts will follow, tested in `test/governance.test.js`, `test/economy.test.js`, `test/consensus.test.js` and `test/civic.test.js`.

### The mosaic format

A mosaic is a string of digits, one per cell, row by row: 1,024 for a 32 by 32 board, 4,096 for 64 by 64 and 16,384 for 128 by 128.

| Digit | Meaning |
| --- | --- |
| `0` | never alive |
| `1` | alive for under 4% of the run |
| `2` | alive for under 20% |
| `3` | alive for 20% or more |
| `4` | alive at the end |

### Installing, offline play and the Android app

**On the web**, the game is an installable web app. Browsers that offer installing (Chrome, Edge, Samsung Internet) show *Install the game* on the home page and in the settings; on iPhone and iPad the settings explain *Share*, then *Add to Home Screen*. Installed, it opens full screen like an app. Once the game has been opened, the service worker (`public/sw.js`) lets it start without a network: every file is fetched fresh when the network is there and the last copy is used when it is not, and the API is never cached, so the gallery and boards fall back to this device as they always do.

**The Android app** is built with [Tauri 2](https://v2.tauri.app). The project in `src-tauri/` carries the files in `public/` inside the app, so it starts instantly and plays offline, and it calls `https://gameoflife.digital/api` like the website (`IN_APP` and `API_URL` in `public/config.js`; the server answers only the app's own origins, `tauri://localhost` and `http://tauri.localhost`). The Rust shell adds one thing: links out of the game open in the phone's browser. Its capabilities allow nothing else: no files, camera or location. The app ID is `digital.gameoflife.violentnight`, and the name under the icon is *Silent Night X*. Google Play never lets an app ID change once published, so settle it before the first upload.

To build it on GitHub, open *Actions > Android > Run workflow*, or push a tag such as `v0.1.0`. Without a signing key you get a debug APK to try on a phone. For Google Play:

1. Make an upload key once, on your own computer, and keep it and its password safe (outside the repository): `keytool -genkey -v -keystore ~/upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`
2. In the repository's *Settings > Secrets and variables > Actions*, add `ANDROID_KEY_BASE64` (the output of `base64 -i ~/upload-keystore.jks`), `ANDROID_KEY_ALIAS` (`upload`) and `ANDROID_KEY_PASSWORD`.
3. Run the workflow. It writes `keystore.properties` from the secrets, adds release signing with `scripts/android-signing.mjs`, and uploads a signed APK and an `.aab` for Google Play as the run's artifact.

To build on your own computer you need Rust, Android Studio with the SDK and NDK, and Java 17, as the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) describe. Then `npm run android:init` once, `npm run android:dev` to run it on a phone or emulator, and `npm run android:build` for the APK and AAB. `npm run tauri icon src-tauri/app-icon.png` regenerates every icon from one picture. Raise `version` in `src-tauri/tauri.conf.json` for each Play upload; the Android version code follows it.

### Pop-ups and the handbook

Every small window the game opens over a page comes from one file with no outside library, `public/popups.js`:

- `installTips()` shows a short note next to any element that carries a `data-tip`: when the mouse rests on it, when the keyboard reaches it, and when a finger holds a button down for about half a second. The press that asked the question never presses the button. Links are left to the browser's own long-press menu.
- `startTour(steps, labels)` is the guided tour behind the **?** button: a veil catches taps, a ring lights one element (its own shadow dims the rest, so the element stays bright), and a card with an arrow explains it. While it is open the rest of the page is `inert`, Escape closes it, and the arrow keys move between steps. The steps keep the shape [Driver.js](https://driverjs.com) uses (`{ element, popover: { title, description } }`, plus an optional `link`), so Driver.js (MIT licence) could replace it without rewriting a step.
- `say(text)` is the short message above the bottom bar, for example what a padlocked arrow is waiting for.
- `setAside(...keep)` makes everything except the given elements `inert` and returns the function that undoes it. The full-screen scenes (credits, spaceship, intro, mantra) use it too, so nothing behind a scene can be clicked, tabbed to or started.
- `placeNear(anchor, size, screen)` decides where a pop-up goes and where its arrow points. It is plain arithmetic and is tested in `test/popups.test.js`.

The words live in `public/handbook.js`: every button with an icon, a name and one sentence. The tips of the top bar, the tour's cards for the bottom bar, the handbook pages of the little book and [`docs/HANDBOOK.md`](HANDBOOK.md) all read them from there. After changing a sentence run `node scripts/handbook.mjs` to write the page again; a test fails when the page is older than the game.

A player's first drawing starts a four-card tour by itself (the board, the round button, the green arrow, Pip). The game remembers that on the device (`gol.toured`) and never does it twice.

### Turning the page

Two functions in `public/app.js` draw a screen. `render()` redraws the screen that is already there (a cell was drawn, a box was ticked) and never moves. `turnPage()` is for a new screen: a new address, the next question, the next round, a page of the little book, a card of the credits. It draws the screen, starts it at its top (or, for a long page reached with the browser's back button, where its reader left it), gives the keyboard to its first field, and asks the browser to carry the old screen into the new one (the View Transitions API; the rules are under *Turning the page* in `styles.css`). The direction comes from whoever asked: the bar's arrows call `head('back')` or `head('forward')` before they act, the menus call `head('jump')`, and a step through the browser's history is recognised by a number kept in each history entry. In calm mode, under a full-screen scene, and where the browser has no `document.startViewTransition`, `turnPage()` simply draws.

### Codes: a QR code that carries its own facts

Three small files, with no outside library, make and read QR codes:

- **`public/qr.js`** turns text into a QR code: `qrCode(text)` gives the square of dark and light modules, `qrSvg(text)` the same as a picture. It follows the public standard: byte mode (any text, as UTF-8), versions 1 to 40, the four levels of error correction, and the mask with the lowest penalty.
- **`public/tags.js`** makes a **tag**: one unique identifier (125 random bits made on the device, written as five groups of five signs, such as `7KQ2M-X4T9P-3HDWN-A6RJC-B8YZE`) and a few facts about the printed copy it is stuck on: **which book** it is, a **place** and a **print quality**. The book is chosen from a catalogue (`BOOKS` in `public/config.js`, now *Gaia's book* and *Tayo's book*): nobody types a title, and the tag carries the book's key, so a title can be corrected later without breaking any signature. The books' home is on gameoflife.digital: **`/books.html`**, one card per book with its own address (`books.html#gaia`, `books.html#tayo`), the print qualities and their prices. The codes page, the NFT (*Book page*) and the grown-ups' shelf of Pip's shop all point there; a book's `read` address in `BOOKS` adds a *Read it* button once the book can be read. The quality sets the **price**: *Bronze* 0.50 EUR, *Silver* 5 EUR, *Gold* 50 EUR; each level costs ten times the one before (`PRINT_LEVELS`; add a name and its price follows). **Signed** is not a level anyone can choose: there are **99 signed books**, numbered 1 to 99, at 5,000,000 USD each (`SIGNED_EDITION`), and only the owner can sign one (below). `tagLink()` packs the tag into an address, after the `#`; `readTag()` reads it back; `nftMetadata()` gives the same facts in the shape NFT marketplaces and cw721 contracts read (a name, a description and a list of attributes).
- **`public/codes.html`** (with `codes.js` and `codes.css`) is the page for grown-ups: a form that makes a code, shows it, and saves it as a PNG or an SVG; and, when the page is opened by scanning a code, the facts that code carries. `node scripts/tags.mjs --count 10 --name "…" --location "…" --quality "…"` makes many at once: one picture each and one `tags.json`, in a folder that git ignores.

How it keeps to the rules of the house. **No database is asked and nothing is sent**: the tag sits after the `#` of the address, and browsers never send that part to a server; the page makes no network call of its own and stores nothing. **The place is typed**, never read from the device: this page does not ask where anyone is. **A code from a stranger is only text**: `readTag()` accepts one exact shape and returns nothing for anything else, and what it returns is shown as words, never as markup. **Nothing can be bought on the page**, and it is not linked from the game.

**Signed books, and the NFT, are the owner's alone.** The private key never touches the server. `scripts/sign-tags.mjs` works in three steps. On the VPS, `prepare --numbers 1-10 --book gaia` writes the unsigned books to `to-sign.json`. On the owner's own machine, `sign to-sign.json --key <his key file>` signs them, and only the resulting file goes back to the server. On the VPS again, `record signed-batch.json` checks every signature against the public key in `SIGN_PUBLIC_KEY` (`public/config.js`), and a ledger (`SIGN_LEDGER`) refuses a number already recorded, so there are never more than 99. Every fact of the tag and its number *n/99* are signed together, so changing any of them breaks the signature. It writes each book's QR code and `signed.json`, with the facts an NFT is minted from (`nftMetadata()`); minting on a chain is not built yet. The codes page checks a scanned book's signature against the public key: *Signed by the maker* when it checks out, a wine-coloured warning when it does not, and *cannot be checked yet* while no public key is published. The public page and `scripts/tags.mjs` cannot make a signed tag and make no NFT.

What a tag cannot do: **prove that it is the only one**. A QR code can be photographed and printed again. A tag says what a thing is; who owns it, and whether it was sold twice, is for a chain (the NFT) or a register to say. 

The maker was checked three ways: against numbers printed in the standard and its well-known worked example; by a small strict reader in `test/qr.test.js` that reads every version at every level back to the text that went in; and, while it was written, by a reader that shares no code with it (OpenCV), which read codes of all 40 versions at all four levels, all eight masks, and the codes on the page itself from a screenshot and from the saved picture.

### Translations

`public/i18n.js` uses the English sentence as the key. To add a language, add its code and name to `LANGUAGES` and to a group in `LANGUAGE_GROUPS` in `config.js`, and add a matching block of sentences in `i18n.js`. Any sentence without a translation falls back to English. For now that includes the help tour, the button tips, the little book, and the longer sentences added with teams, growing worlds and the chain; their short labels are translated.

The animal languages are not translations. They are made from the English text by swapping a few words, adding a sound to some sentences, and using a handful of hand-written lines. The privacy and licence pages are never altered this way.

---

## 8. Contributing

Ideas, bug reports, translations and code are all welcome. The full guide is [CONTRIBUTING.md](../CONTRIBUTING.md); decisions are made through questions, polls and issues as [GOVERNANCE.md](../GOVERNANCE.md) describes.

- **Found a bug or have an idea?** Open an issue and describe what you saw and what you expected.
- **Speak one of the game's languages?** None of the translations were written by native speakers. Corrections are a great first contribution, and so is a new language.
- **Changing code?** Keep it dependency-free, run `npm test` before you open a pull request, and add a test when you change the rules or the API.
- **Changing what is stored?** Update section 5 of this manual in the same pull request. Players are promised exactly what is written there.

The game's licence is the **AI GPL**, a first draft written for this project and set out in [LICENSING.md](../LICENSING.md). Its goal is to be as open as open source can be: you may use, change and share the code under any licence approved by the Open Source Initiative, whichever you choose. If you choose none, the GNU Affero General Public License, version 3, applies. It has not yet been reviewed by a lawyer.

---

## 9. Known gaps

- Google sign-in does not work inside the Android app's web view (Google blocks embedded sign-in); the app needs a native sign-in plugin. Google's ID token does not say whether two-step verification was used, so the game cannot require it.
- A shared game carries its wallet address as given. Only joining the DAO proves, with a signature, that the player holds the wallet.
- Nothing has run against a real Cosmos chain, Firebase project or Keplr wallet yet: the chain client, the Firestore client and the DAO were tested against stand-ins and published test vectors.
- ChatGPT checks nicknames only when `OPENAI_API_KEY` and `OPENAI_MODEL` are set. Without them, or if OpenAI cannot be reached, the built-in rules decide alone. Nicknames that stay on a device are checked there by the rules only.
- In Alpha a world can grow only to 128 by 128. Bigger worlds need more work on speed: a 128 by 128 world takes about half a second to decide on the server.
- Pip the Bot's own words (when ChatGPT is off), his notes in the inbox and his three looks' descriptions are English in most languages until the translation pass; the chat's safety lines are translated. Nobody has tested the chat against the real OpenAI service.
- The team race counts wins against Beep. It does not yet weigh how hard a call was.
- Wallets connect only through the Keplr or Leap browser extension. Phones need WalletConnect, which is not built.
- Nothing moderates what people draw into the public gallery.
- The leaderboard trusts whatever is sent. Anyone can send games straight to the API, so it is a toy, not a competition.
- Messages between players are not built.
- Playing a human means playing against a board they finished earlier. Two people playing at the same time is not built, and boards cannot yet be picked by leaderboard name.
- Nobody has listened to the music yet: it was checked only by measuring that it plays without silence or distortion.
- The store does not exist yet, and giving crypto or minting a picture on Cosmos is not built. Taking money needs its own legal and tax review, and must stay closed to anyone under 18.
- Signing in with an e-mail address is not built. Signing in with Google exists and is optional (section 5); the game keeps no e-mail and no password.
- The prize has no rules yet: nothing decides when the medal turns silver or gold.
- The game is not yet playable without sight.
- The layout mirrors for right-to-left languages, but the names of language families are still shown in English everywhere.
- Every translation needs a native speaker's review. Czech, Slovak and Spanish address the player in the masculine.
- The age check is self-declared.
- The prediction is too easy to game: a random drawing almost always survives, and an empty board always dies. Drawings need a minimum size, and the leaderboard needs to reward hard calls.
- The hint runs each drawing on a small board of its own, which behaves differently from the big one, so it misleads for crowded drawings.
- Keyboard and screen-reader play of the rounds is poor: focus is lost after each action, and only the big boards can be drawn on with the arrow keys. The questions that make a player were walked with the keyboard alone (a player was made without a mouse or a touch), but nobody has tried them with a real screen reader.
- On small phones the board starts below the fold and the top menu scrolls sideways. The bottom bar's labels were measured in all 35 languages at 390, 360 and 320 pixels: they fit, but on a 320-pixel phone the two drawing tools take two rows in most languages. The words of the questions that make a player, the chooser and the PIN dialog were measured the same way at 360 and 320 pixels.
- The questions that make a player, the PIN dialog and their messages are translated in all 34 languages (written by an AI: every translation needs a native speaker's review). The main-game tag, the door to the world's boards, the page *Pip's games* and the heroes page (titles, offices, the count, the note) are translated the same way; the heroes' own names are never translated. The button tips, the tour, the handbook, the guide to the three profiles, the bot-check and wallet details, the chat and several newer messages are English in every language until the translation pass. `node scripts/untranslated.mjs` lists them (about 185 sentences), or what one language lacks: `node scripts/untranslated.mjs cs`.
- A player who forgets their PIN cannot be opened or erased from inside the game: the *Erase* button is on the player's own page, behind the PIN. Until that is built, the only way out is clearing the site's data in the browser, which removes every player on the device.
- The questions put the phone's keyboard up for the year, the nickname and the PIN. On an iPhone the keyboard can cover the bottom bar; the year and the PIN move on or hand over by themselves at the fourth digit, and the nickname goes on with the keyboard's own *next* key. This was reasoned about and checked in Chromium only, not on a real iPhone.
- The page turn (a slide or a fade between screens) uses the browser's View Transitions. Browsers without them show the new screen at once, which is correct but plain. While a screen turns, about a quarter of a second, taps are not taken. It was looked at in Chromium only, slowed down ten times; nobody has felt it on a real phone yet.
- The frame (two bars that stay, one screen between them that scrolls by itself) was checked in Chromium at phone and desktop sizes. On a phone the browser's own address bar no longer hides when a page is scrolled, because the page itself does not scroll.
- Online play is opened by a rule in the browser (signed in and sharing). The server's gallery is public to read, as before, so the rule keeps honest players to the plan but is not a lock.
- Pip's other games do not exist yet. The page *Pip's games* is a shelf with nothing on it.
- The heroes' count is set by hand in `public/config.js`. The offices named by title follow whoever holds them; the three people named by name do not, and their lines need a look after an election. In eleven languages the Secretary-General's title has a masculine and a feminine form; the masculine form of the UN's own texts is used.
- A tag in a QR code can be copied, and is not signed: anyone can make a code that looks like one of ours. Signing is described in section 7 and is not built. No tag is recorded anywhere, so a lost picture is a lost tag. The codes page is in English only.
- Codes were read back by OpenCV from pictures made here. No phone camera has scanned one yet. A tag with a name, a place and a quality makes a dense code (about 65 by 65 modules): print it at 3 cm or more.
- Floating Pip covers a corner of the page above the bottom bar. The page scrolls far enough to bring anything out from under him, and the drawing tools keep to the other side.
- The Android app has not been built yet: there was no Android SDK or crate registry where it was written. The first run of the GitHub workflow is its first build.
- The names of the language families still waiting for a translator are shown in English in every language.
- The player tag doubles as the key for erasing a player and is stored as plain text, so whoever can read the database can erase players.
- Headings fall back to the device's own rounded font. To get the original lettering back, add the Nunito and Fredoka font files to `public/` rather than loading them from Google.
- Pip's AI replies have been tested only against a stand-in for OpenAI, not the real service.

## The road ahead

Pip’s journey: twelve stages from the idea to the handover, one for each animal of the zodiac, with a story from Greek myth beside each. The whole roadmap, with every stage’s goal, deliverable, owner, dependencies, window, test for done and evidence, is [docs/roadmap/ROADMAP.md](roadmap/ROADMAP.md). The animals a stage may show (Chinese by default, Vietnamese, Japanese, or one stage at a time) are in [docs/roadmap/ZODIAC_PRESETS.md](roadmap/ZODIAC_PRESETS.md). The same journey, drawn, is **malign.io/roadmap.html**. All three come from one file, `crossroads/roadmap.js`: change it, then run `node scripts/roadmap.mjs` (a test fails when they differ).

The four Greek letters stay, and the versions run inside them:

| | Milestone | Versions | Stages | When |
| --- | --- | --- | --- | --- |
| α | **Alpha** | A0, the preparation; then 0.1 to 0.3 | 01 Rat to 08 Goat | A0 until 22 December 2026. **0.1 on Christmas Day 2026**: the five sites go live. 0.2 in January: what the first players asked for. **0.3, the official Alpha, from 6 February 2027**, after the Lunar New Year: each day’s fingerprint written on the main Cosmos chain, nothing of value created. |
| β | **Beta** | 0.4 to 0.6 | 09 Monkey | At least three months on a Cosmos testnet with pretend coins: the DAO’s members and votes, worlds as growing NFTs and their juries, the dukát and four validators. |
| γ | **Gamma** | 0.7 to 0.9 | 10 Rooster, 11 Dog | The new epoch rehearsed in public, legal advice on MiCA, an outside audit, every language; then the readiness check of every promise and the first Senate election. |
| Ω | **Omega** | 1.0 | 12 Pig | The handover: the founding term ends, the control seat passes to the DAO, and the next cycle gets its stage 01. |

Only two dates follow the calendar, because the owner set them: Christmas Day and the Lunar New Year. Every other stage follows its milestones. The zodiac years are cultural reference points, never predictions or deadlines.

### Pip needs help

Pip is nearly on Earth, but he cannot land on his own. On every page around the game he flies towards Earth in a corner of the screen, stops short, and asks for help (`pip-help.js` and `pip-help.css`: the same two files in `crossroads/`, `playground/` and `public/`, checked by `test/roadmap.test.js`). Tapping him opens a short list of games for the people the page is for. Kids’ pages list only Pip’s own places (the garden, the idea box, the workshop), never the adults’ game and never the roadmap; the books and codes pages put the Game of Life first. The card keeps nothing, sends nothing, and always has *Not now*. In the game itself Pip the Bot is the one who asks: his chat links to *Pip’s games* (`#games`), where every game is listed, with Pip asking at the top. On the crossroads Pip flies most of the way (`NEAR` in `crossroads.js`) and asks for help before the visitor’s place opens.

### World facts

After every game the world is measured (`public/traits.js`): how many generations it lived, how it ended, the period of a loop, the cells at the start, at the busiest moment and at the end, how much of the board it ever touched, the known patterns left at the end (block, beehive, loaf, boat, tub, ship, pond, blinker, toad, beacon, glider, each recognised however it is turned), whether the start was a mirror image of itself, and badges for the remarkable ones: *Empty sky*, *Still life*, *Heartbeat*, *Still going*, *Methuselah*, *Glider on the loose*, *Boom*, *Wide world*, *Mirror start* and *Zoo*. The result screen shows them. The server measures the same world and sends the facts back with a shared game; they are not stored, because they can always be measured again from the stored drawings. They are facts about the world, never about the player. Which of them a world’s NFT carries is for the Assembly to decide (Charter, Part VIII).

### What is measured, and what is not

As much as possible about worlds; as little as possible about people. A world’s facts can be measured and checked by anyone, so the game measures all it can. A person’s data is the opposite: the GDPR allows only what a purpose needs (Article 5), the EU Charter of Fundamental Rights protects personal data and children (Articles 8 and 24), and nothing about anyone under 18 is collected at all. No profiling, no fingerprinting, no tracking. The playful parts follow the same line: badges belong to worlds, nothing counts streaks or rewards coming back, and saying no is always as easy as saying yes.

The milestone the game is in is `MILESTONE` in `public/config.js`, and the server reports it at `/api/chain`. Moving from Alpha to Beta is a matter of settings: see [The chain](#the-chain).

## The meta concept

Life is a paradox, and this game is life itself. Its music has three parts: **Slovakia is the soul** (a Dorian line with a raised sixth, as in Slovak folk songs), **Czechia is the heart** (the bright major of the bells), and **the music itself is the brain** (a Game of Life board picks which notes sound). The end credits dedicate the game to *The Ghost* on Netflix.

On the battlefield, the machine and the humans play against each other. The AI knows each board's starting world, predicts from what is drawn, and has its own public leaderboard next to the human one. Each side is judged by whether it guesses right, so the game is one small democracy between machines and people.
