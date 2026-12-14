# Token architecture (v3 target)

> **Status (2026-12-04): built, not yet released.** All four tiers are on v3
> (see [`TOKENS.md`](./TOKENS.md) for each step); the v2 names stay as
> generated aliases until the release (#111) and the Figma rename is #113. This file is the specification the migration
> works toward (GitHub milestone "Token architecture v3", epic #112). The lists
> live in [`token-grammar.json`](./token-grammar.json), which the validator
> reads; this file explains them and does not restate them.

Altitude's tokens move to the four-tier model Southleft uses on Mortar, Figma
and Workiva. Where those projects differ, Altitude follows Workiva's
`unify-tokens-next` spelling, with one exception: every default, sized or
colour, is the unnamed `@` member, as in Mortar and Figma. `@` is dropped from
the emitted name: `semantic.space.@` is `--al-semantic-space`,
`semantic.color.background.primary.@` is `--al-semantic-color-background-primary`.

## The four tiers

| Tier | Root | Emitted as | Public | May reference | Holds |
|---|---|---|---|---|---|
| 1 Primitive | `primitive.*` | `--al-primitive-*` | emitted, never read | nothing | raw values in complete ramps |
| 2 Semantic | `semantic.*` | `--al-semantic-*` | yes | tier 1 | roles |
| 3 Recipe | `recipe.*` | `--al-recipe-*` | assign only | tier 2 | role sets several components wear |
| 4 Component | generated | `--al-component-*` | yes | falls back to 3 or 2 | escape hatches |

To place a new value, walk down and stop at the first tier that fits:

1. Is the raw value missing from a ramp? Add the **primitive**, in ramp order.
2. Does the value have a role (a surface, an ink, a gap)? Add or reuse a
   **semantic** token.
3. Do two or more components assemble the same roles? That is a **recipe** slot.
4. Does one component need to be overridden? Nothing to author: the build
   already generated its **component token**.

## Tier 1: primitives

- **Emitted, never read** (decided 2026-12-03, Mortar's model). Primitives
  are emitted as `--al-primitive-*` and every semantic token is a `var()` chain
  to one, so the runtime theme engine re-themes a page by writing primitives.
  No component or app CSS may read a primitive; the tier lint enforces that.
  Nested schemes stay correct because each scheme aliases its own neutral ramp,
  so the alias text differs per scheme and every mode block restates it.
- **The key is the value** for dimension ramps: `primitive.space.16` is 16px,
  `primitive.animation.duration.200` is 200ms. If a key and its value disagree,
  that is a defect. Colour ramps are keyed by step.
- **No gaps.** Each ramp has a required rung set in `token-grammar.json`
  (`primitive.ramps`). A missing rung, a non-monotonic value, or a brand that
  restates half a ramp fails `check:token-tiers`.
- **One neutral ramp per colour scheme.** The light scheme's semantic tokens
  alias `primitive.color.neutral.light`, the dark scheme's alias
  `primitive.color.neutral.dark`, as in Mortar. Both run lightest (`0`) to
  darkest (`1000`), so the dark surfaces sit at the dark end of the dark ramp.
  A brand retunes either scheme's neutrals without touching the other. (v2 has
  one `color.neutral` ramp that both schemes read; the v2 `neutral-light` /
  `neutral-dark` ramps are a legacy pair nothing renders, so their names are
  kept and their values re-seeded from what each scheme renders today.)
- **No alpha primitives, no tertiary ramp, no composites.** See
  `primitive.forbidden` for the reasons.

## Tier 2: semantic

Semantic tokens are the public variable API.

### Colour

`semantic.color.<property>[.<role>].<variant>`

- **Property** says what is painted: `background`, `content`, `border`,
  `shadow`, `transparent`, `interaction`, `data-viz`.
- **Role** is optional. Without one, the token is on the neutral ladder:
  `semantic.color.background.@` (`--al-semantic-color-background`) is the
  card surface,
  `semantic.color.content.weak` is secondary text. With one, it is a hue role
  spelled exactly as components spell the variant: `danger`, not `error`
  (`error` is a field state).
- **Variant** is emphasis: `weakest · weaker · weak · @ · strong · stronger ·
  strongest`. `@` is the middle rung.
- **Ink on a fill** is a named pairing: `semantic.color.content.on.<role>.@`
  is the text or icon colour on `semantic.color.background.<role>.@`.
- **Hover and pressed are overlay films**
  (`semantic.color.interaction.{hover,pressed}.{@,weak}`: `@` darkens, `weak`
  lightens, as in Mortar),
  laid over whatever fill is underneath. The emphasis ladder never expresses a
  state. In the v2 tokens 9 of 96 adjacent emphasis pairs in dark and 12 of 96
  in light shared a value, so those hovers were invisible; a film is relative
  to the fill and survives a brand retune.
- **No inverse tokens.** An inverted region applies the opposite colour scheme
  (the relative `invert` scheme).
- **Each scheme reads its own neutral ramp.** Light-scheme tokens alias
  `primitive.color.neutral.light.*`; dark-scheme tokens alias
  `primitive.color.neutral.dark.*` and read its dark end (Mortar: dark
  `background.weaker` is `neutral.dark.1000`, `background.@` is
  `neutral.dark.900`).
- **A semantic colour aliases a primitive directly, per scheme.** The bundle's
  mode blocks restate only declarations whose text differs between modes, so a
  token that aliases another semantic token does not flip inside a nested
  `data-al-color-scheme` subtree (measured; see `TOKENS.md`).

### Translucent colours

A DTCG 2025.10 composed colour (Format §7.3), as Mortar authors it: the
`components` are a property-level `$ref` to one solid colour token, the
`alpha` is a literal 0-1. A stock 2025.10 resolver computes the translucent
value itself, scheme overrides of the base included.

```json
"hover": {
  "$type": "color",
  "$value": {
    "colorSpace": "srgb",
    "components": { "$ref": "#/primitive/color/neutral/light/1000/$value/components" },
    "alpha": 0.08
  }
}
```

The build emits the alpha-applied colour; Figma receives an alias with
opacity, derived at the sync boundary (until 2026-12-07 the source carried
Workiva's `com.figma.expression` COMPOSE_COLOR extension instead).
Backdrops, shadow colours and the interaction films all use this. There is no
ramp of pre-mixed alpha colours.

### Everything else

Sized ladders use t-shirt names around an unnamed default member `@`:
`3xs 2xs xs sm @ md lg xl 2xl 3xl …`. `semantic.space.@` emits
`--al-semantic-space`. Doubled letters (`xxs`, `xxl`) and `super` are not
allowed. Groups, their named members and the axis that owns each are in
`token-grammar.json` (`semantic.groups`).

### Size names do not move

Because `@` stays the default, every rung keeps its v2 name and value. What
changes is the prefix, the family a few ladders now sit under, and the
doubled-letter spelling:

| v2 | v3 | Same value |
|---|---|---|
| `--al-theme-space`, `-sm`, `-md`, `-lg`, `-xl`, `-xs` | `--al-semantic-space`, `-sm`, `-md`, `-lg`, `-xl`, `-xs` | yes |
| `--al-theme-space-xxxs` / `-xxs` / `-xxl` / `-xxxl` | `--al-semantic-space-3xs` / `-2xs` / `-2xl` / `-3xl` | yes |
| `--al-theme-space-super` | `--al-semantic-space-4xl` | yes |
| `--al-theme-icon[-<rung>]` | `--al-semantic-size-icon[-<rung>]` (`xxl` → `2xl`, `xxxl` → `3xl`) | yes |
| `--al-theme-size-control[-sm\|-lg]` | `--al-semantic-size-height[-sm\|-lg]` | yes |
| `--al-theme-layout-max-width[-<rung>]` | `--al-semantic-size-max-width[-<rung>]` (`xxl` → `2xl`) | yes |
| `--al-theme-layout-height-<name>` | `--al-semantic-size-height-<name>` | yes |
| `--al-theme-border-radius[-<rung>]`, `-role-<role>` | `--al-semantic-border-radius[-<rung>]`, `-<role>` | yes |
| `--al-theme-border-width[-md\|-lg]` | `--al-semantic-border-width[-md\|-lg]` | yes |
| `--al-theme-box-shadow[-<rung>]` | `--al-semantic-effect-box-shadow[-<rung>]` | yes |
| `--al-breakpoint-xxl` (Sass) | `@custom-media --al-breakpoint-2xl` | yes |

The rename map holds every individual name; this table is the pattern.

**Colour emphasis does move**, because its rungs were renamed, not respelled:

| v2 | v3 |
|---|---|
| `--al-theme-color-<property>-<hue>-default` | `--al-semantic-color-<property>-<hue>` |
| `…-<hue>-faint` / `-weak` / `-strong` / `-bold` | `…-<hue>-weaker` / `-weak` / `-strong` / `-stronger` |
| `--al-theme-color-<property>-neutral-<emphasis>` | `--al-semantic-color-<property>[-<emphasis>]` (the neutral ladder has no role) |
| `--al-theme-color-content-<hue>-weak` (ink on a filled hue) | `--al-semantic-color-content-on-<hue>` |
| `--al-theme-color-<property>-disabled-default` | `--al-semantic-color-<property>-disabled` |

### Modes

Colour scheme, density, contrast, motion and shape are axes. Each mode is one
file, and every mode file of an axis carries identical paths.

## Tier 3: recipes

A recipe names the semantic roles several components wear together:
`focus-ring`, `form-control` (with `selection`), `overlay`, `dropdown-panel`,
`typography`.

- Every slot is a single alias to one tier-2 token.
- **Assignable, never readable, never declared.** A page sets
  `--al-recipe-form-control-border-radius` on `:root` or a subtree and every
  wearer follows. Component source wears a recipe through a generated SCSS
  mixin (`@include al-recipe-form-control;`) and never writes
  `var(--al-recipe-…)` itself. No stylesheet declares a slot: the mixin reads
  `var(--al-recipe-<slot>, var(--al-semantic-…))`, so the default resolves at
  the wearer and follows a nested scheme. Details: [`RECIPES.md`](./RECIPES.md).
- Create one when two or more components hand-assemble the same roles, or when
  one change should move many components. One component's need is tier 4.

## Tier 4: component tokens

`--al-component-<component>[-<variant>][-<part>]-<property>[-<state>]`

Generated, never authored. Component SCSS is written against semantic tokens
and recipe mixins; the build wraps each hookable declaration:

```scss
// authored
background-color: var(--al-semantic-color-background-primary);
// built
background-color: var(--al-component-button-background, var(--al-semantic-color-background-primary));
```

No stylesheet defines a component token, so an unset one renders the authored
value exactly. A consumer sets one on `:root`, an ancestor or the element.
Brands and themes never set them. The hand-written `--al-<component>-*` hooks
of v2 sit inside the fallback chain through v3.

Built (TOK-20): names are derived from the BEM selector, the build step is a
shared PostCSS plugin, and `.altitude/component-tokens.json` lists every hook.
Rolled out to every component in TOK-21 (#108): 1,280 hooks. Full
model: [`COMPONENT-TOKENS.md`](./COMPONENT-TOKENS.md).

## Brands

A brand is a design system: `altitude`, `southleft`. A brand **restates tier-1
ramps**: Altitude's `primary` is blue, Southleft restates `primary` as red and
retunes `neutral`. Semantic aliases are shared, so every role follows.

- A brand-owned ramp is restated whole or not at all.
- A tier-2 rebind is the exception, for a role that needs a different rung in
  that brand (red and blue do not share lightness at the same step). It is
  colour-only, present in every scheme, and carries a reason.
- A brand's restated ramps land in its own `project/<id>.css`. One design
  system per page, as today.

## Figma

Variables are generated from these tokens, never the reverse.

- One collection per tier and axis (`token-grammar.json`, `figma.collections`);
  one token file is one collection mode.
- Tier 1 variables have empty scopes. Tier 4 is not created.
- A renamed token is a renamed variable with the same id, joined on the token's
  uuid, so bindings survive.

## Old names

[`token-rename-map.json`](./token-rename-map.json) maps every one of the 670
names the v2 build emits. It is generated
(`node libs/al-web-components/styles/scripts/migrate-v3/build-rename-map.mjs`, `--check` to gate drift) and a
name that no rule matches fails the generator.

| Status | Count | Meaning |
|---|---|---|
| `renamed` | 207 | public → public, same value; emitted beside its successor through v3 |
| `private` | 179 | a v2 primitive name; its successor is `--al-primitive-*`, which components may not read |
| `restructured` | 160 | typography shorthands; replaced by a recipe mixin |
| `removed` | 124 | alpha primitives, tertiary, inverse, unread composites; each with a reason |

No rename changes a value. The un-roled motion tokens keep their own names
(`semantic.animation.duration.@`, `.long`, `semantic.animation.easing.@`)
beside the role tokens rather than merging into them, which would have changed
their value under `motion="expressive"`.

## Enforcement in source (TOK-12)

`pnpm lint:styles` runs five tier rules (`scripts/stylelint/altitude-tiers.mjs`):

| Rule | Fails on |
|---|---|
| `altitude/primitive-ref` | a `var()` read of `--al-primitive-*` |
| `altitude/recipe-ref` | a `var()` read of `--al-recipe-*` outside the generated recipe mixins |
| `altitude/legacy-token` | a v2 name, read or written (components read v3 names, so writing a v2 name reaches nothing) |
| `altitude/unknown-component-hook` | a `--al-component-*` name, read or set, that no component generates |
| `altitude/legacy-typography` | a v2 typography shorthand; a warning until the typography recipe (#106) |

A disable must carry its reason (`-- <why>`). The one standing disable is the
Southleft site's fixed art palette (#115).

Successors chosen during the consumer migration, beyond the rename map:

- `semantic.z-index.*` roles keep every v2 value: `raised` (@ 100 … strongest
  400) for parts lifted inside a component; `dropdown` and `sticky` 400;
  `fixed`, `modal-backdrop`, `popover` and `toast` 500; `modal`, `tooltip` and
  `top` at the primitive top.
- `semantic.typography.{font-family,font-size,line-height,font-weight,letter-spacing}`
  atoms for single-property reads, and the type scale by role,
  `semantic.typography.{body,heading,display}.<size>.{font-family,font-size,line-height}`,
  which the typography recipe reads and a brand rebinds (#106). Type sizes emit
  rem, family primitives carry a generic fallback, and letter-spacing
  primitives emit a length (`0.01em`, `normal`), as the v2 presets did.
- `semantic.animation.duration.{short,cinematic}`,
  `easing.{entrance,exit,gentle,decelerate}` and `distance.{sm,md,lg}` are the
  `:root` fallbacks of the motion runtime. Distances now emit rem (`0.5rem`
  where v2 emitted `8px`): equal at a 16px root.
- Inverse: a solid contrast mark (the range thumb) takes `content.@` as its
  fill (owner decision), the opposite ink `content.on.secondary` (equal to the
  old inverse content everywhere).
- Table column headers wear `body.sm.semibold` (owner, 2026-12-14). They wore
  the `kicker` role (mono, uppercase, `letter-spacing.wider`) from 2026-12-03;
  that role was named `overline` until it took Mortar's name, `kicker`.
