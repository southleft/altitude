---
title: Layout outer spacing
status: draft
stage: planned
priority: later
summary: A way to space an al-layout from its neighbours (it is display: contents), replacing 13 margin-only wrapper divs in the docs.
implemented_by: []
code: []
depends_on: []
related: [component/example-and-site-apps]
verified: 2026-12-10T15:16
---

# Layout outer spacing

## Why

`al-layout` is `display: contents`, so 13 docs sites wrap one in a `<div class="*-wrap">` only to give it margin.

## What it includes

- To be specified with the owner before building; evidence is in the Why.

## Out of scope

- Building it before a second consumer outside the docs needs it, unless the owner says otherwise.

## Progress

- 2026-12-10: recorded from the docs audit (suggestion, not yet agreed).
