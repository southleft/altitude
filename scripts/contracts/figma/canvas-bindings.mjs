/**
 * canvas-bindings.mjs — the ONE copy of the plugin-side "which Figma variables
 * (and effect styles) does this node bind" collector, used by
 * scripts/contracts/extract-canvas.mjs's sandbox snapshot and exercised offline
 * by scripts/__tests__/canvas-effect-bindings.test.mjs.
 *
 * Why it is its own module (2026-11-30, rules lane): extract-canvas.mjs is a
 * CLI that runs `await main()` at import, so nothing in it can be tested, and
 * its collector read fills and strokes only. An effect's colour binding (the
 * Input Focus halo, a DROP_SHADOW bound to theme/color/border/primary-weak)
 * and an applied effect style (box-shadow/lg on a panel) never reached the
 * canvas contract, so diff-contracts reported every bound shadow as
 * missing-in-canvas although the canvas had it.
 *
 * What it reports, per node (keys are canvas-contract `boundVariables` keys):
 *   <prop>                   node-level bindings (itemSpacing, cornerRadius, ...)
 *   fills[i].color           paint colour bindings
 *   strokes[i].color
 *   effects[i].<field>       effect field bindings (color, radius, spread,
 *                            offsetX, offsetY), ONLY when no effect style is
 *                            applied: a style's effects are the style's own
 *                            internals, not this node's bindings
 *   effectStyle              the applied effect style, reported as the CODE
 *                            token it stands for (conventions.mjs
 *                            EFFECT_STYLE_NAMES_BY_TOKEN, reversed) so it
 *                            compares with the contract's box-shadow token;
 *                            an unmapped style keeps its own name, which then
 *                            surfaces as a named missing-in-code row
 *
 * NOTE: no backticks inside the snippet body (it is embedded in a template).
 */
import { EFFECT_STYLE_NAMES_BY_TOKEN } from './conventions.mjs';

/** Effect-style NAME (as the file spells it) -> the code token it stands for. */
export function effectStyleTokenByName() {
  const out = {};
  for (const [token, names] of Object.entries(EFFECT_STYLE_NAMES_BY_TOKEN)) {
    for (const name of names) if (!(name in out)) out[name] = token;
  }
  return out;
}

/**
 * Plugin-side source defining `async function collectBoundVariables(n)`.
 * The caller's sandbox must already define `async function resolveVar(id)`
 * (variable id -> name or null).
 */
export function collectBoundVariablesSnippet(tokenByStyleName = effectStyleTokenByName()) {
  return `
    const EFFECT_STYLE_TOKEN_BY_NAME = ${JSON.stringify(tokenByStyleName)};
    const EFFECT_STYLE_NAME_CACHE = {};
    async function effectStyleNameOf(id) {
      if (Object.prototype.hasOwnProperty.call(EFFECT_STYLE_NAME_CACHE, id)) return EFFECT_STYLE_NAME_CACHE[id];
      let name = null;
      try { const s = await figma.getStyleByIdAsync(id); name = s ? s.name : null; } catch (e) { name = null; }
      EFFECT_STYLE_NAME_CACHE[id] = name;
      return name;
    }
    async function collectBoundVariables(n) {
      const out = {};
      const bv = n.boundVariables || {};
      for (const prop in bv) {
        const ref = bv[prop];
        if (ref && ref.type === 'VARIABLE_ALIAS' && ref.id) out[prop] = await resolveVar(ref.id);
      }
      if (Array.isArray(n.fills)) {
        for (let i = 0; i < n.fills.length; i++) {
          const id = n.fills[i] && n.fills[i].boundVariables && n.fills[i].boundVariables.color && n.fills[i].boundVariables.color.id;
          if (id) out['fills[' + i + '].color'] = await resolveVar(id);
        }
      }
      if (Array.isArray(n.strokes)) {
        for (let i = 0; i < n.strokes.length; i++) {
          const id = n.strokes[i] && n.strokes[i].boundVariables && n.strokes[i].boundVariables.color && n.strokes[i].boundVariables.color.id;
          if (id) out['strokes[' + i + '].color'] = await resolveVar(id);
        }
      }
      const styleId = typeof n.effectStyleId === 'string' && n.effectStyleId ? n.effectStyleId : null;
      if (styleId) {
        const styleName = await effectStyleNameOf(styleId);
        if (styleName) out.effectStyle = EFFECT_STYLE_TOKEN_BY_NAME[styleName] || styleName;
      } else if (Array.isArray(n.effects)) {
        for (let i = 0; i < n.effects.length; i++) {
          const ebv = (n.effects[i] && n.effects[i].boundVariables) || {};
          for (const field of Object.keys(ebv).sort()) {
            const ref = ebv[field];
            if (ref && ref.type === 'VARIABLE_ALIAS' && ref.id) out['effects[' + i + '].' + field] = await resolveVar(ref.id);
          }
        }
      }
      return out;
    }
  `;
}
