---
title: No alpha primitives; translucent colours are a solid alias plus an opacity reference
status: draft
summary: Alpha primitives are deleted. A translucent semantic colour aliases a solid primitive plus a COMPOSE_COLOR alpha, as Workiva authors it.
related: [feature/token-architecture-v3, decision/interaction-states-are-overlay-films]
verified: 2026-12-07T12:19
---

**Chose** (Kelsey, 2026-12-03): remove every alpha primitive and add no transparent ramp in their place.

**Why:** 52 alpha tokens in tier 1 (plus 28 Southleft restatements), 13 referenced by any token, none read by a component (measured 2026-12-03). Figma can alias a colour variable with transparency, so a per-step alpha token is not needed there either.

**How:** exactly as Workiva's unify-tokens-next, which is proven against Figma: `$value` is one colour alias and `$extensions["com.figma.expression"]` is `{ function: "COMPOSE_COLOR", alpha, alphaReference }`.

**Built (TOK-06, 2026-12-03):** 17 readers converted. The `color/compose` Style Dictionary transform emits `rgba()` and is transitive, so a box-shadow that names a shadow colour keeps the alpha. In Figma a composed colour is `{ color, opacity }` (figma-console-mcp exports it as `composedColor`). One v2 alpha token, `color.neutral.alpha.300-*`, was not rung 300 at an alpha (`#e7e5de`); `shadow-light` moved slightly as a result, declared in the equivalence allowlist.

**Amended (Kelsey, 2026-12-07):** composed colours move to the standard DTCG 2025.10 form (Format §7.3), as Mortar ADR 0008 §5: a colour object whose components reference the base colour, plus a literal `alpha`. A stock reader then resolves the translucent value; the Figma sync derives its `COMPOSE_COLOR` expression from it at the boundary. Still no alpha primitives. See [[decision/dtcg-resolver-is-generated]].
