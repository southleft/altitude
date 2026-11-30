# AGENTS.md — Altitude design system

This file is the **agent contract** for the Altitude design system. AI coding
agents should read it before authoring or modifying component code.

## What this repo is

A monorepo on **pnpm 9 workspaces** (Node 22 LTS) shipping two libraries:

- `@southleft/al-web-components` — Lit 3.3 web components. The roster is
  `libs/al-web-components/components/bundle.ts` and the CEM; no count is typed here,
  because a typed count goes stale with the next component.
- `@southleft/al-react` — `@lit/react` wrappers, one per web component (React 19).

Plus a brand layer: `@southleft/sl-web-components` (`libs/sl-web-components`) — Southleft's
9 opinionated section components on top of the base library. Read
[`.altitude/BRAND-LAYER.md`](./.altitude/BRAND-LAYER.md) before touching it.
For the full dev-workflow map — which commands, gates, skills, and docs apply
to each kind of change — start at [`.altitude/WORKFLOWS.md`](./.altitude/WORKFLOWS.md).

## The standing rules (G1–G8)

Eight non-negotiable guardrails govern every change to this repo. They were
written for the v2 refactor — **that refactor is finished** (its plan is
preserved, unedited, at
[`.altitude/history/NEXT-GEN-UPGRADE-PLAN.md`](./.altitude/history/NEXT-GEN-UPGRADE-PLAN.md),
read for *why*, never as a live instruction) — but the rules are steady-state.
There is no phase to map your work to: a change stands on its own, or on a spec
in `.mm/specs/`.

**Four have a CI job that can fail** (G2, G5, G6, G8); the other four are review
obligations — no script can check them, so they are on you and the PR reviewer:

- **G1 — Evolve, don't rebuild.** *(review obligation)*
- **G2 — `legacy` components are read-only** outside migration PRs. State is
  tracked in [`.altitude/migration.json`](./.altitude/migration.json); see
  [`.altitude/migration.schema.json`](./.altitude/migration.schema.json).
  *(CI: `migration-gate`, `schema-validate-migration`, `gate-self-test`)*
- **G3 — Prove a new pattern on a small set of components before scaling it**
  to all of them. The five that carried the v2 patterns — `button`, `input`,
  `select`, `dialog`, `theme-switcher` — are still the natural first five, and
  a handful of tools and docs still call them "the pilots". *(review obligation)*
- **G4 — Codemod-or-rebuild.** If an automated codemod cannot bridge a
  component, that slice earns a clean rewrite — surfaced in the PR, never
  silent. *(review obligation)*
- **G5 — Green gate before merge.** install + typecheck + lint + unit tests +
  VRT green, plus the story fixture's a11y sweep, which took Storybook's slot
  when Storybook was retired (2026-08-25). *(CI: the whole `v2-checks` workflow
  is this gate — `story-fixture-a11y` and `baselines-vrt` among its jobs)*
- **G6 — Contracts are generated** (CEM → schemas → the ai-readiness digests and
  `llms.txt` → validator). Hand-edit JSDoc and types; everything else is
  downstream. *(CI: `cem-and-contracts`, `jsdoc-dialect` — `cem-and-contracts`
  regenerates the chain and `git diff --exit-code`s it, so a JSDoc edit that was
  not regenerated fails)*
- **G7 — Decorator semantics frozen**: `experimentalDecorators: true`,
  `useDefineForClassFields: false`. Don't touch. *(review obligation — no
  script asserts it)* What decides the **shipped** semantics is esbuild, not
  tsc: for the base library, the `esbuild.tsconfigRaw.compilerOptions` block in
  `libs/al-web-components/vite.config.mjs` (the brand layer's
  `libs/sl-web-components/vite.config.mjs` and the test runner's
  `vitest.config.mts` repeat the same two settings).
  `libs/al-web-components/tsconfig.json` sets only `useDefineForClassFields: false`
  — it is `emitDeclarationOnly`, and `@property accessor` auto-accessors
  type-check identically either way — while `libs/al-react/tsconfig.json` sets
  both, because it emits JS.
- **G8 — Baselines move with build/dep changes**: token snapshot, bundle
  size, and VRT live at [`.altitude/baselines/`](./.altitude/baselines/).
  Adding a token, brand, or theme requires regenerating
  `.altitude/baselines/tokens/snapshot.json` in the same PR — CI compares its
  sha256 with no tolerance. Procedure:
  [`.altitude/TOKENS.md` § "Rebaselining after a token change"](./.altitude/TOKENS.md#rebaselining-after-a-token-change).

## Figma work is skill-gated (2026-08-31)

Same weight as a guardrail, in every session: **load the matching
`.claude/skills/altitude-figma-*` skill BEFORE touching Figma** (`altitude-figma-repair`,
never a regeneration, fixes one fact in a set — regenerating orphans every instance).
CLAUDE.md § "Figma work" has the routing table and the two non-negotiables: a green
exit is not proof, so look at the verification PNG and a real surface; and confirm
the target file positively (`figma.root.name` / `figma.fileKey` against
`.altitude/ds-projects.json`) before any write.

## Where to look for things

| Need | Location |
|---|---|
| Process map — which commands, gates and docs apply to each kind of change | [`.altitude/WORKFLOWS.md`](./.altitude/WORKFLOWS.md) |
| Token engine docs | [`.altitude/TOKENS.md`](./.altitude/TOKENS.md) |
| Design-system projects (which Figma file each DS is checked against) | [`.altitude/ds-projects.json`](./.altitude/ds-projects.json) + [`.altitude/DS-PROJECTS.md`](./.altitude/DS-PROJECTS.md) — **parity is multi-project**: select with `--project <id>` or `DS_PROJECT`. Never hardcode a Figma file key, manifest path or "Altitude" string in parity tooling — read it from the registry (validated by `pnpm run check:ds-projects`). |
| Brand contract + token reachability map | [`.altitude/BRANDS.md`](./.altitude/BRANDS.md) — **read before editing any `tier-2/brand/` file.** A brand carries the whole look, and several obvious overrides are inert (`--al-theme-typography-*`, `theme.space.{sm,md,lg}`, `theme.border.radius.sm`: §1.2, §4, §6). **Adding a *new* brand** is the ordered checklist in § 9 — there is no scaffold, and `altitude_generate_theme` is not one. A brand reaches a page as its own stylesheet, `project/<brand>.css` — `<al-theme>` has no `brand` attribute. |
| Build pipeline docs | [`.altitude/BUILD.md`](./.altitude/BUILD.md) |
| Pinned target versions | [`.altitude/targets.json`](./.altitude/targets.json) |
| Migration manifest | [`.altitude/migration.json`](./.altitude/migration.json) |
| Custom Elements Manifest (CEM) | [`libs/al-web-components/custom-elements.json`](./libs/al-web-components/custom-elements.json) |
| Per-component schemas (T3.2) | [`libs/al-web-components/schemas/`](./libs/al-web-components/schemas/) — see [Component schema index](./libs/al-web-components/schemas/INDEX.md) |
| Pilot web components / React wrappers | `libs/al-web-components/components/{button,input,select,dialog,theme-switcher}/` / `libs/al-react/src/components/{Button,Input,Select,Dialog,ThemeSwitcher}/` |
| Tokens (DTCG source) | `libs/al-web-components/styles/tokens-dtcg/` |
| Base class | `libs/al-web-components/components/ALElement.ts` |
| Registry (versioned tags) | `libs/al-web-components/directives/register.ts` |

## How to verify your change

**Start here — one command:**

```bash
pnpm verify          # every gate whose prerequisites are already met
pnpm verify:build    # adds the ones that need a built library
pnpm verify:live     # adds the ones needing a Figma shim or the network
```

Each tier runs its part of the inventory in [`.altitude/gates.json`](./.altitude/gates.json)
(purpose, prerequisites, tier, blocking, CI job) and **names every gate it skipped
and why**: a gate that did not run never reads as a pass. Read
[`.altitude/GATES.md`](./.altitude/GATES.md) before adding a gate — `pnpm run gates:check-ci`
fails when the manifest and `.github/workflows/v2-checks.yml` disagree. One gate alone:
`node scripts/run-gates.mjs --only <id>` (`pnpm run gates:list` names them). The command
sequence for each kind of change — a token, a brand, a component — is in
[`.altitude/WORKFLOWS.md`](./.altitude/WORKFLOWS.md). If a gate is red, the change isn't ready
to commit.

### If you touched a stylesheet

`pnpm lint:styles` (Stylelint, `stylelint.config.mjs`, over every `.scss` in `libs/` and `apps/`)
fails on two mistakes that render without an error: **a literal colour** in a colour property
(`color: #4375ff` looks right but does not move with a brand, a mode or a contrast setting), and
**a hallucinated token name** (`var(--al-theme-focus-ring-color)` falls back silently; the rule
reads the real names from `.altitude/ai-readiness/tokens-digest.json`). `pnpm lint:styles:report`
adds the sites' hand-written `.css`, whose pre-existing violations are reported, never disabled;
`pnpm gate:styles-new` holds the line there by checking only the lines a branch changed.

### Validate your DS usage, then self-heal

Whenever you write or edit code that **consumes** Altitude — `<al-*>` elements in any markup
(HTML / Svelte / Astro / Angular / Lit templates) or `<AL*>` JSX from `@southleft/al-react` —
run the usage validator and fix what it reports:

```bash
npx altitude-validate <file-or-dir>          # human report; non-zero exit on any error (--strict: on warnings too)
npx altitude-validate --json <file-or-dir>   # one JSON envelope on stdout (for a self-heal loop)
pnpm --filter @southleft/al-web-components validate:usage <file-or-dir>   # in-repo equivalent
```

It checks each usage against the shipped CEM. Every finding has a stable `code` — `ERR_*`
(`ERR_UNKNOWN_COMPONENT`, `ERR_UNKNOWN_ATTRIBUTE`, `ERR_INVALID_ENUM`, `ERR_TYPE_MISMATCH`, …)
or an advisory `WARN_*` — plus a did-you-mean `suggestion` and a concrete `fix`. **Self-heal
loop:** run `--json` → apply each `fix` (the recipe per `code` is
[`libs/al-web-components/cli/REPAIR.md`](./libs/al-web-components/cli/REPAIR.md)) → re-run
until exit 0, then read the warnings. If a fix would require inventing an element, attribute, or
value that doesn't exist, **stop and report the gap** — don't fake it past the design system.

### MCP server

For an agent connected over MCP rather than shelling out, [`libs/altitude-mcp`](./libs/altitude-mcp)
is a stdio server exposing the same contract surface as nine tools: `altitude_list_components`,
`altitude_get_component`, `altitude_validate` (wraps the CLI above, same codes), `altitude_get_tokens`
(tier/brand/mode-filtered), `altitude_resolve_token` (an intent — surface + role + emphasis — resolved
to exactly ONE token, skipping rungs that collapse to the same value),
`altitude_search_icons` (the 1,512-glyph Phosphor catalog),
`altitude_generate_theme` (the deterministic OKLCH solver — never calls an LLM),
`altitude_check_parity` (per-project Figma ↔ code parity, each entry carrying a ready-to-run
`aiPrompt`), and `altitude_list_ds_projects` (the design systems this repo drives, from
`.altitude/ds-projects.json`). It reads the same generated artifacts as everything else
on this page, never a second source of truth. **It is not pre-registered in a fresh clone:**
`.mcp.json` is gitignored (it holds each machine's local servers), so add the `altitude` stdio
entry to your own copy, run from the repo root (Node 22):

```json
{
  "mcpServers": {
    "altitude": {
      "command": "node",
      "args": ["--experimental-strip-types", "--no-warnings", "libs/altitude-mcp/src/server.mjs"]
    }
  }
}
```

`pnpm --filter @southleft/al-web-components start` also serves it over HTTP
on :6017 (`POST /mcp`, `GET /parity.json`). It also exposes 7 **resources** (the CEM,
resolved tokens, a11y report, both digests, project registry, and a per-project
parity-manifest template) and 4 **prompts** (`audit_component_parity` among them); a
missing or malformed artifact reads back as structured JSON, never a crash. Full contract:
[`libs/altitude-mcp/README.md`](./libs/altitude-mcp/README.md); the intent → surface →
failure-mode table, generated from a live handshake:
[`libs/altitude-mcp/CAPABILITY-MATRIX.md`](./libs/altitude-mcp/CAPABILITY-MATRIX.md).
(`pnpm run check:mcp-docs` asserts this list matches the registered tools.)

## Component authoring rules (per pilot pattern)

For a web component (`libs/al-web-components/components/<name>/`):

1. Class extends `ALElement`. Tag name on `static el`.
2. Use Lit `@property accessor foo: T` for reactive properties.
3. JSDoc above each `@property` is the documentation source. **Keep it.**
4. Slot/event/CSS-part docs go in the class-level JSDoc as `@slot`, `@event`,
   `@csspart`, `@cssproperty` tags, which the CEM picks up (the legacy
   `* - **slot**:` prose form is gone, and `check:jsdoc` fails on it).

   **`@cssproperty` documents the component's OWN override surface** — the
   `--al-<component>-<role>` variables a consumer sets to customize one instance —
   never the `--al-theme-*` tokens it merely consumes (that pollutes the manifest and
   the digest built from it). `<al-chip>` declares `--al-chip-background`; the
   `--al-theme-color-background-transparent-default` it falls back to is not its own.

   **A new owned hook is INTENTIONALLY absent from the tokens digest.** The digest
   forbids fabricated `--al-theme-*` names, not new hooks: a consumed theme token must
   exist in it (it is the contract), while an owned hook (`--al-stat-value-color`) is
   declared by the component, documented via `@cssproperty` and wired in SCSS with a
   `var(--al-theme-*, …)` fallback. Its absence from the digest is correct — emit it.
5. Styles imported from the sibling `.scss` and exposed via
   `static get styles() { return unsafeCSS(styles.toString()); }`.
   The Vite build re-routes `*.scss` → `*.scss?inline` automatically.
6. **Two registration helpers — different audiences. Don't confuse them.**
   - **`registerAltitude({ mode, suffix? }, elements)`** is the **consumer-facing**
     entry point: an app calls it ONCE at boot. Modes: `stable` (plain tags),
     `versioned` (suffixed for MFE coexistence), `manual` (caller owns
     `customElements.define`).
   - **`register({ elements, suffix?, prefix? })`** is the **intra-component**
     helper for composites that inject sub-components into their own template
     (`al-chip` injects `al-icon` for its ×). It returns a
     `Map<originalTag, registeredTag>` consumed by `unsafeStatic` in the render
     template. The canonical shape mirrors `chip.ts`:
     ```ts
     registerIcons({ x }); // the glyph the template renders, from '../icon/glyphs'
     // …
     private elementMap = register({
       elements: [[ALIcon.el, ALIcon]],
       suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
     });
     private iconEl = unsafeStatic(this.elementMap.get(ALIcon.el));
     ```
     Every shipped composite uses this — `chip.ts`, `alert.ts`, `toast.ts`, etc. —
     and that is correct; do NOT replace those with `registerAltitude`.
     **`elements` is a `[tagName, ClassRef]` tuple or an array of them; do not pass
     a `{ key: ClassRef }` object map (that signature does not exist).**

   Quick rule: if you're an APP, call `registerAltitude`. If you're a
   COMPONENT composing sub-components, call `register`.

### "New component" deliverable checklist

When scaffolding a brand-new component, every box below ships in the same PR.
The **severity** column tells you what to flag (vs emit) when a scaffolding-only
task can't run a downstream generator, and how to weight an omission in review:

- `blocker` — hand-authored source the scaffolder MUST emit; missing it
  ships a broken component.
- `high` — generated artifact that should ship in the same PR; the
  scaffolder may FLAG it as a required follow-up if it can't run the
  generator itself.
- `medium` — bookkeeping a reviewer can fix inline.

| Severity | Item |
|---|---|
| **blocker** | **Component class** at `libs/al-web-components/components/<name>/<name>.ts` — extends `ALElement`, `static el = 'al-<name>'`, `@property accessor` properties with JSDoc, class-level `@slot` / `@event` / `@csspart` / `@cssproperty` tags **only where applicable** (a display-only atom legitimately has no `@event`; do not invent events to satisfy the tag). |
| **blocker** | **Self-register guard** at the bottom of the .ts file, matching the pilot pattern:<br /><br />`if ((globalThis as any).alAutoRegistry === true && customElements.get(ALFoo.el) === undefined) { customElements.define(ALFoo.el, ALFoo); }` |
| **blocker** | **`HTMLElementTagNameMap` declaration** at the bottom of the .ts file, so consumer TypeScript gets the right type for `document.querySelector('al-foo')`. |
| **blocker** | **Sibling `.scss`** that `@use '../../styles/component' as *;` and wraps rules in `@layer al.component { … }`. Use the `:host { display: contents }` pattern + style the inner element when you need a transparent host. |
| **blocker** | **Compose arrangement with `<al-layout>` — never re-implement it.** No `direction` / `orientation` / `gap` / `align` / `alignment` / `justify` / `behavior` / `wrap` property, and no hand-rolled `display: flex` / `display: grid` to arrange SLOTTED children — nest them in `<al-layout>`. An atom's internal shadow structure (an icon against a label) is exempt. **No new `*-group` wrapper** — see "Arrangement vs. semantics" below. |
| **blocker** | **Focus ring on every interactive control** — `&:focus-visible { @include al-focus; }` on the inner clickable / focusable element. Never re-author an outline. |
| **blocker** | **Story file** at `<name>.stories.ts` — CSF3 object stories, one per visually-meaningful state. Storybook is gone (2026-08-25), but the format has three live readers: the story fixture (`libs/al-web-components/story-fixture`, which axe measures), the docs site (`apps/docs/src/lib/examples.mjs`, `registry.mjs`) and the MCP (`libs/altitude-mcp/src/lib/stories.mjs`). No stories file means no preview and no measured a11y number. |
| **blocker** | **`bundle.ts` export** — add one alphabetical `export * from './<name>/<name>';` line **in place** in the existing file (see the safety note below). |
| **high** | **React wrapper** generated by `pnpm --filter @southleft/al-react plop`. May be FLAGGED as follow-up if the scaffolder can't run plop. |
| **high** | **CEM regeneration** — run `pnpm --filter @southleft/al-web-components build:custom-elements.json` after JSDoc edits. May be FLAGGED as follow-up. |
| **medium** | **`.altitude/migration.json` entry** — a net-new component starts at `scoped-complete` with `react19: true, headless: …, ssr: …` reflecting its actual surface. **All-or-nothing per PR: if you emit ANY file, emit the entire `migration.json` with the new key inserted alphabetically.** Flagging it as follow-up is acceptable ONLY when you emit zero files (pure review or analysis). |

**Reviewer note — generated artifacts are STILL reportable.** A missing item —
the `high` and `medium` ones included — is a **finding at its listed severity**
even when the PR shows only source files. "Out of scope of this diff" is not
"not a violation."

**`bundle.ts` safety note — never emit a single-line `bundle.ts`.** The file is
hand-maintained and exports every component; one line written to that path wipes
the rest. Emit the entire file with the new line inserted alphabetically (read it
first), or a patch. Its shape (`scripts/check-bundle-completeness.js` looks for
the `'./<name>/<name>'` specifier):

```ts
export * from './ALElement';
export * from './accordion/accordion';
export * from './accordion-panel/accordion-panel';
// …one line per component, alphabetical by directory name…
export * from './tooltip/tooltip';
```

A display-only atom (badge, stat) does not need a play test or
interaction handler. An interactive composite (menu, dialog) does.

### Arrangement vs. semantics — the group-component rule

Altitude has **one** arrangement primitive: `<al-layout>` — `direction`, `gap`,
`align`, `justify`, `wrap`, `grow`, `responsive`, `fullHeight`, `noCollapse`, plus
the `constrained` / `grid` / `bento` variants with `size` / `gutter` / `columns`.
Everything about where boxes sit lives there. A component earns its own existence
only when it owns **semantics**, something a layout box cannot express:

| Component | Why it exists (NOT layout) |
|---|---|
| `al-checkbox-group` | `<fieldset>` / `<legend>` grouping, field-note + error-note, cascades `isRequired` / `isDisabled` to children |
| `al-radio-group` | the above, plus arrow-key roving selection and single-selection enforcement |

Eight wrappers have been **removed**. Five never owned semantics, only
arrangement: `al-button-group` → `<al-layout direction="row">`;
`al-layout-container` → `<al-layout variant="constrained">`;
`al-layout-section` → a plain child of the constrained layout; `al-bento-grid` →
`<al-layout variant="bento">`; `al-split-content` →
`<al-layout direction="row" wrap>` plus a theme class. Three DID own behaviour,
but nothing in the system used it, so they were cut rather than carried:
`al-chip-group` (the "+N" overflow counter; chips now sit in an
`<al-layout direction="row" wrap>`), `al-toast-group` (viewport-fixed
positioning and auto-close; a toast positions itself) and
`al-toggle-button-group` (single-select state and click-outside deselection; cut
2026-08-27 at the owner's call — a row of `al-toggle-button` sits in an
`<al-layout direction="row" gap="none">` and whatever owns the selection state
owns it explicitly). The `sidebar-left` / `sidebar-right` variants are gone too —
a page declares its own track list via `--al-layout-template`. That is the test:
**if a wrapper would own no behavior, no ARIA relationship, and no state, it is
not a component — it is `<al-layout>` with props.**

When you touch one of the semantic components above, strip arrangement props
from it rather than adding more.

### Naming and API conventions

Not lint-enforced yet, but used across every shipped component — mirror them:

| Severity | Concern | Convention | Example |
|---|---|---|---|
| **blocker** | **Class name** | PascalCase with a **capitalized `AL`** prefix — `ALDatePicker`, not `AlDatePicker`. Must match the `bundle.ts` export and the `HTMLElementTagNameMap` value. | `export class ALDatePicker extends ALElement` |
| **blocker** | **Primary action** | `<al-button>` with no `variant`, or `variant="primary"` — the two render identically. The enum is `'primary' \| 'secondary' \| 'tertiary' \| 'neutral' \| 'bare'`, strongest emphasis first. There is **no** `danger` variant: a destructive confirm is a primary button with destructive copy, and status colour belongs to `al-badge` / `al-alert`. | `<al-button>Save</al-button>` |
| **blocker** | **Boolean property names** | Prefix with `is*` (state) or `has*` (capability) | `isDisabled`, `isPressed`, `isExpanded`, `hasBadge` |
| **blocker** | **Event names** | Camel-case `on<Component><Action>` | `onChipClose`, `onMenuItemSelect`, `onAccordionPanelOpen` / `onAccordionPanelClose` |
| **blocker** | **Event dispatch** | Use `this.dispatch({ eventName, e, detailObj })` — the ALElement helper, not raw `dispatchEvent` | see "ALElement public API" below |
| **enhancement** | **Component-tier CSS variables** | **OPTIONAL.** Read `--al-theme-*` tokens directly, unless the component needs a *named, documented override surface*: then add `--al-<component>-<role>` with a `var(--al-theme-*, …)` fallback and declare it with `@cssproperty` (rule 4). `al-chip` exposes `--al-chip-background` / `--al-chip-color` / `--al-chip-border` …; `al-stat` only `--al-stat-value-color`. Absence is NOT a violation. | `var(--al-chip-background, var(--al-theme-color-background-transparent-default))` for an owned hook; bare `var(--al-theme-color-content-neutral-weak)` where none is needed |
| **blocker** | **Typography** | Set type via the `al-theme-typography-*` mixins (`libs/al-web-components/styles/core/mixins/typography.scss`) — never hand-assembled from raw `--al-font-size-*` / `--al-font-weight-*` / `--al-line-height-*` primitives. | `@include al-theme-typography-heading-md-bold;` |
| **blocker** | **BEM class prefix** | `al-c-<component>` for the root element, `al-c-<component>__<part>` for parts, `al-c-<component>--<modifier>` for variants | `.al-c-button`, `.al-c-button__icon`, `.al-c-button--secondary` |
| **blocker** | **SCSS cascade layer** | Wrap every rule in `@layer al.component { … }` so consumers can override via the `al.override` layer | (see `components/divider/divider.scss`) |
| **blocker** | **SCSS module imports** | `@use '../../styles/component' as *;` (modern Sass module system — no `@import`) | top of every leaf component .scss |
| **blocker** | **`bundle.ts`** | **Hand-maintained, alphabetical.** One `export` line per component. | `libs/al-web-components/components/bundle.ts` |
| **medium** | **Story taxonomy** (read by `apps/docs/src/lib/registry.mjs` and the MCP's `stories.mjs`) | Title prefix decides the docs-sidebar tier: `Atoms/X` = standalone primitive (single tag, no composition), `Molecules/X` = composes 2+ atoms, `Organisms/X` = page-level region (header/layout). Those three are the whole taxonomy (`TIER_ORDER` in `registry.mjs`); any other prefix sorts with Organisms. | `title: 'Atoms/Badge'` |
| **medium** | **Story format** | **CSF3 object stories** for new components — `const meta = { title, component, parameters: { status: { type: 'beta' } }, argTypes }; export default meta; export const Default = { args: {…}, render: (args) => html\`…\` };`. `parameters.status.type` is live (the docs registry reads it as the lifecycle); in a component story, Storybook-only keys do nothing — the `autodocs` tag (the a11y report reads only `play-fn`), `parameters.docs` (read only from `patterns/*.stories.ts`). Most existing stories are CSF2 `Template.bind({})`; do not copy that. Always give an explicit `render` — there is no default Lit renderer. | new component: CSF3; most existing files: CSF2 |
| **blocker** | **Display numerics** | Type the value prop as `string` (not `number`). Consumers own locale formatting / digit grouping / unit suffixes; an internal `Intl.NumberFormat` in a display-only atom imposes a locale on every consumer. | `@property() accessor value: string;` on `<al-stat value="1,234">` |

### Precedent map — which existing component to mirror

When scaffolding a new component, **start from a precedent**: copy its file shape,
naming patterns, and JSDoc style.

| If your new component is… | Mirror | Why |
|---|---|---|
| **Small inline labeled atom** (badge/pill/chip-like, dismissible) | `al-chip` | `isDismissible` / `isDismissed` boolean props and the `onChipClose` event — the canonical small-atom pattern. See "Canonical dismissible-atom recipe" below. |
| **Metric / stat with directional indicator** (KPI card, stat tile) | Do not build one — use `al-stat` (`value`, `label`, `description`, `trend`, `delta`, `isPolarityInverted`, `size="lg"` for the one hero figure, an `al-sparkline` or `al-meter` in `slot="chart"`) | A KPI tile already ships; see the next section. A new display atom that only decorates a value mirrors `al-stat`'s shape: a `string` value prop, `trend` for direction, one owned colour hook. |
| **Notification banner** (auto-dismiss, multiple variants) | `al-toast` | Variant-based status surface with timed dismissal |
| **Static labeled atom** (no interaction, just a swatch + number) | `al-badge` | Variant-driven display-only atom |
| **Expandable section** | `al-accordion-panel` | Open/close state pattern, slotted content |
| **Trigger-and-floating-content composite** (kebab menu, tooltip on click) | `al-popover` + child content | See "Composition recipes" below — trigger slot pattern |
| **Form input wrapper** | `al-input` | Field-note + error-note + isRequired/isDisabled state pattern |
| **Page section** | `al-layout` (`variant="constrained"`) | Cascade-layer + max-width pattern; a child marked `bleed` runs edge-to-edge |

If nothing matches: copy `al-chip`, the canonical small-atom recipe below, and ask for review.

### `al-stat-card` and `al-tag` are NOT components — do not build them

Neither exists in `libs/al-web-components/components/`, `custom-elements.json` or
`.altitude/migration.json`. They are the subjects of the AI-readiness eval
(`scripts/ai-readiness/tasks/B-scaffold.md` scaffolds `<al-stat-card>`;
`C-violation.md` reviews a non-conformant `<al-tag>` PR), emitted by
`build-cem-digest.mjs` as `FORWARD_STUBS`. **They duplicate shipping components:**
a metric / KPI tile is [`al-stat`](./libs/al-web-components/components/stat/), a
small dismissible inline label [`al-chip`](./libs/al-web-components/components/chip/).
Their pinned contracts — kept out of the document the eval measures — are at
[`scripts/ai-readiness/fixtures/canonical-contracts.md`](./scripts/ai-readiness/fixtures/canonical-contracts.md);
read them only when working ON the eval harness.

### Canonical dismissible-atom recipe (from `al-chip`)

Use this as the spine for any small inline atom (chip/pill/tag/tagging input).
Owning state (`isDismissed` toggle + the `al-is-dismissed` hide class) is
canonical because it removes the consumer's burden of wiring up the close event.

> **⚠ Reviewer must-read.** Two patterns are equally sanctioned:
> (a) the component **owns** `isDismissed` + the `al-is-dismissed` class
> (canonical), or (b) it exposes a **controlled `close()`** method with NO owned
> `isDismissed` state (consumer-orchestrated) — correct, supported, and shipped.
> **Do NOT flag pattern (b):** no finding that says "missing isDismissed
> property", "missing al-is-dismissed hide class", "missing close handler that
> toggles state", or similar — those are pattern-(a) requirements. The
> "Dismissal model" row below is the authoritative shape.

**Severity** uses the checklist's scale: `blocker` is a must; `enhancement` is
nice-to-have, and its absence is NOT a violation — do not flag it in reviews.

| Severity | Concern | Pattern |
|---|---|---|
| **blocker** | **Host display** | `:host { display: contents; }` — the host has NO visual properties of its own. Never set `display: inline-block` / `padding` / `border-radius` / `font-family` on `:host`; style the inner `.al-c-<name>` instead. |
| **blocker** | **Dismissal model** | EITHER own `isDismissed` state (canonical: `isDismissible: boolean` capability + `isDismissed: boolean` state toggled by `close()`, with `.al-is-dismissed { display: none }`) OR expose a controlled `close()` method without owning `isDismissed` (the consumer's container manages dismissal — chip lists, tag lists in a form). **Both shapes are acceptable. Do NOT flag a controlled `close()` as a violation.** |
| **blocker** | **Boolean props (when owning state)** | `isDismissible: boolean` (capability) + `isDismissed: boolean` (state) — the `is*` prefix applies. |
| **blocker** | **Close event** | `this.dispatch({ eventName: 'onChipClose' })` (use ALElement's dispatch — bubbles + composed). Mirror the tag name in the event: an `al-<name>` atom dispatches `on<Name>Close`. |
| **blocker** | **Focus ring** | `&:focus-visible { @include al-focus; }` on the inner clickable element. Never re-author an outline rule. |
| **blocker** | **Padding / radius / color tokens** | Read tokens, through an owned hook where the atom has one. `al-chip` today: `padding: var(--al-chip-padding, 0 var(--al-theme-space-sm));`, `border-radius: var(--al-chip-border-radius, var(--al-theme-border-radius-pill));` (NOT `--al-theme-border-radius-round` — that's `50%` = circle, not pill), `color: var(--al-chip-color, var(--al-theme-color-content-neutral-default));`. Token names must verify against the digest. |
| **blocker** | **Internal gap** | `gap: var(--al-theme-space-xs);` |
| **blocker** | **Hide-when-dismissed** | `.al-is-dismissed { display: none; }` inside `@layer al.component { … }`. (Only required when owning `isDismissed`; controlled-close hosts skip this.) |
| **enhancement** | **Close keyboard** | A keydown handler on the host: if `this.isDismissible` and `e.code` is `Escape`, `Delete` or `Backspace`, call `close()` (what `al-chip` does). Nice-to-have for keyboard parity; not a review-blocker if absent on a small atom. |
| **enhancement** | **Close icon composition** | Compose `<al-icon name="x">` registered via `register({ elements: [[ALIcon.el, ALIcon]], suffix })` + `unsafeStatic` (see "Two registration helpers" above), with an accessible name on the surrounding button. The component may instead accept the icon via a slot — both are sanctioned. (Was `<al-icon-close>`; that element still renders, but `name=` is the canonical form for new code — see "Icon system".) |

### Composition recipes — canonical patterns

Prefer these recipes over inventing wiring; each was derived from a shipped
story or page template.

**Page shell (every page, before any recipe below):**

```html
<html lang="en" data-al-mode="light">
  <head>
    <link rel="stylesheet" href="@southleft/al-web-components/css/main.css" />
    <link rel="stylesheet" href="@southleft/al-web-components/project/altitude.css" />
    <script>window.alAutoRegistry = true;</script>
    <script type="module">
      import '@southleft/al-web-components/components/theme';
      import '@southleft/al-web-components/components/button';
    </script>
  </head>
  <body>
    <al-theme mode="light">
      <al-button>Save</al-button>
    </al-theme>
  </body>
</html>
```

`main.css` loads first, the design system's stylesheet after it (both declare
tokens on `:root`; the later one wins) — there is no `brand` attribute, the
system IS the stylesheet. `data-al-mode` on `<html>` makes the page background
follow the mode: the stylesheet's `:root` default is dark and `<al-theme>`
renders no box. One design system per page. The validator warns about both
omissions (`WARN_MISSING_PROJECT_STYLESHEET`, `WARN_ROOT_MODE`). React and
micro-frontend setup: `libs/al-web-components/README.md`, `.altitude/REGISTRATION.md`.

**Kebab menu (3-dot action menu):**

```html
<al-popover variant="menu" position="bottom-left">
  <al-button slot="trigger" variant="tertiary" hideText label="Open actions">
    <al-icon name="dots-three-vertical" slot="before"></al-icon>
  </al-button>
  <al-menu label="Actions">
    <al-menu-item value="edit" label="Edit">Edit</al-menu-item>
    <al-menu-item value="delete" label="Delete">Delete</al-menu-item>
  </al-menu>
</al-popover>
```

`label` names the icon-only button; the glyph inside it needs no `iconTitle`. Do
not add `ariaControls` here: it renders only on al-button's `href` (link)
branch, and an id reference cannot cross the shadow boundary anyway.

`al-popover` `position` is one of: `bottom-center` | `bottom-right` | `bottom-left` | `top-center` | `top-right` | `top-left` | `left` | `left-top` | `right` | `right-top` — no `*-end` / `*-start` aliases. `variant` is `default` or `menu`.

**Anchoring guidance:** the first word of `position` is the side of the trigger the panel opens on, the second the direction the panel extends (measured, left-to-right). A trigger at the right edge of its container (a kebab in `al-card`'s `action-right` slot, an account menu ending a header) wants `position="bottom-left"`: the panel's right edge meets the trigger's, so it opens DOWNWARD and INWARD. `bottom-right` runs off the edge; it suits a trigger at the left edge.

**Event bind site:** `<al-menu-item>` dispatches `onMenuItemSelect` with `bubbles: true, composed: true`, so **bind it once on `<al-menu>`**, not on each item — `e.detail.value` is the selected item's `value`:

```html
<al-menu @onMenuItemSelect=${(e) => handleSelect(e.detail.value)}>
  <al-menu-item value="edit" label="Edit">Edit</al-menu-item>
  …
</al-menu>
```

**Card with a primary action in the corner:**

```html
<al-card>
  <div slot="header">Title</div>
  <p>Body</p>
  <al-button slot="actions-end">View</al-button>
</al-card>
```

`al-card` slots: `image` (media above the header), `header` (the heading row),
`action-right` (top-right, a single control like a kebab), default slot (body),
`actions-start` / **`actions-end`** (bottom row, leading / trailing edge —
`actions-end` is the canonical bottom-right primary action), and `footer` (a
footer row on a tinted ground).

**Header row / atom cluster inside a slot:**

A common pattern — avatar + display name + status badge sitting on one
line — projects multiple atoms into a single slot. Three rules:

1. **Use `<al-layout>`, not a utility-classed `<div>`.** The `.al-u-*`
   classes in `css/main.css` DO style light-DOM elements, slotted ones
   included (measured 2026-11-29: a `<div slot="header" class="al-u-gap-sm
   al-u-gap--row">` in an upgraded `<al-card>` computes `display: flex`, row,
   12px gap), but only as a flex column or row with a gap — no cross-axis
   alignment, distribution or wrapping (`al-u-align-center` does not exist) —
   and arrangement is `<al-layout>`'s job by rule. (The utility sheet
   `ALElement.connectedCallback()` adopts into each shadow root serves
   `styleModifier` INSIDE a component; it plays no part in light-DOM markup.)
2. **`<al-layout>` is the arrangement primitive — use it for the cluster.** A
   horizontal cluster is `<al-layout direction="row" align="center">`. (Layout
   used to be a vertical-only stack. It is not any more — do not reintroduce a
   bespoke wrapper on that basis.)
3. **When Layout is slotted into a flex parent, add `grow`.** Layout's host is
   `display: contents`, so its box participates directly in the parent's flex
   row; `grow` gives its own `justify` room to act on. This is what makes
   `<al-layout slot="footer" direction="row" justify="end" grow>` right-align
   inside a `space-between` dialog/popover footer.

```html
<al-card>
  <al-layout slot="header" direction="row" gap="sm" align="center">
    <al-avatar><img src="…" alt="Jane Doe" /></al-avatar>
    <al-heading variant="md" tagName="h3">Jane Doe</al-heading>
    <al-badge variant="success">Active</al-badge>
  </al-layout>
  <p>…body…</p>
  <al-button slot="actions-end">View profile</al-button>
</al-card>
```

**Avatar with status dot:**

```html
<al-avatar hasBadge badgeVariant="success">
  <img src="…" alt="Jane Doe" />
</al-avatar>
```

For a textual status badge next to the name, use a separate `<al-badge variant="success">Active</al-badge>` adjacent to the heading.

**Page-level layout with vertical rhythm:**

Use a single `<al-layout variant="constrained">` for the page measure. Children
land in the centred content column; a child marked **`bleed`** breaks out and
runs edge-to-edge, which removes the need for a container wrapper around
every section.

```html
<al-layout variant="constrained" size="xl" gap="lg">
  <section bleed class="page-banner">…full-width band…</section>
  <al-heading tagName="h1" variant="lg">Page title</al-heading>
  <al-layout variant="grid" columns="12" gap="md">
    <al-card class="al-u-grid__item col:6">…</al-card>
    <al-card class="al-u-grid__item col:6">…</al-card>
  </al-layout>
</al-layout>
```

`bleed` is read by the layout (`::slotted([bleed])`), not declared by any
component, so put it on a plain element as here; on an `al-*` element the
validator reports it as an unknown attribute. (`<al-hero>` is a Southleft
brand-layer component, `@southleft/sl-web-components`, not part of the base
library.)

**One span system.** A `variant="grid"` child spans with the SAME
`al-u-grid__item col:N` / `row:N` classes as the light-DOM `.al-u-grid` utility
(`styles/core/utilities/grid.scss`). Do not add a second span API.

**Theme escape hatch.** `--al-layout-template` overrides the track list of
`variant="grid"` and inherits through the shadow boundary, so a consuming theme
can define any container shape (a fixed sidebar, an asymmetric split) without
the design system growing a variant for it. Pair it with `noCollapse`.

**Dashboards: data, changes, gauges, app shell.** Draw data only with the chart
components: `al-line-chart` (trend), `al-bar-chart` (compare categories,
`isStacked` for parts per category), `al-candlestick-chart` (OHLC, `hasVolume`),
`al-segmented-bar` (one total split into parts), `al-sparkline` (word-sized trend
in a cell or a KPI tile). Never a hand-rolled SVG or a third-party chart library
in an Altitude surface: the components carry the dataviz tokens, keyboard
readout, table view and forced-colours support. A signed change is `al-delta`
(the consumer formats and signs `value`; `trend` is never inferred). A level
inside known bounds is `al-meter` (`al-progress` is task completion). KPI tile:
`al-stat` with an `al-sparkline` or `al-meter` in `slot="chart"`. Table cells:
`al-table` columns with `cellType` `numeric`, `link`, `badge`, `delta`, `meter`
or `sparkline`. App shell: `al-side-nav` + `al-side-nav-item` in
`<al-layout variant="grid" gap="none" style="--al-layout-template: auto minmax(0, 1fr)">`.

### Icon system

Altitude ships the full **Phosphor** set — 1,512 icons, `regular` weight, MIT
licensed, from the `@phosphor-icons/core` devDependency. The roster's source of
truth is `libs/al-web-components/icons/icons-config.mjs`; browse it on the docs
site's icons page (`apps/docs/src/pages/icons.astro`) or with the MCP's
`altitude_search_icons` tool.

**The canonical form is `<al-icon name="…">` with an explicit registration.**
Registration is what makes it tree-shakeable and synchronous (so it renders
under SSR and never flashes an empty box):

```ts
import { caretDown } from '@southleft/al-web-components/components/icon/glyphs';
import { registerIcons } from '@southleft/al-web-components/components/icon/registry';
registerIcons({ 'caret-down': caretDown });
```
```html
<al-icon name="caret-down" size="sm"></al-icon>
```

Rules:

- **Names are Phosphor's, kebab-case** — `x` (not `close`), `plus` (not `add`),
  `caret-down` (not `chevron-down`), `magnifying-glass` (not `search`),
  `dots-three-vertical` (not `dots-vertical`), `gear` (not `settings`).
  Do NOT guess: check `libs/al-web-components/components/icon/catalog.ts`.
- **`iconTitle` is the accessible name** — it produces `role="img"` +
  `aria-label`, so never add your own `aria-label`. Omit it beside visible text
  and the icon is correctly hidden from assistive technology.
- **The 37 `<al-icon-*>` elements are deprecated but still work**, rendering
  Phosphor artwork; `libs/al-web-components/icons/legacy-aliases.json` is the
  only place the legacy→Phosphor mapping is decided. Do NOT flag them as broken;
  do NOT add new ones.
- **`name=` resolves the Phosphor catalog first, a legacy alias only on a miss.**
  Intentional consequence: `<al-icon-list>` renders the legacy bulleted list
  (Phosphor `list-dashes`) while `<al-icon name="list">` renders the Phosphor
  hamburger. Do NOT "fix" this.
- **The lazy loader (`@southleft/al-web-components/components/icon/lazy`) is
  opt-in** — only for icon names from data you do not control: ~13 KB gzipped
  plus a request per icon, and no server-side rendering.
- **The icon webfont is gone** (`.icon-<name>` classes, the `iconfont`
  `@font-face`; `iconfont.css` is an empty deprecation stub). Do NOT reintroduce
  font-based icons.

### Utility classes — the complete `.al-u-*` surface

`styleModifier` accepts these classes, space-separated, and they also style
light-DOM markup on any page that loads `css/main.css`. The list is exhaustive —
**do not invent `al-u-justify-end` / `al-u-display-flex` / `al-u-align-center`
etc.**; a row with right-aligned content is `<al-layout>`. Source:
`libs/al-web-components/styles/core/utilities/*.scss`, also rendered with each
class's declarations at `/docs/utilities` (and `/docs/utilities.md`).

| Family | Class | Notes |
|---|---|---|
| **Spacing** | `al-u-gap`, `al-u-gap-{xxxs\|xxs\|xs\|sm\|md\|lg\|xl\|xxl\|xxxl\|super\|none}` | Vertical stack (flex column) with the named `--al-theme-space-*` gap. Single hyphen: `al-u-gap-sm`, not `al-u-gap--sm`. |
| Spacing | `al-u-gap--row` | Modifier — combine with an `al-u-gap-*` size to switch to a horizontal row (centred on the cross axis) |
| Spacing | `al-u-flex-direction-row` | Standalone row flex without changing gap |
| **Grid** | `al-u-grid` | Grid container; 12 equal `minmax(0, 1fr)` tracks once it holds an `.al-u-grid__item` (the column count is the Sass `$grid-cols`, not a custom property) |
| Grid | `cols:N`, `cols:N@{xs\|sm\|md\|lg\|xl\|xxl}` on `.al-u-grid` | N equal columns; only N that divides 12 (1, 2, 3, 4, 6, 12) |
| Grid | `al-u-grid__item` plus `col:N` / `row:N` / `offset:N`, each also with an `@bp` suffix | A cell spanning N columns / rows, or starting at column N |
| Grid | `al-u-grid--align-center` \| `--align-end` \| `--align-stretch` | `align-items` modifier on the grid |
| Grid | `al-u-grid--justify-center` \| `--justify-end` \| `--justify-space-between` | `justify-content` modifier on the grid |
| **Typography** | `al-u-theme-typography-{body-xs\|body-sm\|body-md\|body-lg\|heading-sm\|heading-md\|heading-lg\|display-sm\|display-md\|display-lg}[-bold]` | Tier 2 — maps to the matching mixin. Prefer these. |
| Typography | `al-typography-preset-<same names>[-bold]` | Tier 1 — pins a literal ramp step. No `al-u-` prefix. |
| **Numeric** | `al-u-tabular-nums` | Tabular figures for columns of numbers; put it on the element that holds the digits |
| **Visibility** | `al-u-is-vishidden` | Visually-hidden (screen-reader only) |
| Visibility | `al-u-is-overflow-hidden` | `overflow: hidden` |

### Tokens you may reference — and where the digests are

Everywhere this document says "the digest", it means one of exactly two files.
Both are **tracked in git**, so they are readable in a bare clone with no build,
and both are regenerated by `pnpm --filter @southleft/al-web-components build` and
drift-gated by the `cem-and-contracts` CI job:

| Digest | Path | Answers |
|---|---|---|
| **Tokens digest** | `.altitude/ai-readiness/tokens-digest.json` | Does this `--al-*` name exist? Which role/suffix combinations are real? Which names are known hallucination targets (`conventions.notExistDoNotInvent`)? |
| **CEM digest** | `.altitude/ai-readiness/cem-digest.json` | Does this tag/attribute/slot/event/enum-value exist? Which review findings are sanctioned and must NOT be flagged (each tag's `doNotFlag` array)? |

Each is also written to `<os.tmpdir()>/ai-readiness-<name>.json` (not a literal
`/tmp` on every platform) for the fleet probe and judge
(`scripts/ai-readiness/run-probe.mjs`, `run-judge.mjs`); regenerate one alone with
`node scripts/ai-readiness/build-tokens-digest.mjs` / `build-cem-digest.mjs`. The raw
values behind the tokens digest are **generated, not tracked** (after
`pnpm --filter @southleft/al-web-components build:tokens`):
`libs/al-web-components/styles/dist/tokens.json` (every `--al-*` name; the digest's
`total` is the live count) and `libs/al-web-components/styles/dist-v5/aliases.json`
(the frozen alias contract, byte-identical to `libs/al-web-components/dist/css/aliases.json`).

**Read the conventions from the digest, not from this page.** The tokens
digest's `conventions` block is generated from the token build, so it cannot
drift; a hand-typed copy of it here did, twice.

| Question | Digest field |
|---|---|
| Which emphasis rungs does `--al-theme-color-content-<role>-*` have? | `conventions.contentColorSuffixesByRole` |
| … `background-<role>-*` / `border-<role>-*`? | `conventions.backgroundColorSuffixesByRole` / `borderColorSuffixesByRole` |
| Font-size stops, font-weight names | `conventions.fontSizeStops` / `fontWeightNames` |
| Names observed being invented | `conventions.notExistDoNotInvent` |
| Rungs that resolve to the same colour in a brand + mode | `palette.collapsedLadders` |

```bash
node -e "console.log(require('./.altitude/ai-readiness/tokens-digest.json').conventions.contentColorSuffixesByRole)"
```

What the colour fields said when last checked (2026-11-29) — the digest wins if
they disagree. The roles are `neutral`, `primary`, `secondary`, `tertiary`,
`info`, `success`, `warning`, `danger`, `inverse`, `disabled`, plus `transparent`
for backgrounds. The rungs run `faint` → `weak` → `default` → `strong` → `bold`,
and not every role ships every rung: `content-neutral` has only `faint`, `weak`
and `default`; `inverse` has `default` and `strong` (`border-inverse` only
`default`); `disabled` only `default`. There is no rung-less name — write
`--al-theme-color-content-neutral-default`, never
`--al-theme-color-content-neutral`. The role once called `default` is `neutral`
(MIGRATION.md §11). **`content-<role>-weak` is the ink painted ON
`background-<role>-default`** (a filled button's or badge's label), not a muted
tint of the hue (`conventions.inkNamingWarning`). The other families — font size
and weight, border width and radius, spacing, animation, the focus ring — are
tabulated in [`.altitude/TOKENS.md` § "Token families at a glance"](./.altitude/TOKENS.md#token-families-at-a-glance).

**Do not invent** — the digest's `notExistDoNotInvent` list:
`--al-theme-focus-ring-*` (the real colour is `--al-theme-color-focus-ring`;
draw the ring with the `al-focus` mixin),
`--al-theme-transition-duration-*` (use `--al-animation-duration-*`),
`--al-theme-color-content-neutral-bold` and
`--al-theme-color-content-default-weaker`. T-shirt font sizes
(`--al-font-size-sm` …) do not exist: the scale is numeric.

When in doubt: `grep -c "<your-token-name>" libs/al-web-components/styles/dist/tokens.json`
(after `build:tokens`), or read the docs site's `/docs/llms-tokens.txt`, before you ship it.

### ALElement public API

The `ALElement` helpers your component will use. The CEM describes only the
public element contract, so they are listed here:

```ts
// Dispatch a custom event with bubbles + composed. detailObj is the public payload.
this.dispatch({
  eventName: 'onChipClose',
  e?: Event,                 // optional originating event (re-surfaced under detail.originalEvent)
  detailObj?: { [k]: unknown },
  optionsObj?: EventInit,
}): CustomEvent;

// Build a classMap including the base class, an inherited styleModifier, and your modifiers.
this.componentClassNames(
  baseClassName: string,
  additionalClassNames?: { [cls]: boolean }
): DirectiveResult;

// Slot helpers: whether the named slot has light-DOM children.
// Implemented via querySelector — evaluated once at render time.
// **Non-reactive.** If slot content can change at runtime (icons added
// later, conditional slotted children), add `@slotchange=${() => this.requestUpdate()}`
// on the `<slot>` element so the host re-renders when assigned nodes change.
this.slotEmpty(slotName?: string): boolean;
this.slotNotEmpty(slotName?: string): boolean;

// Inherited: utility class strings from the `styleModifier` attribute,
// already wired into componentClassNames() — just declare it as a property.
@property() accessor styleModifier: string;
```

`ALElement.connectedCallback()` adopts the shared utility stylesheet
into your shadow root automatically — utility classes passed via
`styleModifier` (e.g. `al-u-gap-lg`) will apply inside the shadow.

For a React wrapper (`libs/al-react/src/components/<Name>/`):
`createComponent({react, tagName, elementClass, events})` from `@lit/react`,
auto-generated by `pnpm --filter @southleft/al-react plop`; don't hand-edit
defensively.

## What NOT to do

- Don't hand-edit `custom-elements.json`. Regenerate via the script.
- DO hand-edit `libs/al-web-components/styles/tokens-dtcg/` — it is the tracked
  DTCG token source. Set `$value`, `$type` AND
  `$extensions["org.altitude.token"].cssType`, then run
  `pnpm run generate:token-metadata`; a token with no `cssType` gets no
  `cssProperties` allow-list (`scripts/lib/dtcg-token.mjs`).
- Don't introduce a new dependency without saying why in the PR — there is no
  plan task to map it to any more.
- Don't bypass G2 by force-pushing past the migration-gate workflow.
- Don't hand-write `--al-*` token values into a stylesheet (`:root { --al-… }` or
  anywhere else). Token values come only from the generated bundles —
  `css/main.css` and `project/<id>.css`, built from `tokens-dtcg/` — and a
  component's own override surface is its documented `--al-<component>-*` hooks.
