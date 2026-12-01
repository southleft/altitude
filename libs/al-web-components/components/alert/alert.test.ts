import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import './alert';
import type { ALAlert } from './alert';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

/**
 * Wait for a condition instead of sampling once after a fixed delay.
 *
 * `auto-closes after autoCloseDelay seconds` was FLAKY: it slept 200ms for a
 * 100ms timer and asserted immediately after. That is a 2x margin in a plain
 * run and not enough under coverage instrumentation, which slows the whole
 * page — measured on 2026-09-03 as fail / pass / fail across three identical
 * runs of `vitest --coverage`. `test:unit:coverage` is a required check, so it
 * could red a PR at random and teach everyone to re-run reds rather than read
 * them.
 *
 * Polling keeps exactly what the test is for — the alert DOES close on its own
 * — while removing the dependency on wall-clock speed. The timeout is generous
 * because a slow machine is not a defect; a never-closing alert is, and that
 * still fails, with the state it was stuck in.
 */
async function waitUntil(
  predicate: () => boolean,
  description: string,
  { timeout = 3000, interval = 20 } = {},
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (predicate()) return;
    await tick(interval);
  }
  throw new Error(`timed out after ${timeout}ms waiting for: ${description}`);
}
const box = (el: ALAlert) => el.shadowRoot!.querySelector('.al-c-alert') as HTMLElement;

describe('al-alert', () => {
  it('opens and closes through the al-is-active class, not just the property', async () => {
    // Ported from alert.stories.ts WithOpenButton. The class is what the CSS
    // reads; a component that flipped `isActive` but never re-rendered would
    // pass a property-only assertion and still be invisible.
    // Starts hidden through the PROPERTY: an unset isActive now shows the alert.
    const el = await fixture<ALAlert>(html`<al-alert isDismissible .isActive=${false}>Saved</al-alert>`);
    await el.updateComplete;
    expect(box(el).className).not.toContain('al-is-active');

    el.open();
    await el.updateComplete;
    expect(el.isActive).toBe(true);
    expect(box(el).className).toContain('al-is-active');

    el.close();
    await el.updateComplete;
    expect(el.isActive).toBe(false);
    expect(box(el).className).not.toContain('al-is-active');
  });

  it('closes when the rendered close button is clicked', async () => {
    // The close control is an <al-button>, so the @click lives on the HOST.
    // Reaching for a bare `button` in al-alert's own shadow root finds nothing.
    const el = await fixture<ALAlert>(html`<al-alert isDismissible isActive>Saved</al-alert>`);
    await el.updateComplete;
    const closeBtn = el.shadowRoot!.querySelector('.al-c-alert__close') as HTMLElement;
    expect(closeBtn, 'isDismissible must render a close control').not.toBeNull();

    await userEvent.click(closeBtn);
    await el.updateComplete;
    expect(el.isActive).toBe(false);
    expect(box(el).className).not.toContain('al-is-active');
  });

  it('renders no close control unless isDismissible is set', async () => {
    const el = await fixture<ALAlert>(html`<al-alert isActive>Saved</al-alert>`);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.al-c-alert__close')).toBeNull();
  });

  it('emits open and close with the resulting active state', async () => {
    // Note the UNPREFIXED event names — every other component in the library
    // uses `onXChange`; alert.ts:19-20 documents the exception. Renaming these
    // is a breaking change, so the names are pinned here.
    const el = await fixture<ALAlert>(html`<al-alert>Saved</al-alert>`);
    const seen: Array<[string, boolean]> = [];
    el.addEventListener('open', (e) => seen.push(['open', (e as CustomEvent).detail.active]));
    el.addEventListener('close', (e) => seen.push(['close', (e as CustomEvent).detail.active]));

    el.open();
    el.close();
    await el.updateComplete;
    expect(seen).toEqual([
      ['open', true],
      ['close', false],
    ]);
  });

  it('auto-closes after autoCloseDelay seconds', async () => {
    // Ported from alert.stories.ts WithAutoClose. The delay is expressed in
    // SECONDS (alert.ts:130 multiplies by 1000), which is why this passes 0.1
    // rather than 100.
    /*
     * MOVE THE POINTER OFF FIRST. This is not ceremony — it is the whole reason
     * this test was flaky.
     *
     * `al-alert` pauses its auto-close timer while the pointer is over it
     * (deliberate: an alert should not vanish out from under someone reading
     * it). The virtual pointer is shared across tests in a file and stays where
     * the last `userEvent.click` left it. When a fixture happens to render this
     * alert under that resting position, `handleMouseOver` fires and the timer
     * pauses for the whole run.
     *
     * Measured: in isolation this test passes in 133ms with AND without
     * coverage; run after its neighbours it timed out at 3s. Coverage was never
     * the variable — it only changed the layout timing enough to alter how
     * often the pointer landed on the box.
     *
     * Worth knowing beyond the test: an alert that appears underneath a
     * stationary cursor will not auto-close until the pointer moves.
     */
    await userEvent.hover(document.body);

    const el = await fixture<ALAlert>(html`<al-alert isActive autoClose .autoCloseDelay=${0.1}>Saved</al-alert>`);
    await el.updateComplete;
    expect(el.isActive).toBe(true);

    await waitUntil(() => !el.isActive, 'the alert to auto-close');
    await el.updateComplete;
    expect(el.isActive).toBe(false);
    expect(box(el).className).not.toContain('al-is-active');
  });

  it('stays open indefinitely when autoClose is not set', async () => {
    const el = await fixture<ALAlert>(html`<al-alert isActive .autoCloseDelay=${0.05}>Saved</al-alert>`);
    await tick(200);
    expect(el.isActive).toBe(true);
  });

  it('pauses the auto-close timer while the pointer is over it, and resumes on leave', async () => {
    // `handleMouseOver` / `handleMouseLeave` existed since the component was
    // written and `render()` never bound them, so an auto-closing alert
    // vanished out from under whoever was reading it. Fixed 2026-08-24 by
    // binding the pair the same way toast.ts:217-218 does.
    //
    // The Storybook play function this replaces hovered, unhovered, and then
    // asserted only that the alert eventually closed — true whether the pause
    // worked or not, which is why it never caught this. Both halves are
    // asserted here instead: still open well past the delay while hovered,
    // and actually closing once the pointer leaves.
    const el = await fixture<ALAlert>(html`<al-alert isActive autoClose .autoCloseDelay=${0.1}>Saved</al-alert>`);
    await el.updateComplete;

    box(el).dispatchEvent(new MouseEvent('mouseover', { bubbles: true, composed: true }));
    await tick(200);
    expect(el.isActive, 'hover must hold the alert open past its delay').toBe(true);

    box(el).dispatchEvent(new MouseEvent('mouseleave', { bubbles: true, composed: true }));
    await tick(200);
    expect(el.isActive, 'leaving must let the timer finish the close').toBe(false);
  });

  it('announces itself as an alert to assistive technology', async () => {
    const el = await fixture<ALAlert>(html`<al-alert>Saved</al-alert>`);
    await el.updateComplete;
    expect(box(el).getAttribute('role')).toBe('alert');
  });

  it('shows an alert whose isActive was never set', async () => {
    // GAP alert-hidden-default: `<al-alert variant="success">Saved</al-alert>`
    // rendered nothing (display:none until isActive). Unset now means shown.
    const el = await fixture<ALAlert>(html`<al-alert variant="success">Saved</al-alert>`);
    await el.updateComplete;
    expect(el.isActive).toBeUndefined();
    expect(box(el).className).toContain('al-is-active');
    expect(getComputedStyle(box(el)).display).not.toBe('none');
  });

  it('hides for isActive="false" and for the property set to false', async () => {
    // The plain Boolean converter read any attribute value, "false" included, as true.
    const attr = await fixture<ALAlert>(html`<al-alert isActive="false">Saved</al-alert>`);
    await attr.updateComplete;
    expect(attr.isActive).toBe(false);
    expect(getComputedStyle(box(attr)).display).toBe('none');

    const prop = await fixture<ALAlert>(html`<al-alert .isActive=${false}>Saved</al-alert>`);
    await prop.updateComplete;
    expect(getComputedStyle(box(prop)).display).toBe('none');
  });

  it('hides again when a previously set isActive attribute is removed', async () => {
    // A Lit `?isActive=${open}` binding removes the attribute when open flips to false.
    const el = await fixture<ALAlert>(html`<al-alert isActive>Saved</al-alert>`);
    el.removeAttribute('isActive');
    await el.updateComplete;
    expect(el.isActive).toBe(false);
    expect(box(el).className).not.toContain('al-is-active');
  });

  it('starts the auto-close countdown when open() shows an initially hidden alert', async () => {
    // The timer used to start only in firstUpdated: a hidden auto-close alert
    // fired `close` while still hidden, and once opened it never closed.
    await userEvent.hover(document.body);
    const el = await fixture<ALAlert>(html`<al-alert autoClose .autoCloseDelay=${0.05} .isActive=${false}>Saved</al-alert>`);
    const closes: boolean[] = [];
    el.addEventListener('close', (e) => closes.push((e as CustomEvent).detail.active));
    await tick(150);
    expect(closes, 'a hidden alert must not auto-close').toEqual([]);

    el.open();
    await waitUntil(() => el.isActive === false, 'the opened alert to auto-close');
    expect(closes).toEqual([false]);
  });

  it('renders heading, and still renders the deprecated title when heading is unset', async () => {
    const el = await fixture<ALAlert>(html`<al-alert heading="Low stock">3 items</al-alert>`);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.al-c-alert__title')!.textContent).toBe('Low stock');
    expect(box(el).className).toContain('al-has-title');

    const legacy = await fixture<ALAlert>(html`<al-alert .title=${'Heads up.'}>x</al-alert>`);
    await legacy.updateComplete;
    expect(legacy.shadowRoot!.querySelector('.al-c-alert__title')!.textContent).toBe('Heads up.');
  });

  it('renders variant="info" exactly like an omitted variant', async () => {
    const info = await fixture<ALAlert>(html`<al-alert variant="info">x</al-alert>`);
    const plain = await fixture<ALAlert>(html`<al-alert>x</al-alert>`);
    await info.updateComplete;
    await plain.updateComplete;
    expect(box(info).className).toBe(box(plain).className);
  });

  it('names the close button from closeLabel', async () => {
    const el = await fixture<ALAlert>(html`<al-alert isDismissible closeLabel="Fermer">x</al-alert>`);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.al-c-alert__close')!.getAttribute('label')).toBe('Fermer');
  });

  it('maps each variant to its own modifier class and nothing else', async () => {
    for (const variant of ['success', 'warning', 'danger'] as const) {
      const el = await fixture<ALAlert>(html`<al-alert variant=${variant}>x</al-alert>`);
      await el.updateComplete;
      const className = box(el).className;
      expect(className, variant).toContain(`al-c-alert--${variant}`);
      for (const other of ['success', 'warning', 'danger'].filter((v) => v !== variant)) {
        expect(className, `${variant} must not carry --${other}`).not.toContain(`al-c-alert--${other}`);
      }
    }
  });
});

describe('al-alert message and actions at different widths', () => {
  const alertAt = async (width: number) => {
    const wrap = await fixture<HTMLElement>(html`
      <div style="inline-size:${width}px">
        <al-alert variant="warning" heading="8 products will run out before their next delivery" isDismissible>
          USB-C docks and Bluetooth speakers are short in Austin and Newark, and 6 more products are close behind.
          <button slot="action">Review low stock</button>
        </al-alert>
      </div>
    `);
    const el = wrap.querySelector('al-alert') as ALAlert;
    await el.updateComplete;
    const content = el.shadowRoot!.querySelector('.al-c-alert__content')!.getBoundingClientRect();
    const actions = el.shadowRoot!.querySelector('.al-c-alert__actions')!.getBoundingClientRect();
    const action = (wrap.querySelector('button[slot="action"]') as HTMLElement).getBoundingClientRect();
    return { content, actions, action };
  };

  it('keeps the actions beside the message when there is room, never squeezing the button label', async () => {
    // Both used to shrink together: at 768px the action read "Review / low / stock".
    const { content, actions, action } = await alertAt(560);
    expect(actions.top, 'the actions share the message row').toBeLessThan(content.bottom);
    expect(action.height, 'the action label stays on one line').toBeLessThan(32);
  });

  it('drops the actions below the message on a narrow alert', async () => {
    const { content, actions, action } = await alertAt(300);
    expect(actions.top, 'the actions wrap onto their own line').toBeGreaterThanOrEqual(content.bottom - 1);
    expect(action.height, 'the action label stays on one line').toBeLessThan(32);
  });
});
