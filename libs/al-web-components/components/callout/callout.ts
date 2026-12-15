import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './callout.scss';

/**
 * A note set apart from the text around it by a rule down its leading edge:
 * a caveat, a tip, a pointer to where something is explained. It renders with
 * `role="note"`, so assistive technology reads it as an aside to the content
 * it sits in, not as an alert.
 *
 * Use `<al-alert>` for a status the reader must act on, and `<al-testimonial>`
 * for a quotation.
 *
 * @summary A quiet note with a leading rule, read as an aside (role="note"): caveats, tips and pointers in prose.
 *
 * @slot - The note: text, or paragraphs and links.
 */
export class ALCallout extends ALElement {
  static el = 'al-callout';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The size of the note's text. Unset renders the `sm` size.
   * - **sm** (default) body-sm, in running text
   * - **xs** body-xs, under a panel or a table
   */
  @property()
  accessor size: 'xs' | 'sm' = 'sm';

  /**
   * The colour of the rule.
   * - **neutral** (default) the border colour
   * - **primary** the accent colour, for a note that must be seen
   */
  @property()
  accessor emphasis: 'neutral' | 'primary' = 'neutral';

  render() {
    const componentClassNames = this.componentClassNames('al-c-callout', {
      'al-c-callout--xs': this.size === 'xs',
      'al-c-callout--primary': this.emphasis === 'primary'
    });
    return html`<div class="${componentClassNames}" role="note"><slot></slot></div>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCallout.el) === undefined) {
  customElements.define(ALCallout.el, ALCallout);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-callout': ALCallout;
  }
}
