import { TemplateResult, unsafeCSS } from 'lit';
import { property, query, queryAssignedElements, state } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALIconChevronLeft } from '../icon/icons/chevron-left';
import { ALIconChevronRight } from '../icon/icons/chevron-right';
import { ALTabPanel } from '../tab-panel/tab-panel';
import { ALTab } from '../tab/tab';
import styles from './tabs.scss';

/**
 * A tab set: a row of `<al-tab>` labels that switches which `<al-tab-panel>`
 * below it is visible. Use it to divide ONE context into peer views the user
 * moves between without leaving the page (Positions / Open orders / History
 * under a portfolio; Overview / Usage / Tokens on a component page).
 *
 * Structure: every direct `<al-tab>` child goes in the default slot and every
 * `<al-tab-panel slot="panel">` in the `panel` slot. They pair up by ORDER —
 * the first tab shows the first panel — so keep the two lists the same length.
 * `<al-tabs>` owns all selection state: it sets `isActive` on exactly one tab
 * and its panel from `activeIndex`. Tabs and panels added later are wired up
 * automatically.
 *
 * Keyboard: the tabs form one Tab stop (roving `tabindex`). ArrowLeft and
 * ArrowRight move to the previous / next enabled tab and show its panel
 * (wrapping at both ends); Home and End jump to the first / last enabled tab.
 * Disabled tabs are skipped. Keys pressed inside a panel are never intercepted.
 * When the tabs overflow their container, Previous / Next buttons appear at
 * the ends of the row; each selects the neighbouring tab.
 *
 * Do not use it for: navigation between pages or routes (use links, e.g.
 * `<al-link>` or `<al-menu>`); a multi-step task with an order
 * (`<al-stepper>`); collapsible sections the user may open several of at once
 * (`<al-accordion>`); a choice of value inside a form (`<al-radio-group>` or
 * `<al-select>`).
 *
 * @summary Switches between peer panels of content inside one view.
 *
 * @slot - The `<al-tab>` elements, in display order.
 * @slot panel - The `<al-tab-panel slot="panel">` elements, in the same order as the tabs.
 *
 * @fires {CustomEvent<{ value: ALTab; activeTabIdx: number }>} onTabsChange - Fired when the USER selects a tab: a click, ArrowLeft/ArrowRight/Home/End, or a scroll button. Clicking the tab that is already selected fires it again. NOT fired when `activeIndex` is set programmatically. `value` is the selected `<al-tab>` element and `activeTabIdx` its zero-based index.
 */
export class ALTabs extends ALElement {
  static el = 'al-tabs';

  private elementMap = register({
    elements: [
      [ALButton.el, ALButton],
      [ALIconChevronLeft.el, ALIconChevronLeft],
      [ALIconChevronRight.el, ALIconChevronRight]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconChevronLeftEl = unsafeStatic(this.elementMap.get(ALIconChevronLeft.el));
  private iconChevronRightEl = unsafeStatic(this.elementMap.get(ALIconChevronRight.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Tab layout. Unset (the default) sizes each tab to its label and packs them
   * from the start; `stretch` makes every tab an equal share of the full width
   * (it sets each tab's `--al-tab-width` to `100%`).
   * - **stretch** tabs grow to equal widths across the whole tab row
   */
  @property()
  accessor variant: 'stretch';

  /**
   * Zero-based index of the selected tab. Defaults to `0` (the first tab).
   * Set it to choose the initial tab or to switch tabs from code — the matching
   * panel is shown and every other one hidden. Setting it does NOT fire
   * `onTabsChange`; user selections update it before that event fires.
   */
  @property({ type: Number })
  accessor activeIndex: number;

  /**
   * The selected `<al-tab>` element, kept in step with `activeIndex`.
   * @internal
   */
  @state()
  accessor activeTab: ALTab;

  /**
   * True while the tabs overflow the row, which shows the scroll buttons.
   * @internal
   */
  @state()
  accessor isScrollable: boolean = false;

  /**
   * The rendered tab list container.
   * @internal
   */
  @query('.al-c-tabs__list')
  accessor tabsList: HTMLElement;

  /**
   * The slotted `<al-tab>` elements.
   * @internal
   */
  @queryAssignedElements({ flatten: true, slot: '' })
  accessor tabItems: Array<ALTab>;

  /**
   * The slotted `<al-tab-panel>` elements.
   * @internal
   */
  @queryAssignedElements({ flatten: true, slot: 'panel' })
  accessor tabPanels: Array<ALTabPanel>;

  constructor() {
    super();
    this.handleOnScroll = this.handleOnScroll.bind(this);
    this.handleOnResize = this.handleOnResize.bind(this);
    this.handleOnSlotChange = this.handleOnSlotChange.bind(this);
  }

  /**
   * Connected callback lifecycle
   * 1. Add window resize event listener
   */
  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('resize', this.handleOnResize);
  }

  /**
   * Disconnected callback lifecycle
   * 1. Remove window resize event listener
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('resize', this.handleOnResize);
  }

  /**
   * Pair each tab with the panel at the same position.
   * 1. Give the tab its index and an id for its button
   * 2. Give the matching panel its index, the tab's text as its accessible name
   *    (an `aria-labelledby` IDREF cannot reach the tab's button, which lives
   *    in another shadow root) and bookkeeping ids
   * @internal
   */
  syncTabWithPanel() {
    const tabs = this.tabItems || [];
    const panels = this.tabPanels || [];
    tabs.forEach((tab, index) => {
      /* 1 */
      tab.idx = index;
      tab.ariaId = tab.ariaId || 'al-c-tab__' + nanoid();
      /* 2 */
      const tabPanel = panels[index];
      if (tabPanel) {
        tabPanel.idx = index;
        tabPanel.ariaLabelledBy = tab.ariaId;
        tabPanel.ariaId = tabPanel.ariaId || 'al-c-tab-panel__' + nanoid();
        tabPanel.tabLabel = (tab.textContent || '').replace(/\s+/g, ' ').trim() || undefined;
        /* Bookkeeping only: never rendered (see ALTab.ariaControls). */
        tab.ariaControls = tabPanel.ariaId;
      } else {
        tab.ariaControls = undefined;
      }
    });
  }

  /**
   * Show exactly one tab and its panel as active, from `activeIndex`.
   * Idempotent: every path that changes the selection ends here.
   * @internal
   */
  syncActiveState() {
    const tabs = this.tabItems || [];
    const panels = this.tabPanels || [];
    const index = this.resolvedIndex();
    this.activeTab = index === -1 ? undefined : tabs[index];
    tabs.forEach((tab, i) => {
      tab.isActive = i === index;
    });
    panels.forEach((panel, i) => {
      panel.isActive = i === index;
    });
  }

  /** `activeIndex` clamped to a real tab; -1 when there are no tabs. */
  private resolvedIndex(): number {
    const count = (this.tabItems || []).length;
    if (!count) return -1;
    const index = Number(this.activeIndex);
    return Number.isInteger(index) && index >= 0 && index < count ? index : 0;
  }

  /**
   * First updated lifecycle
   * 1. Pair the slotted tabs with their panels
   * 2. Default `activeIndex` to the first tab and show the matching panel
   * 3. Determine whether the tab row overflows
   */
  async firstUpdated() {
    this.syncTabWithPanel(); /* 1 */
    await this.updateComplete;
    /* 2 */
    if (!Number.isInteger(Number(this.activeIndex)) || this.activeIndex === null || this.activeIndex === undefined) {
      this.activeIndex = 0;
    }
    this.syncActiveState();
    this.setIsScrollable(); /* 3 */
  }

  /**
   * Updated lifecycle: a changed `activeIndex` (attribute, property or user
   * selection) re-applies the selection to every tab and panel.
   */
  updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('activeIndex')) {
      this.syncActiveState();
    }
  }

  /**
   * Tabs or panels were added, removed or reordered: re-pair and re-apply.
   * @internal
   */
  handleOnSlotChange() {
    this.syncTabWithPanel();
    this.syncActiveState();
    this.setIsScrollable();
  }

  /**
   * Set active tab
   * 1. Mark the active tab as visually active
   * 2. Mark the panel at the same position as active
   * @internal
   */
  setActiveTab() {
    this.syncActiveState();
  }

  /**
   * Set inactive tab: clears the active state of the current tab and its panel.
   * @internal
   */
  setInactiveTab() {
    const index = (this.tabItems || []).indexOf(this.activeTab);
    if (this.activeTab) {
      this.activeTab.isActive = false;
    }
    const activePanel = (this.tabPanels || [])[index];
    if (activePanel) {
      activePanel.isActive = false;
    }
  }

  /**
   * Handle the scrolling behavior of the tab list
   * 1. Check if the tab list is overflowing
   * @internal
   */
  handleOnScroll() {
    this.setIsScrollable(); /* 1 */
  }

  /**
   * Handle the resize behavior of the window
   * 1. Check if the tab list is overflowing
   * @internal
   */
  handleOnResize() {
    this.setIsScrollable(); /* 1 */
  }

  /**
   * Set `isScrollable` from whether the tab list overflows horizontally.
   * @internal
   */
  setIsScrollable() {
    if (!this.tabsList) return;
    this.isScrollable = this.tabsList.scrollWidth > this.tabsList.clientWidth;
  }

  /**
   * Select the tab at `index`, show its panel and report the user selection.
   * 1. Update `activeIndex` and apply it synchronously, so the event detail
   *    already names the new tab
   * 2. Dispatch `onTabsChange`
   */
  private selectIndex(index: number) {
    /* 1 */
    this.activeIndex = index;
    this.syncActiveState();
    /* 2 */
    this.dispatch({
      eventName: 'onTabsChange',
      detailObj: {
        value: this.activeTab,
        activeTabIdx: this.activeIndex
      }
    });
  }

  /**
   * The next enabled tab index from `from`, stepping by `step` (+1 / -1) and
   * wrapping at both ends. Returns `from` when every other tab is disabled.
   */
  private enabledIndexFrom(from: number, step: number): number {
    const tabs = this.tabItems || [];
    const count = tabs.length;
    if (!count) return -1;
    let index = from;
    for (let i = 0; i < count; i++) {
      index = (index + step + count) % count;
      if (!tabs[index].isDisabled) return index;
    }
    return from;
  }

  /**
   * Handle a click on a tab (its `onTabSelect` event).
   * 1. Ignore events that did not come from one of this set's tabs
   * 2. Select the clicked tab and report it
   * @internal
   */
  handleOnTabSelect(e: CustomEvent<{ target: Event }>) {
    /* 1 */
    const index = (this.tabItems || []).indexOf(e.target as ALTab);
    if (index === -1 || this.tabItems[index].isDisabled) return;
    /* 2 */
    this.selectIndex(index);
  }

  /**
   * Handle keydown on the tab list (the tabs only; panels never reach it).
   * 1. ArrowRight / ArrowLeft: next / previous enabled tab, wrapping
   * 2. Home / End: first / last enabled tab
   * @internal
   */
  handleOnTabKeydown(e: KeyboardEvent) {
    const tabs = this.tabItems || [];
    const current = tabs.indexOf(e.target as ALTab);
    if (current === -1) return;
    let next = -1;
    switch (e.key) {
      case 'ArrowRight':
        next = this.enabledIndexFrom(current, 1); /* 1 */
        break;
      case 'ArrowLeft':
        next = this.enabledIndexFrom(current, -1); /* 1 */
        break;
      case 'Home':
        next = this.enabledIndexFrom(tabs.length - 1, 1); /* 2 */
        break;
      case 'End':
        next = this.enabledIndexFrom(0, -1); /* 2 */
        break;
      default:
        return;
    }
    e.preventDefault();
    if (next === -1) return;
    this.selectIndex(next);
    this.focusActiveTab();
  }

  /** Move focus to the selected tab's button once it has re-rendered. */
  private async focusActiveTab() {
    const tab = this.activeTab;
    if (!tab) return;
    await tab.updateComplete;
    this.setTabFocus();
  }

  /**
   * Focus the button element inside the active tab.
   * @internal
   */
  setTabFocus() {
    this.activeTab?.shadowRoot?.querySelector<HTMLButtonElement>('.al-c-tab')?.focus();
  }

  /**
   * Select the tab before (`isPrevious`) or after `currentTab`, skipping
   * disabled tabs and wrapping at both ends, then focus it. Used by the
   * keyboard and by the Previous / Next scroll buttons; when `tabFocusOnly` is
   * false (a scroll button click), focus is returned to the button pressed.
   * Fires `onTabsChange`.
   * @internal
   */
  async setActiveAdjacentTab(currentTab: ALTab, isPrevious: boolean, tabFocusOnly: boolean, e: Event) {
    const tabs = this.tabItems || [];
    const from = Math.max(0, tabs.indexOf(currentTab));
    const next = this.enabledIndexFrom(from, isPrevious ? -1 : 1);
    if (next === -1) return;
    this.selectIndex(next);
    await this.activeTab?.updateComplete;
    this.setTabFocus();
    if (!tabFocusOnly && e) {
      const target = e.target as ALButton;
      target?.shadowRoot?.querySelector<HTMLButtonElement>('.al-c-button')?.focus();
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-tabs', {
      'al-is-scrollable': this.isScrollable,
      'al-c-tabs--stretch': this.variant === 'stretch'
    });

    return html`
      <div class="${componentClassNames}">
        <header class="al-c-tabs__header">
          ${this.isScrollable
            ? html`
                <${this.buttonEl}
                  class="al-c-tabs__arrow al-c-tabs__arrow--prev"
                  variant="bare"
                  ?hideText=${true}
                  label="Previous"
                  @click=${(e: Event) => this.setActiveAdjacentTab(this.activeTab, true, false, e)}
                >
                  <${this.iconChevronLeftEl} slot="before"></${this.iconChevronLeftEl}>
                  Previous
                </${this.buttonEl}>
              `
            : null}
          <div
            class="al-c-tabs__list"
            role="tablist"
            @scroll=${this.handleOnScroll}
            @keydown=${this.handleOnTabKeydown}
            @onTabSelect=${this.handleOnTabSelect}
          >
            <slot @slotchange=${this.handleOnSlotChange}></slot>
          </div>
          ${this.isScrollable
            ? html`
                <${this.buttonEl}
                  class="al-c-tabs__arrow al-c-tabs__arrow--next"
                  variant="bare"
                  ?hideText=${true}
                  label="Next"
                  @click=${(e: Event) => this.setActiveAdjacentTab(this.activeTab, false, false, e)}
                >
                  <${this.iconChevronRightEl} slot="before"></${this.iconChevronRightEl}>
                  Next
                </${this.buttonEl}>
              `
            : null}
        </header>
        <div class="al-c-tabs__body">
          <slot name="panel" @slotchange=${this.handleOnSlotChange}></slot>
        </div>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALTabs.el) === undefined) {
  customElements.define(ALTabs.el, ALTabs);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-tabs': ALTabs;
  }
}
