// WORKSPACE name -> the name npm PUBLISHES it under, from
// .altitude/published-packages.json — the same map apps/docs/src/lib/packages.mjs
// and scripts/build-root-llms.mjs read. Anything this server hands a CONSUMER to
// install or import (an import snippet, a stylesheet specifier) names the
// published package: the workspace names (`@southleft/al-*`) answer 404 on npm.
// Anything about this repo (`pnpm --filter …` hints) keeps the workspace name.
//
// A static JSON import, not `readFileSync`, so worker.mjs (no filesystem) can
// use it too — see registry-data.mjs for why.
import publishedPackages from '../../../../.altitude/published-packages.json' with { type: 'json' };

const PUBLISHED = publishedPackages?.packages ?? {};

/** The name a consumer installs for `workspaceName`; a workspace the map does not list is unpublished and keeps its name. */
export function publishedName(workspaceName) {
  return PUBLISHED[workspaceName] ?? workspaceName;
}

export const WC_PACKAGE = publishedName('@southleft/al-web-components');
export const REACT_PACKAGE = publishedName('@southleft/al-react');
