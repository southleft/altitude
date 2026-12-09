#!/usr/bin/env node
/**
 * Self-test: `pnpm run parity:tokens-drift` on a REAL-SHAPED figma_export_tokens
 * export (scripts/lib/figma-export-adapter.mjs inside scripts/check-figma-drift.mjs).
 *
 * The fixture (fixtures/figma-export.console-mcp.json) was written by
 * figma-console-mcp 2.4.1's own converter and DTCG formatter — slugged set
 * keys, Dark as the primary mode with Light in $extensions, set-qualified
 * aliases, Figma units — by fixtures/make-console-export-fixture.mjs, which
 * also lists the drift seeded into it. Spawns the real CLI, like
 * check-figma-drift.test.mjs. Run: node scripts/__tests__/figma-export-adapter.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SCRIPT = join(ROOT, 'scripts/check-figma-drift.mjs');
const FIXTURE = join(HERE, 'fixtures/figma-export.console-mcp.json');

let PASS = 0;
let FAIL = 0;
function assert(desc, cond) {
  console.log(`  ${cond ? 'ok' : 'NOT OK'} - ${desc}`);
  if (cond) PASS++;
  else FAIL++;
}

console.log('== figma_export_tokens adapter self-test ==');
const res = spawnSync(process.execPath, [SCRIPT, FIXTURE, '--json'], { encoding: 'utf8', cwd: ROOT });
let r = null;
try {
  r = JSON.parse(res.stdout);
} catch (err) {
  assert(`--json output parses (${err.message})`, false);
}

if (r) {
  const drift = (path, ctx) => r.valueDrift.find((d) => d.path === path && (!ctx || d.context === ctx));
  const anywhere = (path) => [...r.valueDrift, ...r.missingInFigma, ...r.missingInCode].some((e) => e.path === path);

  console.log('\n1. Recognised as a figma-console export');
  assert('exit 1 (seeded drift present)', res.status === 1);
  assert('reports the export format', r.exportFormat === 'figma_export_tokens (figma-console-mcp)');
  assert('every entry lands in a code context (no flat/unknown bucket)', [...r.valueDrift, ...r.missingInFigma, ...r.missingInCode].every((e) => /^(primitive|semantic|theme|composed):-:(default|light|dark)$/.test(e.context)));

  console.log('\n2. Exactly the seeded value drift, in Figma units');
  assert('4 value drifts', r.valueDrift.length === 4);
  assert('opacity.40: Figma 50 where code means 40%', /^50 \[Figma units; code expects 40\]$/.test(drift('primitive.opacity.40', 'primitive:-:default')?.figma ?? ''));
  assert('animation.duration.200: 300 ms where code says 0.2s', /code expects 200\]/.test(drift('primitive.animation.duration.200')?.figma ?? ''));
  assert('font-family.editorial: a CSS stack where Figma needs one family', /code expects Georgia\]$/.test(drift('primitive.typography.font-family.editorial')?.figma ?? ''));
  assert('neutral-weak drifts in DARK only (Light read from $extensions.modes)', !!drift('semantic.color.background.weak', 'theme:-:dark') && !drift('semantic.color.background.weak', 'theme:-:light'));

  console.log('\n3. No false drift on the shapes that used to break it');
  for (const [path, why] of [
    ['font-size.14', 'typography/ folder prefix'],
    ['letter-spacing.1', '1% as a bare FLOAT'],
    ['theme.space.@', '"@" group-default leaf'],
    ['theme.border.width.@', 'set-qualified alias to a typography-free path'],
    ['theme.animation.duration.@', 'single-valued token in a Dark/Light collection'],
    ['semantic.color.border.focus-ring', 'tier-3 token in Tier 2 | Theme'],
    ['theme.opacity.disabled', 'alias, not scaled'],
    ['animation.timing.standard', 'DTCG cubicBezier array vs Figma string'],
    ['breakpoint.md', '768px vs 768'],
    ['semantic.color.border.primary.weak', 'composed colour: alias + opacity, from composedColor'],
    ['primitive.opacity.100', 'percentage'],
  ]) {
    assert(`${path} matches (${why})`, !anywhere(path));
  }

  console.log('\n4. Scope of the comparison');
  // radius.3 has no code token. The value-only rename heuristic may pair it with
  // any code-only 3px primitive (phase 5b's shadow offset-x.3 is one); either
  // way it is reported, never silently matched.
  const radius3 = r.missingInCode.filter((e) => e.path === 'primitive.border.radius.3').length + r.possibleRenames.filter((e) => e.to === 'primitive.border.radius.3').length;
  assert('a Figma-only variable is reported (missing-in-code, or a possible rename)', radius3 === 1 && r.missingInCode.every((e) => e.path === 'primitive.border.radius.3'));
  assert('composite typography / shadow tokens (Figma STYLES) are not reported missing', !r.missingInFigma.some((e) => /^(theme\.)?(typography\.(preset|body|heading|display)|box-shadow)/.test(e.path)));
  assert('a token the fixture does not carry is still missing-in-figma', r.missingInFigma.some((e) => e.path === 'primitive.color.data-viz.blue.50'));
  assert('a token the file never carries by policy is listed, not reported missing', r.notCreatedByPolicy?.some((e) => e.path === 'primitive.typography.font-family.plex') && !r.missingInFigma.some((e) => e.path === 'primitive.typography.font-family.plex'));
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exitCode = FAIL ? 1 : 0;
