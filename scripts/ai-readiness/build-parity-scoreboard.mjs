#!/usr/bin/env node
/**
 * build-parity-scoreboard.mjs — every remaining Figma <-> code parity doubt as
 * a number we can hill-climb.
 *
 * One rerunnable, deterministic command aggregates what is on disk into a
 * scoreboard JSON and a one-screen markdown: each metric with its target, its
 * status (PASS / OPEN / NOT MEASURED / WAIVED), a continuous 0..1 score, and an
 * overall readiness number. Targets, group weights and every ACCEPTED item live
 * in `.altitude/ai-readiness/parity-scoreboard.config.json`; the rules live in
 * `lib/parity-scoreboard.mjs`. A missing input is NOT MEASURED and scores 0,
 * never a pass; a target met on partial input stays OPEN.
 *
 * WHAT IT MEASURES (groups a..j)
 *   a  computeParity statuses (libs/altitude-mcp/src/lib/parity.mjs)       repo
 *   b  contract-diff disagreements (scripts/contracts/diff-contracts.mjs)   repo
 *   c  figma_check_library_parity summary                                  input
 *   d  figma_audit_design_system_report category scores                    input
 *   e  figma_audit_component_accessibility + figma_lint_design per set     input
 *   f  Code Connect: parse (dry run), mapped (audit), published            input
 *   g  variables: codeSyntax.WEB present + correct (token-map.mjs), descriptions,
 *      token value drift (check-figma-drift.mjs on a figma_export_tokens capture)
 *   h  sets: description, docs link, annotations, dev resources            input
 *   i  CEM descriptions + member docs, guidance YAML, React wrappers + event
 *      parity (repo), gates pass/fail (input: run-gates --json)
 *   j  figma_audit_adherence / figma_audit_code_adherence per dashboard     input
 *
 * INPUTS CONTRACT — tool outputs saved as JSON under the inputs dir
 * (default .altitude/figma-sync/scoreboard-inputs/, override with --inputs).
 * Save the tool's raw result: the MCP `{ content: [{ type: 'text', text }] }`,
 * a `{ isError, text }` capture, or the bare JSON all work. An error result is
 * NOT MEASURED, not data.
 *
 *   library-parity.json           figma_check_library_parity { manifestPath: <CEM>,
 *                                   contractsDir: .altitude/contracts/altitude, classPrefixes: ["AL"] }
 *                                   (includeLocal default true; REST-only runs are partial)
 *   design-system-report.json     figma_audit_design_system_report { format: "full", forceRefresh: true }
 *     or design-system-report.txt   the default summary text
 *   component-accessibility/*.json figma_audit_component_accessibility { nodeId: <set> }, one per set
 *   lint/*.json                   figma_lint_design { nodeId: <set> }, one per set
 *   code-connect-audit.json       figma_audit_code_connect
 *   code-connect-dry-run.json     figma_publish_code_connect { dryRun: true }, or the real CLI's parse:
 *                                   pnpm run code-connect:parse -- --json-out <inputs>/code-connect-dry-run.json
 *   code-connect-publish.json     figma_publish_code_connect real publish result (WC label)
 *   variables.json                figma_get_variables { format: "full" } or { variables: [...] }
 *                                   (each with name, codeSyntax, description); counts-only is partial.
 *                                   The variable plan's inventory works too, rendered WITH descriptions:
 *                                   .altitude/token-sync/out/inventory.descriptions.js (inventory.js carries
 *                                   description hashes only, which read as unknown, never as empty).
 *                                   codeSyntax is judged against the tracked .altitude/token-sync/
 *                                   variable-sync-plan.json: WEB null there = none expected
 *   tokens-export.json            figma_export_tokens (DTCG); fed to scripts/check-figma-drift.mjs
 *   set-metadata.json             { fileKey, sets: [{ nodeId, name, description, documentationLinks,
 *                                   annotations: [{ categoryId, categoryName }], devResources: [url] | null }] }
 *                                   (a note with a categoryId but no name is an UNKNOWN category: never passing)
 *                                   = figma_execute of `node scripts/ai-readiness/snippets/collect-set-metadata.mjs`
 *   annotations/*.json            figma_get_annotations { nodeId: <set> } (overrides set-metadata, unless it
 *                                   names no category — figma-console-mcp 2.4.1 — and set-metadata does)
 *   dev-resources.json            figma_manage_dev_resources { action: "list", nodeIds } (overrides)
 *   adherence/<dashboard>.json    figma_audit_adherence { nodeId: <composition frame> }
 *   code-adherence/<dashboard>.json figma_audit_code_adherence (on the @southleft/al-react rendition:
 *                                   the tool counts components from JSX imports only)
 *   gates-run.json                node scripts/run-gates.mjs --tier fast --json
 *   provenance.json               optional { "<input id>": { tool, args, capturedAt, fileKey,
 *                                   figmaSource, note } }; input ids are the names above
 *                                   (component-a11y, lint, ds-report, adherence:<id>, ...)
 *
 * FILE IDENTITY. A Figma-sourced input must name the file it was read from
 * (provenance fileKey, or a fileKey the tool output carries). A different file
 * is rejected (NOT MEASURED); an unrecorded one is partial (cannot PASS).
 *
 * Usage:
 *   node scripts/ai-readiness/build-parity-scoreboard.mjs                 # write tracked outputs
 *   node scripts/ai-readiness/build-parity-scoreboard.mjs --check         # regenerate + compare, write nothing
 *   node scripts/ai-readiness/build-parity-scoreboard.mjs --inputs <dir> --json-out <f> --md-out <f>
 *   node scripts/ai-readiness/build-parity-scoreboard.mjs --baseline <old scoreboard.json> --md-out <f>
 *   options: --project <id>  --config <path>  --print  --dry-run  --fail-under <readiness>
 *
 * Writes (default): .altitude/ai-readiness/parity-scoreboard.json and
 *                   .altitude/ai-readiness/PARITY-SCOREBOARD.md
 * `--check` compares everything except the `run` block (time, commit, node).
 * The saved inputs are gitignored live observations (`.altitude/figma-sync/*\/*`),
 * like canvas dumps. Where inputs the tracked board recorded are not on disk (a
 * clone, CI), `--check` verifies what it can re-derive (the repo-derived metrics
 * of groups a, b and i, the config digest, the Figma file) and names every metric
 * it SKIPPED, never a vacuous pass. The markdown is compared only when every
 * recorded input is present.
 *
 * Exit codes: 0 ok · 1 --check found a stale output, or readiness < --fail-under
 *             2 usage error · 3 config missing or invalid
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

import {
  SCHEMA_VERSION,
  STATUS,
  buildA11yLintMetrics,
  buildCodeConnectMetrics,
  buildCodeMetrics,
  buildCompositionMetrics,
  buildContractMetrics,
  buildDsReportMetrics,
  buildLibraryMetrics,
  buildMetadataMetrics,
  buildParityMetrics,
  buildVariableMetrics,
  diffBoards,
  finalize,
  normalizeA11y,
  normalizeAdherence,
  normalizeAnnotations,
  normalizeCodeAdherence,
  normalizeCodeConnectAudit,
  normalizeCodeConnectPublish,
  normalizeDevResources,
  normalizeDsReport,
  normalizeGatesRun,
  normalizeLibraryParity,
  normalizeLint,
  normalizeSetMetadata,
  normalizeTokenDrift,
  normalizeVariables,
  renderMarkdown,
  scoreGroups,
  unwrapToolOutput,
} from './lib/parity-scoreboard.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const GENERATOR = 'scripts/ai-readiness/build-parity-scoreboard.mjs';
const DEFAULTS = {
  config: '.altitude/ai-readiness/parity-scoreboard.config.json',
  inputs: '.altitude/figma-sync/scoreboard-inputs',
  json: '.altitude/ai-readiness/parity-scoreboard.json',
  md: '.altitude/ai-readiness/PARITY-SCOREBOARD.md',
};

// ── argv ────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const VALUE_FLAGS = ['--project', '--inputs', '--json-out', '--md-out', '--config', '--baseline', '--fail-under'];
const BOOL_FLAGS = ['--check', '--print', '--dry-run', '--help', '-h'];
function argOf(flag) {
  const eq = argv.find((a) => a.startsWith(`${flag}=`));
  if (eq) return eq.slice(flag.length + 1);
  const i = argv.indexOf(flag);
  return i > -1 ? argv[i + 1] ?? null : null;
}
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const flag = a.includes('=') ? a.slice(0, a.indexOf('=')) : a;
  if (VALUE_FLAGS.includes(flag)) {
    if (!a.includes('=')) i++;
    continue;
  }
  if (!BOOL_FLAGS.includes(a)) usage(`unknown argument "${a}"`);
}
if (argv.includes('--help') || argv.includes('-h')) usage(null);
function usage(msg) {
  if (msg) console.error(`[scoreboard] ${msg}`);
  console.error('Usage: node scripts/ai-readiness/build-parity-scoreboard.mjs [--check] [--inputs <dir>] [--json-out <f>] [--md-out <f>] [--baseline <json>] [--project <id>] [--config <f>] [--print] [--dry-run] [--fail-under <n>]');
  process.exit(msg ? 2 : 0);
}

const abs = (p) => (isAbsolute(p) ? p : join(ROOT, p));
const rel = (p) => {
  const r = relative(ROOT, p);
  return r.startsWith('..') ? p : r.split('\\').join('/');
};
const CHECK = argv.includes('--check');
const PRINT = argv.includes('--print');
const DRY = argv.includes('--dry-run');
const configPath = abs(argOf('--config') ?? DEFAULTS.config);
const inputsDir = abs(argOf('--inputs') ?? DEFAULTS.inputs);
const jsonOut = abs(argOf('--json-out') ?? DEFAULTS.json);
const mdOut = abs(argOf('--md-out') ?? DEFAULTS.md);
const baselinePath = argOf('--baseline') ? abs(argOf('--baseline')) : null;
const failUnder = argOf('--fail-under') !== null ? Number(argOf('--fail-under')) : null;
if (failUnder !== null && Number.isNaN(failUnder)) usage('--fail-under needs a number');

// ── config (policy) ─────────────────────────────────────────────────────

function loadConfig() {
  if (!existsSync(configPath)) {
    console.error(`[scoreboard] config missing: ${rel(configPath)}`);
    process.exit(3);
  }
  const raw = readFileSync(configPath, 'utf8');
  let cfg;
  try {
    cfg = JSON.parse(raw);
  } catch (e) {
    console.error(`[scoreboard] config is not valid JSON: ${rel(configPath)}: ${e.message}`);
    process.exit(3);
  }
  const problems = [];
  if (!Array.isArray(cfg.groups) || !cfg.groups.length) problems.push('`groups` must be a non-empty array');
  if (!cfg.targets || typeof cfg.targets !== 'object') problems.push('`targets` must be an object');
  for (const [k, t] of Object.entries(cfg.targets ?? {})) {
    if (!['>=', '<=', '=='].includes(t?.op) || typeof t?.value !== 'number') problems.push(`targets.${k} needs { op: ">="|"<="|"==", value: number }`);
  }
  for (const [list, entries] of Object.entries(cfg.accepted ?? {})) {
    for (const e of entries ?? []) if (!e.reason || !e.source) problems.push(`accepted.${list}: every entry needs a reason and a source (${JSON.stringify(e).slice(0, 80)})`);
  }
  for (const [id, w] of Object.entries(cfg.waivers ?? {})) if (!w?.reason) problems.push(`waivers.${id} needs a written reason`);
  if (problems.length) {
    console.error(`[scoreboard] config invalid (${rel(configPath)}):\n  - ${problems.join('\n  - ')}`);
    process.exit(3);
  }
  return { cfg, sha256: createHash('sha256').update(raw).digest('hex') };
}

// ── repo facts ──────────────────────────────────────────────────────────

async function collectParity(projectId) {
  try {
    const { computeParity } = await import(pathToFileURL(join(ROOT, 'libs/altitude-mcp/src/lib/parity.mjs')).href);
    const r = computeParity(projectId);
    return {
      ok: true,
      summary: r.summary,
      scope: { inScope: r.scope.inScope, libraryTotal: r.scope.libraryTotal },
      observation: {
        figmaLastRefreshed: r.observation.figmaLastRefreshed,
        mappedComponents: r.observation.mappedComponents,
        observedComponents: r.observation.observedComponents,
        fileRepointed: r.observation.fileRepointed,
      },
      components: r.components
        .map((c) => ({
          tag: c.tag,
          status: c.status,
          figma: c.figma ? { name: c.figma.name, nodeId: c.figma.nodeId ?? null } : null,
          figmaObserved: Boolean(c.figmaObserved),
          staleObservation: Boolean(c.staleObservation),
        }))
        .sort((a, b) => (a.tag < b.tag ? -1 : 1)),
      figmaOnly: (r.figmaOnly ?? []).map((f) => ({ figma: { name: f.figma?.name ?? null } })),
      fileKey: r.figmaFileId,
      projectName: r.projectName,
      figmaFileName: r.figmaFileName,
    };
  } catch (e) {
    return { ok: false, error: e.message.split('\n')[0] };
  }
}

function runNode(args, extraEnv = {}) {
  const res = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, env: { ...process.env, FORCE_COLOR: '0', ...extraEnv } });
  return res;
}

function collectContractDiff(projectId) {
  const res = runNode([join(ROOT, 'scripts/contracts/diff-contracts.mjs'), '--all', '--json', '--project', projectId], { DS_PROJECT: projectId });
  if (res.status !== 0) return { ok: false, error: `exit ${res.status}: ${(res.stderr || res.stdout || '').trim().split('\n').slice(-1)[0]}` };
  try {
    const rows = JSON.parse(res.stdout);
    if (!Array.isArray(rows)) return { ok: false, error: 'output is not an array' };
    return {
      ok: true,
      results: rows
        .map((r) => ({ tag: r.tag, hasCodeContract: r.hasCodeContract, hasCanvasContract: r.hasCanvasContract, disagreements: r.disagreements ?? [], compared: r.compared ?? {}, source: r.source ?? null }))
        .sort((a, b) => (a.tag < b.tag ? -1 : 1)),
    };
  } catch (e) {
    return { ok: false, error: `unparseable JSON (${e.message})` };
  }
}

const LIFECYCLE = new Set(['render', 'connectedCallback', 'disconnectedCallback', 'adoptedCallback', 'attributeChangedCallback', 'firstUpdated', 'updated', 'willUpdate', 'update', 'shouldUpdate', 'createRenderRoot', 'getUpdateComplete', 'performUpdate', 'scheduleUpdate', 'requestUpdate', 'formResetCallback', 'formDisabledCallback', 'formStateRestoreCallback', 'formAssociatedCallback']);

function collectCem(libraryRoot) {
  const path = join(ROOT, libraryRoot, 'custom-elements.json');
  if (!existsSync(path)) return { ok: false, error: `${rel(path)} missing (build the library)` };
  let cem;
  try {
    cem = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return { ok: false, error: `${rel(path)} unparseable: ${e.message}` };
  }
  const components = [];
  for (const mod of cem.modules ?? []) {
    for (const d of mod.declarations ?? []) {
      if (!d.customElement || !d.tagName || d.deprecated) continue;
      const members = [
        ...(d.attributes ?? []).map((a) => ({ kind: 'attribute', name: a.name ?? '', description: a.description ?? '', type: a.type })),
        ...(d.events ?? []).map((a) => ({ kind: 'event', name: a.name ?? '', description: a.description ?? '', type: a.type })),
        ...(d.slots ?? []).map((a) => ({ kind: 'slot', name: a.name ?? '', description: a.description ?? '', type: null })),
        ...(d.cssParts ?? []).map((a) => ({ kind: 'csspart', name: a.name ?? '', description: a.description ?? '', type: null })),
        ...(d.cssProperties ?? []).map((a) => ({ kind: 'cssproperty', name: a.name ?? '', description: a.description ?? '', type: null })),
        ...(d.members ?? [])
          .filter((m) => m.kind === 'method' && !m.static && !m.inheritedFrom && (!m.privacy || m.privacy === 'public') && !/^[_#]/.test(m.name) && !LIFECYCLE.has(m.name))
          .map((m) => ({ kind: 'method', name: m.name, description: m.description ?? '', type: null })),
      ];
      components.push({ tag: d.tagName, className: d.name, description: d.description ?? '', events: (d.events ?? []).map((e) => e.name).filter(Boolean), members });
    }
  }
  components.sort((a, b) => (a.tag < b.tag ? -1 : 1));
  return { ok: true, components };
}

const GUIDANCE_SECTIONS = ['purpose', 'whenToUse', 'whenNotToUse', 'dos', 'donts', 'accessibility', 'content', 'sources'];
function collectGuidance() {
  const dir = join(ROOT, 'apps/docs/src/content/guidance');
  if (!existsSync(dir)) return { ok: false, error: 'apps/docs/src/content/guidance missing' };
  const files = new Set();
  const complete = new Set();
  const missingKeys = new Map();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml')).sort()) {
    const tag = `al-${f.replace(/\.yaml$/, '')}`;
    const keys = new Set([...readFileSync(join(dir, f), 'utf8').matchAll(/^([A-Za-z]+):/gm)].map((m) => m[1]));
    files.add(tag);
    const missing = GUIDANCE_SECTIONS.filter((k) => !keys.has(k));
    missingKeys.set(tag, missing);
    if (!missing.length) complete.add(tag);
  }
  return { ok: true, files, complete, missingKeys, required: GUIDANCE_SECTIONS };
}

/** The `{ … }` that starts at `open` (a `{`), skipping strings and comments. */
function balanced(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === '/' && src[i + 1] === '/') {
      i = src.indexOf('\n', i);
      if (i < 0) return null;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i = src.indexOf('*/', i + 2) + 1;
      if (i <= 0) return null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      for (i++; i < src.length && src[i] !== ch; i++) if (src[i] === '\\') i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return null;
}
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

function collectReact(cem) {
  const srcDir = join(ROOT, 'libs/al-react/src');
  const indexPath = join(srcDir, 'index.ts');
  if (!existsSync(indexPath)) return { ok: false, error: 'libs/al-react/src/index.ts missing' };
  if (!cem?.ok) return { ok: false, error: 'CEM unavailable (needed to map wrapper classes to tags)' };
  const classToTag = new Map(cem.components.map((c) => [c.className, c.tag]));
  const exported = [...readFileSync(indexPath, 'utf8').matchAll(/export \* from '\.\/components\/([A-Za-z0-9]+)\/index\.js'/g)].map((m) => m[1]).sort();
  const byTag = new Map();
  const unparsed = [];
  for (const name of exported) {
    const dir = join(srcDir, 'components', name);
    if (!existsSync(dir)) {
      unparsed.push(`${name} (directory missing)`);
      continue;
    }
    let found = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.tsx') && !/\.(test|spec|stories)\./.test(x)).sort()) {
      const src = readFileSync(join(dir, f), 'utf8');
      const local = new Map();
      for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'@southleft\/al-web-components\/components\/[^']+'/g)) {
        for (const part of m[1].split(',')) {
          const pm = part.trim().match(/^(?:type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/);
          if (pm) local.set(pm[2] ?? pm[1], pm[1]);
        }
      }
      let idx = 0;
      while ((idx = src.indexOf('createComponent(', idx)) >= 0) {
        const open = src.indexOf('{', idx);
        idx += 16;
        const obj = open >= 0 ? balanced(src, open) : null;
        if (!obj) continue;
        const ec = obj.match(/elementClass:\s*([\w$]+)/);
        const tag = ec ? classToTag.get(local.get(ec[1]) ?? ec[1]) : null;
        if (!tag) continue;
        const ev = obj.indexOf('events:');
        let events = [];
        if (ev >= 0) {
          const block = balanced(obj, obj.indexOf('{', ev));
          if (block) events = [...stripComments(block).matchAll(/:\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
        }
        byTag.set(tag, { events: [...new Set(events)].sort(), file: rel(join(dir, f)) });
        found++;
      }
    }
    if (!found) unparsed.push(name);
  }
  return { ok: true, byTag, unparsed };
}

/**
 * Component sources edited after custom-elements.json was written. Printed, never
 * stored: mtimes are not reproducible across clones, so this cannot be part of a
 * --check'd output. It is still the one thing that makes group i misleading — the
 * CEM metrics describe the CEM, and a stale CEM describes yesterday's code.
 */
function cemStaleness(libraryRoot) {
  const cemPath = join(ROOT, libraryRoot, 'custom-elements.json');
  const compDir = join(ROOT, libraryRoot, 'components');
  if (!existsSync(cemPath) || !existsSync(compDir)) return [];
  const cemTime = statSync(cemPath).mtimeMs;
  const newer = [];
  for (const d of readdirSync(compDir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    for (const f of readdirSync(join(compDir, d.name))) {
      if (!/\.ts$/.test(f) || /\.(stories|test|spec)\.ts$/.test(f)) continue;
      if (statSync(join(compDir, d.name, f)).mtimeMs > cemTime) newer.push(`${d.name}/${f}`);
    }
  }
  return newer.sort();
}

function collectCodeConnectRepo(projectId) {
  const dir = join(ROOT, '.altitude/code-connect', projectId);
  if (!existsSync(dir)) return { ok: false, error: `${rel(dir)} missing` };
  const files = readdirSync(dir).filter((f) => /\.figma\.(ts|tsx|js|jsx)$/.test(f));
  return { ok: true, files: files.length };
}

async function collectTokenMap() {
  try {
    const mod = await import(pathToFileURL(join(ROOT, 'scripts/figma-atoms/token-map.mjs')).href);
    const figmaToCss = {};
    for (const [css, v] of Object.entries(mod.CSS_TO_TOKEN ?? {})) if (v?.figma && !figmaToCss[v.figma]) figmaToCss[v.figma] = `--al-${css}`;
    return { ok: true, figmaToCss, codeTokenCount: Object.keys(mod.CSS_TO_TOKEN ?? {}).length };
  } catch (e) {
    return { ok: false, error: e.message.split('\n')[0] };
  }
}

/**
 * The tracked variable sync plan (scripts/figma-parity/build-variable-sync-plan.mjs):
 * the codeSyntax.WEB each variable SHOULD carry — `var(--al-…)`, a Sass
 * `$al-breakpoint-*`, or none on purpose (null). Repo-derived, so deterministic.
 */
function collectVariablePlan() {
  const rel0 = '.altitude/token-sync/variable-sync-plan.json';
  const file = join(ROOT, rel0);
  if (!existsSync(file)) return { ok: false, error: `${rel0} absent` };
  try {
    const plan = JSON.parse(readFileSync(file, 'utf8'));
    const byName = new Map((plan.variables ?? []).map((v) => [v.name, v.codeSyntax?.WEB ?? null]));
    return { ok: true, file: rel0, byName };
  } catch (e) {
    return { ok: false, error: `${rel0} unreadable: ${e.message.split('\n')[0]}` };
  }
}

// ── saved tool outputs ──────────────────────────────────────────────────

function inputSpecs(cfg) {
  const specs = [
    { id: 'library-parity', files: ['library-parity.json'], figma: true, normalize: normalizeLibraryParity },
    { id: 'ds-report', files: ['design-system-report.json', 'design-system-report.txt'], figma: true, normalize: normalizeDsReport },
    { id: 'component-a11y', dir: 'component-accessibility', figma: true, normalize: normalizeA11y },
    { id: 'lint', dir: 'lint', figma: true, normalize: normalizeLint },
    { id: 'code-connect-audit', files: ['code-connect-audit.json'], figma: true, normalize: normalizeCodeConnectAudit, fileKeyOf: (d) => d.fileKey },
    { id: 'code-connect-dry-run', files: ['code-connect-dry-run.json'], figma: false, normalize: normalizeCodeConnectPublish },
    { id: 'code-connect-publish', files: ['code-connect-publish.json'], figma: true, normalize: normalizeCodeConnectPublish },
    { id: 'variables', files: ['variables.json'], figma: true, normalize: normalizeVariables, fileKeyOf: (d) => d.fileKey },
    { id: 'tokens-export', files: ['tokens-export.json'], figma: true, special: 'token-drift' },
    { id: 'set-metadata', files: ['set-metadata.json'], figma: true, normalize: normalizeSetMetadata, fileKeyOf: (d) => d.fileKey },
    { id: 'annotations', dir: 'annotations', figma: true, normalize: normalizeAnnotations },
    { id: 'dev-resources', files: ['dev-resources.json'], figma: true, normalize: normalizeDevResources },
    { id: 'gates-run', files: ['gates-run.json'], figma: false, normalize: normalizeGatesRun },
  ];
  for (const d of cfg.dashboards ?? []) {
    specs.push({ id: `adherence:${d.id}`, files: [`adherence/${d.id}.json`], figma: true, normalize: normalizeAdherence, fileKeyOf: (x) => x.fileKey });
    specs.push({ id: `code-adherence:${d.id}`, files: [`code-adherence/${d.id}.json`], figma: false, normalize: normalizeCodeAdherence });
  }
  return specs;
}

function readProvenance() {
  const p = join(inputsDir, 'provenance.json');
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return { __invalid: true };
  }
}

function readInput(spec, provenance, project) {
  const base = { id: spec.id, present: false, ok: false, files: 0, sha256: null, provenance: provenance[spec.id] ?? null, fileCheck: null, caveats: [], error: null, data: null, file: null };
  const hash = createHash('sha256');
  if (spec.dir) {
    const dir = join(inputsDir, spec.dir);
    if (!existsSync(dir) || !statSync(dir).isDirectory()) return base;
    const names = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
    if (!names.length) return base;
    const records = [];
    const bad = [];
    for (const n of names) {
      const text = readFileSync(join(dir, n), 'utf8');
      hash.update(`${n}\0${text}\0`);
      const u = unwrapToolOutput(text);
      const norm = u.ok ? spec.normalize(u.data) : { ok: false, error: u.error };
      if (norm.ok) records.push(norm);
      else bad.push(`${n}: ${norm.error}`);
    }
    const out = { ...base, present: true, files: names.length, sha256: hash.digest('hex').slice(0, 16), file: `${spec.dir}/` };
    out.caveats = [...new Set(records.flatMap((r) => r.caveats ?? []))].sort();
    if (bad.length) out.caveats.push(`${bad.length} file(s) unusable: ${bad.slice(0, 5).join('; ')}`);
    if (!records.length) return finishInput({ ...out, ok: false, error: `no usable file in ${spec.dir}/` }, spec, project);
    return finishInput({ ...out, ok: true, data: { records } }, spec, project);
  }
  const name = spec.files.find((f) => existsSync(join(inputsDir, f)));
  if (!name) return base;
  const text = readFileSync(join(inputsDir, name), 'utf8');
  hash.update(text);
  const out = { ...base, present: true, files: 1, sha256: hash.digest('hex').slice(0, 16), file: name };
  if (spec.special === 'token-drift') {
    const res = runNode([join(ROOT, 'scripts/check-figma-drift.mjs'), join(inputsDir, name), '--project', project.id, '--json']);
    try {
      const norm = normalizeTokenDrift(JSON.parse(res.stdout));
      if (!norm.ok) return finishInput({ ...out, error: norm.error }, spec, project);
      return finishInput({ ...out, ok: true, data: norm, caveats: norm.caveats }, spec, project);
    } catch (e) {
      return finishInput({ ...out, error: `check-figma-drift.mjs produced no JSON (exit ${res.status}): ${(res.stderr || '').trim().split('\n').slice(-1)[0] ?? e.message}` }, spec, project);
    }
  }
  const u = unwrapToolOutput(name.endsWith('.txt') ? JSON.stringify(text) : text);
  const norm = u.ok ? spec.normalize(u.data) : { ok: false, error: u.error };
  if (!norm.ok) return finishInput({ ...out, error: norm.error }, spec, project);
  return finishInput({ ...out, ok: true, data: norm, caveats: norm.caveats ?? [] }, spec, project);
}

/** File identity: positive check only. A mismatch rejects the input; unrecorded makes it partial. */
function finishInput(inp, spec, project) {
  if (!spec.figma || !inp.present) return inp;
  const embedded = inp.ok && spec.fileKeyOf ? spec.fileKeyOf(inp.data) : null;
  const recorded = inp.provenance?.fileKey ?? embedded ?? null;
  if (!recorded) {
    return { ...inp, fileCheck: 'unrecorded', caveats: [...inp.caveats, 'partial: Figma file identity unrecorded (add fileKey to provenance.json)'] };
  }
  if (recorded !== project.fileKey) {
    return { ...inp, ok: false, fileCheck: `MISMATCH ${recorded}`, error: `measured against Figma file ${recorded}, but the project file is ${project.fileKey}` };
  }
  return { ...inp, fileCheck: 'verified' };
}

// ── build ───────────────────────────────────────────────────────────────

async function build() {
  const { cfg, sha256: configSha } = loadConfig();
  const { resolveProject } = await import(pathToFileURL(join(ROOT, 'libs/altitude-mcp/src/lib/ds-project.mjs')).href);
  const project = resolveProject(argOf('--project') ?? cfg.project ?? null);
  const projectRec = { id: project.id, name: project.name, fileKey: project.figma.fileKey };

  const parity = await collectParity(project.id);
  const contractDiff = collectContractDiff(project.id);
  const cem = collectCem(project.library?.root ?? 'libs/al-web-components');
  const guidance = collectGuidance();
  const react = collectReact(cem);
  const codeConnectRepo = collectCodeConnectRepo(project.id);
  const tokenMap = await collectTokenMap();
  const variablePlan = collectVariablePlan();

  const provenance = readProvenance();
  const inputs = {};
  for (const spec of inputSpecs(cfg)) inputs[spec.id] = readInput(spec, provenance, projectRec);
  if (provenance.__invalid) for (const inp of Object.values(inputs)) if (inp.present) inp.caveats.push('provenance.json is not valid JSON');

  // The sets groups e and h audit: mapped in the manifest AND known to exist. A mapped
  // set computeParity reports missing-in-figma (never observed, or looked for and not
  // found) is already counted by parity.missing; auditing it here would charge the
  // same gap twice. It joins this universe once a refresh observes it.
  const sets = parity.ok
    ? parity.components
        .filter((c) => c.figma && c.status !== 'excluded' && c.status !== 'missing-in-figma')
        .map((c) => ({ tag: c.tag, name: c.figma.name, nodeId: c.figma.nodeId }))
    : [];
  const facts = { project: projectRec, parity, contractDiff, cem, guidance, react, codeConnectRepo, tokenMap, variablePlan, inputs, sets };

  const raw = [
    ...buildParityMetrics(facts, cfg),
    ...buildContractMetrics(facts, cfg),
    ...buildLibraryMetrics(facts, cfg),
    ...buildDsReportMetrics(facts, cfg),
    ...buildA11yLintMetrics(facts, cfg),
    ...buildCodeConnectMetrics(facts, cfg),
    ...buildVariableMetrics(facts, cfg),
    ...buildMetadataMetrics(facts, cfg),
    ...buildCodeMetrics(facts, cfg),
    ...buildCompositionMetrics(facts, cfg),
  ];
  const metrics = raw.map((m) => finalize(m, cfg));
  const { groups, overall } = scoreGroups(metrics, cfg);

  const acceptedLists = Object.entries(cfg.accepted ?? {}).filter(([, v]) => (v ?? []).length);
  const accepted = {
    total: acceptedLists.reduce((n, [, v]) => n + v.length, 0),
    summary: acceptedLists.map(([k, v]) => `${k} ${v.length}`).join(' · '),
  };

  const board = {
    schemaVersion: SCHEMA_VERSION,
    generator: GENERATOR,
    run: {
      generatedAt: new Date().toISOString(),
      commit: (() => {
        const r = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
        return r.status === 0 ? r.stdout.trim() : 'unknown';
      })(),
      node: process.version,
      note: 'The `run` block is volatile and ignored by --check; everything else is a function of the repo, the config and the inputs.',
    },
    project: { id: project.id, name: project.name, figmaFileKey: project.figma.fileKey, figmaFileName: project.figma.fileName },
    config: { path: rel(configPath), sha256: configSha.slice(0, 16) },
    inputsDir: rel(inputsDir),
    overall,
    groups,
    metrics,
    inputs: Object.values(inputs).map(({ data: _data, file: _file, ...rest }) => ({ ...rest, caveats: [...new Set(rest.caveats)].sort() })),
    accepted,
    sources: {
      parity: parity.ok ? 'ok' : `ERROR ${parity.error}`,
      contractDiff: contractDiff.ok ? 'ok' : `ERROR ${contractDiff.error}`,
      cem: cem.ok ? 'ok' : `ERROR ${cem.error}`,
      guidance: guidance.ok ? 'ok' : `ERROR ${guidance.error}`,
      react: react.ok ? 'ok' : `ERROR ${react.error}`,
      tokenMap: tokenMap.ok ? 'ok' : `ERROR ${tokenMap.error}`,
      variablePlan: variablePlan.ok ? variablePlan.file : `ERROR ${variablePlan.error}`,
      codeConnectRepo: codeConnectRepo.ok ? `${codeConnectRepo.files} files` : `ERROR ${codeConnectRepo.error}`,
    },
  };
  return board;
}

/** Metrics computed from the repo alone (re-derivable on any clone); the rest read saved inputs. */
const REPO_DERIVED = /^(parity|contracts|cem|guidance|react)\./;

const core = (board) => {
  const { run: _run, ...rest } = board;
  return JSON.stringify(rest);
};

async function main() {
  const board = await build();
  let baseline = null;
  if (baselinePath) {
    if (!existsSync(baselinePath)) usage(`--baseline file not found: ${baselinePath}`);
    baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
  }
  const md = renderMarkdown(board, { baseline });
  const json = `${JSON.stringify(board, null, 2)}\n`;
  const o = board.overall;
  const headline = `[scoreboard] ${board.project.id}: readiness ${o.readiness}/100 · ${o.pass} PASS · ${o.open} OPEN · ${o.notMeasured} NOT MEASURED · measured ${Math.round(o.measuredWeight * 100)}% of weight`;

  if (CHECK) {
    const problems = [];
    const skipped = [];
    let partialCheck = false;
    let trackedHeadline = null;
    if (!existsSync(jsonOut)) problems.push(`${rel(jsonOut)} is missing`);
    if (!existsSync(mdOut)) problems.push(`${rel(mdOut)} is missing`);
    if (!problems.length) {
      let prev = null;
      try {
        prev = JSON.parse(readFileSync(jsonOut, 'utf8'));
      } catch (e) {
        problems.push(`${rel(jsonOut)} is not valid JSON: ${e.message}`);
      }
      // The saved inputs live under .altitude/figma-sync/ and are gitignored live
      // observations (like canvas dumps). On a machine that recorded them as present
      // but no longer has them (a clone, CI), only the repo-derived half can be
      // re-derived: compare that, and NAME what was skipped rather than pass it.
      const curInputs = new Map(board.inputs.map((i) => [i.id, i]));
      const unavailable = (prev?.inputs ?? []).filter((i) => i.present && !curInputs.get(i.id)?.present).map((i) => i.id);
      if (prev && unavailable.length) {
        if (prev.config?.sha256 !== board.config.sha256) problems.push(`config digest moved (${prev.config?.sha256} -> ${board.config.sha256}): regenerate`);
        if (prev.project?.figmaFileKey !== board.project.figmaFileKey) problems.push('the project now points at a different Figma file: every Figma-derived metric is about the retired file');
        const prevById = new Map((prev.metrics ?? []).map((m) => [m.id, m]));
        for (const m of board.metrics) {
          if (!REPO_DERIVED.test(m.id)) {
            skipped.push(m.id);
            continue;
          }
          const p = prevById.get(m.id);
          if (!p || JSON.stringify(p) !== JSON.stringify(m)) problems.push(`stale repo-derived metric ${m.id}: ${p ? `${p.status} ${p.display}` : 'absent'} -> ${m.status} ${m.display}`);
        }
      } else {
        if (prev && core(prev) !== core(board)) {
          problems.push(`${rel(jsonOut)} is stale:`);
          const moved = diffBoards(prev, board);
          problems.push(...(moved.length ? moved.slice(0, 40).map((l) => `    ${l}`) : ['    (metrics identical; inputs, sources, groups or config digest changed)']));
        }
        if (readFileSync(mdOut, 'utf8') !== md) problems.push(`${rel(mdOut)} is stale`);
      }
      if (unavailable.length) {
        partialCheck = true;
        const t = prev.overall ?? {};
        trackedHeadline = `[scoreboard] ${board.project.id} (tracked board): readiness ${t.readiness}/100 · ${t.pass} PASS · ${t.open} OPEN · ${t.notMeasured} NOT MEASURED`;
        console.log(`[scoreboard] --check SKIPPED ${skipped.length} input-derived metric(s) and the markdown: input(s) ${unavailable.join(', ')} recorded as present are not on this machine (gitignored observations). Verified: the ${board.metrics.length - skipped.length} repo-derived metrics, the config digest and the Figma file.`);
      }
    }
    console.log(trackedHeadline ?? headline);
    if (problems.length) {
      console.error(`[scoreboard] --check FAILED:\n  ${problems.join('\n  ')}\n  Regenerate: node ${GENERATOR}${argv.filter((a) => a !== '--check').map((a) => ` ${a}`).join('')}`);
      process.exit(1);
    }
    console.log(
      partialCheck
        ? `[scoreboard] --check OK (PARTIAL): the repo-derived half of ${rel(jsonOut)} is current; ${skipped.length} input-derived metric(s) could not be re-derived here.`
        : `[scoreboard] --check OK: ${rel(jsonOut)} and ${rel(mdOut)} match the repo, config and inputs.`,
    );
  } else if (!DRY) {
    mkdirSync(dirname(jsonOut), { recursive: true });
    mkdirSync(dirname(mdOut), { recursive: true });
    writeFileSync(jsonOut, json);
    writeFileSync(mdOut, md);
    console.log(headline);
    console.log(`[scoreboard] wrote ${rel(jsonOut)} and ${rel(mdOut)}`);
  } else {
    console.log(headline);
  }
  if (PRINT) process.stdout.write(md);
  const notMeasured = board.metrics.filter((m) => m.status === STATUS.NOT_MEASURED).length;
  if (notMeasured && !CHECK) console.log(`[scoreboard] ${notMeasured} metric(s) NOT MEASURED; each scores 0 and names its missing input.`);
  const staleCem = cemStaleness('libs/al-web-components');
  if (staleCem.length) {
    console.log(`[scoreboard] NOTE: custom-elements.json is older than ${staleCem.length} component source file(s) (${staleCem.slice(0, 6).join(', ')}${staleCem.length > 6 ? ', …' : ''}); group i reads the CEM, so rebuild the library before trusting it.`);
  }
  if (failUnder !== null && o.readiness < failUnder) {
    console.error(`[scoreboard] readiness ${o.readiness} < --fail-under ${failUnder}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(`[scoreboard] internal error: ${e.stack ?? e}`);
  process.exit(2);
});
