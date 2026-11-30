import { html, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './dropdown-panel.scss';

/**
 * The raised surface Altitude's own popups draw their options on: a neutral panel with a shadow
 * and rounded corners, an optional header row and footer row, and an optional scroll limit
 * (`hasScroll`). al-select, al-combobox, al-search and al-list-item render their listboxes and
 * flyouts in it.
 *
 * It is a presentational building block only. It has no trigger, no open or closed state, no
 * positioning and no focus or keyboard handling, so placed on a page it renders a static panel in
 * normal flow. Use it when you are building a custom popup and need the same surface as the
 * library's own. Floating it is the popup's job: al-select, al-combobox and al-search show it in
 * the top layer (the Popover API), so no ancestor clips it. A custom popup must do the same (give
 * the panel, or a wrapper around it, `popover="manual"` and call `showPopover()`), or an
 * `overflow: hidden` ancestor such as `al-card` cuts it off.
 *
 * Do not use it as a dropdown menu or popover: for a button that opens a list of actions use
 * `al-popover` with an `al-menu` inside, for picking a value use `al-select` or `al-combobox`,
 * and for a cmd/ctrl+K action search use `al-command-palette`.
 *
 * @summary Static popup surface (shadow, radius, header and footer rows) with no trigger or positioning.
 *
 * @slot - The panel body, typically an `al-list` of options.
 * @slot header - A row above the body, such as a search field. It gets a bordered top section.
 * @slot footer - A row below the body, such as an "Apply" action.
 *
 * @cssproperty --al-panel-box-shadow - The panel's shadow. Defaults to `--al-theme-box-shadow-lg`.
 * @cssproperty --al-dropdown-panel-border-color - Border colour of the header row. Defaults to `--al-theme-color-border-neutral-default`.
 * @cssproperty --al-dropdown-panel-border-block-start-left-radius - Radius of the block-start/inline-start corner (top-left in a left-to-right page). Defaults to the surface radius, `--al-theme-border-radius-role-surface`.
 * @cssproperty --al-dropdown-panel-border-block-start-right-radius - Radius of the block-start/inline-end corner (top-right in a left-to-right page). Defaults to the surface radius.
 * @cssproperty --al-dropdown-panel-border-block-end-right-radius - Radius of the block-end/inline-end corner (bottom-right in a left-to-right page). Defaults to the surface radius.
 * @cssproperty --al-dropdown-panel-border-block-end-left-radius - Radius of the block-end/inline-start corner (bottom-left in a left-to-right page). Defaults to the surface radius.
 */
export class ALDropdownPanel extends ALElement {
  static el = 'al-dropdown-panel';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Caps the body at 160px tall and scrolls whatever overflows. Set it for option lists that can
   * grow past a handful of rows.
   */
  @property({ type: Boolean })
  accessor hasScroll: boolean;

  /**
   * Forces the "has a header row" treatment (square top corners on the body). You do not need to
   * set it: the panel applies the treatment whenever content is slotted into `header`.
   *
   * @deprecated The header row is detected from the `header` slot. The flag still forces the
   * treatment on, for markup that relied on it.
   */
  @property({ type: Boolean })
  accessor hasHeader: boolean = false;

  /**
   * Forces the "has a footer row" treatment (square bottom corners on the body). You do not need
   * to set it: the panel applies the treatment whenever content is slotted into `footer`.
   *
   * @deprecated The footer row is detected from the `footer` slot. The flag still forces the
   * treatment on, for markup that relied on it.
   */
  @property({ type: Boolean })
  accessor hasFooter: boolean = false;

  render() {
    /*
     * The header/footer rows were already rendered from slot detection, but their body styling
     * waited for `hasHeader`/`hasFooter`, so a slotted header without the flag rendered with the
     * wrong body corners. Both now follow the slot; the flags only force the treatment on.
     */
    const hasHeaderRow = this.slotNotEmpty('header') === true;
    const hasFooterRow = this.slotNotEmpty('footer') === true;
    const componentClassNames = this.componentClassNames('al-c-dropdown-panel', {
      'al-has-header': this.hasHeader === true || hasHeaderRow,
      'al-has-footer': this.hasFooter === true || hasFooterRow,
      'al-has-scroll': this.hasScroll === true
    });

    return html`
      <div class="${componentClassNames}">
        ${hasHeaderRow
          ? html`
              <div class="al-c-dropdown-panel__header">
                <slot name="header"></slot>
              </div>
            `
          : nothing}
        <div class="al-c-dropdown-panel__body">
          <slot></slot>
        </div>
        ${hasFooterRow
          ? html`
              <div class="al-c-dropdown-panel__footer">
                <slot name="footer"></slot>
              </div>
            `
          : nothing}
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDropdownPanel.el) === undefined) {
  customElements.define(ALDropdownPanel.el, ALDropdownPanel);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-dropdown-panel': ALDropdownPanel;
  }
}
