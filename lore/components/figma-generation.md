---
title: Figma generation
status: draft
summary: Code-to-Figma generators: contract set builders (scripts/contracts/figma) and the atom repair/measure ops (scripts/figma-atoms); see the altitude-figma-* skills.
aliases: []
code: [scripts/contracts/figma, scripts/figma-atoms]
depends_on: []
related: []
verified: 2026-12-10T14:09
---

# Figma generation

Generators that write Altitude components into Figma from the code: `scripts/contracts/figma/` builds a component set from its measured contract, and `scripts/figma-atoms/` holds the per-atom measure and repair ops. Load the matching `altitude-figma-*` skill before running any of them (CLAUDE.md § Figma work). They describe focus rings by the `al-recipe-focus-ring` mixin's measured outline (renamed from `al-focus` 2026-12-10, [[decision/recipe-mixins-are-named-for-the-recipe]]).
