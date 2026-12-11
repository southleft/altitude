/**
 * The brand model, stated once: how a brand file is shaped and how it splits
 * into what applies in every colour scheme and what applies per scheme. Ported
 * from Mortar's `src/tokens/scripts/theme-model.js` (its theme files are
 * Altitude's brand files).
 *
 * A brand is ONE file, `tier-01-primitive/theme/theme.<brand>.json`, a Mortar
 * theme (one override file per theme, one mode per theme in the Figma
 * collection; paths in styles/tokens/scripts/model-layout.mjs):
 *
 *   primitive.*                              restated ramps (the brand's values)
 *   semantic.*                               overlays that apply in every scheme
 *   semantic.color-scheme.<scheme>.*         overlays for one colour scheme,
 *                                            canonical path `semantic.*`
 *
 * The token build, the resolver, the tier validator and the MCP all read a
 * brand file through `brandParts()`, so they cannot disagree about it.
 *
 * Pure: no file system.
 */

import { themeOfFile, DEFAULT_THEME } from './model-layout.mjs';

/** The group a brand file nests its per-scheme overlays under, beneath a tier root. */
export const SCHEME_GROUP = 'color-scheme';

/** The scheme a brand-file path is scoped to (`<tier>.color-scheme.<scheme>.…`), or null. */
export const overlayScheme = (path) => (path.length > 3 && path[1] === SCHEME_GROUP ? path[2] : null);

/** The path a brand-file path re-binds: the scheme scoping folded away, any other path unchanged. */
export const canonicalPath = (path) => (overlayScheme(path) ? [path[0], ...path.slice(3)] : path);

/** The brand a token file belongs to (`…/theme/theme.<brand>.json`), or null; the default theme is the foundation, not a brand. */
export const brandOfFile = (file) => {
  const id = themeOfFile(file);
  return id && id !== DEFAULT_THEME ? id : null;
};

function walk(node, path, inherited, visit) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return;
  const type = node.$type ?? inherited;
  if ('$value' in node) return visit(path, type && !node.$type ? { ...node, $type: type } : node);
  for (const [key, value] of Object.entries(node)) if (!key.startsWith('$')) walk(value, [...path, key], type, visit);
}

/**
 * A brand file's tokens, in document order:
 *   flat      `[{ path, token }]` for everything that applies in every scheme
 *   overlays  `{ [scheme]: [{ path, token }] }`, `path` canonical (`semantic.*`)
 */
export function brandParts(json) {
  const flat = [];
  const overlays = {};
  walk(json, [], undefined, (path, token) => {
    const scheme = overlayScheme(path);
    if (scheme) (overlays[scheme] ??= []).push({ path: canonicalPath(path), token });
    else flat.push({ path, token });
  });
  return { flat, overlays };
}

/** A token tree from `[{ path, token }]`. */
export function toTree(entries) {
  const root = {};
  for (const { path, token } of entries) {
    let at = root;
    for (const seg of path.slice(0, -1)) at = at[seg] ??= {};
    at[path.at(-1)] = token;
  }
  return root;
}
