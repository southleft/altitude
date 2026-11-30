# Figma ↔ code parity and AI-readiness sweep — 2026-11-29

Branch `parity/ai-ready-sweep` · Figma file "Altitude Design System" (`y83n4o9LOGs74oAoguFcGS`) ·
baseline commit `d3a57f43`.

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

- **Code:** every component now has a truthful description and documented members (63 stubs, now 0).
- **Code:** 65 new guidance files, 76 in total.
- **Code:** nine new elements: `al-delta`, `al-meter`, `al-side-nav` and `al-side-nav-item`, plus the chart family (`al-line-chart`, `al-sparkline`, `al-bar-chart`, `al-candlestick-chart`, `al-segmented-bar`) on one chart base.
- **Code:** data-visualisation tokens validated for colour-blind separation in both modes and both brands.
- **Code:** top-layer panels; numeric table columns; grid tracks that cannot blow out.
- **Code:** two dashboard patterns built only from `al-*` components.
- **Figma:** the file went from 40 to 49 component sets (Spinner, Logo, Avatar, Dropdown Panel, Alert, Toast, Stat, List, Search).
- **Figma:** Button gained an `Icon Only` variant axis in place, without breaking any instance.
- **Pipeline:** the contract generator learned five generic rules from what verification caught.
- **Pipeline:** Code Connect moved to CLI 2.x templates.
- **Pipeline:** the variable sync and the metadata/annotation payloads are built and tested.

**What is not done.** The run stopped when the account's weekly usage limit and extra-usage credits were
exhausted. Every agent call after that point failed. These were cut off before they ran:

- the Figma-side variable sync and the set metadata/annotation sync
- the repairs to the Toast, Stat and Input sets
- the finalize step that binds the new sets into the parity manifest
- the independent grading of the two dashboard patterns
- a pre-commit correctness review
- the final re-measurement

So this report has **before** numbers for everything, but **after** numbers only where they were measured
before the limit hit. Section 7 is the remaining work, in order, with commands.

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
| Missing sets | Figma | Generated from code through the contract pipeline (§5): measured anatomy → contract → generator → set, then an independent verifier compared the set to browser screenshots. 9 sets added. |
| Property/variant drift | Both, per decision | 17 judgment calls (§4). Code-side halves are all applied. On the Figma side, #17 (Button `Icon Only`) is applied in place; the rest are backlog item 8. |
| Generator gaps exposed by verification | Pipeline | Each fixed as a generic rule, never per component (§5). |
| Token drift | Figma follows code | The variable sync plan (`.altitude/token-sync/variable-sync-plan.json`, `scripts/figma-parity/build-variable-sync-plan.mjs`) sets `codeSyntax.WEB` on every variable, writes durable descriptions, creates the data-viz variables, and deletes the 3 Figma-only variables once nothing binds them. Built and tested (111 plan tests); **not yet applied** (backlog 1). |
| Metadata | Figma follows code | `scripts/contracts/figma/build-annotation-ops.mjs` derives the description, documentation link, dev resources and four annotations (Development, Interaction, Accessibility, Content) per set from the contracts and guidance. Built; **not yet applied** (backlog 2). |
| Code Connect | Code | `scripts/contracts/build-code-connect.mjs` ported to CLI 2.x templates: `.wc.figma.ts` (primary label, Web Components) and `.react.figma.ts`. Publishing waits for the library publish (backlog 11). |
| Code untruths | Code | Every component's JSDoc rewritten against its behaviour, and named defaults added (all additive). Deprecations instead of breaks, e.g. `al-select` `isActive` and `al-stat` `invertPolarity`. Agent docs, skills and `.altitude/*.md` corrected claim by claim. |
| Missing dashboard capability | Code | New components and fixes listed in the summary; each landed with tests and docs. |
| Superfluous items | Both | Code: session/audit references removed from token usage text. Figma: making the doc helpers private and removing the archived Combobox variant is in the metadata step (backlog 2). |

## 3. How the Figma Console MCP was used

The Console MCP talks to the open file through the Desktop Bridge plugin. That gives it the live, unpublished
canvas and the Plugin API, not just the published library. Every Figma decision here came from one of these
tools:

| Tool | What it found or did |
|---|---|
| `figma_check_library_parity` | Paired the CEM against the file's sets. That gave the headline numbers: 41 paired, 7 drifted, 22 code-only. It also named the property each drifted set disagreed on, which became the triage list. |
| `figma_audit_design_system_report` | Scored the file 93/100 and showed where the points were lost: component metadata 79, category organisation 2. That made metadata a first-class work item rather than polish. |
| `figma_lint_design` | Flagged 25 real defects and the superfluous published doc helpers. |
| `figma_audit_component_accessibility` | Per-set accessibility checks during the audit (contrast, target size, state coverage). |
| `figma_get_annotation_categories` | Read the file's own four categories (Development, Interaction, Accessibility, Content) so the annotation ops write into them instead of inventing new ones. |
| `figma_audit_code_connect`, `figma_get_code_connect_map` | Showed 0 of 80 Code Connect files matched, which led to the CLI 2.x port. |
| `figma_export_tokens` | The live variable inventory that the variable sync plan diffs against. That diff found the 3 Figma-only variables and the missing `codeSyntax`. |
| `figma_execute` | Ran the repo's contract generator and the in-place repair (Button `Icon Only`) inside the file. It also ran a positive file guard before every write: the sandbox must report `y83n4o9LOGs74oAoguFcGS` / "Altitude Design System". |
| `figma_navigate` (lock), `figma_diagnose`, `figma_get_status` | Pinned the target file. Earlier in the session the bridge auto-selected a scratch file; the lock plus the positive guard keep writes on the real library. |
| `figma_capture_screenshot` | The verification loop. Each generated set was rendered and compared with the browser's screenshot of the same component. That loop caught several failures: Alert's missing icon gap, Toast's close button, Search's inherited Input defects, and Stat's missing sizes. |
| `figma_check_design_parity` | Spec checks built by `scripts/figma-parity/build-design-parity-specs.mjs` compare bound variables, not hex values, in both colour modes. |
| `figma_audit_code_adherence` | Wired into the dashboard-pattern grader. The grading run was cut off by the usage limit. |

**Where the native Figma MCP differed.** In the same session, the official MCP's `search_design_system`
searched every library on the account: 5 of the first 20 "Button" results were Altitude's. It also sees only
the **published** library, which was last published on Oct 9. None of today's nine sets, and none of today's
property fixes, are visible to it until the owner publishes. That matters for the native-vs-Console comparison
(backlog 12).

## 4. Decisions made, and why

Seventeen judgment calls, resolved by the rule in §2. The full table with per-side actions is kept with the
sweep's working notes.

| # | Component | Decision |
|---|---|---|
| 1 | Breadcrumbs item label | Figma follows code (body-lg). Purely aesthetic, and Southleft ships it. |
| 2 | Progress label | The component owns its readout: body-sm (16→14 px). Code changed. |
| 3, 4 | Checkbox / Radio error + checked | The error border must stay perceivable when checked (WCAG 1.4.1, 3.3.1). Code fixed; Figma rows to add. |
| 5, 6 | Card regions | Figma `Text` → `Header`, plus `Header` and `Footer` booleans. Code regions render only when slotted. |
| 7, 10 | Single-literal enums | Widened to named defaults (`'default' \| 'bare'`, `'inline'`, `'menu'`). Additive. |
| 8 | Input stepper hover | Hover border matches every other text control (border-neutral-bold). Code changed. |
| 9 | Popover position | The union parser dropped the enum when it started with `\|`. Parser fixed. |
| 11 | Select `isActive` | Documented truthfully and deprecated (non-breaking). |
| 12 | Tab | Figma axis `Active` → `Selected`, matching `aria-selected`. |
| 13 | Input | Figma `Value` → `Placeholder`; the placeholder is un-omitted. |
| 14 | Input disabled edge | Control edges use border tokens: border-neutral-strong dimmed by opacity. Code changed. |
| 15 | Menu item header | Figma follows the measured code default. |
| 16 | Range | Add a `Tooltip` axis drawn from measured facts. |
| 17 | Button icon-only | `Icon Only` variant axis paired with `hideText`. **Applied in place** on set `3538:36730`: no node ids changed and every existing instance resolves to `Icon Only = No`. |

Decisions the owner deferred to best practice:

- **Re-add Skeleton.** Loading states are core to dashboards.
- **Code Connect labels.** Web Components is the primary label on the Pro plan's single active label; React where the plan allows.
- **Figma-only variables.** Delete them after rebinding any use, because code is the source of truth and orphan tokens mislead an AI.
- **Parity comparisons.** Compare bindings in both modes.

Owner priority: core components first. The Logo tagline repair and the Wordmark rename were dropped.
Header, Footer, Testimonial and Logo are low priority.

## 5. Figma sets generated or changed today

Every generated set uses real nested instances (never rebuilt frames). Its fills, strokes, padding and gaps
are bound to variables, and its type is linked to text styles. "Verifier" is an independent agent that never
saw the generator's reasoning and compared the set with browser screenshots.

| Set | Node | Generator | Verifier | Known gaps |
|---|---|---|---|---|
| Alert | [4134:14005](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4134-14005) | pass | minor issues | No heading case measured; the root hugs, but code fills its container (measure a fill case before compositions instance it). |
| Toast | [4136:14623](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4136-14623) | **fail** | **fail** | The 5 `Dismissible = No` rows match exactly. The 5 `Yes` rows put the close button in flow (72 px tall vs 44/56 measured), because code positions it absolutely and that fact is not yet measured (backlog 4). |
| Stat | [4137:14701](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4137-14701) | pass | **fail (coverage)** | The 3 built rows match the browser pixel for pixel. Missing: size `lg` (the hero figure), inverted polarity (a green down arrow), the icon and chart slots, and an omit for the deprecated `invertPolarity`. Nothing instances it yet, so extending it is free (backlog 5). |
| List | [4139:14873](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4139-14873) | pass | minor issues | `behavior="overflow"` not measured. |
| Search | [4141:15424](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4141-15424) | fail | fail | Search's own build matches the browser in all 6 cases. Three visible differences are inherited from the existing **Input** set (`3544:48650`): the before-slot inset (12/4 vs 16/44 px), the error ring (1 px vs 2 px), and the disabled stroke bound to a content token instead of `border/neutral-strong`. Repairing Input in place fixes Search, Select, Combobox and the date pickers at once (backlog 6). |
| Spinner | [4119:11315](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4119-11315) | generated earlier today | — | |
| Avatar | [4122:11712](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4122-11712) | generated earlier today | — | Badge dot is absolutely positioned in code (same gap as Toast). |
| Dropdown Panel | [4122:11853](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4122-11853) | generated earlier today | — | |
| Logo | [4121:11462](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=4121-11462) | generated earlier today | — | Low priority by owner direction. |
| Button (existing) | [3538:36730](https://www.figma.com/design/y83n4o9LOGs74oAoguFcGS/Altitude-Design-System?node-id=3538-36730) | `Icon Only` axis added in place | — | |

None of the new sets is bound in the parity manifest or the contracts yet, and none has its description or
documentation link. That was the finalize step (backlog 3).

### Generic generator rules learned from verification

Each was found by the screenshot comparison. Each was checked for blast radius with an offline mock over all
127 contracts (0 errors, and changes only where the rule intends them).

1. **Margins.** Measured CSS margins now reach auto layout: uniform sibling margins become the parent's gap,
   others become token-bound padding. This fixed Alert's missing 16 px icon gap and Stat's 12 px trend-row
   offset.
2. **Icon-only buttons.** A nested `al-button` with `hideText` resolves to `Icon Only = Yes` at its measured
   size. This fixed Alert's oversized close glyph.
3. **SPACE_BETWEEN.** A SPACE_BETWEEN frame with no free space keeps its bound gap. Figma drops `itemSpacing`
   under SPACE_BETWEEN, which had collapsed Toast's icon gap.
4. **Line heights.** A measured line height that a linked text style contradicts by more than 3 px is
   restored. Toast's 12 px line height had been overwritten to 20.
5. **Deep interior fill.** Conformed interior fill now descends level by level, so a nested Input's field
   fills its container. Search's field had been 128 px wide inside a 223 px control.

Plus a guard: a live `generate-figma.mjs` run now refuses to start without an explicit `--component` and
`--page`. That followed a stray "Contract Pilot" page created by an unscoped run, which was deleted after
confirming it had no instances.

## 6. Numbers after

The final re-measurement did not run, so the table only shows what was measured.

| Measure | Before | After | How measured |
|---|---|---|---|
| Component sets in the file | 40 | 49 | Sandbox inventory reported by each generation run |
| Button variant axes | 4 (State, Variant, Size, Shape) | 5 (`Icon Only` added) | Read-back after the in-place repair |
| Components with the `Component: al-x` stub | 63 | 0 | `git grep` |
| Guidance files | 11 | 76 | `apps/docs/src/content/guidance/` |
| Library unit tests | — | 993 / 993 pass | Integration run, before the dashboard patterns were added |
| Offline gates (fast + build tiers) | — | 58 pass, 10 fail | Integration run; failures below |
| Docs site | — | 182 pages built and indexed | `pnpm --filter al-app-docs build`, after the patterns landed |
| Trap index, variable-sync-plan test, canvas projection | stale | pass | Regenerated after the limit hit (commit `ecf81525`) |
| Library parity, contract diff, parity engine, DS health, Code Connect match, scoreboard | see §1 | **not re-measured** | Backlog 18 |

The gate failures at integration (the run reported 58 pass, 10 fail; the context-budget check also fails its own script test):

- **4 are caused only by the owner's untracked `components/announcement/`** (bundle-completeness, css-layers,
  check:jsdoc, lint:styles). They do not reproduce on a clean checkout of this branch.
- **`check:context-budget` fails.** Today's truthfulness corrections grew `CLAUDE.md` by 436 words and
  `AGENTS.md` by 1,175. These need compressing back under the pin (backlog 13).
- **`gate:docs-panels` fails.** 11 parity-manifest notes print an internal tool name on public docs panels
  (backlog 14).
- **3 were stale derived files** (the variable-sync-plan test, `parity:projection:check`, `evals:traps:check`), all regenerated and passing since (commit `ecf81525`).

## 7. Remaining work, in order

1. **Apply the variable sync.**
   `pnpm run parity:tokens-plan`, then the plan's `--dry-run` against a fresh `figma_export_tokens`
   inventory, then `--exec --write`. Read back the result. Rebind, then delete, the 3 Figma-only variables.
   Re-export, then `pnpm run parity:tokens-drift`.
2. **Apply set metadata to every set.**
   Run `node scripts/contracts/figma/build-annotation-ops.mjs`, then the generated
   `apply-annotation-ops.js`. This sets the description, documentation link, dev resources and the four
   annotations. In the same step:
   - make the doc helpers private (`_` prefix, updating `DOC_HEADER_MASTER_NAME` in `scripts/contracts/figma/doc-header-style.mjs`)
   - remove "Archive / Combobox/Default" if nothing instances it
3. **Finalize the nine new sets.**
   - Bind them in `.altitude/figma-sync/parity-manifest.json` and the contracts' `bindings.figma`.
   - Apply metadata.
   - Sort the pages within their sections (Menu Item is out of order too).
   - Then run `pnpm run parity:refresh`, `node scripts/contracts/extract-canvas.mjs --project altitude`, `pnpm run code-connect` and `pnpm run parity:projection`.
4. **Toast, absolute positioning.**
   Measure the host's position in `scripts/figma-atoms/measure-lib.js`, then carry it through
   `emit-contracts`, then give the builder absolute placement for nested instances, then curate
   `absoluteOverlays`. This also fixes Avatar's badge dot.
5. **Stat coverage.**
   - Add measurement cases for `size="lg"` and `isPolarityInverted` in `scripts/figma-atoms/plan.mjs`, then re-measure.
   - Omit the deprecated `invertPolarity`, and make `emit-contracts` carry the `deprecated` flag.
   - Regenerate. Nothing instances it yet.
6. **Repair the Input set in place** (`3544:48650`, with the `altitude-figma-repair` skill). Fix the
   before-slot inset, the 2 px error ring, and the disabled stroke on `border/neutral-strong`. Search, Select,
   Combobox and the date pickers inherit the fix.
7. **Generator-wide.**
   - Name TEXT layers from their BEM class instead of `Label`.
   - Emit a named miss for every prop or slot a set does not represent; today coverage gaps are silent in the generator's output.
8. **The other Figma-side triage repairs:** #1, #3/#4, #5/#6, #8, #12–#16 (§4).
9. **Missing core sets:**
   - Accordion (+ panel)
   - Date Picker, Date Time Picker, Calendar, Time Selector List
   - Stepper (+ item)
   - Skeleton
   - Command Palette

   After those: the chart family, Delta, Meter and Side Nav.
10. **Alert.** Measure a fill case and add the heading case before any composition instances it.
11. **Code Connect publish.** After the owner publishes the library: `figma_publish_code_connect`, Web
    Components as the primary label.
12. **Publish the Figma library** (owner action). Until then, the native Figma MCP sees the Oct 9 library.
    The native-vs-Console MCP comparison should run after the publish, or it will measure the stale library
    rather than the MCP.
13. **Context budget.** Compress `CLAUDE.md` (−436 words) and `AGENTS.md` (−1,175) back under the pin by
    moving reference material into the `.altitude/*.md` guides they point to.
14. **Docs panels and llms rules.**
    - Reword the 11 parity-manifest notes for public readers.
    - Add the chart rule that `scripts/build-root-llms.mjs` gained to `apps/docs/src/lib/artifacts.mjs`.
15. **Dashboard patterns.**
    - Independent grading (shipped validator, `figma_audit_code_adherence`, screenshots at 1440/768/350 in both modes, axe, keyboard order), then fixes.
    - Fix two visible issues: the side nav does not run the full page height, and the page-size select sits below the pagination row.
16. **A pre-commit correctness review** of the library changes, especially the new `TopLayerController`.
    It was started and stopped by the limit. Run it before merging.
17. **Smaller follow-ups.**
    - VRT baselines captured on the CI runner.
    - The density gap scale.
    - Toggle-button nested popover a11y.
    - Southleft card defaults.
    - Tier-3 aliases (focus ring, body background) inside a nested `data-al-mode`.
18. **Re-measure.**
    - Run `extract-canvas`, `diff-contracts --all`, `figma_check_library_parity`, `figma_audit_design_system_report`, and per-set `figma_audit_component_accessibility` / `figma_lint_design`.
    - Rebuild the scoreboard.
    - Stamp truthfully with `pnpm run parity:synced <tag>`, only where a check-parity receipt passes.

## 8. How to see it

- **Docs site:**
  - `pnpm --filter al-app-docs build` (Node 22), then serve `dist/docs`.
  - New routes: `/docs/get-started/`, `/docs/patterns/` (the two dashboards), and component pages for the nine new elements.
  - Guidance appears on every component page.
  - The pull request's Cloudflare Pages preview shows the same.
- **Storybook** was retired on 2026-08-25. The docs site replaced it as the reading surface, and the story
  fixture (`pnpm run build:story-fixture`) as the isolated render surface.
- **Figma:** the links in §5.

## 9. How to verify

```bash
pnpm run build && pnpm --filter al-app-docs build
pnpm exec vitest run
node scripts/run-gates.mjs --tier build
pnpm run test:scripts
node scripts/contracts/emit-contracts.mjs --check-drift
node scripts/contracts/figma/check-parse.mjs
pnpm run evals:traps:check && pnpm run parity:projection:check
node scripts/check-context-budget.mjs --report
```
