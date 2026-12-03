---
title: Semantic colour roles match component variants; emphasis runs weakest to strongest
status: draft
summary: Role names equal the variant values components expose (danger, not error); emphasis is weakest·weaker·weak·@·strong·stronger·strongest.
related: [feature/token-architecture-v3, decision/token-conventions-follow-workiva]
---

**Chose** (Kelsey, 2026-12-03):
- A role is spelled the way components spell the variant. `alert`, `toast`, `badge` and `meter` use `danger`, so the role is `danger`. `error` in components is the invalid-field state, not a role.
- Emphasis ladder: `weakest · weaker · weak · @ · strong · stronger · strongest` (replaces `faint · weak · default · strong · bold`). The middle rung is the unnamed `@`, as in Mortar; it was briefly `default` the same day.

**Open:** how hover and pressed are expressed (see #88).
