---
title: Repo gates
status: draft
summary: The gate runner, its manifest (.altitude/gates.json), the CI workflows and the standalone check scripts that keep the repo honest.
aliases: []
code: [.altitude/gates.json, scripts/adopt-vrt-baselines.mjs, .github/workflows/, .github/rulesets/, scripts/run-gates.mjs, scripts/check-judgement-ledger.mjs, scripts/check-publishable.mjs, scripts/check-react-wrapper-contract.js, scripts/check-ruleset-contexts.mjs, scripts/check-baselines-gate.js, scripts/capture-bundle-baseline.js, scripts/check-brand-distinctiveness.js, tests/unit/]
depends_on: []
related: []
verified: 2026-12-15T11:12
---

# Repo gates

## Purpose
`pnpm verify` (fast), `verify:build` and `verify:live` run every gate declared in `.altitude/gates.json` through `scripts/run-gates.mjs`. CI runs the same checks from `.github/workflows/checks.yml` ("Checks", was `v2-checks.yml` until 2026-12-11), `open-pencil.yml` and `release.yml`.

## How it works
- Each gate names its `needs` (prerequisites such as `tokens`, `libs`, `cem`), which `run-gates.mjs` probes before running it; a missing prerequisite is a named skip, never a silent pass. `tokens-v5` was merged into `tokens` when the token build got one output folder (2026-12-11).
- `gates:check-ci` keeps the manifest and `checks.yml` in agreement in both directions; `check:ruleset-contexts` keeps `.github/rulesets/main.json` required checks pointing at real job names. Rulesets name jobs, not the workflow, so renaming the workflow file is safe.
- `check-judgement-ledger` scans pipeline code for judgement-call markers; its search roots include `libs/al-web-components/styles/scripts/` and `styles/tokens/scripts/` since the token tooling moved there.

## Gotchas
- `pnpm run test:token-pipeline` is a `verify` gate but not in `test:scripts`; run both after touching the token build.
- The canvas parity job (`open-pencil.yml`) is `continue-on-error`; GitHub may still show it red on a PR.
- Decode a stream once, never chunk by chunk: `body += chunk` (or `d.toString()` per `data` event) splits a multi-byte character at a chunk boundary into two U+FFFD. It made `variable-sync-plan.test.mjs` fail about 3 runs in 4 (the em dash in the font-weight descriptions), which read as an intermittent `test:scripts` failure in `verify`. Join Buffers with `Buffer.concat`, or `setEncoding('utf8')` on child output.

## VRT baselines come from CI
Component screenshot baselines are CI's Linux renders, never local captures (Windows rasterises text differently). `scripts/adopt-vrt-baselines.mjs <downloaded playwright-report>` overwrites baselines from a failing run's `-actual.png` images; `--new` also adds a brand-new component's first baseline, only when `libs/al-web-components/components/<slug>/` exists.
