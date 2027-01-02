# Hosting: the baseline

[Operator brief](BRIEF.md) · [Community](../sites/community.md) · [Review register](../analysis/DAO-REVIEW.md) · [Analysis index](../README.md)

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
| dao.gameoflife.digital | adults (18+) | Caddy redirects to gameoflife.digital/dao.html, preserving only `?slow=1` |
| seniors.gameoflife.digital | old name | forwards to gameoflife.digital |
| shop.gameoflife.digital | adults | the adult bookshop (`shop-adults/catalogue.html`) |
| forum.gameoflife.digital | adults | Discourse (Docker), sign-in through the game |
| wiki.gameoflife.digital | adults | MediaWiki, sign-in through the game |
| malign.io, www. | everyone: the crossroads | plain files (`crossroads/`) |
| malign.me, www. | kids under 13; `/makers/` is for every age | its front page (`playground/garden-moved.html`) carries kept worlds to the garden at malign.tech/garden/; books and talk corner; sends nothing; `/makers/` serves the muses from `crossroads/`, and malign.io's old muse addresses forward there |
| shop.malign.me | kids | the idea box only (`playground/ideas.html`), no link to adults |
| malign.tech, www. | teenagers 13 to 17; `/garden/` is for kids under 13, `/games/` for every age | plain files (`playground/teens.html`; `/garden/` serves `playground/kids.html`; `/games/` serves the full games from `crossroads/`, and malign.io forwards their old addresses there) |
| shop.malign.tech | teenagers | the idea box only (`playground/ideas.html`), no link to adults |
| malign.shop, www. | the shop's door | an entrance for each age, with adult destinations through Mars |
| kids. / teens. / adults. / seniors. on malign.io and malign.shop | short names | forward to that age's own site; the old `seniors.` names open the adults' sites; no kid's or teen's name ever forwards to the adults' site |
| passport. on the five domains | everyone | forwards to Pip’s passport, malign.me/makers/passport.html |
| raven. on the five domains | Public project maps, roadmap and author | Three static pages per host and nine shared assets, no proxy |
| crypto.gameoflife.digital | Adults, large-print edition of the map, roadmap and author | `raven/seniors/` and the same nine shared assets, no proxy |

## 2. DNS in Hostinger (assistant)

Use the authoritative DNS zone for each of the five domains. In hPanel, save the existing
records privately and compare each configured name with the VPS before changing anything.
Keep working records. Add missing, approved A records and only use AAAA with verified IPv6.
Do not change nameservers, unrelated aliases or mail records to add a site.

Check `dao` in the `gameoflife.digital` zone separately. This adult-only shortcut uses the
[canonical game page](../../deploy/HOSTINGER.md#adult-dao-shortcut). The game handles sign-in.

For Pip’s passport, check `passport` in each of the five zones. These names only forward.

For the public map, check `raven` in each of `malign.io`, `malign.me`, `malign.tech`,
`malign.shop` and `gameoflife.digital`. Check `crypto` in `gameoflife.digital` for the
large-print map. Keep the old `seniors` shortcuts in place. Follow the
[Raven activation guide](../../deploy/HOSTINGER.md#raven-project-map-and-author).
Caddy issues individual certificates. No DNS API credential is needed.


## 3. The server (assistant)

**Before every setup or rerun**, follow [Verified setup](../../deploy/HOSTINGER.md#verified-setup)
from a trusted copy. The administrator provisions `/etc/game/allowed_signers` and `/etc/game/dao_approvers`
privately (root-owned, mode 0600), and supplies the full reviewed commit ID independently.
Use a fresh root-owned clone under `/root`. Verify the pinned commit with `git verify-commit` against
the trusted SSH signers **before checkout or running any repository file**. Stop on any mismatch,
unverified signature or change to the checked-out files.

In the verified checkout on the VPS, first inspect the plan as root.

```
bash deploy/handover.sh names    # 31 configured hostnames, offline
bash deploy/handover.sh dao      # print only the adult DAO shortcut
bash deploy/handover.sh raven    # print only the six public Raven site blocks
bash deploy/handover.sh check    # server, memory and configured DNS names
bash deploy/handover.sh plan     # every step as a dry run
```

`check` compares configured DNS names with the kernel's local IPv4 route or a local interface address.
With NAT, multiple addresses or no local IPv4, verify records manually against the public address in hPanel.
The script makes no request to a public IP lookup service.

Verify the approved private EU book restore and published files under `/var/lib/game-library/published/books/`,
backups, SSH key access and signed DAO approval for the exact release before applying changes.
If hPanel's VPS firewall is on, allow TCP 22, 80, 443 and UDP 443 there first.
Once the plan and production switch are approved, run `HARDEN_SSH=0 AUTO_DEPLOY=0 bash deploy/handover.sh go`
in the verified checkout to preserve SSH and keep automatic deployment paused. This command can switch the
live release. Follow [history recovery](../../deploy/HOSTINGER.md#recovery-after-a-history-rewrite) on divergence.
This runs `deploy/setup.py` with `deploy/hosting.json` for the game, Pip sites and age subdomains,
forum, wiki, firewall, security updates, backups and deployment timer.

For the optional DAO public manifest, set `WALLETS=/root/wallets-public.json` for both `plan` and `go`.
For back-office access, the administrator privately creates `/etc/game/owner-wallets`, a root-owned
regular file with mode 0600 and no links. Use one line of comma-separated public `0x…` or `cosmos1…`
addresses for dedicated, never funded signing keys. Keep addresses out of chat, shell history,
environment variables, command arguments and setup JSON. Append `--install-owner-wallets` to both
`plan` and the approved `go` only when intentionally replacing the back-office list. Omitting the flag
leaves existing access unchanged. See [wallet privacy](../../docs/WALLETS.md#privacy).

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
| Back-office signing addresses | Private file and opt-in flag above | Closed on fresh installs |
| Android signing secrets and `ANDROID_CERT_SHA256` | GitHub secrets, `/etc/game/game.env` | no Play Store build |

Use Hostinger’s VPS terminal or SSH. Keep settings out of site code and shell history. Follow `deploy/HOSTINGER.md` in the game repository for permission checks, prices and rollback. Only approved questions and answers may enter Firebase. The book bucket and player database remain separate. Kids and teens get on-page answers with no chat transmission.

After approval and editing an env file use `systemctl restart game` (and `bash deploy/community-setup.sh` for the forum and wiki).
Private keys, the 24 words and their Shamir shares never go onto the VPS, into a repository or into a chat.

## 5. Done when

- `bash deploy/handover.sh check` shows every name ok, or the administrator verified any flagged DNS records in hPanel.
- https://gameoflife.digital/api/chain answers, and each site in the table opens with a padlock.
- The DAO shortcut returns 302 to the adult page. `/?slow=1&unused=1` keeps only `?slow=1`. The final page opens with HTTP 200.
- On the kids’ and teens’ sites and both youth shops, `/dao.html`, `/project-guides.html` and `/project-guides.js` return 404.
- shop.malign.me and shop.malign.tech show the idea box, with no adult catalogue, prices or game links.
- After approval and activation, `node scripts/check-raven.mjs --live` matches all 72 public files across six editions. Keep the private vault offline.
- On the kids’ and teens’ sites, both youth shops and the neutral entrance, `/catalogue.html` and `/catalogue.js` return 404. On the adult shop, `/ideas.html` returns 404.
- Verify a book from malign.me and its www address. Its path returns 404 on all other playground hosts.
- `systemctl status game caddy` is active; `game-deploy --status` names the live commit.

## 6. Rules the hosting never breaks

- Visitors stay anonymous: no access logs, no fingerprinting, profiles stay on the device (EU privacy).
- Kids' and teenagers' pages keep nothing and send nothing (their CSP has `connect-src 'none'`).
- The adults' game, the forum, the wiki and crypto are 18+ only. Never ask kids or teens for money.
- Secrets only in `/etc/game/game.env` and `/etc/game/community.env` (root only).
- The project signature is R.P.T.P. Keep personal identities private.
