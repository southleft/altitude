---
title: Rich-text text block
status: draft
stage: planned
priority: next
summary: Extend al-text-block to style nested Markdown (lists, code, tables, nested headings), then render the docs' 13 Markdown bodies in it; today it styles direct children only (::slotted).
implemented_by: []
code: []
depends_on: [decision/docs-text-uses-text-components]
related: [component/example-and-site-apps]
verified: 2026-12-14T19:30
---

# Rich-text text block

## Why
Part of moving the docs onto text components ([[decision/docs-text-uses-text-components]]), after al-kicker. Built through the full component checklist (altitude-component-authoring), then the docs use it and set their look through its --al-component-* hooks.

## Scope
Extend al-text-block to style nested Markdown (lists, code, tables, nested headings), then render the docs' 13 Markdown bodies in it; today it styles direct children only (::slotted).
