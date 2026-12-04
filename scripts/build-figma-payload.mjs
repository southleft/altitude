#!/usr/bin/env node
/**
 * build-figma-payload.mjs — generate the Altitude → Figma variable payload.
 *
 * Usage:
 *   node scripts/build-figma-payload.mjs [--out .altitude/figma-sync/altitude-figma-payload.json]
 *
 * Reads the hand-authored DTCG source of truth
 * (libs/al-web-components/styles/tokens-dtcg) and emits a Figma-ready payload: three orthogonal collections, values already
 * converted to the four types Figma variables actually support.
 *
 * Scope (decided 2026-08-20): **Altitude raw tokens only**. No Brand collection,
 * no Southleft. tier-2/brand/** is skipped wholesale — the altitude brand layer is
 * byte-identical to tier-2/theme/**, which is why no tokens-brand-altitude*.scss
 * partial is ever emitted.
 *
 * Collections this payload EMITS (the 2026-08-30 layout):
 *   Tier 1 | Primitive   Default      tier-1/*            hidden from publishing
 *   Tier 2 | Semantic    Default      tier-2/* (non-colour)
 *   Tier 2 | Theme       Light, Dark  tier-2/theme/{light,dark}/colors + focus-ring
 *   Tier 3 | Component   Light, Dark  tier-3 header/body background
 *
 * THE LIVE FILE NO LONGER HAS THIS SHAPE (read 2026-11-29, 408 variables):
 *   Tier 1 | Primitive   Default      tier-1 primitives AND the tier-2 theme/space,
 *                                     theme/layout, theme/border, theme/icon,
 *                                     theme/opacity, theme/size semantics (133)
 *   Tier 1 | Colors      Default      every color/* primitive (126)
 *   Tier 2 | Theme       Dark, Light  theme/color/* incl. tier-3 header/body/focus-ring,
 *                                     and theme/animation/* (149)
 *   Nothing is hidden from publishing. There is no "Tier 2 | Semantic" or
 *   "Tier 3 | Component" collection.
 * So DO NOT import this payload into the live file: Figma matches collections
 * by NAME, and the two names above that do not exist would be CREATED beside
 * the real ones (duplicate variables, orphaned bindings — see the assembly
 * comment below). To change the live file use
 * scripts/figma-parity/build-variable-sync-plan.mjs, which places every
 * variable by the live layout and applies codeSyntax/scopes/descriptions
 * idempotently. This payload remains the token-VALUE source for
 * scripts/figma-atoms/build-spec.mjs; the value conversion itself lives in
 * scripts/lib/figma-token-values.mjs, shared with the sync plan.
 *
 * Not variables — emitted to `styles` instead of `collections`:
 *   - `typography` composites  → Figma text styles
 *   - `boxShadow`              → Figma effect styles
 *   Figma variables are only COLOR | FLOAT | STRING | BOOLEAN.
 *
 * Not synced at all — see `excluded`:
 *   - animation.duration.* / animation.timing.*  (no Figma variable type exists)
 *   - z-index, breakpoints, icons                (FIGMA-SYNC.md rule 3, code-only)
 */
import { EOL } from 'node:os';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTokenLeaf, normalizeLeaf } from './lib/dtcg-token.mjs';
import { figmaTokenDescription } from './lib/figma-token-description.mjs';
// The value conversion (types, units, opacity %, first font family, motion
// override) is shared with the variable sync plan and the drift adapter.
import { STYLE_TYPES, figmaResolvedTypeFor, figmaVariableValue, isUnder } from './lib/figma-token-values.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TOKENS = join(ROOT, 'libs/al-web-components/styles/tokens-dtcg');

/** Code-only prefixes (FIGMA-SYNC.md rule 3) — never reach Figma. */
const CODE_ONLY_PREFIXES = ['z-index', 'breakpoint', 'icon', 'theme.icon'];
/**
 * No Figma variable type exists for these.
 *
 * EMPTY SINCE 2026-09-05. It used to hold the four `animation.*` groups, on the
 * reasoning that Figma variables are only COLOR | FLOAT | STRING | BOOLEAN and
 * none of those IS a duration or an easing curve. That is still true of the
 * types, but it does not follow that the VALUES cannot be carried: a duration
 * survives as a FLOAT of milliseconds, an easing curve as its STRING. See
 * `MOTION_AS`. Kept as a mechanism rather than deleted — the next token group
 * Figma genuinely cannot hold belongs here.
 */
const NO_FIGMA_TYPE = [];
/**
 * Percentage-valued tokens whose meaning does NOT survive as a bare Figma FLOAT.
 * `border.radius.round: 50%` is a pill; importing it as the number 50 would give
 * designers a 50px radius that silently disagrees with the code. Excluded rather
 * than imported wrong.
 */
const WRONG_AS_FLOAT = ['border.radius.round'];

// MOTION_AS (durations -> FLOAT ms, easing -> STRING) and FIGMA_TYPE (authored
// cssType -> Figma resolvedType) moved to scripts/lib/figma-token-values.mjs
// with their full rationale; `figmaResolvedTypeFor()` applies both.

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const isExcluded = isUnder;

/** Flatten the DTCG tree to `{ 'a.b.c': {value, type} }` (type = authored cssType). */
function flatten(node, prefix = '', out = {}) {
  for (const [key, val] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (isTokenLeaf(val)) out[path] = normalizeLeaf(val);
    else if (val && typeof val === 'object') flatten(val, path, out);
  }
  return out;
}

/** Build one single-mode collection from a list of token files. */
/**
 * A source file this builder enumerates but cannot find is a HARD FAILURE, not
 * a warning.
 *
 * It used to `report.warnings.push(...)` and `continue`, which is how this
 * script spent the window after 307106f0 (base/space/icon/layout primitives
 * folded into the theme layer) enumerating FOUR deleted files — tier-1/base,
 * tier-1/icons, tier-1/layout, tier-1/spacing — and pushing a payload that was
 * quietly missing everything they used to carry. The run exited 0 the whole
 * time. An enumerated path that does not exist means the list is wrong; the
 * only safe outcome is to stop and name it.
 */
function buildFlatCollection(name, files, hideFromPublishing, report) {
  const tokens = {};
  const missing = [];
  for (const file of files) {
    const full = join(TOKENS, file);
    if (!existsSync(full)) {
      missing.push(`${file}  (looked in ${full})`);
      continue;
    }
    Object.assign(tokens, flatten(readJson(full)));
  }
  if (missing.length) {
    const bullets = missing.map((m) => `  - ${m}`).join(EOL);
    throw new Error(
      `[build-figma-payload] collection "${name}" enumerates ${missing.length} token ` +
        `source file(s) that do not exist. Fix the source list in main(); do NOT ` +
        `push a payload built from a partial tree.${EOL}${bullets}`
    );
  }
  void report;
  return { name, modes: ['Default'], hideFromPublishing, variables: { Default: tokens } };
}

/** Partition raw tokens into variables / styles / excluded, converting values. */
function partition(rawByMode, report) {
  const variables = {};
  for (const [mode, tokens] of Object.entries(rawByMode)) {
    variables[mode] = {};
    for (const [path, def] of Object.entries(tokens)) {
      if (isExcluded(path, CODE_ONLY_PREFIXES)) {
        report.excluded.codeOnly.add(path);
        continue;
      }
      if (isExcluded(path, NO_FIGMA_TYPE)) {
        report.excluded.noFigmaType.add(path);
        continue;
      }
      if (isExcluded(path, WRONG_AS_FLOAT)) {
        report.excluded.wrongAsFloat.add(`${path} (${def.value})`);
        continue;
      }
      if (STYLE_TYPES.has(def.type)) {
        (def.type === 'typography' ? report.styles.text : report.styles.effect)[path] = def;
        continue;
      }
      // MOTION OVERRIDE (easing -> STRING, duration -> FLOAT ms), the
      // opacity-is-a-percentage rule and the one-font-family rule all live in
      // scripts/lib/figma-token-values.mjs, with the incidents that made each.
      const figmaType = figmaResolvedTypeFor(path, def.type);
      if (!figmaType) {
        report.warnings.push(`${path}: unmapped cssType '${def.type}' — skipped`);
        report.excluded.unmappedType.add(`${path} (${def.type})`);
        continue;
      }
      const value = figmaVariableValue(path, def, figmaType, report.warnings);
      if (value === null) continue;

      variables[mode][path.replace(/\./g, '/')] = { value, resolvedType: figmaType, description: figmaTokenDescription(path, def) };
    }
  }
  return variables;
}

function main() {
  // RETIRED for the v3 token tree (2026-12-03, epic #112): this script reads
  // the v2 tier-1 / tier-2 / tier-3 files, which the four-tier restructure
  // moved (.altitude/TOKEN-ARCHITECTURE.md). The code -> Figma variable sync
  // is `pnpm run parity:tokens-plan` (scripts/figma-parity/build-variable-sync-plan.mjs),
  // which reads the v3 tree and renames live variables in place.
  if (!existsSync(join(TOKENS, 'tier-3'))) {
    console.error(
      '[figma-payload] retired: the v2 token layout this reads is gone (v3 token architecture, #112).\n' +
        '  Use: pnpm run parity:tokens-plan   (plan + apply snippets in .altitude/token-sync/out/)'
    );
    process.exit(2);
  }
  const outArg = process.argv.indexOf('--out');
  const outPath = resolve(
    ROOT,
    outArg > -1 ? process.argv[outArg + 1] : '.altitude/figma-sync/altitude-figma-payload.json'
  );

  const report = {
    warnings: [],
    styles: { text: {}, effect: {} },
    excluded: {
      codeOnly: new Set(), noFigmaType: new Set(),
      unmappedType: new Set(), wrongAsFloat: new Set(),
    },
  };

  /**
   * SOURCE LISTS — kept in step with `styles/tokens-dtcg/` by hand, and
   * enforced by `buildFlatCollection`, which now THROWS on a path it cannot
   * find rather than warning and continuing.
   *
   * 307106f0 folded the base/space/icon/layout primitives into the theme layer
   * and deleted `tier-1/{base,icons,layout,spacing}.json`. This list still
   * named all four for a week; the script skipped them silently and exited 0.
   */
  const tier1 = [
    'animations', 'borders', 'breakpoints', 'colors',
    'opacity', 'shadows', 'typography', 'z-index',
  ].map((f) => `tier-1/${f}.json`);

  const tier2 = [
    'animations', 'borders', 'icons', 'layout',
    'opacity', 'shadows', 'spacing', 'typography',
  ].map((f) => `tier-2/${f}.json`);

  /**
   * COLLECTION NAMES AND PLACEMENT MIRROR THE LIVE FILE — they are not free
   * choices. Figma matches a collection by NAME on import: a payload naming its
   * collections "Primitives"/"Semantic"/"Theme" does not update
   * "Tier 1 | Primitive"/"Tier 2 | Semantic"/"Tier 2 | Theme", it CREATES THREE
   * NEW COLLECTIONS beside them, duplicating ~360 variables and orphaning every
   * binding in the file. Measured against the live file 2026-08-30 (dump via
   * bridge-io -> .altitude/figma-sync/figma-live-vars.json) before the first push.
   *
   * Two collections in the file are deliberately NOT emitted here and must be
   * left alone: `Tier 2 | Brand` (4 modes) is out of scope per the header, and
   * anything else a designer added is not ours to overwrite.
   *
   * The tier-3 SPLIT is also the live file's shape, not the token tree's:
   * `theme/color/{header,body}/background` live in `Tier 3 | Component`, while
   * `theme/color/focus-ring` — authored in the same tier-3 files — lives in
   * `Tier 2 | Theme`. Following the code's tiering instead would move
   * focus-ring between collections and break every node already bound to it.
   */
  // DOT paths, not slash: `flatten()` emits `a.b.c` and `partition()` is what
  // converts to Figma's `a/b/c` later. Matching on the slash form here selects
  // nothing and silently leaves Tier 3 | Component empty.
  const TIER3_COMPONENT = new Set(['theme.color.header.background', 'theme.color.body.background']);
  const pick = (obj, want) => Object.fromEntries(Object.entries(obj).filter(([k]) => TIER3_COMPONENT.has(k) === want));

  const themeLight = {
    ...flatten(readJson(join(TOKENS, 'tier-2/theme/light/colors.json'))),
    ...flatten(readJson(join(TOKENS, 'tier-3/theme/light/colors.json'))),
  };
  const themeDark = {
    ...flatten(readJson(join(TOKENS, 'tier-2/theme/dark/colors.json'))),
    ...flatten(readJson(join(TOKENS, 'tier-3/theme/dark/colors.json'))),
  };

  const raw = [
    buildFlatCollection('Tier 1 | Primitive', tier1, true, report),
    buildFlatCollection('Tier 2 | Semantic', tier2, false, report),
    {
      name: 'Tier 2 | Theme',
      modes: ['Light', 'Dark'],
      hideFromPublishing: false,
      variables: { Light: pick(themeLight, false), Dark: pick(themeDark, false) },
    },
    {
      name: 'Tier 3 | Component',
      modes: ['Light', 'Dark'],
      hideFromPublishing: false,
      variables: { Light: pick(themeLight, true), Dark: pick(themeDark, true) },
    },
  ];

  const collections = raw.map((c) => ({
    name: c.name,
    modes: c.modes,
    hideFromPublishing: c.hideFromPublishing,
    variables: partition(c.variables, report),
  }));

  // An alias whose target was excluded would import as a dangling reference.
  // Prune dependents transitively rather than shipping a broken variable.
  const defined = new Set(
    collections.flatMap((c) => c.modes.flatMap((m) => Object.keys(c.variables[m])))
  );
  const dangling = [];
  for (let changed = true; changed; ) {
    changed = false;
    for (const c of collections) {
      for (const m of c.modes) {
        for (const [name, def] of Object.entries(c.variables[m])) {
          if (typeof def.value !== 'string' || !def.value.startsWith('{')) continue;
          const target = def.value.slice(1, -1).replace(/\./g, '/');
          if (defined.has(target)) continue;
          dangling.push({ collection: c.name, mode: m, variable: name, missingTarget: target });
          delete c.variables[m][name];
          defined.delete(name);
          changed = true;
        }
      }
    }
  }

  // Figma requires a value in EVERY mode. Report asymmetry rather than papering
  // over it — a token present in one mode only cannot be imported honestly.
  const asymmetry = [];
  for (const c of collections) {
    if (c.modes.length < 2) continue;
    const union = new Set(c.modes.flatMap((m) => Object.keys(c.variables[m])));
    for (const name of union) {
      const missing = c.modes.filter((m) => !(name in c.variables[m]));
      if (missing.length) asymmetry.push({ collection: c.name, variable: name, missingModes: missing });
    }
  }

  const payload = {
    generatedFrom: 'libs/al-web-components/styles/tokens-dtcg',
    scope: 'altitude-only (no Brand collection, no Southleft)',
    collections,
    styles: {
      text: report.styles.text,
      effect: report.styles.effect,
      note: 'Figma variables are COLOR|FLOAT|STRING|BOOLEAN only. These become text/effect styles.',
    },
    excluded: {
      codeOnly_ruleThree: [...report.excluded.codeOnly].sort(),
      noFigmaVariableType: [...report.excluded.noFigmaType].sort(),
      unmappedType: [...report.excluded.unmappedType].sort(),
      wrongAsFloat: [...report.excluded.wrongAsFloat].sort(),
    },
    asymmetry,
    danglingAliases: dangling,
    warnings: report.warnings,
  };

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n');

  for (const c of collections) {
    const counts = c.modes.map((m) => `${m}=${Object.keys(c.variables[m]).length}`).join(' ');
    console.log(`${c.name.padEnd(11)} ${counts}`);
  }
  console.log(`text styles   ${Object.keys(report.styles.text).length}`);
  console.log(`effect styles ${Object.keys(report.styles.effect).length}`);
  console.log(`excluded      ${[...report.excluded.codeOnly].length + [...report.excluded.noFigmaType].length}`);
  if (dangling.length) {
    console.log(`
pruned ${dangling.length} dangling alias(es) — target excluded from Figma:`);
    for (const d of dangling) console.log(`  ${d.collection}/${d.variable} -> ${d.missingTarget}`);
  }
  if (asymmetry.length) {
    console.log(`\nMODE ASYMMETRY (blocks import — Figma needs a value in every mode):`);
    for (const a of asymmetry) console.log(`  ${a.collection}/${a.variable} missing in ${a.missingModes.join(',')}`);
  }
  if (report.warnings.length) {
    console.log(`\nwarnings (${report.warnings.length}):`);
    for (const w of report.warnings) console.log(`  ${w}`);
  }
  console.log(`\nwrote ${outPath}`);
}

main();
