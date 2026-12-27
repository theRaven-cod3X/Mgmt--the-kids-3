# Dukát on every device

**Test coins only.** One person runs a practice chain. Others reach it from their own devices with an invitation, and nobody types an address or opens a port. The app for each of them is [the same window](DESKTOP-APP.md).

| Device | What it gets | State |
| --- | --- | --- |
| Linux, x86_64 | The whole app, with a node of its own | `scripts/package.sh` |
| Windows 10 and 11, x86_64 | The app without a node | `scripts/package-windows.sh`. Not signed, so Windows warns about an unknown publisher |
| Android | The app without a node | `scripts/package-android.sh`, for Android 10 and newer. [What was tried](#android), and not yet on a real phone |
| iPhone, iPad | [A page that signs with Keplr](#the-iphone) | Tried with a stand-in for Keplr, not on a real iPhone. Apple takes wallet apps only from organisations |
| Mac | The app without a node | Its programs compile. No package yet |

## The first start

Somebody without a wallet is met by an introduction (`src/routes/begin`). Its three ways:

- **I have an invitation**: paste it, make a wallet, ask for first coins with one press, send the first payment.
- **Begin a chain of my own**, on Linux.
- **Only look around**: the Game of Life and the world maker, with no wallet and no chain.

It goes on where it was left after the app was closed, and never comes back by itself once it was finished.

## Inviting people

The person with the chain prepares it once, in the room *Invitations*. The way is made by [Tailscale](https://tailscale.com/docs/features/oauth-clients), with an account of theirs. Guests need no account and install nothing else.

1. **Say what a guest may reach.** In Tailscale's *Access controls*, put the rules that the app shows (`RULES` in [net.ts](../apps/dukat/src/lib/net.ts)). A fresh account lets every device reach every other one, and the app refuses to open while that is so. With these rules people reach their own things as before, and a guest's device reaches one port of the node. A tagged device of yours, such as a server, no longer starts connections to others by itself. If you need that, add a rule for its tag.
2. **Make the key that writes invitations.** *Trust credentials*, *Credential*, *OAuth*: Write for *Auth Keys* with the tag `tag:dukat-owner`, Read for *Policy File* and the Reads that go with it. This key can bring devices with the two guest tags into the network and read its rules. It can change nothing else.
3. **Bring its ID and secret to the app.** They are kept as plain text in `~/.dukat-net/host.json`, which only this user can read. Whoever gets that file can bring devices into your network as guests. To withdraw the key, delete its entry at Tailscale under *Trust credentials*. *Close it to all guests* removes it from this computer only.

**Before you invite somebody outside**, check the Go packages in `tools/dukat-net` against the list of known weaknesses: `go run golang.org/x/vuln/cmd/govulncheck@latest ./...` in that folder. On 25 December 2026 it found none for Linux, Windows, Mac and Android, after `golang.org/x/net` and Go itself were brought up to date. App packages made before that day hold the older ones, so make them again first.

*Write an invitation* then gives a text that begins with `dukat-invite1:`. It is for one device, works once and is good for a day. Whoever has it first can use it, so it goes to one person over a way you trust. A guest who asks for first coins appears in your list, and *Send some* opens the usual payment, which you read and sign.

*Close the door* turns one device away at once. *Close it to all guests* forgets the key and the guests. Both leave their entries in Tailscale's own list of machines, where they lead nowhere and you can delete them.

### A second door

A guest can have up to three doors to the same chain, each with an invitation from a different person who runs it (*Add a door*). When the computer in use falls silent for 8 seconds, stands still or falls more than 10 blocks behind, the app goes on with the next one by itself. A payment goes to a second computer only if it never left for the first. So if the way breaks while it is being sent, the app says so, and you look before you pay again.

Every 10 seconds the app compares a block of all doors. One with other blocks than the door in use is never used, and a new door with other blocks is turned away. While the door in use is silent, its last block serves for that. This shows that two computers disagree, not which of them is right: ask both people.

Guests reach the chain while the host's app is open. Tailscale's free plan is for personal use and has room for 50 such devices.

## The iPhone

The host's own computer serves the pages of `dukat-wallet page` to its owner's phone, and Keplr keeps the key there and signs. In *Invitations*, **Open the page for my iPhone** gives an address such as `https://dukat-node.tail1234.ts.net`.

1. Once, in Tailscale under *DNS*: switch on *MagicDNS* and *HTTPS Certificates*. The name of the node then stands in a [public list of certificates](https://tailscale.com/kb/1153/enabling-https). Nobody outside the network can open it.
2. On the iPhone, install Tailscale and Keplr. Sign in to Tailscale with the host's account and switch it on.
3. In Keplr, make a new wallet for practice only. Never use one that holds real money.
4. Open the address in the browser inside Keplr and press **Connect Keplr**. Then send the new address its first coins from the app.

What to look for on a real iPhone, because nobody has tried it: whether Keplr there takes a chain that a page suggests. If it does, the balance appears and a payment asks for a signature. If it does not, the page shows Keplr's own words and nothing has changed.

The page takes only devices that somebody signed in to with an account of the network. That is every person in the network, not only the owner: others can look, but not sign. A guest's device has a tag and no account, and the page refuses it. It closes with the app and keeps its address. Funnel stays off, because it opens a page to the whole internet.

## Android

`ANDROID_HOME=… NDK_HOME=… apps/dukat/scripts/package-android.sh` makes `apps/dukat/src-tauri/target/Dukat-VERSION-android-arm64.apk`. It was made with platform 37, build tools 37 and NDK 29. `PHONE=x86_64` makes the same for an emulator.

- **Wallets stay on the phone.** Android would copy an app's files to the owner's Google account and to a new phone. The script switches both off, so the 24 words on paper are the only way back.
- **The key it is signed with** is the building machine's test key, `~/.android/debug.keystore`. A package signed with another key replaces this one only after the app and its wallets are removed. Settle on one key, kept off GitHub, before anybody keeps a wallet on a phone.
- **Tried in an emulator** with Android 14: the package installs and starts. As the app's own user, `dukat-wallet` made, locked and opened a wallet, and `dukat-net` went in with an invitation to a pretend network, asked for first coins and was refused what a guest may not ask. The started app came back into that network by itself.
- **Not tried**: the screens on Android, because that emulator cannot draw any web page, and a real phone. In a desktop browser at a phone's size every room fits.

## How it works

[tools/dukat-net](../tools/dukat-net) is a program and a Go module of its own with Tailscale built in (`tsnet`), so `dukatd` and its checksum know nothing of it. The app starts it and speaks JSON lines with it.

- **On the host** it is a device `tag:dukat-node` that listens on port 8121 of the private network only. It asks the network who calls, lets in only `tag:dukat-guest`, and passes on only the twelve questions a wallet asks. Those about the node's own network, and those that can stop it, stay closed. The node's own port stays on `127.0.0.1`.
- **On a guest's device** it is a door on `127.0.0.1` that leads there. `dukat-wallet` uses it as its node (`--node`), checks that the chain is a practice chain, and signs on the device. No key of a wallet ever passes. It asks at the door in use, and at a second one if that falls silent ([doors.go](../tools/dukat-net/doors.go)). A guest's app never falls back to another chain: if every way is gone, it says so.
- **For the owner's phone** `dukat-net` also answers on port 443, with a certificate that Tailscale gets for it. Keplr's questions for the node (`/rpc`) pass the same list of twelve. Everything else goes to `dukat-wallet page --away ADDRESS` on `127.0.0.1:8122`, which answers to that one name, refuses other origins, and gives Keplr balances under `/rest`.
- The rest of either computer is not in this network, no administrator password is needed, and nothing is sent to Tailscale's log server. The way itself goes over the internet, always encrypted: straight between the two devices where that works, else through Tailscale's relays. To get it straight, Tailscale's part may ask the router at home to open a port for it, which most routers allow by default. Tailscale itself sees that the two devices know each other and when, and not what they say.
- The host's rules are checked when it opens, at each start of the app and before each invitation. A network that lets a guest reach more is refused, with the rule that does it.

What stays open: other programs of the same user can use the door on `127.0.0.1` too, as they can use a node there. They can read the chain, and they have no key. And the host can show its guests a false balance, because a wallet here trusts its node. A second door makes that harder: the host then has to tell the same blocks as the other one.

## Tests

```bash
cd tools/dukat-net && go test ./...   # the whole way on a pretend network: open, invite, join, refuse, restart, leave
cd apps/dukat && npm run check && npm test && (cd src-tauri && cargo test --locked)
```

The pretend network is Tailscale's own test server. A real Tailscale account, two real homes, a real Windows computer, a real Android phone and a real iPhone are not tried yet.
