/**
 * guidance-source.mjs — the authored component GUIDANCE
 * (`apps/docs/src/content/guidance/**.yaml`), read for the Node-side Figma
 * metadata generators (`build-metadata-ops.mjs`, `build-annotation-ops.mjs`).
 *
 * WHY A SEPARATE READER. The docs site loads guidance as an Astro content
 * collection, and `getCollection()` only exists inside Astro. The MCP reads the
 * BUILT `dist/docs/guidance.json`, which a fresh checkout does not have. A Figma
 * payload generator has to be deterministic from TRACKED files, so it reads the
 * YAML itself — and it must read it exactly the way the docs site does, or the
 * canvas and the docs page describe one component two ways. Two rules make that
 * true:
 *
 *   1. SAME PARSER. `js-yaml`, resolved THROUGH the docs app's own `astro`
 *      dependency (Astro's `file()`/`glob()` loaders call `yaml.load`). Nothing
 *      is added to any package.json: if the docs app cannot resolve it, the
 *      docs site cannot build either, and the error says so.
 *   2. SAME LOOKUP. `apps/docs/src/lib/guidance.mjs guidanceFor()`: a brand
 *      layer's component reads `guidance/<project-id>/<slug>.yaml`, the base
 *      library keeps the flat path, and there is deliberately NO fallback from a
 *      layer component to the base file (inheriting advice about a component the
 *      brand replaced is the wrong answer; "not yet authored" is the honest one).
 *
 * The docs build schema-validates every file (`apps/docs/src/content.config.ts`);
 * this reader re-checks only the shape it relies on, and THROWS on a file that
 * breaks it rather than emitting a payload built from half a file.
 *
 * Import-safe: nothing runs at import time (check-parse.mjs imports every
 * module in this directory).
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** Repo-relative home of the guidance collection. */
export const GUIDANCE_DIR = 'apps/docs/src/content/guidance';

let yamlModule = null;
function yaml() {
  if (yamlModule) return yamlModule;
  try {
    const fromDocs = createRequire(join(ROOT, 'apps/docs/package.json'));
    const fromAstro = createRequire(fromDocs.resolve('astro/package.json'));
    yamlModule = fromAstro('js-yaml');
  } catch (err) {
    throw new Error(
      `[guidance] cannot load js-yaml through apps/docs -> astro (${String(err.message).split('\n')[0]}). ` +
        'The guidance YAML is parsed with the docs site\'s own parser and no dependency is added for it: ' +
        'run `pnpm install` so apps/docs resolves astro.',
    );
  }
  return yamlModule;
}

/** `@…/components/button/button.ts` -> `button` (the docs slug), or null. */
export function slugOfContract(contract) {
  const m = /\/components\/([a-z0-9-]+)\/\1\.ts$/.exec(String(contract?.bindings?.code?.importPath ?? ''));
  return m ? m[1] : null;
}

/**
 * Repo-relative guidance path for one contract, or null when the contract names
 * no `components/<dir>/<dir>.ts` module (the al-icon-* glyph entries).
 *
 * @param {object} project a resolved ds-project (`resolveProject(id)`)
 * @param {object} contract a parsed `<tag>.contract.json`
 */
export function guidanceFileFor(project, contract) {
  const slug = slugOfContract(contract);
  if (!slug) return null;
  const layerWorkspace = project?.brandLibrary?.workspace ?? null;
  const fromLayer = Boolean(layerWorkspace) && contract.bindings?.code?.workspace === layerWorkspace;
  return fromLayer ? `${GUIDANCE_DIR}/${project.id}/${slug}.yaml` : `${GUIDANCE_DIR}/${slug}.yaml`;
}

const isLine = (v) => typeof v === 'string' && v.trim().length > 0;

/** The shape this reader relies on; a file that breaks it throws, naming itself. */
function checkShape(data, file) {
  const problems = [];
  if (!data || typeof data !== 'object') problems.push('not a YAML mapping');
  else {
    if (!isLine(data.purpose)) problems.push('purpose: missing');
    for (const key of ['whenToUse', 'dos', 'donts', 'accessibility', 'content']) {
      if (data[key] !== undefined && !(Array.isArray(data[key]) && data[key].every(isLine))) {
        problems.push(`${key}: must be a list of strings`);
      }
    }
    if (data.whenNotToUse !== undefined) {
      const ok =
        Array.isArray(data.whenNotToUse) &&
        data.whenNotToUse.every((row) => row && isLine(row.text) && (row.instead === undefined || isLine(row.instead)));
      if (!ok) problems.push('whenNotToUse: must be a list of { text, instead? }');
    }
  }
  if (problems.length) throw new Error(`[guidance] ${file}: ${problems.join('; ')}`);
}

const cache = new Map();

/**
 * One contract's guidance.
 *
 * @returns {{ file: string|null, data: object|null, reason: string|null }}
 *   `data` is null with a `reason` when nothing is authored — absence is a
 *   value the callers render, never a silent skip.
 */
export function loadGuidance(project, contract) {
  const file = guidanceFileFor(project, contract);
  if (!file) return { file: null, data: null, reason: 'the contract names no components/<dir>/<dir>.ts module' };
  if (cache.has(file)) return cache.get(file);
  const abs = join(ROOT, file);
  let result;
  if (!existsSync(abs)) {
    result = { file, data: null, reason: `no guidance authored (${file} does not exist)` };
  } else {
    const data = yaml().load(readFileSync(abs, 'utf8'), { filename: file });
    checkShape(data, file);
    result = { file, data, reason: null };
  }
  cache.set(file, result);
  return result;
}

/* ── text helpers shared by both metadata generators ───────────────────── */

/** Collapse whitespace and drop markdown bold (Figma description boxes render no markup). */
export function flat(text) {
  return String(text ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

/** Abbreviations whose full stop is not a sentence end. */
const ABBREVIATION = /\b(?:e\.g|i\.e|etc|vs|cf|approx|incl|no)\.$/i;

/**
 * The first sentence of an authored line, for the places that show a short
 * form (a set description) while the full text lives in an annotation and on
 * the docs page.
 *
 * A sentence ends at `.`, `!` or `?` followed by whitespace and a capital,
 * backtick, quote, bracket or `<` — or at the end of the text. An abbreviation
 * does not end one, and neither does a fragment under 25 characters (a lead-in
 * such as "Rarely." is not a usable summary on its own). Never cuts mid-word:
 * when no boundary qualifies, the whole line is returned.
 */
export function firstSentence(text) {
  const line = flat(text);
  const boundary = /[.!?](?=\s+[A-Z`"'([<]|$)/g;
  let m;
  while ((m = boundary.exec(line))) {
    const head = line.slice(0, m.index + 1);
    if (ABBREVIATION.test(head)) continue;
    if (head.length < 25 && m.index + 1 < line.length) continue;
    return head;
  }
  return line;
}
