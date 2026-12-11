---
title: The Tokens page lists tokens by collection, one column per mode
status: draft
summary: The docs Tokens page (was Foundations) shows each collection's modes as columns (Light | Dark, Compact | Default | Comfortable…), drawn live under each mode's data-al-* attribute, as Figma does.
code: [apps/docs/src/components/pages/TokensPage.astro, apps/docs/src/components/TokenTable.astro, apps/docs/src/lib/token-table.ts]
related: [component/example-and-site-apps, decision/axes-are-data-attributes, decision/theme-axes-follow-mortar, feature/token-architecture-v3]
verified: 2026-12-10T14:28
---

**Chose** (owner, 2026-12-08): the Foundations (now Tokens) tables are organised the way Figma's Variables panel organises a file. The semantic tier is grouped by collection: Color scheme, then one collection per theme axis (contrast, density, shape, motion), then the fixed families. Each table has one column per mode of its collection. Every example sits under its column's `data-al-<axis>` attribute and draws the live token, so a column shows what the stylesheet gives a page in that mode. The column of the page's current mode is marked and follows the scheme switch and the settings drawer.

**Rejected:**
- **One live column that follows the toggles.** It's the simplest to read, but you only ever see one mode, and comparing modes means flipping back and forth.
- **A live column with a "compare modes" switch.** It means two views to build and keep consistent, for little more than the columns give.
- **The earlier unlabelled pair of light and dark swatches.** They didn't say which was which and didn't react to the toggle; this decision replaces them.

**Why it works:** every axis is an attribute any element can carry (decision/axes-are-data-attributes), and every mode or axis rule sets only custom properties (measured 2026-12-08). So a swatch can carry `data-al-color-scheme="dark"` (`data-al-mode` before 2026-12-10) without repainting anything else. Its `var(--token, <built value>)` fallback covers the role tokens that a default mode leaves `initial`.

**Tier 3 follows the same rule** (rebaseline phase 5): the appearance axis is the `Tier 3 | Appearance` collection, one column per mode (Default … Surface, labelled with each file's `com.figma.modeName`), each cell drawn under `data-al-appearance="<mode>"` as `var(--al-recipe-surface-…, var(<target>, <value>))`, so the declared mode is what shows. Collections with modes come first in the tier, then the one-mode recipes (Light | Dark).

**Gotcha:** contrast is relative to the colour scheme. Its modes alias other background rungs, and its default is the scheme's own value. So its cells carry both schemes' text, and CSS shows the one the page is in.

**Amended (2026-12-09, owner):** the page is renamed Tokens (`/tokens`; `/foundations` and `/recipes` 301 there, pages-root/_redirects), and the separate Recipes page is gone: recipes are its tier 3, with each recipe's mixins, slots and wearers; the Markdown twin carries every slot. No "hypertoken" wording anywhere: tier 3 is "Recipes".
