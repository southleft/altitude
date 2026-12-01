import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { STAGE_GLYPHS_ID, buildStageGlyphs } from './src/lib/stage-glyphs.mjs';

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
    plugins: [stageGlyphs()],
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
