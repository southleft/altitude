---
title: Percent tracking is a number
status: draft
summary: Percent letter-spacing is a DTCG number marked with a cssUnit extension and emitted as em, since 2025.10 allows only px/rem (Mortar's route).
supersedes: []
depends_on: []
related: []
code: [libs/al-web-components/styles/tokens-dtcg/tier-01-primitive/typography.json]
verified: 2026-12-07T11:21
---

# Percent tracking is a number

## Context
DTCG 2025.10 `dimension` allows only `px` and `rem`, and `letterSpacing` is a dimension. Three tracking primitives are authored in `%` (relative to the text's own size, as Figma binds them).

## Decision
**Chose** (Kelsey, 2026-12-07), as Mortar (ADR 0008 amendment, 2026-10-21): a percent tracking token is a DTCG `number` marked `$extensions["org.altitude.token"].cssUnit: "%"`; the build emits `value / 100` em, and the resolver declares the conversion under its `unitConventions` extension.

## Alternatives rejected
- Author in px: standard, but tracking stops scaling with the text.
- Author in rem: standard, but scales with the root, not the text.

## Consequences
These are the only values a reader converts. Figma bindings are unchanged.
