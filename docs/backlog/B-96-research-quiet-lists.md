---
type: reference
title: "B-96 Research quiet lists wired to the import"
created: 2026-12-19
tags: [backlog, game-data, profile-import, done]
related: ['[[B-91-import-hosted-game-data-gaps]]', '[[B-98-docs-and-known-gaps]]']
---

# B-96 Research quiet lists wired to the import

Status: `done` (2026-12-19, branch import-game-data-gaps). Owner, 2026-12-19. Parent: [[B-91-import-hosted-game-data-gaps]] (read it first: problem, decisions, tests, out of scope). Follows ADR-0010. Standing criteria: the benchmark never regresses (only the owner registers a baseline); tests are written once and run on both paths; `pnpm data:check`, typecheck, lint, `pnpm format:check`, tests and build pass; UI follows `docs/design-rules.md`; tests use invented fixtures, never a real export.

**Blocked by:** B-94, B-95.

## What to build

Every research and clan id the hosted data knows is recorded as known in a compact id list: ids with no army effect are quiet, and ids with an army effect on a unit list the app has no scope for (the scouts' techs) are reported with their unit count and not applied. The import then shows Monsters III and IV, Hall of Fame 802, economy and training techs as no battle effect, and the Clan Capital fortification techs with their real level in place of `%level%`.

## Acceptance criteria

- [ ] Invented profile with Monsters III, Hall of Fame 802, a production tech and a fortification tech: all four are no battle effect; the fortification tech shows its level.
- [ ] An id the hosted data does not know is still listed not applied (unknown).
- [ ] A scouts' tech is listed with its unit count and is not applied; nothing is guessed (an open owner call, see B-91 Q3).
- [ ] The research totals for rows we already have do not move; the banner gap count drops by the quiet lines only.
