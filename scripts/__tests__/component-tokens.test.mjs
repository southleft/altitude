#!/usr/bin/env node
/**
 * Self-test for libs/al-web-components/styles/scripts/lib/component-tokens.mjs (TOK-20, #107): the
 * BEM-derived hook names, what is and is not hooked, and every finding the
 * emitter must raise.
 */
import { transformCss, componentOfPath } from '../../libs/al-web-components/styles/scripts/lib/component-tokens.mjs';

let passed = 0;
let failed = 0;
function ok(cond, label) {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`  ${cond ? 'ok' : 'FAIL'} - ${label}`);
}
const run = (css, overrides) => transformCss(css, { component: 'chip', overrides });
const names = (r) => r.hooks.map((h) => h.name);

console.log('\nnames');
{
  const r = run(`
    .al-c-chip { background-color: var(--al-semantic-color-background); }
    .al-c-chip--primary:hover:not(:active, :disabled) { color: var(--al-semantic-color-content-primary); }
    .al-c-chip__icon { width: var(--al-semantic-size-icon); }
    .al-c-chip.al-is-selected .al-c-chip__label { color: var(--al-semantic-color-content-on-primary); }
    .al-c-chip__label::before { background-color: var(--al-semantic-color-border); }
    :host { gap: var(--al-semantic-space-xs); }
  `);
  ok(names(r).includes('--al-component-chip-background'), 'the block itself: component + property');
  ok(names(r).includes('--al-component-chip-primary-color-hover'), 'variant, then property, then the subject\'s state; :not() is a condition, not a state');
  ok(names(r).includes('--al-component-chip-icon-width'), 'a part is the subject\'s __element');
  ok(names(r).includes('--al-component-chip-label-color-selected'), 'an .al-is-* state on an ancestor still names the state');
  ok(names(r).includes('--al-component-chip-label-before-background'), 'a pseudo-element extends the part');
  ok(names(r).includes('--al-component-chip-gap'), ':host is the block');
  ok(r.css.includes('background-color: var(--al-component-chip-background, var(--al-semantic-color-background))'), 'the authored value is the fallback');
}

console.log('\nwhat is hooked');
{
  const r = run(`
    .al-c-chip { display: var(--al-semantic-x); position: relative; color: red; padding: 4px; }
    .al-c-other { color: var(--al-semantic-color-content); }
    ::slotted(*) { color: var(--al-semantic-color-content); }
    .al-c-chip { width: var(--al-chip-width, auto); }
  `);
  ok(!names(r).some((n) => /display|position/.test(n)), 'mechanism properties are never hooked');
  ok(!r.css.includes('var(--al-component-chip-color, red)') && !names(r).includes('--al-component-chip-padding'), 'a literal value is not hooked (a hook always falls back to a token)');
  ok(names(r).length === 1 && names(r)[0] === '--al-component-chip-width', 'another block and slotted content are not this component\'s parts; a v2 hook value is hooked');
  ok(r.hooks[0].fallbackKind === 'legacy', 'a v2 hook fallback is recorded as legacy');
}

console.log('\nselector lists and overrides');
{
  const r = run(`.al-c-chip:active, .al-c-chip:focus, .al-c-chip:focus-visible { border-color: var(--al-semantic-color-border-primary); }`);
  ok(names(r)[0] === '--al-component-chip-border-color-focus' && r.hooks[0].alsoNamed?.includes('--al-component-chip-border-color-active'), 'a list takes the name most selectors share and records the rest');
  const o = run(`.al-c-chip__input { color: var(--al-semantic-color-content); } .al-c-chip.al-is-error { color: var(--al-semantic-color-content-danger); }`, { parts: { input: 'field' }, states: { error: 'invalid' } });
  ok(names(o).includes('--al-component-chip-field-color') && names(o).includes('--al-component-chip-color-invalid'), 'overrides rename a part and a state');
}

console.log('\nstate attributes');
{
  const r = run(`
    .al-c-chip[data-invalid] { border-color: var(--al-semantic-color-border-danger); }
    .al-c-chip[aria-invalid=true] { color: var(--al-semantic-color-content-danger); }
    .al-c-chip__label[data-selected]:hover:not(:active, [data-disabled]) { color: var(--al-semantic-color-content); }
    .al-c-chip:hover:not([data-highlighted]) { background-color: var(--al-semantic-color-background); }
  `);
  ok(names(r).includes('--al-component-chip-border-color-error') && names(r).includes('--al-component-chip-color-error'), 'data-invalid and aria-invalid name the error state, as .al-is-error does, so a wearer keeps its hook names');
  ok(names(r).includes('--al-component-chip-label-color-hover-selected'), 'an attribute state follows the pseudo-class states, as a class state does');
  ok(names(r).includes('--al-component-chip-background-hover'), 'an attribute inside :not() is a condition, not a state');
  const o = run(`.al-c-chip[data-highlighted] { color: var(--al-semantic-color-content); }`, { states: { highlighted: 'active' } });
  ok(names(o).includes('--al-component-chip-color-active'), 'overrides rename an attribute state too');
}

console.log('\nelement parts (elementParts)');
{
  const css = `.al-c-chip ::slotted(h2) { font-size: var(--al-semantic-typography-heading-sm-font-size); }
.al-c-chip--rich li { padding-block-end: var(--al-semantic-space-2xs); }
.al-c-chip--rich a:hover { color: var(--al-semantic-color-content-primary); }
.al-c-chip--rich li::marker { color: var(--al-semantic-color-content-weak); }
.al-c-chip svg { color: var(--al-semantic-color-content); }`;
  const off = run(css);
  ok(off.hooks.length === 0, 'without elementParts an element subject is not a hook');
  const on = names(run(css, { elementParts: true }));
  ok(on.includes('--al-component-chip-h2-font-size'), 'a slotted element names its part');
  ok(on.includes('--al-component-chip-rich-li-padding-block-end'), 'a descendant under a block variant names the variant and the element');
  ok(on.includes('--al-component-chip-rich-a-color-hover'), 'a state on the element is read');
  ok(on.includes('--al-component-chip-rich-li-marker-color'), 'a pseudo-element joins the part');
  ok(on.includes('--al-component-chip-svg-color'), 'any element under the block is a part once the component opts in');
}

console.log('\nfindings');
{
  let r = run(`.al-c-chip { color: var(--al-component-chip-color, red); }`);
  ok(r.findings.some((f) => f.kind === 'tier4-hook-in-source'), 'a hook written in source fails');
  r = run(`.al-c-chip__a.al-c-chip__b { color: var(--al-semantic-color-content); }`);
  ok(r.findings.some((f) => f.kind === 'ambiguous-part'), 'a subject naming two parts fails');
}

console.log('\npaths');
ok(componentOfPath('/x/libs/al-web-components/components/chip/chip.scss?inline') === 'chip', 'a component stylesheet is recognised, ?inline included');
ok(componentOfPath('/x/libs/al-web-components/styles/main.scss') === null, 'anything else is not');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
