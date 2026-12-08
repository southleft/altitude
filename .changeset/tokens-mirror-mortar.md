---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

The token tree now follows Mortar's layout and vocabulary. Every existing token keeps its name and value.

**Layout.** Axis files are `tier-02-semantic/<axis>/<axis>.<mode>.json`, scheme files `color-scheme/color-scheme.<scheme>.json`, and a brand is a theme, `tier-01-primitive/theme/theme.<id>.json`. Each file carries its Figma collection and mode (`com.figma.collection`, `com.figma.modeName`). This only affects anyone reading the `./tokens-dtcg/*` source by path.

**New tokens** (Mortar's names, with Altitude values):
- Colour:
  - `layer.{base,raised,control,overlay}`
  - the `neutral` intent
  - `background.disabled.{weak,weaker}`, `background.accent`, `background.gradient.{start,stop}`
  - `border.weaker`, `content.strong`
  - `content.on.<role>.{weak,weaker}`
  - `shadow.box.drop.{sm,@,md}`, `shadow.box.inner`, `shadow.text.{drop,inner}`
  - `transparent.{weaker,strong,stronger}`
- Space and size:
  - `space.none`, `space.5xl`–`8xl`, `space.grid.*`, `space.card.*`
  - more `size.height`, `size.icon` and `size.max-width` rungs, `breakpoint.3xl`
- Border, opacity and stacking:
  - `border.radius.{none,xl,card,image,header,section}`
  - `border.width.{none,xl}`, `border.style.@`
  - `opacity.{none,full}`, `z-index.hover`
- Type: `font-family.tertiary`, the remaining font weights, tracking `tightest`…`loosest`, and the `5xl` type rung.
- Motion: durations `instant`, `quick`, `medium` and `extra-long`, and `easing.linear`.

**Text size axis.** `<al-theme text-size="small | default | large">` (React `textSize`), or `data-al-text-size` on any element, moves every font size and line height one step: both ladders and every type role.

**Motion follows Mortar.** The default motion mode is now `default` (`<al-theme motion="default">`). The OS `prefers-reduced-motion` setting wins over every mode, as in Mortar. `full` still works, as a deprecated alias of `default` until v4. It no longer overrides the OS setting. `isReducedMotion()` follows the same rule.
