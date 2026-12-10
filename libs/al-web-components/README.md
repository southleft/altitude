# altitude-web-components

> Published on npm as `altitude-web-components`; inside the Altitude monorepo
> this is the `@southleft/al-web-components` workspace (`libs/al-web-components`).

The Altitude design system as standard custom elements (Lit 3), plus the design
tokens they read. Use them from plain HTML or any framework. React apps use the
wrappers in `altitude-react`, which register these same elements.

- Documentation: <https://altitude.pages.dev/docs>. Every component page is
  generated from this package's custom elements manifest, and every page is
  also served as Markdown at the same URL plus `.md`.
- For AI agents and code generators: start at
  <https://altitude.pages.dev/docs/llms.txt> (the rules and the component
  index). The complete element API is
  <https://altitude.pages.dev/docs/llms-components.txt> and every token name is
  in <https://altitude.pages.dev/docs/llms-tokens.txt>. The same API ships in
  this package as `custom-elements.json`.

## Install

```sh
npm install altitude-web-components
```

## 1. Load two stylesheets, `main.css` first

| Specifier | What it is |
|---|---|
| `altitude-web-components/css/main.css` | The reset, the cascade layers (`al.reset, al.base, al.theme, al.component, al.override`), base element styles, the `.al-u-*` utility classes and a default token set. |
| `altitude-web-components/project/<id>.css` | One design system: every token, with its default (dark) values on `:root` and a `[data-al-color-scheme='light']` / `[data-al-color-scheme='dark']` block for each mode. This package ships `altitude` and `southleft`. |

```js
import 'altitude-web-components/css/main.css';
import 'altitude-web-components/project/altitude.css';
```

**The order matters.** Both files declare tokens on `:root` at the same
specificity, so the one loaded last wins. If `main.css` loads after the system
stylesheet, the page renders `main.css`'s default tokens. A Southleft page with
the order reversed rendered Altitude's type, radii and dark colours, even with
`data-al-color-scheme="light"` on `<html>`.

Without a bundler, link the files inside the package:
`node_modules/altitude-web-components/dist/css/main.css` and
`.../dist/css/css/project/<id>.css`. The export map serves `css/main.css` from
`dist/css/main.css` and `project/*` from `dist/css/css/project/*`.

There is no `brand` attribute. The page's design system is the stylesheet it
loads, and no attribute changes it afterwards. `main.css` fetches the Public Sans
and IBM Plex Mono webfonts. A system that names other faces (`southleft` uses
IBM Plex Sans and Agrandir) leaves loading those files to the app.

## 2. Register the elements, one path per document

Importing a component module defines its tag only on the auto-registry path
below, and only if the flag was set first. Pick the path that matches what you
are building, and do not mix two in one document.

**Plain HTML, Astro, Svelte, Angular.** Set `window.alAutoRegistry = true` in an
inline `<script>` in `<head>`, before any module script, then import each
component you use. ES module imports are hoisted, so setting the flag from your
application code is too late, and the imports then define nothing.

```html
<script>window.alAutoRegistry = true;</script>
<script type="module">
  import 'altitude-web-components/components/theme';
  import 'altitude-web-components/components/button';
</script>
```

**React.** Use `altitude-react` and set no flag. Each wrapper registers its
own element under a version-suffixed tag (`al-button-2-0-0` in the DOM).

**Micro-frontends.** Skip the flag and call `registerAltitude` with a `suffix`
and the elements to define. Without a suffix it throws in development and
defines nothing in production. The markup then uses the suffixed tags.

```js
import { registerAltitude } from 'altitude-web-components/directives/register';
import { ALButton } from 'altitude-web-components/components/button';
import { ALTheme } from 'altitude-web-components/components/theme';

// Defines the tags al-button-1-0-0 and al-theme-1-0-0, and returns a Map from
// each plain tag name to its suffixed one.
registerAltitude({ mode: 'versioned', suffix: '1-0-0' }, [
  [ALButton.el, ALButton],
  [ALTheme.el, ALTheme],
]);
```

`mode: 'stable'` defines the plain tags; `mode: 'manual'` returns the tag map
and defines nothing, for tests and SSR harnesses. The full model, including why
the flag is read at module-evaluation time, is `.altitude/REGISTRATION.md` in the
repository.

## 3. Wrap the app in `<al-theme>`, and set the mode on `<html>`

`<al-theme>` sets the colour mode and four token axes for everything inside it.
It renders no box of its own (`display: contents`). Wrap the app once at the
root, and nest another `<al-theme>` only to change an axis for one region, such
as a compact table or a dark sidebar.

| Attribute | Values | When unset |
|---|---|---|
| `mode` | `light`, `dark` | Inherits the nearest ancestor `<al-theme>` or element carrying `data-al-color-scheme`. An outermost host with neither renders `light`. |
| `density` | `compact`, `cozy`, `comfortable` | `comfortable`. `compact` and `cozy` shrink the `--al-theme-space-sm` / `-md` / `-lg` steps. |
| `contrast` | `normal`, `more` | `normal`. `more` raises `--al-theme-opacity-disabled` to 1, so disabled content clears WCAG AA. A nested host resets to `normal` unless it also sets `more`. |
| `motion` | `full`, `reduced`, `expressive` | Follows `prefers-reduced-motion`. |
| `shape` | `default`, `sharp`, `pill` | `default`: each system's own radii. |

The mode lives in the stylesheet: `<al-theme>` mirrors `mode` onto itself as
`data-al-color-scheme`, which the `[data-al-color-scheme]` blocks select. The stylesheet's
`:root` default is dark, and `<al-theme>` does not repaint the page, so set
`data-al-color-scheme` on `<html>` as well. Without it, light content sits on a dark page
background.

**One design system per page.** The `[data-al-color-scheme]` blocks are not scoped to a
design system. With two system stylesheets in one document, the one loaded last
supplies the mode values for every subtree, so the other system's
mode-dependent colours come out wrong (measured 2026-11-29). Also note that an
element carrying `data-al-theme="<id>"` restarts that system at its default
(dark) mode unless the same element also carries a mode, and that on an
`<al-theme>` carrying `data-al-theme` the system's block beats the host's own
axis rules, so `contrast="more"` there does nothing. Put `contrast` on a nested
`<al-theme>`.

## A complete page

```html
<!doctype html>
<html lang="en" data-al-color-scheme="light">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="altitude-web-components/css/main.css" />
    <link rel="stylesheet" href="altitude-web-components/project/altitude.css" />
    <script>window.alAutoRegistry = true;</script>
    <script type="module">
      import 'altitude-web-components/components/theme';
      import 'altitude-web-components/components/layout';
      import 'altitude-web-components/components/heading';
      import 'altitude-web-components/components/button';
    </script>
  </head>
  <body>
    <al-theme color-scheme="light">
      <al-layout variant="constrained" size="lg" gap="lg">
        <al-heading tagName="h1" variant="lg">Orders</al-heading>
        <al-layout direction="row" gap="sm" justify="end">
          <al-button variant="secondary">Export</al-button>
          <al-button>New order</al-button>
        </al-layout>
      </al-layout>
    </al-theme>
  </body>
</html>
```

This is the shape of the repository's plain-HTML fixture
(`apps/web-components/index.html`), served by Vite, which resolves the package
specifiers in `href` and `import`. Without a bundler, use the `dist/` paths from
step 1 and an import map for the module imports.

## Compose with the system, not around it

- **Arrangement is `<al-layout>`.** `direction`, `gap`, `align`, `justify`,
  `wrap`, `grow`, `responsive`, `fullHeight`, `noCollapse`, and the
  `constrained`, `grid` and `bento` variants with `size`, `gutter` and
  `columns`. Do not hand-roll flex or grid around slotted components, and do not
  write a `*-group` wrapper. `al-checkbox-group` and `al-radio-group` exist for
  their semantics (fieldset and legend, roving keyboard selection), not their
  spacing.
- **Only real token names.** An unknown `--al-*` custom property is not a CSS
  error: it falls back silently, so the page renders and is wrong. Use the names
  in `llms-tokens.txt`. A component's own override hooks
  (`--al-<component>-*`) are listed with that component.
- **Icons are `<al-icon name="…">`**, with Phosphor names (`x`, not `close`).
  Register what you use, so it renders synchronously and tree-shakes:

  ```js
  import { caretDown } from 'altitude-web-components/components/icon/glyphs';
  import { registerIcons } from 'altitude-web-components/components/icon/registry';
  registerIcons({ 'caret-down': caretDown });
  ```

  The icon names are listed at <https://altitude.pages.dev/docs/icons>.

## Check your markup

The package ships a usage validator that reads the same manifest:

```sh
npx altitude-validate src/            # report; non-zero exit on any error
npx altitude-validate --json src/     # one JSON envelope, each violation with a code and a fix
```

It reports unknown elements, attributes, slots and enum values, invented
tokens, a missing theme host or system stylesheet, and hand-rolled arrangement.

## The main subpaths

The complete list is the `exports` map in this package's `package.json`.

| Subpath | Contents |
|---|---|
| `.` | Every component (the convenience bundle; per-component imports tree-shake better) |
| `./components/<name>` | One component, for example `components/button` |
| `./components/icon/glyphs`, `./components/icon/registry`, `./components/icon/lazy` | Icon data, the icon registry, and the opt-in lazy loader for names you do not control |
| `./directives/register` | `registerAltitude` and the internal `register` helper |
| `./css/main.css`, `./project/<id>.css` | The two stylesheets above |
| `./tokens.json`, `./axes.json`, `./aliases.json`, `./tokens.d.ts` | Resolved tokens, the axis token values, the frozen alias map, token name types |
| `./tokens-dtcg/*` | The DTCG token source the stylesheets are built from |
| `./custom-elements.json` | The custom elements manifest |
| `./schemas/*` | A JSON schema per component |
| `./motion`, `./theme-engine` | The motion choreography runtime (multi-element sequences on the motion tokens), and the deterministic OKLCH theme engine |
| `./cli/*` | The usage validator (`altitude-validate`) |

## More

- Migrating from 1.x: <https://altitude.pages.dev/docs/migration> (the
  repository's `MIGRATION.md`).
- Utility classes for light-DOM markup: <https://altitude.pages.dev/docs/utilities>.
- Release notes: `CHANGELOG.md` in this package. License: MIT.
