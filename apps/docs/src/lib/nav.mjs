/**
 * THE INDEX — the site's top-level pages, in reading order.
 *
 * One list, read by the sidebar (its INDEX links) and by every index page (its
 * "INDEX / 0N" eyebrow). The eyebrow numbers used to be typed into each page
 * beside a sidebar comment promising they matched; inserting a page would have
 * left every number after it wrong. Now a page asks for its own number.
 *
 * Order is the reading order, and it is argued, not arbitrary:
 *   Overview, then Get started — the one page a newcomer must read before any
 *   component works (registration, the stylesheet, the theme host).
 *   Foundations, Motion, Icons, Utilities — shared layers every component
 *   reads, not components of their own. Icons in particular: the glyphs are
 *   the PAYLOAD of `<al-icon>`, which is why they are one entry here.
 *   Components, then Patterns — the catalog, then whole compositions of it.
 *   Maturity, Migration — the STATE of the catalog; neither means anything
 *   until you have met the catalog itself.
 */
export const INDEX = [
  { id: 'overview', group: 'START', label: 'Overview', path: '/' },
  { id: 'get-started', group: 'START', label: 'Get started', path: '/get-started' },
  { id: 'foundations', group: 'FOUNDATIONS', label: 'Foundations', path: '/foundations' },
  { id: 'motion', group: 'FOUNDATIONS', label: 'Motion', path: '/motion' },
  { id: 'icons', group: 'FOUNDATIONS', label: 'Icons', path: '/icons' },
  { id: 'utilities', group: 'FOUNDATIONS', label: 'Utilities', path: '/utilities' },
  { id: 'components', group: 'LIBRARY', label: 'Components', path: '/components' },
  { id: 'patterns', group: 'LIBRARY', label: 'Patterns', path: '/patterns' },
  { id: 'maturity', group: 'STATUS', label: 'Maturity', path: '/maturity' },
  { id: 'migration', group: 'STATUS', label: 'Migration', path: '/migration' },
];

/** `INDEX / 06` for one page id. Throws on an id the index does not list. */
export function indexEyebrow(id) {
  const position = INDEX.findIndex((item) => item.id === id);
  if (position === -1) throw new Error(`"${id}" is not a page in the docs INDEX (src/lib/nav.mjs).`);
  return `INDEX / ${String(position).padStart(2, '0')}`;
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
