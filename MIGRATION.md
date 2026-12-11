# Altitude 1.x → 2.x migration guide

Altitude v2 changes the theming model from a single global `<style>`
mutation to two static stylesheets — the base sheet and one design system's
token bundle — plus a scoped `<al-theme>` host for the mode and the other
axes. Most consumers can migrate in a few edits + a `pnpm upgrade`.

## TL;DR

```diff
- import { register } from 'altitude-web-components';
+ import { registerAltitude } from 'altitude-web-components/directives/register';
- register({ elements: [...], suffix: process.env.VERSION });
+ registerAltitude({ mode: 'versioned', suffix: process.env.VERSION }, [...]);
```

(A plain-HTML or template-framework app calls neither: it sets
`window.alAutoRegistry = true` inline in `<head>` — see §2.)

```diff
  <head>
+   <link rel="stylesheet" href="altitude-web-components/css/main.css" />
+   <link rel="stylesheet" href="altitude-web-components/project/altitude.css" />
  </head>
  <body>
+   <al-theme color-scheme="dark">
      <al-button>Save</al-button>
+   </al-theme>
  </body>
```

```diff
- "react": "18.2.0"
+ "react": "^19"
```

That's the migration. The rest of this guide explains why and when.

## 1. Load the design system's stylesheet and wrap your tree in `<al-theme>`

In v1, the `<al-theme-switcher>` mutated a global `<style id="al-tokens-sheet">`
node and `ALElement` regex-stripped that into every shadow root. v2 replaces
both:

- **The tokens are static stylesheets you load once.** `css/main.css` is the
  base: the reset, the cascade layers, the base element styles, the utility
  classes and a default token set. `project/<id>.css` is one design system —
  `altitude` or `southleft` — with every token, its default (dark) mode on
  `:root` and a `[data-al-color-scheme='light']` / `[data-al-color-scheme='dark']` block per
  mode. The design system is the stylesheet the page loads; no attribute
  chooses it.
- **`<al-theme>` is a scoped host for the mode and four axes** —
  `mode`, `density`, `contrast`, `motion` and `shape`. It carries no palette:
  it mirrors `mode` onto itself as `data-al-color-scheme`, which the stylesheet's
  blocks select, so a nested host can switch one region's mode.

**Before** (v1):

```html
<body>
  <al-theme-switcher></al-theme-switcher>
  <al-button>Hello</al-button>
</body>
<!-- token bundle injected at runtime via document.head.appendChild -->
```

**After** (v2):

```html
<html lang="en" data-al-color-scheme="dark">
  <head>
    <link rel="stylesheet" href="altitude-web-components/css/main.css" />
    <link rel="stylesheet" href="altitude-web-components/project/altitude.css" />
  </head>
  <body>
    <al-theme color-scheme="dark">
      <al-theme-switcher></al-theme-switcher>
      <al-button>Hello</al-button>
    </al-theme>
  </body>
</html>
```

### Load `main.css` first, and set the mode on `<html>`

Both stylesheets declare tokens on `:root` at the same specificity, so **the
one loaded last wins**. Load `main.css` first and the system stylesheet after
it. Reversed, a Southleft page renders Altitude's type, radii and dark
colours, even under `data-al-color-scheme="light"` (measured 2026-11-29). A bundler
that reorders CSS can do the same: the docs site, where Astro appends its own
bundle last, must link `main.css` itself, ahead of the bundle (the docs site
does). Each bundle also declares its values on `[data-al-theme='<id>']`, for
a page that must host two systems; don't put that attribute on an `<al-theme>`
whose axes you set, because the bundle's rule on that element outranks the
host's own axis rules.

The stylesheet's `:root` default is dark, and `<al-theme>` renders no box
(`display: contents`), so it does not repaint the page background. A light page
sets `data-al-color-scheme="light"` on `<html>` as well as on its outermost
`<al-theme>`; without it, light content sits on a dark page body.

A nested `<al-theme>` inherits every axis it does not set, `mode` and
`contrast` included. An outermost host with no mode on it or above it renders
`light`.

### One design system per page

The `[data-al-color-scheme]` blocks are not scoped to a design system. With two
system stylesheets loaded in one document, the one loaded last supplies the
mode values for every subtree, so the other system's mode-dependent colours
come out wrong (measured 2026-11-29). Render one design system per document.
Note too that an element carrying `data-al-theme="<id>"` restarts that
system in its default (dark) mode unless the same element carries a mode, as
`<al-theme mode>` does.

### If you adopted a pre-release 2.0 build: `brand` is gone

Builds before 2026-09-10 (#42) had a `brand` attribute on `<al-theme>`, and
the token values lived inside the component as `:host([brand])` /
`:host([mode])` rules. It was removed before 2.0.0 shipped. Replace
`<al-theme brand="southleft" color-scheme="dark">` with the system's stylesheet,
`project/southleft.css`, plus `<al-theme color-scheme="dark">`. Removing the
attribute alone renders the default system, because nothing else selects one.
Both shipped systems now build both modes (Southleft gained its light "paper"
mode).

### Legacy fallback — REMOVED 2026-12-10

`<al-theme-switcher>` used to swap a whole `<style id="al-tokens-sheet">` of
precompiled v2 tokens into `document.head` when it found no `<al-theme>`
ancestor. That fallback is gone. The switcher is now a display-settings
drawer (colour scheme, density, text size, contrast, motion, shape): inside an
`<al-theme>` (plain or versioned tag) it sets that host, and with none above it
it sets the `data-al-*` attributes on `<html>`, which the design system's
stylesheet selects on. `scopedOnly` remains as a no-op property until v4, and
`setTheme('dark' | 'light' | 'southleft')` still sets the colour scheme
(`southleft` sets dark; a design system is the stylesheet the page loads). New
code calls `setAxis('color-scheme', 'dark')`. See § 13.

## 2. Switch to the explicit registry modes

`registerAltitude({ mode, suffix?, prefix? }, elements)` replaces the
opaque `register({ suffix })` API. The legacy export keeps working —
nothing breaks — but new code should use the explicit form.

| Need | Call |
|---|---|
| Standard `<al-button>` tags | `registerAltitude({ mode: 'stable' }, els)` |
| Coexist with another Altitude version | `registerAltitude({ mode: 'versioned', suffix: pkg.version }, els)` |
| Register manually later | `registerAltitude({ mode: 'manual' }, els)` |

`stable` is the default for new apps. `versioned` is for micro-frontends.
`manual` is for tests / SSR. `elements` is a list of `[tagName, Class]`
tuples, such as `[[ALButton.el, ALButton]]`, and `versioned` without a `suffix`
throws in development and defines nothing in production.

Most apps call none of these. Plain HTML, Astro, Svelte and Angular set
`window.alAutoRegistry = true` in an inline `<script>` in `<head>`, before any
module script, and then a side-effect import such as
`import 'altitude-web-components/components/button'` defines its element.
React apps use `altitude-react`, whose wrappers register their own
version-suffixed elements. Use one path per document. The full model is
`.altitude/REGISTRATION.md` in the repository.

## 3. Upgrade React (if consuming `altitude-react`)

```diff
- "react": "18.2.0",
- "react-dom": "18.2.0",
+ "react": "^19",
+ "react-dom": "^19",
```

altitude-react's `@lit/react`-backed wrappers handle the rest. R19 + custom
elements still requires the explicit `events` map on each wrapper for
listeners to bind — every shipped wrapper already declares this.

### `<ALTheme>` — the React theming host

`altitude-react` now ships a wrapper for `<al-theme>`, so a React tree can be
themed without dropping to raw custom elements:

```tsx
import 'altitude-web-components/css/main.css';
import 'altitude-web-components/project/southleft.css';
import { ALTheme, ALButton } from 'altitude-react';

<ALTheme colorScheme="dark">
  <ALButton>Label</ALButton>
</ALTheme>;
```

The stylesheets are the same two as in §1; the React package does not load
them for you.

Two things to know.

**The tag is versioned.** `altitude-react` registers with
`suffix: PackageJson.version`, so the element in the DOM is
`<al-theme-2-0-0>` (for 2.0.0), not `<al-theme>`. Anything that looks a theme
host up by tag name will not find it — including `<al-theme-switcher>`, whose
`closest('al-theme')` walk is hardcoded to the plain tag. Set the axes on
`<ALTheme>` directly rather than relying on that walk.

**Pass only the axes you mean.** Every axis is optional; omitting one leaves
its `data-al-*` attribute off, which is how you say "no position on this
axis" (the region inherits). Pass `default` to reset a region.

Every axis is a `data-al-<axis>` attribute selected by the design system's
stylesheet; the element mirrors each prop onto it, so `<ALTheme>` is a plain
`createComponent` wrapper like every other one (since #117). Without React
you can skip the component: `<section data-al-density="compact">`.

### Theme presets — RETIRED 2026-08-25

Both Storybooks carried a **Preset** toolbar dropdown over one shared module.
Storybook was retired on 2026-08-25 and nothing replaced the dropdown, the
`parameters.alPreset` opt-out, or the `test:preset-parity` script — the checker
and its root alias were both deleted. Set the axes on `<ALTheme>` /
`<al-theme>` directly.

The preset *data* survived the move, at `libs/al-web-components/theme-presets.ts`
— four brand × mode pairs plus the vocabulary of the other axes. It is not a
consumer-facing API; its two readers are the story fixture and `apps/home`'s
stats generator.

## 4. New props on existing components

- `<al-theme>` props: `mode` (light|dark), `density`
  (default|compact|comfortable), `contrast` (weak|default|strong), `motion`
  (full|reduced|expressive — falls back to `prefers-reduced-motion`), `shape`
  (default|sharp|pill). There is no `brand` (§1).
- `<al-theme-switcher>` adds `scopedOnly` to suppress the legacy
  global-style fallback.

## 4b. Icons — Phosphor

Altitude now ships the full [Phosphor](https://phosphoricons.com) set (1,512
icons, `regular` weight, MIT) instead of 37 hand-authored SVGs.

**Existing markup keeps working.** All 37 `<al-icon-*>` elements and their
`ALIcon*` React wrappers still exist and are still exported — they now render
Phosphor artwork, so **icons will look different**. Phosphor's regular stroke is
heavier than the old Altitude line work; budget a visual pass. The elements are
deprecated and will be removed in 3.0.

New code should use the name-based API with an explicit registration, which is
tree-shakeable and renders synchronously (SSR-safe, no placeholder flash):

```ts
import { caretDown } from 'altitude-web-components/components/icon/glyphs';
import { registerIcons } from 'altitude-web-components/components/icon/registry';
registerIcons({ 'caret-down': caretDown });
```
```html
<al-icon name="caret-down" size="sm"></al-icon>
```

If icon names come from data you don't control, opt into the loader once —
~13 KB gzipped plus a request per icon, and it cannot render server-side:

```ts
import 'altitude-web-components/components/icon/lazy';
```

(The package's export map has no `./dist/*` entry, so an import of
`altitude-web-components/dist/…` fails module resolution with
`ERR_PACKAGE_PATH_NOT_EXPORTED`. Use the `components/icon/*` specifiers above.)

### Legacy name → Phosphor name

| 1.x | 2.x | | 1.x | 2.x |
|---|---|---|---|---|
| `add` | `plus` | | `menu` | `list` |
| `attachment` | `paperclip` | | `pin` | `map-pin-simple-line` |
| `chevron-down` | `caret-down` | | `search` | `magnifying-glass` |
| `chevron-left` | `caret-left` | | `send` | `paper-plane-tilt` |
| `chevron-right` | `caret-right` | | `settings` | `gear` |
| `chevron-up` | `caret-up` | | `success` | `check-circle` |
| `close` | `x` | | `support` | `headset` |
| `document` | `file-text` | | `warning-triangle` | `warning` |
| `dots-horizontal` | `dots-three` | | `emoji` | `smiley` |
| `dots-vertical` | `dots-three-vertical` | | `filter` | `funnel` |
| `help` | `question` | | `home` | `house` |
| `layout-masonry` | `squares-four` | | `list` | `list-dashes` |

Unchanged: `bell`, `bookmark`, `calendar`, `check`, `clock`, `copy`, `info`,
`minus`, `sign-in`, `sign-out`, `star`, `user`, `warning-circle`.

The full map lives in `libs/al-web-components/icons/legacy-aliases.json`.
`<al-icon name="close">` also still resolves, because the alias map is consulted
when a name isn't a Phosphor icon.

> **One deliberate collision.** `<al-icon-list>` renders the legacy bulleted list
> (Phosphor `list-dashes`), but `<al-icon name="list">` renders the Phosphor
> hamburger. Name lookup checks the Phosphor catalog before the alias map, so a
> legacy name can never shadow a real Phosphor icon. Migrate `<al-icon-list>` to
> `<al-icon name="list-dashes">`.

### Icon webfont

The generated icon webfont is **removed**. The `.icon-<name>` utility classes and
the `iconfont` `@font-face` no longer exist; `dist/fonts/iconfont.css` ships as an
empty deprecation stub for one minor version so existing `@import`s don't 404.
At 1,512 glyphs the base64-inlined font would have been ~275–400 KB. Replace
`<span class="icon-close">` with `<al-icon name="x">`.

## 5. Tokens you may still rely on

Token names are pinned by the alias map
(`libs/al-web-components/styles/dist/aliases.json`), which gates
deprecation through the 3.0 compat budget. v2 ships the same names apart from
the colour renames in §11 (`default` → `neutral`) and additions.

The v3 token architecture renames them again, with the v2 names still emitted
beside their successors: see §12.

If you're authoring against `--al-*` directly, no change. If you used
`var(--al-theme-color-background-neutral-default)` etc., those still resolve to
the same values in v2's default theme.

## 6. Build / dev tooling

- v2 ships **Vite** as the library builder (webpack removed) — `^7.1.12` today,
  and Vite 5 when this guide was written. Plus **pnpm 9** workspaces and
  **Node 22 LTS**.
- Sass is on `@use` / `@forward` with the modern compiler API — zero
  deprecation warnings in the build pipeline.
- **Storybook is gone.** v2 originally shipped Storybook 10 on the
  `@storybook/web-components-vite` / `@storybook/react-vite` frameworks; both
  Storybooks and their `.storybook/` directories were deleted on **2026-08-25**
  and nothing replaced them as a component explorer. If you were consuming
  Altitude's Storybook: the documentation site is `apps/docs`
  (<https://altitude.pages.dev/docs>), and the isolated render surface is
  `libs/al-web-components/story-fixture` (`pnpm run build:story-fixture`).
  `*.stories.ts` files themselves survived and are still authored — the fixture,
  the docs previews, and the MCP all read them.

## 7. SSR

`@lit-labs/ssr` renders the v2 components with Declarative Shadow DOM.
See `.altitude/SSR.md` for the matrix.

## 8. CI checklists for consumers

- Replace `register({...})` with `registerAltitude({mode:'stable'}, ...)`
  (or the `window.alAutoRegistry` flag for template frameworks, §2).
- Load `css/main.css`, then your design system's `project/<id>.css`.
- Wrap your app shell in `<al-theme>`, and set `data-al-color-scheme` on `<html>`.
- Update React (and `@lit/react`) to v19.
- Run the usage validator that ships in the package over your markup:
  `npx altitude-validate <dir>` (`--json` for one machine-readable envelope).
  It checks elements, attributes, slots, enum values and token names against
  the shipped manifest.

## 9. What was removed

- `getGlobalStyles()` regex-strip path inside `ALElement` is gone (T4.3).
  The method survives and now returns the shared `.al-u-*` utility sheet that
  `connectedCallback()` adopts into each shadow root.
- `setGlobalStyles()` is gone. It injected the whole of `main.scss` into a
  `<style>` at runtime through a webpack-only loader; load
  `altitude-web-components/css/main.css` instead. Its source file still
  sits in `directives/`, but it is not built (the package carries only a stale
  type declaration for it), so do not import it.
- `<al-theme>`'s pre-release `brand` attribute is gone (2026-09-10, before
  2.0.0 shipped) — see §1.
- The legacy SD v3 pipeline (`tokens-config.js`) and the `wca` (legacy
  manifest analyzer) are gone (T6.2). The v5 pipeline ships the same
  byte-identical `--al-*` output.

## 10. Layout consolidation — one arrangement primitive

v2 collapses every "where do boxes sit" concern onto a single component,
`<al-layout>`. Before, arrangement was spread across six layout components and
sixteen components carrying their own arrangement props under nine different
names (`orientation`, `gap`, `alignment`, `align`, `direction`, `behavior`,
`justify`, `verticalAlignment`, `mediaPosition`). "Row or column" alone was
spelled three ways.

### The new `<al-layout>`

The attribute synopsis (a summary of the API, not markup to paste):

```text
<al-layout
  variant="constrained|grid|bento"             <!-- omit for flow -->
  direction="row|column"                       <!-- default column -->
  gap="none|xs|sm|md|lg|xl"                    <!-- default 16px -->
  align="start|center|end|stretch"             <!-- cross axis -->
  justify="start|center|end|between"           <!-- main axis -->
  size="sm|md|lg|xl|xxl|full"                  <!-- constrained: the measure -->
  gutter="none|sm|md|lg"                       <!-- constrained: track width -->
  columns="1-12"                               <!-- grid: column count -->
  wrap grow responsive fullHeight noCollapse>
```

Layout owns three orthogonal jobs, chosen by `variant`:

- **flow** (no variant) — stack or row content.
- **constrained** — the page measure. Children sit in a centred content column
  capped at `size`, with gutter tracks either side. **A child marked `bleed`
  breaks out and runs edge-to-edge.** This is the "constrained layout" pattern —
  the page declares its measure once and each child decides whether it lives
  inside it, so sections no longer each need their own container wrapper.
- **grid** — an N-column grid. Children span with the SAME
  `al-u-grid__item col:N` classes the `.al-u-grid` utility uses; there is only
  one span system in the design system.
- **bento** — a 12-column auto-row grid; children are tiles that span with the
  same `al-u-grid__item col:N` / `row:N` classes.

```html
<al-layout variant="constrained" size="xl">
  <section bleed class="feature-band">…full-width band…</section>
  <al-heading tagName="h2">Features</al-heading>
</al-layout>
```

`bleed` is read by the layout, not declared by any component, so it goes on a
plain element. (`<al-hero>` belongs to the Southleft brand layer,
`@southleft/sl-web-components`, not to this library.)

Two behaviours worth knowing:

- **`<al-layout>`'s host is `display: contents`.** Its layout box participates
  directly in a flex/grid parent, which is what makes it work when projected
  into a slot. Add **`grow`** when it needs to absorb the parent's free space —
  required for `justify` to have room to act on inside a `space-between`
  dialog or popover footer.
- **`min-height: 100vh` is now opt-in via `fullHeight`.** It used to be
  unconditional, which made `<al-layout>` unusable for anything smaller than a
  page. **Every page shell must add `fullHeight` or it will collapse to content
  height.**

### Removed components

| Removed | Replacement |
|---|---|
| `al-button-group` | `<al-layout direction="row">` |
| `al-layout-container` | `<al-layout variant="constrained">` |
| `al-layout-section` | a plain child of `<al-layout>` |
| `al-bento-grid` | `<al-layout variant="bento">` |
| `al-split-content` | `<al-layout direction="row" wrap>` + a theme class |
| `variant="sidebar-left\|sidebar-right"` | `<al-layout variant="grid">` + `--al-layout-template` |

```diff
- <al-button-group alignment="right">
+ <al-layout direction="row" justify="end" grow>
- <al-button-group alignment="center">
+ <al-layout direction="row" justify="center" grow>
- <al-button-group behavior="stacked">
+ <al-layout>
- <al-button-group behavior="stretched">
+ <al-layout variant="grid" columns="2" gap="sm" noCollapse>  <!-- one column per button; add fullWidth to each al-button -->
- <al-button-group behavior="responsive">
+ <al-layout direction="row" responsive>

- <al-layout-container>
+ <al-layout variant="constrained" size="xl" gutter="sm">

- <al-bento-grid>
+ <al-layout variant="bento">
```

### The sidebar variants are gone

`sidebar-left` / `sidebar-right` hardcoded one ratio (40% / 1fr at `md`). A page
now declares its own track list through `--al-layout-template`, which inherits
through the shadow boundary into `variant="grid"`. Pair it with `noCollapse` so
the page owns the responsive story:

```diff
- <al-layout variant="sidebar-left" gap="none">
+ <al-layout variant="grid" gap="none" fullHeight noCollapse class="app-shell">
```

```css
.app-shell { --al-layout-template: 1fr; }

@media all and (min-width: 768px) {
  .app-shell {
    --al-layout-template: 320px minmax(0, 1fr);
  }
}
```

This is strictly more capable than the old variant — any track list works, not
just 40%/1fr — and it is how `al-split-content` was retired too: the two-column
media/content band is now theme CSS applied to an `<al-layout direction="row"
wrap>`, because the differing column flex-bases that make it stack intrinsically
are a page-design decision, not a design-system behaviour.

### Group components kept their semantics, lost their arrangement

These components still exist — they own real behaviour a layout box cannot
express — but their arrangement props are gone. Nest the slotted content in an
`<al-layout>` instead.

| Component | Still owns | Removed prop |
|---|---|---|
| `al-checkbox-group` | `<fieldset>`/`<legend>`, field note, required/disabled cascade | `variant="horizontal"` |
| `al-radio-group` | the above + arrow-key roving selection | `variant="horizontal"` |

`al-toggle-button-group` was in this table until 2026-08-27, when it was
removed too. It returned on 2026-12-10 with semantics only (selection, a
labelled `role="group"`, one tab stop with arrow-key focus) and no arrangement
props: nest the buttons in `<al-layout direction="row" gap="none">` inside it,
give each a `value`, and read `value` or `onToggleButtonGroupChange`.

`al-chip-group` and `al-toast-group` have been **removed** entirely. Replace
`<al-chip-group>` with `<al-layout direction="row" wrap>`; the "+N" overflow
counter has no replacement. `<al-toast-group>` has no replacement either —
position `<al-toast>` yourself. `al-toast`'s `onToastGroupOpen` event is
renamed `onToastOpen` now that no group exists to name.

```diff
- <al-radio-group label="Posted at" variant="horizontal">
-   <al-radio>Any time</al-radio>
-   <al-radio>Last 24 hours</al-radio>
- </al-radio-group>
+ <al-radio-group label="Posted at">
+   <al-layout direction="row" wrap gap="md">
+     <al-radio>Any time</al-radio>
+     <al-radio>Last 24 hours</al-radio>
+   </al-layout>
+ </al-radio-group>
```

### Renamed for one vocabulary

`al-list` and `al-time-selector-list` cannot delegate to `<al-layout>` — a
layout box between a `<ul>` and its `<li>` children would break list semantics —
so they keep their own arrangement but now use Layout's names.

```diff
- <al-list orientation="horizontal">
+ <al-list direction="row">

- <al-time-selector-list orientation="horizontal">
+ <al-time-selector-list direction="row">
```

(`al-split-content` is not part of this rename — it was removed entirely; see
the "Removed components" table above for its `<al-layout direction="row" wrap>`
replacement.)

Note: `orientation` on the internal menu controller is unchanged — there it
means keyboard navigation direction, not layout.

### The rule going forward

**If a wrapper would own no behaviour, no ARIA relationship, and no state, it
is not a component — it is `<al-layout>` with props.** Do not add a
`direction`/`gap`/`align`/`justify` prop to a new component, and do not
hand-roll flex or grid to arrange slotted children.

## 11. Colour tokens — `default` became `neutral`, and every semantic family carries a five-step ramp

Two changes to the tier-2 colour tokens, both breaking.

### `theme.color.{background,content,border}.default-*` → `neutral-*`

The family that used to be called `default` is the neutral (grey) ramp, and it
now says so. The step names are unchanged; the bare `default` token becomes
`neutral-default`. The Figma variables carry the same rename.

```diff
- var(--al-theme-color-background-default)
+ var(--al-theme-color-background-neutral-default)
- var(--al-theme-color-background-default-weak)
+ var(--al-theme-color-background-neutral-weak)
- var(--al-theme-color-background-default-strong)
+ var(--al-theme-color-background-neutral-strong)
- var(--al-theme-color-background-default-bold)
+ var(--al-theme-color-background-neutral-bold)

- var(--al-theme-color-content-default)
+ var(--al-theme-color-content-neutral-default)
- var(--al-theme-color-content-default-weak)
+ var(--al-theme-color-content-neutral-weak)
- var(--al-theme-color-content-default-faint)
+ var(--al-theme-color-content-neutral-faint)

- var(--al-theme-color-border-default)
+ var(--al-theme-color-border-neutral-default)
- var(--al-theme-color-border-default-weak)
+ var(--al-theme-color-border-neutral-weak)
- var(--al-theme-color-border-default-strong)
+ var(--al-theme-color-border-neutral-strong)
```

A find-and-replace of `color-background-default`, `color-content-default` and
`color-border-default` with the `-neutral-` form covers every case; the old
names are no longer emitted. (`disabled-default`, `inverse-default`,
`transparent-default` and the `<family>-default` steps are not part of this —
there `default` is the step, not the family.) The Southleft brand's
`background.default-stronger` override folded into `neutral-bold`.

### Every semantic family now has `faint` / `weak` / `default` / `strong` / `bold`

`primary`, `secondary`, `tertiary`, `info`, `success`, `warning` and `danger`
each expose all five steps for `background`, `content` and `border`. Existing
steps kept their values; the new ones (63 tokens) follow each family's tier-1
ramp. `tertiary` is new to tier 2 entirely. Nothing you already use changes
value — this is additive apart from the rename above.

## 12. Tokens v2 → v3 — four tiers, new names

v3 reorganises every token into four tiers
([`.altitude/TOKEN-ARCHITECTURE.md`](./.altitude/TOKEN-ARCHITECTURE.md)):

| Tier | Emitted as | What you do with it |
|---|---|---|
| 1 Primitive | `--al-primitive-*` | nothing: emitted so the theme engine can re-theme a page, never read |
| 2 Semantic | `--al-semantic-*` | read it; this is the public variable API |
| 3 Recipe | `--al-recipe-*` | assign it on `:root` or a subtree to restyle every wearer; never read, never declared |
| 4 Component | `--al-component-*` | set it to override one component; generated, listed per component in `custom-elements.json` |

A sized ladder keeps its v2 rung names and values (`@` is the unnamed default
and is dropped from the name: `semantic.space.@` is `--al-semantic-space`);
doubled letters become numbers (`xxs` → `2xs`, `super` → `4xl`). Colour
emphasis was renamed (`faint / weak / default / strong / bold` →
`weaker / weak / @ / strong / stronger`), the neutral ladder lost its role
word (`--al-theme-color-background-neutral-default` →
`--al-semantic-color-background`), and ink on a filled hue is
`--al-semantic-color-content-on-<role>`.

**Nothing breaks yet.** Every v2 name that was renamed, made private or
restructured is still emitted beside its successor with the same value
(`pnpm run check:token-legacy` gates that), and the hand-written
`--al-<component>-*` hooks sit inside the generated `--al-component-*` chain.
Both are planned for removal in v4 (#111).

What to change:

1. **Renamed names**: replace them; the value is identical. Inside this repo,
   `node libs/al-web-components/styles/scripts/migrate-v3/codemod-token-rename.mjs --write` does it.
2. **A primitive** (`--al-color-*`, `--al-space-*`, `--al-border-radius-<n>`,
   …): read the semantic token for the role instead. `pnpm lint:styles`
   (`altitude/primitive-ref`) fails a `var()` read of `--al-primitive-*`.
3. **A `font` shorthand** (`--al-theme-typography-*`,
   `--al-typography-preset-*`): wear the typography recipe
   (`@include al-recipe-typography-body-md;`), or in plain CSS build the
   shorthand from `--al-semantic-typography-<role>-<size>-{font-family,font-size,line-height}`.
4. **A removed name**: the table gives the reason and the replacement.
5. **A brand token set**: it moved from `tier-2/brand/<brand>/` to one
   override file, `tier-01-primitive/theme/theme.<brand>.json`: whole restated ramps
   (`primitive.*`) and reasoned rebinds (`semantic.*`, per scheme under
   `semantic.color-scheme.<scheme>.*`), as Mortar's theme files. See
   [`.altitude/BRANDS.md`](./.altitude/BRANDS.md) §6.

### Theme axes and surfaces follow Mortar (these DO change rendering)

- **Density** is `default | compact | comfortable`. `compact` moves every
  spacing rung and the control heights one step down; `comfortable` moves the
  spacing one step up. `cozy` is gone: use `compact`. A `density="comfortable"`
  you wrote to mean "the default" now spaces things out; remove it.
- **Contrast** is `weak | default | strong`: a surface window that slides the
  neutral backgrounds (page, card, raised) one rung quieter or louder. It also
  works as `data-al-contrast` on any element. `contrast="more"` is removed with
  no replacement (disabled content stays at 0.4 opacity); delete it.
- **The light background ladder runs one way**, lighter toward `weaker`:
  `background-weaker` #ffffff (new), `-weak` #f8f7f4 (the page), the default
  #f1f0ea (cards), `-strong` #d5d3cc, `-stronger` #bdbbb2. Light cards are no
  longer white; a surface that must stay white reads
  `--al-semantic-color-background-weaker`. Dark is unchanged apart from the new
  `weaker` rung. [`.altitude/AXES.md`](./.altitude/AXES.md) §2.4-2.5.
- **Every axis is a `data-al-*` attribute.** `data-al-density`,
  `data-al-motion` and `data-al-shape` work on any element, like
  `data-al-color-scheme` and `data-al-contrast`; `<al-theme>` mirrors its props onto
  them. An explicit `default` resets a region. Server-rendered pages serialize
  each mirror beside its prop.

### The token source is DTCG 2025.10 (only if you read the JSON)

`@southleft/al-web-components/tokens/*` now uses the DTCG 2025.10
Format's value forms: colours are `{ colorSpace, components, hex }`
objects, dimensions and durations `{ value, unit }`, numbers JSON numbers,
font weights numbers, shadows `offsetX`/`offsetY`/`inset`, and a translucent
colour a composed colour (`components` by `$ref` plus `alpha`). The CSS
custom properties, `tokens.json` and every built file are unchanged. A tool
that parsed the old strings (`"16px"`, `"#f0f7ff"`) reads the objects
instead, or uses `@southleft/al-web-components/cli/lib/token-value.mjs`,
which reads both. `@southleft/al-web-components/resolver/<project>.resolver.json`
describes each design system's modes as a DTCG 2025.10 resolver for any tool
that reads one. [`.altitude/TOKENS.md`](./.altitude/TOKENS.md)
§ "DTCG 2025.10 format".

### Every v2 name

<!-- token-rename-table:start -->

<!-- Generated by libs/al-web-components/styles/scripts/migrate-v3/gen-migration-table.mjs from .altitude/token-rename-map.json. Do not hand-edit. -->

670 v2 names: 207 renamed, 179 private, 160 restructured, 124 removed.

Merged (several v2 names, one v3 name):

- `--al-semantic-color-background-weak` ← `--al-theme-color-background-neutral-weak`, `--al-theme-color-body-background`

#### Renamed: same value, new name (207)

Replace the old name with the new one. The value is identical, and the old name is still emitted beside the new one through v3. These are the only rows the rename codemod rewrites.

| v2 name | v3 name | Note |
|---|---|---|
| `--al-breakpoint-lg` | `--al-semantic-size-breakpoint-lg` | Emitted as @custom-media, not as a custom property. |
| `--al-breakpoint-md` | `--al-semantic-size-breakpoint-md` | Emitted as @custom-media, not as a custom property. |
| `--al-breakpoint-sm` | `--al-semantic-size-breakpoint-sm` | Emitted as @custom-media, not as a custom property. |
| `--al-breakpoint-xl` | `--al-semantic-size-breakpoint-xl` | Emitted as @custom-media, not as a custom property. |
| `--al-breakpoint-xs` | `--al-semantic-size-breakpoint-xs` | Emitted as @custom-media, not as a custom property. |
| `--al-breakpoint-xxl` | `--al-semantic-size-breakpoint-2xl` | Emitted as @custom-media, not as a custom property. |
| `--al-theme-animation-duration` | `--al-semantic-animation-duration` | owned by the motion axis |
| `--al-theme-animation-duration-long` | `--al-semantic-animation-duration-long` | owned by the motion axis |
| `--al-theme-animation-duration-role-base` | `--al-semantic-animation-duration-base` | owned by the motion axis |
| `--al-theme-animation-duration-role-fast` | `--al-semantic-animation-duration-fast` | owned by the motion axis |
| `--al-theme-animation-duration-role-slow` | `--al-semantic-animation-duration-slow` | owned by the motion axis |
| `--al-theme-animation-timing` | `--al-semantic-animation-easing` | owned by the motion axis |
| `--al-theme-animation-timing-role-emphasized` | `--al-semantic-animation-easing-emphasized` | owned by the motion axis |
| `--al-theme-animation-timing-role-standard` | `--al-semantic-animation-easing-standard` | owned by the motion axis |
| `--al-theme-animation-transition-emphasis` | `--al-semantic-animation-transition-emphasis` | owned by the motion axis |
| `--al-theme-animation-transition-expand` | `--al-semantic-animation-transition-expand` | owned by the motion axis |
| `--al-theme-animation-transition-hover` | `--al-semantic-animation-transition-hover` | owned by the motion axis |
| `--al-theme-animation-transition-overlay` | `--al-semantic-animation-transition-overlay` | owned by the motion axis |
| `--al-theme-border-radius` | `--al-semantic-border-radius` |  |
| `--al-theme-border-radius-lg` | `--al-semantic-border-radius-lg` |  |
| `--al-theme-border-radius-md` | `--al-semantic-border-radius-md` |  |
| `--al-theme-border-radius-pill` | `--al-semantic-border-radius-pill` |  |
| `--al-theme-border-radius-role-action` | `--al-semantic-border-radius-action` | owned by the shape axis |
| `--al-theme-border-radius-role-control` | `--al-semantic-border-radius-control` | owned by the shape axis |
| `--al-theme-border-radius-role-indicator` | `--al-semantic-border-radius-indicator` | owned by the shape axis |
| `--al-theme-border-radius-role-surface` | `--al-semantic-border-radius-surface` | owned by the shape axis |
| `--al-theme-border-radius-round` | `--al-semantic-border-radius-round` |  |
| `--al-theme-border-radius-sm` | `--al-semantic-border-radius-sm` |  |
| `--al-theme-border-radius-xs` | `--al-semantic-border-radius-xs` |  |
| `--al-theme-border-width` | `--al-semantic-border-width` |  |
| `--al-theme-border-width-lg` | `--al-semantic-border-width-lg` |  |
| `--al-theme-border-width-md` | `--al-semantic-border-width-md` |  |
| `--al-theme-box-shadow` | `--al-semantic-effect-box-shadow` |  |
| `--al-theme-box-shadow-lg` | `--al-semantic-effect-box-shadow-lg` |  |
| `--al-theme-box-shadow-md` | `--al-semantic-effect-box-shadow-md` |  |
| `--al-theme-box-shadow-sm` | `--al-semantic-effect-box-shadow-sm` |  |
| `--al-theme-box-shadow-xl` | `--al-semantic-effect-box-shadow-xl` |  |
| `--al-theme-box-shadow-xs` | `--al-semantic-effect-box-shadow-xs` |  |
| `--al-theme-color-background-danger-bold` | `--al-semantic-color-background-danger-stronger` |  |
| `--al-theme-color-background-danger-default` | `--al-semantic-color-background-danger` |  |
| `--al-theme-color-background-danger-faint` | `--al-semantic-color-background-danger-weaker` |  |
| `--al-theme-color-background-danger-strong` | `--al-semantic-color-background-danger-strong` |  |
| `--al-theme-color-background-danger-weak` | `--al-semantic-color-background-danger-weak` |  |
| `--al-theme-color-background-disabled-default` | `--al-semantic-color-background-disabled` |  |
| `--al-theme-color-background-info-bold` | `--al-semantic-color-background-info-stronger` |  |
| `--al-theme-color-background-info-default` | `--al-semantic-color-background-info` |  |
| `--al-theme-color-background-info-faint` | `--al-semantic-color-background-info-weaker` |  |
| `--al-theme-color-background-info-strong` | `--al-semantic-color-background-info-strong` |  |
| `--al-theme-color-background-info-weak` | `--al-semantic-color-background-info-weak` |  |
| `--al-theme-color-background-neutral-bold` | `--al-semantic-color-background-stronger` |  |
| `--al-theme-color-background-neutral-default` | `--al-semantic-color-background` |  |
| `--al-theme-color-background-neutral-strong` | `--al-semantic-color-background-strong` |  |
| `--al-theme-color-background-neutral-weak` | `--al-semantic-color-background-weak` |  |
| `--al-theme-color-background-primary-bold` | `--al-semantic-color-background-primary-stronger` |  |
| `--al-theme-color-background-primary-default` | `--al-semantic-color-background-primary` |  |
| `--al-theme-color-background-primary-faint` | `--al-semantic-color-background-primary-weaker` |  |
| `--al-theme-color-background-primary-strong` | `--al-semantic-color-background-primary-strong` |  |
| `--al-theme-color-background-primary-weak` | `--al-semantic-color-background-primary-weak` |  |
| `--al-theme-color-background-secondary-bold` | `--al-semantic-color-background-secondary-stronger` |  |
| `--al-theme-color-background-secondary-default` | `--al-semantic-color-background-secondary` |  |
| `--al-theme-color-background-secondary-faint` | `--al-semantic-color-background-secondary-weaker` |  |
| `--al-theme-color-background-secondary-strong` | `--al-semantic-color-background-secondary-strong` |  |
| `--al-theme-color-background-secondary-weak` | `--al-semantic-color-background-secondary-weak` |  |
| `--al-theme-color-background-success-bold` | `--al-semantic-color-background-success-stronger` |  |
| `--al-theme-color-background-success-default` | `--al-semantic-color-background-success` |  |
| `--al-theme-color-background-success-faint` | `--al-semantic-color-background-success-weaker` |  |
| `--al-theme-color-background-success-strong` | `--al-semantic-color-background-success-strong` |  |
| `--al-theme-color-background-success-weak` | `--al-semantic-color-background-success-weak` |  |
| `--al-theme-color-background-transparent-default` | `--al-semantic-color-transparent-none` |  |
| `--al-theme-color-background-transparent-strong` | `--al-semantic-color-transparent-backdrop` |  |
| `--al-theme-color-background-transparent-weak` | `--al-semantic-color-transparent-weak` |  |
| `--al-theme-color-background-warning-bold` | `--al-semantic-color-background-warning-stronger` |  |
| `--al-theme-color-background-warning-default` | `--al-semantic-color-background-warning` |  |
| `--al-theme-color-background-warning-faint` | `--al-semantic-color-background-warning-weaker` |  |
| `--al-theme-color-background-warning-strong` | `--al-semantic-color-background-warning-strong` |  |
| `--al-theme-color-background-warning-weak` | `--al-semantic-color-background-warning-weak` |  |
| `--al-theme-color-body-background` | `--al-semantic-color-background-weak` | Old tier-3 alias of background.neutral-weak. |
| `--al-theme-color-border-danger-bold` | `--al-semantic-color-border-danger-stronger` |  |
| `--al-theme-color-border-danger-default` | `--al-semantic-color-border-danger` |  |
| `--al-theme-color-border-danger-faint` | `--al-semantic-color-border-danger-weaker` |  |
| `--al-theme-color-border-danger-strong` | `--al-semantic-color-border-danger-strong` |  |
| `--al-theme-color-border-danger-weak` | `--al-semantic-color-border-danger-weak` |  |
| `--al-theme-color-border-disabled-default` | `--al-semantic-color-border-disabled` |  |
| `--al-theme-color-border-info-bold` | `--al-semantic-color-border-info-stronger` |  |
| `--al-theme-color-border-info-default` | `--al-semantic-color-border-info` |  |
| `--al-theme-color-border-info-faint` | `--al-semantic-color-border-info-weaker` |  |
| `--al-theme-color-border-info-strong` | `--al-semantic-color-border-info-strong` |  |
| `--al-theme-color-border-info-weak` | `--al-semantic-color-border-info-weak` |  |
| `--al-theme-color-border-neutral-bold` | `--al-semantic-color-border-stronger` |  |
| `--al-theme-color-border-neutral-default` | `--al-semantic-color-border` |  |
| `--al-theme-color-border-neutral-strong` | `--al-semantic-color-border-strong` |  |
| `--al-theme-color-border-neutral-weak` | `--al-semantic-color-border-weak` |  |
| `--al-theme-color-border-primary-bold` | `--al-semantic-color-border-primary-stronger` |  |
| `--al-theme-color-border-primary-default` | `--al-semantic-color-border-primary` |  |
| `--al-theme-color-border-primary-faint` | `--al-semantic-color-border-primary-weaker` |  |
| `--al-theme-color-border-primary-strong` | `--al-semantic-color-border-primary-strong` |  |
| `--al-theme-color-border-primary-weak` | `--al-semantic-color-border-primary-weak` |  |
| `--al-theme-color-border-secondary-bold` | `--al-semantic-color-border-secondary-stronger` |  |
| `--al-theme-color-border-secondary-default` | `--al-semantic-color-border-secondary` |  |
| `--al-theme-color-border-secondary-faint` | `--al-semantic-color-border-secondary-weaker` |  |
| `--al-theme-color-border-secondary-strong` | `--al-semantic-color-border-secondary-strong` |  |
| `--al-theme-color-border-secondary-weak` | `--al-semantic-color-border-secondary-weak` |  |
| `--al-theme-color-border-success-bold` | `--al-semantic-color-border-success-stronger` |  |
| `--al-theme-color-border-success-default` | `--al-semantic-color-border-success` |  |
| `--al-theme-color-border-success-faint` | `--al-semantic-color-border-success-weaker` |  |
| `--al-theme-color-border-success-strong` | `--al-semantic-color-border-success-strong` |  |
| `--al-theme-color-border-success-weak` | `--al-semantic-color-border-success-weak` |  |
| `--al-theme-color-border-warning-bold` | `--al-semantic-color-border-warning-stronger` |  |
| `--al-theme-color-border-warning-default` | `--al-semantic-color-border-warning` |  |
| `--al-theme-color-border-warning-faint` | `--al-semantic-color-border-warning-weaker` |  |
| `--al-theme-color-border-warning-strong` | `--al-semantic-color-border-warning-strong` |  |
| `--al-theme-color-border-warning-weak` | `--al-semantic-color-border-warning-weak` |  |
| `--al-theme-color-content-danger-bold` | `--al-semantic-color-content-danger-stronger` |  |
| `--al-theme-color-content-danger-default` | `--al-semantic-color-content-danger` |  |
| `--al-theme-color-content-danger-faint` | `--al-semantic-color-content-danger-weaker` |  |
| `--al-theme-color-content-danger-strong` | `--al-semantic-color-content-danger-strong` |  |
| `--al-theme-color-content-danger-weak` | `--al-semantic-color-content-on-danger` | Was the ink on the filled role; now named as the pairing. |
| `--al-theme-color-content-disabled-default` | `--al-semantic-color-content-disabled` |  |
| `--al-theme-color-content-info-bold` | `--al-semantic-color-content-info-stronger` |  |
| `--al-theme-color-content-info-default` | `--al-semantic-color-content-info` |  |
| `--al-theme-color-content-info-faint` | `--al-semantic-color-content-info-weaker` |  |
| `--al-theme-color-content-info-strong` | `--al-semantic-color-content-info-strong` |  |
| `--al-theme-color-content-info-weak` | `--al-semantic-color-content-on-info` | Was the ink on the filled role; now named as the pairing. |
| `--al-theme-color-content-neutral-default` | `--al-semantic-color-content` |  |
| `--al-theme-color-content-neutral-faint` | `--al-semantic-color-content-weaker` |  |
| `--al-theme-color-content-neutral-weak` | `--al-semantic-color-content-weak` |  |
| `--al-theme-color-content-primary-bold` | `--al-semantic-color-content-primary-stronger` |  |
| `--al-theme-color-content-primary-default` | `--al-semantic-color-content-primary` |  |
| `--al-theme-color-content-primary-faint` | `--al-semantic-color-content-primary-weaker` |  |
| `--al-theme-color-content-primary-strong` | `--al-semantic-color-content-primary-strong` |  |
| `--al-theme-color-content-primary-weak` | `--al-semantic-color-content-on-primary` | Was the ink on the filled role; now named as the pairing. |
| `--al-theme-color-content-secondary-bold` | `--al-semantic-color-content-secondary-stronger` |  |
| `--al-theme-color-content-secondary-default` | `--al-semantic-color-content-secondary` |  |
| `--al-theme-color-content-secondary-faint` | `--al-semantic-color-content-secondary-weaker` |  |
| `--al-theme-color-content-secondary-strong` | `--al-semantic-color-content-secondary-strong` |  |
| `--al-theme-color-content-secondary-weak` | `--al-semantic-color-content-on-secondary` | Was the ink on the filled role; now named as the pairing. |
| `--al-theme-color-content-success-bold` | `--al-semantic-color-content-success-stronger` |  |
| `--al-theme-color-content-success-default` | `--al-semantic-color-content-success` |  |
| `--al-theme-color-content-success-faint` | `--al-semantic-color-content-success-weaker` |  |
| `--al-theme-color-content-success-strong` | `--al-semantic-color-content-success-strong` |  |
| `--al-theme-color-content-success-weak` | `--al-semantic-color-content-on-success` | Was the ink on the filled role; now named as the pairing. |
| `--al-theme-color-content-warning-bold` | `--al-semantic-color-content-warning-stronger` |  |
| `--al-theme-color-content-warning-default` | `--al-semantic-color-content-warning` |  |
| `--al-theme-color-content-warning-faint` | `--al-semantic-color-content-warning-weaker` |  |
| `--al-theme-color-content-warning-strong` | `--al-semantic-color-content-warning-strong` |  |
| `--al-theme-color-content-warning-weak` | `--al-semantic-color-content-on-warning` | Was the ink on the filled role; now named as the pairing. |
| `--al-theme-color-dataviz-categorical-1` | `--al-semantic-color-data-viz-categorical-1` |  |
| `--al-theme-color-dataviz-categorical-2` | `--al-semantic-color-data-viz-categorical-2` |  |
| `--al-theme-color-dataviz-categorical-3` | `--al-semantic-color-data-viz-categorical-3` |  |
| `--al-theme-color-dataviz-categorical-4` | `--al-semantic-color-data-viz-categorical-4` |  |
| `--al-theme-color-dataviz-categorical-5` | `--al-semantic-color-data-viz-categorical-5` |  |
| `--al-theme-color-dataviz-categorical-6` | `--al-semantic-color-data-viz-categorical-6` |  |
| `--al-theme-color-dataviz-categorical-7` | `--al-semantic-color-data-viz-categorical-7` |  |
| `--al-theme-color-dataviz-categorical-8` | `--al-semantic-color-data-viz-categorical-8` |  |
| `--al-theme-color-dataviz-muted` | `--al-semantic-color-data-viz-muted` |  |
| `--al-theme-color-dataviz-negative` | `--al-semantic-color-data-viz-negative` |  |
| `--al-theme-color-dataviz-positive` | `--al-semantic-color-data-viz-positive` |  |
| `--al-theme-color-dataviz-sequential-1` | `--al-semantic-color-data-viz-sequential-1` |  |
| `--al-theme-color-dataviz-sequential-2` | `--al-semantic-color-data-viz-sequential-2` |  |
| `--al-theme-color-dataviz-sequential-3` | `--al-semantic-color-data-viz-sequential-3` |  |
| `--al-theme-color-dataviz-sequential-4` | `--al-semantic-color-data-viz-sequential-4` |  |
| `--al-theme-color-dataviz-sequential-5` | `--al-semantic-color-data-viz-sequential-5` |  |
| `--al-theme-color-focus-ring` | `--al-semantic-color-border-focus-ring` | Assign --al-recipe-focus-ring-color to restyle the ring. |
| `--al-theme-color-shadow-dark` | `--al-semantic-color-shadow-strong` |  |
| `--al-theme-color-shadow-default` | `--al-semantic-color-shadow` |  |
| `--al-theme-color-shadow-light` | `--al-semantic-color-shadow-weak` |  |
| `--al-theme-color-shadow-neutral` | `--al-semantic-color-shadow-neutral` |  |
| `--al-theme-color-shadow-primary` | `--al-semantic-color-shadow-primary` |  |
| `--al-theme-color-shadow-secondary` | `--al-semantic-color-shadow-secondary` |  |
| `--al-theme-icon` | `--al-semantic-size-icon` |  |
| `--al-theme-icon-lg` | `--al-semantic-size-icon-lg` |  |
| `--al-theme-icon-md` | `--al-semantic-size-icon-md` |  |
| `--al-theme-icon-sm` | `--al-semantic-size-icon-sm` |  |
| `--al-theme-icon-xl` | `--al-semantic-size-icon-xl` |  |
| `--al-theme-icon-xs` | `--al-semantic-size-icon-xs` |  |
| `--al-theme-icon-xxl` | `--al-semantic-size-icon-2xl` |  |
| `--al-theme-icon-xxxl` | `--al-semantic-size-icon-3xl` |  |
| `--al-theme-layout-height-chart-lg` | `--al-semantic-size-height-chart-lg` |  |
| `--al-theme-layout-height-chart-md` | `--al-semantic-size-height-chart-md` |  |
| `--al-theme-layout-height-chart-sm` | `--al-semantic-size-height-chart-sm` |  |
| `--al-theme-layout-height-header` | `--al-semantic-size-height-header` |  |
| `--al-theme-layout-height-sparkline-md` | `--al-semantic-size-height-sparkline-md` |  |
| `--al-theme-layout-height-sparkline-sm` | `--al-semantic-size-height-sparkline-sm` |  |
| `--al-theme-layout-max-width` | `--al-semantic-size-max-width` |  |
| `--al-theme-layout-max-width-lg` | `--al-semantic-size-max-width-lg` |  |
| `--al-theme-layout-max-width-md` | `--al-semantic-size-max-width-md` |  |
| `--al-theme-layout-max-width-prose` | `--al-semantic-size-max-width-prose` |  |
| `--al-theme-layout-max-width-sm` | `--al-semantic-size-max-width-sm` |  |
| `--al-theme-layout-max-width-xl` | `--al-semantic-size-max-width-xl` |  |
| `--al-theme-layout-max-width-xs` | `--al-semantic-size-max-width-xs` |  |
| `--al-theme-layout-max-width-xxl` | `--al-semantic-size-max-width-2xl` |  |
| `--al-theme-opacity-dataviz-area` | `--al-semantic-opacity-data-viz-area` |  |
| `--al-theme-opacity-disabled` | `--al-semantic-opacity-disabled` | owned by the contrast axis |
| `--al-theme-size-control` | `--al-semantic-size-height` |  |
| `--al-theme-size-control-lg` | `--al-semantic-size-height-lg` |  |
| `--al-theme-size-control-sm` | `--al-semantic-size-height-sm` |  |
| `--al-theme-space` | `--al-semantic-space` |  |
| `--al-theme-space-lg` | `--al-semantic-space-lg` |  |
| `--al-theme-space-md` | `--al-semantic-space-md` |  |
| `--al-theme-space-sm` | `--al-semantic-space-sm` |  |
| `--al-theme-space-super` | `--al-semantic-space-4xl` |  |
| `--al-theme-space-xl` | `--al-semantic-space-xl` |  |
| `--al-theme-space-xs` | `--al-semantic-space-xs` |  |
| `--al-theme-space-xxl` | `--al-semantic-space-2xl` |  |
| `--al-theme-space-xxs` | `--al-semantic-space-2xs` |  |
| `--al-theme-space-xxxl` | `--al-semantic-space-3xl` |  |
| `--al-theme-space-xxxs` | `--al-semantic-space-3xs` |  |

#### Private: a v2 primitive (179)

The value now lives at the tier-1 path shown, emitted as `--al-primitive-*`. Component and app CSS may not read a primitive (`altitude/primitive-ref`), so read the semantic token for the role instead. The v2 name is still emitted through v3.

| v2 name | v3 primitive path | Note |
|---|---|---|
| `--al-animation-distance-lg` | `primitive.space.64` | Joins the space ramp; the legacy name keeps its px value. |
| `--al-animation-distance-md` | `primitive.space.24` | Joins the space ramp; the legacy name keeps its px value. |
| `--al-animation-distance-sm` | `primitive.space.8` | Joins the space ramp; the legacy name keeps its px value. |
| `--al-animation-duration-1` | `primitive.animation.duration.100` | Re-keyed from x100ms to the ms value. |
| `--al-animation-duration-12` | `primitive.animation.duration.1200` | Re-keyed from x100ms to the ms value. |
| `--al-animation-duration-2` | `primitive.animation.duration.200` | Re-keyed from x100ms to the ms value. |
| `--al-animation-duration-3` | `primitive.animation.duration.300` | Re-keyed from x100ms to the ms value. |
| `--al-animation-duration-4` | `primitive.animation.duration.400` | Re-keyed from x100ms to the ms value. |
| `--al-animation-duration-6` | `primitive.animation.duration.600` | Re-keyed from x100ms to the ms value. |
| `--al-animation-duration-8` | `primitive.animation.duration.800` | Re-keyed from x100ms to the ms value. |
| `--al-animation-timing-cubic-bezier` | `primitive.animation.easing.cubic-bezier` |  |
| `--al-animation-timing-ease` | `primitive.animation.easing.ease` |  |
| `--al-animation-timing-emphasized` | `primitive.animation.easing.emphasized` |  |
| `--al-animation-timing-entrance` | `primitive.animation.easing.entrance` |  |
| `--al-animation-timing-exit` | `primitive.animation.easing.exit` |  |
| `--al-animation-timing-gentle` | `primitive.animation.easing.gentle` |  |
| `--al-animation-timing-linear` | `primitive.animation.easing.linear` |  |
| `--al-animation-timing-spring` | `primitive.animation.easing.spring` |  |
| `--al-animation-timing-standard` | `primitive.animation.easing.standard` |  |
| `--al-border-radius-0` | `primitive.border.radius.0` |  |
| `--al-border-radius-12` | `primitive.border.radius.12` |  |
| `--al-border-radius-16` | `primitive.border.radius.16` |  |
| `--al-border-radius-2` | `primitive.border.radius.2` |  |
| `--al-border-radius-24` | `primitive.border.radius.24` |  |
| `--al-border-radius-4` | `primitive.border.radius.4` |  |
| `--al-border-radius-6` | `primitive.border.radius.6` |  |
| `--al-border-radius-8` | `primitive.border.radius.8` |  |
| `--al-border-radius-pill` | `primitive.border.radius.999` | The pill radius is 999px, so its key is 999. |
| `--al-border-radius-round` | `primitive.border.radius.round` |  |
| `--al-border-width-1` | `primitive.border.width.1` |  |
| `--al-border-width-2` | `primitive.border.width.2` |  |
| `--al-border-width-4` | `primitive.border.width.4` |  |
| `--al-color-danger-100` | `primitive.color.utility.danger.100` |  |
| `--al-color-danger-200` | `primitive.color.utility.danger.200` |  |
| `--al-color-danger-300` | `primitive.color.utility.danger.300` |  |
| `--al-color-danger-400` | `primitive.color.utility.danger.400` |  |
| `--al-color-danger-500` | `primitive.color.utility.danger.500` |  |
| `--al-color-danger-600` | `primitive.color.utility.danger.600` |  |
| `--al-color-danger-700` | `primitive.color.utility.danger.700` |  |
| `--al-color-danger-800` | `primitive.color.utility.danger.800` |  |
| `--al-color-danger-900` | `primitive.color.utility.danger.900` |  |
| `--al-color-dataviz-aqua-dark` | `primitive.color.data-viz.aqua.400` | The dark-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-aqua-light` | `primitive.color.data-viz.aqua.300` | The light-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-blue-200` | `primitive.color.data-viz.blue.50` | Re-keyed 200 -> 50. |
| `--al-color-dataviz-blue-250` | `primitive.color.data-viz.blue.100` | Re-keyed 250 -> 100. |
| `--al-color-dataviz-blue-300` | `primitive.color.data-viz.blue.200` | Re-keyed 300 -> 200. |
| `--al-color-dataviz-blue-350` | `primitive.color.data-viz.blue.300` | Re-keyed 350 -> 300. |
| `--al-color-dataviz-blue-400` | `primitive.color.data-viz.blue.400` | Re-keyed 400 -> 400. |
| `--al-color-dataviz-blue-450` | `primitive.color.data-viz.blue.500` | Re-keyed 450 -> 500. |
| `--al-color-dataviz-blue-500` | `primitive.color.data-viz.blue.600` | Re-keyed 500 -> 600. |
| `--al-color-dataviz-blue-550` | `primitive.color.data-viz.blue.700` | Re-keyed 550 -> 700. |
| `--al-color-dataviz-blue-600` | `primitive.color.data-viz.blue.800` | Re-keyed 600 -> 800. |
| `--al-color-dataviz-blue-650` | `primitive.color.data-viz.blue.900` | Re-keyed 650 -> 900. |
| `--al-color-dataviz-green-dark` | `primitive.color.data-viz.green.400` | The dark-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-green-light` | `primitive.color.data-viz.green.600` | The light-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-magenta-dark` | `primitive.color.data-viz.magenta.400` | The dark-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-magenta-light` | `primitive.color.data-viz.magenta.200` | The light-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-orange-dark` | `primitive.color.data-viz.orange.400` | The dark-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-orange-light` | `primitive.color.data-viz.orange.300` | The light-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-red-dark` | `primitive.color.data-viz.red.300` | The dark-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-red-light` | `primitive.color.data-viz.red.400` | The light-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-violet-dark` | `primitive.color.data-viz.violet.300` | The dark-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-violet-light` | `primitive.color.data-viz.violet.600` | The light-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-yellow-dark` | `primitive.color.data-viz.yellow.300` | The dark-surface step, placed on the ladder by lightness. |
| `--al-color-dataviz-yellow-light` | `primitive.color.data-viz.yellow.100` | The light-surface step, placed on the ladder by lightness. |
| `--al-color-info-100` | `primitive.color.utility.info.100` |  |
| `--al-color-info-200` | `primitive.color.utility.info.200` |  |
| `--al-color-info-300` | `primitive.color.utility.info.300` |  |
| `--al-color-info-400` | `primitive.color.utility.info.400` |  |
| `--al-color-info-500` | `primitive.color.utility.info.500` |  |
| `--al-color-info-600` | `primitive.color.utility.info.600` |  |
| `--al-color-info-700` | `primitive.color.utility.info.700` |  |
| `--al-color-info-800` | `primitive.color.utility.info.800` |  |
| `--al-color-info-900` | `primitive.color.utility.info.900` |  |
| `--al-color-neutral-100` | `primitive.color.neutral.light.0` | Re-keyed 100 -> 0. Also seeds primitive.color.neutral.dark.0. |
| `--al-color-neutral-200` | `primitive.color.neutral.light.100` | Re-keyed 200 -> 100. Also seeds primitive.color.neutral.dark.100. |
| `--al-color-neutral-300` | `primitive.color.neutral.light.200` | Re-keyed 300 -> 200. Also seeds primitive.color.neutral.dark.200. |
| `--al-color-neutral-400` | `primitive.color.neutral.light.400` | Re-keyed 400 -> 400. Also seeds primitive.color.neutral.dark.400. |
| `--al-color-neutral-500` | `primitive.color.neutral.light.500` | Re-keyed 500 -> 500. Also seeds primitive.color.neutral.dark.500. |
| `--al-color-neutral-600` | `primitive.color.neutral.light.600` | Re-keyed 600 -> 600. Also seeds primitive.color.neutral.dark.600. |
| `--al-color-neutral-700` | `primitive.color.neutral.light.700` | Re-keyed 700 -> 700. Also seeds primitive.color.neutral.dark.700. |
| `--al-color-neutral-800` | `primitive.color.neutral.light.800` | Re-keyed 800 -> 800. Also seeds primitive.color.neutral.dark.800. |
| `--al-color-neutral-850` | `primitive.color.neutral.light.900` | Re-keyed 850 -> 900. Also seeds primitive.color.neutral.dark.900. |
| `--al-color-neutral-900` | `primitive.color.neutral.light.950` | Re-keyed 900 -> 950. Also seeds primitive.color.neutral.dark.950. |
| `--al-color-primary-100` | `primitive.color.brand.primary.100` |  |
| `--al-color-primary-200` | `primitive.color.brand.primary.200` |  |
| `--al-color-primary-300` | `primitive.color.brand.primary.300` |  |
| `--al-color-primary-400` | `primitive.color.brand.primary.400` |  |
| `--al-color-primary-500` | `primitive.color.brand.primary.500` |  |
| `--al-color-primary-600` | `primitive.color.brand.primary.600` |  |
| `--al-color-primary-700` | `primitive.color.brand.primary.700` |  |
| `--al-color-primary-800` | `primitive.color.brand.primary.800` |  |
| `--al-color-primary-900` | `primitive.color.brand.primary.900` |  |
| `--al-color-secondary-100` | `primitive.color.brand.secondary.100` |  |
| `--al-color-secondary-200` | `primitive.color.brand.secondary.200` |  |
| `--al-color-secondary-300` | `primitive.color.brand.secondary.300` |  |
| `--al-color-secondary-400` | `primitive.color.brand.secondary.400` |  |
| `--al-color-secondary-500` | `primitive.color.brand.secondary.500` |  |
| `--al-color-secondary-600` | `primitive.color.brand.secondary.600` |  |
| `--al-color-secondary-700` | `primitive.color.brand.secondary.700` |  |
| `--al-color-secondary-800` | `primitive.color.brand.secondary.800` |  |
| `--al-color-secondary-900` | `primitive.color.brand.secondary.900` |  |
| `--al-color-success-100` | `primitive.color.utility.success.100` |  |
| `--al-color-success-200` | `primitive.color.utility.success.200` |  |
| `--al-color-success-300` | `primitive.color.utility.success.300` |  |
| `--al-color-success-400` | `primitive.color.utility.success.400` |  |
| `--al-color-success-500` | `primitive.color.utility.success.500` |  |
| `--al-color-success-600` | `primitive.color.utility.success.600` |  |
| `--al-color-success-700` | `primitive.color.utility.success.700` |  |
| `--al-color-success-800` | `primitive.color.utility.success.800` |  |
| `--al-color-success-900` | `primitive.color.utility.success.900` |  |
| `--al-color-transparent-0` | `primitive.color.transparent` |  |
| `--al-color-warning-100` | `primitive.color.utility.warning.100` |  |
| `--al-color-warning-200` | `primitive.color.utility.warning.200` |  |
| `--al-color-warning-300` | `primitive.color.utility.warning.300` |  |
| `--al-color-warning-400` | `primitive.color.utility.warning.400` |  |
| `--al-color-warning-500` | `primitive.color.utility.warning.500` |  |
| `--al-color-warning-600` | `primitive.color.utility.warning.600` |  |
| `--al-color-warning-700` | `primitive.color.utility.warning.700` |  |
| `--al-color-warning-800` | `primitive.color.utility.warning.800` |  |
| `--al-color-warning-900` | `primitive.color.utility.warning.900` |  |
| `--al-font-family-editorial` | `primitive.typography.font-family.editorial` |  |
| `--al-font-family-grotesk` | `primitive.typography.font-family.grotesk` |  |
| `--al-font-family-modern` | `primitive.typography.font-family.modern` |  |
| `--al-font-family-mono` | `primitive.typography.font-family.mono` |  |
| `--al-font-family-plex` | `primitive.typography.font-family.plex` |  |
| `--al-font-family-primary` | `primitive.typography.font-family.primary` |  |
| `--al-font-family-secondary` | `primitive.typography.font-family.secondary` |  |
| `--al-font-family-soft` | `primitive.typography.font-family.soft` |  |
| `--al-font-family-tech` | `primitive.typography.font-family.tech` |  |
| `--al-font-size-10` | `primitive.typography.font-size.10` |  |
| `--al-font-size-112` | `primitive.typography.font-size.112` |  |
| `--al-font-size-12` | `primitive.typography.font-size.12` |  |
| `--al-font-size-14` | `primitive.typography.font-size.14` |  |
| `--al-font-size-16` | `primitive.typography.font-size.16` |  |
| `--al-font-size-20` | `primitive.typography.font-size.20` |  |
| `--al-font-size-24` | `primitive.typography.font-size.24` |  |
| `--al-font-size-28` | `primitive.typography.font-size.28` |  |
| `--al-font-size-32` | `primitive.typography.font-size.32` |  |
| `--al-font-size-36` | `primitive.typography.font-size.36` |  |
| `--al-font-size-48` | `primitive.typography.font-size.48` |  |
| `--al-font-size-56` | `primitive.typography.font-size.56` |  |
| `--al-font-size-64` | `primitive.typography.font-size.64` |  |
| `--al-font-size-72` | `primitive.typography.font-size.72` |  |
| `--al-font-weight-bold` | `primitive.typography.font-weight.bold` |  |
| `--al-font-weight-medium` | `primitive.typography.font-weight.medium` |  |
| `--al-font-weight-regular` | `primitive.typography.font-weight.regular` |  |
| `--al-font-weight-semibold` | `primitive.typography.font-weight.semibold` |  |
| `--al-letter-spacing-0` | `primitive.typography.letter-spacing.0` |  |
| `--al-letter-spacing-1` | `primitive.typography.letter-spacing.1` |  |
| `--al-line-height-110` | `primitive.typography.line-height.110` |  |
| `--al-line-height-14` | `primitive.typography.line-height.14` |  |
| `--al-line-height-16` | `primitive.typography.line-height.16` |  |
| `--al-line-height-20` | `primitive.typography.line-height.20` |  |
| `--al-line-height-24` | `primitive.typography.line-height.24` |  |
| `--al-line-height-28` | `primitive.typography.line-height.28` |  |
| `--al-line-height-32` | `primitive.typography.line-height.32` |  |
| `--al-line-height-36` | `primitive.typography.line-height.36` |  |
| `--al-line-height-40` | `primitive.typography.line-height.40` |  |
| `--al-line-height-44` | `primitive.typography.line-height.44` |  |
| `--al-line-height-48` | `primitive.typography.line-height.48` |  |
| `--al-line-height-52` | `primitive.typography.line-height.52` |  |
| `--al-line-height-60` | `primitive.typography.line-height.60` |  |
| `--al-line-height-72` | `primitive.typography.line-height.72` |  |
| `--al-opacity-0` | `primitive.opacity.0` |  |
| `--al-opacity-10` | `primitive.opacity.10` |  |
| `--al-opacity-100` | `primitive.opacity.100` |  |
| `--al-opacity-24` | `primitive.opacity.24` |  |
| `--al-opacity-40` | `primitive.opacity.40` |  |
| `--al-opacity-80` | `primitive.opacity.80` |  |
| `--al-text-decoration-none` | `primitive.typography.text-decoration.none` |  |
| `--al-z-index-0` | `primitive.z-index.0` |  |
| `--al-z-index-100` | `primitive.z-index.100` |  |
| `--al-z-index-200` | `primitive.z-index.200` |  |
| `--al-z-index-300` | `primitive.z-index.300` |  |
| `--al-z-index-400` | `primitive.z-index.400` |  |
| `--al-z-index-500` | `primitive.z-index.500` |  |
| `--al-z-index-bottom` | `primitive.z-index.bottom` | Named, off-ramp value (99999 / -100): TOK-07 decides whether it survives. |
| `--al-z-index-top` | `primitive.z-index.top` | Named, off-ramp value (99999 / -100): TOK-07 decides whether it survives. |

#### Restructured: typography shorthands (160)

A v2 `font` shorthand has no single successor. Wear the typography recipe mixin instead; in plain CSS, build the shorthand from the role tokens named. The v2 name is still emitted through v3.

| v2 name | Use instead |
|---|---|
| `--al-theme-typography-body-lg` | @include al-recipe-typography-body-lg; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.lg.\*) |
| `--al-theme-typography-body-lg-bold` | @include al-recipe-typography-body-lg-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.lg.\*) |
| `--al-theme-typography-body-lg-bold-letter-spacing` | @include al-recipe-typography-body-lg-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-body-lg-letter-spacing` | @include al-recipe-typography-body-lg; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-body-lg-medium` | @include al-recipe-typography-body-lg-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.lg.\*) |
| `--al-theme-typography-body-lg-medium-letter-spacing` | @include al-recipe-typography-body-lg-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-body-lg-semibold` | @include al-recipe-typography-body-lg-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.lg.\*) |
| `--al-theme-typography-body-lg-semibold-letter-spacing` | @include al-recipe-typography-body-lg-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-body-md` | @include al-recipe-typography-body-md; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.md.\*) |
| `--al-theme-typography-body-md-bold` | @include al-recipe-typography-body-md-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.md.\*) |
| `--al-theme-typography-body-md-bold-letter-spacing` | @include al-recipe-typography-body-md-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-body-md-letter-spacing` | @include al-recipe-typography-body-md; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-body-md-medium` | @include al-recipe-typography-body-md-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.md.\*) |
| `--al-theme-typography-body-md-medium-letter-spacing` | @include al-recipe-typography-body-md-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-body-md-semibold` | @include al-recipe-typography-body-md-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.md.\*) |
| `--al-theme-typography-body-md-semibold-letter-spacing` | @include al-recipe-typography-body-md-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-body-sm` | @include al-recipe-typography-body-sm; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.sm.\*) |
| `--al-theme-typography-body-sm-bold` | @include al-recipe-typography-body-sm-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.sm.\*) |
| `--al-theme-typography-body-sm-bold-letter-spacing` | @include al-recipe-typography-body-sm-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-body-sm-letter-spacing` | @include al-recipe-typography-body-sm; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-body-sm-medium` | @include al-recipe-typography-body-sm-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.sm.\*) |
| `--al-theme-typography-body-sm-medium-letter-spacing` | @include al-recipe-typography-body-sm-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-body-sm-semibold` | @include al-recipe-typography-body-sm-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.sm.\*) |
| `--al-theme-typography-body-sm-semibold-letter-spacing` | @include al-recipe-typography-body-sm-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-body-xs` | @include al-recipe-typography-body-xs; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.xs.\*) |
| `--al-theme-typography-body-xs-bold` | @include al-recipe-typography-body-xs-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.xs.\*) |
| `--al-theme-typography-body-xs-bold-letter-spacing` | @include al-recipe-typography-body-xs-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-body-xs-letter-spacing` | @include al-recipe-typography-body-xs; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-body-xs-medium` | @include al-recipe-typography-body-xs-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.xs.\*) |
| `--al-theme-typography-body-xs-medium-letter-spacing` | @include al-recipe-typography-body-xs-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-body-xs-semibold` | @include al-recipe-typography-body-xs-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.xs.\*) |
| `--al-theme-typography-body-xs-semibold-letter-spacing` | @include al-recipe-typography-body-xs-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-display-lg` | @include al-recipe-typography-display-lg; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.lg.\*) |
| `--al-theme-typography-display-lg-bold` | @include al-recipe-typography-display-lg-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.lg.\*) |
| `--al-theme-typography-display-lg-bold-letter-spacing` | @include al-recipe-typography-display-lg-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-display-lg-letter-spacing` | @include al-recipe-typography-display-lg; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-display-lg-medium` | @include al-recipe-typography-display-lg-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.lg.\*) |
| `--al-theme-typography-display-lg-medium-letter-spacing` | @include al-recipe-typography-display-lg-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-display-lg-semibold` | @include al-recipe-typography-display-lg-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.lg.\*) |
| `--al-theme-typography-display-lg-semibold-letter-spacing` | @include al-recipe-typography-display-lg-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-display-md` | @include al-recipe-typography-display-md; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.md.\*) |
| `--al-theme-typography-display-md-bold` | @include al-recipe-typography-display-md-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.md.\*) |
| `--al-theme-typography-display-md-bold-letter-spacing` | @include al-recipe-typography-display-md-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-display-md-letter-spacing` | @include al-recipe-typography-display-md; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-display-md-medium` | @include al-recipe-typography-display-md-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.md.\*) |
| `--al-theme-typography-display-md-medium-letter-spacing` | @include al-recipe-typography-display-md-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-display-md-semibold` | @include al-recipe-typography-display-md-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.md.\*) |
| `--al-theme-typography-display-md-semibold-letter-spacing` | @include al-recipe-typography-display-md-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-display-sm` | @include al-recipe-typography-display-sm; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.sm.\*) |
| `--al-theme-typography-display-sm-bold` | @include al-recipe-typography-display-sm-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.sm.\*) |
| `--al-theme-typography-display-sm-bold-letter-spacing` | @include al-recipe-typography-display-sm-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-display-sm-letter-spacing` | @include al-recipe-typography-display-sm; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-display-sm-medium` | @include al-recipe-typography-display-sm-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.sm.\*) |
| `--al-theme-typography-display-sm-medium-letter-spacing` | @include al-recipe-typography-display-sm-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-display-sm-semibold` | @include al-recipe-typography-display-sm-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.sm.\*) |
| `--al-theme-typography-display-sm-semibold-letter-spacing` | @include al-recipe-typography-display-sm-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-heading-lg` | @include al-recipe-typography-heading-lg; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.lg.\*) |
| `--al-theme-typography-heading-lg-bold` | @include al-recipe-typography-heading-lg-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.lg.\*) |
| `--al-theme-typography-heading-lg-bold-letter-spacing` | @include al-recipe-typography-heading-lg-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-heading-lg-letter-spacing` | @include al-recipe-typography-heading-lg; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-heading-lg-medium` | @include al-recipe-typography-heading-lg-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.lg.\*) |
| `--al-theme-typography-heading-lg-medium-letter-spacing` | @include al-recipe-typography-heading-lg-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-heading-lg-semibold` | @include al-recipe-typography-heading-lg-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.lg.\*) |
| `--al-theme-typography-heading-lg-semibold-letter-spacing` | @include al-recipe-typography-heading-lg-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-heading-md` | @include al-recipe-typography-heading-md; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.md.\*) |
| `--al-theme-typography-heading-md-bold` | @include al-recipe-typography-heading-md-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.md.\*) |
| `--al-theme-typography-heading-md-bold-letter-spacing` | @include al-recipe-typography-heading-md-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-heading-md-letter-spacing` | @include al-recipe-typography-heading-md; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-heading-md-medium` | @include al-recipe-typography-heading-md-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.md.\*) |
| `--al-theme-typography-heading-md-medium-letter-spacing` | @include al-recipe-typography-heading-md-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-heading-md-semibold` | @include al-recipe-typography-heading-md-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.md.\*) |
| `--al-theme-typography-heading-md-semibold-letter-spacing` | @include al-recipe-typography-heading-md-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-heading-sm` | @include al-recipe-typography-heading-sm; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.sm.\*) |
| `--al-theme-typography-heading-sm-bold` | @include al-recipe-typography-heading-sm-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.sm.\*) |
| `--al-theme-typography-heading-sm-bold-letter-spacing` | @include al-recipe-typography-heading-sm-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-theme-typography-heading-sm-letter-spacing` | @include al-recipe-typography-heading-sm; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-heading-sm-medium` | @include al-recipe-typography-heading-sm-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.sm.\*) |
| `--al-theme-typography-heading-sm-medium-letter-spacing` | @include al-recipe-typography-heading-sm-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-theme-typography-heading-sm-semibold` | @include al-recipe-typography-heading-sm-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.sm.\*) |
| `--al-theme-typography-heading-sm-semibold-letter-spacing` | @include al-recipe-typography-heading-sm-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-body-lg` | @include al-recipe-typography-body-lg; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.lg.\*) |
| `--al-typography-preset-body-lg-bold` | @include al-recipe-typography-body-lg-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.lg.\*) |
| `--al-typography-preset-body-lg-bold-letter-spacing` | @include al-recipe-typography-body-lg-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-body-lg-letter-spacing` | @include al-recipe-typography-body-lg; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-body-lg-medium` | @include al-recipe-typography-body-lg-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.lg.\*) |
| `--al-typography-preset-body-lg-medium-letter-spacing` | @include al-recipe-typography-body-lg-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-body-lg-semibold` | @include al-recipe-typography-body-lg-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.lg.\*) |
| `--al-typography-preset-body-lg-semibold-letter-spacing` | @include al-recipe-typography-body-lg-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-body-md` | @include al-recipe-typography-body-md; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.md.\*) |
| `--al-typography-preset-body-md-bold` | @include al-recipe-typography-body-md-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.md.\*) |
| `--al-typography-preset-body-md-bold-letter-spacing` | @include al-recipe-typography-body-md-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-body-md-letter-spacing` | @include al-recipe-typography-body-md; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-body-md-medium` | @include al-recipe-typography-body-md-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.md.\*) |
| `--al-typography-preset-body-md-medium-letter-spacing` | @include al-recipe-typography-body-md-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-body-md-semibold` | @include al-recipe-typography-body-md-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.md.\*) |
| `--al-typography-preset-body-md-semibold-letter-spacing` | @include al-recipe-typography-body-md-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-body-sm` | @include al-recipe-typography-body-sm; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.sm.\*) |
| `--al-typography-preset-body-sm-bold` | @include al-recipe-typography-body-sm-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.sm.\*) |
| `--al-typography-preset-body-sm-bold-letter-spacing` | @include al-recipe-typography-body-sm-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-body-sm-letter-spacing` | @include al-recipe-typography-body-sm; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-body-sm-medium` | @include al-recipe-typography-body-sm-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.sm.\*) |
| `--al-typography-preset-body-sm-medium-letter-spacing` | @include al-recipe-typography-body-sm-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-body-sm-semibold` | @include al-recipe-typography-body-sm-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.sm.\*) |
| `--al-typography-preset-body-sm-semibold-letter-spacing` | @include al-recipe-typography-body-sm-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-body-xs` | @include al-recipe-typography-body-xs; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.xs.\*) |
| `--al-typography-preset-body-xs-bold` | @include al-recipe-typography-body-xs-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.xs.\*) |
| `--al-typography-preset-body-xs-bold-letter-spacing` | @include al-recipe-typography-body-xs-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-body-xs-letter-spacing` | @include al-recipe-typography-body-xs; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-body-xs-medium` | @include al-recipe-typography-body-xs-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.xs.\*) |
| `--al-typography-preset-body-xs-medium-letter-spacing` | @include al-recipe-typography-body-xs-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-body-xs-semibold` | @include al-recipe-typography-body-xs-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.body.xs.\*) |
| `--al-typography-preset-body-xs-semibold-letter-spacing` | @include al-recipe-typography-body-xs-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-display-lg` | @include al-recipe-typography-display-lg; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.lg.\*) |
| `--al-typography-preset-display-lg-bold` | @include al-recipe-typography-display-lg-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.lg.\*) |
| `--al-typography-preset-display-lg-bold-letter-spacing` | @include al-recipe-typography-display-lg-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-display-lg-letter-spacing` | @include al-recipe-typography-display-lg; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-display-lg-medium` | @include al-recipe-typography-display-lg-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.lg.\*) |
| `--al-typography-preset-display-lg-medium-letter-spacing` | @include al-recipe-typography-display-lg-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-display-lg-semibold` | @include al-recipe-typography-display-lg-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.lg.\*) |
| `--al-typography-preset-display-lg-semibold-letter-spacing` | @include al-recipe-typography-display-lg-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-display-md` | @include al-recipe-typography-display-md; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.md.\*) |
| `--al-typography-preset-display-md-bold` | @include al-recipe-typography-display-md-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.md.\*) |
| `--al-typography-preset-display-md-bold-letter-spacing` | @include al-recipe-typography-display-md-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-display-md-letter-spacing` | @include al-recipe-typography-display-md; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-display-md-medium` | @include al-recipe-typography-display-md-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.md.\*) |
| `--al-typography-preset-display-md-medium-letter-spacing` | @include al-recipe-typography-display-md-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-display-md-semibold` | @include al-recipe-typography-display-md-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.md.\*) |
| `--al-typography-preset-display-md-semibold-letter-spacing` | @include al-recipe-typography-display-md-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-display-sm` | @include al-recipe-typography-display-sm; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.sm.\*) |
| `--al-typography-preset-display-sm-bold` | @include al-recipe-typography-display-sm-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.sm.\*) |
| `--al-typography-preset-display-sm-bold-letter-spacing` | @include al-recipe-typography-display-sm-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-display-sm-letter-spacing` | @include al-recipe-typography-display-sm; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-display-sm-medium` | @include al-recipe-typography-display-sm-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.sm.\*) |
| `--al-typography-preset-display-sm-medium-letter-spacing` | @include al-recipe-typography-display-sm-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-display-sm-semibold` | @include al-recipe-typography-display-sm-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.display.sm.\*) |
| `--al-typography-preset-display-sm-semibold-letter-spacing` | @include al-recipe-typography-display-sm-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-heading-lg` | @include al-recipe-typography-heading-lg; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.lg.\*) |
| `--al-typography-preset-heading-lg-bold` | @include al-recipe-typography-heading-lg-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.lg.\*) |
| `--al-typography-preset-heading-lg-bold-letter-spacing` | @include al-recipe-typography-heading-lg-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-heading-lg-letter-spacing` | @include al-recipe-typography-heading-lg; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-heading-lg-medium` | @include al-recipe-typography-heading-lg-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.lg.\*) |
| `--al-typography-preset-heading-lg-medium-letter-spacing` | @include al-recipe-typography-heading-lg-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-heading-lg-semibold` | @include al-recipe-typography-heading-lg-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.lg.\*) |
| `--al-typography-preset-heading-lg-semibold-letter-spacing` | @include al-recipe-typography-heading-lg-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-heading-md` | @include al-recipe-typography-heading-md; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.md.\*) |
| `--al-typography-preset-heading-md-bold` | @include al-recipe-typography-heading-md-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.md.\*) |
| `--al-typography-preset-heading-md-bold-letter-spacing` | @include al-recipe-typography-heading-md-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-heading-md-letter-spacing` | @include al-recipe-typography-heading-md; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-heading-md-medium` | @include al-recipe-typography-heading-md-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.md.\*) |
| `--al-typography-preset-heading-md-medium-letter-spacing` | @include al-recipe-typography-heading-md-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-heading-md-semibold` | @include al-recipe-typography-heading-md-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.md.\*) |
| `--al-typography-preset-heading-md-semibold-letter-spacing` | @include al-recipe-typography-heading-md-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-heading-sm` | @include al-recipe-typography-heading-sm; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.sm.\*) |
| `--al-typography-preset-heading-sm-bold` | @include al-recipe-typography-heading-sm-bold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.sm.\*) |
| `--al-typography-preset-heading-sm-bold-letter-spacing` | @include al-recipe-typography-heading-sm-bold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |
| `--al-typography-preset-heading-sm-letter-spacing` | @include al-recipe-typography-heading-sm; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-heading-sm-medium` | @include al-recipe-typography-heading-sm-medium; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.sm.\*) |
| `--al-typography-preset-heading-sm-medium-letter-spacing` | @include al-recipe-typography-heading-sm-medium; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-normal)) |
| `--al-typography-preset-heading-sm-semibold` | @include al-recipe-typography-heading-sm-semibold; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.heading.sm.\*) |
| `--al-typography-preset-heading-sm-semibold-letter-spacing` | @include al-recipe-typography-heading-sm-semibold; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-wide)) |

#### Removed (124)

Deliberately gone, each with its reason. Where there is a replacement it is in the last column.

| v2 name | Why | Use instead |
|---|---|---|
| `--al-box-shadow-16` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-2` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-32` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-4` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-48` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-8` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-hard-2` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-hard-4` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-none` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-overlay` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-overlay-lg` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-overlay-xl` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-box-shadow-raised` | No reader. Elevation is semantic.effect.box-shadow.\*, composed from primitive.effect.shadow.\* geometry; a tier-1 composite naming a semantic colour broke the tier rule. | semantic.effect.box-shadow.{xs,sm,@,md,lg,xl} |
| `--al-color-neutral-alpha-100-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-100-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-100-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-100-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-300-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-300-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-300-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-300-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-500-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-500-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-500-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-500-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-900-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-900-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-900-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-alpha-900-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-neutral-dark-100` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-dark-200` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-dark-300` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-dark-400` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-dark-500` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-dark-600` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-dark-700` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-dark-800` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-dark-900` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-100` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-200` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-300` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-400` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-500` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-600` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-700` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-800` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-neutral-light-900` | Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders. |  |
| `--al-color-primary-alpha-100-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-100-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-100-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-100-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-500-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-500-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-500-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-500-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-900-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-900-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-900-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-primary-alpha-900-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-100-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-100-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-100-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-100-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-500-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-500-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-500-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-500-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-900-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-900-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-900-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-secondary-alpha-900-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. | semantic.color.transparent.\*, semantic.color.shadow.\* or semantic.color.interaction.\* |
| `--al-color-tertiary-100` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-200` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-300` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-400` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-500` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-600` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-700` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-800` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-900` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-color-tertiary-alpha-100-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-100-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-100-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-100-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-500-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-500-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-500-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-500-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-900-10` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-900-30` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-900-60` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-color-tertiary-alpha-900-80` | No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE\_COLOR. |  |
| `--al-theme-color-background-inverse-default` | No inverse role: an inverted region applies the opposite colour scheme. | semantic.color.content.@ as the fill of a solid contrast mark, or the opposite scheme |
| `--al-theme-color-background-inverse-strong` | No inverse role: an inverted region applies the opposite colour scheme. | semantic.color.content.@ as the fill of a solid contrast mark, or the opposite scheme |
| `--al-theme-color-background-tertiary-bold` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-background-tertiary-default` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-background-tertiary-faint` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-background-tertiary-strong` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-background-tertiary-weak` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-border-inverse-default` | No inverse role: an inverted region applies the opposite colour scheme. | semantic.color.border.@ in the opposite scheme |
| `--al-theme-color-border-tertiary-bold` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-border-tertiary-default` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-border-tertiary-faint` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-border-tertiary-strong` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-border-tertiary-weak` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-content-inverse-default` | No inverse role: an inverted region applies the opposite colour scheme. | semantic.color.content.on.secondary.@ (the opposite ink) or the opposite scheme |
| `--al-theme-color-content-inverse-strong` | No inverse role: an inverted region applies the opposite colour scheme. | semantic.color.content.on.secondary.@ (the opposite ink) or the opposite scheme |
| `--al-theme-color-content-tertiary-bold` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-content-tertiary-default` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-content-tertiary-faint` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-content-tertiary-strong` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-content-tertiary-weak` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-color-header-background` | No reader: al-header paints with its own hook (--al-header-background, then --al-component-header-background). It was also two different rungs per scheme (light neutral-strong, dark neutral-default), so no single semantic name could carry it. | --al-component-header-background (TOK-20) or semantic.color.background.@ |
| `--al-theme-color-inverse-100` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-inverse-200` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-inverse-300` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-inverse-400` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-inverse-500` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-inverse-600` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-inverse-700` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-inverse-800` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-inverse-900` | The tier-2 inverse ramp had no readers. |  |
| `--al-theme-color-shadow-tertiary` | The tertiary colour role is dropped: nothing read it. |  |
| `--al-theme-prefix` | Sass-only helper ($al-theme-prefix), not a token. |  |

<!-- token-rename-table:end -->

## 13. `data-al-color-scheme` and `data-al-theme` — the attributes match the token tree

The two document attributes that are not axis files were renamed on 2026-12-10
to match the folders their values come from: the colour scheme is
`tier-02-semantic/color-scheme/`, the theme (the design system the stylesheet
belongs to) is `tier-01-primitive/theme/`.

| v2 name (works through v3, removed in v4) | v3 name |
|---|---|
| `data-al-mode="light \| dark"` | `data-al-color-scheme="light \| dark"` |
| `data-al-project="<id>"` | `data-al-theme="<id>"` |
| `<al-theme mode="dark">` | `<al-theme color-scheme="dark">` |
| `<ALTheme mode="dark">` | `<ALTheme colorScheme="dark">` |
| `el.mode = 'dark'` on `<al-theme>` | `el.colorScheme = 'dark'` |

Nothing breaks in v3. Every project stylesheet emits each rule under both
names in one selector list (`[data-al-color-scheme='dark'], [data-al-mode='dark']`,
`:root, [data-al-theme='altitude'], [data-al-project='altitude']`), so the
specificity and source order are unchanged. `<al-theme>` writes both
`data-al-color-scheme` and `data-al-mode`, so a stylesheet of your own that
selects on `[data-al-mode]` keeps matching. `mode` is honoured when
`color-scheme` is unset, and the usage validator warns on it, naming
`color-scheme`.

To migrate, rename the attributes in your markup and CSS:

```sh
grep -rlE "data-al-mode|data-al-project" src | xargs sed -i '' \
  -e 's/data-al-mode/data-al-color-scheme/g' -e 's/data-al-project/data-al-theme/g'
```

then change `mode=` on `<al-theme>` to `color-scheme=` (`colorScheme` in React)
and `dataset.alMode` to `dataset.alColorScheme`.

## 14. The token source is `styles/tokens/` — `./tokens-dtcg/*` is gone

On 2026-12-11 the DTCG source folder was renamed from `styles/tokens-dtcg/` to
`styles/tokens/`, and the package subpath with it. There is **no alias** for
the old path.

| Before | After |
|---|---|
| `@southleft/al-web-components/tokens-dtcg/<tier>/<file>.json` | `@southleft/al-web-components/tokens/<tier>/<file>.json` |
| `tier-01-primitive/typography.vendor.json` | inside `tier-01-primitive/typography.json` |
| `tier-01-primitive/effects.vendor.json`, `tier-02-semantic/effects.vendor.json` | inside the matching `effects.json` |

The tier folders and the other file names are unchanged, so most imports only
change one path segment:

```sh
grep -rl "tokens-dtcg/" src | xargs sed -i '' 's|tokens-dtcg/|tokens/|g'
```

If you read the `*.vendor.json` files (font-style, text-decoration and the
gradient keywords, all `$type: "string"`), read those tokens from the family
file instead; their paths and values are the same. The CSS, `tokens.json`,
`axes.json` and the `./resolver/*` documents are unaffected.

## Questions

Open a discussion on the repo, ping `@southleft` on Twitter, or email
`design-system@southleft.com`.
