---
title: Typography roles for chrome
status: draft
stage: planned
priority: next
summary: Add the type roles the docs chrome assembles by hand (2xs overline, mono/code, tight stat) and emit role weight and tracking, then move docs type onto roles.
implemented_by: []
code: []
depends_on: []
related: [component/example-and-site-apps, decision/typography-lives-in-the-recipe-tier, feature/token-architecture-v3]
verified: 2026-12-10T15:16
---

# Typography roles for chrome

## Why

The 2026-12-10 docs audit found 7 of 193 type declarations on role tokens; the rest assemble font-size, line-height and family atoms. Part is the docs' own fault (exact `body-xs`/`body-sm` roles exist), part is missing roles. Owner asked for the docs to use the typography recipes.

## What it includes

- A 2xs overline/micro role (mono, 10px, line-height 1, loosest tracking): `.micro` appears about 70 times.
- A mono/code role for inline code, token names and meta.
- A tight numeric/stat role (display sizes carry 1.2+ line-heights).
- Role-level weight and letter-spacing emitted as CSS variables (today only family, size and line-height are), so plain CSS can wear a whole role.
- The docs' type rules moved onto roles, and `.t-*` classes matched to the roles they are named for.

## Out of scope

- Component typography (already recipe mixins).
- New font families.

## Progress

- 2026-12-10: held until the other session's recipe-tier rewrite on `tokens` is committed (it renamed every recipe mixin that day), to avoid parallel edits to the same token files.
