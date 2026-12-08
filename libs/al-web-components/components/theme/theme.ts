// `<al-theme>` — the scoped axis host. The public description is the class
// JSDoc below (it is what the custom elements manifest, the docs site and
// llms.txt read); this header only records implementation notes.
//
// No palette lives in this component. A design system's colours, type and
// radii are its own stylesheet (`project/<id>.css`: `:root,
// [data-al-project='<id>']` for the default mode plus `[data-al-mode='…']`
// deltas, emitted by `styles/tokens-config.v5.mjs`). No axis CSS lives here
// either: every axis (mode, density, text size, contrast, motion, shape) is a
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

/** The parent element in the composed tree: a shadow root's host stands in for the root. */
const composedParent = (node: Node): Element | null => {
  const parent = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
  return parent instanceof Element ? parent : null;
};

/**
 * A theming host: wraps a subtree and sets its colour mode and four token axes
 * (density, text size, contrast, motion, shape) for every component inside it. It renders
 * nothing of its own (`display: contents`), so it never affects layout.
 *
 * A theme host does not choose the design system. The palette comes from the
 * system's stylesheet, `@southleft/al-web-components/project/<id>.css`, which
 * the page must load (after `main.css`). There is no `brand` attribute. Render
 * one design system per page: the stylesheets' `[data-al-mode]` blocks are not
 * scoped by system, so with two loaded the later one supplies the mode values
 * for every subtree.
 *
 * Wrap the app once at the root, `<al-theme mode="light">…</al-theme>`, and nest
 * another `<al-theme>` only to change an axis for one region (a compact data
 * table, a dark sidebar). A nested host inherits every axis it does not set.
 * Each prop is mirrored onto the host as `data-al-<axis>`, the attribute the
 * design system's stylesheet selects on, so a region can also set an axis with
 * no component: `<section data-al-density="compact">`. The page's own background
 * is not repainted by this element; set `data-al-mode` on `<html>` as well if
 * the body colour must follow the mode.
 *
 * Do not use it to style one component (use that component's own props or
 * `--al-<component>-*` hooks), or to switch design systems (load the system's
 * stylesheet).
 *
 * @summary Scoped theme host that sets colour mode, density, text size, contrast, motion and shape for its subtree.
 *
 * @slot - The content the theme applies to.
 */
export class ALTheme extends ALElement {
  static el = 'al-theme';

  /**
   * Colour mode of the subtree: `light` or `dark`. Mirrored onto the host as
   * `data-al-mode`, which the design system's stylesheet
   * (`project/<id>.css`) selects on; the values themselves live there.
   *
   * Unset, the host inherits the mode of the nearest ancestor that sets one: an
   * enclosing `<al-theme>` or any element carrying `data-al-mode` (for
   * example `<html data-al-mode="dark">`). An outermost host with no such
   * ancestor renders `light`, as it always has, and so does a host that
   * carries its own `data-al-project` (it starts a new design-system scope).
   *
   * A data attribute rather than `[mode]`: the versioned registry renames the
   * tag (`al-theme-1-2-3`), so a tag-qualified selector would stop matching,
   * and a bare `[mode='light']` in a global stylesheet would match unrelated
   * elements. It also means a page can set a mode on `<html>` or any element
   * with no component at all.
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
    // picks up (or stops inheriting) that subtree's mode.
    this.syncModeMirror();
  }

  /**
   * Mirror `mode` onto the host so the project stylesheet's
   * `[data-al-mode='…']` block matches this element. Custom properties set
   * there inherit through the shadow boundary into every component below,
   * which is what makes a SUBTREE themeable without the palette living here.
   */
  updated(changed: Map<string, unknown>) {
    super.updated(changed as never);
    if (changed.has('mode') || (this.mode && !this.hasAttribute('data-al-mode'))) {
      this.syncModeMirror();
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

  /**
   * Write `data-al-mode` for the current `mode`.
   *
   * Set: mirror it. Unset ("no opinion" — also what a consumer gets by writing
   * `el.mode = undefined`, which the docs playground does for an empty enum
   * control): drop the mirror so the host inherits its ancestor's mode, unless
   * no ancestor sets one, in which case stamp `light`. Mode used to default to
   * `light` unconditionally, which made every NESTED host (one added only for
   * `density`, say) silently re-light a dark subtree; the outermost-host
   * fallback keeps a standalone `<al-theme>` rendering exactly as before.
   * Changes `data-al-mode` only, never the consumer's `mode` property.
   */
  private syncModeMirror() {
    if (this.mode) {
      this.setAttribute('data-al-mode', this.mode);
    } else if (!this.hasAttribute('data-al-project') && this.hasModeAncestor()) {
      // A host's own `data-al-project` re-declares the stylesheet's default
      // mode ON this element, so dropping the mirror could not inherit anyway.
      this.removeAttribute('data-al-mode');
    } else {
      this.setAttribute('data-al-mode', 'light');
    }
  }

  /**
   * True when an ancestor (crossing shadow roots) decides the mode: another
   * theme host, or any element carrying `data-al-mode`. A `data-al-project`
   * element without a mode ends the search — the project block re-declares the
   * stylesheet's default mode there, so there is nothing to inherit past it.
   */
  private hasModeAncestor(): boolean {
    for (let parent = composedParent(this); parent; parent = composedParent(parent)) {
      if (parent.hasAttribute('data-al-mode')) return true;
      if (parent instanceof ALTheme || /^al-theme(?:-\d|$)/.test(parent.localName)) return true;
      if (parent.hasAttribute('data-al-project')) return false;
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
