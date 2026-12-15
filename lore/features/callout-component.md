---
title: Callout component
status: draft
stage: shipped
priority: now
summary: A left-ruled note/callout component: the docs hand-build the same xs, weak, 2px-rule note in five places (checks, guidance, parity, prose blockquotes).
implemented_by: [decision/docs-text-uses-text-components]
code: []
depends_on: []
related: [component/example-and-site-apps]
verified: 2026-12-10T15:16
---

# Callout component

## Why

Five hand-built copies of one left-ruled note on the docs (ChecksPanel, GuidancePanel, ParityPanel, GetStarted and Migration blockquotes), found by the 2026-12-10 audit.

## What it includes

- To be specified with the owner before building; evidence is in the Why.

## Out of scope

- Building it before a second consumer outside the docs needs it, unless the owner says otherwise.

## Progress

- 2026-12-10: recorded from the docs audit (suggestion, not yet agreed).
- 2026-12-15: owner chose to build it (gap audit); it also replaces the Markdown blockquotes that are notes, not quotations.
