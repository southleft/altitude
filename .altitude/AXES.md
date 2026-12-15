# Preset axes — six token-driven axes, and the brand-as-recipe rule

> **Scope.** The six theming axes — `brand`, `mode`, `density`,
> `contrast`, `shape`, `motion` — and how each is expressed as DTCG tokens.
> Five are `data-al-<axis>` attributes that any element can carry, selected by
> rules in the project stylesheet; `<al-theme>` exposes them as typed props and
> mirrors each onto its host (since 2026-12-07, #117, lore
> decision/axes-are-data-attributes). `brand` stopped being one on 2026-09-10
> (#42): a design system is now the stylesheet the page loads,
> `@southleft/al-web-components/project/<id>.css`, so "brand" below means that
> stylesheet's token set, never an attribute.
> `shape` and `motion` were added by spec `2026-08-20-token-axes-expansion`,
> modeled on southleft/figma's "Hyper Token" collections (Shape, Motion,
> Appearance). Since 2026-10 density/contrast/motion/shape are mode files
> rather than hand-written CSS (§2); since v3 they live under
> `styles/tokens/tier-02-semantic/<axis>/` and name `semantic.*` paths
> (`--al-semantic-*`). The v2 role names (`--al-theme-border-radius-role-*`,
> `--al-theme-animation-duration-role-*`, …) are legacy: still emitted beside
> their successors, never written in new code. The
> motion system built on the motion axis is [`MOTION.md`](./MOTION.md).
> Companion to [`BRANDS.md`](./BRANDS.md) (what a `brand` may override) and
> [`TOKENS.md`](./TOKENS.md) (the pipeline itself).

## 1. The rule: a brand LOOK is a recipe, never one attribute flip

A themed subtree has six axes: `brand` (the system stylesheet the page
loads), and the five `<al-theme>` attributes `mode`, `density`, `contrast`,
`shape`, `motion`. Each is independent — setting one never implies or
constrains another — and every combination is legal. A **preset**
(`libs/al-web-components/theme-presets.ts`) is nothing more than a named tuple
of these six values. There is no seventh "preset" concept anywhere in the token
layer, the emitter, the DTCG source, or the component API; the tuple lives in
`theme-presets.ts` and nowhere else.

(Presets were surfaced as a Storybook toolbar dropdown until **2026-08-25**,
when Storybook was retired. The module moved from `.storybook/presets.ts` to
`libs/al-web-components/theme-presets.ts` and survived because the story fixture
and `apps/home`'s stats generator read it; the toolbar itself has no successor.)

The corollary, and the rule this file exists to state plainly:

> **A brand's identity is brand + mode + density + shape + motion, together.
> Never characterize a brand — or design a new one — by flipping a single
> attribute.**

A brand is not "the brand with 2px corners"; it is the brand PLUS whichever
density/shape/motion values its preset carries, because an
archetype (`.altitude/BRANDS.md` §7) is expressed by the COMBINATION of a
type ramp, a radius scale, AND a spacing choice together. Naming only the
radius would describe a different, thinner idea. See §3 for three worked
recipes that make new combinations (pill+expressive, sharp+compact,
reduced-motion+strong-contrast) without touching a single brand file.

## 2. Six axes, all token-driven — and orthogonal, not combinatorial

All six `<al-theme>` axes are now DTCG tokens. `brand` and `mode` were already
token bundles (the per-project stylesheet, `[data-al-color-scheme]`). Since
2026-10 the other four — `density`, `contrast`, `motion`, `shape` — are too:
the literal declarations that used to be hand-written in
`components/theme/theme.scss` now come from **mode files**, and theme.scss
carries no axis value at all. Since 2026-12-07 (#117) every axis is emitted the
same way: `[data-al-<axis>='…']` rules in each project bundle, after the mode
blocks, so `<section data-al-density="compact">` works with no component.

```
styles/tokens/tier-02-semantic/<axis>/
  density/   density.default.json (default)   density.compact.json   density.comfortable.json
  text-size/ text-size.default.json (default) text-size.small.json text-size.large.json
  contrast/  contrast.weak.json   contrast.strong.json   (default = the colour scheme)
  motion/    motion.default.json (default)   motion.reduced.json   motion.expressive.json
  shape/     shape.default.json (default)    shape.sharp.json      shape.pill.json
```

One directory per axis, one file per attribute value. Every file of an axis
names the same token paths (the paths of the custom properties it sets, e.g.
`semantic.space.sm` → `--al-semantic-space-sm`), so a canvas tool can import
each directory as ONE variable collection whose modes are the files. The file
root carries `$extensions["org.altitude.axis"] = { axis, attribute, mode, default }`.
Exactly one mode per axis is `default: true`, except contrast, whose default
is the colour scheme itself (Mortar's `defaultSource`), so it has no default file. Each emitted rule declares the
v3 name and, beside it with the same value, the v2 name from
`.altitude/token-rename-map.json`.

The axis directory is deliberately outside every `:root` build
(`tier-02-semantic/*.json` is a non-recursive glob): an axis is a scoped
override, and two of them carry role tokens that must never get a `:root`
default (§2.3).

### 2.0 How a mode file becomes CSS

`styles/tokens/token-build.mjs` ("`<al-theme>` axes") resolves each mode file
against the dark `:root` sources and writes:

| Output | What it is |
|---|---|
| `styles/dist/css/project/<id>.css` (each project bundle) | The `[data-al-<axis>='…']` rules for all four axes, after the `[data-al-color-scheme]` blocks. Until 2026-12-07 density, motion and shape were `:host([…])` partials loaded by theme.scss; they worked only on an `<al-theme>` and were serialized into its DSD template. |
| `styles/dist/axes.json` → published `dist/css/axes.json` (`@southleft/al-web-components/axes.json`) | The manifest: per axis, its modes, the default, every token's resolved value in every mode (CSS name, DTCG path, `$type`, whether it is emitted), and the exact rules emitted. Baselined by `.altitude/baselines/tokens/snapshot.json`. |

What a mode file cannot say — which selector a mode is written under, and in
what order — lives in the emitter's `AXES` table, because order is
load-bearing (§2.2). The table today:

| Axis | Rules, in source order | Default mode emits |
|---|---|---|
| density | `[data-al-density='default']`, `[data-al-density='compact']`, `[data-al-density='comfortable']` | the `:root` ladder, as an explicit reset |
| contrast | document rules in every project bundle (§2.5): `:where([data-al-contrast='weak'\|'strong']) [data-al-color-scheme]`, `[data-al-contrast='default']`, `[data-al-contrast='weak']`, `[data-al-contrast='strong']` | nothing — the colour scheme is the default; `default` is an explicit reset |
| motion | `[data-al-motion='default']` (and the deprecated alias `[data-al-motion='full']`), `[data-al-motion='reduced']`, `[data-al-motion='expressive']`, then `@media (prefers-reduced-motion: reduce) :root, [data-al-motion]` (reduced's durations only) | `default` |
| shape | `[data-al-shape='default']`, `[data-al-shape='sharp']`, `[data-al-shape='pill']` | role tokens back to `initial` (absent, §2.3), or to the project's own value where a brand sets one |

An UNSET axis inherits ("no opinion"); only an explicit `default` resets. The
OS reduced-motion rule now matches the document root as well as any element
with a motion attribute, so a page with no attribute anywhere honours it (before
#117 it applied only inside an `<al-theme>`).

A token can override how it is emitted with
`$extensions["org.altitude.axis"].css`:

- `"initial"` — emit the guaranteed-invalid value so the component's
  `var(--role, var(--legacy))` fallback resolves. `$value` then records what
  that fallback resolves to, so an importer still sees a real value.
- `"omit"` — emit nothing; the property inherits or falls back. Used by every
  `shape/default` token, pill's `indicator`, and the motion `transition`
  composites (design-tool data, see `.altitude/MOTION.md`).

`generate:token-metadata` preserves this extension verbatim.

**Guards in the build** (each fails `build:tokens`): a mode file on disk with no
`AXES` entry or vice versa; a non-default mode with no rule (it could never
apply); zero or two default modes; a default mode whose plain value differs
from what `:root` emits (this replaced the "MUST track tier 2" comment the
motion block used to carry); a value that is neither a literal nor one whole
alias; and motion use cases that disagree with the `al-motion-transition()`
mixin. `check-css-layers.js` fails if an axis partial reappears or theme.scss
loads one, and `gate:token-usage` counts the axis declarations through
`axes.json`.

**Importer contract.** Collection = `tokens/tier-02-semantic/<axis>/<axis>/`;
mode = file name; default = the file whose root extension says `default: true`;
variables = the token paths, named by the usual `--al-<path>` rule (`@` is
dropped). Every mode names every path; a token marked `css: "omit"` is
emitted as nothing, so "the base value applies", and its `$value` is importer
data. Contrast modes alias other background rungs (`{semantic.color.background.weaker}`),
which an importer resolves per colour-scheme mode, as in Mortar's
`rebindsWithinColorScheme`. Values resolve against the default brand in dark mode. Durations are DTCG `duration` strings (`0.2s`), easings DTCG
`cubicBezier` arrays, transitions DTCG `transition` composites.

### 2.0.1 Why no per-brand axis files

A brand's files (`tier-01-primitive/theme/theme.<brand>.json` and
`tier-01-primitive/theme/theme.<brand>.json`, the brand contract in `BRANDS.md` §6) have
no `shape` or `motion` file and never should: adding one would make
the axes multiply (2 brands × 3 shapes × 3 motions = a combinatorial file
explosion) instead of compose. The axis rules are brand-agnostic by
construction — a direct `:host` declaration beats inheritance whatever the
brand — and only the FALLBACK path is brand-aware. Six axes stay six
independent dials. (The `:host([brand][mode])` blocks that once sat on the
0,3,0 specificity ceiling were removed with the `brand` attribute on
2026-09-10; the palette is the project stylesheet now.)

### 2.1 Shape (`<al-theme shape="default|sharp|pill">`, or `data-al-shape` on any element)

Four ROLE tokens, one per usage category a component's border-radius falls
into:

| Role (v3) | v2 name (legacy) | Meaning | Components that read it (2026-12-04) |
|---|---|---|---|
| `--al-semantic-border-radius-action` | `--al-theme-border-radius-role-action` | buttons, interactive controls | button, link, breadcrumbs-item, pagination-item |
| `--al-semantic-border-radius-control` | `--al-theme-border-radius-role-control` | form control boxes | checkbox, radio, range, toggle-button, menu-item, side-nav, side-nav-item, link |
| `--al-semantic-border-radius-surface` | `--al-theme-border-radius-role-surface` | containers | card, popover, dropdown-panel, menu, tooltip, toast, alert, accordion, table, calendar, date pickers, stat, file-upload, chart-element, range, side-nav-item |
| `--al-semantic-border-radius-indicator` | `--al-theme-border-radius-role-indicator` | avatars, badge dots | avatar, badge, skeleton, stepper-item |

`default` (no `shape` attribute) is intentionally NOT "the role tokens at
their own baseline value" — **the role tokens have no `:root` definition in
the base bundle.** A wired component reads:

```scss
border-radius: var(--al-semantic-border-radius-action, var(--al-semantic-border-radius));
```

With no `shape` set, `--al-semantic-border-radius-action` is genuinely
absent from the cascade, so the CSS fallback (`var()`'s second argument)
resolves — the SAME per-brand token the component read before it adopted the
role token. That token is already brand-aware, so `shape="default"` costs
nothing: every brand renders byte-identical to before — except a brand that
sets a role token itself (southleft rebinds `action` and `surface` in
`tier-01-primitive/theme/theme.southleft.json`; `BRANDS.md` §9.1 records the
contradiction). `shape/default.json` still gives each role a `$value`
(`{primitive.border.radius.6}`, Altitude's `semantic.border.radius.@`, or
`.round` for `indicator`) marked `css: "omit"`, so an importer has a default
column; the real fallback is chosen per call site.

`sharp` and `pill` set the role tokens directly, using
`{primitive.border.radius.0}` / `{primitive.border.radius.999}` (`999px`,
clamped by the CSS `border-radius` algorithm to a true stadium — deliberately
NOT `primitive.border.radius.round`, which is `50%` and draws an ellipse on
anything that isn't square).

`indicator` (avatar, badge dot) is left out of `pill` (`css: "omit"`): those
elements already resolve to `50%`, and layering a 999px pill radius on an
already-circular element is a no-op. `sharp` DOES square `indicator` (a square
avatar is a legitimate shape statement at the brutalist end of the axis).

### 2.2 Motion (`<al-theme motion="default|reduced|expressive">`, or `data-al-motion` on any element)

Seven tokens per mode — the un-roled pair and five ROLE tokens — plus four
use-case composites (`.altitude/MOTION.md`):

| Token (v3) | v2 name (legacy) | Meaning |
|---|---|---|
| `--al-semantic-animation-duration` / `-long` | `--al-theme-animation-duration` / `-long` | the un-roled pair, and the roles' fallback |
| `--al-semantic-animation-duration-fast` | `--al-theme-animation-duration-role-fast` | micro-interactions |
| `--al-semantic-animation-duration-base` | `--al-theme-animation-duration-role-base` | typical transitions |
| `--al-semantic-animation-duration-slow` | `--al-theme-animation-duration-role-slow` | large surface open/close |
| `--al-semantic-animation-easing-standard` | `--al-theme-animation-timing-role-standard` | default easing |
| `--al-semantic-animation-easing-emphasized` | `--al-theme-animation-timing-role-emphasized` | emphasis easing |

Components read `var(--al-semantic-animation-duration-base, var(--al-semantic-animation-duration))`
and `var(--al-semantic-animation-easing-standard, var(--al-semantic-animation-easing))`.
(The `al-motion-transition()` mixin in `styles/core/mixins/motion.scss` still
interpolates the v2 role names as its first `var()`; it works because the axis
rules declare both.)

| Mode | Durations (un-roled pair; fast/base/slow) | Easing roles |
|---|---|---|
| `default` | 0.2s / 0.4s; roles `initial` → fall back to the pair | `initial` → fall back to `semantic.animation.easing.@` |
| `reduced` | all `0s` | `initial` (moot at 0s) |
| `expressive` | 0.2s / 0.4s; roles 0.3s / 0.6s / 0.8s | `primitive.animation.easing.spring` |

OS `prefers-reduced-motion` wins over every mode, as in Mortar (its
`reducedMotionMode`): the media rule comes last and both its branches are
0,1,0, so it beats any `[data-al-motion='…']` rule. `expressive` is a
decorative upgrade, never a licence to override the user's OS preference.
`full`, Altitude's name for `default` before Mortar's, is a deprecated alias
kept until v4; since 2026-12-08 it no longer opts out of the OS preference
(lore decision/tokens-mirror-mortar).

**Every explicit motion value asserts the COMPLETE token set**, even where a
value equals the default. Custom properties inherit, so a nested `<al-theme>`
that declared only part of the set would silently adopt the rest from its
ancestor. Before this was made complete, `reduced > full` stayed frozen at 0s
(the documented accessibility opt-back-in was inert under any nesting),
`expressive > full` kept the ancestor's spring curves, and `reduced >
expressive` animated on the role tokens but stayed frozen on the legacy pair.
An UNSET `motion` still inherits deliberately: absent means "no opinion".

Role tokens reset with `initial`, not a concrete value: it computes to the
guaranteed-invalid value, so `var(--role, var(--legacy))` takes its fallback —
precisely the "genuinely absent" state §2.3 requires. The legacy pair cannot do
that (`unset` on a custom property means `inherit`, i.e. the ancestor's zero),
so `full` restates it from tier 1; the build checks that restatement equals
`:root`. (A `verify-motion-axis.mjs` script was written to prove the nesting
cases in a browser, but it targeted Storybook stories that no longer exist and
could not run as written; it was deleted on 2026-11-29. No live check covers
these nesting cases.)

### 2.3 Why role tokens have no tier-2 `:root` default

(Written in v2 names. In v3 the same rule holds for
`semantic.border.radius.{action,…}` and `semantic.animation.{duration,easing}.<role>`;
a brand rebind in `tier-01-primitive/theme/theme.<brand>.json` is a `:root` declaration
on purpose, which is the southleft exception in `BRANDS.md` §9.1.)

The first draft gave role tokens a tier-2 default that SELF-REFERENCED the
brand-aware legacy token (e.g. `theme.border.radius.role.action:
{theme.border.radius.@}`, i.e. `--al-theme-border-radius-role-action:
var(--al-theme-border-radius)` in `:root`). It looked right in the generated
CSS text and it is wrong: a browser resolves an INHERITED custom property's
`var()` reference ONCE, at the element that declares it — `:root` — and what
inherits down the tree is the already-resolved VALUE, not a live formula
that re-evaluates per descendant. Every brand's scope (then
`<al-theme brand="x">`; today a `[data-al-theme="x"]` subtree, which hits the
same rule) would therefore inherit `:root`'s own (altitude) resolution of
`--al-theme-border-radius`, silently discarding the brand's own override.

Proven live, not just reasoned about: with the self-referencing draft,
`getComputedStyle(host).getPropertyValue('--al-theme-border-radius-role-action')`
read a stale value on the then-current `<al-theme brand="southleft">` while
`--al-theme-border-radius` on the SAME host correctly read the brand's own
value — the role token had gone brand-blind. (Motion's role tokens happened to
be safe with the same pattern, because no brand touches `theme.animation.*` —
but the same fallback pattern applies to both for one predictable rule.)

The fallback pattern (`var(--role-token, var(--legacy-token))`) sidesteps
the whole class of bug. The role token only ever gets a value from a DIRECT
`[data-al-shape=…]` / `[data-al-motion=…]` declaration — never through
inheritance-of-a-formula — so it is either genuinely absent (fallback wins) or
freshly, directly asserted (role token wins). This is also why the axis mode
files sit outside every `:root` build, and why a `default`-mode role token's
`$value` is importer data, never emitted.

### 2.4 Density (`<al-theme density="default|compact|comfortable">`, or `data-al-density` on any element)

Mortar's and Figma's density. The axis owns the WHOLE spacing ladder
(`semantic.space.3xs` … `4xl` and the unsuffixed default) and the control
heights (`semantic.size.height.sm`, `@`, `lg`):

| Mode | Spacing | Control heights |
|---|---|---|
| `default` | the `:root` ladder (restated under `[data-al-density='default']`) | 32 / 40 / 48px |
| `compact` | every rung one primitive step down (16 → 12, 20 → 16, 8 → 6 …) | one step down: 24 / 36 / 40px |
| `comfortable` | every rung one primitive step up (16 → 20, 20 → 24, 8 → 10 …) | unchanged, as in Mortar |

"One step" is one rung of `primitive.space` / `primitive.size`, so the
spacing keeps its rhythm: before 2026-12-04 the axis moved only `sm`, `md`
and `lg`, so under `compact` `md` (8px) fell to the size of `xs` and a
`gap="lg"` rendered smaller than a `gap="md"`. Modes before then were
`compact`, `cozy` (tighter than the default) and `comfortable` (the default);
`cozy` is gone and `comfortable` is now roomier than the default.

A nested host inherits density; `density="default"` resets a region.

### 2.5 Contrast (`<al-theme contrast="weak|default|strong">`, or `data-al-contrast` on any element)

Mortar's and Figma's surface window. The neutral background ladder runs one
way in each scheme — lighter toward `weaker` in light, darker toward `weaker`
in dark — and contrast slides the window `weak`, `@`, `strong` one rung along
it; `weaker` and `stronger` never move:

| Mode | weak | @ | strong |
|---|---|---|---|
| `weak` | weaker | weak | @ |
| default (unset) | weak | @ | strong |
| `strong` | @ | strong | stronger |

**Layers slide from their scheme's own rung** (2026-12-14). Surfaces read
`semantic.color.layer.{base,raised,overlay,control}`, and each colour scheme
places them on the ladder itself: dark puts the page on `weak` and cards on `@`,
light puts the page on `@` and cards, overlays and controls on `weaker`
(white). A layer token in the contrast files carries
`$extensions["org.altitude.axis"].slide`, so a mode moves it one rung from
wherever its scheme put it, clamped at the ends
(`styles/tokens/scripts/model-contrast.mjs`): light cards stay white under
`weak` and step to `weak` under `strong`. Each scheme block declares the slid
value as `--al-scheme-color-layer-<layer>-<mode>`, and the contrast rules alias
it; the DTCG resolver computes the same slide per scheme.

It is a surface control, not an accessibility mode. Until 2026-12-04 the axis
was `normal | more`, where `more` raised disabled opacity to 1 and drew
borders in `currentColor`; that mode was removed with no replacement (owner
decision: match Mortar exactly), and disabled content stays at 0.4.

**Emitted into every project bundle,** like every axis since #117. Contrast
was the first: the rungs it moves are declared by the bundle's `[data-al-color-scheme]`
blocks, and a document rule on an element beats that element's own `:host`
rules, so a `:host([contrast])` rule would be inert on any theme host carrying a
mode (measured 2026-11-29 for the old `more` mode). Its rules live in
`project/<id>.css`, after the mode blocks, on `[data-al-contrast]`.

**Scheme-resolved copies.** A mode re-points rungs at each other
(`weak` → `weaker`, `@` → `weak`), and custom properties substitute `var()`
where they are declared, so aliasing the live rungs would slide two steps.
Every scheme block therefore also declares `--al-scheme-color-background`,
`-weak` and `-strong` (the colour scheme's own rungs), and the rules alias
those. Rule order and selectors, all (0,1,0) so an element's own value wins:

1. `:where([data-al-contrast='weak'|'strong']) [data-al-color-scheme]` re-asserts the
   window inside a nested scheme region, in that region's values.
2. `[data-al-contrast='default']` resets to the scheme's own rungs.
3. `[data-al-contrast='weak']`, `[data-al-contrast='strong']`.

The emitter fails the build if any bundle's resolved ladder stops running one
way. `scripts/verify-contrast-axis.mjs` (`pnpm test:contrast-axis`) measures
the painted colours in both schemes, on a host with a mode, on a plain
element, and when nested, and since #117 measures density, shape and motion
the same way (host prop, bare attribute, nested inherit, `default` reset).

## 3. Recipe presets — RETIRED 2026-08-25

This section used to document three named "recipe" presets
(`altitude-dark-playful`, `altitude-dark-brutalist`, `southleft-dark-calm`) that
demonstrated the six axes composing. **They no longer exist**, and nothing
replaced them.

They were entries in `.storybook/presets.ts`, whose only consumer was the
Storybook toolbar dropdown. When Storybook was retired on 2026-08-25 the module
moved to `libs/al-web-components/theme-presets.ts` and was reduced to the brand ×
mode pairs its two surviving readers actually need — the story fixture's render
axes and `apps/home`'s "recipes shipped" count. What ships today is four pairs
with no extra axes:

| array | ids |
|---|---|
| `PRESETS` | `altitude-light`, `altitude-dark` (`DEFAULT_PRESET_ID` is **dark**, not `PRESETS[0]`) |
| `SOUTHLEFT_PRESETS` | `southleft-light`, `southleft-dark` |
| `ALL_PRESETS` | all four |

The claim §1 makes is unaffected: a preset is still nothing but a named tuple of
axis values, and composing `shape` / `motion` / `density` / `contrast` still costs
no brand file, component variant, or CSS bundle — you write the attributes on
`<al-theme>` directly. There is simply no curated list of example combinations
any more.

## 4. AI theme engine (`theme-engine/`)

`engine.ts`'s `buildTheme()` already derives a `RADIUS_SCALES` /
`MOTION_SCALES` tuple per personality (`personalities.ts`) and writes it as
primitive overrides (`--al-border-radius-N`, `--al-animation-duration-N`).
This spec APPENDS (does not change any exported signature) a second set of
writes, using the SAME already-computed tuple, into the role token names
— so an AI-derived theme drives `shape`/`motion`-wired components exactly as
if an authored `shape`/`motion` preset had. The engine names all of these in
v2 terms; `theme-engine/v3-names.ts` adds each v3 successor
(`--al-primitive-border-radius-N`, `--al-semantic-border-radius-action`, …)
with the same value, because components read the v3 names (`AI-THEME.md`). Because `apply.ts` writes the AI
palette as literal (already-resolved) inline values directly onto every live
`<al-theme>` element, none of the inheritance/self-reference trap in §2.3
applies here: an inline literal value inherits correctly as-is, and an inline
declaration on `<al-theme>` itself always outranks its own `:host` rules —
consistent with the documented "AI theme stacks on top of the preset" behavior.
(That behavior was demonstrated by `.storybook/with-preset.ts` and
`.storybook/manager.js`; both went with Storybook on 2026-08-25. The cascade
reasoning above is a property of the CSS, not of those files, so it still holds
— there is just no longer a decorator you can read it off.)

(The engine moved out of `.storybook/ai-theme/` to `libs/al-web-components/
theme-engine/` on 2026-08-23 so it is actually built, declared and exported;
the file names referenced above are unchanged, only their directory is.)

`role.control` and `role.surface` both take the personality's `lg` radius
stop (matching the fallback every wired component reads); `role.duration.fast`
and `role.easing.emphasized` reuse the closest existing personality stop
rather than inventing a value with no design input behind it — the
personality scales don't carry a distinct "extra fast" duration or a second
easing curve today.

## 5. Tests

> **The preset-parity checker was deleted with Storybook on 2026-08-25** (it
> drove two running Storybooks through every preset and compared their toolbars,
> host attributes and computed brand tokens). Nothing replaced it, so the
> shape/motion assertions described below are **no longer executed anywhere**.
> Kept as the record of what was proved and how. `pnpm test:brands`,
> `pnpm test:scoped-theming` and `pnpm test:contrast-axis` are the axis-related
> checks that still run; since #117 `test:contrast-axis` also measures density,
> shape and motion in a browser.

The retired checker — `AXES` included `shape` and
`motion`; the per-preset computed-style comparison added `radiusRoleAction`
(host) and `buttonRadius` (the real, rendered `al-button` border-radius,
proof the fallback chain reaches an actual component, not just the host's
own custom property) plus `durationRoleSlow`. The token snapshot
is generic (byte/name/value stability over whatever the pipeline emits) and
needed no axis-specific change — only a rebaseline
(`.altitude/baselines/tokens/snapshot.json`) for the five new tier-1 leaves
(`--al-border-radius-pill`, `--al-animation-duration-{1,3}`,
`--al-animation-timing-{emphasized,spring}`).

**Axes as tokens (2026-10).** Moving density/contrast/motion/shape into
`tokens/tier-02-semantic/<axis>/` (since v3, `tier-02-semantic/<axis>/`) was verified as a no-op on the shipped CSS: the
compressed compile of `components/theme/theme.scss` is byte-identical before
and after, and every pre-existing file under `styles/dist/` is unchanged.
The token snapshot moved only by the new `axes.json` manifest (it is
mirrored into `styles/dist/`, so the snapshot now baselines every axis value
in every mode). `pnpm test:scoped-theming` and `pnpm test:contrast-axis`
exercise the emitted rules in a browser; for motion and shape the byte-identical
compile is the evidence.
