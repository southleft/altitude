#!/usr/bin/env node
/**
 * check-resolver — the generated DTCG 2025.10 resolvers resolve to the values
 * the compiled CSS computes, in every permutation (lore
 * decision/dtcg-resolver-is-generated; Mortar's check-resolver, ADR 0008 §3).
 *
 * Two independent engines, one question. Terrazzo's parser resolves each
 * modifier input through `styles/resolver/<project>.resolver.json` the
 * way any 2025.10 tool would; a headless browser loads the project's bundle
 * (`css/project/<project>.css`) on an element carrying the matching
 * `data-al-*` attributes and reads every `--al-primitive-* / --al-semantic-*`
 * custom property. Both sides are normalised to one canonical form and
 * compared token by token. The matrix is every colour context against every
 * mode of each other axis (the axes own disjoint tokens), per project.
 *
 * STANDARD VALUES ONLY. The resolver side is read as a stock 2025.10 tool
 * reads it; no vendor extension feeds an expected value, with one declared
 * exception: a `number` whose `org.altitude.token.cssUnit` the document lists
 * under `unitConventions` (`%` tracking emitted as em, `%` radius).
 *
 * NAMED SKIPS, never silent: composites the CSS emits as a shorthand (shadow,
 * transition, typography), vendor-typed tokens, breakpoints (Sass and JS only),
 * and axis role tokens the CSS
 * leaves absent by design so a call-site fallback resolves (`.altitude/AXES.md`
 * §2.3). Each is counted. A recipe slot is compared with the semantic token it
 * defaults to, because the CSS never declares a slot.
 *
 * Needs `build:tokens`. Runs as `pnpm check:resolver`.
 */
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Logger, defineConfig, parse } from '@terrazzo/parser';
import { axes as layoutAxes, axisFile } from '../libs/al-web-components/styles/token-layout.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const V5 = join(ROOT, 'libs/al-web-components/styles/dist-v5');
const RESOLVERS = join(ROOT, 'libs/al-web-components/styles/resolver');
const EXT = 'org.altitude.resolver';
const REM = 16;

if (!existsSync(RESOLVERS)) {
  console.error('check:resolver: no resolvers; run pnpm --filter @southleft/al-web-components build:tokens');
  process.exit(2);
}

async function loadResolver(file) {
  const logger = new Logger({ level: 'error' });
  const config = defineConfig({ tokens: [file] }, { cwd: pathToFileURL(`${dirname(file)}/`), logger });
  const { resolver } = await parse([{ src: readFileSync(file, 'utf8'), filename: pathToFileURL(file) }], { config, logger, continueOnError: false, skipLint: true });
  return resolver;
}

const product = (lists) => lists.reduce((acc, [name, values]) => acc.flatMap((a) => values.map((v) => ({ ...a, [name]: v }))), [{}]);
// The build's name/kebab drops `@` and a key's leading minus (`spread.-8` -> `…-spread-8`).
const cssName = (id) => `--al-${id.split('.').filter((s) => s !== '@').map((s) => s.replace(/^-+/, '')).join('-')}`;
// Axis role tokens: a mode file marks them `org.altitude.axis.css` "omit" or
// "initial", so CSS leaves them undeclared there and the call site's fallback
// resolves. Read from the axis files, so a new role needs no edit here.
const ROLE_PATHS = (() => {
  const dtcg = join(dirname(fileURLToPath(import.meta.url)), '..', 'libs/al-web-components/styles/tokens-dtcg');
  const out = new Set();
  const walk = (node, path) => {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$') || !v || typeof v !== 'object') continue;
      if ('$value' in v) {
        if (['omit', 'initial'].includes(v.$extensions?.['org.altitude.axis']?.css)) out.add([...path, k].join('.'));
      } else walk(v, [...path, k]);
    }
  };
  for (const [axis, modes] of Object.entries(layoutAxes(dtcg))) for (const mode of modes) walk(JSON.parse(readFileSync(axisFile(axis, mode, dtcg), 'utf8')), []);
  return out;
})();
const ROLE = { test: (path) => ROLE_PATHS.has(path) };
const round = (n) => Math.round(n * 1000) / 1000;

// ---- canonical forms ----
function canonColorCss(text) {
  const t = text.trim().toLowerCase();
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(t);
  if (hex) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
    return `rgba(${r},${g},${b},${hex[2] ? round(parseInt(hex[2], 16) / 255) : 1})`;
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/.exec(t);
  if (rgb) return `rgba(${rgb.slice(1, 4).map((n) => Math.round(Number(n))).join(',')},${rgb[4] === undefined ? 1 : round(Number(rgb[4]))})`;
  return t;
}
function canonColorToken(v) {
  if (!v || !Array.isArray(v.components)) return JSON.stringify(v);
  const [r, g, b] = v.components.map((c) => Math.round(c * 255));
  return `rgba(${r},${g},${b},${round(v.alpha ?? 1)})`;
}
const toPx = (text) => {
  const m = /^(-?[\d.]+)(px|rem)?$/.exec(text.trim());
  return m ? round(Number(m[1]) * (m[2] === 'rem' ? REM : 1)) : text.trim();
};
const toMs = (text) => {
  const m = /^(-?[\d.]+)(ms|s)$/.exec(text.trim());
  return m ? round(Number(m[1]) * (m[2] === 's' ? 1000 : 1)) : text.trim();
};
const KEYWORDS = { ease: '0.25,0.1,0.25,1', linear: '0,0,1,1' };
const canonCurveCss = (text) => {
  const t = text.trim();
  if (KEYWORDS[t]) return KEYWORDS[t];
  const m = /^cubic-bezier\(([^)]+)\)$/.exec(t);
  return m ? m[1].split(',').map((n) => round(Number(n))).join(',') : t;
};

/** [resolver, css] canonical strings, or a skip reason. */
function canon(token, cssText, conventions, all) {
  const v = token.$value;
  switch (token.$type) {
    case 'color': return [canonColorToken(v), canonColorCss(cssText)];
    case 'dimension': return [String(round(v.unit === 'rem' ? v.value * REM : v.value)), String(toPx(cssText))];
    case 'duration': return [String(round(v.unit === 's' ? v.value * 1000 : v.value)), String(toMs(cssText))];
    case 'cubicBezier': return [v.map(round).join(','), canonCurveCss(cssText)];
    case 'fontWeight': return [String(v), cssText.trim()];
    case 'fontFamily': {
      const want = (Array.isArray(v) ? v : [v]).join(', ');
      // The build appends a generic fallback to a stack that names none.
      return [want, cssText.trim().startsWith(want) ? want : cssText.trim()];
    }
    case 'number': {
      // The unit lives on the primitive; an alias inherits it from the end of its chain.
      const unit = token.$extensions?.['org.altitude.token']?.cssUnit ?? all[token.aliasOf]?.$extensions?.['org.altitude.token']?.cssUnit;
      if (!unit) return [String(round(v)), String(round(Number(cssText.trim())))];
      if (!conventions[unit]) return [`${v} (${unit} not declared in unitConventions)`, cssText.trim()];
      // Tracking: the build emits a percent of the font size as em, and 0 as `normal`.
      if (token.id.includes('letter-spacing')) {
        const css = cssText.trim() === 'normal' ? '0em' : cssText.trim();
        return [`${round(v / 100)}em`, css.replace(/^(-?[\d.]+)em$/, (_, n) => `${round(Number(n))}em`)];
      }
      return [`${v}${conventions[unit].css}`, cssText.trim()];
    }
    case 'strokeStyle': return [String(v), cssText.trim()];
    default: return null;
  }
}

const COMPOSITES = new Set(['shadow', 'transition', 'typography', 'border', 'gradient']);
const failures = [];
const summary = [];

const browser = await chromium.launch();
try {
  for (const docFile of readdirSync(RESOLVERS).filter((f) => f.endsWith('.resolver.json')).map((f) => join(RESOLVERS, f))) {
    const doc = JSON.parse(readFileSync(docFile, 'utf8'));
    const project = doc.sets.primitive.$extensions[EXT].project;
    const conventions = doc.sets.primitive.$extensions[EXT].unitConventions ?? {};
    const resolver = await loadResolver(docFile);
    const cssText = readFileSync(join(V5, 'css/project', `${project}.css`), 'utf8');
    const declared = new Set(cssText.match(/--al-(?:primitive|semantic|recipe)-[\w-]+(?=\s*:)/g));
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html><head><style>${cssText}</style></head><body><div id="shell"></div></body></html>`);

    // Every colour context against every mode of each other axis, the rest at
    // their defaults. The axes own disjoint tokens (density the space ladder and
    // heights, text-size the type, motion the durations, shape the radii), and
    // colour x contrast is already one modifier, so this covers every token in
    // every mode it has; the full product stopped fitting in memory at five
    // modifiers (486 inputs per project).
    const mods = Object.entries(doc.modifiers);
    const defaults = Object.fromEntries(mods.map(([name, mod]) => [name, mod.default ?? Object.keys(mod.contexts)[0]]));
    const seen = new Set();
    const inputs = mods
      .filter(([name]) => name !== 'color')
      .flatMap(([name, mod]) => product([['color', Object.keys(doc.modifiers.color.contexts)], [name, Object.keys(mod.contexts)]]))
      .map((pair) => ({ ...defaults, ...pair }))
      .filter((input) => !seen.has(JSON.stringify(input)) && seen.add(JSON.stringify(input)));
    const skips = {};
    let compared = 0;
    let mismatches = 0;
    for (const input of inputs) {
      const attrs = {};
      for (const [mod, ctx] of Object.entries(input)) {
        const map = doc.modifiers[mod].$extensions?.[EXT]?.cssAttributes;
        if (map) Object.assign(attrs, map[ctx]);
        else attrs[doc.modifiers[mod].$extensions[EXT].cssAttribute] = ctx;
      }
      const css = await page.evaluate(({ attrs, names }) => {
        const el = document.getElementById('shell');
        for (const a of [...el.attributes]) el.removeAttribute(a.name);
        el.id = 'shell';
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        const cs = getComputedStyle(el);
        return Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n)]));
      }, { attrs, names: [...declared] });

      const tokens = resolver.apply(input);
      for (const [id, raw] of Object.entries(tokens)) {
        const skip = (why) => { skips[why] = (skips[why] ?? 0) + 1; };
        // Terrazzo 2.9 leaves an alias to a literal 0 unresolved (a falsy check);
        // follow it, and count it, rather than blame the document.
        let token = raw;
        if (typeof raw.$value === 'string' && /^\{[^}]+\}$/.test(raw.$value) && raw.aliasOf && tokens[raw.aliasOf]?.$value === 0) {
          token = { ...raw, $value: 0 };
          skips['(followed) Terrazzo alias-to-0 workaround'] = (skips['(followed) Terrazzo alias-to-0 workaround'] ?? 0) + 1;
        }
        if (COMPOSITES.has(token.$type)) { skip(`${token.$type} composite (CSS emits a shorthand)`); continue; }
        if (token.$type === 'string') { skip('vendor-typed'); continue; }
        if (id.startsWith('semantic.size.breakpoint.')) { skip('breakpoint (Sass and JS only, never a custom property)'); continue; }
        // A recipe slot is compared with its own declaration where the CSS makes
        // one (a recipe axis mode, data-al-appearance); otherwise, as no stylesheet
        // declares a slot, with the semantic token it defaults to.
        const ownSlot = id.startsWith('recipe.') ? cssName(id) : null;
        const slotDeclared = ownSlot && declared.has(ownSlot) && css[ownSlot] !== undefined && !['', 'initial'].includes(css[ownSlot].trim());
        if (slotDeclared) skips['(compared) recipe axis slot against its own declaration'] = (skips['(compared) recipe axis slot against its own declaration'] ?? 0) + 1;
        const target = slotDeclared ? id : id.startsWith('recipe.') ? token.aliasChain?.[0] ?? null : id;
        const name = target ? cssName(target) : null;
        if (!name) { skip('recipe slot with no alias'); continue; }
        const value = css[name];
        if (!declared.has(name) || value === undefined || value.trim() === '' || value.trim() === 'initial') {
          // Axis role tokens are absent in CSS on purpose, so the call site's fallback resolves.
          if (ROLE.test(target)) { skip('axis role absent in CSS by design'); continue; }
          failures.push(`${project} ${JSON.stringify(input)} ${id}: resolver has a value, CSS ${name} is undeclared`);
          mismatches += 1;
          continue;
        }
        const pair = canon(token, value, conventions, tokens);
        if (!pair) { skip(`unhandled $type ${token.$type}`); continue; }
        compared += 1;
        if (pair[0] !== pair[1]) {
          mismatches += 1;
          if (failures.length < 60) failures.push(`${project} ${JSON.stringify(input)} ${id}: resolver ${pair[0]} != CSS ${pair[1]} (${name})`);
        }
      }
    }
    await page.close();
    summary.push(`${project}: ${inputs.length} input(s), ${compared} comparison(s), ${mismatches} mismatch(es); skipped ${Object.entries(skips).map(([k, n]) => `${k} x${n}`).join(', ') || 'nothing'}`);
  }
} finally {
  await browser.close();
}

for (const line of summary) console.log(`check:resolver: ${line}`);
if (failures.length) {
  console.error(`check:resolver: FAIL`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
console.log('check:resolver: PASS — every resolver input resolves to what the CSS computes');
