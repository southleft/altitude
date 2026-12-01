---
'@southleft/al-web-components': patch
'@southleft/al-react': patch
---

Behaviour changes in components that already shipped in 2.0.0. Each one is a fix, but each can change what an existing page shows or does:

- **`al-pagination`**: the range text ("Viewing 1 - 20 of 1,204") groups its numbers for the nearest `lang` attribute's locale (else the browser default) instead of printing raw digits.
- **`al-toggle-button`**: the pressed segment's text and icon use the neutral content colour instead of primary. Primary ink on the pressed fill measured below 4.5:1 (2.72:1 light, 3.27:1 dark); neutral is at least 6.5:1 on both fills.
- **`al-select`**: `name` reflects to the attribute, and a disabled select submits nothing with its form, the same as a native disabled `<select>`.
- **Top-layer panels** (`al-popover`, `al-select`, `al-combobox`, `al-search`, `al-date-picker`, `al-tooltip`): when a modal makes the host inert, an open panel closes and fires its close event, so a panel can no longer float over the modal. `al-popover` and `al-search` open above the trigger when there is no room below.
- **`al-dialog`**: a `dialogTrigger` you set yourself is kept. The dialog only falls back to the slotted trigger when none is set.
- **`al-badge`** with `isDot`: the slotted label is wrapped in a visually hidden span inside the shadow root, so screen readers still read it. It used to be pushed 9999px off to the side, which could widen the page and clipped the dot's ring when the dot had a `position`.
- **`ALElement.slotEmpty()`** checks only direct children for the `slot` attribute. A nested element with a matching `slot` attribute no longer counts as filling the host's slot.
- **`al-time-selector-list`**: turning on `resetTime` discards the selected slot as well as the displayed time, so a cancelled pick no longer shows as pressed when the list reopens.
