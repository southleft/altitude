import { TemplateResult, nothing, unsafeCSS } from 'lit';
import { property, queryAsync } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALFieldNote } from '../field-note/field-note';
import { FormAssociatedController } from '../../controllers/form-associated';
import styles from './input.scss';

/** `event.detail` of `onInputChange`. */
export interface InputChangeDetail {
  /** The field's current text. */
  value: string;
}

/**
 * The single-line text field, and the system's reference form control. It
 * renders the whole field: the label, the required asterisk or "(Optional)"
 * marker, the input itself with optional leading and trailing content, the
 * field note, the error note and a character counter, so a page never
 * assembles those parts itself.
 *
 * Use it for one line of typed input: text, email, number, password, url or
 * tel (`type` selects the native input type, which is what gives mobile
 * keyboards and autofill something to work with). Do not use it for more
 * than a line of text (use `al-textarea`), for a choice from a fixed list
 * (use `al-select` or `al-combobox`), for filtering or querying a list (use
 * `al-search`), or for a small number nudged up and down (use
 * `al-input-stepper`).
 *
 * Forms: it is form-associated, so with a `name` its value reaches the
 * owning `form`'s FormData across the shadow boundary: the initial `value`,
 * programmatic changes and typing alike, and nothing while `isDisabled` (like
 * a native disabled field). Validity is NOT reported to the owning form:
 * `isRequired`, `minLength` and `maxLength` constrain the internal input
 * only, so `form.checkValidity()` and `requestSubmit()` do not see them.
 * Validate on submit and show the result with `isError` + `errorNote`.
 *
 * Accessibility: the label is always rendered and associated with the input
 * (`hideLabel` hides it visually only), so always give it a real `label`; the
 * default is the placeholder string "Label". The field note and, while
 * `isError`, the error note are listed in the input's `aria-describedby`,
 * and `isError` sets `aria-invalid="true"`. Neither note is a live region.
 *
 * @summary Single-line text field with label, notes, counter and before/after slots; form-associated.
 *
 * @slot before - Content inside the field before the text, typically one decorative `al-icon` (sized to 20px for you). Not clickable by default; see `--al-input-slot-before-pointer-events`.
 * @slot after - Content inside the field after the text: an icon, a unit ("kg") or a small control. Not clickable by default; see `--al-input-slot-after-pointer-events`.
 * @slot field-note - Replaces the `fieldNote` text with your own content (for example an `al-field-note` with an icon). Slotted content cannot be referenced by the input's `aria-describedby`, so prefer `fieldNote` when the text alone is enough.
 * @slot error - Replaces the `errorNote` text with your own content. Shown only while `isError` is set; not referenced by `aria-describedby`.
 *
 * @fires {CustomEvent<InputChangeDetail>} onInputChange - Fired on every edit (the native `input` event, i.e. each keystroke or paste), not only on blur. Detail: `{ value: string }`, the field's current text.
 *
 * @cssproperty --al-input-inset-min-height - Minimum field height with `labelPosition="inset"`. Defaults to 52px.
 * @cssproperty --al-input-slot-before-pointer-events - `pointer-events` of the `before` slot. Defaults to `none`, so clicks reach the field; set `auto` when the slot holds a control.
 * @cssproperty --al-input-slot-after-pointer-events - `pointer-events` of the `after` slot. Defaults to `none`, so clicks reach the field; set `auto` when the slot holds a control (a clear or show-password button).
 */
export class ALInput extends ALElement {
  static el = 'al-input';

  /**
   * T5.3 — form-associated participation.
   * Makes `<al-input name="…">` carry its `value` into the owning form's
   * FormData. Only the value: nothing calls `setValidity`, so the owning
   * form's constraint validation does not see `isRequired` & co.
   */
  static formAssociated = true;

  protected formInternals = new FormAssociatedController(this);

  private elementMap = register({
    elements: [[ALFieldNote.el, ALFieldNote]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The native input type, which picks the mobile keyboard and what autofill offers.
   * Defaults to `text`.
   * - **text** free text
   * - **email** an email address (email keyboard)
   * - **number** a number (numeric keyboard; also set `min` / `max`)
   * - **password** masked text; autocomplete is forced off unless
   *   `autoComplete` is `current-password` or `new-password`
   * - **url** a URL
   * - **tel** a telephone number (phone keypad)
   * - **hidden** a hidden input: the label is hidden too, but the field note,
   *   error note and counter still render, so do not set them
   */
  @property()
  accessor type: 'text' | 'email' | 'number' | 'password' | 'url' | 'hidden' | 'tel' = 'text';

  /**
   * True while the field has a value; maintained by the component.
   *
   * @deprecated Since v2. This existed to float the label out of the field, and
   * v2 retired the floating label — the label is now top-aligned and never
   * moves, so NOTHING in this library styles `.al-is-active` any more. The
   * property and the class are retained (still derived from "the field has a
   * value") purely so consumer CSS keyed on that hook does not break silently;
   * they will be removed in the next major. Note the name is also a misnomer
   * here: everywhere else in the library `isActive` means open/expanded
   * (`al-accordion-panel`, `al-alert`), never "has content".
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Makes the field read-only: the value can be selected and copied but not edited, and it stays in the tab order.
   */
  @property({ type: Boolean })
  accessor isReadonly: boolean;

  /**
   * Shows the error treatment, renders `errorNote` (or the `error` slot) and sets `aria-invalid="true"` on the input.
   * Set it together with `errorNote`: the note renders only while this is true.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Disables the input (native `disabled`, so it leaves the tab order) and dims the field.
   * A disabled field is left out of its form's data.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Marks the field required: renders the asterisk and sets `required` on the internal input.
   * The owning form's validation does not see it, so it does not block
   * submission; validate on submit yourself.
   */
  @property({ type: Boolean })
  accessor isRequired: boolean;

  /**
   * Adds an "(Optional)" marker (fixed English) after the label.
   * Do not combine it with `isRequired`.
   */
  @property({ type: Boolean })
  accessor isOptional: boolean;

  /**
   * Autofocus: moves focus into the field once, when it first renders.
   * It is NOT a focus state: setting it later does nothing, and it does not
   * reflect whether the field currently has focus. Use it at most once per
   * page, for the field the user came to fill in.
   */
  @property({ type: Boolean })
  accessor isFocused: boolean;

  /**
   * Hides the label visually.
   * The label element stays in the DOM and keeps its `for` association, so
   * screen readers still announce the field.
   *
   * Before v2 this also revealed the placeholder, because the floating label
   * occupied the placeholder's position and the two could not both show. The
   * label no longer sits inside the field, so that coupling is gone: a
   * `placeholder` now renders whenever it is set, independently of this.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * Where the label sits.
   * - `top` (default) puts the label above the field.
   * - `inset` puts it inside the field's top padding, above the value and
   *   starting where the value starts — the v2 replacement for the floating
   *   label. It is STATIC: unlike the old floating label it never moves
   *   between states, so there is no jump on focus and no background patch
   *   punched through the field's border.
   */
  @property()
  accessor labelPosition: 'top' | 'inset' = 'top';

  /**
   * The visible label and the field's accessible name.
   * Always set it ("Email address"): the default is the placeholder string
   * "Label".
   */
  @property()
  accessor label: string = 'Label';

  /**
   * A short example of the expected value ("you@example.com"), shown while the field is empty.
   * Not a substitute for `label`.
   */
  @property()
  accessor placeholder: string;

  /**
   * The name the value is submitted under when the field is inside a `form`.
   * Reflected to the `name` attribute, which is what the form reads, so
   * setting it as a property (as the React wrapper does) also works.
   */
  @property({ reflect: true })
  accessor name: string;

  /**
   * The field's text.
   * Set it to prefill the field; it updates as the user types, and it is what
   * the owning form submits.
   */
  @property()
  accessor value: string;

  /**
   * Error text rendered under the field while `isError` is set, and listed in the input's `aria-describedby` while it shows.
   * Say what to do next ("Enter an email address like name@example.com").
   */
  @property()
  accessor errorNote: string;

  /**
   * Helper text rendered under the field and listed in the input's `aria-describedby`: the rule the user needs before typing ("Use 8 or more characters").
   */
  @property()
  accessor fieldNote: string;

  /**
   * The id of the internal input, used to associate the label.
   * Generated when omitted.
   */
  @property()
  accessor fieldId: string;

  /**
   * The id given to the rendered field note, which the input's `aria-describedby` points at.
   * Generated when a field note is shown and no id was supplied. It names the
   * internal note; it is not a way to point the input at an element of your
   * own.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * The minimum number of characters, set as the native `minlength`.
   * Only the internal input's validity sees it.
   */
  @property({ type: Number })
  accessor minLength: number;

  /**
   * The maximum number of characters.
   * Sets the native `maxlength` (typing stops there) and renders a live `n/max`
   * counter under the field.
   */
  @property({ type: Number })
  accessor maxLength: number;

  /**
   * The current character count shown by the `maxLength` counter.
   * Maintained by the component.
   *
   * @internal
   */
  @property({ type: Number })
  accessor maxLengthValue: number;

  /**
   * The lowest value for `type="number"`, set as the native `min`.
   */
  @property({ type: Number })
  accessor min: number;

  /**
   * The highest value for `type="number"`, set as the native `max`.
   */
  @property({ type: Number })
  accessor max: number;

  /**
   * The native `autocomplete` value: `on`, `off`, or an autofill token such as `email`.
   * Tokens tell the browser what the field holds (`name`, `given-name`, `tel`,
   * `street-address`, `postal-code`, `username`, `one-time-code`, ...); set one
   * on fields that collect the user's own data (WCAG 1.3.5). Unset leaves the
   * browser default. On `type="password"` only `current-password` or
   * `new-password` are passed through; anything else becomes `off`.
   */
  @property()
  accessor autoComplete: string;

  /**
   * The `before` slot's wrapper, measured to pad the text clear of it.
   *
   * @internal
   */
  @queryAsync('.al-c-input__before')
  accessor beforeEl: any;

  /**
   * Generated id for the ERROR note.
   *
   * Separate from `ariaDescribedBy`, which is public API and names the field
   * note. Both can render at once, and `aria-describedby` takes a LIST, so the
   * error needs an id of its own rather than borrowing the field note's.
   */
  private errorNoteId: string;

  /**
   * The ids `aria-describedby` should point at, in reading order.
   *
   * Only the notes actually RENDERED are listed — the error note is conditional
   * on `isError`, and pointing at an element that is not in the DOM makes the
   * whole attribute unreliable rather than merely incomplete.
   */
  private get describedBy(): string | undefined {
    const ids = [
      this.fieldNote || this.slotNotEmpty('field-note') ? this.ariaDescribedBy : undefined,
      (this.errorNote || this.slotNotEmpty('error')) && this.isError ? this.errorNoteId : undefined
    ].filter(Boolean);
    return ids.length ? ids.join(' ') : undefined;
  }

  /**
   * Connected callback
   * 1. Dynamically sets the fieldId and ariaDescribedBy for A11y
   */
  connectedCallback() {
    super.connectedCallback();
    /* 1 */
    this.fieldId = this.fieldId || nanoid();
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
    if (this.errorNote) {
      this.errorNoteId = this.errorNoteId || nanoid();
    }
  }

  /**
   * Generate the note ids lazily as well, so a `fieldNote` or `errorNote` assigned after the element connected is still listed in `aria-describedby` (it used to be silently left out).
   */
  willUpdate() {
    if ((this.fieldNote || this.slotNotEmpty('field-note')) && !this.ariaDescribedBy) this.ariaDescribedBy = nanoid();
    if ((this.errorNote || this.slotNotEmpty('error')) && !this.errorNoteId) this.errorNoteId = nanoid();
  }

  /**
   * Mirror the value into the owning form's FormData whenever it changes — including the INITIAL value, which used to reach the form only after the user typed.
   * Like a native disabled field, a disabled one submits nothing.
   */
  updated(changed: Map<string, unknown>) {
    if (changed.has('value') || changed.has('isDisabled')) {
      this.formInternals?.setValue(this.isDisabled ? null : (this.value ?? ''));
    }
  }

  /** The `autocomplete` actually rendered; see `autoComplete`. */
  private get renderedAutocomplete(): string | undefined {
    if (this.type === 'password') {
      return this.autoComplete === 'current-password' || this.autoComplete === 'new-password' ? this.autoComplete : 'off';
    }
    return this.autoComplete || undefined;
  }

  /**
   * First updated lifecycle
   * 1. Set the padding for the input, accounting for content before the label
   * 2. If there is a value, set isActive to true to move the label and get the length and set it to the maxlengthValue
   * 3. If isFocused is true, then autofocus the field on page load
   */
  firstUpdated() {
    /* 1 */
    this.setInputPadding();
    /* 2 */
    if (this.value && this.value.length > 0) {
      this.isActive = true;
      this.maxLengthValue = this.value.length;
    }
    /* 3 */
    if (this.isFocused) {
      this.shadowRoot.querySelector<HTMLTextAreaElement>('.al-c-input__input').focus();
    }
  }

  /**
   * Handle on change events
   * 1. Update the maxlengthValue as text is being inputted in the field
   * 2. If the value is greater than zero, then set active to true to move the label above the input
   * 3. If the value is less than zero, then set active to false and move the label back to its original position
   * 4. Dispatch the custom event
   *
   * @internal
   */
  handleOnChange(e: Event) {
    /* 1 */
    const value = (e.target as HTMLInputElement).value;
    this.value = value;
    this.maxLengthValue = value.length;

    if (value.length > 0) {
      this.isActive = true; /* 2 */
    } else {
      this.isActive = false; /* 3 */
    }

    // T5.3 — mirror the value into the form-internals so it lands in FormData.
    this.formInternals?.setValue(value);

    /* 4 */
    this.dispatch({
      eventName: 'onInputChange',
      detailObj: {
        value: this.value
      }
    });
  }

  /**
   * Set the padding-left for the input field based on the before content width
   *
   * @internal
   */
  setBeforePadding(beforeEl: HTMLElement) {
    let beforeWidth;
    if (this.isRequired && this.hideLabel) {
      beforeWidth = beforeEl.clientWidth + 16;
    } else {
      beforeWidth = beforeEl.clientWidth + 24;
    }
    this.style.setProperty('--al-input-padding-start', beforeWidth + 'px');
  }

  /**
   * Set input padding
   * 1. Set the padding-left for the input field based on the before slotted content
   * 2. If the before slotted content has not loaded, wait 100ms and try again
   * 3. Set the padding-right for the input field based on the after slotted content
   *
   * @internal
   */
  async setInputPadding() {
    /* 1 */
    const beforeEl = await this.beforeEl;
    if (beforeEl) {
      /* 2 */
      if (!beforeEl.clientWidth)  {
        setTimeout(() => {
          this.setBeforePadding(beforeEl);
        }, 100)
      } else {
        this.setBeforePadding(beforeEl);
      }
    }
    /* 2 */
    const afterEl = this.shadowRoot.querySelector<HTMLElement>('.al-c-input__after');
    if (afterEl) {
      const afterWidth = afterEl.clientWidth + 24;
      this.style.setProperty('--al-input-padding-end', afterWidth + 'px');
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-input', {
      'al-has-hidden-label': this.hideLabel,
      'al-has-inset-label': this.labelPosition === 'inset',
      'al-is-disabled': this.isDisabled,
      'al-is-required': this.isRequired,
      'al-is-error': this.isError,
      'al-is-active': this.isActive
    });

    /**
     * The label is one template rendered in one of two PLACES, not two templates: `top` puts it in normal flow above the field, `inset` puts it inside `__container` so it can be positioned against the field box.
     * It cannot simply live in the container for both — `__before` / `__after`
     * are absolutely centred against `__container`, so if the container also
     * held a top-aligned label those slotted icons would centre against label +
     * field together and sit visibly low.
     */
    const labelTpl = html`
      <label ?hidden="${this.type === 'hidden'}" class="al-c-input__label" for="${this.fieldId}">
        ${this.isRequired ? html`<span class="al-c-input__asterisk">*</span>` : html``}
        <span>${this.label}</span>
        ${this.isOptional ? html`<em class="al-c-input__optional">(Optional)</em>` : html``}
      </label>
    `;

    return html`
      <div class="${componentClassNames}">
        ${this.labelPosition === 'inset' ? html`` : labelTpl}
        <div class="al-c-input__container">
          ${this.labelPosition === 'inset' ? labelTpl : html``}
          <input
            class="al-c-input__input"
            type="${this.type}"
            id="${this.fieldId}"
            name="${ifDefined(this.name)}"
            .value="${ifDefined(this.value)}"
            ?readonly="${this.isReadonly}"
            ?required="${this.isRequired}"
            ?disabled="${this.isDisabled}"
            ?data-disabled=${this.isDisabled}
            ?data-readonly=${this.isReadonly}
            ?data-invalid=${this.isError}
            autocomplete="${ifDefined(this.renderedAutocomplete)}"
            aria-describedby="${ifDefined(this.describedBy)}"
            aria-invalid=${this.isError ? 'true' : nothing}
            placeholder="${ifDefined(this.placeholder)}"
            maxlength="${ifDefined(this.maxLength)}"
            minlength=${ifDefined(this.minLength)}
            min=${ifDefined(this.min)}
            max=${ifDefined(this.max)}
            @input=${(e: Event) => this.handleOnChange(e)}
            .autofocus=${this.isFocused}
          />
          ${this.slotNotEmpty('before') || (this.isRequired && this.hideLabel)
            ? html`
                <div class="al-c-input__before">
                  ${this.slotNotEmpty('before') ? html` <slot name="before"></slot> ` : html``}
                  ${this.isRequired && this.hideLabel
                    ? html` <span class="al-c-input__asterisk al-c-input__asterisk--hidden-label">*</span> `
                    : html``}
                </div>
              `
            : html``}
          ${this.slotNotEmpty('after')
            ? html`
                <div class="al-c-input__after">
                  <slot name="after"></slot>
                </div>
              `
            : html``}
        </div>
        ${this.maxLength || this.fieldNote || this.errorNote || this.slotNotEmpty('field-note') || this.slotNotEmpty('error')
          ? html`
              <div class="al-c-input__footer">
                <div class="al-c-input__field-notes">
                  ${this.fieldNote || this.slotNotEmpty('field-note')
                    ? html`
                        <slot name="field-note">
                          <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}>
                            ${this.fieldNote}
                          </${this.fieldNoteEl}>
                        </slot>
                      `
                    : html``}
                  ${(this.errorNote || this.slotNotEmpty('error')) && this.isError
                    ? html`
                        <slot name="error">
                          <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true} id=${ifDefined(this.errorNoteId)}> ${this.errorNote} </${this.fieldNoteEl}>
                        </slot>
                      `
                    : html``}
                </div>
                ${this.maxLength
                  ? html`
                      <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${this.isError}>
                        ${this.maxLengthValue > 0 ? this.maxLengthValue : 0}/${this.maxLength}
                      </${this.fieldNoteEl}>
                    `
                  : html``}
              </div>
            `
          : html``}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALInput.el) === undefined) {
  customElements.define(ALInput.el, ALInput);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-input': ALInput;
  }
}
