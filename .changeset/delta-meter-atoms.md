---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

Two new display atoms for dashboards: `al-delta` (`ALDelta`) and `al-meter` (`ALMeter`).

- **`al-delta`** shows a signed change inline: a direction caret, the change in success or danger ink, and tabular figures so a column of changes lines up. Use it for a P/L cell, a price move, an index move or the change under a KPI. `value` is your formatted, signed text; `trend` (`up` | `down` | `none`) is set explicitly and never read from the text; `isPolarityInverted` marks metrics where lower is better and swaps only the colours; `size` is `sm` | `md` | `lg`. Screen readers hear the direction as a word before the value ("Up +0.42%"), which `trendLabel` can replace for another language.
- **`al-meter`** is a gauge for one value in a known range, such as stock on hand against capacity, a warehouse's fill level or margin used against a limit. It takes HTML's meter attributes (`value`, `min`, `max`, `low`, `high`, `optimum`) with the same defaults (min 0, max 1) and clamping, and picks success, warning or danger by the HTML meter's region rule. With no thresholds it makes no judgement and draws the info fill; `status` overrides the colour. It renders `role="meter"` named by `label`; `valueText` is both the visible value and `aria-valuetext`; `isLabelHidden` hides the label row for table cells; `size` is `sm` | `md`. The track and fill stay visible under forced colours.

Both dispatch no events. Use `al-meter` rather than `al-progress` for levels: progress is for a task that finishes, and draws one colour.
