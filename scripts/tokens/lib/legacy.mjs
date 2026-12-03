/**
 * legacy.mjs — what the v3 migration owes v2 consumers (TOK-05, #92).
 * Pure: the CLIs (check-token-legacy.mjs, codemod-token-rename.mjs) read files
 * and call these.
 */

/** Every `--al-*` / `$al-*` name a built artifact DECLARES, keyed by where it is declared. */
export function declaredNames({ projectCss = {}, axes = null, scss = '' }) {
  const byProject = {};
  for (const [project, css] of Object.entries(projectCss)) {
    byProject[project] = new Set([...css.matchAll(/(--al-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  }
  const axis = new Set();
  for (const def of Object.values(axes?.axes ?? {})) {
    for (const rule of def.rules) for (const n of Object.keys(rule.declarations)) axis.add(n);
    // Design-tool-only axis tokens (emitted: false, e.g. the motion transition
    // composites) are recorded here and nowhere else; that is where they live.
    for (const n of Object.keys(def.tokens ?? {})) axis.add(n);
  }
  const sass = new Set([...scss.matchAll(/\$al-([a-z0-9-]+)\s*:/g)].map((m) => `--al-${m[1]}`));
  return { byProject, axis, sass };
}

/**
 * The coverage verdict for every rename-map entry:
 *   missing   renamed / private / restructured, and not declared where it was -> FAIL
 *   pending   removed, still declared (its v2 token has not been deleted yet) -> report
 *   gone      removed and no longer declared -> ok
 */
export function coverage({ renameMap, declared }) {
  const missing = [];
  const pending = [];
  let kept = 0;
  let gone = 0;
  const projects = Object.keys(declared.byProject);
  for (const [name, e] of Object.entries(renameMap.entries)) {
    const where = projects.filter((p) => declared.byProject[p].has(name));
    const anywhere = where.length > 0 || declared.axis.has(name) || declared.sass.has(name);
    if (e.status === 'removed') {
      if (anywhere) pending.push(name);
      else gone += 1;
      continue;
    }
    // A name declared only on some projects is a hole for the others.
    // An axis role token is declared by <al-theme> for every project, and a
    // brand may also set it on :root, so axis/Sass presence covers all projects.
    // A design-tool-only axis token (the motion transition composites) is never
    // emitted as CSS under any name; its successor recorded in axes.json is it.
    const viaSuccessor = e.status === 'renamed' && declared.axis.has(e.new);
    const fullyKept = where.length === projects.length || declared.axis.has(name) || declared.sass.has(name) || viaSuccessor;
    if (fullyKept) kept += 1;
    else missing.push({ name, status: e.status, declaredIn: where });
  }
  return { missing, pending, kept, gone };
}

/** Old name -> new name for the mechanical (same value) renames only. */
export function rewriteTable(renameMap) {
  return Object.entries(renameMap.entries)
    .filter(([, e]) => e.status === 'renamed' && e.new)
    .map(([from, e]) => [from, e.new])
    .sort((a, b) => b[0].length - a[0].length);
}

const NAME_END = '(?![a-z0-9-])';

/**
 * Rewrite one file's text. Renamed names are replaced; every other v2 name
 * found is returned as a finding for a human (it has no 1:1 successor).
 */
export function rewriteText(text, renameMap, table = rewriteTable(renameMap)) {
  let out = text;
  const replaced = [];
  for (const [from, to] of table) {
    const re = new RegExp(from.replace(/[-]/g, '\\-') + NAME_END, 'g');
    const n = (out.match(re) ?? []).length;
    if (n) {
      out = out.replace(re, to);
      replaced.push({ from, to, count: n });
    }
  }
  const manual = [];
  for (const m of out.matchAll(/--al-[a-z0-9-]+/g)) {
    const e = renameMap.entries[m[0]];
    if (e && e.status !== 'renamed') manual.push({ name: m[0], status: e.status, hint: e.use ?? e.path ?? e.reason ?? null });
  }
  return { text: out, replaced, manual };
}
