---
title: Recipe slots are never declared
status: draft
summary: Generated mixins read var(--al-recipe-<slot>, var(--al-semantic-…)); no stylesheet declares a slot, so the default re-resolves in a nested scheme.
code: [libs/al-web-components/styles/tokens/scripts/model-recipe.mjs, libs/al-web-components/styles/scripts/lib/recipes.mjs, libs/al-web-components/styles/scripts/gen-recipe-mixins.mjs, libs/al-web-components/styles/core/mixins/_recipes.scss, scripts/__tests__/recipe-browser.test.mjs, .altitude/RECIPES.md]
related: [concept/recipe, decision/primitives-are-private, feature/token-architecture-v3]
verified: 2026-12-10T13:50
---

**Chose** (TOK-13, 2026-12-03, unattended; issue #100 proposed declaring slots and re-declaring them in every mode block and axis rule): slots have no declaration anywhere. The generated mixin reads the slot with the semantic token as its fallback.

**Why:** a custom property declared as `var(--al-semantic-x)` on `:root` resolves on `:root` and inherits as a fixed value, so a nested `data-al-mode` subtree keeps the outer scheme's value. That is the focus-ring defect #101 describes. Re-declaring every slot wherever a target is re-declared would work but duplicates every mode block and axis rule. A fallback resolves at the wearer, so nesting works with nothing emitted. It is the same model as the Tier 4 component tokens.

**Cost:** `getComputedStyle(:root)` shows no recipe values; docs and the MCP read the recipe JSON. A colour slot a page assigns resolves where it is assigned, like any custom property.

**One exception:** a recipe axis's non-default modes (Mortar's appearance) are declared on `[data-al-<axis>]`, with island re-declaration: [[decision/recipe-axis-modes-declare-slots]]. The default mode follows this decision.

**Proof:** `pnpm test:recipes` checks, in Chromium on both bundles, the nested-scheme flip, a subtree assignment and a `:root` assignment.
