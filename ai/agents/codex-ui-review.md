# Navigation and privacy review on bdc1186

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
