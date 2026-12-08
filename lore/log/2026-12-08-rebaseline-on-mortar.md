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
- 2026-12-08: phase 2 done, in five commits: 2a colour 6f9203fc, 2b non-colour 0cf97b7b, 2c text-size f4bd4ed8, 2d motion b933f7c4, 2e deprecations 8d27b2bd.
  - **Rule for shared names:** a name Mortar and Altitude share keeps Altitude's value. Mortar's `space.md` (16) sits below `@` (24) where Altitude's `md` (20) sits above `@` (16), so retuning shared names would have moved every component. Only missing names were added, with Altitude values.
  - **Layers and shadow casts** alias the Altitude token of the same role (page = `background.weak`; card, control and overlay = `background.@`). The contrast mode files slide the layers with their rung.
  - **Build rule:** a semantic colour aliasing another semantic colour is written as its target's text, never `var(target)`. A `var()` chain declared on `:root` does not flip inside a nested `data-al-mode`; check:resolver caught this.
  - **Text-size axis:** it restates both ladders AND every type role, because Altitude's roles alias primitives and components read the roles.
  - **Motion (owner to review):** `default` replaces `full`, and the OS reduce-motion setting wins over every mode, as in Mortar. `full` is a deprecated alias that no longer overrides the OS.
  - **Not adopted:**
    - `border.style.none`: DTCG strokeStyle has no 'none'.
    - Mortar's shadow geometry, gradient, background blur and transform families, and the `scale.*` levers: they need new primitive families. They move to phase 5 with the appearance axis.
  - **Gates found real defects along the way:** the resolver combinatorics (now colour × each other axis), negative tracking keys colliding (now neg-N), new breakpoints never reaching Sass, and the Motion page readout running one click behind.
- 2026-12-08: phase 3 done (recipes):
  - **Files:** focus, forms, surface-overlay and surface-overlay-panel, in Mortar's paths. Every slot kept its uuid. Slot CSS names mostly survive (dots become hyphens). The renamed ones record `formerly`, which the mixin still reads.
  - **Mixins:** one per unit, with the unit's states nested and keyed on a `$states` map, else the standard `[data-*]` selectors. States are written in the wearer's order, because `al-input` needs invalid last and input-stepper needs focus last. Variants (`extends`) wear their base, so checkbox, rounded overlay and inset focus are one include each.
  - **Wearers:** 10 stylesheets moved to one include per element.
  - **Proof:** all 75 component stylesheets compiled at HEAD and after, with identical declarations once slot chains are reduced to their defaults. The only cascade flips are between selectors of different specificity, or between different elements. Vitest recipe tests that assign OLD slot names still pass, which proves the compatibility.
  - **One model:** the recipe model moved to `styles/recipe-model.mjs`, so the generator, contracts, docs and MCP share it (the MCP ships without scripts/).
  - **Next:** phase 4, so the `$states` maps can mostly go.
