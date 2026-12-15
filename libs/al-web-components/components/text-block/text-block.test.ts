import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './text-block';
import type { ALTextBlock } from './text-block';

const block = (el: ALTextBlock) => el.shadowRoot!.querySelector('.al-c-text-block') as HTMLElement;
const typeOf = (node: Element) => {
  const cs = getComputedStyle(node);
  return [cs.fontFamily, cs.fontSize, cs.lineHeight, cs.fontWeight, cs.fontStyle];
};

describe('al-text-block', () => {
  it('reads the body-md typography role', async () => {
    // A brand retunes body copy by rebinding the ROLE
    // (semantic.typography.body.md.*). Sentinel values on the role show the
    // block reads it.
    const host = await fixture<HTMLElement>(html`
      <div style="--al-semantic-typography-body-md-font-family: serif; --al-semantic-typography-body-md-font-size: 20px; --al-semantic-typography-body-md-line-height: 30px; --al-semantic-typography-font-weight-regular: 700">
        <al-text-block><p>Release notes</p></al-text-block>
      </div>
    `);
    const el = host.querySelector('al-text-block') as ALTextBlock;
    await el.updateComplete;
    expect(typeOf(block(el))).toEqual(['serif', '20px', '30px', '700', 'normal']);
    expect(typeOf(el.querySelector('p')!), 'slotted copy inherits it').toEqual(['serif', '20px', '30px', '700', 'normal']);
  });

  it('renders exactly as the v2 body-md preset when nothing rebinds the role', async () => {
    // The v2 shorthand names are still emitted through v3; this pins that the
    // role renders the same.
    const probes = await fixture<HTMLElement>(html`
      <div>
        <span id="preset" style="font: var(--al-theme-typography-body-md)">x</span>
        <span id="role" style="font: var(--al-semantic-typography-font-weight-regular) var(--al-semantic-typography-body-md-font-size)/var(--al-semantic-typography-body-md-line-height) var(--al-semantic-typography-body-md-font-family)">x</span>
      </div>
    `);
    const preset = typeOf(probes.querySelector('#preset')!);
    expect(typeOf(probes.querySelector('#role')!)).toEqual(preset);

    const el = await fixture<ALTextBlock>(html`<al-text-block><p>Release notes</p></al-text-block>`);
    await el.updateComplete;
    expect(typeOf(block(el))).toEqual(preset);
  });

  it('still lets --al-text-block-font set lead copy', async () => {
    const el = await fixture<ALTextBlock>(html`
      <al-text-block style="--al-text-block-font: 400 24px/32px serif"><p>Lead paragraph</p></al-text-block>
    `);
    await el.updateComplete;
    expect(typeOf(block(el)).slice(0, 3)).toEqual(['serif', '24px', '32px']);
  });

  it('styles nested markup only with isRich, adopting its sheet into the root once', async () => {
    const flat = await fixture<ALTextBlock>(html`<al-text-block><ul><li>One <code>x</code></li></ul></al-text-block>`);
    expect(flat.classList.contains('al-c-text-block--rich')).toBe(false);
    expect(getComputedStyle(flat.querySelector('code')!).borderTopStyle).toBe('none');

    const rich = await fixture<ALTextBlock>(html`<al-text-block isRich><ul><li>One <code>x</code></li></ul></al-text-block>`);
    await rich.updateComplete;
    expect(rich.classList.contains('al-c-text-block--rich')).toBe(true);
    expect(getComputedStyle(rich.querySelector('code')!).borderTopStyle).toBe('solid');

    const before = document.adoptedStyleSheets.length;
    await fixture<ALTextBlock>(html`<al-text-block isRich><p>Again</p></al-text-block>`);
    expect(document.adoptedStyleSheets.length, 'one sheet per root').toBe(before);

    rich.isRich = false;
    await rich.updateComplete;
    expect(rich.classList.contains('al-c-text-block--rich')).toBe(false);
  });

  it('adopts into the shadow root it sits in', async () => {
    const host = await fixture<HTMLElement>(html`<div></div>`);
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<al-text-block isRich><table><tr><th>Head</th></tr></table></al-text-block>';
    const el = root.querySelector('al-text-block') as ALTextBlock;
    await el.updateComplete;
    expect(root.adoptedStyleSheets.length).toBe(1);
    expect(getComputedStyle(root.querySelector('th')!).textTransform).toBe('uppercase');
  });
});

