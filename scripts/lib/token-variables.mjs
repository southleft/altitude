/**
 * token-variables.mjs — read the DTCG token tree as the set of FIGMA-SHAPED
 * facts a variable sync needs: one entry per token path, its tier, its
 * per-mode leaves, its authored type, and (for variable-typed tokens) the
 * Figma value each mode becomes.
 *
 * Shared by scripts/figma-parity/build-variable-sync-plan.mjs (what Figma
 * SHOULD hold) and scripts/lib/figma-export-adapter.mjs (what a
 * figma_export_tokens export is compared against), so the two can never
 * disagree about which mode a value belongs to or what unit it is in.
 *
 * Modes. A token authored in tier-{2,3}/theme/{light,dark}/ has a value per
 * mode (`light`, `dark`); every other file is single-valued (`default`).
 * tier-02-semantic/<axis>/** (the <al-theme> density/contrast/motion/shape mode files)
 * restates paths per AXIS mode, which no Figma collection carries yet, so
 * those are indexed separately in `axis` and never mixed into `byPath`.
 * tier-2/brand/<brand>/** is project-scoped override data (Southleft's file,
 * not Altitude's). It is NEVER read here: layering a sparse brand override
 * over a per-mode base value is token-build.mjs's job, and re-deriving
 * it in a second place is how two tools come to disagree. A consumer that
 * needs a brand's values must read the BUILT brand bundle instead.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { legacyLeaf } from '../../libs/al-web-components/cli/lib/token-value.mjs';
import { themeOfFile, schemeOfFile, axisOfFile, DEFAULT_THEME } from '../../libs/al-web-components/styles/tokens/scripts/model-layout.mjs';
import { compatTypography } from '../../libs/al-web-components/styles/tokens/scripts/compat-typography.mjs';
import { join, relative, sep } from 'node:path';

import { authoredType, dtcgType, isTokenLeaf } from './dtcg-token.mjs';
import { STYLE_TYPES, figmaResolvedTypeFor, figmaVariableValue } from './figma-token-values.mjs';

function* jsonFiles(dir) {
  for (const entry of readdirSync(dir).sort()) {
    if (entry.startsWith('$')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) yield* jsonFiles(full);
    else if (entry.endsWith('.json') && entry !== 'package.json') yield full;
  }
}

function flatten(node, prefix, out) {
  for (const [key, val] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (isTokenLeaf(val)) out.push([path, val]);
    else if (val && typeof val === 'object') flatten(val, path, out);
  }
  return out;
}

/** Which tier and code mode a token file contributes, from its path under tokens/. */
export function fileContext(rel) {
  const parts = rel.split('/');
  // v2 `tier-1/`, v3 `tier-01-primitive/` (.altitude/TOKEN-ARCHITECTURE.md).
  const tier = Number(/^tier-0?(\d+)/.exec(parts[0])?.[1]) || null;
  const axis = axisOfFile(rel);
  if (axis) return { kind: 'axis', tier, ...axis };
  const theme = themeOfFile(rel);
  // The default theme is the foundation itself, not a brand.
  if (theme) return theme === DEFAULT_THEME ? { kind: 'base', tier, mode: 'default' } : { kind: 'brand', tier, brand: theme, mode: 'default' };
  const scheme = schemeOfFile(rel);
  if (scheme) return { kind: 'base', tier, mode: scheme };
  return { kind: 'base', tier, mode: 'default' };
}

/**
 * @param {{ tokensDir: string }} opts
 * @returns {{
 *   byPath: Map<string, { path, tier, files: string[], cssType, dtcgType, leaves: Record<string, object> }>,
 *   axis: Map<string, Array<{ axis, mode, file }>>,
 *   brandFiles: string[],
 *   errors: string[],
 * }}
 */
export function loadTokenIndex({ tokensDir }) {
  const byPath = new Map();
  const axis = new Map();
  const brandFiles = [];
  const errors = [];
  for (const file of jsonFiles(tokensDir)) {
    const rel = relative(tokensDir, file).split(sep).join('/');
    const ctx = fileContext(rel);
    if (ctx.kind === 'brand') {
      brandFiles.push(rel);
      continue;
    }
    const tree = JSON.parse(readFileSync(file, 'utf8'));
    addTree(tree, rel, ctx);
  }
  // The v2 typography presets are synthesised from the recipe tier at build
  // time (styles/tokens/scripts/compat-typography.mjs), not authored; the text styles in
  // Figma follow them, so the index reads the same set. Presets are tier 1,
  // their theme.typography aliases tier 2, as when they were files.
  if (existsSync(join(tokensDir, 'tier-03-recipe/typography.json'))) {
    const compat = compatTypography({ dtcgDir: tokensDir });
    addTree({ typography: compat.typography }, 'compat:typography.preset', { kind: 'base', tier: 1, mode: 'default' });
    addTree({ theme: compat.theme }, 'compat:theme.typography', { kind: 'base', tier: 2, mode: 'default' });
  }
  function addTree(tree, rel, ctx) {
    // Leaves are read in the pre-2025.10 form the Figma rules were written for
    // (CSS text, composed colours as alias + COMPOSE_COLOR), through the same
    // shared function the token build uses.
    for (const [path, leaf] of flatten(tree, '', []).map(([p, l]) => [p, legacyLeaf(l)])) {
      if (ctx.kind === 'axis') {
        if (!axis.has(path)) axis.set(path, []);
        axis.get(path).push({ axis: ctx.axis, mode: ctx.mode, file: rel });
        continue;
      }
      let entry = byPath.get(path);
      if (!entry) {
        entry = { path, tier: ctx.tier, files: [], cssType: authoredType(leaf), dtcgType: dtcgType(leaf), leaves: {} };
        byPath.set(path, entry);
      }
      if (entry.leaves[ctx.mode]) {
        errors.push(`${path}: authored twice for mode "${ctx.mode}" (${entry.files.join(', ')} and ${rel})`);
        continue;
      }
      entry.leaves[ctx.mode] = leaf;
      entry.files.push(rel);
      if (authoredType(leaf) !== entry.cssType) {
        errors.push(`${path}: authored type differs across files (${entry.cssType} vs ${authoredType(leaf)} in ${rel})`);
      }
    }
  }
  for (const entry of byPath.values()) {
    const modes = Object.keys(entry.leaves);
    if (modes.includes('default') && modes.length > 1) {
      errors.push(`${entry.path}: authored both single-valued and per-mode (${entry.files.join(', ')})`);
    }
  }
  return { byPath, axis, brandFiles, errors };
}

/** The token is a text/effect STYLE in Figma, not a variable. */
export const isStyleToken = (entry) => STYLE_TYPES.has(entry.cssType);

/**
 * What a variable-typed token becomes in Figma: its resolvedType and the Figma
 * value of each CODE mode (`default`, or `light`/`dark`). Alias values stay as
 * `{dotted.code.path}` references — the caller decides how to name the target.
 *
 * @returns {{ resolvedType: string|null, values: Record<string, unknown>, warnings: string[] }}
 */
export function figmaSpecFor(entry) {
  const warnings = [];
  const resolvedType = figmaResolvedTypeFor(entry.path, entry.cssType);
  const values = {};
  if (!resolvedType) return { resolvedType: null, values, warnings };
  for (const [mode, leaf] of Object.entries(entry.leaves)) {
    const def = { value: leaf.$value, type: entry.cssType };
    const v = figmaVariableValue(entry.path, def, resolvedType, warnings);
    if (v !== null) values[mode] = v;
  }
  return { resolvedType, values, warnings };
}

/** `{a.b.c}` -> `a.b.c`, else null. */
export function aliasTarget(value) {
  return typeof value === 'string' && /^\{[^{}]+\}$/.test(value.trim()) ? value.trim().slice(1, -1) : null;
}

/** The light-mode leaf when a token is per-mode (descriptions are authored identically per mode). */
export function primaryLeaf(entry) {
  return entry.leaves.default ?? entry.leaves.light ?? entry.leaves.dark ?? Object.values(entry.leaves)[0];
}

/**
 * Variable-typed tokens the Altitude file deliberately does NOT carry: never
 * created by the variable sync, and not "missing in Figma" in a drift report.
 * If the file has one anyway it is still described and compared (breakpoints:
 * the file carries them).
 */
export const NOT_CREATED_IN_FIGMA = Object.freeze([
  Object.freeze({ prefix: 'z-index', why: 'code-only (.altitude/FIGMA-SYNC.md rule 3): stacking order has no Figma property' }),
  Object.freeze({ prefix: 'primitive.z-index', why: 'code-only (.altitude/FIGMA-SYNC.md rule 3): stacking order has no Figma property' }),
  Object.freeze({ prefix: 'semantic.z-index', why: 'code-only (.altitude/FIGMA-SYNC.md rule 3): stacking order has no Figma property' }),
  Object.freeze({ prefix: 'recipe', why: 'Tier 3 belongs in the "Tier 3 | Recipe" and "Tier 3 | Appearance" collections (Mortar\'s names; the plan\'s targetLayout) the live file does not have yet, and the apply snippet refuses to create collections; created with the live dry run (#113)' }),
  Object.freeze({ prefix: 'semantic.size.breakpoint', why: 'code-only (FIGMA-SYNC.md rule 3): a viewport width, not a design value; Sass-only in code' }),
  Object.freeze({ prefix: 'primitive.typography.font-family.plex', why: 'kept only so the Southleft brand can keep IBM Plex Sans ("not a face for new work"); not an Altitude face' }),
]);

/** Why a token is never created in Figma, or null. */
export function notCreatedReason(path) {
  const hit = NOT_CREATED_IN_FIGMA.find((r) => path === r.prefix || path.startsWith(r.prefix + '.'));
  return hit ? hit.why : null;
}
