---
title: Extend Altitude's token pipeline instead of porting Mortar's token-build
status: draft
summary: tokens-config.v5.mjs gains tier rules, recipe mixins and the Tier 4 emitter; Mortar's token-build.js is not adopted.
code: [libs/al-web-components/styles/tokens-config.v5.mjs]
related: [feature/token-architecture-v3]
verified: 2026-12-03T10:08
---

**Chose:** extend the existing Style Dictionary v5 config (Kelsey, 2026-12-03).

**Why:** token uuid metadata, the snapshot baseline, the Figma variable sync plan, the tokens digest, `axes.json` and the per-project brand bundles all hang off it.

**Rejected:** porting `token-build.js` + `validation.js` + `emit-components.js` from Mortar and re-attaching those systems.

**How (TOK-04, 2026-12-03):** the v3 tier folders load beside the v2 ones, and every format emits through `emitPairs()`. Legacy v2 names are emitted with the same value text as their successor rather than `var(new)`, because the project bundle's mode blocks only restate declarations whose text differs between modes.
