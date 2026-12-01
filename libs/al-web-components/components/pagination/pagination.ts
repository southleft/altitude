import { PropertyValueMap, TemplateResult, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALSelect } from '../select/select';
import { PartialDataSource } from '../select/select.model';
import { ALIconChevronLeft } from '../icon/icons/chevron-left';
import { ALIconChevronRight } from '../icon/icons/chevron-right';
import { ALIconDotsHorizontal } from '../icon/icons/dots-horizontal';
import { ALListItem } from '../list-item/list-item';
import { ALList } from '../list/list';
import { ALPaginationItem } from '../pagination-item/pagination-item';
import { ALPopover } from '../popover/popover';
import { ALButton } from '../button/button';
import styles from './pagination.scss';

/**
 * For accessing the position of ellipsis
 * 1. dots with no prefix and suffix space
 * 2. dots with prefix space
 * 3. dots with suffix space
 */
const dot = '...'; /* 1 */
const initialDot = ' ...'; /* 2 */
const endDot = '... '; /* 3 */

/**
 * Page navigation for a long, paged result set such as a table: previous and
 * next controls, page numbers with ellipsis menus for the pages in between, a
 * "Viewing 1 - 20 of 200" range label and a page-size select.
 *
 * Use it below (or above) an `al-table` or a list whose rows you slice by page
 * yourself: set `totalRecords` (and optionally `pageSize`, `pageSizeOptions`
 * and `currentItem`), listen for `onPaginationChange` and render the rows for
 * `e.detail.pageNumber` and `e.detail.pageSize`. It does not slice data.
 * `variant="small"` is the compact form (previous, range label, next) for a
 * card or a narrow panel.
 *
 * Do not use it for a step-by-step flow (use `al-stepper`), for switching views
 * of one record (use `al-tabs`), or for a short list that fits on one page.
 *
 * Behaviour: pages are `ceil(totalRecords / pageSize)` (at least one). Changing
 * `totalRecords` or `pageSize` after the first render returns to page 1 unless
 * `currentItem` is set in the same update; `currentItem` is clamped to the page
 * count once `totalRecords` is known. The full pager switches to the compact
 * one on viewports 786px wide and narrower.
 *
 * Accessibility: a `<nav>` named by `ariaLabel` (default "Pagination"); the
 * current page carries `aria-current="page"`; previous and next are named by
 * `prevButtonText` and `nextButtonText` and work with Enter and Space.
 *
 * @summary Page navigation with page numbers, previous/next, a range label and a page-size select.
 *
 * @slot label - Replaces the "Viewing 1 - 20 of 200" range label of the full pager (use it to localise the text).
 * @slot inpage-label - Replaces the range label of the compact pager (`variant="small"`, and the full pager on narrow viewports).
 * @slot prev - Replaces the previous-page icon. Rendered by `variant="small"` and the wide full pager; the narrow full pager keeps the icon.
 * @slot next - Replaces the next-page icon. Rendered by `variant="small"` and the wide full pager; the narrow full pager keeps the icon.
 *
 * @fires {CustomEvent<{ pageNumber: number; pageSize: number; totalRecordSize: number }>} onPaginationChange - Fired when the user picks a page (a number, previous, next or a page in an ellipsis menu) or a page size. `e.detail.pageNumber` is the new 1-based page, `e.detail.pageSize` the rows per page, `e.detail.totalRecordSize` the `totalRecords`. Not fired for programmatic changes (setting `currentItem`, `pageSize` or `totalRecords`).
 */
export class ALPagination extends ALElement {
  static el = 'al-pagination';

  private elementMap = register({
    elements: [
      [ALSelect.el, ALSelect],
      [ALList.el, ALList],
      [ALListItem.el, ALListItem],
      [ALPaginationItem.el, ALPaginationItem],
      [ALIconChevronRight.el, ALIconChevronRight],
      [ALIconChevronLeft.el, ALIconChevronLeft],
      [ALIconDotsHorizontal.el, ALIconDotsHorizontal],
      [ALPopover.el, ALPopover],
      [ALButton.el, ALButton]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private selectFieldEl = unsafeStatic(this.elementMap.get(ALSelect.el));
  private listEl = unsafeStatic(this.elementMap.get(ALList.el));
  private listItemEl = unsafeStatic(this.elementMap.get(ALListItem.el));
  private paginationItemEl = unsafeStatic(this.elementMap.get(ALPaginationItem.el));
  private iconChevronRightEl = unsafeStatic(this.elementMap.get(ALIconChevronRight.el));
  private iconChevronLeftEl = unsafeStatic(this.elementMap.get(ALIconChevronLeft.el));
  private iconDotsHorizontalEl = unsafeStatic(this.elementMap.get(ALIconDotsHorizontal.el));
  private popoverEl = unsafeStatic(this.elementMap.get(ALPopover.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The accessible name of the previous-page control, which shows only an icon. Defaults to
   * "Previous"; set it to localise.
   */
  @property()
  accessor prevButtonText: string = 'Previous';

  /**
   * The accessible name of the next-page control, which shows only an icon. Defaults to "Next";
   * set it to localise.
   */
  @property()
  accessor nextButtonText: string = 'Next';

  /**
   * The accessible name of the `<nav>` landmark. Defaults to "Pagination"; set it to tell several
   * paginations on one page apart (for example "Orders pages").
   */
  @property({ type: String })
  accessor ariaLabel: string;

  /**
   * The total number of records in the data set, which with `pageSize` gives the page count.
   */
  @property({ type: Number })
  accessor totalRecords: number;

  /**
   * The current page number, starting at 1. Defaults to 1. Set it to open on another page (it is
   * kept on the first render and clamped to the page count); it updates as the user pages.
   */
  @property({ type: Number })
  accessor currentItem = 1;

  /**
   * The number of records per page. Defaults to 10. Include it in `pageSizeOptions`.
   */
  @property({ type: Number })
  accessor pageSize: number = 10;

  /**
   * The page sizes the page-size select offers. Defaults to `[10, 20, 40, 60, 80, 100]`. As an
   * attribute, write a JSON array: `pageSizeOptions="[10, 25, 50]"`. Include the `pageSize` value
   * in this list, or the page-size select renders a value that matches none of its options.
   */
  @property({ type: Array })
  accessor pageSizeOptions: Array<number> = [10, 20, 40, 60, 80, 100];

  /**
   * Set to `small` for the compact pager at every width: previous, the range label and next, with
   * no page numbers and no page-size select. Omit it for the full pager.
   */
  @property()
  accessor variant: 'small';

  /**
   * The label of the page-size select. Defaults to "Show".
   */
  @property()
  accessor pageSizeLabel: string = 'Show';

  /**
   * Array of page numbers displayed as pagination
   * @internal
   */
  @state()
  accessor pageItems: string[] = [];

  /**
   * Stores an array of objects containing label and value properties
   */
  private recordsPerPageDropdownData: PartialDataSource[];

  /**
   * Array of page numbers based on total records
   */
  private pages: string[] = [];

  /**
   * Page numbers displayed under ellipsis (...)
   * @internal
   */
  @state()
  accessor pageItemsRange: string[] = [];

  /**
   * The ellipsis popovers. They live in the SHADOW root: this used to query the light DOM, found
   * none, and so never closed a popover after a page was picked from it or on Escape.
   * @internal
   */
  get popovers(): Array<ALPopover> {
    return [...(this.shadowRoot?.querySelectorAll<ALPopover>(this.elementMap.get(ALPopover.el)) ?? [])];
  }

  /**
   * The "Viewing 1 - 20 of 200" range text for the current page. A missing `totalRecords` reads as 0.
   * Numbers are grouped for the nearest `lang` (1,204 in English), like the rest of a page's figures.
   * @internal
   */
  get label() {
    const total = Number(this.totalRecords) > 0 ? Number(this.totalRecords) : 0;
    const first = total === 0 ? 0 : (this.currentItem - 1) * this.pageSize + 1;
    const last = Math.min(this.currentItem * this.pageSize, total);
    /* `closest` is absent on the server-side DOM shim (@lit-labs/ssr): format with the default locale there. */
    const lang =
      (typeof this.closest === 'function' ? this.closest('[lang]')?.getAttribute('lang') : null) || undefined;
    let format: (value: number) => string;
    try {
      format = new Intl.NumberFormat(lang).format;
    } catch {
      format = new Intl.NumberFormat().format; /* an invalid lang tag falls back to the default locale */
    }
    return `Viewing ${format(first)} - ${format(last)} of ${format(total)}`;
  }

  /**
   * Will update lifecycle method — derives the pages before the render that shows them, so no
   * second update is scheduled (the derivation used to run in `updated()` and `firstUpdated()`):
   * 1. A missing or non-positive `pageSize` falls back to the first page-size option
   * 2. Re-create the page-size options when `pageSizeOptions` changes
   * 3. Re-compute the pages on the first render and whenever `pageSize` or `totalRecords` changes.
   *    After the first render that returns to page 1, unless `currentItem` changed in the same
   *    update. The first render keeps the given `currentItem`: it used to be reset to 1 there too,
   *    because Lit reports initial values as changes, so `currentItem="5"` rendered page 1.
   * 4. Clamp `currentItem` to 1..page count (only once `totalRecords` is known, so a page set
   *    before the data arrives is not thrown away)
   * 5. Re-compute the visible page items
   */
  willUpdate(changedProperties: PropertyValueMap<any> | Map<PropertyKey, unknown>) {
    super.willUpdate(changedProperties);
    /* 1 */
    if (!(Number(this.pageSize) > 0)) {
      this.pageSize = this.validPageSizeOptions()[0];
    }
    /* 2 */
    if (!this.recordsPerPageDropdownData || changedProperties.has('pageSizeOptions')) {
      this.setRecordsPerPageDropdownData();
    }
    /* 3 */
    const pagesChanged = !this.hasUpdated || changedProperties.has('pageSize') || changedProperties.has('totalRecords');
    if (pagesChanged) {
      this.pages = [];
      this.setPageNumbers();
      if (this.hasUpdated && !changedProperties.has('currentItem')) {
        this.currentItem = 1;
      }
    }
    /* 4 */
    const requested = Math.trunc(Number(this.currentItem)) || 1;
    const clamped = this.totalRecords == null ? Math.max(1, requested) : Math.min(Math.max(1, requested), this.pages.length);
    if (clamped !== this.currentItem) {
      this.currentItem = clamped;
    }
    /* 5 */
    if (pagesChanged || changedProperties.has('currentItem')) {
      this.setPageItems();
    }
  }

  /**
   * Handles keyboard events (keydown) on a page item
   * 1. Closes all popovers if 'Escape' key is pressed
   * Enter (and Space) activation is the item's own job now (al-pagination-item turns them into a
   * click), so handling Enter here as well would select the page twice.
   * @internal
   */
  handleOnKeydown(evt: KeyboardEvent): void {
    /* 1 */
    if (evt.code === 'Escape') {
      this.popovers.forEach((popover) => popover.close());
    }
  }

  /**
   * Handle on click of previous
   * @internal
   */
  handleOnClickPrev(pageNo: number, e: MouseEvent) {
    e.preventDefault();
    if (this.currentItem !== 1) {
      this.handleOnClickPageItem(pageNo - 1);
    }
  }

  /**
   * Handle on click of next
   * @internal
   */
  handleOnClickNext(pageNo: number, e: MouseEvent) {
    e.preventDefault();
    if (pageNo !== this.pages.length) {
      this.handleOnClickPageItem(pageNo + 1);
    }
  }

  /**
   * Handle on click of page item
   * 1. Checking whether the Item is ellipsis, if , flag is updated
   * 2. If the item is number, the currentItem is updated
   * @internal
   */
  handleOnClickPageItem = (selectedItem: string | number) => {
    /* 1 */
    if (isNaN(selectedItem as any)) {
      this.setPageItemRange(selectedItem as string);
    } else {
      this.currentItem = +selectedItem; /* 2 */
      this.setPageItems();
      this.eventDispatch();
    }
  };

  /**
   * Calculating the pageItemsRange for ellipsis
   * 1. Find if the currentItem is ellipsis
   * 2. Find the IndexOf the ellipsis
   * 3. pageItemsRange calculated by knowing the before and after element of ellipsis in Pages Array
   * @internal
   */
  setPageItemRange(selectedItem: string) {
    let dotIndex;
    if (selectedItem == dot) {
      /* 1 */
      dotIndex = this.pageItems.indexOf(dot); /* 2 */
      this.pageItemsRange = this.pages.slice(parseInt(this.pageItems[dotIndex - 1]), parseInt(this.pageItems[dotIndex + 1]) - 1); /* 3 */
    } else if (selectedItem == initialDot) {
      dotIndex = this.pageItems.indexOf(initialDot); /* 2 */
      this.pageItemsRange = this.pages.slice(parseInt(this.pageItems[dotIndex - 1]), parseInt(this.pageItems[dotIndex + 1]) - 1);
    } else if (selectedItem == endDot) {
      dotIndex = this.pageItems.indexOf(endDot); /* 2 */
      this.pageItemsRange = this.pages.slice(parseInt(this.pageItems[dotIndex - 1]), parseInt(this.pageItems[dotIndex + 1]) - 1);
    }
  }

  /**
   * Dropdown with pageSizeOptions values
   * 1. The selected item is updated as pageSize
   * 2. Prevent event while same as previous pageSize value
   * @internal
   */
  handleOnClickDropdownItem = (option: number) => {
    if (this.pageSize != option) {
      this.pageSize = option;
      this.currentItem = 1;
      this.eventDispatch();
    }
  };

  /**
   * Sets the array of page items to be displayed for pagination
   * 1. If the number of pages is less than or equal to 6, display all page numbers
   * 2. Otherwise, updates the array based on the currentItem for pagination display
   * @internal
   */
  setPageItems() {
    const len = this.pages.length;
    if (this.pages.length <= 6) {
      this.pageItems = this.pages; /* 1 */
    } else if (this.currentItem >= 1 && this.currentItem <= 3) {
      this.pageItems = ['1', '2', '3', '4', dot, len.toString()]; /* 2 */
    } else if (this.currentItem > 3 && this.currentItem < 5) {
      const sliced = this.pages.slice(0, 5);
      this.pageItems = [...sliced, dot, len.toString()]; /* 2 */
    } else if (this.currentItem > 4 && this.currentItem < this.pages.length - 2) {
      const sliced1 = this.pages.slice(this.currentItem - 2, this.currentItem);
      const sliced2 = this.pages.slice(this.currentItem, this.currentItem + 1);
      this.pageItems = ['1', initialDot, ...sliced1, ...sliced2, endDot, len.toString()]; /* 2 */
    } else if (this.currentItem > this.pages.length - 3) {
      const sliced = this.pages.slice(this.pages.length - 4);
      this.pageItems = ['1', dot, ...sliced]; /* 2 */
    }
  }

  /**
   * Generates an array of page numbers based on the total number of pages needed for pagination
   * 1. Calculates the total number of pages using the setPageLength method
   * 2. Populates the 'pages' array with strings representing each page number from 1 to pageLength
   * @internal
   */
  setPageNumbers() {
    /* 1 */
    const pageLength = this.setPageLength();
    for (let i = 1; i <= pageLength; i++) {
      this.pages.push(i.toString()); /* 2 */
    }
  }

  /**
   * Determines the total number of pages for pagination: `ceil(totalRecords / pageSize)`, and at
   * least 1 (an empty or unknown total is one page). It used to return 1 for any total of 6 or
   * fewer, whatever the page size, so 6 records at 2 per page showed a single page.
   * @internal
   */
  setPageLength() {
    const total = Number(this.totalRecords);
    const size = Number(this.pageSize);
    if (!(total > 0) || !(size > 0)) {
      return 1;
    }
    return Math.ceil(total / size);
  }

  /**
   * The page-size options as positive numbers. A `pageSizeOptions` that is not an array (an
   * attribute that is not valid JSON parses to `null`) falls back to the default options instead
   * of throwing on `.map`.
   */
  private validPageSizeOptions(): number[] {
    const options = Array.isArray(this.pageSizeOptions) ? this.pageSizeOptions.map(Number).filter((n) => n > 0) : [];
    return options.length ? options : [10, 20, 40, 60, 80, 100];
  }

  /**
   * Generates partial data for the records per page dropdown
   * 1. Creates an array of objects containing label and value properties
   * 2. The 'label' property is converted to a string since the dropdown component's dataSource expects label as a string type
   * @internal
   */
  setRecordsPerPageDropdownData() {
    /* 1 */
    this.recordsPerPageDropdownData = this.validPageSizeOptions().map((item) => {
      const obj = {
        label: item.toString() /* 2 */,
        value: item
      };
      return obj;
    });
  }

  /**
   * Dispatch custom event
   * @internal
   */
  eventDispatch() {
    this.dispatch({ eventName: 'onPaginationChange', detailObj: { pageNumber: this.currentItem, pageSize: this.pageSize, totalRecordSize: this.totalRecords } });
  }

  /**
   * Renders a compact pager view: previous, the range label, next.
   * @param withSlots - Whether the `prev`/`next` slots are rendered. The full pager renders this
   *   compact copy for narrow viewports BESIDE its own controls, and a slot name can only be
   *   filled once per shadow root, so content slotted into `prev`/`next` used to land in this
   *   hidden-on-desktop copy and never in the visible one. The narrow copy now keeps the icons.
   * @internal
   */
  renderSmallPager(withSlots = true) {
    const prevIcon = html`<${this.iconChevronLeftEl}></${this.iconChevronLeftEl}>`;
    const nextIcon = html`<${this.iconChevronRightEl}></${this.iconChevronRightEl}>`;
    return html`
      <ol role="list" class="al-c-pagination__list">
        <${this.paginationItemEl}
          @click=${(e: MouseEvent) => this.handleOnClickPrev(this.currentItem, e)}
          ariaLabel=${this.prevButtonText}
          ?isDisabled=${this.currentItem == 1}
        >
          ${withSlots ? html`<slot name="prev" class="al-c-pagination__arrow">${prevIcon}</slot>` : prevIcon}
        </${this.paginationItemEl}>
        <slot name="inpage-label">
          <label>${this.label}</label>
        </slot>
        <${this.paginationItemEl}
          @click=${(e: MouseEvent) => this.handleOnClickNext(this.currentItem, e)}
          ariaLabel=${this.nextButtonText}
          ?isDisabled=${this.currentItem == this.pages.length}
        >
          ${withSlots ? html`<slot name="next" class="al-c-pagination__arrow">${nextIcon}</slot>` : nextIcon}
        </${this.paginationItemEl}>
      </ol>
    `;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-pagination', {
      'al-c-pagination--inpage': this.variant == 'small'
    });

    return html`
      <nav role="navigation" class="${componentClassNames}" aria-label=${this.ariaLabel || 'Pagination'}>
        ${this.variant === 'small'
          ? html` <div class="al-pagination-inpage">${this.renderSmallPager()}</div> `
          : html`
          <div class="al-pagination-footer-mobile">
            ${this.renderSmallPager(false)}
          </div>
          <div class="al-pagination-footer">
            <div class="al-c-pagination-label">
              <slot name="label"><label>${this.label}</label></slot>
            </div>
            <ol role="list" class="al-c-pagination__list">
              <${this.paginationItemEl}
                @click=${(e: MouseEvent) => this.handleOnClickPrev(this.currentItem, e)}
                ariaLabel=${this.prevButtonText}
                ?isDisabled=${this.currentItem == 1}
              >
                <slot name="prev" class="al-c-pagination__arrow">
                  <${this.iconChevronLeftEl}></${this.iconChevronLeftEl}>
                </slot>
              </${this.paginationItemEl}>
              ${this.pageItems.map(
                (item: string) =>
                  html`
                    <${this.paginationItemEl}
                      ariaLabel=${item}
                      ?isSelected=${this.currentItem.toString() === item}
                      ?isExpandable=${item === dot || item === initialDot || item === endDot}
                      @click=${() => this.handleOnClickPageItem(item)}
                      @keydown=${(e: KeyboardEvent) => this.handleOnKeydown(e)}
                    >
                      ${
                        isNaN(item as any) // if item is in "..." pattern
                          ? html`
                            <${this.popoverEl} position="top-center" variant="menu">
                              <${this.buttonEl} variant="bare" hideText=${true} slot="trigger">
                                <${this.iconDotsHorizontalEl} slot="before"></${this.iconDotsHorizontalEl}>
                                More Items
                              </${this.buttonEl}>
                              <${this.listEl}
                                .behavior=${ this.pageItemsRange.length >= 4 ? 'overflow' : '' }>
                                ${this.pageItemsRange.map((option, index) => {
                                  return html`
                                    <${this.listItemEl}
                                      class="al-c-pagination-menu-item"
                                      value=${option}
                                      key=${index}
                                      @blur=${() => {
                                        if (index === this.pageItemsRange.length - 1) {
                                          this.popovers.forEach((popover) => popover.close());
                                        }
                                      }}
                                      @click=${(e: MouseEvent) => {
                                        e.stopPropagation();
                                        this.handleOnClickPageItem(option);
                                        this.popovers.forEach((popover) => popover.close());
                                      }}
                                    >
                                      <span class="al-c-pagination-menu-item-text">${option}</span>
                                    </${this.listItemEl}>
                                  `;
                                })}
                              </${this.listEl}>
                            </${this.popoverEl}>
                          `
                          : item
                      }
                    </${this.paginationItemEl}>
                  `
              )}
              <${this.paginationItemEl}
                @click=${(e: MouseEvent) => this.handleOnClickNext(this.currentItem, e)}
                ariaLabel=${this.nextButtonText}
                ?isDisabled=${this.currentItem == this.pages.length}
              >
                <slot name="next" class="al-c-pagination__arrow">
                  <${this.iconChevronRightEl}></${this.iconChevronRightEl}>
                </slot>
              </${this.paginationItemEl}>
            </ol>
            <div class="al-c-pagination-dropdown">
              <${this.selectFieldEl}
                .label=${this.pageSizeLabel}
                .dataSource=${this.recordsPerPageDropdownData}
                .value=${`${this.pageSize}`}
              >
                <${this.listEl}>
                  ${this.recordsPerPageDropdownData?.map(
                    (option, index) => html`
                    <${this.listItemEl}
                      value=${option.label}
                      key=${index}
                      @click=${() => {
                        this.handleOnClickDropdownItem(option.value);
                      }}
                    >
                      ${option.label}
                    </${this.listItemEl}>
                  `
                  )}
                </${this.listEl}>
              </${this.selectFieldEl}>
            </div>
          </div>
        `}
      </nav>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALPagination.el) === undefined) {
  customElements.define(ALPagination.el, ALPagination);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-pagination': ALPagination;
  }
}
