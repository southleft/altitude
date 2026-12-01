import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { state, property, queryAsync, queryAssignedElements } from 'lit/decorators.js';
import getFocusableElements from '../../directives/getFocusableElements';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import styles from './drawer.scss';
import { ALButton } from '../button/button';
import { ALIconClose } from '../icon/icons/close';
import { ALFocusTrap } from '../focus-trap/focus-trap';
import { ifDefined } from 'lit/directives/if-defined.js';

/**
 * A full-height panel that slides in from the left or right edge of the viewport for content the
 * user works with next to the page: filters for a data table, the details of a selected row,
 * navigation on a small screen. It is 320px wide by default (`width` to change) and full-screen on
 * small viewports.
 *
 * By default it is NON-modal: the panel is a `region` (named by its header), the page stays
 * usable, and focus is not trapped. With `hasBackdrop` it becomes MODAL: a dimmed backdrop covers the page,
 * the panel is a `dialog`, focus is trapped inside and the rest of the page is inert. Either way,
 * page scroll is locked while it is open, and on close focus returns to the trigger when it was
 * inside the drawer.
 *
 * Open it with a control in the `trigger` slot (which toggles it), with `open()`, or by setting
 * `isActive`. It closes on Escape, a click outside it (unless `disableBackdropClick`), the close
 * (×) button, `close()`, or clearing `isActive`. The close button is part of the header row, so
 * it only appears when `header` content is slotted; give a header-less drawer its own close
 * control.
 *
 * Do not use it for a decision the user must make before going on (`al-dialog`), for a few
 * actions or a hint anchored to a control (`al-popover`, `al-tooltip`), or for an action search
 * (`al-command-palette`).
 *
 * @summary Edge-anchored side panel: non-modal region by default, modal with `hasBackdrop`.
 *
 * @slot - The drawer body.
 * @slot header - The drawer's title row. It names the drawer (`aria-labelledby`) and carries the close (×) button.
 * @slot footer - Actions below the body, such as "Apply filters".
 * @slot trigger - Optional control that toggles the drawer when activated. A non-focusable trigger is given its own tab stop (as a button) and toggles on Enter or Space.
 *
 * @fires {CustomEvent<{ active: boolean }>} onDrawerOpen - Fired when the drawer opens, by any means (trigger, `open()` or setting `isActive`). `active` is always `true`.
 * @fires {CustomEvent<{ active: boolean }>} onDrawerClose - Fired when the drawer closes, by any means (close button, Escape, outside click, the trigger, `close()` or clearing `isActive`). `active` is always `false`.
 * @fires {CustomEvent<{ active: boolean }>} onDrawerCloseButton - Fired, after `onDrawerClose`, only when the close (×) button was used. Listen to `onDrawerClose` to catch every close path.
 *
 * @cssproperty --al-drawer-container-width - Width of the panel. Defaults to `320px` (the full viewport on small screens). The `width` property sets it for you.
 * @cssproperty --al-drawer-trigger-width - Width of the trigger wrapper. Defaults to `max-content`.
 * @cssproperty --al-drawer-trigger-z-index - Stacking order of the trigger wrapper. Defaults to `0`.
 */
export class ALDrawer extends ALElement {
  static el = 'al-drawer';

  private elementMap = register({
    elements: [
      [ALButton.el, ALButton],
      [ALIconClose.el, ALIconClose],
      [ALFocusTrap.el, ALFocusTrap]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconCloseEl = unsafeStatic(this.elementMap.get(ALIconClose.el));
  private focusTrapEl = unsafeStatic(this.elementMap.get(ALFocusTrap.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The viewport edge the drawer slides in from: `left` or `right`.
   * @default 'left'
   */
  @property()
  accessor position: 'left' | 'right';

  /**
   * Deprecated alias for `position="right"`, kept so existing markup keeps working; `position`
   * wins when both are set.
   *
   * @deprecated Use `position`. `alignment` was a third spelling of the placement axis.
   */
  @property()
  accessor alignment: 'right';

  /**
   * Width of the panel in pixels, applied through `--al-drawer-container-width`. Omit it for the
   * default 320px. Small screens always get the full viewport width.
   */
  @property({ type: Number })
  accessor width: number;

  /**
   * Makes the drawer modal: a dimmed backdrop covers the page, the panel becomes a `dialog`, focus
   * is trapped inside it and the rest of the page is inert while it is open.
   */
  @property({ type: Boolean })
  accessor hasBackdrop: boolean;

  /**
   * Whether the drawer is open. Setting it opens or closes the drawer exactly as `open()` /
   * `close()` do: the inert page (with a backdrop), focus restore, scroll lock and the open/close
   * events all follow.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * The id given to the header row, which the panel's `aria-labelledby` points at. Generated
   * automatically.
   * @internal
   */
  @property()
  accessor ariaLabelledBy: string;

  /**
   * Keeps the drawer open when the user clicks outside it (on the backdrop, or anywhere on the page
   * when there is none). Escape and the close button still close it.
   */
  @property({ type: Boolean })
  accessor disableBackdropClick: boolean;

  /**
   * Accessible name of the close (×) button in the header. Translate it with the rest of the page.
   */
  @property()
  accessor closeButtonText: string = 'Close';

  /**
   * @internal
   */
  @queryAsync('.al-c-drawer__close-button')
  accessor closeButton: any;

  /**
   * @internal
   */
  @queryAssignedElements({ slot: 'trigger' })
  accessor drawerTrigger: any[];

  /**
   * The focusable element inside the slotted trigger component.
   * @internal
   */
  get drawerTriggerButton(): any {
    if (this.drawerTrigger?.[0] && this.drawerTrigger[0].shadowRoot) {
      return this.drawerTrigger[0].shadowRoot.querySelector('*');
    }
  }

  /** The element that had focus when the drawer opened (the focus-restore fallback). */
  private previouslyFocused: HTMLElement | null = null;

  /**
   * Whether the open side effects (inert page, captured focus, open event) are currently applied:
   * once per open, whichever path (`open()`, the trigger, or setting `isActive`) opened it.
   */
  private isOpenApplied = false;

  /** Whether `--al-drawer-container-width` was set by `width` (so only ours is removed). */
  private appliedWidth = false;

  /** The edge actually used: `position` first, then the deprecated `alignment`. */
  private get resolvedPosition(): 'left' | 'right' {
    if (this.position === 'left' || this.position === 'right') return this.position;
    return this.alignment === 'right' ? 'right' : 'left';
  }

  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.ariaLabelledBy = this.ariaLabelledBy || nanoid();
    globalThis.addEventListener('mousedown', this.handleOnClickOutside, false);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    globalThis.removeEventListener('mousedown', this.handleOnClickOutside, false);
    /* Never leave the page inert or scroll-locked behind a removed drawer. */
    this.setOutsideInert(false);
    if (this.isOpenApplied) {
      this.isOpenApplied = false;
      document.querySelector('body')?.style.removeProperty('overflow');
    }
  }

  /**
   * A11y — true when the slotted trigger contains its own focusable control, in
   * which case the trigger wrapper must not add a second tab stop.
   * @internal
   */
  @state()
  accessor triggerHasOwnFocusable: boolean = false;

  /**
   * A11y — decide whether the trigger wrapper needs its own tab stop.
   *
   * The wrapper is a plain `<div>` carrying `@click`. When the consumer slots a
   * control that is already focusable (`<al-button slot="trigger">`) the click
   * a keyboard press produces bubbles up to it and everything works. When they
   * slot something inert (`<span slot="trigger">`) there was NO keyboard path
   * at all — measured before this fix: the wrapper was not tabbable and Enter
   * did nothing, so the component could not be opened without a mouse (WCAG
   * 2.1.1). al-tooltip already solved this; the same shape is used here.
   */
  private syncTriggerFocusability() {
    const slotted = Array.from(this.querySelectorAll('[slot="trigger"]'));
    this.triggerHasOwnFocusable = slotted.some((el) => getFocusableElements(el).length > 0);
  }

  /** A11y — Enter/Space on the wrapper, for the inert-trigger case above. */
  private handleTriggerKeydown(e: KeyboardEvent) {
    if (this.triggerHasOwnFocusable) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      this.toggleActive();
    }
  }

  async firstUpdated() {
    await this.updateComplete;
    this.syncTriggerFocusability();
    await this.updateComplete;
    this.setAria();
  }

  /**
   * Runs the open/close side effects for a direct `isActive` change, applies `width`, keeps the
   * trigger's expanded state in step and locks page scroll while open.
   */
  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);
    if (changedProperties.has('isActive')) {
      if (this.isActive && !this.isOpenApplied) {
        this.applyOpen();
      } else if (!this.isActive && this.isOpenApplied) {
        this.applyClose();
      }
    }
    if (changedProperties.has('width')) {
      this.setWidth();
    }
    this.setAria();
    this.setBodyOverflow();
  }

  /**
   * Reports the open state on the trigger. An Altitude control (al-button) gets `isExpanded`; a
   * native focusable control gets `aria-expanded`. (A non-focusable trigger's wrapper carries
   * `aria-expanded` itself, in the template.) This used to set `isExpanded` on the element
   * inside the trigger's shadow root, which does nothing, so `aria-expanded` was never set.
   * @internal
   */
  setAria() {
    const trigger = this.drawerTrigger?.[0] as any;
    if (!trigger) return;
    const expanded = this.isActive === true;
    if ('isExpanded' in trigger) {
      trigger.isExpanded = expanded;
      return;
    }
    const focusable = getFocusableElements(trigger)[0];
    if (focusable && focusable.getRootNode() === trigger.getRootNode()) {
      focusable.setAttribute('aria-expanded', String(expanded));
    }
  }

  /**
   * Applies `width` through `--al-drawer-container-width`, and removes it again when `width` is
   * cleared (only if this component set it).
   * @internal
   */
  setWidth() {
    if (this.width) {
      this.style.setProperty('--al-drawer-container-width', this.width.toString() + 'px');
      this.appliedWidth = true;
    } else if (this.appliedWidth) {
      this.style.removeProperty('--al-drawer-container-width');
      this.appliedWidth = false;
    }
  }

  /**
   * Locks page scroll while the drawer is open.
   * @internal
   */
  setBodyOverflow() {
    const body = document.querySelector('body');
    if (this.isActive) {
      body.style.overflow = 'hidden';
    } else {
      body.style.removeProperty('overflow');
    }
  }

  /**
   * Closes the drawer on a press outside it, unless `disableBackdropClick` is set. (The flag used
   * to be ignored: the drawer closed regardless.)
   * @internal
   */
  handleOnClickOutside(e: MouseEvent) {
    if (this.isActive && !this.disableBackdropClick) {
      const didClickInside = e.composedPath().includes(this.shadowRoot.host);
      if (!didClickInside) {
        this.close();
      }
    }
  }

  /**
   * Enter on a slotted trigger toggles the drawer; Escape inside the drawer closes it.
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    const { target } = e as any;
    if (this.slotNotEmpty('trigger') && target.matches('[slot="trigger"]') && e.code === 'Enter') {
      e.preventDefault();
      this.toggleActive();
    }
    if (this.isActive === true && e.code === 'Escape') {
      this.close();
    }
  }

  /**
   * Closes the drawer, then fires `onDrawerCloseButton`.
   * @internal
   */
  handleOnCloseButton() {
    this.close();
    this.dispatch({
      eventName: 'onDrawerCloseButton',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /** Opens the drawer when it is closed and closes it when it is open (what the trigger does). */
  public toggleActive() {
    if (this.isActive) {
      this.close();
    } else {
      this.open();
    }
  }

  /** Opens the drawer and fires `onDrawerOpen`. With `hasBackdrop` the rest of the page becomes inert. */
  public open() {
    this.isActive = true;
    this.applyOpen();
  }

  /**
   * Closes the drawer and fires `onDrawerClose`. If focus was inside the drawer it returns to the
   * trigger, or to whatever had focus when the drawer opened.
   */
  public close() {
    this.isActive = false;
    this.applyClose();
  }

  /** Open side effects, applied once per open whichever path opened the drawer. */
  private applyOpen() {
    if (this.isOpenApplied) return;
    this.isOpenApplied = true;
    this.previouslyFocused = this.getActiveElement();
    /* A backdrop drawer is modal: nothing behind it should be reachable. */
    if (this.hasBackdrop === true) {
      this.setOutsideInert(true);
    }
    this.dispatch({
      eventName: 'onDrawerOpen',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /** Close side effects, undone once per close whichever path closed the drawer. */
  private applyClose() {
    if (!this.isOpenApplied) return;
    this.isOpenApplied = false;
    this.setOutsideInert(false);
    /*
     * Return focus only when it was inside the drawer (or has been lost to <body>): the drawer is
     * about to become inert, and a focused element inside it would drop focus to <body>. A
     * non-modal drawer closed while the user works elsewhere on the page must not steal focus.
     * The target is the trigger's focusable control (a plain <button> trigger has no shadow root,
     * which is why the old `drawerTriggerButton`-only lookup dropped focus for it), then the
     * trigger wrapper's own tab stop, then whatever had focus when the drawer opened.
     */
    const active = document.activeElement;
    const focusWasInside = !active || active === document.body || this.matches(':focus-within');
    if (focusWasInside) {
      const target = this.focusRestoreTarget();
      if (target && typeof target.focus === 'function') {
        setTimeout(() => target.focus(), 1);
      }
    }
    this.dispatch({
      eventName: 'onDrawerClose',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /** Where focus goes back to on close. */
  private focusRestoreTarget(): HTMLElement | null {
    const trigger = this.drawerTrigger?.[0] as HTMLElement | undefined;
    if (trigger) {
      const inner = getFocusableElements(trigger)[0];
      if (inner) return inner;
      const wrapper = this.shadowRoot?.querySelector<HTMLElement>('.al-c-drawer__trigger');
      if (wrapper?.hasAttribute('tabindex')) return wrapper;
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

  render() {
    const componentClassName = this.componentClassNames('al-c-drawer', {
      'al-c-drawer--right': this.resolvedPosition === 'right',
      'al-c-drawer--backdrop': this.hasBackdrop,
      'al-is-active': this.isActive
    });

    /**
     * A11y — a drawer with a backdrop *is* a modal: it covers the page and the
     * user must dismiss it. It used to render `role="region"` with no
     * `aria-modal` and no focus trap, so Tab walked straight out behind the
     * backdrop. Without a backdrop it stays a plain `region` (a side panel),
     * which is the honest description of a non-blocking surface.
     */
    const isModal = this.hasBackdrop === true;
    /* A wrapper that takes its own tab stop (inert trigger) is the button, so it says so. */
    const wrapperIsButton = !this.triggerHasOwnFocusable;

    const container = html`
        <div
          class="al-c-drawer__container"
          role=${isModal ? 'dialog' : 'region'}
          aria-modal=${ifDefined(isModal ? (this.isActive ? 'true' : 'false') : undefined)}
          aria-labelledby=${ifDefined(this.slotNotEmpty('header') ? this.ariaLabelledBy : undefined)}
          aria-hidden=${this.isActive ? false : true}
          ?inert=${!this.isActive}
        >
        ${this.slotNotEmpty('header') &&
          html`
            <div class="al-c-drawer__header">
              <div class="al-c-drawer__header-content" id=${this.ariaLabelledBy}>
                <slot name="header"></slot>
              </div>
              <${this.buttonEl} variant="bare" ?hideText=${true} class="al-c-drawer__close-button" @click=${this.handleOnCloseButton}>
                ${this.closeButtonText}
                <${this.iconCloseEl} slot="after"></${this.iconCloseEl}>
              </${this.buttonEl}>
            </div>
          `}
          <div class="al-c-drawer__body">
            <slot></slot>
          </div>
          ${this.slotNotEmpty('footer') &&
          html`
            <div class="al-c-drawer__footer">
              <slot name="footer"></slot>
            </div>
          `}
        </div>`;

    return html`
      <div class="${componentClassName}" @keydown=${this.handleOnKeydown}>
      ${this.slotNotEmpty('trigger') &&
        html`
          <div
            class="al-c-drawer__trigger"
            tabindex=${ifDefined(wrapperIsButton ? '0' : undefined)}
            role=${ifDefined(wrapperIsButton ? 'button' : undefined)}
            aria-expanded=${ifDefined(wrapperIsButton ? String(this.isActive === true) : undefined)}
            @click=${this.toggleActive}
            @keydown=${this.handleTriggerKeydown}
          >
            <slot name="trigger"></slot>
          </div>
        `}
        ${isModal
          ? html`<${this.focusTrapEl} ?isActive=${this.isActive}>${container}</${this.focusTrapEl}>`
          : container}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDrawer.el) === undefined) {
  customElements.define(ALDrawer.el, ALDrawer);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-drawer': ALDrawer;
  }
}
