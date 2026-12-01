#!/usr/bin/env node
/**
 * build-code-connect.mjs — generate Figma **Code Connect** template files
 * (Code Connect CLI 2.x) FROM the component contracts, so Figma Dev Mode and
 * AI code generation show real Altitude markup instead of guessing at it.
 *
 * WHY IT IS GENERATED. Hand-authored `*.figma.ts` files are the norm for Code
 * Connect, and they rot exactly the way this repo's other hand-written surfaces
 * rotted (see scripts/check-mcp-docs.mjs's header). Everything Code Connect
 * needs is already a recorded fact: the contract says which Figma set a
 * component is, which prop each axis drives and what the code values are; the
 * tracked canvas projection says which properties the set really has. Deriving
 * the template from those means the Dev Mode snippet cannot disagree with the
 * set it is attached to without `--check` saying so.
 *
 * WHAT IT READS (all tracked, so CI re-derives the same bytes):
 *   .altitude/contracts/altitude/<tag>.contract.json   code facts + CURATION
 *       bindings.figma.{nodeId,url,componentSetName}  which set to attach to
 *       bindings.code.importPath                      the web-component module
 *       props[].bindings.figma                        {omit} | {kind, property,
 *                                                      options, pairWith,
 *                                                      trueOption?}
 *       props[].values / rawType                      the code values
 *       slots[] (+ description, figmaOmit)            what goes where
 *       composition.renders                           sub-components it draws
 *                                                      ITSELF (never children)
 *   .altitude/figma-sync/canvas-projection.json        the set's Figma
 *       properties (names, types, variant values) — the TRACKED projection of
 *       the gitignored canvas dumps (scripts/figma-parity/build-canvas-
 *       projection.mjs). Regenerate it after `contracts:canvas`, THEN run this.
 *   libs/al-web-components/custom-elements.json        class name per tag, and
 *                                                      the props it @deprecates
 *   libs/al-web-components/package.json `exports`      public import specifier
 *   libs/al-react/src/index.ts (+ the files it exports) the React wrappers
 *   .altitude/ds-projects.json                         the project's Figma
 *       fileKey: a contract is emitted only when its url and fileKey name THAT
 *       file (a positive identity check, never "not a known decoy")
 *
 * WHAT IT EMITS, under `.altitude/code-connect/altitude/`:
 *   <tag>.wc.figma.ts      label "Web Components" (the PRIMARY surface)
 *   <tag>.react.figma.ts   label "React"
 *   figma.config.wc.json / figma.config.react.json  one config per label;
 *                          `include` is relative to the config's folder
 *   skipped.json           every loss, named
 * Both template files are CLI 2.x parserless templates: `// url=`, `// source=`
 * and `// component=` directives, `import figma from 'figma'`, accessors on
 * `figma.selectedInstance`, and `export default { example, imports, id,
 * metadata }`. React templates end in `.figma.ts` too — CLI 2.x only treats
 * `.figma.ts` / `.figma.js` as templates, and refuses a `.figma.tsx` file
 * under a parser it no longer runs.
 *
 * THE MAPPING MODEL, in precedence order (every Figma property ends up in
 * exactly one place: a mapping, a gate, or a named row in skipped.json):
 *   0. A prop the CEM marks @deprecated is never mapped, bound or not
 *      (skipped.json propsDeprecatedInCode, with the CEM's replacement text).
 *   1. Contract bindings (authoritative curation). `omit` never reaches a
 *      template; `kind`/`property`/`pairWith` say which property a prop reads.
 *      A binding to a property the set does not have is NOT emitted (it would
 *      be a broken accessor in Dev Mode) — it is reported as drift.
 *        VARIANT -> getEnum (enum props: option -> code value; boolean props:
 *                   the option meaning `true` — or, for a boolean that
 *                   DEFAULTS to true, the options meaning `false`, printed as
 *                   `attr="false"` where the docs give that spelling and as
 *                   `prop={false}` in React)
 *        BOOLEAN -> getBoolean (inverted for hideX <-> "Show X")
 *        TEXT    -> getString -> the attribute
 *        INSTANCE_SWAP on a free-string prop -> the name of the component
 *                   the swap renders, kebab-cased (al-icon `name` <- the Icon
 *                   wrapper's Phosphor glyph: ArrowArcLeft -> arrow-arc-left).
 *                   Every "Icon X" swap whose slot documents `<al-icon>` then
 *                   prints `<al-icon slot="x" name="…">` through al-icon's
 *                   own template (step 3's slot variants).
 *   2. Conventions for properties no binding claims (CONVENTIONS below; the
 *      slot rows mirror contract-diff.mjs PAIRING_CONVENTIONS):
 *        "Slot <S>" BOOLEAN/VARIANT     -> shows/hides slot <s>
 *        "Icon <S>" INSTANCE_SWAP       -> content of slot <s>
 *        "Show <X>" BOOLEAN             -> hideX (inverted) | showX | slot <x>
 *        "Text"/"Label" TEXT            -> a VISIBLE `label` (one hideLabel/
 *                                          hideLegend can hide), else `heading`,
 *                                          else the default slot — never an
 *                                          aria-only `label`
 *        TEXT/BOOLEAN/VARIANT named like a slot -> that slot's text / gate
 *        "Body" TEXT                    -> the default slot
 *   3. Nested component instances -> children, routed to the slot whose
 *      contract description names them (or whose name is the child's suffix,
 *      e.g. `field-note` <- al-field-note), never a sub-component the parent
 *      renders itself (`composition.renders`). A child bound for a NAMED slot
 *      renders its own `slot="…"` variant, which every template exports under
 *      `metadata.props.slot<Name>` — so `<al-tab-panel slot="panel">` keeps the
 *      element the parent's slot expects (a wrapping span would not).
 *   Slots render only when the set expresses them: a named slot with no Figma
 *   source is never printed as a placeholder (that changed behaviour —
 *   override slots replace built-in content), and a gated slot prints only
 *   while its toggle is on.
 *
 * SILENCE IS THE ONLY FORBIDDEN FAILURE. Every omitted prop, every binding to
 * a property the set lacks, every unmapped option, every Figma property no
 * rule claims and every slot the set cannot express is NAMED in skipped.json —
 * byte-gated like everything else here.
 *
 * DETERMINISM. Stable order everywhere, LF, one trailing newline, no
 * timestamp. The projection is identified by a digest of the facts read from
 * it, not by its generatedAt, so a no-op projection refresh is not drift.
 *
 * ALTITUDE ONLY, ON PURPOSE. `--project southleft` REFUSES: its pinned node
 * ids address a retired file (2026-09-02 repoint). Re-seed them first.
 *
 * PUBLISHING is owner-driven and not done here; `@figma/code-connect` is not
 * a dependency. Validate with the real CLI, no token needed:
 *   npx -y @figma/code-connect@2.1.1 connect parse \
 *     -c .altitude/code-connect/altitude/figma.config.wc.json \
 *     --dir .altitude/code-connect/altitude --exit-on-unreadable-files
 * See .altitude/CODE-CONNECT.md.
 *
 * Usage:
 *   node scripts/contracts/build-code-connect.mjs             # write (altitude)
 *   node scripts/contracts/build-code-connect.mjs --check     # drift gate (CI)
 *   node scripts/contracts/build-code-connect.mjs --component al-button
 *   node scripts/contracts/build-code-connect.mjs --root <dir>        # self-test hook
 *   node scripts/contracts/build-code-connect.mjs --projection <file> --out <dir>
 *        # validation only: a fresher projection, written somewhere untracked
 *
 * Exit: 0 clean, 1 on drift under --check, 2 on a refusal or a bad invocation.
 *
 * Zero dependencies, offline, no network, no build.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { argOf, hasFlag } from '../lib/argv.mjs';
import { normKey } from '../../libs/altitude-mcp/src/lib/contract-diff.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '..', '..');

// ── argv ────────────────────────────────────────────────────────────────

const ROOT = resolve(argOf('--root') ?? DEFAULT_ROOT);
const PROJECT = argOf('--project') ?? null;
const COMPONENT = argOf('--component');
const CHECK = hasFlag('--check');
const PROJECTION_OVERRIDE = argOf('--projection');
const OUT_OVERRIDE = argOf('--out');

/**
 * The one project this generator will emit for.
 *
 * Not a config value: it is a statement about which Figma file's pinned node
 * ids are still real. Widening it is a decision, so it reads as one here.
 */
const GENERATED_PROJECT = 'altitude';

const REFUSALS = {
  southleft:
    'the southleft project was repointed on 2026-09-02 to a freshly re-duplicated Figma ' +
    'file, so every nodeId pinned in a southleft contract addresses a RETIRED file ' +
    '(see .altitude/ds-projects.json -> projects.southleft.figma.decoys). Code Connect ' +
    'files built from those ids would attach Dev Mode snippets to a dead document. ' +
    'Re-seed southleft’s pinned nodes first.',
};

/** The two Dev Mode tabs. Web Components is primary (owner decision 2026-11-29). */
const SURFACES = {
  wc: {
    label: 'Web Components',
    language: 'html',
    suffix: '.wc.figma.ts',
    config: 'figma.config.wc.json',
  },
  react: {
    label: 'React',
    language: 'jsx',
    suffix: '.react.figma.ts',
    config: 'figma.config.react.json',
  },
};

/** Branch the `// source=` links point at. The repo's default branch. */
const SOURCE_BRANCH = 'main';

// ── paths ───────────────────────────────────────────────────────────────

const contractsDirFor = (project) => join(ROOT, '.altitude', 'contracts', project);
const outDirFor = (project) => (OUT_OVERRIDE ? resolve(OUT_OVERRIDE) : join(ROOT, '.altitude', 'code-connect', project));
const projectionFileFor = () =>
  PROJECTION_OVERRIDE ? resolve(PROJECTION_OVERRIDE) : join(ROOT, '.altitude', 'figma-sync', 'canvas-projection.json');
const WC_PACKAGE_DIR = join(ROOT, 'libs', 'al-web-components');
const CEM_FILE = join(WC_PACKAGE_DIR, 'custom-elements.json');
const REACT_PACKAGE_DIR = join(ROOT, 'libs', 'al-react');
const REACT_WORKSPACE = '@southleft/al-react';

/**
 * WORKSPACE name -> the name npm PUBLISHES it under
 * (.altitude/published-packages.json, the same map apps/docs/src/lib/packages.mjs
 * and scripts/build-root-llms.mjs read). A Code Connect snippet is copied by a
 * consumer, so every specifier it prints names the published package; the
 * workspace names answer 404 on npm. A workspace the map does not list (or a
 * root with no map, e.g. a test fixture) keeps its workspace name.
 */
const PUBLISHED_PACKAGES = (() => {
  const file = join(ROOT, '.altitude', 'published-packages.json');
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8')).packages ?? {};
  } catch {
    return {};
  }
})();
export const publishedName = (workspaceName) => PUBLISHED_PACKAGES[workspaceName] ?? workspaceName;
/** `specifier` with its leading workspace name swapped for the published one. */
const publishedSpecifier = (specifier, workspaceName) =>
  specifier === workspaceName || specifier.startsWith(`${workspaceName}/`)
    ? `${publishedName(workspaceName)}${specifier.slice(workspaceName.length)}`
    : specifier;
const REACT_PACKAGE = publishedName(REACT_WORKSPACE);

const posixRel = (abs) => relative(ROOT, abs).split('\\').join('/');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

// ── shared value helpers (imported by build-metadata-ops.mjs and
//    build-design-parity-specs.mjs — keep their signatures and semantics) ──

/** Comparable form of a Figma variant option or a code value. */
const norm = (value) => String(value).trim().toLowerCase().replace(/[\s_]+/g, '-');

/**
 * The code values a prop can legally take, or `[]` when the contract records
 * none that are enumerable.
 *
 * `values` when the contract derived an enum; otherwise the string literals in
 * `rawType`, because a large family of Altitude props is typed as a SINGLE
 * literal (`type: 'string'`, `rawType: "'vertical'"`) meaning "set it to this,
 * or leave it off". A bare `string` or a named type alias yields `[]` — the
 * honest answer, and the prop is then reported as unmapped rather than guessed.
 */
export function codeValuesOf(prop) {
  if (Array.isArray(prop.values) && prop.values.length) return [...prop.values];
  return [...String(prop.rawType ?? '').matchAll(/'([^']*)'/g)].map((m) => m[1]).filter(Boolean);
}

/**
 * Which Figma variant option means `true` for a BOOLEAN prop.
 *
 * Ordered rules, most specific first. The order is load-bearing: `isChecked`
 * against `Checked[Indeterminate|Off|On]` must reach the On/Off rule while
 * `isIndeterminate` against the SAME axis must match its own name first.
 *
 *   1. name stem   isDisabled -> "Disabled",  isFocused -> "Focus" (trailing -ed
 *                  dropped), isPill -> "Pill", isCircle -> "Circle"
 *   2. Yes/No      isCurrent, hasSeparator, isSelected -> "Yes"
 *   3. On/Off      isChecked -> "On"
 *   4. Hidden/Shown  hideLabel -> "Hidden", showLabel -> "Shown"
 *
 * Returns null when no rule fires — `isBold` against a `Weight[Default]` axis
 * that has no Bold option, or `isExpandableHeader` against `Role[...]`. Those
 * are real drift, and they are reported rather than approximated.
 */
export function booleanTrueOption(propName, options) {
  const byNorm = new Map(options.map((option) => [norm(option), option]));
  const bare = String(propName).replace(/^(?:is|has|should|can|will)(?=[A-Z])/, '');
  const stem = norm(bare);
  const stems = [stem, stem.replace(/ed$/, '')].filter(Boolean);
  for (const candidate of stems) {
    if (byNorm.has(candidate)) return byNorm.get(candidate);
  }
  if (byNorm.has('yes') && byNorm.has('no')) return byNorm.get('yes');
  if (byNorm.has('on') && byNorm.has('off')) return byNorm.get('on');
  if (byNorm.has('true') && byNorm.has('false')) return byNorm.get('true');
  if (byNorm.has('hidden') && byNorm.has('shown')) {
    if (/^hide/i.test(propName)) return byNorm.get('hidden');
    if (/^show/i.test(propName)) return byNorm.get('shown');
  }
  return null;
}

/** A boolean prop whose code default is `true` (contract `default`, quoted or not). */
const isDefaultTrue = (prop) => String(prop.default ?? '').trim().replace(/^['"]|['"]$/g, '') === 'true';

/**
 * Whether HTML can turn a default-true boolean OFF. A plain Lit Boolean
 * attribute is true whenever it is present, so `attr="false"` only works where
 * the component parses it (al-tooltip `hasArrow`'s booleanAttribute converter).
 * The claim is made only where the prop's own docs give that spelling — the
 * rule build-metadata-ops.mjs uses for the same fact.
 */
const documentsFalseAttribute = (prop, attribute) => String(prop.description ?? '').includes(`${attribute}="false"`);

/**
 * One prop bound to a VARIANT axis -> its option map, plus every fact the
 * derivation had to give up on. `options` are the ones the SET has.
 *
 * @returns {{mapping: {axis: string, entries: [string, string|boolean][]}|null,
 *            notes: {kind: string, detail: string, option?: string}[]}}
 */
function mapVariantProp(prop, axis, optionList, curatedTrueOption = null) {
  const options = [...optionList].sort();
  const notes = [];

  if (!options.length) {
    return { mapping: null, notes: [{ kind: 'propUnmapped', detail: `axis "${axis}" declares no options the set has` }] };
  }

  if (prop.type === 'boolean') {
    // A contract may name the option outright (`bindings.figma.trueOption`)
    // where no naming rule can find it: isExpandableHeader -> Role=Expandable.
    const trueOption =
      curatedTrueOption && options.includes(curatedTrueOption) ? curatedTrueOption : booleanTrueOption(prop.name, options);
    if (!trueOption) {
      return {
        mapping: null,
        notes: [
          {
            kind: 'propUnmapped',
            detail:
              `boolean prop against axis "${axis}" [${options.join(', ')}]: no option matches the ` +
              'prop name and the axis is not a Yes/No, On/Off or Hidden/Shown pair',
          },
        ],
      };
    }
    // A boolean that DEFAULTS TO TRUE (al-tooltip `hasArrow`) is the other way
    // round: leaving the attribute off renders the TRUE option, so the false
    // side has to be written out. Which options mean `false` follows
    // build-metadata-ops.mjs: the other half of a two-option axis, else the
    // options named off/no/false. Any other option on a shared axis says
    // nothing about this prop, so it maps to nothing (named, never guessed).
    if (isDefaultTrue(prop)) {
      const falseOptions = options.filter(
        (o) => o !== trueOption && (options.length === 2 || ['off', 'no', 'false'].includes(norm(o)))
      );
      const notes = [
        {
          kind: 'optionIsDefault',
          option: trueOption,
          detail: `"${trueOption}" on axis "${axis}" is the code default (\`${prop.name}\` defaults to true) -> attribute omitted`,
        },
      ];
      for (const o of options.filter((x) => x !== trueOption && !falseOptions.includes(x))) {
        notes.push({
          kind: 'optionUnmapped',
          option: o,
          detail: `"${o}" on axis "${axis}" says nothing about the default-true \`${prop.name}\``,
        });
      }
      if (!falseOptions.length) {
        return { mapping: null, notes: [...notes, { kind: 'propUnmapped', detail: `no option on axis "${axis}" means \`${prop.name}\` is false` }] };
      }
      return {
        mapping: {
          axis,
          entries: falseOptions.map((o) => [o, false]),
          omitted: [
            [trueOption, 'code default (true): attribute omitted'],
            ...options.filter((x) => x !== trueOption && !falseOptions.includes(x)).map((x) => [x, 'no code value']),
          ],
          defaultTrue: true,
        },
        notes,
      };
    }
    // Only the TRUE option is listed: getEnum yields undefined for every other
    // option, and an absent boolean attribute is exactly "not that variant".
    return { mapping: { axis, entries: [[trueOption, true]] }, notes: [] };
  }

  const values = codeValuesOf(prop);
  if (!values.length) {
    return {
      mapping: null,
      notes: [
        {
          kind: 'propUnmapped',
          detail:
            `prop is typed \`${prop.rawType ?? prop.type}\`, which enumerates no code values, but ` +
            `the contract binds it to variant axis "${axis}" [${options.join(', ')}]`,
        },
      ],
    };
  }

  const byNorm = new Map(values.map((value) => [norm(value), value]));
  const entries = [];
  const unmatchedOptions = [];
  for (const option of options) {
    const value = byNorm.get(norm(option));
    if (value !== undefined) entries.push([option, value]);
    else unmatchedOptions.push(option);
  }

  for (const option of unmatchedOptions) {
    // "Default" means the attribute is absent. So does the ONE remaining option
    // on a two-option axis where the other option matched — `Orientation
    // [Horizontal|Vertical]` over `rawType: "'vertical'"` is the whole
    // single-literal family in this library.
    if (norm(option) === 'default') {
      notes.push({ kind: 'optionIsDefault', option, detail: `"${option}" on axis "${axis}" -> attribute omitted` });
    } else if (options.length === 2 && entries.length === 1) {
      notes.push({
        kind: 'optionIsDefault',
        option,
        detail: `"${option}" is the unset half of the two-option axis "${axis}" -> attribute omitted`,
      });
    } else {
      notes.push({
        kind: 'optionUnmapped',
        option,
        detail: `"${option}" on axis "${axis}" matches no code value of \`${prop.rawType ?? prop.type}\``,
      });
    }
  }

  const matched = new Set(entries.map(([, value]) => norm(value)));
  for (const value of values) {
    if (!matched.has(norm(value))) {
      notes.push({
        kind: 'codeValueHasNoOption',
        option: value,
        detail: `code value "${value}" has no option on Figma axis "${axis}"`,
      });
    }
  }

  if (!entries.length) return { mapping: null, notes };
  // Every option the set has appears in the map: an option with no code value
  // maps to `undefined` (attribute omitted) EXPLICITLY, so Dev Mode never
  // meets an option the template forgot, and the reason is on the line.
  const omitted = notes
    .filter((note) => note.kind === 'optionIsDefault' || note.kind === 'optionUnmapped')
    .map((note) => [note.option, note.kind === 'optionIsDefault' ? 'code default: attribute omitted' : 'no code value']);
  return { mapping: { axis, entries, omitted }, notes };
}

// ── naming ──────────────────────────────────────────────────────────────

const words = (s) =>
  String(s)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
const kebab = (s) => words(s).map((w) => w.toLowerCase()).join('-');
const pascal = (s) => words(s).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
const camel = (s) => {
  const p = pascal(s);
  return p ? p[0].toLowerCase() + p.slice(1) : 'value';
};

const RESERVED = new Set([
  'arguments', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
  'delete', 'do', 'else', 'enum', 'eval', 'export', 'extends', 'false', 'figma', 'finally', 'for',
  'function', 'if', 'implements', 'import', 'in', 'Infinity', 'instance', 'instanceof', 'interface',
  'let', 'NaN', 'new', 'null', 'package', 'private', 'protected', 'public', 'require', 'return',
  'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'undefined', 'var', 'void',
  'while', 'with', 'yield', 'module', 'exports',
]);

/**
 * Unique, valid template-local identifiers. A code prop name is kept as-is
 * (`isDisabled`); anything else — a Figma property name — is camelCased
 * (`Slot Before` -> `slotBefore`, `Text` -> `text`).
 */
function nameAllocator() {
  const used = new Set(['figma', 'instance']);
  return (base, { verbatim = false } = {}) => {
    let id = verbatim && /^[A-Za-z_$][\w$]*$/.test(base) ? base : camel(base);
    if (/^\d/.test(id)) id = `_${id}`;
    if (RESERVED.has(id)) id = `_${id}`;
    let candidate = id;
    for (let n = 2; used.has(candidate); n++) candidate = `${id}${n}`;
    used.add(candidate);
    return candidate;
  };
}

const jsString = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
const jsKey = (value) => (/^[A-Za-z_$][\w$]*$/.test(String(value)) ? String(value) : jsString(value));
/** Text that is safe inside a block comment and on one line. */
const commentSafe = (value) => String(value).replace(/\*\//g, '* /').replace(/[\r\n]+/g, ' ');
/** The metadata.props key a child exports its `slot="<name>"` variant under. */
const slotVariantKey = (slotName) => `slot${pascal(slotName)}`;

// ── conventions ─────────────────────────────────────────────────────────
//
// The rows a Figma property no contract binding claims is matched against.
// The slot rows MIRROR libs/altitude-mcp/src/lib/contract-diff.mjs
// PAIRING_CONVENTIONS (slot-before/slot-after/text-label) and generalize them
// to every slot; the rest are the vocabulary scripts/contracts/figma/
// derive-ops.mjs builds sets with ("Slot Before", "Icon Before", "Text") plus
// the hand-built sets' ("Show Label", "Show Helper").

/** "Show Helper" on the hand-built Input/Textarea sets shows the field note. */
const SHOW_SLOT_ALIASES = { helper: 'field-note' };

/** Tag mentions in a slot description: `<al-tab>`, `al-checkbox`, <al-x …>. */
const TAG_MENTION = /(?:`<?|<)(al-[a-z0-9]+(?:-[a-z0-9]+)*)/g;
/** A LIST slot's description names element types as its content. */
const LIST_SLOT = /`[^`]+`[\w\s-]{0,20}?\b(?:elements|options|markup)\b/i;

const POSITIVE_OPTION = /^(true|yes|on|shown|show|visible)$/i;

/** Options a State axis shows that no attribute expresses (CSS pseudo-states). */
const INTERACTION_STATES = new Set(['default', 'hover', 'focus', 'focusvisible', 'active', 'pressed']);

function positiveOption(values) {
  const list = values ?? [];
  if (list.length !== 2) return null;
  const hit = list.filter((v) => POSITIVE_OPTION.test(String(v).trim()));
  return hit.length === 1 ? hit[0] : null;
}

/** Name keys a prop pairs under: the plain key, plus is/has-stripped. */
function propNameKeys(name) {
  const base = normKey(name);
  const keys = new Set([base]);
  for (const prefix of ['is', 'has', 'show']) {
    if (base.startsWith(prefix) && base.length > prefix.length) keys.add(base.slice(prefix.length));
  }
  return keys;
}

const isInverted = (propName, figmaName) =>
  (/^hide/i.test(propName) && /^show\b/i.test(figmaName)) || (/^show/i.test(propName) && /^hide\b/i.test(figmaName));

/**
 * Where a slot's content sits relative to the default content.
 * `before` and `after` say where they go; every other named slot follows the
 * default content, alphabetically.
 */
function slotOrder(name) {
  if (name === 'before') return [0, name];
  if (!name) return [1, ''];
  if (name === 'after') return [2, name];
  return [3, name];
}
const bySlotOrder = (a, b) => {
  const [ra, na] = slotOrder(a.name ?? '');
  const [rb, nb] = slotOrder(b.name ?? '');
  if (ra !== rb) return ra - rb;
  return na < nb ? -1 : na > nb ? 1 : 0;
};

// ── inputs ──────────────────────────────────────────────────────────────

/** Every `.tsx`/`.ts` a barrel entry re-exports, resolved to files. */
function barrelTargets(dirAbs) {
  const index = ['index.tsx', 'index.ts'].map((n) => join(dirAbs, n)).find((f) => existsSync(f));
  if (!index) return [];
  return [...readFileSync(index, 'utf8').matchAll(/export\s+\*\s+from\s+['"]\.\/([^'"]+?)(?:\.js)?['"]/g)]
    .map((m) => ['.tsx', '.ts'].map((ext) => join(dirAbs, `${m[1]}${ext}`)).find((f) => existsSync(f)))
    .filter(Boolean)
    .sort();
}

/**
 * The React wrappers `@southleft/al-react` actually EXPORTS, keyed on the
 * web-component specifier each one wraps (`components/<key>`).
 *
 * Read through the package's own barrel (src/index.ts), not by walking the
 * folder: a wrapper the barrel does not export cannot be imported from
 * '@southleft/al-react', so it must not appear in a snippet — and a local,
 * unexported work-in-progress file can no longer make `--check` differ from
 * CI. Same parsing approach as libs/altitude-mcp/src/lib/react-wrappers.mjs
 * (deliberately not imported: this generator does not depend on that
 * workspace's file layout).
 */
function loadReactWrappers() {
  const barrel = join(REACT_PACKAGE_DIR, 'src', 'index.ts');
  const byKey = new Map();
  const unparsed = [];
  if (!existsSync(barrel)) return { byKey, unparsed, barrel: null };
  const dirs = [
    ...readFileSync(barrel, 'utf8').matchAll(/export\s+\*\s+from\s+['"]\.\/components\/([^'"]+?)\/index(?:\.js)?['"]/g),
  ]
    .map((m) => m[1])
    .sort();
  for (const dir of dirs) {
    for (const file of barrelTargets(join(REACT_PACKAGE_DIR, 'src', 'components', dir))) {
      const source = readFileSync(file, 'utf8');
      if (!source.includes('createComponent(')) continue;
      // Two real shapes: the createComponent() result exported directly, or
      // (ALTheme) a forwardRef exported over a private createComponent().
      const exported =
        /export\s+const\s+([A-Za-z_$][\w$]*)\s*=\s*createComponent\s*\(/.exec(source) ??
        /export\s+const\s+(AL[\w$]*)\s*=/.exec(source);
      const element = wrappedModuleOf(source);
      if (!exported || !element) {
        unparsed.push(posixRel(file));
        continue;
      }
      if (!byKey.has(element)) byKey.set(element, { component: exported[1], file: posixRel(file) });
    }
  }
  return { byKey, unparsed: unparsed.sort(), barrel: posixRel(barrel) };
}

/**
 * The `components/<key>` module a wrapper WRAPS: the value import whose local
 * name is passed as `elementClass`. Not simply the first web-component import
 * — ALTabs also has `import type { ALTab … } from '…/components/tab'` for its
 * event type, and a first-match read keys the Tabs wrapper as al-tab.
 */
function wrappedModuleOf(source) {
  const imports = [
    ...source.matchAll(
      /import\s+(type\s+)?\{([^}]*)\}\s*from\s*['"]@southleft\/(?:al|sl)-web-components\/components\/((?:[\w-]+\/)*[\w-]+)['"]/g
    ),
  ].filter((m) => !m[1]);
  const elementClass = /elementClass\s*:\s*([A-Za-z_$][\w$]*)/.exec(source)?.[1] ?? null;
  for (const m of imports) {
    const locals = m[2]
      .split(',')
      .map((spec) => spec.trim().replace(/^type\s+/, ''))
      .filter(Boolean)
      .map((spec) => spec.split(/\s+as\s+/).at(-1).trim());
    if (elementClass && locals.includes(elementClass)) return m[3];
  }
  return imports.length === 1 ? imports[0][3] : null;
}

/** `components/button/button.ts` -> the keys a wrapper may be indexed under. */
function wrapperKeysFor(importPath) {
  const segments = String(importPath ?? '').replace(/\\/g, '/').split('/').filter(Boolean);
  const start = segments.indexOf('components');
  const under = segments.slice(start >= 0 ? start + 1 : 0);
  if (!under.length) return [];
  const withoutExtension = [...under.slice(0, -1), under.at(-1).replace(/\.[cm]?[jt]sx?$/, '')];
  const dirs = under.slice(0, -1);
  return [...new Set([withoutExtension.join('/'), dirs.join('/')].filter(Boolean))];
}

/** A CEM `deprecated` value (true or the @deprecated text) as one line. */
const deprecationText = (value) =>
  typeof value === 'string' && value.trim() ? value.replace(/\s+/g, ' ').trim() : 'deprecated (no replacement named)';

/**
 * CEM: tag -> the class its module exports, and tag -> the props the code
 * marks @deprecated (members AND attributes, keyed by member name, attribute
 * name and attribute fieldName, so a contract prop matches whichever it uses).
 * A deprecated prop is not API a snippet should teach: al-drawer `alignment`
 * ("Use `position`") and al-divider `variant` ("Use `orientation`") printed
 * beside their replacements. build-design-parity-specs.mjs excludes them the
 * same way.
 */
function loadCem(file = CEM_FILE) {
  const byTag = new Map();
  const deprecatedByTag = new Map();
  if (!existsSync(file)) return { byTag, deprecatedByTag, file: null, declared: new Set() };
  const cem = readJson(file);
  const declared = new Set();
  for (const mod of cem.modules ?? []) {
    const exportedNames = new Set((mod.exports ?? []).filter((e) => e.kind === 'js').map((e) => e.name));
    for (const decl of mod.declarations ?? []) {
      if (decl.customElement && decl.tagName) declared.add(decl.tagName);
      if (!decl.customElement || !decl.tagName || !decl.name || byTag.has(decl.tagName)) continue;
      if (!exportedNames.has(decl.name)) continue;
      byTag.set(decl.tagName, { className: decl.name, module: mod.path });
      const deprecated = new Map();
      for (const member of decl.members ?? []) {
        if (member.deprecated && member.name) deprecated.set(member.name, deprecationText(member.deprecated));
      }
      for (const attr of decl.attributes ?? []) {
        if (!attr.deprecated) continue;
        for (const key of [attr.name, attr.fieldName]) {
          if (key && !deprecated.has(key)) deprecated.set(key, deprecationText(attr.deprecated));
        }
      }
      if (deprecated.size) deprecatedByTag.set(decl.tagName, deprecated);
    }
  }
  return { byTag, deprecatedByTag, file: posixRel(file), declared };
}

/**
 * The Figma file this project's contracts must point at — the POSITIVE
 * identity check (.altitude/ds-projects.json `projects.<id>.figma.fileKey`).
 * A contract whose url or fileKey names another file is never emitted: a
 * template attached to the wrong document is a Dev Mode snippet nobody sees,
 * or worse, one on a client's file.
 */
function loadProjectFileKey(project) {
  const file = join(ROOT, '.altitude', 'ds-projects.json');
  if (!existsSync(file)) return { fileKey: null, file: null };
  const registry = readJson(file);
  const fileKey = registry?.projects?.[project]?.figma?.fileKey ?? null;
  return { fileKey: typeof fileKey === 'string' && fileKey ? fileKey : null, file: posixRel(file) };
}

/** The Figma file key a `figma.com/design/<key>/…` (or /file/) url names, else null. */
const fileKeyOfUrl = (url) => /figma\.com\/(?:design|file|proto)\/([A-Za-z0-9]+)/.exec(String(url ?? ''))?.[1] ?? null;

/** The web-component package's name and `exports` map. */
function loadWcPackage() {
  const file = join(WC_PACKAGE_DIR, 'package.json');
  if (!existsSync(file)) return null;
  const pkg = readJson(file);
  return { name: pkg.name, exports: pkg.exports ?? {} };
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The PUBLIC specifier a consumer imports a component module through,
 * resolved against the package's `exports` map — never the source path the
 * contract records (`…/components/button/button.ts` resolves nowhere for a
 * consumer). Built files mirror the source layout under `dist/` with `.js`.
 */
export function publicSpecifierFor(importPath, wcPackage) {
  if (!wcPackage?.name || !String(importPath ?? '').startsWith(`${wcPackage.name}/`)) return null;
  const sub = importPath.slice(wcPackage.name.length + 1);
  const dist = `./dist/${sub.replace(/\.[cm]?tsx?$/, '.js')}`;
  const candidates = [];
  for (const [key, value] of Object.entries(wcPackage.exports)) {
    const target = typeof value === 'string' ? value : value?.default ?? value?.import ?? null;
    if (typeof target !== 'string' || !key.startsWith('.')) continue;
    if (!key.includes('*')) {
      if (target === dist) candidates.push(`${wcPackage.name}${key.slice(1)}`);
      continue;
    }
    const re = new RegExp(`^${target.split('*').map(escapeRe).join('(.+?)')}$`);
    const m = re.exec(dist);
    if (!m) continue;
    const captures = m.slice(1);
    if (captures.some((c) => c !== captures[0])) continue;
    candidates.push(`${wcPackage.name}${key.slice(1).split('*').join(captures[0])}`);
  }
  candidates.sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
  return candidates[0] ?? null;
}

/** `git+https://github.com/o/r.git` -> `https://github.com/o/r`, else null. */
function repoUrlOf(pkg) {
  const raw = typeof pkg?.repository === 'string' ? pkg.repository : pkg?.repository?.url;
  if (!raw) return null;
  const m = /^(?:git\+)?(https:\/\/[^\s]+?)(?:\.git)?\/?$/.exec(String(raw).trim());
  return m ? m[1] : null;
}

/** The projection's facts for the covered tags, and a digest of exactly those. */
function loadProjection(tags) {
  const file = projectionFileFor();
  if (!existsSync(file)) return { components: null, digest: null, file: null };
  const doc = readJson(file);
  const components = doc.components ?? {};
  const used = {};
  for (const tag of [...tags].sort()) {
    const entry = components[tag];
    used[tag] = entry
      ? [...(entry.componentProperties ?? [])]
          .map((p) => ({ name: p.name, type: p.type, values: p.values ?? null }))
          .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      : null;
  }
  const digest = `sha256:${createHash('sha256').update(JSON.stringify(used)).digest('hex')}`;
  return { components, digest, file: PROJECTION_OVERRIDE ? null : posixRel(file) };
}

// ── the plan ────────────────────────────────────────────────────────────

/** Slots facts: list/content kind, tag mentions. */
function slotFacts(slot) {
  const description = String(slot.description ?? '');
  return {
    name: slot.name ?? '',
    description,
    isList: LIST_SLOT.test(description),
    mentions: [...new Set([...description.matchAll(TAG_MENTION)].map((m) => m[1]))].sort(),
    omitted: !!slot.figmaOmit,
  };
}

/**
 * Which child tags render into which slot (rules in the header, step 3).
 * Pure over contract facts; Figma decides at render time which children exist.
 */
function routeChildren(tag, slots, renders) {
  const routed = new Map(slots.map((s) => [s.name, []]));
  const claimed = new Set();
  const take = (slotName, child) => {
    if (child === tag || claimed.has(child)) return;
    claimed.add(child);
    routed.get(slotName).push(child);
  };
  // `before`/`after` are ICON slots (derive-ops builds them as "Slot X" +
  // "Icon X"): their content is the "Icon X" swap, never a nested search —
  // both icon layers are the same component, so a search cannot tell them apart.
  const routable = slots.filter((s) => s.name && !s.omitted && s.name !== 'before' && s.name !== 'after');
  // 1-2. A named slot takes the children its description NAMES — always for a
  //    LIST slot (that is its documented content); for a content slot only
  //    when the parent does not draw that sub-component itself (the dialog's
  //    own close al-button is chrome, not its `trigger`), unless the slot is
  //    named after it (`field-note` <- al-field-note: the field draws one from
  //    `fieldNote`, and the slot is where a designed one goes).
  for (const s of routable) {
    for (const child of s.mentions) {
      const namedAfter = child === `al-${s.name}` || child.endsWith(`-${s.name}`);
      if (s.isList || !renders.has(child) || namedAfter) take(s.name, child);
    }
  }
  // 3. The default slot. A LIST slot takes exactly the elements it names. A
  //    content slot takes any connected child EXCEPT the parent's own chrome
  //    (`composition.renders`), what rules 1-2 sent to a named slot, and what
  //    another slot documents (the before/after icons) — an exclusion list,
  //    evaluated at render time against whatever the instance contains.
  const def = slots.find((s) => s.name === '');
  let defaultExcludes = null;
  if (def && !def.omitted) {
    if (def.isList) {
      for (const child of def.mentions) take('', child);
    } else {
      const excluded = new Set([...renders, ...claimed]);
      for (const s of slots) {
        if (!s.name) continue;
        for (const t of s.mentions) if (!def.mentions.includes(t)) excluded.add(t);
      }
      excluded.delete(tag);
      defaultExcludes = [...excluded].sort();
    }
  }
  return { routed, defaultExcludes };
}

function planComponent(contract, ctx) {
  const tag = contract.id;
  const figma = contract.bindings.figma;
  const entry = ctx.projection.components ? ctx.projection.components[tag] ?? null : null;
  const hasFacts = !!entry;
  const figmaProps = new Map((entry?.componentProperties ?? []).map((p) => [p.name, p]));
  const consumed = new Set();
  const R = ctx.report;
  const props = [...(contract.props ?? [])].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const propByName = new Map(props.map((p) => [p.name, p]));
  const slots = [...(contract.slots ?? [])].sort(bySlotOrder).map(slotFacts);
  const slotByName = new Map(slots.map((s) => [s.name, s]));
  const namedSlotFor = (figmaName) => slots.find((s) => s.name && normKey(s.name) === normKey(figmaName)) ?? null;
  const renders = new Set(((contract.composition ?? {}).renders ?? []).map((r) => r.tag).filter(Boolean));

  const bindings = [];
  const slotState = new Map(slots.map((s) => [s.name, { text: null, gate: null, swap: null }]));

  // 0. Props the CODE deprecates are never mapped, whatever the contract says:
  //    a snippet must not teach an API that is on its way out. Every one is
  //    named (with the CEM's own replacement text), and a Figma property only a
  //    deprecated prop was bound to says so when it ends up unmapped — the fix
  //    is curating the replacement prop onto it (al-drawer `position` ->
  //    "Alignment"), not reviving the deprecated one.
  const deprecatedIn = ctx.deprecated?.get(tag) ?? null;
  const deprecationOf = (p) =>
    deprecatedIn ? deprecatedIn.get(p.name) ?? deprecatedIn.get(p.bindings?.code?.attribute ?? '') ?? null : null;
  const deprecatedClaims = new Map();
  for (const prop of props) {
    const why = deprecationOf(prop);
    if (why === null) continue;
    const f = prop.bindings?.figma ?? null;
    const boundTo = f && !f.omit ? f.property ?? f.pairWith ?? null : null;
    if (boundTo && !deprecatedClaims.has(boundTo)) deprecatedClaims.set(boundTo, prop.name);
    R.propsDeprecatedInCode.push({
      tag,
      prop: prop.name,
      contractBinding: f ? (f.omit ? 'omit' : boundTo) : null,
      reason: `deprecated in code (CEM): ${why}`,
    });
  }

  const unmapped = (property, type, reason) => {
    consumed.add(property);
    const deprecatedProp = deprecatedClaims.get(property);
    R.figmaPropertiesUnmapped.push({
      tag,
      property,
      type,
      reason: deprecatedProp
        ? `${reason} — the contract binds it to \`${deprecatedProp}\`, which is deprecated in code; ` +
          'curate the replacement prop onto it (bindings.figma.pairWith)'
        : reason,
    });
  };

  // 1. Contract bindings — authoritative.
  for (const prop of props) {
    const f = prop.bindings?.figma;
    if (!f) continue; // `figma: null` — no opinion; conventions may pair it below.
    if (deprecationOf(prop) !== null) continue; // named in step 0
    if (f.omit) {
      R.propsOmittedByContract.push({ tag, prop: prop.name, reason: 'contract marks bindings.figma.omit' });
      continue;
    }
    const property = f.property ?? f.pairWith ?? null;
    const live = property ? figmaProps.get(property) : null;
    if (!property) {
      R.propsUnmapped.push({ tag, prop: prop.name, axis: null, detail: 'the binding names no Figma property' });
      continue;
    }
    if (hasFacts && !live) {
      R.propsBoundToMissingFigmaProperty.push({
        tag,
        prop: prop.name,
        property,
        detail:
          `the contract binds \`${prop.name}\` to "${property}", which the set does not have ` +
          '(canvas projection) — emitting it would put a broken accessor in Dev Mode',
      });
      continue;
    }
    const kind = f.kind ?? live?.type ?? null;
    if (hasFacts && live.type !== kind) {
      R.propsUnmapped.push({
        tag,
        prop: prop.name,
        axis: property,
        detail: `the contract binds a ${kind} but "${property}" is a ${live.type} property on the set`,
      });
      consumed.add(property);
      continue;
    }
    const attribute = prop.bindings?.code?.attribute ?? prop.name;
    if (kind === 'VARIANT') {
      let options = [...(f.options ?? live?.values ?? [])];
      if (hasFacts) {
        const liveValues = new Set(live.values ?? []);
        for (const option of options.filter((o) => !liveValues.has(o)).sort()) {
          R.contractOptionsMissingInFigma.push({
            tag,
            prop: prop.name,
            axis: property,
            option,
            detail: `the contract lists "${option}" on "${property}"; the set has no such option`,
          });
        }
        options = options.filter((o) => liveValues.has(o));
      }
      const { mapping, notes } = mapVariantProp(prop, property, options, f.trueOption ?? null);
      for (const note of notes) {
        const row = { tag, prop: prop.name, axis: property, detail: note.detail };
        if (note.kind === 'propUnmapped') R.propsUnmapped.push(row);
        else if (note.kind === 'optionUnmapped') R.optionsUnmapped.push({ ...row, option: note.option });
        else if (note.kind === 'optionIsDefault') R.optionsMeaningAttributeOmitted.push({ ...row, option: note.option });
        else if (note.kind === 'codeValueHasNoOption') R.codeValuesWithNoFigmaOption.push({ ...row, option: note.option });
      }
      consumed.add(property);
      if (mapping) {
        const defaultTrue = mapping.defaultTrue === true;
        const falseAttribute = defaultTrue && documentsFalseAttribute(prop, attribute);
        if (defaultTrue && !falseAttribute) {
          for (const [option] of mapping.entries) {
            R.optionsUnmapped.push({
              tag,
              prop: prop.name,
              axis: property,
              option,
              detail:
                `Web Components only: \`${prop.name}\` defaults to true and its docs give no \`${attribute}="false"\` ` +
                'spelling, so HTML cannot turn it off (a Boolean attribute is true when present); React sets `{false}`',
            });
          }
        }
        bindings.push({
          kind: prop.type === 'boolean' ? 'flag' : 'enum',
          codeProp: prop.name,
          attribute,
          figmaProp: property,
          figmaType: 'VARIANT',
          entries: mapping.entries,
          omittedOptions: mapping.omitted ?? [],
          defaultTrue,
          falseAttribute,
          how: 'contract',
        });
      }
    } else if (kind === 'INSTANCE_SWAP') {
      // A STRING prop bound to an INSTANCE_SWAP names the component the swap
      // puts in the set: al-icon `name` <- the Icon wrapper's glyph
      // (ArrowArcLeft -> name="arrow-arc-left", Phosphor's own PascalCase <->
      // kebab rule). Anything else cannot take a component.
      consumed.add(property);
      if (prop.type === 'boolean' || prop.type === 'number' || codeValuesOf(prop).length) {
        R.propsUnmapped.push({
          tag,
          prop: prop.name,
          axis: property,
          detail: `a ${prop.type} prop cannot take an INSTANCE_SWAP property (only a free string naming the component)`,
        });
        continue;
      }
      bindings.push({ kind: 'componentName', codeProp: prop.name, attribute, figmaProp: property, figmaType: 'INSTANCE_SWAP', how: 'contract' });
    } else if (kind === 'BOOLEAN') {
      consumed.add(property);
      if (prop.type !== 'boolean') {
        R.propsUnmapped.push({ tag, prop: prop.name, axis: property, detail: `a ${prop.type} prop cannot take a BOOLEAN property` });
        continue;
      }
      bindings.push({
        kind: 'boolean',
        codeProp: prop.name,
        attribute,
        figmaProp: property,
        figmaType: 'BOOLEAN',
        invert: isInverted(prop.name, property),
        how: 'contract',
      });
    } else if (kind === 'TEXT') {
      consumed.add(property);
      bindings.push({ kind: 'string', codeProp: prop.name, attribute, figmaProp: property, figmaType: 'TEXT', how: 'contract' });
    } else {
      consumed.add(property);
      R.propsUnmapped.push({ tag, prop: prop.name, axis: property, detail: `a ${kind} binding has no template mapping` });
    }
  }

  // 2. Conventions, for every property no binding claimed.
  const bindable = (p) =>
    p && deprecationOf(p) === null && !p.bindings?.figma && !bindings.some((b) => b.codeProp === p.name);
  const whyNot = (p) =>
    deprecationOf(p) !== null
      ? `\`${p.name}\` is deprecated in code (CEM)`
      : p.bindings?.figma?.omit
        ? `the contract omits \`${p.name}\` (bindings.figma.omit)`
        : p.bindings?.figma
          ? `the contract binds \`${p.name}\` to "${p.bindings.figma.property ?? p.bindings.figma.pairWith}"`
          : `\`${p.name}\` is already mapped`;
  const gateSlot = (slot, property, type, trueOption) => {
    const state = slotState.get(slot.name);
    if (slot.omitted) return unmapped(property, type, `slot "${slot.name}" is curated figmaOmit`);
    if (state.gate) return unmapped(property, type, `slot "${slot.name}" is already gated by "${state.gate.figmaProp}"`);
    state.gate = { figmaProp: property, type, trueOption };
    consumed.add(property);
  };

  const remaining = () =>
    [...figmaProps.values()]
      .filter((p) => !consumed.has(p.name))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  for (const p of remaining()) {
    const name = p.name;
    if (p.type === 'VARIANT') {
      const m = /^slot\s+(.+)$/i.exec(name);
      const slot = m ? slotByName.get(kebab(m[1])) ?? null : namedSlotFor(name);
      if (slot && slot.name) {
        const on = positiveOption(p.values);
        if (on) gateSlot(slot, name, 'VARIANT', on);
        else unmapped(name, 'VARIANT', `variant axis named like slot "${slot.name}" but not a two-value on/off axis`);
      } else if ((p.values ?? []).length <= 1) {
        unmapped(name, 'VARIANT', `single-value axis [${(p.values ?? []).join(', ')}]: nothing to map`);
      } else if ((p.values ?? []).every((v) => INTERACTION_STATES.has(normKey(v)))) {
        unmapped(name, 'VARIANT', `interaction states only [${p.values.join(', ')}]: CSS pseudo-states, no attribute to write`);
      } else {
        unmapped(name, 'VARIANT', 'variant axis no contract prop binds (add a binding or pairWith)');
      }
    } else if (p.type === 'BOOLEAN') {
      let m;
      if ((m = /^slot\s+(.+)$/i.exec(name))) {
        const slot = slotByName.get(kebab(m[1]));
        if (slot && slot.name) gateSlot(slot, name, 'BOOLEAN', null);
        else unmapped(name, 'BOOLEAN', `no code slot "${kebab(m[1])}"`);
      } else if ((m = /^show\s+(.+)$/i.exec(name))) {
        const x = m[1];
        const hide = propByName.get(`hide${pascal(x)}`);
        const show = propByName.get(`show${pascal(x)}`);
        const candidate = hide ?? show ?? null;
        if (candidate) {
          if (!bindable(candidate)) unmapped(name, 'BOOLEAN', whyNot(candidate));
          else if (candidate.type !== 'boolean') unmapped(name, 'BOOLEAN', `\`${candidate.name}\` is not a boolean prop`);
          else {
            consumed.add(name);
            bindings.push({
              kind: 'boolean',
              codeProp: candidate.name,
              attribute: candidate.bindings?.code?.attribute ?? candidate.name,
              figmaProp: name,
              figmaType: 'BOOLEAN',
              invert: candidate === hide,
              how: 'convention',
            });
          }
        } else {
          const slot = slotByName.get(SHOW_SLOT_ALIASES[kebab(x)] ?? kebab(x));
          if (slot && slot.name) gateSlot(slot, name, 'BOOLEAN', null);
          else unmapped(name, 'BOOLEAN', `no \`hide${pascal(x)}\`/\`show${pascal(x)}\` prop and no slot "${kebab(x)}"`);
        }
      } else if (namedSlotFor(name)) {
        gateSlot(namedSlotFor(name), name, 'BOOLEAN', null);
      } else {
        const candidates = props.filter((q) => q.type === 'boolean' && propNameKeys(q.name).has(normKey(name)));
        if (candidates.length === 1 && bindable(candidates[0])) {
          consumed.add(name);
          bindings.push({
            kind: 'boolean',
            codeProp: candidates[0].name,
            attribute: candidates[0].bindings?.code?.attribute ?? candidates[0].name,
            figmaProp: name,
            figmaType: 'BOOLEAN',
            invert: false,
            how: 'convention',
          });
        } else if (candidates.length === 1) {
          unmapped(name, 'BOOLEAN', whyNot(candidates[0]));
        } else {
          unmapped(name, 'BOOLEAN', 'no slot, `hideX`/`showX` or boolean prop of that name');
        }
      }
    } else if (p.type === 'INSTANCE_SWAP') {
      const m = /^icon\s+(.+)$/i.exec(name);
      const slot = m ? slotByName.get(kebab(m[1])) ?? null : namedSlotFor(name);
      if (slot && slot.name && !slot.omitted) {
        slotState.get(slot.name).swap = { figmaProp: name };
        consumed.add(name);
      } else {
        unmapped(name, 'INSTANCE_SWAP', slot?.omitted ? `slot "${slot.name}" is curated figmaOmit` : 'no slot of that name');
      }
    }
  }

  // TEXT: slot-named and prop-named first, then the generic Text/Label row.
  const defaultSlot = slotByName.get('') ?? null;
  const defaultTakesText = (s) => s && !s.omitted && !s.isList;
  const generic = [];
  for (const p of remaining().filter((q) => q.type === 'TEXT')) {
    const name = p.name;
    if (/^(text|label)$/i.test(name)) {
      generic.push(p);
      continue;
    }
    const slot = namedSlotFor(name);
    if (slot) {
      if (slot.omitted) unmapped(name, 'TEXT', `slot "${slot.name}" is curated figmaOmit`);
      else if (slotState.get(slot.name).text) unmapped(name, 'TEXT', `slot "${slot.name}" already takes "${slotState.get(slot.name).text}"`);
      else {
        slotState.get(slot.name).text = name;
        consumed.add(name);
      }
      continue;
    }
    if (/^body$/i.test(name) && defaultTakesText(defaultSlot) && !slotState.get('').text) {
      slotState.get('').text = name;
      consumed.add(name);
      continue;
    }
    const candidates = props.filter((q) => q.type !== 'boolean' && propNameKeys(q.name).has(normKey(name)));
    if (candidates.length === 1 && bindable(candidates[0])) {
      consumed.add(name);
      bindings.push({
        kind: 'string',
        codeProp: candidates[0].name,
        attribute: candidates[0].bindings?.code?.attribute ?? candidates[0].name,
        figmaProp: name,
        figmaType: 'TEXT',
        how: 'convention',
      });
    } else if (candidates.length === 1) {
      unmapped(name, 'TEXT', whyNot(candidates[0]));
    } else {
      unmapped(name, 'TEXT', 'no slot or string prop of that name');
    }
  }
  // The generic "Text"/"Label" row: the set's FIRST own text, which is the
  // component's most prominent copy (derive-ops wires "Text" to it).
  //  - A `label` prop is that copy only on a component that can hide it
  //    (`hideLabel`/`hideLegend`/`showLabel`): the field label. On al-button,
  //    al-link, al-menu-item… `label` is the accessible name of an icon-only
  //    control, and the visible text is the default slot.
  //  - A `heading` prop is always that copy: al-dialog's "Text" defaults to
  //    "Dialog heading" and drives no body layer, so printing it as the body
  //    would put the title in the wrong place.
  const visibleLabel = ['hideLabel', 'hideLegend', 'showLabel'].some((n) => propByName.has(n));
  for (const p of generic) {
    const name = p.name;
    const label = propByName.get('label') ?? null;
    const heading = propByName.get('heading') ?? null;
    const toProp = (target) => {
      consumed.add(name);
      bindings.push({
        kind: 'string',
        codeProp: target.name,
        attribute: target.bindings?.code?.attribute ?? target.name,
        figmaProp: name,
        figmaType: 'TEXT',
        how: 'convention',
      });
    };
    if (label && visibleLabel) {
      if (bindable(label)) toProp(label);
      else unmapped(name, 'TEXT', `it is the visible label, and ${whyNot(label)}`);
    } else if (heading) {
      if (bindable(heading)) toProp(heading);
      else unmapped(name, 'TEXT', `it is the visible heading, and ${whyNot(heading)}`);
    } else if (defaultTakesText(defaultSlot) && !slotState.get('').text) {
      slotState.get('').text = name;
      consumed.add(name);
    } else {
      // Never a last-resort `label`: on a component that cannot show its label
      // (no hideLabel/hideLegend/showLabel) `label` is the ACCESSIBLE NAME, so
      // the canvas copy would become al-breadcrumbs' nav landmark name ("Page
      // One"). .altitude/CODE-CONNECT.md: "Text" maps to `label` only where
      // `label` is visible text.
      const slotReason = !defaultSlot
        ? 'no default slot'
        : defaultSlot.isList
          ? 'the default slot holds elements, not text'
          : `the default slot already takes "${slotState.get('').text}"`;
      unmapped(
        name,
        'TEXT',
        !label
          ? `no \`label\` prop, and ${slotReason}`
          : bindable(label)
            ? `\`label\` is an accessible name only (no \`hideLabel\`/\`hideLegend\`), not visible copy, and ${slotReason}`
            : whyNot(label)
      );
    }
  }
  for (const p of remaining()) unmapped(p.name, p.type, `no template mapping for ${p.type} properties`);

  // 3. Nested children.
  const { routed, defaultExcludes } = routeChildren(tag, slots, renders);

  // Slot accounting: what each slot renders from, and what it cannot.
  const slotPlans = [];
  for (const s of slots) {
    const state = slotState.get(s.name);
    if (s.omitted) {
      R.slotsOmittedByContract.push({ tag, slot: s.name, reason: 'contract marks the slot figmaOmit' });
      continue;
    }
    const swapCandidates = state.swap ? s.mentions.filter((t) => ctx.covered.has(t)) : [];
    if (state.swap && !swapCandidates.length) {
      R.slotContentNotConnected.push({
        tag,
        slot: s.name,
        property: state.swap.figmaProp,
        detail:
          `"${state.swap.figmaProp}" swaps in ${s.mentions.length ? s.mentions.map((t) => `<${t}>`).join('/') : 'a component'} ` +
          'that has no Code Connect yet, so the slot renders nothing until one does',
      });
    }
    // A swap slot takes its content from the swap only.
    const children = state.swap ? [] : routed.get(s.name) ?? [];
    const isDefault = s.name === '';
    const anyExcept = isDefault && !children.length ? defaultExcludes : null;
    const hasContent = !!state.text || swapCandidates.length > 0 || children.length > 0 || !!anyExcept;
    if (!hasContent) {
      if (state.swap) {
        // Named above, as slotContentNotConnected.
      } else if (state.gate && (s.name === 'before' || s.name === 'after')) {
        const swapName = `Icon ${pascal(s.name)}`;
        R.slotContentNotConnected.push({
          tag,
          slot: s.name,
          property: state.gate.figmaProp,
          detail:
            `"${state.gate.figmaProp}" shows the icon slot, but the set has no "${swapName}" INSTANCE_SWAP ` +
            'naming which icon it holds, so the slot renders nothing (derive-ops builds that swap for every ' +
            'generated set; a hand-built set needs it added)',
        });
      } else if (state.gate) {
        R.slotsGatedWithoutContent.push({
          tag,
          slot: s.name,
          gate: state.gate.figmaProp,
          detail: `"${state.gate.figmaProp}" shows/hides the slot, but no property or connected child supplies its content`,
        });
      } else {
        R.slotsNotExpressedInFigma.push({
          tag,
          slot: s.name || '(default)',
          detail: isDefault
            ? 'the default slot holds elements the set does not supply, and no TEXT property feeds it'
            : 'no Figma property or nested component supplies this slot, so it is never printed (no placeholders)',
        });
      }
    }
    if (children.length || anyExcept) {
      R.nestedChildRouting.push({
        tag,
        slot: s.name || '(default)',
        accepts: children.length ? children : null,
        anyExcept: anyExcept ?? null,
      });
    }
    slotPlans.push({
      ...s,
      hasContent,
      text: state.text,
      gate: hasContent ? state.gate : null,
      swap: state.swap && swapCandidates.length ? { ...state.swap, candidates: swapCandidates } : null,
      // What the SET pairs with this slot, even where the snippet cannot print
      // content for it yet (resolveFigmaProperties reports these too).
      declaredGate: state.gate,
      declaredSwap: state.swap,
      children,
      anyExcept,
    });
  }

  bindings.sort((a, b) => (a.codeProp < b.codeProp ? -1 : a.codeProp > b.codeProp ? 1 : a.figmaProp < b.figmaProp ? -1 : 1));

  return {
    tag,
    contract,
    figma,
    hasFacts,
    bindings,
    slots: slotPlans,
    omitted: props.filter((p) => p.bindings?.figma?.omit && deprecationOf(p) === null).map((p) => p.name),
    deprecated: props.filter((p) => deprecationOf(p) !== null).map((p) => p.name),
    unmappedFigma: R.figmaPropertiesUnmapped.filter((row) => row.tag === tag),
  };
}

/** The per-prop/per-property loss lists planComponent() writes into. */
function emptyPlanReport() {
  return {
    propsDeprecatedInCode: [],
    propsOmittedByContract: [],
    propsBoundToMissingFigmaProperty: [],
    contractOptionsMissingInFigma: [],
    propsUnmapped: [],
    optionsUnmapped: [],
    optionsMeaningAttributeOmitted: [],
    codeValuesWithNoFigmaOption: [],
    figmaPropertiesUnmapped: [],
    slotsOmittedByContract: [],
    slotsNotExpressedInFigma: [],
    slotsGatedWithoutContent: [],
    slotContentNotConnected: [],
    nestedChildRouting: [],
  };
}

/**
 * THE convention resolver, shared: what every Figma property of a set pairs
 * with in code, by exactly the rules the Code Connect templates are built
 * with (contract bindings, then the conventions, deprecated props never).
 * scripts/contracts/figma/build-annotation-ops.mjs pairs every property no
 * contract binding claims through THIS, so the Development note on a set and
 * the Dev Mode snippet attached to it cannot disagree (review 2026-11-29 §3.2:
 * the note said al-input `Show Label` had no pairing while the template mapped
 * it to `hideLabel`).
 *
 * @param {object} o
 * @param {object} o.contract           one component contract
 * @param {{name: string, type: string, values?: string[]|null}[]} o.figmaProperties
 *                                      the set's properties, as observed
 * @param {Map<string, Map<string,string>>} [o.deprecated]  tag -> prop -> CEM
 *                                      @deprecated text (default: the al CEM)
 * @param {Set<string>} [o.covered]     tags with Code Connect (swap content)
 * @returns {{ byProperty: Map<string, object>, deprecated: string[] }}
 *   byProperty: name -> one of
 *     { kind: 'prop', how, codeProp, attribute, figmaType, invert?, defaultTrue? }
 *     { kind: 'slot-gate', slot, type, trueOption, inSnippet }
 *     { kind: 'slot-text', slot }
 *     { kind: 'slot-swap', slot, inSnippet }
 *     { kind: 'unmapped', reason }
 */
export function resolveFigmaProperties({ contract, figmaProperties, deprecated = null, covered = null }) {
  const tag = contract.id;
  const report = emptyPlanReport();
  const ctx = {
    project: GENERATED_PROJECT,
    report,
    // No observation (a pending set): contract bindings only, nothing validated.
    projection: { components: Array.isArray(figmaProperties) ? { [tag]: { componentProperties: figmaProperties } } : null },
    covered: covered ?? new Set([tag]),
    deprecated: deprecated ?? loadCem().deprecatedByTag,
    slotVariants: new Map(),
  };
  const plan = planComponent(contract, ctx);
  const byProperty = new Map();
  for (const b of plan.bindings) {
    byProperty.set(b.figmaProp, {
      kind: 'prop',
      how: b.how,
      codeProp: b.codeProp,
      attribute: b.attribute,
      figmaType: b.figmaType,
      ...(b.invert ? { invert: true } : {}),
      ...(b.defaultTrue ? { defaultTrue: true } : {}),
    });
  }
  for (const s of plan.slots) {
    const gate = s.gate ?? s.declaredGate;
    if (gate && !byProperty.has(gate.figmaProp)) {
      byProperty.set(gate.figmaProp, { kind: 'slot-gate', slot: s.name, type: gate.type, trueOption: gate.trueOption ?? null, inSnippet: !!s.gate });
    }
    if (s.text && !byProperty.has(s.text)) byProperty.set(s.text, { kind: 'slot-text', slot: s.name });
    const swap = s.swap ?? s.declaredSwap;
    if (swap && !byProperty.has(swap.figmaProp)) byProperty.set(swap.figmaProp, { kind: 'slot-swap', slot: s.name, inSnippet: !!s.swap });
  }
  for (const row of report.figmaPropertiesUnmapped) {
    if (!byProperty.has(row.property)) byProperty.set(row.property, { kind: 'unmapped', reason: row.reason });
  }
  return { byProperty, deprecated: plan.deprecated };
}

/**
 * The @deprecated props per tag, for callers of resolveFigmaProperties().
 * `layers` are further CEM files (a brand layer) whose declarations REPLACE
 * the base library's for every tag they declare: a brand layer's own element
 * is the API its contracts describe.
 */
export function loadCemDeprecations(layers = []) {
  const merged = new Map(loadCem().deprecatedByTag);
  for (const file of layers) {
    const layer = loadCem(file);
    for (const tag of layer.declared) {
      if (layer.deprecatedByTag.has(tag)) merged.set(tag, layer.deprecatedByTag.get(tag));
      else merged.delete(tag);
    }
  }
  return merged;
}

// ── emit ────────────────────────────────────────────────────────────────

const I = (expr) => '${' + expr + '}';

/**
 * A Figma component name -> the kebab-case name code uses for it, as a
 * template expression. Phosphor's glyph components are its PascalCase export
 * names, and the rule is exact over all 1,512 glyphs in
 * libs/al-web-components/components/icon/catalog.ts (`name` <- `pascalName`,
 * asserted by scripts/__tests__/code-connect.test.mjs): ArrowArcLeft ->
 * arrow-arc-left, ArrowUDownLeft -> arrow-u-down-left, CellSignalX ->
 * cell-signal-x. Kept as one expression because a template may not define
 * functions the static renderers can call.
 */
export function kebabFromComponentName(name) {
  return String(name)
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase();
}
const KEBAB_EXPR = (subject) =>
  `${subject}.trim().replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')` +
  `.replace(/[\\s_]+/g, '-').toLowerCase()`;

/**
 * Statements shared by both surfaces, plus the expressions the example uses.
 * Everything stays inside the template subset the static renderers agree on:
 * const declarations, figma.code, getEnum/getBoolean/getString/
 * getInstanceSwap/findConnectedInstances/executeTemplate, `.map` with an arrow
 * expression, ?:, &&, ||, ===, !==.
 */
function buildStatements(plan) {
  const take = nameAllocator();
  const lines = [];
  const attrs = [];
  for (const b of plan.bindings) {
    const v = take(b.codeProp, { verbatim: true });
    let call;
    if (b.kind === 'enum' || b.kind === 'flag') {
      const valued = b.entries.map(([option, value]) => [option, typeof value === 'boolean' ? String(value) : jsString(value), null]);
      const blank = (b.omittedOptions ?? []).map(([option, why]) => [option, 'undefined', why]);
      const all = [...valued, ...blank].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
      call = blank.length
        ? `instance.getEnum(${jsString(b.figmaProp)}, {\n${all
            .map(([option, value, why]) => `  ${jsKey(option)}: ${value},${why ? ` // ${why}` : ''}`)
            .join('\n')}\n})`
        : `instance.getEnum(${jsString(b.figmaProp)}, { ${all.map(([option, value]) => `${jsKey(option)}: ${value}`).join(', ')} })`;
    } else if (b.kind === 'boolean') {
      call = b.invert
        ? `instance.getBoolean(${jsString(b.figmaProp)}, { true: undefined, false: true })`
        : `instance.getBoolean(${jsString(b.figmaProp)})`;
    } else if (b.kind === 'componentName') {
      // The component the swap renders, read from the set's ONE nested
      // instance rather than getInstanceSwap(): the live Icon master holds its
      // glyph in the native slot "icon Container" and leaves its "Icon" swap
      // unwired (figma-lint, 2026-11-29), and getInstanceSwap only reaches a
      // layer the property is wired to. Either way the glyph is the master's
      // only nested instance (build-set-code.mjs finds it the same way). Zero
      // or several nested instances print no attribute rather than a guess.
      const layers = take(`${b.codeProp} Layers`);
      lines.push(
        `// ${commentSafe(b.figmaProp)} (INSTANCE_SWAP) -> ${b.codeProp}: the name of the component it renders, kebab-cased ` +
          '(Phosphor: ArrowArcLeft -> arrow-arc-left)'
      );
      lines.push(`const ${layers} = instance.findLayers((node) => node.type === 'INSTANCE')`);
      lines.push(
        `const ${v} = ${layers}.length === 1 ? ${layers}.map((node) => figma.code\` ${b.attribute}="${I(KEBAB_EXPR('node.name'))}"\`) : ''`
      );
      attrs.push({ ...b, v });
      continue;
    } else {
      call = `instance.getString(${jsString(b.figmaProp)})`;
    }
    lines.push(`// ${commentSafe(b.figmaProp)} (${b.figmaType}${b.invert ? ', inverted' : ''}) -> ${b.codeProp}`);
    lines.push(`const ${v} = ${call}`);
    attrs.push({ ...b, v });
  }

  // Slot content, in slot order. Each piece is { markup, cond, block }:
  // `block` pieces start on their own line, and the closing tag gets a line
  // break only while at least one of them rendered something — so a leaf
  // reads `<al-badge>New</al-badge>` and a composite one child per line.
  const pieces = [];
  for (const s of plan.slots) {
    if (!s.hasContent) continue;
    const label = s.name ? `slot "${s.name}"` : 'the default slot';
    let gate = null;
    if (s.gate) {
      gate = take(s.gate.figmaProp);
      lines.push(`// ${commentSafe(s.gate.figmaProp)} (${s.gate.type}) -> shows ${label}`);
      lines.push(
        s.gate.type === 'VARIANT'
          ? `const ${gate} = instance.getEnum(${jsString(s.gate.figmaProp)}, { ${jsKey(s.gate.trueOption)}: true })`
          : `const ${gate} = instance.getBoolean(${jsString(s.gate.figmaProp)})`
      );
    }
    if (s.text) {
      const v = take(s.text);
      lines.push(`// ${commentSafe(s.text)} (TEXT) -> ${label}`);
      lines.push(`const ${v} = instance.getString(${jsString(s.text)})`);
      pieces.push(s.name ? { kind: 'named-text', gate, v, slot: s.name } : { kind: 'text', gate, v });
    }
    if (s.swap) {
      const v = take(s.swap.figmaProp);
      const ids = s.swap.candidates.map((t) => `${v}.codeConnectId() === ${jsString(t)}`);
      lines.push(`// ${commentSafe(s.swap.figmaProp)} (INSTANCE_SWAP) -> ${label}, once the swapped component has Code Connect`);
      lines.push(`const ${v} = instance.getInstanceSwap(${jsString(s.swap.figmaProp)})`);
      const code = take(`${s.swap.figmaProp} Code`);
      lines.push(
        `const ${code} = ${v} && ${v}.type === 'INSTANCE' && ${v}.hasCodeConnect() && ` +
          `${ids.length > 1 ? `(${ids.join(' || ')})` : ids[0]} ? ` +
          `figma.code\`\n  ${I(`${v}.executeTemplate().metadata.props.${slotVariantKey(s.name)}`)}\` : ''`
      );
      pieces.push({ kind: 'swap', gate, v: code });
    }
    if (s.children.length || s.anyExcept) {
      const v = take(s.name ? `${s.name} Children` : 'children');
      const filter = s.children.length
        ? s.children.map((t) => `node.codeConnectId() === ${jsString(t)}`).join(' || ')
        : s.anyExcept.length
          ? s.anyExcept.map((t) => `node.codeConnectId() !== ${jsString(t)}`).join(' && ')
          : 'true';
      const rendered = s.name
        ? `node.executeTemplate().metadata.props.${slotVariantKey(s.name)}`
        : 'node.executeTemplate().example';
      lines.push(
        `// Nested instances with Code Connect -> ${label}` +
          (s.children.length
            ? ` (${s.children.join(', ')})`
            : s.anyExcept.length
              ? ` (any except ${s.anyExcept.join(', ')}: drawn by the component itself or routed to another slot)`
              : '')
      );
      lines.push(
        `const ${v} = instance.findConnectedInstances((node) => ${filter}).map((node) => figma.code\`\n  ${I(rendered)}\`)`
      );
      pieces.push({ kind: 'list', gate, v });
    }
  }
  return { lines, attrs, pieces };
}

/** `${...}` for one piece of slot content, and the condition it rendered something. */
function renderPiece(p) {
  const gated = (expr) => (p.gate ? `${p.gate} && ${expr}` : expr);
  if (p.kind === 'text') {
    return { markup: p.gate ? I(`${p.gate} ? ${p.v} : ''`) : I(p.v), rendered: null };
  }
  if (p.kind === 'named-text') {
    return {
      markup: I(`${gated(p.v)} ? figma.code\`\n  <span slot="${p.slot}">${I(p.v)}</span>\` : ''`),
      rendered: gated(p.v),
    };
  }
  // A swap is already '' and a child list already [] when there is nothing.
  return {
    markup: p.gate ? I(`${p.gate} ? ${p.v} : ''`) : I(p.v),
    rendered: gated(p.kind === 'list' ? `${p.v}.length` : p.v),
  };
}

/** The markup the example (and each slotted variant) renders. */
function renderMarkup(plan, surface, built, slotAttr) {
  const tagName = surface === 'wc' ? plan.tag : plan.react.component;
  const attrText = built.attrs
    .map((a) => {
      // Already ` name="…"` markup (or ''), the same on both surfaces.
      if (a.kind === 'componentName') return I(a.v);
      // A default-true boolean prints only its FALSE side; the true option is
      // the omitted default. React needs the literal too: renderProp(name,
      // false) renders '' (code-connect 2.1.1 react/parser_template_helpers).
      if (a.defaultTrue) {
        if (surface === 'react') return I(`${a.v} === false ? ' ${a.codeProp}={false}' : ''`);
        return a.falseAttribute ? I(`${a.v} === false ? ' ${a.attribute}="false"' : ''`) : '';
      }
      if (surface === 'react') return I(`figma.helpers.react.renderProp(${jsString(a.codeProp)}, ${a.v})`);
      if (a.kind === 'flag' || a.kind === 'boolean') return I(`${a.v} ? ' ${a.attribute}' : ''`);
      return I(`${a.v} ? \` ${a.attribute}="${I(a.v)}"\` : ''`);
    })
    .join('');
  const open = `<${tagName}${slotAttr ? ` slot="${slotAttr}"` : ''}${attrText}>`;
  const close = `</${tagName}>`;
  const rendered = built.pieces.map(renderPiece);
  const body = rendered.map((r) => r.markup).join('');
  // Block content starts each child on its own line; the closing tag follows
  // on a new line only when some block actually rendered.
  const blockConds = rendered.map((r) => r.rendered).filter(Boolean);
  const trailer = blockConds.length ? I(`${blockConds.join(' || ')} ? '\\n' : ''`) : '';
  return `${open}${body}${trailer}${close}`;
}

function renderTemplate(plan, surface, ctx) {
  const S = SURFACES[surface];
  const built = buildStatements(plan);
  const sourcePath = surface === 'wc' ? plan.wcSource : plan.react.file;
  const source = ctx.repoUrl ? `${ctx.repoUrl}/blob/${SOURCE_BRANCH}/${sourcePath}` : sourcePath;
  const component = surface === 'wc' ? plan.tag : plan.react.component;

  const mapped = plan.bindings.map((b) => `${b.figmaProp} -> ${b.codeProp}`);
  for (const s of plan.slots) {
    if (!s.hasContent) continue;
    const where = s.name ? `slot "${s.name}"` : 'default slot';
    if (s.gate) mapped.push(`${s.gate.figmaProp} -> shows ${where}`);
    if (s.text) mapped.push(`${s.text} -> ${where}`);
    if (s.swap) mapped.push(`${s.swap.figmaProp} -> ${where}`);
    if (s.children.length) mapped.push(`nested ${s.children.join('/')} -> ${where}`);
    else if (s.anyExcept) mapped.push(`nested components -> ${where}`);
  }
  /** ` * Label: a; b; c.` wrapped at ~100 columns. */
  const wrap = (label, items) => {
    if (!items.length) return [];
    const out = [];
    let line = ` * ${label}`;
    items.forEach((item, i) => {
      const text = `${commentSafe(item)}${i === items.length - 1 ? '.' : ';'}`;
      if (line.length + 1 + text.length > 100 && line.trim() !== `* ${label}`) {
        out.push(line);
        line = ` *   ${text}`;
      } else line += ` ${text}`;
    });
    out.push(line);
    return out;
  };

  const header = [
    `// url=${plan.figma.url}`,
    `// source=${source}`,
    `// component=${component}`,
    '/*',
    ' * GENERATED by scripts/contracts/build-code-connect.mjs — DO NOT HAND-EDIT.',
    ` * From .altitude/contracts/${ctx.project}/${plan.tag}.contract.json and the tracked canvas projection;`,
    ' * re-run `pnpm run code-connect`, gate with `pnpm run check:code-connect`.',
    ` * Figma "${commentSafe(plan.figma.componentSetName)}" (${plan.figma.nodeId}) -> ${S.label}.`,
    ...wrap('Mapped:', mapped),
    ...wrap('Not mapped (reasons in skipped.json):', plan.unmappedFigma.map((row) => `${row.property} (${row.type})`)),
    ...wrap('Omitted by the contract:', plan.omitted),
    ...wrap('Deprecated in code, never mapped:', plan.deprecated),
    ...(plan.hasFacts ? [] : [' * The canvas projection has no entry for this set: only contract bindings are mapped.']),
    ' */',
  ];

  const imports =
    surface === 'wc'
      ? plan.wcImports
      : [`import { ${plan.react.component} } from '${REACT_PACKAGE}'`];

  const variants = [...(ctx.slotVariants.get(plan.tag) ?? [])].sort();
  const metadata = variants.length
    ? [
        '  metadata: {',
        '    nestable: true,',
        '    props: {',
        ...variants.map((slotName) => `      ${slotVariantKey(slotName)}: figma.code\`${renderMarkup(plan, surface, built, slotName)}\`,`),
        '    },',
        '  },',
      ]
    : ['  metadata: { nestable: true },'];

  return [
    ...header,
    "import figma from 'figma'",
    '',
    'const instance = figma.selectedInstance',
    '',
    ...(built.lines.length ? [...built.lines, ''] : []),
    'export default {',
    `  example: figma.code\`${renderMarkup(plan, surface, built, null)}\`,`,
    imports.length ? '  imports: [' : '  imports: [],',
    ...(imports.length ? [...imports.map((line) => `    ${jsString(line)},`), '  ],'] : []),
    `  id: ${jsString(plan.tag)},`,
    ...metadata,
    '}',
    '',
  ].join('\n');
}

function renderConfig(surface) {
  const S = SURFACES[surface];
  return `${JSON.stringify(
    {
      $comment:
        'GENERATED by scripts/contracts/build-code-connect.mjs — do not hand-edit. Code Connect CLI 2.x ' +
        `template files, label "${S.label}". \`include\` is relative to this folder: run the CLI with ` +
        '`--dir .altitude/code-connect/altitude` (or from this folder). No `parser`: templates need none. ' +
        'See .altitude/CODE-CONNECT.md.',
      codeConnect: {
        include: [`*${S.suffix}`],
        label: S.label,
        language: S.language,
      },
    },
    null,
    2
  )}\n`;
}

/** The skip report. Every named loss, sorted, no timestamp. */
function renderSkipped(report) {
  const sortBy = (rows, ...keys) =>
    [...rows].sort((a, b) => {
      for (const key of keys) {
        const left = String(a[key] ?? '');
        const right = String(b[key] ?? '');
        if (left !== right) return left < right ? -1 : 1;
      }
      return 0;
    });
  return `${JSON.stringify(
    {
      $comment:
        'GENERATED by scripts/contracts/build-code-connect.mjs — do not hand-edit. ' +
        'Every component, prop, option, Figma property and slot this generator could not carry ' +
        'into a Code Connect template, named. Silence is the only forbidden failure: an entry ' +
        'appearing or disappearing here is a reviewable diff, and `--check` gates it.',
      project: report.project,
      inputs: report.inputs,
      counts: report.counts,
      componentsWithoutFigmaNodeId: [...report.componentsWithoutFigmaNodeId].sort(),
      componentsWithoutProjectionEntry: [...report.componentsWithoutProjectionEntry].sort(),
      componentsWithoutReactWrapper: [...report.componentsWithoutReactWrapper].sort(),
      componentsWithoutRegistration: sortBy(report.componentsWithoutRegistration, 'tag'),
      unparsedReactWrappers: report.unparsedReactWrappers,
      componentsOnAnotherFigmaFile: sortBy(report.componentsOnAnotherFigmaFile, 'tag'),
      propsDeprecatedInCode: sortBy(report.propsDeprecatedInCode, 'tag', 'prop'),
      propsOmittedByContract: sortBy(report.propsOmittedByContract, 'tag', 'prop'),
      propsBoundToMissingFigmaProperty: sortBy(report.propsBoundToMissingFigmaProperty, 'tag', 'prop'),
      contractOptionsMissingInFigma: sortBy(report.contractOptionsMissingInFigma, 'tag', 'prop', 'option'),
      propsUnmapped: sortBy(report.propsUnmapped, 'tag', 'prop'),
      optionsUnmapped: sortBy(report.optionsUnmapped, 'tag', 'prop', 'option'),
      optionsMeaningAttributeOmitted: sortBy(report.optionsMeaningAttributeOmitted, 'tag', 'prop', 'option'),
      codeValuesWithNoFigmaOption: sortBy(report.codeValuesWithNoFigmaOption, 'tag', 'prop', 'option'),
      figmaPropertiesUnmapped: sortBy(report.figmaPropertiesUnmapped, 'tag', 'property'),
      slotsOmittedByContract: sortBy(report.slotsOmittedByContract, 'tag', 'slot'),
      slotsNotExpressedInFigma: sortBy(report.slotsNotExpressedInFigma, 'tag', 'slot'),
      slotsGatedWithoutContent: sortBy(report.slotsGatedWithoutContent, 'tag', 'slot'),
      slotContentNotConnected: sortBy(report.slotContentNotConnected, 'tag', 'slot'),
      nestedChildRouting: sortBy(report.nestedChildRouting, 'tag', 'slot'),
    },
    null,
    2
  )}\n`;
}

// ── build ───────────────────────────────────────────────────────────────

/**
 * Derive every file this project should have, in memory.
 * @returns {{files: Map<string,string>, report: object, log: string[]}}
 */
export function build({ project = GENERATED_PROJECT, component = null } = {}) {
  const contractsDir = contractsDirFor(project);
  if (!existsSync(contractsDir)) {
    throw new Error(`no contracts directory at ${contractsDir}`);
  }

  const contractFiles = readdirSync(contractsDir)
    .filter((name) => name.endsWith('.contract.json'))
    .sort();
  const contracts = contractFiles.map((name) => readJson(join(contractsDir, name)));
  const pinned = contracts.filter((c) => c.bindings?.figma?.nodeId);

  // POSITIVE file identity: the project's registered Figma file must be known,
  // and a contract is emitted only when its url AND fileKey name that file.
  const registered = loadProjectFileKey(project);
  if (!registered.fileKey) {
    throw new Error(
      `no Figma fileKey registered for project "${project}" in .altitude/ds-projects.json — ` +
        'refusing to attach Code Connect to a file this generator cannot identify'
    );
  }
  const onAnotherFile = (c) => {
    const f = c.bindings.figma;
    const urlKey = fileKeyOfUrl(f.url);
    if (urlKey !== registered.fileKey) return `url names ${urlKey ?? 'no Figma file'}, not ${registered.fileKey}`;
    if (f.fileKey && f.fileKey !== registered.fileKey) return `bindings.figma.fileKey is ${f.fileKey}, not ${registered.fileKey}`;
    return null;
  };
  const covered = pinned.filter((c) => !onAnotherFile(c));
  const coveredTags = new Set(covered.map((c) => c.id));

  const react = loadReactWrappers();
  const cem = loadCem();
  const wcPackage = loadWcPackage();
  const rootPackage = existsSync(join(ROOT, 'package.json')) ? readJson(join(ROOT, 'package.json')) : null;
  const projection = loadProjection(coveredTags);

  const report = {
    project,
    inputs: {
      projection: projection.file
        ? { file: projection.file, factsDigest: projection.digest }
        : PROJECTION_OVERRIDE
          ? { file: '(--projection override)', factsDigest: projection.digest }
          : null,
      cem: cem.file,
      reactBarrel: react.barrel,
      figmaFile: { registry: registered.file, fileKey: registered.fileKey },
    },
    counts: {},
    componentsWithoutFigmaNodeId: contracts.filter((c) => !c.bindings?.figma?.nodeId).map((c) => c.id),
    componentsOnAnotherFigmaFile: pinned
      .filter((c) => onAnotherFile(c))
      .map((c) => ({ tag: c.id, detail: onAnotherFile(c) })),
    componentsWithoutProjectionEntry: [],
    componentsWithoutReactWrapper: [],
    componentsWithoutRegistration: [],
    unparsedReactWrappers: react.unparsed,
    ...emptyPlanReport(),
  };

  const ctx = {
    project,
    report,
    projection,
    covered: coveredTags,
    deprecated: cem.deprecatedByTag,
    repoUrl: repoUrlOf(rootPackage),
    slotVariants: new Map(),
  };

  const plans = [];
  for (const contract of covered) {
    const tag = contract.id;
    if (projection.components && !projection.components[tag]) report.componentsWithoutProjectionEntry.push(tag);
    const plan = planComponent(contract, ctx);

    // Web-component surface: public specifier + the REGISTRATION.md snippet.
    const sourceRel = String(contract.bindings?.code?.importPath ?? '').startsWith(`${wcPackage?.name}/`)
      ? `libs/al-web-components/${contract.bindings.code.importPath.slice(wcPackage.name.length + 1)}`
      : null;
    plan.wcSource = sourceRel ?? `.altitude/contracts/${project}/${tag}.contract.json`;
    const specifier = publicSpecifierFor(contract.bindings?.code?.importPath, wcPackage);
    const cls = cem.byTag.get(tag)?.className ?? null;
    if (specifier && cls) {
      plan.wcImports = [
        `import { registerAltitude } from '${publishedName(wcPackage.name)}/directives/register'`,
        `import { ${cls} } from '${publishedSpecifier(specifier, wcPackage.name)}'`,
        `registerAltitude({ mode: 'stable' }, [[${cls}.el, ${cls}]])`,
      ];
    } else {
      plan.wcImports = [];
      report.componentsWithoutRegistration.push({
        tag,
        reason: !specifier
          ? `no public specifier in ${wcPackage?.name ?? 'the package'} \`exports\` resolves ${contract.bindings?.code?.importPath}`
          : `the CEM declares no exported class for <${tag}>`,
      });
    }

    const wrapperKey = wrapperKeysFor(contract.bindings?.code?.importPath).find((key) => react.byKey.has(key));
    plan.react = wrapperKey ? react.byKey.get(wrapperKey) : null;
    if (!plan.react) report.componentsWithoutReactWrapper.push(tag);
    plans.push(plan);
  }

  // Children bound for a NAMED slot render their own slot="…" variant: work
  // out, across every parent, which variants each child template exports.
  for (const plan of plans) {
    for (const s of plan.slots) {
      if (!s.name) continue;
      for (const child of [...s.children, ...(s.swap?.candidates ?? [])]) {
        if (!coveredTags.has(child)) continue;
        if (!ctx.slotVariants.has(child)) ctx.slotVariants.set(child, new Set());
        ctx.slotVariants.get(child).add(s.name);
      }
    }
  }

  const files = new Map();
  for (const plan of plans) {
    if (component && plan.tag !== component) continue;
    files.set(`${plan.tag}${SURFACES.wc.suffix}`, renderTemplate(plan, 'wc', ctx));
    if (plan.react) files.set(`${plan.tag}${SURFACES.react.suffix}`, renderTemplate(plan, 'react', ctx));
  }

  const figmaPropertyCount = plans.reduce(
    (n, plan) => n + (projection.components?.[plan.tag]?.componentProperties?.length ?? 0),
    0
  );
  report.counts = {
    contracts: contracts.length,
    componentsCovered: covered.length,
    componentsSkipped: report.componentsWithoutFigmaNodeId.length + report.componentsOnAnotherFigmaFile.length,
    wcFiles: plans.length,
    reactFiles: plans.filter((plan) => plan.react).length,
    figmaProperties: figmaPropertyCount,
    figmaPropertiesUnmapped: report.figmaPropertiesUnmapped.length,
  };

  // Configs and the skip report only describe a FULL run.
  if (!component) {
    files.set(SURFACES.wc.config, renderConfig('wc'));
    files.set(SURFACES.react.config, renderConfig('react'));
    files.set('skipped.json', renderSkipped(report));
  }

  const log = [];
  log.push(
    `[code-connect] ${covered.length}/${contracts.length} components covered ` +
      `(${report.counts.wcFiles} Web Components + ${report.counts.reactFiles} React templates).`
  );
  if (report.componentsWithoutFigmaNodeId.length) {
    log.push(
      `[code-connect] skip (no pinned Figma nodeId, ${report.componentsWithoutFigmaNodeId.length}): ` +
        `${[...report.componentsWithoutFigmaNodeId].sort().join(', ')}`
    );
  }
  if (report.componentsOnAnotherFigmaFile.length) {
    log.push(
      `[code-connect] skip (pinned to another Figma file than ${registered.fileKey}, ${report.componentsOnAnotherFigmaFile.length}): ` +
        report.componentsOnAnotherFigmaFile.map((r) => `${r.tag} (${r.detail})`).join(', ')
    );
  }
  if (report.propsDeprecatedInCode.length) {
    log.push(
      `[code-connect] ${report.propsDeprecatedInCode.length} deprecated prop(s) never mapped: ` +
        report.propsDeprecatedInCode.map((r) => `${r.tag}.${r.prop}`).sort().join(', ')
    );
  }
  if (report.componentsWithoutReactWrapper.length) {
    log.push(
      `[code-connect] skip react (no exported @southleft/al-react wrapper, ${report.componentsWithoutReactWrapper.length}): ` +
        `${[...report.componentsWithoutReactWrapper].sort().join(', ')}`
    );
  }
  if (!projection.components) {
    log.push('[code-connect] WARNING no canvas projection — only contract bindings are mapped, unvalidated.');
  } else if (report.componentsWithoutProjectionEntry.length) {
    log.push(
      `[code-connect] no projection entry (contract bindings only): ${report.componentsWithoutProjectionEntry.sort().join(', ')}`
    );
  }
  if (report.propsBoundToMissingFigmaProperty.length) {
    log.push(
      `[code-connect] ${report.propsBoundToMissingFigmaProperty.length} binding(s) to a property the set lacks, not emitted: ` +
        report.propsBoundToMissingFigmaProperty.map((r) => `${r.tag}.${r.prop}->"${r.property}"`).join(', ')
    );
  }
  log.push(
    `[code-connect] ${report.counts.figmaProperties - report.counts.figmaPropertiesUnmapped}/${report.counts.figmaProperties} ` +
      `Figma properties mapped; ${report.propsOmittedByContract.length} prop(s) omitted by contract; ` +
      `${report.slotsNotExpressedInFigma.length} slot(s) the sets cannot express — all named in skipped.json.`
  );

  return { files, report, log };
}

// ── main ────────────────────────────────────────────────────────────────

function main() {
  const project = PROJECT ?? GENERATED_PROJECT;
  if (project !== GENERATED_PROJECT) {
    const why =
      REFUSALS[project] ??
      `only "${GENERATED_PROJECT}" has Figma node ids this generator trusts; no rule is recorded for "${project}".`;
    console.error(`[code-connect] REFUSING to generate for project "${project}": ${why}`);
    process.exit(2);
  }

  let built;
  try {
    built = build({ project, component: COMPONENT });
  } catch (error) {
    console.error(`[code-connect] ${error.message}`);
    process.exit(2);
  }
  const { files, log } = built;

  if (COMPONENT && files.size === 0) {
    console.error(
      `[code-connect] "${COMPONENT}" produced no files — either it has no contract in ` +
        `.altitude/contracts/${project}/ or it has no pinned Figma nodeId.`
    );
    process.exit(2);
  }

  const outDir = outDirFor(project);
  const ours = (name) => /\.figma\.(?:ts|tsx|js|jsx)$/.test(name) || name.endsWith('.json');
  const onDisk = existsSync(outDir) ? readdirSync(outDir).filter(ours) : [];

  if (CHECK) {
    const problems = [];
    for (const [name, content] of [...files].sort()) {
      const abs = join(outDir, name);
      if (!existsSync(abs)) {
        problems.push(`MISSING  ${project}/${name}`);
        continue;
      }
      if (readFileSync(abs, 'utf8') !== content) problems.push(`DRIFTED  ${project}/${name}`);
    }
    if (!COMPONENT) {
      for (const name of onDisk.sort()) {
        if (!files.has(name)) problems.push(`ORPHAN   ${project}/${name}`);
      }
    }
    if (problems.length) {
      for (const line of problems) console.error(line);
      console.error(
        `\n[code-connect] ${problems.length} file(s) disagree with the contracts. ` +
          'These files are GENERATED: re-run `node scripts/contracts/build-code-connect.mjs` and commit the result ' +
          'rather than hand-editing them. (Same principle as check:llms and check:contract-docs — a generated ' +
          'artifact is gated by re-running its generator.)'
      );
      process.exit(1);
    }
    for (const line of log) console.log(line);
    console.log(`[code-connect] OK — ${files.size} generated file(s) match the ${project} contracts.`);
    return;
  }

  mkdirSync(outDir, { recursive: true });
  for (const [name, content] of [...files].sort()) {
    writeFileSync(join(outDir, name), content, 'utf8');
  }
  if (!COMPONENT) {
    for (const name of onDisk.sort()) {
      if (!files.has(name)) {
        unlinkSync(join(outDir, name));
        console.log(`[code-connect] removed orphan ${project}/${name}`);
      }
    }
  }
  for (const line of log) console.log(line);
  console.log(`[code-connect] wrote ${files.size} file(s) to ${posixRel(outDir) || outDir}/`);
}

if (resolve(process.argv[1] ?? '') === resolve(fileURLToPath(import.meta.url))) main();
