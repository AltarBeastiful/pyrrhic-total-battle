---
type: reference
title: "B-81 First import, end to end: research, Hall of Fame, clan"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-81 First import, end to end: research, Hall of Fame, clan

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-76.

## What to build

You pick a game profile file in Settings, "Game account". If the game's research differs from your saved bonuses, a banner appears above the battle form: a short headline, a few lines in points with arrow and sign, **Apply** and **Dismiss**. Apply fills the permanent entries Army modernization, Monsters boost, Hall of Fame and Clan technologies with the bonus totals computed from the built-in game data (levels to totals), and a toast offers **Undo**. Dismiss hides the banner for that exact profile; a different profile brings it back. Nothing differs: nothing shows.

This is the tracer bullet: it creates the profile reader (the game profile format, versions 1 and 2), the one planning function and apply function every later ticket extends (current and new bonus per category, the fields written, lines not applied, an undo snapshot of exactly the changed fields), the stored hash of the last import, and the Settings entry.

## Acceptance criteria

- [ ] Fixtures are invented. A profile with research at known levels gives the expected totals per scope in each entry; a profile that matches the saved bonuses shows no banner.
- [ ] Entries and fields outside research, Hall of Fame and clan are never touched.
- [ ] A profile without the clan group leaves the saved Clan technologies unchanged.
- [ ] A research id the built-in data does not know changes nothing and is kept in the plan as not applied (not shown yet).
- [ ] Apply then Undo returns the saved profile byte-identical; Dismiss is remembered by hash only.
- [ ] Banner at 1400x900 and 390x844, light and dark; the figures carry sign and arrow, colour only second.
