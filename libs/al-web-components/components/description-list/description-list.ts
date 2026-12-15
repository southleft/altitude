import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import type { ALDescriptionItem } from '../description-item/description-item';
import styles from './description-list.scss';

/**
 * Key/value pairs on real description lists: status counts, a component's
 * facts, a token's properties. Each pair is an `<al-description-item term="…">`
 * that renders its own `dl`, `dt` and `dd` (a `dl` cannot hold a slot), and
 * every item takes the list's `orientation` and `hasDividers`. Items stack in one column; nest them
 * in an `<al-layout>` (inside the list) for a grid or a wrapping row.
 *
 * @summary Key/value pairs (al-description-item, each a real dl/dt/dd): a term beside or above each value.
 *
 * @slot - The `al-description-item`s, directly or inside one `al-layout`.
 */
export class ALDescriptionList extends ALElement {
  static el = 'al-description-list';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Where each term sits.
   * - **vertical** (default) above its value
   * - **horizontal** beside it, the value at the far end of the row
   */
  @property()
  accessor orientation: 'vertical' | 'horizontal' = 'vertical';

  /** Draws a divider under every pair, for a list of rows. */
  @property({ type: Boolean })
  accessor hasDividers: boolean;

  /** Hand the list's settings to every item, however deep the al-layout nests it. */
  private syncItems = () => {
    // By tag prefix, so versioned tags (al-description-item-1-2-3) are found too.
    const items = [...this.querySelectorAll<ALDescriptionItem>('*')].filter((el) => el.localName.startsWith('al-description-item'));
    for (const item of items) {
      item.orientation = this.orientation === 'horizontal' ? 'horizontal' : 'vertical';
      item.hasDivider = Boolean(this.hasDividers);
    }
  };

  protected updated() {
    this.syncItems();
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-description-list', {});
    return html`<div class="${componentClassNames}"><slot @slotchange=${this.syncItems}></slot></div>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDescriptionList.el) === undefined) {
  customElements.define(ALDescriptionList.el, ALDescriptionList);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-description-list': ALDescriptionList;
  }
}
