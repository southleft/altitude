// Tier 4 component tokens in the manifest (TOK-21, #108).
//
// Every generated --al-component-* hook (.altitude/component-tokens.json,
// written by libs/al-web-components/styles/scripts/emit-component-tokens.mjs) becomes a `cssProperties`
// entry on its element, so the CEM, the schemas, the docs and the MCP list the
// hooks without anyone writing an @cssproperty line for them. Hand-written
// @cssproperty entries (the v2 hooks) are kept. A brand layer's config passes
// `{ brandLayer: '<project>' }` to read that layer's hooks
// (`brandLayers.<project>` in the manifest); its components register the same
// al-* tags.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MANIFEST = fileURLToPath(new URL('../../../.altitude/component-tokens.json', import.meta.url));

function describe(h) {
  const where = h.part ? `the ${h.part} part` : 'the component';
  const variant = h.variants?.length ? ` (${h.variants.join(', ')})` : '';
  const state = h.states?.length ? ` when ${h.states.join(' and ')}` : '';
  return `Generated hook: ${h.property} of ${where}${variant}${state}. Unset, it renders ${h.fallbacks[0]}.`;
}

export default function componentTokens({ brandLayer } = {}) {
  return {
    name: 'altitude-component-tokens',
    packageLinkPhase({ customElementsManifest }) {
      if (!existsSync(MANIFEST)) return;
      const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
      const components = brandLayer ? manifest.brandLayers?.[brandLayer]?.components : manifest.components;
      if (!components) throw new Error(`altitude-component-tokens: no brand layer "${brandLayer}" in .altitude/component-tokens.json`);
      for (const module of customElementsManifest.modules ?? []) {
        const m = /components\/([a-z0-9-]+)\/\1\.ts$/.exec(module.path.replaceAll('\\', '/'));
        const hooks = m && components[m[1]]?.hooks;
        if (!hooks?.length) continue;
        for (const declaration of module.declarations ?? []) {
          if (!declaration.customElement || declaration.tagName !== `al-${m[1]}`) continue;
          const have = new Set((declaration.cssProperties ?? []).map((p) => p.name));
          declaration.cssProperties = [
            ...(declaration.cssProperties ?? []),
            ...hooks.filter((h) => !have.has(h.name)).map((h) => ({ name: h.name, description: describe(h) })),
          ];
        }
      }
    },
  };
}
