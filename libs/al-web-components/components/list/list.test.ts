import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './list';
import '../list-item/list-item';
import type { ALList } from './list';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

describe('al-list', () => {
  it('renders a list element with its items, stacked by default and in a row with direction="row"', async () => {
    const el = await fixture<ALList>(html`
      <al-list><al-list-item>Overview</al-list-item><al-list-item>Products</al-list-item></al-list>
    `);
    await el.updateComplete;
    const ul = el.shadowRoot!.querySelector('ul')!;
    expect(ul.getAttribute('role')).toBe('list');
    expect(ul.classList.contains('al-c-list--row')).toBe(false);

    el.direction = 'row';
    await el.updateComplete;
    expect(ul.classList.contains('al-c-list--row')).toBe(true);
  });

  it('indents nested rows by depth in the space ladder, and leaves top-level rows to the item', async () => {
    const el = await fixture<ALList>(html`
      <al-list>
        <al-list-item>
          Warehouses
          <al-list slot="items"><al-list-item>Chicago</al-list-item></al-list>
        </al-list-item>
      </al-list>
    `);
    await el.updateComplete;
    const nested = el.querySelector('al-list[slot="items"]') as ALList;
    await nested.updateComplete;
    const [top, child] = [...el.querySelectorAll('al-list-item')] as HTMLElement[];
    expect(top.style.getPropertyValue('--al-list-item-link-padding-inline-start')).toBe('');
    expect(child.style.getPropertyValue('--al-list-item-link-padding-inline-start')).toBe('calc(var(--al-semantic-space) * 1)');
  });

  it('switches to the overflow row after the first render, fades included', async () => {
    // `behavior` used to be read only in connectedCallback, so setting it later
    // rendered the overflow markup but never measured the fades.
    const el = await fixture<ALList>(html`
      <div style="width: 200px">
        <al-list direction="row">
          ${Array.from({ length: 12 }, (_, i) => html`<al-list-item>Category ${i + 1}</al-list-item>`)}
        </al-list>
      </div>
    `).then((wrapper) => wrapper.querySelector('al-list') as ALList);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.al-c-list-overflow-wrapper')).toBeNull();

    el.behavior = 'overflow';
    await el.updateComplete;
    await tick();
    const wrapper = el.shadowRoot!.querySelector('.al-c-list-overflow-wrapper')!;
    expect(wrapper).not.toBeNull();
    expect(wrapper.classList.contains('al-is-overflow-right'), 'hidden items past the end show the trailing fade').toBe(true);
  });
});
