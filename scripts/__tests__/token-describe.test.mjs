#!/usr/bin/env node
/**
 * Self-test for scripts/lib/token-describe.mjs on v3 names (TOK-23, #110): the
 * parser feeds the tokens digest, the MCP's token detail and resolver, and the
 * Figma parity specs, so a misread name misleads all four.
 */
import { parseTokenName, ladderKey, inkPair, rungName, findCollapsedLadders } from '../lib/token-describe.mjs';

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`  ${cond ? 'ok' : 'FAIL'} - ${label}`);
}

const p = parseTokenName('al-semantic-color-border');
ok(p.layer === 'semantic' && p.surface === 'border' && p.role === 'neutral' && p.emphasis === '@', 'an unsuffixed v3 colour is the @ rung of the role-less neutral ladder');
const q = parseTokenName('al-semantic-color-background-primary-strong');
ok(q.role === 'primary' && q.emphasis === 'strong', 'role and rung split off a v3 name');
ok(ladderKey('al-semantic-color-border-weak') === 'al-semantic-color-border', 'the neutral ladder key has no role segment');
ok(rungName('al-semantic-color-border', '@') === 'al-semantic-color-border' && rungName('al-semantic-color-border', 'strong') === 'al-semantic-color-border-strong', 'the @ rung has no suffix');
ok(inkPair('al-semantic-color-content-on-danger')?.fill === 'al-semantic-color-background-danger', 'content.on.<role> is the ink for background.<role>');
ok(inkPair('al-semantic-color-content-weak') === null, 'a muted v3 ink is not an on-fill ink');
ok(parseTokenName('al-primitive-color-brand-primary-500').layer === 'primitive', 'a primitive is recognised');
ok(parseTokenName('al-theme-color-content-neutral-default').layer === 'theme', 'v2 names still parse as before');
const collapsed = findCollapsedLadders({
  'al-semantic-color-background-weak': '#f1f0ea',
  'al-semantic-color-background': '#ffffff',
  'al-semantic-color-background-strong': '#f1f0ea',
});
ok(collapsed.length === 1 && collapsed[0].collisions[0].steps.join() === 'weak,strong', 'a v3 ladder whose weak and strong rungs match is reported as collapsed');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
