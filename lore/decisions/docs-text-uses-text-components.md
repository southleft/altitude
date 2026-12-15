---
title: Docs text uses text components
status: draft
summary: Docs text is built from text components (al-kicker now; al-dek, al-text, al-code and a rich-text al-text-block next), each restyled through its generated --al-component-* hooks, the code twin of a Figma instance override.
supersedes: []
depends_on: [decision/docs-text-wears-type-recipes]
related: [feature/rich-text-text-block, decision/component-token-names-from-bem]
code: [libs/al-web-components/components/text-block, libs/al-web-components/components/kicker, libs/al-web-components/components/text, libs/al-web-components/components/dek, libs/al-web-components/components/code, libs/al-react/src/components/Kicker, libs/al-react/src/components/Text, libs/al-react/src/components/Dek, libs/al-react/src/components/Code, apps/docs/src/components/ThemeRuntime.astro]
verified: 2026-12-15T12:49
---

# Docs text uses text components

## Context
After the docs wore the type recipes ([[decision/docs-text-wears-type-recipes]]), the owner asked whether the docs use the heading component, and noted that in Figma a docs-specific look would be a component with instance overrides. An audit (2026-12-14) against Mortar's and Figma OSDS's text components found Altitude had Heading but no Kicker, Dek, Text or Code, while the docs hand-built ~105 kickers, ~85 ledes and body paragraphs, ~103 inline code literals and 13 Markdown bodies. Recipe slots left unset also read as "not defined" in DevTools, which made the docs' type hard to trace.

## Decision
**Chose** (owner): build the missing text components and move the docs onto them, one end to end first.
- `al-kicker` (2026-12-14): an eyebrow label, `size` sm (default) / xs, semibold by default with `isBold` for the kicker role's bold weight (added 2026-12-15: the role had only semibold, so isBold changed nothing); Mortar's and Figma's Kicker. `size`, not `variant`: the API vocabulary gate reserves `variant` (it already means emphasis, status, size and more across the library). The docs' 66 kickers use it; its colour is `emphasis` (2026-12-15, owner asked for a colour prop; `color` is a reserved name, and the accent is visual weight): `neutral` (default, weak content) or `primary` (accent). The docs' 17 accent kickers use `emphasis="primary"`; the two full-content-colour labels stay `--al-component-kicker-color` overrides. `decoration` (2026-12-15, owner) draws the marks: `brackets` is Southleft's `<label>`, `slashes` the docs' `/// label`; both render as aria-hidden spans, so the marks are never typed into the text.
- `al-text`, `al-dek`, `al-code` (2026-12-15): the docs' 45 ledes are `al-dek`, the `t-body-*` paragraphs `al-text` (`emphasis="secondary"`), and every inline literal `al-code` (both inline renderers emit it). The bare `<code>` in guidance prose had rendered in the browser's monospace (14-16px), never the code role; it is now 12px Plex Mono like the rest. `t-lead`, `t-body-*`, `.micro` and `.mono` are gone.
- Exception: the token table's ~3,500 values stay `<code class="al-u-recipe-typography-code-xs">`; a component each cost ~100ms of first render.
- `al-text-block isRich` (2026-12-15, [[feature/rich-text-text-block]]): `::slotted()` reaches direct children only, so the element adopts its own stylesheet into its root (document or enclosing shadow root) and rules under `.al-c-text-block--rich` (a class it puts on its host) style nested lists, code, pre, tables, rules, quotes, links and headings. Opt-in, so southleft.com's ~20 text blocks are unchanged. The Get started guide, Migration guide and every changeset render in it; their looks are hook overrides, with one page rule each for the h2 rule line (no part for it).
- Two generic tools came with it: `elementParts` in the hook transform (an element under the block is a part, opt-in per component) and a generated `<type-preset>-hooks($prefix)` mixin that sets a component's five type hooks to a preset's chains (.altitude/COMPONENT-TOKENS.md, .altitude/RECIPES.md).
- As each lands, its docs overrides move from recipe slots to the component's own hooks.

## Consequences
- The docs chrome registers each text component in `ThemeRuntime.astro`; pages without live demos still upgrade them.
- A new component's first CI run fails VRT; its baseline is CI's render, adopted with `node scripts/adopt-vrt-baselines.mjs <dir> --new --write`, never a local capture.

**Amended (2026-12-15, gap audit; owner chose all five):** `al-code-block` (19 docs code blocks; the two captioned figures are its `label`, the install snippets add `hasCopy`), `al-kbd` (guidance prose marks a key by wrapping its name in double square brackets: an al-kbd on the page, `<kbd>` in Markdown, plain in JSON), `al-callout` (the checks, guidance-gate and parity notes), `al-copy-button` (the playground and code blocks) and `al-description-list` + `al-description-item` (status cards, parity facts, Motion token facts; each item is its own dl, as a dl cannot hold a slot). The token table and icon tiles keep their own copy controls: ~3,500 and ~1,500 of them, where a component each costs first-render time (measured for al-code).

**Adoption pass (2026-12-15):** the Overview's numbers bar is `al-stat` (value, label, padding, gap, no tile, and the rule between cells all hook overrides; `al-stat`'s border became longhands so its width and colour are hooks). Not adopted, each for a reason: `al-table` is data-driven (columns/data) and the Utilities and Motion tables hold live specimens; `al-empty-state` is a centred zero-data placeholder, `.empty-note` an inline note; `al-card` would replace the surface recipe the owner chose for docs cards (2026-12-14) with its own weak border and raised layer; `al-divider` would add an element where the rules are borders of a composite row; `al-side-nav` is an app rail, not the docs' searchable, sectioned sidebar.

