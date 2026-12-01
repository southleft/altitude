import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './badge';
import type { ALBadge } from './badge';

const box = (el: ALBadge) => el.shadowRoot!.querySelector('.al-c-badge') as HTMLElement;

describe('al-badge', () => {
  it('renders the neutral treatment for an omitted variant and for variant="neutral"', async () => {
    const omitted = await fixture<ALBadge>(html`<al-badge>Draft</al-badge>`);
    const explicit = await fixture<ALBadge>(html`<al-badge variant="neutral">Draft</al-badge>`);
    expect(box(omitted).className).toContain('al-c-badge--neutral');
    expect(box(explicit).className).toBe(box(omitted).className);
  });

  it('anchors to its parent when position is set after the first render', async () => {
    // handlePosition() ran once, in firstUpdated, so a position set later
    // left the badge positioned against some unrelated ancestor.
    const parent = await fixture<HTMLElement>(html`<div><al-badge>3</al-badge></div>`);
    const badge = parent.querySelector('al-badge') as ALBadge;
    await badge.updateComplete;
    expect(parent.style.position).toBe('');

    badge.position = 'top-right';
    await badge.updateComplete;
    expect(parent.style.position).toBe('relative');
    expect(box(badge).className).toContain('al-c-badge--top-right');
  });

  it('keeps a dot badge text in the DOM for assistive technology without widening the page', async () => {
    const el = await fixture<ALBadge>(html`<al-badge isDot variant="success">Online</al-badge>`);
    await el.updateComplete;
    expect(el.textContent!.trim()).toBe('Online');
    const rect = box(el).getBoundingClientRect();
    expect(rect.width).toBeLessThanOrEqual(12);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  });

  it('does not clip the --al-badge-border-width ring of a POSITIONED dot', async () => {
    // A positioned dot is position: absolute, so it is the containing block of its ::after ring.
    // The `overflow: hidden` that hid the dot's label cut the 12px ring down to the 8px dot.
    const parent = await fixture<HTMLElement>(html`
      <div style="position: relative; width: 24px; height: 24px; margin: 20px">
        <al-badge isDot position="top-right" variant="danger" style="--al-badge-border-width: 2px">3 new</al-badge>
      </div>
    `);
    const el = parent.querySelector('al-badge') as ALBadge;
    await el.updateComplete;
    const dot = box(el);
    const ring = getComputedStyle(dot, '::after');
    expect(getComputedStyle(dot).position).toBe('absolute');
    expect(parseFloat(ring.minWidth)).toBeGreaterThan(dot.getBoundingClientRect().width);
    expect(getComputedStyle(dot).overflow, 'nothing clips the ring that overflows the dot').toBe('visible');

    // The label is still there for assistive technology, and still invisible.
    expect(el.textContent!.trim()).toBe('3 new');
    const label = dot.querySelector('.al-c-badge__dot-label') as HTMLElement;
    expect(label.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  });
});
