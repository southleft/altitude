#!/usr/bin/env node
/**
 * recipe-browser.test.mjs — the recipe slot model, proven in Chromium against
 * the built project bundles (TOK-13, #100; .altitude/RECIPES.md).
 *
 * Compiles a probe that wears the generated focus-ring mixin, then checks:
 *   1. unassigned, the probe gets the semantic value of ITS context, so a
 *      nested data-al-color-scheme subtree flips it (the defect a declared slot has);
 *   2. assigning a slot on a subtree restyles the wearers inside it only;
 *   3. assigning a slot on :root restyles every wearer;
 *   4. the appearance axis: default is the mixin fallback, a mode applies on
 *      its region, an island inside it re-resolves, default resets.
 *
 * Needs build:tokens (dist). Runs as `pnpm test:recipes`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUNDLES = path.join(ROOT, 'libs/al-web-components/styles/dist/css/project');
if (!fs.existsSync(BUNDLES)) {
  console.error('test:recipes: dist is missing. Run: pnpm --filter @southleft/al-web-components build:tokens');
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

const surfaceProbe = sass.compileString(
  `@use 'recipes' as *;
   .surface { @include al-recipe-surface; display: block; }
   .raised { color: var(--al-semantic-color-layer-raised); }`,
  { loadPaths: [path.join(ROOT, 'libs/al-web-components/styles/core/mixins')] },
).css;

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();
try {
  for (const project of fs.readdirSync(BUNDLES).filter((f) => f.endsWith('.css')).map((f) => path.basename(f, '.css'))) {
    console.log(`\n${project}`);
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html data-al-color-scheme="dark"><head>
      <style>${fs.readFileSync(path.join(BUNDLES, `${project}.css`), 'utf8')}</style><style>${probe}</style></head><body>
      <i id="root" class="wear"></i><i id="root-want" class="want"></i>
      <div data-al-color-scheme="light"><i id="nested" class="wear"></i><i id="nested-want" class="want"></i></div>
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

    // The appearance axis (lore decision/recipe-axis-modes-declare-slots): the
    // default mode is the mixin's fallback; another mode is declared on
    // [data-al-appearance] and re-declared on an island inside its region.
    const surface = await browser.newPage();
    await surface.setContent(`<!doctype html><html data-al-color-scheme="dark"><head>
      <style>${fs.readFileSync(path.join(BUNDLES, `${project}.css`), 'utf8')}</style><style>${surfaceProbe}</style></head><body>
      <i id="plain" class="surface"></i>
      <div data-al-appearance="elevated"><i id="elevated" class="surface"></i><i id="raised-dark" class="raised"></i>
        <div data-al-color-scheme="light"><i id="island" class="surface"></i><i id="raised-light" class="raised"></i></div>
        <div data-al-appearance="default"><i id="reset" class="surface"></i></div>
      </div>
      <div data-al-appearance="outlined"><i id="outlined" class="surface"></i></div>
      <div data-al-appearance="surface"><i id="surface" class="surface"></i></div>
    </body></html>`);
    const s = await surface.evaluate(() => {
      const cs = (id) => getComputedStyle(document.getElementById(id));
      const pick = (id) => ({ bg: cs(id).backgroundColor, border: cs(id).borderTopWidth, shadow: cs(id).boxShadow, blur: cs(id).backdropFilter, image: cs(id).backgroundImage, pad: cs(id).paddingTop });
      return { plain: pick('plain'), elevated: pick('elevated'), island: pick('island'), reset: pick('reset'), outlined: pick('outlined'), surface: pick('surface'), raisedDark: cs('raised-dark').color, raisedLight: cs('raised-light').color };
    });
    ok(s.plain.bg === 'rgba(0, 0, 0, 0)' && s.plain.border === '0px' && s.plain.pad === '0px', 'no appearance: the default mode (transparent, no edge, no inset)', JSON.stringify(s.plain));
    ok(s.elevated.bg === s.raisedDark && s.elevated.border !== '0px' && s.elevated.shadow !== 'none' && s.elevated.pad !== '0px', 'elevated: the raised layer, an edge, a shadow and the card inset', JSON.stringify(s.elevated));
    ok(s.island.bg === s.raisedLight && s.raisedLight !== s.raisedDark, 'a light island inside an elevated region resolves the slot in light', `${s.island.bg} vs ${s.raisedLight}`);
    ok(s.reset.bg === s.plain.bg && s.reset.border === '0px', 'data-al-appearance="default" resets a region to the recipe', JSON.stringify(s.reset));
    ok(s.outlined.bg === s.plain.bg && s.outlined.border !== '0px' && s.outlined.shadow === s.plain.shadow && s.outlined.pad !== '0px', 'outlined: transparent, an edge and the card inset, the default (no) shadow', JSON.stringify(s.outlined));
    ok(s.surface.bg === s.raisedDark && s.surface.border !== '0px' && s.surface.shadow === s.plain.shadow, 'surface: the raised layer and an edge, the default (no) shadow', JSON.stringify(s.surface));
    await surface.close();
  }
} finally {
  await browser.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
