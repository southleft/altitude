#!/usr/bin/env node
/**
 * check-token-equivalence.mjs — the zero-visual-change gate for the token
 * restructure (TOK-03, southleft/altitude#90).
 *
 * Re-measures every `--al-*` custom property in Chromium
 * (capture-computed-tokens.mjs) and compares against the tracked baseline
 * .altitude/baselines/tokens/computed.json, captured before the first rename:
 *
 *   DRIFT        an old name computes to something else than it did
 *   EQUIVALENCE  a renamed pair in .altitude/token-rename-map.json computes to
 *                two different values, in any project x scheme x nesting x
 *                axis context
 *
 * Intended differences are declared in .altitude/token-equivalence-allowlist.json
 * ({ name, project?, scheme?, axis?, mode?, reason }) or by `intendedChange` on
 * the rename-map entry. An allowlist entry that matches nothing fails the gate:
 * a stale exemption is a hole.
 *
 * Until the new names are emitted (TOK-04 onward) there is nothing to pair, and
 * the gate says so — EQUIVALENCE NOT RUN — rather than reporting a pass.
 *
 * Needs: build:tokens, Playwright's Chromium. Exit 1 on any drift or mismatch.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture, BASELINE } from './capture-computed-tokens.mjs';
import { compare } from './equivalence.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

if (!fs.existsSync(BASELINE)) {
  console.error('check:token-equivalence: no baseline. Run: node libs/al-web-components/styles/scripts/migrate-v3/capture-computed-tokens.mjs --write');
  process.exit(1);
}
const allow = read('.altitude/token-equivalence-allowlist.json').allow;
const missingReason = allow.filter((a) => !a.reason);
const r = compare({
  baseline: JSON.parse(fs.readFileSync(BASELINE, 'utf8')),
  current: await capture(),
  renameMap: read('.altitude/token-rename-map.json'),
  allow,
});

const show = (rows, fmt) => {
  for (const x of rows.slice(0, 25)) console.error('  ' + fmt(x));
  if (rows.length > 25) console.error(`  …and ${rows.length - 25} more`);
};
console.log(`check:token-equivalence: drift ${r.drift.length}, pair mismatches ${r.mismatch.length}`);
console.log(
  r.compared === 0
    ? '  EQUIVALENCE NOT RUN — no renamed token is emitted yet, so no pair could be compared.'
    : `  ${r.compared} pair comparisons; ${r.notComparable} not comparable (new name not emitted in that context).`,
);
show(r.drift, (x) => `DRIFT ${x.key} ${x.name}: ${x.was} -> ${x.now}`);
show(r.mismatch, (x) => `MISMATCH ${x.key} ${x.old} (${x.was}) != ${x.new} (${x.now})`);
show(r.unusedAllow, (x) => `STALE ALLOWLIST ENTRY ${x.name}: matches nothing`);
show(missingReason, (x) => `ALLOWLIST ENTRY WITHOUT A REASON ${x.name}`);
process.exit(r.drift.length || r.mismatch.length || r.unusedAllow.length || missingReason.length ? 1 : 0);
