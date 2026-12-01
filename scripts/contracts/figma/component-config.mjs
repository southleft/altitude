/**
 * component-config.mjs — PER-COMPONENT Figma-generation config (spec
 * 2026-08-26-modularize-generate-figma-mjs…, R3).
 *
 * The contract (.altitude/contracts/<project>/<tag>.contract.json) carries the
 * component's measured/derived FACTS (props, slots, states, anatomy, token
 * bindings). This module carries the component's generation JUDGMENT CALLS —
 * the values generate-figma.mjs used to hard-code at module level during the
 * al-button pilot (T12–T32) — merged over library-wide defaults, so extending
 * generation to a new component means (at most) dropping a small JSON file
 * next to that component's source, never editing shared generator code.
 *
 * LOCATION: `libs/al-web-components/components/<name>/figma.gen.json`, where
 * `<name>` is the tag with its `al-` prefix dropped (al-button -> button/).
 * The file is OPTIONAL — a component without one generates with DEFAULTS.
 * al-button ships one as the worked exemplar (its values happen to equal the
 * defaults today; the file is where they change if they ever should).
 *
 * DETERMINISM: loading is pure fs-read + merge — no timestamps, no
 * environment. buildOps()/buildSheetPlan() take the RESOLVED config as an
 * argument, so `--check-determinism`'s "same inputs -> same bytes" claim now
 * covers "same contract + same config".
 *
 * Recognized keys (everything else is ignored, so a config file can carry a
 * `$comment`):
 *   enumProp        — name of the code prop that becomes the set's enum
 *                     VARIANT axis. Default: prefer a prop literally named
 *                     "variant" with `bindings.figma.kind === "VARIANT"`,
 *                     else the SOLE VARIANT-kind prop the contract declares
 *                     (al-range's `behavior`, al-input's `label`). Set this
 *                     explicitly only when a contract declares MORE than one
 *                     VARIANT-kind prop and the default pick is wrong.
 *   fullWidthProp   — name of the boolean layout prop rendered as "natural
 *                     hug width plus fullWidthExtraPx" (default "fullWidth").
 *   fullWidthExtraPx— T23: "Is Full Width" has no measured pixel fact to
 *                     render from at all — no real Figma set exposes it as an
 *                     axis to inspect live (VERIFIED against the REAL Button
 *                     set, node 4271:9562). Rendered as "natural hug width
 *                     plus a fixed visible margin" rather than a fixed
 *                     absolute pixel target, so it is ALWAYS demonstrably
 *                     wider than its same-row False sibling regardless of
 *                     that variant's own label/icon content length — a
 *                     documented judgment call, not a contract fact.
 *   iconSizeVar     — T19: the Figma variable slot-icon instances bind
 *                     width/height to. For al-button, CONFIRMED live against
 *                     the real set (every variant's icon instance resolves
 *                     `theme/icon/md`); the contract's own
 *                     `--al-icon-height/width -> theme/icon/lg` pair was
 *                     confirmed to apply to a DIFFERENT rendering context
 *                     (icon-only buttons), not the slotted before/after icon
 *                     the real set actually shows. A fixed default, not a
 *                     per-variant lookup — documented judgment call.
 *   label           — { fontStyle, fontSize } for the generated label text
 *                     node. The al-button contract has no font-size/family
 *                     token (they are inherited, not custom-property-bound,
 *                     so anatomy never captured one); IBM Plex Sans 14
 *                     Bold-ish is the library's own base default (SKILL.md
 *                     "Known state"). Family stays library-wide in the set
 *                     builder; style/size are per-component.
 *   sheet           — RETIRED 2026-08-29 with the prop sheet itself. Still
 *                     present in some figma.gen.json files; the loader warns
 *                     and ignores it. Delete it when you next touch the file.
 *   textContent     — { "<class token>": "<literal>" }: literal text the
 *                     component's own template renders inside a node with
 *                     that class (breadcrumbs' separator div renders '/').
 *                     Hand-curated but source-verifiable — quote the template
 *                     line in the file's $comment. Interim until the
 *                     measurement pass captures leaf text generically.
 *   anatomyCase     — read by emit-contracts.mjs (NOT this loader): the exact
 *                     measured case string to sample the contract's anatomy
 *                     from (e.g. al-badge's "Variant=default,Shape=label" —
 *                     alphabetical-first sampled the dot form). Takes effect
 *                     on the next contracts --refresh, not at generation time.
 *   absoluteOverlays— read by emit-contracts.mjs (NOT this loader), like
 *                     anatomyCase: class tokens of measured position:absolute
 *                     nodes that are TRUE overlays (FIGMA-CLEANLINESS rule 5),
 *                     e.g. al-avatar's ["al-c-avatar__status"] (the status dot
 *                     pinned to the circle's bottom-right corner). Each such
 *                     node gets its measured offset as `absPos` in the
 *                     contract and is built ABSOLUTE at it; every other
 *                     absolute node stays in the auto-layout flow. A nested
 *                     component positioned by its composite is named by its
 *                     HOST's class (al-toast's ["al-c-toast__close-button"]
 *                     on the close al-button), and the offset is measured from
 *                     the containing block (the nearest positioned ancestor),
 *                     anchored to the sides its insets name (absPos up /
 *                     inset; emit-contracts.mjs overlayOffsetOf). A class
 *                     that matches no measured absolute node is warned about
 *                     at --refresh. Takes effect on the next --refresh.
 */
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

export const DEFAULT_COMPONENT_CONFIG = Object.freeze({
  enumProp: null, // null -> auto-detect (see resolveEnumProp in derive-ops.mjs)
  // caseAxes: hand-curated case-dimension -> prop pairings for dimensions the
  // auto-mapper can't pair by name (see derive-ops.mjs's case-axes block;
  // Badge: [{ dimension: "Shape", prop: "isDot", property: "Type",
  // valueMap: { label: "Default", dot: "Dot" } }]). null -> auto-map only.
  caseAxes: null,
  // Explicit multi-attribute recipes where one canvas axis composes code props.
  variantAttributes: null,
  // A measured optional-content dimension may use {dimension, slot, property}
  // instead of prop. The named slot must exist in the public contract.
  textContent: null, // class token -> literal text (see header comment)
  // glyphs: CSS-mask-drawn marks copied verbatim from the component's own
  // stylesheet, matched by class + case-axis values, colored by the token
  // the CSS layer binds (checkbox check/dash). [{class, when, svg, color}]
  glyphs: null,
  // nestedIconGlyphs: { "<component tag>": "<phosphor name>" } - which glyph
  // a nested al-icon instance swaps to (chip's ALIconClose import -> 'x').
  // Three value forms: a name (every occurrence); an ordered array (per
  // occurrence in document order - input-stepper's [-][+]); or a per-VARIANT
  // map { "default": "<name>", "byAxis": { "<Axis>": { "<Option>": "<name>" } } }
  // for an icon that changes with the case (al-alert's status icon is Info /
  // CheckCircle / Warning / WarningCircle by Variant, alert.ts render()). An
  // array element may itself be a per-variant map.
  nestedIconGlyphs: null,
  // nestedProps: { "<component tag>": { "<friendly property name>": value } }
  // - which PROPERTIES a nested non-icon instance is switched to after it is
  // placed. Without this every nested instance renders its set's DEFAULT
  // variant, which is why al-banner's dismiss control (code: <al-button
  // variant="bare" hideText label="Dismiss"> wrapping an x icon) came out as a
  // labelled "Button". The measured anatomy records the nested component's own
  // BEM classes, but mapping those to another set's variant-axis spellings is
  // a judgment call per component pair, not a derivable fact - so it lives
  // here (layer 2) rather than in the generator (layer 3).
  //
  // Property names are the FRIENDLY ones ("Variant", "Text", "Slot Before");
  // the builder resolves each to the instance's real "<name>#<id>" key at
  // generation time, because those ids differ per set and per regeneration.
  //
  // Ordered array form - { "al-button": [{...}, {...}] } - applies per
  // occurrence in document order within a variant (input-stepper's [-][+]
  // pair), exactly like nestedIconGlyphs. The object form applies to every
  // occurrence.
  //
  // Reserved "$" keys are not properties: $when / $overrides gate or merge an
  // entry by this variant's axis values, $glyphs swaps the icons inside the
  // instance's own icon slots, and $stroke (2026-11-29) draws a ring the
  // NESTING component's CSS switches on inside the nested one when the nested
  // set has no property for it, as a stroke override on the instance:
  // { "color": "<Figma colour variable>", "width": "<Figma number variable>",
  // "align": "OUTSIDE" }. al-avatar's badge ring is the case (avatar.scss sets
  // --al-badge-border-width md; badge.scss's dot ::after draws the border).
  nestedProps: null,
  // rootWidth: a FULL-BLEED component's width, which its content does not
  // imply. true -> use the measured root box width; a number -> that width.
  // al-banner is the standing case: inline-size:100%, so hugging sized it by
  // whatever the message happened to be. Also switches on FILL-through for
  // children that measured as wide as the space they sit in. Leave null for
  // anything that genuinely hugs (cards, chips, buttons).
  rootWidth: null,
  // Viewport-height surfaces (drawer): retain the measured height explicitly.
  rootHeight: null,
  // CSS diamond pseudo-element on a floating surface. Size/color/axis mapping
  // must be curated from the stylesheet; never inferred from component names.
  rootArrow: null,
  rootClip: false, // source overflow:hidden; preserves rounded container clipping
  fullWidthProp: 'fullWidth',
  fullWidthExtraPx: 160,
  iconSizeVar: 'theme/icon/md',
  label: Object.freeze({ fontStyle: 'Bold', fontSize: 14 }),
});

/** al-button -> button; al-breadcrumbs-item -> breadcrumbs-item. Components
 * without their own directory (e.g. the al-icon-* contract entries, which all
 * live under components/icon/) simply resolve to no config file -> defaults. */
export function componentDirFor(tag) {
  return String(tag).replace(/^al-/, '');
}

export function componentConfigPath(repoRoot, tag, libRoots) {
  // Candidate roots, FIRST WIN. A project with a brand layer generates the
  // BRAND implementation for a superseded tag (southleft/al-card is
  // sl-web-components' card, not the base one), so the layer's config must
  // shadow the base library's. Default stays base-only for callers that pass
  // no roots (2026-08-28, sl-figma-parity-stress-test T7 — brand-layer
  // components could never resolve a figma.gen.json before this).
  // Roots may be repo-relative ('libs/al-web-components') or ABSOLUTE — the
  // registry resolver (ds-project.mjs) hands out absolute paths.
  const roots = Array.isArray(libRoots) && libRoots.length ? libRoots : ['libs/al-web-components'];
  const candidates = roots.map((root) =>
    join(isAbsolute(String(root)) ? String(root) : join(repoRoot, String(root)), 'components', componentDirFor(tag), 'figma.gen.json'),
  );
  return candidates.find((p) => existsSync(p)) ?? candidates[candidates.length - 1];
}

/**
 * The page-list SECTION a component's Figma page belongs to. This is a CODE
 * fact, not curation: the first segment of the component's CSF story title
 * ('Atoms/Spinner' -> 'Atoms'). FIGMA-CLEANLINESS rule 3 files every
 * component page under one of the four page-list sections, alphabetized
 * within it, and the code decides which section (reorder-pages.mjs moved
 * Banner to MOLECULES because its story title said Molecules). The builder
 * uses it only to place a page the run CREATES. Allowlist-shaped: a title
 * outside the four sections, or no story file, returns null, and the builder
 * names the miss instead of guessing.
 */
export const PAGE_SECTIONS = Object.freeze(['Atoms', 'Molecules', 'Organisms', 'Templates']);

export function componentPageSection(repoRoot, tag, libRoots) {
  const roots = Array.isArray(libRoots) && libRoots.length ? libRoots : ['libs/al-web-components'];
  const name = componentDirFor(tag);
  for (const root of roots) {
    const dir = join(isAbsolute(String(root)) ? String(root) : join(repoRoot, String(root)), 'components', name);
    const storyPath = join(dir, `${name}.stories.ts`);
    if (!existsSync(storyPath)) continue;
    const m = /\btitle\s*:\s*['"]([^'"/]+)\//.exec(readFileSync(storyPath, 'utf8'));
    const section = m ? m[1].trim() : null;
    return PAGE_SECTIONS.includes(section) ? section : null;
  }
  return null;
}

/**
 * Load `<component dir>/figma.gen.json` if present and merge it over
 * DEFAULT_COMPONENT_CONFIG (one level deep for the `label` object —
 * a partial override keeps the other keys' defaults). Returns
 * { config, path, fileExists } so the CLI can report where config came from.
 * `libRoots` (optional): repo-relative library roots to search, brand layer
 * first — see componentConfigPath.
 */
export function loadComponentConfig(repoRoot, tag, libRoots) {
  const path = componentConfigPath(repoRoot, tag, libRoots);
  const fileExists = existsSync(path);
  let overrides = {};
  if (fileExists) {
    overrides = JSON.parse(readFileSync(path, 'utf8'));
  }
  const config = {
    ...DEFAULT_COMPONENT_CONFIG,
    ...pick(overrides, ['enumProp', 'fullWidthProp', 'fullWidthExtraPx', 'iconSizeVar', 'caseAxes', 'variantAttributes', 'textContent', 'glyphs', 'nestedIconGlyphs', 'nestedProps', 'rootWidth', 'rootHeight', 'rootArrow', 'rootClip']),
    label: { ...DEFAULT_COMPONENT_CONFIG.label, ...(overrides.label || {}) },
  };
  // `sheet` was the retired prop-sheet's cell pitch. Warned about rather than
  // silently ignored: a config key nothing reads is the silent no-op this
  // repo treats as a defect in its own right.
  if (overrides.sheet) {
    console.warn(`[component-config] ${path}: "sheet" is retired (the prop sheet was removed 2026-08-29) and is ignored. Delete the key.`);
  }
  return { config, path, fileExists };
}

function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}
