/* eslint-disable lit-a11y/click-events-have-key-events --
 * Two `@click` wrappers, both keyboard-reachable by a route the rule cannot see.
 *
 *   variant="static" — documented as "isn't interactive. Use for typeahead
 *   dropdowns". Selection is driven by the owning combobox's arrow keys, the
 *   same aria-activedescendant pattern al-command-palette uses; the item is
 *   never focused itself.
 *
 *   the `_slotHasOwnControl` branch — the wrapper is a plain <div> precisely
 *   BECAUSE the consumer slotted their own focusable control (a link, a
 *   checkbox). That control owns the interaction and its own keyboard handling,
 *   and its activation click bubbles to this wrapper. Making the wrapper
 *   interactive is what the branch exists to avoid: it produced axe
 *   `nested-interactive` and announced only the outer control.
 */
import { TemplateResult, unsafeCSS } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import getFocusableElements from '../../directives/getFocusableElements';
import { ALDropdownPanel } from '../dropdown-panel/dropdown-panel';
import { ALIconChevronDown } from '../icon/icons/chevron-down';
import { ALIconChevronRight } from '../icon/icons/chevron-right';
import styles from './list-item.scss';

/**
 * One row of an `<al-list>`: a link (`href`), a button (the default), or a
 * non-interactive row (`variant="static"`), with optional leading and trailing
 * content and an optional nested list.
 *
 * Use it inside `<al-list>` for navigation rows, the options of a dropdown
 * surface (al-select, al-search and al-combobox build their options from it),
 * or an expandable tree: put a nested `<al-list slot="items">` in it and the
 * row toggles the nested list on click (`isActive` is the open state), or opens
 * it as a flyout submenu with `behavior="flyout"`.
 *
 * Do not use it outside `<al-list>` (a standalone item has no list semantics),
 * for an action menu opened from a trigger (use `al-menu-item` in `al-menu`),
 * or for a table row (use `al-table`).
 *
 * Behaviour: without `href`, activating the row dispatches `select` with its
 * `value`; disabled rows dispatch nothing. When the default slot already holds
 * a focusable control (a link or checkbox), the row renders a plain wrapper so
 * that control owns the interaction. Arrow keys move focus between sibling rows.
 * A flyout re-picks its side on hover so it stays on screen.
 *
 * @summary A list row: link, button or static row, with optional nested items or a flyout.
 *
 * @slot before - Optional leading content, such as an icon.
 * @slot after - Optional trailing content, such as a count or a badge.
 * @slot items - A nested `<al-list>` shown when the row is expanded (or as a flyout with `behavior="flyout"`).
 * @slot - The row's label.
 *
 * @fires {CustomEvent<string | { label: string; value: any; [key: string]: unknown }>} select - Fired when a row without `href` is activated (a click, or Enter or Space on its button), including a row that only toggles its nested items. `e.detail` is the row's `value`, not an object wrapping it. Bubbles and is composed. Not fired for disabled rows or link rows. Note the name matches the native `select` event; the React wrapper exposes it as `onListItemSelect`.
 *
 * @cssproperty --al-list-item-link-hover-background - Background of the row on hover, focus, `aria-selected="true"` and active; also overrides the current (`isCurrent`) fill. Defaults to the neutral-strong background (the danger-weak tint for an `isError` row, primary for a current row).
 * @cssproperty --al-list-item-link-width - Width of the row's interactive area. Defaults to `calc(100% - var(--al-semantic-space-2xs))`.
 * @cssproperty --al-list-item-link-margin-inline-start - Inline-start margin of the row's interactive area. Defaults to `var(--al-semantic-space-3xs)`.
 * @cssproperty --al-list-item-link-margin-inline-end - Inline-end margin of the row's interactive area. Defaults to `var(--al-semantic-space-3xs)`.
 * @cssproperty --al-list-item-link-marign-inline-start - Deprecated misspelling, still honoured as the fallback for both margins. Use the `margin` names above.
 * @cssproperty --al-list-item-link-padding-block-start - Top padding of the row. Defaults to `var(--al-semantic-space-xs)`.
 * @cssproperty --al-list-item-link-padding-block-end - Bottom padding of the row. Defaults to `var(--al-semantic-space-xs)`.
 * @cssproperty --al-list-item-link-padding-inline-start - Leading padding of the row. Inside an `<al-list>` this is written inline on every item by the list's nesting indentation, so set it on the item element (inline style) or not at all.
 * @cssproperty --al-list-item-link-padding-inline-end - Trailing padding of the row. Defaults to `var(--al-semantic-space-xs)`.
 */
export class ALListItem extends ALElement {
  static el = 'al-list-item';

  private elementMap = register({
    elements: [
      [ALDropdownPanel.el, ALDropdownPanel],
      [ALIconChevronDown.el, ALIconChevronDown],
      [ALIconChevronRight.el, ALIconChevronRight],
      [ALListItem.el, ALListItem]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private dropdownPanelEl = unsafeStatic(this.elementMap.get(ALDropdownPanel.el));
  private iconChevronDownEl = unsafeStatic(this.elementMap.get(ALIconChevronDown.el));
  private iconChevronRightEl = unsafeStatic(this.elementMap.get(ALIconChevronRight.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Set to `static` for a row that is not interactive itself (no button, not focusable) and only
   * reports clicks; used where an owning listbox drives selection with the arrow keys
   * (`aria-activedescendant`), as in a typeahead. Omit it for an interactive row.
   */
  @property()
  accessor variant: 'static';

  /**
   * Whether the row shows the error treatment: danger-coloured text, on a danger-tinted fill
   * when hovered, focused or active (a current row keeps its current treatment).
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Whether the row is disabled: dimmed, removed from the tab order, its link does not navigate,
   * and it dispatches no `select` event.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Set to `flyout` to open the nested `items` as a flyout submenu beside the row on hover or
   * click, instead of expanding them inline below it. Omit it for inline expansion.
   */
  @property()
  accessor behavior: 'flyout';

  /**
   * Which side of the row a flyout opens on (`behavior="flyout"` only): omit it for the right,
   * or set `left`, `bottom` or `top`. The row re-picks this on hover to keep the flyout on
   * screen, so a value you set is only the starting side.
   */
  @property()
  accessor flyoutPosition: 'left' | 'bottom' | 'top';

  /**
   * The URL the row links to. With `href` the row renders a link (`<a>`) and dispatches no
   * `select` event; without it the row renders a button.
   */
  @property()
  accessor href: string;

  /**
   * The value reported as `e.detail` of the `select` event when the row is activated. al-select
   * and al-search read it to know which option was picked. A string, or an object with at least
   * `label` and `value` (set it as a property for an object).
   */
  @property()
  accessor value: string | { label: string; value: any; [key: string]: unknown };

  /**
   * Whether the row is active. On a row with nested `items` this is the expanded state (or the
   * open flyout), toggled by activating the row and exposed as `aria-expanded`; set it to start
   * expanded. al-select also sets it on the option that matches its value, which gives that
   * option the active (neutral-strong) fill.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Whether this row is the current one, such as the current page in a navigation list. Fills the
   * row with the primary background and the matching on-primary text colour; when the row renders
   * a link (`href`) the link also gets `aria-current="page"`.
   */
  @property({ type: Boolean })
  accessor isCurrent: boolean;

  /**
   * A callback invoked with the click event when a row without `href` is activated, just before
   * `select` is dispatched. Set it as a JavaScript property; it has no attribute (an `onclick`
   * attribute is the native inline handler, not this callback).
   * @deprecated Listen for the `select` event (`onListItemSelect` in React) or a native `click` instead.
   */
  @property({ attribute: false })
  accessor onClick: (event?: Event) => void;

  /**
   * Where a link row (`href`) opens its URL, as the native `target`: `_blank` opens a new tab,
   * `_self` (the browser default) the same context, `_parent` the parent context and `_top` the
   * top-level context.
   */
  @property()
  accessor target: '_blank' | '_self' | '_parent' | '_top';

  /**
   * A11y — the role rendered on the internal `<li>`.
   *
   * `listitem` is only legal inside a `list`. `<al-list>` renders its
   * `<ul role="list">` in *its* shadow root, so the relationship only exists
   * once this item has been assigned to that slot. Rendered standalone (as the
   * "Atoms/Text/List Item" stories do) a hardcoded `role="listitem"` has no
   * required parent and axe reports `aria-required-parent`; dropping the role
   * entirely instead trips the `listitem` rule, because a bare `<li>` outside a
   * list is not semantic either. `none` is the honest answer for an orphan.
   * @internal
   */
  @state()
  accessor _listRole: 'listitem' | 'none' = 'none';

  /**
   * A11y — true when the consumer slotted a control of their own
   * (`<al-list-item><al-link href="#">…</al-link></al-list-item>`, a checkbox,
   * …).
   *
   * The default variant wraps everything in a `<button>`, so slotting a link
   * or a checkbox produced a control inside a control: axe `nested-interactive`
   * ("interactive controls must not be nested"), and screen readers announce
   * only the outer one. When the slotted content is already operable the
   * wrapper becomes a plain `<div>` — the same element `variant="static"`
   * renders — and the slotted control owns the interaction.
   * @internal
   */
  @state()
  accessor _slotHasOwnControl: boolean = false;

  /**
   * The rendered `.al-c-list-item` row element.
   * @internal
   */
  @query('.al-c-list-item')
  accessor _enListItem: HTMLElement;

  /**
   * The flyout's dropdown panel, when `behavior="flyout"` and the row has nested items.
   * @internal
   */
  @query('.al-c-list-item__dropdown-panel')
  accessor _enListItemDropdown: HTMLElement;

  /**
   * A11y — recompute the internal `<li>`'s role from the *flattened* tree.
   * Runs on every update (cheap: a handful of pointer hops) plus once on the
   * next frame, because the owning `<al-list>` may not have rendered its
   * `<ul role="list">` at the time this item first updates.
   */
  private syncListRole() {
    this._listRole = this.hasAncestorRole(['list', 'group'], ['ul', 'ol', 'menu']) ? 'listitem' : 'none';
  }

  /**
   * A11y — does the default slot already contain something focusable?
   */
  private syncSlotHasOwnControl() {
    const defaultSlotted = Array.from(this.children).filter((child) => !child.hasAttribute('slot'));
    this._slotHasOwnControl = defaultSlotted.some((child) => getFocusableElements(child).length > 0);
  }

  async firstUpdated() {
    await this.updateComplete;
    requestAnimationFrame(() => {
      this.syncListRole();
      this.syncSlotHasOwnControl();
    });
  }

  updated() {
    this.syncListRole();
    this.syncSlotHasOwnControl();
  }

  /**
   * Focus on first list item
   * 1. Used for keyboard functionality within the list
   * @internal
   */
  focusOnFirstItem(e: Event) {
    const listItems = this.parentNode.querySelectorAll(this.elementMap.get(ALListItem.el));
    for (let i = 0; i < listItems.length; i++) {
      if (!listItems[i].shadowRoot.querySelector('.al-c-list-item.al-is-disabled')) {
        listItems[i].shadowRoot.querySelector<HTMLButtonElement | HTMLAnchorElement>('.al-c-list-item__link').focus();
        e.preventDefault();
        break;
      }
    }
  }

  /**
   * Focus on last list item
   * 1. Used for keyboard functionality within the list
   * @internal
   */
  focusOnLastItem(e: Event) {
    const listItems = this.parentNode.querySelectorAll(this.elementMap.get(ALListItem.el));
    for (let i = listItems.length - 1; i >= 0; i--) {
      if (!listItems[i].shadowRoot.querySelector('.al-c-list-item.al-is-disabled')) {
        listItems[i].shadowRoot.querySelector<HTMLButtonElement | HTMLAnchorElement>('.al-c-list-item__link').focus();
        e.preventDefault();
        break;
      }
    }
  }

  /**
   * Initialize functions
   */
  constructor() {
    super();
    this.handleOnMouseOver = this.handleOnMouseOver.bind(this);
  }

  /**
   * Connected callback lifecycle
   * 1. Add event listeners
   */
  connectedCallback() {
    super.connectedCallback();
    if (this.behavior === 'flyout') {
      document.addEventListener('mouseover', this.handleOnMouseOver);
    }
  }

  /**
   * Disconnected callback lifecycle
   * 1. Remove window resize event listener
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.behavior === 'flyout') {
      document.removeEventListener('mouseover', this.handleOnMouseOver);
    }
  }

  /**
   * Handle click outside the component
   * 1. Close the show hide panel on click outside
   * 2. If the nav is already closed then we don't care about outside clicks and we
   * can bail early
   * 3. By the time a user clicks on the page the shadowRoot will almost certainly be
   * defined, but TypeScript isn't that trusting and sees this.shadowRoot as possibly
   * undefined. To work around that we'll check that we have a shadowRoot (and a
   * rendered .host) element here to appease the TypeScript compiler. This should never
   * actually be shown or run for a human end user.
   * 4. Check to see if we clicked inside the active navigation item
   * 5. If the navigation is active and we've clicked outside of the nav then it should
   * be closed.
   * @internal
   */
  handleOnMouseOver(e: MouseEvent) {
    if (this.behavior === 'flyout') {
      /* 2 */
      if (!this.isActive) {
        return;
      }

      /* 3 */
      if (!this.shadowRoot?.host) {
        throw Error('Could not determine navigation context during click handler');
      }

      /* 4 */
      const didClickInside = e.composedPath().includes(this.shadowRoot.host);

      if (this.isActive && !didClickInside) {
        this.handleMouseLeave();
      }
    }
  }

  /**
   * Handle keydown
   * 1. If left or up arrow key is struck and radio field item exists before current item, remove checked from all items and
   * add it to the next item
   * 2. If right or down arrow key is struck and radio field item exists after current item, remove checked from all items and
   * add checked to the next item. Focus on this item and set tabindex for when focusing out of radio field and back onto checked item.
   * @internal
   */
  handleKeyDown(e: KeyboardEvent) {
    if (this.previousElementSibling && (e.code === 'ArrowLeft' || e.code === 'ArrowUp')) {
      /* 1 */
      let previous = this.previousElementSibling;

      const previousElement = previous.shadowRoot?.querySelector<HTMLInputElement>('.al-c-list-item__link');
      if (previousElement) {
        previousElement.focus();
        e.preventDefault();
        while (previous) {
          const previousListItem = previous.shadowRoot.querySelector<HTMLLIElement>('.al-c-list-item');
          if (!previousListItem.classList.contains('al-is-disabled')) {
            const newPreviousElement = previous.shadowRoot?.querySelector<HTMLInputElement>('.al-c-list-item__link');
            newPreviousElement.focus();
            e.preventDefault();
            break;
          } else {
            this.focusOnLastItem(e);
          }

          // Get the previous sibling
          previous = previous.previousElementSibling;
        }
      }
    } else if (this.nextElementSibling && (e.code === 'ArrowRight' || e.code === 'ArrowDown')) {
      /* 2 */
      let next = this.nextElementSibling;
      const nextElement = next.shadowRoot?.querySelector<HTMLInputElement>('.al-c-list-item__link');
      if (nextElement) {
        while (next) {
          const nextListItem = next.shadowRoot.querySelector<HTMLLIElement>('.al-c-list-item');
          if (!nextListItem.classList.contains('al-is-disabled')) {
            const newNextElement = next.shadowRoot?.querySelector<HTMLInputElement>('.al-c-list-item__link');
            newNextElement.focus();
            e.preventDefault();
            break;
          } else {
            this.focusOnFirstItem(e);
          }

          // Get next sibling
          next = next.nextElementSibling;
        }
      }
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
      this.focusOnLastItem(e);
    } else if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
      this.focusOnFirstItem(e);
    }
  }

  /**
   * Close an open flyout on Escape.
   * @internal
   */
  handleClose(e: KeyboardEvent) {
    if (e.code === 'Escape') {
      this.isActive = false;
    }
  }

  /**
   * Handle mouse enter
   * 1. If parent is contextual menu and the item doesn't have subitems, close the contextual menu
   * 2. If the parent is a search, close the dropdown if item is selected
   * @internal
   */
  handleMouseEnter() {
    if (this.behavior === 'flyout') {
      this.isActive = true;
    }
    setTimeout(() => {
      this.dynamicActive();
    }, 1);
  }

  /**
   * Handle mouse leave
   * @internal
   */
  handleMouseLeave() {
    if (this.behavior === 'flyout' && this.isActive) {
      setTimeout(() => {
        this.isActive = false;
      }, 300);
    }
  }

  /**
   * Handle click
   * 1. A disabled row does nothing. A `variant="static"` or own-control row renders a plain
   *    wrapper that still receives clicks, so the guard is needed here and not only on `<button disabled>`.
   * 2. Toggle the nested items, when there are any
   * 3. Call the deprecated `onClick` callback with the click event
   * 4. Dispatch `select`
   * @internal
   */
  handleClick(e?: Event) {
    /* 1 */
    if (this.isDisabled) {
      return;
    }

    /* 2 */
    if (this.slotNotEmpty('items')) {
      this.isActive = !this.isActive;
    }

    /* 3 */
    if (typeof this.onClick === 'function') {
      this.onClick(e);
    }
    this.onItemClick(); /* 4 */
  }

  /**
   * Dispatch the bubbling, composed `select` event with `value` as its detail. al-search calls
   * this directly for the Enter key on its highlighted result. Disabled rows dispatch nothing.
   * The event is raw `new CustomEvent('select')` rather than `this.dispatch()` because
   * consumers (al-select, al-search) read `e.detail` as the bare value.
   * @internal
   */
  onItemClick() {
    if (this.isDisabled) {
      return;
    }
    const eventValue = new CustomEvent('select', {
      detail: this.value,
      bubbles: true,
      composed: true
    });
    this.dispatchEvent(eventValue);
  }

  /**
   * Handle all mouseout events
   * @internal
   */
  dynamicInactive() {
    if (this.behavior === 'flyout') {
      if (this._enListItem && this._enListItemDropdown) {
        this.isActive = false;
      }
    }
  }

  /**
   * Handle all dynamic placement on mouseover
   * @internal
   */
  dynamicActive() {
    if (this.behavior === 'flyout') {
      if (this._enListItem && this._enListItemDropdown) {
        const body = document.querySelector('body');
        const bodyPosition = body.getBoundingClientRect();
        const listItemDropdown = this._enListItemDropdown;

        this.isActive = true;

        /**
         * Set dynamic positioning
         * 1. If the width of the dropdown is less than the body position minus the trigger list item's right position,
         * set default state of flyout menu (undefined positions it right)
         * 2. Otherwise, if the dropdown width is greater than or equal to the the body position minus the trigger list item's right position
         * and the dropdown width is less than the trigger list item's left position, position the menu to the right of the item
         * 3. Otherwise, if the  position the dropdown below the item
         */
        if (listItemDropdown.clientWidth < bodyPosition.right - this._enListItem.getBoundingClientRect().right) {
          this.flyoutPosition = undefined; /* 1 */
        } else if (
          listItemDropdown.clientWidth >= bodyPosition.right - this._enListItem.getBoundingClientRect().right &&
          listItemDropdown.clientWidth < this._enListItem.getBoundingClientRect().left
        ) {
          this.flyoutPosition = 'left'; /* 2 */
        } else if (listItemDropdown.clientWidth >= bodyPosition.right - this._enListItem.getBoundingClientRect().right) {
          this.flyoutPosition = 'bottom'; /* 3 */
        }
      }
    }
  }

  /**
   * The interactive item's inner content — shared by the `<button>` and the
   * plain `<div>` wrapper so the two stay identical.
   */
  private renderItemBody() {
    return html`
      <span class="al-c-list-item__body">
        ${this.slotNotEmpty('before') && html` <div class="al-c-list-item__icon"><slot name="before"></slot></div> `}
        <div class="al-c-list-item__text">
          <slot></slot>
        </div>
        ${this.slotNotEmpty('items') &&
        (this.behavior === 'flyout'
          ? html` <${this.iconChevronRightEl} class="al-c-list-item__items-icon" size="lg"></${this.iconChevronRightEl}> `
          : html` <${this.iconChevronDownEl} class="al-c-list-item__items-icon" size="lg"></${this.iconChevronDownEl}> `)}
      </span>
      ${this.slotNotEmpty('after') && html` <div class="al-c-list-item__after"><slot name="after"></slot></div> `}
    `;
  }

  render() {
    const componentClassName = this.componentClassNames('al-c-list-item', {
      'al-c-list-item--flyout': this.behavior === 'flyout',
      'al-c-list-item--flyout-position-left': this.flyoutPosition === 'left',
      'al-c-list-item--flyout-position-bottom': this.flyoutPosition === 'bottom',
      'al-c-list-item--flyout-position-top': this.flyoutPosition === 'top',
      'al-is-current': this.isCurrent,
      'al-is-active': this.isActive,
      'al-is-error': this.isError,
      'al-is-disabled': this.isDisabled
    });

    /*
     * A disabled link keeps its look (the class still carries `al-is-disabled`) but drops its
     * `href`, so it cannot be followed by click or Enter, and says so with `aria-disabled`. An
     * `<a>` without `href` is no longer a link, hence the explicit `role="link"`.
     */
    if (this.href) {
      return html`
        <li role=${this._listRole} class="${componentClassName}" @keydown=${this.handleKeyDown}>
          <a
            class="al-c-list-item__link al-c-list-item-href__link"
            href=${ifDefined(this.isDisabled ? undefined : this.href)}
            role=${ifDefined(this.isDisabled ? 'link' : undefined)}
            aria-disabled=${ifDefined(this.isDisabled ? 'true' : undefined)}
            target=${ifDefined(this.target)}
            aria-current=${ifDefined(this.isCurrent ? 'page' : undefined)}
            tabindex=${ifDefined(this.isDisabled ? '-1' : undefined)}
          >
            <span class="al-c-list-item__body">
              ${this.slotNotEmpty('before') && html` <div class="al-c-list-item__icon"><slot name="before"></slot></div> `}
              <div class="al-c-list-item__text">
                <slot></slot>
              </div>
            </span>
            ${this.slotNotEmpty('after') && html` <div class="al-c-list-item__after"><slot name="after"></slot></div> `}
          </a>
        </li>
      ` as TemplateResult<1>;
    } else if (this.variant === 'static') {
      return html`
        <li role=${this._listRole} class="${componentClassName}" @keydown=${this.handleKeyDown}>
          <div class="al-c-list-item__link" @click=${this.handleClick} tabindex=${ifDefined(this.isDisabled ? '-1' : undefined)}>
            <span class="al-c-list-item__body">
              ${this.slotNotEmpty('before') && html` <div class="al-c-list-item__icon"><slot name="before"></slot></div> `}
              <div class="al-c-list-item__text">
                <slot></slot>
              </div>
            </span>
            ${this.slotNotEmpty('after') && html` <div class="al-c-list-item__after"><slot name="after"></slot></div> `}
          </div>
        </li>
      ` as TemplateResult<1>;
    } else {
      /*
       * The nested-items wrapper below carries no role: the nested <al-list> in the `items` slot is
       * the list. A `role="list"` on the wrapper put that list inside a second list with no listitem
       * children (axe aria-required-children) as soon as a row was expanded.
       */
      return html`
        <li
          role=${this._listRole}
          class="${componentClassName}"
          @keydown=${this.handleKeyDown}
          @mouseenter=${this.handleMouseEnter}
          @mouseleave=${this.handleMouseLeave}
        >
          ${this._slotHasOwnControl
            ? html`
                <div class="al-c-list-item__link" @click=${this.handleClick}>
                  ${this.renderItemBody()}
                </div>
              `
            : html`
                <button
                  class="al-c-list-item__link"
                  @click=${this.handleClick}
                  ?disabled=${this.isDisabled}
                  aria-expanded=${ifDefined(this.slotNotEmpty('items') ? (this.isActive ? 'true' : 'false') : undefined)}
                >
                  ${this.renderItemBody()}
                </button>
              `}
          ${this.slotNotEmpty('items') &&
          (this.behavior === 'flyout'
            ? html`
                <div class="al-c-list-item__items" @mouseenter=${this.handleMouseEnter} aria-hidden=${ifDefined(!this.isActive)}>
                  <${this.dropdownPanelEl} class="al-c-list-item__dropdown-panel" @keydown=${this.handleClose}>
                    <slot name="items"></slot>
                  </${this.dropdownPanelEl}>
                </div>
              `
            : html`
                <div class="al-c-list-item__items" aria-hidden=${ifDefined(!this.isActive)}>
                  <slot name="items"></slot>
                </div>
              `)}
        </li>
      ` as TemplateResult<1>;
    }
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALListItem.el) === undefined) {
  customElements.define(ALListItem.el, ALListItem);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-list-item': ALListItem;
  }
}
