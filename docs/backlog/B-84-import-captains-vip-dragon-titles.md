---
type: reference
title: "B-84 Import captains, VIP, dragon and titles"
created: 2026-12-18
tags: [backlog, profile-import, done]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-84 Import captains, VIP, dragon and titles

Status: `done`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-81.

## What to build

The profile replaces your captain list (level, stars), VIP level, dragon level and grade, and owned titles. The banner and details show them as categories with current and new bonus.

## Acceptance criteria

- [x] Captain levels and stars are written in Pyrrhic's own star convention (in-game stars minus one).
- [x] VIP and dragon bonuses shown in the details come from the built-in tables.
- [x] The selected captain or hero and the active titles of a setup are not changed; a title you own and that the profile lacks is removed from the owned list only.
- [x] Apply then Undo is byte-identical.

Note: numeric title ids from the profile are listed as not applied until `titles.json` carries game ids (the import never guesses an id it does not know).
