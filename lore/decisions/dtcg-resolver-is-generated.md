---
title: Dtcg resolver is generated
status: draft
summary: The build emits a DTCG 2025.10 resolver from the tier folders, proven equal to the CSS; the tier folders stay the source, as Mortar ADR 0006.
supersedes: []
depends_on: []
related: []
code: [libs/al-web-components/styles/tokens/scripts/emit-resolver.mjs, libs/al-web-components/styles/tokens/token-build.mjs, libs/al-web-components/styles/scripts/check-dtcg.mjs, libs/al-web-components/styles/scripts/check-resolver.mjs, scripts/schemas/]
verified: 2026-12-14T11:57
---

# Dtcg resolver is generated

## Context
Owner asked (2026-12-07) for tokens in proper DTCG 2025.10 format with resolvers. Style Dictionary (5.4.4 here, 5.8.0 latest) reads 2025.10 colour objects but cannot read a resolver document (style-dictionary#1590 is open). Mortar faced the same facts and chose a generated resolver (its ADR 0006, amended by ADR 0008).

## Decision
**Chose** (Kelsey, 2026-12-07): the build emits `dist/json/tokens.resolver.json` plus strict 2025.10 copies of the token files, derived from the tier folders and axis mode files, which stay the only authored source. Sets: primitive, semantic, recipe. Modifiers: one `color` modifier (scheme x contrast product, so modifiers stay orthogonal), density, motion, shape, project. What the spec cannot say goes in `$extensions["org.altitude.resolver"]`, never a value. An independent resolver (Terrazzo) must agree with the compiled CSS for a covering matrix of inputs (`check:resolver`).

## Alternatives rejected
- Resolver as authored source: needs a custom pre-resolver in front of Style Dictionary, or a build-tool switch, for no change in output.

## Consequences
Promoting the resolver to source is a separate decision, taken once Style Dictionary reads one natively. Legacy v2 compat names are excluded from the resolver.

## Built (2026-12-07)
One resolver per project, not a `project` modifier: a design system is its own stylesheet, and a project modifier would overlap the colour scheme (brand rebinds differ per scheme). `styles/tokens/scripts/emit-resolver.mjs` runs last in `build:tokens`; published as `@southleft/al-web-components/resolver/*`. `check:dtcg` (official schemas, vendored from Mortar) and `check:resolver` (Terrazzo vs Chromium, full product of contexts: 2 x 162 inputs, 0 mismatches) gate it in CI. Gotchas: a window context must hold the scheme's own rung values or a stock resolver slides two steps; axis tokens the CSS leaves `initial`/`omit` carry their fallback value, except where the project's sets declare them; Terrazzo 2.9 leaves aliases to a literal `0` unresolved.

**Amended (2026-12-07):** the resolvers live in `styles/resolver/` (gitignored, published) and `$ref` the source files directly; only the deltas are generated. The vendor-typed tokens moved to `tier-01-primitive/typography.vendor.json` so the source itself is strictly valid. Copying every file per project had grown the published bundle by 3 MB (bundle-budget failed at +49%).

**Amended (2026-12-09, rebaseline phase 5):** a recipe axis (appearance) is a modifier too, one context per mode file, published through the vendor split because a mode carries `string` slots (gradient keywords). `check:resolver` compares a recipe slot the CSS declares (a non-default appearance mode) with its own declaration, and an undeclared slot with its semantic default. Gradient and effect keyword families joined the closed vendor list (`effects.vendor.json` in tiers 1 and 2); `deg` joined `unitConventions`.

**Amended (2026-12-11):** the vendor split is gone; the closed list of `string` tokens sits inline in its family's file, in the source and the generated sources ([[decision/vendor-tokens-inline]]). The source folder is `styles/tokens/` ([[decision/token-package-layout]]).

**Amended (2026-12-14):** the appearance modes no longer carry `string` slots: the surface recipe dropped its gradient and blur slots (owner), so `check-dtcg`'s closed list names only the tier 1 and 2 gradient keywords.
