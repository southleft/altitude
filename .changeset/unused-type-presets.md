---
'@southleft/al-web-components': patch
---

Removes the italic and underline typography presets from the DTCG tokens (`typography.preset.*.italic` / `.underline` and their `theme.typography.*` aliases, 60 entries across both brands). The build never emitted CSS for them, so no custom property, mixin, class or component changes. Anything that imports the `./tokens-dtcg/*` JSON and references those names by hand needs to drop them.
