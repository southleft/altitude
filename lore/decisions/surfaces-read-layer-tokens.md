---
title: Surfaces read layer tokens
status: draft
summary: Page, card, overlay and control surfaces read semantic.color.layer.{base,raised,overlay,control}; the background scale is for fills. Page and card colour are tuned in the layers.
supersedes: []
depends_on: [decision/theme-axes-follow-mortar]
related: [decision/tokens-mirror-mortar, concept/recipe]
code: [libs/al-web-components/components, libs/sl-web-components/components, libs/al-web-components/styles/tokens/tier-03-recipe, libs/al-web-components/styles/core/base.scss, apps/docs/src/styles/docs.css]
verified: 2026-12-14T13:30
---

# Surfaces read layer tokens

## Context
Component QA (2026-12-14) compared the docs against the old site: light-scheme fills sit one rung darker since the background ladder runs one way (Mortar, [[decision/theme-axes-follow-mortar]]). The owner kept Mortar's ladder and asked for the page and card colour to be set through the layer tokens. No component read a layer token: every surface read the raw ladder (`background`, `background-weak`), so the layers did nothing, and the contrast axis, which rebinds the layers, never moved a card, dialog or menu.

## Decision
**Chose** (owner, 2026-12-14): a surface reads its layer; the background ladder is for fills (hover, selected, tracks, avatars, chips, skeletons, chart bands, code blocks).
- `layer.base`: the page (`body` in `core/base.scss`, `main.scss`, the docs `body` and `.shell`), the Southleft header.
- `layer.raised`: card (al and sl), alert, banner, calendar, stat, table, file-upload item, header, side-nav.
- `layer.overlay`: menu, toast, dialog header and footer, calendar month popup, date-time-picker popup, the `surface-overlay` and `surface-overlay-panel` recipes.
- `layer.control`: the form-control recipe and toggle-button's `background` variant.

The swap was value-preserving at default contrast (layer.raised/overlay/control = `background.@`, layer.base = `background.weak`, in both schemes and both brands).

## Consequences
- Page and card colour change in one place per scheme (`color-scheme.<scheme>.json` layer rebinds) without moving the fill ladder.
- The contrast axis now moves surfaces, as designed.
- A new component's surface reads a layer; reading `background` for a surface is the old shape.
