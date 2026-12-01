# Figma ↔ code parity and AI-readiness sweep — 2026-11-29

Branch `parity/ai-ready-sweep` · Figma file "Altitude Design System" (`y83n4o9LOGs74oAoguFcGS`) ·
baseline commit `d3a57f43`. Started 2026-11-29; the work cut off by the usage limit was finished on
2026-11-30, and this report now covers both days.

## Executive summary

**What was asked.** Bring the Altitude code library and the Altitude Figma library into lockstep. Make both
readable by an AI as an API: annotations, accessibility, documentation, descriptions, component sets,
properties, token values and references. Remove anything superfluous or misleading. Prove the system can carry
complex compositions: a product inventory dashboard and a stock trader dashboard.

**What we found.** The two sides had drifted in both directions:

- 22 visual components existed in code with no Figma set.
- 7 paired sets disagreed with code on their properties.
- The contract diff counted 148 disagreements across 32 components.
- The parity engine reported 3 of 64 components in sync.
- Code Connect matched 0 of its 80 files.
- 63 components still carried the placeholder description `Component: al-x` instead of a real one.
- The always-loaded agent docs (`CLAUDE.md`, `AGENTS.md`) contained claims the code no longer backed.
- The library had no delta, meter, side navigation or chart components, all of which a dashboard needs.
- Floating panels (select, combobox, popover, tooltip, date picker) were clipped by any scrolling ancestor.

**What changed.**

- **Code:** every component has a truthful description and documented members (63 stubs, now 0), and 76
  components have authored guidance (was 11).
- **Code:** nine new elements: `al-delta`, `al-meter`, `al-side-nav` and `al-side-nav-item`, plus the chart
  family (`al-line-chart`, `al-sparkline`, `al-bar-chart`, `al-candlestick-chart`, `al-segmented-bar`) on one
  chart base. Data-visualisation tokens validated for colour-blind separation in both modes and both brands.
- **Code:** top-layer panels, numeric table columns, grid tracks that cannot blow out.
- **Code:** a correctness review found 68 candidate defects. 47 were confirmed twice (once by reproduction,
  once by a failed refutation). 45 fixes landed, each with tests (§2).
- **Dashboards:** two patterns built only from `al-*` components. Both failed their first independent grading
  on 3 major findings each, and both pass the regrade after fixes, several of them in the library.
- **Figma:** the file went from 40 to 59 component sets. Every set carries a description, a documentation link
  and four categorized annotations. The five documentation helpers are private.
- **Figma:** the variable sync is applied: 452 variables, 47 of them new data-viz variables, every one with a
  description and correct `codeSyntax`, 0 value drift against code. The 3 Figma-only variables are deleted.
- **Figma:** the triage repairs are applied in place; Input and Combobox were repaired in place again on
  2026-11-30 and pass check-parity.
- **Code Connect:** 59 of 60 sets mapped under both labels (Web Components and React), 0 errors.
- **Pipeline:** the contract generator learned 26 generic rules from what verification caught (§5). None is a
  per-component patch.
- **Docs:** the zeroheight styleguide was updated on 2026-11-30: 83 pages published, 74 of them corrected
  (68 component pages) and 9 new. The two dashboard Patterns pages are drafts waiting for the owner.
- **Canvas:** `pnpm canvas` is a full-bleed render surface for large compositions such as dashboards, and
  `.altitude/CANVAS.md` gives the prompt that builds one (§8).

**Where it stands.** The readiness scoreboard went from 48.2 to 69.2/100 (20 PASS, 18 OPEN, 6 NOT MEASURED).
The parity engine reports 4 components in sync (combobox, input, select, stepper), up from 3, and the
contract diff reports 266 open disagreements over 48 components. That diff now covers 59 canvas dumps
instead of 41, so the totals are not like-for-like. Most of the gap is token bindings and props the sets do
not represent yet (§6).

**What is not done.** Section 7 lists it in order. The short version:

- The docs site needs one rebuild so `gate:docs-panels` passes on `al-stepper`.
- The Figma letter-spacing variables bind as pixels where code uses percent. Every semibold text style tracks
  about 1px too wide.
- Card's inline layout, Toast's progress bar and Popover's menu variant are still off.
- 34 of 59 sets have not had the accessibility and lint audits.
- The owner still has to publish the Figma library, then Code Connect, and approve the zeroheight Patterns drafts.

## 1. The drift we found

### Measured baseline (morning of 2026-11-29)

| Measure | Value | Instrument |
|---|---|---|
| Component sets in the Figma file | 40 | `figma_execute` sandbox inventory |
| Code components paired with a Figma set | 41 paired, 34 property-in-sync, **7 with property drift** | `figma_check_library_parity` (CEM vs file) |
| Visual code components with no Figma set | **22** | `figma_check_library_parity` |
| Contract-vs-canvas disagreements | **148 across 32 components** (41 canvas dumps) | `scripts/contracts/diff-contracts.mjs --all` |
| Parity engine | **3 in sync of 64** | `libs/altitude-mcp/src/lib/parity.mjs` `computeParity` |
| Design-system health | 93/100; component metadata 79; category organisation 2 | `figma_audit_design_system_report` |
| FigmaLint | 25 real defects (after discarding doc-helper noise) | `figma_lint_design` |
| Code Connect | 0 of 80 files matched to a live node | `figma_audit_code_connect` |
| Readiness scoreboard | 48.2 / 100 | `scripts/ai-readiness/build-parity-scoreboard.mjs` |
| Components whose description was the `Component: al-x` stub | 63 | `git grep` at `d3a57f43` |
| Components with authored usage guidance | 11 | `apps/docs/src/content/guidance/` |

### The classes of drift

1. **Missing on the canvas.** 22 visual components shipped in code with no Figma set, including core ones
   (Alert, Avatar, Search, Stat, List, Toast, Spinner, Skeleton, Accordion, the date pickers, Stepper, Command
   Palette). An AI composing in Figma could not use what it could not find.
2. **Property and variant drift on paired sets.** Examples (all adjudicated, §4):
   - Card's slot regions were named differently on each side.
   - Tab used `Active` where code and ARIA say selected.
   - Input's text property was `Value` where it is really the placeholder.
   - Checkbox and radio dropped the error colour when checked.
   - Button had no icon-only form.
   - Range had no tooltip form.
   - Several single-literal enums (`'bare'`, `'inline'`, `'menu'`) could not be expressed as a named default.
3. **Token drift.** These Figma variables have no code token:
   - `border/radius/3`
   - `typography/line-height/76`
   - `typography/line-height/116`

   No variable carries a `codeSyntax.WEB` name, so an AI reading a bound variable could not tell which CSS
   custom property it is. The data-visualisation palette did not exist on either side.
4. **Metadata gaps.** Most sets had no description, no documentation link, no dev resources and no
   annotations. Category organisation scored 2/100.
5. **Code Connect gaps.** The 80 template files targeted the pre-2.x CLI and matched nothing.
6. **Code-side untruths and gaps.**
   - Placeholder descriptions on 63 components.
   - Undocumented members.
   - Agent docs describing a theming model (`brand` attribute) that was removed on 2026-09-10.
   - Removed components still named in places.
   - No delta, meter, side-nav or chart components.
   - Floating panels clipped by overflow.
   - No tabular figures for numbers.
   - Grid cells that let a wide table push past their track.
7. **Superfluous or misleading items for AI.**
   - Documentation helpers published as library components (Documentation Header, Swatch Row, Swatch, Header – Colors, Row – Colors).
   - An archived Combobox variant.
   - Token usage text that referred to "this session" and to audit IDs.

## 2. How each class was rectified, and which side moved

The rule, from the owner's precedent in `.altitude/audits/2026-11-25/ADJUDICATION.md`:

- Code owns token values, token usage, and whether a variant or state exists.
- The canvas owns axis labels.
- Where the two disagree on UX or accessibility, best practice wins and the other side follows.
- Measured browser values outrank token intent.

| Class | Side that moved | How |
|---|---|---|
| Missing sets | Figma | Generated from code through the contract pipeline (§5): measured anatomy → contract → generator → set, then an independent verifier compared the set to browser screenshots. 19 sets added over the two days; a set was regenerated only when nothing instanced it. |
| Property/variant drift | Both, per decision | 17 judgment calls (§4). Code-side halves are all applied. The Figma-side halves were applied in place on 2026-11-30, without changing node ids or breaking instances. One regressed: Card's `Show Header`/`Show Footer` toggles were lost when Card was regenerated (backlog 22). |
| Generator gaps exposed by verification | Pipeline | Each fixed as a generic rule, never per component (§5). |
| Token drift | Figma follows code | **Applied 2026-11-30.** The plan (`.altitude/token-sync/variable-sync-plan.json`, `scripts/figma-parity/build-variable-sync-plan.mjs`) made 1,175 changes and its read-back passed 452/452. It created 47 data-viz variables and wrote `codeSyntax`, scopes and descriptions. It also renamed the 6 effect styles to `theme/box-shadow/*` and hid 20 italic/underline text styles from publishing with a `_` prefix, keeping every style id. Five font-family variables held whole CSS stacks Figma cannot resolve; nothing bound them, so they took the first family. A full scan of 18,573 nodes found nothing bound to the 3 Figma-only variables, and they were deleted. `figma_export_tokens` then exported 452 tokens, and `pnpm run parity:tokens-drift` reports no drift. |
| Metadata | Figma follows code | **Applied 2026-11-30** by `scripts/contracts/figma/build-annotation-ops.mjs`. All 59 sets have a description, a documentation link and the four annotations (Development, Interaction, Accessibility, Content). A second dry run changes 0 sets. 54 sets also have two dev resources (docs page and source file). The 5 sets regenerated last (Card, Popover, Toast, Alert, Stat) do not: Figma times out on `getDevResourcesAsync` while its window is unfocused (backlog 25). |
| Code Connect | Code | `scripts/contracts/build-code-connect.mjs` emits CLI 2.x templates: `.wc.figma.ts` (primary label, Web Components) and `.react.figma.ts`. 121 files; `figma_audit_code_connect` maps 59 of 60 sets under both labels with 0 errors. Publishing waits for the library publish (backlog 11). |
| Code untruths | Code | Every component's JSDoc was rewritten against its behaviour, with named defaults added (all additive). Deprecations instead of breaks, e.g. `al-select` `isActive` and `al-stat` `invertPolarity`. Agent docs, skills and `.altitude/*.md` corrected claim by claim. A second pass on 2026-11-30 fixed 16 more false sentences while compressing `CLAUDE.md` and `AGENTS.md` back under their context budget. It also corrected the published package names (below). |
| Missing dashboard capability | Code | New components and fixes listed in the summary; each landed with tests and docs. |
| Superfluous items | Both | Code: session/audit references removed from token usage text. Figma: the five documentation helpers are private (`_` prefix, `DOC_HEADER_MASTER_NAME` in `scripts/contracts/figma/doc-header-style.mjs` updated). A stray "Propstar staging" frame (opacity 0, holding instances of deleted mains) was deleted. "Archive / Combobox/Default" has 0 instances but was left for the owner to delete (backlog 30). |

**The pre-commit correctness review (2026-11-30).** Eight reviewers split by area each listed candidate
defects: tables and stat, styles and tokens, charts, docs site, floating panels, new components, other
components, and agent artifacts. They found 68 (1 blocker, 23 major, 44 minor). 53 were taken to verification.
Each went to two agents, one trying to reproduce the defect and one trying to refute it:

- 47 were confirmed by both.
- 6 were reproduced but not confirmed by the refuter.
- The other 15 were not carried into verification.

The fix lanes landed 45 fixes. Each came with tests, most of them written to fail on the old code. Examples:

- **Table links.** Link cells now run URLs through the URL parser, so a `javascript:` URL hidden in JSON data
  no longer becomes a link.
- **Dialog.** An `isActive` open keeps a trigger that was set as a property.
- **Button.** The pressed label meets contrast on Southleft.
- **Top layer.** The top-layer controller forgets its measurement on hide, and panels flip above their anchor
  at the end of the page.
- **Charts.** Date parsing reads `YYYY-MM` as a local date and rejects out-of-range values, and axis ticks no
  longer repeat.
- **Validator.** It handles unterminated quotes, returns its whole report through a pipe, and resolves
  versioned tags to their base contract.
- **Docs.** Pages scrub internal tool names from public parity notes and register the icons their stages use.

The fix lanes left 8 items partly open because the files belonged to other lanes. A follow-up lane closed 6 of
them:

- the two-systems sentence in `libs/al-web-components/components/theme/theme.ts`
- the `cols:N` row in `AGENTS.md`
- modals that make a floating panel inert now close it
- the example apps' popover offset hooks
- the time list's cancelled-time reopen
- the accessibility totals counting the owner's untracked announcement

Two stay open: Southleft's light meter fill contrast, and blank icons on the Southleft docs stages
(backlog 33).

**Published package names.** npm carries `altitude-web-components` and `altitude-react`; the `@southleft/*`
names return 404. The mapping now lives in `.altitude/published-packages.json`, read through
`apps/docs/src/lib/packages.mjs`. Docs, `llms.txt`, READMEs, `MIGRATION.md` and `.altitude/REGISTRATION.md` use
the published names, and `pnpm --filter` lines keep the workspace names. This surfaced a real consumer bug:
`libs/al-web-components/cli/validate.mjs` only recognised `@southleft/al-react` imports. It now validates code
importing `altitude-react` too, with a test.

## 3. How the Figma Console MCP was used

The Console MCP talks to the open file through the Desktop Bridge plugin. That gives it the live, unpublished
canvas and the Plugin API, not just the published library. Every Figma decision here came from one of these
tools:

| Tool | What it found or did |
|---|---|
| `figma_check_library_parity` | Paired the CEM against the file's sets. Before: 41 paired, 7 drifted, 22 code-only. It also named the property each drifted set disagreed on, which became the triage list. After: 59 paired, 47 in sync, 12 drifted. |
| `figma_audit_design_system_report` | Scored the file 93/100, then 95. Component metadata went from 79 to 83. Category organisation went from 2 to 0, because no set name uses `/` grouping (an owner call, backlog 30). |
| `figma_lint_design` | Before: 25 real defects and the published doc helpers. After, on the 25 sets generated or repaired on 2026-11-29/30: 54 critical findings on 4 sets and 681 warnings. |
| `figma_audit_component_accessibility` | Per-set checks (contrast, target size, state coverage). On the same 25 sets the mean is 88.7, and 15 score 90 or above. |
| `figma_get_annotation_categories` | Read the file's own four categories (Development, Interaction, Accessibility, Content) so the annotation ops write into them instead of inventing new ones. |
| `figma_audit_code_connect`, `figma_get_code_connect_map` | Before: 0 of 80 files matched, which led to the CLI 2.x port. After: 59 of 60 sets mapped under both labels. |
| `figma_export_tokens` | The live variable inventory the sync plan diffs against. Before the sync it found the 3 Figma-only variables and the missing `codeSyntax`; after, it exported 452 tokens with 0 drift. It has to be called by name after enabling the variables toolset, because `figma_call` refuses it. |
| `figma_execute` | Ran the repo's contract generator, the in-place repairs, the variable sync and the metadata apply inside the file. A positive file guard ran before every write: the sandbox must report `y83n4o9LOGs74oAoguFcGS` / "Altitude Design System". |
| `figma_navigate` (lock), `figma_diagnose`, `figma_get_status` | Pinned the target file. Earlier in the session the bridge auto-selected a scratch file; the lock plus the positive guard keep writes on the real library. |
| `figma_capture_screenshot` | The verification loop. Each generated set was rendered and compared with the browser's screenshot of the same component. Through the repo shim it returns only metadata, so node exports and the generator's PNG became the visual evidence on 2026-11-30. |
| `figma_check_design_parity` | Spec checks built by `scripts/figma-parity/build-design-parity-specs.mjs` compare bound variables, not hex values, in both colour modes. |
| `figma_audit_code_adherence` | Run by the dashboard grader. On the trader dashboard it reported 2 inline-style findings and a score of 100. |

**The bridge incident (2026-11-30).** The Desktop Bridge plugin scans WebSocket ports 9223–9232 and attaches
to the figma-console server it finds there (see the header of `scripts/figma-atoms/mcp-shim.mjs`). Servers that
another project's sessions had started held those ports, so the plugin was talking to the wrong servers and the
repo shim could not reach the file. The fix: the server the shim spawns now binds `127.0.0.1`, through the
FIGMA_WS_HOST setting the shim passes to it in its environment. Separately, one generation (Stepper) stopped
when the plugin itself disconnected. Nothing can reconnect it from the agent side; a person has to reopen the
plugin in Figma.

**Where the native Figma MCP differed.** In the same session, the official MCP's `search_design_system`
searched every library on the account: 5 of the first 20 "Button" results were Altitude's. It also sees only
the **published** library, which was last published on Oct 9. None of the sets and property fixes from these
two days are visible to it until the owner publishes. That matters for the native-vs-Console comparison
(backlog 12).

## 4. Decisions made, and why

Seventeen judgment calls, resolved by the rule in §2. The full table with per-side actions is kept with the
sweep's working notes.

| # | Component | Decision | Figma side, as of 2026-11-30 |
|---|---|---|---|
| 1 | Breadcrumbs item label | Figma follows code (body-lg). Purely aesthetic, and Southleft ships it. | Applied in place on `3538:36342`; the item measures 36 tall, as in the browser. |
| 2 | Progress label | The component owns its readout: body-sm (16→14 px). Code changed. | Not checked. |
| 3, 4 | Checkbox / Radio error + checked | The error border must stay perceivable when checked (WCAG 1.4.1, 3.3.1). Code fixed. | Applied in place: `State=Error, Checked=On` rows added to Checkbox and Radio; all 84 instances kept. |
| 5, 6 | Card regions | Figma `Text` → `Header`, plus `Header` and `Footer` booleans. Code regions render only when slotted. | Applied in place, then **lost** when Card was regenerated: the generator does not emit the booleans (backlog 22). |
| 7, 10 | Single-literal enums | Widened to named defaults (`'default' \| 'bare'`, `'inline'`, `'menu'`). Additive. | Code only. |
| 8 | Input stepper hover | Hover border matches every other text control (border-neutral-bold). Code changed. | Applied in place. |
| 9 | Popover position | The union parser dropped the enum when it started with `\|`. Parser fixed. | Popover regenerated with the Position axis (backlog 23). |
| 11 | Select `isActive` | Documented truthfully and deprecated (non-breaking). | Code only. |
| 12 | Tab | Figma axis `Active` → `Selected`, matching `aria-selected`. | Applied in place; 6 instances kept. |
| 13 | Input | Figma `Value` → `Placeholder`; the placeholder is un-omitted. | Applied in place with the same property id, so every instance kept its value. |
| 14 | Input disabled edge | Control edges use border tokens: border-neutral-strong dimmed by opacity. Code changed. | Applied in place. |
| 15 | Menu item header | Figma follows the measured code default. | Applied in place on the 4 header variants. |
| 16 | Range | Add a `Tooltip` axis drawn from measured facts. | Applied in place; the bubble is 31×32 against the browser's 31.03×32. |
| 17 | Button icon-only | `Icon Only` variant axis paired with `hideText`. | Applied in place on `3538:36730`: no node ids changed, and every existing instance resolves to `Icon Only = No`. |

Decisions the owner deferred to best practice:

- **Re-add Skeleton.** Loading states are core to dashboards. Done.
- **Code Connect labels.** Web Components is the primary label on the Pro plan's single active label; React where the plan allows.
- **Figma-only variables.** Delete them after rebinding any use, because code is the source of truth and orphan
  tokens mislead an AI. Nothing bound them; deleted.
- **Parity comparisons.** Compare bindings in both modes.

Calls made on 2026-11-30 under the same rule:

- **Regenerate or repair.** A set is regenerated only when nothing instances it, checked with
  `getInstancesAsync` on every variant first. Otherwise it is repaired in place. Every regeneration below had
  0 instances. Select's only instances were on its own page.
- **Hidden text styles.** The 20 italic/underline text styles are hidden from publishing because the sync plan
  includes them; code never emits those variables.
- **Stat.** No `Description` axis, which would double the set to 48 variants. The footnote shows in every
  variant, and a designer hides it per instance.
- **Page placement.** Pages follow the story title. Time Selector List moved to Atoms; Command Palette stays
  under Molecules.

Owner priority: core components first. The Logo tagline repair and the Wordmark rename were dropped.
Header, Footer, Testimonial and Logo are low priority.

## 5. Figma sets generated or changed

Every generated set uses real nested instances (never rebuilt frames). Its fills, strokes, padding and gaps
are bound to variables, and its type is linked to text styles. "Verifier" is an independent agent that never
saw the generator's reasoning and compared the set with browser screenshots. Node ids are the live ids in
`.altitude/figma-sync/parity-manifest.json`, which binds all 59 sets.

**Generated from code** (19 new sets, plus Card, Popover and Select regenerated; each had 0 instances first):

| Set | Node | Result | Verifier, then follow-up | Known gaps |
|---|---|---|---|---|
| Accordion | [4159:30150](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4159-30150) | Expand All axis; 2 variants match the browser exactly (400×173, 400×341). | Minor issues. | Panels are fixed at three; no slot convention lets a designer add or remove one. |
| Accordion Panel | [4156:18746](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4156-18746) | State × Expanded × Position, 12 variants. | Fail (the body slot had no property); fixed in place with a `Body` text property, and `Text` renamed `Header`. | Lint: 4 critical findings. |
| Alert | [4166:23968](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4166-23968) | Regenerated twice. Variant × Action × Dismissible × Heading, 32 variants; all 32 sizes match the browser within 1 px. | Minor issues (2026-11-30 morning); the action slot was added that evening. | Measured from a dist older than the current `alert.scss`, so narrow-width wrapping is not drawn. Lint: 28 critical findings (colour-only and non-text contrast). |
| Avatar | [4153:17029](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4153-17029) | Regenerated; the status dot is an absolute overlay anchored bottom-right. | Minor issues; fidelity passes in 16/16 renders. | |
| Calendar | [4161:16768](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4161-16768) | State × Selected, 8 variants. | Fail (hover hid the selected day); regenerated after a measurement fix (selector specificity) and a focus-ring rule. | Largest contract gap in the library (27): the per-day states want a Calendar Day sub-component. |
| Card | [4166:14448](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4166-14448) | Regenerated: Variant × Layout, with the three action slots drawn. | Partial: the default layouts match the browser. | `Layout=Inline` does not match. The `Show Header`/`Show Footer` toggles were lost, and the image slot is not drawn (backlog 22). |
| Command Palette | [4162:18423](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4162-18423) | Content Populated/Empty. | Minor issues. | Footer key caps are about 20 px tall against 16, and the hint text touches them. |
| Date Picker | [4162:18779](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4162-18779) | Label × State, 6 variants. | Fail (empty property surface); regenerated with recorded omits and exposed nested Input and Field Note text. | Accessibility score 69. |
| Date Time Picker | [4162:19105](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4162-19105) | Same treatment as Date Picker; sizes match the browser exactly. | Fail, then fixed the same way. | Accessibility score 69. |
| Dropdown Panel | [4122:11853](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4122-11853) | Generated 2026-11-29. | — | Accessibility score 60, the lowest of the 25 audited. |
| List | [4139:14873](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4139-14873) | Generated 2026-11-29. | Minor issues. | `behavior="overflow"` is not drawn (backlog 24). |
| Logo | [4121:11462](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4121-11462) | Generated 2026-11-29. | — | Low priority by owner direction. |
| Popover | [4166:15426](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4166-15426) | Regenerated: Position × Dismissible × Variant, 16 variants. | Partial. | The Menu variant shows the menu master's 4 rows instead of the 3 measured. The Position default is Bottom-center, not the code's bottom-left. The four positions draw identically, and the footer slot is not drawn (backlog 23). |
| Search | [4141:15424](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4141-15424) | Generated 2026-11-29; its three inherited defects went away when Input was repaired. | Minor issues; the per-variant pixel difference roughly halved. | `buttonText` (the Search button) is not drawn (backlog 24). |
| Select | [4166:3646](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4166-3646) | Regenerated with Search's Label × State curation. | Passes; check-parity 6/6; stamped. | `Readonly` is omitted because it draws the same as Default. |
| Skeleton | [4156:18295](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4156-18295) | Shape axis, 3 variants; the gradient is drawn at its first keyframe. | Minor issues. | |
| Spinner | [4119:11315](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4119-11315) | Generated 2026-11-29. | — | `figma_check_library_parity` does not pair it with `ALSpinner` (backlog 32). |
| Stat | [4166:24369](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4166-24369) | Regenerated twice. Icon × Polarity × Size × Trend, 24 variants, now with the description footnote; every size equals the browser box exactly. | Minor issues; fidelity passes in 48/48 renders. | |
| Stepper | [4161:17159](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4161-17159) | Variant axis; 3 real Stepper Item instances per variant. | Fail (label tracking); fixed through Stepper Item. Check-parity passes; stamped. | |
| Stepper Item | [4161:12962](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4161-12962) | 24 variants. | Fail (the horizontal counter sat at the left edge); regenerated with a measured relative-inset rule, then letter-spacing repaired in place. | Letter spacing set to 1% by hand, which detaches the text style (backlog 20). |
| Time Selector List | [4158:29984](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4158-29984) | State × Direction × Selected, 12 variants. | Minor issues. | The Hover and Disabled rows paint every slot, which is not realistic; the omits are not curated (contract gap 13). |
| Toast | [4166:20101](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4166-20101) | Regenerated twice. Variant × Content × Dismissible, 40 variants; the close button is an absolute overlay. | Partial: title, description, actions and dismiss match the browser. | The progress bar overhangs and shows a 60% fill. Separately, the Progress set's bar is 4 px tall against 6 in code (backlog 23). Lint: 6 critical findings. |

**Repaired in place** (ids and instances kept):

| Set | Node | Change |
|---|---|---|
| Button | [3538:36730](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3538-36730) | `Icon Only` axis (#17). |
| Input | [3544:48650](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3544-48650) | Before-slot inset, 2 px error ring, disabled edge on `border/neutral-strong`, `Value` → `Placeholder`, focus halo. On 2026-11-30 evening: a `Label Position=Inset` column, a separate error note, and default copy that matches the browser. Check-parity 10/10; stamped. The Inset label and placeholder sit 2–3 px low. |
| Combobox | [3694:11119](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3694-11119) | Caret drawn, browser copy, separate error note, doc grid restamped. Check-parity 6/6; stamped. The set's own `Text` property is not wired to any layer. |
| Checkbox | [3539:42167](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3539-42167) | Error + checked rows (#3). |
| Radio | [3543:47540](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3543-47540) | Error + checked rows (#4). |
| Input Stepper | [3558:61366](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3558-61366) | Hover edge (#8). |
| Tab | [3543:47793](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3543-47793) | `Active` → `Selected` (#12). |
| Menu Item | [3543:47347](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3543-47347) | Header text style and padding (#15); lost Text references re-linked. |
| Breadcrumbs Item | [3538:36342](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3538-36342) | body-lg labels (#1); the parent Breadcrumbs track widened to fit. |
| Range | [3558:61875](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3558-61875) | `Tooltip` axis (#16). |

Superseded sets, deleted after confirming 0 instances: Alert `4134:14005` and `4153:17588`, Toast `4136:14623`
and `4153:16065`, Stat `4137:14701` and `4153:16663`, Avatar `4122:11712`, Card `3702:12161`, Popover
`3702:12374`, Stepper Item `4156:19849`, Calendar `4156:25317`, Date Picker `4162:17766`, Date Time Picker
`4162:18070`.

### Generic generator rules learned from verification

Each was found by a screenshot comparison or a verifier and fixed as a generic rule, never per component,
mostly in `scripts/figma-atoms/measure-lib.js`, `scripts/contracts/emit-contracts.mjs`,
`scripts/contracts/figma/derive-ops.mjs`, `scripts/contracts/figma/build-set-code.mjs` and
`scripts/contracts/generate-figma.mjs`. Before a change landed, an offline mock ran
the plugin output for all 127 contracts and checked that the result changed only where the rule intends (0
errors).

**2026-11-29.**

1. **Margins.** Measured CSS margins now reach auto layout: uniform sibling margins become the parent's gap, and
   the rest become token-bound padding.
2. **Icon-only buttons.** A nested `al-button` with `hideText` resolves to `Icon Only = Yes`.
3. **SPACE_BETWEEN.** A frame with no free space keeps its bound gap.
4. **Line heights.** A measured line height that a linked text style contradicts by more than 3 px is restored.
5. **Deep interior fill.** Conformed interior fill descends level by level.

**2026-11-30, measurement.**

6. **Absolute overlays.** The host's position and insets are measured and carried to the builder as absolute
   overlays. This fixed Toast's close button and Avatar's dot.
7. **Deprecations and omit reasons.** The CEM `deprecated` flag reaches the contract. An omit carries an
   `omitReason` or `figmaOmitReason`.
8. **Selector specificity.** A selector list is ranked by its most specific matching selector, not their sum.
   The sum had let `outline: none` beat the focus ring.
9. **Measured text facts.** `text-align`, text case, block centring, literal radii and an empty input's
   placeholder (with its `::placeholder` colour) are measured.
10. **Relative inset.** `layout.relInsetStart` records a `position: relative` offset, and the builder turns it
    into leading padding.
11. **Order and overflow.** `layout.order` reorders children. The measured `overflow` decides clipping, except
    that an `<svg>` host is never clipped.

**2026-11-30, builder.**

12. **Transparent borders.** A transparent border keeps its 1 px.
13. **One-line text.** Text measured on one line never wraps in Figma.
14. **Per-case state overrides.** Each case carries its own state overrides.
15. **Focus ring.** A measured outline becomes a bound "Focus Ring" child.
16. **Chunked builds.** Large sets are built in chunks inside the bridge's 30-second call limit.
17. **Loose-variant cleanup.** Every variant is marked while it is loose. A failed or interrupted run removes
    all its marked variants behind the file guard (`scripts/__tests__/loose-variant-cleanup.test.mjs`).
18. **Replaced-element text.** The text of a replaced element (an `<input>`) fills its frame on one line.
19. **Nested text pairing.** Nested TEXT properties pair with measured text by element class, not position.
20. **`$expose`.** A curation key that exposes nested instances' text on the parent.
21. **Icon sizes.** Curated icons are sized to their measured box.
22. **WRAP rows.** A FILL item in a WRAP row keeps its measured minimum width.
23. **Enum axes.** Enum-axis values reach curation conditions and glyph maps.

**2026-11-30, properties and defaults.**

24. **Text properties per slot.** One TEXT property per slot. The default slot is `Body`; a named slot takes its
    own name.
25. **Variant defaults.** A variant default is the code default, or `Default`, never the alphabetical first.
26. **Coverage.** `hide<Axis>` counts as represented when the axis has a Hidden option. Every prop or slot a set
    does not draw is a named degradation, never silent.

Guards:

- A live `generate-figma.mjs` run refuses to start without an explicit `--component` and `--page`.
- Every generated set ships a verification PNG.

## 6. Numbers after

Before is the morning of 2026-11-29. After is the final measurement on 2026-11-30. The final pass worked through
the repo shim, after a positive file check, and wrote nothing to the canvas.

| Measure | Before | After | How measured |
|---|---|---|---|
| Component sets in the file | 40 | 59, plus the standalone Icon; the 6 doc helpers are private | `figma_audit_design_system_report`, `scripts/contracts/extract-canvas.mjs` |
| Library parity: paired / in sync / drifted | 41 / 34 / 7 | 59 / 47 / 12 | `figma_check_library_parity` |
| Library parity: code-only | 22 visual | 13 visual: the 9 new chart, delta, meter and side-nav elements, Header, Footer, Testimonial, and Spinner (a pairing miss). The raw count is 54, which also includes 39 icons and 4 non-visual elements. | `figma_check_library_parity` |
| Contract diff | 148 over 32 components (41 dumps) | 266 over 48 components (59 dumps, 886 compared facts); 11 components have none. 289 intentional omissions are accepted and excluded. Not like-for-like. | `scripts/contracts/diff-contracts.mjs --all` |
| Contract diff by kind | — | token bindings 134 (86 missing on canvas, 48 in code); props 84 (76 / 8); variant axes 29; slots 10; states 7; variant values 2 | same |
| Parity engine | 3 in sync of 64 | 4 in sync (combobox, input, select, stepper); 28 code drift, 21 conflict, 12 missing in Figma, 6 Figma drift, 42 excluded | `computeParity` after `pnpm run parity:refresh` |
| DS health | 93; metadata 79; category organisation 2 | 95; metadata 83; category organisation 0 | `figma_audit_design_system_report` |
| Set metadata: description / docs link / annotations | not measured | 59/59, 59/59, 59/59 | read back with `figma_execute` |
| Variables with correct `codeSyntax` / description | 0 / partial | 452/452 / 452/452 (450 carry `codeSyntax`; 2 have none on purpose because code never emits them); 0 value drift | sync read-back, `pnpm run parity:tokens-drift` |
| Code Connect | 0 of 80 files matched | 59 of 60 sets mapped under both labels, 0 errors, 52 "unpublished" warnings; 118/118 docs parse | `figma_audit_code_connect`, `pnpm run code-connect:parse` |
| FigmaLint | 25 real defects | 54 critical on 4 of 25 audited sets (Alert 28, List Item 16, Toast 6, Accordion Panel 4), plus 681 warnings, mostly default layer names (428) and nodes without a text style (218); different scope, not like-for-like | `figma_lint_design` per set |
| Component accessibility (25 sets) | not tabulated | mean 88.7; 15 of 25 at 90 or above; lowest Dropdown Panel 60 | `figma_audit_component_accessibility` |
| Readiness scoreboard | 48.2 / 100 | 69.2 / 100 (20 PASS, 18 OPEN, 6 NOT MEASURED; 88% of the weight measured) | `scripts/ai-readiness/build-parity-scoreboard.mjs` |
| Components with the `Component: al-x` stub | 63 | 0 | `git grep` |
| Guidance files | 11 | 76 | `apps/docs/src/content/guidance/` |
| Library unit tests | — | 1,067 pass in 81 files (78 web-component, 3 React) | `pnpm exec vitest run` |
| Script tests | — | 31/31 | `pnpm run test:scripts` |
| Gates (fast + build tiers) | — | 67 pass, 4 fail, 1 warn, 6 skipped | `node scripts/run-gates.mjs` |
| Docs site | — | 182 pages built | `pnpm --filter al-app-docs build` |
| Context budget | over its pins | always-loaded 2,692/2,694 words; figma-generate 14,513/14,516 | `pnpm run check:context-budget` |
| Pinned Figma ids | — | 59/59 live | `pnpm run parity:pins` |
| Contracts | — | 102 match, 0 drifted; 102/102 valid | `node scripts/contracts/emit-contracts.mjs --check-drift`, `--check` |

The gate detail:

- **All 4 gate failures come from the owner's untracked `components/announcement/`** (bundle-completeness,
  css-layers, lint:styles, check:jsdoc). Stylelint with that folder excluded exits 0.
- **The warning** is check:brand-conformance: the base `al-card` gained `--al-card-box-shadow` on this branch,
  and the Southleft card does not expose it.
- **The 6 skips** have unmet prerequisites: fixtures not built, a dirty tree, no capture PNGs, open-pencil not
  installed.
- **`gate:docs-panels`** passed after the docs rebuild in the build step. It failed again on `al-stepper` only
  after the final measurement stamped Stepper, because `dist/docs` predates the stamp (backlog 19).
- **The fixture accessibility report** covers 650 stories across 76 components (the run measured 658; the 8
  stories of the owner's untracked `al-announcement` were removed from the committed report), with 2 structural
  and 15 contrast rules failing, the same counts as before this branch.
- **The docs accessibility report** had not been refreshed since 2026-08-23. Refreshing it surfaced an
  `aria-hidden-focus` on the Southleft hero story, which is already on `main`.

## 7. Remaining work, in order

Items 1–18 are the list as it stood on 2026-11-29, with what 2026-11-30 finished struck through. Items 19 onward
are new. Open work, in the order to do it: 19, 20, 21, 22–24, 7, 25–29, 9, 30–34, then the owner actions 11
and 12 and the small items in 17.

1. ~~**Apply the variable sync.**~~ Done 2026-11-30 (§2).
2. ~~**Apply set metadata to every set.**~~ Done 2026-11-30 on all 59 sets; the doc helpers are private. Dev
   resources are missing on 5 sets (backlog 25), and the archived Combobox is left for the owner (backlog 30).
3. ~~**Finalize the nine new sets.**~~ Done, and the same for the ten core sets: all 59 are bound in the
   parity manifest and contracts, pages are sorted, and the projection and Code Connect are rebuilt.
4. ~~**Toast, absolute positioning.**~~ Done (generator rule 6). It also fixed Avatar's dot.
5. ~~**Stat coverage.**~~ Done: size `lg`, inverted polarity, the icon slot and the footnote are drawn, and
   `invertPolarity` is omitted with a reason.
6. ~~**Repair the Input set in place.**~~ Done twice; check-parity 10/10.
7. **Generator-wide.**
   - ~~Emit a named miss for every prop or slot a set does not represent.~~ Done (generator rule 26).
   - Still open: name TEXT layers from their BEM class instead of `Label`.
   - Still open: move the offline mock runner the regression protocol uses into `scripts/contracts/figma/`. It
     was rebuilt in a scratch directory after the first copy was lost.
8. ~~**The other Figma-side triage repairs.**~~ Done in place (§4), except that Card's toggles were lost on
   regeneration (backlog 22).
9. **Missing core sets.** ~~Accordion (+ panel), Date Picker, Date Time Picker, Calendar, Time Selector List,
   Stepper (+ item), Skeleton, Command Palette.~~ Done. Still open: the chart family, Delta, Meter and Side Nav.
10. ~~**Alert.**~~ The heading case is drawn, and the root is the measured 600 px with a filling body. What
    remains (a fresh measurement for narrow widths) is folded into backlog 23.
11. **Code Connect publish.** After the owner publishes the library: `figma_publish_code_connect`, Web
    Components as the primary label. The Icon set (`3598:836`) has no mapping yet.
12. **Publish the Figma library** (owner action). Until then, the native Figma MCP sees the Oct 9 library.
    The native-vs-Console MCP comparison should run after the publish, or it will measure the stale library
    rather than the MCP.
13. ~~**Context budget.**~~ Done: `CLAUDE.md` 2,348 → 1,910 words and `AGENTS.md` 8,120 → 6,684. Every
    moved fact went to a guide they already point to.
14. ~~**Docs panels and llms rules.**~~ Done: the notes are reworded, `apps/docs/src/lib/parity.mjs` scrubs
    tool names, and `apps/docs/src/lib/artifacts.mjs` has the chart rule.
15. ~~**Dashboard patterns.**~~ Graded, fixed and regraded; both pass. The pager select was fixed in
    `al-pagination`. The side-nav sticky row is mitigated in the pattern only; the remaining follow-ups are
    backlog 31.
16. ~~**A pre-commit correctness review.**~~ Done (§2).
17. **Smaller follow-ups.**
    - VRT baselines captured on the CI runner.
    - The density gap scale.
    - Toggle-button nested popover a11y.
    - Southleft card defaults, and `--al-card-box-shadow` on the Southleft card (the brand-conformance warning).
    - Tier-3 aliases (focus ring, body background) inside a nested `data-al-mode`.
    - The `--al-tab-width` fallback in `libs/al-web-components/components/tab/tab.scss` is a quoted string,
      which is invalid CSS; unquote `fit-content`.
18. ~~**Re-measure.**~~ Done (§6); Combobox and Stepper stamped with `pnpm run parity:synced` on passing
    receipts.
19. **Rebuild the docs and re-run the panel gate.** Run `pnpm --filter al-app-docs build` (Node 22), then
    `pnpm run gate:docs-panels`. The only failure is `al-stepper`, because the built page predates its stamp.
20. **Letter spacing in Figma.** Binding a FLOAT variable to `letterSpacing` always forces PIXELS, so
    `typography/letter-spacing/1` (1% in code) renders as 1 px. About 20 text styles bind it, and every semibold
    label tracks too wide (Alert, Accordion, Stepper, Stat). This is fixed once in the text styles or the
    variable sync, never per set. Stepper Item's hand fix detached its text style and should be undone after.
21. **The 9 zero-diff components that fail check-parity.**
    - Accordion, Badge, Heading and Radio Group fail as "missing" variants because the generated ops name
      their axes differently from the live sets. Regenerate the ops with
      `node scripts/contracts/generate-figma.mjs --ops-only` and re-check.
    - Card, Field Note, Menu, Popover and Tabs are more than 4 px off; Tabs is 439×176 against the browser's
      300×79.
22. **Card.** Make `Layout=Inline` faithful: text inside a FILL item in a WRAP row has to wrap to its frame.
    Re-add `Show Header`/`Show Footer` with the `altitude-figma-repair` skill, or teach the generator to emit
    them. Draw the image slot.
23. **Toast, Popover, Alert.**
    - Toast: run the interior-fill pass for every nested instance with a measured box, then repair or
      regenerate. Correct the Progress set's bar height (4 px against 6).
    - Popover: let the generator override text inside nested-instance children, so the menu draws the 3
      measured rows. Set the Position default to the code's bottom-left.
    - Alert: re-measure from a fresh dist and repair in place. Map Info to the measured default case, so all
      32 boxes join (24 do today).
24. **Remaining regenerations.**
    - Search: draw `buttonText`.
    - Link: add the size axis, after fixing the generator defect that emits two axes both named `State`.
    - List: draw `behavior="overflow"`.
    - Before regenerating any set, curate the axes the live set has and the generator does not emit yet (for
      example Input's Show Label and Show Helper, Button's Icon Only and Shape, Range's Tooltip). Otherwise
      regeneration loses them.
25. **Dev resources on 5 sets.** With the Figma window focused, re-run the metadata apply for Card, Popover,
    Toast, Alert and Stat.
26. **Lint criticals.** Alert 28 (colour-only and non-text contrast), List Item 16, Toast 6, Accordion Panel 4.
27. **Audit the other 34 sets** with `figma_audit_component_accessibility` and `figma_lint_design`.
    Accessibility and lint cover only the 25 sets generated or repaired on 2026-11-29/30.
28. **The largest contract gaps.**
    - al-calendar (27): a Calendar Day sub-component for the per-day states.
    - al-time-selector-list (13): a Time Slot sub-component, plus curated omits.
    - al-range (11).
29. **Small set fixes.**
    - Input: the Inset label and placeholder sit 2–3 px low.
    - Combobox: the set's own `Text` property is not wired to any layer.
    - Command Palette: the footer key caps.
    - Date pickers: their accessibility scores (69).
    - Dropdown Panel: its accessibility score (60).
30. **Owner calls.**
    - Category organisation scores 0 because no set name uses `/` grouping; renaming sets affects consumers.
    - Delete "Archive / Combobox/Default" (`3558:63006`, 0 instances).
    - Decide on the two pairs of "Colors (Tier 2/3)" frames on the Colors page.
    - The `package.json` names and changesets still publish as `@southleft/*`, while npm carries
      `altitude-web-components` and `altitude-react`. The MCP's React wrapper names and stylesheet fallback
      still use the `@southleft` names.
    - Publish the two zeroheight Patterns drafts.
31. **Pattern follow-ups.**
    - The two patterns disagree on the app shell between 768 and 1023 px. Inventory shows a 64 px menu-button
      column; trader switches to one column below 1024. Pick one behaviour.
    - Side-nav sticky row (needs a library fix in `al-side-nav`).
    - Pager label wrap, input-stepper widths in the drawer, table responsiveness at 350.
    - The trader order ticket's two inline style attributes.
32. **Spinner pairing.** `figma_check_library_parity` lists Spinner as both Figma-only and code-only; it does
    not pair the set with `ALSpinner`.
33. **Southleft follow-ups.**
    - The light meter fill (2.61:1) and progress (2.08:1) are below the 3:1 non-text minimum.
    - The Southleft docs-stage icons are blank, because `libs/sl-web-components/vite.config.mjs` inlines the
      icon registry; the fix needs a library build.
34. **Live-check the loose-variant cleanup.** The new cleanup is tested only against a fake shim. Confirm on
    live Figma that plugin data behaves on page-level components as the mock assumes. Variants orphaned by
    failed runs before the fix carry no mark and have to be found by hand.

## 8. How to see it

- **Docs site:**
  - `pnpm --filter al-app-docs build` (Node 22), then serve `dist/docs`.
  - New routes: `/docs/get-started/`, `/docs/patterns/` (the two dashboards), and component pages for the nine
    new elements.
  - Guidance appears on every component page.
  - The pull request's Cloudflare Pages preview shows the same. The live site returns 404 for
    `/docs/patterns/` until this branch deploys.
- **The canvas** (for large compositions such as dashboards):
  - `pnpm canvas` serves the story fixture's dev server on port 6018. It renders every story and pattern alone
    and full-bleed, at whatever viewport the browser has, with live reload. Add `&mode=light` to the URL for
    light mode.
  - `.altitude/CANVAS.md` has the URLs for both dashboards and a prompt that builds a new composition as one
    file in `libs/al-web-components/patterns/scratch/`. That folder is gitignored, so demos never ship; moving
    a file up into `libs/al-web-components/patterns/` publishes it on the docs site's Patterns pages.
  - A rehearsal on 2026-11-30 built the same brief twice, once starting from the code and once from the
    zeroheight docs. Both artifacts rendered correctly on a freshly started canvas. A canvas process started
    before the scratch folder was wired in did not serve the new story, so restart the canvas once if it
    predates that change.
- **Figma:** the links in §5.
- **zeroheight:** styleguide 146113. The Patterns category holds the two dashboard pages as unpublished drafts
  ("Product Inventory Dashboard" and "Stock Trader Dashboard"), waiting for the owner.
- **Scoreboard:** PARITY-SCOREBOARD.md in `.altitude/ai-readiness/`, written by
  `scripts/ai-readiness/build-parity-scoreboard.mjs` (untracked until the orchestrator commits it).
- **Storybook** was retired on 2026-08-25. The docs site replaced it as the reading surface, and the story
  fixture (`pnpm run build:story-fixture`) as the isolated render surface.

## 9. How to verify

```bash
pnpm run build && pnpm --filter al-app-docs build
pnpm exec vitest run
node scripts/run-gates.mjs --tier build
pnpm run test:scripts
node scripts/contracts/emit-contracts.mjs --check-drift
node scripts/contracts/figma/check-parse.mjs
pnpm run evals:traps:check && pnpm run parity:projection:check
pnpm run parity:pins && pnpm run gate:docs-panels
node scripts/check-context-budget.mjs --report
node scripts/check-doc-anchors.mjs
```

`pnpm run build` regenerates `libs/al-web-components/custom-elements.json` and, while the owner's untracked
`components/announcement/` exists, sweeps it in. Remove that one module from the CEM afterwards, or every
derived artifact will name a component that is not part of this branch.
