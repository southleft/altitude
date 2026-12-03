---
title: No alpha primitives; translucent colours are a solid alias plus an opacity reference
status: draft
summary: Alpha primitives are deleted. A translucent semantic colour aliases a solid primitive plus a COMPOSE_COLOR alpha, as Workiva authors it.
related: [feature/token-architecture-v3, decision/interaction-states-are-overlay-films]
---

**Chose** (Kelsey, 2026-12-03): remove every alpha primitive and add no transparent ramp in their place.

**Why:** 52 alpha tokens in tier 1 (plus 28 Southleft restatements), 13 referenced by any token, none read by a component (measured 2026-12-03). Figma can alias a colour variable with transparency, so a per-step alpha token is not needed there either.

**How:** exactly as Workiva's unify-tokens-next, which is proven against Figma: `$value` is one colour alias and `$extensions["com.figma.expression"]` is `{ function: "COMPOSE_COLOR", alpha, alphaReference }`.
