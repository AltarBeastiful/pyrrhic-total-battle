---
type: reference
title: "B-83 Import hero talents"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-83 Import hero talents

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-81.

## What to build

The profile's captain talents set the hero talent ranks, and the Hero talents entry is filled with the total computed from the talent table, including double-damage chance. A talent the game has and your ranks lack (Monsters' strength II, level 20) is added; the planner and the entry agree. The category appears in the banner and the details like the others.

## Acceptance criteria

- [ ] With an invented profile of known ranks, the ranks and the Hero talents total match the table's sums per scope.
- [ ] A rank or talent the table does not know is listed as not applied.
- [ ] Applying and undoing restores ranks and entry exactly; the talent planner's goals and overrides are untouched.
