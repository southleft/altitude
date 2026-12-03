// Tier 4 component tokens — SHARED build glue (TOK-20, #107).
//
// Every build that compiles @southleft/al-web-components component SCSS passes
// it through this PostCSS step after Sass and before Vite inlines it into the
// Lit module (`?inline`), so the library, the story fixture, the brand layer
// and the unit tests all render the same generated hooks. The mechanism and
// its rules: scripts/tokens/lib/component-tokens.mjs, .altitude/COMPONENT-TOKENS.md.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { componentTokensPostcss } from '../../../scripts/tokens/lib/component-tokens.mjs';

const CONFIG = fileURLToPath(new URL('../styles/component-tokens.json', import.meta.url));

/** `css.postcss.plugins` for a Vite config. */
export function componentTokenPlugins() {
  return [componentTokensPostcss({ config: JSON.parse(readFileSync(CONFIG, 'utf8')) })];
}
