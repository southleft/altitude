#!/usr/bin/env node
/**
 * The status panels need a gate, for the same reason the CEM coverage does.
 *
 * `check-docs-coverage.mjs` (its sibling) proves every component in the
 * manifest has a page. This proves the two STATUS panels on that page are
 * honest, which is a different claim and fails in different ways:
 *
 *   1. NO LEAKS. The parity engine's full report embeds an `aiPrompt` per
 *      component naming the Figma FILE KEY, the component's NODE ID, every
 *      `scripts/figma-*` path and the `.claude/skills` path. `publicParityReport()`
 *      is an allowlist that drops all of it — but an allowlist is a promise, and
 *      this checks the BUILT OUTPUT, so a future field that reintroduces one of
 *      those strings fails here rather than shipping to altitude.pages.dev.
 *
 *   2. NO SILENT SUCCESS. The Storybook parity path swallows every error
 *      (`parity-emitter.mjs:92-95` warns and returns null; `figma-parity.tsx:57-59`
 *      catches to null), so a broken report renders as no badge, which is
 *      indistinguishable from "everything is in sync". A page that cannot get
 *      parity or accessibility data must SAY so, and this asserts the panels
 *      rendered one of their two honest shapes — data, or a stated reason.
 *
 *   3. THE NUMBERS ARE GENERATED. Every panel value must be traceable to the
 *      artifact it came from. This re-reads the parity report and the axe
 *      report and checks the built pages agree with them, so a hand-typed
 *      status or count cannot survive.
 *
 *   4. EVERY DESIGN SYSTEM, NOT JUST THE ONE AT THE ROOT. The site now builds
 *      one documentation site per project in `.altitude/ds-projects.json`, each
 *      scoped to its own components and showing its own parity rows. All four
 *      claims above are checked per project, against that project's own pages —
 *      otherwise a scoped site could ship blank panels and the gate at the root
 *      would still pass.
 *
 *   5. THE MACHINE ARTIFACTS SAY WHAT THE PAGES SAY (2026-11-29). Each check
 *      below would have caught a false fact the site actually shipped:
 *        - status.json and llms-a11y.txt accessibility, re-derived with the full
 *          component record (a bare-slug call published 65 of 67 components as
 *          NOT MEASURED while the pages said measured);
 *        - status.json parity rows against the engine, including the node id and
 *          the property-disagreement count the page's chip shows;
 *        - every `<al-*>` element NAMED in an llms*.txt exists in a manifest
 *          (the rules listed two eval fixtures as correct usage);
 *        - the panel never claims "1:1" over zero compared facts, nor an
 *          observed Figma side or a deep link for a set the file does not have;
 *        - every in-site href the site's own chrome writes resolves to a built
 *          file (a dead Storybook link sat in the overview footer).
 *
 *   node apps/docs/scripts/check-status-panels.mjs [--dist <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PARITY_PROJECTS,
  PARITY_AVAILABLE,
  PARITY_FAILURES,
  parityForProject,
  parityDisplay,
  propertyComparison,
  figmaLinkFor,
} from '../src/lib/parity.mjs';
import { A11Y_REPORT, a11yFor } from '../src/lib/a11y.mjs';
import { CONTEXTS } from '../src/lib/context.mjs';
import { exampleFor } from '../src/lib/examples.mjs';
import { patternsFor } from '../src/lib/patterns.mjs';
import { vocabularyFor, unknownTagsIn } from '../src/lib/markup.mjs';
import { migrationMarkdown } from '../src/lib/markdown.mjs';
import { registrationSource } from '../src/lib/registration.mjs';
import { base } from '../src/lib/site.mjs';

const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));
const argOf = (flag) => {
  const i = process.argv.indexOf(flag);
  return i > -1 ? process.argv[i + 1] : null;
};
const DIST = path.resolve(argOf('--dist') ?? path.join(APP_ROOT, '..', '..', 'dist', 'docs'));

const failures = [];
const notes = [];

/* ------------------------------------------------------- 1. leak patterns */

/**
 * Strings that are internal tooling geometry, not documentation. Each is
 * derived from the live config rather than typed, so rotating a Figma file key
 * in `.altitude/ds-projects.json` keeps this gate correct.
 */
const registry = JSON.parse(
  fs.readFileSync(path.join(APP_ROOT, '..', '..', '.altitude', 'ds-projects.json'), 'utf8'),
);
/**
 * A component page now ships a deliberate "Open in Figma" deep link beside its
 * title (owner decision 2026-08-31), so a REGISTERED project's own file key and
 * `figma.com/design/` are no longer leaks — they are the feature. Everything
 * else this scan ever caught is still a leak, and the two that matter most are
 * the ones that would be easiest to lose track of:
 *
 *   * DECOY file keys stay forbidden. Publishing one would send a reader (or an
 *     agent reading the site) into the wrong file — the exact failure
 *     `.altitude/ds-projects.json` records decoys to prevent.
 *   * The repo's own ops/scripts/skill PATHS stay forbidden. They are internal
 *     layout, useless to a reader and a standing invitation to fetch them.
 *
 * `aiPrompt` also stays out: it is an agent instruction, not documentation.
 */
const leakPatterns = [
  ...Object.values(registry.projects).flatMap((project) => [
    ...(project.figma.decoys ?? []).map((d) => ({ what: `decoy file key (${d.fileName})`, needle: d.fileKey })),
    { what: `ops directory for ${project.id}`, needle: project.paths.opsDir },
    { what: `figma scripts dir for ${project.id}`, needle: project.prompts.atomsScriptsDir },
    { what: `parity scripts dir for ${project.id}`, needle: project.prompts.parityScriptsDir },
    { what: `skill path for ${project.id}`, needle: project.prompts.skillPath },
    // A skill NAME is as internal as its path: "(altitude-figma-sync:
    // NOT_COMPONENTS)" in an exclusion reason told a reader nothing.
    { what: `skill name for ${project.id}`, needle: project.prompts.skillName },
  ]),
  { what: 'the AI reconciliation prompt field', needle: 'aiPrompt' },
  { what: 'the MCP package path', needle: 'libs/altitude-mcp/' },
].filter((pattern, i, all) => pattern.needle && all.findIndex((other) => other.needle === pattern.needle) === i);

/**
 * The leak scan covers the WHOLE published output, not only the component
 * pages: `status.json`, `llms-full.txt` and the Markdown twins carry the same
 * parity projection, so a field that leaked would leak there first.
 */
const PUBLISHED = new Set(['.html', '.json', '.txt', '.md', '.xml']);
const walk = (dir, out = []) => {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (PUBLISHED.has(path.extname(entry.name))) out.push(full);
  }
  return out;
};

const published = walk(DIST);
if (published.length === 0) {
  failures.push(
    `No built output at ${DIST}. Run \`pnpm --filter al-app-docs build\` before this gate.`,
  );
} else {
  let leaks = 0;
  for (const file of published) {
    const text = fs.readFileSync(file, 'utf8');
    for (const { what, needle } of leakPatterns) {
      if (needle && text.includes(needle)) {
        failures.push(`${path.relative(DIST, file)} ships ${what}: "${needle}"`);
        leaks += 1;
      }
    }
  }
  notes.push(
    `  files scanned     : ${published.length} published files, ${leakPatterns.length} leak patterns, ${leaks} hit(s)`,
  );
}

/* ------------------------- 2. per design system: panels rendered, and agree */

for (const { project, registry: scoped } of CONTEXTS) {
  const pagesDir = path.join(DIST, ...project.routePrefix.split('/').filter(Boolean), 'components');
  if (!fs.existsSync(pagesDir)) {
    failures.push(`${project.id}: no built component pages at ${path.relative(DIST, pagesDir)}.`);
    continue;
  }

  let panelsPresent = 0;
  let checksPresent = 0;
  let statusesChecked = 0;
  let foreignRows = 0;

  for (const component of scoped.components) {
    const file = path.join(pagesDir, `${component.slug}.html`);
    const alt = path.join(pagesDir, component.slug, 'index.html');
    const target = fs.existsSync(file) ? file : fs.existsSync(alt) ? alt : null;
    if (!target) {
      failures.push(
        `${project.id}/${component.tag}: no built page (looked for ${path.relative(DIST, file)}).`,
      );
      continue;
    }
    const html = fs.readFileSync(target, 'utf8');

    // The parity panel rendered EITHER data or a stated reason — never nothing.
    const hasParity = html.includes('data-parity-panel');
    const hasParityReason = html.includes('data-parity-unavailable') || html.includes('data-parity-untracked');
    if (!hasParity && !hasParityReason) {
      failures.push(
        `${project.id}/${component.tag}: neither a parity panel nor a stated reason for its absence.`,
      );
    }
    if (hasParity) panelsPresent += 1;

    // Same contract for the accessibility panel.
    const hasChecks = html.includes('data-a11y-panel');
    const hasChecksReason =
      html.includes('data-a11y-unavailable') || html.includes('data-a11y-unmeasured');
    if (!hasChecks && !hasChecksReason) {
      failures.push(
        `${project.id}/${component.tag}: neither an accessibility panel nor a stated reason for its absence.`,
      );
    }
    if (hasChecks) checksPresent += 1;

    // Every status the page shows must be the status the engine computes for
    // THIS project's site — and no other project's row may appear on it.
    for (const row of parityForProject(component.tag, project)) {
      if (!html.includes(`data-parity-status="${row.status}"`)) {
        failures.push(
          `${project.id}/${component.tag}: the engine reports "${row.status}" for ${row.project}, and the page does not render it.`,
        );
      }
      // The BADGE may claim only what the evidence supports (parityDisplay).
      const display = parityDisplay(row);
      if (!html.includes(`data-parity-display="${display.id}"`)) {
        failures.push(`${project.id}/${component.tag}: the panel should read "${display.label}" (${display.id}) and does not.`);
      }
      // "1:1" only over a comparison that compared something, on a set that exists.
      const comparison = propertyComparison(row);
      const mayClaimOneToOne = comparison.state === 'compared' && comparison.count === 0 && !row.figmaSetAbsent;
      if (html.includes('1:1 ON EVERY PROPERTY') && !mayClaimOneToOne) {
        failures.push(`${project.id}/${component.tag}: claims "1:1 ON EVERY PROPERTY" without a comparison that compared anything.`);
      }
      if (row.figmaSetAbsent) {
        if (html.includes('data-parity-observed="true"')) {
          failures.push(`${project.id}/${component.tag}: reports the Figma side OBSERVED for a set the file does not contain.`);
        }
        // The chip ELEMENT, not the class name: in some builds the stylesheet
        // defining `.chip-tag--figma` is inlined into the page.
        if (/class="[^"]*\bchip-tag--figma\b[^"]*"/.test(html)) {
          failures.push(`${project.id}/${component.tag}: deep-links into Figma for a set the file does not contain.`);
        }
      }
      statusesChecked += 1;
    }
    // Every site, the default one included: since 2026-09-11 no site is an
    // umbrella — each shows only the Figma status of the system it documents.
    for (const other of CONTEXTS) {
      if (other.project.id === project.id) continue;
      if (html.includes(`data-parity-project="${other.project.id}"`)) {
        failures.push(
          `${project.id}/${component.tag}: renders ${other.project.id}'s parity row — a site must show only its own design system's Figma status.`,
        );
        foreignRows += 1;
      }
    }

    // And every contrast violation count must match the axe report.
    //
    // Pass the FULL component record, not a bare slug. a11yFor accepts both, but
    // a bare slug carries no `libraryRoot`, so `fromMeasuredLibrary()` reads
    // false and the lookup silently degrades to the DOCS report while the page
    // itself — which passes the whole record — reads the STORYBOOK one. The two
    // surfaces then disagree and the gate blames the page for the mismatch it
    // introduced. a11y.mjs calls this out at its own `a11yFor` doc comment:
    // accepting a bare slug exists so a stale call site degrades instead of
    // throwing, and this was the stale call site.
    //
    // Latent until 2026-08-31: it only surfaces when the two reports disagree
    // about a component. The v2 restyle made altitude/al-header CLEAN in the
    // Storybook report while the docs report (2026-08-23) still recorded one
    // contrast violation, and the gate failed an improvement.
    const checks = a11yFor(component);
    if (checks.measured) {
      const expected = checks.contrastViolations.length ? 'violations' : 'clean';
      if (!html.includes(`data-a11y-contrast="${expected}"`)) {
        failures.push(
          `${project.id}/${component.tag}: axe reports ${checks.contrastViolations.length} contrast rule(s) failing; the page does not render the matching state.`,
        );
      }
    }

    // BOTH halves of the theming contract must be on the page, and they fail
    // differently. The stylesheet is what makes the page this design system;
    // the `data-al-project` host is what makes it win — main.css is bundled
    // last by Astro, so on `:root` it would beat the link, and only a nearer
    // ancestor declaring the same properties resolves ahead of it. Miss either
    // and every preview renders the base bundle while the page still looks
    // fine, which is the failure this check exists to make loud.
    if (!html.includes(`/project/${project.id}.css`)) {
      failures.push(
        `${project.id}/${component.tag}: no link to project/${project.id}.css — its previews would render under the base bundle, not this design system.`,
      );
    }
    if (!html.includes(`<al-theme data-al-project="${project.id}"`)) {
      failures.push(
        `${project.id}/${component.tag}: no <al-theme data-al-project="${project.id}"> host — the linked bundle would lose to main.css on :root.`,
      );
    }
  }

  notes.push(
    `  ${project.id.padEnd(12)}: ${panelsPresent}/${scoped.count} parity, ${checksPresent}/${scoped.count} a11y, ` +
      `${statusesChecked} status(es) verified, ${foreignRows} foreign row(s), bundle=project/${project.id}.css`,
  );
}

/* ------------------------------ 4. the machine artifacts agree with pages */

const siteDir = (project) => path.join(DIST, ...project.routePrefix.split('/').filter(Boolean));
const readBuilt = (project, name) => {
  const file = path.join(siteDir(project), name);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
};

for (const context of CONTEXTS) {
  const { project, registry: scoped } = context;

  // status.json — accessibility and parity, row by row.
  const statusText = readBuilt(project, 'status.json');
  if (!statusText) {
    failures.push(`${project.id}: no built status.json.`);
  } else {
    const status = JSON.parse(statusText);
    let rows = 0;
    for (const component of scoped.components) {
      const built = status.components.find((c) => c.tag === component.tag);
      if (!built) {
        failures.push(`${project.id}/status.json: no row for <${component.tag}>.`);
        continue;
      }
      rows += 1;
      const checks = a11yFor(component);
      if (built.accessibility?.measured !== checks.measured) {
        failures.push(
          `${project.id}/status.json: <${component.tag}> accessibility.measured=${built.accessibility?.measured}, the panel's a11yFor says ${checks.measured}.`,
        );
      }
      for (const row of parityForProject(component.tag, project)) {
        const out = (built.parity ?? []).find((p) => p.project === row.project);
        if (!out) {
          failures.push(`${project.id}/status.json: <${component.tag}> has no parity row for ${row.project}.`);
          continue;
        }
        const display = parityDisplay(row);
        const comparison = propertyComparison(row);
        const link = figmaLinkFor(component.tag, project);
        const expected = {
          status: row.status,
          displayStatus: display.id,
          figmaNodeId: link ? row.figmaNodeId : null,
          disagreements: comparison.state === 'none' ? null : comparison.count,
        };
        const actual = {
          status: out.status,
          displayStatus: out.displayStatus,
          figmaNodeId: out.figmaNodeId ?? null,
          disagreements: out.propertyDisagreements ? out.propertyDisagreements.count : null,
        };
        for (const key of Object.keys(expected)) {
          if (expected[key] !== actual[key]) {
            failures.push(
              `${project.id}/status.json: <${component.tag}> parity.${key} is ${JSON.stringify(actual[key])}, the engine says ${JSON.stringify(expected[key])}.`,
            );
          }
        }
      }
    }
    notes.push(`  ${project.id.padEnd(12)}: status.json ${rows}/${scoped.count} rows re-derived (a11y + parity)`);
  }

  // llms-a11y.txt — "NOT MEASURED" exactly where a11yFor says so.
  const a11yText = readBuilt(project, 'llms-a11y.txt');
  if (!a11yText) {
    failures.push(`${project.id}: no built llms-a11y.txt.`);
  } else {
    const sections = a11yText.split(/^### /m);
    for (const component of scoped.components) {
      const section = sections.find((chunk) => chunk.startsWith(`\`<${component.tag}>\``));
      if (!section) {
        failures.push(`${project.id}/llms-a11y.txt: no section for <${component.tag}>.`);
        continue;
      }
      const saysUnmeasured = /^NOT MEASURED/m.test(section);
      if (saysUnmeasured === a11yFor(component).measured) {
        failures.push(
          `${project.id}/llms-a11y.txt: <${component.tag}> reads ${saysUnmeasured ? 'NOT MEASURED' : 'measured'}; the panel says the opposite.`,
        );
      }
    }
  }

  // Every <al-*> element NAMED in an llms*.txt exists. The repo's verbatim
  // guides are excluded — the migration guide names REMOVED components on purpose.
  const vocabulary = vocabularyFor(context);
  const verbatim = [migrationMarkdown(context), registrationSource()];
  for (const name of ['llms.txt', 'llms-tokens.txt', 'llms-components.txt', 'llms-a11y.txt', 'llms-full.txt']) {
    let text = readBuilt(project, name);
    if (text === null) {
      failures.push(`${project.id}: no built ${name}.`);
      continue;
    }
    for (const doc of verbatim) text = text.split(doc).join('');
    for (const tag of unknownTagsIn(text, vocabulary)) {
      failures.push(`${project.id}/${name} names <${tag}>, which no manifest this system loads declares.`);
    }
  }
}

/* ----------------------------- 5. every in-site href the chrome writes resolves */

/**
 * Hrefs a page's OWN chrome and panels write must land on a built file. Hrefs
 * inside a preview are the story's (a header story links `/work`), so they are
 * subtracted first — they are the library's example content, not this site's
 * navigation, and are reported by the coverage gate instead.
 */
/**
 * A root-relative href is checked against the PUBLISHED ROOT, not only the
 * docs: `/docs/…` must be a file in this build, and any other root path must be
 * either a file another app published beside it (`dist/<app>/…`) or a rule in
 * `pages-root/_redirects`. The dead footer link was `/storybook/web-components`
 * — outside the docs base, so a docs-only check would have waved it through.
 */
const PUBLISHED_ROOT = path.dirname(DIST);
const REDIRECTS = (() => {
  try {
    return new Set(
      fs
        .readFileSync(path.join(APP_ROOT, '..', '..', 'pages-root', '_redirects'), 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'))
        .map((line) => line.split(/\s+/)[0]),
    );
  } catch {
    return new Set();
  }
})();
const existsAsPage = (root, rel) => {
  const target = path.join(root, ...rel.split('/').filter(Boolean));
  return (
    (rel.replace(/\/$/, '') === '' && fs.existsSync(path.join(root, 'index.html'))) ||
    (fs.existsSync(target) && fs.statSync(target).isFile()) ||
    fs.existsSync(path.join(target, 'index.html')) ||
    fs.existsSync(`${target}.html`)
  );
};
const resolvesInDist = (href) => {
  const clean = decodeURI(href.split('#')[0].split('?')[0]);
  if (!clean.startsWith('/') || clean.startsWith('//')) return true; // relative or protocol-relative
  if (clean.startsWith(`${base}/`) || clean === base) return existsAsPage(DIST, clean.slice(base.length).replace(/^\//, ''));
  return REDIRECTS.has(clean) || existsAsPage(PUBLISHED_ROOT, clean.replace(/^\//, ''));
};
const withBase = (markup) => String(markup ?? '').replace(/(src|href|srcset)="\/(?!\/)/g, (_m, attr) => `${attr}="${base}/`);
const hrefsIn = (markup) => [...String(markup ?? '').matchAll(/\shref="([^"]*)"/g)].map((m) => m[1]);

let hrefsChecked = 0;
let hrefsDead = 0;
for (const context of CONTEXTS) {
  const { project, registry: scoped } = context;
  const previewHrefs = new Map();
  for (const component of scoped.components) {
    const example = await exampleFor(component);
    previewHrefs.set(`components/${component.slug}`, new Set(hrefsIn(withBase(example?.html))));
  }
  const { patterns } = await patternsFor(context);
  for (const pattern of patterns) {
    previewHrefs.set(`patterns/${pattern.slug}`, new Set(pattern.stories.flatMap((story) => hrefsIn(story.html))));
  }
  const root = siteDir(project);
  const pages = walk(root).filter((file) => file.endsWith('.html'));
  for (const file of pages) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    // Another project's pages live under this root too (the default site holds /<id>/).
    if (project.isDefault && CONTEXTS.some((c) => !c.project.isDefault && rel.startsWith(`${c.project.id}/`))) continue;
    const key = rel.replace(/\/index\.html$/, '').replace(/\.html$/, '');
    const owned = previewHrefs.get(key) ?? new Set();
    for (const href of new Set(hrefsIn(fs.readFileSync(file, 'utf8')))) {
      if (owned.has(href) || href.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
      hrefsChecked += 1;
      if (!resolvesInDist(href)) {
        hrefsDead += 1;
        failures.push(`${project.id}/${rel}: links to ${href}, which is not a built page or file.`);
      }
    }
  }
}
notes.push(`  hrefs             : ${hrefsChecked} in-site link(s) from the chrome and panels checked, ${hrefsDead} dead`);

/* -------------------------------------------- 3. the sources themselves */

if (!PARITY_AVAILABLE) {
  // Not a failure — a parity outage must not block a docs deploy — but it must
  // never pass silently either.
  notes.push(`  parity            : UNAVAILABLE (${PARITY_FAILURES.map((f) => f.reason).join('; ')})`);
} else {
  for (const project of PARITY_PROJECTS) {
    const o = project.observation;
    notes.push(
      `  parity/${project.project.padEnd(11)}: ${o.observedComponents}/${o.mappedComponents} Figma sets observed` +
        (o.everObserved ? ` (last ${o.figmaLastRefreshed.slice(0, 10)})` : ' — NEVER OBSERVED') +
        `; basis ${Object.entries(o.driftBasis).map(([k, v]) => `${k}=${v}`).join(' ')}`,
    );
  }
}

notes.push(
  A11Y_REPORT.available
    ? `  a11y              : axe ${A11Y_REPORT.source.axeVersion}, ${A11Y_REPORT.totals.stories} stories, ` +
        `${A11Y_REPORT.totals.structuralViolations} structural + ${A11Y_REPORT.totals.contrastViolations} contrast rule(s) failing, ` +
        `${A11Y_REPORT.totals.storiesErrored} unmeasured`
    : `  a11y              : NOT MEASURED (${A11Y_REPORT.reason})`,
);

/* ------------------------------------------------------------- verdict */

console.log('Altitude docs — status panel honesty');
for (const note of notes) console.log(note);

if (failures.length) {
  console.error('\nFAIL');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(
  '\nOK — no internal tooling geometry in the built output, every panel states either data or a reason, and every design system renders under its own token bundle.',
);
