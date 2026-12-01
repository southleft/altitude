// Fixture: VALID Lit bindings. Every usage here is correct and the validator must report ZERO
// violations for this file (scripts/__tests__/validate-usage.test.mjs scans it explicitly).
//
// Plain .mjs, not .ts, on purpose: the library's tsconfig includes every .ts under
// libs/al-web-components and EMITS declarations into dist/, which is shipped. The scanner reads
// tags the same way in either file type; Lit components themselves are .ts.
//
// Each shape below once broke the tag scanner. A regex that balanced one level of braces read the
// `>` of an arrow function as the end of the tag, and split an unquoted `${…}` at its first space,
// so `<al-menu @onMenuItemSelect=${(e) => pick(e.detail.value)}>` reported ERR_UNKNOWN_ATTRIBUTE
// "pick(e.detail.value)}" with the fix "Remove the attribute" — telling a self-healing agent to
// delete a valid event binding. AGENTS.md's own kebab-menu recipe has exactly this shape.
import { html } from 'lit';

const rows = [{ sku: 'USB-C dock', qty: 4 }];
const pick = (value) => value;
const go = (options) => options;

// An event binding whose handler is an arrow function.
export const menu = html`
  <al-menu @onMenuItemSelect=${(e) => pick(e.detail.value)}>
    <al-menu-item>Edit</al-menu-item>
  </al-menu>
`;

// A property binding to an arrow function, and an event binding with a block body, a comparison
// and a nested object literal (three levels of braces).
export const button = html`
  <al-button .label=${() => 'Save changes'} @click=${(e) => { if (e.detail > 1) { go({ a: { b: 1 } }); } }}>
    Save
  </al-button>
`;

// Property bindings to array/object literals containing spaces, strings and spreads.
export const table = html`
  <al-table
    caption="Stock levels"
    .columns=${[{ key: 'sku', label: 'SKU' }, { key: 'qty', label: 'On hand' }]}
    .data=${rows.map((r) => ({ ...r, qty: r.qty > 0 ? r.qty : 0 }))}
  ></al-table>
`;

// A quoted binding whose expression contains the quote character, and a template literal inside
// an expression.
export const quoted = html`
  <al-button label="${['Open', 'menu'].join(' ')}" @click="${() => go("menu")}">Menu</al-button>
  <al-badge variant=${rows.length > 10 ? 'warning' : 'success'}>${`${rows.length} items`}</al-badge>
`;

// A handler body holding a lone quote: an apostrophe in a comment and in a regex. A quote that
// does not close on its line is an ordinary character, not the end of the scan; when it was, the
// `>` of `=>` ended the tag and the attributes after the handler went unchecked.
export const commented = html`
  <al-button @click=${() => {
    // don't double-submit
    if (/^[a-z']+$/.test('ok')) go({ once: true });
  }} variant="secondary">Submit</al-button>
`;
