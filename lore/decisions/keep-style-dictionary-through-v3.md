---
title: Keep Style Dictionary through v3
status: draft
summary: The token build stays on Altitude's own Style Dictionary config for v3; after #111 drops the v2 names it is replaced by a plain Node emitter. Mortar's build is not adopted.
supersedes: []
depends_on: [component/token-architecture-tooling]
related: [decision/tokens-mirror-mortar, decision/dtcg-resolver-is-generated, decision/token-names-renamed-with-compat]
code: [libs/al-web-components/styles/tokens/token-build.mjs]
verified: 2026-12-10T14:28
---

# Keep Style Dictionary through v3

## Context
Phase 6 of the Mortar rebaseline asked whether to swap the token build for Mortar's `token-build.js` ([lore/log/2026-12-09-phase-6-build-comparison.md](../log/2026-12-09-phase-6-build-comparison.md)). Mortar's build is Style Dictionary too, about 6,000 lines that change upstream every week or two, and it cannot run on Altitude's tree without patches in at least 11 places (dark default, `data-al-mode`, project bundles, v2 compat names, `cssType`-aware transforms…).

The owner then asked whether Altitude needs Style Dictionary at all (2026-12-09). What SD still does here is plumbing: merge the tier files, resolve aliases (including the transitive `color/compose` a shadow composite depends on), run the transforms in order, write files. Everything else is Altitude's own code: the DTCG reader (`cli/lib/token-value.mjs`), the px→rem rule and shadow formatting, the resolver, and the recipe-mixin, shadow-composite and Tier 4 generators, none of which import SD.

## Decision
**Chose** (Kelsey, 2026-12-09): keep Altitude's Style Dictionary config for v3. After #111 removes the v2 compat names, replace SD with a plain Node emitter as its own change, proven byte-equal by `check:token-equivalence` and `check:resolver`.

## Alternatives rejected
- Adopt Mortar's `token-build.js`: a vendored ~6,000-line fork with Altitude-only patches, re-applied on every upstream pull; it buys no engine (it is SD).
- Drop SD now: churn in the most load-bearing script on an already large branch, while about half the emitter's special cases are the v2 names that #111 removes anyway.

## Consequences
- New build behaviour goes into plain functions that take token values, not SD-specific hooks, so the later emitter can lift them unchanged. Generators read the source through `model-layout.mjs` and `token-value.mjs`, never SD's token objects.
- SD's built-in transforms stay off (`V3_SHAPE_TRANSFORMS` lists only the ones Altitude runs); px→rem is keyed on `cssType` in Altitude's code.
- Reconsider Mortar's build only if Altitude's tree passes Mortar's `validateTokenSources` with just a policy file and the owner has adopted layered tokens. (The attribute half of this condition is met: `data-al-color-scheme` and `data-al-theme` were adopted 2026-12-10, [[decision/scheme-and-theme-attributes]], with the v2 names as aliases through v3.)
