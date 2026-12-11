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

- 2026-12-10: held until the other session's recipe-tier rewrite on `tokens` was committed; it added a `code` role (xs, sm) meanwhile.
- 2026-12-10: `overline.xs` added (mono 10/14, semibold, loosest, uppercase); `.al-u-recipe-typography-overline-{xs,sm}` and `-code-{xs,sm}` utilities. The docs' hand-assembled `font:` shorthands (77) moved onto roles: mono 2xs to overline-xs, tracked mono xs to overline-sm, other mono to code, primary to body/heading/display by size; `.t-*` heading classes use their role with no overrides; `.t-body-lg` is `.t-lead` (body-md). Measured: `.micro` 10/10 medium to 10/14 semibold; long-form body 16/28 to 16/24 (Get Started 505px shorter).
- Next: a tight stat/numeral role (5 docs rules set solid at line-height 1 stay hand-assembled: Overview and Maturity numerals, the stat bar value, the logo wordmark, one mono 16px label). Weight and tracking per role are still atoms in plain CSS; the utilities cover markup.
