---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

New `al-toggle-button-group` (React: `ALToggleButtonGroup`): a set of `al-toggle-button`s
with one selected. It owns the selection (`value`, `onToggleButtonGroupChange`), renders a
labelled `role="group"` (`label`), and makes the set one tab stop: the arrow keys move
focus between buttons, Home and End jump, Enter or Space selects. Arrangement stays with a
nested `al-layout`. `al-toggle-button` gains `value`.

`al-toggle-button` `variant="background"`: the hover and selected fills reach the border.
They were inset by the host's inline padding, so a selected segment showed a band of the
unselected surface on either side. Sizes and text positions are unchanged.
