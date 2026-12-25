# Dukát on every device

**Test coins only.** One person runs a practice chain. Others reach it from their own devices with an invitation, and nobody types an address or opens a port. The app for each of them is [the same window](DESKTOP-APP.md).

| Device | What it gets | State |
| --- | --- | --- |
| Linux, x86_64 | The whole app, with a node of its own | `scripts/package.sh` |
| Windows 10 and 11, x86_64 | The app without a node | `scripts/package-windows.sh`. Not signed, so Windows warns about an unknown publisher |
| Android | The app without a node | The rooms fit a phone. The package is not built yet: it needs Google's build tools |
| iPhone, iPad | A page that signs with Keplr | Planned. Apple takes wallet apps only from organisations |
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
3. **Bring its ID and secret to the app.** They are kept in `~/.dukat-net/host.json`, for this user alone.

*Write an invitation* then gives a text that begins with `dukat-invite1:`. It is for one device, works once and is good for a day. Whoever has it first can use it, so it goes to one person over a way you trust. A guest who asks for first coins appears in your list, and *Send some* opens the usual payment, which you read and sign.

*Close the door* turns one device away at once. *Close it to all guests* forgets the key and the guests. Both leave their entries in Tailscale's own list of machines, where they lead nowhere and you can delete them.

Guests reach the chain while the host's app is open. Tailscale's free plan is for personal use and has room for 50 such devices.

## How it works

[tools/dukat-net](../tools/dukat-net) is a program and a Go module of its own with Tailscale built in (`tsnet`), so `dukatd` and its checksum know nothing of it. The app starts it and speaks JSON lines with it.

- **On the host** it is a device `tag:dukat-node` that listens on port 8121 of the private network only. It asks the network who calls, lets in only `tag:dukat-guest`, and passes on only the twelve questions a wallet asks. Those about the node's own network, and those that can stop it, stay closed. The node's own port stays on `127.0.0.1`.
- **On a guest's device** it is a door on `127.0.0.1` that leads there. `dukat-wallet` uses it as its node (`--node`), checks that the chain is a practice chain, and signs on the device. No key of a wallet ever passes. A guest's app never falls back to another chain: if the way is gone, it says so.
- The rest of either computer is not in this network, no administrator password is needed, and nothing is sent to Tailscale's log server. Tailscale itself sees that the two devices know each other and when, and not what they say.
- The host's rules are checked when it opens, at each start of the app and before each invitation. A network that lets a guest reach more is refused, with the rule that does it.

What stays open: other programs of the same user can use the door on `127.0.0.1` too, as they can use a node there. They can read the chain, and they have no key. And the host can show its guests a false balance, because a wallet here trusts its node.

## Tests

```bash
cd tools/dukat-net && go test ./...   # the whole way on a pretend network: open, invite, join, refuse, restart, leave
cd apps/dukat && npm run check && npm test && (cd src-tauri && cargo test --locked)
```

The pretend network is Tailscale's own test server. A real Tailscale account, two real homes and a real Windows computer are not tried yet.
