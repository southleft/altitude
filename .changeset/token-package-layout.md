---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

**Breaking:** the DTCG token source moved from `styles/tokens-dtcg/` to `styles/tokens/`,
and the package subpath with it: import `@southleft/al-web-components/tokens/*` instead of
`@southleft/al-web-components/tokens-dtcg/*`. There is no alias for the old path. The tier
folders inside it (`tier-01-primitive/`, `tier-02-semantic/`, `tier-03-recipe/`) and every
file name in them are unchanged, so only the folder segment of an import changes. See
MIGRATION.md § 14.

`styles/tokens/` is now a self-contained token package: the source, its Style Dictionary
build (`token-build.mjs`, was `styles/tokens-config.v5.mjs`) and the build's modules in
`styles/tokens/scripts/`, with its own `package.json` and README. The token checks,
generators and codemods moved to `styles/scripts/`. The build writes `styles/dist/` directly
(the `styles/dist-v5/` folder and its copy step are gone); the published `dist/css/` is
unchanged.

The font-style, text-decoration and gradient-keyword tokens (`$type: "string"`, which the
DTCG Format has no type for) moved from the `*.vendor.json` files into their family's file
(`typography.json`, `effects.json`), in the source and in the generated resolver sources.
The tokens and their values are unchanged.
