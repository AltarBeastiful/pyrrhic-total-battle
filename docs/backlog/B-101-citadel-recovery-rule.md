---
type: reference
title: "B-101 Citadel recovery rule"
created: 2026-12-30
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-100-citadel-losses]]', '[[design-rules]]']
---

# B-101 Citadel recovery rule

Status: `ready-for-agent` (2026-12-30). Part of [[B-100-citadel-losses]].

**Blocked by:** None (can start immediately).

## What to build

On the Citadel page, losses are priced as the player takes citadels: monsters and mercenaries are revived, troops retrained, whatever the march's recovery setting says. Each stack says which to do. Covers stories 13, 14 and 18 of B-100.

## Acceptance criteria

- [ ] Changing the march's recovery setting changes no citadel price.
- [ ] Every stack with losses says revive or retrain, not by colour alone.
- [ ] A single unit that would die is shown as gone for good.
- [ ] The rule is one value the planner receives, so that it can become a setting later.
