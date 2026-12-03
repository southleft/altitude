#!/usr/bin/env node
/**
 * Self-test for scripts/check-figma-drift.mjs (v1: value comparison,
 * brand/mode awareness, rename detection). Plain node test, no framework —
 * matches the style of gate-self-test.sh (spawn the real CLI, assert on its
 * exit code + output) rather than importing internals, since the whole point
 * is proving the CLI contract behaves correctly end to end.
 *
 * The structured fixture (fixtures/figma-export.drift.json) is built against
 * REAL paths/values read out of libs/al-web-components/styles/tokens-dtcg/ so the
 * assertions below double as a live check that the script's understanding of
 * that tree hasn't drifted. Run: node scripts/__tests__/check-figma-drift.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SCRIPT = join(ROOT, 'scripts/check-figma-drift.mjs');
const DRIFT_FIXTURE = join(HERE, 'fixtures/figma-export.drift.json');
const FLAT_FIXTURE = join(HERE, 'fixtures/figma-export.flat.json');

let PASS = 0;
let FAIL = 0;
function assert(desc, cond) {
  if (cond) {
    console.log(`  ok - ${desc}`);
    PASS++;
  } else {
    console.log(`  NOT OK - ${desc}`);
    FAIL++;
  }
}

function run(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
}

console.log('== check-figma-drift.mjs self-test ==');

console.log('\n1. Usage — no export path');
{
  const res = run([]);
  assert('exits 2 with no export path', res.status === 2);
}

console.log('\n2. Unreadable export path');
{
  const res = run([join(HERE, 'fixtures/does-not-exist.json')]);
  assert('exits 2 on unreadable export file', res.status === 2);
}

console.log('\n3. Structured fixture — value-drift, possible-renames, missing-in-figma, missing-in-code');
{
  const res = run([DRIFT_FIXTURE, '--json']);
  assert('exits 1 (drift found)', res.status === 1);

  let report = null;
  try {
    report = JSON.parse(res.stdout);
  } catch (err) {
    assert(`--json output parses (${err.message})`, false);
  }

  if (report) {
    // value-drift: primitive opacity.40 (code 0.4 vs figma 0.5)
    const opacityDrift = report.valueDrift.find((d) => d.path === 'primitive.opacity.40' && d.context === 'primitive:-:default');
    assert('value-drift: opacity.40 flagged (code 0.4 vs figma 0.5)', !!opacityDrift);
    if (opacityDrift) assert('value-drift: reports both raw values side by side', opacityDrift.code === '0.4' && opacityDrift.figma === '0.5');

    // brand/mode awareness: dark-only mismatch on a path shared with light
    const darkDrift = report.valueDrift.find((d) => d.path === 'theme.color.background.neutral-weak' && d.context === 'theme:-:dark');
    assert('value-drift: dark-mode default-weak flagged', !!darkDrift);
    const lightDrift = report.valueDrift.find((d) => d.path === 'theme.color.background.neutral-weak' && d.context === 'theme:-:light');
    assert('value-drift: light-mode default-weak NOT flagged (mode isolation, same path)', !lightDrift);

    /**
     * Rewritten 2026-08-31. These two used to assert brand-scoped drift and
     * alias-prefix normalization against `brand:altitude:default`. The v2
     * restyle DELETED tier-2/brand/altitude/colors.json — altitude is the
     * neutral reference and now overrides nothing — so that context no longer
     * exists and both assertions had gone VACUOUS: passing because there was
     * nothing to compare, not because the comparison worked. southleft is not a
     * substitute (this report covers the default project only, which the
     * brand-scoping assertion below pins).
     *
     * Both mechanisms are still real and still tested, now on Color Scheme
     * tokens where a context genuinely exists.
     */
    const csDrift = report.valueDrift.find((d) => d.path === 'theme.color.background.neutral-strong' && d.context.startsWith('theme:'));
    assert('value-drift: light-mode default-strong flagged (alias target differs)', !!csDrift);

    // alias normalization: figma's collection-prefixed alias form must not
    // read as drift when the target is the same token
    const normalized = report.valueDrift.find((d) => d.path === 'theme.color.background.neutral-default' && d.context.startsWith('theme:'));
    assert('value-drift: prefixed alias NOT flagged (Figma alias prefix normalized away)', !normalized);

    // rename identity
    const rename = report.possibleRenames.find((r) => r.from === 'primitive.typography.font-family.editorial');
    assert('possible-renames: font-family.editorial detected as a rename', !!rename);
    if (rename) assert('possible-renames: renamed to typography.font-family.legacy-editorial', rename.to === 'typography.font-family.legacy-editorial');
    assert('possible-renames: renamed pair excluded from missing-in-figma', !report.missingInFigma.some((e) => e.path === 'primitive.typography.font-family.editorial'));
    assert('possible-renames: renamed pair excluded from missing-in-code', !report.missingInCode.some((e) => e.path === 'typography.font-family.legacy-editorial'));

    // plain add/remove (not renames — values don't match anything on the other side)
    assert('missing-in-figma: opacity.100 (real code token, not mirrored in the fixture)', report.missingInFigma.some((e) => e.path === 'primitive.opacity.100' && e.context === 'primitive:-:default'));
    assert('missing-in-code: opacity.87 (figma-only, no code counterpart)', report.missingInCode.some((e) => e.path === 'opacity.87' && e.context === 'primitive:-:default'));

    // brand scoping symmetry: the default project is "altitude", so
    // Southleft's brand data must not surface in ANY category.
    const asText = JSON.stringify(report);
    assert('brand scoping: southleft brand context absent from the report (default project is altitude)', !asText.includes('brand:southleft'));
  }
}

console.log('\n4. Flat/unscoped export — v0-compatible fallback still works');
{
  const res = run([FLAT_FIXTURE, '--json']);
  assert('exits 1 (rest of the real tree is unmirrored, so it reads as missing-in-figma)', res.status === 1);
  // A parse failure is a named NOT OK, not an uncaught throw: a throw here
  // used to end the run before the summary line, hiding how much had passed.
  let report = null;
  try {
    report = JSON.parse(res.stdout);
  } catch (err) {
    assert(`flat --json output parses (${err.message})`, false);
  }
  if (report) {
    assert('flat mode: space.2 matched cleanly (no value-drift)', !report.valueDrift.some((d) => d.path === 'space.2'));
    assert('flat mode: space.2 not reported missing', !report.missingInFigma.some((e) => e.path === 'space.2'));
    assert('flat mode: everything else the fixture omits is missing-in-figma', report.missingInFigma.length > 0);
  }
}

console.log('\n5. Piped stdout is complete — the CLI flushes before it exits');
{
  // 2026-11-29: the CLI called process.exit() straight after console.log-ing
  // its ~145 KB --json report. A pipe is an asynchronous stdout on macOS, so
  // a piped consumer received exactly one 64 KiB buffer and JSON.parse
  // failed, while the same run redirected to a FILE was complete (Linux CI
  // never saw it: Linux pipes are synchronous). Compare the two directly.
  const piped = run([DRIFT_FIXTURE, '--json']);
  const dir = mkdtempSync(join(tmpdir(), 'figma-drift-'));
  const file = join(dir, 'report.json');
  const fd = openSync(file, 'w');
  spawnSync(process.execPath, [SCRIPT, DRIFT_FIXTURE, '--json'], { stdio: ['ignore', fd, 'ignore'] });
  closeSync(fd);
  const fileBytes = statSync(file).size;
  const pipeBytes = Buffer.byteLength(piped.stdout ?? '');
  rmSync(dir, { recursive: true, force: true });
  assert(`a piped run delivers every byte a file-redirected run writes (pipe ${pipeBytes}, file ${fileBytes})`, fileBytes > 0 && pipeBytes === fileBytes);
  if (fileBytes <= 65536) {
    // Say so rather than pass vacuously: below one buffer a lost flush is invisible.
    console.log(`  NOTE - the report (${fileBytes} B) fits in one 64 KiB pipe buffer, so this run cannot catch a lost flush.`);
  }
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL === 0 ? 0 : 1);
