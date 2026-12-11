#!/usr/bin/env node
/**
 * build-rename-map.mjs — the old -> new token name map for the four-tier
 * restructure (TOK-01, southleft/altitude#88).
 *
 * INPUT   .altitude/baselines/tokens/v2-names.json — every `--al-*` name the
 *         pre-migration build emitted (CSS bundles, SCSS, axes.json), frozen
 *         from the token snapshot before the first token moved. Not the live
 *         snapshot: that is rebaselined on every token change.
 *         .altitude/token-grammar.json — the emphasis ladder and role lists.
 * OUTPUT  .altitude/token-rename-map.json — TRACKED. One entry per old name.
 *
 * A pure function of those two files and the rules below: no clock, no build
 * output, so `--check` (regenerate and diff) is meaningful on a bare clone.
 *
 * COVERAGE IS BY CONSTRUCTION. A name no rule matches THROWS; there is no
 * default branch. The map therefore cannot silently skip a token.
 *
 * Every entry has a `status`:
 *   renamed       public -> public, same value. Aliasable 1:1 by the compat
 *                 sheet (TOK-05). `new` is the custom property.
 *   private       a tier-1 primitive. Primitives are emitted as
 *                 --al-primitive-* but never read by component or app CSS
 *                 (decision primitives-are-private), so `new` is null and
 *                 `path` is where the value lives. Compat inlines it.
 *   restructured  no single successor property (a `font` shorthand becomes
 *                 five recipe slots). `use` says what to write instead.
 *   removed       deliberately gone. `reason` says why, `use` what replaces it.
 *
 * Usage: node libs/al-web-components/styles/scripts/migrate-v3/build-rename-map.mjs [--check] [--summary]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const V2_NAMES = path.join(ROOT, '.altitude/baselines/tokens/v2-names.json');
const GRAMMAR = path.join(ROOT, '.altitude/token-grammar.json');
const OUT = path.join(ROOT, '.altitude/token-rename-map.json');

const grammar = JSON.parse(fs.readFileSync(GRAMMAR, 'utf8'));

// Today's five emphasis rungs sit on the middle five of the new ladder.
const EMPHASIS = { faint: 'weaker', weak: 'weak', default: '@', strong: 'strong', bold: 'stronger' };
const HUES = ['primary', 'secondary', 'info', 'success', 'warning', 'danger'];
const UTILITY = ['info', 'success', 'warning', 'danger'];

// `@` is the unnamed default (Mortar / Figma convention), so every rung keeps
// its name; only the doubled-letter spellings change (xxs -> 2xs, xxl -> 2xl).
const SPACE = { xxxs: '3xs', xxs: '2xs', xs: 'xs', sm: 'sm', '': '@', md: 'md', lg: 'lg', xl: 'xl', xxl: '2xl', xxxl: '3xl', super: '4xl' };
const ICON = { xs: 'xs', sm: 'sm', '': '@', md: 'md', lg: 'lg', xl: 'xl', xxl: '2xl', xxxl: '3xl' };
const RADIUS = { xs: 'xs', sm: 'sm', '': '@', md: 'md', lg: 'lg', pill: 'pill', round: 'round' };
const WIDTH = { '': '@', md: 'md', lg: 'lg' };
const SHADOW = { xs: 'xs', sm: 'sm', '': '@', md: 'md', lg: 'lg', xl: 'xl' };
const MAX_WIDTH = { xs: 'xs', sm: 'sm', prose: 'prose', md: 'md', lg: 'lg', '': '@', xl: 'xl', xxl: '2xl' };
const CONTROL = { sm: 'sm', '': '@', lg: 'lg' };
const BREAKPOINT = { xs: 'xs', sm: 'sm', md: 'md', lg: 'lg', xl: 'xl', xxl: '2xl' };
const WEIGHT = { regular: 400, medium: 500, semibold: 600, bold: 700 };
const DATAVIZ_BLUE = { 200: '50', 250: '100', 300: '200', 350: '300', 400: '400', 450: '500', 500: '600', 550: '700', 600: '800', 650: '900' };
const DATAVIZ_HUE = {
  orange: { light: '300', dark: '400' },
  aqua: { light: '300', dark: '400' },
  yellow: { light: '100', dark: '300' },
  magenta: { light: '200', dark: '400' },
  green: { light: '600', dark: '400' },
  violet: { light: '600', dark: '300' },
  red: { light: '400', dark: '300' },
};
const NEUTRAL_REKEY = { 100: '0', 200: '100', 300: '200', 400: '400', 500: '500', 600: '600', 700: '700', 800: '800', 850: '900', 900: '950' };

// `@` is dropped from the emitted name, as the token build already does.
const css = (p) => `--al-${p.split('.').filter((x) => x !== '@').join('-')}`;
const renamed = (p, extra = {}) => ({ status: 'renamed', new: css(p), path: p, ...extra });
const priv = (p, extra = {}) => ({ status: 'private', new: null, path: p, ...extra });
const removed = (reason, extra = {}) => ({ status: 'removed', new: null, reason, ...extra });
const restructured = (p, use, extra = {}) => ({ status: 'restructured', new: null, path: p, use, ...extra });

function need(table, key, name) {
  if (!(key in table)) throw new Error(`build-rename-map: no ladder mapping for "${key}" in ${name}`);
  return table[key];
}

/** Semantic colour: theme-color-<property>-<role>-<emphasis>. */
function themeColor(rest, name) {
  let m;
  if ((m = rest.match(/^(background|content|border)-([a-z]+)-([a-z]+)$/))) {
    const [, prop, role, emph] = m;
    if (role === 'tertiary') return removed('The tertiary colour role is dropped: nothing read it.', { issue: 'TOK-10' });
    if (role === 'inverse') {
      // TOK-12 moved the readers: a solid contrast mark (a slider thumb) to
      // content.@ (owner decision), the opposite ink to content.on.secondary,
      // whose values equal the old inverse content in every scheme.
      return removed('No inverse role: an inverted region applies the opposite colour scheme.', {
        use: { background: 'semantic.color.content.@ as the fill of a solid contrast mark, or the opposite scheme', content: 'semantic.color.content.on.secondary.@ (the opposite ink) or the opposite scheme', border: 'semantic.color.border.@ in the opposite scheme' }[prop],
        issue: 'TOK-10',
      });
    }
    if (role === 'transparent') {
      const t = need({ default: 'none', weak: 'weak', strong: 'backdrop' }, emph, name);
      return renamed(`semantic.color.transparent.${t}`, { issue: 'TOK-10' });
    }
    if (role === 'disabled') return renamed(`semantic.color.${prop}.disabled.@`, { issue: 'TOK-10' });
    const variant = need(EMPHASIS, emph, name);
    // The neutral "role" is the surface / ink / rule ladder itself.
    if (role === 'neutral') return renamed(`semantic.color.${prop}.${variant}`, { issue: 'TOK-10' });
    if (!HUES.includes(role)) throw new Error(`build-rename-map: unknown colour role "${role}" in ${name}`);
    // content.<hue>-weak was authored as the ink painted ON background.<hue>-default.
    if (prop === 'content' && emph === 'weak') {
      return renamed(`semantic.color.content.on.${role}.@`, { note: 'Was the ink on the filled role; now named as the pairing.', issue: 'TOK-10' });
    }
    return renamed(`semantic.color.${prop}.${role}.${variant}`, { issue: 'TOK-10' });
  }
  if ((m = rest.match(/^shadow-([a-z]+)$/))) {
    if (m[1] === 'tertiary') return removed('The tertiary colour role is dropped: nothing read it.', { issue: 'TOK-10' });
    const v = need({ default: '@', dark: 'strong', light: 'weak', neutral: 'neutral', primary: 'primary', secondary: 'secondary' }, m[1], name);
    return renamed(`semantic.color.shadow.${v}`, { issue: 'TOK-10' });
  }
  if (/^inverse-\d+$/.test(rest)) return removed('The tier-2 inverse ramp had no readers.', { issue: 'TOK-10' });
  if ((m = rest.match(/^dataviz-(categorical|sequential)-(\d+)$/))) return renamed(`semantic.color.data-viz.${m[1]}.${m[2]}`, { issue: 'TOK-10' });
  if ((m = rest.match(/^dataviz-(positive|negative|muted)$/))) return renamed(`semantic.color.data-viz.${m[1]}`, { issue: 'TOK-10' });
  if (rest === 'body-background') return renamed('semantic.color.background.weak', { note: 'Old tier-3 alias of background.neutral-weak.', issue: 'TOK-13' });
  if (rest === 'header-background') {
    return removed('No reader: al-header paints with its own hook (--al-header-background, then --al-component-header-background). It was also two different rungs per scheme (light neutral-strong, dark neutral-default), so no single semantic name could carry it.', { use: '--al-component-header-background (TOK-20) or semantic.color.background.@', issue: 'TOK-10' });
  }
  if (rest === 'focus-ring') return renamed('semantic.color.border.focus-ring', { note: 'Assign --al-recipe-focus-ring-color to restyle the ring.', issue: 'TOK-14' });
  throw new Error(`build-rename-map: no rule for ${name}`);
}

/** Composite typography: <role>-<size>[-<weight>][-letter-spacing]. */
function typography(rest, name) {
  const m = rest.match(/^(body|heading|display)-(xs|sm|md|lg)(?:-(medium|semibold|bold))?(-letter-spacing)?$/);
  if (!m) throw new Error(`build-rename-map: no rule for ${name}`);
  const [, role, size, weight = 'regular', ls] = m;
  const p = `recipe.typography.${role}.${size}`;
  // The preset mixin wears the recipe's scale and weight parts together; in
  // plain CSS the role tokens semantic.typography.<role>.<size>.* stand in.
  const mixin = `al-recipe-typography-${role}-${size}` + (weight === 'regular' ? '' : `-${weight}`);
  return restructured(
    p,
    ls
      ? `@include ${mixin}; (tracking is the recipe's letter-spacing slot; in CSS, var(--al-semantic-typography-letter-spacing-${weight === 'semibold' || weight === 'bold' ? 'wide' : 'normal'}))`
      : `@include ${mixin}; (the recipe, as longhands; in CSS, build the shorthand from semantic.typography.${role}.${size}.*)`,
    { weight, issue: 'TOK-19' },
  );
}

function rule(name) {
  const p = name.replace(/^--al-/, '');
  let m;

  // ---- tier 2 today -------------------------------------------------------
  if (p.startsWith('theme-color-')) return themeColor(p.slice('theme-color-'.length), name);
  if (p.startsWith('theme-typography-')) return typography(p.slice('theme-typography-'.length), name);
  if ((m = p.match(/^theme-space(?:-([a-z]+))?$/))) return renamed(`semantic.space.${need(SPACE, m[1] ?? '', name)}`, { issue: 'TOK-11' });
  if ((m = p.match(/^theme-size-control(?:-([a-z]+))?$/))) return renamed(`semantic.size.height.${need(CONTROL, m[1] ?? '', name)}`, { issue: 'TOK-11' });
  if ((m = p.match(/^theme-icon(?:-([a-z]+))?$/))) return renamed(`semantic.size.icon.${need(ICON, m[1] ?? '', name)}`, { issue: 'TOK-11' });
  if ((m = p.match(/^theme-border-radius-role-([a-z]+)$/))) return renamed(`semantic.border.radius.${m[1]}`, { axis: 'shape', issue: 'TOK-11' });
  if ((m = p.match(/^theme-border-radius(?:-([a-z]+))?$/))) return renamed(`semantic.border.radius.${need(RADIUS, m[1] ?? '', name)}`, { issue: 'TOK-11' });
  if ((m = p.match(/^theme-border-width(?:-([a-z]+))?$/))) return renamed(`semantic.border.width.${need(WIDTH, m[1] ?? '', name)}`, { issue: 'TOK-11' });
  if ((m = p.match(/^theme-box-shadow(?:-([a-z]+))?$/))) return renamed(`semantic.effect.box-shadow.${need(SHADOW, m[1] ?? '', name)}`, { issue: 'TOK-11' });
  if ((m = p.match(/^theme-layout-max-width(?:-([a-z]+))?$/))) return renamed(`semantic.size.max-width.${need(MAX_WIDTH, m[1] ?? '', name)}`, { issue: 'TOK-11' });
  if ((m = p.match(/^theme-layout-height-(header|chart-(?:sm|md|lg)|sparkline-(?:sm|md))$/))) return renamed(`semantic.size.height.${m[1]}`, { issue: 'TOK-11' });
  if (p === 'theme-opacity-disabled') return renamed('semantic.opacity.disabled', { axis: 'contrast', issue: 'TOK-11' });
  if (p === 'theme-opacity-dataviz-area') return renamed('semantic.opacity.data-viz-area', { issue: 'TOK-11' });
  // The un-roled motion tokens are the :root fallback behind the role tokens
  // (`var(--…-duration-role-base, var(--…-duration))`), which have no :root
  // value by design (AXES.md §2.3). They keep their own names, `@` and `long`,
  // rather than merging into a role: a merge would change their value under
  // motion="expressive", where only the role tokens move.
  if ((m = p.match(/^theme-animation-duration(?:-(long))?$/))) return renamed(`semantic.animation.duration.${m[1] ? 'long' : '@'}`, { axis: 'motion', issue: 'TOK-11' });
  if ((m = p.match(/^theme-animation-duration-role-(fast|base|slow)$/))) return renamed(`semantic.animation.duration.${m[1]}`, { axis: 'motion', issue: 'TOK-11' });
  if (p === 'theme-animation-timing') return renamed('semantic.animation.easing.@', { axis: 'motion', issue: 'TOK-11' });
  if ((m = p.match(/^theme-animation-timing-role-(standard|emphasized)$/))) return renamed(`semantic.animation.easing.${m[1]}`, { axis: 'motion', issue: 'TOK-11' });
  if ((m = p.match(/^theme-animation-transition-(hover|expand|overlay|emphasis)$/))) return renamed(`semantic.animation.transition.${m[1]}`, { axis: 'motion', issue: 'TOK-11' });
  if (p === 'theme-prefix') return removed('Sass-only helper ($al-theme-prefix), not a token.', { issue: 'TOK-04' });

  // ---- tier 1 today: private from here on ---------------------------------
  if ((m = p.match(/^color-([a-z]+)-alpha-\d+-\d+$/))) {
    return removed('No alpha primitives. A translucent colour is a tier-2 token: base alias + COMPOSE_COLOR.', {
      use: m[1] === 'tertiary' ? null : 'semantic.color.transparent.*, semantic.color.shadow.* or semantic.color.interaction.*',
      issue: 'TOK-06',
    });
  }
  if (/^color-tertiary-\d+$/.test(p)) return removed('The tertiary colour role is dropped: nothing read it.', { issue: 'TOK-06' });
  if ((m = p.match(/^color-(primary|secondary)-(\d+)$/))) return priv(`primitive.color.brand.${m[1]}.${m[2]}`, { issue: 'TOK-06' });
  if ((m = p.match(/^color-([a-z]+)-(\d+)$/)) && UTILITY.includes(m[1])) return priv(`primitive.color.utility.${m[1]}.${m[2]}`, { issue: 'TOK-06' });
  // v2 has ONE neutral ramp (100-900 + an off-grid 850) that both schemes
  // read; v3 has one per scheme on the 13-rung 0-1000 grid. The v2 values are
  // kept and re-keyed (NEUTRAL_REKEY); 50, 300 and 1000 are generated rungs.
  // The legacy name follows the LIGHT ramp: both ramps start identical, and a
  // v2 consumer read one ramp in both modes.
  if ((m = p.match(/^color-neutral-(\d+)$/))) {
    return priv(`primitive.color.neutral.light.${need(NEUTRAL_REKEY, m[1], name)}`, {
      note: `Re-keyed ${m[1]} -> ${NEUTRAL_REKEY[m[1]]}. Also seeds primitive.color.neutral.dark.${NEUTRAL_REKEY[m[1]]}.`,
      issue: 'TOK-06',
    });
  }
  if (/^color-neutral-(light|dark)-\d+$/.test(p)) {
    return removed('Legacy split neutral pair that no semantic token read. The names live on as the per-scheme ramps primitive.color.neutral.light / .dark, with values seeded from what each scheme renders.', { issue: 'TOK-06' });
  }
  // Data-viz: every hue on one 50-900 lightness ladder. Blue's ten authored
  // rungs ARE the ladder (re-keyed); each other hue's light/dark pair sits on
  // two of its steps (measured OKLab L), the rest are generated.
  if ((m = p.match(/^color-dataviz-blue-(\d+)$/))) {
    return priv(`primitive.color.data-viz.blue.${need(DATAVIZ_BLUE, m[1], name)}`, { note: `Re-keyed ${m[1]} -> ${DATAVIZ_BLUE[m[1]]}.`, issue: 'TOK-06' });
  }
  if ((m = p.match(/^color-dataviz-([a-z]+)-(light|dark)$/))) {
    const key = need(DATAVIZ_HUE[m[1]] ?? {}, m[2], name);
    return priv(`primitive.color.data-viz.${m[1]}.${key}`, { note: `The ${m[2]}-surface step, placed on the ladder by lightness.`, issue: 'TOK-06' });
  }
  if (p === 'color-transparent-0') return priv('primitive.color.transparent', { issue: 'TOK-06' });
  if ((m = p.match(/^border-radius-(\d+|round)$/))) return priv(`primitive.border.radius.${m[1]}`, { issue: 'TOK-07' });
  if (p === 'border-radius-pill') return priv('primitive.border.radius.999', { note: 'The pill radius is 999px, so its key is 999.', issue: 'TOK-07' });
  if ((m = p.match(/^border-width-(\d+)$/))) return priv(`primitive.border.width.${m[1]}`, { issue: 'TOK-07' });
  if ((m = p.match(/^opacity-(\d+)$/))) return priv(`primitive.opacity.${m[1]}`, { issue: 'TOK-07' });
  if ((m = p.match(/^z-index-(\d+)$/))) return priv(`primitive.z-index.${m[1]}`, { issue: 'TOK-07' });
  if ((m = p.match(/^z-index-(top|bottom)$/))) return priv(`primitive.z-index.${m[1]}`, { note: 'Named, off-ramp value (99999 / -100): TOK-07 decides whether it survives.', issue: 'TOK-07' });
  if ((m = p.match(/^breakpoint-([a-z]+)$/))) return renamed(`semantic.size.breakpoint.${need(BREAKPOINT, m[1], name)}`, { note: 'Emitted as @custom-media, not as a custom property.', issue: 'TOK-11' });
  if ((m = p.match(/^font-size-(\d+)$/))) return priv(`primitive.typography.font-size.${m[1]}`, { issue: 'TOK-08' });
  if ((m = p.match(/^line-height-(\d+)$/))) return priv(`primitive.typography.line-height.${m[1]}`, { issue: 'TOK-08' });
  // Named, not value-keyed: the live Figma variables are STRING style names
  // ("SemiBold"), and a variable cannot change resolvedType in place.
  if ((m = p.match(/^font-weight-([a-z]+)$/))) {
    need(WEIGHT, m[1], name); // an unknown weight name throws
    return priv(`primitive.typography.font-weight.${m[1]}`, { issue: 'TOK-08' });
  }
  if ((m = p.match(/^font-family-([a-z]+)$/))) return priv(`primitive.typography.font-family.${m[1]}`, { issue: 'TOK-08' });
  if ((m = p.match(/^letter-spacing-(\d+)$/))) return priv(`primitive.typography.letter-spacing.${m[1]}`, { issue: 'TOK-08' });
  if ((m = p.match(/^text-decoration-([a-z]+)$/))) return priv(`primitive.typography.text-decoration.${m[1]}`, { issue: 'TOK-08' });
  if ((m = p.match(/^animation-duration-(\d+)$/))) return priv(`primitive.animation.duration.${Number(m[1]) * 100}`, { note: 'Re-keyed from x100ms to the ms value.', issue: 'TOK-08' });
  if ((m = p.match(/^animation-timing-([a-z-]+)$/))) return priv(`primitive.animation.easing.${m[1]}`, { issue: 'TOK-08' });
  if ((m = p.match(/^animation-distance-(sm|md|lg)$/))) return priv(`primitive.space.${{ sm: 8, md: 24, lg: 64 }[m[1]]}`, { note: 'Joins the space ramp; the legacy name keeps its px value.', issue: 'TOK-07' });
  if (/^box-shadow-[a-z0-9-]+$/.test(p)) {
    return removed('No reader. Elevation is semantic.effect.box-shadow.*, composed from primitive.effect.shadow.* geometry; a tier-1 composite naming a semantic colour broke the tier rule.', { use: 'semantic.effect.box-shadow.{xs,sm,@,md,lg,xl}', issue: 'TOK-11' });
  }
  if (p.startsWith('typography-preset-')) return typography(p.slice('typography-preset-'.length), name);

  throw new Error(`build-rename-map: no rule for ${name}`);
}

function oldNames() {
  return JSON.parse(fs.readFileSync(V2_NAMES, 'utf8')).names;
}

function build() {
  const names = oldNames();
  const entries = {};
  const summary = {};
  const targets = new Map();
  for (const name of names) {
    const e = rule(name);
    entries[name] = e;
    summary[e.status] = (summary[e.status] ?? 0) + 1;
    if (e.status === 'renamed') {
      // Many old names may share one new name; one old name never has two.
      if (!targets.has(e.new)) targets.set(e.new, []);
      targets.get(e.new).push(name);
      const seg = e.path.split('.');
      const forbidden = grammar.ladders.forbidden;
      const bad = seg.find((s) => forbidden.includes(s));
      if (bad) throw new Error(`build-rename-map: ${name} -> ${e.path} uses forbidden ladder member "${bad}"`);
    }
  }
  const merged = Object.fromEntries([...targets].filter(([, olds]) => olds.length > 1).sort());
  return {
    $comment: 'Generated by libs/al-web-components/styles/scripts/migrate-v3/build-rename-map.mjs from .altitude/baselines/tokens/v2-names.json. Do not hand-edit: change a rule and regenerate. --check gates drift.',
    generator: 'libs/al-web-components/styles/scripts/migrate-v3/build-rename-map.mjs',
    source: '.altitude/baselines/tokens/v2-names.json',
    summary: { total: names.length, ...summary, mergedTargets: Object.keys(merged).length },
    merged,
    entries,
  };
}

const args = new Set(process.argv.slice(2));
const next = JSON.stringify(build(), null, 2) + '\n';
if (args.has('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== next) {
    console.error('token-rename-map: .altitude/token-rename-map.json is stale. Run: node libs/al-web-components/styles/scripts/migrate-v3/build-rename-map.mjs');
    process.exit(1);
  }
  console.log(`token-rename-map: up to date (${JSON.parse(next).summary.total} names)`);
} else {
  fs.writeFileSync(OUT, next);
  console.log('token-rename-map:', JSON.stringify(JSON.parse(next).summary));
}
if (args.has('--summary')) console.log(JSON.stringify(JSON.parse(next).merged, null, 2));
