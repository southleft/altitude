/**
 * derive-ops.mjs — the PARITY CORE: contract JSON -> deterministic
 * intermediate OPS artifact (T12, spec
 * 2026-08-25-contract-backed-figma-parity-and-generation; split out of
 * generate-figma.mjs by spec 2026-08-26-modularize-generate-figma-mjs…).
 *
 * Pure function: same `contract` + same resolved per-component `config` ->
 * byte-identical `JSON.stringify(ops, null, 2)` every call (proven by
 * `--check-determinism`). No fs/network beyond the caller-supplied inputs.
 *
 * This is deliberately a NEW, small builder, not a re-drive of
 * build-component-ops.mjs / build-page.mjs: those consume measured DOM PIXEL
 * specs (measure-components.mjs's spec-light/dark.json — real x/y/w/h boxes,
 * real rendered characters). A contract carries none of that — anatomy is
 * COARSE (display/direction/align/justify only, no pixel geometry, no text
 * content — see contract.schema.json's anatomyNode) by design (it documents
 * what canvas-expressible facts the contract can honestly assert, not a
 * layout DSL a renderer consumes). So the reusable parts of the existing
 * pipeline are its CONVENTIONS, not its input shape:
 *   - token binding: a contract token already carries `.figma` (the resolved
 *     Figma variable NAME) directly — token-map.mjs's job is already done.
 *   - library conventions (State axis, Title Case values, "Primary" not
 *     "default", Text/Is Full Width/Slot Before/Slot After/Icon Before/Icon
 *     After component properties, a 2px stroke focus ring) come straight from
 *     .claude/skills/altitude-figma-sync/SKILL.md — now centralized in
 *     conventions.mjs.
 */
import {
  DOC_HEADER_LINK_TEXT,
  DOC_HEADER_MASTER_NAME,
  DOC_HEADER_MASTER_PAGE,
  DOC_HEADER_MIN_WIDTH_PX,
  docHeaderDescription,
  docHeaderDocsUrl,
} from './doc-header-style.mjs';
import { normKey, STATE_ORDER, BOOLEAN_AXIS_CANONICAL_ORDER, ARRANGEMENT_PRIMITIVES } from './conventions.mjs';
import { DEFAULT_COMPONENT_CONFIG } from './component-config.mjs';

/** Anatomy node (contract.schema.json shape) -> build-tree node carrying only
 * resolved Figma variable NAMES (contract tokens already carry `.figma`). */
/**
 * CSS shorthand -> the longhand the set builder actually reads (spec
 * 2026-08-26-contract-coverage…, Badge walkthrough bug): SCSS-derived
 * conditionalBindings carry `background:` (the shorthand the stylesheet
 * literally wrote) while measured anatomy carries BOTH `background` and
 * `background-color` — the builder reads `background-color`, so an
 * un-normalized variant delta under `background` silently lost to the root's
 * stale default (every Badge variant rendered the default-grey pill).
 * Normalizing here, at map-build time, lets plain `{ ...root, ...variant }`
 * layering do the right thing in every consumer.
 */
function normalizeCssProp(cssProp) {
  return cssProp === 'background' ? 'background-color' : cssProp;
}

/** The four corner longhands, in Figma's corner order (TL, TR, BR, BL). */
export const CORNER_RADIUS_PROPS = Object.freeze([
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
]);

/**
 * PER-CORNER RADIUS (G8, 2026-11-29). The builder binds each corner to its OWN
 * longhand token, because the corners can differ (the dropdown header row is
 * `r r 0 0`, measured as TL/TR longhands only). A measured node always carries
 * the longhands its shorthand expands to, but an SCSS-derived layer
 * (conditionalBindings) records only the `border-radius` the stylesheet wrote —
 * so without this a variant whose radius differs from the measured base (the
 * southleft card's `service`/`tool` variants) would keep the base corners. A
 * layer that names the shorthand and NO longhand therefore speaks for all four
 * corners; one that names any longhand already says per corner what it means.
 */
function expandRadiusShorthand(map) {
  if (!map['border-radius'] || CORNER_RADIUS_PROPS.some((p) => map[p])) return map;
  for (const p of CORNER_RADIUS_PROPS) map[p] = map['border-radius'];
  return map;
}

/** Does any node BELOW this one carry a nested-component annotation? (The root
 * itself is this contract's own component and is never annotated.) */
function hasNestedAnnotation(n) {
  for (const c of n?.children || []) if (c.component || hasNestedAnnotation(c)) return true;
  return false;
}

/**
 * Every text the anatomy WALK draws as this component's OWN TEXT node, in
 * document order: a childless, text-bearing node (the walk's text-leaf rule)
 * that is not inside a nested component (an instance boundary — its copy is
 * that set's own Text property), not inside a visually-hidden (<=2px, sr-only)
 * subtree, not a form control (drawn as a box), and not a curated literal glyph
 * (`textContent` classes, drawn as an unwired 'Literal:' node). Mirrors
 * build-set-code.mjs's buildAnatomyChildren skip rules; the root is never a
 * text leaf there (the walk builds the root's CHILDREN).
 */
function ownTextLeaves(root, literalClasses = new Set()) {
  return ownTextLeafNodes(root, literalClasses).map((n) => n.text);
}

/** The own text LEAF NODES (same walk as ownTextLeaves), so a caller can read
 * which slot each one renders (`renders.slot`). */
function ownTextLeafNodes(root, literalClasses = new Set()) {
  const out = [];
  const visit = (n, isRoot) => {
    if (!n) return;
    if (!isRoot) {
      // An arrangement primitive (al-layout) has no set and is BUILT as plain
      // frames, so text inside it is this component's own (2026-11-30, al-card:
      // the header copy sits in two nested al-layouts and lost its Header
      // property). Same read-through rule as coverageMisses.
      if (n.component && !ARRANGEMENT_PRIMITIVES.includes(n.component)) return;
      if (n.box && n.box.w <= 2 && n.box.h <= 2) return;
      if (n.svg || n.spacer) return;
      const kids = n.children || [];
      if (!kids.length) {
        const isFormControl = ['input', 'textarea', 'select'].includes(String(n.tag));
        const isLiteral = String(n.cls || '').split(/\s+/).some((c) => literalClasses.has(c));
        if (n.text && !isFormControl && !isLiteral) out.push(n);
        return;
      }
    }
    for (const c of n.children || []) visit(c, false);
  };
  visit(root, true);
  return out;
}

/**
 * THE build-path decision, made once (it used to be recomputed inside the
 * plugin code from the same ops): does this set build by WALKING its anatomy,
 * or by the icon–label–icon pilot recipe (al-button's T12–T30 path)?
 *   - a composite (a nested-component annotation anywhere) walks;
 *   - a case-axis component walks (its STRUCTURE differs per case);
 *   - and (2026-11-29) a component whose anatomy carries MORE THAN ONE own text
 *     leaf walks — it is structurally richer than icon–label–icon, and the pilot
 *     recipe draws exactly one label, so al-testimonial came out as its quote
 *     alone and al-time-selector-list as one bold 'Time' with no list. Measured
 *     blast radius across both projects: those two tags only (every pilot-built
 *     set in the file has at most one text).
 * build-set-code.mjs embeds this value, so ops and plugin cannot disagree.
 */
export function usesAnatomyWalk({ root, caseRoots = [], axes = [], literalClasses } = {}) {
  if (hasNestedAnnotation(root) || caseRoots.some((c) => hasNestedAnnotation(c.root))) return true;
  if (axes.some((a) => a.kind === 'case')) return true;
  return ownTextLeaves(root, literalClasses).length > 1;
}

/**
 * COVERAGE MISSES (2026-11-30, gen-fixes): every prop and slot of the contract
 * this set does not represent, NAMED in the run's degradations, one entry each
 * (`unrepresented-prop:<name>`, `unrepresented-slot:<name>`), unless curated
 * out (bindings.figma.omit / slots[].figmaOmit). Represented means a variant
 * axis (the enum axis; a case axis's backing props or slot; a non-default
 * option its is/has-prefixed prop names: State=Disabled <- isDisabled,
 * Checked=Indeterminate <- isIndeterminate), a component property (Is
 * Full Width, Slot Before/After), or a node some variant draws that renders it
 * (anatomyNode `renders`: read through the arrangement primitive, never inside
 * another nested component, never in a <=2px visually hidden box). Before this
 * a coverage gap was silent: al-stat's size and polarity had no variant, no
 * property and no line anywhere in the run.
 */
function coverageMisses({ contract, variantProp, caseAxisBacking, axes, layoutBooleans, fullWidthName, drawnTrees, nestedProps }) {
  const props = new Set();
  const slots = new Set();
  // nestedProps "$expose": [props] - the nested instance is exposed
  // (isExposedInstance), so those props are edited through its own properties.
  for (const entry of Object.values(nestedProps || {})) {
    for (const one of (Array.isArray(entry) ? entry : [entry])) for (const n of ((one && one.$expose) || [])) props.add(n);
  }
  if (variantProp) props.add(variantProp.name);
  for (const b of caseAxisBacking) {
    for (const p of b.props) props.add(p);
    if (b.slot !== null) slots.add(b.slot);
  }
  const optionKeys = new Set(axes.flatMap((a) => a.values.filter((v) => v !== a.default)).map(normKey));
  for (const p of contract.props || []) if (optionKeys.has(normKey(String(p.name).replace(/^(is|has)(?=[A-Z])/, '')))) props.add(p.name);
  // A hide<Axis> prop is the Hidden option of the axis it names, as
  // State=Disabled names isDisabled: Label=Hidden <- hideLabel (2026-11-30,
  // rules-finish). An uncurated Label case axis is backed by the `label`
  // string prop (strippedPropKey), so without this textarea, select and search
  // named a hideLabel their own Label axis draws.
  for (const a of axes) {
    if (!a.values.some((v) => normKey(v) === 'hidden')) continue;
    for (const p of contract.props || []) if (normKey(p.name) === normKey(`hide${a.name}`)) props.add(p.name);
  }
  for (const b of layoutBooleans) {
    if (b.isOmit) continue;
    if (b.kind === 'fullWidth') props.add(fullWidthName);
    else slots.add(b.side);
  }
  const walk = (n, isRoot) => {
    if (!n || (!isRoot && n.box && n.box.w <= 2 && n.box.h <= 2)) return;
    if (n.renders?.prop) props.add(n.renders.prop);
    if (typeof n.renders?.slot === 'string') slots.add(n.renders.slot);
    if (!isRoot && n.component && !ARRANGEMENT_PRIMITIVES.includes(n.component)) return;
    for (const c of n.children || []) walk(c, false);
  };
  for (const t of drawnTrees) walk(t, true);
  const out = [];
  for (const p of contract.props || []) {
    if (props.has(p.name) || p.bindings?.figma?.omit) continue;
    out.push(`unrepresented-prop:${p.name} — ${/^[aeiou]/.test(p.type) ? 'an' : 'a'} ${p.type} prop${p.deprecated ? ' (deprecated)' : ''} with no variant axis, ` +
      'component property or drawn layer in this set; curate bindings.figma.omit with an omitReason if that is deliberate.');
  }
  for (const s of contract.slots || []) {
    if (slots.has(s.name) || s.figmaOmit) continue;
    out.push(`unrepresented-slot:${s.name || '(default)'} — no variant axis, component property or drawn layer in this set; ` +
      'curate figmaOmit with a figmaOmitReason if that is deliberate.');
  }
  return out;
}

/** The first text-bearing node, depth-first (the label recipe draws its copy). */
function firstTextNode(n) {
  if (!n) return null;
  if (n.text) return n;
  for (const c of n.children || []) {
    const t = firstTextNode(c);
    if (t) return t;
  }
  return null;
}

/** default-first (G5): the axis default at index 0, every other value after it
 * in the axis's existing (declared) order. The set builder lays variants out in
 * value order and Figma's default variant is the top-left cell, so this is what
 * makes a fresh set — and every instance placed from it — default to the CODE
 * default rather than to whichever option sorts first (al-avatar's Badge=Danger,
 * al-search's Label=Hidden, al-stepper-item's Status=Active). */
function defaultFirst(values, dflt) {
  return values.includes(dflt) ? [dflt, ...values.filter((v) => v !== dflt)] : [...values];
}

/** Contract paint ({ token, color, currentColor }) -> ops paint carrying the
 * Figma variable NAME (or the measured colour when no variable maps). */
function convertPaint(p) {
  if (!p) return null;
  return {
    ...(p.token?.figma ? { figma: p.token.figma } : {}),
    ...(p.color ? { color: p.color } : {}),
    ...(p.currentColor ? { currentColor: true } : {}),
  };
}

/** Contract gradient -> ops gradient (stop tokens collapsed to variable names). */
function convertGradient(g) {
  return {
    ...g,
    stops: (g.stops || []).map((s) => ({
      ...(s.pos !== undefined ? { pos: s.pos } : {}),
      ...(s.posCss ? { posCss: s.posCss } : {}),
      ...(s.token?.figma ? { figma: s.token.figma } : {}),
      ...(s.color ? { color: s.color } : {}),
    })),
  };
}

/** Contract inline-svg fact -> ops vector fact (paints collapsed the same way). */
function convertSvg(svg) {
  return {
    ...svg,
    shapes: (svg.shapes || []).map((s) => ({
      ...s,
      ...(s.fill ? { fill: convertPaint(s.fill) } : {}),
      ...(s.stroke ? { stroke: convertPaint(s.stroke) } : {}),
    })),
    ...(svg.texts ? { texts: svg.texts.map((t) => ({ ...t, ...(t.fill ? { fill: convertPaint(t.fill) } : {}) })) } : {}),
  };
}

export function convertAnatomyNode(node) {
  if (!node) return null;
  const tokens = {};
  for (const [cssProp, binding] of Object.entries(node.tokens || {})) {
    if (binding && binding.figma) tokens[normalizeCssProp(cssProp)] = binding.figma;
  }
  return {
    tag: node.tag,
    cls: node.cls || null,
    // Nested-component annotation (spec 2026-08-26-contract-coverage…) —
    // carried through verbatim so the set builder can place an INSTANCE of
    // that component's own Figma set here instead of rebuilding the subtree.
    ...(node.component ? { component: node.component } : {}),
    // Which prop or slot this node draws (contract anatomyNode.renders): names
    // the text layer and feeds the coverage misses below.
    ...(node.renders ? { renders: node.renders } : {}),
    // Measured rendered text + size (Checkbox walkthrough) — real label
    // copy and leaf-glyph geometry, straight from the contract.
    ...(node.text ? { text: node.text } : {}),
    ...(node.box ? { box: node.box } : {}),
    ...(node.bw4 ? { bw4: node.bw4 } : {}),
    // PAGE-lane literal type metrics (generate-snippet attaches fsPx/lhPx —
    // the measured USED font-size/line-height; hero learnings note
    // 2026-08-28). Never present on real contracts, so component ops are
    // byte-identical to before.
    ...(node.fsPx ? { fsPx: node.fsPx } : {}),
    ...(node.lhPx ? { lhPx: node.lhPx } : {}),
    ...(node.padPx ? { padPx: node.padPx } : {}),
    ...(node.gapPx ? { gapPx: node.gapPx } : {}),
    ...(node.bgCss ? { bgCss: node.bgCss } : {}),
    ...(node.fcCss ? { fcCss: node.fcCss } : {}),
    ...(node.fwCss ? { fwCss: node.fwCss } : {}),
    ...(node.bcCss ? { bcCss: node.bcCss, bwPx: node.bwPx, ...(node.bw4 ? { bw4: node.bw4 } : {}) } : {}),
    ...(node.radPx ? { radPx: node.radPx } : {}),
    ...(node.textCase ? { textCase: node.textCase } : {}),
    ...(node.placeholder ? { placeholder: true } : {}),
    ...(node.absPos ? { absPos: node.absPos } : {}),
    ...(node.imgB64 ? { imgB64: node.imgB64 } : {}),
    ...(node.ffCss ? { ffCss: node.ffCss } : {}),
    ...(node.gridTex ? { gridTex: node.gridTex } : {}),
    ...(node.runs ? { runs: node.runs } : {}),
    ...(node.mbPx ? { mbPx: node.mbPx } : {}),
    ...(node.mrPx ? { mrPx: node.mrPx } : {}),
    ...(node.inlineFlow ? { inlineFlow: true } : {}),
    ...(node.ownTextAfter ? { ownTextAfter: true } : {}),
    ...(node.gridCols ? { gridCols: node.gridCols } : {}),
    // STRUCTURED PAINT FACTS (contract.schema.json spacer / gradients / shadow
    // / svg, measured 2026-11-29): an in-flow visibility:hidden box to reserve,
    // background gradients with per-stop variables, box-shadow geometry (its
    // effect-style token stays in `tokens['box-shadow']`), and an inline SVG as
    // path data with per-shape paint variables. Present only where measured,
    // so every other node's ops are byte-identical. build-set-code.mjs draws
    // all four (2026-11-29): a spacer is an unpainted frame of the measured
    // box, a gradient is a GRADIENT_* fill whose stops bind their variables,
    // a shadow is the effect style its token names (or DROP_SHADOW geometry),
    // and an svg is vectors from figma.createNodeFromSvg with each shape's
    // paint bound to its token variable.
    ...(node.spacer ? { spacer: true } : {}),
    ...(node.gradients ? { gradients: node.gradients.map(convertGradient) } : {}),
    ...(node.shadow ? { shadow: node.shadow } : {}),
    ...(node.svg ? { svg: convertSvg(node.svg) } : {}),
    layout: node.layout || null,
    tokens,
    children: (node.children || []).map(convertAnatomyNode).filter(Boolean),
  };
}

/** The first measured text anywhere in an anatomy tree (depth-first) — the
 * component's own real rendered copy, used as the Text property default so a
 * generated set (and its sheet instances) reads like the app, not like a
 * component-name placeholder. */
export function firstAnatomyText(root) {
  if (!root) return null;
  if (root.text) return root.text;
  for (const c of root.children || []) {
    const t = firstAnatomyText(c);
    if (t) return t;
  }
  return null;
}

/** Every DISTINCT component tag annotated anywhere in a converted anatomy
 * tree (outermost and nested alike — the builder applies its own
 * outermost-wins rule when placing instances), sorted for determinism. */
export function collectNestedComponentTags(root) {
  const out = new Set();
  const walk = (n) => {
    if (!n) return;
    if (n.component) out.add(n.component);
    for (const c of n.children || []) walk(c);
  };
  // The root itself is never annotated (it IS this contract's component).
  for (const c of root?.children || []) walk(c);
  return [...out].sort();
}

/** contract.anatomy.stateOverrides (node path -> cssProp -> tokenBinding) ->
 * the same shape with each binding collapsed to its Figma variable NAME. */
export function convertStateOverrides(stateOverrides) {
  const out = {};
  for (const [state, byPath] of Object.entries(stateOverrides || {})) {
    const paths = {};
    for (const [path, props] of Object.entries(byPath || {})) {
      const resolved = {};
      for (const [cssProp, binding] of Object.entries(props || {})) {
        if (binding && binding.figma) resolved[normalizeCssProp(cssProp)] = binding.figma;
      }
      expandRadiusShorthand(resolved);
      if (Object.keys(resolved).length) paths[path] = resolved;
    }
    if (Object.keys(paths).length) out[state] = paths;
  }
  return out;
}

/** { cssProp: tokenBinding } -> { cssProp: figmaVariableName }, dropping anything with no
 * resolved Figma variable (mirrors convertAnatomyNode's `if (binding && binding.figma)`).
 * Also safe to call on a `variantBinding` object that carries a `state` sub-map — that
 * key's value has no `.figma` of its own so it is silently skipped, not misread. */
export function figmaMapOf(bindingMap) {
  const out = {};
  for (const [cssProp, tb] of Object.entries(bindingMap || {})) if (tb && tb.figma) out[normalizeCssProp(cssProp)] = tb.figma;
  return expandRadiusShorthand(out);
}

/**
 * T18: resolve ONE contract's `conditionalBindings` (see contract.schema.json) into
 * lookup functions keyed the way the OPS variant/state axes actually spell things
 * (Figma Title Case option / state name), rather than forcing every caller to re-pair
 * casing. `null` values from either lookup mean "no SCSS-derived fact for this
 * condition" — the caller falls back to the anatomy-derived root tokens, never fabricates.
 */
export function resolveConditionalBindings(contract) {
  const cb = contract.conditionalBindings || null;
  const variantEntries = Object.entries(cb?.variant || {});
  const stateEntries = Object.entries(cb?.state || {});

  return {
    /** Figma variant option name (e.g. "Secondary") -> that variant's own binding object
     * (may carry a `state` sub-map for compound variant+state overrides), or null. */
    variantBindingFor(optionName) {
      if (!optionName) return null;
      const key = normKey(optionName);
      return variantEntries.find(([name]) => normKey(name) === key)?.[1] ?? null;
    },
    /** Figma state name (e.g. "Hover") -> the GENERIC (variant-agnostic) binding for
     * that state, or null. */
    genericStateBindingFor(stateName) {
      if (!stateName) return null;
      const key = normKey(stateName);
      return stateEntries.find(([name]) => normKey(name) === key)?.[1] ?? null;
    },
  };
}

/**
 * The prop that becomes the set's enum VARIANT axis. GENERALIZED beyond the
 * al-button pilot's hard-coded `p.name === 'variant'`: the contract already
 * carries the generic fact — `bindings.figma.kind: 'VARIANT'` plus the Figma
 * `property` name and Title Case `options` list (al-range's `behavior` ->
 * "Behavior", al-input's `label` -> "Label"). Selection:
 *   1. config.enumProp, when a component's figma.gen.json names one
 *      explicitly (only needed if a contract ever declares more than one
 *      VARIANT-kind prop and the default pick is wrong);
 *   2. a prop literally named `variant` with VARIANT-kind figma bindings
 *      (the library's dominant convention — 13 of 17 curated contracts);
 *   3. the sole VARIANT-kind prop the contract declares;
 *   4. none -> no enum axis (State-only set, e.g. al-toggle).
 */
export function resolveEnumProp(contract, config) {
  const props = contract.props || [];
  const isVariantKind = (p) => p.bindings?.figma?.kind === 'VARIANT' && Array.isArray(p.bindings.figma.options);
  if (config.enumProp) return props.find((p) => p.name === config.enumProp && isVariantKind(p)) || null;
  const named = props.find((p) => p.name === 'variant' && isVariantKind(p));
  if (named) return named;
  const candidates = props.filter(isVariantKind);
  return candidates.length === 1 ? candidates[0] : null;
}

/** Generic Figma property name for a boolean code prop with no
 * `bindings.figma.property` curation: fullWidth -> "Is Full Width". */
function defaultBooleanPropertyName(propName) {
  const spaced = String(propName)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return /^Is\b/.test(spaced) ? spaced : `Is ${spaced}`;
}

/**
 * contract JSON -> deterministic intermediate ops artifact.
 *
 * `config` is the RESOLVED per-component config (component-config.mjs) — the
 * generation judgment calls that used to be module-level constants in the
 * al-button pilot. Defaults are applied here too so tests can call with just
 * a contract.
 */
export function buildOps(contract, {
  projectId = 'altitude', pageName = 'Contract Pilot',
  // T31: `--sheet`'s own use of this SAME derivation — every non-omitted
  // boolean (slot or fullWidth) is forced into axis mode regardless of the
  // contract's own `figma.axis`/`figmaAxis` curation, so the documentation
  // sheet always fans out EVERY property combination, independent of what
  // the live (property-mode-by-default) set itself curates. This is the
  // "repurpose, don't duplicate" seam for the T23 fan-out machinery below —
  // NO CALLER SETS THIS ANY MORE. buildSheetPlan() was its only user and the
  // prop sheet was retired 2026-08-29, so every run now takes the `false`
  // branch. Kept (rather than ripped out of the axis logic) because it still
  // documents WHY the two branches differ; delete it the next time this
  // derivation is reworked.
  // buildSheetPlan() called buildOps(contract, { forceAllBooleanAxes: true })
  // to get the full cartesian `variants` list, then re-groups it for
  // rendering rather than re-deriving the cartesian product itself.
  forceAllBooleanAxes = false,
  config = DEFAULT_COMPONENT_CONFIG,
  // Spec 2026-08-26-contract-coverage…: component tag -> that component's
  // Figma set NAME (from each sibling contract's bindings.figma.
  // componentSetName, real-set name when mapped; the caller builds this map
  // from the tracked contracts dir so this function stays pure). Used to
  // resolve nested-component instances BY NAME at generation time — never a
  // node id.
  nestedSetNames = {},
} = {}) {
  const tag = contract.id;

  // Enum axis: the contract's OWN Figma-side option list already IS "the
  // enum plus its stated default" — e.g. al-button's `variant` prop lists
  // Bare/Danger/Secondary/Tertiary (the code enum) PLUS "Primary" (the
  // code-default rendering when no `variant` attribute is set at all; the
  // library calls that variant "Primary", never "default" — SKILL.md §3).
  // Reusing it verbatim avoids re-guessing a pairing the contract README
  // (Deviations) explicitly says is fragile to invent. The axis NAME comes
  // from the prop's own `bindings.figma.property` (usually "Variant"; al-
  // range's "Behavior", al-input's "Label"), see resolveEnumProp above.
  const variantProp = resolveEnumProp(contract, config);
  const variantValues = variantProp && variantProp.bindings && variantProp.bindings.figma && Array.isArray(variantProp.bindings.figma.options)
    ? [...variantProp.bindings.figma.options].sort()
    : [];
  const variantAxisName = variantProp?.bindings?.figma?.property || 'Variant';
  /**
   * The axis default is the CODE default, when the contract records one that
   * names an actual option.
   *
   * `variantValues` is sorted alphabetically, so taking `[0]` made the default
   * whichever option happened to sort first — right by luck for most sets
   * (Default/Bar/Off/No all sort first), and wrong for any set whose real
   * default does not. al-input's v2 `labelPosition` is the case that exposed
   * it: options sort to ["Inset","Top"] while the code default is `top`, so
   * every instance placed in Figma would have defaulted to the inset variant.
   *
   * `'Primary'` stays as the fallback ahead of alphabetical for al-button,
   * whose contract records no default for `variant` — it is a narrower special
   * case than it looks, and this generic rule now covers the components that
   * DO declare one. Audited across every enum axis in the library: al-input is
   * the only set this changes.
   *
   * The contract stores the default as the source literal (`"'top'"`), hence
   * the quote strip; matching is the same normalisation the rest of this file
   * uses, so `top` finds `Top`.
   */
  const codeDefault = String(variantProp?.default ?? '').replace(/^['"]|['"]$/g, '').trim();
  const defaultFromCode = codeDefault
    ? variantValues.find((v) => normKey(v) === normKey(codeDefault))
    : undefined;
  // No code default: the attribute is unset, which is the option the
  // measurement matrix spells 'default' (plan.mjs enumAxis renders the
  // 'default' value by omitting the attribute). al-toast (2026-11-30,
  // regen-al-toast): alphabetical-first made Danger the set default although
  // an unset toast draws no status icon at all.
  // The same unset case may be RENAMED by curation: a caseAxes entry for the
  // enum dimension whose valueMap spells the measured 'default' (al-alert:
  // default -> Info, the option the code calls what an omitted variant
  // renders). That named option is the default (2026-11-30, regen-al-alert:
  // the set defaulted to Danger, alphabetical-first, since the variantDefault
  // fallback above stopped seeing a 'Default' option).
  const unsetCaseEntry = !codeDefault && variantProp
    ? (config.caseAxes || []).find((e) => e && e.valueMap && (e.prop === variantProp.name || normKey(e.dimension || '') === normKey(variantAxisName)))
    : null;
  const defaultFromUnsetCase = unsetCaseEntry && variantValues.includes(unsetCaseEntry.valueMap.default)
    ? unsetCaseEntry.valueMap.default
    : undefined;
  const variantDefault = defaultFromCode
    || (variantValues.includes('Primary') ? 'Primary' : null)
    || defaultFromUnsetCase
    || (!codeDefault && variantValues.includes('Default') ? 'Default' : variantValues[0]);
  const variantAxis = variantValues.length
    ? {
        name: variantAxisName,
        // G5: default-first, then the remaining options alphabetically.
        values: defaultFirst(variantValues, variantDefault),
        default: variantDefault,
      }
    : null;

  // State axis: Default always, plus whichever of the contract's declared
  // `states` this component has (contract.states is lowercase; canvas/Figma
  // spells them Title Case) — AND (spec 2026-08-26-contract-coverage…, the
  // Badge walkthrough finding) only states some FACT actually distinguishes:
  // a generic conditionalBindings.state delta, a compound variant+state
  // delta, or a measured anatomy stateOverride. `contract.states` records
  // which states the measurement pass CAPTURED; a captured state whose
  // tokens are identical to Default (al-badge: no state styling exists at
  // all) would fan out as byte-identical duplicate variant rows — the real
  // Badge set rightly has no State axis, and neither should a generated one.
  // When only Default survives, the State axis is dropped entirely (no
  // "State=Default" prefix, no one-option State property on the set).
  const declaredStates = new Set((contract.states || []).map((s) => String(s).toLowerCase()));
  const statesWithFacts = new Set();
  for (const key of Object.keys(contract.conditionalBindings?.state || {})) statesWithFacts.add(normKey(key));
  for (const vb of Object.values(contract.conditionalBindings?.variant || {})) {
    for (const key of Object.keys(vb?.state || {})) statesWithFacts.add(normKey(key));
  }
  for (const key of Object.keys(contract.anatomy?.stateOverrides || {})) statesWithFacts.add(normKey(key));
  const droppedStates = STATE_ORDER.filter((s) => s !== 'Default' && declaredStates.has(s.toLowerCase()) && !statesWithFacts.has(normKey(s)));
  const stateValues = STATE_ORDER.filter((s) => s === 'Default' || (declaredStates.has(s.toLowerCase()) && statesWithFacts.has(normKey(s))));
  const stateAxis = stateValues.length > 1 ? { name: 'State', values: stateValues, default: 'Default' } : null;

  // T23: boolean-turned-axis curation. `bindings.figma.axis: true` on the
  // full-width prop, `figmaAxis: true` on a `before`/`after` slot — a slot
  // or layout boolean marked this way FANS OUT as its own True/False VARIANT
  // axis (a real distinct component per combination) instead of staying a
  // single shared BOOLEAN component property (T12/T18/T19 behavior, still
  // the default for anything NOT curated — generalized rule, see
  // .altitude/contracts/README.md § Fan-out convention). Collected into one
  // list so axis-ordering, componentProperties, and the per-variant builder
  // below all read from the same classification rather than re-deriving it
  // three times.
  const slotByName = new Map((contract.slots || []).map((s) => [s.name, s]));
  const slotNames = new Set(slotByName.keys());
  const fullWidthProp = (contract.props || []).find((p) => p.name === config.fullWidthProp);

  // T27: `bindings.figma.omit: true` (props) / `slots[].figmaOmit: true`
  // (slots) is a hand-curated OPT-OUT — reserving the right to keep a
  // code-only boolean out of the generated Figma set entirely (owner: "I
  // don't need that in figma", al-button's `fullWidth`). Takes precedence
  // over `isAxis` if a contract were ever curated with both (should not
  // happen in practice — nothing left to fan out once omitted).
  const layoutBooleans = [];
  if (fullWidthProp) {
    const isOmit = !!fullWidthProp.bindings?.figma?.omit;
    const isAxis = !isOmit && (forceAllBooleanAxes || !!fullWidthProp.bindings?.figma?.axis);
    layoutBooleans.push({
      kind: 'fullWidth',
      propertyName: fullWidthProp.bindings?.figma?.property || defaultBooleanPropertyName(fullWidthProp.name),
      options: fullWidthProp.bindings?.figma?.options?.length ? fullWidthProp.bindings.figma.options : ['False', 'True'],
      isAxis,
      isOmit,
    });
  }
  for (const side of ['before', 'after']) {
    if (!slotNames.has(side)) continue;
    const slot = slotByName.get(side);
    const layerName = side === 'before' ? 'Icon Before' : 'Icon After';
    const isOmit = !!slot.figmaOmit;
    layoutBooleans.push({
      kind: 'slot',
      side,
      propertyName: side === 'before' ? 'Slot Before' : 'Slot After',
      options: ['False', 'True'],
      isAxis: !isOmit && (forceAllBooleanAxes || !!slot.figmaAxis),
      isOmit,
      layerName,
      iconName: slot.figmaPlaceholder || null,
    });
  }

  // ── Case axes (spec 2026-08-26-contract-coverage…, Breadcrumbs Item
  // walkthrough): the measurement pass renders a component across a case
  // MATRIX ("Current=Yes,Separator=no"), and anatomy.cases now carries every
  // case's FULL tree. A case DIMENSION becomes a real variant axis when it
  // maps to a boolean code prop — automatically when the names pair
  // (Current ↔ isCurrent, Separator ↔ hasSeparator; the is/has prefix is
  // stripped before comparing), or by hand in the component's figma.gen.json
  // `caseAxes: [{ dimension, prop, property?, valueMap? }]` for a pairing
  // the names don't reveal (Badge's Shape ↔ isDot -> a "Type" axis with
  // valueMap { label: "Default", dot: "Dot" }). Each fanned combination
  // builds from its OWN case tree — structure included (a separator child
  // that only exists when Separator=yes), which token deltas alone could
  // never express. A dimension matching the enum axis, mapping to no prop,
  // or mapping to an omitted prop stays un-fanned at its base-case value.
  // Dimension keys are TRIMMED. The harness joins state cases as
  // `${base}, State=Disabled` (plan.mjs), so the split yields a key with a
  // LEADING SPACE — ' State' — which matched no prop and no curation, and was
  // recorded as an accepted quirk (altitude-figma-generate trap 15). That is
  // what kept Checkbox Group's and Radio Group's Error/Disabled rows out of
  // their generated sets even though both are measurably distinct (Error adds
  // an error-note subtree; Disabled adds theme/opacity/disabled to 11 nodes)
  // and both are drawn in the design library's own reference frames.
  const parseCase = (s) => Object.fromEntries(
    String(s || '').split(',').filter(Boolean).map((kv) => {
      const eq = kv.indexOf('=');
      return eq === -1 ? [kv.trim(), ''] : [kv.slice(0, eq).trim(), kv.slice(eq + 1).trim()];
    }),
  );
  const dimKeyOf = (dims) => Object.entries(dims).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(',');
  // `implicitDefault` on a curated case axis: a dimension the harness only
  // spells out when it is NON-default. State is the standing example — the
  // base case is `Legend=shown` and the state cases are
  // `Legend=shown, State=Error`, so "no State key" IS State=Default. Without
  // this the base rows key differently from the state rows and the dimension
  // can never be fanned into a complete axis.
  const implicitDefaults = new Map(
    (config.caseAxes || []).filter((e) => e.implicitDefault).map((e) => [e.dimension, e.implicitDefault]),
  );
  const anatomyCases = (contract.anatomy?.cases || []).map((c, i) => {
    const dims = parseCase(c.case);
    for (const [dim, dflt] of implicitDefaults) if (!(dim in dims)) dims[dim] = dflt;
    return { ...c, dims, index: i };
  });
  const caseIndexByKey = new Map(anatomyCases.map((c) => [dimKeyOf(c.dims), c.index]));
  const baseDims = parseCase(contract.anatomyCase);
  for (const [dim, dflt] of implicitDefaults) if (!(dim in baseDims)) baseDims[dim] = dflt;
  const titleize = (v) => (v ? String(v)[0].toUpperCase() + String(v).slice(1) : v);
  const strippedPropKey = (name) => normKey(String(name).replace(/^(is|has)(?=[A-Z])/, ''));
  // Viewport-backed dimensions (.altitude/FIGMA-CLEANLINESS.md rules 9-10: an
  // organism is drawn at 1440 / 768 / 350 with a variant per breakpoint).
  // plan.mjs can pin the browser VIEWPORT a case is measured in, so its @media
  // rules resolve as on a real page of that width; measure-components.mjs
  // stamps that viewport on the row and the contract keeps it per case
  // (anatomy.cases[].viewport). A dimension whose EVERY case carries one, with
  // one distinct viewport per value, is WHERE the component renders, not
  // something it is told: no code prop backs it, and none ever should. It fans
  // out as the library's Breakpoint VARIANT axis, widest first, each value
  // built from the tree measured in its own viewport. Positive by
  // construction: no measured viewport fact, no axis. Returns Map(raw value ->
  // viewport px), or null when the dimension is not viewport-backed.
  const viewportsOf = (dim) => {
    const byValue = new Map();
    for (const c of anatomyCases) {
      const vp = Number(c.viewport);
      if (!(vp >= 1) || !(dim in c.dims)) return null;
      if (byValue.has(c.dims[dim]) && byValue.get(c.dims[dim]) !== vp) return null; // one value measured at two widths: not a breakpoint
      byValue.set(c.dims[dim], vp);
    }
    return new Set(byValue.values()).size === byValue.size ? byValue : null; // two values at one width: not a breakpoint either
  };
  const caseAxisDefs = [];
  const caseValueOmissions = []; // joined into degradations once that list exists
  // What backs each fanned case axis (its props, or its slot): read by the
  // coverage misses below, kept out of the ops axes so their bytes stay put.
  const caseAxisBacking = [];
  if (anatomyCases.length > 1) {
    const dimValues = new Map();
    for (const c of anatomyCases) for (const [k, v] of Object.entries(c.dims)) {
      if (!dimValues.has(k)) dimValues.set(k, new Set());
      dimValues.get(k).add(v);
    }
    const curated = new Map((config.caseAxes || []).map((e) => [e.dimension, e]));
    for (const [dim, measuredValues] of [...dimValues.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      // `omitValues` on a curated case axis (2026-11-30, al-select): a measured
      // value whose case renders byte-identical to the default case earns no
      // variant ("only styled states earn a variant", the State-axis rule
      // above). Select's Readonly shot equals its Default shot pixel for pixel,
      // so `omitValues: ["Readonly"]` drops it here, by name, instead of
      // fanning out a duplicate row. Positive and named: only the listed raw
      // values are dropped, and the ops degradations record each one.
      const omitList = (config.caseAxes || []).find((e) => e.dimension === dim)?.omitValues;
      const values = Array.isArray(omitList) && omitList.length
        ? new Set([...measuredValues].filter((v) => !omitList.includes(v)))
        : measuredValues;
      if (Array.isArray(omitList)) for (const v of omitList) if (measuredValues.has(v)) caseValueOmissions.push(`case-value-omitted:${dim}=${v} — curated omitValues (figma.gen.json caseAxes); its measured case is not drawn as a variant.`);
      if (values.size < 2) continue;
      if (variantProp && (normKey(dim) === normKey(variantProp.name) || normKey(dim) === normKey(variantProp.bindings?.figma?.property || ''))) continue; // the enum axis owns this dimension (conditionalBindings), never a case axis
      const cur = curated.get(dim);
      // A dimension may be backed by ONE prop (the common case, auto-matched
      // or curated via `prop`) or by SEVERAL (`props: [...]`). State is the
      // compound case: its values are driven by isError and isDisabled, so no
      // single prop names it, and the old single-prop lookup dropped the whole
      // dimension. Every named prop must exist on the contract — a dimension
      // is still never fabricated, it just no longer has to be spelled by one
      // prop to count as backed.
      const curProps = cur && Array.isArray(cur.props) ? cur.props : null;
      const viewportOf = viewportsOf(dim);
      let backing;
      if (viewportOf) {
        backing = []; // the measured viewport IS the backing fact (see viewportsOf)
      } else if (cur && typeof cur.slot === 'string') {
        // `slot: ""` names the DEFAULT slot (its contract name is ''): a truthiness
        // test dropped that dimension silently, so a default-slot optional content
        // dimension (al-logo's tagline) could never be curated.
        const slot = (contract.slots || []).find(s => s.name === cur.slot);
        if (!slot || slot.figmaOmit) continue;
        backing = [];
      } else if (curProps) {
        backing = curProps.map((n) => (contract.props || []).find((p) => p.name === n)).filter(Boolean);
        if (backing.length !== curProps.length) continue; // a named prop does not exist — curation is stale
      } else {
        const prop = cur
          ? (contract.props || []).find((p) => p.name === cur.prop)
          : (contract.props || []).find((p) => strippedPropKey(p.name) === normKey(dim));
        if (!prop) continue; // no code prop backs this dimension — stays at its base value, never fabricated
        backing = [prop];
      }
      if (backing.length && backing.every((p) => p.bindings?.figma?.omit)) continue; // T27 opt-out applies to case axes too
      const valueMap = cur?.valueMap || {};
      // The harness spells an unset prop 'default'. When the code names what
      // unset renders (size = 'md'), the option takes that name, so the set
      // offers the same values the code does. An enum with no code default
      // keeps "Default" unless a valueMap names it.
      const sole = backing.length === 1 && backing[0].type === 'enum' ? backing[0] : null;
      const unset = String(sole?.default ?? '').replace(/^['"]|['"]$/g, '').trim();
      const namedUnset = unset && !values.has(unset) ? titleize(unset) : null;
      const optionOf = (raw) => valueMap[raw] || (raw === 'default' && namedUnset) || titleize(raw);
      const optionToRaw = {};
      for (const raw of values) optionToRaw[optionOf(raw)] = raw;
      const options = viewportOf
        ? Object.keys(optionToRaw).sort((a, b) => (viewportOf.get(optionToRaw[b]) - viewportOf.get(optionToRaw[a])) || a.localeCompare(b))
        : Object.keys(optionToRaw).sort();
      const caseDefault = optionOf(baseDims[dim] ?? [...values][0]);
      caseAxisBacking.push({ props: backing.map((p) => p.name), slot: cur && typeof cur.slot === 'string' ? cur.slot : null });
      caseAxisDefs.push({
        name: cur?.property || (viewportOf ? 'Breakpoint' : titleize(dim)),
        // G5: default-first, then the declared (alphabetical / widest-first) order.
        values: defaultFirst(options, caseDefault),
        default: caseDefault,
        kind: 'case',
        dimension: dim,
        optionToRaw,
        // G6: the raw value the harness leaves UNSPELLED in a case string (no
        // "State=" key IS State=Default). measured-boxes.mjs drops the dimension
        // from its join key for that value, exactly as the measured row omits
        // it — without this the State=Default rows of search, both pickers,
        // checkbox-group and radio-group could never join their measured box.
        ...(cur?.implicitDefault !== undefined ? { implicitDefault: cur.implicitDefault } : {}),
        // Option -> the viewport (px) its tree was measured in. Only on a
        // viewport-backed axis, so every other axis serializes as before.
        ...(viewportOf ? { viewports: Object.fromEntries(options.map((o) => [o, viewportOf.get(optionToRaw[o])])) } : {}),
      });
    }
  }

  // Enum-dimension tree selection (spec 2026-08-26, molecules batch): when
  // the measured case matrix ALSO varies the enum axis (Banner's Variant,
  // Menu's Variant, Range's Behavior), each enum row can build from its OWN
  // measured tree — real per-variant structure (a success banner's icon, a
  // range's second handle), not just token deltas. Gated to WALK-built
  // components (composite anatomy or case axes) so the non-walk pilot recipe
  // (Button) keeps its approved behavior byte-for-byte.
  const anyNestedAnno = (function anyAnno(n) {
    if (!n) return false;
    if (n.component) return true;
    return (n.children || []).some(anyAnno);
  });
  const isWalkComponent = (contract.anatomy && (anyNestedAnno(contract.anatomy.root) || (contract.anatomy.cases || []).some((c) => anyNestedAnno(c.root)))) || false;
  let enumDimName = null;
  if (variantAxis && anatomyCases.length > 1 && (caseAxisDefs.length || isWalkComponent)) {
    const dimNames = new Set();
    for (const c of anatomyCases) for (const k of Object.keys(c.dims)) dimNames.add(k);
    for (const dim of dimNames) {
      if (normKey(dim) === normKey(variantProp.name) || normKey(dim) === normKey(variantAxis.name)) { enumDimName = dim; break; }
    }
  }

  // Axis order: State, the enum axis, then curated boolean axes in the
  // library's documented convention order (BOOLEAN_AXIS_CANONICAL_ORDER),
  // any future curated name not in that list — case axes included — appended
  // alphabetically after; see the constant's own comment in conventions.mjs.
  const booleanAxisDefs = [...layoutBooleans
    .filter((b) => b.isAxis && !b.isOmit)
    .map((b) => ({ name: b.propertyName, values: [...b.options], default: b.options.includes('False') ? 'False' : b.options[0], kind: b.kind, side: b.side, layerName: b.layerName })), ...caseAxisDefs]
    .sort((a, b) => {
      const ai = BOOLEAN_AXIS_CANONICAL_ORDER.indexOf(a.name);
      const bi = BOOLEAN_AXIS_CANONICAL_ORDER.indexOf(b.name);
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return a.name.localeCompare(b.name);
    });

  const axes = [stateAxis, variantAxis, ...booleanAxisDefs].filter(Boolean);

  // Component properties: only for props/slots the contract actually
  // declares — never fabricated, and never for a boolean that became an axis
  // above (axis membership and property membership are mutually exclusive
  // for the SAME boolean). Icon Before/After (INSTANCE_SWAP) is a component
  // property EITHER WAY — the real set keeps it as one even when Slot
  // Before/After becomes an axis (T23 task) — `default` is the icon's NAME,
  // never a node id (icon libraries re-mint ids on republish); the actual
  // glyph is resolved BY NAME inside the plugin code at generation time
  // (build-set-code.mjs's findPhosphorComponentByName, T28 — the Phosphor
  // library, never the old "🛠 Icons" flat-component page), keeping this
  // pure function's determinism intact (--check-determinism never touches
  // Figma). As of T29, that resolved glyph is never instantiated at the top
  // level on its own — it is swapped INTO the nested slot of an instance of
  // the owner's DS "Icon" wrapper component (also resolved by name,
  // findIconWrapperComponent), so this property's own `mainComponent`
  // default is the WRAPPER, not the glyph (see build-set-code.mjs).
  // `layerName` is the instance layer this property's `mainComponent`
  // reference targets (plus, in property mode only, the paired boolean's own
  // `visible` reference — see T19).
  // Text default: the component's own MEASURED copy when the anatomy carries
  // it ('Checkbox label', 'Button'), the display name otherwise — so the set
  // and its sheet instances read like the app, not like a name placeholder.
  // The Text property itself is decided below, once the build path is known
  // (G7: a walk-built set gets one only when it draws own text to wire it to).
  const componentProperties = [];
  for (const b of layoutBooleans) {
    if (b.isOmit) continue; // T27: omitted -> nothing at all, no axis, no property, no instance
    if (!b.isAxis) componentProperties.push({ name: b.propertyName, type: 'BOOLEAN', default: false, ...(b.layerName ? { layerName: b.layerName } : {}) });
    if (b.kind === 'slot' && b.iconName) {
      componentProperties.push({ name: b.layerName, type: 'INSTANCE_SWAP', default: b.iconName, layerName: b.layerName });
    }
  }

  const root = contract.anatomy ? convertAnatomyNode(contract.anatomy.root) : null;
  const stateOverrides = convertStateOverrides(contract.anatomy && contract.anatomy.stateOverrides);

  // T18: per-(State, Variant) resolved tokens — base bindings (measured anatomy root,
  // ONE case) overridden by conditionalBindings.variant[<variant>] (SCSS, every variant),
  // in turn overridden for non-Default rows by a compound variant+state override when the
  // SCSS nests one directly under that variant, else the generic conditionalBindings.state
  // delta. This is the fix for the T12 pilot bug: anatomy alone gave every Variant column
  // the SAME background/color (it only ever measured one case); conditionalBindings is
  // keyed by variant precisely because anatomy cannot be.
  const { variantBindingFor, genericStateBindingFor } = resolveConditionalBindings(contract);
  const rootFigmaTokens = root ? root.tokens : {};

  // Converted ONCE, indexed the same as anatomyCases — each fanned variant
  // resolves its own tree (and base tokens) from here via rootIndex.
  const caseRoots = (caseAxisDefs.length || enumDimName) ? anatomyCases.map((c) => ({ case: c.case, root: convertAnatomyNode(c.root), ...(c.stateOverrides ? { stateOverrides: convertStateOverrides(c.stateOverrides) } : {}) })) : [];


  /** T23: cartesian product of a list of {values:[...]} — used to fan out
   * every curated boolean axis alongside State x Variant. Order preserved:
   * first axis varies slowest (outermost loop), matching the naming
   * convention's own left-to-right axis order. */
  function cartesian(list) {
    return list.reduce((acc, axis) => acc.flatMap((combo) => axis.values.map((v) => [...combo, [axis.name, v]])), [[]]);
  }
  const axisCombos = booleanAxisDefs.length ? cartesian(booleanAxisDefs) : [[]];

  // Cross-product, State x Variant x every curated boolean axis (or just
  // State when the component has neither) — sorted by name for a stable,
  // readable ops file. `axisValues` carries ONLY the curated boolean axes
  // (State/Variant already have their own top-level fields, unchanged).
  const variants = [];
  for (const state of stateAxis ? stateAxis.values : ['Default']) {
    for (const variant of variantAxis ? variantAxis.values : [null]) {
      const variantBinding = variant ? variantBindingFor(variant) : null;
      const variantLayer = variantBinding ? figmaMapOf(variantBinding) : {};
      let stateLayer = {};
      if (state !== 'Default') {
        const compound = variantBinding?.state
          ? Object.entries(variantBinding.state).find(([name]) => normKey(name) === normKey(state))?.[1]
          : null;
        stateLayer = figmaMapOf(compound ?? genericStateBindingFor(state));
      }
      for (const combo of axisCombos) {
        const axisValues = Object.fromEntries(combo);
        // Case axes: this combination's TRUE anatomy tree — the case whose
        // fanned dimensions carry the combo's values and whose remaining
        // dimensions sit at the base case's values. A combination the
        // measurement matrix never produced falls back to the base tree
        // (reported once, below).
        let rootIndex;
        let caseTokens = rootFigmaTokens;
        if (caseAxisDefs.length || (enumDimName && variant)) {
          const want = { ...baseDims };
          for (const ax of caseAxisDefs) want[ax.dimension] = ax.optionToRaw[axisValues[ax.name]];
          if (enumDimName && variant) {
            const raw = [...(anatomyCases.flatMap((c) => (c.dims[enumDimName] !== undefined ? [c.dims[enumDimName]] : [])))]
              .find((v) => normKey(v) === normKey(variant));
            if (raw !== undefined) want[enumDimName] = raw;
          }
          rootIndex = caseIndexByKey.get(dimKeyOf(want));
          if (rootIndex === undefined) rootIndex = -1;
          if (rootIndex >= 0) caseTokens = caseRoots[rootIndex].root?.tokens ?? rootFigmaTokens;
        }
        // combineAsVariants derives the set's variant PROPERTIES from these
        // names — a dropped State axis means no "State=" segment, so the set
        // gets no State property at all. A component with NO surviving axis
        // still needs one name segment for its single variant; "State=
        // Default" matches how the file's own single-variant sets are shaped
        // (the real Breadcrumbs set: one variant, a one-option State axis).
        const nameParts = stateAxis ? [`State=${state}`] : [];
        if (variant) nameParts.push(`${variantAxis.name}=${variant}`);
        for (const axisDef of booleanAxisDefs) nameParts.push(`${axisDef.name}=${axisValues[axisDef.name]}`);
        if (!nameParts.length) nameParts.push('State=Default');
        variants.push({
          name: nameParts.join(', '),
          state,
          variant,
          axisValues,
          ...((caseAxisDefs.length || enumDimName) ? { rootIndex } : {}),
          tokens: { ...caseTokens, ...variantLayer, ...stateLayer },
        });
      }
    }
  }
  variants.sort((a, b) => a.name.localeCompare(b.name));

  /**
   * THE TEXT PROPERTY (G7, 2026-11-29) — never one wired to nothing.
   *
   * It used to be emitted unconditionally with firstAnatomyText(), which
   * descends INTO nested components. The builder wires the property only to a
   * variant's OWN text nodes (findOwnNode never enters an instance), so every
   * composite whose copy lives in nested instances (accordion, stepper, list,
   * search, both pickers) shipped a 'Text' property that controlled nothing,
   * and components with no text at all (spinner, skeleton) shipped one too.
   * An orphan property is worse than none: designers and AI readers both take
   * it at its word.
   *
   *  - a WALK-built set gets a Text property only when it draws own text: the
   *    first own text leaf of the trees its variants are built from, base case
   *    first (al-logo's tagline exists only in its Tagline=Yes variants);
   *  - a page section (measured-page) never gets one — the page lane names
   *    every text 'Literal:', so nothing would ever be wired;
   *  - the icon–label–icon recipe always draws its label FROM the property, so
   *    it keeps the old rule (measured copy, else the display name).
   */
  const literalClasses = new Set(Object.keys(config.textContent || {}));
  const walkBuild = usesAnatomyWalk({ root, caseRoots, axes, literalClasses });
  let textDefault = null;
  let textDefaultMeasured = false;
  if (contract.anatomySource === 'measured-page') {
    textDefault = null;
  } else if (walkBuild) {
    // Only trees some variant is actually BUILT from: a measured case no axis
    // fans out (al-menu-item's Role=header, whose own __link text exists in no
    // variant) has no node for the property to be wired to.
    // The DEFAULT variant's tree is searched first, so the property carries the
    // code-default copy (al-command-palette: 'File', not the empty state's
    // message), then the base tree, then every other built case in order.
    const builtFromBase = variants.some((v) => typeof v.rootIndex !== 'number' || v.rootIndex < 0);
    const builtCases = [...new Set(variants.map((v) => v.rootIndex).filter((i) => typeof i === 'number' && i >= 0))].sort((a, b) => a - b);
    const defaultVariant = variants.find((v) => v.state === 'Default'
      && (!variantAxis || v.variant === variantAxis.default)
      && booleanAxisDefs.every((a) => v.axisValues[a.name] === a.default));
    const defaultIdx = defaultVariant && typeof defaultVariant.rootIndex === 'number' && defaultVariant.rootIndex >= 0 ? defaultVariant.rootIndex : null;
    const candidates = [
      ...(defaultIdx !== null ? [caseRoots[defaultIdx]?.root] : []),
      ...(builtFromBase ? [root] : []),
      ...builtCases.filter((i) => i !== defaultIdx).map((i) => caseRoots[i]?.root),
    ];
    for (const r of candidates) {
      const own = ownTextLeaves(r, literalClasses);
      if (own.length) { textDefault = own[0]; textDefaultMeasured = true; break; }
    }
    // ONE TEXT PROPERTY PER TEXT SLOT (2026-11-30, accordion-panel verify):
    // when the drawn own text comes from two or more slots, a single 'Text'
    // reached only the first and left the rest static copy (the panel body).
    // Each slot gets its own property, named from the slot ('header' ->
    // 'Header'; the default slot -> 'Body', the name build-code-connect.mjs
    // already maps to the default slot), default = its first drawn copy,
    // default tree first. The builder wires each by matching that copy.
    const slotFirst = new Map();
    for (const r of candidates) {
      for (const leaf of ownTextLeafNodes(r, literalClasses)) {
        const sl = leaf.renders?.slot;
        if (typeof sl === 'string' && !slotFirst.has(sl)) slotFirst.set(sl, leaf.text);
      }
    }
    if (slotFirst.size > 1) {
      const titleCase = (x) => String(x).split(/[-_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
      for (const [sl, text] of [...slotFirst].reverse()) {
        const name = sl === '' ? 'Body' : titleCase(sl);
        componentProperties.unshift({ name, type: 'TEXT', default: text, slot: sl });
      }
      textDefault = null;
    }
  } else {
    const measured = firstAnatomyText(contract.anatomy?.root);
    textDefault = measured || contract.name || tag;
    textDefaultMeasured = !!measured;
  }
  if (textDefault) componentProperties.unshift({ name: 'Text', type: 'TEXT', default: textDefault });

  // Spec 2026-08-26-contract-coverage…: the nesting facts the builder acts
  // on. `nestedSets` lists every component annotated in this anatomy with
  // the Figma set NAME to resolve it by (real-set name from the sibling
  // contract when mapped, the tag's own Title Case name otherwise — the same
  // name a generated set would carry).
  const titleCaseTag = (t) => t.replace(/^al-/, '').split('-').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
  const nestedTags = [...new Set([
    ...(root ? collectNestedComponentTags(root) : []),
    ...caseRoots.flatMap((c) => (c.root ? collectNestedComponentTags(c.root) : [])),
  ])].sort();
  const nestedSets = nestedTags.map((t) => ({ tag: t, setName: nestedSetNames[t] || titleCaseTag(t) }));

  const degradations = [];
  degradations.push(...caseValueOmissions);
  if (!root) degradations.push('anatomy unavailable on this contract — no structural/token facts to build from.');
  // A case axis named State that already carries the option (al-date-picker's
  // Default/Disabled/Error compound) supplies that state from its own measured
  // case, so the line would contradict the built axis (verify 2026-11-30).
  const caseStateValues = new Set(axes.filter((a) => a.kind === 'case' && a.name === 'State').flatMap((a) => a.values));
  const reportedDropped = droppedStates.filter((s) => !caseStateValues.has(s));
  if (reportedDropped.length) {
    const droppedStates = reportedDropped;
    degradations.push(
      `declared state${droppedStates.length > 1 ? 's' : ''} ${droppedStates.join(', ')} carr${droppedStates.length > 1 ? 'y' : 'ies'} ` +
      'no distinguishing fact (no conditionalBindings.state delta, no compound variant+state delta, no measured ' +
      'stateOverride) — omitted from the State axis rather than fanning out byte-identical duplicate rows. ' +
      'The measurement pass captures every state regardless of whether the component styles it; only styled ' +
      'states earn a variant.',
    );
  }
  if (!root && contract.composition?.renders?.length) {
    degradations.push(
      `composition is known from source (${contract.composition.renders.map((r) => r.tag).join(', ')}) but anatomy is ` +
      'unavailable in this environment — nested-component instances cannot be PLACED without measured structure; ' +
      'run the measurement pass (measure-components.mjs) and contracts --refresh, then regenerate.',
    );
  }
  if (caseAxisDefs.length) {
    const unmatched = variants.some((v) => v.rootIndex === -1);
    degradations.push(
      `case axes ${caseAxisDefs.map((a) => `${a.name} (dimension "${a.dimension}" ↔ ${a.viewports ? `measured viewport ${Object.values(a.viewports).join('/')}px` : 'prop'}, options ${a.values.join('/')})`).join('; ')} ` +
      'fan out from anatomy.cases — every combination builds from its OWN measured case tree (structure included), ' +
      'with conditionalBindings variant/state deltas layered on top. Measured stateOverrides were diffed against the ' +
      'BASE case only and are applied to every combination as an approximation.' +
      (caseRoots.some((c) => c.stateOverrides) ? ' Exception: a case carrying its OWN measured state diff (anatomy.cases[].stateOverrides) uses that diff instead.' : '') +
      (unmatched ? ' At least one combination had NO matching measured case and fell back to the base tree.' : ''),
    );
  }
  if (nestedTags.length) {
    degradations.push(
      `nested components (${nestedTags.join(', ')}) render as INSTANCES of their own Figma sets, resolved BY NAME ` +
      '(outermost annotation wins; the annotated subtree is that component\'s internals and is never rebuilt). A tag ' +
      'whose set does not resolve (e.g. al-layout, an arrangement primitive with no set of its own, or an unmapped/' +
      'ungenerated component) falls back to a coarse auto-layout frame recursing its children — reported per miss, ' +
      'never silent. Nested instances render their OWN set\'s default variant; this component\'s State/Variant token ' +
      'deltas apply to the composed root only (per-state nested-instance switching is a refinement this ops schema ' +
      'does not yet carry).',
    );
  }
  if (variantAxis && !contract.conditionalBindings?.variant) {
    degradations.push(
      'per-Variant token deltas are not in the contract (anatomySource captured exactly one case, ' +
      `"${contract.anatomyCase}", and conditionalBindings has no variant section) — every Variant value ` +
      'renders with the SAME root/state tokens; only the State axis carries a measured delta.',
    );
  }
  // The Text-property note is conditional now (G7): it used to claim on EVERY
  // set that the default was a display-name placeholder, which was false for
  // every set built from measured copy and misled whoever read it.
  if (textDefault && !textDefaultMeasured) {
    degradations.push(
      'anatomy carries no measured text — the label recipe draws its label from the Text component property, whose ' +
      'default is therefore a placeholder (the contract\'s display name), not measured copy.',
    );
  } else if (!textDefault && !componentProperties.some((p) => p.type === 'TEXT') && contract.anatomySource !== 'measured-page' && root) {
    degradations.push(
      'no measured text outside nested instances — no Text component property is emitted: any copy belongs to the ' +
      'nested sets\' own Text properties, and an unwired property would control nothing.',
    );
  }
  // Paint facts a static component cannot carry whole: an ANIMATED svg shape
  // (its opacity is a moment of the animation, never recorded) is drawn at its
  // authored paint, and a gradient whose background-size makes it an animated
  // tile is drawn at background-position 0 0 (its first keyframe and the CSS
  // initial value). Both are listed so the static set is not read as the motion.
  const svgAnimations = new Set();
  const tiledGradients = new Set();
  const scanPaintFacts = (n) => {
    if (!n) return;
    for (const s of n.svg?.shapes || []) if (s.animation) svgAnimations.add(s.animation);
    for (const g of n.gradients || []) if (g.size) tiledGradients.add(g.size);
    if (n.component) return; // an instance boundary: that set draws its own paint
    for (const c of n.children || []) scanPaintFacts(c);
  };
  // Only the anatomy walk draws these facts; the label recipe never visits them.
  if (walkBuild) for (const r of [root, ...caseRoots.map((c) => c.root)]) scanPaintFacts(r);
  if (svgAnimations.size) {
    degradations.push(
      `inline SVG shapes animate (${[...svgAnimations].sort().join(', ')}) — the set draws every shape as a vector at its ` +
      'authored, token-bound paint; the motion (and the opacity it moves through) is not a static fact and is not drawn.',
    );
  }
  if (tiledGradients.size) {
    degradations.push(
      `a background gradient is sized ${[...tiledGradients].sort().join(', ')} (an animated tile) — it is drawn at ` +
      'background-position 0 0, the first keyframe and the CSS initial value, with every stop bound to its variable.',
    );
  }
  const slotSides = layoutBooleans.filter((b) => b.kind === 'slot' && !b.isOmit);
  const sidesWithPlaceholder = slotSides.filter((b) => b.iconName).map((b) => b.side);
  const sidesWithoutPlaceholder = slotSides.filter((b) => !b.iconName).map((b) => b.side);
  if (sidesWithoutPlaceholder.length) {
    const label = (s) => (s === 'before' ? 'Before' : 'After');
    degradations.push(
      `Slot ${sidesWithoutPlaceholder.map(label).join('/')} declared as a boolean only (presence, per SKILL.md's ` +
      `pairing convention) — the contract's slot entry has no \`figmaPlaceholder\`, so no Icon ` +
      `${sidesWithoutPlaceholder.map(label).join('/')} INSTANCE_SWAP property or icon instance is built.`,
    );
  }
  if (sidesWithPlaceholder.length) {
    degradations.push(
      `Icon ${sidesWithPlaceholder.map((s) => (s === 'before' ? 'Before' : 'After')).join('/')} is built as an ` +
      'INSTANCE of the owner\'s DS "Icon" wrapper component (resolved LIVE by name, findIconWrapperComponent, ' +
      'never a hard-coded node id — T29), with the Phosphor glyph named by contract.slots[].figmaPlaceholder ' +
      'resolved LIVE by name from the Phosphor Figma library (T28, findPhosphorComponentByName) and swapped INTO ' +
      'the wrapper\'s own nested instance (swapComponent) — never instantiated as a raw top-level Phosphor ' +
      `library instance. Icon size is a fixed ${config.iconSizeVar} (documented judgment call — the component's ` +
      'figma.gen.json `iconSizeVar`, not a per-variant contract fact) bound on both the wrapper AND its nested glyph ' +
      'instance (the wrapper does not auto-scale its child), and the icon is recolored to this row\'s own ' +
      'resolved content-color token, recursively, per the Icon Recoloring reference — skipping the top-level ' +
      'fill/stroke at EVERY instance boundary (wrapper root AND nested glyph root), not just the outermost one.',
    );
  }
  const axisModeSlotSides = slotSides.filter((b) => b.isAxis).map((b) => b.side);
  if (axisModeSlotSides.length) {
    const label = (s) => (s === 'before' ? 'Before' : 'After');
    degradations.push(
      forceAllBooleanAxes
        ? `T31 (--sheet): Slot ${axisModeSlotSides.map(label).join('/')} ${axisModeSlotSides.length > 1 ? 'are' : 'is'} ` +
          'fanned out as a documentation-only variant AXIS for this sheet plan (every property combination gets its ' +
          'own labeled instance) — this is NOT contract curation and has no bearing on the live, property-mode ' +
          'generated set, which keeps this as a shared BOOLEAN property. See .altitude/contracts/README.md § ' +
          'Documentation sheet (--sheet, T31).'
        : `T23: Slot ${axisModeSlotSides.map(label).join('/')} ${axisModeSlotSides.length > 1 ? 'are' : 'is'} curated as ` +
          'a variant AXIS (figmaAxis: true) — every combination fans out as a separately-built variant with the ' +
          'slot\'s icon statically shown/hidden, rather than one shared BOOLEAN property. VERIFIED against the ' +
          'real Button set (node 4271:9562) that this does NOT match its live shape (Slot Before/After there are ' +
          'still BOOLEAN properties, the library\'s real, lean convention — see .altitude/contracts/README.md § ' +
          'Fan-out convention) — curating this true on a NEW contract should be reserved for a component whose ' +
          'real set demonstrably fans a boolean out as its own axis, not the default.',
    );
  }
  if (layoutBooleans.some((b) => b.kind === 'fullWidth' && b.isAxis)) {
    degradations.push(
      `${forceAllBooleanAxes ? 'T31 (--sheet)' : 'T23'}: "Is Full Width" is fanned out as a variant axis, but no real or ` +
      'measured pixel fact exists for what "full width" renders as (contract.schema.json\'s anatomyNode has no pixel ' +
      'geometry, and the real Button set does not expose this as an axis to inspect) — rendered as natural hug width ' +
      `+ a fixed ${config.fullWidthExtraPx}px margin (documented judgment call — the component's figma.gen.json ` +
      '`fullWidthExtraPx`), not a measured or observed target width.',
    );
  }
  const omitted = layoutBooleans.filter((b) => b.isOmit);
  if (omitted.length) {
    const describe = (b) => (b.kind === 'slot' ? `Slot ${b.side === 'before' ? 'Before' : 'After'}` : b.propertyName);
    degradations.push(
      `T27: ${omitted.map(describe).join(', ')} ${omitted.length > 1 ? 'are' : 'is'} curated OMITTED ` +
      '(`bindings.figma.omit`/`figmaOmit: true`) — by design, NOTHING is built for it: no axis, no component ' +
      'property, no icon instance (for an omitted slot). This is an intentional opt-out (owner\'s call — the ' +
      'prop/slot is real in code but deliberately excluded from the generated Figma surface), not a degradation ' +
      'in the "missing measured fact" sense — see .altitude/contracts/README.md § Figma-expression opt-out.',
    );
  }
  if (contract.anatomySource !== 'measured-page') {
    // The trees the variants are drawn from; the label recipe draws one text.
    const drawnTrees = walkBuild
      ? [...new Set(variants.map((v) => (typeof v.rootIndex === 'number' && v.rootIndex >= 0 ? caseRoots[v.rootIndex]?.root : root)))]
      : (textDefault ? [firstTextNode(root)].filter(Boolean) : []);
    degradations.push(...coverageMisses({
      contract, variantProp, caseAxisBacking, axes, layoutBooleans, fullWidthName: config.fullWidthProp, drawnTrees, nestedProps: config.nestedProps,
    }));
  }

  return {
    schemaVersion: 1,
    generator: 'scripts/contracts/generate-figma.mjs',
    project: projectId,
    contract: { id: tag, name: contract.name, version: contract.version },
    page: pageName,
    componentSetName: contract.name,
    // Owner direction 2026-08-29: a component page is ONE frame — this
    // header sitting above the real COMPONENT_SET. Everything the retired
    // prop sheet added (the variant break-out grid and its dashed
    // separators) is gone; variants get expanded by hand with Propstar when
    // a page needs them. The header is presentation only and is NEVER a
    // parity fact — see conventions.mjs § "Resolve the set structurally".
    header: {
      masterName: DOC_HEADER_MASTER_NAME,
      masterPageName: DOC_HEADER_MASTER_PAGE,
      title: contract.name || tag,
      description: docHeaderDescription(contract.description),
      linkText: DOC_HEADER_LINK_TEXT,
      linkUrl: docHeaderDocsUrl(tag),
      minWidth: DOC_HEADER_MIN_WIDTH_PX,
    },
    axes,
    componentProperties,
    anatomySource: contract.anatomySource,
    anatomyCase: contract.anatomyCase,
    root,
    ...(caseRoots.length ? { caseRoots } : {}),
    stateOverrides,
    composition: contract.composition ?? null,
    nestedSets,
    variants,
    degradations,
  };
}

/** The State axis is the library-wide grid/column convention; the ENUM axis
 * is whichever axis is neither State nor a boolean axis (boolean axes carry
 * a `kind`). Shared by the sheet planner and the code emitters so "which
 * axis is the Variant-like one" is decided in exactly one place — and stays
 * derivable from the ops JSON itself (no extra field, keeping the ops
 * artifact's bytes stable across the modularization). */
export function classifyAxes(axes) {
  const stateAxis = axes.find((a) => a.name === 'State') || null;
  const enumAxis = axes.find((a) => a !== stateAxis && !a.kind) || null;
  const boolAxes = axes.filter((a) => a !== stateAxis && a !== enumAxis);
  return { stateAxis, enumAxis, boolAxes };
}
