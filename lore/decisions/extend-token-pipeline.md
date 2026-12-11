---
title: Extend Altitude's token pipeline instead of porting Mortar's token-build
status: superseded
summary: token-build.mjs gains tier rules, recipe mixins and the Tier 4 emitter; Mortar's token-build.js is not adopted.
code: [libs/al-web-components/styles/tokens/token-build.mjs]
related: [feature/token-architecture-v3]
verified: 2026-12-07T12:37
---

**Chose:** extend the existing Style Dictionary v5 config (Kelsey, 2026-12-03).

**Why:** token uuid metadata, the snapshot baseline, the Figma variable sync plan, the tokens digest, `axes.json` and the per-project brand bundles all hang off it.

**Rejected:** porting `token-build.js` + `validation.js` + `emit-components.js` from Mortar and re-attaching those systems.

**How (TOK-04, 2026-12-03):** the v3 tier folders load beside the v2 ones, and every format emits through `emitPairs()`. Legacy v2 names are emitted with the same value text as their successor rather than `var(new)`, because the project bundle's mode blocks only restate declarations whose text differs between modes.
**Extended (2026-12-07):** the config still owns the build, and now also runs the `dtcg-2025-text` preprocessor (the source is DTCG 2025.10; values go through `cli/lib/token-value.mjs` `legacyLeaf()`) and, last, `styles/tokens/scripts/emit-resolver.mjs`, which emits the generated resolvers. Only Mortar's value reader and resolver approach were ported, not its build ([[decision/dtcg-resolver-is-generated]]).
