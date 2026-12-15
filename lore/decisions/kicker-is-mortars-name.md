---
title: Kicker is Mortar's name
status: draft
summary: The small uppercase label type role is `kicker` (Mortar's name), renamed from `overline`; table column headers wear body.sm.semibold, and no label role is added.
supersedes: []
depends_on: [decision/tokens-mirror-mortar]
related: [decision/typography-lives-in-the-recipe-tier]
code: [libs/al-web-components/styles/tokens/tier-02-semantic/typography.json, libs/al-web-components/styles/tokens/tier-03-recipe/typography.json, libs/al-web-components/styles/core/utilities/typography.scss, libs/al-web-components/components/table/table.scss]
verified: 2026-12-14T16:20
---

# Kicker is Mortar's name

## Context
Component QA (2026-12-14) asked where `overline` came from. It was not from Mortar, Figma or v2: v2 hand-styled the table header (mono, 12px, uppercase, 0.06em), and on 2026-12-03 that became a role named `overline` so the header could wear a role; `overline.xs` followed on 12-10 for the docs chrome. Mortar's type roles are display, heading, kicker, body and code; its `kicker` is the same idea (small, uppercase, tracked out), and Figma OSDS has a Kicker component.

## Decision
**Chose** (owner): rename `overline` to `kicker` everywhere (tokens, recipe mixins, `.al-u-recipe-typography-kicker-*`, docs). It never shipped from main, so no compatibility alias. Table column headers wear `body.sm.semibold`. No `label` role: a label wears a body recipe, semibold where it needs weight.

## Consequences
- No component wears the kicker role now; the docs chrome reads its tokens.
- Altitude has `kicker.xs` and `kicker.sm`; Mortar has `kicker.sm` and `kicker.md`.
