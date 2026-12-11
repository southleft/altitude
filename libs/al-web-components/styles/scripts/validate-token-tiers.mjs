#!/usr/bin/env node
/**
 * validate-token-tiers.mjs — runs the tier rules over the real token tree
 * (TOK-02, southleft/altitude#89). The rules are in lib/validate-tiers.mjs;
 * the lists they check against are in .altitude/token-grammar.json.
 *
 *   node libs/al-web-components/styles/scripts/validate-token-tiers.mjs            exit 1 on any finding
 *   node libs/al-web-components/styles/scripts/validate-token-tiers.mjs --report   counts per check, exit 0
 *   … --check <name>      print the findings of one check
 *   … --json              machine-readable result
 *   … --write-baseline    rewrite .altitude/baselines/tokens/tier-findings.json
 *   … --no-regress        exit 1 if any check has MORE findings than the baseline
 *
 * `--no-regress` is how the gate is useful before the migration finishes: the
 * v2 tree fails most checks by design, and the count per check may only go
 * down. TOK-24 (#111) drops the baseline and makes zero the bar.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, CHECKS } from './lib/validate-tiers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const TREE = path.join(ROOT, 'libs/al-web-components/styles/tokens');
const GRAMMAR = path.join(ROOT, '.altitude/token-grammar.json');
const BASELINE = path.join(ROOT, '.altitude/baselines/tokens/tier-findings.json');

function readTree(dir, rel = '') {
  const out = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!rel && !e.name.startsWith('tier-')) continue; // the package's own files (package.json, scripts/) are not tokens
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) Object.assign(out, readTree(path.join(dir, e.name), r));
    else if (e.name.endsWith('.json')) out[r] = JSON.parse(fs.readFileSync(path.join(dir, e.name), 'utf8'));
  }
  return out;
}

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const only = argv.includes('--check') ? argv[argv.indexOf('--check') + 1] : null;
if (only && !CHECKS.includes(only)) {
  console.error(`check:token-tiers: unknown check "${only}". Known: ${CHECKS.join(', ')}`);
  process.exit(2);
}

const result = validate({ files: readTree(TREE), grammar: JSON.parse(fs.readFileSync(GRAMMAR, 'utf8')) });
const total = result.findings.length;

if (has('--json')) {
  console.log(JSON.stringify(result, null, 2));
  process.exit(has('--report') || total === 0 ? 0 : 1);
}

if (has('--write-baseline')) {
  const body = { $comment: 'Findings per check on the pre-migration tree. check:token-tiers --no-regress fails when a count rises. Rewritten only by --write-baseline, and only downward on purpose.', counts: result.counts, notRun: result.notRun };
  fs.writeFileSync(BASELINE, JSON.stringify(body, null, 2) + '\n');
  console.log(`check:token-tiers: baseline written (${total} findings)`);
  process.exit(0);
}

console.log(`check:token-tiers: ${result.tokens} tokens in ${result.files} files`);
for (const c of CHECKS) {
  const n = result.counts[c];
  const state = c in result.notRun ? `NOT RUN  ${result.notRun[c]}` : n === 0 ? 'ok' : `${n} finding(s)`;
  console.log(`  ${c.padEnd(20)} ${state}`);
}

if (only) {
  for (const f of result.findings.filter((x) => x.check === only)) console.log(`  ${f.file || '(tree)'} :: ${f.path}\n      ${f.message}`);
} else if (!has('--report') && !has('--no-regress')) {
  for (const f of result.findings.slice(0, 40)) console.log(`  [${f.check}] ${f.file || '(tree)'} :: ${f.path} — ${f.message}`);
  if (total > 40) console.log(`  …and ${total - 40} more (use --check <name>)`);
}

if (has('--no-regress')) {
  if (!fs.existsSync(BASELINE)) {
    console.error('check:token-tiers: no baseline. Run with --write-baseline.');
    process.exit(1);
  }
  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8')).counts;
  const worse = CHECKS.filter((c) => result.counts[c] > (base[c] ?? 0));
  const better = CHECKS.filter((c) => result.counts[c] < (base[c] ?? 0));
  for (const c of worse) console.error(`  REGRESSED ${c}: ${base[c] ?? 0} -> ${result.counts[c]}`);
  for (const c of better) console.log(`  improved  ${c}: ${base[c]} -> ${result.counts[c]} (run --write-baseline to keep it)`);
  process.exit(worse.length ? 1 : 0);
}

process.exit(has('--report') || total === 0 ? 0 : 1);
