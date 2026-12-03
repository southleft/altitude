#!/usr/bin/env node
/**
 * Self-test for scripts/tokens/lib/recipes.mjs (TOK-13, #100): the generated
 * mixin shape, and every invalid slot the generator must refuse.
 */
import { renderRecipeMixins } from '../tokens/lib/recipes.mjs';

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`  ${cond ? 'ok' : 'FAIL'} - ${label}`);
}
const slot = ($value, recipe = {}) => ({ $value, $type: 'other', $extensions: { 'org.altitude.token': { cssType: 'other' }, 'org.altitude.recipe': recipe } });
const run = (recipe) => renderRecipeMixins({ 'tier-03-recipe/x.json': { recipe } });

console.log('\nmixin shape');
{
  const { text, findings } = run({
    'form-control': {
      'border-radius': slot('{semantic.border.radius.control}', { fallback: '{semantic.border.radius.@}' }),
      'background-color': slot('{semantic.color.background.@}'),
      state: { hover: { 'border-color': slot('{semantic.color.border.strong}') } },
      inset: { offset: slot('{semantic.border.width.md}', { property: 'outline-offset', negate: true }) },
    },
  });
  ok(findings.length === 0, 'a valid recipe has no findings');
  ok(text.includes('@mixin al-recipe-form-control($hooks: ()) {'), 'one mixin per object that holds slots, named from its path');
  ok(text.includes('border-radius: -al-recipe-hook($hooks, border-radius, var(--al-recipe-form-control-border-radius, var(--al-semantic-border-radius-control, var(--al-semantic-border-radius))));'), 'reads the slot, then the semantic, then the fallback; @ is dropped from the name');
  ok(text.includes('@mixin al-recipe-form-control-hover($hooks: ()) {') && text.includes('border-color: -al-recipe-hook($hooks, border-color, var(--al-recipe-form-control-state-hover-border-color, var(--al-semantic-color-border-strong)));'), '`state` is dropped from the mixin name but kept in the slot name');
  ok(text.includes('outline-offset: -al-recipe-hook($hooks, outline-offset, calc(-1 * var(--al-recipe-form-control-inset-offset, var(--al-semantic-border-width-md))));'), '`property` overrides the slot key and `negate` wraps the chain');
  ok(!/^\s*--al-recipe-[a-z-]+\s*:/m.test(text), 'no slot is ever declared');
}

console.log('\ninvalid slots');
ok(run({ r: { color: slot('{primitive.color.brand.primary.500}') } }).findings.some((f) => /aliases a semantic/.test(f.message)), 'a slot that aliases a primitive is refused');
ok(run({ r: { color: slot('#ff0000') } }).findings.some((f) => /single alias/.test(f.message)), 'a raw value is refused');
ok(run({ r: { color: slot('{semantic.color.border.@}', { fallback: '{primitive.color.neutral.light.0}' }) } }).findings.length === 1, 'a fallback that is not semantic is refused');
ok(run({ r: { x: slot('{semantic.color.border.@}', { property: 'Border Color' }) } }).findings.some((f) => /CSS property/.test(f.message)), 'a property that is not a CSS property name is refused');
ok(run({ r: { a: slot('{semantic.color.border.@}', { property: 'color' }), color: slot('{semantic.color.content.@}') } }).findings.some((f) => /twice/.test(f.message)), 'two slots setting the same property in one mixin are refused');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
