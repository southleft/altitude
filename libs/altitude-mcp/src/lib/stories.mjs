// Reads a component's `.stories.ts` `title:` field and derives three things
// from it: the story TITLE (the docs sidebar taxonomy, "Atoms/Button"), the
// docs-site URL, and the story KIND id the story fixture keys its stories by
// (`atoms-button`, as in `iframe.html?id=atoms-button--default`), computed with
// the CSF id-sanitization algorithm the stories still follow.
//
// `storyId` (`<kind>--docs`) is DEPRECATED. It named a Storybook autodocs page,
// and Storybook was retired on 2026-08-25, so it resolves nowhere. It is still
// returned — MCP responses are additive-only (tools.mjs header) — and every
// object carrying it says so in a `deprecated` map.
//
// We parse the `.stories.ts` source directly rather than any built index,
// because the story files are tracked in git and always present.

import { readFileSync, existsSync } from 'node:fs';
import { WC_ROOT } from './paths.mjs';
import { resolveProject } from './ds-project.mjs';

// The deployed docs base is PER DESIGN-SYSTEM PROJECT (Altitude serves at
// /docs, Southleft at /docs/southleft), so it is read from
// `.altitude/ds-projects.json` rather than hardcoded here. Callers that pass no
// project get the registry default.
const resolveFor = (project) =>
  project && typeof project === 'object' && (project.storybook || project.docs)
    ? project
    : resolveProject(typeof project === 'string' ? project : null);

/**
 * Where a component's documentation lives for this project.
 *
 * The docs site. Both Storybooks are retired (Southleft 2026-08-23, Altitude
 * 2026-08-25) and no registry entry carries a `storybook` block any more; the
 * Storybook branch below only keeps a third-party registry that still declares
 * one working.
 *
 * Returns null when a project has neither, so callers omit the URL rather than
 * emitting a broken one.
 */
const docsBaseFor = (project) => {
  const p = resolveFor(project);
  if (p.docs?.productionBase) return { base: p.docs.productionBase, kind: 'docs' };
  if (p.storybook?.productionBase) return { base: p.storybook.productionBase, kind: 'storybook' };
  return null;
};

/** CSF `sanitize()` — the toId() algorithm story ids are built with. */
function sanitize(part) {
  return part
    .toLowerCase()
    .replace(/[ ’–—]/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

/** "Atoms/Accordion Panel" -> "atoms-accordion-panel" */
function titleToKindId(title) {
  return title
    .split('/')
    .map(sanitize)
    .filter(Boolean)
    .join('-');
}

/** `components/button/button.ts` -> `components/button/button.stories.ts` (absolute). */
function storiesPathFor(modulePath, libraryRoot = WC_ROOT) {
  const storiesRelative = modulePath.replace(/\.ts$/, '.stories.ts');
  return `${libraryRoot}/${storiesRelative}`.replace(/\\/g, '/');
}

// Memoized per (stories file, project identity) — computeParity() calls this
// once per roster component per report, which used to mean ~105 existsSync +
// readFileSync + regex runs on every report (spec 2026-08-27-parity-system-
// audit-remediation, R5). Same convention as cem.mjs's path-keyed cache: a
// story TITLE edit during a long-lived server session needs a restart to show,
// which was already true of the CEM it renders next to.
const storyInfoCache = new Map();

/**
 * @param {string} modulePath CEM module path, e.g. "components/button/button.ts"
 * @param {object|string} [project] resolved DS project, id, or omit for default —
 *        selects which docs site `docsUrl` points at.
 * @returns {{title:string, kindId:string, storyId:string, docsUrl:string|null, storiesFile:string,
 *            deprecated:{storyId:string}}|null}
 */
export function getStoryInfo(modulePath, project) {
  const resolved = project && typeof project === 'object' && project.resolved ? project : null;
  const storiesFile = storiesPathFor(modulePath, resolved?.resolved?.libraryRoot ?? WC_ROOT);
  const cacheKey = `${storiesFile}::${resolved?.id ?? (typeof project === 'string' ? project : '')}`;
  if (storyInfoCache.has(cacheKey)) return storyInfoCache.get(cacheKey);
  const result = computeStoryInfo(modulePath, project, storiesFile);
  storyInfoCache.set(cacheKey, result);
  return result;
}

function computeStoryInfo(modulePath, project, storiesFile) {
  if (!existsSync(storiesFile)) return null;
  const src = readFileSync(storiesFile, 'utf8');
  const m = /title:\s*['"]([^'"]+)['"]/.exec(src);
  if (!m) return null;
  const title = m[1];
  const kindId = titleToKindId(title);
  const storyId = `${kindId}--docs`;
  return {
    title,
    /** The story fixture's kind id: its stories are `<kindId>--<story-export>`. */
    kindId,
    /** DEPRECATED — see the header. */
    storyId,
    // A docs-site URL is a plain path; a Storybook URL needs its ?path= query.
    // The docs slug is the component DIRECTORY from the CEM module path
    // ("components/button/button.ts" -> "button"), which is exactly the route
    // apps/docs generates (src/lib/registry.mjs keeps only elements declared by
    // components/<dir>/<dir>.ts, so the directory IS the slug).
    docsUrl: (() => {
      const d = docsBaseFor(project);
      if (!d) return null;
      if (d.kind === 'storybook') return `${d.base}/?path=/docs/${storyId}`;
      const slug = modulePath.split('/').filter(Boolean).at(-2);
      return slug ? `${d.base}/components/${slug}` : null;
    })(),
    storiesFile,
    deprecated: {
      storyId: 'A retired Storybook autodocs id (Storybook was retired on 2026-08-25); resolves nowhere. Use docsUrl, or kindId for the story fixture.',
    },
  };
}
