---
title: A brand restates tier-1 ramps; tier-2 rebinds are the exception
status: draft
summary: Brands differ by primitive ramps (blue vs red primary, retuned neutrals); semantic aliases are shared, with sparse per-scheme rebinds as the exception.
code: [libs/al-web-components/styles/tokens-dtcg/tier-02-semantic/brand/, libs/al-web-components/styles/tokens-dtcg/tier-01-primitive/brand/, .altitude/BRANDS.md]
related: [feature/token-architecture-v3, decision/primitives-are-private]
verified: 2026-12-07T10:34
---

**Chose** (Kelsey, 2026-12-03): brands are defined at tier 1, as themes are in Mortar and Figma.

**Why:** a brand changes what "primary" and "neutral" are, not what roles exist. One ramp swap moves every role; a tier-2 remap would restate dozens of roles per mode per brand.

**Rules** (`check:token-tiers` brand-completeness and brand-rebind): a brand restates an owned unit whole or not at all; a tier-2 rebind names a base path, carries `$extensions["org.altitude.brand"].reason`, is not inert, and both scheme files carry the same paths; brands never set recipes or component tokens.

**Amended (TOK-09):** rebinds are not colour-only. Radius, border-width and shadow primitives are value-keyed, so a brand cannot restate them; Southleft's shape differences are tier-2 rebinds in `border.json` / `effect.json`.

**Gotcha:** a brand's ramps land only in its own project bundle (one design system per page); swapping brands means swapping the stylesheet. Contrast must be measured per brand, since a red primary does not have blue's lightness.

**Built (TOK-09, 2026-12-03):** Southleft's colour ramps live in `tier-01-primitive/brand/southleft/color.json`; 36 colour entries (30 rebinds plus 6 parity restates), 7 border and 5 shadow rebinds in `tier-02-semantic/brand/southleft/`, each with a reason. One inert rebind (`border.width.@`) was deleted. Its typography presets stay in the v2 `tier-2/brand/southleft/typography-primitives.json` until #106.

**Amended (2026-12-07):** every colour ramp now runs to 950, which the grammar requires, so a brand restating a ramp restates its 950 too. Southleft's brand primary 950 is a generated rung.
