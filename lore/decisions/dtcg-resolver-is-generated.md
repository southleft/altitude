---
title: Dtcg resolver is generated
status: draft
summary: The build emits a DTCG 2025.10 resolver from the tier folders, proven equal to the CSS; the tier folders stay the source, as Mortar ADR 0006.
supersedes: []
depends_on: []
related: []
code: [libs/al-web-components/styles/tokens-config.v5.mjs]
verified: 2026-12-07T11:21
---

# Dtcg resolver is generated

## Context
Owner asked (2026-12-07) for tokens in proper DTCG 2025.10 format with resolvers. Style Dictionary (5.4.4 here, 5.8.0 latest) reads 2025.10 colour objects but cannot read a resolver document (style-dictionary#1590 is open). Mortar faced the same facts and chose a generated resolver (its ADR 0006, amended by ADR 0008).

## Decision
**Chose** (Kelsey, 2026-12-07): the build emits `dist/json/tokens.resolver.json` plus strict 2025.10 copies of the token files, derived from the tier folders and axis mode files, which stay the only authored source. Sets: primitive, semantic, recipe. Modifiers: one `color` modifier (scheme x contrast product, so modifiers stay orthogonal), density, motion, shape, project. What the spec cannot say goes in `$extensions["org.altitude.resolver"]`, never a value. An independent resolver (Terrazzo) must agree with the compiled CSS for a covering matrix of inputs (`check:resolver`).

## Alternatives rejected
- Resolver as authored source: needs a custom pre-resolver in front of Style Dictionary, or a build-tool switch, for no change in output.

## Consequences
Promoting the resolver to source is a separate decision, taken once Style Dictionary reads one natively. Legacy v2 compat names are excluded from the resolver.
