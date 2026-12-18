---
type: reference
title: "B-78 Profile import: file picker, banner and details window"
created: 2026-12-18
tags: [backlog, profile-import, ui, ready-for-agent]
related: ['[[B-77-profile-import-plan]]', '[[design-rules]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-78 Profile import: file picker, banner and details window

Status: `ready-for-agent`. Owner, 2026-12-18.

**Blocked by:** B-77.

A "Game account" section in Settings with an Import file button (picks a game profile JSON). After an import is read, a **banner above the battle form** (in the battle summary) says the game profile differs from the saved bonuses: the headline (the extension's own sentence when there is one, else a short count), a few lines in points with arrow and sign (colour second), **Details**, **Apply** and **Dismiss** (remembers that profile's hash; the banner returns only for a different one). Details lists every category with the current and new bonus, an icon per category, a tick per category (all ticked), long categories behind a spoiler, **not applied** lines with a warning icon, and **Apply** (ticked ones). Apply keeps the undo snapshot: a toast with **Undo** now, and an Undo in Settings until the next import, surviving a reload.

Follow `docs/design-rules.md` (rule 19 at least 13px, glyphs, no explanatory sentences, no redundant data). The profile is read only; the app never writes the file. Never test an Apply on the owner's own account; screenshots at 1400x900 and 390x844, light and dark.

- [ ] Picking an invented profile that differs shows the banner; one that matches shows nothing.
- [ ] Details shows current and new bonus per category with sign and arrow; ticking a category off leaves it unchanged after Apply.
- [ ] Undo restores exactly what Apply changed; reload keeps the Undo.
- [ ] Dismiss hides the banner for that hash and not for a different one.
- [ ] Layout checks at both sizes pass; no horizontal scroll.
