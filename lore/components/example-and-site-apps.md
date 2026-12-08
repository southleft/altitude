---
title: Example and site apps
status: draft
summary: Apps that consume Altitude: docs site, southleft.com, framework fixtures (angular, astro, react, svelte, ssr, mfe, web-components) and the parked home app; they read semantic tokens only.
aliases: []
code: [apps]
depends_on: []
related: []
verified: 2026-12-07T15:20
---

# Example and site apps

## Purpose
Apps that consume Altitude: the docs site (`apps/docs`, deployed), southleft.com (`apps/southleft`), framework fixtures (angular, astro, react, svelte, ssr, mfe, web-components) and the parked `apps/home`.

## How it works
Apps load `css/main.css` then a project bundle and read semantic tokens. Plain-CSS type is built from the role tokens `semantic.typography.<role>.<size>.*` (no v2 shorthand names).

The docs site presents tokens by tier (issue #110): `apps/docs/src/lib/token-tiers.mjs` reads the DTCG tree (paths with `@`, scheme and axis ownership), the project bundle (values), `_recipes.scss` (mixins), component SCSS (recipe wearers), `.altitude/component-tokens.json` (Tier 4 hooks) and the rename map (to keep v2 names out of what it teaches). Foundations follows the Figma Studio's tier tree without nesting (2026-12-08; nested accordions with left rules read as confusing): the four tiers are `al-tabs`; each tab is an `al-layout` grid of a sticky index (families, and their groups for tiers 1–3) beside the families as headings over their tables. The library has no tree or expandable-row component, so this is the shape. `al-tabs` / `al-tab` / `al-tab-panel` are registered by `ThemeRuntime.astro` for that reason. One client-side filter covers every row's names and values (`data-q`), hides empty groups, families and index entries, recounts each tab and moves to the first tab with a match. Every table in it is `TokenTable.astro`, the same Token · Value · Example columns in every tier (value per scheme or per axis mode with its alias inline; the example picked by `exampleKind()` / `exampleKindOfProperty()` from what the token is for, every family covered: line-height, z-index planes, duration track, easing curve, transition, shadow parts, outline offset). Hook values are shown resolved, not as their authored `var()` chain: each chain is followed through this bundle's semantic and primitive tokens, and a component's own variable (`--al-toggle-width`) reads its default from the component SCSS (`componentLocals()`); the token it lands on is the alias. A value nothing resolves would say "set inside the component" (none do today). Gotcha: a `<td>` must stay `display: table-cell`; the labelled-value grid lives on a wrapper inside it, or the row rules break. Gotcha: `projectBundle()` in `lib/tokens.mjs` must not treat an axis rule as the base because its selector names `:root` (the reduced-motion block made every duration read 0s). `/recipes` lists every slot, each component page a "Component tokens" table, and `llms-tokens.txt` lists v2 names only in a "do not write" appendix.

The docs chrome has no palette of its own (2026-12-04): `Shell.astro` links `main.css` and then `project/<id>.css` in `<head>` (linked, not imported, because Astro appends bundled CSS last), sets `data-al-mode` on `<html>` beside `data-theme`, and every rule reads `--al-semantic-*` directly. Code blocks are `<pre data-al-mode="dark">`: the dark scheme applied to the region, not an inverse token. Spacing, type, tracking and radius read the semantic ladders too (2026-12-04): canvas px values were snapped to the nearest rung (ties to the larger), so the chrome follows density. Exceptions: ±1px hairline nudges and the hero's fluid `clamp(44px, 6.2vw, 74px)`, which is larger than the type ladder's 48px top. A gear button in the sidebar opens `SettingsPanel.astro`, an `al-drawer` of `al-select`s for design system (navigates), colour scheme and the four axes; it sets them on the shell `<al-theme data-brand-host>`, which carries no `data-al-project` (that rule would outrank the axis rules), and persists them in localStorage (`al-docs-theme`, `al-docs-axes`). The shell host renders `density="compact"`, so the docs are compact by default (2026-12-07). The drawer reads the host's server-rendered axes as its defaults, and picking "Default" removes the attribute.

The docs chrome is built from `al-*` components (2026-12-04): headings, buttons, links, breadcrumbs, badges, cards, the theme toggle, filters (`al-toggle-button`, `al-input`, `al-checkbox`), the Pagefind search (`al-search`), sidebar rows (`al-list-item`), collapsible sections (`al-accordion-panel`) and every reference table. Tables go through `DocsTable.astro`, one `<al-table>` from JSON columns and rows; prose columns set `isWrapping`, and gate markers (`data-a11y-contrast`, `data-parity-disagreements`) sit on the host. Still hand-built, on purpose: specimen tables (colour ramps, type, token swatches, utility previews), the recipe rules (prose with inline code and links), colour swatches, icon and motion tiles, code blocks, the logo link and the overview's split art. `ThemeRuntime.astro` registers every element the chrome uses. In Astro, pass booleans as `{x || undefined}`: `isActive={false}` renders `isActive="false"`, which counts as set.

## Boundaries
Component styles: [[component/component-library-styles]]. Tokens: [[component/token-architecture-tooling]].

## Gotchas
- The docs read token data from the token build's own output (`libs/al-web-components/styles/dist/`, refreshed by `build:tokens`), not the package `dist/css/` copy (full library build only). In dev, the `al-docs-tokens` Vite plugin (astro.config.mjs) serves `/docs/project/<id>.css` from `styles/dist-v5/`, and re-runs `build:tokens` + reloads on any token JSON save. `public/project/*.css` is only the production build's copy (2026-12-07: a stale copy there was why the dev site disagreed with the JSON). Editing `astro.config.mjs` needs a dev-server restart.
- The Southleft site reads colour primitives on purpose (fixed art palette) under one reasoned stylelint disable; moving it to scheme-scoped semantics is #115.
- Build with the `.nvmrc` Node (22.22.3). The root `node_modules` was reinstalled clean on 2026-12-04; stale npm-era packages there had broken the docs prerender.
- `apps/enhance` (retired) and `apps/open-pencil` (separate Bun workspace) are skipped by the token codemod.
- `apps/enhance` and `apps/knapsack` are retired: only local leftovers remain, gitignored and ESLint-ignored (2026-12-07). The lore setup commit had swept Enhance's built `index.mjs` into git, and it carried every one of the branch's 272 lint errors.
