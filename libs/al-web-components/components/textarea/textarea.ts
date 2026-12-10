import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import { FormAssociatedController } from '../../controllers/form-associated';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALFieldNote } from '../field-note/field-note';
import styles from './textarea.scss';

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
 * A labelled multi-line text field for free-form text: a product description,
 * an order note, a support message, a comment. Renders a native `<textarea>`
 * with a top-aligned label, optional helper text (`fieldNote`), a validation
 * message (`errorNote`, shown while `isError`) and, when `maxLength` is set, a
 * live character count.
 *
 * Always set `label`: it is the field's accessible name (the default, "Label",
 * names nothing). Use `hideLabel` to hide it visually; it stays in the
 * accessibility tree.
 *
 * Do not use it for a single line of text (use `<al-input>`), for choosing
 * from a fixed set of options (use `<al-select>` or `<al-radio-group>`), or
 * for a number (use `<al-input-stepper>`).
 *
 * Forms: the element is form-associated, so inside a `<form>` its `value` is
 * submitted under `name` (nothing while `isDisabled`), and `form.reset()`
 * restores the `value` attribute. `isRequired` is announced but does not block
 * submission: validate, then set `isError` and `errorNote`.
 *
 * `--al-textarea-padding-start` / `--al-textarea-padding-end` are written by
 * the component when `before` / `after` content is slotted, to clear it; they
 * are not override hooks.
 *
 * @summary Labelled multi-line text field with helper text, error message and character count.
 *
 * @slot before - Content drawn inside the field at its top-start corner, typically one decorative icon. The text is inset to clear it.
 * @slot after - Content drawn inside the field at its top-end corner, typically an icon or a short unit. The text is inset to clear it.
 * @slot field-note - Replaces the `fieldNote` text, e.g. an `<al-field-note>` with an icon. Rendered only when this slot or `fieldNote` has content.
 * @slot error - Replaces the `errorNote` text. Rendered only while `isError` is set.
 *
 * @fires {CustomEvent<{ value: string }>} onTextareaChange - Fired on every edit the user makes (the native `input` event, not `change`), with the field's new value. Not fired when `value` is set from code.
 *
 * @cssproperty --al-textarea-line-height - Line height of the entered text. Defaults to the body-sm typography recipe's line height.
 * @cssproperty --al-textarea-padding-block - Top and bottom padding inside the field. Defaults to `--al-semantic-space-xs`.
 */
export class ALTextarea extends ALElement {
  static el = 'al-textarea';

  /**
   * Form-associated: `name`/`value` reach the owning form's FormData, as they
   * do for a native textarea. The real `<textarea>` lives in the shadow root,
   * where no form can see it, so before this `name` and `value` were inert.
   */
  static formAssociated = true;

  /** @internal */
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
   * Visible height of the field, in lines of text. Passed to the native `rows`
   * attribute; the field never renders shorter than the control height.
   */
  @property({ type: Number })
  accessor rows: number = 1;

  /**
   * Visible width of the field, in average character widths (the native `cols`
   * attribute). The field still stretches to its container's width; set this only
   * for an explicit minimum.
   */
  @property({ type: Number })
  accessor cols: number;

  /**
   * True while the field holds text. Set by the component on every edit; it adds
   * the `al-is-active` class and nothing else.
   *
   * @deprecated Since v2 — see `al-input`'s `isActive`. The floating label it
   * drove is retired; the property and `.al-is-active` are retained only so
   * consumer CSS hooks do not break silently, and go in the next major.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isActive: boolean;

  /**
   * Makes the text read-only: it can be selected and copied but not edited (the
   * native `readonly` attribute). The field keeps its normal styling.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isReadonly: boolean;

  /**
   * Puts the field in its error state and shows `errorNote` (or the `error`
   * slot). Set it after validating; the component does not validate on its own.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isError: boolean;

  /**
   * Disables the field (the native `disabled` attribute) and dims the label and notes.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isDisabled: boolean;

  /**
   * Marks the field as required: shows an asterisk with the label and sets the
   * native `required` attribute on the inner `<textarea>`, so it is announced
   * as required. It does not block a parent form's submission; validate and
   * set `isError` yourself.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isRequired: boolean;

  /**
   * Appends "(Optional)" to the label. Use it when most fields in the form are required.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isOptional: boolean;

  /**
   * Moves focus into the field once, when it first renders (autofocus). Despite
   * the name it does not reflect whether the field currently has focus. Use it
   * at most once per page, e.g. for the first field of a dialog.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isFocused: boolean;

  /**
   * Hides the label visually. The element stays in the DOM with its `for`
   * association intact, so the field keeps its accessible name.
   *
   * Before v2 this also revealed the placeholder; the label no longer occupies
   * the placeholder's position, so a `placeholder` renders whenever it is set.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor hideLabel: boolean;

  /**
   * The field's visible label and accessible name, e.g. "Product description".
   * Always set it; the default "Label" is a placeholder, not a name.
   */
  @property()
  accessor label: string = 'Label';

  /**
   * Hint text shown inside the empty field. It disappears on typing, so never
   * use it instead of `label` or for instructions the user must keep seeing
   * (use `fieldNote`).
   */
  @property()
  accessor placeholder: string;

  /**
   * The name the value is submitted under when the field sits in a `<form>`.
   * Reflected to the host attribute, which is what form association reads.
   */
  @property({ reflect: true })
  accessor name: string;

  /**
   * The field's text, and the value submitted with a parent form. Set it to
   * prefill the field; the component updates it as the user types (and reports
   * each edit through `onTextareaChange`).
   */
  @property()
  accessor value: string;

  /**
   * Validation message shown below the field while `isError` is set, and
   * referenced from the field's `aria-describedby`.
   */
  @property()
  accessor errorNote: string;

  /**
   * Helper text shown below the field, e.g. "Shown on the product page.", and
   * referenced from the field's `aria-describedby`.
   */
  @property()
  accessor fieldNote: string;

  /**
   * The `id` of the inner `<textarea>`, which the label's `for` points at.
   * Generated when omitted; set it only when you need a stable id.
   */
  @property()
  accessor fieldId: string;

  /**
   * The `id` given to the rendered field note; the inner `<textarea>`'s
   * `aria-describedby` lists it. Despite the name it is not an id you point
   * at your own element. Generated when a field note is present; set it only
   * when you need a stable id.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * Minimum number of characters (the native `minlength` attribute). Only
   * checked by the browser's own constraint validation of the inner field.
   */
  @property({ type: Number })
  accessor minLength: number;

  /**
   * Maximum number of characters. Typing stops at the limit (the native
   * `maxlength`) and a "count/max" counter renders below the field.
   */
  @property({ type: Number })
  accessor maxLength: number;

  /**
   * The current character count shown by the `maxLength` counter. Written by
   * the component on every edit; not an input.
   * @internal
   */
  @property({ type: Number })
  accessor maxLengthValue: number;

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
    this.ensureNoteIds();
  }

  /**
   * Before every render: give a note that arrived AFTER connect its id.
   *
   * `connectedCallback` only sees the notes present at connect time. Frameworks
   * that set properties after the element is in the DOM (the React wrapper
   * does, from a layout effect) delivered `fieldNote` / `errorNote` later, so
   * the note rendered with no id and the field's `aria-describedby` named
   * nothing.
   */
  willUpdate(changed: Map<string, unknown>) {
    super.willUpdate(changed as never);
    this.ensureNoteIds();
  }

  /**
   * Keep the submitted value in step with the field, like a native textarea:
   * the text while enabled, nothing while disabled.
   */
  updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (changed.has('value') || changed.has('isDisabled')) {
      this.formInternals.setValue(this.isDisabled ? null : (this.value ?? ''));
    }
  }

  /**
   * `form.reset()` restores the default text, which, as with a native
   * textarea, is the markup's `value` attribute.
   * @internal
   */
  formResetCallback() {
    this.value = this.getAttribute('value') ?? '';
    this.maxLengthValue = this.value.length;
    this.isActive = this.value.length > 0;
  }

  /** Generate the field-note and error-note ids on first need. */
  private ensureNoteIds() {
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
    if (this.errorNote) {
      this.errorNoteId = this.errorNoteId || nanoid();
    }
  }

  /**
   * First updated lifecycle
   * 1. The timeout allows for the slotted elements to load in the DOM
   * 2. Set the padding for the textarea after to element has loaded in the DOM
   * 3. If there is a value, set isActive to true to move the label and get the length and set it to the maxlengthValue
   * 4. If isFocused is true, then autofocus the field on page load
   */
  firstUpdated() {
    /* 1 */
    setTimeout(() => {
      /* 2 */
      this.setInputPadding();
    }, 0);
    /* 3 */
    if (this.value && this.value.length > 0) {
      this.isActive = true;
      this.maxLengthValue = this.value.length;
    }
    /* 4 */
    if (this.isFocused) {
      this.shadowRoot.querySelector<HTMLTextAreaElement>('.al-c-textarea__input').focus();
    }
  }

  /**
   * Handle on change events
   * 1. Update the maxlengthValue as text is being inputted in the field
   * 2. If the value is greater than zero, then set active to true to move the label above the textarea
   * 3. If the value is less than zero, then set active to false and move the label back to its original position
   * 4. Dispatch the custom event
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

    /* 4 */
    this.dispatch({
      eventName: 'onTextareaChange',
      detailObj: {
        value: this.value
      }
    });
  }

  /**
   * Set textarea padding
   * 1. Set the padding-left for the Textarea based on the before slotted content
   * 2. Set the padding-right for the Textarea based on the after slotted content
   * @internal
   */
  setInputPadding() {
    /* 1 */
    const beforeEl = this.shadowRoot.querySelector<HTMLElement>('.al-c-textarea__before');
    if (beforeEl) {
      let beforeWidth;
      if (this.isRequired && this.hideLabel) {
        beforeWidth = beforeEl.clientWidth + 16;
      } else {
        beforeWidth = beforeEl.clientWidth + 24;
      }
      this.style.setProperty('--al-textarea-padding-start', beforeWidth + 'px');
    }
    /* 2 */
    const afterEl = this.shadowRoot.querySelector<HTMLElement>('.al-c-textarea__after');
    if (afterEl) {
      const afterWidth = afterEl.clientWidth + 24;
      this.style.setProperty('--al-textarea-padding-end', afterWidth + 'px');
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-textarea', {
      'al-has-hidden-label': this.hideLabel,
      'al-is-disabled': this.isDisabled,
      'al-is-required': this.isRequired,
      'al-is-error': this.isError,
      'al-is-active': this.isActive
    });

    return html`
      <div class="${componentClassNames}">
        <label class="al-c-textarea__label" for="${this.fieldId}">
          ${this.isRequired ? html`<span class="al-c-textarea__asterisk">*</span>` : html``}
          <span>${this.label}</span>
          ${this.isOptional ? html`<em class="al-c-textarea__optional">(Optional)</em>` : html``}
        </label>
        <div class="al-c-textarea__container">
          <textarea
            class="al-c-textarea__input"
            id="${this.fieldId}"
            name="${ifDefined(this.name)}"
            .value="${ifDefined(this.value)}"
            ?readonly="${this.isReadonly}"
            ?required="${this.isRequired}"
            ?disabled="${this.isDisabled}"
            ?data-disabled=${this.isDisabled}
            ?data-readonly=${this.isReadonly}
            ?data-invalid=${this.isError}
            aria-describedby="${ifDefined(this.describedBy)}"
            placeholder="${ifDefined(this.placeholder)}"
            maxlength="${ifDefined(this.maxLength)}"
            minlength=${ifDefined(this.minLength)}
            @input=${(e: Event) => this.handleOnChange(e)}
            rows=${ifDefined(this.rows)}
            cols=${ifDefined(this.cols)}
            .autofocus=${this.isFocused}
          ></textarea>
          ${this.slotNotEmpty('before') || (this.isRequired && this.hideLabel)
            ? html`
                <div class="al-c-textarea__before">
                  ${this.slotNotEmpty('before') ? html` <slot name="before"></slot> ` : html``}
                  ${this.isRequired && this.hideLabel
                    ? html` <span class="al-c-textarea__asterisk al-c-textarea__asterisk--hidden-label">*</span> `
                    : html``}
                </div>
              `
            : html``}
          ${this.slotNotEmpty('after')
            ? html`
                <div class="al-c-textarea__after">
                  <slot name="after"></slot>
                </div>
              `
            : html``}
        </div>
        ${this.maxLength || this.fieldNote || this.errorNote || this.slotNotEmpty('field-note') || this.slotNotEmpty('error')
          ? html`
              <div class="al-c-textarea__footer">
                <div class="al-c-textarea__field-notes">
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

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALTextarea.el) === undefined) {
  customElements.define(ALTextarea.el, ALTextarea);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-textarea': ALTextarea;
  }
}
