---
title: Hover and pressed are overlay films, not emphasis rungs or per-role tokens
status: draft
summary: A small scheme-aware set of translucent interaction tokens is layered over any fill; the emphasis ladder is not used for states.
related: [feature/token-architecture-v3, decision/semantic-colour-vocabulary]
---

**Chose** (Kelsey, 2026-12-03): overlay films (`semantic.color.interaction.{hover,pressed}`).

**Why:** relative to the fill, so it keeps working when a brand changes its primitives. Stepping to the next rung fails when two rungs share a value: 9 of 96 adjacent pairs in dark and 12 of 96 in light did on 2026-12-03 (dark `background.primary` default = strong).

**Rejected:** next rung up (today's model); per-role state tokens for every role (roles × states to tune per brand). A per-role state token is allowed only as a listed exception.

**Gotcha:** author films as base colour + alpha so they reach Figma as plain RGBA.
