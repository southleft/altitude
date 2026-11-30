import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './divider';
import '../layout/layout';
import type { ALDivider } from './divider';

const rule = (el: ALDivider) => el.shadowRoot!.querySelector('hr') as HTMLHRElement;

describe('al-divider', () => {
  it('renders a native <hr>, horizontal by default, with no redundant aria-orientation', async () => {
    // `horizontal` is the implicit orientation of role=separator; restating it
    // would add nothing for assistive technology.
    const el = await fixture<ALDivider>(html`<al-divider></al-divider>`);
    expect(rule(el)).not.toBeNull();
    expect(rule(el).classList.contains('al-c-divider--vertical')).toBe(false);
    expect(rule(el).hasAttribute('aria-orientation')).toBe(false);
  });

  it('draws and ANNOUNCES the vertical form', async () => {
    // The vertical rule used to be a bare <hr>, so it looked vertical and was
    // announced as a horizontal separator.
    const el = await fixture<ALDivider>(html`<al-divider orientation="vertical"></al-divider>`);
    expect(rule(el).classList.contains('al-c-divider--vertical')).toBe(true);
    expect(rule(el).getAttribute('aria-orientation')).toBe('vertical');
  });

  it('keeps the deprecated variant="vertical" spelling working', async () => {
    const el = await fixture<ALDivider>(html`<al-divider variant="vertical"></al-divider>`);
    expect(rule(el).classList.contains('al-c-divider--vertical')).toBe(true);
    expect(rule(el).getAttribute('aria-orientation')).toBe('vertical');
  });

  it('lets orientation win over the deprecated variant when both are set', async () => {
    const el = await fixture<ALDivider>(html`<al-divider variant="vertical" orientation="horizontal"></al-divider>`);
    expect(rule(el).classList.contains('al-c-divider--vertical')).toBe(false);
    expect(rule(el).hasAttribute('aria-orientation')).toBe(false);
  });

  it('stretches a vertical divider to the height of its row (it used to draw 0px tall)', async () => {
    // A row <al-layout> centres its items, so the host was never stretched and
    // the rule's `height: 100%` resolved to nothing: an invisible divider.
    const row = await fixture<HTMLElement>(html`
      <al-layout direction="row" gap="md">
        <span style="line-height: 24px">In stock</span>
        <al-divider orientation="vertical"></al-divider>
        <span style="line-height: 24px">Low stock</span>
      </al-layout>
    `);
    const divider = row.querySelector('al-divider') as ALDivider;
    await divider.updateComplete;
    expect(rule(divider).getBoundingClientRect().height).toBeGreaterThan(0);

    divider.orientation = undefined as unknown as 'vertical';
    divider.variant = 'vertical';
    await divider.updateComplete;
    expect(divider.getAttribute('variant'), 'the deprecated alias reflects, so the host style applies').toBe('vertical');
    expect(rule(divider).getBoundingClientRect().height).toBeGreaterThan(0);
  });
});
