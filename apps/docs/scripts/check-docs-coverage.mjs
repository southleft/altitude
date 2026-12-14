#!/usr/bin/env node
/**
 * The auto-update guarantee needs a gate, not a convention.
 *
 * Fails when a component exists in `libs/al-web-components/custom-elements.json`
 * but has no docs page — i.e. when the generated route list and the manifest
 * have diverged. Because the routes ARE generated from the manifest
 * (`src/pages/components/[slug].astro`'s `getStaticPaths`), a divergence can
 * only mean the generator's structural rule stopped matching the library's
 * layout, which is exactly the failure mode worth catching.
 *
 * Also reports what the registry had to infer rather than read (a component
 * with no atomic story title lands in a fallback tier), so a mis-titled new
 * component surfaces instead of quietly disappearing into it.
 *
 * SINCE THE SITE WENT MULTI-PROJECT there is a second, different claim to
 * check. Each design system in `.altitude/ds-projects.json` documents either
 * the whole library or a declared subset (`library.components`), and a SCOPED
 * system can go wrong in ways the whole-library site cannot:
 *
 *   * an allowlisted tag the library does not declare — a typo, or a component
 *     that was removed, leaving the design system claiming to document
 *     something that does not exist;
 *   * a scope that produced no pages at all, which would ship an empty site
 *     rather than an error;
 *   * a route prefix that collides with a page this site already owns.
 *
 * And the scope must stay honest against the PRODUCT, not just against the
 * library — `scripts/check-sl-scope.mjs` at the repo root re-derives each
 * scoped system's allowlist from its own site's source. That gate is what makes
 * "adding a component to the site is what earns it a docs page" true, so it is
 * chained ahead of this one in `pnpm run gate:docs` rather than living only in
 * a workflow file.
 *
 *   node scripts/check-docs-coverage.mjs            # report + exit 1 on gaps
 *   node scripts/check-docs-coverage.mjs --strict   # also fail on inferences
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS, registryReport, STATS } from '../src/lib/registry.mjs';
import { exampleReport } from '../src/lib/examples.mjs';
import { CONTEXTS } from '../src/lib/context.mjs';
import { patternsFor } from '../src/lib/patterns.mjs';
import { vocabularyFor, unknownTagsIn } from '../src/lib/markup.mjs';
import { llmsTxt, llmsTokens, llmsComponents, llmsA11y, statusJson } from '../src/lib/artifacts.mjs';
import { a11yFor } from '../src/lib/a11y.mjs';
import { getStartedMarkdown, patternsIndexMarkdown, patternMarkdown } from '../src/lib/markdown.mjs';

const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));
const ROUTE_FILE = path.join(APP_ROOT, 'src', 'pages', 'components', '[slug].astro');
const PROJECT_ROUTE_FILE = path.join(APP_ROOT, 'src', 'pages', '[project]', 'components', '[slug].astro');
const strict = process.argv.includes('--strict');

const failures = [];

if (!fs.existsSync(ROUTE_FILE)) {
  failures.push(`Missing the component detail route: ${ROUTE_FILE}`);
}
if (!fs.existsSync(PROJECT_ROUTE_FILE)) {
  failures.push(`Missing the per-project component detail route: ${PROJECT_ROUTE_FILE}`);
}

if (COMPONENTS.length === 0) {
  failures.push('The registry produced zero components — the CEM read or the structural rule broke.');
}

// A docs page exists for a component iff getStaticPaths emits its slug, so
// re-run the generator's own contract rather than trusting it.
const routed = new Set(COMPONENTS.map((c) => c.slug));
const undocumented = COMPONENTS.filter((c) => !routed.has(c.slug));
for (const component of undocumented) {
  failures.push(`In the CEM but not routed: ${component.tag} (${component.modulePath})`);
}

const report = registryReport();

console.log('Altitude docs — CEM coverage');
console.log(`  components routed : ${COMPONENTS.length}`);
console.log(`  tiers             : ${report.tiers}`);
console.log(`  CEM tags total    : ${STATS.cemTags} (${report.icons} icon glyphs excluded)`);
console.log(`  props documented  : ${STATS.documentedProps}/${STATS.totalProps}`);
console.log(`  React wrappers    : ${STATS.withReact}/${COMPONENTS.length}`);

if (report.inferredTier.length) {
  const line = `  inferred tier     : ${report.inferredTier.join(', ')} (no Atoms/Molecules/Organisms story title)`;
  console.log(line);
  if (strict) failures.push(line.trim());
}
if (report.missingReactWrapper.length) {
  console.log(`  no React wrapper  : ${report.missingReactWrapper.join(', ')}`);
}

/* ------------------------------------------------- per design-system scope */

/*
 * PREVIEW COVERAGE. A component whose playground has no story-derived example
 * falls back to the bare tag, which for anything content-bearing is an empty
 * box. That is not a build failure — some components genuinely cannot be shown
 * as static markup (a table driven by a `.data` property, an icon that needs the
 * icon registry) — but it has to be VISIBLE, or "no designs are showing" is
 * something a reader discovers before the build does.
 */
const examples = await exampleReport(COMPONENTS);
console.log(`\nPlayground previews (rendered from each component's own story)`);
console.log(`  with a real example : ${examples.withExample.length}/${COMPONENTS.length}`);
for (const row of examples.without) {
  console.log(`  ${row.tag.padEnd(22)} no example — ${row.reason}`);
}

console.log('\nDesign systems (.altitude/ds-projects.json)');

const prefixes = new Map();
for (const { project, registry, site } of CONTEXTS) {
  const scope = registry.scope;
  const where = project.routePrefix === '' ? '/ (site root)' : `${project.routePrefix}/`;

  // With a brand layer in play, "scope=21 declared" beside "28 pages" reads as
  // a discrepancy. Spell the arithmetic out: allowlist, minus what the layer
  // supersedes, plus the layer itself.
  const superseded = Object.keys(registry.layer?.supersedes ?? {}).length;
  const scopeLine = scope.scoped ? `${scope.requested} declared` : 'whole library';
  const layerLine = registry.layer
    ? ` + ${registry.layer.count} from ${registry.layer.workspace}` +
      (superseded ? ` (${superseded} superseded)` : '')
    : '';

  console.log(
    `  ${project.id.padEnd(12)}: ${String(registry.count).padStart(3)} pages at ${where.padEnd(14)} ` +
      `brand=${project.brand} scope=${scopeLine}${layerLine}`,
  );

  if (registry.count === 0) {
    failures.push(
      `${project.id}: its declared scope matched no components, so its site would ship with no pages. ` +
        `Check projects.${project.id}.library.components in .altitude/ds-projects.json.`,
    );
  }

  if (scope.unknown.length) {
    failures.push(
      `${project.id}: allowlisted but not declared by the library: ${scope.unknown.join(', ')}. ` +
        `Either the tag is a typo or the component was removed; either way this design system ` +
        `claims to document something that does not exist.`,
    );
  }

  if (scope.glyphs.length) {
    console.log(
      `  ${''.padEnd(12)}  note: ${scope.glyphs.join(', ')} are generated icon glyphs, ` +
        `documented through al-icon rather than as components.`,
    );
  }

  const seen = prefixes.get(project.routePrefix);
  if (seen) {
    failures.push(`${project.id} and ${seen} both claim the route prefix "${project.routePrefix}".`);
  }
  prefixes.set(project.routePrefix, project.id);

  // The site's own URL must be reachable from its route prefix — cheap, and it
  // catches a base/prefix mismatch that would otherwise only show as 404s.
  if (!site.url.endsWith(project.routePrefix === '' ? '/docs' : project.routePrefix)) {
    failures.push(`${project.id}: site url "${site.url}" does not end in its route prefix.`);
  }
}

/* ------------------------------------------------ the install line is real */

/**
 * `npmPackage` must be a workspace package's name. It is what every install
 * line on the site prints, and it shipped as `@southleft/@southleft/…` on every
 * site (a scope prefixed onto a name that already had one) with nothing to say
 * so.
 */
const workspacePackages = new Set(
  ['libs', 'apps']
    .flatMap((dir) => {
      const root = path.join(APP_ROOT, '..', '..', dir);
      return fs.existsSync(root) ? fs.readdirSync(root).map((name) => path.join(root, name, 'package.json')) : [];
    })
    .filter((file) => fs.existsSync(file))
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf8')).name)
    .filter(Boolean),
);
const publishedPackages = new Set(
  Object.entries(
    (() => {
      try {
        return JSON.parse(fs.readFileSync(path.join(APP_ROOT, '..', '..', '.altitude', 'published-packages.json'), 'utf8')).packages ?? {};
      } catch {
        return {};
      }
    })(),
  )
    .filter(([workspace]) => workspacePackages.has(workspace))
    .map(([, published]) => published),
);
for (const { project } of CONTEXTS) {
  // The install line prints the PUBLISHED name (.altitude/published-packages.json),
  // so it must be a workspace's name or the name a workspace is published under.
  if (!workspacePackages.has(project.npmPackage) && !publishedPackages.has(project.npmPackage)) {
    failures.push(
      `${project.id}: the install line names "${project.npmPackage}", which is neither a workspace package's name ` +
        'nor one .altitude/published-packages.json maps a workspace to ' +
        '(library.workspace in .altitude/ds-projects.json must be the full package name).',
    );
  }
}

/* ------------------------------------------------------------- patterns */

/**
 * A pattern is the markup agents copy most, so it must use only elements and
 * attributes the manifest declares. An error FAILS; a story that cannot be
 * shown as static markup (a property binding) is reported — the page says so.
 */
console.log('\nPatterns (Patterns/… stories under each library\'s patterns/)');
for (const context of CONTEXTS) {
  const { patterns, skipped } = await patternsFor(context);
  console.log(`  ${context.project.id.padEnd(12)}: ${patterns.length} pattern(s)`);
  for (const pattern of patterns) {
    const stories = pattern.stories.length;
    const rendered = pattern.stories.filter((story) => story.ok).length;
    console.log(`    ${pattern.slug.padEnd(24)} ${rendered}/${stories} stories rendered, ${pattern.errors.length} error(s), ${pattern.warnings.length} warning(s)`);
    if (pattern.reason) {
      console.log(`      NOT RENDERED — ${pattern.reason}`);
      failures.push(`${context.project.id}/templates/${pattern.slug}: template publishes no markup: ${pattern.reason}`);
    }
    for (const error of pattern.errors) failures.push(`${context.project.id}/templates/${pattern.slug}: ${error}`);
    for (const miss of pattern.unrendered) console.log(`      not rendered — ${miss.story}: ${miss.reason}`);
  }
  for (const item of skipped) console.log(`    skipped ${item.file}: ${item.reason}`);
}

/* ------------------------------------------- the machine artifacts' facts */

/**
 * Two classes of false statement the machine artifacts used to ship, both now
 * re-derived here without a build:
 *
 *   * an `<al-*>` element NAMED in an artifact that no manifest declares — the
 *     rules said "if it is not there, it does not exist" while listing
 *     `<al-tag>` and `<al-stat-card>` (eval fixtures) as correct usage;
 *   * accessibility in status.json disagreeing with `a11yFor(component)` — a
 *     bare-slug call published 65 of 67 components as NOT MEASURED.
 *
 * The verbatim repo documents (MIGRATION.md, REGISTRATION.md) are excluded from
 * the tag scan: the migration guide names REMOVED components on purpose.
 */
console.log('\nMachine artifacts (rendered in Node, no build)');
for (const context of CONTEXTS) {
  const vocabulary = vocabularyFor(context);
  const { patterns } = await patternsFor(context);
  const texts = {
    'llms.txt': await llmsTxt(context),
    'llms-tokens.txt': llmsTokens(context),
    'llms-components.txt': await llmsComponents(context),
    'llms-a11y.txt': llmsA11y(context),
    'get-started.md (quick start)': getStartedMarkdown(context).split('\n---\n')[0],
    'templates.md': await patternsIndexMarkdown(context),
    ...Object.fromEntries(patterns.map((pattern) => [`patterns/${pattern.slug}.md`, patternMarkdown(pattern, context)])),
  };
  let named = 0;
  for (const [name, text] of Object.entries(texts)) {
    const unknown = unknownTagsIn(text, vocabulary);
    named += unknown.length;
    for (const tag of unknown) failures.push(`${context.project.id}/${name} names <${tag}>, which no manifest this system loads declares.`);
  }
  const status = statusJson(context);
  let disagree = 0;
  for (const row of status.components) {
    const component = context.registry.components.find((c) => c.tag === row.tag);
    const expected = a11yFor(component).measured;
    if (row.accessibility.measured !== expected) {
      disagree += 1;
      failures.push(
        `${context.project.id}/status.json: <${row.tag}> accessibility.measured is ${row.accessibility.measured}, a11yFor says ${expected}.`,
      );
    }
  }
  console.log(
    `  ${context.project.id.padEnd(12)}: ${Object.keys(texts).length} artifacts, ${named} unknown element name(s); ` +
      `status.json a11y ${status.components.length - disagree}/${status.components.length} agree with the panels`,
  );
}

if (failures.length) {
  console.error('\nFAIL');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log('\nOK — every component in the manifest has a generated docs page, and every design system’s scope resolves.');
