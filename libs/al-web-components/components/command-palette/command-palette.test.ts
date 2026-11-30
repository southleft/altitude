import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { afterEach, describe, expect, it } from 'vitest';
import './command-palette';
import '../button/button';
import type { ALCommandPalette } from './command-palette';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const dialog = (el: ALCommandPalette) => el.shadowRoot!.querySelector('[role="dialog"]') as HTMLElement;
const search = (el: ALCommandPalette) => el.shadowRoot!.querySelector('.al-c-command-palette__input') as HTMLInputElement;
const options = (el: ALCommandPalette) => [...el.shadowRoot!.querySelectorAll('[role="option"]')] as HTMLElement[];

const ACTIONS = JSON.stringify([
  { id: 'orders', label: 'Go to Orders', group: 'Navigate' },
  { id: 'export', label: 'Export inventory', group: 'Inventory', keywords: ['csv', 'download'] }
]);

afterEach(() => {
  document.body.style.removeProperty('overflow');
});

describe('al-command-palette', () => {
  it('names its dialog from dialogLabel, falling back to the deprecated ariaLabel', async () => {
    // `ariaLabel` shadows the element's built-in ARIA reflection, so
    // `aria-label` on the host did nothing; `dialogLabel` replaces it.
    const plain = await fixture<ALCommandPalette>(html`<al-command-palette></al-command-palette>`);
    expect(dialog(plain).getAttribute('aria-label')).toBe('Command palette');

    const named = await fixture<ALCommandPalette>(html`<al-command-palette dialogLabel="Search the store"></al-command-palette>`);
    expect(dialog(named).getAttribute('aria-label')).toBe('Search the store');

    const legacy = await fixture<ALCommandPalette>(html`<al-command-palette ariaLabel="Legacy name"></al-command-palette>`);
    expect(dialog(legacy).getAttribute('aria-label'), 'the deprecated alias still works').toBe('Legacy name');

    const both = await fixture<ALCommandPalette>(html`<al-command-palette dialogLabel="New" ariaLabel="Old"></al-command-palette>`);
    expect(dialog(both).getAttribute('aria-label')).toBe('New');
  });

  it('runs the full open/close contract when isActive is set directly', async () => {
    // Setting `isActive` used to show the panel and skip everything open()
    // and close() do: no inert page, no events, no focus restore.
    const outside = document.createElement('button');
    outside.textContent = 'Outside';
    document.body.append(outside);
    try {
      // The default transitionDelay: focus moves only once the panel's visibility
      // transition is under way (a still-hidden input cannot take focus).
      const el = await fixture<ALCommandPalette>(html`<al-command-palette></al-command-palette>`);
      const seen: string[] = [];
      el.addEventListener('onCommandPaletteOpen', () => seen.push('open'));
      el.addEventListener('onCommandPaletteClose', () => seen.push('close'));
      outside.focus();

      el.isActive = true;
      await el.updateComplete;
      await tick(350);
      expect(outside.hasAttribute('inert'), 'the page behind is inert').toBe(true);
      expect(el.shadowRoot!.activeElement, 'focus moved into the search field').toBe(search(el));

      el.isActive = false;
      await el.updateComplete;
      await tick();
      expect(outside.hasAttribute('inert')).toBe(false);
      expect(document.activeElement, 'focus is restored').toBe(outside);
      expect(seen).toEqual(['open', 'close']);
    } finally {
      outside.remove();
    }
  });

  it('reports open() and close() exactly once each', async () => {
    const el = await fixture<ALCommandPalette>(html`<al-command-palette transitionDelay="0"></al-command-palette>`);
    const seen: string[] = [];
    el.addEventListener('onCommandPaletteOpen', (e) => seen.push(`open:${(e as CustomEvent).detail.active}:${el.isActive}`));
    el.addEventListener('onCommandPaletteClose', (e) => seen.push(`close:${(e as CustomEvent).detail.active}:${el.isActive}`));

    el.open();
    await el.updateComplete;
    el.close();
    await el.updateComplete;
    expect(seen).toEqual(['open:true:true', 'close:false:false']);
  });

  it('closes on a press on the backdrop, but not on a press inside the panel', async () => {
    // The backdrop is drawn inside the component, so "outside the host" was
    // the wrong test: a backdrop click counted as inside and never closed it.
    const el = await fixture<ALCommandPalette>(html`<al-command-palette transitionDelay="0" actions=${ACTIONS}></al-command-palette>`);
    el.open();
    await el.updateComplete;

    search(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.isActive, 'a press inside the panel keeps it open').toBe(true);

    const backdrop = el.shadowRoot!.querySelector('.al-c-command-palette') as HTMLElement;
    backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.isActive).toBe(false);
  });

  it('opens from a slotted trigger and returns focus to it on Escape', async () => {
    const el = await fixture<ALCommandPalette>(html`
      <al-command-palette transitionDelay="0" actions=${ACTIONS}>
        <al-button slot="trigger" variant="secondary">Search…</al-button>
      </al-command-palette>
    `);
    await el.updateComplete;
    await tick();
    const trigger = el.querySelector('al-button')!;
    const triggerButton = trigger.shadowRoot!.querySelector('button') as HTMLButtonElement;
    expect(el.shadowRoot!.querySelector('.al-c-command-palette__trigger')!.hasAttribute('tabindex'), 'the slotted button is the tab stop').toBe(false);

    await userEvent.click(triggerButton);
    await el.updateComplete;
    await tick();
    expect(el.isActive).toBe(true);

    search(el).dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, composed: true }));
    await el.updateComplete;
    await tick();
    expect(el.isActive).toBe(false);
    expect(trigger.shadowRoot!.activeElement).toBe(triggerButton);
  });

  it('toggles on Cmd/Ctrl+K only when enableShortcut is set', async () => {
    const off = await fixture<ALCommandPalette>(html`<al-command-palette transitionDelay="0"></al-command-palette>`);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    await off.updateComplete;
    expect(off.isActive).toBeFalsy();

    const on = await fixture<ALCommandPalette>(html`<al-command-palette transitionDelay="0" enableShortcut></al-command-palette>`);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
    await on.updateComplete;
    expect(on.isActive).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
    await on.updateComplete;
    expect(on.isActive).toBe(false);
  });

  it('reports the chosen action, then closes', async () => {
    const el = await fixture<ALCommandPalette>(html`<al-command-palette transitionDelay="0" actions=${ACTIONS}></al-command-palette>`);
    const seen: string[] = [];
    el.addEventListener('onCommandPaletteAction', (e) => seen.push(`action:${(e as CustomEvent).detail.action.id}`));
    el.addEventListener('onCommandPaletteClose', () => seen.push('close'));
    el.open();
    await el.updateComplete;

    search(el).value = 'csv';
    search(el).dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(options(el).map((o) => o.textContent!.trim())).toEqual(['Export inventory']);

    search(el).dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true, composed: true }));
    await el.updateComplete;
    expect(seen).toEqual(['action:export', 'close']);
    expect(el.isActive).toBe(false);
  });

  it('never leaves the page inert when removed while open', async () => {
    const outside = document.createElement('div');
    document.body.append(outside);
    try {
      const el = await fixture<ALCommandPalette>(html`<al-command-palette transitionDelay="0"></al-command-palette>`);
      el.open();
      await el.updateComplete;
      expect(outside.hasAttribute('inert')).toBe(true);
      el.remove();
      expect(outside.hasAttribute('inert')).toBe(false);
    } finally {
      outside.remove();
    }
  });
});
