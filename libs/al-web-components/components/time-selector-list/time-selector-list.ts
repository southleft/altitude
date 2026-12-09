import {
  addMinutes,
  endOfToday,
  format,
  isAfter,
  isBefore,
  isSameHour,
  isSameMinute,
  setHours,
  setMilliseconds,
  setMinutes,
  setSeconds,
  startOfToday
} from 'date-fns';
import { html, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './time-selector-list.scss';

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
 * A scrollable list of time-slot buttons for one day, under a small heading
 * ("Time"). The slots are generated, not slotted: every `timeIncrements`
 * minutes from midnight, or only between the `timeStart` and `timeEnd` hours.
 * Clicking a slot highlights it and fires `onTimeSelectorListChange` with the
 * formatted time. It is the time column of `<al-date-time-picker>`, and works
 * on its own for picking an appointment or delivery slot.
 *
 * Do not use it to pick a date (use `<al-date-picker>`, or
 * `<al-date-time-picker>` for both), or for free-form time entry. The list
 * renders its own `<h4>` heading, so it does not fit inside a form field
 * label.
 *
 * Keyboard: every slot is a native `<button>` with `aria-pressed`, so Tab moves
 * through the slots one by one (there is no arrow-key navigation) and Enter or
 * Space picks one. Slots outside `disabledMinTime`..`disabledMaxTime` are
 * disabled and skipped.
 *
 * @summary Scrollable day of time-slot buttons; picking one fires the formatted time.
 *
 * @fires {CustomEvent<{ value: string }>} onTimeSelectorListChange - Fired when the user picks an enabled slot. `value` is the slot formatted with the display format: `HH:mm` when `is24HourFormat`, otherwise `timeFormat` (default `h:mm a`, e.g. "9:30 AM").
 */
export class ALTimeSelectorList extends ALElement {
  static el = 'al-time-selector-list';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Lays the slots out as a vertical scrolling column (`column`, the default
   * when unset) or a single horizontal row with the heading beside it (`row`,
   * which `<al-date-time-picker>` uses on small screens).
   */
  @property()
  accessor direction: 'row' | 'column';

  /**
   * Highlights the slot at this time as the current choice, as a 24-hour
   * `HH:mm` string, e.g. `activeTime="16:00"` for 4 PM. It is a starting
   * highlight: once the user picks a slot, that slot is highlighted instead.
   */
  @property()
  accessor activeTime: string;

  /**
   * The generated slots. Rebuilt by the component from `timeIncrements`,
   * `timeStart` and `timeEnd`; a value you assign is overwritten.
   * @internal
   */
  @property({ type: Array })
  accessor times: { value: Date; available: boolean }[] = [];

  /**
   * Minutes between consecutive slots, e.g. `15` for quarter hours. Defaults to 30.
   */
  @property({ type: Number })
  accessor timeIncrements: number = 30;

  /**
   * First hour shown, 0-23 (e.g. `timeStart="9"` starts the list at 9:00).
   * Only applies together with `timeEnd`; with either one missing the list
   * covers the whole day.
   */
  @property({ type: Number })
  accessor timeStart: number;

  /**
   * Last hour shown, 0-23; its `:00` slot is the last in the list (e.g.
   * `timeEnd="17"` ends at 5:00 PM). Only applies together with `timeStart`.
   */
  @property({ type: Number })
  accessor timeEnd: number;

  /**
   * Disables every slot before this time, as a 24-hour `HH:mm` string (e.g.
   * `disabledMinTime="09:30"`). The slots still render, greyed out.
   */
  @property()
  accessor disabledMinTime: string;

  /**
   * Disables every slot after this time, as a 24-hour `HH:mm` string (e.g.
   * `disabledMaxTime="16:00"`). The slots still render, greyed out.
   */
  @property()
  accessor disabledMaxTime: string;

  /**
   * Clears the slot the user picked, falling back to `activeTime`.
   * `<al-date-time-picker>` sets it when its dialog is cancelled; picking a
   * slot clears it again. Turning it off again does NOT bring the cleared slot
   * back. A bare attribute or any value but `"false"` turns it on.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor resetTime: boolean;

  /**
   * Shows the slots on a 24-hour clock (`HH:mm`, e.g. "00:30", "16:00").
   * Takes precedence over `timeFormat` while set.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor is24HourFormat: boolean;

  /**
   * The date-fns format pattern for each slot's label and for the event value,
   * e.g. `h:mm a` (the default, "9:30 AM") or `HH:mm`. Ignored while
   * `is24HourFormat` is set.
   */
  @property()
  accessor timeFormat: string = 'h:mm a';

  /**
   * The text of the list's heading. Defaults to "Time".
   */
  @property()
  accessor timeSelectorLabel: string = 'Time';

  /**
   * The `Date` (today, at the slot's time) of the slot the user last picked.
   * Read-only: set by the component on click. Use the
   * `onTimeSelectorListChange` event for the formatted value.
   */
  @state()
  accessor selectedTime: Date;

  /**
   * Initializations
   */
  constructor() {
    super();
    this.setTimes = this.setTimes.bind(this);
    this.handleOnChange = this.handleOnChange.bind(this);
    this.handleOnClick = this.handleOnClick.bind(this);
  }

  /**
   * Before every render: (re)build the slots when the window or the step changes.
   *
   * The list used to be built once, in `firstUpdated`, so a `timeStart`,
   * `timeEnd` or `timeIncrements` change after the first render was ignored.
   */
  willUpdate(changed: Map<string, unknown>) {
    super.willUpdate(changed as never);
    if (!this.hasUpdated || changed.has('timeIncrements') || changed.has('timeStart') || changed.has('timeEnd')) {
      this.setTimes();
    }
    /*
     * A reset discards the picked slot rather than only hiding it. It used to be hidden for as
     * long as `resetTime` stayed on, so `<al-date-time-picker>` (which turns it off again when it
     * reopens) showed the CANCELLED slot as pressed while its field read the restored time.
     */
    if (changed.has('resetTime') && this.resetTime) {
      this.selectedTime = undefined;
    }
  }

  /**
   * The format each slot is shown and reported in.
   *
   * `HH:mm` (00-23) for `is24HourFormat`. This used to overwrite `timeFormat`
   * with `kk:mm` in `firstUpdated`, and date-fns `k` counts hours 1-24, so the
   * midnight hour rendered as "24:00" / "24:30" and the flag could not be
   * turned off again.
   */
  private get displayFormat(): string {
    return this.is24HourFormat ? 'HH:mm' : this.timeFormat;
  }

  /**
   * Dispatch `onTimeSelectorListChange` with the picked slot, formatted.
   * @internal
   */
  handleOnChange() {
    const value = format(this.selectedTime, this.displayFormat);
    this.dispatch({ eventName: 'onTimeSelectorListChange', detailObj: { value } });
    return value;
  }

  /**
   * Build today's slots, every `timeIncrements` minutes.
   * 1. Start at midnight and step until the end of today.
   * 2. With both `timeStart` and `timeEnd`, keep only the slots from
   *    `timeStart`:00 through `timeEnd`:00, inclusive.
   *
   * The window used to be computed from `setHours(new Date(), hour)`, which
   * keeps the CURRENT minutes and seconds, minus one increment. Which slots
   * appeared therefore depended on the wall clock: at 2:45 PM a `9`-`17`
   * window ran 9:30-5:30, at 2:10 PM it ran 9:00-5:00. The bounds are now
   * whole hours.
   * @internal
   */
  setTimes() {
    const step = this.timeIncrements > 0 ? this.timeIncrements : 30;
    const hasWindow = Number.isFinite(this.timeStart) && Number.isFinite(this.timeEnd);
    const windowStart = hasWindow ? setHours(startOfToday(), this.timeStart) : undefined;
    const windowEnd = hasWindow ? setHours(startOfToday(), this.timeEnd) : undefined;
    const times: { value: Date; available: boolean }[] = [];

    /* 1 */
    const todayEnd = endOfToday();
    for (let slot = startOfToday(); slot <= todayEnd; slot = addMinutes(slot, step)) {
      /* 2 */
      if (hasWindow && (isBefore(slot, windowStart) || isAfter(slot, windowEnd))) continue;
      times.push({ value: slot, available: true });
    }
    this.times = times;
  }

  /**
   * Check if the provided time can be selected based on specified constraints.
   * 1. Parse the minimum time constraints if provided.
   * 2. Parse the maximum time constraints if provided.
   * 3. Check if the provided time falls within the specified range.
   * 4. Return true if the time is within the allowed range, otherwise return false.
   * @param time The selected time object to be checked.
   * @returns A boolean indicating whether the time can be selected or not.
   * @internal
   */
  setAvailable(time: { value: Date; available: boolean }): boolean {
    const dateToCheck = time.value;

    /* 1 */
    let setActivedisabledMinTime;
    if (this.disabledMinTime) {
      const splitMinHour = parseInt(this.disabledMinTime.split(':')[0], 10);
      const splitMinMinute = parseInt(this.disabledMinTime.split(':')[1], 10);
      const setActiveMinHours = setSeconds(setHours(new Date(), splitMinHour), 0);
      setActivedisabledMinTime = setMilliseconds(setMinutes(setActiveMinHours, splitMinMinute), 0);
    }

    /* 2 */
    let setActivedisabledMaxTime;
    if (this.disabledMaxTime) {
      const splitMaxHour = parseInt(this.disabledMaxTime.split(':')[0], 10);
      const splitMaxMinute = parseInt(this.disabledMaxTime.split(':')[1], 10);
      const setActiveMaxHours = setSeconds(setHours(new Date(), splitMaxHour), 0);
      setActivedisabledMaxTime = setMilliseconds(setMinutes(setActiveMaxHours, splitMaxMinute), 0);
    }

    /* 3 */
    if (isAfter(setActivedisabledMinTime, dateToCheck) || isBefore(setActivedisabledMaxTime, dateToCheck)) {
      return false;
    }

    /* 4 */
    return true;
  }

  /**
   * Apply an active state to the provided time if it meets certain conditions.
   * 1. Define the activeTime variable if a specific time is set.
   * 2. Check if the time is available, selected, and the resetTime flag is false; return the selection state.
   * 3. If a specific time is set, check if the provided time matches the activeTime and return true.
   * @param time The selected time object to apply an active state.
   * @returns A boolean indicating if the time should be in an active state.
   * @internal
   */
  setActive(time: { value: Date; available: boolean }): boolean {
    /* 1 */
    let activeTime;
    if (this.activeTime) {
      const splitHour = this.activeTime.split(':')[0];
      const splitMinute = this.activeTime.split(':')[1];
      const setActiveHours = setHours(new Date(), parseInt(splitHour, 10));
      const setActiveSeconds = setSeconds(setActiveHours, 0);
      activeTime = setMinutes(setActiveSeconds, parseInt(splitMinute, 10));
    }

    /* 2 */
    if (time.available && this.selectedTime && this.resetTime === false) {
      return time.value === this.selectedTime; /* 3 */
    } else if (activeTime && isSameHour(time.value, activeTime) && isSameMinute(time.value, activeTime)) {
      return true; /* 4 */
    }
  }

  /**
   * Select the provided time and emit the selection.
   * 1. Clear the time reset flag to prevent resetting the time.
   * 2. If the time is available, update the selectedTime value and fire onTimeSelectorListChange.
   * @param time The selected time object.
   * @internal
   */
  handleOnClick(time: { value: Date; available: boolean }) {
    /* 1 */
    this.resetTime = false;
    /* 2 */
    if (time.available) {
      this.selectedTime = time.value;
      this.handleOnChange();
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-time-selector-list', {
      'al-c-time-selector-list--row': this.direction === 'row'
    });

    return html`
      <div class="${componentClassNames}">
        <div class="al-c-time-selector-list__inner">
          <h4 class="al-c-time-selector-list__heading">${this.timeSelectorLabel}</h4>
          <ul class="al-c-time-selector-list__list">
            ${this.times.map((time: { value: Date; available: boolean }) => {
              return html`
                <li class="al-c-time-selector-list__item" id="al-time-${format(time.value, 'hmma')}">
                  ${time.value.getTime() !== 0
                    ? html`
                        <button
                          class="al-c-time-selector-list__button
                          ${this.setActive(time) ? 'al-is-active' : ''}
                          ${this.setAvailable(time) ? 'al-is-available' : ''}"
                          aria-pressed=${this.setActive(time) ? 'true' : 'false'}
                          ?data-selected=${this.setActive(time)}
                          @click=${() => this.handleOnClick(time)}
                          ?disabled=${!this.setAvailable(time)}
                          aria-label="${format(time.value, this.displayFormat)}"
                        >
                          ${format(time.value, this.displayFormat)}
                        </button>
                      `
                    : ''}
                </li>
              `;
            })}
          </ul>
        </div>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALTimeSelectorList.el) === undefined) {
  customElements.define(ALTimeSelectorList.el, ALTimeSelectorList);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-time-selector-list': ALTimeSelectorList;
  }
}
