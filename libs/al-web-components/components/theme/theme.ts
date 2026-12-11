// `<al-theme>` — the scoped axis host. The public description is the class
// JSDoc below (it is what the custom elements manifest, the docs site and
// llms.txt read); this header only records implementation notes.
//
// No palette lives in this component. A design system's colours, type and
// radii are its own stylesheet (`project/<id>.css`: `:root,
// [data-al-theme='<id>']` for the default colour scheme plus
// `[data-al-color-scheme='…']` deltas, emitted by `styles/tokens-config.v5.mjs`,
// each also under its v2 name, `data-al-project` / `data-al-mode`, through v3).
// No axis CSS lives here either: every axis (colour scheme, density, text size,
// contrast, motion, shape) is a
// `data-al-<axis>` rule in that same stylesheet, which any element can carry,
// and this element mirrors each prop onto its host as that attribute (lore
// decision/axes-are-data-attributes, #117). The axes themselves are DTCG mode
// files (`styles/tokens-dtcg/tier-02-semantic/axis/<axis>/<mode>.json`).
// See `.altitude/AXES.md`.
//
// There is no `brand` attribute (removed 2026-09-10, #42).

import { html, css, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './theme.scss';

/**
 * The scheme and theme attributes, and their v2 names (kept through v3; lore
 * decision/scheme-and-theme-attributes). The project stylesheet selects on both.
 */
const SCHEME_ATTR = 'data-al-color-scheme';
const LEGACY_SCHEME_ATTR = 'data-al-mode';
const THEME_ATTR = 'data-al-theme';
const LEGACY_THEME_ATTR = 'data-al-project';

/** Whether an element starts a design-system scope (`data-al-theme`, or its v2 name). */
const startsThemeScope = (el: Element) => el.hasAttribute(THEME_ATTR) || el.hasAttribute(LEGACY_THEME_ATTR);

/** The parent element in the composed tree: a shadow root's host stands in for the root. */
const composedParent = (node: Node): Element | null => {
  const parent = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
  return parent instanceof Element ? parent : null;
};

/**
 * A theming host: wraps a subtree and sets its colour scheme and token axes
 * (density, text size, contrast, motion, shape) for every component inside it. It renders
 * nothing of its own (`display: contents`), so it never affects layout.
 *
 * A theme host does not choose the design system. The palette comes from the
 * system's stylesheet, `@southleft/al-web-components/project/<id>.css`, which
 * the page must load (after `main.css`). There is no `brand` attribute. Render
 * one design system per page: the stylesheets' `[data-al-color-scheme]` blocks
 * are not scoped by system, so with two loaded the later one supplies the
 * colour-scheme values for every subtree.
 *
 * Wrap the app once at the root, `<al-theme color-scheme="light">…</al-theme>`, and nest
 * another `<al-theme>` only to change an axis for one region (a compact data
 * table, a dark sidebar). A nested host inherits every axis it does not set.
 * Each prop is mirrored onto the host as `data-al-<axis>`, the attribute the
 * design system's stylesheet selects on, so a region can also set an axis with
 * no component: `<section data-al-density="compact">`. The page's own background
 * is not repainted by this element; set `data-al-color-scheme` on `<html>` as
 * well if the body colour must follow the scheme.
 *
 * Do not use it to style one component (use that component's own props or
 * `--al-<component>-*` hooks), or to switch design systems (load the system's
 * stylesheet).
 *
 * @summary Scoped theme host that sets colour scheme, density, text size, contrast, motion and shape for its subtree.
 *
 * @slot - The content the theme applies to.
 */
export class ALTheme extends ALElement {
  static el = 'al-theme';

  /**
   * Colour scheme of the subtree: `light` or `dark`. Mirrored onto the host as
   * `data-al-color-scheme`, which the design system's stylesheet
   * (`project/<id>.css`) selects on; the values themselves live there, in the
   * token tree's `color-scheme` collection.
   *
   * Unset, the host inherits the scheme of the nearest ancestor that sets one:
   * an enclosing `<al-theme>` or any element carrying `data-al-color-scheme`
   * (for example `<html data-al-color-scheme="dark">`). An outermost host with no
   * such ancestor renders `light`, as it always has, and so does a host that
   * carries its own `data-al-theme` (it starts a new design-system scope).
   *
   * A data attribute rather than `[color-scheme]`: the versioned registry
   * renames the tag (`al-theme-1-2-3`), so a tag-qualified selector would stop
   * matching, and a bare attribute selector in a global stylesheet would match
   * unrelated elements. It also means a page can set a scheme on `<html>` or
   * any element with no component at all.
   */
  @property({ attribute: 'color-scheme' }) accessor colorScheme: 'light' | 'dark' | undefined;

  /**
   * The v2 name of `colorScheme`, still honoured when `colorScheme` is unset.
   * The host also keeps writing the v2 mirror, `data-al-mode`, beside
   * `data-al-color-scheme`, so stylesheets that select on it keep matching.
   * @deprecated Use `color-scheme` (`colorScheme`). Removed in v4.
   */
  @property() accessor mode: 'light' | 'dark' | undefined;

  /**
   * Spacing density, as in Mortar and Figma: `compact` moves every
   * `--al-semantic-space-*` rung and the control heights
   * (`--al-semantic-size-height-*`) one primitive step down; `comfortable`
   * moves the spacing one step up and keeps the control heights. `default`
   * resets a region to the stylesheet's own spacing. Mirrored onto the host
   * as `data-al-density`. Unset, a nested host inherits its ancestor's density.
   */
  @property() accessor density: 'default' | 'compact' | 'comfortable' | undefined;

  /**
   * Text size, as in Mortar: `small` moves every font size and line height
   * (the `--al-semantic-typography-font-size-*` / `-line-height-*` ladders and
   * each type role, `--al-semantic-typography-body-md-font-size` and the rest)
   * one primitive step down, `large` one step up. `default` resets a region to
   * the stylesheet's own type. Mirrored onto the host as `data-al-text-size`.
   * Unset, a nested host inherits its ancestor's text size.
   */
  @property({ attribute: 'text-size' }) accessor textSize: 'default' | 'small' | 'large' | undefined;

  /**
   * Surface contrast, as in Mortar and Figma: slides the neutral background
   * window (`--al-semantic-color-background-weak`, the unsuffixed default and
   * `-strong`) one rung along the colour scheme's ladder. `weak` moves it
   * toward the quiet end, `strong` toward the emphatic end; `default` (or
   * unset) is the colour scheme's own ladder. Mirrored onto the host as
   * `data-al-contrast`, which the design system's stylesheet selects on, so a
   * region can also set it with no component. Unset, a nested host inherits
   * its ancestor's contrast.
   */
  @property() accessor contrast: 'default' | 'weak' | 'strong' | undefined;

  /**
   * Motion axis, as in Mortar, mirrored onto the host as `data-al-motion`.
   * `expressive` lengthens the durations, `reduced` sets them to zero, and
   * `default` resets a region to the stylesheet's own. The OS
   * `prefers-reduced-motion` setting wins over every mode (Mortar's rule), on
   * the document root too, so `expressive` is a decorative upgrade that never
   * overrides it. `full` is a deprecated alias of `default`, kept until v4;
   * it no longer overrides the OS setting.
   */
  @property() accessor motion: 'default' | 'reduced' | 'expressive' | 'full' | undefined;

  /**
   * Shape axis. Repoints the `semantic.border.radius.*` role tokens
   * (action/control/surface/indicator) that components map their
   * border-radius usage to. `default` (unset) reproduces today's per-brand
   * radii exactly — the role tokens resolve through the existing
   * `--al-semantic-border-radius{,-lg,-round}` chain, so a brand's own radius
   * identity still shows through until `sharp`/`pill` overrides it; set
   * explicitly, `default` resets a region to that. Mirrored onto the host as
   * `data-al-shape`.
   */
  @property() accessor shape: 'default' | 'sharp' | 'pill' | undefined;

  connectedCallback() {
    super.connectedCallback();
    // Re-evaluated on every connect, so a host moved into a different subtree
    // picks up (or stops inheriting) that subtree's colour scheme.
    this.syncSchemeMirror();
  }

  /** The scheme this host asks for: `colorScheme`, else the deprecated `mode`. */
  private get scheme(): 'light' | 'dark' | undefined {
    return this.colorScheme ?? this.mode;
  }

  /**
   * Mirror the colour scheme onto the host so the project stylesheet's
   * `[data-al-color-scheme='…']` block matches this element. Custom properties
   * set there inherit through the shadow boundary into every component below,
   * which is what makes a SUBTREE themeable without the palette living here.
   */
  updated(changed: Map<string, unknown>) {
    super.updated(changed as never);
    if (changed.has('colorScheme') || changed.has('mode') || (this.scheme && !this.hasAttribute(SCHEME_ATTR))) {
      this.syncSchemeMirror();
    }
    const axes = { density: 'density', contrast: 'contrast', motion: 'motion', shape: 'shape', textSize: 'text-size' } as const;
    for (const [prop, axis] of Object.entries(axes) as [keyof typeof axes, string][]) {
      if (!changed.has(prop)) continue;
      // Set: mirror it. Unset: drop it, so the host inherits its ancestor's.
      const value = this[prop];
      if (value) this.setAttribute(`data-al-${axis}`, value);
      else this.removeAttribute(`data-al-${axis}`);
    }
  }

  /** Write (or drop) the scheme mirror, under its current name and its v2 name. */
  private setSchemeMirror(value: 'light' | 'dark' | null) {
    for (const attr of [SCHEME_ATTR, LEGACY_SCHEME_ATTR]) {
      if (value) this.setAttribute(attr, value);
      else this.removeAttribute(attr);
    }
  }

  /**
   * Write `data-al-color-scheme` (and the v2 `data-al-mode`) for the current scheme.
   *
   * Set: mirror it. Unset ("no opinion" — also what a consumer gets by writing
   * `el.colorScheme = undefined`, which the docs playground does for an empty
   * enum control): drop the mirror so the host inherits its ancestor's scheme,
   * unless no ancestor sets one, in which case stamp `light`. The scheme used to
   * default to `light` unconditionally, which made every NESTED host (one added
   * only for `density`, say) silently re-light a dark subtree; the
   * outermost-host fallback keeps a standalone `<al-theme>` rendering exactly
   * as before. Changes the mirror only, never the consumer's properties.
   */
  private syncSchemeMirror() {
    if (this.scheme) {
      this.setSchemeMirror(this.scheme);
    } else if (!startsThemeScope(this) && this.hasSchemeAncestor()) {
      // A host's own `data-al-theme` re-declares the stylesheet's default
      // scheme ON this element, so dropping the mirror could not inherit anyway.
      this.setSchemeMirror(null);
    } else {
      this.setSchemeMirror('light');
    }
  }

  /**
   * True when an ancestor (crossing shadow roots) decides the scheme: another
   * theme host, or any element carrying `data-al-color-scheme` (or `data-al-mode`).
   * A `data-al-theme` element without a scheme ends the search — the theme
   * block re-declares the stylesheet's default scheme there, so there is
   * nothing to inherit past it.
   */
  private hasSchemeAncestor(): boolean {
    for (let parent = composedParent(this); parent; parent = composedParent(parent)) {
      if (parent.hasAttribute(SCHEME_ATTR) || parent.hasAttribute(LEGACY_SCHEME_ATTR)) return true;
      if (parent instanceof ALTheme || /^al-theme(?:-\d|$)/.test(parent.localName)) return true;
      if (startsThemeScope(parent)) return false;
    }
    return false;
  }

  static get styles() {
    return [
      unsafeCSS(styles.toString()),
      css`
        @layer al.theme {
          :host { display: contents; }
        }
      `,
    ];
  }

  render() {
    return html`<slot></slot>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALTheme.el) === undefined) {
  customElements.define(ALTheme.el, ALTheme);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-theme': ALTheme;
  }
}
