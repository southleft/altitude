#!/usr/bin/env node
/**
 * gen-color-ramps.mjs — fills the GENERATED rungs of every tier-1 colour ramp
 * (TOK-06, #93).
 *
 * A rung is either AUTHORED (a designer chose the value) or GENERATED: it
 * carries `$extensions["org.altitude.ramp"].generated = true` and its value is
 * a pure function of its authored neighbours. That is what lets a ramp be
 * gap-free without anyone inventing a value by hand, and why retuning one
 * authored rung moves the generated rungs beside it instead of leaving them
 * stale.
 *
 * THE RULE. For a generated rung at key k (keys are steps, 0 lightest):
 *   - between authored rungs a < k < b: mix(a, b, (k - a) / (b - a)) in OKLab;
 *   - below the lowest authored rung: white (#ffffff) stands in at key 0;
 *   - above the highest authored rung: black (#000000) stands in at key 1000.
 * OKLab, not sRGB, so a midpoint reads as perceptually halfway.
 *
 *   node libs/al-web-components/styles/scripts/gen-color-ramps.mjs           rewrite generated values
 *   node libs/al-web-components/styles/scripts/gen-color-ramps.mjs --check   exit 1 if any is stale
 *
 * Scans every tier-01-primitive JSON file, brand files included.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { colorObject, readColor } from '../../cli/lib/token-value.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const DIR = path.join(ROOT, 'libs/al-web-components/styles/tokens/tier-01-primitive');

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const delin = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToOklab(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) throw new Error(`gen-color-ramps: not #rrggbb: ${hex}`);
  const [r, g, b] = m.slice(1).map((h) => lin(parseInt(h, 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s,
  ];
}

export function oklabToHex([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return '#' + rgb.map((c) => Math.round(Math.min(1, Math.max(0, delin(c))) * 255).toString(16).padStart(2, '0')).join('');
}

export function mix(hexA, hexB, t) {
  const A = hexToOklab(hexA);
  const B = hexToOklab(hexB);
  return oklabToHex(A.map((v, i) => v + (B[i] - v) * t));
}

const isLeaf = (n) => n && typeof n === 'object' && '$value' in n;
const isGenerated = (n) => n.$extensions?.['org.altitude.ramp']?.generated === true;

/** Fill a ramp (object of numeric keys -> leaf) in place; returns the list of [key, old, new] changes. */
export function fillRamp(ramp) {
  const keys = Object.keys(ramp).filter((k) => /^\d+$/.test(k) && isLeaf(ramp[k])).map(Number).sort((x, y) => x - y);
  const authored = keys.filter((k) => !isGenerated(ramp[k]));
  const changes = [];
  for (const k of keys) {
    if (!isGenerated(ramp[k])) continue;
    const lo = [...authored].reverse().find((a) => a < k);
    const hi = authored.find((a) => a > k);
    // Values are DTCG 2025.10 colour objects (or legacy hex); mixing works on the hex.
    const hexOf = (v) => readColor(v)?.hex.slice(0, 7).toLowerCase();
    const [ka, va] = lo === undefined ? [0, '#ffffff'] : [lo, hexOf(ramp[lo].$value)];
    const [kb, vb] = hi === undefined ? [1000, '#000000'] : [hi, hexOf(ramp[hi].$value)];
    const next = kb === ka ? va : mix(va, vb, (k - ka) / (kb - ka));
    const was = hexOf(ramp[k].$value);
    if (was !== next) changes.push([k, was, next]);
    ramp[k].$value = colorObject(next);
  }
  return changes;
}

function walkRamps(node, segs, visit) {
  if (!node || typeof node !== 'object' || isLeaf(node)) return;
  if (Object.values(node).some((v) => isLeaf(v) && v.$type === 'color' && isGenerated(v))) visit(segs.join('.'), node);
  for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) walkRamps(v, [...segs, k], visit);
}

function files(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.json') && e.name !== 'package.json' ? [path.join(dir, e.name)] : []));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const file of files(DIR)) {
    const text = fs.readFileSync(file, 'utf8');
    const json = JSON.parse(text);
    walkRamps(json, [], (at, ramp) => {
      for (const [k, was, now] of fillRamp(ramp)) {
        stale += 1;
        console.log(`  ${path.relative(ROOT, file)} :: ${at}.${k}: ${was} -> ${now}`);
      }
    });
    if (!check) {
      const next = JSON.stringify(json, null, 2) + '\n';
      if (next !== text) fs.writeFileSync(file, next);
    }
  }
  if (check && stale) {
    console.error(`check:color-ramps: ${stale} generated rung(s) are stale. Run: node libs/al-web-components/styles/scripts/gen-color-ramps.mjs`);
    process.exit(1);
  }
  console.log(`color-ramps: ${check ? 'all generated rungs current' : `${stale} generated rung(s) written`}`);
}
