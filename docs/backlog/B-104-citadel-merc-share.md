---
type: reference
title: "B-104 Citadel merc share"
created: 2026-12-30
tags: [backlog, citadel, ready-for-agent]
related: ['[[B-100-citadel-losses]]', '[[design-rules]]']
---

# B-104 Citadel merc share

Status: `ready-for-agent` (2026-12-30). Part of [[B-100-citadel-losses]].

**Blocked by:** None (can start immediately).

## What to build

At most a share of each mercenary stock is sent: 50 % by default, adjustable on the Citadel page and stored with the profile. Covers stories 15 to 17 and 31.

## Acceptance criteria

- [ ] No army sends more than the share of a stock, rounded up: a stock of one stays usable.
- [ ] Unlimited stock is not limited.
- [ ] Changing the share and generating changes the armies; the march is unaffected.
- [ ] Stored with the profile (schema version and migration).
