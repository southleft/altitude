import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './dek';
import type { ALDek } from './dek';

const inner = (el: ALDek) => el.shadowRoot!.querySelector('.al-c-dek') as HTMLElement;

describe('al-dek', () => {
  it('renders a balanced paragraph with no margin', async () => {
    const el = await fixture<ALDek>(html`<al-dek>The lede.</al-dek>`);
    expect(inner(el).localName).toBe('p');
    expect(getComputedStyle(inner(el)).marginTop).toBe('0px');
    expect(getComputedStyle(inner(el)).textWrap ?? 'pretty').toContain('pretty');
  });

  it('renders size="lg" larger than the default', async () => {
    const md = await fixture<ALDek>(html`<al-dek>a</al-dek>`);
    const lg = await fixture<ALDek>(html`<al-dek size="lg">a</al-dek>`);
    expect(inner(lg).classList.contains('al-c-dek--lg')).toBe(true);
    expect(parseFloat(getComputedStyle(inner(lg)).fontSize)).toBeGreaterThan(parseFloat(getComputedStyle(inner(md)).fontSize));
  });
});
