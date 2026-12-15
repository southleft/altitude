#!/usr/bin/env node
/**
 * codemod-token-rename.mjs — moves call sites from v2 token names to v3 ones,
 * driven by .altitude/token-rename-map.json (TOK-05, #92; run for real in
 * TOK-12, #99).
 *
 * Only `renamed` entries are rewritten: those are value-identical by
 * construction (check:token-equivalence proves it per context). Every other v2
 * name found is REPORTED with the map's hint and never touched:
 *   private        a primitive; the call site needs a semantic token, which is
 *                  a design choice, not a text substitution
 *   restructured   a typography shorthand; the fix is a recipe mixin
 *   removed        gone on purpose; the map says what to use instead
 *
 *   node libs/al-web-components/styles/scripts/migrate-v3/codemod-token-rename.mjs              dry run: counts per file
 *   node libs/al-web-components/styles/scripts/migrate-v3/codemod-token-rename.mjs --write      apply the renames
 *   … --docs                     also scan .altitude/*.md, AGENTS.md, CLAUDE.md, llms.txt, .claude/skills
 *   … --root <dir>               scan <dir> only (self-test)
 *   … --list                     print every manual finding, not just counts
 *
 * Never scans .claude/worktrees/, dist folders, node_modules, the token source
 * or the rename map itself.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rewriteText, rewriteTable } from './legacy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const argv = process.argv.slice(2);
const WRITE = argv.includes('--write');
const LIST = argv.includes('--list');
const rootArg = argv.includes('--root') ? path.resolve(argv[argv.indexOf('--root') + 1]) : null;

const CODE_ROOTS = [
  'libs/al-web-components/components',
  'libs/al-web-components/fixtures',
  'libs/al-web-components/styles',
  'libs/al-web-components/directives',
  'libs/al-web-components/controllers',
  'libs/al-web-components/motion',
  'libs/al-web-components/theme-engine',
  'libs/al-react/src',
  'libs/sl-web-components',
  'apps',
];
const DOC_ROOTS = ['.altitude', '.claude/skills', 'AGENTS.md', 'CLAUDE.md', 'llms.txt', 'MIGRATION.md'];
const EXTS = new Set(['.scss', '.css', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.astro', '.svelte', '.html', '.vue', '.md', '.mdx']);
const SKIP = new Set(['node_modules', 'dist', 'dist-vite', 'dist', 'storybook-static', '.astro', '.angular', '.svelte-kit', 'build', 'tokens', 'worktrees', 'baselines', 'ai-readiness', 'token-sync']);
const SKIP_FILES = new Set(['token-rename-map.json', 'TOKEN-ARCHITECTURE.md']);
// Paths that name v2 tokens ON PURPOSE through v3 (relative to the repo root):
const SKIP_PATHS = [
  'libs/al-web-components/theme-engine', // writes v2 names for compat; v3 ones come from v3-names.ts
  'libs/al-web-components/styles/tokens/token-build.mjs', // the build that emits the legacy names
  'apps/docs/src/lib/tokens.mjs', // its comments record the v2 history
  'apps/enhance', // retired fixture; public/browser is a built bundle
  'apps/open-pencil', // separate Bun workspace that may pin the published v2 package (#110)
].map((p) => path.join(ROOT, p));

function* files(p) {
  if (!fs.existsSync(p) || SKIP_PATHS.some((s) => p === s || p.startsWith(s + path.sep))) return;
  const st = fs.statSync(p);
  if (st.isFile()) {
    if (EXTS.has(path.extname(p)) && !SKIP_FILES.has(path.basename(p))) yield p;
    return;
  }
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    if (e.isDirectory() && SKIP.has(e.name)) continue;
    yield* files(path.join(p, e.name));
  }
}

const renameMap = JSON.parse(fs.readFileSync(path.join(ROOT, '.altitude/token-rename-map.json'), 'utf8'));
const table = rewriteTable(renameMap);
const roots = rootArg ? [rootArg] : [...CODE_ROOTS, ...(argv.includes('--docs') ? DOC_ROOTS : [])].map((r) => path.join(ROOT, r));

let filesChanged = 0;
let renames = 0;
const manual = new Map(); // name -> { status, hint, sites }
for (const root of roots) {
  for (const file of files(root)) {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.includes('--al-')) continue;
    const r = rewriteText(text, renameMap, table);
    const rel = path.relative(ROOT, file);
    if (r.replaced.length) {
      filesChanged += 1;
      const n = r.replaced.reduce((a, x) => a + x.count, 0);
      renames += n;
      console.log(`${WRITE ? 'rewrote' : 'would rewrite'} ${String(n).padStart(4)}  ${rel}`);
      if (WRITE) fs.writeFileSync(file, r.text);
    }
    for (const m of r.manual) {
      if (!manual.has(m.name)) manual.set(m.name, { ...m, sites: [] });
      manual.get(m.name).sites.push(rel);
    }
  }
}

console.log(`\ncodemod-token-rename: ${renames} rename(s) in ${filesChanged} file(s)${WRITE ? '' : ' (dry run; --write applies)'}`);
const byStatus = {};
for (const m of manual.values()) byStatus[m.status] = (byStatus[m.status] ?? 0) + m.sites.length;
console.log(`manual follow-up: ${manual.size} v2 name(s) with no 1:1 successor, ${Object.entries(byStatus).map(([k, v]) => `${v} ${k}`).join(', ') || 'none'}`);
if (LIST) {
  for (const m of [...manual.values()].sort((a, b) => b.sites.length - a.sites.length)) {
    console.log(`  ${m.name} [${m.status}] x${m.sites.length}${m.hint ? ` — ${m.hint}` : ''}`);
    for (const s of [...new Set(m.sites)].slice(0, 5)) console.log(`      ${s}`);
  }
}
