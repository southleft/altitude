#!/usr/bin/env node
/**
 * typography-recipe.test.mjs — the typography recipe renders every preset
 * exactly as v2 did (TOK-19, #106).
 *
 * For each preset x weight, in each project bundle and colour scheme, compares
 * the computed font-family / size / weight / line-height / letter-spacing /
 * style of:
 *   v2  font: var(--al-theme-typography-<preset>) + the weight and the tracking
 *       companion, which is what the v2 mixins wrote (the names are still
 *       emitted through v3);
 *   v3  @include al-recipe-typography-<preset>[-<weight>], now the recipe.
 * Plus the responsive step-down below the md breakpoint for every heading and
 * display weight, and a 125% root font size (both must scale as rem). Needs build:tokens (dist-v5). Runs in `pnpm test:recipes`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUNDLES = path.join(ROOT, 'libs/al-web-components/styles/dist-v5/css/project');
if (!fs.existsSync(BUNDLES)) {
  console.error('typography-recipe: dist-v5 is missing. Run: pnpm --filter @southleft/al-web-components build:tokens');
  process.exit(1);
}

const PRESETS = ['body-xs', 'body-sm', 'body-md', 'body-lg', 'heading-sm', 'heading-md', 'heading-lg', 'display-sm', 'display-md', 'display-lg'];
const WEIGHTS = ['regular', 'medium', 'semibold', 'bold'];
const DOWN = { 'heading-sm': 'body-lg', 'heading-md': 'heading-sm', 'heading-lg': 'heading-md', 'display-sm': 'heading-lg', 'display-md': 'display-sm', 'display-lg': 'display-md' };
const PROPS = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'fontStyle'];

const v2 = (preset, weight, scaleFrom = preset) => {
  const ls = weight === 'regular' ? `--al-theme-typography-${preset}-letter-spacing` : `--al-theme-typography-${preset}-${weight}-letter-spacing`;
  return `font: var(--al-theme-typography-${scaleFrom});${weight === 'regular' ? '' : ` font-weight: var(--al-semantic-typography-font-weight-${weight});`} letter-spacing: var(${ls});`;
};
// The recipe mixins take ($hooks, $states, $responsive, $font): pass $responsive by name.
const mixin = (preset, weight, responsive) => (weight === 'regular' ? `al-recipe-typography-${preset}($responsive: ${responsive})` : `al-recipe-typography-${preset}-${weight}`);

let scss = `@use 'recipes' as *;\n`;
let plain = '';
const cases = [];
for (const p of PRESETS) {
  for (const w of WEIGHTS) {
    cases.push({ id: `${p}-${w}`, narrow: false });
    scss += `.v3-${p}-${w} { @include ${mixin(p, w, false)}; }\n`;
    plain += `.v2-${p}-${w} { ${v2(p, w)} }\n`;
    if (DOWN[p]) {
      // The step-down: below md the scale is the smaller preset's, the weight
      // and tracking stay this preset's (what the v2 !important kept).
      cases.push({ id: `${p}-${w}-r`, narrow: true });
      scss += `.v3-${p}-${w}-r { @include ${w === 'regular' ? `al-recipe-typography-${p}($responsive: true)` : `al-recipe-typography-${p}-${w}`}; }\n`;
      plain += `.v2-${p}-${w}-r { ${v2(p, w)} }\n@media (max-width: 768px) { .v2-${p}-${w}-r { ${v2(p, w, DOWN[p])} } }\n`;
    }
  }
}
const compiled = sass.compileString(scss, { loadPaths: [path.join(ROOT, 'libs/al-web-components/styles/core/mixins')] }).css;
const bp = /max-width:\s*([\d.]+px)/.exec(compiled)?.[1];
if (bp && bp !== '768px') plain = plain.replaceAll('max-width: 768px', `max-width: ${bp}`);

let passed = 0;
let failed = 0;
const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();
try {
  for (const project of fs.readdirSync(BUNDLES).filter((f) => f.endsWith('.css')).map((f) => path.basename(f, '.css'))) {
    for (const [scheme, root] of [['dark', ''], ['light', ''], ['dark', 'font-size: 125%']]) {
      for (const narrow of [false, true]) {
        const page = await browser.newPage({ viewport: { width: narrow ? 600 : 1400, height: 800 } });
        const ids = cases.filter((c) => c.narrow === narrow).map((c) => c.id);
        await page.setContent(`<!doctype html><html data-al-color-scheme="${scheme}" style="${root}"><head>
          <style>${fs.readFileSync(path.join(BUNDLES, `${project}.css`), 'utf8')}</style><style>${compiled}</style><style>${plain}</style></head>
          <body style="font-style: italic">${ids.map((id) => `<p class="v2-${id}">Ag</p><p class="v3-${id}">Ag</p>`).join('')}</body></html>`);
        const diffs = await page.evaluate(
          ({ ids, PROPS }) =>
            ids.flatMap((id) => {
              const a = getComputedStyle(document.querySelector(`.v2-${id}`));
              const b = getComputedStyle(document.querySelector(`.v3-${id}`));
              return PROPS.filter((p) => a[p] !== b[p]).map((p) => `${id} ${p}: v2 ${a[p]} / v3 ${b[p]}`);
            }),
          { ids, PROPS },
        );
        const label = `${project} ${scheme}${root ? ' at a 125% root' : ''} ${narrow ? 'below md' : 'wide'}: ${ids.length} preset/weight pairs`;
        if (diffs.length) {
          failed += 1;
          console.log(`  FAIL - ${label}\n      ${diffs.slice(0, 8).join('\n      ')}`);
        } else {
          passed += 1;
          console.log(`  ok - ${label} compute the same`);
        }
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
