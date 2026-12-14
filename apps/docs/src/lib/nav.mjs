/**
 * THE SITE'S SECTIONS: the top-level pages, grouped as the sidebar shows them.
 *
 * One list, read by the sidebar (its section links) and by every index page
 * (its "<SECTION> / 0N" eyebrow), so the two cannot disagree. The component
 * tiers (FOUNDATIONS, ATOMS, MOLECULES, ORGANISMS) come from the registry and
 * nest under COMPONENTS with TEMPLATES (Sidebar.astro).
 *
 *   DOCS: how to start and the shared layers every component reads (tokens,
 *   utilities, motion): reference for building, not components of their own.
 *   COMPONENTS: the catalog in atomic-design order. The sidebar nests the
 *   registry's tiers (FOUNDATIONS, ATOMS, MOLECULES, ORGANISMS) and then
 *   TEMPLATES, whole compositions of them, under it (owner, 2026-12-14; the
 *   template route was /patterns). Its two items are the index pages.
 *   UPDATES: the state of the catalog over time (changelog, maturity,
 *   migration); none of them means anything until you have met the catalog.
 *
 * Owner, 2026-12-14 (after Nord's docs: shallow, a few short sections).
 */
export const SECTIONS = [
  {
    id: 'docs',
    label: 'DOCS',
    items: [
      { id: 'overview', label: 'Overview', path: '/' },
      { id: 'get-started', label: 'Get started', path: '/get-started' },
      { id: 'tokens', label: 'Tokens', path: '/tokens' },
      { id: 'utilities', label: 'Utilities', path: '/utilities' },
      { id: 'motion', label: 'Motion', path: '/motion' },
    ],
  },
  {
    id: 'components',
    label: 'COMPONENTS',
    items: [
      { id: 'components', label: 'All components', path: '/components' },
      { id: 'templates', label: 'All templates', path: '/templates' },
    ],
  },
  {
    id: 'updates',
    label: 'UPDATES',
    items: [
      { id: 'changelog', label: 'Changelog', path: '/changelog' },
      { id: 'maturity', label: 'Maturity', path: '/maturity' },
      { id: 'migration', label: 'Migration', path: '/migration' },
    ],
  },
];

/**
 * Pages that exist but are not sidebar entries. The icon catalog belongs to
 * `<al-icon>` (the glyphs are its payload): the Icon component page, under
 * FOUNDATIONS, links to it.
 */
const UNLISTED = [{ id: 'icons', label: 'Icons', path: '/icons', section: 'FOUNDATIONS', eyebrow: 'FOUNDATIONS / ICONS' }];

/** Every sidebar page, in reading order. */
export const INDEX = SECTIONS.flatMap((section) => section.items);

/** `DOCS / 03` for one page id. Throws on an id no section or unlisted page names. */
export function indexEyebrow(id) {
  const unlisted = UNLISTED.find((page) => page.id === id);
  if (unlisted) return unlisted.eyebrow;
  for (const section of SECTIONS) {
    const position = section.items.findIndex((item) => item.id === id);
    if (position !== -1) return `${section.label} / ${String(position + 1).padStart(2, '0')}`;
  }
  throw new Error(`"${id}" is not a page in the docs sections (src/lib/nav.mjs).`);
}

/**
 * The Markdown twin of a page path: every page is also served at the same URL
 * plus `.md` (`/docs/components/button` → `/docs/components/button.md`,
 * `/docs/components/` → `/docs/components.md`), except a SITE ROOT, whose twin
 * is `index.md` (`/docs/` → `/docs/index.md`, `/docs/<id>/` → `/docs/<id>/index.md`).
 *
 * @param {string} pathname the page's URL path
 * @param {string} siteRoot that site's root path (`href('/')`)
 */
export function markdownTwinOf(pathname, siteRoot) {
  const clean = pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  const slashed = clean.endsWith('/') ? clean : `${clean}/`;
  const root = siteRoot.endsWith('/') ? siteRoot : `${siteRoot}/`;
  if (slashed === root) return `${root}index.md`;
  return `${slashed.slice(0, -1)}.md`;
}
