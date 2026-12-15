---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

New `al-kicker` (`ALKicker` in React): a short eyebrow label set above a heading or section,
in the kicker type role (small mono uppercase), as Mortar's and Figma's Kicker. `size`
picks the size (`sm` default, `xs`), semibold by default with `isBold` for bold, `emphasis` the colour (`neutral`
default, `primary` the accent), `decoration` draws `<label>` (`brackets`) or `/// label`
(`slashes`) as marks hidden from assistive technology, and every declaration is
a generated `--al-component-kicker-*` hook, so a page restyles its kickers on the component.

The kicker type role gains a bold weight (`al-recipe-typography-kicker-{xs,sm}-bold`,
`--al-recipe-typography-kicker-{xs,sm}-bold-*`); semibold stays its default.
`main.css` now requests IBM Plex Mono 700 from Google Fonts too, so bold mono text renders
bold instead of falling back to the 600 face.
