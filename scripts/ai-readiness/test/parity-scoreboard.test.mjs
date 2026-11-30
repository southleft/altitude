#!/usr/bin/env node
// Self-test for the parity scoreboard (lib/parity-scoreboard.mjs + the CLI).
// The rules it pins are the ones a scoreboard most easily breaks silently:
// a missing input must never read as a pass, a partial or vacuous measurement
// must never PASS, accepted items must stay named, and --check must catch a
// stale output. Pure fixtures for the library; two CLI runs into a tmp dir.
//
// Run: node scripts/ai-readiness/test/parity-scoreboard.test.mjs

import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  STATUS,
  buildCodeConnectMetrics,
  buildContractMetrics,
  buildLibraryMetrics,
  buildParityMetrics,
  buildMetadataMetrics,
  buildVariableMetrics,
  finalize,
  isStubDescription,
  makeMetric,
  normalizeAnnotations,
  normalizeCodeConnectAudit,
  normalizeCodeConnectPublish,
  normalizeDsReport,
  normalizeLibraryParity,
  normalizeSetMetadata,
  normalizeVariables,
  renderMarkdown,
  scoreGroups,
  unwrapToolOutput,
  weakMemberDoc,
} from '../lib/parity-scoreboard.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
let PASS = 0;
let FAIL = 0;
function assert(desc, cond) {
  if (cond) {
    console.log(`  ✓ ${desc}`);
    PASS++;
  } else {
    console.log(`  ✗ ${desc}`);
    FAIL++;
  }
}

const policy = {
  groups: [
    { id: 'x', label: 'X', weight: 3 },
    { id: 'y', label: 'Y', weight: 1 },
  ],
  targets: { ratio: { op: '>=', value: 1 }, count: { op: '<=', value: 0 } },
  waivers: { waived: { reason: 'owner said so' } },
};

console.log('==> unwrapToolOutput');
{
  const inner = { summary: { paired: 1 } };
  assert('MCP CallToolResult is unwrapped', unwrapToolOutput({ content: [{ type: 'text', text: JSON.stringify(inner) }] }).data.summary.paired === 1);
  assert('{ isError:false, text } capture is unwrapped', unwrapToolOutput({ isError: false, text: JSON.stringify(inner) }).data.summary.paired === 1);
  assert('a JSON string is parsed', unwrapToolOutput(JSON.stringify(inner)).data.summary.paired === 1);
  assert('isError capture is NOT data', unwrapToolOutput({ isError: true, text: 'boom' }).ok === false);
  assert('MCP isError result is NOT data', unwrapToolOutput({ content: [{ type: 'text', text: '{"error":"x"}' }], isError: true }).ok === false);
  assert('a bare { error, hint } object is NOT data', unwrapToolOutput({ error: 'Desktop Bridge not connected', hint: 'open it' }).ok === false);
  assert('plain text stays text', unwrapToolOutput('Design System: X — Overall Health: 90/100').data.startsWith('Design System'));
}

console.log('\n==> finalize: statuses');
{
  const base = { group: 'x', measured: true, value: 1, score: 1 };
  const pass = finalize({ ...makeMetric('a', 'x', 'A', { targetKey: 'ratio' }), ...base }, policy);
  assert('met + complete -> PASS', pass.status === STATUS.PASS);
  const nm = finalize(makeMetric('b', 'x', 'B', { targetKey: 'ratio' }), policy);
  assert('not measured -> NOT MEASURED, score 0', nm.status === STATUS.NOT_MEASURED && nm.score === 0);
  const partial = finalize({ ...makeMetric('c', 'x', 'C', { targetKey: 'ratio' }), ...base, partial: true }, policy);
  assert('met on PARTIAL input -> OPEN, never PASS', partial.status === STATUS.OPEN && partial.caveats.some((c) => c.includes('PARTIAL')));
  const vac = finalize({ ...makeMetric('d', 'x', 'D', { targetKey: 'count' }), group: 'x', measured: true, value: 0, score: 1, sampleSize: 0 }, policy);
  assert('zero problems over zero examined -> OPEN, score 0', vac.status === STATUS.OPEN && vac.score === 0);
  const extra = finalize({ ...makeMetric('e', 'x', 'E', { targetKey: 'ratio' }), ...base, mustAlso: [{ label: 'no errors', ok: false }] }, policy);
  assert('a failed mustAlso condition blocks PASS', extra.status === STATUS.OPEN);
  const waived = finalize({ ...makeMetric('waived', 'x', 'W', { targetKey: 'ratio' }), group: 'x', measured: true, value: 0.5, score: 0.5 }, policy);
  assert('unmet + written waiver -> WAIVED', waived.status === STATUS.WAIVED);
  const notarget = finalize({ ...makeMetric('f', 'x', 'F', { targetKey: 'nope' }), ...base }, policy);
  assert('no target in config -> NOT MEASURED (never an implicit pass)', notarget.status === STATUS.NOT_MEASURED);
}

console.log('\n==> scoreGroups');
{
  const ms = [
    finalize({ ...makeMetric('p', 'x', 'P', { targetKey: 'ratio' }), measured: true, value: 1, score: 1 }, policy),
    finalize(makeMetric('n', 'x', 'N', { targetKey: 'ratio' }), policy),
    finalize({ ...makeMetric('waived', 'y', 'W', { targetKey: 'ratio' }), measured: true, value: 0.2, score: 0.2 }, policy),
  ];
  const { groups, overall } = scoreGroups(ms, policy);
  assert('NOT MEASURED scores 0 inside its group (x = 0.5)', groups[0].score === 0.5);
  assert('WAIVED counts as met (y = 1)', groups[1].score === 1);
  assert('readiness is group-weighted: (3*0.5 + 1*1)/4 = 62.5', overall.readiness === 62.5);
  assert('measuredWeight reports the unmeasured share (0.625)', overall.measuredWeight === 0.625);
  assert('onMeasured excludes the unmeasured metric (100)', overall.onMeasured === 100);
}

console.log('\n==> normalizers');
{
  const txt = 'Design System: Altitude — Overall Health: 93/100 (good)\n\nNaming & Semantics: 97/100 (weight 0.2)\nComponent Metadata: 79/100 (weight 0.2)';
  const ds = normalizeDsReport(txt);
  assert('summary TEXT parses overall + categories', ds.ok && ds.overall === 93 && ds.categories['naming-semantics'] === 97 && ds.categories['component-metadata'] === 79);
  assert('componentsSource none -> unusable (checks defaulted to passing)', normalizeDsReport({ overall: 99, categories: [], dataAvailability: { componentsSource: 'none' } }).ok === false);
  const lib = normalizeLibraryParity({ summary: { paired: 2, figmaOnly: 0, codeOnly: 0 }, sources: [{ source: 'abc', components: 2 }], pairs: [], figmaOnly: [], codeOnly: [] });
  assert('REST-only library parity is partial', lib.caveats.some((c) => c.startsWith('partial:')));
}

console.log('\n==> builders: accepted items, partial and vacuous inputs');
{
  const facts = {
    parity: { ok: true, components: [{ tag: 'al-a', status: 'conflict' }, { tag: 'al-icon', status: 'excluded' }] },
    contractDiff: {
      ok: true,
      results: [
        { tag: 'al-a', hasCodeContract: true, hasCanvasContract: true, compared: { props: 3 }, disagreements: [{ dimension: 'prop', key: 'x', kind: 'missing-in-canvas' }, { dimension: 'prop', key: 'y', kind: 'missing-in-code' }] },
        { tag: 'al-icon', hasCodeContract: true, hasCanvasContract: false, compared: {}, disagreements: [] },
      ],
    },
    inputs: {},
  };
  const pol = {
    targets: { 'contracts.disagreements': { op: '<=', value: 0 }, 'contracts.clean-pairs': { op: '>=', value: 1 }, 'contracts.canvas-coverage': { op: '>=', value: 1 } },
    accepted: {
      contractDisagreements: [
        { tag: 'al-a', dimension: 'prop', key: 'x', kind: 'missing-in-canvas', reason: 'r', source: 's' },
        { tag: 'al-gone', dimension: 'prop', key: 'z', kind: 'missing-in-code', reason: 'r', source: 's' },
      ],
    },
  };
  const [cov, , dis] = buildContractMetrics(facts, pol).map((m) => finalize(m, pol));
  assert('excluded tags are not expected to have a canvas contract (1/1)', cov.display === '1/1');
  assert('an accepted disagreement is subtracted but still counted', dis.value === 1 && dis.detail.accepted === 1);
  assert('an acceptance that matches nothing is reported stale', dis.detail.staleAcceptances.length === 1);

  const libFacts = {
    parity: { ok: true, components: [{ tag: 'al-icon', status: 'excluded' }] },
    inputs: { 'library-parity': { present: true, ok: true, file: 'library-parity.json', caveats: ['partial: REST only'], data: { paired: 3, pairs: [], figmaOnly: ['Swatch'], codeOnly: ['Icon'], retired: [], properties: null, propertyParity: [] } } },
  };
  const libPol = { targets: { 'library.code-only': { op: '<=', value: 0 }, 'library.figma-only': { op: '<=', value: 0 }, 'library.paired': { op: '>=', value: 1 }, 'library.property-drift': { op: '<=', value: 0 } }, accepted: { figmaOnly: [{ name: 'Swatch', reason: 'doc helper', source: 's' }] } };
  const lm = buildLibraryMetrics(libFacts, libPol).map((m) => finalize(m, libPol));
  assert('code-only minus exclusions is 0 but REST-only input keeps it OPEN', lm[1].value === 0 && lm[1].status === STATUS.OPEN);
  assert('a missing property summary is NOT MEASURED, not 0 drift', lm[3].status === STATUS.NOT_MEASURED);

  const audit = normalizeCodeConnectAudit({ status: 'pass', library: { fileKey: 'k', publishedOnly: false }, coverage: { components: 10, mapped: 0, byLabel: {} }, mapped: [], unmapped: [], issueCounts: { errors: 0, warnings: 0 }, configs: [{ path: 'figma.config.json', filesMatched: 0, docs: 0 }] });
  const ccPol = { targets: { 'code-connect.audit-errors': { op: '<=', value: 0 }, 'code-connect.mapped': { op: '>=', value: 1 }, 'code-connect.parse': { op: '>=', value: 1 }, 'code-connect.published': { op: '>=', value: 1 } }, accepted: {} };
  const cc = buildCodeConnectMetrics({ inputs: { 'code-connect-audit': { present: true, ok: true, file: 'code-connect-audit.json', caveats: [], data: audit } } }, ccPol).map((m) => finalize(m, ccPol));
  assert('audit "pass" with 0 errors over 0 indexed docs is NOT a pass', cc[2].status === STATUS.OPEN && cc[2].caveats.some((c) => c.startsWith('vacuous')));
  assert('absent dry run / publish inputs are NOT MEASURED', cc[0].status === STATUS.NOT_MEASURED && cc[3].status === STATUS.NOT_MEASURED);
}

console.log('\n==> zero problems over zero things examined is never a pass (review 2026-11-30)');
{
  // An empty or fully excluded roster: universe 0, so `1 - ratio(0, 0)` was `1 - null` = 1 and
  // drift/missing/code-only/figma-only read PASS with score 1 while in-sync stayed OPEN 0.
  const pol = { targets: { 'parity.in-sync': { op: '>=', value: 1 }, 'parity.drift': { op: '<=', value: 0 }, 'parity.missing': { op: '<=', value: 0 }, 'parity.observed': { op: '>=', value: 1 }, 'library.code-only': { op: '<=', value: 0 }, 'library.figma-only': { op: '<=', value: 0 }, 'library.paired': { op: '>=', value: 1 }, 'library.property-drift': { op: '<=', value: 0 } }, accepted: {} };
  const empty = { parity: { ok: true, summary: { excluded: 3 }, components: [{ tag: 'al-a', status: 'excluded' }, { tag: 'al-b', status: 'excluded' }, { tag: 'al-c', status: 'excluded' }], observation: {} } };
  const [, drift, missing] = buildParityMetrics(empty).map((m) => finalize(m, pol));
  for (const m of [drift, missing]) {
    assert(`${m.id} over an empty universe is OPEN with score 0, not PASS 1`, m.status === STATUS.OPEN && m.score === 0 && m.caveats.some((c) => c.startsWith('vacuous')));
  }
  const lib = { inputs: { 'library-parity': { present: true, ok: true, file: 'library-parity.json', caveats: [], data: { paired: 0, pairs: [], figmaOnly: [], codeOnly: [], retired: [], properties: null, propertyParity: [] } } } };
  const [, codeOnly, figmaOnly] = buildLibraryMetrics(lib, pol).map((m) => finalize(m, pol));
  for (const m of [codeOnly, figmaOnly]) {
    assert(`${m.id} with nothing paired or listed is OPEN with score 0, not PASS 1`, m.status === STATUS.OPEN && m.score === 0 && m.caveats.some((c) => c.startsWith('vacuous')));
  }
  // …while a real universe with no problems still passes.
  const real = { parity: { ok: true, summary: { 'in-sync': 2 }, components: [{ tag: 'al-a', status: 'in-sync' }, { tag: 'al-b', status: 'in-sync' }], observation: {} } };
  const [, d2, m2] = buildParityMetrics(real).map((m) => finalize(m, pol));
  assert('a non-empty universe with 0 drift / 0 missing still PASSes with score 1', d2.status === STATUS.PASS && d2.score === 1 && m2.status === STATUS.PASS && m2.score === 1);
  const lib2 = { inputs: { 'library-parity': { present: true, ok: true, file: 'library-parity.json', caveats: [], data: { paired: 4, pairs: [], figmaOnly: [], codeOnly: [], retired: [], properties: null, propertyParity: [] } } } };
  const [, c2, f2] = buildLibraryMetrics(lib2, pol).map((m) => finalize(m, pol));
  assert('paired components with nothing code-only / figma-only still PASS', c2.status === STATUS.PASS && c2.score === 1 && f2.status === STATUS.PASS && f2.score === 1);
}

console.log('\n==> annotation categories: label, never name; unknown is never passing (review 2026-11-29 §5.1)');
{
  // The collector, EXECUTED against a fake Plugin API whose categories have `label` only (the real API).
  const { COLLECT_SET_METADATA } = await import('../snippets/collect-set-metadata.mjs');
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const set = { id: '1:1', type: 'COMPONENT_SET', name: 'Button', parent: { type: 'PAGE', name: 'P', parent: null }, description: 'd', documentationLinks: [], annotations: [{ categoryId: 'c:0' }, { categoryId: 'c:9' }, {}], getDevResourcesAsync: async () => [] };
  const fake = {
    fileKey: 'K',
    root: { name: 'File', findAllWithCriteria: () => [set] },
    loadAllPagesAsync: async () => {},
    annotations: { getAnnotationCategoriesAsync: async () => [{ id: 'c:0', label: 'Development', color: 'blue', isPreset: true }] },
  };
  const out = await new AsyncFunction('figma', COLLECT_SET_METADATA)(fake);
  const notes = out.sets[0].annotations;
  assert('the collector reads AnnotationCategory.label', notes[0].categoryName === 'Development' && notes[0].categoryId === 'c:0');
  assert('...and keeps the id of a category it cannot name (unknown, not uncategorized)', notes[1].categoryId === 'c:9' && notes[1].categoryName === null && notes[2].categoryId === null);

  const unknown = normalizeAnnotations({ nodeId: '1:1', annotations: [{ categoryId: 'c:0', categoryName: null }] });
  assert('figma_get_annotations with ids but no names: categories UNKNOWN (null), not missing ([])', unknown.ok && unknown.categories === null && unknown.caveats.some((c) => c.startsWith('partial: annotation categories UNKNOWN')));
  assert('named categories still read', normalizeAnnotations({ annotations: [{ categoryId: 'c:0', categoryName: 'Development' }, { categoryName: null }] }).categories.join() === 'Development');
  const meta = normalizeSetMetadata({ fileKey: 'K', sets: [{ nodeId: '1:1', name: 'A', annotations: [{ categoryId: 'c:0', categoryName: null }] }, { nodeId: '1:2', name: 'B', annotations: [{ categoryId: 'c:0', categoryName: 'Development' }] }] });
  assert('set-metadata: an unnamed category id is unknown for that set only', meta.sets[0].annotationCategories === null && meta.sets[1].annotationCategories.join() === 'Development' && meta.caveats.length === 1);

  const sets = [{ tag: 'al-a', name: 'A', nodeId: '1:1' }, { tag: 'al-b', name: 'B', nodeId: '1:2' }];
  const pol = { targets: { 'sets.annotations': { op: '>=', value: 1 } }, requiredAnnotationCategories: ['Development'], docsUrlPattern: '^https://' };
  const hOf = (inputs) => buildMetadataMetrics({ sets, inputs }, pol).map((m) => finalize(m, pol))[2];
  const metaIn = { present: true, ok: true, file: 'set-metadata.json', caveats: [], data: meta };
  const h1 = hOf({ 'set-metadata': metaIn });
  assert('an UNKNOWN set is never counted as passing (1/2, not 2/2)', h1.value === 0.5 && h1.detail.unknown?.join() === 'al-a' && h1.partial === true && h1.status !== STATUS.PASS);
  // annotations/ (the MCP tool) names nothing; set-metadata names categories: the named source wins.
  const toolRecords = { records: [{ nodeId: '1:1', name: 'A', count: 1, categories: null }, { nodeId: '1:2', name: 'B', count: 1, categories: null }] };
  const named = normalizeSetMetadata({ fileKey: 'K', sets: [{ nodeId: '1:1', name: 'A', annotations: [{ categoryId: 'c:0', categoryName: 'Development' }] }, { nodeId: '1:2', name: 'B', annotations: [{ categoryId: 'c:0', categoryName: 'Development' }] }] });
  const h2 = hOf({ annotations: { present: true, ok: true, file: 'annotations/', caveats: [], data: toolRecords }, 'set-metadata': { ...metaIn, data: named } });
  assert('annotations/ that names no category yields to set-metadata, which does', h2.inputs[0] === 'set-metadata.json' && h2.value === 1 && h2.caveats.some((c) => /names no annotation category/.test(c)));
  const h3 = hOf({ annotations: { present: true, ok: true, file: 'annotations/', caveats: [], data: toolRecords } });
  assert('annotations/ alone with unknown categories: 0 passing, both named unknown', h3.value === 0 && h3.detail.unknown.length === 2);
}

console.log('\n==> variables: the tracked plan is the codeSyntax expectation (review §5.2)');
{
  const V = normalizeVariables({ variables: [
    { name: 'theme/space/@', resolvedType: 'FLOAT', codeSyntax: { WEB: 'var(--al-theme-space)' }, description: 'x' },
    { name: 'typography/font-weight/italic', resolvedType: 'FLOAT', codeSyntax: {}, description: 'x' },
    { name: 'breakpoint/md', resolvedType: 'FLOAT', codeSyntax: { WEB: '$al-breakpoint-md' }, description: 'x' },
    { name: 'border/radius/3', resolvedType: 'FLOAT', codeSyntax: {}, description: '' },
  ] });
  const plan = { ok: true, file: '.altitude/token-sync/variable-sync-plan.json', byName: new Map([['theme/space/@', 'var(--al-theme-space)'], ['typography/font-weight/italic', null], ['breakpoint/md', '$al-breakpoint-md']]) };
  const vpol = { targets: { 'variables.code-syntax': { op: '>=', value: 1 }, 'variables.code-syntax-correct': { op: '>=', value: 1 }, 'variables.descriptions': { op: '>=', value: 1 } } };
  const vin = { variables: { present: true, ok: true, file: 'variables.json', caveats: [], data: V } };
  const [present, correct] = buildVariableMetrics({ inputs: vin, variablePlan: plan, tokenMap: { ok: false, error: 'unused' } }, vpol).map((m) => finalize(m, vpol));
  assert('a variable the plan leaves WITHOUT WEB on purpose counts as satisfied', present.value === 0.75 && present.detail.missing.join() === 'border/radius/3');
  assert('correctness is exact against the plan, Sass breakpoints included (3/3, the Figma-only one has no code token)', correct.display.startsWith('3/3') && correct.detail.noCodeToken.join() === 'border/radius/3');
  const hashed = normalizeVariables({ format: 'altitude-variable-inventory@1', fileKey: 'K', variables: [{ name: 'a', resolvedType: 'FLOAT', codeSyntax: {}, descriptionHash: '811c9dc5' }] });
  assert('inventory.js (description HASHES) carries the file key and reads descriptions as unknown', hashed.fileKey === 'K' && hashed.descriptionsKnown === false && hashed.variables[0].description === null);
  const [, , desc] = buildVariableMetrics({ inputs: { variables: { ...vin.variables, data: hashed } }, variablePlan: plan, tokenMap: { ok: false } }, vpol).map((m) => finalize(m, vpol));
  assert('...so the descriptions metric is NOT MEASURED, never 0/N', desc.status === STATUS.NOT_MEASURED);
}

console.log('\n==> code-connect.parse accepts `pnpm run code-connect:parse -- --json-out` (review §5.3)');
{
  const parsed = normalizeCodeConnectPublish({ tool: 'code-connect:parse', dryRun: true, count: 80, unreadable: 0, exitCode: 0, docs: [{ label: 'React' }, { label: 'Web Components' }], problems: [] });
  const ccPol = { targets: { 'code-connect.parse': { op: '>=', value: 1 }, 'code-connect.mapped': { op: '>=', value: 1 }, 'code-connect.audit-errors': { op: '<=', value: 0 }, 'code-connect.published': { op: '>=', value: 1 } }, accepted: {} };
  const [parse] = buildCodeConnectMetrics({ inputs: { 'code-connect-dry-run': { present: true, ok: true, file: 'code-connect-dry-run.json', caveats: [], data: parsed } }, codeConnectRepo: { ok: true, files: 80 } }, ccPol).map((m) => finalize(m, ccPol));
  assert('the parse result is measured: 80/80 docs, both labels', parse.measured && parse.display.startsWith('80/80') && parse.detail.labels.join() === 'React,Web Components');
}

console.log('\n==> CEM doc heuristics');
{
  assert('the plop stub is a stub', isStubDescription('Component: al-thing'));
  assert('a real description is not a stub', !isStubDescription('A compact, read-only summary of one number and how it moved, for dashboards.'));
  assert('scaffold event text is a placeholder', weakMemberDoc({ name: 'al-x-change', description: 'Fired when ... (document at the dispatch site too)' }) === 'scaffold placeholder');
  assert('a leaked JSDoc tag is caught', weakMemberDoc({ name: '-', description: '* @cssproperty --al-theme-... -' }) !== null);
  assert('"The dialog body." is a real (short) description', weakMemberDoc({ name: '', description: 'The dialog body.' }) === null);
  assert('"isDot boolean" restates the name', weakMemberDoc({ name: 'isDot', description: 'isDot boolean', type: { text: 'boolean' } }) === 'restates the name');
}

console.log('\n==> renderMarkdown');
{
  const ms = [finalize(makeMetric('n', 'x', 'N', { targetKey: 'ratio', reason: 'input absent' }), policy)];
  const board = { project: { name: 'P' }, ...scoreGroups(ms, policy), metrics: ms, inputs: [{ id: 'a', present: false }], inputsDir: 'in', accepted: { total: 0 } };
  const md = renderMarkdown(board);
  assert('a NOT MEASURED metric renders as "not measured", never PASS', md.includes('| n | — input absent |') && md.includes('not measured') && !/\|\s*PASS\s*\|/.test(md));
  assert('rendering is deterministic', renderMarkdown(board) === md);
}

console.log('\n==> CLI: file identity + --check round trip (tmp dirs)');
{
  const tmp = mkdtempSync(join(tmpdir(), 'scoreboard-test-'));
  try {
    const inputs = join(tmp, 'inputs');
    mkdirSync(join(inputs, 'lint'), { recursive: true });
    writeFileSync(join(inputs, 'design-system-report.json'), JSON.stringify({ overall: 99, categories: [{ id: 'coverage', score: 99 }] }));
    writeFileSync(join(inputs, 'provenance.json'), JSON.stringify({ 'ds-report': { fileKey: 'SOMEOTHERFILEKEY0' } }));
    const json = join(tmp, 'board.json');
    const md = join(tmp, 'board.md');
    const run = (...extra) => spawnSync(process.execPath, [join(ROOT, 'scripts/ai-readiness/build-parity-scoreboard.mjs'), '--inputs', inputs, '--json-out', json, '--md-out', md, ...extra], { cwd: ROOT, encoding: 'utf8' });
    const w = run();
    assert('CLI writes both outputs (exit 0)', w.status === 0);
    const board = JSON.parse(readFileSync(json, 'utf8'));
    const ds = board.metrics.find((m) => m.id === 'ds-report.overall');
    assert('an input read from ANOTHER Figma file is rejected (NOT MEASURED)', ds.status === STATUS.NOT_MEASURED && /different|project file/.test(ds.reason));
    assert('an empty lint/ dir is absent, not a clean lint', board.metrics.find((m) => m.id === 'lint.critical').status === STATUS.NOT_MEASURED);
    const c1 = run('--check');
    assert('--check passes on an untouched output', c1.status === 0);
    writeFileSync(md, `${readFileSync(md, 'utf8')}tampered\n`);
    const c2 = run('--check');
    assert('--check fails on a stale markdown', c2.status === 1);
    rmSync(join(inputs, 'design-system-report.json'));
    const c3 = run('--check');
    assert('--check on a machine WITHOUT the recorded inputs verifies the repo half and NAMES the skip', c3.status === 0 && /SKIPPED \d+ input-derived metric/.test(c3.stdout));
    const tamperedJson = JSON.parse(readFileSync(json, 'utf8'));
    tamperedJson.metrics.find((m) => m.id === 'cem.descriptions').display = '0/0';
    writeFileSync(json, JSON.stringify(tamperedJson, null, 2));
    const c4 = run('--check');
    assert('... and still fails when a repo-derived metric is stale', c4.status === 1 && /stale repo-derived metric cem\.descriptions/.test(c4.stderr));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
