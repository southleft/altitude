/**
 * The Changelog page's sources (UPDATES / 01, src/lib/nav.mjs).
 *
 * RELEASED: each published package's CHANGELOG.md, which `changeset version`
 * writes at release time. @southleft/al-web-components and @southleft/al-react
 * release together (`fixed` in .changeset/config.json) but each file says what
 * changed for its own consumers, so both are shown.
 *
 * UPCOMING: the changesets waiting in `.changeset/`, which the next
 * `changeset version` turns into those files' next entry.
 *
 * The root CHANGELOG.md is the hand-written log from before changesets and is
 * not shown.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';

/** The released logs, in the order the page shows them. Repo-relative paths. */
export const RELEASED = [
  { id: 'al-web-components', label: 'Web components', pkg: '@southleft/al-web-components', path: 'libs/al-web-components/CHANGELOG.md' },
  { id: 'al-react', label: 'React', pkg: '@southleft/al-react', path: 'libs/al-react/CHANGELOG.md' },
];

export const CHANGESET_DIR = '.changeset';
const BUMP_ORDER = ['major', 'minor', 'patch'];

/** Drop the file's own `# title` line and move every heading down `by` levels. */
export function demote(markdown, by) {
  // Headings can sit indented inside a list item (a changeset body nested in a
  // release entry); lines inside fenced code are left alone.
  let fenced = false;
  return markdown
    .replace(/^#\s[^\n]*\n+/, '')
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      if (fenced) return line;
      return line.replace(/^(\s*)(#{1,6})(\s)/, (_, indent, hashes, space) => `${indent}${'#'.repeat(Math.min(6, hashes.length + by))}${space}`);
    })
    .join('\n');
}

/** One released log: its label, package and Markdown body (title dropped, headings under an h2). */
export function releasedLogs() {
  return RELEASED.filter((log) => fs.existsSync(path.join(repoRoot(), log.path))).map((log) => ({
    ...log,
    body: demote(fs.readFileSync(path.join(repoRoot(), log.path), 'utf8'), 1),
  }));
}

/**
 * The pending changesets: `{ id, packages: { name: bump }, bump, body }`,
 * largest bump first. The frontmatter is changesets' own two-field YAML
 * (`'<package>': <bump>` per line), read without a YAML dependency.
 */
export function pendingChangesets() {
  const dir = path.join(repoRoot(), CHANGESET_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.md') && file !== 'README.md')
    .map((file) => {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(raw);
      const packages = {};
      for (const line of (match?.[1] ?? '').split('\n')) {
        const entry = /^\s*['"]?([^'":]+)['"]?\s*:\s*(major|minor|patch)\s*$/.exec(line);
        if (entry) packages[entry[1].trim()] = entry[2];
      }
      const bump = BUMP_ORDER.find((level) => Object.values(packages).includes(level)) ?? 'patch';
      return { id: file.replace(/\.md$/, ''), packages, bump, body: demote((match?.[2] ?? raw).trim(), 2) };
    })
    .sort((a, b) => BUMP_ORDER.indexOf(a.bump) - BUMP_ORDER.indexOf(b.bump) || a.id.localeCompare(b.id));
}

/** The page as Markdown, for the `.md` twin and agents. */
export function changelogMarkdown() {
  const pending = pendingChangesets();
  const lines = ['# Changelog', '', 'What changed in each release, and what is waiting for the next one.', ''];
  lines.push('## Upcoming', '');
  if (!pending.length) lines.push('Nothing is waiting for the next release.', '');
  for (const change of pending) {
    lines.push(`- **${change.bump}** (${Object.keys(change.packages).join(', ')}): ${change.body.replace(/\n+/g, ' ').trim()}`);
  }
  lines.push('');
  for (const log of releasedLogs()) lines.push(`## ${log.label} (${log.pkg})`, '', log.body.trim(), '');
  return `${lines.join('\n').trim()}\n`;
}
