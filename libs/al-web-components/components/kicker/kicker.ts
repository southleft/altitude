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
   * The size of the label.
   * Unset renders the `sm` size, so `size="sm"` and no size look the
   * same.
   * - **sm** (default) kicker-sm: 12px / 20px
   * - **xs** kicker-xs: 10px / 14px
   *
   * Pixel values are the Altitude project's; a brand stylesheet may restate
   * them.
   */
  @property()
  accessor size: 'sm' | 'xs';

  /**
   * Renders the label at the kicker role's semibold weight.
   */
  @property({ type: Boolean })
  accessor isBold: boolean;

  render() {
    const componentClassNames = this.componentClassNames('al-c-kicker', {
      'al-c-kicker--xs': this.size === 'xs',
      'al-is-bold': this.isBold
    });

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
