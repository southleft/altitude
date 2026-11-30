// SCSS import-rewrite plugin — SHARED build glue.
//
// Extracted from `vite.config.mjs` (where it was a private function) so every
// build that compiles @southleft/al-web-components SOURCE uses the identical
// plugin instead of a copy. Consumers today:
//   * `libs/al-web-components/vite.config.mjs`              — the library build
//   * `libs/al-web-components/story-fixture/vite.config.mjs` — the story fixture
//   * `libs/sl-web-components/vite.config.mjs`              — the brand layer
//   * `vitest.config.mts` (the `wc` project)                — the unit tests
// (It was first extracted for the @southleft/al-react Storybook, retired
// 2026-08-25.)
//
// WHAT IT DOES
// The component code uses `import styles from './x.scss'` and then
// `unsafeCSS(styles.toString())`. Under Vite, only the `?inline` query yields a
// raw CSS string; a bare `.scss` import is injected as a side effect and the
// default export is not the source text. Rather than edit every component, this
// rewrites the import IN MEMORY before esbuild parses the TS module.
//
// The trailing `.toString()` in the component stays legal: `?inline` resolves to
// a literal string, and strings have `toString()`.

export function rewriteScssImports() {
  const importRe = /(import\s+\w+\s+from\s+['"][^'"]+\.scss)(['"])/g;
  return {
    name: 'altitude-rewrite-scss',
    enforce: 'pre',
    transform(code, id) {
      if (!/\.tsx?$/.test(id)) return null;
      if (!/\.scss['"]/.test(code)) return null;
      const out = code.replace(importRe, (m, before, quote) => `${before}?inline${quote}`);
      return out === code ? null : { code: out, map: null };
    },
  };
}
