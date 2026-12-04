import { PropertyValues, TemplateResult, nothing, unsafeCSS } from 'lit';
import { state, property, query, queryAsync, queryAssignedElements } from 'lit/decorators.js';
import getFocusableElements from '../../directives/getFocusableElements';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALHeading } from '../heading/heading';
import { ALIconClose } from '../icon/icons/close';
import { ALFocusTrap } from '../focus-trap/focus-trap';
import { DialogController } from '../../controllers/dialog';
import styles from './dialog.scss';

/**
 * A modal panel centred over the page for a focused task or decision that must be finished or
 * dismissed before the user goes on: confirming a destructive action, editing a record, a short
 * form. While it is open the rest of the page is inert, focus is trapped inside, and page scroll
 * is locked; on close, focus returns to the control that opened it (or to whatever had focus).
 *
 * Open it with a control in the `trigger` slot, with `open()`, or by setting `isActive` (the
 * same side effects and events follow every path). It closes on its close (×) button, Escape, a
 * click outside the panel (unless `disableClickOutside`), `close()`, or clearing `isActive`. Give
 * it a `heading` (or `header` content): that is its accessible name. Put the actions in the
 * `footer`, typically an `<al-layout direction="row" justify="end">` of buttons.
 *
 * Do not use it for supporting content the user works alongside (`al-drawer`), for a hint or a
 * few actions anchored to a control (`al-tooltip`, `al-popover`), for a message on the page
 * (`al-alert`, `al-banner`), for feedback that dismisses itself (`al-toast`), or for an action
 * search (`al-command-palette`).
 *
 * @summary Modal dialog with focus trap, inert page, Escape/outside-click dismissal and focus restore.
 *
 * @slot - The dialog body.
 * @slot trigger - Optional control that opens the dialog when activated, such as `<al-button>Delete…</al-button>`. A non-focusable trigger is given its own tab stop (as a button) and opens on Enter or Space.
 * @slot header - Content for the header row, shown with (after) or instead of `heading`. It is part of the dialog's accessible name.
 * @slot footer - The dialog's actions, below the body.
 *
 * @fires {CustomEvent<{ active: boolean; item: HTMLElement }>} onDialogOpen - Fired when the dialog opens, by any means (trigger, `open()` or setting `isActive`). `active` is `true`; `item` is the dialog element.
 * @fires {CustomEvent<{ active: boolean; item: HTMLElement }>} onDialogClose - Fired when the dialog closes, by any means (close button, Escape, outside click, `close()` or clearing `isActive`). `active` is `false`; `item` is the dialog element.
 * @fires {CustomEvent<{ active: boolean; item: HTMLElement; originalEvent: MouseEvent }>} onDialogCloseButton - Fired, after `onDialogClose`, only when the close (×) button was used. Listen to `onDialogClose` to catch every close path.
 *
 * @cssproperty --al-dialog-container-width - Width of the dialog panel. Defaults to the content width, at least `--al-semantic-size-max-width-sm` and at most `--al-semantic-size-max-width-md`. The `width` property sets it for you.
 * @cssproperty --al-dialog-width - Width of the component's own box in the page flow, which holds the trigger. Defaults to `max-content`.
 * @cssproperty --al-dialog-trigger-width - Width of the trigger wrapper. Defaults to `max-content`.
 * @cssproperty --al-dialog-trigger-z-index - Stacking order of the trigger wrapper. Defaults to `0`.
 */
export class ALDialog extends ALElement {
  static el = 'al-dialog';

  /**
   * T5.1 — headless DialogController consumed for ESC + click-outside.
   * The host still owns open()/close() so the public event detail
   * (`item: this`) is preserved.
   * @internal
   */
  protected dialogCtrl = new DialogController(this, {
    closeOnEscape: true,
    closeOnClickOutside: false, // host owns this via handleOnClickOutside
    onRequestClose: () => this.close(),
  });

  private elementMap = register({
    elements: [
      [ALHeading.el, ALHeading],
      [ALButton.el, ALButton],
      [ALIconClose.el, ALIconClose],
      [ALFocusTrap.el, ALFocusTrap]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private headingEl = unsafeStatic(this.elementMap.get(ALHeading.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconCloseEl = unsafeStatic(this.elementMap.get(ALIconClose.el));
  private focusTrapEl = unsafeStatic(this.elementMap.get(ALFocusTrap.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The dialog's title, shown in the header (as an `<h1>`) and used as its accessible name. Set it,
   * or slot `header` content: without either the dialog has no accessible name.
   */
  @property()
  accessor heading: string;

  /**
   * Whether the dialog is open. Setting it opens or closes the dialog exactly as `open()` /
   * `close()` do: the inert page, focus trap and restore, scroll lock and the open/close events
   * all follow.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * The id given to the dialog's title row, which the panel's `aria-labelledby` points at.
   * Generated automatically.
   * @internal
   */
  @property()
  accessor ariaLabelledBy: string;

  /**
   * Keeps the dialog open when the user clicks outside it. Set it when closing by accident would
   * lose work, such as a form; Escape and the close button still close it.
   */
  @property({ type: Boolean })
  accessor disableClickOutside: boolean;

  /**
   * Width of the dialog panel in pixels, applied through `--al-dialog-container-width`. Omit it
   * to size the panel to its content (between the small and medium layout widths).
   */
  @property({ type: Number })
  accessor width: number;

  /**
   * Milliseconds to wait after opening before the focus trap moves focus into the dialog, matching
   * the open transition. Lower it if you shorten the transition.
   */
  @property({ type: Number })
  accessor transitionDelay: number = 400;

  /**
   * Accessible name of the close (×) button in the header. Translate it with the rest of the page.
   */
  @property()
  accessor closeButtonText: string = 'Close';

  /**
   * @internal
   */
  @query('.al-c-dialog__container')
  accessor dialogContainer: HTMLElement;

  /**
   * @internal
   */
  @queryAsync('.al-c-dialog__title > al-heading')
  accessor dialogHeading: any;

  /**
   * @internal
   */
  @queryAsync('.al-c-dialog__close-button')
  accessor closeButton: any;

  /**
   * @internal
   */
  @queryAssignedElements({ slot: 'trigger' })
  accessor slottedTrigger: any[];

  /**
   * The control that opened the dialog when it is not in the `trigger` slot. `open(event)` sets it
   * from the event's target; focus returns to it on close and its `isExpanded` follows the open
   * state. Set it as a property (it has no attribute). Opening by setting `isActive` keeps a trigger
   * you set, and falls back to the slotted trigger only when none is set.
   */
  @property({ attribute: false })
  accessor dialogTrigger: any;

  /**
   * The element that had focus when the dialog was opened.
   * - Used as the last-resort focus-restore target on close (WCAG 2.4.3)
   */
  private previouslyFocused: HTMLElement | null = null;

  /**
   * Whether the open side effects (inert page, captured focus, open event) are currently applied.
   * They are applied and undone exactly once per open, whether `open()`/`close()` or a direct
   * `isActive` change triggered them; setting `isActive` used to skip them all, and a dialog
   * opened with `open()` and closed by setting `isActive = false` left the page inert.
   */
  private isOpenApplied = false;

  /** Whether `--al-dialog-container-width` was set by `width` (so only ours is removed). */
  private appliedWidth = false;

  /**
   * The focusable element inside a trigger component (for example an al-button's inner button).
   * @internal
   */
  get dialogTriggerButton(): any {
    if (this.dialogTrigger && this.dialogTrigger.shadowRoot) {
      return this.dialogTrigger.shadowRoot.querySelector('*');
    }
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
    /* Never leave the page inert or scroll-locked behind a removed dialog. */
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
      this.open();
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
        /* Opened by setting the property: there is no event to read a trigger from, so fall back
           to the slotted trigger ONLY when none is set. A controlled dialog (React
           `<ALDialog isActive dialogTrigger={ref}>`, or `dlg.dialogTrigger = btn; dlg.isActive =
           true`) sets its trigger as a property; overwriting it dropped the trigger's isExpanded
           and sent focus to <body> on close. */
        this.dialogTrigger ??= this.slottedTrigger?.[0] ?? null;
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
   * Mirrors the open state onto the trigger's `isExpanded`.
   * @internal
   */
  setAria() {
    if (this.dialogTrigger && typeof this.dialogTrigger === 'object') {
      this.dialogTrigger.isExpanded = this.isActive || false;
    }
  }

  /**
   * Applies `width` through `--al-dialog-container-width`, and removes it again when `width` is
   * cleared (only if this component set it).
   * @internal
   */
  setWidth() {
    if (this.width) {
      this.style.setProperty('--al-dialog-container-width', this.width.toString() + 'px');
      this.appliedWidth = true;
    } else if (this.appliedWidth) {
      this.style.removeProperty('--al-dialog-container-width');
      this.appliedWidth = false;
    }
  }

  /**
   * Locks page scroll while the dialog is open.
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
   * Closes the dialog on a press outside the panel, unless `disableClickOutside` is set.
   * @internal
   */
  handleOnClickOutside(e: MouseEvent) {
    if (this.isActive && !this.disableClickOutside) {
      const didClickInside = e.composedPath().includes(this.dialogContainer);
      if (!didClickInside) {
        this.close(e);
      }
    }
  }

  /**
   * Escape inside the dialog closes it. (The DialogController also listens for Escape at the
   * document level; whichever runs first closes the dialog and the other finds it closed.)
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    if (this.isActive === true && e.code === 'Escape') {
      this.close(e);
    }
  }

  /**
   * Closes the dialog, then fires `onDialogCloseButton`.
   * @internal
   */
  handleOnCloseButton(e: MouseEvent) {
    this.close(e);
    this.dispatch({
      e,
      eventName: 'onDialogCloseButton',
      detailObj: {
        active: this.isActive,
        item: this
      }
    });
  }

  /**
   * Opens the dialog and fires `onDialogOpen`. Pass the click event when opening it from your own
   * button (`open(event)`), so focus returns to that button on close; otherwise focus returns to
   * the slotted trigger or to whatever had focus.
   */
  public open(e?: MouseEvent) {
    this.dialogTrigger = e?.target || this.slottedTrigger?.[0] || null;
    this.isActive = true;
    this.applyOpen();
  }

  /**
   * Closes the dialog, returns focus to its trigger (or to whatever had focus when it opened) and
   * fires `onDialogClose`. The optional event argument is accepted for symmetry with `open()`.
   */
  public close(_e?: MouseEvent | KeyboardEvent) {
    this.isActive = false;
    this.applyClose();
  }

  /** Open side effects, applied once per open whichever path opened the dialog. */
  private applyOpen() {
    if (this.isOpenApplied) return;
    this.isOpenApplied = true;
    /* Capture what had focus *before* the dialog takes it, so close() can always put it back
       even when the dialog was opened programmatically with no event and no slotted trigger. */
    this.previouslyFocused = this.getActiveElement();
    /* The rest of the page is inert for as long as the dialog is open. */
    this.setOutsideInert(true);
    this.dispatch({
      eventName: 'onDialogOpen',
      detailObj: {
        active: this.isActive,
        item: this
      }
    });
  }

  /** Close side effects, undone once per close whichever path closed the dialog. */
  private applyClose() {
    if (!this.isOpenApplied) return;
    this.isOpenApplied = false;
    this.setOutsideInert(false);
    /* WCAG 2.4.3: focus must return to the invoking control on *every* close path. This used to
       be gated on `e?.detail === 0` (a "was this a keyboard event?" heuristic), so closing by
       click, by backdrop, or by calling close() programmatically dropped focus to <body>. */
    this.sendFocusToTrigger();
    this.dispatch({
      eventName: 'onDialogClose',
      detailObj: {
        active: this.isActive,
        item: this
      }
    });
  }

  /**
   * Returns focus to the focusable element inside the trigger, the trigger itself, or whatever had
   * focus when the dialog opened, in that order.
   * @internal
   */
  sendFocusToTrigger() {
    /* Prefer the focusable element inside the trigger component, then the trigger element itself
       (a plain <button> has no shadow root, so the old `dialogTriggerButton` getter returned
       undefined and focus was dropped), then whatever had focus before the dialog opened. */
    const target: HTMLElement =
      this.dialogTriggerButton ||
      (this.dialogTrigger as HTMLElement) ||
      this.previouslyFocused;

    if (target && typeof target.focus === 'function') {
      setTimeout(() => {
        target.focus();
      }, 1);
    }
  }

  /**
   * The deepest active element, following shadow roots.
   */
  private getActiveElement(): HTMLElement | null {
    let active = document.activeElement as HTMLElement | null;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement as HTMLElement;
    }
    return active;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-dialog', {
      'al-is-active': this.isActive === true
    });

    /* Point aria-labelledby only at a title row that exists: a dangling IDREF names nothing. */
    const hasTitle = this.slotNotEmpty('header') === true || Boolean(this.heading);

    return html`
      <div class="${componentClassNames}" @keydown=${this.handleOnKeydown}>
        ${
          this.slotNotEmpty('trigger') &&
          html`
            <div
            class="al-c-dialog__trigger"
            tabindex=${ifDefined(this.triggerHasOwnFocusable ? undefined : '0')}
            role=${ifDefined(this.triggerHasOwnFocusable ? undefined : 'button')}
            @click=${this.open}
            @keydown=${this.handleTriggerKeydown}
          >
              <slot name="trigger"></slot>
            </div>
          `
        }
        <${this.focusTrapEl} .transitionDelay=${this.transitionDelay} ?isActive=${this.isActive}>
          <div
            class="al-c-dialog__container"
            role="dialog"
            aria-labelledby=${ifDefined(hasTitle ? this.ariaLabelledBy : undefined)}
            aria-modal=${this.isActive ? 'true' : 'false'}
            ?inert=${!this.isActive}
          >
            <div class="al-c-dialog__header">
              ${
                hasTitle
                  ? html`
                      <div class="al-c-dialog__title" id=${this.ariaLabelledBy}>
                        ${this.heading &&
                        html`
                        <${this.headingEl} tagName="h1">${this.heading}</${this.headingEl}>
                      `}
                        <slot name="header"></slot>
                      </div>
                    `
                  : nothing
              }
              <${this.buttonEl} class="al-c-dialog__close-button" variant="bare" ?hideText=${true} @click=${this.handleOnCloseButton}>
                ${this.closeButtonText}
                <${this.iconCloseEl} class="al-c-dialog__icon-close" slot="after"></${this.iconCloseEl}>
              </${this.buttonEl}>
            </div>
            <div class="al-c-dialog__body">
              <slot></slot>
            </div>
            ${
              this.slotNotEmpty('footer') &&
              html`
                <div class="al-c-dialog__footer">
                  <slot name="footer"></slot>
                </div>
              `
            }
          </div>
        </${this.focusTrapEl}>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDialog.el) === undefined) {
  customElements.define(ALDialog.el, ALDialog);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-dialog': ALDialog;
  }
}
