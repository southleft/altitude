// Markdown twin of the pattern index — the registry's DEFAULT project.
import type { APIRoute } from 'astro';
import { patternsIndexMarkdown } from '../lib/markdown.mjs';
import { DEFAULT_CONTEXT } from '../lib/context.mjs';

export const GET: APIRoute = async () =>
  new Response(await patternsIndexMarkdown(DEFAULT_CONTEXT), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
