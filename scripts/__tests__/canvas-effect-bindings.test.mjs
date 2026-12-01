#!/usr/bin/env node
/**
 * Self-test for scripts/contracts/figma/canvas-bindings.mjs — the plugin-side
 * bound-variable collector extract-canvas.mjs runs in the Figma sandbox — and
 * for what diff-contracts makes of its output.
 *
 * Until 2026-11-30 the collector read fills and strokes only, so an effect
 * bound to a colour variable (al-input's Focus halo, a DROP_SHADOW bound to
 * theme/color/border/primary-weak) and an applied effect style never reached
 * the canvas contract, and diff-contracts reported each as missing-in-canvas.
 * The snippet is executed here against a fake `figma` global, exactly as the
 * sandbox would run it.
 *
 * Run: node scripts/__tests__/canvas-effect-bindings.test.mjs
 */
import { collectBoundVariablesSnippet, effectStyleTokenByName } from '../contracts/figma/canvas-bindings.mjs';
import { diffContracts } from '../../libs/altitude-mcp/src/lib/contract-diff.mjs';

let PASS = 0;
let FAIL = 0;
function assert(desc, cond, detail) {
  if (cond) { console.log(`  ok - ${desc}`); PASS++; }
  else { console.log(`  NOT OK - ${desc}${detail === undefined ? '' : ` -> ${JSON.stringify(detail)}`}`); FAIL++; }
}

const VARS = {
  'V:halo': 'theme/color/border/primary-weak',
  'V:spread': 'theme/border-width/md',
  'V:bg': 'theme/color/background/neutral-default',
  'V:inner': 'theme/color/shadow/inner',
};
const STYLES = { 'S:lg': 'box-shadow/lg', 'S:odd': 'elevation/custom' };
const fakeFigma = {
  variables: { getVariableByIdAsync: async (id) => (VARS[id] ? { name: VARS[id] } : null) },
  getStyleByIdAsync: async (id) => (STYLES[id] ? { name: STYLES[id] } : null),
};
const alias = (id) => ({ type: 'VARIABLE_ALIAS', id });
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const collect = new AsyncFunction('figma', 'node', `
  async function resolveVar(id) {
    try { const v = await figma.variables.getVariableByIdAsync(id); return v ? v.name : null; } catch (e) { return null; }
  }
  ${collectBoundVariablesSnippet()}
  return await collectBoundVariables(node);
`);

console.log('canvas-bindings: effect bindings and effect styles');

// 1. A bound effect colour (and a bound spread) on a frame with no style.
const halo = await collect(fakeFigma, {
  fills: [{ type: 'SOLID', boundVariables: { color: alias('V:bg') } }],
  effects: [{ type: 'DROP_SHADOW', spread: 3, boundVariables: { color: alias('V:halo'), spread: alias('V:spread') } }],
});
assert('effects[0].color resolves to the bound variable name', halo['effects[0].color'] === 'theme/color/border/primary-weak', halo);
assert('effects[0].spread is reported too', halo['effects[0].spread'] === 'theme/border-width/md', halo);
assert('fills keep working beside effects', halo['fills[0].color'] === 'theme/color/background/neutral-default', halo);
assert('no effectStyle key without a style', !('effectStyle' in halo), halo);

// 2. An applied effect style is reported as the code token it stands for, and
//    the style's own effect internals are NOT charged to the node.
const panel = await collect(fakeFigma, {
  effectStyleId: 'S:lg',
  effects: [{ type: 'DROP_SHADOW', spread: -8, boundVariables: { color: alias('V:inner') } }],
});
assert('effect style box-shadow/lg -> theme/box-shadow/lg', panel.effectStyle === 'theme/box-shadow/lg', panel);
assert('a styled node does not report its style\'s effect bindings', !Object.keys(panel).some((k) => k.startsWith('effects[')), panel);

// 3. An unmapped style keeps its own name (it must surface, not vanish).
const odd = await collect(fakeFigma, { effectStyleId: 'S:odd', effects: [] });
assert('an unmapped effect style keeps its own name', odd.effectStyle === 'elevation/custom', odd);

// 4. Unbound effects and figma.mixed-free nodes stay empty.
const plain = await collect(fakeFigma, { effects: [{ type: 'DROP_SHADOW', spread: 0 }] });
assert('an unbound effect reports nothing', Object.keys(plain).length === 0, plain);

// 5. The reverse map covers both spellings the file uses.
const rev = effectStyleTokenByName();
assert('reverse map: theme/box-shadow/md and box-shadow/md both -> theme/box-shadow/md',
  rev['theme/box-shadow/md'] === 'theme/box-shadow/md' && rev['box-shadow/md'] === 'theme/box-shadow/md', rev);

// 6. diff-contracts: a code box-shadow binding is satisfied by the canvas's
//    effect binding / effect style, and still reported when the canvas has none.
const binding = (figma) => ({ code: `--al-${figma.replace(/\//g, '-')}`, figma });
const codeContract = {
  id: 'al-input',
  props: [],
  slots: [],
  events: [],
  states: ['focus'],
  anatomySource: 'measured',
  anatomy: {
    root: { tag: 'div', tokens: { 'background-color': binding('theme/color/background/neutral-default') }, children: [] },
    stateOverrides: { focus: { 0: { 'box-shadow': binding('theme/color/border/primary-weak') } } },
    cases: [{ root: { tag: 'div', tokens: { 'box-shadow': binding('theme/box-shadow/lg') }, children: [] } }],
  },
};
const canvasWith = (own) => ({
  id: 'al-input',
  anatomySource: 'observed',
  props: [],
  variants: [],
  tokensOwn: own,
  tokensNested: {},
  anatomy: { name: 'State=Default', type: 'COMPONENT', boundVariables: {}, children: [] },
});
const tokenRows = (canvas) => diffContracts({ codeContract, canvasContract: canvas }).disagreements.filter((d) => d.dimension === 'token-binding');
const ownFrom = (...maps) => [...new Set(maps.flatMap((m) => Object.values(m)))].sort();

const fixed = tokenRows(canvasWith(ownFrom(halo, panel)));
assert('with effect bindings collected, no box-shadow token is missing-in-canvas',
  !fixed.some((d) => d.kind === 'missing-in-canvas' && ['theme/color/border/primary-weak', 'theme/box-shadow/lg'].includes(d.key)), fixed);

const before = tokenRows(canvasWith(['theme/color/background/neutral-default']));
assert('without them (the old collector) both are reported missing-in-canvas',
  ['theme/color/border/primary-weak', 'theme/box-shadow/lg'].every((k) => before.some((d) => d.kind === 'missing-in-canvas' && d.key === k)), before);

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
