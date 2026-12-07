/**
 * figma-variable-names.mjs — how a DTCG token path, its Figma variable or
 * style name, and its emitted CSS name relate. ONE copy of each rule.
 *
 *   code path (dotted)          Figma name                      emitted name
 *   theme.space.@               theme/space/@                   var(--al-theme-space)
 *   font-size.14                typography/font-size/14         var(--al-font-size-14)
 *   semantic.size.breakpoint.md theme/size/breakpoint/md        $al-breakpoint-md   (SCSS only)
 *   font-weight.italic          typography/font-weight/italic   (none: filtered from emission)
 *   theme.typography.body.md.regular  typography/body/md/regular (TEXT STYLE)  var(--al-theme-typography-body-md)
 *   theme.box-shadow.xl         theme/box-shadow/xl (EFFECT STYLE)          var(--al-theme-box-shadow-xl)
 *
 * WHY THIS MODULE EXISTS
 * The Figma-prefix table below used to live in three places that could only
 * agree by luck: `scripts/figma-atoms/token-map.mjs` (ALIASES, the generator's
 * binding map), `scripts/audit-figma-vs-code.mjs` (its inverse) and a regex in
 * `scripts/figma-atoms/sync-token-metadata.mjs`. The variable sync plan
 * (`scripts/figma-parity/build-variable-sync-plan.mjs`) and the drift check's
 * figma_export_tokens adapter read it from here, and the plan CROSS-CHECKS it
 * against token-map.mjs on every run, so a fourth copy cannot drift silently.
 *
 * THE CSS NAME IS DERIVED THE WAY THE TOKEN BUILD DERIVES IT
 * `libs/al-web-components/styles/tokens-config.v5.mjs` names every token with
 * Style Dictionary 5.4's `name/kebab` transform, which is
 * `kebabCase([prefix, ...path].join(' '))` from `change-case`
 * (style-dictionary/lib/common/transforms.js). `kebabCase` drops every
 * character that is not a letter or digit, so a `@` segment (the group
 * default) vanishes: `theme.border.width.@` -> `--al-theme-border-width`.
 * `cssKebab()` below is that algorithm, not an approximation of it, and the
 * plan still verifies every derived name against the BUILT CSS rather than
 * trusting this function.
 *
 * The `tokens` format then FILTERS names before emitting them (same file,
 * `registerFormat({ name: 'tokens' })`):
 *   - a name ending in `-italic` or `-underline` is never emitted, so
 *     `font-weight.italic` and `text-decoration.underline` have no CSS name;
 *   - a name containing `breakpoint` is never emitted as a custom property
 *     (media queries cannot read one); the `al-scss-vars` format emits it as
 *     the Sass variable `$al-breakpoint-<step>` instead;
 *   - a typography composite name ending in `-regular` drops that suffix
 *     (`--al-theme-typography-body-md`, not `...-body-md-regular`).
 */

/**
 * Code path prefix -> Figma name prefix. The live Altitude file files the
 * tier-1 typography primitives under a `typography/` folder; the brand-only
 * entries are Southleft's (its file nests the role radii as a folder).
 * Matched in order; first hit wins. Must agree with
 * scripts/figma-atoms/token-map.mjs ALIASES — the plan checks that it does.
 */
export const FIGMA_NAME_PREFIXES = Object.freeze([
  Object.freeze(['color.brand.paper.', 'color/neutral/paper/']),
  Object.freeze(['color.brand.ink.', 'color/neutral/ink/']),
  Object.freeze(['theme.border.radius.role-', 'theme/border/radius/role/']),
  // v3 primitives (.altitude/TOKEN-ARCHITECTURE.md): the `primitive.` root is
  // the collection's job ("Tier 1 | …"), not part of the variable name. Listed
  // per family, never as a bare `primitive.` -> `` rule, so the inverse below
  // cannot claim every unprefixed Figma name. After the v2 rows on purpose.
  // v3 semantics keep the live file's `theme/` folder, which is what tells a
  // semantic variable from a primitive in the same collection (`theme/border/
  // radius/round` vs `border/radius/round`). Only names whose STRUCTURE changed
  // rename (`theme/color/background/primary-default` -> `.../primary/@`); the
  // shadow effect styles keep `theme/box-shadow/*` outright.
  Object.freeze(['semantic.effect.', 'theme/']),
  Object.freeze(['semantic.', 'theme/']),
  Object.freeze(['primitive.color.brand.', 'color/brand/']),
  Object.freeze(['primitive.color.utility.', 'color/utility/']),
  Object.freeze(['primitive.color.neutral.', 'color/neutral/']),
  Object.freeze(['primitive.color.transparent', 'color/transparent']),
  Object.freeze(['primitive.color.data-viz.', 'color/data-viz/']),
  Object.freeze(['primitive.space.', 'space/']),
  Object.freeze(['primitive.size.', 'size/']),
  Object.freeze(['primitive.border.', 'border/']),
  Object.freeze(['primitive.opacity.', 'opacity/']),
  Object.freeze(['primitive.z-index.', 'z-index/']),
  Object.freeze(['primitive.typography.', 'typography/']),
  Object.freeze(['primitive.animation.', 'animation/']),
  Object.freeze(['primitive.effect.', 'effect/']),
]);

/** `theme.space.@` -> `theme/space/@`; `font-size.14` -> `typography/font-size/14`. */
export function figmaNameForPath(codePath) {
  for (const [code, figma] of FIGMA_NAME_PREFIXES) {
    if (codePath.startsWith(code)) return figma + codePath.slice(code.length).replace(/\./g, '/');
  }
  return codePath.replace(/\./g, '/');
}

/** Inverse of figmaNameForPath: `typography/font-size/14` -> `font-size.14`. */
export function pathForFigmaName(name, known = null) {
  // Every row whose Figma prefix matches is a candidate, in table order. With
  // `known` (the real code paths), the first candidate that exists wins: v3
  // reuses folder names across tiers, so `space/xs` and `space/8` share one.
  const candidates = FIGMA_NAME_PREFIXES.filter(([, figma]) => name.startsWith(figma)).map(([code, figma]) => code + name.slice(figma.length).replace(/\//g, '.'));
  candidates.push(name.replace(/\//g, '.'));
  return (known && candidates.find((p) => known.has(p))) ?? candidates[0];
}

/**
 * TEXT styles carry the tier-2 path WITHOUT its `theme/` prefix — the live
 * file's convention (`typography/body/md/regular`), which the generator's
 * text-style linker and every existing text node already use. Unchanged here.
 */
export function textStyleNameForPath(codePath) {
  return figmaNameForPath(codePath).replace(/^theme\//, '');
}

/**
 * EFFECT styles take the FULL path (`theme/box-shadow/xl`), which is what every
 * contract maps `--al-theme-box-shadow-*` to and what the generator tries first
 * (scripts/contracts/figma/conventions.mjs EFFECT_STYLE_NAMES_BY_TOKEN). The
 * file's older spelling, `box-shadow/xl`, is returned as the legacy name to
 * rename FROM — it also reads as the tier-1 `--al-box-shadow-*` scale, which is
 * a different set of values.
 */
export function effectStyleNamesForPath(codePath) {
  const name = figmaNameForPath(codePath);
  // v3 semantic.effect.box-shadow.<rung> -> effect/box-shadow/<rung>, renamed
  // in place from the v2 style names.
  const v3 = /^semantic\.effect\.box-shadow\.(.+)$/.exec(codePath);
  if (v3) return { name, legacy: [`box-shadow/${v3[1]}`] };
  const legacy = name.replace(/^theme\//, '');
  return { name, legacy: legacy === name ? [] : [legacy] };
}

/**
 * change-case's `split()` (the algorithm `kebabCase` runs): break on
 * lower->Upper and Upper->Upper+lower boundaries, then on every run of
 * characters that is neither a letter nor a digit.
 */
function changeCaseWords(input) {
  let s = String(input).trim();
  s = s.replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1\0$2').replace(/(\p{Lu})([\p{Lu}][\p{Ll}])/gu, '$1\0$2');
  s = s.replace(/[^\p{L}\d]+/giu, '\0');
  let start = 0;
  let end = s.length;
  while (s.charAt(start) === '\0') start++;
  if (start === end) return [];
  while (s.charAt(end - 1) === '\0') end--;
  return s.slice(start, end).split(/\0/g);
}

/** Style Dictionary `name/kebab` with the `al` prefix: `['theme','space','@']` -> `al-theme-space`. */
export function cssKebab(segments, prefix = 'al') {
  return changeCaseWords([prefix, ...segments].join(' '))
    .map((w) => w.toLowerCase())
    .join('-');
}

/**
 * The name the token build emits for a token, or why it emits none.
 *
 * @param {string} codePath dotted DTCG path
 * @param {{ cssType?: string }} [opts] the authored type (typography composites rename)
 * @returns {{ kind: 'css'|'scss'|'none', name: string|null, syntax: string|null, reason: string|null }}
 *   `syntax` is what a designer pastes: `var(--al-x)` for CSS, `$al-x` for SCSS.
 */
export function emittedNameForPath(codePath, { cssType } = {}) {
  const base = cssKebab(codePath.split('.'));
  if (base.endsWith('-italic') || base.endsWith('-underline')) {
    return {
      kind: 'none',
      name: null,
      syntax: null,
      reason:
        'tokens-config.v5.mjs filters every name ending in -italic or -underline out of the emitted CSS ' +
        '(the italic/underline typography presets are authored but never shipped)',
    };
  }
  if (base.includes('breakpoint')) {
    // semantic.size.breakpoint.<step> is emitted under its v2 Sass name
    // ($al-breakpoint-md; `2xl` was `xxl`), the name components read.
    const step = codePath.split('.').at(-1);
    const sass = codePath.startsWith('semantic.size.breakpoint.') ? `al-breakpoint-${step === '2xl' ? 'xxl' : step}` : base;
    return {
      kind: 'scss',
      name: `$${sass}`,
      syntax: `$${sass}`,
      reason: 'breakpoints are emitted as Sass variables only (al-scss-vars); a media query cannot read a custom property',
    };
  }
  let name = base;
  if (cssType === 'typography' && !base.includes('font-weight') && base.endsWith('-regular')) {
    name = base.replace('-regular', '');
  }
  return { kind: 'css', name: `--${name}`, syntax: `var(--${name})`, reason: null };
}

/** Collect every `--al-*` custom property DECLARED in a CSS/SCSS text, and every `$al-*` Sass variable. */
export function declaredNames(text) {
  const out = new Set();
  for (const m of text.matchAll(/(--al-[a-z0-9-]+)\s*:/g)) out.add(m[1]);
  for (const m of text.matchAll(/(\$al-[a-z0-9-]+)\s*:/g)) out.add(m[1]);
  return out;
}
