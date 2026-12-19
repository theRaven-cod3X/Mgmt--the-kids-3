# The wiki's settings, in plain words

[Community operations](../COMMUNITY.md) · [Adult participation](../../GOVERNANCE.md) · [Project guide](../../docs/README.md)

`LocalSettings.template.php` in this folder is the wiki's whole configuration. `deploy/community-setup.sh` fills in
the secrets on the server and writes `/etc/wiki/LocalSettings.php`. Change the template here, then run the script
again. The guide for the whole community home is `deploy/COMMUNITY.md`.

MediaWiki is used exactly as its makers ship it, from the long-term-support line (1.43 now). Nothing in its code is
changed, so its security releases always apply. The settings below are all MediaWiki's own.

| What | Setting | Why |
| --- | --- | --- |
| Look | Vector 2022, the skin Wikipedia uses | Ships with MediaWiki, works on phones, uses the fonts already on the reader's device (no font is loaded from elsewhere) |
| Pip's paper | `Common.css` in this folder, copied with R.P.T.P's wolf to `/opt/wiki/look/` and loaded as the style module `ext.golLook` on every page | The wiki looks like the rest of Pip's pages: ink lines, sticker cards, the game's colours and fonts, the owner's green and wine buttons. Configuration only; `MediaWiki:Common.css` stays free for the administrators |
| Database | SQLite, one file in `/var/lib/wiki/data` | Light: no database server next to the game. Plenty for a community wiki |
| Reading | Anyone | The Charter is public |
| Writing | Only with an account | No anonymous edits, so no visitor's address is ever shown as an author |
| Accounts | Adults only: the sign-up form asks the visitor to type "I am 18 or older" (ConfirmEdit's QuestyCaptcha, which ships with MediaWiki). The notice above the form is the wiki page `MediaWiki:Signupstart` | The community is 18+ like the game |
| Uploads | Off | Text only: no pictures of people, nothing to moderate but words |
| Outside pictures, Wikimedia Commons | Off | The reader's browser talks only to this wiki |
| Pingback to mediawiki.org | Off | Nothing about the installation is sent anywhere |
| Addresses in "Recent changes" | Not stored | Less data about people |
| E-mail | Off, or on through the same SMTP account as the forum once it is in `/etc/game/community.env` | Password reset by e-mail needs it |
| Footer | "Report a problem" (the page `Wiki:Report`), "Forum", and R.P.T.P's sign with the wolf | EU Digital Services Act: a clear way to report illegal content |
| Licence of the text | Empty, for now | **Open item for the owner**: choose one (for example CC BY-SA 4.0, like Wikipedia) and set `$wgRightsText`, `$wgRightsUrl` |
| Logo | MediaWiki's default | **Open item**: the wolf from `brand/wolf/` could be copied onto the server and set with `$wgLogos` |

The Content-Security-Policy that Caddy sends for the wiki allows MediaWiki's own inline scripts and nothing from
other sites. If a page ever looks broken (no menus, no search suggestions), that header is the first thing to
look at, in `render_wiki_caddy` in `deploy/community-setup.sh`.
