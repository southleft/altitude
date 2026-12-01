import { fixture, html } from '@open-wc/testing-helpers';
import { ifDefined } from 'lit/directives/if-defined.js';
import { describe, expect, it } from 'vitest';
import './breadcrumbs';
import '../breadcrumbs-item/breadcrumbs-item';
import type { ALBreadcrumbs } from './breadcrumbs';
import type { ALBreadcrumbsItem } from '../breadcrumbs-item/breadcrumbs-item';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const LABELS = ['Home', 'Inventory', 'Warehouses', 'Texas', 'Austin', 'Aisle 4', 'Shelf B', 'Bin 12'];

async function trail(labels: string[], attrs: { truncated?: boolean; before?: number; after?: number } = {}) {
  const el = await fixture<ALBreadcrumbs>(html`
    <al-breadcrumbs
      ?isTruncated=${attrs.truncated}
      .itemsBeforeCollapse=${attrs.before ?? 1}
      .itemsAfterCollapse=${attrs.after ?? 1}
    >
      ${labels.map(
        (label, i) =>
          html`<al-breadcrumbs-item href=${ifDefined(i === labels.length - 1 ? undefined : `/${label.toLowerCase()}`)}>${label}</al-breadcrumbs-item>`
      )}
    </al-breadcrumbs>
  `);
  await el.updateComplete;
  await tick(20);
  return el;
}

const lightItems = (el: ALBreadcrumbs) => [...el.querySelectorAll('al-breadcrumbs-item')] as ALBreadcrumbsItem[];
const renderedItems = (el: ALBreadcrumbs) =>
  [...el.shadowRoot!.querySelectorAll('al-breadcrumbs-item, [class*="breadcrumbs-item"]')].filter(
    (n) => n.localName.startsWith('al-breadcrumbs-item')
  ) as ALBreadcrumbsItem[];

describe('al-breadcrumbs', () => {
  it('marks the last item as the current page and separates the others', async () => {
    const el = await trail(LABELS.slice(0, 3));
    const items = lightItems(el);
    expect(items.map((i) => !!i.isCurrent)).toEqual([false, false, true]);
    expect(items.map((i) => !!i.hasSeparator)).toEqual([true, true, false]);
  });

  it('re-marks the trail when an item is appended later', async () => {
    const el = await trail(LABELS.slice(0, 2));
    const added = document.createElement('al-breadcrumbs-item') as ALBreadcrumbsItem;
    added.textContent = 'Austin';
    el.append(added);
    await tick(20);
    const items = lightItems(el);
    expect(items.map((i) => !!i.isCurrent)).toEqual([false, false, true]);
    expect(items[1].hasSeparator).toBe(true);
  });

  it('renders the current page without href as text, not as a dead button', async () => {
    const el = await trail(LABELS.slice(0, 3));
    const current = lightItems(el)[2];
    await current.updateComplete;
    expect(current.shadowRoot!.querySelector('button')).toBeNull();
    const label = current.shadowRoot!.querySelector('.al-c-breadcrumbs-item__label')!;
    expect(label.localName).toBe('span');
    expect(label.getAttribute('aria-current')).toBe('page');
  });

  it('keeps the current page visible when three items stay before the fold', async () => {
    // The delete count used to be `length - after - 2` for any `before` > 1,
    // which folded the current page into the menu once `before` reached 3.
    const el = await trail(LABELS, { truncated: true, before: 3, after: 1 });
    const visible = renderedItems(el);
    // 3 leading + the overflow item + 1 trailing
    expect(visible).toHaveLength(5);
    const last = visible[visible.length - 1];
    expect(last.isCurrent).toBe(true);
    expect(last.textContent!.trim()).toBe('Bin 12');
    expect(visible[3].isTruncated).toBe(true);
  });

  it('folds exactly the middle items for the default 1 + 1 split', async () => {
    const el = await trail(LABELS, { truncated: true });
    const visible = renderedItems(el);
    expect(visible).toHaveLength(3);
    expect(visible[0].textContent!.trim()).toBe('Home');
    expect(visible[2].textContent!.trim()).toBe('Bin 12');
    const menuItems = el.shadowRoot!.querySelectorAll('[id] > *');
    expect(menuItems.length).toBe(LABELS.length - 2);
  });

  it('folds nothing when the visible counts already cover every item', async () => {
    const el = await trail(LABELS.slice(0, 3), { truncated: true, before: 2, after: 1 });
    const visible = renderedItems(el);
    expect(visible).toHaveLength(3);
    expect(visible.some((i) => i.isTruncated)).toBe(false);
  });

  it('names the overflow button from overflowLabel', async () => {
    const el = await trail(LABELS, { truncated: true });
    el.overflowLabel = 'Show hidden pages';
    await el.updateComplete;
    const trigger = el.shadowRoot!.querySelector('[slot="trigger"]')!;
    expect(trigger.getAttribute('label')).toBe('Show hidden pages');
  });

  it('keeps a menuId the consumer set', async () => {
    const el = await fixture<ALBreadcrumbs>(html`<al-breadcrumbs menuId="crumbs-menu"><al-breadcrumbs-item>Home</al-breadcrumbs-item></al-breadcrumbs>`);
    await el.updateComplete;
    expect(el.menuId).toBe('crumbs-menu');
  });
});
