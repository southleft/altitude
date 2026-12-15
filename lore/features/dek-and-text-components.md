---
title: Dek and Text components
status: draft
stage: shipped
priority: next
summary: al-dek (the muted lede under a heading, default and lg) and al-text (authored body copy, as p or span, sizes xs to lg), as Mortar's Dek and Text; the docs hand-build ~85 ledes and paragraphs.
implemented_by: [decision/docs-text-uses-text-components]
code: []
depends_on: [decision/docs-text-uses-text-components]
related: [component/example-and-site-apps]
verified: 2026-12-15T10:46
---

# Dek and Text components

## Why
Part of moving the docs onto text components ([[decision/docs-text-uses-text-components]]), after al-kicker. Built through the full component checklist (altitude-component-authoring), then the docs use it and set their look through its --al-component-* hooks.

## Scope
al-dek (the muted lede under a heading, default and lg) and al-text (authored body copy, as p or span, sizes xs to lg), as Mortar's Dek and Text; the docs hand-build ~85 ledes and paragraphs.
