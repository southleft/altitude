import { html, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './divider.scss';

/**
 * A one-pixel rule that separates two groups of content, drawn horizontally (the default) or
 * vertically. It renders a native `<hr>`, so assistive technology announces it as a separator.
 *
 * Use it where a visible line carries meaning: between unrelated sections of a panel or card
 * body, between a toolbar's groups (`orientation="vertical"`), or above a list's footer.
 *
 * Do not use it to make space: spacing between siblings is `<al-layout gap="…">`, and a border
 * that belongs to a surface is that surface's own (`al-card`, `al-dropdown-panel`). A vertical
 * divider stretches to the height of the flex row it sits in (a row `<al-layout>`); outside a
 * flex row it needs a parent with a height.
 *
 * @summary Semantic horizontal or vertical separator rule (a native `<hr>`).
 */
export class ALDivider extends ALElement {
  static el = 'al-divider';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The axis the rule is drawn along. `horizontal` spans the container's full width; `vertical`
   * spans its full height and sets `aria-orientation="vertical"` on the `<hr>`, so it is announced
   * as a vertical separator. A vertical divider stretches to the height of the row it sits in.
   * @default 'horizontal'
   */
  @property({ reflect: true })
  accessor orientation: 'horizontal' | 'vertical';

  /**
   * Deprecated alias for `orientation="vertical"`, kept so existing markup keeps working.
   * `variant="vertical"` draws the vertical rule when `orientation` is not set; `orientation`
   * wins when both are present.
   *
   * @deprecated Use `orientation="vertical"`. `variant` carried the orientation axis under a
   * name the rest of the library uses for emphasis.
   */
  @property({ reflect: true })
  accessor variant: 'vertical';

  /** The orientation actually drawn: `orientation` first, then the deprecated `variant`. */
  private get resolvedOrientation(): 'horizontal' | 'vertical' {
    if (this.orientation === 'vertical' || this.orientation === 'horizontal') return this.orientation;
    return this.variant === 'vertical' ? 'vertical' : 'horizontal';
  }

  render() {
    const isVertical = this.resolvedOrientation === 'vertical';
    const componentClassNames = this.componentClassNames('al-c-divider', {
      'al-c-divider--vertical': isVertical
    });

    /*
     * `aria-orientation` only when vertical: `horizontal` is the implicit value of an `<hr>`
     * (role `separator`), so stating it would add nothing. Before this the vertical form was a
     * bare `<hr>` and was announced as a horizontal rule.
     */
    return html` <hr class="${componentClassNames}" aria-orientation=${isVertical ? 'vertical' : nothing} /> `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDivider.el) === undefined) {
  customElements.define(ALDivider.el, ALDivider);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-divider': ALDivider;
  }
}
