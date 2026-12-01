/**
 * PUBLISHED PACKAGE NAMES — what a consumer installs, as opposed to what the
 * workspace is called inside this repo.
 *
 * The libraries are workspaces named `@southleft/al-web-components` and
 * `@southleft/al-react`, but npm carries them as `altitude-web-components` and
 * `altitude-react` (the scoped names answer 404). Every install line and every
 * import specifier the site prints for a reader to copy must therefore name the
 * published package, while the site's OWN imports (Shell.astro, LiveRuntime,
 * motion.mjs …) keep resolving the workspace. Hand-written samples write the
 * published name literally, and `scripts/check-exports-map.js` resolves those
 * specifiers through this same map. The map lives in
 * `.altitude/published-packages.json` so `scripts/build-root-llms.mjs` reads the
 * same fact; a workspace it does not list is unpublished and keeps its name.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';

const MAP_PATH = path.join(repoRoot(), '.altitude', 'published-packages.json');

const MAP = (() => {
  try {
    return JSON.parse(fs.readFileSync(MAP_PATH, 'utf8'));
  } catch {
    return {};
  }
})();
const PUBLISHED = MAP.packages ?? {};
const RELEASED = MAP.released ?? {};

const workspaceVersion = (dir) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(repoRoot(), ...dir.split('/'), 'package.json'), 'utf8')).version ?? null;
  } catch {
    return null;
  }
};

/** The name a consumer installs for `workspaceName`, or the workspace name when unpublished. */
export function publishedName(workspaceName) {
  if (!workspaceName) return workspaceName;
  return PUBLISHED[workspaceName] ?? workspaceName;
}

/**
 * Whether `tag` is MISSING from the published release of `workspaceName`:
 * `{ package, version }` (e.g. `altitude-web-components`, `2.0.0`) when the
 * workspace has the element but that published version does not, else null.
 *
 * `released[workspace].elements` in `.altitude/published-packages.json` is the
 * measured tag list of the published tarball. The answer retires itself on
 * release: once the workspace's own version has moved past the recorded one,
 * the list is stale and every element counts as released. A workspace with no
 * `released` entry has nothing recorded, so nothing is claimed.
 */
export function unreleasedIn(workspaceName, tag) {
  const entry = RELEASED[workspaceName];
  if (!entry || !Array.isArray(entry.elements) || !tag) return null;
  if (entry.dir && workspaceVersion(entry.dir) !== entry.version) return null;
  if (entry.elements.includes(tag)) return null;
  return { package: publishedName(workspaceName), version: entry.version };
}

/** The one sentence every surface prints for an element `unreleasedIn` flags. */
export function unreleasedSentence(release) {
  return `Not in ${release.package}@${release.version}: this element is available from the next release, so the install and import lines below do not work against ${release.version}.`;
}
