#!/usr/bin/env node
/**
 * Self-test for libs/al-web-components/styles/scripts/lib/component-token-proof.mjs (TOK-22, #109):
 * each proof assertion fails on a seeded defect and passes the sound case.
 */
import { deadNames, lostLegacyHooks, declaredHooks, judgeHook, snapshotDiff, sameValue } from '../../libs/al-web-components/styles/scripts/lib/component-token-proof.mjs';

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`  ${cond ? 'ok' : 'FAIL'} - ${label}`);
}
const manifest = {
  components: {
    chip: {
      hooks: [
        { name: '--al-component-chip-background', property: 'background-color', legacyHooks: ['--al-chip-background'] },
        { name: '--al-component-chip-width', property: 'width', legacyHooks: ['--al-chip-width'] },
      ],
    },
  },
};
const good = '.a{background-color:var(--al-component-chip-background, var(--al-chip-background, red))} .b{width:var(--al-component-chip-width, calc(var(--al-chip-width) * 2))}';

console.log('\n3 no dead names');
let r = deadNames(manifest, good);
ok(!r.unread.length && !r.unlisted.length, 'a manifest that matches the build passes');
r = deadNames(manifest, good.replace('--al-component-chip-width', '--al-component-chip-wide'));
ok(r.unread.includes('chip: --al-component-chip-width') && r.unlisted.includes('--al-component-chip-wide'), 'a hook renamed in the build is unread AND unlisted');

console.log('\n4 legacy hooks');
ok(!lostLegacyHooks(manifest, good).length, 'a v2 hook inside the chain (calc included) passes');
ok(lostLegacyHooks(manifest, good.replace('var(--al-chip-background, red)', 'red')).length === 1, 'a chain that dropped its v2 hook fails');

console.log('\n6 themes do not set hooks');
ok(!declaredHooks(':root{--al-semantic-x:1px}').length, 'a bundle without hooks passes');
ok(declaredHooks(':root{--al-component-chip-background: red}')[0] === '--al-component-chip-background', 'a bundle declaring a hook fails');

console.log('\n2 reads where it claims, nothing else');
const before = { a: { 'background-color': 'rgb(9, 9, 9)', color: 'rgb(0, 0, 0)', 'border-top-color': 'rgb(0, 0, 0)' } };
let j = judgeHook('background-color', before, { a: { ...before.a, 'background-color': 'rgb(1, 2, 3)' } }, 'rgb(1, 2, 3)');
ok(j.took && !j.stray.length, 'the hook moved its own property only');
j = judgeHook('background-color', before, { a: { ...before.a, 'background-color': 'rgb(1, 2, 3)', color: 'rgb(1, 2, 3)' } }, 'rgb(1, 2, 3)');
ok(j.took && j.stray.length === 1, 'a hook that also moves another property fails');
j = judgeHook('background-color', before, before, 'rgb(1, 2, 3)');
ok(!j.took, 'a hook that moves nothing has not taken effect');
j = judgeHook('color', before, { a: { ...before.a, color: 'rgb(1, 2, 3)', 'border-top-color': 'rgb(1, 2, 3)' } }, 'rgb(1, 2, 3)');
ok(j.took && !j.stray.length, 'a currentColor edge following the text colour is a consequence, not a stray');
j = judgeHook('color', before, { a: { ...before.a, color: 'rgb(1, 2, 3)', 'border-top-color': 'rgb(7, 7, 7)' } }, 'rgb(1, 2, 3)');
ok(j.stray.length === 1, '…but an edge moving to some other colour is a stray');

console.log('\n1 zero change');
ok(!snapshotDiff({ a: { width: '124.375px' } }, { a: { width: '124.39px' } }).length, 'sub-pixel text metrics within 0.05px are equal');
ok(snapshotDiff({ a: { color: 'rgb(1, 2, 3)' } }, { a: { color: 'rgb(0, 0, 0)' } }).length === 1, 'a changed value with hooks unset fails');
ok(!sameValue('10px', '10.2px'), 'a 0.2px difference is a difference');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
