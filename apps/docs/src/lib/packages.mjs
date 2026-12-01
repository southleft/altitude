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

const PUBLISHED = (() => {
  try {
    return JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')).packages ?? {};
  } catch {
    return {};
  }
})();

/** The name a consumer installs for `workspaceName`, or the workspace name when unpublished. */
export function publishedName(workspaceName) {
  if (!workspaceName) return workspaceName;
  return PUBLISHED[workspaceName] ?? workspaceName;
}
