import { PropertyValues, TemplateResult, html, nothing, unsafeCSS } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ALElement } from '../ALElement';
import styles from './side-nav-item.scss';

/**
 * One destination in an `<al-side-nav>`: a link when it has `href`, otherwise a button, with a
 * leading icon (`before` slot), a label (default slot) and optional trailing content such as a
 * count (`after` slot).
 *
 * Use it only as a direct child of `<al-side-nav>`: in the default slot for the primary
 * destinations, or with `slot="footer"` for secondary ones pinned to the bottom (Settings, Help).
 * Mark the page the user is on with `isCurrent`. Give it a `value` when a client-side router
 * handles `onSideNavItemSelect`.
 *
 * In the icon rail (`<al-side-nav isCollapsed>`, at the lg breakpoint and up) the item shows only
 * its icon. The label stays its accessible name (visually hidden, not removed), and a label chip
 * appears beside the item on pointer hover and on keyboard focus; Escape dismisses it. Give every
 * item a `before` icon: in the rail an item without one is an empty square.
 *
 * Do not use it outside `<al-side-nav>`: for a list of links in page content use `al-list-item`
 * in `al-list`, for an action menu `al-menu-item` in `al-menu`, and for in-page views `al-tab`.
 *
 * Accessibility: it renders an `<li>` holding a native `<a href>` or `<button type="button">`,
 * and the current item's control carries `aria-current="page"`. The slotted text is the
 * accessible name, so there is no `label` property. Every item is its own tab stop, the native
 * model for links in a navigation landmark (no roving tabindex). The rail's label chip is
 * `aria-hidden`: it repeats the name visually and is rendered in the top layer (the Popover API)
 * so a scrolling rail cannot clip it.
 *
 * @summary A destination in al-side-nav: a link or button with an icon, a label and current-page state.
 *
 * @slot - The item's label, which is also its accessible name. Keep it to one or two words.
 * @slot before - The leading icon, an `<al-icon>` (decorative, so leave its `iconTitle` unset). The rail shows only this.
 * @slot after - Optional trailing content, such as an `<al-badge>` with a count. In the rail it is visually hidden but still part of the item's name.
 *
 * @fires {CustomEvent<{ value: string; href: string; item: HTMLElement; originalEvent: MouseEvent }>} onSideNavItemSelect - Fired when the item is activated (a click, or Enter or Space on a button item). A link item still navigates; call `e.detail.originalEvent.preventDefault()` to route client-side instead. Bubbles and is composed, so bind it once on the `<al-side-nav>`. `e.detail.value` is the item's `value`, `e.detail.href` its `href`, `e.detail.item` the element. An open off-canvas panel closes after it.
 */
export class ALSideNavItem extends ALElement {
  static el = 'al-side-nav-item';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The URL the item links to. With `href` the item renders a link (`<a>`); without it, a
   * `<button>`, for a destination a client-side router handles through `onSideNavItemSelect`.
   */
  @property()
  accessor href: string;

  /**
   * Where a link item opens its URL, as the native `target` (`_blank` opens a new tab; say so in
   * the label). Only applies with `href`.
   */
  @property()
  accessor target: '_blank' | '_self' | '_parent' | '_top';

  /**
   * The identifier reported as `e.detail.value` of `onSideNavItemSelect`, such as `inventory`, so
   * a handler can tell items apart without matching on the label.
   */
  @property()
  accessor value: string;

  /**
   * Marks the item as the page the user is on: the current-item fill, and `aria-current="page"`
   * on its link or button. Set it on exactly one item. It does not move by itself when another
   * item is clicked: the page (or the router, on `onSideNavItemSelect`) sets it.
   */
  @property({ type: Boolean })
  accessor isCurrent: boolean;

  /**
   * Whether the item is drawn icon-only, in the collapsed rail. Set by `<al-side-nav>` from its
   * `isCollapsed` and the viewport; never set it yourself.
   * @internal
   */
  @property({ type: Boolean, attribute: false })
  accessor isIconOnly: boolean = false;

  /**
   * The role rendered on the internal `<li>`: `listitem` inside `<al-side-nav>`'s
   * `<ul role="list">`, `none` for an orphan (a bare `<li>` outside a list is not semantic, and
   * `listitem` without a list parent fails axe `aria-required-parent`).
   * @internal
   */
  @state()
  accessor _listRole: 'listitem' | 'none' = 'none';

  /**
   * Whether the rail's label chip is showing.
   * @internal
   */
  @state()
  accessor _isTooltipOpen: boolean = false;

  /**
   * The rendered link or button.
   * @internal
   */
  @query('.al-c-side-nav-item__control')
  accessor _control: HTMLElement;

  /**
   * The rail's label chip (a manual popover).
   * @internal
   */
  @query('.al-c-side-nav-item__tooltip')
  accessor _tooltip: HTMLElement;

  /**
   * The element that takes focus for this item: its link or button. `<al-side-nav>` sends focus
   * here (to the current item) when its off-canvas panel opens.
   * @internal
   */
  get focusTarget(): HTMLElement | null {
    return this._control ?? null;
  }

  constructor() {
    super();
    this.hideTooltip = this.hideTooltip.bind(this);
    this.handleDocumentKeydown = this.handleDocumentKeydown.bind(this);
    this.handleDocumentPointer = this.handleDocumentPointer.bind(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.hideTooltip();
  }

  /**
   * The list role is computed before each render (setting state here costs no second update).
   */
  willUpdate() {
    this.syncListRole();
  }

  firstUpdated() {
    // The owning <al-side-nav> may not have rendered its <ul role="list"> yet.
    requestAnimationFrame(() => this.syncListRole());
  }

  updated(changedProperties: PropertyValues<this>) {
    if (changedProperties.has('isIconOnly') && !this.isIconOnly) {
      this.hideTooltip();
    }
  }

  /**
   * A11y — recompute the internal `<li>`'s role from the flattened tree, the only path that
   * crosses the slot into `<al-side-nav>`'s shadow `<ul>`.
   */
  private syncListRole() {
    this._listRole = this.hasAncestorRole(['list', 'group'], ['ul', 'ol', 'menu']) ? 'listitem' : 'none';
  }

  /**
   * The label text that the rail's label chip repeats: the item's own text, without what it
   * puts in the `before` and `after` slots.
   * @internal
   */
  get labelText(): string {
    return Array.from(this.childNodes)
      .filter((node) =>
        node.nodeType === Node.TEXT_NODE || (node.nodeType === Node.ELEMENT_NODE && !(node as Element).hasAttribute('slot'))
      )
      .map((node) => node.textContent ?? '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Slot content changed: re-render, so the label chip and the conditional `before` / `after`
   * wrappers follow content that is added or removed later.
   * @internal
   */
  handleSlotChange() {
    this.requestUpdate();
  }

  /**
   * Dispatch `onSideNavItemSelect` for a click (which a native link or button also produces for
   * Enter, and a button for Space).
   * @internal
   */
  handleClick(e: MouseEvent) {
    this.hideTooltip();
    this.dispatch({
      eventName: 'onSideNavItemSelect',
      e,
      detailObj: {
        value: this.value,
        href: this.href,
        item: this
      }
    });
  }

  /**
   * Rail only: show the label chip on hover.
   * @internal
   */
  handleMouseEnter() {
    this.showTooltip();
  }

  /**
   * Rail only: hide the label chip when the pointer leaves for anywhere but the chip itself
   * (WCAG 1.4.13: the chip must stay while the pointer moves onto it).
   * @internal
   */
  handleMouseLeave(e: MouseEvent) {
    const next = e.relatedTarget as Node | null;
    if (next && this._tooltip?.contains(next)) return;
    if (this._control?.matches(':focus-visible')) return;
    this.hideTooltip();
  }

  /**
   * Rail only: show the label chip for keyboard focus (not for the focus a mouse click leaves).
   * @internal
   */
  handleFocus() {
    if (this._control?.matches(':focus-visible')) {
      this.showTooltip();
    }
  }

  /**
   * @internal
   */
  handleBlur() {
    if (!this._control?.matches(':hover')) {
      this.hideTooltip();
    }
  }

  /**
   * Position and open the label chip beside the item. It is a manual popover, so it renders in
   * the top layer (above everything, unclipped by the rail's scroll box) without taking focus or
   * closing other popovers. Without Popover API support it falls back to `position: fixed`.
   */
  private showTooltip() {
    if (!this.isIconOnly || !this.labelText) return;
    const control = this._control;
    const tooltip = this._tooltip;
    if (!control || !tooltip) return;

    const rect = control.getBoundingClientRect();
    const isRtl = getComputedStyle(control).direction === 'rtl';
    tooltip.style.top = `${rect.top + rect.height / 2}px`;
    if (isRtl) {
      tooltip.style.left = 'auto';
      tooltip.style.right = `${document.documentElement.clientWidth - rect.left}px`;
    } else {
      tooltip.style.right = 'auto';
      tooltip.style.left = `${rect.right}px`;
    }

    if (!this._isTooltipOpen) {
      this._isTooltipOpen = true;
      document.addEventListener('keydown', this.handleDocumentKeydown);
      document.addEventListener('mouseover', this.handleDocumentPointer);
      window.addEventListener('scroll', this.hideTooltip, { capture: true, passive: true });
      window.addEventListener('resize', this.hideTooltip, { passive: true });
    }
    const popover = tooltip as HTMLElement & { showPopover?: () => void };
    if (typeof popover.showPopover === 'function' && !tooltip.matches(':popover-open')) {
      try {
        popover.showPopover();
      } catch {
        /* not connected, or already open: the fixed-position fallback still shows it */
      }
    }
  }

  /**
   * Close the label chip and drop the listeners that only matter while it is open.
   * @internal
   */
  hideTooltip() {
    if (!this._isTooltipOpen) return;
    this._isTooltipOpen = false;
    document.removeEventListener('keydown', this.handleDocumentKeydown);
    document.removeEventListener('mouseover', this.handleDocumentPointer);
    window.removeEventListener('scroll', this.hideTooltip, { capture: true });
    window.removeEventListener('resize', this.hideTooltip);
    const tooltip = this._tooltip as (HTMLElement & { hidePopover?: () => void }) | undefined;
    if (tooltip && typeof tooltip.hidePopover === 'function' && tooltip.matches(':popover-open')) {
      try {
        tooltip.hidePopover();
      } catch {
        /* already closed */
      }
    }
  }

  /** Escape dismisses the chip without moving the pointer or focus (WCAG 1.4.13). */
  private handleDocumentKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      this.hideTooltip();
    }
  }

  /** The pointer moved somewhere that is neither this item nor its chip: close the chip. */
  private handleDocumentPointer(e: MouseEvent) {
    const path = e.composedPath();
    if (path.includes(this._control) || path.includes(this._tooltip)) return;
    if (this._control?.matches(':focus-visible')) return;
    this.hideTooltip();
  }

  private renderBody() {
    return html`
      ${this.slotNotEmpty('before')
        ? html`<span class="al-c-side-nav-item__icon"><slot name="before" @slotchange=${this.handleSlotChange}></slot></span>`
        : html`<slot name="before" @slotchange=${this.handleSlotChange} hidden></slot>`}
      <span class="al-c-side-nav-item__label"><slot @slotchange=${this.handleSlotChange}></slot></span>
      ${this.slotNotEmpty('after')
        ? html`<span class="al-c-side-nav-item__after"><slot name="after" @slotchange=${this.handleSlotChange}></slot></span>`
        : html`<slot name="after" @slotchange=${this.handleSlotChange} hidden></slot>`}
    `;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-side-nav-item', {
      'al-is-current': this.isCurrent === true,
      'al-is-icon-only': this.isIconOnly === true
    });
    const current = this.isCurrent === true ? 'page' : undefined;

    const control = this.href
      ? html`<a
          class="al-c-side-nav-item__control"
          href=${this.href}
          target=${ifDefined(this.target)}
          rel=${ifDefined(this.target === '_blank' ? 'noopener' : undefined)}
          aria-current=${ifDefined(current)}
          @click=${this.handleClick}
          @mouseenter=${this.handleMouseEnter}
          @focus=${this.handleFocus}
          @mouseleave=${this.handleMouseLeave}
          @blur=${this.handleBlur}
        >${this.renderBody()}</a>`
      : html`<button
          type="button"
          class="al-c-side-nav-item__control"
          aria-current=${ifDefined(current)}
          @click=${this.handleClick}
          @mouseenter=${this.handleMouseEnter}
          @focus=${this.handleFocus}
          @mouseleave=${this.handleMouseLeave}
          @blur=${this.handleBlur}
        >${this.renderBody()}</button>`;

    return html`
      <li class="${componentClassNames}" role=${this._listRole}>
        ${control}
        ${this.isIconOnly
          ? html`<span
              class="al-c-side-nav-item__tooltip ${this._isTooltipOpen ? 'al-is-visible' : ''}"
              popover="manual"
              aria-hidden="true"
            ><span class="al-c-side-nav-item__tooltip-chip">${this.labelText}</span></span>`
          : nothing}
      </li>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALSideNavItem.el) === undefined) {
  customElements.define(ALSideNavItem.el, ALSideNavItem);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-side-nav-item': ALSideNavItem;
  }
}
