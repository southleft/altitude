// Markdown twin — the registry's DEFAULT project.
import type { APIRoute } from 'astro';
import { changelogMarkdown } from '../lib/changelog.mjs';

export const GET: APIRoute = () =>
  new Response(changelogMarkdown(), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
