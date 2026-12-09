/**
 * Where each token file lives, stated once. The layout is Mortar's
 * (withmortar/design-system `src/tokens`), so the folders, file names and
 * Figma collections read the same in both trees (lore
 * decision/tokens-mirror-mortar):
 *
 *   tier-01-primitive/*.json                         the foundation
 *   tier-01-primitive/theme/theme.<id>.json          one file per theme
 *   tier-02-semantic/*.json                          roles no axis owns
 *   tier-02-semantic/color-scheme/color-scheme.<scheme>.json
 *   tier-02-semantic/<axis>/<axis>.<mode>.json       one file per axis mode
 *   tier-03-recipe/*.json                            recipe slots
 *   tier-03-recipe/<axis>/<axis>.<mode>.json         a recipe axis (Mortar's appearance):
 *                                                    the default mode is the recipe,
 *                                                    the others restate its slots
 *
 * Every reader takes paths from here rather than spelling them, so the layout
 * can't drift between the build, the resolver, the validators, the MCP and the
 * docs. Paths are relative to the `tokens-dtcg` root unless a root is passed.
 */
import fs from 'node:fs';
import path from 'node:path';

export const TIER_DIRS = {
  primitive: 'tier-01-primitive',
  semantic: 'tier-02-semantic',
  recipe: 'tier-03-recipe',
};

/** The theme whose look is the foundation itself: it restates nothing, so builds treat it as the base. */
export const DEFAULT_THEME = 'default';

export const THEME_DIR = `${TIER_DIRS.primitive}/theme`;
export const SCHEME_DIR = `${TIER_DIRS.semantic}/color-scheme`;

const join = (root, rel) => (root ? path.join(root, rel) : rel);

export const themeFile = (id, root) => join(root, `${THEME_DIR}/theme.${id}.json`);
export const schemeFile = (scheme, root) => join(root, `${SCHEME_DIR}/color-scheme.${scheme}.json`);
export const axisDir = (axis, root) => join(root, `${TIER_DIRS.semantic}/${axis}`);
export const axisFile = (axis, mode, root) => join(root, `${TIER_DIRS.semantic}/${axis}/${axis}.${mode}.json`);

/** The theme a file is (`theme.<id>.json`, with or without its folder), or null. */
export const themeOfFile = (file) => /(?:^|[\\/])theme\.([a-z0-9-]+)\.json$/.exec(file)?.[1] ?? null;

/** The scheme a file is (`color-scheme.<scheme>.json`, with or without its folder), or null. */
export const schemeOfFile = (file) => /(?:^|[\\/])color-scheme\.([a-z0-9-]+)\.json$/.exec(file)?.[1] ?? null;

/**
 * `{ axis, mode, tier }` for an axis mode file, or null: a semantic axis
 * (`tier-02-semantic/<axis>/<axis>.<mode>.json`) or a recipe axis
 * (`tier-03-recipe/<axis>/<axis>.<mode>.json`, Mortar's appearance).
 */
export function axisOfFile(file) {
  const m = /(?:^|[\\/])(tier-02-semantic|tier-03-recipe)[\\/]([a-z0-9-]+)[\\/]([a-z0-9-]+)\.([a-z0-9-]+)\.json$/.exec(file);
  if (!m || m[2] !== m[3] || m[2] === 'color-scheme') return null;
  return { axis: m[2], mode: m[4], tier: m[1] === TIER_DIRS.recipe ? 'recipe' : 'semantic' };
}

const listJson = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);

/** The modes an axis has files for, from its folder. */
export const axisModes = (axis, root) =>
  listJson(axisDir(axis, root))
    .map((f) => axisOfFile(path.join(TIER_DIRS.semantic, axis, f))?.mode)
    .filter(Boolean);

/** Every axis folder under the semantic tier (the colour scheme excluded), as `{ axis: [modes] }`. */
export function axes(root) {
  const dir = join(root, TIER_DIRS.semantic);
  const out = {};
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'color-scheme') continue;
    const modes = axisModes(entry.name, root);
    if (modes.length) out[entry.name] = modes;
  }
  return out;
}

/** The colour schemes that have files. */
export const schemes = (root) => listJson(join(root, SCHEME_DIR)).map(schemeOfFile).filter(Boolean);

/** The theme ids that have files, the default first. */
export const themes = (root) => {
  const ids = listJson(join(root, THEME_DIR)).map(themeOfFile).filter(Boolean);
  return [...ids.filter((id) => id === DEFAULT_THEME), ...ids.filter((id) => id !== DEFAULT_THEME)];
};

export const recipeAxisDir = (axis, root) => join(root, `${TIER_DIRS.recipe}/${axis}`);
export const recipeAxisFile = (axis, mode, root) => join(root, `${TIER_DIRS.recipe}/${axis}/${axis}.${mode}.json`);

/**
 * Every recipe axis folder, as `{ axis: { modes, default } }`. The default is
 * the mode whose file says `$extensions["org.altitude.axis"].default: true`.
 */
export function recipeAxes(root) {
  const dir = join(root, TIER_DIRS.recipe);
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const files = listJson(path.join(dir, entry.name)).filter((f) => axisOfFile(path.join(TIER_DIRS.recipe, entry.name, f))?.axis === entry.name);
    if (!files.length) continue;
    const modes = files.map((f) => axisOfFile(path.join(TIER_DIRS.recipe, entry.name, f)).mode);
    const def = modes.filter((m) => JSON.parse(fs.readFileSync(recipeAxisFile(entry.name, m, root), 'utf8')).$extensions?.['org.altitude.axis']?.default === true);
    if (def.length !== 1) throw new Error(`token-layout: recipe axis "${entry.name}" needs exactly one default mode, found ${def.length}`);
    out[entry.name] = { modes, default: def[0] };
  }
  return out;
}

/**
 * The recipe files, relative to `root` (`tier-03-recipe/<file>.json`): every
 * top-level recipe, then each recipe axis's DEFAULT mode, which is the recipe
 * the mixins are generated from. Every reader of "the recipes" takes this list.
 */
export function recipeFiles(root) {
  const dir = join(root, TIER_DIRS.recipe);
  return [
    ...listJson(dir).map((f) => `${TIER_DIRS.recipe}/${f}`),
    ...Object.entries(recipeAxes(root)).map(([axis, a]) => `${TIER_DIRS.recipe}/${axis}/${axis}.${a.default}.json`),
  ];
}
