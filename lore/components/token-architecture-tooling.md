---
title: Token architecture tooling
status: draft
summary: Grammar file, rename-map generator and tier validator that define and gate the four-tier token architecture.
aliases: []
code: [scripts/tokens/, scripts/stylelint/, scripts/contracts/emit-contracts.mjs, scripts/figma-parity/, scripts/lib/token-variables.mjs, scripts/lib/token-metadata-rules.mjs, scripts/generate-token-metadata.mjs, scripts/__tests__/, .altitude/RECIPES.md, .altitude/COMPONENT-TOKENS.md, .altitude/component-tokens.json, .altitude/token-equivalence-allowlist.json, libs/al-web-components/styles/tokens-dtcg/, libs/al-web-components/styles/tokens-config.v5.mjs, libs/al-web-components/theme-engine/, stylelint.config.mjs, vitest.config.mts, scripts/stylelint/altitude-tiers.mjs, scripts/__tests__/stylelint-altitude-tiers.test.mjs, .altitude/token-grammar.json, .altitude/token-rename-map.json, .altitude/TOKEN-ARCHITECTURE.md, .altitude/baselines/tokens/tier-findings.json, scripts/__tests__/validate-token-tiers.test.mjs, .altitude/baselines/tokens/computed.json, .altitude/token-equivalence-allowlist.json, scripts/__tests__/token-equivalence.test.mjs, scripts/__tests__/token-pipeline-tiers.test.mjs, scripts/__tests__/token-legacy.test.mjs, .altitude/baselines/tokens/v2-names.json, .altitude/token-sync/v2-variable-names.json, .altitude/contracts, .altitude/baselines, .altitude/token-sync, .altitude/ai-readiness, .altitude/visual-compare, .altitude/a11y, .altitude/gates.json, .altitude/BRANDS.md, .altitude/TOKENS.md, .altitude/token-removals.json, libs/altitude-mcp/src/lib, package.json, llms.txt, .claude/skills/altitude-facts, CLAUDE.md, scripts/check-palette-contrast.mjs, scripts/check-dataviz-palette.mjs]
depends_on: []
related: []
verified: 2026-12-03T11:50
---

# Token architecture tooling

## Purpose
Defines the four-tier token architecture as data and gates the migration toward it. Nothing here changes what the token build emits.

## How it works
- `.altitude/token-grammar.json` is the hand-authored source for the closed lists (tiers, ramps and required rungs, colour properties/roles/variants, ladders, recipes, Figma collections). `.altitude/TOKEN-ARCHITECTURE.md` explains them.
- `scripts/tokens/build-rename-map.mjs` generates `.altitude/token-rename-map.json` from the tracked token snapshot: one entry per old name, status `renamed | private | restructured | removed`. A name no rule matches throws.
- `scripts/tokens/lib/validate-tiers.mjs` is the pure rule set; `validate-token-tiers.mjs` runs it on the real tree. It runs `--no-regress` against `.altitude/baselines/tokens/tier-findings.json` until the migration lands.
- `scripts/tokens/check-token-legacy.mjs` checks every non-removed v2 name is still declared in every project bundle; `codemod-token-rename.mjs` rewrites `renamed` call sites and reports the rest. Both use `scripts/tokens/lib/legacy.mjs`.
- `scripts/tokens/gen-color-ramps.mjs` fills generated colour rungs (OKLab, `--check` gates staleness).
- Figma sync: `scripts/figma-parity/build-variable-sync-plan.mjs` adds `renameFrom` from `.altitude/token-sync/v2-variable-names.json` (frozen) + the rename map; `variable-sync-snippet.mjs` renames in place and writes composed colours as `{ color, opacity }`.
- `scripts/tokens/capture-computed-tokens.mjs` measures every custom property in Chromium per project x scheme x nesting x axis mode; `check-token-equivalence.mjs` compares with `.altitude/baselines/tokens/computed.json`.

- `scripts/stylelint/altitude-tiers.mjs` is the source-side enforcement: four stylelint rules (primitive-ref, recipe-ref, legacy-token, legacy-typography) wired into `stylelint.config.mjs`, proven by its self-test.

- `scripts/check-palette-contrast.mjs` reads v3 names and checks every `background.<role>` / `content.on.<role>` pair (@ and strong); a failing pair nothing renders is a named KNOWN GAP with its issue (#116) and fails again once a source reads the fill.

## Boundaries
The token build itself is `libs/al-web-components/styles/tokens-config.v5.mjs` ([[decision/extend-token-pipeline]]); its v3 rules (private primitives, legacy names, COMPOSE_COLOR) live in `emitPairs()` there and are proven by `scripts/__tests__/token-pipeline-tiers.test.mjs`. The feature and its issues: [[feature/token-architecture-v3]].

## Gotchas
- The validator resolves both v2 folder names (`tier-1/`) and v3 ones (`tier-01-primitive/`), and looks ramps up at their v2 paths too (`legacyRampPaths`). Both shims go with the v2 roots in TOK-24.
- Axis role tokens (`--al-theme-border-radius-role-*`, motion role tokens) are empty in a context with no axis: only the generated `<al-theme>` host rules declare them. The capture applies each axis rule's declarations from `dist-v5/axes.json` inline; rules behind a media query are skipped.
- The baseline records the known nested-scheme defect: inside a nested `data-al-mode`, `--al-theme-color-focus-ring` and `--al-theme-color-body-background` keep the outer scheme's value. Fixing it will show up as drift and needs an allowlist entry.
- The un-roled motion tokens merge into role tokens in the rename map; that differs under `motion="expressive"` only and is flagged `intendedChange`.
- The rename map reads the FROZEN `.altitude/baselines/tokens/v2-names.json`, not the live snapshot, which is rebaselined on every token change.
- The pre-migration baseline `computed.json` must not be recaptured after a rename lands, or the gate compares the migration with itself.
