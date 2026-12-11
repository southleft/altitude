/**
 * component-token-proof.mjs — the pure halves of the Tier 4 proof (TOK-22,
 * #109). The browser runner (libs/al-web-components/styles/scripts/prove-component-tokens.mjs) feeds
 * them measurements; the self-test feeds them seeded defects.
 */

/** Every --al-component-* name a text reads. */
export const hookNamesIn = (text) => new Set([...String(text).matchAll(/--al-component-[a-z0-9-]+/g)].map((m) => m[0]));

/**
 * 3. No dead names: every manifest hook is read by the built library, and
 * every hook in the built library is in the manifest. One text, not one per
 * component: Vite puts some components' styles in shared chunks.
 * @param manifest  .altitude/component-tokens.json
 * @param built     the built library's JS, concatenated
 */
export function deadNames(manifest, built) {
  const seen = hookNamesIn(built);
  const listed = new Set();
  const unread = [];
  for (const [component, { hooks }] of Object.entries(manifest.components)) {
    for (const h of hooks) {
      listed.add(h.name);
      if (!seen.has(h.name)) unread.push(`${component}: ${h.name}`);
    }
  }
  const unlisted = [...seen].filter((n) => !listed.has(n));
  return { unread, unlisted };
}

/** 4. Every v2 hook in the manifest still sits inside its generated hook in the built library. */
export function lostLegacyHooks(manifest, built) {
  const text = String(built).replace(/\\n|\s+/g, ' ');
  const lost = [];
  for (const [component, { hooks }] of Object.entries(manifest.components)) {
    for (const h of hooks) {
      for (const legacy of h.legacyHooks ?? []) {
        // The v2 hook sits anywhere in the generated hook's fallback (a calc() included).
        if (!new RegExp(`var\\(${h.name}, [^;]*${legacy}[^a-z0-9-]`).test(text)) lost.push(`${component}: ${h.name} lost ${legacy}`);
      }
    }
  }
  return lost;
}

/** 6. No shipped bundle declares a component token (themes and brands never set them). */
export const declaredHooks = (css) => [...String(css).matchAll(/(--al-component-[a-z0-9-]+)\s*:/g)].map((m) => m[1]);

/** The longhands a hook property may legitimately move (shorthands expand). */
const LONGHANDS = {
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-block-start', 'padding-block-end', 'padding-inline-start', 'padding-inline-end'],
  'padding-block': ['padding-top', 'padding-bottom', 'padding-block-start', 'padding-block-end'],
  'padding-inline': ['padding-left', 'padding-right', 'padding-inline-start', 'padding-inline-end'],
  'padding-block-start': ['padding-top'],
  'padding-block-end': ['padding-bottom'],
  'padding-inline-start': ['padding-left'],
  'padding-inline-end': ['padding-right'],
  'border-color': ['border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'],
  'border-width': ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'],
  'border-style': ['border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style'],
  'border-radius': ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'],
  gap: ['row-gap', 'column-gap'],
  'inline-size': ['width'],
  'block-size': ['height'],
  width: ['inline-size'],
  height: ['block-size'],
};
export const allowedProperties = (property) => new Set([property, ...(LONGHANDS[property] ?? [])]);

/**
 * 2. Reads where it claims, and nothing else: given the computed snapshot of
 * every element before and after setting ONE hook, the hook took effect iff
 * something changed, and every change is its own property (or a longhand of it).
 * Inherited properties (color, font-*) legitimately change on descendants too.
 * @returns {{ took: boolean, stray: string[] }}
 */
export function judgeHook(property, before, after, sentinel) {
  const allowed = allowedProperties(property);
  let took = false;
  const stray = [];
  for (const [el, props] of Object.entries(after)) {
    for (const [p, v] of Object.entries(props)) {
      if (sameValue(before[el]?.[p], v)) continue;
      if (allowed.has(p)) {
        took = true;
        continue;
      }
      if (consequence(property, p, v, sentinel)) continue;
      stray.push(`${el} ${p}: ${before[el]?.[p]} -> ${v}`);
    }
  }
  return { took, stray };
}

/**
 * A change that follows from the hook's own property rather than a second
 * declaration reading it: box sizes reflow when a size moves, a relative
 * line-height and em tracking follow the font size, and currentColor edges
 * follow the text colour.
 */
function consequence(property, p, value, sentinel) {
  if (p === 'width' || p === 'height') return true;
  if (property === 'font-size' && (p === 'line-height' || p === 'letter-spacing')) return true;
  if (property === 'color' && /color$|^fill$|^stroke$/.test(p) && value === sentinel) return true;
  return false;
}

/** Equal, or two lengths within 0.05px (sub-pixel text metrics differ between loads). */
export function sameValue(a, b) {
  if (a === b) return true;
  const na = /^(-?[\d.]+)px$/.exec(a ?? '');
  const nb = /^(-?[\d.]+)px$/.exec(b ?? '');
  return Boolean(na && nb && Math.abs(Number(na[1]) - Number(nb[1])) <= 0.05);
}

/** 1. Zero change: two snapshots of the same story, with and without hooks. */
export function snapshotDiff(withHooks, withoutHooks) {
  const out = [];
  const els = new Set([...Object.keys(withHooks), ...Object.keys(withoutHooks)]);
  for (const el of els) {
    const a = withHooks[el] ?? {};
    const b = withoutHooks[el] ?? {};
    for (const p of new Set([...Object.keys(a), ...Object.keys(b)])) if (!sameValue(a[p], b[p])) out.push(`${el} ${p}: ${b[p]} -> ${a[p]}`);
  }
  return out;
}

/** A value of the right kind, distinctive enough not to occur by chance. */
export function sentinelFor(property) {
  if (/color|^fill$|^stroke$|^background$/.test(property)) return 'rgb(1, 2, 3)';
  if (property === 'opacity') return '0.37';
  if (property === 'font-weight') return '345';
  if (property === 'font-family') return 'SentinelFace';
  if (property === 'border-style') return 'dotted';
  if (property === 'shadow' || property === 'box-shadow') return 'rgb(1, 2, 3) 0px 0px 0px 7px';
  return '37px';
}
