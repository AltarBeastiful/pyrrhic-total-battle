---
type: reference
title: "B-86 Import owned equipment"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-86 Import owned equipment

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-81 and B-76.

## What to build

The profile's owned pieces replace your owned equipment list by the game's ids (every piece owned, whoever wears it). Pieces you still own keep their ticked state in each setup; new pieces start unticked. Sets stay a grouping to tick and untick, with no bonus. Entries saved under the old string ids load through the alias table first.

## Acceptance criteria

- [ ] Piece quality maps to Pyrrhic's quality; unknown ids are not applied.
- [ ] A saved setup that ticked a piece still ticks it after the import.
- [ ] Gems and enchants are ignored (out of scope).
- [ ] Apply then Undo is byte-identical.
