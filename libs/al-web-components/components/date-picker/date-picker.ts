import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import { FormAssociatedController } from '../../controllers/form-associated';
import { TopLayerController } from '../../controllers/top-layer';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALCalendar } from '../calendar/calendar';
import { ALFieldNote } from '../field-note/field-note';
import { ALIconCalendar } from '../icon/icons/calendar';
import { ALIconChevronDown } from '../icon/icons/chevron-down';
import { ALInput } from '../input/input';
import styles from './date-picker.scss';

/**
 * A read-only date field that opens a calendar popup: the user picks one day, and the field shows
 * it in `dateFormat` (for example `Nov 29, 2026`). Use it for a single date in a form or a filter
 * bar: a ship date, a due date, "orders placed on".
 *
 * The field opens and closes the calendar on click, Enter or Space; picking a day sets `value`,
 * fires `onDatePickerChange`, closes the calendar and returns focus to the field; Escape or a
 * click outside closes it without a change. Inside a `<form>` it is form-associated: `name` is
 * submitted with the displayed `value`.
 *
 * The open calendar renders in the top layer (the Popover API, anchored to the field), so a date
 * picker is safe inside `al-card` (`overflow: hidden`) or a scrolling region: no ancestor clips
 * the calendar. Up to the small breakpoint it is a full-screen overlay instead. In a browser
 * without the Popover API it falls back to absolute positioning, which such a container clips.
 *
 * Do not use it for a date range or a period such as "last 30 days" (there is no range picker:
 * offer presets in an `al-select`), for a date and a time together (`al-date-time-picker`), or
 * when a calendar should stay visible on the page (`al-calendar`).
 *
 * @summary Read-only date field with a calendar popup; single date, formatted by `dateFormat`.
 *
 * @slot field-note - Rich content to show instead of the `fieldNote` text.
 * @slot error - Rich content to show instead of the `errorNote` text. Rendered only while `isError` is set.
 *
 * @fires {CustomEvent<{ activeCalendar: boolean }>} onDatePickerOpen - Fired when the calendar popup opens. `activeCalendar` is always `true`.
 * @fires {CustomEvent<{ activeCalendar: boolean }>} onDatePickerClose - Fired when the calendar popup closes (the field toggled, Escape, or a click outside). `activeCalendar` is always `false`.
 * @fires {CustomEvent<{ value: string }>} onDatePickerChange - Fired when the user picks a day. `value` is the date formatted with `dateFormat`.
 *
 * @cssproperty --al-date-picker-popup-offset-bottom - Gap between the field and a popup that opens below it. Defaults to `--al-semantic-space-3xs`. Set it on the al-date-picker element.
 * @cssproperty --al-date-picker-popup-offset-top - Gap between the field and a popup that flips above it for lack of room. Defaults to `--al-semantic-space-xs`. Set it on the al-date-picker element.
 */
export class ALDatePicker extends ALElement {
  static el = 'al-date-picker';

  /**
   * Form-associated: `name` and `value` reach the owning form's FormData. The inner al-input lives
   * in the shadow root, where no form can see it, so `name` used to submit nothing.
   */
  static formAssociated = true;

  /** @internal */
  protected formInternals = new FormAssociatedController(this);

  /**
   * Shows the open calendar popup in the top layer, anchored to the field.
   * @internal
   */
  protected readonly topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-date-picker__body'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-date-picker__popup'),
    isOpen: () => this.isActiveCalendar === true,
    close: () => {
      if (this.isActiveCalendar) this.toggleActiveCalendar();
    }
  });

  private elementMap = register({
    elements: [
      [ALInput.el, ALInput],
      [ALFieldNote.el, ALFieldNote],
      [ALCalendar.el, ALCalendar],
      [ALIconCalendar.el, ALIconCalendar],
      [ALIconChevronDown.el, ALIconChevronDown]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private inputEl = unsafeStatic(this.elementMap.get(ALInput.el));

  /**
   * A11y — id of the calendar popup, referenced by the field's
   * `aria-controls`. The field is the combobox that opens a `dialog`
   * (WAI-ARIA "date picker combobox"): it previously announced as a plain
   * read-only text field, with no `aria-expanded` and no `aria-haspopup`, so
   * nothing told a screen-reader user that a calendar opens.
   */
  private popupId = nanoid();
  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));
  private calendarEl = unsafeStatic(this.elementMap.get(ALCalendar.el));
  private iconCalendarEl = unsafeStatic(this.elementMap.get(ALIconCalendar.el));
  private iconChevronDownEl = unsafeStatic(this.elementMap.get(ALIconChevronDown.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /** The id given to the field. Generated when omitted. */
  @property()
  accessor fieldId: string;

  /**
   * The visible label of the field, also the accessible name of the calendar popup. Always set it
   * to what the date is for ("Ship date"); the default is a placeholder.
   */
  @property()
  accessor label: string = 'Date';

  /**
   * Hides the label visually while keeping it as the field's accessible name. Use it only where a
   * visible heading already says what the date is for.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * The name `value` is submitted under when the picker sits in a `<form>`. Reflected to the host
   * attribute, which is what form association reads.
   */
  @property({ reflect: true })
  accessor name: string;

  /**
   * The date shown in the field, formatted with `dateFormat` (for example `Nov 29, 2026`). Picking
   * a day sets it. Setting it fills the field's text only: use `setActiveDate` to also highlight
   * that day in the calendar.
   */
  @property()
  accessor value: string;

  /** Hint text shown in the empty field, such as the expected format. It is not a label. */
  @property()
  accessor placeholder: string;

  /** Helper text shown below the field. */
  @property()
  accessor fieldNote: string;

  /** Error message shown below the field while `isError` is set. */
  @property()
  accessor errorNote: string;

  /**
   * The id given to the rendered field note, referenced by the field's `aria-describedby`.
   * Generated when omitted. It is not a reference to an element of yours.
   */
  @property()
  accessor ariaDescribedBy: string;

  /** Marks the field required: an asterisk is added to the label and the input is `required`. */
  @property({ type: Boolean })
  accessor isRequired: boolean;

  /** Adds "(Optional)" after the label. */
  @property({ type: Boolean })
  accessor isOptional: boolean;

  /**
   * Disables the field: it cannot open the calendar, renders dimmed, and is left out of form
   * submission.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Shows the error treatment and, while set, renders `errorNote` (or the `error` slot) below the
   * field.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Set to `true` once the user picks a date (it does NOT mean the calendar is open). Nothing in
   * the library styles it any more; it remains, with its `al-is-active` class, only for consumer
   * CSS that keyed on it.
   *
   * @deprecated Read `value` to know whether a date is set. `isActive` means "open" everywhere
   * else in the library (al-dialog, al-drawer, al-command-palette).
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Whether the calendar popup is open.
   * @internal
   */
  @state()
  accessor isActiveCalendar: boolean;

  /**
   * The last date the user picked, formatted with `dateFormat` (the same string as `value`).
   */
  @property()
  accessor selectedDate: string;

  /**
   * A date to highlight as selected in the calendar, such as `2026/11/29` (or a `Date`). Set it
   * with `value` to show an initial selection.
   */
  @property()
  accessor setActiveDate: string | Date;

  /**
   * The picked day as a `Date`, as the calendar reported it.
   * @internal
   */
  @state()
  accessor rawDateValue: any;

  /** @internal */
  @state()
  accessor originalRawValue: any;

  /** @internal */
  @state()
  accessor originalValue: any;

  /**
   * Has no effect on al-date-picker: the field and the form value both use `dateFormat`.
   *
   * @deprecated Not read by al-date-picker. (al-date-time-picker uses its own `isoFormat`.)
   */
  @property()
  accessor isoFormat: string = 'yyyy-MM-dd';

  /**
   * How the picked date is written in the field, in `value` and in `onDatePickerChange`
   * (date-fns tokens): `MMM dd, yyyy` (the default, `Nov 29, 2026`), `MM/dd/yyyy`, `dd/MM/yyyy`,
   * `yyyy/MM/dd`, `MMM dd yyyy` or `dd MMM yyyy`.
   */
  @property()
  accessor dateFormat: 'MMM dd, yyyy' | 'MM/dd/yyyy' | 'dd/MM/yyyy' | 'yyyy/MM/dd' | 'MMM dd yyyy' | 'dd MMM yyyy' = 'MMM dd, yyyy';

  /**
   * The earliest day that can be picked, such as `2026/01/01` (or a `Date`); earlier days are
   * disabled. Without it the limit is the start of the year `multiYear` years ago.
   */
  @property()
  accessor disabledMinDate: string | Date;

  /**
   * The latest day that can be picked, such as `2026/12/31` (or a `Date`); later days are
   * disabled. Without it the limit is the end of the year `multiYear` years ahead.
   */
  @property()
  accessor disabledMaxDate: string | Date;

  /**
   * How many years before and after the current year the calendar offers when no
   * `disabledMinDate` / `disabledMaxDate` is set.
   */
  @property({ type: Number })
  accessor multiYear: number = 3;

  /** Accessible name of the calendar's previous-month button. Translate it with the page. */
  @property()
  accessor previousButtonText: string = 'Previous Month';

  /** Accessible name of the calendar's next-month button. Translate it with the page. */
  @property()
  accessor nextButtonText: string = 'Next Month';

  /** Shows the weekday headings as one letter ("M") instead of the short name ("Mon"). */
  @property({ type: Boolean })
  accessor isDayShortHand: boolean;

  /** Starts each calendar week on Monday instead of Sunday. */
  @property({ type: Boolean })
  accessor startOnMonday: boolean;

  /** @internal */
  @query('.al-c-date-picker__popup')
  accessor popup: HTMLElement;

  /** @internal */
  @query('.al-c-date-picker__input')
  accessor input: ALInput;

  /**
   * Initializations
   * 1. Binds the 'handleOnClickOutside' method to the component instance
   */
  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this); /* 1 */
  }

  /**
   * Connected callback
   * 1. Attaches a mousedown event listener for handling clicks outside the component
   * 2. Dynamically sets 'fieldId' and 'ariaDescribedBy' attributes for Accessibility
   */
  connectedCallback() {
    super.connectedCallback();
    document.addEventListener('mousedown', this.handleOnClickOutside, false); /* 1 */
    /* 2 */
    this.fieldId = this.fieldId || nanoid();
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
  }

  /**
   * Disconnected callback
   * 1. Removes event listeners for handling clicks outside
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    /* 1 */
    document.removeEventListener('mousedown', this.handleOnClickOutside, false);
  }

  /**
   * Keep the form value in step with the field: the displayed `value` is submitted under `name`,
   * and nothing is submitted while the field is empty or disabled.
   */
  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);
    if (changedProperties.has('value') || changedProperties.has('isDisabled')) {
      this.formInternals.setValue(this.value && this.isDisabled !== true ? this.value : null);
    }
  }

  /**
   * Opens the calendar popup when it is closed and closes it when it is open, firing
   * `onDatePickerOpen` / `onDatePickerClose`. Does nothing while `isDisabled` is set.
   */
  toggleActiveCalendar() {
    /* A disabled field neither toggles nor reports a change it did not make. */
    if (this.isDisabled) {
      return;
    }
    this.isActiveCalendar = !this.isActiveCalendar;
    this.setDynamicPosition();

    if (this.isActiveCalendar) {
      this.dispatch({
        eventName: 'onDatePickerOpen',
        detailObj: {
          activeCalendar: this.isActiveCalendar
        }
      });
    } else {
      this.dispatch({
        eventName: 'onDatePickerClose',
        detailObj: {
          activeCalendar: this.isActiveCalendar
        }
      });
    }
  }

  /**
   * Enter or Space on the field opens or closes the calendar.
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    if (e.code === 'Enter' || e.code === 'Space') {
      this.toggleActiveCalendar();
    }
  }

  /**
   * Escape anywhere in the picker closes an open calendar and returns focus to the field. (There
   * was no keyboard way to dismiss the popup from inside the calendar.)
   */
  private handleOnEscape(e: KeyboardEvent) {
    if (e.code === 'Escape' && this.isActiveCalendar) {
      e.preventDefault();
      /* Consumed: an enclosing al-dialog listens for Escape on the document and would close too. */
      e.stopPropagation();
      this.toggleActiveCalendar();
      this.input?.shadowRoot?.querySelector<HTMLInputElement>('input')?.focus();
    }
  }

  /**
   * Closes the calendar on a press outside the picker.
   * @internal
   */
  handleOnClickOutside(e: MouseEvent) {
    /* 1 */
    if (this.isActiveCalendar) {
      const didClickInside = e.composedPath().includes(this.shadowRoot.host); /* 2 */
      /* 3 */
      if (!didClickInside) {
        /* 4 */
        this.toggleActiveCalendar();
      }
    }
  }

  /**
   * Opens the popup above the field when there is no room below it.
   * @internal
   */
  setDynamicPosition() {
    /* 1 */
    setTimeout(() => {
      if (this.popup) {
        /* 2 */
        this.popup.classList.remove('al-c-date-picker__popup--top');
        const body = this.closest('#root-inner') || document.querySelector('body');
        const bodyRect = body.getBoundingClientRect();
        const calendarPopup = this.popup.getBoundingClientRect();

        /* 3 — both rects are viewport-relative. This compared the popup's viewport `bottom` with
           the body's document `height`, so once the page was scrolled it never flipped, and a
           top-layer popup (which does not make the page longer) ran past the end of the page
           where no scrolling could reach it. */
        if (bodyRect.height > calendarPopup.height && calendarPopup.bottom > bodyRect.bottom) {
          this.popup.classList.add('al-c-date-picker__popup--top');
        }
      }
    }, 1);
  }

  /**
   * Takes the calendar's pick into `selectedDate` / `value` and fires `onDatePickerChange`.
   * @internal
   */
  handleOnChangeDate(e: CustomEvent) {
    this.selectedDate = e.detail.value;
    this.rawDateValue = e.detail.rawDate;
    this.value = this.selectedDate;
    this.isActive = true;
    this.dispatch({
      eventName: 'onDatePickerChange',
      detailObj: {
        value: this.value
      }
    });
    /* A pick completes the task: close the popup and hand focus back to the field, as a native
       date input does. The popup used to stay open over the page after a choice. */
    if (this.isActiveCalendar) {
      this.toggleActiveCalendar();
      this.input?.shadowRoot?.querySelector<HTMLInputElement>('input')?.focus();
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-date-picker', {
      'al-has-hidden-label': this.hideLabel,
      'al-is-disabled': this.isDisabled,
      'al-is-required': this.isRequired,
      'al-is-error': this.isError,
      'al-is-active-calendar': this.isActiveCalendar,
      'al-is-active': this.isActive
    });

    return html`
      <div class="${componentClassNames}" @keydown=${this.handleOnEscape}>
        <div class="al-c-date-picker__body">
          <${this.inputEl}
            class="al-c-date-picker__input"
            label="${this.label}"
            id="${this.fieldId}"
            name="${ifDefined(this.name)}"
            value="${ifDefined(this.value)}"
            ?hideLabel="${this.hideLabel}"
            ?isReadonly=${true}
            ?isRequired="${this.isRequired}"
            ?isOptional="${this.isOptional}"
            ?isDisabled="${this.isDisabled}"
            ?isError="${this.isError}"
            aria-describedby="${ifDefined(this.ariaDescribedBy)}"
            role="combobox"
            aria-haspopup="dialog"
            aria-expanded=${this.isActiveCalendar === true}
            aria-controls=${ifDefined(this.isActiveCalendar ? this.popupId : undefined)}
            placeholder="${ifDefined(this.placeholder)}"
            @click=${this.toggleActiveCalendar}
            @keydown=${this.handleOnKeydown}
            ref="inputField"
            ?isActive="${this.isActive}"
          >
            <${this.iconCalendarEl} slot="before"></${this.iconCalendarEl}>
            <${this.iconChevronDownEl} size="lg" slot="after" class="al-c-date-picker__icon-arrow"></${this.iconChevronDownEl}>
          </${this.inputEl}>
          <div class="al-c-date-picker__popup" id=${this.popupId} ?hidden="${!this.isActiveCalendar}" role="dialog" aria-label=${this.label || 'Choose date'}>
            <div class="al-c-date-picker__popup-body">
              <${this.calendarEl}
                class="al-c-date-picker__calendar"
                @onCalendarChange=${this.handleOnChangeDate}
                .setActiveDate=${this.setActiveDate}
                .disabledMinDate=${this.disabledMinDate}
                .disabledMaxDate=${this.disabledMaxDate}
                .multiYear=${this.multiYear}
                .previousButtonText=${this.previousButtonText}
                .nextButtonText=${this.nextButtonText}
                .dateFormat=${this.dateFormat}
                ?isDayShortHand=${this.isDayShortHand}
                ?startOnMonday=${this.startOnMonday}
              ></${this.calendarEl}>
            </div>
          </div>
        </div>
        ${
          this.fieldNote || this.slotNotEmpty('field-note')
            ? html`
          <slot name="field-note">
            <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}>${this.fieldNote}</${this.fieldNoteEl}>
          </slot>
        `
            : html``
        }
        ${
          (this.errorNote || this.slotNotEmpty('error')) && this.isError
            ? html`
          <slot name="error">
            <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true}>${this.errorNote}</${this.fieldNoteEl}>
          </slot>
        `
            : html``
        }
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDatePicker.el) === undefined) {
  customElements.define(ALDatePicker.el, ALDatePicker);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-date-picker': ALDatePicker;
  }
}
