---
title: No scale levers
status: draft
summary: Mortar's primitive.scale.* levers are not adopted: wiring them wraps every ladder in calc() for no visual change; owner dropped them.
supersedes: []
depends_on: []
related: [decision/tokens-mirror-mortar]
code: [libs/al-web-components/styles/tokens-dtcg/tier-01-primitive]
verified: 2026-12-09T15:15
---

# No scale levers

## Context
Mortar's tier 1 has `primitive.scale.*` levers: one multiplier per ladder (space, type, radius…) that every rung is computed from, so a theme can stretch a whole ladder with one value. The Mortar rebaseline left them for phase 5 and phase 5 skipped them (lore/log/2026-12-08-rebaseline-on-mortar.md): making them work wraps every ladder in `calc(… * var(--al-primitive-scale-…))`, which rewrites the emitted text of most existing names (equivalence drift everywhere, no visual change); adding them unwired would be inert.

## Decision
**Chose** (Kelsey, 2026-12-09): drop them. Altitude's ladders stay value-keyed literals; a theme retunes a ladder by restating its primitives ([[decision/brands-restate-tier-1]]), and density moves the space ladder through the axis ([[decision/theme-axes-follow-mortar]]).

## Alternatives rejected
- Wire the levers: every token's text changes for no visual change, and each value becomes a `calc()` that Figma variables cannot hold.
- Add them unwired: tokens that do nothing.

## Consequences
- A known difference from Mortar's tree; Mortar's validator would flag the missing `scale.json`, which only matters if its build were adopted ([[decision/keep-style-dictionary-through-v3]]).
