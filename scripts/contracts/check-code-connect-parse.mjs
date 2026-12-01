#!/usr/bin/env node
/**
 * check-code-connect-parse.mjs — run the REAL Code Connect CLI's `parse` over
 * the generated templates (both labels) and check what it produced. No Figma
 * token, no publish: `parse` only reads the files.
 *
 * `build-code-connect.mjs --check` proves the files are what the contracts
 * derive; this proves the CLI that publishes them accepts every one. The two
 * failed independently before: 80 generated files matched their own gate and
 * zero of them were publishable (legacy parser format, repo-relative include).
 *
 * Checks, per config:
 *   - the CLI exits 0 under --exit-on-unreadable-files
 *   - one doc per template file the config's include matches
 *   - every doc carries the config's label and language
 *   - every doc's figmaNode is a url some contract pins
 *
 * `@figma/code-connect` is deliberately not a dependency: this runs it through
 * `npx -y @figma/code-connect@<CLI_VERSION>` (pinned), or through a local
 * binary with `--cli <path>` (offline, or a CI cache).
 *
 * Usage:
 *   node scripts/contracts/check-code-connect-parse.mjs
 *   node scripts/contracts/check-code-connect-parse.mjs --cli <path to bin/figma>
 *   node scripts/contracts/check-code-connect-parse.mjs --dir <code-connect dir>
 *   node scripts/contracts/check-code-connect-parse.mjs --json-out <file>
 *        # also write a machine-readable result in the figma_publish_code_connect
 *        # dry-run shape ({ dryRun, count, unreadable, exitCode, docs, ... }), which the
 *        # parity scoreboard reads as its `code-connect-dry-run.json` input
 *
 * Exit: 0 all good, 1 a check failed, 2 the CLI could not be run.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { argOf } from '../lib/argv.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLI_VERSION = '2.1.1';
const DIR = resolve(argOf('--dir') ?? join(ROOT, '.altitude', 'code-connect', 'altitude'));
const CLI = argOf('--cli');
const JSON_OUT = argOf('--json-out');
const CONTRACTS = join(ROOT, '.altitude', 'contracts', 'altitude');

const configs = readdirSync(DIR).filter((n) => /^figma\.config\..+\.json$/.test(n)).sort();
if (!configs.length) {
  console.error(`[code-connect:parse] no figma.config.*.json in ${DIR}`);
  process.exit(2);
}

const pinned = new Set(
  readdirSync(CONTRACTS)
    .filter((n) => n.endsWith('.contract.json'))
    .map((n) => JSON.parse(readFileSync(join(CONTRACTS, n), 'utf8')).bindings?.figma?.url)
    .filter(Boolean)
);

const work = mkdtempSync(join(tmpdir(), 'cc-parse-'));
const problems = [];
const parsed = { docs: [], unreadable: 0, exitCode: 0, configs: [] };
try {
  for (const name of configs) {
    const config = JSON.parse(readFileSync(join(DIR, name), 'utf8')).codeConnect ?? {};
    const out = join(work, `${name}.out.json`);
    const args = ['connect', 'parse', '-c', join(DIR, name), '--dir', DIR, '--exit-on-unreadable-files', '--skip-update-check', '-o', out];
    const res = CLI
      ? spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })
      : spawnSync('npx', ['-y', `@figma/code-connect@${CLI_VERSION}`, ...args], { encoding: 'utf8' });
    if (res.error || (res.status !== 0 && !existsSync(out))) {
      console.error(`[code-connect:parse] ${name}: the CLI did not run (${res.error?.message ?? `exit ${res.status}`})`);
      console.error(`${res.stdout ?? ''}${res.stderr ?? ''}`.trim().split('\n').slice(-15).join('\n'));
      process.exit(2);
    }
    if (res.status !== 0) problems.push(`${name}: CLI exit ${res.status}`);
    const docs = JSON.parse(readFileSync(out, 'utf8'));
    const suffixes = (config.include ?? []).map((glob) => glob.replace(/^\*/, ''));
    const files = readdirSync(DIR).filter((n) => suffixes.some((s) => n.endsWith(s)));
    if (docs.length !== files.length) problems.push(`${name}: ${docs.length} doc(s) parsed for ${files.length} template file(s)`);
    for (const doc of docs) {
      const file = String(doc._codeConnectFilePath ?? doc.component).split('/').pop();
      if (doc.label !== config.label) problems.push(`${name}: ${file} has label "${doc.label}", config says "${config.label}"`);
      if (config.language && doc.language !== config.language) problems.push(`${name}: ${file} has language "${doc.language}"`);
      if (!pinned.has(doc.figmaNode)) problems.push(`${name}: ${file} points at ${doc.figmaNode}, which no contract pins`);
    }
    parsed.configs.push({ config: name, label: config.label ?? null, language: config.language ?? null, files: files.length, docs: docs.length, exitCode: res.status });
    parsed.unreadable += Math.max(0, files.length - docs.length);
    parsed.exitCode = Math.max(parsed.exitCode, res.status ?? 1);
    for (const doc of docs) {
      parsed.docs.push({ label: doc.label ?? null, language: doc.language ?? null, component: doc.component ?? null, figmaNode: doc.figmaNode ?? null });
    }
    console.log(`[code-connect:parse] ${name}: ${docs.length} doc(s), label "${config.label}", CLI ${CLI ? 'local' : `@${CLI_VERSION}`} exit ${res.status}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (JSON_OUT) {
  // No timestamp: the same templates give the same bytes.
  const result = {
    tool: 'code-connect:parse',
    cli: CLI ? 'local' : `@figma/code-connect@${CLI_VERSION}`,
    dryRun: true,
    count: parsed.docs.length,
    unreadable: parsed.unreadable,
    exitCode: parsed.exitCode,
    configs: parsed.configs,
    problems,
    docs: parsed.docs.sort((a, b) => `${a.label}\u0000${a.component}`.localeCompare(`${b.label}\u0000${b.component}`)),
  };
  writeFileSync(resolve(JSON_OUT), `${JSON.stringify(result, null, 2)}\n`);
  console.log(`[code-connect:parse] wrote ${JSON_OUT}`);
}

if (problems.length) {
  for (const line of problems) console.error(`  ${line}`);
  console.error(`[code-connect:parse] ${problems.length} problem(s).`);
  process.exit(1);
}
console.log('[code-connect:parse] OK — every template parses under the real CLI, no token needed.');
