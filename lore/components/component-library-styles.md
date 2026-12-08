---
title: Component library styles
status: draft
summary: al-* component SCSS and the shared mixins they wear (recipes, typography, focus); written against semantic tokens and recipe mixins, wrapped in Tier 4 hooks by the build.
aliases: []
code: [libs/al-web-components/components, libs/al-web-components/styles/core/mixins, libs/sl-web-components/components, libs/al-web-components/motion, libs/al-web-components/controllers, libs/al-web-components/story-fixture, libs/al-web-components/schemas, libs/al-web-components/custom-elements.json, libs/al-web-components/fixtures, libs/sl-web-components, libs/al-web-components/vite.config.mjs, libs/al-web-components/cem-plugins, libs/al-web-components/plop]
depends_on: []
related: []
verified: 2026-12-07T11:54
---

# Component library styles

## Purpose
The styles of every `al-*` (and `sl-*`) component: per-component SCSS plus the shared mixins in `styles/core/mixins/` (typography presets, focus, form fields).

## How it works
- Components read semantic tokens (`--al-semantic-*`) and wear recipes through generated mixins (`styles/core/mixins/_recipes.scss`, [[concept/recipe]], [[decision/recipe-slots-are-never-declared]]). `al-focus`, `al-input` and `al-theme-typography-*` are built on the recipes.
- After Sass, the shared Vite PostCSS step (`vite-plugins/component-tokens.mjs`) wraps hookable declarations of enabled components in `--al-component-*` hooks ([[concept/component-token]], [[decision/component-token-names-from-bem]]).
- The motion runtime (`motion/`, `controllers/motion.ts`) falls back to `:root` semantic motion tokens.

## Boundaries
Token values and tiers: [[component/token-architecture-tooling]]. Apps that consume these components: [[component/example-and-site-apps]].

- The CEM lists every generated hook as a `cssProperties` entry (`cem-plugins/al-component-tokens.mjs`, reading `.altitude/component-tokens.json`); the plop template no longer suggests hand-written `@cssproperty` hooks.

## Gotchas

- A container that should shrink below its content's min-content width needs `minmax(0, 1fr)`, not `1fr`: `al-accordion-panel`'s body grid uses it so a wide `al-table` inside wraps instead of overflowing. `al-table` sizes to `min-content` (not `max-content`) and wraps only the columns marked `isWrapping`; `overflow-wrap: anywhere` crushed narrow columns, so wrapping cells use `break-word`.
- stylelint fails any read of a primitive, a recipe slot or a v2 token name (`scripts/stylelint/altitude-tiers.mjs`).
- Never write `--al-component-*` in source; the build generates it.
- A transition on `all` means a test must disable transitions before reading a computed colour after changing a token.
