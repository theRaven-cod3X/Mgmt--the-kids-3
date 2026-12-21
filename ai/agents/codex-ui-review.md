# Navigation and privacy reviews

## 21 December 2026 · Adult wallet entry after six local UI patches on 3154af8

Locations refer to the reviewed local copy before this follow-up.

| Severity | Location at review | Reproduction and finding | Local correction |
| --- | --- | --- | --- |
| Medium | public/app.js 459–463, 1799, 2410 and 4015–4022 | At 390 px, open Cosmos wallet or choose Take the quiz from Games. The prompt can be under Start playing. Tab from Games reaches the account summary. | Show the current question and progress on shortcut entry. Keep native summary focus when the open card fits. Preserve a regular visit from the top. |
| Medium | public/app.js 2359–2376 and public/styles.css 1379–1392 | Choose Not sure near the lower edge. The explanation appears below the panel. At larger sizes an extra row can separate the button and explanation. | Keep the help with its button. Use a single row where it fits and a full column in narrow space. Tie the progress and help to their controls. |
| Medium | public/app.js 2344–2352 and 2394–2396 | Leave the address field empty. At the bottom of the view submit the form. The warning can be hidden behind the controls and stays after typing. | Show the warning beside the field. Return focus, associate it with the error and clear the error on input. Keep the public address left to right in either page direction. |
| Low | public/styles.css 1993 | At 1440 px the general 38rem limit overrides the desktop wallet layout. The final letter of account wraps onto a third line. | Restore the existing wallet limit at the desktop breakpoint. Leave the other setup screens and control bar alone. |
| Medium | public/styles.css 1389–1392 and 1977 | With large text at 320 px a vertical stack can show Yes while No is still under the play controls. | Show the choices on the same row at supported widths. Keep their order, wrap the middle label and retain a column for very narrow containers. |

## 21 December 2026 · DAO guide after the five local UI patches on 3154af8

Locations refer to the reviewed local copy before this follow-up.

| Severity | Location at review | Reproduction and finding | Local correction |
| --- | --- | --- | --- |
| Medium | public/dao.js 53–63 and 166–167 | At 390 px, choose Treasury while already on Treasury. The page jumps down 281 px in Chromium. Tab goes to the supply question. On Membership it goes to the wallet. | When a navigation link repeats the current fragment, close the menu and focus the heading at the top. Leave modified clicks and seat controls alone. |
| Medium | public/dao.js 53–60, public/dao.css 270–287 | Focus a link in the sidebar and resize from 1025 to 1024 px, or expand the screen with focus on Sections. Focus drops to the document. | Move focus between the visible menu button and current section only when the focused control disappears. |
| Medium | public/pilot.js 63–67 and 99–103, public/pilot.css 51–53 | In larger text at 320 px, the selected grant type and delivery stage lose their last words. | Keep the native picker and its label. Wrap the visible selection once and hide that extra text from assistive technology. |
| Low | public/dao.css 153–154 and 222 | At standard size the desktop navigation links are 40 px high and six standalone guide links are about 25 px. | Give those links at least 44 px of height while leaving links within prose inline. |

## 20 December 2026 · Senate and DAO · ee62fd1

Local browser review after PR 83. Source locations refer to the unmodified revision.

| Severity | Location at review | Reproduction and finding | Local correction |
| --- | --- | --- | --- |
| High | public/senate-page.js 47–62, public/turn.js 35–38 | Choose English in a German browser and open a seat or reload. The choice is lost. With Arabic selected, use both arrow keys. The old links can reopen a different language and reverse the return. | Carry the explicit language to Senate links, including text size and menu links. Read the current bar for each turn. |
| Medium | public/demo.css 19, 275 and public/senate.js 100, 163 | Tab to Language. Its focus outline measured 2.17 to 1. On a seat, scroll to the forum and Next. Both are green. | Use the blue focus outline. Keep Next green and the forum outlined on a seat. |
| Medium | public/dao.css 246–250 and public/dao.js 86, 145–147 | At 320px with large text the seats measure under 30px and a selected field has no direct route to its seat. Eight long choices scroll the page horizontally in WebKit. | Use a grid when the circle would make targets too small. Wrap the field name. Provide a direct seat link alongside the wiki. |
| Medium | public/sw.js 24–29 | Disconnect after a fresh game installation. The DAO opens but its new Senate link fails before the first visit. | Include the 28 public pages and three scripts in the closed list with the guide update. Keep request and cache rules unchanged. |
| Medium | public/pilot.js 137 and public/dao.html 165 | Compare the treasury with Charter IX after the rewards update. The 2% illustration is easy to read as the founding rate. | Label 0% at launch and 2% for the pilot, show both three-year examples and distinguish validator pay. |

## Navigation and privacy review on bdc1186

Local source and Chromium review, 16 December 2026. No production verification.

| Severity | Location at review | Observed behavior | Proposed change |
| --- | --- | --- | --- |
| High | deploy/vps-setup.sh 184–206, playground/shop.html 24–66 | The shared root makes unrelated pages available on youth hosts. Even with scripts off, the shop markup includes adult destinations. | Serve a separate idea page and restrict files by host. |
| High | playground/kids.html, teens.html and pip-help.js 29 | Shop from the garden can show the price list. | Link to each age's idea box directly, including help and new tabs. |
| High | crossroads/map.html 60–80, journey.js 99–113, music.html 29 | In a youth view, the map offers adult links, the journey offers donations and music links to adult patrons. | Keep mixed pages neutral and use the explicit crossroads for adult destinations. |
| Medium | crossroads/shell.js 15, 44, 140, 261 | Journey is identified as Map, Books as Garden, and the drawer focuses its first link. Refresh drops the view. | Match complete names, focus the current age and keep presentation across reloads. |
| High | public/app.js 407–451, 1537–1543 | Chat is available before the age step. A youth answer creates a persistent local profile. | Keep the youth landing transient and limit chat to adults. |
| High | server/server.js 1008–1010, server/office-api.js 395–399 | A flag can enable submissions while failed file removal may still be marked complete. | Keep submissions off. Require reliable erasure before considering reactivation. |

A fragment can describe a preferred view. It cannot establish the visitor's age. A visual padlock and a
guardian question also cannot verify age. Review the running Caddy, forum and wiki independently before launch.

## Web and installed app release review at 7d2a324

These findings were reported before implementation. This is a local review of the proposed
release, not a check of the running VPS.

- The worker writes successful same-origin responses including query-bearing sign-in URLs
  and can retain the return page despite its no-store header. Restrict offline storage to a
  fixed public list. Include the missing app bridge for the first offline reload.
- The prediction page promises a nameless upload, although a public nickname and optional
  answer can accompany a shared result. Finishing a game can upload without a separate
  decision, even on departure. Save locally, show a preview and require a deliberate Share
  on each eligible result. Never read a subsequent round's prediction or parent.
- A locally entered wallet address can be sent before the server checks its proof. Keep
  unverified addresses on the device. Preserve the existing account proof checks.
- Storage errors are swallowed while the screens promise saved progress. Report temporary
  sessions and failed saves, including when a browser blocks persistent storage.

Further review before the profile isolation change found five local views reading across
PIN-protected players. A player could view another player's device gallery, pick or grow
their boards, or see offline scores and answers. A private parent could also be sent as
part of a continuation even though it cannot be resolved by the server. Scope local views
to the unlocked player, track the source of a parent and suppress public lookup and
publication for private continuations. A profile PIN limits the UI on a shared device.
It cannot protect local browser data against someone with device or developer access.

## 21 December 2026 · Read-only contracts at ee62fd1

Local panel fixtures only. No account or network service.

| Severity | Location at review | Finding | Correction |
| --- | --- | --- | --- |
| High | public/office.js 400–414 | A positive reserve short of one year reads as zero years. Null coverage implies no stake. Missing endorsements read as 0 / 0. | Keep unknown amounts distinct from zero, label partial coverage and compare pauses with block time. |
| Medium | public/office.js 393–394 and 412–418 | Testnet status and partial lists are unclear. A status role on the warnings list removes list semantics. | Name the snapshot, network status and list limits. Put the list inside a status message. |
| Medium | public/office.css 29–35, public/office.js 386–390 | At 390px proposal 24 splits across lines and the address summary measures 26px high. | Stack labeled cells where space is tight. Preserve headers and increase the summary target. |

## Domain navigation review at 9749475

- The direct VPS installer accepts saved age aliases without checking that the destination
  matches the configured audience. Spare-name forwards copy the request query across hosts.
  Check the destination role before rendering. Omit query data and the referring address.
- Short names preserve a path even where the target host lacks that page. Adult shop
  requests for the community can serve the playground template. Use fixed, read-only
  navigation redirects on the receiving hosts. Never offer the live forum or adult catalogue
  to a youth visitor. Preserve private file denials and keep unknown paths out of the router.
- Senior forum and wiki links lose their reading preference on the way to books, patrons
  and shared destinations. On Mars, switching ages can lose the topic. Carry a fixed view
  only where a matching destination exists. Keep explicit choices independent of account access.
- In the local Caddy check, a path containing an encoded question mark or hash could
  create a new query or fragment in a shortcut's Location header. Validate the decoded
  path against the published filename characters before forwarding it across hosts.

## Practice and phone navigation · 3154af8

Local review with a fresh guest, fictional adult input and no live service. Locations refer to the unmodified files.

| Severity | Location at review | What failed | Local correction |
| --- | --- | --- | --- |
| High | public/app.js 1285–1287, 1350–1351, 4117 and public/dock.js 59–66 | At 390 px, tap Menu or press Enter. The gear opens the drawer, then the original click closes it. | Handle both triggers directly, expose the same expanded state and return focus to the visible opener. |
| High | public/explainer.js 252–285 | With reduced motion or bigger text, entering the viewport advances to 2/8. A change of motion preference can label Next as Play. | Start only an animated film automatically, once at least half is visible. Keep still frames user controlled and give their captions a polite announcement. |
| High | public/practice-page.css 44–72 and public/explainer.js 187–212 | At 320 px each scene is 5.9 px wide. In larger text a new caption moves the main control by up to 65 px. | Number the eight controls, use four or eight columns at 44 px minimum and put captions below the controls. |
| Medium | public/dock.css 8–24 | At 320 px, the Dutch, Polish and nine other translations have one or more clipped labels. | Allocate space by label width, with a 44 px floor and wrapping. |
| High | public/dock.css 35–48 | Shift+Tab in Games at 390 px leaves only 24 of 72 px of a focused choice below the sticky title. | Scroll the list separately, keep one tab stop per row and bring keyboard focus into view. |
| Medium | public/app.js 1922–1924 | Back from the year question scrolls to Try it now, but Tab jumps to the film. Continuing to the board also leaves focus on the page. | Use the existing first-control handoff for Try the board or the board preset. |
| Medium | public/practice-page.js 101–103, 150 and 177 | Finish the AI quiz. Only the featured card shows Done. | Mark both copies with the game number and Done for this visit only. |
| Medium | public/practice-page.css 54–72, 82 and 103–105 | The night step numbers are white on ivory (1.13 to 1). The old night film icons and daytime keyboard outlines are also hard to see. | Use opposing paper and ink colours, clear icon backgrounds and high-contrast focus outlines. |
| Medium | scripts/check-arrival.cjs 40, check-game-gallery.cjs 145, check-installed.cjs 68, check-offline.cjs 110 and check-scene-games.cjs 123 | The old flows wait for the year immediately after opening Practice. | Require the guide and no board or year field, then activate Try the board before the original checks. |

Run `node scripts/check-practice-guide.cjs` with local Playwright for the guide, game sheet, completion display,
menu, keyboard return and age gate. Manual screen reader and physical touch checks remain useful.

## Adult Firebase sign-in

Reported before the fixes. A login could be removed while a game account remained, and the last
local player's removal could hide the controls. About now has a standalone deletion path. A second
tab could also create a game account between a check and deletion. The single server now coordinates
both operations by signed identity. The notice distinguishes separate Google identities, Firebase's
contact data and possible SDK browser storage. Test the provider console and adult origins before launch.

Local assessment of firebase/firestore.rules only. Both emulator editions denied guest and signed-in clients.
Live rules and IAM permissions remain unverified.

```json
{
  "score": 5,
  "summary": "The recursive rule denies all direct reads and writes. The game server uses separate IAM permissions.",
  "findings": []
}
```

## Pip access and budget review

The prior chat boundary could trust an adult declaration alone. Check the destination and origin,
the game session and today's remaining answers before any open chat call. A verified grant can raise
the total to five. The self-declaration cannot establish
a visitor's age. A public testnet transfer persists independently of the service. Show that fact before
the signature and keep all proof material away from the narrator. Free answers return immediately
even during a database outage. Daily keyed references and short reservations limit replay across tabs.
The OpenAI ledger guards both budgets together. Check live prices and one persistent office database
before activation. No live Firestore IAM, wallet network, SMS or production service was available here.

## Arrivals and page turns · b1d09d6

The local survey covers 80 HTML documents, both idea boxes, the two youth community views, and the game’s internal routes. The two deployable forum theme fragments belong to an external installation. The public forum and wiki examples stay read-only. The account popup and identity provider do not run in an unconfigured game. Check those screens with local fixtures.

| Priority | Example in the starting version | Presentation work |
| --- | --- | --- |
| High | `public/app.js` around 1477, 1634 and 4148. At 390 px the first tour, language selection and Home repeat the same city. A returning visitor sees the same large panel again. The desktop title leaves LLM alone. | Give the film, language choice and Home distinct parts of Pip’s trip. Keep Play and both player actions visible, with no identity on the welcome screen. |
| High | `public/app.js` around 1889. The empty chooser at 1440 px has one small tile and no useful explanation of what to do. | Put the choice to start a new local player and the way back to practice together. Leave PIN checks intact. |
| Medium | `public/film.js` around 214 and `public/film.css`. Illustrations switch abruptly. Back and replay share a row that stretches on desktop. | Give chapter changes a direction and make the next destination visible. Preserve manual playback and transcripts. |
| Medium | `public/app.js` around 3957 and `public/styles.css` around 1498. Most routes use the same turn, while unsupported browsers and manual changes within screens have no context. | Separate the presentation from the route guard and give turns, jumps and the return to a list a consistent treatment. |
| Medium | `crossroads/shell.js` around 302 and 565. An ordinary page turn and a trip to another site use the same departure. Some pages have duplicate returns to Mars. | Distinguish the two actions, guide people toward the destination and preserve history and fragments. |
| Medium | `crossroads/journey.js`, `playground/playground.css` and `shop-adults/catalogue.html`. The roadmap markers are small, and a book looks like an ordinary list item. | Make the existing actions easier to see and reach on phones. |
| Test | `scripts/check-languages.cjs` around 73 still expects the retired larger-print Raven hostname. | Assert the approved crypto subdomain and retain the standard Raven check. |

Exercise keyboard, normal and reduced motion, narrow and wide layouts, both colour schemes, translations and shared-device handoffs. A simulated phone does not establish hardware or screen-reader support.

Additional presentation finding during the invitation walkthrough. The old
Invite panel included the latest local board beside its QR even if the board
had never been published. Its Copy link action also included the player's
score. The new ticket uses the URL alone for the clipboard and QR, with a
separate score disclosure. Only a published, non-versus mosaic is eligible
for the optional preview. No change to publication, game IDs or the server.

## Settings and paused play on 6d65ad6

Local Chromium review, 20 December 2026. Scrolling the existing Settings card already exposes
Close on a short screen. Keep that layout.

| Area | Observed on the base | Check after the change |
| --- | --- | --- |
| Day theme · High · `public/stage.css` L195 | The card inherits the header text colour. Five labels have 1.03 to 1 contrast. | Open Settings in both themes. Check the title, Music, Music volume, percentage and Bigger and slower against the card. |
| Keyboard · High · `public/app.js` L1369–1401 | Shift+Tab from Music focuses the menu. Tab from Close reaches Home behind the card. Escape then leaves Settings open. | Cycle forward and backward inside Settings. Check volume, the reading switch and links. Escape and Close return to Menu. |
| Scored round · Medium · `public/styles.css` L994 and L1111, `public/app.js` L2408 | During a pause Play and Skip to the end are both green. | Pause and resume. Keep Play green while paused, outline Skip and retain its label. Skip works in both states. Replay leaves one saved round. |

Use a local sample player. Check narrow, landscape, larger text, right-to-left and desktop
views. Keep the offline shell version in sync when integrating other UI changes.
