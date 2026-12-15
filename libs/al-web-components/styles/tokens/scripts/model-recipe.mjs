/**
 * model-recipe.mjs — Tier 3 recipes into SCSS mixins (TOK-13, #100; reshaped to
 * Mortar's model 2026-12-08, lore decision/tokens-mirror-mortar).
 * .altitude/RECIPES.md explains the model; this file is the mechanism.
 *
 * A recipe is `tier-03-recipe/<file>.json`, root `recipe`, in Mortar's paths
 * (`recipe.form.control.@.border.color`). Each leaf is a SLOT:
 *
 *   recipe.<unit…>[.state.<state>].<slot…>
 *     $value       a single alias to a semantic token
 *     $extensions["org.altitude.recipe"]
 *       property   the CSS property the mixin sets
 *       fallback   a second semantic alias, read when the first has no value
 *                  in that context (the shape / motion axis role tokens have
 *                  no :root value)
 *       negate     true: the mixin sets calc(-1 * …), for an inset
 *       formerly   the slot's CSS name before Mortar's paths; still read,
 *                  after the new name, until v4
 *       state      the state a slot outside `state.*` belongs to (Mortar's
 *                  `content.placeholder` is the `placeholder` state)
 *       property   false: a PART, read only by another slot's template or the
 *                  derived gradient, never declared on its own
 *       template   the value as CSS around the chain: `{}` is this slot's
 *                  chain, `{recipe.x.y}` another slot's (`blur({})`,
 *                  `{}, {recipe.surface.effect.box-shadow-inset}`)
 *
 * A unit holding `background.gradient.*` parts gets a DERIVED
 * `background-image` (`gradientImage()`): a gradient function name cannot be
 * substituted through var(), so the function comes from the `type` part's
 * target (`semantic.effect.gradient.type.<linear|radial>`), and the image is
 * itself a slot (`--al-recipe-<unit>-background-image`) a mode can restate.
 *
 * A RECIPE AXIS is a folder of mode files, `tier-03-recipe/<axis>/<axis>.<mode>.json`
 * (Mortar's appearance). The default mode is the recipe (the mixin's fallbacks);
 * every other mode is declared by the build on `[data-al-<axis>='<mode>']`
 * (`recipeAxisModes()`), the one place slots ARE declared: see lore
 * decision/recipe-axis-modes-declare-slots.
 *
 * SLOTS ARE NEVER DECLARED. The mixin reads
 *   <property>: var(--al-recipe-<slot>[, var(<formerly>)], var(--al-semantic-<target>…));
 * so the default resolves at the element wearing the recipe, and a page that
 * assigns a slot restyles every wearer.
 *
 * ONE MIXIN PER UNIT, as Mortar has one utility class per recipe: a unit is
 * the group that holds slots, named from its path with `recipe` and `@`
 * dropped (`recipe.form.control.@` -> `al-recipe-form-control`). Its states
 * (`state.<name>`) nest inside it, each under a selector:
 *
 *   @include al-recipe-form-control($hooks, $states);
 *
 * A wearer reflects the standard state attributes (`data-invalid`,
 * `data-disabled`, `data-checked`, `data-indeterminate`, `data-selected`,
 * `data-highlighted`, `data-readonly`; Mortar's and Base UI's) on the element
 * it styles, so most includes take no `$states` at all: every state gets its
 * STATE_SELECTORS selector, in STATE_ORDER.
 *
 * `$states` is for what an attribute cannot say: a wearer's own pseudo-class
 * guard (`hover: '&:hover:not(:focus-within)'`) or `null` to leave a state
 * out (`true` is the standard selector). It never orders: every wearer gets
 * STATE_ORDER, so precedence is one rule, not a per-component call. `$hooks` (property -> a
 * component's own hook name) puts that hook in front of a base declaration.
 *
 * A group whose `$extensions["org.altitude.recipe"].extends` names another
 * unit wears it first (Mortar's -checkbox / -radio carry the selection recipe).
 *
 * Pure: takes `{ files }` (path -> parsed JSON), returns text and findings.
 */
// A DTCG leaf: an object carrying `$value` (scripts/lib/dtcg-token.mjs says the
// same; restated here so the MCP, which ships without scripts/, can import this).
const isTokenLeaf = (node) => node !== null && typeof node === 'object' && !Array.isArray(node) && '$value' in node;

export const EXT = 'org.altitude.recipe';
const ALIAS = /^\{([^{}]+)\}$/;

export const cssVar = (path) => `--al-${path.split('.').filter((s) => s !== '@').join('-')}`;

/** The selector a state gets when the wearer names none: standard attributes and pseudo-classes. */
export const STATE_SELECTORS = {
  // Not while pressed, disabled, read-only or selected (a selected item has its
  // own hover, `selected-hover`).
  hover: '&:hover:not(:active, :disabled, [data-disabled], [data-readonly], [readonly], [data-selected])',
  highlighted: '&[data-highlighted]',
  // The state's own attribute first: a Tier 4 hook takes the first arm's name on a tie.
  selected: '&[data-selected], &[data-checked], &[data-indeterminate]',
  'selected-hover': '&[data-selected]:hover:not(:active, [data-disabled])',
  readonly: '&[data-readonly], &[readonly]',
  invalid: '&[data-invalid], &[aria-invalid="true"]',
  disabled: '&:disabled, &[data-disabled]',
  focus: '&:focus-within',
  placeholder: '&::placeholder',
  // Mortar's motion triggers: pointer and keyboard both (a lift bound to
  // :hover alone gives keyboard users nothing), the press, and Base UI's
  // mount / unmount frames.
  interactive: '&:hover:not(:disabled, [data-disabled]), &:focus-visible:not(:disabled, [data-disabled])',
  pressed: '&:active:not(:disabled, [data-disabled])',
  starting: '&[data-starting-style]',
  ending: '&[data-ending-style]',
};

/**
 * The order states are written in, for every recipe and every wearer (owner
 * decision 2026-12-09): a later state wins at equal specificity, so this is the
 * precedence. rest < hover < focus < invalid < readonly < disabled: disabled
 * beats everything, an invalid field keeps its danger edge while focused or
 * hovered (the focus ring is the separate focus recipe, so it still shows).
 * Highlighted and selected sit between hover and focus (an item list never
 * has focus-within); the placeholder is a pseudo-element, so last. A state a
 * recipe has that is not listed here is a finding, never silently placed.
 */
export const STATE_ORDER = ['hover', 'interactive', 'pressed', 'highlighted', 'selected', 'selected-hover', 'focus', 'invalid', 'readonly', 'disabled', 'placeholder', 'starting', 'ending'];

/** Mortar path groups that spell a CSS property (`background.color`), never a part. */
const PROPERTY_GROUPS = new Set(['background', 'border', 'content', 'effect', 'padding', 'margin', 'shadow', 'multiline', 'transform']);

/**
 * TYPE PRESETS. A typography unit `recipe.typography.<role>.<size>` holds the
 * scale (family, size, line-height) and each `.<weight>` beneath it a weight
 * and tracking. Their mixins are the whole preset, so a wearer includes one:
 *
 *   al-recipe-typography-<role>-<size>           reset, scale, default weight
 *   al-recipe-typography-<role>-<size>-<weight>  that, then the weight
 *
 * The default weight is `regular`, or the size's first weight (the kicker's
 * semibold). The reset is what the v2 `font` shorthand cleared besides the
 * recipe properties, so a preset still clears an inherited italic. Each preset
 * on the `stepDown` ladder above its first rung takes the rung below's scale
 * under the md breakpoint, swapping only the scale, so a weight keeps its
 * weight and tracking there.
 */
export const TYPE_PRESET = {
  unit: /^recipe\.typography\.([a-z]+)\.([a-z0-9]+)$/,
  reset: { 'font-style': 'normal', 'font-variant': 'normal', 'font-stretch': 'normal' },
  defaultWeight: 'regular',
  stepDown: ['body.lg', 'heading.sm', 'heading.md', 'heading.lg', 'display.sm', 'display.md', 'display.lg'],
  breakpoint: '$al-breakpoint-md',
  declarations: { 'kicker.xs': { 'text-transform': 'uppercase' }, 'kicker.sm': { 'text-transform': 'uppercase' } },
};

const mixinOf = (unitSegs) => `al-recipe-${unitSegs.filter((s, i) => !(i === 0 && s === 'recipe') && s !== '@').join('-')}`;

/**
 * Every slot: { path, file, property, targets, formerly, negate, selector, unit, mixin, state }.
 * `units`: { mixin, path, extends } in document order.
 */
export function recipeSlots(files) {
  const slots = [];
  const units = new Map();
  const findings = [];
  const walk = (node, segs, file, unitSegs, state, inProperty = false) => {
    const ext = node.$extensions?.[EXT];
    if (ext?.extends && !state) units.set(mixinOf(segs), { mixin: mixinOf(segs), path: segs.join('.'), extends: mixinOf(ext.extends.split('.')) });
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$') || !child || typeof child !== 'object') continue;
      const at = [...segs, key];
      if (key === 'state' && !isTokenLeaf(child)) {
        for (const [name, group] of Object.entries(child)) {
          if (!name.startsWith('$') && group && typeof group === 'object') walk(group, [...at, name], file, unitSegs, name, inProperty);
        }
        continue;
      }
      if (!isTokenLeaf(child)) {
        // Every group is a step toward a unit (a part of the recipe) unless it
        // names a CSS property group in Mortar's paths (`border.radius`).
        // Inside a property group every group is still that property's
        // (`background.gradient.start`), never a part.
        const isPart = !state && !inProperty && !PROPERTY_GROUPS.has(key);
        walk(child, at, file, isPart ? at : unitSegs, state, inProperty || PROPERTY_GROUPS.has(key));
        continue;
      }
      const path = at.join('.');
      const e = child.$extensions?.[EXT] ?? {};
      const targets = [];
      for (const v of [child.$value, e.fallback]) {
        if (v === undefined) continue;
        const m = typeof v === 'string' ? v.match(ALIAS) : null;
        if (!m) findings.push({ file, path, message: `${v === child.$value ? '$value' : 'fallback'} must be a single alias, found ${JSON.stringify(v)}` });
        else if (!m[1].startsWith('semantic.')) findings.push({ file, path, message: `slot aliases {${m[1]}}; a slot aliases a semantic token` });
        else targets.push(m[1]);
      }
      const property = e.property === false ? null : e.property ?? key;
      if (property !== null && !/^-?[a-z][a-z-]*$/.test(property)) findings.push({ file, path, message: `"${property}" is not a CSS property name` });
      if (e.template !== undefined && (typeof e.template !== 'string' || !e.template.includes('{}'))) findings.push({ file, path, message: 'template must be a string holding `{}` (this slot\'s chain)' });
      const mixin = mixinOf(unitSegs);
      if (!units.has(mixin)) units.set(mixin, { mixin, path: unitSegs.join('.'), extends: null });
      slots.push({ path, file, property, targets, formerly: e.formerly ?? null, negate: e.negate === true, template: e.template ?? null, selector: null, mixin, state: e.state ?? state ?? null });
    }
  };
  for (const [file, json] of Object.entries(files)) {
    if (json?.recipe) walk({ recipe: json.recipe }, [], file, ['recipe'], null);
  }
  return { slots, units: [...units.values()], findings };
}

const chainOf = (names) => names.reduceRight((inner, name) => (inner ? `var(${name}, ${inner})` : `var(${name})`), '');

/** One slot's read: its own name, its former name, then its semantic target(s). */
function chain({ path, targets, formerly, negate }) {
  const c = chainOf([cssVar(path), ...(formerly ? [formerly] : []), ...targets.map(cssVar)]);
  return negate ? `calc(-1 * ${c})` : c;
}

/** A slot's CSS value: its chain, inside its template (`{recipe.x}` reads another slot). */
function value(s, byPath, read = chain) {
  if (!s.template) return read(s);
  return s.template.replace(/\{([^{}]*)\}/g, (_, ref) => {
    if (!ref) return read(s);
    const other = byPath.get(ref);
    if (!other) throw new Error(`recipe ${s.path}: template names {${ref}}, which is no slot`);
    return read(other);
  });
}

const GRADIENT = /\.background\.gradient\.([a-z-]+)$/;
/**
 * The derived `background-image` of a unit with `background.gradient.*` parts,
 * or null. `read(slot)` is how a part is read (its chain in a mixin; its
 * declared slot in an axis mode rule).
 */
export function gradientImage(unitSlots, read = chain) {
  const part = Object.fromEntries(unitSlots.filter((s) => GRADIENT.test(s.path)).map((s) => [GRADIENT.exec(s.path)[1], s]));
  if (!part.type) return null;
  const type = part.type.targets[0]?.split('.').at(-1);
  const r = (k) => {
    if (!part[k]) throw new Error(`recipe ${part.type.path}: a ${type} gradient needs background.gradient.${k}`);
    return read(part[k]);
  };
  if (type === 'linear') return `linear-gradient(${r('angle')}, ${r('start')}, ${r('stop')})`;
  if (type === 'radial') return `radial-gradient(${r('shape')} ${r('extent')} at ${r('position-x')} ${r('position-y')}, ${r('start')}, ${r('stop')})`;
  throw new Error(`recipe ${part.type.path}: gradient type "${type}" is neither linear nor radial`);
}
/** The CSS name of a unit's derived background image slot. */
export const imageSlotOf = (unitPath) => cssVar(`${unitPath}.background.image`);

/** The generated `_recipes.scss` text. */
export function renderRecipeMixins(files) {
  const { slots, units, findings } = recipeSlots(files);
  const byMixin = new Map(units.map((u) => [u.mixin, []]));
  for (const s of slots) byMixin.get(s.mixin).push(s);
  const seen = new Map();
  for (const s of slots.filter((x) => x.property)) {
    const key = `${s.mixin}|${s.state ?? s.selector ?? ''}|${s.property}`;
    if (seen.has(key)) findings.push({ file: s.file, path: s.path, message: `${s.mixin} sets ${s.property} twice (also ${seen.get(key)})` });
    seen.set(key, s.path);
  }
  for (const s of slots) if (s.state && !STATE_ORDER.includes(s.state)) findings.push({ file: s.file, path: s.path, message: `state "${s.state}" has no place in STATE_ORDER` });
  for (const u of units) if (u.extends && !byMixin.has(u.extends)) findings.push({ file: '', path: u.path, message: `extends ${u.extends}, which is no recipe unit` });
  const out = [
    '// GENERATED by libs/al-web-components/styles/scripts/gen-recipe-mixins.mjs from',
    '// styles/tokens/tier-03-recipe/*.json. Do not edit: change the recipe',
    '// and run `pnpm tokens:recipes`. The model: .altitude/RECIPES.md.',
    '//',
    '// One mixin per recipe unit, as Mortar has one utility per recipe. Each',
    '// declaration reads its slot, falling back to the semantic token the recipe',
    '// assigns, so the default re-resolves inside a nested scheme or axis and a',
    '// page can assign any slot to restyle every wearer.',
    '//',
    '//   @include al-recipe-form-control($hooks, $states);',
    '//',
    '// The wearer reflects the standard state attributes (data-invalid,',
    '// data-disabled, data-checked, …) on the element it styles, so a state',
    '// takes its standard selector ($-al-recipe-states). `$states` is only for',
    '// what an attribute cannot say: a pseudo-class guard of the wearer\'s own,',
    '// `null` to leave a state out (`true`: the standard selector). It never',
    '// orders. `$hooks` puts a component\'s own v2 hook in',
    '// front of a base declaration: (background-color: --al-input-background).',
    '',
    "@use 'sass:list';",
    "@use 'sass:map';",
    // The type presets' step-down reads the breakpoint (TYPE_PRESET).
    ...(units.some((u) => TYPE_PRESET.stepDown.slice(1).some((k) => u.path === `recipe.typography.${k}`)) ? ["@use '../variables' as *;"] : []),
    '',
    '$-al-recipe-states: (',
    ...Object.entries(STATE_SELECTORS).map(([k, v]) => `  ${k}: '${v}',`),
    ');',
    '',
    '@function -al-recipe-hook($hooks, $property, $value) {',
    '  @if map.has-key($hooks, $property) {',
    '    @return var(#{map.get($hooks, $property)}, #{$value});',
    '  }',
    '  @return $value;',
    '}',
    '',
    '// The order states are written in is the recipe model\'s STATE_ORDER, the same',
    '// for every wearer (a later state wins at equal specificity). `$states` never',
    '// reorders: it only gives a state a selector of the wearer\'s own, or `null`.',
    '@function -al-recipe-order($states, $defaults) {',
    '  @return $defaults;',
    '}',
    '',
    '@function -al-recipe-state($states, $state) {',
    '  @if map.has-key($states, $state) and map.get($states, $state) != true {',
    '    @return map.get($states, $state);',
    '  }',
    '  @return map.get($-al-recipe-states, $state);',
    '}',
  ];
  for (const u of units) {
    const list = byMixin.get(u.mixin);
    const base = list.filter((s) => !s.state && !s.selector);
    const nested = [];
    for (const s of list.filter((s) => s.state || s.selector)) {
      const key = s.state ? `state:${s.state}` : `selector:${s.selector}`;
      let block = nested.find((b) => b.key === key);
      if (!block) nested.push((block = { key, state: s.state, selector: s.selector, slots: [] }));
      block.slots.push(s);
    }
    const preset = TYPE_PRESET.unit.exec(u.path);
    const presetOf = !preset && units.find((p) => TYPE_PRESET.unit.test(p.path) && u.path.startsWith(`${p.path}.`));
    // A type preset takes `$responsive: false` to keep its scale at every width,
    // and `$font: <v2 hook>` to set the scale as one `font` shorthand that hook
    // can replace (text-block's `--al-text-block-font`).
    out.push('', `@mixin ${u.mixin}($hooks: (), $states: ()${preset ? ', $responsive: true, $font: null' : presetOf ? ', $responsive: true' : ''}) {`);
    if (u.extends) out.push(`  @include ${u.extends}($hooks, $states);`);
    const byPath = new Map(list.map((s) => [s.path, s]));
    const hooked = (s) => `  ${s.property}: -al-recipe-hook($hooks, ${s.property}, ${s.template ? `(${value(s, byPath)})` : value(s, byPath)});`;
    const weightOf = units.find((w) => w.path.startsWith(`${u.path}.`) && w.path.endsWith(`.${TYPE_PRESET.defaultWeight}`))
      ?? units.find((w) => w.path.startsWith(`${u.path}.`));
    // A weight wears its whole preset first (TYPE_PRESET).
    if (presetOf) out.push(`  @include ${presetOf.mixin}($hooks, $states, $responsive);`);
    const weightSlots = preset && weightOf ? byMixin.get(weightOf.mixin).filter((x) => x.property) : [];
    let shorthandOpen = false;
    if (preset) {
      // The shorthand resets style, variant and stretch itself.
      const at = (list, property) => list.find((x) => x.property === property);
      const shorthand = [at(weightSlots, 'font-weight'), at(base, 'font-size'), at(base, 'line-height'), at(base, 'font-family')];
      if (shorthand.every(Boolean)) {
        const [w, size, lh, family] = shorthand.map((x) => chain(x));
        out.push('  @if $font {', `    font: var(#{$font}, ${w} ${size}/${lh} ${family});`, '  } @else {');
        shorthandOpen = out.length;
      }
      for (const [p, v] of Object.entries(TYPE_PRESET.reset)) out.push(`  ${p}: ${v};`);
    }
    // A templated value may hold a top-level comma (two shadows): parenthesised,
    // it is one Sass argument and prints unchanged.
    for (const s of base) if (s.property) out.push(hooked(s));
    if (preset) {
      const key = `${preset[1]}.${preset[2]}`;
      for (const s of weightSlots) if (s.property === 'font-weight') out.push(hooked(s));
      if (shorthandOpen) {
        for (let i = shorthandOpen; i < out.length; i++) out[i] = `  ${out[i]}`;
        out.push('  }');
      }
      for (const s of weightSlots) if (s.property !== 'font-weight') out.push(hooked(s));
      for (const [p, v] of Object.entries(TYPE_PRESET.declarations[key] ?? {})) out.push(`  ${p}: ${v};`);
      const rung = TYPE_PRESET.stepDown.indexOf(key);
      if (rung > 0) {
        const below = units.find((b) => b.path === `recipe.typography.${TYPE_PRESET.stepDown[rung - 1]}`);
        if (!below) findings.push({ file: '', path: u.path, message: `steps down to ${TYPE_PRESET.stepDown[rung - 1]}, which is no typography unit` });
        else {
          out.push('  @if $responsive {', `    @media all and (max-width: ${TYPE_PRESET.breakpoint}) {`);
          for (const s of byMixin.get(below.mixin)) if (s.property && !s.state && !s.selector) out.push(`      ${s.property}: ${value(s, byPath)};`);
          out.push('    }', '  }');
        }
      }
    }
    const image = gradientImage(base);
    if (image) out.push(`  background-image: -al-recipe-hook($hooks, background-image, var(${imageSlotOf(u.path)}, ${image}));`);
    const stateBlocks = nested.filter((b) => b.state).sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state));
    if (stateBlocks.length) {
      out.push(`  @each $state in -al-recipe-order($states, (${stateBlocks.map((b) => b.state).join(', ')})) {`);
      out.push('    $selector: -al-recipe-state($states, $state);');
      stateBlocks.forEach((b, i) => {
        out.push(`    ${i ? '} @else if' : '@if'} $selector and $state == ${b.state} {`, '      #{$selector} {');
        for (const s of b.slots) if (s.property) out.push(`        ${s.property}: ${value(s, byPath)};`);
        out.push('      }');
      });
      out.push('    }', '  }');
    }
    out.push('}');
    // A TYPE PRESET's values for a component's type hooks: `-hooks($prefix)`
    // sets <prefix>-font-family … -letter-spacing to the chains this preset
    // wears, so a consumer switches an element's type role through the
    // generated hooks (`--al-component-text-block-h2`) without copying them.
    const typeSet = preset ? [...base, ...weightSlots] : presetOf ? [...byMixin.get(presetOf.mixin).filter((x) => !x.state && !x.selector), ...base] : null;
    if (typeSet) {
      const pick = (property) => typeSet.filter((x) => x.property === property).at(-1);
      const props = ['font-family', 'font-size', 'line-height', 'font-weight', 'letter-spacing'].map((pr) => [pr, pick(pr)]).filter(([, x]) => x);
      out.push('', `@mixin ${u.mixin}-hooks($prefix) {`);
      for (const [pr, x] of props) out.push(`  #{$prefix}-${pr}: ${value(x, byPath)};`);
      out.push('}');
    }
  }
  return { text: out.join('\n') + '\n', slots, units, findings };
}

/**
 * A recipe axis's non-default modes as slot declarations, for the build to
 * write on `[data-al-<axis>='<mode>']`. `modes` is { mode: parsed JSON } and
 * `defaultMode` names the one that is the recipe itself.
 *
 * Each slot is declared as its semantic target(s), never reading itself (a
 * declaration cannot), and a part a template or the gradient reads is declared
 * too, so the composed values read the mode's own parts. The default mode is
 * declared as `initial` everywhere, so `data-al-<axis>="default"` resets a
 * region to the recipe's own fallbacks. Returns { mode: { '--name': value } }
 * and the findings (a mode whose paths differ from the default's).
 */
export function recipeAxisModes(modes, defaultMode) {
  const findings = [];
  const parsed = Object.fromEntries(Object.entries(modes).map(([mode, json]) => [mode, recipeSlots({ [`${mode}`]: json })]));
  const base = parsed[defaultMode];
  if (!base) throw new Error(`recipe axis: no default mode "${defaultMode}"`);
  const declare = (s) => chainOf([...(s.formerly ? [s.formerly] : []), ...s.targets.map(cssVar)]);
  const out = {};
  for (const [mode, { slots, findings: f }] of Object.entries(parsed)) {
    findings.push(...f.map((x) => ({ ...x, file: `${mode}: ${x.file}` })));
    const paths = new Set(slots.map((s) => s.path));
    const want = new Set(base.slots.map((s) => s.path));
    for (const p of want) if (!paths.has(p)) findings.push({ file: mode, path: p, message: `mode "${mode}" lacks a slot the default mode has` });
    for (const p of paths) if (!want.has(p)) findings.push({ file: mode, path: p, message: `mode "${mode}" has a slot the default mode lacks` });
    const decls = {};
    const units = new Map();
    for (const s of slots) {
      if (!units.has(s.mixin)) units.set(s.mixin, []);
      units.get(s.mixin).push(s);
    }
    for (const list of units.values()) {
      const unitPath = list[0].path.split('.').slice(0, -1).join('.');
      for (const s of list) decls[cssVar(s.path)] = mode === defaultMode ? 'initial' : declare(s);
      // The derived image reads this element's declared parts.
      const image = gradientImage(list, (part) => `var(${cssVar(part.path)})`);
      if (image) {
        const unit = base.units.find((u) => u.mixin === list[0].mixin);
        decls[imageSlotOf(unit?.path ?? unitPath)] = mode === defaultMode ? 'initial' : image;
      }
    }
    out[mode] = decls;
  }
  return { modes: out, findings };
}
