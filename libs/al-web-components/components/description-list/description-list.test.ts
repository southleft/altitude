import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './description-list';
import '../description-item/description-item';
import '../layout/layout';
import type { ALDescriptionList } from './description-list';
import type { ALDescriptionItem } from '../description-item/description-item';

describe('al-description-list', () => {
  it('renders each item as its own dl with a dt and dd', async () => {
    const el = await fixture<ALDescriptionList>(html`<al-description-list><al-description-item term="Owner">T. Chen</al-description-item></al-description-list>`);
    const item = el.querySelector('al-description-item') as ALDescriptionItem;
    await item.updateComplete;
    expect(item.shadowRoot!.querySelector('dl > dt')!.textContent).toBe('Owner');
    expect(item.shadowRoot!.querySelector('dd slot')).not.toBeNull();
  });

  it('hands orientation and dividers to items, through a nested al-layout', async () => {
    const el = await fixture<ALDescriptionList>(html`
      <al-description-list orientation="horizontal" hasDividers>
        <al-layout><al-description-item term="A">1</al-description-item></al-layout>
      </al-description-list>
    `);
    const item = el.querySelector('al-description-item') as ALDescriptionItem;
    await item.updateComplete;
    expect(item.orientation).toBe('horizontal');
    expect(item.hasDivider).toBe(true);
    const row = item.shadowRoot!.querySelector('.al-c-description-item') as HTMLElement;
    expect(getComputedStyle(row).display).toBe('flex');
    expect(getComputedStyle(row).borderBottomStyle).toBe('solid');

    el.orientation = 'vertical';
    el.hasDividers = false;
    await el.updateComplete;
    await item.updateComplete;
    expect(item.orientation).toBe('vertical');
    expect(item.hasDivider).toBe(false);
  });

  it('takes the term as markup from the term slot', async () => {
    const el = await fixture<ALDescriptionList>(html`<al-description-list><al-description-item><b slot="term">Owner</b>T. Chen</al-description-item></al-description-list>`);
    const item = el.querySelector('al-description-item') as ALDescriptionItem;
    await item.updateComplete;
    const slot = item.shadowRoot!.querySelector('dt slot[name="term"]') as HTMLSlotElement;
    expect(slot.assignedElements()[0].textContent).toBe('Owner');
  });
});
