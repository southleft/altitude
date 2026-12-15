import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './code.scss';

/**
 * An inline code literal: a tag name, token, property, path or command set in
 * the code type role inside a line of text. It renders a real `code` element
 * and takes the colour of the text around it, so a literal in a muted
 * paragraph stays muted.
 *
 * Use it for one literal in running text. A multi-line block is a `pre` (the
 * docs' code panels); a label above a section is `<al-kicker>`.
 *
 * @summary An inline code literal in the code type role, optionally on a quiet wash (Mortar's and Figma's Code).
 *
 * @slot - The literal. Keep it exact and case-significant; it is never uppercased.
 */
export class ALCode extends ALElement {
  static el = 'al-code';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The size of the literal. Unset renders the `xs` size.
   * - **xs** (default) code-xs: 12px / 16px
   * - **sm** code-sm: 14px / 20px
   *
   * Pixel values are the Altitude project's; a brand stylesheet may restate
   * them.
   */
  @property()
  accessor size: 'xs' | 'sm' = 'xs';

  /**
   * Sets the literal on a quiet wash: the background colour, a weak border
   * and a little inline padding, so it stands apart from prose.
   */
  @property({ type: Boolean })
  accessor hasBackground: boolean;

  render() {
    const componentClassNames = this.componentClassNames('al-c-code', {
      'al-c-code--sm': this.size === 'sm',
      'al-has-background': this.hasBackground
    });
    return html`<code class="${componentClassNames}"><slot></slot></code>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCode.el) === undefined) {
  customElements.define(ALCode.el, ALCode);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-code': ALCode;
  }
}
