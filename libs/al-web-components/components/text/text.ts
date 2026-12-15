import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './text.scss';

/**
 * Authored body copy: a paragraph, or a run of text inside one, in the body
 * type role. Pick its size, weight and colour from properties rather than
 * page CSS, so the copy stays on the type scale and restyles through the
 * component's hooks.
 *
 * Use `<al-heading>` for a title, `<al-dek>` for the lede under one,
 * `<al-kicker>` for an eyebrow label and `<al-text-block>` for a run of
 * authored Markdown (headings, lists and paragraphs together).
 *
 * @summary Body copy in the body type role, as a p, span or div, at a size, weight and colour from properties (Mortar's and Figma's Text).
 *
 * @slot - The text. Inline children (links, code, strong) inherit its type and colour.
 */
export class ALText extends ALElement {
  static el = 'al-text';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The element to render. A paragraph by default; `span` sits inside a
   * line of other text, `div` holds block children.
   *
   * This property shadows the native `Element.tagName`, so use `localName`
   * to read `"al-text"`.
   */
  @property({ reflect: true })
  accessor tagName: 'p' | 'span' | 'div' = 'p';

  /**
   * The size of the text. Unset renders the `md` size.
   * - **xs** body-xs: 12px / 20px
   * - **sm** body-sm: 14px / 22px
   * - **md** (default) body-md: 16px / 26px
   * - **lg** body-lg: 20px / 32px
   *
   * Pixel values are the Altitude project's; a brand stylesheet may restate
   * them.
   */
  @property()
  accessor size: 'xs' | 'sm' | 'md' | 'lg' = 'md';

  /**
   * The weight of the text: one of the body role's four weights.
   */
  @property()
  accessor weight: 'regular' | 'medium' | 'semibold' | 'bold' = 'regular';

  /**
   * The colour of the text.
   * - **neutral** (default) the content colour, for copy that is read
   * - **secondary** the weak content colour, for supporting copy
   * - **primary** the accent colour
   */
  @property()
  accessor emphasis: 'neutral' | 'secondary' | 'primary' = 'neutral';

  render() {
    const size = ['xs', 'sm', 'lg'].includes(this.size) ? this.size : 'md';
    const weight = ['medium', 'semibold', 'bold'].includes(this.weight) ? this.weight : 'regular';
    const componentClassNames = this.componentClassNames('al-c-text', {
      [`al-c-text--${size}`]: size !== 'md',
      [`al-c-text--${weight}`]: weight !== 'regular',
      'al-c-text--secondary': this.emphasis === 'secondary',
      'al-c-text--primary': this.emphasis === 'primary'
    });

    if (this.tagName === 'span') return html`<span class="${componentClassNames}"><slot></slot></span>`;
    if (this.tagName === 'div') return html`<div class="${componentClassNames}"><slot></slot></div>`;
    // Any other value renders the declared default, so the text never vanishes.
    return html`<p class="${componentClassNames}"><slot></slot></p>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALText.el) === undefined) {
  customElements.define(ALText.el, ALText);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-text': ALText;
  }
}
