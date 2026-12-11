/**
 * Shared, hand-audited data for the token `$extensions` metadata pipeline:
 *   - libs/al-web-components/styles/scripts/gen-token-metadata.mjs (writes styles/tokens/**.json)
 *   - libs/al-web-components/styles/scripts/check-token-metadata.mjs    (gate — uuid stability, replacement integrity)
 *   - libs/al-web-components/styles/scripts/codemod-deprecated-tokens.mjs (consumes `replacement` to find/fix call sites)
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
 *      gen-token-metadata.mjs checks separately).
 *
 *   2. FAMILY-LEVEL — `FAMILY_USAGE_RULES`. Authored once per family (the
 *      immediate parent path shared by a set of sibling tokens — e.g. every
 *      token under `theme.color.background` is one family) and inherited by
 *      every member. ~72 families across ~552-555 tokens is the number the
 *      spec itself estimates as tractable; per-token prose at that count is
 *      not. A family with nothing distinctive to say is OMITTED, not filled
 *      with boilerplate — `gen-token-metadata.mjs` falls back to no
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
  backgroundBlur: ['backdrop-filter', 'filter'],
  gradient: ['background-image', 'background'],
  gradientKeyword: ['background-image', 'background'],
  transform: ['transform', 'translate', 'scale', 'rotate'],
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
  backgroundBlur: ['backdrop-filter', 'filter'],
  gradient: ['background-image', 'background'],
  gradientKeyword: ['background-image', 'background'],
  transform: ['transform', 'translate', 'scale', 'rotate'],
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
  if (pathStr.startsWith('z-index') || pathStr.startsWith('primitive.z-index') || pathStr.startsWith('semantic.z-index')) return ['z-index'];
  return [];
}
export function otherTypeCssPropertyRoots(pathStr) {
  if (pathStr.includes('animation.duration')) return ['animation-duration', 'transition-duration'];
  if (pathStr.includes('animation.distance')) return ['transform'];
  if (pathStr.includes('animation.timing') || pathStr.includes('animation.easing')) return ['animation-timing-function', 'transition-timing-function', 'animation', 'transition'];
  if (pathStr.includes('animation.transition')) return ['transition'];
  if (pathStr.startsWith('z-index') || pathStr.startsWith('primitive.z-index') || pathStr.startsWith('semantic.z-index')) return ['z-index'];
  return [];
}

// ---------------------------------------------------------------------------
// 2. FAMILY-LEVEL — org.primer.llm usage rules, authored once per family
// ---------------------------------------------------------------------------

const TIER1_SCALE = (label) =>
  `Tier-1 ${label} primitive scale. Has no design meaning of its own, only its position in the ` +
  `ramp — consumed exclusively through tier-2 semantic aliases (semantic.*). Emitted as ` +
  `--al-primitive-* so a theme can write it, never read by component or app CSS ` +
  `(stylelint altitude/primitive-ref).`;

const v3Ramp = (ramp, purpose) =>
  `Tier-1 primitive "${ramp}" colour ramp backing the ${purpose} role: 25 (lightest) to 950 (darkest), ` +
  `no gaps. Rungs marked org.altitude.ramp.generated are derived from their authored neighbours by ` +
  `libs/al-web-components/styles/scripts/gen-color-ramps.mjs. Private: emitted as --al-primitive-* but never read by component ` +
  `code; a tier-2 semantic token aliases it, so a brand restating the ramp repaints every role.`;

const v3Neutral = (scheme) =>
  `Tier-1 primitive neutral ramp for the ${scheme} colour scheme: 0 (lightest) to 1000 (darkest), no ` +
  `gaps. Every ${scheme}-scheme semantic token aliases this ramp and no other neutral, so the ${scheme} ` +
  `scheme's surfaces, ink and rules can be retuned without moving the other scheme. Rungs marked ` +
  `org.altitude.ramp.generated are derived by libs/al-web-components/styles/scripts/gen-color-ramps.mjs. Private: emitted, never read.`;

/*
 * DATA-VISUALIZATION PRIMITIVES. The values are the validated data-viz
 * reference instance (lightness band, chroma floor, adjacent-pair separation
 * under protanopia/deuteranopia, normal-vision floor, contrast against the
 * surface — checked per mode). Re-run scripts/check-dataviz-palette.mjs after
 * changing any of them or any brand's primary: categorical slot 1 IS the
 * primary, so a brand retune can break the set without touching these files.
 */
const datavizRamp = (hue) =>
  `Tier-1 primitive data-visualization ramp "${hue}", 50 (lightest) to 950 (darkest), on the one ` +
  `lightness ladder every data-viz hue shares (blue's eleven rungs define it). The categorical and ` +
  `sequential steps charts use are authored and validated (scripts/check-dataviz-palette.mjs); ` +
  `rungs marked org.altitude.ramp.generated fill the ladder. Private: charts read ` +
  `semantic.color.data-viz.*, which picks the step for the current mode and keeps the validated slot order.`;

const typographyRole = (role, size) =>
  `LEGACY (v2) type-scale entry: the "${role}" role at "${size}" size, emitted as the ` +
  `--al-theme-typography-${role}-${size}-* \`font\` shorthands so v2 consumers keep working; removed ` +
  `in the v3 release (#111). New work wears the typography recipe (al-recipe-typography-* mixins, ` +
  `recipe.typography.*), which reads semantic.typography.${role}.${size}.`;

const typographyPreset = (size) =>
  `Tier-1 composite preset at ${size}px: bundles fontFamily/fontWeight/fontSize/lineHeight/` +
  `letterSpacing/textDecoration for one physical size. LEGACY (v2): referenced only by the v2 ` +
  `theme.typography.* shorthands and removed with them in #111; v3 type is semantic.typography.*.`;

/** family dot-path -> usage string. Omit rather than pad — see file header. */
/*
 * v3 SEMANTIC COLOUR (.altitude/TOKEN-ARCHITECTURE.md § Colour). One rule per
 * family, generated over the closed role list rather than typed 40 times, so a
 * role added to the grammar cannot ship without a usage line.
 */
const SEMANTIC_ROLES = ['primary', 'secondary', 'info', 'success', 'warning', 'danger'];
const LADDER = '`weakest · weaker · weak · @ · strong · stronger · strongest` (`@` is the default, dropped from the CSS name)';
const semanticColourRules = () => {
  const r = {
    'semantic.color.background':
      `Tier-2 surface fill on the neutral ladder, weaker · weak · @ · strong · stronger, running one way in each scheme (lighter toward weaker in light, darker in dark). ` +
      'background.weak is the page, background.@ the card surface. Aliases primitive.color.neutral.<scheme> directly, so it flips with data-al-color-scheme at any depth. ' +
      'The contrast axis (data-al-contrast weak | strong) slides weak, @ and strong one rung along it, as in Mortar.',
    'semantic.color.content':
      `Tier-2 text and icon colour on the neutral ladder, ${LADDER}. content.@ is body copy, content.weak secondary text.`,
    'semantic.color.border':
      `Tier-2 border and divider colour on the neutral ladder, ${LADDER}; plus focus-ring, the focus indicator (draw it with the focus-ring recipe).`,
    'semantic.color.shadow': 'Tier-2 shadow tint: @, weak, strong, plus neutral / primary / secondary tints. Translucent: a composed colour, its base by `$ref` plus a literal alpha (DTCG 2025.10).',
    'semantic.color.transparent': 'Tier-2 translucent fills: none (no fill), weak (a light wash), backdrop (the scrim behind a modal).',
    'semantic.color.data-viz': 'Polarity and de-emphasis mark colours for charts: positive, negative, muted.',
    'semantic.color.data-viz.categorical': 'Series identity colours for charts, slots 1-8, assigned in order and never cycled. Slot 1 is the brand primary.',
    'semantic.color.data-viz.sequential': 'One-hue magnitude ramp for charts; sequential.1 is the lowest value and sits nearest the surface.',
    'semantic.color.interaction.hover': 'Hover film laid over any fill (never a step up the emphasis ladder): @ darkens a light surface or lightens a dark one; weak is the opposite film for filled surfaces.',
    'semantic.color.interaction.pressed': 'Pressed film laid over any fill: same @ / weak pairing as hover, stronger.',
  };
  for (const prop of ['background', 'content', 'border']) {
    r[`semantic.color.${prop}.disabled`] = `Tier-2 disabled ${prop} colour. Prefer semantic.opacity.disabled on the whole control.`;
    for (const role of SEMANTIC_ROLES) {
      r[`semantic.color.${prop}.${role}`] = `Tier-2 ${role} ${prop} colour, ${LADDER}. The role name is the component variant value.`;
    }
  }
  for (const role of SEMANTIC_ROLES) {
    r[`semantic.color.content.on.${role}`] = `Tier-2 ink on a filled ${role} surface (background.${role}.@): content.on.${role}.@. check:palette-contrast measures the pair.`;
  }
  return r;
};

/**
 * Rule keys that cover their whole subtree (a family below them with no rule
 * of its own inherits it), for families whose sub-groups are structure, not
 * meaning: shadow geometry (<cast>.<kind>.<rung>), gradient and transform
 * ladders. Recipes and the type scale have always worked this way.
 */
export const SUBTREE_USAGE_RULES = ['primitive.effect.gradient', 'primitive.transform', 'semantic.effect.gradient', 'semantic.effect.shadow', 'semantic.transform'];

export const FAMILY_USAGE_RULES = {
  ...semanticColourRules(),
  // ---- tier-1 primitive scales (structural rule, parameterized by role) ----
  'primitive.animation.duration': TIER1_SCALE('motion-duration') + ' Keyed by milliseconds (duration.200 is 0.2s).',
  'primitive.animation.easing': TIER1_SCALE('easing-curve'),
  // PRUNED 2026-09-02 (307106f0 folded them into the theme layer, so these
  // families no longer exist in the tree): `base`, `icon`, `layout.max-width`,
  // `space`, `theme.layout.width`. A rule matching nothing is dead weight that
  // reads as documentation; gen-token-metadata.mjs now warns about them.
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
  // them without a word. `gen-token-metadata.mjs` now FAILS on an
  // unmatched family, so this block can no longer rot quietly.
  'primitive.effect.shadow.offset-x': TIER1_SCALE('shadow-offset') + ' Value-keyed px; semantic.effect.box-shadow composes it.',
  'primitive.effect.shadow.offset-y': TIER1_SCALE('shadow-offset') + ' Value-keyed px; semantic.effect.box-shadow composes it.',
  'primitive.effect.shadow.blur': TIER1_SCALE('shadow-blur') + ' Value-keyed px; semantic.effect.box-shadow composes it.',
  'primitive.effect.shadow.spread': TIER1_SCALE('shadow-spread') + ' Value-keyed px (negative spread pulls the shadow in); semantic.effect.box-shadow composes it.',
  'primitive.effect.background.blur': TIER1_SCALE('backdrop-blur') + ' Value-keyed px (Mortar\'s ladder); semantic.effect.background.blur names the roles.',
  'primitive.effect.gradient': TIER1_SCALE('gradient') + ' Angles in degrees and stop positions in percent, value-keyed (number + cssUnit); type, shape and extent are the CSS gradient keywords ($type string, a closed list check-dtcg allows inline).',
  'primitive.transform': TIER1_SCALE('transform') + ' Value-keyed: scale in hundredths (98 is 0.98), translate in px, rotate and skew in degrees (number + cssUnit deg). semantic.transform names the roles.',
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
    '"no fill" instead of hard-coding `transparent`. Private: emitted, never read.',

  // ---- tier-1 data-visualization primitives ----
  'primitive.color.data-viz.aqua': datavizRamp('aqua'),
  'primitive.color.data-viz.blue': datavizRamp('blue'),
  'primitive.color.data-viz.green': datavizRamp('green'),
  'primitive.color.data-viz.magenta': datavizRamp('magenta'),
  'primitive.color.data-viz.orange': datavizRamp('orange'),
  'primitive.color.data-viz.red': datavizRamp('red'),
  'primitive.color.data-viz.violet': datavizRamp('violet'),
  'primitive.color.data-viz.yellow': datavizRamp('yellow'),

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

  // ---- v2 inverse colours (tier-2/theme/<scheme>/colors.json), the last v2 colour file ----
  'theme.color.background': 'LEGACY (v2) inverse fill: inverse-default and inverse-strong only, kept so v2 consumers keep working and removed in the v3 release (#111). v3 has no inverse role (decision no-inverse-tokens): give the region the other colour scheme (data-al-color-scheme) and read semantic.color.background.',
  'theme.color.border': 'LEGACY (v2) inverse border: inverse-default only, removed in #111. Give the region the other colour scheme and read semantic.color.border.',
  'theme.color.content': 'LEGACY (v2) inverse ink: inverse-default and inverse-strong only, removed in #111. Give the region the other colour scheme and read semantic.color.content.',

  // ---- tier-2 data visualization (charts) ----

  'semantic.size.icon': 'Icon box sizes, xs through xxxl plus the unsuffixed default. Legal CSS surface: width, height (set together on <al-icon>).',
  'semantic.size.max-width': 'Content-measure scale (xs, sm, prose, md, lg, the unsuffixed default, xl, xxl), read by <al-layout variant="constrained"> for its size steps. Legal CSS surface: max-width.',
  'semantic.opacity': 'disabled: 0.40, the whole-element opacity of any component signalling a disabled state. Legal CSS surface: opacity. The chart area wash lives one level down, in semantic.opacity.data-viz.',
  'semantic.size.breakpoint': 'Viewport breakpoints (xs, sm, md, lg, xl, 2xl), as in Mortar. Read by media queries, which cannot read a custom property: Sass uses the v2 names ($al-breakpoint-md), JS reads tokens.json. Never a CSS custom property.',
  'semantic.size.height': 'Control heights for interactive form controls (button, input, select, search, stepper): sm, the unsuffixed default and lg; <al-theme density="compact"> moves each one primitive step down. Every control takes its height from this scale rather than from padding plus line-height, so a type-scale change cannot move a control height. Legal CSS surface: height, min-height, block-size.',
  'semantic.z-index': 'Stacking order by role. Page layers: base, dropdown and sticky (400), fixed, modal-backdrop, popover and toast (500), modal, tooltip and top (above everything). Several roles share a number because they keep their v2 values; pick by role, not by number. Legal CSS surface: z-index.',
  'semantic.z-index.raised': 'A part lifted over its neighbours inside a component (a focused control, a slider thumb, a pinned header row, a badge over its anchor): @ 100, strong 200, stronger 300, strongest 400. Shadow DOM does not isolate stacking, so these still compete with page layers. Legal CSS surface: z-index.',
  'semantic.typography.font-family': 'Type face by role: primary (UI), secondary (display), mono (metadata: table headers, token names, timestamps). Legal CSS surface: font-family. A whole text style is a typography preset (recipe, #106); read an atom only to set one property.',
  'semantic.typography.font-size': 'Font-size ladder, 2xs (10px) to 4xl (48px), @ = 16px body. Legal CSS surface: font-size. A whole text style is a typography preset (recipe, #106); read an atom only to set one property.',
  'semantic.typography.line-height': 'Line-height ladder, 2xs (14px) to 4xl (52px), @ = 24px body. Legal CSS surface: line-height.',
  'semantic.typography.font-weight': 'Font weight by name: regular, medium, semibold, bold. Legal CSS surface: font-weight.',
  'semantic.border.style': 'Border and outline line style: solid, dashed, dotted. Legal CSS surface: border-style, outline-style.',
  'semantic.typography.body': 'The body type scale by size (xs, sm, md, lg): font-family, font-size and line-height for each. A brand rebinds these, never the atoms. Read through the typography recipe (al-recipe-typography-body-*); in plain CSS, build a font shorthand from them.',
  'semantic.typography.heading': 'The heading type scale by size (sm, md, lg): font-family, font-size and line-height for each. A brand rebinds these. Read through the typography recipe (al-recipe-typography-heading-*).',
  'semantic.typography.display': 'The display type scale by size (sm, md, lg): font-family, font-size and line-height for each. A brand rebinds these. Read through the typography recipe (al-recipe-typography-display-*).',
  'semantic.typography.letter-spacing': 'Tracking: normal (no added spacing), wide (0.01em, worn by semibold and bold type) or wider (0.06em, the overline metadata layer). Legal CSS surface: letter-spacing.',
  'semantic.typography.overline': 'The overline (metadata) type role: mono, small, read uppercase and tracked wider — table column headers, token names, timestamps. Read through al-recipe-typography-overline-sm. A brand rebinds it.',
  'recipe.focus-ring': 'Tier 3 recipe: the focus ring every interactive component draws (al-recipe-focus-ring / al-recipe-focus-ring-inset). Assign a slot on :root or a subtree to restyle every ring; never read one (.altitude/RECIPES.md).',
  'recipe.form-control': 'Tier 3 recipe: the text-entry field (frame, text, placeholder, states) and, under selection, the checkbox and radio box. Assign a slot to restyle every wearer; never read one (.altitude/RECIPES.md).',
  'recipe.overlay': 'Tier 3 recipe: modal surfaces (dialog, drawer, command palette) and their backdrop. Assign a slot to restyle every wearer; never read one (.altitude/RECIPES.md).',
  'recipe.dropdown-panel': 'Tier 3 recipe: the fill and lift of anchored panels (dropdown panel, popover). Assign a slot to restyle every wearer; never read one (.altitude/RECIPES.md).',
  'recipe.surface': 'Tier 3 recipe: the surface, switched by the appearance axis (data-al-appearance: default, outlined, surface, elevated, gradient, gradient-radial, glass; Mortar\'s). Each mode states the whole surface: fill, gradient, backdrop blur, edge, radius, shadows and inset. Wear it with @include al-recipe-surface; assign a slot to restyle every wearer; never read one (.altitude/RECIPES.md).',
  'recipe.canvas': 'Tier 3 recipe: the page itself, the base layer and its ink (Mortar\'s canvas). Wear it with @include al-recipe-canvas on the page root; assign a slot to restyle it; never read one (.altitude/RECIPES.md).',
  'recipe.motion': 'Tier 3 recipe: Mortar\'s eight motion recipes (lift, press, enter, exit, slide, grow, feedback, collapse): the timing of a movement and, for lift, press, grow, enter and exit, the values it moves to. The wearer names what transitions. Wear one with @include al-recipe-motion-<name>; never read a slot (.altitude/RECIPES.md).',
  'recipe.typography': 'Tier 3 recipe: the type presets. Each <role>.<size> holds the scale (family, size, line-height, from semantic.typography.<role>.<size>) and each weight holds weight and tracking. Worn through al-recipe-typography-*; assign a slot to retune a preset (.altitude/RECIPES.md).',
  'semantic.space': 'Semantic spacing scale, 3xs through 4xl plus the unsuffixed default. Every rung is density-owned: <al-theme density="compact"> moves each one primitive step down, "comfortable" one step up, as in Mortar. Legal CSS surface: margin, padding, gap.',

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
  'semantic.border.radius': 'Semantic corner-radius scale (xs, sm, the unsuffixed default, md, lg, round, pill), aliasing tier-1 border.radius.*. Components read the shape-axis role first and fall back to a step of this scale, var(--al-semantic-border-radius-<role>, var(--al-semantic-border-radius-<step>)) with roles such as control, action and indicator, so <al-theme shape> can restyle them while an unset shape keeps the brand value. Legal CSS surface: border-radius.',
  'semantic.border.width': 'Semantic border-width roles, aliasing tier-1 border.width.*. Legal CSS surface: border-width, outline-width.',
  'semantic.effect.box-shadow': 'Semantic elevation roles (none, xs…xl): each composite reads its geometry, semantic.effect.shadow.box.drop.<rung>, and a shadow colour, so in the base system the two cannot drift. A brand that rebinds a composite (Southleft: transparent or two-layer shadows) states its own geometry there. Legal CSS surface: box-shadow.',
  'semantic.effect.box-shadow.inset': 'Inner-shadow composites (none, sm, @, md), Mortar\'s box-shadow.inset: each reads semantic.effect.shadow.box.inner.<rung> and the inner-shadow colour, and emits the inset keyword. Legal CSS surface: box-shadow.',
  'semantic.effect.shadow': 'Shadow geometry in Mortar\'s paths, semantic.effect.shadow.<box|text>.<drop|inner>.<rung>.<offset-x|offset-y|blur|spread>: one variable per scalar, as Figma stores a shadow. The box-shadow composites read it; text shadows have geometry only (CSS text-shadow takes no spread and no inset, so no composite is emitted).',
  'semantic.effect.background.blur': 'Backdrop blur roles (none, sm, @, md, lg), aliasing tier-1 effect.background.blur.*. Read through backdrop-filter: blur(<token>); the surface recipe\'s glass appearance uses @.',
  'semantic.effect.gradient': 'Gradient roles (Mortar\'s): angle (the @ default points down, and the eight compass directions), stop position, and the type, shape and extent keywords ($type string). The surface recipe composes them into background-image.',
  'semantic.transform': 'Transform roles (Mortar\'s): scale none/shrink/grow, translate per axis negative/positive, rotate turns, skew. Read through the individual transform properties (translate, scale, rotate) or transform; the motion recipes read them.',
  'semantic.animation.duration': 'Semantic motion durations at :root: the unsuffixed default (200ms), long (400ms), short (100ms) and cinematic (1200ms), aliasing tier-1 animation.duration.*. They are the fallbacks of the motion-axis roles fast / base / slow, which only an <al-theme motion> rule declares: read var(--al-semantic-animation-duration-<role>, var(--al-semantic-animation-duration[-long])). Legal CSS surface: animation-duration, transition-duration.',
  'semantic.animation.easing': 'Easing curves at :root: the unsuffixed default, entrance, exit, gentle and decelerate; the fallbacks behind the motion-axis roles standard and emphasized. Legal CSS surface: animation-timing-function, transition-timing-function.',
  'semantic.animation.distance': 'Travel distance for the motion presets (sm 8px, md 24px, lg 64px). Override one on an element to change how far it moves. Legal CSS surface: translate, transform.',
  'semantic.animation.transition': 'Motion USE CASES as DTCG transition composites (hover, expand, overlay, emphasis): which duration role pairs with which easing role. Design-tool and importer data only — never emitted as a custom property, because a :root composite would freeze its var() references (.altitude/AXES.md §2.3). Components get the same pairing from the al-motion-transition() Sass mixin. See .altitude/MOTION.md.',

  // ---- tier-3 ----
};

// ---------------------------------------------------------------------------
// 3. VERIFIED LIFECYCLE — individually-checked deprecations
// ---------------------------------------------------------------------------

/**
 * `file` is relative to `styles/tokens/`. `path` is the dot-path within
 * that file. `replacement` is a dot-path INTO THE SAME TREE (may be a
 * different file) that `check-token-metadata.mjs` resolves and asserts
 * exists. `sameProperty: true` means a mechanical var()-name swap on the
 * SAME CSS property is a valid fix (what codemod-deprecated-tokens.mjs will
 * auto-rewrite with --write); `false` means the fix changes CSS property
 * (e.g. colour -> opacity) and must stay a manual/flagged migration.
 */
export const KNOWN_LIFECYCLE = [
  // Altitude names with an exact Mortar equivalent (lore decision/tokens-mirror-mortar):
  // the same value under Mortar's name, so a call site swaps the var() name only.
  {
    file: 'tier-02-semantic/typography.json',
    path: 'semantic.typography.letter-spacing.wide',
    replacement: 'semantic.typography.letter-spacing.loose',
    sameProperty: true,
    reason: 'Mortar names this rung loose (tracking tightest…loosest); both alias primitive.typography.letter-spacing.1.',
  },
  {
    file: 'tier-02-semantic/typography.json',
    path: 'semantic.typography.letter-spacing.wider',
    replacement: 'semantic.typography.letter-spacing.loosest',
    sameProperty: true,
    reason: 'Mortar names this rung loosest; both alias primitive.typography.letter-spacing.6.',
  },
  {
    file: 'tier-02-semantic/border.json',
    path: 'semantic.border.style.solid',
    replacement: 'semantic.border.style.@',
    sameProperty: true,
    reason: 'Mortar names the default border style border.style.@; both alias primitive.border.style.solid.',
  },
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
