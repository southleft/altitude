/**
 * Contract-sourced defaults for the docs playground's icon-slot demo (T24).
 *
 * `.altitude/contracts/<project>/<tag>.contract.json` is the source of truth
 * the Figma generator already reads for `slots[].figmaPlaceholder` — the
 * icon a `before`/`after` slot renders by default in the Figma component
 * (see `scripts/contracts/generate-figma.mjs`). This module reads the same
 * file, for the same reason: a starting glyph before the reader has typed
 * anything into the playground's icon search.
 *
 * PER PROJECT, NOT PER LIBRARY. `.altitude/contracts/` has one directory per
 * design-system project (`altitude/`, `southleft/`) because the same tag can
 * carry different contracts in each — so this is looked up by
 * `(project.id, component.tag)`, not cached across projects.
 *
 * `figmaPlaceholder` NAMES A PHOSPHOR CATALOG ENTRY (T25, spec 2026-08-25-
 * contract-backed-figma-parity-and-generation) — `libs/al-web-components/
 * components/icon/catalog.ts` + `phosphor/*.ts` — the design-system's own
 * icon library, not a Figma-side name. Figma's real component sets predate
 * the Phosphor library and used a now-retired "🛠 Icons" page (old names like
 * `done-circle`/`send`); those were resolved by hand to their nearest
 * Phosphor equivalent (`check-circle`/`paper-plane`) and the CONTRACT was
 * updated to store the Phosphor name directly, so this module needs no
 * translation table of its own — a contract's `figmaPlaceholder` is always
 * already a valid catalog name. (`scripts/contracts/generate-figma.mjs`
 * resolving a Phosphor name against the Figma-side Phosphor library is
 * separate, follow-up work — not this module's concern.)
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';

const CONTRACTS_ROOT = path.join(repoRoot(), '.altitude', 'contracts');

const CONTRACT_CACHE = new Map();

function loadContract(projectId, tag) {
  const key = `${projectId}/${tag}`;
  if (CONTRACT_CACHE.has(key)) return CONTRACT_CACHE.get(key);
  const file = path.join(CONTRACTS_ROOT, projectId, `${tag}.contract.json`);
  const contract = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  CONTRACT_CACHE.set(key, contract);
  return contract;
}

/** The component's contract for one project, or null when none is emitted. */
export function contractFor(projectId, tag) {
  return loadContract(projectId, tag);
}

/**
 * How each prop maps onto the Figma set — from the contract, which is the
 * record generation, parity and Code Connect all read (`bindings.figma` per
 * prop). `null` means the contract has no Figma binding for the prop at all;
 * `omit` means it was decided that Figma has no property for it.
 *
 * @returns {Map<string, { kind: 'variant'|'boolean'|'text'|'instance'|'omit'|'unmapped', property: string|null, options: string[], label: string }> | null}
 *   null when the project has no contract for this component.
 */
export function figmaMappingFor(projectId, tag) {
  const contract = loadContract(projectId, tag);
  if (!contract) return null;
  const map = new Map();
  for (const prop of contract.props ?? []) {
    const figma = prop.bindings?.figma ?? null;
    let entry;
    if (!figma) {
      entry = { kind: 'unmapped', property: null, options: [], label: 'not mapped' };
    } else if (figma.omit) {
      entry = { kind: 'omit', property: null, options: [], label: 'omitted — no Figma property' };
    } else {
      const kind = String(figma.kind ?? '').toLowerCase() || 'unmapped';
      const options = Array.isArray(figma.options) ? figma.options : [];
      entry = {
        kind,
        property: figma.property ?? null,
        options,
        label: `${figma.property ?? '?'} (${kind}${options.length ? `: ${options.join(' / ')}` : ''})`,
      };
    }
    map.set(prop.name, entry);
    if (prop.bindings?.code?.attribute && prop.bindings.code.attribute !== prop.name) {
      map.set(prop.bindings.code.attribute, entry);
    }
  }
  return map;
}

const CODE_CONNECT_ROOT = path.join(repoRoot(), '.altitude', 'code-connect');
const SKIPPED_CACHE = new Map();

function skippedReport(projectId) {
  if (SKIPPED_CACHE.has(projectId)) return SKIPPED_CACHE.get(projectId);
  const file = path.join(CODE_CONNECT_ROOT, projectId, 'skipped.json');
  let data = null;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    data = null;
  }
  SKIPPED_CACHE.set(projectId, data);
  return data;
}

/**
 * The component's Figma Code Connect state, from the generated files on disk
 * (`scripts/contracts/build-code-connect.mjs` writes them; `.altitude/CODE-CONNECT.md`).
 *
 * `generated` means the files exist in the repo. It never means PUBLISHED:
 * publishing to Figma is an owner-driven step this repo does not automate, and
 * nothing here can observe whether it happened — so the state says so instead
 * of implying Dev Mode shows these snippets.
 *
 * @returns {{ state: 'generated'|'skipped'|'none', surfaces: string[], files: string[], reason: string|null }}
 */
export function codeConnectFor(projectId, tag) {
  const dir = path.join(CODE_CONNECT_ROOT, projectId);
  const rel = (name) => `.altitude/code-connect/${projectId}/${name}`;
  if (!fs.existsSync(dir)) {
    return {
      state: 'none',
      surfaces: [],
      files: [],
      reason: `No Code Connect files are generated for this design system (${rel('')} does not exist).`,
    };
  }
  // Code Connect CLI 2.x template files: `.figma.ts` for BOTH labels (the CLI
  // treats only .figma.ts/.figma.js as templates), Web Components first.
  const wc = `${tag}.wc.figma.ts`;
  const react = `${tag}.react.figma.ts`;
  const surfaces = [];
  const files = [];
  if (fs.existsSync(path.join(dir, wc))) {
    surfaces.push('web-components');
    files.push(rel(wc));
  }
  if (fs.existsSync(path.join(dir, react))) {
    surfaces.push('react');
    files.push(rel(react));
  }
  if (surfaces.length) {
    return {
      state: 'generated',
      surfaces,
      files,
      reason: 'Generated from the contract; not published from this repo (publishing is an owner-driven step — .altitude/CODE-CONNECT.md).',
    };
  }
  const skipped = skippedReport(projectId);
  const reason = skipped?.componentsWithoutFigmaNodeId?.includes(tag)
    ? 'Not generated: the contract pins no Figma node id for this component, so there is no set to connect.'
    : 'Not generated for this component (see skipped.json beside the generated files).';
  return { state: 'skipped', surfaces: [], files: [], reason };
}

/** Used when a slot has no contract, or a contract slot has no placeholder. */
const FALLBACK_ICON = { before: 'check-circle', after: 'arrow-right' };

/**
 * Default icon names for a component's `before`/`after` slots, for the
 * project the docs page is currently rendering.
 *
 * @param {string} projectId  `.altitude/ds-projects.json` project id (e.g. `altitude`)
 * @param {string} tag        the component's custom-element tag (e.g. `al-button`)
 * @returns {{ before: string, after: string }}
 */
export function iconSlotDefaults(projectId, tag) {
  const contract = loadContract(projectId, tag);
  const slotByName = new Map((contract?.slots ?? []).map((s) => [s.name, s]));
  const resolve = (side) => slotByName.get(side)?.figmaPlaceholder || FALLBACK_ICON[side];
  return { before: resolve('before'), after: resolve('after') };
}
