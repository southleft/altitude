---
title: Scheme and theme attributes
status: draft
summary: data-al-color-scheme and data-al-theme replace data-al-mode and data-al-project, matching the token folders; the v2 names are emitted as aliases through v3.
supersedes: []
depends_on: [decision/axes-are-data-attributes]
related: [decision/token-names-renamed-with-compat, decision/theme-switcher-is-a-settings-drawer]
code: [libs/al-web-components/styles/tokens/token-build.mjs, libs/al-web-components/styles/tokens/scripts/emit-resolver.mjs, libs/al-web-components/components/theme/, libs/al-react/src/components/Theme/, libs/al-web-components/cli/validate.mjs, apps/docs/src/lib/tokens.mjs, MIGRATION.md]
verified: 2026-12-14T13:46
---

# Scheme and theme attributes

## Context
The token tree names its colour collection `tier-02-semantic/color-scheme/` and its brand files `tier-01-primitive/theme/theme.<id>.json`, but the attributes that select them were still the v2 `data-al-mode` and `data-al-project`, and `<al-theme>`'s prop was `mode`. Every other axis already matched its folder (`data-al-density`, `data-al-contrast`…).

## Decision
**Chose** (Kelsey, 2026-12-10): rename to `data-al-color-scheme` and `data-al-theme`, and give `<al-theme>` a `color-scheme` attribute (`colorScheme` property) with `mode` kept as a deprecated alias. Keep the old names working through v3:

- The build (`token-build.mjs`, `SCHEME_ATTR` / `THEME_ATTR`) emits each rule under both names in one selector list, `[data-al-color-scheme='dark'], [data-al-mode='dark']` and `:root, [data-al-theme='<id>'], [data-al-project='<id>']`, so specificity and source order do not move. Island and contrast-window selectors use `:is([data-al-color-scheme], [data-al-mode])`, also (0,1,0).
- `<al-theme>` writes both `data-al-color-scheme` and `data-al-mode`, so consumer CSS on `[data-al-mode]` keeps matching; it reads either name (and either theme name) when deciding inheritance. `colorScheme` wins over `mode`.
- The validator warns on `mode` (CEM `@deprecated`), accepts either root attribute, and now accepts a React wrapper's property names (`colorScheme`, `textSize`) only on React tags.

The theme value stays the project id (`altitude`, `southleft`), not the theme file's name (`theme.default.json`).

## Alternatives rejected
- Hard rename with no aliases: breaks every consumer's markup and CSS in a minor release.
- Rename only the colour scheme: leaves `data-al-project` the one name that matches nothing in the tree.
- Keep the names: the owner wanted attributes to read like the token structure.

## Consequences
In v4, drop `LEGACY_*_ATTR` from the build and from `theme.ts`, the `mode` prop, and the validator's `data-al-mode` acceptance. Code that parses the bundle by selector text must accept the selector list (`apps/docs/src/lib/tokens.mjs` `projectBundle()`, `scripts/__tests__/token-pipeline-tiers.test.mjs`). Migration notes: `MIGRATION.md` § 13.
