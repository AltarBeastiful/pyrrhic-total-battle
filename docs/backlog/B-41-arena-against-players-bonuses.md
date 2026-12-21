---
type: reference
title: "B-41 Bonuses against other players count in Prime Arena"
created: 2026-11-27
tags: [backlog, artifacts, prime-arena, done]
related: ['[[B-38-game-data-artifacts-arena-capacity]]', '[[design-rules]]']
---

# B-41 Bonuses against other players count in Prime Arena

Status: `done` (2026-11-27, merged on branch `b38-game-artifacts`, not pushed). From [[B-38-game-data-artifacts-arena-capacity]].

Standing criteria: the benchmark rating does not regress; tests are written once and run on TS and kernel, red on both first.

## What to build

The level and star bonuses "against other players" (Forest Crown, Mars' Twin Blades) count in Prime Arena totals and plans, in the same additive bracket as the others. The march calculator ignores them. Mars' Twin Blades' strike-two-squads chance from its stars is added to the existing strike-two-squads total.

## Titles (2026-12-19, owner approved)

A title's strength and health against other players count in Prime Arena only, by the same gate. The Arena has its
own Titles fold with those titles alone; a title's plain bonus never counts there. The march lists titles that
only give something against players under "Against other players, not counted".

## Hall of Fame (2026-12-19, owner approved)

Hall of Fame 800 and 801 also give army strength and health against other players: counted in Prime Arena only, on
top of the army figure, read from the typed or imported total. The form says it under each field.

## Acceptance criteria

- [ ] The converter carries the against-other-players level and star effects, marked as such.
- [ ] Prime Arena totals include them; calculator totals for the same artifacts do not.
- [ ] Mars' Twin Blades shows its strike-two-squads chance (tenths of a percent in the export) in both pages' totals; the battle model is unchanged.
- [ ] The data README and project plan record that artifact values against other players are kept and apply in Prime Arena only.
- [ ] The converter test covers the against-other-players mark and the strike-two unit.

## Blocked by

- [[B-39-artifact-values-from-game]]

## Captains (2026-12-21)

Artemisia (strength and health) and Joan of Arc (health) give army figures against other players: `againstPlayers` on the
captain, counted in Prime Arena only and added to what the captain gives everywhere; the Arena's captain ranking counts
them. The import names them as "· health and strength against other players" and keeps them out of its figures, as it
does for titles. The data gives no star bonus for any of the six new captains: only their level counts, and their note says so.
