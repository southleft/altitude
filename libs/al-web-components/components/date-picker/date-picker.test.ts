import { fixture, html } from '@open-wc/testing-helpers';
import { page } from '@vitest/browser/context';
import { afterEach, describe, expect, it } from 'vitest';
import { overrideTopLayerSupport } from '../../controllers/top-layer';
import './date-picker';
import '../dialog/dialog';
import type { ALDatePicker } from './date-picker';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
/** The <al-input> host inside the picker's shadow root, and the real input inside it. */
const field = (el: ALDatePicker) => el.shadowRoot!.querySelector('.al-c-date-picker__input') as HTMLElement & { updateComplete: Promise<unknown> };
const textbox = (el: ALDatePicker) => field(el).shadowRoot!.querySelector('input') as HTMLInputElement;
const popup = (el: ALDatePicker) => el.shadowRoot!.querySelector('.al-c-date-picker__popup') as HTMLElement;
const calendar = (el: ALDatePicker) => el.shadowRoot!.querySelector('.al-c-date-picker__calendar') as HTMLElement & { updateComplete: Promise<unknown> };
const firstDay = (el: ALDatePicker) =>
  calendar(el).shadowRoot!.querySelector('button.al-c-calendar__item:not([disabled])') as HTMLButtonElement;

describe('al-date-picker', () => {
  it('labels itself "Date" by default, not "Date and Time"', async () => {
    const el = await fixture<ALDatePicker>(html`<al-date-picker></al-date-picker>`);
    expect(el.label).toBe('Date');
  });

  it('opens on a click of the field and reports it', async () => {
    const el = await fixture<ALDatePicker>(html`<al-date-picker label="Ship date"></al-date-picker>`);
    const seen: string[] = [];
    el.addEventListener('onDatePickerOpen', () => seen.push('open'));
    field(el).click();
    await el.updateComplete;
    expect(popup(el).hidden).toBe(false);
    expect(field(el).getAttribute('aria-expanded')).toBe('true');
    expect(seen).toEqual(['open']);
  });

  it('neither opens nor reports a close while disabled', async () => {
    // toggleActiveCalendar() used to skip the toggle but still dispatch
    // onDatePickerClose on every click of a disabled field.
    const el = await fixture<ALDatePicker>(html`<al-date-picker label="Ship date" isDisabled></al-date-picker>`);
    const seen: string[] = [];
    el.addEventListener('onDatePickerOpen', () => seen.push('open'));
    el.addEventListener('onDatePickerClose', () => seen.push('close'));
    field(el).click();
    await el.updateComplete;
    expect(popup(el).hidden).toBe(true);
    expect(seen).toEqual([]);
  });

  it('closes on Escape from inside the calendar and returns focus to the field', async () => {
    const el = await fixture<ALDatePicker>(html`<al-date-picker label="Ship date"></al-date-picker>`);
    field(el).click();
    await el.updateComplete;
    await tick(); // the calendar builds its day grid in a timeout
    await calendar(el).updateComplete;
    const day = firstDay(el);
    day.focus();

    day.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, composed: true }));
    await el.updateComplete;
    expect(popup(el).hidden).toBe(true);
    expect(field(el).shadowRoot!.activeElement).toBe(textbox(el));
  });

  it('closes after a pick, sets value and returns focus to the field', async () => {
    const el = await fixture<ALDatePicker>(html`<al-date-picker label="Ship date" dateFormat="yyyy/MM/dd"></al-date-picker>`);
    const seen: string[] = [];
    el.addEventListener('onDatePickerChange', (e) => seen.push(`change:${(e as CustomEvent).detail.value}`));
    el.addEventListener('onDatePickerClose', () => seen.push('close'));
    field(el).click();
    await el.updateComplete;
    await tick(); // the calendar builds its day grid in a timeout
    await calendar(el).updateComplete;

    const day = firstDay(el);
    const iso = day.getAttribute('data-date')!.replace(/-/g, '/');
    day.click();
    await el.updateComplete;
    await tick();

    expect(el.value).toBe(iso);
    expect(seen).toEqual([`change:${iso}`, 'close']);
    expect(popup(el).hidden).toBe(true);
    expect(field(el).shadowRoot!.activeElement).toBe(textbox(el));
  });

  it('submits name=value to the owning form, and nothing while empty or disabled', async () => {
    // `name` used to be passed to the inner al-input, which lives in the shadow
    // root where no form can see it, so nothing was ever submitted.
    const form = await fixture<HTMLFormElement>(html`
      <form><al-date-picker label="Ship date" name="shipDate"></al-date-picker></form>
    `);
    const el = form.querySelector('al-date-picker') as ALDatePicker;
    await el.updateComplete;
    expect((el.constructor as any).formAssociated).toBe(true);
    expect(new FormData(form).get('shipDate')).toBeNull();

    el.value = 'Nov 29, 2026';
    await el.updateComplete;
    expect(new FormData(form).get('shipDate')).toBe('Nov 29, 2026');

    el.isDisabled = true;
    await el.updateComplete;
    expect(new FormData(form).get('shipDate')).toBeNull();
  });
});

/** The open calendar renders in the top layer (controllers/top-layer.ts; dashboards gap floating-clipped). */
describe('al-date-picker in the top layer', () => {
  afterEach(() => overrideTopLayerSupport({}));

  const body = (el: ALDatePicker) => el.shadowRoot!.querySelector('.al-c-date-picker__body')!.getBoundingClientRect();

  for (const mode of ['anchor positioning', 'measured fallback'] as const) {
    it(`escapes an overflow: hidden ancestor and opens under the field (${mode})`, async () => {
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      await page.viewport(1024, 800);
      const box = await fixture<HTMLDivElement>(html`
        <div style="overflow: hidden; height: 96px; width: 320px; padding: 8px">
          <al-date-picker label="Ship date"></al-date-picker>
        </div>
      `);
      const el = box.querySelector('al-date-picker') as ALDatePicker;
      await el.updateComplete;
      field(el).click();
      await el.updateComplete;
      await tick(); // the calendar builds its day grid in a timeout
      await calendar(el).updateComplete;

      const p = popup(el).getBoundingClientRect();
      expect(popup(el).matches(':popover-open')).toBe(true);
      expect(Math.round(p.left)).toBe(Math.round(body(el).left));
      expect(p.top - body(el).bottom).toBeGreaterThanOrEqual(0);
      expect(p.top - body(el).bottom).toBeLessThan(8);
      expect(p.bottom).toBeGreaterThan(box.getBoundingClientRect().bottom + 100);
      // A day in the lower half of the calendar is clickable, not covered by the page.
      const hit = document.elementFromPoint(p.left + 30, p.bottom - 30);
      expect(hit === el || el.contains(hit), 'the calendar is painted below the clipping box').toBe(true);

      field(el).click();
      await el.updateComplete;
      expect(popup(el).matches(':popover-open')).toBe(false);
      expect(popup(el).hidden).toBe(true);
    });
  }

  for (const mode of ['anchor positioning', 'measured fallback'] as const) {
    it(`opens above the field at the end of a scrolled page, where nothing could scroll to it (${mode})`, async () => {
      // The flip compared the popup's viewport bottom with the body's document height, so once the
      // page was scrolled it never flipped; a top-layer popup does not make the page longer.
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      await page.viewport(1024, 600);
      const wrap = await fixture<HTMLDivElement>(html`<div><div style="height: 1400px"></div><al-date-picker label="Ship date"></al-date-picker></div>`);
      const el = wrap.querySelector('al-date-picker') as ALDatePicker;
      await el.updateComplete;
      const scroller = document.scrollingElement!;
      scroller.scrollTop = scroller.scrollHeight;
      try {
        await tick();
        field(el).click();
        await el.updateComplete;
        await tick(40); // the flip check runs in a timeout
        await calendar(el).updateComplete;
        await new Promise((r) => requestAnimationFrame(r));
        const p = popup(el).getBoundingClientRect();
        expect(scroller.scrollTop, 'the page is scrolled').toBeGreaterThan(0);
        expect(popup(el).classList.contains('al-c-date-picker__popup--top')).toBe(true);
        expect(p.bottom).toBeLessThanOrEqual(body(el).top);
        expect(p.top).toBeGreaterThanOrEqual(0);
      } finally {
        scroller.scrollTop = 0;
        await page.viewport(1024, 800);
      }
    });
  }

  it('closes only the calendar on Escape inside an al-dialog', async () => {
    const dialog = await fixture<HTMLElement & { open(): void; isActive: boolean; updateComplete: Promise<unknown> }>(html`
      <al-dialog heading="New purchase order" .transitionDelay=${0}><al-date-picker label="Ship date"></al-date-picker></al-dialog>
    `);
    dialog.open();
    await dialog.updateComplete;
    const el = dialog.querySelector('al-date-picker') as ALDatePicker;
    field(el).click();
    await el.updateComplete;
    expect(el.isActiveCalendar).toBe(true);
    popup(el).dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, composed: true, cancelable: true }));
    await el.updateComplete;
    await dialog.updateComplete;
    expect(el.isActiveCalendar, 'the calendar closed').toBe(false);
    expect(dialog.isActive, 'the dialog stays open').toBe(true);
  });

  it('keeps the full-screen overlay up to the small breakpoint', async () => {
    await page.viewport(400, 700);
    const el = await fixture<ALDatePicker>(html`<al-date-picker label="Ship date"></al-date-picker>`);
    field(el).click();
    await el.updateComplete;
    const p = popup(el).getBoundingClientRect();
    expect(popup(el).matches(':popover-open')).toBe(true);
    expect([Math.round(p.left), Math.round(p.top), Math.round(p.width), Math.round(p.height)]).toEqual([0, 0, 400, 700]);
    await page.viewport(1024, 800);
  });
});
