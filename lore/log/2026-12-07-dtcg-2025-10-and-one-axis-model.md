# DTCG 2025.10 and one axis model

_2026-12-07 · Working notes, not a source of truth. Anything that should outlive this task belongs in components/, decisions/ or concepts/._

Grounding: feature/token-architecture-v3, component/token-architecture-tooling, decision/theme-axes-follow-mortar, decision/extend-token-pipeline, decision/brands-restate-tier-1. No canon docs conflict. Reference: Mortar `design-system` ADR 0006 (resolver is a generated face), ADR 0008 (one token model, every face proven), `src/docs/DTCG-2025-10.md`, `src/tokens/scripts/{resolver,token-value}.js`, `src/scripts/check-resolver.mjs`.

Owner ask (2026-12-07): one `data-al-*` model for all five axes (#117); tokens in proper DTCG 2025.10 format with resolvers; old token-structure docs updated.

## Measured today
- 47 source files in `styles/tokens-dtcg/`. Values are pre-2025.10 syntax: 225 hex strings, 120 `"0px"` dimensions, `"0s"` durations, 26 `number` as strings, `fontWeight` `"Regular"`, shadow `x`/`y`, non-standard types `letterSpacing`, `textDecoration`, `other`, and 3 `%` letter-spacing rungs.
- Style Dictionary 5.4.4 (latest 5.8.0) reads 2025.10 colour objects but cannot read a resolver document (style-dictionary#1590, still open).
- 14 files read `$value` directly, plus `tokens-config.v5.mjs`.
- Axes: `mode`/`contrast` are `[data-al-*]` rules in the project bundle; `density`/`motion`/`shape` are `:host([…])` rules inside `<al-theme>` (`tokens-config.v5.mjs:825`).

## Plan (each phase lands green on its own)
1. **One axis model (#117).** Density, motion and shape emit as `[data-al-density|motion|shape='…']` rules in each project bundle; `<al-theme>` mirrors all five props as `data-al-*`. Proof: scoped-theming, contrast-axis, axis equivalence contexts unchanged in value; a bare `<section data-al-density="compact">` compacts.
2. **Shared value reader.** `scripts/lib/token-value.mjs` reads both syntaxes (Mortar's `token-value.js`); every `$value` consumer and the SD transforms go through it, so the syntax flip is one change.
3. **2025.10 value syntax in the source,** staged by `$type`: color objects, `{value, unit}` dimensions and durations, JSON numbers, fontWeight numbers, shadow `offsetX`/`offsetY`, only the 13 spec types. Non-standard families get a named route (closed vendor list, isolated in `*.vendor.json` in the published resolver). Legacy v2 roots (`typography.preset.*`, `theme.*`) are compat, excluded from the resolver and the strict check; #111 removes them.
4. **Generated resolver.** The build emits `dist/json/tokens.resolver.json` (+ strict copies under `dist/json/resolver/`): sets primitive, semantic, recipe; modifiers color (scheme × contrast as one orthogonal modifier, as Mortar), density, motion, shape, project. What the spec cannot say goes in `$extensions["org.altitude.resolver"]`, never a value.
5. **Proof.** `check:dtcg` validates the strict copies against the vendored 2025.10 schemas; `check:resolver` resolves a covering matrix of inputs with an independent engine (Terrazzo) and compares with the compiled CSS under the same `data-al-*` attributes.
6. **Docs.** TOKENS.md, TOKEN-ARCHITECTURE.md, AXES.md, BRANDS.md, CLAUDE.md § Design Tokens / Theming, MIGRATION.md, llms, the theme guidance, lore decisions.

## Owner calls (settled 2026-12-07)
- Resolver: generated face (decision/dtcg-resolver-is-generated).
- `%` tracking: number + cssUnit (decision/percent-tracking-is-a-number).

## Progress
- 2026-12-07: owner chose the generated resolver and the number-plus-cssUnit route for percent tracking (lore decisions dtcg-resolver-is-generated, percent-tracking-is-a-number).
- 2026-12-07: Phase 1 (#117) built. Density, motion and shape emit as `[data-al-*]` rules in each project bundle; `<al-theme>` mirrors all four axis props; theme.scss carries no axis CSS; the React `ALTheme` wrapper is a plain `createComponent`. New behaviour: explicit `default` resets density and shape (the guidance always claimed it; no rule existed), and the OS reduced-motion rule also matches the document root. Proof: check:token-equivalence 0 drift beyond the allowlisted data-viz retune, test:contrast-axis gained 8 browser checks for density/shape/motion, test:scoped-theming, SSR spec (its `:host([contrast=more])` assertion had been failing since 2026-12-04), React tests and wrapper contract, test:component-tokens (after rebuilding the stale story fixture). No changeset: #111 writes the v3 major.
- 2026-12-07: owner chose the standard composed-colour form (Format §7.3) over keeping COMPOSE_COLOR (decision/no-alpha-primitives amended).
- 2026-12-07: Phases 2-3 built. `cli/lib/token-value.mjs` (Mortar's reader, plus `legacyLeaf()`); the build preprocessor and the Figma index render through it. The 41 v3 files converted by a one-off script (not committed): 225 colours, 113 dimensions, 26 numbers, 28 composed colours, 11 shadows, 12 transitions, 9 font-family arrays, 4 weights, tracking and `round` radius to number + cssUnit, italic/text-decoration to vendor `string`, ease/linear to cubicBezier. Every file in dist-v5/ and styles/dist/ byte-identical to the pre-conversion build (axes.json's indicator role type aside: dimension -> number, intended). Found on the way: generate:token-metadata would have dropped `cssUnit`; the Figma weight variables need style names, not numbers; the docs printed `[object Object]` for motion transitions in llms-tokens.txt.
- 2026-12-07: Phases 4-5 built. One resolver per project (not a project modifier: brand scheme rebinds would overlap `color`). check:dtcg passes against the vendored official schemas (found and fixed: a stray `comment` key on focus-ring, now `$description`). check:resolver: Terrazzo vs Chromium over 2 x 162 inputs, 0 mismatches; the checker's own mapping needed the build's name rules (leading minus dropped) and the alias-chain cssUnit. Terrazzo 2.9 does not resolve an alias to a literal 0; followed and counted. Added @terrazzo/parser ^2.9.0 (devDependency, as Mortar).
- 2026-12-07: v2 roots deleted (typography to the recipe tier, compat presets synthesised; breakpoints to semantic.size.breakpoint; inverse removed). Then one folder per brand: Southleft's 54 overlays moved beside its ramps in tier-01-primitive/brand/southleft/ (Mortar theme layout). Owner kept value-keyed primitives over Mortar's step keys and kept Southleft's rung re-mappings as overlays (analysis: only 3 of 54 could become ramp restatements). Build output byte-identical.
