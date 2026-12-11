// Tier 4 component tokens — SHARED build glue (TOK-20, #107).
//
// Every build that compiles @southleft/al-web-components component SCSS passes
// it through this PostCSS step after Sass and before Vite inlines it into the
// Lit module (`?inline`), so the library, the story fixture, the brand layer
// and the unit tests all render the same generated hooks. The mechanism and
// its rules: libs/al-web-components/styles/scripts/lib/component-tokens.mjs, .altitude/COMPONENT-TOKENS.md.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { componentTokensPostcss } from '../styles/scripts/lib/component-tokens.mjs';

const CONFIG = fileURLToPath(new URL('../styles/component-tokens.json', import.meta.url));

/**
 * `css.postcss.plugins` for a Vite config. `AL_COMPONENT_TOKENS=off` builds
 * without hooks: the Tier 4 proof (pnpm test:component-tokens) compares that
 * build with the real one to show an unset hook changes nothing.
 */
export function componentTokenPlugins() {
  if (process.env.AL_COMPONENT_TOKENS === 'off') return [];
  return [componentTokensPostcss({ config: JSON.parse(readFileSync(CONFIG, 'utf8')) })];
}
