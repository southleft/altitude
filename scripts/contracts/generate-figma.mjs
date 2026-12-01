#!/usr/bin/env node
/**
 * generate-figma.mjs — build a Figma component set FROM A CONTRACT (T12, spec
 * 2026-08-25-contract-backed-figma-parity-and-generation; modularized by spec
 * 2026-08-26-modularize-generate-figma-mjs-into-per-component-contract-driven-generator).
 *
 * THIS FILE IS THE THIN CLI/ORCHESTRATOR ONLY — argv, contract + per-component
 * config loading, the decoy guard, the shim transport, and the call sequence.
 * The generator itself lives in scripts/contracts/figma/:
 *
 *   conventions.mjs       LIBRARY-WIDE conventions (State axis order, canonical
 *                         boolean-axis order, theme collection, site background,
 *                         Phosphor resolution rules incl. the T29 WRONG-LIBRARY
 *                         INCIDENT record, DS Icon wrapper name, focus ring).
 *   component-config.mjs  PER-COMPONENT generation judgment calls, loaded from
 *                         libs/al-web-components/components/<name>/figma.gen.json
 *                         (OPTIONAL — defaults documented there; al-button ships
 *                         the worked exemplar) and merged over defaults.
 *   derive-ops.mjs        The PARITY CORE: pure contract -> deterministic ops
 *                         artifact (buildOps + conditional-binding resolution).
 *                         deterministic documentation-table plan (T31/T32).
 *   doc-header-style.mjs PURE PRESENTATION constants for the doc header above
 *                       the set. Never a parity fact.
 *   plugin-snippets.mjs   The ONE copy of the plugin-side guard/variable/text-
 *                         style/cell-frame helpers both code emitters compose.
 *   build-set-code.mjs    Emits the lean-set figma_execute code (T12–T30).
 *
 * Pipeline: contract JSON (.altitude/contracts/<project>/<tag>.contract.json)
 *   + per-component config (figma.gen.json, optional)
 *   -> deterministic OPS artifact (derive-ops.mjs)
 *   -> executed over scripts/figma-atoms/mcp-shim.mjs into a SCRATCH page.
 *
 * SAFETY (hard constraint, not a default): every mutating operation targets
 * ONLY the scratch page named by --page (default "Contract Pilot"). The page
 * is created if absent, or REUSED with only its own children cleared if it
 * already exists from a prior run — never deleted, never rebuilt from
 * scratch as a new page object, and no other page is ever read-write
 * touched. A decoy-file guard (matching scripts/contracts/extract-canvas.mjs)
 * runs before anything else.
 *
 * Usage:
 *   node scripts/contracts/generate-figma.mjs --component al-button
 *   node scripts/contracts/generate-figma.mjs --component al-button --project southleft
 *   node scripts/contracts/generate-figma.mjs --component al-button --page "Contract Pilot"
 *   node scripts/contracts/generate-figma.mjs --component al-button --ops-only     # write the ops artifact only, never touch Figma
 *   node scripts/contracts/generate-figma.mjs --component al-button --check-determinism  # same contract+config, derive ops TWICE in memory, byte-compare; exit 1 on mismatch
 *
 * Ops artifact: .altitude/figma-sync/<project's figma-sync dir>/generated-ops/
 * <tag>.ops.json — gitignored (same zone as every other figma-sync artifact,
 * see .gitignore:110-125), because it is a build INPUT derived entirely from
 * the tracked contract, not durable state. Deterministic: stable key order
 * (fixed by construction, not sorted-then-hoped), no timestamps — the same
 * contract + config produces byte-identical bytes every run
 * (`--check-determinism` proves this without touching disk).
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { scope, projectArg } from '../figma-atoms/project-scope.mjs';
import { loadComponentConfig, componentPageSection } from './figma/component-config.mjs';
import { buildOps } from './figma/derive-ops.mjs';
import { buildPluginCode, looseVariantCleanupCode } from './figma/build-set-code.mjs';
import { loadMeasuredIndex, measuredBoxFor } from './figma/measured-boxes.mjs';
import { classifyAxes } from './figma/derive-ops.mjs';
import { argOf } from '../lib/argv.mjs';
// NOT from ./extract-canvas.mjs — that module is a CLI that runs `await main()`
// at top level; the shared lib is the import-safe home for all three.
import { call as shimCall, parsePayload, shimPortFromArgv, checkDecoyGuard } from '../lib/figma-shim.mjs';
import { contractFilePath } from '../../libs/altitude-mcp/src/lib/parity.mjs';

// Re-exported so existing importers (tests, capture harnesses) keep working —
// the implementations live in scripts/contracts/figma/.
export { buildOps } from './figma/derive-ops.mjs';
export { buildPluginCode } from './figma/build-set-code.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');

// ── argv ────────────────────────────────────────────────────────────────

const COMPONENT = argOf('--component') || 'al-button';
const PAGE_NAME = argOf('--page') || 'Contract Pilot';
// `--port` is the canonical flag repo-wide; `--shim` stays as this script's
// historical alias (both handled by shimPortFromArgv).
const SHIM_PORT = shimPortFromArgv();
const OPS_ONLY = process.argv.includes('--ops-only');
const CHECK_DETERMINISM = process.argv.includes('--check-determinism');
// RETIRED 2026-08-29 (owner direction). The prop sheet — a variant
// break-out grid with dashed separators — is gone; a component page is now
// ONE frame: the doc header above the real COMPONENT_SET. Variants get
// expanded by hand with the Propstar plugin when a page wants them. The flag
// is refused LOUDLY rather than ignored, so an old command line or script
// fails visibly instead of silently generating something different from what
// it asked for.
if (process.argv.includes('--sheet')) {
  console.error('[generate-figma] --sheet is retired. The doc header is now generated above the set by the ordinary run; the variant break-out grid is not generated at all — expand variants with Propstar. Re-run without --sheet.');
  process.exit(2);
}
// A LIVE run writes a component set into the Figma file, so it must NAME its
// target: an allowlist-shaped guard, not a default. On 2026-11-29 a run that
// meant to stay offline fell through both defaults (al-button, page "Contract
// Pilot") and left a duplicate "Button" set in the library, which breaks every
// by-name set lookup (repair trap 10) and shows AI readers two Buttons.
// Offline modes (--ops-only, --check-determinism) still default to al-button.
if (!OPS_ONLY && !CHECK_DETERMINISM && (!argOf('--component') || !argOf('--page'))) {
  console.error('[generate-figma] refusing a LIVE run without an explicit --component <tag> AND --page "<page name>". '
    + 'Use --ops-only or --check-determinism to stay offline.');
  process.exit(2);
}

function serialize(ops) {
  return `${JSON.stringify(ops, null, 2)}\n`;
}

// ── decoy guard + shim transport — shared copies in scripts/lib/figma-shim.mjs;
//    this wrapper keeps the CLI's exit-1-on-unreachable behavior and the local
//    call(port, name, args) signature ──

async function call(port, name, args) {
  try {
    return await shimCall(name, args, { port });
  } catch (e) {
    if (e?.code === 'ERR_SHIM_UNREACHABLE') {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }
}

// ── main ────────────────────────────────────────────────────────────────

function loadContract(projectId, tag) {
  // One path rule for contract files: parity.mjs's contractFilePath().
  const path = contractFilePath(projectId, tag);
  return { path, contract: JSON.parse(readFileSync(path, 'utf8')) };
}

/**
 * Spec 2026-08-26-contract-coverage…: component tag -> that component's Figma
 * set NAME, read from every tracked contract's own
 * `bindings.figma.componentSetName` (the REAL set's name when the parity
 * manifest maps one; derive-ops falls back to the tag's Title Case name — the
 * same name a generated set carries — for tags absent here). Used to resolve
 * nested-component INSTANCES by name at generation time; deterministic
 * (reads only tracked, committed contracts).
 */
function loadNestedSetNames(projectId) {
  const dir = dirname(contractFilePath(projectId, '_'));
  const map = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.contract.json')).sort()) {
    try {
      const c = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      if (c.id && c.bindings?.figma?.componentSetName) map[c.id] = c.bindings.figma.componentSetName;
    } catch { /* an unreadable sibling contract must not block this component's build */ }
  }
  return map;
}

function writeOps(SC, tag, ops) {
  const dir = join(SC.dirs.sync, 'generated-ops');
  mkdirSync(dir, { recursive: true });
  const outPath = join(dir, `${tag}.ops.json`);
  writeFileSync(outPath, serialize(ops), 'utf8');
  return outPath;
}

async function main() {
  const SC = scope(projectArg());
  const { contract } = loadContract(SC.id, COMPONENT);
  // Config roots: the brand layer (when this project declares one) shadows
  // the base library — the contract for a superseded/brand-only tag describes
  // the BRAND implementation, so its figma.gen.json lives with that code.
  const configRoots = [
    ...(SC.brandLibrary?.root ? [SC.brandLibrary.root] : []),
    'libs/al-web-components',
  ];
  const { config, path: configPath, fileExists: configFileExists } = loadComponentConfig(REPO_ROOT, COMPONENT, configRoots);
  if (configFileExists) console.log(`[generate-figma] per-component config: ${configPath}`);
  const nestedSetNames = loadNestedSetNames(SC.id);

  if (CHECK_DETERMINISM) {
    // T15's TODO(T12): same contract+config inputs -> byte-identical ops
    // output, independent of Figma/disk — mirrors emit-contracts.mjs's
    // --check-determinism exactly, one level down the pipeline.
    const first = serialize(buildOps(contract, { projectId: SC.id, pageName: PAGE_NAME, config, nestedSetNames }));
    const second = serialize(buildOps(contract, { projectId: SC.id, pageName: PAGE_NAME, config, nestedSetNames }));
    const ok = first === second;
    console.log(`[generate-figma] --check-determinism ${SC.id}/${COMPONENT}: ${ok ? 'DETERMINISTIC' : 'NONDETERMINISTIC'}`);
    if (!ok) {
      console.error('[generate-figma] two in-memory ops derivations of the same contract produced different bytes.');
      process.exit(1);
    }
    return;
  }

  const ops = buildOps(contract, { projectId: SC.id, pageName: PAGE_NAME, config, nestedSetNames });

  // Join the MEASURED browser box onto each variant, so the ops artifact
  // carries both halves parity needs: which variants exist (this lane) and
  // how big each should be (the measurement lane). Done HERE rather than in
  // buildOps so that derivation stays pure — --check-determinism compares two
  // in-memory buildOps runs and must not depend on gitignored run output.
  // A variant nothing measured keeps no `expected`, and check-parity reports
  // it as size-unverified rather than passing it.
  {
    const byTag = loadMeasuredIndex(SC.dirs.sync).get(COMPONENT);
    const { enumAxis } = classifyAxes(ops.axes ?? []);
    let matched = 0;
    for (const v of ops.variants ?? []) {
      const box = measuredBoxFor(byTag, ops.anatomyCase, v, enumAxis?.name ?? null, ops.axes ?? []);
      if (box) { v.expected = box; matched++; }
    }
    ops.measuredVariants = matched;
    console.log(`[generate-figma] measured boxes joined: ${matched}/${(ops.variants ?? []).length} variant(s)${matched === 0 ? ' — none matched; check-parity will report size unverified' : ''}`);
  }

  const outPath = writeOps(SC, COMPONENT, ops);
  console.log(`[generate-figma] ${SC.id}/${COMPONENT}: wrote ${ops.variants.length} variant ops -> ${outPath}`);
  // Coverage gaps are named in the ops degradations (derive-ops coverageMisses);
  // say so here too, so a run never reads as complete while it is not.
  const unrepresented = (ops.degradations ?? []).filter((d) => /^unrepresented-(prop|slot):/.test(d)).map((d) => d.split(' ')[0]);
  if (unrepresented.length) console.log(`[generate-figma] coverage: ${unrepresented.length} prop/slot(s) the set does not represent (named in the ops degradations): ${unrepresented.join(', ')}`);

  // DEGENERATE-CONTRACT GUARD. A contract whose measured root box has no
  // width did not measure small — it measured NOTHING, which is what happens
  // to every width:100% / flex:1 component in an unconstrained harness (repair
  // skill trap 12). Generating from one cannot produce anything but a bare
  // frame: on 2026-08-29 al-progress generated ZERO children this way, and a
  // whole-library sweep replaced real design work with boxes before anyone
  // looked. The variant matrix matched perfectly the whole time, which is why
  // no existing check caught it.
  //
  // Refused rather than warned, because the output is worthless by
  // construction and it OVERWRITES the good set. `pnpm run check:contract-fidelity`
  // lists every contract in this state.
  {
    const rootBox = (contract.anatomy?.root ?? contract.anatomy)?.box ?? null;
    if (!rootBox || !(rootBox.w >= 1)) {
      console.error(`[generate-figma] REFUSING to generate ${SC.id}/${COMPONENT}: its contract's root box is ${rootBox ? rootBox.w + 'x' + rootBox.h : 'absent'} — nothing was measured, so the generated set would be a bare frame that REPLACES whatever is on the page.`);
      console.error('  Fix the measurement (a harness width for width:100% components), re-measure, re-derive.');
      console.error('  Inspect the whole library:  pnpm run check:contract-fidelity');
      console.error('  Deliberate override (you have looked and want it anyway):  --allow-degenerate');
      if (!process.argv.includes('--allow-degenerate')) process.exit(1);
      console.error('  --allow-degenerate given: proceeding against a contract that measured nothing.');
    }
  }

  if (OPS_ONLY) return;

  // Confirm the shim is reachable and NOT pointed at a decoy — before
  // sending anything that mutates.
  const status = parsePayload(await call(SHIM_PORT, 'figma_get_status', {}));
  const statusStr = JSON.stringify(status);
  const guard = checkDecoyGuard(SC.project, statusStr);
  if (guard.blocked) {
    console.error(
      `Refusing to generate: Figma is on the "${guard.decoy.fileName}" DECOY file. Open "${SC.fileName}" (${SC.fileKey}).` +
      (guard.decoy.why ? `\n  ${guard.decoy.why}` : ''),
    );
    process.exit(1);
  }
  // POSITIVE file match (2026-08-28): the decoy guard blocks only LISTED
  // decoys — an unrelated file (a client file left focused) passed it. The
  // open file must BE the target, not merely not-a-decoy.
  if (status.currentFileKey && status.currentFileKey !== SC.fileKey) {
    console.error(`Refusing to generate: Figma has "${status.currentFileName}" (${status.currentFileKey}) open — not "${SC.fileName}" (${SC.fileKey}). Focus the target file and re-run.`);
    process.exit(1);
  }

  // FIGMA-CLEANLINESS rule 3: a page this run CREATES is filed under its
  // page-list section, which the code states (the story title's first
  // segment). An existing page is never moved. null = no section fact, which
  // the builder names as a miss if it has to create the page.
  const pageSection = componentPageSection(REPO_ROOT, COMPONENT, configRoots);
  console.log(`[generate-figma] page section (story title): ${pageSection ?? 'none'}`);
  const code = buildPluginCode(ops, SC, config, { pageSection });
  // T28: CONFIRMED LIVE — the Desktop Bridge enforces a hard ~30s execution
  // ceiling per figma_execute call, completely independent of this timeout
  // value (an unbounded scan and, separately, a large fan-out set with
  // cloned Phosphor instances both hit exactly "Execution timed out after
  // 30000ms" no matter how high this was raised, up to 280000). It is left
  // generous anyway — for a genuinely slow shim round-trip, not the plugin
  // ceiling — and the real fix for the plugin-side ceiling was reducing the
  // WORK per call (bounded scan budget, T21's icons-visible measurement
  // dance skipped entirely once every slot is axis-mode — see the comments
  // in build-set-code.mjs), not this number.
  // CHUNKED BUILD: a partial result carries the loose variant ids built so
  // far; resume with them until a call combines the set. Report fields are
  // merged across calls (arrays concatenated, counts summed). A failure
  // removes the loose variants, which the name-scoped clear never reaches:
  // the ids recorded from earlier rounds AND, by the loose-variant mark, the
  // ones the failing call built and could not report (a call the bridge
  // kills at its 30s ceiling never reaches the plugin's own catch). The
  // cleanup code carries the file guard like every other mutating call.
  // It runs on EVERY failure, round 1 included: an empty id list still
  // sweeps by mark.
  let prebuilt = [];
  const carry = {};
  const removeLoose = async () => {
    const code = looseVariantCleanupCode(SC, { page: ops.page, setName: ops.componentSetName, ids: prebuilt });
    try {
      const out = parsePayload(await call(SHIM_PORT, 'figma_execute', { code, fileKey: SC.fileKey, timeout: 30000 }));
      if (out && (out.success === false || out.error)) throw new Error(out.error || 'cleanup failed');
      console.error(`[generate-figma] removed loose variants: ${out && Array.isArray(out.removed) ? out.removed.join(',') || 'none' : 'unknown'}`);
    } catch (e) {
      console.error(`[generate-figma] could not remove loose variants (${e.message}); recorded ids: ${prebuilt.join(',') || 'none'}. The next run of this set sweeps them by mark.`);
    }
  };
  let result;
  for (let round = 0; round < 20; round += 1) {
    const roundCode = prebuilt.length ? buildPluginCode({ ...ops, prebuiltVariants: prebuilt }, SC, config, { pageSection }) : code;
    const text = await call(SHIM_PORT, 'figma_execute', { code: roundCode, fileKey: SC.fileKey, timeout: 90000 });
    let payload;
    try { payload = JSON.parse(text); } catch { console.error(text); await removeLoose(); process.exit(1); }
    if (payload.success === false || payload.error) {
      console.error('[generate-figma] BUILD FAILED:', payload.error || payload);
      await removeLoose();
      process.exit(1);
    }
    result = typeof payload.result === 'string' ? JSON.parse(payload.result) : payload.result;
    for (const [k, v] of Object.entries(result)) {
      if (k === 'partial' || k === 'built') continue;
      if (!result.partial && !(k in carry)) continue;
      if (Array.isArray(v)) carry[k] = [...(carry[k] || []), ...v];
      else if (typeof v === 'number') carry[k] = (carry[k] || 0) + v;
    }
    if (!result.partial) break;
    prebuilt = result.built;
    console.log(`[generate-figma] chunked build: ${prebuilt.length}/${ops.variants.length} variants built, resuming`);
  }
  if (result.partial) { console.error('[generate-figma] BUILD FAILED: chunked build did not finish'); await removeLoose(); process.exit(1); }
  for (const [k, v] of Object.entries(carry)) result[k] = Array.isArray(v) ? [...new Set(v)] : v;
  console.log(JSON.stringify(result, null, 2));

  /* ---------------------------------------------------------------------
   * ENFORCEMENT (2026-08-31). Two steps the skill has always PRESCRIBED and
   * that an agent could simply skip, because a degraded run still exited 0
   * and the screenshot was a manual afterthought. Both are now mechanical.
   *
   * This was not hypothetical: a v2 session generated al-input-stepper with
   * "phosphor-component-not-found:minus/plus" in missingVars, read the green
   * exit as success, never exported a PNG, and reported the set as merely
   * "needs two icons" — when it actually rendered with the two nested buttons
   * overlapping into illegible text. The misses were NAMED and still sailed
   * past, so naming them was necessary and not sufficient.
   * ------------------------------------------------------------------- */

  // 1. VERIFICATION SCREENSHOT, always. Written next to the ops artifact so a
  //    run leaves visual evidence whether or not anyone remembers to ask.
  const shotTarget = result.presentationFrame || result.set;
  if (shotTarget) {
    try {
      const shotDir = join(SC.dirs.sync, 'generated-shots');
      mkdirSync(shotDir, { recursive: true });
      const shotPath = join(shotDir, `${COMPONENT}${process.argv.includes('--sheet') ? '-sheet' : ''}.png`);
      const b64 = await call(SHIM_PORT, 'figma_execute', {
        code: `const n = await figma.getNodeByIdAsync(${JSON.stringify(shotTarget)});
if (!n) return null;
const bytes = await n.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: 1.5 } });
return figma.base64Encode(bytes);`,
        fileKey: SC.fileKey,
        timeout: 60000,
      });
      const parsed = JSON.parse(b64);
      const data = typeof parsed.result === 'string' ? parsed.result : null;
      if (data) {
        writeFileSync(shotPath, Buffer.from(data, 'base64'));
        console.log(`[generate-figma] verification shot -> ${shotPath}`);
        console.log('[generate-figma] LOOK AT IT. A structure dump is not a screenshot: the');
        console.log('[generate-figma] stepper regression above was invisible in the node tree.');
      } else {
        console.warn('[generate-figma] WARNING: could not export a verification shot — verify by hand.');
      }
    } catch (e) {
      console.warn(`[generate-figma] WARNING: verification shot failed (${e.message}) — verify by hand.`);
    }
  }

  // 2. DEGRADATIONS ARE A FAILURE unless explicitly accepted. `al-layout` has
  //    no set of its own by design (COVERAGE.md), so it is the one documented
  //    exception; everything else means the set is missing something real.
  const EXPECTED_MISSES = ['nested-set-not-found:al-layout'];
  const unresolved = (result.missingVars || []).filter((m) => !EXPECTED_MISSES.includes(m));
  if (unresolved.length) {
    console.error('');
    console.error(`[generate-figma] DEGRADED — ${unresolved.length} unresolved miss(es):`);
    for (const m of unresolved) console.error(`    ${m}`);
    console.error('');
    console.error('  The set was built, but it does NOT fully represent the component.');
    console.error('  Fix the cause, or re-run with --allow-degraded to accept it deliberately.');
    console.error('  phosphor-component-not-found:* needs ONE in-file instance of that glyph');
    console.error('  (trap 8) — it cannot be resolved from the library by name alone.');
    if (!process.argv.includes('--allow-degraded')) process.exit(1);
    console.error('  --allow-degraded passed; continuing.');
  }
}

if (import.meta.url === `file://${process.argv[1]}`.replace(/\\/g, '/') || process.argv[1]?.endsWith('generate-figma.mjs')) {
  await main();
}
