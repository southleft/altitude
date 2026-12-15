/**
 * The two inline Markdown forms the generated prose on this site uses —
 * `code` (as <al-code>) and **bold** — rendered to escaped HTML, for pages that show the same
 * sentences their `.md` twins carry (Get started, Patterns).
 *
 * Deliberately not a Markdown parser: the input is this app's own generated
 * copy, never user content, and anything beyond these two forms is escaped and
 * shown as written rather than interpreted.
 */
const escapeHtml = (text) =>
  String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function inlineHtml(text) {
  return String(text ?? '')
    .split(/(`[^`]+`)/g)
    .map((part) =>
      part.startsWith('`') && part.endsWith('`') && part.length > 1
        ? `<al-code>${escapeHtml(part.slice(1, -1))}</al-code>`
        : escapeHtml(part)
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\[\[([^\]]+)\]\]/g, '<al-kbd>$1</al-kbd>'),
    )
    .join('');
}
