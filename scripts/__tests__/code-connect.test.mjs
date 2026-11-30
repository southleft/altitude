#!/usr/bin/env node
/**
 * Self-test for scripts/contracts/build-code-connect.mjs — the contract ->
 * Figma Code Connect (CLI 2.x template) generator.
 *
 * Plain node, no framework, no dependencies — matches check-doc-anchors.test.mjs
 * and check-figma-drift.test.mjs: spawn the real CLI and assert on its exit code
 * and its output, because the CLI contract (write the right files, exit non-zero
 * on drift, REFUSE for southleft) is what CI depends on.
 *
 * Every case builds a THROWAWAY repo in os.tmpdir() and points the generator at
 * it with `--root`. Asserting against the real `.altitude/contracts/` would make
 * these tests fail every time the owner edits a contract, which is the opposite
 * of a regression test: what must not regress is the MAPPING MODEL, not today's
 * coverage count.
 *
 * Run: node scripts/__tests__/code-connect.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SCRIPT = join(ROOT, 'scripts/contracts/build-code-connect.mjs');

let PASS = 0;
let FAIL = 0;
function assert(desc, cond) {
  if (cond) {
    console.log(`  ok - ${desc}`);
    PASS++;
  } else {
    console.log(`  NOT OK - ${desc}`);
    FAIL++;
  }
}

const TEMP_ROOTS = [];

// ── fixtures ────────────────────────────────────────────────────────────

const prop = (name, extra, figma) => ({
  name,
  description: `the ${name} prop`,
  bindings: { code: { attribute: name }, figma },
  ...extra,
});

const figmaBinding = (tag, nodeId, setName) => ({
  fileKey: 'FIXTUREKEY',
  componentSetName: setName,
  nodeId,
  url: `https://www.figma.com/design/FIXTUREKEY/?node-id=${nodeId.replace(':', '-')}`,
});

const codeBinding = (dir) => ({
  importPath: `@southleft/al-web-components/components/${dir}/${dir}.ts`,
  tagName: `al-${dir}`,
  workspace: '@southleft/al-web-components',
});

/**
 * `al-widget` — the covered leaf. Deliberately carries one of EVERY shape the
 * mapping model has to handle, so a regression in any single rule reds a named
 * assertion rather than a coverage count.
 */
const WIDGET = {
  id: 'al-widget',
  name: 'Widget',
  version: '1.0.0',
  status: 'source',
  description: 'Component: al-widget',
  props: [
    // enum -> options, with a "Default" option meaning "attribute omitted"
    prop('size', { type: 'enum', rawType: "'sm' | 'lg'", values: ['lg', 'sm'] }, {
      kind: 'VARIANT',
      property: 'Size',
      options: ['Default', 'Lg', 'Sm'],
    }),
    // boolean matched by NAME STEM against a multi-value axis
    prop('isDisabled', { type: 'boolean', rawType: 'boolean' }, {
      kind: 'VARIANT',
      property: 'State',
      options: ['Default', 'Disabled', 'Hover'],
    }),
    // boolean matched by the Yes/No rule (no option shares the prop's name)
    prop('isCurrent', { type: 'boolean', rawType: 'boolean' }, {
      kind: 'VARIANT',
      property: 'Current',
      options: ['No', 'Yes'],
    }),
    // single string literal + a two-option axis: the other option is the unset half
    prop('orientation', { type: 'string', rawType: "'vertical'" }, {
      kind: 'VARIANT',
      property: 'Orientation',
      options: ['Horizontal', 'Vertical'],
    }),
    // bound to an axis, but nothing about it is derivable -> named, not guessed
    prop('sortDirection', { type: 'string', rawType: 'ALSortDirection' }, {
      kind: 'VARIANT',
      property: 'Sort',
      options: ['Ascending', 'None'],
    }),
    // bound to an axis the SET does not have -> never emitted, named as drift
    prop('density', { type: 'enum', rawType: "'compact'", values: ['compact'] }, {
      kind: 'VARIANT',
      property: 'Density',
      options: ['Compact', 'Default'],
      axis: true,
    }),
    // contract-bound BOOLEAN, inverted (hideX <-> "Show X")
    prop('hideIcon', { type: 'boolean', rawType: 'boolean' }, { kind: 'BOOLEAN', property: 'Show Icon' }),
    // the accessible name of an icon-only control: NOT where "Text" goes
    prop('label', { type: 'string', rawType: 'string' }, null),
    // must NEVER reach the output
    prop('secretHandle', { type: 'string', rawType: 'string' }, { omit: true }),
  ],
  events: [],
  slots: [
    { name: '', description: 'The widget text.' },
    { name: 'before', description: 'Leading content, typically an `<al-icon>`.', figmaPlaceholder: 'check-circle' },
    { name: 'after', description: 'Trailing content.' },
  ],
  composition: { renders: [] },
  bindings: { code: codeBinding('widget'), figma: figmaBinding('al-widget', '1234:5678', 'Widget') },
};

/** `al-panel-set` — a composite: a LIST default slot and a LIST named slot. */
const PANEL_SET = {
  id: 'al-panel-set',
  name: 'Panel Set',
  version: '1.0.0',
  status: 'source',
  description: 'Component: al-panel-set',
  props: [],
  events: [],
  slots: [
    { name: '', description: 'The `<al-ghost>` elements, in order.' },
    { name: 'extra', description: 'The `<al-widget slot="extra">` elements, after the ghosts.' },
    { name: 'trigger', description: 'A control such as `<al-button>`.' },
  ],
  composition: { renders: [{ tag: 'al-button', evidence: ['import'] }] },
  bindings: { code: codeBinding('panel-set'), figma: figmaBinding('al-panel-set', '2222:3333', 'Panel Set') },
};

/** `al-sheet` — its "Text" is the visible HEADING (al-dialog's shape), not body copy. */
const SHEET = {
  id: 'al-sheet',
  name: 'Sheet',
  version: '1.0.0',
  status: 'source',
  description: 'Component: al-sheet',
  props: [prop('heading', { type: 'string', rawType: 'string' }, { omit: true })],
  events: [],
  slots: [{ name: '', description: 'The sheet body.' }],
  composition: { renders: [{ tag: 'al-widget', evidence: ['import'] }] },
  bindings: { code: codeBinding('sheet'), figma: figmaBinding('al-sheet', '4444:5555', 'Sheet') },
};

/** `al-ghost` — a real component with NO pinned Figma node. */
const GHOST = {
  id: 'al-ghost',
  name: 'Ghost',
  version: '1.0.0',
  status: 'source',
  description: 'Component: al-ghost',
  props: [
    prop('variant', { type: 'enum', rawType: "'bare'", values: ['bare'] }, {
      kind: 'VARIANT',
      property: 'Variant',
      options: ['Bare', 'Default'],
    }),
  ],
  events: [],
  slots: [{ name: '', description: 'content' }],
  bindings: {
    code: codeBinding('ghost'),
    // The shape a contract has before `parity:seed` pins a node: a Figma block
    // with a set NAME but no id. It must be skipped BY NAME, never emitted.
    figma: { fileKey: 'FIXTUREKEY', componentSetName: 'Ghost', nodeId: null, url: null },
  },
};

/** The tracked canvas projection: what the SETS really have. */
const PROJECTION = {
  project: 'altitude',
  components: {
    'al-widget': {
      componentProperties: [
        { name: 'Current', type: 'VARIANT', values: ['No', 'Yes'] },
        { name: 'Orientation', type: 'VARIANT', values: ['Horizontal', 'Vertical'] },
        { name: 'Show Icon', type: 'BOOLEAN', values: null },
        { name: 'Size', type: 'VARIANT', values: ['Default', 'Lg', 'Sm'] },
        { name: 'Slot Before', type: 'BOOLEAN', values: null },
        { name: 'Sort', type: 'VARIANT', values: ['Ascending', 'None'] },
        { name: 'State', type: 'VARIANT', values: ['Default', 'Disabled', 'Hover'] },
        { name: 'Text', type: 'TEXT', values: null },
        { name: 'Mystery', type: 'TEXT', values: null },
      ],
    },
    'al-panel-set': { componentProperties: [{ name: 'Text', type: 'TEXT', values: null }] },
    'al-sheet': { componentProperties: [{ name: 'Text', type: 'TEXT', values: null }] },
  },
};

const CEM = {
  schemaVersion: '1.0.0',
  modules: ['widget', 'panel-set', 'sheet', 'ghost'].map((dir) => {
    const cls = `AL${dir.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}`;
    return {
      kind: 'javascript-module',
      path: `components/${dir}/${dir}.ts`,
      declarations: [{ kind: 'class', name: cls, tagName: `al-${dir}`, customElement: true }],
      exports: [{ kind: 'js', name: cls, declaration: { name: cls } }],
    };
  }),
};

const WC_PACKAGE = {
  name: '@southleft/al-web-components',
  exports: {
    './components/*': { types: './dist/components/*/*.d.ts', default: './dist/components/*/*.js' },
    './directives/*': { types: './dist/directives/*.d.ts', default: './dist/directives/*.js' },
  },
};

/** The plop-shaped React wrapper the generator parses for `al-widget`. */
const WIDGET_WRAPPER = `import * as React from 'react';
import { createComponent } from '@lit/react';
import { ALWidget as ALWidgetWC } from '@southleft/al-web-components/components/widget';

export const ALWidget = createComponent({
  react: React,
  tagName: 'al-widget',
  elementClass: ALWidgetWC,
  events: { onWidgetChange: 'onWidgetChange' },
});
`;

/** A wrapper whose FIRST web-component import is a type-only one (ALTabs's shape). */
const PANEL_SET_WRAPPER = `import { createComponent, type EventName } from '@lit/react';
import type { ALWidget as ALWebWidget } from '@southleft/al-web-components/components/widget';
import { ALPanelSet as ALWebPanelSet } from '@southleft/al-web-components/components/panel-set';
import React from 'react';

export type ALPanelSetChangeEvent = CustomEvent<{ value: ALWebWidget }>;

export const ALPanelSet = createComponent({
  react: React,
  tagName: 'al-panel-set',
  elementClass: ALWebPanelSet,
  events: { onChange: 'onChange' as EventName<ALPanelSetChangeEvent> },
});
`;

/** The project registry: the generator's POSITIVE file-identity check reads it. */
const DS_PROJECTS = { projects: { altitude: { id: 'altitude', figma: { fileKey: 'FIXTUREKEY' } } } };

/**
 * `al-icon` — the Icon wrapper (owner decision 2026-11-29): `name` bound to the
 * wrapper's glyph INSTANCE_SWAP. No projection entry, exactly like the live
 * repo (the Icon wrapper has no canvas contract).
 */
const ICON = {
  id: 'al-icon',
  name: 'Icon',
  version: '1.0.0',
  status: 'source',
  description: 'Component: al-icon',
  props: [
    prop('name', { type: 'string', rawType: 'string | undefined' }, { kind: 'INSTANCE_SWAP', property: 'Icon' }),
    prop('iconTitle', { type: 'string', rawType: 'string' }, { omit: true }),
  ],
  events: [],
  slots: [{ name: '', description: 'Legacy fallback: an inline `svg` to draw when `name` is NOT set.', figmaOmit: true }],
  composition: { renders: [] },
  bindings: { code: codeBinding('icon'), figma: figmaBinding('al-icon', '3598:836', 'Icon') },
};

const ICON_WRAPPER = `import { createComponent } from '@lit/react';
import { ALIcon as ALWebIcon } from '@southleft/al-web-components/components/icon';
import React from 'react';

export const ALIcon = createComponent({
  react: React,
  tagName: 'al-icon',
  elementClass: ALWebIcon,
});
`;

function makeRepo({
  contracts = { 'al-widget': WIDGET, 'al-panel-set': PANEL_SET, 'al-sheet': SHEET, 'al-ghost': GHOST },
  wrappers = true,
  projection = PROJECTION,
  cem = CEM,
  dsProjects = DS_PROJECTS,
  iconWrapper = false,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'code-connect-'));
  TEMP_ROOTS.push(root);
  const write = (rel, content) => {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`, 'utf8');
  };
  for (const [tag, contract] of Object.entries(contracts)) write(`.altitude/contracts/altitude/${tag}.contract.json`, contract);
  if (projection) write('.altitude/figma-sync/canvas-projection.json', projection);
  if (dsProjects) write('.altitude/ds-projects.json', dsProjects);
  write('package.json', { name: 'fixture', repository: { type: 'git', url: 'git+https://github.com/acme/fixture.git' } });
  write('libs/al-web-components/package.json', WC_PACKAGE);
  write('libs/al-web-components/custom-elements.json', cem);
  if (wrappers) {
    write(
      'libs/al-react/src/index.ts',
      "'use client';\n" +
        (iconWrapper ? "export * from './components/Icon/index.js';\n" : '') +
        "export * from './components/PanelSet/index.js';\nexport * from './components/Widget/index.js';\n"
    );
    write('libs/al-react/src/components/Widget/index.tsx', "export * from './Widget.js';\n");
    write('libs/al-react/src/components/Widget/Widget.tsx', WIDGET_WRAPPER);
    write('libs/al-react/src/components/PanelSet/index.tsx', "export * from './PanelSet.js';\n");
    write('libs/al-react/src/components/PanelSet/PanelSet.tsx', PANEL_SET_WRAPPER);
    if (iconWrapper) {
      write('libs/al-react/src/components/Icon/index.tsx', "export * from './Icon.js';\n");
      write('libs/al-react/src/components/Icon/Icon.tsx', ICON_WRAPPER);
    }
    // A wrapper the barrel does NOT export must never reach a snippet.
    write('libs/al-react/src/components/Draft/Draft.tsx', 'export const ALDraft = createComponent({});\n');
  }
  return root;
}

/** A CEM like CEM, plus `al-icon`, with `extraDecl` merged into one tag's declaration. */
function cemWith(tags, extraDecl = {}) {
  return {
    schemaVersion: '1.0.0',
    modules: tags.map((dir) => {
      const cls = `AL${dir.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}`;
      return {
        kind: 'javascript-module',
        path: `components/${dir}/${dir}.ts`,
        declarations: [{ kind: 'class', name: cls, tagName: `al-${dir}`, customElement: true, ...(extraDecl[`al-${dir}`] ?? {}) }],
        exports: [{ kind: 'js', name: cls, declaration: { name: cls } }],
      };
    }),
  };
}

/**
 * Execute a GENERATED template against a fake `figma` runtime: the real JS the
 * CLI publishes, not a regex over it. `figma.code` flattens interpolated
 * arrays the way Code Connect does (a `.map(...)` of snippets inlines them).
 */
const flatCode = (v) =>
  Array.isArray(v) ? v.map(flatCode).join('') : v && typeof v === 'object' && 'text' in v ? v.text : v == null ? '' : String(v);

/** Run a template; returns what the runtime returns ({ example, metadata }), unflattened. */
function runTemplate(source, instance) {
  const flat = flatCode;
  const figma = {
    selectedInstance: instance,
    code: (strings, ...values) => ({ text: strings.reduce((acc, s, i) => acc + s + (i < values.length ? flat(values[i]) : ''), '') }),
    helpers: {
      react: {
        renderProp: (name, v) =>
          v === undefined || v === false || v === '' ? '' : v === true ? ` ${name}` : typeof v === 'string' ? ` ${name}="${v}"` : ` ${name}={${v}}`,
      },
    },
  };
  const body = source.replace(/^import figma from 'figma'$/m, '').replace(/^export default /m, 'return ');
  return new Function('figma', body)(figma);
}

/** Run a template and flatten its example and metadata.props to strings. */
function execTemplate(source, instance) {
  const result = runTemplate(source, instance);
  return {
    example: flatCode(result.example),
    props: Object.fromEntries(Object.entries(result.metadata?.props ?? {}).map(([k, v]) => [k, flatCode(v)])),
  };
}

/** A fake InstanceHandle: VARIANT/BOOLEAN/TEXT values, swaps, nested layers. */
function fakeInstance({ props = {}, swaps = {}, layers = [], codeConnectId = null, template = null } = {}) {
  const self = {
    type: 'INSTANCE',
    name: 'instance',
    getEnum: (p, map) => (p in props ? map[props[p]] : undefined),
    getBoolean: (p, map) => (map ? map[String(!!props[p])] : !!props[p]),
    getString: (p) => props[p] ?? '',
    getInstanceSwap: (p) => swaps[p],
    findLayers: (fn) => layers.filter(fn),
    findConnectedInstances: () => [],
    hasCodeConnect: () => !!codeConnectId,
    codeConnectId: () => codeConnectId,
    executeTemplate: () => runTemplate(template, self),
  };
  return self;
}

function run(root, extra = []) {
  const res = spawnSync(process.execPath, [SCRIPT, '--root', root, ...extra], { encoding: 'utf8' });
  return { ...res, out: `${res.stdout ?? ''}${res.stderr ?? ''}` };
}

const outDir = (root) => join(root, '.altitude/code-connect/altitude');
const outFiles = (root) => (existsSync(outDir(root)) ? readdirSync(outDir(root)).sort() : []);
const read = (root, name) => readFileSync(join(outDir(root), name), 'utf8');
const skippedOf = (root) => JSON.parse(read(root, 'skipped.json'));

// ── cases ───────────────────────────────────────────────────────────────

console.log('== build-code-connect.mjs self-test ==');

console.log('\n1. A contract with a pinned nodeId produces two CLI 2.x TEMPLATE files');
{
  const root = makeRepo();
  const res = run(root);
  assert('exits 0', res.status === 0);
  assert('emits the Web Components template', outFiles(root).includes('al-widget.wc.figma.ts'));
  assert('emits the React template as .figma.ts (CLI 2.x ignores .figma.tsx)', outFiles(root).includes('al-widget.react.figma.ts'));
  assert('emits no legacy parser files', !outFiles(root).some((f) => f.endsWith('.figma.tsx') || f.includes('.html.figma.')));

  const wc = read(root, 'al-widget.wc.figma.ts');
  const react = read(root, 'al-widget.react.figma.ts');
  assert('starts with the // url= directive the CLI keys templates on', wc.startsWith('// url=https://www.figma.com/design/FIXTUREKEY/?node-id=1234-5678\n'));
  assert('  ...then // source= (repo URL from package.json) and // component=',
    wc.includes('\n// source=https://github.com/acme/fixture/blob/main/libs/al-web-components/components/widget/widget.ts\n') &&
      wc.includes('\n// component=al-widget\n'));
  assert('imports only the figma module (the CLI refuses any other import)', /^import figma from 'figma'$/m.test(wc) && !/from '@figma\/code-connect/.test(wc));
  assert('reads the selected instance', wc.includes('const instance = figma.selectedInstance'));
  assert('exports { example, imports, id, metadata }', /export default \{\n {2}example: figma\.code`/.test(wc) && wc.includes("  id: 'al-widget',") && wc.includes('metadata: {'));
  assert('the WC snippet imports through the PUBLIC specifier, never a .ts source path',
    wc.includes("'import { ALWidget } from \\'@southleft/al-web-components/components/widget\\''") && !/components\/widget\/widget\.ts'/.test(wc.split('export default')[1]));
  assert('  ...plus the REGISTRATION.md snippet', wc.includes("registerAltitude({ mode: \\'stable\\' }, [[ALWidget.el, ALWidget]])"));
  assert('the React template imports the wrapper from @southleft/al-react', react.includes("'import { ALWidget } from \\'@southleft/al-react\\''"));
  assert('  ...names it as the component', react.includes('\n// component=ALWidget\n'));
  assert('  ...and renders props through renderProp', react.includes("figma.helpers.react.renderProp('size', size)"));
  assert('both carry a do-not-hand-edit provenance header naming the contract', [wc, react].every((f) => f.includes('DO NOT HAND-EDIT') && f.includes('al-widget.contract.json')));
  assert('neither carries a timestamp (which would red --check on every run)', ![wc, react].some((f) => /\d{4}-\d{2}-\d{2}T|generated at/i.test(f)));
  assert('every file ends with exactly one trailing newline', [wc, react].every((f) => f.endsWith('\n') && !f.endsWith('\n\n')));
}

console.log('\n2. A component with no pinned nodeId is NAMED, and emits nothing');
{
  const root = makeRepo();
  const res = run(root);
  assert('no file is emitted for it', !outFiles(root).some((f) => f.startsWith('al-ghost')));
  assert('the console names it as a skip', res.out.includes('al-ghost'));
  assert('  ...with the reason (no pinned Figma nodeId)', /no pinned Figma nodeId/.test(res.out));
  const skipped = skippedOf(root);
  assert('the skip report names it', skipped.componentsWithoutFigmaNodeId.includes('al-ghost'));
  assert('  ...and counts it', skipped.counts.componentsSkipped === 1 && skipped.counts.componentsCovered === 3);
  assert('the skip report carries no timestamp either', !/\d{4}-\d{2}-\d{2}T/.test(read(root, 'skipped.json')));
}

console.log('\n3. An `omit`ted prop never reaches the output');
{
  const root = makeRepo();
  run(root);
  const wc = read(root, 'al-widget.wc.figma.ts');
  const react = read(root, 'al-widget.react.figma.ts');
  assert('the omitted prop is absent from the accessors and the example', !/const secretHandle|secretHandle\b.*\?/.test(wc));
  assert('  ...and from the React file', !/renderProp\('secretHandle'/.test(react));
  assert('  ...but IS named in the header, so it is not a silent drop', /Omitted by the contract: .*secretHandle/.test(wc));
  assert('  ...and in skipped.json with its reason', skippedOf(root).propsOmittedByContract.some((row) => row.tag === 'al-widget' && row.prop === 'secretHandle' && /omit/.test(row.reason)));
}

console.log('\n4. VARIANT -> getEnum, rule by rule');
{
  const root = makeRepo();
  run(root);
  const wc = read(root, 'al-widget.wc.figma.ts');
  assert('enum: each option maps to the code value, "Default" EXPLICITLY to undefined',
    /const size = instance\.getEnum\('Size', \{\n {2}Default: undefined, \/\/ code default: attribute omitted\n {2}Lg: 'lg',\n {2}Sm: 'sm',\n\}\)/.test(wc));
  assert('boolean: the option matching the prop name stem maps to true', wc.includes("const isDisabled = instance.getEnum('State', { Disabled: true })"));
  assert('boolean: a Yes/No axis maps Yes -> true', wc.includes("const isCurrent = instance.getEnum('Current', { Yes: true })"));
  assert('single string literal: the unset half is undefined, the literal maps', /Horizontal: undefined, .*\n {2}Vertical: 'vertical',/.test(wc));
  assert('the WC example writes the code ATTRIBUTE, valued or bare', wc.includes('${size ? ` size="${size}"` : \'\'}') && wc.includes("${isDisabled ? ' isDisabled' : ''}"));
  const skipped = skippedOf(root);
  assert('an axis with no enumerable code values is reported, not guessed', skipped.propsUnmapped.some((row) => row.prop === 'sortDirection' && /enumerates no code values/.test(row.detail)));
  assert('  ...so it reaches no accessor', !wc.includes('const sortDirection'));
  assert('"Default" is recorded as meaning attribute-omitted', skipped.optionsMeaningAttributeOmitted.some((row) => row.prop === 'size' && row.option === 'Default'));
}

console.log('\n5. The canvas projection is checked: a binding to a property the set lacks is never emitted');
{
  const root = makeRepo();
  const res = run(root);
  const wc = read(root, 'al-widget.wc.figma.ts');
  assert('no accessor reads the missing "Density" axis (a broken snippet in Dev Mode)', !wc.includes("'Density'"));
  assert('  ...it is named in skipped.json as drift', skippedOf(root).propsBoundToMissingFigmaProperty.some((row) => row.prop === 'density' && row.property === 'Density'));
  assert('  ...and on the console', /binding\(s\) to a property the set lacks.*al-widget\.density/.test(res.out));
  assert('a Figma property no rule claims is named, not dropped', skippedOf(root).figmaPropertiesUnmapped.some((row) => row.tag === 'al-widget' && row.property === 'Mystery' && row.type === 'TEXT'));
}

console.log('\n6. BOOLEAN, TEXT and slot toggles');
{
  const root = makeRepo();
  run(root);
  const wc = read(root, 'al-widget.wc.figma.ts');
  assert('a contract BOOLEAN binding hideX <-> "Show X" is inverted', wc.includes("const hideIcon = instance.getBoolean('Show Icon', { true: undefined, false: true })"));
  assert('"Text" fills the default slot with the INSTANCE text (not the component name)', wc.includes("const text = instance.getString('Text')") && wc.includes('>${text}'));
  assert('  ...not the aria-only `label` prop', !wc.includes(' label="'));
  const sheet = read(root, 'al-sheet.wc.figma.ts');
  assert('a "Text" that is the visible HEADING never becomes body copy', !sheet.includes("getString('Text')"));
  assert('  ...it is named, with the curation that blocks it', skippedOf(root).figmaPropertiesUnmapped.some((row) => row.tag === 'al-sheet' && row.property === 'Text' && /visible heading/.test(row.reason) && /omits `heading`/.test(row.reason)));
  assert('  ...while the body still takes nested components, minus what the parent draws itself', sheet.includes("node.codeConnectId() !== 'al-widget'"));
  assert('no named slot is printed as a placeholder', !/<span slot="(before|after)">/.test(wc) && !wc.includes('Before</span>'));
  const skipped = skippedOf(root);
  assert('a toggled icon slot with no "Icon X" swap is NAMED as not connectable',
    skipped.slotContentNotConnected.some((row) => row.tag === 'al-widget' && row.slot === 'before' && /Icon Before/.test(row.detail)));
  assert('a slot the set cannot express is NAMED', skipped.slotsNotExpressedInFigma.some((row) => row.tag === 'al-widget' && row.slot === 'after'));
}

console.log('\n7. Nested instances become real children, routed by slot');
{
  const root = makeRepo();
  run(root);
  const set = read(root, 'al-panel-set.wc.figma.ts');
  const widget = read(root, 'al-widget.wc.figma.ts');
  assert('a LIST default slot takes exactly the elements it names', set.includes("findConnectedInstances((node) => node.codeConnectId() === 'al-ghost')"));
  assert('a named LIST slot takes its children through their slot variant', set.includes("node.codeConnectId() === 'al-widget').map((node) => figma.code`\n  ${node.executeTemplate().metadata.props.slotExtra}`)"));
  assert('  ...which the child template exports, with slot="extra" on its own root', /slotExtra: figma\.code`<al-widget slot="extra"/.test(widget));
  assert('a sub-component the parent draws itself (composition.renders) is never routed to a slot', !set.includes("'al-button'"));
  assert('"Text" is not forced into a slot that holds elements', skippedOf(root).figmaPropertiesUnmapped.some((row) => row.tag === 'al-panel-set' && row.property === 'Text'));
}

console.log('\n8. --check fails when a generated file is hand-edited');
{
  const root = makeRepo();
  run(root);
  assert('a fresh tree passes --check', run(root, ['--check']).status === 0);

  writeFileSync(join(outDir(root), 'al-widget.wc.figma.ts'), '// someone edited me\n', 'utf8');
  const drifted = run(root, ['--check']);
  assert('exits non-zero after a hand-edit', drifted.status === 1);
  assert('  ...naming the file that drifted', /DRIFTED\s+altitude\/al-widget\.wc\.figma\.ts/.test(drifted.out));
  assert('  ...and saying to re-run the generator rather than hand-edit', /re-run .*build-code-connect\.mjs/.test(drifted.out));

  rmSync(join(outDir(root), 'al-widget.react.figma.ts'));
  assert('a MISSING file is drift too', /MISSING\s+altitude\/al-widget\.react\.figma\.ts/.test(run(root, ['--check']).out));

  const clean = makeRepo();
  run(clean);
  writeFileSync(join(outDir(clean), 'al-leftover.html.figma.ts'), '// stale\n', 'utf8');
  const orphan = run(clean, ['--check']);
  assert('a file with no contract behind it (a legacy parser file) is an ORPHAN', orphan.status === 1 && /ORPHAN\s+altitude\/al-leftover\.html\.figma\.ts/.test(orphan.out));
}

console.log('\n9. southleft is REFUSED, with the repoint reason');
{
  const root = makeRepo();
  const res = run(root, ['--project', 'southleft']);
  assert('exits 2 rather than emitting anything', res.status === 2);
  assert('nothing is written', !existsSync(join(root, '.altitude/code-connect/southleft')));
  assert('the refusal names the 2026-09-02 repoint', /2026-09-02/.test(res.out));
  assert('  ...and says the pinned ids address a retired file', /retired file/i.test(res.out));
  const other = run(root, ['--project', 'acme']);
  assert('an unknown project is refused too, generically', other.status === 2 && /no rule is recorded/.test(other.out));
}

console.log('\n10. Output is byte-identical across two runs');
{
  const root = makeRepo();
  run(root);
  const first = Object.fromEntries(outFiles(root).map((name) => [name, read(root, name)]));
  run(root);
  const second = Object.fromEntries(outFiles(root).map((name) => [name, read(root, name)]));
  assert('the same files are emitted', JSON.stringify(Object.keys(first)) === JSON.stringify(Object.keys(second)));
  assert('every one is byte-identical', Object.keys(first).every((name) => first[name] === second[name]));
}

console.log('\n11. React wrappers come from the package barrel, keyed on elementClass');
{
  const root = makeRepo();
  run(root);
  const set = read(root, 'al-panel-set.react.figma.ts');
  assert('a wrapper with a type-only import first is still keyed on the element it wraps', set.includes('// component=ALPanelSet'));
  assert('a wrapper the barrel does not export is never parsed or reported', !read(root, 'skipped.json').includes('Draft'));

  const bare = makeRepo({ wrappers: false });
  run(bare);
  assert('with no barrel, the WC template is still emitted', outFiles(bare).includes('al-widget.wc.figma.ts'));
  assert('  ...no React file is invented', !outFiles(bare).includes('al-widget.react.figma.ts'));
  assert('  ...and the missing wrapper is NAMED', skippedOf(bare).componentsWithoutReactWrapper.includes('al-widget'));
}

console.log('\n12. One config per label, include relative to the config, no parser');
{
  const root = makeRepo();
  run(root);
  const wc = JSON.parse(read(root, 'figma.config.wc.json'));
  const react = JSON.parse(read(root, 'figma.config.react.json'));
  assert('Web Components and React labels', wc.codeConnect.label === 'Web Components' && react.codeConnect.label === 'React');
  assert('include is relative to the config folder (the CLI and the MCP resolve it there)',
    JSON.stringify(wc.codeConnect.include) === '["*.wc.figma.ts"]' && JSON.stringify(react.codeConnect.include) === '["*.react.figma.ts"]');
  assert('no parser key (templates need none; a parser makes CLI 2.x refuse non-templates)', !('parser' in wc.codeConnect) && !('parser' in react.codeConnect));
  assert('language set per label', wc.codeConnect.language === 'html' && react.codeConnect.language === 'jsx');
  assert('both say they are generated', [wc, react].every((c) => /do not hand-edit/i.test(c.$comment)));
}

console.log('\n13. Without a projection, only contract bindings are mapped — and it says so');
{
  const root = makeRepo({ projection: null });
  const res = run(root);
  assert('still exits 0', res.status === 0);
  assert('warns that nothing was validated', /no canvas projection/.test(res.out));
  assert('maps no convention-only property', !read(root, 'al-widget.wc.figma.ts').includes("getString('Text')"));
}

console.log('\n14. A boolean that DEFAULTS TO TRUE prints its false side (al-tooltip hasArrow, review 2026-11-29 §1.1)');
{
  const widget = {
    ...WIDGET,
    props: [
      ...WIDGET.props,
      // the docs give the attribute spelling -> HTML can turn it off
      prop('hasArrow', { type: 'boolean', rawType: 'boolean', default: "'true'", description: 'On by default; turn it off with `hasArrow="false"`.' }, {
        kind: 'VARIANT',
        property: 'Arrow',
        options: ['No', 'Yes'],
      }),
      // a plain Boolean attribute: present = true, so HTML cannot say false
      prop('hasTail', { type: 'boolean', rawType: 'boolean', default: 'true' }, { kind: 'VARIANT', property: 'Tail', options: ['No', 'Yes'] }),
    ],
  };
  const projection = {
    ...PROJECTION,
    components: {
      ...PROJECTION.components,
      'al-widget': {
        componentProperties: [
          ...PROJECTION.components['al-widget'].componentProperties,
          { name: 'Arrow', type: 'VARIANT', values: ['No', 'Yes'] },
          { name: 'Tail', type: 'VARIANT', values: ['No', 'Yes'] },
        ],
      },
    },
  };
  const root = makeRepo({ contracts: { 'al-widget': widget }, projection });
  assert('exits 0', run(root).status === 0);
  const wc = read(root, 'al-widget.wc.figma.ts');
  const react = read(root, 'al-widget.react.figma.ts');
  assert('the FALSE option maps to false; the true option is the omitted default',
    wc.includes("const hasArrow = instance.getEnum('Arrow', {\n  No: false,\n  Yes: undefined, // code default (true): attribute omitted\n})"));
  assert('WC writes the documented attr="false" spelling only for false',
    wc.includes(`\${hasArrow === false ? ' hasArrow="false"' : ''}`));
  assert('React writes prop={false} (renderProp(name, false) renders nothing)', react.includes(`\${hasArrow === false ? ' hasArrow={false}' : ''}`));
  const arrowNo = execTemplate(wc, fakeInstance({ props: { Arrow: 'No', Tail: 'No' } })).example;
  const arrowYes = execTemplate(wc, fakeInstance({ props: { Arrow: 'Yes', Tail: 'Yes' } })).example;
  assert('executed: Arrow=No renders hasArrow="false"', arrowNo.includes(' hasArrow="false"'));
  assert('executed: Arrow=Yes renders no hasArrow attribute (the code default draws it)', !arrowYes.includes('hasArrow'));
  assert('executed React: Arrow=No renders hasArrow={false}', execTemplate(react, fakeInstance({ props: { Arrow: 'No' } })).example.includes(' hasArrow={false}'));
  assert('an undocumented default-true attribute is never printed as ="false" in HTML', !wc.includes('hasTail="false"') && !arrowNo.includes('hasTail'));
  assert('  ...React still turns it off', execTemplate(react, fakeInstance({ props: { Tail: 'No' } })).example.includes(' hasTail={false}'));
  const skipped = skippedOf(root);
  assert('  ...and the HTML gap is NAMED', skipped.optionsUnmapped.some((row) => row.prop === 'hasTail' && row.option === 'No' && /Web Components only/.test(row.detail)));
  assert('the true option is recorded as the omitted code default', skipped.optionsMeaningAttributeOmitted.some((row) => row.prop === 'hasArrow' && row.option === 'Yes' && /defaults to true/.test(row.detail)));
}

console.log('\n15. A prop the CEM deprecates is never mapped, and every loss says why (review §1.2)');
{
  const widget = {
    ...WIDGET,
    props: [
      ...WIDGET.props,
      prop('legacySize', { type: 'enum', rawType: "'sm' | 'lg'", values: ['lg', 'sm'] }, { kind: 'VARIANT', property: 'Legacy', options: ['Lg', 'Sm'] }),
      prop('hideHelp', { type: 'boolean', rawType: 'boolean' }, null),
    ],
  };
  const projection = {
    ...PROJECTION,
    components: {
      ...PROJECTION.components,
      'al-widget': {
        componentProperties: [
          ...PROJECTION.components['al-widget'].componentProperties,
          { name: 'Legacy', type: 'VARIANT', values: ['Lg', 'Sm'] },
          { name: 'Show Help', type: 'BOOLEAN', values: null },
        ],
      },
    },
  };
  const cem = cemWith(['widget', 'panel-set', 'sheet', 'ghost'], {
    'al-widget': {
      members: [{ kind: 'field', name: 'legacySize', deprecated: 'Use `size`.' }],
      attributes: [{ name: 'hideHelp', fieldName: 'hideHelp', deprecated: true }],
    },
  });
  const root = makeRepo({ contracts: { 'al-widget': widget }, projection, cem });
  const res = run(root);
  assert('exits 0', res.status === 0);
  const wc = read(root, 'al-widget.wc.figma.ts');
  assert('a deprecated prop bound by the contract reaches no accessor', !wc.includes('const legacySize') && !wc.includes("'Legacy'"));
  assert('a deprecated prop is never picked by a convention either', !wc.includes('const hideHelp'));
  assert('the header names it', /Deprecated in code, never mapped: hideHelp; legacySize\./.test(wc));
  const skipped = skippedOf(root);
  assert('skipped.json lists it with the CEM replacement text',
    skipped.propsDeprecatedInCode.some((row) => row.prop === 'legacySize' && row.contractBinding === 'Legacy' && /Use `size`/.test(row.reason)));
  assert('  ...a bare `deprecated: true` still gets a reason', skipped.propsDeprecatedInCode.some((row) => row.prop === 'hideHelp' && /deprecated in code/.test(row.reason)));
  assert('the property only a deprecated prop claimed is unmapped, and says so',
    skipped.figmaPropertiesUnmapped.some((row) => row.property === 'Legacy' && /`legacySize`, which is deprecated in code/.test(row.reason)));
  assert('  ...as is the convention it would have matched',
    skipped.figmaPropertiesUnmapped.some((row) => row.property === 'Show Help' && /deprecated in code/.test(row.reason)));
  assert('the console counts them', /deprecated prop\(s\) never mapped: .*al-widget\.legacySize/.test(res.out));
}

console.log('\n16. "Text" never becomes an aria-only `label` (al-breadcrumbs, review §1.3)');
{
  const trail = {
    id: 'al-trail',
    name: 'Trail',
    version: '1.0.0',
    status: 'source',
    description: 'Component: al-trail',
    props: [prop('label', { type: 'string', rawType: 'string', description: 'Accessible name of the navigation landmark.' }, null)],
    events: [],
    slots: [{ name: '', description: 'The `<al-widget>` elements, in order.' }],
    composition: { renders: [] },
    bindings: { code: codeBinding('trail'), figma: figmaBinding('al-trail', '7777:1', 'Trail') },
  };
  const root = makeRepo({
    contracts: { 'al-widget': WIDGET, 'al-trail': trail },
    projection: { ...PROJECTION, components: { ...PROJECTION.components, 'al-trail': { componentProperties: [{ name: 'Text', type: 'TEXT', values: null }] } } },
    cem: cemWith(['widget', 'trail']),
  });
  assert('exits 0', run(root).status === 0);
  const wc = read(root, 'al-trail.wc.figma.ts');
  assert('the canvas copy is not printed as the landmark name', !wc.includes("getString('Text')") && !wc.includes(' label="'));
  assert('  ...it is named: `label` is an accessible name only',
    skippedOf(root).figmaPropertiesUnmapped.some((row) => row.tag === 'al-trail' && row.property === 'Text' && /accessible name only/.test(row.reason)));
}

console.log('\n17. al-icon: the Icon wrapper glyph -> <al-icon name>, printed by every "Icon X" swap (owner decision 2026-11-29)');
{
  const projection = {
    ...PROJECTION,
    components: {
      ...PROJECTION.components,
      'al-widget': {
        componentProperties: [
          ...PROJECTION.components['al-widget'].componentProperties,
          { name: 'Icon Before', type: 'INSTANCE_SWAP', values: null },
        ],
      },
    },
  };
  const root = makeRepo({
    contracts: { 'al-widget': WIDGET, 'al-icon': ICON },
    projection,
    cem: cemWith(['widget', 'icon']),
    iconWrapper: true,
  });
  const res = run(root);
  assert('exits 0', res.status === 0);
  assert('al-icon gets both templates', outFiles(root).includes('al-icon.wc.figma.ts') && outFiles(root).includes('al-icon.react.figma.ts'));
  const icon = read(root, 'al-icon.wc.figma.ts');
  const iconReact = read(root, 'al-icon.react.figma.ts');
  assert('attached to the Icon wrapper the contract pins', icon.startsWith('// url=https://www.figma.com/design/FIXTUREKEY/?node-id=3598-836\n'));
  assert('reads the glyph as the set\'s one nested instance (the live master holds it in a native slot)',
    icon.includes("const nameLayers = instance.findLayers((node) => node.type === 'INSTANCE')"));
  const glyph = (name) => fakeInstance({ layers: [{ type: 'INSTANCE', name }] });
  assert('executed: ArrowArcLeft -> <al-icon name="arrow-arc-left">', execTemplate(icon, glyph('ArrowArcLeft')).example === '<al-icon name="arrow-arc-left"></al-icon>');
  assert('executed: a single-letter word keeps its hyphen (ArrowUDownLeft)', execTemplate(icon, glyph('ArrowUDownLeft')).example.includes('name="arrow-u-down-left"'));
  assert('executed: no nested glyph -> no name attribute, never a guess', execTemplate(icon, fakeInstance({ layers: [] })).example === '<al-icon></al-icon>');
  assert('executed: two nested instances -> no name attribute either',
    execTemplate(icon, fakeInstance({ layers: [{ type: 'INSTANCE', name: 'A' }, { type: 'INSTANCE', name: 'B' }] })).example === '<al-icon></al-icon>');
  assert('the slot variant a parent asks for keeps slot="before"', execTemplate(icon, glyph('Plus')).props.slotBefore === '<al-icon slot="before" name="plus"></al-icon>');
  assert('React renders the same name on <ALIcon>', execTemplate(iconReact, glyph('MagnifyingGlass')).example === '<ALIcon name="magnifying-glass"></ALIcon>');

  const widget = read(root, 'al-widget.wc.figma.ts');
  assert('the parent reads its "Icon Before" swap and renders al-icon\'s slot variant',
    widget.includes("const iconBefore = instance.getInstanceSwap('Icon Before')") && widget.includes("iconBefore.codeConnectId() === 'al-icon'"));
  const swapped = fakeInstance({ codeConnectId: 'al-icon', template: icon, layers: [{ type: 'INSTANCE', name: 'CheckCircle' }] });
  const shown = execTemplate(widget, fakeInstance({ props: { 'Slot Before': true, Text: 'Save' }, swaps: { 'Icon Before': swapped } })).example;
  assert('executed: Slot Before on -> <al-icon slot="before" name="check-circle"> before the text',
    shown.includes('\n  <al-icon slot="before" name="check-circle"></al-icon>') && shown.indexOf('check-circle') < shown.indexOf('Save'));
  const hidden = execTemplate(widget, fakeInstance({ props: { 'Slot Before': false, Text: 'Save' }, swaps: { 'Icon Before': swapped } })).example;
  assert('executed: Slot Before off -> no icon', !hidden.includes('al-icon'));
  assert('the before slot is no longer reported as unconnectable', !skippedOf(root).slotContentNotConnected.some((row) => row.tag === 'al-widget' && row.slot === 'before'));

  // The kebab rule against the REAL Phosphor catalog: every glyph's `pascalName` (its
  // Figma component name) must come back as its `name` (what al-icon reads).
  const { kebabFromComponentName } = await import('../contracts/build-code-connect.mjs');
  const catalog = readFileSync(join(ROOT, 'libs/al-web-components/components/icon/catalog.ts'), 'utf8');
  const pairs = [...catalog.matchAll(/"name":"([^"]+)","pascalName":"([^"]+)"/g)].map((m) => [m[1], m[2]]);
  const wrong = pairs.filter(([name, pascal]) => kebabFromComponentName(pascal) !== name);
  assert(`PascalCase -> kebab is exact over the whole Phosphor catalog (${pairs.length} glyphs)`, pairs.length > 1000 && wrong.length === 0);
  const sample = pairs.filter((_, i) => i % 97 === 0);
  assert('  ...and the TEMPLATE expression agrees with it on a sample',
    sample.every(([name, pascal]) => execTemplate(icon, glyph(pascal)).example === `<al-icon name="${name}"></al-icon>`));
}

console.log('\n18. Only contracts pinned to the project\'s registered Figma file are emitted (positive identity check)');
{
  const elsewhere = {
    ...SHEET,
    bindings: {
      ...SHEET.bindings,
      figma: { fileKey: 'OTHERKEY', componentSetName: 'Sheet', nodeId: '4444:5555', url: 'https://www.figma.com/design/OTHERKEY/?node-id=4444-5555' },
    },
  };
  const root = makeRepo({ contracts: { 'al-widget': WIDGET, 'al-sheet': elsewhere } });
  const res = run(root);
  assert('exits 0', res.status === 0);
  assert('nothing is emitted for a set on another file', !outFiles(root).some((f) => f.startsWith('al-sheet')));
  assert('  ...it is NAMED, with the file it points at',
    skippedOf(root).componentsOnAnotherFigmaFile.some((row) => row.tag === 'al-sheet' && /OTHERKEY/.test(row.detail)));
  assert('  ...and on the console', /pinned to another Figma file/.test(res.out));
  const unregistered = makeRepo({ dsProjects: null });
  const refused = run(unregistered);
  assert('with no registered file key the generator REFUSES (exit 2) rather than trusting the contracts',
    refused.status === 2 && /no Figma fileKey registered/.test(refused.out));
}

// ── teardown ────────────────────────────────────────────────────────────

for (const root of TEMP_ROOTS) {
  try {
    rmSync(root, { recursive: true, force: true });
  } catch {
    /* a temp dir that will not delete is not a test failure */
  }
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL === 0 ? 0 : 1);
