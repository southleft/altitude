/**
 * The MACHINE artifacts, per design system.
 *
 * `llms.txt` (the map) and `status.json` (the numbers) are the two files an
 * agent reads instead of scraping the pages. Both are built from the same
 * context the HTML pages render — one project, its scoped registry, its parity
 * rows — so the artifact and the page cannot describe different systems, and a
 * new project in `.altitude/ds-projects.json` gets both without a serializer
 * being written for it.
 */
import { breakpointScale, tokenValuesFor } from './tokens.mjs';
import {
  aliasText,
  axisText,
  colorGrammar,
  groupPath,
  legacyNames,
  primitiveTiers,
  recipeTiers,
  renameOf,
  semanticTiers,
  tierSummary,
} from './token-tiers.mjs';
import {
  parityForProject,
  parityDisplay,
  propertyComparison,
  figmaLinkFor,
  totalsForProject,
  PARITY_FAILURES,
} from './parity.mjs';
import { A11Y_REPORT, a11yFor } from './a11y.mjs';
import { TOKENS_DIGEST, DO_NOT_INVENT, allDoNotFlag, evalFixtureTags } from './digests.mjs';
import { codeConnectFor } from './contracts.mjs';
import { patternsFor } from './patterns.mjs';
import { REACT_PACKAGE } from './registration.mjs';
import {
  overviewMarkdown,
  tokensMarkdown,
  motionMarkdown,
  iconsMarkdown,
  utilitiesMarkdown,
  componentsIndexMarkdown,
  componentMarkdown,
  maturityMarkdown,
  migrationMarkdown,
  getStartedMarkdown,
  patternsIndexMarkdown,
  patternMarkdown,
  patternLine,
} from './markdown.mjs';
import { CHOREOGRAPHY_COUNT, MOTION_TOKEN_COUNT, PRESET_COUNT } from './motion.mjs';
import { ICON_COUNT } from './icons.mjs';
import { utilityCount } from './utilities.mjs';
import { BASE_TAG_NAMES } from './registry.mjs';

/* ------------------------------------------------------- prescriptive rules */

/**
 * The chart elements rule 8 of the root `llms.txt` names
 * (`CHART_TAGS` in `scripts/build-root-llms.mjs`), in the same order.
 */
const CHART_TAGS = ['al-line-chart', 'al-bar-chart', 'al-candlestick-chart', 'al-segmented-bar', 'al-sparkline'];

/**
 * THE CHART RULE — rule 8 of the root `llms.txt`, in the same words, made
 * project-aware in two places. The page it speaks of is this system's: where
 * the root file says "an Altitude page", the name here is the project's
 * `shortName`, read from the registry like every other name in this app (a
 * typed system name fails check-third-project G4). And a system that documents
 * a declared subset names only the chart elements in its own list; one that
 * documents none gets no rule, which "You must not use a component absent from
 * this system's list" would otherwise contradict. For the default system the
 * rendered sentence is byte-identical to the root file's.
 *
 * Every named tag must still be a component of the shared library. The root
 * builder asserts the same against the CEM; here a renamed or removed chart
 * element throws, rather than quietly dropping out of the sentence through the
 * scope filter.
 */
function chartRule(registry, project) {
  const unknown = CHART_TAGS.filter((tag) => !BASE_TAG_NAMES.has(tag));
  if (unknown.length) {
    throw new Error(
      `The llms chart rule names ${unknown.map((tag) => `<${tag}>`).join(', ')}, which the base library's ` +
        'custom-elements.json does not declare. Update CHART_TAGS in apps/docs/src/lib/artifacts.mjs ' +
        'and rule 8 of scripts/build-root-llms.mjs together.',
    );
  }
  const documented = new Set(registry.components.map((component) => component.tag));
  const tags = CHART_TAGS.filter((tag) => documented.has(tag));
  if (!tags.length) return null;
  const system = `${/^[aeiou]/i.test(project.shortName) ? 'an' : 'a'} ${project.shortName}`;
  return `You must draw data with the chart elements: ${tags.map((tag) => `\`${tag}\``).join(', ')}.
   Never a hand-rolled SVG chart or a third-party chart library in ${system}
   page: the elements carry the data-visualisation tokens, the keyboard readout,
   the table view and forced-colours support, and an SVG of your own carries none.`;
}

/**
 * THE RULES BLOCK — the same text at the head of every machine artifact.
 *
 * Written in the imperative, after Atlassian's llms.txt ("You must ONLY use
 * tokens listed in this document, do not make up values"). The reason it is
 * phrased that way rather than as description: an agent reading a DESCRIPTIVE
 * token table treats it as a sample and interpolates. Every rule below names a
 * failure mode that has a gate or a digest entry behind it, and cites where the
 * enforcement lives, so a reader can check the claim instead of trusting it.
 *
 * Rule 2's silent-fallback claim is the one that matters most and the one that
 * is least obvious: an unknown `--al-*` name is not an error in CSS. It resolves
 * to the inherited value or to the declaration's fallback, so a hallucinated
 * token produces a page that renders — wrong, and quietly. The repo-side gate
 * for exactly that is `libs/al-web-components/styles/scripts/check-token-usage.mjs --fail-on-phantom`.
 */
function rulesBlock(context, { self }) {
  const { site, project, registry } = context;
  const url = site.url;
  const tokenSet = tokenValuesFor(project);
  const doNotFlag = allDoNotFlag(registry);
  const fixtures = evalFixtureTags();
  const superseded = Object.keys(project.brandLayer?.supersedes ?? {});
  // Rules 1–7 are fixed; the chart rule is 8 when this system documents a chart
  // element, and the scope and brand-layer rules number on from there.
  const charts = chartRule(registry, project);
  const scopeRule = charts ? 9 : 8;
  return `## Rules

You MUST follow these when generating code that uses this design system. They
are not style preferences — each names a failure mode observed in generated
code, and each is machine-checkable.

1. You must ONLY use the design tokens listed in ${url}/llms-tokens.txt. Do not
   make up values. A raw hex code, a px length, a font stack or a shadow written
   literally into a rule a token already covers is WRONG even when the rendered
   result is identical — it sits outside the design system's control and will
   not follow a brand, a mode, a density or a contrast setting.
2. You must ONLY use CSS custom property names that appear in that same file.
   An unknown \`--al-*\` name is NOT an error: CSS resolves it to the inherited
   value or to the declaration's fallback, so an invented token produces a page
   that renders and is silently wrong. There are ${tokenSet.customProperties} real ones${
     tokenSet.valueOnly.length
       ? `, plus ${tokenSet.valueOnly.length} names that are values only and NOT
   custom properties (${tokenSet.valueOnly.map((name) => `\`${name}\``).join(', ')})`
       : ''
   }.
3. You must not invent an element, attribute, slot, event, CSS part or method.
   Every one this system has is listed in ${url}/llms-components.txt, generated
   from \`libs/al-web-components/custom-elements.json\`${
     project.brandLayer ? ` and \`${project.brandLayer.root}/custom-elements.json\`` : ''
   }. If it is not there, it does not exist.
4. You must load \`${project.npmPackage}/css/main.css\` and then this system's
   stylesheet, \`${project.npmPackage}/project/${project.id}.css\`, and render
   components inside \`<al-theme color-scheme="light|dark">\`. There is NO \`brand\`
   attribute — a design system is the bundle the page loads, one file carrying
   both modes. Without that stylesheet the page falls back to the base bundle,
   and no attribute can correct it afterwards.
5. You must set the arrangement of sibling components with \`<al-layout>\` and
   its props, not with hand-rolled flex or grid on a wrapper of your own, and
   not by inventing a \`*-group\` wrapper. The groups that exist
   (\`al-checkbox-group\`, \`al-radio-group\`) exist
   for their SEMANTICS — fieldset/legend, roving keyboard selection,
   single-select state — not for their spacing.
6. You must register the elements by the path that matches what you are
   building, and must not mix two paths in one document:
   plain HTML / Astro / Svelte / Angular — set \`window.alAutoRegistry = true\`
   in an inline \`<script>\` in \`<head>\`, BEFORE any module script (ESM imports
   hoist, so setting it from application JS is too late), then import each
   component (\`import '${project.npmPackage}/components/button'\`);
   React — import the wrappers from \`${REACT_PACKAGE ?? 'the React package'}\` and set no flag;
   micro-frontends — \`import { registerAltitude } from '${project.npmPackage}/directives/register'\`
   and call it with a suffix AND the elements:
   \`registerAltitude({ mode: 'versioned', suffix: '1-0-0' }, [[ALButton.el, ALButton]])\`.
   Without a suffix it throws in development and defines nothing in production.
   ${url}/get-started has all three in full.
7. You must not treat a missing accessibility result as a pass.
   ${url}/llms-a11y.txt states, per component, which rows were machine-measured
   and which were never recorded.
${charts ? `8. ${charts}\n` : ''}${
  registry.scope.scoped
    ? `${scopeRule}. You must not use a component absent from this system's list. ${site.fullName}
   documents a DECLARED SUBSET (${registry.count} components) of a larger shared
   library. A component missing from ${url}/llms-components.txt exists in the
   library but is not part of this system.`
    : `${scopeRule}. Other design systems are built on this same component library under their
   own brands. This site documents the whole library${
     registry.layer ? `, plus ${project.shortName}'s own brand layer` : ''
   }.`
}${
  superseded.length
    ? `
${scopeRule + 1}. You must evaluate ${project.brandLayer.workspace}'s modules BEFORE any base
   module that defines ${superseded.map((tag) => `\`<${tag}>\``).join(', ')}. The brand
   layer replaces those under the SAME tag, and \`customElements.define\` is
   first-come and cannot be undone: import the brand module for them, never the
   base one as well, or the brand implementation silently never upgrades.`
    : ''
}

### Names that do not exist — do not write these

${
  DO_NOT_INVENT.length
    ? `Read from \`${TOKENS_DIGEST.artifact}\`. Each has been observed being invented
because it looks like it should exist.

${DO_NOT_INVENT.map((name) => `- \`${name}\``).join('\n')}`
    : TOKENS_DIGEST.reason
}

### Do not "fix" these — they are correct

${
  doNotFlag.length
    ? doNotFlag
        .map(
          ({ tag, rules }) =>
            `- \`<${tag}>\` — ${rules
              .map((rule) => `${rule.rule.replace(/\s+/g, ' ')} (${rule.citation})`)
              .join(' ')}`,
        )
        .join('\n')
    : '_The CEM digest declares no sanctioned patterns for the components this site documents._'
}${
  fixtures.length
    ? `

${fixtures.map((tag) => `\`${tag}\``).join(' and ')} appear in the agent digest as AI-evaluation
fixtures. They are NOT elements of this library: do not write them.`
    : ''
}

## The machine artifacts

- [Map](${url}/llms.txt): the rules, the counts, and the component index.
- [Tokens](${url}/llms-tokens.txt): every token name, with its light and dark value under this system's stylesheet.
- [Components](${url}/llms-components.txt): every element's full API, its Figma mapping, its accessibility position and an example.
- [Accessibility](${url}/llms-a11y.txt): the measured axe results, per component.
- [Everything](${url}/llms-full.txt): all of the above, concatenated, plus every page.
- [Status](${url}/status.json): per-component Figma parity and accessibility, as JSON.
- [Examples](${url}/examples.json): every component's rendered example markup, as JSON.

Every page of this site is also served as Markdown at the same URL plus \`.md\`
(e.g. ${url}/components/button.md).${self ? `\n\nYou are reading ${self}.` : ''}`;
}

/**
 * https://llmstxt.org — the structured map of one project's site.
 *
 * `rules: false` omits the rules block, for `llms-full.txt`, which carries it
 * once at the top instead of four times (it is ~5 KB, and an agent that reads
 * the whole file has read it after the first copy).
 */
export async function llmsTxt(context, { rules = true } = {}) {
  const { site, registry, project } = context;
  const url = site.url;
  const { patterns } = await patternsFor(context);
  const layerCount = registry.layer?.count ?? 0;
  const supersededCount = Object.keys(registry.layer?.supersedes ?? {}).length;
  const sharedCount = registry.count - layerCount;

  const line = (component) =>
    `- [${component.name}](${url}/components/${component.slug}): \`<${component.tag}>\`` +
    `${component.react ? ` / \`<${component.react}>\`` : ''} — ` +
    `${component.props.length} props, ${component.slots.length} slots, ${component.events.length} events` +
    `${component.summary ? `. ${component.summary}` : ''}` +
    `${component.unreleased ? ` (Not in ${component.unreleased.package}@${component.unreleased.version}; available from the next release.)` : ''}`;

  // Three cases, not two. A site is scoped, or it is the default whole-library
  // site, or — since `docs.components: "all"` split docs scope from library
  // scope — it is a BRANDED whole-library site: every component in the shared
  // library, documented under this system's brand and with its brand layer
  // leading wherever it supersedes a base component. Saying "this is the
  // whole-library site" there would be wrong twice: there is more than one now,
  // and the sentence that followed claimed every other system documents a
  // subset.
  const scopeNote = registry.scope.scoped
    ? `This design system documents a DECLARED SUBSET of that shared library — the
${registry.count} components it ships, listed as \`library.components\` in
\`.altitude/ds-projects.json\` and re-derived from its own site's source by a CI
gate. A component absent from this map exists in the library and is documented
on the whole-library site; it is not part of this system.`
    : project.isDefault
      ? `This site documents the whole shared library. Other design systems are built
on the same components, each under its own brand.`
      : `This site documents the whole shared library under the ${project.shortName}
brand, rendered with this system's tokens: ${sharedCount} components of the shared
library${
          layerCount
            ? `, plus the ${layerCount} of ${project.shortName}'s own brand layer${
                supersededCount
                  ? ` (${supersededCount} of which replace a base component under the same tag — the
brand implementation is the one documented here, not alongside the base one)`
                  : ''
              }`
            : ''
        }, ${registry.count} in all.`;

  return `# ${site.title}

> ${site.description}

This documentation site is generated from the library itself: the component
list, the atomic taxonomy, the counts and every props table are read at build
time from \`libs/al-web-components/custom-elements.json\`${
    project.brandLayer ? ` (and \`${project.brandLayer.root}/custom-elements.json\` for the brand layer)` : ''
  }, and the token values from this system's published stylesheet. Nothing
component-shaped on this site is hand-maintained, so it cannot drift from the code.

${scopeNote}

${rules ? rulesBlock(context, { self: `${url}/llms.txt` }) : `_The rules are at the top of this file._`}

## Facts

- Components documented: ${registry.count}
- Install: \`pnpm add ${project.npmPackage}\`; then load \`css/main.css\` and \`project/${project.id}.css\` (${url}/get-started)
- Design system stylesheet: \`project/${project.id}.css\`
- Icon glyphs (payloads of \`<al-icon>\`, not components): ${registry.stats.icons}
- Custom elements declared in the manifest${registry.layer ? 's (shared library + brand layer)' : ''}: ${registry.stats.cemTags}
- Documented properties: ${registry.stats.documentedProps} of ${registry.stats.totalProps}
- Components with a React wrapper: ${registry.stats.withReact}
- Design tokens: ${tierSummary(context).map((t) => `${t.count} ${t.label.toLowerCase()}`).join(', ')} (tiers 1–4)
- Templates: ${patterns.length}
- Runtime: Lit 3.3 web components; React 19 wrappers via @lit/react

## Pages

- [Overview](${url}/): what this design system is, in numbers
- [Get started](${url}/get-started): install, the two stylesheets, the three registration paths, the theme host — and the full registration model
- [Tokens](${url}/tokens): the token layer in four tiers — primitive ramps (never read), semantic tokens by family with the \`@\` default, recipes (each with the mixin that wears it and every slot with its semantic fallback), component tokens — plus what this system changes from the reference one
- [Motion](${url}/motion): the ${MOTION_TOKEN_COUNT} motion tokens, the \`<al-theme motion>\` axis matrix, and the ${CHOREOGRAPHY_COUNT} choreography tokens over ${PRESET_COUNT} keyframe presets
- [Icons](${url}/icons): the ${ICON_COUNT} glyph names \`<al-icon name>\` accepts — a closed set, and the payload of one component rather than components of their own
- [Utilities](${url}/utilities): the ${utilityCount()} CSS utility classes for light-DOM markup — the grid, the gap scale, the type ramp
- Components: one page per component at ${url}/components/<name>, grouped as foundations, atoms, molecules and organisms.
- Templates (${url}/templates/<name>): whole compositions (dashboards, pages) built only from these components, rendered from the library's pattern stories and checked against the manifest
- [Maturity](${url}/maturity): every component against its lifecycle phase, its v2 migration state and whether accessibility has been measured — joined from \`.altitude/migration.json\` and the axe report
- [Migration](${url}/migration): the 1.x → 2.x guide, rendered from the repository's own \`MIGRATION.md\`

${registry.tiers
  .map(
    (tier) => `## ${tier.label.charAt(0)}${tier.label.slice(1).toLowerCase()} (${tier.count})

${tier.components.map(line).join('\n')}`,
  )
  .join('\n\n')}

## Templates (${patterns.length})

${patterns.length ? patterns.map((pattern) => `- ${patternLine(pattern, context)}`).join('\n') : '_No patterns have been authored yet._'}
`;
}

/* ------------------------------------------------------------ topic splits */

/**
 * `llms-tokens.txt` — the closed set of token names, with resolved values.
 *
 * Atlassian's llms.txt carries 172 token rows under a "do not make up values"
 * instruction; this carries every name the pipeline emits, with BOTH mode
 * values as THIS design system's stylesheet resolves them (`tokens.mjs`
 * `tokenValuesFor` → `project/<id>.css`). It used to print one column read
 * from the base bundle's `:root`, which carries the dark values — so every
 * site published dark-mode colours for the mode a page starts in, and
 * Southleft's table was byte-identical to Altitude's.
 *
 * The naming CONVENTIONS above the table came from the committed token digest
 * and grouped names by splitting them on `-`. Since the v3 tiers (2026-12-04,
 * issue #110) the file is organised BY TIER from `token-tiers.mjs`: the colour
 * role/variant matrix is derived from the DTCG scheme files (the digest still
 * describes the v2 `--al-theme-*` grammar), Tier 2 comes first because it is
 * the only tier an agent reads, and every v2 name the bundles still emit is
 * moved to a "do not write" appendix with its successor from the rename map.
 *
 * `rules: false` omits the rules block (for `llms-full.txt`, which carries it once).
 */
export function llmsTokens(context, { rules = true } = {}) {
  const { site, project } = context;
  const url = site.url;
  const values = tokenValuesFor(project);
  const tiers = tierSummary(context);
  const semantics = semanticTiers(project);
  const primitives = primitiveTiers(project);
  const recipes = recipeTiers(project);
  const grammar = colorGrammar(project);
  const legacy = legacyNames();
  const breakpoints = breakpointScale();

  const cell = (text) => String(text ?? '—').replace(/\|/g, '\\|');

  return [
    `# ${site.title} — design tokens`,
    '',
    `The COMPLETE set of v3 token names, by tier: ${tiers.map((t) => `${t.count} ${t.label.toLowerCase()}`).join(', ')}. ` +
      `Values are what each resolves to under \`${values.file}\` in LIGHT and in DARK mode, read at build time from the ` +
      'stylesheet this design system publishes (emitted by Style Dictionary v5 from the DTCG sources in ' +
      '`styles/tokens/`). Nothing below is transcribed by hand.',
    '',
    ...(values.available
      ? []
      : [`NOTE: ${values.reason} Both columns therefore show the base bundle's single \`:root\` value.`, '']),
    `- Light is what a page gets inside \`<al-theme color-scheme="light">\` — and inside an \`<al-theme>\` with no mode set anywhere, which renders light.`,
    `- Dark is \`<al-theme color-scheme="dark">\` (or \`data-al-color-scheme="dark"\` on any ancestor).${
      values.rootMode
        ? ` The stylesheet's own \`:root\` block carries the ${values.rootMode.toUpperCase()} values, so a page with no theme host and no \`data-al-color-scheme\` at all renders ${values.rootMode}.`
        : ''
    }`,
    '',
    'You must ONLY use tokens listed in this document, and READ only Tier 2 (`--al-semantic-*`). Do not make up values,',
    'and do not invent names that merely follow the pattern — the set is closed. Write them as `var(--al-semantic-…)`;',
    'the value columns are for choosing between tokens, never for pasting. Never read a `--al-primitive-*` (Tier 1)',
    'or a `--al-recipe-*` (Tier 3) name. You may ASSIGN a recipe slot or a component token (Tier 4, listed per',
    `component in ${url}/llms-components.txt) to restyle; never write a v2 name (the last section).`,
    '',
    ...(rules ? [rulesBlock(context, { self: `${url}/llms-tokens.txt` }), ''] : []),
    '## The four tiers',
    '',
    '| Tier | Root | CSS name | Tokens | Rule |',
    '| --- | --- | --- | --- | --- |',
    ...tiers.map((t) => `| ${t.tier} ${t.label} | \`${t.root}\` | \`${t.prefix}\` | ${t.count} | ${cell(t.rule)} |`),
    '',
    '## Naming grammar',
    '',
    '- `@` is the unnamed default of a ladder and is DROPPED from the CSS name: `semantic.space.@` is `--al-semantic-space`,',
    '  `semantic.color.background.primary.@` is `--al-semantic-color-background-primary`. Never write `-default`.',
    '- Sized ladders use t-shirt rungs around `@`: `3xs 2xs xs sm @ md lg xl 2xl 3xl 4xl`. Doubled letters (`xxs`, `xxl`) do not exist.',
    '- Colour is `semantic.color.<property>[.<role>].<variant>`; variant is emphasis `weakest · weaker · weak · @ · strong · stronger · strongest`.',
    '  Without a role the token is on the neutral ladder. Ink on a filled role is `semantic.color.content.on.<role>`.',
    '  Hover and pressed are the `semantic.color.interaction.*` films laid over any fill, never a step on the ladder.',
    '',
    'The colour families are not free-form: a role has the variants listed here and no others.',
    '',
    ...grammar.flatMap(({ property, roles }) => [
      `### \`--al-semantic-color-${property}[-<role>][-<variant>]\``,
      '',
      '| Role | Variants that exist (`@` = no suffix) |',
      '| --- | --- |',
      ...roles.map(({ role, variants }) => `| \`${role}\` | ${variants.map((v) => `\`${v}\``).join(', ')} |`),
      '',
    ]),
    `## Tier 2 — semantic (${tiers[1].count}) — READ THESE`,
    '',
    ...semantics.flatMap((family) =>
      family.groups.flatMap((group) => [
        `### \`${groupPath(family.family, group.group)}\` (${group.tokens.length})`,
        '',
        '| Token | Path | Light | Dark | Aliases |',
        '| --- | --- | --- | --- | --- |',
        ...group.tokens.map(
          (t) =>
            `| \`${t.cssVar}\` | \`${t.path}\` | ${cell(t.light ?? (t.axisOnly ? `no :root value; ${axisText(t)}` : '—'))} | ${
              t.byScheme ? cell(t.dark) : t.light ? '= light' : '—'
            } | ${cell(aliasText(t) + (t.axes.length && !t.axisOnly ? `; retuned by ${axisText(t)}` : ''))} |`,
        ),
        '',
      ]),
    ),
    ...(breakpoints.length
      ? [
          '### Breakpoints (VALUES ONLY — not custom properties)',
          '',
          'A custom property cannot be read in a media query, so none is emitted; write the value in the query.',
          '',
          '| Step | Value |',
          '| --- | --- |',
          ...breakpoints.map((row) => `| \`${renameOf(row.key)?.path ?? row.name}\` | ${cell(row.value)} |`),
          '',
        ]
      : []),
    `## Tier 3 — recipe slots (${tiers[2].count}) — ASSIGN, NEVER READ`,
    '',
    'Components wear a recipe through its generated SCSS mixin. A page restyles every wearer by assigning a slot on',
    '`:root` or a subtree (`.my-form { --al-recipe-form-control-border-radius: 0; }`). Unassigned, each wearer falls',
    `back to the semantic token listed. Full detail: ${url}/tokens.md`,
    '',
    '| Slot | Sets | Mixin | Falls back to |',
    '| --- | --- | --- | --- |',
    ...recipes.flatMap((recipe) =>
      recipe.mixins.flatMap((mixin) =>
        mixin.slots.map(
          (slot) =>
            `| \`${slot.cssVar}\` | \`${slot.property}\`${slot.negate ? ' (negated)' : ''} | \`${mixin.mixin}\` | ${slot.targets
              .map((t) => `\`${t.cssVar}\``)
              .join(', then ')} |`,
        ),
      ),
    ),
    '',
    `## Tier 4 — component tokens (${tiers[3].count})`,
    '',
    '`--al-component-<component>[-<variant>][-<part>]-<property>[-<state>]`, generated from each component\'s stylesheet,',
    'never set by any stylesheet. Set one on `:root`, an ancestor or the element to override that one component. Every',
    `hook is listed under "Component tokens" on its component's page and in ${url}/llms-components.txt; a name not listed`,
    'there does nothing.',
    '',
    `## Tier 1 — primitives (${tiers[0].count}) — EMITTED, NEVER READ`,
    '',
    'Listed so you can recognise them, not use them: `var(--al-primitive-…)` in component or app CSS is a lint error',
    '(`altitude/primitive-ref`). Read the semantic token that aliases the value instead.',
    '',
    '| Ramp | Steps (step value) |',
    '| --- | --- |',
    ...primitives.flatMap((family) =>
      family.ramps.map(
        (ramp) => `| \`${ramp.prefix}\` | ${cell(ramp.steps.map((s) => `${s.step} ${s.value ?? '(not emitted)'}`).join(' · '))} |`,
      ),
    ),
    '',
    `## Legacy v2 names (${legacy.length}) — DO NOT WRITE`,
    '',
    'The bundles still emit these beside their successors until the v3 release, so existing pages keep rendering. New',
    'code must not read or write them (`altitude/legacy-token` fails both). "Use instead" is the successor; `private`',
    'names were primitives (read the semantic role instead); `restructured` names were typography shorthands (wear the',
    'typography recipe); `removed` names have no successor.',
    '',
    '| v2 name | Status | Use instead | Note |',
    '| --- | --- | --- | --- |',
    ...legacy.map(
      (entry) =>
        `| \`${entry.name}\` | ${entry.status} | ${entry.new ? `\`${entry.new}\`` : entry.status === 'private' && entry.path ? `— (now \`${entry.path}\`, never read)` : '—'} | ${cell(entry.note ?? '')} |`,
    ),
  ].join('\n');
}

/**
 * `llms-components.txt` — every element's complete API.
 *
 * The bodies are `componentMarkdown()`, the exact renderer behind each component
 * page and each `.md` URL, so this file cannot say something a page does not.
 */
export async function llmsComponents(context, guidanceEntries = [], { rules = true } = {}) {
  const { site, registry } = context;
  const bodies = await Promise.all(
    registry.components.map((component) => componentMarkdown(component, context, guidanceEntries)),
  );
  return [
    `# ${site.title} — components`,
    '',
    `The COMPLETE API of all ${registry.count} components, generated from the custom elements`,
    `manifest${registry.layer ? 's (`libs/al-web-components/custom-elements.json` and the brand layer\'s own)' : ' (`libs/al-web-components/custom-elements.json`)'}.`,
    'Every attribute, JS-only property, slot, event, CSS part, CSS custom property and public',
    'method this system has is below — with how each property maps onto the Figma set, the',
    'measured accessibility position, and an example rendered from the component\'s own story.',
    '',
    'You must ONLY use the elements, attributes, slots and events listed here. An',
    "attribute missing from a component's table is not a typo away from working — it",
    'does nothing, and an unknown element renders as an inert unknown tag rather than',
    'failing loudly.',
    '',
    ...(rules ? [rulesBlock(context, { self: `${site.url}/llms-components.txt` }), ''] : []),
    componentsIndexMarkdown(context),
    '',
    ...bodies.map((body) => `${body}\n---\n`),
  ].join('\n');
}

/**
 * `llms-a11y.txt` — the measured accessibility position, per component.
 *
 * Read through `a11y.mjs`, which is also what the docs panels render, and which
 * refuses to blur MEASURED and NOT RECORDED: a component with no recorded
 * screen-reader pass says so, and an absent report is reported as absent rather
 * than as a clean bill of health.
 */
export function llmsA11y(context, { rules = true } = {}) {
  const { site, registry } = context;
  const lines = [
    `# ${site.title} — accessibility`,
    '',
    'What has actually been MEASURED, and what has not. Two of the four rows per',
    'component come from axe-core run against the static story-fixture build',
    '(`libs/al-web-components/story-fixture`, every component story rendered with',
    'real Lit); two need a human, and read NOT RECORDED when no human has recorded one.',
    '',
    'You must not read a missing result as a pass, and you must not generate a claim',
    'that a component is accessible from this file — it reports the state of the',
    'measurements, not a certification.',
    '',
    ...(rules ? [rulesBlock(context, { self: `${site.url}/llms-a11y.txt` }), ''] : []),
  ];

  if (!A11Y_REPORT.available) {
    lines.push('## Not measured', '', A11Y_REPORT.reason, '', 'Regenerate with:', '', '```sh', A11Y_REPORT.command ?? '', '```', '');
    return lines.join('\n');
  }

  lines.push(
    '## The run',
    '',
    `- Generated: ${A11Y_REPORT.generated}`,
    `- axe-core: ${A11Y_REPORT.source.axeVersion}`,
    `- Rule tags: ${A11Y_REPORT.source.axeTags.join(', ')}`,
    `- Reported but excluded from the CI gate: ${A11Y_REPORT.source.gateExcludes.join(', ') || 'none'}`,
    `- Stories measured: ${A11Y_REPORT.totals.stories}, errored: ${A11Y_REPORT.totals.storiesErrored}`,
    `- Components measured: ${A11Y_REPORT.totals.componentsMeasured}, clean: ${A11Y_REPORT.totals.componentsClean}`,
    `- Structural violations: ${A11Y_REPORT.totals.structuralViolations}; contrast violations: ${A11Y_REPORT.totals.contrastViolations}`,
    `- Artifact: \`${A11Y_REPORT.artifact}\``,
    '',
    '## Per component',
    '',
  );

  for (const component of registry.components) {
    // The full record, never `component.slug`: a bare slug cannot say which
    // library was measured, and it published 65 of 67 as NOT MEASURED.
    const checks = a11yFor(component);
    lines.push(`### \`<${component.tag}>\``, '');
    if (!checks.measured) {
      lines.push(`NOT MEASURED — ${checks.reason}`, '');
      continue;
    }
    lines.push(
      '| Row | State | Evidence | Detail |',
      '| --- | --- | --- | --- |',
      ...checks.rows.map(
        (row) =>
          `| ${row.label} | ${row.state.toUpperCase()} | ${row.evidence} | ${String(row.detail ?? '—').replace(/\|/g, '\\|')} |`,
      ),
      '',
    );
    const violations = [...checks.violations, ...checks.contrastViolations];
    if (violations.length) {
      lines.push(
        `Open violations (${violations.length}):`,
        '',
        ...violations.map((v) => `- \`${v.id}\` on ${v.nodes} node${v.nodes === 1 ? '' : 's'}`),
        '',
      );
    }
  }

  return lines.join('\n');
}

/**
 * `llms-full.txt` — every artifact concatenated, in reading order.
 *
 * The splits each repeat the rules because each is also fetched on its own, and
 * an agent that fetched only `llms-tokens.txt` must still be told not to invent
 * names.
 */
export async function llmsFull(context, guidanceEntries = []) {
  // The rules block once, at the top (inside llms.txt); every later section
  // omits its copy. It used to appear four times, ~5 KB each.
  const { patterns } = await patternsFor(context);
  return [
    await llmsTxt(context),
    getStartedMarkdown(context),
    llmsTokens(context, { rules: false }),
    await llmsComponents(context, guidanceEntries, { rules: false }),
    llmsA11y(context, { rules: false }),
    await patternsIndexMarkdown(context),
    ...patterns.map((pattern) => patternMarkdown(pattern, context)),
    overviewMarkdown(context),
    tokensMarkdown(context),
    motionMarkdown(context),
    // Maturity and the migration guide sit ahead of the two lookup lists
    // because both change what an agent WRITES rather than what it looks up:
    // maturity says which components are deprecated or un-migrated, and the
    // guide is the v1 vocabulary it must stop emitting. An agent that stops
    // reading early should have met them.
    maturityMarkdown(context),
    migrationMarkdown(context),
    // Icons and Utilities go LAST, and the order is not arbitrary: both are
    // long closed lists (1,512 names, 62 classes) whose value is to be looked
    // up, not read through. An agent that stops early has still read the rules,
    // the tokens, the component APIs and the a11y position.
    iconsMarkdown(context),
    utilitiesMarkdown(context),
  ].join('\n\n---\n\n');
}

/**
 * `status.json` — the status panels as a machine artifact, for one project.
 *
 * Carries the PUBLIC projection of the parity report (`publicParityReport`), so
 * it is subject to the same no-internal-geometry rule the pages are, enforced
 * on the BUILT output by `apps/docs/scripts/check-status-panels.mjs`.
 */
export function statusJson(context) {
  const { site, registry, project } = context;
  return {
    $comment:
      'Generated at build time by apps/docs/src/lib/artifacts.mjs from the Figma parity manifests and the axe report. Every value here is rendered on the corresponding component page; neither is hand-maintained.',
    site: site.url,
    project: {
      id: project.id,
      name: project.name,
      brand: project.brand,
      scoped: registry.scope.scoped,
    },
    generated: new Date().toISOString(),
    parity: {
      available: totalsForProject(project).length > 0,
      failures: PARITY_FAILURES,
      projects: totalsForProject(project),
    },
    accessibility: A11Y_REPORT.available
      ? {
          available: true,
          generated: A11Y_REPORT.generated,
          axeVersion: A11Y_REPORT.source.axeVersion,
          axeTags: A11Y_REPORT.source.axeTags,
          gateExcludes: A11Y_REPORT.source.gateExcludes,
          totals: A11Y_REPORT.totals,
        }
      : { available: false, reason: A11Y_REPORT.reason },
    components: registry.components.map((component) => {
      // The full record — see llmsA11y. The page passes it too, so the two agree.
      const checks = a11yFor(component);
      const codeConnect = codeConnectFor(project.id, component.tag);
      const link = figmaLinkFor(component.tag, project);
      return {
        tag: component.tag,
        slug: component.slug,
        tier: component.tier,
        status: component.status ?? null,
        docs: `${site.url}/components/${component.slug}`,
        markdown: `${site.url}/components/${component.slug}.md`,
        parity: parityForProject(component.tag, project).map((row) => {
          const display = parityDisplay(row);
          const comparison = propertyComparison(row);
          return {
            project: row.project,
            /** The engine's status id — what the parity tooling computed. */
            status: row.status,
            /**
             * What the evidence supports, which can be narrower than `status`:
             * `set-absent` (the mapped set was not found in the file) or
             * `unverified` (drift reported with no confirmed sync to drift from).
             * Otherwise equal to `status`. The docs badge shows this one.
             */
            displayStatus: display.id,
            driftBasis: row.driftBasis,
            figmaObserved: row.figmaObserved && !row.figmaSetAbsent,
            figmaSetName: row.figmaSetName,
            figmaSetFound: row.figmaSetName ? !row.figmaSetAbsent : null,
            figmaNodeId: link ? row.figmaNodeId : null,
            figmaUrl: link?.href ?? null,
            lastSyncDate: row.lastSyncDate,
            contractMismatches: row.contractDiff?.mismatches.length ?? null,
            /**
             * Property-level disagreements against the canvas — the count the
             * page's "N PROPERTY DIFFS" chip shows. `null` = no comparison was
             * possible; `compared: false` = one ran over zero facts, which is
             * NOT a 1:1 result.
             */
            propertyDisagreements:
              comparison.state === 'none'
                ? null
                : {
                    compared: comparison.state === 'compared',
                    count: comparison.count,
                    source: row.disagreementSource,
                    items: (row.disagreements ?? []).map((d) => ({
                      dimension: d.dimension,
                      key: d.key,
                      kind: d.kind,
                      code: d.code ?? null,
                      canvas: d.canvas ?? null,
                    })),
                  },
          };
        }),
        codeConnect: {
          state: codeConnect.state,
          surfaces: codeConnect.surfaces,
          files: codeConnect.files,
          note: codeConnect.reason,
        },
        accessibility: checks.measured
          ? {
              measured: true,
              storyCount: checks.storyCount,
              unmeasuredStories: checks.errored.map((e) => e.id),
              structuralViolations: checks.violations.map((v) => ({ rule: v.id, nodes: v.nodes })),
              contrastViolations: checks.contrastViolations.map((v) => ({
                rule: v.id,
                nodes: v.nodes,
              })),
              rows: checks.rows.map((row) => ({ id: row.id, state: row.state, evidence: row.evidence })),
            }
          : { measured: false, reason: checks.reason },
      };
    }),
  };
}
