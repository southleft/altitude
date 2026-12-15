# Altitude tokens

The source of truth for Altitude's design tokens: a hand-authored
[DTCG 2025.10](https://www.designtokens.org/) tree, and the Style Dictionary
build that turns it into the CSS, SCSS, JSON and DTCG resolver documents the
library ships. It is published inside `@southleft/al-web-components` as the
`./tokens/*` subpath, so the shape of this folder is public API.

## Layout

| Path | What it holds |
| --- | --- |
| `tier-01-primitive/` | Raw values: colour ramps, the type, space and size scales, borders, motion, effects. `theme/theme.<brand>.json` is one brand's ramps and overlays. |
| `tier-02-semantic/` | Intent-named roles that reference primitives, plus one folder per theme axis (`color-scheme/`, `density/`, `contrast/`, `motion/`, `shape/`, `text-size/`), one file per mode. |
| `tier-03-recipe/` | Composed recipes (typography roles, surfaces, focus rings) and the recipe axes (`appearance/`). |
| `token-build.mjs` | The build entry point. |
| `scripts/` | The build's own modules, named by what they do: `model-*` describe the tree (layout, brands, recipes), `emit-resolver` writes the DTCG resolvers, `compat-typography` keeps the v2 type names alive through v3. |
| `package.json` | Marks this folder as a self-contained token package (`npm run build`). |

Each tier references only the tier before it: a semantic reads primitives, a
recipe reads semantics. `pnpm check:token-tiers` enforces it.

Three families have no type in the DTCG Format (font-style, text-decoration and
the CSS gradient keywords). They are `$type: "string"` and sit inline in their
family's file; `check-dtcg` allows exactly that closed list.

## Build

From the repo:

```bash
pnpm --filter @southleft/al-web-components build:tokens
```

That runs `token-build.mjs`, then the type emitter and the AI-readiness digest.
Output lands in `../dist/` (CSS, SCSS, `tokens.json`, `axes.json`) and the
resolvers in `../resolver/`. Never edit generated files.

From this folder alone: `npm run build`.

## Portability

The source tree and its build are in this folder, but the build still reads
three things beside it, inside `@southleft/al-web-components`:

- `../../cli/lib/token-value.mjs`, the one reader for DTCG values;
- `../core/mixins/motion.scss` (read) and `../core/variables.scss` (written);
- `.altitude/token-rename-map.json` at the repo root, for the v2 compat names.

Copying the folder to another repo means bringing those along or replacing
them. The tooling that checks and maintains the tokens across this repo
(`check-dtcg`, the token baselines, the rename codemods) lives in
`../scripts/`, not here.

## Changing a token

1. Edit the file under the right tier.
2. Give a new token `$value`, `$type` and the
   `$extensions["org.altitude.token"].cssType` extension, then run
   `pnpm run generate:token-metadata`.
3. Build, then run the token checks listed in `.altitude/TOKENS.md` § "Commands".
