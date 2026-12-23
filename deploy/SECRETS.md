# Every secret, by name

What the server keeps secret, who makes it, and what stops without it. **No value is written here, and none belongs in a chat, a screenshot, an issue or this repository.** Whoever helps you only ever needs the names.

Settings that are not secret are explained in [game.env.example](game.env.example) and [community.env.example](community.env.example).

## Look, without showing anything

On the server, in the [verified checkout](HOSTINGER.md#verified-setup):

```sh
cd /root/game-setup
bash deploy/server-secrets.sh check
```

It prints names only: `set`, `off`, or `WRONG` with the repair beside it. `off` is no fault. It means that a part is not switched on. It also finds typing mistakes, half-filled groups and files that others could open. It changes nothing.

## The server makes these itself

You never type them. The setup made them, or makes them when you switch the part on.

| Name | Where | What it does | If it is lost or known to others |
| --- | --- | --- | --- |
| `ACCOUNT_SECRET` | `/etc/game/game.env` | Recognises registered players | Never change it by hand. [`renew ACCOUNT_SECRET`](#a-new-account_secret) replaces it |
| `ACCOUNT_SECRET_OLD` | `/etc/game/game.env` | The secrets before it, until the players have moved over | Written by the same command |
| `FORUM_ID_SECRET`, `CHAMBER_SECRET` | `/etc/game/game.env` | Keep the forum, the wiki and the members' chamber recognising people. Set at the first `renew ACCOUNT_SECRET` | **Never change or remove them.** They are lasting |
| `ADMIN_TOKEN` | `/etc/game/game.env` | Opens the owner's totals and the reports | `renew ADMIN_TOKEN` |
| `NICKNAME_SECRET` | `/etc/game/game.env` | Signs approved nicknames | `renew NICKNAME_SECRET` |
| `COMMUNITY_HOOK_SECRET` | `/etc/game/game.env`, and the forum's webhook | Lets the forum call Pip | `renew COMMUNITY_HOOK_SECRET`, then the same value in the forum |
| `OIDC_CLIENTS` | `/etc/game/game.env` | Signs players in to the forum and the wiki. Holds the two secrets below | `community-setup.sh` makes it again |
| `OIDC_FORUM_SECRET`, `OIDC_WIKI_SECRET` | `/etc/game/community.env` | The same sign-in, the other side | Delete the lines, run `community-setup.sh` |
| `oidc-key.pem` | `/etc/game/` | The key of that sign-in | Delete it, run `community-setup.sh` |
| `WIKI_SECRET_KEY`, `WIKI_UPGRADE_KEY` | `/etc/game/community.env` | The wiki's sessions and its updater | Delete the lines, run `community-setup.sh`. Everyone signs in again |
| `WIKI_ADMIN_PASSWORD` | `/etc/game/community.env` | The wiki's first administrator | Change it in the wiki |

## You make these

Each one switches something on. The sites run without all of them.

| Name | Where you make it | What it switches on | Costs money |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | OpenAI, in a project of its own with a spending limit. Read [Pip's guide](PIP.md) first | Pip's live answers. Needs `OPENAI_MODEL` too | Yes, per answer |
| `TURNSTILE_SECRET_KEY` | Cloudflare, Turnstile | The bot check for new players. Needs `TURNSTILE_SITE_KEY` too | No |
| `FIREBASE_AUTH_SERVER_API_KEY` | Google Cloud, limited to this server | A separate key for the adult sign-in. Optional, see [Firebase](FIREBASE.md) | No |
| `pip-memory.json` | Google Cloud, a service account that can only read `pip-memory` | Pip's approved answers from Firebase. Needs the three `PIP_MEMORY_` settings | Above the free limits |
| `firebase-service-account.json` | Firebase, only if the games move to Firestore | Storage at Google. Not used now | Above the free limits |
| `SMTP_PASSWORD` | A mail-sending company | The forum. Needs the other `SMTP_` lines and `FORUM_ADMIN_EMAIL` | Depends on the company |
| `FORUM_API_KEY`, `FORUM_ERASE_API_KEY` | The forum itself, Admin, API keys | Pip's second voice, and erasing a forum account | No |
| `DAO_AUTHOR_BINDING` | The DAO desk, Account setup, after the check in [the desk's guide](DAO-DESK.md) | Ties the author's seat to one account | No |
| `chain-operator.key` | [The testnet guide](../docs/TESTNET.md), for a **testnet** key only | Writing each day's record to a test chain. Off now | Test coins only |

Type them on the server, one at a time:

```sh
bash deploy/server-secrets.sh set OPENAI_API_KEY
```

It asks for the value and shows nothing while you paste it. Never put the value on the same line as the command: it would stay in the terminal's history. A value that does not look right is refused, and so are recovery words and private keys. `off NAME` empties a setting again. Other settings, such as `OPENAI_MODEL`, go in the same way.

A secret that is a file goes from your computer straight to its place, and then the local copy is deleted:

```sh
scp pip-memory.json root@YOUR_SERVER_IP:/etc/game/pip-memory.json
ssh root@YOUR_SERVER_IP 'chown root:game /etc/game/pip-memory.json && chmod 640 /etc/game/pip-memory.json'
```

Run `check` once more, then `systemctl restart game`.

## These never touch the server

| What | Where it stays |
| --- | --- |
| Your wallet's recovery words, and every key of the DAO's vault | On paper or a hardware wallet, as in [the wallet guide](../docs/WALLETS.md). No setting, script or person ever needs them |
| The private half of your login key | Your computer, `~/.ssh/`, with a passphrase |
| The private half of the key that approves releases | Your computer, with a passphrase. See [Your own key approves releases](SERVER-SAFETY.md#2-your-own-key-approves-releases) |
| The private half of `pip-backup`, which opens the locked copies | Your computer and your password manager |
| The key that signs the 99 books | Your computer. The server knows only the public half |
| `ANDROID_KEY_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | GitHub's protected environment, for the app only |
| The passwords of Hostinger, GitHub, OpenAI, Google and Cloudflare | Your password manager, each with a second step at login |

## These never leave the server

- **The validator's signing key**, in `/var/lib/dukat`. Two machines with one key sign twice, and on a real chain that costs the stake and the licence. The locked copy below leaves it out on purpose. `dukat-node.sh backup` writes a file that does hold it, in `/var/backups/dukat`, open to root only: treat that file like the key itself, and never start it while the first chain still runs.
- **The upload key for the backups**, in `/etc/game/offsite`. A new server makes a new one.

## Save a copy

The nightly backups hold the games and **not** the secrets. Do this once now and again after every change. You need the `pip-backup` key from [the safety guide](SERVER-SAFETY.md#3-a-copy-of-the-backups-outside-the-server), and only its public half, `backup-key.asc`, on the server.

```sh
bash deploy/server-secrets.sh save /root/backup-key.asc /root/secrets.tar.gpg
```

It locks the settings, the sign-in key and the other files of `/etc/game` listed above into one file that only you can open. On your own computer, bring it over, look inside once, and delete it from the server:

```sh
scp root@YOUR_SERVER_IP:/root/secrets.tar.gpg .
gpg -d secrets.tar.gpg | tar -t
ssh root@YOUR_SERVER_IP rm /root/secrets.tar.gpg
```

You should see `game.env` in the list. The second line shows names only. Keep the file apart from the copies of the database: together they open more than either one alone.

## On a new server

If the server is lost, or you move to another one, put the secrets back **before** the setup runs, so it does not make new ones.

1. Make the new server and its [verified checkout](HOSTINGER.md#verified-setup).
2. On your own computer. The file is opened there, and the key that opens it stays there:

   ```sh
   gpg -d secrets.tar.gpg | ssh root@NEW_SERVER_IP 'bash /root/game-setup/deploy/server-secrets.sh restore'
   ```

   It accepts only the files it knows, and replaces nothing that is already there.
3. Run [the setup](HOSTINGER.md#step-5-run-the-setup). It keeps what it finds.
4. `bash deploy/server-secrets.sh check`. Until the setup has run once, some files belong to root alone. If `check` says that the game cannot read one, it prints the repair.
5. [Put the databases back](HOSTINGER.md#putting-a-backup-back).

## If a secret got out

1. Where a company made it, cancel it there first, and make a new one.
2. `set` the new one, or `renew` one the server made. Restart the game.
3. For `ACCOUNT_SECRET`, follow the next part.
4. Save a new copy of the secrets.

## A new ACCOUNT_SECRET

Only when it got out, not as a habit. It keeps every account, and it needs a release that reads the three settings above. The command looks at the live game first and refuses if that one does not.

1. Save a locked copy of the secrets as they are now.
2. Then:

   ```sh
   bash deploy/server-secrets.sh renew ACCOUNT_SECRET
   bash deploy/server-secrets.sh check
   systemctl restart game
   ```

   The new secret starts with `v2:`. The old one moves to `ACCOUNT_SECRET_OLD`. The first time, the two lasting keys are set to the old value, so the forum, the wiki and the chamber notice nothing.
3. Sign in with your own account to see that it works. Then save a new locked copy.
4. Players move over by themselves, each at their next sign-in. Until the old secret is gone, whoever has it can still do some harm with it. The lasting keys keep the old value for good.
5. After as long as you want to give people to come back, take the old one away: `bash deploy/server-secrets.sh off ACCOUNT_SECRET_OLD`. **Whoever has not signed in since then loses their account for good**, so the command asks once more. Wait at least two weeks, because the backups from before need the old secret too.

After step 2, never go back to a release that does not read `ACCOUNT_SECRET_OLD`: it would take every player for a stranger. If you have to, first put back the settings from step 1. Accounts that have moved over by then are not recognised with them.
