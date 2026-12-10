# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Altitude is a design system created by Southleft.com. Documentation is generated from the code and published at [altitude.pages.dev/docs](https://altitude.pages.dev/docs) (source: `apps/docs`).

This is a monorepo using **pnpm workspaces** (pnpm 9, Node 22 LTS) with two main library packages (`@southleft/al-web-components` and `@southleft/al-react`), the Southleft brand layer (`@southleft/sl-web-components`, `libs/sl-web-components`), the MCP server (`@southleft/altitude-mcp`, `libs/altitude-mcp`), and the apps in `apps/`: `docs` (the documentation site — the deployed product surface), `southleft` (southleft.com, the reference consumer of the brand layer), the example fixtures `angular`, `astro` (replaced the retired Enhance fixture), `mfe` (micro-frontend/versioned-registry fixture), `react`, `ssr`, `svelte` and `web-components` (vanilla), plus `home` (the old homepage — PARKED 2026-08-27: not in `build:all`, not deployed; the site root redirects to `/docs/`) and `open-pencil` (the OpenPencil canvas editor — a separate Bun workspace excluded in `pnpm-workspace.yaml`, built last and soft by `build:app-open-pencil`). Workspace filter names are `al-app-*` (e.g. `pnpm --filter al-app-astro`). (The Knapsack app was retired 2026-08-24 — see `.mm/notes/`.)

Toolchain: **Vite 7** (`^7.1.12` in both libraries) for the library and story-fixture builds, **Sass 1.101** (modern compiler API, `@use`/`@forward` modules), **Lit 3.3**, **React 19**, and **ESLint 9** flat config + typescript-eslint 8.

## Key Development Commands

- Start a workspace: `pnpm --filter WORKSPACE_NAME start` — e.g. `pnpm --filter al-app-react start` (likewise `al-app-angular`, `al-app-svelte`)
- Altitude MCP (streamable-HTTP): `pnpm --filter @southleft/al-web-components start` — port 6017
  (`POST /mcp`, `GET /parity.json`, `GET /healthz`). Storybook was retired 2026-08-25; there is no `start:sb`.
- React wrapper tests: `pnpm --filter @southleft/al-react start` (runs vitest, react project)
- Build all: `pnpm run build:all`. Libraries: `pnpm run build` (@southleft/al-web-components, then
  @southleft/sl-web-components, then @southleft/al-react). One workspace: `pnpm --filter WORKSPACE_NAME build`.
  The story fixture (the isolated render surface that replaced Storybook): `pnpm run build:story-fixture`
- New component: `pnpm --filter @southleft/al-web-components plop`, then `pnpm --filter @southleft/al-react plop`
- Test: `pnpm test:vrt`, `pnpm gate:self-test`, `pnpm lint`; every gate: AGENTS.md § "How to verify your change"

### Figma work — load the skill FIRST, and verify by eye

**Before ANY Figma generation or repair, load the matching skill.** Each encodes ~15 traps that
have already cost real debugging:

| Doing | Load |
|---|---|
| Generating a component set from code | `altitude-figma-generate` |
| Fixing ONE wrong fact in an existing set | `altitude-figma-repair` (NOT generate — regenerating mints a new node id and orphans every instance) |
| Hand-repairing the library, token audits | `altitude-figma-sync` |
| A page/section from a real rendered route | `altitude-figma-snippet` |

`.altitude/FIGMA-CLEANLINESS.md` is binding for all of them, and
`.altitude/contracts/COVERAGE.md` says whether a component can be generated at all —
read it before starting, not after a confusing result.

**A structure dump is not a screenshot.** `generate-figma.mjs` exports a verification PNG on
every run (`<sync>/generated-shots/<tag>.png`) and exits NON-ZERO on any unresolved
`missingVars`, because a session read a green exit as success while the set rendered its nested
buttons overlapping into illegible text from a fully populated, correctly nested node tree. Look
at the PNG, and check the component against a real surface (local app, `apps/docs`, or the live
site).

**Confirm the target file before writing.** Two files are routinely connected at
once, and `figma_get_status` has reported the WRONG one as active. Pin with
`figma_navigate({lock: true})` and verify positively
from inside the sandbox (`figma.root.name` + `figma.fileKey` against
`.altitude/ds-projects.json`) — the open file must BE the target, never merely
"not a known decoy". The lock releases silently when that file disconnects.

### Figma ↔ code parity
- The live surfaces: the `altitude_check_parity` MCP tool and `audit_component_parity` MCP
  prompt (green = 1:1 with Figma, yellow = that side drifted, red = missing on the other side,
  each entry carrying a ready-to-paste `aiPrompt`), `GET /parity.json`, and each docs page's
  read-only `ParityPanel` (reconciliation is agent-driven via the MCP tool, not a docs-page button).
- **Parity is multi-project:** each design system is checked against its own Figma file
  (`.altitude/ds-projects.json`; `altitude` is the default, `southleft` targets the "Southleft V5"
  file). Select with `--project <id>` on any parity CLI, or `DS_PROJECT`. Manifests, engine and the
  `parity:*` commands: `.altitude/PARITY.md`, `.altitude/DS-PROJECTS.md`.

## Architecture

### Component Libraries

**@southleft/al-web-components** (`libs/al-web-components/`): Lit 3.3 web components, all
extending the `ALElement` base class. Each lives in `components/[component-name]/` with `.ts`
(logic), `.scss` (styles) and `.stories.ts` (CSF stories — read by the story fixture, the docs
site's examples and the MCP; most existing files still use CSF2 `Template.bind({})`, write new
ones as CSF3 objects). Global styles and design tokens are in `styles/`. Cascade layers:
`@layer al.reset, al.base, al.theme, al.component, al.override` — declared once in
`styles/core/layers.scss`.

**@southleft/al-react** (`libs/al-react/`): React 19 wrappers using `@lit/react`, wrapping the
web components through a `workspace:*` dep. Each lives in `src/components/[ComponentName]/` with
`<Name>.tsx` (component) and `index.tsx` (barrel). This package ships **no story files** — the
`.stories.tsx` files went with Storybook's retirement (2026-08-25), and the React plop generator
no longer emits one.

### Design Tokens
- **Edit `libs/al-web-components/styles/tokens-dtcg/**.json`** — the tracked, hand-authored
  **DTCG 2025.10** tree (read via `cli/lib/token-value.mjs`), the only token source and public API (the
  `./tokens-dtcg/*` subpath export). The legacy Tokens Studio tree and
  `scripts/convert-tokens-to-dtcg.js` were **deleted**. Figma Variables are generated
  FROM these tokens (`pnpm run parity:tokens-plan`, renaming variables in place), never the reverse.
- **Every token carries two types:** `$type` (the DTCG type, deliberately coarse — `sizing`,
  `spacing`, `borderRadius`, `borderWidth`, `fontSizes` and `lineHeights` all collapse to
  `dimension`) and `$extensions["org.altitude.token"].cssType` (the CSS surface it is authored for,
  **not** recoverable from `$type`; it drives the `cssProperties` allow-list). Use `authoredType()`
  for what a token is FOR, `dtcgType()` for standards conformance (`scripts/lib/dtcg-token.mjs`);
  backwards silently degrades every `dimension`-collapsed token (`.altitude/TOKENS.md` § "The two
  types every token carries").
- Adding a token by hand: set `$value`, `$type` **and** the `cssType` extension, then run
  `pnpm run generate:token-metadata` to fill in the derived metadata.
- Built via **Style Dictionary v5** to CSS custom properties, JSON and TypeScript types. Tiers:
  tier-1 primitives (a brand is one file, `theme/theme.<brand>.json`: ramps plus overlays), tier-2
  semantic (plus `color-scheme/` and `axis/` mode files), tier-3 recipes, tier-4 generated hooks.
- `.altitude/TOKENS.md` (§ Overview, the stage-by-stage table) and `llms.txt` (the consumer-facing
  view) must keep naming `tokens-dtcg/` as the source, as this section does.

### Theming
- **A design system is a stylesheet, not an attribute.** Each system ships one bundle,
  `@southleft/al-web-components/project/<id>.css` (where it is emitted: `.altitude/BRANDS.md`),
  carrying the default mode — dark — in full on `:root, [data-al-theme='<id>']`, plus
  `[data-al-color-scheme='light']` / `[data-al-color-scheme='dark']` deltas. `<al-theme>`'s `brand` attribute
  was removed on 2026-09-10 (#42); the CEM has no `brand` and the validator rejects it.
- **Attribute names match the token tree** (2026-12-10): `data-al-color-scheme` (was
  `data-al-mode`, the `color-scheme/` collection) and `data-al-theme` (was `data-al-project`, the
  `theme/` files). The bundle emits every rule under both names and `<al-theme>` writes both
  mirrors, so the v2 names work through v3 (removed in v4); `<al-theme color-scheme>` replaces the
  deprecated `mode` prop. Write the new names (`MIGRATION.md` § 13).
- A page loads `css/main.css` **first**, then the project bundle: both declare tokens on `:root`
  at the same specificity, so the later file wins (reversed, a Southleft page renders Altitude's
  type, radii and dark colours — measured 2026-11-29). The page also sets `data-al-color-scheme` on
  `<html>`, since `<al-theme>` does not repaint the page background.
- **Every axis is a `data-al-<axis>` attribute** (color-scheme, density, text-size, contrast, motion, shape) that
  any element can carry, selected by project-bundle rules generated from
  `tokens-dtcg/tier-02-semantic/<axis>/<axis>.<mode>.json`. `<al-theme>` (`display: contents`) is
  the typed wrapper: no palette, no axis CSS, it mirrors each prop to `data-al-<axis>` (#117).
  Density moves the whole space ladder and control heights; contrast slides the surface window
  one rung (both as in Mortar). Unset inherits; `default` resets (`.altitude/AXES.md` §2).
- **One design system per page.** The `[data-al-color-scheme]` blocks are not scoped by project: with two
  bundles loaded, the later one supplies the colour-scheme values for every subtree (measured 2026-11-29).
  An element carrying `data-al-theme` without a scheme restarts that system in its default (dark) scheme.
- Proof: `pnpm test:scoped-theming` (writes `.altitude/visual-compare/brands.scoped.png`);
  cross-system identity: `pnpm test:brands` / `pnpm brands:compare`. Depth: `MIGRATION.md` §1,
  `.altitude/AXES.md`, and `.altitude/BRANDS.md` (what a brand token set may override; adding one).

### Component Patterns
- Props via Lit `@property accessor foo: T`; events via `this.dispatch({ eventName, detailObj })`;
  slot-based content projection; style modifiers through the `styleModifier` prop; theme support via
  CSS custom properties; SCSS imported as `import styles from './X.scss'` (Vite rewrites to `?inline`).
- **Arrangement belongs to `<al-layout>`, not to new components.** `al-layout` is the single layout
  primitive (`direction`, `gap`, `align`, `justify`, `wrap`, `grow`, `responsive`, `fullHeight`,
  `noCollapse`, plus the `constrained` / `grid` / `bento` variants with `size` / `gutter` / `columns`).
  A new component **or page section** nests slotted content in `<al-layout>` instead of adding its
  own `orientation`/`gap`/`alignment` prop or hand-rolling flex/grid for slotted children. **Do not
  create new `*-group` wrapper components** — a wrapper that owns no behavior, ARIA relationship, or
  state is `<al-layout>` with props; `checkbox-group` and `radio-group` survive for their semantics
  (fieldset / legend, roving keyboard selection). The removed wrappers and `sidebar-*` variants:
  "Arrangement vs. semantics" in AGENTS.md.

### Registry (T4.6)
- `registerAltitude({ mode }, elements)` is the explicit API: `stable` — plain tags (`al-button`),
  the default for new apps; `versioned` — suffixed tags (`al-button-1-2-3`) for micro-frontends /
  multi-version coexistence; `manual` — the caller owns `customElements.define` (tests / SSR).
- Three consumer registration paths (`.altitude/REGISTRATION.md` has the full model): template
  frameworks set `window.alAutoRegistry = true` **inline in `<head>`** so deep imports
  self-register; React apps skip the flag (every `@southleft/al-react` wrapper registers its element
  with a version suffix); micro-frontends skip it and call
  `registerAltitude({ mode: 'versioned', suffix: '1-0-0' }, [[ALButton.el, ALButton], …])` — both
  the `suffix` and the `elements` list are required (no suffix throws in dev and registers nothing
  in prod, `directives/register.ts`), and the markup then uses the suffixed tags.
- The flag is load-bearing, not a boot convenience: each component's self-registration guard reads
  it at module evaluation, and composites read it again when constructed to pick their
  sub-components' suffix.

### SSR (T5.2)
- `@lit-labs/ssr` with Declarative Shadow DOM; `apps/ssr/` is the reference fixture. `.altitude/SSR.md`
  has the browser matrix and the four-step DSD hydration sequence (template parse → inline
  registry flag → `customElements.define` upgrade → `data-hydration` flip).
- `<al-theme>`'s DSD template carries no palette or axis CSS (#42, #117). A no-JavaScript page
  must serialize each `data-al-<axis>` beside its prop, because the host writes those mirrors
  in a JavaScript lifecycle (`apps/ssr/scripts/build.mjs`).

### Deployments
Cloudflare Pages deploys automatically on PR/merge to main; production is https://altitude.pages.dev.
All workspaces build to the root `/dist` folder.

## Important Implementation Details

- `ALElement` provides event dispatching, slot checking and theme integration; all web components
  use shadow DOM with adopted stylesheets for theming.
- `ALElement.connectedCallback()` adopts the shared utility CSS (`styles/shadow-utilities.scss` →
  `.al-u-*` classes) into every shadow root, so utility classes passed via `styleModifier` work
  without the entire main.scss. The sheet is built once by the module-private
  `getSharedThemeSheet()` in `components/ALElement.ts` and exposed as `this.getGlobalStyles()`.
- The React components are auto-generated wrappers that forward props and events to the web
  components.

## Repo hygiene — search scoping

`.claude/worktrees/` contains full session worktrees and stale directory snapshots of the entire
repo. **Scope all searches to `apps/`, `libs/`, `scripts/`, `functions/`, `.altitude/`, and
`.claude/` (skills/agents/commands — but never `.claude/worktrees/`)** —
an unscoped grep returns duplicated hits from those mirrors and makes findings look like new code.
Do not delete worktrees without checking `git worktree list` and dirty state first; some belong to
live sessions.

## Plan + status

- `.altitude/history/NEXT-GEN-UPGRADE-PLAN.md` — the v2 refactor plan (P0–P6), **COMPLETE
  2026-06-16 and archived**: read it for the *why*, never as a live instruction. There is no active
  phase; the standing rules are G1–G8 in `AGENTS.md`, the agent contract.
- `.altitude/migration.json` — per-component migration state (`legacy` / `dual` / `scoped-complete`);
  `.altitude/targets.json` — pinned target versions.
