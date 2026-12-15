---
title: No inverse ramp or inverse role; inverted regions use the opposite colour scheme
status: draft
summary: theme.color.inverse.100–900 and the inverse role are removed; a region that needs inversion applies the other colour scheme.
related: [feature/token-architecture-v3]
verified: 2026-12-07T13:13
---

**Chose** (Kelsey, 2026-12-03): in dark mode, anything that needs "inverse" uses the light scheme, and the reverse.

**Why:** the inverse ramp had no readers in source (measured 2026-12-03), and an inverse role duplicates what a scheme already defines.

**Gotcha:** `range` used `background-inverse-default` as a solid neutral fill, not an inverted region; that maps to `background.neutral.default` + `content.on.neutral`. Scheme blocks are document selectors today, so inverting a part inside a shadow root needs a relative `invert` scheme (TOK-10, #97).

**Done (2026-12-07):** the five inverse role aliases that `tier-2/theme/*/colors.json` still emitted are deleted with the v2 roots.
