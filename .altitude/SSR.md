# SSR + Declarative Shadow DOM matrix (T5.2)

Altitude components are server-renderable via `@lit-labs/ssr`. The fixture
at `apps/ssr/` proves the shape end-to-end.

## Browser / framework matrix

| Surface | DSD baseline | Polyfill required | Fixture coverage |
|---|---|---|---|
| Chrome 90+ | ✅ native | none | `apps/ssr/dist/al-*.html` |
| Edge 90+ | ✅ native | none | as above |
| Safari 16.4+ | ✅ native | none | as above |
| Firefox 123+ | ✅ native | none | as above |
| Older browsers (Firefox <123, Safari <16.4) | ⚠ partial | `@webcomponents/template-shadowroot` polyfill at the page head | not currently exercised |
| Node-side SSR | ✅ via `@lit-labs/ssr` | dom-shim auto-loaded | `apps/ssr/scripts/build.mjs` |

The fallback path injects the shadowroot-polyfill `<script>` block just
before `</head>` when the user-agent does not match the baseline matrix.
That polyfill is a one-time ~3KB include and is the only Phase-5 weight
added to legacy environments.

## Component constraints

For a component to render with Lit SSR:

1. `static styles` must not call `unsafeCSS` over an unbundled string at
   class-evaluation time — the dom-shim doesn't expose `CSSStyleSheet`.
   Our pattern (`unsafeCSS(styles.toString())`) works because the source
   string is inlined by Vite (via `?inline`) before SSR; the resulting
   `CSSResult` is shim-safe.
2. `connectedCallback()` must not access `document` synchronously. Our
   `ALElement.connectedCallback` adopts a stylesheet via
   `shadowRoot.adoptedStyleSheets` — the dom-shim provides a stub so the
   SSR pass completes.
3. Components with mandatory browser globals (clipboard, file picker)
   should render a *static* fallback in SSR and hydrate the interactive
   behavior on the client. None of the 5 pilots fall in this category.

## Hydration sequence

1. Browser parses the SSR'd HTML — the `<template shadowrootmode="open">`
   is attached to its host without JS.
2. Inline `<script>` sets `window.alAutoRegistry = true`.
3. Module script imports the per-component definition. As soon as
   `customElements.define` is called, the host element upgrades, keeping
   the existing shadow root content. Lit's hydration pass binds reactive
   property values to the already-painted DOM without re-rendering.
4. Test fixture flips `data-hydration` from `pending` → `complete` once
   the import resolves.

## Theming under DSD

**Current design (since 2026-09-10, #42): the palette is not in the
component.** A design system is its stylesheet, `project/<id>.css`, linked by
the page; since #117 (2026-12-07) `<al-theme>`'s `static styles` carry no axis
CSS either (every axis is a `[data-al-*]` rule in that stylesheet), so its DSD
template holds only the `display: contents` host rule. Before #117 it held
about 4 KB of axis rules — measured
2026-11-29 as the inlined sheet in
`libs/al-web-components/dist/components/theme/theme.js` (3,888 characters) —
instead of the 19,641 bytes per element the pre-#42 design paid.

**With JavaScript disabled, the page must carry `data-al-color-scheme` itself.** The
host writes its `data-al-color-scheme` mirror in a JavaScript lifecycle, so a
server-rendered page that should render a mode with no JS serializes it beside
`mode` (`<al-theme color-scheme="dark" data-al-color-scheme="dark">`), and links the system's
stylesheet in `<head>`. `apps/ssr/scripts/build.mjs` does both for its
`al-theme` pilot, which renders Southleft because the page links
`project/southleft.css`, not because of any attribute.

### History — the pre-#42 decision

What follows records the design #42 replaced, and the two fixture bugs its
verification exposed (both still fixed).

**Decision then: eager. `<al-theme>` carried every scoped brand/mode block in
`static styles`, so `@lit-labs/ssr` serialized all of them into each host's DSD
template. Measured cost: 19,641 bytes per `<al-theme>` element**, with no
cross-instance dedup. In practice that is once per page — every app fixture
uses `<al-theme>` as a single root wrapper.

The alternative — serializing only the *active* brand×mode block — was
considered and rejected: `static styles` is a property of the CLASS, not the
instance, so "only the active block" means either a distinct subclass per
brand×mode (a public API of 12 classes to save 16 KB) or a runtime
`adoptedStyleSheets` push, which by definition is not serialized and would mean
**no** brand theming without JavaScript. Eager was the only option that
rendered branded with JS disabled while the palette lived in the component.

Verified 2026-07-28 on `apps/ssr/dist/al-theme.html`, Chromium with
`javaScriptEnabled: false` (the pilot used `brand="odyssey"` at the time; spec
2026-08-20-brand-pruning-and-storybook-de-bloat cut odyssey and repointed the
pilot at `brand="southleft"` — mechanism unchanged, only the brand under test):

| | value |
|---|---|
| `<al-theme>` has a shadow root | `true` (from the DSD template, no JS) |
| `customElements.get('al-theme')` | `undefined` — nothing upgraded |
| probe `font` (southleft) | `16px/20px ui-monospace, …` — southleft's mono type ramp (`--al-typography-preset-body-md`, `tokens-southleft-dark.css`) |
| probe `color` (southleft) | `#f05735` — southleft's red accent (`--al-theme-color-background-primary-default`) |

Two things this exposed, both fixed in the same change:

- **The pilot had never actually server-rendered.** Nothing in
  `apps/ssr/scripts/build.mjs` imported a component definition, and lit-ssr can
  only serialize a class it knows, so every pilot page emitted a bare unknown
  element with no template at all. Registration is now opt-in per pilot
  (`ssr: true`) and only `al-theme` opts in — see the note in that file about
  `ALElement.slotEmpty()` throwing under the DOM shim, which makes the other
  five strictly worse if registered.
- **The pages' `main.css` link was one directory short** and had always 404'd.
  It mattered then because the scoped blocks were **deltas** over the base
  `:root` bundle: without it a brand's literal values (type ramp, radii) still
  applied while every `var(--al-color-*)` reference dangled. Odyssey rendered
  Georgia 18/32 in black. Today the page links `main.css` and then the system's
  `project/<id>.css`, in that order.

## Known fallbacks

- The current SSR build script emits a DSD wrapper around each pilot
  even when `@lit-labs/ssr` cannot fully evaluate a component class
  (e.g. when a transitive import touches a browser-only API at
  module-load time). The wrapper is `<al-foo><template shadowrootmode="open">
  <!-- SSR fallback --></template>…</al-foo>` — the host element still
  hydrates on the client.
- This is documented as the **Phase-5 baseline**. Phase 6 hardens it by
  routing module-load globals through a dom-shim guard at codegen time.

## Test

```bash
pnpm --filter al-app-ssr build       # writes dist/al-*.html
pnpm test:vrt --grep ssr              # Playwright hydration assertion
```
