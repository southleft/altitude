#!/usr/bin/env node
/**
 * measure-components.mjs — the measurement driver the Button repair ran by hand.
 *
 * Boots the harness, drives a headless Chromium over it in BOTH modes, and calls
 * `window.__spec(state)` for all five interaction states. The output is the raw
 * material for build-component-ops.mjs: per case, per state, the full shadow-DOM
 * node tree with AUTHORED token provenance (see measure-lib.js for why authored
 * beats computed).
 *
 * Usage:
 *   node scripts/figma-atoms/measure-components.mjs [--port 7345] [--no-bundle]
 *
 * Writes (all under .altitude/figma-sync/, which is gitignored):
 *   spec-light.json / spec-dark.json    { state: [ {tag, case, state, root} ] }
 *   geometry-light.json / geometry-dark.json   window.__measure() summaries
 */
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { scope, scopePlan, projectArg } from './project-scope.mjs';
import { PLAN } from './plan.mjs';

const require = createRequire(import.meta.url);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SC = scope(projectArg());
const OUT = SC.dirs.sync;
const STATES = ['default', 'hover', 'focus', 'active', 'disabled'];
const BASE_VIEWPORT = { width: 1440, height: 900 };

const portArg = process.argv.indexOf('--port');
const PORT = portArg > -1 ? Number(process.argv[portArg + 1]) : 7345;
const NO_BUNDLE = process.argv.includes('--no-bundle');
const componentArg=process.argv.indexOf('--component');
const ONLY_COMPONENT=componentArg<0?null:process.argv[componentArg+1];
if(componentArg>=0&&!/^[a-z]+-[a-z0-9-]+$/.test(ONLY_COMPONENT||''))throw new Error('--component requires one component tag');
function writeObservation(name,value){
  const path=join(OUT,name);
  if(ONLY_COMPONENT&&existsSync(path)){
    const previous=JSON.parse(readFileSync(path,'utf8'));
    const merge=(old,next)=>[...old.filter(row=>row.tag!==ONLY_COMPONENT),...next];
    value=Array.isArray(value)?merge(previous,value):Object.fromEntries(Object.entries(value).map(([state,rows])=>[state,merge(previous[state]||[],rows)]));
  }
  writeFileSync(path,JSON.stringify(value,null,name.startsWith('shots-index')?2:undefined)+'\n');
}

mkdirSync(OUT, { recursive: true });

/* Viewport pages. A case may pin the browser viewport it has to be measured in
 * (plan.mjs atom() `viewport` — the organism breakpoints), because @media rules
 * resolve against the viewport and never against the case's own box. Each distinct
 * viewport is its own page load at exactly that width (harness.mjs `?viewport=`);
 * `null` is the ordinary 1440px page holding every case that pins none. A plan with
 * no pinned viewports therefore yields [null] and measures exactly as before. Same
 * scoping as the harness, so the two agree on which cases exist. */
const PLANNED_CASES = scopePlan(PLAN, SC)
  .filter((a) => !ONLY_COMPONENT || a.tag === ONLY_COMPONENT)
  .flatMap((a) => a.cases);
const VIEWPORTS = [
  ...(PLANNED_CASES.some((c) => !c.viewport) ? [null] : []),
  ...[...new Set(PLANNED_CASES.map((c) => c.viewport).filter(Boolean))].sort((a, b) => b - a),
];

/* ---------- 1. bundle (dist/ ships bare `lit` specifiers) ----------------- */
const BUNDLE = join(OUT, 'atoms-bundle.js');
if (!NO_BUNDLE) {
  let esbuildBin = null;
  try {
    esbuildBin = join(dirname(require.resolve('esbuild/package.json')), 'bin', 'esbuild');
  } catch {
    /* not hoisted where resolve can see it */
  }
  // pnpm does not hoist esbuild into node_modules/, so require.resolve misses it.
  // Fall back to scanning the store the way the README's by-hand command does.
  if (!esbuildBin || !existsSync(esbuildBin)) {
    const store = join(ROOT, 'node_modules/.pnpm');
    if (existsSync(store)) {
      const dirs = readdirSync(store).filter((d) => /^esbuild@/.test(d)).sort().reverse();
      for (const d of dirs) {
        const cand = join(store, d, 'node_modules/esbuild/bin/esbuild');
        if (existsSync(cand)) { esbuildBin = cand; break; }
      }
    }
  }
  if (esbuildBin && existsSync(esbuildBin)) {
    // Tag-collision order is LOAD-BEARING. al-card / al-header / al-footer exist in
    // BOTH packages and each guards with `customElements.get(tag) === undefined`, so
    // FIRST definition wins. The brand layer must therefore be imported FIRST — that
    // is what `brandLibrary.supersedes` in the registry asks for.
    const entries = [];
    if (SC.brandLibrary) {
      const b = join(SC.brandLibrary.root, 'dist/components/bundle/bundle.js');
      if (existsSync(b)) entries.push(b);
      else console.warn('[measure] brand bundle missing (build it first):', b);
    }
    entries.push(join(SC.libRoots[0], 'dist/components/bundle/bundle.js'));
    const entryFile = join(OUT, 'entry.js');
    writeFileSync(entryFile, entries.map((e) => `import '${e.replace(/\\/g, '/')}';`).join('\n') + '\n');
    // esbuild's postinstall REPLACES bin/esbuild with the platform's native binary
    // where it can (macOS/Linux), so `node bin/esbuild` only works where it stayed a
    // JS launcher (Windows). Sniff the first bytes: a `#!` script goes through Node,
    // anything else (Mach-O / ELF) is executed directly.
    const esbuildArgs = [entryFile, '--bundle', '--format=esm', `--outfile=${BUNDLE}`];
    const isJsLauncher = readFileSync(esbuildBin).subarray(0, 2).toString('latin1') === '#!';
    if (isJsLauncher) execFileSync(process.execPath, [esbuildBin, ...esbuildArgs], { stdio: 'inherit' });
    else execFileSync(esbuildBin, esbuildArgs, { stdio: 'inherit' });
  } else if (!existsSync(BUNDLE)) {
    console.error('esbuild not resolvable and no existing bundle — run the esbuild step from the README first.');
    process.exit(1);
  } else {
    console.warn('[measure] esbuild not resolvable; reusing existing atoms-bundle.js');
  }
}

/* ---------- 2. harness --------------------------------------------------- */
const harness = spawn(process.execPath, [join(ROOT, 'scripts/figma-atoms/harness.mjs'), '--port', String(PORT), '--project', SC.id], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
harness.stdout.on('data', (d) => process.stdout.write(`[harness] ${d}`));
const kill = () => { try { harness.kill(); } catch { /* already gone */ } };
process.on('exit', kill);

async function waitForHarness() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://localhost:${PORT}/?mode=dark`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('harness did not come up');
}

/* ---------- 3. measure --------------------------------------------------- */
async function loadChromium() {
  for (const pkg of ['playwright', 'playwright-core', '@playwright/test']) {
    try { return (await import(pkg)).chromium; } catch { /* try next */ }
  }
  throw new Error('no playwright package resolvable');
}

try {
  await waitForHarness();
  const chromium = await loadChromium();
  // FIGMA_ATOMS_CHROMIUM points at an already-installed Chromium when the bundled build is absent.
  const browser = await chromium.launch({ executablePath: process.env.FIGMA_ATOMS_CHROMIUM || undefined });
  const page = await browser.newPage({ viewport: BASE_VIEWPORT });

  /**
   * Pin the wall clock, or the measurement is not reproducible.
   *
   * `al-calendar` stamps `al-is-today` onto whichever cell matches the current
   * date (calendar.ts, `setToday(day)`). That class is recorded in the node's
   * `cls`, so re-measuring on any other day moved it to a different cell and
   * produced a spurious two-line diff in al-calendar's contract — the ENTIRE
   * diff for that component on a 2026-08-27 re-run. Worse, it made
   * `contracts:check` date-dependent for anyone who has measured data locally,
   * while CI stayed green only because CI has no spec-light.json and skips the
   * anatomy fields altogether: the gate passed for the wrong reason.
   *
   * Pinning is the right fix rather than filtering the class out of `cls`.
   * `al-is-today` is a real visual state with real styles (calendar.scss's
   * `.al-is-today` and its `:after` marker), so a generated Figma calendar
   * should still show it — it just has to land on the same cell every run. A
   * blanket "drop `al-is-*`" filter would have been actively wrong: the same
   * prefix carries genuine authored structure elsewhere (`al-is-dot` is the
   * dimension al-badge fans its variants out on, `al-is-circle-lg` sizes
   * al-progress).
   *
   * MIDDAY UTC on purpose: a midnight instant lands on the previous or next
   * local date for any machine at a negative or large positive UTC offset, so
   * the pin would only be reproducible within one timezone. 12:00 is safe
   * across the whole ±11h range. Mid-month for the same reason — the 15th is
   * unambiguously in the current month's grid, never in a leading or trailing
   * adjacent-month cell.
   */
  await page.clock.setFixedTime(new Date('2026-06-15T12:00:00Z'));

  /**
   * One page load — the cases of one viewport (see VIEWPORTS) — measured in every
   * state, then captured as ground-truth PNGs. Returns its rows; the caller merges
   * every viewport's rows and writes each observation file once per mode.
   */
  async function measurePage(mode, vp, shotsDir) {
    await page.setViewportSize(vp ? { width: vp, height: BASE_VIEWPORT.height } : BASE_VIEWPORT);
    await page.goto(`http://localhost:${PORT}/?mode=${mode}${ONLY_COMPONENT?'&component='+encodeURIComponent(ONLY_COMPONENT):''}${vp?'&viewport='+vp:''}`, { waitUntil: 'networkidle' });
    await page.waitForFunction('window.__ATOMS_READY__ === true', null, { timeout: 30000 });

    const geometry = await page.evaluate('window.__measure()');

    const byState = {};
    for (const state of STATES) {
      byState[state] = await page.evaluate(`window.__spec(${JSON.stringify(state)})`);
      // A row measured in a PINNED viewport records it — the fact the contract
      // keeps per case (anatomy.cases[].viewport) and derive-ops.mjs fans out as
      // the Breakpoint axis. Rows from the ordinary page get no key, so every
      // plan without pinned viewports measures byte-identically to before.
      if (vp) byState[state] = byState[state].map((row) => ({ ...row, viewport: vp }));
      console.log(`[measure] ${mode}${vp ? '@' + vp : ''}/${state}: ${byState[state].length} cases`);
    }

    /* ---------- ground-truth screenshots (visual bookend START) -----------
     * Spec 2026-08-28-visual-bookends-for-generation T1: one PNG per case,
     * captured in this same session so the image and the measurement can
     * never disagree about what was rendered. DEFAULT state only, on
     * purpose: __spec forces hover/focus/active/disabled transiently and
     * removes the class before returning, so a screenshot here can only see
     * the resting state — per-state capture needs a force-hold helper in
     * measure-lib and is a follow-up, not silently faked.
     * Observations, not contract data: everything lands under the
     * gitignored figma-sync dir, indexed by a sidecar JSON. Contracts stay
     * byte-identical — no image reference ever enters a contract. */
    // Element-handle screenshots, NOT page.screenshot({clip}): clip must fall
    // inside the captured viewport image and the harness page is far taller
    // than the 4000px viewport — every case below the fold threw "Clipped
    // area is either empty or outside the resulting image". A handle
    // screenshot scrolls its element into view first.
    const caseHandles = await page.$$('section[data-atom] .case');
    const shotIndex = [];
    for (const wrap of caseHandles) {
      const meta = await wrap.evaluate((el) => {
        const host = el.dataset.measureRoot
          ? el.firstElementChild?.shadowRoot?.querySelector(el.dataset.measureRoot)
          : [...(el.firstElementChild?.shadowRoot?.children || [])].find(n => n.tagName !== 'STYLE') || el.firstElementChild;
        const r = host ? host.getBoundingClientRect() : { width: 0, height: 0 };
        return { tag: el.closest('section[data-atom]').dataset.atom, caseName: el.dataset.case || 'default',
          measureRoot: el.dataset.measureRoot || null, w: r.width, h: r.height };
      });
      if (meta.w < 1 || meta.h < 1) continue; // invisible in this case — nothing to capture
      const target = await wrap.evaluateHandle(el => el.dataset.measureRoot
        ? el.firstElementChild?.shadowRoot?.querySelector(el.dataset.measureRoot)
        : [...(el.firstElementChild?.shadowRoot?.children || [])].find(n => n.tagName !== 'STYLE') || el.firstElementChild);
      const host = target.asElement();
      if (!host) continue;
      const slug = `${meta.tag}--${meta.caseName}`.replace(/[^A-Za-z0-9._-]+/g, '_');
      const file = join(shotsDir, `${slug}.png`);
      try {
        // Open overlays from other cases must not paint over this reference.
        // Measurement is already complete; isolate only for the visual capture.
        await wrap.evaluate(async el => {
          for (const other of document.querySelectorAll('.case')) if (other !== el) {
            other.dataset.shotDisplay = other.style.display;
            other.style.display = 'none';
          }
          // Floating surfaces need room on every side of their trigger.
          // With 24px padding, a top tooltip starts above the viewport.
          // Anything else keeps the page's own inset ('' = the stylesheet's:
          // 24px, or 0 on a viewport page, where the case is full-bleed).
          document.querySelector('#root').style.padding = el.dataset.measureRoot ? '300px' : '';
          window.scrollTo(0,0);
          const component = el.firstElementChild;
          if (el.dataset.measureRoot && 'isActive' in component) {
            component.isActive = true;
            await component.updateComplete;
          }
        });
        if (meta.measureRoot) await host.waitForElementState('visible', {timeout:2000});
        await host.screenshot({ path: file, timeout: 10000 });
        shotIndex.push({ tag: meta.tag, case: meta.caseName, mode, state: 'default',
          file: `shots/${mode}/${slug}.png`, w: Math.round(meta.w * 100) / 100, h: Math.round(meta.h * 100) / 100 });
      } catch (e) {
        // Recorded, never fatal: one unscreenshotable case (zero paint area,
        // detached overlay) must not kill the whole measurement run.
        shotIndex.push({ tag: meta.tag, case: meta.caseName, mode, state: 'default', file: null, error: String(e.message || e).split('\n')[0] });
      } finally {
        await page.evaluate(() => {
          document.querySelector('#root').style.padding = '';
          for (const el of document.querySelectorAll('[data-shot-display]')) {
            el.style.display = el.dataset.shotDisplay;
            delete el.dataset.shotDisplay;
          }
        });
      }
    }
    return { geometry, byState, shotIndex };
  }

  for (const mode of ['light', 'dark']) {
    const shotsDir = join(OUT, 'shots', mode);
    mkdirSync(shotsDir, { recursive: true });
    const geometry = [];
    const byState = Object.fromEntries(STATES.map((s) => [s, []]));
    const shotIndex = [];
    for (const vp of VIEWPORTS) {
      const got = await measurePage(mode, vp, shotsDir);
      geometry.push(...got.geometry);
      for (const state of STATES) byState[state].push(...got.byState[state]);
      shotIndex.push(...got.shotIndex);
    }
    if(!geometry.length)throw new Error('No measured cases for '+ONLY_COMPONENT);
    writeObservation(`geometry-${mode}.json`,geometry);
    writeObservation(`spec-${mode}.json`,byState);
    writeObservation(`shots-index-${mode}.json`,shotIndex);
    const shotOk = shotIndex.filter((s) => s.file).length;
    console.log(`[measure] ${mode}/shots: ${shotOk} ground-truth PNGs (${shotIndex.length - shotOk} failed) -> ${shotsDir}`);
  }

  await browser.close();
  console.log(`[measure] done → ${OUT}\\spec-{light,dark}.json`);
} finally {
  kill();
}
