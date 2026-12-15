import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './description-item.scss';

/**
 * One key/value pair in an `<al-description-list>`: it renders a `dl` holding
 * the `dt` (the `term`) and the `dd` around the slotted value. Its orientation
 * and divider come from the list.
 *
 * @summary One term and its value (dt and dd) inside an al-description-list.
 *
 * @slot - The value: text, a number, a code literal, a link.
 * @slot term - The term as markup (a kicker, an icon and text), in place of the `term` property.
 */
export class ALDescriptionItem extends ALElement {
  static el = 'al-description-item';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /** The term: what the value is. */
  @property()
  accessor term: string;

  /** Set by the list: whether the term sits above or beside the value. */
  @property({ reflect: true })
  accessor orientation: 'vertical' | 'horizontal' = 'vertical';

  /** Set by the list: whether a divider runs under the pair. */
  @property({ type: Boolean, reflect: true })
  accessor hasDivider: boolean;

  render() {
    const componentClassNames = this.componentClassNames('al-c-description-item', {
      'al-c-description-item--horizontal': this.orientation === 'horizontal',
      'al-is-divided': this.hasDivider
    });
    return html`<dl class="${componentClassNames}">
      <dt class="al-c-description-item__term"><slot name="term">${this.term}</slot></dt>
      <dd class="al-c-description-item__value"><slot></slot></dd>
    </dl>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDescriptionItem.el) === undefined) {
  customElements.define(ALDescriptionItem.el, ALDescriptionItem);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-description-item': ALDescriptionItem;
  }
}
