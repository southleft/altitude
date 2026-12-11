---
title: Token spelling follows Workiva unify-tokens-next where the reference projects differ
status: draft
summary: Value-keyed primitives and 2xs…2xl ladders like Workiva; every default (sized and colour) is the unnamed @ member like Mortar/Figma.
related: [feature/token-architecture-v3]
---

**Chose:** Workiva's conventions (Kelsey, 2026-12-03): a primitive's key is its value, t-shirt ladders spelled `2xs … 2xl`.

**Except defaults** (Kelsey, 2026-12-03, same day): a ladder's default is the unnamed `@` member, as in Mortar and Figma (`--al-semantic-space`). Workiva's explicit `md` default was tried in the first rename map and rejected: it shifted every rung above the default up one name (old `space-md` would have become `space-lg`). With `@`, every sized rung keeps its v2 name. The colour emphasis ladder uses `@` too.

**Rejected:** Mortar/Figma's step-indexed primitives (`space.400`); Workiva's explicit `md` default.

**Note:** Workiva has no overlay recipe. The overlay and dropdown-panel recipes take their slot lists from Mortar/Figma's `surface-overlay` / `surface-overlay-panel`, spelled the Workiva way.
