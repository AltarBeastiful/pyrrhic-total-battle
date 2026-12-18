---
type: reference
title: "B-82 Details window and a persistent Undo"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-82 Details window and a persistent Undo

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-81.

## What to build

From the banner, **Details** opens a window listing every category the profile touches, each with an icon, the current bonus and the new bonus (arrow and sign first, colour second), a tick per category (all ticked) and a spoiler for long categories. Lines the built-in data does not know show as **not applied** with a warning icon. **Apply** in the window applies the ticked categories only. The Undo is also in Settings, "Game account", until the next import, and survives a reload.

## Acceptance criteria

- [ ] Un-ticking a category leaves it unchanged after Apply.
- [ ] Not-applied lines are listed and never written.
- [ ] Undo restores exactly what that Apply changed, also after a reload, and disappears after the next import.
- [ ] The window keeps the same size when its tabs or sections change (owner's rule), at both viewports.
