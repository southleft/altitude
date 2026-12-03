#!/usr/bin/env node
/**
 * recipe-browser.test.mjs — the recipe slot model, proven in Chromium against
 * the built project bundles (TOK-13, #100; .altitude/RECIPES.md).
 *
 * Compiles a probe that wears the generated focus-ring mixin, then checks:
 *   1. unassigned, the probe gets the semantic value of ITS context, so a
 *      nested data-al-mode subtree flips it (the defect a declared slot has);
 *   2. assigning a slot on a subtree restyles the wearers inside it only;
 *   3. assigning a slot on :root restyles every wearer.
 *
 * Needs build:tokens (dist-v5). Runs as `pnpm test:recipes`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUNDLES = path.join(ROOT, 'libs/al-web-components/styles/dist-v5/css/project');
if (!fs.existsSync(BUNDLES)) {
  console.error('test:recipes: dist-v5 is missing. Run: pnpm --filter @southleft/al-web-components build:tokens');
  process.exit(1);
}

let passed = 0;
let failed = 0;
function ok(cond, label, detail = '') {
  if (cond) passed += 1;
  else failed += 1;
  console.log(`  ${cond ? 'ok' : 'FAIL'} - ${label}${cond || !detail ? '' : `\n      ${detail}`}`);
}

const probe = sass.compileString(
  `@use 'recipes' as *;
   .wear { @include al-recipe-focus-ring; }
   .want { color: var(--al-semantic-color-border-focus-ring); outline-width: var(--al-semantic-border-width-md); }`,
  { loadPaths: [path.join(ROOT, 'libs/al-web-components/styles/core/mixins')] },
).css;

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();
try {
  for (const project of fs.readdirSync(BUNDLES).filter((f) => f.endsWith('.css')).map((f) => path.basename(f, '.css'))) {
    console.log(`\n${project}`);
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html data-al-mode="dark"><head>
      <style>${fs.readFileSync(path.join(BUNDLES, `${project}.css`), 'utf8')}</style><style>${probe}</style></head><body>
      <i id="root" class="wear"></i><i id="root-want" class="want"></i>
      <div data-al-mode="light"><i id="nested" class="wear"></i><i id="nested-want" class="want"></i></div>
      <div style="--al-recipe-focus-ring-color: rgb(255, 0, 0)"><i id="assigned" class="wear"></i></div>
    </body></html>`);
    const read = () =>
      page.evaluate(() => {
        const cs = (id) => getComputedStyle(document.getElementById(id));
        return {
          root: cs('root').outlineColor,
          rootWant: cs('root-want').color,
          nested: cs('nested').outlineColor,
          nestedWant: cs('nested-want').color,
          assigned: cs('assigned').outlineColor,
          width: cs('root').outlineWidth,
          nestedWidth: cs('nested').outlineWidth,
          wantWidth: cs('root-want').outlineWidth,
        };
      });
    const v = await read();
    ok(v.root === v.rootWant, 'unassigned: the slot falls back to the semantic focus-ring colour', `${v.root} vs ${v.rootWant}`);
    ok(v.nested === v.nestedWant, 'unassigned inside a nested scheme: it re-resolves to that scheme', `${v.nested} vs ${v.nestedWant}`);
    ok(v.root !== v.nested || v.rootWant === v.nestedWant, 'the two schemes are actually told apart (or the project uses one value for both)');
    ok(v.assigned === 'rgb(255, 0, 0)', 'a slot assigned on a subtree restyles the wearer inside it', v.assigned);
    ok(v.root !== 'rgb(255, 0, 0)', '…and only inside it');
    ok(v.width === v.wantWidth, 'width falls back to semantic.border.width.md', `${v.width} vs ${v.wantWidth}`);
    await page.evaluate(() => document.documentElement.style.setProperty('--al-recipe-focus-ring-width', '5px'));
    const w = await read();
    ok(w.width === '5px' && w.nestedWidth === '5px', 'a slot assigned on :root restyles every wearer, nested scheme included', `${w.width}, ${w.nestedWidth}`);
    await page.close();
  }
} finally {
  await browser.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
