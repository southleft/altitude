import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './spinner';
import type { ALSpinner } from './spinner';

const status = (el: ALSpinner) => el.shadowRoot!.querySelector('[role="status"]') as HTMLElement;

describe('al-spinner', () => {
  it('is a polite status region whose text is its label', async () => {
    const el = await fixture<ALSpinner>(html`<al-spinner label="Loading orders"></al-spinner>`);
    await el.updateComplete;
    expect(status(el)).not.toBeNull();
    expect(status(el).getAttribute('aria-live')).toBe('polite');
    expect(status(el).textContent!.trim()).toBe('Loading orders');
  });

  it('defaults its label to "Loading"', async () => {
    const el = await fixture<ALSpinner>(html`<al-spinner></al-spinner>`);
    await el.updateComplete;
    expect(el.label).toBe('Loading');
    expect(status(el).textContent!.trim()).toBe('Loading');
  });

  it('does not mark its own status region busy', async () => {
    // aria-busy="true" on the live region tells assistive technology to hold
    // announcements from that region until it is no longer busy, which for a
    // spinner is never. aria-busy belongs on the region that is LOADING.
    const el = await fixture<ALSpinner>(html`<al-spinner></al-spinner>`);
    await el.updateComplete;
    expect(status(el).hasAttribute('aria-busy')).toBe(false);
  });

  it('hides the decorative wedges from assistive technology', async () => {
    const el = await fixture<ALSpinner>(html`<al-spinner></al-spinner>`);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('switches to the small size and the inverted colouring', async () => {
    const el = await fixture<ALSpinner>(html`<al-spinner small inverted></al-spinner>`);
    await el.updateComplete;
    expect(status(el).className).toContain('al-c-spinner--small');
    expect(status(el).className).toContain('al-c-spinner--inverted');
    const box = status(el).getBoundingClientRect();
    expect(Math.round(box.width)).toBe(16);
  });
});
