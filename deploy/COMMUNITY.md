# The community home: a forum and a wiki, next to the game

This guide puts the game's community on the same Hostinger VPS as the game:

| Address | What | Software |
| --- | --- | --- |
| `https://forum.gameoflife.digital` | The forum: talk, proposals, polls, flags | **Discourse** |
| `https://wiki.gameoflife.digital` | The wiki: the Charter, and everything the community writes down | **MediaWiki**, the software Wikipedia runs on |

**Both are for adults only (18+).** Every site has a page called *Community* (the owner's wish, 15 Dec 2026). On the
garden (malign.me), the workshop (malign.tech), the shop (malign.shop) and the crossroads (malign.io), its doors open
only after a guardian's question, written in words (`community.js`); nothing else on those sites links here, and a test
(`test/community.test.js`) checks it. The adults' game links here on its own Community page and on *Pip's games*, for a
player who said they are an adult. Until the forum and wiki run, every Community page says *opening soon* (one switch
each: `COMMUNITY_OPEN` in `public/config.js`, `OPEN` in `community.js`).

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
3. **An e-mail sending account (SMTP).** Discourse cannot work without e-mail: every new account confirms its
   address, and passwords are reset by e-mail. Use an e-mail sending service; one based in the EU with a data
   processing agreement is simplest under the GDPR. Its dashboard gives you a server name, a port (use 587), a
   user name and a password. **You put these into the server yourself** (below). They never go into the
   repository, a chat or an e-mail.
4. **Your own e-mail address** for the forum's first administrator. It stays on the server.

## The one command

On the server, as root, in the copy of the repository you set the game up from:

```
cd /root/game-setup && git pull
FORUM="forum.gameoflife.digital" WIKI="wiki.gameoflife.digital" bash deploy/community-setup.sh
```

Read the script first (`less deploy/community-setup.sh`): it runs as root.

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

Eight steps, each with short lines under it, and at the end:

```
The community setup is done.
Wiki:   https://wiki.gameoflife.digital/wiki/Charter
Forum:  https://forum.gameoflife.digital
```

and a list of warnings, if there were any. Read them. A warning about swap is common: the script prints the
five commands that add 2 GB of swap; with Discourse on the server, do it.

If it stops, it says in which step and which command failed. Fix what it complains about and run it again: it is
safe to run twice.

## First steps as administrator

**Wiki.** Open `https://wiki.gameoflife.digital`, *Log in*, user `Admin`, password: `WIKI_ADMIN_PASSWORD` in
`/etc/game/community.env` (`grep WIKI_ADMIN /etc/game/community.env`). Save it in your password manager. Then look at:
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

The forum and the wiki are dressed like the rest of Pip's pages, as if a kid had drawn them: thick dark ink lines,
round "sticker" cards (a post is a speech bubble), the game's marble, sea and gold, and the same rounded fonts as
the game (Fredoka and Nunito when the reader's device has them, its own rounded or plain fonts otherwise; no font is
loaded from anywhere). Continue buttons are bold solid green with white words; cancel, delete and leave are wine
with a dark red border and white words, by day and by night (ai/RULES.md, "UI language"). Everything the keyboard
reaches gets a 3px ring; nothing moves, and Discourse's own motion stops for a reader who asked for less.

Both are **configuration only**: nothing in Discourse's or MediaWiki's code is changed. The script installs them
on every run, from the repository, without fetching anything:

- **Forum**: the theme *Pip's paper* in `deploy/forum-theme/` (`about.json` with two colour schemes, *Pip's day*
  and *Pip's night*; `common/common.scss`; `common/header.html` with Pip's strip; `common/footer.html` with the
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
30 days apart; Part I never). After such a vote the text changes in the repository, and then the wiki copy is
made again: `git pull` in `/root/game-setup`, then `bash deploy/community-setup.sh`. Never the other way round:
an edit on the wiki is overwritten by the next import.

By hand, if ever needed:

```
node scripts/charter-to-wiki.mjs --out /var/lib/wiki/charter-wiki.xml
chown wiki:wiki /var/lib/wiki/charter-wiki.xml
runuser -u wiki -- php /opt/wiki/current/maintenance/importDump.php /var/lib/wiki/charter-wiki.xml
runuser -u wiki -- php /opt/wiki/current/maintenance/rebuildrecentchanges.php
```

## One account

Players sign in to the game with Google, MetaMask, or a name and a password, and the forum and the wiki sign them in **through the game** (OpenID Connect). Nobody needs a second account, and neither site learns more than the player's public name and a number that means them to that site only (a different number on each, so the two cannot match their records). The address they get is not a real one (`…@users.gameoflife.digital`), because Discourse needs one.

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

The game's yes page (`sso.html`) has one box, off unless the player ticks it: *Show that I am a DAO member*. With it,
and while the account's wallet is in the DAO, the sign-in carries `groups: ["dao-member"]`; otherwise `groups` is empty,
so the forum and the wiki cannot tell a member who did not tick it from anyone else. The wallet's address is never sent.

- **Forum:** the script sets `openid connect groups claim` to `groups` and makes the group *DAO members*
  (`dao_members`, a flair and the title *DAO member*), linked to the sign-in's `dao-member` (Admin > Groups > DAO
  members > Membership > Automatic shows it). Nobody can ask to join it: it follows the sign-in.
- **Wiki:** `LocalSettings.php` maps the same group with PluggableAuth's group sync into the wiki's group `dao-member`,
  whose edits count as checked (`autopatrol`). Nothing more: one member, one say.

**Not yet seen working on a real forum or wiki.** After the first run, sign in once with the box ticked (with a
wallet that is in the DAO) and look at your forum profile and at the wiki's Special:ListUsers/dao-member. If the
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

## Erasing an account

When a player erases their game account, the game also anonymises their forum account (`server/forum-erase.js`):
it finds the account by the forum's own number for that player and runs Discourse's *anonymize* (the name becomes
`anonNNNN`, the profile is emptied, the network addresses are overwritten, the posts stay without a name). To switch
it on, in the forum: Admin > API keys > New key, for the user `system`, allowed to look users up and anonymise them.
Copy it once into `/etc/game/game.env` as `FORUM_ERASE_API_KEY=` (with `FORUM_URL=https://forum.gameoflife.digital`),
then `sudo systemctl restart game`. Try it with a test account first: its profile should read *anon…* afterwards.

Wiki edits stay under the player's public name, which says nothing about who they are (it is the leaderboard's
made-up name). If someone asks for it to be changed, an administrator renames the account (Special:RenameUser).

## Opening day, in order

1. A server with 4 GB of memory or more, with swap; DNS records for `forum` and `wiki` (above).
2. An SMTP account, with its data processing agreement signed, in `/etc/game/community.env`.
3. `FORUM=... WIKI=... bash deploy/community-setup.sh`, twice (the second time after the e-mail lines).
4. The wiki's PluggableAuth and OpenID Connect extensions (*One account*, above), then run the script once more.
5. Sign up on the forum with `FORUM_ADMIN_EMAIL`, then sign in once through the game, and make that account an
   administrator too. Then Admin > Settings > `enable local logins`: off, so every member comes through the game.
6. The forum's legal settings, the wiki's licence, `FORUM_ERASE_API_KEY` (above), Pip's other voice if wanted.
7. Look at a room, the DAO members' group, the wiki's Main Page and a *Players* page, by day and by night.
8. Then the switches: `COMMUNITY_OPEN = true` in `public/config.js`, `OPEN = true` in `crossroads/community.js`
   and `playground/community.js`.

## Pip's other voice

In the forum, ChatGPT speaks for Pip to give each new topic, and anyone who writes **@pip**, the view or the reason the discussion has not heard yet (docs/PIP.md). It is paid from Pip's $20 a month and checked twice before it is posted. To switch it on, in the forum's admin pages:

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
  Admin > Upgrade in the forum, or on the server `cd /var/discourse && git pull && ./launcher rebuild app`
  (the forum is away for about 10 minutes).

## Backups

- **The wiki**: every night `community-backup` copies its database to `/var/backups/community/` (14 days kept,
  like the game's). By hand: `community-backup`. What it did: `journalctl -u community-backup -n 20`.
- **The forum** backs itself up every day (database, settings and uploads) into
  `/var/discourse/shared/standalone/backups/default/`, the newest 7 kept. `community-backup` warns when the newest
  is older than two days. Admin > Backups in the forum shows them, can download one and can restore one.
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
- **The privacy notice must name a contact** (a person or an entity of your choice, not necessarily your own
  name). Open: the wiki's draft `Wiki:Privacy policy` and the forum's Legal settings say so until then.
- **What the forum keeps**: account names, e-mail addresses, posts, and the network address of each member
  (Discourse keeps it to fight spam). The forum's inner web server also writes an access log inside the
  container (`/var/discourse/shared/standalone/log/var-log/nginx/`). The privacy notice must say this.
  Caddy in front keeps no log.
- **The e-mail service** receives members' addresses: it is a processor. Sign its data processing agreement.
- **Adults only** is a self-declaration (a tick box on the forum, a typed sentence on the wiki), like the game's
  age question. Nothing about children is collected, because children are not asked in.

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
