import { format } from 'date-fns';
import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import { FormAssociatedController } from '../../controllers/form-associated';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALLayout } from '../layout/layout';
import { ALButton } from '../button/button';
import { ALCalendar } from '../calendar/calendar';
import { ALFieldNote } from '../field-note/field-note';
import { ALIconCalendar } from '../icon/icons/calendar';
import { ALIconChevronDown } from '../icon/icons/chevron-down';
import { ALInput } from '../input/input';
import { ALTimeSelectorList } from '../time-selector-list/time-selector-list';
import styles from './date-time-picker.scss';

/**
 * A read-only field that opens a popup with a calendar and a list of times: the user picks a day
 * and a time slot, then confirms with Apply (or discards with Cancel). The field shows the result
 * as `dateFormat` plus the time, for example `Nov 29, 2026 4:30 PM`. Use it for one moment in time
 * on a slot grid: a delivery window, a pickup time, an appointment.
 *
 * The field opens and closes the popup on click, Enter or Space. Picking a day moves focus to the
 * time list; once a day and a time are picked, Apply is enabled and focused. The field text
 * updates as the user picks. Apply confirms; Cancel or Escape closes the popup and reverts the
 * field to the last applied date and time (when there is one); a click outside just closes it.
 * Times are listed every `timeIncrements` minutes, for the whole day or between `timeStart` and
 * `timeEnd`, in 12- or 24-hour form (`is24HourFormat`). Inside a `<form>` it is form-associated:
 * `name` is submitted with the displayed `value`.
 *
 * Do not use it for a date alone (`al-date-picker`), for a time alone (`al-time-selector-list`), or
 * for a range or period (there is no range picker: offer presets in an `al-select`).
 *
 * @summary Read-only field with a calendar plus time-slot popup and Apply/Cancel confirmation.
 *
 * @slot field-note - Rich content to show instead of the `fieldNote` text.
 * @slot error - Rich content to show instead of the `errorNote` text. Rendered only while `isError` is set.
 *
 * @fires {CustomEvent<{ activeCalendar: boolean }>} onDateTimePickerOpen - Fired when the popup opens. `activeCalendar` is always `true`.
 * @fires {CustomEvent<{ activeCalendar: boolean }>} onDateTimePickerClose - Fired when the popup closes (Apply, Cancel, Escape, the field toggled, or a click outside). `activeCalendar` is always `false`. There is no separate "applied" event: read `value` here.
 * @fires {CustomEvent<{ value: string }>} onDateTimePickerDateChange - Fired when the user picks a day. `value` is the field's new text: the date, plus the time when one is already picked.
 * @fires {CustomEvent<{ value: string }>} onDateTimePickerTimeChange - Fired when the user picks a time. `value` is the field's new text: the date plus the time, or the time alone when no day is picked yet.
 *
 * @cssproperty --al-date-time-picker-popup-offset-bottom - Gap between the field and a popup that opens below it. Defaults to `--al-semantic-space-3xs`. Set it on the al-date-time-picker element.
 * @cssproperty --al-date-time-picker-popup-offset-top - Gap between the field and a popup that flips above it for lack of room. Defaults to `--al-semantic-space-xs`. Set it on the al-date-time-picker element.
 */
export class ALDateTimePicker extends ALElement {
  static el = 'al-date-time-picker';

  /**
   * Form-associated: `name` and `value` reach the owning form's FormData. The inner al-input lives
   * in the shadow root, where no form can see it, so `name` used to submit nothing.
   */
  static formAssociated = true;

  /** @internal */
  protected formInternals = new FormAssociatedController(this);

  /** Id of the popup, referenced by the field's `aria-controls`. */
  private popupId = nanoid();

  private elementMap = register({
    elements: [
      [ALInput.el, ALInput],
      [ALFieldNote.el, ALFieldNote],
      [ALCalendar.el, ALCalendar],
      [ALIconCalendar.el, ALIconCalendar],
      [ALIconChevronDown.el, ALIconChevronDown],
      [ALTimeSelectorList.el, ALTimeSelectorList],
      [ALLayout.el, ALLayout],
      [ALButton.el, ALButton]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private inputEl = unsafeStatic(this.elementMap.get(ALInput.el));
  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));
  private calendarEl = unsafeStatic(this.elementMap.get(ALCalendar.el));
  private iconCalendarEl = unsafeStatic(this.elementMap.get(ALIconCalendar.el));
  private iconChevronDownEl = unsafeStatic(this.elementMap.get(ALIconChevronDown.el));
  private timeSelectorListEl = unsafeStatic(this.elementMap.get(ALTimeSelectorList.el));
  private layoutEl = unsafeStatic(this.elementMap.get(ALLayout.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /** The id given to the field. Generated when omitted. */
  @property()
  accessor fieldId: string;

  /**
   * The visible label of the field, also the accessible name of the popup. Always set it to what
   * the moment is for ("Delivery window"); the default is a placeholder.
   */
  @property()
  accessor label: string = 'Date and Time';

  /**
   * Hides the label visually while keeping it as the field's accessible name. Use it only where a
   * visible heading already says what the field is for.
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
   * The text shown in the field: the picked date (in `dateFormat`) and time, such as
   * `Nov 29, 2026 4:30 PM`. Picking sets it. Setting it fills the field's text only: use
   * `setActiveDate` / `setActiveTime` to also highlight that day and time in the popup.
   */
  @property()
  accessor value: string;

  /** Hint text shown in the empty field. It is not a label. */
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
   * Disables the field: it cannot open the popup, renders dimmed, and is left out of form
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
   * Set to `true` once the user picks a date or a time (it does NOT mean the popup is open).
   * Nothing in the library styles it any more; it remains, with its `al-is-active` class, only for
   * consumer CSS that keyed on it.
   *
   * @deprecated Read `value` to know whether a moment is set. `isActive` means "open" everywhere
   * else in the library (al-dialog, al-drawer, al-command-palette).
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Whether the popup is open.
   * @internal
   */
  @state()
  accessor isActiveCalendar: boolean;

  /** The last day the user picked, formatted with `dateFormat`. */
  @property()
  accessor selectedDate: string;

  /**
   * The last time the user picked, as shown in the time list.
   * @internal
   */
  @state()
  accessor selectedTime: any;

  /**
   * A day to highlight as selected in the calendar, such as `2026/11/29` (or a `Date`).
   */
  @property()
  accessor setActiveDate: string | Date;

  /**
   * A time to highlight as selected in the time list, in 24-hour `HH:mm` form: `16:00` for 4 PM.
   */
  @property()
  accessor setActiveTime: string;

  /** @internal */
  @state()
  accessor rawDateValue: any;

  /** @internal */
  @state()
  accessor originalRawValue: any;

  /** @internal */
  @state()
  accessor originalValue: any;

  /** @internal */
  @state()
  accessor originalTime: any;

  /**
   * The date-fns format used internally to re-highlight the previously applied day when the user
   * cancels. Leave it at the default; it does not change what the field shows (that is
   * `dateFormat`).
   */
  @property()
  accessor isoFormat: string = 'yyyy-MM-dd';

  /**
   * How the picked date is written in the field and in `value` (date-fns tokens): `MMM dd, yyyy`
   * (the default, `Nov 29, 2026`), `MM/dd/yyyy`, `dd/MM/yyyy`, `yyyy/MM/dd`, `MMM dd yyyy` or
   * `dd MMM yyyy`.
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

  /**
   * True below a 480px-wide window, where the time list is laid out in a row.
   * @internal
   */
  @state()
  accessor isSmallScreen: boolean;

  /** @internal */
  @state()
  accessor isCancelled: boolean;

  /** Lists and shows times in 24-hour form (`16:30`) instead of 12-hour form (`4:30 PM`). */
  @property({ type: Boolean })
  accessor is24HourFormat: boolean;

  /** Minutes between the listed times: `30` (the default) lists 9:00, 9:30, 10:00… */
  @property({ type: Number })
  accessor timeIncrements: number = 30;

  /**
   * The first hour listed, 0-23: `9` starts the list at 9:00 AM. Applies only together with
   * `timeEnd`; with either missing, the whole day is listed.
   */
  @property({ type: Number })
  accessor timeStart: number;

  /**
   * The last hour listed, 0-23: `17` ends the list at 5:00 PM. Applies only together with
   * `timeStart`.
   */
  @property({ type: Number })
  accessor timeEnd: number;

  /** Heading shown above the time list. */
  @property()
  accessor timeSelectorLabel: string = 'Time';

  /** Text of the popup's Cancel button. Translate it with the page. */
  @property()
  accessor cancelLabel: string = 'Cancel';

  /** Text of the popup's Apply button, which confirms the picked date and time. */
  @property()
  accessor submitLabel: string = 'Apply';

  /**
   * Whether Apply is disabled (until both a day and a time are picked).
   * @internal
   */
  @state()
  accessor disabledSubmit: boolean = true;

  /** @internal */
  @query('.al-c-date-time-picker__popup')
  accessor popup: HTMLElement;

  /** @internal */
  @query('.al-c-date-time-picker__time-selector-list')
  accessor timeSelectorList: ALTimeSelectorList;

  /** @internal */
  @query('.al-c-date-time-picker__input')
  accessor input: ALInput;

  /**
   * Initializations
   * 1. Binds the 'handleOnClickOutside' method to the component instance
   */
  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this); /* 1 */
    /* Bound too: it is a window listener, and unbound `this` was the window, so a resize never
       reached the component (only the first measurement in firstUpdated did). */
    this.handleOnResize = this.handleOnResize.bind(this);
  }

  /**
   * Connected callback
   * 1. Attaches a mousedown event listener for handling clicks outside the component
   * 2. Attaches a window resize event listener
   * 3. Dynamically sets 'fieldId' and 'ariaDescribedBy' attributes for Accessibility
   */
  connectedCallback() {
    super.connectedCallback();
    document.addEventListener('mousedown', this.handleOnClickOutside, false); /* 1 */
    window.addEventListener('resize', this.handleOnResize); /* 2 */
    /* 3 */
    this.fieldId = this.fieldId || nanoid();
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
  }

  /**
   * Disconnected callback
   * 1. Removes event listeners for handling clicks outside and window resize
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    /* 1 */
    document.removeEventListener('mousedown', this.handleOnClickOutside, false);
    window.removeEventListener('resize', this.handleOnResize);
  }

  /** Measures the window once on first render (afterwards the resize listener keeps it current). */
  firstUpdated() {
    this.handleOnResize();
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
   * Opens the popup when it is closed and closes it when it is open, firing
   * `onDateTimePickerOpen` / `onDateTimePickerClose`. Does nothing while `isDisabled` is set.
   */
  toggleActiveCalendar() {
    /* A disabled field neither toggles nor reports a change it did not make. */
    if (this.isDisabled) {
      return;
    }
    this.isActiveCalendar = !this.isActiveCalendar;
    this.setDynamicPosition();
    this.isCancelled = false;

    if (this.isActiveCalendar) {
      this.dispatch({
        eventName: 'onDateTimePickerOpen',
        detailObj: {
          activeCalendar: this.isActiveCalendar
        }
      });
    } else {
      this.dispatch({
        eventName: 'onDateTimePickerClose',
        detailObj: {
          activeCalendar: this.isActiveCalendar
        }
      });
    }
  }

  /**
   * Enter or Space on the field opens or closes the popup.
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    if (e.code === 'Enter' || e.code === 'Space') {
      this.toggleActiveCalendar();
    }
  }

  /**
   * Escape anywhere in the picker acts as Cancel: it closes an open popup, restores the last
   * applied value and returns focus to the field. (There was no keyboard way to dismiss the popup
   * from inside it.)
   */
  private handleOnEscape(e: KeyboardEvent) {
    if (e.code === 'Escape' && this.isActiveCalendar) {
      e.preventDefault();
      /* Consumed: an enclosing al-dialog listens for Escape on the document and would close too. */
      e.stopPropagation();
      this.handleOnClickCancel();
    }
  }

  /**
   * Closes the popup on a press outside the picker.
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
        this.popup.classList.remove('al-c-date-time-picker__popup--top');
        const body = this.closest('#root-inner') || document.querySelector('body');
        const bodyRect = body.getBoundingClientRect();
        const calendarPopup = this.popup.getBoundingClientRect();

        /* 3 — both rects are viewport-relative. This compared the popup's viewport `bottom` with
           the body's document `height`, so once the page was scrolled it never flipped, and a
           top-layer popup (which does not make the page longer) ran past the end of the page
           where no scrolling could reach it. */
        if (bodyRect.height > calendarPopup.height && calendarPopup.bottom > bodyRect.bottom) {
          this.popup.classList.add('al-c-date-time-picker__popup--top');
        }
      }
    }, 1);
  }

  /**
   * Takes the calendar's pick, moves focus to the time list and fires `onDateTimePickerDateChange`.
   * @internal
   */
  handleOnChangeDate(e: CustomEvent) {
    this.selectedDate = e.detail.value; /* 1 */
    this.rawDateValue = e.detail.rawDate; /* 2 */
    /* 3 */
    if (this.selectedTime) {
      this.value = this.selectedDate + ' ' + this.selectedTime;
      this.disabledSubmit = false;
    } else {
      this.value = this.selectedDate; /* 4 */
    }
    this.isActive = true; /* 5 */
    this.timeSelectorList.shadowRoot.querySelector<HTMLButtonElement>('.al-c-time-selector-list__item:first-child button').focus(); /* 6 */
    /* 7 */
    this.dispatch({
      eventName: 'onDateTimePickerDateChange',
      detailObj: {
        value: this.value
      }
    });
  }

  /**
   * Takes the time list's pick, moves focus to Apply and fires `onDateTimePickerTimeChange`.
   * @internal
   */
  handleOnChangeTime(e: CustomEvent) {
    this.selectedTime = e.detail.value; /* 1 */
    /* 2 */
    if (this.selectedDate) {
      this.value = this.selectedDate + ' ' + this.selectedTime;
      this.disabledSubmit = false;
      /* 3 */
      setTimeout(() => {
        this.shadowRoot.querySelector('.al-c-date-time-picker__footer-submit').shadowRoot.querySelector<HTMLButtonElement>('button').focus();
      }, 1);
    } else {
      this.value = this.selectedTime; /* 4 */
    }
    this.isActive = true; /* 5 */
    /* 6 */
    this.dispatch({
      eventName: 'onDateTimePickerTimeChange',
      detailObj: {
        value: this.value
      }
    });
  }

  /**
   * Cancel: closes the popup, returns focus to the field and restores the last applied value.
   * @internal
   */
  handleOnClickCancel() {
    this.toggleActiveCalendar(); /* 1 */
    /* 2 */
    const inputField = this.input?.shadowRoot?.querySelector('input');
    if (inputField) {
      inputField.focus();
    }
    /* 3 */
    if (this.originalValue && this.originalTime) {
      this.value = this.originalValue;
      this.rawDateValue = this.originalRawValue;
      this.setActiveDate = format(this.rawDateValue, this.isoFormat);
      /* 4 */
      const convertTime = (timeStr: any) => {
        const [time, modifier] = timeStr.split(' ');
        // eslint-disable-next-line prefer-const
        let [hours, minutes] = time.split(':');
        if (hours === '12' && modifier === 'AM') {
          hours = '00';
        }
        if (modifier === 'PM') {
          hours = parseInt(hours, 10) + 12;
        }
        return `${hours}:${minutes}`;
      };
      /* 5 */
      this.setActiveTime = convertTime(this.originalTime);
      /* The cancelled pick is dropped too: a date picked next composes with the applied time. */
      this.selectedTime = this.originalTime;
    } else {
      this.value = this.value; /* 6 */
    }
    /* 7 */
    this.isCancelled = true;
  }

  /**
   * Apply: closes the popup, returns focus to the field and keeps the picked value.
   * @internal
   */
  handleOnClickSubmit() {
    /* 1 */
    if (!this.disabledSubmit) {
      this.toggleActiveCalendar(); /* 2 */
      /* 3 */
      const inputField = this.input?.shadowRoot?.querySelector('input');
      if (inputField) {
        inputField.focus();
      }
      /* 4 */
      this.isCancelled = false;
      /* 5 */
      if (this.value) {
        this.originalValue = this.value;
        this.originalRawValue = this.rawDateValue;
        this.originalTime = this.selectedTime;
      }
    }
  }

  /**
   * Tracks whether the window is narrower than 480px.
   * @internal
   */
  handleOnResize() {
    /* 1 */
    if (window.innerWidth < 480) {
      this.isSmallScreen = true;
    } else {
      this.isSmallScreen = false; /* 2 */
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-date-time-picker', {
      'al-has-hidden-label': this.hideLabel,
      'al-is-disabled': this.isDisabled,
      'al-is-required': this.isRequired,
      'al-is-error': this.isError,
      'al-is-active-calendar': this.isActiveCalendar,
      'al-is-active': this.isActive,
      'al-c-date-time-picker--small-screen': this.isSmallScreen
    });

    return html`
      <div class="${componentClassNames}" @keydown=${this.handleOnEscape}>
        <div class="al-c-date-time-picker__body">
          <${this.inputEl}
            class="al-c-date-time-picker__input"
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
            <${this.iconChevronDownEl} size="lg" slot="after" class="al-c-date-time-picker__icon-arrow"></${this.iconChevronDownEl}>
          </${this.inputEl}>
          <div class="al-c-date-time-picker__popup" id=${this.popupId} ?hidden="${!this.isActiveCalendar}" role="dialog" aria-label=${this.label || 'Choose date and time'}>
            <div class="al-c-date-time-picker__popup-body">
              <div class="al-c-date-time-picker__calendar-container">
                <${this.calendarEl}
                  class="al-c-date-time-picker__calendar"
                  @onCalendarChange=${this.handleOnChangeDate}
                  resetDates="${this.isCancelled}"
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
                <${this.timeSelectorListEl}
                  class="al-c-date-time-picker__time-selector-list"
                  @onTimeSelectorListChange=${this.handleOnChangeTime}
                  direction=${ifDefined(this.isSmallScreen ? 'row' : undefined)}
                  resetTime="${this.isCancelled}"
                  .activeTime=${this.setActiveTime}
                  .is24HourFormat=${this.is24HourFormat}
                  .timeIncrements=${this.timeIncrements}
                  .timeStart=${this.timeStart}
                  .timeEnd=${this.timeEnd}
                  .timeSelectorLabel=${this.timeSelectorLabel}
                ></${this.timeSelectorListEl}>
              </div>
              <div class="al-c-date-time-picker__footer">
                <${this.layoutEl} direction="row" justify="end" grow>
                  <${this.buttonEl}
                    class="al-c-date-time-picker__footer-cancel"
                    variant="tertiary"
                    @click=${this.handleOnClickCancel}
                    >${this.cancelLabel}</${this.buttonEl}>
                  <${this.buttonEl}
                    class="al-c-date-time-picker__footer-submit"
                    @click=${this.handleOnClickSubmit}
                    ?isDisabled="${this.disabledSubmit}"
                    >${this.submitLabel}</${this.buttonEl}>
                </${this.layoutEl}>
              </div>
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

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDateTimePicker.el) === undefined) {
  customElements.define(ALDateTimePicker.el, ALDateTimePicker);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-date-time-picker': ALDateTimePicker;
  }
}
