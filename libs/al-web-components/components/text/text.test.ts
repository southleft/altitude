import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './text';
import type { ALText } from './text';

const inner = (el: ALText) => el.shadowRoot!.querySelector('.al-c-text') as HTMLElement;

describe('al-text', () => {
  it('renders a paragraph at md, regular, neutral by default', async () => {
    const el = await fixture<ALText>(html`<al-text>Copy</al-text>`);
    expect(inner(el).localName).toBe('p');
    expect(inner(el).className.trim()).toBe('al-c-text');
    expect(getComputedStyle(inner(el)).marginTop).toBe('0px');
  });

  it('renders span and div, and falls back to p for any other tagName', async () => {
    const span = await fixture<ALText>(html`<al-text tagName="span">a</al-text>`);
    expect(inner(span).localName).toBe('span');
    expect(getComputedStyle(span).display).toBe('inline');
    const div = await fixture<ALText>(html`<al-text tagName="div">a</al-text>`);
    expect(inner(div).localName).toBe('div');
    const other = await fixture<ALText>(html`<al-text tagName="h2">a</al-text>`);
    expect(inner(other).localName).toBe('p');
  });

  it('maps size, weight and emphasis to modifiers, ignoring unknown values', async () => {
    const el = await fixture<ALText>(html`<al-text size="sm" weight="semibold" emphasis="secondary">a</al-text>`);
    const cls = inner(el).classList;
    expect(cls.contains('al-c-text--sm')).toBe(true);
    expect(cls.contains('al-c-text--semibold')).toBe(true);
    expect(cls.contains('al-c-text--secondary')).toBe(true);

    const primary = await fixture<ALText>(html`<al-text emphasis="primary">a</al-text>`);
    expect(inner(primary).classList.contains('al-c-text--primary')).toBe(true);

    const unknown = await fixture<ALText>(html`<al-text size="xxl" weight="black">a</al-text>`);
    expect(inner(unknown).className.trim()).toBe('al-c-text');
  });

  it('renders each size larger than the one below it', async () => {
    const sizes = ['xs', 'sm', 'md', 'lg'];
    const px: number[] = [];
    for (const size of sizes) {
      const el = await fixture<ALText>(html`<al-text size=${size}>a</al-text>`);
      px.push(parseFloat(getComputedStyle(inner(el)).fontSize));
    }
    expect([...px].sort((a, b) => a - b)).toEqual(px);
    expect(new Set(px).size).toBe(sizes.length);
  });
});
