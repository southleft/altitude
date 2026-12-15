#!/usr/bin/env node
/**
 * Self-test for scripts/stylelint/altitude-tiers.mjs (TOK-12, #99): every rule
 * fails on a seeded defect and passes the legal form next to it, so a rule that
 * cannot fail is caught here and not in review.
 */
import stylelint from 'stylelint';
import plugins from '../stylelint/altitude-tiers.mjs';

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`  ${cond ? 'ok' : 'FAIL'} - ${label}`);
}

const config = {
  plugins,
  reportDescriptionlessDisables: true,
  rules: {
    'altitude/primitive-ref': true,
    'altitude/recipe-ref': [true, { allowFiles: ['_recipes\\.scss$'] }],
    'altitude/legacy-token': true,
    'altitude/unknown-component-hook': true,
    'altitude/legacy-typography': [true, { severity: 'warning' }],
  },
};

async function lint(code, codeFilename = 'component.scss') {
  const { results } = await stylelint.lint({ code, codeFilename, config });
  return results[0].warnings.map((w) => ({ rule: w.rule, severity: w.severity, text: w.text }));
}
const has = (w, rule, severity = 'error') => w.some((x) => x.rule === rule && x.severity === severity);

console.log('\nprimitive-ref');
ok(has(await lint('.a { color: var(--al-primitive-color-brand-primary-500); }'), 'altitude/primitive-ref'), 'reading a primitive fails');
ok(!has(await lint(':root { --al-primitive-color-brand-primary-500: #f00; }'), 'altitude/primitive-ref'), 'writing a primitive (a theme) passes');
ok(!(await lint('.a { color: var(--al-semantic-color-content); }')).length, 'reading a semantic token passes');

console.log('\nrecipe-ref');
ok(has(await lint('.a { border-radius: var(--al-recipe-form-control-border-radius); }'), 'altitude/recipe-ref'), 'reading a recipe slot fails');
ok(!has(await lint(':root { --al-recipe-form-control-border-radius: 0; }'), 'altitude/recipe-ref'), 'assigning a recipe slot passes');
ok(!has(await lint('.a { border-radius: var(--al-recipe-form-control-border-radius); }', 'styles/core/mixins/_recipes.scss'), 'altitude/recipe-ref'), 'the generated recipe mixins may read slots');

console.log('\nlegacy-token');
let w = await lint('.a { color: var(--al-theme-color-content-neutral-default); }');
ok(has(w, 'altitude/legacy-token') && w[0].text.includes('--al-semantic-color-content'), 'reading a renamed v2 name fails and names the successor');
ok(has(await lint(':root { --al-theme-space: 4px; }'), 'altitude/legacy-token'), 'writing a v2 name fails (components no longer read it)');
ok(has(await lint('.a { z-index: var(--al-z-index-400); }'), 'altitude/legacy-token'), 'a v2 primitive name fails');
ok(has(await lint('.a { color: var(--al-theme-color-background-inverse-default); }'), 'altitude/legacy-token'), 'a removed v2 name fails');

console.log('\nlegacy-typography');
w = await lint('.a { font: var(--al-theme-typography-body-md); }');
ok(has(w, 'altitude/legacy-typography', 'warning') && !has(w, 'altitude/legacy-token'), 'a typography shorthand is a warning, not a legacy-token error');

console.log('\nunknown-component-hook');
ok(!has(await lint('.x al-button { --al-component-button-primary-background: red; }'), 'altitude/unknown-component-hook'), 'setting a generated hook passes');
ok(has(await lint('.x al-button { --al-component-button-primry-background: red; }'), 'altitude/unknown-component-hook'), 'a misspelt hook fails');

console.log('\nescape hatch');
ok(!(await lint('/* stylelint-disable-next-line altitude/primitive-ref -- fixed art palette */\n.a { color: var(--al-primitive-color-brand-primary-500); }')).length, 'a disable with a reason passes');
w = await lint('/* stylelint-disable-next-line altitude/primitive-ref */\n.a { color: var(--al-primitive-color-brand-primary-500); }');
ok(w.some((x) => /description|reason/i.test(x.text) || x.rule === '--report-descriptionless-disables'), 'a disable without a reason is reported');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
