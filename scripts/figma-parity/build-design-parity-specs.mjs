#!/usr/bin/env node
/**
 * build-design-parity-specs.mjs — a ready-to-send `codeSpec` for the Figma
 * Console MCP tool `figma_check_design_parity`, for EVERY tracked component,
 * plus the driver list the final 1:1 sync walks.
 *
 * ── WHAT IT EMITS ────────────────────────────────────────────────────────
 *
 *   <figmaSyncDir>/design-parity-specs/<tag>.json   one spec per tracked tag
 *   <figmaSyncDir>/design-parity-specs/driver.json  every tool call, in order
 *
 * Both are GITIGNORED (the `.altitude/figma-sync/*` block): a spec carries a
 * node id and a file URL, and it is regenerated from tracked facts, so it is a
 * build product, not sync state. Re-run after contracts are refreshed.
 *
 * ── WHERE EACH FACT COMES FROM (nothing is invented) ─────────────────────
 *
 *   componentAPI   the contract's props/events/slots (CEM-derived) translated
 *                  through the contract's own Figma bindings (`bindings.figma`
 *                  property / pairWith / omit). Value SETS come from CODE
 *                  (`codeValuesOf`); only their SPELLING is borrowed from the
 *                  observed canvas option with the same normKey — the owner's
 *                  adjudication rule: code owns whether a variant/state EXISTS,
 *                  the canvas owns axis LABELS.
 *   State axis     synthetic: Default + the contract `states` that were MEASURED
 *                  (anatomy.stateOverrides) or that the canvas already carries +
 *                  the attribute-driven states its booleans pair to State.
 *   visual /       the MEASURED default render (spec-light.json — computed
 *   spacing /      styles of the plan.mjs case whose attributes are all
 *   typography     omitted), never a token's nominal value.
 *   accessibility  measured interactive element + the contract's a11y block
 *                  (keyboard, focus) + CEM attributes; optionally overlaid
 *                  with figma_scan_code_accessibility results (--a11y-scans).
 *   metadata       the contract name + the EXACT set description
 *                  scripts/contracts/figma/build-metadata-ops.mjs writes to
 *                  Figma (run as a subprocess into a temp dir — one source).
 *   Figma mapping  the parity manifest (set name + pinned node id, observed
 *                  variant names), never a guess.
 *
 * ── WHY TWO CHECKS PER COMPONENT ─────────────────────────────────────────
 *
 * figma_check_design_parity (figma-console-mcp 2.4.1) compares visual /
 * spacing / typography against `children[0]` when given a COMPONENT_SET —
 * whichever variant happens to be first (Button's is Bare/Lg, not the code
 * default Primary/Md) — while its componentAPI and focus/disabled/error checks
 * need the SET. So each component gets:
 *
 *   set              nodeId = the set; componentAPI + metadata + a11y facts.
 *   default-variant  nodeId = the variant matching the code's default render
 *                    (resolved by NAME at run time, REST-only); visual +
 *                    spacing + typography + token coverage + target size.
 *
 * ── WHAT IS DELIBERATELY WITHHELD (and named, never silent) ──────────────
 *
 * Each check lists `withheld` fields with the reason, and `anticipated`
 * findings the tool will raise that are known tool limitations, so a score is
 * interpretable. The two big ones (both figma-console-mcp 2.4.1):
 *   - tokens.usedTokens: the tool's enrichment never resolves variable NAMES
 *     (getFileDataForEnrichment returns an empty variables map), so every
 *     bound variable surfaces as its VariableID and the cross-reference can
 *     only produce false misses. Kept in `facts`; --include-used-tokens sends.
 *   - non-VARIANT properties: REST keys carry a `#id` suffix the tool's
 *     componentAPI pass does not strip, so BOOLEAN/TEXT/INSTANCE_SWAP pairings
 *     can never match. Recorded in `facts`, not sent.
 *   - sizes set by SAMPLE CONTENT: a width that hugs the probe's copy, a
 *     composite's multi-run height, a viewport height (100vh) — the canvas
 *     sample is its own, so they are not specs (measured 2026-11-29: al-badge
 *     "8" 24px vs a 57px canvas sample; al-tabs 79px vs a 176px canvas panel).
 *   - colours are the LIGHT measurement; the DARK measurement of the same
 *     render rides along so a canvas that resolves its bound variables in Dark
 *     (Button reads #8EA6FF, Badge #6F6B61 on 2026-11-29) is classified as a
 *     mode finding (`anticipated.kind: "mode"`), not token drift. Each
 *     default-variant check carries `colorModes`: both modes' expected values
 *     and the VARIABLE each colour must be bound to — the parity fact, asserted
 *     by --summarize against the canvas contracts (decision 2026-11-29).
 *   - contract states nothing measured (a `::slotted(a:hover)` rule, an
 *     outline-only `:focus-visible`) are not put on the synthetic State axis;
 *     they are named in `unmeasuredContractStates` and withheld.
 *
 * ── USAGE ────────────────────────────────────────────────────────────────
 *
 *   node scripts/figma-parity/build-design-parity-specs.mjs                 # write (altitude)
 *   node scripts/figma-parity/build-design-parity-specs.mjs --project southleft
 *   node scripts/figma-parity/build-design-parity-specs.mjs --all-projects
 *   node scripts/figma-parity/build-design-parity-specs.mjs --check         # regenerate in memory, byte-compare, validate
 *   node scripts/figma-parity/build-design-parity-specs.mjs --component al-button --print
 *   node scripts/figma-parity/build-design-parity-specs.mjs --a11y-scans <dir>   # overlay scan results (<dir>/<tag>.json)
 *   node scripts/figma-parity/build-design-parity-specs.mjs --include-used-tokens
 *   node scripts/figma-parity/build-design-parity-specs.mjs --out <dir>     # write somewhere else (tests, scratch)
 *   node scripts/figma-parity/build-design-parity-specs.mjs --self-test     # offline assertions over the derivation rules
 *   node scripts/figma-parity/build-design-parity-specs.mjs --summarize <dir> [--summary-out <file>] [--canvas <dir>]
 *        # classify saved tool results (<dir>/<tag>.<set|default-variant>.json, raw MCP
 *        # envelope or parsed) against each spec's `anticipated` list: realScore = the
 *        # tool's own formula over the discrepancies no known tool limitation explains;
 *        # each default variant's colour BINDINGS are asserted against the canvas
 *        # contracts (--canvas, default <figmaSyncDir>/canvas-contracts)
 *
 * Every payload is validated against the VENDORED tool input schema
 * (figma-check-design-parity.input.schema.json) and a strictified copy of it
 * on every run; an invalid payload fails the run by name.
 *
 * Deterministic: no timestamps, sorted iteration, stable key order, inputs
 * stamped by content hash. Exit 0 clean; 1 on drift / invalid payload; 2 on a
 * bad invocation.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveProject, excludedReasonFor, listProjectIds } from '../../libs/altitude-mcp/src/lib/ds-project.mjs';
import { REPO_ROOT } from '../../libs/altitude-mcp/src/lib/paths.mjs';
import { loadComponentsFrom } from '../../libs/altitude-mcp/src/lib/cem.mjs';
import { normKey } from '../../libs/altitude-mcp/src/lib/contract-diff.mjs';
import { codeValuesOf, booleanTrueOption } from '../contracts/build-code-connect.mjs';
import { STATE_ORDER } from '../contracts/figma/conventions.mjs';
import { PLAN, BEHAVIOURAL } from '../figma-atoms/plan.mjs';
import { cssColorToHex } from '../lib/color.mjs';
import { contrastRatio, WCAG } from '../lib/token-describe.mjs';
import { argOf, hasFlag } from '../lib/argv.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const GENERATOR = 'scripts/figma-parity/build-design-parity-specs.mjs';
const SCHEMA_PATH = join(HERE, 'figma-check-design-parity.input.schema.json');
const SPEC_DIR_NAME = 'design-parity-specs';
/** Where the driver saves each run's raw result (gitignored, next to the specs). */
const RESULTS_DIR_NAME = 'design-parity-results';
const SCHEMA_VERSION = 1;
const rel = (p) => relative(REPO_ROOT, p).split('\\').join('/');

/** The interaction-state vocabulary of the canvas State axis: the generator's
 * STATE_ORDER plus `Error`, which the form-control sets carry as a State value
 * (plan.mjs `stateCases`) though no pseudo-class produces it. */
const STATE_VOCAB = [...STATE_ORDER, 'Error'];

/** Attribute-driven states: a boolean prop paired to the State axis -> the
 * State value it produces. Keyed by normKey of the prop name minus is/has. */
const STATE_OF_BOOLEAN = { disabled: 'Disabled', ariadisabled: 'Disabled', error: 'Error', invalid: 'Error', focused: 'Focus', focus: 'Focus', active: 'Active', hovered: 'Hover', hover: 'Hover' };

/** Native interactive elements, the order figma_scan_code_accessibility's own
 * mapToCodeSpec looks for them in (button|a|input|select|textarea…). */
const INTERACTIVE_TAGS = ['button', 'a', 'input', 'select', 'textarea', 'summary'];
const NATIVE_FOCUSABLE = new Set(['button', 'a', 'input', 'select', 'textarea', 'summary']);

const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);
const round2 = (n) => Math.round(n * 100) / 100;
const uniq = (arr) => [...new Set(arr)];
const titleLabel = (v) =>
  String(v)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
/** A boolean prop whose code default is true (contract `default`, quoted or not). */
const isDefaultTrue = (p) => String(p?.default ?? '').trim().replace(/^['"]|['"]$/g, '') === 'true';

// ── inputs ───────────────────────────────────────────────────────────────

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

const stampCache = new Map();
function fileStamp(path) {
  if (!stampCache.has(path)) {
    stampCache.set(path, existsSync(path) ? { path: rel(path), available: true, sha256: sha(readFileSync(path)) } : { path: rel(path), available: false });
  }
  return { ...stampCache.get(path) };
}

/** Flat `--al-*` name -> raw value map from the tracked tokens digest, for
 * resolving an authored `var(--al-…)` length. Colours never go through this:
 * colours come from MEASURED computed styles. */
function loadTokenValues() {
  const path = join(REPO_ROOT, '.altitude', 'ai-readiness', 'tokens-digest.json');
  if (!existsSync(path)) return { path, map: null };
  const digest = readJson(path);
  const map = new Map();
  for (const entries of Object.values(digest.groups ?? {})) {
    for (const e of entries ?? []) if (e?.name && typeof e.value === 'string') map.set(e.name, e.value);
  }
  return { path, map, palette: digest.palette ?? null };
}

/** `var(--al-x)` / `16px` / `1rem` -> px number, a non-px CSS length string, or null. */
function resolveLength(raw, tokenValues, depth = 0) {
  if (raw == null || depth > 8) return null;
  const s = String(raw).trim();
  if (!s || s === 'auto' || s === 'none' || s === 'normal' || s === '0') return s === '0' ? 0 : null;
  const v = /^var\(\s*(--[a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i.exec(s);
  if (v) {
    const next = tokenValues?.get(v[1]);
    if (next != null) return resolveLength(next, tokenValues, depth + 1);
    return v[2] ? resolveLength(v[2], tokenValues, depth + 1) : null;
  }
  const px = /^(-?\d*\.?\d+)px$/i.exec(s);
  if (px) return Number(px[1]);
  const rem = /^(-?\d*\.?\d+)rem$/i.exec(s);
  if (rem) return Number(rem[1]) * 16;
  if (/^calc\(/i.test(s)) return null;
  if (/^-?\d*\.?\d+(%|em|vw|vh|ch|ex|svh|dvh|lvh)$/i.test(s)) return s;
  return null;
}

/** The library's body background for the project brand in light mode — the
 * ground a transparent component's text is read against on a real page. */
function pageBackground(tokens, brand) {
  const values = tokens.palette?.values?.[`${brand}:light`];
  const raw = values?.['al-theme-color-body-background'];
  return raw ? cssColorToHex(raw) : null;
}

// ── CEM + contracts + manifest ───────────────────────────────────────────

function loadProjectInputs(project) {
  const manifestPath = project.resolved.parityManifest;
  if (!existsSync(manifestPath)) throw new Error(`no parity manifest for "${project.id}" at ${rel(manifestPath)}`);
  const manifest = readJson(manifestPath);
  const baseCemPath = join(project.resolved.libraryRoot, 'custom-elements.json');
  const baseCem = loadComponentsFrom(baseCemPath);
  const brand = project.resolved.brandLibrary;
  const brandCem = brand && existsSync(brand.cem) ? loadComponentsFrom(brand.cem) : [];
  const contractsDir = join(REPO_ROOT, '.altitude', 'contracts', project.id);
  const specPath = join(project.resolved.figmaSyncDir, 'spec-light.json');
  const measured = existsSync(specPath) ? readJson(specPath) : null;
  // The DARK measurement of the same cases: a canvas set resolving its bound
  // variables in Dark reports these values, and a triage must be able to tell
  // "wrong mode" from "wrong token" (measured 2026-11-29: Button's default
  // variant reads #8EA6FF, which is primary-default in DARK, not drift).
  const specDarkPath = join(project.resolved.figmaSyncDir, 'spec-dark.json');
  const measuredDark = existsSync(specDarkPath) ? readJson(specDarkPath) : null;
  return {
    manifest,
    manifestPath,
    baseCem,
    baseCemPath,
    brandCem,
    brandCemPath: brand?.cem ?? null,
    contractsDir,
    specPath,
    measured,
    specDarkPath,
    measuredDark,
    tokens: loadTokenValues(),
  };
}

/** Which CEM record (and library) a tag comes from — the brand layer wins for
 * a tag it supersedes or a tag only it declares (same rule as computeParity). */
function cemRecordFor(tag, project, inputs) {
  const brand = project.resolved.brandLibrary;
  const inBrand = inputs.brandCem.find((c) => c.tag === tag) ?? null;
  const inBase = inputs.baseCem.find((c) => c.tag === tag) ?? null;
  if (brand && inBrand && (brand.supersedes?.[tag] || !inBase)) {
    return { record: inBrand, origin: 'brand', root: brand.root, cemPath: inputs.brandCemPath, workspace: brand.workspace };
  }
  if (inBase) {
    return { record: inBase, origin: 'base', root: project.resolved.libraryRoot, cemPath: inputs.baseCemPath, workspace: project.library.workspace };
  }
  return null;
}

/** The plan.mjs entry the measured cases came from. */
function planEntryFor(tag, origin) {
  const candidates = PLAN.filter((e) => e.key === tag);
  if (!candidates.length) return null;
  if (origin === 'brand') return candidates.find((e) => e.brandOnly) ?? candidates.find((e) => !e.baseOnly) ?? candidates[0];
  return candidates.find((e) => !e.brandOnly) ?? null;
}

/** The DEFAULT RENDER: the base (non-state) case with the fewest attributes —
 * normally none at all — first in plan order. Content attributes a component
 * needs to render anything (a label, a value) are common to every case, so
 * "fewest" isolates the omitted-attribute render either way. */
function defaultCaseOf(entry) {
  const base = (entry?.cases ?? []).filter((c) => !c.stateOf);
  if (!base.length) return null;
  const count = (c) => Object.keys(c.attrs ?? {}).length;
  const min = Math.min(...base.map(count));
  const c = base.find((x) => count(x) === min);
  return { id: c.id, axisValues: c.axisValues ?? {}, attrs: c.attrs ?? {}, fill: !!c.fill };
}

// ── measured facts ───────────────────────────────────────────────────────

function measuredRowFor(measured, tag, caseId) {
  if (!measured || caseId == null) return null;
  return (measured.default ?? []).find((r) => r.tag === tag && r.case === caseId && r.root) ?? null;
}

function walk(node, visit, ancestors = []) {
  if (!node) return null;
  const hit = visit(node, ancestors);
  if (hit) return hit;
  for (const kid of node.kids ?? []) {
    const found = walk(kid, visit, [...ancestors, node]);
    if (found) return found;
  }
  return null;
}

/** A ROOT element with semantics of its own IS the component's element. */
const SEMANTIC_ROOT_TAGS = new Set(['button', 'a', 'summary', 'details', 'table', 'nav', 'ul', 'ol', 'li', 'fieldset', 'dialog', 'figure', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'footer', 'section', 'article', 'aside', 'form', 'progress', 'meter', 'img', 'input', 'select', 'textarea']);
/** Below the root, landmark/sectioning wrappers (header, section…) are
 * layout, not the component's semantics (al-tabs' `__header`). */
const INNER_SEMANTIC_TAGS = new Set(['button', 'a', 'summary', 'details', 'table', 'ul', 'ol', 'fieldset', 'dialog', 'figure', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'form', 'progress', 'meter', 'img']);
const FORM_CONTROL_TAGS = new Set(['input', 'select', 'textarea']);

/** The BEM block that owns a measured node: its own `al-c-<block>` class, else
 * the nearest ancestor's. A nested component's internals carry ITS block
 * (al-banner's CTA is `al-c-link`), so they are not this component's own. */
function ownerBlock(node, ancestors) {
  for (const n of [node, ...ancestors.slice().reverse()]) {
    for (const cls of String(n.cls ?? '').split(/\s+/)) {
      const m = /^al-c-([a-z0-9-]+?)(?:__|--|$)/.exec(cls);
      if (m) return m[1];
    }
  }
  return null;
}

/** Pre-order list of the component's OWN nodes (to `maxDepth`) matching `pred`. */
function ownNodes(root, tag, pred, maxDepth = Infinity) {
  const self = tag.replace(/^al-/, '');
  const out = [];
  const visit = (n, anc) => {
    if (anc.length > maxDepth) return;
    const owner = ownerBlock(n, anc);
    if ((owner === null || owner === self) && pred(n)) out.push(n);
    for (const k of n.kids ?? []) visit(k, [...anc, n]);
  };
  if (root) visit(root, []);
  return out;
}

const ownInteractive = (root, tag) => ownNodes(root, tag, (n) => INTERACTIVE_TAGS.includes(n.tag))[0] ?? null;

/**
 * The element that carries the component's semantics in its default render:
 *   1. the root, when the root is itself semantic (<button>, <nav>, <fieldset>…);
 *   2. the first FORM CONTROL anywhere — including one a composite renders
 *      through a nested component (al-select draws its field with <al-input>,
 *      and that <input role="combobox"> IS the select's control);
 *   3. the component's OWN first semantic element near the root (al-table's
 *      <table>), nested components' elements excluded by BEM block;
 *   4. its own first interactive element.
 * Null when none applies (the caller falls back to the measured root tag).
 * Returns { node, rule }.
 */
function semanticControl(root, tag) {
  if (!root) return null;
  if (SEMANTIC_ROOT_TAGS.has(root.tag)) return { node: root, rule: 'semantic root element' };
  const form = walk(root, (n) => (FORM_CONTROL_TAGS.has(n.tag) ? n : null));
  if (form) return { node: form, rule: 'first form control in the render (composites included)' };
  const near = ownNodes(root, tag, (n) => INNER_SEMANTIC_TAGS.has(n.tag), 2)[0];
  if (near) return { node: near, rule: "the component's own semantic element near the root" };
  const own = ownInteractive(root, tag);
  if (own) return { node: own, rule: "the component's own first interactive element" };
  return null;
}
const firstText = (root) =>
  walk(root, (n, anc) => (typeof n.text === 'string' && n.text.trim() && n.computed && n.w > 1 && n.h > 1 ? { node: n, ancestors: anc } : null));

/** CSS box-shadow -> figma_check_design_parity `effects[]`. Commas inside
 * rgba() are not separators. */
function parseShadows(raw) {
  if (!raw || raw === 'none') return [];
  return String(raw)
    .split(/,(?![^(]*\))/)
    .map((part) => {
      const s = part.trim();
      const colorMatch = /(rgba?\([^)]*\)|#[0-9a-f]{3,8}|color\([^)]*\))/i.exec(s);
      const color = colorMatch ? cssColorToHex(colorMatch[1]) ?? null : null;
      const nums = s.replace(colorMatch?.[0] ?? '', '').match(/-?\d*\.?\d+px|\b0\b/g) ?? [];
      const px = nums.map((n) => parseFloat(n));
      return {
        type: /\binset\b/.test(s) ? 'INNER_SHADOW' : 'DROP_SHADOW',
        ...(color ? { color } : {}),
        offset: { x: px[0] ?? 0, y: px[1] ?? 0 },
        blur: px[2] ?? 0,
      };
    });
}

/** Flatten an rgba hex over an opaque ground (both `#RRGGBB[AA]`). */
function composite(fg, bg) {
  if (!fg) return null;
  const m = /^#([0-9A-F]{6})([0-9A-F]{2})?$/i.exec(fg);
  if (!m) return null;
  if (!m[2]) return `#${m[1].toUpperCase()}`;
  const g = /^#([0-9A-F]{6})/i.exec(bg ?? '');
  if (!g) return null;
  const a = parseInt(m[2], 16) / 255;
  const ch = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  const out = [0, 2, 4].map((i) => Math.round(ch(m[1], i) * a + ch(g[1], i) * (1 - a)));
  return '#' + out.map((n) => n.toString(16).padStart(2, '0').toUpperCase()).join('');
}

/**
 * Visual / spacing / typography facts of the measured default render.
 * Returns { visual, spacing, typography, withheld[], facts }.
 */
function measuredSpec({ row, darkRow, tokens, brand, defaultCase }) {
  const withheld = [];
  const c = row.root.computed ?? {};
  const authored = row.root.authored ?? {};
  const visual = {};
  const bg = cssColorToHex(c.bg);
  if (bg) visual.backgroundColor = bg;
  else withheld.push({ field: 'visual.backgroundColor', reason: `the default render paints no background (${c.bg ?? 'unset'}); the tool can only compare a colour, not an absence` });

  const bw4 = Array.isArray(c.bw4) ? c.bw4 : [c.bw, c.bw, c.bw, c.bw];
  const hasBorder = c.bstyle && c.bstyle !== 'none' && bw4.some((w) => w > 0);
  if (hasBorder && bw4.every((w) => w === bw4[0])) {
    visual.borderWidth = bw4[0];
    const bc = cssColorToHex(c.bc);
    if (bc) visual.borderColor = bc;
  } else if (hasBorder) {
    withheld.push({ field: 'visual.borderWidth', reason: `per-side border widths ${JSON.stringify(bw4)}; Figma strokeWeight is one number` });
  } else {
    withheld.push({ field: 'visual.borderWidth', reason: 'no border in code; not sent because the REST node reports strokeWeight 1 even on a stroke-less frame, which would read as a false mismatch' });
  }

  const radii = Array.isArray(c.r) ? c.r : [];
  if (radii.length && radii.every((r) => typeof r === 'number' && r === radii[0])) visual.borderRadius = radii[0];
  else if (radii.length) withheld.push({ field: 'visual.borderRadius', reason: `radius ${JSON.stringify(radii)} is not one px number (Figma cornerRadius is)` });

  if (typeof c.op === 'number') visual.opacity = c.op;
  const effects = parseShadows(c.shadow);
  if (effects.length) visual.effects = effects;

  const spacing = {};
  const pad = Array.isArray(c.pad) ? c.pad : null;
  if (pad && pad.length === 4) {
    [spacing.paddingTop, spacing.paddingRight, spacing.paddingBottom, spacing.paddingLeft] = pad.map(round2);
  }
  const flexish = /flex|grid/.test(c.display ?? '');
  if (flexish && typeof c.gap === 'number') spacing.gap = round2(c.gap);
  else withheld.push({ field: 'spacing.gap', reason: `root is display:${c.display ?? '?'}; a gap is only comparable to Figma itemSpacing on a flex/grid container` });
  if (flexish && (c.dir === 'row' || c.dir === 'column')) spacing.layoutDirection = c.dir === 'row' ? 'horizontal' : 'vertical';

  // Non-fill cases are measured shrink-wrapped, so their width is the
  // component's own; a FILL case's width is the harness's (plan.mjs fillWidth).
  // A width that HUGS TEXT is the sample copy's width, not a spec: the probe
  // measured al-badge with "8" (24px) while the canvas sample reads longer
  // (57px) — measured 2026-11-29, a false mismatch. Only a width the code
  // fixes (an authored px width) or a render with no visible text compares.
  const sampleText = firstText(row.root);
  const fixedWidth = resolveLength(authored.width, tokens.map);
  // HEIGHT is the component's own when the code fixes it (an authored height
  // or min-height equal to the measured box — the control scale) or the render
  // is one single-line run of text. A composite's height is its sample
  // content's (al-tabs: three tabs + a panel paragraph, 79px, against a canvas
  // sample panel 176px tall — measured 2026-11-29, a false mismatch).
  const textRuns = [];
  walk(row.root, (n) => {
    if (typeof n.text === 'string' && n.text.trim() && n.w > 1 && n.h > 1) textRuns.push(n);
    return null;
  });
  const authoredHeights = ['height', 'min-height'].map((p) => resolveLength(authored[p], tokens.map));
  const fixedHeights = authoredHeights.filter((v) => typeof v === 'number');
  // A viewport/percentage height (al-drawer: 100vh) is the harness window's.
  const relativeHeight = authoredHeights.find((v) => typeof v === 'string') ?? null;
  const heightFixed = fixedHeights.some((v) => Math.abs(v - row.root.h) <= 1);
  const singleLine = textRuns.length <= 1 && textRuns.every((t) => typeof t.computed?.lh !== 'number' || t.h <= t.computed.lh * 1.5);
  const heightComparable = !relativeHeight && (heightFixed || singleLine);
  if (typeof row.root.h === 'number' && heightComparable) spacing.height = round2(row.root.h);
  else if (relativeHeight) withheld.push({ field: 'spacing.height', reason: `environment-dependent: the authored height is ${relativeHeight}, so the measured ${round2(row.root.h)}px is the harness viewport's` });
  else if (typeof row.root.h === 'number') withheld.push({ field: 'spacing.height', reason: `content-dependent: ${textRuns.length} text run(s) of sample copy set the height (${round2(row.root.h)}px) and no authored height/min-height fixes it` });
  if (defaultCase?.fill) {
    withheld.push({ field: 'spacing.width', reason: 'the default case is measured as a FILL case (plan.mjs fill), so its width is the harness container\'s, not the component\'s' });
  } else if (sampleText && typeof fixedWidth !== 'number') {
    withheld.push({ field: 'spacing.width', reason: `content-dependent: the render hugs its measured sample text "${String(sampleText.node.text).trim().slice(0, 30)}" (${round2(row.root.w)}px); the canvas sample copy is its own, so the widths are not comparable` });
  } else if (typeof row.root.w === 'number') {
    spacing.width = round2(row.root.w);
  }

  for (const [prop, key] of [['min-width', 'minWidth'], ['max-width', 'maxWidth'], ['min-height', 'minHeight'], ['max-height', 'maxHeight']]) {
    const raw = authored[prop];
    if (raw == null) continue;
    const v = resolveLength(raw, tokens.map);
    if (v === null) {
      if (!/^(auto|none|0|0px|initial|unset)$/.test(String(raw).trim())) withheld.push({ field: `spacing.${key}`, reason: `authored ${prop}: ${raw} does not resolve to a length` });
      continue;
    }
    if (v === 0) continue;
    spacing[key] = typeof v === 'number' ? round2(v) : v;
  }

  const typography = {};
  const text = firstText(row.root);
  let contrast = null;
  if (text) {
    const t = text.node.computed;
    if (t.ff) typography.fontFamily = String(t.ff).split(',')[0].replace(/["']/g, '').trim();
    if (typeof t.fs === 'number') typography.fontSize = round2(t.fs);
    if (t.fw != null && !Number.isNaN(Number(t.fw))) typography.fontWeight = Number(t.fw);
    if (typeof t.lh === 'number') typography.lineHeight = round2(t.lh);
    if (typeof t.ls === 'number') typography.letterSpacing = round2(t.ls);
    if (t.td && t.td !== 'none') typography.textDecoration = t.td;

    // Contrast of that text against what it is actually painted on: the
    // nearest painted ancestor in the measured tree, else the page ground.
    const chain = [...text.ancestors, text.node].reverse();
    const ground = chain.map((n) => cssColorToHex(n.computed?.bg)).find((h) => h && h.length === 7) ?? pageBackground(tokens, brand);
    const fg = composite(cssColorToHex(t.fc), ground);
    const ratio = fg && ground ? contrastRatio(fg, ground) : null;
    if (ratio) {
      const large = (t.fs ?? 0) >= 24 || ((t.fs ?? 0) >= 18.66 && Number(t.fw) >= 700);
      contrast = { text: String(text.node.text).trim().slice(0, 40), foreground: fg, ground, ratio: round2(ratio), large, threshold: large ? WCAG.LARGE : WCAG.TEXT };
    }
  } else {
    withheld.push({ field: 'typography', reason: 'the default render draws no measured text' });
  }

  return {
    visual,
    spacing,
    typography,
    contrast,
    withheld,
    facts: {
      rootTag: row.root.tag,
      rootClass: row.root.cls ?? null,
      box: [round2(row.root.w), round2(row.root.h)],
      display: c.display ?? null,
      textSample: text ? String(text.node.text).trim().slice(0, 40) : null,
      textRuns: textRuns.length,
      heightComparable,
      light: {
        backgroundColor: bg ?? null,
        borderColor: hasBorder ? cssColorToHex(c.bc) ?? null : null,
        textColor: text ? cssColorToHex(text.node.computed?.fc) ?? null : null,
      },
      dark: darkRow
        ? {
            backgroundColor: cssColorToHex(darkRow.root.computed?.bg) ?? null,
            borderColor: hasBorder ? cssColorToHex(darkRow.root.computed?.bc) ?? null : null,
            textColor: (() => {
              const dt = firstText(darkRow.root);
              return dt ? cssColorToHex(dt.node.computed?.fc) ?? null : null;
            })(),
          }
        : null,
    },
  };
}

// ── componentAPI ─────────────────────────────────────────────────────────

/** Spell a code value the way the observed canvas spells the same option (by
 * normKey); a value the canvas lacks keeps the generator's Title Case. */
function spellOption(value, options) {
  const hit = (options ?? []).find((o) => normKey(o) === normKey(value));
  return hit ?? titleLabel(value);
}

function stateOfBoolean(propName) {
  const bare = String(propName).replace(/^(?:is|has)(?=[A-Z])/, '');
  return STATE_OF_BOOLEAN[normKey(bare)] ?? null;
}

/**
 * The Figma-facing API the CODE implies.
 * Returns { props (payload), axes (facts), nonVariant, excluded, unbound, stateAxis }.
 */
function buildComponentApi({ contract, cem, figmaContract }) {
  const observed = figmaContract?.props ?? {};
  const optionsOf = (axis) => observed[axis]?.options ?? observed[Object.keys(observed).find((k) => normKey(k) === normKey(axis))]?.options ?? null;
  const cemAttr = (name) => (cem?.attributes ?? []).find((a) => a.name === name) ?? null;

  const axes = new Map();
  const nonVariant = [];
  const excluded = [];
  const unbound = [];
  const stateProps = [];
  const axisOf = (name) => {
    if (!axes.has(name)) axes.set(name, { name, codeProps: [], enumValues: [], presenceOnly: [], defaults: [] });
    return axes.get(name);
  };

  for (const p of [...(contract?.props ?? [])].sort((a, b) => a.name.localeCompare(b.name))) {
    const attr = cemAttr(p.name);
    if (attr?.deprecated) {
      excluded.push({ prop: p.name, reason: 'deprecated in code (CEM @deprecated) — not part of the API a Figma set should mirror' });
      continue;
    }
    const fb = p.bindings?.figma ?? null;
    if (fb?.omit) {
      excluded.push({ prop: p.name, reason: 'curated out of Figma (bindings.figma.omit)' });
      continue;
    }
    if (fb?.property && fb.kind === 'VARIANT') {
      if (normKey(fb.property) === 'state') {
        stateProps.push(p.name);
        continue;
      }
      const axis = axisOf(fb.property);
      axis.codeProps.push(p.name);
      const values = p.type === 'boolean' ? [] : codeValuesOf(p);
      if (values.length) axis.enumValues.push(...values);
      else axis.presenceOnly.push(p.name);
      if (p.default != null) axis.defaults.push({ prop: p.name, literal: String(p.default).replace(/^['"]|['"]$/g, '') });
      continue;
    }
    if (fb?.property) {
      nonVariant.push({ prop: p.name, figmaProperty: fb.property, kind: fb.kind ?? null });
      continue;
    }
    if (BEHAVIOURAL.has(p.name)) {
      excluded.push({ prop: p.name, reason: 'behavioural, no pixels (scripts/figma-atoms/plan.mjs BEHAVIOURAL) and no Figma binding' });
      continue;
    }
    unbound.push(p);
  }

  // Slots curated as their own VARIANT axis (fan-out convention) are axes too.
  for (const s of contract?.slots ?? []) {
    if (s.figmaAxis && !s.figmaOmit && (s.name === 'before' || s.name === 'after')) {
      const axis = axisOf(s.name === 'before' ? 'Slot Before' : 'Slot After');
      axis.codeProps.push(`slot:${s.name}`);
      axis.presenceOnly.push(`slot:${s.name}`);
    }
  }
  // Slot PRESENCE the canvas encodes as a VARIANT axis named for the slot
  // (Dialog `Footer = No | Yes` <-> slot "footer"): Figma has no slot concept,
  // so a set author spells "this region is filled" as an axis. Paired by name
  // only, presence-compared — the same idea as contract-diff's slot rows.
  for (const s of contract?.slots ?? []) {
    if (!s.name || s.figmaOmit || s.name === 'before' || s.name === 'after') continue;
    const keys = new Set([normKey(s.name), normKey(`has ${s.name}`), normKey(`show ${s.name}`)]);
    const axisName = Object.keys(observed).find((k) => observed[k]?.type === 'VARIANT' && keys.has(normKey(k)) && !axes.has(k));
    if (!axisName) continue;
    const axis = axisOf(axisName);
    axis.codeProps.push(`slot:${s.name}`);
    axis.presenceOnly.push(`slot:${s.name}`);
  }

  const props = [];
  const axisFacts = [];
  for (const axis of [...axes.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    const options = optionsOf(axis.name);
    const valued = axis.enumValues.length && !axis.presenceOnly.length;
    const values = valued ? uniq(axis.enumValues).sort().map((v) => spellOption(v, options)) : null;
    props.push({
      name: axis.name,
      type: valued ? 'enum' : 'boolean',
      required: false,
      ...(values ? { values } : {}),
      description: `code: ${axis.codeProps.join(' + ')}${valued ? '' : ' (boolean pairing: the canvas owns the option labels, so only the axis is compared)'}`,
    });
    axisFacts.push({
      figmaAxis: axis.name,
      codeProps: axis.codeProps,
      compared: valued ? 'values' : 'presence',
      codeValues: valued ? uniq(axis.enumValues).sort() : null,
      observedOptions: options,
    });
  }

  // The synthetic State axis. A contract state is asserted only when it was
  // MEASURED to change something (anatomy.stateOverrides) or the canvas
  // already carries it. `contract.states` also lists states that changed
  // nothing on the component: al-heading / al-text-block `hover` come from a
  // `::slotted(a:hover)` rule, al-dialog / al-popover `focus` from
  // `:focus-visible { outline: none }`, al-tooltip `focus` from a transparent
  // ring on the trigger (review 2026-11-29 §4). Asserting those made "the
  // canvas has no hover state" a real discrepancy. They are named in
  // `unmeasuredContractStates` and withheld, never asserted.
  let stateAxis = null;
  const measuredStates = new Set(Object.keys(contract?.anatomy?.stateOverrides ?? {}));
  const statesOnCanvas = new Set((optionsOf('State') ?? []).map(normKey));
  const keptStates = (contract?.states ?? []).filter((s) => measuredStates.has(s) || statesOnCanvas.has(normKey(s)));
  const unmeasuredStates = (contract?.states ?? []).filter((s) => !keptStates.includes(s));
  const contractStates = keptStates.map((s) => titleLabel(s));
  const attrStates = stateProps.map(stateOfBoolean).filter(Boolean);
  if (contractStates.length || attrStates.length) {
    const set = new Set(['Default', ...contractStates, ...attrStates]);
    const values = STATE_VOCAB.filter((s) => set.has(s));
    const unknown = stateProps.filter((p) => !stateOfBoolean(p));
    stateAxis = {
      values,
      contractStates: keptStates,
      unmeasuredContractStates: unmeasuredStates,
      attributeStates: stateProps,
      unmappedStateProps: unknown,
      observedOptions: optionsOf('State'),
    };
    props.push({
      name: 'State',
      type: 'enum',
      required: false,
      values: values.map((v) => spellOption(v, optionsOf('State'))),
      defaultValue: 'Default',
      description: `synthetic interaction-state axis: Default + measured contract states [${keptStates.join(', ')}]${stateProps.length ? ` + attribute states from ${stateProps.join(', ')}` : ''}`,
    });
  } else if (unmeasuredStates.length) {
    stateAxis = { values: null, contractStates: [], unmeasuredContractStates: unmeasuredStates, attributeStates: stateProps, unmappedStateProps: [], observedOptions: optionsOf('State') };
  }

  for (const p of unbound) {
    const values = p.type === 'boolean' ? [] : codeValuesOf(p);
    props.push({
      name: p.name,
      type: p.type ?? 'string',
      required: false,
      ...(values.length ? { values } : {}),
      ...(p.default != null && ['string', 'number', 'boolean'].includes(typeof p.default) ? { defaultValue: String(p.default).replace(/^['"]|['"]$/g, '') } : {}),
      description: 'code prop with no Figma binding in the contract (not curated omit, not behavioural)',
    });
  }

  props.sort((a, b) => a.name.localeCompare(b.name));
  const events = uniq((contract?.events ?? []).map((e) => e.name).filter(Boolean)).sort();
  const slots = uniq((contract?.slots ?? []).map((s) => (s.name ? s.name : 'default'))).sort();
  return { props, events, slots, axisFacts, nonVariant, excluded, unboundNames: unbound.map((p) => p.name), stateAxis };
}

// ── the default variant (by NAME) ────────────────────────────────────────

const parseVariantName = (name) =>
  Object.fromEntries(
    String(name)
      .split(',')
      .map((part) => part.split('=').map((s) => s.trim()))
      .filter((kv) => kv.length === 2 && kv[0]),
  );

/**
 * Which observed variant is the code's default render. Every VARIANT axis the
 * canvas declares gets a value from, in order: the plan case's axis value
 * (valueNames, else the option with the same normKey), the enum's effective
 * value read off the measured root's BEM modifier class, the CEM default, the
 * boolean's false option, `Default`. Unresolvable axes are named.
 */
/** A measured render's comparable look: EVERY node's tag, size, offset from
 * the root, paint, spacing and type — class names excluded (they differ by
 * modifier even when the pixels do not). Two renders with equal signatures
 * are indistinguishable in everything the harness measured. */
function renderSignature(root) {
  if (!root) return null;
  const parts = [];
  const visit = (n) => {
    const c = n.computed ?? {};
    parts.push([n.tag, round2(n.w), round2(n.h), round2((n.x ?? 0) - (root.x ?? 0)), round2((n.y ?? 0) - (root.y ?? 0)), c.display, c.bg, c.fc, c.bw4 ?? c.bw, c.bc, c.r, c.pad, c.gap, c.shadow, c.op, c.ff, c.fs, c.fw, c.lh, n.text ?? null]);
    for (const k of n.kids ?? []) visit(k);
  };
  visit(root);
  return JSON.stringify(parts);
}

/**
 * The code value an omitted enum attribute renders, read off MEASURED facts
 * when the code names no default:
 *   - equivalence: exactly one explicitly-measured value renders identically
 *     to the omitted-attribute case (al-heading: unset IS `sm`);
 *   - elimination: the plan measured every other code value explicitly, so the
 *     one value it never set is what "default" renders (al-progress: sm).
 * Returns { value, source } or null.
 */
function inferOmittedEnumValue({ tag, prop, planAxis, planEntry, defaultCase, measured }) {
  if (!planEntry || !defaultCase || !planAxis) return null;
  const codeVals = codeValuesOf(prop);
  if (!codeVals.length) return null;
  const base = planEntry.cases.filter((c) => !c.stateOf);
  const others = base.filter((c) => {
    const av = c.axisValues ?? {};
    return av[planAxis] !== defaultCase.axisValues[planAxis] && Object.keys(defaultCase.axisValues).every((k) => k === planAxis || av[k] === defaultCase.axisValues[k]);
  });
  const attrName = normKey(prop.bindings?.code?.attribute ?? prop.name);
  const codeValueOfCase = (c) => {
    const hit = Object.entries(c.attrs ?? {}).find(([k]) => normKey(k) === attrName);
    const raw = hit ? String(hit[1]) : String(c.axisValues?.[planAxis] ?? '');
    return codeVals.find((v) => normKey(v) === normKey(raw)) ?? null;
  };
  const defaultRow = measuredRowFor(measured, tag, defaultCase.id);
  const sig = renderSignature(defaultRow?.root);
  if (sig) {
    const equal = others.filter((c) => renderSignature(measuredRowFor(measured, tag, c.id)?.root) === sig).map(codeValueOfCase).filter(Boolean);
    if (uniq(equal).length === 1) return { value: equal[0], source: 'measured-equivalence' };
  }
  // Elimination reads EVERY base case that sets the axis explicitly, in any
  // context: al-progress only measures circleSize on circles (bar x size is
  // omitted), and the value never set anywhere is still the omitted one.
  const explicit = new Set(base.filter((c) => c.axisValues?.[planAxis] !== defaultCase.axisValues[planAxis]).map(codeValueOfCase).filter(Boolean));
  const leftover = codeVals.filter((v) => !explicit.has(v));
  if (explicit.size && leftover.length === 1) return { value: leftover[0], source: 'plan-elimination' };
  return null;
}

function expectedDefaultVariant({ tag, contract, figmaContract, planEntry, defaultCase, row, measured }) {
  const observed = figmaContract?.props ?? {};
  const variantAxes = Object.entries(observed).filter(([, d]) => d?.type === 'VARIANT' && Array.isArray(d.options));
  if (!variantAxes.length) return { props: {}, name: null, nameSource: 'no-observed-axes', unresolved: [] };

  const props = {};
  const unresolved = [];
  const sources = {};
  const planAxes = Object.keys(defaultCase?.axisValues ?? {});
  const rootClasses = new Set(String(row?.root?.cls ?? '').split(/\s+/).filter(Boolean));
  const block = `al-c-${tag.replace(/^al-/, '')}`;
  const bound = (axis) => (contract?.props ?? []).filter((p) => p.bindings?.figma?.property && normKey(p.bindings.figma.property) === normKey(axis) && !p.bindings.figma.omit);
  const pick = (options, value) => options.find((o) => normKey(o) === normKey(value)) ?? null;

  for (const [axis, def] of variantAxes) {
    const options = def.options;
    let value = null;
    let source = null;
    if (normKey(axis) === 'state') {
      value = pick(options, 'Default');
      source = 'state-default';
    }
    // A boolean that DEFAULTS TO TRUE renders its TRUE option whenever the
    // default case omits its attribute: plan.mjs labels al-tooltip's omitted
    // `hasArrow` case "Arrow=no", but that render DRAWS the arrow (Arrow=Yes).
    if (!value && defaultCase) {
      const omittedTrue = bound(axis).filter(
        (p) => p.type === 'boolean' && isDefaultTrue(p) && !(String(p.bindings?.code?.attribute ?? p.name).toLowerCase() in (defaultCase.attrs ?? {})),
      );
      const t = omittedTrue.length ? booleanTrueOption(omittedTrue[0].name, options) : null;
      if (t) {
        value = t;
        source = 'boolean-default-true (attribute omitted)';
      }
    }
    const planAxis = value ? null : planAxes.find((a) => normKey(a) === normKey(axis));
    if (planAxis) {
      const raw = defaultCase.axisValues[planAxis];
      const named = planEntry?.valueNames?.[planAxis]?.[raw];
      if (named && pick(options, named)) {
        value = pick(options, named);
        source = 'plan.valueNames';
      } else if (raw !== 'default' && pick(options, raw)) {
        value = pick(options, raw);
        source = 'plan.default-case';
      }
    }
    if (!value) {
      for (const p of bound(axis)) {
        const codeVals = p.type === 'boolean' ? [] : codeValuesOf(p);
        const viaClass = codeVals.find((v) => rootClasses.has(`${block}--${v}`));
        if (viaClass && pick(options, viaClass)) {
          value = pick(options, viaClass);
          source = 'measured-root-modifier';
          break;
        }
        const literal = p.default != null ? String(p.default).replace(/^['"]|['"]$/g, '') : null;
        if (literal && literal !== 'false' && literal !== 'true' && pick(options, literal)) {
          value = pick(options, literal);
          source = 'cem-default';
          break;
        }
      }
    }
    // The canvas's name for an omitted attribute: a `Default` option on an
    // enum axis whose code values do not themselves include `default`
    // (al-drawer `alignment: 'right'` <-> Alignment = Default | Right). Ahead
    // of any measured inference: a left/right drawer measures identically in
    // isolation, so equivalence would pick the wrong one.
    const enumBound = bound(axis).filter((x) => x.type !== 'boolean');
    if (!value && enumBound.length && pick(options, 'Default') && !enumBound.some((p) => codeValuesOf(p).some((v) => normKey(v) === 'default'))
      && (!planAxis || defaultCase.axisValues[planAxis] === 'default')) {
      value = pick(options, 'Default');
      source = 'canvas-default-option (omitted attribute)';
    }
    if (!value && planAxis && defaultCase.axisValues[planAxis] === 'default') {
      for (const p of enumBound) {
        const inferred = inferOmittedEnumValue({ tag, prop: p, planAxis, planEntry, defaultCase, measured });
        if (inferred && pick(options, inferred.value)) {
          value = pick(options, inferred.value);
          source = inferred.source;
          break;
        }
      }
    }
    if (!value) {
      const booleans = bound(axis).filter((p) => p.type === 'boolean');
      if (booleans.length) {
        const trueOptions = booleans.map((p) => booleanTrueOption(p.name, options)).filter(Boolean);
        const defaultTrue = booleans.filter(isDefaultTrue);
        if (!defaultTrue.length) {
          const rest = options.filter((o) => !trueOptions.includes(o));
          if (rest.length === 1) {
            value = rest[0];
            source = 'boolean-false-option';
          }
        }
      }
    }
    if (!value && pick(options, 'Default')) {
      value = pick(options, 'Default');
      source = 'canvas-default-option';
    }
    if (value) {
      props[axis] = value;
      sources[axis] = source;
    } else {
      const enumProps = bound(axis).filter((p) => p.type !== 'boolean').map((p) => p.name);
      unresolved.push({
        axis,
        options,
        reason: enumProps.length
          ? `the omitted-\`${enumProps.join('`/`')}\` render matches no canvas option: the code names no default (CEM default null, no value modifier on the measured root), it renders unlike every explicitly measured value, and the axis has no \`Default\` option — a code/canvas finding (name the default in code, decision #42 precedent, and give the canvas that option), not a tool failure`
          : 'no plan value, boolean false option or `Default` option identifies the default render',
      });
    }
  }

  let name = null;
  let nameSource = 'expected';
  if (!unresolved.length) {
    const want = Object.entries(props);
    const hit = (figmaContract?.variants ?? []).find((v) => {
      const got = parseVariantName(v);
      const keys = Object.keys(got);
      return keys.length === want.length && want.every(([k, val]) => {
        const gk = keys.find((x) => normKey(x) === normKey(k));
        return gk && normKey(got[gk]) === normKey(val);
      });
    });
    if (hit) {
      name = hit;
      nameSource = 'manifest.figmaContract.variants';
    }
  }
  return { props, sources, name, nameSource, unresolved };
}

// ── accessibility ────────────────────────────────────────────────────────

/** figma-console-mcp 2.4.1 compareAccessibility §2, reproduced ONLY to
 * PREDICT its verdict (an `anticipated` entry), never to decide anything. */
function toolSemanticVerdict(setName, element, role) {
  const nodeName = String(setName ?? '').toLowerCase();
  if (!element || !/button|link|input|checkbox|radio|switch|toggle|tab|select/i.test(nodeName)) return null;
  const el = element.toLowerCase();
  const ok =
    (nodeName.includes('button') && (el === 'button' || role === 'button')) ||
    (nodeName.includes('link') && (el === 'a' || role === 'link')) ||
    (nodeName.includes('input') && (el === 'input' || el === 'textarea')) ||
    (nodeName.includes('checkbox') && (el === 'input' || role === 'checkbox')) ||
    (nodeName.includes('radio') && (el === 'input' || role === 'radio')) ||
    (nodeName.includes('switch') && (role === 'switch' || el === 'input')) ||
    (nodeName.includes('select') && (el === 'select' || role === 'listbox')) ||
    (nodeName.includes('tab') && (role === 'tab' || el === 'button'));
  return ok ? null : `the tool pairs the set name "${setName}" with an expected element by substring and will flag <${el}>${role ? ` role="${role}"` : ''} (major, semanticElement)`;
}

function buildAccessibility({ tag, contract, cem, row, measured, scan }) {
  const a11y = contract?.a11y ?? {};
  const names = new Set([...(contract?.props ?? []).map((p) => p.name), ...(cem?.attributes ?? []).map((a) => a.name)]);
  const has = (...cands) => cands.find((c) => names.has(c)) ?? null;
  const states = new Set(contract?.states ?? []);
  // A nested component's secondary control (al-banner's CTA, al-dialog's
  // close button, al-tabs' tab buttons) is THAT component's semantics,
  // compared when it is checked — see semanticControl().
  const control = row ? semanticControl(row.root, tag) : null;
  const ownControl = row ? ownInteractive(row.root, tag) : null;
  const interactive = control && NATIVE_FOCUSABLE.has(control.node.tag) ? control.node : ownControl;
  const element = control?.node?.tag ?? contract?.semantics?.element ?? row?.root?.tag ?? null;
  const keyboard = uniq((a11y.keyboard ?? []).map((k) => k.keys).filter(Boolean));
  const nestedFocusableAny = row ? walk(row.root, (n, anc) => (NATIVE_FOCUSABLE.has(n.tag) && n !== interactive ? { node: n, owner: ownerBlock(n, anc) } : null)) : null;
  // OWN focus: a focus state the component's stylesheet draws, or its own
  // native control. A focus CONTRACT alone (al-tabs' roving focus) is the
  // component managing focus for nested controls that draw the indicator —
  // own only when nothing nested is focusable.
  const focusEvidence = states.has('focus') || (interactive && NATIVE_FOCUSABLE.has(interactive.tag)) || (!!a11y.focus && !nestedFocusableAny);

  const spec = {};
  const evidence = {};
  const withheld = [];
  if (element) {
    spec.semanticElement = element;
    evidence.semanticElement = control ? `measured default render: ${control.rule}` : 'contract semantics.element (measured host-rendered root)';
  }
  if (contract?.semantics?.role) {
    spec.role = contract.semantics.role;
    evidence.role = 'contract semantics.role';
  } else {
    withheld.push({ field: 'role', reason: 'contract semantics.role is null — no live accessibility-tree read records it; not guessed from template source' });
  }
  const nestedFocusable = !focusEvidence ? nestedFocusableAny : null;
  if (focusEvidence) {
    spec.focusVisible = true;
    evidence.focusVisible = [states.has('focus') && 'contract states include focus', a11y.focus && 'contract a11y.focus', interactive && `native <${interactive.tag}>`].filter(Boolean).join('; ');
  } else if (nestedFocusable) {
    // Focus is drawn by a nested component (al-menu-item's <al-link>): neither
    // true (this set need not carry a Focus variant) nor false (the critical
    // "design has a focus variant but code does not" would then misfire).
    withheld.push({ field: 'focusVisible', reason: `focus is delegated to a nested component's <${nestedFocusable.node.tag}> (al-c-${nestedFocusable.owner ?? '?'}), compared on that component's own set` });
  } else if (row && !keyboard.length) {
    spec.focusVisible = false;
    evidence.focusVisible = 'nothing in the measured render is focusable, and the contract has no focus state, focus contract or keyboard contract';
  }
  const disabledProp = has('isDisabled', 'disabled', 'isAriaDisabled');
  if (disabledProp || states.has('disabled')) {
    spec.supportsDisabled = true;
    evidence.supportsDisabled = disabledProp ? `prop ${disabledProp}` : 'contract states include disabled';
  } else {
    withheld.push({ field: 'supportsDisabled', reason: 'only asserted on positive evidence (the tool\'s own convention); absence of a disabled prop is not sent as false' });
  }
  const errorProp = has('isError', 'error', 'isInvalid', 'invalid');
  if (errorProp) {
    spec.supportsError = true;
    evidence.supportsError = `prop ${errorProp}`;
  } else {
    withheld.push({ field: 'supportsError', reason: 'only asserted on positive evidence; the tool reads any variant named /error|invalid|danger/ (a Danger tone included) as an error state' });
  }
  const requiredProp = has('isRequired', 'required');
  if (requiredProp) {
    spec.ariaRequired = true;
    evidence.ariaRequired = `prop ${requiredProp} (a capability the design must express, not the default render's state)`;
  }
  if (keyboard.length) {
    spec.keyboardInteractions = keyboard;
    evidence.keyboardInteractions = 'contract a11y.keyboard (transcribed from the component\'s own key handling; native activation is not listed)';
  }
  if (measured?.contrast) {
    const c = measured.contrast;
    if (c.ratio >= WCAG.TEXT || !c.large) {
      spec.contrastRatio = c.ratio;
      evidence.contrastRatio = `measured "${c.text}" ${c.foreground} on ${c.ground}`;
    } else {
      withheld.push({ field: 'contrastRatio', reason: `large text (${c.ratio}:1 meets the 3:1 WCAG 1.4.3 large-text threshold); the tool applies 4.5:1 to every ratio` });
    }
  }

  // Overlay a figma_scan_code_accessibility(mapToCodeSpec) result: it fills
  // fields the derivation left empty and NEVER overrides a contract/measured
  // fact; every disagreement is recorded.
  const scanDisagreements = [];
  if (scan) {
    for (const [k, v] of Object.entries(scan)) {
      if (v === undefined || v === null) continue;
      if (spec[k] === undefined) {
        spec[k] = v;
        evidence[k] = 'figma_scan_code_accessibility (mapToCodeSpec)';
      } else if (JSON.stringify(spec[k]) !== JSON.stringify(v)) {
        scanDisagreements.push({ field: k, derived: spec[k], scan: v });
      }
    }
  }
  return { spec, evidence, withheld, interactiveTag: interactive?.tag ?? null, scanDisagreements };
}

// ── metadata ─────────────────────────────────────────────────────────────

/** The set descriptions build-metadata-ops.mjs writes to Figma, by tag — run
 * as a subprocess into a temp dir so there is ONE description builder. */
function loadSetDescriptions(project) {
  const script = join(REPO_ROOT, 'scripts', 'contracts', 'figma', 'build-metadata-ops.mjs');
  if (!existsSync(script)) return { ok: false, error: 'scripts/contracts/figma/build-metadata-ops.mjs not found', byTag: new Map() };
  const tmp = mkdtempSync(join(tmpdir(), 'design-parity-meta-'));
  try {
    const out = join(tmp, 'metadata-ops.json');
    const r = spawnSync(process.execPath, [script, '--project', project.id, '--out', out], { cwd: REPO_ROOT, encoding: 'utf8' });
    if (r.status !== 0 || !existsSync(out)) {
      return { ok: false, error: `build-metadata-ops exited ${r.status}: ${(r.stderr || r.stdout || '').trim().split('\n').slice(-1)[0] ?? ''}`, byTag: new Map() };
    }
    const payload = readJson(out);
    return { ok: true, error: null, byTag: new Map((payload.sets ?? []).map((s) => [s.tag, s.description])) };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ── one spec ─────────────────────────────────────────────────────────────

function buildSpec({ tag, project, inputs, descriptions, scans, includeUsedTokens, packageVersion }) {
  const degradations = [];
  const contractPath = join(inputs.contractsDir, `${tag}.contract.json`);
  const contract = existsSync(contractPath) ? readJson(contractPath) : null;
  if (!contract) degradations.push({ code: 'no-contract', detail: `${rel(contractPath)} does not exist — CEM-only spec (seed it: pnpm run contracts:seed${project.isDefault ? '' : ` --project ${project.id}`})` });

  const cemHit = cemRecordFor(tag, project, inputs);
  const cem = cemHit?.record ?? null;
  if (!cem) degradations.push({ code: 'no-cem-record', detail: `${tag} is not in the project's CEM` });

  const entry = inputs.manifest.components?.[tag] ?? {};
  const figmaContract = entry.figmaContract ?? null;
  const setName = entry.figma?.name ?? null;
  const setNodeId = entry.figma?.nodeId ?? null;
  const fileUrl = project.resolved.figmaUrlBase;

  const planEntry = planEntryFor(tag, cemHit?.origin ?? 'base');
  const defaultCase = defaultCaseOf(planEntry);
  let row = measuredRowFor(inputs.measured, tag, defaultCase?.id);
  let caseSource = 'plan.mjs (fewest-attribute base case)';
  if (!row && contract?.anatomyCase && inputs.measured) {
    row = measuredRowFor(inputs.measured, tag, contract.anatomyCase);
    if (row) {
      caseSource = 'contract.anatomyCase (plan default case not measured)';
      degradations.push({ code: 'default-case-fallback', detail: `no measured row for the plan default case ${JSON.stringify(defaultCase?.id ?? null)}; sampled the contract's anatomyCase ${JSON.stringify(contract.anatomyCase)} instead — it may not be the omitted-attribute render` });
    }
  }
  if (!planEntry) degradations.push({ code: 'no-plan-entry', detail: `${tag} has no scripts/figma-atoms/plan.mjs entry, so no default case is defined` });
  if (!inputs.measured) degradations.push({ code: 'no-measured-spec', detail: `${rel(inputs.specPath)} is absent — visual/spacing/typography withheld (run scripts/figma-atoms/measure-components.mjs)` });
  else if (!row) degradations.push({ code: 'no-measured-row', detail: `spec-light.json has no default-state row for ${tag} case ${JSON.stringify(defaultCase?.id ?? null)}` });

  const brand = project.brand ?? project.id;
  const darkRow = row ? measuredRowFor(inputs.measuredDark, tag, row.case) : null;
  const measured = row ? measuredSpec({ row, darkRow, tokens: inputs.tokens, brand, defaultCase }) : null;

  const api = buildComponentApi({ contract, cem, figmaContract });
  const scan = scans?.get(tag) ?? null;
  const a11y = buildAccessibility({ tag, contract, cem, row, measured, scan });

  const filePath = cemHit ? rel(join(cemHit.root, cem.modulePath)) : null;
  const metaName = setName ?? contract?.name ?? titleLabel(tag.replace(/^al-/, ''));
  const description = descriptions.byTag.get(tag) ?? null;
  const metadata = {
    name: metaName,
    ...(description ? { description } : {}),
    version: packageVersion ?? undefined,
    tags: [tag, project.id],
  };
  if (!metadata.version) delete metadata.version;

  const defaultVariant = setName ? expectedDefaultVariant({ tag, contract, figmaContract, planEntry, defaultCase, row, measured: inputs.measured }) : null;

  // Usable token facts: the contract's own root/case bindings.
  const tokenPairs = [];
  const caseRoot = (contract?.anatomy?.cases ?? []).find((c) => c.case === (row?.case ?? defaultCase?.id))?.root ?? (contract?.anatomyCase === (row?.case ?? defaultCase?.id) ? contract?.anatomy?.root : null);
  const collect = (node) => {
    if (!node) return;
    for (const [css, b] of Object.entries(node.tokens ?? {})) if (b?.code) tokenPairs.push({ css, code: b.code, figma: b.figma ?? null });
    for (const kid of node.children ?? []) collect(kid);
  };
  collect(caseRoot);
  const usedFigmaTokens = uniq(tokenPairs.map((t) => t.figma).filter(Boolean)).sort();
  // The Figma VARIABLE each compared colour must be bound to — the parity fact
  // the colour-mode decision (2026-11-29) asserts, since a hex is only one
  // mode's resolution of it. Root fill and stroke; text from the first node
  // that carries a `color` token.
  const colorBindings = (() => {
    if (!caseRoot) return null;
    const tok = (node, css) => node?.tokens?.[css]?.figma ?? null;
    const sides = ['border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'].map((k) => tok(caseRoot, k));
    const border = tok(caseRoot, 'border-color') ?? (sides.every((x) => x && x === sides[0]) ? sides[0] : null);
    let textToken = tok(caseRoot, 'color');
    const queue = [...(caseRoot.children ?? [])];
    while (!textToken && queue.length) {
      const n = queue.shift();
      textToken = tok(n, 'color');
      queue.push(...(n.children ?? []));
    }
    return { backgroundColor: tok(caseRoot, 'background-color'), borderColor: border, textColor: textToken };
  })();
  if (!caseRoot && contract?.anatomy) degradations.push({ code: 'no-contract-case-tokens', detail: `the contract has no anatomy case ${JSON.stringify(row?.case ?? defaultCase?.id ?? null)}; token facts are empty (refresh the contract after measuring)` });

  // ── the checks ──
  const checks = [];
  const nonVariantObserved = Object.entries(figmaContract?.props ?? {}).filter(([, d]) => d?.type && d.type !== 'VARIANT').map(([n, d]) => ({ name: n, type: d.type }));
  if (setName) {
    const setSpec = {
      filePath: filePath ?? undefined,
      metadata,
      componentAPI: { props: api.props, events: api.events, slots: api.slots },
      accessibility: a11y.spec,
    };
    if (!setSpec.filePath) delete setSpec.filePath;
    const anticipated = [];
    for (const p of nonVariantObserved) {
      anticipated.push({ category: 'componentAPI', property: `prop:${p.name}`, severity: 'info', kind: 'tool-limitation', reason: `REST keys non-VARIANT properties as "${p.name}#<id>" and the tool's componentAPI pass does not strip the suffix, so this ${p.type} property can never pair with code (pairing recorded in facts.componentAPI.nonVariant)` });
    }
    const verdict = toolSemanticVerdict(setName, a11y.spec.semanticElement, a11y.spec.role);
    if (verdict) anticipated.push({ category: 'accessibility', property: 'semanticElement', severity: 'major', kind: 'tool-heuristic', reason: `${verdict}; measured truth: ${a11y.evidence.semanticElement}` });
    if (a11y.spec.keyboardInteractions?.length && !/keyboard/i.test(description ?? '')) {
      anticipated.push({ category: 'accessibility', property: 'keyboardInteractions', severity: 'info', kind: 'wording', reason: 'the tool looks for the literal word "keyboard" in the set description; the build-metadata-ops description lists keys as "- key …" lines without it' });
    }
    const withheld = [
      { field: 'visual/spacing/typography', reason: 'on a COMPONENT_SET the tool compares these against children[0], an arbitrary variant — sent on the default-variant check instead' },
      { field: 'accessibility.renderedSize', reason: 'compared against the node bbox; the SET bbox is the whole variant grid — sent on the default-variant check instead' },
      { field: 'tokens', reason: 'set-wide enrichment walks every variant; token coverage is sent on the default-variant check' },
      ...a11y.withheld.map((w) => ({ ...w, field: `accessibility.${w.field}` })),
      ...(description ? [] : [{ field: 'metadata.description', reason: descriptions.ok ? 'build-metadata-ops emits a description only for a set with a pinned nodeId' : `build-metadata-ops unavailable: ${descriptions.error}` }]),
      ...(api.stateAxis?.unmeasuredContractStates?.length
        ? [{
            field: 'componentAPI.props.State',
            reason:
              `contract states [${api.stateAxis.unmeasuredContractStates.join(', ')}] are not asserted: no measured override ` +
              '(anatomy.stateOverrides) shows a visible change and the canvas carries no such option — the contract\'s ' +
              'authored-state scan also counts ::slotted() rules and rules that only remove the outline',
          }]
        : []),
    ];
    checks.push({
      id: 'set',
      target: setNodeId ? { kind: 'COMPONENT_SET', nodeId: setNodeId } : { kind: 'COMPONENT_SET', nodeId: null, resolveBy: 'name', setName },
      ready: !!setNodeId,
      compares: ['componentAPI', 'accessibility (role, semantic element, focus/disabled/error variants, keyboard, contrast)', 'naming', 'metadata (description)'],
      args: { fileUrl, nodeId: setNodeId, codeSpec: setSpec, canonicalSource: 'code', enrich: false },
      withheld,
      anticipated,
    });

    if (measured) {
      const variantSpec = {
        ...(filePath ? { filePath } : {}),
        metadata: { name: metaName },
        visual: measured.visual,
        spacing: measured.spacing,
        ...(Object.keys(measured.typography).length ? { typography: measured.typography } : {}),
        tokens: { tokenPrefix: '--al-', ...(includeUsedTokens && usedFigmaTokens.length ? { usedTokens: usedFigmaTokens } : {}) },
      };
      const vWithheld = [...measured.withheld];
      const interactiveTarget = !!a11y.interactiveTag || a11y.spec.focusVisible === true;
      if (interactiveTarget && measured.facts.heightComparable) variantSpec.accessibility = { renderedSize: measured.facts.box };
      else if (interactiveTarget) vWithheld.push({ field: 'accessibility.renderedSize', reason: 'a composite whose size is its sample content\'s — its targets are the nested controls, checked on their own sets' });
      else vWithheld.push({ field: 'accessibility.renderedSize', reason: 'not an interactive target — the tool\'s WCAG 2.5.8 24x24 rule would misfire on a non-interactive part' });
      if (!includeUsedTokens) vWithheld.push({ field: 'tokens.usedTokens', reason: 'figma-console-mcp 2.4.1 enrichment never resolves variable NAMES (getFileDataForEnrichment hands back an empty variables map), so every bound variable reads as its VariableID and the cross-reference can only report false misses — kept in facts.tokens; --include-used-tokens sends them' });
      const unresolved = defaultVariant?.unresolved ?? [];
      checks.push({
        id: 'default-variant',
        target: {
          kind: 'COMPONENT',
          nodeId: null,
          resolveBy: 'variant-name',
          setNodeId,
          setName,
          variantName: defaultVariant?.name ?? null,
          variantProps: defaultVariant?.props ?? {},
          // No observed variant axes (a set mapped by name, never digested):
          // the only defensible pick is the variant Figma itself declares as
          // default — every VARIANT property at its componentPropertyDefinitions
          // defaultValue — and the result must say it was chosen that way.
          ...(defaultVariant?.nameSource === 'no-observed-axes' ? { fallback: 'figma-declared-default' } : {}),
        },
        ready: false,
        compares: ['visual (fill, stroke, radius, opacity)', 'spacing (padding, gap, size, min/max)', 'typography (first direct TEXT child)', 'token coverage + hardcoded design values', 'target size'],
        args: { fileUrl, nodeId: null, codeSpec: variantSpec, canonicalSource: 'code', enrich: true },
        // Colour mode (decision 2026-11-29): a component page renders in its
        // frame's variable mode (Dark today), so the canvas is compared in THAT
        // mode — a design colour equal to the measured Dark value is explained
        // as `mode` below — and the parity FACT is the binding: each colour
        // must be bound to the expected variable, whose Light and Dark values
        // are the two measured renders. `--summarize --canvas` asserts it, and
        // a mode explanation stands only while the binding agrees.
        colorModes: (() => {
          const pickColors = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v));
          const bindings = pickColors(colorBindings);
          return {
            modes: { light: pickColors(measured.facts.light), dark: pickColors(measured.facts.dark) },
            bindings,
            unbound: ['backgroundColor', 'borderColor', 'textColor'].filter((k) => measured.facts.light?.[k] && !bindings[k]),
          };
        })(),
        withheld: vWithheld,
        anticipated: [
          { category: 'typography', property: '*', severity: 'none', kind: 'tool-limitation', reason: 'the tool reads typography from the variant\'s first DIRECT text child only; a label nested in a frame or instance is skipped silently, so "no typography discrepancy" is not proof of a match' },
          ...(variantSpec.accessibility && !('width' in measured.spacing) && measured.facts.textSample
            ? [{ category: 'accessibility', property: 'targetSize', severity: 'major', kind: 'content', reason: `renderedSize carries the width of the measured sample "${measured.facts.textSample}"; a much longer canvas sample can trip the tool's "code renders < 80% of design" rule without any spec difference (the 24x24 WCAG 2.5.8 floor stays meaningful)` }]
            : []),
          ...['backgroundColor', 'borderColor']
            .filter((k) => measured.visual[k] && measured.facts.dark?.[k] && measured.facts.dark[k] !== measured.visual[k])
            .map((k) => ({ category: 'visual', property: k, severity: 'major', kind: 'mode', designValueIfMode: measured.facts.dark[k], reason: `if the design reports ${measured.facts.dark[k]} — the measured DARK value of the same render — the set is resolving its bound variable in Dark (an explicit variable mode on the set or its page): a mode finding, not token drift` })),
        ],
        ...(unresolved.length ? { blocked: `default variant not identifiable: ${unresolved.map((u) => u.axis).join(', ')}` } : {}),
      });
    } else {
      checks.push({ id: 'default-variant', ready: false, blocked: 'no measured default render — visual/spacing/typography cannot be stated', target: null, args: null, withheld: [], anticipated: [] });
    }
  }

  const spec = {
    $comment: `GENERATED by ${GENERATOR} — never hand-edit. Re-run after contracts are refreshed. Each checks[].args is a complete figma_check_design_parity input; a null nodeId is resolved at run time as checks[].target says.`,
    schemaVersion: SCHEMA_VERSION,
    generator: GENERATOR,
    tool: { name: 'figma_check_design_parity', package: 'figma-console-mcp', schemaVersion: inputs.toolVersion },
    project: project.id,
    tag,
    status: !setName ? 'missing-in-figma' : setNodeId ? 'bound' : 'bound-by-name',
    canonicalSource: {
      value: 'code',
      rule: 'Owner adjudication (.altitude/audits/2026-11-25/ADJUDICATION.md): code owns token VALUES, token USAGE and whether a variant/state EXISTS; the canvas owns axis LABELS; UX/a11y disagreements go to best practice. Option labels are therefore spelled the canvas\'s way and only membership is compared.',
    },
    figma: {
      fileUrl,
      setName,
      setNodeId,
      note: entry.note ?? null,
      defaultVariant,
    },
    inputs: {
      contract: contract ? { ...fileStamp(contractPath), version: contract.version ?? null } : { path: rel(contractPath), available: false },
      cem: cemHit ? fileStamp(cemHit.cemPath) : null,
      manifest: fileStamp(inputs.manifestPath),
      measured: { ...fileStamp(inputs.specPath), case: row?.case ?? null, caseSource: row ? caseSource : null },
      measuredDark: { ...fileStamp(inputs.specDarkPath), case: darkRow?.case ?? null },
      plan: { path: 'scripts/figma-atoms/plan.mjs', key: planEntry?.key ?? null, defaultCase: defaultCase?.id ?? null },
    },
    checks,
    facts: {
      code: { filePath, className: cem?.className ?? null, origin: cemHit?.origin ?? null, packageVersion: packageVersion ?? null },
      measured: measured ? { ...measured.facts, contrast: measured.contrast } : null,
      componentAPI: { axes: api.axisFacts, stateAxis: api.stateAxis, nonVariant: api.nonVariant, nonVariantObserved, excluded: api.excluded, unbound: api.unboundNames },
      accessibility: { derived: a11y.spec, evidence: a11y.evidence, interactiveTag: a11y.interactiveTag, contractA11y: contract?.a11y ?? null, scanApplied: !!scan, scanDisagreements: a11y.scanDisagreements },
      tokens: { case: row?.case ?? defaultCase?.id ?? null, bindings: tokenPairs, usedFigmaTokens },
    },
    degradations,
  };
  return spec;
}

// ── validation against the vendored tool schema ──────────────────────────

/** additionalProperties:false wherever properties are declared — the server's
 * zod objects STRIP unknown keys, so an unknown key would vanish silently. */
function strictify(schema) {
  if (Array.isArray(schema)) return schema.map(strictify);
  if (!schema || typeof schema !== 'object') return schema;
  const out = {};
  for (const [k, v] of Object.entries(schema)) out[k] = k === 'properties' ? Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, strictify(pv)])) : strictify(v);
  if (out.properties && out.additionalProperties === undefined) out.additionalProperties = false;
  return out;
}

function makeValidator() {
  const vendored = readJson(SCHEMA_PATH);
  const require = createRequire(import.meta.url);
  const Ajv2020 = require('ajv/dist/2020').default ?? require('ajv/dist/2020');
  const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
  const loose = ajv.compile(vendored.schema);
  const strict = ajv.compile(strictify(vendored.schema));
  return {
    toolVersion: vendored.toolVersion,
    validate(args) {
      const errors = [];
      // A run-time-resolved node id is a placeholder string for validation only.
      const probe = { ...args, nodeId: args.nodeId ?? '0:0' };
      if (!loose(probe)) errors.push(...loose.errors.map((e) => `schema ${e.instancePath || '/'} ${e.message}`));
      if (!strict(probe)) errors.push(...strict.errors.filter((e) => e.keyword === 'additionalProperties').map((e) => `strict ${e.instancePath || '/'} unknown key "${e.params.additionalProperty}" (the tool would strip it)`));
      try {
        new URL(args.fileUrl);
      } catch {
        errors.push(`fileUrl ${JSON.stringify(args.fileUrl)} is not a URL`);
      }
      return uniq(errors);
    },
  };
}

// ── roster + driver ──────────────────────────────────────────────────────

function rosterFor(project, inputs) {
  const tracked = [];
  const skipped = [];
  for (const tag of Object.keys(inputs.manifest.components ?? {}).sort()) {
    const entry = inputs.manifest.components[tag];
    const reason = excludedReasonFor(project.excluded, tag) ?? (entry?.excluded ? entry.note ?? 'manifest entry excluded: true' : null);
    if (reason) skipped.push({ tag, reason: `excluded: ${reason}` });
    else tracked.push(tag);
  }
  const scope = project.library.components ? new Set(project.library.components) : null;
  const known = new Set(Object.keys(inputs.manifest.components ?? {}));
  const cemTags = uniq([...inputs.baseCem.map((c) => c.tag).filter((t) => !scope || scope.has(t)), ...inputs.brandCem.map((c) => c.tag)]).sort();
  const untracked = cemTags
    .filter((t) => !known.has(t) && !excludedReasonFor(project.excluded, t))
    .map((tag) => ({ tag, reason: 'in the CEM but not in the parity manifest — no contract, no Figma mapping. Seed it (pnpm run parity:seed, then contracts:seed) and re-run.' }));
  return { tracked, skipped, untracked };
}

function buildDriver({ project, specs, roster, outDirRel, toolVersion, descriptions }) {
  const resultsDirRel = rel(join(project.resolved.figmaSyncDir, RESULTS_DIR_NAME));
  const runs = [];
  for (const spec of specs) {
    for (const check of spec.checks) {
      runs.push({
        tag: spec.tag,
        check: check.id,
        spec: `${outDirRel}/${spec.tag}.json`,
        ready: !!check.ready,
        nodeId: check.args?.nodeId ?? null,
        saveAs: `${resultsDirRel}/${spec.tag}.${check.id}.json`,
        ...(check.blocked ? { blocked: check.blocked } : {}),
        ...(!check.ready && !check.blocked && check.target ? { resolve: check.target } : {}),
      });
    }
  }
  const count = (f) => runs.filter(f).length;
  return {
    $comment: `GENERATED by ${GENERATOR} — never hand-edit.`,
    schemaVersion: SCHEMA_VERSION,
    generator: GENERATOR,
    project: project.id,
    tool: { name: 'figma_check_design_parity', package: 'figma-console-mcp', schemaVersion: toolVersion },
    fileUrl: project.resolved.figmaUrlBase,
    summary: {
      tracked: roster.tracked.length,
      withSet: specs.filter((s) => s.figma.setName).length,
      boundByNodeId: specs.filter((s) => s.figma.setNodeId).length,
      missingInFigma: specs.filter((s) => !s.figma.setName).length,
      skipped: roster.skipped.length,
      untracked: roster.untracked.length,
      runs: runs.length,
      readyRuns: count((r) => r.ready),
      runsNeedingResolution: count((r) => !r.ready && !r.blocked),
      blockedRuns: count((r) => !!r.blocked),
      setDescriptions: descriptions.ok ? 'build-metadata-ops' : `unavailable: ${descriptions.error}`,
    },
    procedure: [
      `0. node ${GENERATOR} --check${project.isDefault ? '' : ` --project ${project.id}`} must pass (specs current against contracts, CEM, manifest and measurements).`,
      '1. REST ONLY. Every args object carries fileUrl, so figma_check_design_parity never asks the Desktop Bridge for the current file; it reads nodes with the REST API. Do not use plugin-backed tools while another lane holds the write slot.',
      '2. ready runs: call figma_check_design_parity with the spec\'s checks[<check>].args verbatim.',
      '3. resolve.resolveBy "name" (set mapped by name): figma_search_components or figma_get_file_data (REST) -> the COMPONENT_SET named resolve.setName; set args.nodeId; call.',
      '4. resolve.resolveBy "variant-name": figma_get_file_data({ fileUrl, nodeIds: [resolve.setNodeId], depth: 1, verbosity: "summary" }) (REST, no bridge) -> the child whose name is resolve.variantName (order-insensitive "Axis=Value" pairs; when variantName is null, the child whose pairs equal resolve.variantProps). Also compare resolve.variantProps with the set\'s componentPropertyDefinitions defaultValue: a different Figma default variant is itself a parity finding. Set args.nodeId; call.',
      '4b. Colour mode: a component page renders in its frame\'s variable mode (Dark on 2026-11-29). Send args as they are (Light, the code\'s default render); a design colour equal to the check\'s colorModes.modes.dark value is the page\'s mode, not drift — and stands only while the BINDING agrees (step 5).',
      `5. Save each run's raw result at its run.saveAs, then: node ${GENERATOR} --summarize ${resultsDirRel}${project.isDefault ? '' : ` --project ${project.id}`} --summary-out <file> [--canvas <canvas-contracts dir>, default <figmaSyncDir>/canvas-contracts]. Discrepancies matching a check's \`anticipated\` list (tool limitations, the name heuristic, description wording, Dark-mode resolution, sample-content size) are classified as explained; realScore is the tool's formula over the rest. Each default-variant's colorModes.bindings is asserted against the canvas contract of the same variant (bindings, not hex, are the parity fact): a mismatch is a real finding and voids a Dark-mode explanation; a canvas contract of another variant is reported unverified. Refresh contracts:canvas first. Triage the real ones per figma-console-mcp skills/design-code-parity (code is canonical for values/usage/existence, the canvas for labels).`,
      '6. blocked runs: fix the named cause (measure, refresh the contract, or curate the axis) and re-run step 0.',
    ],
    runs,
    skipped: roster.skipped,
    untracked: roster.untracked,
  };
}

// ── main ─────────────────────────────────────────────────────────────────

function stableJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function loadScans(dir) {
  if (!dir) return null;
  const root = resolve(process.cwd(), dir);
  if (!existsSync(root)) throw new Error(`--a11y-scans ${dir}: not found`);
  const out = new Map();
  for (const f of readdirSync(root).filter((x) => x.endsWith('.json')).sort()) {
    const raw = readJson(join(root, f));
    const acc = raw?.codeSpec?.accessibility ?? raw?.accessibility ?? raw;
    if (acc && typeof acc === 'object') out.set(f.replace(/\.json$/, ''), acc);
  }
  return out;
}

function runProject(projectId, opts) {
  const project = resolveProject(projectId);
  const inputs = loadProjectInputs(project);
  const validator = makeValidator();
  inputs.toolVersion = validator.toolVersion;
  const packageVersion = (() => {
    try {
      return readJson(join(project.resolved.libraryRoot, 'package.json')).version ?? null;
    } catch {
      return null;
    }
  })();
  const descriptions = loadSetDescriptions(project);
  const scans = loadScans(opts.scansDir);
  const roster = rosterFor(project, inputs);
  const tags = opts.component ? roster.tracked.filter((t) => t === opts.component) : roster.tracked;
  if (opts.component && !tags.length) throw Object.assign(new Error(`${opts.component} is not a tracked component of "${project.id}"`), { exitCode: 2 });

  const specs = tags.map((tag) => buildSpec({ tag, project, inputs, descriptions, scans, includeUsedTokens: opts.includeUsedTokens, packageVersion }));

  const invalid = [];
  for (const spec of specs) {
    for (const check of spec.checks) {
      if (!check.args) continue;
      const errors = validator.validate(check.args);
      if (errors.length) invalid.push({ tag: spec.tag, check: check.id, errors });
    }
  }

  const outDir = opts.outDir ? resolve(process.cwd(), opts.outDir) : join(project.resolved.figmaSyncDir, SPEC_DIR_NAME);
  const outDirRel = rel(outDir);
  const files = new Map(specs.map((s) => [join(outDir, `${s.tag}.json`), stableJson(s)]));
  if (!opts.component) files.set(join(outDir, 'driver.json'), stableJson(buildDriver({ project, specs, roster, outDirRel, toolVersion: validator.toolVersion, descriptions })));

  return { project, specs, roster, invalid, files, outDir, outDirRel, descriptions };
}

// ── results: anticipated vs real ─────────────────────────────────────────

const SEVERITY_WEIGHT = { critical: 15, major: 8, minor: 3, info: 1 };
const normHexLoose = (h) => String(h ?? '').trim().toUpperCase().replace(/^(#[0-9A-F]{6})FF$/, '$1');

/** The `anticipated` entry a tool discrepancy is explained by, or null. */
function anticipatedFor(disc, check) {
  for (const a of check?.anticipated ?? []) {
    if (a.category !== disc.category) continue;
    if (a.kind === 'tool-limitation' && String(a.property).startsWith('prop:') && String(disc.property).replace(/#.*$/, '') === a.property) return a;
    if ((a.kind === 'tool-heuristic' || a.kind === 'wording') && disc.property === a.property) return a;
    if (a.kind === 'mode' && disc.property === a.property && normHexLoose(disc.designValue) === normHexLoose(a.designValueIfMode)) return a;
    if (a.kind === 'content' && disc.property === 'targetSize' && /significantly smaller/i.test(disc.message ?? '')) return a;
  }
  return null;
}

/** Read one saved figma_check_design_parity result: the raw MCP envelope
 * (`{content:[{type:'text',text}]}`) or the parsed object. */
function readToolResult(path) {
  const raw = readJson(path);
  if (Array.isArray(raw?.content)) {
    const text = raw.content.find((c) => c?.type === 'text')?.text;
    return text ? JSON.parse(text) : null;
  }
  return raw;
}

/** Variant-name pairs, order-insensitive ("A=1, B=2" === "B=2, A=1"). */
const variantKey = (name) =>
  String(name ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .sort()
    .join(', ');

/**
 * The colour-binding assertion (decision 2026-11-29: bindings, not hex, are the
 * parity fact). Reads the canvas contract the build lane extracts
 * (`<canvasDir>/<tag>.canvas.json`, `anatomy` = one variant with its bound
 * variable NAMES) and compares the variant's root fill / stroke and first
 * text fill with `colorModes.bindings`. Only a canvas anatomy of the SAME
 * variant the check targets can assert anything; anything else is
 * `unverified`, with the reason, never a pass.
 */
export function assertColorBindings(check, canvas) {
  const expected = check?.colorModes?.bindings ?? {};
  if (!Object.keys(expected).length) return { status: 'none', reason: 'the spec expects no colour binding (no measured colour token)' };
  if (!canvas) return { status: 'unverified', reason: 'no canvas contract for this set (run contracts:canvas)' };
  const want = check.target?.variantName ?? null;
  if (!want || variantKey(canvas.anatomyCase) !== variantKey(want)) {
    return { status: 'unverified', reason: `the canvas contract records variant "${canvas.anatomyCase ?? '?'}", not the default variant "${want ?? '?'}"` };
  }
  const root = canvas.anatomy ?? {};
  let text = null;
  const queue = [...(root.children ?? [])];
  while (!text && queue.length) {
    const n = queue.shift();
    if (n?.type === 'TEXT') text = n;
    else queue.push(...(n?.children ?? []));
  }
  const live = {
    backgroundColor: root.boundVariables?.['fills[0].color'] ?? null,
    borderColor: root.boundVariables?.['strokes[0].color'] ?? null,
    textColor: text?.boundVariables?.['fills[0].color'] ?? null,
  };
  const results = Object.entries(expected).map(([property, variable]) => ({ property, expected: variable, canvas: live[property], ok: live[property] === variable }));
  return { status: 'asserted', canvasCase: canvas.anatomyCase, results, mismatches: results.filter((r) => !r.ok).length };
}

/**
 * `--summarize <dir>`: classify every saved run (`<dir>/<tag>.<check>.json`)
 * against its spec's `anticipated` list. `realScore` applies the tool's own
 * formula (100 - 15/8/3/1 per critical/major/minor/info) to the UNEXPLAINED
 * discrepancies only — the number a triage should read. A colour explained as
 * the page's Dark mode stays explained only while its BINDING is the expected
 * variable (assertColorBindings, from `canvasDir`); a binding that disagrees
 * is a real finding of its own.
 */
function summarizeResults({ project, resultsDir, specsDir, canvasDir = null }) {
  const runs = [];
  for (const f of readdirSync(resultsDir).filter((x) => /^[a-z0-9-]+\.(set|default-variant)\.json$/.test(x)).sort()) {
    const [, tag, checkId] = /^([a-z0-9-]+)\.(set|default-variant)\.json$/.exec(f);
    const specPath = join(specsDir, `${tag}.json`);
    const spec = existsSync(specPath) ? readJson(specPath) : null;
    const check = spec?.checks?.find((c) => c.id === checkId) ?? null;
    const result = readToolResult(join(resultsDir, f));
    if (!result || !Array.isArray(result.discrepancies)) {
      runs.push({ tag, check: checkId, error: result?.error ?? 'no discrepancies array in the saved result' });
      continue;
    }
    const real = [];
    const explained = [];
    const canvasFile = canvasDir ? join(canvasDir, `${tag}.canvas.json`) : null;
    const bindings = check?.colorModes ? assertColorBindings(check, canvasFile && existsSync(canvasFile) ? readJson(canvasFile) : null) : null;
    const bindingOf = (property) => bindings?.results?.find((r) => r.property === property) ?? null;
    for (const d of result.discrepancies) {
      const a = anticipatedFor(d, check);
      const b = a?.kind === 'mode' ? bindingOf(d.property) : null;
      if (a && b && !b.ok) {
        real.push({ severity: d.severity, category: d.category, property: d.property, designValue: d.designValue ?? null, codeValue: d.codeValue ?? null, message: `${d.message} — the Dark value matches, but the canvas binds ${b.canvas ?? 'no variable'}, not ${b.expected}` });
      } else if (a) {
        explained.push({ property: d.property, severity: d.severity, kind: a.kind, ...(a.kind === 'mode' ? { binding: b ? 'asserted' : bindings?.status ?? 'unverified' } : {}) });
      } else {
        real.push({ severity: d.severity, category: d.category, property: d.property, designValue: d.designValue ?? null, codeValue: d.codeValue ?? null, message: d.message });
      }
    }
    for (const r of bindings?.results ?? []) {
      if (r.ok || real.some((d) => d.property === r.property)) continue;
      real.push({ severity: 'major', category: 'tokens', property: `binding:${r.property}`, designValue: r.canvas, codeValue: r.expected, message: `the canvas binds ${r.canvas ?? 'no variable'}; code binds ${r.expected}` });
    }
    const realScore = Math.max(0, 100 - real.reduce((n, d) => n + (SEVERITY_WEIGHT[d.severity] ?? 0), 0));
    runs.push({
      tag,
      check: checkId,
      nodeId: check?.args?.nodeId ?? null,
      toolScore: result.summary?.parityScore ?? null,
      realScore,
      real,
      explained,
      ...(bindings ? { colorBindings: bindings } : {}),
      ...(spec ? {} : { note: 'no spec for this tag — nothing could be explained' }),
    });
  }
  const scored = runs.filter((r) => typeof r.realScore === 'number');
  const mean = (k) => (scored.length ? round2(scored.reduce((n, r) => n + r[k], 0) / scored.length) : null);
  return {
    $comment: `GENERATED by ${GENERATOR} --summarize — classification of saved figma_check_design_parity results against each spec's anticipated list.`,
    project: project.id,
    results: rel(resultsDir),
    runs: scored.length,
    meanToolScore: mean('toolScore'),
    meanRealScore: mean('realScore'),
    realBySeverity: Object.fromEntries(Object.keys(SEVERITY_WEIGHT).map((s) => [s, scored.reduce((n, r) => n + r.real.filter((d) => d.severity === s).length, 0)])),
    explained: scored.reduce((n, r) => n + r.explained.length, 0),
    colorBindings: {
      canvas: canvasDir ? rel(canvasDir) : null,
      asserted: scored.filter((r) => r.colorBindings?.status === 'asserted').length,
      mismatches: scored.reduce((n, r) => n + (r.colorBindings?.mismatches ?? 0), 0),
      unverified: scored.filter((r) => r.colorBindings?.status === 'unverified').length,
    },
    detail: runs,
  };
}

/** Deterministic, offline assertions over the derivation rules that are easy
 * to break silently. `--self-test`; exit 1 naming each failed case. */
function selfTest() {
  const failures = [];
  const ok = (cond, name) => {
    if (!cond) failures.push(name);
  };
  const v = makeValidator();
  const args = (codeSpec) => ({ fileUrl: 'https://www.figma.com/design/AbCdEf/', nodeId: '1:2', codeSpec, canonicalSource: 'code', enrich: false });
  ok(v.validate(args({ visual: { backgroundColor: '#FFFFFF' }, spacing: { gap: 8 } })).length === 0, 'validator accepts a valid payload');
  ok(v.validate(args({ spacing: { gap: '8px' } })).some((e) => e.startsWith('schema')), 'validator rejects a wrong type (gap as a string)');
  ok(v.validate(args({ visual: { fill: '#FFF' } })).some((e) => e.includes('unknown key "fill"')), 'strict validator names a key the tool would strip');
  ok(v.validate({ ...args({}), fileUrl: 'not a url' }).some((e) => e.startsWith('fileUrl')), 'validator rejects a non-URL fileUrl');

  const fx = parseShadows('rgba(0, 0, 0, 0.1) 0px 1px 2px 0px, inset 0 0 0 1px #000000');
  ok(fx.length === 2 && fx[0].type === 'DROP_SHADOW' && fx[0].offset.y === 1 && fx[0].blur === 2 && fx[1].type === 'INNER_SHADOW', 'box-shadow list parses (commas inside rgba() are not separators)');
  ok(composite('#00000080', '#FFFFFF') === '#7F7F7F', 'alpha text composites over its ground');
  const tv = new Map([['--al-a', 'var(--al-b)'], ['--al-b', '40px']]);
  ok(resolveLength('var(--al-a)', tv) === 40 && resolveLength('1rem', tv) === 16 && resolveLength('calc(1px + 2px)', tv) === null && resolveLength('50%', tv) === '50%', 'authored lengths resolve through token references');

  ok(toolSemanticVerdict('Button', 'button', undefined) === null, 'tool heuristic: Button/<button> passes');
  ok(!!toolSemanticVerdict('Table', 'table', undefined), 'tool heuristic: "Table" contains "tab" and is predicted to misfire');
  ok(!!toolSemanticVerdict('Toggle', 'input', undefined), 'tool heuristic: "Toggle" matches no branch and is predicted to misfire');

  const tree = { tag: 'div', cls: 'al-c-banner', kids: [{ tag: 'div', cls: 'al-c-banner__body', kids: [{ tag: 'button', cls: 'al-c-link', kids: [] }] }] };
  ok(semanticControl(tree, 'al-banner') === null, "a nested component's control is not the composite's semantics");
  const select = { tag: 'div', cls: 'al-c-select', kids: [{ tag: 'div', cls: 'al-c-input', kids: [{ tag: 'input', cls: 'al-c-input__input', kids: [] }] }] };
  ok(semanticControl(select, 'al-select')?.node?.tag === 'input', 'a form control rendered through a nested component IS the composite control');

  const fc = { props: { State: { type: 'VARIANT', options: ['Default', 'Hover'] }, Size: { type: 'VARIANT', options: ['Md', 'Sm'] } }, variants: ['Size=Md, State=Default', 'Size=Sm, State=Default'] };
  const contract = { props: [{ name: 'size', type: 'enum', values: ['md', 'sm'], bindings: { figma: { kind: 'VARIANT', property: 'Size', options: ['Md', 'Sm'] } } }] };
  const dv = expectedDefaultVariant({ tag: 'al-x', contract, figmaContract: fc, planEntry: { valueNames: {} }, defaultCase: { axisValues: { Size: 'default' } }, row: { root: { cls: 'al-c-x al-c-x--md' } }, measured: null });
  ok(dv.name === 'Size=Md, State=Default' && dv.props.State === 'Default', 'default variant: modifier class -> option, name matched order-insensitively');

  const api = buildComponentApi({
    contract: { props: [{ name: 'variant', type: 'enum', values: ['display-lg', 'sm'], bindings: { figma: { kind: 'VARIANT', property: 'Variant', options: ['Display Lg', 'Sm'] } } }, { name: 'isDisabled', type: 'boolean', bindings: { figma: { kind: 'VARIANT', property: 'State', pairWith: 'State' } } }], states: ['hover'], slots: [{ name: '' }] },
    cem: { attributes: [] },
    figmaContract: { props: { Variant: { type: 'VARIANT', options: ['Display Lg', 'Sm'] }, State: { type: 'VARIANT', options: ['Default', 'Disabled', 'Hover'] } } },
  });
  const variant = api.props.find((p) => p.name === 'Variant');
  const state = api.props.find((p) => p.name === 'State');
  ok(variant?.values?.join('|') === 'Display Lg|Sm', 'enum values are spelled the canvas way (display-lg -> "Display Lg")');
  ok(state?.values?.join('|') === 'Default|Hover|Disabled', 'State axis = Default + contract states + attribute states, in STATE_ORDER');
  ok(api.slots.join() === 'default', 'the unnamed slot is reported as "default"');

  const check = { anticipated: [{ category: 'componentAPI', property: 'prop:Show Text', kind: 'tool-limitation' }, { category: 'visual', property: 'backgroundColor', kind: 'mode', designValueIfMode: '#8EA6FF' }] };
  ok(anticipatedFor({ category: 'componentAPI', property: 'prop:Show Text#3700:134' }, check)?.kind === 'tool-limitation', 'a "#id"-suffixed REST property key is explained by its anticipated entry');
  ok(anticipatedFor({ category: 'visual', property: 'backgroundColor', designValue: '#8ea6ff' }, check)?.kind === 'mode', 'a design colour equal to the measured DARK value is a mode finding');
  ok(anticipatedFor({ category: 'visual', property: 'backgroundColor', designValue: '#000000' }, check) === null, 'any other design colour stays a real discrepancy');

  // Review 2026-11-29 §4: a contract state nothing MEASURED is never asserted.
  const api2 = buildComponentApi({
    contract: { props: [], states: ['hover', 'focus'], anatomy: { stateOverrides: { focus: {} } }, slots: [] },
    cem: { attributes: [] },
    figmaContract: { props: { Variant: { type: 'VARIANT', options: ['A'] } } },
  });
  ok(api2.props.find((p) => p.name === 'State')?.values?.join('|') === 'Default|Focus', 'State axis keeps a measured contract state and drops an unmeasured one');
  ok(api2.stateAxis?.unmeasuredContractStates?.join() === 'hover', '...and names the unmeasured one');
  const api3 = buildComponentApi({ contract: { props: [], states: ['hover'], slots: [] }, cem: { attributes: [] }, figmaContract: { props: {} } });
  ok(!api3.props.some((p) => p.name === 'State') && api3.stateAxis?.unmeasuredContractStates?.join() === 'hover', 'a contract whose only state is unmeasured gets no State axis, and says why');

  // A boolean that defaults to TRUE: the omitted-attribute default case IS its true option.
  const tip = expectedDefaultVariant({
    tag: 'al-tip',
    contract: { props: [{ name: 'hasArrow', type: 'boolean', default: 'true', bindings: { code: { attribute: 'hasArrow' }, figma: { kind: 'VARIANT', property: 'Arrow', options: ['No', 'Yes'] } } }] },
    figmaContract: { props: { Arrow: { type: 'VARIANT', options: ['No', 'Yes'] } }, variants: ['Arrow=No', 'Arrow=Yes'] },
    planEntry: { valueNames: {} },
    defaultCase: { axisValues: { Arrow: 'no' }, attrs: {} },
    row: { root: { cls: 'al-c-tip' } },
    measured: null,
  });
  ok(tip.props.Arrow === 'Yes' && tip.sources.Arrow.startsWith('boolean-default-true'), 'a default-true boolean renders its TRUE option when the default case omits it (al-tooltip Arrow=Yes)');

  // Colour mode (decision 2026-11-29): bindings, not hex, are the parity fact.
  const vcheck = {
    id: 'default-variant',
    target: { variantName: 'Size=Md, State=Default' },
    anticipated: [{ category: 'visual', property: 'backgroundColor', kind: 'mode', designValueIfMode: '#8EA6FF' }],
    colorModes: { modes: { light: { backgroundColor: '#2E5CE6' }, dark: { backgroundColor: '#8EA6FF' } }, bindings: { backgroundColor: 'theme/color/background/primary-default', textColor: 'theme/color/content/primary-weak' } },
  };
  const canvasOk = {
    anatomyCase: 'State=Default, Size=Md',
    anatomy: { boundVariables: { 'fills[0].color': 'theme/color/background/primary-default' }, children: [{ type: 'INSTANCE', children: [] }, { type: 'TEXT', boundVariables: { 'fills[0].color': 'theme/color/content/primary-weak' } }] },
  };
  const canvasBad = { ...canvasOk, anatomy: { ...canvasOk.anatomy, boundVariables: { 'fills[0].color': 'theme/color/background/neutral-strong' } } };
  ok(assertColorBindings(vcheck, canvasOk).status === 'asserted' && assertColorBindings(vcheck, canvasOk).mismatches === 0, 'colour bindings: the same variables on the same variant assert clean (variant name order-insensitive)');
  ok(assertColorBindings(vcheck, canvasBad).mismatches === 1, 'colour bindings: another variable is a mismatch');
  ok(assertColorBindings(vcheck, { ...canvasOk, anatomyCase: 'State=Hover, Size=Md' }).status === 'unverified', 'colour bindings: a canvas contract of another variant is unverified, never a pass');
  ok(assertColorBindings(vcheck, null).status === 'unverified', 'colour bindings: no canvas contract is unverified');
  const tmp = mkdtempSync(join(tmpdir(), 'dps-selftest-'));
  try {
    for (const d of ['results', 'specs', 'canvas']) mkdirSync(join(tmp, d));
    writeFileSync(join(tmp, 'specs', 'al-x.json'), JSON.stringify({ tag: 'al-x', checks: [vcheck] }));
    writeFileSync(join(tmp, 'results', 'al-x.default-variant.json'), JSON.stringify({ summary: { parityScore: 92 }, discrepancies: [{ category: 'visual', property: 'backgroundColor', severity: 'major', designValue: '#8EA6FF', codeValue: '#2E5CE6', message: 'fill differs' }] }));
    const summarize = (canvas) => {
      writeFileSync(join(tmp, 'canvas', 'al-x.canvas.json'), JSON.stringify(canvas));
      return summarizeResults({ project: { id: 'fixture' }, resultsDir: join(tmp, 'results'), specsDir: join(tmp, 'specs'), canvasDir: join(tmp, 'canvas') }).detail[0];
    };
    const good = summarize(canvasOk);
    ok(good.real.length === 0 && good.explained[0]?.kind === 'mode' && good.explained[0].binding === 'asserted', 'summarize: a Dark-mode colour with the right binding stays explained, binding asserted');
    const bad = summarize(canvasBad);
    ok(bad.real.some((d) => d.property === 'backgroundColor' && /canvas binds theme\/color\/background\/neutral-strong/.test(d.message)) && !bad.explained.length, 'summarize: a Dark-mode explanation is VOIDED when the canvas binds another variable');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  if (failures.length) {
    console.error(`[design-parity-specs] --self-test: ${failures.length} failure(s):\n  - ${failures.join('\n  - ')}`);
    return 1;
  }
  console.log('[design-parity-specs] --self-test: all cases pass.');
  return 0;
}

function main() {
  if (hasFlag('--help')) {
    const lines = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
    console.log(lines.slice(1, lines.findIndex((l) => l.trim() === '*/') + 1).join('\n'));
    return 0;
  }
  if (hasFlag('--self-test')) return selfTest();
  const summarizeDir = argOf('--summarize');
  if (summarizeDir) {
    const project = resolveProject(null);
    const resultsDir = resolve(process.cwd(), summarizeDir);
    if (!existsSync(resultsDir)) throw Object.assign(new Error(`--summarize ${summarizeDir}: not found`), { exitCode: 2 });
    const specsDir = argOf('--out') ? resolve(process.cwd(), argOf('--out')) : join(project.resolved.figmaSyncDir, SPEC_DIR_NAME);
    const canvasArg = argOf('--canvas');
    const canvasDir = canvasArg ? resolve(process.cwd(), canvasArg) : join(project.resolved.figmaSyncDir, 'canvas-contracts');
    const summary = summarizeResults({ project, resultsDir, specsDir, canvasDir: existsSync(canvasDir) ? canvasDir : null });
    const outFile = argOf('--summary-out');
    if (outFile) writeFileSync(resolve(process.cwd(), outFile), stableJson(summary));
    for (const r of summary.detail) {
      if (r.error) console.log(`${r.tag.padEnd(22)} ${r.check.padEnd(16)} ERROR ${r.error}`);
      else console.log(`${r.tag.padEnd(22)} ${r.check.padEnd(16)} tool ${String(r.toolScore).padStart(3)}  real ${String(r.realScore).padStart(3)}  ${r.real.map((d) => `${d.severity}:${d.property}`).join(', ') || '—'}`);
    }
    console.log(`[design-parity-specs] ${summary.runs} run(s): mean tool score ${summary.meanToolScore}, mean real score ${summary.meanRealScore}; ${summary.explained} discrepancy(ies) explained by anticipated tool limitations; real ${JSON.stringify(summary.realBySeverity)}${outFile ? ` -> ${outFile}` : ''}`);
    return 0;
  }
  const opts = {
    check: hasFlag('--check'),
    print: hasFlag('--print'),
    component: argOf('--component'),
    scansDir: argOf('--a11y-scans'),
    includeUsedTokens: hasFlag('--include-used-tokens'),
    outDir: argOf('--out'),
  };
  const projects = hasFlag('--all-projects') ? listProjectIds() : [null];
  let failed = false;

  for (const pid of projects) {
    const result = runProject(pid, opts);
    const { project, specs, roster, invalid, files, outDir, outDirRel, descriptions } = result;
    const tag = `[design-parity-specs] ${project.id}`;

    for (const bad of invalid) {
      failed = true;
      console.error(`${tag} INVALID ${bad.tag} (${bad.check}): ${bad.errors.join('; ')}`);
    }
    if (!descriptions.ok) console.warn(`${tag} set descriptions unavailable — ${descriptions.error} (metadata.description withheld, named per spec)`);

    if (opts.check) {
      const stale = [];
      for (const [path, body] of files) {
        if (!existsSync(path)) stale.push(`missing ${rel(path)}`);
        else if (readFileSync(path, 'utf8') !== body) stale.push(`stale ${rel(path)}`);
      }
      if (!opts.component && existsSync(outDir)) {
        for (const f of readdirSync(outDir).filter((x) => x.endsWith('.json'))) {
          if (!files.has(join(outDir, f))) stale.push(`orphan ${outDirRel}/${f}`);
        }
      }
      if (stale.length) {
        failed = true;
        console.error(`${tag} --check: ${stale.length} file(s) out of date:\n  ${stale.slice(0, 40).join('\n  ')}${stale.length > 40 ? `\n  … ${stale.length - 40} more` : ''}\n  Regenerate: node ${GENERATOR}${project.isDefault ? '' : ` --project ${project.id}`}`);
      } else {
        console.log(`${tag} --check: ${files.size} file(s) current; ${invalid.length ? `${invalid.length} INVALID payload(s)` : 'every payload valid against the vendored tool schema'}.`);
      }
      continue;
    }

    if (opts.print && opts.component) {
      process.stdout.write(files.values().next().value);
      continue;
    }
    if (invalid.length) {
      // Never hand the driver a payload the tool would reject or silently strip.
      console.error(`${tag}: refused to write — ${invalid.length} payload(s) fail the vendored tool schema (named above).`);
      continue;
    }

    mkdirSync(outDir, { recursive: true });
    for (const [path, body] of files) writeFileSync(path, body);
    if (!opts.component && !opts.outDir) {
      // Orphans from a component that left the roster are removed — this
      // directory is wholly owned by this generator.
      for (const f of readdirSync(outDir).filter((x) => x.endsWith('.json'))) if (!files.has(join(outDir, f))) rmSync(join(outDir, f));
    }
    const runs = specs.flatMap((s) => s.checks);
    console.log(
      `${tag}: ${specs.length} spec(s) -> ${outDirRel}/ ` +
        `(${specs.filter((s) => s.figma.setName).length} with a Figma set, ${specs.filter((s) => !s.figma.setName).length} missing in Figma; ` +
        `${runs.filter((c) => c.ready).length} ready run(s), ${runs.filter((c) => !c.ready && !c.blocked).length} to resolve by name, ${runs.filter((c) => c.blocked).length} blocked; ` +
        `${roster.skipped.length} excluded, ${roster.untracked.length} untracked; ` +
        `${specs.reduce((n, s) => n + s.degradations.length, 0)} named degradation(s))`,
    );
  }
  return failed ? 1 : 0;
}

if (resolve(process.argv[1] ?? '') === resolve(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(`[design-parity-specs] ${err.message}`);
    process.exitCode = err.exitCode ?? 2;
  }
}

export { buildSpec, buildComponentApi, expectedDefaultVariant, measuredSpec, strictify, parseShadows, toolSemanticVerdict };
