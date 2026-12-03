---
title: A brand restates tier-1 ramps; tier-2 rebinds are the exception
status: draft
summary: Brands differ by primitive ramps (blue vs red primary, retuned neutrals); semantic aliases are shared, with sparse per-scheme rebinds as the exception.
code: [libs/al-web-components/styles/tokens-dtcg/tier-2/brand/]
related: [feature/token-architecture-v3, decision/primitives-are-private]
---

**Chose** (Kelsey, 2026-12-03): brands are defined at tier 1, as themes are in Mortar and Figma.

**Why:** a brand changes what "primary" and "neutral" are, not what roles exist. One ramp swap moves every role; a tier-2 remap would restate dozens of roles per mode per brand.

**Rules:** a brand restates an owned unit whole or not at all; a tier-2 rebind is colour-only, in both schemes, with a reason; brands never set recipes or component tokens.

**Gotcha:** primitives are private, so a brand resolves into its own project bundle at build time and cannot be swapped at runtime. Contrast must be measured per brand, since a red primary does not have blue's lightness.
