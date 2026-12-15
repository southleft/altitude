---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

`al-text-block` gains `isRich` for rendered Markdown and CMS output. `::slotted()` reaches only
direct children, so list items, inline code, code blocks, tables, rules and links inside
paragraphs kept the browser's styling; with `isRich` the element adopts its stylesheet into its
root (the document, or the shadow root it sits in) and styles that nested markup too. Every
element's look is a generated `--al-component-text-block-rich-<element>-*` hook, and the
existing slotted headings, links and quotes now get `--al-component-text-block-<element>-*`
hooks as well.
