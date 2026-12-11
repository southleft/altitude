---
title: React wrappers
status: draft
summary: @southleft/al-react: generated @lit/react wrappers, one per al-* element, registered with a version suffix; props are the element's property names.
aliases: []
code: [libs/al-react/]
depends_on: []
related: []
verified: 2026-12-10T15:17
---

# React wrappers

## Purpose

<!-- What this is for and who relies on it. A few sentences. -->

## How it works

<!-- The shape of it: main pieces, data flow, entry points. Point at the files in `code:` instead of restating them. -->

## Boundaries

<!-- What it deliberately doesn't do, and which component owns the neighbouring jobs. -->

## Gotchas

<!-- Things that have bitten people (or agents) before. -->

## Purpose
React 19 wrappers for every `al-*` element, built with `@lit/react` `createComponent`. Each lives in `src/components/<Pascal>/` (`<Pascal>.tsx` plus an `index.tsx` barrel) and is exported from `src/index.ts`.

## How it works
- Each wrapper registers its element with the package version as a suffix (`register({ elements, suffix: PackageJson.version })`), so React apps render versioned tags (`al-button-2-0-0`) and need no `alAutoRegistry` flag.
- Props are the element's PROPERTY names (`colorScheme`, `textSize`), which `@lit/react` sets as properties; anything else passes through as an attribute. The usage validator accepts property names on React tags only ([[decision/scheme-and-theme-attributes]]).
- Events are mapped explicitly in `events: {}`; `scripts/check-react-wrapper-contract.js` checks every mapping is backed by a real dispatch and every wrapper starts with `'use client'`.

## Gotchas
- `'use client'` is load-bearing: the module calls `customElements.define` at load, so it can only run in the browser.
- The plop generator APPENDS to `src/index.ts`; it is not kept alphabetical.
- No story files: they went with Storybook (2026-08-25).
