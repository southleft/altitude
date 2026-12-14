---
'@southleft/al-web-components': patch
'@southleft/al-react': patch
---

`al-list` no longer writes a literal `8px` padding on its top-level rows: they keep
`al-list-item`'s own `space-xs` padding, so they follow density, and a value you set for
`--al-list-item-link-padding-inline-start` now applies. Nested rows indent by `space` per
level (16px at default density, as before).
