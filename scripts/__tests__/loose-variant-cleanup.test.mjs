#!/usr/bin/env node
/**
 * Self-test for the chunked-build failure cleanup in the component generator
 * (scripts/contracts/generate-figma.mjs + figma/build-set-code.mjs).
 *
 * Two review findings (2026-11-30) this pins:
 *
 *  - gen-chunk-cleanup-misses-failing-call. Every variant is a page-level
 *    COMPONENT until combineAsVariants. A call that threw part-way through a
 *    chunk (build-budget-exceeded, chunk-prebuilt-missing) returned only
 *    {success:false,error}, so the CLI's cleanup, which removed only the ids
 *    of EARLIER rounds, left every variant that call built on the page, and
 *    the next run's name-scoped clear never reached them. Fixed three ways,
 *    each tested here: the plugin's build loop removes this call's variants
 *    before rethrowing; every loose variant carries LOOSE_VARIANT_MARK so the
 *    CLI's cleanup (and a fresh run's clear) can find variants nobody reported;
 *    the mark is cleared once a variant is combined into its set.
 *
 *  - gen-cleanup-call-unguarded. The CLI's cleanup deleted nodes by id without
 *    the file guard; ids are per-file, so a focus change mid-build would have
 *    deleted a colliding id in another file. The cleanup code now opens with
 *    fileGuardSnippet.
 *
 * Offline, no Figma: the generated code strings run against a mock `figma`.
 *
 * Run: node scripts/__tests__/loose-variant-cleanup.test.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPluginCode, looseVariantCleanupCode, LOOSE_VARIANT_MARK } from '../contracts/figma/build-set-code.mjs';
import { scope } from '../figma-atoms/project-scope.mjs';
import { loadComponentConfig } from '../contracts/figma/component-config.mjs';
import { buildOps } from '../contracts/figma/derive-ops.mjs';
import { contractFilePath } from '../../libs/altitude-mcp/src/lib/parity.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

let PASS = 0;
let FAIL = 0;
function assert(desc, cond) {
  if (cond) { console.log(`  ok - ${desc}`); PASS++; }
  else { console.log(`  NOT OK - ${desc}`); FAIL++; }
}

const SC = { fileKey: 'TARGETKEY000', fileName: 'Target File' };
const SET = 'Button';
const PAGE = '🛠 Button';

/** A tiny Figma node model: enough for the cleanup code and the build loop. */
function makeWorld({ fileKey = SC.fileKey, fileName = SC.fileName } = {}) {
  const nodes = new Map();
  const page = { id: '0:1', type: 'PAGE', name: PAGE, children: [], loadAsync: async () => {} };
  const other = { id: '0:2', type: 'PAGE', name: '🛠 Card', children: [], loadAsync: async () => {} };
  const mk = (id, parent, { type = 'COMPONENT', mark } = {}) => {
    const data = mark ? { [LOOSE_VARIANT_MARK]: mark } : {};
    const n = {
      id, type, parent, removed: false, name: id, children: [],
      getPluginData: (k) => data[k] || '',
      setPluginData: (k, v) => { data[k] = v; },
      remove() { this.removed = true; const i = this.parent.children.indexOf(this); if (i >= 0) this.parent.children.splice(i, 1); nodes.delete(id); },
    };
    parent.children.push(n);
    nodes.set(id, n);
    return n;
  };
  const figma = {
    fileKey, root: { name: fileName, children: [page, other] },
    getNodeByIdAsync: async (id) => nodes.get(id) || null,
  };
  return { figma, page, other, mk, nodes };
}

async function run(code, figma, scopeVars = {}) {
  const names = Object.keys(scopeVars);
  const fn = new Function('figma', ...names, `return (async () => {\n${code}\n})();`);
  return fn(figma, ...Object.values(scopeVars));
}

console.log('== loose-variant cleanup self-test ==');

// ---------------------------------------------------------------------------
console.log('-- CLI cleanup code (looseVariantCleanupCode)');
{
  // gen-cleanup-call-unguarded: a focused client file with a colliding id.
  const w = makeWorld({ fileKey: 'CLIENTFILE000', fileName: 'Some Client File' });
  const victim = w.mk('10:1', w.page);
  let threw = null;
  try { await run(looseVariantCleanupCode(SC, { page: PAGE, setName: SET, ids: ['10:1'] }), w.figma); } catch (e) { threw = e; }
  assert('refuses to run in a file that is not the target', threw && /REFUSING TO WRITE/.test(threw.message));
  assert('removes nothing in the wrong file', !victim.removed);
}
{
  // gen-chunk-cleanup-misses-failing-call: ids from earlier rounds AND the
  // unreported variants of the failing call, by mark.
  const w = makeWorld();
  const reported = w.mk('10:1', w.page, { mark: SET });
  const unreported = w.mk('10:3', w.page, { mark: SET });
  const otherSet = w.mk('10:9', w.page, { mark: 'Card' });
  const handBuilt = w.mk('5:1', w.page); // no mark: the owner's own component
  const setRoot = w.mk('20:1', w.page, { type: 'COMPONENT_SET' });
  const inSet = w.mk('20:2', setRoot, { mark: SET }); // not page-level
  const out = JSON.parse(await run(looseVariantCleanupCode(SC, { page: PAGE, setName: SET, ids: ['10:1'] }), w.figma));
  assert('removes the recorded loose id', reported.removed);
  assert('removes an unreported loose variant of this set by mark', unreported.removed);
  assert('keeps another set\'s loose variant', !otherSet.removed);
  assert('keeps an unmarked component', !handBuilt.removed);
  assert('keeps a component inside a set', !inSet.removed && !setRoot.removed);
  assert('reports what it removed', JSON.stringify(out.removed.sort()) === JSON.stringify(['10:1', '10:3']));
}
{
  // Round-1 failure: no recorded ids at all still sweeps by mark.
  const w = makeWorld();
  const a = w.mk('10:1', w.page, { mark: SET });
  await run(looseVariantCleanupCode(SC, { page: PAGE, setName: SET, ids: [] }), w.figma);
  assert('an empty id list still sweeps by mark', a.removed);
}

// ---------------------------------------------------------------------------
console.log('-- plugin code (buildPluginCode, al-button ops)');
const realSC = scope('altitude');
// The ops are derived in-memory from the TRACKED al-button contract, the same
// buildOps call generate-figma.mjs makes. The on-disk <tag>.ops.json is a
// gitignored build artifact, so reading it made this test pass only on a
// machine that had run the generator (CI: ENOENT).
const { config } = loadComponentConfig(ROOT, 'al-button', ['libs/al-web-components']);
const contract = JSON.parse(readFileSync(contractFilePath(realSC.id, 'al-button'), 'utf8'));
const ops = buildOps(contract, { projectId: realSC.id, pageName: 'Contract Pilot', config, nestedSetNames: {} });
const code = buildPluginCode(ops, realSC, config, { pageSection: null });
const resumed = buildPluginCode({ ...ops, prebuiltVariants: ['1:1'] }, realSC, config, { pageSection: null });
assert('code parses', (() => { try { new Function(`return (async () => {\n${code}\n})`); return true; } catch { return false; } })());
assert('every built variant is marked loose', /comp\.setPluginData\(LOOSE_MARK, OPS\.componentSetName\)/.test(code));
assert('the mark is cleared after combineAsVariants',
  code.indexOf("o.comp.setPluginData(LOOSE_MARK, '')") > code.indexOf('figma.combineAsVariants('));
assert('a fresh run sweeps marked loose variants, gated on no prebuilt',
  /if \(!\(OPS\.prebuiltVariants \|\| \[\]\)\.length\)[\s\S]{0,200}getPluginData\(LOOSE_MARK\) === OPS\.componentSetName\) c\.remove\(\)/.test(code));
assert('the guard still opens the code', code.trimStart().startsWith('// GUARD') && resumed.includes('REFUSING TO WRITE'));

// Run the build loop's own try/catch against a mock: two prebuilt variants
// from an earlier round, then this call builds two more and the third throws
// build-budget-exceeded part-way (after appending its component).
{
  const start = code.indexOf('const builtNow = [];');
  const endMarker = "built in this call)');\n    }";
  const end = code.indexOf(endMarker, start);
  assert('build loop fragment located', start > 0 && end > start);
  const fragment = code.slice(start, end + endMarker.length);
  const w = makeWorld();
  const pre1 = w.mk('10:1', w.page, { mark: SET });
  const pre2 = w.mk('10:2', w.page, { mark: SET });
  const stray = w.mk('5:1', w.page); // owner's unmarked component
  let n = 0;
  const made = [];
  const buildVariant = async () => {
    n += 1;
    const c = w.mk('11:' + n, w.page, { mark: SET });
    made.push(c);
    if (n === 3) throw new Error('build-budget-exceeded at 0/3 (span)');
    return c;
  };
  const OPS = { componentSetName: SET, variants: [{}, {}, {}, {}, {}, {}] };
  let threw = null;
  try {
    await run(fragment, w.figma, {
      OPS, LOOSE_MARK: LOOSE_VARIANT_MARK, PREBUILT: ['10:1', '10:2'], comps: [], builtThisCall: 0, BUILD_T0: Date.now(), CHUNK_MS: 1e9,
      page: w.page, buildVariant, rootForVariant: () => null,
    });
  } catch (e) { threw = e; if (process.env.DEBUG) console.log(e); }
  assert('the failure still propagates, with the original message', threw && /build-budget-exceeded/.test(threw.message));
  assert('the message says how many it removed', threw && /removed 3 loose variant/.test(threw.message));
  assert('every variant this call built is removed, the half-built one included', made.every((c) => c.removed));
  assert('earlier rounds\' prebuilt variants are left for the CLI cleanup', !pre1.removed && !pre2.removed);
  assert('an unmarked component is untouched', !stray.removed);
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
