#!/usr/bin/env node
/**
 * check:docs-type: every piece of docs text wears a type recipe.
 *
 * The docs site styles its text with `@include al-recipe-typography-<preset>`
 * (and `<al-*>` chrome reads the same recipes), and applies its own look by
 * assigning recipe slots once, on the shell (apps/docs/src/styles/docs.scss,
 * owner 2026-12-14). So no docs rule may set font, font-size, font-weight,
 * line-height, letter-spacing or font-family by hand.
 *
 * Allowed: `@font-face` blocks, the keyword `inherit`, recipe slot
 * assignments (`--al-recipe-typography-*`, custom properties, never matched
 * here), and the named EXCEPTIONS below, each with its reason.
 *
 * Reads the source only. Run: node scripts/check-docs-type.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'apps/docs/src');

/** file (relative to apps/docs/src) -> selector -> why it sets type by hand. */
const EXCEPTIONS = {
  'components/Logo.astro': {
    '.logo-mono': 'The brand mark: a drawn wordmark at a fluid display size, not text.',
  },
  'components/TokenTable.astro': {
    '.ex-text': 'A token specimen: it renders the token under test inline, and the tight leading keeps large sample sizes from clipping.',
    '.ex-text--sm': 'A token specimen at the small sample size.',
  },
};

const PROPS = /(?<![-\w])(font|font-size|font-weight|line-height|letter-spacing|font-family)\s*:\s*([^;{}]+);/g;

function* files(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (/\.(scss|css|astro)$/.test(entry.name)) yield full;
  }
}

const failures = [];
let scanned = 0;
for (const file of files(SRC)) {
  const rel = path.relative(SRC, file).split(path.sep).join('/');
  const source = fs.readFileSync(file, 'utf8');
  const css = file.endsWith('.astro') ? [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') : source;
  if (!css.trim()) continue;
  scanned += 1;
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const rule of stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rule[1].trim().split('\n').pop().trim();
    if (selector.startsWith('@font-face')) continue;
    for (const decl of rule[2].matchAll(PROPS)) {
      if (decl[2].trim() === 'inherit') continue;
      if (EXCEPTIONS[rel]?.[selector]) continue;
      failures.push(`${rel}: ${selector} sets ${decl[1]}: ${decl[2].trim().slice(0, 60)}`);
    }
  }
}

console.log(`check:docs-type: ${scanned} docs style sources, ${Object.values(EXCEPTIONS).reduce((n, e) => n + Object.keys(e).length, 0)} named exceptions`);
if (failures.length) {
  console.log(`FAIL: ${failures.length} hand-set type declaration(s). Wear a recipe instead (@include al-recipe-typography-<preset>), or adjust the docs look by assigning a recipe slot on the shell (docs.scss § docs type).`);
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log('PASS: every docs rule wears a type recipe.');
