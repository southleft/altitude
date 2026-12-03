---
title: Example and site apps
status: draft
summary: Apps that consume Altitude: docs site, southleft.com, framework fixtures (angular, astro, react, svelte, ssr, mfe, web-components) and the parked home app; they read semantic tokens only.
aliases: []
code: [apps]
depends_on: []
related: []
verified: 2026-12-03T13:20
---

# Example and site apps

## Purpose
Apps that consume Altitude: the docs site (`apps/docs`, deployed), southleft.com (`apps/southleft`), framework fixtures (angular, astro, react, svelte, ssr, mfe, web-components) and the parked `apps/home`.

## How it works
Apps load `css/main.css` then a project bundle and read semantic tokens. Plain-CSS type is built from the role tokens `semantic.typography.<role>.<size>.*` (no v2 shorthand names).

## Boundaries
Component styles: [[component/component-library-styles]]. Tokens: [[component/token-architecture-tooling]].

## Gotchas
- The Southleft site reads colour primitives on purpose (fixed art palette) under one reasoned stylelint disable; moving it to scheme-scoped semantics is #115.
- `apps/enhance` (retired) and `apps/open-pencil` (separate Bun workspace) are skipped by the token codemod.
