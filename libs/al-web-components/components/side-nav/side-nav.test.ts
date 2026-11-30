import { fixture, html } from '@open-wc/testing-helpers';
import { page, userEvent } from '@vitest/browser/context';
import { afterEach, describe, expect, it } from 'vitest';
import './side-nav';
import '../side-nav-item/side-nav-item';
import '../button/button';
import '../icon/icon';
import { chartBar, gear, packageIcon, squaresFour } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import type { ALSideNav } from './side-nav';
import type { ALSideNavItem } from '../side-nav-item/side-nav-item';

registerIcons({ 'chart-bar': chartBar, gear, package: packageIcon, 'squares-four': squaresFour });

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
/** Below lg (1024px) the nav is off-canvas; at lg and up it is docked. */
const MOBILE = [800, 700] as const;
const DESKTOP = [1280, 800] as const;

const panel = (el: ALSideNav) => el.shadowRoot!.querySelector('.al-c-side-nav__panel') as HTMLElement;
const nav = (el: ALSideNav) => el.shadowRoot!.querySelector('nav') as HTMLElement;
const bar = (el: ALSideNav) => el.shadowRoot!.querySelector('.al-c-side-nav__bar') as HTMLElement;
const builtInTrigger = (el: ALSideNav) =>
  el.shadowRoot!.querySelector('.al-c-side-nav__trigger-button')!.shadowRoot!.querySelector('button') as HTMLButtonElement;
const control = (item: Element) => item.shadowRoot!.querySelector('.al-c-side-nav-item__control') as HTMLElement;
/** The deepest focused element, following shadow roots. */
const deepActive = () => {
  let active = document.activeElement as Element | null;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
};

/**
 * Renders settled AND the nav's own transitions finished. The off-canvas panel slides and the
 * backdrop fades for the motion duration (0.4s); a click on something still moving waits in
 * Playwright's actionability retries instead (measured ~0.8s per click solo, and past the 15s
 * test timeout with three suites running at once). Capped at 1s (the slide is 0.4s), so a
 * looping or starved animation cannot hold a test.
 */
const settle = async (el: ALSideNav) => {
  await el.updateComplete;
  await tick();
  for (const node of [el, ...Array.from(el.querySelectorAll('*'))]) {
    await (node as any).updateComplete;
  }
  const running = el.shadowRoot!.getAnimations().map((animation) => animation.finished);
  await Promise.race([Promise.allSettled(running), tick(1000)]);
  await tick();
};

const mount = async (opts: { isCollapsed?: boolean; hasCollapseButton?: boolean } = {}) => {
  const el = await fixture<ALSideNav>(html`
    <al-side-nav ?isCollapsed=${!!opts.isCollapsed} ?hasCollapseButton=${!!opts.hasCollapseButton}>
      <a slot="header" href="#home">Stockroom</a>
      <al-side-nav-item href="#overview" value="overview"><al-icon slot="before" name="squares-four"></al-icon>Overview</al-side-nav-item>
      <al-side-nav-item href="#products" value="products" isCurrent><al-icon slot="before" name="package"></al-icon>Products</al-side-nav-item>
      <al-side-nav-item value="reports"><al-icon slot="before" name="chart-bar"></al-icon>Reports</al-side-nav-item>
      <al-side-nav-item slot="footer" href="#settings" value="settings"><al-icon slot="before" name="gear"></al-icon>Settings</al-side-nav-item>
    </al-side-nav>
  `);
  await settle(el);
  return el;
};

afterEach(async () => {
  document.body.style.removeProperty('overflow');
  await page.viewport(...DESKTOP);
});

describe('al-side-nav — structure', () => {
  it('is a nav landmark named by label, holding a real list of items', async () => {
    await page.viewport(...DESKTOP);
    const el = await mount();
    expect(nav(el).getAttribute('aria-label')).toBe('Primary');
    el.label = 'Workspace';
    await el.updateComplete;
    expect(nav(el).getAttribute('aria-label')).toBe('Workspace');

    const list = el.shadowRoot!.querySelector('.al-c-side-nav__body ul') as HTMLElement;
    expect(list.getAttribute('role')).toBe('list');
    const items = Array.from(el.querySelectorAll('al-side-nav-item'));
    for (const item of items) {
      expect(item.shadowRoot!.querySelector('li')!.getAttribute('role'), 'an item inside the nav is a listitem').toBe('listitem');
    }
  });

  it('marks the current item with aria-current="page", and only that one', async () => {
    await page.viewport(...DESKTOP);
    const el = await mount();
    const [overview, products] = Array.from(el.querySelectorAll<ALSideNavItem>('al-side-nav-item'));
    expect(control(products).getAttribute('aria-current')).toBe('page');
    expect(control(overview).hasAttribute('aria-current')).toBe(false);
    expect(control(products).tagName).toBe('A');
  });
});

describe('al-side-nav — docked (lg and up)', () => {
  it('is a plain landmark, never a dialog, and hides its menu button', async () => {
    await page.viewport(...DESKTOP);
    const el = await mount();
    expect(panel(el).hasAttribute('role')).toBe(false);
    expect(panel(el).hasAttribute('aria-modal')).toBe(false);
    expect(panel(el).hasAttribute('inert')).toBe(false);
    expect(getComputedStyle(bar(el)).display).toBe('none');
    expect(el.shadowRoot!.querySelector('al-focus-trap'), 'no trap while docked').toBeNull();
  });

  it('is a sticky, viewport-tall column', async () => {
    await page.viewport(...DESKTOP);
    const el = await mount();
    const box = el.shadowRoot!.querySelector('.al-c-side-nav') as HTMLElement;
    const style = getComputedStyle(box);
    expect(style.position).toBe('sticky');
    expect(Math.round(box.getBoundingClientRect().height)).toBe(window.innerHeight);
  });

  it('resets isActive and ignores open(): there is nothing to open', async () => {
    await page.viewport(...DESKTOP);
    const el = await mount();
    const opened: string[] = [];
    el.addEventListener('onSideNavOpen', () => opened.push('open'));
    el.open();
    await settle(el);
    expect(el.isActive).toBeFalsy();
    el.isActive = true;
    await settle(el);
    expect(el.isActive).toBe(false);
    expect(opened).toEqual([]);
  });
});

describe('al-side-nav — the rail', () => {
  it('draws every item icon-only while keeping its label as the accessible name', async () => {
    await page.viewport(...DESKTOP);
    const el = await mount({ isCollapsed: true });
    const items = Array.from(el.querySelectorAll<ALSideNavItem>('al-side-nav-item'));
    expect(items.every((item) => item.isIconOnly)).toBe(true);

    const products = items[1];
    const label = products.shadowRoot!.querySelector('.al-c-side-nav-item__label') as HTMLElement;
    // Visually hidden (1px clip), not display:none — so it still names the link.
    expect(getComputedStyle(label).display).not.toBe('none');
    expect(label.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    const slot = label.querySelector('slot') as HTMLSlotElement;
    expect(slot.assignedNodes().map((n) => n.textContent!.trim()).join('')).toBe('Products');

    const box = el.shadowRoot!.querySelector('.al-c-side-nav') as HTMLElement;
    expect(Math.round(box.getBoundingClientRect().width)).toBe(64);
    // The brand leaves the rail (and with it, its link leaves the tab order).
    const brand = el.shadowRoot!.querySelector('.al-c-side-nav__brand') as HTMLElement;
    expect(getComputedStyle(brand).display).toBe('none');
  });

  it('toggles from the collapse button and reports both directions', async () => {
    await page.viewport(...DESKTOP);
    const el = await mount({ hasCollapseButton: true });
    const seen: string[] = [];
    el.addEventListener('onSideNavCollapse', (e) => seen.push(`collapse:${(e as CustomEvent).detail.collapsed}`));
    el.addEventListener('onSideNavExpand', (e) => seen.push(`expand:${(e as CustomEvent).detail.collapsed}`));
    const selects: unknown[] = [];
    el.addEventListener('onSideNavItemSelect', (e) => selects.push((e as CustomEvent).detail.value));

    const toggle = el.shadowRoot!.querySelector('.al-c-side-nav__collapse al-side-nav-item') as ALSideNavItem;
    expect(toggle.labelText).toBe('Collapse navigation');
    await userEvent.click(control(toggle));
    await settle(el);
    expect(el.isCollapsed).toBe(true);
    expect(toggle.labelText).toBe('Expand navigation');

    await userEvent.click(control(toggle));
    await settle(el);
    expect(el.isCollapsed).toBe(false);
    expect(seen).toEqual(['collapse:true', 'expand:false']);
    expect(selects, 'the internal toggle must not leak an item-select event').toEqual([]);
  });

  it('does not fire a collapse event for the initial state', async () => {
    await page.viewport(...DESKTOP);
    const seen: string[] = [];
    const listener = (e: Event) => seen.push(e.type);
    document.addEventListener('onSideNavCollapse', listener);
    try {
      await mount({ isCollapsed: true });
      expect(seen).toEqual([]);
    } finally {
      document.removeEventListener('onSideNavCollapse', listener);
    }
  });

  it('shows the label chip on hover and dismisses it on Escape (WCAG 1.4.13)', async () => {
    await page.viewport(...DESKTOP);
    const el = await mount({ isCollapsed: true });
    const products = el.querySelectorAll<ALSideNavItem>('al-side-nav-item')[1];
    await userEvent.hover(control(products));
    await settle(el);
    const tooltip = products.shadowRoot!.querySelector('.al-c-side-nav-item__tooltip') as HTMLElement;
    expect(tooltip.getAttribute('aria-hidden')).toBe('true');
    expect(tooltip.matches(':popover-open')).toBe(true);
    expect(tooltip.textContent!.trim()).toBe('Products');
    // Beside the item, not on top of it.
    expect(tooltip.getBoundingClientRect().left).toBeGreaterThanOrEqual(Math.floor(control(products).getBoundingClientRect().right));

    await userEvent.keyboard('{Escape}');
    await settle(el);
    expect(tooltip.matches(':popover-open')).toBe(false);
  });
});

describe('al-side-nav — off-canvas (below lg)', () => {
  it('shows only a menu button, with the panel hidden, inert and out of the a11y tree', async () => {
    await page.viewport(...MOBILE);
    const el = await mount();
    expect(getComputedStyle(bar(el)).display).toBe('flex');
    expect(builtInTrigger(el).getAttribute('aria-label')).toBe('Open navigation');
    expect(builtInTrigger(el).getAttribute('aria-expanded')).toBe('false');
    expect(panel(el).hasAttribute('inert')).toBe(true);
    expect(getComputedStyle(panel(el)).visibility).toBe('hidden');
  });

  it('opens as a modal dialog: focus moves to the current item, the page goes inert, scroll locks', async () => {
    await page.viewport(...MOBILE);
    const outside = document.createElement('button');
    outside.textContent = 'Outside';
    document.body.append(outside);
    try {
      const el = await mount();
      const events: string[] = [];
      el.addEventListener('onSideNavOpen', () => events.push('open'));

      await userEvent.click(builtInTrigger(el));
      await settle(el);

      expect(el.isActive).toBe(true);
      expect(panel(el).getAttribute('role')).toBe('dialog');
      expect(panel(el).getAttribute('aria-modal')).toBe('true');
      expect(panel(el).getAttribute('aria-label')).toBe('Primary');
      expect(panel(el).hasAttribute('inert')).toBe(false);
      expect(builtInTrigger(el).getAttribute('aria-expanded')).toBe('true');
      expect(outside.hasAttribute('inert'), 'the rest of the page is inert').toBe(true);
      expect(document.body.style.overflow).toBe('hidden');
      expect(events).toEqual(['open']);

      const products = el.querySelectorAll('al-side-nav-item')[1];
      expect(deepActive(), 'focus lands on the current page').toBe(control(products));
    } finally {
      outside.remove();
    }
  });

  it('takes presses on the page again the moment it closes, while the backdrop still fades', async () => {
    await page.viewport(...MOBILE);
    const el = await mount();
    await userEvent.click(builtInTrigger(el));
    await settle(el);
    const backdrop = el.shadowRoot!.querySelector('.al-c-side-nav__backdrop') as HTMLElement;
    expect(getComputedStyle(backdrop).pointerEvents).toBe('auto');

    // A long fade, so the check below runs mid-fade however slow the machine is.
    el.style.setProperty('--al-theme-animation-duration-role-slow', '10s');
    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    // Mid-fade: the backdrop is still painted over the page (its visibility waits for the fade).
    expect(getComputedStyle(backdrop).visibility).toBe('visible');
    expect(getComputedStyle(backdrop).pointerEvents).toBe('none');
    const box = builtInTrigger(el).getBoundingClientRect();
    const hit = el.shadowRoot!.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    expect(hit?.closest('.al-c-side-nav__trigger-button'), 'a press on the menu button reaches it').not.toBeNull();
  });

  it('closes on Escape and returns focus to the menu button', async () => {
    await page.viewport(...MOBILE);
    const el = await mount();
    const events: string[] = [];
    el.addEventListener('onSideNavClose', () => events.push('close'));
    await userEvent.click(builtInTrigger(el));
    await settle(el);

    await userEvent.keyboard('{Escape}');
    await settle(el);
    expect(el.isActive).toBe(false);
    expect(panel(el).hasAttribute('inert')).toBe(true);
    expect(document.body.style.overflow).toBe('');
    expect(deepActive()).toBe(builtInTrigger(el));
    expect(events).toEqual(['close']);
  });

  it('closes from the close button, and when an item is chosen', async () => {
    await page.viewport(...MOBILE);
    const el = await mount();
    await userEvent.click(builtInTrigger(el));
    await settle(el);
    const close = el.shadowRoot!.querySelector('.al-c-side-nav__close')!.shadowRoot!.querySelector('button') as HTMLElement;
    expect(close.getAttribute('aria-label')).toBe('Close navigation');
    await userEvent.click(close);
    await settle(el);
    expect(el.isActive).toBe(false);

    await userEvent.click(builtInTrigger(el));
    await settle(el);
    const selected: string[] = [];
    el.addEventListener('onSideNavItemSelect', (e) => selected.push((e as CustomEvent).detail.value));
    const reports = el.querySelectorAll('al-side-nav-item')[2];
    await userEvent.click(control(reports));
    await settle(el);
    expect(selected).toEqual(['reports']);
    expect(el.isActive).toBe(false);
  });

  it('closes on a press outside the panel', async () => {
    await page.viewport(...MOBILE);
    const el = await mount();
    await userEvent.click(builtInTrigger(el));
    await settle(el);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    await settle(el);
    expect(el.isActive).toBe(false);
  });

  it('returns focus to the menu button after a real press on the backdrop (WCAG 2.4.3)', async () => {
    // A synthetic pointerdown has no default action. A real press also sends a mousedown, whose
    // default action focuses what was pressed: the non-focusable backdrop, i.e. <body>.
    await page.viewport(...MOBILE);
    const el = await mount();
    const events: string[] = [];
    el.addEventListener('onSideNavClose', () => events.push('close'));
    await userEvent.click(builtInTrigger(el));
    await settle(el);
    const backdrop = el.shadowRoot!.querySelector('.al-c-side-nav__backdrop') as HTMLElement;
    const box = backdrop.getBoundingClientRect();
    // Well clear of the panel, which covers the start of the viewport.
    await userEvent.click(backdrop, { position: { x: box.width - 40, y: box.height / 2 } } as any);
    await settle(el);
    expect(el.isActive).toBe(false);
    expect(events).toEqual(['close']);
    expect(deepActive(), 'focus is back on the menu button, not on <body>').toBe(builtInTrigger(el));
  });

  it('traps Tab inside the open panel, visiting every control once in order and wrapping', async () => {
    await page.viewport(...MOBILE);
    const el = await mount();
    await userEvent.click(builtInTrigger(el));
    await settle(el);
    const items = Array.from(el.querySelectorAll('al-side-nav-item'));
    const close = el.shadowRoot!.querySelector('.al-c-side-nav__close')!.shadowRoot!.querySelector('button')!;
    const name = (node: Element | null) => {
      if (node === close) return 'close';
      if (node === el.querySelector('a[slot="header"]')) return 'brand';
      const item = items.find((i) => control(i) === node);
      return item ? (item.getAttribute('value') as string) : `outside:${node?.localName}`;
    };
    // Panel order: the brand and the close button in the header, then the items, then the footer.
    const order = ['brand', 'close', 'overview', 'products', 'reports', 'settings'];
    // Focus opens on the current item, Products.
    expect(name(deepActive())).toBe('products');

    const forward: string[] = [];
    for (let i = 0; i < order.length; i++) {
      await userEvent.keyboard('{Tab}');
      forward.push(name(deepActive()));
    }
    // Each control once, in DOM order, wrapping from the last (Settings) to the first (the brand),
    // back to where it started. A trap that pins focus, or skips a slot, fails here.
    expect(forward).toEqual(['reports', 'settings', 'brand', 'close', 'overview', 'products']);

    const backward: string[] = [];
    for (let i = 0; i < order.length; i++) {
      await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
      backward.push(name(deepActive()));
    }
    expect(backward).toEqual(['overview', 'close', 'brand', 'settings', 'reports', 'products']);
    expect(deepActive(), 'and never on the menu button behind the panel').not.toBe(builtInTrigger(el));
  });

  it('closes when the viewport grows to lg', async () => {
    await page.viewport(...MOBILE);
    const el = await mount();
    const events: string[] = [];
    el.addEventListener('onSideNavClose', () => events.push('close'));
    el.open();
    await settle(el);
    expect(el.isActive).toBe(true);

    const products = el.querySelectorAll('al-side-nav-item')[1];
    expect(deepActive()).toBe(control(products));

    await page.viewport(...DESKTOP);
    await tick(100);
    await settle(el);
    expect(el.isActive).toBe(false);
    expect(panel(el).hasAttribute('role')).toBe(false);
    expect(events).toEqual(['close']);
    // The hidden menu button cannot take focus, so it stays on the item, now in the docked nav.
    expect(deepActive()).toBe(control(products));
  });

  it('gives a slotted al-button trigger isExpanded instead of a second tab stop', async () => {
    await page.viewport(...MOBILE);
    const el = await fixture<ALSideNav>(html`
      <al-side-nav>
        <al-button slot="trigger" variant="tertiary">Menu</al-button>
        <al-side-nav-item href="#overview">Overview</al-side-nav-item>
      </al-side-nav>
    `);
    await settle(el);
    await new Promise((r) => requestAnimationFrame(r));
    await settle(el);
    expect(bar(el).hasAttribute('tabindex')).toBe(false);
    const trigger = el.querySelector('al-button') as any;
    const button = trigger.shadowRoot.querySelector('button') as HTMLButtonElement;
    await userEvent.click(button);
    await settle(el);
    expect(el.isActive).toBe(true);
    expect(trigger.isExpanded).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('makes a non-focusable trigger keyboard-operable through the wrapper (WCAG 2.1.1)', async () => {
    await page.viewport(...MOBILE);
    const el = await fixture<ALSideNav>(html`
      <al-side-nav>
        <span slot="trigger">Menu</span>
        <al-side-nav-item href="#overview">Overview</al-side-nav-item>
      </al-side-nav>
    `);
    await settle(el);
    await new Promise((r) => requestAnimationFrame(r));
    await settle(el);
    expect(bar(el).getAttribute('role')).toBe('button');
    expect(bar(el).getAttribute('tabindex')).toBe('0');
    // Named by its visible text (WCAG 2.5.3), not overridden by openButtonText.
    expect(bar(el).hasAttribute('aria-label')).toBe(false);
    bar(el).focus();
    await userEvent.keyboard('{Enter}');
    await settle(el);
    expect(el.isActive).toBe(true);
    expect(bar(el).getAttribute('aria-expanded')).toBe('true');
  });

  it('names a text-less, non-focusable trigger with openButtonText', async () => {
    await page.viewport(...MOBILE);
    const el = await fixture<ALSideNav>(html`
      <al-side-nav openButtonText="Show menu">
        <al-icon slot="trigger" name="list"></al-icon>
        <al-side-nav-item href="#overview">Overview</al-side-nav-item>
      </al-side-nav>
    `);
    await settle(el);
    await new Promise((r) => requestAnimationFrame(r));
    await settle(el);
    expect(bar(el).getAttribute('role')).toBe('button');
    expect(bar(el).getAttribute('aria-label')).toBe('Show menu');
  });

  it('never leaves the page inert or scroll-locked when removed while open', async () => {
    await page.viewport(...MOBILE);
    const outside = document.createElement('div');
    document.body.append(outside);
    try {
      const el = await mount();
      el.open();
      await settle(el);
      expect(outside.hasAttribute('inert')).toBe(true);
      el.remove();
      expect(outside.hasAttribute('inert')).toBe(false);
      expect(document.body.style.overflow).toBe('');
    } finally {
      outside.remove();
    }
  });

  it('closes, and says so, when moved in the DOM while open, and opens again normally', async () => {
    await page.viewport(...MOBILE);
    const outside = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(outside, second);
    try {
      const el = await mount();
      const events: string[] = [];
      el.addEventListener('onSideNavOpen', () => events.push('open'));
      el.addEventListener('onSideNavClose', () => events.push('close'));
      el.open();
      await settle(el);
      expect(outside.hasAttribute('inert')).toBe(true);

      // A framework reordering its children, or a page moving the nav.
      second.append(el);
      await settle(el);
      expect(el.isActive, 'no open dialog left over a live page').toBe(false);
      expect(panel(el).hasAttribute('inert')).toBe(true);
      expect(outside.hasAttribute('inert')).toBe(false);
      expect(document.body.style.overflow).toBe('');
      expect(events, 'the open is matched by a close').toEqual(['open', 'close']);

      // Back in the page it works as before: the side effects follow a new open.
      el.open();
      await settle(el);
      expect(el.isActive).toBe(true);
      expect(outside.hasAttribute('inert')).toBe(true);
      expect(document.body.style.overflow).toBe('hidden');
      el.close();
      await settle(el);
      expect(events).toEqual(['open', 'close', 'open', 'close']);
      expect(outside.hasAttribute('inert')).toBe(false);
    } finally {
      outside.remove();
      second.remove();
    }
  });
});
