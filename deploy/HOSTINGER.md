# Putting the game on a Hostinger VPS

This guide covers a new server and later updates. Releases need an SSH-signed commit, a separate signed DAO adoption of that exact commit, and the Charter's waiting period.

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
the server fetches the new commit and DAO approval tags
        |
        v
it checks both SSH signatures and the 3 or 14 day wait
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

The live game holds secrets and player data. Protect GitHub and Hostinger with two-factor sign-in.
Protect `main` against force pushes and require reviewed pull requests and signed commits. Protect the
commit-signing and DAO keys separately. Root access can change the checks themselves.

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

### Verified setup

**Step 4 applies before every installation and update**, including `handover.sh`, `setup.py` and their
dry runs as root. Start in a trusted administrator session outside the repository. Use a copy of these
instructions reviewed independently of the checkout. Never give an assistant a private key or the root
password. A self-check inside an untrusted script would already be too late.

1. Obtain the exact 40-character commit ID from the independently reviewed release record. Confirm the
   DAO decision for that commit and review all changes to privileged scripts and service units.
2. Follow [Only signed commits go live](#only-signed-commits-go-live) to create the two public trust
   lists off the server. Transfer them privately and compare public key fingerprints over an independent
   trusted channel. Install `/etc/game/allowed_signers` and `/etc/game/dao_approvers` as regular root-owned
   files, mode `0600`. On a new machine create `/etc/game` as root, mode `0700`. Preserve an existing
   protected directory and lists. Setup later permits group `game` to traverse this directory.
3. On a fresh VPS, install `git` (2.34+), `openssh-client` and `python3` from the system packages.
   Keep the timer paused on upgrades. Preserve the old `/root/game-setup` under a separate backup name.
   The following check requires a fresh destination every time. Run it from a trusted root shell.

```bash
(
  set -euo pipefail
  cd /root
  umask 077
  read -r -p 'Reviewed full commit ID: ' sha
  [[ "$sha" =~ ^[0-9a-f]{40}$ ]]
  [[ ! -e game-setup && ! -L game-setup ]]
  for item in /etc/game /etc/game/allowed_signers /etc/game/dao_approvers; do
    [[ -O "$item" && ! -L "$item" && "$(stat -c %a "$item")" =~ ^[0-7]*[0145][0145]$ ]]
  done
  for file in /etc/game/allowed_signers /etc/game/dao_approvers; do
    [[ -f "$file" && -s "$file" ]]
  done
  clean_git=(env -i PATH=/usr/bin:/bin HOME=/nonexistent GIT_CONFIG_GLOBAL=/dev/null
    GIT_CONFIG_NOSYSTEM=1 GIT_NO_REPLACE_OBJECTS=1 GIT_TERMINAL_PROMPT=0 /usr/bin/git
    -c core.hooksPath=/dev/null)
  "${clean_git[@]}" clone --no-checkout https://github.com/theRaven-cod3X/Mgmt--the-kids-3 game-setup
  cd game-setup
  "${clean_git[@]}" -c gpg.format=ssh -c gpg.ssh.program=/usr/bin/ssh-keygen \
    -c gpg.openpgp.program=/bin/false -c gpg.x509.program=/bin/false \
    -c gpg.ssh.allowedSignersFile=/etc/game/allowed_signers verify-commit "$sha" >/dev/null 2>&1
  "${clean_git[@]}" checkout --quiet --detach "$sha"
  [[ "$("${clean_git[@]}" rev-parse HEAD)" == "$sha" ]]
  "${clean_git[@]}" diff --quiet --no-ext-diff "$sha" --
  extra="$("${clean_git[@]}" ls-files --others)"
  [[ -z "$extra" ]]
  printf 'Verified setup checkout %s\n' "$sha"
)
```

**Stop unless the final line confirms the exact reviewed ID.** Keep the checkout root-only, untouched
and separate from settings, keys and generated files. Run
`bash /root/game-setup/deploy/game-deploy.sh --check-trust` to check both lists before continuing. `vps-setup.sh` checks the signature and rebuilds
a temporary Git index to check the tree again, including ignored extras. Setup changes the host and may
restart services even with `AUTO_DEPLOY=0`. That setting controls the timer only. Confirm the maintenance
window, rollback and the verified library restore before Step 5. Test key login in a second session
before setup enables [SSH hardening](#log-in-with-a-key-not-a-password). When recovering from
[rewritten history](#recovery-after-a-history-rewrite), follow the extra checks below.

### Step 5. Run the setup

**The one-step way** (everything at once: the game, Pip's sites, the forum and the wiki, the DAO's public wallets,
your back office). Look first with `--dry-run`; it changes nothing and prints every step:

```
sudo python3 /root/game-setup/deploy/setup.py --dry-run \
  --domains "gameoflife.digital www.gameoflife.digital" \
  --crossroads "malign.io www.malign.io" --kids "malign.me www.malign.me" \
  --teens "malign.tech www.malign.tech" --shop "malign.shop www.malign.shop" \
  --forum forum.gameoflife.digital --wiki wiki.gameoflife.digital \
  --wallets /root/wallets-public.json
```

After approval, repeat without `--dry-run`. On an existing server with automatic deployment paused,
start the command with `sudo AUTO_DEPLOY=0 HARDEN_SSH=0 python3` to preserve the pause and SSH access.
The same settings can live in a JSON file (`--config settings.json`, the
names without the dashes). `--wallets` takes only the public file that `tools/wallets/wallets.py` made on your own
offline computer (docs/WALLETS.md); the script refuses a file with anything that looks like a secret in it, checks
every address and proof twice (Python and Node), and installs it as `/etc/game/wallets.json`. Leave out what you do
not want yet and run it again later. It calls the two scripts below, so the rest of this guide still describes what
happens.

Optional owner sign-in uses `--install-owner-wallets` only when explicitly requested. Privately provision
`/etc/game/owner-wallets` as a regular root-owned file, mode `0600`, with one line of comma-separated
public addresses for dedicated, never funded signing keys. Keep the addresses out of chat, Git, command
arguments and setup JSON. Omit the flag to preserve existing settings.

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
9. the firewall: only SSH and the web get in, and fail2ban shuts out password guessers
10. automatic security updates
11. SSH login (keys only by default when a personal key is installed, see Part 5)
12. the first deploy, and everything switched on

*What you should see at the end:*

```
============================================================
The setup is done and the game is running on this server.
============================================================
```

Check the exact live commit in Step 6. An older release can still be healthy while the new commit waits
for a signed vote or the Charter's delay. On a new server this wait can leave the game offline until
the next eligible deployment. A successful fetch alone does not confirm a release.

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
Auto-deploy: on. Checks for an eligible release every 5 minutes.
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
| dao.gameoflife.digital | Adults only. Redirects to the DAO on the game’s origin | `DAO_ALIAS` |
| malign.io (and www) | The crossroads: Pip on Mars chooses a flight path to Earth. Plain files only, no backend | `CROSSROADS` |
| malign.me (and www) | Pip's garden: the Game of Life for kids. Plain files, nothing kept or sent | `KIDS` |
| malign.tech (and www) | Pip's workshop: the Game of Life for teenagers. Plain files, nothing kept or sent | `TEENS` |
| malign.shop (and www) | Pip’s shop entrance. Kids and teens go to their own idea boxes. Adults go through Mars. | `SHOP` |

In the DNS of each domain (at Hostinger or wherever the domain is kept) add an `A` record for the name and for `www`, both pointing at the server’s address. Use the [verified setup](#verified-setup) checkout to review the full list and setup plan.

```
cd /root/game-setup
bash deploy/handover.sh names
bash deploy/handover.sh plan
```

These two commands only list the configured hosts and show the plan. Follow step 5 for installation after release approval. Caddy requests a separate HTTPS certificate for each configured host once DNS points here.

Three things stay on the server: the secrets in `/etc/game/game.env`, the ledger of recorded signed numbers, and the public key. The owner's private signing key for the 99 signed books never goes to the server; he signs on his own machine. The server records and mints, and never signs. The first chain is a Cosmos testnet; the move to the new epoch (new NFTs, the DAO community) is a deliberate step later, not a side effect of a deploy. This is a beta.

## Adult DAO shortcut

The public plan includes **36 hostnames**. The additional name `dao.gameoflife.digital`
is a shortcut to the public adult guide at `https://gameoflife.digital/dao.html`.
The game retains its age checks and sign-in on the game’s origin. Opening the guide
grants no membership or voting rights. Keep the alias out of `DOMAINS`, the identity
providers and the youth sites.

The stock `deploy/hosting.json` sets `"dao_alias": true`. The equivalent setup option is
`--dao-alias` with `gameoflife.digital` as the primary game domain. Other installations
default to off. The installer remembers `DAO_ALIAS=1` in `deploy.conf`. Set the JSON
option to `false` on an approved rerun to remove the block.

Review the candidate offline from the verified checkout.

```sh
bash deploy/handover.sh names
bash deploy/handover.sh dao
node --test test/age-link-config.test.js test/domain-routes.test.js
```

The second command prints only the shortcut block. Keep existing hosts, imports and global
settings when reviewing the full Caddyfile. Validate the candidate with
`caddy validate --config "$candidate" --adapter caddyfile`. Wait for all release approvals
and verify the canonical page is in the release before enabling the shortcut. During the
approved change window, check the `dao` record in the authoritative `gameoflife.digital`
zone. Save the previous record and Caddyfile privately. Reuse an existing correct record.
Add an A record only if missing and approved, and AAAA only for verified working IPv6.
Stop on a conflict. Caddy issues the certificate.

After activation, check HTTPS with GET and HEAD. The paths `/`, `/index.html` and `/dao.html`
must return 302 to the canonical page. A request to `/?slow=1&unused=1` must land on
`https://gameoflife.digital/dao.html?slow=1`. Every other query parameter is discarded.
Other paths and methods return 404. The alias serves no API and sets no cookies.
The final page must return 200. If checks fail, restore the previous approved Caddyfile,
validate before reload and revert only this window’s DNS change. Keep automatic deployment paused.

## Raven project map and author

Raven is a small public site with six editions. Each has a circular map at `/`, Pip’s twelve stops at
`/roadmap.html` and the author’s letter at `/author.html`. Short addresses include `/map`, `/roadmap`,
`/author` and `/about`. Existing `malign.io/map.html` bookmarks still open the islands.
The original `malign.io/roadmap.html` remains the longer journey.

| Host | DNS name in its zone | What opens here |
| --- | --- | --- |
| `raven.malign.io` | `raven` in `malign.io` | Music, books and places for everyone |
| `raven.malign.me` | `raven` in `malign.me` | Garden, animal seeds and the kids’ talk corner |
| `raven.malign.tech` | `raven` in `malign.tech` | Workshop, puzzles and the teens’ talk corner |
| `raven.malign.shop` | `raven` in `malign.shop` | Ideas for all ages |
| `raven.gameoflife.digital` | `raven` in `gameoflife.digital` | Adult game guide, community and governance |
| `crypto.gameoflife.digital` | `crypto` in `gameoflife.digital` | The same adult topics with larger type and calm motion |

**Content boundary.** Only three prewritten pages and nine common files are available per host.
Each audience has its own folder under `raven/`. No account handling, requests to the game API,
visitor storage, external fonts or automatic audio belong here. The browser has ordinary links
even with scripts off. The letter’s music and the three-square experiment start on request.
Never serve a repository root, an Obsidian vault, an export of notes or a model directory.
A fragment chooses only a stop that is already on this page. The neutral pages and both youth
editions contain no adult destinations. A youth shop opens its own age’s idea stop.

**Before a change.** Work from the [verified setup](#verified-setup) checkout as an unprivileged
reviewer. Check the game and library gates, release signatures, exact DAO decision and applicable
waiting periods separately. In a clean review checkout the following commands change no site.

```sh
bash deploy/handover.sh names
bash deploy/handover.sh raven
node --test test/raven.test.js test/domain-routes.test.js
```

The stock plan has **36 names** including the adult DAO shortcut and the two optional community services. The second command
prints the six site blocks only. The route test uses local sockets. Require a real pass with Caddy,
Bash and Python 3 available. A skip needs a rerun in a prepared environment.

**DNS.** In hPanel, confirm which nameservers are authoritative and save a private copy of the
current zone records. Check the six exact names above against the VPS. Reuse an existing correct
answer. The `crypto` host serves the large-print static map from `raven/seniors/`. Keep the separate
`seniors` shortcuts in place. Add only missing A records after approval. Use AAAA only for verified working IPv6.
Stop on a conflicting record or delegation. Leave mail, verification TXT, unrelated names and
nameservers alone. Caddy issues a certificate per name once DNS and ports 80 and 443 are ready.

**Release window.** Back up the current Caddy configuration and release pointer. Preserve the
deployment pause and the existing no-log policy. The reviewed installer reads `"raven": true` in
`deploy/hosting.json` (or `--raven --age-subdomains` with the five primary domains) and remembers
`RAVEN=1`. Other installations default to off. It adds the six hosts and `/raven.html` shortcuts.
Installed forum and wiki services get optional links when their own configuration is next approved.
Raven needs neither service running.

When replacing an earlier large-print host, review the six blocks together with the `/raven.html`
shortcuts in the game, shop and any installed community services. Check that `?slow=1` leads to
`crypto.gameoflife.digital` and that the forum and wiki keep their community and guide sections.
The old name `seniors.gameoflife.digital/` leads to `gameoflife.digital/`, like the other `seniors.` names.

**Large print under `raven.gameoflife.digital/large/` (candidate, 21 Dec 2026).** The adult Raven block
also serves the large-print edition's three pages (`/large/`, `/large/author.html`, `/large/roadmap.html`)
and the common files it uses, with its two fonts and its land, under `/large/`. Short forms such as `/large/about`, `/large/roadmap` and
`/large/map` redirect to the matching page. It needs no new DNS name. Nothing links there yet, and
`crypto.gameoflife.digital` keeps serving the same files. Switch the links only after the candidate has been
checked on the live host and the release has its own approval. Then `crypto.gameoflife.digital` becomes
a fixed GET and HEAD 302 for the recognised reader paths only, keeping its name and TLS. Never send a
large-print bookmark to a wallet, a sign-in or anything financial. To roll back, restore the earlier links
and the static host mapping. Removing the `/large/` handlers also undoes this candidate.

For an existing site, the operator can also merge just the output of `bash deploy/handover.sh raven`
into a private copy of the current Caddyfile. Do this once, preserving other hosts, global options and
imports. This route adds the six sites only. The app’s links use the full addresses and work without
the optional shortcuts. Never redirect that output over the live Caddyfile. Validate the entire candidate
with `caddy validate --config "$candidate" --adapter caddyfile`. Confirm that the approved release
contains `raven/`, that Caddy can read it, and that every gate above has passed before the operator
activates it. A Caddy reload is sufficient for a routing-only change. The map needs no database,
account settings or restart of the game.

**After activation.** Run `node scripts/check-raven.mjs --live` from the same exact checkout. Expect
**114 of 114** matching HTTPS responses, including the correct page bytes for every audience and the
privacy headers. It sends fixed public GETs with no credentials, follows no redirects and prints no
response bodies. Also open the letter, follow a star, try Back and check the large-print return path.
The book, age and community checks still apply separately. For rollback, restore only the reviewed
previous routes and matching application version. Validate before reloading. Preserve all restrictive
youth rules and keep automatic deployment paused. Revert only DNS changes made in this window.

**Editing.** Change the public copy in `scripts/raven.mjs` and `scripts/raven/places.mjs`. Update
the shared hero, music or [roadmap source](../crossroads/roadmap.js) first when appropriate.
Run `node scripts/raven.mjs` in the development checkout, review the regenerated HTML, and commit
it with the source. There is no build on the VPS.

## Each age on its own site (subdomains)

Each age has its own domain, and short subdomains lead there:

| Age | Its own site | Its shop | Short names that forward there |
| --- | --- | --- | --- |
| Kids (under 13) | malign.me | shop.malign.me | kids.malign.io, kids.malign.shop |
| Teenagers (13 to 17) | malign.tech | shop.malign.tech | teens.malign.io, teens.malign.shop |
| Adults | gameoflife.digital | shop.gameoflife.digital | adults.malign.io, adults.malign.shop, and the old seniors.gameoflife.digital, seniors.malign.io, seniors.malign.shop |

Caddy selects files by hostname. The shop entrance serves `shop.html`. The two youth shops serve
`ideas.html` and the adults’ shop serves `catalogue.html`, including for old `/shop.html` bookmarks.
The same separation applies to scripts, even when the visitor opens a URL directly. Each host lists the files
it needs in `render_caddyfile` in `deploy/vps-setup.sh`. Update the list and the corresponding test in
`test/deploy.test.js` together if a page gains a new asset.

**Pip’s passport on every site.** `passport.malign.io`, `passport.malign.me`, `passport.malign.tech`, `passport.malign.shop`
and `passport.gameoflife.digital` all open the one passport page, `malign.me/makers/passport.html`, whatever path follows the name.
They only forward. A browser keeps the storage of each name apart, so a passport page served on five names would be five
passports. The address ends in `?from=mars`, which brings a passport made on malign.io along. Add one A record `passport`
in the zone of each of the five domains before the setup script runs, or Caddy asks for a certificate it cannot get yet.

**Where a shared link lands.** The short names of the ages keep the page path and discard the incoming query.
Caddy accepts GET and HEAD for these redirects and rejects encoded query or fragment delimiters in
forwarded paths. The `seniors.` names are from before December 2026 and now open the adults’ sites at their usual size and speed. A server that remembers them with `?slow=1` needs no change to its settings. Larger type and map selections are presentation
choices only. They never establish age or unlock a player.

| Requested page | Garden and its idea box | Workshop and its idea box | Game and adult bookshop |
| --- | --- | --- | --- |
| `/books.html` | Pip’s little books | Workshop | Books |
| `/forum.html` | Kids’ talk corner | Teens’ talk corner | Forum demo |
| `/wiki.html` | Garden map | Workshop map | Guide demo |
| `/community.html` | Garden community | Workshop community | Adult community |
| `/shop.html` | Kids’ idea box | Teens’ idea box | Bookshop |
| `/raven.html` with Raven enabled | Garden map | Workshop map | Adult project map or large print |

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
`deploy/install-books.sh` fills this folder and the game's own copies of Pip's English books. It puts the books for readers
of 18 and over (`server/adult-books.json`) into `BOOKS_DIR/adult` only. No public address serves those.
Check every download against its fingerprint before release. Install the external cache **before merging**
where the server automatically follows main. The running deploy script may predate the new cache check.

The [numbered readers and invitation files](../tools/library/READERS.md) belong only to the
adult game service. Keep `BOOKS_DIR` and `BOOK_PASSES_FILE` outside Caddy roots. Never add
Maya or Tayo to the public cache. A public quiz requires separate approval of its exact reader
copy. Stage and verify the combined invitation list before starting a reviewed release.

**In Hostinger** use the authoritative DNS zone for each domain. Check each label from `bash deploy/handover.sh names`.
Add explicit records for missing sites after approval. Keep existing correct records. The
[Raven site table](#raven-project-map-and-author) includes the large-print map on `crypto.gameoflife.digital`.
Avoid broad wildcard changes on a working zone. A certificate is issued per host.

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
   should return 404. Verify the garden downloads. Keep the timer off pending separate operational approval.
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
Live questions require a signed-in adult. Follow the [Pip setup](PIP.md) for daily limits,
optional testnet verification, the 317 reviewed records and the combined ceiling of USD 40
per UTC month. The [hPanel checklist](PIP.md#verify-running-costs) covers the public monthly
inventory and the optional adult gift card. Leave bank transfers disabled pending independent
privacy and account review.

| Setting | What to enter |
| --- | --- |
| `OPENAI_API_KEY` | Owner’s restricted OpenAI project key with access to Chat Completions and moderation |
| `OPENAI_MODEL` | An available model ID for Pip’s voice. The same setting also enables other game AI features, including public nickname checks |
| `PIP_REVIEW_MODEL` | Optional model ID for the independent safety and accuracy review. Defaults to `OPENAI_MODEL` |
| `PIP_MEMORY_MODEL` | Optional model ID to select the next question from the approved list. Defaults to `OPENAI_MODEL` |
| `PIP_VOICE_MONTHLY_USD` | Shared voice budget in USD, default and maximum 20. Set to 0 to stop paid voice calls |
| `PIP_FIREBASE_DAILY_ANSWERS` | Successful answers per verified Firebase adult per UTC day, defaults to 3, may be lowered |
| `PIP_REGISTERED_DAILY_ANSWERS` | Successful answers per other registered adult per UTC day, defaults to 1, may be lowered |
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
   location and individual documents in that database. Only the separately authorized seed operator
   needs temporary create permission. The game never writes the FAQ. Server permissions bypass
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
a suggested question with zero provider calls. An unsigned visitor gets prepared answers only.
Check the adult allowances, then verify that a confirmed test grant raises the daily total to
five including earlier answers. Check the back office for model calls.
If Firebase is enabled, verify that `faq` contains only the prepared entries. If startup fails, remove the
new settings as a group, restore the previous settings and restart the service. Never share raw logs.

To see the owner's totals, on the server. The token is read straight from the file, so it never shows on the
screen:

```
curl -s -H @<(printf 'x-admin-token: %s' "$(grep '^ADMIN_TOKEN=' /etc/game/game.env | cut -d= -f2)") http://127.0.0.1:8080/api/stats
```

---

## Part 3: Day to day

When enabled, the server checks `main` and the DAO tags every five minutes. It waits for the required
signatures and the Charter's delay before running release tests. Check the live SHA after each change.

| What you want | Type this on the server |
| --- | --- |
| What is live, and is it well? | `game-deploy --status` |
| Check the newest commit now and deploy if eligible | `game-deploy` |
| Go back to the version before | `game-deploy --rollback` |
| What did the game say? | `journalctl -u game -n 50` |
| What did the deploys do? | `journalctl -u game-deploy -n 50` |
| Restart the game | `systemctl restart game` |
| Switch auto-deploy off | `systemctl disable --now game-deploy.timer` |
| Switch auto-deploy on after separate approval | `systemctl enable --now game-deploy.timer` |

### Releasing a new main by hand (auto-deploy paused)

While the timer is paused, a release is four steps, run one at a time as root. Put the full 40-character
commit ID of `main` in step 2 and check that the same ID appears in step 4. Step 3 rewrites Caddy and the
installed tools as well, so new files (fonts, scripts) are served; `game-deploy` alone would not do that.
`RUN_TESTS=0` was set because `test/domain-routes.test.js` failed on this server: newer versions of Caddy send the wiki's front page to PHP even when `index.php` is missing, and the test had no PHP. The test now
brings its own stand-in. Leave the setting until the tests have passed on the server once; until then every commit is
tested on a development machine before it reaches `main`.

```
mv /root/game-setup /root/game-setup.old-$(date -u +%Y%m%dT%H%M%SZ) && echo moved
```
```
sha=COMMIT_ID; env -i PATH=/usr/bin:/bin HOME=/root git clone -q https://github.com/theRaven-cod3X/Mgmt--the-kids-3.git /root/game-setup && cd /root/game-setup && env -i PATH=/usr/bin:/bin HOME=/root git checkout -q "$sha" && env -i PATH=/usr/bin:/bin HOME=/root git -c gpg.ssh.allowedSignersFile=/etc/game/allowed_signers verify-commit "$sha" && echo "Verified setup checkout"
```
```
cd /root/game-setup && RUN_TESTS=0 AUTO_DEPLOY=0 HARDEN_SSH=0 DOMAINS="gameoflife.digital www.gameoflife.digital" CROSSROADS="malign.io www.malign.io" KIDS="malign.me www.malign.me" TEENS="malign.tech www.malign.tech" SHOP="malign.shop www.malign.shop" SHOP_KIDS="shop.malign.me" SHOP_TEENS="shop.malign.tech" SHOP_ADULTS="shop.gameoflife.digital" AGE_LINKS="seniors.gameoflife.digital>https://gameoflife.digital kids.malign.io>https://malign.me teens.malign.io>https://malign.tech adults.malign.io>https://gameoflife.digital seniors.malign.io>https://gameoflife.digital kids.malign.shop>https://shop.malign.me teens.malign.shop>https://shop.malign.tech adults.malign.shop>https://shop.gameoflife.digital seniors.malign.shop>https://shop.gameoflife.digital passport.malign.io>https://malign.me/makers/passport.html?from=mars passport.malign.me>https://malign.me/makers/passport.html?from=mars passport.malign.tech>https://malign.me/makers/passport.html?from=mars passport.malign.shop>https://malign.me/makers/passport.html?from=mars passport.gameoflife.digital>https://malign.me/makers/passport.html?from=mars" RAVEN=1 DAO_ALIAS=1 bash deploy/vps-setup.sh
```
```
( readlink -f /opt/game/current; systemctl is-active game caddy; curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/config )
```

It passes when the first line ends in the same commit ID, then `active active`, then `200`. The forum and
wiki are not part of this; they need `deploy/community-setup.sh` ([COMMUNITY.md](COMMUNITY.md)). A test keeps
the site names in step 3 equal to `deploy/hosting.json`.

### New screens (apps/web)

The new SvelteKit screens stand beside the plain pages. [`web-screens.txt`](web-screens.txt) says which of them
visitors get; with none on the list a release works exactly as before. With one on the list, `game-deploy`:

1. copies `apps/web` and what it needs to a work directory of the user `nobody`;
2. downloads the packages of `package-lock.json` from registry.npmjs.org, checked by checksum, with no install scripts;
3. builds and checks the screens, still as `nobody`; steps 2 and 3 together may take 10 minutes;
4. keeps only plain files, and of those only the listed screens and their shared scripts, in `.web` inside the release.

Caddy looks in `/opt/game/current/.web` first, on gameoflife.digital only. No file there: the plain page answers,
as today. So `game-deploy --rollback` takes the new screens back together with everything else.
Pages that were open during the switch still get their scripts, from the release before.

Run `deploy/vps-setup.sh` once before the first screen is listed: it installs this `game-deploy`, npm and the
Caddy rules. An older `game-deploy` ignores the list. The download needs about 200 MB of free disk, given back afterwards.

Until the finished release is switched on, the live site is untouched, also when the run is cut off half way.
If the packages cannot be downloaded, or this server runs out of disk space or memory, the next run tries again.
If the build itself fails or takes too long, the commit goes on hold. The output is in `/var/lib/game-deploy/last-web-build.log`.

### When a commit does not go live

Missing or unsafe trust files block releases. An unsigned commit goes on hold. Missing DAO approval
or an unfinished wait leaves the candidate pending. `--force` cannot skip these checks. Other causes
of a hold include the following.

- **Its tests fail.** `journalctl -u game-deploy -n 60` shows the end of the test output; all of it is in
  `/var/lib/game-deploy/last-test.log`.
- **The game does not answer after the restart.** The server goes back to the version before by itself.
  `journalctl -u game -n 80` shows why the new one fell over.
- **The history on GitHub was rewritten** (a force-push, or `main` set back to an older commit). The server
  wants a person to say yes to that.

The refused commit is put **on hold**: the server does not try it again every 5 minutes. `game-deploy --status`
shows it. Then either:

- sign a new commit with the fix and obtain approval for its exact ID, or
- retry a reviewed, held release with `game-deploy --force --expect="${sha:?Set the reviewed release ID}"` after fixing the cause.
  Supply the exact 40-character ID from the approved release record. If the branch has moved, stop.

### Recovery after a history rewrite

1. Keep automatic deployment disabled and confirm the deploy service is idle. Use a fresh clone for
   each contributor and administrator. Never push, merge or rebase a pre-rewrite clone. A server fetch
   updates its bare mirror and may leave old objects, release directories and backups on disk. Keep
   those private and retain the independent recovery copy until restoration has been tested.
2. Verify backups, the [private book restore](../tools/library/README.md), Caddy routing and the exact
   new signed `main` release with its own signed DAO adoption. Old approvals cannot transfer to a new
   commit. During the approved maintenance window use [Verified setup](#verified-setup) to install
   reviewed tools with `AUTO_DEPLOY=0 HARDEN_SSH=0`. Setup pins its deployment attempt to the verified
   checkout. A divergence hold can stop setup before later steps. Inspect `game-deploy --status`.
3. Before accepting divergent history, confirm the installed tool supports `--expect`,
   `game-deploy --check-trust` succeeds, `RUN_TESTS=1` is set and the hold is understood. In a trusted
   administrator shell set `sha` to the approved full ID. The next command **can switch production**.

   ```bash
   game-deploy --force --expect="${sha:?Set the reviewed release ID}"
   game-deploy --status
   ```

4. The ancestry check precedes the vote check. This authorized attempt may record the first sight
   of the tag and exit successfully while the previous game is still live. The hold remains.
   After the full 3- or 14-day wait, recheck all prerequisites and repeat the pinned attempt during
   an authorized window. Confirm the full live ID, health and rollback readiness before resuming
   any remaining setup. Re-enable the timer only with separate operational approval.

### Going back

```
game-deploy --rollback
```

*What you should see:* `Live now: 9f8e7d6c. The game answers.`

Rollback rechecks the previous commit and approval against the local mirror and current trust files. A legacy unsigned release cannot be selected. Typing the same command again takes you
forward again. The server keeps the last 5 versions; `--rollback` always goes to the one that was live before.

A rollback changes the code, not the data. Games played in the meantime stay.

---

## Part 4: Backups

### What happens by itself

- **Every night** at about half past three (the server's clock), a copy of each database is saved:
  the games and accounts to `/var/backups/game/life-YEAR-MONTH-DAY.db.gz`, and the back office (the
  name-and-password sign-ins, book NFT requests, the month's ChatGPT spending) to
  `/var/backups/game/office-YEAR-MONTH-DAY.db.gz`. Only root can read these files. Kids' postcards are never copied.
  The installed service sets `PIP_REQUIRE_DATABASES=1`. Use the same setting for a manual production check.
  A successful SQLite run reports both archives with one UTC date. It checks the table and integrity
  of each snapshot and restores its compressed bytes for comparison before publishing either.
  Under the writer lock the next run removes marked private staging files left by an interrupted
  copy. Expiry still runs when a source file is missing. A retention error fails the job.
  A pair is two online backups taken in sequence. Inspect both after any interruption.
  The service writes a private daily checksum manifest last. The transfer holds a shared lock
  and checks that the exact latest archives match the completed manifest. Older copies without a
  manifest need manual recovery review. An interrupted replacement fails the transfer until the
  next successful run. This does not make the two snapshots simultaneous.
  The transfer script requires both files with a matching date. Only with a separately verified
  Firestore deployment, set `PIP_FETCH_STORAGE=firestore` for an office-only transfer.
  Firestore itself needs its own recovery process.
- **Before every deploy and every rollback**, one more copy of each is saved to `/var/lib/game-deploy/`.
- **Copies older than 14 days are deleted, on purpose.** A player who erased their games must be gone from
  the copies too.

Make a copy right now, and see what is there:

```
game-backup
ls -lh /var/backups/game
```

### Keep copies somewhere else too

A backup on the same server does not help when the server itself is lost. Two things to do, and a third that
runs by itself every night once it has a storage place ([Four things that make the server safer](SERVER-SAFETY.md)):

1. **Hostinger's own snapshot.** The VPS dashboard can save the whole server (look for Snapshots or Backups).
   Take one now that everything works, and again before big changes.
2. **An encrypted copy on your computer.** Run this on **your computer**, not on the server, once a week or more:

   ```
   bash deploy/fetch-backup.sh root@YOUR_SERVER_IP
   ```

   It uses your own login, asks for a passphrase and saves one encrypted file in `~/game-backups`. Keep the
   passphrase in your password manager: without it the copy cannot be opened. Copies older than two weeks are
   deleted at the next run. It stops with a message when the nightly backup on the server is more than two days old.

### Save the secrets file. This matters more than it looks.

A copy of the database is worth little without `ACCOUNT_SECRET` from `/etc/game/game.env`: a new server with
a new secret could not recognise the registered players in the old data.

Transfer the file over a verified SSH connection directly into encrypted offline storage with
access restricted to the owner. Refresh the backup after each settings change. Keep separate recovery
instructions for external credentials. Never print the file or send its contents to support.

[Every secret, by name](SECRETS.md) has the command that locks such a copy, and the one that puts it back on a
new server.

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
   ssh-keygen -t ed25519 -C game-login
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

5. The careful way is `bash deploy/server-keys.sh keys-only`: passwords come back by themselves after ten
   minutes unless you confirm a new login ([guide](SERVER-SAFETY.md)). The setup script can also do it:
   after a successful test, use the [verified setup](#verified-setup) procedure before running setup.
   A valid unrestricted personal key in root's authorized keys enables key-only SSH by default
   (`PermitRootLogin prohibit-password`). Hostinger temporary keys, restricted entries and malformed keys
   do not count. Existing hardening files and nonstandard authentication policies are left alone.
   A working Tailscale session as a non-root user does not verify a root OpenSSH login.
   Until direct login and the recovery console are tested, use `HARDEN_SSH=0` with `vps-setup.sh`
   or `HARDEN_SSH=0 AUTO_DEPLOY=0 bash deploy/handover.sh go` in an approved setup session.

   ```
   HARDEN_SSH=1 bash /root/game-setup/deploy/vps-setup.sh
   ```

   *What you should see* near the end: `SSH login: keys only, no passwords`. If you have no key of your own on
   the server, the script changes nothing and says so. Keep the window open and try one more new login
   from your computer.

Rotate the root password privately after setup, revoke temporary assistant access, and keep recovery
access available. Confirm a fresh key login before closing the original session.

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

The signing key belongs on a trusted local machine. Use separate keys for login, releases and DAO
approvals, with non-identifying key comments. On the respective authorized machines, create any missing
keys once. Keep existing keys. Use passphrases and load signing keys into the local SSH agent when needed.

```bash
ssh-keygen -t ed25519 -C game-release -f ~/.ssh/signing_key
ssh-keygen -t ed25519 -C dao-approval -f ~/.ssh/dao_approver
```

Create the public trust files in a private directory outside the clone. Each line contains a neutral role, `namespaces="git"`, key type
and public key. Send only these files to the server using [Verified setup](#verified-setup).

```bash
umask 077
awk '{print "release namespaces=\"git\"", $1, $2}' ~/.ssh/signing_key.pub > allowed_signers
awk '{print "assembly namespaces=\"git\"", $1, $2}' ~/.ssh/dao_approver.pub > dao_approvers
```

In each fresh checkout set a public pseudonym and the corresponding GitHub no-reply address locally.
Configure GitHub to keep e-mail private and block pushes exposing personal e-mail. Check the effective
author, committer and tagger identity privately, including any shell overrides. Use UTC for every commit
and tag. Keep the release and approval keys separate from everyday SSH access.
After reviewing the pull request, merge locally from an up-to-date `main` with the signed release key.
Replace the branch with the exact reviewed ref. Respect the protected branch's review and push rules.

```bash
git config --local user.name "${public_alias:?Set a public project alias}"
git config --local user.email "${noreply:?Set the GitHub no-reply address}"
git config --local gpg.format ssh
git config --local user.signingkey ~/.ssh/signing_key.pub
TZ=UTC git merge --no-ff -S origin/reviewed-branch
git rev-parse HEAD
```

Review the signed merge locally with the [publication checklist](../docs/IDENTITY.md). After owner
approval for publication, push the signed commit to a protected `release-candidate/` branch and
verify the publication, Node 22, Node 24 and strict type checks against that exact SHA. A pull
request test run can refer to a different merge commit. If the base moves, repeat the review and
checks on the new signed merge. Submit the verified commit for the vote. Publish it unchanged through the
protected workflow. If protection blocks the push, stop and resolve the workflow with the administrator.
GitHub's merge button produces a different signature. There is no `ALLOW_UNSIGNED` override. Missing, empty, writable or overlapping trust lists block deployment.

### Only code the DAO approved goes live

After adoption, the authorized approver follows [Changes by vote](../docs/CHANGES-BY-VOTE.md) with the
separate approver key. Sign an annotated tag `dao/<proposal>` on the exact signed commit, using the
documented six-line message including the blank line and `Result: adopted` with optional vote counts.
Preserve the protocol's historical identifier. Keep the message file outside the repository.

```bash
TZ=UTC git -c gpg.format=ssh -c user.signingkey="$HOME/.ssh/dao_approver.pub" \
  tag -s "dao/$proposal" "$sha" -F "$HOME/approval.txt"
git push origin "refs/tags/dao/$proposal"
```

Use the approved proposal ID and the exact reviewed commit ID for `proposal` and `sha`. The 3-day
ordinary or 14-day Charter wait starts at the later of the UTC vote count and the server's first sight
of that signed tag. Keep the vote and tag available. `game-deploy --status` reports pending votes.

#### Before the DAO is live: owner releases

While there is no Assembly to vote, the server can accept the owner's signed commit as the approval, with no
tag and no wait. Two things must both be true. The administrator adds this line to `/etc/game/deploy.conf`
(it is read only from that file, never from the environment):

```
OWNER_RELEASES=1
```

The commit itself must also still contain `export const DAO_LIVE = false;` in `public/config.js`. The commit must
still be signed by a key in `/etc/game/allowed_signers`, and the tests still run. The first commit that sets
`DAO_LIVE = true` needs a DAO approval and the Charter's wait again, with no change on the server. To end owner
releases sooner, set it to 0. `game-deploy --status` says which rule applies. Running `deploy/vps-setup.sh` again
keeps the value you wrote.

### The Hostinger account

The Hostinger account can reset the root password, open a terminal, and delete the server. Protect it at
least as well as the server: a long password that you use nowhere else, and two-factor sign-in.

---

## Updating the server tools themselves

A push to GitHub updates **the game**. It never updates the tools that run as root: `game-deploy`,
`game-backup`, the service files, the Caddy configuration. That is on purpose: otherwise anyone who could
change the repository could run commands as root on the server.

When privileged tools change, independently review the changes and repeat
[Verified setup](#verified-setup) with the new signed ID. Use the freshly verified checkout in Step 5
after the maintenance and release gates pass. Keep the prior checkout and backups available for recovery.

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
`/var/lib/game-deploy/last-test.log`. If the problem was temporary, follow the
[held release instructions](#when-a-commit-does-not-go-live) with the full reviewed commit ID.

**The game does not start after I changed `game.env`.** `journalctl -u game -n 30` usually names the line.
A common slip is a space around the `=`, or a missing `# ` in front of a line that should stay off.

**The new version is bad.** `game-deploy --rollback`.

**The disk is full.** `df -h /` shows how full. Old versions and old backups are deleted by themselves.
Old logs can go with `journalctl --vacuum-time=30d`.

**I cannot log in with SSH any more.** After five wrong passwords fail2ban shuts your address out for an hour
(`fail2ban-client set sshd unbanip YOUR_ADDRESS` lets it back in). Use the Terminal button in the Hostinger dashboard, and see the end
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
- **SSH, fail2ban and the firewall** do write down the addresses of machines that try to log in or that knock on a
  closed port. Those are not players, and the system needs these lines to protect itself.
- **Backups** hold what the database holds, for at most 14 days.

## What is not covered

- **A real run.** Nothing here has been run on a real Hostinger VPS yet (see the note at the top). In
  particular, nobody has yet seen, on a real server: the package installs, Caddy fetching a certificate, the
  firewall, the systemd services and timers, the game's "cage" in `game.service`, and the nightly backup with
  the real `sqlite3` program.
- **Nobody is told when something breaks.** There are no alerts yet. `node scripts/check-live.mjs` looks at the public
  sites from any computer: the answer, the security headers and the certificate. Run it now and then, or on a schedule.
- **Backups stay on the server** unless you copy them away (Part 4).
- **Firestore.** If you ever switch the storage to Firebase, the nightly backup has nothing to copy: the data
  is with Google then, and so are its backups.
- **A private repository.** The server reads the public repository without a password. If you make it
  private, the deploys stop.
- **One server only.** No second server, no load spreading, no protection against a flood of traffic beyond
  what the game and Caddy do by themselves.
- **The privacy notice.** It should say that erased data can stay in the server's backups for up to 14
  days. That text is in `docs/MANUAL.md`, not here.
