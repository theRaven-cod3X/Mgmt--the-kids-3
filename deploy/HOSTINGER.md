# Putting the game on a Hostinger VPS

This guide takes you from "I have a Hostinger account" to "I push to GitHub and the game is live a few minutes later".

> **Read this first.** Nothing in this guide has been run on a real Hostinger VPS yet. The scripts were tested
> on a computer that stands in for the server: the deploy script from start to finish, and the setup script
> with stand-ins for the parts that need a real server (installing packages, the firewall, Caddy, systemd).
> So the first run on your server is the real test. Go step by step, compare with "What you should see",
> and stop when something looks different. The list of what is not covered is at the end.

## What you get

```
you push to GitHub (branch main)
        |
        v   within about 5 minutes
the server fetches the new commit
        |
        v
it runs the game's tests, as a user with no rights     -- tests fail: nothing changes, the game stays as it is
        |
        v
it saves a copy of the database
        |
        v
it switches to the new version and restarts the game
        |
        v
it asks the game three times: are you well?            -- no answer: it goes back to the version before
```

Also: an HTTPS certificate that renews itself, a firewall, security updates that install themselves, and a
copy of the database every night.

One rule holds everywhere: **nothing that arrives by a push ever runs as root.** The game runs as the user
`game`, its tests run as the user `nobody`, and neither can change the code or read the secrets file.

Be clear about what that rule does not cover: a commit that passes its own tests **is** the game a few minutes
later, and the running game holds the secrets and the database. So whoever can push to `main` can reach the
players' data. Protect the GitHub account as carefully as the Hostinger account: two-factor sign-in, a branch
rule on `main`, and nobody else with write access.

## Before you start

- A Hostinger account. Switch on **two-factor sign-in** in the account's security settings before anything
  else: whoever gets into that account owns the server.
- The domain (gameoflife.digital) and the place where you manage its DNS records.
- About 30 minutes.

---

## Part 1: Set up the server (once)

### Step 1. Get the VPS

In Hostinger, buy or open a VPS and answer its questions like this:

- **Plan:** the smallest KVM plan is enough.
- **Data centre:** choose one **in the European Union**. The game promises its players that their data stays in the EU.
- **Operating system:** plain **Ubuntu 24.04** or **Ubuntu 26.04**. Not a template with a control panel in it.
- **Root password:** choose a long one and keep it in your password manager.

*What you should see:* the VPS dashboard, with the server "Running" and its **IP address** (four numbers with
dots, like `203.0.113.10`). The dashboard also shows the root password. Write the IP address down: this
guide calls it `YOUR_SERVER_IP`.

### Step 2. Point the domain at the server

Where you manage the DNS records of your domain, make these records:

| Type | Name | Points to |
| --- | --- | --- |
| A | `@` (the bare domain) | `YOUR_SERVER_IP` |
| A | `www` | `YOUR_SERVER_IP` |

If the dashboard also shows an **IPv6 address** for the server (a long one with colons), add two more
records of type **AAAA**, for `@` and for `www`, pointing to that address.

Delete older A or AAAA records for `@` and `www` that point somewhere else.

*What you should see:* nothing yet. DNS changes need from a few minutes to an hour to spread. Carry on meanwhile.

### Step 3. Open a terminal on the server

The easy way: on the VPS overview in the dashboard, press **Terminal**. A terminal opens in your browser,
logged in as root.

The other way, from your own computer (Terminal on a Mac, PowerShell on Windows):

```
ssh root@YOUR_SERVER_IP
```

On first login, compare the SSH host key fingerprint with the one from the Hostinger browser terminal
(`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` for Ed25519). Accept only a matching key.

*What you should see:* a line that ends in `#`, such as `root@srv123456:~#`. Everything below is typed there.

### Step 4. Get the setup files, and read the script

```
apt-get update && apt-get install -y git
git clone https://github.com/theRaven-cod3X/mgmt--the-kids-3 /root/game-setup
```

*What you should see:* `Cloning into '/root/game-setup'...` and no error.

Now read the script you are about to run as root. It is long, but it is written to be read:

```
less /root/game-setup/deploy/vps-setup.sh
```

(Space goes down a page, `q` leaves.) It should do what this guide says and nothing else.

### Step 5. Run the setup

**The one-step way** (everything at once: the game, Pip's sites, the forum and the wiki, the DAO's public wallets,
your back office). Look first with `--dry-run`; it changes nothing and prints every step:

```
sudo python3 /root/game-setup/deploy/setup.py --dry-run \
  --domains "gameoflife.digital www.gameoflife.digital" \
  --crossroads "malign.io www.malign.io" --kids "malign.me www.malign.me" \
  --teens "malign.tech www.malign.tech" --shop "malign.shop www.malign.shop" \
  --forum forum.gameoflife.digital --wiki wiki.gameoflife.digital \
  --wallets /root/wallets-public.json --owner-wallets 0xYourMetaMaskAddress
```

Then the same line without `--dry-run`. The same settings can live in a JSON file (`--config settings.json`, the
names without the dashes). `--wallets` takes only the public file that `tools/wallets/wallets.py` made on your own
offline computer (docs/WALLETS.md); the script refuses a file with anything that looks like a secret in it, checks
every address and proof twice (Python and Node), and installs it as `/etc/game/wallets.json`. Leave out what you do
not want yet and run it again later. It calls the two scripts below, so the rest of this guide still describes what
happens.

**Step by step** (only the game and, with the extra names, Pip's sites):

```
DOMAINS="gameoflife.digital www.gameoflife.digital" bash /root/game-setup/deploy/vps-setup.sh
```

It takes a few minutes and tells you what it is doing in 12 steps:

1. checks (root, Ubuntu or Debian, your settings)
2. updates the system and installs the basic tools
3. Node.js 22
4. Caddy, the web server that provides HTTPS
5. the user `game` and its directories
6. the secrets file, with three fresh secrets in it (they are not shown)
7. the deploy tools and the services
8. the Caddy configuration for your names
9. the firewall: only SSH and the web get in
10. automatic security updates
11. SSH login (left alone, see Part 5)
12. the first deploy, and everything switched on

*What you should see at the end:*

```
============================================================
The setup is done and the game is running on this server.
============================================================
```

followed by your site's addresses and a short list of commands.

If it stops with `STOPPED`, read the lines just above it: it says which step and which command failed. Nothing
is lost. Fix the cause and run the same command again. **The script is safe to run twice**: it never
overwrites the secrets file, and it remembers your `DOMAINS`.

### Step 6. Check that it works

On the server:

```
game-deploy --status
```

*What you should see:*

```
Live:        1a2b3c4d...           (a long row of letters and digits: the commit that is live)
Auto-deploy: on. A push to 'main' goes live by itself within about 5 minutes.
The game:    running
It answers:  yes (http://127.0.0.1:8080/api/config)
```

Then, in your browser: **https://gameoflife.digital**

*What you should see:* the game, with a padlock in the address bar.

No padlock, or the page does not open? The certificate can only arrive once the DNS records from step 2 have
spread. Check on the server:

```
getent hosts gameoflife.digital
```

It must print `YOUR_SERVER_IP`. When it does, tell Caddy to try again right away:

```
systemctl restart caddy
```

and reload the page after a minute.

### Step 7. Hostinger's own firewall (only if you use it)

The setup script switched on the firewall **inside** the server. Hostinger has a second one **in front of**
the server, in the VPS dashboard under **Security → Firewall**. You do not need it. If you do switch it on,
traffic has to pass both, so add these rules there and press **Apply changes**:

| Action | Protocol | Port | Why |
| --- | --- | --- | --- |
| accept | TCP | 22 | SSH: you |
| accept | TCP | 80 | HTTP: the certificate, and visitors sent on to HTTPS |
| accept | TCP | 443 | HTTPS: the game |
| accept | UDP | 443 | optional: the faster HTTPS that newer browsers use |

Add the rules **before** you switch that firewall on. A Hostinger firewall with no rules lets nothing in,
not even you.

---

## One server, several domains

One VPS carries everything: the game with its backend, the crossroads page, and later the chain tools. Each domain is only a name that points at the same server; Caddy sorts the visitors by name.

| Name | What it shows | Setting |
| --- | --- | --- |
| gameoflife.digital (and www) | The game, adults only, with the backend, the codes page, the DAO and the signed books | `DOMAINS` |
| malign.io (and www) | The crossroads: Pip on Mars chooses a flight path to Earth. Plain files only, no backend | `CROSSROADS` |
| malign.me (and www) | Pip's garden: the Game of Life for kids. Plain files, nothing kept or sent | `KIDS` |
| malign.tech (and www) | Pip's workshop: the Game of Life for teenagers. Plain files, nothing kept or sent | `TEENS` |
| malign.shop (and www) | Pip’s shop entrance. Kids and teens go to their own idea boxes. Adults and seniors go through Mars. | `SHOP` |

In the DNS of each domain (at Hostinger or wherever the domain is kept) add an `A` record for the name and for `www`, both pointing at the server’s address. Review the full list and setup plan with the following commands.

```
cd /root/game-setup
bash deploy/handover.sh names
bash deploy/handover.sh plan
```

These two commands only list the configured hosts and show the plan. Follow step 5 for installation after release approval. Caddy requests a separate HTTPS certificate for each configured host once DNS points here.

Three things stay on the server: the secrets in `/etc/game/game.env`, the ledger of recorded signed numbers, and the public key. The owner's private signing key for the 99 signed books never goes to the server; he signs on his own machine. The server records and mints, and never signs. The first chain is a Cosmos testnet; the move to the new epoch (new NFTs, the DAO community) is a deliberate step later, not a side effect of a deploy. This is a beta.

## Each age on its own site (subdomains)

Each age has its own domain, and short subdomains lead there:

| Age | Its own site | Its shop | Short names that forward there |
| --- | --- | --- | --- |
| Kids (under 13) | malign.me | shop.malign.me | kids.malign.io, kids.malign.shop |
| Teenagers (13 to 17) | malign.tech | shop.malign.tech | teens.malign.io, teens.malign.shop |
| Adults | gameoflife.digital | shop.gameoflife.digital | adults.malign.io, adults.malign.shop |
| Seniors | seniors.gameoflife.digital (Bigger and slower) | shop.gameoflife.digital | seniors.malign.io, seniors.malign.shop |

Caddy selects files by hostname. The shop entrance serves `shop.html`. The two youth shops serve
`ideas.html` and the adults’ shop serves `catalogue.html`, including for old `/shop.html` bookmarks.
The same separation applies to scripts, even when the visitor opens a URL directly. Each host lists the files
it needs in `render_caddyfile` in `deploy/vps-setup.sh`. Update the list and the corresponding test in
`test/deploy.test.js` together if a page gains a new asset.

**Where a shared link lands.** The short names keep the page path and discard the incoming query.
Caddy accepts GET and HEAD for these redirects and rejects encoded query or fragment delimiters in
forwarded paths. A senior shortcut sets `slow=1`. Larger type and map selections are presentation
choices only. They never establish age or unlock a player.

| Requested page | Garden and its idea box | Workshop and its idea box | Game and adult bookshop |
| --- | --- | --- | --- |
| `/books.html` | Pip’s little books | Workshop | Books |
| `/forum.html` | Kids’ talk corner | Teens’ talk corner | Forum demo |
| `/wiki.html` | Garden map | Workshop map | Guide demo |
| `/community.html` | Garden community | Workshop community | Adult community |
| `/shop.html` | Kids’ idea box | Teens’ idea box | Bookshop |

On the general entrances, `/books.html` offers a choice of paths on Mars, `/forum.html` opens the
shared community and `/wiki.html` opens the map. Map, Music, Roadmap, Heroes and Muses live at
`malign.io`. Their shortcuts select the matching view there. Live forum and wiki services have
separate hosts and require their own health checks.

Run `node --test test/domain-routes.test.js` with Caddy, Bash and Python 3 available to follow
the redirects through the generated configuration and Node on loopback. The test skips if a tool
is missing. During the approved upgrade, regenerate and validate Caddy together with the site
changes. A Node restart alone leaves the old routes in place.

Only malign.me and www.malign.me serve the garden’s PDFs. Before changing the Caddy configuration, stage
the approved files in `/var/lib/game-library/published/books/` under the exact names in `pip-books.html`.
Caddy needs read access to these files and search permission on their parent directories. Keep the published
directory free of symlinks, archives and unpublished material. A missing PDF returns 404. The child’s browser
only uses its own site's `/books/` addresses. Follow the [library migration and rollback guide](../tools/library/README.md).
Check every download against its fingerprint before release. Install the external cache **before merging**
where the server automatically follows main. The running deploy script may predate the new cache check.

**In Hostinger** (hPanel → **Domains** → the domain → **DNS / Nameservers** → **DNS records**), for each of the five
domains add one record: type **A**, name **`*`**, points to your VPS's IP address, TTL 3600. One such record covers
every subdomain of that domain. (Records you add by name, like `forum`, win over it, so they stay as they are.)
If the domain uses AAAA records for IPv6, add a `*` AAAA record too. Caddy still asks for one certificate per name,
by itself, so no wildcard certificate is needed.

**On the server**, add `--age-subdomains` to the one-step command (step 5). It prints every name it adds; a dry run
shows them first.

### Upgrading an existing host

The timer switches the live release without installing new Caddy rules. The previous rules serve the entire
`playground/` directory on every playground host. Keep the adult catalogue in `shop-adults/`, outside that
directory. A code-only upgrade then leaves the adult shelf unavailable until Caddy is updated. The youth shops
can still reach their idea boxes at `/ideas.html`.

1. During the approved maintenance window, pause automatic releases and stage the published library as above.
2. Run the reviewed setup with the existing domain settings and automatic releases paused. It validates and
   reloads Caddy before deploying the approved release. Shop pages can briefly return 404 during the switch.
3. Check both youth shop roots and their `/shop.html` bookmarks with scripts off. They should show only the
   idea box. Check that `/catalogue.html` and `/catalogue.js` both return 404 on the kids’ and teens’ sites,
   both youth shops and the neutral entrance. On the adult shop, both files should load and `/ideas.html`
   should return 404. Verify the garden downloads, then restore the previous timer setting.
4. If a rollback is needed, keep the restrictive Caddy rules active. An older release may leave the shops
   unavailable. Restoring the previous unrestricted file server would expose the mixed shop again.

## Part 2. Configure Pip on the Hostinger VPS

### Find the service settings

Protect the Hostinger account with two-factor authentication. In hPanel, open **VPS → Manage → Overview**
for the correct VPS, then **Terminal**. Alternatively use SSH with the verified host key as in Part 1.
Use a private session with recording and screen sharing off. These steps require root.

The game runs under systemd on this VPS. Each time it starts, `game.service` imports
`/etc/game/game.env`. Hostinger's separate website app variables, a shell `export` and a repository
`.env` have no effect on this service. The setup script preserves an existing file across updates.
Check the loaded path and permissions without displaying values.

```sh
systemctl show game.service --property=EnvironmentFiles
stat -c '%U:%G %a %n' /etc/game/game.env
```

Look for `/etc/game/game.env` and `root:root 600`. If the file is absent, stop and check the installation
or recover the original from the encrypted backup. Keep `ADMIN_TOKEN`, `NICKNAME_SECRET` and especially
`ACCOUNT_SECRET` unchanged. The last one lets the server recognise registered players.

Keep secrets out of terminal commands, chats, logs, setup JSON and Git. Never run this file
as a shell script. Use [the example](game.env.example) only as a reference.

### Enable ChatGPT for adult chat

First approve API costs, accept OpenAI’s data processing terms including the EU standard contractual
clauses, and check the player privacy notice. The OpenAI API requires its own project and billing.
Leave the key and model unset for built-in replies only. Youth sites make no chat requests.
Live questions also require a signed-in adult and a confirmed grant. Follow the [Pip setup](PIP.md)
for testnet verification, FAQ population and the combined monthly ceiling of USD 50.

| Setting | What to enter |
| --- | --- |
| `OPENAI_API_KEY` | Owner’s restricted OpenAI project key with access to Chat Completions and moderation |
| `OPENAI_MODEL` | An available model ID for Pip’s voice. The same setting also enables other game AI features, including public nickname checks |
| `PIP_REVIEW_MODEL` | Optional model ID for the independent safety and accuracy review. Defaults to `OPENAI_MODEL` |
| `PIP_MEMORY_MODEL` | Optional model ID to select the next question from the approved list. Defaults to `OPENAI_MODEL` |
| `PIP_VOICE_MONTHLY_USD` | Shared voice budget in USD, default 20. Set to 0 to stop paid voice calls |
| `PIP_CHAT_DAILY_CAP` | Daily chat model allowance, default 1000. A reply can use multiple calls |
| `PIP_CHAT_VISITOR_CAP` | Daily message limit per visitor, default 100 |
| `PIP_DAILY_CAP` | Separate daily allowance for replies after games, default 500 |

Choose models that support Structured Outputs. Verify prices against [OpenAI’s current rates](https://developers.openai.com/api/docs/pricing/)
and [the built-in table](../server/office.js). For overrides, use the single-quoted `OPENAI_PRICES` JSON
format in the example with real model IDs and USD per million input and output tokens. Unknown prices
block paid calls. The planner is optional and uses the voice budget only when there is room after the
required checks. Daily limits reset at UTC midnight. Configure project budget alerts too.

### Firebase sign-in and game storage

Follow [Firebase for PIP THE BOT LLM](FIREBASE.md) to verify both registrations, enable adult sign-in and check
the EU game database. Each feature has its own settings. Preserve the existing account secret and keep
the current game store until migration and restore have been verified.

### Optional shared memory in Firebase

Pip can suggest questions without Firebase. A separate **Cloud Firestore** database can remember the
approved English questions, answers and next-question IDs. Keep all chat messages, identities, private
book files and player records out of this database. Leave `STORAGE` and the game database settings alone.

1. After approval, create a Firestore Native mode database named `pip-memory` in `europe-west1` or `eur3`.
   Apply [deny-all client rules](../firebase/firestore.rules) to that named database and verify the target.
   The [dedicated configuration](../firebase/pip-memory.json) selects only Pip’s named database.
   On the operator’s trusted workstation, confirm the existing database name and location in the
   Firebase console. From the repository root, use a current CLI with named database support.

   ```sh
   (cd firebase && firebase deploy --project "${PROJECT:?Select the approved project}" --config pip-memory.json --only firestore:pip-memory:rules)
   ```

   Stop if the CLI proposes creating a database or targeting any other one. Verify that guest and
   signed-in clients cannot list, read or write `faq` or `suggestions`. This step does not deploy the book bucket rules.
2. Use a dedicated service account in the chosen project. Limit its IAM permissions to reading the database
   location and reading, creating and updating documents in that database. Server permissions bypass
   client rules. Check inherited grants and review Google Cloud costs separately.
3. Transfer its JSON credential privately to root’s directory on the VPS. Install it where only root and
   the service can read it, verify access, then remove the transfer copy.

```sh
install -o root -g game -m 0640 /root/pip-memory.json /etc/game/pip-memory.json
runuser -u game -- test -r /etc/game/pip-memory.json
```

4. When editing below, add all three entries together, replacing the project ID. The credentials setting is
   an absolute file path. Leave all three entries commented out to disable Firebase memory.

```ini
PIP_MEMORY_PROJECT_ID=pip-the-bot-dbd88
PIP_MEMORY_DATABASE=pip-memory
PIP_MEMORY_CREDENTIALS=/etc/game/pip-memory.json
```

5. Use the separate `PIP_FIREBASE_APP_ID` exported in [Firebase setup](FIREBASE.md). Check
   the [reviewed FAQ plan](PIP.md#populate-the-reviewed-questions) from the exact release copy.
   The game service does not need to restart to run the seed tool.

### Edit, apply and verify

After release approval, during the maintenance window, the owner edits the existing file directly.

```sh
umask 077
nano -I /etc/game/game.env
```

Uncomment or add one `NAME=value` line for each chosen setting. Enter the key in the editor only.
For Google sign-in or Cloudflare Turnstile, the same file holds `GOOGLE_CLIENT_ID`,
`TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`. Save with Ctrl+O, Enter, then Ctrl+X.
Restart the service to load the new values.

```sh
systemctl restart game.service
systemctl is-active game.service
game-deploy --status
```

Expect `active`, `The game:    running` and `It answers:  yes`. This checks the service only.
On an approved adult test profile, ask “What’s your name?” twice and check for the same answer and
a suggested question. Verify that an open question is blocked without a grant. With a confirmed
test grant, try a handbook question and check the back office for model calls.
If Firebase is enabled, verify that `faq` contains only the prepared entries. If startup fails, remove the
new settings as a group, restore the previous settings and restart the service. Never share raw logs.

To see the owner's totals, on the server. The token is read straight from the file, so it never shows on the
screen:

```
curl -s -H @<(printf 'x-admin-token: %s' "$(grep '^ADMIN_TOKEN=' /etc/game/game.env | cut -d= -f2)") http://127.0.0.1:8080/api/stats
```

---

## Part 3: Day to day

**Push to GitHub, branch `main`. That is all.** Within about 5 minutes the server has fetched the commit,
run the tests, and made it live. The GitHub page of the repository shows a green tick or a red cross next to
the commit: the same tests, run by GitHub.

| What you want | Type this on the server |
| --- | --- |
| What is live, and is it well? | `game-deploy --status` |
| Make the newest commit live now, without waiting | `game-deploy` |
| Go back to the version before | `game-deploy --rollback` |
| What did the game say? | `journalctl -u game -n 50` |
| What did the deploys do? | `journalctl -u game-deploy -n 50` |
| Restart the game | `systemctl restart game` |
| Switch auto-deploy off | `systemctl disable --now game-deploy.timer` |
| Switch auto-deploy on | `systemctl enable --now game-deploy.timer` |

### When a commit does not go live

The server refuses a commit in three cases. In each of them the game keeps running as it was.

- **Its tests fail.** `journalctl -u game-deploy -n 60` shows the end of the test output; all of it is in
  `/var/lib/game-deploy/last-test.log`.
- **The game does not answer after the restart.** The server goes back to the version before by itself.
  `journalctl -u game -n 80` shows why the new one fell over.
- **The history on GitHub was rewritten** (a force-push, or `main` set back to an older commit). The server
  wants a person to say yes to that.

The refused commit is put **on hold**: the server does not try it again every 5 minutes. `game-deploy --status`
shows it. Then either:

- push a new commit with the fix, and it goes live by itself, or
- run `game-deploy --force` to try the very same commit again (also the way to say yes to a rewritten history).

### Going back

```
game-deploy --rollback
```

*What you should see:* `Live now: 9f8e7d6c. The game answers.`

The server stays on that older version until you push a new commit. Typing the same command again takes you
forward again. The server keeps the last 5 versions; `--rollback` always goes to the one that was live before.

A rollback changes the code, not the data. Games played in the meantime stay.

---

## Part 4: Backups

### What happens by itself

- **Every night** at about half past three (the server's clock), a copy of each database is saved:
  the games and accounts to `/var/backups/game/life-YEAR-MONTH-DAY.db.gz`, and the back office (the
  name-and-password sign-ins, book NFT requests, the month's ChatGPT spending) to
  `/var/backups/game/office-YEAR-MONTH-DAY.db.gz`. Only root can read these files. Kids' postcards are never copied.
- **Before every deploy and every rollback**, one more copy of each is saved to `/var/lib/game-deploy/`.
- **Copies older than 14 days are deleted, on purpose.** A player who erased their games must be gone from
  the copies too.

Make a copy right now, and see what is there:

```
game-backup
ls -lh /var/backups/game
```

### Keep copies somewhere else too

A backup on the same server does not help when the server itself is lost. Two things to do:

1. **Hostinger's own snapshot.** The VPS dashboard can save the whole server (look for Snapshots or Backups).
   Take one now that everything works, and again before big changes.
2. **A copy on your computer.** Type this on **your computer**, not on the server, with the right date:

   ```
   scp root@YOUR_SERVER_IP:/var/backups/game/life-2026-12-13.db.gz root@YOUR_SERVER_IP:/var/backups/game/office-2026-12-13.db.gz .
   ```

   Keep these files as carefully as the server keeps them: they hold players' games. Delete the ones older
   than two weeks.

### Save the secrets file. This matters more than it looks.

A copy of the database is worth little without `ACCOUNT_SECRET` from `/etc/game/game.env`: a new server with
a new secret could not recognise the registered players in the old data.

Transfer the file over a verified SSH connection directly into encrypted offline storage with
access restricted to the owner. Refresh the backup after each settings change. Keep separate recovery
instructions for external credentials. Never print the file or send its contents to support.

### Putting a backup back

Only when the data is damaged or lost. Everything played since that backup is gone afterwards.

```
systemctl stop game
cd /var/lib/game
mv life.db life.db.set-aside
rm -f life.db-journal life.db-wal life.db-shm
gunzip -c /var/backups/game/life-2026-12-13.db.gz > life.db
chown game:game life.db && chmod 600 life.db
systemctl start game
game-deploy --status
```

*What you should see:* `The game:    running` and `It answers:  yes`. When you are sure all is well, delete
`life.db.set-aside`.

The back office is put back the same way, with `office` in place of `life` in every line. Put back both from the
same night, so the sign-ins match the accounts.

(A copy from `/var/lib/game-deploy/` is not zipped: use `cp` in place of the `gunzip` line.)

---

## Part 5: Make it safer

### Log in with a key, not a password

Robots try passwords on every server on the internet, all day. A key cannot be guessed.

1. On **your computer**, make a key. Hostinger accepts only the Ed25519 and ECDSA kinds, so:

   ```
   ssh-keygen -t ed25519
   ```

   Press Enter to accept the place it offers. Give it a passphrase when it asks.

2. Show the public half of the key and copy the whole line:

   ```
   cat ~/.ssh/id_ed25519.pub
   ```

   On Windows PowerShell: `type $env:USERPROFILE\.ssh\id_ed25519.pub`

3. In Hostinger: **VPS → Manage → Settings → SSH keys → Add SSH key**. Paste the line and save.

4. **Test it.** Open a new terminal window on your computer:

   ```
   ssh root@YOUR_SERVER_IP
   ```

   *What you should see:* you are logged in **without being asked for the server's root password**. (It may
   ask for the passphrase of your key. That is fine.)

   Still asked for the root password? Then the key did not reach the server. Add it by hand, on the server:

   ```
   mkdir -p /root/.ssh && chmod 700 /root/.ssh
   nano /root/.ssh/authorized_keys
   ```

   Paste the line from point 2 on a line of its own, save, then `chmod 600 /root/.ssh/authorized_keys` and
   test again.

5. Only when the test works, switch passwords off. On the server:

   ```
   HARDEN_SSH=1 bash /root/game-setup/deploy/vps-setup.sh
   ```

   *What you should see* near the end: `SSH login: keys only, no passwords`. If you have no key of your own on
   the server, the script changes nothing and says so. Keep the window open and try one more new login
   from your computer.

Locked out anyway? The **Terminal** button in the Hostinger dashboard should still get you in. Undo it there:

```
rm /etc/ssh/sshd_config.d/00-game-hardening.conf && systemctl reload ssh
```

### Updates and restarts

- The system, Node.js and Caddy install their security updates by themselves, once a day.
- Some updates only take effect after a restart of the whole server. `game-deploy --status` tells you when
  one is due. At a quiet moment type `reboot`. The game, the firewall and the timers come back by themselves
  in about a minute.
- Node.js 22 gets security fixes until **April 2027**. Before then the game has to move to Node 24. The
  second test job on GitHub ("Node 24, preview only") already shows whether it is ready.

### Only signed commits go live

By default, every commit pushed to `main` goes live within 5 minutes, by whoever pushed it. The game's user can
read `/etc/game/game.env`, so a bad commit could read every secret in it. Several agents push to this repository,
so it is worth closing: with a list of allowed signing keys, `game-deploy` makes a commit live only when it is
signed by one of them. A push alone, by anyone, then changes nothing on the server.

1. **On your own computer, once:** make a signing key (or use the SSH key you already log in with) and tell git
   to sign with it:
   ```
   ssh-keygen -t ed25519 -C "signing" -f ~/.ssh/signing_key
   git config --global gpg.format ssh
   git config --global user.signingkey ~/.ssh/signing_key.pub
   git config --global commit.gpgsign true
   ```
2. **On the server, as root:** put the **public** half in the list (one line, nothing secret):
   ```
   echo "owner namespaces=\"git\" $(cat signing_key.pub)" > /etc/game/allowed_signers
   chmod 644 /etc/game/allowed_signers
   ```
   Copy `signing_key.pub` there by hand (never the file without `.pub`). `game-deploy --status` now says
   *Signatures: required*.
3. **From then on,** the last commit on `main` must be yours, signed. Agents' work arrives in pull requests;
   you merge them on your own computer with a signed merge commit (`git merge --no-ff -S <branch>`, then
   `git push`). A merge made with GitHub's button is signed by GitHub, not by you, so it waits: the server says
   *not signed by a key in /etc/game/allowed_signers* and puts it on hold until a signed commit comes.

`--force` does not skip the signature. To stop requiring it, delete `/etc/game/allowed_signers`. This check is
in `game-deploy`, which a push never updates: run `vps-setup.sh` again by hand to install it (below).

### Only code the DAO approved goes live

A signature says *who* made a change; it does not say the DAO wanted it. With a list of approver keys, `game-deploy`
also asks for a **DAO approval**: a tag `dao/<proposal>` on the commit, signed by an approver key, and then waits the
Charter's time after the vote (3 days for an ordinary decision, 14 for a change to the Charter), counted from when
the server first saw the tag. The whole road, and how to write an approval, is in
[docs/CHANGES-BY-VOTE.md](../docs/CHANGES-BY-VOTE.md).

1. **On your own computer:** an approver key, kept apart from your commit-signing key (`ssh-keygen -t ed25519 -C
   "dao-approver" -f ~/.ssh/dao_approver`).
2. **On the server, as root:** `echo "assembly namespaces=\"git\" $(cat dao_approver.pub)" > /etc/game/dao_approvers`,
   `chmod 644 /etc/game/dao_approvers`, then run `vps-setup.sh` again so the new `game-deploy` is installed.
   `game-deploy --status` now says *DAO votes: required*.

`--force` does not skip the vote. `--rollback` still works: it goes back to a release that was live before.

### The Hostinger account

The Hostinger account can reset the root password, open a terminal, and delete the server. Protect it at
least as well as the server: a long password that you use nowhere else, and two-factor sign-in.

---

## Updating the server tools themselves

A push to GitHub updates **the game**. It never updates the tools that run as root: `game-deploy`,
`game-backup`, the service files, the Caddy configuration. That is on purpose: otherwise anyone who could
change the repository could run commands as root on the server.

When files in `deploy/` have changed and you want them on the server: look at the changes on GitHub first,
then, on the server:

```
cd /root/game-setup && git pull
bash /root/game-setup/deploy/vps-setup.sh
```

It remembers your domain names and leaves the secrets file and auto-deploy as they are. It also installs
every waiting update, so running it every few months is a good habit.

---

## If something is wrong

**The setup script stopped with `STOPPED`.** Read the lines above it: they name the step and the command.
Fix the cause and run the same command again.

**The page does not open, or the browser warns about the certificate.**
1. `getent hosts gameoflife.digital` must print `YOUR_SERVER_IP`. If not: the DNS records (Part 1, step 2).
2. `systemctl status caddy` must say `active (running)`. Its own words: `journalctl -u caddy -n 30`.
3. If you use Hostinger's firewall: are ports 80 and 443 open there (Part 1, step 7)?
4. Then `systemctl restart caddy` and wait a minute.

**The page says 502, or stays empty.** Caddy is fine but the game is not answering.
`game-deploy --status`, then `journalctl -u game -n 50`, then `systemctl restart game`.

**I pushed, and nothing changed.** `game-deploy --status`. Is the commit on hold? Is auto-deploy on? Run
`game-deploy` by hand to see what it says. See "When a commit does not go live" in Part 3.

**The tests pass on GitHub but fail on the server.** The whole output is in
`/var/lib/game-deploy/last-test.log`. If it was a one-time hiccup: `game-deploy --force`.

**The game does not start after I changed `game.env`.** `journalctl -u game -n 30` usually names the line.
A common slip is a space around the `=`, or a missing `# ` in front of a line that should stay off.

**The new version is bad.** `game-deploy --rollback`.

**The disk is full.** `df -h /` shows how full. Old versions and old backups are deleted by themselves.
Old logs can go with `journalctl --vacuum-time=30d`.

**I cannot log in with SSH any more.** Use the Terminal button in the Hostinger dashboard, and see the end
of "Log in with a key" in Part 5.

---

## Where things are on the server

| Path | What |
| --- | --- |
| `/opt/game/current` | a link to the version that is live |
| `/opt/game/previous` | a link to the version before it |
| `/opt/game/releases/` | the last few versions, one directory per commit. They belong to root; the game cannot change them |
| `/opt/game/repo.git` | the server's own copy of the repository |
| `/var/lib/game/life.db` | the database. It belongs to the user `game` |
| `/etc/game/game.env` | settings and secrets. Only root can read it |
| `/etc/game/deploy.conf` | which repository and branch go live |
| `/var/lib/game-deploy/` | what the last deploy did, the test output, copies of the database from before deploys |
| `/var/backups/game/` | the nightly copies of the two databases (games, back office) |
| `/etc/caddy/Caddyfile` | the web server's configuration |
| `/usr/local/sbin/game-deploy`, `game-backup` | the two tools |
| `/root/game-setup/` | the copy of the repository that the setup script runs from |

## What the server writes down

- **The game** writes nothing personal to its log.
- **Caddy** keeps no access log, and the lines it would write for failed requests are switched off. No
  visitor's address is written down.
- **SSH and the firewall** do write down the addresses of machines that try to log in or that knock on a
  closed port. Those are not players, and the system needs these lines to protect itself.
- **Backups** hold what the database holds, for at most 14 days.

## What is not covered

- **A real run.** Nothing here has been run on a real Hostinger VPS yet (see the note at the top). In
  particular, nobody has yet seen, on a real server: the package installs, Caddy fetching a certificate, the
  firewall, the systemd services and timers, the game's "cage" in `game.service`, and the nightly backup with
  the real `sqlite3` program.
- **Nobody is told when something breaks.** There are no alerts. If the site is down or a deploy fails, you
  find out by looking. A free uptime checker that mails you is a good next step.
- **Backups stay on the server** unless you copy them away (Part 4).
- **Firestore.** If you ever switch the storage to Firebase, the nightly backup has nothing to copy: the data
  is with Google then, and so are its backups.
- **A private repository.** The server reads the public repository without a password. If you make it
  private, the deploys stop.
- **One server only.** No second server, no load spreading, no protection against a flood of traffic beyond
  what the game and Caddy do by themselves.
- **The privacy notice.** It should say that erased data can stay in the server's backups for up to 14
  days. That text is in `docs/MANUAL.md`, not here.
