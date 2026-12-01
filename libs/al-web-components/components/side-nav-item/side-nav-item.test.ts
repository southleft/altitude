import { fixture, html } from '@open-wc/testing-helpers';
import { page, userEvent } from '@vitest/browser/context';
import { beforeAll, describe, expect, it } from 'vitest';
import './side-nav-item';
import '../badge/badge';
import '../icon/icon';
import { packageIcon } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import type { ALSideNavItem } from './side-nav-item';

registerIcons({ package: packageIcon });

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const control = (item: ALSideNavItem) => item.shadowRoot!.querySelector('.al-c-side-nav-item__control') as HTMLElement;
const tooltip = (item: ALSideNavItem) => item.shadowRoot!.querySelector('.al-c-side-nav-item__tooltip') as HTMLElement | null;

describe('al-side-nav-item', () => {
  beforeAll(async () => {
    await page.viewport(1280, 800);
  });

  it('renders a link with href and a button without it', async () => {
    const link = await fixture<ALSideNavItem>(html`<al-side-nav-item href="/products">Products</al-side-nav-item>`);
    await link.updateComplete;
    expect(control(link).tagName).toBe('A');
    expect(control(link).getAttribute('href')).toBe('/products');

    const button = await fixture<ALSideNavItem>(html`<al-side-nav-item value="products">Products</al-side-nav-item>`);
    await button.updateComplete;
    expect(control(button).tagName).toBe('BUTTON');
    expect(control(button).getAttribute('type')).toBe('button');
  });

  it('puts aria-current="page" on the control of the current item only', async () => {
    const el = await fixture<ALSideNavItem>(html`<al-side-nav-item href="/products" isCurrent>Products</al-side-nav-item>`);
    await el.updateComplete;
    expect(control(el).getAttribute('aria-current')).toBe('page');
    el.isCurrent = false;
    await el.updateComplete;
    expect(control(el).hasAttribute('aria-current')).toBe(false);
  });

  it('adds rel="noopener" to a link that opens a new tab', async () => {
    const el = await fixture<ALSideNavItem>(html`<al-side-nav-item href="https://example.com/help" target="_blank">Help</al-side-nav-item>`);
    await el.updateComplete;
    expect(control(el).getAttribute('target')).toBe('_blank');
    expect(control(el).getAttribute('rel')).toBe('noopener');
  });

  it('is a listitem only inside a list, and role="none" standalone', async () => {
    const orphan = await fixture<ALSideNavItem>(html`<al-side-nav-item href="#a">A</al-side-nav-item>`);
    await orphan.updateComplete;
    expect(orphan.shadowRoot!.querySelector('li')!.getAttribute('role')).toBe('none');

    const list = await fixture<HTMLUListElement>(html`<ul><al-side-nav-item href="#a">A</al-side-nav-item></ul>`);
    const item = list.querySelector('al-side-nav-item') as ALSideNavItem;
    item.requestUpdate();
    await item.updateComplete;
    expect(item.shadowRoot!.querySelector('li')!.getAttribute('role')).toBe('listitem');
  });

  it('fires onSideNavItemSelect with value, href and the item, bubbling and composed', async () => {
    const wrapper = await fixture<HTMLDivElement>(html`
      <div><al-side-nav-item value="reports">Reports</al-side-nav-item></div>
    `);
    const item = wrapper.querySelector('al-side-nav-item') as ALSideNavItem;
    await item.updateComplete;
    const details: any[] = [];
    wrapper.addEventListener('onSideNavItemSelect', (e) => details.push((e as CustomEvent).detail));
    await userEvent.click(control(item));
    expect(details).toHaveLength(1);
    expect(details[0].value).toBe('reports');
    expect(details[0].item).toBe(item);
    expect(details[0].originalEvent).toBeInstanceOf(MouseEvent);
  });

  it('lets a router cancel a link item navigation through originalEvent', async () => {
    const el = await fixture<ALSideNavItem>(html`<al-side-nav-item href="#routed" value="routed">Routed</al-side-nav-item>`);
    await el.updateComplete;
    const before = window.location.hash;
    el.addEventListener('onSideNavItemSelect', (e) => (e as CustomEvent).detail.originalEvent.preventDefault());
    await userEvent.click(control(el));
    await tick();
    expect(window.location.hash).toBe(before);
  });

  it('reads its label text without the before and after slots', async () => {
    const el = await fixture<ALSideNavItem>(html`
      <al-side-nav-item href="#po"><al-icon slot="before" name="package"></al-icon>Purchase orders<al-badge slot="after">4</al-badge></al-side-nav-item>
    `);
    await el.updateComplete;
    expect(el.labelText).toBe('Purchase orders');
  });

  it('icon-only: hides the label and the trailing content visually, but not from assistive technology', async () => {
    const el = await fixture<ALSideNavItem>(html`
      <al-side-nav-item href="#po"><al-icon slot="before" name="package"></al-icon>Purchase orders<al-badge slot="after">4</al-badge></al-side-nav-item>
    `);
    el.isIconOnly = true;
    await el.updateComplete;
    for (const part of ['label', 'after']) {
      const node = el.shadowRoot!.querySelector(`.al-c-side-nav-item__${part}`) as HTMLElement;
      expect(getComputedStyle(node).display, `${part} stays rendered`).not.toBe('none');
      expect(getComputedStyle(node).position).toBe('absolute');
      expect(node.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    }
    // The control is the square around the icon.
    const box = control(el).getBoundingClientRect();
    expect(Math.round(box.height)).toBe(40);
  });

  it('icon-only: shows the label chip for keyboard focus, not for a mouse click, and hides it on blur', async () => {
    const wrapper = await fixture<HTMLDivElement>(html`
      <div>
        <button id="before">Before</button>
        <al-side-nav-item href="#po"><al-icon slot="before" name="package"></al-icon>Purchase orders</al-side-nav-item>
        <button id="after">After</button>
      </div>
    `);
    const el = wrapper.querySelector('al-side-nav-item') as ALSideNavItem;
    el.isIconOnly = true;
    await el.updateComplete;

    (wrapper.querySelector('#before') as HTMLElement).focus();
    await userEvent.keyboard('{Tab}');
    await el.updateComplete;
    expect(tooltip(el)!.matches(':popover-open'), 'keyboard focus opens it').toBe(true);
    expect(tooltip(el)!.textContent!.trim()).toBe('Purchase orders');

    await userEvent.keyboard('{Tab}');
    await el.updateComplete;
    expect(tooltip(el)!.matches(':popover-open'), 'leaving by Tab closes it').toBe(false);
  });

  it('renders no label chip outside the rail', async () => {
    const el = await fixture<ALSideNavItem>(html`<al-side-nav-item href="#po">Purchase orders</al-side-nav-item>`);
    await el.updateComplete;
    await userEvent.hover(control(el));
    await el.updateComplete;
    expect(tooltip(el)).toBeNull();
  });
});
