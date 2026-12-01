import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it } from 'vitest';
import { overrideTopLayerSupport } from '../../controllers/top-layer';
import './search';
import '../list/list';
import '../list-item/list-item';
import type { ALSearch } from './search';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const fieldHost = (el: ALSearch) => el.shadowRoot!.querySelector('.al-c-search__input') as HTMLElement;
const field = (el: ALSearch) => fieldHost(el).shadowRoot!.querySelector('input') as HTMLInputElement;
const key = (el: ALSearch, code: string) =>
  field(el).dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, composed: true, cancelable: true }));

const type = async (el: ALSearch, text: string) => {
  field(el).value = text;
  field(el).dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await el.updateComplete;
};

const withResults = (attrs = '') => fixture<ALSearch>(html`
  <al-search label="Search inventory" buttonText=${attrs === 'button' ? 'Search' : ''}>
    <al-list>
      <al-list-item variant="static" value="EL-1042">USB-C dock</al-list-item>
      <al-list-item variant="static" value="AP-2210" isDisabled>Rain shell</al-list-item>
      <al-list-item variant="static">Cast-iron skillet</al-list-item>
    </al-list>
  </al-search>
`);

describe('al-search', () => {
  it('reports each keystroke through onSearchChange and opens the results', async () => {
    const el = await withResults();
    await el.updateComplete;
    const seen: unknown[] = [];
    el.addEventListener('onSearchChange', (e) => seen.push((e as CustomEvent).detail.value));
    await type(el, 'us');
    expect(seen).toEqual(['us']);
    expect(el.value).toBe('us');
    expect(el.isActiveDropdown).toBe(true);
  });

  it('fires onSearchSubmit from the Search button', async () => {
    // buttonText rendered a primary button with no click handler and no event,
    // so a consumer waited for a submit that never came.
    const el = await withResults('button');
    await el.updateComplete;
    await type(el, 'dock');
    const seen: unknown[] = [];
    el.addEventListener('onSearchSubmit', (e) => seen.push((e as CustomEvent).detail));
    const button = el.shadowRoot!.querySelector('.al-c-search__submit-button') as any;
    await button.updateComplete;
    button.shadowRoot.querySelector('button').click();
    await el.updateComplete;
    expect(seen).toEqual([{ value: 'dock' }]);
    expect(el.isActiveDropdown).toBe(false);
  });

  it('fires onSearchSubmit on Enter when no result is highlighted', async () => {
    const el = await withResults();
    await el.updateComplete;
    await type(el, 'skillet');
    const seen: unknown[] = [];
    el.addEventListener('onSearchSubmit', (e) => seen.push((e as CustomEvent).detail.value));
    key(el, 'Enter');
    expect(seen).toEqual(['skillet']);
  });

  it('moves the highlight with the arrow keys, skipping disabled results and wrapping', async () => {
    const el = await withResults();
    await el.updateComplete;
    await tick();
    await type(el, 'a');
    const [dock, shell, skillet] = [...el.querySelectorAll('al-list-item')];

    key(el, 'ArrowDown');
    expect(dock.getAttribute('aria-selected')).toBe('true');
    // aria-selected alone paints nothing on a display:contents item; isActive
    // carries the visible highlight.
    expect((dock as any).isActive, 'the highlight is visible').toBe(true);
    key(el, 'ArrowDown');
    expect((dock as any).isActive, 'the previous highlight is cleared').toBe(false);
    expect(skillet.getAttribute('aria-selected'), 'the disabled result is skipped').toBe('true');
    expect(shell.hasAttribute('aria-selected')).toBe(false);
    expect(dock.hasAttribute('aria-selected'), 'only one result is highlighted').toBe(false);
    key(el, 'ArrowDown');
    expect(dock.getAttribute('aria-selected'), 'wraps back to the first').toBe('true');
    key(el, 'ArrowUp');
    expect(skillet.getAttribute('aria-selected'), 'wraps back to the last').toBe('true');
  });

  it('does not throw on ArrowDown when there are no results', async () => {
    // An exception inside a keydown listener never reaches dispatchEvent's
    // caller; it is reported on window. `while (currentItem.isDisabled)` used
    // to throw here on an undefined first result.
    const el = await fixture<ALSearch>(html`<al-search label="Search"><al-list></al-list></al-search>`);
    await el.updateComplete;
    await type(el, 'zzz');
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => {
      errors.push(e.message);
      e.preventDefault();
    };
    window.addEventListener('error', onError);
    try {
      key(el, 'ArrowDown');
      await tick();
    } finally {
      window.removeEventListener('error', onError);
    }
    expect(errors).toEqual([]);
  });

  it('chooses the highlighted result on Enter: value, closed panel, onSearchSelect', async () => {
    const el = await withResults();
    await el.updateComplete;
    await type(el, 'dock');
    const seen: unknown[] = [];
    el.addEventListener('onSearchSelect', (e) => seen.push((e as CustomEvent).detail));
    el.addEventListener('onSearchSubmit', () => seen.push('submit'));
    key(el, 'ArrowDown');
    key(el, 'Enter');
    await el.updateComplete;
    expect(seen).toEqual([{ value: 'EL-1042', label: 'USB-C dock' }]);
    expect(el.value).toBe('EL-1042');
    expect(el.isActiveDropdown).toBe(false);
  });

  it('chooses a clicked result, using its text when it has no value', async () => {
    // Clicking a value-less suggestion used to close the panel and do nothing
    // else; clicking one with a value left the panel open and `value` stale.
    const el = await withResults();
    await el.updateComplete;
    await type(el, 'sk');
    const seen: unknown[] = [];
    el.addEventListener('onSearchSelect', (e) => seen.push((e as CustomEvent).detail));
    const skillet = el.querySelectorAll('al-list-item')[2] as any;
    await skillet.updateComplete;
    skillet.shadowRoot.querySelector('.al-c-list-item__link').click();
    await el.updateComplete;
    expect(seen).toEqual([{ value: 'Cast-iron skillet', label: 'Cast-iron skillet' }]);
    expect(el.value).toBe('Cast-iron skillet');
    expect(el.isActiveDropdown).toBe(false);
  });

  it('clears the field from the clear button and reports null', async () => {
    const el = await withResults();
    await el.updateComplete;
    await type(el, 'dock');
    const seen: unknown[] = [];
    el.addEventListener('onSearchChange', (e) => seen.push((e as CustomEvent).detail.value));
    el.clearSearch();
    await el.updateComplete;
    expect(seen).toEqual([null]);
    expect(el.value).toBe('');
    expect(el.isActiveDropdown).toBe(false);
  });

  it('gives the results list and each result listbox semantics', async () => {
    // setLists() used to stamp role="option" onto the <al-list> itself (the
    // only top-level slotted element), overwriting its role="listbox".
    const el = await withResults();
    await el.updateComplete;
    await tick(40);
    expect(el.querySelector('al-list')!.getAttribute('role')).toBe('listbox');
    for (const item of el.querySelectorAll('al-list-item')) {
      expect(item.getAttribute('role')).toBe('option');
      expect(item.id).toBeTruthy();
    }
  });

  it('names the results listbox after the field, unless it already has a name', async () => {
    // An open listbox without a name failed axe's aria-input-field-name.
    const el = await withResults();
    await el.updateComplete;
    await tick(40);
    expect(el.querySelector('al-list')!.getAttribute('aria-label')).toBe('Search inventory');

    const named = await fixture<ALSearch>(html`
      <al-search label="Search inventory"><al-list aria-label="Products"><al-list-item variant="static">USB-C dock</al-list-item></al-list></al-search>
    `);
    await named.updateComplete;
    await tick(40);
    expect(named.querySelector('al-list')!.getAttribute('aria-label')).toBe('Products');
  });

  it('does not write value="undefined" onto its slotted children', async () => {
    const el = await withResults();
    await el.updateComplete;
    el.requestUpdate();
    await el.updateComplete;
    expect(el.querySelector('al-list')!.hasAttribute('value')).toBe(false);
    expect(el.querySelectorAll('al-list-item')[2].hasAttribute('value')).toBe(false);
  });
});

/** The open results panel renders in the top layer (controllers/top-layer.ts; dashboards gap floating-clipped). */
describe('al-search in the top layer', () => {
  afterEach(() => overrideTopLayerSupport({}));

  const container = (el: ALSearch) => el.shadowRoot!.querySelector('.al-c-search__container')!.getBoundingClientRect();
  const panel = (el: ALSearch) => el.shadowRoot!.querySelector('.al-c-search__dropdown-panel') as HTMLElement;
  const results = (extra = '') => html`
    <al-list>
      <al-list-item variant="static" value="EL-1042">USB-C dock</al-list-item>
      <al-list-item variant="static" value="EL-1043">USB-C hub</al-list-item>
      <al-list-item variant="static" value="EL-1044">USB-C cable${extra}</al-list-item>
    </al-list>
  `;

  it('renders no box while closed', async () => {
    // It used to be a zero-height, invisible box that still took part in layout.
    const el = await withResults();
    await el.updateComplete;
    expect(getComputedStyle(panel(el)).display).toBe('none');
    expect(panel(el).matches(':popover-open')).toBe(false);
  });

  for (const mode of ['anchor positioning', 'measured fallback'] as const) {
    it(`escapes an overflow: hidden ancestor and sits under the field (${mode})`, async () => {
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      const box = await fixture<HTMLDivElement>(html`
        <div style="overflow: hidden; height: 96px; width: 320px; padding: 8px">
          <al-search label="Search products">${results()}</al-search>
        </div>
      `);
      const el = box.querySelector('al-search') as ALSearch;
      await el.updateComplete;
      await type(el, 'usb');
      await tick();

      const p = panel(el).getBoundingClientRect();
      const fieldBox = container(el);
      expect(panel(el).matches(':popover-open')).toBe(true);
      expect(Math.round(p.left)).toBe(Math.round(fieldBox.left));
      expect(Math.round(p.width)).toBe(Math.round(fieldBox.width));
      expect(p.top - fieldBox.bottom).toBeGreaterThanOrEqual(0);
      expect(p.top - fieldBox.bottom).toBeLessThan(8);
      expect(p.bottom).toBeGreaterThan(box.getBoundingClientRect().bottom + 40);
      const hit = document.elementFromPoint(p.left + 20, p.bottom - 20);
      expect(hit === el || el.contains(hit), 'the results are painted below the clipping box').toBe(true);

      key(el, 'Escape');
      await el.updateComplete;
      expect(panel(el).matches(':popover-open')).toBe(false);
      expect(getComputedStyle(panel(el)).display).toBe('none');
    });
  }

  it('with isDynamic, opens above the field when the panel would run past the end of the page', async () => {
    // The decision used to be made once, on first render, before any results existed, and it
    // measured the display: contents al-input host (always 0 x 0), so it never flipped.
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="padding-top: calc(100vh - 120px)"><al-search label="Search products" isDynamic>${results()}</al-search></div>
    `);
    const el = wrap.querySelector('al-search') as ALSearch;
    await el.updateComplete;
    await tick();
    expect(el.position, 'closed, there is no panel to measure').toBe('bottom');
    await type(el, 'usb');
    await tick();
    await el.updateComplete;
    expect(el.position, 'the field sits at the bottom of the page').toBe('top');
    expect(container(el).top - panel(el).getBoundingClientRect().bottom).toBeGreaterThan(0);
  });

  for (const mode of ['anchor positioning', 'measured fallback'] as const) {
    it(`without isDynamic, opens above the field at the end of a scrolled page (${mode})`, async () => {
      // A top-layer panel does not make the page longer: below the last field of a page scrolled to
      // its end, the results could never be scrolled into view (review 2026-11-29).
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      const vh = document.documentElement.clientHeight;
      const wrap = await fixture<HTMLDivElement>(html`
        <div><div style="height: ${vh * 2}px"></div><al-search label="Search products">${results()}</al-search></div>
      `);
      const el = wrap.querySelector('al-search') as ALSearch;
      await el.updateComplete;
      const scroller = document.scrollingElement!;
      scroller.scrollTop = scroller.scrollHeight;
      try {
        await tick();
        await type(el, 'usb');
        await tick();
        await el.updateComplete;
        await new Promise((r) => requestAnimationFrame(r));
        const p = panel(el).getBoundingClientRect();
        expect(p.height).toBeGreaterThan(40);
        expect(el.position, 'the public position is left as set').toBe('bottom');
        expect(p.bottom).toBeLessThanOrEqual(container(el).top);
        expect(p.bottom).toBeLessThanOrEqual(vh);
      } finally {
        scroller.scrollTop = 0;
      }
    });
  }

  it('with isDynamic, stays below the field when there is room', async () => {
    const wrap = await fixture<HTMLDivElement>(html`
      <div><al-search label="Search products" isDynamic>${results()}</al-search><div style="height: 600px"></div></div>
    `);
    const el = wrap.querySelector('al-search') as ALSearch;
    await el.updateComplete;
    await type(el, 'usb');
    await tick();
    await el.updateComplete;
    expect(el.position).toBe('bottom');
  });
});
