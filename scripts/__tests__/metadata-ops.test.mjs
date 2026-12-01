import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildVariantDescription, buildDescription, summaryOf } from '../contracts/figma/build-metadata-ops.mjs';

const contract = (tag) => JSON.parse(readFileSync(new URL(`../../.altitude/contracts/altitude/${tag}.contract.json`, import.meta.url)));
const describe = (tag, variant) => buildVariantDescription(contract(tag), tag, variant, 'https://example.test/docs');
// Decision #12 (2026-11-29 audit): Tab's axis is Selected (aria-selected), paired to isActive.
assert.match(describe('al-tab', 'State=Focus, Selected=Yes'), /isActive="true"/);
assert.doesNotMatch(describe('al-tab', 'State=Default, Selected=No'), /isActive="(?:true|false)"/);
assert.match(describe('al-combobox', 'Label=Hidden'), /hideLabel="true"/);
assert.doesNotMatch(describe('al-combobox', 'Label=Shown'), /hideLabel="(?:true|false)"/);
assert.match(describe('al-badge', 'Shape=Dot'), /isDot="true"/);
assert.match(describe('al-tab', 'State=Focus, Selected=Yes'), /transient browser interaction/);
assert.match(describe('al-tab', 'Unknown=Something'), /unmapped; this example does not reproduce/);
assert.match(describe('al-banner', 'Dismissible=Yes'), /isDismissible="true"/);
assert.match(describe('al-checkbox', 'State=Error, Checked=Off'), /isError="true"/);
assert.doesNotMatch(describe('al-checkbox', 'State=Error, Checked=Off'), /isChecked="true"/);
assert.match(describe('al-dialog','Footer=Yes'), /slot="footer"/);
assert.doesNotMatch(describe('al-dialog','Footer=No'), /slot="footer"/);
assert.match(describe('al-select','Label=Hidden'), /hideLabel="true"/);
assert.match(describe('al-tooltip','Arrow=Yes, Position=Top'), /hasArrow="true"/);
assert.match(describe('al-menu-item','Role=Expandable'), /isHeader="true" groupId="menu-group"/);
assert.doesNotMatch(describe('al-menu-item','Role=Item'), /isHeader="true"/);
// A default-TRUE boolean is turned off explicitly; leaving it off renders the opposite option.
assert.match(describe('al-tooltip','Arrow=No, Position=Top'), /hasArrow="false"/);
// The false side of an axis two booleans share names both of them, not the last one walked.
assert.match(describe('al-checkbox','State=Default, Checked=Off'), /isChecked \/ isIndeterminate attributes are omitted/);

// The shared set-description schema (also written by build-annotation-ops.mjs). Guidance is passed
// in as data here, so this file still runs without node_modules (no YAML parse).
const guidance = {
  purpose: 'Fallback purpose paragraph used only when the CEM description is a stub.',
  whenToUse: ['The control performs an action in the current page. More detail follows here.'],
  whenNotToUse: [{ text: 'The control only navigates to another page. More detail.', instead: 'link' }],
};
const desc = buildDescription(contract('al-button'), 'https://example.test/docs', guidance);
const lines = desc.split('\n');
assert.ok(lines.indexOf('Props') < lines.indexOf('When to use'), 'props precede the recognised headings');
assert.ok(lines.indexOf('When not to use') < lines.indexOf('Accessibility'), 'accessibility is last');
assert.match(desc, /^- The control performs an action in the current page\.$/m, 'guidance cut to its first sentence');
assert.match(desc, /Use al-link instead\./);
assert.doesNotMatch(buildDescription(contract('al-theme'), 'https://example.test/docs'), /\bundefined\b/);
assert.equal(summaryOf({ description: 'Component: al-x\n\nReal lead.\nStill lead.\n\nSecond paragraph.' }), 'Real lead. Still lead.');
assert.equal(summaryOf({ description: 'Component: al-x' }, guidance), guidance.purpose);
console.log('metadata-ops: selected, hidden, dot, transient, unmapped, default-true and shared-axis variants, and the description schema verified');
