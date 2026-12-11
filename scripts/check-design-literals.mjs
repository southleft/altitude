#!/usr/bin/env node
/**
 * check-design-literals.mjs — no hard-coded design values in component styles.
 *
 * A component's look comes from tokens (semantic tokens, recipe mixins), so a
 * literal length, duration, colour or type value in its stylesheet is a value
 * the design system does not control: a brand, a density or a text size
 * cannot move it. This scans the base and brand component SCSS and the core
 * mixins for them.
 *
 * What counts as a design value, per declaration (a component's own custom
 * property counts too: `--al-toggle-width: 40px` is still a literal; values
 * read through var() and comments do not):
 *   - a length (`px`, `rem`, `em`, `ch`) other than 0
 *   - a duration (`ms`, `s`) other than 0s
 *   - a colour function or hex (`#fff`, `rgb()`, `hsl()`, `oklch()`)
 *   - a literal on a type property (font-size, font-weight, line-height,
 *     letter-spacing, font-family), other than the resets inherit, normal,
 *     unset, 0 and 1
 * What does not: percentages, viewport units (`100vw` is geometry, not a
 * design step), angles, unitless flex and keyword values. A value that is not
 * a design step at all (the visually-hidden 1px, the rem basis) carries a
 * `literal-ok: <reason>` comment on its line.
 *
 * It RATCHETS against `.altitude/baselines/design-literals.json`: the gate
 * fails when a file gains a literal (or a file that had none gets one), and
 * when a file has fewer than its baseline, so the baseline only goes down.
 *
 *   node scripts/check-design-literals.mjs            gate
 *   node scripts/check-design-literals.mjs --list     every literal, by file
 *   node scripts/check-design-literals.mjs --update   rewrite the baseline
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = join(ROOT, '.altitude/baselines/design-literals.json');
const SCAN = ['libs/al-web-components/components', 'libs/al-web-components/styles/core', 'libs/sl-web-components/components', 'libs/sl-web-components/styles'];
// Generated from the token source, which is where their values come from.
const SKIP = /_recipes\.scss$|variables\.scss$/;

const TYPE_PROPS = /^(font-size|font-weight|line-height|letter-spacing|font-family)$/;
const TYPE_RESETS = /^(inherit|normal|unset|initial|0|1)$/;
const LENGTH = /(^|[\s(,/+*-])(\d*\.?\d+)(px|rem|em|ch)\b/g;
const DURATION = /(^|[\s(,])(\d*\.?\d+)(ms|s)\b/g;
const COLOUR = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|oklab|lab|lch)\(/i;

const scss = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? scss(join(dir, e.name)) : e.name.endsWith('.scss') ? [join(dir, e.name)] : [])) : []);

/** Every literal in one stylesheet: `line: declaration`. */
export function literals(source) {
  const found = [];
  const lines = source.split('\n');
  const text = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '');
  text.split('\n').forEach((line, i) => {
    // A value that is not a design step says why, on its line.
    if (/literal-ok:\s*\S/.test(lines[i])) return;
    for (const m of line.matchAll(/(?:^\s*|[;{]\s*)([a-z-]+)\s*:\s*([^;{}]+);/g)) {
      const [, property, raw] = m;
      // Values read through var() are tokens; what is left is authored.
      const value = raw.replace(/var\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, 'var()').replace(/#\{[^}]*\}/g, '').trim();
      const hit = [...value.matchAll(LENGTH)].some((x) => Number(x[2]) !== 0)
        || [...value.matchAll(DURATION)].some((x) => Number(x[2]) !== 0)
        || COLOUR.test(value)
        || (TYPE_PROPS.test(property) && value && value !== 'var()' && !TYPE_RESETS.test(value) && !/^var\(\)$/.test(value));
      if (hit) found.push(`${i + 1}: ${property}: ${raw.trim()}`);
    }
  });
  return found;
}

const counts = {};
const listing = {};
for (const file of SCAN.flatMap((d) => scss(join(ROOT, d))).filter((f) => !SKIP.test(f)).sort()) {
  const hits = literals(readFileSync(file, 'utf8'));
  if (!hits.length) continue;
  const rel = relative(ROOT, file);
  counts[rel] = hits.length;
  listing[rel] = hits;
}
const total = Object.values(counts).reduce((a, b) => a + b, 0);

if (process.argv.includes('--list')) {
  for (const [f, hits] of Object.entries(listing)) console.log(`\n${f} (${hits.length})\n  ${hits.join('\n  ')}`);
  console.log(`\n${total} literal(s) in ${Object.keys(counts).length} file(s)`);
  process.exit(0);
}
if (process.argv.includes('--update')) {
  writeFileSync(BASELINE, JSON.stringify({ about: 'Hard-coded design values left in component styles (scripts/check-design-literals.mjs). Only ever goes down.', total, files: counts }, null, 2) + '\n');
  console.log(`check:design-literals: baseline written, ${total} literal(s) in ${Object.keys(counts).length} file(s)`);
  process.exit(0);
}

const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')).files : {};
const grew = Object.entries(counts).filter(([f, n]) => n > (base[f] ?? 0));
const shrank = Object.entries(base).filter(([f, n]) => (counts[f] ?? 0) < n);
for (const [f, n] of grew) console.error(`  ${f}: ${n} literal(s), baseline ${base[f] ?? 0}\n    ${listing[f].join('\n    ')}`);
for (const [f, n] of shrank) console.error(`  ${f}: ${counts[f] ?? 0} literal(s), baseline ${n} — lower the baseline: node scripts/check-design-literals.mjs --update`);
if (grew.length || shrank.length) {
  console.error(`check:design-literals: ${grew.length ? 'a hard-coded value was added (use a token)' : ''}${grew.length && shrank.length ? '; ' : ''}${shrank.length ? 'the baseline is stale' : ''}`);
  process.exit(1);
}
console.log(`check:design-literals: ${total} literal(s) in ${Object.keys(counts).length} file(s), none added`);
