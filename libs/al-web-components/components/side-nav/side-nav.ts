import { PropertyValues, TemplateResult, nothing, unsafeCSS } from 'lit';
import { property, query, queryAssignedElements, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import getFocusableElements from '../../directives/getFocusableElements';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALFocusTrap } from '../focus-trap/focus-trap';
import { caretDoubleLeft, caretDoubleRight, list, x } from '../icon/glyphs';
import { ALIcon } from '../icon/icon';
import { registerIcons } from '../icon/registry';
import { ALSideNavItem } from '../side-nav-item/side-nav-item';
import styles from './side-nav.scss';

registerIcons({ list, x, 'caret-double-left': caretDoubleLeft, 'caret-double-right': caretDoubleRight });

/** An `al-side-nav-item`, under its plain or its version-suffixed tag, upgraded or not yet. */
function isSideNavItem(el: Element): el is ALSideNavItem {
  return el instanceof ALSideNavItem || el.localName === ALSideNavItem.el || el.localName.startsWith(`${ALSideNavItem.el}-`);
}

/**
 * The application's primary navigation: a `nav` landmark that is a sticky, full-height column at
 * the lg breakpoint (1024px) and up, and an off-canvas panel below it. Put `al-side-nav-item`
 * destinations in it, a brand mark in `header`, and secondary destinations in `footer`.
 *
 * Use it for the persistent navigation of an app or dashboard with roughly 3 to 10 top-level
 * destinations. Do not use it for a site's top bar (`al-header`), for page sections (`al-tabs`),
 * for a trail (`al-breadcrumbs`), for a panel of filters or details (`al-drawer`), or for an
 * action menu (`al-menu` in `al-popover`).
 *
 * Placement. It owns its own box: at lg and up it is `--al-side-nav-width` wide (256px) or, with
 * `isCollapsed`, a rail `--al-side-nav-rail-width` wide (64px), as tall as the viewport, and it
 * stays put while the page scrolls. Give it the first column of an app grid whose track is sized
 * by the nav: `<al-layout variant="grid" gap="none" style="--al-layout-template: auto minmax(0, 1fr)">`
 * with the nav and then the main content as its two children. Below 768px that grid collapses
 * to one column, so the nav's menu button sits above the content. Do not span it with
 * `col:N` classes: a fixed column cannot shrink to the rail.
 *
 * Below lg the host shows only a menu button (the `trigger` slot, or a built-in one). It opens the
 * panel as a modal dialog: the page behind is dimmed and inert, focus moves into the panel (to
 * the current item) and is trapped there, and page scroll is locked. Escape, the close (x)
 * button, a click outside the panel, choosing an item, or growing the viewport to lg close it.
 * Focus returns to the menu button (or, when the viewport grows to lg, stays where it was in the
 * now-docked nav). At lg and up the panel is never modal and `isActive` is reset to false.
 *
 * The rail (`isCollapsed`, lg and up) shows each item as its icon, with its label as the
 * accessible name and as a chip on hover and keyboard focus; the `header` slot is hidden there.
 * `hasCollapseButton` adds a control at the foot of the nav that switches between the two.
 *
 * Accessibility: the `<nav>` is named by `label` (default "Primary"); the items render a
 * `<ul role="list">` of native links and buttons, the current one with `aria-current="page"`.
 * The menu button carries `aria-expanded`. The open off-canvas panel is `role="dialog"` with
 * `aria-modal="true"`, named by `label`.
 *
 * @summary The app's primary navigation: a sticky full-height nav column, an icon rail, and an off-canvas panel below lg.
 *
 * @slot - The primary destinations: `<al-side-nav-item>` elements, as direct children.
 * @slot header - The brand at the top of the nav, usually an `<al-logo>` linking home. Hidden in the rail; inside the off-canvas panel it sits beside the close (x) button.
 * @slot footer - Secondary destinations pinned to the bottom of the nav, such as Settings and Help: `<al-side-nav-item slot="footer">` elements.
 * @slot trigger - Replaces the built-in menu button that opens the panel below lg, such as an `<al-button>` with a visible "Menu" label. It receives `isExpanded` (or `aria-expanded`); a non-focusable element (an icon, a span) gets its own tab stop as a button, named by its text or, when it has none, by `openButtonText`.
 *
 * @fires {CustomEvent<{ active: boolean }>} onSideNavOpen - Fired when the off-canvas panel opens (below lg), by the menu button, `open()` or setting `isActive`. `active` is always `true`.
 * @fires {CustomEvent<{ active: boolean }>} onSideNavClose - Fired when the off-canvas panel closes, by any means (Escape, the close button, an outside click, choosing an item, `close()`, clearing `isActive`, the viewport reaching lg, or the nav being removed or moved in the DOM while open). `active` is always `false`.
 * @fires {CustomEvent<{ collapsed: boolean }>} onSideNavCollapse - Fired when the nav becomes the icon rail: the collapse button, or `isCollapsed` set to true after the first render. `collapsed` is always `true`.
 * @fires {CustomEvent<{ collapsed: boolean }>} onSideNavExpand - Fired when the rail becomes the full nav again: the collapse button, or `isCollapsed` cleared after the first render. `collapsed` is always `false`.
 * @fires {CustomEvent<{ value: string; href: string; item: HTMLElement; originalEvent: MouseEvent }>} onSideNavItemSelect - Bubbled from `<al-side-nav-item>` (bubbles and is composed) when an item is activated. Bind it here rather than on each item; `e.detail.value` names the item. The open off-canvas panel closes after it.
 *
 * @cssproperty --al-side-nav-width - Width of the nav at lg and up, and of the off-canvas panel (which never covers more than the viewport minus 64px). Defaults to 256px (four times `--al-theme-space-super`).
 * @cssproperty --al-side-nav-rail-width - Width of the collapsed rail. Defaults to the control height plus the nav's inline padding (64px at the default density).
 * @cssproperty --al-side-nav-inset-block-start - How far below the top of the viewport the sticky nav pins, for a page with a fixed bar above it; the nav's height shrinks by the same amount. Defaults to `0px`.
 * @cssproperty --al-side-nav-background - The nav's surface, docked and off-canvas. Defaults to `--al-theme-color-background-neutral-default`.
 * @cssproperty --al-side-nav-border-inline-end - The rule between the docked nav and the page (a border shorthand). Defaults to a hairline in `--al-theme-color-border-neutral-default`; set `none` to drop it.
 */
export class ALSideNav extends ALElement {
  static el = 'al-side-nav';

  private elementMap = register({
    elements: [
      [ALButton.el, ALButton],
      [ALFocusTrap.el, ALFocusTrap],
      [ALIcon.el, ALIcon],
      [ALSideNavItem.el, ALSideNavItem]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private focusTrapEl = unsafeStatic(this.elementMap.get(ALFocusTrap.el));
  private iconEl = unsafeStatic(this.elementMap.get(ALIcon.el));
  private itemEl = unsafeStatic(this.elementMap.get(ALSideNavItem.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The accessible name of the `<nav>` landmark (and of the off-canvas dialog), which tells it
   * apart from other navigation on the page. Screen readers announce it as "Primary navigation".
   * Translate it with the rest of the page.
   */
  @property()
  accessor label: string = 'Primary';

  /**
   * Shows the nav as an icon rail at lg and up: each item as its icon, labels as the accessible
   * names and as hover and focus chips, the `header` slot hidden. Has no effect below lg, where
   * the off-canvas panel always shows full labels. The collapse button toggles it; persisting the
   * choice (from `onSideNavCollapse` / `onSideNavExpand`) is up to the page.
   */
  @property({ type: Boolean })
  accessor isCollapsed: boolean;

  /**
   * Adds a control at the foot of the nav (lg and up) that switches between the full nav and the
   * icon rail, named by `collapseButtonText` / `expandButtonText`.
   */
  @property({ type: Boolean })
  accessor hasCollapseButton: boolean;

  /**
   * Below lg, whether the off-canvas panel is open. Setting it opens or closes the panel exactly
   * as `open()` / `close()` do: the inert page, focus, scroll lock and the open and close events
   * all follow. At lg and up the nav is always shown, so `isActive` is reset to false and
   * `open()` does nothing.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Accessible name of the built-in menu button that opens the panel below lg, and of the tab
   * stop given to a non-focusable `trigger` that has no text of its own.
   */
  @property()
  accessor openButtonText: string = 'Open navigation';

  /**
   * Accessible name of the close (x) button at the top of the off-canvas panel.
   */
  @property()
  accessor closeButtonText: string = 'Close navigation';

  /**
   * Label of the collapse button (`hasCollapseButton`) while the nav is expanded.
   */
  @property()
  accessor collapseButtonText: string = 'Collapse navigation';

  /**
   * Label of the collapse button (`hasCollapseButton`) while the nav is the rail.
   */
  @property()
  accessor expandButtonText: string = 'Expand navigation';

  /**
   * Whether the viewport is below the lg breakpoint, where the nav is an off-canvas panel.
   * Follows a `matchMedia` query built from the same compiled breakpoint as the stylesheet.
   * @internal
   */
  @state()
  accessor isOffCanvas: boolean = false;

  /**
   * Whether the slotted trigger contains its own focusable control. When it does not, the trigger
   * wrapper becomes the button.
   * @internal
   */
  @state()
  accessor triggerHasOwnFocusable: boolean = true;

  /**
   * @internal
   */
  @queryAssignedElements({ slot: 'trigger' })
  accessor triggerElements: HTMLElement[];

  /**
   * @internal
   */
  @queryAssignedElements({ flatten: true })
  accessor defaultSlotElements: HTMLElement[];

  /**
   * @internal
   */
  @queryAssignedElements({ slot: 'footer', flatten: true })
  accessor footerSlotElements: HTMLElement[];

  /**
   * The built-in menu button (the trigger slot's fallback content).
   * @internal
   */
  @query('.al-c-side-nav__trigger-button')
  accessor builtInTrigger: HTMLElement;

  /**
   * The trigger wrapper, which is itself the button when the slotted trigger is not focusable.
   * @internal
   */
  @query('.al-c-side-nav__bar')
  accessor triggerWrapper: HTMLElement;

  /**
   * The panel: the docked nav column, or the off-canvas dialog.
   * @internal
   */
  @query('.al-c-side-nav__panel')
  accessor panel: HTMLElement;

  private mediaQuery: MediaQueryList | null = null;

  /** Whether the open side effects (inert page, scroll lock, open event) are applied. */
  private isOpenApplied = false;

  /** The element that had focus when the panel opened: the focus-restore fallback. */
  private previouslyFocused: HTMLElement | null = null;

  /** The body's own `overflow` before the scroll lock, restored exactly on close. */
  private lockedOverflow: string | null = null;

  /** Collapse events fire for changes after the first render, not for the initial state. */
  private collapseEventsArmed = false;

  /** Set while a close comes from a press outside the panel, read by `applyClose`. */
  private closingFromPress = false;

  /** Undoes `keepFocusThroughPress`'s listeners, while one is pending. */
  private releasePressFocusGuard: (() => void) | null = null;

  constructor() {
    super();
    this.handleMediaChange = this.handleMediaChange.bind(this);
    this.handleDocumentPointerDown = this.handleDocumentPointerDown.bind(this);
    /* Choosing a destination in the off-canvas panel closes it. */
    this.addEventListener('onSideNavItemSelect', () => {
      if (this.isOffCanvas && this.isActive) {
        this.close();
      }
    });
  }

  /** Whether the items are drawn as the icon rail right now. */
  private get isRail(): boolean {
    return this.isCollapsed === true && !this.isOffCanvas;
  }

  connectedCallback() {
    super.connectedCallback();
    this.watchViewport();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.mediaQuery?.removeEventListener('change', this.handleMediaChange);
    this.mediaQuery = null;
    this.releasePressFocusGuard?.();
    /*
     * Never leave the page inert or scroll-locked behind a removed nav. Removing (or moving) the
     * nav while it is open closes it: the open side effects cannot follow it, so it must not come
     * back rendering an open dialog over a live page, and every onSideNavOpen is matched by an
     * onSideNavClose for a consumer that mirrors the open state.
     */
    if (this.isOpenApplied) {
      this.isOpenApplied = false;
      this.setOutsideInert(false);
      this.lockScroll(false);
      document.removeEventListener('pointerdown', this.handleDocumentPointerDown, true);
      this.isActive = false;
      this.dispatch({ eventName: 'onSideNavClose', detailObj: { active: false } });
    }
  }

  /**
   * Build the off-canvas media query from the breakpoint the stylesheet was compiled with
   * (`--_al-side-nav-breakpoint`, set from `$al-breakpoint-lg` in side-nav.scss), so the JS mode
   * and the CSS media queries can never disagree. Run on connect, and again on first update in
   * case the styles were not applied yet.
   */
  private watchViewport() {
    if (this.mediaQuery || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const breakpoint = getComputedStyle(this).getPropertyValue('--_al-side-nav-breakpoint').trim();
    if (!breakpoint) return;
    this.mediaQuery = window.matchMedia(`(min-width: ${breakpoint})`);
    this.mediaQuery.addEventListener('change', this.handleMediaChange);
    this.handleMediaChange();
  }

  /** The viewport crossed lg: switch between the docked column and the off-canvas panel. */
  private handleMediaChange() {
    this.isOffCanvas = this.mediaQuery ? !this.mediaQuery.matches : false;
  }

  firstUpdated() {
    this.watchViewport();
    /* The trigger's inner control renders on its own schedule. */
    requestAnimationFrame(() => this.syncTriggerFocusability());
  }

  /**
   * Docked, the nav is always shown: there is nothing to open, so `isActive` is reset before the
   * render (here, rather than in `updated`, it costs no second update).
   */
  willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate?.(changedProperties);
    if (this.isActive && !this.isOffCanvas) {
      this.isActive = false;
    }
    /* The trigger is only measurable while the bar shows, i.e. off-canvas. */
    if (changedProperties.has('isOffCanvas') && this.hasUpdated) {
      this.syncTriggerFocusability();
    }
  }

  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);

    if (changedProperties.has('isActive') || changedProperties.has('isOffCanvas')) {
      const shouldBeOpen = this.isActive === true && this.isOffCanvas;
      if (shouldBeOpen && !this.isOpenApplied) {
        this.applyOpen();
      } else if (!shouldBeOpen && this.isOpenApplied) {
        this.applyClose();
      }
    }

    if (changedProperties.has('isCollapsed') && this.collapseEventsArmed) {
      if (this.isCollapsed === true) {
        this.dispatch({ eventName: 'onSideNavCollapse', detailObj: { collapsed: true } });
      } else {
        this.dispatch({ eventName: 'onSideNavExpand', detailObj: { collapsed: false } });
      }
    }

    this.syncItems();
    this.syncTriggerAria();
    this.collapseEventsArmed = true;
  }

  /** Tell every slotted item whether it is drawn as the rail. */
  private syncItems() {
    const rail = this.isRail;
    const items = [...(this.defaultSlotElements ?? []), ...(this.footerSlotElements ?? [])].filter(isSideNavItem);
    for (const item of items) {
      if (item.isIconOnly !== rail) {
        item.isIconOnly = rail;
      }
    }
  }

  /**
   * A11y — whether the slotted trigger has a control of its own. A non-focusable trigger (an
   * icon, a span) gets the wrapper as its tab stop, or the panel could not be opened without a
   * mouse (WCAG 2.1.1). Only measurable while the bar is shown, i.e. below lg.
   * @internal
   */
  syncTriggerFocusability() {
    const slotted = this.triggerElements ?? [];
    if (!slotted.length || !this.isOffCanvas) {
      this.triggerHasOwnFocusable = true;
      return;
    }
    /* A custom element that has not rendered yet is given the benefit of the doubt until the
       next frame re-checks it, so an al-button trigger never flashes a second tab stop. */
    const notRenderedYet = (el: HTMLElement) => el.localName.includes('-') && !el.shadowRoot?.childElementCount;
    this.triggerHasOwnFocusable = slotted.some((el) => notRenderedYet(el) || getFocusableElements(el).length > 0);
  }

  /**
   * Report the open state on a slotted trigger: `isExpanded` on an Altitude control (al-button),
   * `aria-expanded` on a native focusable one. The built-in button and a wrapper-as-button get it
   * in the template.
   * @internal
   */
  syncTriggerAria() {
    const trigger = this.triggerElements?.[0] as any;
    if (!trigger || !this.triggerHasOwnFocusable) return;
    const expanded = this.isOffCanvas && this.isActive === true;
    if ('isExpanded' in trigger) {
      trigger.isExpanded = expanded;
      return;
    }
    const focusable = getFocusableElements(trigger)[0];
    if (focusable && focusable.getRootNode() === trigger.getRootNode()) {
      focusable.setAttribute('aria-expanded', String(expanded));
    }
  }

  /** Opens the off-canvas panel (below lg) and fires `onSideNavOpen`. Does nothing at lg and up. */
  public open() {
    if (!this.isOffCanvas) return;
    this.isActive = true;
  }

  /**
   * Closes the off-canvas panel and fires `onSideNavClose`. If focus was inside the panel it
   * returns to the menu button.
   */
  public close() {
    this.isActive = false;
  }

  /** Opens the off-canvas panel when it is closed and closes it when it is open (what the menu button does). */
  public toggleActive() {
    if (this.isActive) {
      this.close();
    } else {
      this.open();
    }
  }

  /** Open side effects, applied once per open whichever path opened the panel. */
  private applyOpen() {
    this.isOpenApplied = true;
    this.previouslyFocused = this.getActiveElement();
    this.setOutsideInert(true);
    this.lockScroll(true);
    document.addEventListener('pointerdown', this.handleDocumentPointerDown, true);
    this.dispatch({ eventName: 'onSideNavOpen', detailObj: { active: true } });
  }

  /** Close side effects, undone once per close whichever path closed the panel. */
  private applyClose() {
    this.isOpenApplied = false;
    this.setOutsideInert(false);
    this.lockScroll(false);
    document.removeEventListener('pointerdown', this.handleDocumentPointerDown, true);
    /*
     * The panel has just become inert, so a focused element inside it is about to drop focus to
     * <body>. Send it back to the menu button: only when focus was inside the nav (or already
     * lost), so closing never steals focus from elsewhere on the page.
     */
    const active = document.activeElement;
    const focusWasInside = !active || active === document.body || this.matches(':focus-within');
    const fromPress = this.closingFromPress;
    this.closingFromPress = false;
    if (focusWasInside) {
      const target = this.focusRestoreTarget();
      target?.focus();
      if (target && fromPress) {
        this.keepFocusThroughPress(target);
      }
    }
    this.dispatch({ eventName: 'onSideNavClose', detailObj: { active: false } });
  }

  /**
   * A close from a press outside the panel runs during that press's `pointerdown`. Its
   * `mousedown` (for touch, the compatibility mouse events after the finger lifts) is still to
   * come, and its default action moves focus to what was pressed: the non-focusable backdrop, so
   * focus drops to <body> right after it was restored. Restore it again once the press is over,
   * on its `click` (or `pointercancel`, or shortly after `pointerup` when no click follows), but
   * only if focus was lost: a press that focused a control of its own keeps it.
   */
  private keepFocusThroughPress(target: HTMLElement) {
    this.releasePressFocusGuard?.();
    let fallback: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      release();
      const active = document.activeElement;
      if ((!active || active === document.body) && target.isConnected) {
        target.focus();
      }
    };
    const onPointerUp = () => {
      clearTimeout(fallback);
      fallback = setTimeout(finish, 500);
    };
    const release = () => {
      clearTimeout(fallback);
      document.removeEventListener('click', finish, true);
      document.removeEventListener('pointercancel', finish, true);
      document.removeEventListener('pointerup', onPointerUp, true);
      if (this.releasePressFocusGuard === release) this.releasePressFocusGuard = null;
    };
    document.addEventListener('click', finish, true);
    document.addEventListener('pointercancel', finish, true);
    document.addEventListener('pointerup', onPointerUp, true);
    this.releasePressFocusGuard = release;
  }

  /** Where focus returns on close: the menu button's control, then what had focus on open. */
  private focusRestoreTarget(): HTMLElement | null {
    const trigger = this.triggerElements?.[0] ?? this.builtInTrigger;
    if (trigger) {
      if (!this.triggerHasOwnFocusable && this.triggerWrapper) return this.triggerWrapper;
      const inner = getFocusableElements(trigger)[0];
      if (inner) return inner;
    }
    return this.previouslyFocused?.isConnected ? this.previouslyFocused : null;
  }

  /** The deepest active element, following shadow roots. */
  private getActiveElement(): HTMLElement | null {
    let active = document.activeElement as HTMLElement | null;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement as HTMLElement;
    }
    return active;
  }

  /** Locks page scroll while the panel is open, restoring the body's own value afterwards. */
  private lockScroll(lock: boolean) {
    const body = document.body;
    if (!body) return;
    if (lock && this.lockedOverflow === null) {
      this.lockedOverflow = body.style.overflow;
      body.style.overflow = 'hidden';
    } else if (!lock && this.lockedOverflow !== null) {
      body.style.overflow = this.lockedOverflow;
      this.lockedOverflow = null;
    }
  }

  /**
   * A press outside the open panel (on the dimmed backdrop) closes it. A listener on the
   * document, while open, rather than a click handler on the backdrop element.
   * @internal
   */
  handleDocumentPointerDown(e: PointerEvent) {
    if (!this.isActive || !this.panel) return;
    const path = e.composedPath();
    if (path.includes(this.panel) || path.includes(this.triggerWrapper)) return;
    this.closingFromPress = true;
    this.close();
  }

  /**
   * Escape closes the open panel.
   * @internal
   */
  handlePanelKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && this.isOffCanvas && this.isActive) {
      e.stopPropagation();
      this.close();
    }
  }

  /**
   * A click on the trigger toggles the panel. The wrapper sees clicks from the slotted trigger
   * and from the built-in button; a click elsewhere in the bar does nothing unless the wrapper is
   * itself the button.
   * @internal
   */
  handleTriggerClick(e: MouseEvent) {
    const trigger = this.triggerElements?.[0] ?? this.builtInTrigger;
    const wrapperIsButton = !this.triggerHasOwnFocusable;
    if (wrapperIsButton || (trigger && e.composedPath().includes(trigger))) {
      this.toggleActive();
    }
  }

  /**
   * Enter or Space on a wrapper that is the button (a non-focusable trigger).
   * @internal
   */
  handleTriggerKeydown(e: KeyboardEvent) {
    if (this.triggerHasOwnFocusable) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.toggleActive();
    }
  }

  /**
   * A slotted trigger arrived or left.
   * @internal
   */
  handleTriggerSlotChange() {
    this.syncTriggerFocusability();
    this.syncTriggerAria();
    this.requestUpdate();
    requestAnimationFrame(() => this.syncTriggerFocusability());
  }

  /**
   * Items arrived or left: re-render (for the empty-slot classes) and re-sync the rail.
   * @internal
   */
  handleSlotChange() {
    this.requestUpdate();
    this.syncItems();
  }

  /**
   * The collapse button. Its select event is internal, so it stops here.
   * @internal
   */
  handleCollapseSelect(e: Event) {
    e.stopPropagation();
    this.isCollapsed = !this.isCollapsed;
  }

  /** The control that receives focus when the panel opens: the current item, else the trap's default. */
  private initialFocusTarget(): HTMLElement | undefined {
    const items = [...(this.defaultSlotElements ?? []), ...(this.footerSlotElements ?? [])].filter(isSideNavItem);
    const current = items.find((item) => item.isCurrent === true);
    return current?.focusTarget ?? undefined;
  }

  private renderCollapseButton() {
    const rail = this.isRail;
    const text = rail ? this.expandButtonText : this.collapseButtonText;
    return html`
      <ul class="al-c-side-nav__list al-c-side-nav__collapse" role="list">
        <${this.itemEl} value="collapse" .isIconOnly=${rail} @onSideNavItemSelect=${this.handleCollapseSelect}>
          <${this.iconEl} class="al-c-side-nav__collapse-icon" slot="before" name=${rail ? 'caret-double-right' : 'caret-double-left'}></${this.iconEl}>
          ${text}
        </${this.itemEl}>
      </ul>
    `;
  }

  render() {
    const offCanvas = this.isOffCanvas;
    const open = offCanvas && this.isActive === true;
    const hasHeader = this.slotNotEmpty('header') === true;
    const hasFooter = this.slotNotEmpty('footer') === true;
    const hasCollapse = this.hasCollapseButton === true && !offCanvas;
    const wrapperIsButton = !this.triggerHasOwnFocusable;
    /* A wrapper-as-button takes its name from the slotted text (WCAG 2.5.3, label in name);
       only a trigger with no text of its own, such as a bare icon, is named by openButtonText. */
    const wrapperNeedsName =
      wrapperIsButton && !(this.triggerElements ?? []).some((el) => (el.textContent ?? '').trim().length > 0);

    const componentClassNames = this.componentClassNames('al-c-side-nav', {
      'al-is-collapsed': this.isCollapsed === true,
      'al-is-active': open,
      'al-has-header': hasHeader,
      'al-has-footer': hasFooter || hasCollapse
    });

    const panel = html`
      <div
        class="al-c-side-nav__panel"
        role=${ifDefined(offCanvas ? 'dialog' : undefined)}
        aria-modal=${ifDefined(offCanvas ? 'true' : undefined)}
        aria-label=${ifDefined(offCanvas ? this.label : undefined)}
        ?inert=${offCanvas && !open}
        @keydown=${this.handlePanelKeydown}
      >
        <nav class="al-c-side-nav__nav" aria-label=${this.label}>
          <div class="al-c-side-nav__header">
            <div class="al-c-side-nav__brand"><slot name="header" @slotchange=${this.handleSlotChange}></slot></div>
            ${offCanvas
              ? html`<${this.buttonEl} class="al-c-side-nav__close" variant="bare" ?hideText=${true} label=${this.closeButtonText} @click=${this.close}>
                  ${this.closeButtonText}
                  <${this.iconEl} slot="before" name="x"></${this.iconEl}>
                </${this.buttonEl}>`
              : nothing}
          </div>
          <div class="al-c-side-nav__body">
            <ul class="al-c-side-nav__list" role="list"><slot @slotchange=${this.handleSlotChange}></slot></ul>
          </div>
          <div class="al-c-side-nav__footer">
            <ul class="al-c-side-nav__list" role=${hasFooter ? 'list' : 'none'}><slot name="footer" @slotchange=${this.handleSlotChange}></slot></ul>
            ${hasCollapse ? this.renderCollapseButton() : nothing}
          </div>
        </nav>
      </div>
    `;

    return html`
      <div class="${componentClassNames}">
        <div
          class="al-c-side-nav__bar"
          tabindex=${ifDefined(wrapperIsButton ? '0' : undefined)}
          role=${ifDefined(wrapperIsButton ? 'button' : undefined)}
          aria-label=${ifDefined(wrapperNeedsName ? this.openButtonText : undefined)}
          aria-expanded=${ifDefined(wrapperIsButton ? String(open) : undefined)}
          @click=${this.handleTriggerClick}
          @keydown=${this.handleTriggerKeydown}
        >
          <slot name="trigger" @slotchange=${this.handleTriggerSlotChange}>
            <${this.buttonEl} class="al-c-side-nav__trigger-button" variant="bare" ?hideText=${true} label=${this.openButtonText} .isExpanded=${open}>
              ${this.openButtonText}
              <${this.iconEl} slot="before" name="list"></${this.iconEl}>
            </${this.buttonEl}>
          </slot>
        </div>
        ${offCanvas
          ? html`
              <div class="al-c-side-nav__backdrop"></div>
              <${this.focusTrapEl} class="al-c-side-nav__trap" ?isActive=${open} .initialFocusEl=${open ? this.initialFocusTarget() : undefined}>${panel}</${this.focusTrapEl}>
            `
          : panel}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALSideNav.el) === undefined) {
  customElements.define(ALSideNav.el, ALSideNav);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-side-nav': ALSideNav;
  }
}
