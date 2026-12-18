---
type: reference
title: "B-90 Final check and docs"
created: 2026-12-18
tags: [backlog, profile-import, done]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-90 Final check and docs

Status: `done` except the last box (CI and Pages on main, after the merge). Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-82 to B-89.

## What to build

The whole feature is verified against the spec and its documentation is current. A read-only run of the planner on the owner's real profile (no Apply, nothing written, the profile file never committed) is compared with what we know: Hall of Fame at level 35, the +7.5 frame, the missing Monsters' strength II. Data docs describe the refresh, and B-80 lists the final tickets.

## Acceptance criteria

- [x] Every user story of B-80 is covered by a test or a screenshot, or is listed as not done (table and gaps in B-80, "Final check").
- [x] The read-only run reports exactly the known differences and nothing unexpected; its output is not committed. (Known differences reproduced; the extra differences are listed in B-80 and are the game winning.)
- [x] CLAUDE.md and ADR-0010 match what was built; the data README describes `pnpm data:fetch` and `pnpm data:check`.
- [ ] CI and the Pages deploy pass on main. (Not proven here: this branch is not merged.)
