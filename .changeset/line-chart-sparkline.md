---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

Charts. Two new elements, built on one shared chart foundation, so a dashboard can draw its data on the design system instead of a hand-rolled SVG or a third-party library.

- `al-line-chart` (`ALLineChart` in React): one to eight series over time, an ordered category or a number, from `data` and `series` given as JSON attributes or JS arrays. `hasArea` adds a soft fill and starts the axis at zero; a series marked `isSigned` is drawn in the positive colour above zero and the negative colour below it; `isMuted` draws a comparison series in the muted colour and `colorSlot` pins a series to its colour. Values and x labels are written with `valueFormat` / `xFormat` (Intl options) in the page's language, and an axis that reaches 10,000 goes compact on its own. Every chart has a caption (`heading`, `description`, `headingTagName`), a legend for two or more series, labels at the line ends, a crosshair moved by pointer or keyboard with a readout of every series, an `actions` slot and a "View as table" toggle that shows every value in an `al-table`. It fires `onLineChartPointChange` as the crosshair moves.
- `al-sparkline` (`ALSparkline` in React): a word-sized trend line for KPI tiles and table cells. Muted with the latest point in the accent colour by default; `trend` (never inferred from the data) colours it positive or negative and `isPolarityInverted` swaps that for metrics where lower is better. Its accessible name is its `label` plus a summary of the first, last, lowest and highest values.

Accessibility: the chart is a figure named by its heading; its plot is a `role="slider"` over the data points whose `aria-valuetext` reads every series at the crosshair, and the table view is its text equivalent. Colours come only from the `--al-theme-color-dataviz-*` tokens and the plot height from `--al-theme-layout-height-chart-*`; the crosshair motion is zero under reduced motion.
