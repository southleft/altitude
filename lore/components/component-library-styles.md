---
title: Component library styles
status: draft
summary: al-* component SCSS and the shared mixins they wear (recipes, typography, focus); written against semantic tokens and recipe mixins, wrapped in Tier 4 hooks by the build.
aliases: []
code: [libs/al-web-components/components, libs/al-web-components/styles/core/mixins, libs/sl-web-components/components, libs/al-web-components/motion, libs/al-web-components/controllers, libs/al-web-components/story-fixture, libs/al-web-components/schemas, libs/al-web-components/custom-elements.json, libs/al-web-components/fixtures, libs/sl-web-components, libs/al-web-components/vite.config.mjs, libs/al-web-components/cem-plugins, libs/al-web-components/plop, libs/al-web-components/styles/core, libs/al-web-components/styles/docs.scss, libs/al-web-components/styles/main.scss]
depends_on: []
related: []
verified: 2026-12-14T17:03
---

# Component library styles

## Purpose
The styles of every `al-*` (and `sl-*`) component: per-component SCSS plus the shared mixins in `styles/core/mixins/` (typography presets, focus, form fields).

## How it works
- Components read semantic tokens (`--al-semantic-*`) and wear recipes through generated mixins (`styles/core/mixins/_recipes.scss`, [[concept/recipe]], [[decision/recipe-slots-are-never-declared]]). Components include the recipe mixins themselves (`al-recipe-focus-ring`, `al-recipe-typography-*`, `al-recipe-form-control`); there are no wrapper mixins ([[decision/recipe-mixins-are-named-for-the-recipe]]). Type comes only from a preset mixin, never from a typography atom.
- After Sass, the shared Vite PostCSS step (`vite-plugins/component-tokens.mjs`) wraps hookable declarations of enabled components in `--al-component-*` hooks ([[concept/component-token]], [[decision/component-token-names-from-bem]]).
- The motion runtime (`motion/`, `controllers/motion.ts`) falls back to `:root` semantic motion tokens.

## Boundaries
Token values and tiers: [[component/token-architecture-tooling]]. Apps that consume these components: [[component/example-and-site-apps]].

- The CEM lists every generated hook as a `cssProperties` entry (`cem-plugins/al-component-tokens.mjs`, reading `.altitude/component-tokens.json`); the plop template no longer suggests hand-written `@cssproperty` hooks.

## Gotchas

- A recipe wearer reflects its states as `data-*` attributes on the element the recipe styles (checkbox and radio on the drawn box, though only invalid is styled from it yet; input-stepper on `__body`, `<al-menu-item>` on the inner link or button), beside the existing classes and ARIA, which stay. A state that only lived in an ancestor class (`.al-is-error &`) or a sibling input (`:checked + &`) has no recipe styling until the element carries the attribute. `components/input/recipe-state-attributes.test.ts` holds the reflection.
- Tier 4 hook names are read from the attributes as from the classes (`[data-invalid]` is `error`), so moving a wearer keeps every hook name; check `.altitude/component-tokens.json` for renames after any selector change. Checkbox and radio stay styled on the native input's states (`:checked + &`, `:disabled`), with no `data-*` move and no hook renames: owner decision 2026-12-09, since the attribute would rename their public hooks.
- Every wearer gets the recipe model's one state order (`STATE_ORDER`: hover < focus < invalid < readonly < disabled; owner decision 2026-12-09), so no component orders its states. Wearers that still pass `$states` say why in a comment: the text fields' `$al-field-states` (hover/focus guards, and invalid's hover arm because its hover outranks `[data-invalid]`), input-stepper (hover guard), button and link (they dim themselves, so disabled is null), command-palette (the pointer moves the highlight, so hover is null) and time-selector-list (an active time keeps its fill, so selected-hover is null).

- A container that should shrink below its content's min-content width needs `minmax(0, 1fr)`, not `1fr`: `al-accordion-panel`'s body grid uses it so a wide `al-table` inside wraps instead of overflowing. `al-table` sizes to `min-content` (not `max-content`) and wraps only the columns marked `isWrapping`; `overflow-wrap: anywhere` crushed narrow columns, so wrapping cells use `break-word`.
- stylelint fails any read of a primitive, a recipe slot or a v2 token name (`scripts/stylelint/altitude-tiers.mjs`).
- Never write `--al-component-*` in source; the build generates it.
- A transition on `all` means a test must disable transitions before reading a computed colour after changing a token.
