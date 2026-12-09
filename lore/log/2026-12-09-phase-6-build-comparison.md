---
title: Phase 6 — Altitude's Style Dictionary config vs Mortar's token-build.js, side by side
---

Phase 6 of [the rebaseline](2026-12-08-rebaseline-on-mortar.md) asks the owner to choose: swap Altitude's token build for Mortar's `token-build.js`, or keep the Style Dictionary config. This note is the side-by-side comparison for that choice. Nothing was swapped or committed.

Grounding: decision/tokens-mirror-mortar ("swapping the build is deferred until the tree matches, and is decided then with the outputs side by side"), decision/dtcg-resolver-is-generated, decision/recipe-slots-are-never-declared, decision/token-names-renamed-with-compat, component/token-architecture-tooling. All are drafts.

**Method (2026-12-09).**
- Altitude: branch `tokens` @ `15da7f3a` (phase 3 done; phase 4 in progress in the main checkout, which doesn't touch the token build). Built in a worktree.
- Mortar: `~/Sites/Mortar/design-system` 0.14.0 @ `d92b50d1`. Its `src/tokens/` was copied to a scratch dir and run there with Mortar's own `node_modules` (Style Dictionary 5.5.0). Mortar itself was not modified.
- Each side's output was loaded into Chromium (Playwright). Every custom property both sides declare was read with `getComputedStyle` in 48 contexts per project:
  - scheme dark/light
  - nested in the opposite scheme, or not
  - each of 10 axis modes
  - the OS reduced-motion setting, with and without `motion=expressive`

  That is 780 names × 48 contexts × 2 projects = 74,880 comparisons.
- Mismatches were then classified: colours by canvas pixel, shadows by their computed `box-shadow`, and the rest by CSS validity.
- Scripts and logs live in `/private/tmp/claude-501/-Users-kelseycahill-Sites-Altitude/071f889f-7192-418a-bfc7-6a77e598a83a/scratchpad/phase6/` (`measure.mjs`, `classify.mjs`, `names.mjs`, `validate.log`, `measure-light.json`, `classified-light.json`). It's a scratch dir, so copy anything you want to keep.

## The fact that frames everything

**Mortar's `token-build.js` is a Style Dictionary v5 build too.** Its `package.json` depends only on `style-dictionary ^5.5.0`, and `scripts/style-dictionary.js` is its SD adapter. So the choice isn't SD versus no SD. It's between two SD configurations:
- Altitude's: one 1,702-line file plus about 520 lines of helpers.
- Mortar's: about 6,000 lines in 17 modules, which also carry a 1,299-line source validator and theme, brand, invert and region machinery.

Swapping means adopting Mortar's build as a vendored fork. Mortar's own ADR 0010 (`src/docs/ADR/0010-whole-system-fork-one-cli.md`) says a fork "keeps no path back to this repository".

## Summary table

| | Altitude SD config (today) | Mortar `token-build.js` on Altitude's tree |
|---|---|---|
| Engine | Style Dictionary 5.4.4 | Style Dictionary 5.5.0 |
| Build code | `tokens-config.v5.mjs` 1,702 + `resolver.mjs` 284 + `brand-model.mjs` 71 + `compat-typography.mjs` 83 + `token-layout.mjs` 79 = **2,219 lines**. Post-steps: `emit-token-types.js` 98, `copy-tokens-to-legacy-dist.js` 74 | `token-build.js` 1,081 + `scripts/*.js` 4,934 = **6,015 lines** (`validation.js` alone is 1,299), + 1,029-line host Tier-4 emitter |
| Runs on Altitude's tree unmodified? | yes | **no**: 2 config errors, then 155 validator findings, then a crash in the recipe utility generator (details below) |
| Build time (3 runs) | 3.99 / 4.02 / 4.34 s (`build:tokens` end to end: 4.3 s) | 3.77 / 3.81 / 3.76 s with utilities shimmed off. Mortar on its own tree (3 themes, accent, appearance, utilities): 23.1 s |
| Output shape | One bundle per design system, `project/<id>.css`. `:root, [data-al-project=id]` holds the default (dark) mode in full, plus `[data-al-mode]` deltas and `[data-al-<axis>]` rules (`tokens-config.v5.mjs:1589-1674`). Unlayered | `tokens.css` (default theme) + `tokens.all.css` + per-theme stylesheets listed in `theme-manifest.json`, selected by `[data-al-theme=…]`. Everything inside `@layer al.tokens.{primitive,semantic,recipe}` (`scripts/config.js:59-64`) |
| Names declared | 1,323: 395 semantic, 385 primitive, **277 `--al-theme-*` + 259 v2 names** (decision/token-names-renamed-with-compat), 7 `--al-scheme-*` window copies | 835: 399 semantic, 387 primitive, **49 recipe** |
| v3 names Altitude has that Mortar lacks | — | **0** |
| Scheme attribute | `data-al-mode` (public API, CLAUDE.md § Theming) | `data-al-color-scheme`, hard-coded (`token-build.js:191, 228, 329`) |
| Default scheme | dark at `:root` (`tokens-config.v5.mjs:1347`) | light. The default scheme's file is emitted under `[data-…-color-scheme="light"]` whatever `colorScheme.default` says (`token-build.js:145`) |
| Axis selectors | `[data-al-<axis>='<mode>']`, plus `='default'` resets and the deprecated motion `full` alias | `[data-al-<axis>="<mode>"]`, no `default` reset rules; contrast is compounded with scheme and theme (region selectors several hundred chars long) |
| Extra Mortar capabilities | — | `invert` scheme; native `color-scheme` property (`native.css`); contrast/region re-declaration (`regions.css`); `theme-manifest.json`; font loaders; brand overlays; `primitive.scale.*` levers; derived shadow composites; Tier-3 utility classes |
| Reduced motion | `@media (prefers-reduced-motion: reduce) { :root, [data-al-motion] {…} }` | Same selector and media query (`buildReducedMotion`) |
| Recipe slots | Never declared; mixins read `var(--al-recipe-x, var(--al-semantic-y))` (decision/recipe-slots-are-never-declared) | **Declared** on `:root` and re-declared on regions ("36 of 49 recipe slots re-declare on a region") |
| Resolver | One per project, `$ref`s the source; only deltas generated (300 KB) | One document with a `theme` modifier; copies every source file into `dist/json/resolver` (1.9 MB on Altitude's tree) |
| Typed / JSON outputs | `tokens.json`, `tokens.d.ts`, `aliases.json`, `axes.json` | `theme-manifest.json` and the resolver only. No flat `tokens.json`, no `.d.ts` |
| Prefix | `al` (constant, `tokens-config.v5.mjs:41`) | `token-build.json` `prefix` → `--al-*`, `data-al-*`, `al.*` layers. Worked first try |

## What breaks when Mortar's build reads Altitude's tree

**Stage 1, policy.** `token-build.json` is Mortar-specific: it names the `accent` scheme, the `appearance` axis and Mortar's theme-owned units. With only `prefix: "al"` changed it stops at `colorScheme.invert maps unknown mode "accent"` (`scripts/config.js:154`). Removing accent and appearance gets past that.

**Stage 2, source validation (155 findings; full list in `validate.log`).** To see all of them, the scratch copy's `fail()` was patched to collect findings instead of throwing at the first.

| Count | Finding | What it means for Altitude |
|---|---|---|
| 40 files | no inherited `ai.intent` metadata | Altitude's per-token guidance is in `org.altitude.token` (`usage`, `cssProperties`). Mechanical conversion. |
| 1 | `semantic.border.radius.indicator` is `number` in `shape.default.json`, `dimension` in `shape.sharp.json` | **A real Altitude source defect.** Fix it regardless of the build choice. |
| ~60 | `semantic.effect.box-shadow.*` and `semantic.animation.transition.*` are raw composites referencing semantics; `semantic.color.shadow.box.*` aliases semantics | Mortar authors shadows as geometry groups and derives the composites (`scripts/shadow-composites.js`); a Tier-2 value may reference only primitives. This is the "shadow geometry" work deferred to phase 5. |
| 3 | `primitive.animation.duration` step gaps (400→600→800→1200) | Mortar's ramp rule; Altitude keys durations by milliseconds. |
| 1 (crash) | `tier-01-primitive/scale.json` missing | Mortar requires the `primitive.scale.*` levers (deferred to phase 5). |
| 1 | `theme: default contains no overrides` | Altitude's `theme.default.json` restates nothing by design (component/token-architecture-tooling § Gotchas). Mortar's default theme must re-bind semantics. |
| 1 | `theme: southleft writes 16 path(s) a runtime axis owns` (shape radius roles, text-size line heights) | Mortar's "no second writer" rule. Southleft would have to move the ramps the axes alias, not the roles, which may change values. |
| ~40 | southleft says nothing about `color.brand.secondary`, the `color.utility.*` ramps, font slots, space, radius, … | Theme completeness: author each unit or list it under `com.figma.ui.theme.inherits`. Mechanical. |
| 5 | `themes.owns` names `font-family.tertiary` and `fallback.*`, which Altitude doesn't have | Policy edit, or add fallback primitives (see font-family below). |
| 1 (crash) | typography preset `body-xs` is missing font-weight, letter-spacing, text-transform | Altitude's `recipe.typography.<role>.<size>.<weight>.*` isn't Mortar's preset shape. Phase 3 planned "typography styles become Mortar's 15", which isn't done. |

**Stage 3, generation.** `scripts/recipes.js:682` throws `Missing required token: recipe.surface.background.color`. The utility and Sass-mixin generators hard-code Mortar's recipe set (surface/appearance, canvas, motion), which Altitude only gets in phase 5.

To get CSS to compare, the scratch copy was then shimmed:
- the validator collects findings instead of throwing;
- the utilities and recipe mixins are skipped (Altitude wears recipes through its own `gen-recipe-mixins.mjs`);
- `tier-03-recipe/typography.json` is set aside.

With those shims it builds. The shims are measurement scaffolding, not a proposal.

**Leak that Mortar's own gate catches.** `--al-semantic-animation-transition-*: [object Object];` appears 16 times in `tokens.all.css`. Altitude's transition composites aren't a shape Mortar's transforms render. Unshimmed, `validateGeneratedArtifacts` (`scripts/validation.js:1075`) fails the build on this. Altitude's build doesn't emit transitions at all.

## Measured values (Chromium)

Run against Mortar built with `colorScheme.default: "light"`. Every context sets the scheme explicitly on `<html>`, so the default doesn't matter there. The dark-default run is covered below.

| Class | Comparisons | Names | Verdict |
|---|---|---|---|
| Identical text | 37,536 | — | equal |
| Equal through a real CSS property (rem vs px, `calc(x * 1)`) | 28,084 | — | equal |
| Same colour, different form (`rgba(255,255,255,.1)` vs `color-mix(in srgb, #ffffff 10%, transparent)`) | 3,648 | 38 | equal |
| Same shadow, different form | 388 | 6 | equal |
| `ease`/`linear` vs their `cubic-bezier()` | 296 | 5 | equal |
| **Subtotal equal** | **69,952 (93.4%)** | | |
| Altitude leaves undeclared, Mortar declares the default (motion and shape role tokens with no axis attribute; component/token-architecture-tooling § Gotchas) | 952 | 13 | Mortar is better |
| `letter-spacing` `1` vs `0.01em`; radius `50` vs `50%` | 1,536 | 16 | **Mortar invalid CSS**: it doesn't read `org.altitude.token.cssType` (decision/percent-tracking-is-a-number) |
| `'Public Sans'` vs `Public Sans, sans-serif` | 1,536 | 16 | **Mortar drops the generic fallback**: Altitude's `font-family/generic` transform (`tokens-config.v5.mjs:324`); Mortar expects `font-family.fallback.*` primitives Altitude doesn't have |
| text-size small/large: type roles don't move | 524 | 24 | **Mortar regression**: its `textSizeOnly` filter (`scripts/filters.js:73-81`) emits only the ladders, so the role restatements the phase-2 note says Altitude needs are dropped |
| `--al-primitive-color-transparent`: `rgba(0,0,0,0)` vs `#000000` | 192 | 2 | **Mortar renders alpha-0 colour objects opaque.** Probably worth reporting upstream |
| Shadow differs: the transparent bug inside shadows, and southleft's flat `box-shadow` override lost inside a nested scheme | 188 | 5 | Mortar regression (a source-shape mismatch: Mortar themes re-point geometry, not composites) |

**Nested schemes.**
- Altitude: phase 2's fix (write a semantic-to-semantic alias as its target's text) holds. No nested failures beyond the known baseline entries.
- Mortar (light default): also correct. It solves the same `var()`-chain problem differently, by re-declaring derived semantics on `:root [data-al-color-scheme]` (`regions.css`) and contrast regions.
- Mortar with `colorScheme.default: "dark"`, which Altitude needs: **3,446 colour mismatches**. A dark region nested in light keeps the light values, because `token-build.js:145` emits the default scheme's file under the literal `light` selector. Altitude's dark default can't be expressed without patching the build or moving Altitude to light-by-default.

**Reduced motion.** Both let the OS setting win over every `data-al-motion` mode, with the same selector. One minor difference: under OS-reduce plus `motion=expressive`, Altitude keeps the expressive easing curve (durations are 0 either way).

## Downstream that reads the build's outputs

- 104 source files (excluding `.md`) under `libs/`, `apps/`, `scripts/` and `.github/` reference build output paths or files: `styles/dist(-v5)/`, `tokens.json`, `tokens.d.ts`, `axes.json`, `aliases.json`, `css/project/<id>.css` and `styles/resolver/`. They include:
  - the MCP (`libs/altitude-mcp/src/lib/{tokens,paths,token-resolve,resources}.mjs`)
  - the docs (`apps/docs/src/lib/{tokens,motion,token-tiers,…}.mjs`)
  - `apps/southleft`, `theme-switcher.ts`, the CLI validator, `theme-engine` tests
  - the digest, `emit-token-types.js`, and the gates
- **Gates tied to Altitude's output shape:**
  - `check:token-equivalence` and `capture-computed-tokens.mjs` read `project/*.css` and `axes.json`.
  - `check:resolver` expects one resolver per project.
  - `check:token-legacy` needs every v2 name in every bundle.
  - `check:dataviz-palette` and `check:palette-contrast` read the per-project bundles.
- **Independent of the build, so they survive either way:**
  - `gen-recipe-mixins.mjs` (reads the recipe source through `recipe-model.mjs`)
  - `emit-component-tokens.mjs` (compiles component SCSS)
  - the Figma variable plan (reads the source through `token-variables.mjs`)

## What a swap would have to port or patch into Mortar's build

1. **The v2 compatibility names**: 543 names (277 `--al-theme-*` + 259 v2 + 7 scheme copies). decision/token-names-renamed-with-compat keeps them through v3, and `check:token-legacy` enforces it. Mortar has no alias mechanism. A swap before v4 needs a post-step that appends them.
2. **Dark default**: patch `token-build.js:145`, or change Altitude's default (owner decision; it repaints every consumer that sets no mode).
3. **`data-al-mode`**: patch the hard-coded `color-scheme` attribute, or rename the public API with a codemod across the docs, SSR, `<al-theme>`, apps and the MCP.
4. **The project-bundle model**: "a design system is a stylesheet", `[data-al-project]`, and two systems on one page all have to be rebuilt as post-steps over `tokens.css` and the theme stylesheets. The alternative is switching consumers to `data-al-theme`.
5. **`cssType`-aware transforms**: letter-spacing as em, `%` radius, generic font fallbacks, alpha-0 colours.
6. **Altitude's text-size role restatements**, or a source restructure so the roles alias the ladders.
7. **`[data-al-*='default']` reset rules** and the motion `full` alias.
8. **Cascade layers**: Mortar wraps tokens in `al.tokens.*` and adds `al.components` and `al.utilities`. Altitude's declared order is `al.reset, al.base, al.theme, al.component, al.override`, and its tokens are unlayered today. Layered tokens lose to any unlayered custom property an app sets, which is a behaviour change.
9. **Recipe slots**: Mortar declares them. That contradicts decision/recipe-slots-are-never-declared. Pick one and record a decision.
10. **`tokens.json`, `tokens.d.ts`, `aliases.json`, `axes.json`** for the 104 readers.
11. **The resolver's shape**: Mortar copies files where Altitude uses `$ref`. The `$ref` form was amended in because copying grew the bundle by 3 MB and failed bundle-budget (decision/dtcg-resolver-is-generated).

## Cost estimate (estimates, not measurements)

**Swap.**
- *Source conformance:* 3–5 agent-days beyond what phase 5 already plans. Most of the 155 findings are phase 3–5 work anyway (shadow geometry, levers, appearance and surface recipes, Mortar's 15 typography styles). The rest is mechanical: `ai.intent` conversion, southleft completeness.
- *Build patches 1–11:* 5–8 agent-days, plus four owner decisions (dark default, `data-al-mode`, project bundles vs `data-al-theme`, layered tokens) and one recorded decision (recipe slots).
- *Downstream and gates:* 3–5 agent-days. `check:token-equivalence` would show intentional drift and need a re-baselined allowlist.
- *Total:* about 2–3 weeks, plus a v3-wide consumer-visible change if items 2–4 and 8 are taken rather than patched.
- *Ongoing after the swap:* Altitude carries a fork of about 6,000 lines with local patches. Mortar's build changed in 69 commits between 2026-09-01 and 2026-12-02 (11 since 2026-11-01, +424/−279 lines), so pulling upstream means re-applying the patches each time.

**Keep the SD config.**
- *Now:*
  - about 0.5 day to fix the `indicator` `$type` defect;
  - about 0.5 day to delete the dead `:host` partial emission (`tokens-config.v5.mjs:1377-1578`, writing `scss/host/*`, which `copy-tokens-to-legacy-dist.js:37` skips and `components/theme/theme.scss` no longer `@use`s since #42 and #117).
- *Ongoing:*
  - Each Mortar build capability Altitude wants is a hand port, about 0.5–2 days each, as phases 1–3 did with `token-value.mjs` and the vendored schemas. Candidates: the invert scheme, native `color-scheme`, `theme-manifest.json`, derived shadow composites, levers.
  - Parity drift with Mortar is caught at the source level (`check:token-tiers`, `check:dtcg`) and in the browser (`check:token-equivalence`, `check:resolver`), not by a shared build.

## Blockers to a swap today

- Mortar's build can't run on Altitude's tree without phase 5 (surface/appearance and canvas recipes, shadow geometry, levers) and Mortar's typography preset shape (`scripts/recipes.js:682`, the `body-xs` preset crash).
- The dark default is wrong for nested light→dark regions without a patch (`token-build.js:145`).
- The v2 compat names must survive v3 and Mortar can't emit them.
- `data-al-mode` and the per-project bundle are public API.

## Recommendation (the decision is the owner's)

**Recommendation:** keep Altitude's Style Dictionary config for v3. Fix the two defects this comparison surfaced (the `indicator` `$type`, and the dead `:host` partials). Port Mortar's source validator rules into `check:token-tiers` as the parity mechanism; that's cheap, and it would have caught the `$type` defect.

Reconsider the swap at v4, when the v2 aliases go:
- if Altitude's tree then passes Mortar's `validateTokenSources` with only a policy file, and
- if the owner has chosen to adopt `data-al-color-scheme`, `data-al-theme` and layered tokens.

At that point most of the porting list above disappears.

The reasons:
- Both builds are Style Dictionary, so a swap buys no engine.
- On the 780 names both builds emit, the values are already identical in 93.4% of 74,880 browser comparisons. Most of the rest are Mortar regressions on Altitude-specific conventions rather than Altitude defects.
- A swap today needs Altitude-only patches in at least 11 places of a 6,000-line fork that changes upstream every week or two.

## Progress
- 2026-12-09: comparison done (this note). Nothing swapped or committed. Waiting on the owner's decision.
