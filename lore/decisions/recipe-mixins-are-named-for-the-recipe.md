---
title: Recipe mixins are named for the recipe
status: draft
summary: A recipe is worn only through its own generated mixin, al-recipe-<recipe>(); no wrapper mixins; type utilities are .al-u-recipe-typography-*.
aliases: [al-recipe mixin, type preset mixin]
supersedes: []
depends_on: [decision/typography-lives-in-the-recipe-tier, decision/recipe-slots-are-never-declared]
related: [concept/recipe, component/component-library-styles]
code: [libs/al-web-components/styles/tokens/scripts/model-recipe.mjs, libs/al-web-components/styles/core/mixins, libs/al-web-components/styles/core/utilities/typography.scss]
verified: 2026-12-10T13:50
---

# Recipe mixins are named for the recipe

## Context
Components wore the recipes through hand-written wrappers with other names: `al-theme-typography-*` (and the v2 alias `al-typography-preset-*`) over the generated `al-recipe-typography-*`, `al-focus` / `al-focus-inset` over `al-recipe-focus-ring[-inset]`, and `al-input()` over the form-control recipes plus a `line-height: 1` override. The utilities were `.al-u-theme-typography-*` and `.al-typography-preset-*`. The owner asked (2026-12-10) for one name per recipe across tokens, mixins and utilities.

## Decision
**Chose** (Kelsey, 2026-12-10): the mixin keeps the token prefix, `al-recipe-<recipe>()`, so one search finds `--al-recipe-form-control-*`, `al-recipe-form-control()` and `.al-u-recipe-typography-*`.
- Every wrapper is gone. A typography mixin is the whole preset, generated (`TYPE_PRESET` in `model-recipe.mjs`): the font reset, the scale, the default weight, and the step-down below md (`$responsive: false` keeps the scale). `-<weight>` wears the preset, then the weight.
- `$font: <hook>` makes a preset emit its scale as one `font` shorthand that a v2 shorthand hook can replace. Only text-block uses it (`--al-text-block-font`), so its Tier 4 longhand hooks are not shadowed by a shorthand.
- Text fields include `al-recipe-typography-body-sm`, `al-recipe-form-control($al-field-hooks, $al-field-states)` and `al-recipe-form-control-text` beside `al-field`, which carries only the structure no token states and the focus halo.
- `.al-u-recipe-typography-<preset>[-bold]` is the one type utility (overline and code have one weight each, so no `-bold`; added 2026-12-10). `.al-typography-preset-*` is deleted. The `--al-typography-preset-*` and `--al-theme-typography-*` custom properties stay until #111.
- A `code` role (`code.xs`, `code.sm`: mono family, the size atoms) joins the typography recipe, as Mortar has, for values that change in place (input-stepper, range bubble).

## Alternatives rejected
- `al-form-control()` (no `recipe-`): shorter, but the mixin would no longer match its tokens or utility in a search.
- Keeping `al-input()` under a recipe-like name: it wore three recipes and overrode the type, so the name hid what the field wears.

## Consequences
- Type in a component comes from a preset mixin, never from a typography atom. The overrides that went (button sizes, chip, toast, menu-item, link, tab, toggle-button, badge, input-stepper, avatar, range, field `line-height: 1`) were measured story by story. The visible changes: text-only toasts are 8px taller (the 20px body-xs line), toggle-button is 1-2px wider (the bold preset's tracking), and the range bubble is mono.
- A new preset is a recipe JSON change plus `pnpm tokens:recipes`. The generator, not a hand-written file, owns preset composition.
