import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './dek.scss';

/**
 * The lede under a heading: one or two sentences that say what the page or
 * section is for. It renders a paragraph in the body type role, in the weak
 * content colour, with its lines balanced so the last one is not a single
 * word. Use `<al-text>` for the copy that follows it and `<al-kicker>` for the
 * label above the heading.
 *
 * @summary The lede paragraph under a heading, in the weak content colour with balanced lines (Mortar's and Figma's Dek).
 *
 * @slot - The lede. Keep it to one or two sentences; inline links and code inherit its type.
 */
export class ALDek extends ALElement {
  static el = 'al-dek';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The size of the lede. Unset renders the `md` size.
   * - **md** (default) body-md: 16px / 24px, under a section heading
   * - **lg** body-lg: 20px / 28px, under a page title
   *
   * Pixel values are the Altitude project's; a brand stylesheet may restate
   * them.
   */
  @property()
  accessor size: 'md' | 'lg' = 'md';

  render() {
    const componentClassNames = this.componentClassNames('al-c-dek', {
      'al-c-dek--lg': this.size === 'lg'
    });
    return html`<p class="${componentClassNames}"><slot></slot></p>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDek.el) === undefined) {
  customElements.define(ALDek.el, ALDek);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-dek': ALDek;
  }
}
