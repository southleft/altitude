---
title: Southleft art palette is named
status: draft
summary: The Southleft site reads semantic tokens everywhere; four art hues (red, blue, green, sand) are named once as --sl-art-* and are its only primitive reads.
supersedes: []
depends_on: [component/example-and-site-apps]
related: [decision/primitives-are-private, decision/no-inverse-tokens]
code: [apps/southleft/src/styles/layout.css, apps/southleft/src/components/TrySystem.astro, apps/southleft/src/components/GenerativeCanvas.astro, libs/sl-web-components/components/hero]
verified: 2026-12-09T16:20
---

# Southleft art palette is named

## Context
#115: the Southleft site and `al-hero` read colour primitives for a terminal and playground that stay dark in both modes, playground swatches and the generative canvas. Measured in Chromium against the Southleft bundle (2026-12-09), 12 of the 16 primitives read have an exact, role-correct semantic match once the always-dark regions are pinned with `data-al-mode="dark"`. The other four do not: `utility-info-500` (blue) equals no semantic in either scheme (Southleft maps `info` to its brand red), `utility-danger-500` (red) only `background-danger` in light, `utility-success-500` (green) only `border-success` in light, and `neutral-light-500` as a swatch is a picture colour, not a role.

## Decision
**Chose** (Kelsey, 2026-12-09): move every read with a role-correct semantic match, and keep the four art hues as a named exception: `--sl-art-red`, `--sl-art-blue`, `--sl-art-green`, `--sl-art-sand`, declared once in `layout.css`'s art block (beside `--sl-art-ink-deepest` and `--sl-art-sand-deep`) under one scoped `stylelint-disable altitude/primitive-ref`. `al-hero` declares its own `--sl-art-red` on `:host`, since the library cannot see the site's stylesheet.

## Alternatives rejected
- Semantics only, accepting colour shifts: the swatches and terminal would change hue, and the blue has no semantic home at all.
- New semantic art tokens: a brand-only family, against [[decision/brands-restate-tier-1]] ("v3 has no brand-only tokens"), unless Altitude grew one too.
- Leaving the file-wide disable: it hid every primitive read, not just the art.

## Consequences
- Pinned regions and inverted elements follow [[decision/no-inverse-tokens]]: the other scheme's attribute, not an inverse token.
- Verified: 11 of 12 site regions (both modes, both stage previews) pixel-identical; the canvas palette's 13 colours equal. One intended change: the stage readout on a paper page now reads the stage's own (dark) scheme, 2.9:1 → ~7:1.
