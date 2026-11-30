// Pure core of the parity scoreboard (scripts/ai-readiness/build-parity-scoreboard.mjs).
//
// Everything here is a function of its arguments: no file reads, no clock, no
// environment. The CLI collects facts (repo state + saved tool outputs) and the
// policy (.altitude/ai-readiness/parity-scoreboard.config.json); this module turns
// them into metrics, a score and a one-screen markdown. That split is what lets
// the self-test (scripts/ai-readiness/test/parity-scoreboard.test.mjs) pin the
// rules with fixtures, and what makes `--check` a byte comparison.
//
// THE RULES THIS FILE EXISTS TO KEEP
//   1. A metric whose input is missing, unreadable, an error, or from another
//      Figma file is NOT MEASURED. It scores 0 in the overall number and never
//      renders as a pass.
//   2. A metric measured on PARTIAL input (REST published-only data, counts
//      without per-item facts, an unverified file identity, a code adherence run
//      that could not see component usage) can be OPEN or NOT MEASURED, never
//      PASS, even when its number meets the target.
//   3. Every accepted item (config `accepted.*`) is counted and named in the
//      output, and an acceptance that matches nothing is reported as stale.
//   4. Scores are continuous (0..1 progress toward the target) so a hill climb
//      shows movement before a metric flips to PASS.

export const SCHEMA_VERSION = 1;

export const STATUS = Object.freeze({
  PASS: 'PASS',
  OPEN: 'OPEN',
  NOT_MEASURED: 'NOT MEASURED',
  WAIVED: 'WAIVED',
});

// ── small helpers ──────────────────────────────────────────────────────────

export const r4 = (x) => (x === null || x === undefined || Number.isNaN(x) ? null : Math.round(x * 10000) / 10000);
export const clamp01 = (x) => (x === null || x === undefined || Number.isNaN(x) ? 0 : Math.max(0, Math.min(1, x)));
export const pct = (x) => (x === null || x === undefined ? 'n/a' : `${Math.round(x * 1000) / 10}%`);
export const normName = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sortStrings = (xs) => [...xs].sort(byString);
const cap = (xs, n = 25) => (xs.length > n ? [...xs.slice(0, n), `… +${xs.length - n} more`] : xs);
const ratio = (num, den) => (den > 0 ? num / den : null);
export const pascal = (slug) =>
  String(slug)
    .split('-')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('');
const tagToCodeName = (tag) => pascal(String(tag).replace(/^[a-z]+-/, ''));

function tryParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Unwrap a saved tool output into its data.
 *
 * Accepts the shapes a capture actually takes: the raw MCP CallToolResult
 * (`{ content: [{ type: 'text', text }] }`), the `{ isError, text }` record the
 * capture harnesses in this repo write, a plugin `{ success, result }` envelope,
 * or the bare JSON. A tool error (`isError`, or a bare `{ error }` object) comes
 * back as `{ ok: false }` so the metric becomes NOT MEASURED instead of reading
 * an error message as data.
 */
export function unwrapToolOutput(raw) {
  let v = raw;
  for (let i = 0; i < 5; i++) {
    if (typeof v === 'string') {
      const p = tryParse(v);
      if (p === undefined) return { ok: true, data: v };
      v = p;
      continue;
    }
    if (!v || typeof v !== 'object' || Array.isArray(v)) break;
    if (Array.isArray(v.content) && v.content.length && v.content.every((c) => c && c.type === 'text')) {
      const text = v.content.map((c) => c.text ?? '').join('');
      if (v.isError) return { ok: false, error: text.slice(0, 400) };
      const p = tryParse(text);
      if (p === undefined) return { ok: true, data: text };
      v = p;
      continue;
    }
    const keys = Object.keys(v);
    if (typeof v.text === 'string' && keys.every((k) => ['text', 'isError', 'type'].includes(k))) {
      if (v.isError) return { ok: false, error: v.text.slice(0, 400) };
      const p = tryParse(v.text);
      if (p === undefined) return { ok: true, data: v.text };
      v = p;
      continue;
    }
    if (v.success === true && 'result' in v && keys.every((k) => ['success', 'result', '_mcp', 'timestamp'].includes(k))) {
      v = v.result;
      continue;
    }
    break;
  }
  if (v && typeof v === 'object' && !Array.isArray(v) && (v.error || v.isError) && v.success !== true) {
    const keys = Object.keys(v);
    if (keys.length <= 6) return { ok: false, error: String(v.error ?? v.message ?? 'tool returned an error').slice(0, 400) };
  }
  return { ok: true, data: v };
}

// ── normalizers: one per saved tool output ─────────────────────────────────
// Each returns { ok, error?, caveats: [], ...facts }. `caveats` that start with
// "partial:" make the measurement partial (rule 2).

export function normalizeLibraryParity(data) {
  if (!data || typeof data !== 'object' || !data.summary) return { ok: false, error: 'no `summary` block (expected figma_check_library_parity output)' };
  const sources = Array.isArray(data.sources) ? data.sources : [];
  const caveats = [];
  const localUsed = sources.some((s) => s.source === 'local' && !s.error && s.components > 0);
  if (!localUsed) caveats.push('partial: Figma side read from published libraries over REST only (unpublished sets are invisible; property definitions unreadable)');
  for (const s of sources) if (s.error) caveats.push(`source ${s.source} errored: ${String(s.error).slice(0, 120)}`);
  const names = (xs) => (Array.isArray(xs) ? xs : []).map((x) => (typeof x === 'string' ? x : x?.name ?? x?.code ?? JSON.stringify(x)));
  const props = data.summary.properties ?? null;
  return {
    ok: true,
    caveats,
    paired: Array.isArray(data.pairs) ? data.pairs.length : data.summary.paired,
    pairs: (Array.isArray(data.pairs) ? data.pairs : []).map((p) => ({ code: p.code, figma: p.figma?.name ?? null, figmaNodeId: p.figma?.nodeId ?? null, description: p.figma?.description ?? null, matchedBy: p.matchedBy ?? null })),
    figmaOnly: names(data.figmaOnly),
    codeOnly: names(data.codeOnly),
    retired: names(data.retiredInFigma),
    properties: props ? { inSync: props.inSync ?? 0, drift: props.drift ?? 0, unchecked: props.unchecked ?? 0 } : null,
    propertyParity: (Array.isArray(data.propertyParity) ? data.propertyParity : []).map((p) => ({ component: p.component, status: p.status })),
  };
}

const DS_CATEGORY_LABELS = {
  'naming & semantics': 'naming-semantics',
  naming: 'naming-semantics',
  'token architecture': 'token-architecture',
  tokens: 'token-architecture',
  'component metadata': 'component-metadata',
  components: 'component-metadata',
  accessibility: 'accessibility',
  consistency: 'consistency',
  coverage: 'coverage',
};
export const DS_CATEGORIES = ['naming-semantics', 'token-architecture', 'component-metadata', 'accessibility', 'consistency', 'coverage'];

/** figma_audit_design_system_report: the `format: "full"` JSON, a normalized
 * `{ overall, categories: [{ id, score }] }`, or the default summary TEXT. */
export function normalizeDsReport(data) {
  const caveats = [];
  let overall = null;
  const categories = {};
  let componentsSource = null;
  if (typeof data === 'string') {
    const m = data.match(/Overall Health:\s*(\d+(?:\.\d+)?)\s*\/\s*100/i);
    if (m) overall = Number(m[1]);
    for (const line of data.split('\n')) {
      const c = line.match(/^\s*([A-Za-z &]+):\s*(\d+(?:\.\d+)?)\s*\/\s*100\s*\(weight/);
      if (c) {
        const id = DS_CATEGORY_LABELS[c[1].trim().toLowerCase()];
        if (id) categories[id] = Number(c[2]);
      }
    }
    if (/PUBLISHED library snapshot/i.test(data)) componentsSource = 'rest-published';
    if (/No component data was available/i.test(data)) componentsSource = 'none';
  } else if (data && typeof data === 'object') {
    overall = typeof data.overall === 'number' ? data.overall : null;
    const list = Array.isArray(data.categories) ? data.categories : data.category ? [data.category] : [];
    for (const c of list) {
      const id = c.id ?? DS_CATEGORY_LABELS[String(c.label ?? '').toLowerCase()];
      if (id && typeof c.score === 'number') categories[id] = c.score;
    }
    componentsSource = data.dataAvailability?.componentsSource ?? data.componentsSource ?? null;
  }
  if (overall === null && !Object.keys(categories).length) return { ok: false, error: 'no overall score or category scores found' };
  if (componentsSource === 'none') return { ok: false, error: 'report ran with NO component data (bridge disconnected, nothing published): component checks defaulted to passing' };
  if (componentsSource === 'rest-published') caveats.push('partial: component data came from the PUBLISHED library snapshot, not the live file');
  return { ok: true, caveats, overall, categories, componentsSource };
}

/** figma_audit_component_accessibility, one set. */
export function normalizeA11y(data) {
  if (!data || typeof data !== 'object' || typeof data.overallScore !== 'number') return { ok: false, error: 'no `overallScore` (expected figma_audit_component_accessibility output)' };
  return {
    ok: true,
    caveats: [],
    nodeId: data.component?.id ?? null,
    name: data.component?.name ?? null,
    classification: data.component?.classification ?? null,
    overallScore: data.overallScore,
    scores: { ...(data.scores ?? {}) },
    focusApplicable: !(data.focusIndicator && data.focusIndicator.notApplicable),
  };
}

/** figma_lint_design, rooted at one set. */
export function normalizeLint(data) {
  if (!data || typeof data !== 'object' || !data.summary) return { ok: false, error: 'no `summary` (expected figma_lint_design output)' };
  const rules = {};
  for (const c of Array.isArray(data.categories) ? data.categories : []) {
    rules[c.rule] = { severity: c.severity, count: c.count ?? (Array.isArray(c.nodes) ? c.nodes.length : 0) };
  }
  return {
    ok: true,
    caveats: data.truncated || data.summary?.truncated ? ['partial: lint stopped at maxFindings'] : [],
    nodeId: data.rootNodeId ?? null,
    name: data.rootNodeName ?? null,
    critical: data.summary.critical ?? 0,
    warning: data.summary.warning ?? 0,
    info: data.summary.info ?? 0,
    rules,
  };
}

/** figma_audit_code_connect. */
export function normalizeCodeConnectAudit(data) {
  if (!data || typeof data !== 'object' || !data.coverage) return { ok: false, error: 'no `coverage` block (expected figma_audit_code_connect output)' };
  const caveats = [];
  if (data.library?.publishedOnly) caveats.push('partial: Figma side read over REST (published components only)');
  if (data.truncated) caveats.push('partial: audit output truncated');
  const configs = Array.isArray(data.configs) ? data.configs : [];
  return {
    ok: true,
    caveats,
    fileKey: data.library?.fileKey ?? null,
    status: data.status ?? null,
    docsIndexed: configs.reduce((n, c) => n + (c.docs ?? 0), 0),
    filesMatched: configs.reduce((n, c) => n + (c.filesMatched ?? 0), 0),
    configsWithNoFiles: configs.filter((c) => !c.filesMatched).map((c) => c.path).sort(byString),
    components: data.coverage.components ?? 0,
    mapped: data.coverage.mapped ?? 0,
    byLabel: data.coverage.byLabel ?? {},
    mappedItems: (data.mapped ?? []).map((m) => ({ name: m.name, nodeId: m.nodeId, labels: m.labels ?? [] })),
    unmappedItems: (data.unmapped ?? []).map((m) => ({ name: m.name, nodeId: m.nodeId })),
    errors: data.issueCounts?.errors ?? 0,
    warnings: data.issueCounts?.warnings ?? 0,
    issueCodes: (data.issues ?? []).filter((i) => i.severity === 'error').map((i) => i.code ?? i.rule ?? 'error'),
  };
}

/** figma_publish_code_connect — a dry run or a real publish. */
export function normalizeCodeConnectPublish(data) {
  if (!data || typeof data !== 'object' || typeof data.dryRun !== 'boolean') return { ok: false, error: 'no `dryRun` flag (expected figma_publish_code_connect output)' };
  const docs = Array.isArray(data.docs) ? data.docs : [];
  const labels = sortStrings([...new Set(docs.map((d) => d.label).filter(Boolean))]);
  const lintIssues = Array.isArray(data.lint?.issues) ? data.lint.issues : [];
  return {
    ok: true,
    caveats: [],
    dryRun: data.dryRun,
    count: typeof data.count === 'number' ? data.count : docs.length,
    labels,
    unreadable: Array.isArray(data.unreadable) ? data.unreadable.length : 0,
    lintErrors: lintIssues.filter((i) => i.severity === 'error').length,
    exitCode: data.exitCode ?? null,
    publish: data.publish
      ? {
          ok: Boolean(data.publish.ok),
          published: (data.publish.published ?? []).length,
          failed: (data.publish.failed ?? []).length,
          uiConflicts: (data.publish.uiConflicts ?? []).length,
          unreported: (data.publish.unreported ?? []).length,
        }
      : null,
  };
}

function findVariableList(v, depth = 0) {
  if (!v || depth > 5) return null;
  if (Array.isArray(v)) {
    if (v.length && v.every((x) => x && typeof x === 'object' && typeof x.name === 'string') && v.some((x) => 'resolvedType' in x || 'valuesByMode' in x || 'codeSyntax' in x)) return v;
    return null;
  }
  if (typeof v !== 'object') return null;
  if (v.variables && typeof v.variables === 'object' && !Array.isArray(v.variables)) {
    const vals = Object.values(v.variables);
    if (vals.length && vals.every((x) => x && typeof x.name === 'string')) return vals;
  }
  for (const k of ['variables', 'data', 'result', 'meta', 'localVariables']) {
    const hit = findVariableList(v[k], depth + 1);
    if (hit) return hit;
  }
  return null;
}

/** Figma variables: figma_get_variables full output, a `{ variables: [...] }` dump,
 * the REST `{ meta: { variables } }` shape, or a counts-only summary. */
export function normalizeVariables(data) {
  const list = findVariableList(data);
  if (list) {
    // The variable plan's inventory.js carries descriptions as HASHES unless
    // rendered with includeDescriptions: a hash says nothing about whether the
    // text is empty, so description presence is UNKNOWN there, never "none".
    const hashedOnly = !list.some((x) => typeof x.description === 'string') && list.some((x) => 'descriptionHash' in x);
    const variables = list
      .map((x) => ({
        name: x.name,
        web: typeof x.codeSyntax?.WEB === 'string' ? x.codeSyntax.WEB.trim() : null,
        description: typeof x.description === 'string' ? x.description.trim() : hashedOnly ? null : '',
        remote: Boolean(x.remote),
      }))
      .filter((x) => !x.remote)
      .sort((a, b) => byString(a.name, b.name));
    return {
      ok: true,
      caveats: hashedOnly ? ['partial: descriptions carried as hashes only (render inventory.descriptions.js), so description presence is unknown'] : [],
      perVariable: true,
      total: variables.length,
      variables,
      descriptionsKnown: !hashedOnly,
      fileKey: typeof data?.fileKey === 'string' ? data.fileKey : null,
    };
  }
  const c = data?.counts ?? data?.summary;
  if (c && typeof c.total === 'number') {
    return {
      ok: true,
      caveats: ['partial: counts only (no per-variable facts), so codeSyntax correctness cannot be checked'],
      perVariable: false,
      total: c.total,
      withWeb: c.withWebCodeSyntax ?? c.withWeb ?? null,
      withDescription: c.withDescription ?? c.withDesc ?? null,
    };
  }
  return { ok: false, error: 'no variable list or counts found (expected figma_get_variables full output)' };
}

/** check-figma-drift.mjs --json report (the scoreboard runs it on tokens-export.json). */
export function normalizeTokenDrift(data) {
  if (!data || typeof data !== 'object' || !data.summary || typeof data.summary.total !== 'number') return { ok: false, error: 'no drift summary' };
  return { ok: true, caveats: [], ...data.summary };
}

/**
 * The category NAMES on a set's notes, or null when they are UNKNOWN: a note
 * that carries a categoryId but no name. figma-console-mcp 2.4.1 reads
 * `AnnotationCategory.name`, which the API does not have (`label` —
 * @figma/plugin-typings 1.114.0), so its outputs name no category at all.
 * Unknown is never "missing" ([]) and never "passing".
 */
function annotationCategoryNames(notes) {
  const named = notes.map((a) => a?.categoryName ?? a?.categoryLabel ?? a?.category ?? null);
  const unknown = notes.filter((a, i) => a?.categoryId && !named[i]).length;
  return { categories: unknown ? null : sortStrings([...new Set(named.filter(Boolean))]), unknown };
}
const UNKNOWN_CATEGORY_CAVEAT =
  'partial: annotation categories UNKNOWN — notes carry a categoryId but no category name (figma-console-mcp 2.4.1 reads AnnotationCategory.name; the API has `label`)';

/** figma_get_annotations for one set. */
export function normalizeAnnotations(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.annotations)) return { ok: false, error: 'no `annotations` array (expected figma_get_annotations output)' };
  const all = [...data.annotations, ...(Array.isArray(data.children) ? data.children.flatMap((c) => c.annotations ?? []) : [])];
  const { categories, unknown } = annotationCategoryNames(all);
  return {
    ok: true,
    caveats: unknown ? [UNKNOWN_CATEGORY_CAVEAT] : [],
    nodeId: data.nodeId ?? null,
    name: data.nodeName ?? null,
    count: all.length,
    categories,
    unknownCategoryNotes: unknown,
  };
}

/** figma_manage_dev_resources { action: "list" }. */
export function normalizeDevResources(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.nodes)) return { ok: false, error: 'no `nodes` array (expected figma_manage_dev_resources list output)' };
  const caveats = data.incomplete ? ['partial: listing stopped at the time limit'] : [];
  return {
    ok: true,
    caveats,
    nodes: data.nodes.filter((n) => n && n.nodeId).map((n) => ({ nodeId: n.nodeId, name: n.name ?? null, error: n.error ?? null, resources: (n.resources ?? []).map((r) => r.url).filter(Boolean) })),
  };
}

/** set-metadata.json — the normalized per-set record (see the CLI header for the shape). */
export function normalizeSetMetadata(data) {
  const sets = Array.isArray(data) ? data : data?.sets;
  if (!Array.isArray(sets)) return { ok: false, error: 'no `sets` array' };
  const unknownSets = sets.filter((s) => Array.isArray(s.annotations) && annotationCategoryNames(s.annotations).unknown > 0).length;
  return {
    ok: true,
    caveats: unknownSets ? [`${UNKNOWN_CATEGORY_CAVEAT} (${unknownSets} set(s))`] : [],
    fileKey: Array.isArray(data) ? null : data?.fileKey ?? null,
    sets: sets.map((s) => {
      const links = (s.documentationLinks ?? s.docLinks ?? []).map((l) => (typeof l === 'string' ? l : l?.uri ?? l?.url)).filter(Boolean);
      const ann = s.annotations;
      return {
        nodeId: s.nodeId ?? s.id ?? null,
        name: s.name ?? null,
        description: typeof s.description === 'string' ? s.description : null,
        descriptionLength: typeof s.description === 'string' ? s.description.trim().length : typeof s.descriptionLength === 'number' ? s.descriptionLength : null,
        documentationLinks: links,
        annotationCount: Array.isArray(ann) ? ann.length : typeof ann === 'number' ? ann : null,
        annotationCategories: Array.isArray(s.annotationCategories)
          ? sortStrings(s.annotationCategories)
          : Array.isArray(ann)
            ? annotationCategoryNames(ann).categories
            : null,
        devResources: Array.isArray(s.devResources) ? s.devResources.map((r) => (typeof r === 'string' ? r : r?.url)).filter(Boolean) : null,
      };
    }),
  };
}

/** figma_audit_adherence on one composition. */
export function normalizeAdherence(data) {
  if (!data || typeof data !== 'object' || typeof data.score !== 'number') return { ok: false, error: 'no `score` (expected figma_audit_adherence output)' };
  const caveats = [];
  if (data.stats?.truncated) caveats.push('partial: the audit walk was truncated (a truncated audit never passes)');
  return { ok: true, caveats, score: data.score, pass: Boolean(data.pass), errors: data.counts?.errors ?? 0, warnings: data.counts?.warnings ?? 0, componentCoverage: data.componentCoverage ?? null, tokenCoverage: data.tokenCoverage ?? null, fileKey: data.file?.key ?? data.file?.fileKey ?? null };
}

/** figma_audit_code_adherence on one composition's code. */
export function normalizeCodeAdherence(data) {
  if (!data || typeof data !== 'object' || typeof data.score !== 'number') return { ok: false, error: 'no `score` (expected figma_audit_code_adherence output)' };
  const caveats = [];
  if (data.componentCoverage === null || data.componentCoverage === undefined) {
    caveats.push('partial: component usage was not measurable (the tool counts design-system components from JSX imports only; run it on the @southleft/al-react rendition)');
  }
  return { ok: true, caveats, score: data.score, pass: Boolean(data.pass), errors: data.errors ?? data.counts?.errors ?? 0, warnings: data.warnings ?? data.counts?.warnings ?? 0, componentCoverage: data.componentCoverage ?? null, tokenCoverage: data.tokenCoverage ?? null, files: data.files ?? null };
}

/** node scripts/run-gates.mjs --json. */
export function normalizeGatesRun(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.results)) return { ok: false, error: 'no `results` array (expected run-gates.mjs --json output)' };
  const results = data.results.map((r) => ({ id: r.id, status: r.status, blocking: r.blocking !== false, reason: r.reason ?? null })).sort((a, b) => byString(a.id, b.id));
  return { ok: true, caveats: [], tier: data.selection?.tier ?? null, results };
}

// ── metric assembly ────────────────────────────────────────────────────────

/**
 * A metric record. Builders fill value/score/display/detail; `finalize()`
 * decides the status from the policy target, waivers and partial flags.
 */
export function makeMetric(id, group, label, extra = {}) {
  return {
    id,
    group,
    label,
    targetKey: extra.targetKey ?? id,
    measured: false,
    value: null,
    display: '',
    score: 0,
    partial: false,
    caveats: [],
    mustAlso: [],
    inputs: [],
    detail: {},
    next: '',
    reason: '',
    ...extra,
  };
}

export function notMeasured(m, reason) {
  return { ...m, measured: false, value: null, score: 0, display: '', reason };
}

function targetDisplay(t, unit) {
  if (!t) return 'no target';
  const v = unit === 'ratio' ? pct(t.value) : String(t.value);
  return `${t.op === '>=' ? '≥' : t.op === '<=' ? '≤' : '='} ${v}`;
}

function meets(value, t) {
  if (value === null || value === undefined || !t) return false;
  if (t.op === '>=') return value >= t.value - 1e-9;
  if (t.op === '<=') return value <= t.value + 1e-9;
  return Math.abs(value - t.value) < 1e-9;
}

export function finalize(m, policy) {
  const t = policy.targets?.[m.targetKey] ?? null;
  const out = { ...m, target: t ? { op: t.op, value: t.value, display: targetDisplay(t, m.unit) } : null };
  delete out.targetKey;
  out.caveats = sortStrings([...new Set(out.caveats)]);
  if (!t) {
    return { ...out, status: STATUS.NOT_MEASURED, score: 0, reason: `no target for "${m.targetKey}" in the scoreboard config` };
  }
  if (!m.measured) return { ...out, status: STATUS.NOT_MEASURED, score: 0 };
  // A count of zero problems over zero things examined is not a pass (the
  // Code Connect audit reported `status: pass` with 0 errors while both its
  // configs matched 0 files). Builders set `sampleSize`; 0 blocks the pass.
  const vacuous = m.sampleSize === 0;
  if (vacuous) out.caveats = sortStrings([...new Set([...out.caveats, 'vacuous: nothing was examined (sample size 0), so a zero count proves nothing'])]);
  const extrasOk = (m.mustAlso ?? []).every((x) => x.ok);
  const met = meets(m.value, t) && extrasOk && !vacuous;
  out.met = met;
  out.score = r4(clamp01(vacuous ? 0 : m.score));
  if (met && !m.partial) return { ...out, status: STATUS.PASS };
  const waiver = policy.waivers?.[m.id];
  if (!met && waiver?.reason) return { ...out, status: STATUS.WAIVED, waiver, effectiveScore: 1 };
  if (met && m.partial) out.caveats = sortStrings([...new Set([...out.caveats, 'target met on PARTIAL input: re-measure with complete input before calling it a pass'])]);
  return { ...out, status: STATUS.OPEN };
}

/** Matches set-shaped records (a11y, lint, metadata) to the mapped Figma sets: node id first, then name. */
export function matchSets(sets, records) {
  const byId = new Map();
  const byName = new Map();
  for (const s of sets) {
    if (s.nodeId) byId.set(s.nodeId, s);
    byName.set(normName(s.name), s);
  }
  const matched = new Map();
  const unmatched = [];
  for (const r of records) {
    const s = (r.nodeId && byId.get(r.nodeId)) || byName.get(normName(r.name));
    if (s && !matched.has(s.tag)) matched.set(s.tag, r);
    else if (!s) unmatched.push(r.name ?? r.nodeId ?? '(unnamed)');
  }
  return { matched, unmatched: sortStrings(unmatched) };
}

function inputCaveats(inputs, ids) {
  const caveats = [];
  let partial = false;
  for (const id of ids) {
    const inp = inputs[id];
    if (!inp?.present || !inp.ok) continue;
    for (const c of inp.caveats ?? []) {
      caveats.push(c.replace(/^partial:\s*/, `${id}: `));
      if (c.startsWith('partial:')) partial = true;
    }
  }
  return { caveats, partial };
}

/** Accepted-list bookkeeping: which acceptances matched, which are stale. */
function applyAccepted(items, accepted, keyOf) {
  const acc = new Map((accepted ?? []).map((a) => [keyOf(a), a]));
  const kept = [];
  const used = new Set();
  for (const it of items) {
    const k = keyOf(it);
    if (acc.has(k)) used.add(k);
    else kept.push(it);
  }
  const stale = [...acc.keys()].filter((k) => !used.has(k)).sort(byString);
  return { kept, acceptedCount: used.size, stale };
}

// ── builders, one per group ────────────────────────────────────────────────

export function buildParityMetrics(facts) {
  const p = facts.parity;
  const ms = [
    makeMetric('parity.in-sync', 'a', 'Components in sync', { unit: 'ratio' }),
    makeMetric('parity.drift', 'a', 'Drifted components (code-drift, figma-drift, conflict)', { unit: 'count' }),
    makeMetric('parity.missing', 'a', 'Missing on one side (missing-in-figma, missing-in-code)', { unit: 'count' }),
    makeMetric('parity.observed', 'a', 'Mapped sets actually observed in Figma', { unit: 'ratio' }),
  ];
  if (!p?.ok) return ms.map((m) => notMeasured(m, `computeParity failed: ${p?.error ?? 'not run'}`));
  const s = p.summary;
  const relevant = p.components.filter((c) => c.status !== 'excluded');
  const universe = relevant.length + (s['missing-in-code'] ?? 0);
  const byStatus = (st) => sortStrings(p.components.filter((c) => c.status === st).map((c) => c.tag));
  const inSync = s['in-sync'] ?? 0;
  const drift = (s['code-drift'] ?? 0) + (s['figma-drift'] ?? 0) + (s.conflict ?? 0);
  const missing = (s['missing-in-figma'] ?? 0) + (s['missing-in-code'] ?? 0);
  const common = { measured: true, inputs: ['repo: computeParity()'] };
  ms[0] = {
    ...ms[0],
    ...common,
    value: r4(ratio(inSync, universe)),
    score: ratio(inSync, universe),
    display: `${inSync}/${universe} (${pct(ratio(inSync, universe))})`,
    detail: { summary: s, universe, excluded: s.excluded ?? 0 },
    next: 'Reconcile drift, then stamp receipts with `pnpm run parity:synced <tag>` after a `parity:refresh`.',
  };
  ms[1] = {
    ...ms[1],
    ...common,
    // sampleSize: zero problems over zero components examined is not a pass (finalize), and an
    // empty denominator scores 0 rather than `1 - null` = 1.
    sampleSize: universe,
    value: drift,
    score: 1 - (ratio(drift, universe) ?? 1),
    display: `${drift} (code ${s['code-drift'] ?? 0}, figma ${s['figma-drift'] ?? 0}, conflict ${s.conflict ?? 0})`,
    detail: { codeDrift: byStatus('code-drift'), figmaDrift: byStatus('figma-drift'), conflict: byStatus('conflict') },
    next: 'Decide direction per tag (code owns values/usage/existence; canvas owns axis labels), repair, re-refresh.',
  };
  ms[2] = {
    ...ms[2],
    ...common,
    sampleSize: universe,
    value: missing,
    score: 1 - (ratio(missing, universe) ?? 1),
    display: `${missing} (in figma ${s['missing-in-figma'] ?? 0}, in code ${s['missing-in-code'] ?? 0})`,
    detail: { missingInFigma: byStatus('missing-in-figma'), missingInCode: (p.figmaOnly ?? []).map((f) => f.figma?.name).filter(Boolean).sort(byString) },
    next: 'Generate the missing sets (build lane), then map them in the parity manifest.',
  };
  const o = p.observation ?? {};
  const observedRatio = ratio(o.observedComponents ?? 0, o.mappedComponents ?? 0);
  const stale = p.components.filter((c) => c.staleObservation).length;
  ms[3] = {
    ...ms[3],
    ...common,
    value: r4(observedRatio),
    score: observedRatio,
    display: `${o.observedComponents ?? 0}/${o.mappedComponents ?? 0} observed${o.figmaLastRefreshed ? `, refreshed ${String(o.figmaLastRefreshed).slice(0, 10)}` : ''}`,
    mustAlso: [
      { label: 'manifest observed the CURRENT file (no repoint)', ok: !o.fileRepointed },
      { label: 'no stale observations', ok: stale === 0 },
    ],
    detail: { figmaLastRefreshed: o.figmaLastRefreshed ?? null, fileRepointed: Boolean(o.fileRepointed), staleObservations: stale, unobserved: sortStrings(p.components.filter((c) => c.figma && !c.figmaObserved && c.status !== 'excluded').map((c) => c.tag)) },
    next: 'Run `node scripts/figma-parity/refresh-figma-digests.mjs` against the live file.',
  };
  return ms;
}

export function buildContractMetrics(facts, policy) {
  const d = facts.contractDiff;
  const ms = [
    makeMetric('contracts.canvas-coverage', 'b', 'Set-bearing contracts with a canvas contract', { unit: 'ratio' }),
    makeMetric('contracts.clean-pairs', 'b', 'Compared pairs with zero unaccepted disagreements', { unit: 'ratio' }),
    makeMetric('contracts.disagreements', 'b', 'Unaccepted code vs canvas disagreements', { unit: 'count' }),
  ];
  if (!d?.ok) return ms.map((m) => notMeasured(m, `diff-contracts --all --json failed: ${d?.error ?? 'not run'}`));
  const p = facts.parity?.ok ? facts.parity : null;
  const excluded = new Set(p ? p.components.filter((c) => c.status === 'excluded').map((c) => c.tag) : []);
  const rows = d.results.filter((r) => r.hasCodeContract);
  const expected = rows.filter((r) => !excluded.has(r.tag));
  const withCanvas = expected.filter((r) => r.hasCanvasContract);
  const keyOf = (x) => `${x.tag}|${x.dimension}|${x.key}|${x.kind}`;
  const all = rows.filter((r) => r.hasCanvasContract).flatMap((r) => (r.disagreements ?? []).map((g) => ({ tag: r.tag, dimension: g.dimension, key: g.key, kind: g.kind })));
  const { kept, acceptedCount, stale } = applyAccepted(all, policy.accepted?.contractDisagreements, keyOf);
  const pairs = rows.filter((r) => r.hasCanvasContract);
  const dirtyTags = new Set(kept.map((x) => x.tag));
  const clean = pairs.filter((r) => !dirtyTags.has(r.tag)).length;
  const comparedFacts = pairs.reduce((n, r) => n + Object.values(r.compared ?? {}).reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0), 0);
  const countBy = (k) => kept.reduce((acc, x) => ((acc[x[k]] = (acc[x[k]] ?? 0) + 1), acc), {});
  const bySource = pairs.reduce((acc, r) => ((acc[r.source ?? 'live-dump'] = (acc[r.source ?? 'live-dump'] ?? 0) + 1), acc), {});
  const perTag = Object.entries(kept.reduce((acc, x) => ((acc[x.tag] = (acc[x.tag] ?? 0) + 1), acc), {}))
    .sort((a, b) => b[1] - a[1] || byString(a[0], b[0]))
    .map(([tag, n]) => `${tag} ${n}`);
  const projected = bySource.projection ?? 0;
  const caveats = projected ? [`${projected} pair(s) compared from the tracked projection, not a live canvas dump`] : [];
  const common = { measured: true, inputs: ['repo: scripts/contracts/diff-contracts.mjs --all --json'], caveats };
  ms[0] = {
    ...ms[0],
    ...common,
    value: r4(ratio(withCanvas.length, expected.length)),
    score: ratio(withCanvas.length, expected.length),
    display: `${withCanvas.length}/${expected.length}`,
    detail: { withoutCanvas: cap(sortStrings(expected.filter((r) => !r.hasCanvasContract).map((r) => r.tag)), 40) },
    next: 'Extract canvas contracts for every set (`pnpm run contracts:canvas`) once the sets exist.',
  };
  ms[1] = {
    ...ms[1],
    ...common,
    value: r4(ratio(clean, pairs.length)),
    score: ratio(clean, pairs.length),
    display: `${clean}/${pairs.length}`,
    detail: { worst: cap(perTag, 15) },
    next: 'Work the worst pairs first (detail.worst); accept a disagreement only with an owner decision in the config.',
  };
  ms[2] = {
    ...ms[2],
    ...common,
    sampleSize: pairs.length,
    value: kept.length,
    score: 1 - (ratio(kept.length, Math.max(comparedFacts, kept.length)) ?? 0),
    display: `${kept.length}${acceptedCount ? ` (+${acceptedCount} accepted)` : ''} over ${comparedFacts} compared facts`,
    detail: { byKind: countBy('kind'), byDimension: countBy('dimension'), accepted: acceptedCount, staleAcceptances: stale, comparedFacts, bySource },
    next: 'Token-binding rows are mostly re-measure/re-extract work; prop rows need a pairWith/omit decision in the contract.',
  };
  return ms;
}

export function buildLibraryMetrics(facts, policy) {
  const inp = facts.inputs['library-parity'];
  const ms = [
    makeMetric('library.paired', 'c', 'Components paired code <-> Figma', { unit: 'ratio' }),
    makeMetric('library.code-only', 'c', 'Code-only components (minus exclusions)', { unit: 'count' }),
    makeMetric('library.figma-only', 'c', 'Figma-only components (minus accepted)', { unit: 'count' }),
    makeMetric('library.property-drift', 'c', 'Paired components with property drift or unchecked', { unit: 'count' }),
  ];
  if (!inp?.present) return ms.map((m) => notMeasured(m, 'input library-parity.json absent'));
  if (!inp.ok) return ms.map((m) => notMeasured(m, `library-parity.json unusable: ${inp.error}`));
  const L = inp.data;
  const p = facts.parity?.ok ? facts.parity : null;
  const excludedNames = new Set(p ? p.components.filter((c) => c.status === 'excluded').map((c) => normName(tagToCodeName(c.tag))) : []);
  const codeOnly = applyAccepted(
    L.codeOnly.filter((n) => !excludedNames.has(normName(n))),
    policy.accepted?.codeOnly,
    (x) => normName(typeof x === 'string' ? x : x.name),
  );
  const figmaOnly = applyAccepted(L.figmaOnly, policy.accepted?.figmaOnly, (x) => normName(typeof x === 'string' ? x : x.name));
  const { caveats, partial } = inputCaveats(facts.inputs, ['library-parity']);
  const common = { measured: true, inputs: ['library-parity.json'], caveats, partial };
  const den = L.paired + codeOnly.kept.length + figmaOnly.kept.length;
  ms[0] = { ...ms[0], ...common, value: r4(ratio(L.paired, den)), score: ratio(L.paired, den), display: `${L.paired}/${den}`, next: 'Close code-only and figma-only gaps; confirm concept-matched pairs.' };
  ms[1] = {
    ...ms[1],
    ...common,
    sampleSize: L.paired + codeOnly.kept.length,
    value: codeOnly.kept.length,
    score: 1 - (ratio(codeOnly.kept.length, L.paired + codeOnly.kept.length) ?? 1),
    display: String(codeOnly.kept.length),
    detail: { codeOnly: cap(sortStrings(codeOnly.kept), 40), excludedByParity: excludedNames.size, accepted: codeOnly.acceptedCount, staleAcceptances: codeOnly.stale },
    next: 'Each code-only component needs a set (build lane) or a recorded exclusion.',
  };
  ms[2] = {
    ...ms[2],
    ...common,
    sampleSize: L.paired + figmaOnly.kept.length,
    value: figmaOnly.kept.length,
    score: 1 - (ratio(figmaOnly.kept.length, L.paired + figmaOnly.kept.length) ?? 1),
    display: `${figmaOnly.kept.length}${figmaOnly.acceptedCount ? ` (+${figmaOnly.acceptedCount} accepted)` : ''}`,
    detail: { figmaOnly: cap(sortStrings(figmaOnly.kept), 40), retiredInFigma: L.retired, accepted: figmaOnly.acceptedCount, staleAcceptances: figmaOnly.stale },
    next: 'Delete leftovers (pilots, archives) or record why a Figma-only component exists.',
  };
  if (!L.properties) {
    ms[3] = notMeasured(ms[3], 'library-parity.json has no property summary (run it with manifestPath + contractsDir)');
  } else {
    const bad = L.properties.drift + L.properties.unchecked;
    const tot = L.properties.inSync + bad;
    ms[3] = {
      ...ms[3],
      ...common,
      sampleSize: tot,
      value: bad,
      score: ratio(L.properties.inSync, tot) ?? 0,
      display: `${bad} (drift ${L.properties.drift}, unchecked ${L.properties.unchecked}) of ${tot}`,
      detail: { drift: cap(sortStrings(L.propertyParity.filter((x) => x.status === 'drift').map((x) => x.component)), 40), unchecked: cap(sortStrings(L.propertyParity.filter((x) => x.status !== 'drift').map((x) => `${x.component} (${x.status})`)), 40) },
      next: 'Record pairWith/omit decisions in contracts, or fix the axis/property on the set.',
    };
  }
  return ms;
}

export function buildDsReportMetrics(facts, policy) {
  const inp = facts.inputs['ds-report'];
  const overallTarget = policy.targets?.['ds-report.overall']?.value ?? 100;
  const categoryTarget = policy.targets?.['ds-report.category']?.value ?? 100;
  const ms = [makeMetric('ds-report.overall', 'd', 'Design-system report: overall', { unit: 'score', weight: 2 })];
  for (const id of DS_CATEGORIES) ms.push(makeMetric(`ds-report.category.${id}`, 'd', `Design-system report: ${id}`, { unit: 'score', targetKey: 'ds-report.category' }));
  if (!inp?.present) return ms.map((m) => notMeasured(m, 'input design-system-report.json/.txt absent'));
  if (!inp.ok) return ms.map((m) => notMeasured(m, `design-system report unusable: ${inp.error}`));
  const R = inp.data;
  const { caveats, partial } = inputCaveats(facts.inputs, ['ds-report']);
  return ms.map((m, i) => {
    const v = i === 0 ? R.overall : R.categories[DS_CATEGORIES[i - 1]];
    if (typeof v !== 'number') return notMeasured(m, 'score not present in the report');
    const target = i === 0 ? overallTarget : categoryTarget;
    return { ...m, measured: true, inputs: [inp.file], caveats, partial, value: v, score: v / target, display: `${v}/100`, next: i === 0 ? 'Raise the weakest categories; drill down with `category` per finding.' : 'Fix the category findings, or record a waiver with a written reason.' };
  });
}

export function buildA11yLintMetrics(facts, policy) {
  const sets = facts.sets ?? [];
  const a11yInp = facts.inputs['component-a11y'];
  const lintInp = facts.inputs.lint;
  const ms = [
    makeMetric('a11y.coverage', 'e', 'Sets with an accessibility audit', { unit: 'ratio' }),
    makeMetric('a11y.score', 'e', 'Accessibility score vs per-set floor', { unit: 'ratio' }),
    makeMetric('a11y.focus-indicator', 'e', 'Interactive sets with focusIndicator = 0', { unit: 'count' }),
    makeMetric('lint.critical', 'e', 'Unaccepted critical lint findings', { unit: 'count' }),
  ];
  const floor = policy.targets?.['a11y.score']?.setFloor ?? 90;
  if (!sets.length) return ms.map((m) => notMeasured(m, 'no mapped Figma sets to audit (computeParity unavailable)'));
  if (!a11yInp?.present) {
    ms[0] = notMeasured(ms[0], 'input component-accessibility/ absent');
    ms[1] = notMeasured(ms[1], 'input component-accessibility/ absent');
    ms[2] = notMeasured(ms[2], 'input component-accessibility/ absent');
  } else if (!a11yInp.ok) {
    for (let i = 0; i < 3; i++) ms[i] = notMeasured(ms[i], `component-accessibility unusable: ${a11yInp.error}`);
  } else {
    const { matched, unmatched } = matchSets(sets, a11yInp.data.records);
    const { caveats, partial } = inputCaveats(facts.inputs, ['component-a11y']);
    const accepted = policy.accepted?.a11y ?? [];
    const acceptedFor = (tag, name) => accepted.filter((a) => normName(a.set) === normName(name) || a.set === tag).map((a) => a.category);
    const recs = [...matched.entries()].sort((a, b) => byString(a[0], b[0]));
    const effective = recs.map(([tag, r]) => {
      const acc = acceptedFor(tag, r.name);
      const cats = Object.entries(r.scores).filter(([k]) => !acc.includes(k)).map(([, v]) => v);
      // With an accepted category the overall is re-derived as the mean of the rest
      // (the tool's own overall is a mean of its category scores).
      const eff = acc.length && cats.length ? cats.reduce((a, b) => a + b, 0) / cats.length : r.overallScore;
      return { tag, name: r.name, raw: r.overallScore, eff, acc };
    });
    const common = { measured: true, inputs: [a11yInp.file], caveats: [...caveats, ...(unmatched.length ? [`${unmatched.length} audited node(s) are not mapped sets: ${cap(unmatched, 8).join(', ')}`] : [])], partial };
    ms[0] = { ...ms[0], ...common, value: r4(ratio(matched.size, sets.length)), score: ratio(matched.size, sets.length), display: `${matched.size}/${sets.length}`, detail: { notAudited: cap(sortStrings(sets.filter((s) => !matched.has(s.tag)).map((s) => s.tag)), 40) }, next: 'Audit every mapped set (figma_audit_component_accessibility, one per set).' };
    if (!effective.length) {
      ms[1] = notMeasured(ms[1], 'no audited set matched a mapped set');
      ms[2] = notMeasured(ms[2], 'no audited set matched a mapped set');
    } else {
      const meanFloor = effective.reduce((n, e) => n + Math.min(1, e.eff / floor), 0) / effective.length;
      const below = effective.filter((e) => e.eff < floor).sort((a, b) => a.eff - b.eff || byString(a.tag, b.tag));
      const mean = effective.reduce((n, e) => n + e.raw, 0) / effective.length;
      ms[1] = {
        ...ms[1],
        ...common,
        partial: common.partial || matched.size < sets.length,
        value: r4(meanFloor),
        score: meanFloor * ratio(matched.size, sets.length),
        display: `${effective.length - below.length}/${effective.length} ≥ ${floor} (mean ${Math.round(mean * 10) / 10})`,
        detail: { belowFloor: cap(below.map((e) => `${e.tag} ${Math.round(e.eff)}`), 40), acceptedCategories: effective.filter((e) => e.acc.length).map((e) => `${e.tag}: ${e.acc.join(', ')}`) },
        next: 'Fix the weakest category per set (focus halos, target size, state coverage); accept a heuristic only with a written reason.',
      };
      const interactive = recs.filter(([, r]) => r.focusApplicable && typeof r.scores.focusIndicator === 'number');
      const zero = interactive.filter(([tag, r]) => r.scores.focusIndicator === 0 && !acceptedFor(tag, r.name).includes('focusIndicator'));
      ms[2] = {
        ...ms[2],
        ...common,
        partial: common.partial || matched.size < sets.length,
        sampleSize: interactive.length,
        value: zero.length,
        score: 1 - ratio(zero.length, interactive.length || 1),
        display: `${zero.length} of ${interactive.length} interactive`,
        detail: { focusZero: sortStrings(zero.map(([tag]) => tag)) },
        next: 'Add a Focus state with the theme focus ring to each set listed.',
      };
    }
  }
  if (!lintInp?.present) {
    ms[3] = notMeasured(ms[3], 'input lint/ absent');
  } else if (!lintInp.ok) {
    ms[3] = notMeasured(ms[3], `lint unusable: ${lintInp.error}`);
  } else {
    const { matched, unmatched } = matchSets(sets, lintInp.data.records);
    const { caveats, partial } = inputCaveats(facts.inputs, ['lint']);
    const acceptedLint = policy.accepted?.lint ?? [];
    let critical = 0;
    let raw = 0;
    let warnings = 0;
    const byRule = {};
    const offenders = [];
    let clean = 0;
    const usedAcc = new Set();
    for (const [tag, r] of [...matched.entries()].sort((a, b) => byString(a[0], b[0]))) {
      let setCrit = 0;
      for (const [rule, info] of Object.entries(r.rules)) {
        if (info.severity !== 'critical') continue;
        raw += info.count;
        const acc = acceptedLint.find((a) => (a.set === tag || normName(a.set) === normName(r.name)) && a.rule === rule);
        if (acc) {
          usedAcc.add(`${acc.set}|${acc.rule}`);
          continue;
        }
        setCrit += info.count;
        byRule[rule] = (byRule[rule] ?? 0) + info.count;
      }
      warnings += r.warning;
      critical += setCrit;
      if (setCrit === 0) clean++;
      else offenders.push(`${tag} ${setCrit}`);
    }
    const stale = acceptedLint.filter((a) => !usedAcc.has(`${a.set}|${a.rule}`)).map((a) => `${a.set}|${a.rule}`);
    ms[3] = {
      ...ms[3],
      sampleSize: matched.size,
      measured: true,
      inputs: [lintInp.file],
      caveats: [...caveats, ...(unmatched.length ? [`${unmatched.length} linted node(s) are not mapped sets`] : [])],
      partial: partial || matched.size < sets.length,
      value: critical,
      score: ratio(clean, sets.length) ?? 0,
      display: `${critical} critical on ${matched.size - clean}/${matched.size} linted sets (${warnings} warnings)${raw !== critical ? `, ${raw - critical} accepted` : ''}`,
      detail: { byRule, offenders: cap(offenders, 30), lintedSets: matched.size, expectedSets: sets.length, staleAcceptances: stale },
      next: 'Fix real defects; record heuristic dismissals in config accepted.lint with the reason.',
    };
  }
  return ms;
}

export function buildCodeConnectMetrics(facts, policy) {
  const audit = facts.inputs['code-connect-audit'];
  const dry = facts.inputs['code-connect-dry-run'];
  const pub = facts.inputs['code-connect-publish'];
  const ms = [
    makeMetric('code-connect.parse', 'f', 'Code Connect files parse (CLI dry run)', { unit: 'ratio' }),
    makeMetric('code-connect.mapped', 'f', 'Figma components with Code Connect', { unit: 'ratio' }),
    makeMetric('code-connect.audit-errors', 'f', 'figma_audit_code_connect errors', { unit: 'count' }),
    makeMetric('code-connect.published', 'f', 'Code Connect docs published (Web Components label)', { unit: 'ratio' }),
  ];
  const repoFiles = facts.codeConnectRepo?.ok ? facts.codeConnectRepo : null;
  if (!dry?.present) ms[0] = notMeasured(ms[0], 'input code-connect-dry-run.json absent (figma_publish_code_connect dryRun: true)');
  else if (!dry.ok) ms[0] = notMeasured(ms[0], `dry run unusable: ${dry.error}`);
  else {
    const D = dry.data;
    const files = repoFiles?.files ?? null;
    const den = Math.max(D.count + D.unreadable, files ?? 0);
    const v = ratio(D.count, den);
    ms[0] = {
      ...ms[0],
      measured: true,
      inputs: [dry.file],
      sampleSize: D.count + D.unreadable,
      value: r4(v),
      score: v,
      display: `${D.count}/${den} docs parsed, ${D.unreadable} unreadable, exit ${D.exitCode ?? '?'}`,
      mustAlso: [
        { label: 'no unreadable files', ok: D.unreadable === 0 },
        { label: 'CLI exit 0', ok: D.exitCode === 0 || D.exitCode === null },
        { label: 'no lint errors', ok: D.lintErrors === 0 },
      ],
      detail: { labels: D.labels, lintErrors: D.lintErrors, repoFiles: files },
      next: 'Port the generated files to CLI 2.x template files and re-run the dry run.',
    };
  }
  if (!audit?.present) {
    ms[1] = notMeasured(ms[1], 'input code-connect-audit.json absent');
    ms[2] = notMeasured(ms[2], 'input code-connect-audit.json absent');
  } else if (!audit.ok) {
    ms[1] = notMeasured(ms[1], `audit unusable: ${audit.error}`);
    ms[2] = notMeasured(ms[2], `audit unusable: ${audit.error}`);
  } else {
    const A = audit.data;
    const { caveats, partial } = inputCaveats(facts.inputs, ['code-connect-audit']);
    const outOfScope = policy.accepted?.codeConnectOutOfScope ?? [];
    const oos = new Set(outOfScope.map((x) => normName(x.name)));
    const unmapped = A.unmappedItems.filter((u) => !oos.has(normName(u.name)));
    const excludedCount = A.unmappedItems.length - unmapped.length;
    const den = A.components - excludedCount;
    const wcLabel = Object.keys(A.byLabel).find((l) => /web\s*components|html/i.test(l)) ?? null;
    const mappedWc = wcLabel ? A.byLabel[wcLabel].mapped : A.mapped;
    ms[1] = {
      ...ms[1],
      measured: true,
      inputs: [audit.file],
      caveats: [...caveats, ...(wcLabel ? [] : ['no Web Components label found; counted any label'])],
      partial,
      value: r4(ratio(mappedWc, den)),
      score: ratio(mappedWc, den) ?? 0,
      display: `${mappedWc}/${den}${wcLabel ? ` (${wcLabel})` : ''}${A.docsIndexed === 0 ? ', 0 docs indexed' : ''}`,
      detail: { byLabel: A.byLabel, docsIndexed: A.docsIndexed, configsWithNoFiles: A.configsWithNoFiles, unmapped: cap(sortStrings(unmapped.map((u) => u.name)), 40), outOfScope: excludedCount },
      next: 'Generate Code Connect for each unmapped set (figma_generate_code_connect, cross-checked with build-code-connect.mjs).',
    };
    ms[2] = {
      ...ms[2],
      measured: true,
      inputs: [audit.file],
      caveats,
      partial,
      sampleSize: A.docsIndexed,
      value: A.errors,
      score: 1 - ratio(A.errors, Math.max(A.components, A.errors, 1)),
      display: `${A.errors} errors, ${A.warnings} warnings over ${A.docsIndexed} indexed docs (tool status: ${A.status ?? '?'})`,
      detail: { docsIndexed: A.docsIndexed, filesMatched: A.filesMatched, configsWithNoFiles: A.configsWithNoFiles, errorCodes: Object.entries(A.issueCodes.reduce((acc, c) => ((acc[c] = (acc[c] ?? 0) + 1), acc), {})).sort((a, b) => b[1] - a[1] || byString(a[0], b[0])).map(([c, n]) => `${c} ${n}`) },
      next: 'Fix errors first (E_UNKNOWN_PROPERTY, E_CONFIG_NOT_TEMPLATE_ONLY), then re-audit.',
    };
  }
  if (!pub?.present) ms[3] = notMeasured(ms[3], 'input code-connect-publish.json absent (a real figma_publish_code_connect result)');
  else if (!pub.ok) ms[3] = notMeasured(ms[3], `publish result unusable: ${pub.error}`);
  else {
    const P = pub.data;
    if (P.dryRun || !P.publish) ms[3] = notMeasured(ms[3], 'code-connect-publish.json is a dry run, not a publish');
    else {
      const v = ratio(P.publish.published, P.count);
      ms[3] = {
        ...ms[3],
        measured: true,
        inputs: [pub.file],
        value: r4(v),
        score: v,
        display: `${P.publish.published}/${P.count} published (labels ${P.labels.join(', ') || '?'})`,
        mustAlso: [{ label: 'publish ok (no failed / conflicts / unreported)', ok: P.publish.ok }],
        detail: P.publish,
        next: 'After the owner publishes the library: dry run, then publish the Web Components label first.',
      };
    }
  }
  return ms;
}

export function buildVariableMetrics(facts) {
  const inp = facts.inputs.variables;
  const ms = [
    makeMetric('variables.code-syntax', 'g', 'Variables with codeSyntax.WEB', { unit: 'ratio' }),
    makeMetric('variables.code-syntax-correct', 'g', 'codeSyntax.WEB equals the mirrored token var()', { unit: 'ratio' }),
    makeMetric('variables.descriptions', 'g', 'Variables with a description', { unit: 'ratio' }),
    makeMetric('tokens.drift', 'g', 'Token value drift (figma_export_tokens vs code)', { unit: 'count' }),
  ];
  if (!inp?.present) {
    for (let i = 0; i < 3; i++) ms[i] = notMeasured(ms[i], 'input variables.json absent');
  } else if (!inp.ok) {
    for (let i = 0; i < 3; i++) ms[i] = notMeasured(ms[i], `variables.json unusable: ${inp.error}`);
  } else {
    const V = inp.data;
    const { caveats, partial } = inputCaveats(facts.inputs, ['variables']);
    const common = { measured: true, inputs: [inp.file], caveats, partial };
    if (V.perVariable) {
      // The EXPECTATION is the tracked variable sync plan when it is on disk:
      // it removes codeSyntax.WEB on purpose from the tokens the build never
      // emits (typography/font-weight/italic, …/underline) and sets Sass names
      // on breakpoints, so "WEB on every variable" would be unreachable by design.
      const plan = facts.variablePlan?.ok ? facts.variablePlan.byName : null;
      const planned = (x) => (plan ? plan.get(x.name) : undefined);
      const webOk = (x) => (planned(x) !== undefined ? (planned(x) === null ? !x.web : !!x.web) : !!x.web);
      const withWeb = V.variables.filter(webOk).length;
      const removedOnPurpose = plan ? V.variables.filter((x) => planned(x) === null).length : 0;
      ms[0] = {
        ...ms[0],
        ...common,
        value: r4(ratio(withWeb, V.total)),
        score: ratio(withWeb, V.total),
        display: `${withWeb}/${V.total}${plan ? ` (expectation: ${facts.variablePlan.file}; ${removedOnPurpose} without WEB on purpose)` : ''}`,
        detail: { missing: cap(V.variables.filter((x) => !webOk(x)).map((x) => x.name), 20) },
        next: plan
          ? 'node scripts/figma-parity/build-variable-sync-plan.mjs --exec --write (codeSyntax per the tracked plan).'
          : 'setVariableCodeSyntax("WEB", "var(--al-…)") on every variable, derived from token-map.mjs.',
      };
      if (V.descriptionsKnown === false) ms[2] = notMeasured(ms[2], 'variables.json carries description hashes only (render the plan\'s inventory.descriptions.js, or save figma_get_variables full output)');
      else {
        const withDesc = V.variables.filter((x) => x.description).length;
        ms[2] = { ...ms[2], ...common, value: r4(ratio(withDesc, V.total)), score: ratio(withDesc, V.total), display: `${withDesc}/${V.total}`, detail: { missing: cap(V.variables.filter((x) => !x.description).map((x) => x.name), 20) }, next: 'Write durable descriptions from the DTCG $description.' };
      }
      const tm = facts.tokenMap;
      if (plan) {
        const mappable = V.variables.filter((x) => planned(x) !== undefined);
        const exact = (x) => (planned(x) === null ? !x.web : x.web === planned(x));
        const correct = mappable.filter(exact);
        const wrong = mappable.filter((x) => x.web && !exact(x)).map((x) => `${x.name}: ${x.web} ≠ ${planned(x) ?? '(none: the build emits no CSS for it)'}`);
        ms[1] = {
          ...ms[1],
          ...common,
          sampleSize: mappable.length,
          value: r4(ratio(correct.length, mappable.length)),
          score: ratio(correct.length, mappable.length) ?? 0,
          display: `${correct.length}/${mappable.length} (${V.total - mappable.length} with no code token)`,
          detail: { expectation: facts.variablePlan.file, wrong: cap(wrong, 20), noCodeToken: cap(V.variables.filter((x) => planned(x) === undefined).map((x) => x.name), 30) },
          next: 'Every variable the plan mirrors gets exactly its planned codeSyntax.WEB (var(--al-…), $al-breakpoint-* or none); Figma-only variables are deleted if unbound (plan figmaOnly).',
        };
      } else if (!tm?.ok) ms[1] = notMeasured(ms[1], `token map unavailable: ${tm?.error ?? 'not loaded'}`);
      else {
        const expectedOf = (name) => tm.figmaToCss[name] ?? null;
        const mappable = V.variables.filter((x) => expectedOf(x.name));
        const correct = mappable.filter((x) => x.web === `var(${expectedOf(x.name)})`);
        const wrong = mappable.filter((x) => x.web && x.web !== `var(${expectedOf(x.name)})`).map((x) => `${x.name}: ${x.web} ≠ var(${expectedOf(x.name)})`);
        ms[1] = {
          ...ms[1],
          ...common,
          sampleSize: mappable.length,
          value: r4(ratio(correct.length, mappable.length)),
          score: ratio(correct.length, mappable.length) ?? 0,
          display: `${correct.length}/${mappable.length} (${V.total - mappable.length} with no code token)`,
          detail: { wrong: cap(wrong, 20), noCodeToken: cap(V.variables.filter((x) => !expectedOf(x.name)).map((x) => x.name), 30) },
          next: 'Every variable that mirrors a token gets exactly var(--al-<css name>); Figma-only variables need a decision.',
        };
      }
    } else {
      const has = (n) => typeof n === 'number';
      ms[0] = has(V.withWeb) ? { ...ms[0], ...common, value: r4(ratio(V.withWeb, V.total)), score: ratio(V.withWeb, V.total), display: `${V.withWeb}/${V.total}` } : notMeasured(ms[0], 'counts lack withWebCodeSyntax');
      ms[2] = has(V.withDescription) ? { ...ms[2], ...common, value: r4(ratio(V.withDescription, V.total)), score: ratio(V.withDescription, V.total), display: `${V.withDescription}/${V.total}` } : notMeasured(ms[2], 'counts lack withDescription');
      ms[1] = notMeasured(ms[1], 'variables.json has counts only; correctness needs per-variable codeSyntax');
    }
  }
  const drift = facts.inputs['tokens-export'];
  if (!drift?.present) ms[3] = notMeasured(ms[3], 'input tokens-export.json absent (figma_export_tokens, DTCG)');
  else if (!drift.ok) ms[3] = notMeasured(ms[3], `token drift unusable: ${drift.error}`);
  else {
    const D = drift.data;
    const codeCount = facts.tokenMap?.ok ? facts.tokenMap.codeTokenCount : null;
    ms[3] = {
      ...ms[3],
      measured: true,
      inputs: [drift.file],
      value: D.total,
      score: codeCount ? 1 - ratio(D.total, Math.max(codeCount, D.total)) : 1 / (1 + D.total),
      display: `${D.total} (value ${D.valueDrift}, renames ${D.possibleRenames}, missing in figma ${D.missingInFigma}, in code ${D.missingInCode})`,
      next: 'Code owns values: push corrections with figma_batch_update_variables, then re-export.',
    };
  }
  return ms;
}

export function buildMetadataMetrics(facts, policy) {
  const sets = facts.sets ?? [];
  const meta = facts.inputs['set-metadata'];
  const ann = facts.inputs.annotations;
  const dev = facts.inputs['dev-resources'];
  const ms = [
    makeMetric('sets.description', 'h', 'Sets with a description', { unit: 'ratio' }),
    makeMetric('sets.docs-link', 'h', 'Sets with an Altitude docs link', { unit: 'ratio' }),
    makeMetric('sets.annotations', 'h', 'Sets with the required annotation categories', { unit: 'ratio' }),
    makeMetric('sets.dev-resources', 'h', 'Sets with dev resources', { unit: 'ratio' }),
  ];
  if (!sets.length) return ms.map((m) => notMeasured(m, 'no mapped Figma sets (computeParity unavailable)'));
  const metaMatched = meta?.present && meta.ok ? matchSets(sets, meta.data.sets) : null;
  const metaCav = inputCaveats(facts.inputs, ['set-metadata']);
  const docsRe = new RegExp(policy.docsUrlPattern ?? '^https?://');
  const listMissing = (pred) => cap(sortStrings(sets.filter((s) => !pred(s)).map((s) => s.tag)), 40);
  // description: set-metadata first, else the library-parity pairs (their catalog carries the description)
  const lib = facts.inputs['library-parity'];
  if (metaMatched) {
    const has = (s) => (metaMatched.matched.get(s.tag)?.descriptionLength ?? 0) > 0;
    const n = sets.filter(has).length;
    ms[0] = { ...ms[0], measured: true, inputs: [meta.file], caveats: metaCav.caveats, partial: metaCav.partial || metaMatched.matched.size < sets.length, value: r4(ratio(n, sets.length)), score: ratio(n, sets.length), display: `${n}/${sets.length}`, detail: { missing: listMissing(has) }, next: 'figma_set_description from each contract (contracts:metadata ops).' };
    const hasLink = (s) => (metaMatched.matched.get(s.tag)?.documentationLinks ?? []).some((u) => docsRe.test(u));
    const nl = sets.filter(hasLink).length;
    ms[1] = { ...ms[1], measured: true, inputs: [meta.file], caveats: metaCav.caveats, partial: metaCav.partial || metaMatched.matched.size < sets.length, value: r4(ratio(nl, sets.length)), score: ratio(nl, sets.length), display: `${nl}/${sets.length}`, detail: { missing: listMissing(hasLink) }, next: 'Set documentationLinks to the component docs page.' };
  } else if (lib?.present && lib.ok) {
    const pairs = lib.data.pairs;
    const has = (s) => pairs.some((p) => (p.figmaNodeId === s.nodeId || normName(p.figma) === normName(s.name)) && p.description && p.description.trim());
    const n = sets.filter(has).length;
    ms[0] = { ...ms[0], measured: true, inputs: [lib.file], caveats: ['description read from library-parity pairs'], partial: true, value: r4(ratio(n, sets.length)), score: ratio(n, sets.length), display: `${n}/${sets.length}`, detail: { missing: listMissing(has) } };
    ms[1] = notMeasured(ms[1], 'input set-metadata.json absent (documentationLinks are not in any standard tool output)');
  } else {
    ms[0] = notMeasured(ms[0], 'input set-metadata.json absent');
    ms[1] = notMeasured(ms[1], 'input set-metadata.json absent');
  }
  // annotations: annotations/ tool outputs first, else set-metadata
  const required = policy.requiredAnnotationCategories ?? [];
  let annRecords = null;
  let annFile = null;
  let annPartial = false;
  const annCaveats = [];
  // annotations/ (figma_get_annotations) wins over set-metadata — unless it
  // names no category at all (figma-console-mcp 2.4.1) while set-metadata,
  // which reads `label`, does: then the named source is the one that can say.
  const annFromTool = ann?.present && ann.ok ? matchSets(sets, ann.data.records) : null;
  const metaAnn = metaMatched ? [...metaMatched.matched].filter(([, r]) => r.annotationCount !== null) : null;
  const toolNamesNothing = annFromTool && [...annFromTool.matched.values()].every((r) => !Array.isArray(r.categories) || !r.categories.length);
  const metaNamesSome = metaAnn && metaAnn.some(([, r]) => Array.isArray(r.annotationCategories) && r.annotationCategories.length);
  if (annFromTool && !(required.length && toolNamesNothing && metaNamesSome)) {
    annRecords = new Map([...annFromTool.matched].map(([tag, r]) => [tag, { count: r.count, categories: r.categories }]));
    annFile = ann.file;
    annPartial = annFromTool.matched.size < sets.length;
  } else if (metaAnn) {
    annRecords = new Map(metaAnn.map(([tag, r]) => [tag, { count: r.annotationCount, categories: r.annotationCategories }]));
    annFile = meta.file;
    annPartial = metaMatched.matched.size < sets.length;
    if (annFromTool) annCaveats.push('annotations/ names no annotation category (figma-console-mcp 2.4.1 reads `name`, the API has `label`); read set-metadata.json instead');
  }
  if (!annRecords) ms[2] = notMeasured(ms[2], 'inputs annotations/ and set-metadata.json absent');
  else {
    // A set whose categories are UNKNOWN (a categoryId with no name) is
    // reported as unknown and never counted as passing.
    const unknown = (s) => {
      const r = annRecords.get(s.tag);
      return !!required.length && !!r && r.count > 0 && !Array.isArray(r.categories);
    };
    const ok = (s) => {
      const r = annRecords.get(s.tag);
      if (!r || !r.count) return false;
      if (!required.length) return true;
      if (!Array.isArray(r.categories)) return false;
      return required.every((c) => r.categories.includes(c));
    };
    const unknownSets = sets.filter(unknown);
    if (unknownSets.length) {
      annPartial = true;
      annCaveats.push(`annotation categories unknown on ${unknownSets.length} set(s): never counted as passing`);
    }
    const n = sets.filter(ok).length;
    ms[2] = {
      ...ms[2],
      measured: true,
      inputs: [annFile],
      caveats: annCaveats,
      partial: annPartial,
      value: r4(ratio(n, sets.length)),
      score: ratio(n, sets.length),
      display: `${n}/${sets.length}${required.length ? ` (needs ${required.join(' + ')})` : ''}${unknownSets.length ? `, ${unknownSets.length} unknown` : ''}`,
      detail: { missing: listMissing((s) => ok(s) || unknown(s)), ...(unknownSets.length ? { unknown: cap(sortStrings(unknownSets.map((s) => s.tag)), 40) } : {}) },
      next: 'figma_set_annotations: Accessibility from contract a11y, Development with tag/import, Interaction for states.',
    };
  }
  // dev resources: the list output first, else set-metadata. A set whose
  // resources could not be read (error / null) is UNKNOWN, not "none".
  let devMap = null;
  let devFile = null;
  if (dev?.present && dev.ok) {
    const m = matchSets(sets, dev.data.nodes);
    devMap = new Map([...m.matched].map(([tag, r]) => [tag, r.error ? null : r.resources]));
    devFile = dev.file;
  } else if (metaMatched && [...metaMatched.matched.values()].some((r) => Array.isArray(r.devResources))) {
    devMap = new Map([...metaMatched.matched].map(([tag, r]) => [tag, Array.isArray(r.devResources) ? r.devResources : null]));
    devFile = meta.file;
  }
  if (!devMap) ms[3] = notMeasured(ms[3], 'input dev-resources.json absent (figma_manage_dev_resources list)');
  else {
    const ok = (s) => (devMap.get(s.tag) ?? []).length > 0;
    const unknown = sets.filter((s) => !Array.isArray(devMap.get(s.tag))).map((s) => s.tag);
    const n = sets.filter(ok).length;
    ms[3] = {
      ...ms[3],
      measured: true,
      inputs: [devFile],
      partial: unknown.length > 0,
      caveats: unknown.length ? [`dev resources unreadable or unlisted for ${unknown.length} set(s)`] : [],
      value: r4(ratio(n, sets.length)),
      score: ratio(n, sets.length),
      display: `${n}/${sets.length}${unknown.length ? ` (${unknown.length} unknown)` : ''}`,
      detail: { missing: listMissing(ok), unknown: cap(sortStrings(unknown), 40) },
      next: 'figma_manage_dev_resources add: docs page + source link per set.',
    };
  }
  return ms;
}

const STUB_LINE = /^\s*(?:Component|Icon):\s*[a-z][a-z0-9]*(?:-[a-z0-9]+)+\s*$/gim;
export function isStubDescription(desc) {
  const text = String(desc ?? '').replace(STUB_LINE, '').trim();
  return text.length < 40 || /\b(TODO|TBD|lorem ipsum)\b/i.test(text);
}

const WEAK_WORDS = new Set(['the', 'a', 'an', 'of', 'to', 'for', 'this', 'is', 'and', 'or', 'component', 'content', 'slot', 'default', 'value', 'boolean', 'string', 'number', 'prop', 'property', 'attribute', 'event', 'fired', 'when', 'el', 'element']);
const words = (s) =>
  String(s ?? '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
/** A member description that documents nothing: a scaffold placeholder, a JSDoc leak, or the name restated. */
export function weakMemberDoc(item) {
  const name = String(item.name ?? '');
  const desc = String(item.description ?? '').trim();
  if (!desc) return 'undocumented';
  if (/^-+$/.test(name) || name.includes('...') || name.includes('…')) return 'malformed name';
  if (/\*\s*@(?:cssproperty|csspart|slot|fires|event)\b/.test(desc)) return 'JSDoc tag leaked into the description';
  if (/document at the dispatch site/i.test(desc) || /^Fired when \.\.\./.test(desc) || /^[-–—\s.]*$/.test(desc)) return 'scaffold placeholder';
  const first = desc.split(/\n\s*\n/)[0];
  const w = words(first);
  const own = new Set([...words(name), ...words(item.type?.text ?? '')]);
  if (w.every((x) => own.has(x) || WEAK_WORDS.has(x))) return 'restates the name';
  return null;
}

export function buildCodeMetrics(facts) {
  const ms = [
    makeMetric('cem.descriptions', 'i', 'Elements with a real class description', { unit: 'ratio' }),
    makeMetric('cem.member-docs', 'i', 'Public members documented (not placeholders)', { unit: 'ratio' }),
    makeMetric('guidance.coverage', 'i', 'Elements with complete guidance YAML', { unit: 'ratio' }),
    makeMetric('react.wrappers', 'i', 'Elements with an exported React wrapper', { unit: 'ratio' }),
    makeMetric('react.events', 'i', 'React wrappers with full event parity', { unit: 'ratio' }),
    makeMetric('gates.pass', 'i', 'Blocking gates passing (skips count as failing)', { unit: 'ratio' }),
  ];
  const cem = facts.cem;
  if (!cem?.ok) {
    for (let i = 0; i < 5; i++) ms[i] = notMeasured(ms[i], `CEM unreadable: ${cem?.error ?? 'not loaded'}`);
  } else {
    const comps = cem.components;
    const n = comps.length;
    const stubs = comps.filter((c) => isStubDescription(c.description)).map((c) => c.tag);
    ms[0] = { ...ms[0], measured: true, inputs: ['repo: libs/al-web-components/custom-elements.json'], value: r4(ratio(n - stubs.length, n)), score: ratio(n - stubs.length, n), display: `${n - stubs.length}/${n}`, detail: { stub: sortStrings(stubs) }, next: 'Replace the `Component: al-x` stub with what the element is for.' };
    const members = comps.flatMap((c) => c.members.map((m) => ({ ...m, tag: c.tag })));
    const weak = members.map((m) => ({ m, why: weakMemberDoc(m) })).filter((x) => x.why);
    const byWhy = weak.reduce((acc, x) => ((acc[x.why] = (acc[x.why] ?? 0) + 1), acc), {});
    ms[1] = {
      ...ms[1],
      measured: true,
      inputs: ['repo: libs/al-web-components/custom-elements.json'],
      value: r4(ratio(members.length - weak.length, members.length)),
      score: ratio(members.length - weak.length, members.length),
      display: `${members.length - weak.length}/${members.length} (${weak.length} undocumented or placeholder)`,
      detail: { byReason: byWhy, items: cap(weak.map((x) => `${x.m.tag} ${x.m.kind} "${x.m.name}": ${x.why}`).sort(byString), 30) },
      next: 'Fix the JSDoc at the source (@slot/@csspart/@cssproperty/@fires dialect) and rebuild the CEM.',
    };
    const g = facts.guidance;
    if (!g?.ok) ms[2] = notMeasured(ms[2], `guidance unreadable: ${g?.error ?? 'not loaded'}`);
    else {
      const complete = comps.filter((c) => g.complete.has(c.tag));
      const missing = comps.filter((c) => !g.files.has(c.tag)).map((c) => c.tag);
      const partialFiles = comps.filter((c) => g.files.has(c.tag) && !g.complete.has(c.tag)).map((c) => `${c.tag} (missing ${g.missingKeys.get(c.tag).join(', ')})`);
      ms[2] = { ...ms[2], measured: true, inputs: ['repo: apps/docs/src/content/guidance/*.yaml'], value: r4(ratio(complete.length, n)), score: ratio(complete.length, n), display: `${complete.length}/${n}`, detail: { missing: sortStrings(missing), incomplete: sortStrings(partialFiles), requiredSections: g.required }, next: 'Author guidance YAML (8 sections, every claim cited) for each element listed.' };
    }
    const r = facts.react;
    if (!r?.ok) {
      ms[3] = notMeasured(ms[3], `React wrappers unreadable: ${r?.error ?? 'not loaded'}`);
      ms[4] = notMeasured(ms[4], `React wrappers unreadable: ${r?.error ?? 'not loaded'}`);
    } else {
      const wrapped = comps.filter((c) => r.byTag.has(c.tag));
      ms[3] = { ...ms[3], measured: true, inputs: ['repo: libs/al-react/src/index.ts + components/*'], value: r4(ratio(wrapped.length, n)), score: ratio(wrapped.length, n), display: `${wrapped.length}/${n}`, detail: { unwrapped: sortStrings(comps.filter((c) => !r.byTag.has(c.tag)).map((c) => c.tag)), unparsed: r.unparsed }, next: 'Add the wrapper (plop) and export it from src/index.ts.' };
      const libraryEvents = new Set(comps.flatMap((c) => c.events));
      const issues = [];
      let okCount = 0;
      for (const c of wrapped) {
        const mapped = new Set(r.byTag.get(c.tag).events);
        const missing = c.events.filter((e) => !mapped.has(e));
        const dead = [...mapped].filter((e) => !libraryEvents.has(e));
        if (!missing.length && !dead.length) okCount++;
        else issues.push(`${c.tag}:${missing.length ? ` unmapped ${missing.join(', ')}` : ''}${dead.length ? ` dead ${dead.join(', ')}` : ''}`);
      }
      ms[4] = { ...ms[4], measured: true, inputs: ['repo: libs/al-react/src/components/*', 'repo: custom-elements.json'], value: r4(ratio(okCount, wrapped.length)), score: ratio(okCount, wrapped.length), display: `${okCount}/${wrapped.length}`, detail: { issues: sortStrings(issues) }, next: 'Map every @fires event in the wrapper `events` map; drop mappings nothing dispatches.' };
    }
  }
  const gates = facts.inputs['gates-run'];
  if (!gates?.present) ms[5] = notMeasured(ms[5], 'input gates-run.json absent (node scripts/run-gates.mjs --tier fast --json)');
  else if (!gates.ok) ms[5] = notMeasured(ms[5], `gates-run.json unusable: ${gates.error}`);
  else {
    const G = gates.data;
    const blocking = G.results.filter((x) => x.blocking);
    const passed = blocking.filter((x) => x.status === 'pass');
    const failing = blocking.filter((x) => x.status !== 'pass').map((x) => `${x.id} (${x.status})`);
    const warned = G.results.filter((x) => !x.blocking && x.status !== 'pass').map((x) => x.id);
    ms[5] = { ...ms[5], measured: true, inputs: [gates.file], sampleSize: blocking.length, value: r4(ratio(passed.length, blocking.length)), score: ratio(passed.length, blocking.length), display: `${passed.length}/${blocking.length} (tier ${G.tier ?? '?'})`, detail: { notPassing: failing, nonBlockingFailures: warned }, next: 'Fix the failing gates; re-run `pnpm verify` and save its --json.' };
  }
  return ms;
}

export function buildCompositionMetrics(facts, policy) {
  const out = [];
  for (const dash of policy.dashboards ?? []) {
    const fig = facts.inputs[`adherence:${dash.id}`];
    const code = facts.inputs[`code-adherence:${dash.id}`];
    let m = makeMetric(`adherence.figma.${dash.id}`, 'j', `${dash.label}: Figma adherence`, { unit: 'score', targetKey: 'adherence.figma' });
    if (!fig?.present) m = notMeasured(m, `input adherence/${dash.id}.json absent (figma_audit_adherence on the composition frame)`);
    else if (!fig.ok) m = notMeasured(m, `adherence/${dash.id}.json unusable: ${fig.error}`);
    else {
      const A = fig.data;
      const { caveats, partial } = inputCaveats(facts.inputs, [`adherence:${dash.id}`]);
      m = { ...m, measured: true, inputs: [fig.file], caveats, partial, value: A.score, score: A.score / 100, display: `${A.score}/100, ${A.errors} errors`, mustAlso: [{ label: '0 errors', ok: A.errors === 0 }, { label: 'tool pass', ok: A.pass }], detail: { componentCoverage: A.componentCoverage, tokenCoverage: A.tokenCoverage, warnings: A.warnings }, next: 'Rebuild off-system pieces as real instances; bind every literal.' };
    }
    out.push(m);
    let c = makeMetric(`adherence.code.${dash.id}`, 'j', `${dash.label}: code adherence`, { unit: 'score', targetKey: 'adherence.code' });
    if (!code?.present) c = notMeasured(c, `input code-adherence/${dash.id}.json absent (figma_audit_code_adherence on the pattern code)`);
    else if (!code.ok) c = notMeasured(c, `code-adherence/${dash.id}.json unusable: ${code.error}`);
    else {
      const A = code.data;
      const { caveats, partial } = inputCaveats(facts.inputs, [`code-adherence:${dash.id}`]);
      c = { ...c, measured: true, inputs: [code.file], caveats, partial, value: A.score, score: A.score / 100, display: `${A.score}/100, ${A.errors} errors`, mustAlso: [{ label: '0 errors', ok: A.errors === 0 }, { label: 'tool pass', ok: A.pass }], detail: { componentCoverage: A.componentCoverage, tokenCoverage: A.tokenCoverage, warnings: A.warnings }, next: 'Replace raw elements and literals with al-* components and --al-* tokens.' };
    }
    out.push(c);
  }
  return out;
}

// ── scoring ────────────────────────────────────────────────────────────────

/**
 * Overall readiness, 0..100. Each group's score is the weighted mean of its
 * metrics (NOT MEASURED scores 0; WAIVED counts as met); the overall is the
 * group-weighted mean. Two companions keep it honest: `measuredWeight` (how
 * much of the weight was measured at all) and `onMeasured` (the same mean over
 * measured metrics only — never the headline).
 */
export function scoreGroups(metrics, policy) {
  const groups = (policy.groups ?? []).map((g) => {
    const ms = metrics.filter((m) => m.group === g.id);
    const w = (m) => m.weight ?? 1;
    const eff = (m) => (m.status === STATUS.WAIVED ? 1 : m.status === STATUS.NOT_MEASURED ? 0 : m.score ?? 0);
    const total = ms.reduce((n, m) => n + w(m), 0);
    const measured = ms.filter((m) => m.status !== STATUS.NOT_MEASURED);
    const mw = measured.reduce((n, m) => n + w(m), 0);
    return {
      id: g.id,
      label: g.label,
      weight: g.weight,
      metrics: ms.length,
      pass: ms.filter((m) => m.status === STATUS.PASS || m.status === STATUS.WAIVED).length,
      open: ms.filter((m) => m.status === STATUS.OPEN).length,
      notMeasured: ms.filter((m) => m.status === STATUS.NOT_MEASURED).length,
      score: total ? r4(ms.reduce((n, m) => n + w(m) * eff(m), 0) / total) : 0,
      measuredFraction: total ? r4(mw / total) : 0,
      onMeasured: mw ? r4(measured.reduce((n, m) => n + w(m) * eff(m), 0) / mw) : null,
    };
  });
  const W = groups.reduce((n, g) => n + g.weight, 0) || 1;
  const readiness = groups.reduce((n, g) => n + g.weight * g.score, 0) / W;
  const measuredWeight = groups.reduce((n, g) => n + g.weight * g.measuredFraction, 0) / W;
  const mg = groups.filter((g) => g.onMeasured !== null);
  const mW = mg.reduce((n, g) => n + g.weight * g.measuredFraction, 0);
  const onMeasured = mW ? mg.reduce((n, g) => n + g.weight * g.measuredFraction * g.onMeasured, 0) / mW : null;
  const count = (st) => metrics.filter((m) => m.status === st).length;
  return {
    groups,
    overall: {
      readiness: Math.round(readiness * 1000) / 10,
      measuredWeight: r4(measuredWeight),
      onMeasured: onMeasured === null ? null : Math.round(onMeasured * 1000) / 10,
      metrics: metrics.length,
      pass: count(STATUS.PASS),
      waived: count(STATUS.WAIVED),
      open: count(STATUS.OPEN),
      notMeasured: count(STATUS.NOT_MEASURED),
    },
  };
}

// ── rendering ──────────────────────────────────────────────────────────────

const STATUS_CELL = { PASS: 'PASS', OPEN: 'OPEN', 'NOT MEASURED': 'not measured', WAIVED: 'WAIVED' };
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

/** The one-screen markdown. Deterministic: no clock, no commit, no absolute paths. */
export function renderMarkdown(board, { baseline = null } = {}) {
  const o = board.overall;
  const base = baseline ? new Map((baseline.metrics ?? []).map((m) => [m.id, m])) : null;
  const lines = [];
  lines.push(`# Parity scoreboard: ${board.project.name}`);
  lines.push('');
  lines.push(
    `**Readiness ${o.readiness}/100** · measured ${Math.round(o.measuredWeight * 100)}% of the weight · on measured metrics alone ${o.onMeasured ?? 'n/a'} · ` +
      `${o.pass} PASS${o.waived ? ` · ${o.waived} WAIVED` : ''} · ${o.open} OPEN · ${o.notMeasured} NOT MEASURED (of ${o.metrics})` +
      (baseline ? ` · baseline ${baseline.overall?.readiness ?? 'n/a'} (Δ ${Math.round((o.readiness - (baseline.overall?.readiness ?? 0)) * 10) / 10})` : ''),
  );
  lines.push('');
  lines.push('Not measured scores 0 and is never a pass; a target met on partial input stays OPEN. Detail per metric: the JSON twin.');
  lines.push('');
  lines.push(`| Metric | Value | Target | Status${base ? ' | Δ score' : ''} |`);
  lines.push(`|---|---|---|---${base ? '|---' : ''}|`);
  for (const g of board.groups) {
    lines.push(`| **${g.id.toUpperCase()}. ${esc(g.label)}** (w${g.weight}) | score ${Math.round(g.score * 100)} | | ${g.pass}/${g.metrics} pass${base ? ' |' : ''} |`);
    for (const m of board.metrics.filter((x) => x.group === g.id)) {
      const value = m.status === STATUS.NOT_MEASURED ? `— ${esc(m.reason)}` : esc(m.display) + (m.partial ? ' (partial)' : '');
      const why = [
        ...(m.sampleSize === 0 ? ['vacuous: 0 examined'] : []),
        ...(m.met && m.partial ? ['met on partial input'] : []),
        ...(m.mustAlso ?? []).filter((x) => !x.ok).map((x) => x.label),
      ];
      const status = STATUS_CELL[m.status] + (m.status === STATUS.OPEN && why.length ? ` (${esc(why.join('; '))})` : '');
      let delta = '';
      if (base) {
        const b = base.get(m.id);
        delta = b ? ` | ${Math.round(((m.score ?? 0) - (b.score ?? 0)) * 1000) / 10}` : ' | new';
      }
      lines.push(`| ${esc(m.id)} | ${value} | ${esc(m.target?.display ?? '')} | ${status}${delta} |`);
    }
  }
  lines.push('');
  const present = board.inputs.filter((i) => i.present);
  const absent = board.inputs.filter((i) => !i.present);
  lines.push(`**Inputs** (${board.inputsDir}): ${present.length}/${board.inputs.length} present.`);
  for (const i of present) {
    const prov = i.provenance ? `${i.provenance.capturedAt ?? 'capture time unrecorded'}${i.provenance.tool ? `, ${i.provenance.tool}` : ''}${i.provenance.figmaSource ? ` (${i.provenance.figmaSource})` : ''}` : 'provenance unrecorded';
    lines.push(`- ${i.id}: ${i.ok ? 'ok' : `UNUSABLE (${esc(i.error)})`}, ${i.files} file(s), ${prov}${i.fileCheck ? `, file ${i.fileCheck}` : ''}`);
  }
  if (absent.length) lines.push(`- absent: ${absent.map((i) => i.id).join(', ')}`);
  const acc = board.accepted;
  if (acc && acc.total) lines.push(`\n**Accepted (named, see config):** ${acc.summary}`);
  const waived = board.metrics.filter((m) => m.status === STATUS.WAIVED);
  if (waived.length) lines.push(`\n**Waived:** ${waived.map((m) => `${m.id} (${esc(m.waiver.reason)})`).join('; ')}`);
  lines.push('');
  return `${lines.join('\n')}\n`;
}

/** Which metrics moved between two boards (for --check output). */
export function diffBoards(a, b) {
  const am = new Map((a?.metrics ?? []).map((m) => [m.id, m]));
  const out = [];
  for (const m of b.metrics ?? []) {
    const o = am.get(m.id);
    if (!o) out.push(`+ ${m.id} ${m.status}`);
    else if (o.status !== m.status || o.value !== m.value || o.score !== m.score) out.push(`~ ${m.id}: ${o.status} ${o.display ?? ''} -> ${m.status} ${m.display ?? ''}`);
    am.delete(m.id);
  }
  for (const id of am.keys()) out.push(`- ${id}`);
  return out;
}
