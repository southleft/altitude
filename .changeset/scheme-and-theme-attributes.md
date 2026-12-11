---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

The colour-scheme and theme attributes now match the token tree: `data-al-color-scheme`
(was `data-al-mode`, the `color-scheme/` collection) and `data-al-theme` (was
`data-al-project`, the `theme/` files). `<al-theme>` has a `color-scheme` attribute
(`colorScheme` in React); `mode` is deprecated. Nothing breaks: every project
stylesheet emits each rule under both names at the same specificity, `<al-theme>` writes
both `data-al-color-scheme` and `data-al-mode`, `mode` still applies when `color-scheme`
is unset, and the usage validator warns on the old names. The v2 names are removed in v4.
See MIGRATION.md § 13.

`al-theme-switcher` (React: `ALThemeSwitcher`) is now a display-settings drawer: a gear
button opens selects for the colour scheme, density, text size, contrast, motion and
shape, with "Reset to defaults". It sets the nearest `<al-theme>`, plain or versioned
tag, or `data-al-*` on `<html>` when there is none. New: `label`, `resetText`,
`storageKey` (persists choices in `localStorage`), `setAxis()`, `reset()`, `open()`,
`close()`; `onThemeSwitcherChange` now reports `axis`, `value`, `settings` and `scoped`.
The fixed "Theme: Dark / Theme: Light / Brand: Southleft" menu and the deprecated
document-level stylesheet swap are gone; `setTheme()` and `setStyles()` still set the
colour scheme, and `scopedOnly` remains as a no-op until v4.

The usage validator now accepts a React wrapper's property names as props
(`<ALTheme colorScheme textSize>`), which `@lit/react` sets as properties.
