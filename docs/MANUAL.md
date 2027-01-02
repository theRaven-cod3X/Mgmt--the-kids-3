# PIP the Bot LLM: the manual for grown-ups

*Looking for the kids' page? It is the [README](../README.md).*

*Long live democracy. Long live the play. Long live Cosmos.*

*Made with love, R.P.T.P* 🙏❤️

A small game about guessing the future. You draw, you make a prophecy, and Beep, the game's AI, bets the other way. Then the board plays itself out, and Pip, a little ghost with antennae, tells you how your world went. Whatever happens, you walk away with a mosaic that nobody else has.

The game is named after its guide, Pip the Bot, who talks through a large language model (LLM). Underneath, it is Conway's Game of Life. It will live at **gameoflife.digital**.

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

**Choose how to play.** On Home, *Play* asks who is playing. Use *Choose player* and enter your PIN, or start with *New player*. Player setup checks that you’re 18 or older on this device. The 14 short games under *Pip’s games* also work without a player, and then nothing is saved. You can play against Beep without an online account.

On your first visit to Home, Pip flies from Mars past Earth and over the city to a lighted window. The five scenes last about 18 seconds. You can skip the film, pause it, go back or open the transcript. It starts silently. Press *Music* for a lullaby made from Pip’s boards. After the invitation, choose a language. A direct link still opens the page you asked for.

Home and Settings both have *Opening film* for a replay. With reduced motion or *Bigger and slower*, use *Next* to turn the still pictures at your own pace. When a new adult player finishes setting up, Pip gives them a short personal welcome. *Play* takes them straight to the game.

0. **The main game starts at once.** *Play* opens *One shared world* over the whole screen: you and Pip play against Beep, you draw with patterns, and the board grows after every round (section 7 has its rules). The leaderboard and Pip's games are links under it. *Game menu* holds everything else: how it works, practice, and *Other ways to play*, which the steps below describe. There you play one match against Pip, who draws on your board too, play the classic game against Beep, or choose *A human* to predict the outcome of an existing board. In the second mode, you skip drawing. Choose a built-in board, one of your own earlier games or, when eligible, a public board from the gallery. You see the starting position before making your prediction.
1. **Draw on the small square.** The board has 8 rows and 8 columns. Tap a cell to bring it to life and tap again to switch it off. Hold and drag to draw a line. The *Eraser* clears what you drag over (so does the right mouse button on the shared world and in the garden), and *Undo* takes one step back. Drag a ready-made piece onto the board, or tap it. On larger boards two fingers zoom and move, or use the four arrows and one finger. Use *Zoom in* for larger squares and *Fit board* to see the whole drawing.
2. **Wake it up.** Watch the small drawing run on its own for up to **6 generations**. Each generation is one step on the board. Seeing whether the drawing survives gives you your first hint. Stopping it early gives no hint.
3. **Draw on the bigger square, and wake that one up too.** Watch the 16 by 16 drawing for up to **12 generations**. That is your second hint.
4. **Make your prophecy.** The two drawings meet on a 32 by 32 board for up to **24 generations**. Choose *Life continues* or *Life dies out*. You can change your mind, or tap the same choice to clear it. Press *Play* when you’re ready. Only then does the round start.
5. **Watch.** The rules decide what happens. You can pause, resume or *Skip to the end*. Once the round starts, leaving it through the game can still finish it and count it towards your local score.
6. **Hear from Pip.** Pip tells you who won, whether life continued and how long the world lasted.
7. **Keep your mosaic.** Look for *Mosaic saved on this device*. If you see a storage warning, stay on this page and try saving again. Publishing to the gallery is a separate choice for each eligible result. See [Saving and sharing](#saving-and-sharing).

The hints are honest but incomplete. Each drawing is tested alone, and on the big board the two meet. A drawing that dies alone may be rescued by its neighbour, and two that live alone may destroy each other.

### Teams: which colour is the best colour?

Every player picks red, green or blue as a favourite colour. That is their team for this round, and their squares wear its colour on the board. The public *Teams* board counts wins and losses in shared games. The first game an account shares sets its team for the public standings. Colour never changes who lives or dies.

### Worlds that grow

Open a finished game in the gallery and press *Continue this world*, or choose **A bigger world** when a new game asks who you play against. A brand-new player can do this for their very first game. Each time the board doubles in width and height, the generation limits double too.

| World | First hint | Second hint | Prophecy |
| --- | ---: | ---: | ---: |
| 32 × 32 | 6 | 12 | 24 |
| 64 × 64 | 12 | 24 | 48 |
| 128 × 128 | 24 | 48 | 96 |

Alpha stops at 128 × 128. The earlier world’s final board fills the top-left quarter, your big drawing fills the bottom-right quarter, and your small one sits in the middle of the top-right quarter. Where two players' colours meet, a newborn square takes the colour most of its parents have. For a shared game the server remembers how the world ended; for a game kept on the device, the device simply plays it again to find out. A world grown from a game that never left the device stays on the device too, because the server cannot check where it came from.

On drawings larger than 16 by 16, drag one finger to draw, use two fingers to move around and pinch to zoom. With a mouse, use the wheel to move and hold Ctrl or ⌘ while turning the wheel to zoom. On the keyboard, use the arrows to move, Space to switch a square, + and − to zoom and 0 to fit the whole board.

### Faces

Scores are faces. A player who wins nearly every game against Beep gets 🤩, and one who keeps losing gets 😭. In between come 😄, 🙂, 🙁 and 😢. In the very middle, for an even score, sits the angel alien: a little green alien with a halo. Every player starts there and stays there for their first three games.

### The screen

- **The view** shows your current page or step. The animated background rests on Home, during play and practice, and in the credits. A device preference for reduced motion also keeps it still.
- **The game controls** stay at the top and bottom during a scored round. Scroll the middle of the screen to read longer instructions. On Home, in practice and during the credits, look for actions on the page itself. Lists such as the gallery remember your position when you go back. A new scene starts at the top.
- **A new screen arrives from where it lies.** The next step slides in from the end of the line, the step before from its start (mirrored in right-to-left languages), and a jump to another part of the game fades. The bar's arrows say which way a step goes; the menus jump; the browser's own back button goes back. Only the screen moves: the two bars stay where they are. A turn takes a quarter of a second, and taps wait for it, which also keeps a double tap from skipping a question. Nothing moves for people who asked their device for less motion, or in a browser that cannot do it yet: the new screen is simply there.
- **Home** shows Pip over the city and the message *Pip the Bot is coming.* Returning visitors see *Welcome back* without a list of names. *Play* asks who is playing: choose or create a player. The *How to play* heading opens the guide.
- **Who is playing?** A person, family animal or robot marks each player. Choose your player and enter your four-digit PIN. A player who stopped before setting a PIN must finish that part of setup first. The plus tile starts a new player. Opening the address directly returns you to Home.
- **Map** (*Mapa* in Slovak) shows places. Pick an island for Kids, Teens, Young adults, Adults or Everyone. Use *Islands* to return to the chooser. With scripts off the same destinations remain in reading order.
- **Roadmap** (*Cesta*) opens Raven’s twelve stations. **Project map** opens the eight connected topics. The Little Book’s existing `#roadmap` bookmark still opens its last page. From the game, large text stays on for the large-print Raven site. On shared pages a display choice never proves anyone’s age or opens the adult game.
- **Menu** groups the game into *Play*, *Discover*, *Raven*, *Music*, *Community* and *Settings*. Under *Raven* you can open the project map or the roadmap. Find the guide and Pip’s heroes under *Discover*, and Pip’s music and the credits under *Music*. The settings group includes language, sound, day or night, help and settings. Tab and Shift+Tab move within the open menu. Escape closes it. The age controls lead to the garden or workshop, or change the adult game’s reading mode.
- **Player** opens the local player options. After unlocking, you can get to *Your player*, *Inbox*, *Switch player* and *Log out*. Go **Home** to lock the player before handing over the device.
- **The help button** (**?**) starts a short tour of the page you are on: the page dims, one thing lights up at a time, and a card with a little arrow explains it. A player's very first drawing gets a four-card tour by itself, once per device.
- **Every button explains itself.** Hold a finger on a button, rest the mouse on it, or reach it with the keyboard, and a small note pops up next to it. Holding never presses the button. Every button of the game is also listed in [the handbook](HANDBOOK.md), which is in the game too (the little book, right after *How to play*, or `#handbook`).
- **Pip the Bot** floats in the bottom corner for adult players (on the right in English, on the left in right-to-left languages). Pip himself is always white; only the **ring** around him changes with the game: a **silver** ring while nobody is playing, before a team is chosen, or when Beep keeps winning; a ring in the player's **team colour** most of the time; a turning **rainbow** ring when the player has just won or wins nearly every game. Tap him to chat. On each device he has his own made-up name, such as *Pip #7K3Q*: four random characters made there once, not a fingerprint of the device.
- **The inbox** (*Inbox* in the top menu) holds everything Pip and the player said to each other. Pip leaves notes there at moments that matter (the first game, a change of face, the first world grown), and a red number shows unread ones. It is kept on the device, one thread per player, and goes when the player is erased.
- **The bottom bar** changes with the round. While drawing, use *Wake it up* and watch the full preview before going to the next level. Use *Random*, *Clear* or the zoom control beside the board. When it’s time to predict, *Play* becomes available after you select an outcome. During the run, use *Pause*, *Play* or *Skip to the end*. After the result, you can visit the gallery, watch again or start another game.
- **In the gallery every picture can play.** A round button sits in front of each mosaic: press it and that world runs from its start, right in the picture; press again to pause. One world plays at a time, and when it ends the mosaic comes back. Tapping the picture itself opens the game, where a play button floats above the bottom bar for the bigger board.
- **Every question has the same frame.** On the way into a game the player answers one small question on a screen: *Step 3 of 10* and a row of little bars at the top (green behind, orange now), a small red *Cancel* beside them, a drawing, the question, and the answer as **picture cards** to tap (a tick marks the choice; where several may be picked they are numbered 1, 2, 3) or as **four squares** for four digits. Going back and going on are never buttons in the page: they are the bar's own arrows, orange *Back* on the left and green *Next* on the right, in the same place on every screen. *Next* shows a padlock until the question is answered, and tapping the padlock says what is missing. A question that may be left unanswered has a small *Skip* between the arrows. The same arrows serve the choice of opponent, the lists of boards, the player's own pages.
- **Who is a robot and who is not is drawn, not only written.** Beep, the game's own AI, is a square-eyed robot; a player who is an AI is a round-eyed one; people and family animals have their own faces. Every board in *Choose a board* carries the small face and name of whoever drew it, and the planet marks boards from the world's gallery.
- **Colours mean something.** Continuing is a bold, solid green button (or the green arrow). Cancelling, ending and leaving (*Cancel*, *End game*, *Log out*, *Sign out*, *Exit*) are always a wine-coloured button with a dark red border and white words, by day and by night. Orange italics mean something is in progress or not ready yet.
- **Local privacy.** The gallery’s *This device* filter, local scores and board choices use only the unlocked adult player. Switch players to see another profile’s games after entering that player’s PIN. Anyone can still see games published in the public gallery.

### Creating a player

It takes ten small questions, one on a screen, each answered with a tap or four digits. The first five are about the player; the player is made at the fifth. *Back* returns to any earlier question with its answer kept.

1. **Who is this player?** A human, or a family animal: cat, dog, snake or mouse (their human answers for them).
2. **What year were you born?** The year stays in memory. Someone who turns 13 or 18 this year also answers whether the birthday has passed. Only adults continue with these questions.
3. **What is your favourite colour?** Red, green or blue: the player's team.
4. **How should this player be remembered?** Anonymous (picked to begin with), public, or, for adults, crypto; more than one may be picked. The `?*!` button explains the three.
5. **Pick a nickname.** It has to be kind: rude, disguised or pretend names are refused, and the game offers a friendly made-up one instead, such as *Brave Owl 42*. It may be left empty unless the profile is public.
6. **Are you a person?** *I am a person* or *I am an AI*. Where the server has Cloudflare Turnstile switched on, the check runs under the first card.
7. **Choose your PIN.** Four squares, typed twice. Easy ones such as 1111 and 1234 are refused. The page moves on by itself at the last digit.
8. **What matters to you most?** Parents, family, friends, love, animals, planet Earth, peace, health, freedom, knowledge, fun or money: up to three, in order. It is the only question the game asks about the player's mind, and it can be skipped.
9. **Share your answer?** *Keep it to myself* is picked to begin with. If you opt in, your first choice and age group accompany a result you later confirm for publication. The gallery leaves those two fields out. Check the separate public nickname setting before sharing.
10. **Keep your player.** *This device* keeps your local profile. Press *Start playing* to continue. If you want to share a result later, expand *An account* and use an available sign-in method. The choices can include Google, MetaMask or a name and a password. *Allow sharing* starts off for a new player. A Cosmos wallet is optional.

A player who stopped half-way is asked only for what is still missing the next time they are chosen. The same pages, without the step counter, are how a player later changes their PIN, their answer or how they are kept, from *Your player*.

Players made before teams existed are asked for a colour, and if need be a kinder nickname, on the *Your nickname and colour* page before their next game.

### The little book

*The little book* (`#manual`) is the game's manual in seventeen short pages: how to play, the handbook (every button, explained: the top of the screen, the bottom bar, Pip and the pop-ups, the gallery and growing worlds; `#handbook` opens it there), the idea behind the project, the teams, growing worlds, faces, fair play, the DAO, privacy and the road ahead (`#roadmap`). The About page and the settings link to it.

### The end credits

Open *Credits* from Settings or after a game. The chapters introduce Pip and Beep, the music, the muses and the seven dedications. The names express thanks and imply no endorsement. The ending visits two people and Bonnie at home before Pip heads back into the stars. Open *After the credits* for one last exchange with Beep. *Music* plays a local arrangement of the heart board dedicated to SAUL.

Read the full text below the picture or move between chapters. Closing the credits returns to Home and locks the player. To write about a hero of your own, open *Pip’s heroes* as an unlocked player and choose *My hero*. The answer stays on this device.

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

### You against Pip
Pip is the opponent of the main game, and he draws on the same grid as you.

- **Your squares** keep your favourite colour. Their block style (a dot, ring, diamond, cross, stripe or bars) changes with every match. Pip's squares are always orange ghosts.
- **Each drawing round:** when you press *Wake it up*, Pip adds his squares to the empty ones. He never uses more than you did. Then both colours run together. Change your drawing and he answers again.
- **The prophecies:** Pip makes his before you make yours, and shows it when the board starts. You may both say the same.
- **The points:** there are three ways to score.
  - *Prophecy:* 10 points for each of you who is right.
  - *Squares at the end:* 10 points shared out by how many squares each of you holds.
  - *Your life that survived:* up to 5 points for you alone. If you hold as many squares as you drew, you get all 5; half as many gives you half. So you can beat Pip although he holds more squares.

  The most points win, and equal points are a draw.
- **How he thinks:** he compares six ideas and looks four generations ahead. He learns nothing about you. Colour never changes which squares live or die.

In the gallery, a match opens with both colours at the start and at the end, the squares each side held and how much of your life survived.

Matches against Pip stay on this device. They cannot be shared and do not count on the leaderboard. The rounds of the main game are not kept.

### You against Beep

Your opponent is Beep, the game's AI. Beep's strategy is simple: whatever you say, Beep says the opposite. If you prophesy that life continues, Beep bets that it dies out.

Neither of you decides who wins. The board does, by fixed rules, from nothing but your two drawings.

Pip has built-in lines for local results. If you choose to publish a result, a server with AI enabled can also request a comment from Pip. The board decides who won before any comment is written.

### One main game

Everything here is built around one game: **the Game of Life, with Pip, against the world or against Beep**. That is the main game. Every player can play it, it needs no account, and it stays on the device. *Play* opens it directly. Other opponents are in its *Game menu*, under *Other ways to play*.

To play **online** against boards drawn by other players, sign in under *Keep your player* and select *Allow sharing*. This makes individual results eligible for review. You still decide which games to publish. Your own earlier boards remain available to you after you unlock your profile. Browsing the public gallery and replaying its worlds require no publication.

**Pip’s games** (`#games`) includes Flappy Rocket, the zodiac challenge and seven games from the film. Open *Leaderboard → Pip’s games* (`#leaderboard`) and use the selector or arrows to switch games. *Local* shows the current player’s ten highest scores per mini-game. Each unlocked adult player has a separate collection. Guest scores last only for the current visit. Home, switching players and leaving the page clear the guest collection.

**Flappy Rocket** has seven levels over 700 game kilometres. Each whole kilometre earns ten points. Remaining hearts break ties. A crash ends the flight at the distance reached. The turn-based Meteor flight puzzle is a separate game. At the all-ages crossroads only the best manual flight of the visit is remembered, with no transfer to an adult profile.

**Scoring** starts at 100 for the puzzles and drops by 10 per mistake to a minimum of 10. Both alignment quizzes award 100 for completing a round, regardless of the answers. The main Game of Life keeps its existing standings for wins against Beep. Practice rounds remain unscored.

**Global** shows up to twenty shared results per game. A signed-in adult with *Allow sharing* can review a score and choose *Share*. Only the best shared score for each mini-game appears, under a generated name. For Flappy Rocket, only the latest flight of this visit can be shared. The server checks its moves by replaying the flight and discards the moves. The other mini-games send only a score, checked against that game’s scoring rules. No quiz answers, zodiac details or player names go with these scores. Choose *Global → Remove my score* to withdraw a result while keeping the local score. The main game uses its separate gallery sharing controls.

### Against a human

The other player made their prophecy when they drew the board. You make yours without seeing how it ended, and the board decides between you: one of you wins, or it is a draw because you were both right or both wrong. Games against humans stay on your device. They are not sent anywhere and do not count on the leaderboard, because the gallery already shows how every board ended.

### Sound

The musical note at the top of the game switches sound on or off. You can also use the sound control in *Menu*. The opening film and credits have their own music controls. The separate *Pip’s music* page waits for you to press *Play*.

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

### Playing with the keyboard or a screen reader

Every board can be drawn on without a mouse or a touch. The small drawing boards (8 by 8 and 16 by 16) are one stop for the Tab key. The arrows move from square to square, *Home* and *End* go to the start and end of the row (with Ctrl, the first and last square), and Space or Enter switches the square. The square the keyboard is on wears a thick ring that stands out of the board. Every square has a name a screen reader reads out, such as *Row 3, column 5, alive*. On these boards, + or = enlarges the squares and − or 0 fits the board. Zoom and keyboard position follow this drawing through its preview. Bigger worlds are drawn on the zoomable board the same way (arrows, Space, + and −), and it says each square's row, column and state as the keyboard moves. When the page is drawn again after a press (a square switched, a drawing woken up, *Random* or *Erase*), the keyboard stays on the same control.

While a board runs, one quiet line that only screen readers hear (`#announce`, a polite live region) says the generation and how many cells are alive, at most every three seconds; then the hint (*Alone, this drawing died out. Generations: 4.*), the prophecy as the world starts, and the result: who won, and after how many generations the world ended with how many cells alive. Touch and mouse work exactly as before. This was checked in Chromium, with the keyboard alone and by reading what a screen reader is given; nobody has played it with a real screen reader yet.

### Bigger and slower

For anyone who likes larger text or a calmer pace: **Settings → Bigger and slower** makes the words, the squares and the buttons bigger, runs every world two and a half times slower, and turns calm mode on (nothing on the screen moves by itself, as when a device asks for less motion). It is kept on the device, like the music, until it is turned off. Opening the game as **https://gameoflife.digital/?slow=1** switches it on (no age has it chosen for them) and `?slow=0` switches it off; the address forgets the `?slow=` part once it is kept.

### The season

The first screen, *Pip's games* and the sticker book show one small line: the zodiac year and where Pip is on his journey, for example *🐎 The Year of the Fire Horse. Pip is at station 6 of 12, the Snake 🐍.* On Christmas Day 2026 it moves on by itself to station 7, the Horse 🐎. It comes from `public/season.js` (the same file on every site) and is translated like everything else (`seasonWords()` in `public/stations.js`, word for word `seasonLine()` in English; a test checks). Ask Pip the Bot about the season, the zodiac or his journey and he mentions it too, and ChatGPT, when it answers for him, is told the season and that the zodiac is a story here, never a prediction.

### Pip's twelve stations

A sticker book along Pip's journey (`#stations`, from *Pip's games* and from the result of every game). There is one station for each stage of the roadmap and its animal, with the stage's phase (A0, Alpha 0.1–0.3, Beta, Gamma, Omega), a challenge for a world, and a line from Pip. A world meets a challenge by its own measured facts (`public/traits.js`), never by anything about the player:

| Station | Animal | Phase | A world that… |
| --- | --- | --- | --- |
| 1 | 🐀 Rat | A0 | ends with an empty sky: every cell goes out |
| 2 | 🐂 Ox | A0 | freezes into a still life |
| 3 | 🐅 Tiger | A0 | still has a glider flying when it ends |
| 4 | 🐇 Rabbit | A0 | starts as a mirror image of itself, or the same turned half way round |
| 5 | 🐉 Dragon | A0 | booms: at its busiest twice the cells it started with, and at least twenty more |
| 6 | 🐍 Snake | A0 | is still changing at its generation limit |
| 7 | 🐎 Horse | Alpha 0.1, 0.2 | ends in a heartbeat, a loop that repeats for ever |
| 8 | 🐐 Goat | Alpha 0.3 | leaves a zoo: three or more kinds of known shapes |
| 9 | 🐒 Monkey | Beta 0.4–0.6 | is a methuselah: 20 cells or fewer at the start, still changing at its generation limit |
| 10 | 🐓 Rooster | Gamma 0.7, 0.8 | is a wide world: a quarter of the board alive at some time |
| 11 | 🐕 Dog | Gamma 0.9 | was a prophecy you got right |
| 12 | 🐖 Pig | Omega 1.0 | (all eleven other stickers) |

The station Pip is at now is marked *Pip is here*. A sticker belongs to a world the player made on this device (games against a human are left out, as someone else drew the board) and stays with the first world that earned it; the book is kept with the player on the device and nowhere else. The result screen names the stickers a game just earned. Stickers are worth nothing, never run out, and nothing asks anyone to come back for them: no streaks, no timers, no rewards. `test/stations.test.js` checks that the stations follow the roadmap and that every challenge can be met by a real world.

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

Four details are particular to this game.

- **The board wraps around.** A pattern that walks off the right edge comes back on the left. The same goes for top and bottom.
- **Where the drawings land.** The small drawing sits on the left of the big board and the large drawing to its right, two empty columns apart. They do not touch at the start, but anything that grows will soon reach the other.
- **When a game ends.** The [generation limits](#worlds-that-grow) are maximums. If the board empties, life has *died out*. If the board freezes or repeats with living cells, life *continues*. In either case the run can end early. Otherwise, any cell still alive at the limit means life *continues*.
- **Colours.** Each player's squares wear their team's colour. A newborn square takes the colour most of its three parents have; if all three differ, it takes the colour of the first parent in reading order, from the top left. Colour never changes who lives or dies, so a game ends exactly as it would in black and white.

---

## 3. Players, friends and the gallery

**Several players, one device.** Each tab starts with all profiles locked. Choose a player and type their PIN. Home, *Switch player*, reloading and leaving the page lock the profile. Changing tabs alone leaves it open. Go Home before passing the device to someone else. If another tab changes that PIN or removes the profile, the game returns to Home. Each player’s nickname, colour, kind, age group and answers belong to their own profile.

### Saving and sharing

The game saves each scored result locally first. **Publishing takes a separate confirmation for each result.** Watching it again, starting another game, leaving the round or reconnecting to the internet does not send it to the gallery.

1. **Check the save.** *Gallery → This device* shows only the unlocked player’s local games against Beep. Clearing browser or app data can erase these copies. If the game warns that changes could not be saved or will last only until you leave, keep the page open, check available space and storage permission, then press *Try again*. The game withholds Share until the local save succeeds.
2. **Enable the choice.** Sign in to an adult account and turn on *Allow sharing* in *Your player* or under *Keep your player → An account*. A game against Beep needs at least three live cells across its two drawings. If the earlier world was private, its continuation stays local too. For a public continuation, the server must still be able to find the shared parent. Practice and games against a human stay local.
3. **Review the result.** Press *Share* on the result screen. The preview names the public game details and shows your player name. A public profile can show your approved nickname and number alongside the game. With a private profile the leaderboard uses a generated name, which can still link your results. If you see *Crypto profile*, that status is visible publicly. Read *Also sent privately* for the language and any verified wallet address, answer and age group included with this result. See [What the game knows about you](#5-what-the-game-knows-about-you).
4. **Decide.** *Keep private* has focus first. Choose it or press Escape to cancel. Press *Share* in the dialog to publish this result. The server checks the game and can ask AI for Pip’s comment. Only shared games count on the public leaderboard.

Look for *Mosaic saved to the gallery*. If the connection breaks after sending, the game may be unable to confirm publication. **Check the gallery before trying again.** There is no automatic retry. Turning off *Allow sharing* leaves earlier publications in place.

**The public gallery.** Open a mosaic to see the starting drawings, prediction and outcome.

**Reporting.** Anything in the public gallery can be reported: open a world and press *Report* (⚑), and choose whether you report the world or the nickname shown with it. On the leaderboard, a nickname that a player chose to show has a small ⚑ beside it. The card asks one reason (illegal, hateful, sexual, personal data, spam, something else), up to 300 characters of your own words if you like, and your word that you report in good faith. It asks for no name and no e-mail: you get a report number such as `R-ABCD2345`, which stays on your device, and the About page can ask later what was decided. Once three different people have reported the same world or nickname, it is hidden from everyone until the owner has looked; he then keeps it (it is shown again) or removes it, and the decision is written down. A hidden nickname is not shown anywhere (the leaderboard falls back to the made-up name) and is not approved again while it stays hidden. For an answer by e-mail, write to the contact in section 5 with the report number. This is the notice and action the EU's Digital Services Act asks of a service that keeps what people share (Art. 16).

**Inviting a friend.** The Invite page gives you a link to send, along with your score against Beep, and the same link as a QR code a friend can scan straight from your screen. The code is drawn on your device; nothing is sent to make it. Your friend gets their own player on their own device.

**Inviting a friend to one board.** On the same ticket, choose *Public online*, *Private offline* or *Private online* and pick one of the twelve games. For games 8 to 12 your friend starts on the same board as you; each of you plays your own round, and there is no live multiplayer. An invitation never carries your profile, moves, score or chat.

- **Public online.** Copy the link, share it or show its QR code. Anyone with the link can use it, again and again. It holds only the game and, for games 8 to 12, the number that sets the starting board.
- **Private offline.** A short code such as `PIP-1C-1TP1-ZD9M` for a friend nearby, typed into the game on their own device. No account and no internet needed; anyone with the code can play that board.
- **Private online.** Both adults sign in on the website. Type your friend's player number and press *Create invite*. The link holds only a random code: only that player can open it, once, within 24 hours. *Cancel invite* takes it back; a new private invite replaces the old one. The server keeps a digest of the code, never the code itself.

**Joining a game.** Follow the link, or open *Invite → Join a game*, paste the link or type the code and press *Open invite*. Where the browser can, *Choose a QR image* reads a saved QR code; the camera is never used. Rounds played from an invitation are not saved.

**The leaderboards.** There are four, and you switch between them at the top of the page. *Teams* is this round's race: red, green and blue, each with its wins and losses against Beep and a face for how it is going. *Humans* ranks the world's best random guessers by wins, each with a face, and shows what matters most to players. *The AI* is Beep's record: the world against Beep, and how Beep fared when betting that life continues and when betting that it dies out. *The game* is the game's own standing: the makers' own rating in stars (three out of five for now), whether the world or Beep is ahead or the two are in balance, and the prize, a medal that starts as bronze; when enough of the world has played it turns gold and the winners are announced. That part is coming soon. Below it come the answers to what matters most.

Players appear on the boards as *name_number*: a made-up name such as *GoldenHydra*, or their own nickname if they chose a public profile, joined to their player number, as in `GoldenHydra_0_043617`.

**Player numbers.** Before a player is made, the server hands out a player number such as `0_483268`: a series, an underscore and six digits, picked at random within the series. The database refuses a number it already holds, so no number is ever handed out twice, and a new series starts long before one fills up. The number says nothing about the player. It belongs to the first player tag that sends a game with it, so nobody else can use it.

**The opening.** A local preference remembers that the film was watched or skipped. Returning visitors get a short welcome with no player names. Clearing or blocking browser storage can bring the film back. Pip’s other sites show a shorter arrival without saving who visited or whether it played.

**Languages.** After the opening film, Pip offers a one-tap choice from the languages your browser prefers. You can also choose **All languages**, search by name or code, or open a group and compare the same line in each language. Go back within the picker without replaying the film. Only your final choice is saved on this device.

**Use device region** is optional. If you select **Allow once**, Pip reads the regional part of the browser’s language setting for a shortlist. A device set to English with the Slovak region, for example, can suggest Slovenčina. It can’t tell where you are. There is no GPS prompt, IP lookup, device fingerprint or saved region. Cancel to choose manually. If your browser supplies no useful region, every language is still available.

**Available voices.** There are thirty-five human ones, grouped by family, from English, German and Czech to Chinese, Hindi, Swahili and Tagalog. Arabic, Hebrew, Persian and Urdu turn the whole layout to read from right to left, while the game boards stay as drawn. The language control under *Menu → Settings* offers a short list and **All languages** for search and every group. The rest of the world's major languages are listed by family as waiting for a translator. The four animal languages are **Meow**, **Woof**, **Hiss** and **Squeak**. They are English with a wag in it, so the human holding the phone can still read everything, but the planet now brings gifts to kittens, puppies, hatchlings or little mice, players become cats or dogs, and Pip congratulates a good dog.

**Players who cannot see the screen.** The game is not ready for you yet, and the language page says so in large letters. We are working on it.

**Family animals.** A player can be a human, a cat, a dog, a snake or a mouse. *Planet Earth* is listed too, with a big question mark: coming soon. Their human answers the age question for them.

**A key or a sign-in, if you want one.** The game keeps no e-mail. If you want, you can sign in with Google, MetaMask, or a name and a password, which is optional and lets you share your games (section 5), or connect a Cosmos wallet (Keplr or Leap). A shared result may include a connected wallet after you have proved ownership by joining the DAO. You can also skip both and just play on your device.

### Before signing for the DAO

Open **Cosmos wallet → Review DAO membership** to see the full address
and whether the game also publishes membership to a chain. A public entry
includes the address, public key, display name and join date. **Check the
public listing** only reads the list. The [membership guide](DAO.md#review-a-wallet-before-joining)
explains the separate choices to join, reconnect or withdraw. The wallet
signs a free message. You can play without signing.

### Pip’s world jury

Unlock an adult player with a PIN. After the optional Cosmos wallet questions,
open **Pip’s games → Pip’s world jury → Play**. No sign-in, wallet connection
or purchase is needed. The game also opens from **Keep your player → Cosmos
wallet**. To play with a saved solo mosaic instead, choose **Practice with this
world** on the result screen or under **Your player**.

1. Read the story and the three counts. The small square in the picture shows
   the mosaic. The scene around it shows what Pip imagines.
2. Predict **True** for at least 15 yes replies, **False** for at least 15 no
   replies or **Contested** otherwise. Choose with a tap or the arrow keys.
   Press **Play** to reveal the verdict and **Next** to continue.
3. Each correct prediction lights a star. The world's rank is separate. Its
   latest generation count earns one point per generation. Each true story
   adds ten, each contested story five and each false story zero.
4. Open **Revision history → Check the links** to check the thumbnails on your
   device.
5. To take a picture home, open **Save a practice card**. Pick Pip’s house,
   heart or rocket. Each cover uses the final mosaic and the same score.
   Review the picture, then choose **Download picture** to keep a PNG on
   your device. Anyone with access to that file can see the mosaic and
   score. No picture goes to the game server. **Replay** starts a new game
   and **Done** takes you back.
6. Choose **Try an Assembly appeal** to see how the contested story could
   change. Check the three ballot counts, choose an outcome and press
   **Play**. Look for the round where a single abstention makes the
   difference. The next round starts again from the jury’s original
   decision. **Back** and the final **Done** return to your original
   results. Your stars and practice card stay the same.

Practice uses fictional juries. It casts no vote, creates no token and adds
nothing to the leaderboard or a wallet. Leaving the exercise discards the
answers and stars. Any picture you downloaded stays on the device until
you remove it. A saved game stays where you left it. Read the
[DAO example](DAO.md#try-pips-world-jury) for what the check covers.

---

## 4. Who can play

The game is for adults: players aged **18 and over**.

A visitor who is under 18 sees Santa bringing Pip. The page offers **Pip's garden** (malign.me) for children under 13 or **Pip's workshop** (malign.tech) for ages 13 to 17. Only the chosen destination stays in memory. A direct visit or a refresh shows both choices. There is no countdown.

The leaderboard and the gallery ask a guest for the birth year, and so do the grown-up pages around the game (`dao.html`, `tokenomics.html`, `books.html`, `codes.html`, `forum.html`, `project-guides.html`, `wiki.html`, `patrons.html` and each patron’s page, `senate.html` and each senator’s page, `chamber.html`, `office.html`, `community.html`, `support.html`; `age-door.js`). In the chamber, the back office and Pip’s Love Pool the same answer opens the rest of the page. It is one question in one look, only for players of 18 and over, and nothing is saved. Without scripts those pages stay open to read.

Age is self-declared. A link or a view preference cannot prove age. The check creates no youth account or local profile. No birth year or youth answer goes to the server. Only an adult profile opens the game's chat, account and donation screens.

---

## 5. What the game knows about you

**Who answers for your data.** The controller is **R.P.T.P**, who makes this game. Write to **privacy@gameoflife.digital** about your data, your rights or a report. Both are one setting, `PRIVACY_CONTACT` in `public/config.js`, which the About page shows.

**Kept on your device only**

- The step reached in the optional adult Cosmos wallet quiz. **Yes** moves forward one question. **Not sure** shows an explanation and leaves the step unchanged. **No** stops the quiz. You can play without a wallet. These answers never sign anything or join the DAO.
- Local profiles, including nickname, colour, age group and eligibility to play. A result you share gives 45 and over as one group. Practice discards the age answer and the board when you leave it. The game uses no device fingerprint.
- Your language choice (it is also sent with each shared game, so Pip can answer in it)
- A local copy of your past scored games. The game shows your private results only while your profile is unlocked. The PIN guards access inside the game. Use separate operating system profiles for stronger protection of data on a shared device.
- Your messages with Pip the Bot (the inbox), and Pip's made-up name for this device
- Which short introductions this browser has already shown, so that each one appears once
- Your answer to "who is your hero, and why?"
- On Pip's sites (malign.io, .me, .tech, .shop): only three words, each after a tap: *night* or *cream* from the moon and sun button, whether the Christmas look is on, and the language chosen with the flag, so they follow you from page to page
- On Pip's sites and in this game, after a tap on the Christmas tree button: the year and *on* or *off* (for example `2026:off`), so your Christmas choice lasts until the year ends. A tap outside the holidays (24 to 31 December) that turns it off keeps nothing
- Your settings (language, music, day or night, *Bigger and slower*), whether the opening was seen, your sticker book and the numbers of reports you sent
- On malign.io, up to six people of a family can each make a passport on the same device, each with their own PIN; what is kept for each is the same as for one, listed next.
- On malign.io and on malign.me/makers/, if you make **Pip's passport** (malign.me/makers/passport.html; malign.io/passport.html forwards there): your language, your age group, the animal and element of your birth year, a made-up name that Pip offers (you type nothing; its two words say nothing about your own sign), how you want the passport kept (grown-ups only; a wish, nothing is sent while the visitors' board is closed), your stamps (earned by landing and by playing the small games on malign.io; they are marks in the passport, not a record of what you tapped), which of the seven presents you ever caught on the flight (small squares in your pattern), the colour and flag of your rocket, your secret knock with Pip (eight beats, on or off, never the exact moments of your taps), your own melody (sixteen beats, each one of five notes or a rest), your stamps from the garden and the workshop, up to six small pictures of your garden's worlds (16 by 16 squares, on or off; each hangs there after your own tap and goes with *Take it down*), and a salted, slow hash of your four-digit PIN. Your age in years is used once on the page to turn the zodiac wheel to your animal and to find the age group, and is never kept or sent. You are not asked for a birth date, only whether your birthday is before or after Chinese New Year. Animal and element together tell your birth year, which is why the element stays on malign.io, behind the PIN. The passport button at the top of malign.io shows the made-up name, the animal, the age group and the stamps without the PIN; the element is shown only after it. *Forget me* removes the passport
- On malign.me/makers/, if a grown-up locks their **Journey of Life** (malign.me/makers/bazi.html; malign.io/bazi.html forwards there): the birth date, time and place they gave, or the animal they picked, their choices and their journal, in one box locked with a password of their own. The password is not kept and cannot be reset. Before that, and for anybody younger, nothing of the journey is kept: it is gone when the page closes. A journey that was locked on malign.io moves here once, still locked, in the part of the address after the #, which no server receives. It is never sent, never on a public card and never given to an AI; only the four pillars go to one, if the grown-up asks for that (*Ask AI about your chart*, below). *Delete my kept journey* removes it, and so does forgetting the last passport. *Save a copy as a file* makes a file on your device that is not locked.
- On malign.io, once you answer the age question or turn the zodiac wheel, with or without a passport: the age group alone (kids, teenagers, young adults or adults), so that a child's device is never shown a page meant for adults. It holds no number of its own and says nothing else about you. A younger age group always replaces an older one; only opening a passport with its PIN can raise it
- On malign.io and malign.me/makers/, once either of them keeps an age group or a passport: a pair of keys of the site's own, the other site's public key, how often the pilot in the seat changed, and the random number of a passport that you forgot, until the other site has forgotten it too. With these the two sites keep the same passport: when you arrive from malign.io, once a day, and when you go back after a change, the page goes to the other site and straight back. The passport travels in the part of the address after the #, which no server receives, and it is sealed, so your browser's history shows nothing of it. *Forget me* removes it on both.
- On malign.io, once you open the passport page or have a passport: a copy of malign.io's own pages, scripts, pictures and fonts, and the languages you used there, so that the passport works without a connection. The copy of the pages is the same for everybody and holds nothing about you. It is not made for a visitor who only passes by. *Forget me* removes the passport and leaves this copy; clearing the site's data in the browser removes both
- On the grown-ups' bookshop (shop.gameoflife.digital) and the front page of the game (gameoflife.digital): the day it last asked malign.io which age group your device keeps, and that age group if it is kids or teenagers. To ask, the page sends you to malign.io and straight back once a day; what followed the game's address, such as an invitation, waits in this tab and is not sent; the answer is the age group alone and travels in the part of the address after the #, which no server receives. While it keeps kids or teenagers it asks on every visit, so *Forget this* on malign.io's passport page counts there too
- On Pip's garden, workshop and shops (malign.me, malign.tech, malign.shop and their idea boxes): the day the site last asked malign.io which age group your device keeps, and that age group. To ask, the page sends you to malign.io and straight back once a day; the place on the page you were going to waits on this device until you are back and is not sent. If malign.io keeps none, you stay on malign.io, where Pip's introduction asks your age (the muses' pages at malign.me/makers/ send you back to read on instead, without asking your age)
- In Pip's garden and workshop (malign.tech), and on malign.me, if you have Pip's passport: its animal and made-up name as well, so that Pip can greet you there. They come back with the age group, in the part of the address after the #, which no server receives. An animal with a young age group can still hint at a birth year, so they go to these two sites only. The site asks again once a day and whenever you fly in from Mars; after *Forget me* on malign.io, its copy goes at the next question, or at once when you clear the site's data in the browser
- In Pip's garden and workshop (malign.tech), and on malign.me, only if you have Pip's passport: one yes or no for each of eight games (the garden, the workshop, the shared world and five small games), next to the made-up name, and a note that a new one waits to be told. No score, no time and no count. When you tap a link to Mars or the passport, or when the site asks for the age group, they go to malign.io in the part of the address after the #, which no server receives, and become stamps in the passport of that name. Another pilot's marks are dropped when a different pilot lands
- In Pip's workshop (malign.tech): the numbers of the puzzles you solved, from 01 to 12, and nothing else. *Forget my solved puzzles* removes them.
- In Pip's garden (malign.tech/garden/), and only after a tap on *Keep this world*: the garden's worlds (the board, its mosaic, the step, the friends' animals and the stickers; never a name). *Forget* removes one. Worlds and named planets that you kept at malign.me, the garden's address until this move, are carried over once, the first time you open the garden: they travel in the part of the address after the #, which no server receives, and malign.me forgets its copy when the garden has them. The garden also keeps a note that it has looked

**Signing in online is optional.** The PIN opens a player on this device. The device keeps a PBKDF2 hash with a random salt for each four-digit PIN. Locking a player and signing out of an online account are separate actions. Where enabled, Cloudflare Turnstile checks new players. We keep the verdict and time only for a registered account. Registration also records a random player tag and number, sign-in method and the dates of creation and last sign-in. Each sign-in method has its own safeguards.

- **Original Google sign-in.** Google checks the password and two-step verification. The game saves a keyed hash of the Google account number. Continue with this button for existing games.
- **Firebase Authentication for adults.** This optional sign-in opens a separate window. Confirm you are 18 or older before connecting to Google. Choose a verified email and password, or Google. Google stores sign-in details, including the email address you use. The game checks a signed proof that can contain contact details. It keeps a keyed hash of the Firebase user ID. Using Google through Firebase opens a separate game account. No accounts are linked by email. The account screen says which key holds which games, and this device remembers the key you used last; that note is never sent.
- **MetaMask:** the wallet signs a plain message (Sign-In with Ethereum); we keep a keyed hash of the address, never the address itself.
- **A name and a password:** we keep a keyed hash of the name, and one-way (scrypt) hashes of the password and of a recovery code that is shown once. No e-mail is asked, so the recovery code is the only way back. Ten wrong passwords for one name make it wait a quarter of an hour; that count is kept in memory only.

Sessions last 30 days and only their hash is stored. Changing the password, or using the recovery code, signs out every other session. Nobody is fingerprinted.

**The forum and the wiki** can sign an adult in with this account (OpenID Connect). Choose your player and enter your PIN to see the alias the game will send to the requesting site. Check the site name, then sign in or go back. The forum and wiki each get a different alias, account number and placeholder email address. The game keeps your leaderboard name and number out of these sign-ins.

**Your private gaming profile**

- Open *Your player → Private gaming profile → This device* for totals from solo results in the last 50 saved games, including offline play. The game skips two-player results. Older boards may have no measured badges. Practice leaves no history.
- *Private backup* lets a signed-in adult review and save a single snapshot of games, wins, generations and counts of world badges. It contains no drawings, identifiers or play dates. Saving replaces any earlier snapshot on this account, including one from another device. Anyone with access to this game account can read it. You can erase it separately.
- **Named planets.** A player can name the planet of a finished shared world and save it. For an adult who is signed in, the game account keeps the name and the number that draws the planet, for at most 24 planets. Only they can see them, the account's download has them, and they go with the account or with *erase all results*. Without a sign-in, and always for children and teenagers, they stay on the device and nothing is sent
- **The visitors' board (built, not open).** When the owner opens it, a signed-in adult can put one card on a public page of the adults' site. The account then keeps what the card shows and nothing more: a chosen username or none, a random number, and only if ticked the animal, the stamps and how many hidden stars were found. No date is kept. The ticked facts come from the passport in the part of the address after the #, which no server receives; nothing is sent before *Publish*. The username goes through the same check as a public nickname, which may ask ChatGPT. *Delete my card*, *erase all results* or erasing the account removes the card, and the account's download has it. Children and teenagers have no way to it. While the board is closed, the server keeps no cards
- *Crypto profile · NFT* shows an off-chain draft for eligible shared boards. It contains world IDs, proof history, revision counts, rank and measured game facts, with no account fields, addresses or timestamps. IDs and proofs still point to public worlds. Keep this preview private. Nothing here mints, pays or signs a transaction.

**What happens when you confirm Share**

- The game uses your signed-in session to send the two drawings, your prediction, language, team and, for a continued world, the earlier world’s ID. A local PIN stays on the device.
- The server gets your tag and player number from your account. It checks the drawings, runs the rules, calculates the result and mosaic, and records the time. It uses the team from your account’s first shared game for the public standings.
- After you share, the server keeps measurements of that board with the game. Open **Your player → World collection** or **Keep your player → An account → World collection**. The first tap reads your private totals and badges. **Shared world details** reads individual games separately. Older games may have no measurements. Deleting a shared game removes its measurements. This private summary does not change who can see your shared games in the gallery.
- After the adult wallet quiz, eligible games show a **World NFT preview**. Choose a revision to see its badges. The list reads up to 5,000 recent games. For larger accounts the list leaves out revision links. Use the private account download for the full history. Closing the collection clears it from the screen.
- Choose **Replay this history** to rebuild the boards from this player’s drawings on this device. Pick a picture to revisit that revision. Pip checks the pictures, counts, badges and available game fingerprints. Some older games have a private timestamp, so only a partial check is possible. If a drawing is missing, try the device where you played. A mismatch stops the replay. A match does not establish ownership or mint a token.
- Your private gaming profile counts new results you share from the adult game while signed in. Your account download shows correct predictions, original and continued worlds, generations, endings, badges and how many games you shared with a verified DAO wallet. Older results stay as they were. Deleting a game removes its contribution. Erasing all shared games clears the totals. Leaving the DAO clears the wallet count. Your profile stays off the blockchain.
- A signed DAO wallet linked to your account can give you a private preview of an eligible world’s history. One starting board has one history. The preview stops when a continuation is missing, branches or fails the growth checks. It does not publish to a blockchain, mint a token or charge a fee. The private account export includes the preview separately from your account details.
- Public game dates and DAO membership dates show the UTC day. Your private export retains precise times. Anyone can see your shared drawings, prediction, outcome, mosaic, team, any parent world’s ID and whether the result has crypto status. A public profile can show an approved nickname and number. With a private profile the leaderboard uses a generated name and player number. The private tag ties games to the account.
- The public gallery and standings contain only published results. The *This device* filter and offline leaderboard fallback show only the unlocked adult player’s local records.

**Sent only if you choose to give it**

- What matters to you most, together with your age group (18-24, 25-44 and so on), if you chose *Share my answer* (keeping it to yourself is what is picked to begin with)
- Your wallet address, if you connected one and proved it by joining the DAO (players of 18 and over). When the wallet leaves the DAO, no account and no shared game keeps it
- Your nickname if you chose a public profile. The server checks a public nickname for suitability, including when you choose it. Confirming a share refreshes the approval for that name. A nickname kept private is checked on this device.

The gallery leaves out your answer, age group and wallet address. The public totals list an answer only after at least five players choose it. If you change your answer preference, the next game you share updates the totals. A DAO member’s wallet can also appear on the separate public membership list.

**Optional AI commentary on a shared result**

- If the server has AI enabled and available, it can send OpenAI the prediction, result, ending, number of generations, starting and ending cell counts, language and any age group included with the game.

The commentary request excludes the drawings, nickname, wallet address and free text. Chat and public nickname checks work separately.

**Optional live questions for adults**

- Browse 13 prepared questions in practice, the chat or the inbox. Tapping or typing a reviewed question uses the answer on this device. This is free, even without an account or a connection.
- New questions require a signed-in adult. Each UTC day allows up to three successful live answers with a verified Firebase account or one with another registered account. Operators can lower these limits. Refusals, failures and prepared answers use none. Unused answers expire at midnight UTC.
- Optional Neutron `pion-1` testnet verification raises the limit to **five in total**. If you have used two, you have three left. Signing sends no funds. Only this option sends your public address and signature to the game. The testnet service receives the address after verification. The public transfer is permanent.
- The server counts answers under a different keyed account code each day. A grant adds daily wallet and transfer codes. The ledger contains no email, login ID, question or reply. Account deletion removes the account link and count. Only the grant safeguards against duplicate claims remain until rollover.
- The game session, grant and wallet proof stay out of the model calls and Pip's shared memory. Your local inbox can be cleared in the game.

**Buy Pip a Coffee and Pip’s Love Pool, adults only**

- Open the support screen or visit [the standalone page](https://gameoflife.digital/support.html). The standalone page asks you to confirm you are 18 or over on each visit. It needs no account. A shared link carries no profile details.
- The page asks for the month, availability, remaining capacity in broad bands, spending limits and public running costs. Choose **Refresh** to check again. Prices awaiting verification are marked. The shared monthly voice limit of USD 20 is included in the USD 40 limit for all AI. The EUR 25 and EUR 50 targets assume at most EUR 1.25 per USD including fees. Your answers do not depend on giving.
- Ideas, playing together and sharing the game are welcome. Optional gifts buy no replies, dukáty, votes or game advantages. The allocation remains 20% for trees and 80% for the founder, who can pay shared costs from that share.
- Opening the optional section checks available methods. Wallet transfers are public and permanent. A bank may show your legal name and that of the beneficiary. OpenBank stays disabled until private setup and independent privacy review. If enabled, a separate choice requests the public transfer details. The game never collects bank logins or processes payments.


**Sent to an AI service, only when you write to Pip the Bot**

- For open questions, up to twelve lines from the current chat (500 characters per line), and your language go through the game server to OpenAI. Pip’s local name stays on the device. Pip’s reply is moderated and independently reviewed. A third call can match a prepared question and suggest the next one. Your inbox stays on your device. The game server stores no conversation.
- A prepared question uses fixed words and needs no OpenAI call. Open **Free questions** in the chat, practice or the adult support page. If a day ends while the chat shows no live turns, the first message after midnight stays local while Pip checks the new allowance. An authorized operator may seed the approved English catalogue into a separate EU Firebase database. The game reads it only at startup. It receives no visitor messages, names, identifiers or model suggestions. Children and teens can open local questions without sending anything.
- **Ask AI about your chart** (`ask-chart.html`, for grown-ups) explains a birth chart in more words. The four pillars, one of four subjects and the chosen language go through the game server to OpenAI, only after the person was told that the pillars can reveal their birth date and hour, ticked the box and tapped. The birth date, time and place, a name or an account are not sent. A second AI check and moderation read the answer first. The server keeps neither the pillars nor the answer; OpenAI may keep a copy for up to 30 days to look for misuse. Closing the page forgets both.
- **Ask Pip together** (`with-pip.html`) is for an adult with a child of 6 or 7 beside them. Ready answers stay on the device. *Pip answers in* shows them in 35 languages; an AI made the translations. The choice is not saved. No menu links to it, and new answers stay closed until the owner says the cross is passed, the last check of Pip’s values. When the operator has then switched new answers on, a typed question and the chosen language go through the game server to OpenAI, without an account, nickname or earlier lines. Words of danger and likely personal details get a fixed answer on the device and are not sent. The server keeps nothing unless the adult taps **Share**: then the question, the answer, their category and tags, the language and the day wait for the owner for at most 90 days. The nightly backups keep an erased question for up to 14 days more. The public question ledger keeps a salted fingerprint and the day for good, never the words.
- Before anything leaves the device, a message with unkind words is answered by Pip right there, and so is one that sounds like someone needs help, with a reminder to talk to someone they trust or call 112

**Sent to an AI service, to check a public nickname**

- A nickname that will be shown to others, on its own, when the ChatGPT check is switched on. Nothing else is sent with it, and nobody can tell whose it is

**Public only if you join the DAO**

- Your wallet address, a made-up name (or your nickname, for a public profile), your wallet's public key and the date you joined. Joining and leaving each take a signature from your wallet; no funds move and no key ever leaves it
- From Beta on, members are also written to a Cosmos blockchain. A blockchain never forgets: after you leave, the game no longer lists you, but the chain's history still shows that your address was a member

**The back office and the book NFTs**

- For a wallet that joined the DAO: the time of its last shared game, so the back office can tell an active member from a sleeping one. It is erased when the wallet leaves the DAO or the player is erased
- Tags the owner gives a wallet (such as *funder*), with a log of who gave or took each and when, so every decision can be checked. Kept while the wallet has a place in the back office; after that the log keeps only a one-way hash in place of the address
- **Book NFT requests.** We receive the wallet address when you connect for a signature. For a signed request we store it with the book, edition, token, any parent token and the time. We remove waiting requests older than 365 days if no other NFT branches from them. We retain minted records, including the address and transaction ID, indefinitely.
- **Public book records.** The record, metadata, bookplate and QR code omit the holder’s address, but the token leads to the mint transaction. Minting permanently publishes the full MetaMask or Cosmos address and book choice. A claim publicly links the MetaMask and Cosmos addresses. Anyone with a copy of the exact book file can compare it with a published SHA-256 fingerprint, even if the file is private.
- Access codes for book NFTs: only each code's SHA-256, its book and how many times it was used. Which wallet used which code is not kept
- Reading a book with its access code: nothing is kept. The server hands over the PDF and forgets the request
- **Book reviews.** A grown-up who answered a book's riddle or quiz, or has its code, can write a review on the adults' site: one to five stars and up to 600 characters. We keep the book, the stars, the words, the reading language and the time, and nothing about the writer: no name, wallet or code. Links, e-mail addresses and phone numbers are refused. Nobody but the owner sees a review until he shows it. He can hide or erase any review, and one that waits 90 days unseen is erased. To have your review erased, write to the privacy address and quote its words
- Back-office sign-ins: 8 hours, and only their hash is stored
- The owner, and viewers he names, can read analytics: counts made from the records above, each time they are asked for, and never stored. A count about people (members, tags, age groups, NFT requests) is shown only from five up; no network address, nickname, account or player number is in them, and no wallet address except the DAO's own and those of members who chose to show their badges

**If you report a world or a nickname**

- What you reported, the reason, your own words (if any) and the date. Never your name or your network address: to count three different people, the server keeps a one-way code made from your address and the item with a key that lives only in memory and is replaced at midnight (UTC), so the code cannot be turned back into your address and two of your reports cannot be linked. One person reporting on three different days does count three times; the owner's review is there for that
- The owner's decision (kept or removed, with his reasons) is kept as long as the item is. Decided reports are erased six months after the decision

**The forum, once it opens**

- The forum (Discourse) and wiki (MediaWiki) each receive their own alias, account number and placeholder email address. Your personal email, sign-in details and wallet stay private. Older accounts may still display an earlier name. Repeating details in public posts can still connect your activity across sites.
- **DAO members, only if you say so.** The badge starts off at each sign-in. Tick *Show that I am a DAO member on this site* to let this site show your membership publicly if your linked wallet has joined the DAO. To stop sharing, sign in again to that site with the box empty. The site updates its group when it syncs. Your choice leaves the other site unchanged.
- The forum keeps posts and uses IP addresses to prevent abuse. Its daily cleanup clears covered security addresses once the associated activity is over 24 hours old, normally within 48 hours. Failed jobs can delay removal. Seven successful daily backups can retain earlier copies, longer if rotation fails. Staff must review separate retention for blocklists, mail, critical diagnostics and other abuse records. Wiki edits are public. Each service has its own notice.
- When forum erasure is configured, erasing your game account asks the forum to replace your name with a number, empty your profile and overwrite network addresses. Your posts remain. If the forum does not respond, the game keeps only your forum number and retries each hour for up to 30 days, then drops it. Wiki edits remain under your wiki username. For a rename, write to the contact above.

**Fingerprints**

- For older games the original precise timestamp stays private, so a public replay can check the outcome and ledger inclusion but cannot independently recreate that fingerprint. Every shared game gets a fingerprint, a hash of its drawings, prophecy and outcome, and each day's fingerprints are combined into one published number so anyone can check the games were fair. When you erase a game, its fingerprint stays in that day’s record. Anyone who saved a copy may still recognise it.

**Where it is kept, and who else is involved**

- Game records are held on the Hostinger server or in an EU Firestore database. The game server alone accesses Firestore. The EU database location applies to game records. Firebase Authentication is a separate Google service.
- **Hostinger** hosts the server, in a data centre in the EU
- **Google** handles Google sign-in and Firebase Authentication. Google receives network and browser information. The Firebase SDK may store technical details and dates in the browser. The sign-in window keeps the Firebase session in memory. The game uses its own session after sign-in.
- **Cloudflare**: the Turnstile bot check for new players (it sees the network address and browser while it checks)
- **OpenAI** (United States), when it is switched on: Pip's replies, the check of nicknames that will be shown, the chat with Pip the Bot, and a longer explanation of a birth chart for a grown-up who asks for it, with exactly what is listed above. The transfer rests on OpenAI's data processing terms with the EU's standard contractual clauses, which the owner accepts before he sets the key
- **The forum's e-mail provider**, once the forum opens: it sends the forum's e-mails to the people who run it. Members who sign in with their game account have no real e-mail address there, so it receives none of theirs

**How long**

- Shared games and accounts: until they are erased. Sign-in sessions: 30 days. A DAO wallet's last game time: until it leaves. Unminted book requests expire after 365 days unless another token depends on them. Minted requests and the public chain record remain indefinitely. Nightly copies of the databases: 14 days. Decided reports: six months. Records of each call to ChatGPT (when, which purse, which model, what it cost; never what was said and nothing about who asked): kept for the accounts. Request counts and the key for reports: in memory only, for a minute or a day. What is on your device stays until you erase it there

**Your rights**

- To see what is kept about you, have it corrected or erased, take it with you, and object. Erasing a player is under *Players*. A signed-in player's copy of everything kept about them (the account, every shared game with its private answers, and the DAO profile) is one file from `GET /api/account/export`; anything else, write to the contact above. You may also complain to the Czech data protection authority, **ÚOOÚ** (Úřad pro ochranu osobních údajů, uoou.gov.cz)
- Why it is kept: to run the game you chose to play and share (your games, your account) and, for reports, because the law asks us to act on them

**Data boundaries**

- The game does not ask for a real name, email address, gender or country. Choose a nickname that does not identify you. The birth year entered for the age check stays on the device while the question is in use.
- The server handles network addresses to deliver requests and limit traffic. The game uses no device fingerprint or tracking cookie.
- An under-18 answer opens the youth choices without creating a player profile or sending the answer to the server.

**Fonts.** The game serves its own fonts. Optional sign-in and bot checks can load software from Google and Cloudflare.

**Your controls.** In *Player → Your player* you can turn off *Allow sharing* for future results or erase your player. Turning off sharing leaves previous gallery entries public. To remove their nicknames, private answers, age groups and wallet links together, choose *Remove details from shared games*. This keeps the drawings, scores, team, generated leaderboard ID, private backup and DAO membership. The server cannot recall copies others already made. Erasing removes every game that player ever sent from the server, and their player number, as well as the player from the device. For a signed-in player it also erases the account, the private backup and any associated DAO profile, unless another older account proved the same wallet. A DAO kept on a chain removes the member at its next update. The chain’s history still shows the earlier membership. The daily record retains the game's fingerprint. Anyone who kept a copy may still match it. A server set up with `deploy/HOSTINGER.md` keeps nightly copies of its database for 14 days and then deletes them, so an erased game can remain in those copies for up to 14 days. The operator should explain the retention period in their privacy notice. The Christmas page still allows removal of youth profiles created by older releases. This release creates none.

**Deleting a Firebase sign-in.** First erase the signed-in game account in Players. Then open *About → Delete Firebase sign-in*, verify the same login and confirm. This removes that identity and all linked methods across this Firebase project. Your underlying Google account remains. Signing out, deleting a local player and resetting a Firebase password do not automatically end game sessions on other devices. Game sessions expire after 30 days.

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
| `ADMIN_TOKEN` | Switches on the totals endpoint (`/api/stats`) and the owner's review of reports (`/api/reports`), and is the password for both (header `x-admin-token`). At least 24 characters, or both stay off | off |
| `OPENAI_API_KEY` | Your OpenAI API key. Together with `OPENAI_MODEL`, lets Pip's replies be written by AI and lets ChatGPT check public nicknames | off |
| `OPENAI_MODEL` | Which OpenAI model writes Pip's replies and checks nicknames. Pick a current small one from OpenAI's model list | off |
| `PIP_CHART_MONTHLY_USD` | The most that *Ask AI about your chart* may spend in one UTC month. It can be lowered, never raised above 10. `0` closes it. It is open when `OPENAI_API_KEY` is set | `10` |
| `PIP_CHART_MODEL`, `PIP_CHART_CHECK_MODEL` | Which models write and check those answers | `gpt-6-luna`, `gpt-6.2-sol` |
| `PIP_DAILY_CAP` | How many AI replies Pip may ask for in one UTC day | `500` |
| `PIP_REVIEW_MODEL`, `PIP_MEMORY_MODEL` | Independent reviewer and question planner. Both use Structured Outputs | `OPENAI_MODEL` |
| `PIP_MEMORY_PROJECT_ID`, `PIP_MEMORY_DATABASE`, `PIP_MEMORY_CREDENTIALS` | Together select a private EU `pip-memory` database and an external credential file. See [Hostinger setup](../deploy/HOSTINGER.md#optional-shared-memory-in-firebase) | off |
| `PIP_FIREBASE_APP_ID` | Separate PIP-THE-BOT web registration for the FAQ database | off |
| `PIP_GRANT_REST_URL`, `PIP_GRANT_CONTRACT`, `PIP_GRANT_FAUCET` | [Testnet grant verifier](../deploy/PIP.md) for live chat, set all three together | off |
| `PIP_CHAT_DAILY_CAP` | Maximum paid chat model calls per UTC day. Open chat can use three per answer | `1000` |
| `PIP_CHAT_VISITOR_CAP` | How many of those one visitor may use in a day, so one visitor cannot use up everybody's | `100` |
| `GAMES_DAILY_CAP` | How many games one registered player may share in one UTC day; more stay on their device | `200` |
| `MINTS_DAILY_CAP` | How many new book NFTs the whole server takes in one UTC day | `500` |
| `BOOK_PASSES_FILE` | Server-only hashes, mint limits and book keys. Use the [reader guide](../tools/library/READERS.md) for the four quiz titles. Minting stays closed without invitations. | `/etc/game/book_passes` |
| `BOOKS_DIR` | Private directory outside web roots for verified copies and `book-editions.json`. Use a real directory owned by root with the service group, 0750 for the directory and 0640 for its files. | `/var/lib/game/books` |
| `BOOK_NFT_CONTRACT` | The book NFTs' contract once it exists, such as `cw721:<chain-id>:<address>`; shown in each NFT's record. Once set, the back office marks an NFT minted only after the chain shows the transaction succeeded and the contract has the token (`server/book-chain.js`); the game will not start with a value in another shape | off |
| `BOOK_NFT_REST_URL` | The REST address (https) of the chain the book NFTs' contract is on; without it `CHAIN_REST_URL` is used when `CHAIN_ID` is that chain | off |
| `DAO_MAX_JOINS_PER_DAY` | The most new DAO members written to the chain in a day (each costs the operator a fee); the rest wait for the next day | `200` |
| `GOOGLE_CLIENT_ID` | Enables the original Google sign-in independently of Firebase | off |
| `FIREBASE_AUTH_PROJECT_ID`, `FIREBASE_AUTH_APP_ID`, `FIREBASE_AUTH_WEB_API_KEY` | [Adult Firebase sign-in](../deploy/FIREBASE.md). Set the three web app values together | off |
| `FIREBASE_AUTH_SERVER_API_KEY` | Server-only API key for account lookup and deletion | web API key |
| `ACCOUNT_SECRET` | Signs bot-check verdicts and keys the hash of each account. Required for Google and Firebase. Without it, name and MetaMask sign-in stay off. Keep the same secret of at least 32 characters once accounts exist | none |
| `ANDROID_CERT_SHA256` | The SHA-256 fingerprints of the keys the Android app is signed with, comma-separated: the upload key's and Google Play's app-signing key's. The server answers `/.well-known/assetlinks.json` from them, so Android opens the app for its link `/app/return`. Unset: that file answers 404 | none |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile, the bot check for new players. Without them the check is skipped and marked *not checked* | off |
| `ALLOW_ANONYMOUS_GAMES` | Legacy API option. Setting `1` permits unauthenticated submissions and relaxes wallet verification. The game’s Share control still requires sign-in. | off |
| `NICKNAME_DAILY_CAP` | How many nicknames ChatGPT may check in one UTC day; past that the built-in rules decide alone | `2000` |
| `NICKNAME_SECRET` | Signs nickname approvals. A long random string; without it a new one is made at each start, and players' public nicknames are simply checked again | random |
| `STORAGE` | Where games are kept: `sqlite` (one file on this server) or `firestore` (Google Firebase) | `sqlite` |
| `SQLITE_PATH` | The SQLite file | `data/life.db` |
| `FIREBASE_PROJECT_ID` | The Firebase project for game records. Must match the project in the service account file | from the key file |
| `FIREBASE_CREDENTIALS_FILE` | Path to the service-account key file, for `STORAGE=firestore`. Keep it outside the repository | none |
| `FIRESTORE_DATABASE` | The database for game records. The separate `pip-memory` database is reserved for approved questions and answers | `(default)` |
| `FIRESTORE_EMULATOR_HOST` | Local development only. Set a loopback host and port such as `127.0.0.1:8789` and omit the credentials file | off |
| `DAO_PREFIXES` | The address prefixes the DAO accepts signatures from, comma-separated, e.g. `cosmos,yourchain` | `cosmos` |
| `DUKAT_RPC_URL` | The local RPC address of a practice chain node (`tools/dukat-chain`) on this same computer, such as `http://127.0.0.1:26657`. The back office then shows its blocks, coins, validators and votes to the owner and the viewers, read-only. Another computer's address stops the start | off |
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

The game's address is written in ten files: the setting itself (`SITE_URL` in `public/config.js`), the headers of `public/index.html` and six other pages people share, and `public/robots.txt` and `public/sitemap.xml`. One command moves them all together, and `test/site.test.js` fails if they ever disagree:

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
  boot.js        localised loading and recovery messages, then the game entry point
  app.js         game screens, routing and controls
  stage.js       menu groups, focus handling and storage warnings
  practice.js    an unsaved prediction round after the local adult check
  share.js       per-result review, publication request and status
  life.js        the rules of Life and of this game, at any board size (also used by the server)
  store.js       players, kept on the device
  api.js         talks to the server
  wallet.js      reads a public address from Keplr or Leap, and signs the DAO message
  dao-words.js   words and expiry shared by the membership client and server
  membership.js  checks a reviewed action before asking a wallet or sending a signed request
  membership-view.js  public listing, display name choice and withdrawal
  platform.js    installing the game, offline play, and running inside the Android app
  app-bridge.js  the Android app's sign-in through the phone's browser; app-sign-in.html (and .js) is the page it opens there
  inbox.js       the messages between the player and Pip the Bot, on the device
  pip-the-bot.js Adult session, allowance and current conversation
  pip-proof.js   Exact message for a daily testnet wallet signature
  pip-chat.js    Pip's own answers in the chat, for when ChatGPT is off
  sw.js          offline copies of a fixed list of public game files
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
  pip-help.js    Pip needs help: Pip in the corner, landed on Earth, and the card of games (the same file in crossroads/ and playground/)
  wolf.svg       R.P.T.P's wolf in cells, written by scripts/wolf.mjs
  styles.css     the look
server/
  server.js      the site and the API
  app-link.js    the Android app's sign-in through the browser (one-time codes with PKCE), assetlinks.json and /app/return
  pip.js         asks OpenAI for Pip's reply
  pip-chart.js   a longer explanation of a birth chart, for a grown-up who agreed
  nickname.js    the nickname check, with ChatGPT when it is switched on
  dao.js         fingerprints, the day ledger and wallet signatures
  chain.js       anchoring and the DAO's members on a Cosmos chain
  cosmos/        a small Cosmos client: keys, transactions and the REST calls
  storage/       SQLite and Firestore, behind one interface
  firestore-rest.js  Firestore's REST API, signed in with a service account
firebase/        Firestore rules (deny all) and indexes
src-tauri/       the Android app (Tauri 2, Rust): the game's files inside a native shell
scripts/         android-signing.mjs adds release signing to the generated Android project, android-app-links.mjs its App Link; handbook.mjs writes docs/HANDBOOK.md;
                 untranslated.mjs lists the sentences that wait for a translation; tags.mjs makes QR tags in a batch;
                 site.mjs moves the game to another address in one go; roadmap.mjs writes docs/roadmap/ from crossroads/roadmap.js;
                 wolf.mjs draws the wolf and writes its copies
crossroads/      malign.io: Pip on Mars (index.html, crossroads.js) and Pip's journey, the roadmap drawn (roadmap.html, journey.js,
                 roadmap.js holds the roadmap itself, next-animal.js its little game for kids); community.html behind the
                 guardian's gate (community.js); season.js, the zodiac year and Pip's station, the same file on every site
playground/      malign.me, malign.tech, malign.shop: Pip's garden, workshop and shop, sharing life-toy.js (the rules),
                 animals.js (the twelve animals drawn in cells) and stations.js (the workshop's puzzles); world.js, garden-board.js
                 and garden-saves.js are the garden's growing world. They send nothing; only a world the child keeps stays
                 on the device
brand/           the Raven's profile picture, and R.P.T.P's wolf
docs/            this manual, HANDBOOK.md (every button, explained), CHARTER.md, CHAIN.md, roadmap/ (the roadmap and the zodiac
                 presets) and the README's pictures
.github/workflows/android.yml   builds the APK and the Google Play bundle on GitHub
.github/workflows/test.yml      runs the tests on GitHub, only when started by hand
deploy/          a server from scratch: HOSTINGER.md (the guide), vps-setup.sh, game-deploy.sh, game-backup.sh,
                 the systemd units and timers, a Caddyfile and the settings file to copy
test/            tests for the rules, the API, the storage, the DAO, the chain, the pop-ups, the deploy scripts,
                 the QR codes and tags, and the game's address
```

### Views

The site is one page. The part of the address after `#` chooses the view. The bar at the top is the only navigation; everything below it belongs to the game.

| Address | View |
| --- | --- |
| `#home` | Welcome, *Play*, *Choose player*, *New player*, the opening film and *How to play* |
| `#games` | Pip's games: the one main game, the same game online, and the shelf for Pip's other games |
| `#stations` | Pip's twelve stations: the sticker book along Pip's journey |
| `#who` | Local faces shown only after *Choose player* or *Switch player* |
| `#learn` | How to play: the short film in eight scenes, the steps and the rules of each of Pip's games. No board and no question |
| `#practice` | Unsaved prediction round after the local adult check |
| `#you` | Your nickname and colour, asked before play when either is missing |
| `#new` | Making a player, questions 1 to 5: who, year of birth, colour, how to be remembered, nickname |
| `#profiles` | The three ways to be remembered, explained (the `?*!` button) |
| `#human` | Question 6: a person or an AI (the bot check, where it is switched on) |
| `#pin` | Question 7: the PIN, typed twice in four squares. Also how a PIN is changed |
| `#matters` | Questions 8 and 9: what matters to you most, and whether to share it |
| `#wallet` | Question 10, local player, optional account, sharing preference and Cosmos wallet |
| `#play` | Scored rounds for an unlocked adult player. Choose a prediction, then press Play. |
| `#gallery` | Shared results and a separate *This device* filter for the unlocked adult player’s own boards |
| `#invite` | The invite link and its QR code; one board as a public link, an offline code or a one-use private invite; Join a game |
| `#join-…` | Opens the invite page with a friend's board ready to play |
| `#players` | The unlocked player’s settings, data and sign-in choices |
| `#leaderboard` | Four boards: teams, humans, the AI, and the game itself |
| `#language` | Every language, grouped by family, and the ones still waiting for a translator |
| `#donate` | Giving back: ideas, kindness, love and, for adults, a coffee or a latte |
| `#credits` | Chapter controls, transcript, music and the family farewell |
| `#finale` | The last four chapters on their own |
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
| `GET /api/mosaics?before=&kinds=` | Up to 24 games, newest first. Public dates use UTC days. Each game includes `proof`, `crypto` (true for a wallet player), `name` (only for public profiles), `userId` (only for public profiles), `team`, `level`, `size` and `parent`. Classic games carry their two drawings; bigger worlds carry a mosaic shrunk to 32 by 32 and `preview: true`. Pass the unchanged `next` cursor as `before`, or supply an exclusive UTC day (`YYYY-MM-DD`). Use `paging=2` for an authenticated cursor that survives server restarts with the same secret. Earlier clients receive short handles valid on this server for up to 15 minutes. Reload the gallery if a handle expires. Precise timestamps are rejected. `kinds=crypto`, `public` or `crypto,public` filters |
| `GET /api/mosaics/:id` | One game, including its two drawings, its full mosaic and how it ended. A world hidden by reports answers 451 (except to the owner's token) and is left out of the list |
| `DELETE /api/mosaics/:id` | Erases a game. Needs the `x-delete-token` header |
| `DELETE /api/players` | Erases every game sent under the player tag given in the `x-player-tag` header. The tag is known only to that player's device |
| `GET /api/world` | Every game counted for the world or for Beep, the red, green and blue teams' games and wins, and how many players chose each answer to what matters most (answers with fewer than five players are left out) |
| `GET /api/leaderboard` | The 20 players with the most wins, each as `{ handle, named, wins, games }`. `handle` is *name_number* once the player has a number. `named` is true when the name is the player's own public nickname |
| `POST /api/player-ids` | A new player number, `{ id: "0_483268" }`, never handed out before |
| `GET /api/config` | Public settings for bot checks and original Google sign-in, account requirement and optional `firebaseAuth` flag on adult hosts |
| `POST /api/account/firebase/config` | After `{ adult: true }`, returns public Firebase web settings on the same adult origin |
| `POST /api/account/firebase` | A fresh Firebase ID token in `credential`, `adult: true` and optional signed `human` proof. Returns the game session and player record |
| `POST /api/account/firebase/delete` | Requires `adult: true`, fresh `credential` and `confirm: true`. Refuses deletion while a game account exists. Removes the Firebase sign-in only |
| `POST /api/human/check` | `{ token }` from Turnstile, or `{ ai: true }`. Returns `{ verdict, proof }`, the verdict signed for 24 hours. Nothing is stored |
| `POST /api/account/google` | `{ credential, human, tag }`: Google's ID token, the signed verdict and the device's tag. Makes the account the first time; returns `{ session, expiresAt, tag, userId, human, created }` |
| `GET /api/account`, `DELETE /api/account` | With `Authorization: Bearer <session>`: what is kept about the account, or erase it with every game it shared and the DAO profile of its proven wallet |
| `GET /api/account/export` | With `Authorization: Bearer <session>`: one JSON download with the account, every game it shared (with the private answers) and its DAO profile. The server reads 128 games at a time. Restart an interrupted download. |
| `GET /api/account/worlds` | With the same private session, show validated badges for the latest 5,000 games. The optional `?receipts=1` adds a UTC day and original game fingerprint only for eligible revisions of a signed wallet link that use day-based proofs. Use the export for the complete history. |
| `GET /api/account/profile` | Server-verified gaming totals for the signed-in adult. |
| `GET /api/account/nft-profile` | Owner-only off-chain board draft. Unlinked accounts receive an empty world list. |
| `GET`, `PUT`, `DELETE /api/account/device-summary` | Read, replace or erase the owner’s private snapshot. PUT accepts exactly `{ games, wins, generations, badges }`. The response is `{ summary }` with null for no backup. |
| `DELETE /api/account/game-details` | Remove optional details from the signed-in account’s earlier shares. Returns `{ changed }`. Safe to retry after an interruption. |
| `POST /api/invites` | A signed-in adult invites one player number to one board: `{ adult: true, recipient, game, seed }`. Returns `{ code, expiresAt }`, valid once for 24 hours. A new invite replaces the sender's previous one. Same-origin only. |
| `POST /api/invites/accept` | The invited player opens it: `{ adult: true, code }`. Returns `{ game, seed }` and removes the invite. 404 when it expired, was cancelled or is for another player. |
| `POST /api/invites/revoke` | The sender cancels their invite: `{ adult: true }` or `{ adult: true, code }`. Returns `{ deleted: true }`. |
| `DELETE /api/session` | Sign out this device |
| `POST /api/app/handoff` | For the page `app-sign-in.html`, signed in (`Authorization: Bearer <session>`): `{ challenge }`, the Android app's PKCE challenge (S256, 43 characters). Returns `{ code, expiresAt }`: 32 random bytes that work once, for two minutes, for that challenge only |
| `POST /api/app/redeem` | For the Android app: `{ code, verifier }`. Returns a session of the app's own, `{ session, expiresAt, tag, userId, human, created, method }` like every sign-in. The first try uses the code up, right or wrong |
| `GET /.well-known/assetlinks.json` | Android's proof that the app may open this site's link `/app/return`: the app's ID and the fingerprints in `ANDROID_CERT_SHA256`. 404 without them |
| `GET /app/return` | The App Link back into the app. Opened in a browser (no app, or Chrome kept it), a small page with a button that opens the app and a link to Google Play |
| `POST /api/pip/credits` | Adult game session and `adult: true`. Returns `enabled`, UTC `day`, `active` and `remaining` |
| `POST /api/pip/challenge` | Same session and declaration with a Neutron `address`. Returns a one-use `nonce`, `message` and `expiresAt` |
| `POST /api/pip/grant` | Same session and declaration with `nonce`, `publicKey`, `signature`. Returns the allowance after verifying the indexed grant |
| `POST /api/pip/chat` | Adult game origin, `adult: true`, `messages` with `from` and `text`, and `language`. Prepared questions need no session. New answers require a bearer game session and active allowance. Returns reply, approved topic or next ID, moderation or fallback and remaining count where applicable |
| `POST /api/nickname/check` | Send `{ name }`. Returns `{ ok, name, token }` for a kind nickname, or `{ ok: false, reason, suggestion }`. Nothing is stored |
| `POST /api/pip/child` | Adult site only. `{ adult, together, question, language, human }` returns `{ kind, reply }`, and `share` with a signed ticket when the answer may be shared. Nothing is stored |
| `POST /api/pip/share` | Keeps one checked question and answer for the owner to read, with its ticket. Nothing about the sender is stored |
| `GET /api/ledger/questions` | The chain of fingerprints for shared questions. No words |
| `GET /api/chain` | The milestone (`alpha` for now) and, when the chain is on, the network, chain ID, operator address, cw4 contract, member count and last anchor |
| `GET /api/stats` | Totals by age group and by what matters most. Needs the `x-admin-token` header |
| `POST /api/reports` | Report something shown to others: `{ kind: 'world', id }`, or `{ kind: 'name', id }` (the nickname shown with that game) or `{ kind: 'name', handle }` (as the leaderboard shows it), with `reason` (`illegal`, `hateful`, `sexual`, `personal-data`, `spam` or `other`), `note` (optional, at most 300 characters) and `goodFaith: true`. Returns the receipt `{ ref, status, receivedAt, decidedAt }` (201, or 200 with the same receipt when the same person reports the same thing again that day). 20 a day per visitor, 5,000 for the whole server |
| `GET /api/reports/:ref` | Where one report stands: the same receipt, with `status` `open`, `kept` or `removed` |
| `GET /api/reports?status=open\|kept\|removed` | The owner's list (header `x-admin-token`): one entry per reported item with its `state` (`shown`, `hidden`, `kept`, `removed`), how many different people reported it, and each report's number, reason, words and dates. No reporter's code or address |
| `POST /api/reports/decisions` | The owner's decision (header `x-admin-token`): `{ kind, target, decision: 'keep' \| 'remove', statement? }`. Closes the item's open reports with the decision and records it |
| `GET /api/ledger/:day` | The day's ledger root, e.g. `/api/ledger/2026-12-13` → `{ day, games, root, closed, anchor }`. A day is closed once it is over in UTC. `anchor` says where the root was written on a chain (`chainId`, `txHash`, `height`, `url`), or is `null` |
| `GET /api/ledger/proof/:id` | One game's path to its day's root: `{ id, day, proof, root, path, anchor }` |
| `POST /api/dao/challenge` | Send `{ address, action }` with `join` or `leave`. Only a named join adds `name` and `nameToken`. Send the same account session on the challenge and signed join. The reply contains `{ nonce, message, expiresAt }` for five minutes. |
| `GET /api/dao/challenge` | Compatibility for older installed clients. New clients use POST to keep nickname approvals out of URLs. |
| `PUT /api/dao/profiles/:address` | Join the DAO: `{ nonce, publicKey, signature }` from the wallet's `signArbitrary` |
| `DELETE /api/dao/profiles/:address` | Leave the DAO: the same, signed for `leave` |
| `GET /api/dao/profiles/:address` | One member's public profile: `{ address, handle, name, joinedAt }` |
| `GET /api/dao/export` | Every member with their public key, for the DAO chain to import. Public join and export dates are UTC days. `?format=cw4&prefix=&admin=` gives the members as a cw4-group contract's `InstantiateMsg`, with addresses for that chain's prefix |

The public calls never return a player's age group, answer, tag or wallet address; `/api/world` returns only totals. DAO profiles are the one place an address is public, because the player chose to join and signed for it.

### Beep's rule and Pip's words

Beep takes the opposite side. The rules run locally, and a built-in line from Pip accompanies the result.

When a player shares a result, `server/pip.js` can ask OpenAI to comment in the player’s language. A separate review checks the words for safety and accuracy. Pip has local lines for times when the service is off, slow or unavailable. The comment changes neither the score nor the mosaic.

### Storage

The server keeps games in one of two places, chosen with `STORAGE`. Both give exactly the same answers: `test/storage.test.js` runs one scenario against SQLite, against Firestore in memory, and against Firestore over HTTP through the real client.

**SQLite** (`STORAGE=sqlite`, the default) is one file on the server. Table `mosaics` has one row per published game. The row contains the two drawings, the prophecy, the outcome, the number of generations, the mosaic, the optional shared answer and age group, the optional wallet address, the optional player tag, whether the player was a wallet player or a public profile (with the public nickname), the fingerprint, the date, a hash of the delete token, the team and the player number, and for a continued world the game it continues, its level, its board size and how it ended. The two older columns `gender` and `country` are removed by the database's second numbered change, with any answer they still held. Table `ledger` keeps each game's fingerprint and day, and `ledger_anchors` where each closed day was written on a chain. Table `player_ids` keeps every player number handed out and the player tag it belongs to. Table `dao_profiles` keeps the DAO members, and `dao_leavers` remembers who left, only while the chain keeps members and only until the chain no longer lists them. Table `reports` keeps reports without addresses. Table `moderation` records decisions, dates and reasons for each reported item. Older databases get both tables when the server starts.

For eligible signed-in adult shares, `mosaics.world_facts` holds the measured result in SQLite and the corresponding `world_facts` map lives on the game document in Firestore. Schema 1 includes the ending, generations, period, start and end populations, peak and when it occurred, board coverage, known patterns, symmetry and badges. The server computes these from the drawings. Existing records keep their original fingerprints. No flight, quiz or family record goes to either store.

**Firebase Firestore** (`STORAGE=firestore`) keeps the same data in collections: `mosaics`, `ledger`, `ledger_anchors`, `player_ids` (each number is created only if it does not exist yet, so none is handed out twice), `dao_profiles`, `dao_leavers`, `players` (each player's running totals for the leaderboard), `world` (counters for the world scoreboard, the teams and the owner's totals), `reports` and `moderation` (named by a hash of the item, since a nickname may hold any letter; `firebase/firestore.indexes.json` has the one index the owner's list needs). The counters change with atomic increments in the same commit as the game, so no page ever has to read every game. Only the server talks to Firestore through its REST API with a service account. The security rules deny all direct browser and app access to the database, including for players signed in through Firebase Authentication.

To set it up:

1. Select the existing project `pip-the-bot-dbd88` with Google Analytics **off**. Verify the database name, edition and EU location before deployment. The game checks the database identity and location at every start. Startup stops if the service account cannot read the metadata or the location is outside the approved EU list. Remove any old `FIRESTORE_ALLOW_LOCATION` or `FIRESTORE_BASE_URL` override.
2. After approval, deploy the game rules and indexes with `(cd firebase && firebase deploy --only firestore --project pip-the-bot-dbd88)`. The configuration in `firebase/firebase.json` targets the default game database. Confirm the target first and stop if the CLI proposes creating a database.
3. In the Firebase console, under Project settings > Service accounts, create a private key. Put the file on the server outside the repository, for example `/etc/game/firebase-service-account.json`, readable only by root and the game user.
4. Switching storage does not migrate existing SQLite records. Before switching, back up and migrate those records, verify the result and prepare rollback. Set `STORAGE=firestore`, `FIREBASE_PROJECT_ID` and `FIREBASE_CREDENTIALS_FILE` in `/etc/game/game.env` during the approved cutover, then restart the game.
5. Make Firestore keep its own nightly copies, for 14 days like the server's, so the privacy notice still holds: `gcloud firestore backups schedules create --project=<your-project-id> --database='(default)' --recurrence=daily --retention=14d`. The server's nightly job then copies only the back office's database (`office.db`), which stays a file on the server whatever `STORAGE` says.

For development, the Firebase emulator works too: set `FIRESTORE_EMULATOR_HOST` and no key is needed.

The delete token itself is only ever held by the player's device; storage keeps its hash. The server limits each visitor (an IPv4 address, or an IPv6 /64 network) to 300 API calls and 30 changes a minute: games, player numbers, nickname checks, DAO joins and erasing. A continued world counts as 4 changes at 64 by 64 and 16 at 128 by 128, and the whole server grows at most 240 units of big worlds a minute, so nobody can keep it busy. Addresses are kept in memory for that minute and never written down. Slow requests are cut off after 30 seconds.

### Reports: notice and action

What players see is in section 3 (*Reporting*); what is kept is in section 5. The owner decides in the back office (`office.html`, *Reports*): each reported world with its drawing and its mosaic, or the nickname, what people said about it, and *Keep it* or *Remove it* with a reason. A decision can be changed later under *Decided*. `node scripts/check-reports.cjs [folder]` walks through it in a browser. Without a wallet, the same review takes two calls with `ADMIN_TOKEN` from `/etc/game/game.env`:

```bash
# what was reported, the most reported first
curl -s -H "x-admin-token: $ADMIN_TOKEN" https://gameoflife.digital/api/reports
# look at a hidden world (anyone else gets 451)
curl -s -H "x-admin-token: $ADMIN_TOKEN" https://gameoflife.digital/api/mosaics/L-ABC234
# decide: keep (shown again) or remove (hidden for good), with the reasons
curl -s -H "x-admin-token: $ADMIN_TOKEN" -d '{"kind":"world","target":"L-ABC234","decision":"remove","statement":"Hateful words drawn in cells."}' https://gameoflife.digital/api/reports/decisions
```

A removed world stays in the database, hidden: its maker can still erase it, and its fingerprint stays in the day's ledger like every other. Reports after a *keep* count again from the decision on. The server erases decided reports after six months, once a day. `test/reports.test.js` checks the whole path on both stores.

### Fair play and the DAO

Beep never sees a board before the player's prophecy, and the server decides every game from the two drawings alone. Anyone can check that:

- **A game's fingerprint** (`proof`) is the SHA-256 of these lines joined with newlines: `violent-night/game/v1`, the game ID, the small drawing, the big drawing, the prophecy, `1` or `0` for whether life continued, the number of generations, and the date. A continued world uses `violent-night/game/v2` and adds, after the game ID, the ID of the world it continues and its level. For new games the proof input ends with the UTC day (`YYYY-MM-DD`). Internal records and private downloads keep the original timestamp. Historical receipts still use their original precise timestamp and retain their original digest. Existing public hashes may still correlate with known activity times.
- **A day's ledger** is a Merkle tree over that day's fingerprints, sorted by game ID. A leaf is SHA-256 of the byte `0x00` and the fingerprint; an inner node is SHA-256 of `0x01`, its left child and its right child; a lone node at the end of a level moves up unchanged. The root is published at `/api/ledger/:day`, and `/api/ledger/proof/:id` gives the path from one game to it. A fingerprint stays in the ledger when its game is erased, so a closed day's root never changes and can be anchored on a chain (see [The chain](#the-chain)).
- **In the gallery**, *Check this game* replays the world and its parents and checks the ledger entry against the daily root. For new games it also recomputes the fingerprint. If any step uses a historical timestamp, the browser reports a limited check. The original timestamp is private. An anchored day can link to its transaction.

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

### The crossroads and Pip's places on Earth

Every page here shows **the season** quietly near its title: the zodiac year and where Pip is on his journey (*🐎 The Year of the Fire Horse. Pip is at station 6 of 12, the Snake 🐍.*), from `season.js`, one file copied to every site. The year changes at the Lunar New Year, not on 1 January; the station changes on Christmas Day 2026.

- **malign.io** is the crossroads. The four paths lead to the garden for children under 13, the workshop for teenagers aged 13 to 17, and the adult game for young adults (18 to 24) and adults (25 and over). Young adults also have **Pip’s rooftop** (`rooftop.html`): the games, first times, their shelf of books and the community on one page. They may use everything adults use. On Mars, a link such as `#adults-shop` highlights a path. You still choose whether to follow it. A fragment changes the presentation and cannot prove age.
- **Pip’s doorstep** is the first screen at malign.io. Pip stands at his house on Mars, says *Hello! How are you?* and one big **Play** button starts the game, both in the device’s own language where Pip speaks it. The other 34 languages wait behind one flag under it: tap the flag, choose, and Pip says hello in that one (`doorstep.js`). A link that already names a language, an age or a topic goes past the doorstep.
- **Pip’s door** is on the same screen. Tap the sun, the clouds, the rain or the stars to answer *How are you?*: the sky over Mars changes and Pip answers. Tap it again to take it back. It is never kept. Tap the door, or Pip’s house, a few times to teach Pip a secret knock of eight beats; he knocks it back. With a passport he remembers it, shows it at the next hello and knocks it on the window at the goodbye; without one it is gone with the page. It opens nothing. Check: `node scripts/check-door.cjs`.
- **A pilot who comes back** with a passport on this device skips all that: Pip says *Welcome back* with the pilot’s made-up name and offers **Fly to Earth**, which goes straight to the countdown, without the rocket, the age or the six questions. The flight goes where the younger of the passport’s and the device’s age groups may go. **Build the rocket** takes the whole way as before. Where a family keeps several passports, **Who’s flying?** opens the passport menu, and another pilot takes the seat with their own PIN.
- **A language in the address.** `/de/`, `/en/#games` or `/sk/map.html` opens the same page in that language, on every one of Pip’s sites and in the game, and links between them keep it. The address comes before the choice kept on the device. The web server takes the language off the address before it looks for the file (`languages` in `deploy/vps-setup.sh`, so the setup step has to run once after this change). Until then the pages notice that the server doesn’t know these addresses, and keep the choice on the device as before. `#game` opens the same page as `#play`.
- **A small light on Earth** gives the flight its reason. Pip sees one tiny light twinkle on the globe and asks for help to find who lit it. It twinkles through the countdown and the meteors too. After the crash the second scene answers: Bonnie the dog put a lantern in her window, so that Pip could find the way.
- **Build again** lets you fit the fins, cabin and nose of Pip’s rocket, the **Nikola Tesla**. Then you **paint** it: five colours and five flags, or none (`rocket-paint.js`). **Ready to fly** keeps the red rocket too. The same rocket stands on the pad, flies between the meteors, lies in the snow and stands in the goodbye picture. A passport on this device remembers it; without one it is gone with the page. Then Pip asks for your passport and six short questions. Your passport lies open above its three small games and fills in as you play: the animal the wheel stops at, the made-up name, the lock. The seven stars to join are part of the animal, which wakes up star by star. **Back** goes one step back, and at the end you choose one of five covers. He counts down from five as he boards. **Skip flight** goes straight to the landing on Earth. **Change age** or Escape returns you to the launchpad.
- **Flappy Rocket Bird** is part of every flight, and **Skip flight** goes on to the landing at any time. Tap the sky or press Space, Enter or ↑ to boost through seven groups of meteors. Hitting a rock or the edge of the sky costs one heart. Pip puts up a brief shield after each of the first two bumps. Presents float between the groups. Catch them for Bonnie the dog and her family. They change nothing about winning, and missing them costs nothing. You can play again or go back at any time. Nothing is saved.
- **The landing** follows every flight, whether you clear all seven groups or bump three times. Pip crash-lands softly in the snow, Pip finds Bonnie at her window with the lantern she lit, and Pip brings Christmas to the family (`homecoming.js`, `homecoming-art.js`). **Back**, **Pause**, **Next**, **Skip** and the arrow keys move through the three scenes. With reduced motion they stand still and wait for **Next**. The landing screen then offers the Game of Life, one more stop, Pip’s games, his map and the menu, and the landing tour starts below it. The extra stop is Balanced Family for children, the twelve challenges for teenagers, Pip’s rooftop for young adults and the leaderboard for adults. The young sites have no leaderboard.
- **The goodbye** ends a visit when you tap **Say goodbye** on the last screen of the tour or in its menu (`goodbye.js`). It is evening in Bonnie's street, and a window is lit for everything you played on this visit. Hold your thumb on the glass and your print grows ring by ring; it is only a button and reads nothing from your finger. **Keep playing** closes it, **Save my picture** saves the street and the print on your device, without a name, and **Leave and forget me** removes your passport, or the age group alone, after one question. Check: `node scripts/check-goodbye.cjs`.
- **Pip’s cabin** is the first thing an open passport shows. The animals you met are on the wall, your presents are on the shelf and your own animal walks about; tap it and it hops. In Pip’s garden, finish a step and tap **Hang it in Pip’s cabin** to bring a picture of your world. Six fit, and **Take it down** makes room. Check: `node scripts/check-passport-games.cjs`.
- **Twelve lights for the way home** hang in the cabin, one lantern for each station of Pip’s journey. A game you already know lights each of them, on malign.io, in the garden or in the workshop, in any order. No light ever goes out and nothing is timed. At twelve the door opens, Pip and your animal sit at the board, and one chair is free for a friend.
- **Move to a new phone** saves an open passport as a file, `pip-passport.json`, locked with a password of at least 8 characters. On the other phone choose **I have a saved passport**, pick the file and type the password; the passport then opens with its own PIN. Nobody can reset the password. The old phone keeps its passport until you tap *Forget me* there.
- **A stamp you can feel.** A phone that can buzz gives a short buzz when a stamp lands. It stays still with reduced motion and with *Bigger and slower*. iPhones do not support it.
- **Read it to me** is the speech bubble in the top bar of Pip's sites. Tap it and the words on the screen are read aloud, one after another, with a line around the one being read. Whatever comes next, an answer from Pip or a new question, is read too, until you tap it again or leave the page. Only a voice stored on your device speaks, so nothing is sent; a device without a voice for your language shows no button. Most phones let you add voices in their settings, under text to speech. Check: `node scripts/check-read-aloud.cjs`.
- **Family game night** (`crossroads/game-night.html`) is on the map and under Balanced Family. Say how many are playing, two to six, and Pip picks three short games: act out an animal, copy the stars, find the odd one, count, wake a square or clap a rhythm. The phone goes around the table, and every turn lights a part of one picture, right or wrong. At the end you can save the picture on your device. Everybody is an animal, so nobody writes a name, and nothing is kept or sent. Check: `node scripts/check-game-night.cjs`.
- **Pip in the classroom** (`crossroads/classroom.html`) is a kit for a teacher and pupils of about 7 to 12: five lessons of twenty minutes, with sheets and answers. **Print everything** gives twelve A4 pages, **Print this lesson** only that one. **Keep on this device** makes the page open without internet. Every lesson works without a screen, and no sheet asks for a name. Check: `node scripts/check-classroom.cjs`.
- **Your passport's melody** is drawn in an open passport: sixteen beats, five notes. It sounds when you tap a square or **Play**, when the countdown to the flight starts and when the goodbye opens, only ever after your own tap. It stays in the passport on the device; the visitors' board never gets it (`knock.js`, `passport.js`).
- **Three quiet games** for the heroes, the muses and the music on malign.me/makers/. *Who left this light?* shows a muse's picture a few squares at a time, and the right name opens that muse's page (`muse-light.js`). *Deliver the hearts* sends Pip with a heart to every hero's symbol; it never changes the real *Hearts delivered* (`heart-post.js`). *Bedtime with Pip* on the music page dims the screen and plays a lullaby that slows down while a small world comes to rest; then it is over and asks for nothing (`bedtime.js`). Nothing in them is kept or sent. Each stays hidden until `deploy/vps-setup.sh` has run once with its file. Check: `node scripts/check-makers-games.cjs`.
- **Make a little book** is a tab on Pip's books page (malign.me/pip-books.html). The child picks an animal, a place and an ending, and Pip puts a story of eight small pages together from sentences written in advance. **Print my book** lays them on one sheet that folds, with one cut, into a real book; *How to fold it* says how. A name is only ever written by hand, on the paper. Nothing is kept or sent (`playground/my-book.js`). The tab stays hidden until `deploy/vps-setup.sh` has run once with its files. Check: `node scripts/check-my-book.cjs`.
- **The author's letter** on the Raven pages (`author.html`) opens one part at a time: the reader wakes three squares and the next part opens. *Open the whole letter* opens everything at once, a link still leads straight to its part, and without the script the whole letter is there. Nothing remembers how far somebody read. After the last line the reader can choose one of four thank-you cards for somebody near them, to show, read aloud or save as a picture; there is no name on it and it is not sent (`raven/common/raven.js`). Check: `node scripts/check-letter.cjs`.
- **Our home print** is for a device with two passports or more. Open it from the passport menu, the PIN screen or an open passport. Every pilot has a ring in one house: the colour of the cover, waves from what the animal wears, and thick lines where their secret knock beats. Tap your own animal and your ring lights up and plays your knock. When everybody has tapped, everybody is home. **Save our picture** saves the house on your device, without names and without animals. It needs no PIN and keeps nothing (`home-print.js`). Check: `node scripts/check-home-print.cjs`.
- **Pip’s birthday party** (`crossroads/party.html`) is in Bonnie’s house. On 1 January, by the visitor’s own clock, Pip’s house on Mars has lights and the first screen invites to the party; from 1 January 2027 on the map keeps a door to it, all year. Tap the seven candles to blow them out, each with a note of the birthday song, and light them again as often as you like. The cake is a small Game of Life: tap it and its squares wake up. Nothing is timed, counted, kept or sent, and it works offline. Check: `node scripts/check-party.cjs`.
- **Pip’s AI alignment quiz** moves the player’s smiley along a line: **Misaligned** (no fear of AI) on the left, **Aligned** (a good balance) in the middle, **Maligned** (fear of AI) on the right. It starts in the middle, and every answer moves it a step left, a step right or not at all. The last screen shows where it stands, with a kind word from Pip. Six questions come just before the flight and six others before the next one, the same for every age; **Skip** goes straight to the countdown. **Play the whole quiz** on the landing tour asks all twelve (`STANDS` in `questions.js`, `askStands` in `alignment.js`). Under it are 42 more questions in six chapters, without the smiley. The replies are written in advance. No answer is wrong, is kept, leaves the page or affects anything else. Check: `node scripts/check-quiz.cjs`.
- **Pip’s map lights up.** At the top of the map, ten windows show the places to play and what you can do in each. A window is dark until you have played there; then it glows and says so (`map-lights.js`). It reads the stamps that the passport on this device already has, and keeps nothing new. Without a passport the windows stay dark and the map offers one. Without an island in its address the map opens on the island of your age group. Check: `node scripts/check-places.cjs`.
- **The landing tour** goes on under the landing screen. First you **choose three places**, or let Pip choose; each gets a screen with something to play, in your order (`tour.js`, `tour-toys.js`, `tour.css`). The others don’t come one after another: they wait in **Explore** and on Pip’s map, and one tap adds them. The last screen leads to the map. **Explore further** or a scroll gets there, and **Explore** in its bar lists every place as a **Preview** or a **Full page**. Under the Game of Life, adults see a small banner of famous patterns, their own world and a link to the leaderboard. **Play full game** opens a game over the whole screen, with three hearts, levels and three stars (`tour-games.js`). Adults get scores to beat, set by Pip, Bonnie and Beep, and a link to the real leaderboard. Children and teenagers get the points for each star, with no Senate, no leaderboard and no link to the adults’ game. Every screen played with hangs an ornament on **Bonnie’s tree**. Stars, ornaments and answers last until the page closes. The seven stars of *Unsung Heroes* draw three pictures, each with somebody inside: a heart with the Raven’s biggest muse and their dog, a rocket with Pip, and a house with Bonnie. Bonnie’s Beat has three songs, and more friends dance after each one. The first book has four pages of stars, every station on the way to Earth shows its animal, and *Heart and Soul* has four pictures to play.
- **Balanced Family** is also on Mars. Choose **Explore → Family**. Dad, Mom and a child (or a pet) sit on a seesaw. A heart moves from one to another and always takes a wish along: a small request such as *Help me fix the car*, or *A heart back*. Whoever gets the heart does the wish, and doing one takes a heart. So a child who gave their heart away and still has a wish to do waits until a parent gives one back. More hearts are heavier: the seesaw leans to that parent and the little one slides towards them. A round is won when the seesaw is level, everyone has a heart and no wish is waiting. There are six rounds, with no timer, no score and no way to lose, and the page says that everyone is loved with or without hearts. **Undo** takes back any step, also a new start or another group. Leaving the page forgets the round (`family-balance.js`). The landing tour keeps the simple circle of hearts.
- **Step by step** gives you the same three hearts with no time limit. If the meteor is high, fly low. If it’s low, fly high. This is the default with *Bigger and slower* and for people who prefer reduced motion. Ordinary navigation in those views skips the animations.
- **Pip's journey** (`crossroads/roadmap.html`): the map, then **For kids**: Pip, the parade of the twelve animals with Pip at his station, a link to the garden, and a little game, *Which animal comes next?* (three animals in the zodiac's order and three to choose from; a right answer lights the animal in the parade for this visit; no score, no timer; `next-animal.js`). Then **For grown-ups**: everything the roadmap says. The kids' part has no word about money, coins or chains (a test checks).
- **One shared world** (malign.me, malign.tech and the game): every age plays the same world. It begins again each Monday with a new animal. There are six rounds on one growing board: Seed (8 squares wide), Patch (16), Meadow (32), Forest (64), Island (128) and Islands (256). In every round **you and Pip play together against Beep**. You draw first, then Pip helps with half as many squares as you used, and then Beep draws, never with more squares than the two of you together. You and Pip both win if you have more living squares than Beep at the end; a bar shows who is ahead. Each round gives you a set number of squares. Halfway through, the game stops and you may add one pattern for free; Pip and Beep each add one too. **Lanterns** give you something to aim at. They stand on the new ground of each board, and life has to reach them in time: 6 generations on the Seed, 12, 24, 64, 128 and at last 256 on the Islands. Nobody can draw inside the dashed lines around a lantern, so send a glider or let something grow towards it. A lantern that Beep's squares reach first is his. *Look ahead* shows three times in a round where your drawing alone would go; what Pip and Beep will add stays unknown. Deep ocean lies all around the larger boards, so no island is cut off at the edge. **Where life has been, the sea turns into land**, and a lit lantern lifts an island, so your drawing shapes the map you see at the end. On the planet, whoever held the ground decides what grows there: meadows on yours, forests on Pip's, rock and swamp on Beep's. Teenagers and adults get up to three stars for a round: for winning it, for all its lanterns, and for winning with enough squares left. Every round you win brings a new pattern, from the R-pentomino to the glider gun, until this game ends. Then the board doubles, whoever won, and everything alive moves into its middle in its own colour: yours, Pip's orange or Beep's violet. **Past 256 the game goes on in the same way**: Continent (512), Continents (1,024), Pangea (2,048), Ocean (4,096), Half a planet (8,192) and Planet (16,384). A wide world is too large to draw on at once, so each of these rounds is played on 512 by 512 of its squares, around the corner where the last board ended. It has ten lanterns, 768 squares and 4,096 generations, and the new ground belongs half to you and Pip and half to Beep. From the Islands on, *See its planet* shows the world of the first six boards as the first land of a whole planet, 16,384 squares wide, with continents and oceans. The golden frame marks it; tap the map, or use *Zoom in* and *Zoom out*, to look closer. The same board always leads to the same planet. Every world has a **code** such as `HD9-5XJK` in the *Game menu*. Give it to a friend, and both of you get the same start, lanterns and ground; what each of you draws makes two different worlds. *A new world* opens one by chance. Nothing is sent when you do. The tools are the same at every size: draw, erase, undo, zoom and the units (gliders, spaceships, a glider gun and more). Tap a unit and then the board, or drag it. *Save as my unit* keeps a drawing as your own unit until you close the page. On malign.me and malign.tech the page's own board opens from the *Game menu*. The page keeps the world only while it is open, and nothing is sent.
- **malign.me** (`playground/kids.html`): In *Pip’s garden*, the child plants seeds and taps *Wake it up*. The 8 × 8 board runs for up to 6 generations. *Grow the world* places the garden and its mosaic in the middle of a larger board. At each step the board’s width, height and generation limit double (`STAGES` in `world.js`). The 16 × 16 board gets up to 12 generations, the 32 × 32 board gets 24, the 64 × 64 board gets 48 and the 128 × 128 board gets 96. It is the adults' *Continue this world*, sized for small hands, on one canvas (`garden-board.js`) that the arrow keys, Space and Enter also play. **Animal seeds**: the twelve animals of the zodiac drawn in cells (`animals.js`), this year's first, planted on free ground in the colour of the friend whose turn it is. **Friends** take turns on the same device, up to four, each an animal with a colour (never a name); new cells take their parents' colour by the game's rule. **The garden's stickers** belong to the world. **Keep this world on this device** keeps it in this browser only (`garden-saves.js`, at most six worlds, *Forget* takes one away); after that tap, the same world is kept up to date at each step. **Save a world file** / **Open a world file** carry a world to a friend's device through a grown-up: the file holds only the board, the mosaic, the step, the animals and the stickers, and is checked piece by piece before it is played. **Save a picture of my garden** draws the world and the sticker sheet on a canvas, like the shop's postcard. No reading is needed to play: the seeds, the stickers and the buttons are pictures, with names for screen readers.
- **Pip's treasure hunt at home** (in the garden, under the games): a grown-up prints six cards and hides them. Each card has a square code that opens one small task on a phone, and the last card opens the treasure. Without a camera, open a card by its number. Nothing is kept or sent.
- **Two friends, one phone** (*Game menu* of the shared world): the friends draw one after the other, each with half the squares, and play with Pip against Beep on the first four boards. **The tune:** after a round, *Play this world as music* turns every living square into a note. In the garden and workshop the animal from Pip's passport is a piece too.
- **malign.tech** hosts *Pip’s workshop* for ages 13–17. Experiment with a 16 by 16 board, speed and seven patterns. Each of the twelve stations has a puzzle checked on the device. Stamps of solved stations stay in the browser until you tap *Forget my solved puzzles*. In *Make a puzzle for a friend* you draw a small world and choose how it should end; the short code you get holds the whole puzzle. There is no direct link to the adult game.
- **Youth privacy.** The garden and workshop use local activities, with no visitor tracking, account, payment or online chat. The navigation and arrival save no visitor history. The garden saves a world in the browser only when the child asks to keep it. The workshop keeps the numbers of the solved stations in the browser until they are forgotten there. The youth sites serve their own assets and block script connections with `connect-src 'none'`. Both use `playground/life-toy.js` for the rules.
- **malign.shop** is the entrance. *Kids* and *Teens* lead to **shop.malign.me** and **shop.malign.tech**. Each is an idea box. Pick a sticker, draw an idea and add optional words without a name, school or address. *Make my postcard* creates a picture on the device. *Save my postcard* downloads it there. No upload or payment is offered. The adults’ choice goes through Mars to the separate bookshop.
- **Explore** opens a sheet of destinations grouped under *Play & create*, *Meet & listen* and *Find your way*. Pip’s ship marks your current stop. Selecting the current page closes the sheet and keeps your drawing. Tab and Shift+Tab stay in the sheet. Use *Close*, Escape or the area outside it to return to the opener. The top bar names the current page. *Back* follows the trail to the parent page, or to the garden or workshop from a shared page in that view.
- **Music** stays in the bottom bar on Pip’s sites. It opens *Music for SAUL*. On that page it takes you back to the player. Choose a tune and press *Play* to hear it. *Credits* opens the credits. On the crossroads and shared reading pages, *Explore* also links to the Heroes and Muses collections.
- **The age button** opens *Who’s flying?* Each card describes where it goes. The view travels in the links to shared pages so opening a new tab or refreshing keeps the return path. On a youth site the host determines the view. Choosing another age never turns a youth shop into a checkout.
- **Community.** The youth pages lead to their own local talk corners and learning activities. Adult destinations such as the forum and guide follow separate paths through Mars. A local talk corner uses prepared answers and has no field for sending messages.

### The Charter: the Assembly, the Senate and the Founder

[The Charter](CHARTER.md) is the DAO's constitution, and `public/governance.js` is the same text as code, so the chain, the server and the browser count the same way. In short:

- **The Assembly** is every member (adults only), one member one vote, the Founder and senators included. It votes on everything. Members can put a question on the ballot themselves with the signatures of 1% of members (at least 10).
- **The Senate** has 27 seats, one for each field of human life, one person each. It proposes, deliberates for up to 21 days and publishes its reasons, then the vote opens whether or not it agrees. It is elected by the whole Assembly every three years (approval voting, a runoff when nobody has more than half), and nobody serves more than two terms in a row.
- **The Founder** steers in the Senate's place during the first three years and holds the contracts' admin key only to carry out what the Assembly decides. Then the key passes to the DAO's own contract and he keeps an honorary chair and one vote. Nobody has a veto, ever.
- **Majorities:** ordinary decisions need 10% turnout and more than half; a change to the Charter needs 20% turnout and two thirds, twice, 30 days apart; a recall or censure needs 20% and two thirds. Part I of the Charter cannot be changed at all, and the code refuses rule changes outside their bounds.
- **Worlds as NFTs:** a shared world is one NFT that gains a revision each time it grows; the Assembly approves the kinds of facts it can carry, and juries of 25 members drawn by lot decide each fact as true, false or contested. A world's rank grows with its generations and its true facts; it is an honour, never money.

- **The dukát** (`public/economy.js`): the DAO's coin, counted in whole micro-dukáty (`udukat`, BigInt, never floating point). The genesis is 11,666,667, 80% for the project's treasury and 20% for the team, whose part opens day by day from 25 December 2026 to 25 April 2030 ([the plan](TOKENOMICS.md)). Once the Charter takes effect, only the Assembly can change that. No new dukáty are made in the founding term; later the Assembly sets a rate, never above 5% a year. The treasury is spent only by vote, and a spend above 5% of it needs two thirds, twice. Voting and every other democratic act are free. The game never sells dukáty, never pays for play, and never gives any to a child. In the beta they live on a testnet and are worth nothing.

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

**On the web.** Open the game over HTTPS while online. Where the browser offers installation, choose *Install the game* on Home or in Settings. On iPhone or iPad, use *Share → Add to Home Screen* in Safari. The installed game opens in its own window. Check *Choose player* on that device before assuming an existing browser profile is available in the installed app.

**Offline.** Give the first visit time to finish loading online. On a supported browser the service worker (`public/sw.js`) saves a fixed list of public game files. It activates an update only after the required files have arrived. It tries the network first and uses the saved copy if the network fails. Both text sizes of the sample forum and guide are included. A bookmark can open the same room and switch text size offline, even on the first visit to that room. Browser storage limits, private browsing and clearing site data can remove or prevent offline access.

**Pip's passport offline.** malign.io has a worker of its own (`crossroads/sw.js`, started by `crossroads/offline.js`). It starts when somebody opens the passport page, makes a passport on Mars, opens Pip from the home screen or taps *Keep on this device* on the classroom's page, and keeps the pages where stamps and hidden stars are earned, with the two for families and classes: Mars, the passport, Balanced Family, Family game night, the classroom kit, the heroes, the map, the music and the journey. At malign.me/makers/ the same file is a second worker with a list of its own: the passport, the music, the artists and the heroes. Once the server forwards those pages, malign.io's worker no longer keeps them and sends an offline visitor on to malign.me. Other pages, and Pip's other sites, need the network. Online, every page is asked for again; a new release replaces the whole copy at once, or not at all if it does not arrive whole. After changing a file in `crossroads/`, run `node scripts/passport-offline.mjs`. `node scripts/check-passport-offline.cjs` plays it through in a browser, and `node scripts/check-passport-move.cjs` plays the trip between the two sites.

*Offline* and *Back online* describe the browser’s connection. You can play locally while disconnected if the game files are available. Sign-in, publishing, live rankings and public gallery updates need the network. The worker leaves API calls and sign-in handoffs out of its cache. A connection notice never confirms that a result was published.

**Recovery.** If the game stalls during startup, *Try again* reloads the page. A *Try again* button beside a storage warning inside the game retries the local save. Use that button before leaving or reloading, since unsaved changes can be lost.

**The Android app** uses [Tauri 2](https://v2.tauri.app). The project in `src-tauri/` bundles the files from `public/` for offline play and calls `https://gameoflife.digital/api` for online features. See `IN_APP` and `API_URL` in `public/config.js`. External links open in the phone’s browser. The App Link `https://gameoflife.digital/app/return` returns the player to the app. Keep the historical package ID `digital.gameoflife.violentnight` unchanged. The public project name is PIP THE BOT LLM and the Android label is *PIP the Bot LLM*.

**Signing in from the app goes through the phone's browser.** Google refuses its sign-in inside an app (*disallowed_useragent*), so the app does what Google asks of apps: it signs in in the browser and comes back with a key.

1. The app makes a secret (the verifier) and its fingerprint (the challenge, PKCE S256), and opens `https://gameoflife.digital/app-sign-in.html?state=…&challenge=…` in the browser. The secret never leaves the app.
2. The browser asks for an adult declaration. Then choose Google or a name and a password. To reuse an existing session, press *Choose player*, choose your name, and enter your PIN.
3. The page asks the server for a code bound to the challenge (`POST /api/app/handoff`): it works once, for two minutes. The browser's own session ends at once; the browser keeps nothing.
4. The big green button *Open PIP the Bot LLM* takes the player back into the app (on Android an explicit link to the app, because Chrome keeps a link to the same site inside the browser). The app checks the state and trades the code and its secret for a session of its own (`POST /api/app/redeem`). Someone who sees the code on the way cannot use it without the secret.

The app uses `public/app-bridge.js` and the server uses `server/app-link.js`. If Android closes the app during sign-in, choose the same player and unlock their PIN to resume. A pending browser return belongs only to the player who started it. *Cancel, back to the app* stops the process.

**What you give for it**, once:

- At Google (Google Cloud console > Credentials, the game's OAuth client): `https://gameoflife.digital` among the *Authorized JavaScript origins*. It is there already if Google sign-in works on the website. The app needs no client of its own: the sign-in happens on the website.
- On the server, `ANDROID_CERT_SHA256` in `/etc/game/game.env`: the SHA-256 fingerprints of both keys the app is signed with, comma-separated: your upload key's (`keytool -list -v -keystore ~/upload-keystore.jks -alias upload`, or the summary of a signed run of the workflow) and Google Play's app-signing key's (Play Console, your app, *App integrity*, *App signing*). The server then answers `https://gameoflife.digital/.well-known/assetlinks.json`, and Android opens the app for its link without asking. Check it with Google's tester: `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://gameoflife.digital&relation=delegate_permission/common.handle_all_urls`.

The host of the App Link is in `src-tauri/tauri.conf.json` (`plugins.deep-link.mobile`), next to the API address in the app's CSP; `test/app-link.test.js` fails if they and `SITE_URL` disagree. Moving the game to another address means a new app version.

**Android test build.** Open *Actions → Android → Run workflow*, select the review branch and leave the release option off. The workflow tests the game and builds an APK for 64-bit ARM phones with a temporary debug key. It checks the package ID, *PIP the Bot LLM* label, ARM64 library, App Link and APK signature. A test build has no access to the release environment and produces no Play bundle.

Download the `violent-night-android` artifact for the reviewed commit. Match the commit and APK SHA-256 against `build-info.txt` and the run summary. Use a test device without important local data. A new run uses a new signing key, so Android can refuse to replace a previous test installation. Uninstalling removes local profiles and games. A successful build alone does not verify launch, offline play, keyboard behavior or the sign-in return on a real phone.

**Google Play release.** Signing requires a manual request from protected `main` and an independent reviewer. A tag push never starts this workflow. The workflow creates files for manual review and does not publish to Google Play.

1. **Check the certificate privately.** On your own computer, inspect the existing upload key with `keytool -list -v -keystore ~/upload-keystore.jks -alias upload` using its actual alias. Never paste the output into a ticket or chat. Signed apps expose certificate details. The workflow requires both subject and issuer to be exactly `CN=R.P.T.P`. If either contains a personal detail or differs, stop. For a registered upload key, request an **upload key reset** in Play Console and wait for confirmation before using a replacement. Keep the existing Play app-signing key and package ID. Review the separate Play signing certificate and public listing too. A reset cannot change old artifacts.
2. **For a new or replacement upload key**, use an unused path outside the repository. Run `keytool -genkeypair -keystore ~/upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=R.P.T.P"` on your own computer. Keep a protected offline backup. Use the same strong password for the key and keystore, entered at the prompts.
3. **Protect the signing environment first.** Protect `main` and require review for workflow changes. In *Settings → Environments*, create `android-release`. Under selected branches and tags allow only the branch `main`. Require an independent reviewer, enable *Prevent self-review* and disable administrator bypass. Leave signing disabled if these protections are unavailable.
4. **Use environment secrets only.** Cancel outstanding old signing runs and remove any repository or organization secret access for these names. In the protected environment, set `ANDROID_KEY_BASE64` to the single-line base64 of the upload keystore, `ANDROID_KEY_ALIAS` to its alias, and `ANDROID_KEY_PASSWORD` to its password. Use a private administrator session. Avoid exposing values to terminal output, logs, command history or the repository.
5. From *Actions → Android → Run workflow*, select `main` and enable the release option. Check the exact commit, project approvals, tests and both SHA-256 values for the unsigned candidate before the independent reviewer approves signing. The candidate artifact expires after one day. The isolated signing runner verifies the policy and both files and does not execute build scripts. Repository readers can download artifacts, so treat them as public.
6. Verify the commit and both hashes in the signed `violent-night-android` artifact against the run summary. Upload only the signed `.aab` in Play Console after final approval. Use Play App Signing and configure the public fingerprints in `ANDROID_CERT_SHA256` as above.

To build on your own computer you need Rust, Android Studio with the SDK and NDK, and Java 17, as the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) describe. Then `npm run android:init` once (and `node scripts/android-app-links.mjs` after it), `npm run android:dev` to run it on a phone or emulator, and `npm run android:build` for the APK and AAB. `npm run tauri icon src-tauri/app-icon.png` regenerates every icon from one picture. Raise `version` in `src-tauri/tauri.conf.json` for each Play upload; the Android version code follows it.

### Pop-ups and the handbook

Every small window the game opens over a page comes from one file with no outside library, `public/popups.js`:

- `installTips()` shows a short note next to any element that carries a `data-tip`: when the mouse rests on it, when the keyboard reaches it, and when a finger holds a button down for about half a second. The press that asked the question never presses the button. Links are left to the browser's own long-press menu.
- `startTour(steps, labels)` is the guided tour behind the **?** button: a veil catches taps, a ring lights one element (its own shadow dims the rest, so the element stays bright), and a card with an arrow explains it. While it is open the rest of the page is `inert`, Escape closes it, and the arrow keys move between steps. The steps keep the shape [Driver.js](https://driverjs.com) uses (`{ element, popover: { title, description } }`, plus an optional `link`), so Driver.js (MIT licence) could replace it without rewriting a step.
- `say(text)` is the short message above the bottom bar, for example what a padlocked arrow is waiting for.
- `setAside(...keep)` makes everything except the given elements inert and returns a function that restores them. The opening and the personal welcome use it to keep keyboard focus inside the dialog.
- `placeNear(anchor, size, screen)` decides where a pop-up goes and where its arrow points. It is plain arithmetic and is tested in `test/popups.test.js`.

The words live in `public/handbook.js`: every button with an icon, a name and one sentence. The tips of the top bar, the tour's cards for the bottom bar, the handbook pages of the little book and [`docs/HANDBOOK.md`](HANDBOOK.md) all read them from there. After changing a sentence run `node scripts/handbook.mjs` to write the page again; a test fails when the page is older than the game.

A player's first drawing starts a four-card tour by itself (the board, the round button, the green arrow, Pip). The game remembers that on the device (`gol.toured`) and never does it twice.

Pip's games, the Gallery, the Leaderboard, Unsung Heroes and the twelve stations introduce themselves the first time a visitor opens them from inside the game: what the section is for, then its main parts, with *Skip* on every card. On a phone each card is a whole screen with the section's land and a still picture of the part (`startTour` with `screen`, the look in `screens.css`); on a larger screen it points at the part itself. The game remembers which ones were shown (`gol.introduced`, on this device only). A link from outside opens the page with nothing over it, and *Help* in the menu shows the tour again.

### Turning the page

Two functions in `public/app.js` draw a screen. `render()` redraws a board or updates a choice in place. `turnPage()` opens a screen, restores the scroll position on Back and focuses the first field or the page itself. `public/page-turn.js` gives the new page a short entrance using the Web Animations API. Book pages and questions follow the reading direction, while the game board stays under the pointer. The browser never has to keep a picture of the previous player.

### Codes: a QR code that carries its own facts

Three small files, with no outside library, make and read QR codes:

- **`public/qr.js`** turns text into a QR code: `qrCode(text)` gives the square of dark and light modules, `qrSvg(text)` the same as a picture. It follows the public standard: byte mode (any text, as UTF-8), versions 1 to 40, the four levels of error correction, and the mask with the lowest penalty.
- **`public/tags.js`** makes a **tag**: one unique identifier (125 random bits made on the device, written as five groups of five signs, such as `7KQ2M-X4T9P-3HDWN-A6RJC-B8YZE`) and a few facts about the printed copy it is stuck on: **which book** it is, a **place** and a **print quality**. The book is chosen from a catalogue (`CURRENT_BOOKS` in `public/config.js`): nobody types a title, and the tag carries the book's key, so a title can be corrected later without breaking any signature. The books' home is on gameoflife.digital: **`/books.html`**, one card per book with its own address (`books.html#maya`, `books.html#tayo`), the print qualities and their prices. The codes page, the NFT (*Book page*) and the grown-ups' shelf of Pip's shop all point there; a book's `read` address in `BOOKS` adds a *Read it* button once the book can be read. The quality sets the **price**: *Bronze* 0.50 EUR, *Silver* 5 EUR, *Gold* 50 EUR; each level costs ten times the one before (`PRINT_LEVELS`; add a name and its price follows). **Signed** is not a level anyone can choose: there are **99 signed books**, numbered 1 to 99, at 5,000,000 USD each (`SIGNED_EDITION`), and only the owner can sign one (below). `tagLink()` packs the tag into an address, after the `#`; `readTag()` reads it back; `nftMetadata()` gives the same facts in the shape NFT marketplaces and cw721 contracts read (a name, a description and a list of attributes).
- **`public/codes.html`** (with `codes.js` and `codes.css`) is the page for grown-ups: a form that makes a code, shows it, and saves it as a PNG or an SVG; and, when the page is opened by scanning a code, the facts that code carries. `node scripts/tags.mjs --count 10 --name "…" --location "…" --quality "…"` makes many at once: one picture each and one `tags.json`, in a folder that git ignores.

How it keeps to the rules of the house. **No database is asked and nothing is sent**: the tag sits after the `#` of the address, and browsers never send that part to a server; the page makes no network call of its own and stores nothing. **The place is typed**, never read from the device: this page does not ask where anyone is. **A code from a stranger is only text**: `readTag()` accepts one exact shape and returns nothing for anything else, and what it returns is shown as words, never as markup. **Nothing can be bought on the page**, and it is not linked from the game.

**The books page (`/books.html`)** shows the books on three shelves (`shelf` in `CURRENT_BOOKS`), under the owner's own titles: the books about the project's idea and its cryptography (*Maya - Crypto and Covenant*, *Maya - Technical Companion*, *Tayo - Book III Handbook*), Pip's books for kids and grown-ups (*The Little Book of Pip*, *Pip and the Not-So-Scary AI*, *Pip Omega*, *Pip Cover Sketches*, *Pip for Cats and Dogs*) and the books of the Game of Life (*PIP the Bot LLM: the little book*, inside the game at `#manual`, and *the book of the Game of Life DAO*). Seven older titles are `retired`: they are not shown, opened or minted, and their keys and fingerprints stay so that old records can still be read. The public catalogue contains historical fingerprints. The server verifies private editions separately. Their fingerprints stay private. The DAO book is a **free download** for everyone, every edition listed (`public/dao/editions.json`), with no account or wallet.

**Read with an invitation or a quiz.** The server checks the selected edition before showing a choice (`POST /api/books/unlock`) and again on download (`POST /api/books/read`). Reading needs no wallet and uses none of the invitation’s mint allowance. The public comparison opens Pip's own open books in English, and *Pip and the Not-So-Scary AI* when no book was chosen, once the owner has put the approved file on the server. Each numbered quiz needs a separate owner release for that reader edition and adult confirmation. Anyone who knows a public answer can pass it on. Private invitations are random, title-specific and kept off the server in plain text. Follow the [reader guide](../tools/library/READERS.md) before introducing or withdrawing a title.

**Pip's books for readers of 18 and over** open with neither riddle nor invitation. *The Little Book of Pip* keeps its card on the shelf (`adult` in `BOOKS`), with the way to this place, and only a code of its own can still ask an NFT of it. `server/adult-books.js` holds the one list (`ADULT_BOOKS`: *Pip for Grown-ups*, *Pip for Kids at Heart*, *The Little Book of Pip*, *Pip on the Rooftop*) and `server/adult-books.json` pins every file that may be sent, by name and SHA-256. `GET /api/books/adult` gives the list and what a reader needs. `POST /api/books/adult` with `{ book, adult: true }` and the session answers `{ mayRead, reason }` (`sign-in`, `method` or `confirm-adult`). `POST /api/books/adult/read` with `{ book, language, adult: true }` sends the PDF from `<BOOKS_DIR>/adult/`, only on the adults' site, only to a session of an account that signed in with Google or through Firebase, and only when the bytes are the pinned ones. Readers do this on the books page (`books.html#pip-18`, `public/adult-books.js`): they choose a signed-in player, type its PIN, say they are 18 or older, then pick a book and a language. The garden's books page shows these books as closed, with the way through Mars, and `deploy/install-books.sh` puts their files in `<BOOKS_DIR>/adult` only. This is consent on record with an account. It is not proof of age: no sign-in tells the game a birth date. Nothing is kept about who read what. The books about the DAO and the numbered books keep their own rules.

**Reviews of the books.** Once a book is open, *Write a review* takes one to five stars, up to 600 characters and the reading language (`public/book-reviews.js`, `POST /api/books/reviews`). The form keeps nothing on the device, and closing the book forgets the words. The review waits for the owner: in the back office, *Book reviews* lists the waiting ones, oldest first, with the day each is erased if nothing is decided. *Show to everyone* puts one on the bookshelf, *Hide* takes it back to the waiting ones, and *Erase* asks once more before the words are gone (`GET /api/office/reviews`, `POST /api/office/reviews/<id>`; the owner's wallet only). Each book's card has *Reviews*, which asks the server for the shown ones when the reader opens it (`GET /api/books/reviews/<book>`). `node scripts/check-book-reviews.cjs [folder]` walks through all of it in a browser.

**Requesting a book NFT** requires an eligible invitation or an enabled quiz with uses left, confirmation of being **18 or older**, and one Sign-In with Ethereum message signed in MetaMask (`POST /api/books/challenge`, then `/api/books/generate`). The server queues a public record. The owner reviews the request before a separate mint. An NFT never opens a private PDF. **One generation per wallet**: a wallet gets one book NFT, ever; asking again gives the same one back and uses no code. An NFT is an **original** or a **branch** of an NFT that exists (it names its parent's token; at most 33 generations from the original). A branch costs its own wallet's one generation and a code use, so branching never mints a second NFT to anyone. What grows from an NFT raises its **lineage weight**: 1 for itself, +1 for each direct branch, +½ for each branch of a branch, +¼ for the next generation, and so on, worked out on every read and never stored, so the first minted NFT of a line weighs most. Each NFT has a **token**, 128 random bits as 32 hex digits, which is its id on the chain (cw721 `token_id`; ERC-721 `tokenId` is the same number). Its public **record** (`GET /api/books/nft/<token>`, format `violent-night-book-nft/v1`: the book, edition, its content fingerprint, parent, line up to the original, branches, descendants, weight, status and, once minted, the contract and transaction) holds no wallet address; so do its **metadata** (`…/metadata`, the shape ERC-721 and cw721 read) and its **bookplate** (`…/plate.svg`, the NFT's picture), which carries a **QR code** to `books.html#nft=<token>`, the page that shows the record and offers *Branch from this NFT*. The metadata and the bookplate are **fixed**: they are kept word for word in `office.db` when the NFT is generated and served unchanged from then on. The record names their SHA-256 (`fixed`), the metadata names the bookplate's, and the mint plan (`scripts/book-mint.mjs`) puts the metadata's fingerprint in the token's address (`…/metadata#sha256=…`). The numbers that change (branches, descendants, weight, minting status) are at `…/numbers`. The record says `contract: null` until `BOOK_NFT_CONTRACT` names the contract. **Minting publishes the full wallet address** in the transaction (section 5). Check [the edition offline](../contracts/book-nft/README.md) before publishing a new fingerprint. Minting is the owner's: the back office lists the waiting NFTs (`GET /api/office/mints`) and marks one minted by its token and transaction (`POST /api/office/mints` with `token` and `tx`). The DAO book's old request (`/api/dao/book/challenge`, `/mint`) is closed (410); requests made that way keep their place, got a token, and count as their wallet's one generation. Opening the NFT form requires an 18+ confirmation for this visit. A saved player cannot provide that confirmation. Youth sites have no link or API route to the form.

**Signed books, and the NFT, are the owner's alone.** The private key never touches the server. `scripts/sign-tags.mjs` works in three steps. On the VPS, `prepare --numbers 1-10 --book maya` writes the unsigned books to `to-sign.json`. On the owner's own machine, `sign to-sign.json --key <his key file>` signs them, and only the resulting file goes back to the server. On the VPS again, `record signed-batch.json` checks every signature against the public key in `SIGN_PUBLIC_KEY` (`public/config.js`), and a ledger (`SIGN_LEDGER`) refuses a number already recorded, so there are never more than 99. Every fact of the tag and its number *n/99* are signed together, so changing any of them breaks the signature. It writes each book's QR code and `signed.json`, with the facts an NFT is minted from (`nftMetadata()`); minting on a chain is not built yet. The codes page checks a scanned book's signature against the public key: *Signed by the maker* when it checks out, a wine-coloured warning when it does not, and *cannot be checked yet* while no public key is published. The public page and `scripts/tags.mjs` cannot make a signed tag and make no NFT.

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

- In the Android app, signing in goes through the phone's browser and back (section 7, *The Android app*): two screens instead of one. Nobody has signed in this way on a real phone yet. Google's ID token does not say whether two-step verification was used, so the game cannot require it.
- The normal publication path requires a verified DAO wallet before a shared result can include the address. Keep the legacy `ALLOW_ANONYMOUS_GAMES` server option off to retain the account and wallet checks.
- Nothing has run against a real Cosmos chain, Firebase project or Keplr wallet yet: the chain client, the Firestore client and the DAO were tested against stand-ins and published test vectors.
- ChatGPT checks nicknames only when `OPENAI_API_KEY` and `OPENAI_MODEL` are set. Without them, or if OpenAI cannot be reached, the built-in rules decide alone. Nicknames that stay on a device are checked there by the rules only.
- In Alpha a world can grow only to 128 by 128. Bigger worlds need more work on speed: a 128 by 128 world takes about half a second to decide on the server.
- Pip the Bot's own words (when ChatGPT is off), his notes in the inbox and his three looks' descriptions are English in most languages until the translation pass; the chat's safety lines are translated. Nobody has tested the chat against the real OpenAI service.
- The team race counts wins against Beep. It does not yet weigh how hard a call was.
- Wallets connect only through the Keplr or Leap browser extension. Phones need WalletConnect, which is not built.
- Reports hide a world or a nickname after three different people, and the owner decides in the back office. Nothing tells the owner that a report came in, so the page needs a look every day. Three reports on three days from one person count as three people (the reporters' codes change at midnight so they cannot be linked). The player whose world or nickname was hidden is not told why (the DSA's statement of reasons, Art. 17): registered players have no contact the game keeps, so it needs a note in the game, which is not built.
- The leaderboard trusts whatever is sent. Anyone can send games straight to the API, so it is a toy, not a competition.
- Messages between players are not built.
- Playing a human means playing against a board they finished earlier. Two people playing at the same time is not built, and boards cannot yet be picked by leaderboard name.
- Nobody has listened to the music yet: it was checked only by measuring that it plays without silence or distortion.
- The store does not exist yet, and giving crypto or minting a picture on Cosmos is not built. Taking money needs its own legal and tax review, and must stay closed to anyone under 18.
- Signing in with an e-mail address is not built. Signing in with Google, MetaMask or a name and a password exists and is optional (section 5); the game keeps no e-mail, and a password only as a one-way hash.
- The prize has no rules yet: nothing decides when the medal turns silver or gold.
- Drawing and watching a game work with the keyboard and a screen reader (section 1), but nobody has played them with a real screen reader yet, and the questions that make a player, the gallery and the leaderboard were not walked with one either.
- The layout mirrors for right-to-left languages, but the names of language families are still shown in English everywhere.
- Every translation needs a native speaker's review. Czech, Slovak and Spanish address the player in the masculine.
- The age check is self-declared.
- The prediction is too easy to game: a random drawing almost always survives, and an empty board always dies. Drawings need a minimum size, and the leaderboard needs to reward hard calls.
- The hint runs each drawing on a small board of its own, which behaves differently from the big one, so it misleads for crowded drawings.
- The rounds can be played with the keyboard alone, and the keyboard stays where it was when the page is drawn again. The questions that make a player were walked with the keyboard alone too (a player was made without a mouse or a touch), but nobody has tried them with a real screen reader.
- On a small screen, use *Zoom in* to make the individual squares easier to touch and *Fit board* to see the full drawing. Large type and long translations can move controls below the visible area. The middle of the page and the menu scroll independently.
- The questions that make a player, the PIN dialog and their messages are translated in all 34 languages (written by an AI: every translation needs a native speaker's review). The main-game tag, the door to the world's boards, the page *Pip's games* and the heroes page (titles, offices, the count, the note) are translated the same way; the heroes' own names are never translated. The button tips, the tour, the handbook, the guide to the three profiles, the bot-check and wallet details, the chat and several newer messages are English in every language until the translation pass, which is under way: on 15 December 2026 the 332 sentences still waiting are being translated into all 34 languages (by an AI again, so they want a native speaker's review too). `node scripts/untranslated.mjs` lists what still waits, or what one language lacks: `node scripts/untranslated.mjs cs`. Pip's places (the crossroads, the garden, the workshop and the shop) are in English only: they have no translation system.
- A player who forgets their PIN cannot be opened or erased from inside the game: the *Erase* button is on the player's own page, behind the PIN. Until that is built, the only way out is clearing the site's data in the browser, which removes every player on the device.
- The questions put the phone's keyboard up for the year, the nickname and the PIN. On an iPhone the keyboard can cover the bottom bar; the year and the PIN move on or hand over by themselves at the fourth digit, and the nickname goes on with the keyboard's own *next* key. This was reasoned about and checked in Chromium only, not on a real iPhone.
- Page turns keep controls usable throughout. Reduced motion, Bigger and slower, forced colours and browsers without Web Animations show each screen immediately. Check tap targets and the software keyboard on a physical phone before release.
- The frame (two bars that stay, one screen between them that scrolls by itself) was checked in Chromium at phone and desktop sizes. On a phone the browser's own address bar no longer hides when a page is scrolled, because the page itself does not scroll.
- The game checks sign-in and the *Allow sharing* preference for online opponent selection. Public gallery data is still available to readers without an account.
- *Bigger and slower* was checked in Chromium on a phone and a desktop size; nobody older has tried it yet.
- Pip's other games do not exist yet. The page *Pip's games* is a shelf with nothing on it.
- The heroes' count is set by hand in `public/config.js`. The offices named by title follow whoever holds them; the three people named by name do not, and their lines need a look after an election. In eleven languages the Secretary-General's title has a masculine and a feminine form; the masculine form of the UN's own texts is used.
- A tag in a QR code can be copied, and is not signed: anyone can make a code that looks like one of ours. Signing is described in section 7 and is not built. No tag is recorded anywhere, so a lost picture is a lost tag. The codes page is in English only.
- Codes were read back by OpenCV from pictures made here. No phone camera has scanned one yet. A tag with a name, a place and a quality makes a dense code (about 65 by 65 modules): print it at 3 cm or more.
- Floating Pip covers a corner of the page above the bottom bar. The page scrolls far enough to bring anything out from under him, and the drawing tools keep to the other side.
- A test APK and a Google Play release have different signing requirements. Verify the exact review build on a real ARM64 Android device before release, including a cold start offline and the return from browser sign-in.
- The names of the language families still waiting for a translator are shown in English in every language.
- The player tag doubles as the key for erasing a player and is stored as plain text, so whoever can read the database can erase players.
- Headings fall back to the device's own rounded font. To get the original lettering back, add the Nunito and Fredoka font files to `public/` rather than loading them from Google.
- Pip's AI replies have been tested only against a stand-in for OpenAI, not the real service.

## Pip's voice

Pip the Bot speaks through ChatGPT for now, says so, and every reply is checked twice before anyone reads it. Voice, review and memory share at most USD 20 and the guardian defaults to USD 10. The answers about a birth chart have at most USD 10. All share a USD 40 UTC monthly ceiling in the game’s OpenAI ledger. Postcard uploads stay disabled. His persona, the checks, the money, the guardian and the forum's other voice are in [docs/PIP.md](PIP.md).

## The back office

**gameoflife.digital/office.html**, opened by signing a message with a wallet (MetaMask: Sign-In with Ethereum; Keplr or Leap: the same kind of message the DAO uses). It costs nothing and moves no funds. What it shows depends on the wallet:

- **The owner** (the wallets in `OFFICE_OWNER_WALLETS`): everything. The month's money for Pip's voice and the guardian, day by day and month by month, every call to OpenAI (what for, which model, tokens, cost, never what was said), the reported worlds and nicknames, the kids' postcards waiting to be seen, the wallets with their roles and tags, the log of every tag given or taken, and the DAO export.
- **Viewers** (the wallets in `OFFICE_VIEWER_WALLETS`) and the owner can select **Show counts**. The desk calls `GET /api/office/analytics/summary`. Its only fields are games and DAO profile count. Zero is visible. A small positive membership count below the server threshold is `null` and appears as “Small group”. The server counts profiles in the database without reading the directory. The profile count cannot establish how many members may vote.
- **The full read-only report** at `GET /api/office/analytics?days=30` is separate. Its authorized readers are the owner and viewers. It includes game and ledger totals, grouped counts, DAO wallets published by the project, addresses of holders who have made badges public, modelled supply and vesting, book and postcard counts, chain status and monthly costs. The two-count desk never requests that report. Viewers cannot open the owner directory, download the DAO export, give tags or read individual calls.
- **Funders** with the corresponding membership can open spending and usage. **Members** have their own badge controls. Each request checks the current role.

**Showing badges is optional.** Every role can check its own visibility. Start with **Show my badges publicly**, then choose **Publish badges** to confirm. A public lookup by wallet address can show the tags as NFT metadata. The address also appears in the full report and the owner’s DAO export. This does not mint a token. Clear the checkbox and choose **Hide badges** to stop future display. This cannot recall copies already taken or erase a separate chain record. On a lost response the desk checks the server’s current choice. If that cannot be confirmed, reload to check before relying on the change.

Tags say what a wallet is to the project: *The first stone* (the Founder), *Funder*, *Pip's patron* (paid towards Pip's voice), *Founding member* (joined before the founding term ends), *Member*, *Active* (shared a game in the last 30 days), *Asleep* (a member who has not played for a year), *Community*, *The watch* (validator), *The seat* (senator). Some are worked out by the game itself; the others the owner gives, and the log keeps who gave what and when. None weighs in a vote. The DAO sees only counts from five wallets up (`/api/dao/meta`, with the month's money), and a wallet's badges as NFT metadata only when its holder chose to show them (`/api/dao/badges/<wallet>`). The database is `data/office.db` (`OFFICE_DB_PATH`), on the server only.

## One account everywhere

A player signs in with **Google**, **MetaMask** (Sign-In with Ethereum, keeping a keyed hash of the address), a **name and a password** or optional **Firebase Authentication**. The forum and wiki use OpenID Connect (`server/oidc.js`). After the player confirms on `sso.html`, each site receives its own alias, subject and placeholder email address. See [One account](../deploy/COMMUNITY.md#one-account) for setup.

## The book of the DAO

The Charter, the dukát's tokenomics ([docs/TOKENOMICS.md](TOKENOMICS.md)) and the chain, as one PDF for every member: `public/dao/the-dao-book.pdf`, shown on the DAO page. `node scripts/dao-book.mjs --changes "what changed"` builds a new edition after any of the three changes; `public/dao/editions.json` lists every edition with its fingerprint, and a test fails while the newest does not match the sources. The book's notice says how it changes: once the Senate's seats are filled, the Assembly votes on each new edition.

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

In the story Pip has landed on Earth, and his birthday is 1 January 2027. Everything here is new to him, and every page says so in the same words. On every page around the game his ship waits in a corner of the screen, and he asks for help to feel at home (`pip-help.js` and `pip-help.css`: the same two files in `crossroads/`, `playground/` and `public/`, checked by `test/roadmap.test.js`). Tapping him opens a short list of games for the people the page is for. Kids’ pages list only Pip’s own places (the garden, the idea box, the workshop), never the adults’ game and never the roadmap; the books and codes pages put the Game of Life first. The card keeps nothing, sends nothing, and always has *Not now*. In the game itself Pip the Bot is the one who asks: his chat links to *Pip’s games* (`#games`), where every game is listed, with Pip asking at the top. The crossroads has a separate launch scene. On the short flight the next page takes over just before Earth. Playing a round leaves the choice of when to continue with the visitor.

### World facts

After every game the world is measured (`public/traits.js`): how many generations it lived, how it ended, the period of a loop, the cells at the start, at the busiest moment and at the end, how much of the board it ever touched, the known patterns left at the end (block, beehive, loaf, boat, tub, ship, pond, blinker, toad, beacon, glider, each recognised however it is turned), whether the start was a mirror image of itself, and badges for the remarkable ones: *Empty sky*, *Still life*, *Heartbeat*, *Still going*, *Methuselah*, *Glider on the loose*, *Boom*, *Wide world*, *Mirror start* and *Zoo*. The result screen shows them. The server measures the same world and sends the facts back with a shared game; they are not stored, because they can always be measured again from the stored drawings. They are facts about the world, never about the player. Which of them a world’s NFT carries is for the Assembly to decide (Charter, Part VIII).

### What is measured, and what is not

As much as possible about worlds; as little as possible about people. A world’s facts can be measured and checked by anyone, so the game measures all it can. A person’s data is the opposite: the GDPR allows only what a purpose needs (Article 5), the EU Charter of Fundamental Rights protects personal data and children (Articles 8 and 24), and nothing about anyone under 18 is collected at all. No profiling, no fingerprinting, no tracking. The playful parts follow the same line: badges belong to worlds, nothing counts streaks or rewards coming back, and saying no is always as easy as saying yes.

The milestone the game is in is `MILESTONE` in `public/config.js`, and the server reports it at `/api/chain`. Moving from Alpha to Beta is a matter of settings: see [The chain](#the-chain).

## The meta concept

Life is a paradox, and this game is life itself. Its music has three parts: **Slovakia is the soul** (a Dorian line with a raised sixth, as in Slovak folk songs), **Czechia is the heart** (the bright major of the bells), and **the music itself is the brain** (a Game of Life board picks which notes sound). The end credits dedicate the game to *The Ghost* on Netflix.

On the battlefield, the machine and the humans play against each other. The AI knows each board's starting world, predicts from what is drawn, and has its own public leaderboard next to the human one. Each side is judged by whether it guesses right, so the game is one small democracy between machines and people.
