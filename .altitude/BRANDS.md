# Brand identities — reachability map and brand contract

> **Scope.** What a `brand` token set is allowed to override, which overrides
> actually reach a rendered component, and which ones are silently inert.
> Companion to [`TOKENS.md`](./TOKENS.md), which covers the pipeline itself.
>
> **v3 layout.** This file describes the v3 token tree
> ([`TOKEN-ARCHITECTURE.md`](./TOKEN-ARCHITECTURE.md)): a brand restates
> tier-1 ramps and makes sparse, reasoned tier-2 rebinds. Where a section
> quotes a v2 path or `--al-theme-*` name it is history, and this map applies:
>
> | v2 | v3 |
> |---|---|
> | `tier-2/brand/<b>/color-primitives.json` | `tier-01-primitive/theme/theme.<b>.json` (whole ramps) |
> | `tier-2/brand/<b>/mode/<m>/colors.json`, `colors.json` | `tier-01-primitive/theme/theme.<b>.json` (`semantic.color-scheme.<scheme>.*`) |
> | `tier-2/brand/<b>/borders.json`, `shadows.json` | `tier-01-primitive/theme/theme.<b>.json`, `effects.json` |
> | `tier-2/brand/<b>/typography-primitives.json` | `tier-01-primitive/theme/theme.<b>.json` (type role rebinds, §2) |
> | `theme.*` paths, `--al-theme-*` names | `semantic.*`, `--al-semantic-*` (v2 names still emitted beside them) |
>
> No v2 brand file remains (2026-12-07): Southleft's v2 `--al-typography-preset-*`
> names are synthesised from the recipe tier with everyone else's
> (`styles/tokens/scripts/compat-typography.mjs`) and follow its semantic typography rebinds.

A brand in Altitude is **the whole look**, not the accent hue. Since 2026-09-10
(#42) a brand is not an attribute: it is a design system's token set, built
into one stylesheet per system, `@southleft/al-web-components/project/<brand>.css`
(the default mode — dark — in full on `:root, [data-al-theme='<brand>']`, plus
`[data-al-color-scheme='light']` / `[data-al-color-scheme='dark']` deltas). It is emitted by
§ 4 "PER-PROJECT BUNDLES" of `libs/al-web-components/styles/tokens/token-build.mjs`
into `styles/dist/css/project/`, and the package serves it from
`dist/css/css/project/` (the `./project/*` export). A page renders a
brand by loading that stylesheet after `css/main.css`. `<al-theme>`'s attributes
`mode`, `density`, `contrast`, `motion` and `shape` own specific token slices
(see §5); the brand owns everything else.

---

## 1. The reachability map (R1)

A brand rebind only matters if something reads the token. Measured on
2026-12-04 by collecting every `--al-semantic-*` name read in
`libs/al-web-components/components/**/*.scss` and `styles/core/**/*.scss` (the
recipe and typography mixins live there) and comparing with the 280 semantic
names declared in `styles/dist/css/project/altitude.css`.

Reproduce with:

```bash
grep -rhoE '\-\-al-semantic-[a-z0-9-]+' libs/al-web-components/components libs/al-web-components/styles/core \
  --include='*.scss' | sort | uniq -c | sort -rn
```

### 1.1 Read by components — the live brand levers

The non-colour semantic tokens with the most component readers (counts are
`var()` occurrences in `components/`; the recipe mixins add more):

| Property | Readers | Brand lever? |
|---|---:|---|
| `--al-semantic-space-xs` / `-space` / `-space-2xs` | 113 / 89 / 69 | ✅ |
| `--al-semantic-border-width` / `-md` | 50 / 13 | ✅ |
| `--al-semantic-space-sm` / `-md` / `-lg` | 46 / 18 / 11 | ❌ **density-owned** (§4) |
| `--al-semantic-animation-easing` / `-duration` / `-long` | 46 / 34 / 12 | ❌ motion is an axis, not a brand trait (§9.1) |
| `--al-semantic-border-radius` | 41 | ✅ |
| `--al-semantic-border-radius-{surface,control,action,indicator}` | 33 / 16 / 5 / 5 | ⚠️ shape roles: undeclared by the base, set by the `shape` axis (§9.1 exception) |
| `--al-semantic-size-icon-lg` / `-icon` / `-icon-md` | 30 / 20 / 14 | ✅ |
| `--al-semantic-opacity-disabled` | 27 | ⚠️ the `contrast` axis restates it |
| `--al-semantic-space-3xs` | 20 | ✅ |
| `--al-semantic-border-radius-round` / `-pill` / `-lg` / `-xs` / `-md` | 10 / 7 / 7 / 5 / 4 | ✅ (`-round` is 50%: leave it) |
| `--al-semantic-effect-box-shadow-lg` | 7 | ✅ (the dropdown-panel recipe reads it too; the overlay recipe reads `-xl`) |
| `--al-semantic-typography-<role>-<size>-*` | through the typography recipe | ✅ (§2) |
| `--al-semantic-color-*` | many | ✅ (what brands mostly do) |

### 1.2 Declared but read by no component or core mixin

Rebinding these changes nothing a component renders (some feed the motion
runtime's script or the apps):

```
--al-semantic-animation-distance-{sm,md,lg}
--al-semantic-animation-duration-{short,cinematic}
--al-semantic-animation-easing-{entrance,exit,gentle,decelerate}
--al-semantic-border-style-{dashed,dotted}
--al-semantic-effect-box-shadow-{xs,sm}
--al-semantic-size-max-width-{xs,xl,prose}
--al-semantic-typography-font-family-{primary,secondary}
--al-semantic-typography-font-size-{2xs,md,lg,xl,2xl,3xl,4xl}
--al-semantic-typography-line-height[-<rung>] (all but -xs and -sm)
--al-semantic-z-index-{base,raised-stronger,top}
```

A brand changes type through the role scale (§2), not through these atoms.

### 1.3 Read but not declared — phantoms

`pnpm run gate:token-usage` (`--fail-on-phantom`) keeps token-level phantoms at
zero. The names a component reads that the base bundle does not declare are
the axis role tokens (`--al-semantic-border-radius-{action,control,surface,indicator}`,
`--al-semantic-animation-duration-{fast,base,slow}`,
`--al-semantic-animation-easing-{standard,emphasized}`): the `<al-theme>` axis
rules declare them, and every reader carries a fallback ([`AXES.md`](./AXES.md) §2.3).
The per-component hooks (`--al-component-*` and the v2 `--al-<component>-*`)
are undeclared by design, always read with a fallback. Not phantoms; not
brand levers.

(The 2026-07-28 v2 measurement this section replaced found seven phantoms,
among them `--al-theme-border-radius-xs` and `--al-theme-color-focus-ring`;
all were resolved before v3.)

---

## 2. Typography: type roles, rebound per brand

Components wear the typography recipe (`RECIPES.md`, #106):

```
components/button/button.scss         @include al-recipe-typography-body-md-bold;
styles/core/mixins/typography.scss    → al-recipe-typography-body-md + al-recipe-typography-body-md-bold
styles/core/mixins/_recipes.scss      → font-family / font-size / line-height from
                                        --al-semantic-typography-body-md-{font-family,font-size,line-height},
                                        font-weight and letter-spacing per weight variant
```

So a brand changes type by rebinding the **role scale**,
`semantic.typography.<role>.<size>.{font-family,font-size,line-height}`
(roles `body`, `heading`, `display`; sizes `xs` to `lg`), in
`tier-01-primitive/theme/theme.<brand>.json`. Each rebind is an ordinary
tier-2 rebind under the §6 rules: it names a path the base defines, aliases a
primitive and carries `$extensions["org.altitude.brand"].reason`. Rebind the
role scale, not the atoms: the recipe reads only the weight and letter-spacing
atoms, and the family, size and line-height atoms serve single-property reads
(§1.2 lists most of them as unread). That is usage guidance in the tokens'
`org.primer.llm` text, not a checked rule.

Southleft's rebinds (24 tokens):

| Role | Rebinds | Reason on file |
|---|---|---|
| `body.{xs,sm,md,lg}` | family → `primitive.typography.font-family.plex` (IBM Plex Sans); `xs` line-height 16, `md` line-height 20, `lg` size 24 | Plex for body copy; a larger, more editorial scale |
| `heading.sm` | family → plex, size 24 | Plex for small headings |
| `heading.{md,lg}` | family → `font-family.secondary` (Agrandir); 32/36, 48/52 | display face for large headings |
| `display.{sm,md,lg}` | family → secondary; 56/60, 72/72, 112/110 | display face |

The v2 route is gone. Until v3, components rendered the tier-1
`--al-typography-preset-*` shorthand, `--al-theme-typography-*` was emitted and
read by nothing, and the only working brand lever was a **tier-1-shaped
override** in `tier-2/brand/<brand>/typography-primitives.json` (Style
Dictionary resolves `source` over `include`). That file was deleted on
2026-12-07: the legacy preset names are now synthesised from the recipe tier,
so they follow the brand's semantic typography rebinds by construction. Do not create
one for a new brand.

Weight and tracking are per variant (`-medium`, `-semibold`, `-bold`), set by
the recipe from `semantic.typography.{font-weight,letter-spacing}.*`, and the
same in every brand today. Headings and display step down one size below the
`md` breakpoint by swapping the scale only, so the brand's role rebinds apply
on both sides of it.

---

## 3. Shadows recompute per brand

Each `semantic.effect.box-shadow.*` is composed from geometry primitives
(`primitive.effect.shadow.{offset-x,offset-y,blur,spread}`) and the colour
`semantic.color.shadow.@` through composed-colour alphas (DTCG 2025.10 §7.3). A brand re-tints every
shadow by rebinding that one colour per scheme (Southleft does), and reshapes
them by rebinding `semantic.effect.box-shadow.*` in `effect.json`.

---

## 4. Spacing: what a brand may touch

The whole `semantic.space.*` ladder and the control heights are owned by the
density axis (`tier-02-semantic/density/density.*.json`). A `[data-al-density=…]`
rule restates them on the element that carries it, so a brand rebind of any
of them is dead inside that region. Restate the tier-1 `primitive.space`
ramp instead (lore decision/brands-restate-tier-1): density moves along the
brand's own ramp.

**Rule: a brand set must not rebind `semantic.space.{sm,md,lg}`.**

---

## 5. Axis ownership summary

| Axis | Owns | Where |
|---|---|---|
| `mode` | every token whose value differs between light and dark (most of `semantic.color.*`) | the `[data-al-color-scheme]` blocks of `project/<brand>.css`, built from `tier-02-semantic/color-scheme/<mode>.json` and the brand's `color-scheme/<mode>.json`; `<al-theme>` mirrors `mode` onto itself as `data-al-color-scheme` |
| `density` | `semantic.space.{sm,md,lg}` | `tier-02-semantic/density/` |
| `contrast` | `semantic.color.border.@`, `semantic.opacity.disabled` | `tier-02-semantic/contrast/` |
| `motion` | `semantic.animation.{duration,easing,transition}.*` | `tier-02-semantic/motion/` |
| `shape` | `semantic.border.radius.{action,control,surface,indicator}` | `tier-02-semantic/shape/` |
| `brand` | its tier-1 ramps, plus its overlays (semantic rebinds) | `tier-01-primitive/theme/theme.<brand>.json` (one file per brand) |

`shape` and the `motion` role tokens are documented in full in
[`AXES.md`](./AXES.md) — that file, not this section, is the source of truth
for how they compose with `brand` (the "brand-as-recipe" rule).

---

## 6. The brand contract (R3)

A brand differs from Altitude by its **primitives**; the semantic aliases are
shared. `check:token-tiers` enforces every rule marked ✓
(`brand-completeness`, `brand-rebind`; `.altitude/token-grammar.json` § brand).

One override file per brand, as a Mortar theme and as the Figma collection
models it (2026-12-07): everything the brand changes sits in
`tier-01-primitive/theme/theme.<brand>.json`, read through `styles/tokens/scripts/model-brand.mjs`
(`brandParts()`). Where in the file says what a token is:

| In `tier-01-primitive/theme/theme.<brand>.json` | What | Tier |
|---|---|---|
| `primitive.*` | whole restated ramps from the brand-owned units: `color.brand.*`, `color.utility.*`, `color.neutral.{light,dark}`, plus any `brandOwned` ramp in the grammar | 1 |
| `semantic.color-scheme.<scheme>.*` | colour rebinds for one scheme (canonical path `semantic.*`) | 2 |
| `semantic.border.*`, `semantic.effect.*` | radius, border-width and shadow rebinds (value-keyed primitives cannot be restated, so shape differences are rebinds) | 2 |
| `semantic.typography.*` | type role rebinds, `semantic.typography.<role>.<size>.*` (§2) | 2 |

Rules:

1. ✓ **A ramp is restated whole or not at all**, so a brand cannot leave a gap.
2. ✓ **Only brand-owned units at tier 1.** A one-off brand value is a rebind.
3. ✓ **A rebind names a path the base defines** (a semantic, scheme or axis
   file) and aliases a primitive; never a literal.
4. ✓ **A rebind carries a reason**:
   `$extensions["org.altitude.brand"].reason`.
5. ✓ **No inert rebinds.** A path equal to the base in every scheme is deleted.
6. ✓ **Both scheme files carry the same paths** (mode-parity). A rebind needed
   in one scheme restates the base alias in the other, with the reason
   "Restates the base alias…".
7. ✓ **Never a recipe slot or a component token.**
8. **No `semantic.space.{sm,md,lg}`** (§4).
9. `altitude` is the **neutral reference**: it has no brand files. Do not give
   it character.
10. **Overriding the primary ramp changes the chart palette.** Categorical slot
    1 is the brand primary. If it shares a hue family with another slot, rebind
    that slot per scheme: Southleft's red primary moves slot 2 from orange to
    `primitive.color.data-viz.blue.{500,400}`. `pnpm run check:dataviz-palette`
    fails until the set is legible again.
11. **Measure contrast after changing a ramp.** A red primary does not have
    blue's lightness: `pnpm run check:palette-contrast` measures
    `background.primary` against `content.on.primary` per brand and scheme.

---


## 7. The two brands

Spec `2026-08-20-brand-pruning-and-storybook-de-bloat` cut northright, odyssey,
and the four single-mode showcase brands (meridian, voltage, solstice,
nocturne) down to the two the system actually ships: altitude (the DS's own
neutral reference) and southleft (the playground site's brand).

Re-measured 2026-12-04 from the emitted v3 bundles
(`styles/dist/css/project/<brand>.css`, the `:root` block, which is the dark
mode) — do not hand-edit these; read them back out of the build.

| | altitude | southleft |
|---|---|---|
| Archetype | general-purpose reference | high-contrast utilitarian |
| Primary ramp | blue | red (`tier-01-primitive/theme/theme.southleft.json` restates `brand.primary` and both neutral ramps) |
| Type family | Public Sans | **IBM Plex Sans** (body, small headings); **Agrandir** (large headings, display) |
| Body-md size / leading | 16 / 24 | 16 / **20** |
| Radius `@` / `lg` | 6 / 12 | **2 / 4**, pill actions |
| Border width `@` / `md` | 1 / 2 | 1 / **4** |
| Shadow `@` / `md` | `0 1px 2px` / `0 8px 24px` | **none** / stacked hard drops (`0 2px 2px`, `0 4px 4px`) |
| Shadow tint | near-black | **light neutral** (`neutral.<scheme>.200`) |
| Space `2xs` / `xs` / `@` | 4 / 8 / 16 | 4 / 8 / 16 |
| Non-colour axes varied | 0 (by design) | typography, radius, border width, shadow |

southleft varies four non-colour axes — one more than R5's floor of three. It
takes weight (border width + small radii + hard shadow) and keeps altitude's
spacing ladder, so the two brands read as genuinely different identities
rather than a recolour. The pair differs on 3 of the 5 marker properties
`check-brand-distinctiveness.js` measures (§8), exactly its floor: radius,
shadow and type differ, the two spacing markers do not.

Both brands ship a light and a dark mode (southleft's light "paper" mode was
added by spec `2026-08-20-southleft-example-app`).

Rendered side-by-side proof: [`visual-compare/brands.dark.png`](./visual-compare/brands.dark.png),
generated by `scripts/build-brand-compare.mjs` (see §8).

### Webfonts

`styles/main.scss` fetches **Public Sans** (the UI face) and **IBM Plex Mono**
(the metadata layer: table column headers, token names, timestamps). Nothing
else.

southleft's faces are not in the base bundle. Its `typography.json` rebinds
type roles to `primitive.typography.font-family.plex` (IBM Plex Sans) and
`.secondary` (Agrandir), so southleft consumers load those fonts themselves:
`apps/southleft/src/styles/fonts.css` does it for the site (files self-hosted
under `apps/southleft/public/fonts/`, `font-display: swap`), and
`apps/docs/src/styles/docs.scss` does the same so southleft previews resolve.
Southleft owns the Agrandir and IBM Plex licences for southleft.com; the
`altitude` brand loads no webfont beyond what `main.scss` fetches.

History: until 2026-08-30 the base face was IBM Plex Sans; a 2026-08-20 spec
first pointed southleft's display presets at Agrandir. Both decisions were
then expressed in the v2 `typography-primitives.json` (§2).

---

## 8. Verification

```bash
pnpm --filter @southleft/al-web-components build:tokens
pnpm test:brands        # token-level assertions
pnpm brands:compare     # rendered check + regenerates brands.dark.png
pnpm run check:token-tiers   # the brand contract (§6)
```

`check-brand-distinctiveness.js` enforces, for the built bundles:

- every pair of brands differs on non-colour properties, on at least 3 of the
  5 marker properties;
- every expressive brand varies at least 3 non-colour axes vs `altitude`;
- the radius `xs` rung is present in every bundle (R4);
- no v2 typography role override without a matching preset change (R7, the
  v2 inert-override smell test; on v3 it can only guard the legacy names);
- `altitude` is byte-identical to the base theme bundle for its mode (R12).

**It reads v2 names.** Its markers are `--al-theme-border-radius`,
`--al-theme-space-xs`, `--al-theme-space`, `--al-theme-box-shadow` and
`--al-typography-preset-body-md`, which the v3 build still emits with the same
values as their successors (`check:token-equivalence` proves the pairs equal),
so the measurement holds until the legacy names go in #111. Moving it to
`--al-semantic-*` names (and the typography marker to the role scale) belongs
with that removal.

`build-brand-compare.mjs` additionally fails if the two brands do not resolve
to two *distinct* computed `font` shorthands on the same rendered element —
a CSS-variable diff proves the token moved, only a computed style proves it
reached the component. (Measured 2026-07-28, pre-prune and pre-v3, on
`al-button`'s label inside the shadow root: altitude
`600 16px/24px "IBM Plex Sans", sans-serif`, southleft
`600 16px/20px ui-monospace, …` — both faces have changed since.)

### Resolved 2026-07-28 — the bundle baseline

This section used to say the baseline was stale, had to be recaptured **on
Linux**, and that a Windows build inflated dist files and rewrote 98 unrelated
files with CRLF churn. All three are fixed:

- `.gitattributes` pins the working tree to LF on every platform, so the build
  is byte-reproducible. A Windows capture is now byte-identical to a Linux one
  (verified against a real Linux build: same sha256, all 1022 files equal).
  `capture-bundle-baseline.js` refuses to write a snapshot from a CRLF tree.
- @southleft/al-react's `cp -r … 2>/dev/null || true` steps are now
  `libs/al-react/scripts/copy-dist-assets.mjs`, which fails loudly.
- The CEM and schema emitters normalize `\r` and stable-sort modules, so
  `pnpm --filter @southleft/al-web-components build` is a genuine no-op on a clean tree.

The baseline was recaptured on 2026-07-28 and includes the four `altitude`
bundles. Details: `.altitude/baselines/README.md`.

---

## 9. Adding a new brand — the quick start

> §6 says what a brand token set **may contain**. This section says what you
> **do**, in order, to make `@southleft/al-web-components/project/yourbrand.css`
> exist and to make the surfaces that list brands know about it. Re-traced
> against the v3 tree on 2026-12-04.
>
> **There is no scaffold.** No plop template, no `scripts/*` generator. The MCP
> tool `altitude_generate_theme` is *not* one — it runs an in-memory OKLCH
> solver (`.altitude/AI-THEME.md`) and writes no files, and its raw hex output
> violates rule 3 below anyway. Adding a brand is a hand edit in a handful of
> places.
>
> Precedent to copy: `git show 5575fac` added four brands; `git show 02a0900`
> removed six (both on the v2 layout; translate the paths with the map at the
> top of this file).

### 9.0 Before you start — read these three

1. **§1** — the reachability map. Several obvious rebinds change nothing.
2. **§6** — the contract's rules. Rules 1–7 are checked by
   `check:token-tiers`; rule 10 by `check:dataviz-palette`; rule 9
   (`altitude` stays neutral) by `test:brands`.
3. **[`AXES.md`](./AXES.md) §1-2** — a brand look is a *recipe* across axes, not
   one attribute flip, and there are **no per-brand shape/motion files**.

### 9.1 Author the token set

```
libs/al-web-components/styles/tokens/tier-01-primitive/theme/theme.<brand>.json
  primitive.color.*                    # whole restated brand-owned ramps (rule 1)
  semantic.color-scheme.light.color.*  # colour rebinds — the same paths in both schemes (rule 6)
  semantic.color-scheme.dark.color.*
  semantic.border.*                    # optional — radius / border-width rebinds
  semantic.effect.*                    # optional — shadow geometry rebinds
  semantic.typography.*                # optional — type role rebinds (§2)
```

#### 9.1.1 Restate the ramp, then rebind only what needs another rung

A brand recolours by **restating a tier-1 ramp whole** in
`tier-01-primitive/theme/theme.<brand>.json`: `color.brand.primary`,
`color.brand.secondary`, `color.utility.*` or `color.neutral.{light,dark}`
(the `brandOwned` ramps in `token-grammar.json`). Every semantic token that
aliases that ramp follows. A ramp is restated whole or not at all (rule 1), and
generated rungs are regenerated with `node libs/al-web-components/styles/scripts/gen-color-ramps.mjs`.

Then rebind, per scheme, only the roles that need a different rung in your
brand: a red primary does not have blue's lightness at the same step, so
Southleft keeps `background.primary.@` on rung 500 in both schemes. Each
rebind carries a reason (rule 4), and a path rebound in one scheme is restated
with the base alias in the other (rule 6).

There is no alpha ramp to keep in step any more. v2's `color.<family>.alpha.*`
were hard-coded hex literals that did not follow a restated ramp (Southleft's
orange primary kept a blue `border-primary-weak`); v3 has no alpha primitives,
and every translucent colour is a composed colour over a solid rung, so it
follows the ramp. Southleft's first attempt, a private `color.southleft.*`
namespace, is the other trap the ramp restatement avoids: a component styled
against the shared ramp resolved to the base colour under the brand.

DTCG shape (`$value`/`$type`), hand-authored — this tree *is* the source, there
is no other one to keep in sync. Copy
`tier-01-primitive/theme/theme.southleft.json` for the canonical form:

```json
{ "semantic": { "border": { "radius": { "@": {
  "$value": "{primitive.border.radius.2}",
  "$type": "dimension",
  "$extensions": {
    "org.altitude.token": { "cssType": "borderRadius" },
    "org.altitude.brand": { "reason": "Southleft shape: 2px and 4px radii on surfaces and controls, pill actions." }
  }
} } } } }
```

Note the two types. `$type` is the coarse DTCG one — `borderRadius`,
`borderWidth`, `spacing` and `sizing` all collapse into `dimension`. The
authored CSS surface lives in `$extensions["org.altitude.token"].cssType`, and
it is **not recoverable from `$type`**: omit it and the token gets no
`com.salesforce.styling.cssProperties` allow-list. See `.altitude/TOKENS.md`
§"The two types every token carries" and `scripts/lib/dtcg-token.mjs`.

The rest of the `$extensions` block (`org.primer.llm` usage,
`com.salesforce.styling`, `com.atlassian.token`, `com.adobe.id`) is written for
you by `pnpm run generate:token-metadata`; `pnpm run check:token-metadata` is
its drift gate. Run both after adding a brand file.

**No registration step for files.** `brandSources()` in
`token-build.mjs` reads every `tier-01-primitive/theme/theme.<brand>.json`,
splits it with `brandParts()` into its every-scheme part and one part per
`semantic.color-scheme.<scheme>`, and loads the every-scheme part plus that
scheme's part for each scheme build. The only build file that must name your brand is the
`brands` array (§9.3).

Every value is a `{…}` reference to a primitive (rule 3). If the primitive you
need does not exist, add it to its ramp in `tokens/tier-01-primitive/`
in ramp order (value-keyed ramps: the key is the value) — never rename or
re-value an existing rung.

**Do not create ANY of these files for `altitude`.** It is the base system,
the unbranded tree itself (`check:ds-projects` R9 expects no brand folder for
it): `tokens-altitude-{light,dark}.css` is
asserted byte-identical to the base bundles, so any brand file for it fails
`test:brands`. Giving altitude character is a re-scope, not a brand edit.
Overriding nothing is the only form of "mirror the base" that cannot drift:
in v2 a mode-agnostic altitude `colors.json` restating base values pinned the
dark on-primary ink into the light bundle (deleted 2026-08-30).

**No `motion` rebinds, no shape axis files — and no gate stops a motion
rebind.** `shape` and `motion` are brand-agnostic axis mode files
(`tier-02-semantic/<axis>/<axis>/`, [`AXES.md`](./AXES.md) §2), never per-brand
files. Writing `semantic.animation.*` into a brand set makes the axes multiply
instead of compose — 2 brands × 3 shapes × 3 motions — which is the exact
thing the six-independent-dials model exists to prevent.

This one is on you: **it is a review obligation, not a checked rule.**
`check:token-tiers` checks that a rebind is well-formed (it names a base path,
aliases a primitive, carries a reason), not which family it touches, and
`check-brand-distinctiveness.js` does not look at animation properties. A
brand that rebinds motion **builds and ships silently**. Today no brand file
names `semantic.animation.*`; keep it true.

#### The shape-role exception — and an open discrepancy

The rule above is **motion-only**. Shape's role tokens are a different case:
`tier-01-primitive/theme/theme.southleft.json` rebinds
`semantic.border.radius.surface` (4px) and `semantic.border.radius.action`
(999px), and they emit as real declarations in the `:root,
[data-al-theme='southleft']` block of `project/southleft.css`. So a brand
setting shape role radii is shipped, working precedent.

**But it contradicts a stated invariant, and someone should decide which one
is right.** `AXES.md` §2.1/§2.3 says the shape role tokens have no `:root`
default, so with no `shape` attribute the fallback wins and "`default` shape
is byte-identical in EVERY brand". That does not hold for southleft: with
`shape` unset its `action` role is *present*, so
`var(--al-semantic-border-radius-action, var(--al-semantic-border-radius))`
resolves to 999px rather than to southleft's own 2px radius.

Measured 2026-08-23 on v2 names (`--al-theme-border-radius-role-*`), computed
at an element inside each brand's `<al-theme>` on the built site (then
selected by the since-removed `brand` attribute; not re-measured under the
per-project bundles):

| brand | `shape` | `role-action` | `role-surface` | base radius |
|---|---|---|---|---|
| altitude | unset | *absent* | *absent* | 4px |
| altitude | `pill` | 999px | 999px | 4px |
| altitude | `sharp` | 0px | 0px | 4px |
| southleft | **unset** | **999px** | **4px** | **2px** |
| southleft | `pill` | 999px | 999px | 2px |
| southleft | `sharp` | 0px | 0px | 2px |

Read the `southleft / unset` row against `altitude / unset`: the role tokens
are meant to be absent there. Note that `shape="pill"` is a no-op on `action`
specifically (999px → 999px) but **not** wholly a no-op — `surface` still
moves 4px → 999px.

Two readings, both defensible, not resolved here:

- **Deliberate** — pill actions are southleft's identity (the rebind's reason
  says so), and AXES.md's "EVERY brand" is overstated and should be narrowed.
- **Accidental** — the role rebinds predate the shape axis and quietly opted
  southleft out of it, in which case they belong in
  `semantic.border.radius.{@,lg}` instead.

Flagged rather than fixed: it is a design call about southleft's identity, not
a docs edit. If you are adding a brand today, the safe path is to express radii
through `semantic.border.radius.{@,md,lg}` and leave the roles to the `shape`
axis — you get the same look with no invariant to argue about.

### 9.2 Colour is per scheme

Every colour rebind lives in `color-scheme/color-scheme.light.json` **and**
`color-scheme/color-scheme.dark.json`, with the same paths in both (rule 6): a semantic
colour aliases a primitive per scheme, and the bundle's `[data-al-color-scheme]` blocks
carry what differs. There is no scheme-independent colour file any more; v2's
top-level `colors.json` plus `mode/<theme>/colors.json` escape hatch is gone.
The non-colour files (`border.json`, `effect.json`, `typography.json`) are
scheme-independent and land in the `:root, [data-al-theme='<brand>']` block
only.

### 9.3 The one config edit

`libs/al-web-components/styles/tokens/token-build.mjs` → the `brands` array in
`build()` is **hardcoded**. Add **both** a light and a dark entry:

```js
const brands = [
  { theme: 'light', brand: 'altitude' },
  { theme: 'dark',  brand: 'altitude' },
  { theme: 'dark',  brand: 'southleft' },
  { theme: 'light', brand: 'southleft' },
  { theme: 'light', brand: '<brand>' },   // <- add
  { theme: 'dark',  brand: '<brand>' },   // <- add
];
```

Both are required. The per-project bundle step (§ 4 of the same file,
"PER-PROJECT BUNDLES") reads `dist/css/brand/tokens-<brand>-light.css` AND
`-dark.css` for every brand in the array and composes them into one
`dist/css/project/<brand>.css`, so a brand with a single entry makes
`build:tokens` throw (`readDeclarations` is a plain `fs.readFile`). The
compile-time `PresetBundle` union in `libs/al-web-components/theme-presets.ts`
lists the same pairs. (`check:token-tiers` finds brands from the folder names,
so it needs no edit.)

### 9.4 Build, then check the emitter actually emitted

```bash
pnpm --filter @southleft/al-web-components build:tokens
ls libs/al-web-components/styles/dist/css/brand/tokens-<brand>-*.css
ls libs/al-web-components/styles/dist/css/project/<brand>.css
pnpm run check:token-tiers
```

`project/<brand>.css` is what a page loads; the library build publishes it as
`@southleft/al-web-components/project/<brand>.css`. Open it and check that its
`:root, [data-al-theme='<brand>']` block carries your `--al-primitive-*`
ramps and `--al-semantic-*` rebinds — a token you expected to move that still
reads the base value is a rebind that did not land.

**`components/theme/theme.scss` needs no edit, and neither does `theme.ts`.**
The theme host carries no palette, no axis CSS and no `brand` attribute; it
mirrors its axis props onto `data-al-*` (#117). (The emitter still writes `:host([brand])` partials
into `dist/scss/host/`, but nothing has loaded them since 2026-09-10.)

### 9.5 Widen the surfaces that enumerate brands

Anchors, not line numbers — line numbers in this table went stale twice.

| # | File → anchor | Edit |
|---|---|---|
| 1 | `libs/al-web-components/theme-presets.ts` → `export type PresetBundle` | Add the brand × mode pairs the token pipeline actually emits (both, per §9.3). |
| 2 | `libs/al-web-components/theme-presets.ts` → `export const PRESETS` | **Read the `WHY A SEPARATE ARRAY` comment above `SOUTHLEFT_PRESETS` first.** `PRESETS` is the REFERENCE brand only and is what `apps/home/scripts/generate-stats.js` counts as "recipes shipped" — appending a second brand there changes a published number. Give a new brand its own array on the `SOUTHLEFT_PRESETS` pattern and let `ALL_PRESETS` pick it up. |
| 3 | `libs/altitude-mcp/src/lib/tools.mjs` → the `brand` `z.enum([...])` on `altitude_get_tokens` | The enum, plus the prose naming the shipped brands. |
| 4 | `.altitude/visual-compare/harness/<brand>.html` | Copy `southleft.html`, swap the single `<link>` to `tokens-<brand>-<mode>.css`. Then add the column to `harness/index.html`. |
| 5 | `scripts/build-brand-compare.mjs` → `const BRANDS` | Add the brand, so `brands:compare` renders and checks its column. |
| 6 (optional) | `components/theme-switcher/theme-switcher.ts` → the SCSS imports, the `ThemeKey` union, the `BRANDS` array | Only if the deprecated switcher should offer it. Its global-swap path imports legacy `styles/dist/scss/brand/`, **not** `dist`; its scoped path can only set `mode`, because a switcher cannot change the stylesheet the page loaded. |

**Sites that no longer exist.** `theme.ts`'s `brand` union and the generated
`brand` enum in `custom-elements.json` / `schemas/al-theme.schema.json` went
with the attribute (2026-09-10). The `ALTheme` story in `@southleft/al-react`
went with Storybook (2026-08-25). `check-scoped-theming.mjs` and
`harness/scoped.js` no longer list brands — they test mode scoping on one
system's bundle.

`scripts/check-brand-distinctiveness.js` needs **no** edit — it discovers brands
from `readdirSync` of the built `css/brand/` directory.

### 9.7 Verify

```bash
pnpm --filter @southleft/al-web-components build       # full: dist + css, not just tokens
pnpm run baselines:tokens       # review the snapshot diff; commit it with the brand
pnpm run check:token-tiers      # the brand contract (§6)
pnpm run test:brands            # distinctiveness — see §8
pnpm run brands:compare         # regenerates .altitude/visual-compare/brands.dark.png
pnpm run check:palette-contrast # primary fill vs its ink, per brand × scheme (rule 11)
pnpm run check:dataviz-palette  # the chart palette, per brand × mode (rule 10)
pnpm run gate:token-usage       # no phantom tokens
node libs/al-web-components/styles/scripts/capture-token-baseline.cjs   # MANDATORY, same PR — AGENTS.md G8
```

The gate a new brand most often trips is **`test:brands`**: the brand must
differ from *every* other brand on at least 3 of the 5 marker properties, and
vary at least 3 **non-colour** axes vs `altitude`. A colours-only brand fails.

The token baseline is a hard CI gate with no tolerance (AGENTS.md, G8);
procedure in [`TOKENS.md`](./TOKENS.md) § "Rebaselining after a token change".

### 9.8 Optional — register a DS project

**A brand does not need one.** The dependency runs the other way: R9 in
`scripts/check-ds-projects.mjs` requires every registered project to *have* a
brand token set, not the reverse. A brand on its own already gives you its
built bundles and `project/<brand>.css`, which any page can load.

Add a `.altitude/ds-projects.json` entry only if the brand needs its **own Figma
file parity tracking** and a **scoped docs site** at `/<id>/`. Required fields
(the `project` definition in `ds-projects.schema.json`,
`additionalProperties: false`): `id`, `name`, `brand`,
`figma{fileKey,fileName,urlBase}`, `paths{figmaSyncDir,parityManifest,opsDir}`,
`library`, `prompts`. Procedure: [`DS-PROJECTS.md`](./DS-PROJECTS.md)
§ "Adding a project". `apps/docs` picks a new project up with **zero code
changes** — enforced by `pnpm run gate:docs-generalises` — but its pages link
`project/<id>.css` by the project **id**, while the token build names each
bundle after the **brand**. Keep `id` equal to `brand` (both shipped projects
do), or the link 404s and the site renders the base tokens.

Note that `llms.txt` derives its brand count from `ds-projects.json`, not from
the token directories, so a brand without a project entry will not appear there.

### 9.9 Finally

Update §7 above (its title and table), `MIGRATION.md` if the brand is
consumer-facing, and add a changeset.
