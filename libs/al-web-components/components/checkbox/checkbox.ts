import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import { FormAssociatedController } from '../../controllers/form-associated';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALFieldNote } from '../field-note/field-note';
import styles from './checkbox.scss';

/**
 * A single checkbox with its label, for a yes/no choice the user confirms later (with a form's
 * submit or an "Apply" button): accepting terms, opting into email, picking several options from
 * a list. It also has a tri-state `isIndeterminate` form for a "select all" checkbox whose
 * children are only partly checked.
 *
 * Inside a `<form>` it is form-associated like a native checkbox: when checked, `name` is
 * submitted with `value` (or `"on"` when no value is set); when unchecked or disabled, nothing is
 * submitted; and `form.reset()` restores the state the `isChecked` attribute gives.
 *
 * Do not use it for a setting that takes effect the moment it is flipped: that is `al-toggle`.
 * For one choice out of several use `al-radio-group`. Two or more related checkboxes belong in an
 * `al-checkbox-group`, which supplies the shared label (legend), field note and error.
 *
 * @summary Checkbox with label, tri-state support and native form participation.
 *
 * @slot - The label text. It stays the checkbox's accessible name even when `hideLabel` hides it visually.
 * @slot field-note - Rich content to show instead of the `fieldNote` text.
 * @slot error - Rich content to show instead of the `errorNote` text. Rendered only while `isError` is set.
 *
 * @fires {CustomEvent<{ checked: boolean; indeterminate: boolean; value: string }>} onCheckboxChange - Fired when the user toggles the checkbox (pointer, Space or Enter). `checked` is the new state; `indeterminate` is always `false` after a user toggle; `value` is the checkbox's `value`. Not fired when `isChecked` is set from code.
 */
export class ALCheckbox extends ALElement {
  static el = 'al-checkbox';

  /**
   * Form-associated: `name`/`value` reach the owning form's FormData, as they do for a native
   * checkbox. The real `<input>` lives in the shadow root, where no form can see it, so before this
   * `name`, `value` and the form submission were inert.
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
   * Whether the checkbox is checked. User interaction toggles it and fires `onCheckboxChange`;
   * setting it from code updates the box silently.
   */
  @property({ type: Boolean })
  accessor isChecked: boolean;

  /**
   * Shows the mixed ("partly checked") state, for a "select all" checkbox whose children are only
   * partly checked. It is rendered on the native input (`indeterminate`) and announced as
   * `aria-checked="mixed"`. The first user toggle clears it; it never comes back on its own.
   */
  @property({ type: Boolean })
  accessor isIndeterminate: boolean;

  /**
   * Shows the error treatment and, while set, renders `errorNote` (or the `error` slot) below the
   * checkbox. Without `isError` the error note is not rendered at all. The danger edge shows
   * whether the box is unchecked, checked or indeterminate.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Disables the checkbox: it cannot be toggled or focused, renders dimmed, and is left out of
   * form submission.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Marks the checkbox as required. The native input inside carries `required`, so assistive
   * technology announces it. It does not block form submission or show a message by itself:
   * validate in your submit handler and set `isError` with an `errorNote`.
   */
  @property({ type: Boolean })
  accessor isRequired: boolean;

  /**
   * Hides the label text visually while keeping it as the checkbox's accessible name. Use it only
   * where the purpose is clear from the context, such as a row-selection checkbox in a table.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * The name the value is submitted under when the checkbox sits in a `<form>`. Reflected to the
   * host attribute, which is what form association reads.
   */
  @property({ reflect: true })
  accessor name: string;

  /**
   * The value submitted with `name` while the checkbox is checked (`"on"` when unset), and the
   * `value` reported in `onCheckboxChange` and by `al-checkbox-group`.
   */
  @property()
  accessor value: string;

  /** Error message shown below the checkbox while `isError` is set. */
  @property()
  accessor errorNote: string;

  /** Helper text shown below the checkbox. The input is described by it (`aria-describedby`). */
  @property()
  accessor fieldNote: string;

  /**
   * The id of the native input inside the component, which its label points at. Generated when
   * omitted; you rarely need to set it, because ids inside the component cannot be referenced
   * from the page.
   */
  @property()
  accessor fieldId: string;

  /**
   * The id given to the rendered field note, which the input's `aria-describedby` points at.
   * Generated when omitted. It is not a reference to an element of yours: to describe the
   * checkbox, use `fieldNote` or the `field-note` slot.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * Generated id for the ERROR note.
   *
   * Separate from `ariaDescribedBy`, which is public API and names the field
   * note. Both can render at once, and `aria-describedby` takes a LIST, so the
   * error needs an id of its own rather than borrowing the field note's.
   */
  private errorNoteId: string;

  connectedCallback() {
    super.connectedCallback();
    this.fieldId = this.fieldId || nanoid();
    /*
     * An errorNote counts too. This used to generate an id only when a
     * `fieldNote` existed, and the error note rendered with no id at all — so a
     * control with an error and no field note showed the message on screen and
     * referenced it from nothing. A validation error that assistive tech cannot
     * reach is the one message that most needs to be announced.
     */
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
    if (this.errorNote) {
      this.errorNoteId = this.errorNoteId || nanoid();
    }
  }

  /**
   * Keep the form value in step with the checkbox, exactly like a native one: the value is
   * submitted while checked and enabled, and nothing at all is submitted otherwise.
   */
  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);
    if (changedProperties.has('isChecked') || changedProperties.has('value') || changedProperties.has('isDisabled')) {
      this.formInternals.setValue(this.isChecked === true && this.isDisabled !== true ? (this.value ?? 'on') : null);
    }
  }

  /**
   * `form.reset()` restores the default checked state, which, as with a native checkbox's
   * `checked` attribute, is the presence of the `isChecked` attribute.
   * @internal
   */
  formResetCallback() {
    this.isChecked = this.hasAttribute('ischecked');
    this.isIndeterminate = this.hasAttribute('isindeterminate');
  }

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
   * Toggles `isChecked`, clears `isIndeterminate` and fires `onCheckboxChange`.
   * @internal
   */
  handleOnChange() {
    this.isChecked = !this.isChecked;
    if (this.isIndeterminate === true) {
      this.isIndeterminate = false;
    }
    this.dispatch({
      eventName: 'onCheckboxChange',
      detailObj: {
        checked: this.isChecked,
        indeterminate: this.isIndeterminate,
        value: this.value
      }
    });
  }

  /**
   * Enter toggles the checkbox too (a native checkbox only responds to Space).
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    if (e.code === 'Enter') {
      this.handleOnChange();
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-checkbox', {
      'al-is-indeterminate': this.isIndeterminate === true,
      'al-is-error': this.isError === true,
      'al-is-disabled': this.isDisabled === true,
      'al-has-hidden-label': this.hideLabel
    });

    /*
     * `.indeterminate` and `aria-checked="mixed"` are BOTH rendered for
     * `isIndeterminate`. It used to be neither — only an `al-is-indeterminate`
     * class — so a tri-state "select all" looked mixed and announced as plain
     * unchecked. `.indeterminate` has no content attribute (there is no
     * `?indeterminate` that could work) and is what paints the native glyph;
     * `aria-checked` is what a screen reader reads. It is left undefined when not
     * indeterminate, so the input's own checked state is announced rather than
     * shadowed by a stale value.
     */
    return html`
      <div class="${componentClassNames}">
        <div class="al-c-checkbox__container">
          <div class="al-c-checkbox__checkbox">
            <input
              class="al-c-checkbox__input"
              type="checkbox"
              id="${this.fieldId}"
              name="${ifDefined(this.name)}"
              .value="${this.value}"
              .checked="${this.isChecked}"
              ?disabled="${this.isDisabled}"
              ?required=${this.isRequired}
              @change=${this.handleOnChange}
              @keydown=${this.handleOnKeydown}
              aria-describedby="${ifDefined(this.describedBy)}"
              .indeterminate=${this.isIndeterminate === true}
              aria-checked=${ifDefined(this.isIndeterminate === true ? 'mixed' : undefined)}
              tabindex="0"
            />
            <span
              class="al-c-checkbox__custom-check"
              ?data-checked=${this.isChecked === true}
              ?data-indeterminate=${this.isIndeterminate === true}
              ?data-invalid=${this.isError === true}
              ?data-disabled=${this.isDisabled === true}
            ></span>
            <span class="al-c-checkbox__ripple"></span>
          </div>
          <label class="al-c-checkbox__label" for="${this.fieldId}">
            <slot></slot>
          </label>
        </div>
        ${this.fieldNote || this.slotNotEmpty('field-note')
          ? html`
              <slot name="field-note">
                <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}> ${this.fieldNote} </${this.fieldNoteEl}>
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
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCheckbox.el) === undefined) {
  customElements.define(ALCheckbox.el, ALCheckbox);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-checkbox': ALCheckbox;
  }
}
