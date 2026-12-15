import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './kicker';
import type { ALKicker } from './kicker';

const label = (el: ALKicker) => el.shadowRoot!.querySelector('.al-c-kicker') as HTMLElement;
const marks = (el: ALKicker) => [...el.shadowRoot!.querySelectorAll('.al-c-kicker__mark')] as HTMLElement[];

describe('al-kicker', () => {
  it('renders the sm size, neutral and semibold by default', async () => {
    const el = await fixture<ALKicker>(html`<al-kicker>Getting started</al-kicker>`);
    expect(label(el).className.trim()).toBe('al-c-kicker');
    expect(getComputedStyle(label(el)).textTransform).toBe('uppercase');
  });

  it('maps size, emphasis and isBold to their modifiers', async () => {
    const el = await fixture<ALKicker>(html`<al-kicker size="xs" emphasis="primary" isBold>Label</al-kicker>`);
    const cls = label(el).classList;
    expect(cls.contains('al-c-kicker--xs')).toBe(true);
    expect(cls.contains('al-c-kicker--primary')).toBe(true);
    expect(cls.contains('al-is-bold')).toBe(true);
  });

  it('renders isBold heavier than the default weight', async () => {
    const plain = await fixture<ALKicker>(html`<al-kicker>Label</al-kicker>`);
    const bold = await fixture<ALKicker>(html`<al-kicker isBold>Label</al-kicker>`);
    expect(Number(getComputedStyle(label(bold)).fontWeight)).toBeGreaterThan(Number(getComputedStyle(label(plain)).fontWeight));
  });

  it('draws brackets and slashes as marks hidden from assistive technology', async () => {
    const brackets = await fixture<ALKicker>(html`<al-kicker decoration="brackets">label</al-kicker>`);
    expect(marks(brackets).map((m) => m.textContent)).toEqual(['<', '>']);
    expect(marks(brackets).every((m) => m.getAttribute('aria-hidden') === 'true')).toBe(true);

    const slashes = await fixture<ALKicker>(html`<al-kicker decoration="slashes">label</al-kicker>`);
    expect(marks(slashes).map((m) => m.textContent)).toEqual(['///']);

    const none = await fixture<ALKicker>(html`<al-kicker>label</al-kicker>`);
    expect(marks(none)).toHaveLength(0);
  });
});
