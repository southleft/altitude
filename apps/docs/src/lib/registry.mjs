/**
 * THE component registry — the single generated source of truth for this site.
 *
 * Spec 2026-08-22-altitude-docs-site, central rule: "everything
 * component-shaped MUST be generated from libs/al-web-components/
 * custom-elements.json at build time. Sidebar taxonomy, ATOMS/MOLECULES/
 * ORGANISMS counts, the 'SEARCH n COMPONENTS' label, the props tables — none
 * of it may be hand-maintained."
 *
 * So: there is not one component name, and not one count, typed anywhere in
 * this file or in any template that consumes it. Every list below is derived
 * from machine sources in the library:
 *
 *   1. `libs/al-web-components/custom-elements.json` — the CEM. Tag names,
 *      descriptions, attributes, slots, events, CSS parts, CSS custom
 *      properties, public methods, deprecation.
 *   2. `libs/al-web-components/components/<c>/<c>.stories.ts` — the atomic
 *      tier (the `title:` field's first path segment: Atoms / Molecules /
 *      Organisms) and the lifecycle status (`status: { type: 'beta' }`).
 *      The CEM carries no taxonomy field, and Storybook's title is the only
 *      machine-readable tier the library actually maintains next to each
 *      component, so that is what is read. It is authored beside the
 *      component, not here, which is what the rule is protecting.
 *   3. `libs/al-react/src/index.ts` — which components have a React wrapper,
 *      for the HTML/React framework switcher.
 *
 * WHAT COUNTS AS A COMPONENT — a structural rule, not a name list. The CEM
 * declares more custom elements than there are components: the concrete icon
 * glyphs emitted from `components/icon/icons/*.ts` (al-icon-add, al-icon-bell,
 * …) are payloads of the one `al-icon` component rather than components in
 * their own right. The rule "the element declared by
 * `components/<dir>/<dir>.ts`" separates them exactly, and independently
 * reproduces the component set that `.altitude/migration.json` tracks. (The
 * live counts are printed by `check-docs-coverage.mjs`; none is quoted here,
 * because every one quoted here went stale.)
 *
 * WHAT A DESIGN SYSTEM DOCUMENTS — a second, independent question. The library
 * is shared; a design system built on it may document all of it or a declared
 * subset (`library.components` in `.altitude/ds-projects.json`). That is
 * `buildRegistry(scope)` below: the same generated records, filtered, with
 * every count re-derived from what survives. The unscoped exports at the bottom
 * are the whole library — the default project's view, and every gate's baseline.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';
import { publishedName, unreleasedIn } from './packages.mjs';

const REPO_ROOT = repoRoot();
const REACT_INDEX = path.join(REPO_ROOT, 'libs', 'al-react', 'src', 'index.ts');

/**
 * THE BASE LIBRARY — the shared package every design system here is built on.
 *
 * It is the only library this module knows by path, and that is deliberate: it
 * is the one whose WHOLE catalog is a design system, so the unscoped exports at
 * the bottom of this file need a fixed starting point. Every OTHER library
 * reaches this module as data, out of `.altitude/ds-projects.json` — see
 * `libraryRecords()` and `buildRegistry()`'s `layer` argument.
 *
 * `workspace` is read from the package rather than typed, so the import line
 * this site documents cannot drift from what a consumer actually installs.
 */
const BASE_LIBRARY = {
  root: 'libs/al-web-components',
  workspace: JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'libs', 'al-web-components', 'package.json'), 'utf8'),
  ).name,
  /** Only the base library has React wrappers; a brand layer ships none. */
  react: true,
};

/** `components/button/button.ts` → the one module that declares a component. */
const CANONICAL_MODULE = /^components\/([a-z0-9-]+)\/\1\.ts$/;

/* ------------------------------------------------------------------ tiers */

/**
 * Storybook titles nest ('Atoms/Form/Input', 'Molecules/Navigation/Tabs'), so
 * the tier is the first segment and the display name is the last. Order here
 * is render order in the sidebar; it is a taxonomy, not a component list.
 */
const TIER_ORDER = ['foundations', 'atoms', 'molecules', 'organisms'];
const TIER_LABEL = { foundations: 'FOUNDATIONS', atoms: 'ATOMS', molecules: 'MOLECULES', organisms: 'ORGANISMS' };
/**
 * FOUNDATIONS (owner, 2026-12-14) holds the primitives atoms are made of:
 * the stories titled `Foundations/…` (Icon, Layout, Theme). A component with
 * no story, or a title outside the taxonomy, sorts with the organisms. Recorded on the record as
 * `tierInferred` and reported by `registryReport()` so the fallback stays
 * visible instead of silently absorbing a future mis-titled component.
 */
const FALLBACK_TIER = 'organisms';

/**
 * The lifecycle axis, in render order. A lifecycle, not a component list: which
 * groups appear, and their counts, come entirely from what the library declares.
 */
const LIFECYCLE_ORDER = ['stable', 'alpha', 'beta', 'experimental', 'deprecated', 'undeclared'];

/* --------------------------------------------------------- library probes */

/** Storybook metadata for one component, read from its stories file. */
function readStoryMeta(slug, componentsDir) {
  const file = path.join(componentsDir, slug, `${slug}.stories.ts`);
  let source;
  try {
    source = fs.readFileSync(file, 'utf8');
  } catch {
    return { title: null, tier: null, name: null, status: null };
  }
  const title = source.match(/^\s*title:\s*'([^']+)'/m)?.[1] ?? null;
  const status = source.match(/status:\s*\{\s*type:\s*'([a-z]+)'/)?.[1] ?? null;
  if (!title) return { title: null, tier: null, name: null, status };
  const segments = title.split('/');
  const tier = segments[0].toLowerCase();
  return {
    title,
    tier: TIER_ORDER.includes(tier) ? tier : null,
    name: segments[segments.length - 1],
    status,
  };
}

/** Which components ship an @southleft/al-react wrapper (parsed from its barrel file). */
const reactWrappers = (() => {
  const set = new Set();
  try {
    const source = fs.readFileSync(REACT_INDEX, 'utf8');
    /*
     * The subpath is OPTIONAL, and that is the whole bug this guards against.
     *
     * The barrel exports `from './components/Card/index.js'`, but this pattern
     * used to require the closing quote immediately after the component name.
     * Nothing matched, `reactWrappers` stayed empty, every record's `react` came
     * out null, and the docs playground silently dropped its REACT tab for all
     * 67 components - while 68 wrappers shipped and the snippet code to render
     * them sat there fully built. A React consumer got no React code to copy,
     * and nothing failed to say so.
     */
    for (const m of source.matchAll(/from '\.\/components\/([A-Za-z0-9]+)(?:\/[^']*)?'/g)) set.add(m[1]);
  } catch {
    /* @southleft/al-react not present (partial checkout) — the switcher degrades to HTML only. */
  }
  return set;
})();

/* --------------------------------------------------------------- helpers */

const pascal = (slug) => slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const titleCase = (slug) => slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

/**
 * First paragraph of a CEM description, minus the `Component: al-x` stub.
 *
 * The stub is matched by SHAPE (`Component:` + one tag-like token), not by
 * this component's tag: `al-spinner`'s reads `Component: el-spinner`, a typo
 * that defeated the tag-specific pattern and made the stub the page's lede.
 */
function summarize(description) {
  if (!description) return '';
  const text = description.replace(/^Component:\s*[a-z][a-z0-9]*(?:-[a-z0-9]+)+\s*/, '').trim();
  if (!text) return '';
  const [first] = text.split(/\n\s*\n/);
  return first.replace(/\s+/g, ' ').trim();
}

/** The `deprecated` flag of a CEM attribute or member, normalised to a message or null. */
function deprecationOf(...sources) {
  for (const source of sources) {
    const value = source?.deprecated;
    if (value === undefined || value === null || value === false) continue;
    return typeof value === 'string' && value.trim() ? value.replace(/\s+/g, ' ').trim() : 'Deprecated.';
  }
  return null;
}

/**
 * Types that make a public field an ELEMENT REFERENCE — a handle the component
 * keeps on its own render tree (`@query`, `@queryAll`, a slotted-node list),
 * never an input a consumer sets. DOM classes, plus any CUSTOM-ELEMENT class the
 * manifests declare (`ALTab`, `Array<ALListItem>`); a data interface such as
 * `ALComboboxItem` is not a class and is not matched.
 */
const DOM_TYPE =
  /\b(?:HTML[A-Za-z]*Element|SVG[A-Za-z]*Element|Element|Node|NodeList(?:Of)?|HTMLCollection(?:Of)?|ShadowRoot|DocumentFragment)\b/;

function isElementReference(member, classNames) {
  const typeText = member.type?.text ?? '';
  if (DOM_TYPE.test(typeText)) return true;
  if ((typeText.match(/\b[A-Z][A-Za-z0-9]*\b/g) ?? []).some((word) => classNames.has(word))) return true;
  // The library's own JSDoc names a query field as one ("Query the dialog
  // heading", "Queries the default range"), including the ones typed `any`.
  return /^quer(?:y|ies)\b/i.test((member.description ?? '').trim());
}

/** CEM attribute + its backing field → one props-table row. */
function propRow(attribute, members) {
  const field = members.find((m) => m.kind === 'field' && m.name === attribute.fieldName);
  const description = (attribute.description ?? field?.description ?? '').trim();
  return {
    name: attribute.name,
    field: attribute.fieldName ?? attribute.name,
    type: attribute.type?.text ?? field?.type?.text ?? 'string',
    // The CEM only records a default when the source assigns one, and most
    // attributes genuinely have none; an em dash is the truth, not a
    // placeholder. (What an UNSET prop renders is the description's job.)
    default: field?.default ?? attribute.default ?? '—',
    description,
    /** The `@deprecated` message, or null. A deprecated name still works; it says so. */
    deprecated: deprecationOf(attribute, field),
    /** Enum unions become playground controls; booleans become checkboxes. */
    options: enumOptions(attribute.type?.text ?? field?.type?.text ?? ''),
    isBoolean: /^boolean$/.test((attribute.type?.text ?? field?.type?.text ?? '').trim()),
  };
}

/**
 * Public fields with NO attribute — settable (or readable) only from
 * JavaScript. They are real API: `al-table`'s `selectedRowKeys`, the data
 * arrays of `al-combobox` and `al-select`. Building rows from `attributes`
 * alone made all of them invisible to every surface on this site, which is
 * precisely the shape of API a model invents around.
 *
 * Element references are separated rather than listed — see
 * `isElementReference` — and returned by name so the page can say they exist
 * instead of hiding them. A `_`-prefixed name is private by convention.
 */
/**
 * Is a CEM member public API?
 *
 * The analyzer writes `privacy` only when the source carries a keyword:
 * `private`/`protected` hide a member, and `public` (the TypeScript keyword)
 * is EXPLICITLY public. Filtering on `!m.privacy` read the third case as the
 * first two and dropped every method declared `public open()`: 26 of them,
 * including open/close on al-dialog, al-drawer, al-toast, al-popover, al-alert
 * and al-side-nav, while llms-components.txt says every public method is
 * listed and "if it is not there, it does not exist" (2026-11-30).
 */
export function isPublicMember(member) {
  return member?.privacy !== 'private' && member?.privacy !== 'protected';
}

function jsOnlyMembers(declaration, classNames) {
  const fields = (declaration.members ?? []).filter(
    (m) =>
      m.kind === 'field' &&
      !m.static &&
      isPublicMember(m) &&
      !m.attribute &&
      !m.name.startsWith('_') &&
      !m.name.startsWith('#'),
  );
  const references = fields.filter((m) => isElementReference(m, classNames));
  const props = fields
    .filter((m) => !references.includes(m))
    .map((m) => ({
      name: m.name,
      type: m.type?.text ?? '—',
      default: m.default ?? '—',
      readonly: Boolean(m.readonly),
      description: (m.description ?? '').replace(/\s+/g, ' ').trim(),
      deprecated: deprecationOf(m),
    }));
  return { props, references: references.map((m) => m.name) };
}

/** `'a' | 'b' | 'c'` → ['a','b','c']; anything else → []. */
function enumOptions(typeText) {
  const parts = typeText.split('|').map((p) => p.trim());
  if (parts.length < 2) return [];
  const literals = parts.filter((p) => /^'[^']*'$/.test(p)).map((p) => p.slice(1, -1));
  return literals.length === parts.length ? literals : [];
}

/* -------------------------------------------------------------- the build */

/**
 * ONE library → its component records, its icon glyphs, its raw tag count.
 *
 * Everything path-shaped is taken from the `library` descriptor rather than
 * from a constant, because this runs for the base library AND for any BRAND
 * LAYER a design system declares (`brandLibrary` in `.altitude/ds-projects.json`
 * — a package of components that belong to one design system alone, built on
 * top of the shared library). Both kinds are read the same way: the CEM for
 * the API, the component's own story file for its tier and lifecycle.
 *
 * Memoised by root, because two projects declaring the same layer must not
 * re-parse the same manifest.
 *
 * @param {{root: string, workspace: string, react?: boolean}} library
 */
const LIBRARY_CACHE = new Map();

export function libraryRecords(library) {
  const cached = LIBRARY_CACHE.get(library.root);
  if (cached) return cached;

  const libRoot = path.join(REPO_ROOT, ...library.root.split('/'));
  const componentsDir = path.join(libRoot, 'components');
  const cem = JSON.parse(fs.readFileSync(path.join(libRoot, 'custom-elements.json'), 'utf8'));

  /** Every custom-element class this manifest (and the base one) declares — see isElementReference. */
  const classNames = new Set([
    ...BASE_CLASS_NAMES,
    ...cem.modules.flatMap((m) => (m.declarations ?? []).filter((d) => d.tagName).map((d) => d.name)),
  ]);

  const records = [];

  for (const module of cem.modules) {
    const match = CANONICAL_MODULE.exec(module.path);
    if (!match) continue;
    const slug = match[1];
    const declaration = (module.declarations ?? []).find((d) => d.tagName);
    if (!declaration) continue;

    const story = readStoryMeta(slug, componentsDir);
    const members = declaration.members ?? [];
    const reactName = library.react && reactWrappers.has(pascal(slug)) ? `AL${pascal(slug)}` : null;
    const jsOnly = jsOnlyMembers(declaration, classNames);

    records.push({
      slug,
      tag: declaration.tagName,
      className: declaration.name,
      name: story.name ?? titleCase(slug),
      tier: story.tier ?? FALLBACK_TIER,
      tierInferred: story.tier === null,
      storyTitle: story.title,
      /** 'beta' etc. from the story's `status` param; 'deprecated' wins. */
      status: declaration.deprecated ? 'deprecated' : story.status,
      deprecated: Boolean(declaration.deprecated),
      modulePath: module.path,
      /** Absolute path of the library this record came from — how examples.mjs finds its story. */
      libraryRoot: libRoot,
      /** The same, repo-relative — what a page cites as the source file's location. */
      libraryRootRelative: library.root,
      /** The package this component ships in, for panels that must say which library was measured. */
      libraryWorkspace: library.workspace,
      /** What a consumer imports: the PUBLISHED package name, not the workspace's. */
      importPath: `${publishedName(library.workspace)}/components/${slug}`,
      /** `{ package, version }` when the published release lacks this element (it ships in the next one), else null. */
      unreleased: unreleasedIn(library.workspace, declaration.tagName),
      description: declaration.description ?? '',
      summary: summarize(declaration.description),
      /** The class-level `@deprecated` message, or null. */
      deprecationNote: deprecationOf(declaration),
      react: reactName,
      props: (declaration.attributes ?? []).map((a) => propRow(a, members)),
      /** Public, attribute-less fields: JS-only API. See jsOnlyMembers(). */
      jsProps: jsOnly.props,
      /** Public fields that are element references, by name — listed, never hidden. */
      elementReferences: jsOnly.references,
      slots: (declaration.slots ?? []).map((s) => ({
        name: s.name || '(default)',
        rawName: s.name || '',
        description: (s.description ?? '').replace(/\s+/g, ' ').trim(),
      })),
      events: (declaration.events ?? []).map((e) => ({
        name: e.name,
        type: e.type?.text ?? 'CustomEvent',
        description: (e.description ?? '').replace(/\s+/g, ' ').trim(),
      })),
      cssParts: (declaration.cssParts ?? []).map((p) => ({
        name: p.name,
        description: (p.description ?? '').replace(/\s+/g, ' ').trim(),
      })),
      cssProperties: (declaration.cssProperties ?? []).map((p) => ({
        name: p.name,
        default: p.default ?? '—',
        description: (p.description ?? '').replace(/\s+/g, ' ').trim(),
      })),
      methods: members
        .filter((m) => m.kind === 'method' && isPublicMember(m) && !m.static && !m.name.startsWith('_') && !m.name.startsWith('#'))
        .map((m) => ({
          name: m.name,
          description: (m.description ?? '').replace(/\s+/g, ' ').trim(),
          deprecated: deprecationOf(m),
        })),
    });
  }

  records.sort((a, b) => a.name.localeCompare(b.name));

  /**
   * Icon glyphs — CEM tags that are payloads of one component rather than
   * components in their own right. Only the base library emits any; the
   * pattern simply finds nothing in a layer that has no icon runtime.
   */
  const glyphs = cem.modules
    .filter((m) => /^components\/icon\/icons\/[a-z0-9-]+\.ts$/.test(m.path))
    .flatMap((m) => (m.declarations ?? []).filter((d) => d.tagName).map((d) => d.tagName))
    .sort();

  /** Every custom element the manifest declares — components and glyphs alike. */
  const tagNames = cem.modules.flatMap((m) => (m.declarations ?? []).filter((d) => d.tagName).map((d) => d.tagName));
  const cemTags = tagNames.length;

  const result = { records, glyphs, cemTags, tagNames };
  LIBRARY_CACHE.set(library.root, result);
  return result;
}

/* ------------------------------------------------------- the base library */

/**
 * The base manifest's custom-element class names, read once up front so a
 * brand layer's records can recognise a base class (`ALButton`) in a field
 * type too. Empty while the base library itself is being read — it then
 * collects its own.
 */
const BASE_CLASS_NAMES = (() => {
  try {
    const cem = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, ...BASE_LIBRARY.root.split('/'), 'custom-elements.json'), 'utf8'),
    );
    return new Set(cem.modules.flatMap((m) => (m.declarations ?? []).filter((d) => d.tagName).map((d) => d.name)));
  } catch {
    return new Set();
  }
})();

const BASE = libraryRecords(BASE_LIBRARY);

/** Every component the shared library declares. The unscoped truth. */
const ALL_RECORDS = BASE.records;

/** Icon glyphs — the CEM tags that are payloads of `al-icon`, not components. */
export const ICON_GLYPHS = BASE.glyphs;

/** Every custom element the base manifest declares — components and glyphs alike. */
const CEM_TAG_COUNT = BASE.cemTags;

/** Every tag name the base manifest declares — what a markup check validates against. */
export const BASE_TAG_NAMES = new Set(BASE.tagNames);

/* ------------------------------------------------------------ scoped views */

/**
 * The registry as ONE design system sees it.
 *
 * `.altitude/ds-projects.json` already records, per project, which components
 * that system ships (`library.components` — "adding a component to the SITE is
 * what earns it a place here"). A docs site for that project is therefore this
 * same generated registry, filtered by that list, with the taxonomy, the
 * lifecycle groups and every total RE-DERIVED from what survives the filter —
 * which is what stops a scoped site quoting a whole-library number by accident.
 *
 * A design system may also declare a BRAND LAYER (`brandLibrary` in the same
 * file): a second package of components that exist for this one system, built
 * on top of the shared library. The layer needs no allowlist — it is not
 * shared, so everything it declares is in scope by construction — and it may
 * SUPERSEDE base components it is the brand's answer to. A superseded base
 * component is dropped from this view only; it stays in `library.components`,
 * because the consuming app still uses it and parity still tracks it. What
 * supersession decides is which of the two the documentation leads with.
 *
 * @param {string[] | null} scope allowlisted base tags, or `null` for the whole library
 * @param {{root: string, workspace: string, supersedes?: Record<string,string>} | null} layer
 */
export function buildRegistry(scope = null, layer = null) {
  const allow = scope === null ? null : new Set(scope);
  const base = allow === null ? ALL_RECORDS : ALL_RECORDS.filter((c) => allow.has(c.tag));

  const layered = layer ? libraryRecords(layer).records : [];
  const superseded = new Set(Object.values(layer?.supersedes ?? {}));
  const components = [...base.filter((c) => !superseded.has(c.tag)), ...layered].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  // Two layers, one route namespace: `/components/<slug>` is keyed by slug, and
  // a slug is a directory name, so a brand layer's `components/footer/` and the
  // base library's collide even though `sl-footer` and `al-footer` do not. When
  // the layer supersedes the base component this resolves itself — that is the
  // Southleft case — but a layer that merely SHARES a name would otherwise
  // silently emit one page for two components. Fail instead, naming the fix.
  const bySlug = new Map();
  for (const component of components) {
    const clash = bySlug.get(component.slug);
    if (clash) {
      throw new Error(
        `Two components claim the route /components/${component.slug}: <${clash.tag}> (${clash.importPath}) ` +
          `and <${component.tag}> (${component.importPath}). If the brand component is this design system's ` +
          `answer to the base one, say so with "supersedes": { "${component.tag}": "${clash.tag}" } under ` +
          `brandLibrary in .altitude/ds-projects.json. If they are genuinely different components, rename one.`,
      );
    }
    bySlug.set(component.slug, component);
  }

  // An empty tier is rendered by the whole-library site (the taxonomy is the
  // site's structure) but dropped by a scoped one, where "MOLECULES 0" would be
  // a heading about components the system does not document.
  const tiers = TIER_ORDER.map((id) => {
    const inTier = components.filter((c) => c.tier === id);
    return { id, label: TIER_LABEL[id], count: inTier.length, components: inTier };
  }).filter((tier) => allow === null || tier.count > 0);

  const lifecycle = (() => {
    const buckets = new Map();
    for (const component of components) {
      const id = component.status ?? 'undeclared';
      if (!buckets.has(id)) buckets.set(id, []);
      buckets.get(id).push(component);
    }
    return [...buckets.entries()]
      .map(([id, group]) => ({ id, label: id.toUpperCase(), count: group.length, components: group }))
      .sort((a, b) => {
        const ai = LIFECYCLE_ORDER.indexOf(a.id);
        const bi = LIFECYCLE_ORDER.indexOf(b.id);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a.id.localeCompare(b.id);
      });
  })();

  return {
    components,
    count: components.length,
    tiers,
    lifecycle,
    /** The brand layer's own contribution, for the gates and the status panels. */
    layer: layer
      ? {
          workspace: layer.workspace,
          count: layered.length,
          tags: layered.map((c) => c.tag),
          supersedes: layer.supersedes ?? {},
        }
      : null,
    stats: {
      components: components.length,
      icons: ICON_GLYPHS.length,
      documentedProps: components.reduce((n, c) => n + c.props.filter((p) => p.description).length, 0),
      totalProps: components.reduce((n, c) => n + c.props.length, 0),
      withReact: components.filter((c) => c.react).length,
      /**
       * Distinct custom elements across every manifest this system loads — the
       * base library's plus its brand layer's. A superseded tag (the layer's
       * `al-header` replacing the base one) is one element, counted once.
       */
      cemTags: layer ? new Set([...BASE.tagNames, ...libraryRecords(layer).tagNames]).size : CEM_TAG_COUNT,
      /** Of which, declared by the brand layer's own manifest. */
      layerTags: layer ? libraryRecords(layer).tagNames.length : 0,
    },
    find: (slug) => components.find((c) => c.slug === slug),
    /** What the filter kept, dropped, and could not find. */
    scope: scopeReport(scope),
  };
}

/**
 * How a declared scope lines up with the library — the gate's evidence.
 *
 * `unknown` is the failure that matters: a tag allowlisted in the registry that
 * the library does not declare as a component. It is either a typo or a removed
 * component, and either way that design system is claiming to document
 * something which does not exist. Icon GLYPH tags are not components (they are
 * payloads of `al-icon`), so they are reported separately rather than as
 * unknowns.
 */
export function scopeReport(scope) {
  if (scope === null) {
    return {
      scoped: false,
      requested: ALL_RECORDS.length,
      matched: ALL_RECORDS.length,
      unknown: [],
      glyphs: [],
    };
  }
  const byTag = new Set(ALL_RECORDS.map((c) => c.tag));
  const glyphs = new Set(ICON_GLYPHS);
  return {
    scoped: true,
    requested: scope.length,
    matched: scope.filter((tag) => byTag.has(tag)).length,
    unknown: scope.filter((tag) => !byTag.has(tag) && !glyphs.has(tag)),
    glyphs: scope.filter((tag) => glyphs.has(tag)),
  };
}

/* ---------------------------------------------------- the unscoped exports */

/** The whole library — the default project's view, and every gate's baseline. */
const FULL = buildRegistry(null);

/** Every component, alphabetical. */
export const COMPONENTS = FULL.components;

/** Component count — the number behind "SEARCH n COMPONENTS". */
export const COMPONENT_COUNT = FULL.count;

/** Sidebar / index taxonomy, in render order, with live counts. */
export const TIERS = FULL.tiers;

/**
 * Lifecycle groups — the second axis of the sidebar hierarchy (Primer's
 * Components / Experimental / Deprecated split). Derived, like everything
 * else: `deprecated` from the CEM, everything else from each story's own
 * `status: { type: … }` parameter. A component with neither declares nothing,
 * and lands in `undeclared` — which is the honest label for it, and the one
 * that makes the gap visible.
 */
export const LIFECYCLE = FULL.lifecycle;

/** Totals the Overview screen quotes, all derived. */
export const STATS = FULL.stats;

export function findComponent(slug) {
  return FULL.find(slug);
}

/**
 * Build-time transparency: what the generator inferred rather than read.
 * Printed by `scripts/check-docs-coverage.mjs` and by the Astro integration so
 * a mis-titled new component surfaces instead of quietly landing in the
 * fallback tier.
 */
export function registryReport() {
  return {
    total: COMPONENTS.length,
    tiers: TIERS.map((t) => `${t.label}=${t.count}`).join(' '),
    inferredTier: COMPONENTS.filter((c) => c.tierInferred).map((c) => c.slug),
    lifecycle: LIFECYCLE.map((l) => `${l.label}=${l.count}`).join(' '),
    missingReactWrapper: COMPONENTS.filter((c) => !c.react).map((c) => c.slug),
    icons: ICON_GLYPHS.length,
  };
}
