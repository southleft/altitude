---
title: Vendor-typed tokens stay inline
status: draft
summary: font-style, text-decoration and gradient-keyword tokens ($type string) sit in their family's file, not *.vendor.json; check-dtcg strips that closed list before validating.
aliases: [vendor.json, vendor tokens, string tokens, typography.vendor.json, effects.vendor.json]
supersedes: []
depends_on: [decision/dtcg-resolver-is-generated]
related: [decision/token-package-layout]
code: [libs/al-web-components/styles/scripts/check-dtcg.mjs, libs/al-web-components/styles/tokens/scripts/emit-resolver.mjs, libs/al-web-components/styles/tokens/tier-01-primitive/typography.json, libs/al-web-components/styles/tokens/tier-01-primitive/effects.json, libs/al-web-components/styles/tokens/tier-02-semantic/effects.json, scripts/lib/token-metadata-rules.mjs]
verified: 2026-12-14T11:56
---

# Vendor-typed tokens stay inline

## Context
The DTCG 2025.10 Format has no type for a font style, a text decoration or the CSS gradient keywords (type, shape, extent), so those 15 tokens are `$type: "string"`. On 2026-12-07 they moved into `*.vendor.json` files (`tier-01-primitive/typography.vendor.json`, `effects.vendor.json` in tiers 1 and 2) so every other file, and every file a resolver references, was strictly valid; the resolver emitter split generated sources the same way. The owner asked why the files existed; "vendor" did not say "outside the standard".

## Decision
**Chose** (Kelsey, 2026-12-11), as Figma's OSDS does: the tokens sit inline in their family's file, in the source and in the generated resolver sources. `check-dtcg` strips exactly the closed list (`VENDOR_FAMILIES`) before validating every file, source or referenced, and fails a `string` token anywhere outside it, so a new family is still a decision.

## Alternatives rejected
- Keep the split: strict validity of every other file was the reason, and stripping a closed list gives the same guarantee without a second file per family.
- Keep the split under a clearer suffix (`.nonstandard.json`): still two files per family.

## Consequences
A resolver consumer reading a referenced file sees the `string` tokens beside the standard ones, as before through the vendor files. The CSS and token values are unchanged (verified byte-equal, 2026-12-11).
