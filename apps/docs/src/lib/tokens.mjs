/**
 * Tokens page data — generated from the library's built token layer
 * (`@southleft/al-web-components/tokens.json`, emitted by Style Dictionary v5 from the
 * DTCG sources in `styles/tokens-dtcg/`).
 *
 * The design canvas's Foundations artboard typed its swatch hexes inline
 * (#4375FF, #F8F8F6, …). Every one of them turns out to be a token value, so
 * this module reads them instead: the ramps, their step names, the spacing
 * scale, the radii, the shadows and the type presets are all whatever the
 * pipeline currently emits. A retuned ramp updates the page with no edit here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';

const REPO_ROOT = repoRoot();
// The token build's own output (`styles/dist/`, written by `build:tokens`), not
// the package's `dist/css/` copy, which only a full library build refreshes: a
// token edit shows up after `build:tokens`, which the dev server runs on save
// (astro.config.mjs, al-docs-tokens).
const TOKENS_PATH = path.join(REPO_ROOT, 'libs', 'al-web-components', 'styles', 'dist', 'tokens.json');

/** @type {Record<string, string>} */
export const TOKENS = JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf8'));

export const TOKEN_COUNT = Object.keys(TOKENS).length;

/** Resolve `var(--al-x)` chains against the same map (bounded, cycle-safe). */
export function resolve(value, depth = 0) {
  if (typeof value !== 'string' || depth > 8) return value;
  const ref = value.match(/^var\(--([a-z0-9-]+)\)$/);
  if (!ref) return value;
  const next = TOKENS[ref[1]];
  return next === undefined ? value : resolve(next, depth + 1);
}

const entries = Object.entries(TOKENS);

/** Every token whose name starts with `prefix`, as `{name, key, value, raw}`. */
export function group(prefix) {
  return entries
    .filter(([key]) => key.startsWith(prefix))
    .map(([key, raw]) => ({
      key,
      cssVar: `--${key}`,
      name: key.slice(prefix.length).replace(/^-/, '') || '(base)',
      raw,
      value: resolve(raw),
    }));
}

/**
 * Color ramps: `al-color-<family>-<step>` collapsed into one row per family.
 * Family and step names are READ, never listed — see the ORDER note below for
 * the one place a name appears, and what it does and does not control.
 *
 * This used to match `al-color-(brand|neutral)-([a-z]+)-([a-z0-9]+)`, which was
 * the naming before the ramps were renumbered to `color.<family>.100-900` and
 * the `color.brand.*` namespace retired. After that rename exactly two keys in
 * the whole token set still matched — the legacy `neutral-dark` and
 * `neutral-light` scales — so this page rendered 2 ramps and silently dropped
 * primary, secondary, tertiary, neutral, danger, info, success, warning and
 * transparent. Nine families, invisible, on the page whose entire job is to show
 * them. Measured 2026-09-04.
 *
 * The alpha ramps (`al-color-<family>-alpha-<stop>-<pct>`) are deliberately NOT
 * folded in here: they are overlay values, not a lightness scale, and a chip
 * strip is the wrong specimen for them — a 10% tint over the page ground reads
 * as "nearly the background" in every family.
 */
export function colorRamps() {
  /** @type {Map<string, {family: string, label: string, prefix: string, steps: {name: string, value: string, key: string}[]}>} */
  const ramps = new Map();
  for (const [key, raw] of entries) {
    // `neutral-dark-100` keeps its two-word family; `primary-500` has one. A
    // digit can never be part of a family name, which is what excludes the
    // alpha keys (`primary-alpha-500-30`) without naming them.
    const m = /^al-color-([a-z]+(?:-(?:dark|light))?)-(\d+)$/.exec(key);
    if (!m) continue;
    const family = m[1];
    if (!ramps.has(family)) {
      ramps.set(family, {
        family,
        label: family.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        prefix: `--al-color-${family}-*`,
        steps: [],
      });
    }
    ramps.get(family).steps.push({ name: m[2], value: resolve(raw), key });
  }
  for (const ramp of ramps.values()) {
    ramp.steps.sort((a, b) => Number(a.name) - Number(b.name) || a.name.localeCompare(b.name));
  }

  /*
   * ORDER ONLY — never membership. A family absent from this list still renders;
   * it sorts after the ones named here, alphabetically. So adding a ramp to the
   * token set needs no edit in this file, which is the property the old
   * hardcoded pattern quietly lost.
   */
  const ORDER = ['primary', 'secondary', 'tertiary', 'neutral', 'danger', 'warning', 'success', 'info', 'transparent'];
  const rank = (f) => { const i = ORDER.indexOf(f); return i === -1 ? ORDER.length : i; };
  return [...ramps.values()].sort(
    (a, b) => rank(a.family) - rank(b.family) || a.family.localeCompare(b.family)
  );
}

/** The spacing scale, ordered by resolved pixel value. */
export function spacingScale() {
  return group('al-theme-space')
    .map((token) => ({ ...token, px: parseFloat(token.value) || 0 }))
    .sort((a, b) => a.px - b.px);
}

/** Radii, ordered by resolved pixel value (`round`/`pill` sort last). */
export function radiusScale() {
  const px = (v) => (/^-?\d/.test(v) && v.endsWith('px') ? parseFloat(v) : 1e6);
  return group('al-border-radius')
    .filter((t) => !t.key.startsWith('al-theme-'))
    .sort((a, b) => px(a.value) - px(b.value));
}

/** Elevation, ordered by resolved blur depth. */
export function shadowScale() {
  return group('al-box-shadow').sort(
    (a, b) => (parseInt(a.name, 10) || 999) - (parseInt(b.name, 10) || 999)
  );
}

/*
 * THE FIVE SCALES BELOW restore what `.storybook/components/tokens/` used to
 * show. The Tokens page already rendered colour, typography, spacing, radius and
 * shadow; border-width, breakpoints, layout widths, opacity and z-index had
 * their only visual home in Storybook, which was deleted 2026-08-25. The DATA
 * was never lost — every one of these was already in `llms-tokens.txt` — so
 * this is a rendering gap, and each is four lines because `group()` does the
 * work.
 *
 * All five sort NUMERICALLY on the resolved value, not lexically. A lexical
 * sort puts `al-z-index-1000` before `al-z-index-200` and makes a scale look
 * arbitrary, which is the one thing a scale must not do.
 */

/** Border widths, thinnest first. */
export function borderWidthScale() {
  return group('al-border-width').sort((a, b) => parseFloat(a.value) - parseFloat(b.value));
}

/** Responsive breakpoints, narrowest first. */
export function breakpointScale() {
  return group('al-breakpoint').sort((a, b) => parseFloat(a.value) - parseFloat(b.value));
}

/** Layout max-widths, narrowest first. */
export function layoutScale() {
  return group('al-layout').sort((a, b) => parseFloat(a.value) - parseFloat(b.value));
}

/** Opacity steps, 0 to 100. */
export function opacityScale() {
  return group('al-opacity').sort((a, b) => parseFloat(a.value) - parseFloat(b.value));
}

/** Stacking order, lowest first. */
export function zIndexScale() {
  return group('al-z-index').sort((a, b) => parseFloat(a.value) - parseFloat(b.value));
}

/** The type ramp — one row per `al-typography-preset-*`. */
export function typeScale() {
  return group('al-typography-preset')
    .map((token) => {
      const size = /(\d+(?:\.\d+)?)rem/.exec(token.value);
      return { ...token, px: size ? parseFloat(size[1]) * 16 : 0 };
    })
    .sort((a, b) => b.px - a.px || a.name.localeCompare(b.name));
}

/* --------------------------------------------- per-project values, by mode */

/**
 * WHAT A TOKEN ACTUALLY RESOLVES TO, PER DESIGN SYSTEM AND PER MODE.
 *
 * `tokens.json` above is ONE column of values: the base bundle's `:root` block.
 * That block carries the DARK semantic values (measured 2026-11-29: every
 * declaration in each project's `[data-al-mode='dark']` block equals its `:root`
 * declaration), while `<al-theme>` with no mode renders LIGHT. So a values
 * table read from it told an agent `--al-theme-color-content-neutral-default`
 * was #f1f0ea — the dark-mode text colour — for the mode every page starts in.
 * And it was the same table on every site: Southleft's "every token" section
 * was byte-identical to Altitude's although its stylesheet redeclares the
 * palette.
 *
 * The truth is the design system's own stylesheet, `project/<id>.css`
 * (emitted by `styles/tokens-config.v5.mjs`, served as the package export
 * `./project/*`). It has three blocks:
 *
 *   `:root, [data-al-project='<id>']`   every token, default mode
 *   `[data-al-mode='light']`             the light deltas
 *   `[data-al-mode='dark']`              the dark deltas
 *
 * and `<al-theme mode>` mirrors `mode` onto `data-al-mode`, so a value in
 * mode M is: the M block's declaration, else the base block's, else the
 * shared base bundle's. `var()` references resolve against that SAME lookup,
 * because custom properties substitute on the element that declares them.
 *
 * A project with no stylesheet (a third system that has not built one yet)
 * reports `available: false` and falls back to the base bundle in both modes,
 * saying so, rather than borrowing another system's file.
 */
const PROJECT_CSS_DIR = path.join(REPO_ROOT, 'libs', 'al-web-components', 'styles', 'dist', 'css', 'project');
const MAIN_CSS = path.join(REPO_ROOT, 'libs', 'al-web-components', 'dist', 'css', 'main.css');

/** `--al-x: v;` declarations of one CSS block body, in order. */
function declarations(body) {
  const map = new Map();
  for (const match of body.matchAll(/(--al-[a-z0-9-]+)\s*:\s*([^;]+);/g)) map.set(match[1].slice(2), match[2].trim());
  return map;
}

/**
 * The custom properties the base bundle (`css/main.css`) actually EMITS on
 * `:root`. Not every `tokens.json` name is one: the `al-breakpoint-*` values
 * are SCSS/JSON only, because a custom property cannot be read inside a media
 * query — so `var(--al-breakpoint-md)` resolves to nothing, and a table that
 * told an agent to "write them as var(--al-…)" was wrong for exactly those.
 */
const EMITTED = (() => {
  try {
    const source = fs.readFileSync(MAIN_CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // The first `:root { … }` rule body. Comments are stripped first (main.css
    // documents `:root` in prose), and the selector may follow a `;` (an
    // `@layer` statement) or a `}` — so it is anchored on neither.
    const root = /(?:^|[;}])\s*:root\s*\{([^{}]*)\}/.exec(source);
    return root ? new Set(declarations(root[1]).keys()) : null;
  } catch {
    return null;
  }
})();

const BUNDLE_CACHE = new Map();

/**
 * One project's stylesheet, parsed into its three blocks.
 *
 * @param {{ id: string }} project
 * @returns {{ available: boolean, file: string, reason: string | null,
 *   base: Map<string,string>, light: Map<string,string>, dark: Map<string,string> }}
 */
export function projectBundle(project) {
  const cached = BUNDLE_CACHE.get(project.id);
  if (cached) return cached;
  const file = `project/${project.id}.css`;
  const absolute = path.join(PROJECT_CSS_DIR, `${project.id}.css`);
  let result;
  try {
    const source = fs.readFileSync(absolute, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const blocks = { base: new Map(), light: new Map(), dark: new Map() };
    for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = match[1].trim();
      // Each rule names the scheme/theme attribute and its v2 alias
      // (`[data-al-color-scheme='light'], [data-al-mode='light']`); either name
      // identifies the block.
      const which = /data-al-(?:color-scheme|mode)=['"]?light/.test(selector)
        ? 'light'
        : /data-al-(?:color-scheme|mode)=['"]?dark/.test(selector)
          ? 'dark'
          : // An axis rule names :root too (the reduced-motion block is
            // `:where(:root, [data-al-motion]):not(…)`); it is a mode, not the base.
            /:root|data-al-(?:theme|project)=/.test(selector) &&
              !/data-al-(?!theme=|project=|color-scheme|mode)[a-z-]+/.test(selector)
            ? 'base'
            : null;
      if (!which) continue;
      for (const [name, raw] of declarations(match[2])) blocks[which].set(name, raw);
    }
    result = { available: blocks.base.size > 0, file, reason: blocks.base.size ? null : `${file} declares no :root block.`, ...blocks };
  } catch (error) {
    result = {
      available: false,
      file,
      reason:
        error.code === 'ENOENT'
          ? `No ${file} has been built for this design system, so its values below are the shared base bundle's (build it with \`pnpm --filter @southleft/al-web-components build:tokens\`).`
          : `${file} could not be read: ${error.message}`,
      base: new Map(),
      light: new Map(),
      dark: new Map(),
    };
  }
  BUNDLE_CACHE.set(project.id, result);
  return result;
}

/** rem → px at the 16px root, so `0.5rem` and `8px` compare equal. */
function normalizeLength(value) {
  return String(value).replace(/(-?\d*\.?\d+)rem\b/g, (_, n) => `${+(parseFloat(n) * 16).toFixed(4)}px`);
}

/**
 * Resolve every `var(--al-…)` inside `raw` against one mode's lookup. Bounded
 * and cycle-safe; a name the lookup does not know is left as written, which is
 * what the browser would do (minus the fallback, which no token here uses).
 */
function resolveIn(raw, lookup, depth = 0) {
  if (typeof raw !== 'string' || depth > 12) return raw;
  return raw.replace(/var\(--([a-z0-9-]+)\)/g, (whole, name) => {
    const next = lookup(name);
    return next === undefined ? whole : resolveIn(next, lookup, depth + 1);
  });
}

/**
 * Every token name with its LIGHT and DARK value under one project's
 * stylesheet. The name set is the base bundle's (`tokens.json`) plus anything
 * the project's stylesheet declares that the base does not.
 *
 * Each row: `{ name, cssProperty, light: {raw, value}, dark: {raw, value} }`.
 * `cssProperty` is false for a name that is a VALUE ONLY — emitted by neither
 * stylesheet, so unusable as `var(--…)`.
 */
const VALUES_CACHE = new Map();

export function tokenValuesFor(project) {
  const cached = VALUES_CACHE.get(project.id);
  if (cached) return cached;
  const bundle = projectBundle(project);
  const names = new Set([...Object.keys(TOKENS), ...bundle.base.keys(), ...bundle.light.keys(), ...bundle.dark.keys()]);
  const lookupFor = (mode) => (name) => bundle[mode].get(name) ?? bundle.base.get(name) ?? TOKENS[name];
  const light = lookupFor('light');
  const dark = lookupFor('dark');
  const rows = [...names]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((name) => {
      const lightRaw = light(name);
      const darkRaw = dark(name);
      return {
        name,
        cssProperty: bundle.base.has(name) || bundle.light.has(name) || bundle.dark.has(name) || (EMITTED?.has(name) ?? true),
        light: { raw: lightRaw, value: resolveIn(lightRaw, light) },
        dark: { raw: darkRaw, value: resolveIn(darkRaw, dark) },
      };
    });
  const result = {
    available: bundle.available,
    reason: bundle.reason,
    file: bundle.file,
    rows,
    count: rows.length,
    customProperties: rows.filter((row) => row.cssProperty).length,
    valueOnly: rows.filter((row) => !row.cssProperty).map((row) => row.name),
    /**
     * Which mode a page gets when NOTHING sets one — no `<al-theme>`, no
     * `data-al-mode` anywhere: the `:root` block. Derived by comparing that
     * block with the two mode blocks, never assumed.
     */
    rootMode: (() => {
      if (!bundle.available) return null;
      const same = (mode) => [...bundle[mode]].every(([name, raw]) => bundle.base.get(name) === raw);
      if (same('dark') && !same('light')) return 'dark';
      if (same('light') && !same('dark')) return 'light';
      return null;
    })(),
  };
  VALUES_CACHE.set(project.id, result);
  return result;
}

/* ---------------------------------------------------------- brand overrides */

/**
 * V3 NAMES ONLY (2026-12-04, issue #110). Through the v3 release the bundles
 * emit every v2 name (`--al-theme-*`, `--al-color-*` …) beside its successor,
 * so a brand delta read from all rows listed each difference twice and taught
 * the v2 spelling. Every emitted name is either a v3 tier name or an entry in
 * `.altitude/token-rename-map.json` (measured: no third kind), so the prefix is
 * an exact partition. Tier 3 and Tier 4 are never declared by a bundle, so only
 * Tier 1 and Tier 2 can appear here.
 */
const V3_NAME = /^al-(primitive|semantic)-/;
const v3Rows = (rows) => rows.filter((row) => V3_NAME.test(row.name));

/**
 * What ONE design system changes about the token layer — the properties whose
 * resolved value, in light or in dark, differs from the REFERENCE system's.
 *
 * The reference is the registry's default project, whose stylesheet is the
 * base bundle (its `:root` block declares the same values as `css/main.css`).
 * Comparing a system against it, mode for mode, answers the question the
 * Tokens page asks — "what does this brand move?" — and nothing else.
 *
 * This used to read the `:host([brand='<id>'])` partials in
 * `styles/dist-v5/scss/host/`, which nothing loads since the brand attribute
 * was removed (2026-09-10), and compared each LIGHT-block value against the
 * base `:root` (dark) value. So mode differences were reported as brand
 * differences — "Altitude redeclares 125 properties" when 99 of them were
 * identical to the base — and a reader could not find the handful that matter.
 * Only differing rows are returned now, normalised (`0.5rem` equals `8px`).
 *
 * @param {object} project   a docs project record (projects.mjs)
 * @param {object} reference the default project's record
 */
export function brandOverrides(project, reference) {
  const own = tokenValuesFor(project);
  const isReference = !reference || reference.id === project.id;
  if (!own.available) {
    return { available: false, isReference, reference: reference ?? null, file: own.file, compared: 0, properties: [], reason: own.reason };
  }
  if (isReference) {
    return {
      available: true,
      isReference: true,
      reference: null,
      file: own.file,
      compared: v3Rows(own.rows).length,
      properties: [],
      reason:
        `This is the reference design system: ${own.file} is the base bundle, plus a light and a dark block. ` +
        'Every other system on this site is described as its differences from this one.',
    };
  }
  const theirs = new Map(tokenValuesFor(reference).rows.map((row) => [row.name, row]));
  const differs = (a, b) => normalizeLength(a ?? '') !== normalizeLength(b ?? '');
  const properties = v3Rows(own.rows)
    .map((row) => {
      const ref = theirs.get(row.name);
      const light = differs(row.light.value, ref?.light.value);
      const dark = differs(row.dark.value, ref?.dark.value);
      if (!light && !dark) return null;
      return {
        name: `--${row.name}`,
        modes: [light && 'light', dark && 'dark'].filter(Boolean),
        light: row.light.value,
        dark: row.dark.value,
        referenceLight: ref?.light.value ?? null,
        referenceDark: ref?.dark.value ?? null,
        /** For the single-value renderers: the mode-independent value when both modes agree. */
        value: row.light.value === row.dark.value ? row.light.value : `${row.light.value} / ${row.dark.value}`,
        base: ref ? (ref.light.value === ref.dark.value ? ref.light.value : `${ref.light.value} / ${ref.dark.value}`) : null,
      };
    })
    .filter(Boolean);
  return {
    available: true,
    isReference: false,
    reference,
    file: own.file,
    compared: v3Rows(own.rows).length,
    properties,
    reason: properties.length
      ? null
      : `${own.file} resolves every token to the same value as the reference system, in both modes.`,
  };
}
