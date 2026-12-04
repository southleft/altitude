#!/usr/bin/env node
/**
 * Behavioural verification for the contrast axis, Mortar's and Figma's
 * surface window: `contrast="weak"` / `"strong"` (or `data-al-contrast` on
 * any element) slides the neutral background window — weak, @, strong — one
 * rung along the colour scheme's ladder (weaker … stronger).
 *
 * Delivered through a Vite-served static harness
 * (`.altitude/visual-compare/harness/contrast-axis.{html,js}`), the same
 * infrastructure `scripts/check-scoped-theming.mjs` uses. The harness paints
 * one swatch per rung in each region and this script reads the painted
 * colours, so a rule that exists but loses the cascade fails here.
 *
 * Claims:
 *   1. In both schemes, `weak` paints each window rung as the rung below it
 *      and `strong` as the rung above, and weaker / stronger never move.
 *   2. It works where a `:host` rule could not: on a host that also carries a
 *      mode, and on a plain element with no component.
 *   3. Nesting: a bare inner host inherits the window, `contrast="default"`
 *      resets it, and a nested `data-al-mode` region keeps it in its own
 *      scheme's values.
 *
 * Requires `pnpm --filter @southleft/al-web-components build` (dist
 * components + css + project bundles). The first page load compiles the
 * component graph through Vite on demand, which can take a minute.
 *
 *   node scripts/verify-contrast-axis.mjs
 */

import { chromium } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const require_ = createRequire(path.join(REPO, 'libs', 'al-web-components', 'package.json'));
const viteEntry = path.join(path.dirname(require_.resolve('vite/package.json')), 'dist', 'node', 'index.js');
const { createServer } = await import(pathToFileURL(viteEntry).href);

const PAGE = '/.altitude/visual-compare/harness/contrast-axis.html';
const PORT = 5199;

const dist = path.join(REPO, 'libs', 'al-web-components', 'dist');
for (const p of [path.join(dist, 'components'), path.join(dist, 'css', 'main.css'), path.join(dist, 'css', 'css', 'project', 'altitude.css')]) {
  if (!fs.existsSync(p)) {
    console.error(`[contrast-axis] ${path.relative(REPO, p)} missing — run \`pnpm --filter @southleft/al-web-components build\` first.`);
    process.exit(1);
  }
}

const failures = [];
const check = (ok, message) => {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${message}`);
  if (!ok) failures.push(message);
};

const server = await createServer({ root: REPO, configFile: false, logLevel: 'warn', server: { port: PORT, strictPort: true } });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('console', (m) => m.type() === 'error' && pageErrors.push(m.text()));

console.log('\n[contrast-axis] contrast slides the background window one rung\n');
await page.goto(`http://localhost:${PORT}${PAGE}`, { waitUntil: 'load', timeout: 120_000 });
await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 120_000 });

/** { probeId: { rung: 'rgb(…)' } } — the colour each swatch actually painted. */
const painted = await page.evaluate(() =>
  Object.fromEntries(
    [...document.querySelectorAll('[data-probe]')].map((p) => [
      p.dataset.probe,
      Object.fromEntries([...p.querySelectorAll('[data-rung]')].map((s) => [s.dataset.rung, getComputedStyle(s).backgroundColor])),
    ])
  )
);

const RUNGS = ['weaker', 'weak', '@', 'strong', 'stronger'];
const shifted = (base, by) => Object.fromEntries(
  RUNGS.map((r, i) => [r, ['weak', '@', 'strong'].includes(r) ? base[RUNGS[i + by]] : base[r]])
);
const same = (a, b) => RUNGS.every((r) => a?.[r] === b?.[r]);
const show = (p) => RUNGS.map((r) => `${r}=${p?.[r]}`).join('  ');

for (const [id, p] of Object.entries(painted)) console.log(`      ${id.padEnd(14)} ${show(p)}`);

console.log('\n  1. weak and strong slide the window one rung, in both schemes\n');
for (const scheme of ['light', 'dark']) {
  const base = painted[`${scheme}-default`];
  check(new Set(RUNGS.map((r) => base[r])).size === RUNGS.length, `${scheme}: the five default rungs are five distinct colours`);
  check(same(painted[`${scheme}-weak`], shifted(base, -1)), `${scheme}: contrast="weak" paints weak/@/strong as weaker/weak/@`);
  check(same(painted[`${scheme}-strong`], shifted(base, 1)), `${scheme}: contrast="strong" paints weak/@/strong as @/strong/stronger`);
}

console.log('\n  2. it is a stylesheet rule, so a mode on the same element cannot outrank it\n');
check(same(painted['light-strong'], shifted(painted['light-default'], 1)), 'a host carrying mode="light" AND contrast="strong" slides (a :host rule would not)');
check(same(painted['attr-strong'], shifted(painted['light-default'], 1)), 'data-al-contrast on a plain element, no component, slides the same way');

console.log('\n  3. nesting\n');
check(same(painted['nest-inherit'], painted['light-strong']), 'a bare <al-theme> inside contrast="strong" inherits the window');
check(same(painted['nest-reset'], painted['light-default']), 'contrast="default" inside contrast="strong" resets to the scheme\'s own ladder');
check(same(painted['nest-mode'], shifted(painted['dark-default'], -1)), 'a data-al-mode="dark" region inside a light contrast="weak" host keeps the window, in dark values');

if (pageErrors.length) {
  console.error(`\n[contrast-axis] ${pageErrors.length} page error(s):`);
  for (const e of pageErrors.slice(0, 5)) console.error(`    ${e}`);
  failures.push('page errors');
}

await browser.close();
await server.close();

console.log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `${failures.length} CHECK(S) FAILED`}`);
process.exit(failures.length === 0 ? 0 : 1);
