---
type: reference
title: "B-73 Bonuses: research levels replace the typed research forms"
created: 2026-12-17
tags: [backlog, bonuses, game-data, ready-for-agent]
related: ['[[B-72-research-data]]']
---

# B-73 Bonuses: research levels replace the typed research forms

Status: `ready-for-agent`.

Replace the typed Hero Talents, Army Modernization, Monsters Boost and Clan Technologies forms with a level picker per research from `research.json`, grouped as in game, using the app's kit (compact, rule 24). The typed figures of an existing profile are kept and still count until that research is given a level; the screen shows which figures are still typed. Hall of Fame, Customization, Clan Capital Appearance and Union of Triumph keep their forms (no game data). Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; engine totals for an existing saved profile do not change unless the ticket says so; `pnpm data:check` and `pnpm format:check` clean; no explanatory sentences.

**Blocked by:** B-72.

- [ ] An existing profile (schema migration) gives the same totals before and after.
- [ ] Setting a level replaces the typed figure for exactly that research, never double counting.
- [ ] The four data-less sources are unchanged.
