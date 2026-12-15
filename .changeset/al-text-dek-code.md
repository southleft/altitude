---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

Three text components, as Mortar's and Figma's Text, Dek and Code:

- `al-text` (`ALText`): body copy as a `p` (default), `span` or `div`, with `size` (`xs`–`lg`,
  `md` default), `weight` (`regular`, `medium`, `semibold`, `bold`) and `emphasis` (`neutral`
  content colour by default, `secondary` weak, `primary` accent).
- `al-dek` (`ALDek`): the lede under a heading, a paragraph in the weak content colour with
  balanced lines; `size` `md` (default) or `lg`.
- `al-code` (`ALCode`): an inline code literal in the code role, in the surrounding text's
  colour; `size` `xs` (default) or `sm`, and `hasBackground` for a quiet wash.

Every declaration is a generated `--al-component-{text,dek,code}-*` hook, so a page restyles
them on the component.
