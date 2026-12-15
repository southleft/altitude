#!/usr/bin/env node
/**
 * Self-test for libs/al-web-components/cli/validate.mjs — the shipped consumer validator.
 *
 * Every rule gets BOTH fixtures: a snippet that must fire it, and a near-miss that must NOT.
 * That asymmetry is the point. The MCP self-heal loop (libs/altitude-mcp/src/lib/prompts.mjs)
 * tells an agent to iterate until the validator reports zero violations, so a false positive
 * is not a cosmetic annoyance — it is an agent that can never finish. Misses are recoverable;
 * unsatisfiable rules are not.
 *
 * Offline, dependency-free, no build: it writes each fixture to a temp file and shells out to
 * the CLI exactly as a consumer would. Run: node scripts/__tests__/validate-usage.test.mjs
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = resolve(REPO, 'libs/al-web-components/cli/validate.mjs');
const WORK = mkdtempSync(join(tmpdir(), 'altitude-validate-test-'));

let PASS = 0;
let FAIL = 0;
const failures = [];
/** Assertions that could not run here. Printed and counted; never a pass. */
const SKIPPED = [];

function assert(desc, cond, extra) {
  if (cond) { console.log(`  ✓ ${desc}`); PASS++; }
  else { console.log(`  ✗ ${desc}${extra ? `\n      ${extra}` : ''}`); FAIL++; failures.push(desc); }
}

let seq = 0;
/** Write `source` to a temp file of the given extension and run the CLI over just that file. */
function run(source, { ext = 'html', args = [] } = {}) {
  const file = join(WORK, `fixture-${seq++}.${ext}`);
  writeFileSync(file, source, 'utf8');
  const r = spawnSync(process.execPath, [CLI, '--json', ...args, file], { encoding: 'utf8' });
  let data;
  try { data = JSON.parse(r.stdout.trim()); } catch { data = null; }
  return { status: r.status, envelope: data, data: data?.data, stderr: r.stderr, file };
}

const codes = (res) => (res.data?.violations ?? []).map((v) => v.code);
const has = (res, code) => codes(res).includes(code);
const detailFor = (res, code) => (res.data?.violations ?? []).find((v) => v.code === code)?.detail ?? '';
const seen = (res) => JSON.stringify(codes(res));

{
  const valid = run('<al-toggle-button ${spread(args)} label="Choose emoji"></al-toggle-button>', { ext: 'ts' });
  assert('Lit element directives are not mistaken for attributes', valid.status === 0, seen(valid));
  const invalid = run('<al-toggle-button ${spread(args)} hallucinated="yes"></al-toggle-button>', { ext: 'ts' });
  assert('a Lit directive does not hide a following invalid attribute', has(invalid, 'ERR_UNKNOWN_ATTRIBUTE'), seen(invalid));
}

/** A positive fixture (must fire `code`) and a negative near-miss (must not). */
function pair(code, positive, negative, opts = {}) {
  const p = run(positive, opts);
  assert(`${code} fires on the violating snippet`, has(p, code), `got ${seen(p)}`);
  const n = run(negative, opts);
  assert(`${code} stays silent on the near-miss`, !has(n, code), `got ${seen(n)}`);
  return { p, n };
}

// ── 0. envelope shape — the MCP wraps this verbatim ─────────────────────────────────────────
console.log('\n==> public JSON envelope');
{
  const r = run('<al-button variant="nope">Go</al-button>');
  assert('envelope carries apiVersion 1', r.envelope?.apiVersion === 1);
  assert('envelope type is validation.result', r.envelope?.type === 'validation.result');
  const v = r.data?.violations?.[0];
  assert('violation carries component/rule/code/fix', Boolean(v?.component && v?.rule && v?.code && v?.fix), JSON.stringify(v));
  assert('violation carries a severity', v?.severity === 'error');
  assert('data still carries passRate/totalUsages/byComponent', typeof r.data?.passRate === 'number'
    && typeof r.data?.totalUsages === 'number' && Boolean(r.data?.byComponent));
  assert('token contract resolved', typeof r.data?.tokenSource === 'string');
}

// ── 1. the case-fold bug — HTML attribute names are case-insensitive ─────────────────────────
console.log('\n==> attribute lookup is case-insensitive (bug fix)');
{
  const lower = run('<al-button isdisabled>Go</al-button>');
  assert('`isdisabled` is NOT reported unknown', !has(lower, 'ERR_UNKNOWN_ATTRIBUTE'), seen(lower));

  const upper = run('<al-button ISDISABLED>Go</al-button>');
  assert('`ISDISABLED` is NOT reported unknown', !has(upper, 'ERR_UNKNOWN_ATTRIBUTE'), seen(upper));

  const canonical = run('<al-button isdisabled="maybe">Go</al-button>');
  assert('a value error on the folded spelling still fires', has(canonical, 'ERR_TYPE_MISMATCH'), seen(canonical));
  assert('the message names the CANONICAL spelling', /isDisabled/.test(detailFor(canonical, 'ERR_TYPE_MISMATCH')),
    detailFor(canonical, 'ERR_TYPE_MISMATCH'));

  const typo = run('<al-button isdisabledd>Go</al-button>');
  assert('a genuine typo is still caught', has(typo, 'ERR_UNKNOWN_ATTRIBUTE'), seen(typo));
}

// ── 2. ERR_UNKNOWN_SLOT (llms.txt rule 3) ────────────────────────────────────────────────────
console.log('\n==> ERR_UNKNOWN_SLOT (rule 3)');

/*
 * SLOT NAMES COME FROM THE BUILT MODULES, not the CEM — the CEM's `slots` array
 * is JSDoc and is incomplete (al-drawer documents one slot while rendering
 * three), which is why the rule reads `dist/`. So it can only fire where
 * `libs/al-web-components/dist/` exists, and the CI job that runs these
 * self-tests deliberately skips both `pnpm install` and the build.
 *
 * Detected, not assumed: ask the validator whether it saw the violation in a
 * snippet that certainly contains one. When it cannot, SKIP BY NAME. A
 * self-test that fails because its subject was never built is reporting on the
 * runner rather than on the code — and a silent skip would be worse, so it is
 * printed and counted separately from passes.
 */
const SLOTS_AVAILABLE = has(
  run('<al-button><al-icon-check slot="bogus"></al-icon-check>Go</al-button>'),
  'ERR_UNKNOWN_SLOT',
);

if (SLOTS_AVAILABLE) {
  pair('ERR_UNKNOWN_SLOT',
    '<al-button><al-icon-check slot="bogus"></al-icon-check>Go</al-button>',
    '<al-button><al-icon-check slot="before"></al-icon-check>Go</al-button>');
} else {
  SKIPPED.push('ERR_UNKNOWN_SLOT: needs libs/al-web-components/dist/ (built modules); not built on this runner');
}
{
  // The CEM documents ONLY al-drawer's default slot, but the component renders header/footer/
  // trigger. Reading slots from the CEM alone reported all three as wrong.
  const drawer = run('<al-drawer><al-button slot="trigger">Open</al-button><al-heading slot="header">Hi</al-heading></al-drawer>');
  assert('a slot the component renders but does not document is accepted', !has(drawer, 'ERR_UNKNOWN_SLOT'), seen(drawer));

  const notAltitude = run('<div><span slot="anything">x</span></div><al-button>Go</al-button>');
  assert('a slot on a non-Altitude parent is not checked', !has(notAltitude, 'ERR_UNKNOWN_SLOT'), seen(notAltitude));

  const named = run('<al-button><al-icon-check slot="bogus"></al-icon-check>Go</al-button>');
  if (SLOTS_AVAILABLE) {
    assert('the message names the declared slots', /before/.test(detailFor(named, 'ERR_UNKNOWN_SLOT')),
      detailFor(named, 'ERR_UNKNOWN_SLOT'));
  }
}

// ── 3. ERR_PHANTOM_TOKEN (llms.txt rule 2) ───────────────────────────────────────────────────
console.log('\n==> ERR_PHANTOM_TOKEN (rule 2)');
pair('ERR_PHANTOM_TOKEN',
  '<al-button style="color: var(--al-semantic-color-content-primary-invented)">Go</al-button>',
  '<al-button style="color: var(--al-semantic-color-content-primary)">Go</al-button>');
{
  const local = run('<style>al-button { --al-local-accent: red; color: var(--al-local-accent); }</style><al-button>Go</al-button>');
  assert('a custom property DECLARED in the same file is readable', !has(local, 'ERR_PHANTOM_TOKEN'), seen(local));

  /*
   * A token that an axis mode file declares rather than the base `:root` build.
   * This used to be a brand-only token (`--al-theme-border-radius-role-surface`),
   * but on v3 brands restate tier-1 ramps and share every semantic name
   * (lore decision/brands-restate-tier-1), so no brand-only token exists. The
   * surface radius moves with the shape axis (tier-02-semantic/axis/shape/), and
   * must still read as real whether the contract comes from dist or from DTCG.
   */
  const axis = run('<style>al-button { border-radius: var(--al-semantic-border-radius-surface); }</style><al-button>Go</al-button>');
  assert('an axis token (declared by a mode file, not the base build) is accepted', !has(axis, 'ERR_PHANTOM_TOKEN'), seen(axis));

  // The v2 typography shorthands are synthesised by the token build from the
  // recipe tier (styles/tokens/scripts/compat-typography.mjs), so only the BUILT token set
  // declares them; with no dist/ there is nothing to accept them against.
  if (existsSync(resolve(REPO, 'libs/al-web-components/dist/css/tokens.json'))) {
    const composite = run('<style>al-button { font: var(--al-theme-typography-body-md); letter-spacing: var(--al-theme-typography-body-md-letter-spacing); }</style><al-button>Go</al-button>');
    assert('composite typography shorthand + sub-property are accepted', !has(composite, 'ERR_PHANTOM_TOKEN'), seen(composite));
  } else {
    SKIPPED.push('composite typography shorthand + sub-property: needs the built token set (dist/css/tokens.json)');
  }

  const quoted = run('Use `var(--al-theme-focus-ring-color)` — it does not exist.\n\n<al-button>Go</al-button>\n', { ext: 'md' });
  assert('a token named inside prose backticks is not a read', !has(quoted, 'ERR_PHANTOM_TOKEN'), seen(quoted));
}

// ── 4. WARN_RAW_VALUE (llms.txt rule 1) ──────────────────────────────────────────────────────
console.log('\n==> WARN_RAW_VALUE (rule 1)');
pair('WARN_RAW_VALUE',
  '<al-button style="background-color: #ff0000">Go</al-button>',
  '<al-button style="background-color: var(--al-theme-color-background-primary-default)">Go</al-button>');
{
  const styleRule = run('<style>al-layout { padding: 24px; }</style><al-layout><al-button>Go</al-button></al-layout>');
  assert('a px length in an Altitude-scoped rule fires', has(styleRule, 'WARN_RAW_VALUE'), seen(styleRule));

  const chrome = run('<style>.page-chrome { padding: 24px; margin-bottom: 44px; color: #333; }</style><al-button>Go</al-button>');
  assert("a consuming page's own chrome rule does not fire", !has(chrome, 'WARN_RAW_VALUE'), seen(chrome));

  const hairline = run('<al-button style="border: 1px solid var(--al-theme-color-border-neutral-default)">Go</al-button>');
  assert('a 1px hairline does not fire', !has(hairline, 'WARN_RAW_VALUE'), seen(hairline));

  const geometry = run('<al-icon style="width: 24px; height: 24px"></al-icon>');
  assert('one-off width/height geometry does not fire', !has(geometry, 'WARN_RAW_VALUE'), seen(geometry));

  const foreignInline = run('<span style="font-size: 14px">label</span><al-button>Go</al-button>');
  assert('an inline style on a non-Altitude element does not fire', !has(foreignInline, 'WARN_RAW_VALUE'), seen(foreignInline));

  const warnOnly = run('<al-button style="background-color: #ff0000">Go</al-button>');
  assert('a raw value is a WARNING, not an error', warnOnly.data.violations.every((v) => v.code !== 'WARN_RAW_VALUE' || v.severity === 'warning'));
}

// ── 5. WARN_HANDROLLED_LAYOUT (llms.txt rule 5) ──────────────────────────────────────────────
console.log('\n==> WARN_HANDROLLED_LAYOUT (rule 5)');
pair('WARN_HANDROLLED_LAYOUT',
  '<div style="display:flex; gap:8px"><al-button>A</al-button><al-button>B</al-button></div>',
  '<al-layout direction="row" gap="md"><al-button>A</al-button><al-button>B</al-button></al-layout>');
{
  const one = run('<div style="display:flex"><al-button>A</al-button></div>');
  assert('a single child is not an arrangement', !has(one, 'WARN_HANDROLLED_LAYOUT'), seen(one));

  const notFlex = run('<div style="display:block"><al-button>A</al-button><al-button>B</al-button></div>');
  assert('a non-flex/grid wrapper does not fire', !has(notFlex, 'WARN_HANDROLLED_LAYOUT'), seen(notFlex));

  const viaClass = run('<style>.row { display: grid; }</style><div class="row"><al-button>A</al-button><al-button>B</al-button></div>');
  assert('a class that sets display:grid fires', has(viaClass, 'WARN_HANDROLLED_LAYOUT'), seen(viaClass));

  const fix = (viaClass.data.violations.find((v) => v.code === 'WARN_HANDROLLED_LAYOUT') ?? {}).fix ?? '';
  assert('the fix points at <al-layout> and its props', /al-layout/.test(fix) && /direction|gap/.test(fix), fix);
}

// ── 6. ERR_MISSING_THEME_HOST (llms.txt rule 4) ──────────────────────────────────────────────
console.log('\n==> ERR_MISSING_THEME_HOST (rule 4)');
const DOC_UNTHEMED = '<!doctype html>\n<html lang="en">\n<body>\n  <al-button>Go</al-button>\n</body>\n</html>\n';
const DOC_THEMED = '<!doctype html>\n<html lang="en">\n<body>\n  <al-theme><al-button>Go</al-button></al-theme>\n</body>\n</html>\n';
pair('ERR_MISSING_THEME_HOST', DOC_UNTHEMED, DOC_THEMED);
{
  const fragment = run('<al-layout direction="row"><al-button>A</al-button><al-heading>B</al-heading></al-layout>');
  assert('an inner fragment (the usual MCP snippet) does not fire', !has(fragment, 'ERR_MISSING_THEME_HOST'), seen(fragment));

  const prose = run('// the trigger dropped focus to <body> (WCAG 2.4.3)\nexport const t = html`<al-button>Go</al-button>`;\n', { ext: 'ts' });
  assert('prose mentioning <body> is not a document', !has(prose, 'ERR_MISSING_THEME_HOST'), seen(prose));

  const reads = run('if (globalThis.alAutoRegistry === true) { register(); }\nexport const t = html`<al-button>Go</al-button>`;\n', { ext: 'ts' });
  assert('READING the registry flag is not owning registration', !has(reads, 'ERR_MISSING_THEME_HOST'), seen(reads));
}

// ── 7. WARN_MIXED_REGISTRATION (llms.txt rule 6) ─────────────────────────────────────────────
console.log('\n==> WARN_MIXED_REGISTRATION (rule 6)');
pair('WARN_MIXED_REGISTRATION',
  '<script>window.alAutoRegistry = true;</script>\n<script type="module">\nimport { ALButton } from "@southleft/al-react";\n</script>\n<al-theme><al-button>Go</al-button></al-theme>\n',
  '<script>window.alAutoRegistry = true;</script>\n<script type="module">\nimport "@southleft/al-web-components/components/button";\n</script>\n<al-theme><al-button>Go</al-button></al-theme>\n');
{
  const versioned = run('<script>window.alAutoRegistry = true;</script>\n<script type="module">\nregisterAltitude({ mode: "versioned" }, [["al-button", ALButton]]);\n</script>\n<al-theme><al-button>Go</al-button></al-theme>\n');
  assert('flag + registerAltitude({mode:"versioned"}) fires', has(versioned, 'WARN_MIXED_REGISTRATION'), seen(versioned));

  const versionedOnly = run('<script type="module">\nregisterAltitude({ mode: "versioned" }, [["al-button", ALButton]]);\n</script>\n<al-theme><al-button>Go</al-button></al-theme>\n');
  assert('the versioned path ALONE does not fire', !has(versionedOnly, 'WARN_MIXED_REGISTRATION'), seen(versionedOnly));

  const readme = 'Before: the fixture relied on `window.alAutoRegistry = true`.\n'
    + 'After: it calls `registerAltitude({mode: "versioned"})` per subtree.\n\n'
    + '<al-theme><al-button>Go</al-button></al-theme>\n';
  const doc = run(readme, { ext: 'md' });
  assert('a README describing both paths does not fire', !has(doc, 'WARN_MIXED_REGISTRATION'), seen(doc));
}

// ── 8. ERR_A11Y_NAME (component guidance) ───────────────────────────────────────────────────
console.log('\n==> ERR_A11Y_NAME (al-button guidance)');
pair('ERR_A11Y_NAME',
  '<al-button hideText><al-icon-check slot="before"></al-icon-check></al-button>',
  '<al-button hideText label="Mark complete"><al-icon-check slot="before"></al-icon-check></al-button>');
{
  const ariaLabel = run('<al-button hideText aria-label="Mark complete"><al-icon-check slot="before"></al-icon-check></al-button>');
  assert('aria-label satisfies the obligation', !has(ariaLabel, 'ERR_A11Y_NAME'), seen(ariaLabel));

  const plain = run('<al-button>Mark complete</al-button>');
  assert('a button with visible text does not fire', !has(plain, 'ERR_A11Y_NAME'), seen(plain));

  const off = run('<al-button hideText="false">Mark complete</al-button>');
  assert('hideText="false" does not fire', !has(off, 'ERR_A11Y_NAME'), seen(off));

  const jsx = 'import { ALButton } from "@southleft/al-react";\nexport const X = () => <ALButton hideText label={t("close")} />;\n';
  const dyn = run(jsx, { ext: 'jsx' });
  assert('a dynamically bound label satisfies the obligation', !has(dyn, 'ERR_A11Y_NAME'), seen(dyn));

  /*
   * DEFAULT-SLOT TEXT IS A NAME. `hideText` renders `al-u-is-vishidden` on the text
   * span - visually hidden, still in the accessibility tree - so a button whose only
   * naming is that text IS named. The rule used to ignore content entirely and fire on
   * attributes alone, which contradicted the guidance it cites and misfired on three
   * real story usages (drawer's "Toggle Drawer", popover's "Menu" twice). The fixture
   * cli/__fixtures__/bad.html had already written the expectation down - its
   * `hideText="true" ... Fine` case sits under "valid usages below - must NOT be
   * flagged" - and was being violated.
   */
  const slotNamed = run('<al-button hideText variant="bare">Toggle drawer<al-icon-menu slot="before"></al-icon-menu></al-button>');
  assert('default-slot text names the button (it is visually hidden, not removed)', !has(slotNamed, 'ERR_A11Y_NAME'), seen(slotNamed));

  const slottedOnly = run('<al-button hideText variant="bare"><al-icon-bell slot="after"></al-icon-bell></al-button>');
  assert('...but a SLOTTED child alone does not - that names another region', has(slottedOnly, 'ERR_A11Y_NAME'), seen(slottedOnly));

  // Text inside a slotted child IS part of the name (accname reads the flat tree), and so is an
  // icon's own iconTitle (role="img" + aria-label) — neither is "nothing names it".
  const slottedText = run('<al-button hideText variant="bare"><span slot="before">Close</span></al-button>');
  assert('...text inside a slotted child names the button (flat-tree accname)', !has(slottedText, 'ERR_A11Y_NAME'), seen(slottedText));
  const iconTitle = run('<al-button hideText variant="bare"><al-icon name="x" slot="before" iconTitle="Close"></al-icon></al-button>');
  assert('...and so does an icon with iconTitle', !has(iconTitle, 'ERR_A11Y_NAME'), seen(iconTitle));
}

// ── 8b. --cem-extra: a brand layer that supersedes base components ──────────────────────────
console.log('\n==> --cem-extra (brand layer manifest)');
{
  const BRAND_CEM = join(REPO, 'libs/sl-web-components/custom-elements.json');
  if (!existsSync(BRAND_CEM)) {
    console.log('  SKIP - libs/sl-web-components/custom-elements.json not built');
  } else {
    /*
     * `al-card` exists in BOTH manifests and the brand one supersedes it, adding
     * `heading` / `excerpt` / `href` among others. Read the base manifest alone and
     * every one of those is an unknown attribute — 62 of apps/southleft's 85
     * reported violations were exactly this, and none of them were real.
     */
    const markup = '<al-card heading="Title" excerpt="Words" href="/x"></al-card>';

    const baseOnly = run(markup);
    assert('without the brand manifest the brand API reads as unknown',
      has(baseOnly, 'ERR_UNKNOWN_ATTRIBUTE'), seen(baseOnly));

    const withBrand = run(markup, { args: ['--cem-extra', BRAND_CEM] });
    assert('with it, the same markup is clean',
      !has(withBrand, 'ERR_UNKNOWN_ATTRIBUTE'), seen(withBrand));

    // The brand layer must not blind the checker to the BASE catalog it does not redefine.
    const baseStill = run('<al-button variant="nope">Go</al-button>', { args: ['--cem-extra', BRAND_CEM] });
    assert('...and base components are still checked',
      has(baseStill, 'ERR_INVALID_ENUM'), seen(baseStill));

    const missing = run(markup, { args: ['--cem-extra', join(REPO, 'no/such/manifest.json')] });
    assert('a missing --cem-extra path fails loudly rather than being ignored',
      missing.status !== 0, 'status ' + missing.status);
  }
}

// ── 8c. expression-aware tag scanning (the Lit arrow-function false positive) ────────────────
console.log('\n==> expressions inside bindings are skipped whole');
{
  /*
   * The tag regex this replaced balanced ONE level of braces, so the `>` of an arrow function
   * ended the tag and an unquoted `${…}` was split at its first space. Measured on AGENTS.md's
   * own kebab-menu recipe: ERR_UNKNOWN_ATTRIBUTE "h(e.detail.value)}" with the fix "Remove the
   * attribute" — a self-healing agent was told to delete a valid event binding.
   */
  const arrow = run('export const t = html`<al-menu @onMenuItemSelect=${(e) => h(e.detail.value)}><al-menu-item>A</al-menu-item></al-menu>`;', { ext: 'ts' });
  assert('an arrow-function event binding is not read as attributes', arrow.status === 0 && codes(arrow).length === 0, seen(arrow));

  const deep = run('export const t = html`<al-button .label=${() => "x"} @click=${(e) => { if (e.detail > 1) { go({ a: { b: 1 } }); } }}>Go</al-button>`;', { ext: 'ts' });
  assert('three levels of braces, a comparison and an object literal are one binding', codes(deep).length === 0, seen(deep));

  const spaced = run("export const t = html`<al-table .columns=${[{ key: 'sku', label: 'SKU' }]} .data=${rows.map((r) => ({ ...r }))}></al-table>`;", { ext: 'ts' });
  assert('an unquoted ${…} with spaces inside is one value', codes(spaced).length === 0, seen(spaced));

  const after = run('export const t = html`<al-menu @onMenuItemSelect=${(e) => h(e.detail.value)} hallucinated="yes"></al-menu>`;', { ext: 'ts' });
  assert('…and an invalid attribute AFTER the binding is still caught', has(after, 'ERR_UNKNOWN_ATTRIBUTE')
    && /hallucinated/.test(detailFor(after, 'ERR_UNKNOWN_ATTRIBUTE')), seen(after));

  const jsx = run('import { ALButton } from "@southleft/al-react";\nexport const X = () => <ALButton onClick={(e) => { if (e.detail > 1) { go({ a: { b: 1 } }); } }}>Go</ALButton>;\n', { ext: 'jsx' });
  assert('a JSX handler with nested blocks is one expression', codes(jsx).length === 0, seen(jsx));

  /*
   * A lone quote inside an expression — an apostrophe in a comment, JSX text, a regex — must not
   * abort the expression scan. When it did, the `>` of `=>` ended the tag and every attribute
   * after the handler went unchecked: `variant="bogus"` and an icon-only `hideText` reported
   * nothing (review 2026-11-30, validator-tokenizer-unterminated-quote).
   */
  const R = 'import { ALButton, ALIcon, ALTooltip } from "@southleft/al-react";\n';
  for (const [name, src, code] of [
    ['an apostrophe in a // comment', R + 'export const X = () => (\n  <ALButton onClick={() => {\n    // don\'t double-submit\n    go();\n  }} variant="bogus">Go</ALButton>\n);\n', 'ERR_INVALID_ENUM'],
    ['an apostrophe in a /* */ comment', R + 'export const X = () => <ALButton onClick={() => { /* it\'s fine */ go(); }} variant="bogus">Go</ALButton>;\n', 'ERR_INVALID_ENUM'],
    ['an apostrophe in a comment before hideText (icon-only)', R + 'export const X = () => (\n  <ALButton onClick={() => {\n    // open the user\'s menu\n    toggle();\n  }} hideText>\n    <ALIcon name="menu" />\n  </ALButton>\n);\n', 'ERR_A11Y_NAME'],
    ['an apostrophe in a regex literal', R + "export const X = () => <ALButton onClick={() => /^[a-z']+$/.test(v)} variant=\"bogus\">Go</ALButton>;\n", 'ERR_INVALID_ENUM'],
    ['an apostrophe in JSX text inside a prop', R + 'export const X = () => <ALTooltip content={<p>Don\'t do this</p>} position="sideways">x</ALTooltip>;\n', 'ERR_INVALID_ENUM'],
    ['an apostrophe in JSX text inside a handler', R + 'export const X = () => <ALButton onClick={() => setMsg(<p>Don\'t do this</p>)} variant="bogus">Go</ALButton>;\n', 'ERR_INVALID_ENUM'],
  ]) {
    const r = run(src, { ext: 'jsx' });
    assert(`${name} does not end the tag early (${code} after it is still caught)`, has(r, code), seen(r));
  }
  const litComment = run('export const t = html`<al-button @click=${() => {\n  // don\'t double-submit\n  go();\n}} variant="bogus">Go</al-button>`;', { ext: 'ts' });
  assert('…the same in a Lit binding, with no stray "}" attribute', has(litComment, 'ERR_INVALID_ENUM') && !has(litComment, 'ERR_UNKNOWN_ATTRIBUTE'), seen(litComment));
  const url = run(R + 'export const X = () => <ALButton onClick={() => go("https://x.test/a")} variant="bogus">Go</ALButton>;\n', { ext: 'jsx' });
  assert('a URL inside a string is not read as a // comment', has(url, 'ERR_INVALID_ENUM') && codes(url).length === 1, seen(url));

  const fixture = spawnSync(process.execPath, [CLI, '--json', resolve(REPO, 'libs/al-web-components/cli/__fixtures__/lit-bindings.mjs')], { encoding: 'utf8' });
  const fx = JSON.parse(fixture.stdout.trim()).data;
  assert('cli/__fixtures__/lit-bindings.mjs scans with zero violations', fixture.status === 0 && fx.violations.length === 0 && fx.totalUsages >= 6,
    JSON.stringify(fx.violations.map((v) => `${v.code} ${v.detail}`)));

  // The self-closing fix: `<x />` used to stay open and swallow its following siblings.
  const selfClosing = run('<div style="display:flex"><al-icon name="check" /><al-button>Go</al-button></div>');
  assert('a self-closing element does not swallow its next sibling (both count as arranged)', has(selfClosing, 'WARN_HANDROLLED_LAYOUT'), seen(selfClosing));
}

// ── 8d. ERR_TYPE_MISMATCH on JSON attributes and React string props ─────────────────────────
console.log('\n==> array/object attributes take JSON; React wrappers take expressions');
pair('ERR_TYPE_MISMATCH',
  '<al-pagination pageSizeOptions="10,25"></al-pagination>',
  '<al-pagination pageSizeOptions="[10, 25, 50]"></al-pagination>');
{
  const shape = run('<al-pagination pageSizeOptions="25"></al-pagination>');
  assert('JSON of the wrong outer shape (a number for an array) fires', has(shape, 'ERR_TYPE_MISMATCH') && /not an array/.test(detailFor(shape, 'ERR_TYPE_MISMATCH')), seen(shape));

  const single = run("<al-table columns='[{\"key\":\"sku\",\"label\":\"SKU\"}]' data='[]'></al-table>");
  assert('single-quoted JSON is accepted', !has(single, 'ERR_TYPE_MISMATCH'), seen(single));

  const entities = run('<al-table columns="[{&quot;key&quot;:&quot;sku&quot;}]"></al-table>');
  assert('entity-encoded JSON is decoded before it is parsed', !has(entities, 'ERR_TYPE_MISMATCH'), seen(entities));

  const bound = run('<al-table .columns=${cols} columns="${JSON.stringify(cols)}"></al-table>', { ext: 'ts' });
  assert('a bound value is not value-checked', !has(bound, 'ERR_TYPE_MISMATCH'), seen(bound));

  const reactString = run('import { ALTable } from "@southleft/al-react";\nexport const X = () => <ALTable columns=\'[{"key":"sku"}]\' />;\n', { ext: 'jsx' });
  assert('a React wrapper given a JSON STRING fires (it is assigned as a property)', has(reactString, 'ERR_TYPE_MISMATCH'), seen(reactString));

  const reactExpr = run('import { ALTable } from "@southleft/al-react";\nexport const X = () => <ALTable columns={[{ key: "sku" }]} />;\n', { ext: 'jsx' });
  assert('…an expression does not', !has(reactExpr, 'ERR_TYPE_MISMATCH'), seen(reactExpr));

  const reactFalse = run('import { ALButton } from "@southleft/al-react";\nexport const X = () => <ALButton isDisabled="false">Go</ALButton>;\n', { ext: 'jsx' });
  assert('isDisabled="false" on a React wrapper fires (the string "false" is truthy)', has(reactFalse, 'ERR_TYPE_MISMATCH'), seen(reactFalse));

  const htmlFalse = run('<al-button isDisabled="false">Go</al-button>');
  assert('…while the same attribute in HTML is a valid boolean value', !has(htmlFalse, 'ERR_TYPE_MISMATCH'), seen(htmlFalse));
}

{
  // npm carries the wrappers as `altitude-react` (.altitude/published-packages.json), which is
  // what the docs tell a consumer to import. A file importing that name must be checked exactly
  // like one importing the workspace name, not silently skipped.
  const published = run('import { ALButton } from "altitude-react";\nexport const X = () => <ALButton bogusProp="x">Go</ALButton>;\n', { ext: 'jsx' });
  assert('a wrapper imported from the PUBLISHED name (altitude-react) is validated', has(published, 'ERR_UNKNOWN_ATTRIBUTE'), seen(published));
  const publishedOk = run('import { ALButton } from "altitude-react";\nexport const X = () => <ALButton variant="tertiary">Go</ALButton>;\n', { ext: 'jsx' });
  assert('…and a valid one from it passes', publishedOk.status === 0, seen(publishedOk));
  const twoPaths = run(
    '<script>window.alAutoRegistry = true;</script>\n<script type="module">\nimport { ALButton } from "altitude-react";\n</script>\n<al-theme><al-button>Go</al-button></al-theme>\n',
  );
  const twoPathsBaseline = run(
    '<script>window.alAutoRegistry = true;</script>\n<script type="module">\nimport { ALButton } from "@southleft/al-react";\n</script>\n<al-theme><al-button>Go</al-button></al-theme>\n',
  );
  assert('the two-registration-paths check sees the published React name like the workspace one', seen(twoPaths) === seen(twoPathsBaseline) && codes(twoPathsBaseline).length > 0, `${seen(twoPaths)} vs ${seen(twoPathsBaseline)}`);
}

// ── 8e. WARN_DEPRECATED (rule 3) ────────────────────────────────────────────────────────────
console.log('\n==> WARN_DEPRECATED (rule 3)');
pair('WARN_DEPRECATED',
  '<al-icon-add></al-icon-add>',
  '<al-icon name="plus"></al-icon>');
{
  const attr = run('<al-input label="Name" isActive></al-input>');
  assert('a deprecated ATTRIBUTE fires too', has(attr, 'WARN_DEPRECATED') && /isActive/.test(detailFor(attr, 'WARN_DEPRECATED')), seen(attr));
  const glyph = run('<al-icon-add></al-icon-add>');
  assert('the detail names the replacement from the CEM', /al-icon name="plus"/.test(detailFor(glyph, 'WARN_DEPRECATED')), detailFor(glyph, 'WARN_DEPRECATED'));
  assert('a deprecation is a warning (exit 0)', glyph.status === 0, `status ${glyph.status}`);
}

// ── 8e2. WARN_FALSE_BOOLEAN (rule 3) ────────────────────────────────────────────────────────
console.log('\n==> WARN_FALSE_BOOLEAN (rule 3)');
{
  /*
   * Lit's default Boolean converter reads ANY present value as true, so `hideText="false"` hides
   * the text. Components that install their own converter read "false" as false. The evidence is
   * the component's own module (source here, compiled dist in an install), so this asserts both
   * sides against real components: al-button.hideText has no converter, al-toggle.isDisabled has
   * one. Skipped by name ONLY when neither the source nor dist can be read: when the evidence
   * exists the probe must fire, so a regression in the rule fails here instead of skipping.
   */
  const probe = run('<al-button hideText="false">Save</al-button>');
  const evidence = ['libs/al-web-components/components/button/button.ts', 'libs/al-web-components/dist/components/button/button.js']
    .some((f) => existsSync(resolve(REPO, f)));
  if (evidence) {
    assert('WARN_FALSE_BOOLEAN probe fires (converter evidence IS readable)', has(probe, 'WARN_FALSE_BOOLEAN'), seen(probe));
    pair('WARN_FALSE_BOOLEAN',
      '<al-button hideText="false">Save</al-button>',
      '<al-button>Save</al-button>');
    const converted = run('<al-toggle isDisabled="false" label="Wi-Fi"></al-toggle>');
    assert('a component with its own "false"-aware converter is not flagged', !has(converted, 'WARN_FALSE_BOOLEAN'), seen(converted));
    const truthy = run('<al-button hideText="true">Save</al-button>');
    assert('"true" is not flagged (it means what it says)', !has(truthy, 'WARN_FALSE_BOOLEAN'), seen(truthy));
    const bound = run('export const t = html`<al-button ?hideText=${false}>Save</al-button>`;', { ext: 'ts' });
    assert('a boolean BINDING is not flagged', !has(bound, 'WARN_FALSE_BOOLEAN'), seen(bound));
    assert('it is a warning (exit 0)', probe.status === 0, `status ${probe.status}`);
  } else {
    SKIPPED.push('WARN_FALSE_BOOLEAN: neither component source nor dist/ readable for converter evidence');
  }
}

// ── 8f. removed attributes name their replacement ───────────────────────────────────────────
console.log('\n==> a removed attribute names what replaced it');
{
  const brand = run('<al-theme brand="southleft"><al-button>Go</al-button></al-theme>');
  const d = detailFor(brand, 'ERR_UNKNOWN_ATTRIBUTE');
  assert('<al-theme brand> is still unknown', has(brand, 'ERR_UNKNOWN_ATTRIBUTE'), seen(brand));
  assert('…and the detail names the stylesheet for the value written (project/southleft.css)', /project\/southleft\.css/.test(d), d);
  // The hint names a FILE, so it may only name one that ships (review 2026-11-30: brand="default"
  // produced "load project/default.css", which 404s, and the repaired page then validated clean).
  const invented = detailFor(run('<al-theme brand="default"><al-button>Go</al-button></al-theme>'), 'ERR_UNKNOWN_ATTRIBUTE');
  assert('an unshipped brand value is not turned into a stylesheet name', !/project\/default\.css/.test(invented)
    && /project\/<id>\.css/.test(invented) && /shipped ones are: altitude, southleft/.test(invented), invented);
  const other = run('<al-button colour="red">Go</al-button>');
  assert('an attribute that never existed gets no replacement hint', !/removed on/.test(detailFor(other, 'ERR_UNKNOWN_ATTRIBUTE')), detailFor(other, 'ERR_UNKNOWN_ATTRIBUTE'));
}

// ── 8g. WARN_ROOT_MODE + WARN_MISSING_PROJECT_STYLESHEET (rule 4) ───────────────────────────
console.log('\n==> WARN_ROOT_MODE / WARN_MISSING_PROJECT_STYLESHEET (rule 4)');
const page = ({ html = '<html lang="en">', head = '<link rel="stylesheet" href="@southleft/al-web-components/css/main.css" />\n<link rel="stylesheet" href="@southleft/al-web-components/project/altitude.css" />', theme = '<al-theme color-scheme="light">' } = {}) =>
  `<!doctype html>\n${html}\n<head>\n${head}\n</head>\n<body>\n  ${theme}<al-button>Go</al-button></al-theme>\n</body>\n</html>\n`;
pair('WARN_ROOT_MODE', page(), page({ html: '<html lang="en" data-al-color-scheme="light">' }));
{
  const unset = run(page({ theme: '<al-theme>' }));
  assert('an outermost <al-theme> with no mode renders light — same miss', has(unset, 'WARN_ROOT_MODE'), seen(unset));
  const dark = run(page({ theme: '<al-theme color-scheme="dark">' }));
  assert('a dark host on the dark default root does not fire', !has(dark, 'WARN_ROOT_MODE'), seen(dark));
  const bound = run(page({ theme: '<al-theme color-scheme={mode}>' }).replace('<!doctype html>', '---\nconst mode = "light";\n---\n<!doctype html>'), { ext: 'astro' });
  assert('a bound mode is not knowable — skipped', !has(bound, 'WARN_ROOT_MODE'), seen(bound));
  const onBody = run(page().replace('<body>', '<body data-al-color-scheme="light">'));
  assert('data-al-color-scheme on <body> also paints the page', !has(onBody, 'WARN_ROOT_MODE'), seen(onBody));
  const prose = run(page({ theme: '<al-theme color-scheme="dark">' }).replace('<head>', '<head>\n<!-- `<al-theme color-scheme>` wraps the page -->'));
  assert('a theme host named in a comment is not the host', !has(prose, 'WARN_ROOT_MODE'), seen(prose));
  // The v2 names still select the stylesheet through v3, so they still count.
  const legacyRoot = run(page({ html: '<html lang="en" data-al-mode="light">' }));
  assert('the v2 data-al-mode on <html> still paints the page', !has(legacyRoot, 'WARN_ROOT_MODE'), seen(legacyRoot));
  const legacyHost = run(page({ theme: '<al-theme mode="dark">' }));
  assert('the deprecated mode="dark" is still read as dark', !has(legacyHost, 'WARN_ROOT_MODE'), seen(legacyHost));
  assert('…and warned as deprecated, naming color-scheme', has(legacyHost, 'WARN_DEPRECATED') && /color-scheme/.test(detailFor(legacyHost, 'WARN_DEPRECATED')), seen(legacyHost));
  // A React wrapper takes the element's property names (@lit/react); HTML does not.
  const reactProp = run('import { ALTheme, ALButton } from "@southleft/al-react";\nexport const X = () => <ALTheme colorScheme="dark" textSize="large"><ALButton>Go</ALButton></ALTheme>;\n', { ext: 'jsx' });
  assert('<ALTheme colorScheme> and textSize are valid React props', !has(reactProp, 'ERR_UNKNOWN_ATTRIBUTE'), seen(reactProp));
  const htmlProp = run('<al-theme colorScheme="dark"><al-button>Go</al-button></al-theme>');
  assert('…but colorScheme is not an HTML attribute of <al-theme>', has(htmlProp, 'ERR_UNKNOWN_ATTRIBUTE'), seen(htmlProp));
  const fragment = run('<al-theme color-scheme="light"><al-button>Go</al-button></al-theme>');
  assert('a fragment (no <html>) is never checked', !has(fragment, 'WARN_ROOT_MODE'), seen(fragment));
}
pair('WARN_MISSING_PROJECT_STYLESHEET',
  page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<link rel="stylesheet" href="@southleft/al-web-components/css/main.css" />' }),
  page({ html: '<html lang="en" data-al-color-scheme="light">' }));
{
  const entry = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<script type="module" src="/src/main.ts"></script>' }));
  assert('a page that loads a bundle entry (<script src>) is not checked', !has(entry, 'WARN_MISSING_PROJECT_STYLESHEET'), seen(entry));
  const runtime = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<link rel="stylesheet" href={`${base}/project/${id}.css`} />' }), { ext: 'astro' });
  assert('a stylesheet href built at runtime counts as a reference', !has(runtime, 'WARN_MISSING_PROJECT_STYLESHEET'), seen(runtime));
  const imported = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<script type="module">\nimport "@southleft/al-web-components/project/southleft.css";\n</script>' }));
  assert('an imported project stylesheet counts', !has(imported, 'WARN_MISSING_PROJECT_STYLESHEET'), seen(imported));
  const nothing = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<title>Stock</title>' }));
  assert('a page that loads no stylesheet at all fires', has(nothing, 'WARN_MISSING_PROJECT_STYLESHEET'), seen(nothing));
  const local = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<link rel="stylesheet" href="/styles/app.css" />' }));
  assert('a local stylesheet (which may @import it) stands the rule down', !has(local, 'WARN_MISSING_PROJECT_STYLESHEET'), seen(local));
  const delegated = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<BaseHead title="Stock" />' }), { ext: 'astro' });
  assert('a <head> delegated to a framework component stands the rule down', !has(delegated, 'WARN_MISSING_PROJECT_STYLESHEET'), seen(delegated));
  const unshipped = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<link rel="stylesheet" href="@southleft/al-web-components/css/main.css" />\n<link rel="stylesheet" href="@southleft/al-web-components/project/default.css" />' }));
  assert('a project stylesheet that does not ship (project/default.css) still fires, naming the shipped ones',
    has(unshipped, 'WARN_MISSING_PROJECT_STYLESHEET') && /project\/default\.css.*not a shipped design system.*altitude, southleft/.test(detailFor(unshipped, 'WARN_MISSING_PROJECT_STYLESHEET')), seen(unshipped));
  const placeholder = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<link rel="stylesheet" href="@southleft/al-web-components/css/main.css" />\n<link rel="stylesheet" href="@southleft/al-web-components/project/<id>.css" />' }));
  assert('…so does the hint\'s `<id>` placeholder copied verbatim', has(placeholder, 'WARN_MISSING_PROJECT_STYLESHEET'), seen(placeholder));
  const southleft = run(page({ html: '<html lang="en" data-al-color-scheme="light">', head: '<link rel="stylesheet" href="@southleft/al-web-components/css/main.css" />\n<link rel="stylesheet" href="@southleft/al-web-components/project/southleft.css" />' }));
  assert('…a shipped one (project/southleft.css) does not', !has(southleft, 'WARN_MISSING_PROJECT_STYLESHEET'), seen(southleft));
  const clean = run(page({ html: '<html lang="en" data-al-color-scheme="light">' }));
  assert('the complete page (llms.txt rule 4, in order) is clean', clean.status === 0 && codes(clean).length === 0, seen(clean));
}

// ── 8h. the shipped fixtures say what they catch ────────────────────────────────────────────
console.log('\n==> cli/__fixtures__/bad.* catch exactly their flagged lines');
for (const [file, flagged] of [['bad.html', [3, 4, 5, 6, 7]], ['bad.jsx', [7, 8, 9, 10, 11, 12]]]) {
  const r = spawnSync(process.execPath, [CLI, '--json', resolve(REPO, 'libs/al-web-components/cli/__fixtures__', file)], { encoding: 'utf8' });
  const v = JSON.parse(r.stdout.trim()).data.violations;
  const lines = [...new Set(v.map((x) => x.line))].sort((a, b) => a - b);
  assert(`${file}: one finding per flagged line, none on the "valid" lines`, JSON.stringify(lines) === JSON.stringify(flagged),
    `lines ${JSON.stringify(lines)} — ${v.map((x) => `${x.line}:${x.code}`).join(', ')}`);
}

// ── 8i. versioned (micro-frontend) tags resolve to their base element ───────────────────────
console.log('\n==> versioned tags (registerAltitude mode: versioned) are checked, not unknown');
{
  /*
   * llms.txt's MFE recipe registers `al-button-2-0-0` and says to write that tag; versioned mode
   * defines ONLY the suffixed alias (directives/register.ts). The validator resolved tags by exact
   * CEM name, so rule 7 ("repair every ERR_*") could only be satisfied by renaming the tag to one
   * that never upgrades (review 2026-11-30, llms-mfe-rule7-unsatisfiable).
   */
  const recipe = "<script type=\"module\">\nregisterAltitude({ mode: 'versioned', suffix: '2-0-0' }, [[ALButton.el, ALButton]]);\n</script>\n";
  const ok = run(recipe + '<al-theme-2-0-0 color-scheme="dark"><al-button-2-0-0 variant="secondary">Go</al-button-2-0-0></al-theme-2-0-0>');
  assert('a version-suffixed tag is not ERR_UNKNOWN_COMPONENT', ok.status === 0 && codes(ok).length === 0, seen(ok));
  const bad = run(recipe + '<al-theme-2-0-0 color-scheme="dark"><al-button-2-0-0 variant="nope">Go</al-button-2-0-0></al-theme-2-0-0>');
  assert('…and its attributes are value-checked against the base element', has(bad, 'ERR_INVALID_ENUM') && !has(bad, 'ERR_UNKNOWN_COMPONENT'), seen(bad));
  const word = run('<al-theme color-scheme="dark"><al-button-primary>Go</al-button-primary></al-theme>');
  assert('an undeclared word suffix (al-button-primary) is still unknown', has(word, 'ERR_UNKNOWN_COMPONENT'), seen(word));
  const declared = run("<script type=\"module\">\nconst HOST = 'shell';\nregisterAltitude({ mode: 'versioned', suffix: HOST }, els);\n</script>\n<al-theme-shell color-scheme=\"dark\"><al-button-shell>Go</al-button-shell></al-theme-shell>");
  assert('a word suffix declared through a const passed to registerAltitude resolves', declared.status === 0 && codes(declared).length === 0, seen(declared));
  const flagged = run('<al-theme-shell color-scheme="dark"><al-button-shell>Go</al-button-shell></al-theme-shell>', { args: ['--suffix', 'shell'] });
  assert('--suffix declares one registered outside the scanned files', flagged.status === 0 && codes(flagged).length === 0 && flagged.data?.totalUsages === 2, seen(flagged));
  const mfeDir = spawnSync(process.execPath, [CLI, '--json', resolve(REPO, 'apps/mfe')], { encoding: 'utf8' });
  const mv = JSON.parse(mfeDir.stdout.trim()).data;
  assert('apps/mfe (the micro-frontend fixture) has no ERR_UNKNOWN_COMPONENT', !mv.violations.some((v) => v.code === 'ERR_UNKNOWN_COMPONENT'),
    mv.violations.map((v) => `${v.code} ${v.component}`).join(', '));
}

// ── 9. exit codes — a warning must not fail a build unless --strict ─────────────────────────
console.log('\n==> exit codes');
{
  const clean = run('<al-theme><al-button variant="secondary">Go</al-button></al-theme>');
  assert('clean input exits 0', clean.status === 0, `status ${clean.status}, ${seen(clean)}`);

  const warnOnly = run('<al-button style="background-color: #ff0000">Go</al-button>');
  assert('warnings alone exit 0', warnOnly.status === 0, `status ${warnOnly.status}, ${seen(warnOnly)}`);
  assert('warnings alone are counted as warnings', warnOnly.data.errorCount === 0 && warnOnly.data.warningCount > 0,
    JSON.stringify({ e: warnOnly.data.errorCount, w: warnOnly.data.warningCount }));

  const strict = run('<al-button style="background-color: #ff0000">Go</al-button>', { args: ['--strict'] });
  assert('--strict turns warnings into a failure', strict.status === 1, `status ${strict.status}`);

  const err = run('<al-button variant="nope">Go</al-button>');
  assert('an error exits 1', err.status === 1, `status ${err.status}`);

  const warnRate = run('<al-button style="background-color: #ff0000">Go</al-button>');
  assert('a warning does not reduce passRate', warnRate.data.passRate === 1, String(warnRate.data.passRate));
}

// ── 9b. a large report survives a pipe ───────────────────────────────────────────────────────
console.log('\n==> a report larger than the pipe buffer arrives whole');
{
  /*
   * The CLI used to write its envelope and then call process.exit(), which on a pipe drops
   * whatever the kernel buffer has not taken yet: 64 KiB on macOS, 8 KiB on Node 20. The MCP
   * spawns it with stdout piped, so `altitude_validate({ path: 'apps' })` failed with "did not
   * emit valid JSON" once the apps/ report grew past 64 KiB (review 2026-11-30). Asynchronous
   * spawn on purpose — that is what libs/altitude-mcp/src/lib/validate.mjs does.
   */
  const big = join(WORK, 'big-report.html');
  writeFileSync(big, Array.from({ length: 600 }, (_, i) => `<al-button colour="red" variant="nope-${i}">Go</al-button>`).join('\n'), 'utf8');
  const { spawn } = await import('node:child_process');
  const got = await new Promise((done) => {
    const child = spawn(process.execPath, [CLI, '--json', big], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => (out += d));
    child.on('close', (code) => done({ out, code }));
  });
  let parsed = null;
  try { parsed = JSON.parse(got.out.trim()); } catch { /* asserted below */ }
  assert(`a ${got.out.length}-byte report (> 64 KiB) parses through a pipe`, got.out.length > 65536 && parsed?.data?.errorCount >= 1200,
    `received ${got.out.length} bytes, parse ${parsed ? 'ok' : 'FAILED'}`);
  assert('…and the exit code is still 1', got.code === 1, `exit ${got.code}`);
}

// ── 10. every emitted code has a repair-map entry ────────────────────────────────────────────
console.log('\n==> repair map covers every code');
{
  const { readFileSync } = await import('node:fs');
  const map = JSON.parse(readFileSync(resolve(REPO, 'libs/al-web-components/cli/repair-map.json'), 'utf8'));
  const src = readFileSync(CLI, 'utf8');
  const emitted = [...src.matchAll(/'((?:ERR|WARN)_[A-Z_]+)'/g)].map((m) => m[1]);
  const uniq = [...new Set(emitted)].filter((c) => c !== 'ERR_VALIDATOR_FAILURE');
  assert(`all ${uniq.length} codes have a repair-map entry`, uniq.every((c) => map[c]?.fix),
    uniq.filter((c) => !map[c]?.fix).join(', '));
  const prose = readFileSync(resolve(REPO, 'libs/al-web-components/cli/REPAIR.md'), 'utf8');
  assert('all codes are documented in REPAIR.md', uniq.every((c) => prose.includes(c)),
    uniq.filter((c) => !prose.includes(c)).join(', '));
}

rmSync(WORK, { recursive: true, force: true });
console.log(`\n${PASS} passed, ${FAIL} failed${SKIPPED.length ? `, ${SKIPPED.length} skipped` : ''}`);
if (SKIPPED.length) {
  // Counted apart from passes on purpose: "did not run" and "passed" must never
  // read the same, which is the rule the whole gate layer here is built on.
  console.log('skipped (did NOT run — not a pass):\n  ' + SKIPPED.join('\n  '));
}
if (FAIL) { console.log('failing:\n  ' + failures.join('\n  ')); process.exit(1); }
