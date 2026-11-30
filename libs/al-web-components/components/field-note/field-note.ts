import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './field-note.scss';

/**
 * Small helper or error text that sits under a form control: the rule the
 * user needs before typing ("Use 8 or more characters"), or what went wrong
 * after ("Enter a valid email address").
 *
 * You rarely place one yourself. `al-input`, `al-textarea`, `al-select`,
 * `al-input-stepper`, `al-file-upload` and the other form components render
 * it for you from their `fieldNote` and `errorNote` properties, and wire the
 * control's `aria-describedby` to it. Use `al-field-note` directly only:
 * - in a form component's `field-note` or `error` slot, to add an icon or
 *   markup the string properties cannot carry; or
 * - under a custom control you built yourself. Then give the note an `id` and
 *   point the control's `aria-describedby` at it, in the same DOM scope;
 *   nothing connects them automatically.
 *
 * Do not use it for page-level or form-level messages (use `al-alert` or
 * `al-banner`), or for body copy (use `al-text-block`).
 *
 * Accessibility: `isError` and `isDisabled` are visual only. The note has no
 * role and is not a live region, so it is announced when its control is
 * focused, not when it appears or changes. An error revealed after the user
 * has left the field is silent until they return to it.
 *
 * @summary Helper or error text under a form control; form components render it for you via fieldNote / errorNote.
 *
 * @slot - The note text. May start with a decorative `al-icon` (for example a warning glyph on an error note); the note lays out its children in a row with a small gap.
 *
 * @cssproperty --al-field-note-color - Text colour. Defaults to `--al-theme-color-content-neutral-weak`; the form components set it to the danger colour on a slotted note while they are in error.
 * @cssproperty --al-field-note-margin-inline-start - Inline-start offset, for aligning the note with indented control text. Defaults to `0`.
 */
export class ALFieldNote extends ALElement {
  static el = 'al-field-note';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Shows the note in the error treatment (danger text colour).
   * Visual only: it adds no role, live region or `aria-invalid`.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Dims the note to the disabled opacity, to match a disabled control.
   * Visual only.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  render() {
    const componentClassNames = this.componentClassNames('al-c-field-note', {
      'al-is-error': this.isError === true,
      'al-is-disabled': this.isDisabled === true
    });

    return html`
      <div class="${componentClassNames}">
        <slot></slot>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALFieldNote.el) === undefined) {
  customElements.define(ALFieldNote.el, ALFieldNote);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-field-note': ALFieldNote;
  }
}
