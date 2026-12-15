---
title: Axes are data attributes
status: draft
summary: All five theme axes are data-al-* attributes any element can carry; <al-theme> is a typed wrapper that mirrors its props onto them.
supersedes: []
depends_on: []
related: [decision/theme-axes-follow-mortar, decision/scheme-and-theme-attributes]
code: [libs/al-web-components/components/theme/, libs/al-react/src/components/Theme/, libs/al-web-components/styles/tokens/token-build.mjs, scripts/verify-contrast-axis.mjs, .altitude/visual-compare/harness/contrast-axis.js, tests/ssr.spec.ts, .altitude/AXES.md]
verified: 2026-12-14T13:46
---

# Axes are data attributes

## Context
Before #117, `mode` and `contrast` were `[data-al-*]` rules in each project bundle (any element), while `density`, `motion` and `shape` were `:host([…])` rules inside `<al-theme>` (only by wrapping). The owner found the two vocabularies confusing (2026-12-07). Mortar uses `data-mr-*` for every axis.

## Decision
**Chose** (Kelsey, 2026-12-07): every axis is a `data-al-<axis>` attribute selected by rules in the project bundle, so any element can carry it. `<al-theme>` keeps `mode density contrast motion shape` as its typed public API and mirrors each onto itself as `data-al-*`.

## Alternatives rejected
- Keep the split: two models for one concept, and three axes need a component to work.

## Consequences
The `<al-theme>` shadow stylesheet no longer carries axis CSS. A no-JS page serializes the mirrors. Specificity must keep axis rules above the bundle's `:root` defaults.

## Built (2026-12-07)
`styles/tokens/token-build.mjs` AXES table: every axis `document: true`, rules on `[data-al-<axis>]` written into each project bundle. Explicit `default` resets density (restates the ladder) and shape (`initial`, or the project's own value where a brand rebinds a role, `resetToProject`). The OS reduced-motion rule is `:where(:root, [data-al-motion]):not([data-al-motion='full'])`, so it also covers pages with no attribute. The React `ALTheme` wrapper no longer copies props to attributes. Proven by `test:contrast-axis` (density/shape/motion probes), `check:token-equivalence` and the SSR spec.

**Extended (2026-12-09, rebaseline phase 5):** a recipe axis uses the same mechanism: `data-al-appearance` (seven modes, Mortar's) is a rule set in each project bundle, listed in `axes.json` with `tier: "recipe"`. `<al-theme>` has no `appearance` prop yet; any element carries the attribute.

**Renamed (2026-12-10):** the colour axis is `data-al-color-scheme` and the prop `color-scheme` (`colorScheme`), with `mode` / `data-al-mode` kept as aliases through v3; see [[decision/scheme-and-theme-attributes]].
