---
type: reference
title: "B-89 Title-bar sync icon, extension status and Auto apply"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-89 Title-bar sync icon, extension status and Auto apply

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-82 and B-88.

## What to build

A sync icon appears in the title bar only when the extension is detected; a dot means the game profile differs from your saved bonuses, and clicking it opens the details. Settings, "Game account" shows whether the extension is detected, when the last import happened, and an **Auto apply** switch, off by default. With it on, a changed profile is requested and applied at once, with a toast and Undo.

## Acceptance criteria

- [ ] Auto apply off never applies; on applies once per hash and offers Undo each time.
- [ ] The icon is absent without the extension; the dot follows the difference.
- [ ] Layout checks at 1400x900 and 390x844, light and dark, with the icon in the title bar.
- [ ] The switch's state is saved with the profile.
