// Markdown twin of the pattern index — one per non-default design system.
import type { APIRoute } from 'astro';
import { patternsIndexMarkdown } from '../../lib/markdown.mjs';
import { projectPaths } from '../../lib/projects.mjs';
import { contextFor } from '../../lib/context.mjs';

export function getStaticPaths() {
  return projectPaths();
}

export const GET: APIRoute = async ({ props }) =>
  new Response(await patternsIndexMarkdown(contextFor((props as any).project)), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
