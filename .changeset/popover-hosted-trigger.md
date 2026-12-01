---
'@southleft/al-web-components': patch
---

`al-popover`: a popover slotted inside an `<al-toggle-button>` (or any `<button>` / `[role="button"]` ancestor) no longer gives its inert trigger wrapper `role="button"`, `tabindex="0"` and `aria-expanded`. The host is already the button and opens the popover on Enter and Space, so the wrapper nested one button inside another (axe `nested-interactive`) and added a second tab stop for the same action.
