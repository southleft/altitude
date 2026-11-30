
/**
 * T32 (owner feedback, live discovery): the sheet's container frame gets an
 * INSTANCE of the file's existing "Documentation Header" component
 * (`101:29248`, CONFIRMED live — never stored by id, only by name, resolved
 * live the same way findIconWrapperComponent/findPhosphorComponentByName
 * already resolve OTHER file-local masters).
 *
 * WHAT IT IS, confirmed live: a single COMPONENT (not a set — no
 * `componentPropertyDefinitions` at all, so its text can only be overridden
 * by editing child TEXT nodes directly, never `setProperties`), living on the
 * file's own `"Documentation"` page as the literal top child of that page's
 * one top-level `"Documentation"` frame (VERTICAL auto-layout: this header,
 * fixed 1440x336, THEN a `"Content"` frame below it). Its own children:
 * `Branding` (a large decorative logo Vector), `Header` > `Header` containing
 * `Heading` (IBM Plex Sans Bold 48, "Documentation") and `Sub Heading` (IBM
 * Plex Sans Bold 28, "Altitude Design System"), and `Description` > `Text`
 * (IBM Plex Sans Regular 18, a longer paragraph). No existing hyperlink on
 * any text run — the master has never carried a link before.
 *
 * NO ESTABLISHED REUSE CONVENTION EXISTS: this component has exactly ONE
 * placement in the whole file — the master itself, used directly (not as an
 * instance) as the file's own one-off "Documentation" page banner. Applying
 * it here is new territory, not a mirrored convention — the owner's own
 * framing ("it would like to it's own doc page ultimately") reads as a
 * documentation-artifact concern specifically, which is why it is wired to
 * the SHEET's container only, not the live/lean set's own "<name> —
 * Generated" frame (a working component-set frame, not a documentation
 * artifact).
 *
 * FIELD MAPPING (a judgment call — the master exposes three text layers, the
 * task named exactly two): `Heading` <- the component's own display NAME
 * (`contract.name`, e.g. "Button") as the per-component TITLE. `Description`
 * <- the contract's own `description` field, trimmed and capped (see
 * `DOC_HEADER_DESCRIPTION_MAX`), with a trailing hyperlinked "View
 * full documentation" run appended (the master has no separate link element
 * to reuse — `setRangeHyperlink` on just that trailing text range is the
 * mechanism). `Sub Heading` is left UNCHANGED ("Altitude Design System") —
 * brand-level context stays true for every component page.
 */
/** The doc-header master is a FIXED 1440-wide component whose internal
 * layout collapses when squeezed far below that (Breadcrumbs Item's 620px
 * table rendered the Heading one character per line). The header instance is
 * never resized below this; a narrow table simply gets a header wider than
 * its grid (the sheet container hugs the wider child — left-aligned, clean). */
export const DOC_HEADER_MIN_WIDTH_PX = 1220;

// Leading '_' keeps the doc helper out of the published library (renamed live 2026-11-30).
export const DOC_HEADER_MASTER_NAME = '_Documentation Header';
export const DOC_HEADER_MASTER_PAGE = 'Documentation';
export const DOC_HEADER_DESCRIPTION_MAX = 200;
export const DOC_HEADER_LINK_TEXT = 'View full documentation';

/**
 * DUMMY LINK — docs are not published per-component yet ("we need to publish
 * the docs first," the owner's own words). This is the FUTURE canonical URL
 * shape (matches the live docs site's own `/docs/components/<tag>` routing
 * convention, tag with its `al-` prefix dropped) — a placeholder to wire the
 * MECHANISM now, not a live link. Revisit once per-component doc pages
 * actually exist (see T20's own `.altitude/contracts/docs/<project>/<tag>.md`
 * generation, a candidate source for that eventual page).
 */
export const DOC_HEADER_DOCS_BASE_URL = 'https://altitude.pages.dev/docs/components/';

export function docHeaderDocsUrl(tag) {
  return `${DOC_HEADER_DOCS_BASE_URL}${String(tag).replace(/^al-/, '')}/`;
}

/** Abbreviations whose full stop does not end a sentence. */
const LEDE_ABBREVIATION = /\b(?:e\.g|i\.e|etc|vs|cf|approx|incl)\.$/i;

export function docHeaderDescription(rawDescription) {
  // The description is JSDoc SOURCE text, hard-wrapped at ~80 columns, and the
  // CEM keeps those newlines. The lede is prose in a fixed-width text box, so
  // the source wraps are reflowed: every whitespace run becomes one space.
  // Rendered verbatim, each source newline forced a line break mid-sentence
  // ("Use it" alone on a line) and pushed the trailing "View full
  // documentation" link out of the fixed-height header, where it was clipped
  // (al-spinner, 2026-11-29). The cap below counts the reflowed text.
  let s = String(rawDescription || '').replace(/\s+/g, ' ').trim();
  // The lede is PLAIN text, so Markdown code spans lose their backticks: the
  // Logo page read "(`href`, default `/`). Omit `variant` for the A…" — the
  // literal markup, then a word cut in half (al-logo, 2026-11-29).
  s = s.replace(/`([^`]+)`/g, '$1');
  if (s.length <= DOC_HEADER_DESCRIPTION_MAX) return s;
  // Over the cap: end on the last WHOLE SENTENCE that fits, when that keeps
  // most of the room (the full text is one click away on the trailing link);
  // otherwise end on a word boundary with an ellipsis, never inside a word.
  let sentenceEnd = -1;
  const stops = /[.!?](?=\s)/g;
  for (let m = stops.exec(s); m && m.index < DOC_HEADER_DESCRIPTION_MAX; m = stops.exec(s)) {
    if (!LEDE_ABBREVIATION.test(s.slice(0, m.index + 1))) sentenceEnd = m.index + 1;
  }
  if (sentenceEnd >= DOC_HEADER_DESCRIPTION_MAX * 0.6) return s.slice(0, sentenceEnd);
  const head = s.slice(0, DOC_HEADER_DESCRIPTION_MAX - 1);
  const space = head.lastIndexOf(' ');
  return `${(space > 0 ? head.slice(0, space) : head).replace(/[\s,;:(–—-]+$/, '')}…`;
}
