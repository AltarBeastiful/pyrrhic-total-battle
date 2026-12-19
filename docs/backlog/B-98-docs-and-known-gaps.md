---
type: reference
title: "B-98 Docs and known gaps match what was built"
created: 2026-12-19
tags: [backlog, game-data, profile-import, done]
related: ['[[B-91-import-hosted-game-data-gaps]]']
---

# B-98 Docs and known gaps match what was built

Status: `done` (2026-12-19, branch import-game-data-gaps). Owner, 2026-12-19. Parent: [[B-91-import-hosted-game-data-gaps]] (read it first: problem, decisions, tests, out of scope). Follows ADR-0010. Standing criteria: the benchmark never regresses (only the owner registers a baseline); tests are written once and run on both paths; `pnpm data:check`, typecheck, lint, `pnpm format:check`, tests and build pass; UI follows `docs/design-rules.md`; tests use invented fixtures, never a real export.

**Blocked by:** B-93, B-96, B-97.

## What to build

The documentation is current: the B-80 "Final check" known gaps, the data README (the three datasets, the refresh command, the quiet-id lists) and the 2026-12-19 import-gaps brief, whose findings 1, 6 and 7 and requirements R1 to R9 predate the corrections. The artifact layering slip in B-80 is removed, as the artifact line fix on main replaced it.

## Acceptance criteria

- [ ] B-80 known gaps list only what is still open (titles resolved, Hall of Fame 802 explained, artifact layering slip gone).
- [ ] The data README says where titles and research come from and how to refresh them.
- [ ] The import-gaps brief states the corrected findings and the open owner calls (Q1, Q3, Q4, Q5) and drops the requests that were answered.
- [ ] `pnpm data:check` and `pnpm format:check` pass.
