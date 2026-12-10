---
title: Component literals snap to tokens
status: draft
summary: Component styles hold no hard-coded design values: each snaps to the nearest token (owner); new tokens only where nothing is close; check:design-literals ratchets.
aliases: [hard-coded values, design literals, no literals]
supersedes: []
depends_on: [decision/primitives-are-private]
related: [decision/recipe-mixins-are-named-for-the-recipe, component/token-architecture-tooling]
code: [scripts/check-design-literals.mjs, .altitude/baselines/design-literals.json, libs/al-web-components/components]
verified: 2026-12-10T14:30
---

# Component literals snap to tokens

## Context
After the components moved onto semantic tokens and recipes, 147 literal lengths, durations and type values were still in base component SCSS and 46 in the Southleft brand layer: component geometry (calendar 360px, popover 432px, checkbox 18px, stepper 92px), motion (spinner 0.8s, skeleton 1.25s, range 450ms) and the 3px focus halo. A brand, density or text size cannot move a literal. The owner asked (2026-12-10) for none anywhere.

## Decision
**Chose** (Kelsey, 2026-12-10): snap each to the nearest existing token, measured story by story; add a token only where nothing is close.
- An exact match, or a relation between tokens, comes first and moves nothing: progress rings are the icon sizes, the stepper offset is `size-icon-xl + space-md`, the tab-arrow inset is `size-height + border-width-md`, the toast's close-button reserve is `space-2xs + size-height`.
- Two tokens were added where the gap was too wide: `semantic.size.max-width.3xs` (160px; the ladder jumped from 240px to icon sizes) and `semantic.animation.duration.loop` (800ms; a looping indicator cannot read a motion-axis duration, because reduced motion's 0s would freeze it on its first frame).
- A value that is not a design step carries `literal-ok: <reason>` on its line: the visually-hidden 1px, the rem basis, the text-reveal's em descender room.
- `check:design-literals` (CI) fails on any new literal and on a stale baseline, so the count only goes down.

## Alternatives rejected
- A token per component dimension: about 25 to 30 new semantic tokens, most read by one component. That is component tokens in the semantic tier.
- Keeping the literals behind the gate: the system still could not move them.

## Consequences
- Measured visible changes in the base library (2026-12-10, against HEAD at e2a36af4):
  - checkbox and radio boxes 18→20px;
  - popover max-width 432→600px;
  - empty-state measure 512→600px;
  - calendar min-width 360→320px;
  - time list 281→320px tall, its items' min 88→80px and its max 100.8→96px;
  - toggle 22→24px tall;
  - field focus halo 3→2px;
  - list-item flyout min 180→160px and pagination label basis 180→160px;
  - stepper labels wrap less (136→160px max);
  - constrained layout gutters cap at 64px (was 60);
  - range arrow 10→12px and its bubble min 30→32px;
  - progress XL stroke 4.8→4px;
  - spinner, skeleton and range timings now come from tokens (range 450→400ms; skeleton 1.25→1.2s).
- The space and control-height tokens follow density, so a dimension snapped to one now moves with the density axis, as the space ladder does.
- The Southleft brand layer's 56 are still in the baseline: its type waits on the owner, and its layout snaps follow.
