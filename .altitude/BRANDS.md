# Brand identities — reachability map and brand contract

> **Scope.** What a `brand` token set is allowed to override, which overrides
> actually reach a rendered component, and which ones are silently inert.
> Companion to [`TOKENS.md`](./TOKENS.md), which covers the pipeline itself.
>
> **v3 layout (TOK-09, 2026-12-03).** §3–§6 below describe the v3 token tree
> (`.altitude/TOKEN-ARCHITECTURE.md`). §1, §2 and §7–§9 still quote v2 paths
> and names; their rewrite is #110. Until then, read v2 paths through this map:
>
> | v2 | v3 |
> |---|---|
> | `tier-2/brand/<b>/color-primitives.json` | `tier-01-primitive/brand/<b>/color.json` (whole ramps) |
> | `tier-2/brand/<b>/mode/<m>/colors.json`, `colors.json` | `tier-02-semantic/brand/<b>/color-scheme/<m>.json` |
> | `tier-2/brand/<b>/borders.json`, `shadows.json` | `tier-02-semantic/brand/<b>/border.json`, `effect.json` |
> | `tier-2/brand/<b>/typography-primitives.json` | unchanged until the typography recipe (#106) |
> | `theme.*` paths | `semantic.*` (legacy `--al-theme-*` names still emitted) |

A brand in Altitude is **the whole look**, not the accent hue. Since 2026-09-10
(#42) a brand is not an attribute: it is a design system's token set, built
into one stylesheet per system, `@southleft/al-web-components/project/<brand>.css`
(the default mode — dark — in full on `:root, [data-al-project='<brand>']`, plus
`[data-al-mode='light']` / `[data-al-mode='dark']` deltas). It is emitted by
§ 4 "PER-PROJECT BUNDLES" of `libs/al-web-components/styles/tokens-config.v5.mjs`
into `styles/dist-v5/css/project/`, and the package serves it from
`dist/css/css/project/` (the `./project/*` export). A page renders a
brand by loading that stylesheet after `css/main.css`. `<al-theme>`'s attributes
`mode`, `density`, `contrast`, `motion` and `shape` own specific token slices
(see §5); the brand owns everything else.

---

## 1. The reachability map (R1)

Measured on 2026-07-28 by grepping `--al-[a-z0-9-]+` across
`libs/al-web-components/components/**/*.scss` (167 distinct properties) and
diffing against the 322 properties emitted into
`styles/dist-v5/css/theme/tokens-dark.css`.

Reproduce with:

```bash
grep -rhoE '\-\-al-[a-z0-9-]+' libs/al-web-components/components --include=*.scss \
  | sort | uniq -c | sort -rn
```

### 1.1 Defined **and** consumed — the live brand levers

| Property | Consumers | Tier-2 token | Brand lever? |
|---|---:|---|---|
| `--al-theme-space-xs` | 88 | `theme.space.xs` | ✅ |
| `--al-theme-space` | 84 | `theme.space.@` | ✅ |
| `--al-theme-space-xxs` | 50 | `theme.space.xxs` | ✅ |
| `--al-theme-animation-timing` | 42 | `theme.animation.timing.@` | ✅ (subtle) |
| `--al-theme-animation-duration` | 33 | `theme.animation.duration.@` | ✅ (subtle) |
| `--al-theme-border-radius` | 32 | `theme.border.radius.@` | ✅ |
| `--al-theme-opacity-disabled` | 28 | `theme.opacity.disabled` | ✅ (subtle) |
| `--al-theme-icon-lg` | 24 | `theme.icon.lg` | ✅ |
| `--al-theme-space-sm` | 22 | `theme.space.sm` | ❌ **density-owned** (§5) |
| `--al-theme-icon` | 18 | `theme.icon.@` | ✅ |
| `--al-theme-border-width` | 18 | `theme.border.width.@` | ✅ |
| `--al-theme-icon-md` | 12 | `theme.icon.md` | ✅ |
| `--al-theme-space-xxxs` | 11 | `theme.space.xxxs` | ✅ |
| `--al-theme-space-lg` | 11 | `theme.space.lg` | ❌ **density-owned** (§5) |
| `--al-theme-box-shadow-md` | 10 | `theme.box-shadow.md` | ✅ |
| `--al-theme-border-radius-round` | 10 | `theme.border.radius.round` | ⚠️ avatars/toggles — leave at 50% |
| `--al-theme-border-radius-lg` | 10 | `theme.border.radius.lg` | ✅ |
| `--al-theme-animation-duration-long` | 9 | `theme.animation.duration.long` | ✅ (subtle) |
| `--al-theme-border-width-md` | 8 | `theme.border.width.md` | ✅ |
| `--al-theme-space-md` | 5 | `theme.space.md` | ❌ **density-owned** (§5) |
| `--al-theme-box-shadow` | 5 | `theme.box-shadow.@` | ✅ |
| `--al-theme-border-radius-md` | 4 | `theme.border.radius.md` | ✅ |
| `--al-theme-box-shadow-lg` | 2 | `theme.box-shadow.lg` | ✅ |
| `--al-theme-box-shadow-xs` / `-sm` | 1 each | `theme.box-shadow.{xs,sm}` | ✅ |
| `--al-theme-border-width-lg` | 1 | `theme.border.width.lg` | ✅ |
| `--al-theme-color-*` | many | `theme.color.*` | ✅ (what brands already do) |

### 1.2 Defined but **zero** consumers — overriding these changes nothing

```
--al-theme-border-radius-sm
--al-theme-box-shadow-xl
--al-theme-space-xl        --al-theme-space-super
--al-theme-layout-max-width     --al-theme-layout-max-width-{xs,lg,xxl}
--al-theme-typography-body-{xs,sm,md,lg}[-bold]        (8)
--al-theme-typography-heading-{sm,md,lg}[-bold]        (6)
--al-theme-typography-display-{sm,md,lg}[-bold]        (6)
```

**All 28 `--al-theme-typography-*` properties have zero consumers.** See §2.

`--al-theme-border-radius-sm` is emitted (`dist/css/theme/tokens-light.css:219`)
and referenced by no component. It is kept — renaming or removing it would trip
the name-stability gate for no benefit — but it is not a brand lever.

### 1.3 Consumed but **undefined** — phantoms

**Re-measured 2026-11-29 with `node scripts/check-token-usage.mjs`: zero
token-level phantoms.** `pnpm run gate:token-usage` (`--fail-on-phantom`) keeps
it at zero. The table below is the 2026-07-28 record, kept for its history;
every row in it is resolved — `--al-theme-color-focus-ring` is a real tier-3
token now, and components read `--al-theme-color-background-transparent-default`.

Token-level phantoms (a component asks for an `--al-theme-*` that no token
emits, so the declaration is invalid and drops), as of 2026-07-28:

| Property | Site | Status |
|---|---|---|
| `--al-theme-border-radius-xs` | `components/button/button.scss:173` | **fixed here** — `theme.border.radius.xs` added (R4) |
| `--al-theme-animation-duration-{2,4,6,8}` | motion axis in `components/theme/theme.scss:43-46` + 4 component sites | pre-existing; the motion axis sets them on `:host`, nothing emits a default |
| `--al-theme-color-focus-ring` | focus mixin | pre-existing, out of scope |
| `--al-theme-color-content-tertiary` | | pre-existing, out of scope |
| `--al-theme-color-content-default-primary-stronger` | | pre-existing, out of scope |
| `--al-theme-color-primary-stronger` | | pre-existing, out of scope |
| `--al-theme-color-background-transparent` | | pre-existing, out of scope |

The other ~80 undefined `--al-*` properties are **per-component public API
knobs** (`--al-button-width`, `--al-popover-offset`, …) — deliberately
undefined, always read with a fallback. Not phantoms; not brand levers.

---

## 2. Typography: the tier-1 exception (R3, R7)

**Components never read `--al-theme-typography-*`.** Every one of the 64
typography call sites in component SCSS goes through a Sass mixin:

```
components/button/button.scss:13     @include al-theme-typography-body-md-bold;
styles/core/mixins/typography.scss:161-163  → @include al-typography-preset-body-md-bold;
styles/core/mixins/typography.scss:25-27    → font: var(--al-typography-preset-body-md);
```

The rendered custom property is the **tier-1** `--al-typography-preset-N`.
The tier-2 token is emitted (`--al-theme-typography-body-md:
var(--al-typography-preset-body-md)`) and read by nothing.

So a brand file overriding `theme.typography.*` changes a variable nobody
reads. **The only working lever is the tier-1 `typography.preset.N.*`
composites.**

### The mechanism, verified

`brandConfig()` (in `styles/tokens-config.v5.mjs`) puts tier-1 in
`include` and `tokens-dtcg/tier-2/brand/<brand>/*.json` in `source`. Style
Dictionary resolves `source` **over** `include`, so a tier-1-shaped token
authored in a brand directory overrides the shared primitive **for that brand's
bundle only**.

Proven empirically (scratch build, southleft, 2026-07-28):

| Bundle | `--al-typography-preset-body-md` |
|---|---|
| `brand/tokens-southleft-dark.css` (scratch override → `{font-size.14}`) | `400 0.875rem/1.25rem IBM Plex Sans, sans-serif` |
| `brand/tokens-northright-dark.css` (control) | `400 1rem/1.5rem IBM Plex Sans, sans-serif` |
| `theme/tokens-dark.css` (control) | `400 1rem/1.5rem IBM Plex Sans, sans-serif` |

Containment confirmed: no other bundle moved.

### Why here and not somewhere else

Three options were on the table:

| Option | Verdict |
|---|---|
| **(a) tier-1-shaped overrides in `tier-2/brand/<brand>/`** | **CHOSEN.** Works today, no build-machinery change, contained to one bundle. Bends tier discipline — hence this document. |
| (b) reinstate a `tier-3/brand/<brand>/` layer | Rejected. The glob was deliberately removed one spec ago (in `tokens-config.v5.mjs`), and putting **tier-1** primitives in **tier-3** inverts the tier numbering — more confusing, not less. It would also need a `tokens-config.v5.mjs` edit, which G8 watches. |
| (c) rewrite the 26 `al-theme-typography-*` mixins to consume tier-2 | Rejected — explicitly out of scope for this spec, and it changes every component's compiled output. Worth doing later; it is the only fix that makes tier-2 typography live. |

To keep the exception loud, per-brand primitive overrides live in a file named
**`typography-primitives.json`**, never `typography.json`. Anything in a file
named `typography.json` under `tier-2/brand/` would be inert.

### What a preset override can and cannot change

`formatTypographyValue()` (`tokens-config.v5.mjs`) emits the `font` shorthand:

```
<font-weight> <font-size>/<line-height> <font-family>, sans-serif
```

**Tracking is carried beside it, not in it.** When this section was written
(2026-07-28) `letterSpacing` and `textDecoration` were dropped, and a
`{letter-spacing.1}` override produced no tracking. That is no longer true for
tracking: the pipeline now emits a companion
`--al-typography-preset-<n>[-bold|-medium|-semibold]-letter-spacing` for every
preset (`formatLetterSpacingValue()`; `normal` where none is authored), and the
`al-typography-preset-*` mixins read it. A brand can restate a preset's
tracking. For `textDecoration`, read the comment above
`formatTextDecorationValue()` before relying on it.

Consequence of the mixin hardcoding `--al-typography-preset-body-md`: under
branding, `preset.N` names a **slot** ("the body-md slot"), not a literal size.
northright's `preset.body-md` legitimately renders at 14px.

Preset → mixin traffic, so you know which presets are worth overriding:

| Preset | Tier-2 role | Component call sites |
|---|---|---:|
| `preset.body-sm` | `body-sm` | 19 |
| `preset.body-md` | `body-md` | 13 |
| `preset.body-xs` | `body-xs` | 11 |
| `preset.body-lg` | `body-lg` | 3 |
| `preset.heading-sm` | `heading-sm` | 3 |
| `preset.heading-md` | `heading-md` | 3 |
| `preset.heading-lg` | `heading-lg` | 3 |
| `preset.{40,44,48}` | `display-{sm,md,lg}` | 3 each |

---

## 3. Shadows recompute per brand

Each `semantic.effect.box-shadow.*` is composed from geometry primitives
(`primitive.effect.shadow.{offset-x,offset-y,blur,spread}`) and the colour
`semantic.color.shadow.@` through COMPOSE_COLOR alphas. A brand re-tints every
shadow by rebinding that one colour per scheme (Southleft does), and reshapes
them by rebinding `semantic.effect.box-shadow.*` in `effect.json`.

---

## 4. Spacing: what a brand may touch

`semantic.space.{sm,md,lg}` are owned by the density axis
(`tier-02-semantic/axis/density/*.json`). A `:host([density=…])` declaration on
`<al-theme>` outranks the brand bundle's `:root` block, so a brand rebind of
them is dead the moment `density` is written. The rest of the space ladder is
free.

**Rule: a brand set must not rebind `semantic.space.{sm,md,lg}`.**

---

## 5. Axis ownership summary

| Axis | Owns | Where |
|---|---|---|
| `mode` | every token whose value differs between light and dark (most of `semantic.color.*`) | the `[data-al-mode]` blocks of `project/<brand>.css`, built from `tier-02-semantic/color-scheme/<mode>.json` and the brand's `color-scheme/<mode>.json`; `<al-theme>` mirrors `mode` onto itself as `data-al-mode` |
| `density` | `semantic.space.{sm,md,lg}` | `tier-02-semantic/axis/density/` |
| `contrast` | `semantic.color.border.@`, `semantic.opacity.disabled` | `tier-02-semantic/axis/contrast/` |
| `motion` | `semantic.animation.{duration,easing,transition}.*` | `tier-02-semantic/axis/motion/` |
| `shape` | `semantic.border.radius.{action,control,surface,indicator}` | `tier-02-semantic/axis/shape/` |
| `brand` | its tier-1 ramps, plus sparse tier-2 rebinds | `tier-01-primitive/brand/<brand>/`, `tier-02-semantic/brand/<brand>/` |

`shape` and the `motion` role tokens are documented in full in
[`AXES.md`](./AXES.md) — that file, not this section, is the source of truth
for how they compose with `brand` (the "brand-as-recipe" rule).

---

## 6. The brand contract (R3)

A brand differs from Altitude by its **primitives**; the semantic aliases are
shared. `check:token-tiers` enforces every rule marked ✓
(`brand-completeness`, `brand-rebind`; `.altitude/token-grammar.json` § brand).

| Where | What | Tier |
|---|---|---|
| `tier-01-primitive/brand/<brand>/*.json` | whole restated ramps from the brand-owned units: `color.brand.*`, `color.utility.*`, `color.neutral.{light,dark}`, plus any `brandOwned` ramp in the grammar | 1 |
| `tier-02-semantic/brand/<brand>/color-scheme/{light,dark}.json` | colour rebinds, per scheme | 2 |
| `tier-02-semantic/brand/<brand>/{border,effect}.json` | radius, border-width and shadow rebinds (value-keyed primitives cannot be restated, so shape differences are rebinds) | 2 |
| `tier-2/brand/<brand>/typography-primitives.json` | type presets, until #106 turns them into recipe slots | v2 exception (§2) |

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

Re-measured 2026-08-30 from the emitted bundles
(`dist-v5/css/brand/tokens-<brand>-dark.css`) after the v2 restyle — do not
hand-edit these; read them back out of the build.

| | altitude | southleft |
|---|---|---|
| Archetype | general-purpose reference | high-contrast utilitarian |
| Accent ramp | blue | red |
| Type family | Public Sans | **IBM Plex Sans** |
| Body-md size / leading | 16 / 24 | 16 / **20** |
| Radius `@` / `lg` | 6 / 12 | **2 / 4** |
| Border `@` / `md` | 1 / 2 | 1 / **4** |
| Shadow `@` / `md` | raised / overlay | **none / 4** |
| Shadow tint | neutral black | **brand red, zero blur** |
| Space `xxs` / `xs` / `@` | 4 / 8 / 16 | 4 / 8 / 16 |
| Non-colour axes varied | 0 (by design) | typography, radius, border-width, shadow |

southleft varies four non-colour axes — one more than R5's floor of three. It
takes weight (border width + zero radius + hard shadow) and keeps altitude's
spacing ladder, so the two brands read as genuinely different identities
rather than a recolour. The altitude-vs-southleft pair is the weakest at 3 of
5 marker properties (the two share the same spacing ladder), which is still
above `check-brand-distinctiveness.js`'s `MIN_MARKERS = 3` floor.

Rendered side-by-side proof: [`visual-compare/brands.dark.png`](./visual-compare/brands.dark.png),
generated by `scripts/build-brand-compare.mjs` (see §8).

### Webfont decision (Risks #1)

**Superseded 2026-08-30 by the v2 restyle.** `styles/main.scss:11` now fetches
**Public Sans** (the v2 UI face) and **IBM Plex Mono** (the metadata layer:
table column headers, token names, timestamps).

IBM Plex Sans is no longer in the base bundle. southleft still renders it — its
`typography-primitives.json` pins `{font-family.plex}`, a tier-1 primitive added
precisely so the brand could keep its face when `font-family.primary` moved — so
southleft consumers must load it themselves. In this repo
`apps/southleft/src/styles/fonts.css` does that, next to the app's other brand
faces, and `apps/docs/src/styles/docs.css` does the same so southleft-branded
previews resolve correctly. `font-family.secondary` (`Agrandir`) is still
declared-but-not-fetched by the base and is self-hosted by the apps that use it.

Typographic differentiation comes from **size ramp, line-height, weight, and
two system font stacks** (`font-family.mono`, `font-family.editorial`), added
as tier-1 primitives. System stacks give a genuinely different texture —
serif vs. grotesk vs. monospace — with zero bundle cost, no licensing
question, and no FOUT. Procuring a licensed display face is a separate
decision and deliberately not made here.

**Superseded 2026-08-20** (spec `2026-08-20-southleft-example-app`, T2/T4-2).
Southleft owns the Agrandir + IBM Plex license for southleft.com itself, so
the "no licensed webfont" constraint above no longer applies to the
`southleft` brand specifically (it still holds for `altitude`, which loads no
webfont beyond IBM Plex Sans). `tier-2/brand/southleft/typography-primitives.json`
now points its `display` presets (40/44/48) at `{font-family.secondary}`
(Agrandir) and its `body`/`heading` presets at `{font-family.primary}` (IBM
Plex Sans) instead of `{font-family.mono}`; the southleft brand no longer
carries the system-mono texture. The actual font FILES are self-hosted by the
consuming app (`apps/southleft/public/fonts/`, `@font-face` + `font-display:
swap`), not by the library — `styles/main.scss` still fetches nothing beyond
what it always has, so `altitude`-only consumers see zero bundle-cost change.
Also added: southleft's light "paper" mode (`tokens-config.v5.mjs` `brands`
array, `theme-presets.ts` `southleft-light`) — §7's table below predates
this and should be read as the **dark ("ink")** identity only.

---

## 8. Verification

```bash
pnpm --filter @southleft/al-web-components build:tokens
pnpm test:brands        # token-level assertions
pnpm brands:compare     # rendered check + regenerates brands.dark.png
```

`check-brand-distinctiveness.js` enforces, for the built bundles:

- every pair of brands differs on non-colour properties, on at least 3 of the
  5 marker properties (`--al-theme-border-radius`, `--al-theme-space-xs`,
  `--al-theme-space`, `--al-theme-box-shadow`, `--al-typography-preset-body-md`);
- every expressive brand varies at least 3 non-colour axes vs `altitude`;
- `--al-theme-border-radius-xs` is present in every bundle (R4);
- no `--al-theme-typography-*` override appears without a matching
  `--al-typography-preset-*` change (the inert-override smell test);
- `altitude` is byte-identical to the base theme bundle for its mode (R12).

`build-brand-compare.mjs` additionally fails if the two brands do not resolve
to two *distinct* computed `font` shorthands on the same rendered element —
a CSS-variable diff proves the token moved, only a computed style proves it
reached the component. Measured 2026-07-28 (pre-prune) on `al-button`'s label,
read inside the shadow root:

| Brand | computed `font` |
|---|---|
| altitude | `600 16px/24px "IBM Plex Sans", sans-serif` |
| southleft | `600 16px/20px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` |

Same shape on `al-heading` and `al-input`'s field.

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
> against the code on 2026-11-29, after the `brand` attribute was removed
> (2026-09-10, #42): there is no `<al-theme brand>` to widen any more.
>
> **There is no scaffold.** No plop template, no `scripts/*` generator. The MCP
> tool `altitude_generate_theme` is *not* one — it runs an in-memory OKLCH
> solver (`.altitude/AI-THEME.md`) and writes no files, and its raw hex output
> violates rule 1 below anyway. Adding a brand is a hand edit in a handful of
> places.
>
> Precedent to copy: `git show 5575fac` added four brands; `git show 02a0900`
> removed six. The union of those two diffs is the checklist.

### 9.0 Before you start — read these three

1. **§1** — the reachability map. Several obvious overrides change nothing.
2. **§6** — the contract's 8 rules. Rule 1 (reference, never literal),
   rule 7 (`altitude` stays neutral) and rule 8 (`check:dataviz-palette`) are
   gate-enforced.
3. **[`AXES.md`](./AXES.md) §1-2** — a brand look is a *recipe* across axes, not
   one attribute flip, and there are **no per-brand shape/motion files**.

### 9.1 Author the token set

```
libs/al-web-components/styles/tokens-dtcg/tier-2/brand/<brand>/
  colors.json                  # required
  color-primitives.json        # optional — tier-1 role-ramp overrides (§9.1.1)
  borders.json                 # optional
  shadows.json                 # optional
  typography-primitives.json   # optional — tier-1 exception (§2)
  spacing.json                 # optional — theme.space.{xxxs,xxs,xs,@} ONLY (§4)
  mode/light/colors.json       # optional — see 9.2
  mode/dark/colors.json
```

#### 9.1.1 Overriding a role ramp — and the alpha ramp that shadows it

A brand has two ways to recolour. It can repoint the SEMANTIC layer
(`colors.json`, `theme.color.*`) at different stops of the shared ramp, or it can
override the RAMP ITSELF in `color-primitives.json` — declaring
`color.primary.100-900` / `color.neutral.100-900` with its own values, emitted
only into that brand's bundles (`project/<brand>.css`).

Prefer the ramp override. Southleft did the other thing first: it declared a
parallel `color.southleft.*` namespace and pointed its semantics there, which
gave the brand a private vocabulary, duplicated every variable in its Figma file,
and — the part that actually bit — left a component styled against
`color.neutral.600` resolving to the BASE neutral under the brand, because only
tokens explicitly routed through the private names were ever recoloured.

**If you override a ramp, override its alpha ramp too.** `color.<family>.alpha.*`
is a set of hard-coded eight-digit hex literals, NOT a function of the ramp it is
named after, so it does not follow. Southleft repointed `color.primary` to orange
and `--al-color-primary-alpha-500-30` stayed Altitude blue, which surfaced as blue
`border-primary-weak` and `shadow-primary` on an orange brand. The stops that
exist are `primary` at 100/500/900 and `neutral` at 100/300/500/900, each at
10/30/60/80 — derive them from the brand's own values rather than restating them
by hand. A brand that does NOT override a family (Southleft leaves `secondary`
and `tertiary` alone) must leave that family's alphas alone too.

Two ramps are consumed by tier-2 but have no tier-1 default of their own, so a
brand emits them or nothing does — see `theme.border.radius.role-*`.

DTCG shape (`$value`/`$type`), hand-authored — this tree *is* the source, there
is no other one to keep in sync. Copy
`tier-2/brand/southleft/borders.json` for the canonical form:

```json
{ "theme": { "border": { "radius": { "@": {
  "$value": "{border.radius.2}",
  "$type": "dimension",
  "$extensions": { "org.altitude.token": { "cssType": "borderRadius" } }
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
`tokens-config.v5.mjs` globs `tier-2/brand/<brand>/*.json`, so a new file in
that directory is picked up on the next `build:tokens`. The only build file
that must name your brand is the `brands` array (§9.3).

Every value is a `{…}` reference to a tier-1 primitive (§6 rule 1). If the
primitive you need does not exist, add it **additively** to
`tokens-dtcg/tier-1/*.json` — never rename or re-value an existing stop.

**Do not create ANY of these files for `altitude`.** See
`tier-2/brand/altitude/README.md`: `tokens-altitude-{light,dark}.css` is
asserted byte-identical to the base bundles, so any file there fails
`test:brands`. Giving altitude character is a re-scope, not a brand edit.

That directory used to hold a `colors.json` restating base values. It was
deleted in the v2 restyle (2026-08-30) because a mode-AGNOSTIC brand file
cannot mirror a role that became mode-DEPENDENT: its single
`content.primary-weak` line pinned the dark on-primary ink into the light
bundle and outranked the mode axis by specificity (0,3,0 vs 0,2,0). Deleting it
does NOT stop the brand bundles emitting — measured 2026-08-30, both still emit
byte-identical to base from the `include` chain alone. Overriding nothing is the
only form of "mirror the base" that cannot drift.

**No `motion.json`, no `shape.json` — and no gate will stop you.** The file
list above is exhaustive: `shape` and `motion` are brand-agnostic axis mode
files (`tier-2/axis/<axis>/`), never per-brand files ([`AXES.md`](./AXES.md) §2). Writing
`theme.animation.*` into a brand set makes the axes multiply instead of
compose — 2 brands × 3 shapes × 3 motions — which is the exact thing the
six-independent-dials model exists to prevent.

This one is on you: **it is a review obligation, not a checked rule.**
`check-brand-distinctiveness.js` enforces R4, R5, R7 and R12 only
(`:102, :106, :117, :133, :138, :153, :171`) — none of them look at animation
or shape properties — and no script reads `tier-2/brand/**` to validate which
token paths a brand file touched. A brand that overrides motion **builds and
ships silently**. Verified 2026-08-23 (on the brand host partials of the time):
no brand delta contained the string `animation`, and all 13 motion tokens
resolved identically across altitude/southleft × light/dark. That is the state
of an ungated rule, not a guarantee — keep it true.

Contrast this with §9.4's failure mode, which is its mirror image: there, a
brand that does *too little* silently does nothing; here, a brand that reaches
*too far* silently works.

#### The `border-radius-role-*` exception — and an open discrepancy

The rule above is **motion-only**. Shape's role tokens are a different case,
and the difference is not cosmetic:

`southleft/borders.json` defines `theme.border.radius.role-surface`
and `role-action`, and they emit as real declarations in southleft's bundle
(the `:root, [data-al-project='southleft']` block of `project/southleft.css`;
at the time of the measurement below, a `:host([brand='southleft'])` partial).
So a brand setting shape role radii is shipped, working precedent — do not
read the motion rule as forbidding it.

**But it contradicts a stated invariant, and someone should decide which one
is right.** `AXES.md` §2.1/§2.3 (a theme.scss comment until 2026-10) says the shape role tokens have no tier-2
`:root` default and "exist ONLY as the direct `:host` declarations below",
concluding that with no `shape` attribute the fallback wins "so `default` shape
is byte-identical in EVERY brand, not just altitude." That conclusion does not
hold for southleft: with `shape` unset its `role-action` is *present*, so
`var(--role, var(--legacy))` resolves to it rather than to southleft's own
`--al-theme-border-radius`.

Measured 2026-08-23 — computed values at an element inside each brand's
`<al-theme>` on the built site (then selected by the since-removed `brand`
attribute; not re-measured under the per-project bundles):

| brand | `shape` | `role-action` | `role-surface` | legacy radius |
|---|---|---|---|---|
| altitude | unset | *absent* | *absent* | 4px |
| altitude | `pill` | 999px | 999px | 4px |
| altitude | `sharp` | 0px | 0px | 4px |
| southleft | **unset** | **999px** | **4px** | **2px** |
| southleft | `pill` | 999px | 999px | 2px |
| southleft | `sharp` | 0px | 0px | 2px |

Read the `southleft / unset` row against `altitude / unset`: the role tokens
are meant to be absent there. Southleft's actions render at 999px while its own
legacy radius is 2px. Note that `shape="pill"` is a no-op on `role-action`
specifically (999px → 999px) but **not** wholly a no-op — `role-surface` still
moves 4px → 999px. The word "partial" is doing real work.

Two readings, both defensible, not resolved here:

- **Deliberate** — pill actions are southleft's identity, and the `theme.scss`
  comment's "EVERY brand" is simply overstated and should be narrowed.
- **Accidental** — the role entries predate the shape axis and quietly opted
  southleft out of it, in which case they belong in `theme.border.radius.@`/`-lg`
  instead.

Flagged rather than fixed: it is a design call about southleft's identity, not
a docs edit. If you are adding a brand today, the safe path is to express radii
through `theme.border.radius.{@,md,lg}` and leave `role-*` to the `shape` axis —
you get the same look with no invariant to argue about.

### 9.2 The per-mode escape hatch

A brand's top-level `colors.json` is **theme-independent by construction** — the
same file builds against both the light and dark includes, so a value there
resolves the same in both modes and lands in the `:root, [data-al-project='x']`
block of `project/x.css` only. For a value that must flip with `mode` (a neutral
canvas, a paper/ink pair), put it in
`tier-2/brand/<brand>/mode/<theme>/colors.json`; values that differ by mode are
what the bundle's `[data-al-mode]` blocks carry.

The nesting is load-bearing. The top-level glob in `brandSources()`
(`tokens-config.v5.mjs`) is deliberately **non-recursive**; the mode file is
picked up only by its explicit `existsSync` check. Rationale: the comment above
`brandSources()`. Precedent: southleft's light "paper" mode.

### 9.3 The one config edit

`libs/al-web-components/styles/tokens-config.v5.mjs` → the `brands` array in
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

Both are required now. The per-project bundle step (§ 4 of the same file,
"PER-PROJECT BUNDLES") reads `dist-v5/css/brand/tokens-<brand>-light.css` AND
`-dark.css` for every brand in the array and composes them into one
`dist-v5/css/project/<brand>.css`, so a brand with a single entry makes
`build:tokens` throw (`readDeclarations` is a plain `fs.readFile`). The
compile-time `PresetBundle` union in `libs/al-web-components/theme-presets.ts`
lists the same pairs.

### 9.4 Build, then check the emitter actually emitted

```bash
pnpm --filter @southleft/al-web-components build:tokens
ls libs/al-web-components/styles/dist-v5/css/brand/tokens-<brand>-*.css
ls libs/al-web-components/styles/dist-v5/css/project/<brand>.css
```

`project/<brand>.css` is what a page loads; the library build publishes it as
`@southleft/al-web-components/project/<brand>.css`. Open it and check that its
`:root, [data-al-project='<brand>']` block carries your values — a token you
expected to move that still reads the base value is the "silent no-op" of
§9.1.

**`components/theme/theme.scss` needs no edit, and neither does `theme.ts`.**
The theme host carries no palette and has no `brand` attribute; it loads only
the four axis partials. (The emitter still writes `:host([brand])` partials
into `dist-v5/scss/host/`, but nothing has loaded them since 2026-09-10.)

### 9.5 Widen the surfaces that enumerate brands

Anchors, not line numbers — line numbers in this table went stale twice.

| # | File → anchor | Edit |
|---|---|---|
| 1 | `libs/al-web-components/theme-presets.ts` → `export type PresetBundle` | Add the brand × mode pairs the token pipeline actually emits (both, per §9.3). |
| 2 | `libs/al-web-components/theme-presets.ts` → `export const PRESETS` | **Read the `WHY A SEPARATE ARRAY` comment above `SOUTHLEFT_PRESETS` first.** `PRESETS` is the REFERENCE brand only and is what `apps/home/scripts/generate-stats.js` counts as "recipes shipped" — appending a second brand there changes a published number. Give a new brand its own array on the `SOUTHLEFT_PRESETS` pattern and let `ALL_PRESETS` pick it up. |
| 3 | `libs/altitude-mcp/src/lib/tools.mjs` → the `brand` `z.enum([...])` on `altitude_get_tokens` | The enum, plus the prose naming the shipped brands. |
| 4 | `.altitude/visual-compare/harness/<brand>.html` | Copy `southleft.html`, swap the single `<link>` to `tokens-<brand>-<mode>.css`. Then add the column to `harness/index.html`. |
| 5 | `scripts/build-brand-compare.mjs` → `const BRANDS` | Add the brand, so `brands:compare` renders and checks its column. |
| 6 (optional) | `components/theme-switcher/theme-switcher.ts` → the SCSS imports, the `ThemeKey` union, the `BRANDS` array | Only if the deprecated switcher should offer it. Its global-swap path imports legacy `styles/dist/scss/brand/`, **not** `dist-v5`; its scoped path can only set `mode`, because a switcher cannot change the stylesheet the page loaded. |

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
pnpm --filter @southleft/al-web-components test:tokens
pnpm run test:brands            # distinctiveness — see §8
pnpm run brands:compare         # regenerates .altitude/visual-compare/brands.dark.png
pnpm run check:dataviz-palette  # the chart palette, per brand × mode (rule 8)
pnpm run gate:token-usage       # no phantom tokens
node scripts/capture-token-baseline.js   # MANDATORY, same PR — AGENTS.md G8
```

The gate a new brand most often trips is **`test:brands`**: the brand must
differ from *every* other brand on at least 3 of the 5 marker properties, and
vary at least 3 **non-colour** axes vs `altitude`. A colours-only brand fails.
It also fails a `--al-theme-typography-*` override with no matching
`--al-typography-preset-*` change (the inert-override smell test, §2).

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
