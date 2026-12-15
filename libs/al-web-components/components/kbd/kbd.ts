import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './kbd.scss';

/**
 * A keyboard key: Enter, Escape, ⌘, an arrow. It renders a real `kbd` element
 * as a small key cap that sits in a line of text. Write one per key and put
 * the separator between them as text: `<al-kbd>Ctrl</al-kbd>+<al-kbd>C</al-kbd>`.
 *
 * Use `<al-code>` for something typed as code, not pressed.
 *
 * @summary An inline keyboard key cap on a real kbd element, for shortcuts in prose, tooltips and menus.
 *
 * @slot - The key's name or symbol, as it is printed on the key.
 */
export class ALKbd extends ALElement {
  static el = 'al-kbd';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The size of the key cap. Unset renders the `xs` size, for prose and
   * menus; `sm` sits beside larger text.
   */
  @property()
  accessor size: 'xs' | 'sm' = 'xs';

  render() {
    const componentClassNames = this.componentClassNames('al-c-kbd', {
      'al-c-kbd--sm': this.size === 'sm'
    });
    return html`<kbd class="${componentClassNames}"><slot></slot></kbd>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALKbd.el) === undefined) {
  customElements.define(ALKbd.el, ALKbd);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-kbd': ALKbd;
  }
}
