#!/usr/bin/env node
/**
 * capture-computed-tokens.mjs — measures every `--al-*` custom property in
 * Chromium, in every context a page can put it in (TOK-03, #90).
 *
 * WHY A BROWSER. An alias chain is only as correct as the cascade that
 * resolves it: the project bundle's `[data-al-color-scheme]` blocks restate only
 * declarations whose text differs, so a token can keep the outer scheme's
 * value inside a nested scheme (.altitude/TOKENS.md, "Alias tier-1 primitives,
 * not another tier-2 token"). A static resolver cannot see that. The used
 * value is the ground truth.
 *
 * CONTEXTS, per project in dist/css/project/<id>.css:
 *   scheme   dark | light, set as data-al-color-scheme on <html>
 *   nest     root | nested (the OTHER scheme on a descendant)
 *   axis     none, or one mode of density / contrast / motion / shape
 * Axis modes are applied from dist/axes.json: each rule's declarations are
 * set as inline custom properties on a descendant, which is what the generated
 * `[data-al-<axis>]` rule does in the project bundle. Rules behind a media query are skipped.
 *
 *   node libs/al-web-components/styles/scripts/migrate-v3/capture-computed-tokens.mjs            print a summary
 *   node libs/al-web-components/styles/scripts/migrate-v3/capture-computed-tokens.mjs --write    rewrite the baseline
 *   node libs/al-web-components/styles/scripts/migrate-v3/capture-computed-tokens.mjs --out <f>  write the capture to <f>
 *
 * Needs: build:tokens (dist is gitignored) and Playwright's Chromium.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const V5 = path.join(ROOT, 'libs/al-web-components/styles/dist');
export const BASELINE = path.join(ROOT, '.altitude/baselines/tokens/computed.json');
const SCHEMES = ['dark', 'light'];

export async function capture() {
  const projectDir = path.join(V5, 'css/project');
  if (!fs.existsSync(projectDir) || !fs.existsSync(path.join(V5, 'axes.json'))) {
    throw new Error('capture-computed-tokens: dist is missing. Run: pnpm --filter @southleft/al-web-components build:tokens');
  }
  const { chromium } = await import('@playwright/test');
  const axes = JSON.parse(fs.readFileSync(path.join(V5, 'axes.json'), 'utf8')).axes;
  const axisModes = [];
  for (const [axis, def] of Object.entries(axes)) {
    for (const rule of def.rules) {
      if (rule.media) continue;
      // Keyed by the attribute value the rule selects, so a deprecated alias
      // (motion `full`, now a rule for the `default` mode) keeps its context.
      const value = new RegExp(`data-al-${axis}='([a-z0-9-]+)'`).exec(rule.selector)?.[1] ?? rule.mode;
      axisModes.push({ axis, mode: value, declarations: rule.declarations });
    }
  }
  const projects = fs.readdirSync(projectDir).filter((f) => f.endsWith('.css')).sort();
  const out = { contexts: [], base: {}, delta: {} };
  const browser = await chromium.launch();
  try {
    for (const file of projects) {
      const project = path.basename(file, '.css');
      const cssText = fs.readFileSync(path.join(projectDir, file), 'utf8');
      const names = new Set(cssText.match(/--al-[a-z0-9-]+(?=\s*:)/g));
      for (const m of axisModes) for (const n of Object.keys(m.declarations)) names.add(n);
      const page = await browser.newPage();
      await page.setContent(`<!doctype html><html><head><style>${cssText}</style></head><body></body></html>`);
      const measured = await page.evaluate(
        ({ names, schemes, axisModes }) => {
          const read = (el) => {
            const cs = getComputedStyle(el);
            return Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim()]));
          };
          const withAxes = (host, prefix, acc) => {
            acc[`${prefix}|-`] = read(host);
            for (const m of axisModes) {
              const el = document.createElement('div');
              for (const [k, v] of Object.entries(m.declarations)) el.style.setProperty(k, v);
              host.appendChild(el);
              acc[`${prefix}|${m.axis}=${m.mode}`] = read(el);
              el.remove();
            }
          };
          const acc = {};
          for (const scheme of schemes) {
            document.documentElement.setAttribute('data-al-color-scheme', scheme);
            withAxes(document.body, `${scheme}|root`, acc);
            const other = schemes.find((s) => s !== scheme);
            const nested = document.createElement('div');
            nested.setAttribute('data-al-color-scheme', other);
            document.body.appendChild(nested);
            // Keyed by the scheme the nested element ASKS for.
            withAxes(nested, `${other}|nested`, acc);
            nested.remove();
          }
          return acc;
        },
        { names: [...names].sort(), schemes: SCHEMES, axisModes },
      );
      await page.close();
      const keys = Object.keys(measured);
      out.base[project] = measured[keys[0]];
      for (const k of keys) {
        const key = `${project}|${k}`;
        out.contexts.push(key);
        const d = {};
        for (const [n, v] of Object.entries(measured[k])) if (v !== out.base[project][n]) d[n] = v;
        if (Object.keys(d).length) out.delta[key] = d;
      }
    }
  } finally {
    await browser.close();
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const cap = await capture();
  const body = JSON.stringify({ $comment: 'Computed value of every --al-* custom property per context, measured in Chromium by libs/al-web-components/styles/scripts/migrate-v3/capture-computed-tokens.mjs. base = each project\'s first context in full; delta = what differs from it. Key: project|scheme|nest|axis=mode.', ...cap }, null, 1) + '\n';
  const outArg = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : null;
  if (argv.includes('--write')) fs.writeFileSync(BASELINE, body);
  if (outArg) fs.writeFileSync(outArg, body);
  const empty = Object.values(cap.base).reduce((n, b) => n + Object.values(b).filter((v) => v === '').length, 0);
  console.log(`computed-tokens: ${cap.contexts.length} contexts, ${Object.keys(cap.base).map((p) => `${p} ${Object.keys(cap.base[p]).length} names`).join(', ')}, ${empty} empty in base${argv.includes('--write') ? ' — baseline written' : ''}`);
}
