/* eslint-disable lit-a11y/mouse-events-have-key-events --
 * The rule wants a literal `@focus` beside `@mouseover`. This component pairs
 * `@mouseover`/`@mouseleave` with `@focusin`/`@focusout` instead, which is the
 * keyboard equivalent the rule is asking for and the ONLY form that works
 * here: focus does not bubble, so `@focus` on a non-focusable wrapper never
 * fires from the close button or a slotted action, and a keyboard user would
 * get no pause at all. The disable is file-level because an inline one cannot
 * live inside a Lit template literal.
 */
import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALIconSuccess } from '../icon/icons/success';
import { ALIconInfo } from '../icon/icons/info';
import { ALIconWarningCircle } from '../icon/icons/warning-circle';
import { ALIconWarningTriangle } from '../icon/icons/warning-triangle';
import { ALIconClose } from '../icon/icons/close';
import { ALButton } from '../button/button';
import styles from './alert.scss';

/**
 * Attribute parser for `isActive`.
 *
 * The plain Boolean converter treats ANY attribute value as true, so
 * `isActive="false"` showed the alert. Here `"false"` hides it, a bare
 * attribute or any other value shows it, and removing the attribute hides it
 * (so a Lit `?isActive=${open}` binding that flips to false still closes it).
 */
const activeConverter = {
  fromAttribute(value: string | null): boolean {
    return value !== null && value.trim().toLowerCase() !== 'false';
  }
};

/**
 * An inline, in-flow message about the state of the page or a section, such as "3 items are low on
 * stock" or "Your changes could not be saved", with an optional heading, action and close button.
 *
 * It renders as soon as it is on the page: an unset `isActive` counts as shown, and only `false` (the
 * property, or `isActive="false"`) hides it. Tone comes from `variant`: info (the default), success,
 * warning or danger, each with its own icon and tinted surface.
 *
 * When not to use it:
 * - A page-wide announcement bar above the layout: use `al-banner`.
 * - Brief feedback after an action that should disappear on its own: use `al-toast`.
 * - Anything that must stop the user until they respond: use `al-dialog`.
 * - A short status label on a row or a card: use `al-badge`.
 *
 * Accessibility: the surface is `role="alert"`, an assertive live region, so a screen reader announces
 * it when it appears or its text changes. Keep it for messages that deserve the interruption. The
 * close button is a real button named by `closeLabel`. With `autoClose`, hovering or focusing the
 * alert pauses the countdown.
 *
 * @summary Inline status message (info, success, warning, danger) with optional heading, action and close button.
 *
 * @slot - The message text, shown under the `heading`.
 * @slot action - An optional action, typically an `<al-button size="sm">`, shown at the end of the alert.
 * @slot icon - Replaces the variant's default icon.
 *
 * @fires {CustomEvent<{ active: boolean }>} open - Fired when `open()` shows the alert. `detail.active` is `true`. Unprefixed, unlike the rest of the library; the name is kept for compatibility.
 * @fires {CustomEvent<{ active: boolean }>} close - Fired when the alert closes through the close button, `autoClose` or `close()`. `detail.active` is `false`. Unprefixed, unlike the rest of the library.
 */
export class ALAlert extends ALElement {
  static el = 'al-alert';

  private elementMap = register({
    elements: [
      [ALIconSuccess.el, ALIconSuccess],
      [ALIconInfo.el, ALIconInfo],
      [ALIconWarningCircle.el, ALIconWarningCircle],
      [ALIconWarningTriangle.el, ALIconWarningTriangle],
      [ALIconClose.el, ALIconClose],
      [ALButton.el, ALButton]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private iconDoneEl = unsafeStatic(this.elementMap.get(ALIconSuccess.el));
  private iconInfoEl = unsafeStatic(this.elementMap.get(ALIconInfo.el));
  private iconWarningEl = unsafeStatic(this.elementMap.get(ALIconWarningCircle.el));
  private iconWarningTriangleEl = unsafeStatic(this.elementMap.get(ALIconWarningTriangle.el));
  private iconCloseEl = unsafeStatic(this.elementMap.get(ALIconClose.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Tone of the alert: info (the default), success, warning or danger.
   *
   * - **info** renders the informative treatment (info icon on the neutral surface), and is what an
   *   omitted `variant` renders — named so the default is expressible
   * - **success** renders a success state: success icon on a success-tinted surface
   * - **warning** renders a warning state: warning icon on a warning-tinted surface
   * - **danger** renders an error state: danger icon on a danger-tinted surface
   */
  @property()
  accessor variant: 'info' | 'success' | 'warning' | 'danger';

  /**
   * Bold heading line shown above the message.
   */
  @property()
  accessor heading: string;

  /**
   * Bold heading line shown above the message.
   *
   * @deprecated Use `heading`. As an attribute, `title` is also the native HTML tooltip, so the
   * heading text pops up when the pointer rests anywhere on the alert. Still rendered when
   * `heading` is not set.
   */
  @property()
  accessor title: string;

  /**
   * Whether the alert is shown; unset (the default) shows it and `false` hides it.
   *
   * Set it to `false` (property, or the attribute `isActive="false"`) to keep an alert hidden until
   * `open()` shows it. Removing a previously set attribute also hides it. Setting the property does
   * not fire `open`/`close`; `open()` and `close()` do.
   */
  @property({ converter: activeConverter })
  accessor isActive: boolean;

  /**
   * Closes the alert by itself `autoCloseDelay` seconds after it is shown.
   *
   * The countdown starts whenever the alert becomes visible (on first render or through `open()`) and
   * pauses while the pointer is over the alert or focus is inside it.
   */
  @property({ type: Boolean })
  accessor autoClose: boolean = false;

  /**
   * Seconds an auto-closing alert stays visible; used only with `autoClose`.
   */
  @property({ type: Number })
  accessor autoCloseDelay: number = 3;

  /**
   * Shows a close button that hides the alert and fires `close`.
   */
  @property({ type: Boolean })
  accessor isDismissible: boolean;

  /**
   * Accessible name of the close button shown by `isDismissible`.
   */
  @property()
  accessor closeLabel: string = 'Close';

  /**
   * Internal property store setTimeout() method so that we can clear timer later
   */
  private _timer: ReturnType<typeof setTimeout>;

  /** Shown unless `isActive` is explicitly false. */
  private get isShown(): boolean {
    return this.isActive !== false;
  }

  /**
   * Arm, re-arm or cancel the auto-close countdown whenever visibility or the
   * auto-close settings change. The timer used to start only in
   * `firstUpdated`, so an alert opened later never closed by itself, and an
   * initially hidden auto-close alert fired `close` while still hidden.
   */
  updated(changed: PropertyValues<this>) {
    if (changed.has('isActive') || changed.has('autoClose') || changed.has('autoCloseDelay')) {
      if (this.isShown) {
        this.handleAutoClose();
      } else {
        clearTimeout(this._timer);
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
  }

  /**
   * Mouseover event
   * 1. On mouseover of the alert, clear the timer to pause auto close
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

  /**
   * Auto close
   * 1. Automatically close the alert after delay time, only while it is shown
   *    (a focusout from the close button used to re-arm the timer on a hidden
   *    alert and fire a second `close`)
   * @internal
   */
  handleAutoClose() {
    clearTimeout(this._timer);
    if (this.autoClose && this.isShown) {
      this._timer = setTimeout(() => {
        this.close();
      }, this.autoCloseDelay * 1000);
    }
  }

  /**
   * Hides the alert and fires `close` with `{ active: false }`.
   */
  public close() {
    clearTimeout(this._timer);
    this.isActive = false;

    this.dispatch({
      eventName: 'close',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /**
   * Shows the alert, restarts any `autoClose` countdown and fires `open` with `{ active: true }`.
   */
  public open() {
    this.isActive = true;
    // Restart the countdown even when the alert was already showing.
    this.handleAutoClose();

    this.dispatch({
      eventName: 'open',
      detailObj: {
        active: this.isActive
      }
    });
  }

  render() {
    const heading = this.heading || this.title;
    const componentClassNames = this.componentClassNames('al-c-alert', {
      'al-c-alert--success': this.variant === 'success',
      'al-c-alert--warning': this.variant === 'warning',
      'al-c-alert--danger': this.variant === 'danger',
      'al-is-active': this.isShown,
      'al-has-title': !!heading
    });

    let alertIcon = html`<${this.iconInfoEl}></${this.iconInfoEl}>`;

    if (this.variant === 'success') {
      alertIcon = html`<${this.iconDoneEl}></${this.iconDoneEl}>`;
    } else if (this.variant === 'warning') {
      alertIcon = html`<${this.iconWarningTriangleEl}></${this.iconWarningTriangleEl}>`;
    } else if (this.variant === 'danger') {
      alertIcon = html`<${this.iconWarningEl}></${this.iconWarningEl}>`;
    }

    return html`
      <div
        role="alert"
        class=${componentClassNames}
        @focusin=${this.handleMouseOver}
        @focusout=${this.handleMouseLeave}
        @mouseover=${this.handleMouseOver}
        @mouseleave=${this.handleMouseLeave}
      >
        <div class="al-c-alert__icon">${this.slotNotEmpty('icon') ?
          html` <slot name="icon"></slot> ` : html` ${alertIcon} `}
        </div>
        <div class="al-c-alert__body">
          <div class="al-c-alert__content">
            ${heading ?
              html`<div class="al-c-alert__title">${heading}</div>` : ''}
            <slot></slot>
          </div>
          <div class="al-c-alert__actions">
            ${this.slotNotEmpty('action') ?
              html`<div class="al-c-alert__action">
                <slot name="action"></slot>
              </div>` : ''}
            ${this.isDismissible ?
              html`<${this.buttonEl} class="al-c-alert__close" variant="bare" hideText="true" label=${this.closeLabel || 'Close'} @click=${this.close}><${this.iconCloseEl} class="al-c-alert__icon-close" slot="before"></${this.iconCloseEl}></${this.buttonEl}>` : ''}
            </div>
        </div>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALAlert.el) === undefined) {
  customElements.define(ALAlert.el, ALAlert);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-alert': ALAlert;
  }
}
