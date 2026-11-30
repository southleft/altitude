/**
 * Figma ↔ code parity, for the docs site. Build time only.
 *
 * Same governing rule as `registry.mjs`: nothing component-shaped is hand-
 * maintained. This module never names a component and never states a status —
 * it calls the parity engine (`libs/altitude-mcp/src/lib/parity.mjs`, the same
 * module behind the `altitude_check_parity` MCP tool and the Storybook sidebar
 * badges) and keys the result by tag.
 *
 * THREE THINGS IT DOES DIFFERENTLY FROM THE STORYBOOK PATH, each one a
 * requirement of spec 2026-08-22-docs-live-status-panels:
 *
 * 1. BUILD TIME, NOT RUNTIME. The Storybook block fetches `./parity.json` from
 *    the preview iframe and re-polls the manager sidebar every 10 seconds
 *    (`.storybook/parity-emitter.mjs`, `blocks/figma-parity.tsx:54-62`). Here
 *    the report is computed while Astro renders, so a docs page is a static
 *    artifact with no fetch to fail.
 *
 * 2. PUBLIC PROJECTION. `publicParityReport()` is an allowlist that drops the
 *    `aiPrompt` field — which embeds the Figma file key, the component's node
 *    id, every `scripts/figma-*` path and the `.claude/skills` path — before
 *    anything reaches a page. altitude.pages.dev is public; that payload is a
 *    map of this repo's internals. `apps/docs/scripts/check-status-panels.mjs`
 *    re-checks the BUILT html for those strings, so the rule is enforced on the
 *    output rather than trusted here.
 *
 * 3. FAILURE IS DATA. The Storybook emitter, manager and docs block each
 *    swallow their errors (`parity-emitter.mjs:92-95`, `figma-parity.tsx:57-59`),
 *    so a broken report and a clean one render identically — "no badges" and
 *    "everything in sync" are indistinguishable. Every failure here becomes an
 *    `unavailable` record carrying the reason, and the panel renders it.
 */
import { COMPONENTS } from './registry.mjs';

/* ------------------------------------------------------------- the engine */

/**
 * The engine lives outside this app and is loaded by relative path, the same
 * way `registry.mjs` reaches the CEM. A failure to load it is recorded, never
 * thrown: a parity outage must not take the documentation down with it.
 */
async function loadEngine() {
  const { repoRoot } = await import('./repo-root.mjs');
  const path = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const entry = path.join(repoRoot(), 'libs', 'altitude-mcp', 'src', 'lib', 'parity.mjs');
  return import(pathToFileURL(entry).href);
}

/**
 * Every design-system project in `.altitude/ds-projects.json`. One component
 * library backs several of them (Altitude, Southleft), each checked against its
 * own Figma file, so a component's parity is a LIST of per-project statuses —
 * not one status. The list comes from the registry file; no project id is typed
 * here.
 */
async function loadProjectIds(engineDir) {
  const path = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const mod = await import(pathToFileURL(path.join(engineDir, 'ds-project.mjs')).href);
  let internalNames = [];
  try {
    internalNames = Object.values(mod.loadRegistry().projects ?? {}).map((p) => p?.prompts?.skillName);
  } catch {
    /* no registry names to scrub; the status-panels gate still scans the output */
  }
  return { ids: mod.listProjectIds(), internalNames: internalNames.filter(Boolean) };
}

/**
 * A manifest row's free-text `note`, as published.
 *
 * The notes are written by the Figma tooling for the Figma tooling, and some
 * carry its own vocabulary in brackets: "Known missing in Figma
 * (altitude-figma-sync MISSING_IN_FIGMA) — needs a bespoke build." A skill
 * NAME is internal (check-status-panels.mjs fails the build on it) and tells a
 * reader nothing, so any parenthetical naming one is dropped, and a bare
 * mention outside brackets is removed too. Everything else is kept verbatim.
 * Applied here, where the rows are built, so the panel, the `.md` twin and
 * every llms artifact publish the same sentence.
 *
 * @param {string|null|undefined} note
 * @param {string[]} internalNames  `prompts.skillName` of every project
 * @returns {string|null|undefined}
 */
export function publicNote(note, internalNames = []) {
  if (typeof note !== 'string' || !internalNames.length) return note;
  let out = note;
  for (const name of internalNames) {
    const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out
      .replace(new RegExp(`\\s*\\([^()]*${escaped}[^()]*\\)`, 'g'), '')
      .replace(new RegExp(`\\s*${escaped}:?`, 'g'), '');
  }
  return out.replace(/\s+([.,;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

/* --------------------------------------------------------------- the load */

/** @type {{projects: object[], byTag: Map<string, object[]>, failures: object[]}} */
const PARITY = await (async () => {
  const projects = [];
  const failures = [];
  const byTag = new Map();

  let engine;
  try {
    engine = await loadEngine();
  } catch (error) {
    failures.push({ scope: 'engine', reason: `parity engine did not load: ${error.message}` });
    return { projects, byTag, failures };
  }

  let ids;
  let internalNames = [];
  try {
    const { repoRoot } = await import('./repo-root.mjs');
    const path = await import('node:path');
    ({ ids, internalNames } = await loadProjectIds(path.join(repoRoot(), 'libs', 'altitude-mcp', 'src', 'lib')));
  } catch (error) {
    failures.push({ scope: 'registry', reason: `.altitude/ds-projects.json unreadable: ${error.message}` });
    return { projects, byTag, failures };
  }

  for (const id of ids) {
    let report;
    try {
      report = engine.publicParityReport(id);
    } catch (error) {
      failures.push({ scope: id, reason: `report failed: ${error.message}` });
      continue;
    }
    /*
     * THREE FACTS THE PUBLIC PROJECTION DROPS, each of which a panel needs to
     * avoid saying something false. Read from the full report and reduced to a
     * boolean, a count and a list of set NAMES — no file key, node id, digest
     * or path leaves this block, so the public projection's allowlist still
     * decides everything that is published.
     *
     *   figmaSetAbsent  The refresh looked for the mapped set in the Figma file
     *                   and did not find it (`figmaCurrentDigest: 'absent'`).
     *                   The engine reads that string as an observation, so the
     *                   row arrives "observed" and often "Figma ahead" — for a
     *                   set that does not exist. An agent told "the code is
     *                   behind" would edit code toward nothing.
     *   canvasCompared  How many property facts the canvas comparison actually
     *                   compared. Zero with an empty disagreement list is "not
     *                   compared", not "1:1 on every property" (al-skeleton and
     *                   al-command-palette's projection entries have
     *                   `anatomySource: "unavailable"`).
     *   figmaOnly       Set names in this project's Figma file with no code
     *                   component in its scope — what lets the "not tracked"
     *                   note say the file DOES contain a same-named set.
     */
    let full = null;
    try {
      full = engine.computeParity(id);
    } catch {
      /* the public report above already succeeded; these facts degrade to unknown */
    }
    const fullByTag = new Map((full?.components ?? []).map((c) => [c.tag, c]));
    report.figmaOnlySetNames = (full?.figmaOnly ?? [])
      .map((item) => (typeof item === 'string' ? item : item?.name ?? item?.figma?.name ?? null))
      .filter(Boolean);
    for (const entry of report.components ?? []) {
      if (entry.note) entry.note = publicNote(entry.note, internalNames);
    }
    projects.push(report);
    for (const entry of report.components) {
      const detail = fullByTag.get(entry.tag);
      const compared = detail?.canvasContractDiff?.compared;
      if (!byTag.has(entry.tag)) byTag.set(entry.tag, []);
      byTag.get(entry.tag).push({
        ...entry,
        project: report.project,
        projectName: report.projectName,
        figmaFileName: report.figmaFileName ?? null,
        figmaFileUrl: report.figmaFileUrl ?? null,
        figmaSetAbsent: detail ? detail.figmaCurrentDigest === 'absent' : false,
        canvasCompared: compared ? Object.values(compared).reduce((n, v) => n + (Number(v) || 0), 0) : null,
      });
    }
  }

  return { projects, byTag, failures };
})();

/* ------------------------------------------------------------- the exports */

/** Every project's public report, in registry order. */
export const PARITY_PROJECTS = PARITY.projects;

/** Whatever went wrong while producing them. Rendered, never swallowed. */
export const PARITY_FAILURES = PARITY.failures;

/** True when there is anything at all to show. */
export const PARITY_AVAILABLE = PARITY.projects.length > 0;

/**
 * Status vocabulary. The ids are the engine's (`STATUS` in parity.mjs); the
 * copy is this site's. `tone` drives the badge colour and nothing else.
 *
 * `figma-drift` and `conflict` are listed even when they are currently
 * unreachable — see `unreachableStatuses` on each project's `observation`.
 * Hiding a status a reader cannot currently see is how "never measured" starts
 * looking like "measured and fine".
 */
export const PARITY_STATUS = {
  'in-sync': { label: 'IN SYNC', tone: 'ok', blurb: 'Code and the Figma component set matched at the last confirmed sync, and neither has changed since.' },
  'code-drift': { label: 'CODE AHEAD', tone: 'warn', blurb: 'The component changed since the last confirmed sync — the Figma set is behind.' },
  'figma-drift': { label: 'FIGMA AHEAD', tone: 'warn', blurb: 'The Figma set changed since the last confirmed sync — the code is behind.' },
  conflict: { label: 'BOTH CHANGED', tone: 'warn', blurb: 'Code and Figma each changed since the last confirmed sync. Neither side should be overwritten blindly.' },
  'missing-in-figma': { label: 'NOT IN FIGMA', tone: 'gap', blurb: 'This component exists in code and has no Figma component set.' },
  'missing-in-code': { label: 'NOT IN CODE', tone: 'gap', blurb: 'This Figma set has no code component.' },
  excluded: { label: 'NOT TRACKED', tone: 'mute', blurb: 'Deliberately not represented in Figma.' },
};

/**
 * How a status was decided — the field that keeps this panel honest.
 *
 * `never-synced` and an unobserved Figma side are the two ways a status can be
 * a guess rather than a measurement, and both say so on the page.
 */
export const DRIFT_BASIS = {
  contract: {
    label: 'CONTRACT DIFF',
    blurb: 'The component’s public surface — attributes and their value sets, slots, events, CSS parts and custom properties, from the manifest — compared against the Figma set’s property definitions.',
  },
  'source-hash': {
    label: 'SOURCE HASH',
    blurb: 'A sha1 of every .ts/.scss byte in the component directory, compared against the hash stored at the last sync. It cannot say what changed, and a comment edit moves it. Re-stamping this component records a contract digest instead.',
  },
  'never-synced': {
    label: 'NEVER SYNCED',
    blurb: 'The two sides have never been confirmed equal, so there is no baseline to compare against.',
  },
};

/**
 * Parity for one component tag: one record per design-system project, or an
 * empty array when the engine could not produce a report at all.
 */
export function parityFor(tag) {
  return PARITY.byTag.get(tag) ?? [];
}

/**
 * WHAT A ROW MAY HONESTLY CLAIM — the display state, which is not always the
 * engine's status.
 *
 * The engine decides `status` from digests. Two of its readings say something
 * the evidence does not support, and a reader (or an agent) acts on the label:
 *
 *   `set-absent`   A Figma set is named in the manifest, and the last refresh
 *                  of the file did not find it. "Figma ahead" / "both changed"
 *                  would tell a reader the CODE is behind a set that does not
 *                  exist; this is a set to build or re-map, nothing more.
 *   `unverified`   Drift reported with `driftBasis: 'never-synced'`: there is
 *                  no confirmed sync to be ahead OF, so "code ahead" asserts a
 *                  baseline that never existed (card, dialog, drawer, …).
 *
 * The engine's own id stays on the row (`data-parity-status`), so the gate can
 * still prove the page renders what the engine computed; this decides only the
 * badge and the sentence beside it.
 *
 * @returns {{ id: string, label: string, tone: string, blurb: string }}
 */
export function parityDisplay(row) {
  if (row.figmaSetAbsent && row.status !== 'excluded') {
    return {
      id: 'set-absent',
      label: 'SET NOT FOUND',
      tone: 'gap',
      blurb:
        `The parity manifest names a Figma set “${row.figmaSetName}” for this component, but the last read of ` +
        `${row.figmaFileName ? `“${row.figmaFileName}”` : 'the Figma file'} did not find it. Treat it as not in Figma: ` +
        'there is no set for the code to be ahead of or behind.',
    };
  }
  const drifting = ['code-drift', 'figma-drift', 'conflict'].includes(row.status);
  if (drifting && row.driftBasis === 'never-synced') {
    return {
      id: 'unverified',
      label: 'UNVERIFIED',
      tone: 'mute',
      blurb:
        'A Figma set is mapped, but code and Figma have never been confirmed equal, so there is no baseline: ' +
        'neither side is known to be ahead. A property-level comparison below, when present, is the only evidence.',
    };
  }
  const status = PARITY_STATUS[row.status] ?? { label: String(row.status).toUpperCase(), tone: 'mute', blurb: '' };
  return { id: row.status, ...status };
}

/**
 * The property-comparison claim a row may make: `compared` (N disagreements, or
 * genuinely 1:1), `not-compared` (a comparison ran over zero facts), or `none`.
 */
export function propertyComparison(row) {
  if (!row.disagreements) return { state: 'none', count: null };
  if (row.disagreements.length > 0) return { state: 'compared', count: row.disagreements.length };
  if (row.canvasCompared === 0) return { state: 'not-compared', count: 0 };
  return { state: 'compared', count: 0 };
}

/** One project's parity report (or null), for the per-scope "not tracked" note. */
export function parityReportFor(project) {
  return PARITY.projects.find((report) => report.project === project.id) ?? null;
}

/**
 * WHY A COMPONENT HAS NO PARITY ROW on one project's site — said precisely,
 * because the reasons call for different actions. The sentence this replaces
 * ("no design-system project tracks this component") was false on every site
 * that documents more than its parity scope: Southleft's docs show the whole
 * shared library, its parity list is the subset southleft.com ships, and
 * Altitude tracks al-badge all the while. Shared by the panel and the `.md`
 * twin so the two say the same thing.
 *
 * @returns {{ kind: 'outside-scope'|'not-seeded', text: string }}
 */
export function untrackedNoteFor(component, project) {
  const report = parityReportFor(project);
  const fromBrandLayer = Boolean(
    component && project.brandLayer && component.libraryWorkspace === project.brandLayer.workspace,
  );
  const outsideScope = Boolean(report?.scope?.allowlisted) && !fromBrandLayer;
  if (!outsideScope) {
    return {
      kind: 'not-seeded',
      text: `${project.name} has not seeded this component into its parity manifest yet, so its Figma side has never been compared.`,
    };
  }
  const sameNamed = component
    ? (report?.figmaOnlySetNames ?? []).find((name) => name.toLowerCase() === String(component.name).toLowerCase())
    : null;
  return {
    kind: 'outside-scope',
    text:
      `${project.name} does not compare this component against its Figma file` +
      `${report?.figmaFileName ? ` (“${report.figmaFileName}”)` : ''}: its parity list is the declared subset of ` +
      'the library it ships (`library.components` in .altitude/ds-projects.json), and this component is not in it.' +
      (sameNamed ? ` The file does contain a set named “${sameNamed}”, which is therefore not compared with this code.` : '') +
      ' This page documents the component because the system’s docs show the whole shared library.',
  };
}

/**
 * Site-wide roll-up for the overview screen. Derived from the same reports the
 * per-component panels render, so the total can never disagree with the parts.
 */
export const PARITY_TOTALS = (() => {
  const tracked = new Set(COMPONENTS.map((c) => c.tag));
  return PARITY.projects.map((report) => {
    const inScope = report.components.filter((c) => tracked.has(c.tag));
    const counts = {};
    for (const entry of inScope) counts[entry.status] = (counts[entry.status] ?? 0) + 1;
    return {
      project: report.project,
      projectName: report.projectName,
      figmaFileName: report.figmaFileName,
      observation: report.observation,
      documented: inScope.length,
      counts,
    };
  });
})();

/**
 * Parity rows for one component ON ONE PROJECT'S SITE — that project's row
 * only, on every site.
 *
 * The whole-library site used to be an umbrella that listed every design
 * system's row ("in sync for Altitude, missing for Southleft"). Reversed
 * 2026-09-11 (owner decision): a reader on a project's site is looking at that
 * project's Figma file, and another system's row reads as drift in a file
 * they cannot open — on the default site exactly as on a scoped one. The
 * cross-project view still exists where it belongs: `PARITY_TOTALS` /
 * `totalsForProject` on the overview, and the MCP's `altitude_check_parity`
 * with a `project` argument.
 */
export function parityForProject(tag, project) {
  return parityFor(tag).filter((row) => row.project === project.id);
}

/**
 * Deep link to a component's Figma set, or null when there is nothing to point at.
 *
 * Built from the two fields `publicParityReport` publishes for exactly this
 * purpose (owner decision 2026-08-31, reversing the older "name only" rule):
 * the project's file URL and the component's node id. Returns null rather than
 * a file-root link when the component has no mapped set — a link that lands the
 * reader nowhere is worse than no link.
 *
 * Node ids are `1:23` in the API and `1-23` in a URL.
 */
export function figmaLinkFor(tag, project) {
  // A set the last refresh could not find is not linked: its pinned node id
  // addresses something that is no longer there.
  const row = parityForProject(tag, project).find((r) => r.figmaFileUrl && r.figmaNodeId && !r.figmaSetAbsent);
  if (!row) return null;
  const base = String(row.figmaFileUrl).replace(/\/+$/, '');
  return {
    href: `${base}?node-id=${String(row.figmaNodeId).replace(':', '-')}`,
    setName: row.figmaSetName,
    projectName: row.projectName,
  };
}

/** The overview roll-up for one project's site, filtered the same way. */
export function totalsForProject(project) {
  return project.isDefault
    ? PARITY_TOTALS
    : PARITY_TOTALS.filter((total) => total.project === project.id);
}
