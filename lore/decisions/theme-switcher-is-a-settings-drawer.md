---
title: Theme switcher is a settings drawer
status: draft
summary: al-theme-switcher is a gear button opening a drawer of selects for the colour scheme and every axis, as the docs settings panel; the fixed menu and stylesheet swap are gone.
supersedes: []
depends_on: [decision/scheme-and-theme-attributes, decision/axes-are-data-attributes]
related: [component/example-and-site-apps]
code: [libs/al-web-components/components/theme-switcher/, libs/al-react/src/components/ThemeSwitcher/, apps/docs/src/content/guidance/theme-switcher.yaml]
verified: 2026-12-10T14:27
---

# Theme switcher is a settings drawer

## Context
`<al-theme-switcher>` was a popover menu of three fixed entries ("Theme: Dark", "Theme: Light", "Brand: Southleft"). It wrote a `brand` attribute nothing read, matched only the plain `al-theme` tag (so React and MFE hosts fell through), and without a host swapped a v2 token stylesheet into `<head>`. None of the axes were reachable from it.

## Decision
**Chose** (Kelsey, 2026-12-10, "like the docs site"): a gear `al-button` opens an `al-drawer` of `al-select`s, one per axis (colour scheme, density, text size, contrast, motion, shape), with "Reset to defaults" in the footer, the same shape as the docs' `SettingsPanel.astro`.

- Target: the nearest `<al-theme>` (any registration, across shadow roots), else `<html>`. Each choice sets the host property AND the `data-al-*` attribute directly, so it shows before the host upgrades and clears a mirror the page serialized.
- `"default"` removes the axis (inherit). Reset restores what the target carried when the switcher connected.
- `storageKey` opt-in persistence; nothing is stored by default.
- The option list is hard-coded; the unit test globs `tier-02-semantic/*/*.*.json` so a new mode file without an option fails. `appearance` (a recipe axis with no `<al-theme>` prop) is not offered.
- Kept for v2 callers: `setTheme`/`setStyles` (set the scheme), `scopedOnly` (no-op), the `onThemeSwitcherChange` name and `currentTheme`.

## Alternatives rejected
- Keep the popover menu and add entries: one menu cannot hold six independent choices.
- Keep the stylesheet swap for host-less pages: it injected v2 token sheets that fight the project bundle; setting `data-al-*` on `<html>` is what the bundle selects on.
- A design-system select: a system is the stylesheet the page loads, so that picker stays in the page (the docs drawer has one; it navigates).

## Consequences
The docs `SettingsPanel.astro` and this component are now two implementations of one drawer; the docs one also navigates between systems and uses its own storage keys. Folding the docs onto the component is open.
