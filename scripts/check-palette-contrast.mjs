#!/usr/bin/env node
/**
 * check-palette-contrast.mjs — WCAG contrast gate for the SEMANTIC palette.
 *
 * Written during the v2 restyle (canvas "Altitude v2 Components", 2026-08-28),
 * which shipped four light-mode pairs below AA and six on-colour inks that were
 * unreadable on their own fills. Every one of those was invisible to the gates
 * that already existed:
 *
 *   - `verify-contrast-axis.mjs` tests the CONTRAST AXIS (the background
 *     window `contrast="weak|strong"` slides) by comparing painted rungs with
 *     each other. It never checks text against them, so a rung that loses
 *     contrast with its ink cannot fail it.
 *   - `check-token-usage.mjs` proves a token is DECLARED and READ. A token can
 *     be perfectly wired and still be illegible.
 *   - VRT proves pixels did not move. After a deliberate restyle they all move,
 *     so the baselines get recaptured and a contrast regression is baked in.
 *
 * WHAT THIS CHECKS, and why the pairing matters more than the values:
 * a colour is never inaccessible on its own — only against the thing it is
 * actually rendered on. So the pairs below are not "sensible combinations",
 * they are the combinations the COMPONENTS ACTUALLY PRODUCE, each traced to the
 * call site that produces it. When you add a semantic colour token, add its
 * pairing here or it is not covered.
 *
 * The v2 form-control rework (spec 2026-08-30) added three new text roles —
 * the inset label, the field placeholder and the stepper value — and NONE of
 * them needed a new row: each resolves to a token pair already listed. They are
 * named in the descriptions below rather than duplicated as rows, because a
 * second row over the same two tokens measures the same number twice and makes
 * the pass count look like coverage it is not.
 *
 * The `-weak` naming deserves a warning, because it reads backwards: across all
 * 26 call sites `content.<hue>-weak` is THE INK THAT SITS ON
 * `background.<hue>-default` (button.scss:27, badge.scss:61-85, chip.scss:88-112,
 * checkbox.scss:128, radio.scss:127, calendar.scss:167 …), not a muted version
 * of the hue. Re-point it as a foreground for its own fill, never as body text.
 *
 * Thresholds are WCAG 2.1 AA: 4.5:1 for normal text, 3:1 for large text and for
 * non-text elements that carry meaning (focus rings, status dots, form-control
 * boundaries). Structural
 * hairlines are held to a floor that only proves they did not vanish into their
 * ground — a 1px divider is decorative and WCAG exempts it.
 *
 * Usage:
 *   node scripts/check-palette-contrast.mjs            # both modes, exit 1 on any fail
 *   node scripts/check-palette-contrast.mjs --mode light
 *   node scripts/check-palette-contrast.mjs --quiet    # only failures
 */
'use strict';

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(REPO, 'libs/al-web-components/styles/dist-v5/css/theme');

const argv = process.argv.slice(2);
const QUIET = argv.includes('--quiet');
const ONLY = argv.includes('--mode') ? argv[argv.indexOf('--mode') + 1] : null;

/* ------------------------------------------------------------------ colour */

const hex2rgb = (h) => {
  h = h.replace('#', '').trim();
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  if (h.length === 8) h = h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const relLum = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [relLum(a), relLum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Read one emitted theme bundle and resolve `var(--x)` chains to literals. */
function loadTheme(mode) {
  const file = join(DIST, `tokens-${mode}.css`);
  if (!existsSync(file)) {
    console.error(
      `[palette-contrast] MISSING ${file}\n` +
        '  styles/dist-v5/ is a build artifact and is gitignored. Run:\n' +
        '    pnpm --filter @southleft/al-web-components build:tokens'
    );
    process.exit(2);
  }
  const css = readFileSync(file, 'utf8');
  const vars = {};
  for (const m of css.matchAll(/(--al-[a-z0-9-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  const deref = (v, depth = 0) => {
    if (depth > 16) return v;
    const m = /^var\(\s*(--al-[a-z0-9-]+)\s*\)$/.exec(String(v).trim());
    return m && vars[m[1]] !== undefined ? deref(vars[m[1]], depth + 1) : String(v).trim();
  };
  const get = (token) => deref(vars['--al-semantic-color-' + token]);
  get.names = Object.keys(vars);
  return get;
}

/* ------------------------------------------------------------------- pairs */

const TEXT = 4.5; // WCAG AA, normal text
const LARGE = 3.0; // WCAG AA, large text / meaningful non-text
const VISIBLE = 1.2; // a hairline must merely not vanish; WCAG exempts decoration

/** [foreground, background, minimum, what renders it] */
const PAIRS = [
  // --- body copy -----------------------------------------------------------
  ['content', 'background', TEXT, 'body text on a card/surface; stepper value (input-stepper__input)'],
  ['content', 'background-weak', TEXT, 'body text on the page'],
  ['content', 'background-strong', TEXT, 'body text on a recessed fill'],
  ['content-weak', 'background', TEXT, 'muted text on a surface; inset label (input.scss .al-has-inset-label)'],
  ['content-weak', 'background-weak', TEXT, 'muted text on the page'],
  ['content-weaker', 'background', TEXT, 'mono metadata (table__cell--header); field placeholder (input/textarea ::placeholder)'],
  ['content-primary', 'background', TEXT, 'link text (link.scss)'],
  // WCAG 1.4.3 explicitly exempts "inactive user interface components", so the
  // disabled label is held only to "still visible", not to a text ratio — the
  // same reading `verify-contrast-axis.mjs` applies to the contrast axis.
  ['content-disabled', 'background', VISIBLE, 'disabled label (WCAG-exempt)'],

  // --- on-colour inks: content.<hue>-weak ON background.<hue>-default -------
  // See the header note: `-weak` is the ink, not a muted tint.
  ['content-on-primary', 'background-primary', TEXT, 'primary button label (button.scss:27)'],
  ['content-on-primary', 'background-primary-strong', TEXT, 'primary button label, hover (button.scss:36)'],
  ['content-on-secondary', 'background-secondary', TEXT, 'secondary button label (button.scss:60)'],
  ['content-on-danger', 'background-danger', TEXT, 'danger button label (button.scss:109)'],
  ['content-on-danger', 'background-danger-strong', TEXT, 'danger button label, hover (button.scss:115)'],
  ['content-on-info', 'background-info', TEXT, 'info badge/chip (badge.scss:61)'],
  ['content-on-success', 'background-success', TEXT, 'success badge/chip (badge.scss:69)'],
  ['content-on-warning', 'background-warning', TEXT, 'warning badge/chip (badge.scss:77)'],
  ['content-on-danger', 'background-danger', TEXT, 'danger badge/chip (badge.scss:85)'],
  ['content', 'background-strong', TEXT, 'tooltip (tooltip.scss: content on background.strong)'],
  ['content', 'background', LARGE, 'range thumb, a solid content-coloured mark (range.scss)'],

  // --- status text on its own soft tint (alert.scss tone surfaces) ----------
  ['content-success', 'background-success-weak', TEXT, 'success alert text'],
  ['content-warning', 'background-warning-weak', TEXT, 'warning alert text'],
  ['content-danger', 'background-danger-weak', TEXT, 'danger alert text'],
  ['content-info', 'background-info-weak', TEXT, 'info alert text'],
  ['content-primary', 'background-primary-weak', TEXT, 'tonal button label'],
  ['content-danger', 'background', TEXT, 'error note on a surface (field-note)'],

  // --- meaningful non-text -------------------------------------------------
  ['border-focus-ring', 'background', LARGE, 'focus ring (focus-ring recipe)'],
  ['border-primary', 'background', LARGE, 'focused field edge (form-control recipe)'],
  ['border-danger', 'background', LARGE, 'error field border'],
  // Form-control boundaries (input/textarea/range via al-input, checkbox, radio,
  // input-stepper, file-upload drop zone). WCAG 1.4.11: the field fill sits ~1.1:1
  // on the page, so the border is the visual information that identifies the
  // control — it needs 3:1, not the hairline floor. (2026-11-25: these were held
  // to VISIBLE and shipped at 1.31–1.67:1 in both modes.)
  ['border-strong', 'background', LARGE, 'control border (al-input, checkbox, radio, input-stepper, file-upload)'],
  ['border-strong', 'background-weak', LARGE, 'control border on the page'],
  ['border-stronger', 'background', LARGE, 'control border, hover'],

  // --- structure -----------------------------------------------------------
  ['border', 'background', VISIBLE, 'decorative edge (divider, table, accordion, drawer…)'],
  ['border-weak', 'background', VISIBLE, 'hairline divider'],

  // --- data-visualization marks (theme.color.dataviz.*) --------------------
  // A chart mark is meaningful non-text graphics (WCAG 1.4.11), drawn on a
  // card. Only the SINGLE-colour roles are rows here: slot 1 (the brand
  // primary, so a primary retune that sinks it is caught), polarity and muted.
  // Categorical slots 2-8 and the sequential ramp are a SET whose legality
  // depends on slot order and colour-vision simulation, which a pairwise ratio
  // cannot express — and three light-mode slots sit below 3:1 by design,
  // relieved by direct labels or the table view. That set is gated, for every
  // brand and mode, by scripts/check-dataviz-palette.mjs.
  ['data-viz-categorical-1', 'background', LARGE, 'chart series 1 (the brand primary) on a card'],
  ['data-viz-positive', 'background', LARGE, 'gain mark (up candle, bar above the baseline) on a card'],
  ['data-viz-negative', 'background', LARGE, 'loss mark (down candle, bar below the baseline) on a card'],
  ['data-viz-muted', 'background', LARGE, '"Other" bucket / comparison series on a card'],
  ['data-viz-muted', 'background-weak', LARGE, '"Other" bucket / comparison series on the page'],
];

/**
 * A failing role pairing nothing renders yet, each with its issue. Reported,
 * not failed — and it fails again the moment any source reads the fill.
 */
const KNOWN_GAPS = {
  'content-on-warning|background-warning-strong': 'southleft/altitude#116 (light: 3.26:1; no component reads background.warning.strong; owner 2026-12-09: a known gap until one does)',
};

/**
 * Every role that has a fill and an ink for it (`background.<role>` and
 * `content.on.<role>`) is checked, @ and strong (hover) fills both, so a new
 * role or a brand's retuned ramp is covered without a new row here. The rows
 * above stay for what they say about where each pairing renders.
 */
function rolePairs(get) {
  const listed = new Set(PAIRS.map(([fg, bg]) => `${fg}|${bg}`));
  const out = [];
  for (const name of get.names) {
    const m = /^--al-semantic-color-background-([a-z]+)(-strong)?$/.exec(name);
    if (!m || !get.names.includes(`--al-semantic-color-content-on-${m[1]}`)) continue;
    const pair = [`content-on-${m[1]}`, `background-${m[1]}${m[2] ?? ''}`];
    if (listed.has(pair.join('|'))) continue;
    listed.add(pair.join('|'));
    out.push([...pair, TEXT, `content.on.${m[1]} on background.${m[1]}${m[2] ? '.strong' : ''} (every role pairing)`]);
  }
  return out;
}

/** The semantic colour fills any library or app source reads (so a known gap cannot hide a rendered one). */
const READ_FILLS = (() => {
  const out = new Set();
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) {
        // `public/project/` holds the docs site's build copies of the token
        // bundles, which DECLARE every fill rather than read one.
        if (e.name === 'project' && /[\\/]public$/.test(dir)) continue;
        if (!/^(node_modules|dist|dist-v5|storybook-static|\.angular|open-pencil|enhance)$/.test(e.name)) walk(join(dir, e.name));
      } else if (/\.(scss|css|ts|astro)$/.test(e.name)) {
        for (const m of readFileSync(join(dir, e.name), 'utf8').matchAll(/--al-semantic-color-(background-[a-z0-9-]+)/g)) out.add(m[1]);
      }
    }
  };
  for (const d of ['libs', 'apps']) walk(join(REPO, d));
  return out;
})();

/* -------------------------------------------------------------------- run */

let failures = 0;
let checked = 0;
/** Every row across every mode, so the aggregate below can see unresolved ones. */
const allRows = [];
const modes = ONLY ? [ONLY] : ['light', 'dark'];

for (const mode of modes) {
  const get = loadTheme(mode);
  const rows = [];
  for (let [fgT, bgT, min, what] of [...PAIRS, ...rolePairs(get)]) {
    const fg = get(fgT);
    const bg = get(bgT);
    if (!fg || !bg || !fg.startsWith('#') || !bg.startsWith('#')) {
      rows.push({ ok: null, what, detail: `unresolved (${fgT}=${fg} / ${bgT}=${bg})` });
      continue;
    }
    const r = contrast(hex2rgb(fg), hex2rgb(bg));
    const gap = KNOWN_GAPS[`${fgT}|${bgT}`];
    const ok = r + 1e-9 >= min || (gap !== undefined && !READ_FILLS.has(bgT));
    if (r + 1e-9 < min && ok) what = `${what} — KNOWN GAP, ${gap}`;
    checked++;
    if (!ok) failures++;
    rows.push({
      ok,
      r,
      min,
      what,
      detail: `${fg} on ${bg}   ${fgT} / ${bgT}`,
    });
  }
  allRows.push(...rows);
  if (!QUIET || rows.some((x) => x.ok === false)) console.log(`\n=== ${mode} ===`);
  for (const row of rows) {
    if (QUIET && row.ok !== false) continue;
    if (row.ok === null) {
      console.log(`  SKIP        ${row.what}\n              ${row.detail}`);
      continue;
    }
    console.log(
      `  ${row.ok ? (row.r + 1e-9 < row.min ? 'GAP ' : 'PASS') : 'FAIL'} ${row.r.toFixed(2).padStart(6)}:1 (min ${row.min})  ${row.what}\n` +
        `              ${row.detail}`
    );
  }
}

/**
 * AN UNRESOLVED PAIRING IS A FAILURE, not a skip.
 *
 * Until 2026-09-03 it was a skip, and the consequence was the worst kind of
 * green: the 2026-09-01 colour rename (`*.default*` -> `*.neutral-*`) left 28 of
 * 58 pairings naming tokens that no longer existed, so they resolved to
 * `undefined` and were skipped. The gate printed "30 pairings — PASS" while
 * every body-text-on-surface pairing, the link colour, the focus ring and every
 * border went unchecked. Restoring the names immediately surfaced two real
 * WCAG failures that had been hidden for two days.
 *
 * A contrast gate that cannot resolve a pairing has not checked it, and must
 * not report as though it had. This is the repo's own rule: silence is the only
 * forbidden failure.
 */
const unresolved = allRows.filter((row) => row.ok === null);
if (unresolved.length > 0) {
  console.log(
    `\n[palette-contrast] ${unresolved.length} pairing(s) could not be resolved. ` +
      'A pairing that names a token which does not exist has NOT been checked — ' +
      'usually a token rename that this table did not follow. Fix the names ' +
      'rather than letting them skip.'
  );
}

const total = failures + unresolved.length;
console.log(
  `\n[palette-contrast] ${checked} pairings across ${modes.length} mode(s) — ` +
    (total === 0
      ? 'PASS'
      : `${failures} FAILURE(S)${unresolved.length ? `, ${unresolved.length} UNRESOLVED` : ''}`)
);
process.exit(total === 0 ? 0 : 1);
