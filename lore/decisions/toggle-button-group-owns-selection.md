---
title: Toggle button group owns selection
status: draft
summary: al-toggle-button-group returns (cut 2026-08-27) with semantics only: one selection, labelled role=group, one tab stop; arrangement stays a nested al-layout.
supersedes: []
depends_on: []
related: [component/example-and-site-apps]
code: [libs/al-web-components/components/toggle-button-group/, libs/al-web-components/components/toggle-button/, libs/al-react/src/components/ToggleButtonGroup/, apps/docs/src/content/guidance/toggle-button-group.yaml]
verified: 2026-12-11T16:00
---

# Toggle button group owns selection

## Context
`al-toggle-button-group` was cut on 2026-08-27 (owner): it owned single-select state, but nothing in the system used it, and a row of toggle buttons could sit in `<al-layout gap="none">` with the page owning selection. By 2026-12-10 the docs site hand-wired that selection six times (component filters, icon categories, token tiers, motion axis, playground enums, HTML/React), each with its own script, one with no `role="group"`, one in hand-rolled flex `<div>`s, and none with keyboard roving: every button was its own tab stop.

## Decision
**Chose** (owner asked whether it was needed and accepted the recommendation, 2026-12-10): bring it back with semantics only, per AGENTS.md's group rule (a wrapper must own behaviour, ARIA or state):

- It owns the selection: `value` (read and set; setting is silent), deselection of the others, and `onToggleButtonGroupChange` only when a user selection changes the value.
- It renders a labelled `role="group"` (`label`) and makes the set one tab stop (the selected button, else the first). Arrow keys, Home and End move focus and the tab stop and do NOT select; Enter or Space selects. Moving does not select so a filter row does not refilter on every key press, and the buttons keep `aria-pressed` (a toolbar of toggles), not radios.
- No arrangement props: the buttons sit in a nested `<al-layout>`; the group finds them at any depth, plain or versioned tag. The host is `display: block` so it keeps a box for the role and can take margin.
- `al-toggle-button` gains `value` and an internal `_groupTabIndex`, and `focus()` moves focus to its inner `role="button"`.
- Excluded from Figma sets (it draws nothing of its own), like the theme switcher.
- A segmented row nests `<al-layout direction="row" gap="xs">` (owner, 2026-12-11, reviewing the first VRT baseline). Each button keeps its own radius, so `gap="none"` only butted rounded buttons together; it never drew joined segments. Real joined segments would need `al-toggle-button` to drop its inner radii inside a group.

## Alternatives rejected
- Keep hand-wiring: six divergent copies and no keyboard model.
- Radio semantics (`role="radiogroup"`, arrows select): the buttons are toggles with `aria-pressed`, and select-on-arrow would refilter on every key in the docs' filter rows.
- A `gap`/`direction` prop on the group: arrangement is `al-layout`'s job.

## Consequences
The docs' six groups use it. The playground's HTML/React switch is a group, not `al-tabs`, because it re-renders one code block rather than switching panels.
