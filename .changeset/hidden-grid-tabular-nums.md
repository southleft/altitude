---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

`hidden` now hides components, grid cells no longer let wide content push into their neighbours, and there is a utility for tabular figures.

- **`hidden` hides every `al-*` component.** Most components set a host `display` (`:host { display: contents }` and others), and any author `display` beats the browser's `[hidden] { display: none }`. So `<al-empty-state hidden>` still rendered at full height. Every component stylesheet now has a `:host([hidden])` rule, and `css/main.css` restates the browser's `[hidden]` rule as `!important` in the `al.reset` layer, so `.al-u-grid__item` and other classes cannot override it either. `hidden="until-found"` is left to the browser so find-in-page can still reveal it.
- **Grid cells hold wide content.** Declared `.al-u-grid` tracks are `minmax(0, 1fr)` instead of `1fr`, and both the bare `.al-u-grid` and `.al-u-grid__item` set `grid-auto-columns: minmax(0, auto)` for the implicit tracks they create. A data table in a cell now scrolls inside the cell. Before, it widened the cell and drew over the next one: a 14-column `al-table` in a `col:8@md` cell measured 2525px wide on a 1280px page. Content that fits its cell renders exactly as before.
- **Bare `cols:N` and `offset:N` work.** Only the suffixed spellings were generated before: `cols:6@md` worked, but `cols:6` matched nothing unless written `cols:6@`. `cols:N` is emitted only where N divides 12 (1, 2, 3, 4, 6, 12). The other values produced invalid CSS and never did anything.
- **Smaller utility CSS.** Four comments inside the grid generator loop were printed 84 times each, and one rule was printed 12 times. The shared utility sheet inlined into `ALElement.js` drops from 138 KB to 57 KB raw (9.7 to 8.4 KB gzipped), and `css/main.css` from 185 KB to 104 KB. The emitted rules are otherwise identical.
- **New `.al-u-tabular-nums` utility and `al-tabular-nums` mixin** (`font-variant-numeric: tabular-nums`), for numbers that are compared down a column, such as prices, quantities, P/L and timestamps. Put the class on the element that holds the digits, next to its type class. The type classes set the `font` shorthand, which resets the setting.
