import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './time-selector-list';
import type { ALTimeSelectorList } from './time-selector-list';

const buttons = (el: ALTimeSelectorList) =>
  [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('button.al-c-time-selector-list__button')];
const labels = (el: ALTimeSelectorList) => buttons(el).map((b) => b.textContent!.trim());

describe('al-time-selector-list', () => {
  it('lists the whole day in 30-minute slots by default', async () => {
    const el = await fixture<ALTimeSelectorList>(html`<al-time-selector-list></al-time-selector-list>`);
    await el.updateComplete;
    const all = labels(el);
    expect(all).toHaveLength(48);
    expect(all[0]).toBe('12:00 AM');
    expect(all.at(-1)).toBe('11:30 PM');
  });

  it('bounds the list to timeStart:00 through timeEnd:00, whatever the time of day', async () => {
    // The window used to be built from setHours(new Date(), h) minus one
    // increment, which kept the CURRENT minutes, so a 9-17 window ran
    // 9:30-5:30 in the second half of every hour.
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list timeStart="9" timeEnd="17"></al-time-selector-list>`
    );
    await el.updateComplete;
    const all = labels(el);
    expect(all[0]).toBe('9:00 AM');
    expect(all.at(-1)).toBe('5:00 PM');
    expect(all).toHaveLength(17);
  });

  it('treats timeStart 0 (midnight) as a real bound', async () => {
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list timeStart="0" timeEnd="1" timeIncrements="15"></al-time-selector-list>`
    );
    await el.updateComplete;
    expect(labels(el)).toEqual(['12:00 AM', '12:15 AM', '12:30 AM', '12:45 AM', '1:00 AM']);
  });

  it('rebuilds the slots when the increment changes after the first render', async () => {
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list timeStart="9" timeEnd="10"></al-time-selector-list>`
    );
    await el.updateComplete;
    expect(labels(el)).toHaveLength(3);

    el.timeIncrements = 15;
    await el.updateComplete;
    expect(labels(el)).toEqual(['9:00 AM', '9:15 AM', '9:30 AM', '9:45 AM', '10:00 AM']);
  });

  it('shows the midnight hour as 00:xx on the 24-hour clock, not 24:xx', async () => {
    // is24HourFormat used to swap timeFormat for date-fns `kk:mm`, whose hour
    // runs 1-24.
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list is24HourFormat timeStart="0" timeEnd="1"></al-time-selector-list>`
    );
    await el.updateComplete;
    expect(labels(el)).toEqual(['00:00', '00:30', '01:00']);
    expect(el.timeFormat, 'the flag no longer overwrites timeFormat').toBe('h:mm a');

    el.is24HourFormat = false;
    await el.updateComplete;
    expect(labels(el)[0], 'and it can be turned off again').toBe('12:00 AM');
  });

  it('reads is24HourFormat="false" as off', async () => {
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list is24HourFormat="false" timeStart="13" timeEnd="13"></al-time-selector-list>`
    );
    await el.updateComplete;
    expect(labels(el)).toEqual(['1:00 PM']);
  });

  it('fires the formatted slot and marks it pressed when a slot is picked', async () => {
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list timeStart="9" timeEnd="10"></al-time-selector-list>`
    );
    await el.updateComplete;
    const seen: string[] = [];
    el.addEventListener('onTimeSelectorListChange', (e) => seen.push((e as CustomEvent).detail.value));

    expect(buttons(el).map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false']);
    buttons(el)[1].click();
    await el.updateComplete;

    expect(seen).toEqual(['9:30 AM']);
    expect(buttons(el).map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
  });

  it('forgets the picked slot on resetTime, so turning it off again does not bring the slot back', async () => {
    // <al-date-time-picker> binds resetTime as a string attribute: "true" on Cancel, "false" when it
    // reopens. With "false" now read as false, the reopened list showed the CANCELLED slot pressed
    // while the picker's field read the restored time.
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list timeStart="9" timeEnd="10" resetTime="false"></al-time-selector-list>`
    );
    await el.updateComplete;
    const pressed = () => buttons(el).map((b) => b.getAttribute('aria-pressed'));
    buttons(el)[2].click();
    await el.updateComplete;
    expect(pressed()).toEqual(['false', 'false', 'true']);

    el.setAttribute('resettime', 'true');
    await el.updateComplete;
    expect(pressed(), 'cancelled: nothing picked').toEqual(['false', 'false', 'false']);

    el.setAttribute('resettime', 'false');
    await el.updateComplete;
    expect(pressed(), 'reopened: the cancelled slot stays cleared').toEqual(['false', 'false', 'false']);

    // Picking again still works after a reset.
    buttons(el)[0].click();
    await el.updateComplete;
    expect(pressed()).toEqual(['true', 'false', 'false']);
  });

  it('highlights activeTime until the user picks another slot', async () => {
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list timeStart="9" timeEnd="10" activeTime="10:00"></al-time-selector-list>`
    );
    await el.updateComplete;
    expect(buttons(el).map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
  });

  it('disables the slots outside disabledMinTime and disabledMaxTime', async () => {
    const el = await fixture<ALTimeSelectorList>(html`
      <al-time-selector-list timeStart="9" timeEnd="11" disabledMinTime="09:30" disabledMaxTime="10:30"></al-time-selector-list>
    `);
    await el.updateComplete;
    expect(buttons(el).map((b) => b.disabled)).toEqual([true, false, false, false, true]);
  });

  it('falls back to 30-minute steps instead of looping forever on a zero increment', async () => {
    const el = await fixture<ALTimeSelectorList>(
      html`<al-time-selector-list timeIncrements="0" timeStart="9" timeEnd="10"></al-time-selector-list>`
    );
    await el.updateComplete;
    expect(labels(el)).toEqual(['9:00 AM', '9:30 AM', '10:00 AM']);
  });
});
