/**
 * Unit-test runner for the component libraries — Vitest 4 in BROWSER MODE.
 *
 * Why browser mode and not jsdom/happy-dom: everything worth asserting about
 * these components is a real-DOM behavior. `:focus-visible`, `inert`, tab
 * order inside a shadow root, `checkValidity()`, `HTMLDialogElement`,
 * constructable stylesheets and `slotchange` are either absent or subtly wrong
 * under a DOM shim, which is exactly how a green suite ends up proving nothing.
 * The provider is Playwright, which the repo already installs for VRT.
 *
 * Two projects, because the two libraries resolve differently:
 *   - `wc`    — compiles `libs/al-web-components` FROM SOURCE (it needs the
 *               same SCSS-import rewrite and decorator settings the library
 *               build uses, or every `@property accessor` breaks).
 *   - `react` — imports `@southleft/al-react` from source, which in turn imports
 *               `@southleft/al-web-components` through its published `exports` map, i.e.
 *               the BUILT `dist/`. That is deliberate: the React layer's job is
 *               to bind to the shipped element, so the test should exercise the
 *               shipped element. Run `pnpm run build` first.
 *
 * Browser API ports 6180+ (clear of 6006/6007, the retired Storybook dev
 * servers' ports, which old local setups may still bind).
 */
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { rewriteScssImports } from './libs/al-web-components/vite-plugins/rewrite-scss-imports.mjs';
import { componentTokenPlugins } from './libs/al-web-components/vite-plugins/component-tokens.mjs';

const root = dirname(fileURLToPath(import.meta.url));

/**
 * The `react` project's dependencies, declared so Vite pre-bundles them all
 * BEFORE the first test file loads.
 *
 * WHY. Vite's dependency scan is all-or-nothing: one import it cannot resolve
 * anywhere in the crawled graph ("Failed to run dependency scan. Skipping
 * dependency pre-bundling") discards the whole scan. Every dependency is then
 * discovered mid-run, the optimizer re-runs, and Vite reloads the page
 * ("optimized dependencies changed. reloading"), failing EVERY suite that was
 * loading, including ones with nothing to do with the bad import. That was the
 * "flaky Calendar test" (2026-11-29): an untracked work-in-progress wrapper
 * crashed the scan and Calendar.test.tsx failed with it on a cold cache. With
 * the list below, a broken import fails the suite that imports it and nothing
 * else.
 *
 * WHAT. The React runtime, plus every bare specifier the BUILT
 * @southleft/al-web-components dist imports, read from dist itself, so a new
 * `lit/directives/*` import is covered by the next build with nothing to
 * maintain here. Those are nested ids (`pkg > dep`) because they resolve from
 * the web-components package, not from libs/al-react.
 */
function reactProjectDeps(): string[] {
  const deps = new Set(['react', 'react-dom/client', 'react/jsx-dev-runtime', '@lit/react']);
  const dist = resolve(root, 'libs/al-web-components/dist');
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = resolve(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.js')) {
        for (const [, spec] of readFileSync(path, 'utf8').matchAll(/\b(?:from|import)\s*["']([^"'./][^"']*)["']/g)) {
          if (!spec.startsWith('@southleft/')) deps.add(`@southleft/al-web-components > ${spec}`);
        }
      }
    }
  };
  // No dist yet: the react project cannot run anyway (see the header).
  if (existsSync(dist)) walk(dist);
  return [...deps].sort();
}

/** Lit's `@property accessor` decorators only work with these two settings. */
const litEsbuild = {
  target: 'es2022',
  tsconfigRaw: {
    compilerOptions: {
      target: 'es2022',
      useDefineForClassFields: false,
      experimentalDecorators: true,
    },
  },
} as const;

const browser = (port: number) =>
  ({
    enabled: true,
    // Vitest 4 takes a provider factory from its own package; the v3 string form is gone.
    provider: playwright(),
    headless: true,
    screenshotFailures: false,
    api: { port },
    instances: [{ browser: 'chromium' }],
  }) as const;

export default defineConfig({
  test: {
    // A runner whose glob matches nothing exits 0 and looks green. See the
    // module header; mirrors the Playwright and Jest floors already in the repo.
    reporters: ['default', resolve(root, 'tests/reporters/vitest-min-count.ts')],
    projects: [
      {
        plugins: [rewriteScssImports()],
        esbuild: litEsbuild,
        css: { postcss: { plugins: componentTokenPlugins() }, preprocessorOptions: { scss: { api: 'modern-compiler' } } },
        test: {
          name: 'wc',
          root: resolve(root, 'libs/al-web-components'),
          include: ['**/*.test.ts'],
          exclude: ['**/node_modules/**', '**/dist/**', '**/dist-v5/**'],
          setupFiles: [resolve(root, 'tests/unit/setup-wc.ts')],
          browser: browser(6180),
        },
      },
      {
        esbuild: { ...litEsbuild, jsx: 'automatic' as const },
        optimizeDeps: { include: reactProjectDeps() },
        test: {
          name: 'react',
          root: resolve(root, 'libs/al-react'),
          include: ['**/*.test.tsx'],
          exclude: ['**/node_modules/**', '**/dist/**'],
          setupFiles: [resolve(root, 'tests/unit/setup-react.ts')],
          browser: browser(6185),
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reportsDirectory: resolve(root, 'coverage'),
      reporter: ['text-summary', 'json-summary', 'json'],
      // No `all: true`: Vitest 4 removed it and reports every file matching `include`, loaded or not.
      include: ['libs/al-web-components/components/**', 'libs/al-web-components/directives/**', 'libs/al-react/src/components/**'],
      exclude: ['**/*.stories.*', '**/*.test.*', '**/icon/phosphor/**', '**/icon/icons/**'],
    },
  },
});
