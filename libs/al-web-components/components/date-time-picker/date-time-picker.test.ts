import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './date-time-picker';
import '../dialog/dialog';
import type { ALDateTimePicker } from './date-time-picker';

/** The <al-input> host inside the picker's shadow root, and the real input inside it. */
const field = (el: ALDateTimePicker) => el.shadowRoot!.querySelector('.al-c-date-time-picker__input') as HTMLElement;
const textbox = (el: ALDateTimePicker) => field(el).shadowRoot!.querySelector('input') as HTMLInputElement;
const popup = (el: ALDateTimePicker) => el.shadowRoot!.querySelector('.al-c-date-time-picker__popup') as HTMLElement;

describe('al-date-time-picker', () => {
  it('highlights setActiveTime in the time list (it was bound to a property the list does not have)', async () => {
    const el = await fixture<ALDateTimePicker>(html`<al-date-time-picker label="Delivery window" setActiveTime="16:00"></al-date-time-picker>`);
    field(el).click();
    await el.updateComplete;
    const list = el.shadowRoot!.querySelector('.al-c-date-time-picker__time-selector-list') as HTMLElement & {
      activeTime: string;
      updateComplete: Promise<unknown>;
    };
    await list.updateComplete;
    expect(list.activeTime).toBe('16:00');
    const pressed = [...list.shadowRoot!.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.getAttribute('aria-label'));
    expect(pressed).toEqual(['4:00 PM']);
  });

  it('exposes the same combobox-opens-a-dialog ARIA as al-date-picker', async () => {
    // The field had no role, aria-haspopup, aria-expanded or aria-controls, so
    // nothing said a popup opens; al-date-picker already carried them.
    const el = await fixture<ALDateTimePicker>(html`<al-date-time-picker label="Delivery window"></al-date-time-picker>`);
    expect(field(el).getAttribute('role')).toBe('combobox');
    expect(field(el).getAttribute('aria-haspopup')).toBe('dialog');
    expect(field(el).getAttribute('aria-expanded')).toBe('false');
    expect(field(el).hasAttribute('aria-controls')).toBe(false);

    field(el).click();
    await el.updateComplete;
    expect(field(el).getAttribute('aria-expanded')).toBe('true');
    const controls = field(el).getAttribute('aria-controls');
    expect(controls).toBeTruthy();
    expect(el.shadowRoot!.querySelector(`[id="${controls}"]`), 'aria-controls points at the popup').toBe(popup(el));
  });

  it('keeps isSmallScreen on the component when the window resizes', async () => {
    // The resize listener was unbound, so `this` was the window: resizes set
    // `window.isSmallScreen` and never reached the component.
    const el = await fixture<ALDateTimePicker>(html`<al-date-time-picker></al-date-time-picker>`);
    delete (window as any).isSmallScreen;
    el.isSmallScreen = !(window.innerWidth < 480);
    window.dispatchEvent(new Event('resize'));
    expect((window as any).isSmallScreen).toBeUndefined();
    expect(el.isSmallScreen).toBe(window.innerWidth < 480);
  });

  it('closes on Escape like Cancel and returns focus to the field', async () => {
    const el = await fixture<ALDateTimePicker>(html`<al-date-time-picker label="Delivery window"></al-date-time-picker>`);
    const seen: string[] = [];
    el.addEventListener('onDateTimePickerClose', () => seen.push('close'));
    field(el).click();
    await el.updateComplete;
    expect(popup(el).hidden).toBe(false);

    popup(el).dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, composed: true }));
    await el.updateComplete;
    expect(popup(el).hidden).toBe(true);
    expect(seen).toEqual(['close']);
    expect(field(el).shadowRoot!.activeElement).toBe(textbox(el));
  });

  it('closes only the popup on Escape inside an al-dialog', async () => {
    const dialog = await fixture<HTMLElement & { open(): void; isActive: boolean; updateComplete: Promise<unknown> }>(html`
      <al-dialog heading="New purchase order" .transitionDelay=${0}><al-date-time-picker label="Delivery window"></al-date-time-picker></al-dialog>
    `);
    dialog.open();
    await dialog.updateComplete;
    const el = dialog.querySelector('al-date-time-picker') as ALDateTimePicker;
    field(el).click();
    await el.updateComplete;
    expect(popup(el).hidden).toBe(false);
    popup(el).dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, composed: true, cancelable: true }));
    await el.updateComplete;
    await dialog.updateComplete;
    expect(popup(el).hidden, 'the popup closed').toBe(true);
    expect(dialog.isActive, 'the dialog stays open').toBe(true);
  });

  it('neither opens nor reports a close while disabled', async () => {
    const el = await fixture<ALDateTimePicker>(html`<al-date-time-picker isDisabled></al-date-time-picker>`);
    const seen: string[] = [];
    el.addEventListener('onDateTimePickerOpen', () => seen.push('open'));
    el.addEventListener('onDateTimePickerClose', () => seen.push('close'));
    field(el).click();
    await el.updateComplete;
    expect(popup(el).hidden).toBe(true);
    expect(seen).toEqual([]);
  });

  it('submits name=value to the owning form', async () => {
    const form = await fixture<HTMLFormElement>(html`
      <form><al-date-time-picker label="Delivery window" name="delivery"></al-date-time-picker></form>
    `);
    const el = form.querySelector('al-date-time-picker') as ALDateTimePicker;
    await el.updateComplete;
    expect(new FormData(form).get('delivery')).toBeNull();
    el.value = 'Nov 29, 2026 4:30 PM';
    await el.updateComplete;
    expect(new FormData(form).get('delivery')).toBe('Nov 29, 2026 4:30 PM');
  });
});
