// Markdown twin of one pattern page, on one non-default design system's site.
import type { APIRoute } from 'astro';
import { patternMarkdown } from '../../../lib/markdown.mjs';
import { SCOPED_PROJECTS } from '../../../lib/projects.mjs';
import { contextFor } from '../../../lib/context.mjs';
import { patternsFor } from '../../../lib/patterns.mjs';

export async function getStaticPaths() {
  const paths: any[] = [];
  for (const project of SCOPED_PROJECTS) {
    const { patterns } = await patternsFor(contextFor(project));
    for (const pattern of patterns) paths.push({ params: { project: project.id, slug: pattern.slug }, props: { project, pattern } });
  }
  return paths;
}

export const GET: APIRoute = ({ props }) => {
  const { project, pattern } = props as any;
  return new Response(patternMarkdown(pattern, contextFor(project)), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
};
