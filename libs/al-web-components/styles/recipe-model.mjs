/**
 * recipe-model.mjs — Tier 3 recipes into SCSS mixins (TOK-13, #100; reshaped to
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
export const STATE_ORDER = ['hover', 'highlighted', 'selected', 'selected-hover', 'focus', 'invalid', 'readonly', 'disabled', 'placeholder'];

/** Mortar path groups that spell a CSS property (`background.color`), never a part. */
const PROPERTY_GROUPS = new Set(['background', 'border', 'content', 'effect', 'padding', 'margin', 'shadow', 'multiline']);

const mixinOf = (unitSegs) => `al-recipe-${unitSegs.filter((s, i) => !(i === 0 && s === 'recipe') && s !== '@').join('-')}`;

/**
 * Every slot: { path, file, property, targets, formerly, negate, selector, unit, mixin, state }.
 * `units`: { mixin, path, extends } in document order.
 */
export function recipeSlots(files) {
  const slots = [];
  const units = new Map();
  const findings = [];
  const walk = (node, segs, file, unitSegs, state) => {
    const ext = node.$extensions?.[EXT];
    if (ext?.extends && !state) units.set(mixinOf(segs), { mixin: mixinOf(segs), path: segs.join('.'), extends: mixinOf(ext.extends.split('.')) });
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$') || !child || typeof child !== 'object') continue;
      const at = [...segs, key];
      if (key === 'state' && !isTokenLeaf(child)) {
        for (const [name, group] of Object.entries(child)) {
          if (!name.startsWith('$') && group && typeof group === 'object') walk(group, [...at, name], file, unitSegs, name);
        }
        continue;
      }
      if (!isTokenLeaf(child)) {
        // Every group is a step toward a unit (a part of the recipe) unless it
        // names a CSS property group in Mortar's paths (`border.radius`).
        const isPart = !state && !PROPERTY_GROUPS.has(key);
        walk(child, at, file, isPart ? at : unitSegs, state);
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
      const property = e.property ?? key;
      if (!/^-?[a-z][a-z-]*$/.test(property)) findings.push({ file, path, message: `"${property}" is not a CSS property name` });
      const mixin = mixinOf(unitSegs);
      if (!units.has(mixin)) units.set(mixin, { mixin, path: unitSegs.join('.'), extends: null });
      slots.push({ path, file, property, targets, formerly: e.formerly ?? null, negate: e.negate === true, selector: null, mixin, state: e.state ?? state ?? null });
    }
  };
  for (const [file, json] of Object.entries(files)) {
    if (json?.recipe) walk({ recipe: json.recipe }, [], file, ['recipe'], null);
  }
  return { slots, units: [...units.values()], findings };
}

function value({ path, targets, formerly, negate }) {
  const chain = [cssVar(path), ...(formerly ? [formerly] : []), ...targets.map(cssVar)].reduceRight((inner, name) => (inner ? `var(${name}, ${inner})` : `var(${name})`), '');
  return negate ? `calc(-1 * ${chain})` : chain;
}

/** The generated `_recipes.scss` text. */
export function renderRecipeMixins(files) {
  const { slots, units, findings } = recipeSlots(files);
  const byMixin = new Map(units.map((u) => [u.mixin, []]));
  for (const s of slots) byMixin.get(s.mixin).push(s);
  const seen = new Map();
  for (const s of slots) {
    const key = `${s.mixin}|${s.state ?? s.selector ?? ''}|${s.property}`;
    if (seen.has(key)) findings.push({ file: s.file, path: s.path, message: `${s.mixin} sets ${s.property} twice (also ${seen.get(key)})` });
    seen.set(key, s.path);
  }
  for (const s of slots) if (s.state && !STATE_ORDER.includes(s.state)) findings.push({ file: s.file, path: s.path, message: `state "${s.state}" has no place in STATE_ORDER` });
  for (const u of units) if (u.extends && !byMixin.has(u.extends)) findings.push({ file: '', path: u.path, message: `extends ${u.extends}, which is no recipe unit` });
  const out = [
    '// GENERATED by scripts/tokens/gen-recipe-mixins.mjs from',
    '// styles/tokens-dtcg/tier-03-recipe/*.json. Do not edit: change the recipe',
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
    out.push('', `@mixin ${u.mixin}($hooks: (), $states: ()) {`);
    if (u.extends) out.push(`  @include ${u.extends}($hooks, $states);`);
    for (const s of base) out.push(`  ${s.property}: -al-recipe-hook($hooks, ${s.property}, ${value(s)});`);
    const stateBlocks = nested.filter((b) => b.state).sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state));
    if (stateBlocks.length) {
      out.push(`  @each $state in -al-recipe-order($states, (${stateBlocks.map((b) => b.state).join(', ')})) {`);
      out.push('    $selector: -al-recipe-state($states, $state);');
      stateBlocks.forEach((b, i) => {
        out.push(`    ${i ? '} @else if' : '@if'} $selector and $state == ${b.state} {`, '      #{$selector} {');
        for (const s of b.slots) out.push(`        ${s.property}: ${value(s)};`);
        out.push('      }');
      });
      out.push('    }', '  }');
    }
    out.push('}');
  }
  return { text: out.join('\n') + '\n', slots, units, findings };
}
