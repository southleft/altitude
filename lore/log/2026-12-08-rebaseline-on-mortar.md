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
- 2026-12-09: phase 4 done (state attributes), except checkbox and radio selected/disabled (owner call below):
  - **Reflected** on the element each recipe styles, beside the existing classes and ARIA (unchanged): `data-invalid`, `data-disabled`, `data-readonly` on al-input's field (input, textarea, the three range number fields) and input-stepper's `__body`; `data-checked`, `data-indeterminate`, `data-invalid`, `data-disabled` on the checkbox and radio box; `data-selected` on a menu item's inner link or button (set by `<al-menu-item>`, class kept for focus-trap) and on the active time; `data-highlighted` on the active command-palette option; `data-disabled` on al-link. al-button's inner button is NOT given `data-disabled`: native `:disabled` carries it, and the attribute would also turn off its selected-hover while disabled.
  - **Standard selectors** changed where no wearer used them: hover is not while pressed, disabled, read-only or selected (`:active` and `[data-selected]` added), selected-hover is not while pressed or disabled, and `selected` lists `[data-selected]` first (a Tier 4 hook takes the first arm's name on a tie). `$states` takes `true` for "the standard selector, at this position", so an order costs no selector string.
  - **What `$states` still holds, and why:** al-input: hover and focus guards (`:active` counts as focus), invalid last (it must beat focus and disabled), and invalid's hover arm (hover is (0,3,0) and would beat `[data-invalid]`; a read-only field keeps the hover edge as before). input-stepper: its hover guard (`:not(:focus-within, [data-invalid], [data-disabled])`). button and link: `disabled: null` (they dim themselves). command-palette: `hover: null` (the pointer moves the highlight). time-selector-list: `selected-hover: null` (an active time keeps its fill). A `null` for a state the element never has stays where a map exists anyway, so no inert rule or Tier 4 hook is emitted. The `$states` maps could not go entirely: al-input and input-stepper want opposite orders (al-input: invalid beats focus and disabled; stepper: focus beats invalid, disabled beats invalid). **Owner call:** pick one order, and both can drop it.
  - **Tier 4 names held:** the hook emitter reads the state attributes on the subject (`ATTRIBUTE_STATES`: `data-invalid`/`aria-invalid` are `error`, as `.al-is-error` was), and two `states` overrides keep `active` for command-palette (highlighted) and time-selector-list (selected). All 1280 hook names are unchanged and `.altitude/component-tokens.json` is byte-identical.
  - **Owner call, not done:** checkbox and radio keep selected and disabled (and the indicator's disabled) on the native input's selectors (`:checked + &`). Those selectors named no state, so moving them renames public hooks: `--al-component-{checkbox-custom-check,radio-custom-radio}-opacity` becomes `…-opacity-disabled`, the checked fill splits out of `…-border-color`/`…-background` as `…-checked`, and `…-before-background-disabled` appears. Their invalid state did move. Moving the indicator also needs the state written on the pseudo-element's originating element (`selector.unify(&, '[data-disabled]')` gives `.x[data-disabled]::before`; tried and measured equal, removed until it has a caller).
  - **Proof:** all 76 component stylesheets compiled at HEAD and after; 10 changed. In Chromium, each wearer's state combinations under forced `:hover`/`:active`/`:focus`/`:focus-visible`/`:focus-within`, with every watched declaration's value replaced by a marker keyed on its text: 968 cases, 0 differ (the element and its `::before`/`::placeholder`: background, border colour and style, colour, opacity, box-shadow). Script: scratchpad, not committed. Gates: test:component-tokens (650 stories zero change, 928 resting hooks proven, 242 state hooks static, dead names 0; its first run caught a hook name written in a checkbox.scss comment), check:recipe-mixins, check:component-tokens (1280, current), check:token-equivalence (drift 0), check:dtcg, check:resolver, check:token-tiers, test:recipes, the docs tests (15), vitest on the 20 touched component files (251) and `pnpm verify` (47 of 48; lint fails only on the stale `.claude/worktrees/agent-a9bf0edd5c1fb28ef` checkout, 0 errors outside it).
- 2026-12-09: **owner decided the two phase 4 calls.**
  - **Checkbox and radio stay styled on native states** (`:checked + &`, `:disabled`): no `data-*` move, no hook renames. No code change.
  - **One state order for form controls**, as the recipe model's rule rather than per component: `STATE_ORDER` in `styles/recipe-model.mjs`, rest < hover < focus < invalid < readonly < disabled (highlighted, selected and selected-hover sit between hover and focus; placeholder last). `$states` no longer orders; `al-input` dropped `disabled: true` and keeps its hover/focus guards and invalid's hover arm (its hover outranks `[data-invalid]`). Every other recipe's order already matched.
  - **Measured** with phase 4's Chromium matrix (968 cases): 124 differ, all `border-color`, all on purpose. `al-input`'s fields (input, textarea, the three range number fields), invalid + disabled in any pseudo-state: danger edge → the disabled edge (112). input-stepper, invalid + focus-within: focus edge → danger edge (4); disabled + focus-within: focus edge → disabled edge (8). The stepper's focus ring (box-shadow) is unchanged. Tier 4 hook names unchanged (check:component-tokens current).
- 2026-12-09: **phase 5 done** (5a 0248a842, 5b 451a92f0, 5c 2eef5545, 5d 9612660f, 5e in the Foundations commit; the owner-order commit 9a5b4b4a sits between 5a and 5b).
  - **5a** `semantic.border.radius.indicator` had two `$type`s (number in default/pill, dimension in sharp). `mode-parity` now holds a path to one `$type` across a group's modes (Mortar's rule). Sharp aliases `primitive.border.radius.square` (number, 0%); the text is `0%` where it was `0px`, same used value, allowlisted.
  - **5b** Mortar's families in Mortar's Tier 2 paths on Altitude's value-keyed primitives: backdrop blur, gradient (angle, position, and the type/shape/extent keywords as vendor `string`), transform (scale/translate/rotate/skew, negative keys `neg-N`), shadow geometry `semantic.effect.shadow.<box|text>.<drop|inner>.<rung>.*`. The box-shadow composites now read their geometry (same CSS); added `box-shadow.none` and `box-shadow.inset.{none,sm,@,md}` (the build now writes `inset`). The tier validator's name-collision missed `translate.-2`/`translate.2` (the build drops the minus); it no longer does.
  - **5c** The appearance axis (`tier-03-recipe/appearance/`, seven modes) and the surface recipe; canvas; Mortar's eight motion recipes. Non-default appearance modes are declared on `[data-al-appearance]` with island re-declaration (decision/recipe-axis-modes-declare-slots); the default mode is the recipe. Resolver modifier, check:resolver compares each declared slot with its own declaration.
  - **5d** check:token-tiers figma-collection; grammar lists all eleven collections; the sync plan's `targetLayout` and each variable's `targetCollection`. Nothing written to a live file.
  - **5e** Foundations: the Appearance collection with one column per mode (live under `data-al-appearance`), new example kinds (backdrop blur, angle, scale, translate, skew, position, gradient keyword), `neg-N` rungs in value order. Screenshots checked at 1440.
  - **Gates at the end:** check:token-equivalence drift 0 (one allowlisted text change, 5a), check:dtcg, check:resolver (0 mismatches, 90 inputs per project), check:token-tiers (all 12 checks 0), check:recipe-mixins (208 slots, 8 files), check:component-tokens (1280, current), test:component-tokens PASS, test:recipes, docs tests 15/15, lint 0 errors, verify 48/48.
  - **Skipped, owner calls:**
    - `primitive.scale.*` levers. Making them work wraps every ladder in `calc(… * var(--al-primitive-scale-…))`, which changes the emitted text of most existing names (equivalence drift everywhere, no visual change). Adding them without wiring them would be inert.
    - Recipe collection name: Mortar and the files say `Tier 3 | Recipe`; the brief and the old grammar said `Recipes`. Kept Mortar's.
    - Text-shadow composites: CSS `text-shadow` takes no spread or inset, so only the geometry exists.
    - Southleft rebinds box-shadow COMPOSITES (transparent, two-layer), not geometry; moving it needs layered geometry rungs (`drop.<rung>.1/.2`).
    - Mortar's typography styles Altitude lacks (`code.md`, `code.sm`, `heading.xs`, `kicker.md`; `kicker.sm` ≈ `overline.sm`): naming and values are the owner's. Mortar's choreography tier not started.
    - The new effect styles (`box-shadow.none`, `.inset.*`) carry a synthetic `renameFrom` (`box-shadow/inset.@`) in the sync plan: harmless (a rename happens only if the name exists live) but worth cleaning before #113.
  - **Candidates to wear the new recipes (each changes how something looks):** `al-card` → `al-recipe-surface` (surface mode is close: raised fill, edge, but weaker border and the card inset where the card has none); the docs/app page root → `al-recipe-canvas` (layer.base); dialog, drawer, popover, toast, tooltip → `motion-enter`/`motion-exit` (with `data-starting-style`/`data-ending-style`, which no component sets yet); `al-button` → `motion-press`, interactive cards → `motion-lift`; accordion panel → `motion-collapse`; toggle thumb → `motion-slide`.

