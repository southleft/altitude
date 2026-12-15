# Vendored DTCG 2025.10 schemas

`dtcg-2025.10-format.json` and `dtcg-2025.10-resolver.json` are the official
JSON Schemas of the DTCG Format and Resolver modules, version 2025.10 (Final
Community Group Report, 2025-10-28), published at
`https://www.designtokens.org/schemas/2025.10/format.json` and `…/resolver.json`.
Copied unchanged from Mortar's vendored copies (`design-system/src/scripts/schemas/`).
`libs/al-web-components/styles/scripts/check-dtcg.mjs` (`pnpm check:dtcg`) validates the token source and the
generated resolvers against them. Replace both together when the spec moves.
