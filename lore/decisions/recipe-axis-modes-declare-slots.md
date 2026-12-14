---
title: Recipe axis modes declare slots
status: draft
summary: A recipe axis (appearance) declares its non-default modes' slots on [data-al-<axis>] and re-declares them on axis islands; the default mode stays undeclared.
supersedes: []
depends_on: [decision/recipe-slots-are-never-declared, decision/axes-are-data-attributes]
related: [concept/recipe, decision/tokens-mirror-mortar]
code: [libs/al-web-components/styles/tokens/scripts/model-recipe.mjs, libs/al-web-components/styles/tokens/token-build.mjs, libs/al-web-components/styles/tokens/scripts/emit-resolver.mjs, libs/al-web-components/styles/tokens/scripts/model-layout.mjs, libs/al-web-components/styles/tokens/tier-03-recipe/appearance/]
verified: 2026-12-14T11:56
---

# Recipe axis modes declare slots

## Context
Phase 5 of the Mortar rebaseline adds Mortar's appearance axis: one surface recipe in four modes (default, outlined, surface, elevated; the owner cut gradient, gradient-radial and glass on 2026-12-14), each a file `tier-03-recipe/appearance/appearance.<mode>.json` stating every `recipe.surface.*` slot. A mode has to reach every surface inside the element carrying `data-al-appearance`, and a generated mixin's fallback can only hold ONE mode's values. [[decision/recipe-slots-are-never-declared]] keeps slots undeclared so a colour resolves at the wearer and flips in a nested scheme.

## Decision
(Unattended, 2026-12-09; owner to review.)
- The **default mode is the recipe**: the mixin `al-recipe-surface` reads each slot with the default mode's semantic target as its fallback, exactly like every other recipe. Nothing declares it; `data-al-appearance="default"` declares the slots `initial`, which resets a region to those fallbacks.
- **Every other mode declares the slots** on `[data-al-appearance='<mode>']` in each project bundle, as `var(--al-semantic-…)` (never reading itself), plus the derived `--al-recipe-surface-background-image`.
- A declared colour resolves where it is declared, so each mode is **re-declared on islands**: `:where([data-al-appearance='<mode>']) :is([data-al-mode], [data-al-density], …):not([data-al-appearance])`. An element inside the region that resets another axis gets the slots resolved in its own values. This is Mortar's own region model for its recipe axis.

## Alternatives rejected
- Keep slots undeclared and branch at the wearer (`[data-al-appearance='x'] &` in the mixin): any ancestor appearance matches, so the nearest one does not win, and every wearer's CSS grows by every mode.
- Style queries on a mode custom property: not in every browser Altitude supports.
- Declaring the default mode on `:root`: the nested-scheme defect the parent decision exists to avoid.

## Consequences
- Known limit, as in Mortar: two different appearance modes nested ABOVE one island resolve by source order, not nearness.
- A page that assigns a `--al-recipe-surface-*` slot on `:root` is overridden inside any non-default appearance region (the mode chooses there).
- The resolver carries the axis as a modifier; `check:resolver` compares each declared slot with its own declaration, and the default with its semantic target.
