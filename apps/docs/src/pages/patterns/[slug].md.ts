// Markdown twin of one pattern page — same URL, `.md` suffix.
import type { APIRoute } from 'astro';
import { patternMarkdown } from '../../lib/markdown.mjs';
import { DEFAULT_CONTEXT } from '../../lib/context.mjs';
import { patternsFor } from '../../lib/patterns.mjs';

export async function getStaticPaths() {
  const { patterns } = await patternsFor(DEFAULT_CONTEXT);
  return patterns.map((pattern: any) => ({ params: { slug: pattern.slug }, props: { pattern } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(patternMarkdown((props as any).pattern, DEFAULT_CONTEXT), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
