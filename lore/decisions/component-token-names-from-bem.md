---
title: Component token names from bem
status: draft
summary: Tier 4 hook names are derived from the BEM selector (component, variants, part, property, states), never authored; components.json only renames.
supersedes: []
depends_on: []
related: [feature/token-architecture-v3, concept/component-token]
code: [libs/al-web-components/styles/scripts/lib/component-tokens.mjs, libs/al-web-components/styles/component-tokens.json, .altitude/COMPONENT-TOKENS.md]
verified: 2026-12-09T15:30
---

# Component token names from BEM

## Context

Tier 4 needs a hook per themeable declaration across 77 components (TOK-20, #107). Hand-maintained hook lists would drift from the markup.

## Decision

(TOK-20, 2026-12-03, unattended) `--al-component-<component>[-<variant>…][-<part>]-<property>[-<state>…]` is computed from each declaration's selector after Sass (`libs/al-web-components/styles/scripts/lib/component-tokens.mjs`). Only token-valued declarations on vocabulary properties are wrapped, so every hook falls back to a token. A selector list with different states takes the majority name (`:active, :focus, :focus-visible` → focus; a tie goes to the first arm). States come from pseudo-classes on the subject, `.al-is-*` classes anywhere, and the standard state attributes on the subject (`ATTRIBUTE_STATES`; `[data-invalid]` and `[aria-invalid]` are `error`, as `.al-is-error` is), so a recipe wearer that moves from classes to `data-*` keeps its hook names (2026-12-09). `libs/al-web-components/styles/component-tokens.json` lists enabled components and renames parts/states (input's `input` part is `field`); it sits beside the styles, not in `tokens/`, because it is not a token file.

Checked against the references (owner confirmed, 2026-12-03): Mortar, Figma and Workiva unify_ui all order component, variant/part, property, then state, omit the rest state, and use CSS property words (`background`, `border-radius`, `shadow`). Altitude matches; `radius` was renamed `border-radius` to match.

## Alternatives rejected

- State before property (`--al-component-button-primary-hover-background`): none of the three references does it.

- A closed per-component parts/variants map for every component (issue #107's sketch): 77 hand-written maps to keep in step with the markup.
- Hand-written `--al-<component>-*` hooks (v2): inconsistent names, many missing; they stay inside the generated chain through v3.

## Consequences

Renaming a BEM class renames its hooks; `check:component-tokens` fails until the manifest is regenerated, so the API change shows in review. See .altitude/COMPONENT-TOKENS.md.

**Amended (2026-12-09, owner):** the Southleft brand layer gets Tier 4 with the BASE names (`--al-component-header-*`, not a `sl-` segment): every brand component registers the base `al-*` tag and one design system is loaded per page, so the hook API is the tag's, whichever layer implements it. `.sl-c-<component>` is accepted as the block beside `.al-c-<component>` (`BLOCK_PREFIXES` in `libs/al-web-components/styles/scripts/lib/component-tokens.mjs`); the manifest keeps brand hooks under `brandLayers.<project>`.
