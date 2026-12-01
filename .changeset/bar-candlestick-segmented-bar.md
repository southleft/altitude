---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

Charts: three more elements on the shared chart foundation, so a dashboard can draw bars, prices and part-to-whole splits on the design system instead of a hand-rolled SVG or a third-party library.

- `al-bar-chart` (`ALBarChart` in React): values compared across categories or per period, from the same `data` and `series` as `al-line-chart`. `orientation="horizontal"` lays the bars out top to bottom with the names down the left (shortened with an ellipsis past 40% of the width); several series are grouped side by side or stacked with `isStacked`; a series marked `isSigned` grows either side of zero in the positive and negative colours with signed values; `hasValueLabels` writes each value at its bar's tip and leaves out the value axis when every bar is labelled. Bars are at most 24px thick with a rounded data end on a zero baseline that the axis always includes. Fires `onBarChartPointChange`.
- `al-candlestick-chart` (`ALCandlestickChart` in React): open, high, low and close per period in equal bands, read from `openKey`, `highKey`, `lowKey`, `closeKey` and the time under `xKey` (defaults "time", "open", "high", "low", "close"). Up periods are hollow in the positive colour and down periods filled in the negative colour; `hasVolume` adds a volume pane with its own axis (`volumeKey`, `volumeFormat`), never a second axis on the prices; `series` draws lines such as moving averages over the candles. The price axis is fitted to the prices. Fires `onCandlestickChartPointChange`.
- `al-segmented-bar` (`ALSegmentedBar` in React): one whole split into parts laid end to end, each as wide as its share, from `data` of `{ label, value, colorSlot?, isMuted? }`. Thin by default (8px, rounded ends, shares in the legend); `isTall` prints each share inside its block in large type, in whichever ink measures at least 3:1 against that block in the current theme, and moves the shares it cannot print to the legend. `partLabel` and `valueLabel` head the table view. Fires `onSegmentedBarPartChange`.

Every chart is a figure named by its heading with a legend, an `actions` slot, a focusable `role="slider"` whose `aria-valuetext` reads the point (a row, a period's prices, or a part's value and share) as the arrow keys move it, and a "View as table" toggle showing every value in an `al-table`.

Shared base: `al-line-chart` and the new charts now measure their tokens again when the page is re-themed (`mode`, `brand`, `density`, `contrast`, `shape`), and a series marked `isSigned` writes its values with a sign unless `valueFormat` sets `signDisplay`.
