---
title: Token names are renamed per tier, with a compat layer for one major
status: draft
summary: Public names move to --al-primitive/semantic/recipe/component-*; old --al-theme-* names stay as generated aliases through v3 and go in v4.
related: [feature/token-architecture-v3]
verified: 2026-12-07T13:13
---

**Chose:** full rename with a generated legacy alias sheet and a codemod (Kelsey, 2026-12-03).

**Rejected:** renaming with no compat (hard break for consumers); keeping the `--al-theme-*` prefix and changing only the grammar (tier would not be visible in the name, and Altitude would stay different from the other projects).

**Consequence:** this is a major (`.altitude/SEMVER.md`). Aliases must be re-declared wherever the new token is re-declared, or nested `data-al-mode` subtrees keep the outer value.

**Amended (2026-12-07):** the v2 typography preset names are no longer authored; the build synthesises them from the recipe tier ([[decision/typography-lives-in-the-recipe-tier]]).
