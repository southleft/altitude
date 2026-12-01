// Figma <-> code parity engine.
//
// MULTI-PROJECT. One component library (`@southleft/al-web-components`) backs more than
// one design system — Altitude and Southleft today. They share every component;
// what differs is the design system's stylesheet (project/<id>.css), its docs
// site, and WHICH FIGMA FILE each is checked against. That per-design-system record lives in
// `.altitude/ds-projects.json` and is resolved by `./ds-project.mjs`; every
// entry point here takes an optional `project` (a resolved record, or an id
// string, or nothing → the registry default).
//
// The source of truth for a project's sync state is its parity manifest
// (`project.paths.parityManifest`, seeded by
// `scripts/figma-parity/seed-manifest.mjs`). Per component it holds:
//   * `figma`   — the Figma component-set mapping ({ name, nodeId|null }); atoms
//                 pin node ids, molecules resolve by name (ids re-mint on
//                 rebuild — see scripts/figma-atoms/instance-map.mjs).
//   * `lastSync` — the code hash + Figma digest captured the last time the two
//                 sides were CONFIRMED to match (stamped by
//                 scripts/figma-parity/mark-synced.mjs or a sync run).
//   * `figmaCurrentDigest` — the last OBSERVED Figma-side digest (updated by
//                 scripts/figma-parity/refresh-figma-digests.mjs). Snapshot
//                 model: Figma drift is "as of the last refresh", code drift is
//                 always live because hashing local source is free.
//
// Status per component:
//   in-sync          code hash and Figma digest both match lastSync
//   code-drift       component source changed since lastSync (code is ahead)
//   figma-drift      Figma changed since lastSync (Figma is ahead)
//   conflict         both drifted — needs a human/agent decision on direction
//   missing-in-figma component exists in code, no Figma component set at all — or
//                    the mapped set was looked for and not found (`figmaSetAbsent`)
//   missing-in-code  Figma set exists (manifest `figmaOnly`), no code component
//   excluded         deliberately not represented in Figma
//
// This module is shared by three consumers: the `altitude_check_parity` MCP
// tool (also served over HTTP as GET /parity.json), the docs site's build-time
// status panels (apps/docs/src/lib/parity.mjs via publicParityReport()), and
// the scripts/figma-parity CLIs. Keep it dependency-free (node: builtins only).

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { WC_ROOT, REPO_ROOT } from './paths.mjs';
import { resolveProject, figmaNodeUrlFor, excludedReasonFor } from './ds-project.mjs';
import { loadComponents, loadComponentsFrom } from './cem.mjs';
import { getStoryInfo } from './stories.mjs';
import { diffContracts, normKey } from './contract-diff.mjs';

/**
 * Normalise whatever a caller passed into a resolved project record.
 * Accepts a record (returned as-is), an id string, or null/undefined (default).
 */
function asProject(project) {
  if (project && typeof project === 'object' && project.resolved) return project;
  return resolveProject(typeof project === 'string' ? project : null);
}

// NOTE: the module-level `FIGMA_FILE_ID` / `FIGMA_FILE_NAME` constants that used
// to live here are GONE. They named exactly one Figma file, which is the whole
// thing this module stopped assuming. Nothing imports them any more (verified
// repo-wide); use `resolveProject(id).figma.{fileKey,fileName}` instead. Keeping
// them as default-project aliases would also have made merely IMPORTING this
// module throw when the registry is missing — resolution is deliberately lazy.

/** The `figmaCurrentDigest` sentinel refresh-figma-digests.mjs writes for a mapped set it could not
 * find live. Not a digest: see assessEntry(). */
export const ABSENT_DIGEST = 'absent';

export const STATUS = Object.freeze({
  IN_SYNC: 'in-sync',
  CODE_DRIFT: 'code-drift',
  FIGMA_DRIFT: 'figma-drift',
  CONFLICT: 'conflict',
  MISSING_IN_FIGMA: 'missing-in-figma',
  MISSING_IN_CODE: 'missing-in-code',
  EXCLUDED: 'excluded', // deliberately not represented in Figma (e.g. al-theme-switcher: zero owned pixels)
});

// ── manifest io ─────────────────────────────────────────────────────────

/** Thrown when a parity manifest exists but is not parseable JSON. */
export class InvalidManifestError extends Error {
  constructor(path, cause) {
    super(`Parity manifest is not valid JSON: ${path}\n${cause?.message ?? cause}`);
    this.code = 'ERR_INVALID_PARITY_MANIFEST';
    this.path = path;
  }
}

export function readManifest(project) {
  const p = asProject(project);
  if (!existsSync(p.resolved.parityManifest)) return null;
  const raw = readFileSync(p.resolved.parityManifest, 'utf8');
  try {
    return JSON.parse(raw);
  } catch (e) {
    // The manifest is durable, git-tracked state — a truncated or hand-mangled
    // file must fail BY NAME (path + parse error), not as a bare SyntaxError
    // three layers up in an MCP tool response. Mirrors ds-project.mjs's
    // ERR_INVALID_DS_REGISTRY convention.
    throw new InvalidManifestError(p.resolved.parityManifest, e);
  }
}

export function writeManifest(manifest, project) {
  const p = asProject(project);
  mkdirSync(dirname(p.resolved.parityManifest), { recursive: true });
  // Stamp `updated` on a shallow copy — the caller's object is input, not a
  // scratchpad (use the RETURN value if you need the stamped record).
  const out = { ...manifest, updated: new Date().toISOString() };
  // Atomic: write a sibling temp file, then rename over the target. An
  // interrupted `mark-synced --all` / `refresh-figma-digests` used to truncate
  // the manifest mid-write, which readManifest() then threw on forever after.
  const tmp = `${p.resolved.parityManifest}.tmp-${process.pid}`;
  writeFileSync(tmp, JSON.stringify(out, null, 2) + '\n', 'utf8');
  renameSync(tmp, p.resolved.parityManifest);
  return out;
}

// ── code hashing ────────────────────────────────────────────────────────

/**
 * Hash a component's authored source: every .ts/.scss in its directory,
 * EXCLUDING stories and tests (they document the component; they are not the
 * contract Figma mirrors). CRLF-normalised — this repo has mixed line endings
 * (altitude-figma-sync trap 18) and git may re-end files on checkout, and a
 * line-ending flip is not a design change.
 *
 * @param {string} modulePath CEM module path, e.g. "components/button/button.ts"
 * @param {object|string} [project] resolved project, id, or omit for default
 * @returns {string|null} sha1 hex, or null if the directory is missing
 */
export function hashComponentSource(modulePath, project) {
  const root = project ? asProject(project).resolved.libraryRoot : WC_ROOT;
  const dir = join(root, dirname(modulePath));
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir)
    .filter((f) => /\.(ts|scss)$/.test(f) && !/\.stories\.|\.test\.|\.spec\./.test(f))
    .sort();
  const h = createHash('sha1');
  for (const f of files) {
    h.update(f);
    h.update('\0');
    h.update(readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n'));
    h.update('\0');
  }
  return h.digest('hex');
}

/** Stable sha1 of any JSON-able snapshot (used for Figma-side digests). */
export function digestOf(value) {
  return createHash('sha1').update(JSON.stringify(value)).digest('hex');
}

/**
 * Digest of a tag's ops artifact (`<opsDir>/<tag>.json`), or null when none
 * exists. The ops-derived STAND-IN for a live Figma digest that seeding and
 * stamping both use — shared here (R4, spec 2026-08-27-parity-system-audit-
 * remediation) so seed-manifest.mjs and mark-synced.mjs cannot drift apart on
 * what the stand-in is.
 */
export function opsDigestFor(project, tag) {
  const p = asProject(project);
  const path = join(p.resolved.opsDir, `${tag}.json`);
  if (!existsSync(path)) return null;
  return digestOf(JSON.parse(readFileSync(path, 'utf8')));
}

// ── the contract (what Figma actually mirrors) ──────────────────────────
//
// `hashComponentSource` above hashes BYTES. That makes it wrong in both
// directions, and the two failures are the reason this section exists:
//
//   * FALSE POSITIVE — editing a JSDoc comment, renaming a private field, or
//     reformatting the SCSS changes the sha1 and flips the badge to
//     `code-drift`, though nothing a Figma component set can represent moved.
//   * FALSE NEGATIVE — the hash says "something changed" and never says WHAT,
//     so a genuinely breaking change (a variant value removed from an enum) is
//     indistinguishable from a typo fix, and a variant removed IN FIGMA is
//     invisible to it entirely.
//
// The contract below is the component's PUBLIC SURFACE as the CEM records it —
// the same surface a Figma component set mirrors: attribute names and their
// value sets, slots, events, CSS parts and CSS custom properties. Descriptions
// are deliberately excluded; that is the whole point.
//
// `hashComponentSource` is KEPT, and still reported as `codeHash`: it is the
// only signal available for a manifest entry stamped before contracts existed,
// and `driftBasis` on every report entry says which one decided the status.

/** `'a' | 'b'` → ['a','b']; a non-union type → [].
 * Exported (R4, spec 2026-08-27-parity-system-audit-remediation) so
 * emit-contracts.mjs stops carrying a byte-identical private copy. */
export function unionValues(typeText) {
  const parts = String(typeText ?? '').split('|').map((s) => s.trim());
  if (parts.length < 2) return [];
  const literals = parts.filter((s) => /^'[^']*'$/.test(s)).map((s) => s.slice(1, -1));
  return literals.length === parts.length ? literals.sort() : [];
}

/**
 * The code-side contract for one CEM component record.
 *
 * @param {object} component a `loadComponents()` entry
 * @returns {{attributes: Array<{name:string,type:string,values:string[]}>,
 *            slots:string[], events:string[], cssParts:string[], cssProperties:string[]}}
 */
export function codeContract(component) {
  const names = (list, key = 'name') => (list ?? []).map((x) => x[key] ?? '').filter(Boolean).sort();
  return {
    attributes: (component.attributes ?? [])
      .map((a) => {
        const type = (a.type?.text ?? 'string').replace(/\s+/g, ' ').trim();
        return { name: a.name, type, values: unionValues(type) };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    // The DEFAULT slot is declared with an empty name, so it has to be labelled
    // before anything filters on truthiness — dropping it would understate the
    // surface of every component that projects unnamed content.
    slots: (component.slots ?? []).map((s) => s.name || '(default)').sort(),
    events: names(component.events),
    cssParts: names(component.cssParts),
    cssProperties: names(component.cssProperties),
  };
}

/** Stable digest of `codeContract` — the drift signal that replaces the sha1. */
export function contractDigest(component) {
  return component ? digestOf(codeContract(component)) : null;
}

/**
 * Match a Figma variant-property name to a CEM attribute name.
 *
 * The two sides spell the same idea differently ON PURPOSE: Figma axes are
 * Title Case (`Variant`, `Width`) and the code's are kebab (`variant`,
 * `width`), so comparison is case- and separator-insensitive. Names that do not
 * survive that normalisation on both sides are reported as UNMATCHED rather
 * than as drift — the Figma sets carry a synthetic `State` axis with no code
 * attribute at all, and the plan (scripts/figma-atoms/plan.mjs:18) deliberately
 * withholds behavioural props from the axis list. Curation is not drift.
 */
// Canonical definition lives in contract-diff.mjs (the leaf module this file
// already imports) — see its header for why that is the cycle-free home.

/**
 * Diff the code contract against an OBSERVED Figma component-set contract.
 *
 * `figmaContract` is what `scripts/figma-parity/refresh-figma-digests.mjs`
 * records per entry: `{ props: { <Name>: { type, options } }, variants: [...] }`.
 *
 * What counts as a mismatch is narrow on purpose. Option LABELS differ between
 * the two sides by design (the library's Button calls its implicit default
 * variant "Primary" in Figma — plan.mjs:87-89), so a label difference is
 * reported but is NOT drift. A difference in the NUMBER of options is: that is
 * exactly "a variant was added or removed on one side", the case the byte hash
 * could not see.
 *
 * ONE counted exception (2026-08-28, southleft stress test): the library's
 * "unset value IS the default variant" convention means a Figma VARIANT axis
 * legitimately carries exactly one MORE option than the code enum — the
 * implicit default, named "Default" (most sets) or "Primary" (Button —
 * AGENTS.md's no-variant-attribute-for-primary caveat). Counting that as
 * option-count drift held four freshly-stamped components at figma-drift
 * forever: every hash matched, and the "extra" option was the convention
 * itself. So: when every code value has a Figma counterpart and the single
 * leftover Figma option is one of the implicit-default names, it matches as
 * `implicitDefault` rather than mismatching. The blind spot is acknowledged —
 * a REAL Figma-side addition literally named "Default" on an axis whose enum
 * has no default-ish value is indistinguishable from the convention, and the
 * matched row records the name so a human can still see it.
 *
 * @returns {null|{checked:number, mismatches:Array, matched:Array, unmatchedFigmaProps:string[]}}
 */
export function diffFigmaContract(contract, figmaContract) {
  if (!contract || !figmaContract?.props) return null;
  const byKey = new Map(contract.attributes.map((a) => [normKey(a.name), a]));
  const matched = [];
  const mismatches = [];
  const unmatchedFigmaProps = [];

  for (const [figmaName, def] of Object.entries(figmaContract.props)) {
    const attr = byKey.get(normKey(figmaName));
    if (!attr) {
      unmatchedFigmaProps.push(figmaName);
      continue;
    }
    const figmaOptions = (def?.options ?? []).slice().sort();
    const row = {
      property: attr.name,
      figmaProperty: figmaName,
      figmaType: def?.type ?? null,
      code: attr.values,
      figma: figmaOptions,
    };
    // Only VARIANT properties carry an option set to compare against an enum.
    if (def?.type === 'VARIANT' && attr.values.length && figmaOptions.length) {
      // The implicit-default exception (see the header): all code values
      // covered + exactly one leftover Figma option named Default/Primary =
      // the unset-value variant the convention renders, not an added option.
      if (figmaOptions.length === attr.values.length + 1) {
        const codeKeys = new Set(attr.values.map(normKey));
        const leftover = figmaOptions.filter((o) => !codeKeys.has(normKey(o)));
        if (leftover.length === 1 && ['default', 'primary'].includes(normKey(leftover[0]))) {
          matched.push({ ...row, relabelled: false, implicitDefault: leftover[0] });
          continue;
        }
      }
      if (attr.values.length !== figmaOptions.length) {
        mismatches.push({ ...row, kind: 'option-count' });
        continue;
      }
      const relabelled = attr.values.some((v, i) => normKey(v) !== normKey(figmaOptions[i]));
      matched.push({ ...row, relabelled });
      continue;
    }
    matched.push({ ...row, relabelled: false });
  }

  return { checked: matched.length + mismatches.length, mismatches, matched, unmatchedFigmaProps };
}

// ── property-level contract diff (T6/T7, spec 2026-08-25-contract-backed-
//    figma-parity-and-generation) ────────────────────────────────────────
//
// `diffFigmaContract()` above is the DIGEST-ERA comparison: it reads the
// manifest's stored `figmaContract` (a snapshot captured by
// refresh-figma-digests.mjs) against the CEM's attribute list, and it is the
// FAST PATH — always available, no live Figma connection required, and it
// alone still decides `figmaDrift`/`contractMismatches` in `assessEntry()`.
// This section is a pure ENRICHMENT layered on top, never a replacement:
//
//   * it only runs when a CANVAS DUMP exists on disk for this tag (an
//     OBSERVATION from scripts/contracts/extract-canvas.mjs — gitignored,
//     commonly absent) AND an EMITTED code contract exists
//     (scripts/contracts/emit-contracts.mjs's `.altitude/contracts/<project>/
//     <tag>.contract.json`, itself a generated artifact, not source of truth);
//   * when either is missing, this contributes NOTHING to the report entry —
//     no `disagreements`, no `canvasContractDiff` key at all — so a project
//     with no canvas dumps on disk (the default state) produces a report
//     byte-identical to before this existed;
//   * it never touches `status`, `driftBasis`, `figmaObserved` or the
//     existing `contractDiff` field above — those stay exactly the digest
//     engine's call.

/**
 * Absolute path to the tracked contract file for one tag, project-scoped.
 * Since T10 (spec 2026-08-25-contract-backed-figma-parity-and-generation)
 * this file is EDITABLE SOURCE, not a derived artifact — see
 * `.altitude/contracts/README.md`.
 */
export function contractFilePath(project, tag) {
  const p = asProject(project);
  return join(REPO_ROOT, '.altitude', 'contracts', p.id, `${tag}.contract.json`);
}

/** `.altitude/contracts/<project>/<tag>.contract.json` — the tracked CODE contract, if present. */
export function readCodeContract(project, tag) {
  const path = contractFilePath(project, tag);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * sha256 of the tracked contract file's raw text, CRLF-normalised (same
 * convention as `hashComponentSource`) — what `scripts/figma-parity/
 * mark-synced.mjs` stamps as `lastSync.contractHash` (T11). `null` when no
 * contract file exists yet for this tag (not seeded — see `--seed` in
 * `scripts/contracts/emit-contracts.mjs`).
 */
export function contractFileHash(project, tag) {
  const path = contractFilePath(project, tag);
  if (!existsSync(path)) return null;
  const raw = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  return createHash('sha256').update(raw).digest('hex');
}

/** `<figma-sync dir>/canvas-contracts/<tag>.canvas.json` — the extracted CANVAS contract, if present. */
function readCanvasContract(p, tag) {
  const path = join(p.resolved.figmaSyncDir, 'canvas-contracts', `${tag}.canvas.json`);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Property-level disagreements for one tag, or `null` when there is nothing
 * to compare (no canvas dump — the common case). Graceful by construction:
 * a missing or unparsable file on either side is treated the same as "not
 * observed yet", never thrown.
 *
 * @returns {null|{disagreements: Array, compared: object, skipped: Array}}
 */
/**
 * `<figma-sync dir>/canvas-projection.json` — the TRACKED projection of those
 * dumps (scripts/figma-parity/build-canvas-projection.mjs). Read ONCE per
 * project and cached by path+mtime: computeParity() walks ~105 components and
 * this file is ~100KB, so a per-component read would be 105 of them; keying on
 * mtime means a regeneration under a long-running MCP server invalidates the
 * cache instead of serving yesterday's facts forever.
 */
const projectionCache = new Map();
function readCanvasProjection(p) {
  const path = join(p.resolved.figmaSyncDir, 'canvas-projection.json');
  if (!existsSync(path)) return null;
  const key = `${path}::${statSync(path).mtimeMs}`;
  if (projectionCache.has(key)) return projectionCache.get(key);
  let doc = null;
  try {
    doc = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    doc = null;
  }
  projectionCache.set(key, doc);
  return doc;
}

function canvasContractDiffFor(p, tag) {
  const codeContract = readCodeContract(p, tag);
  if (!codeContract) return null; // contract not emitted yet — nothing to diff against
  const canvasContract = readCanvasContract(p, tag);
  // FALLBACK, not a substitute: the canvas dumps are gitignored, so in CI and on
  // the deployed docs site there are none and this layer compared zero pairs —
  // which rendered identically to "zero disagreements". The projection carries
  // the same facts (verified: 36 pairs, 259 disagreements, byte-identical), and
  // every consumer is told which source it got.
  const canvasProjection = canvasContract ? null : readCanvasProjection(p);
  if (!canvasContract && !canvasProjection?.components?.[tag]) return null;
  return diffContracts({ codeContract, canvasContract, canvasProjection });
}

// ── status computation ──────────────────────────────────────────────────

/** Figma deep-link for a node id in the given project's file. */
export function figmaNodeUrl(nodeId, project) {
  return figmaNodeUrlFor(asProject(project), nodeId);
}

/**
 * Decide one component's status, and SAY WHAT DECIDED IT.
 *
 * The second half matters as much as the first. `figmaCurrentDigest` is null
 * until someone runs `refresh-figma-digests.mjs`, and while it is null
 * `figma-drift` and `conflict` are not "absent", they are UNREACHABLE — no
 * amount of design change can produce them. The old function returned
 * `in-sync` in that state, which is how "nobody has ever looked at Figma"
 * came to render identically to "Figma matches". Every entry now carries
 * `driftBasis` and `figmaObserved` so a consumer can render the difference.
 *
 * Exported for libs/altitude-mcp/test/parity-status.mjs — production callers
 * go through `computeParity()`; nothing else should call this directly.
 *
 * @returns {{status:string, driftBasis:'contract'|'source-hash'|'never-synced',
 *            figmaObserved:boolean, codeDrift:boolean, figmaDrift:boolean,
 *            contractMismatches:number}}
 */
export function assessEntry(entry, current, context = {}) {
  const last = entry?.lastSync ?? {};

  /**
   * WHICH FILE WAS THIS OBSERVED AGAINST? Digests and node ids are FILE-SCOPED
   * (see .altitude/DS-PROJECTS.md, "Why instanceMap may be null"), so an
   * observation made against one Figma file says nothing about another. On
   * 2026-09-02 the southleft manifest was repointed to a re-duplicated file by
   * editing ONE line — `figmaFileId` — while all 24 `lastSync` stamps, the
   * `figmaLastRefreshed` date and 15 pinned node ids stayed behind from the
   * retired file. The engine happily reported 16 components `in-sync` with a
   * file it had never opened. Nothing was lying; nothing was checking.
   *
   * `observedFileKey` is now recorded per entry (and `figmaObservedFileId` at
   * manifest level as the fallback for entries stamped before this existed).
   * When it disagrees with the project's current file key the observation is
   * STALE: the digests are discarded, `figmaObserved` goes false, and the entry
   * degrades to the same reading as one that was never synced at all.
   *
   * `observationProvenance` reports which of the three cases applies, because a
   * consumer must be able to tell "verified against this file" from "we cannot
   * tell" — that distinction is the whole point of the honesty block below.
   */
  const currentFileKey = context.fileKey ?? null;
  const recordedFileKey = last.observedFileKey ?? context.manifestObservedFileKey ?? null;
  const staleObservation = Boolean(currentFileKey && recordedFileKey && recordedFileKey !== currentFileKey);
  let observationProvenance;
  if (staleObservation) observationProvenance = 'stale-file';
  else if (recordedFileKey && currentFileKey) observationProvenance = 'verified';
  else observationProvenance = 'unrecorded';

  /**
   * THE SET WAS LOOKED FOR AND NOT FOUND. `refresh-figma-digests.mjs` writes the sentinel
   * `figmaCurrentDigest: 'absent'` for a mapped set it cannot find live (deleted or renamed). It
   * used to be read as just another digest: truthy, so the entry counted as OBSERVED, and unequal
   * to `lastSync.figmaDigest`, so it read as Figma drift — "Figma ahead" / "both changed", with an
   * aiPrompt telling an agent the CODE was behind a set that does not exist (the docs site showed
   * exactly that for command-palette and ten southleft components). What was observed is that
   * there is no set: `missing-in-figma`, unobserved, flagged `figmaSetAbsent` so a consumer can
   * say "mapped to X, not found at the last refresh" rather than "never built".
   */
  const rawDigest = staleObservation ? null : (entry?.figmaCurrentDigest ?? null);
  const figmaSetAbsent = rawDigest === ABSENT_DIGEST;
  const observed = figmaSetAbsent ? null : rawDigest;
  const figmaObserved = observed !== null;

  if (entry?.excluded) {
    return { status: STATUS.EXCLUDED, driftBasis: 'never-synced', figmaObserved, codeDrift: false, figmaDrift: false, contractMismatches: 0, observationProvenance, staleObservation };
  }
  if (!entry?.figma?.name) {
    return { status: STATUS.MISSING_IN_FIGMA, driftBasis: 'never-synced', figmaObserved, codeDrift: false, figmaDrift: false, contractMismatches: 0, observationProvenance, staleObservation };
  }
  if (figmaSetAbsent) {
    return { status: STATUS.MISSING_IN_FIGMA, driftBasis: 'never-synced', figmaObserved: false, codeDrift: false, figmaDrift: false, contractMismatches: 0, observationProvenance, staleObservation, figmaSetAbsent: true };
  }
  if (staleObservation) {
    // The set may well exist in the new file, but nothing here has seen it.
    // "Code is ahead" is the honest reading, exactly as for a never-stamped entry.
    return {
      status: current.codeHash ? STATUS.CODE_DRIFT : STATUS.MISSING_IN_FIGMA,
      driftBasis: 'never-synced',
      figmaObserved: false,
      codeDrift: Boolean(current.codeHash),
      figmaDrift: false,
      contractMismatches: 0,
      observationProvenance,
      staleObservation,
    };
  }

  // Prefer the CONTRACT digest; fall back to the byte hash only for manifest
  // entries stamped before contracts existed. Which one ran is reported.
  let codeDrift;
  let driftBasis;
  if (last.contractDigest && current.contractDigest) {
    codeDrift = last.contractDigest !== current.contractDigest;
    driftBasis = 'contract';
  } else if (last.codeHash && current.codeHash) {
    codeDrift = last.codeHash !== current.codeHash;
    driftBasis = 'source-hash';
  } else {
    // Never stamped: the two sides have never been confirmed equal, so the
    // honest reading is "code is ahead", not "in sync".
    codeDrift = Boolean(current.codeHash);
    driftBasis = 'never-synced';
  }

  // A contract mismatch against an OBSERVED Figma set is a design-level
  // difference the digest comparison cannot express, and counts as Figma drift
  // on its own — the set no longer offers the variants the code declares.
  const contractMismatches = current.contractDiff?.mismatches?.length ?? 0;
  const digestDrift = Boolean(observed && last.figmaDigest && observed !== last.figmaDigest);
  const figmaDrift = digestDrift || contractMismatches > 0;

  let status = STATUS.IN_SYNC;
  if (codeDrift && figmaDrift) status = STATUS.CONFLICT;
  else if (codeDrift) status = STATUS.CODE_DRIFT;
  else if (figmaDrift) status = STATUS.FIGMA_DRIFT;

  return { status, driftBasis, figmaObserved, codeDrift, figmaDrift, contractMismatches, observationProvenance, staleObservation };
}

/**
 * Resolve the full component ROSTER for a project: base library components in
 * scope, with tags the project's `brandLibrary` SUPERSEDES replaced by that
 * brand's CEM record, plus brand-only additions. Shared by `computeParity()`
 * and `scripts/figma-parity/seed-manifest.mjs` so the two never drift on which
 * components exist for a project.
 *
 * THE BRAND LAYER (T7, spec 2026-08-23-process-audit-and-dev-workflow-coherence).
 * A project may declare `brandLibrary` — page-section components shipped in a
 * SEPARATE workspace/CEM on top of the shared library (Southleft's
 * @southleft/sl-web-components: hero, cta-band, marquee, logo-wall,
 * media-card, page-hero, section-header, plus a brand al-header/al-footer that
 * supersedes the base ones under the same tag). No `brandLibrary` (Altitude)
 * means `brandComponents`/`brandOnly` are empty and the roster is exactly the
 * base scope, unchanged from before this existed.
 *
 * Each roster item carries `origin` and `view` — a project record whose
 * `resolved.libraryRoot` points at whichever source backs it (base or brand),
 * so hashing/contract/story all read the right files while everything else
 * (docs base, prompts, figma config) stays the real project's.
 *
 * @param {object} p a RESOLVED project record (see `ds-project.mjs resolveProject`)
 */
export function resolveComponentRoster(p) {
  const allComponents = loadComponents();

  // SCOPE. A project may declare `library.components` — the subset of the shared
  // library that actually IS that design system. Southleft ships 21 of the 105
  // al-* components; without this it would report the other 84 as
  // "missing-in-figma" against its own file, which is noise, not a build list.
  // No allowlist (Altitude) means the project IS the whole library.
  const allowlist = p.library.components?.length ? new Set(p.library.components) : null;
  const baseInScope = allowlist ? allComponents.filter((c) => allowlist.has(c.tag)) : allComponents;
  const omittedByScope = allComponents.length - baseInScope.length;

  // A tag in the allowlist that the library does not have is a config error the
  // report should surface rather than silently drop.
  const unknownInScope = allowlist
    ? [...allowlist].filter((tag) => !allComponents.some((c) => c.tag === tag))
    : [];

  const brand = p.resolved.brandLibrary;
  const supersedes = brand?.supersedes ?? {};
  const brandComponents = brand
    ? loadComponentsFrom(brand.cem, `pnpm --filter ${brand.workspace} build:custom-elements.json`)
    : [];
  const brandByTag = new Map(brandComponents.map((c) => [c.tag, c]));
  const brandView = brand ? { ...p, resolved: { ...p.resolved, libraryRoot: brand.root } } : null;

  const roster = [];
  for (const c of baseInScope) {
    if (supersedes[c.tag] && brandByTag.has(c.tag)) {
      roster.push({ component: brandByTag.get(c.tag), origin: 'brand', view: brandView });
    } else {
      roster.push({ component: c, origin: 'base', view: p });
    }
  }
  const supersededTags = new Set(Object.keys(supersedes));
  const brandOnly = brandComponents.filter((c) => !supersededTags.has(c.tag));
  for (const bc of brandOnly) {
    roster.push({ component: bc, origin: 'brand', view: brandView });
  }

  return { roster, allComponents, baseInScope, allowlist, omittedByScope, unknownInScope, brandComponents, brandOnly };
}

/**
 * Compute the full parity report for ONE design-system project: one entry per
 * roster component (see `resolveComponentRoster`, joined to its story kind id —
 * the `<kind>` of the story fixture's `<kind>--<story>` ids), plus `figmaOnly`
 * sets that have no code component.
 *
 * `storyId` on each entry is DEPRECATED: it is the `<kind>--docs` id of a
 * Storybook autodocs page, and Storybook was retired on 2026-08-25, so it
 * resolves nowhere. It is still emitted because the response shape is
 * additive-only; read `kindId` (story fixture) or the docs URL instead.
 *
 * @param {object|string} [project] resolved project, id, or omit for default
 */
export function computeParity(project) {
  const p = asProject(project);
  const manifest = readManifest(p);
  const excludedByConfig = p.excluded ?? {};
  // library-scope, with a legacy fallback for any registry still carrying it
  // under `storybook` (that block is optional now — Southleft has none).
  const excludePrefixes = p.library?.excludeTitlePrefixes ?? p.storybook?.excludeTitlePrefixes ?? [];

  const { roster, allComponents, allowlist, omittedByScope, unknownInScope, brandComponents, brandOnly } =
    resolveComponentRoster(p);

  const entries = [];

  for (const { component: c, origin, view } of roster) {
    const entry = manifest?.components?.[c.tag] ?? null;
    const codeHash = hashComponentSource(c.modulePath, view);
    const contract = codeContract(c);
    const story = getStoryInfo(c.modulePath, view);
    // A set the last refresh could not find has no observed contract to diff against; whatever
    // `figmaContract` the manifest still holds was read from a set that is gone.
    const setAbsent = entry?.figmaCurrentDigest === ABSENT_DIGEST;
    const contractDiff = setAbsent ? null : diffFigmaContract(contract, entry?.figmaContract ?? null);

    // A config-level exclusion stands in for a manifest one, so a project whose
    // manifest has not been seeded yet still reports its known exclusions.
    const configExclusion = excludedReasonFor(excludedByConfig, c.tag);

    const assessed = manifest
      ? assessEntry(
          entry,
          { codeHash, contractDigest: digestOf(contract), contractDiff },
          { fileKey: p.figma.fileKey, manifestObservedFileKey: manifest.figmaObservedFileId ?? null },
        )
      : { status: STATUS.MISSING_IN_FIGMA, driftBasis: 'never-synced', figmaObserved: false, codeDrift: false, figmaDrift: false, contractMismatches: 0, observationProvenance: 'unrecorded', staleObservation: false };
    let status = assessed.status;
    if (!entry?.figma?.name && configExclusion) status = STATUS.EXCLUDED;

    // Foundations are code primitives (layout, icon runtime, motion, utilities)
    // — never Figma component sets. Don't flag them as "missing"; an explicit
    // figma mapping in the manifest still overrides this. The prefix list is
    // per-project config, not a hardcoded taxonomy.
    if (status === STATUS.MISSING_IN_FIGMA && excludePrefixes.some((pre) => story?.title?.startsWith(pre))) {
      status = STATUS.EXCLUDED;
    }

    // Enrichment only — see canvasContractDiffFor()'s own comment. `null`
    // (no canvas dump / no emitted contract on disk) contributes nothing
    // below; every field it adds is spread in conditionally so an entry with
    // no canvas dump is byte-identical to one computed before this existed.
    // Skipped for an absent set: a projection row describes a set that no longer exists, and an
    // empty disagreement list there rendered as "1:1 on every property" for nothing.
    const canvasDiff = assessed.figmaSetAbsent ? null : canvasContractDiffFor(p, c.tag);

    // T11 (spec 2026-08-25-contract-backed-figma-parity-and-generation):
    // OPTIONAL pass-through of the contract state `scripts/figma-parity/
    // mark-synced.mjs` stamped into `lastSync`, plus a live drift flag.
    // Guarded on `entry?.lastSync?.contractHash` existing, so an entry that
    // was never stamped with a contract hash (every entry as of this write)
    // triggers ZERO extra file reads and contributes NOTHING to `item` — the
    // same graceful-degradation discipline as `canvasDiff` above (T7): never
    // decides `status`, an annotation only.
    const stampedContractHash = entry?.lastSync?.contractHash ?? null;
    const contractDrifted = stampedContractHash ? contractFileHash(p, c.tag) !== stampedContractHash : false;

    const item = {
      tag: c.tag,
      title: story?.title ?? null,
      kindId: story ? story.storyId.replace(/--docs$/, '') : null,
      storyId: story?.storyId ?? null,
      status,
      /** `'base'` — @southleft/al-web-components, or `'brand'` — this project's
       * `brandLibrary` (hash/contract sourced from the brand CEM/directory). */
      origin,
      figma: entry?.figma?.name
        ? { name: entry.figma.name, nodeId: entry.figma.nodeId ?? null, url: figmaNodeUrl(entry.figma.nodeId, p) }
        : null,
      codeHash,
      /** Digest of the PUBLIC SURFACE (see `codeContract`) — the drift signal. */
      contractDigest: digestOf(contract),
      /** Sizes, so a consumer can show what was compared without the payload. */
      contractShape: {
        attributes: contract.attributes.length,
        slots: contract.slots.length,
        events: contract.events.length,
        cssParts: contract.cssParts.length,
        cssProperties: contract.cssProperties.length,
      },
      /** Property-level diff against the observed Figma set, or null if unobserved. */
      contractDiff,
      /** Which comparison decided `status`, and whether Figma was ever read. */
      driftBasis: assessed.driftBasis,
      figmaObserved: assessed.figmaObserved,
      /** 'verified' | 'unrecorded' | 'stale-file' — see assessEntry(). A
       * 'stale-file' entry was last observed against a DIFFERENT Figma file,
       * so its digests and pinned node id are ghosts and were discarded. */
      observationProvenance: assessed.observationProvenance,
      ...(assessed.staleObservation ? { staleObservation: true } : {}),
      /** OPTIONAL — present (true) only when the manifest maps this tag to a Figma set that the
       * last refresh looked for and did NOT find (deleted or renamed). The status is then
       * `missing-in-figma`, and the `figma` mapping below is what the manifest still says, not
       * something that was seen. See assessEntry(). */
      ...(assessed.figmaSetAbsent ? { figmaSetAbsent: true } : {}),
      lastSync: entry?.lastSync ?? null,
      figmaCurrentDigest: entry?.figmaCurrentDigest ?? null,
      note: entry?.note ?? configExclusion ?? null,
      /** OPTIONAL — present only when a canvas dump exists on disk (see
       * canvasContractDiffFor()). Property-level disagreements between the
       * emitted code contract and the live-extracted canvas contract, from
       * contract-diff.mjs. Never decides `status`; enriches it. */
      ...(canvasDiff
        ? {
            disagreements: canvasDiff.disagreements,
            canvasContractDiff: {
              compared: canvasDiff.compared,
              skipped: canvasDiff.skipped,
              /** 'live-dump' | 'projection'. A projected comparison is a
               * point-in-time read of a file nobody opened during this run — a
               * consumer that renders the two identically is lying about how
               * fresh its facts are. */
              source: canvasDiff.source,
              ...(canvasDiff.sourceStamp ? { sourceStamp: canvasDiff.sourceStamp } : {}),
            },
            disagreementSource: canvasDiff.source,
          }
        : {}),
      /** OPTIONAL — present only when `mark-synced.mjs` stamped a contract
       * hash for this component (T11). `contractDrifted: true` means the
       * TRACKED contract file has changed since that stamp — the contract
       * itself needs re-review, independent of `status` (which stays
       * digest-driven; this is an annotation, not a new status). */
      ...(stampedContractHash
        ? {
            contractHash: stampedContractHash,
            contractVersion: entry?.lastSync?.contractVersion ?? null,
            ...(contractDrifted ? { contractDrifted: true } : {}),
          }
        : {}),
    };
    // LAZY, cached on first read (R5, spec 2026-08-27-parity-system-audit-
    // remediation). The prompt is a multi-paragraph string built per entry;
    // eager construction paid that cost ~105× per report even for consumers
    // that never read it — publicParityReport() (the docs build) drops the
    // field without touching it, and a single-tag MCP query serializes one.
    // The getter is enumerable, so JSON.stringify(report) still includes
    // aiPrompt exactly as before — full-report consumers see identical bytes.
    let builtPrompt;
    Object.defineProperty(item, 'aiPrompt', {
      enumerable: true,
      configurable: true,
      get() {
        builtPrompt ??= buildAiPrompt(item, p);
        return builtPrompt;
      },
    });
    entries.push(item);
  }

  const figmaOnly = (manifest?.figmaOnly ?? []).map((f) => ({
    tag: null,
    title: null,
    kindId: null,
    storyId: null,
    status: STATUS.MISSING_IN_CODE,
    figma: { name: f.name, nodeId: f.nodeId ?? null, url: figmaNodeUrl(f.nodeId, p) },
    note: f.note ?? null,
    aiPrompt: buildAiPrompt({ tag: null, status: STATUS.MISSING_IN_CODE, figma: f }, p),
  }));

  const summary = {};
  for (const s of Object.values(STATUS)) summary[s] = 0;
  for (const e of [...entries, ...figmaOnly]) summary[e.status] += 1;

  /**
   * THE HONESTY BLOCK. Without it, a report where nobody has ever read Figma is
   * byte-identical in shape to one where Figma matches — which is how
   * `figma-drift: 0` came to mean two opposite things. `mapped` vs `observed`
   * is the distinction: a status is only trustworthy for the observed ones.
   */
  const mapped = entries.filter((e) => e.figma);
  const observation = {
    figmaLastRefreshed: manifest?.figmaLastRefreshed ?? null,
    everObserved: Boolean(manifest?.figmaLastRefreshed),
    mappedComponents: mapped.length,
    observedComponents: mapped.filter((e) => e.figmaObserved).length,
    /** Statuses that cannot occur at all while nothing has been observed. */
    unreachableStatuses: mapped.some((e) => e.figmaObserved) ? [] : [STATUS.FIGMA_DRIFT, STATUS.CONFLICT],
    driftBasis: entries.reduce((acc, e) => {
      acc[e.driftBasis] = (acc[e.driftBasis] ?? 0) + 1;
      return acc;
    }, {}),
    contractsCompared: entries.filter((e) => e.contractDiff).length,
    /**
     * FILE PROVENANCE. `observedFileId` is the file the digests in this manifest
     * were actually read from; `fileId` is the file the project points at today.
     * When they differ, every observation is stale — see assessEntry(). Counting
     * the three provenance states here is what makes a repoint visible in the
     * summary instead of only in individual entries.
     */
    fileId: p.figma.fileKey,
    observedFileId: manifest?.figmaObservedFileId ?? null,
    fileRepointed: Boolean(manifest?.figmaObservedFileId && manifest.figmaObservedFileId !== p.figma.fileKey),
    provenance: entries.reduce((acc, e) => {
      acc[e.observationProvenance] = (acc[e.observationProvenance] ?? 0) + 1;
      return acc;
    }, {}),
    refreshCommand: `node scripts/figma-parity/refresh-figma-digests.mjs${p.isDefault ? '' : ` --project ${p.id}`}`,
  };

  /**
   * PROPERTY-LEVEL DISAGREEMENTS — the number the coarse status hides.
   *
   * `contract-diff.mjs` has always computed these per entry, but only the seven
   * status buckets reached `summary`, so a component could read green while
   * carrying twenty property-level disagreements against the live canvas. The
   * tracked answer key (.altitude/ai-readiness/drift-cases.altitude.json) counted
   * 448 across 35 pairs with only 2 clean, and nothing surfaced it.
   *
   * `pairsCompared` is the honest denominator: canvas dumps are gitignored, so in
   * CI and on the deployed docs site this block reports zero pairs compared
   * rather than zero disagreements. Those are different claims and must not
   * render identically.
   */
  const withDisagreements = entries.filter((e) => Array.isArray(e.disagreements));
  const disagreementSummary = {
    pairsCompared: withDisagreements.length,
    pairsClean: withDisagreements.filter((e) => e.disagreements.length === 0).length,
    /** Where each compared pair's facts came from. A run that compared 36
     * pairs from the tracked projection is a different claim from one that
     * read 36 live canvas dumps, and must not report as the same thing. */
    bySource: withDisagreements.reduce((acc, e) => {
      const src = e.disagreementSource ?? 'live-dump';
      acc[src] = (acc[src] ?? 0) + 1;
      return acc;
    }, {}),
    total: withDisagreements.reduce((n, e) => n + e.disagreements.length, 0),
    byKind: withDisagreements.reduce((acc, e) => {
      for (const d of e.disagreements) {
        const kind = d.kind ?? 'unknown';
        acc[kind] = (acc[kind] ?? 0) + 1;
      }
      return acc;
    }, {}),
    /** Worst offenders first, so a reader sees where to start. */
    worst: withDisagreements
      .filter((e) => e.disagreements.length > 0)
      .map((e) => ({ tag: e.tag, count: e.disagreements.length }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
  };

  return {
    generated: new Date().toISOString(),
    observation,
    project: p.id,
    projectName: p.name,
    brand: p.brand,
    figmaFileId: p.figma.fileKey,
    figmaFileName: p.figma.fileName,
    figmaFileUrl: p.resolved.figmaUrlBase,
    manifestPresent: Boolean(manifest),
    figmaLastRefreshed: manifest?.figmaLastRefreshed ?? null,
    scope: {
      // `false` = this project is the whole library (no allowlist declared).
      allowlisted: Boolean(allowlist),
      // Total roster size — base components in scope (supersessions included,
      // counted once) plus brand-only additions. `entries.length` always equals this.
      inScope: roster.length,
      libraryTotal: allComponents.length,
      omittedByScope,
      // Allowlisted tags the library does not actually export — a config typo.
      unknownInScope,
      // The BRAND layer (null-safe: 0 for a project with no `brandLibrary`).
      brandComponents: brandComponents.length,
      brandOnly: brandOnly.length,
    },
    summary,
    disagreements: disagreementSummary,
    components: entries,
    figmaOnly,
  };
}

// ── AI prompt generation ────────────────────────────────────────────────

/**
 * The two steps every reconciliation opens with: load the method skill, then
 * prove you are pointed at the right Figma file. Both are project-derived —
 * the file name/key and the decoy warning come from `.altitude/ds-projects.json`.
 */
function pipelineFor(p) {
  const { skillName, skillPath, skillTrapCount } = p.prompts;
  const traps = skillTrapCount ? `, and ${skillTrapCount} traps that each cost an hour` : '';
  const decoyWarning = (p.figma.decoys ?? []).length
    ? ` Never the ${(p.figma.decoys ?? []).map((d) => `"${d.fileName}"`).join(' / ')} decoy.`
    : '';
  return [
    `1. Load the \`${skillName}\` skill (${skillPath}) and read it FULLY before touching Figma — it names the canonical file, the conventions${traps}.`,
    `2. Confirm the target file with figma_get_status: "${p.figma.fileName}" (${p.figma.fileKey}).${decoyWarning}`,
  ];
}

/**
 * The compact "What disagrees:" block — one line per property-level
 * disagreement from `contract-diff.mjs`, when a canvas dump made them
 * available (see `canvasContractDiffFor()` in computeParity()). Named exact
 * deltas so the copy-paste reconciliation prompt says WHICH prop/variant
 * value/state/token binding disagrees, not just that the status is drift.
 * `[]` when `item.disagreements` is absent or empty — no canvas dump, or a
 * clean compare — so a component with nothing to say gets nothing appended.
 */
function disagreementsSection(item) {
  if (!item.disagreements?.length) return [];
  const lines = item.disagreements.map((d) => {
    const code = Array.isArray(d.code) ? d.code.join(', ') : (d.code ?? '—');
    const canvas = Array.isArray(d.canvas) ? d.canvas.join(', ') : (d.canvas ?? '—');
    return `  - [${d.dimension}] ${d.key} (${d.kind}) — code: ${code} / canvas: ${canvas}`;
  });
  return ['', `What disagrees (${item.disagreements.length}, from the canvas contract diff):`, ...lines];
}

/**
 * The verify-then-stamp footer.
 *
 * T1 (spec 2026-08-29-parity-judgement-gates-and-evals) made this an ORDER,
 * not a suggestion: check-parity.mjs now exits non-zero on a real miss and
 * writes a receipt, and mark-synced.mjs refuses to stamp a component with no
 * fresh passing receipt for it. The footer names the component in the verify
 * command too — the old text told an agent to run a bare check-parity, whose
 * default target list is 14 molecules and therefore would not have covered
 * the component it had just reconciled.
 */
function promptFooter(tag, p) {
  const projectFlag = p.isDefault ? '' : ` --project ${p.id}`;
  const t = tag ?? '<tag>';
  return [
    `Verify with: node ${p.prompts.atomsScriptsDir}/check-parity.mjs${projectFlag} ${t}`,
    `  It exits non-zero on a real miss and writes a receipt. Do not stamp until it passes.`,
    `Then stamp the sync so it reports in-sync: node ${p.prompts.parityScriptsDir}/mark-synced.mjs${projectFlag} ${t}`,
    `  This REFUSES to stamp without that fresh passing receipt. If you verified it another way, say so explicitly: --human-verified "<reason>" — it is recorded in the manifest as a human call, not a measurement.`,
  ];
}

/**
 * A copy-paste prompt for an AI agent to reconcile ONE component, targeted at
 * one design-system project. Every path, file key, skill and command below is
 * read from the project record — nothing about it is Altitude-specific.
 *
 * @param {object} item a parity report entry
 * @param {object|string} [project] resolved project, id, or omit for default
 */
export function buildAiPrompt(item, project) {
  const p = asProject(project);
  const PIPELINE = pipelineFor(p);
  const opsDir = p.paths.opsDir;
  const libRoot = p.library.root;
  const atoms = p.prompts.atomsScriptsDir;
  const pagePrefix = p.figma.componentPagePrefix ?? '';

  const head = item.tag
    ? `Reconcile Figma <-> code parity for the ${p.name} component \`${item.tag}\`` +
      (item.figma?.name ? ` (Figma set "${item.figma.name}"${item.figma.nodeId ? `, node ${item.figma.nodeId}` : ', resolved by name'})` : '') +
      '.'
    : `Reconcile Figma <-> code parity for the ${p.name} Figma set "${item.figma?.name}" (no code component exists).`;

  const context = `Target Figma file: "${p.figma.fileName}" (${p.figma.fileKey}) — ${p.resolved.figmaUrlBase}`;

  const byStatus = {
    [STATUS.IN_SYNC]: ['Status: in-sync. Nothing to do unless you have reason to re-verify; if so run the parity check below.'],
    [STATUS.CODE_DRIFT]: [
      `Status: CODE DRIFT — the component source in ${libRoot} changed since the last confirmed sync, so Figma is behind.`,
      'Push the code truth into Figma:',
      ...PIPELINE,
      `3. Regenerate ops: node ${atoms}/measure-components.mjs && node ${atoms}/build-component-ops.mjs`,
      `4. Repair the existing Figma set IN PLACE from ${opsDir}/${item.tag}.json (never delete+rebuild a pinned atom set — that discards the property surface and mints new node ids).`,
    ],
    [STATUS.FIGMA_DRIFT]: [
      'Status: FIGMA DRIFT — the Figma set changed since the last confirmed sync, so code is behind.',
      'First decide direction with a human if possible: adopt the Figma change into code, or revert Figma to the code truth.',
      ...PIPELINE,
      `3. Diff what changed: figma_analyze_component_set on the set, compare against ${opsDir}/${item.tag}.json (the code-derived truth).`,
      `4. If adopting into code: change the component source/tokens in ${libRoot} accordingly (tokens flow through the DTCG pipeline — see ${p.prompts.docPath ?? '.altitude/FIGMA-SYNC.md'}). If reverting Figma: repair the set in place from the ops file.`,
    ],
    [STATUS.CONFLICT]: [
      'Status: CONFLICT — BOTH sides changed since the last confirmed sync. Do not overwrite either side blindly.',
      ...PIPELINE,
      `3. Enumerate both deltas: regenerate ops (measure-components.mjs + build-component-ops.mjs) for the code side; figma_analyze_component_set for the Figma side; diff against the manifest's lastSync digests.`,
      '4. Merge deliberately: apply the intended changes to whichever side should win, per property — record the decision as a Monday Morning note.',
    ],
    [STATUS.MISSING_IN_FIGMA]: [
      item.figmaSetAbsent
        ? `Status: MISSING IN FIGMA — the manifest maps this component to the set "${item.figma?.name}", but the last refresh of "${p.figma.fileName}" found no set by that name: it was deleted or renamed. If it was RENAMED, re-map the manifest entry's figma.name to the live set and refresh; do not rebuild it (a rebuild mints new node ids and orphans every instance). Only if it is really gone, build it:`
        : `Status: MISSING IN FIGMA — this component exists in code but has no Figma component set in "${p.figma.fileName}".`,
      ...PIPELINE,
      `3. Regenerate ops: node ${atoms}/measure-components.mjs && node ${atoms}/build-component-ops.mjs`,
      `4. Build the page + set from ops: node ${atoms}/build-page.mjs (atoms) or build-molecules.mjs (molecules — placement comes from ${atoms}/tiers.mjs). Follow the library conventions: page "${pagePrefix}<Component>", Labels/Instances/COMPONENT SET, State axis, Title Case variant values.`,
      `5. Pin the new set: add the tag -> node id mapping to ${atoms}/instance-map.mjs and the manifest (seed-manifest.mjs --force merges it).`,
    ],
    [STATUS.EXCLUDED]: ['Status: excluded — this component is deliberately not represented in Figma (see the manifest note). Nothing to do.'],
    [STATUS.MISSING_IN_CODE]: [
      `Status: MISSING IN CODE — this Figma set has no corresponding ${p.library.workspace} component.`,
      `Decide with a human whether it should exist in code. If yes: scaffold with \`pnpm --filter ${p.library.workspace} plop\`, follow ${p.prompts.guardrailsDoc ?? 'AGENTS.md'} guardrails (arrangement belongs to <${p.library.tagPrefix}layout>; no new *-group wrappers), and bind styles to the same tokens the Figma set uses.`,
    ],
  };

  return [
    head,
    context,
    '',
    ...(byStatus[item.status] ?? []),
    ...disagreementsSection(item),
    '',
    ...promptFooter(item.tag, p),
  ].join('\n');
}

// ── the public projection ───────────────────────────────────────────────

/**
 * `computeParity()` for a PUBLIC consumer — the docs site, which is deployed to
 * the open internet.
 *
 * The full report is an internal tool's output and reads like one. Every entry
 * carries an `aiPrompt` that names the Figma FILE KEY, the component's NODE ID,
 * the path of every script in `scripts/figma-atoms/` and `scripts/figma-parity/`,
 * the skill file under `.claude/`, and the decoy-file warning. None of that is
 * documentation; it is a map of this repo's internals and a set of handles on a
 * private Figma file, and shipping it to altitude.pages.dev publishes both.
 *
 * This projection is an ALLOWLIST, not a redaction pass: it builds new objects
 * from named fields, so a field added to the engine later is absent here until
 * somebody adds it deliberately. `apps/docs/scripts/check-status-panels.mjs`
 * greps the BUILT html for the leaks this is meant to prevent, so the rule is
 * enforced against the output rather than trusted here.
 *
 * @param {object|string} [project] resolved project, id, or omit for default
 */
export function publicParityReport(project) {
  const full = computeParity(project);
  return {
    generated: full.generated,
    project: full.project,
    projectName: full.projectName,
    brand: full.brand,
    figmaFileName: full.figmaFileName,
    /**
     * The file URL and, per component below, the node id — so the docs can offer
     * "Open in Figma" on each component page (owner decision 2026-08-31).
     *
     * This REVERSES the previous rule here ("Name only — never `figmaFileId`,
     * and never a node-scoped deep link"). What has NOT changed: the decoy file
     * keys, the ops/scripts/skill paths and the `aiPrompt` reconciliation string
     * are still withheld, and apps/docs/scripts/check-status-panels.mjs still
     * fails the build if any of those reach the published HTML. The relaxation
     * is exactly one link target, not the whole projection.
     */
    figmaFileUrl: full.figmaFileUrl ?? null,
    manifestPresent: full.manifestPresent,
    observation: {
      figmaLastRefreshed: full.observation.figmaLastRefreshed,
      everObserved: full.observation.everObserved,
      mappedComponents: full.observation.mappedComponents,
      observedComponents: full.observation.observedComponents,
      unreachableStatuses: full.observation.unreachableStatuses,
      driftBasis: full.observation.driftBasis,
      contractsCompared: full.observation.contractsCompared,
      /**
       * Provenance COUNTS and the repoint flag — deliberately not the file keys
       * themselves. `observedFileId` and `fileId` are Figma file keys, which
       * this projection has always withheld and which
       * apps/docs/scripts/check-status-panels.mjs re-checks the built HTML for.
       * A reader needs to know that every observation is stale, not which file
       * it was stale against.
       */
      provenance: full.observation.provenance,
      fileRepointed: full.observation.fileRepointed,
    },
    scope: full.scope,
    summary: full.summary,
    /**
     * Property-level disagreement TOTALS. Counts and component tags only — no
     * node ids, no file keys, no script paths. `pairsCompared` is the honest
     * denominator: canvas dumps are gitignored, so on the deployed site this
     * reads zero pairs compared rather than zero disagreements, and those are
     * different claims that must not render the same way.
     */
    disagreements: full.disagreements,
    components: full.components.map((c) => ({
      tag: c.tag,
      status: c.status,
      origin: c.origin,
      driftBasis: c.driftBasis,
      figmaObserved: c.figmaObserved,
      /** 'verified' | 'unrecorded' | 'stale-file'. A bare "NEVER OBSERVED"
       * cannot distinguish "nobody has looked yet" from "what we recorded was
       * read from a file this project no longer points at" — and those call for
       * different actions. The file key itself stays withheld. */
      observationProvenance: c.observationProvenance ?? 'unrecorded',
      figmaSetName: c.figma?.name ?? null,
      /** Node id — published so the docs can deep-link to THIS component's set
       * rather than dropping the reader at the file root. See figmaFileUrl.
       * Null for a set the last refresh could not find: a deep link to it lands
       * on nothing, which is worse than no link. */
      figmaNodeId: c.figmaSetAbsent ? null : (c.figma?.nodeId ?? null),
      /** True when the mapped set was looked for and not found (see assessEntry()). */
      figmaSetAbsent: Boolean(c.figmaSetAbsent),
      lastSyncDate: c.lastSync?.date ?? null,
      contractShape: c.contractShape,
      contractDiff: c.contractDiff
        ? {
            checked: c.contractDiff.checked,
            mismatches: c.contractDiff.mismatches.map((m) => ({
              property: m.property,
              kind: m.kind,
              codeOptions: m.code.length,
              figmaOptions: m.figma.length,
            })),
            relabelled: c.contractDiff.matched.filter((m) => m.relabelled).map((m) => m.property),
          }
        : null,
      /** OPTIONAL — present only when a canvas dump made a property-level
       * diff possible (see canvasContractDiffFor() in computeParity()).
       * Every field here is a component/prop/token/state NAME, never a
       * Figma file key, node id or script path — safe for the public site;
       * apps/docs/scripts/check-status-panels.mjs still re-checks the built
       * output for those leaks regardless. */
      /** 'live-dump' | 'projection' | null — see canvasContractDiffFor(). A
       * hash-free provenance label; no file key, node id or path. */
      disagreementSource: c.disagreementSource ?? null,
      disagreements: c.disagreements
        ? c.disagreements.map((d) => ({
            dimension: d.dimension,
            key: d.key,
            kind: d.kind,
            code: d.code,
            canvas: d.canvas,
            detail: d.detail,
          }))
        : null,
      note: c.note,
    })),
  };
}
