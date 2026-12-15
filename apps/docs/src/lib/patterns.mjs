/**
 * PATTERNS — whole compositions (a dashboard, a settings page), rendered from
 * stories the library authors next to its components.
 *
 * WHERE THEY COME FROM. `<library>/patterns/<name>.stories.ts`, whose default
 * export's `title` starts with `Patterns/` — for the shared library
 * (`libs/al-web-components/patterns/`) and, on a system that declares one, for
 * its brand layer. Authored as stories, not here, for the same reason every
 * component preview is: a story is what the story fixture renders (so it can
 * be axe-measured and screenshot-tested) and what this site serialises with the
 * one extractor it already trusts (`examples.mjs` → `storiesFromFile`). There
 * is no second, hand-maintained copy of any pattern in this app. A pattern's
 * records (table rows, chart series, options) may live beside it in
 * `patterns/<name>.data.ts`: plain content with no DOM, which the extractor
 * keeps the way it keeps `fixtures/`.
 *
 * WHAT A PATTERN PAGE CARRIES. Every story in the file, in file order, each
 * with its rendered markup — and the result of checking that markup against
 * the manifest (`markup.mjs`). A pattern is the markup agents copy most, so an
 * element or attribute the library does not declare is reported on the page
 * and fails `check-docs-coverage.mjs`, never published silently.
 *
 * Property bindings (`.data=${rows}`) are refused exactly as for previews: a
 * pattern must be representable as static markup, because static markup is
 * what a reader copies. Data a component takes as an array is written as a
 * JSON attribute (`data='[…]'`, which Lit's Array converter parses).
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';
import { storiesFromFile } from './examples.mjs';
import { validateMarkup, vocabularyFor } from './markup.mjs';

const REPO_ROOT = repoRoot();

/** Directory name, inside a library root, that holds pattern stories. */
export const PATTERNS_DIR = 'patterns';

/** A pattern story's title must start with this. */
export const PATTERN_TITLE_PREFIX = 'Patterns/';

/** The library roots (repo-relative) one design system reads patterns from. */
export function patternRootsFor(context) {
  const roots = ['libs/al-web-components'];
  if (context.project.brandLayer?.root) roots.push(context.project.brandLayer.root);
  return roots;
}

/**
 * The placeholder a pattern's prose uses for "this design system's stylesheet".
 *
 * Patterns live in the SHARED library and are published on every design
 * system's site, so their page-shell instructions cannot name one bundle: a
 * pattern that said `project/altitude.css` told a Southleft reader, on a page
 * rendered under `project/southleft.css`, to load Altitude's palette and type.
 * The prose writes `project/<id>.css`; each site substitutes its own id.
 */
export const PROJECT_BUNDLE_PLACEHOLDER = 'project/<id>.css';

/** `text` with the bundle placeholder resolved for `context`'s design system. */
export function forProject(text, context) {
  if (typeof text !== 'string' || !context?.project?.id) return text;
  return text.split(PROJECT_BUNDLE_PLACEHOLDER).join(`project/${context.project.id}.css`);
}

/**
 * A pattern's markup as it may be EMBEDDED in a docs page, which is not the
 * markup a reader copies.
 *
 * A pattern is a whole page, so it has its own `<main>` and its own `h1`. The
 * docs page around the stage already has both (Shell.astro's `<main id="main">`,
 * the pattern title), so embedding the markup verbatim nested one main landmark
 * in another (non-conforming HTML; axe landmark-main-is-top-level and
 * landmark-no-duplicate-main) and gave the page a second h1: a screen-reader
 * user jumping to "main" could land in the demo. The stage copy therefore uses
 * a plain `<div data-pattern-main>` for the main element and an `h2` for any
 * `h1` (an `al-heading`'s size comes from `variant`, not its level, so nothing
 * moves). The MARKUP block and the `.md` twin keep `story.html` unchanged.
 *
 * @param {string} html
 * @returns {string}
 */
export function stageMarkup(html) {
  return String(html ?? '')
    .replace(/<main(?=[\s>])/g, '<div data-pattern-main')
    .replace(/<\/main>/g, '</div>')
    .replace(/(<al-heading\b[^>]*?\btagName=)(["'])h1\2/gi, '$1$2h2$2')
    .replace(/<h1(?=[\s>])/g, '<h2')
    .replace(/<\/h1>/g, '</h2>');
}

const kebab = (text) =>
  String(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();

/**
 * Every pattern under the given roots, rendered and checked.
 *
 * Exposed with explicit roots so a gate (or a test) can point it at a fixture
 * directory; `patternsFor(context)` is the production entry point.
 *
 * @param {string[]} roots repo-relative or absolute library roots
 * @param {object} context the design-system context the markup is checked against
 */
export async function patternsFrom(roots, context) {
  const vocabulary = vocabularyFor(context);
  const patterns = [];
  const skipped = [];
  const bySlug = new Map();

  for (const root of roots) {
    const absoluteRoot = path.isAbsolute(root) ? root : path.join(REPO_ROOT, ...root.split('/'));
    const dir = path.join(absoluteRoot, PATTERNS_DIR);
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((name) => name.endsWith('.stories.ts'))
      .sort();

    for (const name of files) {
      const file = path.join(dir, name);
      const relative = path.relative(REPO_ROOT, file).split(path.sep).join('/');
      const source = fs.readFileSync(file, 'utf8');
      const title = source.match(/^\s*title:\s*['"]([^'"]+)['"]/m)?.[1] ?? null;
      if (!title || !title.startsWith(PATTERN_TITLE_PREFIX)) {
        skipped.push({ file: relative, reason: `title is ${title ? `"${title}"` : 'missing'}; a pattern's title starts with "${PATTERN_TITLE_PREFIX}"` });
        continue;
      }

      const evaluated = await storiesFromFile(file);
      const segments = title.slice(PATTERN_TITLE_PREFIX.length).split('/').filter(Boolean);
      const slug = kebab(name.replace(/\.stories\.ts$/, ''));
      const clash = bySlug.get(slug);
      if (clash) {
        throw new Error(
          `Two pattern files claim the route /templates/${slug}: ${clash.source} and ${relative}. Rename one of them.`,
        );
      }

      const stories = evaluated.stories.map((story) => {
        const check = story.ok ? validateMarkup(story.html, vocabulary) : { tags: [], errors: [], warnings: [] };
        return {
          ...story,
          description: forProject(story.description, context),
          stageHtml: story.ok ? stageMarkup(story.html) : '',
          id: kebab(story.story),
          tags: check.tags,
          errors: check.errors,
          warnings: check.warnings,
        };
      });
      const components = [...new Set(stories.flatMap((story) => story.tags))]
        .map((tag) => context.registry.components.find((component) => component.tag === tag) ?? { tag, slug: null, name: tag })
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));

      /*
       * A PATTERN THAT SHOWS NOTHING IS A FAILURE, NOT AN EMPTY PAGE. When the
       * module does not evaluate in isolation (a glyph map built from a
       * stripped import: "bell is not defined"), exports no story, or none of
       * its stories renders, the page would publish a title and no markup, the
       * index card "0 VARIANTS", and the gate "0/0 stories rendered". The
       * reason is kept on the pattern (`ok: false`, `reason`), every surface
       * renders it, and check-docs-coverage.mjs fails on it.
       */
      const problem = evaluated.reason
        ? evaluated.reason
        : !stories.length
          ? 'the stories file exports no story'
          : !stories.some((story) => story.ok)
            ? `no story rendered (${stories.map((story) => `${story.name}: ${story.reason}`).join('; ')})`
            : !evaluated.ok
              ? 'the stories file did not evaluate'
              : null;
      const reason = problem ? String(problem).replace(/[.\s]+$/, '') : null;

      const pattern = {
        slug,
        title,
        name: segments[segments.length - 1] ?? slug,
        group: segments.slice(0, -1).join(' / ') || null,
        description: forProject(evaluated.meta.description || '', context),
        source: relative,
        ok: !reason,
        reason,
        stories,
        components,
        errors: stories.flatMap((story) => story.errors.map((error) => `${story.name}: ${error}`)),
        warnings: stories.flatMap((story) => story.warnings.map((warning) => `${story.name}: ${warning}`)),
        unrendered: stories.filter((story) => !story.ok).map((story) => ({ story: story.name, reason: story.reason })),
      };
      bySlug.set(slug, pattern);
      patterns.push(pattern);
    }
  }

  patterns.sort((a, b) => (a.group ?? '').localeCompare(b.group ?? '') || a.name.localeCompare(b.name));
  return { patterns, skipped, roots };
}

const CACHE = new Map();

/**
 * Which pattern files exist and when each last changed — the cache key. Keyed
 * on this rather than the project alone for the reason `examples.mjs` keys its
 * cache on story mtimes: the stories sit outside the app's module graph, so in
 * `astro dev` an edit to one would otherwise never reach the page. A pattern's
 * `<name>.data.ts` counts too: the story renders its markup from that data.
 */
function stampFor(roots) {
  return roots
    .map((root) => {
      const dir = path.join(REPO_ROOT, ...root.split('/'), PATTERNS_DIR);
      if (!fs.existsSync(dir)) return `${root}:-`;
      return fs
        .readdirSync(dir)
        .filter((name) => name.endsWith('.stories.ts') || name.endsWith('.data.ts'))
        .sort()
        .map((name) => `${name}@${fs.statSync(path.join(dir, name)).mtimeMs}`)
        .join(',');
    })
    .join('|');
}

/** The patterns one design system's site documents. Memoised per project and per file state. */
export function patternsFor(context) {
  const roots = patternRootsFor(context);
  const key = `${context.project.id}::${stampFor(roots)}`;
  if (!CACHE.has(key)) CACHE.set(key, patternsFrom(roots, context));
  return CACHE.get(key);
}
