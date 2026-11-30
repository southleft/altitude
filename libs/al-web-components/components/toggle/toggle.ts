/* eslint-disable lit-a11y/role-has-required-aria-attrs --
 * The rule wants `aria-checked` beside `role="switch"`. The element carrying
 * the role is a native `<input type="checkbox">`, whose `checked` state IS the
 * switch's state to assistive technology; ARIA in HTML says authors should not
 * add `aria-checked` to a native checkbox, and a duplicate would only drift
 * from the real state. File-level because an inline disable cannot live inside
 * a Lit template literal.
 */
import { html, PropertyValues, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { nanoid } from 'nanoid';
import { FormAssociatedController } from '../../controllers/form-associated';
import { ALElement } from '../ALElement';
import styles from './toggle.scss';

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
 * An on/off switch for a setting that takes effect immediately: notifications
 * on, a product listed or unlisted, dark mode. It renders a native checkbox
 * with `role="switch"`, so assistive technology announces it as a switch that
 * is on or off, and draws it as a sliding pill.
 *
 * The `label` is the switch's accessible name and is always visually hidden;
 * put the visible text next to the switch yourself and repeat it in `label`
 * (the default, "Toggle", names nothing).
 *
 * Do not use it for an option that only takes effect when a form is submitted,
 * or for agreeing to terms (use `<al-checkbox>`), for choosing one of several
 * options (use `<al-radio-group>`), or for a pressed/unpressed button in a
 * toolbar (use `<al-toggle-button>` or `<al-button isPressed>`).
 *
 * Keyboard: Space (native) and Enter both flip it. It is form-associated, like
 * a native checkbox: inside a `<form>` it submits `name=on` while on and
 * enabled, and nothing otherwise; `form.reset()` restores the `isChecked`
 * attribute state. For a setting that saves immediately, listen for
 * `onToggleChange` instead.
 *
 * @summary On/off switch (role="switch") for a setting that applies immediately.
 *
 * @fires {CustomEvent<{ checked: boolean }>} onToggleChange - Fired when the user flips the switch (click, Space or Enter), with the new state. Not fired when `isChecked` is set from code.
 *
 * @cssproperty --al-toggle-width - Width of the switch track. Defaults to 40px.
 * @cssproperty --al-toggle-height - Height of the switch track; the knob is sized from it. Defaults to 22px.
 */
export class ALToggle extends ALElement {
  static el = 'al-toggle';

  /**
   * Form-associated: `name` reaches the owning form's FormData while the switch
   * is on, as it does for a native checkbox. The real `<input>` lives in the
   * shadow root, where no form can see it, so before this `name` was inert.
   */
  static formAssociated = true;

  /** @internal */
  protected formInternals = new FormAssociatedController(this);

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Whether the switch is on. Set it to give the initial or current state; the
   * component flips it when the user toggles the switch.
   *
   * Rendered with a PROPERTY binding (`.checked`), not `?checked`, matching
   * checkbox.ts. The content attribute only seeds the initial state: a user
   * click sets the input's dirty-checkedness flag, after which the attribute
   * no longer drives `.checked`. Bound as an attribute, setting `isChecked`
   * from code updated the host class and left the native input alone, so form
   * resets and state-driven toggles silently stopped working after one click.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isChecked: boolean;

  /**
   * Disables the switch: it cannot be toggled or focused, and renders dimmed.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isDisabled: boolean;

  /**
   * The `id` of the inner checkbox, which the hidden label's `for` points at.
   * Generated when omitted; set it only when you need a stable id.
   */
  @property()
  accessor fieldId: string;

  /**
   * The switch's accessible name, e.g. "Email notifications". It is never
   * displayed (the label is visually hidden), so always set it to the text
   * that sits beside the switch.
   */
  @property()
  accessor label: string = 'Toggle';

  /**
   * The name the switch is submitted under (as `name=on`, while on) when it
   * sits in a `<form>`. Reflected to the host attribute, which is what form
   * association reads.
   */
  @property({ reflect: true })
  accessor name: string;

  /**
   * Connected callback lifecycle
   * 1. Autogenerates Field ID for A11y if this property isn't provided
   */
  connectedCallback() {
    super.connectedCallback();
    this.fieldId = this.fieldId || nanoid(); /* 1 */
  }

  /**
   * Keep the submitted value in step with the switch, exactly like a native
   * checkbox: `on` while checked and enabled, nothing otherwise.
   */
  updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (changed.has('isChecked') || changed.has('isDisabled')) {
      this.formInternals.setValue(this.isChecked === true && this.isDisabled !== true ? 'on' : null);
    }
  }

  /**
   * `form.reset()` restores the default state, which, as with a native
   * checkbox's `checked` attribute, is the `isChecked` attribute.
   * @internal
   */
  formResetCallback() {
    this.isChecked = booleanAttribute.fromAttribute(this.getAttribute('ischecked'));
  }

  /**
   * Trigger toggle event
   *  1. Toggle the component's checked state
   *  2. Dispatch the custom event
   * @internal
   */
  triggerToggleEvent() {
    /* 1 */
    this.isChecked = !this.isChecked;

    /* 2 */
    this.dispatch({
      eventName: 'onToggleChange',
      detailObj: {
        checked: this.isChecked
      }
    });
  }

  /**
   * Handle on keydown events
   * 1. If the Enter key is pressed, trigger the toggle event
   * @internal
   */
  handleKeydown(e: KeyboardEvent) {
    if (e.code === 'Enter') {
      this.triggerToggleEvent();
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-toggle', {
      'al-is-checked': this.isChecked === true,
      'al-is-disabled': this.isDisabled === true
    });

    return html`
      <div class="${componentClassNames}">
        <input
          class="al-c-toggle__checkbox"
          type="checkbox"
          role="switch"
          id="${this.fieldId}"
          name="${ifDefined(this.name)}"
          .checked=${this.isChecked}
          ?disabled=${this.isDisabled}
          @change=${this.triggerToggleEvent}
          @keydown=${this.handleKeydown}
        />
        <label class="al-c-toggle__label" for=${this.fieldId}>
          <span class="al-c-toggle__label-text">${this.label}</span>
        </label>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALToggle.el) === undefined) {
  customElements.define(ALToggle.el, ALToggle);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-toggle': ALToggle;
  }
}
