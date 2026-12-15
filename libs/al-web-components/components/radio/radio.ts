import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALFieldNote } from '../field-note/field-note';
import styles from './radio.scss';

/**
 * The owning `<al-radio-group>`, as a radio sees it. Typed structurally because radio-group.ts
 * imports this module, so importing it back would be circular.
 */
interface ALRadioGroupHost extends HTMLElement {
  syncTabStops(): void;
  readonly radios: ALRadio[];
}

/**
 * One option of a single-choice question: a radio button with its label (the
 * default slot), an optional field note and an optional error note.
 *
 * Put the options of one question inside an `<al-radio-group label="…">`,
 * which supplies the fieldset and legend that name the question, one tab stop,
 * arrow-key selection and `onRadioGroupChange`. Radios outside a group that
 * share a `name` (in the same document or shadow root, and the same form)
 * behave like a native radio group: checking one unchecks the others, the
 * group is one tab stop (the checked radio, or the first enabled one), and the
 * arrow keys move the selection.
 *
 * Do not use it for an option that can be turned off on its own or for
 * several independent choices (use `al-checkbox`), for an on/off setting that
 * applies immediately (use `al-toggle`), or for a long list of options (use
 * `al-select`).
 *
 * Note: the radio is not form-associated; its value does not reach `FormData`.
 * Read the checked radio's `value` from `onRadioChange` or `onRadioGroupChange`.
 *
 * @summary A radio button: one option of a single-choice question, usually inside al-radio-group.
 *
 * @slot - The option's label text.
 * @slot field-note - Replaces the `fieldNote` text with custom content (such as an `al-field-note` with an icon).
 * @slot error - Replaces the `errorNote` text with custom content.
 *
 * @fires {CustomEvent<{ checked: boolean; name: string; value: string }>} onRadioChange - Fired when this radio becomes checked by the user: a click or Space, Enter, or an arrow key that moves the selection onto it. `e.detail` carries `checked` (true), the radio's `name` and its `value`. Bubbles and is composed. Not fired when `isChecked` is set directly.
 */
export class ALRadio extends ALElement {
  static el = 'al-radio';

  private elementMap = register({
    elements: [
      [ALFieldNote.el, ALFieldNote]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Whether the radio is checked. Checking one (by the user or by setting this) unchecks the
   * other radios of its group. Activating a checked radio leaves it checked: a radio is only
   * unchecked by choosing another.
   */
  @property({ type: Boolean })
  accessor isChecked: boolean;

  /**
   * Whether the radio shows the error treatment. Set it with an `errorNote`; inside a group, set
   * the error on the group instead. The danger edge shows whether or not the radio is checked.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Whether the radio is disabled: it cannot be checked, focused or reached with the arrow keys.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Whether a choice is required: sets `required` on the input for constraint validation.
   * Inside a group, set it on the group, which passes it to every radio.
   */
  @property({ type: Boolean })
  accessor isRequired: boolean;

  /**
   * The name shared by the radios of one question. Radios outside an al-radio-group that share a
   * name (in the same root and form) form a group of their own.
   */
  @property()
  accessor name: string;

  /**
   * The value this option stands for, reported as `e.detail.value` of `onRadioChange` and
   * `onRadioGroupChange`.
   */
  @property()
  accessor value: string;

  /**
   * Whether the label is visually hidden. It stays the radio's accessible name.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * Error text shown below the radio (with the `error` slot as an alternative). Pair it with `isError`.
   */
  @property()
  accessor errorNote: string;

  /**
   * Helper text shown below the radio, referenced by the input's `aria-describedby`.
   */
  @property()
  accessor fieldNote: string;

  /**
   * The id of the radio's input, which its `<label>` points at. A unique id is generated when omitted.
   */
  @property()
  accessor fieldId: string;

  /**
   * The id given to the field note, which the input references with `aria-describedby`. Generated
   * when a `fieldNote` is set; it is not a reference to an element of yours.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * Whether this radio's input is its group's single tab stop (`tabindex` is left to the browser)
   * or one of the radios the arrow keys reach instead (`tabindex="-1"`). Kept by the owning
   * al-radio-group, or by the sync between standalone radios that share a `name`.
   *
   * The input used to carry a hard-coded `tabindex="0"`, and each input sits in its own shadow
   * root where the browser's one-tab-stop-per-group rule cannot see the others, so Tab visited
   * every radio of a group.
   * @internal
   */
  @state()
  accessor _isTabStop: boolean = true;

  /**
   * The al-radio-group that owns this radio, set by that group.
   * @internal
   */
  _group: ALRadioGroupHost | null = null;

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
  }

  /**
   * Updated lifecycle
   * 1. A radio that becomes checked unchecks the others of its group — the platform rule for
   *    radios with one name, which never applied across shadow roots
   * 2. Re-pick the group's tab stop when the checked or disabled state (or the name) changes
   */
  updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    /* 1 */
    if (changedProperties.has('isChecked') && this.isChecked) {
      for (const peer of this.groupRadios()) {
        if (peer !== this && peer.isChecked) {
          peer.isChecked = false;
        }
      }
    }
    /* 2 */
    if (changedProperties.has('isChecked') || changedProperties.has('isDisabled') || changedProperties.has('name')) {
      if (this._group) {
        this._group.syncTabStops();
      } else {
        this.syncStandaloneGroup();
      }
    }
  }

  /**
   * Whether this radio belongs to an al-radio-group (which then owns tab stops and arrow keys).
   * Detected from the group's class rather than its tag, so a versioned tag is recognised too.
   * @internal
   */
  isInRadioGroup(): boolean {
    if (this._group) {
      return true;
    }
    for (let node = this.parentElement; node; node = node.parentElement) {
      if ((node.constructor as { isRadioGroup?: boolean }).isRadioGroup === true) {
        return true;
      }
    }
    return false;
  }

  /**
   * The radios of this radio's group: its al-radio-group's radios, or the standalone radios that
   * share its `name` in the same root and form. A lone radio is a group of one.
   * @internal
   */
  groupRadios(): ALRadio[] {
    if (this._group) {
      return this._group.radios;
    }
    if (this.isInRadioGroup() || !this.name) {
      return [this];
    }
    const root = this.getRootNode() as Document | ShadowRoot;
    if (!root || typeof (root as ParentNode).querySelectorAll !== 'function') {
      return [this];
    }
    const form = this.closest('form');
    return (Array.from((root as ParentNode).querySelectorAll(this.localName)) as ALRadio[]).filter(
      (radio) =>
        radio.name === this.name && radio.closest('form') === form && typeof radio.isInRadioGroup === 'function' && !radio.isInRadioGroup()
    );
  }

  /**
   * Give a standalone same-name group one tab stop: the checked enabled radio, else the first enabled one.
   * @internal
   */
  syncStandaloneGroup() {
    if (this.isInRadioGroup()) {
      return;
    }
    const peers = this.groupRadios();
    const checked = peers.find((radio) => radio.isChecked && !radio.isDisabled);
    const stop = checked ?? peers.find((radio) => !radio.isDisabled) ?? this;
    for (const radio of peers) {
      radio._isTabStop = radio === stop;
    }
  }

  /**
   * Move focus to this radio's input.
   * @internal
   */
  focusInput() {
    this.shadowRoot?.querySelector<HTMLInputElement>('.al-c-radio__input:not(:disabled)')?.focus();
  }

  /**
   * Check this radio and fire `onRadioChange` — what a user action does.
   * 1. Set the checked state
   * 2. Dispatch the custom event
   * @internal
   */
  toggleChecked() {
    this.isChecked = true; /* 1 */
    /* 2 */
    this.dispatch({
      eventName: 'onRadioChange',
      detailObj: {
        checked: this.isChecked,
        name: this.name,
        value: this.value
      }
    });
  }

  /**
   * Handle on change of the radio item
   * - Check the item
   * @internal
   */
  handleOnChange() {
    this.toggleChecked();
  }

  /**
   * Handle on keydown of the radio item
   * 1. Enter checks an unchecked radio (a convenience on top of the native Space)
   * 2. Standalone radios that share a name: the arrow keys check and focus the next or previous
   *    enabled radio, wrapping at the ends, as a native radio group does. Inside an
   *    al-radio-group the group handles the arrows.
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    /* 1 */
    if (!this.isChecked && e.code === 'Enter') {
      this.toggleChecked();
      return;
    }
    /* 2 */
    const step = e.code === 'ArrowDown' || e.code === 'ArrowRight' ? 1 : e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 0;
    if (!step || this.isInRadioGroup()) {
      return;
    }
    const enabled = this.groupRadios().filter((radio) => !radio.isDisabled);
    if (enabled.length < 2) {
      return;
    }
    e.preventDefault();
    const next = enabled[(enabled.indexOf(this) + step + enabled.length) % enabled.length];
    next.toggleChecked();
    next.focusInput();
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-radio', {
      'al-is-error': this.isError === true,
      'al-is-disabled': this.isDisabled === true,
      'al-has-hidden-label': this.hideLabel
    });

    return html`
      <div class="${componentClassNames}">
        <div class="al-c-radio__container">
          <div class="al-c-radio__radio">
            <input
              class="al-c-radio__input"
              type="radio"
              id="${this.fieldId}"
              name="${ifDefined(this.name)}"
              .value="${this.value}"
              .checked="${this.isChecked}"
              ?disabled="${this.isDisabled}"
              ?required=${this.isRequired}
              @change=${this.handleOnChange}
              @keydown=${this.handleOnKeydown}
              aria-describedby="${ifDefined(this.ariaDescribedBy)}"
              tabindex=${ifDefined(this._isTabStop ? undefined : '-1')}
            />
            <span
              class="al-c-radio__custom-radio"
              ?data-checked=${this.isChecked === true}
              ?data-invalid=${this.isError === true}
              ?data-disabled=${this.isDisabled === true}
            ></span>
            <span class="al-c-radio__ripple"></span>
          </div>
          <label class="al-c-radio__label" for="${this.fieldId}">
            <slot></slot>
          </label>
        </div>
        ${(this.fieldNote || this.slotNotEmpty('field-note')) &&
        html`
          <slot name="field-note">
            <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}> ${this.fieldNote} </${this.fieldNoteEl}>
          </slot>
        `}
        ${(this.errorNote || this.slotNotEmpty('error')) &&
        html`
          <slot name="error">
            <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true}> ${this.errorNote} </${this.fieldNoteEl}>
          </slot>
        `}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALRadio.el) === undefined) {
  customElements.define(ALRadio.el, ALRadio);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-radio': ALRadio;
  }
}
