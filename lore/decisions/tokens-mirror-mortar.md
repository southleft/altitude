---
title: Altitude's token tree mirrors Mortar's
status: draft
summary: Altitude's token tree mirrors Mortar's (withmortar/design-system) layout, vocabulary and recipes; Altitude and Southleft are themes in it.
code: [libs/al-web-components/styles/tokens/]
supersedes: [decision/extend-token-pipeline]
related: [feature/token-architecture-v3, concept/recipe, decision/brands-restate-tier-1, decision/axes-are-data-attributes]
verified: 2026-12-14T11:47
---

## Context
The owner compared v3 against Figma OSDS (`figma/osds`) and Mortar (`withmortar/design-system` 0.14.0) on 2026-12-08 and found weaker parity than expected. The audit (lore/log/2026-12-08-rebaseline-on-mortar.md) found:
- Mortar is OSDS with its own prefix (`mr`), its own themes, Tier 3 renamed "recipe", and one extra shape mode. Every other file, axis, slot and the Tier 4 grammar matches one to one.
- Altitude v3 borrowed the vocabulary but rebuilt the structure, which is where the drift came from:
  - its own file layout (`axis/<axis>/<mode>.json`)
  - "brand" where Mortar says "theme"
  - no text-size or appearance axis, and no accent or invert scheme
  - a thinner Tier 2 (no `layer`, no intent rungs, a shorter space ladder)
  - a different recipe set, worn as one mixin per state rather than one per recipe

The owner's framing: the easiest route would have been a new theme in that system, so make that the baseline.

## Decision
Mortar's token tree is the template. Wherever Mortar has a folder, file name, token path, axis, mode, recipe or slot, Altitude uses the same one. Altitude's own look and Southleft's are themes in it (`tier-01-primitive/theme/theme.<id>.json`, the "Tier 1 | Theme" Figma collection). The CSS prefix stays `al`.

Mortar's recipe consumption model is adopted: one wearable unit per recipe, with its states nested inside. That needs component states exposed as standard attributes (`data-disabled`, `data-invalid`, `data-checked`, `data-highlighted`, `data-readonly`). In Altitude the unit is a generated Sass mixin, not a PostCSS `@apply` class.

Altitude keeps what Mortar has no equivalent for: data-viz colours, breakpoints and the v2 compatibility names, which go in v4.

Adopted in part (owner, 2026-12-14): the appearance axis keeps four of Mortar's seven modes (default, outlined, elevated, surface). Gradient, gradient-radial and glass are not adopted, and the surface recipe drops their blur and gradient slots (owner, same day), so it is fill, edge, radius, shadows and inset. Restoring a mode means restoring those slots too; the recipe model still derives a gradient from `background.gradient.*` parts.

## Alternatives rejected
- **Keep extending the v3 structure toward parity piece by piece.** This is what produced the drift; there is no single reference to check against.
- **Port Mortar's `token-build.js` wholesale now.** Altitude's build outputs have consumers Mortar lacks: v2 alias names, per-project bundles, token-uuid metadata for the Figma sync, the digest and the MCP. Swapping the build is deferred until the tree matches, and is decided then with the outputs side by side.
- **Adopt OSDS rather than Mortar.** The trees are identical, but Mortar already uses "recipe" and the `--x-primitive/semantic/recipe/component-*` names Altitude ships.

## Consequences
- This supersedes [[decision/extend-token-pipeline]]'s premise that Altitude's structure stands apart. The Style Dictionary config stays as the build for now and learns the Mortar layout.
- [[decision/brands-restate-tier-1]] keeps its substance, but the file is now a theme.
- Each phase has to pass `check:token-equivalence`, which measures every `--al-*` custom property in Chromium. Layout moves must be zero visual change.
- Phase 5 (2026-12-09) added Mortar's remaining Tier 1–3 families and recipes on Altitude's conventions: primitives stay value-keyed (negative keys `neg-N`), shared semantic names keep Altitude's values, and Mortar's step-keyed primitive names are not copied. Recipe slots stay undeclared except a recipe axis's non-default modes ([[decision/recipe-axis-modes-declare-slots]]). The `scale.*` levers were left for the owner (lore/log/2026-12-08-rebaseline-on-mortar.md).
