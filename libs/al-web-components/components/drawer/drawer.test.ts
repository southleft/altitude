import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import './drawer';
import '../button/button';
import type { ALDrawer } from './drawer';

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const container = (el: ALDrawer) => el.shadowRoot!.querySelector('.al-c-drawer__container') as HTMLElement;

describe('al-drawer', () => {
  it('is a modal dialog when it has a backdrop', async () => {
    // drawer.ts:308-318 — with a backdrop the drawer covers the page, so it is
    // a modal. It used to be role="region" with no aria-modal and no trap, and
    // Tab walked straight out behind the backdrop.
    const el = await fixture<ALDrawer>(html`<al-drawer hasBackdrop><p>Body</p></al-drawer>`);
    await el.updateComplete;
    expect(container(el).getAttribute('role')).toBe('dialog');
    expect(container(el).getAttribute('aria-modal')).toBe('false');

    el.open();
    await el.updateComplete;
    expect(container(el).getAttribute('aria-modal')).toBe('true');
  });

  it('stays a plain region when it has no backdrop, and claims no modality', async () => {
    const el = await fixture<ALDrawer>(html`<al-drawer><p>Body</p></al-drawer>`);
    await el.updateComplete;
    expect(container(el).getAttribute('role')).toBe('region');
    expect(container(el).hasAttribute('aria-modal'), 'a non-blocking panel must not claim aria-modal').toBe(false);
  });

  it('wraps a modal drawer in a focus trap and a non-modal one not at all', async () => {
    const modal = await fixture<ALDrawer>(html`<al-drawer hasBackdrop><p>Body</p></al-drawer>`);
    await modal.updateComplete;
    expect(modal.shadowRoot!.querySelector('al-focus-trap')).not.toBeNull();

    const panel = await fixture<ALDrawer>(html`<al-drawer><p>Body</p></al-drawer>`);
    await panel.updateComplete;
    expect(panel.shadowRoot!.querySelector('al-focus-trap')).toBeNull();
  });

  it('keeps the closed drawer out of the tab order and the a11y tree', async () => {
    const el = await fixture<ALDrawer>(html`<al-drawer hasBackdrop><button>Inside</button></al-drawer>`);
    await el.updateComplete;
    expect(container(el).hasAttribute('inert')).toBe(true);
    expect(container(el).getAttribute('aria-hidden')).toBe('true');

    el.open();
    await el.updateComplete;
    expect(container(el).hasAttribute('inert')).toBe(false);
    expect(container(el).getAttribute('aria-hidden')).toBe('false');
  });

  it('makes the rest of the page inert while open and restores it on close', async () => {
    const outside = document.createElement('div');
    outside.id = 'al-test-drawer-outside';
    document.body.append(outside);
    try {
      const el = await fixture<ALDrawer>(html`<al-drawer hasBackdrop><p>Body</p></al-drawer>`);
      await el.updateComplete;
      el.open();
      await el.updateComplete;
      expect(outside.hasAttribute('inert')).toBe(true);

      el.close();
      await el.updateComplete;
      expect(outside.hasAttribute('inert')).toBe(false);
    } finally {
      outside.remove();
    }
  });

  it('labels the drawer only when there is a header to label it with', async () => {
    const bare = await fixture<ALDrawer>(html`<al-drawer hasBackdrop><p>Body</p></al-drawer>`);
    await bare.updateComplete;
    expect(container(bare).hasAttribute('aria-labelledby'), 'a dangling IDREF is worse than none').toBe(false);

    const titled = await fixture<ALDrawer>(html`
      <al-drawer hasBackdrop><span slot="header">Filters</span><p>Body</p></al-drawer>
    `);
    await titled.updateComplete;
    const labelledBy = container(titled).getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    const target = titled.shadowRoot!.querySelector(`[id="${labelledBy}"]`);
    expect(target).not.toBeNull();
    // The labelled node holds the header slot; the visible text is projected
    // light DOM, so read it through the slot assignment rather than textContent.
    const slot = target!.querySelector('slot[name="header"]') as HTMLSlotElement;
    expect(slot.assignedElements().map((n) => n.textContent)).toEqual(['Filters']);
  });

  it('reports opening and closing through its events', async () => {
    const el = await fixture<ALDrawer>(html`<al-drawer hasBackdrop><p>Body</p></al-drawer>`);
    const seen: string[] = [];
    el.addEventListener('onDrawerOpen', () => seen.push('open'));
    el.addEventListener('onDrawerClose', () => seen.push('close'));

    el.open();
    await el.updateComplete;
    el.close();
    await el.updateComplete;
    await tick();
    expect(seen).toEqual(['open', 'close']);
  });

  it('opens from a NON-focusable slotted trigger by keyboard', async () => {
    // The trigger wrapper is a plain <div> carrying @click. A focusable slotted
    // control produces a click on Enter that bubbles up to it; an inert one had
    // NO keyboard path at all, so the component could not be opened without a
    // mouse (WCAG 2.1.1). Fixed 2026-08-25 with al-tooltip's existing pattern.
    const el = await fixture<ALDrawer>(html`
      <al-drawer><span slot="trigger">Open</span><p>Body</p></al-drawer>
    `);
    await el.updateComplete;
    await tick();

    const trigger = el.shadowRoot!.querySelector('.al-c-drawer__trigger') as HTMLElement;
    expect(trigger.getAttribute('tabindex'), 'an inert trigger needs its own tab stop').toBe('0');

    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    await tick();
    expect(el.isActive, 'Enter must open it').toBe(true);
  });

  it('does NOT add a second tab stop when the slotted trigger is already focusable', async () => {
    const el = await fixture<ALDrawer>(html`
      <al-drawer><al-button slot="trigger">Open</al-button><p>Body</p></al-drawer>
    `);
    await el.updateComplete;
    await tick();

    const trigger = el.shadowRoot!.querySelector('.al-c-drawer__trigger') as HTMLElement;
    expect(trigger.hasAttribute('tabindex'), 'the slotted button is the tab stop').toBe(false);
  });

  it('honours disableBackdropClick: an outside press no longer closes it', async () => {
    // The flag used to be a phantom: handleOnClickOutside closed the drawer regardless.
    const sticky = await fixture<ALDrawer>(html`<al-drawer hasBackdrop disableBackdropClick><p>Body</p></al-drawer>`);
    sticky.open();
    await sticky.updateComplete;
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await sticky.updateComplete;
    expect(sticky.isActive).toBe(true);
    sticky.close();
    await sticky.updateComplete;

    const plain = await fixture<ALDrawer>(html`<al-drawer hasBackdrop><p>Body</p></al-drawer>`);
    plain.open();
    await plain.updateComplete;
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await plain.updateComplete;
    expect(plain.isActive).toBe(false);
  });

  it('runs the full open/close contract when isActive is set directly', async () => {
    const outside = document.createElement('div');
    document.body.append(outside);
    try {
      const el = await fixture<ALDrawer>(html`<al-drawer hasBackdrop><p>Body</p></al-drawer>`);
      const seen: string[] = [];
      el.addEventListener('onDrawerOpen', () => seen.push('open'));
      el.addEventListener('onDrawerClose', () => seen.push('close'));

      el.isActive = true;
      await el.updateComplete;
      expect(outside.hasAttribute('inert')).toBe(true);

      el.isActive = false;
      await el.updateComplete;
      expect(outside.hasAttribute('inert')).toBe(false);
      expect(seen).toEqual(['open', 'close']);
    } finally {
      outside.remove();
    }
  });

  it('sets aria-expanded on the trigger: isExpanded on an al-button, the attribute on a native button', async () => {
    // setAria() wrote `isExpanded` onto the element INSIDE the trigger's shadow
    // root, which does nothing, so aria-expanded was never set at all.
    const alButton = await fixture<ALDrawer>(html`
      <al-drawer><al-button slot="trigger">Filters</al-button><p>Body</p></al-drawer>
    `);
    await tick();
    const inner = alButton.querySelector('al-button')!.shadowRoot!.querySelector('button')!;
    alButton.open();
    await alButton.updateComplete;
    await (alButton.querySelector('al-button') as any).updateComplete;
    expect(inner.getAttribute('aria-expanded')).toBe('true');
    alButton.close();
    await alButton.updateComplete;
    await (alButton.querySelector('al-button') as any).updateComplete;
    expect(inner.getAttribute('aria-expanded')).toBe('false');

    const native = await fixture<ALDrawer>(html`
      <al-drawer><button slot="trigger">Filters</button><p>Body</p></al-drawer>
    `);
    await tick();
    native.open();
    await native.updateComplete;
    expect(native.querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('gives a NON-focusable trigger wrapper the button role and aria-expanded', async () => {
    const el = await fixture<ALDrawer>(html`<al-drawer><span slot="trigger">Filters</span><p>Body</p></al-drawer>`);
    await el.updateComplete;
    await tick();
    const wrapper = el.shadowRoot!.querySelector('.al-c-drawer__trigger') as HTMLElement;
    expect(wrapper.getAttribute('role')).toBe('button');
    expect(wrapper.getAttribute('aria-expanded')).toBe('false');
    el.open();
    await el.updateComplete;
    expect(wrapper.getAttribute('aria-expanded')).toBe('true');
  });

  it('returns focus to a plain <button> trigger after closing from inside', async () => {
    // The dialog fixed this for plain triggers; the drawer still looked only
    // inside the trigger's shadow root, which a <button> does not have.
    const el = await fixture<ALDrawer>(html`
      <al-drawer hasBackdrop>
        <button slot="trigger">Filters</button>
        <span slot="header">Filters</span>
        <p>Body</p>
      </al-drawer>
    `);
    await tick();
    const trigger = el.querySelector('button')!;
    await userEvent.click(trigger);
    await el.updateComplete;
    await tick(60);
    expect(el.isActive).toBe(true);

    const closeBtn = el.shadowRoot!.querySelector('.al-c-drawer__close-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement;
    closeBtn.focus();
    closeBtn.click();
    await el.updateComplete;
    await tick();
    expect(el.isActive).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('opens from the right with position="right", and still honours the deprecated alignment', async () => {
    const el = await fixture<ALDrawer>(html`<al-drawer position="right"><p>Body</p></al-drawer>`);
    expect(el.shadowRoot!.querySelector('.al-c-drawer')!.classList.contains('al-c-drawer--right')).toBe(true);

    const legacy = await fixture<ALDrawer>(html`<al-drawer alignment="right"><p>Body</p></al-drawer>`);
    expect(legacy.shadowRoot!.querySelector('.al-c-drawer')!.classList.contains('al-c-drawer--right')).toBe(true);

    const both = await fixture<ALDrawer>(html`<al-drawer alignment="right" position="left"><p>Body</p></al-drawer>`);
    expect(both.shadowRoot!.querySelector('.al-c-drawer')!.classList.contains('al-c-drawer--right')).toBe(false);
  });

  it('applies width when it changes after the first render', async () => {
    const el = await fixture<ALDrawer>(html`<al-drawer><p>Body</p></al-drawer>`);
    el.width = 480;
    await el.updateComplete;
    expect(el.style.getPropertyValue('--al-drawer-container-width')).toBe('480px');
  });

  it('lets Tab reach every slotted field of a modal drawer form, then wraps', async () => {
    // The trap could not see focus on slotted content, so Tab from the first
    // field wrapped to the close button and every later field was out of reach
    // (inventory dashboard pattern: "Add product").
    const el = await fixture<ALDrawer>(html`
      <al-drawer hasBackdrop>
        <span slot="header">Add product</span>
        <div><input id="name" aria-label="Product name" /><input id="sku" aria-label="SKU" /></div>
        <al-button slot="footer" id="save">Save product</al-button>
      </al-drawer>
    `);
    el.open();
    await el.updateComplete;
    await tick(500);
    (el.querySelector('#name') as HTMLElement).focus();

    await userEvent.tab();
    expect(document.activeElement!.id).toBe('sku');
    await userEvent.tab();
    expect(document.activeElement!.id, 'the footer action is reachable').toBe('save');
    await userEvent.tab();
    const close = el.shadowRoot!.querySelector('.al-c-drawer__close-button') as HTMLElement;
    expect(el.shadowRoot!.activeElement, 'Tab from the last control wraps to the close button').toBe(close);
  });
});
