/**
 * token-names.mjs — how a DTCG path becomes a token name here, and which v3
 * name a v2 name now lives under.
 *
 * The emitted CSS name drops the `@` (group default) segment, and so does every
 * name this server reports. During the v3 token migration
 * (.altitude/TOKEN-ARCHITECTURE.md) every v2 name is still emitted beside its
 * successor; `.altitude/token-rename-map.json` says which successor, and this
 * server answers for both names. The map is optional: without it, v2 names are
 * simply unknown.
 */
import { existsSync, readFileSync } from 'node:fs';
import { PATHS } from './paths.mjs';

/** DTCG path segments -> `al-…` name, `@` dropped (as the token build names it). */
export const nameFromSegments = (segments) => `al-${segments.filter((s) => s !== '@').join('-')}`;

let successors = null;

/** `al-<v2 name>` -> `al-<v3 name>` for every renamed or private v2 token. */
export function v2Successors() {
  if (successors) return successors;
  successors = new Map();
  const file = PATHS.tokenRenameMap;
  if (!file || !existsSync(file)) return successors;
  try {
    const { entries } = JSON.parse(readFileSync(file, 'utf8'));
    for (const [oldCss, e] of Object.entries(entries ?? {})) {
      const to = e.status === 'renamed' ? e.new : e.status === 'private' && e.path ? `--${nameFromSegments(e.path.split('.'))}` : null;
      if (to) successors.set(oldCss.replace(/^--/, ''), to.replace(/^--/, ''));
    }
  } catch {
    /* an unreadable map leaves v2 names unknown, never wrong */
  }
  return successors;
}
