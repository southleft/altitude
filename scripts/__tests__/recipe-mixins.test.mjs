#!/usr/bin/env node
/**
 * Self-test for libs/al-web-components/styles/tokens/scripts/model-recipe.mjs (TOK-13, #100): the generated
 * mixin shape, and every invalid slot the generator must refuse.
 */
import { renderRecipeMixins } from '../../libs/al-web-components/styles/tokens/scripts/model-recipe.mjs';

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

console.log('\nparts, templates, derived gradient and a recipe axis');
{
  const { recipeAxisModes } = await import('../../libs/al-web-components/styles/tokens/scripts/model-recipe.mjs');
  const surface = (bg, type) => ({
    surface: {
      background: {
        color: slot(`{${bg}}`, { property: 'background-color' }),
        blur: slot('{semantic.effect.background.blur.none}', { property: 'backdrop-filter', template: 'blur({})' }),
        gradient: {
          start: slot('{semantic.color.transparent.none}', { property: false }),
          stop: slot('{semantic.color.transparent.none}', { property: false }),
          angle: slot('{semantic.effect.gradient.angle.@}', { property: false }),
          type: slot(`{semantic.effect.gradient.type.${type}}`, { property: false }),
          shape: slot('{semantic.effect.gradient.shape.@}', { property: false }),
          extent: slot('{semantic.effect.gradient.extent.@}', { property: false }),
          'position-x': slot('{semantic.effect.gradient.position.x.@}', { property: false }),
          'position-y': slot('{semantic.effect.gradient.position.y.@}', { property: false }),
        },
      },
      effect: {
        'box-shadow': slot('{semantic.effect.box-shadow.none}', { property: 'box-shadow', template: '{}, {recipe.surface.effect.box-shadow-inset}' }),
        'box-shadow-inset': slot('{semantic.effect.box-shadow.inset.none}', { property: false }),
      },
    },
  });
  const { text, findings } = run(surface('semantic.color.transparent.none', 'linear'));
  ok(findings.length === 0, 'parts (property: false) and templates are valid recipe source');
  ok(text.includes('@mixin al-recipe-surface(') && !/@mixin al-recipe-surface-background-gradient/.test(text), 'a group inside a property group is never a unit');
  ok(text.includes('backdrop-filter: -al-recipe-hook($hooks, backdrop-filter, (blur(var(--al-recipe-surface-background-blur'), 'a template wraps the chain');
  ok(text.includes('box-shadow: -al-recipe-hook($hooks, box-shadow, (var(--al-recipe-surface-effect-box-shadow, var(--al-semantic-effect-box-shadow-none)), var(--al-recipe-surface-effect-box-shadow-inset'), 'a template reads another slot, parenthesised as one Sass argument');
  ok(!/^\s*(start|stop|angle):/m.test(text) && text.includes('background-image: -al-recipe-hook($hooks, background-image, var(--al-recipe-surface-background-image, linear-gradient('), 'parts are never declared alone; the gradient is derived into background-image');
  const axis = recipeAxisModes({ default: { recipe: surface('semantic.color.transparent.none', 'linear') }, glass: { recipe: surface('semantic.color.layer.raised', 'radial') } }, 'default');
  ok(axis.findings.length === 0, 'a recipe axis whose modes carry the same slots has no findings', JSON.stringify(axis.findings));
  ok(axis.modes.default['--al-recipe-surface-background-color'] === 'initial', 'the default mode declares initial (a reset)');
  ok(axis.modes.glass['--al-recipe-surface-background-color'] === 'var(--al-semantic-color-layer-raised)' && /^radial-gradient\(var\(--al-recipe-surface-background-gradient-shape\)/.test(axis.modes.glass['--al-recipe-surface-background-image']), 'another mode declares its targets and a gradient of its own type, reading its declared parts');
  const missing = recipeAxisModes({ default: { recipe: surface('semantic.color.transparent.none', 'linear') }, bad: { recipe: { surface: { background: { color: slot('{semantic.color.layer.raised}', { property: 'background-color' }) } } } } }, 'default');
  ok(missing.findings.some((f) => /lacks a slot/.test(f.message)), 'a mode that lacks a slot the default has is a finding');
}

console.log('\ntype presets');
{
  const scale = (role, size) => ({
    'font-size': slot(`{semantic.typography.${role}.${size}.font-size}`, { property: 'font-size' }),
    regular: { 'font-weight': slot('{semantic.typography.font-weight.regular}', { property: 'font-weight' }) },
    bold: { 'font-weight': slot('{semantic.typography.font-weight.bold}', { property: 'font-weight' }) },
  });
  const { text, findings } = run({ typography: { body: { lg: scale('body', 'lg') }, heading: { sm: scale('heading', 'sm') } } });
  const mixin = (name) => text.slice(text.indexOf(`@mixin ${name}(`), text.indexOf('\n}', text.indexOf(`@mixin ${name}(`)));
  ok(findings.length === 0, 'a typography recipe has no findings');
  ok(/font-style: normal;[\s\S]*font-size:[\s\S]*font-weight: -al-recipe-hook\(\$hooks, font-weight, var\(--al-recipe-typography-body-lg-regular-font-weight/.test(mixin('al-recipe-typography-body-lg')), 'a preset mixin is the reset, the scale and the default weight');
  ok(mixin('al-recipe-typography-heading-sm-bold').includes('@include al-recipe-typography-heading-sm($hooks, $states, $responsive);'), 'a weight wears its whole preset first');
  ok(/@if \$responsive \{\s*@media all and \(max-width: \$al-breakpoint-md\) \{\s*font-size: var\(--al-recipe-typography-body-lg-font-size/.test(mixin('al-recipe-typography-heading-sm')) && !mixin('al-recipe-typography-body-lg').includes('@media'), 'a preset above the first rung steps down to the rung below, unless $responsive is false');
  ok(text.includes("@use '../variables' as *;"), 'the step-down reads the breakpoint variable');
}

console.log('\ninvalid slots');
ok(run({ r: { color: slot('{primitive.color.brand.primary.500}') } }).findings.some((f) => /aliases a semantic/.test(f.message)), 'a slot that aliases a primitive is refused');
ok(run({ r: { color: slot('#ff0000') } }).findings.some((f) => /single alias/.test(f.message)), 'a raw value is refused');
ok(run({ r: { color: slot('{semantic.color.border.@}', { fallback: '{primitive.color.neutral.light.0}' }) } }).findings.length === 1, 'a fallback that is not semantic is refused');
ok(run({ r: { x: slot('{semantic.color.border.@}', { property: 'Border Color' }) } }).findings.some((f) => /CSS property/.test(f.message)), 'a property that is not a CSS property name is refused');
ok(run({ r: { a: slot('{semantic.color.border.@}', { property: 'color' }), color: slot('{semantic.color.content.@}') } }).findings.some((f) => /twice/.test(f.message)), 'two slots setting the same property in one mixin are refused');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
