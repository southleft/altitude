/**
 * One reader for a token's `$value`, whichever syntax it is written in.
 *
 * The source (`styles/tokens-dtcg/`) is written in the DTCG 2025.10 Format's
 * object forms: `{ value, unit }` dimensions and durations,
 * `{ colorSpace, components, alpha, hex }` colours, `[x1, y1, x2, y2]` curves,
 * `["Family", …]` stacks, JSON numbers. The readers also accept the
 * pre-2025.10 string forms (`"16px"`, `"#f0f7ff"`, `"0.2s"`, `"0"`), so every
 * script that reads a value goes through these functions rather than guarding
 * one form, and the source could move syntax in one change (lore
 * decision/dtcg-resolver-is-generated). Ported from Mortar's
 * `src/tokens/scripts/token-value.js`.
 *
 * Each reader returns a normalised value, or `null` when the value is an alias
 * (`{path}`) or does not fit the type. `cssValue()` renders the CSS text the
 * pre-2025.10 source literally held, which is what the token build emits.
 *
 * Ships in the package (`cli/`) because `cli/validate.mjs` reads the shipped
 * source with it.
 */

const ALIAS = /^\{[^}]+\}$/;

export const isAlias = (value) => typeof value === 'string' && ALIAS.test(value);
export const aliasTarget = (value) => (isAlias(value) ? value.slice(1, -1) : null);

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const round = (n, places = 6) => Math.round(n * 10 ** places) / 10 ** places;

/** `{ value: number, unit: string }` for a dimension or duration, from either form. */
export function readUnitValue(value) {
  if (isObject(value) && typeof value.value === 'number' && typeof value.unit === 'string') {
    return { value: value.value, unit: value.unit };
  }
  if (typeof value === 'number') return { value, unit: '' };
  if (typeof value === 'string' && !isAlias(value)) {
    const match = /^(-?\d*\.?\d+)([a-z%]*)$/i.exec(value.trim());
    if (match) return { value: Number.parseFloat(match[1]), unit: match[2] };
  }
  return null;
}

export const readDimension = readUnitValue;
export const readDuration = readUnitValue;

/** `{ r, g, b, a }` in 0-1 plus `hex` (`#rrggbb`, or `#rrggbbaa` when translucent), from either form. */
export function readColor(value) {
  if (typeof value === 'string' && !isAlias(value)) {
    const text = value.trim();
    if (!/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(text)) return null;
    let h = text.slice(1);
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const n = Number.parseInt(h.slice(0, 6), 16);
    const a = h.length === 8 ? Number.parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a, hex: `#${h}` };
  }
  if (isObject(value) && Array.isArray(value.components)) {
    if (value.colorSpace && value.colorSpace !== 'srgb') return null;
    const [r, g, b] = value.components.map((c) => (typeof c === 'number' ? c : 0));
    const a = typeof value.alpha === 'number' ? value.alpha : 1;
    const base = typeof value.hex === 'string' ? value.hex : toHex(r, g, b, 1);
    return { r, g, b, a, hex: a < 1 ? `${base.slice(0, 7)}${channel(a)}` : base };
  }
  return null;
}

const channel = (c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0');
function toHex(r, g, b, a = 1) {
  return `#${channel(r)}${channel(g)}${channel(b)}${a < 1 ? channel(a) : ''}`;
}

/** The 2025.10 object form of a colour, from either form. `hex` is the opaque base, as the spec defines it. */
export function colorObject(value) {
  const color = readColor(value);
  if (!color) return null;
  return {
    colorSpace: 'srgb',
    components: [round(color.r), round(color.g), round(color.b)],
    ...(color.a < 1 ? { alpha: round(color.a) } : {}),
    hex: color.hex.slice(0, 7).toLowerCase(),
  };
}

// RFC 6901: `~` and `/` are escaped inside a pointer segment.
const pointerSegment = (key) => key.replace(/~/g, '~0').replace(/\//g, '~1');
const unpointerSegment = (segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~');

/**
 * A colour composed from another (Figma's COMPOSE_COLOR: a base colour at an
 * opacity) in the 2025.10 Format's own terms: `components` is a property-level
 * reference to the base token (Format §7.3, a JSON Pointer `$ref`), `alpha` a
 * literal 0-1. A stock resolver computes the translucent value itself, scheme
 * overrides of the base included (lore decision/no-alpha-primitives,
 * amended 2026-12-07). Returns `{ base, alpha }` (base as a dotted token path)
 * or null for any other value.
 */
export function readComposedColor(value) {
  if (!isObject(value) || typeof value.alpha !== 'number') return null;
  const ref = isObject(value.components) ? value.components.$ref : null;
  const match = typeof ref === 'string' ? /^#\/(.+)\/\$value\/components$/.exec(ref) : null;
  if (!match) return null;
  return { base: match[1].split('/').map(unpointerSegment).join('.'), alpha: value.alpha };
}

/** The `$value` of a colour composed from `base` (a dotted token path) at `alpha` (0-1). */
export function composedColor(base, alpha) {
  return {
    colorSpace: 'srgb',
    components: { $ref: `#/${base.split('.').map(pointerSegment).join('/')}/$value/components` },
    alpha,
  };
}

/**
 * Units the 2025.10 Format has no form for (`dimension` takes only px and
 * rem), keyed by the `$extensions["org.altitude.token"].cssUnit` a `number`
 * token carries. Its CSS text is the number followed by `css` (lore
 * decision/percent-tracking-is-a-number). The token build applies its own
 * tracking conversion on top (`1%` -> `0.01em`, letter-spacing/length); the
 * resolver publishes this table in its extension.
 */
export const UNIT_CONVENTIONS = Object.freeze({
  '%': Object.freeze({ css: '%', description: 'Percent. Letter-spacing: of the element\'s font size (the build emits 1% as 0.01em). Border radius: of the box. Gradient position: of the box.' }),
  deg: Object.freeze({ css: 'deg', description: 'Degrees: gradient angles, rotation and skew (Mortar\'s com.fig.cssUnit "deg").' }),
});

/** The CSS unit a `number` token declares through its extension, or null. */
export const cssUnitOf = (token) => token?.$extensions?.['org.altitude.token']?.cssUnit ?? null;

/** `[x1, y1, x2, y2]` from either form; the `ease` and `linear` keywords count. */
const KEYWORD_CURVES = { ease: [0.25, 0.1, 0.25, 1], linear: [0, 0, 1, 1] };
export function readCubicBezier(value) {
  if (Array.isArray(value) && value.length === 4 && value.every((n) => typeof n === 'number')) return [...value];
  if (typeof value === 'string' && !isAlias(value)) {
    if (KEYWORD_CURVES[value.trim()]) return [...KEYWORD_CURVES[value.trim()]];
    const match = /^cubic-bezier\(([^)]+)\)$/.exec(value.trim());
    if (match) {
      const parts = match[1].split(',').map((n) => Number.parseFloat(n));
      if (parts.length === 4 && parts.every(Number.isFinite)) return parts;
    }
  }
  return null;
}

/** The CSS keyword a curve equals, if any (`ease`, `linear`), so the build keeps emitting it. */
export function curveKeyword(curve) {
  if (!Array.isArray(curve)) return null;
  for (const [name, points] of Object.entries(KEYWORD_CURVES)) if (points.every((p, i) => p === curve[i])) return name;
  return null;
}

/** `["Family", …]` from either form: a stack string is split on commas and unquoted. */
export function readFontFamily(value) {
  if (Array.isArray(value)) return value.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim());
  if (typeof value === 'string' && !isAlias(value)) {
    return value.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  }
  return null;
}

/** A plain number from a `number` token, from either form (a numeric string still counts). */
export function readNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && !isAlias(value) && /^-?\d*\.?\d+$/.test(value.trim())) return Number.parseFloat(value);
  return null;
}

/** A numeric font weight (1-1000) from a number, a DTCG keyword, or a Figma style name. */
const WEIGHT_NAMES = {
  thin: 100, hairline: 100, 'extra-light': 200, 'ultra-light': 200, extralight: 200, light: 300,
  normal: 400, regular: 400, book: 400, medium: 500, 'semi-bold': 600, 'demi-bold': 600, semibold: 600,
  bold: 700, 'extra-bold': 800, 'ultra-bold': 800, extrabold: 800, black: 900, heavy: 900,
  'extra-black': 950, 'ultra-black': 950,
};
/** Figma's font-style names for the numeric weights Altitude authors. */
export const FIGMA_WEIGHT_NAMES = Object.freeze({ 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black' });

export function readFontWeight(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && !isAlias(value)) {
    const text = value.trim();
    if (/^\d+$/.test(text)) return Number(text);
    return WEIGHT_NAMES[text.toLowerCase().replace(/\s+/g, '')] ?? WEIGHT_NAMES[text.toLowerCase()] ?? null;
  }
  return null;
}

/** A shadow layer with 2025.10 keys, from either form (Tokens Studio's `x`/`y`/`type` included). */
export function readShadowLayer(layer) {
  if (!isObject(layer)) return null;
  const { x, y, type, offsetX, offsetY, inset, ...rest } = layer;
  return {
    ...rest,
    offsetX: offsetX ?? x,
    offsetY: offsetY ?? y,
    inset: typeof inset === 'boolean' ? inset : type === 'innerShadow',
  };
}

/**
 * The CSS text of a value, whichever form it is in: what the pre-2025.10
 * source literally held. Strings (the legacy text, or an alias) pass through
 * untouched; only the 2025.10 object and array forms are rendered, so any
 * `$value` can be passed through. `token` supplies the `cssUnit` extension of
 * a unit-less `number`.
 */
export function cssValue(value, type, token = null) {
  if (typeof value === 'number') {
    const unit = token ? cssUnitOf(token) : null;
    return unit ? `${value}${UNIT_CONVENTIONS[unit]?.css ?? unit}` : String(value);
  }
  if (typeof value !== 'object' || value === null) return value;
  switch (type) {
    case 'color': {
      const color = readColor(value);
      if (!color) return value;
      return color.a < 1 ? `#${color.hex.slice(1, 7)}${channel(color.a)}` : color.hex;
    }
    case 'dimension':
    case 'duration': {
      const unit = readUnitValue(value);
      return unit ? `${unit.value}${unit.unit}` : value;
    }
    case 'cubicBezier': {
      const curve = readCubicBezier(value);
      return curve ? (curveKeyword(curve) ?? curve) : value;
    }
    case 'fontFamily': {
      const families = readFontFamily(value);
      return families ? families.join(', ') : value;
    }
    default:
      if (isObject(value) && typeof value.value === 'number' && typeof value.unit === 'string') return `${value.value}${value.unit}`;
      if (isObject(value) && Array.isArray(value.components)) return cssValue(value, 'color');
      return value;
  }
}

/**
 * A token node in the pre-2025.10 form the token build's transforms and the
 * Figma tooling were written for: `$value` as CSS text, shadow layers with
 * `x` / `y` / `type`, and a composed colour as its `{base}` alias plus the
 * `com.figma.expression` COMPOSE_COLOR marker (alpha 0-100). One
 * implementation of that relationship, shared by the build's
 * `dtcg-2025-text` preprocessor and the Figma variable sync (Mortar ADR 0008
 * §1). Returns a new node; the input is not changed.
 */
export function legacyLeaf(node, type = node?.$type) {
  if (!node || typeof node !== 'object' || !('$value' in node)) return node;
  const value = node.$value;
  const composed = readComposedColor(value);
  if (composed) {
    return {
      ...node,
      $value: `{${composed.base}}`,
      $extensions: { ...node.$extensions, 'com.figma.expression': { function: 'COMPOSE_COLOR', alpha: round(composed.alpha * 100) } },
    };
  }
  if (type === 'shadow' && value && typeof value === 'object') {
    const layer = (l) => {
      if (typeof l === 'string') return l;
      const { offsetX, offsetY, inset, ...rest } = readShadowLayer(l);
      const out = { x: cssValue(offsetX, 'dimension'), y: cssValue(offsetY, 'dimension') };
      for (const [k, v] of Object.entries(rest)) out[k] = cssValue(v, k === 'color' ? 'color' : 'dimension');
      return { ...out, type: inset ? 'innerShadow' : 'dropShadow' };
    };
    return { ...node, $value: Array.isArray(value) ? value.map(layer) : layer(value) };
  }
  // A font weight is a DTCG number in the source; the pre-2025.10 form (and a
  // Figma STRING variable, which binds a text style's fontStyle) is the style
  // name.
  if (type === 'fontWeight' && typeof value === 'number') {
    return { ...node, $value: FIGMA_WEIGHT_NAMES[value] ?? String(value) };
  }
  if (type === 'transition' && isObject(value)) {
    return { ...node, $value: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cssValue(v, k === 'timingFunction' ? 'cubicBezier' : 'duration')])) };
  }
  return { ...node, $value: cssValue(value, type, node) };
}
