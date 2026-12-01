import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './pagination-item';
import type { ALPaginationItem } from './pagination-item';

/** The item's own control: the link or button-like `<a>` that takes focus and carries its ARIA state. */
const control = (el: ALPaginationItem) => el.shadowRoot!.querySelector('.al-c-pagination__link') as HTMLAnchorElement;

describe('al-pagination-item', () => {
  it('marks the selected page with aria-current="page", and no other item', async () => {
    // `isSelected` only added a highlight class, so a screen reader could not tell which page
    // was the current one.
    const selected = await fixture<ALPaginationItem>(html`<al-pagination-item isSelected>2</al-pagination-item>`);
    expect(control(selected).getAttribute('aria-current')).toBe('page');

    const other = await fixture<ALPaginationItem>(html`<al-pagination-item>3</al-pagination-item>`);
    expect(control(other).hasAttribute('aria-current')).toBe(false);
  });

  it('marks a selected link the same way', async () => {
    const el = await fixture<ALPaginationItem>(
      html`<al-pagination-item href="/orders?page=2" isSelected>2</al-pagination-item>`
    );
    expect(control(el).getAttribute('href')).toBe('/orders?page=2');
    expect(control(el).getAttribute('aria-current')).toBe('page');
  });

  it('moves aria-current with the selection', async () => {
    const el = await fixture<ALPaginationItem>(html`<al-pagination-item isSelected>2</al-pagination-item>`);
    el.isSelected = false;
    await el.updateComplete;
    expect(control(el).hasAttribute('aria-current')).toBe(false);

    el.isSelected = true;
    await el.updateComplete;
    expect(control(el).getAttribute('aria-current')).toBe('page');
  });

  it('omits aria-disabled on an enabled item instead of rendering "false"', async () => {
    // Every enabled item used to carry aria-disabled="false".
    const el = await fixture<ALPaginationItem>(html`<al-pagination-item>3</al-pagination-item>`);
    expect(control(el).hasAttribute('aria-disabled')).toBe(false);
    expect(control(el).getAttribute('tabindex')).toBe('0');
  });

  it('marks a disabled item aria-disabled="true" and out of the tab order, until it is enabled again', async () => {
    const el = await fixture<ALPaginationItem>(html`<al-pagination-item isDisabled>Previous</al-pagination-item>`);
    expect(control(el).getAttribute('aria-disabled')).toBe('true');
    expect(control(el).getAttribute('tabindex')).toBe('-1');

    el.isDisabled = false;
    await el.updateComplete;
    expect(control(el).hasAttribute('aria-disabled')).toBe(false);
    expect(control(el).getAttribute('tabindex')).toBe('0');
  });
});
