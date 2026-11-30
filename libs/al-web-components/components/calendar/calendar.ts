 
import {
  addDays,
  addMonths,
  addYears,
  eachMonthOfInterval,
  endOfMonth,
  endOfYear,
  format,
  getDay,
  getMonth,
  getYear,
  isAfter,
  isBefore,
  isEqual,
  isSameDay,
  isSameMonth,
  setDay,
  setYear,
  startOfDay,
  startOfMonth,
  startOfYear,
  subMonths,
  subYears,
  toDate
} from 'date-fns';
import { TemplateResult, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { query } from 'lit/decorators/query.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALIconChevronDown } from '../icon/icons/chevron-down';
import { ALIconChevronLeft } from '../icon/icons/chevron-left';
import { ALIconChevronRight } from '../icon/icons/chevron-right';
import styles from './calendar.scss';

/**
 * A `Date`, or a `yyyy-mm-dd` / `yyyy/mm/dd` string read as a LOCAL calendar day.
 *
 * `new Date('2026-03-20')` is UTC midnight, which is still the 19th anywhere
 * west of Greenwich, so a selected day given as an ISO string highlighted the
 * day before. Any other string falls back to `Date` parsing.
 */
function toLocalDay(value: unknown): Date | null {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string') {
    const ymd = value.trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymd) return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    const parsed = new Date(value);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === 'number') return new Date(value);
  return null;
}

/**
 * An inline month grid for picking one day, with previous/next month buttons and a month/year picker.
 * It is always visible: use it embedded in a page or panel, such as a booking sidebar or a dashboard
 * filter. For a form field that opens a calendar on demand, use `al-date-picker` (date) or
 * `al-date-time-picker` (date and time), which embed this grid.
 *
 * The grid is one tab stop with the WAI-ARIA grid keys: arrows move by day and week, Home/End to the
 * week's ends, PageUp/PageDown by month. `disabledMinDate` / `disabledMaxDate` bound the selectable
 * range; otherwise navigation spans `multiYear` years either side of `currentDate`. A pick fires
 * `onCalendarChange` with the formatted value and the `Date`.
 *
 * When not to use it:
 * - A date in a form: use `al-date-picker`.
 * - A date and a time: use `al-date-time-picker`.
 * - A range of dates: there is no range calendar yet; offer presets with `al-select`.
 *
 * @summary Inline single-day month grid with keyboard navigation; embedded by al-date-picker.
 *
 * @slot before - Replaces the default icon of the previous-month button.
 * @slot after - Replaces the default icon of the next-month button.
 *
 * @fires {CustomEvent<{ value: string; rawDate: Date }>} onCalendarChange - Fired when the user picks an available day. `value` is the day formatted with `dateFormat`; `rawDate` is the `Date` at local midnight.
 *
 * @cssproperty --al-calendar-background-color - Background of the calendar. Defaults to the neutral background.
 * @cssproperty --al-calendar-border-radius - Corner radius of the calendar. Defaults to the surface radius.
 * @cssproperty --al-calendar-box-shadow - Elevation of the calendar. Defaults to `none` (flat, delimited by its surface).
 */
export class ALCalendar extends ALElement {
  static el = 'al-calendar';

  private elementMap = register({
    elements: [
      [ALButton.el, ALButton],
      [ALIconChevronLeft.el, ALIconChevronLeft],
      [ALIconChevronRight.el, ALIconChevronRight],
      [ALIconChevronDown.el, ALIconChevronDown]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconChevronLeftEl = unsafeStatic(this.elementMap.get(ALIconChevronLeft.el));
  private iconChevronRightEl = unsafeStatic(this.elementMap.get(ALIconChevronRight.el));
  private iconChevronDownEl = unsafeStatic(this.elementMap.get(ALIconChevronDown.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The date treated as today: it is highlighted and its month opens first (property only).
   *
   * Defaults to the current date when the element is created. It also anchors the `multiYear`
   * navigation range when no min/max date is set.
   */
  @property({ attribute: false })
  accessor currentDate: Date = new Date();

  /**
   * First day of the month currently on screen.
   * @internal
   */
  @property({ attribute: false })
  accessor navDate: Date;

  /**
   * Earliest selectable day, as a `yyyy/mm/dd` string (or a `Date`); earlier days are disabled.
   *
   * Month navigation also stops at its month.
   */
  @property()
  accessor disabledMinDate: string | Date;

  /**
   * Latest selectable day, as a `yyyy/mm/dd` string (or a `Date`); later days are disabled.
   *
   * Month navigation also stops at its month.
   */
  @property()
  accessor disabledMaxDate: string | Date;

  /**
   * Years before and after `currentDate` offered by the month picker and reachable by navigation.
   *
   * Without `disabledMinDate` / `disabledMaxDate`, it also bounds which days can be selected.
   */
  @property({ type: Number })
  accessor multiYear = 3;

  /**
   * Accessible name of the previous-month button (its text is visually hidden).
   */
  @property()
  accessor previousButtonText: string = 'Previous Month';

  /**
   * Accessible name of the next-month button (its text is visually hidden).
   */
  @property()
  accessor nextButtonText: string = 'Next Month';

  /**
   * Weeks of the displayed month, rebuilt on navigation.
   * @internal
   */
  @property({ type: Array })
  accessor days: Array<any> = [];

  /**
   * Years and months listed by the month picker.
   * @internal
   */
  @property({ type: Array })
  accessor years: Array<any> = [];

  /**
   * Whether the month/year picker is open; toggled by the month button.
   * @internal
   */
  @property({ type: Boolean })
  accessor showMonthPopup: boolean;

  /**
   * While true, the selected day is not highlighted (the selection itself is kept).
   *
   * `al-date-time-picker` sets it when an edit is cancelled. It is a Boolean attribute: any value,
   * `"false"` included, turns it on, so set the property to turn it off.
   */
  @property({ type: Boolean })
  accessor resetDates: boolean = false;

  /**
   * The selected day as a `Date`; set it to preselect a day, read it after `onCalendarChange`.
   *
   * The day is highlighted and gets the grid's tab stop. Picking a day replaces it.
   */
  @property()
  accessor selectedDate: any;

  /**
   * A day to open the calendar on and highlight, as a `yyyy-mm-dd` string; read when it connects.
   *
   * `al-date-picker` and `al-date-time-picker` pass theirs through. When `selectedDate` is set it
   * takes precedence for the highlight; for a selection you manage, set `selectedDate` instead.
   */
  @property()
  accessor setActiveDate: any;

  /**
   * Id given to the month/year button so a date picker can label its popup.
   * @internal
   */
  @property()
  accessor datePickerId: any;

  /**
   * Format of `detail.value` in `onCalendarChange` (date-fns tokens); the grid itself is unaffected.
   */
  @property()
  accessor dateFormat: 'MMM dd, yyyy' | 'MM/dd/yyyy' | 'dd/MM/yyyy' | 'yyyy/MM/dd' | 'MMM dd yyyy' | 'dd MMM yyyy' = 'MMM dd, yyyy';

  /**
   * date-fns format of each day button's accessible name, e.g. "15, Sunday March 2026".
   */
  @property()
  accessor fullDateFormat = 'd, EEEE MMMM yyyy';

  /**
   * Disables the whole calendar: no day can be picked and the navigation buttons are disabled.
   */
  @property({ type: Boolean })
  accessor disabled: boolean;

  /**
   * Has no effect: al-calendar renders no field note or icon.
   *
   * @deprecated Never implemented and never read; it will be removed. Remove it from your markup.
   */
  @property()
  accessor iconName: string;

  /**
   * Shows one-letter weekday headers (S, M, T…) instead of three-letter ones (Sun, Mon…).
   */
  @property({ type: Boolean })
  accessor isDayShortHand: boolean = false;

  /**
   * Starts each week on Monday instead of Sunday.
   */
  @property({ type: Boolean })
  accessor startOnMonday: boolean = false;

  /**
   * Query the calendar month popup
   * @internal
   */
  @query('.al-c-calendar__month-selector-popup')
  accessor calendarMonthPopup: HTMLElement;

  /**
   * Query the month selector button
   * @internal
   */
  @query('.al-c-calendar__month-selector-button')
  accessor calendarMonthButton: HTMLElement;

  /**
   * Initializations
   */
  constructor() {
    super();
    this.updateGrid = this.updateGrid.bind(this);
    this.setGrid = this.setGrid.bind(this);
    this.setNextMonth = this.setNextMonth.bind(this);
    this.setPrevMonth = this.setPrevMonth.bind(this);
    this.toggleMonthPopup = this.toggleMonthPopup.bind(this);
  }

  /**
   * Connected callback lifecycle
   * 1. Use the start of the month for the month navigation
   * 2. If an active date is set, move to that month and day on the calendar
   */
  connectedCallback() {
    super.connectedCallback();
    /* 1 */
    this.navDate = startOfMonth(this.currentDate);
    /* 2 */
    if (this.setActiveDate) {
      const activeDate = new Date(this.setActiveDate);
      this.updateGrid(activeDate);
    }
    this.setGrid();
  }

  /**
   * Set tabindex and focus state on month popup current month
   * 1. If an active month has been selected, put the focus there
   * 2. If no active month has been selected, put the focus on the current month
   */
  updated() {
    setTimeout(() => {
      const currentMonth: HTMLElement = this.calendarMonthPopup.querySelector('.al-is-current');
      const activeMonth: HTMLElement = this.calendarMonthPopup.querySelector('.al-is-active');
      if (activeMonth) {
        /* 1 */
        activeMonth.tabIndex = -1;
        if (this.showMonthPopup === true) {
          activeMonth.tabIndex = 0;
          activeMonth.focus();
        }
      } else if (currentMonth) {
        /* 2 */
        currentMonth.tabIndex = -1;
        if (this.showMonthPopup === true) {
          currentMonth.tabIndex = 0;
          currentMonth.focus();
        }
      }
    }, 1);
  }

  /**
   * Update the calendar grid to the month and year selected
   * 1. Focus back on the month header button after month grid has been updated
   * @param date date timestamp
   * @internal
   */
  updateGrid(date: Date) {
    if (date !== undefined) {
      const yearNumber = getYear(date);
      this.navDate = setYear(date, yearNumber);

      if (this.showMonthPopup === true) {
        this.toggleMonthPopup();
      }
      this.setGrid();

      /* 1 */
      const monthButton = this.shadowRoot.querySelector<HTMLButtonElement>('.al-c-calendar__month-selector-button');
      if (monthButton) {
        monthButton.focus();
      }
    }
  }

  /**
   * Make the calendar days header
   * 1. Set the start of the week
   * 2. Set the pattern for the day of the week
   * 3. Add the day to the array
   * 4. Return the array
   * @internal
   */
  setWeekdaysHeader() {
    const weekdays = [];
    const start = this.startOnMonday ? 1 : 0; /* 1 */
    const pattern = this.isDayShortHand ? 'eeeee' : 'eee'; /* 2 */
    for (let i = 0; i < 7; i++) {
      weekdays.push(format(setDay(new Date(), start + i), pattern)); /* 3 */
    }
    return weekdays; /* 4 */
  }

  /**
   * Navigate previous in sequential month order
   * 1. Go back a month if able to
   * 2. Reset the calendar grid
   * @internal
   */
  setPrevMonth() {
    if (this.canChangeSubNavMonth()) {
      this.navDate = subMonths(this.navDate, 1); /* 1 */
      this.setGrid(); /* 2 */
      return true;
    }
  }

  /**
   * Navigate next in sequential month order
   * 1. Go forward a month if able to
   * 2. Reset the calendar grid
   * @internal
   */
  setNextMonth() {
    if (this.canChangeAddNavMonth()) {
      this.navDate = addMonths(this.navDate, 1); /* 1 */
      this.setGrid(); /* 2 */
      return true;
    }
  }

  /**
   * Validate if month can proceed previous.
   * 1. If the current end of the month date is before the minimum date, return false
   * @internal
   */
  canChangeSubNavMonth() {
    let disabledMinDate = startOfYear(subYears(this.currentDate, this.multiYear));
    if (this.disabledMinDate) {
      disabledMinDate = toDate(new Date(this.disabledMinDate));
    }
    /* 1 */
    if (isBefore(subMonths(endOfMonth(this.navDate), 1), disabledMinDate)) {
      return false;
    }
    return true;
  }

  /**
   * Validate if month can proceed next.
   * 1. If the day is after the maximum date, return false
   * @internal
   */
  canChangeAddNavMonth() {
    let disabledMaxDate = endOfYear(addYears(this.currentDate, this.multiYear));
    if (this.disabledMaxDate) {
      disabledMaxDate = toDate(new Date(this.disabledMaxDate));
    }
    /* 1 */
    if (isAfter(addMonths(this.navDate, 1), disabledMaxDate)) {
      return false;
    }
    return true;
  }

  /**
   * Toggle the month popup overlay
   * 1. Starting Year: Get the current year - this.multiYear years (defaults to 3)
   * 2. Ending Year: Get the current year + this.multiYear years (defaults to 3)
   * 3. Get the years in between
   * 4. Get the months in each year
   * 5. Increment the year
   * 6. Position scroll on year of clicked month
   * @internal
   */
  toggleMonthPopup() {
    this.showMonthPopup = !this.showMonthPopup;
    /* 1 */
    let startYear = subYears(this.currentDate, this.multiYear);
    /* 2 */
    const endYear = addYears(this.currentDate, this.multiYear);
    /* 3 */
    this.years = [];
    while (startYear <= endYear) {
      const year: any = {};
      year.value = startYear;
      this.years.push(year);
      /* 4 */
      year.month = eachMonthOfInterval({
        start: startOfYear(startYear),
        end: endOfYear(startYear)
      });
      /* 5 */
      startYear = addYears(startYear, 1);
    }

    setTimeout(() => {
      /* 6 */
      const monthToggleYear = this.calendarMonthButton.dataset.year;
      this.shadowRoot.querySelector('#al-year-' + monthToggleYear).scrollIntoView({ block: 'nearest' });
    }, 1);
  }

  /**
   * Create days of month grid
   * 1. Add empty days to align the first day of the month with the correct day of the week
   * 2. Add the days of the selected month
   * 3. Add empty days to align the end of the month with the end of the week
   * @internal
   */
  setGrid() {
    setTimeout(() => {
      this.days = [];
      const weekStart = this.startOnMonday ? 1 : 0;
      const selectedMonth = getMonth(this.navDate);
      let currentDate = startOfMonth(this.navDate);
      let firstDayOfMonth = (getDay(currentDate) + 7 - weekStart) % 7;
      const weekDays = [];
      /* 1 */
      while (firstDayOfMonth > 0) {
        weekDays.push({ value: null, available: false });
        firstDayOfMonth--;
      }
      /* 2 */
      while (getMonth(currentDate) === selectedMonth) {
        const day = { value: currentDate, available: true };
        weekDays.push(day);
        currentDate = addDays(currentDate, 1);
      }
      /* 3 */
      while (weekDays.length % 7 !== 0) {
        weekDays.push({ value: null, available: false });
      }
      let counter = 0;
      let i = 0;
      let week = [];
      do {
        week.push(weekDays[i]);
        i++;
        counter++;
        if (counter === 7 || i === weekDays.length) {
          this.days.push(week);
          week = [];
          counter = 0;
        }
      } while (i < weekDays.length);
    }, 1);
  }

  /**
   * Apply active state if day has been selected
   * 1. I'm adding a day because of some date fns bug that sets the date from string a day back
   * 2. If a specific date is set, highlight it
   * @param day selected day
   * @internal
   */
  setActive(day: any) {
    const activeDateString = new Date(this.setActiveDate);
    const activeDate = startOfDay(addDays(toDate(activeDateString), 1)); /* 1 */
    const currentDateInLoop = startOfDay(day.value);
    /* 2 */
    if (day.available && this.selectedDate && this.resetDates === false) {
      // Same DAY, not the same object: a selectedDate the consumer set (or
      // gave as a string) is never the grid's own Date instance, so the
      // identity check used to leave a preselected day unhighlighted.
      const selected = toLocalDay(this.selectedDate);
      return !!selected && isSameDay(day.value, selected);
    } else if (activeDate && isEqual(currentDateInLoop, activeDate)) {
      return true;
    }
  }

  /**
   * Check if day can be selected
   * @param day selected day
   * @internal
   */
  setAvailableDay(day: any): boolean {
    let disabledMinDate = startOfYear(subYears(this.currentDate, this.multiYear));
    if (this.disabledMinDate) {
      disabledMinDate = toDate(new Date(this.disabledMinDate));
      disabledMinDate.setUTCHours(0, 0, 0, 0);
    }
    let disabledMaxDate = endOfYear(addYears(this.currentDate, this.multiYear));
    if (this.disabledMaxDate) {
      disabledMaxDate = toDate(
        Date.UTC(new Date(this.disabledMaxDate).getFullYear(), new Date(this.disabledMaxDate).getMonth(), new Date(this.disabledMaxDate).getDate())
      );
      disabledMaxDate.setUTCHours(0, 0, 0, 0);
    }
    day = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()));
    if (isAfter(disabledMinDate, day) || isBefore(disabledMaxDate, day)) {
      return false;
    }
    return true;
  }

  /**
   * Check if month can be selected
   * @param month selected month
   * @internal
   */
  setAvailableMonth(month: any): boolean {
    let disabledMinDate = startOfYear(subYears(this.currentDate, this.multiYear));
    if (this.disabledMinDate) {
      disabledMinDate = toDate(subMonths(new Date(this.disabledMinDate), 1));
    }
    let disabledMaxDate = endOfYear(addYears(this.currentDate, this.multiYear));
    if (this.disabledMaxDate) {
      disabledMaxDate = toDate(new Date(this.disabledMaxDate));
    }
    if (isAfter(disabledMinDate, month) || isBefore(disabledMaxDate, month)) {
      return false;
    }
    return true;
  }

  /**
   * Check if day in calendar is today and highlight it
   * @param day
   * @internal
   */
  setToday(day: any): boolean {
    if (isSameDay(this.currentDate, day.value)) {
      return true;
    }
    return false;
  }

  /**
   * Select the day and emit
   * 1. Clear date reset
   * 2. Bind to form control
   * @param day selected day
   * @internal
   */
  handleOnClickDay(day: any) {
    if (this.disabled) {
      return;
    }
    /* 1 */
    this.resetDates = false;
    /* 2 */
    if (day.available) {
      this.selectedDate = day.value;
      this.handleOnChange();
    }
  }

  /**
   * Change output binding
   * @internal
   */
  handleOnChange() {
    this.dispatch({
      eventName: 'onCalendarChange',
      detailObj: {
        value: format(this.selectedDate, this.dateFormat),
        rawDate: this.selectedDate
      }
    });

    return format(this.selectedDate, this.dateFormat);
  }

  /**
   * A11y — the date the day grid currently exposes as its single tab stop.
   *
   * The grid used to render ~30 day `<button>`s all in the tab order, on a
   * `role="presentation"` table with no arrow-key handling at all: reaching the
   * end of a month took 30+ Tab presses and there was no way to move by week or
   * month. It is now one tab stop with the WAI-ARIA grid keyboard model
   * (arrows, Home/End, PageUp/PageDown), which is what
   * `<al-date-picker>` and `<al-date-time-picker>` embed.
   * @internal
   */
  @state()
  accessor focusedDate: Date | null = null;

  /**
   * Is this the day that carries `tabindex="0"`?
   * Falls back — in order — to the explicitly focused day, the selected day,
   * today, then the first day of the displayed month, so the grid always has
   * exactly one tab stop.
   * @internal
   */
  isRovingDay(day: Date): boolean {
    if (!day) return false;

    const selected = this.selectedDate ? toLocalDay(this.selectedDate) : null;
    const anchor =
      (this.focusedDate && isSameMonth(this.focusedDate, this.navDate) ? this.focusedDate : null) ||
      (selected && isSameMonth(selected, this.navDate) ? selected : null) ||
      (isSameMonth(this.currentDate, this.navDate) ? this.currentDate : null) ||
      startOfMonth(this.navDate);

    return isSameDay(day, anchor);
  }

  /**
   * Move the roving focus to `date`, paging the displayed month if the target
   * falls outside it, then focus the matching button once it has rendered.
   */
  private async moveFocusTo(date: Date) {
    const needsPaging = !isSameMonth(date, this.navDate);

    if (needsPaging) {
      const moved = isBefore(date, this.navDate) ? this.setPrevMonth() : this.setNextMonth();
      if (!moved) {
        return;
      }
      // setGrid() rebuilds `days` inside a setTimeout, so wait a turn for it.
      await new Promise((resolve) => setTimeout(resolve, 2));
    }

    this.focusedDate = date;
    await this.updateComplete;

    const button = this.shadowRoot?.querySelector<HTMLButtonElement>(`.al-c-calendar__item[data-date="${format(date, 'yyyy-MM-dd')}"]`);
    button?.focus();
  }

  /**
   * Handle keydown inside the day grid (WAI-ARIA grid keyboard model).
   * 1. Left/Right move a day, Up/Down move a week
   * 2. Home/End move to the start/end of the week
   * 3. PageUp/PageDown move a month
   * @internal
   */
  handleOnGridKeydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    const iso = target?.dataset?.date;
    if (!iso) {
      return;
    }

    const [y, m, d] = iso.split('-').map(Number);
    const from = new Date(y, m - 1, d);
    let to: Date | null = null;

    switch (e.code) {
      /* 1 */
      case 'ArrowLeft':
        to = addDays(from, -1);
        break;
      case 'ArrowRight':
        to = addDays(from, 1);
        break;
      case 'ArrowUp':
        to = addDays(from, -7);
        break;
      case 'ArrowDown':
        to = addDays(from, 7);
        break;
      /* 2 */
      case 'Home':
        to = addDays(from, -((getDay(from) + 7 - (this.startOnMonday ? 1 : 0)) % 7));
        break;
      case 'End':
        to = addDays(from, 6 - ((getDay(from) + 7 - (this.startOnMonday ? 1 : 0)) % 7));
        break;
      /* 3 */
      case 'PageUp':
        to = subMonths(from, 1);
        break;
      case 'PageDown':
        to = addMonths(from, 1);
        break;
      default:
        return;
    }

    e.preventDefault();
    this.moveFocusTo(to);
  }

  /**
   * Handle keydown
   * 1. Close the month calendar popup when escape is hit when the user is focused within the popup
   * 2. Return focus back to the month selector button
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    if (e.code === 'Escape') {
      this.showMonthPopup = false; /* 1 */
      this.calendarMonthButton.tabIndex = 0; /* 2 */
      this.calendarMonthButton.focus();
    }
  }

  /**
   * Accessible name for the month/year picker popup.
   *
   * The popup is `role="dialog"` and its content is a grid of year headings and
   * month buttons, so it had no accessible name at all — a screen reader
   * announced "dialog" and nothing else. Settable rather than hardcoded so it
   * can be localised, matching `timeSelectorLabel` / `cancelLabel` on
   * al-date-time-picker.
   */
  @property()
  accessor monthSelectorLabel: string = 'Choose month and year';

  render() {
    const componentClassNames = this.componentClassNames('al-c-calendar', {});

    return html`
      <div class="${componentClassNames}">
        <nav class="al-c-calendar__header">
          <${this.buttonEl}
            type="button"
            variant="bare"
            class="al-c-calendar__nav-btn"
            @click=${() => this.setPrevMonth()}
            ?hideText=${true}
            ?isDisabled="${this.disabled || !this.canChangeSubNavMonth()}"
          >
          ${this.previousButtonText}
          <slot name="before" slot="before">
            <${this.iconChevronLeftEl}></${this.iconChevronLeftEl}>
          </slot>
          </${this.buttonEl}>
          <button class="al-c-calendar__month-selector-button" data-year="${format(this.navDate, 'y')}" id="${this.datePickerId}"
          aria-live="polite" ?disabled=${this.disabled} @click=${() => this.toggleMonthPopup()}>
            ${format(this.navDate, 'MMMM yyyy')}
            <${this.iconChevronDownEl} class="al-c-calendar__month-selector-button-icon"></${this.iconChevronDownEl}>
          </button>
          <${this.buttonEl}
            type="button"
            variant="bare"
            class="al-c-calendar__nav-btn"
            @click=${() => this.setNextMonth()}
            ?hideText=${true}
            ?isDisabled="${this.disabled || !this.canChangeAddNavMonth()}"
          >
            ${this.nextButtonText}
            <slot name="after" slot="after">
              <${this.iconChevronRightEl}></${this.iconChevronRightEl}>
            </slot>
          </${this.buttonEl}>
        </nav>

        <div class="al-c-calendar__table-container">
          <table class="al-c-calendar__table" aria-label=${format(this.navDate, 'MMMM yyyy')} @keydown=${this.handleOnGridKeydown}>
            <thead class="al-c-calendar__table-header">
              <tr class="al-c-calendar__table-row">
                ${this.setWeekdaysHeader().map((day: any) => {
                  return html` <th scope="col" abbr="${day}" class="al-c-calendar__header-cell">${day}</th> `;
                })}
              </tr>
            </thead>
            <tbody class="al-c-calendar__table-body">
              ${this.days.map((week: any) => {
                return html`
                  <tr class="al-c-calendar__table-row">
                    ${week.map((day: any) => {
                      return html`
                        <td class="al-c-calendar__table-cell">
                          ${day.value !== null
                            ? html`
                                <button
                                  type="button"
                                  class="al-c-calendar__item
                                  ${this.setActive(day) ? 'al-is-active' : ''}
                                  ${this.setAvailableDay(day.value) ? 'al-is-available' : ''}
                                  ${this.setToday(day) ? 'al-is-today' : ''}"
                                  aria-pressed=${ifDefined(this.setActive(day) ? true : undefined)}
                                  @click=${() => this.handleOnClickDay(day)}
                                  ?disabled=${this.disabled || !this.setAvailableDay(day.value)}
                                  tabindex=${this.isRovingDay(day.value) ? '0' : '-1'}
                                  data-date=${format(day.value, 'yyyy-MM-dd')}
                                  aria-label="${format(day.value, this.fullDateFormat)}"
                                >
                                  ${format(day.value, 'd')}
                                </button>
                              `
                            : ''}
                        </td>
                      `;
                    })}
                  </tr>
                `;
              })}
            </tbody>
          </table>
        </div>

        <div class="al-c-calendar__month-selector-popup" role="dialog" aria-label=${this.monthSelectorLabel} ?hidden="${!this.showMonthPopup}" @keydown=${this.handleOnKeydown}>
          <div class="al-c-month-selector">
            <ul class="al-c-month-selector__list">
              ${this.years.map((year: any) => {
                return html`
                  <li class="al-c-month-selector__item" id="al-year-${format(year.value, 'y')}">
                    <h4 class="al-c-month-selector__year-heading">${format(year.value, 'y')}</h4>
                    <ul class="al-c-month-selector__sub-list">
                      ${year.month.map((month: any) => {
                        return html`
                          <li class="al-c-month-selector__sub-item">
                            <button
                              class="al-c-month-selector__button
                              ${isSameMonth(month, this.currentDate) ? 'al-is-current' : ''}
                              ${isEqual(startOfMonth(startOfDay(this.navDate)), startOfMonth(startOfDay(month))) ? 'al-is-active' : ''}"
                              ?disabled=${!this.setAvailableMonth(month)}
                              @click=${() => this.updateGrid(month)}
                              aria-label="${format(month, 'MMMM, y')}"
                            >
                              <abbr title="${format(month, 'MMMM')}">${format(month, 'MMM')}</abbr>
                            </button>
                          </li>
                        `;
                      })}
                    </ul>
                  </li>
                `;
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCalendar.el) === undefined) {
  customElements.define(ALCalendar.el, ALCalendar);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-calendar': ALCalendar;
  }
}
