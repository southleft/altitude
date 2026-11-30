# Altitude 1.x → 2.x migration guide

Altitude v2 changes the theming model from a single global `<style>`
mutation to two static stylesheets — the base sheet and one design system's
token bundle — plus a scoped `<al-theme>` host for the mode and the other
axes. Most consumers can migrate in a few edits + a `pnpm upgrade`.

## TL;DR

```diff
- import { register } from '@southleft/al-web-components';
+ import { registerAltitude } from '@southleft/al-web-components/directives/register';
- register({ elements: [...], suffix: process.env.VERSION });
+ registerAltitude({ mode: 'versioned', suffix: process.env.VERSION }, [...]);
```

(A plain-HTML or template-framework app calls neither: it sets
`window.alAutoRegistry = true` inline in `<head>` — see §2.)

```diff
  <head>
+   <link rel="stylesheet" href="@southleft/al-web-components/css/main.css" />
+   <link rel="stylesheet" href="@southleft/al-web-components/project/altitude.css" />
  </head>
  <body>
+   <al-theme mode="dark">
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
  `:root` and a `[data-al-mode='light']` / `[data-al-mode='dark']` block per
  mode. The design system is the stylesheet the page loads; no attribute
  chooses it.
- **`<al-theme>` is a scoped host for the mode and four axes** —
  `mode`, `density`, `contrast`, `motion` and `shape`. It carries no palette:
  it mirrors `mode` onto itself as `data-al-mode`, which the stylesheet's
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
<html lang="en" data-al-mode="dark">
  <head>
    <link rel="stylesheet" href="@southleft/al-web-components/css/main.css" />
    <link rel="stylesheet" href="@southleft/al-web-components/project/altitude.css" />
  </head>
  <body>
    <al-theme mode="dark">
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
colours, even under `data-al-mode="light"` (measured 2026-11-29). A bundler
that reorders CSS can do the same: the docs site, where Astro appends its own
bundle last, puts `data-al-project="<id>"` on its `<al-theme>`. Each bundle
also declares its values on `[data-al-project='<id>']`, and the nearest
declaration wins whatever the source order. The cost: a document rule on the
theme host beats the host's own axis rules, so `contrast="more"` on that same
element changes nothing — set it on a nested `<al-theme>` instead.

The stylesheet's `:root` default is dark, and `<al-theme>` renders no box
(`display: contents`), so it does not repaint the page background. A light page
sets `data-al-mode="light"` on `<html>` as well as on its outermost
`<al-theme>`; without it, light content sits on a dark page body.

A nested `<al-theme>` inherits every axis it does not set, `mode` included,
except `contrast`, which resets to `normal` unless it also sets `more`. An
outermost host with no mode on it or above it renders `light`.

### One design system per page

The `[data-al-mode]` blocks are not scoped to a design system. With two
system stylesheets loaded in one document, the one loaded last supplies the
mode values for every subtree, so the other system's mode-dependent colours
come out wrong (measured 2026-11-29). Render one design system per document.
Note too that an element carrying `data-al-project="<id>"` restarts that
system in its default (dark) mode unless the same element carries a mode, as
`<al-theme mode>` does.

### If you adopted a pre-release 2.0 build: `brand` is gone

Builds before 2026-09-10 (#42) had a `brand` attribute on `<al-theme>`, and
the token values lived inside the component as `:host([brand])` /
`:host([mode])` rules. It was removed before 2.0.0 shipped. Replace
`<al-theme brand="southleft" mode="dark">` with the system's stylesheet,
`project/southleft.css`, plus `<al-theme mode="dark">`. Removing the
attribute alone renders the default system, because nothing else selects one.
Both shipped systems now build both modes (Southleft gained its light "paper"
mode).

### Legacy fallback — DEPRECATED, removal target 3.0.0

`<al-theme-switcher>` keeps its v1 behavior — swapping a whole
`<style id="al-tokens-sheet">` into `document.head` — **only** when it finds no
`<al-theme>` ancestor. With an ancestor it takes the scoped path
(`setTheme()` in `theme-switcher.ts`), sets `mode` on that element, and
never touches the document. It also writes a `brand` attribute there, which
nothing has read since 2026-09-10, so its "Brand: Southleft" entry only
switches the subtree to dark; a switcher cannot change the design system,
which is the stylesheet the page loads. The ancestor lookup matches the plain
`al-theme` tag only, so under versioned registration (`al-theme-2-0-0`, which
the React wrappers use) it takes the deprecated global path.

**Status: deprecated as of this release; scheduled for removal in 3.0.0.**
It is kept rather than deleted because a consumer still needs it today:
`apps/web-components/index.html` uses the switcher with no `<al-theme>`
wrapper. (A second consumer — the Storybook `<al-theme-switcher>` stories, which
opted out of the preset decorator precisely so this path stayed exercised — went
with Storybook when it was retired on 2026-08-25.) Wrap your content in
`<al-theme>` and the fallback becomes unreachable at no cost.

To opt out of the legacy path explicitly:

```js
document.querySelector('al-theme-switcher').scopedOnly = true;
```

Migration for 3.0.0: wrap in `<al-theme>`, or set `scopedOnly = true` and
drive `mode` yourself. Once every consumer is wrapped, the precompiled token
sheets `theme-switcher.ts` imports from `styles/dist/scss/brand/` for the swap,
and the `styles/dist/` legacy mirror they are the last reason for, can both go.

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
`import '@southleft/al-web-components/components/button'` defines its element.
React apps use `@southleft/al-react`, whose wrappers register their own
version-suffixed elements. Use one path per document. The full model is
`.altitude/REGISTRATION.md` in the repository.

## 3. Upgrade React (if consuming `@southleft/al-react`)

```diff
- "react": "18.2.0",
- "react-dom": "18.2.0",
+ "react": "^19",
+ "react-dom": "^19",
```

@southleft/al-react's `@lit/react`-backed wrappers handle the rest. R19 + custom
elements still requires the explicit `events` map on each wrapper for
listeners to bind — every shipped wrapper already declares this.

### `<ALTheme>` — the React theming host

`@southleft/al-react` now ships a wrapper for `<al-theme>`, so a React tree can be
themed without dropping to raw custom elements:

```tsx
import '@southleft/al-web-components/css/main.css';
import '@southleft/al-web-components/project/southleft.css';
import { ALTheme, ALButton } from '@southleft/al-react';

<ALTheme mode="dark">
  <ALButton>Label</ALButton>
</ALTheme>;
```

The stylesheets are the same two as in §1; the React package does not load
them for you.

Two things to know.

**The tag is versioned.** `@southleft/al-react` registers with
`suffix: PackageJson.version`, so the element in the DOM is
`<al-theme-2-0-0>` (for 2.0.0), not `<al-theme>`. Anything that looks a theme
host up by tag name will not find it — including `<al-theme-switcher>`, whose
`closest('al-theme')` walk is hardcoded to the plain tag. Set the axes on
`<ALTheme>` directly rather than relying on that walk.

**Pass only the axes you mean.** `density` and `contrast` are optional;
omitting one leaves the attribute off, which is how you say "no position on
this axis". `density="comfortable"` and omitting `density` are equivalent.

`<ALTheme>` is not a bare `createComponent` wrapper like every other one. It
adds a layout effect that mirrors the five axes (`mode`, `density`,
`contrast`, `motion`, `shape`) to ATTRIBUTES, because `@lit/react` sets
reactive properties and the axis rules (`:host([density='compact'])` and so
on) are attribute selectors. Without it the props are accepted, the
properties are correct, and nothing re-themes. See
`libs/al-react/src/components/Theme/Theme.tsx`.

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
  (compact|cozy|comfortable), `contrast` (normal|more), `motion`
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
import { caretDown } from '@southleft/al-web-components/components/icon/glyphs';
import { registerIcons } from '@southleft/al-web-components/components/icon/registry';
registerIcons({ 'caret-down': caretDown });
```
```html
<al-icon name="caret-down" size="sm"></al-icon>
```

If icon names come from data you don't control, opt into the loader once —
~13 KB gzipped plus a request per icon, and it cannot render server-side:

```ts
import '@southleft/al-web-components/components/icon/lazy';
```

(The package's export map has no `./dist/*` entry, so an import of
`@southleft/al-web-components/dist/…` fails module resolution with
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
(`libs/al-web-components/styles/dist-v5/aliases.json`), which gates
deprecation through the 3.0 compat budget. v2 ships the same names apart from
the colour renames in §11 (`default` → `neutral`) and additions.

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
- Wrap your app shell in `<al-theme>`, and set `data-al-mode` on `<html>`.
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
  `@southleft/al-web-components/css/main.css` instead. Its source file still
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
removed too: a row of `<al-toggle-button>` now sits in
`<al-layout direction="row" gap="none">`, and whatever owns the selection
state owns it explicitly.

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

## Questions

Open a discussion on the repo, ping `@southleft` on Twitter, or email
`design-system@southleft.com`.
