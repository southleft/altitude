/**
 * component-tokens.mjs — Tier 4: generated component hooks (TOK-20, #107).
 * .altitude/COMPONENT-TOKENS.md explains the model; this is the mechanism.
 *
 * Component SCSS is authored against semantic tokens and recipe mixins. After
 * Sass, this transform wraps each HOOKABLE declaration of an enabled component:
 *
 *   background-color: var(--al-semantic-color-background-primary);
 *   ->
 *   background-color: var(--al-component-button-primary-background, var(--al-semantic-color-background-primary));
 *
 * No stylesheet declares a component token, so an unset hook renders the
 * authored value exactly. A consumer sets one on :root, an ancestor or the
 * element; themes and brands never do.
 *
 * HOOKABLE: a declaration whose property is in VOCABULARY and whose value reads
 * a design token (--al-semantic-*, --al-recipe-*) or the component's own v2
 * hook (--al-<component>-*). Mechanism properties (display, position, …) and
 * literal values are left alone, so a hook always falls back to a token.
 *
 * THE NAME is derived from the BEM selector, never written by hand:
 *   --al-component-<component>[-<variant>…][-<part>]-<property>[-<state>…]
 *   component  the folder (components/<component>/<component>.scss)
 *   variant    each .al-c-<component>--<variant> in the selector
 *   part       the subject's .al-c-<component>__<part>, plus a pseudo-element;
 *              with `elementParts`, an element subject under the block names
 *              its element (`::slotted(h2)`, or `h2` in a rich-text rule)
 *   property   VOCABULARY[css property]
 *   state      the subject's :hover / :focus-visible / … and every .al-is-<x>
 * `overrides` (tier-04-component/components.json) renames a part or state.
 *
 * Pure: `transformCss(css, { component, overrides })` returns the new CSS and
 * the hooks it wrote. The PostCSS plugin and the manifest CLI both call it.
 */
import postcss from 'postcss';

/** CSS property -> hook property name. A property not here is never hooked. */
export const VOCABULARY = {
  'background-color': 'background',
  color: 'color',
  fill: 'fill',
  stroke: 'stroke',
  'border-color': 'border-color',
  'border-width': 'border-width',
  'border-style': 'border-style',
  'border-radius': 'border-radius',
  'outline-color': 'outline-color',
  'outline-width': 'outline-width',
  'outline-offset': 'outline-offset',
  'box-shadow': 'shadow',
  opacity: 'opacity',
  padding: 'padding',
  'padding-block': 'padding-block',
  'padding-inline': 'padding-inline',
  'padding-block-start': 'padding-block-start',
  'padding-block-end': 'padding-block-end',
  'padding-inline-start': 'padding-inline-start',
  'padding-inline-end': 'padding-inline-end',
  gap: 'gap',
  'row-gap': 'row-gap',
  'column-gap': 'column-gap',
  width: 'width',
  height: 'height',
  'min-width': 'min-width',
  'min-height': 'min-height',
  'max-width': 'max-width',
  'inline-size': 'inline-size',
  'block-size': 'block-size',
  'font-family': 'font-family',
  'font-size': 'font-size',
  'font-weight': 'font-weight',
  'line-height': 'line-height',
  'letter-spacing': 'letter-spacing',
};

/** Pseudo-class -> state. Anything inside :not() is a condition, not a state. */
export const STATES = {
  hover: 'hover',
  active: 'active',
  'focus-visible': 'focus',
  focus: 'focus',
  'focus-within': 'focus',
  disabled: 'disabled',
  checked: 'checked',
  invalid: 'invalid',
};

/**
 * The standard state attributes a recipe wearer reflects (lore log
 * 2026-12-08-rebaseline-on-mortar, phase 4) -> state. Each names the state the
 * library's class did, so a wearer moving from `.al-is-error &` to
 * `&[data-invalid]` keeps its hook names: invalid is `error`, as `al-is-error`.
 * Read on the subject only, outside :not(); `overrides.states` renames them too.
 */
export const ATTRIBUTE_STATES = {
  'data-invalid': 'error',
  'aria-invalid': 'error',
  'data-disabled': 'disabled',
  'data-readonly': 'readonly',
  'data-checked': 'checked',
  'data-indeterminate': 'indeterminate',
  'data-selected': 'selected',
  'data-highlighted': 'highlighted',
};

/** Engine-specific pseudo-elements that style the same thing share one part name. */
const VENDOR_PSEUDO = {
  '-webkit-slider-thumb': 'thumb',
  '-moz-range-thumb': 'thumb',
  '-webkit-slider-runnable-track': 'track',
  '-moz-range-track': 'track',
  '-moz-range-progress': 'progress',
};

/** Split at top-level occurrences of `sep` (outside (), [] and quotes). */
function splitTop(s, sepRe) {
  const out = [];
  let depth = 0;
  let quote = null;
  let cur = '';
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quote) {
      cur += ch;
      if (ch === quote && s[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    if (depth === 0 && sepRe.test(ch)) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

/** Remove :not(…), :is(…) arguments etc. so their classes are not read as the subject's. */
function stripFunctionalArgs(compound) {
  let out = '';
  let depth = 0;
  for (const ch of compound) {
    if (ch === '(') depth += 1;
    if (depth === 0) out += ch;
    if (ch === ')') depth -= 1;
  }
  return out;
}

/**
 * One complex selector -> { variants, part, states, pseudo } for `component`, or
 * null when its subject is not this component's BEM block (slotted content,
 * another component's class, an element selector).
 */
/** BEM block prefixes: the base library's, then the brand layer's. */
const BLOCK_PREFIXES = ['al-c-', 'sl-c-'];

export function analyseSelector(selector, component, overrides = {}) {
  const compounds = splitTop(selector, /[\s>+~]/);
  if (!compounds.length) return null;
  const subject = compounds.at(-1);
  const classesIn = (s) => [...stripFunctionalArgs(s).matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
  const all = compounds.flatMap(classesIn);
  const subjectClasses = classesIn(subject);
  // The block is the component's, in either library's namespace: the brand
  // layer writes `.sl-c-hero` for the same `al-hero` element (it registers
  // the base tag), so both name the same hooks.
  const block = BLOCK_PREFIXES.map((p) => `${p}${component}`).find((b) => all.some((c) => c === b || c.startsWith(`${b}__`) || c.startsWith(`${b}--`))) ?? `al-c-${component}`;
  const host = /^:host\b/.test(subject);
  const own = subjectClasses.filter((c) => c === block || c.startsWith(`${block}__`) || c.startsWith(`${block}--`));
  if (!host && !own.length) return elementSubject(compounds, subject, all, block, overrides);

  // A BEM element modifier (`__cell--header`) is the element's part plus a variant.
  const elementMods = subjectClasses.filter((c) => c.startsWith(`${block}__`) && c.includes('--', block.length + 2)).map((c) => c.slice(c.indexOf('--', block.length + 2) + 2));
  const variants = [...new Set([...all.filter((c) => c.startsWith(`${block}--`)).map((c) => c.slice(block.length + 2)), ...elementMods])];
  const parts = [...new Set(subjectClasses.filter((c) => c.startsWith(`${block}__`)).map((c) => c.slice(block.length + 2).split('--')[0]))];
  if (parts.length > 1) return { error: `subject names two parts (${parts.join(', ')})` };
  const rawPseudo = /::(-?[a-z-]+)/.exec(stripFunctionalArgs(subject))?.[1] ?? null;
  const pseudo = rawPseudo ? (VENDOR_PSEUDO[rawPseudo] ?? rawPseudo.replace(/^-(webkit|moz|ms)-/, '')) : null;
  let part = [parts[0], pseudo].filter(Boolean).join('-') || null;
  if (part && overrides.parts?.[part]) part = overrides.parts[part];

  const states = [];
  for (const m of stripFunctionalArgs(subject).matchAll(/(?<!:):([a-z-]+)/g)) {
    if (m[1] === 'host') continue;
    const st = STATES[m[1]];
    if (st && !states.includes(st)) states.push(st);
  }
  const attributeStates = [...stripFunctionalArgs(subject).matchAll(/\[([a-z-]+)(?:="?true"?)?\]/g)].map((m) => ATTRIBUTE_STATES[m[1]]).filter(Boolean);
  for (const c of all) {
    if (!c.startsWith('al-is-')) continue;
    let st = c.slice('al-is-'.length);
    st = overrides.states?.[st] ?? st;
    if (!states.includes(st)) states.push(st);
  }
  for (let st of attributeStates) {
    st = overrides.states?.[st] ?? st;
    if (!states.includes(st)) states.push(st);
  }
  return { variants, part, states };
}

/**
 * `elementParts` (component-tokens.json, per component): a subject that is an
 * HTML element under the block — slotted (`.al-c-text-block ::slotted(h2)`) or
 * a descendant in a rich-text rule (`.al-c-text-block--rich li`) — takes the
 * element's name as its part, so authored markup the component styles gets
 * hooks like the component's own parts. Off by default: an element subject
 * elsewhere (an icon's svg) is still not a hook.
 */
function elementSubject(compounds, subject, all, block, overrides) {
  if (!overrides.elementParts) return null;
  const ancestors = compounds.slice(0, -1).flatMap((c) => [...stripFunctionalArgs(c).matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]));
  if (!ancestors.some((c) => c === block || c.startsWith(`${block}--`))) return null;
  const slotted = /^::slotted\(([^)]*)\)/.exec(subject);
  const inner = slotted ? slotted[1] : subject;
  const el = /^([a-z][a-z0-9]*)/.exec(inner)?.[1];
  if (!el) return null;
  const rest = slotted ? `${inner}${subject.slice(slotted[0].length)}` : inner;
  const rawPseudo = /::(-?[a-z-]+)/.exec(stripFunctionalArgs(rest))?.[1] ?? null;
  let part = [el, rawPseudo].filter(Boolean).join('-');
  if (overrides.parts?.[part]) part = overrides.parts[part];
  const variants = [...new Set(all.filter((c) => c.startsWith(`${block}--`)).map((c) => c.slice(block.length + 2)))];
  const states = [];
  for (const m of stripFunctionalArgs(rest).matchAll(/(?<!:):([a-z-]+)/g)) {
    const st = STATES[m[1]];
    if (st && !states.includes(st)) states.push(st);
  }
  return { variants, part, states };
}

export const hookName = (component, a, property) =>
  `--al-component-${[component, ...a.variants, a.part, VOCABULARY[property], ...a.states].filter(Boolean).join('-')}`;

const TOKEN_READ = (component) => new RegExp(`var\\(\\s*--al-(semantic|recipe|${component})-`);

/**
 * Wrap every hookable declaration of `component`. Returns
 * { css, hooks: [{ name, property, part, variants, states, fallback, fallbackKind, selector }], findings }.
 */
export function transformCss(css, { component, overrides = {} }) {
  const root = postcss.parse(css);
  const hooks = [];
  const findings = [];
  root.walkDecls((decl) => {
    const rule = decl.parent;
    if (rule?.type !== 'rule' || !(decl.prop in VOCABULARY)) return;
    if (decl.prop.startsWith('--')) return;
    if (/var\(\s*--al-component-/.test(decl.value)) {
      findings.push({ kind: 'tier4-hook-in-source', selector: rule.selector, property: decl.prop, message: 'a component token is generated, never written in source' });
      return;
    }
    if (!TOKEN_READ(component).test(decl.value)) return;
    const selectors = splitTop(rule.selector, /,/);
    const analysed = selectors.map((s) => ({ s, a: analyseSelector(s, component, overrides) })).filter((x) => x.a);
    if (!analysed.length) return;
    const bad = analysed.find((x) => x.a.error);
    if (bad) {
      findings.push({ kind: 'ambiguous-part', selector: bad.s, property: decl.prop, message: bad.a.error });
      return;
    }
    // A selector list can name a different hook per selector (`:active,
    // :focus, :focus-visible`). One declaration takes one hook: the name most
    // of its selectors share (ties go to the first); the rest are recorded so
    // the manifest shows every context the hook covers.
    const counts = new Map();
    for (const x of analysed) {
      const n = hookName(component, x.a, decl.prop);
      counts.set(n, (counts.get(n) ?? 0) + 1);
    }
    const names = [...counts.keys()];
    const name = names.reduce((best, n) => (counts.get(n) > counts.get(best) ? n : best), names[0]);
    const chosen = analysed.find((x) => hookName(component, x.a, decl.prop) === name).a;
    const important = decl.important;
    const fallback = decl.value;
    decl.value = `var(${name}, ${fallback})`;
    decl.important = important;
    const kind = /var\(\s*--al-recipe-/.test(fallback) ? 'recipe' : /var\(\s*--al-semantic-/.test(fallback) ? 'semantic' : 'legacy';
    hooks.push({ name, property: decl.prop, part: chosen.part, variants: chosen.variants, states: chosen.states, fallback, fallbackKind: kind, selector: rule.selector, ...(names.length > 1 ? { alsoNamed: names.filter((n) => n !== name) } : {}) });
  });
  return { css: root.toString(), hooks, findings };
}

/** The component a compiled stylesheet belongs to, from its source path; null for anything else. */
export function componentOfPath(file) {
  // The base library and the brand layer (libs/sl-web-components). A brand
  // component registers the base tag (`static el = 'al-hero'`), and one design
  // system is loaded per page, so its hooks take the base names.
  const m = /[\\/](?:al|sl)-web-components[\\/]components[\\/]([a-z0-9-]+)[\\/]\1\.scss(\?.*)?$/.exec(file ?? '');
  return m ? m[1] : null;
}

/**
 * PostCSS plugin for the Vite builds: transforms the stylesheets of the
 * components `enabled` lists (tier-04-component/components.json) and leaves
 * everything else untouched. Fails the build on a finding.
 */
export function componentTokensPostcss({ config }) {
  return {
    postcssPlugin: 'altitude-component-tokens',
    Once(root, { result }) {
      const component = componentOfPath(result.opts.from);
      if (!component || (config.enabled !== '*' && !config.enabled.includes(component))) return;
      const out = transformCss(root.toString(), { component, overrides: config.components?.[component] ?? {} });
      if (out.findings.length) {
        throw new Error(`[component-tokens] ${component}: ${out.findings.map((f) => `${f.kind} at ${f.selector} (${f.property}): ${f.message}`).join('; ')}`);
      }
      root.removeAll();
      root.append(postcss.parse(out.css).nodes);
    },
  };
}
componentTokensPostcss.postcss = true;
