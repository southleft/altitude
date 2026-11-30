import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './stepper-item';
import type { ALStepperItem } from './stepper-item';

const counter = (el: ALStepperItem) => el.shadowRoot!.querySelector('.al-c-stepper-item__counter') as HTMLElement;

describe('al-stepper-item', () => {
  it('rounds its counter from the indicator radius role, so the shape axis can restyle it', async () => {
    // The counter used a literal `border-radius: 50%`, so (a) the shape axis's
    // indicator role (the token al-avatar and its badge already read) could not
    // restyle it, and (b) the measured contract carried no radius fact at all, so
    // the generated Figma counter came out square. Same token as al-avatar, with
    // the round radius as the fallback when no shape axis is set.
    const el = await fixture<ALStepperItem>(html`<al-stepper-item style="--al-theme-border-radius-role-indicator: 3px">Cart</al-stepper-item>`);
    await el.updateComplete;
    expect(getComputedStyle(counter(el)).borderTopLeftRadius).toBe('3px');
  });

  it('stays fully round when no shape axis sets the indicator role', async () => {
    const el = await fixture<ALStepperItem>(html`<al-stepper-item>Cart</al-stepper-item>`);
    await el.updateComplete;
    const box = counter(el).getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(counter(el)).borderTopLeftRadius);
    // Round: the corner radius is at least half the box (a pill/round token is
    // typically a very large length; 50% resolves to half the side).
    expect(radius).toBeGreaterThanOrEqual(box.height / 2 - 0.5);
  });
});
