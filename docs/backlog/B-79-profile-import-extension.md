---
type: reference
title: "B-79 Profile import: extension hand-off, sync icon, auto apply"
created: 2026-12-18
tags: [backlog, profile-import, extension, ready-for-agent]
related: ['[[B-78-profile-import-ui]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-79 Profile import: extension hand-off, sync icon, auto apply

Status: `ready-for-agent`. Owner, 2026-12-18.

**Blocked by:** B-78.

Protocol (extension README, section "Handing the data to Pyrrhic without a file"), all `window.postMessage` on the page's own window and origin; only messages with `event.source === window` and `event.origin === location.origin` are read:
- the extension posts `crypt-companion:available` with `meta` on load;
- the page posts `crypt-companion:request-meta` and gets `crypt-companion:meta`; on load and on window focus or visibility change it asks;
- the page posts `crypt-companion:request-profile` and gets `crypt-companion:profile` with `profile` and `meta`;
- the extension posts `crypt-companion:changed` with `meta` when a later capture changed something.
`meta = {hash, readAt, summary, text}`; a hash equal to the stored `importedHash` means nothing to do. The profile arrives, goes through B-77, and shows the B-78 banner (the extension's `text` is the headline).

- A sync icon in the title bar, shown only when the extension is detected; a dot when the game profile differs from the saved bonuses; clicking opens Details.
- Settings, "Game account": extension detected or not, the time of the last import, and **Auto apply** (off by default). With it on, a changed profile is requested and applied at once, with a toast and Undo.
- `importedHash` is stored with the profile. Nothing is ever sent to the extension except the request messages.

- [ ] A message from another origin or another window is ignored (test).
- [ ] Unchanged hash: no banner. Changed hash: banner. Dismissed hash: no banner until another changes.
- [ ] Auto apply off never applies; on applies once per hash with Undo.
- [ ] Without the extension the title bar shows no icon and the file route works.
