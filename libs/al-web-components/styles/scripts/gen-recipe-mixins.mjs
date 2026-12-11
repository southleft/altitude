#!/usr/bin/env node
/**
 * gen-recipe-mixins.mjs — writes styles/core/mixins/_recipes.scss from the
 * Tier 3 recipe source (TOK-13, #100; model: .altitude/RECIPES.md).
 *
 *   node libs/al-web-components/styles/scripts/gen-recipe-mixins.mjs           write the mixins
 *   node libs/al-web-components/styles/scripts/gen-recipe-mixins.mjs --check   exit 1 if stale or invalid
 *
 * The output is tracked, so components compile from a bare clone and a recipe
 * change shows up in review as the mixin diff it causes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderRecipeMixins } from '../tokens/scripts/model-recipe.mjs';
import { recipeFiles } from '../tokens/scripts/model-layout.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const DTCG = path.join(ROOT, 'libs/al-web-components/styles/tokens');
const OUT = path.join(ROOT, 'libs/al-web-components/styles/core/mixins/_recipes.scss');

// Every top-level recipe, then each recipe axis's default mode (the recipe its
// other modes restate; styles/tokens/scripts/model-layout.mjs recipeFiles()).
const files = {};
for (const f of recipeFiles(DTCG)) files[f] = JSON.parse(fs.readFileSync(path.join(DTCG, f), 'utf8'));
const { text, slots, findings } = renderRecipeMixins(files);
for (const f of findings) console.error(`  ${f.file} :: ${f.path} — ${f.message}`);
if (findings.length) {
  console.error(`recipe-mixins: ${findings.length} invalid slot(s)`);
  process.exit(1);
}
const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
if (process.argv.includes('--check')) {
  if (current !== text) {
    console.error('check:recipe-mixins: styles/core/mixins/_recipes.scss is stale. Run: pnpm tokens:recipes');
    process.exit(1);
  }
  console.log(`check:recipe-mixins: ${slots.length} slot(s) in ${Object.keys(files).length} recipe file(s), mixins current`);
} else {
  if (current !== text) fs.writeFileSync(OUT, text);
  console.log(`recipe-mixins: ${slots.length} slot(s) from ${Object.keys(files).length} recipe file(s) -> ${path.relative(ROOT, OUT)}`);
}
