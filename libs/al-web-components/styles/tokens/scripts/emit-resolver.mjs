/**
 * The DTCG 2025.10 resolver: a GENERATED face of the token source (lore
 * decision/dtcg-resolver-is-generated, after Mortar's ADR 0006/0008).
 *
 * The tier folders and the axis mode files stay the only authored source; the
 * token build calls `buildResolvers()` last, and this writes, per design system
 * (project), `styles/resolver/<project>.resolver.json`. The source is strictly
 * 2025.10-valid, so a resolver references the source files themselves
 * (`../tokens/…`, the same relative path in the repo and the published
 * package) and writes only what differs: the contrast windows, and an axis
 * context that leaves out tokens the project declares
 * (`styles/resolver/<project>/generated/`). Vendor-typed tokens (types the
 * Format does not define: font-style, text-decoration, gradient keywords) sit
 * inline in their family's file, as in the source; check-dtcg allows only that
 * closed list.
 * Style Dictionary cannot read a resolver document (style-dictionary#1590), so
 * nothing here feeds the CSS; `pnpm check:resolver` proves the two agree.
 *
 * ONE DOCUMENT PER PROJECT. A design system is its stylesheet, one per page
 * (CLAUDE.md § Theming), so each project is its own resolver rather than a
 * `project` modifier whose contexts would overlap the colour scheme's.
 *
 *   sets       primitive  tier-01-primitive/*.json, then the project's restated ramps
 *              semantic   tier-02-semantic/*.json, then the project's rebinds
 *              recipe     tier-03-recipe/*.json (never declared in CSS: a slot
 *                         reads its semantic default, which is what it resolves to here)
 *   modifiers  color      colour scheme x contrast window, one product so no two
 *                         modifiers write the same token (Mortar ADR 0008 §4)
 *              density, motion, shape   one context per axis mode file
 *
 * What the Format cannot say lives in `$extensions["org.altitude.resolver"]`
 * (the CSS attribute each context maps to, the `%` unit convention, the vendor
 * types), never a value. The legacy `--al-theme-*` names (including the v2
 * typography presets the build synthesises) are compat material and are not
 * described.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { UNIT_CONVENTIONS, isAlias, aliasTarget } from '../../../cli/lib/token-value.mjs';
import { brandParts } from './model-brand.mjs';
import { slides, slideRung, rungPath, rungOfPath } from './model-contrast.mjs';
import { themeFile, schemeFile, axisFile, recipeAxes, recipeAxisFile } from './model-layout.mjs';

const EXT = 'org.altitude.resolver';
const AXIS_EXT = 'org.altitude.axis';
/** Types the 2025.10 Format does not define, allowed inline for the closed list of families in check-dtcg. */
export const VENDOR_TYPES = new Set(['string']);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const readJson = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));
const jsonFiles = async (dir) => {
  try {
    return (await fs.readdir(dir, { withFileTypes: true }))
      .filter((e) => e.isFile() && e.name.endsWith('.json'))
      .map((e) => path.join(dir, e.name))
      .sort();
  } catch {
    return [];
  }
};

/** `[{ path, node }]` for every token leaf, `$type` inherited from groups made explicit. */
function leaves(node, segs = [], inherited, out = []) {
  if (!isObject(node)) return out;
  const type = node.$type ?? inherited;
  if ('$value' in node) {
    out.push({ path: segs, node: type && !node.$type ? { ...node, $type: type } : node });
    return out;
  }
  for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) leaves(v, [...segs, k], type, out);
  return out;
}

/** A token tree from `[{ path, node }]`. */
function tree(entries) {
  const root = {};
  for (const { path: segs, node } of entries) {
    let at = root;
    for (const s of segs.slice(0, -1)) at = at[s] ??= {};
    at[segs.at(-1)] = node;
  }
  return root;
}

/** Drop authoring-only extensions from a copied token (axis emission intent is CSS-only). */
function publishable(node) {
  if (!node.$extensions?.[AXIS_EXT]) return node;
  const { [AXIS_EXT]: _axis, ...rest } = node.$extensions;
  return { ...node, $extensions: Object.keys(rest).length ? rest : undefined };
}

export async function buildResolvers({ dtcgDir, resolverDir, projects, schemes, defaultScheme, axes }) {
  await fs.rm(resolverDir, { recursive: true, force: true });
  await fs.mkdir(resolverDir, { recursive: true });
  const written = [];
  /** A source file, referenced where it lives: relative to the resolver document. */
  const sourceRef = (file) => ({ $ref: path.relative(resolverDir, file).split(path.sep).join('/') });
  for (const project of projects) {
    const isBase = project === projects[0];
    const dir = path.join(resolverDir, project);
    const refOf = (file) => `${project}/${file}`;
    const seen = new Map();
    const write = async (file, json) => {
      const text = `${JSON.stringify(json, null, 2)}\n`;
      if (seen.has(file)) {
        if (seen.get(file) !== text) throw new Error(`[resolver] ${project}: two different sources would both be written to ${file}`);
        return { $ref: refOf(file) };
      }
      await fs.mkdir(path.dirname(path.join(dir, file)), { recursive: true });
      await fs.writeFile(path.join(dir, file), text);
      seen.set(file, text);
      return { $ref: refOf(file) };
    };
    /** Publish a token list as one source. Vendor-typed tokens (the closed list) stay inline, as in the source files. */
    const publish = async (file, entries, description) => {
      if (!entries.length) return [];
      const nodes = entries.map((e) => (VENDOR_TYPES.has(e.node.$type) ? e : { ...e, node: publishable(e.node) }));
      return [await write(file, { $description: description, ...tree(nodes) })];
    };
    const fromFiles = async (files) => {
      const out = [];
      for (const f of files) for (const e of leaves(await readJson(f))) out.push({ ...e, file: path.relative(dtcgDir, f).split(path.sep).join('/') });
      return out;
    };
    const copyFile = async (file) => [sourceRef(file)];

    // ---- sets ----
    // A brand is one file (Mortar's theme file), split by brandParts(): its
    // restated ramps join the primitive set, its every-scheme overlays the
    // semantic set, its per-scheme overlays the colour contexts. Each part is
    // published as a generated source, because the file's scheme-scoped paths
    // (`semantic.color-scheme.<scheme>.*`) are not the paths they re-bind.
    const brand = isBase ? { flat: [], overlays: {} } : brandParts(await readJson(themeFile(project, dtcgDir)));
    const asEntries = (list) => list.map(({ path: segs, token }) => ({ path: segs, node: token }));
    const brandPrimitive = asEntries(brand.flat.filter((e) => e.path[0] === 'primitive'));
    const brandSemantic = asEntries(brand.flat.filter((e) => e.path[0] !== 'primitive'));
    const primitiveFiles = await jsonFiles(path.join(dtcgDir, 'tier-01-primitive'));
    const semanticFiles = await jsonFiles(path.join(dtcgDir, 'tier-02-semantic'));
    const brandNote = `Generated from styles/tokens/${themeFile(project)}`;
    const recipeFiles = await jsonFiles(path.join(dtcgDir, 'tier-03-recipe'));
    const setSources = async (files, label) => {
      const sources = [];
      for (const f of files) sources.push(...await copyFile(f));
      return sources;
    };
    const sets = {
      primitive: {
        description: `Tier 1 primitives${isBase ? '' : `, then ${project}'s restated ramps`}.`,
        sources: [...await setSources(primitiveFiles, 'Tier 1'), ...(brandPrimitive.length ? await publish('generated/brand.primitive.json', brandPrimitive, `${brandNote}: its restated ramps.`) : [])],
      },
      semantic: {
        description: `Tier 2 semantic tokens outside the colour scheme and the axes${isBase ? '' : `, then ${project}'s overlays`}.`,
        sources: [...await setSources(semanticFiles, 'Tier 2'), ...(brandSemantic.length ? await publish('generated/brand.semantic.json', brandSemantic, `${brandNote}: its overlays in every colour scheme.`) : [])],
      },
      recipe: { description: 'Tier 3 recipe slots. The CSS never declares a slot (components read var(--al-recipe-…, <semantic default>)), so a slot resolves to its semantic default here.', sources: await setSources(recipeFiles, 'Tier 3') },
    };
    const baseDeclares = new Set([...(await fromFiles([...primitiveFiles, ...semanticFiles])).map((e) => e.path.join('.')), ...brand.flat.map((e) => e.path.join('.'))]);

    // ---- color: scheme x contrast window ----
    const contrast = axes.find((a) => a.axis === 'contrast');
    const colorContexts = {};
    const colorAttributes = {};
    for (const scheme of schemes) {
      const schemeFiles = [schemeFile(scheme, dtcgDir)];
      const brandScheme = asEntries(brand.overlays[scheme] ?? []);
      const schemeSources = [];
      for (const f of schemeFiles) schemeSources.push(...await copyFile(f));
      if (brandScheme.length) schemeSources.push(...await publish(`generated/brand.color-scheme.${scheme}.json`, brandScheme, `${brandNote}: its overlays for colour scheme ${scheme}.`));
      // The scheme's own value of each rung (brand overlay last), for the window to alias.
      const own = new Map([...(await fromFiles(schemeFiles)), ...brandScheme].map((e) => [e.path.join('.'), e.node.$value]));
      colorContexts[scheme] = schemeSources;
      colorAttributes[scheme] = { 'data-al-color-scheme': scheme };
      for (const mode of contrast.modes) {
        // A window mode re-points rungs at each other (weak -> weaker); flattened
        // naively that would slide two steps, as `var()` would in CSS. Each slid
        // rung takes the SCHEME's own value of the rung it moves to (the CSS
        // aliases scheme-resolved copies for the same reason).
        const file = axisFile('contrast', mode, dtcgDir);
        const window = leaves(await readJson(file)).map(({ path: segs, node }) => {
          if (slides(node)) {
            // A layer slides one rung from wherever this scheme puts it (model-contrast.mjs).
            const at = own.get(segs.join('.'));
            const rung = isAlias(at) ? rungOfPath(aliasTarget(at)) : null;
            if (!rung) throw new Error(`[resolver] ${project}/${scheme}: ${segs.join('.')} slides with contrast, but the scheme sets it to ${JSON.stringify(at)}, not a background rung`);
            return { path: segs, node: publishable({ ...node, $value: own.get(rungPath(slideRung(rung, mode))) }) };
          }
          const target = isAlias(node.$value) ? aliasTarget(node.$value) : null;
          if (!target || !own.has(target)) return { path: segs, node: publishable(node) };
          return { path: segs, node: publishable({ ...node, $value: own.get(target) }) };
        });
        colorContexts[`${scheme}-${mode}`] = [
          ...schemeSources,
          ...await publish(`generated/color.${scheme}-${mode}.json`, window, `Generated from ${axisFile('contrast', mode)} for colour scheme ${scheme}: each slid rung holds the scheme's own value of the rung it moves to.`),
        ];
        colorAttributes[`${scheme}-${mode}`] = { 'data-al-color-scheme': scheme, 'data-al-contrast': mode };
      }
    }

    // ---- density, motion, shape ----
    const modifiers = {
      color: {
        description: 'Colour scheme and contrast window, as one modifier so no two modifiers write the same token.',
        contexts: colorContexts,
        default: defaultScheme,
        $extensions: { [EXT]: { cssAttributes: colorAttributes } },
      },
    };
    for (const spec of axes.filter((a) => a.axis !== 'contrast')) {
      const contexts = {};
      for (const mode of spec.modes) {
        const file = axisFile(spec.axis, mode, dtcgDir);
        const doc = await readJson(file);
        const isDefault = doc.$extensions?.[AXIS_EXT]?.default === true;
        // `css: "initial"` / `"omit"` tokens are absent in CSS, so a var()
        // fallback resolves; their `$value` records what that fallback resolves
        // to, which is the effective value. Where the project's own sets declare
        // the token, the CSS keeps that declaration instead, so it is left out.
        const all = leaves(doc);
        const entries = all.filter(({ path: segs, node }) => {
          const css = node.$extensions?.[AXIS_EXT]?.css;
          return !(css && baseDeclares.has(segs.join('.')));
        });
        // The default density is the base ladder itself; restating it adds nothing.
        // An unfiltered mode file is referenced where it lives.
        contexts[mode] = isDefault && spec.axis === 'density'
          ? []
          : entries.length === all.length
            ? [sourceRef(file)]
            : await publish(`generated/${spec.axis}.${mode}.json`, entries, `Generated from ${axisFile(spec.axis, mode)} for ${project}: the tokens ${project}'s own sets declare are left out, as the CSS keeps those declarations.`);
      }
      const def = spec.modes.find((m) => m === 'default') ?? spec.modes[0];
      modifiers[spec.axis] = {
        description: `The ${spec.axis} axis (data-al-${spec.axis}).`,
        contexts,
        default: def,
        $extensions: { [EXT]: { cssAttribute: `data-al-${spec.axis}` } },
      };
    }

    // ---- recipe axes (Mortar's appearance) ----
    // Each mode file is a context; the default mode is the recipe itself, which
    // the CSS never declares (a slot reads its semantic default), and the
    // others are declared on [data-al-<axis>]. Published through publish(),
    // which keeps a mode's vendor-typed slots (the gradient keywords) inline.
    for (const [axis, spec] of Object.entries(recipeAxes(dtcgDir))) {
      const contexts = {};
      for (const mode of spec.modes) {
        const file = recipeAxisFile(axis, mode, dtcgDir);
        contexts[mode] = await publish(`generated/${axis}.${mode}.json`, leaves(await readJson(file)), `Generated from ${recipeAxisFile(axis, mode)}: the ${axis} axis's ${mode} mode.`);
      }
      modifiers[axis] = {
        description: `The ${axis} recipe axis (data-al-${axis}): each mode restates the recipe's slots.`,
        contexts,
        default: spec.default,
        $extensions: { [EXT]: { cssAttribute: `data-al-${axis}`, tier: 'recipe' } },
      };
    }

    // ---- orthogonality: no two modifiers write one path ----
    const writers = new Map();
    for (const [name, mod] of Object.entries(modifiers)) {
      for (const sources of Object.values(mod.contexts)) {
        for (const { $ref } of sources) {
          const file = path.join(resolverDir, $ref);
          for (const e of leaves(await readJson(file))) {
            const p = e.path.join('.');
            const prior = writers.get(p);
            if (prior && prior !== name) throw new Error(`[resolver] ${project}: modifiers "${prior}" and "${name}" both write ${p}`);
            writers.set(p, name);
          }
        }
      }
    }

    sets.primitive.$extensions = {
      [EXT]: {
        documentLevel: true,
        project,
        cssPrefix: 'al',
        stylesheet: `project/${project}.css`,
        vendorTypes: [...VENDOR_TYPES],
        unitConventions: Object.fromEntries(Object.entries(UNIT_CONVENTIONS).map(([unit, c]) => [unit, { extension: 'org.altitude.token.cssUnit', css: c.css, description: c.description }])),
        notDescribed: 'The legacy --al-theme-* names, including the synthesised v2 typography presets: compat material until v4.',
      },
    };
    const document = {
      $schema: 'https://www.designtokens.org/schemas/2025.10/resolver.json',
      version: '2025.10',
      name: `${project} tokens`,
      description: `GENERATED by libs/al-web-components/styles/tokens/scripts/emit-resolver.mjs from styles/tokens/ on every token build. Do not edit. The ${project} design system's tokens and theme axes as a DTCG 2025.10 resolver (lore decision/dtcg-resolver-is-generated).`,
      sets,
      modifiers,
      resolutionOrder: [
        { $ref: '#/sets/primitive' },
        { $ref: '#/sets/semantic' },
        { $ref: '#/sets/recipe' },
        ...Object.keys(modifiers).map((m) => ({ $ref: `#/modifiers/${m}` })),
      ],
    };
    const docPath = path.join(resolverDir, `${project}.resolver.json`);
    await fs.writeFile(docPath, `${JSON.stringify(document, null, 2)}\n`);
    written.push(`${project}.resolver.json (${Object.values(colorContexts).length} color contexts, ${seen.size} sources)`);
  }
  return written;
}
