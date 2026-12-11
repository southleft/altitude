---
title: Primitive tokens are private
status: draft
summary: Tier 1 is emitted as --al-primitive-* but never read by component or app CSS; semantic tokens are var() chains to it.
related: [feature/token-architecture-v3]
---

**Chose** (Kelsey, 2026-12-03): primitives are private, as in Workiva's unify-tokens-next.

**Consequences:** brand ramps resolve at build time per project bundle; old tier-1 names cannot be aliased to a primitive variable; reading `--al-primitive-*` is a lint error.

**Revised the same day (Kelsey, 2026-12-03): emitted, never read** (Mortar's model) instead of not emitted (Workiva's). The first build inlined primitive values into semantic tokens, which broke the runtime theme engine (Southleft's AI direction panel, `altitude_generate_theme`): it re-themes by writing primitives inline and relied on semantics being `var()` chains. Now primitives are emitted as `--al-primitive-*`, semantics chain to them, and a lint rule forbids component or app CSS from reading one. Nested modes stay correct because each scheme aliases its own neutral ramp.
