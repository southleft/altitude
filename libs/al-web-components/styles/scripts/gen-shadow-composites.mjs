#!/usr/bin/env node
/**
 * gen-shadow-composites.mjs — writes the box-shadow composites in
 * tier-02-semantic/effects.json from the shadow geometry beside them.
 *
 *   node libs/al-web-components/styles/scripts/gen-shadow-composites.mjs           write the composites
 *   node libs/al-web-components/styles/scripts/gen-shadow-composites.mjs --check   exit 1 if stale
 *
 * A rung is authored once, as geometry parts
 * (`semantic.effect.shadow.box.<drop|inner>.<rung>.{offset-x,offset-y,blur,spread}`,
 * one variable per scalar, as Figma stores it). The composite every consumer
 * reads (`semantic.effect.box-shadow.<rung>`, `…box-shadow.inset.<rung>`) is a
 * different shape, and DTCG forbids one node being both a token and a group,
 * so it lives at its own path. Mortar derives it in a build preprocessor
 * (src/tokens/scripts/shadow-composites.js); here it is generated INTO the
 * source instead, because about a dozen tools read the tier folders directly
 * (resolver, docs, MCP, Figma plan, metadata and tier gates) and each would
 * need the derivation. The output is tracked, as `_recipes.scss` is: adding
 * a rung to the geometry is one edit plus this script, and `--check` fails CI
 * when the two disagree.
 *
 * Generated per rung: `$type` and `$value`. Everything else on an existing
 * composite (`$description`, `$extensions`: uuid, usage, introduced) is kept
 * verbatim, and a new rung's metadata comes from `pnpm generate:token-metadata`.
 * A rung whose geometry is a group of numbered layers (`…md.1`, `…md.2`)
 * becomes a layered composite, as in Mortar (#474).
 *
 * Scope: the base file only. A theme that rebinds a composite outright
 * (theme.southleft.json: transparent and two-layer shadows) is authored, and
 * stays authored. Text shadows get no composite (component/token-architecture-tooling).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const FILE = path.join(ROOT, 'libs/al-web-components/styles/tokens/tier-02-semantic/effects.json');

// Which composite a kind writes, and the shadow colour it reads.
const KINDS = {
  drop: { target: [], color: 'semantic.color.shadow.@', inset: false },
  inner: { target: ['inset'], color: 'semantic.color.shadow.box.inner', inset: true },
};
const PARTS = ['offset-x', 'offset-y', 'blur', 'spread'];

const isGroup = (node) => node && typeof node === 'object' && !('$value' in node);
const keys = (node) => Object.keys(node).filter((k) => !k.startsWith('$'));

const source = fs.readFileSync(FILE, 'utf8');
const tree = JSON.parse(source);
const effect = tree.semantic.effect;
const findings = [];

function layer(base, kind) {
  return {
    color: `{${KINDS[kind].color}}`,
    offsetX: `{${base}.offset-x}`,
    offsetY: `{${base}.offset-y}`,
    blur: `{${base}.blur}`,
    spread: `{${base}.spread}`,
    inset: KINDS[kind].inset,
  };
}

function compositeValue(kind, rung, parts) {
  const base = `semantic.effect.shadow.box.${kind}.${rung}`;
  if (PARTS.every((p) => p in parts)) return layer(base, kind);
  const layers = keys(parts).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b);
  const complete = layers.filter((n) => PARTS.every((p) => p in parts[n]));
  if (layers.length && complete.length === layers.length) return layers.map((n) => layer(`${base}.${n}`, kind));
  findings.push(`${base}: needs ${PARTS.join(', ')}, or numbered layers that each have them`);
  return null;
}

effect['box-shadow'] ??= {};
for (const [kind, { target }] of Object.entries(KINDS)) {
  const geometry = effect.shadow?.box?.[kind] ?? {};
  let parent = effect['box-shadow'];
  for (const segment of target) parent = parent[segment] ??= {};

  const rungs = keys(geometry).filter((r) => isGroup(geometry[r]));
  for (const rung of rungs) {
    const value = compositeValue(kind, rung, geometry[rung]);
    if (!value) continue;
    // Existing keys keep their position and metadata; only the value is generated.
    parent[rung] = parent[rung] ? { ...parent[rung], $type: parent[rung].$type ?? 'shadow', $value: value } : { $type: 'shadow', $value: value };
  }
  // A composite whose geometry is gone is removed, so it cannot outlive its rung.
  for (const rung of keys(parent)) {
    if (!isGroup(parent[rung]) && !rungs.includes(rung)) delete parent[rung];
  }
}

if (findings.length) {
  for (const f of findings) console.error(`  ${f}`);
  console.error(`shadow-composites: ${findings.length} incomplete rung(s)`);
  process.exit(1);
}

const text = `${JSON.stringify(tree, null, 2)}\n`;
const count = Object.values(KINDS).reduce((n, { target }) => {
  let node = effect['box-shadow'];
  for (const segment of target) node = node[segment];
  return n + keys(node).filter((k) => !isGroup(node[k])).length;
}, 0);
const rel = path.relative(ROOT, FILE);
if (process.argv.includes('--check')) {
  if (text !== source) {
    console.error(`check:shadow-composites: ${rel} is stale. Run: pnpm tokens:shadows`);
    process.exit(1);
  }
  console.log(`check:shadow-composites: ${count} composite(s), current with their geometry`);
} else {
  if (text !== source) fs.writeFileSync(FILE, text);
  console.log(`shadow-composites: ${count} composite(s) -> ${rel}${text === source ? ' (unchanged)' : ''}`);
}
