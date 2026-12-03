#!/usr/bin/env node
/**
 * check-token-legacy.mjs — no v2 token name disappears by accident (TOK-05, #92).
 *
 * Reads the BUILT artifacts (dist-v5/css/project/*.css, dist-v5/axes.json,
 * dist-v5/core/variables.scss) and checks every entry of
 * .altitude/token-rename-map.json:
 *
 *   renamed / private / restructured   must still be declared, in every project
 *                                      bundle (or by the axis rules / Sass, where
 *                                      it always lived). FAIL otherwise.
 *   removed                            reported while still declared (pending),
 *                                      counted once gone. Never fails: a removal
 *                                      is deliberate and carries its reason in
 *                                      the map.
 *
 * Also fails when any built file names a primitive (`al-primitive-*`):
 * primitives are private, so such a reference resolves to nothing.
 *
 * Values are check:token-equivalence's job; this is presence only, so it needs
 * no browser. Needs build:tokens.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { declaredNames, coverage } from './lib/legacy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const V5 = path.join(ROOT, 'libs/al-web-components/styles/dist-v5');
const projectDir = path.join(V5, 'css/project');
if (!fs.existsSync(projectDir)) {
  console.error('check:token-legacy: dist-v5 is missing. Run: pnpm --filter @southleft/al-web-components build:tokens');
  process.exit(1);
}

const projectCss = Object.fromEntries(
  fs.readdirSync(projectDir).filter((f) => f.endsWith('.css')).map((f) => [path.basename(f, '.css'), fs.readFileSync(path.join(projectDir, f), 'utf8')]),
);
const scssFile = path.join(V5, 'core/variables.scss');
const declared = declaredNames({
  projectCss,
  axes: JSON.parse(fs.readFileSync(path.join(V5, 'axes.json'), 'utf8')),
  scss: fs.existsSync(scssFile) ? fs.readFileSync(scssFile, 'utf8') : '',
});
const renameMap = JSON.parse(fs.readFileSync(path.join(ROOT, '.altitude/token-rename-map.json'), 'utf8'));
const r = coverage({ renameMap, declared });

// Primitives are private: no built file may name one. A leak is a var() to a
// property nothing declares, which computes to nothing (TOK-07 found one in the
// axis rules).
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const leaks = walk(V5).filter((f) => fs.readFileSync(f, 'utf8').includes('al-primitive-'));
for (const f of leaks) console.error(`  PRIVATE PRIMITIVE NAMED in ${path.relative(ROOT, f)}`);

console.log(`check:token-legacy: ${r.kept} v2 names still declared, ${r.gone} removed, ${r.pending.length} removals pending, ${r.missing.length} missing`);
for (const m of r.missing.slice(0, 40)) {
  console.error(`  MISSING ${m.name} (${m.status})${m.declaredIn.length ? ` — only in ${m.declaredIn.join(', ')}` : ''}`);
}
if (r.missing.length > 40) console.error(`  …and ${r.missing.length - 40} more`);
process.exit(r.missing.length || leaks.length ? 1 : 0);
