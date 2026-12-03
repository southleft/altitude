# Token pipeline — Style Dictionary v5 (single pipeline)

> **Status (2026-07-28):** There is exactly **one** token pipeline, built on
> Style Dictionary 5. The Style Dictionary v3 config
> (`libs/al-web-components/styles/tokens-config.js`) was deleted in T6.2
> (`CHANGELOG.md:76`) and the byte-parity gate that compared the two was
> retired in the `verify-token-gate-strategy` spec — see the decision note
> [`.mm/notes/token-gate-strategy-v3-vestigial-07-28-2026.md`](../.mm/notes/token-gate-strategy-v3-vestigial-07-28-2026.md).
>
> **Brand tokens land in one config, not two.**
>
> **Status (2026-08-25):** There is also exactly **one** token *source*.
> Tokens Studio was removed: the legacy `styles/tokens/` tree (`value`/`type`
> shape), its converter `scripts/convert-tokens-to-dtcg.js`, the dead
> `scripts/ingest-tokens-from-studio.js`, the `build:tokens:v5` alias, and the
> `$metadata.json` / `$themes.json` plugin manifests are all deleted.
> `styles/tokens-dtcg/` is now tracked, hand-authored and editable.
>
> **Status (2026-10-06):** All six `<al-theme>` axes are token-driven.
> `density`, `contrast`, `motion` and `shape` used to be literal declarations
> hand-written in `components/theme/theme.scss`; they are now DTCG mode files
> under `styles/tokens-dtcg/tier-2/axis/<axis>/<mode>.json`, emitted by the same
> config. See §"Axis mode files" and [`AXES.md`](./AXES.md) §2.

## Overview

| Stage | Path | Notes |
|---|---|---|
| Editable source | `libs/al-web-components/styles/tokens-dtcg/**.json` | DTCG `$value`/`$type`. Tracked, hand-authored. **This is what you edit** — there is no other token source. Also published as the package's `./tokens-dtcg/*` subpath export, so it is public API. |
| Build config | `libs/al-web-components/styles/tokens-config.v5.mjs` | The sole config. Its `themes` and `brands` arrays decide which files are emitted; its `AXES` table decides which selector each axis mode is written under. |
| Axis mode files | `libs/al-web-components/styles/tokens-dtcg/tier-2/axis/<axis>/<mode>.json` | `density`, `contrast`, `motion`, `shape` — one file per `<al-theme>` attribute value. Outside every `:root` build; emitted as `dist-v5/scss/host/axis/<axis>.scss` (loaded by `theme.scss`) and recorded in `dist-v5/axes.json`. |
| Primary output | `libs/al-web-components/styles/dist-v5/` | What Style Dictionary actually writes. Wiped and rebuilt on every run. |
| Legacy mirror | `libs/al-web-components/styles/dist/` | A **byte-copy** of `dist-v5/` made by `scripts/copy-tokens-to-legacy-dist.js`, so pre-T6.1 `styles/dist/...` import paths keep resolving. Gitignored. |

`dist/` is not an independent build. Anything that reads `dist/` is reading
`dist-v5/` one `copyFileSync` later.

The `dist/` mirror survives until T6.2's "zero legacy components" gate clears
— see §"Remaining T6.2 follow-ups".

## Commands

```bash
# Workspace-relative (most common):
pnpm --filter @southleft/al-web-components build:tokens   # the only build. SD v5 → TS types → legacy mirror → AI digest
pnpm --filter @southleft/al-web-components test:tokens    # contract tests vs .altitude/baselines/tokens/snapshot.json

# Top-level:
node scripts/test-tokens-contract.js        # name / file / count / value / dangling-ref checks
node scripts/capture-token-baseline.js      # rewrite .altitude/baselines/tokens/snapshot.json
node scripts/generate-token-metadata.mjs    # (re)write the $extensions blocks in tokens-dtcg/**.json
node scripts/check-token-metadata.mjs       # drift gate for those $extensions blocks
```

The four-tier restructure (target: [`TOKEN-ARCHITECTURE.md`](./TOKEN-ARCHITECTURE.md))
adds three gates. None changes what the build emits yet:

```bash
pnpm run check:token-rename-map     # .altitude/token-rename-map.json is current (old -> new for all 670 emitted names)
pnpm run check:token-tiers          # tier rules vs .altitude/token-grammar.json; --no-regress against tier-findings.json
pnpm run check:token-equivalence    # computed values in Chromium vs .altitude/baselines/tokens/computed.json (needs build:tokens)
pnpm run check:token-legacy         # every v2 name still declared, or deliberately removed (needs build:tokens)
pnpm run codemod:token-rename       # dry run: call sites the rename map can move; --write applies (TOK-12)
```

### v3 tier roots in the build (TOK-04)

`tokens-config.v5.mjs` loads the v3 folders beside the v2 ones while tokens
move across: `tier-01-primitive/*.json`, `tier-02-semantic/*.json`,
`tier-02-semantic/color-scheme/<scheme>.json` (one per theme build),
`tier-03-recipe/*.json`, and per brand `tier-01-primitive/brand/<brand>/` plus
`tier-02-semantic/brand/<brand>/[color-scheme/<scheme>.json]`. Every format
goes through one emitter, `emitPairs()`, which applies three rules:

- **Primitives are emitted, never read.** A `primitive.*` token is emitted as
  `--al-primitive-*` and a semantic token that aliases it is a `var()` chain
  (decided 2026-12-03, after TOK-04 first inlined them: inlining broke the
  runtime theme engine, which re-themes by writing primitives). A brand's
  restated ramp lands in that brand's bundle only. Reading a primitive from
  component or app CSS is a lint error (TOK-12).
- **Legacy names.** Each name in `.altitude/token-rename-map.json` whose token
  has moved is emitted beside its successor with the same value text (not
  `var()`, so mode blocks still restate it), and skipped while its v2 token
  still exists.
- **`COMPOSE_COLOR`.** A translucent colour emits its base at its alpha: hex8
  when the base is a primitive, `color-mix()` over the variable otherwise.

The refactor was verified byte-identical against the previous `dist-v5/`.

### Semantic colour on v3 (TOK-10)

`tier-02-semantic/color-scheme/{light,dark}.json` hold every semantic colour,
`semantic.color.<property>[.<role>].<variant>` with `@` defaults (grammar in
`TOKEN-ARCHITECTURE.md`). Each scheme aliases its own neutral ramp
(`primitive.color.neutral.light` / `.dark`), and every token aliases a
primitive directly: the v2 aliases between semantic tokens (focus ring, body
background, shadow default) were resolved per scheme.

- **Emitted:** `--al-semantic-color-*`, plus every v2 `--al-theme-color-*` name
  with the same value (rename map), in the bundles and in the axis rules.
- **New:** `semantic.color.interaction.{hover,pressed}.{@,weak}` films
  (Mortar values, `COMPOSE_COLOR`) and `content.on.<role>` (was
  `content.<role>-weak`).
- **Fixed:** inside a nested `data-al-mode`, `--al-theme-color-focus-ring` and
  `--al-theme-color-body-background` now flip with the scheme (they kept the
  outer value before). Declared in `.altitude/token-equivalence-allowlist.json`.
- **Removed:** the tier-2 `inverse.100–900` ramp and `header.background` (no
  readers; two different rungs per scheme). The `inverse` role tokens stay in
  `tier-2/theme/<scheme>/colors.json` until their readers move (TOK-12).
- **Southleft** colour overrides moved to
  `tier-02-semantic/brand/southleft/color-scheme/{light,dark}.json`, plus a
  focus-ring rebind (its primary border is rung 500).
- `check:token-equivalence` now compares pairs: 10,480 comparisons, 0 drift.
- **Figma:** 240 in-place renames planned, `theme/color/…` → `color/…` in
  `Tier 2 | Theme` (placed by code path, since v3 reuses the `color/` folder
  name across tiers).



`tier-01-primitive/typography.json`: `primitive.typography.{font-family,
font-size, line-height, font-weight, font-style, letter-spacing,
text-decoration}`. `tier-01-primitive/animation.json`:
`primitive.animation.duration.<ms>` (re-keyed from ×100 ms: `duration.2` is
now `duration.200`, value still `0.2s`) and `primitive.animation.easing.*` (was
`animation.timing.*`).

- **Font weights stay named** (`regular / medium / semibold / bold`), not
  value-keyed: the live Figma variables are STRING style names and a variable
  cannot change type in place. `italic` moved to `font-style.italic`.
- The emitter picks the composite typography formatter by `$type`, not by
  name: the v3 atoms carry `typography` in their names too.
- The `typography.preset.*` composites stay in `tier-1/typography.json` until
  the typography recipe (TOK-19) replaces them; they reference the v3 atoms.
- **Shadows move with the semantic elevation work (TOK-11)**: the tier-1
  `box-shadow.*` composites reference a tier-2 colour, so splitting them into
  geometry primitives belongs with `semantic.effect.box-shadow`.



Value-keyed ramps (the key is the value) in `tier-01-primitive/`:
`space` (0–160px, no gaps), `size` (every control, icon, max-width, chart and
header height in use), `border.radius` (0–32 plus 999 for the pill and
`round` = 50%), `border.width` (0–4), `border.style` (solid / dashed / dotted),
`opacity` (keyed 0–100, valued 0–1) and `z-index` (0–1000 plus top / bottom).
Tier 2 no longer holds a raw pixel: `theme.space.*`, the density axis,
`theme.icon.*`, `theme.size.control*` and `theme.layout.*` alias these.

- `animation.distance.{sm,md,lg}` folded into `space.{8,24,64}`; the legacy
  names keep their px text because the emitter formats a legacy name by the
  v2 rule for THAT name (only `space` names became rem).
- Axis rules inline a primitive's value (`var(--al-primitive-…)` would resolve
  to nothing). `check:token-legacy` now fails if any built file names a
  primitive, and `check:token-equivalence` treats "had a value, now empty" as
  drift: the first version of this change slipped a primitive `var()` into
  `axes.json` past a gate that skipped empty values.
- Breakpoints are untouched until TOK-11 (they are Sass variables).



`tier-01-primitive/color.json` holds every colour ramp:
`primitive.color.brand.{primary,secondary}` and
`primitive.color.utility.{info,success,warning,danger}` (25, 50, 100–900), and
**one neutral ramp per colour scheme**, `primitive.color.neutral.light` and
`.dark` (0, 50, 100–900, 950, 1000). Light-scheme semantics alias the light
ramp, dark-scheme semantics the dark one; both start with identical values, so
either can now be retuned alone. Southleft restates `brand.primary` and both
neutral ramps whole in `tier-01-primitive/brand/southleft/color.json`.

- **Data-viz.** `primitive.color.data-viz.<hue>` (50–900) for eight hues on one
  lightness ladder: blue's ten authored rungs define it (200→50 … 650→900), and
  each other hue's light/dark pair sits on the two steps matching its measured
  OKLab lightness (orange 300/400, yellow 100/300, …; the table is
  `DATAVIZ_HUE` in `scripts/tokens/build-rename-map.mjs`). The rest are generated.
- **Re-keyed neutrals.** v2's single ramp (100–900 plus an off-grid 850) maps
  onto the 13-rung grid: 100→0, 200→100, 300→200, 400–800 unchanged, 850→900,
  900→950. Values are unchanged; `.altitude/token-rename-map.json` records each
  old name's new path.
- **Generated rungs.** A rung with `$extensions["org.altitude.ramp"].generated`
  is derived from its authored neighbours by `scripts/tokens/gen-color-ramps.mjs`
  (OKLab mix; white stands in at 0, black at 1000). Retune an authored rung,
  then run it; `pnpm run check:color-ramps` fails when a generated rung is stale.
- **No alpha primitives.** The 17 tokens that read one are now `COMPOSE_COLOR`
  on the solid rung (Workiva convention); the `color/compose` transform emits
  `rgba()` and is transitive, so a box-shadow naming a shadow colour keeps the
  alpha. One value moved on purpose: `--al-theme-color-shadow-light` (its alpha
  primitive was not rung 300; see `.altitude/token-equivalence-allowlist.json`).
- **Removed:** the tertiary ramp and the 32 tertiary semantic tokens, the
  alpha ramps, and the legacy `neutral-light` / `neutral-dark` pair (all in
  `.altitude/token-removals.json` with reasons).
- **Figma.** Each moved variable carries `renameFrom` in the sync plan (its
  live name, from the frozen `.altitude/token-sync/v2-variable-names.json`), and
  the apply snippet renames it in place before creating anything, so bindings
  survive. Composed colours are written as Figma's `{ color, opacity }`.

`AL_TOKENS_DTCG`, `AL_TOKENS_OUT` and `AL_TOKENS_RENAME_MAP` point the build
elsewhere; only `pnpm run test:token-pipeline` sets them.

`build:tokens` starts at `node ./styles/tokens-config.v5.mjs` — there is no
conversion step in front of it any more. There is no `build:tokens:v5` alias.

## Token families at a glance

The names a component most often reaches for, outside the colour ramps (whose
roles and rungs AGENTS.md § "Tokens you may reference" covers). Checked against
`.altitude/ai-readiness/tokens-digest.json` on 2026-11-29 and moved here from
AGENTS.md on 2026-11-30. **The digest wins if they disagree** — its
`conventions.fontSizeStops` / `fontWeightNames` and its `groups` are generated
from the build.

| Family | Names |
|---|---|
| Font size | `--al-font-size-{10,12,14,16,20,24,28,32,36,48,56,64,72,112}` — numeric only: no `-18`, no t-shirt sizes (`-sm` / `-md` / `-lg` / `-2xl`) |
| Font weight | `--al-font-weight-{regular,medium,semibold,bold}` — no `-light`, `-heavy`, `-black` |
| Border width | semantic `--al-theme-border-width` (1px), `-md`, `-lg`; primitives `--al-border-width-{1,2,4}` |
| Border radius | `--al-theme-border-radius`, `-xs`, `-sm`, `-md`, `-lg`, `-pill`, `-round` (`-round` is 50%: a circle, not a pill) |
| Spacing | `--al-theme-space` (1rem), `-xxxs`, `-xxs`, `-xs` (0.5rem), `-sm`, `-md`, `-lg`, `-xl`, `-xxl`, `-xxxl`, `-super`; `-sm` / `-md` / `-lg` move with `density` |
| Animation duration | semantic `--al-theme-animation-duration`, `-long`; primitives `--al-animation-duration-{1,2,3,4,6,8,12}` (×100ms) |
| Animation timing | semantic `--al-theme-animation-timing`; primitives `--al-animation-timing-{ease,linear,cubic-bezier,standard,emphasized,entrance,exit,gentle,spring}` |
| Focus ring | `--al-theme-color-focus-ring` is a real colour token; draw the ring with the `al-focus` mixin rather than an outline of your own |

## The two types every token carries

A DTCG token in this repo has **two** type-ish facts, and they answer different
questions. `scripts/lib/dtcg-token.mjs` is the one place that resolves them —
read it before writing anything that walks the tree.

| Key | Helper | What it is |
|---|---|---|
| `$type` | `dtcgType()` | The DTCG standard type. Deliberately **coarse**: `sizing`, `spacing`, `borderRadius`, `borderWidth`, `fontSizes` and `lineHeights` all collapse into `dimension`. Use it for standards conformance — serialising DTCG, talking to a DTCG-aware tool. |
| `$extensions["org.altitude.token"].cssType` | `authoredType()` | The CSS surface the token was **authored for**. Finer than `$type` and **not recoverable from it**. Use it when you need to know what the token is *for*. |

`cssType` is what drives the `com.salesforce.styling.cssProperties` allow-list
(`scripts/generate-token-metadata.mjs`, `scripts/lib/token-metadata-rules.mjs`).
**A token authored without a `cssType` gets no `cssProperties`** — every token
whose `$type` collapsed to `dimension` (sizing, spacing, radius, border width,
font size, line height) would silently degrade to a bare `dimension` with no
usable semantic if you drop it. `authoredType()` falls back to `$type` so such a token still
resolves to *something*, but that is a safety net, not a licence to omit it.
Every new token needs a `cssType` (`pull_request_template.md:25`).

## DTCG `$type` conformance

**904 of 910 tokens** carry a spec-conformant `$type` (counted 2026-10-06,
axis mode files included). The remaining 6 are authored on a non-DTCG type
rather than mislabelled, because DTCG cannot express them:

| Tokens | `$type` | Why it cannot be mapped |
|---|---|---|
| 2 | `other` (`animation.timing.ease` / `.linear`) | CSS keywords. DTCG `cubicBezier` could spell them as arrays, but the emitted value would change from `ease` to `cubic-bezier(...)`. |
| 2 | `letterSpacing` | DTCG `dimension` admits only `px`/`rem`; these are percentages of the font size (`1%`), which is what Figma exports and what the typography composite means. |
| 2 | `textDecoration` | DTCG has no equivalent type. |

Every other easing curve is DTCG `cubicBezier` (`[0.2, 0, 0, 1]`) since
2026-10-06. The trimmed transform groups (below) mean SD's `cubicBezier/css`
transform still does not fire; `formatCubicBezierValue()` in the config emits
`cubic-bezier(0.2,0,0,1)` — no spaces, byte-identical to the strings the
tokens used to be authored as. The tier-2 duration aliases moved from `other`
to `duration` in the same change. Both were verified value-neutral by diffing
the full `dist-v5/` emission. One value is outside DTCG syntax: the contrast
axis's `currentColor` (`$type: color`).

### Why the conformance pass was value-neutral, and the trap it avoided

History, kept because the trap is still live for any *new* `$type`.

Style Dictionary transforms select on `$type`. Five transforms in the
`css-v3-shape` / `scss-v3-shape` groups — `size/rem`, `time/seconds`,
`cubicBezier/css`, `html/icon`, `asset/url` — were **inert only because the
types were non-conformant**. Making the types conformant would have switched all
five on at once, silently: `size/rem` would start rewriting every `dimension`
(racing `formatSpaceValue`, which already does that conversion by hand for the
space scale), `time/seconds` would rewrite a duration scale already authored in
seconds, and `cubicBezier/css` would choke on easing strings it cannot parse.

So the groups were trimmed to the three transforms that actually fire
(`attribute/cti`, `name/kebab`, `color/css`) **first**. Removing a transform
that matches nothing is a no-op by construction, which is what makes the
relabel safe. Verified rather than argued: the full `dist-v5/` emission —
`tokens.json` and every file under `css/` — is **byte-identical** before and
after.

If you add a token type, check whether it activates a dormant transform before
assuming a rename is cosmetic.

## Composite typography: the sub-values the `font` shorthand drops

A `typography` token authors five sub-values. The CSS `font` shorthand can carry
three of them, and `formatTypographyValue` emits exactly that shorthand — so
`letterSpacing` and `textDecoration` were silently discarded. Every
letter-spacing the designers authored (all 10 bold presets, in both the altitude
and southleft brands) was **inert**.

`letterSpacing` is now emitted as a **companion custom property** beside each
preset:

```css
--al-typography-preset-body-md-bold: 600 1rem/1.5rem IBM Plex Sans, sans-serif;
--al-typography-preset-body-md-bold-letter-spacing: 0.01em;
```

Figma authors letter-spacing as a percentage of the font size and CSS
`letter-spacing` rejects `%`, so the pipeline converts `1%` → `0.01em`
(lossless). A companion is emitted for **every** preset, including the ones
whose authored tracking is zero (as the keyword `normal`), so the mixins carry
no hardcoded fallback and a brand can restate any of them.

`textDecoration` is still not emitted, and that is not a formatter bug: it is
only ever non-`none` on the `-underline` presets, and every emitter filters
`-italic`/`-underline` out of the output set entirely. Emitting it on the
presets that DO ship would add 40 declarations of the CSS initial value.
Restoring it means un-filtering the underline presets — a change to the public
token surface, not a formatter fix.

## Phantom tokens are a gate; dead tokens are a report

`scripts/check-token-usage.mjs` classifies every `--al-*` name:

- **PHANTOM** — read through `var()`, never emitted by the token layer. Always a
  defect: the declaration silently falls back and the value has left
  design-system control. Gated in CI via `pnpm run gate:token-usage`
  (`--fail-on-phantom`), wired into the hand-run-gates job of
  `.github/workflows/v2-checks.yml`.
- **DEAD** — emitted, zero `var()` readers. A **report**, not a gate: a tier-1
  palette reserve is a legitimate design choice. A dead *semantic* token is a
  different matter — it means the state it names is being expressed some other
  way, and it is worth finding out how before deleting it.

Read the script's header comment before trusting any number from it. Three
classifications are non-obvious and a naive version gets all three wrong:
component theming hooks (`--al-button-padding`) are unemitted *by design*; the
shape and motion role tokens are declared by the generated `<al-theme>` axis
rules (read from `axes.json`) rather than the `:root` bundle; and a component
*overriding* a custom property is not the pipeline *emitting* it.

## Axis mode files

`tokens-dtcg/tier-2/axis/<axis>/<mode>.json` — 11 files, 57 tokens. Each file
names the token paths of the custom properties its axis sets, so the same name
(`--al-theme-space-sm`) gets one value per mode; the file root carries
`$extensions["org.altitude.axis"] = { axis, attribute, mode, default }`. A token
may carry `$extensions["org.altitude.axis"].css` (`"initial"` or `"omit"`) to
emit something other than its `$value`; `generate:token-metadata` preserves it.

| Axis | Modes (default first) | Tokens |
|---|---|---|
| density | comfortable, compact, cozy | `theme.space.{sm,md,lg}` |
| contrast | normal, more | `theme.opacity.disabled`, `theme.color.border.neutral-default` (`more` only) |
| motion | full, reduced, expressive | `theme.animation.duration.{@,long}`, `.duration.role.{fast,base,slow}`, `.timing.role.{standard,emphasized}`, `.transition.{hover,expand,overlay,emphasis}` |
| shape | default, sharp, pill | `theme.border.radius.role.{action,control,surface,indicator}` |

The build resolves each file against the dark `:root` sources and fails on any
drift between a default mode and `:root`, on an unreachable mode, and on motion
use cases that disagree with `styles/core/mixins/motion.scss`. Outputs:

- `dist-v5/scss/host/axis/<axis>.scss` — unlayered `:host([…])` rules, loaded
  by `components/theme/theme.scss` inside its `@layer al.theme` block. Not
  mirrored to `styles/dist/` (same rule as `scss/host/`).
- `dist-v5/axes.json` — mirrored to `styles/dist/axes.json`, published as
  `dist/css/axes.json` (`@southleft/al-web-components/axes.json`). Per axis:
  `attribute`, `default`, `modes`, `tokens` (CSS name → `{ path, type, emitted,
  values: { <mode>: resolved value | null } }`) and the emitted `rules`. It is
  in the token snapshot, so every axis value is baselined.

`tokens.json` is unchanged by design: it is the flat `:root` map, and the role
tokens must not have a `:root` value. An importer reads the axis tree or
`axes.json`. Full model, selectors and the importer contract: `AXES.md` §2.

## Data-visualization tokens

Charts read the tier-2 names below. The tier-1 primitives behind them
(`color.dataviz.<hue>.light|dark`, `color.dataviz.blue.200-650`) are never
read directly. Usage rules for each family are in
`scripts/lib/token-metadata-rules.mjs` (written to `org.primer.llm.usage`).

| CSS custom property | Varies by mode | For |
|---|---|---|
| `--al-theme-color-dataviz-categorical-1` … `-8` | yes | Series identity, assigned in order and never cycled. Slot 1 is `color.primary.500`. |
| `--al-theme-color-dataviz-sequential-1` … `-5` | yes | One-hue magnitude ramp; `-1` is the lowest value and sits nearest the surface. |
| `--al-theme-color-dataviz-positive` / `-negative` | yes | Gain / loss marks: the same tier-1 steps as `content.success-default` / `content.danger-default`. |
| `--al-theme-color-dataviz-muted` | yes | The "Other" bucket, comparison series, de-emphasised marks. |
| `--al-theme-layout-height-chart-sm` / `-md` / `-lg` | no | Plot height of a chart at each size (160 / 240 / 360px). |

**The palette is a set and is gated as one.** Slot order is what makes it
colour-blind safe, and slot 1 is each brand's primary, so retuning a primary
can break the palette without touching a dataviz token. Southleft is the case
in point: its orange-red primary landed next to slot 2's orange (ΔE 3.2 normal
vision, 1.3 deuteranopia), so the brand restates slot 2 as blue in
`tier-2/brand/southleft/mode/<mode>/colors.json`.
`pnpm run check:dataviz-palette` measures every emitted brand × mode bundle
(lightness band, chroma floor, adjacent-pair colour-vision and normal-vision
separation, slots 1-3 all-pairs, the sequential ramp, polarity and muted
contrast) and runs in CI after `build:tokens`. Its `RELIEF` list, the slots
below 3:1 on the card surface (light mode: 3, 4, 5), must match the
`theme.color.dataviz.categorical` usage text; those slots need direct labels or
the chart's table view.

**Alias tier-1 primitives, not another tier-2 token.** The project bundle's
`[data-al-mode]` blocks restate only the declarations whose text differs
between modes, and a custom property inherits its computed value. An alias
such as `var(--al-theme-color-content-success-default)` reads the same in both
modes, so it is never restated, and a nested `data-al-mode` subtree keeps the
outer mode's colour. Measured in Chromium against `css/project/altitude.css`:
inside `<div data-al-mode="light">` on a dark root,
`--al-theme-color-border-primary-default` flips to `#2e5ce6` but the tier-3
`--al-theme-color-focus-ring` stays `#8ea6ff`, and
`--al-theme-color-body-background` stays `#131311`. The dataviz tokens alias
tier-1 steps per mode, so they flip correctly.

## Rebaselining after a token change

**Read this before adding a brand, a theme, or any token.**

`.altitude/baselines/tokens/snapshot.json` is a deterministic record of every
`--al-*` / `$al-*` occurrence under `styles/dist/`, plus a sha256 of the
normalized `name: value` stream. Any token change moves it, and CI enforces it.

### The procedure

```bash
# 1. Build. styles/dist/ is gitignored (.gitignore:5), so the capture script
#    exits 1 without this. Use the full `pnpm build` instead when bundle or
#    VRT baselines also move.
pnpm --filter @southleft/al-web-components build:tokens

# 2. Check what changed *before* overwriting the baseline. This is the step
#    that tells you whether the drift is intentional.
node scripts/test-tokens-contract.js

# 3. Regenerate the snapshot.
pnpm run baselines:tokens

# 4. Review the summary fields, not the line diff (see below).
git diff --stat .altitude/baselines/tokens/snapshot.json

# 5. Regenerate the Figma variable sync plan (one line per variable, so the
#    diff reads as exactly the Figma variables the change moves). Its --check
#    runs in test:scripts.
pnpm run parity:tokens-plan

# 6. Commit snapshot.json and .altitude/token-sync/variable-sync-plan.json
#    in the SAME PR as the token change.
```

### Which gate enforces it

`.github/workflows/v2-checks.yml:161-189`, job **`baselines-tokens`**. It runs
`build:tokens`, re-runs `pnpm run baselines:tokens`, and fails if the
regenerated `hash` differs from the committed one.

It is a **sha256 equality test. There is no tolerance and no escape hatch.**
`ALTITUDE_TOKEN_TOLERANCE` does not exist for this job. Forget to commit the
snapshot and the PR is red.

The G8 gate (`.github/workflows/v2-checks.yml:64-73` →
`scripts/check-baselines-gate.js`) separately fails any PR that edits
`styles/tokens-dtcg/**` or `styles/tokens-config.v5.mjs` without touching
`.altitude/baselines/`.

### Reviewing the diff

Don't read it line by line. Adding one brand produced a **5262-insertion /
2040-deletion** diff in `snapshot.json`, almost all of it the sorted
`variables` array shifting. Check the summary fields instead:

```bash
node -e "const a=JSON.parse(require('child_process').execSync('git show HEAD:.altitude/baselines/tokens/snapshot.json').toString()),b=require('./.altitude/baselines/tokens/snapshot.json');
console.log('total ',a.totalVariables,'->',b.totalVariables);
console.log('unique',a.uniqueNames,'->',b.uniqueNames);
console.log('new   ',Object.keys(b.byFile).filter(f=>!(f in a.byFile)));
console.log('gone  ',Object.keys(a.byFile).filter(f=>!(f in b.byFile)));"
```

`gone` must be empty unless you deliberately removed an emission.

### Failure modes, and which are real

| Symptom | Real regression? | What to do |
|---|---|---|
| `occurrence count drift N > tolerance 0` | **No**, if you added tokens on purpose | Expected. Rebaseline (step 3). |
| `N baseline token name(s) missing` | **Yes** | You renamed or dropped a token without an alias. Fix the tokens, don't rebaseline. |
| `N baseline emission file(s) no longer produced` | **Yes** | A brand/theme fell out of the `brands`/`themes` arrays in `tokens-config.v5.mjs`. |
| `N token value drift(s)` | **Yes** | An existing token in an existing file changed value. Confirm it was intended, then rebaseline. |
| `core/variables.scss is out of sync` | **Yes** | See §"The frozen `core/variables.scss`". |
| `dangling reference(s)` | **Yes** | A `{ref}` didn't resolve — usually a typo'd alias path. |

`ALTITUDE_TOKEN_TOLERANCE=N` relaxes the **count checks only**
(`scripts/test-tokens-contract.js`, check 3). It has never covered value drift,
name loss, or missing files, and it does nothing at all for the CI hash job.
Reaching for it is almost always the wrong move — rebaseline instead.

### The ordering hazard (historical, now fixed — don't reintroduce it)

Every brand emits the same `--al-theme-*` **names** with different **values**,
one file per brand. `scripts/test-tokens-contract.js` used to build its
name→value map first-occurrence-wins over files sorted alphabetically, so
whichever brand CSS sorted first was silently elected the owner of every theme
token's value.

Consequence: adding a brand whose name sorts *earlier* than the incumbent
re-elected the winner and reported value drift for tokens nobody touched.
Measured against a scratch `altitude` brand (sorts before `northright`): **6
`--al-theme-*` tokens** reported as drifted, all of them
`var(--al-color-brand-green-*)` → `var(--al-color-brand-blue-*)` — i.e. exactly
the tokens `tier-2/brand/altitude/colors.json` overrode at the time. Nothing had
regressed. (That file no longer exists — altitude overrides nothing since the
v2 restyle, 2026-08-30 — but the ordering hazard it illustrates is unchanged
for any brand that DOES define tokens.) The blast radius equals the number of tokens the earlier-sorting
brand defines, so it grows as brand palettes diverge.

The VALUES check is now keyed by `<file>::<name>`, which makes each emission's
value its own contract: a new brand adds new keys and cannot re-elect an
existing one. **If you ever refactor that check, keep it file-keyed.**

### Keep the capture reproducible

Two properties the snapshot depends on, both of which have bitten us:

- **Path separators are normalized to `/`** (`relPosix` in
  `scripts/capture-token-baseline.js`). Without it a Windows capture writes
  backslash paths and a Linux capture writes forward slashes, so the committed
  JSON flips wholesale depending on who ran it — while the `hash` matched,
  because the hash covers `name: value` only.
- **`styles/dist/` is wiped before the mirror**
  (`scripts/copy-tokens-to-legacy-dist.js`). Without it, a brand removed from
  the `brands` array leaves its emission in `dist/` forever on a machine that
  built it earlier, and the capture picks up phantom tokens that CI's clean
  checkout will never produce.

If a local baseline disagrees with CI, delete `styles/dist/` and
`styles/dist-v5/` and rebuild before investigating anything else.


### Baselines already rebaselined on this branch

The snapshot was regenerated for the token-debt pass. Two things moved:

1. **Additions** (1200 -> 1323 unique names): the `--al-theme-color-focus-ring`
   token, and the 40 typography `-letter-spacing` companions across both tiers
   and every brand/mode file.
2. **One inherited value drift, now accepted.** `--al-theme-border-width` on
   the southleft brand reads `var(--al-border-width-1)` where the old baseline
   recorded `var(--al-border-width-2)`. That is the deliberate hairline change
   documented in the `comment` field of
   `styles/tokens-dtcg/tier-2/brand/southleft/borders.json` ("southleft.com draws
   every rule as a hairline ... the brand shipped 2px, which doubled every one
   of them"). It landed in `7961425` together with a snapshot regeneration that
   evidently ran against a stale `styles/dist/`, so `test:tokens` had been
   failing on it since. It is source-of-truth intent, not a regression.

Nothing else drifted: the whole token-debt change set is value-neutral on the
pre-existing surface.

## The frozen `core/variables.scss`

`libs/al-web-components/styles/core/variables.scss` is git-tracked and `@use`d
by `styles/main.scss:1,3` and `styles/component.scss:1` — but it is **not a
build output**. `tokens-config.v5.mjs:229` emits that filename into
`dist-v5/core/` instead, so nothing rewrites the tracked copy. It can silently
fall behind the tokens.

`scripts/test-tokens-contract.js` check 6 (SOURCE SYNC) guards this. To refresh
it after a token change that affects it:

```bash
cp libs/al-web-components/styles/dist/core/variables.scss \
   libs/al-web-components/styles/core/variables.scss
```

The comparison is CRLF-normalized. That was load-bearing when the repo had no
line-ending policy: a Windows checkout put CRLF on disk while Style Dictionary
always emits LF, and that alone failed the old parity gate. As of 2026-07-28
`.gitattributes` pins the working tree to LF on every platform, so the two
sides agree natively — the normalization is now belt-and-braces and should
stay, since it costs nothing and covers a checkout made before that commit.

## How the v5 pipeline preserves the `--al-*` names

Non-obvious, and worth keeping so a future agent doesn't unwind it while
"modernizing":

1. **Source format**: DTCG (`$value`/`$type`), hand-authored. The tree *shape*
   is what the `--al-*` names are derived from, so `{color.neutral.light.800}`
   aliases resolve and the emitted name follows the path. Renaming a group
   renames the public custom property.
2. **Custom transform groups (`css-v3-shape`, `scss-v3-shape`)**: SD v5's
   built-in `css`/`scss` groups inject DTCG shorthand transforms
   (`typography/css/shorthand`, `shadow/css/shorthand`, `fontFamily/css`, …)
   that coerce composite tokens to strings *before* our format runs. Our
   helpers (`formatTypographyValue`, `formatBoxShadowValue`) need the raw
   value objects, so the custom groups strip the shorthands.
3. **Format names**: `tokens`, `al-scss-vars`, `al-json-flat`. Renamed from
   `scss/variables` and `json/flat` because v5 forbids overriding built-ins of
   the same name.
4. **Reference helpers**: `dictionary.usesReferences(…)` /
   `getReferences(…)` moved to `style-dictionary/utils` in v5 and need
   `{ usesDtcg: true }` passed explicitly.
5. **Build order**: `variables.scss` and `tokens.json` are emitted from the
   **dark** theme build, because light → dark writes the same destination and
   the last write wins on disk.

## Remaining T6.2 follow-ups

One left, gated on the "zero legacy components" sign-off — don't pre-empt:

- `styles/dist/` and `scripts/copy-tokens-to-legacy-dist.js` are deleted;
  `capture-token-baseline.js` is repointed at `dist-v5/`.

Done:

- `styles/tokens-config.js` deleted (T6.2).
- `scripts/check-tokens-parity.js` and `build:tokens:parallel` retired
  (`verify-token-gate-strategy`).
- **Tokens Studio removed (2026-08-25).** `libs/al-web-components/styles/tokens/`
  deleted; `tokens-dtcg/` promoted to the tracked, hand-authored, editable
  source and published as `./tokens-dtcg/*`;
  `scripts/convert-tokens-to-dtcg.js` and `scripts/ingest-tokens-from-studio.js`
  deleted; the `build:tokens:v5` alias removed; the `$metadata.json` /
  `$themes.json` plugin manifests deleted (nothing ever read their contents).
