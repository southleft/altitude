---
title: Figma generation scripts
status: draft
summary: Scripts that measure rendered components and pages and generate Figma sets and code from component contracts (scripts/figma-atoms, scripts/contracts).
aliases: []
code: [scripts/figma-atoms/, scripts/contracts/, scripts/audit-figma-vs-code.mjs, scripts/build-figma-payload.mjs, scripts/figma-southleft/, scripts/figma-var-fixes.mjs]
depends_on: []
related: [component/token-architecture-tooling, decision/scheme-and-theme-attributes]
verified: 2026-12-10T14:28
---

# Figma generation scripts

## Purpose

<!-- What this is for and who relies on it. A few sentences. -->

## How it works

<!-- The shape of it: main pieces, data flow, entry points. Point at the files in `code:` instead of restating them. -->

## Boundaries

<!-- What it deliberately doesn't do, and which component owns the neighbouring jobs. -->

## Gotchas

<!-- Things that have bitten people (or agents) before. -->

## Purpose
The Figma side of the system: measuring what the code renders and turning it into Figma component sets, page sections and code samples.

- `scripts/figma-atoms/`: measure rendered components (`measure-components.mjs`) and pages (`measure-page.mjs`), plan which components become Figma sets (`plan.mjs`, including `NOT_COMPONENTS`, e.g. `al-theme-switcher`, which is a composition of existing sets), and build them through the Figma bridge.
- `scripts/contracts/`: derive each component's contract from the CEM and parity manifest (`emit-contracts.mjs`), generate Figma sets (`generate-figma.mjs`), page sections (`generate-snippet.mjs`) and code from contracts (`generate-code.mjs`), and diff code against canvas.

## How to use it
Load the matching skill first (CLAUDE.md § Figma work: `altitude-figma-generate`, `-repair`, `-sync`, `-snippet`). `.altitude/FIGMA-CLEANLINESS.md` is binding, and `.altitude/contracts/COVERAGE.md` says what can be generated. After touching generator files, run `node scripts/contracts/figma/check-parse.mjs`.

## Gotchas
- Markup these scripts emit or measure uses the current theme attributes (`data-al-color-scheme`, `<al-theme color-scheme>`, [[decision/scheme-and-theme-attributes]]).
- A green generator exit is not proof: look at the verification PNG it exports.
