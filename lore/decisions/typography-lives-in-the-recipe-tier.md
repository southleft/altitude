---
title: Typography lives in the recipe tier
status: draft
summary: Typography is atoms in tiers 1-2 and per-role longhands in recipe.typography, as Mortar and Figma; v2 composite presets are synthesised from it for compat.
supersedes: []
depends_on: []
related: []
code: [libs/al-web-components/styles/tokens/scripts/compat-typography.mjs, libs/al-web-components/styles/tokens/tier-03-recipe/typography.json]
verified: 2026-12-14T14:32
---

# Typography lives in the recipe tier

## Context
The owner found legacy typography in the token source (2026-12-07): 180 v2 composite presets in `tier-1/typography.json`, `tier-2/typography.json` and Southleft's `typography-primitives.json`. Components already wore the recipe (the `al-theme-typography-*` wrappers over `al-recipe-typography-*`; the wrappers went 2026-12-10, [[decision/recipe-mixins-are-named-for-the-recipe]]); the presets only fed the compat `--al-typography-preset-*` / `--al-theme-typography-*` names and the Figma text styles. Mortar has no composite presets: `primitive.typography.*` atoms, `semantic.typography.*` atoms, `recipe.typography.<role>.<size>.<property>` longhands.

## Decision
**Chose** (Kelsey, 2026-12-07): typography lives in the recipe tier, as in Mortar and Figma. No composite preset is authored. `styles/tokens/scripts/compat-typography.mjs` synthesises the v2 presets from `recipe.typography` (each slot's semantic target) at build time, so every v2 name and every Figma text style is unchanged (verified byte-identical across dist/) and a brand's semantic typography rebinds retune them. The same cleanup emptied the v2 roots: breakpoints moved to `semantic.size.breakpoint.*` (Mortar's home; Sass and JSON keep the v2 names and px values), and the five inverse aliases were removed, as [[decision/no-inverse-tokens]] already said.

## Alternatives rejected
- Keep the preset JSON until #111: leaves a parallel source that has to be kept equal to the recipe by hand.
- Drop the v2 preset names now: breaks the v3 compat promise ([[decision/token-names-renamed-with-compat]]).

## Consequences
The source is the three v3 tiers only. The compat presets go in v4 with the other legacy names. `figma-atoms/sync-token-metadata.mjs`, which read the deleted roots (and a `tier-3/` that never existed) and ran nowhere, was deleted on the owner's call.
