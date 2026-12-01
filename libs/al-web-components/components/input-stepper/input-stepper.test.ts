import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import './input-stepper';
import type { ALInputStepper } from './input-stepper';

const field = (el: ALInputStepper) => el.shadowRoot!.querySelector('input.al-c-input-stepper__input') as HTMLInputElement;
const buttons = (el: ALInputStepper) =>
  [...el.shadowRoot!.querySelectorAll('.al-c-input-stepper__button')] as (HTMLElement & { isDisabled: boolean })[];
const decrease = (el: ALInputStepper) => buttons(el)[0];
const increase = (el: ALInputStepper) => buttons(el)[1];

async function settle(el: ALInputStepper) {
  await el.updateComplete;
  await Promise.all(buttons(el).map((b) => (b as any).updateComplete));
}

function changes(el: ALInputStepper) {
  const seen: number[] = [];
  el.addEventListener('onInputStepperChange', (e) => seen.push((e as CustomEvent).detail.value));
  return seen;
}

/** The resolved colour of a token, read off a probe in the same document. */
async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="border: 1px solid var(${token})">x</span>`);
  return getComputedStyle(probe).borderTopColor;
}

/**
 * Move Playwright's pointer onto a fixed corner far from every fixture.
 * `userEvent.unhover` hovers the CENTRE of <body>, which is on top of a small
 * fixture stack, so it cannot be trusted to take :hover off (see toast.test.ts).
 */
async function parkPointer() {
  const parking = document.createElement('div');
  parking.setAttribute('style', 'position:fixed;bottom:0;right:0;width:8px;height:8px;z-index:2147483647');
  document.body.append(parking);
  try {
    await userEvent.hover(parking);
  } finally {
    parking.remove();
  }
}

/** Type into the native field and commit it, the way blur/Enter would. */
async function typeAndCommit(el: ALInputStepper, text: string) {
  const input = field(el);
  input.value = text;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await settle(el);
}

describe('al-input-stepper', () => {
  it('renders and reports `value` (it used to render `count` and ignore `value`)', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="10"></al-input-stepper>`);
    await settle(el);
    expect(field(el).value).toBe('10');
    expect(el.value).toBe(10);

    const seen = changes(el);
    increase(el).click();
    await settle(el);
    expect(el.value).toBe(11);
    expect(field(el).value).toBe('11');
    expect(seen).toEqual([11]);
  });

  it('keeps `count` working as a deprecated alias of `value`', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" count="3"></al-input-stepper>`);
    await settle(el);
    expect(el.value).toBe(3);
    expect(el.count).toBe(3);
    expect(field(el).value).toBe('3');

    el.count = 7;
    await settle(el);
    expect(el.value).toBe(7);
    expect(field(el).value).toBe('7');

    el.value = 2;
    await settle(el);
    expect(el.count).toBe(2);
  });

  it('defaults to 0, as count did', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty"></al-input-stepper>`);
    await settle(el);
    expect(el.value).toBe(0);
    expect(field(el).value).toBe('0');
  });

  it('clamps presses to max and stops emitting once a bound absorbs the press', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="4" max="5" step="3"></al-input-stepper>`);
    await settle(el);
    const seen = changes(el);

    increase(el).click();
    await settle(el);
    expect(el.value).toBe(5);
    expect(seen).toEqual([5]);
    expect(increase(el).isDisabled).toBe(true);

    // A disabled al-button swallows the click; calling the handler path via a
    // synthetic click on the host must still not move or emit.
    increase(el).dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle(el);
    expect(el.value).toBe(5);
    expect(seen).toEqual([5]);
  });

  it('disables the decrease button at min and never goes below it', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="1" min="1"></al-input-stepper>`);
    await settle(el);
    expect(decrease(el).isDisabled).toBe(true);
    expect(increase(el).isDisabled).toBeFalsy();

    const seen = changes(el);
    decrease(el).dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle(el);
    expect(el.value).toBe(1);
    expect(seen).toEqual([]);
  });

  it('clamps a typed entry and re-syncs the field when the clamp lands on the current value', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="5" min="0" max="5"></al-input-stepper>`);
    await settle(el);
    const seen = changes(el);

    await typeAndCommit(el, '99');
    expect(el.value).toBe(5);
    expect(field(el).value).toBe('5');
    expect(seen).toEqual([]);

    await typeAndCommit(el, '-4');
    expect(el.value).toBe(0);
    expect(field(el).value).toBe('0');
    expect(seen).toEqual([0]);
  });

  it('forwards step to the native input and steps by it', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Shares" value="100" step="25"></al-input-stepper>`);
    await settle(el);
    expect(field(el).getAttribute('step')).toBe('25');
    increase(el).click();
    await settle(el);
    expect(el.value).toBe(125);
  });

  it('rounds fractional steps to the step precision', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Weight" value="0.2" step="0.1"></al-input-stepper>`);
    await settle(el);
    increase(el).click();
    await settle(el);
    expect(el.value).toBe(0.3);
  });

  it('does not change while read-only, and disables both buttons', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="2" isReadonly></al-input-stepper>`);
    await settle(el);
    expect(decrease(el).isDisabled).toBe(true);
    expect(increase(el).isDisabled).toBe(true);
    expect(field(el).readOnly).toBe(true);
  });

  it('references the field note and, while in error, the error note', async () => {
    const el = await fixture<ALInputStepper>(
      html`<al-input-stepper label="Qty" fieldNote="Up to 10." errorNote="Only 4 left." isError></al-input-stepper>`
    );
    await settle(el);
    const ids = field(el).getAttribute('aria-describedby')!.split(' ');
    expect(ids).toHaveLength(2);
    for (const id of ids) {
      expect(el.shadowRoot!.querySelector(`[id="${id}"]`), `${id} must resolve`).not.toBeNull();
    }
    expect(el.shadowRoot!.querySelector(`[id="${ids[1]}"]`)!.textContent!.trim()).toBe('Only 4 left.');
    expect(field(el).getAttribute('aria-invalid')).toBe('true');

    el.isError = false;
    await settle(el);
    expect(field(el).getAttribute('aria-describedby')!.split(' ')).toHaveLength(1);
    expect(field(el).hasAttribute('aria-invalid')).toBe(false);
  });

  it('references a field note assigned after connecting', async () => {
    const el = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty"></al-input-stepper>`);
    el.fieldNote = 'Up to 10.';
    await settle(el);
    const id = field(el).getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    expect(el.shadowRoot!.querySelector(`[id="${id}"]`)!.textContent!.trim()).toBe('Up to 10.');
  });

  it('carries its value into the owning form, and leaves it out while disabled', async () => {
    const form = await fixture<HTMLFormElement>(html`
      <form><al-input-stepper name="qty" label="Qty" value="3"></al-input-stepper></form>
    `);
    const el = form.querySelector('al-input-stepper') as ALInputStepper;
    await settle(el);
    expect(new FormData(form).get('qty')).toBe('3');

    increase(el).click();
    await settle(el);
    expect(new FormData(form).get('qty')).toBe('4');

    el.isDisabled = true;
    await settle(el);
    expect(new FormData(form).has('qty')).toBe(false);
  });

  it('submits under a name set as a property (the React path)', async () => {
    const form = await fixture<HTMLFormElement>(html`<form><al-input-stepper label="Qty" value="2"></al-input-stepper></form>`);
    const el = form.querySelector('al-input-stepper') as ALInputStepper;
    el.name = 'qty';
    await settle(el);
    expect(el.getAttribute('name')).toBe('qty');
    expect(new FormData(form).get('qty')).toBe('2');
  });

  // ---- triage 2026-11-29 (forms lane) -------------------------------------

  it('takes the border-neutral-bold hover edge, except while focused, in error or disabled', async () => {
    // Decision 2026-11-29 #8. Every other text-entry control gets hover =
    // border-neutral-bold from the al-input mixin; the stepper had no :hover at
    // all once v2 moved the control boundary from the input onto __body.
    const body = (el: ALInputStepper) => el.shadowRoot!.querySelector('.al-c-input-stepper__body') as HTMLElement;
    const edge = (el: ALInputStepper) => getComputedStyle(body(el)).borderTopColor;
    const edgeWhileHovered = async (el: ALInputStepper) => {
      await userEvent.hover(field(el));
      const hovered = edge(el);
      await parkPointer();
      return hovered;
    };

    await parkPointer();
    const plain = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="2"></al-input-stepper>`);
    await settle(plain);
    expect(edge(plain), 'at rest').toBe(await tokenColor('--al-theme-color-border-neutral-strong'));
    expect(await edgeWhileHovered(plain), 'hovered').toBe(await tokenColor('--al-theme-color-border-neutral-bold'));

    const error = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="2" isError></al-input-stepper>`);
    await settle(error);
    expect(await edgeWhileHovered(error), 'hovered in error').toBe(await tokenColor('--al-theme-color-border-danger-default'));

    const disabled = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="2" isDisabled></al-input-stepper>`);
    await settle(disabled);
    expect(await edgeWhileHovered(disabled), 'hovered while disabled').toBe(
      await tokenColor('--al-theme-color-border-neutral-strong')
    );

    const focused = await fixture<ALInputStepper>(html`<al-input-stepper label="Qty" value="2"></al-input-stepper>`);
    await settle(focused);
    field(focused).focus();
    expect(await edgeWhileHovered(focused), 'hovered while focused').toBe(
      await tokenColor('--al-theme-color-border-primary-default')
    );
  });
});
