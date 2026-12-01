import { TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALBreadcrumbsItem } from '../breadcrumbs-item/breadcrumbs-item';
import { ALButton } from '../button/button';
import { ALIconDotsHorizontal } from '../icon/icons/dots-horizontal';
import { ALMenuItem } from '../menu-item/menu-item';
import { ALMenu } from '../menu/menu';
import { ALPopover } from '../popover/popover';
import { nanoid } from 'nanoid';
import styles from './breadcrumbs.scss';

/**
 * The trail of links from the top of a site's hierarchy to the current page, such as
 * "Inventory / Warehouses / Austin", so people can see where they are and jump back up. Put one at the
 * top of a page, above its heading.
 *
 * Fill it with `<al-breadcrumbs-item>` elements in order. The breadcrumbs mark the last item as the
 * current page (`aria-current="page"`) and add separators after the others, so do not set
 * `isCurrent` or `hasSeparator` yourself. Give every item except the last an `href`. Set `isTruncated`
 * to fold the middle items into a "…" menu on deep hierarchies.
 *
 * When not to use it:
 * - Steps of a task or a checkout flow: use `al-stepper`.
 * - Moving between pages of a list: use `al-pagination`.
 * - Primary navigation between sections: use the header navigation or `al-tabs`.
 *
 * Accessibility: renders a `<nav>` landmark named by `label`, containing an ordered list; the current
 * item is announced as the current page.
 *
 * @summary Navigation trail to the current page; the last al-breadcrumbs-item is the current page.
 *
 * @slot - The breadcrumb items: `<al-breadcrumbs-item>` elements, top level first, current page last.
 */
export class ALBreadcrumbs extends ALElement {
  static el = 'al-breadcrumbs';

  private elementMap = register({
    elements: [
      [ALBreadcrumbsItem.el, ALBreadcrumbsItem],
      [ALMenu.el, ALMenu],
      [ALMenuItem.el, ALMenuItem],
      [ALButton.el, ALButton],
      [ALIconDotsHorizontal.el, ALIconDotsHorizontal],
      [ALPopover.el, ALPopover]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private breadcrumbsItemEl = unsafeStatic(this.elementMap.get(ALBreadcrumbsItem.el));
  private menuEl = unsafeStatic(this.elementMap.get(ALMenu.el));
  private menuItemEl = unsafeStatic(this.elementMap.get(ALMenuItem.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconDotsHorizontalEl = unsafeStatic(this.elementMap.get(ALIconDotsHorizontal.el));
  private popoverEl = unsafeStatic(this.elementMap.get(ALPopover.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Accessible name of the navigation landmark (`aria-label` on the `<nav>`).
   */
  @property({ type: String })
  accessor label: string = 'Breadcrumb';

  /**
   * Folds the middle items into a "…" overflow menu, keeping the first and last items visible.
   *
   * `itemsBeforeCollapse` and `itemsAfterCollapse` set how many items stay visible on each side;
   * nothing is folded when they already cover every item. In this mode the items are re-rendered
   * from their markup, so event listeners attached to the original items are not carried over and
   * later changes to the items are not reflected until the breadcrumbs re-render.
   */
  @property({ type: Boolean })
  accessor isTruncated: boolean;

  /**
   * Number of trailing items left visible after the overflow menu when `isTruncated` is set.
   *
   * At least 1 is always kept, so the current page stays visible.
   */
  @property({ type: Number })
  accessor itemsAfterCollapse: number = 1;

  /**
   * Number of leading items left visible before the overflow menu when `isTruncated` is set.
   */
  @property({ type: Number })
  accessor itemsBeforeCollapse: number = 1;

  /**
   * Accessible name of the "…" button that opens the folded items when `isTruncated` is set.
   */
  @property()
  accessor overflowLabel: string = 'More Items';

  /**
   * Menu id
   * - Unique id that associates the menu and popover components used in truncated breadcrumbs, so that the popover closes when a menu item is selected.
   *   Generated when unset; an id you set is kept.
   * @internal
   */
  @property()
  accessor menuId: string;

  /**
   * Query all the ALBreadcrumbsItem's
   * - Use get as truncated items do not pull from the slot
   * @internal
   */
  get breadcrumbsItems(): Array<ALBreadcrumbsItem> {
    return [...this.querySelectorAll<ALBreadcrumbsItem>(this.elementMap.get(ALBreadcrumbsItem.el))];
  }

  /**
   * First updated lifecycle
   * 1. If the component has slotted breadcrumb items, apply separators to the items
   * 2. Generate a unique menu id, unless one was given
   */
  firstUpdated() {
    this.setHasSeparators(); /* 1 */
    this.menuId = this.menuId || nanoid(); /* 2 */
  }

  /**
   * Set separators to slotted breadcrumb items
   * 1. Loop through the items in the breadcrumbsItems array
   * 2. If the item is the last in the array, mark it as the current item and do not apply a separator
   * 3. Otherwise, apply a separator to the item indicating it's not the last item in the sequence
   * Runs again on every slot change, so items added or removed later are marked correctly.
   * @internal
   */
  setHasSeparators() {
    const items = this.breadcrumbsItems;
    /* 1 */
    items.forEach((item: any, index: number) => {
      const isLast = index === items.length - 1;
      item.isCurrent = isLast; /* 2 */
      item.hasSeparator = !isLast; /* 3 */
    });
  }

  /**
   * Render truncated breadcrumbs if isTruncated is true
   * 1. Create a copy of the breadcrumbsItems array
   * 2. Generate breadcrumb items dynamically with necessary properties and inner HTML
   * 3. Identify the items to be collapsed: everything between the first `itemsBeforeCollapse`
   *    and the last `itemsAfterCollapse` items
   * 4. Replace the collapsed items with a Panel and add the items as list-items to the menu
   * 5. Return the HTML string for the generated components
   * @internal
   */
  renderTruncatedItems() {
    const items = [...this.breadcrumbsItems]; /* 1 */
    /* 2 */
    const breadcrumbsItem = items.map((item: ALBreadcrumbsItem, index: number) => {
      const isLast = index === items.length - 1;
      return html`
        <${this.breadcrumbsItemEl}
          ?hasSeparator=${!isLast}
          ?isCurrent=${isLast}
          href=${ifDefined(item.href)}
          target=${ifDefined(item.target)}
        >
          ${unsafeHTML(item.innerHTML)}
        </${this.breadcrumbsItemEl}>
      `;
    });
    /*
     * 3. The fold is the run between the leading and trailing visible items.
     * The delete count used to be `length - after - 2` whenever more than one
     * item was kept before the fold, which only happened to be right for
     * exactly two: with three or more kept before, the fold swallowed the
     * current page into the menu.
     */
    const before = Math.max(0, Math.floor(Number(this.itemsBeforeCollapse) || 0));
    const after = Math.max(1, Math.floor(Number(this.itemsAfterCollapse) || 0));
    const foldCount = items.length - before - after;
    if (foldCount <= 0) {
      return breadcrumbsItem;
    }
    const collapsedItems = items.slice(before, before + foldCount);
    /* 4 */
    breadcrumbsItem.splice(
      before,
      foldCount,
      html`
        <${this.breadcrumbsItemEl} ?hasSeparator=${true} ?isTruncated=${true}>
        <${this.popoverEl} position="bottom-right" .menuId=${this.menuId}>
            <${this.buttonEl} slot="trigger" variant="bare" ?hideText=${true} label=${this.overflowLabel || 'More Items'}>
              <${this.iconDotsHorizontalEl} slot="before"></${this.iconDotsHorizontalEl}>
            </${this.buttonEl}>
            <${this.menuEl} id=${this.menuId}>
              ${collapsedItems.map((item: any) => {
                return html`
                  <${this.menuItemEl} href=${ifDefined(item.href)} target=${ifDefined(item.target)}>
                    ${unsafeHTML(item.innerHTML)}
                  </${this.menuItemEl}>
                `;
              })}
            </${this.menuEl}>
          </${this.popoverEl}>
        </${this.breadcrumbsItemEl}>
      `
    );
    /* 5 */
    return breadcrumbsItem;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-breadcrumbs', {});

    return html`
      <nav role="navigation" class="${componentClassNames}" aria-label=${this.label}>
        <ol role="list" class="al-c-breadcrumbs__list">
          ${this.isTruncated ? html` ${this.renderTruncatedItems()} ` : html` <slot @slotchange=${this.setHasSeparators}></slot> `}
        </ol>
      </nav>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALBreadcrumbs.el) === undefined) {
  customElements.define(ALBreadcrumbs.el, ALBreadcrumbs);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-breadcrumbs': ALBreadcrumbs;
  }
}
