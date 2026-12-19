---
type: reference
title: "B-93 Titles by game id"
created: 2026-12-19
tags: [backlog, game-data, profile-import, done]
related: ['[[B-91-import-hosted-game-data-gaps]]', '[[B-94-no-battle-effect-reason]]', '[[B-98-docs-and-known-gaps]]']
---

# B-93 Titles by game id

Status: `done` (2026-12-19, branch import-game-data-gaps). Owner, 2026-12-19. Parent: [[B-91-import-hosted-game-data-gaps]] (read it first: problem, decisions, tests, out of scope). Follows ADR-0010. Standing criteria: the benchmark never regresses (only the owner registers a baseline); tests are written once and run on both paths; `pnpm data:check`, typecheck, lint, `pnpm format:check`, tests and build pass; UI follows `docs/design-rules.md`; tests use invented fixtures, never a real export.

**Blocked by:** B-92.

## What to build

`pnpm data:fetch` reads the hosted `titles` dataset (schema 1, same origin and hash checks as the other datasets) and builds a titles table keyed by the game's title id, with army effects mapped as equipment is (strength, health, double-damage chance; other stats dropped and counted by name). The 28 hand-entered titles keep their old string ids as aliases, so saved profiles load. The import places a title by its game id, and a title that gives army strength or health now counts in the details window.

## Acceptance criteria

- [ ] Invented server fixture: a title with army stats reads strength and health on the right scope; a title with only crypt and leadership effects is a known row with an empty bonus; the two nameless internal titles are not rows.
- [ ] A dataset on another schema, origin or game-data hash stops the fetch; two runs give the same bytes.
- [ ] A saved profile with an old title string id still loads and resolves to the game id; the title with no server match is kept and flagged in the fetch output.
- [ ] Invented profile: a known title id applies; an id absent from the table is listed not applied (unknown), as today.
- [ ] Undo restores exactly what Apply changed for titles and nothing else.
