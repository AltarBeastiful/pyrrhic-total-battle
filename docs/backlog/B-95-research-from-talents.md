---
type: reference
title: "B-95 Research rebuilt from the talents dataset"
created: 2026-12-19
tags: [backlog, game-data, profile-import, done]
related: ['[[B-91-import-hosted-game-data-gaps]]', '[[B-96-research-quiet-lists]]']
---

# B-95 Research rebuilt from the talents dataset

Status: `done` (2026-12-19, branch import-game-data-gaps). Owner, 2026-12-19. Parent: [[B-91-import-hosted-game-data-gaps]] (read it first: problem, decisions, tests, out of scope). Follows ADR-0010. Standing criteria: the benchmark never regresses (only the owner registers a baseline); tests are written once and run on both paths; `pnpm data:check`, typecheck, lint, `pnpm format:check`, tests and build pass; UI follows `docs/design-rules.md`; tests use invented fixtures, never a real export.

**Blocked by:** B-92.

## What to build

The research table is built from the hosted `talents` dataset by joining on tech id, reading the stat, the unit ids and the coefficient B as one ten-thousandth per level, and matched by effect and never by name. Every research row we already have keeps exactly the same totals; the hand-built converter is documented as superseded once they match.

## Acceptance criteria

- [ ] For every existing research row, the per-level bonus after the rebuild equals the old one to the unit (a table-driven test over the rows, using an invented fixture shaped like the dataset).
- [ ] Hall of Fame 800 (strength) and 801 (health) are unchanged; 802, which carries only building speed, tech speed and hero leadership, carries no army bonus.
- [ ] A tech whose effect is empty is known and carries nothing; Monsters III and IV are such techs.
- [ ] A unit list with no scope key is counted and reported with its member count, not silently dropped.
- [ ] Schema, origin and hash checks as for the other datasets; two runs give the same bytes; the version file pins the build and hash.
