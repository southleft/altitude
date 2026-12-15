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
 *      resets it, and a nested `data-al-color-scheme` region keeps it in its own
 *      scheme's values.
 *   4. Density, shape and motion follow the same model (#117, lore
 *      decision/axes-are-data-attributes): a bare `data-al-<axis>` attribute
 *      does what the host prop does, a nested host inherits, and `default`
 *      (or `full`) resets.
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
check(same(painted['nest-mode'], shifted(painted['dark-default'], -1)), 'a data-al-color-scheme="dark" region inside a light contrast="weak" host keeps the window, in dark values');

/** { probeId: computed value of the one property its axis token drives } */
const measured = await page.evaluate(() =>
  Object.fromEntries(
    [...document.querySelectorAll('[data-measure]')].map((el) => {
      const cs = getComputedStyle(el);
      const prop = { density: 'paddingLeft', shape: 'borderTopLeftRadius', motion: 'transitionDuration' }[el.dataset.axis];
      return [el.dataset.measure, cs[prop]];
    })
  )
);
for (const [id, v] of Object.entries(measured)) console.log(`      ${id.padEnd(16)} ${v}`);

console.log('\n  4. density, shape and motion are data-al-* attributes too (#117)\n');
check(measured['density-host'] !== measured['density-base'], `density="compact" moves the space ladder (${measured['density-base']} -> ${measured['density-host']})`);
check(measured['density-attr'] === measured['density-host'], 'data-al-density on a plain element, no component, compacts the same way');
check(measured['density-inherit'] === measured['density-host'], 'a bare <al-theme> inside density="compact" inherits it');
check(measured['density-reset'] === measured['density-base'], 'density="default" inside density="compact" resets to the base ladder');
check(measured['shape-attr'] !== measured['shape-base'], `data-al-shape="pill" on a plain element sets the action role (${measured['shape-base']} -> ${measured['shape-attr']})`);
check(measured['shape-reset'] === measured['shape-base'], 'data-al-shape="default" inside pill resets the role to absent (the call-site fallback)');
check(measured['motion-attr'] === '0s' && measured['motion-base'] !== '0s', `data-al-motion="reduced" on a plain element zeroes durations (${measured['motion-base']} -> ${measured['motion-attr']})`);
check(measured['motion-full'] === measured['motion-base'], 'motion="full" inside reduced opts back in');

if (pageErrors.length) {
  console.error(`\n[contrast-axis] ${pageErrors.length} page error(s):`);
  for (const e of pageErrors.slice(0, 5)) console.error(`    ${e}`);
  failures.push('page errors');
}

await browser.close();
await server.close();

console.log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `${failures.length} CHECK(S) FAILED`}`);
process.exit(failures.length === 0 ? 0 : 1);
