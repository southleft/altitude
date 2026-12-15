// Markdown twin — one per non-default design system. The release notes are the
// shared library's, so every system's twin is the same document.
import type { APIRoute } from 'astro';
import { changelogMarkdown } from '../../lib/changelog.mjs';
import { projectPaths } from '../../lib/projects.mjs';

export function getStaticPaths() {
  return projectPaths();
}

export const GET: APIRoute = () =>
  new Response(changelogMarkdown(), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
