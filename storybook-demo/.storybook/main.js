/**
 * Storybook for Altitude. Lives outside the pnpm workspace (pnpm-workspace.yaml globs are
 * libs/* and apps/*) and installs with npm. Renders the library's story SOURCE.
 */
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { mergeConfig } from 'vite';
import { rewriteScssImports } from '../../libs/al-web-components/vite-plugins/rewrite-scss-imports.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const LIBRARY = resolve(HERE, '../../libs/al-web-components');
const SCRATCH = /[\\/]patterns[\\/]scratch[\\/][^\\/]+\.stories\.ts$/;

/** @type {import('@storybook/web-components-vite').StorybookConfig} */
export default {
  framework: { name: '@storybook/web-components-vite', options: {} },
  stories: [
    '../stories/*.stories.ts',
    '../../libs/al-web-components/components/*/*.stories.ts',
    '../../libs/al-web-components/patterns/*.stories.ts',
    '../../libs/al-web-components/patterns/scratch/*.stories.ts',
  ],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  // The two page stylesheets, from whichever checkout this folder sits in.
  previewHead: (head) => `${head}
<link rel="stylesheet" href="/@fs${LIBRARY}/styles/main.scss" />
<link rel="stylesheet" href="/@fs${LIBRARY}/styles/dist/css/project/altitude.css" />`,
  // Local test pages (patterns/scratch/, git-ignored) are filed under "Live demos/…",
  // whatever title they declare: "Patterns/Route Code" -> "Live demos/Route Code".
  experimental_indexers: async (existing) =>
    (existing ?? []).map((indexer) => ({
      ...indexer,
      createIndex: (fileName, options) =>
        indexer.createIndex(
          fileName,
          SCRATCH.test(fileName)
            ? {
                ...options,
                makeTitle: (userTitle) =>
                  `Live demos/${(userTitle ?? options.makeTitle(userTitle)).replace(/^(Patterns|Live demos)\//, '')}`,
              }
            : options,
        ),
    })),
  async viteFinal(config) {
    return mergeConfig(config, {
      // The library's own SCSS-as-text plugin (`import styles from './x.scss'` -> `?inline`).
      plugins: [rewriteScssImports()],
      // Same Sass options as libs/al-web-components/story-fixture/vite.config.mjs.
      css: {
        preprocessorOptions: {
          scss: { api: 'modern-compiler', quietDeps: true, silenceDeprecations: ['import'] },
        },
      },
      // The SHIPPED decorator semantics, as the story fixture and library build use them.
      esbuild: {
        target: 'es2022',
        tsconfigRaw: {
          compilerOptions: { target: 'es2022', useDefineForClassFields: false, experimentalDecorators: true },
        },
      },
      // One Lit for both the Storybook renderer and the component source.
      resolve: { dedupe: ['lit', 'lit-html', 'lit-element', '@lit/reactive-element'] },
      // Pre-bundle every Lit entry the stories and the renderer use, so none is served raw
      // beside the pre-bundled copy (that loaded lit-html twice: "Multiple versions of Lit").
      optimizeDeps: {
        include: [
          'lit',
          'lit/decorators.js',
          'lit/decorators/query.js',
          'lit/static-html.js',
          'lit/directive.js',
          'lit/directive-helpers.js',
          'lit/directives/if-defined.js',
          'lit/directives/style-map.js',
          'lit/directives/class-map.js',
          'lit/directives/unsafe-html.js',
          'lit/directives/ref.js',
          'lit/directives/live.js',
        ],
      },
      server: { fs: { allow: [LIBRARY, HERE, resolve(HERE, '..')] } },
    });
  },
};
