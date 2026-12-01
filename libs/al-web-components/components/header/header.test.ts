import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './header';
import type { ALHeader } from './header';

const bar = (el: ALHeader) => el.shadowRoot!.querySelector('header') as HTMLElement;

describe('al-header', () => {
  it('renders a header landmark with the opt-in chrome classes', async () => {
    const el = await fixture<ALHeader>(html`<al-header sticky elevated><div>content</div></al-header>`);
    expect(bar(el).classList.contains('al-is-sticky')).toBe(true);
    expect(bar(el).classList.contains('al-is-elevated')).toBe(true);
  });

  it('clamps wide content to the bar instead of stretching the bar past its container', async () => {
    // The implicit `auto` track sized to the content's min-content width, so a
    // long unbreakable child made a 390px-wide header ~508px wide.
    // The parent is a grid cell with an implicit auto track, as in a page
    // shell: the header's min-content contribution used to size that track.
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="display: grid; inline-size: 390px">
        <al-header><div style="inline-size: 600px; flex: none">wide</div></al-header>
      </div>
    `);
    const el = wrap.querySelector('al-header') as ALHeader;
    await el.updateComplete;
    expect(bar(el).getBoundingClientRect().width).toBeCloseTo(390, 0);
  });

  it('is hidden by the hidden attribute even though the host is display: contents', async () => {
    const el = await fixture<ALHeader>(html`<al-header hidden><div>content</div></al-header>`);
    expect(getComputedStyle(el).display).toBe('none');
    expect(bar(el).getBoundingClientRect().height).toBe(0);
  });
});
