---
title: Token package layout
status: draft
summary: styles/tokens/ is a self-contained token package (source, build, own package.json) as in Figma's OSDS; repo token tooling lives in styles/scripts/ with verb prefixes.
aliases: [tokens folder, token package, styles/scripts, tokens-dtcg]
supersedes: []
depends_on: [decision/tokens-mirror-mortar]
related: [decision/vendor-tokens-inline, decision/keep-style-dictionary-through-v3, component/token-architecture-tooling]
code: [libs/al-web-components/styles/tokens/, libs/al-web-components/styles/scripts/, libs/al-web-components/package.json, scripts/copy-assets-to-dist.js, .changeset/token-package-layout.md, MIGRATION.md]
verified: 2026-12-14T11:56
---

# Token package layout

## Context
The token source sat in `styles/tokens-dtcg/`, its build in `styles/tokens-config.v5.mjs` with five helper modules loose beside it, and about 35 token scripts split between `scripts/tokens/` and the root of `scripts/`. The `v5` and `dist-v5/` names were left over from the June Style Dictionary v3 → v5 migration, when two builds ran side by side and a copy step mirrored `dist-v5/` into `dist/`. The owner asked for the token scripts to live under `styles/`, for `tokens-dtcg` to become `tokens`, for the version names to go, and for a token package that could be lifted out, reviewing Figma's OSDS (`~/Sites/Figma`, `src/tokens/` with its own `package.json`) as the model.

## Decision
**Chose** (Kelsey, 2026-12-11), following OSDS:
- `styles/tokens/` is the token package: the three tier folders, `token-build.mjs` (the build entry point), `scripts/` (the build's own modules: `model-layout`, `model-brand`, `model-recipe`, `emit-resolver`, `compat-typography`), a private `package.json` (`@southleft/altitude-tokens`, `npm run build`) and a README.
- `styles/scripts/` holds the repo's token tooling: checks, generators, baselines, codemods. Every file is named verb-first (`check-`, `gen-`, `emit-`, `capture-`, `codemod-`, `build-`, `prove-`, `validate-`); `generate-token-metadata` became `gen-token-metadata`, `test-tokens-contract` was removed later (see below). CommonJS scripts became `.cjs`, since the package is `"type": "module"`.
- One output folder: the build writes `styles/dist/` itself. `dist-v5/` and `copy-tokens-to-legacy-dist.js` are gone; `copy-assets-to-dist` and the token baseline skip `scss/host/`, which the copy step used to leave out.
- The subpath export is renamed outright, `./tokens-dtcg/*` → `./tokens/*`, with no alias (MIGRATION.md § 14). Neither library has been published.
- `v2-checks.yml` became `checks.yml` ("Checks"). Rulesets name jobs, not the workflow.
- Kept: `v2-names.json` and `v3-names.ts` (they name token generations, not tool versions), brand and Figma-sync scripts in their own groups, and the script self-tests in `scripts/__tests__/`.

## Alternatives rejected
- Keep `./tokens-dtcg/*` as an alias through v3 (as the attribute renames did): the owner chose a clean break while nothing is published.
- Only move `scripts/tokens/`: leaves the build and its modules loose in `styles/` and the root token scripts unprefixed.
- Put the brand checks and the Figma variable-sync builder in `styles/scripts/` too: they belong to the brand and Figma groups.

## Consequences
- **Cleanup pass (Kelsey, 2026-12-11).** The v2 → v3 migration tooling (rename map, migration table, rename codemod, legacy and equivalence checks with their libraries) moved to `styles/scripts/migrate-v3/`, so #111 deletes one folder. The Figma sync reads only the generated `.altitude/token-rename-map.json`, never these scripts. `test-tokens-contract` / `check-token-contract.cjs` was removed: nothing ran it, and CI's snapshot-hash job already covers names, files and values. Its one unique check (the tracked `core/variables.scss` matches the build) had in fact gone stale (`$al-breakpoint-3xl` missing), so the build now writes that file in place and the `baselines-tokens` job fails if a build changes it. `scripts/lib/recipes.mjs`, a re-export of `model-recipe.mjs`, was removed; its importers import the model directly.
- Not fully portable yet. The build still reads `cli/lib/token-value.mjs`, `core/mixins/motion.scss` (and writes `core/variables.scss`), and `.altitude/token-rename-map.json`. The package README lists them; moving the reader in, and the rename map out with the v2 names (#111), would finish it.
- Anything that walks the token folder must skip the package's own files. The metadata, codemod, tier and validator walkers read only `tier-*`; the recursive JSON walkers (MCP, Figma drift and sync, OpenPencil) skip `package.json`.
