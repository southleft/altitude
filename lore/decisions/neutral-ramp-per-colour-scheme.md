---
title: One neutral primitive ramp per colour scheme
status: draft
summary: Light-scheme semantics alias primitive.color.neutral.light, dark-scheme semantics alias primitive.color.neutral.dark, as in Mortar.
related: [feature/token-architecture-v3, decision/brands-restate-tier-1]
---

**Chose** (Kelsey, 2026-12-03): each colour scheme reads its own neutral ramp, both keyed 0 (lightest) to 1000 (darkest).

**Why:** a scheme's neutrals can be retuned without moving the other scheme, and a brand restates each one whole.

**Gotcha:** v2 has one `color.neutral` ramp read by both schemes. The v2 `neutral-light` / `neutral-dark` ramps already exist but are a legacy split pair that no semantic token reads (their values are not full ramps: `neutral-light.900` is `#bdb39e`). The names are kept; the values are re-seeded from what each scheme renders today, so no semantic value moves (TOK-06, #93).
