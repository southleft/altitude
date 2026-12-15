# altitude-react

> Published on npm as `altitude-react`; inside the Altitude monorepo this is the
> `@southleft/al-react` workspace (`libs/al-react`).

The React powered design system for web applications.

React 19 wrappers (`@lit/react` `createComponent`) around the Lit components in
`altitude-web-components`. Registration is **versioned** — each wrapper
registers its element with `suffix: PackageJson.version` — so the tags in the
DOM are `al-button-2-0-0`, `al-theme-2-0-0`, and so on (this package's version,
with dots turned into hyphens). That is expected, and it lets a React app
coexist with another Altitude version on one page.

Documentation: <https://altitude.pages.dev/docs>. For AI agents:
<https://altitude.pages.dev/docs/llms.txt>.

## Using it

```sh
npm install altitude-web-components altitude-react
```

```tsx
// Once, at the app root. main.css first: the later stylesheet wins on :root.
import 'altitude-web-components/css/main.css';
import 'altitude-web-components/project/altitude.css';
import { ALTheme, ALButton } from 'altitude-react';

export const App = () => (
  <ALTheme colorScheme="light">
    <ALButton>Save</ALButton>
  </ALTheme>
);
```

Set no `window.alAutoRegistry` flag and call no `registerAltitude`: the wrappers
register their own elements (`.altitude/REGISTRATION.md`, Path 2). Set
`data-al-color-scheme` on `<html>` to the same mode, because the stylesheet's `:root`
default is dark and `<ALTheme>` does not repaint the page background.

## Theming

A design system is a **stylesheet**, not a prop: load
`altitude-web-components/project/<id>.css` (`altitude` or `southleft`) after
`css/main.css`. There is no `brand` prop. Render one design system per page:
the stylesheets' mode blocks are not scoped to a system, so a second one loaded
in the same document overrides the first system's mode colours.

`<ALTheme>` is the scoped host for the colour mode and four token axes:

```tsx
<ALTheme colorScheme="dark" density="compact" contrast="more">
  <ALButton>Label</ALButton>
</ALTheme>
```

| prop | values | notes |
|---|---|---|
| `mode` | `light` `dark` | mirrored onto the host as `data-al-color-scheme`, which the stylesheet's mode blocks select. Unset: inherits an enclosing theme host or `data-al-color-scheme`; an outermost host renders `light` |
| `density` | `compact` `cozy` `comfortable` | optional; `comfortable` is the stylesheet's own spacing |
| `contrast` | `normal` `more` | optional; a nested host resets to `normal` unless it sets `more` |
| `motion` | `full` `reduced` `expressive` | absent = follow `prefers-reduced-motion` |
| `shape` | `default` `sharp` `pill` | optional; `default` keeps the system's own radii |

Pass only the axes you mean — an omitted axis leaves the attribute off, which
is how you say "no position on this axis". Nest a second `<ALTheme>` only to
change an axis for one region.

`<ALTheme>` is the one wrapper that is not a bare `createComponent` call. It
mirrors the five axes to **attributes**, because `@lit/react` sets reactive
properties and the axis rules are attribute selectors
(`:host([density='compact'])` and so on). Without the mirror the props are
accepted and nothing re-themes. The reasoning is in
`src/components/Theme/Theme.tsx`.

`<al-theme-switcher>` finds its host with `closest('al-theme')`, which cannot
match the versioned `al-theme-2-0-0` tag — set `mode` on `<ALTheme>` instead.

## Developing this package

`@southleft/al-web-components` must be built first — every wrapper imports from
its `dist/`, and the tests resolve the library through the exports map.

```sh
pnpm --filter @southleft/al-web-components build
pnpm --filter @southleft/al-react start          # vitest, the `react` project
```

Note `start` here runs **tests**, not a dev server. This package's Storybook was
retired on 2026-08-25 along with the web-components one, and the `.storybook/`
directory and every `*.stories.tsx` went with it — there are no story files in
`src/` today. Consume the wrappers from `apps/react` (`pnpm --filter al-app-react
start`) or read the documented components at `apps/docs`.

## Theme presets

The **Preset** toolbar dropdown, the `parameters.alPreset` story opt-out, and
the `test:preset-parity` script were all Storybook surfaces and are **gone**
(retired 2026-08-25 — both the checker script and the root `pnpm run` alias that
wrapped it were deleted). No successor toolbar was built — set the axes on
`<ALTheme>` directly, per the table above.

The preset *data* survived, at `libs/al-web-components/theme-presets.ts`
(`PRESETS`, `SOUTHLEFT_PRESETS`, `ALL_PRESETS`, `DEFAULT_PRESET_ID`), because two
things outside Storybook read it: the story fixture takes the design system and
mode the accessibility sweep renders under, and
`apps/home/scripts/generate-stats.js` counts `PRESETS` for the "recipes shipped"
figure. Its own header explains why it was not deleted with the rest.

## Generating a wrapper

```sh
pnpm --filter @southleft/al-react plop        # `component` generator, PascalCase name
```

It writes `src/components/<Name>/index.tsx` (the `'use client'` barrel) and
`src/components/<Name>/<Name>.tsx`, and appends
`export * from './components/<Name>/index.js';` to the end of `src/index.ts` —
the package entry is the list of what ships. It writes no story file: that
action went with Storybook. Map every event the element dispatches in the
wrapper's `events` (its CEM entry lists them); the generator's console output
says how.
