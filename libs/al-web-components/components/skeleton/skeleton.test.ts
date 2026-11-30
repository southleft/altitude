import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './skeleton';
import type { ALSkeleton } from './skeleton';

const box = (el: ALSkeleton) => (el.shadowRoot!.querySelector('.al-c-skeleton') as HTMLElement).getBoundingClientRect();

describe('al-skeleton', () => {
  it('writes width and height as px custom properties', async () => {
    const el = await fixture<ALSkeleton>(html`<al-skeleton width="200" height="40"></al-skeleton>`);
    await el.updateComplete;
    expect(el.style.getPropertyValue('--al-skeleton-width')).toBe('200px');
    expect(el.style.getPropertyValue('--al-skeleton-height')).toBe('40px');
  });

  it('follows width changes after the first render', async () => {
    // setWidthHeight() only ran from firstUpdated(), so a placeholder resized
    // later (a responsive layout, a framework re-render) kept its first size.
    const el = await fixture<ALSkeleton>(html`<al-skeleton width="200"></al-skeleton>`);
    await el.updateComplete;
    el.width = 120;
    await el.updateComplete;
    expect(el.style.getPropertyValue('--al-skeleton-width')).toBe('120px');

    el.width = undefined as any;
    await el.updateComplete;
    expect(el.style.getPropertyValue('--al-skeleton-width'), 'clearing width falls back to 100%').toBe('');
  });

  it('fills its container when no width is given', async () => {
    const wrapper = await fixture<HTMLDivElement>(html`<div style="width: 300px"><al-skeleton></al-skeleton></div>`);
    const el = wrapper.querySelector('al-skeleton') as ALSkeleton;
    await el.updateComplete;
    expect(Math.round(box(el).width)).toBe(300);
  });

  it('renders the circle and square shapes as modifiers', async () => {
    const circle = await fixture<ALSkeleton>(html`<al-skeleton variant="circle" width="40"></al-skeleton>`);
    await circle.updateComplete;
    expect(circle.shadowRoot!.querySelector('.al-c-skeleton')!.className).toContain('al-c-skeleton--circle');

    const square = await fixture<ALSkeleton>(html`<al-skeleton variant="square" width="40"></al-skeleton>`);
    await square.updateComplete;
    expect(square.shadowRoot!.querySelector('.al-c-skeleton')!.className).toContain('al-c-skeleton--square');
  });
});
