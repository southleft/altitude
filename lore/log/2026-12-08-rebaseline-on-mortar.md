---
title: Rebaseline the token tree on Mortar
---

Grounding: decision/tokens-mirror-mortar, feature/token-architecture-v3, concept/recipe, decision/brands-restate-tier-1, decision/axes-are-data-attributes, decision/recipe-slots-are-never-declared, decision/extend-token-pipeline (superseded by the first). No canon docs are involved; every one of these is a draft.

Reference trees (read-only): Mortar is at `~/Sites/Mortar/design-system/src/tokens`, OSDS at `~/Sites/Figma/src/tokens`.

## Audit summary (2026-12-08)

**Same in all three:**
- the `@` default member and the weaker…stronger ladder
- `data-<prefix>-<axis>` attributes
- the Tier 4 grammar `<component>[-<part>]-<property>[-<state>]`
- a generated DTCG 2025.10 resolver
- Style Dictionary v5

**Different in Altitude:**

| Area | Mortar | Altitude today |
|---|---|---|
| Axis files | `tier-02-semantic/<axis>/<axis>.<mode>.json` | `tier-02-semantic/axis/<axis>/<mode>.json` |
| Scheme files | `color-scheme/color-scheme.<scheme>.json` | `color-scheme/<scheme>.json` |
| Themes | `tier-01-primitive/theme/theme.<id>.json` | `tier-01-primitive/brand/<id>.json`, and Altitude's look has no file |
| Axes | color-scheme light/dark/accent (+ generated invert), contrast, density, shape (+soft), text-size, motion default/expressive/reduced, appearance (Tier 3) | no text-size, no appearance, no accent or invert, motion "full" |
| Tier 2 colour | `layer.*`, intent `{weaker,weak,@}`, `content.on.<role>.{@,weak,weaker}`, `border.<role>.weak`, `interaction.*.weak`, 5-rung transparent | none of these |
| Tier 2 other | space to 8xl + grid/card, radius control/surface/card/image/header/section, named height ladder, transform family, scale levers | space to 4xl, no transform, no levers |
| Recipes | canvas, focus-ring(-inset,-within), form-control(-multiline,-selection,-checkbox,-radio), surface-overlay, surface-overlay-panel(-item), surface × 7 appearances, motion × 8, typography × 15 styles | focus-ring, form-control (18 mixins), overlay, dropdown-panel (7 mixins), typography |
| Wearing a recipe | one class per recipe, states nested and keyed on `[data-*]` | one mixin per state; the component writes the selectors |
| Figma metadata | `com.figma.collection` + `modeName` on every file | Color Scheme only |

## Plan

Each phase ends green on `check:token-equivalence`, `check:dtcg`, `check:resolver`, `check:token-tiers` and the docs tests, unless the phase changes values on purpose.

1. **Layout (zero visual change).**
   - Move the axis files to `<axis>/<axis>.<mode>.json` and the scheme files to `color-scheme.<scheme>.json`.
   - Move `brand/southleft.json` to `theme/theme.southleft.json`, and add `theme.default.json` (Altitude's look, the default theme).
   - Rename motion `full` to `default`.
   - Add `com.figma.collection` and `com.figma.modeName` to every file.
   - Teach every reader through one layout module rather than many path literals.
   - Touches: component/token-architecture-tooling, component/example-and-site-apps (docs readers), and libs/altitude-mcp.
2. **Tier 2 vocabulary (additive).** Add Mortar's missing paths with Altitude values: layer, intent rungs, on-rungs, border weak, interaction weak, transparent ladder, space to 8xl with grid/card, radius roles, the named height ladder, transform. Add the text-size axis and the accent scheme, plus invert as a generated mode. Existing names keep resolving.
3. **Recipes on Mortar's set.**
   - Rename and reshape: overlay → surface-overlay, dropdown-panel → surface-overlay-panel (+item), form-control into Mortar's `form.control` and `selection` slots; add canvas, motion and focus-ring-within; typography styles become Mortar's 15.
   - The generator emits one Sass mixin per recipe with its states nested, keyed on standard state attributes. The old per-state mixins stay as aliases until the wearers move.
4. **Component state attributes.** Every recipe wearer reflects `data-disabled`, `data-invalid`, `data-checked`, `data-indeterminate`, `data-highlighted`, `data-readonly` and `data-selected` on the element the recipe styles. Each one then switches to a single include, and the per-state mixins go.
5. **Appearance axis and surface recipe, Figma collections (#113), and Foundations showing the same collections.**
6. **Decide on the build (owner).** Swap to Mortar's `token-build.js`, or keep the Style Dictionary config. Compare the two outputs side by side first.

## Progress
- 2026-12-08: audit done; decision recorded; phase 1 started.
- 2026-12-08: phase 1 done:
  - Axis files are at `<axis>/<axis>.<mode>.json` and scheme files at `color-scheme.<scheme>.json`. `brand/southleft.json` is now `theme/theme.southleft.json`, and `theme.default.json` was added (Altitude's look; it records `org.altitude.theme.settings`). `effect.json` became `effects.json` in tiers 1 and 2.
  - Every file carries Mortar's `com.figma.collection` and `com.figma.modeName`.
  - All readers take paths from `styles/token-layout.mjs`: the build, the resolver, brand-model, the MCP, the CLI validator, the tier validator, figma drift, token-map, token-variables, ds-projects and the docs `token-tiers.mjs`.
  - Gates: equivalence (drift 0), dtcg, resolver, tiers, metadata and pipeline pass, and `pnpm verify` passes. The variable-sync plan and trap index were regenerated (only paths and lines changed).
  - Changed from the plan: motion `full` keeps its name for now. Unlike Mortar's `default`, it also survives prefers-reduced-motion, so the rename is a behaviour decision for phase 2. Recipe file renames (focus-ring → focus, form-control → forms, …) move with phase 3, because their content changes there too.
