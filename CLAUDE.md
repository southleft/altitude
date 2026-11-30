# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Altitude is a design system created by Southleft.com. Documentation is generated from the code and published at [altitude.pages.dev/docs](https://altitude.pages.dev/docs) (source: `apps/docs`).

This is a monorepo using **pnpm workspaces** (pnpm 9, Node 22 LTS) with two main library packages (`@southleft/al-web-components` and `@southleft/al-react`), the Southleft brand layer (`@southleft/sl-web-components`, `libs/sl-web-components`), the MCP server (`@southleft/altitude-mcp`, `libs/altitude-mcp`), and the apps in `apps/`: `docs` (the documentation site — the deployed product surface), `southleft` (southleft.com, the reference consumer of the brand layer), the example fixtures `angular`, `astro` (replaced the retired Enhance fixture), `mfe` (micro-frontend/versioned-registry fixture), `react`, `ssr`, `svelte` and `web-components` (vanilla), plus `home` (the old homepage — PARKED 2026-08-27: not in `build:all`, not deployed; the site root redirects to `/docs/`) and `open-pencil` (the OpenPencil canvas editor — a separate Bun workspace excluded in `pnpm-workspace.yaml`, built last and soft by `build:app-open-pencil`). Workspace filter names are `al-app-*` (e.g. `pnpm --filter al-app-astro`). (`apps/knapsack` was retired 2026-08-24 — see `.mm/notes/`.)

The toolchain is **Vite 7** (`^7.1.12` in both libraries) for the library and story-fixture builds, **Sass 1.101** with the modern compiler API and the modern `@use`/`@forward` module system, **Lit 3.3** for the web components, **React 19** for the React wrappers, and **ESLint 9** flat config + typescript-eslint 8 for linting.

## Key Development Commands

### Development
- Start a specific workspace: `pnpm --filter WORKSPACE_NAME start`
- Altitude MCP (streamable-HTTP): `pnpm --filter @southleft/al-web-components start` — runs the
  MCP on port 6017 (`POST /mcp`, `GET /parity.json`, `GET /healthz`). Storybook was retired
  2026-08-25; there is no `start:sb`.
- React wrapper tests: `pnpm --filter @southleft/al-react start` (runs vitest, react project)
- React app: `pnpm --filter al-app-react start`
- Angular app: `pnpm --filter al-app-angular start`
- Svelte app: `pnpm --filter al-app-svelte start`

### Building
- Build all: `pnpm run build:all`
- Build libraries: `pnpm run build` (builds @southleft/al-web-components, then
  @southleft/sl-web-components — the Southleft brand layer — then @southleft/al-react)
- Build specific workspace: `pnpm --filter WORKSPACE_NAME build`
- Build the story fixture (the isolated render surface that replaced Storybook): `pnpm run build:story-fixture`

### Component Generation
- Generate new web component: `pnpm --filter @southleft/al-web-components plop`
- Generate new React component: `pnpm --filter @southleft/al-react plop`

### Testing
- Visual regression: `pnpm test:vrt`
- Gate self-test: `pnpm gate:self-test`
- Lint: `pnpm lint`

### Figma work — load the skill FIRST, and verify by eye

**Before ANY Figma generation or repair, load the matching skill.** They are not
optional background reading; each encodes ~15 traps that have already cost real
debugging, and skipping them means rediscovering those traps one at a time:

| Doing | Load |
|---|---|
| Generating a component set from code | `altitude-figma-generate` |
| Fixing ONE wrong fact in an existing set | `altitude-figma-repair` (NOT generate — regenerating mints a new node id and orphans every instance) |
| Hand-repairing the library, token audits | `altitude-figma-sync` |
| A page/section from a real rendered route | `altitude-figma-snippet` |

`.altitude/FIGMA-CLEANLINESS.md` is binding for all of them, and
`.altitude/contracts/COVERAGE.md` says whether a component can be generated at all —
read it before starting, not after a confusing result.

**A structure dump is not a screenshot.** `generate-figma.mjs` now exports a
verification PNG on every run (`<sync>/generated-shots/<tag>.png`) and exits
NON-ZERO on any unresolved `missingVars`. Both exist because a v2 session read a
green exit as success and reported a set as working when it rendered with its
nested buttons overlapping into illegible text — the node tree was fully populated
and correctly nested, so only the render showed it. Look at the PNG, and check the
component against a real surface too (local app, `apps/docs`, or the live site) —
a build that merely succeeds proves nothing about how it looks.

**Confirm the target file before writing.** Two files are routinely connected at
once; `figma_get_status` has reported the WRONG one as active while another was
genuinely focused. Pin with `figma_navigate({lock: true})` and verify positively
from inside the sandbox (`figma.root.name` + `figma.fileKey` against
`.altitude/ds-projects.json`) — the open file must BE the target, never merely
"not a known decoy". The lock releases silently when that file disconnects.

### Figma ↔ code parity
- Storybook was retired 2026-08-25; the live surfaces are the `altitude_check_parity` MCP
  tool and the `audit_component_parity` MCP prompt (green = 1:1 with Figma, yellow = that side drifted, red =
  missing on the other side, each entry carrying a ready-to-paste `aiPrompt` reconciliation
  string), `GET /parity.json`, and each docs page's read-only `ParityPanel` (no interactive
  actions — reconciliation is agent-driven via the MCP tool, not a docs-page button).
- **Parity is multi-project.** One component library backs several design systems, each
  checked against its own Figma file. The registry is `.altitude/ds-projects.json`
  (schema alongside it) — see `.altitude/DS-PROJECTS.md`. `altitude` is the default;
  `southleft` targets the "Southleft V5" Figma file and the `southleft` brand.
  Select with `--project <id>` on any parity CLI, or the `DS_PROJECT` env var.
- Manifests: `.altitude/figma-sync/parity-manifest.json` (altitude) and
  `.altitude/figma-sync/southleft/parity-manifest.json` — both tracked. Engine:
  `libs/altitude-mcp/src/lib/parity.mjs`; project resolution:
  `libs/altitude-mcp/src/lib/ds-project.mjs`. MCP tools: `altitude_check_parity`
  (takes `project`), `altitude_list_ds_projects`.
- `pnpm run parity:projects` (what's what) / `parity:seed` / `parity:synced <tag>` /
  `parity:refresh`, plus `:sl` variants — see `.altitude/PARITY.md`.

## Architecture

### Component Libraries

**@southleft/al-web-components** (`libs/al-web-components/`):
- Built with Lit 3.3 for web components
- All components extend `ALElement` base class
- Components live in `components/[component-name]/`
- Each component has: `.ts` (logic), `.scss` (styles), `.stories.ts` (CSF stories — read by the story fixture, the docs site's examples and the MCP; most existing files still use CSF2 `Template.bind({})`, write new ones as CSF3 objects)
- Global styles and design tokens in `styles/`
- Cascade layers: `@layer al.reset, al.base, al.theme, al.component, al.override` — declared once in `styles/core/layers.scss`

**@southleft/al-react** (`libs/al-react/`):
- React 19 wrapper components using `@lit/react`
- Components wrap the web components from @southleft/al-web-components via `workspace:*` dep
- Located in `src/components/[ComponentName]/`
- Each has: `<Name>.tsx` (component) and `index.tsx` (barrel). This package ships **no story files** — the `.stories.tsx` files went with Storybook's retirement (2026-08-25), and the React plop generator no longer emits one.

### Design Tokens
- **Edit `libs/al-web-components/styles/tokens-dtcg/**.json`** — the tracked,
  hand-authored **DTCG** tree (`$value`/`$type`). This is the only token source you edit.
  It is also published (`./tokens-dtcg/*` subpath export), so it is public API.
- The legacy Tokens Studio tree (`styles/tokens/`, `value`/`type` shape) and its converter
  `scripts/convert-tokens-to-dtcg.js` were **deleted** — Tokens Studio is no longer part of
  this pipeline. Figma Variables are generated FROM these tokens
  (`scripts/build-figma-payload.mjs` — manually invoked, no `pnpm run` alias or CI step),
  never the reverse.
- **Every token carries two types, and they answer different questions:**
  - `$type` — the DTCG standard type. Deliberately coarse: `sizing`, `spacing`,
    `borderRadius`, `borderWidth`, `fontSizes` and `lineHeights` all collapse to `dimension`.
  - `$extensions["org.altitude.token"].cssType` — the CSS surface the token is authored
    for. Finer than `$type` and **not** recoverable from it. It drives the
    `cssProperties` allow-list; a token without one gets no allow-list.
  See `scripts/lib/dtcg-token.mjs` — use `authoredType()` when you need what a token is
  FOR, `dtcgType()` when you need standards conformance. Getting this backwards silently
  degrades every token whose `$type` collapsed to `dimension` (sizing, spacing, radius,
  border width, font size, line height) to a bare `dimension` with no usable semantic.
- When adding a token by hand, set `$value`, `$type` **and** the `cssType` extension;
  then run `pnpm run generate:token-metadata` to fill in the derived metadata.
- Built via **Style Dictionary v5** to CSS custom properties, JSON, and TypeScript types
- Token tiers: tier-1 (primitives), tier-2 (semantic `theme.*` tokens, plus the
  `theme/<mode>/`, `axis/<axis>/` and `brand/<brand>/` sets), tier-3 (theme-level aliases
  such as the header surfaces and the focus ring)
- See `.altitude/TOKENS.md` § Overview for the stage-by-stage table, and `llms.txt`
  for the consumer-facing view — all three must keep naming `tokens-dtcg/` as the source.

### Theming
- **A design system is a stylesheet, not an attribute.** Each system ships one bundle,
  `@southleft/al-web-components/project/<id>.css` (emitted by `styles/tokens-config.v5.mjs`,
  § 4 "PER-PROJECT BUNDLES", into `styles/dist-v5/css/project/`; the package serves it from
  `dist/css/css/project/`). It carries the default mode — dark — in full on
  `:root, [data-al-project='<id>']`, plus `[data-al-mode='light']` / `[data-al-mode='dark']`
  deltas. `<al-theme>`'s `brand` attribute was removed on 2026-09-10 (#42); the CEM has no
  `brand` and the validator rejects it.
- A page loads `css/main.css` (reset, cascade layers, base element styles, utilities and a
  default token set) **first**, then the project bundle. Both declare tokens on `:root` at the
  same specificity, so the later file wins — reversed, a Southleft page renders Altitude's
  type, radii and dark colours (measured 2026-11-29). The page also sets `data-al-mode` on
  `<html>`, since `<al-theme>` does not repaint the page background.
- `<al-theme mode density contrast motion shape>` (`components/theme/theme.ts`,
  `display: contents`) is the scoped axis host and carries no palette. It mirrors `mode` onto
  itself as `data-al-mode` for the bundle's blocks to match; `density`, `contrast`, `motion`,
  `shape` are DTCG mode files (`tokens-dtcg/tier-2/axis/<axis>/<mode>.json`, `.altitude/AXES.md`)
  emitted as the `:host([…])` partials `theme.scss` loads (`styles/dist-v5/scss/host/axis/`).
  A nested host inherits every axis it does not set, `mode` included, except `contrast`, which
  resets to `normal`. The axis rules are `:host` rules, and a document rule matching the same
  element beats them: on a host that also carries `data-al-project`, `contrast="more"` is a
  no-op (measured 2026-11-29), so put an axis on a nested host instead (`.altitude/AXES.md` §2).
- **One design system per page.** The `[data-al-mode]` blocks are not scoped by project, so with
  two bundles loaded the later one supplies the mode values for every subtree and the other
  system's mode-dependent colours are wrong (measured 2026-11-29). An element carrying
  `data-al-project` without a mode also restarts that system in its default (dark) mode.
- Proof of mode/axis scoping (nesting, versioned tags, reduced motion):
  `pnpm test:scoped-theming`, which writes `.altitude/visual-compare/brands.scoped.png`.
  Cross-system identity: `pnpm test:brands` / `pnpm brands:compare`.
- See `MIGRATION.md` for the v1→v2 theming migration and `.altitude/BRANDS.md` for what a brand
  token set may override and how to add one

### Component Patterns
All components follow consistent patterns:
- Props via Lit `@property accessor foo: T`
- Event dispatching through `this.dispatch({ eventName, detailObj })`
- Slot-based content projection
- Style modifiers through `styleModifier` prop
- Theme support via CSS custom properties
- SCSS imported as `import styles from './X.scss'` (Vite rewrites to `?inline`)
- **Arrangement belongs to `<al-layout>`, not to new components.** `al-layout` is
  the single layout primitive (`direction`, `gap`, `align`, `justify`, `wrap`,
  `grow`, `responsive`, `fullHeight`, `noCollapse`, plus the
  `constrained` / `grid` / `bento` variants with `size` / `gutter` / `columns`). When building a new component **or page section**, nest
  slotted content in `<al-layout>` instead of adding your own
  `orientation`/`gap`/`alignment` prop or hand-rolling flex/grid for slotted
  children. **Do not create new `*-group` wrapper components** — a wrapper that
  owns no behavior, ARIA relationship, or state is `<al-layout>` with props.
  Groups that survive (`checkbox-group`, `radio-group`) exist for their
  semantics — fieldset / legend, roving keyboard selection — not their spacing.
  `al-button-group`, `al-layout-container`, `al-layout-section`,
  `al-bento-grid`, `al-split-content`, `al-chip-group`, `al-toast-group` and
  `al-toggle-button-group` have been **removed**, along with the `sidebar-*` variants — a page declares
  its own track list via `--al-layout-template`. See "Arrangement vs. semantics" in AGENTS.md.

### Registry (T4.6)
- `registerAltitude({ mode: 'stable' | 'versioned' | 'manual' }, elements)` is the explicit API
- `stable` — plain tags (`al-button`); default for new apps
- `versioned` — suffixed tags (`al-button-1-2-3`); for micro-frontends / multi-version coexistence
- `manual` — caller owns `customElements.define`; for tests / SSR
- Three consumer registration paths (see `.altitude/REGISTRATION.md` for the full model):
  template frameworks set `window.alAutoRegistry = true` **inline in `<head>`** so deep imports
  self-register; React apps skip the flag (every `@southleft/al-react` wrapper registers its element with a
  version suffix); micro-frontends skip it and call
  `registerAltitude({ mode: 'versioned', suffix: '1-0-0' }, [[ALButton.el, ALButton], …])` —
  both the `suffix` and the `elements` list are required (no suffix throws in dev and registers
  nothing in prod, `directives/register.ts`), and the markup then uses the suffixed tags.
  Composites read the flag at module-eval time to pick their sub-component suffix — it is
  load-bearing, not a boot convenience

### SSR (T5.2)
- `@lit-labs/ssr` with Declarative Shadow DOM
- `apps/ssr/` is the reference fixture
- See `.altitude/SSR.md` for the browser matrix and the four-step DSD hydration sequence
  (template parse → inline registry flag → `customElements.define` upgrade → `data-hydration` flip)
- `<al-theme>`'s DSD template carries only its axis rules — about 4 KB of CSS text
  (the inlined sheet in `libs/al-web-components/dist/components/theme/theme.js`, measured
  2026-11-29). The ~19.6 KB per-host palette cost
  went with the `brand` attribute: the palette is the page's project stylesheet. A page rendered
  for no-JavaScript must serialize `data-al-mode` beside `mode`, because the host writes that
  mirror in a JavaScript lifecycle (`apps/ssr/scripts/build.mjs`; `.altitude/SSR.md`)

### Deployments
- Automatic deployments to Cloudflare Pages on PR/merge to main
- Production URL: https://altitude.pages.dev
- All workspaces build to root `/dist` folder

## Important Implementation Details

- The base class `ALElement` provides common functionality like event dispatching, slot checking, and theme integration
- All web components use shadow DOM with adopted stylesheets for theming
- `ALElement.connectedCallback()` adopts the shared utility CSS (`styles/shadow-utilities.scss` → `.al-u-*` classes) into every component's shadow root, so components that accept utility classes via `styleModifier` work without needing the entire main.scss. The sheet is built once by the module-private `getSharedThemeSheet()` in `components/ALElement.ts` and exposed to components as `this.getGlobalStyles()`
- The React components are auto-generated wrappers that forward props and events to the underlying web components
- Use the plop generators when creating new components to ensure consistency

## Repo hygiene — search scoping

`.claude/worktrees/` contains full session worktrees and stale directory snapshots of the entire
repo. **Scope all searches to `apps/`, `libs/`, `scripts/`, `functions/`, `.altitude/`, and
`.claude/` (skills/agents/commands — but never `.claude/worktrees/`)** —
an unscoped grep returns duplicated hits from those mirrors and makes findings look like new code.
Do not delete worktrees without checking `git worktree list` and dirty state first; some belong to
live sessions.

## Plan + status

- `.altitude/history/NEXT-GEN-UPGRADE-PLAN.md` — the 7-phase plan (P0–P6) that drove the v2 refactor. **COMPLETE 2026-06-16 and archived**; read it for the *why* behind the architecture, never as a live instruction. There is no active phase and no plan task to map work to — the standing rules that outlived it are G1–G8 in `AGENTS.md`.
- `.altitude/migration.json` — per-component migration state (`legacy` / `dual` / `scoped-complete`).
- `.altitude/targets.json` — pinned target versions.
- `AGENTS.md` — agent contract (guardrails G1–G8, where to look for things).
