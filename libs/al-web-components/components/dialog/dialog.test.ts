import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import './dialog';
import '../button/button';
import type { ALDialog } from './dialog';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const container = (el: ALDialog) => el.shadowRoot!.querySelector('.al-c-dialog__container') as HTMLElement;

describe('al-dialog', () => {
  it('marks the dialog container inert and aria-modal=false while closed', async () => {
    // dialog.ts:381-386. A closed dialog that is not inert is still tabbable —
    // that was the shipped behavior before the a11y pass.
    const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
    expect(container(el).hasAttribute('inert')).toBe(true);
    expect(container(el).getAttribute('aria-modal')).toBe('false');

    el.open();
    await el.updateComplete;
    expect(container(el).hasAttribute('inert')).toBe(false);
    expect(container(el).getAttribute('aria-modal')).toBe('true');

    el.close();
    await el.updateComplete;
    expect(container(el).hasAttribute('inert')).toBe(true);
  });

  it('makes the rest of the page inert while open and restores it exactly on close', async () => {
    // ALElement.setOutsideInert (ALElement.ts:225-236) — a focus trap only
    // catches Tab; without `inert` a screen-reader user can still arrow into
    // the page behind the dialog.
    const outside = document.createElement('div');
    outside.id = 'al-test-outside';
    const alreadyInert = document.createElement('div');
    alreadyInert.setAttribute('inert', '');
    document.body.append(outside, alreadyInert);
    try {
      const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
      expect(outside.hasAttribute('inert')).toBe(false);

      el.open();
      await el.updateComplete;
      expect(outside.hasAttribute('inert'), 'sibling must go inert while the dialog is open').toBe(true);

      el.close();
      await el.updateComplete;
      expect(outside.hasAttribute('inert')).toBe(false);
      // Elements that were ALREADY inert are not ours to un-inert.
      expect(alreadyInert.hasAttribute('inert')).toBe(true);
    } finally {
      outside.remove();
      alreadyInert.remove();
    }
  });

  it('closes on Escape and reports it through onDialogClose', async () => {
    const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
    const closes: unknown[] = [];
    el.addEventListener('onDialogClose', (e) => closes.push((e as CustomEvent).detail.active));

    el.open();
    await el.updateComplete;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    await el.updateComplete;

    expect(el.isActive).toBe(false);
    expect(closes).toEqual([false]);
  });

  it('closes on an outside mousedown, and does not when disableClickOutside is set', async () => {
    const open = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
    open.open();
    await open.updateComplete;
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await open.updateComplete;
    expect(open.isActive).toBe(false);

    const sticky = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0" disableClickOutside></al-dialog>`);
    sticky.open();
    await sticky.updateComplete;
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await sticky.updateComplete;
    expect(sticky.isActive).toBe(true);
    sticky.close();
  });

  it('returns focus to whatever had it when the dialog was opened programmatically', async () => {
    // dialog.ts:279 captures `previouslyFocused`; dialog.ts:335-338 falls back
    // to it. Before the a11y pass a programmatic open()/close() with no slotted
    // trigger dropped focus to <body> (WCAG 2.4.3).
    const host = await fixture(html`
      <div><button id="al-test-opener">Open</button><al-dialog heading="Hi" transitionDelay="0"></al-dialog></div>
    `);
    const opener = host.querySelector('#al-test-opener') as HTMLButtonElement;
    const el = host.querySelector('al-dialog') as ALDialog;

    opener.focus();
    expect(document.activeElement).toBe(opener);

    el.open();
    await el.updateComplete;
    await tick(30); // let the focus trap take focus
    expect(document.activeElement).not.toBe(opener);

    el.close();
    await el.updateComplete;
    await tick(30);
    expect(document.activeElement).toBe(opener);
  });

  it('returns focus to the slotted trigger when closed by CLICKING the close button', async () => {
    // The regression this pins: `sendFocusToTrigger()` used to be gated on
    // `e?.detail === 0` ("was this a keyboard event?"), so every mouse close
    // path dropped focus. dialog.ts:325-330.
    const el = await fixture<ALDialog>(html`
      <al-dialog heading="Hi" transitionDelay="0"><al-button slot="trigger">Open</al-button></al-dialog>
    `);
    await tick();
    const triggerBtn = el.querySelector('al-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement;

    // A REAL pointer click (detail === 1), not `.click()` — `HTMLElement.click()`
    // synthesizes detail 0, which is exactly the value the old heuristic treated
    // as "keyboard", so a `.click()`-driven test would pass against the bug.
    await userEvent.click(triggerBtn);
    await el.updateComplete;
    await tick(30);
    expect(el.isActive).toBe(true);

    const closeBtn = el.shadowRoot!.querySelector('.al-c-dialog__close-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement;
    await userEvent.click(closeBtn);
    await el.updateComplete;
    await tick(30);

    expect(el.isActive).toBe(false);
    expect(document.activeElement).toBe(el.querySelector('al-button'));
    expect(el.querySelector('al-button')!.shadowRoot!.activeElement).toBe(triggerBtn);
  });

  it('fires onDialogCloseButton only for the close button, and onDialogClose for every path', async () => {
    const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
    let closes = 0;
    let closeButtons = 0;
    el.addEventListener('onDialogClose', () => closes++);
    el.addEventListener('onDialogCloseButton', () => closeButtons++);

    el.open();
    await el.updateComplete;
    el.close();
    await el.updateComplete;
    expect([closes, closeButtons]).toEqual([1, 0]);

    el.open();
    await el.updateComplete;
    (el.shadowRoot!.querySelector('.al-c-dialog__close-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement).click();
    await el.updateComplete;
    expect([closes, closeButtons]).toEqual([2, 1]);
  });

  it('labels the dialog with an id that actually exists in its shadow root', async () => {
    const el = await fixture<ALDialog>(html`<al-dialog heading="Delete file?" transitionDelay="0"></al-dialog>`);
    await el.updateComplete;
    const labelledBy = container(el).getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    const target = el.shadowRoot!.querySelector(`[id="${labelledBy}"]`);
    expect(target, 'aria-labelledby must resolve to a real node').not.toBeNull();
    expect(target!.textContent).toContain('Delete file?');
  });
  it('opens and closes from the KEYBOARD, with no Enter handler of its own', async () => {
    // Ported from dialog.stories.ts Default, which sent `{Enter}` at the
    // trigger and at the close button. Worth keeping, and worth naming why it
    // works: dialog.ts:259-264 handles ONLY Escape. Enter opens the dialog
    // because the slotted trigger is a real <button>, the platform turns Enter
    // into a click, and that composed click reaches the
    // `.al-c-dialog__trigger` wrapper's @click (dialog.ts:378).
    //
    // The consequence, and the reason this is not redundant with the pointer
    // tests: swap the slotted trigger for a non-button element and the whole
    // keyboard path silently disappears, because nothing in this component
    // listens for Enter.
    const el = await fixture<ALDialog>(html`
      <al-dialog heading="Hi" transitionDelay="0"><al-button slot="trigger">Open</al-button></al-dialog>
    `);
    await tick(40);
    const triggerBtn = el.querySelector('al-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement;

    triggerBtn.focus();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    await tick(30);
    expect(el.isActive).toBe(true);

    const closeBtn = el.shadowRoot!.querySelector('.al-c-dialog__close-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement;
    closeBtn.focus();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    await tick(30);
    expect(el.isActive).toBe(false);
  });

  it('ignores Escape while it is already closed', async () => {
    // dialog.ts:261 gates on `isActive === true`. Without it, an Escape meant
    // for something else on the page fires a spurious onDialogClose.
    const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
    let closes = 0;
    el.addEventListener('onDialogClose', () => closes++);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    await el.updateComplete;
    expect(closes).toBe(0);
  });

  it('opens from a NON-focusable slotted trigger by keyboard', async () => {
    // The trigger wrapper is a plain <div> carrying @click. With a focusable
    // slotted control (<al-button slot="trigger">) a keyboard press produces a
    // click that bubbles and everything works. With an inert one there was NO
    // keyboard path at all — measured before the fix: wrapper not tabbable,
    // Enter did nothing, so the dialog could not be opened without a mouse
    // (WCAG 2.1.1). al-tooltip already solved this; the same shape is used here.
    const el = await fixture<ALDialog>(html`
      <al-dialog><span slot="trigger">Open</span><p>Body</p></al-dialog>
    `);
    await el.updateComplete;
    await tick();

    const trigger = el.shadowRoot!.querySelector('.al-c-dialog__trigger') as HTMLElement;
    expect(trigger.getAttribute('tabindex'), 'an inert trigger needs its own tab stop').toBe('0');

    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    await tick();
    expect(el.isActive, 'Enter must open it').toBe(true);
  });

  it('does NOT add a second tab stop when the slotted trigger is already focusable', async () => {
    // The other half, and the reason this is conditional rather than always on:
    // an unconditional tabindex="0" on the wrapper produced TWO tab stops for
    // one control.
    const el = await fixture<ALDialog>(html`
      <al-dialog><al-button slot="trigger">Open</al-button><p>Body</p></al-dialog>
    `);
    await el.updateComplete;
    await tick();

    const trigger = el.shadowRoot!.querySelector('.al-c-dialog__trigger') as HTMLElement;
    expect(trigger.hasAttribute('tabindex'), 'the slotted button is the tab stop').toBe(false);
  });

  it('runs the full open/close contract when isActive is set directly', async () => {
    // Setting `isActive` (how React and other declarative consumers drive it)
    // used to show the panel and skip everything open()/close() do.
    const outside = document.createElement('div');
    document.body.append(outside);
    try {
      const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
      const seen: string[] = [];
      el.addEventListener('onDialogOpen', () => seen.push('open'));
      el.addEventListener('onDialogClose', () => seen.push('close'));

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

  it('keeps a property-set dialogTrigger when opened by isActive: isExpanded and focus return follow it', async () => {
    // A controlled dialog with an external trigger (React `<ALDialog isActive dialogTrigger={ref}>`,
    // or `dlg.dialogTrigger = btn; dlg.isActive = true`). The isActive path used to overwrite the
    // trigger with the (empty) slotted one, so the button never read as expanded and, when nothing
    // had focus at open (a programmatic open; Safari does not focus a clicked button), closing
    // left focus on <body> (WCAG 2.4.3).
    for (const closeBy of ['closeButton', 'escape'] as const) {
      const wrap = await fixture<HTMLDivElement>(html`
        <div>
          <al-button id="ext">Open</al-button>
          <al-dialog heading="Hi" transitionDelay="0"><p>Body</p></al-dialog>
        </div>
      `);
      const el = wrap.querySelector('al-dialog') as ALDialog;
      const ext = wrap.querySelector('#ext') as HTMLElement & { isExpanded?: boolean };
      await tick();
      (document.activeElement as HTMLElement | null)?.blur();

      el.dialogTrigger = ext;
      el.isActive = true;
      await el.updateComplete;
      await tick(30);
      expect(el.dialogTrigger, `${closeBy}: trigger kept while open`).toBe(ext);
      expect(ext.isExpanded, `${closeBy}: trigger isExpanded while open`).toBe(true);

      if (closeBy === 'closeButton') {
        const closeBtn = el.shadowRoot!.querySelector('.al-c-dialog__close-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement;
        await userEvent.click(closeBtn);
      } else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      }
      await el.updateComplete;
      await tick(30);
      expect(el.isActive, `${closeBy}: closed`).toBe(false);
      expect(ext.isExpanded, `${closeBy}: trigger collapsed after close`).toBe(false);
      expect(document.activeElement, `${closeBy}: focus returned to the trigger`).toBe(ext);
    }
  });

  it('releases the page when opened with open() and closed by setting isActive = false', async () => {
    // The exact leak the audit found: open() made the page inert and the
    // declarative close never undid it.
    const outside = document.createElement('div');
    document.body.append(outside);
    try {
      const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
      el.open();
      await el.updateComplete;
      expect(outside.hasAttribute('inert')).toBe(true);
      el.isActive = false;
      await el.updateComplete;
      expect(outside.hasAttribute('inert')).toBe(false);
      expect(document.body.style.overflow).toBe('');
    } finally {
      outside.remove();
    }
  });

  it('fires each event once for open()/close(), not again from the property change', async () => {
    const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
    const seen: string[] = [];
    el.addEventListener('onDialogOpen', () => seen.push('open'));
    el.addEventListener('onDialogClose', () => seen.push('close'));
    el.open();
    await el.updateComplete;
    el.close();
    await el.updateComplete;
    expect(seen).toEqual(['open', 'close']);
  });

  it('does not treat a dialogTrigger ATTRIBUTE as a trigger (it is property-only)', async () => {
    // `dialogTrigger` was attribute-backed, and a string trigger made
    // setAria() assign `.isExpanded` on a string primitive.
    const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0" dialogTrigger="open-btn"></al-dialog>`);
    expect(el.dialogTrigger).toBeUndefined();
    el.open();
    await el.updateComplete;
    expect(el.isActive).toBe(true);
    el.close();
  });

  it('applies width when it changes after the first render, and removes it when cleared', async () => {
    const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" transitionDelay="0"></al-dialog>`);
    expect(el.style.getPropertyValue('--al-dialog-container-width')).toBe('');
    el.width = 600;
    await el.updateComplete;
    expect(el.style.getPropertyValue('--al-dialog-container-width')).toBe('600px');
    el.width = undefined as unknown as number;
    await el.updateComplete;
    expect(el.style.getPropertyValue('--al-dialog-container-width')).toBe('');
  });

  it('omits aria-labelledby when there is no heading or header content to point at', async () => {
    const el = await fixture<ALDialog>(html`<al-dialog transitionDelay="0"><p>Body</p></al-dialog>`);
    expect(container(el).hasAttribute('aria-labelledby'), 'a dangling IDREF names nothing').toBe(false);
    expect(el.shadowRoot!.querySelector('.al-c-dialog__header')!.textContent).not.toContain('false');
  });

  it('names the close button from closeButtonText', async () => {
    const el = await fixture<ALDialog>(html`<al-dialog heading="Hi" closeButtonText="Fermer"></al-dialog>`);
    expect(el.shadowRoot!.querySelector('.al-c-dialog__close-button')!.textContent).toContain('Fermer');
  });

  it('paints its own foreground, so body copy never takes the colour of the region it opens from', async () => {
    // The container paints the surface background (background-neutral-default)
    // but used to set no `color`, so the heading and slotted body text inherited
    // the colour of the dialog's ancestors. Opened from an inverse or dark
    // region, that is light text on the light surface (WCAG 1.4.3). The
    // surface's own content colour is the pairing card and tooltip already use.
    const probe = await fixture<HTMLElement>(html`<span style="color: var(--al-theme-color-content-neutral-default)"></span>`);
    const expected = getComputedStyle(probe).color;

    const host = await fixture<HTMLElement>(html`
      <div style="color: rgb(250, 250, 250)">
        <al-dialog heading="Archive project?" transitionDelay="0"><p>Archived projects stay readable.</p></al-dialog>
      </div>
    `);
    const el = host.querySelector('al-dialog') as ALDialog;
    el.open();
    await el.updateComplete;
    try {
      expect(expected, 'the probe must resolve to a real colour').not.toBe('rgb(250, 250, 250)');
      expect(getComputedStyle(container(el)).color).toBe(expected);
      expect(getComputedStyle(el.querySelector('p')!).color, 'slotted body copy').toBe(expected);
    } finally {
      el.close();
      await el.updateComplete;
    }
  });
});
