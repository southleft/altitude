/**
 * validate-tiers.mjs — the rules of the four-tier token architecture, as
 * checks over an in-memory token tree (TOK-02, southleft/altitude#89).
 *
 * Pure: takes `{ files, grammar }` and returns findings. No fs, no clock, so
 * the self-tests feed it fixtures and the CLI feeds it the real tree.
 *
 *   files    { '<path relative to tokens-dtcg>': <parsed JSON> }
 *   grammar  .altitude/token-grammar.json
 *
 * Every finding is { check, file, path, message }. A check that could not run
 * (nothing to look at yet) reports itself in `notRun` with the reason: a check
 * that did not run must never look like a check that passed.
 *
 * The rules and why they exist: .altitude/TOKEN-ARCHITECTURE.md.
 */
import { isTokenLeaf } from '../../lib/dtcg-token.mjs';
import { recipeSlots, recipeAxisModes } from './recipes.mjs';
import { brandParts, brandOfFile as brandFileOf } from '../../../libs/al-web-components/styles/brand-model.mjs';
import { axisOfFile, schemeOfFile } from '../../../libs/al-web-components/styles/token-layout.mjs';
import { readComposedColor, readNumber, readUnitValue } from '../../../libs/al-web-components/cli/lib/token-value.mjs';

export const CHECKS = [
  'tier-root',
  'tier-boundary',
  'ramp-completeness',
  'naming-grammar',
  'mode-parity',
  'type-consistency',
  'name-collision',
  'composed-color',
  'brand-completeness',
  'brand-rebind',
  'recipe-integrity',
  'figma-collection',
];

const REF = /\{([^{}]+)\}/g;

/** Which tier a file belongs to, from its folder. v2 and v3 folder names both resolve. */
export function tierOfFile(file) {
  const top = file.split('/')[0];
  if (top === 'tier-01-primitive') return 'primitive';
  if (top === 'tier-02-semantic') return 'semantic';
  if (top === 'tier-03-recipe') return 'recipe';
  return null;
}

/** A mode file restates paths on purpose; it is never a collision or a base definition. */
export function modeOfFile(file) {
  const axis = axisOfFile(file);
  if (axis) return { group: `axis:${axis.axis}`, mode: axis.mode };
  const scheme = schemeOfFile(file);
  if (scheme) return { group: `${file.split('/')[0]}:scheme`, mode: scheme };
  return null;
}

export function brandOfFile(file) {
  // A brand is one file, tier-01-primitive/theme/theme.<brand>.json (styles/brand-model.mjs).
  return brandFileOf(file);
}

function walk(node, path, out) {
  for (const key of Object.keys(node)) {
    if (key.startsWith('$')) continue;
    const child = node[key];
    if (child === null || typeof child !== 'object') continue;
    if (isTokenLeaf(child)) out.push({ path: [...path, key].join('.'), node: child });
    else walk(child, [...path, key], out);
  }
  return out;
}

function refsOf(value) {
  // A composed colour references its base through a property-level `$ref`
  // (DTCG 2025.10 Format §7.3), not a curly-brace alias.
  const composed = readComposedColor(value);
  // Only strings carry curly-brace aliases; a 2025.10 object value's own
  // braces are not references.
  const strings = [];
  const collect = (v) => {
    if (typeof v === 'string') strings.push(v);
    else if (v && typeof v === 'object') for (const x of Object.values(v)) collect(x);
  };
  collect(value);
  return strings.flatMap((str) => [...str.matchAll(REF)].map((m) => m[1])).concat(composed ? [composed.base] : []);
}

function isRaw(value) {
  return refsOf(value).length === 0;
}

function numeric(value) {
  const n = readNumber(value);
  if (n !== null) return n;
  const u = readUnitValue(value);
  if (!u || !['', 'px', 'rem', 'ms', 's', '%'].includes(u.unit)) return null;
  return u.unit === 's' ? u.value * 1000 : u.value;
}

/** Where a grammar ramp lives in the tree. (The v2 spellings went with the v2 roots, 2026-12-07.) */
function legacyRampPaths(ramp) {
  return [`primitive.${ramp}`];
}

export function validate({ files, grammar }) {
  const findings = [];
  const notRun = {};
  const fail = (check, file, path, message) => findings.push({ check, file, path, message });

  // ---- index -------------------------------------------------------------
  const tokens = []; // { file, tier, mode, brand, path, node }
  const roots = Object.fromEntries(Object.entries(grammar.tiers).map(([k, v]) => [v.root, k]));
  for (const [file, json] of Object.entries(files)) {
    const tier = tierOfFile(file);
    const mode = modeOfFile(file);
    const brand = brandOfFile(file);
    if (brand) {
      // A brand is one file (Mortar's theme): restated ramps and overlays side
      // by side, per-scheme overlays under semantic.color-scheme.<scheme>. A
      // token's tier is its root key; an overlay's scheme is its mode.
      const { flat, overlays } = brandParts(json);
      for (const { path, token } of flat) tokens.push({ file, tier: roots[path[0]] ?? tier, mode: null, brand, path: path.join('.'), node: token });
      for (const [scheme, list] of Object.entries(overlays)) {
        for (const { path, token } of list) tokens.push({ file: `${file}#color-scheme.${scheme}`, tier: roots[path[0]] ?? tier, mode: { group: `brand:${brand}:scheme`, mode: scheme, brand }, brand, path: path.join('.'), node: token });
      }
      continue;
    }
    for (const t of walk(json, [], [])) tokens.push({ file, tier, mode, brand, ...t });
  }
  /** The tier a PATH belongs to: by root key in v3, by where it is defined in v2. */
  const definedIn = new Map();
  for (const t of tokens) if (!definedIn.has(t.path)) definedIn.set(t.path, t);
  const tierOfPath = (path) => {
    const def = definedIn.get(path);
    if (!def) return undefined;
    const byRoot = roots[path.split('.')[0]];
    if (byRoot) return byRoot;
    // A brand's primitive overrides sit in a tier-2 folder in v2; the path's home is where the base defines it.
    const base = tokens.find((t) => t.path === path && !t.brand && !t.mode) ?? def;
    return base.tier;
  };

  // ---- tier-root ---------------------------------------------------------
  for (const [file, json] of Object.entries(files)) {
    const tier = tierOfFile(file);
    if (!tier) {
      fail('tier-root', file, '', 'file is outside every tier folder');
      continue;
    }
    const want = grammar.tiers[tier].root;
    for (const key of Object.keys(json)) {
      if (key.startsWith('$')) continue;
      // A brand folder holds its restated ramps (primitive) and its overlays (semantic).
      const ok = key === want || (brandOfFile(file) && (key === grammar.tiers.primitive.root || key === grammar.tiers.semantic.root));
      if (!ok) fail('tier-root', file, key, `root key "${key}" in a ${tier} file; expected "${want}"`);
    }
  }

  // ---- tier-boundary -----------------------------------------------------
  for (const t of tokens) {
    const home = roots[t.path.split('.')[0]] ?? t.tier;
    if (!home) continue;
    const rule = grammar.tiers[home];
    const refs = refsOf(t.node.$value);
    const composed = readComposedColor(t.node.$value) !== null;
    if (rule.rawValues === false && isRaw(t.node.$value) && !(rule.rawValueExceptions ?? []).includes(t.node.$value)) {
      fail('tier-boundary', t.file, t.path, `raw value ${JSON.stringify(t.node.$value)} in tier ${rule.tier}; alias a tier-${rule.tier - 1} token`);
    }
    if (rule.rawValues === true && refs.length && !composed) {
      fail('tier-boundary', t.file, t.path, `primitive aliases ${refs.map((r) => `{${r}}`).join(', ')}; primitives hold raw values`);
    }
    for (const ref of refs) {
      const target = tierOfPath(ref);
      if (target === undefined) {
        fail('tier-boundary', t.file, t.path, `dangling reference {${ref}}`);
        continue;
      }
      if (rule.rawValues === true) continue;
      if (rule.references.includes(target)) continue;
      const sameTierOk = target === home && (rule.sameTierReferences ?? []).some((p) => t.path.startsWith(p));
      if (sameTierOk) continue;
      // Mortar's background remap: a contrast mode re-points one neutral
      // background rung at another, and the build resolves it per colour
      // scheme (tokens-config.v5.mjs, `rebindsWithinColorScheme`).
      const isBackgroundRemap =
        axisOfFile(t.file)?.axis === 'contrast' && t.path.startsWith('semantic.color.background.') && ref.startsWith('semantic.color.background.');
      if (isBackgroundRemap) continue;
      fail('tier-boundary', t.file, t.path, `tier ${rule.tier} references {${ref}} (${target}); allowed: ${rule.references.join(', ') || 'nothing'}`);
    }
  }

  // ---- ramp-completeness -------------------------------------------------
  const baseTokens = tokens.filter((t) => !t.brand && !t.mode);
  const childrenOf = (set, prefix) => {
    const out = new Map();
    for (const t of set) {
      if (!t.path.startsWith(prefix + '.')) continue;
      const rest = t.path.slice(prefix.length + 1);
      if (!rest.includes('.')) out.set(rest, t);
    }
    return out;
  };
  const rampNames = [];
  for (const [name, spec] of Object.entries(grammar.primitive.ramps)) {
    if (!name.endsWith('.*')) {
      rampNames.push([name, spec]);
      continue;
    }
    // A wildcard ramp applies to every child group that exists.
    const stem = name.slice(0, -2);
    const groups = new Set();
    for (const cand of legacyRampPaths(stem)) {
      for (const t of baseTokens) if (t.path.startsWith(cand + '.')) groups.add(`${stem}.${t.path.slice(cand.length + 1).split('.')[0]}`);
    }
    if (!groups.size) fail('ramp-completeness', '', `primitive.${stem}`, 'no ramp found under this family');
    for (const g of groups) rampNames.push([g, spec]);
  }
  const rampOf = (set, name) => {
    for (const cand of legacyRampPaths(name)) {
      const rungs = childrenOf(set, cand);
      if (rungs.size) return { at: cand, rungs };
    }
    return null;
  };
  for (const [name, spec] of rampNames) {
    const ramp = rampOf(baseTokens, name);
    if (!ramp) {
      fail('ramp-completeness', '', `primitive.${name}`, 'ramp does not exist');
      continue;
    }
    const file = [...ramp.rungs.values()][0].file;
    const named = new Set(spec.named ?? []);
    // A value-keyed ramp may run below zero (a negative shadow spread).
    const NUM = spec.valueKeyed ? /^-?\d+$/ : /^\d+$/;
    const numericKeys = [...ramp.rungs.keys()].filter((k) => NUM.test(k)).map(Number).sort((a, b) => a - b);
    for (const k of ramp.rungs.keys()) {
      if (!NUM.test(k) && !named.has(k)) fail('ramp-completeness', file, `${ramp.at}.${k}`, 'non-numeric key in a ramp');
    }
    const missing = (spec.required ?? []).filter((r) => !numericKeys.includes(r));
    if (missing.length) fail('ramp-completeness', file, ramp.at, `missing rung(s): ${missing.join(', ')}`);
    const offGrid = spec.required && !spec.valueKeyed ? numericKeys.filter((k) => !spec.required.includes(k)) : [];
    if (offGrid.length) fail('ramp-completeness', file, ramp.at, `off-grid rung(s): ${offGrid.join(', ')}`);
    if (spec.valueKeyed) {
      let prev = -Infinity;
      for (const k of numericKeys) {
        const raw = numeric(ramp.rungs.get(String(k)).node.$value);
        if (raw === null) continue;
        const v = spec.valueScale ? Math.round((raw / spec.valueScale) * 1e6) / 1e6 : raw;
        if (v !== k) fail('ramp-completeness', file, `${ramp.at}.${k}`, `key ${k} does not equal its value ${v}`);
        if (v <= prev) fail('ramp-completeness', file, `${ramp.at}.${k}`, 'ramp is not ascending');
        prev = v;
      }
    }
  }

  // ---- brand-completeness ------------------------------------------------
  const brands = new Set(tokens.map((t) => t.brand).filter(Boolean));
  for (const brand of brands) {
    const own = tokens.filter((t) => t.brand === brand && !t.mode);
    for (const [name, spec] of rampNames) {
      if (!spec.brandOwned) continue;
      const base = rampOf(baseTokens, name);
      const mine = rampOf(own, name);
      if (!base || !mine) continue;
      const lacking = [...base.rungs.keys()].filter((k) => !mine.rungs.has(k));
      if (lacking.length) {
        fail('brand-completeness', [...mine.rungs.values()][0].file, mine.at, `brand "${brand}" restates this ramp without rung(s): ${lacking.join(', ')}; restate it whole or not at all`);
      }
    }
    // A brand's primitives are restated units only: a one-off brand primitive
    // is a value with no ramp, which is what tier 2 rebinds are for.
    const ownedUnits = rampNames.filter(([, s]) => s.brandOwned).map(([n]) => `primitive.${n}.`);
    for (const t of tokens.filter((x) => x.brand === brand && x.tier === 'primitive')) {
      if (!ownedUnits.some((u) => t.path.startsWith(u))) fail('brand-completeness', t.file, t.path, `brand "${brand}" sets a primitive outside the brand-owned units (token-grammar.json primitive.ramps[*].brandOwned)`);
    }
  }

  // ---- brand-rebind ------------------------------------------------------
  // A tier-2 brand override is a REBIND: it names a path the base already
  // defines (a semantic file, a scheme file or an axis mode), says why, and
  // changes something. Per scheme, the brand's mode files must carry the same
  // paths (mode-parity), so a rebind needed in one scheme restates the base
  // alias in the other; a path equal to the base in every scheme is inert.
  const recipeRoot = grammar.tiers.recipe.root;
  const baseValues = new Map(); // path -> Map(scheme|'' -> json)
  for (const t of tokens) {
    if (t.brand || t.tier !== 'semantic') continue;
    const scheme = t.mode?.group.endsWith(':scheme') ? t.mode.mode : '';
    if (!baseValues.has(t.path)) baseValues.set(t.path, new Map());
    baseValues.get(t.path).set(scheme, JSON.stringify(t.node.$value));
  }
  const rebinds = new Map(); // brand|path -> [{ t, scheme }]
  for (const t of tokens) {
    if (!t.brand || t.tier !== 'semantic' || roots[t.path.split('.')[0]] !== 'semantic') continue;
    if (t.path.startsWith(`${recipeRoot}.`) || t.path.startsWith('component.')) {
      fail('brand-rebind', t.file, t.path, 'a brand never sets a recipe slot or a component token');
      continue;
    }
    const base = baseValues.get(t.path);
    if (!base) {
      fail('brand-rebind', t.file, t.path, 'rebinds a path the base does not define');
      continue;
    }
    if (!t.node.$extensions?.['org.altitude.brand']?.reason) fail('brand-rebind', t.file, t.path, 'a brand rebind carries $extensions["org.altitude.brand"].reason');
    const key = `${t.brand}|${t.path}`;
    if (!rebinds.has(key)) rebinds.set(key, []);
    rebinds.get(key).push({ t, scheme: t.mode?.mode ?? '' });
  }
  for (const list of rebinds.values()) {
    const base = baseValues.get(list[0].t.path);
    const same = list.every(({ t, scheme }) => {
      const b = base.get(scheme) ?? base.get('') ?? [...base.values()][0];
      return b === JSON.stringify(t.node.$value);
    });
    if (same) fail('brand-rebind', list[0].t.file, list[0].t.path, 'inert: equals the base value in every scheme it is set; delete it');
  }

  // ---- naming-grammar ----------------------------------------------------
  const forbiddenRung = new Set(grammar.ladders.forbidden);
  const color = grammar.semantic.color;
  const semanticTokens = tokens.filter((t) => (roots[t.path.split('.')[0]] ?? t.tier) === 'semantic' && tierOfPath(t.path) !== 'primitive');
  for (const t of semanticTokens) {
    const seg = t.path.split('.');
    const bad = seg.filter((s) => forbiddenRung.has(s));
    if (bad.length) fail('naming-grammar', t.file, t.path, `ladder member "${bad.join('", "')}" is not allowed; use the ${grammar.ladders.defaultRung}-centred t-shirt ladder`);
    const ci = seg.indexOf('color');
    if (ci === -1 || seg[ci - 1] === undefined) continue;
    const [property, ...rest] = seg.slice(ci + 1);
    if (!color.properties.includes(property)) {
      fail('naming-grammar', t.file, t.path, `colour property "${property}" is not one of ${color.properties.join(', ')}`);
      continue;
    }
    if (property === 'data-viz') continue;
    for (const s of rest) {
      const why = color.forbiddenRoles[s];
      if (why) fail('naming-grammar', t.file, t.path, `role "${s}" is not allowed: ${why}`);
    }
    // v2 spelling: <role>-<emphasis> in one segment.
    if (rest.length === 1 && /-/.test(rest[0]) && rest[0] !== 'focus-ring' && !(color.variants[property] ?? []).includes(rest[0])) {
      const role = rest[0].split('-')[0];
      const why = color.forbiddenRoles[role];
      fail('naming-grammar', t.file, t.path, why ? `role "${role}" is not allowed: ${why}` : `"${rest[0]}" joins role and emphasis; write <role>.<variant>`);
      continue;
    }
    const variant = rest[rest.length - 1];
    const allowed = property === 'content' && rest[0] === 'on' ? (color.onPairing?.variants ?? ['@', 'disabled']) : color.variants[property];
    if (allowed && !allowed.includes(variant)) fail('naming-grammar', t.file, t.path, `variant "${variant}" is not one of ${allowed.join(', ')}`);
    const roleSegs = rest.slice(rest[0] === 'on' ? 1 : 0, -1);
    const roles = color.rolesByProperty?.[property] ?? color.roles;
    for (const r of roleSegs) {
      if (!roles.includes(r) && !color.forbiddenRoles[r]) fail('naming-grammar', t.file, t.path, `role "${r}" is not one of ${roles.join(', ')}`);
    }
  }

  // ---- mode-parity -------------------------------------------------------
  const groups = new Map();
  for (const t of tokens) {
    if (!t.mode) continue;
    if (!groups.has(t.mode.group)) groups.set(t.mode.group, new Map());
    const g = groups.get(t.mode.group);
    if (!g.has(t.mode.mode)) g.set(t.mode.mode, { file: t.file, paths: new Set(), types: new Map() });
    g.get(t.mode.mode).paths.add(t.path);
    g.get(t.mode.mode).types.set(t.path, t.node.$type);
  }
  for (const [group, modes] of groups) {
    const all = new Set([...modes.values()].flatMap((m) => [...m.paths]));
    for (const [mode, { file, paths }] of modes) {
      const lacking = [...all].filter((p) => !paths.has(p));
      if (lacking.length) fail('mode-parity', file, group, `mode "${mode}" lacks ${lacking.length} path(s) its siblings carry: ${lacking.slice(0, 4).join(', ')}${lacking.length > 4 ? ', …' : ''}`);
    }
    // One path is one variable in every mode (a Figma collection, a resolver
    // modifier): its $type cannot change with the mode. Mortar's validator
    // rule; it caught semantic.border.radius.indicator (number in default and
    // pill, dimension in sharp).
    for (const p of all) {
      const byType = new Map();
      for (const [mode, { file, types }] of modes) {
        if (!types.has(p)) continue;
        const ty = types.get(p) ?? '(none)';
        if (!byType.has(ty)) byType.set(ty, []);
        byType.get(ty).push({ mode, file });
      }
      if (byType.size < 2) continue;
      const [first, ...rest] = [...byType.entries()].sort((a, b) => b[1].length - a[1].length);
      for (const [ty, list] of rest) {
        for (const { mode, file } of list) fail('mode-parity', file, p, `$type "${ty}" in mode "${mode}", but "${first[0]}" in ${first[1].map((m) => m.mode).join(', ')}; one path has one $type in every mode`);
      }
    }
  }

  // ---- type-consistency --------------------------------------------------
  for (const t of tokens) {
    if (!t.node.$extensions?.['org.altitude.token']?.cssType) fail('type-consistency', t.file, t.path, 'no cssType');
    const v = t.node.$value;
    if (typeof v !== 'string') continue;
    const m = v.match(/^\{([^{}]+)\}$/);
    if (!m) continue;
    const target = definedIn.get(m[1]);
    if (target && target.node.$type !== t.node.$type) {
      fail('type-consistency', t.file, t.path, `$type "${t.node.$type}" aliases {${m[1]}} of $type "${target.node.$type}"`);
    }
  }

  // ---- name-collision ----------------------------------------------------
  // The build's name/kebab drops `@` and a key's leading minus, so `translate.-2`
  // and `translate.2` are one CSS name; write a negative key as `neg-N`.
  const cssName = (path) => path.split('.').filter((s) => s !== '@').map((s) => s.replace(/^-+/, '')).join('-');
  const seen = new Map();
  for (const t of baseTokens) {
    const name = cssName(t.path);
    const prior = seen.get(name);
    if (prior && prior.path !== t.path) fail('name-collision', t.file, t.path, `emits the same name as ${prior.path} (${prior.file}): --${grammar.prefix}-${name}`);
    else if (prior) fail('name-collision', t.file, t.path, `defined twice outside a mode file (also in ${prior.file})`);
    else seen.set(name, t);
  }

  // ---- composed-color ----------------------------------------------------
  // A composed colour is the DTCG 2025.10 form (lore decision/no-alpha-primitives,
  // amended 2026-12-07): `components` a property-level `$ref` to one colour
  // token, `alpha` a literal 0-1. The Figma-only `com.figma.expression`
  // COMPOSE_COLOR extension is retired from the source; the Figma sync derives
  // it at its boundary.
  for (const t of tokens) {
    if (t.node.$extensions?.['com.figma.expression']) {
      fail('composed-color', t.file, t.path, 'com.figma.expression is retired from the source; write the colour as a 2025.10 composed colour');
    }
    const composed = readComposedColor(t.node.$value);
    if (!composed) continue;
    if (t.node.$type !== 'color') fail('composed-color', t.file, t.path, 'a composed colour on a token that is not a colour');
    const base = definedIn.get(composed.base);
    if (!base) fail('composed-color', t.file, t.path, `base {${composed.base}} does not resolve`);
    else if (base.node.$type !== 'color') fail('composed-color', t.file, t.path, `base {${composed.base}} is not a colour`);
    if (composed.alpha < 0 || composed.alpha > 1) fail('composed-color', t.file, t.path, `alpha must be 0-1, found ${composed.alpha}`);
  }
  for (const t of tokens) {
    for (const [pattern, why] of Object.entries(grammar.primitive.forbidden)) {
      const re = new RegExp('^(primitive\\.)?' + pattern.replace(/\./g, '\\.').replace(/\*/g, '[^.]+') + '(\\.|$)');
      if (re.test(t.path) && tierOfPath(t.path) === 'primitive' && !t.brand) fail('ramp-completeness', t.file, t.path, `forbidden primitive: ${why}`);
    }
  }

  // ---- recipe-integrity --------------------------------------------------
  const recipeTokens = tokens.filter((t) => t.path.startsWith(`${grammar.tiers.recipe.root}.`));
  if (!recipeTokens.length) {
    notRun['recipe-integrity'] = 'no recipe tokens exist yet (TOK-13)';
  } else {
    for (const t of recipeTokens) {
      const v = t.node.$value;
      if (typeof v !== 'string' || !/^\{[^{}]+\}$/.test(v)) fail('recipe-integrity', t.file, t.path, 'a recipe slot is a single alias to one semantic token');
    }
    // A typography preset is its scale (recipe.typography.<role>.<size>.*) plus
    // one object per weight; together they state every required property.
    const req = grammar.recipe.recipes.typography?.requiredProperties ?? {};
    const scale = new Map();
    const weights = new Map();
    for (const t of recipeTokens) {
      const m = t.path.match(/^recipe\.typography\.([^.]+\.[^.]+)\.(?:([^.]+)\.)?([^.]+)$/);
      if (!m) continue;
      const [, preset, weight, prop] = m;
      const into = weight ? weights : scale;
      const key = weight ? `${preset}.${weight}` : preset;
      if (!into.has(key)) into.set(key, { file: t.file, props: new Set() });
      into.get(key).props.add(prop);
    }
    for (const [preset, { file, props }] of scale) {
      const lacking = (req.scale ?? []).filter((p) => !props.has(p));
      if (lacking.length) fail('recipe-integrity', file, `recipe.typography.${preset}`, `lacks ${lacking.join(', ')}`);
    }
    for (const [key, { file, props }] of weights) {
      const lacking = (req.weight ?? []).filter((p) => !props.has(p));
      if (lacking.length) fail('recipe-integrity', file, `recipe.typography.${key}`, `lacks ${lacking.join(', ')}`);
    }
    // What the mixin generator needs: a semantic fallback, a CSS property name.
    // The recipes: every recipe file but a recipe axis's non-default modes,
    // which restate the default's slots and are checked as an axis below.
    const isAxisDefault = (f, json) => json?.$extensions?.['org.altitude.axis']?.default === true;
    const recipeFiles = Object.fromEntries(Object.entries(files).filter(([f, json]) => tierOfFile(f) === 'recipe' && (!axisOfFile(f) || isAxisDefault(f, json))));
    const recipeAxisGroups = new Map();
    for (const [f, json] of Object.entries(files)) {
      const ax = tierOfFile(f) === 'recipe' ? axisOfFile(f) : null;
      if (!ax) continue;
      if (!recipeAxisGroups.has(ax.axis)) recipeAxisGroups.set(ax.axis, { modes: {}, def: null });
      const g = recipeAxisGroups.get(ax.axis);
      g.modes[ax.mode] = json;
      if (isAxisDefault(f, json)) g.def = ax.mode;
    }
    for (const [axis, g] of recipeAxisGroups) {
      if (!g.def) {
        fail('recipe-integrity', `tier-03-recipe/${axis}/`, axis, 'a recipe axis needs one mode marked $extensions["org.altitude.axis"].default');
        continue;
      }
      try {
        for (const f of recipeAxisModes(g.modes, g.def).findings) fail('recipe-integrity', `tier-03-recipe/${axis}/${f.file}`, f.path, f.message);
      } catch (err) {
        fail('recipe-integrity', `tier-03-recipe/${axis}/`, axis, err.message);
      }
    }
    for (const f of recipeSlots(recipeFiles).findings) fail('recipe-integrity', f.file, f.path, f.message);
    for (const s of recipeSlots(recipeFiles).slots) {
      for (const t of s.targets) if (!definedIn.has(t)) fail('recipe-integrity', s.file, s.path, `fallback {${t}} does not resolve`);
    }
  }

  // ---- figma-collection --------------------------------------------------
  // Every file names its Figma collection and mode (Mortar's layout), so a
  // canvas importer and the variable-sync plan read one collection per folder
  // and one mode per file. The grammar maps each place to its collection.
  const collections = grammar.figma?.collections ?? {};
  if (!Object.keys(collections).some((k) => !k.startsWith('$'))) {
    notRun['figma-collection'] = 'token-grammar.json has no figma.collections map';
  } else {
    const placeOf = (file) => {
      const tier = tierOfFile(file);
      if (brandOfFile(file) || /(?:^|\/)theme\.[a-z0-9-]+\.json$/.test(file)) return `${tier}.theme`;
      const ax = axisOfFile(file);
      if (ax) return `${tier}.axis.${ax.axis}`;
      if (schemeOfFile(file)) return `${tier}.color-scheme`;
      return tier;
    };
    const modesSeen = new Map(); // collection -> Map(modeName -> file)
    for (const [file, json] of Object.entries(files)) {
      const tier = tierOfFile(file);
      if (!tier) continue;
      const ext = json?.$extensions ?? {};
      const coll = ext['com.figma.collection'];
      const mode = ext['com.figma.modeName'];
      const place = placeOf(file);
      const want = collections[place];
      if (!want) fail('figma-collection', file, place, `no collection for "${place}" in token-grammar.json figma.collections`);
      else if (coll !== want) fail('figma-collection', file, place, `com.figma.collection is ${JSON.stringify(coll)}; this place's collection is "${want}"`);
      if (typeof mode !== 'string' || !mode) {
        fail('figma-collection', file, place, 'no com.figma.modeName');
        continue;
      }
      // A file outside a moded folder shares its collection's one mode; a mode
      // file (axis, scheme, theme) is the only file of its mode.
      const moded = place !== tier;
      if (!modesSeen.has(coll)) modesSeen.set(coll, new Map());
      const seen = modesSeen.get(coll);
      if (moded && seen.has(mode)) fail('figma-collection', file, place, `modeName "${mode}" is also ${seen.get(mode)}'s; each mode file names its own mode`);
      seen.set(mode, file);
    }
  }

  const counts = Object.fromEntries(CHECKS.map((c) => [c, 0]));
  for (const f of findings) counts[f.check] += 1;
  return { findings, counts, notRun, tokens: tokens.length, files: Object.keys(files).length };
}
