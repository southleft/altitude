---
title: Docs text wears type recipes
status: draft
summary: Every docs rule styles text with `@include al-recipe-typography-<preset>`; the docs' southleft.com look is recipe slot assignments on the shell (Southleft faces everywhere), reset to `initial` on specimens; check:docs-type holds it.
supersedes: []
depends_on: [decision/kicker-is-mortars-name, decision/recipe-mixins-are-named-for-the-recipe]
related: [decision/docs-navigation-follows-atomic-design, concept/recipe]
code: [apps/docs/src/styles/docs.scss, apps/docs/astro.config.mjs, scripts/check-docs-type.mjs]
verified: 2026-12-14T18:30
---

# Docs text wears type recipes

## Context
An audit (2026-12-14) found ~165 hand-assembled type declarations in the docs styles (font shorthands built from separate size, weight and family tokens, the docs' own `t-*` classes, a few raw px/em values) and only two uses of the recipe utilities. Hand-assembled type follows token changes but not recipe changes. The owner asked for the docs to use everything from the design system, recipes included, with the docs' own look done through overrides, and the main type based on southleft.com.

## Decision
**Chose** (owner, 2026-12-14):
- Docs styles are Sass and wear the library's recipe mixins exactly as components do: `astro.config.mjs` adds the library's `styles/` folder as a Sass load path, so a rule writes `@use 'core/mixins/recipes' as *; … @include al-recipe-typography-kicker-xs-semibold;`. `docs.css` became `docs.scss`; component style blocks are `lang="scss"`. Each rule keeps its size role and weight by picking the matching preset.
- The docs' look is recipe slot assignments on `.shell`, generated from one Sass map: the Southleft faces for every role whatever system is shown (owner: "Southleft fonts everywhere": Agrandir for display and heading, IBM Plex Sans for body, IBM Plex Mono for kicker and code, as southleft.com) and southleft.com's tighter display tracking. `al-*` chrome in the shell reads the same slots, so it follows.
- Specimens show the design system's own type: `[data-pg-mount]` and `[data-docs-specimen]` (Tokens-table samples, the Overview "Aa", Utilities demos) reset the same slots to `initial`, so every recipe falls back to the system's token.
- Exceptions, named in `scripts/check-docs-type.mjs`: the logo wordmark, the Tokens-table specimens (`.ex-text`, `.ex-text--sm`), and the Overview hero's fluid size, which is a slot assignment on its own element.

## Consequences
- `check:docs-type` (fast gate, CI) fails on any hand-set font, font-size, font-weight, line-height, letter-spacing or font-family in docs styles outside `@font-face`, `inherit` and the exceptions.
- Changing a recipe now changes the docs; changing the docs' look means editing the slot map in `docs.scss`.
