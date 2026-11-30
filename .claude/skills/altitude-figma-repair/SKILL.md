---
name: altitude-figma-repair
description: >-
  Fix ONE wrong thing in an existing Altitude Figma component set — a wrong colour, a
  missing/misnamed variant axis, an unbound token, a typo'd variant, a state that renders
  identically to Default — by patching the live nodes IN PLACE, using the component's
  contract as the statement of what they SHOULD be. Triggers: 'the icon colour is wrong in
  Figma', 'the divider is missing its vertical variant', 'field note colours are off',
  'this set doesn't match the code', 'update the Figma contract to record this change',
  'fix X in Figma without regenerating', 'targeted fix instead of regenerating'. Use this
  INSTEAD of `altitude-figma-generate` whenever the set is broadly right and one fact is
  wrong — regenerating replaces the whole set, mints new node ids, and orphans every
  instance and pinned node id pointing at it. Read this BEFORE writing to Figma.
---

# altitude-figma-repair

Contract-driven, in-place repair of a Figma component set.

Sibling skills: **`altitude-figma-generate`** (build a set FROM the contract — destructive,
whole-set), **`altitude-figma-sync`** (variable audits, measurement pipeline, hand-BUILDING
a set; its traps 1/3/4/5/27 all apply here), **`altitude-facts`** (code-side API truth).

## Why this exists

`generate-figma.mjs --page …` deletes and rebuilds `"<Name> — Generated"`. That is correct
when the set is wrong *in structure*. It is the wrong tool when one binding is wrong,
because it:

- mints a **new component-set node id**, so every pinned id (parity manifest, contract
  `bindings.figma.nodeId`, other components' nested instances) goes stale;
- discards any hand edit the owner made on the canvas since the last run.

A repair changes the one node that is wrong and leaves every id intact.

## The loop

```
0. OBSERVE   node scripts/contracts/extract-canvas.mjs --component al-X
             node scripts/contracts/diff-contracts.mjs --component al-X
1. DECIDE    which side is right — code, or canvas? (see "Who is right", below)
2. PATCH     figma_execute: mutate the specific node(s). Never delete the set.
3. RE-OBSERVE pnpm run parity:refresh        # ← Figma -> manifest. NOT optional.
4. CURATE    hand-edit the contract ONLY for facts derivation cannot reach (pairWith)
5. DERIVE    node scripts/contracts/emit-contracts.mjs --refresh
6. GATE      node scripts/contracts/emit-contracts.mjs --check --check-drift --check-determinism
             node scripts/contracts/build-component-docs.mjs && pnpm run gate:contracts
7. STAMP     pnpm run parity:synced al-X
```

**Step 3 is the one everybody skips.** `props[].bindings.figma` is DERIVED from the parity
manifest's cached observation of the real set — not read live. Edit Figma, skip
`parity:refresh`, and step 5 will faithfully re-derive from a stale snapshot and quietly
erase the curation you just wrote. Symptom: you set a binding, run `--refresh`, and the
binding comes back `null`. That is not a bug; the manifest genuinely had not seen your edit.

## Who is right — code or canvas?

Not automatic. The split that holds in this repo:

| Kind of fact | Source of truth | Repair direction |
|---|---|---|
| Token **values** (a colour's hex, a space's px) | **code** (`styles/tokens-dtcg/`) | fix the Figma *variable* |
| Which **token** a part uses | **code** (the component's `.scss`) | fix the Figma *binding* |
| Variant **axis names and labels** | **canvas** (what a designer reads) | curate `pairWith` in the contract |
| Whether a variant/state **exists at all** | **code** (the CEM / measured states) | add or delete the Figma variant |
| **Anatomy / structure** | code, but see below | if structure is wrong, this is the wrong skill — regenerate |

CLAUDE.md is explicit that Figma Variables are generated FROM the DTCG tokens, "never the
reverse" — so a value disagreement is always Figma's to lose. Axis *labels* are the
exception, because they are a design-surface decision (`Orientation`, not `variant`).

## Curating a pairing the emitter cannot derive (`pairWith`)

`figmaPropBindingFor()` pairs a code prop to a Figma component-property **by normalized
name only** — `normKey` lowercases, strips non-alphanumerics, and strips the `is`/`has`
prefixes in `NAME_ALIAS_PREFIXES`. A deliberate semantic rename is therefore
**underivable**: code `variant` will never meet Figma `Orientation`.

Curate it on the prop, in the contract:

```jsonc
"bindings": {
  "code":  { "attribute": "variant" },
  "figma": { "kind": "VARIANT", "property": "Orientation",
             "options": ["Horizontal", "Vertical"],
             "pairWith": "Orientation" }        // ← the curated half
}
```

Only the **pairing** is hand-owned. `kind` and `options` are still re-derived from the
manifest on every `--refresh`, so this can never assert an axis Figma does not have — if
the property disappears, the whole binding drops to `null` and `--check-drift` says so.
(`scripts/contracts/emit-contracts.mjs`, `carryForwardPropAxisCuration`.)

Two props may legitimately share one axis: `al-field-note`'s `isError` and `isDisabled` are
both `pairWith: "State"`, because the canvas collapses both booleans into `State =
Default | Error | Disabled`. That records "this prop is expressed on the State axis" —
honest, and strictly better than `null`. It does **not** record which value maps to which
prop; no contract field carries that today.

## Adding a VARIANT axis in place (worked example)

Decision #17, 2026-11-29: the live Button set (3538:36730, 120 variants, 36 instances)
gained `Icon Only = No | Yes` without losing an id. What it took, in order:

- Rename every existing child to append `, Icon Only=No` (trap 3). The axis appears with
  that single option, the default variant does not move (trap 15), and every existing
  instance reads `Icon Only: No` against its UNCHANGED main component id.
- Build the new rows by `clone()`-ing the matching No variant, then applying MEASURED facts
  only. `clone()` drops the component-property references of the clone's layers (the label
  came back `{}`), so re-attach each reference from the SOURCE variant, and read it back.
- Facts the plan did not measure (here Sm/Lg, `neutral`, pill) are measured first, not
  inferred: inject the missing cases into the harness page and call `window.__spec(state)`
  — the same instrument as spec-*.json, nothing in the repo changes. It overturned the
  brief: icon-only Sm renders 40x40 and Lg 40x48 (24px icon + 8px padding beat the 32px
  min-height), not 32/48 squares.
- A page whose set sits ABSOLUTE inside a `❖ <Name>` GRID frame grows only through grid
  TRACKS: the page frame clips, so new rows outside the tracks export clipped (40x4 for a
  40x40 variant). Add rows (`gridRowCount`, then `gridRowSizes`), cells and labels. A
  `clone()` lands on its prototype's grid area: track it before moving it, collapse its
  span to 1x1, `setGridChildPosition`, then re-span.
- Verify by fingerprint, not by eye alone: ids, structure, bindings and geometry of every
  pre-existing variant, every instance's main id and props, plus byte-identical PNG
  exports of a few untouched variants.
- Then pair the code prop (`pairWith`), refresh the manifest entry, `--refresh` (it must
  report `refreshed 0` — disk already equals derivation), regenerate the docs.
- A nested instance's icon WRAPPER ignores `resize()`, but the glyph inside the wrapper's
  SLOT is instance-owned: it can be set FIXED, resized, and centred via the slot's
  alignment, and that override survives a variant switch (probed live).

## Hard-won traps

One rule each. Dated incident narrative for every trap below lives in
`.altitude/ai-readiness/trap-index.json` (`provenance`), with its lifecycle
(`open` / `evaluated` / `gated`) — read that, not this file, when you want the story.

### 1. A pinned node id keeps resolving AFTER the node is deleted

`figma.getNodeByIdAsync('3435:877')` happily returns a detached `COMPONENT_SET` whose
parent chain reaches **no PAGE**, with `node.removed === false`. "It resolved" is not
proof it is in the document, and a ghost extracts cleanly — reporting a *deleted* set as
in-sync, with the OLD set's axes. **If two tools report different axes for one component,
suspect this first**: one resolves by id, the other by name.

Always liveness-check:

```js
function isLive(n) {
  try { if (n.removed) return false; } catch (e) { return false; }
  let q = n;
  while (q && q.type !== 'PAGE') q = q.parent;
  return !!q && figma.root.children.indexOf(q) !== -1;
}
```

Fixed in `extract-canvas.mjs`. `refresh-figma-digests.mjs` was never affected — it scans
`🛠` pages by name and so cannot see a ghost.

### 2. Opacity is a PERCENTAGE, and a value comparison PASSES when the canvas is broken

Canonical statement of the opacity unit convention; altitude-figma-sync#5 cites this one.

A variable bound to a node's `opacity` is resolved in the unit the UI shows (percent) and
divided by 100 — even though the field itself is 0–1.

| `opacity/40` stored | `node.opacity` renders |
|---|---|
| `0.4` (matches the code token) | `0.004` — invisible |
| `40` | `0.4` — correct |

**The only valid check is to bind it and read back `node.opacity`.** The obvious
verification is the wrong one: comparing the stored number to the code token
(`0.4 === 0.4`) *succeeds* exactly when every disabled state in the library is silently
broken. See `.altitude/FIGMA-SYNC.md` § "Opacity is a PERCENTAGE on the Figma side".

Generalisation: before trusting any audit that compares Figma values to code values, ask
whether that field has a *unit convention*. Value equality is not the same as correctness.

### 3. Renaming variant children IS renaming the axis

Figma derives `componentPropertyDefinitions` for VARIANT props from the child COMPONENT
names. There is no separate "rename axis" call — rename the children and the axis follows:

```js
c.name = 'State=Default, Orientation=Vertical';   // adds/renames the Orientation axis
```

Every child must carry the same axis set, or Figma reports the set as having conflicting
properties. This is also how you fix a typo'd value (`Verical` → `Vertical`) without
touching anything else. Never toggle `visible` on a property-bound layer in the default variant: it rewrites the BOOLEAN default for every instance still on it (2026-11-30).

### 4. An unbound fill that happens to be the right colour is still broken

**Check `fills[0].boundVariables.color`, never just the RGB.** A hand-picked colour can
match its token exactly and still be wrong, because it does not follow mode/brand switches.

When you bind, pass the variable's **own resolved RGBA** as the literal — resolve the alias
chain yourself, since a Tier-2 variable usually aliases down to Tier 1. Why the literal
you pass matters at all: `altitude-figma-sync` § 4, plugin-API trap 4. Effects: `setBoundVariableForEffect` returns the shadow with `spread` reset to 0, and a spread-only ring renders only on a frame with `clipsContent` on; restore `spread`, then look at the PNG (2026-11-30).

### 5. Recolour must not be gated behind glyph resolution

**Placement, glyph swap, and recolour are three independent steps; a failure in one must
not skip the others.** When they shared one `if (glyphName && nestedGlyphByName[glyphName])`
in `build-set-code.mjs`, a failed Phosphor lookup still placed the wrapper instance — with
its cached default glyph and a hardcoded white fill. Presents as "the chip's close icon is
the wrong colour"; the actual cause is a *missing icon*, two steps upstream.

### 6. Phosphor glyphs resolve only from a VERIFIED in-file component SET

`isVerifiedPhosphorIconSet()` requires the owning node to be a `COMPONENT_SET` whose variant
properties match a known-genuine Phosphor icon. A **lone `COMPONENT`** named `X` on a
scratch page does *not* qualify, so the lookup misses even though something called `X` is
right there. Check `misses` / `missingVars` — the generator degrades honestly and names it.
The other resolution route, and when a human must bootstrap an instance: canonical:
altitude-figma-generate#8.

### 7. A Phosphor glyph ships a FULL-BLEED bounding vector — never paint it

A Phosphor icon instance contains the real shapes **plus** one VECTOR the same size as the
icon box (16x16 for a 16px icon). Painting every vector fills that bounding box solid and
the glyph reads as a knocked-out silhouette — a coloured square with a white mark in it.

Paint only the vectors SMALLER than the box, and clear the glyph instance's own fill:

```js
const box = Math.max(glyph.width, glyph.height);
glyph.fills = [];
for (const v of glyph.findAll(n => n.type === 'VECTOR')) {
  if (Math.round(v.width) >= Math.round(box) && Math.round(v.height) >= Math.round(box)) { v.fills = []; continue; }
  v.fills = [paint];
}
```

Size-filtering the vectors is the one rule that holds for all three Phosphor shapes — paint
on the instance, paint on the vectors, and a bounding vector — which is why
altitude-figma-generate#6 (wrapper carries its own fill) and its `recolorIconChildren` note
(do NOT recolor the instance root, or CheckCircle-style icons go solid) only look
contradictory.

### 8. `addComponentProperty(name, 'INSTANCE_SWAP', …)` wants a NODE ID, not a key

`defaultValue` for an INSTANCE_SWAP property is the default component's **node id**
(`'3509:4324'`), not `component.key` — the obvious guess, and what every other key-taking
API in the plugin surface wants. The key fails with `in addComponentProperty: Property
value is incompatible with component property type`, which reads like a TYPE error.

Related: `importComponentByKeyAsync` only accepts a **COMPONENT** key, never a
COMPONENT_SET key. To reach a glyph inside a remote icon SET, take the key off a live
instance's `getMainComponentAsync()` (a specific variant), not off the set.

Also: `addComponentProperty` does NOT dedupe. A retry after a partial failure silently adds
`Slot After2`; check `componentPropertyDefinitions` first and `deleteComponentProperty` any
duplicate you created.

### 9. `--refresh` materialises half-landed changes into a gate failure

**After any `--refresh`, run `--check` (schema) too.** `--check-drift` cannot catch a
half-landed emitter change: when `emit-contracts.mjs` grew a `layout.wrap` fact the schema
did not allow, drift stayed **green** because disk and derivation agreed — they were just
both invalid, and only the first `--refresh` (which wrote `wrap` into 7 contracts) turned
`--check` red. If `--check` fails on a field you did not touch, the emitter grew a fact the
schema lacks: complete the landing, do not revert the contracts.

### 10. Two sets on one page can share a NAME — and the tools then disagree

`refresh-figma-digests.mjs` scans by name and takes the first; `extract-canvas.mjs`
resolves by pinned id. When a `🛠` page carries both the owner's hand-built reference set
and the generated set under the SAME name, the manifest describes one and the generated
artifacts describe the other, permanently.

Fix both halves: rename the reference set to `"<Name> (reference)"` so by-name resolution
is unambiguous (it then correctly shows up in the manifest's `figmaOnly` list — reference
material with no code component), and pin the manifest at the maintained set.

### 11. The contract can UNDER- and OVER-state the variant matrix

Both directions are live:

- **Under**: a state reaches the contract only with a measured `stateOverride` or an SCSS
  delta, and attribute-driven cases (Error/Disabled) are recorded as anatomy CASES, not
  states. Eight components' sets were missing states their reference sets had.
- **Over**: a cartesian case-axis fan-out invents combos never measured — al-progress's
  `Shape=Bar × Size=Lg|Md|Xl` are not real (`circleSize` only applies when `isCircle`),
  so 6 phantom variants had to be pruned.

**After restoring a state or pruning a phantom, re-run `emit-contracts.mjs --check-drift`
and re-read what the contract now claims the matrix is.** A repaired canvas and a stale
contract disagree loudly. (The prop sheet that used to make this worse is gone —
`generate-figma.mjs --sheet` exits 2 — so there is no sheet to re-sync after a repair.)

### 12. A `width: 100%` component measures ZERO WIDE

`width: 100%` / `flex: 1` in an unconstrained harness measures `{w: 0, …}`, and generation
then produces an **empty 100×100 frame** — `createFrame`'s default, no children at all
(al-progress's bar; its intrinsically-sized circle generated fine).

The durable fix is a harness width in the measurement pass. The repair is to build that
node by hand at a representative width using the contract's own token bindings. **Do not
"fix" it by deleting the node** — an invisible component reads as a generator bug forever.

### 13. "The Figma set has no padding" is usually a MEASUREMENT bug, not a Figma bug

**When a generated set is missing a visual property, diff the CONTRACT against the SCSS
*before* touching Figma.** A canvas repair is wiped by the next generation; a fix in the
probe list corrects every component at once.

`measure-lib.js` recovers tokens by reading the **authored declaration** off each matching
CSS rule, so its `PROPS` list must contain the exact property name the SCSS wrote. It once
listed only the PHYSICAL longhands while 27 components authored LOGICAL ones
(`padding-block-start`, `padding-inline-start`, …) — 64 declarations invisible to the
contract, so those components generated with no padding at all. Fixed by adding the logical
names to `PROPS` and folding them onto the physical sides in `expand()` (LTR:
`inline-start` → left). **The same class of bug is still open for `<th>` padding and for
`calc()` values.**

### 14. Do not hand-edit a derived field to "record" a change

Only `status`, `version`, and the curation fields (`axis`, `omit`, `pairWith`, slot
`figmaAxis`/`figmaOmit`) survive a `--refresh`. Anything else you hand-write into a contract
is overwritten the next time anyone refreshes, and `--check-drift` will flag it in the
meantime. "Record it in the contract" almost always means *fix the observation source and
re-derive*, not *type the answer into the JSON*.

### 15. `defaultVariant` is POSITIONAL and read-only — reordering children does nothing

The variant a designer gets when they drag the component in is the **top-left-most**
cell (min y, then min x). `ComponentSetNode.defaultVariant` has a getter and **no
setter**, and `insertChild(0, …)` moves the layer without moving the default — measured
2026-09-06 on al-button: Primary became `children[0]` and the default stayed Bare.

So the only way to change it is to MOVE CELLS, and the axis blocks must move as blocks:

```js
// group by axis value, take each group's [base, end] along the axis coordinate,
// keep the original inter-group gaps, then relay out with the target group first
```

Three things this must respect: the axis runs along whichever coordinate the groups are
**disjoint** on (an axis disjoint on neither — al-checkbox's `Label`, nested inside each
State column — is interleaved and must be swapped pair by pair, width-aware, or the grid
scrambles); the sets are `layoutMode: NONE`, so this is pure repositioning; and the code
default is not always `Default` — for an enum axis it is the option no code value
produces (al-button's `Primary`), which is the same "unmatched option = the unset
default" rule `build-metadata-ops.mjs` uses.

Worth checking after any generation: a fresh set defaults to its first axis value, which
gave al-badge `Variant=Danger` and al-checkbox `Checked=Indeterminate`.

### 16. A letter-spacing VARIABLE is always pixels

Binding a FLOAT variable to `letterSpacing` forces `unit: PIXELS` (probed 2026-11-30:
PERCENT 1 became PIXELS 1). So `typography/letter-spacing/1` (code: 1%) renders 1px, and
the 20 text styles that bind it track visibly wide. Repair a set by setting
`{unit:'PERCENT', value:1}` on its text: that detaches the style but keeps the size, style,
line-height and fill bindings (al-stepper-item). The library-wide fix belongs in those styles.

## Verification

A repair is done when all of these are true — not before:

```bash
node scripts/contracts/emit-contracts.mjs --check              # schema, both projects
node scripts/contracts/emit-contracts.mjs --check-drift        # contract <-> code
node scripts/contracts/emit-contracts.mjs --check-determinism
node scripts/contracts/build-component-docs.mjs                # regenerate, then:
pnpm run gate:contracts                                        # all five legs
node scripts/contracts/diff-contracts.mjs --component al-X     # contract <-> canvas
pnpm run parity:synced al-X                                    # stamp, or it reports drift forever
```

Skipping `parity:synced` leaves a correctly-repaired component showing red in
`altitude_check_parity`, `GET /parity.json` and the docs ParityPanel.
