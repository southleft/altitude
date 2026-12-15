/**
 * The token layer BY TIER — the v3 architecture (`.altitude/TOKEN-ARCHITECTURE.md`),
 * as the Tokens page, each component page and
 * `llms-tokens.txt` present it.
 *
 *   Tier 1  primitive.*   --al-primitive-*   emitted, never read
 *   Tier 2  semantic.*    --al-semantic-*    the public variable API (`@` = the default, dropped from the name)
 *   Tier 3  recipe.*      --al-recipe-*      assigned, never read, never declared; worn through generated mixins
 *   Tier 4  generated     --al-component-*   one component's escape hatch
 *
 * NOTHING HERE IS A LIST. Every row is read from an artifact:
 *
 *   the DTCG source tree   `libs/al-web-components/styles/tokens/`  — which tokens exist, their
 *                          dotted path (with `@`), which file / scheme / axis owns them, what they alias
 *   the project bundle     `project/<id>.css` via `tokenValuesFor()` (tokens.mjs) — what each resolves
 *                          to, per design system and per mode
 *   the recipe mixins      `styles/core/mixins/_recipes.scss` (generated) — proof a mixin exists
 *   component SCSS         `components/<slug>/*.scss` + `styles/core/mixins/*.scss` — who wears a recipe
 *   the Tier 4 manifest    `.altitude/component-tokens.json` (generated) — every hook
 *   the rename map         `.altitude/token-rename-map.json` (generated) — the v2 names, so the
 *                          pages can keep them OUT of what they teach
 *
 * A folder this module does not know about (a new semantic family, a new
 * recipe file, a new axis) renders with no edit here. The few ORDER arrays
 * below decide order only, never membership — same rule as tokens.mjs.
 */
import { legacyLeaf } from '../../../../libs/al-web-components/cli/lib/token-value.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';
import { tokenValuesFor } from './tokens.mjs';
import { recipeSlots } from '../../../../libs/al-web-components/styles/tokens/scripts/model-recipe.mjs';
import { axes as layoutAxes, schemes as layoutSchemes, axisFile, schemeFile, axisOfFile, recipeAxes, recipeAxisFile, recipeFiles } from '../../../../libs/al-web-components/styles/tokens/scripts/model-layout.mjs';

const REPO_ROOT = repoRoot();
const LIB = path.join(REPO_ROOT, 'libs', 'al-web-components');
const DTCG = path.join(LIB, 'styles', 'tokens');
const PRIMITIVE_DIR = path.join(DTCG, 'tier-01-primitive');
const SEMANTIC_DIR = path.join(DTCG, 'tier-02-semantic');
const RECIPE_SCSS = path.join(LIB, 'styles', 'core', 'mixins', '_recipes.scss');
const MIXIN_DIR = path.join(LIB, 'styles', 'core', 'mixins');
const COMPONENTS_DIR = path.join(LIB, 'components');
const COMPONENT_TOKENS = path.join(REPO_ROOT, '.altitude', 'component-tokens.json');
const RENAME_MAP = path.join(REPO_ROOT, '.altitude', 'token-rename-map.json');

/** The workspace whose components the manifest's `components` covers; brand layers sit under `brandLayers`, keyed by project, each naming its workspace. */
const HOOKED_WORKSPACE = '@southleft/al-web-components';

/* ------------------------------------------------------------------ reading */

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const isLeaf = (node) => node && typeof node === 'object' && '$value' in node;

/** Every leaf of a DTCG tree, in authored order: `{ path, segs, value, type, ext }`. */
function leaves(node, segs = [], out = []) {
  for (const [key, child] of Object.entries(node ?? {})) {
    if (key.startsWith('$') || !child || typeof child !== 'object') continue;
    const at = [...segs, key];
    if (isLeaf(child)) {
      // Shown as the CSS text the build emits (the source is DTCG 2025.10 objects).
      const leaf = legacyLeaf(child);
      out.push({ path: at.join('.'), segs: at, value: leaf.$value, type: child.$type, ext: leaf.$extensions ?? {} });
    } else {
      leaves(child, at, out);
    }
  }
  return out;
}

/** JSON files directly in `dir` (not recursive), sorted. */
const jsonFiles = (dir) => {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
};

const subdirs = (dir) => {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
};

/** `semantic.color.background.@` → `--al-semantic-color-background` (`@` is the unnamed default). */
// The build's name/kebab also drops a key's leading minus (`spread.-8` -> `…-spread-8`).
export const cssVarOf = (dotted) => `--al-${dotted.split('.').filter((s) => s !== '@').map((s) => s.replace(/^-+/, '')).join('-')}`;

const ALIAS = /^\{([^{}]+)\}$/;
/** `{semantic.space.@}` → `semantic.space.@`; anything else → null. */
const aliasOf = (value) => (typeof value === 'string' ? value.match(ALIAS)?.[1] ?? null : null);

/** A value as a reader should see it: an alias by its path, a composite as `composite`. */
const describeValue = (value) => {
  const alias = aliasOf(value);
  if (alias) return alias;
  if (value && typeof value === 'object') return 'composite';
  return String(value);
};

/* ---------------------------------------------------------- the rename map */

const RENAMES = readJson(RENAME_MAP)?.entries ?? {};

/** True for a v2 name (`--al-theme-*`, `--al-color-*` …) — emitted until the v3 release, never taught. */
export function isLegacyName(name) {
  const key = name.startsWith('--') ? name : `--${name}`;
  return key in RENAMES;
}

/** The rename-map record for a v2 name, or null. */
export function renameOf(name) {
  return RENAMES[name.startsWith('--') ? name : `--${name}`] ?? null;
}

/** Every v2 name with its status and successor, for the "do not use" appendix. */
export function legacyNames() {
  return Object.entries(RENAMES)
    .map(([name, entry]) => ({ name, ...entry }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/* ------------------------------------------------------------ value lookup */

/**
 * Per-project lookup of resolved values by CSS name (`--al-…`), light and dark.
 * Names the bundle does not emit come back undefined.
 */
function valuesFor(project) {
  const rows = tokenValuesFor(project).rows;
  const byName = new Map(rows.map((row) => [`--${row.name}`, row]));
  return {
    row: (cssVar) => byName.get(cssVar),
    /** Resolve an alias path (`primitive.border.radius.6`) to this bundle's value. */
    alias: (dotted) => byName.get(cssVarOf(dotted))?.light.value,
  };
}

const sameOrPair = (light, dark) => (light === dark ? light : `${light} / ${dark}`);

/* ------------------------------------------------------------------ tier 1 */

/** Order only — a family not named here sorts after, alphabetically. */
const PRIMITIVE_ORDER = ['color', 'space', 'size', 'border', 'effect', 'typography', 'opacity', 'z-index', 'animation'];
const rankIn = (order) => (key) => {
  const i = order.indexOf(key);
  return i === -1 ? order.length : i;
};

/**
 * Tier 1, as RAMPS: every primitive leaf grouped by its parent path
 * (`primitive.color.brand.primary` → steps 25…950). Values are this design
 * system's (a brand restates whole ramps in its own bundle).
 *
 * @returns {{ family: string, ramps: { ramp: string, prefix: string, kind: string,
 *   steps: { step: string, cssVar: string, value: string|null, emitted: boolean }[] }[] }[]}
 */
export function primitiveTiers(project) {
  const values = valuesFor(project);
  const ramps = new Map();
  for (const file of jsonFiles(PRIMITIVE_DIR)) {
    for (const leaf of leaves(readJson(path.join(PRIMITIVE_DIR, file)))) {
      if (leaf.segs[0] !== 'primitive') continue;
      const ramp = leaf.segs.slice(0, -1).join('.');
      if (!ramps.has(ramp)) {
        ramps.set(ramp, {
          ramp,
          family: leaf.segs[1],
          prefix: `${cssVarOf(ramp)}-*`,
          kind: leaf.type ?? 'unknown',
          steps: [],
        });
      }
      const cssVar = cssVarOf(leaf.path);
      const row = values.row(cssVar);
      ramps.get(ramp).steps.push({
        step: leaf.segs.at(-1),
        cssVar,
        value: row ? row.light.value : null,
        // Unemitted (a vendor-typed font style): the source value, for Sass and JSON readers.
        source: row ? null : String(leaf.value),
        emitted: Boolean(row),
      });
    }
  }
  // A value-keyed ramp with negative rungs (`neg-8`, written so because the CSS
  // name drops a minus) reads in value order: JSON puts integer keys first.
  const keyValue = (k) => (/^neg-\d+(\.\d+)?$/.test(k) ? -Number(k.slice(4)) : /^-?\d+(\.\d+)?$/.test(k) ? Number(k) : null);
  for (const ramp of ramps.values()) {
    if (!ramp.steps.some((st) => String(st.step).startsWith('neg-'))) continue;
    const numeric = ramp.steps.filter((st) => keyValue(String(st.step)) !== null).sort((a, b) => keyValue(String(a.step)) - keyValue(String(b.step)));
    ramp.steps = [...numeric, ...ramp.steps.filter((st) => keyValue(String(st.step)) === null)];
  }
  const families = new Map();
  for (const ramp of ramps.values()) {
    if (!families.has(ramp.family)) families.set(ramp.family, []);
    families.get(ramp.family).push(ramp);
  }
  const rank = rankIn(PRIMITIVE_ORDER);
  return [...families.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([family, list]) => ({ family, ramps: list, count: list.reduce((n, r) => n + r.steps.length, 0) }));
}

/* ------------------------------------------------------------------ tier 2 */

const SEMANTIC_ORDER = ['color', 'space', 'size', 'border', 'effect', 'typography', 'opacity', 'z-index', 'animation'];

/**
 * Which axis modes set a semantic path. `{ path → { axis → { mode → alias } } }`,
 * from `tier-02-semantic/<axis>/<axis>.<mode>.json`.
 */
function axisOwnership() {
  const owned = new Map();
  for (const [axis, modes] of Object.entries(layoutAxes(DTCG))) {
    for (const mode of modes) {
      for (const leaf of leaves(readJson(axisFile(axis, mode, DTCG)))) {
        if (!owned.has(leaf.path)) owned.set(leaf.path, {});
        const byAxis = owned.get(leaf.path);
        // Raw: a composite (a motion transition) is resolved per mode by semanticTiers.
        (byAxis[axis] ??= {})[mode] = leaf.value;
      }
    }
  }
  return owned;
}

/**
 * Tier 2, grouped by FAMILY (`semantic.<family>`) and then by GROUP (the next
 * segment: `color.background`, `size.icon`, `typography.body` …; a token
 * directly under its family, like `semantic.space.sm`, is in the `scale`
 * group). Colour tokens come from `color-scheme/color-scheme.<scheme>.json`, so each
 * carries the primitive it aliases in light and in dark. Tokens an axis owns
 * (the shape radii, the motion roles) carry the value per axis mode; the ones
 * with no `:root` value say so.
 *
 * @returns {{ family: string, count: number, groups: { group: string, tokens: object[] }[] }[]}
 */
export function semanticTiers(project) {
  const values = valuesFor(project);
  const axes = axisOwnership();
  /** path → token record, in first-seen order. */
  const tokens = new Map();
  const add = (leaf, source) => {
    if (leaf.segs[0] !== 'semantic') return;
    if (!tokens.has(leaf.path)) {
      tokens.set(leaf.path, {
        path: leaf.path,
        segs: leaf.segs,
        cssVar: cssVarOf(leaf.path),
        isDefault: leaf.segs.at(-1) === '@',
        type: leaf.type,
        usage: leaf.ext?.['org.primer.llm']?.usage ?? null,
        aliases: {},
      });
    }
    tokens.get(leaf.path).aliases[source] = describeValue(leaf.value);
  };
  for (const file of jsonFiles(SEMANTIC_DIR)) {
    for (const leaf of leaves(readJson(path.join(SEMANTIC_DIR, file)))) add(leaf, 'base');
  }
  for (const scheme of layoutSchemes(DTCG)) {
    for (const leaf of leaves(readJson(schemeFile(scheme, DTCG)))) add(leaf, scheme);
  }
  // Axis-only tokens (no base or scheme file declares them) still belong in
  // the public API: components read them, and the axis supplies the value.
  for (const [dotted, byAxis] of axes) {
    if (tokens.has(dotted)) continue;
    const firstMode = Object.values(Object.values(byAxis)[0])[0];
    add({ path: dotted, segs: dotted.split('.'), value: firstMode, type: null, ext: {} }, 'axis');
  }

  for (const token of tokens.values()) {
    const row = values.row(token.cssVar);
    token.emitted = Boolean(row);
    token.light = row?.light.value ?? null;
    token.dark = row?.dark.value ?? null;
    token.value = row ? sameOrPair(row.light.value, row.dark.value) : null;
    token.byScheme = Boolean(row) && row.light.value !== row.dark.value;
    const owned = axes.get(token.path);
    token.axes = owned
      ? Object.entries(owned).map(([axis, modes]) => ({
          axis,
          modes: Object.entries(modes).map(([mode, raw]) => {
            const alias = aliasOf(raw);
            return { mode, alias: alias ?? String(raw), value: alias ? values.alias(alias) ?? alias : String(raw) };
          }),
        }))
      : [];
    token.axisOnly = !row && token.axes.length > 0;
  }

  /**
   * A raw axis-mode value as this bundle's CSS text, in that mode: an alias the
   * same axis also owns (a transition's `duration.fast`) is read in the same
   * mode, any other through the stylesheet; a transition becomes its shorthand.
   */
  const resolveIn = (raw, axis, mode) => {
    const alias = aliasOf(raw);
    if (alias) {
      const owned = axes.get(alias)?.[axis]?.[mode];
      return owned !== undefined ? resolveIn(owned, axis, mode) : values.alias(alias) ?? alias;
    }
    if (Array.isArray(raw) && raw.length === 4 && raw.every((n) => typeof n === 'number')) return `cubic-bezier(${raw.join(', ')})`;
    if (raw && typeof raw === 'object') {
      const { duration, timingFunction, delay, ...rest } = raw;
      return [duration, timingFunction, delay, ...Object.values(rest)].filter((v) => v !== undefined).map((v) => resolveIn(v, axis, mode)).join(' ');
    }
    return String(raw);
  };

  for (const token of tokens.values()) {
    for (const { axis, modes } of token.axes) {
      for (const m of modes) {
        const raw = axes.get(token.path)[axis][m.mode];
        const alias = aliasOf(raw);
        m.alias = alias ?? (raw && typeof raw === 'object' && !Array.isArray(raw) ? null : String(raw));
        m.value = resolveIn(raw, axis, m.mode);
      }
    }
  }

  const families = new Map();
  for (const token of tokens.values()) {
    const family = token.segs[1];
    const group = token.segs.length > 3 ? token.segs[2] : 'scale';
    if (!families.has(family)) families.set(family, new Map());
    const groups = families.get(family);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(token);
  }
  const rank = rankIn(SEMANTIC_ORDER);
  return [...families.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([family, groups]) => ({
      family,
      count: [...groups.values()].reduce((n, list) => n + list.length, 0),
      groups: [...groups.entries()].map(([group, list]) => ({ group, tokens: list })),
    }));
}

/**
 * The colour grammar as it EXISTS: `semantic.color.<property>[.<role>].<variant>`,
 * with the variants each property/role actually ships. Derived from the scheme
 * files, so a name that pairs a role with a variant from another row is
 * visibly absent.
 *
 * @returns {{ property: string, roles: { role: string, variants: string[] }[] }[]}
 */
export function colorGrammar(project) {
  const color = semanticTiers(project).find((f) => f.family === 'color');
  if (!color) return [];
  return color.groups.map(({ group, tokens }) => {
    const roles = new Map();
    for (const token of tokens) {
      const rest = token.segs.slice(3);
      const role = rest.length > 1 ? rest.slice(0, -1).join('.') : '(neutral)';
      if (!roles.has(role)) roles.set(role, []);
      roles.get(role).push(rest.at(-1));
    }
    return { property: group, roles: [...roles.entries()].map(([role, variants]) => ({ role, variants })) };
  });
}

/**
 * The type scale by role, `semantic.typography.<role>.<size>.{font-family,font-size,line-height}`,
 * resolved for this design system — the specimen rows the Tokens page renders.
 */
export function typeRoles(project) {
  const typography = semanticTiers(project).find((f) => f.family === 'typography');
  if (!typography) return [];
  const rows = new Map();
  for (const { tokens } of typography.groups) {
    for (const token of tokens) {
      if (token.segs.length !== 5) continue; // semantic.typography.<role>.<size>.<property>
      const [, , role, size, property] = token.segs;
      const key = `${role}.${size}`;
      if (!rows.has(key)) rows.set(key, { role, size, path: `semantic.typography.${key}`, values: {} });
      rows.get(key).values[property] = token.light;
    }
  }
  return [...rows.values()].filter((row) => row.values['font-size']);
}

/* ------------------------------------------------------------------ tier 3 */

const EXT = 'org.altitude.recipe';

/** `@mixin name(` declarations in a SCSS text → name → body (up to the next `@mixin`). */
function mixinBodies(text) {
  const out = new Map();
  const parts = text.split(/(?=@mixin\s)/);
  for (const part of parts) {
    const m = /^@mixin\s+([\w-]+)/.exec(part);
    if (m) out.set(m[1], part);
  }
  return out;
}

const INCLUDE = /@include\s+(?:[\w-]+\.)?([\w-]+)/g;

/** `@include` targets in a text. */
const includesIn = (text) => new Set([...text.matchAll(INCLUDE)].map((m) => m[1]));

/**
 * Who wears each mixin: the components whose own SCSS includes it, directly or
 * through a shared wrapper mixin in `styles/core/mixins/` (`al-recipe-focus-ring` wraps
 * `al-recipe-focus-ring`; `al-recipe-typography-*` wrap the type recipes).
 * Read from source, so a new wearer appears with no edit here. A component
 * that wears a recipe through ANOTHER component (select through its inner
 * input) is not counted — that is composition, not a stylesheet include.
 */
const WEARERS = (() => {
  /** wrapper mixin → the mixins it includes */
  const wraps = new Map();
  for (const file of fs.existsSync(MIXIN_DIR) ? fs.readdirSync(MIXIN_DIR) : []) {
    // _recipes.scss counts too: a variant unit wears its base (`extends`).
    if (!file.endsWith('.scss')) continue;
    for (const [name, body] of mixinBodies(fs.readFileSync(path.join(MIXIN_DIR, file), 'utf8'))) {
      wraps.set(name, includesIn(body));
    }
  }
  /** component slug → every mixin it includes, closed over the wrappers */
  const bySlug = new Map();
  for (const slug of subdirs(COMPONENTS_DIR)) {
    const dir = path.join(COMPONENTS_DIR, slug);
    const text = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.scss'))
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
      .join('\n');
    const seen = new Set();
    const queue = [...includesIn(text)];
    while (queue.length) {
      const name = queue.pop();
      if (seen.has(name)) continue;
      seen.add(name);
      for (const inner of wraps.get(name) ?? []) queue.push(inner);
    }
    bySlug.set(slug, seen);
  }
  return bySlug;
})();

/** Component slugs that wear `mixin`. */
const wearersOf = (mixin) =>
  [...WEARERS.entries()].filter(([, mixins]) => mixins.has(mixin)).map(([slug]) => slug).sort();

const GENERATED_MIXINS = (() => {
  try {
    return new Set(mixinBodies(fs.readFileSync(RECIPE_SCSS, 'utf8')).keys());
  } catch {
    return null;
  }
})();

/**
 * Tier 3: every recipe in `tier-03-recipe/*.json`, its mixins, and each slot
 * with the semantic token it falls back to.
 *
 * Recipes, units and mixin names come from the generator's own model
 * (`styles/tokens/scripts/model-recipe.mjs`): one mixin per unit, its states nested. Each is checked
 * against the generated `_recipes.scss`, and one that is not there is reported
 * (`generated: false`) rather than shown as if it were.
 *
 * @returns {{ name: string, file: string, usage: string|null, slotCount: number,
 *   wearers: string[], mixins: { mixin: string, generated: boolean|null, wearers: string[],
 *   slots: { path: string, cssVar: string, property: string, negate: boolean,
 *     targets: { path: string, cssVar: string, light: string|null, dark: string|null }[] }[] }[] }[]}
 */
export function recipeTiers(project) {
  const values = valuesFor(project);
  const recipes = [];
  // One recipe per file, as Mortar names them (forms, focus, surface-overlay…),
  // and one mixin per unit with its states nested (styles/tokens/scripts/model-recipe.mjs).
  // Every recipe, a recipe axis (appearance) by its default mode, which is the
  // recipe itself; the axis's modes ride along as `axis` (one column each).
  for (const rel of recipeFiles(DTCG)) {
    const json = readJson(path.join(DTCG, rel));
    const file = rel.replace(/^tier-03-recipe\//, '');
    const ax = axisOfFile(rel);
    const { slots, units } = recipeSlots({ [file]: json });
    if (!slots.length) continue;
    const target = (dotted) => {
      const cssVar = cssVarOf(dotted);
      const row = values.row(cssVar);
      return { path: dotted, cssVar, light: row?.light.value ?? null, dark: row?.dark.value ?? null };
    };
    let axis = null;
    if (ax) {
      const spec = recipeAxes(DTCG)[ax.axis];
      const ordered = [spec.default, ...spec.modes.filter((m) => m !== spec.default)];
      axis = {
        name: ax.axis,
        default: spec.default,
        modes: ordered.map((mode) => {
          const doc = readJson(recipeAxisFile(ax.axis, mode, DTCG));
          const bySlot = Object.fromEntries(recipeSlots({ [mode]: doc }).slots.map((s) => [s.path, s.targets.map(target)]));
          return { mode, label: doc?.$extensions?.['com.figma.modeName'] ?? mode, bySlot };
        }),
      };
    }
    const byMixin = new Map(units.map((u) => [u.mixin, []]));
    let usage = null;
    for (const slot of slots) {
      const node = slot.path.split('.').reduce((o, k) => o?.[k], json);
      usage ??= node?.$extensions?.['org.primer.llm']?.usage ?? null;
      byMixin.get(slot.mixin).push({
        path: slot.path,
        cssVar: cssVarOf(slot.path),
        property: slot.property,
        negate: slot.negate,
        state: slot.state,
        formerly: slot.formerly,
        targets: slot.targets.map((dotted) => {
          const cssVar = cssVarOf(dotted);
          const row = values.row(cssVar);
          return { path: dotted, cssVar, light: row?.light.value ?? null, dark: row?.dark.value ?? null };
        }),
      });
    }
    const mixins = units
      .filter((u) => byMixin.get(u.mixin).length || u.extends)
      .map((u) => ({
        mixin: u.mixin,
        extends: u.extends,
        generated: GENERATED_MIXINS ? GENERATED_MIXINS.has(u.mixin) : null,
        wearers: wearersOf(u.mixin),
        slots: byMixin.get(u.mixin),
      }));
    recipes.push({
      name: ax ? ax.axis : file.replace(/\.json$/, ''),
      file: ax ? `tier-03-recipe/${ax.axis}/` : `tier-03-recipe/${file}`,
      axis,
      usage,
      slotCount: slots.length,
      wearers: [...new Set(mixins.flatMap((m) => m.wearers))].sort(),
      mixins,
    });
  }
  return recipes;
}

/* ------------------------------------------------------------------ tier 4 */

const MANIFEST = readJson(COMPONENT_TOKENS);

/** The manifest entry set and source root for a component's workspace: the base library or a brand layer. */
function hookSource(component) {
  if (!MANIFEST) return null;
  if (component.libraryWorkspace === HOOKED_WORKSPACE) return { set: MANIFEST.components, dir: COMPONENTS_DIR };
  const layer = Object.values(MANIFEST.brandLayers ?? {}).find((b) => b.workspace === component.libraryWorkspace);
  return layer ? { set: layer.components, dir: path.join(REPO_ROOT, layer.root, 'components') } : null;
}

/**
 * Tier 4 hooks of ONE component, from the generated manifest: the base
 * library's, or the brand layer's own implementation of that tag.
 *
 * @returns {{ name: string, property: string, part: string|null, variants: string[],
 *   states: string[], fallbackKind: string, fallbacks: string[], legacyHooks: string[] }[]}
 */
export function componentTokensFor(component) {
  const entry = hookSource(component)?.set?.[component.slug];
  return (entry?.hooks ?? []).map((hook) => ({
    name: hook.name,
    property: hook.property,
    part: hook.part ?? null,
    variants: hook.variants ?? [],
    states: hook.states ?? [],
    fallbackKind: hook.fallbackKind,
    fallbacks: hook.fallbacks ?? [],
    legacyHooks: hook.legacyHooks ?? [],
  }));
}

/**
 * A component's own custom properties and their DEFAULT value: the first
 * declaration of each `--al-<slug>…` name in its SCSS (the host rule; later
 * ones are variants). Lets a hook whose fallback reads one
 * (`var(--al-toggle-width)`) show the value it lands on.
 *
 * @returns {Map<string, string>} `--al-toggle-width` → `40px`
 */
export function componentLocals(component) {
  const out = new Map();
  const dir = path.join(hookSource(component)?.dir ?? COMPONENTS_DIR, component.slug);
  if (!fs.existsSync(dir)) return out;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.scss'))) {
    const source = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    for (const m of source.matchAll(/(--al-[\w-]+)\s*:\s*((?:#\{[^}]*\}|[^;{}])+);/g)) {
      if (m[1].startsWith('--al-component-') || out.has(m[1])) continue;
      // `#{var(--x)}` is Sass interpolation around plain CSS.
      out.set(m[1], m[2].replace(/#\{([^}]*)\}/g, '$1').trim());
    }
  }
  return out;
}

/** v2 hand-written hook → the generated hook(s) it now sits inside, for one component. */
export function legacyHookSuccessors(component) {
  const out = new Map();
  for (const hook of componentTokensFor(component)) {
    for (const legacy of hook.legacyHooks) {
      if (!out.has(legacy)) out.set(legacy, []);
      out.get(legacy).push(hook.name);
    }
  }
  return out;
}

/** Tier 4 totals for the components a registry documents. */
export function componentTokenSummary(registry) {
  const rows = registry.components
    .map((component) => ({ component, count: componentTokensFor(component).length }))
    .filter((row) => row.count > 0);
  return {
    available: Boolean(MANIFEST),
    total: rows.reduce((n, row) => n + row.count, 0),
    components: rows,
    uncovered: registry.components.filter((c) => componentTokensFor(c).length === 0),
  };
}

/* ------------------------------------------------------------- formatting */

/** `shape: default 6px · pill 999px · sharp 0px` — one line per owning axis. */
export function axisText(token) {
  return token.axes
    .map(({ axis, modes }) => `${axis}: ${modes.map((m) => `${m.mode} ${m.value}`).join(' · ')}`)
    .join('; ');
}

/** What a semantic token aliases, per scheme when the schemes differ. */
export function aliasText(token) {
  const { base, light, dark } = token.aliases;
  if (token.axisOnly) return 'per axis mode';
  if (light && dark) return light === dark ? light : `light ${light} · dark ${dark}`;
  return base ?? light ?? dark ?? '—';
}

/** Group heading: `scale` for tokens directly under the family. */
export const groupPath = (family, group) => (group === 'scale' ? `semantic.${family}.*` : `semantic.${family}.${group}.*`);

const TYPE_KINDS = ['font-family', 'font-size', 'font-weight', 'letter-spacing', 'line-height', 'font-style', 'text-decoration'];
/** A shadow part: offsets and spread are lengths (a bar never clips, at 48px either); a blur is drawn blurred. */
const SHADOW_PARTS = { 'offset-x': 'length', 'offset-y': 'length', blur: 'shadow-blur', spread: 'length', color: 'color' };

/**
 * Which example a token gets on the page, by what it is FOR (its family and
 * group in the dotted path, any tier), never by its name. Every family has
 * one; `null` only for a path no family covers.
 */
export function exampleKind(dotted) {
  const segs = dotted.split('.');
  const [family, group] = [segs[1], segs[2]];
  if (family === 'color') return group === 'interaction' ? 'film' : 'color';
  if (family === 'typography') return segs.find((s) => TYPE_KINDS.includes(s)) ?? null;
  if (family === 'space' || family === 'size') return 'length';
  if (family === 'border') return { radius: 'radius', width: 'width', style: 'style' }[group] ?? null;
  if (family === 'effect') {
    if (group === 'box-shadow') return 'shadow';
    if (group === 'shadow') return SHADOW_PARTS[segs.at(-1)] ?? SHADOW_PARTS[segs[3]] ?? null;
    if (group === 'background') return 'backdrop-blur';
    if (group === 'gradient') return segs[3] === 'angle' ? 'angle' : segs[3] === 'position' ? 'position' : 'keyword';
    return null;
  }
  if (family === 'transform') return { scale: 'scale', translate: 'translate', rotate: 'angle', skew: 'skew' }[group] ?? null;
  if (family === 'opacity') return 'opacity';
  if (family === 'z-index') return 'z-index';
  if (family === 'animation') return { duration: 'duration', easing: 'easing', transition: 'transition', distance: 'length' }[group] ?? null;
  return null;
}

/** The example for a recipe slot or component hook, by the CSS property it sets. */
export function exampleKindOfProperty(property) {
  if (/(^|-)color$/.test(property) || property === 'background' || property === 'fill' || property === 'stroke') return 'color';
  if (property.endsWith('radius')) return 'radius';
  if (property === 'box-shadow') return 'shadow';
  if (/(^|-)width$/.test(property) && property.includes('border') || property.startsWith('outline-width')) return 'width';
  if (/^(border|outline)(-[a-z]+)?-style$/.test(property)) return 'style';
  if (property === 'outline-offset') return 'outline-offset';
  if (TYPE_KINDS.includes(property)) return property;
  if (property === 'opacity') return 'opacity';
  if (property === 'z-index') return 'z-index';
  if (/duration$/.test(property)) return 'duration';
  if (/timing-function$/.test(property)) return 'easing';
  if (property === 'transition') return 'transition';
  if (property === 'backdrop-filter') return 'backdrop-blur';
  if (property === 'translate') return 'translate';
  if (property === 'scale') return 'scale';
  if (property === 'background-image') return 'gradient';
  if (/^(padding|margin|gap|inset|top|right|bottom|left)|^(row|column)-gap$/.test(property)) return 'length';
  if (/^(min-|max-)?(width|height|inline-size|block-size)$/.test(property)) return 'length';
  return null;
}

/* ---------------------------------------------------------------- summary */

/** One row per tier, with counts for THIS design system. */
export function tierSummary(context) {
  const primitives = primitiveTiers(context.project);
  const semantics = semanticTiers(context.project);
  const recipes = recipeTiers(context.project);
  const hooks = componentTokenSummary(context.registry);
  return [
    {
      tier: 1,
      label: 'Primitive',
      root: 'primitive.*',
      prefix: '--al-primitive-*',
      count: primitives.reduce((n, f) => n + f.count, 0),
      rule: 'Emitted, never read. Raw values in complete ramps; semantic tokens alias them.',
    },
    {
      tier: 2,
      label: 'Semantic',
      root: 'semantic.*',
      prefix: '--al-semantic-*',
      count: semantics.reduce((n, f) => n + f.count, 0),
      rule: 'The public variable API. Roles, not values; `@` is the unnamed default and is dropped from the CSS name.',
    },
    {
      tier: 3,
      label: 'Recipe',
      root: 'recipe.*',
      prefix: '--al-recipe-*',
      count: recipes.reduce((n, r) => n + r.slotCount, 0),
      rule: 'Assign, never read, never declared. Role sets several components wear, through generated SCSS mixins.',
    },
    {
      tier: 4,
      label: 'Component',
      root: 'generated',
      prefix: '--al-component-*',
      count: hooks.total,
      rule: 'Generated, never authored. One component’s escape hatch; unset, it renders the authored value.',
    },
  ];
}
