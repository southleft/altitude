---
title: Recipe
status: draft
summary: A Tier 3 token set naming the semantic roles several components wear together (form-control, overlay…). Assignable by consumers, never read by hand.
aliases: [hypertoken, tier 3, recipe slot]
related: [feature/token-architecture-v3, concept/component-token]
---

A recipe slot aliases a Tier 2 semantic token only. Recipes use Mortar's files and paths (`forms.json`, `recipe.form.control.@.border.color`). Components wear a recipe through a generated mixin, **one per unit** (the element it styles), with the unit's states nested inside it, as Mortar has one utility class per recipe ([[decision/tokens-mirror-mortar]]). A component passes `$states` to name where it marks each state, or gets the standard `[data-*]` selectors. Component source never writes `var(--al-recipe-…)`. A page assigns a slot to restyle every wearer at once (brands change primitives instead). Slots are never declared: [[decision/recipe-slots-are-never-declared]]. The Figma project calls the same thing a "hypertoken".

Before this project, "tier 3" in Altitude meant three theme-level aliases (header/body background, focus ring); those are dissolved into recipes.
