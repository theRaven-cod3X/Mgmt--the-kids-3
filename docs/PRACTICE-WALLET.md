# A wallet for the practice chain

**Test coins only.** This guide makes a wallet, sends test dukáty, stakes them and votes in the Assembly, on a practice chain that runs on your own computer or behind a tunnel to it. The coins are worth nothing. Nobody may sell or buy them, and they end with the chain.

**Rather a window than commands?** The [desktop app](DESKTOP-APP.md) does everything in this guide, and runs the chain too. It uses the same wallets as the terminal.

There are two more ways, and they can be used side by side:

| | Keplr | The terminal |
| --- | --- | --- |
| Where the key is | In Keplr | In `~/.dukat-wallet`, behind a passphrase |
| How you use it | A page on this computer | Commands |
| Good for | Every day. Start here | A computer without a browser |

`dukat-wallet` does both. It speaks only to a node on this computer, and only to chains whose name begins with `dukat-workshop-`.

## Get the program

You need the [Go compiler](https://go.dev/dl/), 1.21 or newer, and a running practice chain (`dukatd`) on this computer. From the folder of this project:

```sh
cd tools/dukat-chain
GOTOOLCHAIN=go1.26.12 CGO_ENABLED=0 go build -trimpath -o ~/.local/bin/dukat-wallet ./cmd/dukat-wallet
dukat-wallet validators
```

*What you should see:* the name of the practice chain's validator and its stake. If the terminal says `command not found`, close it and open a new one.

**Is the chain on your server?** Open a tunnel first and leave it open. Put your server's name in place of `SERVER`:

```sh
ssh -N -L 26657:127.0.0.1:26657 root@SERVER
```

## With Keplr

1. Install Keplr from [keplr.app](https://www.keplr.app/get) and make a **new wallet with its own new secret words** there. A second account inside a wallet you already have shares that wallet's words, so it is not enough.
2. Start the page and leave the terminal open:

   ```sh
   dukat-wallet page
   ```

3. In the same browser, open <http://127.0.0.1:8119> and press **Connect Keplr**. Keplr asks whether to add the practice chain, then whether the page may see your address. Say yes to both.
4. Press **Copy address**. That is what you give to someone who sends you test coins.

Send, Stake, Propose and the vote buttons all work the same way: the page writes the transaction, Keplr shows it, and nothing leaves before you approve it there. The page never asks for secret words. If a page ever does, close it.

If you start another practice chain, press **Connect Keplr** again. Each chain has its own name, and Keplr lists it as a chain of its own.

The page's second room, **Game**, plays matches against Pip on the chain, where your worlds can then grow. It needs a chain made with a `dukatd` that has the game. [How it works](LIFE-MINING.md). In the terminal, `dukat-wallet world` does the same.

The third room, **Lanterntide**, is the wide world of Slovjacko with your own city Kocúrkovo in it: you walk in from a temple, win animals over and free a land, and the chain makes them NFTs. It also needs a chain made with a `dukatd` that has it. [How it works](REALM.md).

The page's **Senate** has the elections, letters to the Senate, the Games of Life, grants and honours. [How it works](#elect-the-senate). A sealed ballot is remembered in this browser, so open it in the browser where you sealed it.

## In the terminal

```sh
dukat-wallet create my-first
```

You see 24 secret words, once. Write them on paper. The program then asks for three of them, and for a passphrase of at least 12 characters that locks the wallets on this computer. Press Enter there without typing, and it gives you four random words to write down. At the end it prints your public address in both forms, `dukat1...` and `cosmos1...`. They are the same wallet.

```sh
dukat-wallet balance my-first
dukat-wallet send my-first dukat1... 12.5
dukat-wallet stake my-first 5              # "unstake" takes it back; it is free after 21 days
dukat-wallet collect my-first              # the rewards of the stake
dukat-wallet validators                    # who secures the chain, and who is in jail
dukat-wallet passphrase                    # a new passphrase for the wallets on this computer
```

`dukat-wallet passphrase` also gives wallets from before version 0.20.0 the newer lock. The addresses and the 24 words stay the same. The old key files are deleted once every wallet opens with the new lock. After that an older `dukat-wallet` or an older app cannot open these wallets. It may say that there is no wallet yet: nothing is lost, use the newer one. A copy you made earlier keeps its old lock.

Before anything is sent you see what it does and what it costs, and type `yes`. `dukat-wallet --help` lists every command. Some are only for who runs a validator: [`offer`, `jobs` and `report`](PIP-NODE.md#set-it-up-and-use-it) for work with Pip's model, `validator`, which begins one [with the key on its card](MACHINES.md), [`return`](FIRST-VALIDATOR.md#when-a-validator-was-away) and [`new-key`](FIRST-VALIDATOR.md#replace-the-signing-key).

## Your first test coins

The first card of a practice chain belongs to its Founder, who begins with 100 test dukáty to spend and 1,000 staked. So the address you put on that card has coins from the first block. Every other wallet starts empty: the Founder sends it some, or the Assembly votes to pay it.

A wallet with nothing cannot pay a fee, and so cannot do anything yet. A payment costs about 0.0001 dukát.

## Decide something

Only members vote, one vote each. On a practice chain the validators' operators are the first members. On a chain made with `--quick-days`, one of the Charter's days lasts a minute.

| Step | In the terminal | On a quick chain |
| --- | --- | --- |
| Propose | `dukat-wallet propose founder --title "Pay the testers" --pay second --amount 50` | now |
| Talk | nothing to do | 21 minutes |
| Vote | `dukat-wallet vote founder 1 yes` | 14 minutes |
| Hand it to the timelock | `dukat-wallet queue founder 1` | after the vote |
| Wait | nothing to do | 7 minutes for a payment, 3 for a new member |
| Carry it out | `dukat-wallet carry-out founder 1` | then |

`dukat-wallet proposals` shows where each one stands and what comes next. The page shows the same steps with buttons. Others can be proposed too: `--add-member`, `--stake-treasury` and [`--upgrade`](LAPTOP-CHAIN.md#when-the-program-changes) with `--program`, or a text that carries out nothing. A member who is not the Founder first needs other members to `endorse` the proposal. A new member's vote counts after 30 of the Charter's days.

**Try it first.** `dukat-wallet try 1` carries out proposal 1 on a copy of the chain in the node's memory, as if the vote were won now, and lists what changed, such as the treasury before and after. If it can't work, it says why. With `--try` after a `propose` command you see the same before the proposal is sent. Nothing is signed, and the chain itself does not change. The answer is true for today: money and rules can be different when the vote is over.

**The lantern.** For each proposal the lot gives one member the task to write the best case against it. The proposer and whoever gives the official opinion are not drawn. It stops nothing: if nobody lights it, or the member stays silent, the vote goes on.

| What | In the terminal | When, with quick days |
| --- | --- | --- |
| Draw the member | `dukat-wallet jury lantern founder 1` | half a minute after the talk begins |
| Write the case against, if the lot drew you | `dukat-wallet jury against second 1 "It can wait."` | until the vote is over. Until it opens you can change your text |

A chain that began before the lantern gets it with a [new version of its program](LAPTOP-CHAIN.md#when-the-program-changes).

A ballot is final, and everyone can see it.

## Ask a jury

Up to 25 members, drawn by lot, answer one question. [The program's guide](../tools/dukat-chain/README.md#juries) has the rules. On the page, the section **The juries** and the button on each proposal do all of this. In the terminal:

| Step | In the terminal | On a quick chain |
| --- | --- | --- |
| Is a fact about a world true? | `dukat-wallet jury fact founder WORLD Myth Icarus` | now |
| Would a proposal break the Charter? | `dukat-wallet jury review founder 1 "Coins never vote."` | before its vote, or in the wait after it |
| Does one person hold several memberships? | `dukat-wallet jury double founder KEEP EXTRA` | now |
| Can new code not wait for two votes? | `dukat-wallet jury urgent founder 1 "It stops the chain."` | before its vote |
| Draw the jury | `dukat-wallet jury draw founder 1` | after half a minute |
| Seal your answer, if the lot drew you | `dukat-wallet jury answer second 1 true` | in the first 4 minutes |
| Open it | `dukat-wallet jury open second 1` | in the next 3 minutes, or as soon as every juror has sealed |
| Close the case | `dukat-wallet jury close founder 1` | once every answer is open or the time is over |

`dukat-wallet jury list` shows every case and what comes next. If you think a jury was wrong about a fact, `dukat-wallet propose founder --title "..." --appeal 1 --verdict false` asks the Assembly.

- **You need company.** Whoever brings a case does not sit on its jury, so a practice chain needs at least two members whose votes count. A new member's vote counts after 30 of the Charter's days. For a review of somebody else's proposal it takes three.
- **To draw a jury, your computer needs the internet for a moment.** `dukat-wallet` asks the League of Entropy's public servers for one number. They see its round and your computer's address, nothing about your wallet. The chain checks the number itself, so it does not matter who brings it.
- A sealed answer tells nobody anything, and another one replaces it while the jury seals. Once you open it, it is final and everyone can see it. One that stays closed does not count. On the page, only the browser that sealed an answer can open it. A citizens' panel answers openly.
- If half of a jury or more stays silent, a second one is drawn, once. If that one is silent too, the case ends without a verdict.
- Never write about a person's private life in a case.
- A chain that began before there were juries has none. It needs a new chain.

**Pay for jury duty.** It is nothing until the members vote an amount. `dukat-wallet jury list` and the page say what a juror is paid and what the juries' purse holds.

| Step | In the terminal |
| --- | --- |
| Name the pay, up to 10 dukáty for a case | `dukat-wallet propose founder --title "Pay jurors 2 dukáty" --jury-pay 2` |
| Fill the purse from the treasury | `dukat-wallet propose founder --title "Fill the juries' purse" --fill-juries 200` |
| Take what waits for you | `dukat-wallet jury claim second` |

Both proposals go through the vote like any other. A juror who answered is owed the pay when the case closes with a verdict, and the page then shows **Take my pay**. A chain that began before there was pay does not have it.

**Pay for the validators' jobs.** The pool they are paid from starts empty. `dukat-wallet fill-pool 100` proposes to move 100 DUKT from the treasury, votes yes with all your wallets, and carries it out: about 43 minutes with quick days, one passphrase. The pool has a budget for the year: a day is a 365th of what it held free when the year began and of what has come in since. Two thirds of a day go to the validators who did a job.

## Elect the Senate

A quick chain elects its first Senate two hours after it began. [The program's guide](../tools/dukat-chain/README.md#the-senate) has the rules.

| Step | In the terminal | Minutes after the first block |
| --- | --- | --- |
| Stand for a seat | `dukat-wallet senate stand ana 1 17 "Ana" "Words for everyone."` | 10 to 70 |
| Back a candidate | `dukat-wallet senate back founder 1 ana` | 10 to 70 |
| Hand in a sealed ballot | `dukat-wallet senate vote founder 1 "17=1"` | 70 to 91 |
| **Open it, or it does not count** | `dukat-wallet senate open founder 1` | 91 to 98 |
| Count | `dukat-wallet senate count founder 1` | once the outcome is certain |
| The winners sit down | nothing to do | 130 |

The `1` is the number of the election, and `"3=1,4;14=7"` approves candidates 1 and 4 for seat 3 and candidate 7 for seat 14. `dukat-wallet senate election 1` shows them all. Another ballot replaces yours while the vote is open.

- `dukat-wallet senate list` shows the seats, the letters and the papers, and `senate petition` writes a letter. Whoever speaks for the Senate has `answer`, `publish`, `position`, `suggest` and `pause`.
- `dukat-wallet honours list WALLET` shows your honours and what you could take. `honours grants` and `honours games` show the rest of the common life.
- A recall is voted in secret too: `dukat-wallet vote` seals the ballot, and `dukat-wallet open-vote` opens it after the vote.
- **Opening says nobody's name.** Everybody can read what is on an opened ballot, and nobody whose it is ([how that works, and its limits](SECRET-BALLOTS.md)). Keplr signs nothing for it.
- **All of this is free for members.** The treasury pays the fee. A wallet that became a member later must have received a coin once.
- A chain that began before there was a Senate has none. It needs a new chain.

## Practise with ten made-up members

Alone you never lose a vote, and nobody can elect a Senate. Ten practice members do both with you. **They are a program, not people,** and they say so wherever they stand for a seat or give a reason.

```sh
dukat-wallet practice make     # once. It prints their ten addresses
dukat-wallet practice list     # who they are and how they vote
dukat-wallet practice run      # they take part until you press Ctrl+C
```

They have to be members first. The easy way is a new chain that begins with them. Put your own second wallet in as well, because a validator's owner cannot sit in the Senate:

```sh
MEMBERS="$(dukat-wallet practice make) dukat1..." dukat-laptop install "Laptop validator" cosmos1...
```

On a chain that already runs, each of them needs a vote of its own ("let in a member") and one coin.

| Name | How they vote |
| --- | --- |
| Alma | Says yes to nearly everything |
| Bruno | Says no when the treasury pays |
| Cora | Says no when a proposal gives hardly any reasons, under 60 letters |
| David | Says no to every change to the Charter |
| Ema | Likes good reasons, and forgets about half of the votes |
| Felix | Waits, and then votes with the majority |
| Greta | Says no to most things |
| Hugo | Decides each time anew |
| Iris | Follows the Senate's advice, and abstains without any |
| Jonas | Likes good reasons. He also draws lots, counts and closes what is over |

- **To see a vote that is lost,** propose a payment and leave the summary empty. With a few sentences of reasons it usually passes.
- **They back everything** a member proposes and everyone who stands, because backing only means that there should be a vote.
- **In an election** the first person who stands gets two of them as rivals. A candidate needs ten others, and they are only nine for each other. So a practice member is on the ballot only if you back them.
- **On a jury** they guess. They cannot look a fact up.
- **With the lantern** they write the same few questions each time. Jonas lights it if nobody else has after a minute.
- **What was decided is left to you:** they never queue or carry out a decision, and they send no coins.

Their keys lie open in `~/.dukat-practice-members`, because nobody types a passphrase for them. So never send them anything you want to keep. Stop them before you copy that folder to another computer, or they act twice.

## Look at your validator on your phone

```sh
dukat-wallet phone
```

This opens a page for your phone while the command runs. It shows whether your validator works, the newest block, how many blocks it signed, its stake, the other validators and the open proposals. **It only shows things:** it opens no wallet, reads no key and cannot sign, send or change anything.

1. Install Tailscale on the computer and on the phone, with the same account. It joins them in a private network. Leave its *Funnel* off, because that opens a page to the whole internet.
2. Run the command. It prints an address and a code of eight digits.
3. Open the address on the phone and type the code. It works once, for ten minutes, and five wrong tries end it. Press Enter for a new one.

The phone stays in for twelve hours, or until you press Ctrl+C. The address begins with `http`, and Tailscale encrypts what goes between the two. Everyone in your Tailscale network can open the address, but without a code they see only the question for it. With `--here` the page opens on the computer itself.

## Keep it, move it, lose it

- **The words are the wallet.** Whoever has them has it, and without them and this computer it is gone. Paper only: no photo, no file, no chat. Nobody from this project ever asks for them.
- `dukat-wallet restore NAME` brings a wallet back from its words. Keplr can import the same 24 words and shows the same address, so one wallet can be used both ways.
- `dukat-wallet forget NAME` takes a wallet off this computer.
- **Never bring the words of a wallet with real money here.**

## What this is not

- It is not for coins of value. The key is a file behind a passphrase, not a hardware wallet. The [vaults](WALLETS.md) are made on an offline machine with another tool.
- It never runs on the project's server, where it refuses to make or open a wallet.
- The page and Keplr's door (`127.0.0.1:1317`) answer this computer only, and refuse requests that come through another website.
- The page was tested with Keplr's own published code for connecting and signing, not yet with the finished browser extension. If a step looks different in Keplr, trust Keplr and stop.
- Drawing a jury worked with the League of Entropy's real servers on 22 December 2026, on the page. In the terminal it was tested with a stand-in for them. The automatic tests use the stand-in too.
- Nobody outside the project has reviewed this code.

[Back to the first validator](FIRST-VALIDATOR.md) · [The chain's design](CHAIN.md) · [The program](../tools/dukat-chain/README.md) · [All guides](README.md)
