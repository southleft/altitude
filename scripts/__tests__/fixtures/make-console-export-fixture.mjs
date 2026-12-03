#!/usr/bin/env node
/**
 * make-console-export-fixture.mjs — regenerate
 * scripts/__tests__/fixtures/figma-export.console-mcp.json, the export the
 * figma_export_tokens adapter test reads.
 *
 * The fixture is written by figma-console-mcp's OWN converter and DTCG
 * formatter (convertFigmaVariablesToDocument + format), fed a synthetic
 * Plugin-API variables payload: the variable sync plan's desired state for a
 * slice of variables the live file holds (closed over alias targets, so no
 * reference degrades to {__library:…}), in the live collections and mode
 * order, plus SEEDED DRIFT the test asserts on:
 *   opacity/40 = 50 (want 40) · animation/duration/200 = 300 (want 200 ms) ·
 *   typography/font-family/editorial = a CSS stack (want one family) ·
 *   theme/color/background/neutral-weak Dark -> color/neutral/dark/800 (want dark/950) ·
 *   border/radius/3, a Figma-only variable.
 * So the shapes are the real tool's, not a guess — re-run this when
 * figma-console-mcp changes its export format, then re-run the test.
 *
 *   node scripts/__tests__/fixtures/make-console-export-fixture.mjs [--pkg <figma-console-mcp root>] [--full <out.json>]
 *
 * --full writes the same export for EVERY live variable (not tracked; for
 * exercising `pnpm run parity:tokens-drift` at full size).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { argOf } from '../../lib/argv.mjs';
import { buildPlan } from '../../figma-parity/build-variable-sync-plan.mjs';
import { hexToFigmaRgba } from '../../lib/figma-token-values.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'figma-export.console-mcp.json');

/** The NEWEST figma-console-mcp in the npx cache (several versions can sit side by side). */
function packageRoot() {
  const explicit = argOf('--pkg');
  if (explicit) return explicit;
  const npx = join(homedir(), '.npm', '_npx');
  const found = [];
  if (existsSync(npx)) {
    for (const hash of readdirSync(npx)) {
      const root = join(npx, hash, 'node_modules', 'figma-console-mcp');
      if (!existsSync(join(root, 'dist/core/tokens/figma-converter.js'))) continue;
      const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version ?? '0.0.0';
      found.push({ root, version: version.split('.').map(Number) });
    }
  }
  found.sort((a, b) => b.version[0] - a.version[0] || b.version[1] - a.version[1] || b.version[2] - a.version[2]);
  if (found.length) return found[0].root;
  throw new Error('figma-console-mcp not found: pass --pkg <its install root> (npx -y figma-console-mcp once fills the npx cache)');
}

const SLICE = [
  'color/brand/primary/500', 'color/neutral/light/0', 'color/neutral/light/100', 'color/neutral/dark/800', 'color/neutral/dark/950',
  'opacity/40', 'opacity/100', 'typography/font-family/editorial', 'typography/font-family/primary', 'typography/font-size/14',
  'typography/line-height/20', 'typography/letter-spacing/1', 'theme/space/@', 'theme/space/xs', 'theme/border/width/@',
  'animation/duration/200', 'animation/easing/standard', 'animation/easing/ease', 'theme/animation/duration/@',
  'theme/color/background/neutral-weak', 'theme/color/background/neutral-default', 'theme/color/border/primary-default', 'theme/color/border/primary-weak',
  'theme/color/focus-ring', 'breakpoint/md', 'theme/opacity/disabled',
];

const root = packageRoot();
const tokensDir = join(root, 'dist/core/tokens');
const { convertFigmaVariablesToDocument } = await import(pathToFileURL(join(tokensDir, 'figma-converter.js')).href);
const { format } = await import(pathToFileURL(join(tokensDir, 'formatters/index.js')).href);

const { plan } = buildPlan();
const collections = plan.layout.collections.map((c, i) => ({ id: `VariableCollectionId:1:${i}`, name: c.name, modes: c.modes.map((m, j) => ({ modeId: `${i}:${j}`, name: m })) }));
const collByName = new Map(collections.map((c) => [c.name, c]));
// What the live file held on 2026-11-29: every creatable variable except the
// data-viz ones added that day, plus the two code-only families it carries.
const live = plan.variables.filter((v) => (v.createIfMissing && !/dataviz|data-viz|\/chart\//.test(v.name)) || v.name.startsWith('breakpoint/') || v.name === 'border/radius/round');
const idOf = new Map(live.map((v, i) => [v.name, `VariableID:2:${i}`]));
const native = (v, x) => {
  // A composed colour (alias + opacity, the Workiva convention) as Figma holds it.
  if (x && typeof x === 'object' && 'compose' in x) {
    const o = x.compose.opacity;
    return { color: native(v, x.compose.color), opacity: o && typeof o === 'object' ? { type: 'VARIABLE_ALIAS', id: idOf.get(o.alias) } : o };
  }
  return x && typeof x === 'object' ? { type: 'VARIABLE_ALIAS', id: idOf.get(x.alias) } : v.resolvedType === 'COLOR' ? hexToFigmaRgba(x) : x;
};
const variables = live.map((v) => {
  const c = collByName.get(v.collection);
  const values = v.values ?? Object.fromEntries(c.modes.map((m) => [m.name, 9999]));
  return {
    id: idOf.get(v.name), name: v.name, variableCollectionId: c.id, resolvedType: v.resolvedType,
    valuesByMode: Object.fromEntries(c.modes.map((m) => [m.modeId, native(v, values[m.name])])),
    scopes: v.scopes, description: 'old description', codeSyntax: {},
  };
});
const byName = new Map(variables.map((v) => [v.name, v]));
const theme = collections.find((c) => c.name === 'Tier 2 | Theme');
byName.get('opacity/40').valuesByMode['0:0'] = 50;
byName.get('animation/duration/200').valuesByMode['0:0'] = 300;
byName.get('typography/font-family/editorial').valuesByMode['0:0'] = 'Georgia, Cambria, serif';
byName.get('theme/color/background/neutral-weak').valuesByMode[theme.modes.find((m) => m.name === 'Dark').modeId] = { type: 'VARIABLE_ALIAS', id: idOf.get('color/neutral/dark/800') };
variables.push({ id: 'VariableID:9:1', name: 'border/radius/3', variableCollectionId: collByName.get('Tier 1 | Primitive').id, resolvedType: 'FLOAT', valuesByMode: { '0:0': 3 }, scopes: [], description: '' });

function exportOf(picked) {
  const { document } = convertFigmaVariablesToDocument({ collections, variables: picked }, { figmaFileKey: plan.figma.fileKey, exportedAt: '2026-11-29T00:00:00.000Z', mcpVersion: '2.4.1' });
  const res = format(document, { target: { format: 'dtcg' } });
  // lastSyncedAt is the converter's wall clock; pin it so the output is reproducible.
  return res.files[0].content.replace(/"lastSyncedAt": "[^"]+"/g, '"lastSyncedAt": "2026-11-29T00:00:00.000Z"');
}

const keep = new Set([...SLICE, 'border/radius/3']);
const nameById = new Map(variables.map((v) => [v.id, v.name]));
for (let grew = true; grew; ) {
  grew = false;
  for (const v of variables) {
    if (!keep.has(v.name)) continue;
    for (const val of Object.values(v.valuesByMode)) {
      const t = val && val.type === 'VARIABLE_ALIAS' ? nameById.get(val.id) : null;
      if (t && !keep.has(t)) {
        keep.add(t);
        grew = true;
      }
    }
  }
}
writeFileSync(OUT, exportOf(variables.filter((v) => keep.has(v.name))));
console.log(`wrote ${OUT} (${keep.size} variables, figma-console-mcp at ${root})`);
const full = argOf('--full');
if (full) {
  writeFileSync(full, exportOf(variables));
  console.log(`wrote ${full} (${variables.length} variables)`);
}
