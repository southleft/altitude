/**
 * The v2 typography presets, SYNTHESISED from the recipe tier.
 *
 * Typography lives in the recipe tier, as in Mortar and Figma: atoms in tier 1
 * and 2, and `recipe.typography.<role>.<size>` naming the family, size and
 * line height, plus one `font-weight` / `letter-spacing` pair per weight
 * (`tier-03-recipe/typography.json`). There is no composite preset in the
 * source.
 *
 * The v2 names (`--al-typography-preset-<role>-<size>[-<weight>]`, a `font`
 * shorthand plus its letter-spacing companion, and the `--al-theme-typography-*`
 * aliases of it) stay emitted through v3 (lore
 * decision/token-names-renamed-with-compat). This writes them as an in-memory
 * DTCG document the token build loads as one more source, built from the same
 * recipe slots, so every format emits exactly the names and values it did when
 * they were hand-authored in `tier-1/typography.json`. A slot's alias target
 * (a semantic atom) is what the preset reads, because recipe slots are never a
 * CSS source (lore decision/recipe-slots-are-never-declared); a brand that
 * rebinds a semantic atom therefore retunes its presets too.
 *
 * The 40 v2 presets (body, heading and display, four weights each) plus the
 * v2 `italic` / `underline` variants, which every emitter filters out of the CSS
 * (`-italic` / `-underline`) but the Figma file keeps as hidden text styles.
 *
 * Synchronous on purpose: the Figma variable sync plan reads the same set
 * (`scripts/lib/token-variables.mjs`), and its builder is synchronous.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROLES = { body: ['xs', 'sm', 'md', 'lg'], heading: ['sm', 'md', 'lg'], display: ['sm', 'md', 'lg'] };
export const ROLES_BY_SIZE = ROLES;
const WEIGHTS = ['regular', 'medium', 'semibold', 'bold'];
const LEGACY_NOTE = 'LEGACY (v2) typography preset, synthesised from recipe.typography by styles/tokens/scripts/compat-typography.mjs. Emitted through v3 only; write the recipe (al-recipe-typography-* mixins) instead. Removed in v4.';

export function compatTypography({ dtcgDir }) {
  const recipe = JSON.parse(readFileSync(path.join(dtcgDir, 'tier-03-recipe/typography.json'), 'utf8')).recipe.typography;
  const target = (slot, where) => {
    const v = slot?.$value;
    if (typeof v !== 'string' || !/^\{[^{}]+\}$/.test(v)) throw new Error(`[compat-typography] ${where} is not a single alias (${JSON.stringify(v)})`);
    return v;
  };
  const preset = {};
  const theme = {};
  for (const [role, sizes] of Object.entries(ROLES)) {
    for (const size of sizes) {
      const scale = recipe[role]?.[size];
      if (!scale) throw new Error(`[compat-typography] recipe.typography.${role}.${size} is missing`);
      // v2's two non-weight variants: italic carried the font style in its
      // fontWeight slot, underline the decoration; both on the regular weight.
      const variants = [
        ...WEIGHTS.map((weight) => [weight, weight, null, null]),
        ['italic', 'regular', '{primitive.typography.font-style.italic}', null],
        ['underline', 'regular', null, '{primitive.typography.text-decoration.underline}'],
      ];
      for (const [weight, base, style, decoration] of variants) {
        const w = scale[base];
        if (!w) throw new Error(`[compat-typography] recipe.typography.${role}.${size}.${base} is missing`);
        const at = `recipe.typography.${role}.${size}`;
        (preset[`${role}-${size}`] ??= {})[weight] = {
          $value: {
            fontFamily: target(scale['font-family'], `${at}.font-family`),
            fontWeight: style ?? target(w['font-weight'], `${at}.${base}.font-weight`),
            lineHeight: target(scale['line-height'], `${at}.line-height`),
            fontSize: target(scale['font-size'], `${at}.font-size`),
            letterSpacing: target(w['letter-spacing'], `${at}.${base}.letter-spacing`),
            textDecoration: decoration ?? '{primitive.typography.text-decoration.none}',
          },
          $type: 'typography',
          $description: LEGACY_NOTE,
          $extensions: { 'org.altitude.token': { cssType: 'typography' } },
        };
        ((theme[role] ??= {})[size] ??= {})[weight] = {
          $value: `{typography.preset.${role}-${size}.${weight}}`,
          $type: 'typography',
          $description: LEGACY_NOTE,
          $extensions: { 'org.altitude.token': { cssType: 'typography' } },
        };
      }
    }
  }
  return { typography: { preset }, theme: { typography: theme } };
}
