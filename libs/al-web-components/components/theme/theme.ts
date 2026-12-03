// `<al-theme>` — the scoped axis host. The public description is the class
// JSDoc below (it is what the custom elements manifest, the docs site and
// llms.txt read); this header only records implementation notes.
//
// No palette lives in this component. A design system's colours, type and
// radii are its own stylesheet (`project/<id>.css`: `:root,
// [data-al-project='<id>']` for the default mode plus `[data-al-mode='…']`
// deltas, emitted by `styles/tokens-config.v5.mjs`). This element mirrors
// `mode` onto its host as `data-al-mode` for those blocks to match, and owns
// the four non-palette axes, which are DTCG mode files
// (`styles/tokens-dtcg/tier-2/axis/<axis>/<mode>.json`) emitted as the
// `:host([…])` rules `theme.scss` loads. See `.altitude/AXES.md`.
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
 * (density, contrast, motion, shape) for every component inside it. It renders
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
 * table, a dark sidebar). A nested host inherits every axis it does not set,
 * including `mode`, except `contrast`, which resets to `normal` unless the
 * nested host sets `contrast="more"` too. The page's own background
 * is not repainted by this element; set `data-al-mode` on `<html>` as well if
 * the body colour must follow the mode.
 *
 * Do not use it to style one component (use that component's own props or
 * `--al-<component>-*` hooks), or to switch design systems (load the system's
 * stylesheet).
 *
 * @summary Scoped theme host that sets colour mode, density, contrast, motion and shape for its subtree.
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
   * Spacing density: `compact` and `cozy` shrink the `--al-semantic-space-sm/-md/-lg`
   * steps that components pad and gap with; `comfortable` is the stylesheet's
   * own spacing. Unset, a nested host inherits its ancestor's density.
   */
  @property() accessor density: 'compact' | 'cozy' | 'comfortable' = 'comfortable';

  /**
   * Contrast: `more` raises `--al-semantic-opacity-disabled` from 0.4 to 1.0, so
   * disabled content clears WCAG AA text contrast, and draws neutral borders in
   * `currentColor`. Any host without `contrast="more"` renders `normal`,
   * including one nested inside a `contrast="more"` host.
   */
  @property() accessor contrast: 'normal' | 'more' = 'normal';

  /**
   * Motion axis. Falls back to `prefers-reduced-motion` when unset.
   * `expressive` lengthens durations and swaps in springier easing on the
   * `theme.animation.{duration,timing}.role.*` tokens; `reduced` still wins
   * under `prefers-reduced-motion` unless `full` is set (accessibility-first
   * — `expressive` is a decorative upgrade, not an override of the OS
   * preference).
   */
  @property() accessor motion: 'full' | 'reduced' | 'expressive' | undefined;

  /**
   * Shape axis. Repoints the `semantic.border.radius.*` role tokens
   * (action/control/surface/indicator) that components map their
   * border-radius usage to. `default` (unset) reproduces today's per-brand
   * radii exactly — the role tokens resolve through the existing
   * `--al-semantic-border-radius{,-lg,-round}` chain, so a brand's own radius
   * identity still shows through until `sharp`/`pill` overrides it.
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
