import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { STAGE_GLYPHS_ID, buildStageGlyphs } from './src/lib/stage-glyphs.mjs';
import { glyphImports } from './src/lib/glyph-imports.mjs';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, watch } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Serves the glyphs the live stages draw (src/lib/stage-glyphs.mjs). Stories
 * register their glyphs at module scope, and the docs strip that call when
 * they serialise a story, so without this every icon a story names beyond the
 * root bundle's own reached the page as an empty box.
 */
const stageGlyphs = () => {
  const resolved = `\0${STAGE_GLYPHS_ID}`;
  return {
    name: 'al-docs-stage-glyphs',
    resolveId: (id) => (id === STAGE_GLYPHS_ID ? resolved : null),
    load: async (id) => (id === resolved ? (await buildStageGlyphs()).code : null),
  };
};

// Served under /docs on Cloudflare Pages, the same convention every other
// example app in this monorepo uses (apps/southleft/astro.config.mjs:20) —
// the repo publishes dist/ at the site root, so each app lives at /<name>/.
/**
 * Keeps the dev site in step with the token JSON (dev server only).
 *
 *   - `/docs/project/<id>.css`, the design system's bundle every page links, is
 *     served straight from the token build (`styles/dist/css/project/`).
 *     `astro build` still copies it into public/ (scripts/copy-brand-assets.mjs);
 *     in dev that copy went stale between docs builds.
 *   - Saving any file under `styles/tokens/` re-runs `build:tokens`, drops
 *     every cached module (the docs read token data at module scope) and
 *     reloads the page, so a token edit shows up without a restart.
 */
const LIB = fileURLToPath(new URL('../../libs/al-web-components/', import.meta.url));
const docsTokens = () => ({
  name: 'al-docs-tokens',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      // The base is optional: Astro 7 strips `/docs` before this middleware
      // sees the request, and a pattern that required it never matched, so dev
      // fell through to a stale public/project copy, or 404'd without one.
      const m = /^(?:\/docs)?\/project\/([a-z0-9-]+)\.css(?:\?.*)?$/.exec(req.url ?? '');
      const file = m && `${LIB}styles/dist/css/project/${m[1]}.css`;
      if (!file || !existsSync(file)) return next();
      res.setHeader('Content-Type', 'text/css');
      res.setHeader('Cache-Control', 'no-store');
      res.end(readFileSync(file));
    });
    let timer = null;
    let running = false;
    const rebuild = () => {
      if (running) return void (timer = setTimeout(rebuild, 500));
      running = true;
      server.config.logger.info('[al-docs-tokens] token JSON changed; running build:tokens', { timestamp: true });
      const child = spawn('pnpm', ['--filter', '@southleft/al-web-components', 'build:tokens'], { stdio: 'ignore', shell: process.platform === 'win32' });
      child.on('exit', (code) => {
        running = false;
        if (code !== 0) return server.config.logger.error(`[al-docs-tokens] build:tokens failed (exit ${code}); the docs still show the last good build`);
        server.moduleGraph.invalidateAll();
        server.ws.send({ type: 'full-reload' });
        server.config.logger.info('[al-docs-tokens] tokens rebuilt; reloading', { timestamp: true });
      });
    };
    const watcher = watch(`${LIB}styles/tokens`, { recursive: true }, (_event, name) => {
      if (!name?.endsWith('.json')) return;
      clearTimeout(timer);
      timer = setTimeout(rebuild, 300);
    });
    server.httpServer?.once('close', () => watcher.close());
  },
});

export default defineConfig({
  site: 'https://altitude.pages.dev',
  base: '/docs',
  outDir: '../../dist/docs',
  build: { assets: '_astro' },
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  // A docs site is the product here, not a scratch fixture; the dev toolbar
  // overlays the sidebar's theme control at the bottom-left.
  devToolbar: { enabled: false },

  vite: {
    plugins: [glyphImports(), stageGlyphs(), docsTokens()],
    /*
     * Docs styles wear the library's recipe mixins the way its components do
     * (`@use 'core/mixins/recipes' as *;`): the library's styles folder is a
     * Sass load path, and so is this app's, for the docs type layer.
     */
    css: {
      preprocessorOptions: {
        scss: {
          loadPaths: [
            fileURLToPath(new URL('../../libs/al-web-components/styles', import.meta.url)),
            fileURLToPath(new URL('./src/styles', import.meta.url)),
          ],
        },
      },
    },
    optimizeDeps: {
      /*
       * NEVER PRE-BUNDLE THE WORKSPACE LIBRARIES.
       *
       * Vite copies a pre-bundled dep into node_modules/.vite/deps and keys the
       * cache on the dependency's package metadata, not on its build output. So
       * rebuilding `libs/al-web-components` leaves the dev server serving the
       * PREVIOUS dist indefinitely: the page keeps rendering the old component
       * while dist/ on disk is already correct.
       *
       * That is not a cosmetic staleness. It was measured mid-session on
       * al-table: the built file declared `property({ type: Array })` and the
       * live element's `observedAttributes` still carried neither `columns`
       * nor `data`, so an attribute-driven table rendered empty and looked
       * like a component bug rather than a stale cache.
       *
       * These are `workspace:*` source deps rebuilt constantly during
       * development — excluding them costs a little cold-start time and makes
       * the dev server always reflect the last library build.
       */
      exclude: ['@southleft/al-web-components', '@southleft/sl-web-components'],
    },
  },
});
