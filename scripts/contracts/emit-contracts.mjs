#!/usr/bin/env node
/**
 * emit-contracts.mjs — build a per-component, per-project CONTRACT: the
 * canvas-expressible API surface (props, events, slots, states, anatomy,
 * token bindings, a11y facts, code/Figma bindings) captured from what the
 * repo's own pipeline already produces.
 *
 * Sources (never a second source of truth — this is a READER, like
 * libs/altitude-mcp/src/lib/parity.mjs):
 *   - CEM (custom-elements.json, base or brand)      -> props/events/slots
 *   - the project's parity manifest                  -> Figma bindings, scope
 *   - scripts/figma-atoms/token-map.mjs               -> code token -> Figma variable
 *   - scripts/figma-atoms/measure-components.mjs output (spec-light.json)
 *                                                      -> anatomy (BEST-EFFORT —
 *     see .altitude/contracts/README.md "Anatomy availability is best-effort";
 *     never fabricated, `anatomy: null` + `anatomySource: "unavailable"` when
 *     no measured output exists on disk)
 *
 * Scope: every PARITY-TRACKED component for the active project — i.e. every
 * key in that project's parity manifest whose entry is not `excluded: true`.
 * An excluded/untracked tag is skipped with a logged line, never silently.
 *
 * Determinism: stable key order, 2-space indent, trailing newline, no
 * timestamps. Same inputs -> byte-identical output, every run.
 *
 * SOURCE OF TRUTH (T10, spec 2026-08-25-contract-backed-figma-parity-and-
 * generation): as of the adoption pass, contracts under .altitude/contracts/
 * are EDITABLE, hand-curated source, not a derived artifact this script keeps
 * overwriting — see .altitude/contracts/README.md "Contracts are editable
 * source". This script is now a one-time SEED (bootstrap a contract for a
 * component that has none yet) plus a DRIFT CHECK (does the on-disk contract
 * still match what the repo's own sources would derive). It never silently
 * regenerates an existing hand-edited file.
 *
 * Usage — pick exactly one mode:
 *   node scripts/contracts/emit-contracts.mjs --seed                  # bootstrap NEW components only; refuses to overwrite an existing contract file
 *   node scripts/contracts/emit-contracts.mjs --seed --component al-button  # bootstrap ONE tag only (must already be parity-tracked)
 *   node scripts/contracts/emit-contracts.mjs --seed --force          # ...unless --force (re-seed on purpose, discards hand edits)
 *   node scripts/contracts/emit-contracts.mjs --check-drift           # re-derive every tracked component in memory, diff vs. on-disk (status/version excluded); exit 1 on any drift
 *   node scripts/contracts/emit-contracts.mjs --check                 # ajv-validate the on-disk contracts against contract.schema.json, read-only — refuses an illegal contract file BY NAME (path + failing rule)
 *   node scripts/contracts/emit-contracts.mjs --check-determinism     # T15 CI gate: re-derive every tracked contract TWICE in memory, byte-compare the two serializations; exit 1 + names any component whose two derivations differ
 *   node scripts/contracts/emit-contracts.mjs                         # no mode flag: prints this usage note, does nothing, exit 1
 *   ... any of the above + --project southleft / DS_PROJECT
 *   pnpm run contracts:seed / contracts:seed:sl / contracts:check / contracts:validate / contracts:check-determinism
 *   pnpm run gate:contracts   # the CI gate — five legs, both projects (see package.json //gate:contracts)
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { resolveProject, figmaNodeUrlFor } from '../../libs/altitude-mcp/src/lib/ds-project.mjs';
import { readManifest, resolveComponentRoster, unionValues } from '../../libs/altitude-mcp/src/lib/parity.mjs';
import { normKey } from '../../libs/altitude-mcp/src/lib/contract-diff.mjs';
import { CSS_TO_TOKEN } from '../figma-atoms/token-map.mjs';
import { PLAN } from '../figma-atoms/plan.mjs';
import { ARRANGEMENT_PRIMITIVES } from './figma/conventions.mjs';
import { argOf } from '../lib/argv.mjs';
import { recipeSlots, cssVar } from '../../libs/al-web-components/styles/tokens/scripts/model-recipe.mjs';
import { recipeFiles } from '../../libs/al-web-components/styles/tokens/scripts/model-layout.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const CONTRACTS_DIR = join(REPO_ROOT, '.altitude', 'contracts');
const SCHEMA_PATH = join(CONTRACTS_DIR, 'contract.schema.json');

const SEED = process.argv.includes('--seed');
const CHECK_DRIFT = process.argv.includes('--check-drift');
const CHECK = process.argv.includes('--check');
const CHECK_DETERMINISM = process.argv.includes('--check-determinism');
const REFRESH = process.argv.includes('--refresh');
const FORCE = process.argv.includes('--force');
const STATES = ['hover', 'focus', 'active', 'disabled'];

/** `--seed --component al-button` — bootstrap ONE tag only (T16: what the WC plop generator's
 * documented follow-up command runs once a freshly-scaffolded component has a CEM entry). */
const COMPONENT = argOf('--component');

// Curation metadata, not a derived fact — a hand-adopted contract's status
// and version are never expected to match what re-derivation would produce.
const DRIFT_IGNORED_FIELDS = new Set(['status', 'version']);

/** Fields whose derivation depends entirely on scripts/figma-atoms/measure-components.mjs
 * output (spec-light.json / spec-dark.json under each project's GITIGNORED figma-sync dir —
 * see README.md "Anatomy availability is best-effort"). That file is a local measurement
 * artifact that is never committed, and a fresh clone / CI runner has no path to produce it
 * without a full headless-browser measurement pass first. When it's absent, buildAnatomy()
 * honestly derives `anatomy: null` / `anatomySource: "unavailable"` — comparing that against
 * an on-disk contract that WAS seeded on a machine with measured data is an environment
 * capability gap, not a contract<->code disagreement, so runCheckDrift() excludes these
 * fields from a run where measuredSpec is unavailable (never globally — a local run that DOES
 * have spec-light.json still checks them in full). */
const ANATOMY_DEPENDENT_FIELDS = ['anatomy', 'anatomySource', 'anatomyCase', 'tokens', 'states', 'semantics'];

const USAGE = `[contracts] no mode flag given — emit-contracts.mjs no longer overwrites .altitude/contracts/**/*.contract.json by default (T10: contracts are edited source of truth, see .altitude/contracts/README.md).

Pick one:
  --seed [--component al-button] [--force]   bootstrap contracts for NEW components only (or one tag); refuses an existing file unless --force
  --check-drift       re-derive every tracked component and diff it against the on-disk contract (status/version excluded; anatomy/tokens/states/semantics also excluded when spec-light.json is unavailable in this environment); exit 1 on drift
  --check             ajv-validate the on-disk contracts against contract.schema.json, read-only — refuses an illegal contract file BY NAME
  --check-determinism re-derive every tracked contract TWICE in memory and byte-compare the two serializations; exit 1 + names any component whose two derivations differ
  --refresh           (T25) re-derive every tracked contract and OVERWRITE its derived fields in
                      place with the fresh derivation — status/version, slots[].figmaPlaceholder,
                      slots[].figmaAxis, slots[].figmaOmit (T27), and axis-or-omit-curated
                      props[].bindings.figma are carried forward unchanged (same carry-forward this
                      mode's own --check-drift uses); every other
                      field becomes exactly what re-derivation produces. Anatomy-dependent fields
                      (anatomy/anatomySource/anatomyCase/tokens/states/semantics) are left AS-IS on
                      disk when this environment has no measured spec-light.json, same exclusion
                      --check-drift applies, so a contract seeded on a machine WITH measured data
                      never has that data clobbered by a --refresh run on a machine without it.

  pnpm run contracts:seed / contracts:seed:sl
  pnpm run contracts:check / contracts:validate / contracts:check-determinism
  pnpm run gate:contracts   # T15 CI gate — all three legs, both projects
  node scripts/contracts/emit-contracts.mjs --check --project <id>
`;

// unionValues/normKey — imported from their canonical homes since 2026-08-27
// (spec parity-system-audit-remediation R4); the byte-identical private
// copies that used to live here are gone.

function titleCase(tag) {
  return tag
    .replace(/^al-/, '')
    .split('-')
    .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : s))
    .join(' ');
}

// ── prop / event / slot extraction from a CEM component record ────────────

function normalizeType(typeText) {
  const values = unionValues(typeText);
  if (values.length) return { type: 'enum', values };
  const t = String(typeText ?? '').trim();
  if (t === 'boolean') return { type: 'boolean' };
  if (t === 'number') return { type: 'number' };
  return { type: 'string' };
}

/** Match a CEM attribute name to an OBSERVED Figma component-property, same normalisation parity.mjs uses. */
function figmaPropBindingFor(attrName, figmaContract) {
  if (!figmaContract?.props) return null;
  const key = normKey(attrName);
  for (const [figmaName, def] of Object.entries(figmaContract.props)) {
    if (normKey(figmaName) === key) {
      return {
        kind: def?.type ?? 'NONE',
        property: figmaName,
        ...(def?.options?.length ? { options: def.options.slice().sort() } : {}),
      };
    }
  }
  return null;
}

function buildProps(component, manifestEntry) {
  const figmaContract = manifestEntry?.figmaContract ?? null;
  return (component.attributes ?? [])
    .map((a) => {
      const rawType = (a.type?.text ?? 'string').replace(/\s+/g, ' ').trim();
      const { type, values } = normalizeType(rawType);
      const prop = {
        name: a.name,
        ...(a.description ? { description: a.description } : {}),
        type,
        rawType,
        ...(values ? { values } : {}),
        ...(a.default !== undefined ? { default: a.default } : {}),
        // The CEM's @deprecated flag, verbatim (its message, or true). It used to
        // be dropped, so a deprecated alias (al-stat's invertPolarity) read to AI
        // readers as a live prop beside its replacement.
        ...(a.deprecated !== undefined && a.deprecated !== false ? { deprecated: a.deprecated } : {}),
        bindings: {
          code: {
            attribute: a.name,
            ...(a.fieldName && a.fieldName !== a.name ? { member: a.fieldName } : {}),
          },
          figma: figmaPropBindingFor(a.name, figmaContract),
        },
      };
      return prop;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function buildEvents(component) {
  return (component.events ?? [])
    .map((e) => ({ name: e.name, ...(e.description ? { description: e.description } : {}) }))
    .filter((e) => e.name)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function buildSlots(component) {
  return (component.slots ?? [])
    .map((s) => ({ name: s.name ?? '', ...(s.description ? { description: s.description } : {}) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * True when `name` actually NAMES an ARIA concept, rather than merely
 * containing the letters.
 *
 * The predicate used to be `/aria/i.test(name)`, which matches `v-aria-nt`.
 * That single substring test put `variant` into `a11y.ariaAttributes` on 22
 * contracts (plus `badgeVariant` on one) — 23 of 57 entries, so 40% of the
 * library's recorded ARIA surface was a style-emphasis prop. Anything reading
 * these as a11y facts, the parity pass included, was reading mostly noise.
 *
 * Split on camelCase boundaries and require a WHOLE segment to be `aria`:
 *   ariaControls   -> ['aria','Controls']      match
 *   isAriaDisabled -> ['is','Aria','Disabled'] match
 *   labelAria      -> ['label','Aria']         match
 *   variant        -> ['variant']              no match
 *   badgeVariant   -> ['badge','Variant']      no match
 */
function namesAria(name) {
  return name.split(/(?=[A-Z])/).some((seg) => seg.toLowerCase() === 'aria');
}

function buildA11y(component) {
  const ariaAttributes = (component.attributes ?? [])
    .map((a) => a.name)
    .filter(namesAria)
    .sort();
  const cssParts = (component.cssParts ?? []).map((p) => p.name).filter(Boolean).sort();
  return { ariaAttributes, cssParts };
}

// ── token binding (T3): css suffix (as measure-components emits it, e.g.
//    "theme-color-background-primary-default") -> { code, figma } ─────────

export function tokenBindingFor(cssSuffix) {
  const hit = CSS_TO_TOKEN[cssSuffix];
  return { code: `--al-${cssSuffix}`, figma: hit?.figma ?? null };
}

// ── conditionalBindings (T18): variant/state facts recovered from the
//    component's OWN .scss — see contract.schema.json's `conditionalBindings`
//    and README.md for the mapping this documents in code. ─────────────────

/** Lazily require postcss-scss (devDependency; CJS) — same createRequire
 * bridge pattern as ajv's below, no new dependency. */
let _scssParse = null;
function scssParse() {
  if (!_scssParse) _scssParse = createRequire(import.meta.url)('postcss-scss').parse;
  return _scssParse;
}

/** pseudo-class/attribute selector (relative, e.g. "&:hover:not(:active, :disabled)")
 * -> canonical state name, or null. Order matters: disabled/focus checked before the
 * broader hover/active so a combinator like `:hover:not(..., :disabled)` still reads
 * as "hover" (the LEADING pseudo-class is the rule's own state, `:not()` is exclusion). */
const STATE_SELECTOR_PATTERNS = [
  ['disabled', /^&(:disabled|\[disabled\])\b/],
  ['focus', /^&(:focus-visible|:focus)\b/],
  ['active', /^&:active\b/],
  ['hover', /^&:hover\b/],
];

function matchStateSelector(selector) {
  const s = String(selector ?? '').trim();
  for (const [state, re] of STATE_SELECTOR_PATTERNS) if (re.test(s)) return state;
  return null;
}

/** `border: var(--al-theme-border-width) solid var(--al-theme-color-border-neutral-default);`
 * -> { 'border-width': 'theme-border-width', 'border-color': 'theme-color-border-neutral-default' }.
 * The ONE shorthand this repo's components author with two token references (SKILL.md
 * conventions) — everything else with >1 `--al-*` reference in a value is left uncaptured
 * (see conditionalTokenBinding) rather than guessed. */
function splitBorderShorthand(value) {
  const m = String(value).match(/^var\(--al-([a-z0-9-]+)\)\s+[a-z]+\s+var\(--al-([a-z0-9-]+)\)$/i);
  return m ? { 'border-width': m[1], 'border-color': m[2] } : null;
}

/** `var(--al-A, var(--al-B))` -> `['A', 'B']`, else `null`. This is the repo's documented
 * "role token, falls back to its base token" shape (.altitude/TOKENS.md "Phantom tokens are a
 * gate" — role tokens are declared by the scoped `<al-theme>` host / brand partials, not the
 * `:root` bundle, so a project with no role override for this token sees only the fallback). */
function roleFallbackPair(value) {
  const m = String(value).trim().match(/^var\(--al-([a-z0-9-]+),\s*var\(--al-([a-z0-9-]+)\)\)$/i);
  return m ? [m[1], m[2]] : null;
}

/** A declaration value with EXACTLY ONE `--al-*` reference -> its token binding, else
 * null. Multi-var shorthands (other than the `border` split above) and references to a
 * component-local custom property with no design-token entry (e.g. `--al-button-padding`)
 * are skipped, never guessed — conditionalBindings never invents which token "is" the fact.
 *
 * ONE exception (T25): a two-level `var(--al-A, var(--al-B))` role/fallback chain is not a
 * guess — `--al-A` (the outer, "role" token) and `--al-B` (the inner, base-tier fallback) are
 * never both live at once for a given project; CSS_TO_TOKEN only indexes `--al-A` when this
 * project's token tree actually declares it (see roleFallbackPair above), so preferring
 * whichever of the two IS indexed reports exactly the value this project's own token pipeline
 * would resolve — the outer role token when the project has one, the inner base token
 * (today's ACTUAL rendered value) when it doesn't. */
function conditionalTokenBinding(value) {
  const matches = [...String(value).matchAll(/--al-([a-z0-9-]+)/gi)].map((m) => m[1]);
  if (matches.length === 1) {
    const hit = CSS_TO_TOKEN[matches[0]];
    return hit ? { code: `--al-${matches[0]}`, figma: hit.figma } : null;
  }
  const pair = roleFallbackPair(value);
  if (pair) {
    const [outer, inner] = pair;
    const suffix = CSS_TO_TOKEN[outer] ? outer : CSS_TO_TOKEN[inner] ? inner : null;
    if (suffix) return { code: `--al-${suffix}`, figma: CSS_TO_TOKEN[suffix].figma };
  }
  return null;
}

/** DIRECT-child declarations of a postcss-scss rule (never a nested rule's decls —
 * `rule.each`, not `rule.walkDecls`, keeps a nested `&:hover` block's own decls out of
 * its parent's) -> { cssProp: tokenBinding }, sorted, token-bearing only, or null. */
function directDeclBindings(rule) {
  const out = {};
  rule.each((node) => {
    // A recipe mixin (`@include al-recipe-…`) is declarations by another name:
    // read its slots' semantic targets, as the browser resolves them unassigned.
    if (node.type === 'atrule' && node.name === 'include') {
      for (const [prop, binding] of Object.entries(recipeIncludeBindings(node.params))) out[prop] = binding;
      return;
    }
    if (node.type !== 'decl') return;
    if (node.prop === 'border') {
      const split = splitBorderShorthand(node.value);
      if (split) {
        for (const [longhand, suffix] of Object.entries(split)) {
          const hit = CSS_TO_TOKEN[suffix];
          if (hit) out[longhand] = { code: `--al-${suffix}`, figma: hit.figma };
        }
        return;
      }
    }
    const binding = conditionalTokenBinding(node.value);
    if (binding) out[node.prop] = binding;
  });
  return Object.keys(out).length ? sortedMap(out) : null;
}

/** `al-recipe-<mixin>[(…)]` -> { cssProp: tokenBinding } from the recipe source (.altitude/RECIPES.md). */
let RECIPE_SLOTS;
let RECIPE_UNITS;
function recipeIncludeBindings(params) {
  const mixin = String(params).trim().split('(')[0].trim();
  if (!mixin.startsWith('al-recipe-')) return {};
  if (!RECIPE_SLOTS) {
    const dtcg = join(REPO_ROOT, 'libs/al-web-components/styles/tokens');
    const files = Object.fromEntries(recipeFiles(dtcg).map((f) => [f, JSON.parse(readFileSync(join(dtcg, f), 'utf8'))]));
    ({ slots: RECIPE_SLOTS, units: RECIPE_UNITS } = recipeSlots(files));
  }
  // A variant wears its base unit first (`extends`); a unit's states nest in
  // their own selectors, so only its base slots are this rule's declarations.
  const unitsOf = (name) => {
    const unit = RECIPE_UNITS.find((u) => u.mixin === name);
    return unit?.extends ? [...unitsOf(unit.extends), name] : [name];
  };
  const chain = unitsOf(mixin);
  const out = {};
  for (const slot of RECIPE_SLOTS.filter((x) => chain.includes(x.mixin) && !x.state && !x.negate)) {
    const suffix = slot.targets.map((t) => cssVar(t).slice('--al-'.length)).find((x) => CSS_TO_TOKEN[x]);
    if (suffix) out[slot.property] = { code: `--al-${suffix}`, figma: CSS_TO_TOKEN[suffix].figma };
  }
  return out;
}

function sortedMap(obj) {
  return Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));
}

/** The component's own `.scss` file(s) (never stories/tests — mirrors
 * parity.mjs's hashComponentSource() filter), for the origin ('base' vs a
 * project's brand layer) this roster entry actually ships from. */
function scssFilesFor({ component, origin, project }) {
  const root = origin === 'brand' ? project.resolved.brandLibrary?.root : project.resolved.libraryRoot;
  if (!root) return [];
  const dir = join(root, dirname(component.modulePath));
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.scss') && !/\.stories\.|\.test\.|\.spec\./.test(f))
    .sort()
    .map((f) => join(dir, f));
}

/** `al-button` -> `al-c-button` — the BEM base class this repo's components are
 * authored under (verified against button/chip/toggle-button .scss). Modifiers are
 * `.al-c-button--<suffix>`; the unmodified `.al-c-button` selector is the default. */
function baseClassFor(tag) {
  return `al-c-${tag.replace(/^al-/, '')}`;
}

/** `variantOut[suffix]` merge helper — NEVER a plain overwrite. The variant/modifier pass,
 * the sub-element ("parts") pass, and the synthesized-default-variant pass below can all
 * contribute to the SAME suffix key (e.g. a `.al-c-alert--success` rule + a
 * `.al-c-alert__icon { .al-c-alert--success & {...} }` sub-element rule, or a `parts` write
 * that runs before the base-rule's own declarations are read for the synthesized default) —
 * spreading the new entry over the existing one keeps every previously-written key
 * (`parts`, `state`, css props) intact regardless of which pass ran first. */
function mergeVariantEntry(variantOut, suffix, entry) {
  if (!entry || !Object.keys(entry).length) return;
  variantOut[suffix] = { ...(variantOut[suffix] ?? {}), ...entry };
}

/**
 * Recover `conditionalBindings` for one tag from its own .scss — best-effort AND
 * conservative: a component with no BEM variant modifiers and no nested pseudo-
 * class/attribute state rules under its base selector yields `null` (the whole
 * section is omitted from the contract, never an empty stub).
 *
 * Mapping this implements (documented here, not just in the schema):
 *   - `.al-c-<tag>--<suffix>` where `<suffix>` matches one of the `variant` prop's
 *     enum `values` (case/dash-insensitive)  -> `conditionalBindings.variant.<suffix>`
 *   - the unmodified `.al-c-<tag>` selector, WHEN exactly one of the `variant`
 *     prop's Figma `options` has no corresponding modifier class (e.g. Button's
 *     "Primary")            -> `conditionalBindings.variant.<that-option-lowercased>`
 *   - `&:hover` / `&:focus-visible|:focus` / `&:active` / `&:disabled|[disabled]`
 *     nested directly inside a MATCHED variant's block -> that variant's `.state.<name>`
 *   - the same, nested directly inside the unmodified base selector's block
 *     -> the generic `conditionalBindings.state.<name>` (applies to any variant with
 *     no compound override of its own — i.e. "variant base + generic state delta")
 *   - (T25) a SUB-ELEMENT rule (`.al-c-<tag>__<part>`) whose block nests the variant
 *     modifier the OTHER way round — `.al-c-<tag>--<suffix> &` (this repo's authored
 *     convention for "this part looks different inside that variant", verified in
 *     alert/banner/toast's `__icon` rules) — -> that variant's `.parts.<part>`, additive
 *     to (never replacing) the variant's own top-level bindings.
 *   - (T25) modifiers of an enum prop OTHER than `variant` (e.g. Badge's `position`:
 *     top-left/top-right/bottom-left/bottom-right), INCLUDING a comma-separated selector
 *     list shared across more than one of that prop's values (Badge's shared z-index rule)
 *     -> `conditionalBindings.<propName>.<value>`, same conditionBindingMap shape as one
 *     variant's own bindings.
 */
/**
 * Which interaction states does this component's OWN stylesheet actually author?
 *
 * Deliberately BROADER than `matchStateSelector`, which answers a narrower
 * question for `conditionalBindings` — it only reads rules that are direct
 * children of the base rule and only recognises the pseudo-class forms. Both
 * limits lose real states:
 *
 *   - `al-pagination-item`'s hover is `&:hover:not(:active, .al-is-disabled &)`
 *     nested deeper than the base rule's direct children;
 *   - `al-field-note`'s disabled is the CLASS `.al-is-disabled`, not a pseudo,
 *     which is this library's convention for a state pushed down from a host.
 *
 * So this scans the stylesheet TEXT for the state conventions, after stripping
 * comments and every `:not(...)` span. Coarser than a rule walk on purpose — the
 * question is only "does this component author this state at all", and it errs
 * toward keeping a state: the caller uses it to avoid deleting real states, and a state kept
 * with thin evidence is a far cheaper mistake than a real one silently dropped.
 *
 * A pseudo that appears ONLY inside `:not(...)` is an exclusion, not a state —
 * `&:hover:not(:active, :disabled)` is a hover rule, not an active or disabled
 * one — so those occurrences are stripped before matching.
 */
function authoredStatesFor({ component, origin, project }) {
  const files = scssFilesFor({ component, origin, project });
  const found = new Set();
  for (const file of files) {
    let src;
    try {
      src = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    // Strip comments, then every `:not(...)` span: a pseudo inside :not() is an
    // EXCLUSION, not a state — `&:hover:not(:active, :disabled)` is a hover rule and
    // says nothing about active or disabled.
    const text = src
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/\/\/.*/g, ' ')   // `.` excludes newlines, so no escape needed here
      .replace(/:not\([^()]*\)/g, ' ');
    if (/(:disabled|\[disabled\]|\[aria-disabled|\.al-is-disabled)/.test(text)) found.add('disabled');
    if (/:focus(-visible)?\b/.test(text)) found.add('focus');
    if (/:hover\b/.test(text)) found.add('hover');
    if (/:active\b/.test(text)) found.add('active');
  }
  return found;
}

function extractConditionalBindings({ tag, props, scssFiles }) {
  if (!scssFiles.length) return null;

  const parse = scssParse();
  const baseClass = baseClassFor(tag);
  const baseSelectorRe = new RegExp(`^\\.${baseClass}$`);
  const modifierSelectorRe = new RegExp(`^\\.${baseClass}--([a-z0-9-]+)$`);
  const partSelectorRe = new RegExp(`^\\.${baseClass}__([a-z0-9-]+)$`);
  const reverseModifierRe = new RegExp(`^\\.${baseClass}--([a-z0-9-]+) &$`);

  const variantProp = props.find((p) => p.name === 'variant' && p.type === 'enum');
  const variantValues = new Set(variantProp?.values ?? []);
  const figmaOptions = variantProp?.bindings?.figma?.options ?? [];
  // T25: any OTHER enum prop (position, etc.) whose BEM modifier classes carry their own
  // token-bearing declarations — kept fully separate from `variant`'s own key/semantics.
  const otherEnumProps = props.filter((p) => p.type === 'enum' && p.name !== 'variant' && p.values?.length);

  const variantOut = {};
  const stateOut = {};
  const otherPropOut = {}; // propName -> { value -> conditionBindingMap }
  const matchedModifiers = new Set();
  let baseRule = null;

  for (const file of scssFiles) {
    let root;
    try {
      root = parse(readFileSync(file, 'utf8'));
    } catch {
      continue; // unparsable .scss — never seen in this repo; skip rather than fabricate
    }

    root.walkRules((rule) => {
      const selectors = (rule.selectors ?? [rule.selector]).map((s) => s.trim());

      // T25a: other-enum-prop modifiers — checked against EVERY individual selector in a
      // comma-list too (Badge's `.al-c-badge--top-left, .al-c-badge--top-right, ...` shares
      // one z-index declaration across all four `position` values).
      for (const prop of otherEnumProps) {
        for (const value of prop.values) {
          if (!selectors.includes(`.${baseClass}--${value}`)) continue;
          const bindings = directDeclBindings(rule);
          if (!bindings) continue;
          const propMap = otherPropOut[prop.name] ?? {};
          propMap[value] = { ...(propMap[value] ?? {}), ...bindings };
          otherPropOut[prop.name] = propMap;
        }
      }

      if (selectors.length !== 1) return; // a comma/compound selector list — not a single variant/base surface
      const selector = selectors[0];

      // T25b: a sub-element rule whose own block nests the variant modifier reversed
      // (`.al-c-<tag>--<suffix> &`) — never a base/modifier rule itself, so this always
      // returns rather than falling into the checks below.
      const partMatch = selector.match(partSelectorRe);
      if (partMatch) {
        const partName = partMatch[1];
        rule.each((child) => {
          if (child.type !== 'rule') return;
          const childSelectors = (child.selectors ?? [child.selector]).map((s) => s.trim());
          for (const cs of childSelectors) {
            const revMatch = cs.match(reverseModifierRe);
            if (!revMatch) continue;
            const suffix = revMatch[1];
            if (!variantValues.has(suffix)) continue;
            matchedModifiers.add(suffix);
            const bindings = directDeclBindings(child);
            if (!bindings) continue;
            const parts = { ...(variantOut[suffix]?.parts ?? {}) };
            parts[partName] = { ...(parts[partName] ?? {}), ...bindings };
            mergeVariantEntry(variantOut, suffix, { parts: sortedMap(parts) });
          }
        });
        return;
      }

      if (baseSelectorRe.test(selector)) {
        baseRule = rule;
        return;
      }

      const modMatch = selector.match(modifierSelectorRe);
      if (!modMatch) return;
      const suffix = modMatch[1];
      if (!variantValues.has(suffix)) return; // a structural modifier (icon-only, full-width, ...), not a `variant` value
      matchedModifiers.add(suffix);

      const base = directDeclBindings(rule) ?? {};
      const stateEntry = {};
      rule.each((child) => {
        if (child.type !== 'rule') return;
        const state = matchStateSelector(child.selector);
        if (!state) return;
        const bindings = directDeclBindings(child);
        if (bindings) stateEntry[state] = bindings;
      });

      const entry = { ...base };
      if (Object.keys(stateEntry).length) entry.state = sortedMap(stateEntry);
      mergeVariantEntry(variantOut, suffix, entry);
    });
  }

  if (baseRule) {
    baseRule.each((child) => {
      if (child.type !== 'rule') return;
      const state = matchStateSelector(child.selector);
      if (!state) return;
      const bindings = directDeclBindings(child);
      if (bindings) stateOut[state] = bindings;
    });

    // The unmodified selector IS the variant default exactly when one Figma
    // option has no BEM modifier of its own (Button: "Primary").
    const matchedNorm = new Set([...matchedModifiers].map(normKey));
    const unmatchedOptions = figmaOptions.filter((o) => !matchedNorm.has(normKey(o)));
    if (unmatchedOptions.length === 1) {
      const defaultBase = directDeclBindings(baseRule);
      if (defaultBase) mergeVariantEntry(variantOut, unmatchedOptions[0].trim().toLowerCase().replace(/\s+/g, '-'), defaultBase);
    }
  }

  const hasVariant = Object.keys(variantOut).length > 0;
  const hasState = Object.keys(stateOut).length > 0;
  const otherPropKeys = Object.keys(otherPropOut).sort();
  if (!hasVariant && !hasState && !otherPropKeys.length) return null;

  const out = {};
  if (hasVariant) out.variant = sortedMap(variantOut);
  if (hasState) out.state = sortedMap(stateOut);
  for (const propName of otherPropKeys) out[propName] = sortedMap(otherPropOut[propName]);
  return out;
}

function buildConditionalBindings({ tag, props, component, origin, project }) {
  return extractConditionalBindings({ tag, props, scssFiles: scssFilesFor({ component, origin, project }) });
}

// ── anatomy (T3): read measure-components.mjs output, BEST-EFFORT ─────────

function loadMeasuredSpec(syncDir) {
  const p = join(syncDir, 'spec-light.json');
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

// ── composition (spec 2026-08-26-contract-coverage…): the code-side nesting graph ──

/**
 * The set of component BASE NAMES (tag minus `al-`) that exist as source
 * directories for this project — base library plus its brand layer when one
 * exists. Derived from the committed source tree (readdirSync, sorted-stable),
 * so it is available in every environment (unlike measured anatomy). Cached
 * per project id: the roster cannot change mid-run.
 */
const knownComponentNamesCache = new Map();
function knownComponentNames(project) {
  if (knownComponentNamesCache.has(project.id)) return knownComponentNamesCache.get(project.id);
  const names = new Set();
  for (const root of [project.resolved.libraryRoot, project.resolved.brandLibrary?.root].filter(Boolean)) {
    const dir = join(root, 'components');
    if (!existsSync(dir)) continue;
    for (const d of readdirSync(dir)) names.add(d);
  }
  knownComponentNamesCache.set(project.id, names);
  return names;
}

/**
 * Deterministic source scan of the component's OWN .ts module for the al-*
 * components it renders internally — the caveat that matters most for
 * molecules/organisms ("make sure we're nesting existing components"):
 *   - `template` evidence: a literal `<al-foo` tag in the render. A
 *     dynamically-interpolated family (`<al-icon-${...}`) captures as
 *     `al-icon-*` — a real nesting fact whose concrete member is runtime-
 *     chosen, recorded honestly rather than dropped or guessed.
 *   - `import` evidence: a sibling component module import
 *     (`from '../checkbox/checkbox'`). Under the registry's scoped-tag model
 *     (see .altitude/REGISTRATION.md) composites import the classes of the
 *     components they instantiate — load-bearing, so an import is nesting
 *     evidence even when no literal tag appears.
 * Excludes the component itself; entries sorted by tag; returns null (never
 * a fabricated empty result) when the source file cannot be read.
 *
 * COMMENTS ARE NOT EVIDENCE (2026-11-29). The scan used to read the raw file,
 * so prose mentioning another component counted as a render: once the JSDoc
 * gained usage guidance ("Do not use it for: a wait you cannot predict (use
 * `<al-spinner>`) …") a re-derivation claimed al-skeleton renders al-spinner,
 * al-progress and al-empty-state, al-tooltip renders al-table, and 33 contracts
 * drifted toward false nesting facts that reach the ops artifact (`composition`)
 * and every AI reader. Block comments (JSDoc included), whole-line `//`
 * comments and HTML comments are removed before scanning; a template literal
 * or an import is code and still counts.
 */
export function stripSourceComments(src) {
  return String(src)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^[ \t]*\/\/.*$/gm, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

function buildComposition({ tag, component, origin, project }) {
  const root = origin === 'brand' ? project.resolved.brandLibrary?.root : project.resolved.libraryRoot;
  if (!root) return null;
  const srcPath = join(root, component.modulePath);
  if (!existsSync(srcPath)) return null;
  const src = stripSourceComments(readFileSync(srcPath, 'utf8'));
  const selfBase = tag.replace(/^al-/, '');

  const evidence = new Map(); // base name (or 'name-*') -> Set<'template'|'import'>
  const add = (name, kind) => {
    if (!name || name === selfBase) return;
    if (!evidence.has(name)) evidence.set(name, new Set());
    evidence.get(name).add(kind);
  };

  for (const m of src.matchAll(/<al-([a-z][a-z-]*)/g)) {
    let name = m[1];
    // `<al-icon-${expr}` captures as "icon-" — a dynamic tag FAMILY.
    if (name.endsWith('-')) name = `${name}*`;
    add(name, 'template');
  }
  for (const m of src.matchAll(/from '\.\.\/([a-z][a-z-]*)\//g)) add(m[1], 'import');

  const renders = [...evidence.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, kinds]) => ({ tag: `al-${name}`, evidence: ['template', 'import'].filter((k) => kinds.has(k)) }));
  return { renders };
}

// ── structured paint facts (measure-lib.js STRUCTURED PAINT FACTS, 2026-11-29) ──
// Carried only on nodes the measurement found them on, so every other node
// serializes exactly as before. Token provenance follows the file's one rule:
// a token binding when the authored CSS names one, and the measured colour
// ONLY as a fallback when no Figma variable maps — a contract references
// tokens, it never restates their values.

/** A measured custom-property chain (outermost first: component hook, then the
 * design token it aliases, then that token's primitive) -> the first name the
 * token table knows; the outermost hook when none does (binding.figma null). */
function chainTokenName(chain) {
  if (!Array.isArray(chain) || !chain.length) return null;
  return chain.find((name) => CSS_TO_TOKEN[name]) ?? chain[0];
}

/** Measured SVG paint ({ css, chain, currentColor }) -> contract paint. */
function paintFact(p) {
  const name = chainTokenName(p.chain);
  const token = name ? tokenBindingFor(name) : null;
  return {
    ...(token ? { token } : {}),
    ...(!token?.figma && p.css ? { color: p.css } : {}),
    ...(p.currentColor ? { currentColor: true } : {}),
  };
}

/** Measured background gradient -> contract gradient (stops carry tokens). */
function gradientFact(g) {
  return {
    type: g.type,
    ...(g.layer !== undefined ? { layer: g.layer } : {}),
    ...(g.angle !== undefined ? { angle: g.angle } : {}),
    ...(g.direction ? { direction: g.direction } : {}),
    ...(g.shape ? { shape: g.shape } : {}),
    ...(g.size ? { size: g.size } : {}),
    stops: (g.stops ?? []).map((s) => {
      const token = s.token ? tokenBindingFor(s.token) : null;
      return {
        ...(s.pos !== undefined ? { pos: s.pos } : {}),
        ...(s.posCss ? { posCss: s.posCss } : {}),
        ...(token ? { token } : {}),
        ...(!token?.figma && s.color ? { color: s.color } : {}),
      };
    }),
  };
}

/** Measured inline <svg> -> contract vector fact: viewBox + one path per shape. */
function svgFact(svg) {
  return {
    viewBox: svg.viewBox ?? null,
    ...(svg.preserveAspectRatio ? { preserveAspectRatio: svg.preserveAspectRatio } : {}),
    shapes: (svg.shapes ?? []).map((s) => ({
      tag: s.tag,
      d: s.d,
      ...(s.fill ? { fill: paintFact(s.fill) } : {}),
      ...(s.stroke ? { stroke: paintFact(s.stroke), strokeWidth: s.strokeWidth } : {}),
      ...(s.linecap ? { linecap: s.linecap } : {}),
      ...(s.linejoin ? { linejoin: s.linejoin } : {}),
      ...(s.fillRule ? { fillRule: s.fillRule } : {}),
      ...(s.matrix ? { matrix: s.matrix } : {}),
      ...(s.animation ? { animation: s.animation } : {}),
      ...(s.opacity !== undefined ? { opacity: s.opacity } : {}),
      ...(s.fillOpacity !== undefined ? { fillOpacity: s.fillOpacity } : {}),
    })),
    ...(svg.unsupported?.length ? { unsupported: svg.unsupported } : {}),
  };
}

/** Cross-axis alignments that leave a flex-column child at the start edge
 * ('normal' and 'stretch' fill from it; 'baseline' falls back to start in a
 * column). Anything else (center, end) moves the child for reasons that are
 * not its margin. */
const START_EDGE_ALIGN = new Set(['normal', 'stretch', 'flex-start', 'start', 'self-start', 'left', 'baseline', 'first baseline']);
const BLOCK_LEVEL_DISPLAY = new Set(['block', 'flex', 'grid', 'table', 'flow-root', 'list-item']);

/**
 * DERIVED leading inset (2026-11-29, gen-al-logo): how far an in-flow box
 * sits from the start edge of its parent's content box, i.e. its
 * margin-inline-start (the harness renders LTR). measure-lib records every
 * node's x relative to the case root, so this is the child's x minus the
 * parent's x, left border and left padding.
 *
 * Recorded ONLY where that offset can mean nothing but a margin: the child is
 * position:static, and the parent stacks its children at the start edge —
 * block flow (block-level children only; inline content is placed by line
 * layout and text-align), or a flex column whose effective cross alignment
 * starts or stretches. Over 1px only, so sub-pixel rounding never becomes a
 * fact. Before this the fact was measured and dropped, so al-logo's tagline
 * (margin-inline-start 28px, under the wordmark rather than the mark) built
 * flush left. Figma auto layout has no margins: build-set-code.mjs expresses
 * it as leading padding on an unpainted frame and names it otherwise.
 *
 * In a flex ROW the same fact lies on the MAIN axis (2026-11-29,
 * gen-al-alert): see rowInsetStartOf.
 */
function insetStartOf(raw, parentRaw) {
  if (!parentRaw || typeof raw.x !== 'number' || typeof parentRaw.x !== 'number') return undefined;
  const c = raw.computed ?? {};
  const pc = parentRaw.computed ?? {};
  if ((posOf(raw) ?? 'static') !== 'static') return undefined;
  if ((pc.display === 'flex' || pc.display === 'inline-flex') && pc.dir === 'row' && !pc.wrap
    && START_ROW_JUSTIFY.has(pc.justify ?? 'normal')) return rowInsetStartOf(raw, parentRaw);
  const flexColumn = (pc.display === 'flex' || pc.display === 'inline-flex') && /^column/.test(String(pc.dir ?? ''));
  const blockFlow = pc.display === 'block' || pc.display === 'flow-root' || pc.display === 'list-item';
  if (flexColumn) {
    if (!START_EDGE_ALIGN.has(c.alignSelf ?? pc.align ?? 'normal')) return undefined;
  } else if (!blockFlow || !BLOCK_LEVEL_DISPLAY.has(c.display)) {
    return undefined;
  }
  const inset = raw.x - parentRaw.x - (pc.bw4?.[3] ?? 0) - (pc.pad?.[3] ?? 0);
  return inset > 1 ? Math.round(inset * 10) / 10 : undefined;
}

/** Main-axis alignments that leave a flex ROW's items packed at the start
 * edge (the harness renders LTR; 'normal' and 'stretch' behave as
 * flex-start in flexbox), so an item's x is decided by the items, gaps and
 * margins before it alone. */
const START_ROW_JUSTIFY = new Set(['normal', 'flex-start', 'start', 'left', 'stretch']);

/**
 * DERIVED leading inset on a flex ROW's main axis (2026-11-29,
 * gen-al-alert): the inline sibling of insetBlockStartOf. How much further
 * an in-flow box sits from what precedes it in its row than the row's
 * column gap accounts for: measured from the previous in-flow sibling's
 * right edge, or, for the first one, from the row's content-box left edge.
 * In CSS that space can be nothing but margin (this box's
 * margin-inline-start, the previous sibling's margin-inline-end, or both);
 * which side authored it does not change the canvas.
 *
 * Recorded ONLY where the x geometry can mean nothing else: the row is a
 * non-wrapping flex 'row' (not row-reverse) packed at the start; every
 * in-flow sibling is position:static (a relative offset would read as
 * margin), not display:contents, with a measured box; and the row has no
 * text of its own: no own text, no mixed-content text run (ownText: an
 * anonymous flex item beside the element children takes main-axis space no
 * kid box accounts for; al-calendar's month button puts "June 2026" before
 * its chevron) and no synthetic slotted-text child. Over 1px only.
 * Library survey (spec-light and spec-dark): fires on al-alert only, the
 * message body 16px after the status icon (alert.scss .al-c-alert__icon
 * margin-inline-end: var(--al-theme-space)); before this the icon abutted
 * the message on canvas. build-set-code.mjs consumes it exactly like the
 * flex-column inset: leading padding on a box that paints nothing in any
 * state and binds no left padding, named everywhere else.
 */
function rowInsetStartOf(raw, parentRaw) {
  const pc = parentRaw.computed ?? {};
  if (parentRaw.text || parentRaw.ownText) return undefined;
  const kids = (parentRaw.kids ?? []).filter(Boolean);
  if (kids.some((k) => k.slotted && k.text && !(k.kids ?? []).length)) return undefined;
  const inFlow = kids.filter((k) => !OUT_OF_FLOW_POS.has(posOf(k)));
  if (inFlow.some((k) => (posOf(k) ?? 'static') !== 'static' || k.computed?.display === 'contents'
    || typeof k.x !== 'number' || typeof k.w !== 'number')) return undefined;
  const i = inFlow.indexOf(raw);
  if (i === -1) return undefined;
  const before = i === 0
    ? parentRaw.x + (pc.bw4?.[3] ?? 0) + (pc.pad?.[3] ?? 0)
    : inFlow[i - 1].x + inFlow[i - 1].w + (Number(pc.gap) || 0);
  const inset = raw.x - before;
  return inset > 1 ? Math.round(inset * 10) / 10 : undefined;
}

/**
 * DERIVED RELATIVE OFFSET (2026-11-30, fix-al-stepper-item): how far a
 * position:relative box is PAINTED from the slot its parent lays it out in,
 * along the inline axis (inset-inline-start / left; LTR). The layout slot
 * keeps its size and place, so siblings and the parent's size ignore it.
 * measure-lib records painted geometry, so the slot is predicted from the
 * parent: a flex column places the box by its effective cross alignment
 * (start/stretch: content-box left plus margin-left; center: centred in the
 * content box; end: flush right), block flow at the content-box left plus
 * margin-left (block-level boxes only). Recorded only where that prediction
 * is exact (no auto or centred-with-margin ambiguity) and over 1px; may be
 * negative. al-stepper-item's step row (stepper-item.scss
 * inset-inline-start: 52px) is the case: the counter paints 52px right of
 * its slot and the connector runs past the item's edge. build-set-code.mjs
 * expresses it as leading padding on a fixed-width frame that does not clip.
 */
function relInsetStartOf(raw, parentRaw) {
  if (!parentRaw || typeof raw.x !== 'number' || typeof parentRaw.x !== 'number' || typeof raw.w !== 'number') return undefined;
  if (posOf(raw) !== 'relative') return undefined;
  const c = raw.computed ?? {};
  const pc = parentRaw.computed ?? {};
  const bwL = pc.bw4?.[3] ?? 0, bwR = pc.bw4?.[1] ?? 0, padL = pc.pad?.[3] ?? 0, padR = pc.pad?.[1] ?? 0;
  const left = parentRaw.x + bwL + padL;
  const innerW = (parentRaw.w ?? 0) - bwL - bwR - padL - padR;
  const m = Array.isArray(c.margin) && c.margin.length === 4 ? c.margin.map((v) => Number(v) || 0) : [0, 0, 0, 0];
  if ((c.marginAuto ?? []).some((s) => s === 'left' || s === 'right')) return undefined;
  const flexColumn = (pc.display === 'flex' || pc.display === 'inline-flex') && /^column$/.test(String(pc.dir ?? '')) && !pc.wrap;
  const blockFlow = pc.display === 'block' || pc.display === 'flow-root' || pc.display === 'list-item';
  let slot;
  if (flexColumn) {
    const a = c.alignSelf ?? pc.align ?? 'normal';
    if (START_EDGE_ALIGN.has(a)) slot = left + m[3];
    else if (a === 'center' && !m[1] && !m[3]) slot = left + (innerW - raw.w) / 2;
    else if ((a === 'flex-end' || a === 'end' || a === 'self-end') && !m[1]) slot = left + innerW - raw.w;
    else return undefined;
  } else if (blockFlow && BLOCK_LEVEL_DISPLAY.has(c.display)) {
    slot = left + m[3];
  } else return undefined;
  const dx = raw.x - slot;
  return Math.abs(dx) > 1 ? Math.round(dx * 10) / 10 : undefined;
}

/** Main-axis alignments that leave a flex column's items packed at the start
 * (free space, if any, sits after the last item), so an item's y is decided
 * by the items, gaps and margins before it alone. */
const START_MAIN_JUSTIFY = new Set(['normal', 'flex-start', 'start', 'stretch']);
const OUT_OF_FLOW_POS = new Set(['absolute', 'fixed']);

/** A measured node's EFFECTIVE position (2026-11-29, repair-al-toast). A nested
 * component's node is its INNER root, but the box its parent lays out is the HOST:
 * when the host is out of flow, measure-lib boundary() records it as `hostPos`, and
 * that wins over the inner root's own `pos` (al-toast's close al-button is
 * position:absolute; its inner <button> measures position:relative). Every in-flow
 * test below reads this, never `computed.pos` directly. Rows measured before the
 * fact existed carry no hostPos, so they read exactly as before. */
function posOf(raw) {
  return OUT_OF_FLOW_POS.has(raw?.hostPos) ? raw.hostPos : raw?.computed?.pos;
}

/**
 * DERIVED leading BLOCK inset (2026-11-29, gen-al-stat): the block-axis
 * sibling of insetStartOf. How much further an in-flow box sits from what
 * precedes it in its parent than the parent's own gap accounts for: measured
 * from the previous in-flow sibling's bottom edge, or, for the first one,
 * from the parent's content-box top (y plus border-top and padding-top).
 * In CSS that space can be nothing but margin: this box's
 * margin-block-start, the previous sibling's margin-block-end, or the two
 * collapsed in block flow. Which side authored it does not change the
 * canvas; the space between the two boxes is the fact.
 *
 * Recorded ONLY where the y geometry can mean nothing else: the box is
 * position:static; the parent stacks its children top-down from the start
 * edge, i.e. a non-wrapping flex `column` (not column-reverse) whose
 * justify-content packs items at the start, or block flow whose in-flow
 * children are ALL block-level (inline content is placed by line boxes, not
 * margins); every in-flow sibling is static with a measured box (a relative
 * offset would read as margin); and the parent has no text of its own and
 * no synthetic slotted-text child (measure-lib boxes slotted text by its
 * Range, the glyph extent inside the line box, so that y is half-leading,
 * not a box edge: 2px on every heading and label). A flex parent's gap is
 * subtracted only when its authored row and column gaps agree (measure-lib
 * records the column gap). Over 1px only. Before this the fact was measured
 * and dropped, so al-stat's change line (margin-block-start:
 * var(--al-theme-space-sm), stat.scss) built 12px tight under the label and
 * every variant 12px short. build-set-code.mjs adds it to the frame's top
 * padding when the box paints nothing in any state and binds no top padding,
 * and names `block-inset-unexpressed:<name>:<px>` everywhere else.
 */
function insetBlockStartOf(raw, parentRaw) {
  if (!parentRaw || typeof raw.y !== 'number' || typeof parentRaw.y !== 'number') return undefined;
  const c = raw.computed ?? {};
  const pc = parentRaw.computed ?? {};
  if ((posOf(raw) ?? 'static') !== 'static' || parentRaw.text) return undefined;
  const flexColumn = (pc.display === 'flex' || pc.display === 'inline-flex') && pc.dir === 'column' && !pc.wrap
    && START_MAIN_JUSTIFY.has(pc.justify ?? 'normal');
  const blockFlow = pc.display === 'block' || pc.display === 'flow-root' || pc.display === 'list-item';
  if (!flexColumn && !blockFlow) return undefined;
  const kids = (parentRaw.kids ?? []).filter(Boolean);
  if (kids.some((k) => k.slotted && k.text && !(k.kids ?? []).length)) return undefined;
  const inFlow = kids.filter((k) => !OUT_OF_FLOW_POS.has(posOf(k)));
  if (inFlow.some((k) => (posOf(k) ?? 'static') !== 'static' || k.computed?.display === 'contents'
    || typeof k.y !== 'number' || typeof k.h !== 'number')) return undefined;
  if (blockFlow && inFlow.some((k) => !BLOCK_LEVEL_DISPLAY.has(k.computed?.display))) return undefined;
  let gap = 0;
  if (flexColumn) {
    const a = parentRaw.authored ?? {};
    if ((a['row-gap'] ?? null) !== (a['column-gap'] ?? null)) return undefined;
    gap = Number(pc.gap) || 0;
  }
  const i = inFlow.indexOf(raw);
  if (i === -1) return undefined;
  const before = i === 0
    ? parentRaw.y + (pc.bw4?.[0] ?? 0) + (pc.pad?.[0] ?? 0)
    : inFlow[i - 1].y + inFlow[i - 1].h + gap;
  const inset = raw.y - before;
  return inset > 1 ? Math.round(inset * 10) / 10 : undefined;
}

/**
 * MEASURED MARGIN (2026-11-29, margin-rule): the box's used margins in CSS px,
 * [top, right, bottom, left], as measure-lib.js marginFacts records them (logical
 * margin-block / margin-inline longhands and shorthands folded onto physical sides,
 * LTR; a nested component's node carries its HOST's margin). Their tokens ride in the
 * node's `tokens` map under the physical longhand (margin-top, ...), recorded only
 * where the winning declaration is a single var() that resolves to the used px.
 *
 * Carried ONLY for an in-flow box below the anatomy root, in component contracts
 * (ctx.insets, the same opt-in as the derived insets): an absolute/fixed box's margin
 * only offsets it from its inset position (every sr-only label's -1px clip margin,
 * the checkbox mark's auto centring), the root's margin lies outside the component's
 * own set, and the page lane recovers its spacing from geometry. Rounded to 0.1px
 * like box; absent when all four sides round to 0.
 *
 * Before this the margin was never measured, so it never reached Figma: al-alert's
 * status icon (margin-inline-end: var(--al-theme-space)) abutted its message, and
 * al-stat's change line (margin-block-start: var(--al-theme-space-sm)) sat 12px tight.
 * The geometry-derived insets above recovered the px but not the token, and only on
 * a leading edge. build-set-code.mjs translates the margins to auto layout.
 */
function marginOf(raw, ctx, isRoot) {
  if (!ctx?.insets || isRoot) return undefined;
  const c = raw.computed ?? {};
  if (OUT_OF_FLOW_POS.has(posOf(raw))) return undefined;
  const m = c.margin;
  if (!Array.isArray(m) || m.length !== 4) return undefined;
  const px = m.map((v) => Math.round(Number(v) * 10) / 10 || 0);
  return px.some((v) => v !== 0) ? px : undefined;
}

/**
 * CURATED ABSOLUTE OVERLAY (2026-11-29, gen-al-avatar): the measured offset of
 * a position:absolute (or fixed) node from its parent's box, recorded ONLY
 * for a node whose class list carries a token the component's figma.gen.json
 * `absoluteOverlays` curation names. FIGMA-CLEANLINESS rule 5 allows absolute
 * positioning for TRUE overlays only, and whether a measured absolute node is
 * one is a judgment the facts cannot make (an input's icon slots and a
 * checkbox's custom box are absolute in CSS too, yet sit in flow on canvas),
 * so the curation selects and the measurement supplies the number:
 * measure-lib records every node's x/y relative to the case root, so the
 * offset is the child's x/y minus the parent's. derive-ops passes `absPos`
 * through and build-set-code.mjs places the node with layoutPositioning
 * ABSOLUTE at it. al-avatar's status dot (bottom:0; right:0) is the case: in
 * flow it sat beside the initials instead of on the circle's corner.
 *
 * CONTAINING BLOCK, HOSTS, ANCHORS (2026-11-29, repair-al-toast). Three facts
 * the parent-relative offset could not carry, found on al-toast's close button
 * (toast.scss .al-c-toast__close-button: position absolute, inset-inline-end and
 * inset-block-start var(--al-theme-space-xxs); toast.ts renders it inside
 * .al-c-toast__wrapper, but the wrapper is static and the toast root is
 * position:relative):
 *   1. The offset is measured from the CONTAINING BLOCK, the nearest positioned
 *      ancestor in `chain` (a fixed box: the outermost measured box, standing in
 *      for the viewport; nothing positioned: the anatomy root). `up` says how many
 *      anatomy levels above the parent that is (absent: the parent itself), and
 *      build-set-code.mjs places the node in that ancestor's frame, where Figma's
 *      constraints then hold it the way CSS does. Before, the X would have sat in
 *      the 172px wrapper at x 180, outside it, and stayed there when a toast
 *      instance was stretched.
 *   2. A nested component positioned by its composite is its out-of-flow HOST
 *      (measure-lib hostPos), selected by the host's class (hostAttrs.class) and
 *      placed at the host's box: the inner root carries neither.
 *   3. `inset`: the sides the box's insets anchor (measure-lib computed.inset /
 *      hostInset), each as the measured distance from that edge of the containing
 *      block's box (geometry, so a border is included the way Figma counts it).
 *      Absent when nothing anchors it or it was measured before the fact existed;
 *      the box then keeps its offset from the top-left, as before.
 * al-avatar's dot sits directly in its relative root, so its offset is unchanged.
 */
function overlayOffsetOf(raw, parentRaw, ctx, isRoot, chain) {
  if (isRoot || !parentRaw || !ctx?.overlays?.size) return undefined;
  const pos = posOf(raw);
  if (pos !== 'absolute' && pos !== 'fixed') return undefined;
  const host = OUT_OF_FLOW_POS.has(raw.hostPos);
  const classes = String(raw.cls ?? '').split(/\s+/)
    .concat(host ? String(raw.hostAttrs?.class ?? '').split(/\s+/) : []);
  const hit = classes.find((c) => c && ctx.overlays.has(c));
  if (!hit) return undefined;
  const box = host && raw.hostBox ? raw.hostBox : raw;
  const anc = chain?.length ? chain : [parentRaw];
  let ci = anc.length - 1;
  if (pos === 'fixed') ci = 0;
  else while (ci > 0 && (posOf(anc[ci]) ?? 'static') === 'static') ci--;
  const cb = anc[ci];
  if (![box.x, box.y, cb.x, cb.y].every((n) => typeof n === 'number')) return undefined;
  ctx.overlaysMatched?.add(hit);
  const r1 = (n) => Math.round(n * 10) / 10;
  const x = r1(box.x - cb.x);
  const y = r1(box.y - cb.y);
  const sides = host ? raw.hostInset : raw.computed?.inset;
  let inset;
  if (Array.isArray(sides) && sides.length && [box.w, box.h, cb.w, cb.h].every((n) => typeof n === 'number')) {
    const dist = { top: y, right: r1(cb.x + cb.w - (box.x + box.w)), bottom: r1(cb.y + cb.h - (box.y + box.h)), left: x };
    inset = {};
    for (const s of ['top', 'right', 'bottom', 'left']) if (sides.includes(s)) inset[s] = dist[s];
  }
  const up = anc.length - 1 - ci;
  return { x, y, ...(up ? { up } : {}), ...(inset ? { inset } : {}) };
}

/**
 * LITERAL PADDING (2026-11-29, repair-al-toast): the box's used padding in CSS
 * px, [top, right, bottom, left] rounded to 0.1, recorded on a box of a
 * component contract (ctx.insets) when a non-zero side has no padding token that
 * names a Figma variable: a literal length (al-toast's dismissible root,
 * `padding-inline-end: 44px`, the room its absolute close button takes,
 * toast.scss .al-c-toast.al-is-dismissible) or anything else no variable can
 * bind. Padding was carried only as tokens, so such a side never reached Figma:
 * the dismissible toast lost the 44px and its X had nowhere to go but the flow.
 * build-set-code.mjs applies padPx per side only where no token binds that side
 * (the same rule the page lane's padPx has always had). Sides a token covers are
 * recorded too, as the used px, so the array is the whole box fact.
 */
/**
 * TEXT FACTS (2026-11-30, gen-al-calendar). text-align and text-transform
 * inherit, so the value is the nearest authored one up the chain; a th or
 * button with none takes the UA's center. textAlignOf is recorded only where
 * it moves something: on a non-flex, non-grid box that holds text or only
 * inline-level children (the calendar's day numbers and weekday labels sat
 * top-left of their cells). blockCenterOf: a non-flex button centres its
 * content vertically (UA). literalRadiusOf: used corner radii in px where no
 * radius token binds a Figma variable ('50%' resolves against the box: the
 * day circles drew square).
 */
const UA_CENTER_TAGS = new Set(['th', 'button']);
const INLINE_LEVEL = new Set(['inline', 'inline-block', 'inline-flex', 'inline-grid', 'inline-table']);
const NON_FLOW_DISPLAY = /^(inline-)?(flex|grid)$/;
function inheritedTextFact(raw, ancestors, prop) {
  const chain = [...ancestors, raw];
  for (let i = chain.length - 1; i >= 0; i--) {
    const v = chain[i].authored?.[prop];
    if (v && !['inherit', 'unset', 'initial', 'revert'].includes(v)) return v;
    if (prop === 'text-align' && UA_CENTER_TAGS.has(chain[i].tag)) return 'center';
  }
  return null;
}
function textAlignOf(raw, ctx, ancestors) {
  if (!ctx?.insets || ctx.inComponent || NON_FLOW_DISPLAY.test(raw.computed?.display ?? '')) return undefined;
  const v = inheritedTextFact(raw, ancestors, 'text-align');
  const out = v === 'center' ? 'center' : (v === 'right' || v === 'end') ? 'end' : undefined;
  if (raw.text || raw.ownText) return out;
  const inFlow = (raw.kids ?? []).filter((k) => k && !OUT_OF_FLOW_POS.has(posOf(k)));
  if (!inFlow.length || !inFlow.every((k) => INLINE_LEVEL.has(k.computed?.display))) return undefined;
  if (out) return out;
  // text-align is not in measure-lib's authored list, so an inherited value
  // (calendar.scss sets it on the table container) is read off the geometry:
  // the inline line's free space split evenly (center) or all leading (end).
  const pc = raw.computed ?? {};
  if (![raw.x, raw.w, ...inFlow.flatMap((k) => [k.x, k.w])].every((n) => typeof n === 'number')) return undefined;
  const left = Math.min(...inFlow.map((k) => k.x)) - raw.x - (pc.bw4?.[3] ?? 0) - (pc.pad?.[3] ?? 0);
  const right = raw.x + raw.w - (pc.bw4?.[1] ?? 0) - (pc.pad?.[1] ?? 0) - Math.max(...inFlow.map((k) => k.x + k.w));
  if (left > 1 && right > 1 && Math.abs(left - right) <= 1) return 'center';
  if (left > 1 && right <= 1 && right >= -0.5) return 'end';
  return undefined;
}
/**
 * INLINE FLOW (2026-11-30, gen-al-command-palette): a non-flex, non-grid box on ONE
 * line whose in-flow children are all inline-level, with own text or 2+ children,
 * lays them out in a row (the palette footer's "<kbd>Esc</kbd> to close" stacked
 * kbd over text). ownTextAfter: its own text follows the children (the first child
 * starts at the content edge of a start-aligned line).
 */
function inlineFlowOf(raw, ctx, ancestors) {
  if (!ctx?.insets || ctx.inComponent || NON_FLOW_DISPLAY.test(raw.computed?.display ?? '')) return undefined;
  // SVG children are placed by their geometry, not by inline flow.
  if (raw.svg || ['svg', 'g'].includes(raw.tag)) return undefined;
  const inFlow = (raw.kids ?? []).filter((k) => k && !OUT_OF_FLOW_POS.has(posOf(k)));
  if (!inFlow.length || !inFlow.every((k) => INLINE_LEVEL.has(k.computed?.display))) return undefined;
  if (!raw.ownText && inFlow.length < 2) return undefined;
  const lh = raw.computed?.lh;
  if (typeof lh !== 'number' || typeof raw.h !== 'number' || raw.h >= lh * 1.5) return undefined;
  const pc = raw.computed ?? {};
  const contentLeft = raw.x + (pc.bw4?.[3] ?? 0) + (pc.pad?.[3] ?? 0);
  const after = !!raw.ownText && !textAlignOf(raw, ctx, ancestors)
    && Math.abs(Math.min(...inFlow.map((k) => k.x)) - contentLeft) <= 1;
  return { ownTextAfter: after };
}
function blockCenterOf(raw, ctx) {
  if (!ctx?.insets || ctx.inComponent || raw.tag !== 'button' || NON_FLOW_DISPLAY.test(raw.computed?.display ?? '')) return undefined;
  return (raw.text || raw.ownText || (raw.kids ?? []).length) ? true : undefined;
}
const TEXT_CASES = { uppercase: 'UPPER', lowercase: 'LOWER', capitalize: 'TITLE' };
function textCaseOf(raw, ctx, ancestors) {
  if (!ctx?.insets || ctx.inComponent || !(raw.text || raw.ownText)) return undefined;
  return TEXT_CASES[inheritedTextFact(raw, ancestors, 'text-transform')] ?? undefined;
}
function literalRadiusOf(raw, ctx, tokens) {
  if (!ctx?.insets || ctx.inComponent) return undefined;
  const r = raw.computed?.r;
  if (!Array.isArray(r) || r.length !== 4) return undefined;
  if (Object.keys(tokens).some((k) => /radius/.test(k) && tokens[k]?.figma)) return undefined;
  const side = Math.min(Number(raw.w) || 0, Number(raw.h) || 0);
  const px = r.map((v) => {
    const s = String(v);
    const n = parseFloat(s) || 0;
    return Math.round(Math.min(/%$/.test(s.trim()) ? (n / 100) * side : n, side / 2) * 10) / 10;
  });
  return px.some((v) => v > 0) ? px : undefined;
}

function literalPaddingOf(raw, ctx, tokens) {
  if (!ctx?.insets) return undefined;
  const pad = raw.computed?.pad;
  if (!Array.isArray(pad) || pad.length !== 4) return undefined;
  const px = pad.map((v) => Math.round(Number(v) * 10) / 10 || 0);
  const bound = (side) => !!(tokens[`padding-${side}`]?.figma || tokens.padding?.figma);
  return ['top', 'right', 'bottom', 'left'].some((side, i) => px[i] > 0 && !bound(side)) ? px : undefined;
}

/**
 * RENDERS (2026-11-30, gen-fixes): which public API a measured node draws.
 * The measurement plan (scripts/figma-atoms/plan.mjs, committed) records what
 * each case set: its attributes and its slotted content. A text leaf whose copy
 * equals exactly ONE string prop's attribute value in that case shows that prop
 * (al-stat's "12%" is `delta`); a node measured as slotted content (measure-lib
 * `slotted`) is that slot's when the plan put exactly that content there (a
 * text leaf by its copy; a component by its slot attribute, or by the default
 * slot's markup naming its tag, since fallback content also arrives slotted).
 * Only outside nested components (their copy is their own API), and only for
 * declared props and slots. Anything ambiguous carries no key. Before this the
 * contract could not say which node is which prop, so every generated text
 * layer was named 'Label' and an unrepresented prop or slot was invisible.
 */
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** tag -> Map(case id -> plan case) for one project, scoped like project-scope.mjs
 * scopePlan (a brand-only entry needs the brand layer; a base-only entry yields to
 * a brand tag that supersedes it). Plan cases that disagree on attrs or slots for
 * one case id map to null: ambiguous, so nothing is claimed. */
const planCasesCache = new Map();
function planCasesFor(tag, project) {
  const brand = project?.resolved?.brandLibrary ?? null;
  const key = project?.id ?? '';
  if (!planCasesCache.has(key)) {
    const byTag = new Map();
    for (const entry of PLAN) {
      if (entry.skip || (entry.brandOnly && !brand) || (entry.baseOnly && brand?.supersedes?.[entry.tag])) continue;
      const byId = byTag.get(entry.key) ?? new Map();
      for (const c of entry.cases ?? []) {
        const facts = { attrs: c.attrs ?? {}, slots: c.slots ?? [] };
        const prev = byId.get(c.id);
        byId.set(c.id, prev === undefined || JSON.stringify(prev) === JSON.stringify(facts) ? facts : null);
      }
      byTag.set(entry.key, byId);
    }
    planCasesCache.set(key, byTag);
  }
  return planCasesCache.get(key).get(tag) ?? new Map();
}

/** One case's lookup tables for rendersOf, or null when the plan has no such case. */
function rendersIndexFor(planCase, props, slots) {
  if (!planCase) return null;
  const add = (map, k, v) => { if (k) map.set(k, [...(map.get(k) ?? []), v]); };
  const stringProps = new Map(props.filter((p) => p.type === 'string')
    .map((p) => [String(p.bindings?.code?.attribute ?? p.name).toLowerCase(), p.name]));
  const byValue = new Map();
  for (const [attr, value] of Object.entries(planCase.attrs)) {
    const name = typeof value === 'string' ? stringProps.get(attr.toLowerCase()) : null;
    if (name) add(byValue, squash(value), name);
  }
  const declared = new Set(slots.map((s) => s.name));
  const slotText = new Map();
  const defaultTags = new Set();
  for (const s of planCase.slots) {
    const name = s.name ?? '';
    const html = String(s.html ?? '');
    if (!declared.has(name)) continue;
    if (!s.el && !/[<>]/.test(html)) add(slotText, squash(html), name);
    if (!name) for (const m of html.matchAll(/<(al-[a-z0-9-]+)/g)) defaultTags.add(m[1]);
  }
  return { byValue, slotText, defaultTags, declared };
}

function rendersOf(raw, ctx, isRoot, component) {
  const idx = ctx?.renders;
  if (isRoot || !idx || ctx.inComponent) return undefined;
  if (component) {
    if (!raw.slotted) return undefined;
    const slot = raw.hostAttrs?.slot;
    if (typeof slot === 'string') return idx.declared.has(slot) ? { slot } : undefined;
    return idx.declared.has('') && idx.defaultTags.has(raw.host) ? { slot: '' } : undefined;
  }
  if (!raw.text || (raw.kids ?? []).length) return undefined;
  const props = idx.byValue.get(squash(raw.text));
  if (props?.length === 1) return { prop: props[0] };
  const slots = raw.slotted ? idx.slotText.get(squash(raw.text)) : null;
  if (slots?.length === 1) return { slot: slots[0] };
  return undefined;
}

/** Raw measured `root` node -> the contract's anatomyNode shape
 * (tag/cls/component?/layout/tokens/children). `ctx` carries the component's
 * own base name plus the project's known component names; `isRoot` guards the
 * anatomy root (path "0" IS this contract's component — never annotated).
 * `parentRaw` is the raw parent, for facts a box has only relative to it
 * (`layout.insetStart`, derived only when `ctx.insets` opts in: the
 * component contracts do; the page lane recovers its own margins). `chain` is
 * every raw ancestor, root first and `parentRaw` last (an absolute overlay's
 * containing block, see overlayOffsetOf); a caller that passes only
 * `parentRaw` gets [parentRaw]. */
export function buildAnatomyNode(raw, ctx, isRoot = false, parentRaw = null, chain = null) {
  const ancestors = chain ?? (parentRaw ? [parentRaw] : []);
  const computed = raw.computed ?? {};
  // Present only on an in-flow, non-root box of a component contract (see marginOf).
  const margin = marginOf(raw, ctx, isRoot);
  const MARGIN_SIDES = ['top', 'right', 'bottom', 'left'];
  const marginAuto = margin ? MARGIN_SIDES.filter((s, i) => margin[i] !== 0 && (computed.marginAuto ?? []).includes(s)) : [];
  const layoutEntries = Object.entries({
    display: computed.display,
    // `direction` is flex-direction and is ONLY meaningful when `display` is
    // flex/inline-flex — it computes to 'row' on every other element. Kept
    // verbatim (dropping it would invalidate every existing contract), but
    // consumers MUST gate on `display`; see layoutAxisFor in build-set-code.mjs.
    direction: computed.dir,
    align: computed.align,
    justify: computed.justify,
    // Present only when the node genuinely wraps (measure-lib nulls 'nowrap').
    wrap: computed.wrap,
    // Present only when the node genuinely grows (measure-lib nulls 0).
    grow: computed.grow,
    // Present only when the child overrides its parent's cross-axis
    // alignment (measure-lib nulls 'auto'/'normal').
    alignSelf: computed.alignSelf,
    // Present only on a flex/grid item with a non-zero `order` (measure-lib
    // nulls 0). The children stay in DOM order; build-set-code.mjs reorders
    // the built frames of a flex parent by it.
    order: computed.order ?? undefined,
    // Present only when the box clips: computed [overflow-x, overflow-y],
    // measure-lib nulls visible/visible. build-set-code.mjs sets clipsContent
    // from it (hidden/clip/auto/scroll on either axis) and nowhere else.
    overflow: computed.overflow ?? undefined,
    fillInline: raw.authored?.width === '100%' || raw.authored?.['inline-size'] === '100%' || undefined,
    // Present only on an in-flow box measured >1px in from its parent's
    // start edge (see insetStartOf).
    insetStart: ctx?.insets && !isRoot ? insetStartOf(raw, parentRaw) : undefined,
    // Present only on an in-flow box measured >1px further from what precedes
    // it than its parent's gap (see insetBlockStartOf).
    insetBlockStart: ctx?.insets && !isRoot ? insetBlockStartOf(raw, parentRaw) : undefined,
    // Present only on a position:relative box painted >1px off its layout
    // slot along the inline axis (see relInsetStartOf).
    relInsetStart: ctx?.insets && !isRoot ? relInsetStartOf(raw, parentRaw) : undefined,
    // The box's measured margins, [top, right, bottom, left] px (see marginOf),
    // and the sides whose declaration is `auto` (absorbed free space, not a
    // spacing value).
    margin,
    marginAuto: marginAuto.length ? marginAuto : undefined,
    // Present only where inherited/UA text-align or a button's UA vertical
    // centring moves something (see textAlignOf, blockCenterOf).
    textAlign: textAlignOf(raw, ctx, ancestors),
    blockCenter: blockCenterOf(raw, ctx),
  }).filter(([, v]) => v);
  const layout = layoutEntries.length ? Object.fromEntries(layoutEntries) : null;

  // A margin token is kept only beside the margin it binds (an out-of-flow box,
  // the root and the page lane carry neither).
  const tokenEntries = Object.entries(raw.tokens ?? {})
    .filter(([cssProp]) => !cssProp.startsWith('margin-') || (margin && margin[MARGIN_SIDES.indexOf(cssProp.slice(7))]))
    .sort(([a], [b]) => a.localeCompare(b));
  const tokens = Object.fromEntries(tokenEntries.map(([cssProp, suffix]) => [cssProp, tokenBindingFor(suffix)]));

  // Nested-component annotation (spec 2026-08-26-contract-coverage…):
  // measured anatomy flattens shadow boundaries, so a nested al-checkbox
  // renders as `div.al-c-checkbox ...` — its own BEM BLOCK class as a whole
  // class token (modifiers are separate tokens, `al-c-checkbox--x`; element
  // classes `al-c-checkbox__y` never match a bare block). A node whose class
  // list carries ANOTHER known component's block class IS that component's
  // root — recorded so a generator places an INSTANCE of that component's
  // set here instead of rebuilding the subtree as raw frames. The anatomy
  // root itself (this contract's own component) is never annotated.
  let component;
  if (!isRoot && ctx && raw.cls) {
    for (const token of String(raw.cls).split(/\s+/)) {
      const m = /^al-c-([a-z][a-z-]*)$/.exec(token);
      if (m && m[1] !== ctx.selfBase && ctx.knownNames.has(m[1])) { component = `al-${m[1]}`; break; }
    }
  }

  // Spec 2026-08-26-contract-coverage… (Checkbox walkthrough): the raw
  // measurement has ALWAYS carried per-node text and w/h — the contract just
  // never kept them. `text` is the node's real rendered copy (the '/'
  // separator, 'Checkbox label'); `box` is the measured size, rounded to
  // 0.1px for byte-stable serialization — see the schema's own notes on the
  // deliberate revision of the T12-era no-pixel-geometry rule.
  const round1 = (n) => Math.round(Number(n) * 10) / 10;
  // A mixed shorthand such as `padding: 0 var(--space-xs)` has only one
  // token, but that token does not apply to all four sides. Expanded
  // longhands retain the real bindings; zero sides must stay zero.
  if (computed.pad?.some(value => value === 0)) delete tokens.padding;
  // Present only on a curated overlay (see overlayOffsetOf).
  const absPos = overlayOffsetOf(raw, parentRaw, ctx, isRoot, ancestors);
  // Present only where a non-zero padding side has no Figma-bound token (see literalPaddingOf).
  const padPx = literalPaddingOf(raw, ctx, tokens);
  const radPx = literalRadiusOf(raw, ctx, tokens);
  const textCase = textCaseOf(raw, ctx, ancestors);
  const inlineFlow = inlineFlowOf(raw, ctx, ancestors);
  const nodeText = raw.text || (ctx?.insets && !ctx.inComponent ? raw.ownText : null);
  // Present only where the node positively draws a prop or a slot (see rendersOf).
  const renders = rendersOf(raw, ctx, isRoot, component);
  // A nested component's internals render ITS API, never this contract's (the
  // arrangement primitive excepted: it has no set, so its content is ours).
  const kidCtx = component && ctx && !ctx.inComponent && !ARRANGEMENT_PRIMITIVES.includes(component)
    ? { ...ctx, inComponent: true } : ctx;

  return {
    tag: raw.tag,
    cls: raw.cls ?? null,
    ...(component ? { component } : {}),
    ...(renders ? { renders } : {}),
    // visibility:hidden but in flow: the box is reserved, nothing is painted
    // (measure-lib records no tokens or text for it, and no border here).
    ...(raw.spacer ? { spacer: true } : {}),
    // A mixed-content node's own text run (measure-lib ownText: "June 2026"
    // beside the month chevron) is its text too; it was measured and dropped.
    ...(nodeText ? { text: String(nodeText).slice(0, 300) } : {}),
    // The text is an empty input's placeholder (measure-lib placeholderFact).
    ...(nodeText && raw.placeholder ? { placeholder: true } : {}),
    ...(nodeText && computed.fs ? { fsPx: computed.fs, lhPx: computed.lh, ffCss: computed.ff, fwCss: String(computed.fw) } : {}),
    ...(textCase ? { textCase } : {}),
    ...(inlineFlow ? { inlineFlow: true, ...(inlineFlow.ownTextAfter ? { ownTextAfter: true } : {}) } : {}),
    ...(radPx ? { radPx } : {}),
    ...(!raw.slotted && !raw.spacer && computed.bw4?.some(w => w > 0) ? { bw4: computed.bw4 } : {}),
    ...(raw.w !== undefined && raw.h !== undefined ? { box: { w: round1(raw.w), h: round1(raw.h) } } : {}),
    ...(absPos ? { absPos } : {}),
    ...(padPx ? { padPx } : {}),
    ...(raw.gradients?.length ? { gradients: raw.gradients.map(gradientFact) } : {}),
    ...(raw.shadow?.length ? { shadow: raw.shadow } : {}),
    ...(raw.svg ? { svg: svgFact(raw.svg) } : {}),
    layout,
    tokens,
    children: (raw.kids ?? []).map((kid) => buildAnatomyNode(kid, kidCtx, false, raw, [...ancestors, raw])),
  };
}

/** Flatten a raw measured node tree into path -> raw tokens map ("0" = root, "0.1" = 2nd child, ...). */
function flattenRawTokens(raw, path, out) {
  out.set(path, raw.tokens ?? {});
  (raw.kids ?? []).forEach((kid, i) => flattenRawTokens(kid, `${path}.${i}`, out));
}


/** The component's own figma.gen.json `anatomyCase` curation (spec
 * 2026-08-26-contract-coverage…) — which measured case to sample anatomy
 * from. Read straight from the component's source dir (committed,
 * deterministic); absent file/key -> null (alphabetical-first rule). */
function preferredAnatomyCase({ component, origin, project }) {
  const root = origin === 'brand' ? project.resolved.brandLibrary?.root : project.resolved.libraryRoot;
  if (!root) return null;
  const p = join(root, dirname(component.modulePath), 'figma.gen.json');
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8')).anatomyCase ?? null;
  } catch {
    return null;
  }
}

/** The component's own figma.gen.json `absoluteOverlays` curation
 * (2026-11-29): the class tokens of measured position:absolute nodes that are
 * TRUE overlays (see overlayOffsetOf). Read the same way as anatomyCase;
 * absent file/key -> an empty set (every absolute node stays in flow). */
function curatedOverlayClasses({ component, origin, project }) {
  const root = origin === 'brand' ? project.resolved.brandLibrary?.root : project.resolved.libraryRoot;
  if (!root) return new Set();
  const p = join(root, dirname(component.modulePath), 'figma.gen.json');
  if (!existsSync(p)) return new Set();
  try {
    const list = JSON.parse(readFileSync(p, 'utf8')).absoluteOverlays;
    return new Set(Array.isArray(list) ? list.filter((c) => typeof c === 'string' && c) : []);
  } catch {
    return new Set();
  }
}

/**
 * Best-effort anatomy for one tag: sample the alphabetically-first `case` in
 * the default-state array (or the case the component's figma.gen.json
 * `anatomyCase` names — see preferredAnatomyCase), then diff the SAME case's
 * root-token maps across the other 4 measured states to build
 * `stateOverrides` (root path only — see README § Deviations).
 */
function buildAnatomy(measuredSpec, tag, ctx) {
  if (!measuredSpec) return { anatomy: null, anatomySource: 'unavailable', anatomyCase: null, measuredStates: [] };

  const defaultEntries = (measuredSpec.default ?? []).filter((e) => e.tag === tag && e.root);
  if (!defaultEntries.length) return { anatomy: null, anatomySource: 'unavailable', anatomyCase: null, measuredStates: [] };

  // Case selection (spec 2026-08-26-contract-coverage…, found on al-badge):
  // alphabetical-first sampled "Variant=danger,Shape=dot" — the DOT form —
  // so every generated Badge rendered as a dot, not a label. A component may
  // curate its preferred sample in its own figma.gen.json (`anatomyCase`,
  // exact case string — committed source, so derivation stays deterministic
  // and --check-drift-safe); otherwise the old alphabetical-first rule holds.
  const sortedEntries = defaultEntries.slice().sort((a, b) => a.case.localeCompare(b.case));
  const sampled = (ctx?.preferredCase && sortedEntries.find((e) => e.case === ctx.preferredCase)) || sortedEntries[0];
  // A curated anatomyCase that names no measured case (a plan edit renamed the
  // case ids) used to fall back to alphabetical-first without a word.
  if (ctx?.preferredCase && sampled.case !== ctx.preferredCase) {
    console.warn(`[contracts] ${tag}: figma.gen.json anatomyCase "${ctx.preferredCase}" names no measured case; sampled "${sampled.case}" (alphabetical-first) instead.`);
  }
  // The plan case behind each measured case: what it set, for rendersOf.
  const planCases = ctx?.contractProps ? planCasesFor(tag, ctx.project) : new Map();
  const withRenders = (e) => {
    if (ctx?.contractProps) ctx.renders = rendersIndexFor(planCases.get(e.case), ctx.contractProps, ctx.contractSlots);
    return e;
  };
  const root = buildAnatomyNode(withRenders(sampled).root, ctx, true);

  // Spec 2026-08-26-contract-coverage… (Breadcrumbs Item walkthrough): keep
  // EVERY measured default-state case's full tree, so a generator can fan a
  // case DIMENSION (Current, Separator, Shape…) out as a real variant axis
  // with each combination built from its own true structure — differences
  // between cases are structural (a separator child that only exists when
  // Separator=yes), not just token deltas, so full trees, not diffs.
  //
  // A case measured in a PINNED browser viewport (plan.mjs atom() `viewport` —
  // the organism breakpoints; measure-components.mjs stamps it on the row)
  // keeps that viewport: it is the fact derive-ops.mjs fans out as the
  // Breakpoint axis. Cases measured on the ordinary page carry no key, so
  // every other contract serializes exactly as before.
  const cases = sortedEntries.map((e) => ({ case: e.case, ...(e.viewport ? { viewport: e.viewport } : {}), root: buildAnatomyNode(withRenders(e).root, ctx, true) }));
  if (ctx) ctx.renders = null;

  // Per-state token diff of ONE measured case against its own default tree.
  // null = no state of that case was measured at all.
  const stateDiffFor = (entry) => {
    const defaultFlat = new Map();
    flattenRawTokens(entry.root, '0', defaultFlat);

    const stateOverrides = {};
    let measuredAny = false;
    for (const state of STATES) {
      const stateEntry = (measuredSpec[state] ?? []).find((e) => e.tag === tag && e.case === entry.case && e.root);
      if (!stateEntry) continue;
      measuredAny = true;
      const stateFlat = new Map();
      flattenRawTokens(stateEntry.root, '0', stateFlat);

      const diffForState = {};
      for (const [path, stateTokens] of stateFlat) {
        const defaultTokens = defaultFlat.get(path) ?? {};
        const diff = {};
        for (const [cssProp, suffix] of Object.entries(stateTokens).sort(([a], [b]) => a.localeCompare(b))) {
          if (defaultTokens[cssProp] !== suffix) diff[cssProp] = tokenBindingFor(suffix);
        }
        if (Object.keys(diff).length) diffForState[path] = diff;
      }
      if (Object.keys(diffForState).length) stateOverrides[state] = diffForState;
    }
    return measuredAny ? stateOverrides : null;
  };
  const stateOverrides = stateDiffFor(sampled) ?? {};
  // PER-CASE STATE DIFFS (2026-11-30, gen-al-time-selector-list): a case whose
  // own measured state diff differs from the sampled case's carries it, so a
  // state row is not the base case's diff pasted onto a case that restyled
  // the node (the active slot keeps its primary fill on Hover, since its
  // hover rule excludes .al-is-active).
  const baseDiffJson = JSON.stringify(stateOverrides);
  for (const c of cases) {
    if (c.case === sampled.case) continue;
    const entry = sortedEntries.find((e) => e.case === c.case);
    const own = entry ? stateDiffFor(entry) : null;
    if (own && JSON.stringify(own) !== baseDiffJson) c.stateOverrides = own;
  }

  return {
    anatomy: { root, ...(cases.length > 1 ? { cases } : {}), ...(Object.keys(stateOverrides).length ? { stateOverrides } : {}) },
    anatomySource: 'measured',
    anatomyCase: sampled.case,
    // Every state the harness RENDERED. buildContract narrows this to the states
    // that are real — see the `states` note there; the authored-SCSS signal it needs
    // is not in scope here.
    measuredStates: STATES.filter((s) => (measuredSpec[s] ?? []).some((e) => e.tag === tag)),
  };
}

/** Every `--al-*` token referenced anywhere in the anatomy tree + state overrides, deduped + sorted. */
function collectTokens(anatomy) {
  if (!anatomy) return [];
  const out = new Set();
  const walkNode = (node) => {
    for (const binding of Object.values(node.tokens ?? {})) out.add(binding.code);
    // Tokens named inside the structured paint facts are referenced too.
    for (const g of node.gradients ?? []) for (const s of g.stops ?? []) if (s.token) out.add(s.token.code);
    for (const s of node.svg?.shapes ?? []) for (const p of [s.fill, s.stroke]) if (p?.token) out.add(p.token.code);
    for (const child of node.children ?? []) walkNode(child);
  };
  walkNode(anatomy.root);
  for (const perNode of Object.values(anatomy.stateOverrides ?? {})) {
    for (const diff of Object.values(perNode)) {
      for (const binding of Object.values(diff)) out.add(binding.code);
    }
  }
  return [...out].sort();
}

// ── bindings (component-level) ─────────────────────────────────────────────

function buildCodeBindings({ component, origin, project }) {
  const workspace = origin === 'brand' ? project.resolved.brandLibrary?.workspace : project.library.workspace;
  return {
    importPath: `${workspace}/${component.modulePath}`.replace(/\\/g, '/'),
    tagName: component.tag,
    workspace,
  };
}

function buildFigmaBindings(project, manifestEntry) {
  const name = manifestEntry?.figma?.name ?? null;
  const nodeId = manifestEntry?.figma?.nodeId ?? null;
  return {
    fileKey: project.figma.fileKey,
    componentSetName: name,
    nodeId,
    url: name ? figmaNodeUrlFor(project, nodeId) : null,
  };
}

// ── semantics: rendered element (from anatomy, when measured) ─────────────

function buildSemantics(anatomy) {
  return { element: anatomy?.root?.tag ?? null, role: null };
}

// ── contract assembly for one component ────────────────────────────────────

function buildContract({ tag, component, origin, project, manifestEntry, measuredSpec }) {
  const props = buildProps(component, manifestEntry);
  const slots = buildSlots(component);
  const ctx = {
    // The public API the anatomy's `renders` facts may name (see rendersOf).
    contractProps: props,
    contractSlots: slots,
    project,
    selfBase: tag.replace(/^al-/, ''),
    knownNames: knownComponentNames(project),
    preferredCase: preferredAnatomyCase({ component, origin, project }),
    // Component contracts carry the derived leading inset (layout.insetStart).
    insets: true,
    // Curated true overlays carry their measured offset (absPos).
    overlays: curatedOverlayClasses({ component, origin, project }),
    overlaysMatched: new Set(),
  };
  const { anatomy, anatomySource, anatomyCase, measuredStates } = buildAnatomy(measuredSpec, tag, ctx);
  // A curated overlay class that matched no measured absolute node places
  // nothing: say so, rather than let the curation sit there as a silent no-op.
  for (const cls of ctx.overlays) {
    if (!ctx.overlaysMatched.has(cls)) {
      console.warn(`[contracts] ${tag}: figma.gen.json absoluteOverlays names "${cls}", but no measured position:absolute node carries that class; nothing is placed absolutely for it.`);
    }
  }
  const conditionalBindings = buildConditionalBindings({ tag, props, component, origin, project });

  /**
   * A state is real if it LOOKS different or the stylesheet AUTHORS it.
   *
   * `states` used to be every state the harness RENDERED, which is a different
   * question: the harness renders all five for every component, so a component
   * with no `:active` rule still produced an `active` entry and the contract
   * declared a state that does not exist. Measured 2026-08-31 across the whole
   * roster — 224 such phantoms. Each one reached a Figma-side agent as a
   * `[state] … missing-in-canvas` disagreement telling it to build a variant
   * that would render pixel-identical to Default (trap 11's phantom, which the
   * repair skill says to prune, not create): al-button declared `active` with
   * no `&:active` rule anywhere, al-chip declared `hover`/`active`/`disabled`
   * against a stylesheet whose only state rule is `&:focus-visible`.
   *
   * The union of two signals, because NEITHER alone is right:
   *
   *   `anatomy.stateOverrides[s]` — the measured full-tree token diff vs
   *   default, recorded only when non-empty. Necessary, but not sufficient: it
   *   is taken on the SAMPLED case only and sees only TOKEN-valued deltas, so
   *   using it alone dropped 25 states that genuinely have rules — al-tab's
   *   `active`, al-pagination-item's `hover`, al-range's `focus`, al-toggle's
   *   `disabled` and more. That over-prune was caught by auditing every dropped
   *   state against its own .scss before landing this, and is exactly why this
   *   is a union rather than the obvious one-liner.
   *
   *   `authoredStatesFor()` — every state CONVENTION the component's own .scss
   *   writes anywhere (pseudo-classes and the `.al-is-disabled` class alike), see
   *   its own note. Also not sufficient alone: a stylesheet can author a state
   *   whose only declaration has no visual effect.
   *
   * Still bounded by what was measured, so an unrendered state cannot sneak in.
   */
  const stateOverrides = (anatomy && anatomy.stateOverrides) || {};
  const authored = authoredStatesFor({ component, origin, project });
  const states = measuredStates.filter((s) => stateOverrides[s] !== undefined || authored.has(s));

  return {
    $schema: '../contract.schema.json',
    id: tag,
    name: manifestEntry?.figma?.name ?? titleCase(tag),
    version: '0.1.0',
    status: 'derived',
    description: component.description ?? '',
    semantics: buildSemantics(anatomy),
    props,
    events: buildEvents(component),
    slots,
    composition: buildComposition({ tag, component, origin, project }),
    states,
    anatomySource,
    anatomyCase,
    anatomy,
    tokens: collectTokens(anatomy),
    ...(conditionalBindings ? { conditionalBindings } : {}),
    a11y: buildA11y(component),
    bindings: {
      code: buildCodeBindings({ component, origin, project }),
      figma: buildFigmaBindings(project, manifestEntry),
    },
  };
}

// ── shared: resolve project + manifest + roster, walk tracked tags ────────

/** Everything every mode needs before it can iterate tracked tags. */
function loadContext() {
  const project = resolveProject();
  const manifest = readManifest(project);
  if (!manifest) {
    console.error(`[contracts] no parity manifest at ${project.resolved.parityManifest} — run parity:seed first.`);
    process.exit(2);
  }
  const { roster } = resolveComponentRoster(project);
  const byTag = new Map(roster.map((r) => [r.component.tag, r]));
  const measuredSpec = loadMeasuredSpec(project.resolved.figmaSyncDir);
  const outDir = join(CONTRACTS_DIR, project.id);
  const trackedTags = Object.keys(manifest.components ?? {}).sort();
  return { project, manifest, byTag, measuredSpec, outDir, trackedTags };
}

/** Derive one tag's in-memory contract, or `null` (+ a reason) when it's excluded / has no CEM record. */
function deriveOne({ tag, manifest, byTag, project, measuredSpec }) {
  const entry = manifest.components[tag];
  if (entry?.excluded) return { entry, reason: 'excluded' };
  const rosterEntry = byTag.get(tag);
  if (!rosterEntry) return { entry, reason: 'no-cem' };
  const contract = buildContract({
    tag,
    component: rosterEntry.component,
    origin: rosterEntry.origin,
    project,
    manifestEntry: entry,
    measuredSpec,
  });
  return { entry, reason: null, contract };
}

// ── --seed: bootstrap NEW components only ──────────────────────────────────

function runSeed() {
  const { project, manifest, byTag, measuredSpec, outDir, trackedTags: allTrackedTags } = loadContext();
  mkdirSync(outDir, { recursive: true });

  let trackedTags = allTrackedTags;
  if (COMPONENT) {
    if (!allTrackedTags.includes(COMPONENT)) {
      console.error(
        `[contracts] "${COMPONENT}" is not a parity-tracked component for project "${project.id}" — ` +
          `run \`pnpm run parity:seed${project.isDefault ? '' : ` --project ${project.id}`}\` first so it has a manifest entry.`,
      );
      process.exit(2);
    }
    trackedTags = [COMPONENT];
  }

  const emitted = [];
  const skippedExcluded = [];
  const skippedNoCem = [];
  const skippedExisting = [];

  for (const tag of trackedTags) {
    const { entry, reason, contract } = deriveOne({ tag, manifest, byTag, project, measuredSpec });
    if (reason === 'excluded') {
      skippedExcluded.push(tag);
      console.log(`[contracts] skip ${tag} — excluded (${entry.note ?? 'no note'})`);
      continue;
    }
    if (reason === 'no-cem') {
      skippedNoCem.push(tag);
      console.warn(`[contracts] skip ${tag} — parity-tracked but no CEM record found for project "${project.id}"`);
      continue;
    }

    const outPath = join(outDir, `${tag}.contract.json`);
    if (existsSync(outPath) && !FORCE) {
      skippedExisting.push(tag);
      console.log(`[contracts] skip ${tag} — already has a contract (editable source). Use --force to re-seed and discard hand edits.`);
      continue;
    }

    writeFileSync(outPath, JSON.stringify(contract, null, 2) + '\n', 'utf8');
    emitted.push({ tag, path: outPath, contract });
  }

  console.log(
    `[contracts] --seed ${project.id}: seeded ${emitted.length}, already-sourced ${skippedExisting.length}, excluded ${skippedExcluded.length}, no-CEM ${skippedNoCem.length} (manifest tracked ${allTrackedTags.length}${COMPONENT ? `, scoped to "${COMPONENT}"` : ''})`,
  );

  if (CHECK && !validateWithAjv(emitted)) process.exit(1);
}

// ── --check-drift: on-disk contract vs. what the repo's own sources derive ─

/** Hand-authored slot extension fields (T19, spec 2026-08-25-contract-backed-
 * figma-parity-and-generation: `slots[].figmaPlaceholder`, the real Figma
 * set's icon-instance placeholder convention) carry no derivation source at
 * all — no CEM/token-map/measure-components fact says which icon component a
 * hand-built set uses as its Slot Before/After default. Rather than add
 * `slots` wholesale to DRIFT_IGNORED_FIELDS (which would also blind
 * --check-drift to genuine CEM slot name/description changes), copy just this
 * one hand-authored field from the on-disk contract onto the freshly derived
 * slots (matched by slot name) before the two are diffed — same principle
 * `conditionalBindings` documents at the top level, one level down. Mutates
 * and returns `derived` in place; `derived` is a transient in-memory object
 * for this comparison only, never written back to disk here. */
/** The hand-authored half of `a11y`.
 *
 * `buildA11y()` derives what the CEM can see: which attributes name ARIA, and
 * the `::part()` surface. It cannot see a KEYBOARD CONTRACT — which keys the
 * component handles and what each one does lives in a `keydown` handler's
 * control flow, not in any manifest — nor the FOCUS contract, nor what a screen
 * reader announces. Those three are transcribed from the component source by
 * hand (2026-09-05), so they have no derivation source and would otherwise read
 * as drift on every run, exactly like `slots[].figmaPlaceholder` above.
 *
 * Carried forward field-by-field rather than wholesale: `ariaAttributes` and
 * `cssParts` ARE derivable and must keep drifting when the CEM changes, which
 * is the whole point of the check. Same transient, comparison-only mutation as
 * the helpers above. */
/** The authored `description`, carried forward ONLY while the CEM's is boilerplate.
 *
 * Unlike the a11y fields below, `description` HAS a derivation source: the CEM's
 * class-level description. That source is just thin — it is the bare
 * "Component: al-x" line for every component in the library, which is why
 * `contract.schema.json` says so out loud.
 *
 * So this carry-forward is CONDITIONAL, not unconditional. If the on-disk
 * contract has real prose and the CEM still yields boilerplate, keep the prose.
 * The moment someone writes a genuine class JSDoc, the CEM wins and drift
 * reports it — which is the behaviour you want, because otherwise a hand-written
 * contract description would silently outrank a better one at the source
 * forever. Authored descriptions came from the guidance YAML
 * (`apps/docs/src/content/guidance/<name>.yaml` -> `purpose`) and from class
 * JSDoc prose, 2026-09-05. */
const BOILERPLATE_DESCRIPTION = /^Component:\s*[a-z]{2}-[a-z0-9-]+$/;

function carryForwardAuthoredDescription(disk, derived) {
  if (typeof disk?.description !== 'string' || typeof derived?.description !== 'string') return derived;
  // The CEM has real prose now — it outranks whatever is on disk.
  if (!BOILERPLATE_DESCRIPTION.test(derived.description.trim())) return derived;
  const authored = disk.description.trim();
  if (!authored || BOILERPLATE_DESCRIPTION.test(authored)) return derived;
  derived.description = disk.description;
  return derived;
}

function carryForwardA11yAuthored(disk, derived) {
  if (!disk?.a11y || !derived?.a11y) return derived;
  const merged = { ...derived.a11y };
  for (const field of ['keyboard', 'focus', 'screenReader']) {
    if (field in disk.a11y) merged[field] = disk.a11y[field];
  }
  /* Rebuild in the schema's declared key order. `driftedFields()` compares with
   * `JSON.stringify`, which is ORDER-SENSITIVE, so copying the authored fields
   * on with plain assignment appends them after `cssParts` and every carried
   * contract reads as drift purely because its keys are in a different order —
   * same values, different string. */
  const ORDER = ['ariaAttributes', 'keyboard', 'focus', 'screenReader', 'cssParts'];
  derived.a11y = Object.fromEntries(ORDER.filter((k) => k in merged).map((k) => [k, merged[k]]));
  return derived;
}

function carryForwardSlotExtensions(disk, derived) {
  if (!Array.isArray(disk?.slots) || !Array.isArray(derived?.slots)) return derived;
  const diskSlotByName = new Map(disk.slots.map((s) => [s.name, s]));
  for (const slot of derived.slots) {
    const diskSlot = diskSlotByName.get(slot.name);
    if (diskSlot?.figmaPlaceholder) slot.figmaPlaceholder = diskSlot.figmaPlaceholder;
    // T23: slots[].figmaAxis — same "no derivation source exists" reasoning
    // as figmaPlaceholder above; whether a slot fans out as its own variant
    // axis is a hand-curation decision, not something CEM/token-map/
    // measure-components can observe.
    if (diskSlot?.figmaAxis) slot.figmaAxis = diskSlot.figmaAxis;
    // T27: slots[].figmaOmit — same reasoning again: whether a slot should
    // be expressed in Figma AT ALL is an opt-out decision, not a derivable
    // fact.
    if (diskSlot?.figmaOmit) slot.figmaOmit = diskSlot.figmaOmit;
    // ...and why (2026-11-30): curated prose, carried with the omit it explains.
    if (diskSlot?.figmaOmit && diskSlot.figmaOmitReason) slot.figmaOmitReason = diskSlot.figmaOmitReason;
  }
  return derived;
}

/** T23/T27: `props[].bindings.figma` hand-curated into axis mode (`axis: true`)
 * OR opted out (`omit: true`) carries no derivation source either —
 * `figmaPropBindingFor()` above derives a prop's Figma binding from the
 * manifest's cached OBSERVED digest of the REAL set (refresh-figma-digests.mjs),
 * which reports whatever the real set ACTUALLY does today (e.g. al-button's
 * real "Is Full Width" is still a BOOLEAN property, not a VARIANT axis, as of
 * T23 — see README.md § Fan-out convention for why the pilot and the real set
 * are allowed to diverge). Once a prop's on-disk `bindings.figma.axis` OR
 * `.omit` is true, the WHOLE figma binding object for that prop is hand-owned
 * (kind/property/options/omit change together as one curated unit) — carry
 * it forward wholesale, matched by prop name, same transient/comparison-only
 * mutation as carryForwardSlotExtensions above. */
function carryForwardPropAxisCuration(disk, derived, figmaContract) {
  if (!Array.isArray(disk?.props) || !Array.isArray(derived?.props)) return derived;
  const diskPropByName = new Map(disk.props.map((p) => [p.name, p]));
  for (const prop of derived.props) {
    const diskProp = diskPropByName.get(prop.name);
    if (diskProp?.bindings?.figma?.axis || diskProp?.bindings?.figma?.omit) {
      prop.bindings.figma = diskProp.bindings.figma;
      continue;
    }
    // `pairWith` (2026-08-27): the two sides deliberately use DIFFERENT names
    // for the same axis, and no normalisation can bridge them — al-divider's
    // code prop `variant` is the Figma set's `Orientation` axis, because
    // "orientation" is what a designer reads and "variant" is what the CEM
    // calls it. normKey only lowercases and strips non-alphanumerics (plus the
    // is/has prefixes in NAME_ALIAS_PREFIXES), so the pairing is UNDERIVABLE
    // and has to be curated. Only the PAIRING is hand-owned: kind and options
    // are still read from the manifest's observed digest of the real set, so
    // this can never assert a Figma axis that isn't there — if the named
    // property disappears from Figma, the binding drops to null and drift
    // reports it, exactly like an unaliased prop.
    const pairWith = diskProp?.bindings?.figma?.pairWith;
    if (pairWith) {
      const derivedFromAlias = figmaPropBindingFor(pairWith, figmaContract);
      prop.bindings.figma = derivedFromAlias ? { ...derivedFromAlias, pairWith } : null;
    }
  }
  return derived;
}

/** Field names present on either side, minus the given ignore-set, whose JSON differs. */
function driftedFields(disk, derived, ignoredFields) {
  const fields = new Set([...Object.keys(disk ?? {}), ...Object.keys(derived ?? {})]);
  const drifted = [];
  for (const field of fields) {
    if (ignoredFields.has(field)) continue;
    if (JSON.stringify(disk?.[field]) !== JSON.stringify(derived?.[field])) drifted.push(field);
  }
  return drifted;
}

function runCheckDrift() {
  const { project, manifest, byTag, measuredSpec, outDir, trackedTags } = loadContext();

  // See ANATOMY_DEPENDENT_FIELDS above — only excluded from THIS run's comparison when
  // this environment has no measured spec to derive anatomy from at all.
  const ignoredThisRun = measuredSpec
    ? DRIFT_IGNORED_FIELDS
    : new Set([...DRIFT_IGNORED_FIELDS, ...ANATOMY_DEPENDENT_FIELDS]);
  if (!measuredSpec) {
    console.log(
      `[contracts] --check-drift ${project.id}: no measured spec (spec-light.json) in this environment — ` +
        `${ANATOMY_DEPENDENT_FIELDS.join(', ')} excluded from this run's comparison ` +
        `(see .altitude/contracts/README.md "Anatomy availability is best-effort").`,
    );
  }

  let ok = 0;
  let drifted = 0;
  let missing = 0;
  let skipped = 0;

  for (const tag of trackedTags) {
    const { reason, contract: derived } = deriveOne({ tag, manifest, byTag, project, measuredSpec });
    if (reason) {
      skipped++;
      continue;
    }

    const outPath = join(outDir, `${tag}.contract.json`);
    if (!existsSync(outPath)) {
      missing++;
      console.error(`[contracts] MISSING — ${tag} has no contract on disk. Run: pnpm run contracts:seed${project.isDefault ? '' : ` --project ${project.id}`}`);
      continue;
    }

    let disk;
    try {
      disk = JSON.parse(readFileSync(outPath, 'utf8'));
    } catch (err) {
      missing++;
      console.error(`[contracts] UNREADABLE — ${tag}: ${err.message}`);
      continue;
    }

    const curated = carryForwardPropAxisCuration(
      disk,
      carryForwardSlotExtensions(disk, carryForwardA11yAuthored(disk, carryForwardAuthoredDescription(disk, derived))),
      manifest?.components?.[tag]?.figmaContract ?? null,
    );
    const fields = driftedFields(disk, curated, ignoredThisRun);
    if (fields.length) {
      drifted++;
      console.error(`[contracts] DRIFT — ${tag}: ${fields.join(', ')}`);
    } else {
      ok++;
    }
  }

  console.log(
    `[contracts] --check-drift ${project.id}: ${ok} match, ${drifted} drifted, ${missing} missing, ${skipped} skipped (excluded/no-CEM) — ${trackedTags.length} tracked.`,
  );
  if (drifted || missing) process.exit(1);
}

// ── --check-determinism: same contract inputs -> byte-identical output ────
//
// T15 (spec 2026-08-25-contract-backed-figma-parity-and-generation) — the
// "same input -> same output" leg of R7's "deterministic regeneration (same
// contract -> byte-identical ops/spec output)". Scoped to CONTRACT DERIVATION
// today: re-derives every tracked component's contract TWICE, in the same
// process, from the exact same in-memory sources (CEM, manifest, token-map,
// measured spec — nothing re-read from disk between the two derivations), and
// byte-compares the two `JSON.stringify(contract, null, 2)` serializations.
// This needs no git diff and no on-disk contract at all — it proves the
// EMITTER itself is deterministic, independent of whether the on-disk file
// has drifted (that's --check-drift's job). T12 (DONE, pilot-scoped): the
// "ops" half of the same R7 claim now runs as its own gate leg,
// `contracts:ops-determinism` (scripts/contracts/generate-figma.mjs
// --check-determinism) — see .altitude/contracts/README.md "Generating
// Figma sets from contracts (pilot)".

function runCheckDeterminism() {
  const { project, manifest, byTag, measuredSpec, trackedTags } = loadContext();

  let checked = 0;
  let mismatched = 0;
  const failedTags = [];

  for (const tag of trackedTags) {
    const first = deriveOne({ tag, manifest, byTag, project, measuredSpec });
    if (first.reason) continue; // excluded / no-cem — nothing to derive twice
    const second = deriveOne({ tag, manifest, byTag, project, measuredSpec });

    const a = JSON.stringify(first.contract, null, 2);
    const b = JSON.stringify(second.contract, null, 2);
    checked++;
    if (a !== b) {
      mismatched++;
      failedTags.push(tag);
      console.error(`[contracts] NONDETERMINISTIC — ${tag}: two in-memory derivations of the same contract produced different serialized output.`);
    }
  }

  console.log(
    `[contracts] --check-determinism ${project.id}: ${checked} checked, ${mismatched} nondeterministic` +
      `${failedTags.length ? ` (${failedTags.join(', ')})` : ''} — ${trackedTags.length} tracked.`,
  );
  if (mismatched) process.exit(1);
}

// ── --check: ajv-validate the on-disk contracts, read-only ────────────────

function runCheckOnly() {
  const project = resolveProject();
  const dir = join(CONTRACTS_DIR, project.id);
  if (!existsSync(dir)) {
    console.error(`[contracts] no contracts directory for "${project.id}" at ${relative(REPO_ROOT, dir)} — run contracts:seed first.`);
    process.exit(2);
  }
  const files = readdirSync(dir).filter((f) => f.endsWith('.contract.json')).sort();
  const loaded = files.map((f) => ({ path: join(dir, f), contract: JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
  if (!validateWithAjv(loaded)) process.exit(1);
}

// ── the one-off --adopt (T10) and --add-conditional-bindings (T18) migration
//    modes lived here until 2026-08-27 — both had already run to completion on
//    every tracked contract, so they were deleted (spec
//    parity-system-audit-remediation, R7). Their story is in
//    .altitude/contracts/DECISIONS.md; --refresh below is the general-purpose
//    successor for re-derivation with curation preserved. ──

// ── --refresh (T25): re-derive every tracked contract, curation preserved ─
//
// The general-purpose successor to the (since-deleted) one-off --adopt /
// --add-conditional-bindings migrations — see .altitude/contracts/DECISIONS.md: every DERIVED field (everything the table in README.md's "Contract
// field | Source" names) becomes exactly what a fresh derivation produces; every
// CURATED field (status, version, slots[].figmaPlaceholder, slots[].figmaAxis,
// slots[].figmaOmit (T27), axis-or-omit-mode props[].bindings.figma) is carried
// forward from disk first, using the
// SAME carryForward*() helpers --check-drift diffs against — so running --refresh
// right after a --check-drift pass with zero drift is a guaranteed no-op. Anatomy-
// dependent fields are left untouched when this environment has no measured
// spec-light.json (mirrors --check-drift's own ANATOMY_DEPENDENT_FIELDS exclusion),
// so a --refresh run on a machine without measurement data can never regress a
// contract's anatomy back to `null`/"unavailable".

function runRefresh() {
  const { project, manifest, byTag, measuredSpec, outDir, trackedTags } = loadContext();

  let refreshed = 0;
  let unchanged = 0;
  let missing = 0;
  let skipped = 0;

  for (const tag of trackedTags) {
    const { reason, contract: derived } = deriveOne({ tag, manifest, byTag, project, measuredSpec });
    if (reason) {
      skipped++;
      continue;
    }

    const outPath = join(outDir, `${tag}.contract.json`);
    if (!existsSync(outPath)) {
      missing++;
      console.error(`[contracts] MISSING — ${tag} has no contract on disk, skipping. Run --seed first.`);
      continue;
    }

    const disk = JSON.parse(readFileSync(outPath, 'utf8'));
    const merged = carryForwardPropAxisCuration(
      disk,
      carryForwardSlotExtensions(disk, carryForwardA11yAuthored(disk, carryForwardAuthoredDescription(disk, derived))),
      manifest?.components?.[tag]?.figmaContract ?? null,
    );
    merged.status = disk.status;
    merged.version = disk.version;
    if (!measuredSpec) {
      for (const field of ANATOMY_DEPENDENT_FIELDS) merged[field] = disk[field];
    }

    const nextText = JSON.stringify(merged, null, 2) + '\n';
    const diskText = JSON.stringify(disk, null, 2) + '\n';
    if (nextText === diskText) {
      unchanged++;
      continue;
    }

    writeFileSync(outPath, nextText, 'utf8');
    refreshed++;
  }

  console.log(
    `[contracts] --refresh ${project.id}${measuredSpec ? '' : ' (no measured spec — anatomy-dependent fields left as-is)'}: ` +
      `refreshed ${refreshed}, unchanged ${unchanged}, missing ${missing}, skipped ${skipped} (of ${trackedTags.length} tracked).`,
  );
}

// ── main ─────────────────────────────────────────────────────────────────

function main() {
  if (REFRESH) return runRefresh();
  if (CHECK_DRIFT) return runCheckDrift();
  if (CHECK_DETERMINISM) return runCheckDeterminism();
  if (SEED) return runSeed();
  if (CHECK) return runCheckOnly();
  console.log(USAGE);
  process.exit(1);
}

/** ajv is CommonJS; createRequire is the standard bridge from an ESM script — no new dependency, ajv is already a root devDependency (see scripts/validate-contracts.js). */
function validateWithAjv(emitted) {
  const require = createRequire(import.meta.url);
  let Ajv;
  try {
    Ajv = require('ajv');
  } catch (err) {
    console.error(`[contracts] --check requested but ajv is not resolvable: ${err.message}`);
    return false;
  }
  const ajv = new Ajv({ strict: false, allErrors: true });
  const schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
  const validate = ajv.compile(schema);

  let failures = 0;
  for (const { path, contract } of emitted) {
    const valid = validate(contract);
    if (!valid) {
      failures++;
      console.error(`[contracts] INVALID — ${relative(REPO_ROOT, path)}`);
      for (const e of validate.errors ?? []) console.error(`    ${e.instancePath || '/'}: ${e.message}`);
    }
  }
  if (failures) {
    console.error(`[contracts] --check FAILED — ${failures}/${emitted.length} contracts do not satisfy the schema.`);
    return false;
  }
  console.log(`[contracts] --check PASSED — ${emitted.length}/${emitted.length} contracts satisfy the schema.`);
  return true;
}

// Main guard (same pattern as generate-figma.mjs): running as a CLI executes
// main(); importing the module (generate-snippet.mjs imports buildAnatomyNode
// + tokenBindingFor to shape page sections into pseudo-contracts) does not.
if (import.meta.url === `file://${process.argv[1]}`.replace(/\\/g, '/') || process.argv[1]?.endsWith('emit-contracts.mjs')) {
  main();
}
