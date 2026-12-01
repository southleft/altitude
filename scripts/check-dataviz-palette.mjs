#!/usr/bin/env node
/**
 * check-dataviz-palette.mjs — gate for the data-visualization palette
 * (`--al-theme-color-dataviz-*`), for EVERY brand and mode the token build emits.
 *
 * WHY A SEPARATE GATE. `check-palette-contrast.mjs` measures one colour against
 * one surface. A categorical chart palette is a SET: whether it is legible
 * depends on which slot sits next to which, and on how the pairs look to
 * readers with a colour-vision deficiency. No pairwise contrast ratio can say
 * that. And the set is not owned by the dataviz primitives alone —
 * categorical slot 1 IS the brand primary, so retuning a brand's primary can
 * break the palette without touching a single dataviz token. That is what the
 * southleft brand demonstrates: its orange-red primary in slot 1 measured
 * ΔE 3.2 (normal vision) and 1.3 (deuteranopia) against the orange in slot 2
 * until the brand restated slot 2. Hence: every brand, every mode, every build.
 *
 * WHAT IS CHECKED (thresholds are the data-viz method's; ΔE is Euclidean
 * distance in OKLab ×100, CVD simulated with Machado, Oliveira & Fernandes 2009
 * at severity 1.0, applied in linear sRGB):
 *
 *   categorical.1-8
 *     - lightness band   OKLCH L within 0.43-0.77 (light) / 0.48-0.67 (dark)
 *     - chroma floor     OKLCH C >= 0.10 (below it a hue reads as gray)
 *     - adjacent CVD     min(protan, deutan) ΔE >= 6 between slot n and n+1;
 *                        6-8 is a WARN (legal only with secondary encoding)
 *     - adjacent normal  unsimulated ΔE >= 15 between slot n and n+1
 *     - slots 1-3, all pairs, same two floors (scatter / bubble / map charts
 *       are capped at three series because the full eight cannot pass this)
 *     - contrast         the slots below 3:1 on the CARD surface must be exactly
 *                        the ones the usage text documents (RELIEF below): they
 *                        are legal only with direct labels or the table view,
 *                        and an agent learns which ones from that text
 *   sequential.1-5       one hue (spread <= 40°), lightness monotone with
 *                        sequential.1 nearest the surface, adjacent ΔL >= 0.06,
 *                        sequential.1 >= 2:1 on the card (page: reported only)
 *   positive / negative / muted
 *                        >= 3:1 on the card and the page; the positive/negative
 *                        CVD distance is reported (the usage text says the pair
 *                        needs a sign or shape cue — this line is the evidence)
 *
 * Reads `styles/dist-v5/css/brand/tokens-<brand>-<mode>.css` — the full bundle
 * per brand and mode — so a new brand is covered the moment the build emits it.
 * Surfaces: card = theme.color.background.neutral-default, page =
 * theme.color.body.background.
 *
 * Usage:
 *   node scripts/check-dataviz-palette.mjs                 # all brands x modes
 *   node scripts/check-dataviz-palette.mjs --brand southleft --mode dark
 *   node scripts/check-dataviz-palette.mjs --quiet         # WARN/FAIL lines only
 *
 * Exit: 0 pass (WARNs allowed), 1 any FAIL or unresolved token, 2 no build output.
 */
'use strict';

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BRAND_DIR = join(REPO, 'libs/al-web-components/styles/dist-v5/css/brand');

const argv = process.argv.slice(2);
const opt = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : null);
const QUIET = argv.includes('--quiet');
const ONLY_BRAND = opt('--brand');
const ONLY_MODE = opt('--mode');

const BAND = { light: [0.43, 0.77], dark: [0.48, 0.67] };
const CHROMA_FLOOR = 0.1;
const CVD_FLOOR = 6;
const CVD_TARGET = 8;
const NORMAL_FLOOR = 15;
const MARK_MIN = 3;
const ORDINAL_MIN_DL = 0.06;
const ORDINAL_SURFACE_MIN = 2;
const HUE_SPREAD_MAX = 40;
const ALL_PAIRS_SLOTS = 3;

/**
 * Categorical slots documented as below 3:1 on the card surface, per mode.
 * MUST match the `theme.color.dataviz.categorical` usage text in
 * scripts/lib/token-metadata-rules.mjs ("In light mode slots 3-5 ..."). If a
 * value change moves this set, update both — the text is what tells an agent
 * which slots need direct labels.
 */
const RELIEF = { light: [3, 4, 5], dark: [] };

/* ------------------------------------------------------------------ colour */

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lin = (h) => hexRgb(h).map(toLin);
const luminance = (h) => {
  const [r, g, b] = lin(h);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Linear sRGB -> OKLab (Ottosson's reference matrices). */
function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const oklch = (h) => {
  const [L, a, b] = oklab(lin(h));
  return { L, C: Math.hypot(a, b), H: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
};

/** Machado, Oliveira & Fernandes (2009), severity 1.0, linear RGB. */
const MACHADO = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};
const clamp01 = (c) => Math.max(0, Math.min(1, c));
const simulate = (h, kind) => {
  const v = lin(h);
  return MACHADO[kind].map((row) => clamp01(row[0] * v[0] + row[1] * v[1] + row[2] * v[2]));
};
const deltaE = (h1, h2, kind) => {
  const a = oklab(kind ? simulate(h1, kind) : lin(h1));
  const b = oklab(kind ? simulate(h2, kind) : lin(h2));
  return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};
const cvd = (a, b) => Math.min(deltaE(a, b, 'protan'), deltaE(a, b, 'deutan'));

/* ------------------------------------------------------------------- input */

function loadBundle(file) {
  const vars = {};
  for (const m of readFileSync(file, 'utf8').matchAll(/(--al-[a-z0-9-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  const deref = (v, depth = 0) => {
    const m = /^var\(\s*(--al-[a-z0-9-]+)\s*\)$/.exec(String(v).trim());
    if (!m || depth > 16) return String(v).trim();
    return vars[m[1]] === undefined ? undefined : deref(vars[m[1]], depth + 1);
  };
  return (name) => {
    const v = vars[`--al-${name}`] === undefined ? undefined : deref(vars[`--al-${name}`]);
    return v && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null;
  };
}

if (!existsSync(BRAND_DIR)) {
  console.error(
    `[dataviz-palette] MISSING ${BRAND_DIR}\n` +
      '  styles/dist-v5/ is a build artifact and is gitignored. Run:\n' +
      '    pnpm --filter @southleft/al-web-components build:tokens'
  );
  process.exit(2);
}
const scopes = readdirSync(BRAND_DIR)
  .map((f) => /^tokens-(.+)-(light|dark)\.css$/.exec(f))
  .filter(Boolean)
  .map(([file, brand, mode]) => ({ file: join(BRAND_DIR, file), brand, mode }))
  .filter((s) => (!ONLY_BRAND || s.brand === ONLY_BRAND) && (!ONLY_MODE || s.mode === ONLY_MODE))
  .sort((a, b) => a.brand.localeCompare(b.brand) || a.mode.localeCompare(b.mode));
if (scopes.length === 0) {
  console.error(`[dataviz-palette] no brand bundle matches --brand ${ONLY_BRAND ?? '*'} --mode ${ONLY_MODE ?? '*'}`);
  process.exit(2);
}

/* --------------------------------------------------------------------- run */

let fails = 0;
let warns = 0;
const f2 = (n) => n.toFixed(2);
const f1 = (n) => n.toFixed(1);

for (const { file, brand, mode } of scopes) {
  const get = loadBundle(file);
  const lines = [];
  const report = (state, msg) => {
    if (state === 'FAIL') fails++;
    if (state === 'WARN') warns++;
    lines.push([state, msg]);
  };
  const card = get('theme-color-background-neutral-default');
  const page = get('theme-color-body-background');
  const cat = Array.from({ length: 8 }, (_, i) => get(`theme-color-dataviz-categorical-${i + 1}`));
  const seq = Array.from({ length: 5 }, (_, i) => get(`theme-color-dataviz-sequential-${i + 1}`));
  const pole = { positive: get('theme-color-dataviz-positive'), negative: get('theme-color-dataviz-negative'), muted: get('theme-color-dataviz-muted') };

  const missing = [
    ['card surface', card],
    ['page surface', page],
    ...cat.map((c, i) => [`categorical-${i + 1}`, c]),
    ...seq.map((c, i) => [`sequential-${i + 1}`, c]),
    ...Object.entries(pole),
  ].filter(([, v]) => !v);
  if (missing.length) {
    // An unresolved token has not been checked; reporting around it would be
    // the silent pass this gate exists to prevent.
    report('FAIL', `unresolved to a #rrggbb literal: ${missing.map(([n]) => n).join(', ')}`);
  } else {
    // --- categorical -------------------------------------------------------
    const [lo, hi] = BAND[mode];
    const off = cat.map((c, i) => [i + 1, oklch(c).L]).filter(([, L]) => L < lo || L > hi);
    report(off.length ? 'FAIL' : 'PASS', off.length
      ? `categorical lightness band ${lo}-${hi}: outside ${off.map(([n, L]) => `${n} (L ${f2(L)})`).join(', ')}`
      : `categorical lightness band ${lo}-${hi}: all 8 inside`);
    const gray = cat.map((c, i) => [i + 1, oklch(c).C]).filter(([, C]) => C < CHROMA_FLOOR);
    report(gray.length ? 'FAIL' : 'PASS', gray.length
      ? `categorical chroma floor ${CHROMA_FLOOR}: below ${gray.map(([n, C]) => `${n} (C ${f2(C)})`).join(', ')}`
      : `categorical chroma floor ${CHROMA_FLOOR}: all 8 clear`);

    const adjacent = cat.slice(0, -1).map((c, i) => ({ a: i + 1, b: i + 2, cvd: cvd(c, cat[i + 1]), normal: deltaE(c, cat[i + 1]) }));
    const wc = adjacent.reduce((m, p) => (p.cvd < m.cvd ? p : m));
    report(wc.cvd < CVD_FLOOR ? 'FAIL' : wc.cvd < CVD_TARGET ? 'WARN' : 'PASS',
      `adjacent CVD separation: worst slots ${wc.a}-${wc.b} ΔE ${f1(wc.cvd)} (floor ${CVD_FLOOR}, target ${CVD_TARGET})`);
    const wn = adjacent.reduce((m, p) => (p.normal < m.normal ? p : m));
    report(wn.normal < NORMAL_FLOOR ? 'FAIL' : 'PASS',
      `adjacent normal-vision separation: worst slots ${wn.a}-${wn.b} ΔE ${f1(wn.normal)} (floor ${NORMAL_FLOOR})`);

    const lead = cat.slice(0, ALL_PAIRS_SLOTS);
    const pairs = lead.flatMap((c, i) => lead.slice(i + 1).map((d, k) => ({ a: i + 1, b: i + k + 2, cvd: cvd(c, d), normal: deltaE(c, d) })));
    const pc = pairs.reduce((m, p) => (p.cvd < m.cvd ? p : m));
    const pn = pairs.reduce((m, p) => (p.normal < m.normal ? p : m));
    report(pc.cvd < CVD_FLOOR || pn.normal < NORMAL_FLOOR ? 'FAIL' : pc.cvd < CVD_TARGET ? 'WARN' : 'PASS',
      `slots 1-${ALL_PAIRS_SLOTS} all pairs: worst CVD ${pc.a}-${pc.b} ΔE ${f1(pc.cvd)}, worst normal ${pn.a}-${pn.b} ΔE ${f1(pn.normal)}`);

    const relief = cat.map((c, i) => [i + 1, contrast(c, card)]).filter(([, r]) => r < MARK_MIN);
    const measured = relief.map(([n]) => n).join(',');
    const documented = RELIEF[mode].join(',');
    report(measured === documented ? 'PASS' : 'FAIL',
      `categorical below ${MARK_MIN}:1 on the card (${card}): ${relief.length ? relief.map(([n, r]) => `${n} (${f2(r)})`).join(', ') : 'none'}` +
        (measured === documented ? ' — as documented, relieved by direct labels / table view'
          : ` — the usage text documents [${documented || 'none'}]; update it and RELIEF together`));
    const onPage = cat.map((c, i) => [i + 1, contrast(c, page)]).filter(([, r]) => r < MARK_MIN);
    report('INFO', `categorical below ${MARK_MIN}:1 on the page (${page}): ${onPage.length ? onPage.map(([n, r]) => `${n} (${f2(r)})`).join(', ') : 'none'}`);

    // --- sequential --------------------------------------------------------
    const Ls = seq.map((c) => oklch(c).L);
    // sequential.1 is the low end and must sit nearest the surface: palest in
    // light mode (L falls 1 -> 5), deepest in dark mode (L rises 1 -> 5).
    const monotone = Ls.slice(1).every((L, i) => (mode === 'light' ? L < Ls[i] : L > Ls[i]));
    const gaps = Ls.slice(1).map((L, i) => Math.abs(L - Ls[i]));
    const hues = seq.map((c) => oklch(c).H);
    let spread = Math.max(...hues) - Math.min(...hues);
    if (spread > 180) spread = 360 - spread;
    report(monotone ? 'PASS' : 'FAIL', `sequential lightness ${mode === 'light' ? 'falls' : 'rises'} 1 -> 5: ${Ls.map(f2).join(' / ')}`);
    report(Math.min(...gaps) < ORDINAL_MIN_DL ? 'FAIL' : 'PASS', `sequential adjacent ΔL: min ${f2(Math.min(...gaps))} (floor ${ORDINAL_MIN_DL})`);
    report(spread > HUE_SPREAD_MAX ? 'FAIL' : 'PASS', `sequential single hue: spread ${f1(spread)}° (max ${HUE_SPREAD_MAX}°)`);
    const nearCard = contrast(seq[0], card);
    const nearPage = contrast(seq[0], page);
    report(nearCard < ORDINAL_SURFACE_MIN ? 'FAIL' : 'PASS', `sequential.1 on the card: ${f2(nearCard)}:1 (floor ${ORDINAL_SURFACE_MIN}:1)`);
    report(nearPage < ORDINAL_SURFACE_MIN ? 'WARN' : 'PASS',
      `sequential.1 on the page: ${f2(nearPage)}:1` + (nearPage < ORDINAL_SURFACE_MIN ? ' — continuous scales only; ordinal marks belong on a card (documented)' : ''));

    // --- polarity + muted --------------------------------------------------
    for (const [role, c] of Object.entries(pole)) {
      const rc = contrast(c, card);
      const rp = contrast(c, page);
      report(rc < MARK_MIN || rp < MARK_MIN ? 'FAIL' : 'PASS', `${role} ${c}: ${f2(rc)}:1 on the card, ${f2(rp)}:1 on the page (min ${MARK_MIN}:1)`);
    }
    report('INFO',
      `positive vs negative: normal ΔE ${f1(deltaE(pole.positive, pole.negative))}, protan ${f1(deltaE(pole.positive, pole.negative, 'protan'))}, ` +
        `deutan ${f1(deltaE(pole.positive, pole.negative, 'deutan'))} — polarity always ships with a sign, arrow or shape cue`);
  }

  const shown = QUIET ? lines.filter(([s]) => s === 'WARN' || s === 'FAIL') : lines;
  if (shown.length) {
    console.log(`\n=== ${brand} / ${mode} ===`);
    for (const [state, msg] of shown) console.log(`  ${state.padEnd(4)} ${msg}`);
  }
}

console.log(
  `\n[dataviz-palette] ${scopes.length} brand/mode scope(s) — ` +
    (fails ? `${fails} FAILURE(S)` : 'PASS') +
    (warns ? `, ${warns} warning(s)` : '')
);
process.exit(fails ? 1 : 0);
