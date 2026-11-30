import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './stepper';
import '../stepper-item/stepper-item';
import type { ALStepper } from './stepper';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const frames = (n = 3) =>
  new Promise<void>((resolve) => {
    let left = n;
    const step = () => (left-- > 0 ? requestAnimationFrame(step) : resolve());
    step();
  });

const items = (el: ALStepper) => [...el.querySelectorAll('al-stepper-item')] as any[];

describe('al-stepper', () => {
  it('numbers its steps in order and flags only the last one', async () => {
    const el = await fixture<ALStepper>(html`
      <al-stepper>
        <al-stepper-item>Cart</al-stepper-item>
        <al-stepper-item>Shipping</al-stepper-item>
        <al-stepper-item>Payment</al-stepper-item>
      </al-stepper>
    `);
    await el.updateComplete;
    await tick();
    expect(items(el).map((i) => i.stepNumber)).toEqual([1, 2, 3]);
    expect(items(el).map((i) => !!i.isLast)).toEqual([false, false, true]);
  });

  it('renumbers when a step is added after the first render', async () => {
    // setStepNumber() only ran from updated(), i.e. when the STEPPER's own
    // properties changed, so a step rendered later stayed at the default 1.
    const el = await fixture<ALStepper>(html`
      <al-stepper>
        <al-stepper-item>Cart</al-stepper-item>
        <al-stepper-item>Shipping</al-stepper-item>
      </al-stepper>
    `);
    await el.updateComplete;
    await tick();
    const review = document.createElement('al-stepper-item');
    review.textContent = 'Review';
    el.appendChild(review);
    await tick(40);
    expect(items(el).map((i) => i.stepNumber)).toEqual([1, 2, 3]);
    expect(items(el).map((i) => !!i.isLast)).toEqual([false, false, true]);
  });

  it('applies vertical to every step, and takes it back off again', async () => {
    // setVerticalItems() only ever pushed 'vertical', so a stepper switched
    // back to the row layout left its items vertical.
    const el = await fixture<ALStepper>(html`
      <al-stepper variant="vertical">
        <al-stepper-item>Cart</al-stepper-item>
        <al-stepper-item>Shipping</al-stepper-item>
      </al-stepper>
    `);
    await el.updateComplete;
    await tick();
    expect(items(el).map((i) => i.variant)).toEqual(['vertical', 'vertical']);

    el.variant = undefined as any;
    await el.updateComplete;
    await tick();
    expect(items(el).map((i) => i.variant)).toEqual([undefined, undefined]);
  });

  it('renders a list of steps and marks the current one', async () => {
    const el = await fixture<ALStepper>(html`
      <al-stepper>
        <al-stepper-item isComplete>Cart</al-stepper-item>
        <al-stepper-item isActive>Shipping</al-stepper-item>
      </al-stepper>
    `);
    await el.updateComplete;
    await tick();
    await frames();
    expect(el.shadowRoot!.querySelector('ul[role="list"]')).not.toBeNull();
    const lis = items(el).map((i) => i.shadowRoot.querySelector('li'));
    expect(lis.map((li) => li.getAttribute('role'))).toEqual(['listitem', 'listitem']);
    expect(lis.map((li) => li.getAttribute('aria-current'))).toEqual([null, 'step']);
  });
});
