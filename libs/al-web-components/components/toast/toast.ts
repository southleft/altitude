/* eslint-disable lit-a11y/mouse-events-have-key-events --
 * The rule wants a literal `@focus` beside `@mouseover`. This component pairs
 * `@mouseover`/`@mouseleave` with `@focusin`/`@focusout` instead, which is the
 * keyboard equivalent the rule is asking for and the ONLY form that works
 * here: focus does not bubble, so `@focus` on a non-focusable wrapper never
 * fires from the close button or a slotted action, and a keyboard user would
 * get no pause at all. The disable is file-level because an inline one cannot
 * live inside a Lit template literal.
 */
import { TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALIconClose } from '../icon/icons/close';
import { ALIconSuccess } from '../icon/icons/success';
import { ALIconInfo } from '../icon/icons/info';
import { ALIconWarningCircle } from '../icon/icons/warning-circle';
import { ALIconWarningTriangle } from '../icon/icons/warning-triangle';
import { ALProgress } from '../progress/progress';
import styles from './toast.scss';

/**
 * Boolean attribute parser: a bare attribute or any other value means true,
 * `"false"` means false, and removing the attribute means false. Lit's own
 * Boolean converter reads ANY value, `"false"` included, as true, so markup
 * such as `isActive="false"` (which the usage validator accepts) did the
 * opposite of what it says.
 */
const booleanAttribute = {
  fromAttribute(value: string | null): boolean {
    return value !== null && value.trim().toLowerCase() !== 'false';
  }
};

/**
 * A brief, non-blocking notification that confirms or reports the result of
 * something the user just did: "Changes saved", "Export failed", "3 items
 * moved". A one-line title (the default slot), an optional `description`, an
 * optional status icon (`variant`), optional actions such as Undo, and
 * optionally a close button and auto-dismissal.
 *
 * A toast is HIDDEN until it is shown: set `isActive` or call `open()`.
 * `close()`, the close button, Escape and auto-close hide it again. It renders
 * in normal flow at the full width of its container; it is not fixed to the
 * viewport and does not stack itself. For a corner stack, put toasts in an
 * `<al-layout direction="column" gap="sm">` inside a fixed-position region you
 * own.
 *
 * Do not use it for a message that must stay until the user acts on it (use
 * `<al-banner>` for page-level news, `<al-alert>` for a message tied to a
 * section or form), or for a decision the user must make before continuing
 * (use `<al-dialog>`). Do not rely on auto-close for anything the user must
 * read: hovering or focusing the toast pauses it, but a user who looks away
 * misses it.
 *
 * Accessibility: the container is `role="alert"`, an assertive live region,
 * for every variant, so screen readers interrupt to announce it when it is
 * shown. Escape closes a dismissible toast only while focus is inside it.
 *
 * @summary Transient notification that reports the result of a user action, with optional actions and auto-close.
 *
 * @slot - The toast's title: one short line, e.g. "Changes saved".
 * @slot actions - Optional actions, typically one or two small `<al-button>`s such as "Undo" or "View".
 * @slot icon - An icon that replaces the `variant` icon. Rendered in the icon position even when `variant` is unset.
 *
 * @fires {CustomEvent<{ active: true }>} onToastOpen - Fired by `open()`. Setting `isActive` directly does not fire it.
 * @fires {CustomEvent<{ active: false }>} onToastClose - Fired whenever the toast closes through `close()`: the close button, Escape, auto-close, or your own call. Setting `isActive` directly does not fire it.
 */
export class ALToast extends ALElement {
  static el = 'al-toast';

  private elementMap = register({
    elements: [
      [ALButton.el, ALButton],
      [ALIconClose.el, ALIconClose],
      [ALIconSuccess.el, ALIconSuccess],
      [ALIconInfo.el, ALIconInfo],
      [ALIconWarningCircle.el, ALIconWarningCircle],
      [ALIconWarningTriangle.el, ALIconWarningTriangle],
      [ALProgress.el, ALProgress]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconCloseEl = unsafeStatic(this.elementMap.get(ALIconClose.el));
  private iconDoneEl = unsafeStatic(this.elementMap.get(ALIconSuccess.el));
  private iconInfoEl = unsafeStatic(this.elementMap.get(ALIconInfo.el));
  private iconWarningEl = unsafeStatic(this.elementMap.get(ALIconWarningCircle.el));
  private iconWarningTriangleEl = unsafeStatic(this.elementMap.get(ALIconWarningTriangle.el));
  private progressEl = unsafeStatic(this.elementMap.get(ALProgress.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The status the toast reports, shown as a leading icon in that status's
   * colour: `info` (info circle), `success` (check circle), `warning`
   * (triangle) or `danger` (warning circle). The toast's surface does not
   * change. Unset, there is no icon.
   */
  @property()
  accessor variant: 'info' | 'success' | 'warning' | 'danger';

  /**
   * Secondary text below the title, e.g. "Spring catalog is live on the storefront."
   */
  @property()
  accessor description: string = '';

  /**
   * Shows the toast while true; hidden (`display: none`) otherwise, which is
   * the initial state. `open()` and `close()` set it and also fire the
   * open/close events; setting it directly fires nothing.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isActive: boolean;

  /**
   * Adds a close button (accessible name "Close") and lets Escape close the
   * toast while focus is inside it. It does not affect auto-close: that is
   * `autoClose` alone.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isDismissible: boolean;

  /**
   * Closes the toast `autoCloseDelay` seconds after it is shown. The countdown
   * pauses while the pointer is over the toast or focus is inside it, and
   * restarts from the full delay when they leave.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor autoClose: boolean;

  /**
   * Seconds before an `autoClose` toast closes. Defaults to 3.
   */
  @property({ type: Number })
  accessor autoCloseDelay: number = 3;

  /**
   * Shows a progress bar along the bottom that counts down the auto-close
   * delay. Only renders while `autoClose` is set and the toast is shown.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor showProgress: boolean;

  /**
   * Internal property store setTimeout() method so that we can clear timer later
   */
  private _timer: ReturnType<typeof setTimeout>;

  /**
   * Start or stop the auto-close countdown when the toast is shown or hidden.
   *
   * It used to start once, in `firstUpdated`, whether or not the toast was
   * visible: a toast created hidden and opened later never auto-closed, and its
   * hidden countdown fired a stray `onToastClose` before it was ever shown.
   */
  updated(changed: Map<string, unknown>) {
    super.updated(changed as never);
    if (changed.has('isActive') || changed.has('autoClose') || changed.has('autoCloseDelay')) {
      this.handleAutoClose();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
  }

  /**
   * (Re)start the countdown from the full delay while the toast is shown and
   * `autoClose` is set; otherwise make sure none is running.
   * @internal
   */
  handleAutoClose() {
    clearTimeout(this._timer);
    if (this.autoClose && this.isActive) {
      this._timer = setTimeout(() => this.close(), this.autoCloseDelay * 1000);
    }
  }

  /**
   * Show the toast and fire `onToastOpen`. Starts the auto-close countdown when `autoClose` is set.
   */
  public open() {
    this.isActive = true;
    this.dispatch({
      eventName: 'onToastOpen',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /**
   * Hide the toast and fire `onToastClose`.
   */
  public close() {
    this.isActive = false;
    this.dispatch({
      eventName: 'onToastClose',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /**
   * Keydown event
   * 1. If escape key is struck when the toast is active, dismiss it
   * @internal
   */
  handleKeyDown(e: KeyboardEvent) {
    if (this.isDismissible && e.code === 'Escape') {
      this.close(); /* 1 */
    }
  }

  /**
   * Mouseover event
   * 1. On mouseover of the toast, clear the timer to pause auto close
   * @internal
   */
  handleMouseOver() {
    if (this.autoClose) {
      clearTimeout(this._timer); /* 1 */
    }
  }

  /**
   * Mouseleave event
   * 1. Resume auto close with a new timeout
   * @internal
   */
  handleMouseLeave() {
    this.handleAutoClose(); /* 1 */
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-toast', {
      'al-c-toast--success': this.variant === 'success',
      'al-c-toast--warning': this.variant === 'warning',
      'al-c-toast--danger': this.variant === 'danger',
      'al-is-active': this.isActive,
      'al-is-dismissible': this.isDismissible,
      'al-has-description': this.description?.length > 0
    });

    let toastIcon;
    if (this.variant === 'info') {
      toastIcon = html`<${this.iconInfoEl}></${this.iconInfoEl}>`;
    } else if (this.variant === 'success') {
      toastIcon = html`<${this.iconDoneEl}></${this.iconDoneEl}>`;
    } else if (this.variant === 'warning') {
      toastIcon = html`<${this.iconWarningTriangleEl}></${this.iconWarningTriangleEl}>`;
    } else if (this.variant === 'danger') {
      toastIcon = html`<${this.iconWarningEl}></${this.iconWarningEl}>`;
    }

    return html`
      <div role="alert"
        class=${componentClassNames}
        @keydown=${this.handleKeyDown}
        @focusin=${this.handleMouseOver}
        @focusout=${this.handleMouseLeave}
        @mouseover=${this.handleMouseOver}
        @mouseleave=${this.handleMouseLeave}
      >
        <div class="al-c-toast__wrapper">
          ${this.variant || this.slotNotEmpty('icon') ? html`<div class="al-c-toast__icon">${this.slotNotEmpty('icon') ? html` <slot name="icon"></slot> ` : html` ${toastIcon} `}</div>` : html``}
          <div class="al-c-toast__body">
            <slot></slot>
            ${this.description ? html` <div class="al-c-toast__description">${this.description}</div> ` : html``}
          </div>
          ${this.slotNotEmpty('actions')
            ? html`
                <div class="al-c-toast__actions">
                  <slot name="actions"></slot>
                </div>
              `
            : html``}
          ${this.isDismissible
            ? html`
                <${this.buttonEl} variant="bare" class="al-c-toast__close-button" @click=${this.close} ?hideText=${true}>
                  Close
                  <${this.iconCloseEl} class="al-c-toast__icon-close" slot="before"></${this.iconCloseEl}>
                </${this.buttonEl}>
              `
            : html``}
          </div>
          ${this.autoClose && this.showProgress && this.isActive ? html`<${this.progressEl} duration=${this.autoCloseDelay} currentProgress="100" endProgress="0"></${this.progressEl}>` : html``}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALToast.el) === undefined) {
  customElements.define(ALToast.el, ALToast);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-toast': ALToast;
  }
}
