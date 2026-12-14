---
title: Theme axes follow Mortar
status: draft
summary: Density shifts the whole space ladder and control heights; contrast is Mortar's surface window (weak/strong slide background weak·@·strong one rung).
supersedes: []
depends_on: [decision/neutral-ramp-per-colour-scheme]
related: [decision/token-conventions-follow-workiva, component/token-architecture-tooling]
code: [libs/al-web-components/styles/tokens/tier-02-semantic/density/, libs/al-web-components/styles/tokens/tier-02-semantic/contrast/, libs/al-web-components/styles/tokens/token-build.mjs, libs/al-web-components/components/theme/, scripts/verify-contrast-axis.mjs, .altitude/AXES.md]
verified: 2026-12-10T14:28
---

# Theme axes follow Mortar

## Context

The owner found density and contrast "not done right" against Mortar and Figma (2026-12-04). Altitude's density moved only `space.sm/md/lg`, so under `compact` `md` fell to the size of `xs`, and its modes were `compact | cozy | comfortable` with `comfortable` as the default. Its contrast was an accessibility mode, `normal | more` (disabled opacity to 1, borders to `currentColor`). Mortar and Figma both define density as the whole space ladder shifting one primitive step, and contrast as a surface window: `weak | strong` slide `background.{weak,@,strong}` one rung along each colour scheme's ladder, default taken from the scheme.

Altitude's light neutral ladder could not carry a window: page `light.100`, card white, strong `light.100` again, so it ran backwards and two rungs were identical.

## Decision

- Density is `default | compact | comfortable`. `compact` moves every `semantic.space.*` rung and `semantic.size.height.*` one primitive step down; `comfortable` moves the spacing one step up and keeps the heights (Mortar's choice).
- Contrast is `weak | default | strong`, matching Mortar exactly: the accessibility mode `more` is removed with no replacement.
- The neutral background ladder runs one way in each scheme, with a new `weaker` rung: light `weaker 0 · weak 50 (page) · @ 100 (card) · strong 200 · stronger 300`; dark gains `weaker = dark.1000`. Southleft's light `@` rebind now points at `light.100`.
- Contrast is a document axis: its rules go into every project bundle on `[data-al-contrast]` (mirrored by `<al-theme>`), after the mode blocks, aliasing scheme-resolved copies (`--al-scheme-color-background*`). The build fails if a bundle's ladder stops running one way. Since 2026-12-07 density, motion and shape are emitted the same way ([[decision/axes-are-data-attributes]]); only contrast needs the scheme copies.

## Alternatives rejected

- **Keep contrast as `:host([contrast])` rules.** The bundle's `[data-al-mode]` block on the same element is a document rule and beats `:host`, so the window would be inert on any host with a mode.
- **Keep `more` as a fourth contrast mode, or move it to `prefers-contrast`.** Offered; the owner chose to match Mortar exactly.
- **Keep white light cards by ordering the ladder by elevation.** Then `strong` makes cards greyer in light but lighter in dark: the schemes would move in opposite directions.

## Consequences

- Light pages change: near-white page, warm-grey cards. Consumers who need white read `background-weaker`.
- Under `contrast="strong"`, a surface can land on the default border colour, so hairlines drawn in it disappear. Mortar defers the same "border trio"; extending the window to borders is a follow-up.
- `token-equivalence-allowlist.json` declares the intended drift, including the removed `cozy`, `more` and `normal` contexts (`name: "(context)"`).

**Amended (2026-12-14):** surfaces now read the layer tokens, and light places them off the ladder's default rungs: page `@`, cards white (`weaker`), so light looks as it did before the reorder while the fill ladder stays one way. Contrast slides each scheme's own layers ([[decision/surfaces-read-layer-tokens]]).
