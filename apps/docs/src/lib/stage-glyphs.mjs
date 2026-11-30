/**
 * The icon glyphs the docs' live stages need, registered once for the site.
 *
 * WHY THIS EXISTS. A story registers the glyphs it draws at module scope:
 *
 *   import { bell, squaresFour } from '../icon/glyphs';
 *   registerIcons({ bell, 'squares-four': squaresFour });
 *
 * The docs never run that module. `examples.mjs` evaluates an ISOLATED copy
 * (every import and every `registerIcons(...)` call stripped) to serialise the
 * markup, and `LiveRuntime.astro` then upgrades that markup with the package's
 * root bundle, which registers only the ~20 glyphs its own components use. So
 * `<al-icon name="bell">` reached the page with nothing to draw: 13 of the
 * inventory dashboard's 17 glyphs, 8 of the trader dashboard's, and the icons
 * in the side-nav, stepper, breadcrumbs, file-upload, menu and tab previews
 * were empty boxes (2026-11-30).
 *
 * WHAT IT DOES. Reads, from the same story files this site renders, every
 * glyph a story imports from `icon/glyphs`, and emits one module that imports
 * exactly those glyphs from the published package and registers them under
 * their kebab names. `astro.config.mjs` serves it as `STAGE_GLYPHS_ID`, and
 * `LiveRuntime.astro` imports it beside the root bundle. A story that starts
 * using a new glyph is covered by the next build with nothing to maintain.
 *
 * WHY NOT `icon/lazy`. That is the package's own resolver, but its built file
 * inlines Vite's `__vitePreload` helper, and the consuming Vite (8.2, through
 * Astro 7) injects a second one and fails to parse the module. It also costs
 * ~13 KB and a request per glyph. Named imports from `icon/glyphs` are
 * tree-shaken to what is named here.
 *
 * Node only, build time only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';

/** The Vite module id `astro.config.mjs` serves and `LiveRuntime.astro` imports. */
export const STAGE_GLYPHS_ID = 'virtual:al-docs-stage-glyphs';

/** Package subpaths the generated module imports from (the `./components/icon/*` export). */
const GLYPHS_SPECIFIER = '@southleft/al-web-components/components/icon/glyphs';
const REGISTRY_SPECIFIER = '@southleft/al-web-components/components/icon/registry';

/**
 * `glyphs.ts` export name → kebab glyph name, read from the module itself
 * (`export { default as packageIcon } from './phosphor/package';`), so the
 * reserved-word renames (`packageIcon`, `exportIcon`, `functionIcon`) need no
 * second copy of the rule here.
 *
 * @param {string} glyphsSource text of `components/icon/glyphs.ts`
 * @returns {Map<string, string>}
 */
export function glyphExportMap(glyphsSource) {
  const map = new Map();
  const line = /export\s*\{\s*default\s+as\s+([A-Za-z_$][\w$]*)\s*\}\s*from\s*['"]\.\/phosphor\/([a-z0-9-]+)['"]/g;
  for (const [, exportName, kebab] of String(glyphsSource).matchAll(line)) map.set(exportName, kebab);
  return map;
}

/**
 * The export names a module imports from an `icon/glyphs` module, relative
 * (`../icon/glyphs`, `../components/icon/glyphs`) or by package subpath.
 * `import { a as b }` yields `a`, the name `glyphs.ts` exports.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function glyphImportsIn(source) {
  const names = [];
  const statement = /import\s*\{([^}]*)\}\s*from\s*['"]([^'"]*\/icon\/glyphs(?:\.[jt]s)?)['"]/g;
  for (const [, clause] of String(source).matchAll(statement)) {
    for (const part of clause.split(',')) {
      const imported = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim();
      if (imported && !/^type$/.test(imported)) names.push(imported);
    }
  }
  return names;
}

/**
 * Every glyph the given story files import, as kebab names.
 *
 * @param {string[]} files absolute paths; unreadable ones are skipped (the
 *   preview pipeline already reports a missing story)
 * @param {Map<string, string>} exportMap from `glyphExportMap`
 * @returns {{ names: string[], unknown: { file: string, name: string }[] }}
 *   `unknown` lists imports `glyphs.ts` does not export: the caller fails on
 *   them rather than shipping a blank icon quietly.
 */
export function stageGlyphNames(files, exportMap) {
  const names = new Set();
  const unknown = [];
  for (const file of files) {
    let source;
    try {
      source = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const exportName of glyphImportsIn(source)) {
      const kebab = exportMap.get(exportName);
      if (kebab) names.add(kebab);
      else unknown.push({ file, name: exportName });
    }
  }
  return { names: [...names].sort(), unknown };
}

/**
 * The story files this site renders: each documented component's
 * `<slug>.stories.ts` (the file `examples.mjs` reads), and every pattern story
 * under each design system's pattern roots (the files `patterns.mjs` reads).
 *
 * @param {object[]} contexts `CONTEXTS` from context.mjs
 * @param {(context: object) => string[]} patternRootsFor from patterns.mjs
 * @returns {string[]} absolute, de-duplicated, sorted
 */
export function stageStoryFiles(contexts, patternRootsFor) {
  const root = repoRoot();
  const files = new Set();
  for (const context of contexts) {
    for (const component of context.registry.components) {
      if (!component.libraryRoot) continue;
      files.add(path.join(component.libraryRoot, 'components', component.slug, `${component.slug}.stories.ts`));
    }
    for (const libraryRoot of patternRootsFor(context)) {
      const dir = path.join(path.isAbsolute(libraryRoot) ? libraryRoot : path.join(root, ...libraryRoot.split('/')), 'patterns');
      if (!fs.existsSync(dir)) continue;
      for (const name of fs.readdirSync(dir)) {
        if (name.endsWith('.stories.ts')) files.add(path.join(dir, name));
      }
    }
  }
  return [...files].sort();
}

/**
 * The module source: named imports of exactly `names`, registered under their
 * kebab names.
 *
 * @param {string[]} names kebab glyph names
 * @param {Map<string, string>} exportMap from `glyphExportMap`
 * @returns {string}
 */
export function stageGlyphModule(names, exportMap) {
  const byKebab = new Map([...exportMap].map(([exportName, kebab]) => [kebab, exportName]));
  const pairs = names.map((kebab) => [kebab, byKebab.get(kebab)]).filter(([, exportName]) => exportName);
  if (!pairs.length) return '// No story imports a glyph.\nexport const STAGE_GLYPHS = [];\n';
  return [
    `import { registerIcons } from ${JSON.stringify(REGISTRY_SPECIFIER)};`,
    `import { ${pairs.map(([, exportName]) => exportName).join(', ')} } from ${JSON.stringify(GLYPHS_SPECIFIER)};`,
    `registerIcons({ ${pairs.map(([kebab, exportName]) => `${JSON.stringify(kebab)}: ${exportName}`).join(', ')} });`,
    `export const STAGE_GLYPHS = ${JSON.stringify(pairs.map(([kebab]) => kebab))};`,
    '',
  ].join('\n');
}

/**
 * Everything above, for the site as configured: the module source, or a thrown
 * error naming every import `glyphs.ts` does not export.
 *
 * Imports context.mjs and patterns.mjs lazily so that loading this file (from
 * `astro.config.mjs`) does not build the registry until the module is asked for.
 *
 * @returns {Promise<{ code: string, names: string[], files: string[] }>}
 */
export async function buildStageGlyphs() {
  const [{ CONTEXTS }, { patternRootsFor }] = await Promise.all([import('./context.mjs'), import('./patterns.mjs')]);
  const glyphsFile = path.join(repoRoot(), 'libs', 'al-web-components', 'components', 'icon', 'glyphs.ts');
  const exportMap = glyphExportMap(fs.readFileSync(glyphsFile, 'utf8'));
  const files = stageStoryFiles(CONTEXTS, patternRootsFor);
  const { names, unknown } = stageGlyphNames(files, exportMap);
  if (unknown.length) {
    throw new Error(
      `${STAGE_GLYPHS_ID}: story imports that ${path.relative(repoRoot(), glyphsFile)} does not export: ` +
        unknown.map(({ file, name }) => `${name} (${path.relative(repoRoot(), file)})`).join(', '),
    );
  }
  return { code: stageGlyphModule(names, exportMap), names, files };
}
