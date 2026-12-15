import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './code-block';
import type { ALCodeBlock } from './code-block';

const root = (el: ALCodeBlock) => el.shadowRoot!.querySelector('.al-c-code-block') as HTMLElement;

describe('al-code-block', () => {
  it('renders a pre that keeps whitespace, with no head by default', async () => {
    const el = await fixture<ALCodeBlock>(html`<al-code-block>a\n  b</al-code-block>`);
    const pre = el.shadowRoot!.querySelector('pre')!;
    expect(getComputedStyle(pre).whiteSpace).toBe('pre');
    expect(root(el).localName).toBe('div');
    expect(el.shadowRoot!.querySelector('.al-c-code-block__head')).toBeNull();
  });

  it('is a figure whose caption is the head when labelled', async () => {
    const el = await fixture<ALCodeBlock>(html`<al-code-block label="HTML" hasCopy>x</al-code-block>`);
    expect(root(el).localName).toBe('figure');
    const head = el.shadowRoot!.querySelector('.al-c-code-block__head')!;
    expect(head.localName).toBe('figcaption');
    expect(head.parentElement).toBe(root(el));
  });

  it('copies the code as it reads now, after a script replaces it', async () => {
    const el = await fixture<ALCodeBlock>(html`<al-code-block hasCopy>first</al-code-block>`);
    el.textContent = 'second';
    await new Promise((r) => setTimeout(r));
    await el.updateComplete;
    const copy = el.shadowRoot!.querySelector('[value]') as HTMLElement & { value: string };
    expect(copy.value).toBe('second');
  });

  it('sets its code in the block type, not the browser monospace', async () => {
    const el = await fixture<ALCodeBlock>(html`<al-code-block>x</al-code-block>`);
    const pre = el.shadowRoot!.querySelector('pre')!;
    expect(getComputedStyle(pre.querySelector('code')!).fontFamily).toBe(getComputedStyle(pre).fontFamily);
  });

  it('uses the smaller code size with size="sm"', async () => {
    const md = await fixture<ALCodeBlock>(html`<al-code-block>x</al-code-block>`);
    const sm = await fixture<ALCodeBlock>(html`<al-code-block size="sm">x</al-code-block>`);
    const fs = (el: ALCodeBlock) => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('pre')!).fontSize);
    expect(fs(sm)).toBeLessThan(fs(md));
  });
});
