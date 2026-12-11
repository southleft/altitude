import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './header.scss';

/**
 * The page header landmark: renders a `<header>` (the `banner` landmark when
 * it is not nested inside an `article`, `aside`, `main`, `nav` or `section`)
 * and owns only the bar's chrome: surface, padding, minimum height, the
 * opt-in `sticky` and `elevated` behaviour, and the stacking context.
 *
 * Use one per page, above the main content, for the brand mark, primary
 * navigation and global actions (search, account). Arrangement is not the
 * header's job: nest one `al-layout` and lay the bar out there. The single
 * slotted child stretches to the full width of the bar and is centred
 * vertically, so no `grow` is needed.
 *
 * Compose for small screens with wrapping, not breakpoints: put the brand and
 * the navigation in one `al-layout direction="row" wrap` cluster and the
 * actions beside it, and the navigation drops under the brand when the bar is
 * too narrow (see the Default story, which holds from 1440px to 350px). The
 * bar's height is a minimum, so a header that wraps to two rows grows instead
 * of clipping. Wide content (a long nav, a table) is clamped to the bar's
 * width rather than stretching it.
 *
 * Do not use it for the header of a card, dialog or drawer (those components
 * have `header` slots or a `heading` property), or for a section title inside
 * the page (use `al-heading`). Mark the navigation itself up as a `nav` with an
 * accessible name; the header does not add one. See "Arrangement vs.
 * semantics" in AGENTS.md.
 *
 * @summary Page header landmark (`<header>`) with opt-in sticky and elevated chrome; arrange its content with one al-layout.
 *
 * @slot - The header content. Slot one `al-layout` and arrange the brand, navigation and actions inside it.
 *
 * @cssproperty --al-header-min-height - Minimum bar height. Defaults to `--al-semantic-size-height-header`. A MINIMUM, not a fixed height, so a wrapping header grows instead of clipping.
 * @cssproperty --al-header-padding - Inline/block padding around the content. Defaults to `--al-semantic-space`.
 * @cssproperty --al-header-background - Bar background. Defaults to `--al-semantic-color-background`.
 * @cssproperty --al-header-border-block-end - Hairline rule under the bar. Defaults to `none`. Use instead of `elevated` when a translucent bar should read as a rule rather than a lift.
 * @cssproperty --al-header-backdrop-filter - Filter applied to what scrolls behind the bar, e.g. `blur(12px)`. Defaults to `none`. Pair with a translucent `--al-header-background`.
 */
export class ALHeader extends ALElement {
  static el = 'al-header';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Sticks the bar to the top of its nearest scroll container.
   * Uses `position: sticky` and z-index 400. It sticks only while its parent
   * element is taller than the bar, so place it directly in the page shell,
   * not in a wrapper sized to the bar. Off by default.
   */
  @property({ type: Boolean, reflect: true })
  accessor sticky: boolean;

  /**
   * Casts a shadow under the bar to separate it from the content beneath.
   * Uses `--al-semantic-effect-box-shadow-md`. Off by default; usually paired with
   * `sticky`.
   */
  @property({ type: Boolean, reflect: true })
  accessor elevated: boolean;

  render() {
    const componentClassNames = this.componentClassNames('al-c-header', {
      'al-is-sticky': this.sticky,
      'al-is-elevated': this.elevated
    });

    return html`
      <header class="${componentClassNames}">
        <slot></slot>
      </header>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALHeader.el) === undefined) {
  customElements.define(ALHeader.el, ALHeader);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-header': ALHeader;
  }
}
