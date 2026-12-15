#!/usr/bin/env node
/**
 * Runner for the offline, zero-dependency self-tests under scripts/__tests__/
 * (`pnpm run test:scripts`, the gate-self-test CI job).
 *
 * WHY A RUNNER. `test:scripts` used to be one `&&` chain in package.json, so
 * the first failing file ended the run and every file after it went
 * unreported. On 2026-11-29 a macOS-only stdout truncation in the 13th file
 * silently skipped the last 14, and one red file always hid what else was
 * red. This runs EVERY file, streams its output as before, then names every
 * failure. The exit code is unchanged in meaning: 0 only if every file passed.
 *
 * WHAT IT RUNS. `SUITE` below, in order: an explicit list, not a glob, because
 * the job deliberately skips `pnpm install` and some self-tests here need
 * dependencies or a known-open fix. Every other `*.test.mjs` in this directory
 * must be in `RUN_ELSEWHERE` with the reason; one that is in neither list is
 * NAMED at the end (never silently never run). Add a new self-test to `SUITE`.
 *
 * Children run on THIS Node (`process.execPath`), so the repo's Node pin
 * reaches every file whatever `node` resolves to on PATH.
 *
 * Run: node scripts/__tests__/run-script-tests.mjs
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');

/** The suite, in the order the old `&&` chain ran it. */
const SUITE = [
  'parity-receipt.test.mjs',
  'pinned-nodes.test.mjs',
  'figma-conventions.test.mjs',
  'visual-facts.test.mjs',
  'drift-mutations.test.mjs',
  'reconcile-eval.test.mjs',
  'direction-eval.test.mjs',
  'curation-eval.test.mjs',
  'trajectory.test.mjs',
  'judgement-ledger.test.mjs',
  'trap-index.test.mjs',
  'vision-calibration.test.mjs',
  'check-figma-drift.test.mjs',
  'component-check.test.mjs',
  'check-doc-anchors.test.mjs',
  'validate-usage.test.mjs',
  'check-api-vocabulary.test.mjs',
  'check-cem-render.test.mjs',
  'run-gates.test.mjs',
  'component-evidence.test.mjs',
  'check-context-budget.test.mjs',
  'canvas-projection.test.mjs',
  'code-connect.test.mjs',
  'metadata-ops.test.mjs',
  'measurement-plan.test.mjs',
  'adopt-vrt-baselines.test.mjs',
  'canvas-parity.test.mjs',
  'variable-sync-plan.test.mjs',
  'figma-export-adapter.test.mjs',
  'canvas-effect-bindings.test.mjs',
  'loose-variant-cleanup.test.mjs',
  'validate-token-tiers.test.mjs',
  'component-token-proof.test.mjs',
  'token-describe.test.mjs',
  'contrast-slide.test.mjs',
  'token-equivalence.test.mjs',
  'token-legacy.test.mjs',
];

/** Self-tests that live here but run somewhere else, and why. */
const RUN_ELSEWHERE = {
  'cem-literal-types.test.mjs': 'needs the real TypeScript parser (a dependency); runs as test:cem-plugins in the CEM job',
  'check-brand-conformance.test.mjs':
    'fails against the known-open al-header/al-footer public-surface gaps; check:brand-conformance is warning-only',
  'open-pencil-github-oauth.test.mjs': 'runs in .github/workflows/open-pencil.yml',
  'open-pencil-site-access.test.mjs': 'runs in .github/workflows/open-pencil.yml',
  'stylelint-altitude-tiers.test.mjs': 'needs stylelint (a dependency); runs as test:token-lint in the ESLint job',
  'component-tokens.test.mjs': 'needs postcss (a dependency); runs as test:token-lint in the ESLint job',
  'recipe-mixins.test.mjs': 'needs sass (a dependency) to compile the generated mixins; runs as test:token-lint in the ESLint job',
  'token-pipeline-tiers.test.mjs': 'needs style-dictionary (a dependency); runs as test:token-pipeline',
  'recipe-browser.test.mjs': 'needs build:tokens (dist) and Chromium; runs as test:recipes',
  'typography-recipe.test.mjs': 'needs build:tokens (dist) and Chromium; runs as test:recipes',
};

const results = [];
for (const file of SUITE) {
  const started = Date.now();
  const r = spawnSync(process.execPath, [join(HERE, file)], { cwd: ROOT, stdio: 'inherit' });
  results.push({ file, code: r.status, signal: r.signal, error: r.error, ms: Date.now() - started });
}

const unlisted = readdirSync(HERE)
  .filter((f) => f.endsWith('.test.mjs') && !SUITE.includes(f) && !(f in RUN_ELSEWHERE))
  .sort();

const failed = results.filter((r) => r.code !== 0);
const rel = relative(ROOT, HERE).split('\\').join('/');
console.log(`\n== test:scripts — ${results.length - failed.length} of ${results.length} self-test files passed ==`);
for (const r of results) {
  const how = r.error ? `did not start: ${r.error.message}` : r.signal ? `killed by ${r.signal}` : `exit ${r.code}`;
  console.log(`  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${rel}/${r.file}  (${(r.ms / 1000).toFixed(1)}s${r.code === 0 ? '' : `, ${how}`})`);
}
if (unlisted.length) {
  console.log(`\n  NOTE — ${unlisted.length} self-test file(s) in ${rel}/ that NOTHING here runs:`);
  for (const f of unlisted) console.log(`    ${f}  (add it to SUITE, or to RUN_ELSEWHERE with the reason)`);
}
if (failed.length) {
  console.log(`\n${failed.length} self-test file(s) failed: ${failed.map((r) => r.file).join(', ')}`);
}
process.exitCode = failed.length ? 1 : 0;
