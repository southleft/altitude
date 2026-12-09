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
  ok(text.includes('@mixin al-recipe-form-control($hooks: (), $states: ()) {'), 'one mixin per unit, named from its path');
  ok(text.includes('border-radius: -al-recipe-hook($hooks, border-radius, var(--al-recipe-form-control-border-radius, var(--al-semantic-border-radius-control, var(--al-semantic-border-radius))));'), 'reads the slot, then the semantic, then the fallback; @ is dropped from the name');
  ok(!text.includes('@mixin al-recipe-form-control-hover') && text.includes('@each $state in -al-recipe-order($states, (hover))') && text.includes('border-color: var(--al-recipe-form-control-state-hover-border-color, var(--al-semantic-color-border-strong));'), 'a state nests inside its unit (no mixin of its own) and keeps `state` in the slot name');
  ok(text.includes('@mixin al-recipe-form-control-inset($hooks: (), $states: ()) {') && text.includes('outline-offset: -al-recipe-hook($hooks, outline-offset, calc(-1 * var(--al-recipe-form-control-inset-offset, var(--al-semantic-border-width-md))));'), 'a part is its own unit; `property` overrides the slot key and `negate` wraps the chain');
  ok(!/^\s*--al-recipe-[a-z-]+\s*:/m.test(text), 'no slot is ever declared');
}

console.log('\nMortar paths, variants and renamed slots');
{
  const { text, findings } = run({
    form: {
      control: {
        '@': { border: { color: slot('{semantic.color.border.strong}', { property: 'border-color', formerly: '--al-recipe-form-control-border-color-old' }) } },
        selection: {
          background: { color: slot('{semantic.color.transparent.none}', { property: 'background-color' }) },
          checkbox: { $extensions: { 'org.altitude.recipe': { extends: 'recipe.form.control.selection' } }, border: { radius: slot('{semantic.border.radius.xs}', { property: 'border-radius' }) } },
        },
      },
    },
  });
  ok(findings.length === 0, 'Mortar paths are valid recipe source');
  ok(text.includes('var(--al-recipe-form-control-border-color, var(--al-recipe-form-control-border-color-old, var(--al-semantic-color-border-strong)))'), 'a renamed slot reads its new name, then its former name, then the semantic');
  ok(/@mixin al-recipe-form-control-selection-checkbox\(\$hooks: \(\), \$states: \(\)\) \{\n {2}@include al-recipe-form-control-selection\(\$hooks, \$states\);/.test(text), 'a variant (extends) wears its base unit first');
  ok(!text.includes('@mixin al-recipe-form-control-selection-background'), 'a property group (background.color) is never a unit');
}

console.log('\nstate selectors and order');
{
  const { text } = run({
    unit: {
      color: slot('{semantic.color.content.@}'),
      state: {
        hover: { color: slot('{semantic.color.content.strong}') },
        invalid: { color: slot('{semantic.color.content.danger}') },
        disabled: { opacity: slot('{semantic.opacity.disabled}', { property: 'opacity' }) },
      },
    },
  });
  const sass = await import('sass');
  const css = (states) => sass.compileString(`${text}\n.x { @include al-recipe-unit((), ${states}); }`).css.replace(/\s+/g, ' ');
  const plain = css('()');
  ok(plain.indexOf('.x[data-invalid], .x[aria-invalid=true]') > -1 && plain.indexOf('.x:disabled, .x[data-disabled]') > plain.indexOf('.x[data-invalid]'), 'with no $states every state takes its standard attribute selector, in STATE_ORDER');
  const ordered = css('(hover: null, disabled: true, invalid: true)');
  ok(!ordered.includes(':hover') && ordered.indexOf('.x[data-invalid]') < ordered.indexOf('.x[data-disabled]'), '`null` leaves a state out; `true` is the standard selector, and listing a state never reorders it (STATE_ORDER: invalid < disabled)');
}

console.log('\none state order for every recipe');
{
  const { text } = run({
    unit: {
      color: slot('{semantic.color.content.@}'),
      state: {
        disabled: { opacity: slot('{semantic.opacity.disabled}', { property: 'opacity' }) },
        focus: { color: slot('{semantic.color.content.primary}') },
        invalid: { color: slot('{semantic.color.content.danger}') },
        hover: { color: slot('{semantic.color.content.strong}') },
      },
    },
  });
  ok(text.includes('-al-recipe-order($states, (hover, focus, invalid, disabled))'), 'states are written in STATE_ORDER whatever order the recipe authors them in');
  ok(run({ u: { state: { wiggle: { color: slot('{semantic.color.content.@}') } } } }).findings.some((f) => /STATE_ORDER/.test(f.message)), 'a state STATE_ORDER does not place is refused');
}

console.log('\ninvalid slots');
ok(run({ r: { color: slot('{primitive.color.brand.primary.500}') } }).findings.some((f) => /aliases a semantic/.test(f.message)), 'a slot that aliases a primitive is refused');
ok(run({ r: { color: slot('#ff0000') } }).findings.some((f) => /single alias/.test(f.message)), 'a raw value is refused');
ok(run({ r: { color: slot('{semantic.color.border.@}', { fallback: '{primitive.color.neutral.light.0}' }) } }).findings.length === 1, 'a fallback that is not semantic is refused');
ok(run({ r: { x: slot('{semantic.color.border.@}', { property: 'Border Color' }) } }).findings.some((f) => /CSS property/.test(f.message)), 'a property that is not a CSS property name is refused');
ok(run({ r: { a: slot('{semantic.color.border.@}', { property: 'color' }), color: slot('{semantic.color.content.@}') } }).findings.some((f) => /twice/.test(f.message)), 'two slots setting the same property in one mixin are refused');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
