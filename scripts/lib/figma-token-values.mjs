/**
 * figma-token-values.mjs — what a code token's value becomes as a Figma
 * VARIABLE value. ONE copy of the conversion, shared by:
 *
 *   scripts/build-figma-payload.mjs                    (the payload builder)
 *   scripts/figma-parity/build-variable-sync-plan.mjs  (the variable sync plan + its apply snippet)
 *   scripts/lib/figma-export-adapter.mjs               (parity:tokens-drift on a figma_export_tokens export)
 *
 * Moved verbatim out of build-figma-payload.mjs (2026-11-29); its payload is
 * byte-identical before and after the move. The comments that explain each
 * rule moved with it — read them before changing a conversion, because every
 * one of these was a silent 100x / NaN / fallback-font bug first.
 *
 * Figma variables are only COLOR | FLOAT | STRING | BOOLEAN. Composite
 * typography and box-shadow tokens are text/effect STYLES, not variables.
 */

/** rem → px. `base.font` is 1rem and the emitted CSS assumes a 16px root. */
export const REM_PX = 16;

/**
 * MOTION TOKENS, AND THE UNIT THEY ARRIVE IN.
 *
 * Both groups author `cssType: "other"`, which `FIGMA_TYPE` maps to FLOAT — so
 * with no special case a duration coerces `"0.1s"` to NaN and an easing curve
 * coerces `"cubic-bezier(...)"` to NaN, and `toFigmaValue` drops both with a
 * warning. The authored type cannot separate them; the path prefix can, exactly
 * as `opacity` and `fontFamilies` are special-cased in `figmaVariableValue`.
 *
 *   duration -> FLOAT of MILLISECONDS. Figma states every prototype duration in
 *     ms, so `0.1s` has to arrive as `100`. Emitting `0.1` would read as a
 *     tenth-of-a-millisecond transition — the same class of silent 100x error
 *     the opacity note documents, and just as invisible.
 *   timing   -> STRING, verbatim. A cubic-bezier has no numeric Figma form. As
 *     a STRING a designer can read it and a generator can copy it into a
 *     prototype transition.
 *
 * These are NOT bindable to a Figma prototype transition — Figma has no
 * variable slot for one, so nothing on canvas can consume them yet. They are
 * carried so the values are visible, reviewable and diffable on the design side
 * ahead of the motion work that will use them (decision 2026-09-05).
 */
export const MOTION_AS = Object.freeze({
  FLOAT_MS: Object.freeze(['animation.duration', 'theme.animation.duration', 'primitive.animation.duration']),
  STRING_VERBATIM: Object.freeze(['animation.timing', 'theme.animation.timing', 'primitive.animation.easing']),
});

/** Authored `cssType` (see scripts/lib/dtcg-token.mjs) → Figma resolvedType.
 *  Keyed on cssType, NOT DTCG `$type`: `$type` collapses boxShadow→shadow and
 *  every dimension-ish type→dimension, which would misroute the style types. */
export const FIGMA_TYPE = Object.freeze({
  color: 'COLOR',
  sizing: 'FLOAT',
  spacing: 'FLOAT',
  borderWidth: 'FLOAT',
  borderRadius: 'FLOAT',
  opacity: 'FLOAT',
  fontSizes: 'FLOAT',
  lineHeights: 'FLOAT',
  letterSpacing: 'FLOAT',
  dimension: 'FLOAT',
  number: 'FLOAT',
  other: 'FLOAT',
  fontFamilies: 'STRING',
  fontWeights: 'STRING',
  textDecoration: 'STRING',
  textCase: 'STRING',
  borderStyle: 'STRING',
  fontStyle: 'STRING',
  backgroundBlur: 'FLOAT',
  transform: 'FLOAT',
  gradient: 'FLOAT',
  gradientKeyword: 'STRING',
});

/** Real tokens, but styles rather than variables. */
export const STYLE_TYPES = Object.freeze(new Set(['typography', 'boxShadow']));

/** `path` equals one of `prefixes` or sits under one of them (dot-segment aware). */
export const isUnder = (path, prefixes) => prefixes.some((p) => path === p || path.startsWith(p + '.'));

const isBraceRef = (raw) => typeof raw === 'string' && raw.startsWith('{') && raw.endsWith('}');

/**
 * Convert a token scalar to a Figma variable value.
 * Brace references pass through untouched — figma_setup_design_tokens resolves
 * `{a.b.c}` to an alias on the variable named `a/b/c`.
 */
export function toFigmaValue(raw, figmaType, path, warnings) {
  if (isBraceRef(raw)) return raw;

  if (figmaType === 'COLOR') {
    const s = String(raw).trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s.toUpperCase();

    // Figma takes hex; the source carries a few rgba() shadow colours.
    const rgba = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
    if (rgba) {
      const [r, g, b] = rgba.slice(1, 4).map((n) => Math.round(Number(n)));
      const a = rgba[4] === undefined ? 1 : Number(rgba[4]);
      const h = (n) => n.toString(16).padStart(2, '0').toUpperCase();
      const alpha = a >= 1 ? '' : h(Math.round(a * 255));
      return `#${h(r)}${h(g)}${h(b)}${alpha}`;
    }

    warnings.push(`${path}: unrecognised colour ${JSON.stringify(raw)} — passed through verbatim`);
    return s;
  }

  if (figmaType === 'FLOAT') {
    const s = String(raw).trim();
    if (s.endsWith('rem')) return parseFloat(s) * REM_PX;
    if (s.endsWith('px')) return parseFloat(s);
    // Time -> milliseconds, because that is the only unit Figma states a
    // duration in. `ms` MUST be tested before `s`, or "200ms" matches the
    // seconds branch and is multiplied to 200000.
    if (s.endsWith('ms')) return parseFloat(s);
    if (/[\d.]s$/.test(s)) return parseFloat(s) * 1000;
    if (s.endsWith('deg')) {
      // An angle: Figma FLOAT is unitless, as for '%'. Recorded so it is not a silent loss.
      warnings.push(`${path}: 'deg' unit dropped — Figma FLOAT is unitless (${s} → ${parseFloat(s)})`);
      return parseFloat(s);
    }
    if (s.endsWith('%')) {
      // Figma stores letterSpacing/percent-ish values as a bare number; the unit
      // does not survive as a variable. Recorded so it is not a silent loss.
      warnings.push(`${path}: '%' unit dropped — Figma FLOAT is unitless (${s} → ${parseFloat(s)})`);
      return parseFloat(s);
    }
    const n = Number(s);
    if (Number.isNaN(n)) {
      warnings.push(`${path}: cannot coerce ${JSON.stringify(raw)} to FLOAT — skipped`);
      return null;
    }
    return n;
  }

  // DTCG `cubicBezier` is a 4-number array; carry it as the same CSS string the
  // token build emits (`cubic-bezier(0.2,0,0,1)`), not `String([...])`.
  if (Array.isArray(raw)) return `cubic-bezier(${raw.join(',')})`;
  return String(raw);
}

/**
 * The Figma resolvedType a VARIABLE-typed token becomes, or null when its
 * authored type has no Figma variable type. Applies the MOTION override: an
 * easing curve authored `cssType: "other"` is a STRING, not a FLOAT.
 */
export function figmaResolvedTypeFor(path, cssType) {
  return isUnder(path, MOTION_AS.STRING_VERBATIM) ? 'STRING' : FIGMA_TYPE[cssType] ?? null;
}

/**
 * A token's Figma variable value: `toFigmaValue` plus the two per-type rules
 * that are about MEANING rather than syntax. Returns null when the value cannot
 * be carried (the reason is pushed onto `warnings`).
 *
 * @param {string} path dotted code path
 * @param {{ value: unknown, type: string }} def a normalizeLeaf()'d token (type = authored cssType)
 * @param {string} figmaType from figmaResolvedTypeFor()
 * @param {string[]} warnings
 */
export function figmaVariableValue(path, def, figmaType, warnings) {
  let value = toFigmaValue(def.value, figmaType, path, warnings);
  if (value === null) return null;

  /**
   * OPACITY IS A PERCENTAGE ON THE FIGMA SIDE — 100x the code's fraction.
   *
   * The token tree authors opacity as a 0..1 fraction, which is what CSS
   * wants. Figma's variable for the same thing holds 40, not 0.4, and a
   * node binding its `opacity` to that variable divides by 100. Emitting
   * the fraction is not a rounding difference, it is 100x too transparent:
   * PROVEN LIVE 2026-08-27 on al-field-note State=Disabled —
   *     opacity/40 = 0.4  ->  node.opacity === 0.004  (invisible)
   *     opacity/40 = 40   ->  node.opacity === 0.4    (correct)
   * The live file already holds the percentages (24/40/80/100, dumped and
   * compared 2026-08-30); without this the first push would have silently
   * broken every disabled state in the library, which is the same
   * regression `scripts/figma-var-fixes.mjs` documents at its top.
   *
   * Only the tier-1 LITERALS convert. `theme.opacity.disabled` is an alias
   * (`{opacity.40}`) and passes through as a reference, unscaled.
   */
  if (def.type === 'opacity' && typeof value === 'number') value = value * 100;

  /**
   * A FIGMA FONT-FAMILY VARIABLE HOLDS ONE FAMILY, NOT A CSS STACK.
   *
   * The token authors the full fallback chain ("IBM Plex Mono, ui-monospace,
   * SFMono-Regular, Menlo, Consolas, monospace") because that is what CSS
   * needs. Figma resolves a font-family STRING against installed fonts by
   * exact name: the comma list matches nothing, so any text style bound to
   * it silently falls back to the document default. Only the first family
   * is the design intent; the rest are a browser degradation path Figma has
   * no equivalent for. Quotes are stripped too ("Space Grotesk" arrives
   * unquoted in Figma).
   */
  if (def.type === 'fontFamilies' && typeof value === 'string') {
    value = value.split(',')[0].trim().replace(/^["']|["']$/g, '');
  }
  return value;
}

/** `#RRGGBB` / `#RRGGBBAA` -> Figma RGBA floats (0..1). Null when it does not parse. */
export function hexToFigmaRgba(hex) {
  const m = String(hex).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 };
}
