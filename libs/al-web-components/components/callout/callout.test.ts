import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './callout';
import type { ALCallout } from './callout';

const note = (el: ALCallout) => el.shadowRoot!.querySelector('.al-c-callout') as HTMLElement;

describe('al-callout', () => {
  it('renders a note with a leading rule', async () => {
    const el = await fixture<ALCallout>(html`<al-callout>A caveat.</al-callout>`);
    expect(note(el).getAttribute('role')).toBe('note');
    expect(getComputedStyle(note(el)).borderLeftStyle).toBe('solid');
    expect(getComputedStyle(note(el)).borderTopStyle).toBe('none');
  });

  it('maps size and emphasis to modifiers', async () => {
    const el = await fixture<ALCallout>(html`<al-callout size="xs" emphasis="primary">x</al-callout>`);
    expect(note(el).classList.contains('al-c-callout--xs')).toBe(true);
    expect(note(el).classList.contains('al-c-callout--primary')).toBe(true);
    const base = await fixture<ALCallout>(html`<al-callout>x</al-callout>`);
    expect(getComputedStyle(note(el)).borderLeftColor).not.toBe(getComputedStyle(note(base)).borderLeftColor);
  });
});
