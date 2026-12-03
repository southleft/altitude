import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './banner';
import type { ALBanner } from './banner';

const bar = (el: ALBanner) => el.shadowRoot!.querySelector('.al-c-banner') as HTMLElement;
const dismiss = (el: ALBanner) => el.shadowRoot!.querySelector('.al-c-banner__close') as HTMLElement | null;

describe('al-banner', () => {
  it('is a polite live region', async () => {
    const el = await fixture<ALBanner>(html`<al-banner>Scheduled maintenance tonight.</al-banner>`);
    expect(bar(el).getAttribute('role')).toBe('status');
  });

  it('renders a dismiss control only when isDismissible is set, named by dismissLabel', async () => {
    const plain = await fixture<ALBanner>(html`<al-banner>News</al-banner>`);
    expect(dismiss(plain)).toBeNull();

    const el = await fixture<ALBanner>(html`<al-banner isDismissible>News</al-banner>`);
    expect(dismiss(el)!.getAttribute('label')).toBe('Dismiss');

    el.dismissLabel = 'Masquer';
    await el.updateComplete;
    expect(dismiss(el)!.getAttribute('label')).toBe('Masquer');
  });

  it('hides itself and fires onBannerClose when dismissed', async () => {
    const el = await fixture<ALBanner>(html`<al-banner isDismissible>News</al-banner>`);
    const seen: unknown[] = [];
    el.addEventListener('onBannerClose', (e) => seen.push((e as CustomEvent).detail));

    dismiss(el)!.click();
    await el.updateComplete;

    expect(el.isDismissed).toBe(true);
    expect(getComputedStyle(bar(el)).display).toBe('none');
    expect(seen).toEqual([{ isDismissed: true }]);
  });

  it('draws the dismiss mark at icon-lg (24px), the size the design gives it, and declares no other size', async () => {
    // banner.scss used to set `--al-icon-width/height: var(--al-semantic-size-icon)`
    // (16px) on `.al-c-banner__close`. It never reached the glyph: the close
    // control is an al-button, whose own `.al-c-button` re-declares `--al-icon-*`
    // as icon-lg around the icon it slots, so the mark rendered at 24px while
    // the source said 16px. 24px is the design's size (the Figma Banner binds
    // only theme/icon/lg and theme/icon/md, and the reference frame's dismiss
    // mark is 24x24), so the dead override is gone rather than made effective.
    const probe = await fixture<HTMLElement>(html`<div style="inline-size: var(--al-semantic-size-icon-lg)"></div>`);
    const lg = probe.getBoundingClientRect().width;
    expect(lg, 'icon-lg resolves').toBe(24);

    const el = await fixture<ALBanner>(html`<al-banner isDismissible>News</al-banner>`);
    await el.updateComplete;
    const close = dismiss(el)!;
    const icon = close.querySelector('[name="x"]') as HTMLElement & { updateComplete: Promise<unknown> };
    await icon.updateComplete;
    const box = icon.shadowRoot!.querySelector('svg')!.getBoundingClientRect();
    expect([box.width, box.height]).toEqual([lg, lg]);

    // Whatever the banner declares for its dismiss control must be what renders.
    const declared = getComputedStyle(close).getPropertyValue('--al-icon-width').trim();
    expect(declared === '' || declared === `${lg}px`, `banner declares "${declared}", glyph renders ${lg}px`).toBe(true);
  });

  it('shows again when isDismissed is set back to false', async () => {
    const el = await fixture<ALBanner>(html`<al-banner isDismissible>News</al-banner>`);
    el.close();
    await el.updateComplete;
    el.isDismissed = false;
    await el.updateComplete;
    expect(getComputedStyle(bar(el)).display).not.toBe('none');
  });
});
