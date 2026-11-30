import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './heading.scss';

/**
 * A section or page title: renders a real `h1`–`h6` element with the system's
 * heading typography.
 *
 * Choose the two properties independently. `tagName` is the document-outline
 * LEVEL (one `h1` per page, then `h2` for sections, `h3` inside them; never
 * skip a level for looks). `variant` is the visual SIZE. A dashboard card
 * title is typically `tagName="h3" variant="sm"`, a page title
 * `tagName="h1" variant="lg"` and a marketing hero `variant="display-lg"`.
 *
 * Sizes step down one notch at viewports 768px wide and narrower: `sm`
 * renders at the body-lg size, `md` at sm, `lg` at md, `display-sm` at lg,
 * and so on. The weight is regular unless `isBold` is set.
 *
 * Do not use it for body copy or labels (use `al-text-block`), for a title a
 * component already renders from its own property (the `heading` of
 * `al-dialog`, `al-popover` or `al-empty-state`), or for a KPI value (use
 * `al-stat`). Do not pick a heading level to get a size; pick the level from
 * the outline and the size from `variant`.
 *
 * Note: the `tagName` PROPERTY shadows the native `Element.tagName`, so
 * `heading.tagName` returns the level (`"h2"`), not `"AL-HEADING"`. Use
 * `localName` when you need the element's own tag.
 *
 * @summary Section or page title that renders a real h1–h6 (`tagName`) at an independent visual size (`variant`).
 *
 * @slot - The heading text. A slotted `a` inherits the heading colour, loses its underline and dims on hover, so a linked heading needs no extra styling.
 */
export class ALHeading extends ALElement {
  static el = 'al-heading';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The visual size, independent of the heading level.
   * Unset renders the `sm` size, so `variant="sm"` and no variant look the
   * same.
   * - **sm** (default) heading-sm: 20px / 28px
   * - **md** heading-md: 24px / 32px
   * - **lg** heading-lg: 28px / 36px
   * - **display-sm** display-sm: 32px / 40px
   * - **display-md** display-md: 36px / 44px
   * - **display-lg** display-lg: 48px / 52px
   *
   * Pixel values are the Altitude project's at viewports wider than 768px;
   * each size steps down one notch at 768px and narrower, and a brand
   * stylesheet may restate them.
   */
  @property()
  accessor variant: 'display-lg' | 'display-md' | 'display-sm' | 'lg' | 'md' | 'sm';

  /**
   * The heading element to render (`h1` to `h6`): its level in the document outline.
   * Defaults to `h2`. Any other value also renders an `h2`, so `tagName="p"`
   * does not produce a paragraph.
   *
   * This property shadows the native `Element.tagName`: reading
   * `heading.tagName` returns this value, so use `localName` to get
   * `"al-heading"`.
   */
  @property()
  accessor tagName: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' = 'h2';

  /**
   * Renders the heading in the semibold weight instead of the regular weight.
   */
  @property({ type: Boolean })
  accessor isBold: boolean;

  render() {
    const componentClassNames = this.componentClassNames('al-c-heading', {
      'al-c-heading--sm': this.variant === 'sm',
      'al-c-heading--md': this.variant === 'md',
      'al-c-heading--lg': this.variant === 'lg',
      'al-c-heading--display-sm': this.variant === 'display-sm',
      'al-c-heading--display-md': this.variant === 'display-md',
      'al-c-heading--display-lg': this.variant === 'display-lg',
      'al-is-bold': this.isBold
    });

    switch (this.tagName) {
      case 'h1':
        return html`<h1 class="${componentClassNames}"><slot></slot></h1>`;
      case 'h2':
        return html`<h2 class="${componentClassNames}"><slot></slot></h2>`;
      case 'h3':
        return html`<h3 class="${componentClassNames}"><slot></slot></h3>`;
      case 'h4':
        return html`<h4 class="${componentClassNames}"><slot></slot></h4>`;
      case 'h5':
        return html`<h5 class="${componentClassNames}"><slot></slot></h5>`;
      case 'h6':
        return html`<h6 class="${componentClassNames}"><slot></slot></h6>`;
      default:
        /*
         * FAIL SAFE, not fail silent. The switch had no default, so an unsupported
         * `tagName` made render() return undefined — Lit then clears the shadow root,
         * there is no <slot> for the light DOM to project into, and the content
         * DISAPPEARS. Measured 2026-09-04 on southleft.com's scorecard: five elements
         * written as `tagName="p"` (the per-band score labels and the running total)
         * rendered a bare comment node at height 0. Nothing errored and nothing warned;
         * the numbers were simply not on the page.
         *
         * Falling back to the accessor's own declared default keeps the content
         * visible. `tagName` is typed to h1..h6, so this branch is unreachable from
         * TypeScript and exists for the values HTML can still hand a custom element.
         */
        return html`<h2 class="${componentClassNames}"><slot></slot></h2>`;
    }
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALHeading.el) === undefined) {
  customElements.define(ALHeading.el, ALHeading);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-heading': ALHeading;
  }
}
