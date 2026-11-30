import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './delta';
import type { ALDelta } from './delta';

const root = (el: ALDelta) => el.shadowRoot!.querySelector('.al-c-delta') as HTMLElement | null;
const icon = (el: ALDelta) => el.shadowRoot!.querySelector('.al-c-delta__icon') as HTMLElement | null;
const word = (el: ALDelta) => el.shadowRoot!.querySelector('.al-c-delta__trend') as HTMLElement | null;
const valueOf = (el: ALDelta) => el.shadowRoot!.querySelector('.al-c-delta__value') as HTMLElement;
/** What a screen reader gets, in reading order: hidden word, then the value. */
const spoken = (el: ALDelta) => (root(el)?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** The resolved colour of a token, read off a probe in the same document. */
async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="color: var(${token})">x</span>`);
  return getComputedStyle(probe).color;
}

async function axeViolations(el: Element) {
  const results = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
  });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

describe('al-delta', () => {
  it('renders nothing until a value is set', async () => {
    // A caret with no number beside it reads as a stray glyph.
    const el = await fixture<ALDelta>(html`<al-delta trend="up"></al-delta>`);
    expect(root(el)).toBeNull();

    el.value = '+0.42%';
    await el.updateComplete;
    expect(root(el)).not.toBeNull();
  });

  it('draws an up caret, announces "Up" before the value and uses success ink', async () => {
    const el = await fixture<ALDelta>(html`<al-delta value="+0.42%" trend="up"></al-delta>`);
    expect(icon(el)!.getAttribute('name')).toBe('caret-up');
    expect(spoken(el)).toBe('Up +0.42%');
    expect(root(el)!.classList.contains('al-c-delta--positive')).toBe(true);
    expect(getComputedStyle(root(el)!).color).toBe(await tokenColor('--al-theme-color-content-success-default'));
  });

  it('draws a down caret, announces "Down" and uses danger ink', async () => {
    const el = await fixture<ALDelta>(html`<al-delta value="−0.18%" trend="down"></al-delta>`);
    expect(icon(el)!.getAttribute('name')).toBe('caret-down');
    expect(spoken(el)).toBe('Down −0.18%');
    expect(getComputedStyle(root(el)!).color).toBe(await tokenColor('--al-theme-color-content-danger-default'));
  });

  it('defaults to trend="none": no caret, no direction word, neutral ink', async () => {
    const el = await fixture<ALDelta>(html`<al-delta value="0.00%"></al-delta>`);
    expect(el.trend).toBe('none');
    expect(icon(el)).toBeNull();
    expect(word(el)).toBeNull();
    expect(spoken(el)).toBe('0.00%');
    expect(getComputedStyle(root(el)!).color).toBe(await tokenColor('--al-theme-color-content-neutral-weak'));
  });

  it('treats an unknown trend as none rather than guessing a direction', async () => {
    const el = await fixture<ALDelta>(html`<al-delta value="+1%" trend="sideways"></al-delta>`);
    expect(icon(el)).toBeNull();
    expect(root(el)!.classList.contains('al-c-delta--neutral')).toBe(true);
  });

  it('isPolarityInverted swaps ONLY the colour: the caret and the announced word follow trend', async () => {
    const up = await fixture<ALDelta>(html`<al-delta value="+38 ms" trend="up" isPolarityInverted></al-delta>`);
    expect(icon(up)!.getAttribute('name')).toBe('caret-up');
    expect(spoken(up)).toBe('Up +38 ms');
    expect(getComputedStyle(root(up)!).color).toBe(await tokenColor('--al-theme-color-content-danger-default'));

    const down = await fixture<ALDelta>(html`<al-delta value="−12 ms" trend="down" isPolarityInverted></al-delta>`);
    expect(icon(down)!.getAttribute('name')).toBe('caret-down');
    expect(spoken(down)).toBe('Down −12 ms');
    expect(getComputedStyle(root(down)!).color).toBe(await tokenColor('--al-theme-color-content-success-default'));
  });

  it('trendLabel replaces the announced word, including for trend="none"', async () => {
    const el = await fixture<ALDelta>(html`<al-delta value="+2,4 %" trend="up" trendLabel="Hausse"></al-delta>`);
    expect(spoken(el)).toBe('Hausse +2,4 %');

    const flat = await fixture<ALDelta>(html`<al-delta value="0" trendLabel="Unchanged"></al-delta>`);
    expect(spoken(flat)).toBe('Unchanged 0');
  });

  it('keeps the caret out of the accessibility tree and the direction word visually hidden', async () => {
    const el = await fixture<ALDelta>(html`<al-delta value="+1%" trend="up"></al-delta>`);
    expect(icon(el)!.getAttribute('aria-hidden')).toBe('true');
    const hidden = getComputedStyle(word(el)!);
    expect(hidden.position).toBe('absolute');
    expect(hidden.width).toBe('1px');
  });

  it('sets tabular figures on the digits', async () => {
    const el = await fixture<ALDelta>(html`<al-delta value="+1,111.11" trend="up"></al-delta>`);
    expect(getComputedStyle(valueOf(el)).fontVariantNumeric).toBe('tabular-nums');
  });

  it('maps size to the body type scale and steps the caret box with it', async () => {
    const cases = [
      ['sm', '12px', 'sm'],
      ['md', '14px', null],
      ['lg', '16px', 'md']
    ] as const;
    for (const [size, fontSize, iconSize] of cases) {
      const el = await fixture<ALDelta>(html`<al-delta value="+1%" trend="up" size=${size}></al-delta>`);
      expect(getComputedStyle(root(el)!).fontSize, size).toBe(fontSize);
      expect(icon(el)!.getAttribute('size'), size).toBe(iconSize);
    }
    const unset = await fixture<ALDelta>(html`<al-delta value="+1%"></al-delta>`);
    expect(unset.size).toBe('md');
    expect(getComputedStyle(root(unset)!).fontSize).toBe('14px');
  });

  it('passes axe (WCAG 2.1 A/AA, contrast included) for every trend and polarity', async () => {
    const el = await fixture<HTMLElement>(html`
      <div>
        <al-delta value="+0.42%" trend="up"></al-delta>
        <al-delta value="−0.18%" trend="down"></al-delta>
        <al-delta value="0.00%"></al-delta>
        <al-delta value="+38 ms" trend="up" isPolarityInverted></al-delta>
        <al-delta value="+1%" trend="up" size="sm"></al-delta>
      </div>
    `);
    await Promise.all([...el.querySelectorAll('al-delta')].map((d) => (d as ALDelta).updateComplete));
    expect(await axeViolations(el)).toEqual([]);
  });
});
