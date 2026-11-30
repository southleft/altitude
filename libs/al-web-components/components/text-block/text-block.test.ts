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
  it('reads the tier-2 body-md typography role, not the tier-1 preset behind it', async () => {
    // A brand or theme retunes body copy by re-pointing the ROLE
    // (`--al-theme-typography-body-md`); the tier-1 preset's own metadata says
    // only those role aliases may read it. The block read the preset directly,
    // so it was the one place body copy ignored a re-pointed role. A sentinel
    // value on the role (and none on the preset) shows which one it reads.
    const host = await fixture<HTMLElement>(html`
      <div style="--al-theme-typography-body-md: italic 700 20px/30px serif">
        <al-text-block><p>Release notes</p></al-text-block>
      </div>
    `);
    const el = host.querySelector('al-text-block') as ALTextBlock;
    await el.updateComplete;
    expect(typeOf(block(el))).toEqual(['serif', '20px', '30px', '700', 'italic']);
    expect(typeOf(el.querySelector('p')!), 'slotted copy inherits it').toEqual(['serif', '20px', '30px', '700', 'italic']);
  });

  it('renders exactly as before when nothing re-points the role', async () => {
    // Every shipped bundle aliases the role to the preset, so the swap is
    // render-neutral; this pins that equivalence.
    const probes = await fixture<HTMLElement>(html`
      <div>
        <span id="preset" style="font: var(--al-typography-preset-body-md)">x</span>
        <span id="role" style="font: var(--al-theme-typography-body-md)">x</span>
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
});
