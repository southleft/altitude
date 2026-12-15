import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './kbd';
import type { ALKbd } from './kbd';

const cap = (el: ALKbd) => el.shadowRoot!.querySelector('.al-c-kbd') as HTMLElement;

describe('al-kbd', () => {
  it('renders a kbd key cap inline', async () => {
    const el = await fixture<ALKbd>(html`<al-kbd>Enter</al-kbd>`);
    expect(cap(el).localName).toBe('kbd');
    expect(getComputedStyle(el).display).toBe('inline-block');
    expect(getComputedStyle(cap(el)).borderTopStyle).toBe('solid');
  });

  it('renders size="sm" larger than the default', async () => {
    const xs = await fixture<ALKbd>(html`<al-kbd>A</al-kbd>`);
    const sm = await fixture<ALKbd>(html`<al-kbd size="sm">A</al-kbd>`);
    expect(parseFloat(getComputedStyle(cap(sm)).fontSize)).toBeGreaterThan(parseFloat(getComputedStyle(cap(xs)).fontSize));
  });
});
