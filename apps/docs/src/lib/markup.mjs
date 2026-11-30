/**
 * MARKUP AGAINST THE MANIFEST — does a piece of `<al-*>` markup use only
 * elements and attributes the library actually declares?
 *
 * The site publishes markup in three places an agent copies from: each
 * component's preview (its own story), the Patterns section (whole
 * compositions), and the machine artifacts. An invented element renders as an
 * inert unknown tag and an invented attribute does nothing — neither fails
 * loudly — so a published example that uses one teaches the mistake. This
 * module is the check, shared by the Patterns page (which states its result)
 * and the gates (which fail on it).
 *
 * The vocabulary is the CEM, through the registry: every component's tag and
 * attribute names, plus the icon glyph tags the base manifest declares (still
 * registered, deprecated in favour of `<al-icon name>`). HTML lowercases
 * attribute names, so names compare case-insensitively — `isDisabled` in a
 * story is the `isdisabled` attribute Lit observes.
 */
import { BASE_TAG_NAMES, ICON_GLYPHS, libraryRecords } from './registry.mjs';

/** Attributes every element accepts; never a typo for a component attribute. */
const GLOBAL_ATTRIBUTES = new Set([
  'class',
  'id',
  'slot',
  'style',
  'hidden',
  'title',
  'lang',
  'dir',
  'tabindex',
  'role',
  'part',
  'exportparts',
  'inert',
  'draggable',
  'autofocus',
  'translate',
  'spellcheck',
  'popover',
  'nonce',
  'is',
]);

const isGlobal = (name) => GLOBAL_ATTRIBUTES.has(name) || name.startsWith('aria-') || name.startsWith('data-');

/**
 * The vocabulary one design system's markup may use: its documented
 * components, plus every tag the manifests it loads declare (a component this
 * system does not document still exists as an element).
 */
export function vocabularyFor(context) {
  const byTag = new Map();
  const add = (component) => {
    byTag.set(component.tag, new Set(component.props.map((prop) => prop.name.toLowerCase())));
  };
  for (const component of context.registry.components) add(component);
  const layer = context.project.brandLayer ? libraryRecords(context.project.brandLayer) : null;
  const known = new Set([...BASE_TAG_NAMES, ...(layer?.tagNames ?? []), ...byTag.keys()]);
  return { byTag, known, glyphs: new Set(ICON_GLYPHS) };
}

/** `<al-x a="1" b>` start tags, with their attribute names. */
function startTags(html) {
  const tags = [];
  const tagRe = /<(al-[a-z0-9-]+)((?:\s+[^\s=>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?)*)\s*\/?>/g;
  for (const match of html.matchAll(tagRe)) {
    const names = [...match[2].matchAll(/\s+([^\s=>"'/]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?/g)].map((m) =>
      m[1].toLowerCase(),
    );
    tags.push({ tag: match[1], attributes: names });
  }
  return tags;
}

/**
 * Check one piece of markup.
 *
 * @returns {{ tags: string[], errors: string[], warnings: string[] }}
 *   `tags` — the distinct `al-*` elements used, in first-use order;
 *   `errors` — unknown elements or attributes (the markup is wrong);
 *   `warnings` — deprecated-but-working usage (an `<al-icon-*>` glyph element).
 */
export function validateMarkup(html, vocabulary) {
  const errors = [];
  const warnings = [];
  const tags = [];
  for (const { tag, attributes } of startTags(String(html ?? ''))) {
    if (!tags.includes(tag)) tags.push(tag);
    if (!isKnown(tag, vocabulary)) {
      errors.push(`<${tag}> is not declared by any manifest this design system loads`);
      continue;
    }
    if (vocabulary.glyphs.has(tag)) {
      warnings.push(`<${tag}> is a deprecated glyph element — use <al-icon name="…">`);
      continue;
    }
    const allowed = vocabulary.byTag.get(tag);
    if (!allowed) continue; // a declared element this system does not document: tag-level check only
    for (const name of attributes) {
      if (isGlobal(name) || allowed.has(name)) continue;
      errors.push(`<${tag}> has no attribute "${name}"`);
    }
  }
  return { tags, errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

/**
 * Every `<al-*>` element NAMED in a text (prose, a code span, a snippet) that
 * no manifest declares. For the machine artifacts, where rule 3 says "if it is
 * not there, it does not exist" — the same file must not name one that isn't.
 */
export function unknownTagsIn(text, vocabulary) {
  const named = new Set([...String(text ?? '').matchAll(/<\/?(al-[a-z0-9]+(?:-[a-z0-9]+)*)\b/g)].map((m) => m[1]));
  return [...named].filter((tag) => !isKnown(tag, vocabulary)).sort();
}

/**
 * Known as written, or as a VERSIONED registration of a known tag
 * (`al-button-1-2-3` — `registerAltitude({ mode: 'versioned' })` and the React
 * wrappers define those, and the registration docs name them).
 */
function isKnown(tag, vocabulary) {
  if (vocabulary.known.has(tag)) return true;
  const versioned = /^(al-.+?)-\d+-\d+-\d+$/.exec(tag);
  return Boolean(versioned && vocabulary.known.has(versioned[1]));
}
