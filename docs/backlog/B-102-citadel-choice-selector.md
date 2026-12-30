---
type: reference
title: "B-102 Citadel choices: Balanced, Silver only, Least loss"
created: 2026-12-30
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-100-citadel-losses]]', '[[design-rules]]']
---

# B-102 Citadel choices: Balanced, Silver only, Least loss

Status: `ready-for-agent` (2026-12-30). Part of [[B-100-citadel-losses]].

**Blocked by:** [[B-101-citadel-recovery-rule]].

## What to build

A selector over the citadel armies replaces today's three picks. One Generate computes **Balanced** (by the marker rates, preselected), **Silver only** (no mercenaries, no monsters) and **Least loss** (mercs gone, dragon coins, silver, gold, time). The goals are in B-100's table. Covers stories 1, 4 to 7, 10 to 12, 29 and 30.

## Acceptance criteria

- [ ] Every offered army wins with either side striking first, at full strength and 5 % weaker.
- [ ] Silver only holds no mercenary or monster; when none can win, the choice says so.
- [ ] Choices that give the same army are shown together.
- [ ] Each choice shows silver, gold, dragon coins, time and mercenaries gone before it is picked.
- [ ] The chosen choice is stored with the profile (schema version and migration).
- [ ] Same request, same armies on any machine; the page stays responsive while searching.
