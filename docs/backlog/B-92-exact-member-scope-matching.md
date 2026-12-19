---
type: reference
title: "B-92 Exact-member scope matching (prefactor)"
created: 2026-12-19
tags: [backlog, game-data, profile-import, done]
related: ['[[B-91-import-hosted-game-data-gaps]]', '[[B-93-titles-by-game-id]]', '[[B-95-research-from-talents]]', '[[B-97-equipment-scope-census]]']
---

# B-92 Exact-member scope matching (prefactor)

Status: `done` (2026-12-19, branch import-game-data-gaps). Owner, 2026-12-19. Parent: [[B-91-import-hosted-game-data-gaps]] (read it first: problem, decisions, tests, out of scope). Follows ADR-0010. Standing criteria: the benchmark never regresses (only the owner registers a baseline); tests are written once and run on both paths; `pnpm data:check`, typecheck, lint, `pnpm format:check`, tests and build pass; UI follows `docs/design-rules.md`; tests use invented fixtures, never a real export.

**Blocked by:** None (can start immediately).

## What to build

The game-data converter reads a unit list as one of the app's scope keys by its exact member ids, not by unit count and first and last unit. Everything the converter builds today comes out byte-identical, and two lists that share a size and both ends but differ in members can no longer be mistaken for each other. Titles, research and the equipment census all rely on this.

## Acceptance criteria

- [ ] Rebuilding equipment and customizations from the saved invented server fixture gives the same bytes as before the change.
- [ ] A test with two unit lists of the same size and the same first and last unit but different members: only the exact known list maps to a scope key, the other is dropped and counted.
- [ ] A union list such as hosted group 25202 is never mapped to a scope key, and is counted as unmapped with its member count.
- [ ] The fetch output still prints each dropped list and what it carried.
