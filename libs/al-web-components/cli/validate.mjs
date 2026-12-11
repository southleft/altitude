#!/usr/bin/env node
/**
 * Altitude — design-system usage validator (shippable CLI)
 *
 * A fresh, dependency-free validator that checks how code USES Altitude — both the web components
 * (`<al-*>` custom elements) and the @southleft/al-react JSX wrappers (`<ALButton/>` from `@southleft/al-react`) — against
 * the library's own Custom Elements Manifest, and returns actionable, self-heal-oriented feedback
 * so an agent can fix invalid usage on its own.
 *
 *   npx altitude-validate <file-or-dir>          # human report, non-zero exit on any ERROR
 *   npx altitude-validate --json <file-or-dir>   # one JSON envelope on stdout (for agents)
 *   npx altitude-validate --strict <file-or-dir> # warnings fail too
 *   pnpm --filter @southleft/al-web-components validate:usage <file-or-dir>   # in-repo
 *
 * The contract source is the shipped `custom-elements.json` (CEM) — the same manifest the
 * analyzer generates from the components. This CLI is a READER of that manifest, never a second
 * source of truth, so it cannot drift from the real component API. Union attribute types in the
 * CEM (e.g. `'primary' | 'neutral' | 'bare' | 'secondary' | 'tertiary'`) become the allowed enum
 * values; an array- or object-typed attribute (`Array<ALTableColumn>`) must carry valid JSON;
 * a CEM `deprecated` on an element or attribute becomes a warning that names the replacement.
 * The token contract comes from the shipped token set the same way: `dist/css/tokens.json` when
 * the package has been built, otherwise the tracked DTCG source under `styles/tokens/`.
 * No token, slot or attribute name is ever hardcoded here; the one table of names this CLI
 * reads, the removed-attribute hints, is documentation data in `repair-map.json`.
 *
 * It is intentionally framework-agnostic: it scans `<al-*>` tags out of any markup surface Altitude
 * is consumed from — plain HTML, Svelte, Astro, Angular/Vue templates, or Lit `html` templates —
 * plus `<AL*>` @southleft/al-react wrappers in JSX/TSX (resolved via each file's `@southleft/al-react` imports). It is
 * tolerant of binding syntax (`[x]=`, `:x=`, `?x=`, `.x=`, `bind:x`, `{expr}`, `${expr}`) and JSX
 * `{...spread}`, which it marks dynamic and skips for value checks (still counted as present).
 * An expression is skipped WHOLE, at any nesting depth: the `>` of an arrow function, a nested
 * object literal or a string inside `${…}` / `{…}` neither ends the tag nor reads as an attribute.
 *
 * Checks (each maps to a numbered rule in the repo-root `llms.txt`):
 *   unknown-component / unknown-attribute / invalid-enum / type-mismatch  — rule 3
 *   unknown-slot                                                          — rule 3
 *   deprecated           (warning)                                        — rule 3
 *   false-boolean        (warning)                                        — rule 3
 *   phantom-token                                                         — rule 2
 *   raw-value            (warning)                                        — rule 1
 *   handrolled-layout    (warning)                                        — rule 5
 *   missing-theme-host                                                    — rule 4
 *   root-mode            (warning)                                        — rule 4
 *   missing-project-stylesheet (warning)                                  — rule 4
 *   mixed-registration   (warning)                                        — rule 6
 *   a11y-name                                                             — component guidance
 *
 * Each violation carries a STABLE machine code, a did-you-mean suggestion where useful, and a
 * concrete `fix` sourced from cli/repair-map.json. Prose guide: cli/REPAIR.md.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join, dirname } from 'node:path';

/**
 * Stable error codes — the machine contract. APPEND-ONLY: a code's meaning never changes, a code
 * is never renumbered, repurposed or removed. Add new rules at the bottom.
 */
const CODES = Object.freeze({
  'unknown-component': 'ERR_UNKNOWN_COMPONENT',
  'unknown-attribute': 'ERR_UNKNOWN_ATTRIBUTE',
  'invalid-enum': 'ERR_INVALID_ENUM',
  'type-mismatch': 'ERR_TYPE_MISMATCH',
  'unknown-slot': 'ERR_UNKNOWN_SLOT',
  'phantom-token': 'ERR_PHANTOM_TOKEN',
  'raw-value': 'WARN_RAW_VALUE',
  'handrolled-layout': 'WARN_HANDROLLED_LAYOUT',
  'missing-theme-host': 'ERR_MISSING_THEME_HOST',
  'mixed-registration': 'WARN_MIXED_REGISTRATION',
  'a11y-name': 'ERR_A11Y_NAME',
  // Added 2026-11-29.
  'deprecated': 'WARN_DEPRECATED',
  'root-mode': 'WARN_ROOT_MODE',
  'missing-project-stylesheet': 'WARN_MISSING_PROJECT_STYLESHEET',
  'false-boolean': 'WARN_FALSE_BOOLEAN',
});

/** A code beginning `WARN_` is advisory: it never fails the build unless `--strict` is passed. */
const severityOf = (code) => (String(code).startsWith('WARN_') ? 'warning' : 'error');

const REPAIR = JSON.parse(readFileSync(new URL('./repair-map.json', import.meta.url), 'utf8'));

// Attributes valid on any element — never flagged unknown-attribute.
const GLOBAL_ATTRS = new Set([
  'slot', 'id', 'class', 'classname', 'style', 'part', 'exportparts', 'title', 'hidden', 'dir',
  'lang', 'role', 'tabindex', 'is', 'contenteditable', 'draggable', 'spellcheck', 'translate',
  'inert', 'popover', 'autofocus', 'key', 'ref', 'itemprop', 'itemscope', 'itemtype', 'accesskey',
  'children', 'dangerouslysetinnerhtml', // React-only, harmless on any element
]);

// Props on the `ALElement` base class, inherited by every Altitude component. The CEM analyzer
// does not surface inherited base-class attributes per element, so they'd otherwise read as
// unknown on every component. Keep in sync with components/ALElement.ts.
const ALTITUDE_BASE_ATTRS = new Set(['styleModifier']);

// Extensions worth scanning for Altitude usage across every framework surface.
const SCAN_EXT = /\.(html?|svelte|astro|vue|[jt]sx?|mjs|cjs|md|mdx|liquid|hbs|handlebars|erb|php)$/i;

// HTML void elements — they never open a nesting scope.
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
  'meta', 'param', 'source', 'track', 'wbr']);

// ── contract (CEM) ─────────────────────────────────────────────────────────────────────────────
function resolveCemPath(override) {
  const candidates = [
    override,
    process.env.ALTITUDE_CEM,
    fileURLToPath(new URL('../custom-elements.json', import.meta.url)), // package root, sibling of cli/
    fileURLToPath(new URL('../dist/custom-elements.json', import.meta.url)),
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

/**
 * Split a TypeScript type on its TOP-LEVEL `|` only. `Array<'a' | 'b'>` is one part, not two: a
 * naive split read the inner literals as enum values of the attribute itself.
 */
function splitUnion(text) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === quote && s[i - 1] !== '\\') quote = null; continue; }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if ('<({['.includes(c)) depth++;
    else if ('>)}]'.includes(c)) depth = Math.max(0, depth - 1);
    else if (c === '|' && depth === 0) { parts.push(s.slice(start, i)); start = i + 1; }
  }
  parts.push(s.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** `Array<T>`, `ReadonlyArray<T>`, `T[]` — a Lit `type: Array` property, parsed with JSON.parse. */
const ARRAY_TYPE = /^(?:readonly\s+)?(?:(?:Readonly)?Array<[\s\S]*>|[\s\S]*\[\])$/;
/** `Record<K, V>`, `object`, an inline `{ … }` — a Lit `type: Object` property. A bare interface
 * name (`FileUploadTextConfig`) is NOT matched: it may as well alias a string union. */
const OBJECT_TYPE = /^(?:Record<[\s\S]*>|object|\{[\s\S]*\})$/;

/** Parse a CEM `type.text` union into what values an attribute legally accepts. */
function parseType(text) {
  const t = { literals: [], booleanOk: false, numberOk: false, stringOk: false, freeform: false, jsonShape: null };
  if (!text) { t.freeform = true; return t; }
  const shapes = new Set();
  let other = false;
  for (const part of splitUnion(text)) {
    const lit = /^'(.*)'$/.exec(part) || /^"(.*)"$/.exec(part);
    if (lit) t.literals.push(lit[1]);
    else if (part === 'boolean') t.booleanOk = true;
    else if (part === 'number') t.numberOk = true;
    else if (part === 'string') t.stringOk = true;
    else if (part === 'null' || part === 'undefined') continue;
    else {
      t.freeform = true; // object/array/complex — don't enum-check
      if (ARRAY_TYPE.test(part)) shapes.add('array');
      else if (OBJECT_TYPE.test(part)) shapes.add('object');
      else other = true;
    }
  }
  // Only a type that is NOTHING BUT arrays (or nothing but objects) is known to arrive through
  // JSON.parse. A union with a string, a number, a literal or an opaque name accepts more.
  if (shapes.size === 1 && !other && !t.literals.length && !t.booleanOk && !t.numberOk && !t.stringOk) {
    t.jsonShape = [...shapes][0];
  }
  return t;
}

/**
 * The CEM's `slots` array is DOCUMENTATION (`@slot` JSDoc), and it is demonstrably incomplete:
 * `al-drawer` renders `header` / `footer` / `trigger` slots but documents only the default one,
 * and `al-select` renders `before` but documents only `field-note` / `error`. Checking slot names
 * against the CEM alone therefore reports correct, shipped markup as wrong — 15 false positives
 * across apps/react, apps/svelte and apps/astro when measured.
 *
 * So the slot contract is read from the shipped compiled component instead (`dist/<module>.js`,
 * in the package `files` list), and unioned with the CEM's documented names. When that evidence
 * is unavailable, or the component builds a slot name dynamically, slot checking is SKIPPED for
 * that element rather than guessed at.
 */
function readSlotEvidence(modulePath, pkgRoot) {
  if (!modulePath) return null;
  const rel = String(modulePath).replace(/\.ts$/, '.js');
  const js = [
    pkgRoot ? join(pkgRoot, 'dist', rel) : null,
    pkgRoot ? join(pkgRoot, rel) : null,
    fileURLToPath(new URL(`../dist/${rel}`, import.meta.url)),
  ].filter(Boolean).find((p) => existsSync(p));
  if (!js) return null;
  let src;
  try { src = readFileSync(js, 'utf8'); } catch { return null; }
  if (/<slot\b[^>]*\bname\s*=\s*[^"'\s>]/.test(src)) return null; // dynamic slot name — unknowable
  return new Set([...src.matchAll(/<slot\b[^>]*\bname\s*=\s*["']([^"']+)["']/g)].map((x) => x[1]));
}

/**
 * WHICH BOOLEAN PROPERTIES READ `"false"` AS FALSE. Lit's default Boolean converter turns an
 * attribute ON whenever it is present (`value !== null`), so `isDisabled="false"` DISABLES the
 * element — on every component that does not install its own converter. Some do (al-toggle,
 * al-textarea, al-tooltip, al-alert's `isActive` …), most do not, and the CEM records neither.
 *
 * So the evidence is read from the component's own module, the same way slot names are: the
 * TypeScript source next to the manifest when it is there (this repo), else the compiled module
 * in `dist/` (an installed package). Each `property({ … })` decorator is matched to the property
 * it decorates; the result maps property name → `{ boolean, converter }`. A property this cannot
 * find is simply absent — unknown, never guessed — and is not checked.
 */
function readBooleanEvidence(modulePath, pkgRoot) {
  if (!modulePath || !pkgRoot) return null;
  const source = join(pkgRoot, modulePath);
  const compiled = join(pkgRoot, 'dist', String(modulePath).replace(/\.ts$/, '.js'));
  const out = new Map();
  const note = (options, name) => {
    out.set(name, { boolean: /\btype\s*:\s*Boolean\b/.test(options), converter: /\bconverter\s*:/.test(options) });
  };
  try {
    if (existsSync(source) && /\.ts$/.test(source)) {
      const src = readFileSync(source, 'utf8');
      const re = /@property\(\s*\{([^()]*)\}\s*\)\s*(?:@\w+(?:\([^()]*\))?\s*)*(?:(?:public|protected|private|readonly|override|declare)\s+)*(?:accessor\s+|set\s+|get\s+)?([A-Za-z_$][\w$]*)/g;
      for (const m of src.matchAll(re)) note(m[1], m[2]);
      return out;
    }
    if (existsSync(compiled)) {
      const js = readFileSync(compiled, 'utf8');
      const re = /__decorateClass\(\[\s*property\(\s*\{([^()]*)\}\s*\)[^\]]*\],\s*[\w$]+\.prototype,\s*"([^"]+)"/g;
      for (const m of js.matchAll(re)) note(m[1], m[2]);
      return out;
    }
  } catch { /* unreadable module — no evidence */ }
  return null;
}

/**
 * MERGES SEVERAL MANIFESTS, later ones winning.
 *
 * A design system can ship a brand layer that supersedes base components under the
 * SAME tag: @southleft/sl-web-components redefines al-card, al-header and al-footer
 * for Southleft, and adds al-hero, al-cta-band, al-marquee, al-page-hero,
 * al-logo-wall and al-section-header. Reading only the base manifest reported all of
 * that correct, shipped markup as wrong — measured on apps/southleft, 15 unknown
 * components and 19 unknown al-card attributes, every one of which the brand layer
 * declares (`featured`, `href`, `image`, `heading`, `excerpt`, `fallback`, `target`,
 * `command`, `dashed`, ...).
 *
 * Order is the contract: pass base first, brand second, and the brand's definition
 * replaces the base's for any tag they share. That is the same precedence
 * `.altitude/ds-projects.json` states with `brandLibrary.supersedes`.
 */
function loadContracts(cemPaths) {
  const paths = Array.isArray(cemPaths) ? cemPaths : [cemPaths];
  const components = new Map();  // tagName   -> spec  (for `<al-*>` custom-element usage)
  const byClassName = new Map(); // className -> spec  (for @southleft/al-react wrappers: `<ALButton/>` -> ALButton)
  for (const cemPath of paths) loadOneCem(cemPath, components, byClassName);
  return { components, byClassName };
}

function loadOneCem(cemPath, components, byClassName) {
  const cem = JSON.parse(readFileSync(cemPath, 'utf8'));
  // Slot evidence is the compiled component NEXT TO ITS OWN manifest, not next to the
  // CLI — otherwise a brand module resolves against the base package and silently
  // reports `slotsKnown: false` for every brand component.
  const pkgRoot = dirname(cemPath);
  for (const mod of cem.modules ?? []) {
    for (const d of mod.declarations ?? []) {
      if (!d.customElement || !d.tagName) continue;
      const attrs = new Map();
      // A React wrapper (@lit/react) takes the element's PROPERTY names as props: `colorScheme`
      // and `textSize`, beside the attribute names React 19 passes through. Indexed separately
      // and read only for a React tag, because in HTML `colorScheme` is a different attribute.
      const props = new Map();
      const booleans = readBooleanEvidence(mod.path, pkgRoot);
      // HTML attribute names are case-INSENSITIVE, so the lookup index is lower-cased while the
      // entry keeps the canonical (authored) spelling for messages and did-you-mean output.
      for (const a of d.attributes ?? []) {
        const evidence = booleans?.get(a.fieldName ?? a.name) ?? null;
        const entry = {
          name: a.name,
          type: parseType(a.type?.text),
          typeText: a.type?.text,
          // `@deprecated` in the component's JSDoc: `true`, or the text naming the replacement.
          deprecated: a.deprecated ?? null,
          // true only when the module PROVES the attribute is a Lit Boolean with no converter of
          // its own — so a present value, "false" included, reads as true.
          falseReadsTrue: Boolean(evidence?.boolean && !evidence.converter),
        };
        attrs.set(String(a.name).toLowerCase(), entry);
        if (a.fieldName && a.fieldName.toLowerCase() !== String(a.name).toLowerCase()) {
          props.set(a.fieldName.toLowerCase(), { ...entry, name: a.fieldName });
        }
      }
      // Declared slots. `""` is the default slot; only NAMED slots can appear in `slot="…"`.
      const documented = (d.slots ?? []).map((s) => s.name).filter((n) => typeof n === 'string' && n);
      const rendered = readSlotEvidence(mod.path, pkgRoot);
      const namedSlots = new Set([...documented, ...(rendered ?? [])]);
      const spec = {
        tag: d.tagName,
        className: d.name,
        attrs,
        props,
        attrNames: (d.attributes ?? []).map((a) => a.name),
        namedSlots,
        // Only the rendered template is authoritative about what slots EXIST.
        slotsKnown: rendered !== null,
        deprecated: d.deprecated ?? null,
      };
      components.set(d.tagName, spec);
      if (d.name) byClassName.set(d.name, spec);
    }
  }
}

// ── contract (tokens) ──────────────────────────────────────────────────────────────────────────
// Rules 1 and 2 need two facts, both derived from shipped artifacts and never hardcoded:
//   • which `--al-*` custom properties actually exist  (rule 2 — phantom tokens)
//   • which CSS properties a token covers, by kind     (rule 1 — raw values)
// The exact name set is `dist/css/tokens.json` (built, and in the package `files` list). The
// tracked DTCG source (`styles/tokens/`, also shipped) is the fallback and is where the
// per-token `cssType` + `cssProperties` metadata lives either way.

function resolveTokensPath(override) {
  const candidates = [
    override,
    process.env.ALTITUDE_TOKENS,
    fileURLToPath(new URL('../dist/css/tokens.json', import.meta.url)),
    fileURLToPath(new URL('../styles/dist/tokens.json', import.meta.url)),
    fileURLToPath(new URL('../tokens.json', import.meta.url)),
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

function resolveDtcgDir(override) {
  const candidates = [
    override,
    process.env.ALTITUDE_TOKENS_DTCG,
    fileURLToPath(new URL('../styles/tokens', import.meta.url)),
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

const COMPOSITE_TYPES = new Set(['typography', 'shadow', 'transition', 'border']);
const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[\s_]+/g, '-').toLowerCase();

/**
 * Walk the DTCG tree once, collecting:
 *  - every leaf token's `--al-…` name, plus the shorthand/sub-property names a COMPOSITE token
 *    (a `$value` object, e.g. a typography preset) expands into,
 *  - group prefixes (used only as a tolerance when there is no exact built token set),
 *  - cssType -> the CSS properties that kind of token is authored for
 *    (`$extensions["com.salesforce.styling"].cssProperties`).
 */
function readDtcg(dir) {
  const names = new Set();
  const groupPrefixes = new Set();
  const compositeGroups = new Set();
  const propsByCssType = new Map();

  const addProps = (cssType, props) => {
    if (!cssType || !props?.length) return;
    if (!propsByCssType.has(cssType)) propsByCssType.set(cssType, new Set());
    for (const p of props) propsByCssType.get(cssType).add(String(p).toLowerCase());
  };

  const collect = (node, path) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    if ('$value' in node) {
      const leaf = '--al-' + path.map(kebab).join('-');
      names.add(leaf);
      for (let i = 1; i < path.length; i++) groupPrefixes.add('--al-' + path.slice(0, i).map(kebab).join('-'));
      const ext = node.$extensions ?? {};
      const cssType = ext['org.altitude.token']?.cssType ?? node.$type;
      addProps(cssType, ext['com.salesforce.styling']?.cssProperties);
      const parent = '--al-' + path.slice(0, -1).map(kebab).join('-');
      const v = node.$value;
      // A composite token (typography preset, shadow object, or an alias to one) is emitted as a
      // shorthand on the PARENT plus one custom property per sub-property. Register that shape so
      // a perfectly real `--al-…-letter-spacing` is never reported as phantom.
      // Only composite TYPES count: a DTCG 2025.10 colour or dimension is an
      // object too, and its keys (`components`, `unit`) are not sub-properties.
      if (COMPOSITE_TYPES.has(node.$type) && ((v && typeof v === 'object' && !Array.isArray(v)) || node.$type === 'typography')) {
        compositeGroups.add(parent);
        names.add(parent);
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          for (const k of Object.keys(v)) { names.add(`${parent}-${kebab(k)}`); names.add(`${leaf}-${kebab(k)}`); }
        }
      }
      return;
    }
    for (const k of Object.keys(node)) {
      if (k.startsWith('$')) continue;
      collect(node[k], path.concat(k));
    }
  };

  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (d === dir && !e.name.startsWith('tier-')) continue; // the token package's own files are not tokens
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.json')) {
        try { collect(JSON.parse(readFileSync(p, 'utf8')), []); } catch { /* unreadable token file — skip */ }
      }
    }
  };
  walk(dir);
  return { names, groupPrefixes, compositeGroups, propsByCssType };
}

// CSS properties whose px values are GEOMETRY, not design-token spacing: a one-off column width, a
// positioned offset, a hairline border. Rule 1 stays quiet on these deliberately — a validator an
// agent cannot satisfy is worse than one that misses a case. Derived-set minus this list, never
// an allowlist of token names.
const GEOMETRY_CSS_TYPES = new Set(['sizing', 'borderWidth', 'opacity', 'other', 'letterSpacing', 'lineHeights']);
const GEOMETRY_PROPS = new Set(['top', 'right', 'bottom', 'left', 'inset', 'width', 'height',
  'min-width', 'min-height', 'max-width', 'max-height', 'flex-basis', 'border', 'outline',
  // A shadow's offsets/blur are internal geometry of a composite value; the token covers the
  // whole shadow, and `box-shadow` is still checked for a raw COLOUR on the colour branch.
  'box-shadow']);

function loadTokenContract(opts = {}) {
  const tokensPath = resolveTokensPath(opts.tokensPath);
  const dtcgDir = resolveDtcgDir(opts.dtcgDir);
  const names = new Set();
  let exact = false;
  if (tokensPath) {
    try {
      const raw = JSON.parse(readFileSync(tokensPath, 'utf8'));
      for (const k of Object.keys(raw)) names.add(k.startsWith('--') ? k : `--${k}`);
      exact = names.size > 0;
    } catch { /* unreadable built token set — fall through to DTCG */ }
    // tokens.json is the base build only. A name only a design system's bundle
    // or an <al-theme> axis rule declares (a brand-only token, the v2 name of
    // an axis role token during the v3 migration) is just as real: read the
    // shipped project bundles and axes.json beside it.
    const dir = dirname(tokensPath);
    for (const projectDir of [join(dir, 'css/project'), join(dir, 'project')]) {
      try {
        for (const f of readdirSync(projectDir).filter((x) => x.endsWith('.css'))) {
          for (const m of readFileSync(join(projectDir, f), 'utf8').matchAll(/(--al-[a-z0-9-]+)\s*:/g)) names.add(m[1]);
        }
      } catch { /* no bundles beside this token set */ }
    }
    try {
      const axes = JSON.parse(readFileSync(join(dir, 'axes.json'), 'utf8')).axes ?? {};
      for (const def of Object.values(axes)) for (const rule of def.rules ?? []) for (const n of Object.keys(rule.declarations ?? {})) names.add(n);
    } catch { /* no axes manifest beside this token set */ }
  }
  let groupPrefixes = new Set();
  let compositeGroups = new Set();
  let propsByCssType = new Map();
  if (dtcgDir) {
    const d = readDtcg(dtcgDir);
    for (const n of d.names) names.add(n);
    groupPrefixes = d.groupPrefixes;
    compositeGroups = d.compositeGroups;
    propsByCssType = d.propsByCssType;
  }
  if (!names.size) return null; // no token contract available — rules 1 and 2 stay silent

  // Which CSS properties a colour token covers, and which a *spacing-like* token covers.
  const colorProps = new Set(propsByCssType.get('color') ?? []);
  const dimensionProps = new Set();
  for (const [cssType, props] of propsByCssType) {
    if (cssType === 'color' || GEOMETRY_CSS_TYPES.has(cssType)) continue;
    for (const p of props) if (!GEOMETRY_PROPS.has(p)) dimensionProps.add(p);
  }

  return {
    source: tokensPath ?? dtcgDir,
    exact,
    has(name) {
      if (names.has(name)) return true;
      for (const g of compositeGroups) if (name.startsWith(`${g}-`)) return true;
      // Without an exact built token set the derived names are missing the emitter's group
      // shorthands, so a real group prefix is accepted rather than reported as a phantom.
      if (!exact && (groupPrefixes.has(name) || compositeGroups.has(name))) return true;
      return false;
    },
    names,
    colorProps,
    dimensionProps,
  };
}

/**
 * The React wrapper package under EITHER name: `altitude-react` is what npm
 * carries and what the docs tell a consumer to install; `@southleft/al-react`
 * is the workspace name this repo's own apps import. A consumer file importing
 * `altitude-react` used to fall outside the wrapper check entirely.
 */
const REACT_PACKAGE_SOURCE = String.raw`(?:@southleft\/al-react|altitude-react)`;
const REACT_PACKAGE_MENTION = /@southleft\/al-react|altitude-react/;

/** Map local import name -> exported name for React wrappers used in a file (named imports). */
function parseReactImports(text) {
  const map = new Map();
  const re = new RegExp(String.raw`import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]${REACT_PACKAGE_SOURCE}(?:\/[^'"]*)?['"]`, 'g');
  let m;
  while ((m = re.exec(text))) {
    for (const raw of m[1].split(',')) {
      const mm = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(raw.trim());
      if (mm) map.set(mm[2] || mm[1], mm[1]); // local -> imported
    }
  }
  return map;
}

// ── did-you-mean ─────────────────────────────────────────────────────────────────────────────
function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = curr;
  }
  return prev[n];
}
function didYouMean(input, candidates) {
  let best, bestDist = 3;
  const needle = String(input).toLowerCase();
  for (const c of candidates) {
    if (c === input) continue;
    const d = levenshtein(needle, String(c).toLowerCase());
    if (d < bestDist) { bestDist = d; best = c; }
  }
  return best;
}

// ── markup scanning ──────────────────────────────────────────────────────────────────────────
/** Line/column (1-based) for a character offset. */
function lineColAt(lineStarts, index) {
  let lo = 0, hi = lineStarts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStarts[mid] <= index) lo = mid; else hi = mid - 1; }
  return { line: lo + 1, column: index - lineStarts[lo] + 1 };
}

// ── expression-aware tag scanning ──────────────────────────────────────────────────────────
//
// A regex cannot balance braces, and the one this replaced allowed exactly one level of nesting
// inside `{…}`. Anything deeper — an arrow function with a block body, an object literal inside
// an array, `.columns=${[{ key: 'sku' }]}` — fell back to scanning character by character, so
// the `>` of `=>` ended the tag early, and the attribute parser split an unquoted `${…}` at its
// first space. Measured: `<al-menu @onMenuItemSelect=${(e) => h(e.detail.value)}>` reported
// ERR_UNKNOWN_ATTRIBUTE `h(e.detail.value)}` with the fix "Remove the attribute" — telling a
// self-healing agent to delete a valid event binding (AGENTS.md's own kebab-menu recipe).
//
// So expressions are skipped by a small scanner instead: braces are balanced, and JS strings,
// template literals and comments inside an expression are skipped whole. When the braces do not
// balance on the text (prose that merely mentions a brace), the `{` is read as a plain character,
// which is exactly what the old regex did — malformed input degrades the way it always did.
//
// A quote that does not close is NOT a reason to give up on the whole expression. Real code puts
// lone quotes inside expressions all the time — `// don't double-submit` in a handler body, JSX
// text (`{<p>Don't do this</p>}`), a regex (`/^[a-z']+$/`). Failing there made the `{` a plain
// character, so the `>` of `=>` ended the tag and every later attribute went unchecked
// (`variant="bogus"` after such a handler reported nothing). An unterminated quote, backtick or
// block comment is therefore read as an ordinary character and the scan carries on; only
// unbalanced braces — the end of the text reached — fail the expression.

/** `s[i]` is `'` or `"` inside a JS expression: the index past the closing quote, or -1. A JS
 * string cannot span a raw newline, so an apostrophe in prose stops at the end of its line. */
function skipJsString(s, i) {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === q) return j + 1;
    if (c === '\n') return -1;
  }
  return -1;
}

/** `s[i]` is a backtick inside a JS expression: the index past the closing backtick, or -1. */
function skipTemplateLiteral(s, i) {
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '`') return j + 1;
    if (c === '$' && s[j + 1] === '{') {
      const k = skipExpression(s, j + 1);
      if (k === -1) return -1;
      j = k - 1;
    }
  }
  return -1;
}

/** Characters after which `//` opens a line comment rather than being part of a URL (`https://`)
 * or of prose. Conservative on purpose: a missed comment only matters if it holds a lone quote. */
const LINE_COMMENT_AFTER = /[\s{}();,]/;

/** `s[i]` is `/` inside a JS expression: the index past the comment that starts there, or -1
 * when no comment starts there (or a block comment never closes). */
function skipComment(s, i) {
  if (s[i + 1] === '*') {
    const k = s.indexOf('*/', i + 2);
    return k === -1 ? -1 : k + 2;
  }
  if (s[i + 1] === '/' && (i === 0 || LINE_COMMENT_AFTER.test(s[i - 1]))) {
    const k = s.indexOf('\n', i + 2);
    // The newline itself is left for the caller: it is ordinary text to the brace balance.
    return k === -1 ? s.length : k;
  }
  return -1;
}

/** `s[i]` is `{`: the index just past its matching `}`, or -1 when the braces do not balance. */
function skipExpression(s, i) {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    let k = -1;
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return j + 1; }
    else if (c === '"' || c === "'") k = skipJsString(s, j);
    else if (c === '`') k = skipTemplateLiteral(s, j);
    else if (c === '/') k = skipComment(s, j);
    // An unterminated string, template or comment is an ordinary character (see above).
    if (k !== -1) j = k - 1;
  }
  return -1;
}

/** `s[i]` is a quote opening an HTML attribute value: the index past its closing quote, or -1.
 * A Lit binding inside the value (`"${() => go("x")}"`) may itself contain that quote. */
function skipQuotedValue(s, i) {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === q) return j + 1;
    if (s[j] === '$' && s[j + 1] === '{') {
      const k = skipExpression(s, j + 1);
      if (k !== -1) j = k - 1;
    }
  }
  return -1;
}

/** From the first index after a tag name: the index of the tag's closing `>`, or -1. */
function tagEnd(s, i) {
  while (i < s.length) {
    const c = s[i];
    if (c === '>') return i;
    let next = -1;
    if (c === '"' || c === "'") next = skipQuotedValue(s, i);
    else if (c === '`') { const j = s.indexOf('`', i + 1); next = j === -1 ? -1 : j + 1; }
    else if (c === '{') next = skipExpression(s, i);
    i = next === -1 ? i + 1 : next;
  }
  return -1;
}

const TAG_NAME_RE = /[A-Za-z][A-Za-z0-9.-]*/y;

/**
 * Every tag in `text`, in order: `{ index, end, name, closing, attrs, selfClosing }`. `end` is the
 * index just past the `>`; `attrs` is the raw attribute region (a trailing `/` excluded). Closing
 * tags are yielded only when `closing` is set.
 */
function* scanTags(text, { closing = false } = {}) {
  let from = 0;
  for (;;) {
    const lt = text.indexOf('<', from);
    if (lt === -1) return;
    let i = lt + 1;
    const isClosing = text[i] === '/';
    if (isClosing) {
      if (!closing) { from = lt + 1; continue; }
      i++;
    }
    TAG_NAME_RE.lastIndex = i;
    const nm = TAG_NAME_RE.exec(text);
    if (!nm) { from = lt + 1; continue; }
    const attrStart = i + nm[0].length;
    const gt = tagEnd(text, attrStart);
    if (gt === -1) { from = lt + 1; continue; }
    const selfClosing = text[gt - 1] === '/';
    yield {
      index: lt,
      end: gt + 1,
      name: nm[0],
      closing: isClosing,
      attrs: text.slice(attrStart, selfClosing ? gt - 1 : gt),
      selfClosing,
    };
    from = gt + 1;
  }
}

/** Parse the raw attribute region of a tag into { rawName, value, kind } tokens. */
function parseAttrs(s) {
  const out = [];
  let i = 0;
  const n = s.length;
  const isWs = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';
  /** The index past a `{…}` that opens at `j`, or the end of the region if it never closes. */
  const pastExpression = (j) => { const k = skipExpression(s, j); return k === -1 ? n : k; };
  while (i < n) {
    while (i < n && (isWs(s[i]) || s[i] === '/')) i++;
    if (i >= n) break;
    if (s[i] === '{' || (s[i] === '$' && s[i + 1] === '{')) { // JSX spread or Lit element directive
      // Lit ${spread(args)} is an expression, not an attribute name.
      i = pastExpression(s[i] === '$' ? i + 1 : i);
      out.push({ rawName: null, value: undefined, kind: 'spread' });
      continue;
    }
    let name = '';
    while (i < n && !isWs(s[i]) && s[i] !== '=' && s[i] !== '/' && s[i] !== '>') name += s[i++];
    if (!name) { i++; continue; }
    while (i < n && isWs(s[i])) i++;
    if (s[i] === '=') {
      i++;
      while (i < n && isWs(s[i])) i++;
      const q = s[i];
      if (q === '"' || q === "'") {
        const close = skipQuotedValue(s, i);
        const end = close === -1 ? n : close - 1;
        const v = s.slice(i + 1, end);
        i = close === -1 ? n : close;
        // A value carrying a template expression (`${…}` / `{{…}}`) cannot be known statically. A
        // lone `{…}` is NOT treated that way: JSON in a plain-HTML attribute starts with one.
        const dyn = /\$\{|\{\{/.test(v) || /^\s*(\{[\s\S]*\}|`[\s\S]*`)\s*$/.test(v) && !looksLikeJson(v);
        out.push({ rawName: name, value: dyn ? undefined : v, kind: dyn ? 'dynamic' : 'static' });
      } else if (q === '{') {
        i = pastExpression(i);
        out.push({ rawName: name, value: undefined, kind: 'dynamic' });
      } else {
        // Unquoted: runs to whitespace or `>`, except that a `${…}` / `{…}` inside it is skipped
        // whole — `.columns=${[{ key: 'sku' }]}` is ONE value, not four attributes.
        let v = '';
        let dyn = false;
        while (i < n && !isWs(s[i]) && s[i] !== '>') {
          const open = s[i] === '{' ? i : s[i] === '$' && s[i + 1] === '{' ? i + 1 : -1;
          if (open !== -1) {
            const close = pastExpression(open);
            v += s.slice(i, close);
            i = close;
            dyn = true;
            continue;
          }
          v += s[i++];
        }
        dyn = dyn || /[${}`]/.test(v);
        out.push({ rawName: name, value: dyn ? undefined : v, kind: dyn ? 'dynamic' : 'static' });
      }
    } else {
      out.push({ rawName: name, value: undefined, kind: 'boolean' }); // bare attribute (presence)
    }
  }
  return out;
}

/** Does a quoted attribute value read as a JSON object/array rather than a template expression? */
function looksLikeJson(v) {
  try { const parsed = JSON.parse(decodeEntities(v)); return parsed !== null && typeof parsed === 'object'; } catch { return false; }
}

/** The handful of character references an HTML attribute value can carry around JSON. */
function decodeEntities(v) {
  return String(v)
    .replace(/&quot;|&#0*34;|&#x0*22;/gi, '"')
    .replace(/&apos;|&#0*39;|&#x0*27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

/**
 * Reduce a framework-decorated attribute name to its base DS attribute + whether it's a
 * non-DS attribute we should skip (events, structural directives, refs).
 */
function classifyAttr(rawName) {
  let name = rawName;
  // events / structural / refs — not DS attributes.
  if (name[0] === '(' || name[0] === '@' || name[0] === '*' || name[0] === '#') return { skip: true };
  if (/^on:/.test(name) || /^v-on:/.test(name)) return { skip: true };
  if (/^on[A-Z]/.test(name)) return { skip: true }; // React-style handler
  // binding prefixes → strip to base name, value is dynamic.
  let dynamic = false;
  if (name[0] === '[' && name.endsWith(']')) { name = name.slice(1, -1); dynamic = true; } // Angular [x]
  else if (name.startsWith('bind:')) { name = name.slice(5); dynamic = true; }               // Svelte bind:x
  else if (name[0] === ':') { name = name.slice(1); dynamic = true; }                          // Vue :x
  else if (name[0] === '?') { name = name.slice(1); dynamic = true; }                          // Lit ?x
  else if (name[0] === '.') { name = name.slice(1); dynamic = true; }                          // Lit .x property
  // Angular/Vue namespaced non-DS bindings.
  if (/^(attr|class|style)\./.test(name)) return { skip: true };
  return { name, dynamic };
}

function isGlobalAttr(name) {
  const lower = name.toLowerCase();
  return GLOBAL_ATTRS.has(lower) || /^(aria-|data-)/.test(lower);
}

const BASE_ATTRS_LC = new Set([...ALTITUDE_BASE_ATTRS].map((a) => a.toLowerCase()));

// ── validation ───────────────────────────────────────────────────────────────────────────────
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The CEM's `deprecated` value as a detail suffix: `true` says nothing more, a string names the
 * replacement. Only its first sentence is kept; the full text is in the component's docs. */
function deprecationText(deprecated) {
  if (typeof deprecated !== 'string' || !deprecated.trim()) return '';
  const flat = deprecated.replace(/\s+/g, ' ').trim();
  const first = /^(.+?[.!?])(\s|$)/.exec(flat)?.[1] ?? flat;
  return `: ${first.length > 240 ? `${first.slice(0, 237)}…` : first}`;
}

/**
 * `repair-map.json#_removed` — attributes the library has REMOVED, keyed `<tag>.<attr>`, with the
 * replacement to name. Documentation data, not contract: the CEM is still the only source of
 * what exists. `{value}` in a hint is replaced by the value the snippet wrote.
 */
function removedHint(tag, attr, value, projectIds = null) {
  const hints = REPAIR._removed ?? {};
  const key = Object.keys(hints).find((k) => k.toLowerCase() === `${tag}.${attr}`.toLowerCase());
  if (!key) return null;
  const word = value && /^[\w-]+$/.test(value) ? value : null;
  // `{value}` names a FILE the agent will load, so it is interpolated only when that file ships.
  // `brand="default"` once produced "load project/default.css" — a stylesheet that 404s, on a
  // page the validator then passed clean. With the shipped ids unknown, the old behaviour stands.
  const known = !projectIds?.size || (word && projectIds.has(word));
  const hint = String(hints[key]).replace(/\{value\}/g, known && word ? word : '<id>');
  return known || !projectIds?.size ? hint
    : `${hint}. ${word ? `"${word}" is not a shipped design system; ` : ''}the shipped ones are: ${[...projectIds].sort().join(', ')}`;
}

/**
 * The design-system ids this package ships a `project/<id>.css` for. Read from the built bundles
 * (`dist/css/css/project/`, what the `./project/*` export serves) next to each manifest, else from
 * the shipped DTCG brand sets they are built from (`styles/tokens/tier-2/brand/<id>/`, the
 * same list token-build.mjs iterates). Empty when neither is readable: unknown, never guessed.
 */
function shippedProjectIds(cemPaths) {
  const ids = new Set();
  for (const cemPath of cemPaths) {
    const root = dirname(cemPath);
    try {
      const built = join(root, 'dist/css/css/project');
      if (existsSync(built)) {
        for (const f of readdirSync(built)) if (/\.css$/.test(f)) ids.add(f.replace(/\.css$/, ''));
        continue;
      }
      // Unbuilt: the base system plus every brand folder in the v3 source (a
      // brand restates tier-1 ramps and/or rebinds tier-2 tokens).
      const dtcg = join(root, 'styles/tokens');
      if (existsSync(dtcg)) ids.add('altitude');
      // One file per brand, a Mortar theme: tier-01-primitive/theme/theme.<brand>.json.
      // The default theme is the foundation itself (the base system above).
      const themes = join(dtcg, 'tier-01-primitive', 'theme');
      if (existsSync(themes)) {
        for (const e of readdirSync(themes, { withFileTypes: true })) {
          const id = e.isFile() && /^theme\.([a-z0-9-]+)\.json$/.exec(e.name)?.[1];
          if (id && id !== 'default') ids.add(id);
        }
      }
    } catch { /* unreadable — contributes nothing */ }
  }
  return ids;
}

function buildFix(code, extra = {}) {
  const base = REPAIR[code]?.fix ?? '';
  const bits = [];
  if (extra.allowed?.length) bits.push(`Allowed: ${extra.allowed.join(', ')}.`);
  if (extra.suggestion) bits.push(`Did you mean \`${extra.suggestion}\`?`);
  return [base, ...bits].join(' ').trim();
}

/**
 * A static value for an array- or object-typed attribute. Lit parses such an ATTRIBUTE with
 * `JSON.parse` and hands the element `null` when that throws, so a value that is not JSON — or is
 * JSON of the wrong outer shape — reaches the element as null or as a number. Measured: an
 * `al-pagination pageSizeOptions` the element could not iterate threw
 * `this.pageSizeOptions.map is not a function`, and passed this validator with zero findings.
 *
 * A React wrapper is different: it assigns every prop the element declares as a PROPERTY, so a
 * JSX string literal arrives as that string whatever it contains.
 */
function checkJsonValue(value, type, mode) {
  const shape = type.jsonShape;
  if (mode === 'react') {
    return { rule: 'type-mismatch', reason: `is a string, and React wrappers assign props as element PROPERTIES — the element receives the string, not ${shape === 'array' ? 'an array' : 'an object'}. Pass an expression: {${shape === 'array' ? '[…]' : '{…}'}}`, allowed: [] };
  }
  let parsed;
  try { parsed = JSON.parse(decodeEntities(value)); } catch {
    return { rule: 'type-mismatch', reason: `is not valid JSON — the attribute is parsed with JSON.parse, so the element receives null. Write a JSON ${shape} (double-quoted keys and strings), or set the property from script`, allowed: [] };
  }
  const isArray = Array.isArray(parsed);
  const isObject = parsed !== null && typeof parsed === 'object' && !isArray;
  if (shape === 'array' && !isArray) {
    return { rule: 'type-mismatch', reason: `parses to ${parsed === null ? 'null' : isObject ? 'an object' : `a ${typeof parsed}`}, not an array — wrap it in [ ]`, allowed: [] };
  }
  if (shape === 'object' && !isObject) {
    return { rule: 'type-mismatch', reason: `parses to ${parsed === null ? 'null' : isArray ? 'an array' : `a ${typeof parsed}`}, not an object`, allowed: [] };
  }
  return null;
}

function checkValue(value, type, mode = 'wc') {
  // returns null if ok, else { rule, allowed?, reason? }
  if (type.jsonShape) return checkJsonValue(value, type, mode);
  // A JSX string literal on a boolean prop is assigned to the PROPERTY as that string, and "false"
  // is a non-empty string: `isDisabled="false"` DISABLES the element.
  if (mode === 'react' && type.booleanOk && !type.stringOk && !type.literals.length && String(value).toLowerCase() === 'false') {
    return { rule: 'type-mismatch', reason: 'assigns the STRING "false" to the property, and a non-empty string is truthy — write {false}, or omit the prop', allowed: ['{true}', '{false}'] };
  }
  if (type.freeform || type.stringOk) return null; // string/complex attr — any literal is fine
  const literals = type.literals;
  const lower = String(value).toLowerCase();
  if (literals.includes(value)) return null;
  if (type.booleanOk && (lower === 'true' || lower === 'false' || value === '')) return null;
  if (type.numberOk && /^-?\d+(?:\.\d+)?$/.test(value)) return null;
  if (literals.length) return { rule: 'invalid-enum', allowed: literals };
  return { rule: 'type-mismatch', allowed: type.booleanOk ? ['the bare attribute (on)', 'no attribute (off)'] : type.numberOk ? ['<number>'] : [] };
}

// ── shared helpers for the document-level rules ──────────────────────────────────────────────
/** Replace every character of the matched regions with a space, preserving offsets. */
function maskRegions(text, re) {
  let out = text;
  let m;
  re.lastIndex = 0;
  while ((m = re.exec(text))) {
    out = out.slice(0, m.index) + ' '.repeat(m[0].length) + out.slice(m.index + m[0].length);
  }
  return out;
}

const COMMENT_RE = /<!--[\s\S]*?-->/g;
/**
 * CSS/JS block comments. Masked before any style rule is parsed: a rule's "selector" is whatever
 * sits between the previous `}` and its `{`, which swallows the comment above it — and a comment
 * reading "48px is off al-layout's gap scale" then made an unrelated rule look Altitude-scoped
 * (measured, apps/docs/src/components/pages/FoundationsPage.astro).
 */
const BLOCK_COMMENT_RE = /\/\*[\s\S]*?\*\//g;
const STYLE_BLOCK_RE = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
/**
 * Documentation surfaces QUOTE code — a fenced block, a `<pre>`/`<code>` element, or a
 * single-backtick span in prose. A README sentence containing `window.alAutoRegistry = true` is
 * describing a path, not taking it, and a blog post's `padding: 10px` sample is not this page's
 * stylesheet. Measured: masking these removes 11 of 11 false positives across apps/southleft's
 * insight posts and apps/mfe/README.md.
 */
const CODE_SAMPLE_RE = /```[\s\S]*?```|<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>|`[^`\n]*`/gi;

/** `<style>` bodies with their absolute offsets in the source. */
function styleBlocks(text) {
  const out = [];
  let m;
  STYLE_BLOCK_RE.lastIndex = 0;
  while ((m = STYLE_BLOCK_RE.exec(text))) out.push({ css: m[1], offset: m.index + m[0].indexOf(m[1]) });
  return out;
}

/** Split a CSS/inline-style body into `{ prop, value, offset }` declarations. */
function declarations(css, base = 0) {
  const out = [];
  const re = /(^|[;{}])\s*(-{0,2}[A-Za-z][\w-]*)\s*:\s*([^;{}]*)/g;
  let m;
  while ((m = re.exec(css))) {
    const propIdx = m.index + m[0].indexOf(m[2], m[1].length);
    out.push({ prop: m[2].toLowerCase(), value: m[3].trim(), offset: base + propIdx });
  }
  return out;
}

/** Class names in this file's own `<style>` blocks whose rule sets `display: flex|grid`. */
function flexGridClasses(text) {
  const set = new Set();
  for (const { css } of styleBlocks(text)) {
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(css))) {
      if (!/display\s*:\s*(inline-)?(flex|grid)\b/i.test(m[2])) continue;
      for (const c of m[1].matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) set.add(c[1]);
    }
  }
  return set;
}

const HEX_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/;
const PX_RE = /(?<![\w-])(\d*\.?\d+)px\b/g;

// ── per-file validation ──────────────────────────────────────────────────────────────────────
/**
 * A versioned tag — `registerAltitude({ mode: 'versioned', suffix: '2-0-0' }, …)` defines
 * `al-button-2-0-0` and ONLY that (directives/register.ts) — resolved to its base element's
 * contract. The CEM names base tags only, so without this every micro-frontend tag was
 * ERR_UNKNOWN_COMPONENT, its attributes went unchecked, and the one edit that cleared the error
 * (renaming it to `al-button`) left an element that never upgrades.
 *
 * A suffix is accepted when it is version-shaped (starts with a digit: `2-0-0`, what llms.txt
 * teaches) or DECLARED — a `suffix:` given to registerAltitude anywhere in the scanned files, or
 * `--suffix <s>`. Any other `al-<real>-<word>` stays unknown, so a hallucinated
 * `al-button-primary` is still caught.
 */
function versionedSpec(name, components, suffixes) {
  for (const suf of suffixes ?? []) {
    if (name.length > suf.length + 1 && name.endsWith(`-${suf}`)) {
      const spec = components.get(name.slice(0, -suf.length - 1));
      if (spec) return spec;
    }
  }
  // The base is every segment before the first digit-led one — the shape register.ts produces.
  const m = /^(al-[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*)-(\d[a-z0-9]*(?:-[a-z0-9]+)*)$/.exec(name);
  return m ? components.get(m[1]) ?? null : null;
}

/** register.ts's sanitize(): every non-word character (and `_`) becomes `-`. */
const sanitizeSuffix = (s) => String(s).replace(/[\W_]/g, '-');

/** The suffixes `text` passes to registerAltitude: `suffix: '1-0-0'`, or `suffix: NAME` where
 * `const NAME = '1-0-0'` is in the same text. */
function declaredSuffixes(text) {
  const out = new Set();
  if (!/\bsuffix\s*:/.test(text)) return out;
  for (const m of text.matchAll(/\bsuffix\s*:\s*(?:(['"`])([\w.-]+)\1|([A-Za-z_$][\w$]*))/g)) {
    if (m[2]) { out.add(sanitizeSuffix(m[2])); continue; }
    const re = new RegExp(`\\b(?:const|let|var)\\s+${m[3].replace(/\$/g, '\\$')}\\s*=\\s*(['"\`])([\\w.-]+)\\1`);
    const def = re.exec(text);
    if (def) out.add(sanitizeSuffix(def[2]));
  }
  return out;
}

function validateSource(filePath, text, ctx, sink) {
  const { components, byClassName } = ctx.contracts;
  const tokens = ctx.tokens;
  // @southleft/al-react wrappers are only in scope for files that import them; web components are always global.
  const reactMap = REACT_PACKAGE_MENTION.test(text) ? parseReactImports(text) : new Map();

  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lineStarts.push(i + 1);
  const at = (index) => lineColAt(lineStarts, index);

  // Resolve a JSX/markup tag name to a contract: `<al-*>` web components (always), or `<AL*>`
  // @southleft/al-react wrappers imported in this file. Everything else (div, user components) → ignored.
  const resolve = (name) => {
    if (/^al-[a-z]/.test(name)) {
      const spec = components.get(name) ?? versionedSpec(name, components, ctx.suffixes);
      return spec ? { spec, display: name, mode: 'wc' } : { unknown: name, display: name, mode: 'wc' };
    }
    if (/^[A-Z]/.test(name) && reactMap.has(name)) {
      const imported = reactMap.get(name);
      const spec = byClassName.get(imported);
      return spec ? { spec, display: name, mode: 'react' } : { unknown: imported, display: name, mode: 'react' };
    }
    return null;
  };

  /** Push a violation not attributable to a single component usage (does not move the pass rate). */
  const pushFree = (rule, component, index, detail, extra = {}) => {
    const code = CODES[rule];
    const { line, column } = at(index);
    sink.violations.push({
      file: filePath, line, column, component, rule, code, severity: severityOf(code), detail,
      ...(extra.suggestion ? { suggestion: extra.suggestion } : {}),
      fix: buildFix(code, extra),
    });
  };

  let firstAltitudeUsage = null; // { tag, index } — for the theme-host check

  // Opening tags only. Quoted strings and {…}/${…} expressions are skipped whole (scanTags), so a
  // '>' inside them — an arrow function's `=>`, a comparison — does not end the tag.
  for (const tag of scanTags(text)) {
    const r = resolve(tag.name);
    if (!r) continue;
    const attrsRaw = tag.attrs;
    const { line, column } = at(tag.index);
    const noun = r.mode === 'react' ? 'prop' : 'attribute';
    sink.totalUsages++;
    if (!firstAltitudeUsage) firstAltitudeUsage = { tag: r.display, index: tag.index };
    const before = sink.violations.length;
    const bc = (sink.byComponent[r.display] ??= { usages: 0, errors: 0 });
    bc.usages++;

    const push = (rule, detail, extra = {}) => {
      const code = CODES[rule];
      sink.violations.push({
        file: filePath, line, column, component: r.display, rule, code, severity: severityOf(code), detail,
        ...(extra.suggestion ? { suggestion: extra.suggestion } : {}),
        fix: buildFix(code, extra),
      });
    };

    if (r.unknown) {
      const pool = r.mode === 'react' ? byClassName.keys() : components.keys();
      push('unknown-component', r.mode === 'react'
        ? `<${r.display}> is imported from @southleft/al-react but maps to no registered Altitude component (typo or hallucination)`
        : `<${r.display}> is not a registered Altitude element (typo or hallucination)`,
        { suggestion: didYouMean(r.unknown, pool) });
      bc.errors++; sink.failingUsages++;
      continue;
    }

    const spec = r.spec;

    // ── WARN_DEPRECATED (rule 3) — an element the CEM marks `deprecated` ─────────────────────
    if (spec.deprecated) {
      push('deprecated', `<${r.display}> is deprecated${deprecationText(spec.deprecated)}`);
    }

    const seen = new Map(); // lower-cased attr name -> { value, kind, dynamic }
    for (const { rawName, value, kind } of parseAttrs(attrsRaw)) {
      if (kind === 'spread') continue; // {...props} — suppresses nothing checkable here
      const c = classifyAttr(rawName);
      if (c.skip) continue;
      const name = c.name;
      const lower = name.toLowerCase();
      seen.set(lower, { value, kind, dynamic: c.dynamic });
      if (isGlobalAttr(name) || BASE_ATTRS_LC.has(lower)) continue;
      // HTML attribute names are case-insensitive: `isDisabled`, `isdisabled` and `ISDISABLED`
      // are the same attribute. Look up case-folded, but always SPEAK the canonical spelling.
      const attr = spec.attrs.get(lower) ?? (r.mode === 'react' ? spec.props?.get(lower) : undefined);
      if (!attr) {
        // An attribute the library REMOVED gets its replacement named, not just "remove it":
        // deleting `brand=` off <al-theme> silently renders the default design system instead.
        const removed = removedHint(spec.tag, name, kind === 'static' ? value : undefined, ctx.projectIds);
        push('unknown-attribute', `<${r.display}> has no ${noun} "${name}" (allowed: ${spec.attrNames.join(', ') || 'none'})${removed ? ` — ${removed}` : ''}`,
          { allowed: spec.attrNames, suggestion: didYouMean(name, spec.attrNames) });
        continue;
      }
      if (attr.deprecated) {
        push('deprecated', `${noun} "${attr.name}" on <${r.display}> is deprecated${deprecationText(attr.deprecated)}`);
      }
      if (kind !== 'static' || c.dynamic) continue; // dynamic/bound/boolean-presence → not value-checkable
      // ── WARN_FALSE_BOOLEAN (rule 3) — `="false"` on a Lit Boolean is ON ──────────────────────
      if (r.mode === 'wc' && attr.falseReadsTrue && String(value).trim().toLowerCase() === 'false') {
        push('false-boolean', `attribute "${attr.name}"="false" turns ${attr.name} ON: <${r.display}> reads a boolean attribute as true whenever it is present (Lit's Boolean converter), so "false" means true here`);
        continue;
      }
      const bad = checkValue(value, attr.type, r.mode);
      if (bad) {
        const suggestion = bad.rule === 'invalid-enum' ? didYouMean(value, attr.type.literals) : undefined;
        const shown = String(value).length > 80 ? `${String(value).slice(0, 77)}…` : value;
        push(bad.rule, `${noun} "${attr.name}"="${shown}" ${bad.rule === 'invalid-enum' ? 'is not one of the allowed values' : bad.reason ? `(${attr.typeText}) ${bad.reason}` : `must be ${attr.typeText}`}`,
          { allowed: bad.allowed, suggestion });
      }
    }

    // ── WARN_A11Y_NAME (component guidance) ──────────────────────────────────────────────────
    // Evidence: apps/docs/src/content/guidance/button.yaml — "With `hideText` set and no `label`,
    // the button ships with no accessible name at all." Deliberately a SMALL, cited rule set.
    //
    // DEFAULT-SLOT TEXT COUNTS AS A NAME. `hideText` puts `al-u-is-vishidden` on the text span
    // (button.ts, the `al-c-button__text` branch) — VISUALLY hidden, clipped to 1px, still in the
    // accessibility tree. The guidance says so in as many words ("the text node is only visually
    // hidden — it stays in the layout and in the accessibility tree"), and this rule used to
    // contradict it, asserting the button "has no name at all" whenever the naming ATTRIBUTES were
    // absent. Measured 2026-09-03: that misfired on three story usages that name themselves exactly
    // this way (drawer's "Toggle Drawer", popover's "Menu" twice) while the eight real defects in
    // the example apps carry only a slotted icon and no default-slot text at all.
    //
    // So: look past the tag at what the element actually contains. Children carrying `slot=` name
    // some other region and are dropped whole; whatever text is left is the default slot, which is
    // what the hidden span renders.
    if (spec.tag === 'al-button' && seen.has('hidetext')) {
      const hide = seen.get('hidetext');
      // `hideText="false"` still HIDES the text on a Lit Boolean with no converter of its own
      // (see readBooleanEvidence) — only a false-aware converter makes "false" mean false.
      const falseReadsTrue = spec.attrs.get('hidetext')?.falseReadsTrue === true;
      const hidden = hide.kind === 'boolean' || hide.dynamic || hide.kind === 'dynamic' || String(hide.value).toLowerCase() !== 'false' || falseReadsTrue;
      const named = ['label', 'aria-label', 'aria-labelledby'].some((k) => seen.has(k));
      let slotText = '';
      if (hidden && !named) {
        const rest = text.slice(tag.end);
        const close = tag.selfClosing ? -1 : rest.search(new RegExp(`</${escapeRe(tag.name)}\\s*>`, 'i'));
        const innerRaw = close === -1 ? '' : rest.slice(0, close);
        slotText = innerRaw
          // EVERYTHING inside the button is in the flat tree its accessible name is computed from:
          // the default slot's text (visually hidden by hideText, still read), a slotted child's
          // text, and an icon's own name (`iconTitle` renders role="img" + aria-label). So any of
          // them names it; only markup with none of the three names nothing. (Two patterns here
          // used to try to DROP slotted children, but they carried a literal backspace and \x01
          // where `\b` and `\1` were meant and never matched — this is the behaviour the rule
          // has actually had, now written down instead of reached by accident.)
          .replace(/<[^>]*\b(?:iconTitle|aria-label)\s*=\s*(?:"[^"]+"|'[^']+'|\{[^}]+\}|\$\{[^}]+\})[^>]*>/gi, ' x ')
          .replace(/<[^>]*>/g, ' ')
          // an interpolated expression is a name we cannot read but must not call absent
          .replace(/\$\{[^}]*\}/g, 'x')
          .replace(/\{[^}]*\}/g, 'x')
          .trim();
      }
      if (hidden && !named && !slotText) {
        push('a11y-name', `<${r.display}> sets hideText and has neither a label nor any default-slot text — nothing names it, so a screen reader announces only "button"`);
      }
    }

    if (sink.violations.length > before && sink.violations.slice(before).some((v) => v.severity === 'error')) {
      bc.errors++; sink.failingUsages++;
    }
  }

  const usesAltitude = sink.totalUsages > 0 || /--al-/.test(text);
  if (!usesAltitude) return;

  // Prose that QUOTES code, blanked out but offset-preserving, so line numbers stay true. Used by
  // every rule that reads styles or registration statements — never by the element/attribute scan,
  // whose long-standing behaviour is to check the samples too.
  const codeMasked = maskRegions(maskRegions(maskRegions(text, COMMENT_RE), BLOCK_COMMENT_RE), CODE_SAMPLE_RE);
  // Stylesheets too, for the rules that ask "is this file a document root?" — a CSS comment
  // reading `* on <html> is the same value …` is not a `<html>` element (measured: that exact
  // line in apps/docs/src/components/Sidebar.astro was the rule-4 check's only false positive).
  const structureMasked = maskRegions(codeMasked, STYLE_BLOCK_RE);

  // ── nesting-aware pass: ERR_UNKNOWN_SLOT (rule 3) + WARN_HANDROLLED_LAYOUT (rule 5) ────────
  // `<style>` bodies and comments are masked so CSS braces and prose can't corrupt the stack —
  // JSDoc included: `<span slot="trigger">` written INSIDE a doc comment is prose about markup,
  // not markup (measured: dialog.ts and drawer.ts both explain the pattern that way).
  const walkText = maskRegions(maskRegions(maskRegions(text, COMMENT_RE), BLOCK_COMMENT_RE), STYLE_BLOCK_RE);
  const flexClasses = flexGridClasses(codeMasked);
  const stack = [];
  for (const t of scanTags(walkText, { closing: true })) {
    const name = t.name;
    if (t.closing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].name === name) { const dropped = stack.splice(i); finishLayout(dropped[0]); break; }
      }
      continue;
    }
    // `<x />` closes itself. The regex this replaced excluded the `/` from the attribute region
    // and then looked for it there, so only void HTML elements ever counted as self-closing — a
    // JSX `<ALIcon />` stayed open and swallowed its following siblings as children.
    const selfClosing = t.selfClosing || VOID_TAGS.has(name.toLowerCase());
    const attrs = parseAttrs(t.attrs);
    const attrMap = new Map();
    for (const a of attrs) if (a.rawName) attrMap.set(a.rawName.toLowerCase(), a);
    const spec = resolve(name);
    const parent = stack[stack.length - 1];

    // ERR_UNKNOWN_SLOT — `slot="x"` names a slot on the PARENT, not on the element carrying it.
    const slotAttr = attrMap.get('slot');
    if (slotAttr && slotAttr.kind === 'static' && slotAttr.value && parent?.spec?.spec?.slotsKnown) {
      const owner = parent.spec.spec;
      if (!owner.namedSlots.has(slotAttr.value)) {
        const allowed = [...owner.namedSlots];
        pushFree('unknown-slot', parent.spec.display, t.index,
          `<${name} slot="${slotAttr.value}"> targets a slot <${parent.spec.display}> does not declare${allowed.length ? ` (declared: ${allowed.join(', ')})` : ' (it declares only a default slot)'}`,
          { allowed, suggestion: didYouMean(slotAttr.value, allowed) });
      }
    }

    // Any Altitude element (or React wrapper) directly inside a frame counts as an arranged sibling.
    if (parent && spec) parent.alChildren = (parent.alChildren ?? 0) + 1;

    if (selfClosing) continue;

    const styleAttr = attrMap.get('style');
    const classAttr = attrMap.get('class') ?? attrMap.get('classname');
    const inlineFlex = styleAttr?.kind === 'static' && /display\s*:\s*(inline-)?(flex|grid)\b/i.test(styleAttr.value ?? '');
    const classFlex = classAttr?.kind === 'static' && String(classAttr.value ?? '').split(/\s+/).some((c) => flexClasses.has(c));
    stack.push({
      name,
      spec,
      index: t.index,
      alChildren: 0,
      // `<al-layout>` IS the sanctioned arrangement primitive — it is never hand-rolled layout.
      flexy: (inlineFlex || classFlex) && !/^al-/.test(name),
      how: inlineFlex ? 'an inline `display` declaration' : 'a class that sets `display: flex|grid`',
    });
  }
  while (stack.length) finishLayout(stack.pop());

  function finishLayout(frame) {
    if (!frame?.flexy) return;
    if ((frame.alChildren ?? 0) < 2) return;
    pushFree('handrolled-layout', frame.name, frame.index,
      `<${frame.name}> arranges ${frame.alChildren} sibling Altitude components with ${frame.how}`);
  }

  // ── ERR_PHANTOM_TOKEN (rule 2) + WARN_RAW_VALUE (rule 1) ─────────────────────────────────
  if (tokens) {
    // A `--al-*` this file DEFINES is legitimately readable in the same file (theme overrides).
    const declaredHere = new Set();
    for (const d of text.matchAll(/(--al-[\w-]+)\s*:/g)) declaredHere.add(d[1]);

    const regions = [];
    // rule 2 scans WHOLE stylesheets — an invented `--al-*` is wrong wherever it is read.
    for (const b of styleBlocks(codeMasked)) regions.push({ css: b.css, offset: b.offset, where: '(style block)' });
    // Inline `style="…"` on any element (JSX object styles are dynamic and skipped by parseAttrs).
    const STYLE_ATTR_RE = /\bstyle\s*=\s*"([^"]*)"/gi;
    let s;
    while ((s = STYLE_ATTR_RE.exec(codeMasked))) {
      const owner = /<([A-Za-z][A-Za-z0-9-]*)[^<>]*$/.exec(text.slice(Math.max(0, s.index - 400), s.index));
      const tag = owner ? owner[1] : null;
      regions.push({
        css: s[1], offset: s.index + s[0].indexOf(s[1]), where: tag ?? 'inline style',
        // Only an inline style on an ALTITUDE element is design-system surface. A consuming
        // page's own `<span style="font-size:14px">` is that page's business.
        altitude: Boolean(tag && resolve(tag)),
      });
    }

    // rule 1 is narrower on purpose. A consuming app's own chrome — the docs site's header, its
    // code panels — is not design-system surface, and warning on it produced 241 warnings against
    // apps/docs alone, which is how a validator teaches an agent to ignore it. So a raw value is
    // reported only where the declaration actually styles Altitude: an inline `style=` attribute,
    // or a stylesheet rule whose SELECTOR names an `al-*` element.
    const rawValueRegions = [];
    for (const b of styleBlocks(codeMasked)) {
      const RULE_RE = /([^{}]+)\{([^{}]*)\}/g;
      let ruleMatch;
      while ((ruleMatch = RULE_RE.exec(b.css))) {
        if (!/(^|[\s,>+~([:])al-[a-z][a-z0-9-]*/.test(ruleMatch[1])) continue;
        const bodyOffset = b.offset + ruleMatch.index + ruleMatch[0].indexOf(ruleMatch[2]);
        rawValueRegions.push({ css: ruleMatch[2], offset: bodyOffset, where: ruleMatch[1].trim().slice(0, 60) });
      }
    }
    for (const r2 of regions) if (r2.altitude) rawValueRegions.push(r2);

    for (const region of regions) {
      // rule 2 — every `--al-*` READ through var() must exist.
      for (const v of region.css.matchAll(/var\(\s*(--al-[\w-]+)/g)) {
        const name = v[1];
        if (tokens.has(name) || declaredHere.has(name)) continue;
        pushFree('phantom-token', region.where, region.offset + v.index,
          `\`${name}\` is not a token in the shipped set — CSS falls back silently, so this renders and is wrong`,
          { suggestion: didYouMean(name, tokens.names) });
      }
    }
    for (const region of rawValueRegions) {
      // rule 1 — a raw value where a token covers that property.
      for (const d of declarations(region.css, region.offset)) {
        if (d.prop.startsWith('--')) continue;          // defining a custom property, not consuming one
        if (/var\(\s*--al-/.test(d.value)) continue;    // already token-driven
        const base = d.prop.replace(/^(margin|padding)-(top|right|bottom|left|block|inline)(-(start|end))?$/, '$1');
        const radius = /^border(-[a-z]+)*-radius$/.test(d.prop);
        const colorish = tokens.colorProps.has(d.prop) || tokens.colorProps.has(base) || /-color$/.test(d.prop);
        if (colorish && HEX_RE.test(d.value)) {
          pushFree('raw-value', region.where, d.offset,
            `\`${d.prop}: ${d.value}\` hard-codes a colour; a token covers ${d.prop}, and a raw hex will not follow brand, mode or contrast`);
          continue;
        }
        const dimensional = tokens.dimensionProps.has(d.prop) || tokens.dimensionProps.has(base) || radius;
        if (!dimensional) continue;
        // Conservative: ignore 0, and ignore hairlines (<= 2px) — those are geometry, not spacing.
        const pxs = [...d.value.matchAll(PX_RE)].map((x) => Number(x[1])).filter((n) => n > 2);
        if (pxs.length) {
          pushFree('raw-value', region.where, d.offset,
            `\`${d.prop}: ${d.value}\` hard-codes a length; a token covers ${d.prop}, and a raw px will not follow the density setting`);
        }
      }
    }
  }

  // ── ERR_MISSING_THEME_HOST (rule 4) ───────────────────────────────────────────────────────
  // Fires only when the source plausibly IS the document root: it carries a document marker, or
  // it owns registration (which only a root does). An inner fragment — the usual MCP snippet —
  // never trips it, because an inner fragment's `<al-theme>` lives in a file it cannot see.
  if (firstAltitudeUsage) {
    // A document marker must be a real ELEMENT, opened and closed. Prose says `<body>` — a
    // dialog.test.ts comment reading "dropped focus to <body>" is not a document (measured).
    const paired = (tag) => new RegExp(`<${tag}[\\s>]`, 'i').test(structureMasked) && new RegExp(`</${tag}>`, 'i').test(structureMasked);
    const rootLike = /<!doctype\s+html/i.test(structureMasked) || paired('html') || paired('body')
      // Owning registration is a root's job — but only SETTING the flag counts. Component source
      // READS it (`globalThis.alAutoRegistry === true`) to pick a sub-component suffix, and
      // treating that read as "this is a document" reported 59 library modules as unthemed.
      || /\balAutoRegistry\s*=\s*(?:true|!0)\b/.test(structureMasked)
      || /\bregisterAltitude\s*\(\s*\{/.test(structureMasked);
    const themed = /\bal-theme\b/i.test(text) || /\bALTheme\b/.test(text);
    if (rootLike && !themed) {
      pushFree('missing-theme-host', firstAltitudeUsage.tag, firstAltitudeUsage.index,
        `this document renders <${firstAltitudeUsage.tag}> with no <al-theme> ancestor — the theme host sets its subtree's colour scheme and the density, contrast, motion and shape axes; without one the page renders the stylesheet's default (dark) palette and no axis can be set`);
    }

    // MARKUP, not prose: comments, `<style>` bodies and quoted code samples are masked here, so a
    // JSDoc line reading "`<al-theme data-al-theme color-scheme>` wraps the shell" is not the theme host
    // (measured: that line in apps/docs/src/layouts/Shell.astro).
    const structureTags = [...scanTags(structureMasked)];
    const openTags = (name) => structureTags.filter((t) => t.name.toLowerCase() === name);
    const attrOf = (tag, attr) => parseAttrs(tag.attrs).find((a) => a.rawName && classifyAttr(a.rawName).name?.toLowerCase() === attr);
    const hasAttr = (tag, attr) => Boolean(attrOf(tag, attr));
    const hostTag = structureTags.find((t) => resolve(t.name)?.spec?.tag === 'al-theme');
    const firstThemeHost = hostTag
      ? (() => {
          // `color-scheme`, or the deprecated v2 `mode` it replaced.
          const a = attrOf(hostTag, 'color-scheme') ?? attrOf(hostTag, 'colorscheme') ?? attrOf(hostTag, 'mode');
          return { index: hostTag.index, mode: a ? { kind: a.kind, value: a.value, dynamic: classifyAttr(a.rawName).dynamic } : null };
        })()
      : null;

    // ── WARN_ROOT_MODE (rule 4) ─────────────────────────────────────────────────────────────
    // A project stylesheet declares its DEFAULT mode on `:root` — dark, for every system today
    // (styles/tokens/token-build.mjs, DEFAULT_MODE) — and `<al-theme color-scheme="light">` repaints only
    // its own subtree. The page body reads `--al-theme-color-body-background` from the root, so a
    // light page with no `data-al-color-scheme` on <html> renders on a near-black body (measured:
    // body rgb(19,19,17) under <al-theme color-scheme="light">, rgb(241,240,234) once
    // <html data-al-color-scheme="light">). The v2 `data-al-mode` still selects the stylesheet
    // through v3, so it counts too. An outermost host with no scheme renders light too (theme.ts),
    // so it is the same miss. Only a real <html> is checked, and only when the host's scheme is
    // knowable (a bound one is skipped).
    if (firstThemeHost && paired('html')) {
      const root = [...openTags('html'), ...openTags('body')];
      const modeOnRoot = root.some((t) => hasAttr(t, 'data-al-color-scheme') || hasAttr(t, 'data-al-mode'));
      const mode = firstThemeHost.mode;
      const knowable = !mode || mode.kind === 'boolean' || (mode.kind === 'static' && !mode.dynamic);
      const light = knowable && (!mode || mode.kind === 'boolean' || !mode.value || String(mode.value).toLowerCase() === 'light');
      if (!modeOnRoot && light && root.length) {
        pushFree('root-mode', 'al-theme', root[0].index,
          `<html> carries no data-al-color-scheme, so the page body is painted from :root — the stylesheet's DEFAULT colour scheme, which is dark — while the outermost <al-theme${mode?.value ? ` color-scheme="${mode.value}"` : ''}> renders its subtree light: a light page on a dark body`);
      }
    }

    // ── WARN_MISSING_PROJECT_STYLESHEET (rule 4) ───────────────────────────────────────────────
    // The palette a page renders — and the [data-al-color-scheme] blocks <al-theme color-scheme> selects — live
    // only in the design system's stylesheet, `project/<id>.css`. A page that loads none renders
    // the base bundle's built-in :root values, or nothing at all, and no attribute can fix that
    // afterwards (`brand` was removed). Checked only on a SELF-CONTAINED page — no false positive
    // is cheaper than a missed one here, so the rule stands down whenever the stylesheet could be
    // arriving from somewhere this scan cannot see:
    //   - a bundle entry (`<script src>`) or a `<head>` delegated to a framework component
    //     (`<BaseHead />`), either of which may import it;
    //   - any stylesheet other than the base `css/main.css` (a local file may @import it), or one
    //     whose href is built at runtime.
    // What is left is the case it exists for: a page that loads nothing, or only main.css.
    if (rootLike && (paired('html') || paired('head'))) {
      const visible = maskRegions(maskRegions(text, COMMENT_RE), BLOCK_COMMENT_RE);
      const tags = [...scanTags(visible)];
      // Any mention of `project/<id>.css` stands the rule down (prose included: it may be how the
      // page documents an import this scan cannot see) — EXCEPT one the page actually LOADS (link
      // href, import, @import) under an id that does not ship: `project/default.css` 404s and the
      // page renders the base :root values. A placeholder (`<id>`) copied from a hint counts as one.
      const PROJECT_CSS_RE = /\bproject\/((?:<[\w-]+>|[^\s'"`<>()])*)\.css\b/g;
      const projectIdsIn = (str) => [...String(str).matchAll(PROJECT_CSS_RE)].map((m) => m[1].split('/').pop());
      const projectIds = ctx.projectIds ?? new Set();
      const isRuntimeId = (id) => /[${}+]/.test(id);
      const externalEntry = tags.some((t) => t.name.toLowerCase() === 'script' && hasAttr(t, 'src'));
      const headStart = visible.search(/<head[\s>]/i);
      const headEnd = visible.search(/<\/head>/i);
      const delegatedHead = headStart !== -1 && headEnd > headStart
        && tags.some((t) => t.index > headStart && t.index < headEnd && /^[A-Z]/.test(t.name));
      const hrefOf = (attrs) => attrs.find((a) => a.rawName && /^(:|\[)?href\]?$/i.test(a.rawName));
      const cssRefs = [
        ...tags
          .filter((t) => t.name.toLowerCase() === 'link')
          .map((t) => parseAttrs(t.attrs))
          .filter((attrs) => attrs.some((a) => a.rawName?.toLowerCase() === 'rel' && /stylesheet/i.test(a.value ?? '')))
          .map((attrs) => { const h = hrefOf(attrs); return h?.kind === 'static' ? h.value : null; }),
        ...[...visible.matchAll(/\bimport\s+['"]([^'"]+\.css)['"]/g)].map((m) => m[1]),
        ...[...visible.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/g)].map((m) => m[1]),
      ];
      const unshipped = projectIds.size
        ? [...new Set(cssRefs.filter((h) => typeof h === 'string').flatMap(projectIdsIn).filter((id) => !isRuntimeId(id) && !projectIds.has(id)))]
        : [];
      const referencesProject = projectIdsIn(visible).some((id) => !unshipped.includes(id));
      const onlyBase = cssRefs.every((href) => typeof href === 'string' && /(^|\/)css\/main\.css$/.test(href));
      if (unshipped.length && !referencesProject) {
        pushFree('missing-project-stylesheet', firstAltitudeUsage.tag, firstAltitudeUsage.index,
          `this page renders <${firstAltitudeUsage.tag}> and loads ${unshipped.map((id) => `project/${id}.css`).join(', ')}, which is not a shipped design system (shipped: ${[...projectIds].sort().join(', ')}) — that request 404s, so the page renders the base bundle's built-in :root values`);
      } else if (!referencesProject && !externalEntry && !delegatedHead && onlyBase) {
        pushFree('missing-project-stylesheet', firstAltitudeUsage.tag, firstAltitudeUsage.index,
          `this page renders <${firstAltitudeUsage.tag}> but loads no design-system stylesheet (project/<id>.css) — the palette and the [data-al-color-scheme] blocks <al-theme color-scheme> selects live only there, so the page renders the base bundle's built-in :root values, or nothing if none is loaded`);
      }
    }
  }

  // ── WARN_MIXED_REGISTRATION (rule 6) ──────────────────────────────────────────────────────
  // Quoted code samples are masked first: a page that DOCUMENTS both paths is not using both.
  {
    const code = structureMasked;
    const flag = /\balAutoRegistry\s*=\s*(?:true|!0)\b/.exec(code);
    if (flag) {
      const reactImport = new RegExp(String.raw`^[^\S\n]*import\s[^\n]*from\s*['"]${REACT_PACKAGE_SOURCE}(?:\/[^'"]*)?['"]`, 'm').test(code);
      const versioned = /registerAltitude\s*\(\s*\{[^}]*mode\s*:\s*['"]versioned['"]/.test(code);
      if (reactImport || versioned) {
        pushFree('mixed-registration', 'al-theme', flag.index,
          `this document sets window.alAutoRegistry = true AND ${reactImport ? 'imports @southleft/al-react wrappers' : 'calls registerAltitude({ mode: "versioned" })'} — two registration paths in one document`);
      }
    }
  }
}

/*
 * This CLI's own documentation and fixtures EXIST to contain violations:
 * REPAIR.md prints a "Before:" for every code it explains, and __fixtures__
 * holds deliberate bad markup for the test suite. A directory walk that
 * includes them reports the checker's own teaching material as defects — and
 * once ERR_A11Y_NAME became an error, that turned a green scan of the library
 * into a failing one over a documented example.
 *
 * Skipped only when WALKING a directory. An explicit path still scans, which is
 * how the test suite points at the fixtures on purpose.
 */
const SELF_EXCLUDED = /(^|[\\/])cli[\\/](REPAIR\.md|__fixtures__)([\\/]|$)/;

function gatherFiles(target) {
  if (!existsSync(target)) return [];
  if (statSync(target).isFile()) return SCAN_EXT.test(target) ? [target] : [];
  const out = [];
  for (const e of readdirSync(target)) {
    if (e === 'node_modules' || e === 'dist' || e.startsWith('.')) continue;
    const child = join(target, e);
    if (SELF_EXCLUDED.test(child)) continue;
    out.push(...gatherFiles(child));
  }
  return out;
}

export function validateApp(target, opts = {}) {
  const cemPath = resolveCemPath(opts.cemPath);
  if (!cemPath) throw new Error('could not locate custom-elements.json (the Altitude CEM). Pass --cem <path> or set ALTITUDE_CEM.');
  /*
   * Extra manifests layer ON TOP, in order, and the last definition of a tag wins.
   * That is how a brand layer that supersedes base components under the same tag
   * gets checked against its own API instead of the base one.
   */
  const extraCems = (opts.extraCems ?? [])
    .concat((process.env.ALTITUDE_CEM_EXTRA ?? '').split(',').map((x) => x.trim()).filter(Boolean))
    .map((p) => resolve(p));
  for (const e of extraCems) {
    if (!existsSync(e)) throw new Error(`--cem-extra manifest not found: ${e}`);
  }
  const cemPaths = [cemPath, ...extraCems];
  const contracts = loadContracts(cemPaths);
  const tokens = opts.tokens === false ? null : loadTokenContract(opts);
  const files = gatherFiles(target).map((f) => [f, readFileSync(f, 'utf8')]);
  // Suffixes are collected across the WHOLE run first: an MFE registers in its entry module and
  // writes the suffixed tags in its HTML.
  const suffixes = new Set((opts.suffixes ?? []).map(sanitizeSuffix).filter(Boolean));
  for (const [, text] of files) for (const suf of declaredSuffixes(text)) suffixes.add(suf);
  const ctx = { contracts, tokens, projectIds: shippedProjectIds(cemPaths), suffixes };
  const sink = { violations: [], byComponent: {}, totalUsages: 0, failingUsages: 0 };
  for (const [f, text] of files) validateSource(f, text, ctx, sink);
  const errorCount = sink.violations.filter((v) => v.severity === 'error').length;
  return {
    passRate: sink.totalUsages === 0 ? 1 : (sink.totalUsages - sink.failingUsages) / sink.totalUsages,
    totalUsages: sink.totalUsages,
    passingUsages: sink.totalUsages - sink.failingUsages,
    violations: sink.violations,
    errorCount,
    warningCount: sink.violations.length - errorCount,
    byComponent: sink.byComponent,
    contractSource: cemPaths.length > 1 ? cemPaths : cemPath,
    tokenSource: tokens?.source ?? null,
  };
}

// ── CLI ──────────────────────────────────────────────────────────────────────────────────────
const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  let argv = process.argv.slice(2);
  if (argv[0] === 'validate') argv = argv.slice(1); // allow `npx @southleft/al-web-components validate <path>`
  const asJson = argv.includes('--json');
  const strict = argv.includes('--strict');
  const ci = argv.indexOf('--cem');
  const cemPath = ci >= 0 ? argv[ci + 1] : undefined;
  // repeatable: --cem-extra <path> --cem-extra <path>
  const extraCems = argv.reduce((acc, a, i) => (a === '--cem-extra' && argv[i + 1] ? acc.concat(argv[i + 1]) : acc), []);
  const ti = argv.indexOf('--tokens');
  const tokensPath = ti >= 0 ? argv[ti + 1] : undefined;
  // repeatable: --suffix 1-0-0 --suffix shell (a versioned-registration suffix declared elsewhere)
  const suffixes = argv.reduce((acc, a, i) => (a === '--suffix' && argv[i + 1] ? acc.concat(argv[i + 1]) : acc), []);
  const flagValues = new Set(['--cem', '--cem-extra', '--tokens', '--suffix']);
  const target = argv.find((a, i) => !a.startsWith('--') && !flagValues.has(argv[i - 1]));

  if (!target) { console.error('usage: altitude-validate [--json] [--strict] [--cem <path>] [--cem-extra <path>]... [--tokens <path>] [--suffix <s>]... <file-or-dir>'); process.exit(2); }

  try {
    const r = validateApp(resolve(target), { cemPath, extraCems, tokensPath, suffixes });
    if (asJson) {
      process.stdout.write(JSON.stringify({ apiVersion: 1, type: 'validation.result', data: r }) + '\n');
    } else {
      // passRate scores per-usage checks only; document- and nesting-level codes are counted in
      // errorCount/warningCount instead — say so, so a 100% line is never read as "clean".
      console.log(`\nAltitude usage: ${r.passingUsages}/${r.totalUsages} <al-*> usages valid (${(r.passRate * 100).toFixed(1)}%) — element/attribute/value checks`);
      for (const [c, s] of Object.entries(r.byComponent)) console.log(`  ${c}: ${s.usages - s.errors}/${s.usages} ok`);
      if (r.violations.length) {
        console.log(`\n${r.violations.length} violation(s) — ${r.errorCount} error(s), ${r.warningCount} warning(s):`);
        for (const v of r.violations) {
          console.log(`\n  ${shortPath(v.file)}:${v.line}:${v.column}  [${v.severity}] [${v.rule}] ${v.code}`);
          console.log(`    ${v.component} — ${v.detail}`);
          if (v.fix) console.log(`    → fix: ${v.fix}`);
        }
        console.log(`\nRepair guide: cli/REPAIR.md (keyed by the CODE above).`);
        if (!strict && r.errorCount === 0) console.log('Warnings only — exit 0. Pass --strict to fail on warnings too.');
      } else {
        console.log('\n  no violations — all Altitude usage matches the component contracts. ✓');
      }
    }
    // exitCode, never exit(): process.exit() tears the process down before a piped stdout has
    // drained, so through a pipe (the MCP's spawn, `| jq`) a report over the pipe buffer arrived
    // cut at 64 KiB on macOS (8 KiB on Node 20) and the MCP failed with "did not emit valid JSON".
    process.exitCode = strict ? (r.violations.length ? 1 : 0) : (r.errorCount ? 1 : 0);
  } catch (e) {
    const msg = String(e?.message || e).slice(0, 500);
    if (asJson) process.stdout.write(JSON.stringify({ apiVersion: 1, error: msg, code: 'ERR_VALIDATOR_FAILURE' }) + '\n');
    else console.error(`validator error: ${msg}`);
    process.exitCode = 2;
  }
}

function shortPath(p) { const i = p.indexOf('/altitude/'); return i >= 0 ? p.slice(i + 1) : p; }
