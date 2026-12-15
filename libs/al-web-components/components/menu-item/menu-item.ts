import { TemplateResult, unsafeCSS } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALIconChevronDown } from '../icon/icons/chevron-down';
import { ALLink } from '../link/link';
import styles from './menu-item.scss';

/**
 * One entry of an `<al-menu>`: a link when it has `href`, otherwise a button,
 * or a group header (`isHeader`) that can expand and collapse the items after
 * it.
 *
 * Use it only as a direct child of `<al-menu>`, which owns keyboard
 * navigation, the roving tab stop, grouping and single selection. Give each
 * item a `value` so the `onMenuItemSelect` handler on the menu can tell items
 * apart, and use the default slot for the visible label.
 *
 * Do not use it on its own (it is not a standalone button or link: use
 * `al-button` or `al-link`), or as a row of a data list (use `al-list-item`).
 *
 * Collapsible groups: set `isHeader` and a `groupId` on the header; the
 * non-header items that follow it, up to the next header, belong to that group,
 * are shown while the header's `isExpanded` is set, and the header renders an
 * expand/collapse button named after its text.
 *
 * Accessibility: the item renders an `<li>` holding an `al-link` (an `<a href>`
 * or a `<button>`); a selected item's control carries `aria-current="true"`.
 * `label` becomes the control's `aria-label`, so set it only for an icon-only
 * item: the slotted text is already the accessible name.
 *
 * @summary An item of al-menu: link, button or collapsible group header.
 *
 * @slot - The item's visible label, which is also its accessible name.
 * @slot before - Optional leading content, such as an `<al-icon>`.
 *
 * @fires {CustomEvent<{ value: string; selected: boolean; item: HTMLElement }>} onMenuItemSelect - Fired when an enabled, unselected item is activated (click, or Enter or Space on its control). Bubbles and is composed, so bind it on the `<al-menu>`. `e.detail.value` is the item's `value`, `e.detail.selected` its new selected state (always true), `e.detail.item` the element itself.
 * @fires {CustomEvent<{ expanded: boolean; item: HTMLElement }>} onMenuItemExpand - Fired when a group header's expand/collapse button is activated. `e.detail.expanded` is the new `isExpanded`; `<al-menu>` listens for it to show or hide the group's items.
 *
 * @cssproperty --al-menu-item-height - Height of the item. Defaults to `var(--al-semantic-size-height-sm)`.
 */
export class ALMenuItem extends ALElement {
  static el = 'al-menu-item';
  private elementMap = register({
    elements: [
      [ALLink.el, ALLink],
      [ALButton.el, ALButton],
      [ALIconChevronDown.el, ALIconChevronDown]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private linkEl = unsafeStatic(this.elementMap.get(ALLink.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconChevronDownEl = unsafeStatic(this.elementMap.get(ALIconChevronDown.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The identifier reported as `e.detail.value` of `onMenuItemSelect`, such as `edit`, so the
   * handler need not match on the label or the element.
   *
   * Note on labeling: the **default slot supplies the visible AND
   * accessible name** for text items — `<al-menu-item value="edit">Edit profile</al-menu-item>`
   * is sufficient. The `label` attribute is only required for
   * icon-only menu items where there is no visible text. Setting both
   * `label="Edit"` and the slot to "Edit" produces a duplicate
   * accessible name.
   */
  @property()
  accessor value: string;

  /**
   * The URL the item links to. With `href` the item renders a link; without it, a button.
   */
  @property()
  accessor href: string;

  /**
   * Where a link item opens its URL, as the native `target` (`_blank` opens a new tab).
   */
  @property()
  accessor target: '_blank' | '_self' | '_parent' | '_top';

  /**
   * A tooltip (`title`) for the item's link or button, for extra information such as
   * "Opens in a new tab". It is not the accessible name.
   */
  @property()
  accessor linkTitle: string;

  /**
   * Whether the item is a header: bolder text, spacing above it, and, with a `groupId`, the
   * header of a collapsible group of the items that follow it.
   */
  @property({ type: Boolean })
  accessor isHeader: boolean;

  /**
   * Marks a header (`isHeader`) as the header of a collapsible group, with a generated group id.
   * `<al-menu>` still honours it.
   * @deprecated Give the header a `groupId` instead (`<al-menu-item isHeader groupId="reports">`).
   */
  @property({ type: Boolean })
  accessor isExpandableHeader: boolean;

  /**
   * Whether a group header is expanded, showing the items of its group. Toggled by the header's
   * expand/collapse button; set it to start expanded. Has no effect on an item that is not a group
   * header.
   */
  @property({ type: Boolean })
  accessor isExpanded: boolean;

  /**
   * Whether the item is the selected one: highlighted, with `aria-current="true"` on its control.
   * Set when the user activates the item; `<al-menu>` clears it on the previously selected item.
   */
  @property({ type: Boolean })
  accessor isSelected: boolean;

  /**
   * Has no effect: keyboard focus is real DOM focus, moved by `<al-menu>`'s roving tab stop.
   * `<al-menu>` writes `false` here when focus moves on, and nothing reads it.
   * @deprecated Has no effect and will be removed; there is nothing to replace it with.
   */
  @property({ type: Boolean })
  accessor isFocused: boolean;

  /**
   * Whether the item is disabled: dimmed and not selectable. It stays reachable with the arrow
   * keys, so it can still be discovered.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Whether the item is hidden because its group is collapsed. Set by `<al-menu>`.
   * @internal
   */
  @property( { type: Boolean })
  accessor isHidden: boolean = false;

  /**
   * The id of the collapsible group this item belongs to. Set it on a header (`isHeader`) to make
   * that header collapsible: `<al-menu>` then assigns the same `groupId` to the non-header items
   * that follow it, up to the next header. Any unique string works.
   */
  @property()
  accessor groupId: string;

  /**
   * The item's position among the keyboard-reachable items, or `null` when hidden. Set by `<al-menu>`.
   * @internal
   */
  @property({ type: Number })
  accessor idx: number;

  /**
   * Leading padding in pixels that lines the item's text up with its group header. Set by
   * `<al-menu indentGroupItems>`.
   * @internal
   */
  @property({ type: Number })
  accessor indentation: number = 0;

  /**
   * The accessible name (`aria-label`) of the item's control. Set it only for an icon-only item;
   * the slotted text already names a text item, and setting both duplicates the name.
   */
  @property()
  accessor label: string;

  /**
   * Aria controls
   * - Associates an Expandable Header's control with the items in that group
   * - **Not rendered as an attribute.** The ids `<al-menu>` collects here belong
   *   to `<al-menu-item>` hosts in the *document*, while the expand control
   *   lives inside this component's shadow root, and an IDREF cannot cross a
   *   shadow boundary — every value was reported invalid
   *   (axe `aria-valid-attr-value`). The disclosure relationship is carried by
   *   `aria-expanded` on the control, which needs no IDREF. The property is
   *   kept because it is public API and records the grouping.
   * - Defaults to `''`: it used to be `undefined`, and `undefined += ' id'`
   *   produced the literal id list `"undefined group-x-item-1"`.
   * @internal
   */
  @property()
  accessor ariaControls: string = '';

  /**
   * A11y — the role rendered on the internal `<li>`.
   *
   * `<al-menu>` renders the owning `<ul>` in *its* shadow root, so the
   * list/listitem relationship only exists once this item is assigned to that
   * slot. A bare `<li>` outside a list is not semantic (axe `listitem`), and a
   * hardcoded `role="listitem"` on an orphan has no required parent
   * (`aria-required-parent`). `none` is the honest answer for a standalone item.
   * @internal
   */
  @state()
  accessor _listRole: 'listitem' | 'none' = 'none';

  /**
   * Query the al-LINK element inside the component
   * @internal
   */
  @query('.al-c-menu-item__link')
  accessor menuItemLink: ALLink;

  /**
   * Query the al-BUTTON element inside the component
   * @internal
   */
  @query('.al-c-menu-item__control')
  accessor menuItemControl: ALButton;

  /**
   * Query the link element inside the ALLink
   * - This will be either an `a` tag or `button`
   * @internal
   */
  get menuItemLinkEl(): HTMLAnchorElement | HTMLButtonElement {
    if (this.menuItemLink) {
      return this.menuItemLink.shadowRoot?.querySelector('.al-c-link');
    }
  }

  /**
   * The element inside this item that actually receives focus.
   *
   * `menuItemLinkEl` reaches into `<al-link>`'s shadow root, but a header with
   * no `href` renders a plain `<div class="al-c-menu-item__link">` with no
   * shadow root at all — so for those items it is `undefined` and `<al-menu>`'s
   * arrow-key navigation had nothing to focus. The div now carries
   * `tabindex="-1"` and this getter falls back to it, so Home/End/arrows can
   * land on a group header like every other item.
   * @internal
   */
  get menuItemFocusable(): HTMLElement | undefined {
    return (this.menuItemLinkEl as HTMLElement) ?? (this.menuItemLink as unknown as HTMLElement) ?? undefined;
  }

  /**
   * Query the button element inside the ALButton
   * @internal
   */
  get menuItemControlEl(): HTMLButtonElement {
    if (this.menuItemControl) {
      return this.menuItemControl.shadowRoot.querySelector('.al-c-button');
    }
  }

  /**
   * First updated lifecycle
   * 1. Wait for slotted elements to be loaded
   */
  async firstUpdated() {
    await this.updateComplete;
    this.setIndentation();
    this.setLinkClasses();
    this.setControlClasses();
    // The owning <al-menu> may not have rendered its <ul> yet.
    requestAnimationFrame(() => this.syncListRole());
  }

  /**
   * Updated lifecycle
   * 1. Wait for slotted elements to be loaded
   */
  updated() {
    this.setIndentation();
    this.setLinkClasses();
    this.setControlClasses();
    this.syncListRole();
  }

  /**
   * A11y — recompute the internal `<li>`'s role from the flattened tree, which
   * is the only path that crosses the slot/shadow hop to `<al-menu>`'s `<ul>`.
   */
  private syncListRole() {
    this._listRole = this.hasAncestorRole(['list', 'group'], ['ul', 'ol', 'menu']) ? 'listitem' : 'none';
  }

  /**
   * Set the appropriate classes for link
   * 1. Add classes once the element loads
   * 2. Add class if the menu item is a header
   * 3. Toggle the selected class and `data-selected` based on isSelected property
   * @internal
   */
  setLinkClasses() {
    if (this.menuItemLinkEl) {
      /* 1 */
      this.menuItemLinkEl.classList.add('al-c-menu-item-link');
      /* A11y: `aria-label` and `aria-current` belong on the focusable control
         that screen readers land on, not on the wrapping `<li>` — which is
         `role="none"` whenever the item is standalone, and `aria-label` is
         prohibited there (axe `aria-prohibited-attr`). */
      if (this.label) {
        this.menuItemLinkEl.setAttribute('aria-label', this.label);
      } else {
        this.menuItemLinkEl.removeAttribute('aria-label');
      }
      if (this.isSelected) {
        this.menuItemLinkEl.setAttribute('aria-current', 'true');
      } else {
        this.menuItemLinkEl.removeAttribute('aria-current');
      }
      /* 2 */
      if (this.isHeader) {
        this.menuItemLinkEl.classList.add('al-c-menu-item-header-link');
      }
      /* 3 */
      if (this.isSelected) {
        this.menuItemLinkEl.classList.add('al-is-selected');
      } else {
        this.menuItemLinkEl.classList.remove('al-is-selected');
      }
      /* The menu item recipe's selected state (link.scss); the class stays for focus-trap. */
      this.menuItemLinkEl.toggleAttribute('data-selected', this.isSelected === true);
    }
  }

  /**
   * Set the appropriate classes for the control button
   * 1. Add classes once the element loads
   * 2. Toggle the selected class and `data-selected` based on isSelected property
   * @internal
   */
  setControlClasses() {
    if (this.menuItemControlEl) {
      /* 1 */
      this.menuItemControlEl.classList.add('al-c-menu-item-button');
      /* 2 */
      if (this.isSelected) {
        this.menuItemControlEl.classList.add('al-is-selected');
      } else {
        this.menuItemControlEl.classList.remove('al-is-selected');
      }
      /* The menu item recipe's selected state (button.scss); the class stays for focus-trap. */
      this.menuItemControlEl.toggleAttribute('data-selected', this.isSelected === true);
    }
  }

  /**
   * Set indentation
   * 1. Set the indentation on the menu item link to align with header items
   * @internal
   */
  setIndentation() {
    if (this.indentation) {
      this.style.setProperty('--al-link-padding-inline-start', this.indentation.toString() + 'px'); /* 1 */
    }
  }

  /**
   * Set selected item
   * 1. If the item is not disabled or already selected, set its selected state to true
   * 2. Dispatch the custom event
   * @internal
   */
  setSelected() {
    /* 1 */
    if (!this.isDisabled && !this.isSelected) {
      this.isSelected = true;
      /* 2 */
      this.dispatch({
        eventName: 'onMenuItemSelect',
        detailObj: {
          value: this.value,
          selected: this.isSelected,
          item: this
        }
      });
    }
  }

  /**
   * Toggle the item's expanded state
   * 1. If the item is a group header, toggle its expanded state
   * 2. Dispatch the custom event
   * @internal
   */
  toggleExpanded() {
    /* 1 */
    if (this.isHeader && this.groupId) {
      this.isExpanded = !this.isExpanded;

      /* 2 */
      this.dispatch({
        eventName: 'onMenuItemExpand',
        detailObj: {
          expanded: this.isExpanded,
          item: this
        }
      });
    }
  }

  /**
   * Handle on click of the menu item control button
   * - Expand the item
   * @internal
   */
  handleOnControlClick() {
    this.toggleExpanded();
  }

  /**
   * Handle on click of a menu item
   * - Select the item on click
   * @internal
   */
  handleOnLinkClick() {
    this.setSelected();
  }

  /**
   * Enter and Space on a header without `href`, which renders a focusable `<div>` rather than a
   * link or button: select it, as a click does. It used to take focus (al-menu's roving tab stop
   * lands on it) and then ignore the keyboard.
   * @internal
   */
  handleOnHeaderKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.setSelected();
    }
  }

  /**
   * The group's name for the expand/collapse button: the header's `label`, else its visible text.
   * The button used to say only "Expand"/"Collapse", which does not tell a screen-reader user
   * which group it opens when a menu has several.
   */
  private get groupName(): string {
    return (this.label || this.textContent || '').replace(/\s+/g, ' ').trim();
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-menu-item', {
      'al-c-menu-item--header': this.isHeader,
      'al-is-hidden': this.isHidden
    });
    const groupName = this.groupName;

    return html`
      <li
        class="${componentClassNames}"
        role=${this._listRole}
      >
      ${this.isHeader && !this.href ?
        html`<div
          class="al-c-menu-item__link al-c-menu-item--no-href"
          tabindex="-1"
          @click=${this.handleOnLinkClick}
          @keydown=${this.handleOnHeaderKeydown}>
            ${
              this.slotNotEmpty('before') &&
              html`
                <div class="al-c-menu-item__prefix">
                  <slot name="before"></slot>
                </div>
              `
            }
            <slot></slot>
        </div>` :
        html`<${this.linkEl}
          class="al-c-menu-item__link"
          @click=${this.handleOnLinkClick}
          href=${ifDefined(this.href)}
          target=${ifDefined(this.target)}
          linkTitle=${ifDefined(this.linkTitle)}
          ?isDisabled=${this.isDisabled}
        >
          ${
            this.slotNotEmpty('before') &&
            html`
              <div class="al-c-menu-item__prefix">
                <slot name="before"></slot>
              </div>
            `
          }
          <slot></slot>
        </${this.linkEl}>`}
        ${
          this.isHeader && this.groupId
            ? html`
          <${this.buttonEl}
            class="al-c-menu-item__control"
            styleModifier="al-c-menu-item-button"
            @click=${this.handleOnControlClick}
            ?isExpanded=${this.isExpanded}
            ?hideText=${true}
            ?isDisabled=${this.isDisabled}
          >
            <${this.iconChevronDownEl} size="lg" slot="before"></${this.iconChevronDownEl}>
            ${this.isExpanded ? 'Collapse' : 'Expand'}${groupName ? ` ${groupName}` : ''}
          </${this.buttonEl}>
        `
            : html``
        }
      </li>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALMenuItem.el) === undefined) {
  customElements.define(ALMenuItem.el, ALMenuItem);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-menu-item': ALMenuItem;
  }
}
