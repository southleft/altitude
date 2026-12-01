---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

New data-visualization tokens, so charts can be built on the design system instead of on invented hex values. All additions; no existing token changes value.

- `--al-theme-color-dataviz-categorical-1` … `-8`: series identity colours, assigned in order and never cycled. Slot 1 is the brand primary (`color.primary.500`); each mode has its own validated steps.
- `--al-theme-color-dataviz-sequential-1` … `-5`: a one-hue magnitude ramp, `-1` the lowest value and nearest the surface in both modes.
- `--al-theme-color-dataviz-positive` / `-negative` (gain and loss marks, the same steps as `content.success-default` / `danger-default`) and `--al-theme-color-dataviz-muted` (the "Other" bucket, comparison series).
- `--al-theme-layout-height-chart-sm` / `-md` / `-lg` (160 / 240 / 360px plot heights).
- Tier-1 primitives behind them: `--al-color-dataviz-{orange,aqua,yellow,magenta,green,violet,red}-{light,dark}` and `--al-color-dataviz-blue-200` … `-650`.

The palette is validated for every brand and mode — adjacent slots are separated under protanopia and deuteranopia and for normal vision — and `pnpm run check:dataviz-palette` now gates it in CI. The Southleft brand restates slot 2 as blue because its orange-red primary would otherwise sit next to the orange slot. In light mode, slots 3–5 are below 3:1 against the card surface, so charts that use them need direct labels or a data-table view.

Token usage descriptions (`org.primer.llm.usage`, also shown by the MCP server and in Figma) no longer refer to work sessions or internal specs, and several that described the token tree incorrectly were corrected.
