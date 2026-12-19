---
type: reference
title: "B-97 Equipment scope census (read-only)"
created: 2026-12-19
tags: [backlog, game-data, profile-import, done]
related: ['[[B-91-import-hosted-game-data-gaps]]', '[[B-98-docs-and-known-gaps]]']
---

# B-97 Equipment scope census (read-only)

Status: `done` (2026-12-19, branch import-game-data-gaps). Owner, 2026-12-19. Parent: [[B-91-import-hosted-game-data-gaps]] (read it first: problem, decisions, tests, out of scope). Follows ADR-0010. Standing criteria: the benchmark never regresses (only the owner registers a baseline); tests are written once and run on both paths; `pnpm data:check`, typecheck, lint, `pnpm format:check`, tests and build pass; UI follows `docs/design-rules.md`; tests use invented fixtures, never a real export.

**Blocked by:** B-92.

## What to build

A read-only script reads the hosted equipment dataset and reports, for every unit list the converter drops: its member count, which known scopes it equals or is a union of, which unit class it is (for example ranged guardsmen, melee specialists, giants), how many pieces carry it and which stats. Given an equipment export, it also reports which dropped pieces the account holds. The output is a table under the research docs. No app table and no engine behaviour changes.

## Acceptance criteria

- [ ] Against an invented server fixture, each dropped list is classed as equal to a known scope, a union of known scopes, or a class with no scope, and pieces are counted per list.
- [ ] With an invented equipment export, held dropped pieces are listed by id and name only.
- [ ] Running it writes nothing to the app tables, and the real account export is never committed.
- [ ] The report states the one decision it informs for the owner: whether the engine should learn intersections such as ranged guardsmen.
