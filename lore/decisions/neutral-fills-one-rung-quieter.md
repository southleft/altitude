---
title: Neutral fills one rung quieter
status: draft
summary: Component neutral fills read one rung quieter than the v2 rename gave them (strong → @, stronger → strong) in both schemes; the toggle track is the one exception and stays on strong.
supersedes: []
depends_on: [decision/surfaces-read-layer-tokens, decision/theme-axes-follow-mortar]
related: [decision/tokens-mirror-mortar]
code: [libs/al-web-components/components, libs/sl-web-components/components, libs/al-web-components/styles/tokens/tier-03-recipe/surface-overlay-panel.json, libs/al-web-components/styles/tokens/tier-03-recipe/forms.json]
verified: 2026-12-14T15:40
---

# Neutral fills one rung quieter

## Context
The v2 → v3 rename (TOK-10) mapped `--al-theme-color-background-neutral-strong` to `background.strong` and `neutral-bold` to `background.stronger` by name. After the Mortar reorder ([[decision/theme-axes-follow-mortar]]) those names sit one rung darker in light, so every component fill landed one shade darker than the old site (avatar 213 → 189, tooltip and date-picker popup 241 → 213). Dark matched the old site. Component QA, 2026-12-14.

## Decision
**Chose** (owner): fix it one rung quieter in **both** schemes. The owner's model: dark is the inverse of light; only the layer tokens differ per scheme ([[decision/surfaces-read-layer-tokens]]).
- Every component read of `background.strong` became `background` (@), every `background.stronger` became `background.strong` (32 and 5 reads across al and sl components), and the recipe slots that read `strong` (overlay-panel item hover and highlighted, the selection halo) became `@`.
- Light now matches the old site's fills exactly; dark fills are one rung quieter than before.
- **Exception:** the toggle track stays on `background.strong`. On `@` it matched the light page and the dark card and only the knob showed, which is how the old site rendered it too.

## Consequences
- Measured after the change (fill vs the first opaque surface behind it, both schemes, 26 component demos): no fill disappears except the neutral chip on the light page, which has an edge.
- Hover and selected fills on `@` sit on the same colour as the light page and the dark card; on those surfaces they rely on their edge or ink. Re-check in the next state-aware sweep.
