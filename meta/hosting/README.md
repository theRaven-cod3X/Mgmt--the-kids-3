# Hosting: the baseline

How the whole project goes onto one Hostinger VPS, which names go where, and who does what. This is the plan the
hosting assistant (Hostinger's AI assistant, or a person) follows; the owner only hands over what is marked *owner*.
The deep step-by-step guide is `deploy/HOSTINGER.md`; this page is the map above it.

Signed: R.P.T.P 🙏❤️

## 1. What runs where

One VPS (Ubuntu 24.04 or Debian 12, at least 2 GB of memory, 4 GB with the forum), one Caddy in front for HTTPS,
everything else behind it on the same machine.

| Site | Who it is for | What serves it |
| --- | --- | --- |
| gameoflife.digital, www. | adults (18+): the game, the DAO | the Node game server (`server/server.js`) |
| seniors.gameoflife.digital | seniors | forwards to gameoflife.digital/?slow=1 (Bigger and slower) |
| shop.gameoflife.digital | adults | the adult bookshop (`shop-adults/catalogue.html`) |
| forum.gameoflife.digital | adults | Discourse (Docker), sign-in through the game |
| wiki.gameoflife.digital | adults | MediaWiki, sign-in through the game |
| malign.io, www. | everyone: the crossroads | plain files (`crossroads/`) |
| malign.me, www. | kids under 13 | plain files (`playground/kids.html`), keeps and sends nothing |
| shop.malign.me | kids | the idea box only (`playground/ideas.html`), no link to adults |
| malign.tech, www. | teenagers 13 to 17 | plain files (`playground/teens.html`) |
| shop.malign.tech | teenagers | the idea box only (`playground/ideas.html`), no link to adults |
| malign.shop, www. | the shop's door | an entrance for each age, with adult destinations through Mars |
| kids. / teens. / adults. / seniors. on malign.io and malign.shop | short names | forward to that age's own site; no kid's or teen's name ever forwards to the adults' site |

## 2. DNS in Hostinger (assistant)

For each of the five domains, hPanel → **Domains** → the domain → **DNS / Nameservers** → **DNS records**:

| Type | Name | Points to | TTL |
| --- | --- | --- | --- |
| A | `@` | the VPS's IPv4 address | 3600 |
| A | `*` | the VPS's IPv4 address | 3600 |
| AAAA | `@` and `*` | the VPS's IPv6 address, only if the VPS has one | 3600 |

The `*` record covers www., shop., forum., wiki., kids., teens., adults., seniors. Remove Hostinger's default
parking records (an old `A @` or a `CNAME www`) if they point elsewhere. Caddy gets one certificate per name by
itself over port 80, so no wildcard certificate and no DNS API key are needed. For the forum's e-mail, also add the
SPF/DKIM records the SMTP provider gives (owner chooses the provider).

## 3. The server (assistant)

Review `deploy/HOSTINGER.md` before installing the configuration. The garden serves approved PDFs from
`/var/lib/game-library/published/books/`. Verify those files and release approval before applying any changes.

As root on the VPS:

```
apt-get update && apt-get install -y git python3
git clone https://github.com/theRaven-cod3X/Mgmt--the-kids-3 /root/game-setup
cd /root/game-setup
bash deploy/handover.sh names    # all configured names including age aliases, offline
bash deploy/handover.sh check    # server, memory, DNS: changes nothing
bash deploy/handover.sh plan     # every step as a dry run
sudo bash deploy/handover.sh go  # the real setup, then the checks again
```

`go` runs `deploy/setup.py` with the names in `deploy/hosting.json`: the game, the four Pip sites, each age's
subdomains, the forum and the wiki, the firewall, automatic security updates, nightly backups, and the timer that
takes every new commit on `main` live once its tests pass on the server. It is safe to run again. If the hPanel VPS
firewall is switched on, open TCP 22, 80, 443 and UDP 443 there first (deploy/HOSTINGER.md, step 7).

When the owner hands over the public wallet file or his back-office addresses, run `go` again with them:

```
WALLETS=/root/wallets-public.json OWNER_WALLETS=0x…,cosmos1… sudo -E bash deploy/handover.sh go
```

## 4. What only the owner gives (owner)

The assistant never asks for these in a chat and never writes them anywhere but the root-only files below.

| What | Where it goes | Without it |
| --- | --- | --- |
| OpenAI project key and speaker model after accepting the data processing terms | `OPENAI_API_KEY` and `OPENAI_MODEL` in `/etc/game/game.env` | Prepared replies only |
| Review and memory planner models | `PIP_REVIEW_MODEL` and `PIP_MEMORY_MODEL` in the same file | Both use the speaker model |
| Optional private EU Firestore FAQ database | `PIP_MEMORY_PROJECT_ID`, `PIP_MEMORY_DATABASE=pip-memory` and `PIP_MEMORY_CREDENTIALS` in the same file. The last setting points to a separate file readable only by root and the service | Built-in catalog without cloud storage |
| Google sign-in client ID (`GOOGLE_CLIENT_ID`), origin `https://gameoflife.digital` | `/etc/game/game.env` | sign-in by name and password, or MetaMask |
| Cloudflare Turnstile keys (optional) | `/etc/game/game.env` | the game's own bot check only |
| An SMTP account (`SMTP_*`) and an admin e-mail | `/etc/game/community.env` | no forum (the wiki still runs) |
| The DAO's **public** wallet file, made offline (`tools/wallets/wallets.py`, docs/WALLETS.md) | `WALLETS=…` above | the DAO's wallets stay unpublished |
| His back-office addresses (public) | `OWNER_WALLETS=…` above | the back office stays closed |
| Android signing secrets and `ANDROID_CERT_SHA256` | GitHub secrets, `/etc/game/game.env` | no Play Store build |

Use Hostinger’s VPS terminal or SSH. Keep settings out of site code and shell history. Follow `deploy/HOSTINGER.md` in the game repository for permission checks, prices and rollback. Only approved questions and answers may enter Firebase. The book bucket and player database remain separate. Kids and teens get on-page answers with no chat transmission.

After approval and editing an env file use `systemctl restart game` (and `bash deploy/community-setup.sh` for the forum and wiki).
Private keys, the 24 words and their Shamir shares never go onto the VPS, into a repository or into a chat.

## 5. Done when

- `bash deploy/handover.sh check` shows every name ok.
- https://gameoflife.digital/api/chain answers, and each site in the table opens with a padlock.
- shop.malign.me and shop.malign.tech show the idea box, with no adult catalogue, prices or game links.
- On the kids’ and teens’ sites, both youth shops and the neutral entrance, `/catalogue.html` and `/catalogue.js` return 404. On the adult shop, `/ideas.html` returns 404.
- Verify a book from malign.me and its www address. Its path returns 404 on all other playground hosts.
- `systemctl status game caddy` is active; `game-deploy --status` names the live commit.

## 6. Rules the hosting never breaks

- Visitors stay anonymous: no access logs, no fingerprinting, profiles stay on the device (EU privacy).
- Kids' and teenagers' pages keep nothing and send nothing (their CSP has `connect-src 'none'`).
- The adults' game, the forum, the wiki and crypto are 18+ only. Never ask kids or teens for money.
- Secrets only in `/etc/game/game.env` and `/etc/game/community.env` (root only).
- The owner is R.P.T.P. His name is never written anywhere.
