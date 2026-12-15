---
title: Recipe
status: draft
summary: A Tier 3 token set naming the semantic roles several components wear together (form-control, overlay…). Assignable by consumers, never read by hand.
aliases: [tier 3, recipe slot]
related: [feature/token-architecture-v3, concept/component-token]
verified: 2026-12-09T12:55
---

A recipe slot aliases a Tier 2 semantic token only. Recipes use Mortar's files and paths (`forms.json`, `recipe.form.control.@.border.color`). Components wear a recipe through a generated mixin, **one per unit** (the element it styles), with the unit's states nested inside it, as Mortar has one utility class per recipe ([[decision/tokens-mirror-mortar]]). The component reflects its states on that element as the standard `data-*` attributes (`data-invalid`, `data-disabled`, `data-checked`, `data-indeterminate`, `data-selected`, `data-highlighted`, `data-readonly`), so each state takes the standard selector, in one order for every wearer (`STATE_ORDER` in `styles/tokens/scripts/model-recipe.mjs`: hover < focus < invalid < readonly < disabled, owner decision 2026-12-09); `$states` is kept only for a pseudo-class guard of its own or `null`, and never orders. Component source never writes `var(--al-recipe-…)`. A page assigns a slot to restyle every wearer at once (brands change primitives instead). Slots are never declared: [[decision/recipe-slots-are-never-declared]]. The Figma project calls the same thing a "hypertoken".

A recipe can have modes: the surface recipe is switched by the appearance axis (`data-al-appearance`, seven modes, Mortar's), whose default mode is the recipe and whose other modes are declared on the attribute ([[decision/recipe-axis-modes-declare-slots]]). Canvas and the eight motion recipes are plain recipes.

Before this project, "tier 3" in Altitude meant three theme-level aliases (header/body background, focus ring); those are dissolved into recipes.
