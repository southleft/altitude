---
title: The tertiary colour role and ramp are dropped; the tertiary variant stays
status: draft
summary: No style read a tertiary colour token, so the ramp and its semantic members are removed. variant="tertiary" on button/chip is an emphasis level and stays.
code: [libs/al-web-components/theme-engine/]
related: [feature/token-architecture-v3, decision/semantic-colour-vocabulary]
verified: 2026-12-07T13:19
---

**Chose** (Kelsey, 2026-12-03): remove `color.tertiary.*` and the `tertiary-*` background/content/border members, plus the theme engine's tertiary generation.

**Why:** measured 2026-12-03, nothing in component styles, apps or the Southleft brand layer read one. A role exists when a component variant needs its colour.

**Gotcha:** "tertiary" also names a button and chip variant (outlined: transparent fill, neutral border and ink). That is an emphasis level, unrelated to the colour role, and it stays.
