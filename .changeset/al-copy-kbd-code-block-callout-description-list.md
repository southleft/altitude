---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

Six components from the docs gap audit:

- `al-copy-button` (`ALCopyButton`): copies `value` to the clipboard and reports Copied or
  Copy failed in its label, to a status region and as `data-copy-state`; `emphasis="bare"`
  makes slotted content the button. Fires `onCopyButtonCopy` / `onCopyButtonError`.
- `al-kbd` (`ALKbd`): a keyboard key cap on a real `kbd`; `size` `xs` (default) or `sm`.
- `al-code-block` (`ALCodeBlock`): a block of code on a real `pre`, whitespace kept; `label`
  makes it a `figure` with a caption, `hasCopy` adds a copy button, `size` `md` or `sm`.
- `al-callout` (`ALCallout`): a quiet note with a leading rule, `role="note"`; `size` `sm` or
  `xs`, `emphasis` `neutral` or `primary`.
- `al-description-list` + `al-description-item` (`ALDescriptionList`, `ALDescriptionItem`):
  key/value pairs on a real `dl`/`dt`/`dd`; the list's `orientation` and `hasDividers` reach
  every item, even inside a nested `al-layout`.
