import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './code';
import type { ALCode } from './code';

const inner = (el: ALCode) => el.shadowRoot!.querySelector('.al-c-code') as HTMLElement;

describe('al-code', () => {
  it('renders a code element inline, in the colour of the text around it', async () => {
    const host = await fixture<HTMLElement>(html`<p style="color: rgb(1, 2, 3)">Set <al-code>data-al-theme</al-code></p>`);
    const el = host.querySelector('al-code') as ALCode;
    await el.updateComplete;
    expect(inner(el).localName).toBe('code');
    expect(getComputedStyle(el).display).toBe('inline');
    expect(getComputedStyle(inner(el)).color).toBe('rgb(1, 2, 3)');
  });

  it('has no wash by default and one with hasBackground', async () => {
    const plain = await fixture<ALCode>(html`<al-code>x</al-code>`);
    expect(getComputedStyle(inner(plain)).borderTopWidth).toBe('0px');
    const washed = await fixture<ALCode>(html`<al-code hasBackground>x</al-code>`);
    expect(inner(washed).classList.contains('al-has-background')).toBe(true);
    expect(getComputedStyle(inner(washed)).borderTopStyle).toBe('solid');
  });

  it('renders size="sm" larger than the default', async () => {
    const xs = await fixture<ALCode>(html`<al-code>x</al-code>`);
    const sm = await fixture<ALCode>(html`<al-code size="sm">x</al-code>`);
    expect(parseFloat(getComputedStyle(inner(sm)).fontSize)).toBeGreaterThan(parseFloat(getComputedStyle(inner(xs)).fontSize));
  });
});
