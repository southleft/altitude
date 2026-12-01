import { TemplateResult, unsafeCSS } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import { property } from 'lit/decorators.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALLayout } from '../layout/layout';
import { ALElement } from '../ALElement';
import styles from './card.scss';

/**
 * A bordered surface that groups one subject (its media, heading, body, actions and footer) so a page
 * can show many of them side by side, such as products, KPIs with a chart, articles or people. The
 * card owns its regions (padding, dividers, the tinted footer); it decides nothing about how cards sit
 * next to each other.
 *
 * Regions render only when their slot is filled, in this order: `image`, a header row (`header` plus
 * `action-right`), the body (default slot), an actions row (`actions-start` / `actions-end`) and
 * `footer`. Arrange content inside a region with `<al-layout>`.
 *
 * When not to use it:
 * - Arranging boxes with spacing between them: use `al-layout` (its `grid` and `bento` variants lay out
 *   a grid of cards).
 * - A single number with a label and a trend: use `al-stat`.
 * - Rows of comparable fields scanned down a column: use `al-table`.
 * - Separating the whole page: one card around everything adds a border and no meaning.
 *
 * In a grid row, set `fill` so cards share the row height. The card clips overflow (`overflow: hidden`).
 * The floating panels of al-popover, al-select, al-combobox, al-search, al-date-picker and al-tooltip
 * render in the top layer, so a card does not cut them off. It still cuts off al-date-time-picker's panel.
 *
 * @summary Bordered content surface with image, header, body, actions and footer regions.
 *
 * @slot - The main content of the card (renders below the header).
 * @slot actions-start - Trailing-action row, leading edge (bottom-left). Use for a "View" / "Open" primary action.
 * @slot actions-end - Trailing-action row, trailing edge (bottom-right). Use for the canonical bottom-right primary action.
 * @slot action-right - Top-right single control (kebab / overflow menu), at the end of the header row. Renders the header row even when `header` is empty.
 * @slot image - Media rendered above the header, inset by the image region's own padding and taking the full content width; an `<al-avatar>` sits here too, which is the common case across the example apps.
 *
 *   NOT flush to the card edge: `.al-c-card__image` keeps a 16px inset on every side (card.scss), and bleeding it to the edge would wreck the avatar usages in `apps/angular`, `apps/astro` and `apps/svelte`. A card that needs edge-to-edge media wants a card that owns its own padding, not a flag here — see the `article` / `work` variants on Southleft's `al-card` in `libs/sl-web-components`, which move the padding onto the content column.
 * @slot header - Card heading row. Rendered above a hairline rule. Compose the row itself with `<al-layout>` when it carries a title and a control.
 * @slot footer - Card footer row, below a hairline rule and on a tinted ground. Compose it with `<al-layout>` rather than relying on slot order.
 *
 * @cssproperty --al-card-box-shadow - Elevation of the card. Defaults to `none` (cards are flat and delimited by their hairline border); set a shadow for a card that floats.
 */
export class ALCard extends ALElement {
  static el = 'al-card';

  private elementMap = register({
    elements: [[ALLayout.el, ALLayout]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });
  private layoutEl = unsafeStatic(this.elementMap.get(ALLayout.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Arrangement of the regions: `default` stacks them, `inline` places them side by side in a row.
   *
   * - **default** stacks image, header, body, actions and footer top to bottom, each full width.
   *   It is what an omitted `layout` renders, and is named so the axis is expressible in code
   *   rather than living as the absence of a value
   * - **inline** places the regions next to each other (wrapping when they run out of room), for
   *   media beside text; the actions column moves to the end
   */
  @property()
  accessor layout: 'default' | 'inline';

  /**
   * Surface treatment: `default` for the bordered card, `bare` to keep the regions without the surface.
   *
   * - **default** draws a hairline border, neutral background, surface radius and padded regions,
   *   with no shadow. It is what an omitted `variant` renders, and is named so the axis is
   *   expressible in code the way the Figma set names it (`Variant=Default`), rather than living
   *   as the absence of a value
   * - **bare** removes the border, background, radius and region padding, and the header and
   *   footer dividers, so only the content and its arrangement remain
   */
  @property()
  accessor variant: 'default' | 'bare';

  /**
   * Fills the available block size instead of hugging the content.
   *
   * For a card in a grid or a stretched flex row, where a row of cards should
   * share one height. Reflected, so a page can also select `al-card[fill]`.
   *
   * It has to be a property rather than something the page sets from outside:
   * `:host` is `display: contents`, so `<al-card>` generates no box and a
   * `height: 100%` written on the element is dropped entirely. `apps/southleft`
   * hit exactly this and worked around it with
   * `style="height:100%; box-sizing:border-box"` at 25 call sites across 13
   * files — that inline style is what this replaces.
   */
  @property({ type: Boolean, reflect: true })
  accessor fill: boolean;

  render() {
    // `default` (and an omitted value) adds no modifier on either axis: the base
    // `.al-c-card` rules ARE the default treatment, so both spellings render
    // identically by construction.
    const componentClassNames = this.componentClassNames('al-c-card', {
      'al-c-card--inline': this.layout === 'inline',
      'al-c-card--bare': this.variant === 'bare'
    });

    return html`
      <div class="${componentClassNames}">
        ${this.slotNotEmpty('image') &&
        html`
          <div class="al-c-card__image">
            <slot name="image"></slot>
          </div>
        `}
        ${ (this.slotNotEmpty('header') || this.slotNotEmpty('action-right')) &&
        html`
          <div class="al-c-card__header">
            <${this.layoutEl} direction="row" align="center" gap="sm" grow>
              <${this.layoutEl} grow><slot name="header"></slot></${this.layoutEl}>
              <slot name="action-right"></slot>
            </${this.layoutEl}>
          </div>
        `}
        <div class="al-c-card__body">
          <slot></slot>
        </div>
        ${this.slotNotEmpty('actions-start') || this.slotNotEmpty('actions-end') ? html`
          <div class="al-c-card__actions">
            ${this.slotNotEmpty('actions-start') && html`
              <div class="al-c-card__actions-start">
                <slot name="actions-start"></slot>
              </div>
            `}
            ${this.slotNotEmpty('actions-end') && html`
              <div class="al-c-card__actions-end">
                <slot name="actions-end"></slot>
              </div>
            `}
          </div>
        `: html``}
        ${this.slotNotEmpty('footer') &&
        html`
          <div class="al-c-card__footer">
            <slot name="footer"></slot>
          </div>
        `}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCard.el) === undefined) {
  customElements.define(ALCard.el, ALCard);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-card': ALCard;
  }
}
