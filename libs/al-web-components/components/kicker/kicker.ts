import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './kicker.scss';

/**
 * A short eyebrow label set above a heading or a section: it names the kind of
 * thing that follows ("Guidance", "Atomic by design", "Playground"). It renders
 * the kicker type role, small mono uppercase, so a label written in sentence
 * case still reads as an eyebrow. Use `<al-heading>` for the title it sits
 * above, and `<al-badge>` for a status.
 *
 * @summary Small uppercase eyebrow label above a heading or section (the kicker type role, as Mortar's and Figma's Kicker).
 *
 * @slot - The label text. Keep it to a few words; it is not wrapped in any heading, so it never enters the document outline.
 */
export class ALKicker extends ALElement {
  static el = 'al-kicker';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The size of the label. Unset renders the `sm` size.
   * - **sm** (default) kicker-sm: 12px / 20px
   * - **xs** kicker-xs: 10px / 14px
   *
   * Pixel values are the Altitude project's; a brand stylesheet may restate
   * them.
   */
  @property()
  accessor size: 'sm' | 'xs' = 'sm';

  /**
   * Renders the label bold. A kicker is semibold by default; bold sets the
   * kicker role's bold weight.
   */
  @property({ type: Boolean })
  accessor isBold: boolean;

  /**
   * The label's colour.
   * - **neutral** (default) the weak content colour, quiet beside its title
   * - **primary** the accent colour, for a kicker that leads a section
   */
  @property()
  accessor emphasis: 'neutral' | 'primary' = 'neutral';

  /**
   * Marks drawn around the label, in the kicker's own colour and type.
   * - **brackets** `<label>`, the Southleft kicker form
   * - **slashes** `/// label`, the docs' section kicker
   *
   * The marks are hidden from assistive technology, so the label is read
   * without them. Write the label alone; never type the marks into the text.
   */
  @property()
  accessor decoration: 'brackets' | 'slashes';

  render() {
    const componentClassNames = this.componentClassNames('al-c-kicker', {
      'al-c-kicker--xs': this.size === 'xs',
      'al-c-kicker--primary': this.emphasis === 'primary',
      'al-is-bold': this.isBold
    });
    const mark = (text: string) => html`<span class="al-c-kicker__mark" aria-hidden="true">${text}</span>`;

    if (this.decoration === 'brackets') {
      return html`<span class="${componentClassNames}">${mark('<')}<slot></slot>${mark('>')}</span>`;
    }
    if (this.decoration === 'slashes') {
      return html`<span class="${componentClassNames}">${mark('///')} <slot></slot></span>`;
    }
    return html`<span class="${componentClassNames}"><slot></slot></span>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALKicker.el) === undefined) {
  customElements.define(ALKicker.el, ALKicker);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-kicker': ALKicker;
  }
}
