/**
 * Named imports from the icon glyph barrel, rewritten to the glyph's own file.
 *
 *   import { gear } from '@southleft/al-web-components/components/icon/glyphs';
 *     → import gear from '@southleft/al-web-components/icon-glyphs/gear-ByRQsrQK.js';
 *
 * WHY. The barrel (`dist/components/icon/glyphs.js`) imports all ~1,500
 * glyphs, each its own chunk. A production build tree-shakes it to the names
 * used, but the dev server serves the workspace library unbundled (it is
 * excluded from `optimizeDeps`, astro.config.mjs), so one named import there
 * fetched every glyph: ~1,570 requests on every docs page, because the shell's
 * settings drawer imports `gear` (measured 2026-12-08). Importing the glyph's
 * chunk directly is what the production build ends up with anyway, so this
 * runs in both.
 *
 * The map is read from the built barrel itself (`import { default as defaultN }
 * from "../../icon-glyphs/<file>"` … `defaultN as <name>`), so the hashed file
 * names never need a second copy. A name the barrel does not export keeps its
 * original import and is reported, never dropped.
 *
 * Node only, build and dev server.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PACKAGE = '@southleft/al-web-components';
const BARREL = fileURLToPath(new URL('../../../../libs/al-web-components/dist/components/icon/glyphs.js', import.meta.url));
const IMPORT = /import\s*\{([^}]*)\}\s*from\s*['"]@southleft\/al-web-components\/components\/icon\/glyphs(?:\.js)?['"];?/g;

let cache = { mtime: 0, map: new Map() };

/** Export name → the glyph's file under `dist/icon-glyphs/`, from the built barrel. */
export function glyphFiles(source) {
  const local = new Map();
  for (const [, id, file] of source.matchAll(/import\s*\{\s*default\s+as\s+(\w+)\s*\}\s*from\s*["']\.\.\/\.\.\/icon-glyphs\/([^"']+)["']/g)) local.set(id, file);
  const map = new Map();
  const exported = /export\s*\{([^}]*)\}/.exec(source)?.[1] ?? '';
  for (const part of exported.split(',')) {
    const [id, name] = part.trim().split(/\s+as\s+/);
    if (id && name && local.has(id)) map.set(name.trim(), local.get(id));
  }
  return map;
}

function currentMap() {
  const mtime = fs.statSync(BARREL, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (mtime !== cache.mtime) cache = { mtime, map: mtime ? glyphFiles(fs.readFileSync(BARREL, 'utf8')) : new Map() };
  return cache.map;
}

/** `code` with every barrel import split into one direct import per glyph; null when nothing changes. */
export function rewriteGlyphImports(code, map = currentMap(), warn = console.warn) {
  if (!code.includes('/components/icon/glyphs')) return null;
  let changed = false;
  const out = code.replace(IMPORT, (statement, clause) => {
    const parts = clause.split(',').map((p) => p.trim()).filter(Boolean);
    const named = parts.map((p) => {
      const [imported, local = imported] = p.split(/\s+as\s+/).map((s) => s.trim());
      return { imported, local, file: map.get(imported) };
    });
    const missing = named.filter((n) => !n.file);
    if (missing.length) {
      warn(`[al-docs-glyph-imports] not in the built glyph barrel, import left as written: ${missing.map((n) => n.imported).join(', ')}`);
      return statement;
    }
    changed = true;
    return named.map((n) => `import ${n.local} from '${PACKAGE}/icon-glyphs/${n.file}';`).join('\n');
  });
  return changed ? out : null;
}

/** The Vite plugin: `enforce: 'pre'` so it sees the import before resolution (virtual modules included). */
export const glyphImports = () => ({
  name: 'al-docs-glyph-imports',
  enforce: 'pre',
  transform(code) {
    const out = rewriteGlyphImports(code);
    return out === null ? null : { code: out, map: null };
  },
});
