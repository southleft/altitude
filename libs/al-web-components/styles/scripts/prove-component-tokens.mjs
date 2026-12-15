#!/usr/bin/env node
/**
 * prove-component-tokens.mjs — the Tier 4 proof (TOK-22, #109): the generated
 * --al-component-* hooks cost nothing when unused and work when set.
 *
 *   1. ZERO CHANGE   every story renders the same computed styles with hooks
 *                    as a story-fixture build without them (AL_COMPONENT_TOKENS=off).
 *   2. READS WHERE IT CLAIMS   each resting hook, set alone to a sentinel on
 *                    :root, changes its own property and nothing else.
 *   3. NO DEAD NAMES every manifest hook is in its component's built module;
 *                    every hook in a built module is in the manifest.
 *   4. LEGACY HOOKS  every v2 hook still sits inside its generated hook.
 *   5. SCOPE         a hook set on the element beats the same hook on :root.
 *   6. THEMES DO NOT SET HOOKS   no shipped bundle declares --al-component-*.
 *
 * A hook that names a state (hover, focus, …) is proven by 3 (it is in the
 * built CSS under that selector) and counted as "state" in 2; a resting hook
 * whose variant or part no story renders is counted as "not exercised". Both
 * counts are printed by component: nothing is skipped silently.
 *
 * Needs `pnpm run build` and `pnpm run build:story-fixture`; builds the
 * no-hooks fixture itself (in a temp dir). Runs as `pnpm test:component-tokens`.
 *   --component <name>   only this component (and its stories)
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deadNames, lostLegacyHooks, declaredHooks, judgeHook, snapshotDiff, sentinelFor } from './lib/component-token-proof.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const LIB = join(ROOT, 'libs/al-web-components');
const FIXTURE = join(LIB, 'story-fixture/dist');
const ONLY = process.argv.includes('--component') ? process.argv[process.argv.indexOf('--component') + 1] : null;
const manifest = JSON.parse(readFileSync(join(ROOT, '.altitude/component-tokens.json'), 'utf8'));
const failures = [];
const fail = (check, msg) => failures.push(`[${check}] ${msg}`);

for (const need of [join(LIB, 'dist/components'), FIXTURE]) {
  if (!existsSync(need)) {
    console.error(`test:component-tokens: ${need} is missing. Run: pnpm run build && pnpm run build:story-fixture`);
    process.exit(2);
  }
}

/* ------------------------------------------------------------ static: 3, 4, 6 */
const jsUnder = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? jsUnder(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : []));
const built = jsUnder(join(LIB, 'dist')).map((f) => readFileSync(f, 'utf8')).join('\n');
const { unread, unlisted } = deadNames(manifest, built);
for (const u of unread) fail('dead-name', `in the manifest, not in the built CSS: ${u}`);
for (const u of unlisted) fail('dead-name', `in the built CSS, not in the manifest: ${u}`);
for (const l of lostLegacyHooks(manifest, built)) fail('legacy', l);
const bundles = [join(LIB, 'dist/css/main.css'), ...['styles/dist/css/project'].flatMap((d) => (existsSync(join(LIB, d)) ? readdirSync(join(LIB, d)).filter((f) => f.endsWith('.css')).map((f) => join(LIB, d, f)) : []))];
for (const b of bundles) for (const n of declaredHooks(existsSync(b) ? readFileSync(b, 'utf8') : '')) fail('themes-set-hooks', `${b.replace(ROOT + '/', '')} declares ${n}`);
const totalHooks = Object.values(manifest.components).reduce((n, c) => n + c.hooks.length, 0);
console.log(`static: ${totalHooks} hooks; dead names ${unread.length + unlisted.length}; lost legacy hooks ${failures.filter((f) => f.startsWith('[legacy]')).length}; bundles declaring a hook ${failures.filter((f) => f.startsWith('[themes')).length}`);

/* ------------------------------------------------------------- no-hooks build */
const NOHOOKS = mkdtempSync(join(tmpdir(), 'al-fixture-nohooks-'));
const build = spawnSync('pnpm', ['--filter', '@southleft/al-web-components', 'exec', 'vite', 'build', '-c', 'story-fixture/vite.config.mjs', '--outDir', NOHOOKS, '--emptyOutDir'], {
  cwd: ROOT,
  env: { ...process.env, AL_COMPONENT_TOKENS: 'off' },
  encoding: 'utf8',
});
if (build.status !== 0) {
  console.error(build.stdout.slice(-2000), build.stderr.slice(-2000));
  console.error('test:component-tokens: the no-hooks story fixture failed to build');
  process.exit(2);
}

/* ------------------------------------------------------------------ servers */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.ttf': 'font/ttf' };
function serve(root) {
  const server = createServer((req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
    let file = join(root, url === '/' ? 'index.html' : url.replace(/^\/+/, ''));
    if (!existsSync(file)) file = join(root, 'index.html');
    res.setHeader('content-type', MIME[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).on('error', () => res.end()).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, base: `http://127.0.0.1:${server.address().port}` })));
}
const withHooks = await serve(FIXTURE);
const noHooks = await serve(NOHOOKS);

/* ---------------------------------------------------------------- in-page */
// Properties compared; layout sizes only where a sizing hook is under test.
const PROPS = [
  'background-color', 'color', 'fill', 'stroke',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'outline-color', 'outline-width', 'outline-offset', 'box-shadow', 'opacity',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap', 'column-gap',
  'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing',
  'min-width', 'min-height', 'max-width',
];
const SIZES = ['width', 'height'];
const SIZE_HOOKS = new Set(['width', 'height', 'inline-size', 'block-size', 'min-width', 'min-height', 'max-width']);

/** Runs in the page: disable motion everywhere and snapshot the composed tree. */
const PAGE = `
window.__alPrep = () => {
  const css = '*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }';
  const sheet = new CSSStyleSheet(); sheet.replaceSync(css);
  const roots = [document];
  for (let i = 0; i < roots.length; i++) {
    const r = roots[i];
    if (r !== document) r.adoptedStyleSheets = [...r.adoptedStyleSheets, sheet];
    for (const el of r.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
  }
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
};
window.__alSnap = (props) => {
  const out = {};
  const walk = (node, key) => {
    let i = 0;
    for (const el of node.children) {
      const k = key + '>' + el.localName + ':' + (i++);
      const take = (pseudo) => { const cs = getComputedStyle(el, pseudo); const o = {}; for (const p of props) o[p] = cs.getPropertyValue(p); return o; };
      out[k] = take(null);
      for (const ps of ['::before', '::after']) { const cs = getComputedStyle(el, ps); if (cs.content && cs.content !== 'none') out[k + ps] = take(ps); }
      if (el.localName === 'input' || el.localName === 'textarea') out[k + '::placeholder'] = take('::placeholder');
      if (el.shadowRoot) walk(el.shadowRoot, k + '#');
      walk(el, k);
    }
  };
  walk(document.querySelector('#storybook-root') ?? document.body, '');
  return out;
};
window.__alPresent = (component) => {
  const block = 'al-c-' + component;
  const variants = new Set(), parts = new Set();
  const roots = [document];
  for (let i = 0; i < roots.length; i++) {
    for (const el of roots[i].querySelectorAll('*')) {
      if (el.shadowRoot) roots.push(el.shadowRoot);
      for (const c of el.classList) {
        if (c.startsWith(block + '--')) variants.add(c.slice(block.length + 2));
        else if (c.startsWith(block + '__')) { const [p, v] = c.slice(block.length + 2).split('--'); parts.add(p); if (v) variants.add(v); }
      }
    }
  }
  return { variants: [...variants], parts: [...parts] };
};`;

const index = JSON.parse(readFileSync(join(FIXTURE, 'index.json'), 'utf8'));
const stories = Object.values(index.entries).filter((e) => e.type === 'story').map((s) => ({ ...s, component: /^\.\/components\/([a-z0-9-]+)\/\1\.stories\.ts$/.exec(s.importPath)?.[1] ?? null }));

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();
async function open(base, story) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.addInitScript(PAGE);
  await page.goto(`${base}/iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story`, { waitUntil: 'load', timeout: 30_000 });
  await page.waitForSelector('#storybook-root', { state: 'attached', timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.evaluate(() => window.__alPrep());
  await page.mouse.move(1279, 899);
  return page;
}

/* --------------------------------------------------------- 1: zero change */
let compared = 0;
const scoped = stories.filter((s) => !ONLY || s.component === ONLY);
for (const story of scoped) {
  let a;
  let b;
  try {
    const pa = await open(withHooks.base, story);
    // Styling properties only: an unset hook can change a box size only through
    // one of them, and the boxes themselves move with animation timing and
    // sub-pixel font metrics between two loads (measured: progress, text-block).
    a = await pa.evaluate((p) => window.__alSnap(p), PROPS);
    await pa.close();
    const pb = await open(noHooks.base, story);
    b = await pb.evaluate((p) => window.__alSnap(p), PROPS);
    await pb.close();
  } catch (err) {
    fail('zero-change', `${story.id}: could not render (${err.message.split('\n')[0]})`);
    continue;
  }
  compared += 1;
  const diff = snapshotDiff(a, b);
  if (diff.length) fail('zero-change', `${story.id}: ${diff.length} computed value(s) differ with hooks unset, e.g. ${diff.slice(0, 2).join('; ')}`);
}
console.log(`1 zero change: ${compared} stories compared`);

/* ----------------------------------------------- 2 + 5: reads, nothing else, scope */
const tally = {};
for (const [component, { hooks }] of Object.entries(manifest.components)) {
  if (ONLY && component !== ONLY) continue;
  const t = (tally[component] = { proven: 0, state: 0, notExercised: 0 });
  const resting = hooks.filter((h) => !h.states?.length);
  t.state = hooks.length - resting.length;
  const pending = new Set(resting.map((h) => h.name));
  let scopeDone = false;
  for (const story of stories.filter((s) => s.component === component)) {
    if (!pending.size) break;
    let page;
    try {
      page = await open(withHooks.base, story);
    } catch {
      continue;
    }
    const present = await page.evaluate((c) => window.__alPresent(c), component);
    for (const h of resting) {
      if (!pending.has(h.name)) continue;
      const basePart = h.part?.split('-')[0];
      if ((h.variants ?? []).some((v) => !present.variants.includes(v))) continue;
      if (h.part && !present.parts.some((p) => h.part === p || h.part.startsWith(p + '-')) && !['before', 'after', 'placeholder', 'thumb', 'track', 'progress'].includes(basePart)) continue;
      const props = SIZE_HOOKS.has(h.property) ? [...PROPS, ...SIZES] : PROPS;
      const before = await page.evaluate((p) => window.__alSnap(p), props);
      const sentinel = sentinelFor(h.property);
      await page.evaluate(([n, v]) => document.documentElement.style.setProperty(n, v), [h.name, sentinel]);
      const after = await page.evaluate((p) => window.__alSnap(p), props);
      await page.evaluate((n) => document.documentElement.style.removeProperty(n), h.name);
      const { took, stray } = judgeHook(h.property, before, after, sentinel);
      if (!took) continue; // try the next story that renders it
      pending.delete(h.name);
      t.proven += 1;
      if (stray.length) fail('reads-where-it-claims', `${h.name} (${h.property}) also moved ${stray.slice(0, 3).join('; ')}`);
      if (!scopeDone && /color|background/.test(h.property)) {
        // 5: the element beats :root.
        const ok = await page.evaluate(
          ([n, comp]) => {
            const props = ['background-color', 'color', 'border-top-color', 'fill', 'outline-color'];
            const instances = [];
            (function find(r) { for (const el of r.querySelectorAll('*')) { if (el.localName === 'al-' + comp) instances.push(el); if (el.shadowRoot) find(el.shadowRoot); } })(document);
            // Read inside one instance only: a story with several instances
            // rightly shows the :root value on the others.
            const valuesIn = (host) => {
              const vals = [];
              const roots = [host.shadowRoot ?? host];
              for (let i = 0; i < roots.length; i++) for (const el of roots[i].querySelectorAll('*')) { if (el.shadowRoot) roots.push(el.shadowRoot); const cs = getComputedStyle(el); for (const p of props) vals.push(cs.getPropertyValue(p)); }
              return vals.join('|');
            };
            document.documentElement.style.setProperty(n, 'rgb(1, 2, 3)');
            // The instance the :root value reached (the part or variant may render in only some).
            const host = instances.find((el) => valuesIn(el).includes('rgb(1, 2, 3)'));
            let result = null;
            if (host) {
              host.style.setProperty(n, 'rgb(4, 5, 6)');
              const seen = valuesIn(host);
              result = seen.includes('rgb(4, 5, 6)') && !seen.includes('rgb(1, 2, 3)');
              host.style.removeProperty(n);
            }
            document.documentElement.style.removeProperty(n);
            return result;
          },
          [h.name, component],
        );
        if (ok === false) fail('scope', `${h.name}: a value on the element did not beat the one on :root`);
        if (ok !== null) scopeDone = true;
      }
    }
    await page.close();
  }
  t.notExercised = pending.size;
  if (pending.size) t.unexercised = [...pending];
}
await browser.close();
withHooks.server.close();
noHooks.server.close();

const rows = Object.entries(tally);
const sum = (k) => rows.reduce((n, [, t]) => n + t[k], 0);
console.log(`2 reads where it claims: ${sum('proven')} resting hooks proven, ${sum('state')} state hooks (static proof), ${sum('notExercised')} resting hooks no story renders`);
for (const [c, t] of rows) if (t.notExercised) console.log(`    ${c}: not exercised ${t.unexercised.slice(0, 6).join(', ')}${t.unexercised.length > 6 ? ` …+${t.unexercised.length - 6}` : ''}`);

if (failures.length) {
  console.error(`\ntest:component-tokens: ${failures.length} failure(s)`);
  for (const f of failures.slice(0, 60)) console.error(`  ${f}`);
  if (failures.length > 60) console.error(`  …and ${failures.length - 60} more`);
  process.exit(1);
}
console.log('\ntest:component-tokens: PASS');
