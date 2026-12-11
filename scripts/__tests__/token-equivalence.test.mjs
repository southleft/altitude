#!/usr/bin/env node
/**
 * Self-test for libs/al-web-components/styles/scripts/migrate-v3/equivalence.mjs (TOK-03, #90). Plain node.
 * The comparison is pure, so each case seeds one defect into a small capture
 * and asserts the gate names it. No browser: the capture itself is exercised
 * by check:token-equivalence, which needs a token build.
 *
 * Run: node scripts/__tests__/token-equivalence.test.mjs
 */
import { compare, parseKey, valueIn, norm } from '../../libs/al-web-components/styles/scripts/migrate-v3/equivalence.mjs';

let PASS = 0;
let FAIL = 0;
function ok(cond, label) {
  if (cond) PASS += 1;
  else FAIL += 1;
  console.log(`  ${cond ? 'ok' : 'NOT OK'} - ${label}`);
}

const K = ['a|dark|root|-', 'a|light|root|-', 'a|light|nested|-', 'a|dark|root|motion=expressive'];
const baseline = () => ({
  contexts: [...K],
  base: { a: { '--al-theme-x': '#111', '--al-theme-dur': '0.2s' } },
  delta: { 'a|light|root|-': { '--al-theme-x': '#eee' }, 'a|light|nested|-': { '--al-theme-x': '#eee' } },
});
const map = (extra = {}) => ({
  entries: {
    '--al-theme-x': { status: 'renamed', new: '--al-semantic-x' },
    '--al-theme-dur': { status: 'renamed', new: '--al-semantic-dur', ...extra },
    '--al-color-p': { status: 'private', new: null },
  },
});
/** A current capture where every renamed pair is emitted and equal. */
const migrated = () => {
  const c = baseline();
  c.base.a['--al-semantic-x'] = '#111';
  c.base.a['--al-semantic-dur'] = '0.2s';
  for (const k of ['a|light|root|-', 'a|light|nested|-']) c.delta[k]['--al-semantic-x'] = '#eee';
  return c;
};

console.log('\nhelpers');
ok(parseKey('a|dark|nested|motion=expressive').mode === 'expressive' && parseKey('a|dark|root|-').axis === null, 'context keys parse');
ok(valueIn(baseline(), 'a|light|root|-', '--al-theme-x') === '#eee' && valueIn(baseline(), 'a|dark|root|-', '--al-theme-x') === '#111', 'a delta overrides the base');
ok(norm(' RGB(0,  0, 0) ') === 'rgb(0, 0, 0)', 'values are normalised before comparing');

console.log('\nbefore the migration');
{
  const r = compare({ baseline: baseline(), current: baseline(), renameMap: map() });
  ok(r.drift.length === 0 && r.mismatch.length === 0, 'an unchanged capture has no findings');
  ok(r.compared === 0 && r.notComparable > 0, 'with no new names emitted, zero pairs are compared (reported as NOT RUN by the CLI)');
}

console.log('\ndrift');
{
  const cur = baseline();
  cur.base.a['--al-theme-x'] = '#222';
  const r = compare({ baseline: baseline(), current: cur, renameMap: map() });
  ok(r.drift.some((d) => d.name === '--al-theme-x' && d.key === 'a|dark|root|-'), 'an old name whose value changed is drift');
  const gone = baseline();
  gone.contexts.pop();
  ok(compare({ baseline: baseline(), current: gone, renameMap: map() }).drift.some((d) => d.name === '(context)'), 'a context that disappeared is drift');
  const removed = baseline();
  delete removed.base.a['--al-theme-dur'];
  ok(compare({ baseline: baseline(), current: removed, renameMap: map() }).drift.some((d) => d.name === '--al-theme-dur'), 'an old name that now computes to nothing is drift (e.g. a var() to a name nothing declares)');
  const m2 = map();
  m2.entries['--al-theme-dur'] = { status: 'removed', reason: 'x' };
  ok(compare({ baseline: baseline(), current: removed, renameMap: m2 }).drift.length === 0, '…unless the rename map removed it on purpose');
}

console.log('\nequivalence');
{
  let r = compare({ baseline: baseline(), current: migrated(), renameMap: map() });
  ok(r.mismatch.length === 0 && r.compared === 8, 'equal pairs in every context pass');
  const wrong = migrated();
  wrong.base.a['--al-semantic-x'] = '#999';
  r = compare({ baseline: baseline(), current: wrong, renameMap: map() });
  ok(r.mismatch.some((m) => m.old === '--al-theme-x' && m.key === 'a|dark|root|-'), 'a wrong alias is a mismatch');
  const nested = migrated();
  delete nested.delta['a|light|nested|-']['--al-semantic-x'];
  r = compare({ baseline: baseline(), current: nested, renameMap: map() });
  ok(r.mismatch.length === 1 && r.mismatch[0].key === 'a|light|nested|-', 'a new name that fails to flip in a nested scheme is a mismatch in exactly that context');
}

console.log('\nintended changes');
{
  const cur = migrated();
  cur.delta['a|dark|root|motion=expressive'] = { '--al-semantic-dur': '0.6s' };
  let r = compare({ baseline: baseline(), current: cur, renameMap: map() });
  ok(r.mismatch.length === 1, 'an undeclared difference under motion=expressive fails');
  r = compare({ baseline: baseline(), current: cur, renameMap: map({ intendedChange: 'follows the axis' }) });
  ok(r.mismatch.length === 0, 'intendedChange on the rename-map entry covers motion=expressive');
  const other = migrated();
  other.base.a['--al-semantic-dur'] = '0.9s';
  r = compare({ baseline: baseline(), current: other, renameMap: map({ intendedChange: 'follows the axis' }) });
  ok(r.mismatch.length > 0, 'intendedChange does not cover other contexts');
  const allow = [{ name: '--al-theme-dur', axis: 'motion', mode: 'expressive', reason: 'x' }];
  r = compare({ baseline: baseline(), current: cur, renameMap: map(), allow });
  ok(r.mismatch.length === 0 && r.unusedAllow.length === 0, 'an allowlist entry scoped to the context covers it');
  r = compare({ baseline: baseline(), current: migrated(), renameMap: map(), allow });
  ok(r.unusedAllow.length === 1, 'an allowlist entry that matches nothing is reported as stale');
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL === 0 ? 0 : 1);
