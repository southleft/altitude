import { html, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ALElement } from '../ALElement';
import styles from './pagination-item.scss';

/**
 * One control of an `<al-pagination>`: a page number, the previous or next
 * arrow, or (with `isExpandable`) the slot that holds an ellipsis menu.
 *
 * It is rendered by `al-pagination` and is not meant for direct composition:
 * use `<al-pagination totalRecords="…">`, which builds these items, keeps the
 * current page, and fires `onPaginationChange`. Compose it yourself only to
 * build a custom pager, inside an `<ol>` or `<ul>`.
 *
 * Behaviour: with `href` the item is a link; without it, it is a button-like
 * control (`role="button"`) that activates on click, Enter and Space by firing
 * a `click` on the item. A disabled item is out of the tab order, its link does
 * not navigate and the keyboard does not activate it.
 *
 * Accessibility: `isSelected` renders `aria-current="page"`; `ariaLabel` names
 * the control when its content is only an icon.
 *
 * @summary A single page, previous or next control of al-pagination.
 *
 * @slot - The item's content: the page number, an arrow icon, or (with `isExpandable`) the ellipsis popover.
 */
export class ALPaginationItem extends ALElement {
  static el = 'al-pagination-item';

  static get styles() {
    return unsafeCSS(styles.toString());
  }
  /**
   * The URL of the page this item links to. Without it, the item is a button-like control and the
   * owning pagination handles the click.
   */
  @property()
  accessor href: string;

  /**
   * Whether the item is disabled (such as "previous" on the first page): dimmed, out of the tab
   * order, not followed or activated by the keyboard, and marked `aria-disabled`.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Whether this item is the current page: highlighted, and marked `aria-current="page"`.
   */
  @property({ type: Boolean })
  accessor isSelected: boolean;

  /**
   * Whether the item holds an ellipsis menu of the hidden pages rather than a single page link:
   * the default slot is rendered as-is, without the item's own link or button.
   */
  @property({ type: Boolean })
  accessor isExpandable: boolean;

  /**
   * The accessible name of the item's link or button, such as "Previous" for an icon-only arrow.
   * Omit it when the content is visible text (a page number).
   */
  @property({ type: String })
  accessor ariaLabel: string;

  /**
   * A11y — the role rendered on the internal `<li>`.
   *
   * `listitem` is only legal inside a `list`, and the owning `<ul role="list">`
   * lives in the *parent* component's shadow root. Rendered standalone the
   * hardcoded role has no required parent (axe `aria-required-parent`), while
   * dropping the role leaves a bare `<li>` outside a list (axe `listitem`).
   * `none` is the honest answer for an orphan; `hasAncestorRole` walks the
   * flattened tree, so the slot/shadow hop to the real `<ul>` is followed.
   * @internal
   */
  @state()
  accessor _listRole: 'listitem' | 'none' = 'none';

  /**
   * A11y — recompute the internal `<li>`'s role from the flattened tree.
   * Also runs once on the next frame, because the owning list component may
   * not have rendered its `<ul>` yet when this item first updates.
   */
  private syncListRole() {
    this._listRole = this.hasAncestorRole(['list', 'group'], ['ul', 'ol', 'menu']) ? 'listitem' : 'none';
  }

  async firstUpdated() {
    await this.updateComplete;
    requestAnimationFrame(() => this.syncListRole());
  }

  updated() {
    this.syncListRole();
  }

  /**
   * A11y — keyboard activation for the button-like control.
   *
   * Without `href` the control is an `<a role="button" tabindex="0">`, which the browser does not
   * activate from the keyboard, and al-pagination only listened for `click` on previous/next (and
   * for Enter alone on the numbers), so previous and next could not be used without a mouse.
   * Enter and Space now fire a real `click`, which reaches the owning pagination's handler. Keys
   * from slotted content (the ellipsis menu) are left alone, and a link (`href`) keeps the
   * browser's own Enter behaviour.
   */
  private handleKeydown(e: KeyboardEvent) {
    const control = e.currentTarget as HTMLElement;
    if (this.href || this.isDisabled || e.composedPath()[0] !== control) {
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      control.click();
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-pagination-item', {
      'al-is-disabled': this.isDisabled === true,
      'al-is-selected': this.isSelected === true
    });
    const isLink = !!this.href;

    /*
     * A disabled link drops its `href` (so it cannot be followed) and keeps `role="link"`; the
     * button-like control keeps `role="button"`. `aria-disabled` is only rendered when true — it
     * used to be `"false"` on every enabled item.
     */
    return html`
      <li role=${this._listRole} class="${componentClassNames}">
        ${this.isExpandable ?
          html`<slot></slot>` :
          html`
            <a
              href=${ifDefined(isLink && !this.isDisabled ? this.href : undefined)}
              class="al-c-pagination__link"
              role=${ifDefined(isLink ? (this.isDisabled ? 'link' : undefined) : 'button')}
              aria-label=${ifDefined(this.ariaLabel)}
              aria-current=${ifDefined(this.isSelected ? 'page' : undefined)}
              aria-disabled=${ifDefined(this.isDisabled ? 'true' : undefined)}
              tabindex=${this.isDisabled === true ? '-1' : '0'}
              @keydown=${this.handleKeydown}
            >
              <slot></slot>
            </a>
          `
        }
      </li>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALPaginationItem.el) === undefined) {
  customElements.define(ALPaginationItem.el, ALPaginationItem);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-pagination-item': ALPaginationItem;
  }
}
