---
title: Body leading follows southleft.com
status: draft
summary: Body line heights are ~1.625 (14/22, 16/26, 20/32), as southleft.com and v2's docs, not the tighter 14/20, 16/24 the v3 token scale had; both systems share it.
supersedes: []
depends_on: [decision/tokens-mirror-mortar]
related: [decision/docs-text-wears-type-recipes, decision/docs-text-uses-text-components]
code: [libs/al-web-components/styles/tokens/tier-02-semantic/typography.json, libs/al-web-components/styles/tokens/tier-02-semantic/text-size, libs/al-web-components/styles/tokens/tier-01-primitive/typography.json, libs/al-web-components/styles/tokens/tier-01-primitive/theme/theme.southleft.json]
verified: 2026-12-15T12:00
---

# Body leading follows southleft.com

## Context
Once the docs wore the type recipes and text components (2026-12-15), the owner saw body text set tighter than southleft.com and the previous Altitude. Measured: the v3 body tokens were 14/20 (1.43) and 16/24 (1.50); southleft.com sets 14/22.75 and 16/26.4 (about 1.63) in its own CSS, and v2's docs hand-set 16/26 and 14/23. The Southleft system's tokens made it tighter still: body-md 16/20.

## Decision
**Chose** (owner, 2026-12-15): retune the tokens, not just the docs. Body line heights are about 1.625, snapped to even pixels: default 12/20, 14/22, 16/26, 20/32; small 10/16, 12/20, 14/22, 16/26; large 14/22, 16/26, 20/32, 24/40. New primitives `line-height.22` and `.26`. The Southleft system's body-xs and body-md line-height overrides are removed (recorded in .altitude/token-removals.json), so both systems share the scale.

## Alternatives rejected
- Docs only (recipe slots on the shell): components elsewhere would keep the tight leading.
- Southleft only: Altitude would keep leading tighter than its own previous docs.

## Consequences
Every component and page with body copy sets taller lines; VRT baselines with body text move once (adopted from CI). Kicker, code and heading line heights are unchanged.
