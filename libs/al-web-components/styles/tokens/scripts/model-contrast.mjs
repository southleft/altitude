/**
 * The contrast window's layer slide, shared by the CSS build (token-build.mjs)
 * and the DTCG resolver (emit-resolver.mjs) so the two cannot disagree.
 *
 * A contrast mode moves the neutral background rungs one step along the colour
 * scheme's ladder. A LAYER (semantic.color.layer.*) does not name a fixed rung
 * in the contrast files: each colour scheme places its layers on the ladder
 * itself (light cards sit on `weaker`, dark cards on `@`), so a layer token
 * marked `$extensions["org.altitude.axis"].slide` moves one step from wherever
 * its scheme put it, clamped at the ladder's ends (lore
 * decision/surfaces-read-layer-tokens). Its `$value` in the contrast file is
 * what the slide gives for a layer on the default rungs, for tools that read
 * the file alone.
 */

/** The neutral background ladder, quiet end first. */
export const LADDER = ['weaker', 'weak', '@', 'strong', 'stronger'];

/** True when a contrast-file token slides from its scheme's own rung. */
export const slides = (node) => node?.$extensions?.['org.altitude.axis']?.slide === true;

/** The rung one step toward the quiet (`weak`) or emphatic (`strong`) end, clamped. */
export function slideRung(rung, mode) {
  const i = LADDER.indexOf(rung);
  if (i < 0) throw new Error(`[contrast] "${rung}" is not a background rung (${LADDER.join(', ')})`);
  if (mode !== 'weak' && mode !== 'strong') throw new Error(`[contrast] unknown contrast mode "${mode}"`);
  return LADDER[mode === 'weak' ? Math.max(0, i - 1) : Math.min(LADDER.length - 1, i + 1)];
}

/** DTCG path and CSS custom property of a rung. */
export const rungPath = (rung) => `semantic.color.background.${rung}`;
export const rungVar = (rung) => (rung === '@' ? '--al-semantic-color-background' : `--al-semantic-color-background-${rung}`);

/** The rung a DTCG path names, or null when it is not a background rung. */
export function rungOfPath(p) {
  const m = /^semantic\.color\.background\.([^.]+)$/.exec(p);
  return m && LADDER.includes(m[1]) ? m[1] : null;
}

/** The scheme-resolved copy a contrast rule aliases for a sliding layer. */
export const slidCopy = (name, mode) => `${name.replace(/^--al-semantic-/, '--al-scheme-')}-${mode}`;
