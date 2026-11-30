#!/usr/bin/env node
/**
 * build-annotation-ops.mjs — the Figma component-set METADATA payload that
 * makes the canvas readable as an API.
 *
 * For every contract bound (or about to be bound) to a Figma component set it
 * emits, from the code side only:
 *
 *   annotations         four notes, one per file category —
 *                         Development   tag, import + registration path, React
 *                                       wrapper, Figma property <-> code table,
 *                                       code-only props, slots, events, parts
 *                         Interaction   the set's states, what triggers each and
 *                                       which tokens change, events fired
 *                         Accessibility element/role, keyboard map, ARIA-bearing
 *                                       props, focus, screen reader, the measured
 *                                       axe result (contrast included), the manual
 *                                       records, the authored obligations
 *                         Content       when to use, when not to use (with the
 *                                       component to use instead), writing rules
 *   description         the ONE shared set-description schema, imported from
 *                       build-metadata-ops.mjs (never forked)
 *   documentationLinks  the docs page (build-metadata-ops.mjs docsUrlFor)
 *   devResources        the docs page and the component's source file, linked
 *                       from the repo's own git remote
 *
 * Every line is derived — from the contract (.altitude/contracts/<project>/),
 * the authored guidance (apps/docs/src/content/guidance/**.yaml), the docs
 * registry (built from the CEM by apps/docs/src/lib/registry.mjs), the tracked
 * parity manifest's observation of the live set, the tracked axe reports
 * (.altitude/a11y/), the React wrappers and the Code Connect templates. A fact
 * the inputs do not carry is rendered as a NAMED gap ("not recorded"), never as
 * a plausible sentence, and each set lists its gaps in `gaps`.
 *
 * Nothing here touches geometry, variants or node structure: sets are addressed
 * by `bindings.figma.nodeId`, and a contract with no nodeId yet is emitted as
 * `pending` (its notes are generated and reviewable; the apply skips it by name)
 * so re-running after the contracts are refreshed picks it up.
 *
 * OUTPUT (tracked, deterministic: no timestamps, contracts in sorted order):
 *   .altitude/figma-metadata/<project>/annotation-ops.json        the payload
 *   .altitude/figma-metadata/<project>/apply-annotation-ops.js    one figma_execute
 *
 * The apply snippet is idempotent: file-guarded, every node checked positively
 * (id resolves, live, right type, right NAME), categories resolved by LABEL, and
 * annotations replaced PER CATEGORY — this generator's own notes (recognised by
 * their marker) and the legacy uncategorized a11y note build-metadata-ops.mjs
 * used to write are replaced; anything else, including hand-written notes in the
 * same categories, is kept and reported. Dev resources are added or renamed,
 * never deleted (a same-kind link at another URL is reported as stale).
 * The JSON is equally consumable tool-by-tool: per set, `figma_set_description
 * ({nodeId, description})`, `figma_manage_dev_resources({action:'add', items})`,
 * and `figma_set_annotations({nodeId, mode:'replace', annotations})` after
 * `figma_get_annotations` (keep what `replacePolicy` says to keep).
 *
 * Usage:
 *   node scripts/contracts/figma/build-annotation-ops.mjs [--project <id>]    write the payload
 *   node scripts/contracts/figma/build-annotation-ops.mjs --check             drift gate, exit 1 on drift
 *   node scripts/contracts/figma/build-annotation-ops.mjs --stage             also copy the payload to
 *        .altitude/figma-sync/<project>-annotation-ops.json, where scripts/figma-atoms/bridge-io.mjs serves it
 *   node scripts/contracts/figma/build-annotation-ops.mjs --tag al-button     print one set's ops, write nothing
 *   node scripts/contracts/figma/build-annotation-ops.mjs --self-test         invariants over the real inputs
 *   --repo-url <url>  override the git-remote-derived repository URL (a fork's clone, CI without a remote)
 *
 * Refresh the inputs first when the canvas changed: `pnpm run parity:refresh`
 * (the Figma side of the property table: the parity manifest's observed
 * properties, which the contract bindings are derived from too), and re-emit
 * contracts after any component change.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { excludedReasonFor, resolveProject } from '../../../libs/altitude-mcp/src/lib/ds-project.mjs';
import { normKey, PAIRING_CONVENTIONS } from '../../../libs/altitude-mcp/src/lib/contract-diff.mjs';
import { readManifest } from '../../../libs/altitude-mcp/src/lib/parity.mjs';
import { argOf, hasFlag } from '../../lib/argv.mjs';
import { loadCemDeprecations, resolveFigmaProperties } from '../build-code-connect.mjs';
import { axisPlansOf, buildDescription, docsUrlFor, tagForSlug } from './build-metadata-ops.mjs';
import { loadComponentConfig } from './component-config.mjs';
import { firstSentence, flat, loadGuidance } from './guidance-source.mjs';
import { fileGuardSnippet } from './plugin-snippets.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const GENERATOR = 'scripts/contracts/figma/build-annotation-ops.mjs';
const SCHEMA_VERSION = 1;
const OUT_DIR = '.altitude/figma-metadata';
const BRIDGE_PORT = 9229;

/** Recognises this generator's own notes on the canvas (replace-per-category). */
export const MARKER = 'build-annotation-ops';
const FOOTER = `_Generated from code by ${MARKER}. Edit the source, not this note._`;

/** The file's annotation categories, in the order notes are written. */
export const CATEGORIES = [
  { key: 'development', label: 'Development' },
  { key: 'interaction', label: 'Interaction' },
  { key: 'accessibility', label: 'Accessibility' },
  { key: 'content', label: 'Content' },
];

/** Category ids AS READ from each project's file (figma_get_annotation_categories,
 *  2026-11-29). Expectations only: the apply resolves every category by LABEL
 *  and reports an id that moved. A project with no entry resolves by label alone. */
const EXPECTED_CATEGORY_IDS = {
  altitude: { development: '1026:0', interaction: '1026:1', accessibility: '1026:2', content: '1026:3' },
};

/** How many legacy uncategorized notes the FIRST apply should replace, per
 *  project, as read from the live file (review 2026-11-29 §3.3: 16 on the
 *  altitude file). The apply reports the count it found against this: on the
 *  first run they must match, after it the count is 0. A project with no entry
 *  has no recorded expectation (the count is reported, not judged). */
const EXPECTED_LEGACY_NOTES = { altitude: 16 };

/** One line of the UNcategorized a11y note build-metadata-ops.mjs wrote before
 *  this generator owned annotations (its describeA11y() line shapes). A note
 *  with no category whose every line matches is that legacy note. */
export const LEGACY_LINE = '^- (?:element: <[a-z0-9-]+>|role: \\S+|key \\S+: .*|focus: .*|screen reader: .*)$';

/* ── small text helpers ──────────────────────────────────────────────────── */

const code = (s) => `\`${String(s).replace(/`/g, "'")}\``;
const list = (items) => items.map(code).join(', ');
const STATE_WORDS = /^(state|checked|selected|current|active|expanded|open|pressed|indeterminate|error|invalid|disabled|loading)$/i;
/** State-axis options that are browser interaction states, not attributes. Focus
 *  names no selector: components draw it from `:focus-visible`, `:focus` or
 *  `:focus-within`, and only the contract's own `a11y.focus` says which. */
const TRANSIENT = {
  hover: { label: 'hover', trigger: `pointer over the component (\`:hover\`)`, measured: 'hover' },
  focus: { label: 'focus', trigger: 'keyboard focus', measured: 'focus' },
  focused: { label: 'focus', trigger: 'keyboard focus', measured: 'focus' },
  active: { label: 'press', trigger: `while pressed (\`:active\`)`, measured: 'active' },
  pressed: { label: 'press', trigger: `while pressed (\`:active\`)`, measured: 'active' },
};

/* ── inputs ──────────────────────────────────────────────────────────────── */

/** `git@github.com:o/r.git`, `ssh://git@github.com/o/r`, `git+https://u@github.com/o/r.git` -> `https://github.com/o/r`. */
export function normalizeRepoUrl(raw) {
  const s = String(raw ?? '').trim().replace(/^git\+/, '');
  if (!s) return null;
  const forms = [
    /^git@([^:]+):(.+?)(?:\.git)?\/?$/,
    /^ssh:\/\/(?:[^@/]+@)?([^/]+)\/(.+?)(?:\.git)?\/?$/,
    /^https?:\/\/(?:[^@/]+@)?([^/]+)\/(.+?)(?:\.git)?\/?$/,
  ];
  for (const re of forms) {
    const m = re.exec(s);
    if (m) return `https://${m[1]}/${m[2]}`;
  }
  return null;
}

/** The repository the source links point at: `--repo-url`, else `git remote get-url origin`,
 *  else the published package's `repository`. A remote that disagrees with the package is
 *  reported (a fork's clone emits links into the fork). */
function repository() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'libs/al-web-components/package.json'), 'utf8'));
  const published = normalizeRepoUrl(typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url);
  const override = argOf('--repo-url');
  if (override) return { url: normalizeRepoUrl(override), source: '--repo-url', published };
  try {
    const raw = execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const url = normalizeRepoUrl(raw);
    if (url) return { url, source: 'git remote origin', published };
  } catch {
    /* no git or no origin: fall through to the published package */
  }
  return { url: published, source: 'libs/al-web-components/package.json repository', published };
}

/** The docs site's own modules, loaded the way its gates load them. `repoRoot()`
 *  there resolves the monorepo from the WORKING directory, hence the chdir. */
async function loadDocs(projectId) {
  process.chdir(ROOT);
  const at = (p) => pathToFileURL(join(ROOT, p)).href;
  const { findProject } = await import(at('apps/docs/src/lib/projects.mjs'));
  const { contextFor } = await import(at('apps/docs/src/lib/context.mjs'));
  const a11y = await import(at('apps/docs/src/lib/a11y.mjs'));
  const { REACT_PACKAGE } = await import(at('apps/docs/src/lib/registration.mjs'));
  const docsProject = findProject(projectId);
  if (!docsProject) throw new Error(`[annotation-ops] the docs site has no project "${projectId}".`);
  const context = contextFor(docsProject);
  return { docsProject, registry: context.registry, a11yFor: a11y.a11yFor, a11yReport: a11y.A11Y_REPORT, REACT_PACKAGE };
}

/**
 * The live set's component properties as last OBSERVED, per tag: the tracked
 * parity manifest's `figmaContract.props` (parity:refresh). The same observation
 * the contract bindings are derived from, so the table and the bindings agree;
 * the canvas projection is older and was not refreshed with it. Used only when
 * the manifest's pinned node is the contract's — a deleted set's last
 * observation (al-skeleton's) is not a description of anything on the canvas.
 */
function loadObservations(project) {
  const manifest = readManifest(project);
  const file = project.resolved.parityManifest.slice(ROOT.length + 1);
  const forTag = (tag, nodeId) => {
    const entry = manifest?.components?.[tag];
    const props = entry?.figmaContract?.props;
    if (!nodeId || !props || entry?.figma?.nodeId !== nodeId) return null;
    return Object.entries(props).map(([name, p]) => ({ name, type: p.type, values: p.options ?? null }));
  };
  return { file: manifest ? file : null, observedAt: manifest?.figmaLastRefreshed ?? null, forTag };
}

/** React wrapper event map, read from the wrapper source: event name -> React prop. */
function reactEventsOf(record) {
  if (!record?.react) return null;
  const name = record.react.replace(/^AL/, '');
  const file = join(ROOT, 'libs/al-react/src/components', name, `${name}.tsx`);
  if (!existsSync(file)) return null;
  const block = /events:\s*\{([\s\S]*?)\}\s*\}\s*\)/.exec(readFileSync(file, 'utf8'));
  if (!block) return null;
  const map = new Map();
  for (const m of block[1].matchAll(/(\w+)\s*:\s*'([^']+)'/g)) map.set(m[2], m[1]);
  return map;
}

/** The tag's Code Connect templates (`scripts/contracts/build-code-connect.mjs` output), by
 *  file name. Whether they are PUBLISHED is a Figma-side fact this generator cannot see. */
function codeConnectFilesOf(projectId, tag) {
  const dir = join(ROOT, '.altitude/code-connect', projectId);
  if (!existsSync(dir)) return { dir: null, files: [] };
  const files = readdirSync(dir).filter((f) => f.startsWith(`${tag}.`) && /\.figma\.tsx?$/.test(f)).sort();
  return { dir: `.altitude/code-connect/${projectId}/`, files };
}

/* ── Figma property <-> code ─────────────────────────────────────────────── */

/** How one option of a VARIANT axis is reached from code, as display text. */
function optionText(axis, option, { contract, config, plans, deprecated = new Set() }) {
  const recipe = config.variantAttributes?.[axis]?.[option];
  if (recipe && (!Object.keys(recipe).length || Object.keys(recipe).some((name) => !deprecated.has(name)))) {
    const attrs = Object.entries(recipe)
      .filter(([name, raw]) => raw !== false && !deprecated.has(name))
      .map(([name, raw]) => {
        const prop = (contract.props ?? []).find((p) => p.name === name);
        const attr = prop?.bindings?.code?.attribute ?? name;
        return raw === true || raw === 'true' ? attr : `${attr}="${raw}"`;
      });
    return attrs.length ? attrs.map(code).join(' ') : 'nothing set';
  }
  const slotAxis = (config.caseAxes ?? []).find(
    (a) => a.property === axis && typeof a.slot === 'string' && (contract.slots ?? []).some((s) => s.name === a.slot),
  );
  if (slotAxis && ['yes', 'no'].includes(normKey(option))) {
    const slot = slotAxis.slot ? `${code(slotAxis.slot)} slot` : 'default slot';
    return normKey(option) === 'yes' ? `${slot} filled` : `${slot} empty`;
  }
  const hit = plans.get(axis)?.get(normKey(option));
  if (hit?.attr) return hit.attr.value === 'true' ? code(hit.attr.name) : code(`${hit.attr.name}="${hit.attr.value}"`);
  if (normKey(axis) === 'state' && TRANSIENT[normKey(option)]) return `interaction state (${TRANSIENT[normKey(option)].label})`;
  if (hit?.note) return hit.note;
  if (normKey(option) === 'default') return 'default (nothing set)';
  return null;
}

/** A TEXT property's code side: a bound prop, else the visible-text home the contract describes. */
function textPairing(name, contract) {
  const bound = (contract.props ?? []).find(
    (p) => p.bindings?.figma?.kind === 'TEXT' && p.bindings.figma.property === name,
  );
  if (bound) return code(bound.bindings?.code?.attribute ?? bound.name);
  if (!PAIRING_CONVENTIONS.some((c) => c.codeProp === 'label' && c.canvasPattern.test(name))) return null;
  // A prop curated `omit: true` is kept out of Figma by design; never pair a canvas property with it.
  const label = (contract.props ?? []).find((p) => p.name === 'label' && !p.bindings?.figma?.omit);
  const labelLead = firstSentence(label?.description ?? '');
  if (label && /\b(visible|legend)\b/i.test(labelLead)) return `${code('label')} (“${labelLead}”)`;
  const slot = (contract.slots ?? []).find((s) => s.name === '');
  const slotLead = firstSentence(slot?.description ?? '');
  if (slot && /\b(text|label|message)\b/i.test(slotLead)) return `default slot text (“${slotLead}”)`;
  return null;
}

/**
 * The Figma property table, one row per canvas property, plus the canvas
 * properties with NO recorded code pairing (named, never dropped).
 *
 * The canvas side is the parity manifest's observation of this set when there
 * is one, else the contract's own bound properties (a pending set) — and the
 * note says which.
 */
export function figmaPairing({ contract, observedProps, config, deprecated = null }) {
  const observed = Array.isArray(observedProps) && observedProps.length > 0;
  // THE resolver the Code Connect templates are built with
  // (scripts/contracts/build-code-connect.mjs): every property no contract
  // binding claims is paired by it and nothing else, so this note and the Dev
  // Mode snippet attached to the same set cannot disagree (review 2026-11-29
  // §3.2). Deprecated props come back too: neither side ever maps one.
  const resolved = resolveFigmaProperties({ contract, figmaProperties: observed ? observedProps : null, deprecated });
  const deprecatedProps = new Set(resolved.deprecated);
  // Option text never names a deprecated prop either (al-menu-item State=Focus is not `isFocused`).
  const plans = axisPlansOf({ ...contract, props: (contract.props ?? []).filter((p) => !deprecatedProps.has(p.name)) });
  const bound = new Map();
  for (const p of contract.props ?? []) {
    const f = p.bindings?.figma;
    const property = f?.property ?? f?.pairWith ?? null;
    if (!f || f.omit || !property || deprecatedProps.has(p.name)) continue;
    if (!bound.has(property)) bound.set(property, { type: f.kind, values: f.options ?? null, props: [] });
    bound.get(property).props.push(p);
  }
  const properties = observed
    ? observedProps.map((cp) => ({ ...cp }))
    : [...bound.entries()].map(([name, b]) => ({ name, type: b.type, values: b.values }));
  const ORDER = { VARIANT: 0, BOOLEAN: 1, TEXT: 2, INSTANCE_SWAP: 3 };
  properties.sort((a, b) => (ORDER[a.type] ?? 9) - (ORDER[b.type] ?? 9) || a.name.localeCompare(b.name));

  const rows = [];
  const unpaired = [];
  const unpairedReasons = new Map();
  const pairedSlots = new Map();
  const pairedProps = new Set();
  const propOf = (name) => (contract.props ?? []).find((p) => p.name === name) ?? null;
  const slotLead = (name) => firstSentence((contract.slots ?? []).find((s) => s.name === name)?.description ?? '');
  /** A row for a pairing the shared resolver made — the same one the snippet makes. */
  const resolverRow = (cp, r) => {
    if (r.kind === 'prop') {
      pairedProps.add(r.codeProp);
      const attr = r.attribute ?? r.codeProp;
      if (r.figmaType === 'INSTANCE_SWAP') return `- ${code(cp.name)} → ${code(attr)}: the swapped component's name, kebab-cased`;
      if (cp.type === 'BOOLEAN') {
        return `- ${code(cp.name)} → ${code(attr)}${r.invert ? ` (inverse: ${cp.name} off = ${code(attr)} set)` : ' (on = set)'}`;
      }
      const lead = firstSentence(propOf(r.codeProp)?.description ?? '');
      return `- ${code(cp.name)} → ${code(attr)}${lead ? ` (“${lead}”)` : ''}`;
    }
    if (!pairedSlots.has(r.slot)) pairedSlots.set(r.slot, cp.name);
    const slot = r.slot ? `${code(r.slot)} slot` : 'default slot';
    if (r.kind === 'slot-gate') {
      if (cp.type !== 'VARIANT') return `- ${code(cp.name)} → ${slot} (on = content slotted)`;
      return `- ${code(cp.name)}: ${(cp.values ?? []).map((o) => `${o} → ${slot} ${o === r.trueOption ? 'filled' : 'empty'}`).join(' · ')}`;
    }
    if (r.kind === 'slot-text') {
      const lead = slotLead(r.slot);
      return `- ${code(cp.name)} → ${slot} text${lead ? ` (“${lead}”)` : ''}`;
    }
    return `- ${code(cp.name)} → ${slot} content`;
  };
  for (const cp of properties) {
    const r = resolved.byProperty.get(cp.name) ?? null;
    if (!bound.has(cp.name)) {
      if (r && r.kind !== 'unmapped') {
        rows.push(resolverRow(cp, r));
        continue;
      }
      // Nothing to set in code, by the snippet's rules too: a one-value axis,
      // or interaction states only. Describing those is not a pairing. Any
      // OTHER unclaimed property is unpaired here exactly as it is unmapped in
      // the snippet — never paired by a rule the snippet does not use.
      const options = cp.type === 'VARIANT' ? cp.values ?? [] : [];
      if (options.length && options.every((o) => normKey(o) === 'default')) {
        rows.push(`- ${code(cp.name)}: ${options.join(', ')} only — a one-value axis, nothing to set in code`);
        continue;
      }
      const states = options.map((option) => ({
        option,
        text:
          normKey(option) === 'default'
            ? 'default (nothing set)'
            : normKey(cp.name) === 'state' && TRANSIENT[normKey(option)]
              ? `interaction state (${TRANSIENT[normKey(option)].label})`
              : null,
      }));
      if (states.length && states.every((s) => s.text) && states.some((s) => s.text !== 'default (nothing set)')) {
        rows.push(`- ${code(cp.name)}: ${states.map(({ option, text }) => `${option} → ${text}`).join(' · ')}`);
        continue;
      }
      unpaired.push(cp.name);
      unpairedReasons.set(cp.name, r?.reason ?? 'no binding or convention pairs it');
      continue;
    }
    if (cp.type !== 'VARIANT' && r && r.kind === 'prop' && r.how === 'contract') {
      rows.push(resolverRow(cp, r));
      continue;
    }
    if (cp.type === 'VARIANT') {
      const options = cp.values ?? bound.get(cp.name)?.values ?? [];
      const mapped = options.map((option) => ({ option, text: optionText(cp.name, option, { contract, config, plans, deprecated: deprecatedProps }) }));
      const props = bound.get(cp.name)?.props ?? [];
      // 1:1 enum axis: every option is `<prop>="<same word>"` -> one compact line.
      const enumProp = props.length === 1 && props[0].type !== 'boolean' ? props[0] : null;
      const oneToOne =
        enumProp &&
        mapped.every(({ option, text }) => text === code(`${enumProp.bindings?.code?.attribute ?? enumProp.name}="${option.toLowerCase()}"`));
      if (oneToOne) {
        const attr = enumProp.bindings?.code?.attribute ?? enumProp.name;
        pairedProps.add(enumProp.name);
        rows.push(`- ${code(cp.name)} → ${code(attr)}: ${options.map((o) => code(o.toLowerCase())).join(' | ')}`);
        continue;
      }
      if (options.length && options.every((o) => normKey(o) === 'default')) {
        rows.push(`- ${code(cp.name)}: ${options.join(', ')} only — a one-value axis, nothing to set in code`);
        continue;
      }
      if (mapped.every((m) => m.text === null || m.text === 'default (nothing set)')) {
        unpaired.push(cp.name);
        unpairedReasons.set(cp.name, r?.reason ?? 'the contract binds it, but no option maps to a code value');
        continue;
      }
      for (const p of props) pairedProps.add(p.name);
      for (const recipe of Object.values(config.variantAttributes?.[cp.name] ?? {})) {
        for (const name of Object.keys(recipe ?? {})) pairedProps.add(name);
      }
      const slotAxis = (config.caseAxes ?? []).find((a) => a.property === cp.name && typeof a.slot === 'string');
      if (slotAxis) pairedSlots.set(slotAxis.slot, cp.name);
      rows.push(`- ${code(cp.name)}: ${mapped.map(({ option, text }) => `${option} → ${text ?? 'no code mapping recorded'}`).join(' · ')}`);
      continue;
    }
    if (cp.type === 'BOOLEAN') {
      const prop = bound.get(cp.name)?.props?.[0];
      if (prop) {
        const attr = prop.bindings?.code?.attribute ?? prop.name;
        pairedProps.add(prop.name);
        const inverse = /^show\b/i.test(cp.name) && /^hide[A-Z]/.test(prop.name);
        rows.push(`- ${code(cp.name)} → ${code(attr)}${inverse ? ` (inverse: ${cp.name} off = ${code(attr)} set)` : ' (on = set)'}`);
        continue;
      }
    }
    if (cp.type === 'BOOLEAN' || cp.type === 'INSTANCE_SWAP') {
      const conv = PAIRING_CONVENTIONS.find(
        (c) => c.codeSlot && c.canvasPattern.test(cp.name) && (contract.slots ?? []).some((s) => s.name === c.codeSlot),
      );
      if (conv) {
        pairedSlots.set(conv.codeSlot, cp.name);
        rows.push(`- ${code(cp.name)} → ${code(conv.codeSlot)} slot${cp.type === 'BOOLEAN' ? ' (on = content slotted)' : ' content'}`);
        continue;
      }
    }
    if (cp.type === 'TEXT') {
      const text = textPairing(cp.name, contract);
      if (text) {
        if (text.startsWith('default slot')) pairedSlots.set('', cp.name);
        else if (text.startsWith(code('label'))) pairedProps.add('label');
        rows.push(`- ${code(cp.name)} → ${text}`);
        continue;
      }
    }
    unpaired.push(cp.name);
    unpairedReasons.set(cp.name, r?.reason ?? 'the contract binding does not resolve to a code mapping');
  }
  return {
    rows,
    unpaired,
    unpairedReasons,
    observed,
    pairedSlots,
    pairedProps,
    properties,
    deprecated: [...deprecatedProps].sort(),
  };
}

/* ── the four notes ──────────────────────────────────────────────────────── */

function developmentNote(c) {
  const { contract, record, pairing, brandLayer, REACT_PACKAGE, reactEvents } = c;
  const tag = contract.id;
  const L = [`**Development** · ${code(tag)}`];
  if (record) {
    const fromLayer = Boolean(brandLayer) && record.libraryWorkspace === brandLayer.workspace;
    L.push(`- **Web component:** ${code(`import '${record.importPath}';`)} defines ${code(`<${tag}>`)} once ${code('window.alAutoRegistry = true')} is set inline in ${code('<head>')} before any module (.altitude/REGISTRATION.md, path 1).`);
    if (fromLayer) {
      L.push(`- **Brand layer:** ships in ${code(brandLayer.workspace)}${brandLayer.isPrivate ? ' (a private workspace package, consumed inside this repo)' : ''}.${brandLayer.supersedes?.[tag] ? ` It captures the base ${code(`<${tag}>`)} tag, so load order is load-bearing (.altitude/BRAND-LAYER.md).` : ''}`);
    }
    L.push(
      record.react
        ? `- **React:** ${code(`import { ${record.react} } from '${REACT_PACKAGE}';`)} (the wrapper registers a versioned tag itself; no flag).`
        : '- **React:** no wrapper ships for this component.',
    );
    // Path 3 is documented for the shared library; a brand layer's tag capture is load-order based, so no MFE line is claimed for it.
    if (!fromLayer) {
      L.push(`- **Micro-frontend:** ${code(`registerAltitude({ mode: 'versioned', suffix }, [[${record.className}.el, ${record.className}]])`)}, importing ${code(record.className)} from ${code(record.importPath)} (path 3).`);
    }
  } else {
    L.push('- **Import:** not in the docs registry (no components/<dir>/<dir>.ts declaration in the CEM), so no import line is generated.');
  }
  const cc = c.codeConnect;
  L.push(
    cc.files.length
      ? `- **Code Connect:** ${list(cc.files)} in ${code(cc.dir)} (publishing is tracked in Figma, not here).`
      : `- **Code Connect:** no template for this tag${cc.dir ? ` in ${code(cc.dir)}` : ''}.`,
  );

  L.push('', `**Figma property → code**${pairing.observed ? '' : ' (canvas not observed yet: rows come from the contract\'s own bindings)'}`);
  if (pairing.rows.length) L.push(...pairing.rows);
  else L.push('- No Figma property is paired with code yet.');
  if (pairing.unpaired.length) L.push(`- No code pairing recorded: ${list(pairing.unpaired)}`);

  const deprecated = new Set(pairing.deprecated ?? []);
  const omitted = (contract.props ?? [])
    .filter((p) => p.bindings?.figma?.omit && !deprecated.has(p.name))
    .map((p) => p.bindings?.code?.attribute ?? p.name);
  // A prop the table above pairs by convention (a TEXT property standing for
  // `label`) is not "without a Figma property", whatever its binding records.
  const unexpressed = (contract.props ?? [])
    .filter((p) => p.bindings?.figma === null && !pairing.pairedProps.has(p.name) && !deprecated.has(p.name))
    .map((p) => p.bindings?.code?.attribute ?? p.name);
  const retiring = (contract.props ?? []).filter((p) => deprecated.has(p.name)).map((p) => p.bindings?.code?.attribute ?? p.name);
  if (omitted.length || unexpressed.length || retiring.length) {
    L.push('', '**Code-only props**');
    if (omitted.length) L.push(`- Kept out of Figma by design: ${list(omitted)}`);
    if (unexpressed.length) L.push(`- No Figma property: ${list(unexpressed)}`);
    if (retiring.length) L.push(`- Deprecated in code, never paired (CEM @deprecated): ${list(retiring)}`);
  }

  const slots = contract.slots ?? [];
  if (slots.length) {
    L.push('', '**Slots**');
    for (const s of slots) {
      const figmaName = c.pairing.pairedSlots.get(s.name);
      const lead = firstSentence(s.description ?? '');
      L.push(`- ${s.name ? code(s.name) : '(default)'}${lead ? ` — ${lead}` : ''}${figmaName ? ` (Figma: ${code(figmaName)})` : ''}`);
    }
  }

  const events = contract.events ?? [];
  if (events.length) {
    // When each fires is the Interaction note's; this is the wiring.
    const wiring = events.map((e) => {
      if (!reactEvents) return `- ${code(e.name)}: ${code(`addEventListener('${e.name}', …)`)}`;
      const react = reactEvents.has(e.name) ? `React prop ${code(reactEvents.get(e.name))}` : 'not mapped by the React wrapper';
      return `- ${code(e.name)}: ${code(`addEventListener('${e.name}', …)`)}; ${react}`;
    });
    L.push('', '**Events**', ...wiring);
  }

  const parts = contract.a11y?.cssParts ?? [];
  if (parts.length) L.push('', `**CSS parts:** ${list(parts)}`);
  L.push('', FOOTER);
  return L.join('\n');
}

/**
 * Token changes for one state, deduplicated, as `property → figma token`.
 *
 * Two sources with different scope, kept distinguishable. The component's own
 * .scss (`conditionalBindings`, T18) states which rule applies to which variant,
 * so it is used first and scoped by variant. Only when the stylesheet records
 * nothing for the state are the MEASURED deltas used (`anatomy.stateOverrides`),
 * and those were measured on ONE sampled case — so they say which.
 */
function stateDeltas(contract, state) {
  const seen = new Map();
  const add = (prop, binding, scope) => {
    const token = binding?.figma ?? binding?.code;
    if (!token) return;
    const key = `${scope ?? ''}|${prop}|${token}`;
    if (!seen.has(key)) seen.set(key, `${scope ? `${scope}: ` : ''}${code(prop)} → ${code(token)}`);
  };
  for (const [prop, binding] of Object.entries(contract.conditionalBindings?.state?.[state] ?? {})) add(prop, binding, null);
  for (const [value, map] of Object.entries(contract.conditionalBindings?.variant ?? {})) {
    for (const [prop, binding] of Object.entries(map?.state?.[state] ?? {})) add(prop, binding, value);
  }
  let scope = '';
  if (!seen.size) {
    for (const node of Object.values(contract.anatomy?.stateOverrides?.[state] ?? {})) {
      for (const [prop, binding] of Object.entries(node)) add(prop, binding, null);
    }
    if (seen.size && contract.anatomyCase) scope = ` (measured on ${code(contract.anatomyCase)})`;
  }
  const all = [...seen.values()];
  if (!all.length) return '';
  const CAP = 6;
  const shown = all.length > CAP ? [...all.slice(0, CAP), `${all.length - CAP} more in the contract`] : all;
  return `. Changes${scope}: ${shown.join('; ')}`;
}

function interactionNote(c) {
  const { contract, config, pairing } = c;
  const tag = contract.id;
  // Never a deprecated prop as a trigger (the Development table drops them too).
  const deprecated = new Set(pairing.deprecated ?? []);
  const plans = axisPlansOf({ ...contract, props: (contract.props ?? []).filter((p) => !deprecated.has(p.name)) });
  const L = [`**Interaction** · ${code(tag)}`];
  const measured = contract.states ?? [];

  // The SAME property list the Development table used, so the two notes never
  // describe two different snapshots of the set.
  const stateAxes = pairing.properties
    .filter((p) => p.type === 'VARIANT' && STATE_WORDS.test(p.name))
    .map((p) => ({ name: p.name, options: p.values ?? [] }));
  const rows = [];
  const covered = new Set();
  for (const axis of stateAxes) {
    for (const option of axis.options) {
      const k = normKey(option);
      if (k === 'default') continue;
      const transient = normKey(axis.name) === 'state' ? TRANSIENT[k] : null;
      const how = optionText(axis.name, option, { contract, config, plans, deprecated });
      // An attribute is something to SET; anything else is already a sentence about the code.
      const settable = how && how.startsWith('`') ? `set ${how}` : null;
      let trigger;
      if (transient) trigger = settable ? `${transient.trigger}, or ${settable}` : transient.trigger;
      else trigger = settable ?? how ?? 'no code trigger recorded';
      const measuredState = transient?.measured ?? (k === 'disabled' ? 'disabled' : null);
      const deltas = measuredState && measured.includes(measuredState) ? stateDeltas(contract, measuredState) : '';
      if (measuredState) covered.add(measuredState);
      rows.push(`- **${axis.name}=${option}** — ${trigger}${deltas}`);
    }
  }
  // Measured interaction states the set has no axis for are still facts about the code.
  for (const state of ['hover', 'focus', 'active', 'disabled']) {
    if (!measured.includes(state) || covered.has(state)) continue;
    const trigger = state === 'disabled' ? 'the disabled state' : TRANSIENT[state].trigger;
    rows.push(`- **${state}** (measured in code; the set has no option for it) — ${trigger}${stateDeltas(contract, state)}`);
  }
  if (rows.length) {
    const axisNote = stateAxes.length ? ` (Figma ${stateAxes.map((a) => code(a.name)).join(', ')})` : '';
    L.push('', `**States**${axisNote}`, ...rows);
  } else {
    L.push('', '**States:** none recorded — the contract measured no interaction state and no Figma state axis is recorded for the set.');
  }

  const events = contract.events ?? [];
  if (events.length) {
    L.push('', '**Fires**');
    for (const e of events) L.push(`- ${code(e.name)}${e.description ? ` — ${firstSentence(e.description)}` : ''}`);
  }
  if ((contract.a11y?.keyboard ?? []).length) L.push('', '**Keys:** see the Accessibility note for the keyboard map.');
  L.push('', FOOTER);
  return L.join('\n');
}

function accessibilityNote(c) {
  const { contract, guidance, a11yResult, a11yReports, guidanceFile, pairing } = c;
  const tag = contract.id;
  const a11y = contract.a11y ?? {};
  const deprecated = new Set(pairing?.deprecated ?? []);
  const sem = contract.semantics ?? {};
  const L = [`**Accessibility** · ${code(tag)}`];

  const element = sem.element ? `${code(`<${sem.element}>`)} (rendered root, measured)` : 'not recorded (no measured anatomy)';
  L.push(`- **Element:** ${element}; **role:** ${sem.role ? code(sem.role) : 'implicit (none set)'}`);

  const keys = a11y.keyboard ?? [];
  if (!('keyboard' in a11y)) L.push('- **Keyboard:** not recorded in the contract.');
  else if (!keys.length) L.push('- **Keyboard:** no component-level key handling; the rendered element\'s native behaviour applies.');
  else L.push(`- **Keyboard:** ${keys.length} key binding(s), listed below.`);
  // A deprecated ARIA prop (al-command-palette `ariaLabel` -> `dialogLabel`) is named as such, never taught.
  const ariaProps = (a11y.ariaAttributes ?? []).filter((n) => !deprecated.has(n));
  const ariaRetired = (a11y.ariaAttributes ?? []).filter((n) => deprecated.has(n));
  L.push(
    `- **ARIA-bearing props:** ${ariaProps.length ? list(ariaProps) : 'none'}` +
      (ariaRetired.length ? ` (deprecated, do not use: ${list(ariaRetired)})` : '')
  );
  L.push(`- **Focus:** ${'focus' in a11y ? (a11y.focus ? flat(a11y.focus) : 'takes no focus of its own.') : 'not recorded in the contract.'}`);
  if (a11y.screenReader) L.push(`- **Screen reader:** ${flat(a11y.screenReader)}`);

  // Measured: the axe sweep, contrast included. A missing measurement is never a pass.
  if (a11yResult?.measured) {
    // Each surface has its own run: the story fixture (every story) or the docs page (default story only).
    const run = a11yResult.surface === 'docs' ? a11yReports.docs : a11yReports.fixture;
    const date = String(run?.generated ?? '').slice(0, 10);
    const axe = run?.source?.axeVersion ? `axe ${run.source.axeVersion}` : 'axe';
    const structural = (a11yResult.violations ?? []).length;
    const contrastNodes = (a11yResult.contrastViolations ?? []).reduce((n, v) => n + (Number(v.nodes) || 0), 0);
    const where = a11yResult.surface === 'docs' ? 'the docs page preview' : `${a11yResult.storyCount ?? '?'} stories`;
    L.push(
      `- **Measured** (${axe}, ${where}${date ? `, ${date}` : ''}): ${structural ? `${structural} structural violation(s)` : 'no structural violations'}; colour contrast ${contrastNodes ? `flagged on ${contrastNodes} node(s) — the CI gate excludes color-contrast, so check these by hand` : 'not flagged'}.`,
    );
    const rows = new Map((a11yResult.rows ?? []).map((r) => [r.id, r]));
    const sr = rows.get('screen-reader');
    const kb = rows.get('keyboard');
    if (sr) L.push(`- **Screen reader (manual):** ${sr.state === 'not-recorded' ? 'not recorded.' : `${sr.state} — ${sr.detail}`}`);
    if (kb) L.push(`- **Keyboard (manual):** ${kb.detail}`);
  } else {
    L.push(`- **Measured:** not measured — ${flat(a11yResult?.reason ?? 'no accessibility report covers this component')}. Not measured is not a pass.`);
  }

  if (keys.length) L.push('', '**Keyboard**', ...keys.map((k) => `- ${code(k.keys)} — ${flat(k.action)}`));

  if (guidance?.accessibility?.length) {
    L.push('', '**In practice**', ...guidance.accessibility.map((line) => `- ${flat(line)}`));
  } else {
    L.push('', `**In practice:** no consumer obligations authored (${guidanceFile ?? 'no guidance file'}). That is an unwritten section, not a statement that there are none.`);
  }
  L.push('', FOOTER);
  return L.join('\n');
}

function contentNote(c) {
  const { contract, guidance, guidanceFile, setNameOf, registryTags } = c;
  const tag = contract.id;
  const L = [`**Content** · ${code(tag)}`];
  if (!guidance) {
    L.push(
      '',
      `No usage guidance authored yet (${guidanceFile ?? 'no guidance file'}). The API is generated and complete; when to reach for this component, and when not to, is not — do not infer it from the API.`,
      '',
      FOOTER,
    );
    return L.join('\n');
  }
  if (guidance.whenToUse?.length) L.push('', '**When to use**', ...guidance.whenToUse.map((line) => `- ${flat(line)}`));
  if (guidance.whenNotToUse?.length) {
    L.push('', '**When not to use**');
    for (const row of guidance.whenNotToUse) {
      let instead = '';
      if (row.instead) {
        const other = tagForSlug(row.instead, contract);
        const known = registryTags.has(other);
        const setName = setNameOf.get(other);
        instead = ` **Use ${code(other)} instead**${setName ? ` (Figma: ${setName})` : ''}.${known ? '' : ' (pointer does not resolve to a documented component)'}`;
      }
      L.push(`- ${flat(row.text)}${instead}`);
    }
  }
  if (guidance.content?.length) L.push('', '**Writing**', ...guidance.content.map((line) => `- ${flat(line)}`));
  L.push('', FOOTER);
  return L.join('\n');
}

/* ── the payload ─────────────────────────────────────────────────────────── */

/**
 * Build the whole payload in memory. Pure with respect to its inputs: the same
 * contracts, guidance, CEM (via the docs registry), parity manifest, a11y
 * reports, wrappers, Code Connect templates and repository URL give the same bytes.
 */
export async function buildPayload(projectId, { tag: onlyTag = null } = {}) {
  const project = resolveProject(projectId);
  const docs = await loadDocs(project.id);
  const repo = repository();
  if (!repo.url) throw new Error('[annotation-ops] no repository URL: no git remote "origin" and no package repository field. Pass --repo-url.');
  const observations = loadObservations(project);
  // The docs-site module exposes the fixture run's metadata; the docs-surface run (brand-layer
  // components, measured on their docs page) states its own date and axe version.
  const docsRunFile = join(ROOT, '.altitude/a11y/report-docs.json');
  const a11yReports = {
    fixture: docs.a11yReport?.available ? docs.a11yReport : null,
    docs: existsSync(docsRunFile) ? JSON.parse(readFileSync(docsRunFile, 'utf8')) : null,
  };
  const contractsDir = join(ROOT, '.altitude/contracts', project.id);
  if (!existsSync(contractsDir)) throw new Error(`[annotation-ops] no contracts for project "${project.id}": ${contractsDir}`);

  const contracts = readdirSync(contractsDir)
    .filter((f) => f.endsWith('.contract.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(contractsDir, f), 'utf8')));
  const setNameOf = new Map(contracts.map((c) => [c.id, c.bindings?.figma?.componentSetName ?? null]));
  const registryByTag = new Map(docs.registry.components.map((r) => [r.tag, r]));
  const registryTags = new Set(registryByTag.keys());
  const libRoots = [project.brandLibrary?.root, project.library?.root].filter(Boolean);
  // @deprecated props per tag: the shared library's CEM, with a brand layer's
  // own declarations replacing it for every tag the layer defines.
  const brandCem = project.brandLibrary?.cem ?? null;
  const deprecated = loadCemDeprecations(brandCem && existsSync(brandCem) ? [brandCem] : []);
  const expectedIds = EXPECTED_CATEGORY_IDS[project.id] ?? {};

  const sets = [];
  const excluded = [];
  for (const contract of contracts) {
    const tag = contract.id;
    if (onlyTag && tag !== onlyTag) continue;
    const reason = excludedReasonFor(project.excluded, tag);
    if (reason) {
      excluded.push({ tag, reason });
      continue;
    }
    const record = registryByTag.get(tag) ?? null;
    const figma = contract.bindings?.figma ?? {};
    const setName = figma.componentSetName ?? contract.name;
    const { file: guidanceFile, data: guidance, reason: guidanceReason } = loadGuidance(project, contract);
    const config = loadComponentConfig(ROOT, tag, libRoots).config;
    const observedProps = observations.forTag(tag, figma.nodeId ?? null);
    const pairing = figmaPairing({ contract, observedProps, config, deprecated });
    const a11yResult = record ? docs.a11yFor(record) : { measured: false, reason: 'not in the docs registry' };
    const docsUrl = docsUrlFor(tag, project.id);
    const sourcePath = record ? `${record.libraryRootRelative}/${record.modulePath}` : null;
    const ctx = {
      contract,
      record,
      guidance,
      guidanceFile,
      pairing,
      config,
      a11yResult,
      a11yReports,
      brandLayer: docs.docsProject.brandLayer,
      REACT_PACKAGE: docs.REACT_PACKAGE,
      reactEvents: reactEventsOf(record),
      codeConnect: codeConnectFilesOf(project.id, tag),
      setNameOf,
      registryTags,
    };

    const gaps = [];
    if (!figma.nodeId) gaps.push('no bindings.figma.nodeId yet (pending)');
    if (!record) gaps.push('not in the docs registry');
    if (!guidance) gaps.push(`guidance: ${guidanceReason}`);
    if (!('keyboard' in (contract.a11y ?? {}))) gaps.push('a11y.keyboard not recorded');
    if (!('focus' in (contract.a11y ?? {}))) gaps.push('a11y.focus not recorded');
    if (!a11yResult.measured) gaps.push('not measured by the axe sweep');
    if (!pairing.observed) gaps.push('canvas properties not observed (no parity-manifest observation of this set)');
    if (pairing.unpaired.length) {
      gaps.push(
        `canvas properties with no code pairing: ${pairing.unpaired.map((n) => `${n} (${pairing.unpairedReasons.get(n)})`).join('; ')}`
      );
    }
    for (const row of guidance?.whenNotToUse ?? []) {
      if (row.instead && !registryTags.has(tagForSlug(row.instead, contract))) gaps.push(`instead pointer "${row.instead}" does not resolve`);
    }
    if (ctx.reactEvents) {
      for (const e of contract.events ?? []) if (!ctx.reactEvents.has(e.name)) gaps.push(`event ${e.name} not mapped by the React wrapper`);
    }

    const devResources = [{ kind: 'docs', name: `Docs — ${setName}`, url: docsUrl, stalePrefix: `${project.docs.productionBase}/components/` }];
    if (sourcePath) {
      devResources.push({ kind: 'source', name: `Source — ${sourcePath}`, url: `${repo.url}/blob/HEAD/${sourcePath}`, stalePrefix: `${repo.url}/blob/` });
    }

    sets.push({
      tag,
      status: figma.nodeId ? 'bound' : 'pending',
      target: {
        nodeId: figma.nodeId ?? null,
        componentSetName: setName,
        figmaUrl: figma.url ?? null,
      },
      description: buildDescription(contract, docsUrl, guidance),
      documentationLinks: [{ uri: docsUrl }],
      devResources,
      annotations: [
        { category: 'development', categoryId: expectedIds.development ?? null, labelMarkdown: developmentNote(ctx) },
        { category: 'interaction', categoryId: expectedIds.interaction ?? null, labelMarkdown: interactionNote(ctx) },
        { category: 'accessibility', categoryId: expectedIds.accessibility ?? null, labelMarkdown: accessibilityNote(ctx) },
        { category: 'content', categoryId: expectedIds.content ?? null, labelMarkdown: contentNote(ctx) },
      ],
      sources: {
        contract: `.altitude/contracts/${project.id}/${tag}.contract.json`,
        guidance: guidance ? guidanceFile : null,
        source: sourcePath,
        canvas: observedProps ? observations.file : null,
      },
      gaps,
    });
  }

  const flag = project.isDefault ? '' : ` --project ${project.id}`;
  const body = {
    $comment:
      `GENERATED by ${GENERATOR}${flag} — do not hand-edit. Figma component-set metadata (description, ` +
      'documentation link, dev resources, four categorized annotations) derived from the contracts, guidance, CEM ' +
      'and a11y reports. Apply in ONE figma_execute: run the generator with --stage, start ' +
      `scripts/figma-atoms/bridge-io.mjs --port ${BRIDGE_PORT}, then execute apply-annotation-ops.js (set DRY_RUN first ` +
      'to preview). Or per set with the tools: figma_set_description, figma_manage_dev_resources (add), and ' +
      'figma_set_annotations (mode replace) after figma_get_annotations, keeping what replacePolicy keeps. ' +
      'Sets with status "pending" have no node yet and are skipped.',
    schemaVersion: SCHEMA_VERSION,
    generator: GENERATOR,
    project: project.id,
    figma: { fileKey: project.figma.fileKey, fileName: project.figma.fileName },
    marker: MARKER,
    categories: CATEGORIES.map((c) => ({ ...c, expectedId: expectedIds[c.key] ?? null })),
    replacePolicy: {
      replaced:
        'per managed category: notes carrying the marker; plus the legacy uncategorized note (no category, every line matching legacy.lineRegex) build-metadata-ops.mjs used to write',
      kept: 'every other note, including hand-written notes in the managed categories (reported, never deleted)',
    },
    legacy: {
      lineRegex: LEGACY_LINE,
      expectedOnFirstRun: EXPECTED_LEGACY_NOTES[project.id] ?? null,
      expectedSource: EXPECTED_LEGACY_NOTES[project.id] != null ? 'live file read, review 2026-11-29 §3.3' : null,
    },
    devResourcesPolicy: 'add when the URL is absent; rename when the URL exists under another name; never delete — a same-kind link at another URL is reported as stale',
    sources: {
      repository: repo.url,
      ...(repo.published && repo.published !== repo.url ? { repositoryMismatch: `published package repository is ${repo.published}` } : {}),
      sourceRef: 'HEAD (GitHub resolves it to the default branch)',
      docsBase: project.docs.productionBase,
      canvasObservations: observations.file,
      canvasObservedAt: observations.observedAt,
      a11yReport: a11yReports.fixture ? a11yReports.fixture.artifact : null,
      a11yReportGenerated: a11yReports.fixture?.generated ?? null,
      a11yDocsReportGenerated: a11yReports.docs?.generated ?? null,
    },
    sets,
    excluded,
  };
  const digest = `sha256:${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16)}`;
  // Where the repository URL came from is reported, not emitted: it differs by
  // environment (a CI checkout vs a clone) while the URL itself does not.
  return { project, payload: { ...body, digest }, repositorySource: repo.source };
}

/* ── the apply snippet ───────────────────────────────────────────────────── */

export function applySnippet(payload) {
  const name = `${payload.project}-annotation-ops.json`;
  const flag = payload.project === 'altitude' ? '' : ` --project ${payload.project}`;
  const bound = payload.sets.filter((s) => s.status === 'bound').length;
  const lines = [
    fileGuardSnippet({ fileKey: payload.figma.fileKey, fileName: payload.figma.fileName }),
    '// Apply component-set metadata: description, documentation link, dev resources and the four categorized',
    '// annotations (Development, Interaction, Accessibility, Content).',
    `// GENERATED by ${GENERATOR} — do not hand-edit; regenerate.`,
    `// Prereq: node ${GENERATOR}${flag} --stage`,
    `//         node scripts/figma-atoms/bridge-io.mjs --port ${BRIDGE_PORT}`,
    '// Run:    figma_execute({ code: <this file>, timeout: 300000 }). Re-running is safe: every write is idempotent.',
    `// Payload ${payload.digest}: ${bound} bound sets, ${payload.sets.length - bound} pending (skipped by name).`,
    'const DRY_RUN = false; // true: report what WOULD change, write nothing',
    'const ONLY = []; // limit the run to these tags, e.g. ["al-button"]; [] = every bound set',
    `const PAYLOAD_URL = 'http://localhost:${BRIDGE_PORT}/${name}';`,
    'const DEADLINE = Date.now() + 240000; // stop before the 300 s figma_execute ceiling; a re-run resumes',
    '',
    'let res;',
    "try { res = await fetch(PAYLOAD_URL); } catch (e) { throw new Error('Cannot reach ' + PAYLOAD_URL + ' - start scripts/figma-atoms/bridge-io.mjs (' + ((e && e.message) || e) + ')'); }",
    "if (!res.ok) throw new Error('Payload not served (HTTP ' + res.status + ') at ' + PAYLOAD_URL + ': run the generator with --stage.');",
    'const payload = await res.json();',
    `if (payload.generator !== ${JSON.stringify(GENERATOR)} || payload.schemaVersion !== ${SCHEMA_VERSION}) throw new Error('Unexpected payload: ' + payload.generator + ' v' + payload.schemaVersion);`,
    `if (payload.digest !== ${JSON.stringify(payload.digest)}) throw new Error('The served payload (' + payload.digest + ') is not the one this snippet was generated with (${payload.digest}): re-run the generator with --stage.');`,
    "if (payload.figma.fileKey !== figma.fileKey) throw new Error('Payload is for file ' + payload.figma.fileKey + ', this is ' + figma.fileKey);",
    '',
    '// A pinned id can resolve to a DETACHED node (removed false, no page in its parent chain);',
    '// writing there succeeds and changes nothing anyone can see.',
    'function isLive(n) {',
    '  try { if (n.removed) return false; } catch (e) { return false; }',
    '  let q = n;',
    "  while (q && q.type !== 'PAGE') q = q.parent;",
    '  return !!q && figma.root.children.indexOf(q) !== -1;',
    '}',
    '// Dev-resource calls hang when the file window is not focused: bound every call.',
    'function within(p) {',
    "  return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 4000); })]);",
    '}',
    "function textOf(a) { return String(a.labelMarkdown || a.label || ''); }",
    "function plainOf(a) { return String(a.label || a.labelMarkdown || ''); }",
    '// Comparison ignores markdown punctuation and whitespace, which Figma may normalize on store.',
    '// Figma also stores a space beside inline code as a numeric entity (&#32;, live 2026-11-30): decode first.',
    "function squash(s) { return String(s || '').replace(/&#(x?)([0-9a-f]+);/gi, function (m, x, d) { return String.fromCharCode(parseInt(d, x ? 16 : 10)); }).replace(/[\\s*_`\\\\#>+\\-]/g, ''); }",
    'function copyAnn(a) {',
    '  const o = {};',
    '  if (a.labelMarkdown) o.labelMarkdown = a.labelMarkdown; else if (a.label) o.label = a.label;',
    '  if (a.properties && a.properties.length) o.properties = a.properties.map(function (p) { return { type: p.type }; });',
    '  if (a.categoryId) o.categoryId = a.categoryId;',
    '  return o;',
    '}',
    '',
    '// Categories resolve by LABEL (positive match); an id that moved is reported, not trusted.',
    'const cats = await figma.annotations.getAnnotationCategoriesAsync();',
    'const catIds = {}, managed = {}, missingCategories = [], categoryIdMoved = [];',
    'for (const want of payload.categories) {',
    '  let hit = null;',
    '  for (const c of cats) { if (c.label === want.label) { hit = c; break; } }',
    '  if (!hit) { missingCategories.push(want.label); continue; }',
    "  if (want.expectedId && hit.id !== want.expectedId) categoryIdMoved.push(want.label + ': expected ' + want.expectedId + ', found ' + hit.id);",
    '  catIds[want.key] = hit.id;',
    '  managed[hit.id] = true;',
    '}',
    'const LEGACY = new RegExp(payload.legacy.lineRegex);',
    'function isOurs(a) {',
    '  // Squashed like the comparison below: a note Figma re-serialized (escaped markdown, changed',
    '  // whitespace) must never stop being OURS, or every re-run would append the four notes again.',
    "  return !!a.categoryId && managed[a.categoryId] === true && squash(textOf(a) + '\\n' + plainOf(a)).indexOf(squash(payload.marker)) !== -1;",
    '}',
    'function isLegacy(a) {',
    '  if (a.categoryId) return false;',
    "  const ls = plainOf(a).split('\\n').map(function (l) { return l.trim(); }).filter(Boolean);",
    '  return ls.length > 0 && ls.every(function (l) { return LEGACY.test(l); });',
    '}',
    '',
    'await figma.loadAllPagesAsync();',
    'const report = {',
    '  dryRun: DRY_RUN, payload: payload.digest, changed: [], unchanged: [], pending: [],',
    '  missing: [], wrongType: [], detached: [], nameMismatch: [], notReached: [],',
    '  missingCategories: missingCategories, categoryIdMoved: categoryIdMoved, categoryless: [],',
    '  legacyReplaced: [], legacyNotesFound: 0, handAuthoredKept: [], uncategorizedKept: [],',
    '  devResources: { added: 0, renamed: 0, unreadable: [], failed: [], stale: [] }',
    '};',
    '// PREFLIGHT before anything is replaced: the legacy notes a full run would delete must be the',
    '// recorded number (first run) or none (every run after). Anything else is a file this payload has',
    '// not seen: a write refuses before its first change; a dry run reports it as problems.legacyCount.',
    'const expectLegacy = payload.legacy.expectedOnFirstRun;',
    'if (expectLegacy !== null && !ONLY.length) {',
    '  let found = 0;',
    '  for (const set of payload.sets) {',
    "    if (set.status !== 'bound') continue;",
    '    const n = await figma.getNodeByIdAsync(set.target.nodeId);',
    "    if (!n || (n.type !== 'COMPONENT_SET' && n.type !== 'COMPONENT')) continue;",
    '    for (const a of n.annotations || []) if (isLegacy(a)) found++;',
    '  }',
    '  report.legacyPreflight = found;',
    '  if (!DRY_RUN && found !== 0 && found !== expectLegacy) {',
    "    throw new Error('REFUSING: ' + found + ' legacy annotation(s) would be replaced; the payload expects ' + expectLegacy + ' on the first run, 0 after. Run with DRY_RUN = true and read report.uncategorizedKept first, or set ONLY to apply named sets deliberately.');",
    '  }',
    '}',
    'let devTimeouts = 0;',
    'for (const set of payload.sets) {',
    '  if (ONLY.length && ONLY.indexOf(set.tag) === -1) continue;',
    "  if (set.status !== 'bound') { report.pending.push(set.tag); continue; }",
    '  if (Date.now() > DEADLINE) { report.notReached.push(set.tag); continue; }',
    '  const node = await figma.getNodeByIdAsync(set.target.nodeId);',
    "  if (!node) { report.missing.push(set.tag + ' (' + set.target.nodeId + ')'); continue; }",
    "  if (node.type !== 'COMPONENT_SET' && node.type !== 'COMPONENT') { report.wrongType.push(set.tag + ' -> ' + node.type); continue; }",
    '  if (!isLive(node)) { report.detached.push(set.tag); continue; }',
    '  // Positive guard: the id must resolve to the set the contract NAMES, not merely to some set.',
    '  if (node.name !== set.target.componentSetName) {',
    '    report.nameMismatch.push(set.tag + \': expected "\' + set.target.componentSetName + \'", found "\' + node.name + \'"\');',
    '    continue;',
    '  }',
    '  const changed = [];',
    "  if (node.description !== set.description) { changed.push('description'); if (!DRY_RUN) node.description = set.description; }",
    "  const haveLinks = (node.documentationLinks || []).map(function (l) { return l.uri; }).join('\\n');",
    "  const wantLinks = set.documentationLinks.map(function (l) { return l.uri; }).join('\\n');",
    "  if (haveLinks !== wantLinks) { changed.push('documentationLinks'); if (!DRY_RUN) node.documentationLinks = set.documentationLinks; }",
    '',
    '  // Annotations: replace per managed category, keep everything else.',
    '  const kept = [], ours = [], legacy = [];',
    '  for (const a of node.annotations || []) {',
    '    if (isOurs(a)) ours.push(a); else if (isLegacy(a)) legacy.push(a); else kept.push(a);',
    '  }',
    '  const next = [];',
    '  for (const a of set.annotations) {',
    '    const id = catIds[a.category];',
    "    if (!id) { report.categoryless.push(set.tag + '/' + a.category); continue; }",
    '    next.push({ labelMarkdown: a.labelMarkdown, categoryId: id });',
    '  }',
    '  const handAuthored = kept.filter(function (a) { return a.categoryId && managed[a.categoryId] === true; });',
    "  if (handAuthored.length) report.handAuthoredKept.push(set.tag + ': ' + handAuthored.length);",
    '  // Kept with NO category: neither ours nor the legacy shape. Never deleted, never silent.',
    '  for (const a of kept) {',
    "    if (!a.categoryId) report.uncategorizedKept.push(set.tag + ': ' + plainOf(a).replace(/\\s+/g, ' ').slice(0, 80));",
    '  }',
    '  report.legacyNotesFound += legacy.length;',
    '  let same = ours.length === next.length && legacy.length === 0;',
    '  for (let i = 0; same && i < next.length; i++) {',
    '    same = ours[i].categoryId === next[i].categoryId && squash(textOf(ours[i])) === squash(next[i].labelMarkdown);',
    '  }',
    '  if (!same) {',
    "    changed.push('annotations');",
    '    if (legacy.length) report.legacyReplaced.push(set.tag);',
    '    if (!DRY_RUN) node.annotations = kept.map(copyAnn).concat(next);',
    '  }',
    '',
    '  // Dev resources: add or rename, never delete.',
    '  if (devTimeouts >= 2) {',
    "    report.devResources.unreadable.push(set.tag + ' (skipped: Figma stopped answering dev-resource calls; focus the file window and re-run)');",
    '  } else {',
    '    let have = null;',
    "    try { have = await within(node.getDevResourcesAsync()); } catch (e) { if (String(e).indexOf('timeout') !== -1) devTimeouts++; }",
    '    if (!have) report.devResources.unreadable.push(set.tag);',
    '    else {',
    '      for (const r of set.devResources) {',
    '        let match = null;',
    '        for (const h of have) { if (h.url === r.url) { match = h; break; } }',
    '        try {',
    '          if (match && match.name !== r.name) {',
    "            changed.push('dev resource name (' + r.kind + ')'); report.devResources.renamed++;",
    '            if (!DRY_RUN) await within(node.editDevResourceAsync(r.url, { name: r.name }));',
    '          } else if (!match) {',
    "            changed.push('dev resource (' + r.kind + ')'); report.devResources.added++;",
    '            if (!DRY_RUN) await within(node.addDevResourceAsync(r.url, r.name));',
    '          }',
    '        } catch (e) {',
    "          if (String(e).indexOf('timeout') !== -1) devTimeouts++;",
    "          report.devResources.failed.push(set.tag + '/' + r.kind + ': ' + String((e && e.message) || e).slice(0, 160));",
    '        }',
    '        for (const h of have) {',
    "          if (h.url !== r.url && h.url.indexOf(r.stalePrefix) === 0) report.devResources.stale.push(set.tag + ': ' + h.name + ' -> ' + h.url);",
    '        }',
    '      }',
    '    }',
    '  }',
    "  if (changed.length) report.changed.push(set.tag + ': ' + changed.join(', ')); else report.unchanged.push(set.tag);",
    '}',
    '',
    '// Only the problem lists, so a failure message stays readable; the full report is returned on success.',
    'const problems = {};',
    "for (const k of ['missing', 'wrongType', 'detached', 'nameMismatch', 'notReached', 'missingCategories']) {",
    '  if (report[k].length) problems[k] = report[k];',
    '}',
    "if (report.categoryless.length) problems.categoryless = report.categoryless.length + ' note(s) skipped: their category is not in this file';",
    '// The first apply replaces exactly the recorded legacy notes; every later run finds none.',
    'report.legacyExpectation = expectLegacy === null ? null : { expectedOnFirstRun: expectLegacy, found: report.legacyNotesFound };',
    'if (expectLegacy !== null && !ONLY.length && report.legacyNotesFound !== 0 && report.legacyNotesFound !== expectLegacy) {',
    "  problems.legacyCount = 'found ' + report.legacyNotesFound + ' legacy note(s), expected ' + expectLegacy + ' on the first run (0 after): read report.uncategorizedKept before applying';",
    '}',
    'if (report.devResources.unreadable.length) problems.devResourcesUnreadable = report.devResources.unreadable;',
    'if (report.devResources.failed.length) problems.devResourcesFailed = report.devResources.failed;',
    "console.log((DRY_RUN ? '[dry run] would change ' : 'changed ') + report.changed.length + ', unchanged ' + report.unchanged.length + ', pending ' + report.pending.length +",
    "  '; legacy notes ' + report.legacyNotesFound + (expectLegacy === null ? '' : ' (expected ' + expectLegacy + ' on the first run, 0 after)') + '; uncategorized notes kept ' + report.uncategorizedKept.length);",
    "if (Object.keys(problems).length) console.log('PROBLEMS', JSON.stringify(problems));",
    "if (Object.keys(problems).length && !DRY_RUN) throw new Error('Annotation metadata incomplete (re-run after fixing; writes so far stand): ' + JSON.stringify(problems));",
    '// (legacyCount cannot reach the throw above on a write: the preflight already refused.)',
    'return report;',
    '',
  ];
  return lines.join('\n');
}

/* ── self-test ───────────────────────────────────────────────────────────── */

async function selfTest(projectId) {
  const failures = [];
  const ok = (cond, msg) => {
    if (!cond) failures.push(msg);
  };
  const { payload } = await buildPayload(projectId);
  const again = (await buildPayload(projectId)).payload;
  ok(JSON.stringify(payload) === JSON.stringify(again), 'two builds from the same inputs differ (non-deterministic)');

  const legacy = new RegExp(LEGACY_LINE);
  for (const sample of ['- element: <div>', '- key Enter: Toggles the checked state. Space is native.', '- focus: Focus ring drawn', '- role: dialog']) {
    ok(legacy.test(sample), `legacy regex misses "${sample}"`);
  }
  ok(!legacy.test('**Accessibility** · `al-button`'), 'legacy regex matches a generated note');

  ok(firstSentence('The action submits or resets a form. Set `type="submit"` explicitly.') === 'The action submits or resets a form.', 'firstSentence: basic cut');
  ok(firstSentence('Pick one, e.g. Primary or Secondary. Then stop here.') === 'Pick one, e.g. Primary or Secondary.', 'firstSentence: abbreviation');
  ok(firstSentence('Rarely. Only when the list is long enough to scroll.') === 'Rarely. Only when the list is long enough to scroll.', 'firstSentence: short lead-in kept with its sentence');
  ok(firstSentence('No full stop here') === 'No full stop here', 'firstSentence: no boundary');

  ok(normalizeRepoUrl('git@github.com:southleft/altitude.git') === 'https://github.com/southleft/altitude', 'repo url: ssh form');
  ok(normalizeRepoUrl('git+https://github.com/southleft/altitude.git') === 'https://github.com/southleft/altitude', 'repo url: package form');
  ok(normalizeRepoUrl('https://x-access-token:abc@github.com/southleft/altitude') === 'https://github.com/southleft/altitude', 'repo url: credentials stripped');

  const headings = ['When to use', 'When not to use', 'Accessibility'];
  for (const set of payload.sets) {
    ok(set.annotations.length === CATEGORIES.length, `${set.tag}: ${set.annotations.length} annotations`);
    for (const a of set.annotations) {
      ok(a.labelMarkdown.includes(MARKER), `${set.tag}/${a.category}: no marker`);
      ok(a.labelMarkdown.length <= 6000, `${set.tag}/${a.category}: ${a.labelMarkdown.length} chars`);
      ok(!a.labelMarkdown.split('\n').every((l) => !l.trim() || legacy.test(l.trim())), `${set.tag}/${a.category}: reads as a legacy note`);
      ok(!/undefined|\[object Object\]|NaN/.test(a.labelMarkdown), `${set.tag}/${a.category}: stringified a missing value`);
    }
    ok(!/undefined|\[object Object\]/.test(set.description), `${set.tag}: description stringified a missing value`);
    ok(/\bAccessibility\b/.test(set.description) || !/element:/.test(set.description), `${set.tag}: a11y lines without the heading`);
    // Recognised headings come after every unrecognised section (figma-console's parser files lines under the previous heading).
    const lines = set.description.split('\n');
    const firstRecognised = lines.findIndex((l) => headings.includes(l));
    if (firstRecognised !== -1) {
      ok(!lines.slice(firstRecognised).some((l) => l === 'Props' || l === 'Slots'), `${set.tag}: Props/Slots after a recognised heading`);
    }
    ok(set.devResources.every((r) => /^https:\/\//.test(r.url)), `${set.tag}: non-https dev resource`);
    ok(set.status === 'pending' || /^\d+:\d+$/.test(set.target.nodeId), `${set.tag}: bad nodeId ${set.target.nodeId}`);
  }
  const snippet = applySnippet(payload);
  try {
    new Function(`return (async () => {\n${snippet}\n})`); // parses as the body of figma_execute's async wrapper
  } catch (err) {
    failures.push(`apply snippet does not parse: ${err.message}`);
  }
  if (failures.length) {
    console.error(`[annotation-ops] self-test FAILED (${failures.length}):`);
    for (const f of failures.slice(0, 60)) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`[annotation-ops] self-test ok: ${payload.sets.length} sets, deterministic, snippet parses, every note marked and bounded.`);
}

/* ── CLI ─────────────────────────────────────────────────────────────────── */

async function main() {
  const projectId = argOf('--project') ?? undefined;
  if (hasFlag('--self-test')) return selfTest(projectId);

  const onlyTag = argOf('--tag');
  const { project, payload, repositorySource } = await buildPayload(projectId, { tag: onlyTag });
  if (onlyTag) {
    const set = payload.sets.find((s) => s.tag === onlyTag);
    if (!set) {
      console.error(`[annotation-ops] ${onlyTag}: no set (excluded or no contract) in project "${project.id}".`);
      process.exit(2);
    }
    console.log(`# ${set.tag} — ${set.status}${set.target.nodeId ? ` ${set.target.nodeId}` : ''}\n`);
    console.log(`## description\n\n${set.description}\n`);
    for (const a of set.annotations) console.log(`## annotation: ${a.category}\n\n${a.labelMarkdown}\n`);
    console.log(`## dev resources\n\n${set.devResources.map((r) => `- ${r.name}: ${r.url}`).join('\n')}\n`);
    console.log(`## gaps\n\n${set.gaps.map((g) => `- ${g}`).join('\n') || '- none'}`);
    return;
  }

  const outDir = join(ROOT, OUT_DIR, project.id);
  const files = new Map([
    ['annotation-ops.json', `${JSON.stringify(payload, null, 2)}\n`],
    ['apply-annotation-ops.js', applySnippet(payload)],
  ]);

  if (hasFlag('--check')) {
    const problems = [];
    for (const [file, content] of files) {
      const path = join(outDir, file);
      if (!existsSync(path)) problems.push(`MISSING  ${OUT_DIR}/${project.id}/${file}`);
      else if (readFileSync(path, 'utf8') !== content) problems.push(`DRIFTED  ${OUT_DIR}/${project.id}/${file}`);
    }
    if (problems.length) {
      const onDisk = existsSync(join(outDir, 'annotation-ops.json')) ? JSON.parse(readFileSync(join(outDir, 'annotation-ops.json'), 'utf8')) : null;
      if (onDisk?.sets) {
        const before = new Map(onDisk.sets.map((s) => [s.tag, JSON.stringify(s)]));
        const changedSets = payload.sets.filter((s) => before.get(s.tag) !== JSON.stringify(s)).map((s) => s.tag);
        const gone = [...before.keys()].filter((t) => !payload.sets.some((s) => s.tag === t));
        if (changedSets.length) problems.push(`  sets that changed: ${changedSets.join(', ')}`);
        if (gone.length) problems.push(`  sets no longer emitted: ${gone.join(', ')}`);
      }
      console.error(`FAIL — the Figma annotation payload has drifted from its inputs (${project.id}):\n`);
      for (const p of problems) console.error(`  ${p}`);
      console.error(`\nRegenerate:  node ${GENERATOR}${project.isDefault ? '' : ` --project ${project.id}`}`);
      process.exit(1);
    }
    console.log(`OK — the Figma annotation payload matches its inputs (${project.id}, ${payload.sets.length} sets, ${payload.digest}).`);
    return;
  }

  mkdirSync(outDir, { recursive: true });
  for (const [file, content] of files) {
    const path = join(outDir, file);
    if (!existsSync(path) || readFileSync(path, 'utf8') !== content) writeFileSync(path, content);
  }
  if (hasFlag('--stage')) {
    // bridge-io.mjs serves ONE flat directory (`.altitude/figma-sync/<name>.json`, subpaths stripped), not the
    // project's figmaSyncDir — southleft's is a subdirectory it cannot reach.
    const served = join(ROOT, '.altitude/figma-sync', `${project.id}-annotation-ops.json`);
    mkdirSync(dirname(served), { recursive: true });
    copyFileSync(join(outDir, 'annotation-ops.json'), served);
    console.log(`[annotation-ops] staged for bridge-io: ${served.slice(ROOT.length + 1)}`);
  }

  const bound = payload.sets.filter((s) => s.status === 'bound');
  const pending = payload.sets.filter((s) => s.status === 'pending');
  const count = (pred) => payload.sets.filter(pred).length;
  console.log(`[annotation-ops] ${project.id}: ${payload.sets.length} sets (${bound.length} bound, ${pending.length} pending), ${payload.excluded.length} excluded — ${payload.digest}`);
  console.log(`[annotation-ops]   source links: ${payload.sources.repository} (from ${repositorySource})${payload.sources.repositoryMismatch ? ` — WARNING: ${payload.sources.repositoryMismatch}` : ''}`);
  console.log('[annotation-ops]   per set: description, documentation link, docs + source dev resources, 4 categorized annotations');
  console.log(`[annotation-ops]   guidance authored: ${count((s) => s.sources.guidance)} / ${payload.sets.length}`);
  console.log(`[annotation-ops]   canvas observed (parity manifest): ${count((s) => s.sources.canvas)} / ${payload.sets.length}`);
  console.log(`[annotation-ops]   keyboard map recorded: ${count((s) => !s.gaps.includes('a11y.keyboard not recorded'))} / ${payload.sets.length}`);
  console.log(`[annotation-ops]   unpaired canvas properties: ${count((s) => s.gaps.some((g) => g.startsWith('canvas properties with no code pairing')))} sets`);
  if (pending.length) console.log(`[annotation-ops]   pending (no nodeId yet, skipped by the apply): ${pending.map((s) => s.tag).join(', ')}`);
  console.log(`[annotation-ops] wrote ${OUT_DIR}/${project.id}/{annotation-ops.json,apply-annotation-ops.js}`);
}

if (resolve(process.argv[1] ?? '') === resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error(err.stack ?? String(err));
    process.exit(1);
  });
}
