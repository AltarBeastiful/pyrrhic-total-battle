---
type: reference
title: "B-94 "No battle effect" reason in the import"
created: 2026-12-19
tags: [backlog, game-data, profile-import, done]
related: ['[[B-91-import-hosted-game-data-gaps]]', '[[B-96-research-quiet-lists]]']
---

# B-94 "No battle effect" reason in the import

Status: `done` (2026-12-19, branch import-game-data-gaps). Owner, 2026-12-19. Parent: [[B-91-import-hosted-game-data-gaps]] (read it first: problem, decisions, tests, out of scope). Follows ADR-0010. Standing criteria: the benchmark never regresses (only the owner registers a baseline); tests are written once and run on both paths; `pnpm data:check`, typecheck, lint, `pnpm format:check`, tests and build pass; UI follows `docs/design-rules.md`; tests use invented fixtures, never a real export.

**Blocked by:** B-93.

## What to build

The import separates three outcomes that look alike today: a line it could not place, a line the game knows that has no army effect, and an id the game data does not know. A new not-applied reason, "no battle effect", sits beside "unknown" and "level". The banner counts only real gaps; the details window shows the quiet lines folded, never hidden, and colour never carries the difference alone. Titles are the first category to use it.

## Acceptance criteria

- [ ] Invented profile: a title with no army stat is listed as no battle effect, not unknown; the banner gap count excludes it.
- [ ] The details window lists quiet lines behind a fold, with an icon or text as well as colour; it reads without sentences (design rules).
- [ ] Apply, Undo and Auto apply behave exactly as before for every category that did not change; the plan stays pure.
- [ ] Every existing import test still passes unchanged on both paths.
