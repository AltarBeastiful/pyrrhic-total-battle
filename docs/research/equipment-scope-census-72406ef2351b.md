---
type: research
title: "Equipment scope census (build 72406ef2351b)"
tags: [research, game-data, equipment, B-97]
---

# Equipment scope census, build 72406ef2351b

## The decision this informs

Whether the engine should learn intersections such as ranged guardsmen. A `class` row below is a unit list that is exactly the intersection of known scopes; a `union` row is already expressible as the sum of known scopes; a `none` row is neither and would need a new list. Read the pieces column: the more pieces a `class` row carries, the more an intersection scope would recover. Nothing here changes the engine or the tables.

8 dropped unit lists (0 union, 4 class, 4 none). 624 pieces carry a dropped effect; 624 of them have no figure left in the table.

| size | kind | made of | pieces | stats | list ids | reading |
| ---: | --- | --- | ---: | --- | --- | --- |
| 19 | class | guardsmen ∩ ranged | 96 | UNIT_POWER | 24444 | ranged guardsmen |
| 13 | class | guardsmen ∩ melee | 96 | UNIT_POWER | 24446 | melee guardsmen |
| 13 | class | guardsmen ∩ mounted | 96 | UNIT_POWER | 24448 | mounted guardsmen |
| 18 | class | specialist ∩ melee | 96 | UNIT_CRIT, UNIT_HEALTH | 24450 | melee specialist |
| 2 | none | - | 96 | UNIT_CRIT, UNIT_HEALTH, UNIT_POWER | 24854 | - |
| 22 | none | - | 48 | UNIT_CRIT, UNIT_HEALTH, UNIT_POWER | 24733 | - |
| 201 | none | - | 48 | UNIT_HEALTH, UNIT_POWER | 24690 | - |
| 2 | none | inside melee | 48 | UNIT_CRIT, UNIT_HEALTH, UNIT_POWER | 24847 | - |

## Conditioned effects on known lists (also dropped)

None.
