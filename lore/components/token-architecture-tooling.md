---
title: Token architecture tooling
status: draft
summary: Grammar file, rename-map generator and tier validator that define and gate the four-tier token architecture.
aliases: []
code: [libs/al-web-components/styles/token-layout.mjs, libs/al-web-components/styles/recipe-model.mjs, libs/al-web-components/theme-presets.ts, scripts/check-token-usage.mjs, libs/al-web-components/styles/brand-model.mjs, libs/al-web-components/styles/compat-typography.mjs, scripts/figma-atoms/token-map.mjs, scripts/check-ds-projects.mjs, scripts/lib/figma-variable-names.mjs, libs/al-web-components/cli/lib/token-value.mjs, libs/al-web-components/cli/validate.mjs, scripts/check-figma-drift.mjs, scripts/lib/dtcg-token.mjs, libs/al-web-components/styles/resolver.mjs, scripts/check-dtcg.mjs, scripts/check-resolver.mjs, scripts/schemas/, scripts/tokens/, scripts/stylelint/, scripts/contracts/emit-contracts.mjs, scripts/figma-parity/, scripts/lib/token-variables.mjs, scripts/lib/token-metadata-rules.mjs, scripts/generate-token-metadata.mjs, scripts/__tests__/, .altitude/RECIPES.md, .altitude/COMPONENT-TOKENS.md, .altitude/component-tokens.json, .altitude/token-equivalence-allowlist.json, libs/al-web-components/styles/tokens-dtcg/, libs/al-web-components/styles/tokens-config.v5.mjs, libs/al-web-components/theme-engine/, stylelint.config.mjs, vitest.config.mts, scripts/stylelint/altitude-tiers.mjs, scripts/__tests__/stylelint-altitude-tiers.test.mjs, .altitude/token-grammar.json, .altitude/token-rename-map.json, .altitude/TOKEN-ARCHITECTURE.md, .altitude/baselines/tokens/tier-findings.json, scripts/__tests__/validate-token-tiers.test.mjs, .altitude/baselines/tokens/computed.json, .altitude/token-equivalence-allowlist.json, scripts/__tests__/token-equivalence.test.mjs, scripts/__tests__/token-pipeline-tiers.test.mjs, scripts/__tests__/token-legacy.test.mjs, .altitude/baselines/tokens/v2-names.json, .altitude/token-sync/v2-variable-names.json, .altitude/contracts, .altitude/baselines, .altitude/token-sync, .altitude/ai-readiness, .altitude/visual-compare, .altitude/a11y, .altitude/gates.json, .altitude/BRANDS.md, .altitude/TOKENS.md, .altitude/token-removals.json, libs/altitude-mcp/src/lib, package.json, llms.txt, .claude/skills/altitude-facts, CLAUDE.md, scripts/check-palette-contrast.mjs, scripts/check-dataviz-palette.mjs, scripts/check-css-layers.js, scripts/lib/token-describe.mjs, scripts/ai-readiness/, scripts/build-agent-skill.mjs, scripts/build-root-llms.mjs, scripts/emit-token-types.js, MIGRATION.md]
depends_on: []
related: [decision/tokens-mirror-mortar]
verified: 2026-12-09T11:24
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

- `libs/al-web-components/cli/lib/token-value.mjs` is the one reader for a `$value` in either syntax (DTCG 2025.10 objects or the older strings), ported from Mortar. Its `legacyLeaf()` renders a token back to the pre-2025.10 text; the token build's `dtcg-2025-text` preprocessor and the Figma sync (`scripts/lib/token-variables.mjs`, `normalizeLeaf()`) both use it, which is why converting the source to 2025.10 left every built file byte-identical. It ships in `cli/` because `cli/validate.mjs` reads the shipped source.

- `scripts/check-dataviz-palette.mjs` checks the chart palette per brand and scheme against the card surface (`semantic.color.background`). The blue ramp is authored on an even lightness ladder (about 0.047 per rung, 50–950), and sequential steps must be at least 0.06 apart, so sequential steps sit two rungs apart.

- `scripts/check-palette-contrast.mjs` reads v3 names and checks every `background.<role>` / `content.on.<role>` pair (@ and strong); a failing pair nothing renders is a named KNOWN GAP with its issue (#116) and fails again once a source reads the fill.

- Agent-facing outputs read the same v3 grammar: `scripts/lib/token-describe.mjs` (`parseV3`, `ladderOf`, `rungName`; `@` is the unsuffixed default) feeds `scripts/ai-readiness/build-tokens-digest.mjs` (tiers, 670 `legacyNames`, removed v2 names in `notExistDoNotInvent`), `scripts/build-root-llms.mjs`, `scripts/build-agent-skill.mjs` and the MCP resolver. `scripts/emit-token-types.js` types each tier separately and keeps v2 names as `AltitudeLegacyTokenName` (@deprecated). `MIGRATION.md` §12's v2→v3 table is generated by `scripts/tokens/gen-migration-table.mjs` (`check:migration-table`); it is the consumer-facing upgrade guide, so it stays at the repo root.

## Boundaries
The token build itself is `libs/al-web-components/styles/tokens-config.v5.mjs` ([[decision/extend-token-pipeline]]); its v3 rules (private primitives, legacy names, COMPOSE_COLOR) live in `emitPairs()` there and are proven by `scripts/__tests__/token-pipeline-tiers.test.mjs`. The feature and its issues: [[feature/token-architecture-v3]].

## Gotchas
- The v2 roots and the validator's v2 shims are gone (2026-12-07); `check:token-tiers` reports zero findings in every check and its baseline is pinned at zero.
- Axis role tokens (`--al-theme-border-radius-role-*`, motion role tokens) are empty in a context with no axis: only the generated `[data-al-shape|motion]` rules in the project bundles declare them. The capture applies each axis rule's declarations from `dist-v5/axes.json` inline; rules behind a media query are skipped.
- The baseline records the known nested-scheme defect: inside a nested `data-al-mode`, `--al-theme-color-focus-ring` and `--al-theme-color-body-background` keep the outer scheme's value. Fixing it will show up as drift and needs an allowlist entry.
- The un-roled motion tokens merge into role tokens in the rename map; that differs under `motion="expressive"` only and is flagged `intendedChange`.
- The rename map reads the FROZEN `.altitude/baselines/tokens/v2-names.json`, not the live snapshot, which is rebaselined on every token change.
- The pre-migration baseline `computed.json` must not be recaptured after a rename lands, or the gate compares the migration with itself.
- `test:scripts` (`scripts/__tests__/run-script-tests.mjs`) runs in the CI job that skips `pnpm install`. A self-test that imports a package (stylelint, postcss, style-dictionary) belongs in `RUN_ELSEWHERE` and a job that installs: `stylelint-altitude-tiers` and `component-tokens` run as `test:token-lint` in the ESLint job. Every `pnpm run` in the workflow needs a `.altitude/gates.json` entry (`run-gates.mjs --check-ci`).
- Without `dist`, `cli/validate.mjs` takes token names from the DTCG source, which holds v3 names only, so a legacy `--al-theme-*` name reads as phantom there. Self-test fixtures use v3 names. v3 has no brand-only tokens (brands restate tier 1).
- Contract derivation reads a prop typed `'a' | 'b' | undefined` as `string`, with no values. All five `<al-theme>` axes are affected, so their enum values are missing from the contracts.
- Never parse a `$value` string by hand: the v3 source is DTCG 2025.10 objects (colour objects, `{ value, unit }`, numbers, composed colours by `$ref`). Read through `cli/lib/token-value.mjs`. Font weights are numbers; `legacyLeaf()` maps them to Figma style names (Figma's weight variables are STRINGs that bind a text style).
- `generate:token-metadata` rebuilds `$extensions["org.altitude.token"]`; it carries `cssType` and `cssUnit` and nothing else, so a new authored key there must be added to its keep-list or it is silently dropped.
- The file layout is Mortar's and lives in one place, `styles/token-layout.mjs` (`themeFile`, `schemeFile`, `axisFile`, `axes()`, `themeOfFile`…). Readers take paths from it rather than spelling them; a path literal elsewhere is how the layout drifted before ([[decision/tokens-mirror-mortar]]). `theme.default.json` is Altitude's own look: it restates nothing and every reader treats it as the base system, never a brand.
- Recipe states key on the standard `data-*` attributes (`STATE_SELECTORS` in `styles/recipe-model.mjs`), so a wearer that reflects them passes no `$states`; a `$states` entry is only a pseudo-class guard, `null` (leave out) or `true` (standard selector at this position, for order). `scripts/tokens/lib/component-tokens.mjs` names Tier 4 states from those attributes as it does from classes (`[data-invalid]` is `error`), so moving a wearer to attributes keeps every hook name. In `selected`, `[data-selected]` comes first because a hook takes the first arm's name on a tie.
- A brand is ONE file, `tier-01-primitive/theme/theme.<brand>.json` (Mortar's theme file). Never parse it by walking paths: its per-scheme overlays sit at `semantic.color-scheme.<scheme>.*`, which is not the path they rebind. Read it through `styles/brand-model.mjs` `brandParts()` (build, resolver, validator, metadata, MCP, Figma token map all do).
