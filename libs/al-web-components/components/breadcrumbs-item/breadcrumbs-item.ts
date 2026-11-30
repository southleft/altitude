import { html, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ALElement } from '../ALElement';
import styles from './breadcrumbs-item.scss';

/**
 * One step of an `<al-breadcrumbs>` trail: a link to an ancestor page, or the current page as plain
 * text. Use it only inside `<al-breadcrumbs>`, which marks the last item as current and adds the
 * separators.
 *
 * Give every ancestor an `href` so it renders a real link. The current item (`isCurrent`, set by the
 * parent on the last item) renders plain text with `aria-current="page"` when it has no `href`, or a
 * link removed from the tab order when it has one. A non-current item without `href` renders a
 * `<button>` that does nothing by itself: handle its `click` (for client-side routing) or give it an
 * `href`.
 *
 * @summary One step of an al-breadcrumbs trail: a link, or the current page.
 *
 * @slot - The item's label: the page title, optionally preceded by an `<al-icon>`.
 */
export class ALBreadcrumbsItem extends ALElement {
  static el = 'al-breadcrumbs-item';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * URL of the page this item links to; without it the item renders text or a button.
   */
  @property()
  accessor href: string;

  /**
   * Where the link opens (`_blank` for a new tab); used only with `href`.
   */
  @property()
  accessor target: '_blank' | '_self' | '_parent' | '_top';

  /**
   * Marks the item as the current page: `aria-current="page"`, out of the tab order, no hover.
   *
   * `<al-breadcrumbs>` sets it on its last item and clears it on the others, so you only set it on
   * an item used outside a breadcrumbs trail.
   */
  @property({ type: Boolean })
  accessor isCurrent: boolean;

  /**
   * Truncated attribute
   * - Dynamically set by the ALBreadcrumbs on the overflow ("…") item it renders
   * - **true** The slotted content does not display in an <a></a> or <button></button>
   * - **false** The slotted content does displays in an <a></a> or <button></button>
   * @internal
   */
  @property({ type: Boolean })
  accessor isTruncated: boolean;

  /**
   * Shows the "/" separator after the item.
   *
   * `<al-breadcrumbs>` sets it on every item except the last, so you only set it on an item used
   * outside a breadcrumbs trail.
   */
  @property({ type: Boolean })
  accessor hasSeparator: boolean;

  /**
   * A11y — the role rendered on the internal `<li>`.
   *
   * `listitem` is only legal inside a `list`, and the owning `<ol role="list">`
   * lives in the *parent* component's shadow root. Rendered standalone the
   * hardcoded role has no required parent (axe `aria-required-parent`), while
   * dropping the role leaves a bare `<li>` outside a list (axe `listitem`).
   * `none` is the honest answer for an orphan; `hasAncestorRole` walks the
   * flattened tree, so the slot/shadow hop to the real `<ol>` is followed.
   */
  @state()
  private accessor _listRole: 'listitem' | 'none' = 'none';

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

  render() {
    const componentClassNames = this.componentClassNames('al-c-breadcrumbs-item', {
      'al-is-current': this.isCurrent,
      'al-is-truncated': this.isTruncated
    });

    return html`
      <li class="${componentClassNames}" role=${this._listRole}>
        ${this.isTruncated
          ? html` <slot></slot> `
          : html`
              ${this.href
                ? html`
                    <a
                      class="al-c-breadcrumbs-item__label"
                      href=${ifDefined(this.href)}
                      target=${ifDefined(this.target)}
                      aria-current=${ifDefined(this.isCurrent ? 'page' : null)}
                      tabindex=${this.isCurrent ? -1 : 0}
                    >
                      <slot></slot>
                    </a>
                  `
                : this.isCurrent
                  ? html`
                      <span class="al-c-breadcrumbs-item__label" aria-current="page">
                        <slot></slot>
                      </span>
                    `
                  : html`
                      <button type="button" class="al-c-breadcrumbs-item__label">
                        <slot></slot>
                      </button>
                    `}
            `}
        ${this.hasSeparator === true ? html` <div class="al-c-breadcrumbs__separator" aria-hidden="true">${'/'}</div> ` : html``}
      </li>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALBreadcrumbsItem.el) === undefined) {
  customElements.define(ALBreadcrumbsItem.el, ALBreadcrumbsItem);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-breadcrumbs-item': ALBreadcrumbsItem;
  }
}
