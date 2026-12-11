/**
 * v3 successor names for the custom properties the engine writes
 * (.altitude/TOKEN-ARCHITECTURE.md; old -> new table:
 * .altitude/token-rename-map.json).
 *
 * The engine still solves and names its palette in v2 terms. In v3 the
 * semantic tokens are `var()` chains to `--al-primitive-*`, so a derived theme
 * only reaches them if the primitives are written under their v3 names too.
 * Rules, not a copy of the rename map, to keep the runtime bundle small;
 * `v3-names.test.ts` checks every name the engine writes against the map, so
 * the two cannot drift apart.
 *
 * Neutral: v2 had ONE ramp (100-900) read by both schemes; v3 has one per
 * scheme on a 0-1000 grid. The engine's ramp seeds BOTH, re-keyed the same way
 * the token source was (100->0, 200->100, 300->200, 400-800 same, 900->950).
 */
const NEUTRAL_REKEY: Record<string, string> = {
  '100': '0',
  '200': '100',
  '300': '200',
  '400': '400',
  '500': '500',
  '600': '600',
  '700': '700',
  '800': '800',
  '850': '900',
  '900': '950',
};

/**
 * The semantic names the engine writes directly (per-scheme neutrals, shadows,
 * personality and axis roles). Components read the v3 names since TOK-12, so a
 * derived theme must write them too. A table, not rules: the emphasis rungs
 * were renamed, not respelled. `v3-names.test.ts` checks it against the map.
 */
const SEMANTIC: Record<string, string> = {
  '--al-theme-animation-duration': '--al-semantic-animation-duration',
  '--al-theme-animation-duration-role-base': '--al-semantic-animation-duration-base',
  '--al-theme-animation-duration-role-fast': '--al-semantic-animation-duration-fast',
  '--al-theme-animation-duration-role-slow': '--al-semantic-animation-duration-slow',
  '--al-theme-animation-timing-role-emphasized': '--al-semantic-animation-easing-emphasized',
  '--al-theme-animation-timing-role-standard': '--al-semantic-animation-easing-standard',
  '--al-theme-border-radius': '--al-semantic-border-radius',
  '--al-theme-border-radius-role-action': '--al-semantic-border-radius-action',
  '--al-theme-border-radius-role-control': '--al-semantic-border-radius-control',
  '--al-theme-border-radius-role-indicator': '--al-semantic-border-radius-indicator',
  '--al-theme-border-radius-role-surface': '--al-semantic-border-radius-surface',
  '--al-theme-border-width': '--al-semantic-border-width',
  '--al-theme-box-shadow': '--al-semantic-effect-box-shadow',
  '--al-theme-color-background-neutral-bold': '--al-semantic-color-background-stronger',
  '--al-theme-color-background-neutral-default': '--al-semantic-color-background',
  '--al-theme-color-background-neutral-strong': '--al-semantic-color-background-strong',
  '--al-theme-color-background-neutral-weak': '--al-semantic-color-background-weak',
  '--al-theme-color-background-success-default': '--al-semantic-color-background-success',
  '--al-theme-color-background-transparent-strong': '--al-semantic-color-transparent-backdrop',
  '--al-theme-color-border-neutral-default': '--al-semantic-color-border',
  '--al-theme-color-border-neutral-weak': '--al-semantic-color-border-weak',
  '--al-theme-color-content-neutral-default': '--al-semantic-color-content',
  '--al-theme-color-content-neutral-weak': '--al-semantic-color-content-weak',
  '--al-theme-color-shadow-dark': '--al-semantic-color-shadow-strong',
  '--al-theme-color-shadow-default': '--al-semantic-color-shadow',
  '--al-theme-color-shadow-light': '--al-semantic-color-shadow-weak',
  '--al-theme-color-shadow-neutral': '--al-semantic-color-shadow-neutral',
};

/** The v3 names a v2 name maps to; empty when it has no successor. */
export function v3NamesFor(name: string): string[] {
  if (SEMANTIC[name]) return [SEMANTIC[name]];
  let m: RegExpExecArray | null;
  if ((m = /^--al-color-(primary|secondary)-(\d+)$/.exec(name))) return [`--al-primitive-color-brand-${m[1]}-${m[2]}`];
  if ((m = /^--al-color-(info|success|warning|danger)-(\d+)$/.exec(name))) return [`--al-primitive-color-utility-${m[1]}-${m[2]}`];
  if ((m = /^--al-color-neutral-(\d+)$/.exec(name)) && NEUTRAL_REKEY[m[1]]) {
    const k = NEUTRAL_REKEY[m[1]];
    return [`--al-primitive-color-neutral-light-${k}`, `--al-primitive-color-neutral-dark-${k}`];
  }
  if ((m = /^--al-border-radius-(\d+|round)$/.exec(name))) return [`--al-primitive-border-radius-${m[1]}`];
  if (name === '--al-border-radius-pill') return ['--al-primitive-border-radius-999'];
  if ((m = /^--al-border-width-(\d+)$/.exec(name))) return [`--al-primitive-border-width-${m[1]}`];
  if ((m = /^--al-animation-duration-(\d+)$/.exec(name))) return [`--al-primitive-animation-duration-${Number(m[1]) * 100}`];
  if ((m = /^--al-animation-timing-([a-z-]+)$/.exec(name))) return [`--al-primitive-animation-easing-${m[1]}`];
  if ((m = /^--al-font-(family|size|weight)-([a-z0-9]+)$/.exec(name))) return [`--al-primitive-typography-font-${m[1]}-${m[2]}`];
  if ((m = /^--al-line-height-(\d+)$/.exec(name))) return [`--al-primitive-typography-line-height-${m[1]}`];
  if ((m = /^--al-letter-spacing-(\d+)$/.exec(name))) return [`--al-primitive-typography-letter-spacing-${m[1]}`];
  return [];
}

/**
 * The palette plus every v3 successor of its primitives, same value. A v3 name
 * the palette already sets is left alone.
 */
export function withV3Names(palette: Record<string, string>): Record<string, string> {
  const out = { ...palette };
  for (const [name, value] of Object.entries(palette)) {
    for (const v3 of v3NamesFor(name)) if (!(v3 in out)) out[v3] = value;
  }
  return out;
}
