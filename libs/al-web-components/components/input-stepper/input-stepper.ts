import { TemplateResult, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { FormAssociatedController } from '../../controllers/form-associated';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALFieldNote } from '../field-note/field-note';
import { ALIconAdd } from '../icon/icons/add';
import { ALIconMinus } from '../icon/icons/minus';
import styles from './input-stepper.scss';

/** `event.detail` of `onInputStepperChange`. */
export interface InputStepperChangeDetail {
  /** The new value, already clamped to `min` / `max`. */
  value: number;
}

/** Number of digits after the decimal point, so 0.1 + 0.2 lands on 0.3. */
const decimalsOf = (n: number): number => {
  if (!Number.isFinite(n)) return 0;
  const text = String(n);
  const exp = text.match(/e-(\d+)$/);
  if (exp) return Number(exp[1]);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
};

/**
 * A numeric field flanked by decrease and increase buttons, for a small whole
 * number the user nudges rather than types: a quantity, a seat count, a
 * number of shares.
 *
 * `value` is the number shown and the number reported. Each button press
 * moves it by `step`, typed entry is accepted on commit (blur or Enter), and
 * every change is clamped to `min` / `max` when they are set. A button whose
 * bound is reached renders disabled. `onInputStepperChange` fires only when
 * the value actually changes, never for a press that a bound absorbed.
 *
 * It is form-associated: with a `name`, its value (as a string) is submitted
 * with the owning `form`, except while `isDisabled`. The owning form's
 * validation does not see `isRequired`, so validate on submit yourself.
 *
 * Use it when the value is a small integer and +1/−1 is the common edit. Do
 * not use it for free numeric entry such as prices or measurements (use
 * `al-input type="number"`), for choosing a point on a continuous scale (use
 * `al-range`), or for picking one of a few named options (use `al-select` or
 * radios).
 *
 * Accessibility: the field is a native `input type="number"`, so it is
 * announced as a spin button and Up/Down arrows step it natively. The label is
 * always rendered (visually hidden with `hideLabel`). The buttons are named
 * "Decrease" and "Increase" (fixed English) and are reachable with Tab. The
 * field note and, while `isError`, the error note are referenced by
 * `aria-describedby`, and `isError` sets `aria-invalid`.
 *
 * @summary Numeric field with decrease/increase buttons; `value` is the shown and emitted number, clamped to min/max.
 *
 * @slot field-note - Replaces the `fieldNote` text with your own content (for example an `al-field-note` with an icon).
 * @slot error - Replaces the `errorNote` text with your own content. Shown only while `isError` is set.
 *
 * @fires {CustomEvent<InputStepperChangeDetail>} onInputStepperChange - Fired when the value changes through a button press or a committed typed entry. Detail: `{ value: number }`, already clamped. Not fired when a bound absorbed the press or the entry did not change the value.
 *
 * @cssproperty --al-input-stepper-block-size - Height of the control. Defaults to 40px (50px for `variant="trailing"`, so each stacked button clears the 24px target minimum).
 * @cssproperty --al-input-stepper-button-size - Width of each button segment. Defaults to 40px.
 * @cssproperty --al-input-stepper-value-width - Width of the number segment. Defaults to 56px; widen it for values of four or more digits.
 */
export class ALInputStepper extends ALElement {
  static el = 'al-input-stepper';

  /**
   * Form-associated, like `al-input`: `<al-input-stepper name="qty">` carries its value into the owning form's FormData across the shadow boundary.
   */
  static formAssociated = true;

  protected formInternals = new FormAssociatedController(this);

  private elementMap = register({
    elements: [
      [ALFieldNote.el, ALFieldNote],
      [ALButton.el, ALButton],
      [ALIconAdd.el, ALIconAdd],
      [ALIconMinus.el, ALIconMinus]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconAddEl = unsafeStatic(this.elementMap.get(ALIconAdd.el));
  private iconMinusEl = unsafeStatic(this.elementMap.get(ALIconMinus.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The id of the internal number input, used to associate the label.
   * Generated when omitted.
   */
  @property()
  accessor fieldId: string;

  /**
   * The visible label.
   * Always set it to something meaningful ("Quantity"): it is the field's
   * accessible name, and the default is the placeholder string "Label". Hide it
   * visually with `hideLabel`.
   */
  @property()
  accessor label = 'Label';

  /**
   * Hides the label visually while keeping it as the field's accessible name.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * The name the value is submitted under when the stepper is inside a `form`.
   * Reflected to the `name` attribute, which is what the form reads, so setting
   * it as a property (as the React wrapper does) also works.
   */
  @property({ reflect: true })
  accessor name: string;

  /**
   * The current number: what the field shows, what the form submits and what `onInputStepperChange` reports.
   * Defaults to 0. Button presses and typed entries are clamped to `min` /
   * `max`; a value you set yourself is shown as given. Set it to `NaN` to show
   * an empty field (and the `placeholder`).
   */
  @property({ type: Number })
  accessor value: number = 0;

  /**
   * Helper text rendered under the control and referenced by the field's `aria-describedby`.
   */
  @property()
  accessor fieldNote: string;

  /**
   * Error text rendered under the control while `isError` is set, and referenced by the field's `aria-describedby` while it shows.
   */
  @property()
  accessor errorNote: string;

  /**
   * The lowest allowed value.
   * Presses and typed entries are clamped to it and the decrease button is
   * disabled at it. Unset means no lower bound, so the value can go negative.
   */
  @property({ type: Number })
  accessor min: number;

  /**
   * The highest allowed value.
   * Presses and typed entries are clamped to it and the increase button is
   * disabled at it. Unset means no upper bound.
   */
  @property({ type: Number })
  accessor max: number;

  /**
   * The id given to the rendered field note, which the number input's `aria-describedby` points at.
   * Generated when a field note is shown and no id was supplied. It names the
   * internal note; it is not a way to point at an element of your own.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * Marks the field required: sets `required` on the internal number input.
   * The owning form's constraint validation does not see it, so validate on
   * submit yourself.
   */
  @property({ type: Boolean })
  accessor isRequired = false;

  /**
   * Disables the field and both buttons, and dims the control.
   * Like a native disabled control, a disabled stepper is left out of its
   * form's data.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Shows the value without letting the user change it: the field is read-only and both buttons are disabled.
   */
  @property({ type: Boolean })
  accessor isReadonly: boolean;

  /**
   * Hint text shown only while the field is empty, which happens only when `value` is not a finite number (for example `NaN`).
   * With the default value of 0 it never shows.
   */
  @property()
  accessor placeholder: string;

  /**
   * Shows the error treatment (danger border), renders `errorNote` and sets `aria-invalid` on the field.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * The current value.
   *
   * @deprecated Use `value`. `count` is an alias for `value` (the attribute
   * and the property both still work): reading it returns `value`, setting it
   * sets `value`. It used to be the only thing the component rendered and
   * emitted, while `value` was silently ignored.
   */
  @property({ type: Number })
  set count(next: number) {
    this.value = next;
  }

  /*
   * The setter carries the decorator and comes first: the tsc check types
   * decorators as standard (Lit's `property()` decorates setters, not
   * getters), and the shipped legacy-decorator build applies an accessor
   * decorator to the first accessor of the pair.
   */
  get count(): number {
    return this.value;
  }

  /**
   * How much one button press changes the value.
   * Defaults to 1. Also applied to the native input, so the Up/Down arrow keys
   * step by the same amount.
   */
  @property({ type: Number })
  accessor step: number = 1;

  /**
   * How the buttons are arranged.
   * - `segmented` (default): decrement | value | increment, three segments of
   *   one bordered box divided by hairlines.
   * - `trailing`: the value takes the full width and both steppers stack at the
   *   trailing edge. Denser across, so it fits inside a table row — but it is
   *   TALLER by default (50px vs 40px), because two stacked controls in 40px
   *   would each be 20px and miss the 24x24 minimum in WCAG 2.2 SC 2.5.8. See
   *   input-stepper.scss for the full note and the escape hatch.
   */
  @property()
  accessor variant: 'segmented' | 'trailing' = 'segmented';

  /**
   * Generated id for the ERROR note, separate from `ariaDescribedBy` (which names the field note): both can render at once, and `aria-describedby` takes a list.
   */
  private errorNoteId: string;

  private get hasFieldNote(): boolean {
    return Boolean(this.fieldNote || this.slotNotEmpty('field-note'));
  }

  private get hasErrorNote(): boolean {
    return Boolean((this.errorNote || this.slotNotEmpty('error')) && this.isError);
  }

  /** The ids `aria-describedby` should list: only notes actually rendered. */
  private get describedBy(): string | undefined {
    const ids = [this.hasFieldNote ? this.ariaDescribedBy : undefined, this.hasErrorNote ? this.errorNoteId : undefined].filter(
      Boolean
    );
    return ids.length ? ids.join(' ') : undefined;
  }

  private get effectiveStep(): number {
    return Number.isFinite(this.step) && this.step > 0 ? this.step : 1;
  }

  private get hasMin(): boolean {
    return typeof this.min === 'number' && Number.isFinite(this.min);
  }

  private get hasMax(): boolean {
    return typeof this.max === 'number' && Number.isFinite(this.max);
  }

  private clamp(next: number): number {
    let out = next;
    if (this.hasMin) out = Math.max(out, this.min);
    if (this.hasMax) out = Math.min(out, this.max);
    return out;
  }

  private format(value: number): string {
    return Number.isFinite(value) ? String(value) : '';
  }

  /**
   * Commit a new value: clamp it, and emit only when it really changed.
   * The native input is re-synced either way, because a typed entry that
   * clamps back to the current value would otherwise keep showing what was
   * typed (Lit does not re-render an unchanged binding).
   */
  private commit(candidate: number, input?: HTMLInputElement | null) {
    const next = this.clamp(candidate);
    const changed = !Object.is(next, this.value);
    if (changed) {
      this.value = next;
    }
    if (input && input.value !== this.format(this.value)) {
      input.value = this.format(this.value);
    }
    if (changed) {
      this.dispatch({ eventName: 'onInputStepperChange', detailObj: { value: next } });
    }
  }

  /**
   * One button press.
   * 1) Ignore presses while disabled or read-only
   * 2) Start from `min` (or 0) when the field is empty
   * 3) Round to the step's precision so 0.1 + 0.2 is 0.3
   */
  private stepBy(direction: 1 | -1, e?: Event) {
    e?.preventDefault();
    if (this.isDisabled || this.isReadonly) return; /* 1 */
    const step = this.effectiveStep;
    const current = Number.isFinite(this.value) ? this.value : this.hasMin ? this.min : 0; /* 2 */
    const decimals = Math.max(decimalsOf(step), decimalsOf(current));
    const next = Number((current + direction * step).toFixed(decimals)); /* 3 */
    this.commit(next, this.shadowRoot?.querySelector<HTMLInputElement>('.al-c-input-stepper__input'));
  }

  private onIncrease(e: MouseEvent) {
    this.stepBy(1, e);
  }

  private onDecrease(e: MouseEvent) {
    this.stepBy(-1, e);
  }

  /**
   * A committed typed entry (the native `change` event: blur or Enter).
   * An empty entry becomes 0 before clamping, as it always has.
   */
  private handleOnChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const typed = Number(input.value.replace(/e/g, ''));
    this.commit(Number.isFinite(typed) ? typed : 0, input);
  }

  /**
   * On mount/update
   * 1) Autogenerate ids, for attribute, and aria-describedby ids to make this
   * accessible if these properties aren't provided
   */
  connectedCallback() {
    super.connectedCallback();
    this.fieldId = this.fieldId || nanoid(); /* 1 */
  }

  /**
   * Generate the note ids lazily, so a `fieldNote` or `errorNote` assigned after the element connected is still referenced by `aria-describedby`.
   */
  willUpdate() {
    if (this.hasFieldNote && !this.ariaDescribedBy) this.ariaDescribedBy = nanoid();
    if ((this.errorNote || this.slotNotEmpty('error')) && !this.errorNoteId) this.errorNoteId = nanoid();
  }

  /**
   * Mirror the value into the owning form's FormData.
   * Like a native disabled control, a disabled stepper submits nothing.
   */
  private syncFormValue() {
    this.formInternals?.setValue(this.isDisabled ? null : this.format(this.value));
  }

  firstUpdated() {
    this.syncFormValue();
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('value') || changed.has('isDisabled')) {
      this.syncFormValue();
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-input-stepper', {
      'al-c-input-stepper--trailing': this.variant === 'trailing',
      'al-has-hidden-label': this.hideLabel,
      'al-is-disabled': this.isDisabled,
      'al-is-error': this.isError
    });

    const locked = this.isDisabled || this.isReadonly;
    const atMin = this.hasMin && Number.isFinite(this.value) && this.value <= this.min;
    const atMax = this.hasMax && Number.isFinite(this.value) && this.value >= this.max;

    return html`
      <div class="${componentClassNames}">
        <label class="al-c-input-stepper__label" for="${this.fieldId}">${this.label}</label>
        <div
          class="al-c-input-stepper__body"
          ?data-invalid=${this.isError}
          ?data-disabled=${this.isDisabled}
          ?data-readonly=${this.isReadonly}
        >
          <${this.buttonEl}
            class="al-c-input-stepper__button al-c-input-stepper__button--left"
            variant="bare"
            ?hideText=${true}
            @click=${(e: MouseEvent) => this.onDecrease(e)}
            ?isDisabled=${locked || atMin}
          >
            Decrease
            <${this.iconMinusEl} class="al-c-input-stepper__icon-minus" slot="after"></${this.iconMinusEl}>
          </${this.buttonEl}>
          <input
            class="al-c-input-stepper__input"
            type="number"
            size="1"
            min=${ifDefined(this.hasMin ? this.min : undefined)}
            max=${ifDefined(this.hasMax ? this.max : undefined)}
            step=${this.effectiveStep}
            id="${this.fieldId}"
            pattern="[0-9]*"
            name=${ifDefined(this.name)}
            .value="${this.format(this.value)}"
            @change=${(e: Event) => this.handleOnChange(e)}
            ?required=${this.isRequired}
            ?readonly=${this.isReadonly || this.isDisabled}
            ?disabled=${this.isDisabled}
            aria-describedby=${ifDefined(this.describedBy)}
            aria-invalid=${this.isError ? 'true' : nothing}
            placeholder="${ifDefined(this.placeholder)}"
          />
          <${this.buttonEl}
            class="al-c-input-stepper__button al-c-input-stepper__button--right"
            variant="bare"
            ?hideText=${true}
            @click=${(e: MouseEvent) => this.onIncrease(e)}
            ?isDisabled=${locked || atMax}
          >
            Increase
            <${this.iconAddEl} class="al-c-input-stepper__icon-add" slot="after"></${this.iconAddEl}>
          </${this.buttonEl}>
        </div>
        ${
          this.hasFieldNote
            ? html`
          <slot name="field-note">
            <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}>
              ${this.fieldNote}
            </${this.fieldNoteEl}>
          </slot>
        `
            : html``
        }
        ${
          this.hasErrorNote
            ? html`
          <slot name="error">
            <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true} id=${ifDefined(this.errorNoteId)}>
              ${this.errorNote}
            </${this.fieldNoteEl}>
          </slot>
        `
            : html``
        }
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALInputStepper.el) === undefined) {
  customElements.define(ALInputStepper.el, ALInputStepper);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-input-stepper': ALInputStepper;
  }
}
