# Component Registration — the Complete Model

> The single authoritative explanation of how Altitude elements get into
> `customElements`. Everything else (README, CLAUDE.md, AGENTS.md) should link
> here rather than re-explain. Verified against source 2026-11-29.
>
> Registration is only half of a working page: the page must also load
> `@southleft/al-web-components/css/main.css` and then its design system's
> stylesheet, `@southleft/al-web-components/project/<id>.css`, and wrap the
> app in `<al-theme>` (see the package README and `MIGRATION.md` §1).

Altitude has **one registry engine and three consumer entry paths**. Pick the
path that matches what you are building; do not mix them in one document.

> Brand-layer note: `@southleft/sl-web-components` deliberately exploits first-come
> `customElements.define` to *capture* the base `al-header`/`al-footer` tags —
> load order is load-bearing. See `.altitude/BRAND-LAYER.md` § tag capture.

## The engine

`libs/al-web-components/directives/register.ts` exposes two functions:

- **`registerAltitude(opts, elements)`** — the v2 public API, imported from
  `@southleft/al-web-components/directives/register`. `elements` is required: a
  list of `[tagName, Class]` tuples such as `[[ALButton.el, ALButton]]`.
  `mode: 'stable'` defines plain tags (`al-button`), `mode: 'versioned'`
  defines suffixed tags (`al-button-1-2-3`, `suffix` required — without it,
  it throws in dev and logs and defines nothing in prod), `mode: 'manual'`
  returns the alias map and never touches `customElements`. Always returns
  `Map<originalTag, registeredTag>`.
- **`register({ elements, suffix })`** — the legacy engine. Still used
  *internally* by composites and by the `@southleft/al-react` wrappers. Application code
  should never call it.

**Rule of thumb (from AGENTS.md):** if you are an APP, call `registerAltitude`.
If you are a COMPONENT composing sub-components, call `register`.

## Path 1 — template frameworks and plain HTML: the auto-registry flag

Svelte, Angular, Astro and vanilla HTML set a global flag **inline in
`<head>`, before any module script**:

```html
<script>
  window.alAutoRegistry = true;
</script>
```

Every component module ends with a guard (e.g. at the bottom of
`components/theme/theme.ts` and `components/alert/alert.ts`):

```ts
if ((globalThis as any).alAutoRegistry === true && customElements.get(ALAlert.el) === undefined) {
  customElements.define(ALAlert.el, ALAlert);
}
```

So a plain side-effect import (`import '@southleft/al-web-components/components/alert'`)
self-registers the plain tag — but **only** if the flag was set before the
module evaluated. Setting it in application JS is too late: ESM imports are
hoisted and evaluate first. That is why the flag must live in the HTML shell
(`apps/svelte/index.html`, `apps/angular/src/index.html`,
`apps/web-components/index.html`, and an `<script is:inline>` in
`apps/astro/src/pages/index.astro` and in the docs site's
`apps/docs/src/layouts/Shell.astro`).

### The flag is load-bearing inside composites

Composites also read the flag to decide the suffix for sub-components they
render internally — in the `register()` call that initialises their
`elementMap` field (`components/alert/alert.ts`), so it is read again each time
an element is **constructed**, not only when its module evaluates:

```ts
suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
```

This keeps the icons an `<al-alert>` injects resolving to the same tag scheme
the page chose. Consequence: the flag is not a boot convenience. The guard
above has already decided, at module evaluation, whether the composite itself
was defined, so flipping the flag afterwards cannot register it — and mixing
flagged and unflagged bundles on one page will split the tag namespace.

## Path 2 — React: implicit, versioned, via the wrappers

React apps do **not** set the flag and do **not** call `registerAltitude`.
Every `@southleft/al-react` wrapper registers its own element with the legacy engine and
a version suffix (`libs/al-react/src/components/Button/Button.tsx`):

```ts
const elementMap = register({ elements: [ALWebButton.el, ALWebButton], suffix: PackageJson.version });
```

So React consumers get `al-button-2-0-0`-style tags (the `@southleft/al-react`
version, dots turned into hyphens) under the hood, rendered
through `@lit/react`'s `createComponent`. This is invisible in JSX but visible
in the DOM inspector — it is expected, not a bug. It also means React apps
coexist safely with another Altitude version on the same page.

## Path 3 — micro-frontends: explicit `registerAltitude`

MFEs must own their tag namespace, so they skip the flag (auto-registration
would claim the plain tags first) and call the API explicitly
(`apps/mfe/src/main.js`):

```js
import { registerAltitude } from '@southleft/al-web-components/directives/register';
import { ALButton } from '@southleft/al-web-components/components/button';

registerAltitude({ mode: 'versioned', suffix: '1-0-0' }, [[ALButton.el, ALButton]]);
```

The markup then uses the suffixed tag, `<al-button-1-0-0>`, and every element
the MFE renders — `<al-theme>` included — must be in a `registerAltitude` call.

`mode: 'manual'` is the same path for tests and SSR harnesses that need to
control define-timing themselves.

## Quick reference

| Consumer | Flag in `<head>`? | API call | Resulting tags |
|---|---|---|---|
| Svelte / Angular / Astro / vanilla | **yes** | none | plain (`al-button`) |
| React via `@southleft/al-react` | no | none (wrappers do it) | versioned (`al-button-2-0-0`) |
| Micro-frontend | no | `registerAltitude({ mode: 'versioned', suffix }, elements)` | versioned, caller-chosen |
| Tests / SSR | no | `registerAltitude({ mode: 'manual' }, elements)` + own `define` | caller-owned |

## Gotchas

1. **Flag timing**: inline `<head>` script or nothing. ESM hoisting makes any
   later assignment a silent no-op.
2. **Double registration is safe**: guards check `customElements.get(...)`
   first; `defineSafely` in the engine does the same.
3. **Versioned mode requires a suffix** — dev throws, prod logs and returns an
   empty map (`registerAltitude()` in `directives/register.ts`).
4. **CI enforcement**: `scripts/check-register-altitude.js` gates the pattern.
