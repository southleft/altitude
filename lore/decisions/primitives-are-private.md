---
title: Primitive tokens are private
status: draft
summary: Tier 1 is not emitted in public bundles and never read in component or app CSS; only semantic tokens reference it.
related: [feature/token-architecture-v3]
---

**Chose** (Kelsey, 2026-12-03): primitives are private, as in Workiva's unify-tokens-next.

**Consequences:** brand ramps resolve at build time per project bundle; old tier-1 names cannot be aliased to a primitive variable; reading `--al-primitive-*` is a lint error.
