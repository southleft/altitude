import { html, unsafeCSS } from 'lit';
import { property, query, queryAssignedElements, state } from 'lit/decorators.js';
import { nanoid } from 'nanoid';
import { ALElement } from '../ALElement';
import { ALMenuItem } from '../menu-item/menu-item';
import styles from './menu.scss';

/**
 * A vertical list of `<al-menu-item>` destinations or actions with a single tab
 * stop and arrow-key navigation, optionally grouped under collapsible headers.
 *
 * Use it for a kebab or account menu (inside `al-popover` with
 * `variant="menu"`, which closes on selection), a navigation section, or any
 * short list of item-level actions. It is the list only: it does not position
 * itself or open and close; put it in `al-popover` for that.
 *
 * Do not use it for a value the user picks and a form submits (use
 * `al-select`), for data rows (use `al-list` or `al-table`), or for a single
 * action (use `al-button`).
 *
 * Keyboard: the menu is one tab stop (roving tabindex). ArrowDown and
 * ArrowRight move to the next item, ArrowUp and ArrowLeft to the previous one,
 * both wrapping; Home and End jump to the first and last item. Items in a
 * collapsed group are skipped.
 *
 * Accessibility: renders a labelled `<ul role="list">` (named by `label`), not
 * `role="menu"`, because every item renders a real link or button. Inside
 * `al-popover`, the popover reports the open state on its trigger
 * (`isExpanded`, so `aria-expanded`); an `aria-controls` id reference cannot
 * reach into the trigger's shadow root, so it is not the mechanism.
 *
 * Example:
 *
 *     <al-menu label="Row actions" @onMenuItemSelect=${(e) => handleSelect(e.detail.value)}>
 *       <al-menu-item value="edit">Edit</al-menu-item>
 *       <al-menu-item value="archive">Archive</al-menu-item>
 *     </al-menu>
 *
 * @summary A single-tab-stop list of menu items with arrow-key navigation and collapsible groups.
 *
 * @slot - The `<al-menu-item>` elements. A header item (`isHeader`) with a `groupId` starts a collapsible group of the items that follow it, up to the next header.
 *
 * @fires {CustomEvent<{ value: string; selected: boolean; item: HTMLElement }>} onMenuItemSelect - Bubbled from `<al-menu-item>` (bubbles and is composed) when an item is selected. Bind the listener here on `<al-menu>`, not on each item: `e.detail.value` is the selected item's `value`, `e.detail.item` the item element.
 *
 * @cssproperty --al-menu-border - Border of the menu surface (shorthand). Defaults to `none`.
 * @cssproperty --al-menu-width - Width of the item list. Written inline from the `width` prop; defaults to `100%`.
 * @cssproperty --al-menu-height - Height of the item list. Written inline from the `height` prop (which also turns on scrolling); defaults to `auto`.
 */
export class ALMenu extends ALElement {
  static el = 'al-menu';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Set to `simple` to drop the menu's own surface (no background, padding or corner radius), for
   * a menu placed on an existing surface such as a side panel. Omit it for the default surface.
   */
  @property()
  accessor variant: 'simple';

  /**
   * The width of the item list in pixels. Omit it to fill the container.
   */
  @property({ type: Number })
  accessor width: number;

  /**
   * The height of the item list in pixels; the list scrolls vertically when its items are taller.
   * Omit it to fit the items.
   */
  @property({ type: Number })
  accessor height: number;

  /**
   * The menu element's id. When omitted, a unique one is generated. Reflected to the `id`
   * attribute, so an id set as a property (as React does) lands in the DOM; it used to stay a
   * property only, so neither a generated nor a React-set id could be found in the document.
   */
  @property({ reflect: true })
  accessor id: string;

  /**
   * The accessible name of the menu's list (its `aria-label`), which tells it apart from other
   * lists on the page. Defaults to "Menu"; set it to what the menu is for, such as "Row actions".
   */
  @property()
  accessor label: string = 'Menu';

  /**
   * Whether items in a group are indented so their text lines up with the group header's text
   * (past the header's `before` content). Omit it for no extra indentation.
   */
  @property({ type: Boolean })
  accessor indentGroupItems: boolean;

  /**
   * Whether the list scrolls vertically (set when `height` is set).
   * @internal
   */
  @state()
  accessor hasOverflow: boolean = false;

  /**
   * The currently focused item in the menu list
   * @internal
   */
  @state()
  accessor focusedItem: ALMenuItem;

  /**
   * The currently selected item in the menu list
   * @internal
   */
  @state()
  accessor selectedItem: ALMenuItem;

  /**
   * Keeps track of the number of valid (expanded/visible, not disabled) items in the list
   * - Used to control keyboard focus
   * @internal
   */
  @state()
  accessor validItemCount: number = 0;

  /**
   * Query the menu item components within the menu
   * @internal
   */
  @queryAssignedElements({ flatten: true })
  accessor menuItems: Array<ALMenuItem>;

  /**
   * Query the UL element within the menu
   * @internal
   */
  @query('.al-c-menu__list')
  accessor menuList: HTMLElement;

  /**
   * The last index of menu items, used to control keyboard focus
   * @internal
   */
  get _maxIndex(): number {
    return this.validItemCount ? this.validItemCount - 1 : this.menuItems.length - 1;
  }

  /**
   * Initialize functions
   */
  constructor() {
    super();

    /**
     * Observe changes to the expanded state of menu items and update the menu
     */
    this.addEventListener('onMenuItemExpand', () => {
      this.handleOnMenuItemExpand();
    });
    /**
     * Observe changes to the selected state of menu items and update the menu
     */
    this.addEventListener('onMenuItemSelect', (e: CustomEvent) => this.handleOnMenuItemSelect(e.target as ALMenuItem));
  }

  /**
   * Connected callback lifecycle
   * 1. Generate an id when none was given (reflected to the attribute on the next update)
   */
  connectedCallback() {
    super.connectedCallback();

    this.id = this.id || nanoid(); /* 1 */
  }

  /**
   * First updated lifecycle
   * 1. Dynamically set the menu's width, height, and scroll behavior
   * 2. Synchronize items with their Group Headers and apply indexes for keyboard navigation
   */
  firstUpdated() {
    this.setWidthHeight(); /* 1 */
    this.syncHeadersWithItems(); /* 2 */
    /* 3 — the items' inner controls render on their own schedule. */
    requestAnimationFrame(() => this.syncRovingTabindex());
  }

  /**
   * Updated lifecycle
   * 1. Re-apply `width`/`height` when they change after the first render (they used to be read
   *    once, in firstUpdated, so a later change did nothing)
   * 2. Keep the roving tab stop in step
   */
  updated(changedProperties: Map<PropertyKey, unknown>) {
    if (changedProperties.has('width') || changedProperties.has('height')) {
      this.setWidthHeight(changedProperties); /* 1 */
    }
    this.syncRovingTabindex(); /* 2 */
  }

  /**
   * A11y — roving tabindex across the menu items.
   *
   * Tab and the arrow handler used to disagree: every item was its own tab
   * stop, so Tab walked through all of them one at a time while ArrowUp/Down
   * *also* moved between them — two competing models for the same list, and a
   * 20-item menu meant 20 Tab presses to get past it. The menu is now a single
   * tab stop: Tab enters at the current item and leaves the menu, arrows move
   * within it.
   *
   * 1. Only items that keyboard navigation can reach are candidates (a
   *    collapsed group's items have `idx === null` and are hidden)
   * 2. The tab stop follows focus, then selection, then the first item
   * 3. `menuItemLinkEl` is the `<a>`/`<button>` inside `<al-link>`'s shadow
   *    root — the element that actually takes focus
   */
  private syncRovingTabindex() {
    if (!this.menuItems?.length) {
      return;
    }

    /* 1 */
    const reachable = this.menuItems.filter((item) => item.idx !== null && !item.isHidden);
    if (!reachable.length) {
      return;
    }

    /* 2 */
    const active =
      (this.focusedItem && reachable.includes(this.focusedItem) && this.focusedItem) ||
      (this.selectedItem && reachable.includes(this.selectedItem) && this.selectedItem) ||
      reachable[0];

    /* 3 */
    this.menuItems.forEach((item) => {
      const control = item.menuItemFocusable;
      if (control) {
        control.tabIndex = item === active ? 0 : -1;
      }
    });
  }

  /**
   * Dynamically associate Group Menu items with their Headers, and set indexes on items for keyboard navigation
   * 1. Initalize the valid item count at 0
   * 2. Iterate over all menu items
   * 3. Initialize the items index to null
   * 4. If the item is a Header: set its index, and increment the valid item count
   * 5. If the item has an index greater than 0, set the margin block start to 12px
   * 6. If the item is a Group Header — a header with a consumer-set `groupId`, or one flagged with
   *    the deprecated `isExpandableHeader` — and the next item is not a header:
   * - Store it as the Group Header in the loop
   * - Assign it a group id, if not previously set (and a unique id with it)
   * - Remember that id for the items that follow, including on a re-sync (it used to be kept only
   *   on the first pass, and a consumer-set `groupId` was never picked up at all, so the
   *   documented replacement for `isExpandableHeader` produced no group)
   * 7. If the item is not a Header, a Group Header **has** been stored, and the item has does not already have a group id:
   * - Assign the item the current group id
   * - Apply the item a unique id
   * - Add this unique id to the aria-controls attribute for the group's expand control
   * 8. If required, apply padding to align the items's text with its Header
   * 9. If the item's Group Header is expanded: assign its index and increment the valid item count
   * 10. When the next item is not a header, remove the stored Group Header
   * 11. If the item is not a Header or part of a group, assign its index and increment the valid item count
   * @internal
   */
  syncHeadersWithItems() {
    let groupHeader: ALMenuItem;
    let groupId: string;
    this.validItemCount = 0; /* 1 */

    /* 2 */
    this.menuItems.forEach((item: ALMenuItem, i: number) => {
      item.idx = null; /* 3 */
      const nextItem = this.menuItems[i + 1];
      /* 4 */
      if (item.isHeader) {
        /* 5 */
        if (i > 0) {
          item.style.setProperty('--al-menu-item-header-margin-block-start', '12px');
        }
        item.idx = this.validItemCount;
        this.validItemCount++;
        groupHeader = null;
        /* 6 */
        if ((item.groupId || item.isExpandableHeader) && nextItem && !nextItem.isHeader) {
          groupHeader = item as ALMenuItem;
          if (!item.groupId) {
            item.groupId = nanoid();
            item.id = `group-${item.groupId}-header`;
          }
          groupId = item.groupId;
        }
      } else if (groupHeader) {
        /* 7 */
        if (!item.groupId) {
          item.groupId = groupId;
          item.id = `group-${groupId}-item-${i}`;
          groupHeader.ariaControls = groupHeader.ariaControls ? `${groupHeader.ariaControls} ${item.id}` : item.id;
          /* 8 */
          if (this.indentGroupItems) {
            this.setIndentation(groupHeader, item);
          }
        }
        /* 9 */
        if (groupHeader.isExpanded) {
          item.idx = this.validItemCount;
          this.validItemCount++;
          item.isHidden = false;
        } else {
          item.isHidden = true;
        }
        /* 10 */
        if (nextItem?.isHeader) {
          groupHeader = null;
        }
      } else {
        /* 11 */
        item.idx = this.validItemCount;
        this.validItemCount++;
      }
    });
  }

  /**
   * Dynamically set inline start padding on child menu items
   * 1. Reset the padding to 0
   * 2. If the Group Header has prefix content, add padding to account for prefix content width
   * 3. If there is no prefix content, set the padding to the default width
   * @internal
   */
  async setIndentation(currentHeader: ALMenuItem, item: ALMenuItem) {
    item.indentation = 0; /* 1 */
    if (currentHeader.slotNotEmpty('before')) { 
      item.indentation = 48; /* 2 */
    } else {
      item.indentation = 24; /* 3 */
    }
  }

  /**
   * Set the width and height
   * 1. Add a custom property to adjust the width of the menu list
   * 2. Add a custom property to adjust the height of the menu list and enable scroll
   * @internal
   */
  setWidthHeight(changedProperties?: Map<PropertyKey, unknown>) {
    /* A value that was set and is now cleared removes the inline property it wrote. */
    const wasCleared = (name: 'width' | 'height') => !!changedProperties?.get(name) && !this[name];
    if (this.width) {
      this.style.setProperty('--al-menu-width', this.width.toString() + 'px');
    } else if (wasCleared('width')) {
      this.style.removeProperty('--al-menu-width');
    }
    if (this.height) {
      this.style.setProperty('--al-menu-height', this.height.toString() + 'px');
      this.hasOverflow = true;
    } else if (wasCleared('height')) {
      this.style.removeProperty('--al-menu-height');
      this.hasOverflow = false;
    }
  }

  /**
   * Find the previous or next valid item in the menu list that can receive focus
   * @param currentIndex - The index of the item that currently has focus
   * @param isPrevious - A flag indicating whether to look for the previous item (true) or the next item (false)
   * 1. Calculate the index of the new menu item based on the 'isPrevious' flag
   * 2. Handle boundary conditions by looping to the other end if necessary
   * 3. Find the new item to focus based on the new index
   * 4. Return the new item
   * @internal
   */
  getNewValidItem(currentIndex: number, isPrevious: boolean): ALMenuItem {
    /* 1 */
    let newIndex = isPrevious ? currentIndex - 1 : currentIndex + 1;
    /* 2 */
    if (newIndex < 0) {
      newIndex = this._maxIndex;
    } else if (newIndex > this._maxIndex) {
      newIndex = 0;
    }
    /* 3 */
    const newItem = this.menuItems.find((item) => item.idx === newIndex);
    return newItem; /* 4 */
  }

  /**
   * When a new item is focused:
   * 1. Set the previously selected item's isFocused state to false
   * 2. Store the newly focused item on the menu's state
   * 3. Apply focus to the new item
   * @internal
   */
  setFocusedItem(item: ALMenuItem) {
    if (this.focusedItem) {
      this.focusedItem.isFocused = false; /* 1 */
    }
    this.focusedItem = item; /* 2 */
    this.syncRovingTabindex(); /* 2a — the tab stop follows focus */
    this.focusedItem.menuItemFocusable?.focus(); /* 3 */
  }

  /**
   * Set the focused item to the previous or next menu item based on the 'isPrevious' flag
   * @param currentItem - The currently focused menu item
   * @param isPrevious - A flag indicating whether to focus the previous item (true) or the next item (false)
   * 1. Get the next or previous valid item that will receive focus
   * 2. Set focus to the new item's inner element
   * @internal
   */
  setFocusAdjacentItem(currentItem: ALMenuItem, isPrevious: boolean) {
    const newFocusItem = this.getNewValidItem(currentItem.idx, isPrevious); /* 1 */
    if (newFocusItem) {
      this.setFocusedItem(newFocusItem); /* 2 */
    }
  }

  /**
   * Handle keydown event
   * 1. On Down Arrow or Right Arrow key, move focus to the next item. Or, if focus is on the last valid item, move focus to the first valid item in the list.
   * 2. On Up Arrow or Left Arrow key, move focus to the previous item. Or, if focus is on the first valid item, move focus to the last valid item in the list.
   * 3. On Home key, move focus to the first valid item in the list.
   * 4. On End key, move focus to the last valid item in the list.
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    const { target } = e as any;

    if (target instanceof ALMenuItem || target.tagName.match("al-MENU-ITEM")) {
      switch (e.key) {
        case 'ArrowDown' /* 1 */:
        case 'ArrowRight':
          this.setFocusAdjacentItem(target as ALMenuItem, false);
          break;
        case 'ArrowUp' /* 2 */:
        case 'ArrowLeft':
          this.setFocusAdjacentItem(target as ALMenuItem, true);
          break;
        case 'Home' /* 3 */:
          this.setFocusAdjacentItem(
            this.menuItems.find((item) => item.idx === this._maxIndex),
            false
          );
          break;
        case 'End' /* 4 */:
          this.setFocusAdjacentItem(
            this.menuItems.find((item) => item.idx === 0),
            true
          );
          break;
      }
    }
  }

  /**
   * When a new item is selected:
   * 1. Set the previously selected item's isSelected state to false
   * 2. Store the newly selected item on the menu's state
   * @internal
   */
  handleOnMenuItemSelect(item: ALMenuItem) {
    if (this.selectedItem) {
      this.selectedItem.isSelected = false; /* 1 */
    }
    this.selectedItem = item; /* 2 */
  }

  /**
   * When a menu Group Header is Expanded:
   * 1. Show/hide items that belong to the given Group Header, and reassign valid indexes for keyboard navigation
   * @internal
   */
  handleOnMenuItemExpand(): void {
    this.syncHeadersWithItems();
  }

  /**
   * A11y — the list is deliberately a plain `<ul>` (implicit role `list`), not
   * `role="menu"`.
   *
   * Every `<al-menu-item>` renders an `<al-link>`, i.e. an `<a href>` or a
   * `<button>`. The tree is therefore links inside list items, not `menuitem`
   * children: with `role="menu"` axe reported `aria-required-children` on every
   * Menu story because no `menuitem` existed anywhere below it, and pushing
   * `menuitem` down onto the items would have made each one an interactive role
   * wrapping a separate interactive control (`nested-interactive`). List
   * semantics describe what this component is — a navigation list. `aria-label`
   * is allowed on `list`.
   *
   * The role is written out explicitly even though `<ul>` already means `list`:
   * axe's `list` rule only runs on a `<ul>`/`<ol>` with **no** role attribute,
   * and it does not descend through the role-less `<al-menu-item>` hosts to
   * find the `<li role="listitem">` inside each shadow root — so a bare `<ul>`
   * across a shadow boundary reports "list has children that are not listitem"
   * even when the flattened tree is correct. `role="list"` is also what
   * `<al-list>` does.
   */
  render() {
    const componentClassNames = this.componentClassNames('al-c-menu', {
      'al-c-menu--simple': this.variant === 'simple',
      'al-has-overflow': this.hasOverflow
    });

    return html`
      <div class="${componentClassNames}">
        <ul
          class="al-c-menu__list"
          role="list"
          aria-label=${this.label}
          @keydown=${this.handleOnKeydown}
        >
          <slot></slot>
        </ul>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALMenu.el) === undefined) {
  customElements.define(ALMenu.el, ALMenu);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-menu': ALMenu;
  }
}
