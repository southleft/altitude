#!/usr/bin/env node
/**
 * collect-set-metadata.mjs: the READ-ONLY figma_execute payload that produces the
 * parity scoreboard's `set-metadata.json` (scripts/ai-readiness/build-parity-scoreboard.mjs,
 * group h: description, documentation link, annotations, dev resources per set).
 *
 *   node scripts/ai-readiness/snippets/collect-set-metadata.mjs   # prints the payload
 *
 * Pass the printed code as figma_execute `code` with the Altitude library file
 * pinned (figma_navigate lock, then verify figma.root.name + figma.fileKey), and
 * save the returned value as <inputs>/set-metadata.json. The result carries
 * `fileKey`, which the scoreboard checks against the project's file.
 *
 * Why a payload and not a standard tool: no Figma Console tool returns a set's
 * documentationLinks, and reading description + annotations + dev resources set
 * by set costs three tool calls per set. This reads all four facts in one pass
 * and writes nothing. `devResources: null` means "could not be read" (Figma
 * answers dev-resource calls only while the file's window is focused); the
 * scoreboard treats that as unknown (partial), never as "none".
 *
 * Category NAMES come from `AnnotationCategory.label` (@figma/plugin-typings
 * 1.114.0: id, label, color, isPreset — there is no `name`; reading `c.name`
 * left every categoryName null, so `sets.annotations` could never pass). Each
 * note also carries its `categoryId`, so a category the file no longer resolves
 * reads as UNKNOWN (an id with no name), never as "uncategorized".
 *
 * Kept as a string so `eslint .` never parses plugin code (top-level `return`).
 * The payload must not contain a backtick or a dollar-brace sequence.
 */
import { pathToFileURL } from 'node:url';

export const COLLECT_SET_METADATA = `await figma.loadAllPagesAsync();
const categoryNames = {};
try {
  for (const c of await figma.annotations.getAnnotationCategoriesAsync()) categoryNames[c.id] = c.label || c.name || null;
} catch (e) {}
const DEADLINE = Date.now() + 90000;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
const pageOf = (n) => { let p = n.parent; while (p && p.type !== 'PAGE') p = p.parent; return p ? p.name : null; };
const nodes = figma.root
  .findAllWithCriteria({ types: ['COMPONENT_SET', 'COMPONENT'] })
  .filter((n) => n.type === 'COMPONENT_SET' || !(n.parent && n.parent.type === 'COMPONENT_SET'));
const sets = [];
let timeouts = 0;
for (const n of nodes) {
  let devResources = null;
  if (Date.now() < DEADLINE && timeouts < 3) {
    try { devResources = (await withTimeout(n.getDevResourcesAsync(), 4000)).map((r) => r.url); }
    catch (e) { if (String(e).includes('timeout')) timeouts++; }
  }
  let annotations = [];
  try { annotations = (n.annotations || []).map((a) => ({ categoryId: a.categoryId || null, categoryName: a.categoryId ? (categoryNames[a.categoryId] || null) : null })); }
  catch (e) { annotations = []; }
  sets.push({
    nodeId: n.id,
    name: n.name,
    type: n.type,
    page: pageOf(n),
    description: n.description || '',
    documentationLinks: (n.documentationLinks || []).map((l) => l.uri),
    annotations,
    devResources,
  });
}
return { fileKey: figma.fileKey || null, fileName: figma.root.name, devResourceTimeouts: timeouts, sets };
`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.stdout.write(COLLECT_SET_METADATA);
