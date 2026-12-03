/**
 * figma-export-adapter.mjs — read a REAL figma_export_tokens (figma-console-mcp
 * 2.x, format "dtcg") export into the entries scripts/check-figma-drift.mjs
 * compares, so `pnpm run parity:tokens-drift -- <export.json>` works on it.
 *
 * WHY THE CHECKER COULD NOT READ ONE (2026-11-29)
 *   1. Set keys are SLUGS of the live collection names ("tier-1-primitive",
 *      "tier-1-colors", "tier-2-theme", original name in $extensions). Only
 *      "tier-2-theme" matched a collection alias; the rest fell into one
 *      unscoped bucket.
 *   2. Modes are NOT wrapper keys. The collection's first mode is `$value`
 *      and the others sit in $extensions["figma-console-mcp"].modes (plus
 *      `primaryMode`), so every Dark/Light pair read as one "default" value.
 *   3. The live file's collections do not follow the code's tiers (tier-2
 *      spacing lives in "Tier 1 | Primitive", tier-3 header colours in
 *      "Tier 2 | Theme"), so bucketing by collection name could never line up
 *      with the code side's file-derived buckets.
 *   4. Figma names the tier-1 typography primitives `typography/font-size/14`
 *      for code's `font-size.14`, and alias references are SET-QUALIFIED
 *      (`{tier-1-colors.color.primary.500}`).
 *   5. Figma holds values in Figma units: opacity 40 for 0.4, 100 (ms) for
 *      0.1s, one font family for a CSS stack, `cubic-bezier(…)` strings for
 *      DTCG arrays. Compared raw, every one is false drift — and comparing
 *      Figma→code instead would HIDE a real defect such as a font-family
 *      variable holding a whole stack (Figma resolves a family by exact name).
 *
 * WHAT IT DOES
 *   Each Figma variable is matched to its code token BY PATH
 *   (scripts/lib/figma-variable-names.mjs) and lands in that token's own
 *   context (primitive / semantic / theme / composed, mode default / light /
 *   dark), whatever collection holds it. The code value is converted to what
 *   Figma SHOULD hold (scripts/lib/figma-token-values.mjs, the same conversion
 *   the variable sync plan applies) and compared there. A match is handed to
 *   the checker as the code value itself (so it reads as no drift); a mismatch
 *   is handed over as the Figma value annotated with what code expects, in
 *   Figma units, so it reads as value drift. A Figma variable with no code
 *   token keeps its collection's shape and reads as missing-in-code.
 */
import { normHex } from './color.mjs';
import { figmaNameForPath, pathForFigmaName } from './figma-variable-names.mjs';
import { aliasTarget, figmaSpecFor, isStyleToken, loadTokenIndex } from './token-variables.mjs';

const MCP = 'figma-console-mcp';

/** True for an export written by figma_export_tokens (any of its DTCG layouts). */
export function isFigmaConsoleExport(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (raw.$extensions?.[MCP]) return true;
  return Object.entries(raw).some(([k, v]) => !k.startsWith('$') && v && typeof v === 'object' && v.$extensions?.[MCP]);
}

/** The checker's code-side bucket for a token file (mirrors contextFor() in check-figma-drift.mjs). */
function bucketForFile(rel) {
  const parts = rel.split('/');
  if (/^tier-0?1(-primitive)?$/.test(parts[0])) return 'primitive';
  if (parts[1] === 'color-scheme') return 'theme';
  if (parts[1] === 'theme') return parts[0] === 'tier-3' ? 'composed' : 'theme';
  return 'semantic';
}

/** Flatten one set group into variables: Figma name -> { values by Figma mode, $type }. */
function readSet(setNode, fileMode) {
  const out = [];
  const walk = (node, segs) => {
    for (const [k, child] of Object.entries(node)) {
      if (k.startsWith('$') || !child || typeof child !== 'object') continue;
      if (!('$value' in child)) {
        walk(child, [...segs, k]);
        continue;
      }
      const ext = child.$extensions?.[MCP] ?? {};
      // A leaf the formatter parked under "@" because a group shares its name.
      const path = ext.leafRemap && k === '@' ? segs : [...segs, k];
      const primary = fileMode ?? ext.primaryMode ?? 'Default';
      const values = { [primary]: child.$value, ...(ext.modes ?? {}) };
      // A composed colour (alias + opacity): figma-console-mcp writes the
      // resolved colour as $value and the parts per mode in composedColor.
      for (const [m, c] of Object.entries(ext.composedColor ?? {})) values[m] = { compose: c };
      out.push({ name: path.join('/'), type: child.$type, values });
    }
  };
  walk(setNode, []);
  return out;
}

const isRef = (v) => typeof v === 'string' && /^\{[^{}]+\}$/.test(v.trim());

/** A Figma-side value in the plan's vocabulary: aliases become `{a: <Figma name>}`. */
function figmaSide(value, setSlugs) {
  if (value && typeof value === 'object' && 'compose' in value) {
    return { compose: { color: figmaSide(value.compose.color, setSlugs), opacity: figmaSide(value.compose.opacity, setSlugs) } };
  }
  if (!isRef(value)) return value;
  const parts = value.trim().slice(1, -1).split('.');
  return { alias: (setSlugs.has(parts[0]) ? parts.slice(1) : parts).join('/') };
}

function sameInFigmaUnits(expected, actual) {
  if (expected && typeof expected === 'object' && 'compose' in expected) {
    const a = actual && typeof actual === 'object' ? actual.compose : null;
    return !!a && sameInFigmaUnits(expected.compose.color, a.color) && sameInFigmaUnits(expected.compose.opacity, a.opacity);
  }
  if (actual && typeof actual === 'object' && 'compose' in actual) return false;
  if (expected && typeof expected === 'object') return !!actual && typeof actual === 'object' && actual.alias === expected.alias;
  if (actual && typeof actual === 'object') return false;
  if (typeof expected === 'number') {
    const n = typeof actual === 'number' ? actual : Number(actual);
    return Number.isFinite(n) && Math.abs(n - expected) <= 1e-3 * Math.max(1, Math.abs(expected));
  }
  if (typeof expected === 'string' && /^#[0-9a-f]{3,8}$/i.test(expected) && typeof actual === 'string' && actual.startsWith('#')) {
    return normHex(expected) === normHex(actual);
  }
  return String(actual) === String(expected);
}

const show = (v) => {
  if (v && typeof v === 'object' && 'compose' in v) return `compose(${show(v.compose.color)},${show(v.compose.opacity)})`;
  return v && typeof v === 'object' && 'alias' in v ? `{${v.alias}}` : typeof v === 'string' ? v : JSON.stringify(v);
};

/**
 * Turn a figma-console export into check-figma-drift entries.
 *
 * @param {object} raw the parsed export
 * @param {{ tokensDir: string }} opts
 * @returns {{ entries: Array<{path, value, type, collection, mode, brand}>, notes: string[] }}
 */
export function adaptFigmaConsoleExport(raw, { tokensDir }) {
  const notes = [];
  const { byPath } = loadTokenIndex({ tokensDir });
  const knownPaths = new Set(byPath.keys());
  const fileMode = raw.$extensions?.[MCP]?.fileMode;
  const setSlugs = new Set(Object.keys(raw).filter((k) => !k.startsWith('$')));
  const entries = [];

  for (const [setKey, setNode] of Object.entries(raw)) {
    if (setKey.startsWith('$') || !setNode || typeof setNode !== 'object') continue;
    const setName = setNode.$extensions?.[MCP]?.originalName ?? setKey;
    for (const fv of readSet(setNode, fileMode)) {
      const figmaModes = Object.keys(fv.values);
      const path = pathForFigmaName(fv.name, knownPaths);
      const entry = byPath.get(path);
      const spec = entry && !isStyleToken(entry) ? figmaSpecFor(entry) : null;

      if (!spec?.resolvedType) {
        // Figma-only: keep the collection's own shape so it reads as missing-in-code.
        const multi = figmaModes.length > 1;
        for (const m of figmaModes) {
          entries.push({ path, value: fv.values[m], type: fv.type, collection: multi ? 'theme' : 'primitive', mode: multi ? m.toLowerCase() : 'default', brand: null, figmaSet: setName });
        }
        continue;
      }

      const bucket = bucketForFile(entry.files[0]);
      const actualFor = (codeMode) => {
        if (codeMode === 'default' || figmaModes.length === 1) return figmaModes.map((m) => [m, fv.values[m]]);
        const hit = figmaModes.find((m) => m.toLowerCase() === codeMode);
        return hit ? [[hit, fv.values[hit]]] : [];
      };
      for (const [codeMode, leaf] of Object.entries(entry.leaves)) {
        const codeValue = leaf.$value;
        const want = spec.values[codeMode];
        if (want === undefined) continue; // not carried to Figma (warned by the plan)
        const target = aliasTarget(want);
        let expected = target ? { alias: figmaNameForPath(target) } : want;
        // COMPOSE_COLOR: Figma holds the alias plus an opacity (the plan's value).
        const expression = leaf.$extensions?.['com.figma.expression'];
        if (target && expression?.function === 'COMPOSE_COLOR') {
          const alphaRef = aliasTarget(expression.alphaReference);
          expected = { compose: { color: expected, opacity: alphaRef ? { alias: figmaNameForPath(alphaRef) } : expression.alpha } };
        }
        const actual = actualFor(codeMode);
        if (!actual.length) {
          notes.push(`${fv.name}: code has a ${codeMode} value but the Figma variable has no ${codeMode} mode (${figmaModes.join(', ')})`);
          continue;
        }
        const wrong = actual.filter(([, v]) => !sameInFigmaUnits(expected, figmaSide(v, setSlugs)));
        const base = { path, type: entry.dtcgType, collection: bucket, mode: codeMode, brand: null, figmaSet: setName };
        if (!wrong.length) {
          entries.push({ ...base, value: codeValue });
        } else {
          const got = wrong.map(([m, v]) => (actual.length > 1 ? `${m}=${show(figmaSide(v, setSlugs))}` : show(figmaSide(v, setSlugs)))).join(' ');
          entries.push({ ...base, value: `${got} [Figma units; code expects ${show(expected)}]` });
        }
      }
    }
  }
  return { entries, notes };
}

/**
 * Code entries a VARIABLES export can never contain: composite typography and
 * shadows are Figma text/effect STYLES. Without this filter every one of them
 * reads as missing-in-figma on every run.
 */
export const isStyleTypedCodeEntry = (e) => ['typography', 'shadow', 'boxShadow'].includes(e.type);
