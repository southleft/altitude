# Figma Code Connect

Figma Dev Mode, and every AI tool that reads it, shows whatever code you give
it. Given nothing, it guesses, and a guessed snippet is worse than none because
it looks authoritative. These files give it real Altitude markup instead.

## They are generated. Do not hand-edit them.

    pnpm run code-connect          # write  (node scripts/contracts/build-code-connect.mjs)
    pnpm run check:code-connect    # drift gate: re-derive in memory, byte-compare (CI)
    pnpm run code-connect:parse    # the real CLI (npx @figma/code-connect@2.1.1) parses both labels; no token
    node scripts/contracts/build-code-connect.mjs --component al-button

Inputs, all tracked so CI re-derives the same bytes:

| Input | What it supplies |
|---|---|
| `.altitude/contracts/altitude/<tag>.contract.json` | the pinned Figma set, the code facts, and the **curation**: `bindings.figma.omit`, `kind`/`property`/`pairWith`, optional `trueOption` |
| `.altitude/figma-sync/canvas-projection.json` | the properties each set really has (names, types, variant values) |
| `libs/al-web-components/custom-elements.json` + `package.json` `exports` | the class to register and its public import specifier |
| `libs/al-react/src/index.ts` and the files it exports | the React wrapper per element |

**Order matters at sync time.** The projection is a tracked copy of the
gitignored canvas dumps. Refresh it after the canvas, then regenerate:
`contracts:canvas` → `pnpm run parity:projection` → `pnpm run code-connect` →
`pnpm run code-connect:parse`. Code Connect generated from a stale projection
is self-consistent but incomplete. It never emits an accessor for a property
the projection lacks, so new properties go unmapped until the projection is
refreshed.

## What is generated

Under `.altitude/code-connect/altitude/`, per covered component:

- `<tag>.wc.figma.ts`, label **Web Components**. This is the primary surface (owner decision, 2026-11-29). The snippet is the custom-element markup, and its imports are the public module plus the registration call from `.altitude/REGISTRATION.md`, e.g. `registerAltitude({ mode: 'stable' }, [[ALButton.el, ALButton]])`.
- `<tag>.react.figma.ts`, label **React**. The `@southleft/al-react` wrapper, imported from the package root.
- `figma.config.wc.json` and `figma.config.react.json`, one config per label. `include` is relative to the config's folder, so run the CLI with `--dir .altitude/code-connect/altitude` or from that folder. Neither config has a `parser` key.
- `skipped.json` names everything not carried.

These are Code Connect **CLI 2.x template files**: `// url=`, `// source=` and
`// component=` directives, `import figma from 'figma'`, accessors on
`figma.selectedInstance`, and `export default { example, imports, id, metadata }`.
The React file ends in `.figma.ts` as well, because CLI 2.x treats only
`.figma.ts` and `.figma.js` as templates. It refuses a parser-format
`.figma.tsx` file, and the legacy parsers are unmaintained since 2026-08-17.

### The mapping model

Every Figma property ends up in exactly one place: it is mapped, it is a
slot's toggle, or it is a named row in `skipped.json`.

1. **Contract bindings are authoritative.** `omit` never reaches a template.
   - VARIANT maps through `getEnum`. Enum props map each option to its code value, and an option with no code value maps to `undefined` explicitly. Boolean props map the option that means `true`.
   - BOOLEAN maps through `getBoolean`, inverted for `hideX` against "Show X".
   - TEXT maps through `getString` into the attribute.
   - A binding to a property the set does not have is not emitted, because it would be a broken accessor in Dev Mode. It is reported as `propsBoundToMissingFigmaProperty`.
2. **Conventions apply to properties no binding claims.** They mirror the slot rows of `PAIRING_CONVENTIONS` in contract-diff and the vocabulary derive-ops builds sets with:
   - "Slot X" shows or hides slot `x`.
   - "Icon X" (an INSTANCE_SWAP) fills slot `x`.
   - "Show X" maps to `hideX` (inverted), to `showX`, or shows slot `x`. "Show Helper" shows `field-note`.
   - A TEXT, BOOLEAN or VARIANT property named like a slot supplies that slot's text or its toggle. "Body" is the default slot.
   - "Text" or "Label" fills the default slot. It maps to the `label` prop only where `label` is the visible text, which is when the component has `hideLabel` or `hideLegend`. On `al-button` and `al-menu-item`, `label` is the accessible name for an icon-only control.
3. **Nested instances become real child markup.**
   - Children are found with `findConnectedInstances` and routed to the slot whose contract description names them.
   - A sub-component the parent renders itself (`composition.renders`) is never printed as a child.
   - A child bound for a named slot renders through its own `slot="…"` variant, which every template exports under `metadata.props.slot<Name>`. So Tabs prints `<al-tab-panel slot="panel">`. A wrapping `<span slot>` would break the parent's assigned-element queries.
   - `before` and `after` are icon slots: they take their content from the "Icon X" swap, never from a search.

Slots print only when the set expresses them. A slot the set cannot express is
never printed as a placeholder: an override slot replaces built-in content, so
a placeholder would change behaviour. A toggled slot prints only while its
toggle is on.

### Coverage

40 of 102 contracts pin a Figma set, and all 40 get both labels. The other 62
are named in `skipped.json`:

- 22 visual components have no Figma set yet.
- 37 are `al-icon-*` contracts for deprecated elements. The live `al-icon` has no contract.
- 3 are behaviour or layout components.

Icons are the largest open gap. The `before`, `after` and `icon` slots render
nothing until icons have Code Connect, which needs the owner's icon strategy;
see `slotContentNotConnected` in `skipped.json`.

**The `southleft` project is refused, not generated.** It was repointed on
2026-09-02 to a re-duplicated Figma file, so its pinned node ids address a
retired document. Re-seed them before lifting the refusal.

## Validating and publishing (owner-driven)

- **Parse.** `pnpm run code-connect:parse` runs the pinned CLI through `npx`. It needs no token and installs nothing into the repo.
- **Audit.** Run `figma_audit_code_connect` with `configs` set to both config paths, `libraryFileKey: y83n4o9LOGs74oAoguFcGS` and `figmaSource: "rest"`. It must report 0 errors. Over REST it sees published components only.
- **Publish.** The owner publishes the Figma library first: Dev Mode shows Code Connect only for published components.
  - Then dry-run `figma_publish_code_connect` with `project: .altitude/code-connect/altitude` and `configPath: …/figma.config.wc.json`, and publish the **Web Components** label.
  - Then repeat with `figma.config.react.json`.
  - A Professional plan allows one active framework label. On that plan, keep Web Components.
  - Publishing needs a token with "Code Connect: Write".
