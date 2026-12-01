import { fixture, html } from '@open-wc/testing-helpers';
import { page, userEvent } from '@vitest/browser/context';
import { beforeAll, describe, expect, it } from 'vitest';
import './pagination';
import type { ALPagination } from './pagination';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

/** The page-number items of the full (wide) pager, as their visible text. */
const pageNumbers = (el: ALPagination) =>
  Array.from(el.shadowRoot!.querySelectorAll('.al-pagination-footer .al-c-pagination__list > *'))
    .map((item) => item.textContent!.trim())
    .filter((text) => /^\d+$/.test(text));

/** The inner control of a pagination item (the element that takes focus and keys). */
const controlOf = (item: Element) => item.shadowRoot!.querySelector('.al-c-pagination__link') as HTMLElement;

/** Previous and next of the wide pager: the first and last items of its list. */
const wideArrows = (el: ALPagination) => {
  const items = Array.from(el.shadowRoot!.querySelectorAll('.al-pagination-footer .al-c-pagination__list > *'));
  return { prev: items[0], next: items[items.length - 1] };
};

const settle = async (el: ALPagination) => {
  await el.updateComplete;
  await tick();
  for (const item of Array.from(el.shadowRoot!.querySelectorAll('*'))) {
    await (item as any).updateComplete;
  }
};

describe('al-pagination', () => {
  beforeAll(async () => {
    // The full pager only shows above 786px; below that the compact copy replaces it, and a
    // hidden control cannot take focus. The browser runner's default iframe is phone-sized.
    await page.viewport(1280, 800);
  });

  it('ships a default pageSize that is one of its default pageSizeOptions', async () => {
    // pageSize defaulted to 10 while the page-size select offered
    // [20, 40, 60, 80, 100], so an unconfigured pagination showed a select
    // whose value matched none of its options. Generated pages had to set
    // pageSizeOptions by hand to paper over it.
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="200"></al-pagination>`);
    await el.updateComplete;

    expect(el.pageSizeOptions).toContain(el.pageSize);

    const optionLabels = Array.from(el.shadowRoot!.querySelectorAll('.al-c-pagination-dropdown [key]')).map((item) =>
      item.textContent!.trim()
    );
    expect(optionLabels).toContain(String(el.pageSize));
  });

  it('keeps the existing default page size of 10', async () => {
    // The fix adds 10 to the options rather than changing the page size, so
    // existing pages that relied on 10 rows per page are unaffected.
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="200"></al-pagination>`);
    await el.updateComplete;
    expect(el.pageSize).toBe(10);
    expect(el.label.replace(/\s+/g, ' ')).toBe('Viewing 1 - 10 of 200');
  });

  it('accepts pageSizeOptions as a JSON attribute', async () => {
    // It was `@property()` with no type, so the attribute arrived as a STRING
    // and `this.pageSizeOptions.map` threw — the component crashed on markup.
    const el = await fixture<ALPagination>(
      html`<al-pagination totalRecords="200" pageSize="25" pageSizeOptions="[10, 25, 50]"></al-pagination>`
    );
    await settle(el);
    expect(el.pageSizeOptions).toEqual([10, 25, 50]);
    const optionLabels = Array.from(el.shadowRoot!.querySelectorAll('.al-c-pagination-dropdown [key]')).map((item) =>
      item.textContent!.trim()
    );
    expect(optionLabels).toEqual(['10', '25', '50']);
  });

  it('falls back to the default options when the attribute is not a JSON array', async () => {
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="200" pageSizeOptions="10,25"></al-pagination>`);
    await settle(el);
    const optionLabels = Array.from(el.shadowRoot!.querySelectorAll('.al-c-pagination-dropdown [key]')).map((item) =>
      item.textContent!.trim()
    );
    expect(optionLabels).toEqual(['10', '20', '40', '60', '80', '100']);
  });

  it('keeps an initial currentItem instead of resetting to page 1', async () => {
    // updated() set currentItem = 1 whenever pageSize or totalRecords had
    // "changed" — and on the first update every initial value counts as a
    // change, so currentItem="5" always rendered page 1.
    const el = await fixture<ALPagination>(
      html`<al-pagination totalRecords="200" pageSize="20" currentItem="5"></al-pagination>`
    );
    await settle(el);
    expect(el.currentItem).toBe(5);
    expect(el.label).toBe('Viewing 81 - 100 of 200');
    const current = el.shadowRoot!.querySelector('[aria-current], .al-pagination-footer [isSelected]');
    expect(current).not.toBeNull();
  });

  it('returns to page 1 when the total changes later, unless currentItem changes with it', async () => {
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="200" pageSize="20" currentItem="5"></al-pagination>`);
    await settle(el);

    el.totalRecords = 150;
    await settle(el);
    expect(el.currentItem, 'a new total on its own starts again at page 1').toBe(1);

    el.totalRecords = 400;
    el.currentItem = 7;
    await settle(el);
    expect(el.currentItem, 'a page set in the same update wins').toBe(7);
  });

  it('clamps currentItem to the page count once the total is known', async () => {
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="45" pageSize="10" currentItem="9"></al-pagination>`);
    await settle(el);
    expect(el.currentItem).toBe(5);
  });

  it('computes the pages from pageSize for every total, including six or fewer', async () => {
    // setPageLength returned 1 for ANY total of 6 or fewer, whatever the page size.
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="6" pageSize="2"></al-pagination>`);
    await settle(el);
    expect(pageNumbers(el)).toEqual(['1', '2', '3']);

    el.totalRecords = 0;
    await settle(el);
    expect(pageNumbers(el), 'an empty set is still one page').toEqual(['1']);
  });

  it('marks the current page with aria-current="page"', async () => {
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="60" pageSize="20" currentItem="2"></al-pagination>`);
    await settle(el);
    const items = Array.from(el.shadowRoot!.querySelectorAll('.al-pagination-footer .al-c-pagination__list > *'));
    const current = items.filter((item) => controlOf(item)?.getAttribute('aria-current') === 'page');
    expect(current.map((item) => item.textContent!.trim())).toEqual(['2']);
  });

  it('names the navigation landmark, with a default', async () => {
    const plain = await fixture<ALPagination>(html`<al-pagination totalRecords="60"></al-pagination>`);
    await plain.updateComplete;
    expect(plain.shadowRoot!.querySelector('nav')!.getAttribute('aria-label')).toBe('Pagination');

    const named = await fixture<ALPagination>(html`<al-pagination totalRecords="60" ariaLabel="Order pages"></al-pagination>`);
    await named.updateComplete;
    expect(named.shadowRoot!.querySelector('nav')!.getAttribute('aria-label')).toBe('Order pages');
  });

  it('operates previous and next from the keyboard', async () => {
    // Previous/next were <a role="button" tabindex="0"> with no href and only a
    // click listener, so Enter and Space did nothing.
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="100" pageSize="10" currentItem="3"></al-pagination>`);
    await settle(el);
    const seen: number[] = [];
    el.addEventListener('onPaginationChange', (e) => seen.push((e as CustomEvent).detail.pageNumber));

    const { prev, next } = wideArrows(el);
    controlOf(next).focus();
    await userEvent.keyboard('{Enter}');
    await settle(el);
    expect(el.currentItem).toBe(4);

    controlOf(wideArrows(el).prev).focus();
    await userEvent.keyboard(' ');
    await settle(el);
    expect(el.currentItem).toBe(3);
    expect(seen).toEqual([4, 3]);
    expect(prev).toBeTruthy();
  });

  it('selects a numbered page once per Enter, not twice', async () => {
    // The numbers had their own Enter handler on the pagination AND now get a
    // click from the item; only one of them may act.
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="100" pageSize="10"></al-pagination>`);
    await settle(el);
    const seen: number[] = [];
    el.addEventListener('onPaginationChange', (e) => seen.push((e as CustomEvent).detail.pageNumber));

    const two = Array.from(el.shadowRoot!.querySelectorAll('.al-pagination-footer .al-c-pagination__list > *')).find(
      (item) => item.textContent!.trim() === '2'
    )!;
    controlOf(two).focus();
    await userEvent.keyboard('{Enter}');
    await settle(el);
    expect(el.currentItem).toBe(2);
    expect(seen).toEqual([2]);
  });

  it('names the compact pager arrows by their action, not by a page number', async () => {
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="100" variant="small" currentItem="4"></al-pagination>`);
    await settle(el);
    const names = Array.from(el.shadowRoot!.querySelectorAll('.al-pagination-inpage .al-c-pagination__list > *'))
      .filter((item) => item.shadowRoot)
      .map((item) => controlOf(item)?.getAttribute('aria-label'));
    expect(names).toEqual(['Previous', 'Next']);
  });

  it('renders the prev/next slots once, in the visible wide pager', async () => {
    // The full pager also renders a compact copy for narrow viewports; with the
    // slots in both, slotted arrows landed in the hidden copy.
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="100"></al-pagination>`);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelectorAll('slot[name="prev"]')).toHaveLength(1);
    expect(el.shadowRoot!.querySelector('.al-pagination-footer slot[name="prev"]')).not.toBeNull();
    expect(el.shadowRoot!.querySelectorAll('slot[name="next"]')).toHaveLength(1);
  });

  it('groups the range numbers for the page language', async () => {
    // The range label read "Viewing 1 - 10 of 1204" beside figures formatted as 1,204.
    const el = await fixture<ALPagination>(html`<div lang="en"><al-pagination totalRecords="1204" currentItem="121"></al-pagination></div>`);
    const pager = el.querySelector('al-pagination') as ALPagination;
    await settle(pager);
    expect(pager.label).toBe('Viewing 1,201 - 1,204 of 1,204');
  });

  it('lines the page buttons up with the page-size field, not with its stacked label', async () => {
    // The row was centred around the select, whose "Show" label stacks above its field, so the
    // field sat 14px below the page buttons; the list also kept the UA's 1em block margins.
    const el = await fixture<ALPagination>(html`<al-pagination totalRecords="200"></al-pagination>`);
    await settle(el);
    const root = el.shadowRoot!;
    const list = root.querySelector('.al-pagination-footer .al-c-pagination__list') as HTMLElement;
    const dropdown = root.querySelector('.al-c-pagination-dropdown') as HTMLElement;
    expect(getComputedStyle(root.querySelector('.al-pagination-footer')!).alignItems).toBe('flex-end');
    expect(getComputedStyle(list).marginBlockStart).toBe('0px');
    expect(getComputedStyle(list).marginBlockEnd).toBe('0px');
    expect(Math.abs(list.getBoundingClientRect().bottom - dropdown.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1);
  });
});
