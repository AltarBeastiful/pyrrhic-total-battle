---
type: reference
title: "B-85 Import artifacts"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-85 Import artifacts

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-81.

## What to build

The profile replaces your artifacts: each with its level, star and rolled lines (option and rarity) as the game rolled them. Details show the artifact bonuses before and after.

## Acceptance criteria

- [ ] Levels and stars use the in-game notation; each rolled line maps to an option and rarity in the game table, or is listed as not applied.
- [ ] An artifact the table does not know is not applied and the rest still imports.
- [ ] Apply then Undo is byte-identical.
