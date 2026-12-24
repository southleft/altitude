/**
 * build-set-code.mjs — build the code string figma_execute runs to generate
 * the LIVE, lean component set from an ops artifact (split out of
 * generate-figma.mjs; T12–T30 institutional comments preserved in place).
 *
 * Mirrors scripts/figma-atoms/build-page.mjs's guard/variable/font
 * conventions, but builds from OPS (coarse layout + resolved variable names)
 * instead of a measured pixel tree, and is HUG-only throughout — never calls
 * resize() on the components themselves, so the "resize() undoes sizing
 * modes" ordering trap (Sizing Modes ref) cannot fire.
 *
 * SAFETY (hard constraint, not a default): every mutating operation targets
 * ONLY the scratch page named by the ops artifact's `page`. The page is
 * created if absent, or REUSED with only its own children cleared if it
 * already exists from a prior run — never deleted, never rebuilt from
 * scratch as a new page object, and no other page is ever read-write
 * touched. The Node-side decoy-file guard (CLI) runs before anything else.
 *
 * COMPOSITION NOTE (the al-button pilot's known limit, unchanged by the
 * modularization): buildVariant renders `[Icon Before?, label, Icon After?]`
 * in a single auto-layout row from the anatomy ROOT's layout/tokens — the
 * anatomy tree's CHILDREN are not walked (al-button's nested text-only
 * wrapper spans carry no facts beyond the leaf's own, so they collapse into
 * one text node). A component whose anatomy is structurally richer than
 * icon–label–icon renders coarsely until a recipe/anatomy-walking layer is
 * added — that seam now lives HERE, in one module, instead of inside a
 * 2,800-line monolith.
 */
import {
  EFFECT_STYLE_NAMES_BY_TOKEN,
  FOCUS_RING_WEIGHT,
  ICON_ONLY_AXIS_NAMES,
  ICON_WRAPPER_COMPONENT_NAME,
  PHOSPHOR_FORMAT_OPTIONS,
  PHOSPHOR_KEY_BY_NAME,
  PHOSPHOR_NAME_ALIASES,
  PHOSPHOR_LOCAL_GROUP_NAME,
  PHOSPHOR_PRIORITY_PAGE_NAMES,
  PHOSPHOR_SCAN_NODE_BUDGET,
  PHOSPHOR_WEIGHT_OPTIONS,
  SITE_BG_FIGMA_VAR,
  FRAME_PADDING_FIGMA_VAR,
  THEME_MODE_COLLECTION_NAME,
} from './conventions.mjs';
import { DEFAULT_COMPONENT_CONFIG } from './component-config.mjs';
import { usesAnatomyWalk } from './derive-ops.mjs';
import { docHeaderSnippet, fileGuardSnippet, textStyleLinkSnippet, variableHelpersSnippet } from './plugin-snippets.mjs';

/**
 * opts.pageSection — the page-list section a page CREATED by this run is filed
 * under (FIGMA-CLEANLINESS rule 3), as generate-figma.mjs reads it from the
 * story title: 'Atoms' | 'Molecules' | 'Organisms' | 'Templates', or null when
 * the code states none (named as a miss if the page has to be created).
 * Omitted (undefined) by callers that do not file pages (the snippet lane):
 * no placement and no miss, exactly the behaviour before this option existed.
 */
/**
 * LOOSE-VARIANT MARK (2026-11-30, review finding gen-chunk-cleanup-misses-
 * failing-call). Every variant is built as a page-level COMPONENT and only
 * becomes a set child at combineAsVariants. Until then it is "loose", and the
 * name-scoped clear (the "— Generated" frame) never reaches it. A call that
 * fails or is killed by the bridge's 30s ceiling part-way through a chunk
 * returns no ids, so an id list alone cannot clean up after it. Each loose
 * variant therefore carries this plugin-data key, valued with its set name;
 * the mark is cleared once the variant is combined into the set. Cleanup
 * (the plugin's own catch, the CLI's failure path, and a fresh run's clear)
 * removes page-level COMPONENTs carrying the mark for this set.
 */
export const LOOSE_VARIANT_MARK = 'altitude-gen-loose';

/**
 * The CLI's failure-path cleanup: a figma_execute code string that removes
 * the loose variants of one set from its page, by the ids the CLI recorded
 * AND by the loose mark (which also catches the variants a failing call
 * built and could not report). It opens with the file guard, like every
 * other mutating call the generator sends: node ids are per-file, so an
 * unguarded delete would hit a colliding id in whatever file the Desktop
 * Bridge happens to be focused on.
 *
 * @param {{fileKey: string, fileName: string}} SC the project scope
 * @param {{page: string, setName: string, ids?: string[]}} target
 * @returns {string}
 */
export function looseVariantCleanupCode(SC, { page, setName, ids = [] }) {
  return `${fileGuardSnippet(SC)}
    const MARK = ${JSON.stringify(LOOSE_VARIANT_MARK)};
    const SET_NAME = ${JSON.stringify(setName)};
    const removed = [];
    const isLoose = (n) => n && n.type === 'COMPONENT' && n.parent && n.parent.type === 'PAGE';
    for (const id of ${JSON.stringify(ids)}) {
      const n = await figma.getNodeByIdAsync(id);
      if (isLoose(n)) { removed.push(n.id); n.remove(); }
    }
    const pg = figma.root.children.find((p) => p.name === ${JSON.stringify(page)});
    if (pg) {
      await pg.loadAsync();
      for (const c of [...pg.children]) {
        if (isLoose(c) && c.getPluginData(MARK) === SET_NAME) { removed.push(c.id); c.remove(); }
      }
    }
    return JSON.stringify({ removed: removed });
  `;
}

export function buildPluginCode(ops, SC, config = DEFAULT_COMPONENT_CONFIG, opts = {}) {
  // The build path is decided ONCE, by the same predicate derive-ops used to
  // decide whether this set gets a Text property — so the property and the
  // nodes it must be wired to can never come from two different answers.
  const useAnatomyWalk = usesAnatomyWalk({
    root: ops.root,
    caseRoots: ops.caseRoots || [],
    axes: ops.axes || [],
    literalClasses: new Set(Object.keys(config.textContent || {})),
  });
  return String.raw`
    // GUARD — refuse to write into any file but the one this project names.
    ${fileGuardSnippet(SC)}
    ${docHeaderSnippet()}
    const OPS = ${JSON.stringify(ops)};
    const PAGE_NAME = ${JSON.stringify(ops.page)};
    // Loose-variant mark (see LOOSE_VARIANT_MARK in build-set-code.mjs).
    const LOOSE_MARK = ${JSON.stringify(LOOSE_VARIANT_MARK)};
    // FIGMA-CLEANLINESS rule 3: the section a NEW page is filed under (see
    // placeNewPage). undefined = the caller does not file pages.
    const PAGE_SECTION = ${opts.pageSection === undefined ? 'undefined' : JSON.stringify(opts.pageSection)};
    // Spec 2026-08-26-contract-coverage…: nested-component resolution facts.
    // NESTED_SETS lists {tag, setName} for every component annotated in this
    // anatomy; COMPONENT_PAGE_PREFIX is the project's per-component page
    // convention ("🛠 " + set name), where the REAL hand-built sets live.
    const NESTED_SETS = ${JSON.stringify(ops.nestedSets || [])};
    const COMPONENT_PAGE_PREFIX = ${JSON.stringify(SC.project.figma.componentPagePrefix ?? '')};
    // T19: the Figma variable slot icon instances bind width/height to — a
    // per-component judgment call (figma.gen.json iconSizeVar; see
    // component-config.mjs for al-button's live-confirmed reasoning).
    const ICON_SIZE_FIGMA_VAR = ${JSON.stringify(config.iconSizeVar)};
    const FULL_WIDTH_EXTRA_PX = ${JSON.stringify(config.fullWidthExtraPx)};
    const SITE_BG_FIGMA_VAR = ${JSON.stringify(SITE_BG_FIGMA_VAR)};
    const FRAME_PADDING_FIGMA_VAR = ${JSON.stringify(FRAME_PADDING_FIGMA_VAR)};
    const THEME_MODE_COLLECTION_NAME = ${JSON.stringify(THEME_MODE_COLLECTION_NAME)};
    ${variableHelpersSnippet()}
    ${textStyleLinkSnippet()}

    // T28: resolve an Icon Before/After INSTANCE_SWAP default BY NAME from
    // the PHOSPHOR Figma library — NEVER the old "🛠 Icons" flat-component
    // page (owner: "let's not use the icon component that was in the
    // figma... let's use the Phosphor library"). This function is
    // deliberately NOT a lookup against that page at all; there is no
    // fallback to it, silent or otherwise.
    //
    // CONFIRMED LIVE: the Figma plugin API has NO team-library component
    // enumeration — exhaustive introspection of figma.teamLibrary found
    // exactly two methods, getAvailableLibraryVariableCollectionsAsync and
    // getVariablesInLibraryCollectionAsync — both VARIABLES-only, nothing
    // for components. The bridge's REST-backed tools are unusable without a
    // FIGMA_ACCESS_TOKEN; without one they time out rather than resolving.
    // That leaves exactly two BY-NAME resolution paths a plugin can use:
    //   1. PHOSPHOR_KEY_BY_NAME - a hand-maintained name -> published
    //      component KEY registry (conventions.mjs — deliberately EMPTY; see
    //      the WRONG-LIBRARY INCIDENT comment there for why a hand-typed key
    //      gets no verification exemption).
    //   2. A bounded-depth scan across the priority pages for an EXISTING
    //      instance whose main component is REMOTE (from a library) and
    //      name-matches — the mainComponent reference resolves the real
    //      component with NO REST call, so this works the moment a human
    //      bootstraps one instance anywhere in the file.
    //
    // NAMING, CONFIRMED LIVE (bootstrap discovery): Phosphor components are
    // named in PascalCase with NO separators ("ApproximateEquals",
    // "CheckCircle") — NOT the kebab-case catalog names a contract's
    // figmaPlaceholder stores (T25 decision: the contract always speaks the
    // CODE-side/catalog name). A name match must therefore be NORMALIZED
    // (lowercase, non-alphanumeric stripped) on both sides, never an exact
    // string compare.
    //
    // SET STRUCTURE, CONFIRMED LIVE, REVISED (T29 mid-run correction): a
    // genuine Phosphor icon in THIS file is cached locally as a full
    // COMPONENT_SET with "Format" (exactly Outline/Stroke) x "Weight" (a
    // subset of Thin/Light/Regular/Bold/Fill/Duotone) variants. When the
    // matched node's real "icon identity" lives on that COMPONENT_SET parent
    // (main.parent.type === 'COMPONENT_SET'), the actual per-variant
    // component name is just "Format=X, Weight=Y" — useless for matching —
    // so the SET's own name is what a target compares against, and
    // (task: "prefer the regular weight") a Weight=Regular variant is
    // selected from that set (tie-broken toward Format=Stroke).
    //
    // WRONG-LIBRARY INCIDENT (T29): see conventions.mjs's
    // PHOSPHOR_KEY_BY_NAME comment — name-matching a remote component is NOT
    // sufficient to prove library membership (the file has at least two
    // libraries with overlapping icon names, e.g. a CBDS "CheckCircle").
    // isVerifiedPhosphorIconSet() below enforces the one provable structural
    // signal: COMPONENT_SET parent + the specific Format/Weight property
    // shape, or REFUSE the match, no exceptions, even on a perfect name.
    const PHOSPHOR_KEY_BY_NAME = ${JSON.stringify(PHOSPHOR_KEY_BY_NAME)};
    const PHOSPHOR_FORMAT_OPTIONS = ${JSON.stringify(PHOSPHOR_FORMAT_OPTIONS)};
    const PHOSPHOR_WEIGHT_OPTIONS = ${JSON.stringify(PHOSPHOR_WEIGHT_OPTIONS)};
    const normalizeIconName = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    /** T29: the ONLY provable-in-this-environment library-membership check —
     * see the WRONG-LIBRARY INCIDENT notes above for why name-matching
     * alone (the pre-T29 behavior) is not trustworthy. A candidate is
     * "verified Phosphor" only if its owning node is a COMPONENT_SET whose
     * OWN Format/Weight variant-property shape matches the one confirmed
     * Phosphor icon in this file (ApproximateEquals) — exact Format options,
     * Weight options a non-empty subset of the six known weights. Anything
     * else (no parent set, a parent set with a different property shape) is
     * UNVERIFIED and must be refused, never used on name-match alone. */
    function isVerifiedPhosphorIconSet(node) {
      if (!node || node.type !== 'COMPONENT_SET') return false;
      const defs = node.componentPropertyDefinitions || {};
      const format = defs.Format;
      const weight = defs.Weight;
      if (!format || format.type !== 'VARIANT' || !Array.isArray(format.variantOptions)) return false;
      if (!weight || weight.type !== 'VARIANT' || !Array.isArray(weight.variantOptions)) return false;
      const formatSet = new Set(format.variantOptions);
      if (formatSet.size !== PHOSPHOR_FORMAT_OPTIONS.length || !PHOSPHOR_FORMAT_OPTIONS.every((o) => formatSet.has(o))) return false;
      if (!weight.variantOptions.length || !weight.variantOptions.every((o) => PHOSPHOR_WEIGHT_OPTIONS.includes(o))) return false;
      return true;
    }
    function pickPreferredPhosphorVariant(iconOwner) {
      const regular = iconOwner.children.filter((c) => /weight\s*=\s*regular/i.test(c.name));
      if (!regular.length) return iconOwner.children[0] || iconOwner;
      return regular.find((c) => /format\s*=\s*outline/i.test(c.name)) || regular[0];
    }
    // T28: the Desktop Bridge enforces a hard execution-time ceiling per
    // figma_execute call (CONFIRMED LIVE: an unbounded scan across all ~58
    // pages timed out at exactly 30000ms regardless of the timeout argument
    // this script requests — that ceiling is the plugin runtime's own, not
    // ours to raise). Priority pages + a hard node-visit BUDGET keep an
    // unresolved name degrading to a reported miss instead of a timeout —
    // see conventions.mjs's PHOSPHOR_PRIORITY_PAGE_NAMES comment.
    const PHOSPHOR_PRIORITY_PAGE_NAMES = ${JSON.stringify(PHOSPHOR_PRIORITY_PAGE_NAMES)};
    const PHOSPHOR_LOCAL_GROUP_NAME = ${JSON.stringify(PHOSPHOR_LOCAL_GROUP_NAME)};
    const PHOSPHOR_SCAN_NODE_BUDGET = ${JSON.stringify(PHOSPHOR_SCAN_NODE_BUDGET)};
    // T29: hand-curated EXACT aliases (never substring/fuzzy — a looser match
    // is exactly the shape of rule that let the wrong-library CBDS
    // "CheckCircle" collision through) — see conventions.mjs.
    const PHOSPHOR_NAME_ALIASES = ${JSON.stringify(PHOSPHOR_NAME_ALIASES)};
    function candidateNormalizedNames(name) {
      const norm = normalizeIconName(name);
      return PHOSPHOR_NAME_ALIASES[norm] || [norm];
    }
    async function findInstanceByRemoteMainName(node, targetNorms, depth, budget) {
      if (depth > 8 || budget.visited > PHOSPHOR_SCAN_NODE_BUDGET) return null;
      budget.visited++;
      if (node.type === 'INSTANCE') {
        try {
          const main = await node.getMainComponentAsync(); // sync .mainComponent THROWS under dynamic-page access (SKILL.md trap 27)
          // T29: a name match with NO parent COMPONENT_SET (main.parent ===
          // null, or a parent that isn't a COMPONENT_SET at all) is NEVER
          // accepted, full stop — see the WRONG-LIBRARY INCIDENT notes.
          // Only a parent SET whose OWN Format/Weight shape verifies as
          // Phosphor (isVerifiedPhosphorIconSet) is eligible; a same-named
          // component belonging to a different library is reported as a
          // rejected match, not silently used.
          if (main && main.remote && main.parent && main.parent.type === 'COMPONENT_SET') {
            const iconOwner = main.parent;
            if (targetNorms.includes(normalizeIconName(iconOwner.name))) {
              if (isVerifiedPhosphorIconSet(iconOwner)) return pickPreferredPhosphorVariant(iconOwner);
              misses.add('phosphor-name-match-unverified-library:' + targetNorms.join('|') + ':' + (iconOwner.key || iconOwner.id));
            }
          }
        } catch (e) { /* keep walking — one bad instance must not abort the whole scan */ }
      }
      if ('children' in node) {
        for (const child of node.children) {
          const hit = await findInstanceByRemoteMainName(child, targetNorms, depth + 1, budget);
          if (hit) return hit;
          if (budget.visited > PHOSPHOR_SCAN_NODE_BUDGET) return null;
        }
      }
      return null;
    }
    async function findPhosphorComponentByName(name) {
      // T28, CONFIRMED LIVE, in this exact order for a reason: the live
      // remote-instance SCAN below resolved "CheckCircle" in 5ms (18 nodes
      // visited) — but figma.importComponentByKeyAsync(key), tried FIRST in
      // an earlier version of this function, hung for the full ~30s
      // execution ceiling on its own, every time, even for that SAME
      // already-known-good key. It is presumably a network-backed call
      // (an actual "import," not a read of an already-materialized local
      // reference) and is not reliable in this environment. The scan is
      // now the PRIMARY path; PHOSPHOR_KEY_BY_NAME + importComponentByKeyAsync
      // is a documented last resort ONLY, for a name the scan cannot reach
      // at all (not on either priority page) — expect it to be slow or to
      // hang, and budget accordingly if it's ever actually needed.
      const targetNorms = candidateNormalizedNames(name);
      // Scanning beyond the two known-relevant pages is NOT viable within
      // the Desktop Bridge's hard ~30s execution ceiling — page.loadAsync()
      // on each of the remaining ~56 pages (unconditional, BEFORE the
      // per-node budget below ever gets a chance to matter) was by itself
      // enough to blow the whole call even though the per-node walk never
      // got close to its budget. Scoped to ONLY the pages a Phosphor
      // instance has ever actually been found on; a name not found there is
      // reported as a genuine miss, not a wider (unaffordable) search.
      // Widen PHOSPHOR_PRIORITY_PAGE_NAMES (conventions.mjs) once a future
      // bootstrap lands elsewhere.
      const priorityPages = PHOSPHOR_PRIORITY_PAGE_NAMES.map(name=>figma.root.children.find(p=>p.name===name)).filter(Boolean);
      // The imported catalog contains named instances. Native name filtering
      // avoids spending the recursive budget on earlier, unrelated glyphs.
      // A name is only a candidate: retain the same remote-library proof.
      for (const page of priorityPages) {
        await page.loadAsync();
        const candidates=page.findAll(n=>n.type==='INSTANCE'&&targetNorms.includes(normalizeIconName(n.name)));
        for(const candidate of candidates){
          const main=await candidate.getMainComponentAsync();
          const owner=main?.parent;
          if(main?.remote && owner?.type==='COMPONENT_SET' && targetNorms.includes(normalizeIconName(owner.name)) && isVerifiedPhosphorIconSet(owner)) return pickPreferredPhosphorVariant(owner);
        }
      }
      const budget = { visited: 0 };
      for (const page of priorityPages) {
        await page.loadAsync();
        const hit = await findInstanceByRemoteMainName(page, targetNorms, 0, budget);
        if (hit) return hit;
        if (budget.visited > PHOSPHOR_SCAN_NODE_BUDGET) {
          misses.add('phosphor-scan-budget-exhausted:' + name);
          return null;
        }
      }
      // LOCALIZED PHOSPHOR (2026-08-31). The owner localized the Phosphor set
      // into this file, so the glyphs are no longer REMOTE INSTANCES for the
      // scan above to find - they are ~1500 plain local COMPONENTs sitting as
      // direct children of one named GROUP. Those carry no Format x Weight
      // axes, so isVerifiedPhosphorIconSet cannot vouch for them; the GROUP
      // NAME is the positive, allowlist-shaped guard instead (see
      // conventions.mjs PHOSPHOR_LOCAL_GROUP_NAME for why that is narrower
      // than matching any same-named local component).
      //
      // Direct children only - a flat pass over one group, no recursion, which
      // is what keeps this affordable against the Desktop Bridge execution
      // ceiling even at ~1500 children.
      for (const page of priorityPages) {
        const group = page.findChild((n) => n.type === 'GROUP' && n.name === PHOSPHOR_LOCAL_GROUP_NAME);
        if (!group) continue;
        for (const child of group.children) {
          if (child.type !== 'COMPONENT') continue;
          if (targetNorms.indexOf(normalizeIconName(child.name)) === -1) continue;
          return child;
        }
      }

      const key = PHOSPHOR_KEY_BY_NAME[name];
      if (key) {
        // T29: a hand-typed key gets NO exemption from library verification
        // — this exact path (an unverified key trusted because it was
        // "already known-good") is how the CBDS CheckCircle key was treated
        // as Phosphor in the first place. Verify the imported component's
        // OWN parent set the same way a scan hit is checked.
        try {
          const imported = await figma.importComponentByKeyAsync(key);
          const iconOwner = imported && imported.parent && imported.parent.type === 'COMPONENT_SET' ? imported.parent : null;
          if (iconOwner && isVerifiedPhosphorIconSet(iconOwner)) return pickPreferredPhosphorVariant(iconOwner);
          misses.add('phosphor-key-unverified-library:' + name + ':' + key);
        } catch (e) { misses.add('phosphor-key-import-failed:' + name); }
      }
      return null;
    }

    // T29: the owner's DS "Icon" wrapper component — the thing every slot
    // icon must actually be an INSTANCE OF, never the raw Phosphor library
    // component found above. CONFIRMED LIVE (T29 generation session): it is
    // a single, plain COMPONENT (not a COMPONENT_SET — no variants, no
    // componentPropertyDefinitions of its own) named exactly "Icon", sitting
    // directly on the "🛠 Icons" page, with ONE child: an INSTANCE of a
    // Phosphor glyph (whatever the owner's bootstrap last placed — scratch/
    // bootstrap content, not meaningful, since every generated instance
    // immediately swaps it). The component the owner described as "the set,
    // 3504:396" is actually that NESTED Phosphor glyph's own cached
    // Format×Weight variant set — a different node one level deeper, not a
    // set the wrapper itself belongs to; the wrapper (3509:4324) sits alone
    // at PAGE level with variantProperties: null. Handled generically below
    // in case the wrapper ever DOES become a proper variant set later (an
    // owner edit outside this script's control): a COMPONENT_SET hit
    // resolves to its own defaultVariant.
    //
    // Resolved BY NAME, same scan scope as the Phosphor glyph lookup
    // (PHOSPHOR_PRIORITY_PAGE_NAMES) — never a hard-coded node id, since a
    // node id is not stable across the owner's own edits to her file. Uses
    // Figma's native (synchronous-predicate) findOne rather than the
    // manual budgeted walk findPhosphorComponentByName needs — no async
    // per-node check is required here (no "is this instance's main REMOTE"
    // test), so the plugin API's own recursive search is cheaper and
    // sufficient.
    const ICON_WRAPPER_COMPONENT_NAME = ${JSON.stringify(ICON_WRAPPER_COMPONENT_NAME)};
    async function findIconWrapperComponent() {
      for (const page of figma.root.children) {
        if (!PHOSPHOR_PRIORITY_PAGE_NAMES.includes(page.name)) continue;
        await page.loadAsync();
        const hit = page.findOne((n) => (n.type === 'COMPONENT' || n.type === 'COMPONENT_SET') && n.name === ICON_WRAPPER_COMPONENT_NAME);
        if (!hit) continue;
        if (hit.type === 'COMPONENT_SET') return hit.defaultVariant || hit.children[0] || null;
        return hit;
      }
      return null;
    }

    // T19: recursively rebind every fill/stroke under an icon instance to the
    // SAME resolved paint used for this row's label text — confirmed against
    // the real set live (the icon's inner vector fill and the label's text
    // fill are always the identical bound variable, every Variant/State row)
    // and matches the Icon Recoloring reference's "extract the color from a
    // sibling text node" convention. Recurses into children so a
    // multi-path/grouped icon is never left partially recolored.
    //
    // T28, CONFIRMED LIVE: recoloring the TOP-LEVEL instance's OWN fill (not
    // just its descendants) was harmless for the old local icon components
    // (their instance root's own fills was already empty) but actively
    // WRONG for a Phosphor "CheckCircle"-style icon, whose instance root
    // carries a real, non-empty fill of its own alongside the inner
    // Vector's — overwriting BOTH to the identical paint destroys the
    // negative-space contrast a checkmark-in-circle glyph depends on (the
    // checkmark "hole" becomes indistinguishable from its own backing),
    // rendering as one uniform-colored block. recolorIconChildren below
    // recolors every DESCENDANT but leaves the instance's own top-level
    // fill/stroke untouched — verified live against an isolated,
    // successfully-rendering checkmark-in-circle export.
    //
    // T29: pitfall 4 above is true at EVERY instance boundary, not just the
    // outermost one — the DS "Icon" wrapper instance's own root fill is
    // skipped (unchanged, this loop never touches root itself), but its
    // nested Phosphor glyph instance is now ONE level further down the tree,
    // and that instance's OWN top-level fill must be skipped too for exactly
    // the same negative-space reason. A child that is itself an INSTANCE is
    // therefore recursed into via recolorIconChildren again (skip-this-root,
    // recolor-below), never recolorIconTree (recolor-everything-including-
    // this-root) — CONFIRMED against the wrapper's own structure: wrapper
    // root fills is [] (empty, harmless either way today), but the nested
    // glyph instance is exactly the boundary pitfall 4 was written about,
    // and a future glyph swapped in (e.g. a filled checkmark-in-circle)
    // would corrupt at THIS boundary if it were recolored like an ordinary
    // descendant.
    function recolorIconChildren(root, paint) {
      if (!paint || !('children' in root)) return;
      for (const child of root.children) {
        if (child.type === 'INSTANCE') recolorIconChildren(child, paint);
        else recolorIconTree(child, paint);
      }
    }
    function recolorIconTree(node, paint) {
      if (!paint) return;
      const tint = (paints) => paints.map(p => p.visible === false || p.opacity === 0 ? p : ({...paint, opacity:p.opacity, visible:p.visible}));
      if (Array.isArray(node.fills) && node.fills.length) { try { node.fills = tint(node.fills); } catch (e) { /* mixed/locked node */ } }
      if (Array.isArray(node.strokes) && node.strokes.length) { try { node.strokes = tint(node.strokes); } catch (e) { /* mixed/locked node */ } }
      // The instance-boundary rule (T28/T29 pitfall 4) holds at EVERY depth:
      // the current Icon master nests its glyph instance inside a native SLOT,
      // so the glyph is a grandchild of the wrapper, reached through this
      // function rather than recolorIconChildren. Recoloring it like an
      // ordinary descendant would tint its own root fill too and fill in the
      // negative space of a checkmark-in-circle glyph.
      if ('children' in node) for (const child of node.children) {
        if (child.type === 'INSTANCE') recolorIconChildren(child, paint);
        else recolorIconTree(child, paint);
      }
    }

    /**
     * CSS 'display' -> the axis this node's children ACTUALLY stack on.
     *
     * 'layout.direction' is only meaningful when 'display' is flex or
     * inline-flex. getComputedStyle returns flex-direction's INITIAL value
     * ('row') on every non-flex element, so the measured facts carry a
     * meaningless direction of 'row' on 432 of the 433 non-flex anatomy
     * nodes across the contract set. Reading it unconditionally is what
     * forced HORIZONTAL auto-layout onto block-level containers — the defect
     * recorded as trap 24 in the altitude-figma-sync skill, where al-tabs'
     * tablist and its panel were laid SIDE BY SIDE at 557x40 against a real
     * 291x79.
     *
     * The faithful translation of a block container is VERTICAL, not
     * HORIZONTAL and not NONE: block-level boxes stack their children DOWN.
     * NONE would be worse than either — nothing in this builder assigns x/y
     * to a walked anatomy child, so a NONE frame piles every child at 0,0
     * and keeps createFrame's 100x100 default. Always return an axis.
     *
     * 'grid' maps to HORIZONTAL+WRAP (see layoutWrapsFor): a multi-column
     * grid flows its items across and then wraps, which is the closest thing
     * Figma auto-layout has. Only 3 nodes in the set are grid today.
     */
    var BLOCK_LEVEL_DISPLAYS = ['block', 'flow-root', 'list-item', 'table', 'table-row-group', 'table-header-group', 'table-footer-group', 'table-cell', 'table-caption'];
    var INLINE_LEVEL_DISPLAYS = ['inline', 'inline-block', 'table-row'];
    function layoutAxisFor(layout) {
      var d = layout && layout.display;
      if (!d) return 'VERTICAL';
      if (d === 'flex' || d === 'inline-flex') return layout.direction === 'column' ? 'VERTICAL' : 'HORIZONTAL';
      if (d === 'grid') return 'HORIZONTAL';
      if (INLINE_LEVEL_DISPLAYS.indexOf(d) !== -1) return 'HORIZONTAL';
      if (BLOCK_LEVEL_DISPLAYS.indexOf(d) !== -1) return 'VERTICAL';
      // Anything unrecognised ('contents', 'ruby-*', a future value): block
      // flow is the safe default — an unknown container is far more often a
      // stack than a row, and every axis beats NONE (see above).
      return 'VERTICAL';
    }
    /** Does this node wrap? flex-wrap as measured, plus grid (which always
     *  wraps by definition). Figma only honours layoutWrap on HORIZONTAL. */
    function layoutWrapsFor(layout) {
      if (!layout) return false;
      if (layout.display === 'grid') return true;
      return layout.wrap === 'wrap' || layout.wrap === 'wrap-reverse';
    }
    // CLIP FROM CODE (2026-11-30, rules lane). A box clips its content only
    // when its measured overflow (layout.overflow: computed overflow-x and
    // overflow-y, recorded by measure-lib.js only when not visible) is
    // hidden, clip, auto or scroll on either axis. Every other generated frame
    // paints its overflow, as CSS does: focus halos and error rings on nested
    // fields were cut at plain wrapper edges because createFrame clips by
    // default (repair-input). The decision is made once, in the closing pass
    // after combineAsVariants, from a plugin-data mark set where the frame is
    // created (a mark survives a chunked build; an in-memory id set would
    // not).
    const CLIP_MARK = 'al.clipByCode';
    const RING_MARK = 'al.outlineRingHost';
    function overflowClips(layout) {
      const o = layout && layout.overflow;
      if (!Array.isArray(o)) return false;
      return o.some(function (v) { return v === 'hidden' || v === 'clip' || v === 'auto' || v === 'scroll'; });
    }
    // An <svg> computes overflow hidden from the UA sheet, but its host frame
    // stays unclipped (the documented exception, as buildSvgVectors does):
    // its vectors are drawn inside its box, so a frame reached through the
    // container or leaf branch is not clipped for the svg tag either.
    function markClip(node, child) {
      if (!child || String(child.tag || '').toLowerCase() === 'svg' || !overflowClips(child.layout)) return;
      try { node.setPluginData(CLIP_MARK, '1'); } catch (e) { misses.add('clip-mark-failed:' + node.name); }
    }
    /** The documented exception (repair-input, probe-ring-render): Figma
     *  draws a DROP_SHADOW's spread only on a frame that clips its content;
     *  on a non-clipping frame a spread-only ring renders nothing at all. A
     *  frame carrying a spread drop shadow therefore keeps clipping even where
     *  its code does not clip, which is faithful while its content fits. */
    function hasSpreadDropShadow(node) {
      const effects = node && Array.isArray(node.effects) ? node.effects : [];
      return effects.some(function (e) { return e && e.type === 'DROP_SHADOW' && e.visible !== false && Number(e.spread) !== 0 && isFinite(Number(e.spread)); });
    }

    // ── STRUCTURED PAINT FACTS (2026-11-29) ────────────────────────────────
    // The measurement records them (measure-lib.js), the contract and ops
    // carry them (spacer / gradients / shadow / svg); these helpers are where
    // they finally reach the canvas. Every gap they cannot close is a NAMED
    // miss — silence is the one failure this pipeline forbids.
    // NOTE: no backticks anywhere in this template (trap 3).

    /** A CSS colour string -> {r,g,b,a} in 0..1, or null. Handles the comma and
     *  space/slash rgb() forms, color(srgb ...) and #hex. */
    function cssRgba(css) {
      const s = String(css || '').trim();
      const num = (v, scale) => { const x = String(v).trim(); return /%$/.test(x) ? parseFloat(x) / 100 : parseFloat(x) / scale; };
      const cm = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.%]+))?\)/.exec(s);
      if (cm) return { r: +cm[1], g: +cm[2], b: +cm[3], a: cm[4] !== undefined ? num(cm[4], 1) : 1 };
      const rm = /rgba?\(([^)]+)\)/.exec(s);
      if (rm) {
        const p = rm[1].split(/[\s,\/]+/).filter(Boolean);
        if (p.length < 3) return null;
        const r = num(p[0], 255), g = num(p[1], 255), b = num(p[2], 255);
        const a = p.length > 3 ? num(p[3], 1) : 1;
        if ([r, g, b, a].some((x) => !isFinite(x))) return null;
        return { r: r, g: g, b: b, a: a };
      }
      const hm = /^#([0-9a-f]{3,8})$/i.exec(s);
      if (hm) {
        let h = hm[1];
        if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
        if (h.length !== 6 && h.length !== 8) return null;
        const v = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
        return { r: v(0), g: v(2), b: v(4), a: h.length === 8 ? v(6) : 1 };
      }
      return null;
    }

    // G2 — BOX-SHADOW. A box-shadow token is an EFFECT STYLE (Figma variables
    // cannot hold one); the allowlist in conventions.mjs maps the contract's
    // theme/box-shadow/<role> to the names the file actually uses. Anything
    // else under box-shadow is a COLOUR token (a ring drawn with box-shadow),
    // so the measured geometry is drawn with that variable bound to the effect
    // colour. The geometry alone is the honest fallback for an absent style.
    const EFFECT_STYLE_NAMES_BY_TOKEN = ${JSON.stringify(EFFECT_STYLE_NAMES_BY_TOKEN)};
    const EFFECT_STYLE_BY_NAME = new Map();
    let effectStylesUnreadable = false;
    try {
      for (const es of await figma.getLocalEffectStylesAsync()) if (!EFFECT_STYLE_BY_NAME.has(es.name)) EFFECT_STYLE_BY_NAME.set(es.name, es);
    } catch (e) { effectStylesUnreadable = true; }
    function shadowEffectsFrom(layers, colorVar) {
      const out = [];
      for (const L of layers || []) {
        const c = cssRgba(L.color);
        if (!c) { misses.add('shadow-colour-unparsed:' + String(L.color)); continue; }
        let eff = {
          type: L.inset ? 'INNER_SHADOW' : 'DROP_SHADOW',
          color: { r: c.r, g: c.g, b: c.b, a: c.a },
          offset: { x: Number(L.x) || 0, y: Number(L.y) || 0 },
          radius: Math.max(0, Number(L.blur) || 0),
          spread: Number(L.spread) || 0,
          visible: true,
          blendMode: 'NORMAL',
        };
        if (!L.inset) eff.showShadowBehindNode = false;
        if (colorVar) {
          // setBoundVariableForEffect returns the effect with spread reset to
          // 0 (read back live, repair-input 2026-11-30); put it back.
          const spread0 = eff.spread;
          try { eff = figma.variables.setBoundVariableForEffect(eff, 'color', colorVar); eff = Object.assign({}, eff, { spread: spread0 }); }
          catch (e) { misses.add('shadow-colour-bind-failed:' + colorVar.name); }
        }
        out.push(eff);
      }
      return out;
    }
    async function applyShadow(node, token, layers, label) {
      const hasLayers = Array.isArray(layers) && layers.length > 0;
      if (!token && !hasLayers) return;
      if (token && EFFECT_STYLE_NAMES_BY_TOKEN[token]) {
        let style = null;
        for (const nm of EFFECT_STYLE_NAMES_BY_TOKEN[token]) {
          if (EFFECT_STYLE_BY_NAME.has(nm)) { style = EFFECT_STYLE_BY_NAME.get(nm); break; }
        }
        if (style) {
          try { await node.setEffectStyleIdAsync(style.id); return; }
          catch (e) { misses.add('effect-style-apply-failed:' + token); }
        } else {
          misses.add((effectStylesUnreadable ? 'effect-styles-unreadable:' : 'effect-style-not-found:') + token);
        }
        if (hasLayers) {
          try { node.effects = shadowEffectsFrom(layers, null); } catch (e) { misses.add('shadow-effects-failed:' + label); }
        }
        return;
      }
      const colorVar = token ? V[token] : null;
      if (token && !colorVar) misses.add(token);
      const boundColour = colorVar && colorVar.resolvedType === 'COLOR' ? colorVar : null;
      if (colorVar && !boundColour) misses.add('box-shadow-token-not-a-colour:' + token);
      if (!hasLayers) {
        // A colour token with no measured geometry: the paint facts are taken in
        // the DEFAULT state only, so a focus/error ring is named, not guessed.
        if (boundColour) misses.add('box-shadow-geometry-unmeasured:' + token + '@' + label);
        return;
      }
      try { node.effects = shadowEffectsFrom(layers, boundColour); }
      catch (e) { misses.add('shadow-effects-failed:' + label); }
    }

    // G3 — GRADIENT FILLS. One GRADIENT_* paint per measured gradient layer,
    // each stop bound to its colour variable. Figma paints its fills bottom to
    // top while CSS lists background layers top first, and background-color
    // sits under every image layer — so the order is [solid, last .. first].
    function bgSizeScale(size, W, H) {
      const parts = String(size || '').trim().split(/\s+/).filter(Boolean);
      if (!parts.length || parts[0] === 'cover' || parts[0] === 'contain') return [1, 1];
      const one = (p, box) => {
        if (!p || p === 'auto') return null;
        if (/%$/.test(p)) return parseFloat(p) / 100;
        if (/px$/.test(p) && box > 0) return parseFloat(p) / box;
        return null;
      };
      let sx = one(parts[0], W);
      let sy = one(parts[1], H);
      // A gradient has no intrinsic size, so an "auto" dimension is 100%.
      if (!(sx > 0)) sx = 1;
      if (!(sy > 0)) sy = 1;
      return [sx, sy];
    }
    function cssGradientAngle(g, W, H) {
      if (typeof g.angle === 'number') return g.angle;
      const d = String(g.direction || '').replace(/^to\s+/, '').trim().split(/\s+/).sort().join(' ');
      const corner = Math.atan2(H, W) * 180 / Math.PI; // "to top right" in a W x H box
      if (d === 'top') return 0;
      if (d === 'right') return 90;
      if (d === 'bottom') return 180;
      if (d === 'left') return 270;
      if (d === 'right top') return corner;
      if (d === 'bottom right') return 180 - corner;
      if (d === 'bottom left') return 180 + corner;
      if (d === 'left top') return 360 - corner;
      return 180; // CSS default direction: to bottom
    }
    /** CSS angle (0 = to top, clockwise) over an image of sx*W x sy*H placed at
     *  the box origin (background-position 0 0) -> Figma's gradientTransform,
     *  which maps the node's normalized space onto gradient space (the gradient
     *  runs along x from 0 to 1). The second row only keeps it invertible. */
    function linearGradientTransform(angleDeg, W, H, sx, sy) {
      const r = angleDeg * Math.PI / 180;
      const s = Math.sin(r), c = Math.cos(r);
      const Wi = W * sx, Hi = H * sy;
      const L = Math.abs(Wi * s) + Math.abs(Hi * c) || 1;
      const a = W * s / L, b = -H * c / L;
      const tx = 0.5 - (Wi * s / 2 - Hi * c / 2) / L;
      return { transform: [[a, b, tx], [-b, a, 0.5 - (a - b) / 2]], lengthPx: L };
    }
    async function gradientPaintOf(g, W, H, label) {
      const type = String(g.type || '');
      const base = type.replace(/^repeating-/, '');
      if (base !== type) misses.add('gradient-repeat-drawn-once:' + label);
      const sc = bgSizeScale(g.size, W, H);
      const sx = sc[0], sy = sc[1];
      if (sx < 1 || sy < 1) misses.add('gradient-tile-repeats:' + label);
      let gradientType = null;
      let transform = null;
      let lengthPx = 0;
      if (base === 'linear-gradient') {
        gradientType = 'GRADIENT_LINEAR';
        const lt = linearGradientTransform(cssGradientAngle(g, W, H), W, H, sx, sy);
        transform = lt.transform;
        lengthPx = lt.lengthPx;
      } else if (base === 'radial-gradient') {
        gradientType = 'GRADIENT_RADIAL';
        const shape = String(g.shape || '').trim();
        if (shape && !/^(ellipse)?\s*(farthest-corner)?\s*(at\s+(center|50%\s+50%))?$/.test(shape)) misses.add('gradient-radial-shape-approximated:' + label + ':' + shape);
        // ellipse farthest-corner at center: radii sqrt(2) * half the image box.
        const k = Math.SQRT1_2;
        transform = [[k / sx, 0, 0.5 - k / 2], [0, k / sy, 0.5 - k / 2]];
        lengthPx = Math.SQRT2 * Math.max(W * sx, H * sy) / 2;
      } else {
        misses.add('gradient-type-unsupported:' + type + ':' + label);
        return null;
      }
      const raw = g.stops || [];
      const pos = raw.map((st) => (typeof st.pos === 'number' ? st.pos
        : (st.posCss && /px$/.test(st.posCss) && lengthPx > 0 ? parseFloat(st.posCss) / lengthPx : null)));
      if (pos.length && pos[0] === null) pos[0] = 0;
      if (pos.length > 1 && pos[pos.length - 1] === null) pos[pos.length - 1] = 1;
      for (let i = 1; i < pos.length - 1; i++) {
        if (pos[i] !== null) continue;
        let j = i;
        while (pos[j] === null) j++;
        for (let k2 = i; k2 < j; k2++) pos[k2] = pos[i - 1] + (pos[j] - pos[i - 1]) * (k2 - i + 1) / (j - i + 1);
        i = j;
      }
      for (let i = 1; i < pos.length; i++) if (pos[i] < pos[i - 1]) pos[i] = pos[i - 1];
      const stops = [];
      for (let i = 0; i < raw.length; i++) {
        const st = raw[i];
        let color = null;
        let alias = null;
        if (st.figma) {
          const vv = V[st.figma];
          if (vv) {
            const val = await rawOf(vv);
            if (val && val.r !== undefined) {
              color = { r: val.r, g: val.g, b: val.b, a: val.a === undefined ? 1 : val.a };
              alias = figma.variables.createVariableAlias(vv);
            }
          } else misses.add(st.figma);
        }
        if (!color && st.color) color = cssRgba(st.color);
        if (!color) { misses.add('gradient-stop-unresolved:' + label + ':' + i); return null; }
        const stop = { position: Math.min(1, Math.max(0, pos[i])), color: color };
        if (alias) stop.boundVariables = { color: alias };
        stops.push(stop);
      }
      if (stops.length < 2) { misses.add('gradient-too-few-stops:' + label); return null; }
      return { type: gradientType, gradientTransform: transform, gradientStops: stops, visible: true, opacity: 1, blendMode: 'NORMAL' };
    }
    async function applyGradients(node, grads, box, label) {
      if (!Array.isArray(grads) || !grads.length) return false;
      const W = box && box.w >= 1 ? box.w : Math.max(node.width || 1, 1);
      const H = box && box.h >= 1 ? box.h : Math.max(node.height || 1, 1);
      const ordered = grads.map((g, i) => ({ g: g, i: i }))
        .sort((x, y) => (typeof y.g.layer === 'number' ? y.g.layer : y.i) - (typeof x.g.layer === 'number' ? x.g.layer : x.i));
      const paints = [];
      for (const o of ordered) { const p = await gradientPaintOf(o.g, W, H, label); if (p) paints.push(p); }
      if (!paints.length) return false;
      const below = Array.isArray(node.fills) ? node.fills.filter((p) => p.type === 'SOLID') : [];
      try { node.fills = below.concat(paints); }
      catch (e) {
        // A plugin API without gradient-stop variable binding refuses the
        // boundVariables key: draw the resolved colours and NAME the gap.
        try {
          node.fills = below.concat(paints.map((p) => ({ ...p, gradientStops: p.gradientStops.map((s) => ({ position: s.position, color: s.color })) })));
          misses.add('gradient-stop-binding-unsupported:' + label);
        } catch (e2) { misses.add('gradient-fill-failed:' + label); return false; }
      }
      // Read the binding back: a binding the API silently drops must never pass
      // as bound (plugin-snippets.mjs records the same trap for bindNum).
      try {
        const back = (node.fills || []).filter((p) => String(p.type).indexOf('GRADIENT') === 0);
        let wanted = 0, got = 0;
        paints.forEach((p, pi) => p.gradientStops.forEach((s, si) => {
          if (!s.boundVariables) return;
          wanted++;
          const bs = back[pi] && back[pi].gradientStops && back[pi].gradientStops[si];
          if (bs && bs.boundVariables && bs.boundVariables.color) got++;
        }));
        if (wanted && got < wanted) misses.add('gradient-stop-binding-dropped:' + label + ':' + got + '/' + wanted);
      } catch (e) { /* read-back is best-effort */ }
      return true;
    }

    // G8 — PER-CORNER RADIUS. Each corner binds its own longhand token (the
    // dropdown header row is r r 0 0); only a node that names no longhand at
    // all takes the shorthand on every corner.
    var CORNER_FIELDS = [['topLeftRadius', 'border-top-left-radius'], ['topRightRadius', 'border-top-right-radius'], ['bottomRightRadius', 'border-bottom-right-radius'], ['bottomLeftRadius', 'border-bottom-left-radius']];
    function bindCorners(node, t2) {
      const perCorner = CORNER_FIELDS.some((cf) => t2[cf[1]]);
      let any = false;
      for (const cf of CORNER_FIELDS) {
        const name = perCorner ? t2[cf[1]] : t2['border-radius'];
        if (name) { bindNum(node, cf[0], name); any = true; }
      }
      return any;
    }

    // STROKE WEIGHT TOKENS (2026-11-29, gen-al-dropdown-panel). The measurement
    // folds every per-side and logical border onto ONE representative width
    // (measure-lib expand(): the border-width shorthand, else border-top-width)
    // and records the drawn width of each side as bw4. The stroke sites set
    // those widths as literals, and assigning a literal clears a binding, so a
    // 1px border read as a bare 1, never as theme/border/width/@ (the older
    // strokeWeight bind reads only border-width, which most bordered nodes do
    // not carry). Each DRAWN side binds the representative width variable when
    // that variable resolves to the side's measured width, so the bind never
    // moves geometry. A drawn side of another width keeps its literal (no token
    // was measured for that side): the drawing is exact and only the reference
    // is unknown, so it is LISTED in the run result rather than failing the run.
    // A bind that does not stick is named. Call AFTER the literal side weights.
    var STROKE_SIDE_FIELDS = ['strokeTopWeight', 'strokeRightWeight', 'strokeBottomWeight', 'strokeLeftWeight'];
    var STROKE_WEIGHT_LITERAL_SIDES = [];
    async function bindStrokeWeights(node, t2, bw4, label) {
      const name = t2['border-width'] || t2['border-top-width'];
      if (!name || !Array.isArray(bw4)) return;
      const vv = V[name];
      if (!vv) { misses.add(name); return; }
      const val = vv.resolvedType === 'FLOAT' ? await rawOf(vv) : null;
      for (let i = 0; i < 4; i++) {
        const w = Number(bw4[i]) || 0;
        if (w <= 0) continue;
        const field = STROKE_SIDE_FIELDS[i];
        if (typeof val !== 'number' || Math.abs(val - w) > 0.01) {
          STROKE_WEIGHT_LITERAL_SIDES.push(label + ':' + field + '=' + w + ':' + name + '=' + val);
          continue;
        }
        try { node.setBoundVariable(field, vv); } catch (e) { /* read back below */ }
        const bv = node.boundVariables && node.boundVariables[field];
        if (!bv || bv.id !== vv.id) misses.add('stroke-weight-binding-dropped:' + label + ':' + field + ':' + name);
      }
    }
    // TRANSPARENT BORDER (2026-11-30, gen-al-accordion-panel). A drawn border
    // width (bw4) with a width token and NO colour token is CSS's space-
    // reserving transparent border (accordion-panel scss '.al-is-last {
    // border-color: transparent }'; chip secondary): every such node in
    // spec-light measures bc rgba(0,0,0,0). Without a stroke the border's
    // pixels vanish from layout (the last panel drew 56 against a measured
    // 57). Keep the weights on a zero-opacity, unbound stroke; LISTED in the
    // run result, never silent.
    var TRANSPARENT_STROKE_NODES = [];
    async function applyTransparentBorder(node, t2, bw4, label) {
      if (!Array.isArray(bw4) || !bw4.some((w) => w > 0)) return false;
      if (t2['border-color'] || t2['border-top-color']) return false;
      if (!(t2['border-width'] || t2['border-top-width'])) return false;
      node.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0 }];
      node.strokeAlign = 'INSIDE';
      [node.strokeTopWeight, node.strokeRightWeight, node.strokeBottomWeight, node.strokeLeftWeight] = bw4;
      node.strokesIncludedInLayout = true;
      await bindStrokeWeights(node, t2, bw4, label);
      TRANSPARENT_STROKE_NODES.push(label + ':' + bw4.join('/'));
      return true;
    }

    // ROOT SIZE TOKEN (FIGMA-CLEANLINESS rule 8). pinned must be exactly
    // true (rootWidth/rootHeight: the MEASURED box); a curated number is not
    // the token's size. Read back, because bindNum's catch swallows a bind
    // that throws (plugin-snippets.mjs KNOWN GAP).
    async function bindRootSize(node, field, pinned, tokenName, measured, variantName) {
      if (pinned !== true || !tokenName || !(measured >= 1)) return;
      const vv = V[tokenName];
      if (!vv) { misses.add(tokenName); return; }
      const val = vv.resolvedType === 'FLOAT' ? await rawOf(vv) : null;
      if (typeof val !== 'number' || Math.abs(val - measured) > 0.5) {
        misses.add('root-size-token-mismatch:' + field + ':' + tokenName + '=' + val + ':measured=' + measured + ':' + variantName);
        return;
      }
      try { node.setBoundVariable(field, vv); } catch (e) { /* read back below */ }
      const bv = node.boundVariables && node.boundVariables[field];
      if (!bv || bv.id !== vv.id) misses.add('root-size-binding-dropped:' + field + ':' + tokenName + ':' + variantName);
    }

    // G4 — INLINE SVG AS VECTORS (FIGMA-CLEANLINESS rule 11: an SVG in code is
    // a shape in Figma, never a screenshot). Each measured shape is imported on
    // its own through figma.createNodeFromSvg, so the shape-to-vector mapping
    // is exact, and its vectors move into one host frame of the measured box
    // (every import shares the viewBox, so their positions agree). Each
    // vector's fill/stroke then binds the token variable the shape's paint
    // resolved to; a measured colour is only the fallback when none maps.
    const SVG_VECTOR_TYPES = ['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'ELLIPSE', 'POLYGON', 'RECTANGLE'];
    function svgAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function shapeSvgMarkup(fact, shape, w, h) {
      const attrs = ['d="' + svgAttr(shape.d) + '"', 'fill="' + (shape.fill ? '#000000' : 'none') + '"'];
      if (shape.fillRule) attrs.push('fill-rule="' + svgAttr(shape.fillRule) + '"');
      if (shape.stroke) {
        attrs.push('stroke="#000000"');
        if (typeof shape.strokeWidth === 'number') attrs.push('stroke-width="' + shape.strokeWidth + '"');
        if (shape.linecap) attrs.push('stroke-linecap="' + svgAttr(shape.linecap) + '"');
        if (shape.linejoin) attrs.push('stroke-linejoin="' + svgAttr(shape.linejoin) + '"');
      }
      if (Array.isArray(shape.matrix) && shape.matrix.length === 6) attrs.push('transform="matrix(' + shape.matrix.join(' ') + ')"');
      const vb = fact.viewBox ? ' viewBox="' + svgAttr(fact.viewBox) + '"' : '';
      const par = fact.preserveAspectRatio ? ' preserveAspectRatio="' + svgAttr(fact.preserveAspectRatio) + '"' : '';
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '"' + vb + par + '><path ' + attrs.join(' ') + '/></svg>';
    }
    async function svgPaint(p) {
      if (!p) return null;
      if (p.figma) return await boundSolid(p.figma);
      if (p.color) return cssSolid(p.color);
      return null;
    }
    async function buildSvgVectors(child, parent) {
      const fact = child.svg || {};
      const w = child.box ? child.box.w : 0;
      const h = child.box ? child.box.h : 0;
      const label = child.cls ? String(child.cls).split(/\s+/)[0] : (child.tag || 'svg');
      if (!(w >= 1 && h >= 1)) return null; // nothing measured to draw into
      for (const u of fact.unsupported || []) misses.add('svg-element-unsupported:' + label + ':' + u);
      const host = figma.createFrame();
      host.name = label;
      parent.appendChild(host);
      host.fills = [];
      host.clipsContent = false;
      host.resize(w, h);
      const shapes = fact.shapes || [];
      let drawn = 0;
      for (let si = 0; si < shapes.length; si++) {
        const shape = shapes[si];
        let sv = null;
        try { sv = figma.createNodeFromSvg(shapeSvgMarkup(fact, shape, w, h)); }
        catch (e) { misses.add('svg-shape-import-failed:' + label + ':' + si); continue; }
        // The import wrapper carries its own fill (trap 6); it is discarded
        // below, but clear it first so nothing of it can leak.
        try { sv.fills = []; } catch (e) { /* not a frame */ }
        let fillPaint = await svgPaint(shape.fill);
        const strokePaint = await svgPaint(shape.stroke);
        if (shape.fill && !fillPaint) misses.add('svg-fill-unresolved:' + label + ':' + si);
        if (shape.stroke && !strokePaint) misses.add('svg-stroke-unresolved:' + label + ':' + si);
        if (fillPaint && typeof shape.fillOpacity === 'number') fillPaint = { ...fillPaint, opacity: (fillPaint.opacity === undefined ? 1 : fillPaint.opacity) * shape.fillOpacity };
        const vecs = sv.findAll((n) => SVG_VECTOR_TYPES.indexOf(n.type) !== -1);
        for (const vn of vecs) {
          try {
            vn.fills = fillPaint ? [fillPaint] : [];
            if (shape.stroke) vn.strokes = strokePaint ? [strokePaint] : [];
            // An ANIMATED shape's opacity is a moment of the animation and was
            // never recorded; a static one keeps its measured opacity.
            if (typeof shape.opacity === 'number' && !shape.animation) vn.opacity = shape.opacity;
            // A variable-bound paint does not keep its own opacity, so a fill-only
            // shape carries its fill-opacity on the node.
            if (!shape.stroke && typeof shape.fillOpacity === 'number' && !shape.animation) vn.opacity = shape.fillOpacity * (typeof shape.opacity === 'number' ? shape.opacity : 1);
            vn.name = shapes.length > 1 ? shape.tag + ' ' + (si + 1) : shape.tag;
          } catch (e) { misses.add('svg-shape-paint-failed:' + label + ':' + si); }
        }
        if (!vecs.length) misses.add('svg-shape-empty:' + label + ':' + si);
        // Every import shares the host's size and viewBox, so a vector's LOCAL
        // position inside its import is its position inside the host. Pinned
        // explicitly, so the result never depends on how reparenting treats
        // coordinates.
        for (const kid of [...sv.children]) {
          const kx = kid.x;
          const ky = kid.y;
          host.appendChild(kid);
          try { kid.x = kx; kid.y = ky; } catch (e) { /* locked geometry */ }
        }
        sv.remove();
        drawn += vecs.length;
      }
      // TEXT runs (axis ticks, category and value labels) sit at their measured
      // boxes. 'Literal:' names keep the Text property off them (trap 7).
      for (const run of fact.texts || []) {
        const tn = figma.createText();
        tn.name = 'Literal: ' + String(run.text).slice(0, 24);
        tn.fontName = await fontFam(run.ffCss, weightStyleFromCss(run.fwCss) || 'Regular');
        tn.characters = run.text;
        if (run.fsPx) tn.fontSize = run.fsPx;
        host.appendChild(tn);
        const paint = await svgPaint(run.fill);
        if (paint) tn.fills = [paint]; else misses.add('svg-text-fill-unresolved:' + label);
        // Keep the run's centre where the browser put it: Figma's metrics differ by a px or two.
        tn.x = run.x + run.w / 2 - tn.width / 2;
        tn.y = run.y + run.h / 2 - tn.height / 2;
        drawn += 1;
      }
      if (!drawn) { host.remove(); misses.add('svg-nothing-drawn:' + label); return null; }
      return host;
    }

    // G1 — A PAINTED TEXT BOX. A shadow-templated text leaf whose OWN node
    // carries box facts (fill, a visible border, radius, padding, size,
    // gradient, shadow) is a box with text in it — the stepper counter, a
    // table cell, the time list's heading and slots, a kbd hint. Drawn as bare
    // TEXT it lost its whole box. It is PROMOTED here into a container holding
    // one synthetic text child, so the ordinary container path draws the box
    // (paint, padding, sizing rules) and the ordinary text path draws the text.
    // A synthetic SLOTTED copy (measure-lib describes slotted text with its
    // parent's own tag, class and tokens) is never promoted: its box facts are
    // the parent's, which the parent frame already draws. Box facts are read
    // across every state's overrides for that path, so all variants share one
    // structure (a hover-only fill still makes a box in Default).
    // The page lane keeps its own padding-wrapper rule: verify-figma pairs its
    // nodes positionally and was tuned against it.
    const BOX_FACT_KEYS = ['background-color', 'border-radius', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'box-shadow', 'width', 'height', 'min-width', 'min-height', 'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left'];
    const TEXT_TOKEN_KEYS = ['color', 'font-weight', 'font-size', 'font-family', 'line-height', 'letter-spacing', 'text-transform'];
    const STATE_TOKENS_BY_PATH = {};
    for (const stName of Object.keys(OPS.stateOverrides || {})) {
      for (const pth of Object.keys(OPS.stateOverrides[stName] || {})) {
        STATE_TOKENS_BY_PATH[pth] = Object.assign(STATE_TOKENS_BY_PATH[pth] || {}, OPS.stateOverrides[stName][pth]);
      }
    }
    function hasOwnBoxFacts(n, t2) {
      if (BOX_FACT_KEYS.some((k) => t2[k])) return true;
      if ((t2['border-color'] || t2['border-top-color']) && Array.isArray(n.bw4) && n.bw4.some((bw) => bw > 0)) return true;
      return !!((n.gradients && n.gradients.length) || (n.shadow && n.shadow.length));
    }
    /** TEXT LAYER NAME (2026-11-30, gen-fixes): what the text IS in code, so a
     *  designer or an AI reading the layers sees value / label / delta, never
     *  'Label' on every text. First match wins: the prop it renders (contract
     *  renders.prop), the named slot it fills (renders.slot), its own BEM element
     *  (al-c-stat__value: 'value') or block (al-c-range-prefix-text, al-c-badge),
     *  then its parent's (a classless span takes its container's name), the tag.
     *  The Text property is wired by copy, never by layer name, so this changes
     *  no wiring. */
    function textLayerName(n, parentNode) {
      if (n.renders && n.renders.prop) return n.renders.prop;
      if (n.renders && n.renders.slot) return n.renders.slot;
      const bem = function (x, elementOnly) {
        const toks = String((x && x.cls) || '').split(/\s+/);
        for (const c of toks) { const m = /^al-c-[a-z0-9-]+__([a-z0-9-]+)$/.exec(c); if (m) return m[1]; }
        if (elementOnly) return null;
        for (const c of toks) { const m = /^al-c-([a-z0-9-]+)$/.exec(c); if (m) return m[1]; }
        return null;
      };
      return bem(n, true) || bem(n, false) || bem(parentNode, true) || bem(parentNode, false) || String(n.tag || 'text');
    }
    function promoteTextBox(n, t2) {
      const textTokens = {};
      for (const k of TEXT_TOKEN_KEYS) if (t2[k]) textTokens[k] = t2[k];
      const textChild = { tag: n.tag, cls: n.cls || null, text: n.text, layout: null, tokens: textTokens, children: [] };
      for (const k of ['fsPx', 'lhPx', 'ffCss', 'fwCss', 'runs', 'renders', 'textCase']) if (n[k] !== undefined) textChild[k] = n[k];
      if (n.layout && n.layout.textAlign) textChild.textAlign = n.layout.textAlign;
      const promoted = Object.assign({}, n, { children: [textChild], __textBox: true });
      delete promoted.text;
      return promoted;
    }
    /** TEXT FACTS (2026-11-30, gen-al-calendar): the contract's inherited
     *  text-align and text-transform on a text node. textCase is applied
     *  AFTER the style link pass: the link matches case too, and the file has
     *  no uppercase styles, so a cased node stayed unlinked. */
    const TEXT_CASED = [];
    function applyTextFacts(tn, n) {
      const ta = n.textAlign || (n.layout && n.layout.textAlign);
      try { if (ta) tn.textAlignHorizontal = ta === 'center' ? 'CENTER' : 'RIGHT'; } catch (e) { misses.add('text-align-failed:' + tn.name); }
      if (n.textCase) TEXT_CASED.push([tn, n.textCase]);
    }
    /** Container side: inline-level children follow text-align along the
     *  inline axis; a button centres them on the block axis. Flex and grid
     *  boxes never carry these facts. */
    function applyFlowAlign(f, layout) {
      if (!layout || !f.layoutMode || f.layoutMode === 'NONE') return;
      const v = f.layoutMode === 'VERTICAL';
      if (layout.textAlign) {
        const al = layout.textAlign === 'center' ? 'CENTER' : 'MAX';
        if (v) f.counterAxisAlignItems = al; else f.primaryAxisAlignItems = al;
      }
      if (layout.blockCenter) {
        if (v) f.primaryAxisAlignItems = 'CENTER'; else f.counterAxisAlignItems = 'CENTER';
      }
    }
    /** Never smaller than the measured box: a box sized by CSS (the 32px
     *  counter, a table column's width) outgrows its content in the browser,
     *  and hug alone would shrink it to the content. A dimension the frame
     *  already FILLs is left alone, and so is one within font-metric noise of
     *  the box (2px, or 10% of the hugged size): a box that merely hugs its
     *  text in CSS must KEEP hug (FIGMA-CLEANLINESS rule 7) even where
     *  Figma's text metrics come out a pixel short of Chromium's. A box this
     *  fixes stops clipping (rule 6: heights are never clipped; CSS overflow
     *  is visible by default). */
    function growToBox(f, box) {
      if (!box) return;
      try {
        const hz = f.layoutSizingHorizontal;
        const vt = f.layoutSizingVertical;
        const w0 = f.width;
        const h0 = f.height;
        const needW = hz !== 'FILL' && box.w >= 1 && box.w - w0 > Math.max(2, 0.1 * w0);
        const needH = vt !== 'FILL' && box.h >= 1 && box.h - h0 > Math.max(2, 0.1 * h0);
        if (!needW && !needH) return;
        f.resize(needW ? box.w : w0, needH ? box.h : h0);
        // resize() fixes BOTH axes; put back the one that did not need to grow.
        f.layoutSizingHorizontal = needW ? 'FIXED' : hz;
        f.layoutSizingVertical = needH ? 'FIXED' : vt;
        f.clipsContent = false;
      } catch (e) { misses.add('box-size-failed:' + f.name); }
    }
    /** Visible paint of a node's OWN box: a fill, a border that has width, or
     *  a gradient (the same facts the container path paints). */
    function hasVisibleBoxPaint(n, t2) {
      if (t2['background-color'] || (n.gradients && n.gradients.length)) return true;
      return !!((t2['border-color'] || t2['border-top-color']) && Array.isArray(n.bw4) && n.bw4.some((bw) => bw > 0));
    }

    // ── CSS MARGINS -> AUTO LAYOUT (2026-11-29, margin-rule) ──────────────
    // The contract carries each in-flow box's MEASURED margin (layout.margin,
    // [top, right, bottom, left] px; measure-lib.js marginFacts) and its token
    // per side (tokens 'margin-top' ...). Auto layout has no margins, so a
    // parent's margins are translated once, before its children are built:
    //   1. SPACING. Equal spacing between every pair of in-flow siblings on the
    //      parent's main axis (the previous box's trailing margin plus this
    //      one's leading margin, or the two COLLAPSED in block flow) becomes the
    //      parent's itemSpacing, when the parent has no spacing of its own;
    //      bound to the token when one side with that token carries every pair.
    //   2. EDGES. A first child's leading / last child's trailing main-axis
    //      margin, and a cross-axis margin every in-flow child shares, become
    //      the parent's padding on that side when it has none. That is exact in
    //      auto layout: padding and margin both sit inside the parent's box.
    //   3. THE REST become the child's own padding when it is an auto-layout
    //      frame that paints nothing in any state, is not FIXED on that axis
    //      and has no padding there; otherwise the padding of a transparent
    //      '<name> margin' wrapper frame that takes the child's place (the CSS
    //      margin box, exactly). Never absolute positioning.
    // A bound token is read back: one whose Figma value is not the measured px
    // is unbound and the px kept (named). Auto on both cross-axis sides is CSS
    // cross-axis centring: the wrapper fills the cross axis and centres the
    // child. A one-sided auto margin (free space, not a spacing value), a
    // negative margin (no padding equivalent) and a block child's edge margin
    // that may collapse THROUGH its parent are NAMED. A
    // derived layout.insetStart / insetBlockStart (emit-contracts reads it off
    // the geometry) that this parent's margins explain exactly is superseded,
    // so the space is drawn once; one they do not explain keeps the geometry
    // path and the mismatch is named. The page lane recovers its own spacing.
    // NOTE: no backticks anywhere in this template (trap 3).
    const MARGIN_SIDES = ['top', 'right', 'bottom', 'left'];
    const PAD_OF_SIDE = { top: 'paddingTop', right: 'paddingRight', bottom: 'paddingBottom', left: 'paddingLeft' };
    // Block flow, where vertical margins between siblings collapse (CSS 2.2
    // 8.3.1); flex, grid and table-cell parents never collapse them.
    const COLLAPSING_DISPLAYS = ['block', 'list-item'];
    function marginNameOf(k) {
      return k.component || (k.cls ? String(k.cls).split(/\s+/)[0] : k.tag);
    }
    function marginSidesOf(k) {
      const m = k && k.layout && k.layout.margin;
      if (!Array.isArray(m) || m.length !== 4) return null;
      const auto = k.layout.marginAuto || [];
      const toks = k.tokens || {};
      const out = {};
      for (let i = 0; i < 4; i++) {
        const s = MARGIN_SIDES[i];
        const px = Number(m[i]) || 0;
        out[s] = { side: s, px: px, v: toks['margin-' + s] || null, auto: auto.indexOf(s) !== -1, done: px === 0, name: marginNameOf(k) };
      }
      return out;
    }
    function collapseMargins(a, b) {
      if (a >= 0 && b >= 0) return Math.max(a, b);
      if (a <= 0 && b <= 0) return Math.min(a, b);
      return a + b;
    }
    function padFree(n, s) {
      const f = PAD_OF_SIDE[s];
      try { return !(n.boundVariables && n.boundVariables[f]) && Math.abs(n[f] || 0) < 0.01; } catch (e) { return false; }
    }
    /** Bind a numeric field to a margin's token when the field is free (the
     *  value IS the token), checking the bound value is the measured px;
     *  otherwise add the px. Returns true when the token is bound. */
    function bindMarginPx(n, field, ms, free) {
      if (ms.v && free && bindNum(n, field, ms.v)) {
        if (Math.abs((n[field] || 0) - ms.px) <= 0.5) return true;
        try { n.setBoundVariable(field, null); } catch (e) { /* leave the literal below */ }
        misses.add('margin-token-value-mismatch:' + ms.name + ':' + ms.side + ':' + ms.v);
        n[field] = ms.px;
        return false;
      }
      n[field] = (free ? 0 : (n[field] || 0)) + ms.px;
      return false;
    }
    /** The margin plan of one parent (see the block comment above): applies
     *  SPACING and EDGES to the parent now, returns the per-child residuals for
     *  applyMarginResiduals and the derived insets the margins supersede. */
    function planMargins(node, parent, kids) {
      const plan = { residual: {}, supersede: {}, center: {} };
      if (OPS.anatomySource === 'measured-page') return plan;
      const flow = [];
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (!k || k.absPos || (k.box && k.box.w <= 2 && k.box.h <= 2)) continue;
        flow.push({ i: i, k: k, m: marginSidesOf(k), name: marginNameOf(k) });
      }
      if (!flow.some((f) => f.m)) return plan;
      const axis = parent.layoutMode;
      if (axis !== 'HORIZONTAL' && axis !== 'VERTICAL') {
        for (const f of flow) if (f.m) misses.add('margin-unexpressed:' + f.name + ':parent-has-no-auto-layout');
        return plan;
      }
      const H = axis === 'HORIZONTAL';
      const S = H ? 'left' : 'top';
      const E = H ? 'right' : 'bottom';
      const CROSS = H ? ['top', 'bottom'] : ['left', 'right'];
      const display = node && node.layout ? node.layout.display : null;
      const collapses = !H && COLLAPSING_DISPLAYS.indexOf(display) !== -1;
      const NONE = { side: '', px: 0, v: null, auto: false, done: true, name: '' };
      const sideOf = (f, s) => (f && f.m ? f.m[s] : NONE);
      const pairPx = (a, b) => (collapses ? collapseMargins(a.px, b.px) : a.px + b.px);
      // 0. Derived insets (geometry) these margins explain are superseded.
      let topInside = false;
      for (let j = 0; j < flow.length; j++) {
        const f = flow[j];
        const prev = j > 0 ? flow[j - 1] : null;
        const L = f.k.layout || {};
        const checks = [];
        if (L.insetStart) checks.push(['insetStart', L.insetStart, H && prev ? [sideOf(prev, 'right'), sideOf(f, 'left')] : [sideOf(f, 'left')]]);
        if (L.insetBlockStart) checks.push(['insetBlockStart', L.insetBlockStart, !H && prev ? [sideOf(prev, 'bottom'), sideOf(f, 'top')] : [sideOf(f, 'top')]]);
        for (const c of checks) {
          const sides = c[2];
          const expected = sides.length === 2 ? pairPx(sides[0], sides[1]) : sides[0].px;
          const plain = sides.every((x) => !x.auto && x.px >= 0);
          if (plain && Math.abs(expected - c[1]) <= 0.5) {
            plan.supersede[f.i + ':' + c[0]] = true;
            if (j === 0 && c[0] === 'insetBlockStart') topInside = true;
          } else {
            // The geometry path draws this space: the margin sides it covers
            // are consumed so nothing is drawn twice.
            for (const x of sides) x.done = true;
            if (plain) misses.add('margin-inset-mismatch:' + f.name + ':' + c[0] + ':' + c[1] + 'vs' + Math.round(expected * 10) / 10);
          }
        }
      }
      // 1. SPACING: every sibling pair equal -> the parent's itemSpacing.
      let spaced = true;
      try { spaced = !!(parent.boundVariables && parent.boundVariables.itemSpacing) || Math.abs(parent.itemSpacing || 0) > 0.01; } catch (e) { spaced = true; }
      // (Figma ignores itemSpacing under SPACE_BETWEEN; a wrapping row's
      // margins also space its lines: both keep the per-child path.)
      if (!spaced && parent.layoutWrap !== 'WRAP' && parent.primaryAxisAlignItems !== 'SPACE_BETWEEN' && flow.length >= 2) {
        const pairs = [];
        let ok = true;
        for (let j = 1; j < flow.length; j++) {
          const a = sideOf(flow[j - 1], E);
          const b = sideOf(flow[j], S);
          if (a.auto || b.auto || (a.done && a.px !== 0) || (b.done && b.px !== 0)) { ok = false; break; }
          let carrier = null;
          if (collapses && a.px >= 0 && b.px >= 0) carrier = b.px >= a.px ? b : a;
          else if (a.px === 0) carrier = b;
          else if (b.px === 0) carrier = a;
          pairs.push({ px: pairPx(a, b), carrier: carrier, a: a, b: b });
        }
        const s0 = ok && pairs.length ? pairs[0].px : 0;
        if (ok && Math.abs(s0) >= 0.5 && pairs.every((p) => Math.abs(p.px - s0) < 0.05)) {
          const v0 = pairs[0].carrier ? pairs[0].carrier.v : null;
          const shared = !!v0 && pairs.every((p) => p.carrier && p.carrier.v === v0);
          bindMarginPx(parent, 'itemSpacing', { side: 'spacing', px: s0, v: shared ? v0 : null, name: flow[0].name }, true);
          for (const p of pairs) { p.a.done = true; p.b.done = true; }
        }
      }
      // Block flow: of two positive margins that meet, the larger is the
      // space; the smaller collapses into it.
      if (collapses) {
        for (let j = 1; j < flow.length; j++) {
          const a = sideOf(flow[j - 1], 'bottom');
          const b = sideOf(flow[j], 'top');
          if (a.done || b.done || a.auto || b.auto || !(a.px > 0 && b.px > 0)) continue;
          if (b.px >= a.px) a.done = true; else b.done = true;
        }
      }
      // A block child's first top / last bottom margin collapses THROUGH a
      // parent with no border or padding on that side (out of its box).
      // Only a border there, or the geometry (topInside), proves it stays in.
      const staysInside = (s) => {
        if (!collapses || (s !== 'top' && s !== 'bottom')) return true;
        const bw = node && Array.isArray(node.bw4) ? node.bw4[s === 'top' ? 0 : 2] : 0;
        return bw > 0 || (s === 'top' && topInside);
      };
      // 2. EDGES -> the parent's padding where it has none.
      const toParent = (s, sides) => {
        const m0 = sides[0];
        if (m0.done || m0.auto || !(m0.px > 0) || !padFree(parent, s) || !staysInside(s)) return;
        bindMarginPx(parent, PAD_OF_SIDE[s], m0, true);
        for (const x of sides) x.done = true;
      };
      const first = flow[0];
      const last = flow[flow.length - 1];
      if (first.m) toParent(S, [first.m[S]]);
      if (last.m) toParent(E, [last.m[E]]);
      for (const s of CROSS) {
        const sides = flow.map((f) => sideOf(f, s));
        const m0 = sides[0];
        if (m0.done || !(m0.px > 0)) continue;
        if (sides.every((x) => !x.done && !x.auto && Math.abs(x.px - m0.px) < 0.05 && x.v === m0.v)) toParent(s, sides);
      }
      // 3. THE REST, per child (applied after the child is built). Auto on
      // BOTH cross-axis sides is CSS cross-axis centring (al-stepper-item's
      // connector line, margin-block: auto in its row): the child's wrapper
      // fills the parent's cross axis and centres it. One-sided auto (a push
      // to the end) has no auto-layout equivalent per child and is named.
      for (let j = 0; j < flow.length; j++) {
        const f = flow[j];
        if (!f.m) continue;
        const res = {};
        let any = false;
        const c0 = f.m[CROSS[0]];
        const c1 = f.m[CROSS[1]];
        if (c0.auto && c1.auto && !c0.done && !c1.done) {
          c0.done = true;
          c1.done = true;
          plan.center[f.i] = true;
          any = true;
        }
        for (const s of MARGIN_SIDES) {
          const x = f.m[s];
          if (x.done) continue;
          x.done = true;
          if (x.auto) { misses.add('margin-auto-unexpressed:' + f.name + ':' + s); continue; }
          if (x.px < 0) { misses.add('margin-negative-unexpressed:' + f.name + ':' + s + ':' + x.px); continue; }
          const edge = (s === 'top' && j === 0) || (s === 'bottom' && j === flow.length - 1);
          if (edge && padFree(parent, s) && !staysInside(s)) { misses.add('margin-may-collapse-through:' + f.name + ':' + s + ':' + x.px); continue; }
          res[s] = x;
          any = true;
        }
        if (any) plan.residual[f.i] = res;
      }
      return plan;
    }
    /** Step 3 of the margin plan, once the parent's children are built:
     *  builtFrom[ci] is the parent's child count before child ci was built. */
    function applyMarginResiduals(plan, parent, kids, path, builtFrom, builtEnd) {
      for (const key of Object.keys(plan.residual)) {
        const ci = Number(key);
        const res = plan.residual[ci];
        const child = kids[ci];
        const name = marginNameOf(child);
        let end = builtEnd;
        for (let x = ci + 1; x < kids.length; x++) if (typeof builtFrom[x] === 'number') { end = builtFrom[x]; break; }
        const built = [];
        for (let x = builtFrom[ci]; x < end; x++) {
          const n0 = parent.children[x];
          if (n0 && n0.layoutPositioning !== 'ABSOLUTE') built.push(n0);
        }
        if (built.length !== 1) { misses.add('margin-unexpressed:' + name + ':' + (built.length ? 'built-as-' + built.length + '-nodes' : 'not-built')); continue; }
        const n = built[0];
        const sides = Object.keys(res);
        const center = !!plan.center[ci];
        const tAll = Object.assign({}, child.tokens || {}, STATE_TOKENS_BY_PATH[(path || '0') + '.' + ci] || {});
        const paints = hasVisibleBoxPaint(child, tAll) || !!(tAll['box-shadow'] || tAll['outline-color']
          || (child.shadow && child.shadow.length) || child.imgB64 || child.imgRef || child.bgCss || child.bcCss);
        let notFixed = true;
        for (const s of sides) {
          try { if (n[s === 'left' || s === 'right' ? 'layoutSizingHorizontal' : 'layoutSizingVertical'] === 'FIXED') notFixed = false; } catch (e) { notFixed = false; }
        }
        if (!center && n.type === 'FRAME' && (n.layoutMode === 'HORIZONTAL' || n.layoutMode === 'VERTICAL') && !paints && !child.spacer
          && notFixed && sides.every((s) => padFree(n, s))) {
          for (const s of sides) bindMarginPx(n, PAD_OF_SIDE[s], res[s], true);
          continue;
        }
        try {
          const w = figma.createFrame();
          w.name = name + ' margin';
          w.fills = [];
          w.clipsContent = false;
          w.layoutMode = parent.layoutMode === 'HORIZONTAL' ? 'HORIZONTAL' : 'VERTICAL';
          w.primaryAxisSizingMode = 'AUTO';
          w.counterAxisSizingMode = 'AUTO';
          let hz = 'HUG';
          let vt = 'HUG';
          try { hz = n.layoutSizingHorizontal; vt = n.layoutSizingVertical; } catch (e) { /* not an auto-layout child */ }
          parent.insertChild(parent.children.indexOf(n), w);
          w.appendChild(n);
          if (hz === 'FILL') { w.layoutSizingHorizontal = 'FILL'; n.layoutSizingHorizontal = 'FILL'; }
          if (vt === 'FILL') { w.layoutSizingVertical = 'FILL'; n.layoutSizingVertical = 'FILL'; }
          if (center) {
            // Auto cross-axis margins: the wrapper spans the parent's cross
            // axis and centres the child on it (the child keeps its size).
            if (parent.layoutMode === 'HORIZONTAL') { w.layoutSizingVertical = 'FILL'; if (vt === 'FILL') n.layoutSizingVertical = 'HUG'; }
            else { w.layoutSizingHorizontal = 'FILL'; if (hz === 'FILL') n.layoutSizingHorizontal = 'HUG'; }
            w.counterAxisAlignItems = 'CENTER';
          }
          for (const s of sides) bindMarginPx(w, PAD_OF_SIDE[s], res[s], true);
        } catch (e) { misses.add('margin-wrap-failed:' + name + ':' + e.message); }
      }
    }

    // Fonts — a contract typically has no font-size/family token (they are
    // inherited, not custom-property-bound, so anatomy never captured one);
    // IBM Plex Sans is the library's own base default (SKILL.md "Known
    // state"); the label's STYLE/SIZE are per-component (figma.gen.json
    // label.fontStyle / label.fontSize).
    const FAMILY = 'IBM Plex Sans';
    const LABEL_FONT_STYLE = ${JSON.stringify(config.label.fontStyle)};
    const LABEL_FONT_SIZE = ${JSON.stringify(config.label.fontSize)};
    // Per-component literal text curation (figma.gen.json textContent:
    // class token -> the literal string the component's own template renders
    // there — e.g. breadcrumbs' separator '/' — verifiable against source,
    // never guessed). Anatomy carries no text content by schema; capturing
    // leaf text in the measurement pass is the eventual generic fix.
    const TEXT_CONTENT = ${JSON.stringify(config.textContent || {})};
    // Per-component glyph curation (figma.gen.json glyphs): CSS-mask-drawn
    // marks copied VERBATIM from the component's own stylesheet (the
    // checkbox check/dash are data-URI SVG masks in checkbox.scss:59-64/188)
    // — rendered as direct vectors colored by the same token the ::before
    // layer binds. Matched by class token + this variant's case-axis values.
    const GLYPHS = ${JSON.stringify(config.glyphs || [])};
    // Nested-icon glyphs (figma.gen.json nestedIconGlyphs): which Phosphor
    // glyph a nested al-icon INSTANCE swaps to, keyed by component tag —
    // source-verifiable (chip.ts imports ALIconClose -> 'x'). Resolved by
    // the same verified-Phosphor scan as slot icons.
    const NESTED_ICON_GLYPHS = ${JSON.stringify(config.nestedIconGlyphs || {})};
    // Nested-instance PROPERTIES (figma.gen.json nestedProps): which properties
    // a placed nested instance is switched to, keyed by component tag. Without
    // it every nested instance renders its set's DEFAULT variant — al-banner's
    // dismiss control came out as a labelled "Button" instead of a bare icon
    // button. Object form applies to every occurrence; ordered array form
    // applies per occurrence in document order (input-stepper's [-][+]).
    const NESTED_PROPS = ${JSON.stringify(config.nestedProps || {})};
    // The icon-only VARIANT axis names (conventions.mjs ICON_ONLY_AXIS_NAMES) —
    // see the BOOLEAN-AXIS / NO-VISIBLE-TEXT rules on nested instances.
    const ICON_ONLY_AXIS_NAMES = ${JSON.stringify(ICON_ONLY_AXIS_NAMES)};
    // Full-bleed root width — see the ROOT_WIDTH block in buildVariant.
    const ROOT_WIDTH = ${JSON.stringify(config.rootWidth === undefined ? null : config.rootWidth)};
    const ROOT_HEIGHT = ${JSON.stringify(config.rootHeight ?? null)};
    const ROOT_ARROW = ${JSON.stringify(config.rootArrow ?? null)};
    let rootFixedWidth = 0;
    /** Resolve a FRIENDLY property name ("Text", "Slot Before", "Variant") to
     * the instance's real key. Figma suffixes non-variant properties with the
     * defining node id ("Text#3538:3669"), and those ids change every time the
     * target set is regenerated — so curation names the property and we look
     * up the suffixed key live. Variant properties carry no suffix. */
    function resolveNestedPropKey(inst, friendly) {
      let keys = [];
      try { keys = Object.keys(inst.componentProperties || {}); } catch (e) { return null; }
      if (keys.indexOf(friendly) !== -1) return friendly;
      for (const k of keys) if (k.split('#')[0] === friendly) return k;
      return null;
    }
    /** A node's own font-weight VARIABLE binding -> the Figma font style.
     * Owner correction (Breadcrumbs walkthrough): text weight is the NODE's
     * fact — badge binds typography/font-weight/bold, breadcrumbs' label is
     * body-lg REGULAR — so walk-path text defaults to Regular unless the
     * node (or the component's own figma.gen.json label.fontStyle, for the
     * pilot recipe) says otherwise. */
    function styleFromWeightVar(name) {
      if (!name) return null;
      const m = String(name).toLowerCase();
      if (m.endsWith('/bold')) return 'Bold';
      if (m.endsWith('/semi-bold') || m.endsWith('/semibold')) return 'SemiBold';
      if (m.endsWith('/medium')) return 'Medium';
      if (m.endsWith('/regular')) return 'Regular';
      return null;
    }
    // PAGE-lane literal-style helpers (hero round 4, learnings note
    // 2026-08-28). cssSolid parses a COMPUTED rgb()/rgba() string into a
    // solid paint (null for transparent — never a black fallback);
    // weightStyleFromCss maps a computed font-weight to a style name for
    // font(), which already degrades through NEAR/pickStyle.
    // REVERSE VARIABLE LOOKUP (owner catch, round 10: "a lot of our
    // components are not using our variables/tokens" — literal colors were
    // baked where a theme variable holds the SAME value). Color variables
    // are indexed by their resolved value in each collection's default mode;
    // cssSolid binds the matching variable instead of baking the hex. A
    // literal with NO matching variable stays literal and is REPORTED
    // (page-lane runs only) as color-unbound — surfacing exactly what the
    // owner caught by eye.
    const COLOR_VAR_BY_RGBA = new Map();
    const rgbaKey = function (c) {
      return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), Math.round((c.a === undefined ? 1 : c.a) * 100)].join(',');
    };
    try {
      const collById = new Map();
      for (const coll of await figma.variables.getLocalVariableCollectionsAsync()) collById.set(coll.id, coll);
      for (const vv of await figma.variables.getLocalVariablesAsync('COLOR')) {
        const coll = collById.get(vv.variableCollectionId);
        if (!coll) continue;
        let val = vv.valuesByMode[coll.defaultModeId];
        if (val && val.type === 'VARIABLE_ALIAS') continue; // target is indexed directly
        if (val && typeof val === 'object' && 'r' in val) {
          const k = rgbaKey(val);
          if (!COLOR_VAR_BY_RGBA.has(k)) COLOR_VAR_BY_RGBA.set(k, vv);
        }
      }
    } catch (e) { /* variables API unavailable — literals stay literal */ }
    function bindColorVar(p, cssForReport) {
      const k = rgbaKey({ r: p.color.r, g: p.color.g, b: p.color.b, a: p.opacity });
      const vv = COLOR_VAR_BY_RGBA.get(k);
      if (vv) {
        try { return figma.variables.setBoundVariableForPaint(p, 'color', vv); }
        catch (e) { /* keep literal */ }
      } else if (OPS.anatomySource === 'measured-page') {
        misses.add('color-unbound:' + cssForReport);
      }
      return p;
    }
    function cssSolid(css) {
      // color(srgb r g b / a) — how Chromium serializes wide-gamut-authored
      // colors (the grid texture's line color arrives this way).
      const cm2 = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/.exec(String(css || ''));
      if (cm2) {
        const a2 = cm2[4] !== undefined ? parseFloat(cm2[4]) : 1;
        if (a2 === 0) return null;
        return bindColorVar({ type: 'SOLID', color: { r: parseFloat(cm2[1]), g: parseFloat(cm2[2]), b: parseFloat(cm2[3]) }, opacity: a2 }, String(css));
      }
      const m2 = /rgba?\(([^)]+)\)/.exec(String(css || ''));
      if (!m2) return null;
      const parts = m2[1].split(',').map(function (s) { return parseFloat(s); });
      if (parts.length < 3 || parts.some(function (n) { return isNaN(n); })) return null;
      const a = parts.length > 3 ? parts[3] : 1;
      if (a === 0) return null;
      return bindColorVar({ type: 'SOLID', color: { r: parts[0] / 255, g: parts[1] / 255, b: parts[2] / 255 }, opacity: a }, String(css));
    }
    function weightStyleFromCss(fw) {
      const n = parseInt(fw, 10);
      if (isNaN(n)) return String(fw).toLowerCase() === 'bold' ? 'Bold' : null;
      if (n >= 700) return 'Bold';
      if (n >= 600) return 'SemiBold';
      if (n >= 500) return 'Medium';
      if (n <= 300) return 'Light';
      return null;
    }
    const FAMILY_STYLES = {};
    for (const fnt of await figma.listAvailableFontsAsync()) {
      (FAMILY_STYLES[fnt.fontName.family] = FAMILY_STYLES[fnt.fontName.family] || []).push(fnt.fontName.style);
    }
    const NEAR = { Bold: ['Bold', 'SemiBold', 'Medium', 'Regular'], Regular: ['Regular', 'Book', 'Medium'] };
    function pickStyle(style) {
      const have = FAMILY_STYLES[FAMILY] || [];
      if (have.indexOf(style) !== -1) return style;
      const chain = NEAR[style] || [style, 'Regular'];
      return chain.filter((s) => have.indexOf(s) !== -1)[0] || have[0] || 'Regular';
    }
    const loadedFonts = new Set();
    async function font(style) {
      const real = pickStyle(style);
      const k = FAMILY + '/' + real;
      if (!loadedFonts.has(k)) {
        try { await figma.loadFontAsync({ family: FAMILY, style: real }); }
        catch (e) { await figma.loadFontAsync({ family: 'Inter', style: 'Regular' }); loadedFonts.add('Inter/Regular'); return { family: 'Inter', style: 'Regular' }; }
        loadedFonts.add(k);
      }
      return { family: FAMILY, style: real };
    }
    // PAGE-lane per-node font family (round 6): the measured family wins
    // when the environment has it; every miss degrades through font() to
    // the library FAMILY, never to a hard failure.
    async function fontFam(family, style) {
      if (!family || family === FAMILY) return font(style);
      const styles = FAMILY_STYLES[family];
      if (!styles) return font(style);
      const real = styles.includes(style) ? style
        : ((NEAR[style] || [style, 'Regular']).find(function (s) { return styles.includes(s); }) || (styles.includes('Regular') ? 'Regular' : styles[0]));
      const k2 = family + '/' + real;
      if (loadedFonts.has(k2)) return { family: family, style: real };
      // NEGATIVE CACHE (2026-08-29): a failed/timed-out load MUST be
      // remembered — without it every mono-heavy text paid the full 3s race
      // again, and the work/tools sections deterministically blew the 30s
      // bridge ceiling on font waits alone.
      if (typeof FAILED_FONTS === 'undefined') { globalThis.FAILED_FONTS = new Set(); }
      if (FAILED_FONTS.has(k2)) return font(style);
      // BOUNDED load (round 6): loadFontAsync can HANG indefinitely for
      // some family/style pairs (same async-hang class as
      // importComponentByKeyAsync — the chips' rewrap font load ate the
      // whole 30s bridge ceiling). Race a 3s timeout; a timeout falls back
      // to the library family and is NAMED in misses, never silent.
      try {
        const ok = await Promise.race([
          figma.loadFontAsync({ family: family, style: real }).then(function () { return true; }),
          new Promise(function (res) { setTimeout(function () { res(false); }, 3000); }),
        ]);
        if (!ok) { misses.add('font-load-timeout:' + family + '/' + real); FAILED_FONTS.add(k2); return font(style); }
        loadedFonts.add(k2);
        return { family: family, style: real };
      } catch (e) { FAILED_FONTS.add(k2); return font(style); }
    }

    // Load an ARBITRARY font pair (one read off an existing text node) with
    // the same cache + bounded race + negative cache that fontFam already
    // has. The rewrap path below used to call loadFontAsync directly, once
    // per font per text node per instance, with none of the three — so a
    // composite whose nested sets actually resolved (al-combobox: Input +
    // Field Note across 2 variants) spent the whole 30s bridge ceiling on
    // repeat font waits and the build died after writing its variants.
    // Same hazard class the comment above records for chips; the fix simply
    // never reached this second call site.
    async function loadFontPair(fnt) {
      const k3 = fnt.family + '/' + fnt.style;
      if (loadedFonts.has(k3)) return true;
      if (typeof FAILED_FONTS === 'undefined') { globalThis.FAILED_FONTS = new Set(); }
      if (FAILED_FONTS.has(k3)) return false;
      try {
        const ok = await Promise.race([
          figma.loadFontAsync(fnt).then(function () { return true; }),
          new Promise(function (res) { setTimeout(function () { res(false); }, 3000); }),
        ]);
        if (!ok) { misses.add('font-load-timeout:' + k3); FAILED_FONTS.add(k3); return false; }
        loadedFonts.add(k3);
        return true;
      } catch (e) { FAILED_FONTS.add(k3); return false; }
    }

    // PAGE — scoped strictly to PAGE_NAME. Reuse if present; otherwise
    // create it. Never delete/recreate the page object, never touch any
    // other page. Spec 2026-08-26-contract-coverage…: clearing is now
    // NAME-SCOPED to THIS component's own artifacts (the set, its
    // "— Generated" presentation frame, its "— Prop Sheet" documentation
    // frame) instead of wiping every child — the page-wipe behavior was
    // correct while exactly one component ever generated, but a multi-
    // component sweep must not delete sibling components' generated sets
    // (and nested-instance resolution may need them as fallbacks for a
    // sub-component with no real set of its own).
    // FIGMA-CLEANLINESS rule 3: one component per page, filed under its
    // page-list SECTION (the empty divider page '----- ATOMS -----' up to the
    // next divider) and alphabetized within it. createPage() appends at the
    // very END of the list, below '----- TEMPLATES -----', so a page this run
    // creates is moved into its slot. Only a page THIS run created is ever
    // moved: an existing page keeps the place its owner gave it. The section
    // is the code's own fact (the story title); a page that cannot be filed
    // is named, never left at the bottom silently.
    function isSectionDivider(p) { return /^\s*-{3,}[^-]+-{3,}\s*$/.test(p.name); }
    function pageSortKey(name) { return String(name).replace(/^[^A-Za-z0-9]+/, '').toLowerCase(); }
    function placeNewPage(pg) {
      if (PAGE_SECTION === undefined) return;
      if (!PAGE_SECTION) { misses.add('page-section-unknown:' + PAGE_NAME); return; }
      const list = figma.root.children;
      const want = String(PAGE_SECTION).toUpperCase();
      const dIdx = list.findIndex((p) => isSectionDivider(p) && p.name.replace(/-/g, ' ').trim().toUpperCase() === want);
      if (dIdx === -1) { misses.add('page-section-divider-not-found:' + PAGE_SECTION); return; }
      let end = list.length;
      for (let i = dIdx + 1; i < list.length; i++) if (isSectionDivider(list[i])) { end = i; break; }
      // FEWEST-INVERSIONS slot (2026-11-29, gen-al-logo). A section can
      // already hold a page out of order (live: '🛠 Menu Item' sits between
      // 'Field Note' and 'File Upload'), and 'before the first page that sorts
      // after it' then files the new page beside that stray instead of among
      // its real neighbours ('Logo' would have landed ahead of File Upload ..
      // List Item). Take the slot that leaves the fewest pages on the wrong
      // side of the new one: on a sorted section that is exactly the old
      // answer, and ties keep the earliest slot. Existing pages never move.
      const key = pageSortKey(pg.name);
      const peers = [];
      for (let i = dIdx + 1; i < end; i++) if (list[i] !== pg) peers.push({ i: i, k: pageSortKey(list[i].name) });
      let bestSlot = 0;
      let bestCost = Infinity;
      for (let s = 0; s <= peers.length; s++) {
        let cost = 0;
        for (let j = 0; j < peers.length; j++) {
          if (j < s && peers[j].k > key) cost++;
          if (j >= s && peers[j].k < key) cost++;
        }
        if (cost < bestCost) { bestCost = cost; bestSlot = s; }
      }
      const at = bestSlot < peers.length ? peers[bestSlot].i : end;
      const cur = list.indexOf(pg);
      // The index counts the list WITH the moving page still in it, so a
      // move DOWN the list needs one less (reorder-pages.mjs, trap 26).
      try { figma.root.insertChild(at > cur ? at - 1 : at, pg); }
      catch (e) { misses.add('page-section-placement-failed:' + PAGE_SECTION); }
    }
    let page = figma.root.children.find((p) => p.name === PAGE_NAME);
    const reusedPage = !!page;
    if (!page) {
      page = figma.createPage();
      page.name = PAGE_NAME;
      placeNewPage(page);
    } else {
      await page.loadAsync();
      // Owner direction (walkthrough, 2026-08-26): generated sets may land
      // on the component's OWN "🛠 " page, NEXT TO the hand-built set — she
      // deletes the old one herself as each is approved. So clearing removes
      // ONLY the artifacts this generator names with its own suffixes; a
      // bare COMPONENT_SET named componentSetName is NEVER removed — on a
      // real page that IS the hand-built set (the generated set always lives
      // inside its "— Generated" frame, so removing the two suffixed frames
      // fully covers our own reruns).
      // Never delete what this run does not rebuild. Since 2026-08-29 this
      // run rebuilds the WHOLE page artifact — header and set together in the
      // one "— Generated" frame — so there is no second pass to re-run and no
      // "— Prop Sheet" to preserve. Anything the owner expanded by hand with
      // Propstar lives under its own name and is deliberately untouched.
      const OWN_ARTIFACT_NAMES = new Set([
        OPS.componentSetName + ' — Generated',
        // The retired prop sheet. A regen used to leave it alone because it
        // carried the only header on the page — deleting it stranded the
        // page bare (owner report, Chip walkthrough). The header now lives
        // in the "— Generated" frame above the set, so the sheet is a pure
        // orphan and a regen sweeps it. This is the ONLY thing that clears
        // it; a page nobody regenerates keeps its old sheet until someone
        // does.
        OPS.componentSetName + ' — Prop Sheet',
      ]);
      for (const c of [...page.children]) if (OWN_ARTIFACT_NAMES.has(c.name)) c.remove();
      // Loose variants an earlier FAILED run of this set left on the page
      // (a call killed mid-chunk reports no ids). Only on a fresh build: a
      // resuming call's own prebuilt variants carry the same mark.
      if (!(OPS.prebuiltVariants || []).length) {
        for (const c of [...page.children]) {
          if (c.type === 'COMPONENT' && c.getPluginData(LOOSE_MARK) === OPS.componentSetName) c.remove();
        }
      }
    }
    await figma.setCurrentPageAsync(page);

    // Resolve every Icon Before/After INSTANCE_SWAP's default component ONCE
    // (same placeholder for every variant/state row — nothing per-row here),
    // keyed by the layer name both the boolean's 'visible' reference and the
    // instance-swap's 'mainComponent' reference target after combineAsVariants.
    // T28: this MUST run after the page above is created/reused and made
    // current — CONFIRMED LIVE: resolving/instantiating icons before the
    // page switch left new nodes rooted on whatever page was active when the
    // script started, invalidated once that source page was unloaded again
    // (documentAccess: dynamic-page — SKILL.md trap 1).
    //
    // T28, ALSO CONFIRMED LIVE (a second, separate problem — not just
    // speed): calling .clone() on a per-icon "template" instance and reusing
    // that clone per variant (the original plan, to avoid ~100
    // createInstance() calls against a REMOTE component after that alone
    // was measured hard-timing-out the whole call) silently CORRUPTS the
    // cloned vector's fill geometry — it renders as a solid filled
    // rectangle, not the icon's real shape, even though .vectorPaths still
    // reads back a normal-looking path string. A fresh createInstance()
    // straight off the resolved remote main component, exported in
    // isolation, renders correctly; its .clone() does not. Root cause not
    // fully diagnosed (an instance-override materialization quirk under
    // this dynamic-page bridge, most likely) — the fix that IS verified: go
    // back to createInstance() per occurrence, but only where an icon is
    // actually shown — cheap enough in practice to stay under the ~30s
    // ceiling, and correct.
    const iconSwapProps = OPS.componentProperties.filter((p) => p.type === 'INSTANCE_SWAP');
    // iconComponentsByLayer holds the resolved PHOSPHOR GLYPH per layer (used
    // to gate whether a side gets built at all, and as the swapComponent
    // target below) — unchanged in shape from before T29.
    const iconComponentsByLayer = {};
    for (const p of iconSwapProps) {
      const comp = await findPhosphorComponentByName(p.default);
      if (comp) iconComponentsByLayer[p.layerName] = comp;
      else misses.add('phosphor-component-not-found:' + p.default);
    }
    // T29: the DS "Icon" wrapper master — resolved ONCE, shared by every
    // side/row, same "must run after the page switch" ordering constraint as
    // the Phosphor lookup above (findIconWrapperComponent also touches
    // page.loadAsync() on the priority pages). A miss here means NO icon
    // instances are built for ANY side this run — never fall back to
    // instantiating the raw Phosphor component directly (that is exactly the
    // bug T29 fixes), so an unresolved wrapper degrades the same clean-skip
    // way an unresolved glyph name already does.
    const ICON_WRAPPER_MASTER = iconSwapProps.length ? await findIconWrapperComponent() : null;
    if (iconSwapProps.length && !ICON_WRAPPER_MASTER) misses.add('icon-wrapper-component-not-found:' + ICON_WRAPPER_COMPONENT_NAME);

    // Spec 2026-08-26-contract-coverage…: resolve every nested component's
    // COMPONENT_SET by NAME (never node id — molecule sets re-mint ids on
    // every rebuild, altitude-figma-sync trap 32), once, up front:
    //   1. the component's own REAL page (COMPONENT_PAGE_PREFIX + set name —
    //      the file's one-component-per-page convention), then
    //   2. the scratch page itself (a set a previous generate-figma run
    //      built — page clearing is name-scoped now, so sibling generated
    //      sets survive between runs).
    // A tag that resolves nowhere is reported as a miss and its anatomy
    // subtree falls back to coarse frames in buildVariant — honest degrade,
    // never a fabricated placeholder. al-layout never resolves by design
    // (arrangement primitive, no set of its own) — its flex facts ARE its
    // rendering, via the same frame fallback.
    // Resolve each distinct nested-icon glyph once (same discipline and
    // budget as slot icons).
    const nestedGlyphByName = {};
    // Glyphs come from two curation keys: nestedIconGlyphs (a nested al-icon's
    // own glyph) and nestedProps' "$glyphs" (glyphs living inside a nested
    // NON-icon instance's icon slots — al-banner's dismiss al-button wraps an
    // x). Both resolve through the same verified-Phosphor scan, once each.
    const glyphsFromNestedProps = [];
    for (const spec of Object.values(NESTED_PROPS)) {
      for (const one of (Array.isArray(spec) ? spec : [spec])) {
        for (const g of ((one && one.$glyphs) || [])) glyphsFromNestedProps.push(g);
      }
    }
    // A glyph spec is a name, an ordered per-occurrence array, or (2026-11-29)
    // a per-VARIANT map { default, byAxis: { <Axis>: { <Option>: <glyph> } } }
    // for icons that differ by case (an alert's status icon: Info / CheckCircle
    // / Warning / WarningCircle). Every name any form mentions resolves here,
    // once, through the same verified-Phosphor scan.
    function glyphNamesOf(spec) {
      if (!spec) return [];
      if (typeof spec === 'string') return [spec];
      if (Array.isArray(spec)) return spec.flatMap(glyphNamesOf);
      const names = spec.default ? [spec.default] : [];
      for (const ax of Object.keys(spec.byAxis || {})) for (const g of Object.values(spec.byAxis[ax] || {})) names.push(g);
      return names;
    }
    function glyphForVariant(spec, av) {
      if (!spec || typeof spec === 'string') return spec || null;
      for (const ax of Object.keys(spec.byAxis || {}).sort()) {
        const v = (av || {})[ax];
        if (v !== undefined && spec.byAxis[ax] && spec.byAxis[ax][v]) return spec.byAxis[ax][v];
      }
      return spec.default || null;
    }
    for (const gname of [...new Set([...Object.values(NESTED_ICON_GLYPHS).flatMap(glyphNamesOf), ...glyphsFromNestedProps])]) {
      const comp = await findPhosphorComponentByName(gname);
      if (comp) nestedGlyphByName[gname] = comp;
      else misses.add('phosphor-component-not-found:' + gname);
    }

    const nestedSetByTag = {};
    // SHALLOW set lookup (2026-08-29): sets live at depth <= 2 — directly on
    // a page, or inside a presentation frame. A deep findOne walked EVERY
    // node of the scratch page — nine fat organisms after the site sweep —
    // once per unresolved tag, and setup alone blew the bridge's 30s
    // ceiling (the build-budget guard never even fired: the walk hadn't
    // started).
    //
    // DEPTH 3, measured 2026-09-06: the real pages nest one level deeper than
    // the comment above assumed - page > "Field Note" > "AA Field Note" >
    // COMPONENT_SET. At depth 2 this missed every nested set on a real page
    // and al-combobox generated with no Input and no Field Note, reported
    // honestly as "nested-set-not-found" and easy to misread as "that set
    // does not exist" when it was there the whole time.
    //
    // Cost stays bounded the way the 2026-08-29 fix intended: this enumerates
    // children level by level and never descends into an INSTANCE (internals)
    // or a COMPONENT_SET (variants) - neither can contain another set - so it
    // is nothing like the full-page findOne that blew the 30s bridge ceiling.
    function shallowFindSet(root2, name2) {
      var level = root2.children;
      for (var d = 0; d < 3 && level.length; d += 1) {
        var next = [];
        for (const node of level) {
          if (node.type === 'COMPONENT_SET') {
            if (node.name === name2) return node;
            continue;
          }
          if (node.type === 'INSTANCE') continue;
          if ('children' in node) next = next.concat(node.children);
        }
        level = next;
      }
      return null;
    }
    for (const entry of NESTED_SETS) {
      let found = null;
      // al-icon has no COMPONENT_SET anywhere — the owner's DS "Icon" is a
      // lone COMPONENT on the "🛠 Icons" page (see findIconWrapperComponent's
      // own live-confirmed notes). A nested al-icon in a molecule's anatomy
      // is exactly an instance of that wrapper, so resolve it the same way
      // the slot-icon path already does.
      if (entry.tag === 'al-icon') {
        found = await findIconWrapperComponent();
      } else {
        const realPage = figma.root.children.find((p) => p.name === COMPONENT_PAGE_PREFIX + entry.setName);
        if (realPage) {
          await realPage.loadAsync();
          found = shallowFindSet(realPage, entry.setName);
        }
        if (!found) found = shallowFindSet(page, entry.setName);
      }
      if (found) nestedSetByTag[entry.tag] = found;
      else misses.add('nested-set-not-found:' + entry.tag + ':' + entry.setName);
    }

    // T18/T21: the library's default theme mode is DARK (main.css bakes dark
    // into root — SKILL.md), and the content colors this generator binds
    // (e.g. content-primary-weak) are authored to read on a dark surface. A
    // page left on Figma's default WHITE background is why the T12 pilot's
    // light text read as invisible — mirror the real file's page convention
    // here (kept as a belt-and-braces fallback now that the presentation
    // frame below carries the REAL bound fill — see SITE_BG_FIGMA_VAR).
    // NOTE: PageNode.backgrounds throws "cannot be bound to variables" — this
    // is the one paint in this whole generator that is a resolved LITERAL,
    // not a bound variable (a Figma API limitation on Page, not a choice).
    {
      const bgVarName = SITE_BG_FIGMA_VAR;
      const vv = V[bgVarName];
      if (vv) {
        try {
          const val = await rawOf(vv);
          if (val && val.r !== undefined) page.backgrounds = [{ type: 'SOLID', color: { r: val.r, g: val.g, b: val.b } }];
          else misses.add('page-background:' + bgVarName);
        } catch (e) { misses.add('page-background:' + bgVarName); }
      } else {
        misses.add('page-background:' + bgVarName);
      }
    }

    const root = OPS.root;
    const rootTokens = (root && root.tokens) || {};
    // Case axes (spec 2026-08-26-contract-coverage…): each fanned variant
    // carries a rootIndex into OPS.caseRoots — its OWN measured case tree
    // (structure included: a separator child that only exists when
    // Separator=Yes). -1 / absent -> the base tree.
    const CASE_ROOTS = OPS.caseRoots || null;
    function rootForVariant(v) {
      return CASE_ROOTS && typeof v.rootIndex === 'number' && v.rootIndex >= 0 && CASE_ROOTS[v.rootIndex]
        ? CASE_ROOTS[v.rootIndex].root
        : root;
    }
    const textNodes = [];
    // Text node -> its MEASURED line height (px), component lane only: the
    // end-of-run style link puts it back where the linked style would move
    // the text box past the verify tolerance (plugin-snippets.mjs
    // linkTextStyles, MEASURED LINE HEIGHT OUTRANKS THE STYLE LINK).
    const measuredLineHeight = new Map();
    // Frames whose SPACE_BETWEEN had no free space to distribute and now pack
    // at their gap (see packSpaceBetween). Reported in the run's result.
    const spaceBetweenPacked = [];
    // Interior frames of conformed nested instances switched to FILL (see
    // CONFORMED INTERIOR FILL). Reported in the run's result as tag:frame.
    const NESTED_INTERIOR_FILLED = [];
    const NESTED_ICON_OVERFLOW = []; // glyphs drawn larger than their wrapper (named, not a missing var)
    // ONE-LINE TEXT NEVER WRAPS (2026-11-30, gen-al-stepper-item): a text
    // leaf the browser measured on ONE line, filling a parent pinned to that
    // measured width, wraps in Figma when Figma's own text width rounds past
    // it (stepper-item's 'Supporting text': 102.4 measured, 103 in Figma,
    // drawn on two lines and 20px taller). Checked after the style link pass,
    // which can change the glyph metrics; a wrapped leaf goes back to hug.
    const ONE_LINE_FILL = [];
    const ONE_LINE_UNWRAPPED = [];
    // CONTAINING BLOCKS (2026-11-29, repair-al-toast): the frame of every
    // anatomy node whose children are being built, outermost first, so the
    // last entry is the 'parent' of the running buildAnatomyChildren call and
    // a contract absPos.up of k names the entry k above it (see
    // placeOverlay). OVERLAYS holds this variant's anchored overlays until
    // its layout is final (anchorOverlays); OVERLAYS_PLACED reports every
    // overlay moved to an ancestor or anchored, as name:up:constraints.
    const CB_STACK = [];
    const OVERLAYS = [];
    const OVERLAYS_PLACED = [];
    // DEFERRED IMAGE FILLS (2026-08-29 — the work section's card rebuilds +
    // three embedded rasters pushed the single build call over the Desktop
    // Bridge's hard ~30s ceiling, deterministically): a node whose imgB64
    // was stripped to imgRef by the caller is TAGGED here and filled by
    // follow-up calls, one image each. Same reduce-work-per-call playbook
    // as the sheet's batching.
    const IMAGE_TARGETS = [];
    const BUILD_T0 = Date.now();

    // The building variant's state diffs: its case's own when the contract
    // carries one (anatomy.cases[].stateOverrides), else the sampled case's.
    let CUR_STATE_OVERRIDES = OPS.stateOverrides || {};
    function overrideFor(state, path, cssProp) {
      const st = CUR_STATE_OVERRIDES[state.toLowerCase()];
      if (!st) return null;
      const at = st[path];
      return at ? at[cssProp] || null : null;
    }

    // T23: boolean axes this component actually declares (kind 'slot' or
    // 'fullWidth' — State/enum axes are handled separately, unchanged).
    // Looked up by kind/side rather than re-parsing variant NAMES, so
    // buildVariant reads axis membership the same deterministic way
    // buildOps() wrote it.
    const slotAxisBefore = OPS.axes.find((a) => a.kind === 'slot' && a.side === 'before');
    const slotAxisAfter = OPS.axes.find((a) => a.kind === 'slot' && a.side === 'after');
    const fullWidthAxis = OPS.axes.find((a) => a.kind === 'fullWidth');

    // Spec 2026-08-26-contract-coverage…: a COMPOSITE component is one whose
    // anatomy carries nested-component annotations anywhere below the root.
    // Composites build by WALKING the anatomy: nested components become
    // INSTANCES of their own sets (outermost annotation wins — the annotated
    // subtree is that component's internals and is never descended into);
    // everything else becomes a coarse auto-layout frame carrying the node's
    // own flex facts and token binds. The icon–label–icon recipe (the
    // T12–T30 pilot path) still builds every NON-composite exactly as
    // before.
    function hasNested(n) {
      if (!n) return false;
      for (const c of n.children || []) if (c.component || hasNested(c)) return true;
      return false;
    }
    const IS_COMPOSITE = hasNested(root) || (CASE_ROOTS || []).some((c) => hasNested(c.root));
    // Anatomy-WALK build (spec 2026-08-26-contract-coverage…, Breadcrumbs
    // Item walkthrough): composites AND case-axis components build by
    // walking their (per-variant) anatomy tree — for case axes the STRUCTURE
    // is the difference (a separator child that only exists when
    // Separator=Yes; a label whose own color shifts when Current=Yes), so
    // root-level token painting cannot express them. Everything else keeps
    // the pilot icon–label–icon recipe unchanged.
    // Decided Node-side by derive-ops.mjs's usesAnatomyWalk (composites, case
    // axes, and since 2026-11-29 any anatomy with more than one own text leaf —
    // the pilot recipe draws exactly one label).
    const USE_ANATOMY_WALK = ${JSON.stringify(useAnatomyWalk)};

    /** Shared child-frame construction for the composite walk: flex facts +
     * token binds only — no pixel geometry exists in a contract, so HUG both
     * axes throughout (a childless token-bearing node renders as its padding
     * box — coarse by design, per the ops degradation note). */
    async function buildAnatomyChildren(node, parent, state, path, inheritedColor, axisValues, caseRootColor, iconCursor, propsCursor) {
      const kids = node.children || [];
      // Variant-aware color inheritance (Chip walkthrough): a node whose own
      // color binding merely EQUALS the case root's (i.e. it inherited it in
      // CSS) follows the ROW's variant-layered color instead — a Danger
      // chip's label is danger-colored even though the base case tree was
      // measured on the default variant. A node with a genuinely DIFFERENT
      // own color keeps it.
      const rawNodeColor = (node.tokens || {})['color'] || null;
      const nodeColor = (rawNodeColor && rawNodeColor !== caseRootColor ? rawNodeColor : null) || inheritedColor || null;
      // Focus-ring HOIST (Checkbox walkthrough): the measured :focus outline
      // sits on the NATIVE INPUT — a paintless node the walk skips, which
      // overlays the visible box in the browser (position:absolute siblings
      // have no auto-layout equivalent). A skipped sibling's outline-* is
      // carried to the NEXT rendered glyph in the same parent and drawn as a
      // ring wrapper: padding bound to outline-offset, stroke to
      // outline-color — all the same tokens the CSS binds.
      let pendingOutline = null;
      // LEADING INSETS (contract layout.insetStart, 2026-11-29): one record per
      // built child that carries one; the container path below consumes it,
      // and any record still open after the walk is NAMED (see the loop end).
      const insetRecs = [];
      // ROW STRETCH INTO A HUGGING ROW (2026-11-29, gen-al-alert): frames
      // that stretch on a HORIZONTAL flex row whose height HUGS. Decided
      // after the whole row is built (see the pass after this loop).
      const rowStretch = [];
      // CSS MARGINS (2026-11-29, margin-rule): this parent's spacing and edge
      // margins are applied now; the rest after its children are built, from
      // the range of the parent's children each one produced (builtFrom).
      const marginPlan = planMargins(node, parent, kids);
      const builtFrom = [];
      for (let ci = 0; ci < kids.length; ci++) {
        builtFrom[ci] = parent.children.length;
        // let, not const: a painted text leaf is PROMOTED to a box below (G1).
        let child = kids[ci];
        const childPath = (path || '0') + '.' + ci;
        // Per-path measured state overrides (anatomy.stateOverrides diffs
        // every node path against Default) — the walk applies them so a
        // Hover/Active column actually differs where the CSS says it does.
        const stateKey = state ? String(state).toLowerCase() : null;
        const overrides = (stateKey && stateKey !== 'default' && CUR_STATE_OVERRIDES[stateKey] && CUR_STATE_OVERRIDES[stateKey][childPath]) || null;
        const t = { ...(child.tokens || {}), ...(overrides || {}) };
        // Visually-hidden subtree (sr-only pattern): a measured box of ~1px
        // clips its full-size content — present for screen readers, not for
        // the canvas. The whole subtree is skipped (Checkbox's Label=Hidden
        // case renders NO label, exactly like the app).
        if (child.box && child.box.w <= 2 && child.box.h <= 2) continue;
        // BUILD BUDGET (diagnostic, 2026-08-29): fail LOUDLY with the
        // current path before the bridge's silent 30s kill — the error
        // message tells us where the time went.
        if (Date.now() - BUILD_T0 > 20000) throw new Error('build-budget-exceeded at ' + childPath + ' (' + (child.cls || child.tag || child.component || '?') + ')');
        if (OPS.dbgPath && childPath.indexOf(OPS.dbgPath) === 0) misses.add('dbg:' + childPath + ':' + (child.cls || child.tag || '?').slice(0, 20)); // TEMP walk trace
        // LEADING INSET: the measured margin-inline-start of an in-flow box
        // (emit-contracts derives it from the x geometry; al-logo's tagline
        // sits 28px in, under the wordmark rather than the mark). Auto layout
        // has no margins, so only the container path below can express it.
        // A margin this parent's plan expresses supersedes the derived inset.
        const insetPx = (!marginPlan.supersede[ci + ':insetStart'] && child.layout && child.layout.insetStart) || 0;
        const insetRec = insetPx > 0
          ? { px: insetPx, name: child.component || (child.cls ? String(child.cls).split(/\s+/)[0] : child.tag), done: false }
          : null;
        if (insetRec) insetRecs.push(insetRec);
        // LEADING BLOCK INSET (contract layout.insetBlockStart, 2026-11-29):
        // the space above an in-flow box beyond its parent's gap (its own
        // margin-block-start or the previous sibling's margin-block-end),
        // derived from the y geometry. Same discipline as the inline inset:
        // the container path (or a spacer's height) consumes it, and the
        // check after the walk NAMES any record still open.
        const blockInsetPx = (!marginPlan.supersede[ci + ':insetBlockStart'] && child.layout && child.layout.insetBlockStart) || 0;
        const blockInsetRec = blockInsetPx > 0
          ? { px: blockInsetPx, name: child.component || (child.cls ? String(child.cls).split(/\s+/)[0] : child.tag), done: false, miss: 'block-inset-unexpressed' }
          : null;
        if (blockInsetRec) insetRecs.push(blockInsetRec);
        // RASTER-PREFERRED (footer round 3): an annotated subtree whose
        // truth is a RASTER (the logo's svg wordmark) resolved to a set
        // whose only face is a Text property — the instance rendered the
        // master's literal "Logo". When the set has no multi-option VARIANT
        // to switch to, the raster IS the better face: degrade to the frame
        // path (the svg renders as an image fill), with a named miss.
        let preferRaster = false;
        if (child.component && nestedSetByTag[child.component]) {
          const set0 = nestedSetByTag[child.component];
          const hasRaster = (function fR(n) { if (n.imgB64) return true; for (const c0 of (n.children || [])) { if (fR(c0)) return true; } return false; })(child);
          if (hasRaster && set0.type === 'COMPONENT_SET') {
            const defs0 = set0.componentPropertyDefinitions || {};
            const multi = Object.keys(defs0).some(function (k0) { const d0 = defs0[k0]; return d0.type === 'VARIANT' && (d0.variantOptions || []).length > 1; });
            if (!multi) { preferRaster = true; misses.add('nested-raster-preferred:' + child.component); }
          }
          // FACE-DIVERGENCE probe (T24 card-collapse): the measured card
          // subtree is COMPLETE (image, excerpt, tags, footer) but the
          // resolved set's face is a title chip — the instance replaced the
          // whole truth. When the master's natural height is under half the
          // measured box AND the subtree is structurally rich (2+ children),
          // the frame rebuild is the honest face. Atoms are safe: buttons/
          // chips fail the height gate, heading/text-block have one child.
          if (!preferRaster && !OPS.noDiverge && child.box && child.box.h >= 60 && (child.children || []).length >= 2) {
            const base0 = set0.type === 'COMPONENT' ? set0 : (set0.defaultVariant || set0.children[0]);
            if (base0 && base0.height < child.box.h * 0.5) {
              preferRaster = true;
              misses.add('nested-set-face-divergence:' + child.component + ':' + Math.round(base0.height) + 'vs' + Math.round(child.box.h));
            }
          }
        }
        if (!preferRaster && child.component && nestedSetByTag[child.component]) {
          // The nested component's own set, as a real INSTANCE — default
          // variant (per-state/per-variant nested switching is a refinement
          // the ops schema does not yet carry; see the degradation note).
          const set = nestedSetByTag[child.component];
          // A COMPONENT_SET instantiates via its default variant; a lone
          // COMPONENT (the DS "Icon" wrapper) instantiates directly.
          const base = set.type === 'COMPONENT' ? set : (set.defaultVariant || set.children[0]);
          const inst = base.createInstance();
          inst.name = child.component;
          parent.appendChild(inst);
          // What the browser clips to 1x1 inside this instance (a collapsed side
          // nav's labels and badges) is hidden in it too, matched by BEM class.
          (function hideClipped(n) {
            for (const c of (n.children || [])) {
              const first = c.cls ? String(c.cls).split(/\s+/)[0] : null;
              if (first && c.box && c.box.w <= 1 && c.box.h <= 1) {
                try { for (const layer of inst.findAll((x) => x.name === first)) layer.visible = false; }
                catch (e) { misses.add('nested-clip-failed:' + child.component + ':' + first); }
              } else hideClipped(c);
            }
          })(child);
          // FACT-DERIVED instance properties (2026-08-28, sl stress test T7).
          // Two measured facts the walk already carries pick the right face
          // for a nested instance instead of its set's default variant:
          //   1. VARIANT-FROM-MODIFIER - the node's class list records the
          //      nested component's own BEM modifiers (al-c-heading--display-lg)
          //      and state classes (al-is-bold); each one whose Title Case is a
          //      legal option of one of the set's VARIANT axes switches that
          //      axis. Without this the hero's headline rendered as the 36px
          //      Default instead of the 110px Display Lg the anatomy names.
          //   2. TEXT-FROM-ANATOMY - the subtree's measured copy fills the
          //      instance's TEXT property; the placeholder default only stands
          //      when measurement captured no text.
          //   3. BOOLEAN-AXIS-FROM-MODIFIER (2026-11-29, decision #17) - a
          //      modifier whose Title Case NAMES a two-option yes/no VARIANT
          //      axis switches that axis on: al-c-button--icon-only (hideText)
          //      -> Icon Only = Yes. The set's own options decide the spelling
          //      (Yes/No, On/Off, True/False).
          //   4. NO-VISIBLE-TEXT (same decision) - a subtree that shows an icon
          //      and NO visible copy (every measured text sits inside a 1x1
          //      sr-only clip, or there is none) takes the set's icon-only face
          //      (conventions.mjs ICON_ONLY_AXIS_NAMES) even when no modifier
          //      names it. Its measured Size still comes from rule 1.
          //      Applied in a SEPARATE setProperties, so a combination the set
          //      does not carry (a sparse matrix) degrades to a NAMED miss
          //      without losing rules 1-2.
          // Applied BEFORE curation (NESTED_PROPS below), so explicit curation
          // still wins on any key both speak to.
          const measTexts = [];
          (function collectMT(n, owner, hidden) {
            const clipped = hidden || !!(n.box && n.box.w <= 1 && n.box.h <= 1);
            const own = n.cls ? String(n.cls).split(/\s+/)[0] : owner;
            if (n.text && String(n.text).trim() && !clipped) measTexts.push({ cls: own, text: String(n.text) });
            for (const c of (n.children || [])) collectMT(c, own, clipped);
          })(child, null, false);
          const textByClass = (tn) => {
            const keys = [tn.parent && tn.parent.name, tn.name].filter(Boolean);
            for (const k of keys) { const m = measTexts.find((x) => x.cls === k); if (m) return m.text; }
            return null;
          };
          let iconOnlyFace = false;
          let glyphsCurated = false;
          if (set.type === 'COMPONENT_SET') {
            const derived = {};
            const derivedAxisOn = {};
            const defs = set.componentPropertyDefinitions || {};
            const toTitle = (s) => s.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            const normAxis = (s) => String(s || '').split('#')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
            const truthyOption = (opts) => {
              const o = (opts || []).map(String);
              if (o.length !== 2) return null;
              for (const pair of [['Yes', 'No'], ['On', 'Off'], ['True', 'False']]) {
                if (o.indexOf(pair[0]) !== -1 && o.indexOf(pair[1]) !== -1) return pair[0];
              }
              return null;
            };
            const mods = String(child.cls || '').split(/\s+/)
              .map((c) => { const m = c.match(/^al-c-[a-z0-9-]+--([a-z0-9-]+)$/) || c.match(/^al-is-([a-z0-9-]+)$/) || c.match(/^sl-c-[a-z0-9-]+--([a-z0-9-]+)$/); return m ? m[1] : null; })
              .filter(Boolean);
            for (const mod of mods) {
              const want = toTitle(mod);
              let hit = false;
              for (const pname of Object.keys(defs)) {
                const def = defs[pname];
                if (def && def.type === 'VARIANT' && (def.variantOptions || []).includes(want)) { derived[pname.split('#')[0]] = want; hit = true; break; }
              }
              if (hit) continue;
              for (const pname of Object.keys(defs)) {
                const def = defs[pname];
                if (!def || def.type !== 'VARIANT' || normAxis(pname) !== normAxis(want)) continue;
                const on = truthyOption(def.variantOptions);
                if (on) derivedAxisOn[pname.split('#')[0]] = on;
                break;
              }
            }
            const iconOnlyAxis = Object.keys(defs).find((k) => defs[k] && defs[k].type === 'VARIANT'
              && ICON_ONLY_AXIS_NAMES.indexOf(k.split('#')[0]) !== -1 && truthyOption(defs[k].variantOptions));
            if (iconOnlyAxis && !derivedAxisOn[iconOnlyAxis.split('#')[0]]) {
              const showsIcon = (function hasIcon(n) {
                if (n.component && /^al-icon/.test(n.component)) return true;
                for (const c of (n.children || [])) { if (hasIcon(c)) return true; }
                return false;
              })(child);
              const showsText = (function visText(n, hidden) {
                const clipped = hidden || !!(n.box && n.box.w <= 1 && n.box.h <= 1);
                if (n.text && String(n.text).trim() && !clipped) return true;
                for (const c of (n.children || [])) { if (visText(c, clipped)) return true; }
                return false;
              })(child, false);
              if (showsIcon && !showsText) derivedAxisOn[iconOnlyAxis.split('#')[0]] = truthyOption(defs[iconOnlyAxis].variantOptions);
            }
            const firstText = (function findText(n) {
              if (n.text) return n.text;
              for (const c of (n.children || [])) { const t = findText(c); if (t) return t; }
              return null;
            })(child);
            // MEASURED COPY BY CLASS (2026-11-30, gen-al-stepper). A set with
            // several TEXT properties got the FIRST measured text on its FIRST
            // property: a Stepper's active item put its counter "2" in Body
            // and kept the "1" placeholder in its counter. Each TEXT property
            // now takes the measured text whose nearest classed element names
            // the wired node's parent frame (its BEM class, FIGMA-CLEANLINESS
            // rule 4) or the node itself. Only when no property pairs by class
            // does the first-text rule stand (single-label atoms: button,
            // chip). Unwired master literals pair the same way after the
            // curated swap below (NESTED MEASURED LITERALS).
            let pairedText = 0;
            const instTextNodes = inst.findAll((n) => n.type === 'TEXT');
            for (const k of Object.keys(defs)) {
              if (!defs[k] || defs[k].type !== 'TEXT') continue;
              const wiredNode = instTextNodes.find((tn) => (tn.componentPropertyReferences || {}).characters === k);
              const mt = wiredNode ? textByClass(wiredNode) : null;
              if (mt !== null) { derived[k.split('#')[0]] = mt; pairedText += 1; }
            }
            if (firstText && !pairedText) {
              const textDef = Object.keys(defs).find((k) => defs[k] && defs[k].type === 'TEXT');
              if (textDef) derived[textDef.split('#')[0]] = firstText;
            }
            const appliedDerived = {};
            for (const friendly of Object.keys(derived)) {
              const key = resolveNestedPropKey(inst, friendly);
              if (key) appliedDerived[key] = derived[friendly];
            }
            if (Object.keys(appliedDerived).length) {
              try { inst.setProperties(appliedDerived); }
              catch (e) { misses.add('derived-prop-set-failed:' + child.component + ':' + e.message); }
            }
            const appliedAxisOn = {};
            for (const friendly of Object.keys(derivedAxisOn)) {
              const key = resolveNestedPropKey(inst, friendly);
              if (key) appliedAxisOn[key] = derivedAxisOn[friendly];
            }
            if (Object.keys(appliedAxisOn).length) {
              try {
                inst.setProperties(appliedAxisOn);
                iconOnlyFace = Object.keys(derivedAxisOn).some((k) => ICON_ONLY_AXIS_NAMES.indexOf(k) !== -1);
              }
              catch (e) { misses.add('derived-axis-variant-missing:' + child.component + ':' + Object.keys(derivedAxisOn).map((k) => k + '=' + derivedAxisOn[k]).join(',') + ':' + e.message); }
            }
          }
          // Switch the instance to its curated properties BEFORE anything else
          // touches it: setProperties on a variant property swaps the backing
          // component, which discards direct child edits made beforehand (and
          // would undo the icon swap/recolor below).
          const propSpec = NESTED_PROPS[child.component];
          if (propSpec !== undefined) {
            let wanted = propSpec;
            if (Array.isArray(propSpec)) {
              // Positional: entry N applies to the Nth occurrence of this tag
              // in document order within the variant. A group's Error case
              // renders TWO al-field-notes (helper, then error), so [Default,
              // Error] colours them correctly with no condition needed.
              const pcur = propsCursor || {};
              const pi = pcur[child.component] || 0;
              wanted = propSpec[Math.min(pi, propSpec.length - 1)];
              pcur[child.component] = pi + 1;
            }
            // Variant-conditional curation. A nested instance often has to
            // follow the OWNER's axis: a Disabled group's checkboxes must read
            // Disabled, an Error group's radios must read Error. Two hooks,
            // both matched against this variant's own axis values:
            //   "$when"      gates the whole entry (no match -> nothing applied)
            //   "$overrides" merges extra props on top of the base ones, first
            //                match onward, so the common props stay written once
            // The interaction State is not a case axis, so it is absent from
            // axisValues: a State condition falls back to this variant's own
            // state (al-calendar's nav buttons follow its Disabled row).
            const matches = (cond) => {
              const av = axisValues || {};
              for (const k of Object.keys(cond || {})) {
                if (k === 'State' && !(k in av) && state) {
                  if (String(state).toLowerCase() !== String(cond[k]).toLowerCase()) return false;
                  continue;
                }
                if (String(av[k]) !== String(cond[k])) return false;
              }
              return true;
            };
            if (wanted && wanted.$when && !matches(wanted.$when)) wanted = null;
            if (wanted && Array.isArray(wanted.$overrides)) {
              const merged = { ...wanted };
              delete merged.$overrides;
              for (const ov of wanted.$overrides) {
                if (!ov || (ov.$when && !matches(ov.$when))) continue;
                for (const k of Object.keys(ov)) if (k !== '$when') merged[k] = ov[k];
              }
              wanted = merged;
            }
            const applied = {};
            for (const friendly of Object.keys(wanted || {})) {
              if (friendly === '$glyphs' || friendly === '$when' || friendly === '$overrides' || friendly === '$stroke' || friendly === '$expose') continue; // not properties
              const key = resolveNestedPropKey(inst, friendly);
              // A curated property the target set does not expose is a real
              // disagreement between curation and the live set (a renamed axis,
              // a regenerated dependency) — reported, never silently dropped.
              if (key) applied[key] = wanted[friendly];
              else misses.add('nested-prop-not-found:' + child.component + ':' + friendly);
            }
            if (Object.keys(applied).length) {
              try { inst.setProperties(applied); }
              catch (e) { misses.add('nested-prop-set-failed:' + child.component + ':' + e.message); }
            }
            // $glyphs: the icons that live INSIDE this nested instance's own
            // icon slots. The library's convention (T29) is that an icon is the
            // DS "Icon" WRAPPER instance with a Phosphor glyph instance inside
            // it, so the swap target is the wrapper's inner instance — reached
            // through the nested instance's override tree, in document order.
            // Runs AFTER setProperties, which would otherwise discard it.
            const wantGlyphs = (wanted && wanted.$glyphs) || null;
            // $expose (2026-11-30, fix2-al-date-picker): the composite's copy
            // lives on the nested set's own properties (Input Text/Placeholder,
            // Field Note Text). Exposing the instance surfaces them on the
            // composite's instances, so a designer edits the copy without
            // drilling in. The listed contract props count as represented.
            if (wanted && Array.isArray(wanted.$expose)) {
              try { inst.isExposedInstance = true; }
              catch (e) { misses.add('nested-expose-failed:' + child.component + ':' + e.message); }
            }
            if (wantGlyphs && wantGlyphs.length) {
              glyphsCurated = true;
              const wrappers = [];
              (function collectWrappers(n) {
                if (!('children' in n)) return;
                for (const c of n.children) {
                  if (c.type === 'INSTANCE' && c.visible && (c.name === 'Icon Before' || c.name === 'Icon After')) wrappers.push(c);
                  collectWrappers(c);
                }
              })(inst);
              for (let gi = 0; gi < wantGlyphs.length; gi += 1) {
                const gname = wantGlyphs[gi];
                const wrapper = wrappers[gi];
                if (!wrapper) { misses.add('nested-prop-glyph-slot-missing:' + child.component + ':' + gname); continue; }
                if (!nestedGlyphByName[gname]) continue; // already reported by the resolve pass
                // The current Icon master nests its glyph in a native SLOT.
                const inner = wrapper.findOne((g) => g.type === 'INSTANCE');
                if (!inner) { misses.add('nested-prop-glyph-slot-missing:' + child.component + ':' + gname); continue; }
                try {
                  inner.resetOverrides();
                  inner.swapComponent(nestedGlyphByName[gname]);
                  // Localized glyph components can retain Figma's default
                  // component fill. A CSS icon is a transparent currentColor
                  // mask; keep the instance container transparent and tint paths.
                  inner.fills = [];
                  const glyphPaint = await boundSolid(nodeColor);
                  if (glyphPaint) recolorIconChildren(inner, glyphPaint);
                }
                catch (e) { misses.add('nested-prop-glyph-swap-failed:' + child.component + ':' + gname); }
              }
            }
            // $stroke (2026-11-29, gen-al-avatar): a ring the NESTING
            // component's CSS switches on inside the nested one, for which the
            // nested set has no property. al-avatar sets --al-badge-border-width
            // to the theme border width md on its badge, and the dot's ::after
            // then draws a ring of --al-badge-outline-color (fallback: the theme
            // background neutral-default) around the dot. Pseudo-elements are
            // not measured, so the ring is curated from both stylesheets as
            // { color, width, align } Figma variable names and drawn as a
            // STROKE OVERRIDE on the instance, both values bound to their
            // variables and the width read back. Runs after setProperties,
            // which would otherwise discard it. A ring outside the instance's
            // box must not be clipped by the frames this build wrapped it in
            // (createFrame clips by default; the CSS boxes they stand for are
            // overflow visible, and the ring paints outside the dot in the
            // browser): live run 2 drew only the ring's corners inside the
            // 8px status frame, a dark square behind the dot. So every
            // generated FRAME up to the variant root stops clipping; the root
            // keeps its own curated clipping (rootClip).
            const wantStroke = (wanted && wanted.$stroke) || null;
            if (wantStroke) {
              const strokePaint = await boundSolid(wantStroke.color);
              if (!strokePaint) misses.add('nested-prop-stroke-unresolved:' + child.component + ':' + wantStroke.color);
              else {
                try {
                  inst.strokes = [strokePaint];
                  inst.strokeAlign = wantStroke.align || 'OUTSIDE';
                  bindNum(inst, 'strokeWeight', wantStroke.width);
                  const sbv = inst.boundVariables || {};
                  if (!(sbv.strokeWeight || sbv.strokeTopWeight)) misses.add('nested-prop-stroke-width-unbound:' + child.component + ':' + wantStroke.width);
                  if (inst.strokeAlign !== 'INSIDE') {
                    for (let up = inst.parent; up && up.type === 'FRAME'; up = up.parent) up.clipsContent = false;
                  }
                } catch (e) { misses.add('nested-prop-stroke-failed:' + child.component + ':' + e.message); }
              }
            }
          }
          // NESTED MEASURED LITERALS (2026-11-30, gen-al-stepper). A visible
          // TEXT node no property controls (a master literal, the Stepper
          // Item counter "1") takes the measured copy its class pairs with
          // (textByClass above) as a direct instance override, so the steps
          // read 2 and 3 as in the browser. Runs AFTER the curated swap, which
          // discards child edits. A failed write is named, never silent.
          for (const tn of inst.findAll((n) => n.type === 'TEXT')) {
            if (!tn.visible || (tn.componentPropertyReferences || {}).characters) continue;
            const mt = textByClass(tn);
            if (mt === null || mt === tn.characters) continue;
            try {
              const fnts = tn.getRangeAllFontNames(0, tn.characters.length);
              let ok = true;
              for (const fnt of fnts) { if (!(await loadFontPair(fnt))) ok = false; }
              if (ok) tn.characters = mt;
              else misses.add('nested-literal-font:' + child.component + ':' + tn.name);
            } catch (e) { misses.add('nested-literal-failed:' + child.component + ':' + tn.name + ':' + e.message); }
          }
          // NESTED ICON SIZE (2026-11-29, decision #17). A composite may resize
          // the icon INSIDE a nested component: alert.scss and toast.scss set
          // --al-icon-width/height to theme/icon/@ (16px) on their close
          // button's al-icon, so the browser draws a 16px glyph where the
          // Button set's icon wrapper is bound to its own size token (24px on
          // the Icon Only rows). A nested instance's WRAPPER ignores resize()
          // (probed live twice), but the glyph inside the wrapper's SLOT is
          // instance-owned: when a visible wrapper's MEASURED icon box (the
          // nested node's al-icon descendants, paired in document order) is
          // smaller, the glyph is sized FIXED to the measured box and the slot
          // centres it - the wrapper keeps its bound size. Runs AFTER the
          // curated glyph swap above (a swap re-materialises the glyph).
          // Pairing needs equal counts; a measured icon LARGER than its
          // wrapper cannot be drawn and is named. SCOPED to instances switched
          // to the icon-only face above, where the icon IS the content: other
          // nested sets' wrappers (al-input's, 20px against measured 24px in
          // date-picker/select) are a separate, unaudited follow-up and keep
          // today's behaviour.
          // Also runs for CURATED glyphs ($glyphs, 2026-11-30): a composite
          // that picks the icon also sizes it (date-picker's caret is
          // al-c-icon--lg, 24px, in al-input's 20px Icon After). A wrapper
          // ignores resize AND a rebound size variable (probed live), so a
          // LARGER measured icon is drawn as the glyph at its measured size,
          // centred in the wrapper's slot (the wrapper does not clip), and named.
          if (iconOnlyFace || glyphsCurated) {
            const measuredIcons = [];
            (function collectIcons(n) {
              if (n.component && /^al-icon/.test(n.component) && n.box && n.box.w >= 1 && n.box.h >= 1) { measuredIcons.push(n.box); return; }
              for (const c of (n.children || [])) collectIcons(c);
            })(child);
            const shownWrappers = [];
            (function collectShown(n) {
              if (!('children' in n)) return;
              for (const c of n.children) {
                if (c.type === 'INSTANCE' && c.visible && (c.name === 'Icon Before' || c.name === 'Icon After')) shownWrappers.push(c);
                else if (c.visible) collectShown(c);
              }
            })(inst);
            if (measuredIcons.length && measuredIcons.length === shownWrappers.length) {
              for (let wi = 0; wi < shownWrappers.length; wi += 1) {
                const wrap = shownWrappers[wi];
                const mb = measuredIcons[wi];
                if (mb.w > wrap.width + 0.5 || mb.h > wrap.height + 0.5) {
                  NESTED_ICON_OVERFLOW.push(child.component + ':' + wrap.name + ':' + Math.round(mb.w) + 'x' + Math.round(mb.h) + '>' + Math.round(wrap.width) + 'x' + Math.round(wrap.height));
                }
                if (Math.abs(mb.w - wrap.width) <= 0.5 && Math.abs(mb.h - wrap.height) <= 0.5) continue;
                const glyph = wrap.findOne((g) => g.type === 'INSTANCE');
                if (!glyph) { misses.add('nested-icon-size-glyph-missing:' + child.component); continue; }
                try {
                  glyph.layoutSizingHorizontal = 'FIXED';
                  glyph.layoutSizingVertical = 'FIXED';
                  glyph.resize(mb.w, mb.h);
                  const holder = glyph.parent;
                  if (holder && holder !== wrap && (holder.layoutMode === 'HORIZONTAL' || holder.layoutMode === 'VERTICAL')) {
                    holder.primaryAxisAlignItems = 'CENTER';
                    holder.counterAxisAlignItems = 'CENTER';
                  }
                  if (Math.abs(glyph.width - mb.w) > 0.5 || Math.abs(glyph.height - mb.h) > 0.5) misses.add('nested-icon-size-ignored:' + child.component + ':' + Math.round(mb.w) + 'x' + Math.round(mb.h));
                } catch (e) { misses.add('nested-icon-size-failed:' + child.component + ':' + e.message); }
              }
            }
          }
          // FILL for a nested INSTANCE whose measured facts say it fills
          // (spec 2026-08-28-layout-fill-and-grow-facts): the same rules the
          // coarse-frame path applies — flex-grow fills the parent's MAIN
          // axis; cross-axis stretch (parent align-items, overridable by the
          // child's own align-self, block-level gate for non-flex parents)
          // fills the cross axis, only into a DEFINITE parent size. A nested
          // al-input that fills its form row in the browser now fills it on
          // canvas too. Everything else keeps its natural instance size —
          // instances must never stretch by accident, and the icon branch
          // below still forces FIXED onto measured icon boxes AFTER this.
          if (child.layout) {
            const pAlignI = node && node.layout ? node.layout.align : null;
            const effI = child.layout.alignSelf || pAlignI;
            const stretchesI = !effI || effI === 'normal' || effI === 'stretch';
            const parentIsFlexI = !!(node && node.layout && (node.layout.display === 'flex' || node.layout.display === 'inline-flex'));
            const childBlockLevelI = !child.layout.display || /^(block|flex|grid|table|list-item|flow-root)$/.test(child.layout.display);
            if (child.layout.grow) {
              try {
                if (parent.layoutMode === 'HORIZONTAL' && ['FIXED','FILL'].includes(parent.layoutSizingHorizontal)) inst.layoutSizingHorizontal = 'FILL';
                else if (parent.layoutMode === 'VERTICAL' && ['FIXED','FILL'].includes(parent.layoutSizingVertical)) inst.layoutSizingVertical = 'FILL';
              } catch (e) { /* parent is not an auto-layout frame */ }
            }
            // SPANS-PARENT gate (owner nit, 2026-08-29: "buttons have hug
            // width on the button atoms — keep that on anything we
            // generate"): an instance only FILLs when its MEASURED box
            // actually spans the parent — a button whose measured width is
            // its hug width stays hug, a text block that filled the column
            // in the browser still fills.
            const spansW = child.box && node && node.box ? child.box.w >= node.box.w * 0.95 : false;
            const spansH = child.box && node && node.box ? child.box.h >= node.box.h * 0.95 : false;
            if (stretchesI && spansW && (parentIsFlexI || childBlockLevelI) && parent.layoutMode === 'VERTICAL') {
              try {
                const ps = parent.layoutSizingHorizontal;
                if (ps === 'FIXED' || ps === 'FILL') inst.layoutSizingHorizontal = 'FILL';
              } catch (e) { /* parent is not an auto-layout frame */ }
            }
            if (stretchesI && spansH && parentIsFlexI && parent.layoutMode === 'HORIZONTAL') {
              try {
                const ps = parent.layoutSizingVertical;
                if (ps === 'FIXED' || ps === 'FILL') inst.layoutSizingVertical = 'FILL';
              } catch (e) { /* parent is not an auto-layout frame */ }
            }
          }
          // REWRAP an overflowing text-bearing nested instance (spec
          // 2026-08-28-layout-fill-and-grow-facts; hero acceptance test). A
          // TEXT property override re-renders at the master's own
          // text-auto-resize (usually WIDTH_AND_HEIGHT), so long copy makes
          // the instance run wide instead of wrapping the way the browser
          // did (the hero headline measured 1160x220 wrapped; the instance
          // rendered 1311px on one line and clipped). Verified live: an
          // instance's inner TEXT nodes ARE writable once their fonts are
          // loaded. Fires ONLY when the instance genuinely overflows its own
          // measured box — an atom whose natural size already matches its
          // measurement is untouched. Runs AFTER setProperties (text is
          // already overridden) and BEFORE the icon branch (icons carry no
          // TEXT, so they never enter here).
          // UNCONDITIONAL conform (round 8): the mismatch trigger was
          // fragile — ancestor sizing rules (the grid-child width) could
          // make FILL succeed before this check, so the width matched and
          // the wrap policy never ran (the lead collapsed to one clipped
          // 1742px line). Conforming to the measured box and applying the
          // wrap policy is idempotent truth, not a repair — run it for
          // every text-bearing instance with a measured box.
          if (child.box && child.box.w >= 1) {
            const instTexts = [];
            (function walkT(n) {
              if (n.type === 'TEXT') instTexts.push(n);
              if ('children' in n) for (const c of n.children) walkT(c);
            })(inst);
            if (instTexts.length) {
              try {
                // The MEASURED inner text node is the wrap authority (round
                // 7 — owner: "the heading is supposed to break at Built"):
                // the site constrains the heading text to 764px inside a
                // 1264px container, so conforming the text to the INSTANCE
                // width broke one word late. Its measured HEIGHT also tells
                // us the line count — a single-line label (button, chip)
                // must never wrap at all.
                // Copy inside a 1x1 sr-only clip (hideText's label) is never
                // drawn, so it is never the wrap authority (2026-11-29): it
                // measures as a one-glyph-wide column (al-dialog's close label
                // 10x72) and conformed the icon-only close button to 10px.
                const innerMeas = (function fT(n, hidden) {
                  const clipped = hidden || !!(n.box && n.box.w <= 1 && n.box.h <= 1);
                  if (n.text && n.box && !clipped) return n;
                  for (const c of (n.children || [])) { const r = fT(c, clipped); if (r) return r; }
                  return null;
                })(child, false);
                for (const tnode of instTexts) {
                  if (!tnode.visible || !tnode.characters.length) continue;
                  const fnts = tnode.getRangeAllFontNames(0, tnode.characters.length);
                  for (const fnt of fnts) await loadFontPair(fnt);
                  // Page-lane measured type metrics beat the variant's own
                  // (see fsPx note in the text-leaf branch). Family/weight
                  // too (round 6): a chip's mono label, a heading's page
                  // family — fontFam degrades to the master's family on any
                  // miss.
                  if (child.ffCss || child.fwCss) {
                    try { tnode.fontName = await fontFam(child.ffCss, weightStyleFromCss(child.fwCss) || 'Regular'); }
                    catch (e2) { /* keep master font */ }
                  }
                  if (child.fsPx) tnode.fontSize = child.fsPx;
                  if (child.lhPx) tnode.lineHeight = { unit: 'PIXELS', value: child.lhPx };
                  // Adjusted instance texts join the end-of-run text-style
                  // link pass (owner catch, round 10: the heading carried
                  // literal 48px metrics with NO style binding — instance
                  // inner texts never entered textNodes). Exact
                  // family/style/size matching protects against binding a
                  // style whose size the page clamps away.
                  textNodes.push(tnode);
                  const oneLine = innerMeas && innerMeas.box.h <= (child.fsPx ? child.fsPx * 1.9 : 40);
                  if (oneLine) {
                    // Preserve the master's fill policy for field values.
                    // WIDTH_AND_HEIGHT on a FILL node leaves its text centered
                    // in the allocated space despite textAlignHorizontal=LEFT.
                    tnode.textAutoResize = tnode.layoutSizingHorizontal === 'FILL' ? 'HEIGHT' : 'WIDTH_AND_HEIGHT';
                  } else {
                    // Multi-line: HEIGHT + FILL; the WRAP WIDTH is imposed
                    // by resizing the INSTANCE below — an instance's inner
                    // text node cannot be resized directly (silently locked,
                    // same restriction class as nested-instance geometry;
                    // the direct-resize attempt left the headline at the
                    // master's 420px, centered).
                    tnode.textAutoResize = 'HEIGHT';
                    try { tnode.layoutSizingHorizontal = 'FILL'; } catch (e) { /* not an auto-layout child */ }
                  }
                }
                // Conform the instance to the measured TEXT width for
                // multi-line content (round 7 — the site breaks the heading
                // at 764px inside a 1264px container; conforming to the
                // container broke one word late), else the node's own box.
                const oneLineInst = innerMeas && innerMeas.box.h <= (child.fsPx ? child.fsPx * 1.9 : 40);
                const wantInstW = (!oneLineInst && innerMeas && innerMeas.box.w >= 8)
                  ? Math.min(innerMeas.box.w, child.box.w)
                  : child.box.w;
                inst.resize(wantInstW, inst.height);
                // CONFORMED INTERIOR FILL (2026-11-29, gen-al-list). The conform
                // above makes the instance FIXED at its measured width, which is
                // often wider than the master's natural (hug) width. A master
                // frame that HUGs keeps its natural width, and the MASTER's own
                // alignment then decides where the spare width goes: the List
                // Item master centres its link, so a List's rows drew their copy
                // 14px right of the browser, past the List's own edge, and the
                // Row case's gaps went uneven (ink gaps 39 / 21 px where the
                // browser has 30 / 29). The measured subtree says what the browser did with
                // that width: an interior box whose measured width spans the
                // nested root (the SPANS-PARENT gate the instance itself answers
                // to, 95%) fills it (the list item link is width calc(100% -
                // xxs)). The conformed width is definite, so FILL is not
                // circular. Paired by NAME - the frame carries its element's
                // first BEM class (FIGMA-CLEANLINESS rule 4) - so a frame named
                // anything else is never touched (a positive guard). Scope: the
                // instance's own direct FRAME children, horizontal sizing only,
                // and only when the instance took its OWN measured box (not the
                // multi-line text-width conform). TEXT keeps the REWRAP policy
                // above; nested instances keep their own size. A FILL that does
                // not stick is named.
                // DESCENDING (2026-11-29, gen-al-search): the same pairing, one
                // level at a time, below every paired frame whose width is now
                // definite (FILL or FIXED). The Input master's bordered box
                // (al-c-input__input) HUGs inside its FILL al-c-input__container,
                // so the direct-children pass widened the container and left the
                // box at its natural 104-128px while the browser draws it the full
                // width (input.al-c-input__input measures 223 of 223): Search,
                // Select, Combobox and both date pickers showed a short field.
                // Each level answers to the same gate against its OWN measured
                // parent, and the descent stops at anything unpaired, at a HUG
                // frame (a FILL child of a hug frame would shrink it) and at
                // nested instances.
                if (wantInstW === child.box.w && (inst.layoutMode === 'HORIZONTAL' || inst.layoutMode === 'VERTICAL')) {
                  const firstClassOf = (m) => String((m && m.cls) || '').split(/\s+/)[0];
                  const fillInterior = (frame, measured) => {
                    const measuredKids = (measured.children || []).filter((m) => m && !m.spacer && m.box && m.box.w > 2 && m.box.h > 2);
                    const contentW = frame.width - (frame.paddingLeft || 0) - (frame.paddingRight || 0);
                    for (const k of frame.children) {
                      if (k.type !== 'FRAME' || !k.visible || k.layoutPositioning === 'ABSOLUTE') continue;
                      const twins = measuredKids.filter((m) => firstClassOf(m) === k.name);
                      if (twins.length !== 1 || !(twins[0].box.w >= measured.box.w * 0.95)) continue;
                      // Wider than the content box too (2026-11-30, regen-al-toast): the
                      // Progress master's FIXED 240px track overhung the toast's 172px bar,
                      // although the browser's track spans its host exactly. Spanning is
                      // the fact; FILL is right whichever way the master's width is off.
                      if (k.layoutSizingHorizontal !== 'FILL' && Math.abs(k.width - contentW) > 0.5) {
                        try { k.layoutSizingHorizontal = 'FILL'; } catch (e) { /* named below */ }
                        if (k.layoutSizingHorizontal === 'FILL') NESTED_INTERIOR_FILLED.push(child.component + ':' + k.name);
                        else { misses.add('nested-interior-fill-ignored:' + child.component + ':' + k.name); continue; }
                      }
                      const definite = k.layoutSizingHorizontal === 'FILL' || k.layoutSizingHorizontal === 'FIXED';
                      if (definite && (k.layoutMode === 'HORIZONTAL' || k.layoutMode === 'VERTICAL')) fillInterior(k, twins[0]);
                    }
                    // REPLACED-LEAF TEXT FILL (2026-11-30, gen-al-date-picker). A paired
                    // frame whose measured twin is a childless box with no measured text (or only its placeholder)
                    // is a replaced element (input.al-c-input__input): its copy is the
                    // value/placeholder the measurement cannot see, drawn across its whole
                    // content box. Its one TEXT child stands in for that box, so it fills
                    // (one line, clipped, as an input renders). Without this the HUG
                    // placeholder pulled Icon After next to the copy (Date Picker
                    // Label=Shown) while the browser pins it to the right edge.
                    const defW = frame.layoutSizingHorizontal === 'FILL' || frame.layoutSizingHorizontal === 'FIXED';
                    if (frame !== inst && defW && frame.layoutMode === 'HORIZONTAL' && !(measured.children || []).length && (!measured.text || measured.placeholder)) {
                      const texts = frame.children.filter((c) => c.type === 'TEXT' && c.visible);
                      if (texts.length === 1) {
                        const t = texts[0];
                        try { t.layoutSizingHorizontal = 'FILL'; t.textAutoResize = 'HEIGHT'; t.textTruncation = 'ENDING'; t.maxLines = 1; } catch (e) { /* named below */ }
                        if (t.layoutSizingHorizontal === 'FILL') NESTED_INTERIOR_FILLED.push(child.component + ':' + frame.name + '/' + t.name);
                        else misses.add('nested-leaf-text-fill-ignored:' + child.component + ':' + frame.name);
                      }
                    }
                  };
                  fillInterior(inst, child);
                }
              } catch (e) { misses.add('nested-text-rewrap-failed:' + child.component + ':' + e.message); }
            }
          }
          // INSTANCE STYLE DIVERGENCE (page lane; user-reported on chips —
          // learnings note 2026-08-28 #5): a page may restyle a component
          // instance (.sl-token-chip over al-chip), which the stock set
          // cannot show. Measured literal styles override the instance's own
          // face: root fill/stroke/radii, and text color recolored on TEXT
          // descendants only — never a nested instance's own root paint (the
          // Phosphor negative-space rule, generalized). Fields exist only on
          // snippet pseudo-contracts, so library composites are untouched.
          if (child.bgCss || child.bcCss || child.fcCss || child.radPx) {
            try {
              if (child.bgCss) { const lp = cssSolid(child.bgCss); if (lp) inst.fills = [lp]; }
              if (child.bcCss && child.bwPx > 0) {
                const sp = cssSolid(child.bcCss);
                if (sp) { inst.strokes = [sp]; inst.strokeAlign = 'INSIDE'; inst.strokeWeight = child.bwPx; }
              }
              if (child.radPx) {
                inst.topLeftRadius = child.radPx[0]; inst.topRightRadius = child.radPx[1];
                inst.bottomRightRadius = child.radPx[2]; inst.bottomLeftRadius = child.radPx[3];
              }
              if (child.fcCss) {
                const fp = cssSolid(child.fcCss);
                if (fp) {
                  (function recolorTexts(n) {
                    for (const c of (n.children || [])) {
                      if (c.type === 'TEXT') { try { c.fills = [fp]; } catch (e2) { /* locked/uneditable */ } }
                      if (c.type !== 'INSTANCE' && 'children' in c) recolorTexts(c);
                    }
                  })(inst);
                }
              }
            } catch (e) { misses.add('instance-style-override-failed:' + child.component); }
          }
          // Nested-icon glyph (chip's ALIconClose -> Phosphor 'x'): swap the
          // wrapper's nested instance, size to the MEASURED box, recolor to
          // the inherited (variant-aware) content color — same swap/recolor
          // conventions as slot icons (T29 instance boundaries respected).
          // Ordered array form ({"al-icon": ["minus","plus"]}): icons are
          // consumed in document order per variant (input-stepper's [-][+]),
          // matching the template's own order. String form applies to every
          // occurrence.
          const glyphSpec = NESTED_ICON_GLYPHS[child.component];
          let glyphName = glyphSpec;
          if (Array.isArray(glyphSpec)) {
            const cur = iconCursor || {};
            const i = cur[child.component] || 0;
            glyphName = glyphSpec[Math.min(i, glyphSpec.length - 1)];
            cur[child.component] = i + 1;
          }
          // Per-variant form: this row's own axis values pick the glyph (the
          // interaction State included, as State).
          glyphName = glyphForVariant(glyphName, Object.assign({}, axisValues || {}, state ? { State: state } : {}));
          // SIZE / SWAP / RECOLOR ARE THREE INDEPENDENT STEPS (fixed 2026-08-27).
          // They used to share one "if (glyphName && nestedGlyphByName[glyphName])"
          // guard, so an UNRESOLVED Phosphor glyph skipped the recolor too — the
          // wrapper instance was still placed, keeping the cached glyph its owner
          // last bootstrapped (PaperPlaneTilt) AND a hardcoded white fill. That
          // presented as "al-chip's dismiss icon is the wrong COLOR" when the real
          // cause was a missing icon two steps upstream, and it made every variant's
          // icon ignore the row's content-color delta. Being declared in
          // NESTED_ICON_GLYPHS is what marks this child as an icon; whether its glyph
          // resolved is a separate question, and must not gate the other two steps.
          if (glyphSpec !== undefined) {
            if (child.box && child.box.w >= 1) {
              try { inst.layoutSizingHorizontal = 'FIXED'; inst.layoutSizingVertical = 'FIXED'; } catch (e) { /* not an auto-layout child */ }
              try { inst.resize(child.box.w, child.box.h); } catch (e) { /* keep natural size */ }
            }
            if (glyphName && nestedGlyphByName[glyphName]) {
              // The glyph is a DESCENDANT, not a direct child: the current Icon
              // master nests it inside a native SLOT ('icon Container'). The
              // direct-children lookup found nothing, swapped nothing and said
              // nothing, so every set kept the master's bootstrap glyph (Banner
              // 3570:1351 shows ArrowArcLeft where 'Info' was curated). The
              // $glyphs path below already searched this way.
              let nestedIconInst = null;
              try { nestedIconInst = inst.findOne((c) => c.type === 'INSTANCE'); } catch (e) { nestedIconInst = null; }
              if (nestedIconInst) {
                try { nestedIconInst.swapComponent(nestedGlyphByName[glyphName]); } catch (e) { misses.add('nested-icon-swap-failed:' + child.component); }
              } else {
                misses.add('nested-icon-has-no-glyph-instance:' + child.component + ':' + glyphName);
              }
            } else if (glyphName) {
              // Named but unresolvable — a new glyph needs a human to bootstrap one
              // in-file instance first (T28/trap 8). Reported, never silently ignored.
              misses.add('nested-icon-glyph-unresolved:' + child.component + ':' + glyphName);
            }
            // Recolor regardless: an icon inherits "currentColor" in the browser, so
            // it must follow this row's resolved content color even when the glyph
            // itself could not be swapped.
            //
            // The MEASURED svg paint wins when it names its own token (2026-11-29):
            // measure-lib resolves each shape's fill through the component hooks
            // (--al-icon-fill), so an alert's status icon is the alert's TONE
            // (content/success-default ...), not the ink colour around it — the
            // tone is what the icon means. A fill token that merely equals the
            // case root's colour was inherited and follows the ROW instead (trap
            // 9, the same rule as text), and a currentColor fill with no token
            // anywhere up the walk takes the content default, like a text leaf —
            // never the measured light-mode literal.
            const svgFill = (function firstSvgFill(n) {
              if (n.svg) for (const s of (n.svg.shapes || [])) if (s.fill) return s.fill;
              for (const c of (n.children || [])) { const r = firstSvgFill(c); if (r) return r; }
              return null;
            })(child);
            const ownIconFill = svgFill && svgFill.figma && svgFill.figma !== caseRootColor ? svgFill.figma : null;
            const iconPaintVar = ownIconFill || nodeColor || (svgFill && svgFill.figma) || (svgFill && svgFill.currentColor ? 'theme/color/content/neutral-default' : null);
            const ip = await boundSolid(iconPaintVar);
            if (ip) recolorIconChildren(inst, ip);
          }
          // ABSOLUTE NESTED INSTANCE (2026-11-29, repair-al-toast): a nested
          // component its composite positions out of flow (a curated overlay
          // whose HOST is absolute: al-toast's close button) leaves the flow
          // only now, after every step above sized and dressed it, and moves to
          // its containing block (placeOverlay). In flow it made every
          // dismissible toast 72px tall instead of 44/56.
          if (child.absPos) placeOverlay(inst, child, parent, 'overlay-place-failed:' + child.component);
          continue;
        }
        // SPACER (measured 2026-11-29): an in-flow visibility:hidden node paints
        // nothing but keeps its box (the last stepper item's connector). It
        // used to fall through as content-less and vanish, so every variant
        // that has one hugged smaller than the browser. Reserved as an
        // unpainted frame of the measured box. A zero-area spacer contributes
        // nothing in CSS except the parent's gap around it, so it is kept only
        // where the parent has one (al-accordion-panel's collapsed body is
        // 175x0 under a display:block parent: dropped).
        if (child.spacer && !(child.children || []).length) {
          if (insetRec) insetRec.done = true; // an unpainted reservation: its inline offset shows nothing
          const sw = child.box ? child.box.w : 0;
          const sh = child.box ? child.box.h : 0;
          const nt = (node && node.tokens) || {};
          const parentHasGap = !!(nt['gap'] || nt['column-gap'] || nt['row-gap'] || (node && node.gapPx));
          if ((sw >= 1 && sh >= 1) || parentHasGap) {
            const sp = figma.createFrame();
            sp.name = child.cls ? String(child.cls).split(/\s+/)[0] : child.tag;
            parent.appendChild(sp);
            sp.fills = [];
            // A leading block inset above an unpainted reservation is the
            // same empty space as a taller reservation.
            if (blockInsetRec) blockInsetRec.done = true;
            sp.resize(Math.max(sw, 0.01), Math.max(sh + (blockInsetRec ? blockInsetRec.px : 0), 0.01));
          }
          continue;
        }
        // INLINE SVG (G4): vectors from the measured svg fact, each shape's
        // paint bound to its token variable — never the paint-less path
        // leaves, which used to miss as leaf-no-paint:path (al-spinner,
        // al-logo). A page-lane raster of the same element keeps the raster
        // path below, unchanged.
        if (child.svg && !child.imgB64 && !child.imgRef) {
          const host = await buildSvgVectors(child, parent);
          if (host) bindNum(host, 'opacity', t['opacity']);
          continue;
        }
        // TEXT-BEARING LEAF: a childless node carrying its OWN color token
        // reads as a text wrapper (breadcrumbs' inner label link, a legend, a
        // field-note line). It renders as a real TEXT node — colored by its
        // own (state-overridden) color binding, wired to the set's Text
        // property by the post-combine loop (findOwnNode takes the first).
        // Anatomy carries no literal copy (schema), so the characters are
        // the component's display-name placeholder — capture of real leaf
        // text (e.g. the '/' separator glyph) is a named measurement-pass
        // gap, not fabricated here.
        // Curated literal-text leaf (TEXT_CONTENT): the class names a node
        // whose template renders a known literal (the '/' separator). Its
        // color falls back to the nearest ancestor's color binding — the
        // same inheritance the CSS actually uses (the separator div inherits
        // the li's color) — and it lives in its own container, so sibling
        // hover/pill styling never touches it.
        const literal = !child.component && child.cls
          ? String(child.cls).split(/\s+/).map((cl) => TEXT_CONTENT[cl]).find(Boolean)
          : null;
        if (literal) {
          const tn = figma.createText();
          // NAMED 'Literal: …' so the post-combine Text-property wiring can
          // SKIP it — wiring the set's Text property onto a literal glyph
          // replaces the '/' with the property's default (found live: the
          // separator rendered "Breadcrumbs Item" because BFS reached this
          // direct child before the deeper label text).
          tn.name = 'Literal: ' + literal;
          tn.fontName = await font(styleFromWeightVar(t['font-weight']) || 'Regular');
          tn.characters = literal;
          tn.fontSize = LABEL_FONT_SIZE;
          parent.appendChild(tn);
          const ownColorL = t['color'] && t['color'] !== caseRootColor ? t['color'] : null;
          // Fallback face: with NO measured color anywhere up the chain the
          // text kept createText's literal black, which is invisible on a
          // dark sheet and never re-resolves with the theme mode. Content
          // text is content/default by definition (2026-08-28, sl T7).
          const paint = await boundSolid(ownColorL || nodeColor || 'theme/color/content/neutral-default');
          if (paint) tn.fills = [paint];
          textNodes.push(tn);
          continue;
        }
        // Text-bearing leaf: MEASURED copy first (anatomy.text — the real
        // rendered string: 'Checkbox label', '/'), else a color-carrying
        // leaf falls back to the Text property default. Color: the node's
        // own binding, else inherited (the CSS cascade the anatomy actually
        // had).
        /**
         * A FORM CONTROL IS A BOX, NOT A TEXT NODE.
         *
         * isTextLeaf treats "childless + carries a color token" as text, which
         * is right for a legend or a field-note line. An input / textarea /
         * select satisfies exactly that test - childless, and it carries color
         * for the value it would display - but it is a SURFACE: border,
         * background, radius, measured box. Classified as text it rendered as a
         * TEXT node carrying the set's Text-property default, so al-input's
         * generated set showed a stray duplicate "Label" where the field should
         * be and no field box at all (measured 2026-08-31: the container came
         * out 35x18 against a measured 227x48).
         *
         * Excluding these tags lets the node fall through to the childless-leaf
         * branch below, which already draws the right thing - a frame at the
         * measured box with the background/border/radius bindings.
         *
         * Keyed on the anatomy's own tag, not on the presence of box facts: a
         * genuine text wrapper can legitimately carry a background tint, so
         * "has a background" would misfire on it, while the tag cannot.
         *
         * NOTE: no backticks in comments here - trap 3.
         */
        // An empty control's measured PLACEHOLDER (child.placeholder) is its text, so it
        // is drawn as one (al-command-palette's search input, 2026-11-30).
        const isFormControl = ['input', 'textarea', 'select'].indexOf(String(child.tag)) !== -1 && !child.placeholder;
        // G1: a painted text leaf becomes a box holding its text (see
        // promoteTextBox). Promoted, it has a child, so it is no longer a text
        // leaf and the container path below draws it.
        if (OPS.anatomySource !== 'measured-page' && !isFormControl && !(child.children || []).length && !child.component
          && (child.text || t['color'])
          && !(node && child.tag === node.tag && (child.cls || null) === (node.cls || null))
          && hasOwnBoxFacts(child, STATE_TOKENS_BY_PATH[childPath] ? { ...STATE_TOKENS_BY_PATH[childPath], ...t } : t)) {
          child = promoteTextBox(child, t);
        }
        const isTextLeaf = !isFormControl && !(child.children || []).length && !child.component && (child.text || t['color']);
        if (isTextLeaf) {
          const tn = figma.createText();
          // PAGE-lane texts are ALL literal — a section is not a
          // parameterized component, and the Text-property wiring stamps its
          // default over whichever 'Label' it picks (it took the footer's
          // quote, then the cite, in successive rounds). Literal: names are
          // never wired (trap 7's convention). A component text is named for
          // what it is in code (textLayerName).
          tn.name = textLayerName(child, node);
          // Weight: token first, then the page-lane measured font-weight
          // literal (the lead rendered Bold when the site says 400 — hero
          // round 4). Family: the measured per-node family (round 6 — the
          // site mixes Plex Sans/Mono; the masters' single display family
          // was wrong for kicker, lead, chips and terminal alike).
          tn.fontName = await fontFam(child.ffCss, styleFromWeightVar(t['font-weight']) || weightStyleFromCss(child.fwCss) || 'Regular');
          const textProp = OPS.componentProperties.find((p) => p.name === 'Text');
          tn.characters = child.text || (textProp && textProp.default) || 'Label';
          if (OPS.anatomySource === 'measured-page') tn.name = 'Literal: ' + String(tn.characters).slice(0, 24);
          tn.fontSize = LABEL_FONT_SIZE;
          // PAGE-lane literal type metrics (hero learnings note 2026-08-28):
          // generate-snippet attaches the measured USED font-size/line-height
          // as fsPx/lhPx — a page legally overrides component type with
          // clamp()/local CSS, so the measured value outranks the label
          // default (and the token, which reports the authored var, not the
          // clamped used size). Absent on library contracts: no-op there.
          if (child.fsPx) tn.fontSize = child.fsPx;
          if (child.lhPx) tn.lineHeight = { unit: 'PIXELS', value: child.lhPx };
          if (child.lhPx && OPS.anatomySource !== 'measured-page') measuredLineHeight.set(tn, child.lhPx);
          applyTextFacts(tn, child);
          // PADDING WRAPPER (round 8 — the terminal body's 20/24 padding):
          // a text leaf emitted as bare TEXT loses its padding box. Real
          // measured padding gets a transparent auto-layout wrapper that
          // carries the padding (and the leaf's own bg tint), and the FILL
          // treatment moves to the wrapper.
          const leafPad = (child.padPx && child.padPx.some(function (p) { return p > 1; }) ? child.padPx : null)
            // Recovered margins ride the same wrapper (round 9): trailing
            // padding on a transparent hug box spaces siblings exactly like
            // the margin did (the kicker's margin-bottom: 20).
            || (child.mbPx || child.mrPx ? [0, 0, 0, 0] : null);
          let holder = parent;
          if (leafPad) {
            const wrapF = figma.createFrame();
            wrapF.name = child.cls ? String(child.cls).split(/\s+/)[0] : child.tag;
            parent.appendChild(wrapF);
            wrapF.fills = [];
            wrapF.layoutMode = 'VERTICAL';
            wrapF.primaryAxisSizingMode = 'AUTO';
            wrapF.counterAxisSizingMode = 'AUTO';
            wrapF.paddingTop = leafPad[0]; wrapF.paddingRight = leafPad[1] + (child.mrPx || 0);
            wrapF.paddingBottom = leafPad[2] + (child.mbPx || 0); wrapF.paddingLeft = leafPad[3];
            if (child.bgCss) { const bp = cssSolid(child.bgCss); if (bp) wrapF.fills = [bp]; }
            try {
              const psw = parent.layoutSizingHorizontal;
              if (parent.layoutMode === 'VERTICAL' && (psw === 'FIXED' || psw === 'FILL')) wrapF.layoutSizingHorizontal = 'FILL';
            } catch (e) { /* not an auto-layout child */ }
            holder = wrapF;
          }
          holder.appendChild(tn);
          // Inside a parent with a DEFINITE width, a text leaf must WRAP to
          // that width rather than dictate it. Left auto-sizing, a sentence
          // renders as one very long line and overflows every ancestor - the
          // banner's message did exactly that at 581px inside a 528px row.
          // SPANS-PARENT gate for text (2026-11-29, gen-al-avatar; the same
          // 95% test the nested-instance gate above uses, FIGMA-CLEANLINESS
          // rule 7): a ONE-line leaf whose MEASURED box is narrower than its
          // parent's measured box never filled that parent in the browser -
          // the parent's flex alignment placed it (al-avatar's initials:
          // 21.9px wide, centred in the 40px circle by justify-content and
          // align-items center). Filled, it renders LEFT-aligned (Figma's
          // default; no text-align fact is measured). So when the parent's
          // auto-layout alignment along the text's inline axis is CENTER or
          // MAX, the leaf keeps hug and that alignment places it, as the
          // browser did. Where the alignment is MIN, hug and fill draw the
          // text in the same place, so the leaf keeps FILL and the
          // wrap-at-the-container behaviour CSS gives longer copy. A
          // multi-line leaf (taller than 1.9 font sizes, the rewrap rule's
          // line test) and a growing leaf always fill and wrap - the banner
          // case above. Component lane only, like G1: the page lane pairs its
          // nodes positionally.
          let textKeepsHug = false;
          if (OPS.anatomySource !== 'measured-page' && holder === parent
            && !(child.layout && child.layout.grow)
            && child.box && node && node.box && node.box.w >= 1
            && child.box.w < node.box.w * 0.95
            && child.box.h <= (child.fsPx ? child.fsPx * 1.9 : 40)) {
            try {
              const inlineAlign = parent.layoutMode === 'HORIZONTAL' ? parent.primaryAxisAlignItems : parent.counterAxisAlignItems;
              textKeepsHug = inlineAlign === 'CENTER' || inlineAlign === 'MAX';
            } catch (e) { /* not an auto-layout frame */ }
          }
          try {
            const ps = holder.layoutSizingHorizontal;
            if (textKeepsHug) { /* hug: the parent's alignment places it */ }
            else if (ps === 'FIXED' || ps === 'FILL' || (holder !== parent && holder.layoutMode === 'VERTICAL' && holder.layoutSizingHorizontal === 'FILL')) {
              tn.textAutoResize = 'HEIGHT';
              tn.layoutSizingHorizontal = 'FILL';
              if (child.box && child.box.h <= (child.fsPx ? child.fsPx * 1.9 : 40)) ONE_LINE_FILL.push(tn);
            }
          } catch (e) { /* not an auto-layout child */ }
          const ownColor = t['color'] && t['color'] !== caseRootColor ? t['color'] : null;
          // Token first; then the page-lane measured color literal; the
          // theme content/default fallback only when neither exists.
          const paint = await boundSolid(ownColor || nodeColor || (child.fcCss ? null : 'theme/color/content/neutral-default'));
          if (paint) tn.fills = [paint];
          else if (child.fcCss) { const lp = cssSolid(child.fcCss); if (lp) tn.fills = [lp]; }
          // COLORED RUNS (round 7 — the terminal's green ticks / red
          // prompt): per-range fills measured by the preformatted-block
          // branch, applied over the base fill. Out-of-range runs are
          // skipped, never a throw.
          if (child.runs && child.runs.length) {
            for (const run of child.runs) {
              const rp = cssSolid(run.color);
              // measure-lib emits {start, end, color} — NOT offset/length
              // (round 8: the offset/length reader matched nothing, so no
              // run color ever applied and the terminal body stayed
              // single-color).
              const rs = run.start;
              const re2 = run.end;
              if (rp && typeof rs === 'number' && typeof re2 === 'number' && re2 > rs && rs >= 0 && re2 <= tn.characters.length) {
                try { tn.setRangeFills(rs, re2, [rp]); } catch (e3) { /* range straddles style boundary */ }
              }
            }
          }
          // MARGIN-AUTO child (round 7 — the terminal title at the bar's far
          // end): expressed as an absolute child at its measured offset
          // (placeOverlay: its containing block and anchors when measured).
          if (child.absPos) placeOverlay(tn, child, parent, 'snippet-abs-pos-failed:Label');
          bindNum(tn, 'opacity', t['opacity']);
          textNodes.push(tn);
          continue;
        }
        // Childless GLYPH leaf (Checkbox walkthrough): its size is a
        // measured code fact (anatomy.box — Sass size() literals never
        // surface as tokens), its visibility is its paint. No paint (a
        // native input under a custom control, radius-only) or a 0×0 box
        // (a resting ripple) -> nothing to draw, skipped entirely.
        if (!(child.children || []).length && !child.component) {
          // Browsers split the border shorthand — a measured case can carry
          // border-top-color with no plain border-color (Checkbox's Off box).
          const glyphBorderColor = t['border-color'] || t['border-top-color'];
          const glyphBorderWidth = t['border-width'] || t['border-top-width'];
          // Page-lane literal paints count here too (hero round 4): a
          // rasterised texture/murmur overlay or a literal-styled surface is
          // a childless leaf with EMPTY tokens — the token-only hasPaint
          // check silently skipped (continue) both hero background layers
          // (found by walk-trace instrumentation; nothing downstream ever
          // saw them). NOTE: no backticks in comments here — trap 3.
          const hasPaint = t['background-color'] || glyphBorderColor
            || child.imgB64 || child.imgRef || child.gridTex || child.bgCss || (child.bcCss && child.bwPx > 0)
            // A gradient-only fill (al-skeleton's bar) or a shadow-only box is
            // visible paint too — it used to be skipped as paint-less.
            || (child.gradients && child.gradients.length) || (child.shadow && child.shadow.length);
          const bw = child.box ? child.box.w : 0;
          const bh = child.box ? child.box.h : 0;
          // An EMPTY TABLE CELL is a column slot, not nothing: table cells are
          // always in flow, so its measured box is space the row really
          // reserves (al-calendar's leading blanks; skipped, day 1 moved under
          // Sunday). Reserved unpainted, like a spacer. Other paint-less
          // leaves may be overlays (a native input under a custom control),
          // which no component-lane fact can tell apart, so they still skip.
          if (!hasPaint && bw >= 1 && bh >= 1 && child.layout && child.layout.display === 'table-cell') {
            const cellBox = figma.createFrame();
            cellBox.name = child.cls ? String(child.cls).split(/\s+/)[0] : child.tag;
            parent.appendChild(cellBox);
            cellBox.fills = [];
            cellBox.resize(bw, bh);
            continue;
          }
          if (!hasPaint || bw < 1 || bh < 1) {
            if (t['outline-color']) pendingOutline = { color: t['outline-color'], width: t['outline-width'], offset: t['outline-offset'] };
            /**
             * NAME THE SKIP. A 0x0 box or an unpainted native control under a
             * custom one is a legitimate nothing-to-draw, but a leaf that IS
             * meant to be visible and happens to carry no paint vanishes here
             * without a trace - which is how al-input-stepper's value segment
             * came out missing (v2 moved the border and surface up to __body,
             * leaving the inner input transparent, and an input has no DOM text
             * to fall back to). Silence is the one failure mode that costs a
             * debugging round; a named miss costs nothing.
             */
            if (bw >= 1 && bh >= 1) misses.add('leaf-no-paint:' + (child.cls ? String(child.cls).split(/\s+/)[0] : child.tag));
            if (insetRec) insetRec.done = true; // nothing drawn, so no inset to place
            continue;
          }
          const g = figma.createFrame();
          g.name = child.cls ? String(child.cls).split(/\s+/)[0] : child.tag;
          parent.appendChild(g);
          g.fills = [];
          markClip(g, child);
          g.resize(bw, bh);
          // ABSOLUTE OVERLAY (texture/murmur — same rule as the container
          // branch): measured offset, document order preserves z-order.
          if (child.absPos) placeOverlay(g, child, parent, 'snippet-abs-pos-failed:' + g.name);
          { const p2 = await boundSolid(t['background-color']); if (p2) g.fills = [p2]; }
          if (!t['background-color'] && child.bgCss) { const lp = cssSolid(child.bgCss); if (lp) g.fills = [lp]; }
          // NATIVE GRID TEXTURE (round 6, owner principle: CSS-described
          // paint becomes VECTORS, raster is last resort): hairline
          // rectangles at the parsed pitch — crisp at any zoom,
          // recolorable, and structurally immune to the raster-contamination
          // class. Wins over imgB64 (generate-snippet already withholds the
          // raster when gridTex parsed).
          if (child.gridTex) {
            const gt = child.gridTex;
            const lineP = cssSolid(gt.color);
            if (lineP) {
              if (gt.vertical && gt.pitchX >= 4) {
                for (let gx = 0; gx <= bw; gx += gt.pitchX) {
                  const r = figma.createRectangle();
                  r.name = 'grid-v';
                  r.resize(1, Math.max(bh, 1));
                  r.fills = [lineP];
                  g.appendChild(r);
                  r.x = gx; r.y = 0;
                }
              }
              if (gt.horizontal && gt.pitchY >= 4) {
                for (let gy = 0; gy <= bh; gy += gt.pitchY) {
                  const r = figma.createRectangle();
                  r.name = 'grid-h';
                  r.resize(Math.max(bw, 1), 1);
                  r.fills = [lineP];
                  g.appendChild(r);
                  r.x = 0; r.y = gy;
                }
              }
            }
          } else if (child.imgRef) {
            IMAGE_TARGETS.push({ id: g.id, path: childPath });
          } else if (child.imgB64) {
            try {
              const img = figma.createImage(figma.base64Decode(child.imgB64));
              g.fills = [{ type: 'IMAGE', scaleMode: 'FILL', imageHash: img.hash }];
            } catch (e) { misses.add('snippet-image-fill-failed:' + g.name); }
          }
          if (!child.gridTex && !child.imgRef && !child.imgB64) await applyGradients(g, child.gradients, child.box, g.name);
          await applyShadow(g, t['box-shadow'], child.shadow, g.name);
          if (bindCorners(g, t)) { /* token-bound, per corner (G8) */ }
          else if (child.radPx) {
            g.topLeftRadius = child.radPx[0]; g.topRightRadius = child.radPx[1];
            g.bottomRightRadius = child.radPx[2]; g.bottomLeftRadius = child.radPx[3];
          }
          if (glyphBorderColor) {
            const sp = await boundSolid(glyphBorderColor);
            if (sp) { g.strokes = [sp]; g.strokeAlign = 'INSIDE'; g.strokeWeight = 2; bindNum(g, 'strokeWeight', glyphBorderWidth); }
          } else if (child.bcCss && child.bwPx > 0) {
            const sp2 = cssSolid(child.bcCss);
            if (sp2) {
              g.strokes = [sp2];
              g.strokeAlign = 'INSIDE';
              if (child.bw4) {
                try {
                  g.strokeTopWeight = child.bw4[0]; g.strokeRightWeight = child.bw4[1];
                  g.strokeBottomWeight = child.bw4[2]; g.strokeLeftWeight = child.bw4[3];
                } catch (e) { g.strokeWeight = child.bwPx; }
              } else g.strokeWeight = child.bwPx;
            }
          }
          bindNum(g, 'opacity', t['opacity']);
          // Curated glyph vector (check / indeterminate dash — copied from
          // the component's own stylesheet masks, colored by the token the
          // CSS ::before layer binds).
          const clsTokens = child.cls ? String(child.cls).split(/\s+/) : [];
          const glyph = GLYPHS.find((gl) => clsTokens.includes(gl.class)
            && Object.entries(gl.when || {}).every(([ax, val]) => (axisValues || {})[ax] === val));
          if (glyph && glyph.svg) {
            // glyph.boxColor: the CSS ::before layer covers the whole box in
            // its own color, with the mark as a mask cutout showing the box
            // bg through — so the VISIBLE square is the ::before color and
            // the mark is the underlying bg. Mirrored exactly: box fill
            // rebinds to boxColor, the vector takes the underlying color.
            if (glyph.boxColor) { const bp = await boundSolid(glyph.boxColor); if (bp) g.fills = [bp]; }
            try {
              const sv = figma.createNodeFromSvg(glyph.svg);
              g.appendChild(sv);
              sv.x = 0; sv.y = 0;
              // createNodeFromSvg's wrapper frame carries its own fill —
              // cleared BEFORE recoloring, or the recolor paints the whole
              // wrapper and buries the mark (found live: a solid square over
              // the box instead of a check).
              sv.fills = [];
              const gp = await boundSolid(glyph.color);
              if (gp) recolorIconTree(sv, gp);
            } catch (e) { misses.add('glyph-svg-failed:' + glyph.class); }
          }
          // Hoisted focus ring: wrap the glyph in an offset, stroked frame.
          if (pendingOutline) {
            const ring = figma.createFrame();
            ring.name = 'Focus Ring';
            ring.layoutMode = 'HORIZONTAL';
            ring.primaryAxisSizingMode = 'AUTO';
            ring.counterAxisSizingMode = 'AUTO';
            ring.fills = [];
            parent.appendChild(ring);
            bindNum(ring, 'paddingTop', pendingOutline.offset);
            bindNum(ring, 'paddingBottom', pendingOutline.offset);
            bindNum(ring, 'paddingLeft', pendingOutline.offset);
            bindNum(ring, 'paddingRight', pendingOutline.offset);
            const rp = await boundSolid(pendingOutline.color);
            if (rp) { ring.strokes = [rp]; ring.strokeAlign = 'INSIDE'; ring.strokeWeight = 2; bindNum(ring, 'strokeWeight', pendingOutline.width); }
            ring.appendChild(g);
            pendingOutline = null;
          }
          continue;
        }
        const hasContent = (child.children || []).length || Object.keys(t).length || child.component
          // Page-lane literal paints count as content: a raster overlay
          // (texture/murmur) or a literal-styled surface has no token yet
          // absolutely must build (hero round 4).
          || child.imgB64 || child.imgRef || child.bgCss || child.bcCss;
        if (!hasContent) { if (insetRec) insetRec.done = true; continue; } // bare structural leaf (ripple spans etc.) — nothing canvas-expressible to build, so no inset to place
        const f = figma.createFrame();
        // An annotated child whose set did not resolve renders as a coarse
        // frame NAMED for the missing component, so the gap is visible on
        // canvas as well as in missingVars.
        f.name = child.component ? child.component + ' (set unresolved)' : (child.cls ? String(child.cls).split(/\s+/)[0] : child.tag);
        parent.appendChild(f);
        f.fills = [];
        markClip(f, child);
        // ABSOLUTE OVERLAY (page lane; hero round 4): the hero's texture and
        // murmur layers are position:absolute stacked BEHIND the content.
        // Auto layout would stack them as flow siblings; layoutPositioning
        // ABSOLUTE keeps them as overlays at their measured offset, sized to
        // their measured box (resize's both-axes-FIXED side effect is exactly
        // right for an overlay). Document order preserves z-order.
        if (child.absPos && child.box) {
          placeOverlay(f, child, parent, 'snippet-abs-pos-failed:' + f.name);
          if (f.layoutPositioning === 'ABSOLUTE') {
            try { f.resize(Math.max(child.box.w, 1), Math.max(child.box.h, 1)); }
            catch (e) { misses.add('snippet-abs-pos-failed:' + f.name); }
          }
        }
        const isFlex = !!(child.layout && (child.layout.display === 'flex' || child.layout.display === 'inline-flex'));
        // Axis comes from 'display', NOT from 'direction' — see layoutAxisFor.
        // Reading 'direction' unconditionally forced HORIZONTAL onto every
        // block-level container (193 block + 62 list-item + 65 table-cell +
        // the table groups = 327 of the 433 non-flex nodes, across 53 of the
        // 103 contracts), which is trap 24's al-tabs defect reproduced on
        // every composite's INNER frames rather than on its root.
        f.layoutMode = layoutAxisFor(child.layout);
        // Figma honours layoutWrap on HORIZONTAL auto-layout only, so the
        // gate is on the RESOLVED axis. The try/catch is belt-and-braces for
        // older plugin API versions — not verified to throw, just not worth
        // failing a whole generation run over.
        if (f.layoutMode === 'HORIZONTAL' && layoutWrapsFor(child.layout)) {
          try { f.layoutWrap = 'WRAP'; } catch (e) { /* older plugin API */ }
        }
        // INLINE FLOW (footer round 5): a block box whose children are all
        // inline-level flows HORIZONTALLY, roughly text-axis centered.
        if (child.inlineFlow) { f.layoutMode = 'HORIZONTAL'; f.counterAxisAlignItems = 'CENTER'; }
        // align-items/justify-content are real facts for GRID too (round 8
        // — the hero's two-column grid uses align-items flex-end, which is
        // what bottom-aligns the terminal aside). No backticks here: trap 3.
        if (isFlex || (child.layout && child.layout.display === 'grid')) {
          f.counterAxisAlignItems = child.layout.align === 'center' ? 'CENTER' : child.layout.align === 'flex-end' ? 'MAX' : 'MIN';
          f.primaryAxisAlignItems = child.layout.justify === 'center' ? 'CENTER' : child.layout.justify === 'flex-end' ? 'MAX' : child.layout.justify === 'space-between' ? 'SPACE_BETWEEN' : 'MIN';
        }
        if (!isFlex && !(child.layout && /grid/.test(String(child.layout.display)))) applyFlowAlign(f, child.layout);
        f.primaryAxisSizingMode = 'AUTO';
        f.counterAxisSizingMode = 'AUTO';
        if (child.layout?.fillInline) {
          try {
            const ps = parent.layoutSizingHorizontal;
            if (ps === 'FIXED' || ps === 'FILL') {
              if (parent.layoutMode === 'HORIZONTAL' && parent.layoutWrap === 'WRAP' && child.box?.w) {
                // FILL shares a Figma wrap row between siblings. CSS width:100%
                // instead claims a complete row; preserve its measured width.
                f.resize(child.box.w, Math.max(f.height, 1));
                f.layoutSizingHorizontal = 'FIXED';
                f.layoutSizingVertical = 'HUG';
              } else f.layoutSizingHorizontal = 'FILL';
            }
          } catch (e) { /* only meaningful inside a sized auto-layout parent */ }
        }
        // WRAP CONTAINER WIDTH (round 7 — owner: "the multiple chip
        // container should have a max width bc it wraps the 3rd one"): a
        // wrapping row that HUGS its width can never actually wrap — its
        // measured box IS the wrap width. Fixed width, height keeps
        // hugging so rows can grow.
        if (f.layoutMode === 'HORIZONTAL' && layoutWrapsFor(child.layout) && child.box && child.box.w >= 8) {
          try {
            f.resize(child.box.w, Math.max(f.height, 1));
            f.primaryAxisSizingMode = 'FIXED';
            f.counterAxisSizingMode = 'AUTO';
          } catch (e) { /* keep hug */ }
        }
        // FILL, from the node's OWN measured flex-grow. This is a real
        // contract fact now (measure-lib records flex-grow when non-zero), not
        // a width heuristic: a growing child fills its parent's MAIN axis,
        // exactly as the browser lays it out. It is the fix for the
        // hug-everywhere defect - a filling message used to render at its
        // max-content width and overflow its own container.
        if (child.layout && child.layout.grow) {
          try {
            if (parent.layoutMode === 'HORIZONTAL' && ['FIXED','FILL'].includes(parent.layoutSizingHorizontal) && !(child.layout.fillInline && parent.layoutWrap === 'WRAP')) {
              f.layoutSizingHorizontal = 'FILL';
              // A FILL item in a WRAPPING row has no width of its own, so Figma
              // packs every sibling onto the first line and squeezes it to
              // nothing (al-card layout=inline: its body broke into one word
              // per line and the actions row never wrapped). Its MEASURED used
              // width is the floor the browser laid the line out with
              // (2026-11-30, regen-al-card).
              // Floored, less 1px: measured widths are rounded, and 521.5 + 16 + 102.6
              // came to 640.1 in a 640 row, which pushed every chart's toolbar down.
              if (parent.layoutWrap === 'WRAP' && child.box && child.box.w > 2) f.minWidth = Math.max(1, Math.floor(child.box.w) - 1);
            } else if (parent.layoutMode === 'VERTICAL' && ['FIXED','FILL'].includes(parent.layoutSizingVertical)) f.layoutSizingVertical = 'FILL';
          } catch (e) { /* parent is not an auto-layout frame */ }
        }
        // CROSS-AXIS STRETCH. In CSS a block-level child fills its
        // container's inline size, and so does a flex child under the default
        // 'align-items: stretch'. Figma has no block model, so without this a
        // 600px-wide bar renders its content bunched at the left. Gated on the
        // parent having a DEFINITE size on that axis - stretching inside a
        // hugging parent is circular, and hug stays the right default for the
        // cards and chips that make up most of the library.
        {
          // Three refinements (spec 2026-08-28-layout-fill-and-grow-facts):
          //   1. The child's own align-self override wins over the parent's
          //      align-items — a child that opts out of stretch must not FILL.
          //   2. Block-level gate: in a BLOCK (non-flex) vertical parent only
          //      block-level children fill the inline size; an inline-flex
          //      chip in a card must keep hugging. Flex items are blockified,
          //      so a flex parent stretches regardless of the child's display.
          //   3. HORIZONTAL flex rows stretch their children's HEIGHT under
          //      the default align-items (the equal-height-row case) — same
          //      definite-parent-size circularity rule as the vertical case.
          const pAlign = node && node.layout ? node.layout.align : null;
          const selfAlign = child.layout ? child.layout.alignSelf : null;
          const eff = selfAlign || pAlign;
          const stretches = !eff || eff === 'normal' || eff === 'stretch';
          const parentIsFlex = !!(node && node.layout && (node.layout.display === 'flex' || node.layout.display === 'inline-flex'));
          const childDisplay = child.layout ? child.layout.display : null;
          const childBlockLevel = !childDisplay || /^(block|flex|grid|table|list-item|flow-root)$/.test(childDisplay);
          if (stretches && (parentIsFlex || childBlockLevel) && parent.layoutMode === 'VERTICAL') {
            try {
              const ps = parent.layoutSizingHorizontal;
              if (ps === 'FIXED' || ps === 'FILL') f.layoutSizingHorizontal = 'FILL';
            } catch (e) { /* parent is not an auto-layout frame */ }
          }
          if (stretches && parentIsFlex && parent.layoutMode === 'HORIZONTAL') {
            try {
              const ps = parent.layoutSizingVertical;
              if (ps === 'FIXED' || ps === 'FILL') f.layoutSizingVertical = 'FILL';
              // A HUGGING row is not a dead end: its height is its tallest
              // child's, so the stretch is decided once the row is built.
              else if (child.box && parent.layoutWrap !== 'WRAP') rowStretch.push({ node: f, box: child.box });
            } catch (e) { /* parent is not an auto-layout frame */ }
          }
        }
        { const p = await boundSolid(t['background-color']); if (p) f.fills = [p]; }
        // PAGE-lane literal fills (token always wins): measured used
        // background color, and a rasterised replaced element (canvas /
        // bgImage lattice) as an IMAGE fill — this is what brings the hero's
        // grid texture and murmur glyph field back.
        if (!t['background-color'] && child.bgCss) { const lp = cssSolid(child.bgCss); if (lp) f.fills = [lp]; }
        if (child.imgRef) {
          IMAGE_TARGETS.push({ id: f.id, path: childPath });
        } else if (child.imgB64) {
          try {
            const img = figma.createImage(figma.base64Decode(child.imgB64));
            f.fills = [{ type: 'IMAGE', scaleMode: 'FILL', imageHash: img.hash }];
          } catch (e) { misses.add('snippet-image-fill-failed:' + f.name); }
        } else {
          await applyGradients(f, child.gradients, child.box, f.name);
        }
        await applyShadow(f, t['box-shadow'], child.shadow, f.name);
        if (t['outline-color']) OWN_OUTLINES.push({ f: f, color: t['outline-color'], width: t['outline-width'], offset: t['outline-offset'] });
        bindNum(f, 'itemSpacing', t['column-gap'] || t['gap']);
        bindNum(f, 'paddingTop', t['padding-top'] || t['padding']);
        bindNum(f, 'paddingBottom', t['padding-bottom'] || t['padding']);
        bindNum(f, 'paddingLeft', t['padding-left'] || t['padding']);
        bindNum(f, 'paddingRight', t['padding-right'] || t['padding']);
        // PAGE-lane literal spacing fallbacks (padPx=[t,r,b,l], gapPx —
        // attached by generate-snippet; hero learnings note 2026-08-28):
        // measured used paddings/gaps for spacing authored with no token.
        // A token binding above always wins, per side.
        if (child.padPx) {
          if (!t['padding-top'] && !t['padding'] && child.padPx[0] > 0) f.paddingTop = child.padPx[0];
          if (!t['padding-bottom'] && !t['padding'] && child.padPx[2] > 0) f.paddingBottom = child.padPx[2];
          if (!t['padding-left'] && !t['padding'] && child.padPx[3] > 0) f.paddingLeft = child.padPx[3];
          if (!t['padding-right'] && !t['padding'] && child.padPx[1] > 0) f.paddingRight = child.padPx[1];
        }
        if (child.gapPx && !t['column-gap'] && !t['gap']) f.itemSpacing = child.gapPx;
        // Recovered trailing margins (round 9): extra space AFTER this box,
        // expressed as its own trailing padding (transparent hug frame —
        // visually identical to the margin it recovers).
        if (child.mbPx) f.paddingBottom = (f.paddingBottom || 0) + child.mbPx;
        if (child.mrPx) f.paddingRight = (f.paddingRight || 0) + child.mrPx;
        // The LEADING INSET becomes the frame's own leading padding, the same
        // recovery as the trailing margins above: on a box with no paint of its
        // own in ANY state that is pixel-identical to the margin. A box that
        // paints (fill, border, shadow, gradient, image, outline) or binds its
        // own left padding would draw its paint, or lose its token, under the
        // inset; that needs a wrapper this builder does not make, so it is
        // named rather than drawn wrong. Decided per PATH across states, so
        // every variant of the set keeps one structure.
        if (insetRec) {
          insetRec.done = true;
          const tAll = Object.assign({}, child.tokens || {}, STATE_TOKENS_BY_PATH[childPath] || {}, t);
          const paintsOwnBox = hasVisibleBoxPaint(child, tAll) || !!(tAll['box-shadow'] || tAll['outline-color']
            || (child.shadow && child.shadow.length) || child.imgB64 || child.imgRef || child.bgCss || child.bcCss);
          if (paintsOwnBox || tAll['padding-left'] || tAll['padding']) misses.add('inset-unexpressed:' + insetRec.name + ':' + insetRec.px);
          else f.paddingLeft = (f.paddingLeft || 0) + insetRec.px;
        }
        // The LEADING BLOCK INSET is recovered the same way, as top padding:
        // on a box that paints nothing in any state and binds no top padding
        // it is pixel-identical to the margin (al-stat's change line, 12px
        // below the label). Anything else is named, never drawn wrong.
        if (blockInsetRec) {
          blockInsetRec.done = true;
          const tAllB = Object.assign({}, child.tokens || {}, STATE_TOKENS_BY_PATH[childPath] || {}, t);
          const paintsOwnBoxB = hasVisibleBoxPaint(child, tAllB) || !!(tAllB['box-shadow'] || tAllB['outline-color']
            || (child.shadow && child.shadow.length) || child.imgB64 || child.imgRef || child.bgCss || child.bcCss);
          if (paintsOwnBoxB || tAllB['padding-top'] || tAllB['padding']) misses.add('block-inset-unexpressed:' + blockInsetRec.name + ':' + blockInsetRec.px);
          else f.paddingTop = (f.paddingTop || 0) + blockInsetRec.px;
        }
        // WRAP ROW GAP (round 8 - the chip rows touched): CSS gap sets
        // BOTH axes; Figma's cross-axis wrap spacing is its own property.
        if (f.layoutMode === 'HORIZONTAL' && layoutWrapsFor(child.layout)) {
          try { f.counterAxisSpacing = f.itemSpacing; } catch (e) { /* wrap unsupported */ }
        }
        // GRID CHILDREN own their measured TRACK width (round 8 — the
        // terminal aside hugged away its right-column width): grid tracks
        // are definite by layout; the child's measured box IS its slot.
        if (node && node.layout && node.layout.display === 'grid' && child.box && child.box.w >= 8) {
          try {
            // EXACT TRACK WIDTH (owner, 2026-08-29: "should be 3 for some,
            // 2 for others"): uniform grids split the container exactly —
            // measured-width rounding drift made 3-across wrap to 2+1.
            // Height always HUGS via the sizing-mode pattern (a measured-
            // height resize clipped card content — owner: "height cut offs
            // on cards instead of 100% or hug").
            let wTrack = child.box.w;
            if (node.gridCols > 1 && node.box && node.box.w > 8) {
              const padH = node.padPx ? (node.padPx[1] + node.padPx[3]) : 0;
              const gapG = typeof parent.itemSpacing === 'number' ? parent.itemSpacing : 0;
              const track = ((node.box.w - padH) - (node.gridCols - 1) * gapG) / node.gridCols;
              if (track > 8) wTrack = Math.floor(track * 10) / 10;
            }
            f.resize(wTrack, Math.max(f.height, 1));
            if (f.layoutMode === 'VERTICAL') { f.counterAxisSizingMode = 'FIXED'; f.primaryAxisSizingMode = 'AUTO'; }
            else if (f.layoutMode === 'HORIZONTAL') { f.primaryAxisSizingMode = 'FIXED'; f.counterAxisSizingMode = 'AUTO'; }
          } catch (e) { /* keep hug */ }
        }
        // TABLE CELLS own their measured COLUMN width, exactly as grid children
        // own their track (above): a table's column widths are definite by
        // table layout, so a cell that hugged its content (al-calendar's
        // day-button cells, al-table's text cells) broke column alignment
        // from row to row. Height keeps hugging (FIGMA-CLEANLINESS rule 6).
        if (child.layout && child.layout.display === 'table-cell' && child.box && child.box.w >= 1) {
          try {
            f.resize(child.box.w, Math.max(f.height, 1));
            if (f.layoutMode === 'VERTICAL') { f.counterAxisSizingMode = 'FIXED'; f.primaryAxisSizingMode = 'AUTO'; }
            else { f.primaryAxisSizingMode = 'FIXED'; f.counterAxisSizingMode = 'AUTO'; }
          } catch (e) { /* keep hug */ }
        }
        // GRID GUTTER CENTERING — v1 of the grid-track gap (fill-facts spec
        // T10; hero learnings note 2026-08-28). grid→HORIZONTAL carries no
        // track sizes, so a constrained layout's fluid outer gutters vanish
        // and content sits 88px left of truth. With exactly ONE buildable
        // child and measured boxes on both, the gutters are recoverable as
        // literal symmetric padding. Token-bound padding (bindNum above)
        // wins; sub-pixel gutters are noise, not padding.
        if (child.layout && child.layout.display === 'grid' && !t['padding-left'] && !t['padding'] && child.box && child.box.w > 1) {
          const gridKids = (child.children || []).filter((k) => k.box && !(k.box.w <= 2 && k.box.h <= 2));
          if (gridKids.length === 1 && gridKids[0].box.w < child.box.w) {
            const gpad = Math.round((child.box.w - gridKids[0].box.w) / 2);
            if (gpad > 1) { f.paddingLeft = gpad; f.paddingRight = gpad; }
          }
        }
        if (bindCorners(f, t)) { /* token-bound, per corner (G8) */ }
        else if (child.radPx) {
          // Page-lane literal radii [tl,tr,br,bl] when no token matched.
          f.topLeftRadius = child.radPx[0]; f.topRightRadius = child.radPx[1];
          f.bottomRightRadius = child.radPx[2]; f.bottomLeftRadius = child.radPx[3];
        }
        if (t['border-color'] || (child.bw4 && t['border-top-color'])) {
          const strokePaint = await boundSolid(t['border-color'] || t['border-top-color']);
          if (strokePaint) {
            f.strokes = [strokePaint];
            f.strokeAlign = 'INSIDE';
            bindNum(f, 'strokeWeight', t['border-width']);
            if(child.bw4) {
              [f.strokeTopWeight,f.strokeRightWeight,f.strokeBottomWeight,f.strokeLeftWeight]=child.bw4;
              f.strokesIncludedInLayout=true;
              await bindStrokeWeights(f, t, child.bw4, f.name);
            }
          }
        } else if (child.bcCss && child.bwPx > 0) {
          // Page-lane literal border (the terminal card's chrome). PER-SIDE
          // weights when measured (footer round 3): a divider is border-top
          // only — a single strokeWeight boxed the quote and legal rows.
          const sp = cssSolid(child.bcCss);
          if (sp) {
            f.strokes = [sp];
            f.strokeAlign = 'INSIDE';
            if (child.bw4) {
              try {
                f.strokeTopWeight = child.bw4[0]; f.strokeRightWeight = child.bw4[1];
                f.strokeBottomWeight = child.bw4[2]; f.strokeLeftWeight = child.bw4[3];
              } catch (e) { f.strokeWeight = child.bwPx; }
            } else f.strokeWeight = child.bwPx;
          }
        } else if (child.bw4) {
          await applyTransparentBorder(f, t, child.bw4, f.name);
        }
        bindNum(f, 'opacity', t['opacity']);
        // MIXED CONTENT (footer round 3): a frame node carries its OWN text
        // beside element children (blockquote copy + cite; chip dot +
        // label). Emit that text as a real TEXT child — a leading tiny
        // glyph (a chip's <=12px dot) stays first, otherwise the text leads.
        const mixedText = child.text && (child.children || []).length ? child.text : null;
        const emitOwnText = async () => {
          if (!mixedText) return;
          const tn2 = figma.createText();
          // Literal:-prefixed names are NEVER wired to the Text component
          // property (trap 7's own convention) — named 'Label', this node
          // got wired and the property default stamped the footer's
          // description over the MLK quote.
          tn2.name = 'Literal: ' + String(mixedText).slice(0, 24);
          tn2.fontName = await fontFam(child.ffCss, styleFromWeightVar(t['font-weight']) || weightStyleFromCss(child.fwCss) || 'Regular');
          tn2.characters = mixedText;
          applyTextFacts(tn2, { textCase: child.textCase });
          tn2.fontSize = LABEL_FONT_SIZE;
          if (child.fsPx) tn2.fontSize = child.fsPx;
          if (child.lhPx) tn2.lineHeight = { unit: 'PIXELS', value: child.lhPx };
          f.appendChild(tn2);
          try {
            const psm = f.layoutSizingHorizontal;
            if (f.layoutMode === 'VERTICAL' && (psm === 'FIXED' || psm === 'FILL')) { tn2.textAutoResize = 'HEIGHT'; tn2.layoutSizingHorizontal = 'FILL'; }
          } catch (e) { /* not sizable */ }
          // No own colour token: inherit, as CSS does (the palette footer's hint
          // text drew black, 2026-11-30). The page lane keeps its literal fcCss.
          const p3 = await boundSolid(t['color'] || (child.fcCss ? null : (nodeColor || 'theme/color/content/neutral-default')));
          if (p3) tn2.fills = [p3];
          else if (child.fcCss) { const lp3 = cssSolid(child.fcCss); if (lp3) tn2.fills = [lp3]; }
          textNodes.push(tn2);
        };
        const firstKid = (child.children || [])[0];
        const tinyFirstKid = firstKid && firstKid.box && firstKid.box.w <= 12 && firstKid.box.h <= 12;
        // A leading dash/em-dash means the text CONTINUES its sibling
        // ("<span>Jessi Hall</span> — Producer") — emit it after (T24: the
        // testimonial attribution rendered role-then-name).
        const textTrails = tinyFirstKid || child.ownTextAfter || /^[\s–—-]/.test(String(mixedText || ''));
        if (!textTrails) await emitOwnText();
        CB_STACK.push(f);
        try { await buildAnatomyChildren(child, f, state, childPath, nodeColor, axisValues, caseRootColor, iconCursor, propsCursor); }
        finally { CB_STACK.pop(); }
        if (textTrails) await emitOwnText();
        // A container whose children ALL got skipped (paintless inputs,
        // CSS-drawn thumbs, 0-box ripples) is really a glyph: a childless
        // hug frame keeps Figma's 100x100 createFrame default (the Toggle
        // track rendered as a giant square). Size it to its MEASURED box —
        // resize() sets both axes FIXED, which is exactly right here.
        if (!f.children.length) {
          if (child.box && child.box.w >= 1 && child.box.h >= 1) f.resize(child.box.w, child.box.h);
          else f.remove();
        } else if (child.__textBox) {
          // G1: a promoted text box is never smaller than its measured box.
          growToBox(f, child.box);
        } else if (child.box && hasVisibleBoxPaint(child, t) && !f.findOne((n) => n.type === 'TEXT')) {
          // The same rule for a PAINTED box that holds no text (an icon in a
          // 32px status circle — the stepper's Complete counter hugged its
          // 16px glyph): nothing in it has font metrics, so a shortfall is a
          // CSS-imposed size, not noise. Boxes holding text keep hug.
          growToBox(f, child.box);
        }
        // RELATIVE OFFSET (contract layout.relInsetStart, 2026-11-30,
        // fix-al-stepper-item). A position:relative box paints its content
        // dx px right of the slot it occupies; the slot keeps its measured
        // size. Auto layout form: the frame keeps the measured width (FIXED,
        // height still hugs), dx becomes leading padding, content packs at the
        // start and is not clipped, so it overflows the trailing edge exactly
        // as in CSS (the stepper's connector runs on toward the next step).
        // Exact only when the built content fills the measured width and the
        // box paints nothing of its own; anything else is NAMED.
        const relPx = (child.layout && child.layout.relInsetStart) || 0;
        if (relPx && f && !f.removed) {
          const relName = child.component || (child.cls ? String(child.cls).split(/\s+/)[0] : child.tag);
          const tAllR = Object.assign({}, child.tokens || {}, STATE_TOKENS_BY_PATH[childPath] || {}, t);
          const paintsR = hasVisibleBoxPaint(child, tAllR) || !!(tAllR['box-shadow'] || tAllR['outline-color']
            || (child.shadow && child.shadow.length) || child.imgB64 || child.imgRef || child.bgCss || child.bcCss);
          const fits = child.box && Math.abs(f.width - child.box.w) <= 1.5;
          if (relPx > 0 && fits && !paintsR && !tAllR['padding-left'] && !tAllR['padding']
            && f.layoutMode === 'HORIZONTAL' && f.layoutPositioning !== 'ABSOLUTE') {
            try {
              f.paddingLeft = (f.paddingLeft || 0) + relPx;
              f.primaryAxisAlignItems = 'MIN';
              f.primaryAxisSizingMode = 'FIXED';
              f.resize(child.box.w, Math.max(f.height, 0.01));
              f.counterAxisSizingMode = 'AUTO';
              f.clipsContent = false;
            } catch (e) { misses.add('rel-inset-unexpressed:' + relName + ':' + relPx); }
          } else misses.add('rel-inset-unexpressed:' + relName + ':' + relPx);
        }
      }
      // ROW STRETCH INTO A HUGGING ROW (2026-11-29, gen-al-alert). In CSS a
      // flex row's line is as tall as its tallest item, and every item whose
      // effective align-self is normal/stretch is stretched to it, whether or
      // not the row's own height is definite. The stretch rule above only
      // fired under a FIXED/FILL row ("fill-inside-hug is circular"), which is
      // circular only when EVERY child fills. Probed live: a FILL child of a
      // HUG row takes the height of its tallest non-filling sibling, the row
      // keeps hugging, and the child follows when that sibling grows. So a
      // frame recorded above FILLs when (a) its MEASURED box spans the row
      // line (its height equals the tallest measured sibling's: the browser
      // stretched it), and (b) it built SHORTER than the tallest built child;
      // the tallest child(ren) keep hugging, so the row's height stays
      // defined. al-alert's dismissible rows are the case that found it: the
      // status icon's 24px holder measures 40 tall beside the 40px close
      // button and centers the glyph in it; hugging, it sat 8px high.
      // Frames only: a nested INSTANCE keeps its own set's size (rule 7) and
      // the definite-parent rule above. A stretched frame's own descendants
      // are not re-stretched (no measured case needs it yet).
      if (rowStretch.length) {
        try {
          const inFlowKids = parent.children.filter((n) => n.visible !== false && n.layoutPositioning !== 'ABSOLUTE');
          const builtMax = Math.max(0, ...inFlowKids.map((n) => n.height));
          const measuredMax = Math.max(0, ...kids.filter((k) => k && k.box && !k.absPos && !(k.box.w <= 2 && k.box.h <= 2)).map((k) => k.box.h));
          for (const rs of rowStretch) {
            if (!rs.node || rs.node.removed || rs.node.parent !== parent) continue;
            if (rs.box.h >= measuredMax - 0.5 && rs.node.height < builtMax - 0.5) rs.node.layoutSizingVertical = 'FILL';
          }
        } catch (e) { misses.add('row-stretch-failed:' + (parent.name || '?') + ':' + e.message); }
      }
      // CSS MARGINS step 3: the margins the parent could not absorb become each
      // child's own padding or a transparent margin wrapper (after the row
      // stretch above, so a stretched frame keeps its FILL inside a wrapper).
      applyMarginResiduals(marginPlan, parent, kids, path, builtFrom, parent.children.length);
      // FLEX ORDER (2026-11-30, regen-al-card): a measured non-zero 'order'
      // moves an item in the painted sequence while the anatomy keeps DOM
      // order (its child indices are the state-override paths). Once every
      // child is built (margin wrappers replace 1:1), each child's built range
      // is regrouped by a STABLE sort on its order, flex and grid parents only.
      if (kids.some((k) => k && k.layout && typeof k.layout.order === 'number')
        && /flex|grid/.test(String((node.layout && node.layout.display) || ''))) {
        try {
          const groups = [];
          const endAll = parent.children.length;
          for (let ci = 0; ci < kids.length; ci++) {
            if (typeof builtFrom[ci] !== 'number') continue;
            let end = endAll;
            for (let x = ci + 1; x < kids.length; x++) if (typeof builtFrom[x] === 'number') { end = builtFrom[x]; break; }
            groups.push({ ci, order: (kids[ci].layout && kids[ci].layout.order) || 0, nodes: parent.children.slice(builtFrom[ci], end) });
          }
          const sorted = groups.map((g, i) => ({ g, i })).sort((a, b) => (a.g.order - b.g.order) || (a.i - b.i)).map((x) => x.g);
          let at = groups.length ? builtFrom[groups[0].ci] : 0;
          for (const g of sorted) for (const n of g.nodes) parent.insertChild(at++, n);
        } catch (e) { misses.add('flex-order-unexpressed:' + (parent.name || '?') + ':' + e.message); }
      }
      // An inset no path expressed (a nested instance, a text, glyph or svg
      // leaf, a spacer) is NAMED: silence is the one forbidden failure.
      for (const r of insetRecs) if (!r.done) misses.add((r.miss || 'inset-unexpressed') + ':' + r.name + ':' + r.px);
    }

    // ABSOLUTE OVERLAY PLACEMENT (2026-11-29, repair-al-toast). A contract
    // absPos (emit-contracts.mjs overlayOffsetOf, selected by the curated
    // absoluteOverlays) is the box's offset from its CSS CONTAINING BLOCK, the
    // nearest positioned ancestor, absPos.up anatomy levels above its parent.
    // Figma places an absolute child against its PARENT frame, so the node
    // moves into that ancestor's frame (CB_STACK): al-toast's close button is
    // a child of the static .al-c-toast__wrapper in the DOM but is positioned
    // against the relative toast root (toast.scss .al-c-toast__close-button);
    // left in the 172px wrapper at x 180 it would hang outside it, and stay
    // behind when a toast instance is stretched. With no up and no inset this
    // is exactly the earlier behaviour (the parent, at x/y). The caller's own
    // miss key names a failure; document order still sets the z-order.
    function placeOverlay(n, child, parent, missKey) {
      const ap = child.absPos;
      const up = ap.up || 0;
      let cb = parent;
      if (up) {
        cb = CB_STACK[CB_STACK.length - 1 - up] || null;
        if (!cb) { misses.add('overlay-containing-block-missing:' + (n.name || '?') + ':' + up); cb = parent; }
      }
      try {
        if (cb !== n.parent) cb.appendChild(n);
        n.layoutPositioning = 'ABSOLUTE';
        n.x = ap.x;
        n.y = ap.y;
      } catch (e) { misses.add(missKey); return; }
      if (ap.inset) OVERLAYS.push({ n: n, cb: cb, ap: ap });
      else if (up) OVERLAYS_PLACED.push((n.name || '?') + ':up' + up);
    }

    // ANCHORED OVERLAYS (same lane): CSS holds an absolute box to the edges
    // its insets name, absPos.inset carrying the measured distance from each,
    // so the box follows its containing block's right or bottom edge as that
    // grows. Placed once the variant's layout is final, from the containing
    // block's size and the node's own, then held by Figma constraints (MAX
    // for an end edge, STRETCH for both, MIN otherwise), so later resizes (the
    // end-of-run text-style link, an instance a designer stretches) keep it
    // there. A placement that does not stick within half a pixel is named.
    // OWN OUTLINE (2026-11-30, fix-al-calendar). A box whose own CSS draws an
    // outline (the measured state carries outline-color: al-focus on a
    // calendar day) gets a 'Focus Ring': an ABSOLUTE, unfilled child grown
    // by offset + width on every side, its stroke bound to the outline
    // colour and width, its corners the box's plus that distance. An outline
    // takes no layout space in CSS, so an overlay is exact where a wrapper
    // would shift the grid. Drawn once every size in the variant is final.
    const OWN_OUTLINES = [];
    async function numOf(name) {
      if (!name || !V[name]) return 0;
      const v0 = await rawOf(V[name]);
      return typeof v0 === 'number' ? v0 : 0;
    }
    async function drawOwnOutlines() {
      for (const o of OWN_OUTLINES) {
        const f = o.f;
        try {
          const w0 = await numOf(o.width);
          const off0 = await numOf(o.offset);
          if (!(w0 > 0)) { misses.add('outline-width-unresolved:' + f.name); continue; }
          const d0 = w0 + off0;
          const ring = figma.createFrame();
          ring.name = 'Focus Ring';
          ring.fills = [];
          f.appendChild(ring);
          if (f.layoutMode && f.layoutMode !== 'NONE') ring.layoutPositioning = 'ABSOLUTE';
          ring.resize(f.width + 2 * d0, f.height + 2 * d0);
          ring.x = -d0; ring.y = -d0;
          const rp = await boundSolid(o.color);
          if (rp) { ring.strokes = [rp]; ring.strokeAlign = 'INSIDE'; ring.strokeWeight = w0; bindNum(ring, 'strokeWeight', o.width); }
          const rad = [f.topLeftRadius, f.topRightRadius, f.bottomRightRadius, f.bottomLeftRadius].map(function (r0) { return (r0 || 0) > 0 ? r0 + d0 : 0; });
          ring.topLeftRadius = rad[0]; ring.topRightRadius = rad[1]; ring.bottomRightRadius = rad[2]; ring.bottomLeftRadius = rad[3];
          // A CSS outline is painted outside the box and its own overflow
          // never clips it, so the host stays unclipped even where its code
          // clips (the closing clip pass reads this mark).
          f.clipsContent = false;
          try { f.setPluginData(RING_MARK, '1'); } catch (e) { misses.add('clip-mark-failed:' + f.name); }
        } catch (e) { misses.add('outline-ring-failed:' + f.name + ':' + e.message); }
      }
      OWN_OUTLINES.length = 0;
    }

    function anchorOverlays() {
      for (const o of OVERLAYS) {
        const n = o.n;
        const cb = o.cb;
        const ins = o.ap.inset;
        try {
          const hz = ('left' in ins && 'right' in ins) ? 'STRETCH' : ('right' in ins) ? 'MAX' : 'MIN';
          const vt = ('top' in ins && 'bottom' in ins) ? 'STRETCH' : ('bottom' in ins) ? 'MAX' : 'MIN';
          const wantX = hz === 'MAX' ? cb.width - ins.right - n.width : ('left' in ins ? ins.left : n.x);
          const wantY = vt === 'MAX' ? cb.height - ins.bottom - n.height : ('top' in ins ? ins.top : n.y);
          n.x = wantX;
          n.y = wantY;
          n.constraints = { horizontal: hz, vertical: vt };
          if (Math.abs(n.x - wantX) > 0.5 || Math.abs(n.y - wantY) > 0.5) misses.add('overlay-anchor-ignored:' + n.name);
          OVERLAYS_PLACED.push(n.name + ':' + (o.ap.up ? 'up' + o.ap.up + ':' : '') + hz + '/' + vt);
        } catch (e) { misses.add('overlay-anchor-failed:' + n.name + ':' + e.message); }
      }
      OVERLAYS.length = 0;
    }

    // SPACE-BETWEEN WITHOUT FREE SPACE (2026-11-29, gen-al-toast). CSS
    // justify-content: space-between distributes FREE space and keeps the gap
    // as the minimum between items; Figma's SPACE_BETWEEN replaces
    // itemSpacing outright. Probed live: a hugging SPACE_BETWEEN row laid its
    // items edge to edge - al-toast's status icon touched the message where
    // the browser leaves its 16px gap (toast.scss .al-c-toast__wrapper gap +
    // space-between). A frame with no free space on its primary axis - it
    // hugs that axis, or a child FILLs it (flex-grow) - has nothing to
    // distribute in CSS either, so the browser's used layout is the items
    // packed at the gap: MIN with the (bound) itemSpacing. A frame with a
    // definite primary size and no filling child keeps SPACE_BETWEEN (the
    // distribution is real there; the minimum gap is not expressible). Only a
    // frame with a non-zero gap changes - with no gap the two render the same,
    // and SPACE_BETWEEN keeps the intent for an instance a designer
    // stretches. Wrapping rows are left alone (per-line distribution). Runs
    // once the variant is fully built, so every sizing decision is final;
    // never descends into an INSTANCE (another set's own layout).
    function packSpaceBetween(rootNode) {
      const stack = [rootNode];
      while (stack.length) {
        const n = stack.pop();
        if (!n || n.type === 'INSTANCE') continue;
        const axis = n.layoutMode;
        if ((axis === 'HORIZONTAL' || axis === 'VERTICAL') && n.primaryAxisAlignItems === 'SPACE_BETWEEN'
          && n.itemSpacing > 0 && n.layoutWrap !== 'WRAP') {
          try {
            const flow = (n.children || []).filter((k) => k.visible !== false && k.layoutPositioning !== 'ABSOLUTE');
            const hugs = n.primaryAxisSizingMode === 'AUTO';
            const fills = flow.some((k) => (axis === 'HORIZONTAL' ? k.layoutSizingHorizontal : k.layoutSizingVertical) === 'FILL');
            if (hugs || fills) { n.primaryAxisAlignItems = 'MIN'; spaceBetweenPacked.push(n.name); }
          } catch (e) { misses.add('space-between-pack-failed:' + n.name); }
        }
        for (const k of n.children || []) stack.push(k);
      }
    }

    async function buildVariant(state, variant, axisValues, tokens, variantName, vroot) {
      const ownCase = CASE_ROOTS ? CASE_ROOTS.find((c) => c.root === vroot && c.stateOverrides) : null;
      CUR_STATE_OVERRIDES = (ownCase && ownCase.stateOverrides) || OPS.stateOverrides || {};
      const comp = figma.createComponent();
      // The root clips where its code clips (measured overflow) or where the
      // curation says so (rootClip, kept for roots measured before overflow
      // was); a spread shadow keeps it clipping in the closing pass.
      comp.clipsContent = ${JSON.stringify(Boolean(config.rootClip))} || overflowClips(vroot && vroot.layout);
      comp.name = variantName;
      page.appendChild(comp); // combineAsVariants requires siblings already on the target page
      comp.setPluginData(LOOSE_MARK, OPS.componentSetName);
      comp.fills = [];

      // vroot: this variant's OWN anatomy tree (its measured case when case
      // axes fanned out; the shared base otherwise). Its tokens are the
      // structural fallbacks below — the resolved per-row tokens map
      // already layered this case's root tokens in buildOps.
      const vrootTokens = (vroot && vroot.tokens) || {};
      const isFlex = !!(vroot && vroot.layout && (vroot.layout.display === 'flex' || vroot.layout.display === 'inline-flex'));
      // The ROOT takes its axis from 'display' too — same rule as the child
      // frames, and for the same reason (see layoutAxisFor).
      //
      // This used to be gated on isFlex, so a NON-flex root got no auto-layout
      // at all. Trap 24 in the altitude-figma-sync skill records that gate as
      // the fix for al-tabs rendering its tablist and panel side by side, and
      // justifies it as "non-flex roots keep their measured absolute
      // geometry". They do not: NOTHING in this builder assigns x/y to a
      // walked anatomy child, and resize() is never called on a component. So
      // a non-flex root kept createComponent's untouched 100x100 default while
      // its content ran outside its own bounds.
      //
      // Measured live on al-table (root 'display: block') before this change:
      //   COMPONENT "State=Default, …"  layoutMode NONE  100x100
      //     └─ FRAME "al-c-table__scroll"  x0 y0  243x100   <- 143px outside
      // and the run reported maxVariantWidth/Height 100 — the number the
      // presentation frame and prop sheet lay themselves out against.
      //
      // HORIZONTAL was the wrong axis for a block root; the answer is the
      // RIGHT axis, not no axis. VERTICAL also happens to be what trap 24
      // actually wanted for al-tabs (tablist ABOVE panel, matching its real
      // 291x79), so this subsumes that fix rather than reverting it.
      comp.layoutMode = layoutAxisFor(vroot && vroot.layout);
      if (comp.layoutMode === 'HORIZONTAL' && layoutWrapsFor(vroot && vroot.layout)) {
        try { comp.layoutWrap = 'WRAP'; } catch (e) { /* older plugin API */ }
      }
      // Alignment is the ONE thing that stays flex-only: 'align'/'justify' are
      // flexbox properties, and on a non-flex node they carry their initial
      // values ('normal'), which say nothing about how the box lays out.
      if (isFlex) {
        comp.counterAxisAlignItems = vroot.layout.align === 'center' ? 'CENTER' : vroot.layout.align === 'flex-end' ? 'MAX' : 'MIN';
        comp.primaryAxisAlignItems = vroot.layout.justify === 'center' ? 'CENTER' : vroot.layout.justify === 'flex-end' ? 'MAX' : vroot.layout.justify === 'space-between' ? 'SPACE_BETWEEN' : 'MIN';
      }
      else if (vroot && !/grid/.test(String(vroot.layout && vroot.layout.display))) applyFlowAlign(comp, vroot.layout);
      // HUG both axes — no pixel geometry exists to target a FIXED size
      // against, and resize() is never called (Sizing Modes ref trap). These
      // must be set for EVERY root, not just flex ones: hug is what replaces
      // createComponent's 100x100 default with the content's real size, and a
      // non-flex root is exactly the case that was stuck at 100x100.
      comp.primaryAxisSizingMode = 'AUTO';
      comp.counterAxisSizingMode = 'AUTO';
      // ROOT_WIDTH (figma.gen.json rootWidth): a FULL-BLEED component has a
      // width its content does not imply. al-banner is 'inline-size: 100%' - a
      // page-level bar - so hugging produced a ~729px stub whose width was
      // just "however long the message happened to be", and whose two variants
      // came out different widths. Hug is right for a card or a chip; it is
      // wrong for a bar, and no contract fact distinguishes them (the known
      // hug-vs-fill blind spot), so this is curation.
      //
      // true -> use the measured root box width; a number -> that width.
      // Applied AFTER the hug assignment above so it wins, and the primary
      // axis is put back to AUTO because resize() sets BOTH axes FIXED.
      if (ROOT_WIDTH) {
        const wantW = ROOT_WIDTH === true ? (vroot && vroot.box && vroot.box.w) : Number(ROOT_WIDTH);
        if (wantW && wantW >= 1) {
          rootFixedWidth = wantW;
          try {
            comp.resize(wantW, Math.max(comp.height, 1));
            // Vertical root: width is the COUNTER axis, height the primary.
            // Horizontal root: the reverse. Keep the height axis hugging so
            // the bar still grows with its content.
            if (comp.layoutMode === 'VERTICAL') { comp.counterAxisSizingMode = 'FIXED'; comp.primaryAxisSizingMode = 'AUTO'; }
            else { comp.primaryAxisSizingMode = 'FIXED'; comp.counterAxisSizingMode = 'AUTO'; }
          } catch (e) { misses.add('root-width-failed:' + variantName); }
        }
      }
      if (ROOT_HEIGHT) {
        const wantH = ROOT_HEIGHT === true ? vroot?.box?.h : Number(ROOT_HEIGHT);
        if (wantH >= 1) {
          comp.resize(Math.max(comp.width, 1), wantH);
          if (comp.layoutMode === 'VERTICAL') comp.primaryAxisSizingMode = 'FIXED';
          else comp.counterAxisSizingMode = 'FIXED';
        } else misses.add('root-height-missing:' + variantName);
      }
      // FIGMA-CLEANLINESS rule 8 (follow the code's token structure for
      // container sizing): a root pinned to its MEASURED box above whose
      // width/height is its own size token binds that variable, so the size
      // reads as the token and not a bare number (al-spinner's 24 is
      // theme/icon/lg, its Small 16 is theme/icon/@). Bound only when the
      // variable resolves to the measured size, so the bind can never move
      // geometry; a disagreement or a bind that does not stick is named.
      await bindRootSize(comp, 'width', ROOT_WIDTH, tokens['width'] || vrootTokens['width'], vroot && vroot.box && vroot.box.w, variantName);
      await bindRootSize(comp, 'height', ROOT_HEIGHT, tokens['height'] || vrootTokens['height'], vroot && vroot.box && vroot.box.h, variantName);
      // Padding and gap are box-model facts, not flex facts — a block
      // container has padding too, and bindNum is a no-op when the token is
      // absent, so binding unconditionally cannot invent one.
      bindNum(comp, 'itemSpacing', tokens['column-gap'] || tokens['gap'] || vrootTokens['column-gap'] || vrootTokens['gap']);
      bindNum(comp, 'paddingTop', tokens['padding-top'] || tokens['padding'] || vrootTokens['padding-top'] || vrootTokens['padding']);
      bindNum(comp, 'paddingBottom', tokens['padding-bottom'] || tokens['padding'] || vrootTokens['padding-bottom'] || vrootTokens['padding']);
      bindNum(comp, 'paddingLeft', tokens['padding-left'] || tokens['padding'] || vrootTokens['padding-left'] || vrootTokens['padding']);
      bindNum(comp, 'paddingRight', tokens['padding-right'] || tokens['padding'] || vrootTokens['padding-right'] || vrootTokens['padding']);
      // PAGE-lane literal spacing fallbacks on the ROOT (padPx/gapPx — same
      // rule as the child-frame site; a token binding above always wins).
      // The hero's own 128px clamp() top padding lives here.
      if (vroot && vroot.padPx) {
        const noPad = (side) => !tokens[side] && !tokens['padding'] && !vrootTokens[side] && !vrootTokens['padding'];
        if (noPad('padding-top') && vroot.padPx[0] > 0) comp.paddingTop = vroot.padPx[0];
        if (noPad('padding-bottom') && vroot.padPx[2] > 0) comp.paddingBottom = vroot.padPx[2];
        if (noPad('padding-left') && vroot.padPx[3] > 0) comp.paddingLeft = vroot.padPx[3];
        if (noPad('padding-right') && vroot.padPx[1] > 0) comp.paddingRight = vroot.padPx[1];
      }
      if (vroot && vroot.gapPx && !tokens['column-gap'] && !tokens['gap'] && !vrootTokens['column-gap'] && !vrootTokens['gap']) comp.itemSpacing = vroot.gapPx;
      // A wrapping root also spaces its wrapped LINES (row-gap), not only its items.
      if (comp.layoutWrap === 'WRAP') {
        const rowGap = tokens['row-gap'] || tokens['gap'] || vrootTokens['row-gap'] || vrootTokens['gap'];
        if (rowGap) bindNum(comp, 'counterAxisSpacing', rowGap);
        else comp.counterAxisSpacing = comp.itemSpacing;
      }

      // T18: tokens is this ROW's resolved facts — anatomy root overridden by
      // conditionalBindings.variant[<variant>] then a state delta (compound
      // variant+state, else the generic conditionalBindings.state) — see
      // buildOps(). Falls back to rootTokens only for facts conditionalBindings
      // never carries (border-radius, gap, padding — shared, not variant/state-conditional).
      { const p = await boundSolid(tokens['background-color']); if (p) comp.fills = [p]; }
      // G3/G2: the root's own gradient layers and shadow (al-skeleton's bar,
      // al-dropdown-panel's / al-toast's elevation, al-header's Elevated row).
      if (vroot && vroot.gradients) await applyGradients(comp, vroot.gradients, vroot.box, variantName);
      await applyShadow(comp, tokens['box-shadow'] || vrootTokens['box-shadow'], vroot && vroot.shadow, variantName);
      // G8: per corner. The row's resolved tokens win over the case tree's,
      // corner by corner (derive-ops expands an SCSS layer's shorthand).
      bindCorners(comp, { ...vrootTokens, ...tokens });
      if (tokens['border-color'] || (vroot?.bw4 && tokens['border-top-color'])) {
        const strokePaint = await boundSolid(tokens['border-color'] || tokens['border-top-color']);
        if (strokePaint) {
          comp.strokes = [strokePaint];
          comp.strokeAlign = 'INSIDE';
          bindNum(comp, 'strokeWeight', tokens['border-width']);
          if(vroot?.bw4) {
            [comp.strokeTopWeight,comp.strokeRightWeight,comp.strokeBottomWeight,comp.strokeLeftWeight]=vroot.bw4;
            comp.strokesIncludedInLayout=true;
            await bindStrokeWeights(comp, { ...vrootTokens, ...tokens }, vroot.bw4, variantName);
          }
        }
      } else if (vroot && vroot.bw4) {
        await applyTransparentBorder(comp, { ...vrootTokens, ...tokens }, vroot.bw4, variantName);
      }

      if (USE_ANATOMY_WALK) {
        // Walk path (composites + case-axis components): nested components
        // as instances, text-bearing leaves as TEXT (own color token,
        // per-path state overrides), the rest as coarse frames. The
        // icon/label recipe below is the NON-walk pilot path and is skipped
        // entirely.
        CB_STACK.push(comp);
        // ENUM AXIS IN THE WALK'S AXIS VALUES (2026-11-30, regen-al-alert): a
        // variant's axisValues carry only the case and boolean axes; the enum
        // axis value travels separately as 'variant'. Per-variant curation
        // keyed by that axis (nestedIconGlyphs byAxis Variant, nestedProps
        // $when Variant) therefore never matched, and al-alert drew the Info
        // glyph on every tone. The walk sees the enum axis too; the variant's
        // own axisValues (names, slot and full-width axes) are untouched.
        const enumAxisDef = OPS.axes.find((a) => !a.kind && a.name !== 'State' && (a.values || []).indexOf(variant) !== -1);
        const walkAxisValues = (enumAxisDef && !(enumAxisDef.name in (axisValues || {})))
          ? Object.assign({}, axisValues || {}, { [enumAxisDef.name]: variant })
          : axisValues;
        try { await buildAnatomyChildren(vroot, comp, state, '0', tokens['color'] || ((vroot && vroot.tokens) ? vroot.tokens['color'] : null) || null, walkAxisValues, (vroot && vroot.tokens) ? (vroot.tokens["color"] || null) : null, {}, {}); }
        finally { CB_STACK.pop(); }
      } else {
      // CSS MARGINS: the pilot recipe never walks the anatomy, so a measured
      // margin below the root has no path to the canvas here: NAMED.
      {
        let marginNodes = 0;
        (function countMargins(n, isRoot) {
          if (!n) return;
          if (!isRoot && n.layout && Array.isArray(n.layout.margin)) marginNodes++;
          for (const c of n.children || []) countMargins(c, false);
        })(vroot, true);
        if (marginNodes) misses.add('margin-unexpressed-pilot-path:' + marginNodes);
      }
      // T19: this row's content-color paint, resolved ONCE and shared by the
      // label text AND both slot icons — confirmed live against the real set
      // (icon fill and label fill are always the SAME bound variable, every
      // Variant/State row; see component-config.mjs's iconSizeVar notes for
      // the one place this deliberately does NOT follow a per-variant
      // contract fact).
      // content/default fallback, same as the walk path's text branches: a
      // row with NO measured color token otherwise leaves the label at
      // createText's literal black, which never re-resolves with theme mode
      // (2026-08-28, sl T7 — text-block's lead was invisible on dark sheets).
      const contentPaint = await boundSolid(tokens['color'] || 'theme/color/content/neutral-default');

      // Icon Before (leading) — appended FIRST so it sits before the label in
      // the auto-layout's row order. T23: visibility is STATIC per this
      // specific variant when Slot Before is a curated AXIS (this variant's
      // own axisValues['Slot Before'] — a separately-built component per
      // True/False, never a runtime toggle); falls back to the T19 default
      // (hidden, wired via a shared BOOLEAN property's visible reference
      // after combineAsVariants) when Slot Before stayed a property.
      // Icon Before/After itself is ALWAYS a component property either way
      // (component properties can only be added to the COMPONENT_SET, not a
      // lone variant — SKILL.md §3), wired below after combineAsVariants.
      const beforeGlyphComp = iconComponentsByLayer['Icon Before'];
      if (beforeGlyphComp && ICON_WRAPPER_MASTER) {
        const showBefore = slotAxisBefore ? axisValues[slotAxisBefore.name] === 'True' : false;
        // T28: only createInstance() when this row actually shows it (axis
        // mode) — property mode still needs one hidden instance per variant
        // for the shared boolean's visible reference to toggle.
        if (showBefore || !slotAxisBefore) {
          // T29: instantiate the DS "Icon" WRAPPER, never the raw Phosphor
          // glyph component directly — the wrapper has no INSTANCE_SWAP
          // property of its own (confirmed live: it is a lone COMPONENT, not
          // a COMPONENT_SET), so the glyph is swapped onto its nested
          // instance below instead.
          const inst = ICON_WRAPPER_MASTER.createInstance();
          inst.name = 'Icon Before';
          comp.appendChild(inst);
          inst.visible = showBefore;
          // T28: FIXED sizing explicitly, BEFORE binding width/height — an
          // auto-layout child's sizing mode can default to something that
          // fights a bound-variable resize otherwise (Sizing Modes ref).
          try { inst.layoutSizingHorizontal = 'FIXED'; inst.layoutSizingVertical = 'FIXED'; } catch (e) { /* not an auto-layout child */ }
          bindNum(inst, 'width', ICON_SIZE_FIGMA_VAR);
          bindNum(inst, 'height', ICON_SIZE_FIGMA_VAR);
          // T29: swap the resolved Phosphor glyph INTO the wrapper's own
          // nested instance (never onto inst itself, which stays the
          // wrapper). CONFIRMED LIVE (T29): a nested instance-within-an-
          // instance's OWN width/height is NOT independently resizable
          // through this plugin API — setBoundVariable, resize(), AND
          // resizeWithoutConstraints() all return without throwing but
          // silently leave the geometry unchanged (reproduced even before
          // any swap, on the master's own untouched default child) — a
          // platform restriction on nested-instance-child geometry writes,
          // not a bug in this script. The attempt is kept (harmless, and
          // correct if a future Figma API version lifts the restriction);
          // the honest outcome is reported below instead of assuming
          // success. The WRAPPER's own size (bound above) is unaffected and
          // correct either way.
          // A descendant, not a direct child: the Icon master's glyph sits in a SLOT.
          const nested = inst.findOne((c) => c.type === 'INSTANCE');
          if (nested) {
            try {
              nested.swapComponent(beforeGlyphComp);
              try { nested.layoutSizingHorizontal = 'FIXED'; nested.layoutSizingVertical = 'FIXED'; } catch (e) { /* not an auto-layout child */ }
              bindNum(nested, 'width', ICON_SIZE_FIGMA_VAR);
              bindNum(nested, 'height', ICON_SIZE_FIGMA_VAR);
              const sizeVar = V[ICON_SIZE_FIGMA_VAR];
              const boundOk = sizeVar && nested.boundVariables && nested.boundVariables.width && nested.boundVariables.width.id === sizeVar.id;
              if (!boundOk) misses.add('icon-wrapper-nested-size-not-bindable:Icon Before');
            } catch (e) { misses.add('icon-wrapper-swap-failed:Icon Before'); }
          } else {
            misses.add('icon-wrapper-has-no-nested-instance:Icon Before');
          }
          recolorIconChildren(inst, contentPaint);
        }
      }

      // Label — anatomy's nested text-only wrapper spans (al-c-button__text x2)
      // carry no tokens/layout facts beyond the leaf's own, so they collapse
      // into one text node appended directly to the component.
      const fontName = await font(styleFromWeightVar(tokens['font-weight']) || LABEL_FONT_STYLE);
      const t = figma.createText();
      t.fontName = fontName;
      const textProp = OPS.componentProperties.find((p) => p.name === 'Text');
      t.characters = (textProp && textProp.default) || 'Label';
      t.fontSize = LABEL_FONT_SIZE;
      comp.appendChild(t);
      textNodes.push(t);

      if (contentPaint) t.fills = [contentPaint];

      // Icon After (trailing) — appended LAST, same wiring as Icon Before.
      const afterGlyphComp = iconComponentsByLayer['Icon After'];
      if (afterGlyphComp && ICON_WRAPPER_MASTER) {
        const showAfter = slotAxisAfter ? axisValues[slotAxisAfter.name] === 'True' : false;
        if (showAfter || !slotAxisAfter) {
          // T29: same wrapper-instance + nested-swap convention as Icon
          // Before above.
          const inst = ICON_WRAPPER_MASTER.createInstance();
          inst.name = 'Icon After';
          comp.appendChild(inst);
          inst.visible = showAfter;
          try { inst.layoutSizingHorizontal = 'FIXED'; inst.layoutSizingVertical = 'FIXED'; } catch (e) { /* not an auto-layout child */ }
          bindNum(inst, 'width', ICON_SIZE_FIGMA_VAR);
          bindNum(inst, 'height', ICON_SIZE_FIGMA_VAR);
          // T29: see the matching comment on Icon Before above — nested-
          // instance-within-an-instance resize is CONFIRMED not writable
          // through this plugin API; attempted anyway, reported honestly.
          // A descendant, not a direct child: the Icon master's glyph sits in a SLOT.
          const nested = inst.findOne((c) => c.type === 'INSTANCE');
          if (nested) {
            try {
              nested.swapComponent(afterGlyphComp);
              try { nested.layoutSizingHorizontal = 'FIXED'; nested.layoutSizingVertical = 'FIXED'; } catch (e) { /* not an auto-layout child */ }
              bindNum(nested, 'width', ICON_SIZE_FIGMA_VAR);
              bindNum(nested, 'height', ICON_SIZE_FIGMA_VAR);
              const sizeVar = V[ICON_SIZE_FIGMA_VAR];
              const boundOk = sizeVar && nested.boundVariables && nested.boundVariables.width && nested.boundVariables.width.id === sizeVar.id;
              if (!boundOk) misses.add('icon-wrapper-nested-size-not-bindable:Icon After');
            } catch (e) { misses.add('icon-wrapper-swap-failed:Icon After'); }
          } else {
            misses.add('icon-wrapper-has-no-nested-instance:Icon After');
          }
          recolorIconChildren(inst, contentPaint);
        }
      }
      } // end non-composite (icon–label–icon) path

      // T23: full-width axis — resize WIDTH to FIXED, then immediately
      // restore HEIGHT to hug (Sizing Modes ref: resize() sets BOTH axes to
      // FIXED, so the hug override must come AFTER, never before). Runs
      // AFTER icons/label are in place so comp.width here is this
      // variant's own true natural width (including whichever icons this
      // exact variant shows) — never a shared/default measurement. A fixed
      // MARGIN over natural width, not an absolute target — see
      // component-config.mjs's fullWidthExtraPx notes for why no measured
      // pixel fact exists to size this from.
      if (fullWidthAxis && axisValues[fullWidthAxis.name] === 'True' && comp.layoutMode !== 'NONE') {
        const target = comp.width + FULL_WIDTH_EXTRA_PX;
        comp.resize(target, comp.height);
        comp.primaryAxisSizingMode = 'FIXED';
        comp.counterAxisSizingMode = 'AUTO';
      }

      if (ROOT_ARROW && Object.entries(ROOT_ARROW.when || {}).every(([key,value]) => axisValues[key] === value)) {
        const edge = ROOT_ARROW.edgeByValue[axisValues[ROOT_ARROW.axis]];
        const paint = await boundSolid(ROOT_ARROW.color);
        if (!edge || !paint || !(ROOT_ARROW.size > 0)) misses.add('root-arrow-unresolved:' + variantName);
        else {
          // A 45-degree CSS square projects sqrt(2) * size along each axis.
          // Keep the diamond native and token-bound; its inner half overlaps
          // the same-colored surface, exactly like the CSS pseudo-element.
          const d = Math.SQRT2 * ROOT_ARROW.size;
          const arrow = figma.createVector();
          arrow.name = ROOT_ARROW.name || '::after';
          arrow.vectorPaths = [{windingRule:'NONZERO',data:'M '+d/2+' 0 L '+d+' '+d/2+' L '+d/2+' '+d+' L 0 '+d/2+' Z'}];
          arrow.fills = [paint]; arrow.strokes = [];
          comp.appendChild(arrow); arrow.layoutPositioning = 'ABSOLUTE';
          arrow.x = edge === 'left' ? -d/2 : edge === 'right' ? comp.width-d/2 : (comp.width-d)/2;
          arrow.y = edge === 'top' ? -d/2 : edge === 'bottom' ? comp.height-d/2 : (comp.height-d)/2;
          arrow.constraints = {horizontal:edge==='left'?'MIN':edge==='right'?'MAX':'CENTER',vertical:edge==='top'?'MIN':edge==='bottom'?'MAX':'CENTER'};
        }
      }
      if (state === 'Disabled') {
        // conditionalBindings.state.disabled (SCSS &:disabled { opacity: ... }) first;
        // the measured-anatomy override is a fallback for a contract with no such fact.
        const opacityVar = tokens['opacity'] || overrideFor('disabled', '0', 'opacity');
        if (opacityVar) bindNum(comp, 'opacity', opacityVar);
      }

      if (state === 'Focus') {
        // T30 (owner correction, mid-session — the T12-era abs-positioned
        // rectangle was "the wrong way to do a focus"): Focus renders as an
        // OUTSIDE stroke on the component FRAME ITSELF — CONFIRMED LIVE
        // against the real Button set (node 4271:9562): Primary+Focus AND
        // Tertiary+Focus both carry the IDENTICAL single frame-level stroke
        // (strokeWeight 2, strokeAlign OUTSIDE), UNCONDITIONALLY REPLACING
        // whatever border-color stroke that variant's own row applied above
        // (Tertiary carries its own border — the real set shows no dual/
        // concentric ring, no combining: Focus simply overwrites the frame's
        // one strokes array. Setting comp.strokes here after the
        // border-color block above is exactly that override, no
        // special-casing per variant needed. Bound to the T30-seeded
        // theme/color/focus-ring variable (contract
        // conditionalBindings.state.focus['outline-color']) — the real set's
        // own frame stroke happens to bind a differently-scoped "Tier 2 |
        // Brand" border-primary-default variable instead of a dedicated
        // focus-ring token, but this generator has always resolved
        // theme/color/focus-ring here (see the contract), and T30 is what
        // makes that name finally resolvable in Figma.
        //
        // This replaces the T12-era absolutely-positioned "Focus Outline"
        // RECTANGLE entirely, along with its width+8/height+8 ring-geometry
        // tracking math (T22) — a frame stroke follows the frame's own true
        // bounds automatically (slots-on rows, full-width rows, anything),
        // so there is nothing left to track; that code path is dead and has
        // been deleted, not just superseded.
        const focusColor = overrideFor('focus', '0', 'outline-color');
        const focusWidth = overrideFor('focus', '0', 'outline-width');
        if (focusColor) {
          const p = await boundSolid(focusColor);
          if (p) {
            comp.strokes = [p];
            comp.strokeAlign = 'OUTSIDE';
            comp.strokeWeight = ${JSON.stringify(FOCUS_RING_WEIGHT)};
            if (focusWidth) bindNum(comp, 'strokeWeight', focusWidth);
          }
        }
      }
      packSpaceBetween(comp);
      // Last: every size in this variant is final (see anchorOverlays).
      anchorOverlays();
      await drawOwnOutlines();
      return comp;
    }

    // CHUNKED BUILD (2026-11-30): a set too big for one bridge call (al-time-
    // selector-list: 12 variants x 149 nodes) returns partial after CHUNK_MS
    // with its loose variant ids; the CLI calls again with them as
    // OPS.prebuiltVariants. A call that resumes and builds anything also
    // returns partial, so the finishing call only combines. Text post-work
    // runs per call on that call's own text nodes; the CLI merges the
    // per-call report fields.
    function finishText() {
      return linkTextStyles(textNodes, measuredLineHeight).then(function (linked0) {
        for (const pair of TEXT_CASED) { try { pair[0].textCase = pair[1]; } catch (e) { misses.add('text-case-failed:' + pair[0].name); } }
        for (const t1 of ONE_LINE_FILL) {
          try {
            const lh1 = (t1.lineHeight && t1.lineHeight.unit === 'PIXELS') ? t1.lineHeight.value : t1.fontSize * 1.4;
            if (t1.height > lh1 * 1.5) {
              t1.layoutSizingHorizontal = 'HUG';
              t1.textAutoResize = 'WIDTH_AND_HEIGHT';
              ONE_LINE_UNWRAPPED.push(t1.name + ':' + t1.characters.slice(0, 24));
            }
          } catch (e) { misses.add('one-line-unwrap-failed:' + t1.name); }
        }
        if (OPS.anatomySource === 'measured-page') {
          for (const t2 of textNodes) {
            try {
              if (!t2.textStyleId && t2.fontName !== figma.mixed) {
                misses.add('text-style-unlinked:' + t2.fontName.family + '/' + t2.fontName.style + '/' + Math.round(t2.fontSize));
              }
            } catch (e) { /* mixed-font node */ }
          }
        }
        return linked0;
      });
    }
    const PREBUILT = OPS.prebuiltVariants || [];
    const CHUNK_MS = 12000;
    const comps = [];
    let builtThisCall = 0;
    // A throw part-way through (build-budget-exceeded, chunk-prebuilt-
    // missing) removes every loose variant THIS call created before it
    // propagates: the failure payload carries no ids, so nothing else could
    // name them. buildVariant appends its component to the page first thing,
    // so a variant that threw mid-build is found by the mark sweep here too.
    const builtNow = [];
    try {
      for (let vi = 0; vi < OPS.variants.length; vi++) {
        const v = OPS.variants[vi];
        if (vi < PREBUILT.length) {
          const pc = await figma.getNodeByIdAsync(PREBUILT[vi]);
          if (!pc || pc.type !== 'COMPONENT') throw new Error('chunk-prebuilt-missing:' + PREBUILT[vi]);
          comps.push(pc);
          continue;
        }
        if (builtThisCall > 0 && Date.now() - BUILD_T0 > CHUNK_MS) break;
        const built = await buildVariant(v.state, v.variant, v.axisValues || {}, v.tokens || {}, v.name, rootForVariant(v));
        builtNow.push(built);
        comps.push(built);
        builtThisCall += 1;
      }
    } catch (buildErr) {
      // Nothing in the sweep may mask the original error.
      const prior = new Set(PREBUILT);
      let swept = 0;
      try {
        for (const c of [...page.children]) {
          if (c.type === 'COMPONENT' && !prior.has(c.id) && c.getPluginData(LOOSE_MARK) === OPS.componentSetName) {
            try { c.remove(); swept += 1; } catch (e) { /* already gone */ }
          }
        }
        for (const c of builtNow) { try { if (!c.removed) { c.remove(); swept += 1; } } catch (e) { /* already gone */ } }
      } catch (e) { /* sweep failed: the CLI's cleanup sweeps by mark again */ }
      throw new Error(String((buildErr && buildErr.message) || buildErr) + ' (removed ' + swept + ' loose variant(s) built in this call)');
    }
    if (comps.length < OPS.variants.length || (PREBUILT.length > 0 && builtThisCall > 0)) {
      const linkedChunk = await finishText();
      return JSON.stringify({
        partial: true,
        built: comps.map((c) => c.id),
        imageTargets: IMAGE_TARGETS,
        missingVars: [...misses],
        textStylesLinked: linkedChunk,
        textNodesTotal: textNodes.length,
        textLineHeightRestored: [...new Set(LINE_HEIGHT_RESTORED)],
        spaceBetweenPacked: [...new Set(spaceBetweenPacked)],
        nestedInteriorFilled: [...new Set(NESTED_INTERIOR_FILLED)], nestedIconOverflow: [...new Set(NESTED_ICON_OVERFLOW)],
        overlaysPlaced: [...new Set(OVERLAYS_PLACED)],
        strokeWeightLiteralSides: STROKE_WEIGHT_LITERAL_SIDES,
        transparentBorderStrokes: TRANSPARENT_STROKE_NODES,
        oneLineUnwrapped: [...new Set(ONE_LINE_UNWRAPPED)],
      });
    }

    // T21/T23/T28: pitch must reserve room for the WIDEST a variant can
    // ever render. Axis-mode slots/full-width already bake each variant's
    // TRUE final geometry in during buildVariant (a separately-built
    // component per combination — nothing to toggle), so comp.width/height
    // are ALREADY correct there — measuring them directly is enough and
    // (T28, CONFIRMED LIVE) matters for real: with actual Phosphor
    // instances present on ~half the comps, the force-visible/measure/
    // restore dance below (needed only for a slot that stayed a shared
    // BOOLEAN property, independently toggleable per variant COMPONENT by a
    // reviewer — see the T19/T21 reports) was enough EXTRA layout-reflow
    // work across up to 100 comps to blow the Desktop Bridge's hard ~30s
    // per-call execution ceiling once icon resolution started succeeding.
    // Skipped entirely when every slot is axis-mode — there is no runtime
    // toggle left to protect against, so it is provably dead work, not just
    // slow work.
    const hasPropertyModeSlot = OPS.componentProperties.some((p) => p.type === 'BOOLEAN' && p.layerName);
    let maxW;
    let maxH;
    if (hasPropertyModeSlot) {
      const iconLayerNamesForMeasurement = ['Icon Before', 'Icon After'];
      const builtVisibility = comps.map((comp) => {
        const vis = {};
        for (const child of comp.children) {
          if (child.type === 'INSTANCE' && iconLayerNamesForMeasurement.includes(child.name)) vis[child.name] = child.visible;
        }
        return vis;
      });
      for (const comp of comps) {
        for (const child of comp.children) {
          if (child.type === 'INSTANCE' && iconLayerNamesForMeasurement.includes(child.name)) child.visible = true;
        }
      }
      maxW = Math.max(...comps.map((c) => c.width), 60);
      maxH = Math.max(...comps.map((c) => c.height), 24);
      for (let i = 0; i < comps.length; i++) {
        const vis = builtVisibility[i];
        for (const child of comps[i].children) {
          if (child.name in vis) child.visible = vis[child.name];
        }
      }
    } else {
      maxW = Math.max(...comps.map((c) => c.width), 60);
      maxH = Math.max(...comps.map((c) => c.height), 24);
    }

    // T23: grid layout generalizes beyond State x Variant — COLUMNS = State
    // (matches "State columns x stacked ... row groups" from the task),
    // ROWS = the cartesian product of every OTHER axis (the enum axis, then
    // curated boolean axes in OPS.axes order), so this scales to any number
    // of fanned-out axes for any component. Sizes are hug/content-driven —
    // pitch computed from the components AFTER building, same pattern as
    // build-page.mjs.
    // The INTERACTION-state axis, whose value lives on v.state. A CASE axis can
    // also legitimately be called "State" (Checkbox Group / Radio Group model
    // Error and Disabled as attribute-driven cases, not pseudo-classes), and
    // its value lives in v.axisValues instead — so match on the axis having no
    // 'kind' as well as on the name, and compare by IDENTITY below. Matching on
    // the name alone made valueForAxis return an undefined v.state for those
    // components, which collapsed every column onto x=0 and stacked all three
    // State variants on top of each other.
    const stateAxisDef = OPS.axes.find((a) => a.name === 'State' && !a.kind);
    const colAxisDef = stateAxisDef || OPS.axes[0] || null;
    const rowAxisDefs = OPS.axes.filter((a) => a !== colAxisDef);
    const cols = colAxisDef ? colAxisDef.values : [null];

    function valueForAxis(v, axisDef) {
      if (!axisDef) return null;
      if (axisDef === stateAxisDef) return v.state;
      if (!axisDef.kind) return v.variant; // the enum (Variant-like) axis — the only non-State axis without a boolean 'kind'
      return (v.axisValues || {})[axisDef.name];
    }
    function cartesianRows(list) {
      return list.reduce((acc, axis) => acc.flatMap((combo) => axis.values.map((val) => [...combo, val])), [[]]);
    }
    const rowCombos = cartesianRows(rowAxisDefs);
    const rowKeyOrder = rowCombos.map((combo) => combo.map((val, idx) => rowAxisDefs[idx].name + '=' + val).join('|'));
    function rowKeyFor(v) {
      return rowAxisDefs.map((a) => a.name + '=' + valueForAxis(v, a)).join('|');
    }

    const pitchX = Math.ceil((maxW + 40) / 2) * 2;
    const pitchY = Math.ceil((maxH + 40) / 2) * 2;
    const gridOrder = [];
    for (let i = 0; i < OPS.variants.length; i++) {
      const v = OPS.variants[i];
      const comp = comps[i];
      const gx = colAxisDef ? cols.indexOf(valueForAxis(v, colAxisDef)) : 0;
      const gy = rowKeyOrder.indexOf(rowKeyFor(v));
      comp.x = 40 + Math.max(gx, 0) * pitchX;
      comp.y = 40 + Math.max(gy, 0) * pitchY;
      gridOrder.push({ comp: comp, gx: Math.max(gx, 0), gy: Math.max(gy, 0), i: i });
    }

    // G5: every axis is ordered default-first (derive-ops), so the top-left
    // cell is the code default and Figma makes it the set's defaultVariant
    // (the defaultValue an AI reads in componentPropertyDefinitions). The
    // variants are handed over in that same reading order, but that does NOT
    // reorder the property panel: read back live on al-avatar 2026-11-29,
    // Badge's variantOptions stayed Danger, None, Success, Warning (defaultValue
    // None) both with the set's children in page order and after re-inserting
    // them in reading order. The offline mock appends in the order given,
    // which is why it suggested otherwise.
    gridOrder.sort((a, b) => (a.gy - b.gy) || (a.gx - b.gx) || (a.i - b.i));
    const set = figma.combineAsVariants(gridOrder.map((o) => o.comp), page);
    set.name = OPS.componentSetName;
    // Combined: no longer loose, so no cleanup sweep may ever match them.
    for (const o of gridOrder) { try { o.comp.setPluginData(LOOSE_MARK, ''); } catch (e) { misses.add('loose-mark-clear-failed:' + o.comp.name); } }
    set.x = 0; set.y = 0;

    // CLIP FROM CODE, closing pass (2026-11-30, rules lane; replaces the
    // fix2-al-date-picker "unclip unless rounded" guess). createFrame clips by
    // default, but a CSS box paints its overflow unless its computed overflow
    // says otherwise: Date Picker's Error ring (a 1px spread shadow on the
    // nested Input) lost its bottom row to the plain __body wrapper, and the
    // rounded Select / Combobox / Pagination / Search containers cut their
    // rings too. Every generated FRAME inside each variant (never an instance
    // interior) now clips exactly when (a) its measured overflow clips
    // (CLIP_MARK) and it hosts no drawn outline ring (RING_MARK: CSS never
    // clips an element's own outline), or (b) it carries a spread drop shadow
    // (the documented exception, see hasSpreadDropShadow). The variant root
    // was decided at creation from rootClip and its own overflow; (b) applies
    // to it too. The marks are cleared so no plugin data is left in the file.
    // The set itself stops clipping, since its variants sit flush at 0,0 and a
    // ring outside the first row/column would be cut.
    {
      const stack = [];
      for (const v of set.children) {
        if (v.type === 'COMPONENT' && !v.clipsContent && hasSpreadDropShadow(v)) v.clipsContent = true;
        if ('children' in v) stack.push(...v.children);
      }
      while (stack.length) {
        const n = stack.pop();
        if (n.type === 'INSTANCE') continue;
        if (n.type === 'FRAME') {
          let byCode = false;
          let ringHost = false;
          try {
            byCode = n.getPluginData(CLIP_MARK) === '1';
            ringHost = n.getPluginData(RING_MARK) === '1';
            if (byCode) n.setPluginData(CLIP_MARK, '');
            if (ringHost) n.setPluginData(RING_MARK, '');
          } catch (e) { misses.add('clip-mark-unreadable:' + n.name); }
          const want = (byCode && !ringHost) || hasSpreadDropShadow(n);
          if (n.clipsContent !== want) n.clipsContent = want;
        }
        if ('children' in n) stack.push(...n.children);
      }
      try { set.clipsContent = false; } catch (e) { misses.add('set-unclip-failed:' + e.message); }
    }

    // T21: combineAsVariants sizes the resulting COMPONENT_SET (layoutMode
    // NONE — a static bounding box, not a HUG frame) from its children's
    // geometry AT THIS MOMENT. The force-visible/restore measurement above
    // can leave a property-mode icon narrower again by the time combine
    // runs (restored to ITS true, possibly-hidden state) even though the
    // PITCH already reserved the wider worst case — so the set, and the
    // presentation frame hugging it below, must be explicitly sized to the
    // full reserved grid footprint, or the last row/column clips against
    // that frame's edge instead of showing its reserved padding. Never
    // shrinks below what combineAsVariants already measured — only grows.
    {
      const footprintW = 40 + Math.max(cols.length - 1, 0) * pitchX + maxW;
      const footprintH = 40 + Math.max(rowKeyOrder.length - 1, 0) * pitchY + maxH;
      if (footprintW > set.width || footprintH > set.height) {
        try { set.resize(Math.max(set.width, footprintW), Math.max(set.height, footprintH)); }
        catch (e) { misses.add('set-resize-for-icon-worst-case'); }
      }
    }

    // T21: presentation FRAME — real padding (bound to a spacing token, not
    // a literal), fill bound to the site's own background token (unlike
    // PageNode, FrameNode.fills CAN bind a variable — this is the real
    // presentation surface now; the page-background literal above stays a
    // secondary fallback). HUG auto-layout with ONE child (the set) is a
    // padding box, nothing more — no manual size math needed, and no
    // resize() is ever called (Sizing Modes ref trap stays avoided).
    const presentationFrame = figma.createFrame();
    presentationFrame.name = OPS.componentSetName + ' — Generated';
    page.appendChild(presentationFrame);
    // VERTICAL since 2026-08-29 (owner direction): the doc header sits ABOVE
    // the set in the SAME frame, and that is the whole page — the separate
    // "— Prop Sheet" frame, its variant break-out grid and its dashed
    // separators are retired. Variants are expanded by hand with Propstar
    // when a page wants them, so nothing generated depends on that layout.
    presentationFrame.layoutMode = 'VERTICAL';
    presentationFrame.primaryAxisSizingMode = 'AUTO';
    presentationFrame.counterAxisSizingMode = 'AUTO';
    bindNum(presentationFrame, 'itemSpacing', FRAME_PADDING_FIGMA_VAR);
    bindNum(presentationFrame, 'paddingTop', FRAME_PADDING_FIGMA_VAR);
    bindNum(presentationFrame, 'paddingBottom', FRAME_PADDING_FIGMA_VAR);
    bindNum(presentationFrame, 'paddingLeft', FRAME_PADDING_FIGMA_VAR);
    bindNum(presentationFrame, 'paddingRight', FRAME_PADDING_FIGMA_VAR);
    { const p = await boundSolid(SITE_BG_FIGMA_VAR); if (p) presentationFrame.fills = [p]; }
    // Header FIRST so it renders above the set in the vertical stack. It
    // degrades to nothing (a NAMED miss) if the master is absent — the set
    // still generates, because the set is the artifact that matters.
    const docHeaderTextNodes = [];
    const bodyFont = { family: 'IBM Plex Sans', style: 'Regular' };
    try { await figma.loadFontAsync(bodyFont); }
    catch (e) { await figma.loadFontAsync({ family: 'Inter', style: 'Regular' }); bodyFont.family = 'Inter'; }
    const headerPlan = OPS.header ? Object.assign({}, OPS.header, {
      width: Math.max(set.width, OPS.header.minWidth || 0),
    }) : null;
    const docHeaderInstance = await buildDocHeader(headerPlan, misses, bodyFont, docHeaderTextNodes);
    if (docHeaderInstance) presentationFrame.appendChild(docHeaderInstance);
    if (docHeaderTextNodes.length) { try { await linkTextStyles(docHeaderTextNodes); } catch (e) { misses.add('doc-header-text-style-link-failed'); } }

    presentationFrame.appendChild(set); // auto-layout repositions set itself; the manual x/y above is moot post-reparent
    presentationFrame.x = 0; presentationFrame.y = 0;

    // T21: "dep on defaults" — never hardcode Light or Dark; read whichever
    // mode the collection's OWN defaultModeId currently names and set THAT
    // explicitly on the frame, so bound theme variables under it always
    // resolve consistently regardless of the file's own current appearance.
    const themeModeCollection = (await figma.variables.getLocalVariableCollectionsAsync())
      .find((c) => c.name === THEME_MODE_COLLECTION_NAME);
    let appliedThemeMode = null;
    if (themeModeCollection) {
      try {
        presentationFrame.setExplicitVariableModeForCollection(themeModeCollection, themeModeCollection.defaultModeId);
        appliedThemeMode = themeModeCollection.modes.find((m) => m.modeId === themeModeCollection.defaultModeId)?.name ?? themeModeCollection.defaultModeId;
      } catch (e) { misses.add('explicit-variable-mode:' + THEME_MODE_COLLECTION_NAME); }
    } else {
      misses.add('variable-collection:' + THEME_MODE_COLLECTION_NAME);
    }

    // Spec 2026-08-26-contract-coverage… (found live on the composite
    // pilot): property wiring must search a variant's OWN tree only — never
    // descend INTO a nested component INSTANCE. variant.findOne(n => n.type
    // === 'TEXT') happily returns a text node inside a nested Checkbox
    // instance, and setting componentPropertyReferences on a node that
    // belongs to another component's instance THROWS, killing the whole
    // property. Instances themselves are still candidates (icon layers ARE
    // direct-child instances); their INTERIORS are not.
    function findOwnNode(rootNode, pred) {
      const stack = [...(rootNode.children || [])];
      while (stack.length) {
        const n = stack.shift();
        if (pred(n)) return n;
        if (n.type !== 'INSTANCE' && 'children' in n) stack.push(...n.children);
      }
      return null;
    }

    // G7 — NO ORPHAN PROPERTIES. A component property wired to no node
    // controls nothing, and a designer or an AI reader takes it at its word
    // (an accordion "Text" that edits nothing; a "Slot Before" that toggles no
    // layer because the anatomy walk never draws slot icons). derive-ops emits
    // Text only where the walk draws own text, so reaching this is a real
    // disagreement between the ops and the build: the property is REMOVED
    // and the removal is NAMED, never left behind silently.
    function dropUnwired(propRef, prop) {
      try { set.deleteComponentProperty(propRef); }
      catch (e) { misses.add('component-property-unwired-kept:' + prop.name); return; }
      misses.add('component-property-unwired-removed:' + prop.name);
    }
    const addedProps = [];
    for (const prop of OPS.componentProperties) {
      try {
        if (prop.type === 'TEXT') {
          const propRef = set.addComponentProperty(prop.name, 'TEXT', prop.default || '');
          let wired = 0;
          for (const variant of set.children) {
            // Never wire the Text property onto a curated literal glyph (the
            // breadcrumbs '/'): the property's default would overwrite it.
            // Match the measured default, not the shallowest text. A card's
            // body is shallower than its nested heading; wiring that body
            // replaced its copy with a second heading.
            const tn = findOwnNode(variant, (n) => n.type === 'TEXT' && !String(n.name).startsWith('Literal: ') && n.characters === prop.default);
            if (tn) { tn.componentPropertyReferences = { characters: propRef }; wired++; }
          }
          if (!wired) { dropUnwired(propRef, prop); continue; }
          addedProps.push(prop.name);
        } else if (prop.type === 'BOOLEAN') {
          const propRef = set.addComponentProperty(prop.name, 'BOOLEAN', !!prop.default);
          if (prop.layerName) {
            let wired = 0;
            for (const variant of set.children) {
              const layer = findOwnNode(variant, (n) => n.type === 'INSTANCE' && n.name === prop.layerName);
              if (layer) { layer.componentPropertyReferences = { ...(layer.componentPropertyReferences || {}), visible: propRef }; wired++; }
            }
            if (!wired) { dropUnwired(propRef, prop); continue; }
          }
          addedProps.push(prop.name);
        } else if (prop.type === 'INSTANCE_SWAP') {
          // T19: wire AFTER combineAsVariants, same as TEXT/BOOLEAN above —
          // addComponentProperty only accepts the COMPONENT_SET (SKILL.md
          // §3). T29: the property's own mainComponent default/target is
          // now the DS "Icon" WRAPPER (ICON_WRAPPER_MASTER) — every "Icon
          // Before"/"Icon After" layer this run built IS an instance of that
          // wrapper (see buildVariant) — never the raw Phosphor glyph
          // component that used to be wired here directly. The glyph
          // (iconComponentsByLayer, keyed by name, never stored as an id in
          // OPS) still gates whether this side was built at all this run —
          // a glyph miss means no icon instance exists for that layer name,
          // so there is nothing for this property to reference either; a
          // wrapper miss means NOTHING is wired for ANY side, same
          // honest-degrade convention bindNum/boundSolid already use.
          const glyphComp = iconComponentsByLayer[prop.layerName];
          if (!glyphComp) { misses.add('component-property:' + prop.name + ' (icon "' + prop.default + '" not found)'); continue; }
          if (!ICON_WRAPPER_MASTER) { misses.add('component-property:' + prop.name + ' (Icon wrapper component not found)'); continue; }
          // Mirrors the REAL Button set's own INSTANCE_SWAP shape (node
          // 4271:9562, read live): preferredValues is a one-entry
          // [{ type: 'COMPONENT', key }] array naming the component a
          // designer SHOULD swap to (there, a Phosphor library key; here,
          // the wrapper's own key, since the wrapper — not a raw glyph — is
          // the correct thing to swap to at this position).
          // addComponentProperty's 4th (preferredValues) argument is
          // undocumented in this environment's plugin API surface — attempt
          // it, fall back to the 3-arg form and report the gap rather than
          // failing the whole property.
          let propRef;
          try {
            propRef = set.addComponentProperty(prop.name, 'INSTANCE_SWAP', ICON_WRAPPER_MASTER.id, [{ type: 'COMPONENT', key: ICON_WRAPPER_MASTER.key }]);
          } catch (e) {
            propRef = set.addComponentProperty(prop.name, 'INSTANCE_SWAP', ICON_WRAPPER_MASTER.id);
            misses.add('instance-swap-preferred-values-unsupported:' + prop.name);
          }
          let wiredSwap = 0;
          for (const variant of set.children) {
            const layer = findOwnNode(variant, (n) => n.type === 'INSTANCE' && n.name === prop.layerName);
            if (layer) { layer.componentPropertyReferences = { ...(layer.componentPropertyReferences || {}), mainComponent: propRef }; wiredSwap++; }
          }
          if (!wiredSwap) { dropUnwired(propRef, prop); continue; }
          addedProps.push(prop.name);
        }
      } catch (e) { misses.add('component-property:' + prop.name); }
    }

    // Best-effort text-style linkage — scoped to just the text nodes THIS
    // run created (see plugin-snippets.mjs's linkTextStyles).
    // Page-lane runs REPORT every text node that ends the run with no style
    // binding (owner catch, round 10): finishText names it as a miss.
    const linked = await finishText();

    return JSON.stringify({
      imageTargets: IMAGE_TARGETS,
      page: page.name,
      reusedPage,
      set: set.id,
      componentSetName: set.name,
      variants: set.children.length,
      componentProperties: addedProps,
      iconWrapperComponent: ICON_WRAPPER_MASTER ? { id: ICON_WRAPPER_MASTER.id, key: ICON_WRAPPER_MASTER.key, name: ICON_WRAPPER_MASTER.name } : null,
      composite: IS_COMPOSITE,
      anatomyWalk: USE_ANATOMY_WALK,
      nestedSets: NESTED_SETS.map((e) => ({ tag: e.tag, setName: e.setName, resolved: !!nestedSetByTag[e.tag] })),
      missingVars: [...misses],
      textStylesLinked: linked,
      textNodesTotal: textNodes.length,
      textLineHeightRestored: [...new Set(LINE_HEIGHT_RESTORED)],
      spaceBetweenPacked: [...new Set(spaceBetweenPacked)],
      nestedInteriorFilled: [...new Set(NESTED_INTERIOR_FILLED)], nestedIconOverflow: [...new Set(NESTED_ICON_OVERFLOW)],
      overlaysPlaced: [...new Set(OVERLAYS_PLACED)],
      strokeWeightLiteralSides: STROKE_WEIGHT_LITERAL_SIDES,
      transparentBorderStrokes: TRANSPARENT_STROKE_NODES,
      oneLineUnwrapped: [...new Set(ONE_LINE_UNWRAPPED)],
      presentationFrame: presentationFrame.id,
      presentationFrameFill: SITE_BG_FIGMA_VAR,
      presentationFramePadding: FRAME_PADDING_FIGMA_VAR,
      explicitThemeModeCollection: THEME_MODE_COLLECTION_NAME,
      explicitThemeMode: appliedThemeMode,
      maxVariantWidth: maxW,
      maxVariantHeight: maxH,
      gridColumns: cols.length,
      gridRows: rowKeyOrder.length,
    });
  `;
}
