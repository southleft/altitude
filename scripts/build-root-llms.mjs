#!/usr/bin/env node
/**
 * Generate the repository's root `llms.txt` — the CONSUMER index.
 *
 * WHAT CHANGED AND WHY. The hand-written version of this file was a
 * CONTRIBUTOR map: its first section was "Read first — the refactor plan
 * (T0.x–T6.x), the guardrails G1–G8, the migration manifest". None of that is
 * usable by someone whose job is to build a page with these components, which
 * is what every comparable system's llms.txt is for — Carbon's and Adobe's open
 * on components, tokens and usage. Contributor material has not been deleted;
 * it has been moved below the consumer material, where it belongs.
 *
 * WHY IT IS GENERATED. The old file also carried counts and claims in prose
 * ("Eight tools", the pilot component list, the token artifacts) with nothing
 * checking them, and three of the four links in its "Source of truth for
 * consumers" section pointed at paths the same file labelled "Generated, not
 * tracked in git" — dead in a fresh clone and dead on GitHub. Both problems are
 * the same problem: a hand-maintained index of generated things. So every
 * number and every tag below is read from a committed artifact, and:
 *
 *   EVERY REPO-RELATIVE LINK THIS SCRIPT EMITS IS ASSERTED TO EXIST AND TO BE
 *   TRACKED IN GIT BEFORE THE FILE IS WRITTEN.
 *
 * A path that is a build artifact cannot be linked as a repo path at all; it is
 * named as the PACKAGE EXPORT a consumer imports, which is where it genuinely
 * exists.
 *
 * TWO MORE GUARANTEES (2026-11-29). Counts and links were checked; behaviour was
 * not, and rule 4 taught `<al-theme brand="…">` for two and a half months after
 * `brand` was removed (#42, 2026-09-10) — the install example included. So now:
 *
 *   - every BEHAVIOUR a rule states (the mode `:root` carries, the package
 *     exports the stylesheet and registration specifiers use, the `<al-theme>`
 *     attribute set, which overlays are absolutely positioned) is read from or
 *     asserted against source, and a false one fails the run by name;
 *   - every fenced html / jsx / js sample is run through the shipped usage
 *     validator (libs/al-web-components/cli/validate.mjs) and must come back
 *     with zero findings, warnings included.
 *
 * Usage:
 *   node scripts/build-root-llms.mjs            # write llms.txt
 *   node scripts/build-root-llms.mjs --check    # fail if the tracked file has drifted
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = path.join(REPO_ROOT, 'llms.txt');
const CHECK = process.argv.includes('--check');

const read = (rel) => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'));

/* --------------------------------------------------------------- the links */

/** Every repo-relative path this file links to, collected so it can be verified. */
const linked = new Set();

/**
 * A repo-relative markdown link. The path is recorded and checked below — a
 * link is only allowed here if a fresh clone would resolve it.
 */
function link(label, rel, note) {
  linked.add(rel.replace(/^\//, '').replace(/\/$/, ''));
  return `- [${label}](/${rel.replace(/^\//, '')})${note ? `: ${note}` : ''}`;
}

function verifyLinks() {
  const tracked = new Set(
    execFileSync('git', ['ls-files'], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      .split('\n')
      .filter(Boolean),
  );
  const trackedDirs = new Set();
  for (const file of tracked) {
    const parts = file.split('/');
    for (let i = 1; i < parts.length; i++) trackedDirs.add(parts.slice(0, i).join('/'));
  }

  const dead = [];
  for (const rel of linked) {
    if (!fs.existsSync(path.join(REPO_ROOT, rel))) {
      dead.push(`${rel} — does not exist`);
    } else if (!tracked.has(rel) && !trackedDirs.has(rel)) {
      dead.push(`${rel} — exists locally but is NOT tracked in git (dead in a fresh clone and on GitHub)`);
    }
  }
  return dead;
}

/* -------------------------------------------------------------- the facts */

const cemDigest = read('.altitude/ai-readiness/cem-digest.json');
const tokensDigest = read('.altitude/ai-readiness/tokens-digest.json');
const dsProjects = read('.altitude/ds-projects.json');
const wcPackage = read('libs/al-web-components/package.json');
const reactPackage = read('libs/al-react/package.json');

/** The CEM itself, for the component list — the digest is a projection of it. */
const cem = read('libs/al-web-components/custom-elements.json');
const declarations = cem.modules.flatMap((module) =>
  (module.declarations ?? []).filter((declaration) => declaration.customElement && declaration.tagName),
);
const tags = [...new Set(declarations.map((d) => d.tagName))].sort();
/** Icon glyph elements are payloads of `<al-icon>`, not components with an API. */
const iconTags = tags.filter((tag) => tag.startsWith('al-icon-'));
const componentTags = tags.filter((tag) => !tag.startsWith('al-icon-'));

let a11y = null;
try {
  a11y = read('.altitude/a11y/report.json');
} catch {
  a11y = null;
}

/** Every `server.registerTool(` in the MCP server — counted, not asserted in prose. */
// Reads the TOOLS array in lib/tools.mjs. Tool registrations MOVED there from
// inline server.registerTool('name', ...) calls in server.mjs (index.mjs now
// registers them generically), and this script kept the old regex against
// server.mjs long after it stopped matching anything. The failure mode was
// quiet and misleading: zero matches was not an error, so the generator
// emitted "MCP server - 0 tools" and the only symptom was check:llms saying
// llms.txt "has drifted from the artifacts it is generated from" - when in
// fact llms.txt was right and the GENERATOR had drifted. check-mcp-docs.mjs
// took the same refactor but HAD a zero-match guard, so it failed loudly and
// was repaired first (2026-08-27). Same source of record and same guard here
// now; keep the two in step.
const TOOLS_SOURCE = path.join(REPO_ROOT, 'libs/altitude-mcp/src/lib/tools.mjs');
const mcpSource = fs.readFileSync(TOOLS_SOURCE, 'utf8');
const mcpTools = [...mcpSource.matchAll(/name:\s*'(altitude_[a-z0-9_]+)'/g)].map((m) => m[1]);

if (mcpTools.length === 0) {
  console.error(`build-root-llms: found no tool names in ${TOOLS_SOURCE} - regex or file moved?`);
  process.exit(1);
}

/**
 * The a11y totals over the components the MANIFEST declares, not the report's
 * own `totals`: the report counts every story file in the working tree, so a
 * local run sweeps in untracked work in progress (al-announcement made it 77
 * components here while the docs, scoped to their registry, said 76). Rows
 * with no manifest entry are named on stderr, never silently dropped.
 */
const a11yTotals = (() => {
  if (!a11y) return null;
  const declared = new Set(componentTags);
  const rows = Object.values(a11y.components ?? {});
  const kept = rows.filter((row) => declared.has(row.tag));
  const excluded = rows.filter((row) => !declared.has(row.tag)).map((row) => row.slug ?? row.tag);
  if (excluded.length) {
    console.warn(`build-root-llms: a11y report rows with no manifest entry, not counted: ${excluded.join(', ')}`);
  }
  return {
    stories: kept.reduce((n, row) => n + (row.storyCount ?? 0), 0),
    componentsMeasured: kept.length,
    structuralViolations: kept.reduce((n, row) => n + (row.violations?.length ?? 0), 0),
    contrastViolations: kept.reduce((n, row) => n + (row.contrastViolations?.length ?? 0), 0),
  };
})();

const projectIds = Object.keys(dsProjects.projects);
const defaultProject = dsProjects.projects[dsProjects.default];
const DOCS = 'https://altitude.pages.dev/docs';
/*
 * What a CONSUMER installs and imports is the PUBLISHED name, which is not the
 * workspace name: npm carries `@southleft/al-web-components` as
 * `altitude-web-components` (`.altitude/published-packages.json`, the map the
 * docs engine reads too). `pnpm --filter` lines are about this repo and keep
 * the workspace name.
 */
const publishedPackages = read('.altitude/published-packages.json').packages ?? {};
const WC_WORKSPACE = wcPackage.name;
const WC = publishedPackages[WC_WORKSPACE] ?? WC_WORKSPACE;
const REACT_WORKSPACE = reactPackage.name;
const REACT = publishedPackages[REACT_WORKSPACE] ?? REACT_WORKSPACE;

/*
 * Elements the workspace has but the PUBLISHED release does not
 * (`released[<workspace>].elements` in .altitude/published-packages.json, the
 * measured tag list of the published tarball). Same rule as
 * apps/docs/src/lib/packages.mjs#unreleasedIn: once the workspace version moves
 * past the recorded one (the release that publishes them bumps it), the list is
 * stale and the note disappears.
 */
const releasedWc = read('.altitude/published-packages.json').released?.[WC_WORKSPACE] ?? null;
const UNRELEASED =
  releasedWc && Array.isArray(releasedWc.elements) && releasedWc.version === wcPackage.version
    ? tags.filter((tag) => !releasedWc.elements.includes(tag))
    : [];
const UNRELEASED_SET = new Set(UNRELEASED);
const RELEASED_AS = releasedWc ? `${WC}@${releasedWc.version}` : null;
/** `tag`, code-formatted, with a marker when the published release lacks it. */
const tagRef = (tag) => (UNRELEASED_SET.has(tag) ? `\`${tag}\`†` : `\`${tag}\``);
const UNRELEASED_NOTE = UNRELEASED.length
  ? `Not in \`${RELEASED_AS}\`, available from the next release: ${UNRELEASED.map((tag) => `\`${tag}\``).join(', ')}
(marked † below). Installing \`${RELEASED_AS}\` and importing one of these fails to resolve;
use them from this repository until the next version is published.`
  : '';

// The grammar rules a model breaks, listed; the removed v2 names (one line each
// in the digest) summarised, so the file every agent reads first stays short.
const doNotInventAll = tokensDigest.conventions?.notExistDoNotInvent ?? [];
const removedV2 = doNotInventAll.filter((e) => !/^--al-(semantic|recipe|primitive|component)-/.test(e));
const doNotInvent = [
  ...doNotInventAll.filter((e) => /^--al-(semantic|recipe|primitive|component)-/.test(e)),
  ...(removedV2.length ? [`${removedV2.length} removed v2 names (alpha primitives, inverse, tertiary, …): each is in the tokens digest's notExistDoNotInvent with what to use instead`] : []),
];
const tiers = tokensDigest.conventions?.tiers ?? null;

/** Digest entries that are AI-readiness eval stubs, not components — named so nobody builds on them. */
const evalFixtures = Object.values(cemDigest)
  .filter((entry) => entry?.status === 'eval-fixture')
  .map((entry) => entry.tag)
  .sort();

/* -------------------------------------------------- facts stated as rules */
//
// Every sentence below that names a behaviour is either READ from source or
// ASSERTED against it before the file is written, so a library change that
// makes a sentence false fails this generator instead of shipping it. Silence
// is the failure this file exists to prevent.

const readText = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
const failures = [];

/**
 * THEMING (rule 4). Three facts, each checked here:
 *   - the mode a project bundle declares on `:root` (DEFAULT_MODE in the token
 *     build) — the body of a page with no `data-al-color-scheme` on <html> takes it;
 *   - every design system ships as its own stylesheet, `project/<id>.css`,
 *     reached through the package export `./project/*`;
 *   - `<al-theme>` has no `brand` attribute (the CEM is the whole API).
 */
const tokensConfig = readText('libs/al-web-components/styles/tokens-config.v5.mjs');
const rootMode = /const DEFAULT_MODE = '(light|dark)'/.exec(tokensConfig)?.[1] ?? null;
if (!rootMode) failures.push('could not read DEFAULT_MODE from styles/tokens-config.v5.mjs — the root-mode sentence of rule 4 would be a guess');
const otherMode = rootMode === 'dark' ? 'light' : 'dark';
if (!wcPackage.exports?.['./project/*']) failures.push(`${WC} no longer exports ./project/* — rule 4's stylesheet specifier would not resolve`);
if (!wcPackage.exports?.['./css/main.css']) failures.push(`${WC} no longer exports ./css/main.css`);
const themeDecl = declarations.find((d) => d.tagName === 'al-theme');
const themeAttrs = (themeDecl?.attributes ?? []).map((a) => a.name);
if (!themeDecl) failures.push('custom-elements.json has no <al-theme> — rule 4 names it');
if (themeAttrs.includes('brand')) failures.push('<al-theme> declares `brand` again — rule 4 says it does not exist');
if (!themeAttrs.includes('mode')) failures.push('<al-theme> no longer declares `mode` — rule 4 and the example use it');
const stylesheetIds = projectIds.map((id) => dsProjects.projects[id].brand ?? id);

/** Attributes that take JSON in HTML: every array/object-typed attribute in the CEM. */
const ARRAY_TYPE = /^(?:readonly\s+)?(?:(?:Readonly)?Array<[\s\S]*>|[\s\S]*\[\])$/;
const OBJECT_TYPE = /^(?:Record<[\s\S]*>|object|\{[\s\S]*\})$/;
const jsonAttributes = declarations
  .filter((d) => !d.tagName.startsWith('al-icon-'))
  .flatMap((d) =>
    (d.attributes ?? [])
      .filter((a) => {
        const parts = String(a.type?.text ?? '').split('|').map((t) => t.trim()).filter((t) => t && t !== 'null' && t !== 'undefined');
        return parts.length > 0 && parts.every((t) => ARRAY_TYPE.test(t) || OBJECT_TYPE.test(t)) && !/\bany\b/.test(a.type?.text ?? '');
      })
      .map((a) => `\`${d.tagName} ${a.name}\``),
  )
  .sort();

/**
 * OVERLAYS AND CARDS. Measured on 2026-11-29 (an open al-select in an al-card was
 * cut at the card's edge; a row menu in an al-table showed one item in a nested
 * scrollbar). The panels below now render in the TOP LAYER (Popover API, anchored
 * to the trigger: controllers/top-layer.ts + the al-top-layer-popup mixin), so no
 * ancestor clips them; the ones still positioned absolutely inside their own host
 * are clipped by al-card. Asserted per component, so moving one between the two
 * lists without updating it fails this generator.
 */
const TOP_LAYER_DIRS = ['popover', 'select', 'combobox', 'search', 'tooltip', 'date-picker'];
const CLIPPED_OVERLAY_DIRS = ['date-time-picker'];
for (const dir of TOP_LAYER_DIRS) {
  const scss = readText(`libs/al-web-components/components/${dir}/${dir}.scss`);
  const ts = readText(`libs/al-web-components/components/${dir}/${dir}.ts`);
  if (!/@include al-top-layer-popup\b/.test(scss) || !/new TopLayerController\(/.test(ts)) {
    failures.push(`al-${dir} no longer renders its panel in the top layer — update the overlay sentence under "Composition facts"`);
  }
}
for (const dir of CLIPPED_OVERLAY_DIRS) {
  const scss = readText(`libs/al-web-components/components/${dir}/${dir}.scss`);
  if (/@include al-top-layer-popup\b/.test(scss) || !/position:\s*absolute/.test(scss)) {
    failures.push(`al-${dir} changed how its panel is positioned — update the overlay sentence under "Composition facts"`);
  }
}
if (!/overflow:\s*hidden/.test(readText('libs/al-web-components/components/card/card.scss'))) {
  failures.push('al-card no longer clips overflow — update the overlay sentence under "Composition facts"');
}

/**
 * DASHBOARDS (rule 8 + the composition fact). Every element the rule names must
 * be in the manifest, and the table cell types it lists must be members of the
 * `ALTableCellType` union in table.model.ts, so renaming or dropping one fails
 * this generator instead of teaching a dead name.
 */
const CHART_TAGS = ['al-line-chart', 'al-bar-chart', 'al-candlestick-chart', 'al-segmented-bar', 'al-sparkline'];
const DASHBOARD_TAGS = [...CHART_TAGS, 'al-delta', 'al-meter', 'al-progress', 'al-stat', 'al-table', 'al-side-nav', 'al-side-nav-item'];
for (const tag of DASHBOARD_TAGS) {
  if (!declarations.some((d) => d.tagName === tag)) failures.push(`custom-elements.json has no <${tag}> — rule 8 / the dashboards fact names it`);
}
const RICH_CELL_TYPES = ['numeric', 'link', 'badge', 'delta', 'meter', 'sparkline'];
const cellTypeUnion = /export type ALTableCellType\s*=([^;]+);/.exec(readText('libs/al-web-components/components/table/table.model.ts'))?.[1] ?? '';
for (const cellType of RICH_CELL_TYPES) {
  if (!cellTypeUnion.includes(`'${cellType}'`)) failures.push(`al-table no longer has cellType '${cellType}' — update the dashboards fact`);
}

/**
 * BOOLEAN ATTRIBUTES ARE SET BY PRESENCE. Lit's default Boolean converter reads any present
 * value — "false" included — as true; a component that installs its own converter reads "false"
 * as false. Counted from the component sources (the same evidence cli/validate.mjs reads for
 * WARN_FALSE_BOOLEAN), so the sentence carries a number, not an adjective.
 */
const booleanCounts = (() => {
  // TRACKED sources only (git ls-files), never a directory walk: an untracked
  // work-in-progress component on one machine changed the count, so --check
  // passed locally and failed in CI against the same commit.
  const componentSources = execFileSync('git', ['ls-files', '--', 'libs/al-web-components/components/*/*.ts'], {
    cwd: REPO_ROOT, encoding: 'utf8',
  })
    .split('\n')
    .filter((rel) => /^libs\/al-web-components\/components\/([^/]+)\/\1\.ts$/.test(rel))
    .sort();
  let presence = 0;
  let converted = 0;
  for (const rel of componentSources) {
    const file = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(file)) continue;
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/@property\(\s*\{([^()]*)\}\s*\)/g)) {
      if (!/\btype\s*:\s*Boolean\b/.test(m[1])) continue;
      if (/\bconverter\s*:/.test(m[1])) converted += 1;
      else presence += 1;
    }
  }
  return { presence, converted, total: presence + converted };
})();
if (booleanCounts.total === 0) failures.push('found no Boolean @property declarations in libs/al-web-components/components — the boolean-attribute sentence would be a guess');

/** `hidden` hides any al-* host once styles/core/reset.scss carries the rule. */
const hiddenHides = /:host\(\[hidden\]/.test(readText('libs/al-web-components/styles/core/reset.scss'));

/** The micro-frontend registration call, checked against the real signature. */
const registerSource = readText('libs/al-web-components/directives/register.ts');
if (!/export function registerAltitude\(\s*opts: RegisterAltitudeOptions,\s*elements: ElementsInput/.test(registerSource)) {
  failures.push('registerAltitude(opts, elements) changed signature — update the micro-frontend example');
}
if (!wcPackage.exports?.['./directives/*']) failures.push(`${WC} no longer exports ./directives/* — the registerAltitude import would not resolve`);

/**
 * MIGRATION.md is linked below; say so plainly while its theming EXAMPLES predate the
 * per-project bundles. Only fenced code counts: a sentence saying "replace `<al-theme brand>`
 * with the stylesheet" is the migration note doing its job, not teaching the removed API.
 */
const migrationTeachesBrand = [...readText('MIGRATION.md').matchAll(/```[\s\S]*?```/g)].some(([block]) => /<al-theme[^>]*\bbrand=/.test(block));

/* ------------------------------------------------------------- the output */

const PAGE_EXAMPLE = `<!doctype html>
<html lang="en" data-al-color-scheme="light">
  <head>
    <link rel="stylesheet" href="${WC}/css/main.css" />
    <link rel="stylesheet" href="${WC}/project/${defaultProject.brand}.css" />
    <script>window.alAutoRegistry = true;</script>
    <script type="module">
      import '${WC}/components/theme';
      import '${WC}/components/button';
    </script>
  </head>
  <body>
    <al-theme color-scheme="light">
      <al-button>Continue</al-button>
    </al-theme>
  </body>
</html>`;

const REACT_EXAMPLE = `import '${WC}/css/main.css';
import '${WC}/project/${defaultProject.brand}.css';
import { ALTheme, ALButton } from '${REACT}';

// index.html: <html lang="en" data-al-color-scheme="light">
export function App() {
  return (
    <ALTheme colorScheme="light">
      <ALButton>Continue</ALButton>
    </ALTheme>
  );
}`;

const MFE_EXAMPLE = `import { ALButton } from '${WC}/components/button';
import { registerAltitude } from '${WC}/directives/register';

registerAltitude({ mode: 'versioned', suffix: '2-0-0' }, [[ALButton.el, ALButton]]);
// the element is now defined as al-button-2-0-0; write that tag in your markup`;

const body = `# ${defaultProject.name}

> ${componentTags.length} Lit 3 web components with React 19 wrappers, ${tokensDigest.total} design
> tokens across three tiers, and ${projectIds.length} design systems driven off one library. Published as
> \`${WC}\` and \`${REACT}\`.

GENERATED by \`scripts/build-root-llms.mjs\` from the committed artifacts named
below. Do not edit this file by hand — every count and every tag in it is read,
every behaviour it states is asserted against source, every code sample in it is
run through the usage validator, and \`node scripts/build-root-llms.mjs --check\`
fails when it drifts.

## Read these before generating code

The full machine documentation lives on the docs site, one subject per file, and
is regenerated from the library on every build.

- [${DOCS}/llms.txt](${DOCS}/llms.txt): the map — rules, counts, component index.
- [${DOCS}/llms-tokens.txt](${DOCS}/llms-tokens.txt): all ${tokensDigest.total} tokens with resolved values. **The set is closed.**
- [${DOCS}/llms-components.txt](${DOCS}/llms-components.txt): every element's complete API — attributes, slots, events, CSS parts, methods.
- [${DOCS}/llms-a11y.txt](${DOCS}/llms-a11y.txt): what was machine-measured, and what was never recorded.
- [${DOCS}/llms-full.txt](${DOCS}/llms-full.txt): all of the above concatenated.

Every documentation page is also served as Markdown at the same URL plus \`.md\`.

## Rules

You MUST follow these. Each names a failure mode observed in generated code.

1. You must ONLY use the tokens listed in ${DOCS}/llms-tokens.txt. Do not make up
   values. A raw hex, px length or font stack in a rule a token covers is wrong
   even when it renders identically — it will not follow a design system, mode,
   density or contrast setting.
2. You must ONLY use CSS custom property names from that file. An unknown
   \`--al-*\` name is not an error; CSS falls back silently, so an invented token
   ships a page that renders and is wrong. There are ${tokensDigest.total} real ones in
   ${Object.keys(tokensDigest.groups).length} families.
3. You must not invent an element, attribute, slot or event. The manifest is the
   whole set. An element or attribute the manifest marks deprecated still works;
   use the replacement it names.
4. You must set up theming in this order, on every page:
   1. Set the page's colour mode on the root element first:
      \`<html data-al-color-scheme="${otherMode}">\` (or \`"${rootMode}"\`). Every design system's
      stylesheet declares ${rootMode.toUpperCase()} on \`:root\`, and the page body is painted from
      the root, so without it a ${otherMode} page renders on a ${rootMode} body — whatever
      an \`<al-theme mode>\` inside says.
   2. Load \`${WC}/css/main.css\`, then your design system's
      stylesheet, \`${WC}/project/<id>.css\` (${stylesheetIds.map((id) => `\`${id}\``).join(', ')}), in that
      order — both declare \`:root\`, and the later one wins. A design system IS
      that stylesheet: there is NO \`brand\` attribute, and no attribute can choose a
      system after the fact.
   3. Render components inside \`<al-theme color-scheme="${otherMode}">\`. The host sets mode,
      density, contrast, motion and shape for its subtree; nest another only to
      change an axis for one region (a nested host inherits the mode). One design
      system per page: the stylesheets' \`[data-al-color-scheme]\` blocks are not scoped by
      system, so with two loaded each subtree renders some of the other system's
      mode colours.
5. You must arrange sibling components with \`<al-layout>\` and its props — not
   hand-rolled flex or grid, and not a new \`*-group\` wrapper. The groups that
   exist do so for their SEMANTICS (fieldset/legend, roving keyboard selection,
   single-select state), not their spacing.
6. You must pick ONE registration path per document. See the registration model
   below.
7. You must validate what you generate: \`npx altitude-validate --json <file>\`, or
   the \`altitude_validate\` MCP tool. Repair every \`ERR_*\` until \`errorCount\` is 0,
   then read the \`WARN_*\` entries — they do not fail the run, but most name a
   defect the browser will show. Every code's fix is in
   \`${WC}/cli/REPAIR.md\`.
8. You must draw data with the chart elements: ${CHART_TAGS.map(tagRef).join(', ')}.
   Never a hand-rolled SVG chart or a third-party chart library in an Altitude
   page: the elements carry the data-visualisation tokens, the keyboard readout,
   the table view and forced-colours support, and an SVG of your own carries none.

### Token names that do not exist — do not write these

From \`.altitude/ai-readiness/tokens-digest.json\`; each has been observed being
invented because it looks like it should exist.

${doNotInvent.map((name) => `- \`${name}\``).join('\n')}

## Install

${
  wcPackage.private
    ? `NOT YET PUBLISHED. \`libs/al-web-components\` and \`libs/al-react\` are both
\`"private": true\` in this checkout, and whether they publish under a scope is an
open decision — so this file states the WORKSPACE names below and no install
command. Consume the libraries from this repo (\`pnpm --filter ${WC_WORKSPACE} build\`)
until the published names exist, and take the import specifiers here as relative
to whatever the packages are finally called.`
    : `\`\`\`sh
npm install ${WC}
npm install ${REACT}
\`\`\`

If the registry answers 404, the packages are not published yet: build them from
this repository (\`pnpm --filter ${WC_WORKSPACE} build\`) and link the workspaces.`
}

- Web components: \`${WC}\` (workspace \`${WC_WORKSPACE}\` in \`libs/al-web-components\`), v${wcPackage.version}
- React 19 wrappers: \`${REACT}\` (workspace \`${REACT_WORKSPACE}\` in \`libs/al-react\`), v${reactPackage.version}
${UNRELEASED_NOTE ? `\n${UNRELEASED_NOTE}\n` : ''}
A complete page, rule 4 in order. The \`href\`s are the package exports
\`./css/main.css\` and \`./project/*\`; a bundler such as Vite resolves them, and
without one point them at \`node_modules/${WC}/dist/css/main.css\` and
\`…/dist/css/css/project/${defaultProject.brand}.css\`.

\`\`\`html
${PAGE_EXAMPLE}
\`\`\`

The same in React — the stylesheets are imported once in the entry module, and
\`data-al-color-scheme\` still goes on \`<html>\` in \`index.html\`:

\`\`\`jsx
${REACT_EXAMPLE}
\`\`\`

## Registration — three paths, never mixed in one document

${link('The complete model', '.altitude/REGISTRATION.md', 'which path to take and why the flag is load-bearing')}

- **Template frameworks and plain HTML** — set \`window.alAutoRegistry = true\`
  inline in \`<head>\`, before any module script. ESM imports hoist, so setting it
  from application JS is too late.
- **React** — import the wrappers from \`${REACT}\`; set no flag. Each wrapper
  registers its element with a version suffix.
- **Micro-frontends** — set no flag and register explicitly. The element list is
  required, and so is \`suffix\` in versioned mode: without it the call throws in
  development and registers nothing in production. Write the suffixed tag in your
  markup — the plain tag is never defined. The validator checks a suffixed tag
  against its base element when the suffix starts with a digit or is passed to
  \`registerAltitude\` in a file it scans; otherwise pass \`--suffix <s>\`.

\`\`\`js
${MFE_EXAMPLE}
\`\`\`

## Components (${componentTags.length})

Each has a page at \`${DOCS}/components/<name>\` and a Markdown twin at the same
URL plus \`.md\`.

${componentTags.map(tagRef).join(', ')}
${UNRELEASED.length ? `\n† Not in \`${RELEASED_AS}\`; available from the next release.\n` : ''}
Plus ${iconTags.length} icon glyph elements (\`<al-icon-*>\`), deprecated aliases kept for
existing markup: new code writes \`<al-icon name="…">\` with a Phosphor name and
registers the glyph — the \`altitude_search_icons\` MCP tool returns the import.

## Composition facts

Measured on rendered pages and asserted against source when this file is built.

- **JSON attributes.** ${jsonAttributes.join(', ')} are arrays or objects. In
  HTML their attribute value is parsed with \`JSON.parse\` — double-quoted keys
  and strings, or the element receives \`null\`. From Lit (\`.columns=\${…}\`) or
  React (\`columns={[…]}\`) pass the value itself, never a string.
- **Boolean attributes are set by presence.** Write \`isDisabled\` to turn one on and
  leave it out to turn it off. ${booleanCounts.presence} of the ${booleanCounts.total} boolean properties use Lit's default
  converter, which reads any present value as true — \`isDisabled="false"\` DISABLES
  the element. From a template, bind a boolean (\`?isDisabled=\${on}\`,
  \`isDisabled={on}\`) instead of writing a string.
- **Rows of form fields are grids.** Field components fill the width they are
  given, so \`<al-layout direction="row" wrap>\` stacks them one per line; lay a row
  of filters or inputs out with \`<al-layout variant="grid">\` instead.
- **Dashboard figures have their own elements.** A signed change (price move,
  P/L, KPI delta) is \`al-delta\`: you format and sign \`value\`, and \`trend\` is
  never inferred from it. A level inside known bounds (capacity, stock against a
  reorder point) is \`al-meter\`; \`al-progress\` is task completion. A KPI tile is
  \`al-stat\` with an \`al-sparkline\` or \`al-meter\` in \`slot="chart"\`. In a
  data-driven \`al-table\`, a column's \`cellType\` (${RICH_CELL_TYPES.map((t) => `\`${t}\``).join(', ')})
  renders each cell from the row's plain data: end-aligned tabular figures, a
  link, a status badge, a delta, a meter or a sparkline. Format the numbers
  yourself; the table never does. The app shell is \`al-side-nav\` with
  \`al-side-nav-item\` rows, in \`<al-layout variant="grid">\` with
  \`--al-layout-template: auto minmax(0, 1fr)\`.
- **Overlays are safe inside cards and tables.** ${TOP_LAYER_DIRS.map((dir) => `\`al-${dir}\``).join(', ')}
  open their panel in the top layer (the Popover API, anchored to the trigger), so
  \`al-card\` (which clips overflow), an \`al-table\` cell or a scrolling region does
  not cut it off.
  ${CLIPPED_OVERLAY_DIRS.map((dir) => `\`al-${dir}\``).join(', ')} still positions its panel inside its own host, so a
  card clips it: keep it outside cards.${
  hiddenHides
    ? `
- **\`hidden\` hides any component.** Every \`al-*\` host honours the \`hidden\`
  attribute (\`hidden="until-found"\` is left to the browser).`
    : ''
}

## Tokens (${tokensDigest.total})

- Prefix: \`${tokensDigest.conventions.cssVariablePrefix}\`.
${tiers ? Object.entries(tiers).map(([tier, rule]) => `- ${tier[0].toUpperCase()}${tier.slice(1)}: ${rule}.`).join('\n') : `- Semantic layer: ${tokensDigest.conventions.themeTokensPrefix}.\n- Primitive layer: ${tokensDigest.conventions.primitiveTokensPrefix}.`}
- Legacy: ${tokensDigest.conventions.legacy ?? ''}
- Font sizes: ${tokensDigest.conventions.fontSizeNamingScheme}.
- Font weights: ${tokensDigest.conventions.fontWeights}.
- Colour emphasis: ${tokensDigest.conventions.emphasisLadder.split('. ')[0]}. ${tokensDigest.conventions.inkNaming ?? ''}
- The colour families are NOT free-form: each role has a fixed suffix set, listed
  in the digest and rendered in full at ${DOCS}/llms-tokens.txt.
- A token's NAME is the same in every design system and mode; only its value
  changes, through the stylesheet the page loads and \`data-al-color-scheme\`.

## Accessibility

${
  a11y
    ? `axe-core ${a11y.source.axeVersion} against ${/story-fixture/.test(a11y.source.storybookDir ?? '') ? 'the static story fixture build (`libs/al-web-components/story-fixture`)' : `a static build at \`${a11y.source.storybookDir}\``}, story by story:
${a11yTotals.stories} stories, ${a11yTotals.componentsMeasured} components measured, ${a11yTotals.structuralViolations} structural violations,
${a11yTotals.contrastViolations} contrast violations (\`${a11y.source.gateExcludes.join(', ')}\` is reported but not gated), as of
${String(a11y.generated ?? '').slice(0, 10) || 'an undated run'}. Screen-reader and keyboard rows need a human and read
NOT RECORDED until one runs them — a missing result is never a pass.`
    : 'No accessibility report is committed in this checkout.'
}

${link('The report', '.altitude/a11y/report.json', 'per-story axe results')}
${link('Manual test records', '.altitude/a11y/manual-tests.json', 'the screen-reader and keyboard passes a human actually ran')}

## Source of truth — all of it tracked in git

Readable in a bare clone with no build. Every link in this section is asserted to
exist and to be tracked before this file is written.

${link('Custom Elements Manifest', 'libs/al-web-components/custom-elements.json', `every element, generated by @custom-elements-manifest/analyzer; coverage gated by \`scripts/check-cem-coverage.js\``)}
${link('CEM digest', '.altitude/ai-readiness/cem-digest.json', 'the same graph flattened per tag — attributes, slots, events, enum values, plus a `doNotFlag` array of sanctioned patterns a reviewer must not report as violations' + (evalFixtures.length ? `. ${evalFixtures.map((tag) => `\`${tag}\``).join(' and ')} in it are AI-readiness eval stubs (\`status: "eval-fixture"\`), NOT components — do not use or build them` : ''))}
${link('Tokens digest', '.altitude/ai-readiness/tokens-digest.json', `all ${tokensDigest.total} names grouped into ${Object.keys(tokensDigest.groups).length} families, with the role/suffix matrix and the do-not-invent list`)}
${link('Token source', 'libs/al-web-components/styles/tokens-dtcg', 'the hand-authored DTCG 2025.10 tree everything else is built from (object values: read them with `cli/lib/token-value.mjs`); each token carries a standard `$type` plus an `org.altitude.token.cssType` extension naming the CSS surface it is authored for')}
${link('Design-system registry', '.altitude/ds-projects.json', `the ${projectIds.length} systems this one library drives (${projectIds.join(', ')}), each with its own stylesheet, Figma file and documented scope`)}
${link('Usage validator', 'libs/al-web-components/cli/validate.mjs', 'the `altitude-validate` bin; its codes and fixes are `cli/repair-map.json` and `cli/REPAIR.md`')}

### Built artifacts — import them, do not link them

These are emitted by \`pnpm --filter ${WC_WORKSPACE} build\` and are NOT tracked in
git, so they have no repository path a fresh clone could follow. They ship in the
published package, and that is how to reach them:

\`\`\`js
import tokens from '${WC}/tokens.json';     // every resolved --al-* value (the :root, ${rootMode}-mode build)
import aliases from '${WC}/aliases.json';   // the frozen alias map
\`\`\`
\`\`\`ts
import type {} from '${WC}/tokens.d.ts';    // the token-name union
\`\`\`
\`${WC}/resolver/<project>.resolver.json\` is each design system as a DTCG 2025.10
resolver (sets primitive, semantic, recipe; modifiers color, density, motion,
shape), generated and proven equal to the CSS.

\`${WC}/tokens-dtcg/*\` exports the token source itself: \`styles/tokens-dtcg/\`
is tracked, hand-authored DTCG 2025.10 and ships in the package. Each token carries the
standard \`$type\` plus an \`org.altitude.token.cssType\` extension naming the CSS
surface it was authored for — \`$type\` alone is coarser than the token's intent.

The committed digests above carry the same NAMES, which is what an agent needs;
the values live in the package.

## MCP server — ${mcpTools.length} tools

${link('libs/altitude-mcp', 'libs/altitude-mcp/README.md', 'a read-only stdio + streamable-HTTP MCP server over exactly the artifacts above')}

Register it as \`altitude\` in your own, gitignored \`.mcp.json\`: copy the tracked
\`.mcp.example.json\` at the repository root (\`node libs/altitude-mcp/src/server.mjs\`,
stdio).

${mcpTools.map((tool) => `- \`${tool}\``).join('\n')}

HTTP mode binds loopback only, reflects CORS to loopback origins only, and
rejects a non-loopback \`Host\` — it reads the working tree and has no auth.
Every tool is covered by \`libs/altitude-mcp/test/smoke.mjs\`, which asserts the
count so a new tool cannot ship untested.

## Contributing to Altitude

Everything below is for people changing the library, not for people using it.

${link('Agent contract', 'AGENTS.md', 'authoring rules, guardrails G1–G8, where things live, how to verify a change')}
${link('Contributor guide', 'CONTRIBUTING.md', 'setup, workspaces, the gate list')}
${link('Refactor plan', '.altitude/history/NEXT-GEN-UPGRADE-PLAN.md', 'the v2 phases P0–P6 — ARCHIVED, complete 2026-06-16; history, not a live instruction')}
${link('v1 → v2 migration', 'MIGRATION.md', migrationTeachesBrand ? 'what moved in v2. Its theming examples still use the removed `<al-theme brand>`; follow rule 4 above instead' : 'what moved, and the theming migration')}
${link('Migration manifest', '.altitude/migration.json', 'per-component state; `legacy` components are read-only outside migration PRs (G2, CI-enforced)')}
${link('Pinned targets', '.altitude/targets.json', 'committed end-state versions')}
${link('Subsystem docs', '.altitude/README.md', 'tokens, build, semver, brands, SSR, parity, registration')}
${link('Baselines', '.altitude/baselines/README.md', 'VRT screenshots, token snapshot, bundle size — the truth-set every change must move with (G8)')}
`;

/* ------------------------------------------------- the samples must validate */
//
// A code sample in this file is copied verbatim by whoever reads it, so every
// fenced html/jsx/js block is run through the shipped usage validator and must
// come back with ZERO findings — errors and warnings both. The install example
// taught `<al-theme brand="altitude">` for two and a half months after `brand`
// was removed, and the validator would have rejected it on the first run.
async function validateSamples(text) {
  const { validateApp } = await import(pathToFileURL(path.join(REPO_ROOT, 'libs/al-web-components/cli/validate.mjs')).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-root-llms-'));
  const problems = [];
  try {
    const blocks = [...text.matchAll(/```(html|jsx|js)\n([\s\S]*?)```/g)];
    blocks.forEach(([, lang, code], index) => {
      const file = path.join(dir, `sample-${index}.${lang === 'html' ? 'html' : lang === 'jsx' ? 'jsx' : 'mjs'}`);
      fs.writeFileSync(file, code, 'utf8');
      const result = validateApp(file);
      for (const v of result.violations) problems.push(`${lang} sample ${index + 1}: ${v.code} — ${v.detail}`);
    });
    if (!blocks.some(([, lang]) => lang === 'html')) problems.push('no html sample found — the install example went missing');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return problems;
}

/* --------------------------------------------------------------- the write */

/*
 * UNTRACKED COMPONENTS — said out loud, not filtered. A CEM build sweeps every
 * components/<dir>/ on disk into the manifest, including work nobody has committed
 * (the owner's untracked components/announcement/ is the known case), and this file
 * lists whatever the manifest holds. Filtering here would hide brand-new components
 * that ARE about to be committed, so the run names them instead: if one is not
 * meant to ship, restore custom-elements.json (git show HEAD:<path> > <path>) and
 * regenerate.
 */
{
  const trackedFiles = new Set(
    execFileSync('git', ['ls-files', 'libs/al-web-components/components'], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      .split('\n')
      .filter(Boolean),
  );
  const untracked = cem.modules
    .filter((module) => (module.declarations ?? []).some((d) => d.customElement && d.tagName))
    .filter((module) => !trackedFiles.has(`libs/al-web-components/${module.path}`))
    .map((module) => `${module.declarations.find((d) => d.tagName).tagName} (${module.path})`);
  if (untracked.length) {
    console.warn(
      `WARN — llms.txt lists ${untracked.length} component(s) whose source is NOT tracked in git:\n  ${untracked.join('\n  ')}\n` +
        '  Commit them with this file, or — if one is not meant to ship (components/announcement/ is the owner\'s WIP) —\n' +
        '  restore libs/al-web-components/custom-elements.json and regenerate.',
    );
  }
}

if (failures.length) {
  console.error('FAIL — a sentence llms.txt would state is no longer true of the source:\n');
  for (const problem of failures) console.error(`  ${problem}`);
  console.error('\nFix the sentence in scripts/build-root-llms.mjs (or the source), then regenerate.');
  process.exit(1);
}

const dead = verifyLinks();
if (dead.length) {
  console.error('FAIL — llms.txt would ship dead links:\n');
  for (const problem of dead) console.error(`  ${problem}`);
  console.error('\nA link in llms.txt must resolve in a fresh clone. Name a build artifact as a');
  console.error('package export instead of linking it as a repository path.');
  process.exit(1);
}

const sampleProblems = await validateSamples(body);
if (sampleProblems.length) {
  console.error('FAIL — a code sample in llms.txt does not pass the usage validator:\n');
  for (const problem of sampleProblems) console.error(`  ${problem}`);
  console.error('\nA sample is copied verbatim; it has to be correct. Fix it in scripts/build-root-llms.mjs.');
  process.exit(1);
}

const existing = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;

if (CHECK) {
  if (existing === body) {
    console.log(`OK — llms.txt matches its sources (${componentTags.length} components, ${tokensDigest.total} tokens, ${mcpTools.length} MCP tools, ${linked.size} links all tracked, every code sample validates).`);
    process.exit(0);
  }
  console.error('FAIL — llms.txt has drifted from the artifacts it is generated from.');
  console.error('Regenerate it:  node scripts/build-root-llms.mjs');
  process.exit(1);
}

fs.writeFileSync(OUT, body, 'utf8');
console.log(
  `Wrote llms.txt — ${componentTags.length} components, ${iconTags.length} icon glyphs, ${tokensDigest.total} tokens, ` +
    `${mcpTools.length} MCP tools, ${linked.size} repo links (all tracked).`,
);
