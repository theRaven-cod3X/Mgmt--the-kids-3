# The community home: a forum and a wiki, next to the game

## Before anyone follows a live link

Keep public previews available separately from the adult forum and guide. An age shortcut chooses a presentation. It provides no authorization. Test the youth garden and workshop as direct paths and from the shop, a new tab, history and refresh. Each stays local, including its prepared questions. Keep uploads disabled. Check adult account erasure, session expiry, moderation, retention and restore before opening either service.

[Public participation](../GOVERNANCE.md) · [DAO roles](../docs/DAO.md) · [Wiki configuration](wiki/SETTINGS.md) · [Privacy checks](../docs/IDENTITY.md) · [Return to project guide](../docs/README.md)

This guide puts the game's community on the same Hostinger VPS as the game:

| Address | What | Software |
| --- | --- | --- |
| `https://forum.gameoflife.digital` | The forum: talk, proposals, polls, flags | **Discourse** |
| `https://wiki.gameoflife.digital` | The wiki: the Charter, and everything the community writes down | **MediaWiki**, the software Wikipedia runs on |

**The live forum and wiki are for adults aged 18 and over.** The garden, workshop and youth idea boxes use local questions and drawings only. No multiplication question, URL fragment or display preference authorizes entry. The shared community module can offer adult shortcuts only on the two crossroads hosts. The shortcuts return to an explicit choice on Mars. The adult services and back end must enforce their own eligibility and authorization requirements.

While the services are unavailable, leave both switches closed. Verify the [preview paths](https://github.com/theRaven-cod3X/The-forum) and [operating checklist](wiki/SETTINGS.md) independently.

Both programs are open source and are used **exactly as their makers ship them**: no fork, no change to their
code. So every security update they publish applies here as it is. The script only installs and configures them.

> **Read this first.** Nothing in this guide has been run on a real server yet. What was checked, on a computer
> that stands in for the server: the script's syntax, the pieces it writes (the Caddy blocks, the forum's
> `app.yml`, the wiki's `LocalSettings.php`, which PHP itself checked), and the Charter's conversion for the wiki.
> What was **not** run: installing Docker and Discourse, MediaWiki's installer, PHP-FPM, Caddy reloading with
> the new blocks, the backups. So your first run is the real test. Go step by step, compare with "What you
> should see", and stop when something looks different.

## What you provide

1. **Enough memory.** Discourse needs about 2 GB of its own, next to the game and the wiki. The script stops
   on a server with less than about 4 GB (8 GB is comfortable). Look at your plan in the Hostinger dashboard.
   The wiki alone is light: you can set it up first and the forum later (`FORUM=off`).
2. **Two DNS records**, where you manage the domain, both pointing at the same server as the game
   (`YOUR_SERVER_IP` in `deploy/HOSTINGER.md`, step 2):

   | Type | Name | Points to |
   | --- | --- | --- |
   | A | `forum` | `YOUR_SERVER_IP` |
   | A | `wiki` | `YOUR_SERVER_IP` |

   If the server has an IPv6 address, add two AAAA records the same way.
3. **A project SMTP account** for staff confirmations and resets. Use an EU provider with a processing
   agreement and short log retention. Enter the server, port, user and password privately on the VPS.
4. **A role mailbox on the project domain** for `FORUM_ADMIN_EMAIL`. Avoid personal forwarding. The
   address can appear in messages, SMTP logs, Discourse, container settings and backups. Access the
   admin account over a trusted private connection. Staff actions can record IP addresses in `user_histories`.

## The one command

Before running any repository code as root, follow [Verified setup](HOSTINGER.md#verified-setup)
for the approved revision. The verified revision must match the game release in `/opt/game/current`.
Rehearse on an isolated host. Keep forum traffic blocked upstream during
setup or upgrade until the checks below pass. An existing Caddy route may remain open even if setup stops.
Read `deploy/community-setup.sh` in the verified checkout on the VPS. Run it there as root.

```
FORUM="forum.gameoflife.digital" WIKI="wiki.gameoflife.digital" bash deploy/community-setup.sh
```

The first run sets up the wiki and makes `/etc/game/community.env` with the e-mail lines empty, then tells you
the forum is waiting for e-mail. Fill them in:

```
nano /etc/game/community.env
```

`FORUM_ADMIN_EMAIL`, `SMTP_ADDRESS`, `SMTP_PORT`, `SMTP_USER_NAME`, `SMTP_PASSWORD` (and `SMTP_FROM` if the
sender should be another address). Every line is explained in `deploy/community.env.example`. Save
(Ctrl+O, Enter, Ctrl+X), then run the same command again (the names are remembered, so this is enough):

```
bash deploy/community-setup.sh
```

The forum's first build takes **10 to 20 minutes**. Leave the window open.

### What you should see

Nine steps, each with short lines under it, and at the end:

```
The community setup is done.
Wiki:   https://wiki.gameoflife.digital/wiki/Charter
Forum:  https://forum.gameoflife.digital
```

and a list of warnings, if there were any. Read them. A warning about swap is common: the script prints the
five commands that add 2 GB of swap; with Discourse on the server, do it.

If setup stops, use the step and line number to investigate privately. Keep build and Rails output private.
Verify the checkout again before retrying.

## First steps as administrator

**Wiki.** Open `https://wiki.gameoflife.digital`, *Log in*, user `Admin`, password: `WIKI_ADMIN_PASSWORD` in
`/etc/game/community.env` (use a private editor). Save it in your password manager. Then look at:
- `Charter`: the index, and one page per Part (*The Charter on the wiki*, below).
- `MediaWiki:Signupstart`: the adults-only notice above the sign-up form. Edit it as you like.
- `Wiki:Report` and `Wiki:Privacy policy`: how to report a problem, and a draft privacy notice. Both need the
  contact (open item, below).

**Forum.** Open `https://forum.gameoflife.digital`, *Sign Up* with exactly the address in `FORUM_ADMIN_EMAIL`, and
confirm it from the e-mail. That account is the administrator. Then:
- The setup wizard: the forum's name and description, the language. Leave it **public** (anyone reads, members write).
- Turn on two-step login for yourself (Preferences > Security): the script makes it compulsory for staff.
- Admin > Customize > User fields: *I am 18 or older* is there, required for everyone. Leave it.
- Admin > Settings > Legal: the company name and the place for disputes, which Discourse puts in its own Terms
  and Privacy pages. **Open item**: who is named there.
- Make the first categories, for example *Charter*, *Proposals*, *Ideas*, *Help*. Link the wiki's Charter in the
  *Charter* category's description.

The settings the script applies to the forum (Admin > Settings shows each with a log entry): HTTPS only; no real
names asked (pseudonyms, as the Charter allows); no Gravatar and no outside avatar service; no Google Analytics,
no tag manager, no anonymous statistics sent to Discourse; search queries not logged; two-step login for staff;
a backup every day, 7 kept. Discourse serves its own fonts from the forum itself: none come from Google.

## How it looks

The forum and the wiki stand in Pip's lands, like the rest of Pip's pages: the forum in the village, the wiki in the
library. Each land is drawn in squares of the Game of Life under the title, corners are cut from the same squares,
dotted lines divide the lists instead of boxes, and gold marks where you are. Titles are in Berkshire Swash, whose
letters travel inside the stylesheets; other words use Nunito when the reader's device has it. Nothing is loaded from
another site. Continue buttons are bold solid green with white words; cancel, delete and leave are wine with a dark
red border and white words, by day and by night (ai/RULES.md, "UI language"). Everything the keyboard reaches gets a
3px ring; nothing moves, and Discourse's own motion stops for a reader who asked for less. The lands, their colours
and the title's letters are written into both looks by `node scripts/lands.mjs`.

Both are **configuration only**: nothing in Discourse's or MediaWiki's code is changed. The script installs them
on every run, from the repository, without fetching anything:

- **Forum**: the theme *Pip's paper* in `deploy/forum-theme/` (`about.json` with two colour schemes, *Pip's day*
  and *Pip's night*; `common/color_definitions.scss` with the village of each scheme; `common/common.scss`;
  `common/header.html` with the title and the land; `common/footer.html` with the
  link to the wiki's Charter and R.P.T.P's wolf, drawn in from `public/wolf.svg`). The script copies them into
  `/var/discourse/shared/standalone/forum-theme/` and runs `rails runner` inside the container: it makes or
  updates the theme and its colour schemes and makes it the default. Admin > Customize > Themes shows it. To
  change the look, change these files and run the script again (a change made in the admin page is overwritten).
  If the automatic install fails, the script says so; the same files can be installed by hand there
  (*Install* > *From your device*, as a .zip of `deploy/forum-theme/`, the wolf then missing from the footer).
- **Wiki**: `deploy/wiki/Common.css`, copied with the wolf to `/opt/wiki/look/` and loaded by `LocalSettings.php`
  as a style module on every page (the log-in pages too, where the page `MediaWiki:Common.css` is not used). The
  wolf goes into the CSS itself as a `data:` picture, which the wiki's Content-Security-Policy allows. The page
  `MediaWiki:Common.css` stays free for the wiki's administrators. The night colours apply only if the wiki's
  night mode is switched on (Vector's own setting; it is off by default).

**Not yet seen on a real forum or wiki.** The look was checked on sample pages that imitate the two programs'
markup. After the first run, open both by day and by night, and look at a topic, the composer, the sign-up form
and a wiki page with a table. If something looks wrong, the class names in Discourse or Vector may have changed:
fix the selector in the theme files, then run the script again.

## The Charter on the wiki

`docs/CHARTER.md` in the repository is the source. `scripts/charter-to-wiki.mjs` turns it into a MediaWiki
import file: an index page `Charter` (the opening, the Preamble, the list of Parts, where the ideas come from)
and one page per Part (`Charter/Part I` to `Charter/Part XIV`), with headings, lists, bold and italic, the tables
and links, and every "Part XII" in the text as a link to that page.

The setup script does this by itself on every run: when the Charter changed, it imports the new text and
protects the pages (only wiki administrators can edit them). On the wiki, each page says that it is a copy.

**How the Charter changes:** only by its own rules (Part XIII: two thirds of the Assembly, in two votes at least
30 days apart; Part I never). After a vote, verify the approved commit as above and run
`bash deploy/community-setup.sh` in that checkout. The next import replaces any wiki edits.

By hand, if ever needed:

```
node scripts/charter-to-wiki.mjs --out /var/lib/wiki/charter-wiki.xml
chown wiki:wiki /var/lib/wiki/charter-wiki.xml
runuser -u wiki -- php /opt/wiki/current/maintenance/importDump.php /var/lib/wiki/charter-wiki.xml
runuser -u wiki -- php /opt/wiki/current/maintenance/rebuildrecentchanges.php
```

## One account

Adults can sign in to the forum and wiki **through the game** using OpenID Connect. Each site receives its
own alias in `name` and `preferred_username`, a pairwise identifier (`sub`) and a unique placeholder address
(`…@users.gameoflife.digital`). The game checks the requesting site and shows the alias after the player's PIN.
Only the final confirmation issues a code. The game keeps leaderboard names and numbers out of these claims.

Keep the existing client IDs, issuer and account secret. The alias change preserves account links, the
placeholder address and the lookup for forum erasure. Some sites retain the username chosen at registration.
Check both a new and a returning test account on each site. If an old shared name remains, arrange a local
rename with the player. Past public posts and edit histories may retain the earlier name.

What the script does by itself (it needs the game set up on the same server, with `/etc/game/game.env`; `GAME=` names it, `gameoflife.digital` by default):

1. Makes two secrets in `community.env` (`OIDC_FORUM_SECRET`, `OIDC_WIKI_SECRET`) and the game's signing key `/etc/game/oidc-key.pem` (readable by root and the game only).
2. Writes `OIDC_KEY_FILE`, `OIDC_ISSUER` and `OIDC_CLIENTS` into the game's settings and restarts the game.
3. **The forum:** switches on Discourse's own OpenID Connect (it comes with Discourse) with the game as the provider, PKCE included. The forum's login page then shows a button for it.
4. **The wiki:** writes the settings for PluggableAuth and OpenID Connect into `LocalSettings.php`. They take effect only once both extensions are in the wiki's `extensions/` folder, which you add once, by hand, because the OpenID Connect extension needs Composer:

```bash
cd /opt/wiki/current/extensions          # the running release (see "Where things are")
# Download the REL1_43 snapshots of PluggableAuth and OpenIDConnect from https://www.mediawiki.org/wiki/Special:ExtensionDistributor
sudo tar -xzf ~/PluggableAuth-REL1_43-*.tar.gz && sudo tar -xzf ~/OpenIDConnect-REL1_43-*.tar.gz
cd OpenIDConnect && sudo apt-get install -y composer && sudo composer install --no-dev
sudo runuser -u wiki -- php ../../maintenance/run.php update --quick
```

Until then the wiki keeps its own accounts. The wiki's administrator keeps a way in with its own password either way; new accounts then come only through the game.

## DAO members

After the PIN, `sso.html` offers *Show that I am a DAO member on this site*. The box starts off for every
sign-in and resets on player change. Only the requesting site can receive `groups: ["dao-member"]`, and
only when the player checks the box and their linked wallet is in the DAO. Otherwise `groups` is empty.
The game sends no wallet details. Each site updates its group on its own sign-in schedule.

- **Forum:** the script sets `openid connect groups claim` to `groups` and makes the group *DAO members*
  (`dao_members`, a flair and the title *DAO member*), linked to the sign-in's `dao-member` (Admin > Groups > DAO
  members > Membership > Automatic shows it). Nobody can ask to join it: it follows the sign-in.
- **Wiki:** `LocalSettings.php` maps the same group with PluggableAuth's group sync into the wiki's group `dao-member`,
  whose edits count as checked (`autopatrol`). Nothing more: one member, one say.

**Group sync still needs verification on a real forum and wiki.** With a test account in the DAO, tick the
box on the forum only. Check the forum profile and the wiki's Special:ListUsers/dao-member. Repeat with the
choices reversed. Confirm that each site changes only on its own sign-in and clears the earlier badge. If the
forum does not show the group, link it by hand in the group's Membership page; if the wiki does not, look at the
PluggableAuth and OpenID Connect versions' notes on group sync, then fix `LocalSettings.template.php`.

## The rooms

`scripts/forum-rooms.mjs` (run by the script on every run, through `rails runner`) makes what is missing: a room for
each of the Senate's 27 seats (`public/governance.js`, `public/rooms.js`; address `/c/room-<seat>`), and *Charter*,
*Proposals*, *Ideas* and *Help*. When it makes a seat's room it posts Pip's question and Beep's other side as its first
topic, marked as written by AI, from the forum's system user. A room that is already there is left alone, so
renaming or moving rooms in the admin pages is safe; Pip never posts twice.

## The guide on the wiki

`scripts/guide-to-wiki.mjs` turns the guide's article (`public/wiki.html`, the demo the project's sources keep up to
date) into wiki pages: *Main Page*, one page per section (*Guide/The game*, *Guide/The dukát*, ...) and *Forum rooms*.
Like the Charter, they are imported when the text changed and protected: change `public/wiki.html` (or what
`scripts/community-demo.mjs` reads), then run the script again.

The members' pages, *Players* and a few below it (*Tips for prophecies*, *Patterns we found*, *Translations*,
*Questions*), are written once, only when missing, and never protected: they belong to the people who write them.

### Editable project library

The protected Main Page links to **Project**. The first wiki setup creates the index
and 18 editable articles in four topics. Signed-in adults can edit these pages
without a DAO badge. Wiki edits remain in MediaWiki history. Each article links
to the current GitHub README and to a separate GitHub edit proposal. There is
no write-through between services.

Run `node scripts/guide-to-wiki.mjs --open-out DIRECTORY` in a reviewed release
to inspect the titles and numbered article bodies offline. Only missing pages are
seeded. MediaWiki 1.43 also checks `--createonly` when writing. Keep the existing
guide and Charter protections. Verify the library with a signed-in test reader and
check that a second run preserves an edited paragraph before opening either service.

The explicit reading list lives in `public/project-articles.js`. It includes the
game’s public READMEs and a reviewed, offline copy of The-forum’s public README.
To update the latter, compare its public main revision, replace
`scripts/wiki-sources/forum.txt` and review the pinned revision and digest in
`scripts/project-to-wiki.mjs` together. Existing articles are reconciled manually
using page history and the source link. Never import a private repository or
a working directory by discovery. Images become captions and contact details are
omitted. Unrecognised Markdown may remain plain text.

## Erasing an account

When a player erases their game account, the game also anonymises their forum account (`server/forum-erase.js`):
it finds the account by the forum's own number for that player and runs Discourse's *anonymize* (the name becomes
`anonNNNN`, the profile is emptied, the network addresses are overwritten, the posts stay without a name). To switch
it on, in the forum: Admin > API keys > New key, for the user `system`, allowed to look users up and anonymise them.
Copy it once into `/etc/game/game.env` as `FORUM_ERASE_API_KEY=` (with `FORUM_URL=https://forum.gameoflife.digital`),
then `sudo systemctl restart game`. Try it with a test account first: its profile should read *anon…* afterwards.

Wiki edits stay under the wiki username. If someone asks for it to be changed, an administrator renames
the account (Special:RenameUser).

## Opening day, in order

1. A server with 4 GB of memory or more, with swap; DNS records for `forum` and `wiki` (above).
2. An SMTP account, with its data processing agreement signed, in `/etc/game/community.env`.
3. `FORUM=... WIKI=... bash deploy/community-setup.sh`, twice (the second time after the e-mail lines).
4. The wiki's PluggableAuth and OpenID Connect extensions (*One account*, above), then run the script once more.
5. Sign up on the forum with `FORUM_ADMIN_EMAIL`, then sign in once through the game, and make that account an
   administrator too. Then Admin > Settings > `enable local logins`: off, so every member comes through the game.
6. The forum's legal settings, the wiki's licence, `FORUM_ERASE_API_KEY` (above), Pip's other voice if wanted.
7. Look at a room, the DAO members' group, the wiki's Main Page and a *Players* page, by day and by night.
8. Complete the [forum privacy checks](#forum-address-retention) and verify the first cleanup before opening traffic.
9. Include any change to `COMMUNITY_OPEN` or the two identical `OPEN` files in the exact release under review. Keep both switches false until independent readiness, domain isolation, signature and approval checks pass. Never mount the guardian control on youth pages. Test both direct and redirected paths on the adult and larger adult views.

## Pip's other voice

In the forum, ChatGPT speaks for Pip to give each new topic, and anyone who writes **@pip**, the view or the reason the discussion has not heard yet (docs/PIP.md). The forum shares [Pip’s monthly voice limit](PIP.md#bound-spending-and-verify) of at most USD 20. Each reply is checked twice before publication. To switch it on, in the forum's admin pages:

1. **Users:** make the user `pip` (a plain user; tick that it is a bot if Discourse offers it).
2. **API keys:** a new key for the user `pip`, scope *write* on posts. Copy it once.
3. **Webhooks:** a new webhook to `https://gameoflife.digital/api/community/hook`, content type JSON, for **post events**, with a secret of at least 32 characters (`openssl rand -hex 32`).
4. In `/etc/game/game.env`: `COMMUNITY_HOOK_SECRET` (the same secret), `FORUM_URL=https://forum.gameoflife.digital`, `FORUM_API_KEY` (the key), and if Pip should speak only in some categories, `FORUM_OTHER_VOICE_CATEGORIES` (their numbers). Then `sudo systemctl restart game`.

## Updates

- **The system, PHP and Docker** update by themselves every day (the automatic updates `vps-setup.sh` switched on).
- **MediaWiki**: run `bash deploy/community-setup.sh` again. It installs the newest release of the 1.43 line
  (long-term support, security fixes until about December 2027), checks the release team's signature, saves a
  copy of the wiki first, and updates the database. Look at mediawiki.org/wiki/Version_lifecycle once in a while;
  before 1.43 ends, run it with `MW_BRANCH=` the next long-term line. Subscribe to the mediawiki-announce list to
  hear of security releases.
- **Discourse** publishes security fixes often. Once a month, or when its admin page says an update is there:
  review upstream launcher changes, verify the game checkout again and run
  `REBUILD=1 bash deploy/community-setup.sh`. Plan for 10 to 20 minutes of downtime.
  Repeat the privacy checks after every rebuild and before sending traffic to the new container.

## Forum address retention

Discourse sees the client address from Caddy for abuse prevention. The setup checks the output of
`nginx -T` inside the container without printing it. The forum server must disable access logging
and discard error output with `error_log /dev/null crit;`. This limits diagnostics. Monitor health
separately. Never paste a configuration dump, logs or database rows into a ticket or chat.

The daily `community-forum-privacy.timer` starts a Rails job at 02:15 UTC. It clears six nullable
address fields in batches of at most 250 rows, keeping the accounts, sessions, posts and actions.
Each field qualifies after 24 hours by the clock below, so normal removal takes up to 48 hours.
Downtime or failed checks can extend this. An active account can retain its current address for
longer. Activity and rotation times are proxies because the fields lack separate capture dates.

| Address field | Clock |
| --- | --- |
| `users.registration_ip_address` | Registration |
| `users.ip_address` | Last seen, falling back to registration |
| `user_auth_tokens.client_ip` | Token rotation |
| `user_auth_token_logs.client_ip`, `user_histories.ip_address`, `topic_link_clicks.ip_address` | Record creation |

The job checks settings and target columns before any update. `keep_old_ip_address_count` must be
zero. Existing `user_ip_address_histories` records, missing dates on populated fields or unexpected
target types stop the job for private review. Do not remove constraints, guess dates or clear whole tables.
Review security blocklists, free text, plugins, Rails and container logs, Redis, SMTP and any older
nginx files separately. They are outside this job. Assign restricted access and documented expiry
to each before launch. The script does not erase historical files.

The reviewed sources were [Discourse models](https://github.com/discourse/discourse/tree/7708530766115e1afb50a5c2ec6305d0c8b4b481/app/models)
and the [Docker template](https://github.com/discourse/discourse_docker/blob/344398905fb87b34a48935453ffb2e681fa35d18/templates/web.template.yml).
Verify the installed version, including any extra tables, before enabling this single-site configuration.
Setup runs a read-only preflight and then enables the timer. A missed run can start immediately.
After approval, verify the first sweep before opening the forum. Repeat after any restore or upgrade.

```sh
systemctl is-active community-forum-privacy.timer
systemctl start community-forum-privacy.service
systemctl show community-forum-privacy.service -p Result -p ExecMainStatus -p ExecMainExitTimestamp
```

Check daily for a recent successful run with exit status zero. On failure keep traffic blocked, inspect
the settings and schema privately, resolve the cause and rerun. Stopping public access leaves stored data
subject to retention. Keep the timer while the database is in use. Disable it before replacing the
container with another service (`systemctl disable --now community-forum-privacy.timer`).

## Backups

- **The wiki**: every night `community-backup` copies its database to `/var/backups/community/` (14 days kept,
  like the game's). By hand: `community-backup`. What it did: `journalctl -u community-backup -n 20`.
- **The forum** backs itself up every day (database, settings and uploads) into
  `/var/discourse/shared/standalone/backups/default/`, the newest 7 kept. `community-backup` warns when the newest
  is older than two days. These are seven successful backups. Failed rotations can leave older copies.
  Backups can include addresses and staff records. The cleanup job does not rewrite them. Encrypt copies,
  restrict access, check expiry daily and set a separate expiry for snapshots and exports. Before reopening
  a restored forum, reapply outstanding erasures, repeat the checks above and verify the sweep.
- **Off the server**, as for the game (deploy/HOSTINGER.md, Part 4): a Hostinger snapshot, and from time to time
  a copy on your computer:
  `scp -r root@YOUR_SERVER_IP:/var/backups/community .` and
  `scp -r root@YOUR_SERVER_IP:/var/discourse/shared/standalone/backups/default .`
- **`/etc/game/community.env`** into your password manager, once.

Putting the wiki back: `systemctl stop php*-fpm`, then
`gunzip -c /var/backups/community/wiki-DAY.sqlite.gz > /var/lib/wiki/data/wiki.sqlite && chown wiki:wiki /var/lib/wiki/data/wiki.sqlite`,
then `systemctl start php*-fpm`.

## Costs and risks

- **Money**: the software is free. The costs are a server with enough memory and the e-mail service (small
  services have free tiers; check its limits).
- **Memory** is the big one. Discourse wants about 2 GB; with the game and the wiki, a 4 GB server is tight and
  needs swap. If the server gets slow: `free -h`, and think about a bigger plan before anything else.
- **Disk**: Discourse's image, database and backups need about 12 GB. `df -h /`.
- **E-mail** that does not arrive is the most common Discourse problem. The service's dashboard shows what it sent.
  It must allow the sender address (`SMTP_FROM`); most ask you to add DNS records (SPF, DKIM) for the domain.
- **Special characters in the SMTP password**: if the forum cannot send mail, try a password without quotes or `$`.
- **Moderation is work.** Discourse lets members flag posts; someone has to look at the flags. On the wiki, only
  members edit; watch *Recent changes*.
- **Docker and the firewall**: Docker can open ports past the firewall. The forum's container is bound to
  `127.0.0.1:8090` only, so it is reachable only through Caddy.

## The law: open items for the owner

- **Notice and action (EU Digital Services Act).** The forum: every post has a flag button, and flags reach the
  moderators. The wiki: the page `Wiki:Report`, linked at the bottom of every page. Both must lead to a real
  contact and a real decision with reasons.
- **Privacy contact.** Confirm the controller, required legal details and monitored project mailbox with
  counsel before publishing the wiki privacy policy and forum legal settings.
- **Forum privacy notice.** Describe account names, posts, sign-in data, the address clocks above,
  backups and any exceptional retention. Verify Caddy, the container and all upstream providers separately.
- **The e-mail service** processes recipient addresses. With game sign-in, members use synthetic
  addresses and forum mail is restricted to staff. Verify those settings and agree retention with the provider.
- **Adults only** relies on self-declaration. Public pages can still receive requests from younger visitors.
  Document reporting, restriction and erasure procedures before launch.

## Turning one off, or removing it

- Stop serving one (nothing is deleted): `FORUM=off bash deploy/community-setup.sh` (or `WIKI=off`).
- Remove the forum completely: `cd /var/discourse && ./launcher destroy app`, then delete `/var/discourse`
  (its backups are in there: copy them first).
- Remove the wiki completely: `rm -rf /opt/wiki /var/lib/wiki /etc/wiki /etc/php/*/fpm/pool.d/wiki.conf`, then
  `systemctl restart php*-fpm`.

## Where things are

| Path | What |
| --- | --- |
| `/etc/game/community.env` | e-mail settings and the wiki's secrets (root only) |
| `/etc/game/community.conf` | the names, remembered |
| `/etc/caddy/community.d/community.caddy` | the two Caddy blocks, read by `/etc/caddy/Caddyfile` |
| `/var/discourse/` | Discourse's official launcher; `containers/app.yml` is the forum's configuration (root only) |
| `/opt/wiki/current` | MediaWiki's code (the version that is live) |
| `/etc/wiki/LocalSettings.php` | the wiki's settings, made from `deploy/wiki/LocalSettings.template.php` |
| `/var/lib/wiki/data/` | the wiki's database |
| `/opt/wiki/look/` | the wiki's look (`Common.css`) and R.P.T.P's wolf, copied from the repository |
| `/var/discourse/shared/standalone/forum-theme/` | the forum's theme, copied from `deploy/forum-theme/` |
| `/var/backups/community/` | the wiki's nightly copies |
