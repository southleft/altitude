#!/usr/bin/env node
/**
 * check-token-legacy.mjs — no v2 token name disappears by accident (TOK-05, #92).
 *
 * Reads the BUILT artifacts (dist/css/project/*.css, dist/axes.json,
 * the generated styles/core/variables.scss) and checks every entry of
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
 * Values are check:token-equivalence's job; this is presence only, so it needs
 * no browser. Needs build:tokens.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { declaredNames, coverage } from './legacy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const TOKEN_DIST = path.join(ROOT, 'libs/al-web-components/styles/dist');
const projectDir = path.join(TOKEN_DIST, 'css/project');
if (!fs.existsSync(projectDir)) {
  console.error('check:token-legacy: dist is missing. Run: pnpm --filter @southleft/al-web-components build:tokens');
  process.exit(1);
}

const projectCss = Object.fromEntries(
  fs.readdirSync(projectDir).filter((f) => f.endsWith('.css')).map((f) => [path.basename(f, '.css'), fs.readFileSync(path.join(projectDir, f), 'utf8')]),
);
const scssFile = path.join(ROOT, 'libs/al-web-components/styles/core/variables.scss');
const declared = declaredNames({
  projectCss,
  axes: JSON.parse(fs.readFileSync(path.join(TOKEN_DIST, 'axes.json'), 'utf8')),
  scss: fs.existsSync(scssFile) ? fs.readFileSync(scssFile, 'utf8') : '',
});
const renameMap = JSON.parse(fs.readFileSync(path.join(ROOT, '.altitude/token-rename-map.json'), 'utf8'));
const r = coverage({ renameMap, declared });

console.log(`check:token-legacy: ${r.kept} v2 names still declared, ${r.gone} removed, ${r.pending.length} removals pending, ${r.missing.length} missing`);
for (const m of r.missing.slice(0, 40)) {
  console.error(`  MISSING ${m.name} (${m.status})${m.declaredIn.length ? ` — only in ${m.declaredIn.join(', ')}` : ''}`);
}
if (r.missing.length > 40) console.error(`  …and ${r.missing.length - 40} more`);
process.exit(r.missing.length ? 1 : 0);
