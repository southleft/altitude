/**
 * Shared, hand-audited data for the token `$extensions` metadata pipeline:
 *   - scripts/generate-token-metadata.mjs (writes styles/tokens-dtcg/**.json)
 *   - scripts/check-token-metadata.mjs    (gate — uuid stability, replacement integrity)
 *   - scripts/codemod-deprecated-tokens.mjs (consumes `replacement` to find/fix call sites)
 *
 * Spec: 2026-08-22-token-debt-and-machine-readable-metadata (R7/R8/R9).
 *
 * Every table below is one of exactly three kinds, and the kind matters —
 * it is what keeps this data honest at 552+ tokens instead of fabricated:
 *
 *   1. STRUCTURAL — `TYPE_CSS_PROPERTIES` / `TYPE_CSS_PROPERTY_ROOTS` /
 *      `otherTypeCssProperties()`. An authored `cssType` legally maps to a
 *      fixed set of CSS properties. This is a fact about the TYPE, not
 *      invented per token, and not claiming any token is ACTUALLY used on
 *      every property
 *      in its list (that's what the observed-usage corroboration in
 *      generate-token-metadata.mjs checks separately).
 *
 *   2. FAMILY-LEVEL — `FAMILY_USAGE_RULES`. Authored once per family (the
 *      immediate parent path shared by a set of sibling tokens — e.g. every
 *      token under `theme.color.background` is one family) and inherited by
 *      every member. ~72 families across ~552-555 tokens is the number the
 *      spec itself estimates as tractable; per-token prose at that count is
 *      not. A family with nothing distinctive to say is OMITTED, not filled
 *      with boilerplate — `generate-token-metadata.mjs` falls back to no
 *      `org.primer.llm` extension at all rather than synthesizing one.
 *
 *   3. VERIFIED LIFECYCLE — `KNOWN_LIFECYCLE`. A short, closed list of
 *      individually-checked deprecations, each carrying the evidence that
 *      makes it true (cross-referenced against a `check-token-usage.mjs`
 *      run and the actual `styles/dist/` artifacts, both re-verified when
 *      this file was written — see the `reason` field on each entry).
 *      Nothing is marked deprecated by pattern-matching a family; every
 *      entry here was looked up individually. `replacement` values are
 *      dot-paths that MUST resolve to a real token — enforced by
 *      `check-token-metadata.mjs`.
 */

'use strict';

// ---------------------------------------------------------------------------
// 1. STRUCTURAL — type -> legal CSS surface
// ---------------------------------------------------------------------------

/**
 * Concrete CSS property names for the PUBLIC `cssProperties` allow-list
 * (`$extensions["com.salesforce.styling"].cssProperties`).
 *
 * Keyed by the AUTHORED `cssType`
 * (`$extensions["org.altitude.token"].cssType`), NOT by DTCG `$type`.
 * That is deliberate and load-bearing: DTCG's `$type` vocabulary is coarse by
 * design — `sizing`, `spacing`, `borderRadius`, `borderWidth`, `fontSizes` and
 * `lineHeights` all collapse into `dimension` — so keying this table on `$type`
 * would strip 163 of 555 tokens of any usable allow-list. See
 * `scripts/lib/dtcg-token.mjs` for the two-types-per-token model.
 *
 * The keys below ARE the `cssType` vocabulary. Adding a key here is what makes
 * a new `cssType` value legal.
 */
export const TYPE_CSS_PROPERTIES = {
  color: [
    'color',
    'background-color',
    'background',
    'border-color',
    'border',
    'outline-color',
    'outline',
    'box-shadow',
    'fill',
    'stroke',
    'text-decoration-color',
    'caret-color',
    'accent-color',
    'text-stroke',
    'scrollbar-color',
  ],
  sizing: ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height'],
  spacing: ['margin', 'padding', 'gap', 'row-gap', 'column-gap', 'grid-gap', 'top', 'right', 'bottom', 'left', 'inset'],
  borderRadius: ['border-radius'],
  // Includes the border-SIDE shorthands (not just the `border-width` longhand):
  // `border-top: <width> solid <color>` is completely standard CSS, and real
  // usage confirms it — see the honesty audit in the spec's verification
  // section (accordion-panel, banner, dialog, tabs, command-palette and
  // others all set a border-width token on `border-top`/`border-bottom`/
  // `border-block-start` etc., not the bare `border-width` property).
  borderStyle: ['border-style', 'outline-style', 'border', 'outline'],
  borderWidth: [
    'border-width',
    'outline-width',
    'border',
    'border-top',
    'border-right',
    'border-bottom',
    'border-left',
    'border-block',
    'border-block-start',
    'border-block-end',
    'border-inline',
    'border-inline-start',
    'border-inline-end',
    'outline',
  ],
  boxShadow: ['box-shadow'],
  fontSizes: ['font-size', 'font'],
  lineHeights: ['line-height', 'font'],
  fontFamilies: ['font-family', 'font'],
  fontWeights: ['font-weight', 'font'],
  fontStyle: ['font-style', 'font'],
  opacity: ['opacity'],
  letterSpacing: ['letter-spacing'],
  textDecoration: ['text-decoration'],
  typography: ['font'],
};

/**
 * Broader ROOT match used only internally, to corroborate observed usage
 * (a component writing `border-top-color: var(--al-theme-color-...)` should
 * count as within-allow-list for a `color` token even though
 * `border-top-color` is not spelled out in the concrete list above). Never
 * written to the public extension — that stays the concrete list, which is
 * the honest, reviewable surface.
 */
export const TYPE_CSS_PROPERTY_ROOTS = {
  color: ['color', 'background', 'border', 'outline', 'box-shadow', 'fill', 'stroke', 'text-decoration', 'caret-color', 'accent-color'],
  sizing: ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'flex-basis', 'inset'],
  spacing: ['margin', 'padding', 'gap', 'top', 'right', 'bottom', 'left', 'inset'],
  borderRadius: ['border-radius'],
  borderWidth: ['border-width', 'outline-width'],
  borderStyle: ['border-style', 'outline-style'],
  boxShadow: ['box-shadow'],
  fontSizes: ['font-size', 'font'],
  lineHeights: ['line-height', 'font'],
  fontFamilies: ['font-family', 'font'],
  fontWeights: ['font-weight', 'font'],
  opacity: ['opacity'],
  letterSpacing: ['letter-spacing'],
  textDecoration: ['text-decoration'],
  typography: ['font'],
};

/**
 * `cssType: "other"` is the escape hatch (animation duration/timing/distance,
 * z-index): unlike every other cssType it cannot be resolved without also
 * knowing the token's path.
 */
export function otherTypeCssProperties(pathStr) {
  if (pathStr.includes('animation.duration')) return ['animation-duration', 'transition-duration'];
  if (pathStr.includes('animation.distance')) return ['transform'];
  if (pathStr.includes('animation.timing') || pathStr.includes('animation.easing')) return ['animation-timing-function', 'transition-timing-function'];
  if (pathStr.includes('animation.transition')) return ['transition'];
  if (pathStr.startsWith('z-index') || pathStr.startsWith('primitive.z-index')) return ['z-index'];
  return [];
}
export function otherTypeCssPropertyRoots(pathStr) {
  if (pathStr.includes('animation.duration')) return ['animation-duration', 'transition-duration'];
  if (pathStr.includes('animation.distance')) return ['transform'];
  if (pathStr.includes('animation.timing') || pathStr.includes('animation.easing')) return ['animation-timing-function', 'transition-timing-function', 'animation', 'transition'];
  if (pathStr.includes('animation.transition')) return ['transition'];
  if (pathStr.startsWith('z-index') || pathStr.startsWith('primitive.z-index')) return ['z-index'];
  return [];
}

// ---------------------------------------------------------------------------
// 2. FAMILY-LEVEL — org.primer.llm usage rules, authored once per family
// ---------------------------------------------------------------------------

const TIER1_SCALE = (label) =>
  `Tier-1 ${label} primitive scale. Has no design meaning of its own, only its position in the ` +
  `ramp — consumed exclusively through tier-2 semantic aliases (theme.*). Do not read one of ` +
  `these directly from component code.`;

const v3Ramp = (ramp, purpose) =>
  `Tier-1 primitive "${ramp}" colour ramp backing the ${purpose} role: 25 (lightest) to 900 (darkest), ` +
  `no gaps. Rungs marked org.altitude.ramp.generated are derived from their authored neighbours by ` +
  `scripts/tokens/gen-color-ramps.mjs. Private: never emitted and never read by component code; a ` +
  `tier-2 semantic token aliases it, so a brand restating the ramp repaints every role.`;

const v3Neutral = (scheme) =>
  `Tier-1 primitive neutral ramp for the ${scheme} colour scheme: 0 (lightest) to 1000 (darkest), no ` +
  `gaps. Every ${scheme}-scheme semantic token aliases this ramp and no other neutral, so the ${scheme} ` +
  `scheme's surfaces, ink and rules can be retuned without moving the other scheme. Rungs marked ` +
  `org.altitude.ramp.generated are derived by scripts/tokens/gen-color-ramps.mjs. Private: never emitted.`;

/*
 * DATA-VISUALIZATION PRIMITIVES. The values are the validated data-viz
 * reference instance (lightness band, chroma floor, adjacent-pair separation
 * under protanopia/deuteranopia, normal-vision floor, contrast against the
 * surface — checked per mode). Re-run scripts/check-dataviz-palette.mjs after
 * changing any of them or any brand's primary: categorical slot 1 IS the
 * primary, so a brand retune can break the set without touching these files.
 */
const datavizRamp = (hue) =>
  `Tier-1 primitive data-visualization ramp "${hue}", 50 (lightest) to 900 (darkest), on the one ` +
  `lightness ladder every data-viz hue shares (blue's ten rungs define it). The categorical and ` +
  `sequential steps charts use are authored and validated (scripts/check-dataviz-palette.mjs); ` +
  `rungs marked org.altitude.ramp.generated fill the ladder. Private: charts read ` +
  `theme.color.dataviz.*, which picks the step for the current mode and keeps the validated slot order.`;

const brandDelta = (brand, ramp) =>
  `Tier-2 BRAND delta: the "${brand}" override of the tier-1 ${ramp} ramp. Lives in ` +
  `tokens-dtcg/tier-2/brand/${brand}/ and is emitted only into that brand's scoped ` +
  `\`:host([brand=${brand}])\` partial — it does not exist in the base :root bundle. Never read ` +
  `directly; the semantic layer above it is identical to the base brand's.`;

const typographyRole = (role, size) =>
  `Tier-2 semantic type-scale entry: the "${role}" role at "${size}" size, in regular, medium, ` +
  `semibold and bold weights (italic and underline sub-variants are authored but never emitted). ` +
  `Emitted as a \`font\` shorthand plus a -letter-spacing companion. Apply it through the ` +
  `typography Sass mixins in styles/core/mixins/typography.scss, which set both, rather than ` +
  `reading the bare custom property in component CSS.`;

const typographyPreset = (size) =>
  `Tier-1 composite preset at ${size}px: bundles fontFamily/fontWeight/fontSize/lineHeight/` +
  `letterSpacing/textDecoration for one physical size. Referenced only by tier-2 ` +
  `theme.typography.* role aliases (body/heading/display) — never read directly by component code.`;

/** family dot-path -> usage string. Omit rather than pad — see file header. */
export const FAMILY_USAGE_RULES = {
  // ---- tier-1 primitive scales (structural rule, parameterized by role) ----
  'primitive.animation.duration': TIER1_SCALE('motion-duration') + ' Keyed by milliseconds (duration.200 is 0.2s).',
  'primitive.animation.easing': TIER1_SCALE('easing-curve'),
  // PRUNED 2026-09-02 (307106f0 folded them into the theme layer, so these
  // families no longer exist in the tree): `base`, `icon`, `layout.max-width`,
  // `space`, `theme.layout.width`. A rule matching nothing is dead weight that
  // reads as documentation; generate-token-metadata.mjs now warns about them.
  'box-shadow': TIER1_SCALE('elevation') + ' Composite (x/y/blur/spread/color). The colour sub-value is resolved and baked into each emitted value at build time, so a theme.color.shadow token cannot retint a shadow at runtime.',
  breakpoint: TIER1_SCALE('breakpoint') + ' Consumed by al-scss-vars as Sass breakpoint() function inputs, not as CSS custom properties — do not expect a `--al-breakpoint-*` var() reader.',
  'primitive.typography.font-family': TIER1_SCALE('font-family') + ' `primary` is the v2 UI face (Public Sans); `mono` leads with IBM Plex Mono and carries the metadata layer (table headers, token names, timestamps). `plex` exists so the southleft brand can keep IBM Plex Sans after `primary` moved — it is not a face for new work.',
  'primitive.typography.font-size': TIER1_SCALE('font-size'),
  'primitive.typography.font-style': TIER1_SCALE('font-style') + ' Only `italic`; the italic presets name it, and they are authored but never emitted.',
  'primitive.typography.font-weight': TIER1_SCALE('font-weight'),
  'primitive.typography.letter-spacing': TIER1_SCALE('letter-spacing') + ' Percentage-authored (Figma’s %); DTCG has no type that fits a percentage-of-font-size dimension, so this family is left deliberately untyped rather than mislabelled `dimension` — see .altitude/TOKENS.md.',
  'primitive.typography.line-height': TIER1_SCALE('line-height'),
  'primitive.opacity': TIER1_SCALE('opacity') + ' Keyed 0-100, valued 0-1. The contrast axis switches semantic disabled opacity between primitive.opacity.40 (normal) and .100 (more).',
  'primitive.typography.text-decoration': TIER1_SCALE('text-decoration') + ' Only the -underline typography presets carry a non-none value, and every emitter filters the -italic and -underline presets out of its output, so no emitted token references this family.',
  'primitive.z-index': TIER1_SCALE('stacking-order') + ' 0-1000 in steps of 100, plus top and bottom.',

  // ---- tier-1 color ramps ----
  //
  // RENAMED 2026-09-02. Three commits moved the ramps and every key in this
  // block missed the move: 87863eb0 renamed the hue-named ramps to ROLE names,
  // de6f51ff renumbered them to 100-900 and retired the `color.brand.*`
  // namespace, 307106f0 folded the base/space/icon/layout primitives into the
  // theme layer. The old keys (`color.brand.blue`, `color.neutral.dark`,
  // `color.shadow`, `color.transparent.dark`, `base`, `icon`, `space`,
  // `layout.max-width`, …) matched nothing afterwards, so 19 families / 184
  // tokens got NO `org.primer.llm.usage` at all — and the generator dropped
  // them without a word. `generate-token-metadata.mjs` now FAILS on an
  // unmatched family, so this block can no longer rot quietly.
  'primitive.space': TIER1_SCALE('space') + ' Value-keyed (space.16 is 16px), no gaps. Every semantic space token and density mode aliases it.',
  'primitive.size': TIER1_SCALE('size') + ' Value-keyed (size.40 is 40px): control heights, icon sizes, max-widths, chart and header heights.',
  'primitive.border.radius': TIER1_SCALE('border-radius') + ' Value-keyed (radius.8 is 8px); 999 is the pill, round is 50%.',
  'primitive.border.width': TIER1_SCALE('border-width') + ' Value-keyed (width.1 is 1px).',
  'primitive.border.style': TIER1_SCALE('border-style') + ' The CSS border-style keywords a semantic border style may alias.',
  // v3 primitives (.altitude/TOKEN-ARCHITECTURE.md § Tier 1). Private: never
  // emitted, resolved into the semantic tokens of each project bundle.
  'primitive.color.brand.primary': v3Ramp('brand.primary', 'brand-primary'),
  'primitive.color.brand.secondary': v3Ramp('brand.secondary', 'brand-secondary'),
  'primitive.color.utility.danger': v3Ramp('utility.danger', 'error/destructive'),
  'primitive.color.utility.info': v3Ramp('utility.info', 'informational'),
  'primitive.color.utility.success': v3Ramp('utility.success', 'positive/confirmation'),
  'primitive.color.utility.warning': v3Ramp('utility.warning', 'caution'),
  'primitive.color.neutral.light': v3Neutral('light'),
  'primitive.color.neutral.dark': v3Neutral('dark'),
  'primitive.color':
    'Tier-1 fully-transparent colour (primitive.color.transparent). Exists so a semantic token can alias ' +
    '"no fill" instead of hard-coding `transparent`. Private: never emitted.',

  // ---- tier-1 data-visualization primitives ----
  'primitive.color.data-viz.aqua': datavizRamp('aqua'),
  'primitive.color.data-viz.blue': datavizRamp('blue'),
  'primitive.color.data-viz.green': datavizRamp('green'),
  'primitive.color.data-viz.magenta': datavizRamp('magenta'),
  'primitive.color.data-viz.orange': datavizRamp('orange'),
  'primitive.color.data-viz.red': datavizRamp('red'),
  'primitive.color.data-viz.violet': datavizRamp('violet'),
  'primitive.color.data-viz.yellow': datavizRamp('yellow'),

  // ---- tier-1 brand deltas (tier-2/brand/southleft) ----

  // ---- tier-1 typography presets ----
  'typography.preset.body-xs': typographyPreset(12),
  'typography.preset.body-sm': typographyPreset(14),
  'typography.preset.body-md': typographyPreset(16),
  'typography.preset.body-lg': typographyPreset(18),
  'typography.preset.heading-sm': typographyPreset(20),
  'typography.preset.heading-md': typographyPreset(24),
  'typography.preset.heading-lg': typographyPreset(36),
  'typography.preset.display-sm': typographyPreset(40),
  'typography.preset.display-md': typographyPreset(44),
  'typography.preset.display-lg': typographyPreset(48),

  // ---- tier-2 semantic color roles ----
  'theme.color.background': 'Fill colour for a surface (button, card, panel, badge background). Legal CSS surface: background-color, background. Members: neutral on weak / default / strong / bold (default is the card surface, weak the page canvas); each hue role (primary, secondary, tertiary, info, success, warning, danger) on faint → weak → default → strong → bold; inverse-default and inverse-strong; transparent weak / default / strong; disabled-default. disabled-default and inverse-strong are DEPRECATED — see their `com.atlassian.token` entries; disabled state is expressed with theme.opacity.disabled, not a colour swap.',
  'theme.color.body': 'Tier-3 theme-level alias: the page canvas background, aliasing theme.color.background.neutral-weak. One member per mode (light/dark).',
  'theme.color.border': 'Border/divider colour. Legal CSS surface: border-color, border, outline-color. Members: neutral on weak / default / strong / bold (strong is the form-control boundary and clears 3:1 against the surface; weak and default are decorative hairlines); each hue role (primary, secondary, tertiary, info, success, warning, danger) on faint → weak → default → strong → bold; inverse-default; disabled-default. At contrast="more" neutral-default becomes currentColor. disabled-default is DEPRECATED — see its `com.atlassian.token` entry; disabled state is expressed with theme.opacity.disabled.',
  'theme.color.content': 'Text/icon foreground colour. Legal CSS surface: color, fill, stroke. Members: neutral on default / weak / faint; each hue role (primary, secondary, tertiary, info, success, warning, danger) on faint → weak → default → strong → bold, where <hue>-weak is the ink painted ON background.<hue>-default (a button or badge label), not a muted tint of the hue; inverse-default and inverse-strong; disabled-default, the disabled label colour.',

  // ---- tier-2 data visualization (charts) ----
  'theme.color.dataviz.categorical': 'Series identity colours for charts, slots 1-8. Assign them IN ORDER to series 1..N — never cycled, never skipped, and never re-assigned when a filter hides a series (colour follows the entity, not its rank). Slot 1 is the brand primary (color.primary.500 in both modes); a brand whose primary shares a hue family with another slot restates that slot (southleft: slot 2 is blue, not orange). A 9th series never gets a new colour: fold the remainder into "Other" (theme.color.dataviz.muted) or split the chart into small multiples. The slot ORDER is what makes the set colour-blind safe: every ADJACENT pair is validated per mode for stacked segments, grouped bars and neighbouring lines. Charts where any two marks can touch (scatter, bubble, maps) are validated for slots 1-3 only, so cap them at three series. In light mode slots 3-5 measure below 3:1 against the card surface (on the page canvas some brands add slot 2), so a chart that uses them shows direct labels or its data-table view; scripts/check-dataviz-palette.mjs holds this list to the measured values. Mark colour only: values, labels and legend text use theme.color.content.* tokens.',
  'theme.color.dataviz.sequential': 'Magnitude ramp in one blue hue: sequential.1 is the lowest value, sequential.5 the highest. Each mode takes its own steps so the low end recedes toward the surface (light: pale to deep; dark: deep to pale). Use it for heatmaps, choropleths and other continuous scales, and, on a card surface, for discrete ordered marks such as funnel stages or tiers: adjacent steps are at least 0.06 apart in OKLCH lightness and the step nearest the surface clears 2:1 on the card (on the light page canvas it does not, so ordinal marks belong on a card). Never for series identity (use categorical) and never for signed values (use positive / negative).',
  'theme.color.dataviz': 'Polarity and de-emphasis mark colours for charts. positive: gains, up candles, bars above a baseline. negative: losses, down candles, bars below it. Each resolves to the same tier-1 step as theme.color.content.success-default / danger-default in that mode, so a mark and its delta text agree. The pair is NOT colour-blind safe on hue alone (under deuteranopia it falls to the 6-8 ΔE floor band), so always pair polarity with a sign, arrow or shape cue such as hollow vs filled candles. muted: a neutral gray for the "Other" bucket, a comparison or previous-period series, and de-emphasised marks; it clears 3:1 on the card and page surfaces in both modes. Use these when a series MEANS gain or loss and categorical for plain series, never both in one chart. Mark colour only: text uses theme.color.content.* tokens.',

  'theme.color.inverse': 'Tier-2 inverse neutral scale (100-900) — the neutral ramp read from the OPPOSITE end to the current mode, so a surface can be deliberately inverted (dark card on a light page, light tooltip on a dark one) without a component hard-coding which physical ramp end that is. Legal CSS surface: color, background-color, border-color. Nine members per mode.',
  'theme.color.header': 'Tier-3 theme-level alias for an app-header background: background.neutral-strong in light mode, background.neutral-default in dark. <al-header> does not read it — the component paints var(--al-header-background, var(--al-theme-color-background-neutral-default)) — so to retint a header set its --al-header-background hook, for example to var(--al-theme-color-header-background).',
  'theme.color.shadow': 'Shadow tint colours (default, dark, light, neutral and the primary / secondary / tertiary hues) that the box-shadow composites embed. The token build resolves the tint and bakes it into each --al-box-shadow-* value, so reading or overriding one of these through var() does not retint a shadow at runtime.',
  'theme.icon': 'Icon box sizes, xs through xxxl plus the unsuffixed default. Legal CSS surface: width, height (set together on <al-icon>).',
  'theme.layout.height': 'Fixed shell height. header: the app-header bar, read by <al-header> as the fallback of its min-block-size. Chart plot heights live one level down, in theme.layout.height.chart, and sparkline heights in theme.layout.height.sparkline. Legal CSS surface: height, min-height, block-size.',
  'theme.layout.height.chart': 'Plot height for charts at their sm / md / lg sizes: the drawing area (marks plus axes and tick labels), not the heading, legend or data-table view around it. sm suits compact cards and side panels, md is the default card chart, lg a hero chart such as a price chart with a volume pane. Legal CSS surface: height, block-size, min-height.',
  'theme.layout.height.sparkline': 'Height of the word-sized trend line drawn by <al-sparkline> at its sm / md sizes: sm (24px) sits inside a table row or beside a value in running text, md (40px) under a stat value or in a KPI tile. The whole box is the line, so there is no axis or label area inside it. Never a chart plot height (that is theme.layout.height.chart). Legal CSS surface: height, block-size, min-height.',
  'theme.layout.max-width': 'Content-measure scale (xs, sm, prose, md, lg, the unsuffixed default, xl, xxl), read by <al-layout variant="constrained"> for its size steps. Legal CSS surface: max-width.',
  'theme.opacity': 'disabled: 0.40 at contrast="normal", raised to 1.00 (tier-1 opacity.100) at contrast="more". Both values are the modes of the contrast axis, tier-2/axis/contrast/normal.json and more.json, emitted as <al-theme> host rules. Legal CSS surface: opacity, on any component signalling a disabled state. The chart area wash lives one level down, in theme.opacity.dataviz.',
  'theme.opacity.dataviz': 'area: the fill opacity of a chart area wash. <al-line-chart> and <al-sparkline> paint an area as the series colour at this opacity (0.1), so the line stays the strongest mark and gridlines still read through the fill. It does not move with the contrast axis. Never a disabled state (that is theme.opacity.disabled) and never text. Legal CSS surface: fill-opacity on an SVG area, opacity on a chart mark.',
  'theme.size': 'Control heights for interactive form controls (button, input, select, search, stepper): control-sm, control and control-lg. Every control takes its height from this scale rather than from padding plus line-height, so a type-scale change cannot move a control height. Legal CSS surface: height, min-height, block-size.',
  'theme.space': 'Semantic spacing scale, xxxs through xxxl plus super and the unsuffixed default. sm, md and lg are also the density-owned roles that <al-theme density> retunes. Legal CSS surface: margin, padding, gap.',

  // ---- tier-2 typography roles ----
  'theme.typography.body.lg': typographyRole('body', 'lg'),
  'theme.typography.body.md': typographyRole('body', 'md'),
  'theme.typography.body.sm': typographyRole('body', 'sm'),
  'theme.typography.body.xs': typographyRole('body', 'xs'),
  'theme.typography.display.lg': typographyRole('display', 'lg'),
  'theme.typography.display.md': typographyRole('display', 'md'),
  'theme.typography.display.sm': typographyRole('display', 'sm'),
  'theme.typography.heading.lg': typographyRole('heading', 'lg'),
  'theme.typography.heading.md': typographyRole('heading', 'md'),
  'theme.typography.heading.sm': typographyRole('heading', 'sm'),

  // ---- tier-2 shape/motion/elevation roles ----
  'theme.border.radius': 'Semantic corner-radius scale (xs, sm, the unsuffixed default, md, lg, round, pill), aliasing tier-1 border.radius.*. Components read the shape-axis role first and fall back to a step of this scale, var(--al-theme-border-radius-role-<role>, var(--al-theme-border-radius-<step>)), so <al-theme shape> can restyle them while an unset shape keeps the brand value. Legal CSS surface: border-radius.',
  'theme.border.width': 'Semantic border-width roles, aliasing tier-1 border.width.*. Legal CSS surface: border-width, outline-width.',
  'theme.box-shadow': 'Semantic elevation roles (xs…xl), aliasing tier-1 box-shadow.*. Legal CSS surface: box-shadow.',
  'theme.animation.duration': 'Semantic motion durations (the unsuffixed default and long), aliasing tier-1 animation.duration.*. They are the fallback of the motion-axis duration roles: the motion mixins read var(--al-theme-animation-duration-role-<role>, var(--al-theme-animation-duration)), with -long behind slow. Legal CSS surface: animation-duration, transition-duration.',
  'theme.animation.timing': 'Single semantic easing-curve role, same var(--role, var(--legacy)) wiring as duration. Legal CSS surface: animation-timing-function, transition-timing-function.',
  'theme.animation.duration.role': 'Motion-axis duration ROLES (fast: micro-interactions such as hover and press; base: disclosure and in-place change; slow: overlays entering or leaving). Defined only in the motion axis modes, tier-2/axis/motion/<mode>.json, and emitted as <al-theme> host rules — never on :root (.altitude/AXES.md §2.3). Always read with the legacy fallback: var(--al-theme-animation-duration-role-<role>, var(--al-theme-animation-duration)), or -long for slow. See .altitude/MOTION.md. Legal CSS surface: animation-duration, transition-duration.',
  'theme.animation.timing.role': 'Motion-axis easing ROLES (standard: every ordinary transition; emphasized: a change that should draw the eye). Defined only in tier-2/axis/motion/<mode>.json, emitted as <al-theme> host rules, never on :root. Read as var(--al-theme-animation-timing-role-<role>, var(--al-theme-animation-timing)). See .altitude/MOTION.md. Legal CSS surface: animation-timing-function, transition-timing-function.',
  'theme.animation.transition': 'Motion USE CASES as DTCG transition composites (hover, expand, overlay, emphasis): which duration role pairs with which easing role. Design-tool and importer data only — never emitted as a custom property, because a :root composite would freeze its var() references (.altitude/AXES.md §2.3). Components get the same pairing from the al-motion-transition() Sass mixin. See .altitude/MOTION.md.',
  'theme.border.radius.role': 'Shape-axis corner-radius ROLES (action: buttons and interactive controls; control: form-control boxes; surface: containers; indicator: avatars and badge dots). Defined only in tier-2/axis/shape/<mode>.json and emitted as <al-theme> host rules, never on :root, so the brand-aware fallback each component writes wins when shape is unset: var(--al-theme-border-radius-role-<role>, var(--al-theme-border-radius<-step>)). Legal CSS surface: border-radius.',

  // ---- tier-3 ----
  'theme.color': 'Tier-3 theme-level alias: focus-ring, the focus-indicator colour (aliases theme.color.border.primary-default), restatable per brand and mode. Consumed by the al-focus() / al-focus-inset() mixins as `outline: var(--al-theme-border-width-md) solid var(--al-theme-color-focus-ring)`. Legal CSS surface: outline, outline-color, border-color.',
};

// ---------------------------------------------------------------------------
// 3. VERIFIED LIFECYCLE — individually-checked deprecations
// ---------------------------------------------------------------------------

/**
 * `file` is relative to `styles/tokens-dtcg/`. `path` is the dot-path within
 * that file. `replacement` is a dot-path INTO THE SAME TREE (may be a
 * different file) that `check-token-metadata.mjs` resolves and asserts
 * exists. `sameProperty: true` means a mechanical var()-name swap on the
 * SAME CSS property is a valid fix (what codemod-deprecated-tokens.mjs will
 * auto-rewrite with --write); `false` means the fix changes CSS property
 * (e.g. colour -> opacity) and must stay a manual/flagged migration.
 */
export const KNOWN_LIFECYCLE = [
  {
    file: 'tier-2/theme/dark/colors.json',
    path: 'theme.color.background.inverse-strong',
    replacement: 'theme.color.background.inverse-default',
    sameProperty: true,
    reason:
      'Byte-identical duplicate of background.inverse-default in the dark-mode build (both alias ' +
      'color.neutral.light.100 — verified in styles/dist/css/theme/tokens-dark.css:402-403) and the ' +
      'default :root export inherits dark, so the shipped tokens.json literally repeats the same ' +
      'value under two names. 0 var() readers in either mode (check-token-usage.mjs).',
  },
  {
    file: 'tier-2/theme/light/colors.json',
    path: 'theme.color.background.inverse-strong',
    replacement: 'theme.color.background.inverse-default',
    sameProperty: true,
    reason:
      'Not a literal duplicate in the light-mode build (aliases color.neutral.dark.800 vs ' +
      'inverse-default’s .900), but the emitted CSS custom-property NAME --al-theme-color-' +
      'background-inverse-strong is shared across both mode files and has 0 var() readers in EITHER ' +
      'mode (check-token-usage.mjs) — the name as a whole is dead, and the dark-mode duplicate above ' +
      'is the evidence that its distinct existence was never load-bearing.',
  },
  {
    file: 'tier-2/theme/dark/colors.json',
    path: 'theme.color.background.disabled-default',
    replacement: 'theme.opacity.disabled',
    sameProperty: false,
    reason:
      'SUPERSEDED, not renamed: disabled state is expressed by `opacity: var(--al-theme-opacity-' +
      'disabled)` at 26 real call sites (grep across libs/al-web-components/components), never by a ' +
      'colour swap. 0 var() readers of this token in either mode (check-token-usage.mjs). The ' +
      'replacement changes CSS PROPERTY (color -> opacity), so this is not a same-shape var() rename ' +
      '— codemod-deprecated-tokens.mjs flags it for manual migration rather than auto-rewriting it.',
  },
  {
    file: 'tier-2/theme/light/colors.json',
    path: 'theme.color.background.disabled-default',
    replacement: 'theme.opacity.disabled',
    sameProperty: false,
    reason:
      'Same finding as the dark-mode entry — disabled state is expressed via opacity, not colour, ' +
      'and this token has 0 var() readers in either mode.',
  },
  {
    file: 'tier-2/theme/dark/colors.json',
    path: 'theme.color.border.disabled-default',
    replacement: 'theme.opacity.disabled',
    sameProperty: false,
    reason: 'Same SUPERSEDED-by-opacity finding as background.disabled-default, for the border role. 0 var() readers (check-token-usage.mjs).',
  },
  {
    file: 'tier-2/theme/light/colors.json',
    path: 'theme.color.border.disabled-default',
    replacement: 'theme.opacity.disabled',
    sameProperty: false,
    reason: 'Same SUPERSEDED-by-opacity finding as background.disabled-default, for the border role. 0 var() readers (check-token-usage.mjs).',
  },
];
