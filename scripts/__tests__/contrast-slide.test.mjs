#!/usr/bin/env node
/**
 * Self-test for styles/tokens/scripts/model-contrast.mjs: the contrast window
 * slides each layer one rung from wherever its colour scheme puts it, so light
 * cards on `weaker` and dark cards on `@` both move one step (lore
 * decision/surfaces-read-layer-tokens). The CSS build and the DTCG resolver
 * both use it, and check:resolver proves they agree on the real tree.
 */
import { LADDER, slideRung, rungVar, rungOfPath, slidCopy, slides } from '../../libs/al-web-components/styles/tokens/scripts/model-contrast.mjs';

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`  ${cond ? 'ok' : 'FAIL'} - ${label}`);
}
const throws = (fn) => { try { fn(); return false; } catch { return true; } };

ok(LADDER.join() === 'weaker,weak,@,strong,stronger', 'the ladder runs quiet to emphatic');
ok(slideRung('@', 'weak') === 'weak' && slideRung('@', 'strong') === 'strong', 'a dark card on @ slides one rung each way');
ok(slideRung('weak', 'weak') === 'weaker' && slideRung('weak', 'strong') === '@', 'a dark page on weak slides one rung each way');
ok(slideRung('weaker', 'weak') === 'weaker', 'a white light card stays white under weak: the ladder is clamped');
ok(slideRung('weaker', 'strong') === 'weak', 'a white light card steps to weak under strong');
ok(slideRung('stronger', 'strong') === 'stronger', 'the emphatic end is clamped too');
ok(throws(() => slideRung('inverse', 'weak')), 'a name off the ladder is refused, not guessed');
ok(throws(() => slideRung('@', 'default')), 'only weak and strong slide');
ok(rungVar('@') === '--al-semantic-color-background' && rungVar('weaker') === '--al-semantic-color-background-weaker', 'the @ rung has no suffix');
ok(rungOfPath('semantic.color.background.weaker') === 'weaker' && rungOfPath('semantic.color.background.primary') === null, 'only background ladder paths name a rung');
ok(slidCopy('--al-semantic-color-layer-raised', 'strong') === '--al-scheme-color-layer-raised-strong', 'the slid copy is scheme-scoped and named for its mode');
ok(slides({ $extensions: { 'org.altitude.axis': { slide: true } } }) && !slides({ $value: '{x}' }), 'only a marked token slides');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
