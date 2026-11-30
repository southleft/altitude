import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it } from 'vitest';
import { overrideTopLayerSupport } from '../../controllers/top-layer';
import './select';
import '../list-item/list-item';
import '../list/list';
import type { ALSelect } from './select';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const combobox = (el: ALSelect) => el.shadowRoot!.querySelector('.al-c-select__input') as HTMLElement;

const withOptions = () => fixture<ALSelect>(html`
  <al-select label="Fruit">
    <al-list-item>Apple</al-list-item>
    <al-list-item>Banana</al-list-item>
  </al-select>
`);

const withValues = (value?: string) => fixture<ALSelect>(html`
  <al-select label="Warehouse" value=${value ?? ''}>
    <al-list>
      <al-list-item value="aus">Austin</al-list-item>
      <al-list-item value="rno">Reno</al-list-item>
      <al-list-item value="cmh">Columbus</al-list-item>
    </al-list>
  </al-select>
`);

const option = (el: ALSelect, value: string) => el.querySelector(`al-list-item[value="${value}"]`) as HTMLElement;
const fieldHost = (el: ALSelect) => el.shadowRoot!.querySelector('.al-c-select__input') as HTMLElement;
const field = (el: ALSelect) => fieldHost(el).shadowRoot!.querySelector('input') as HTMLInputElement;

describe('al-select', () => {
  it('exposes combobox semantics on the field', async () => {
    // select.ts panelId documents why: before the a11y pass the select had no
    // role, no aria-expanded, no aria-haspopup — a screen reader announced
    // "edit text" and never mentioned a list.
    const el = await withOptions();
    await el.updateComplete;
    expect(combobox(el).getAttribute('role')).toBe('combobox');
    expect(combobox(el).getAttribute('aria-haspopup')).toBe('listbox');
    expect(combobox(el).getAttribute('aria-expanded')).toBe('false');
  });

  it('flips aria-expanded and points aria-controls at the panel that exists', async () => {
    const el = await withOptions();
    await el.updateComplete;
    // Closed: there is no panel, so aria-controls must NOT name one.
    expect(combobox(el).hasAttribute('aria-controls')).toBe(false);

    el.toggleActive();
    await el.updateComplete;
    expect(combobox(el).getAttribute('aria-expanded')).toBe('true');
    const controls = combobox(el).getAttribute('aria-controls');
    expect(controls).toBeTruthy();
    expect(
      el.shadowRoot!.querySelector(`[id="${controls}"]`),
      'aria-controls must resolve to the rendered dropdown panel'
    ).not.toBeNull();

    el.toggleActive();
    await el.updateComplete;
    expect(combobox(el).getAttribute('aria-expanded')).toBe('false');
    expect(combobox(el).hasAttribute('aria-controls')).toBe(false);
  });

  it('opens on click and reports open/close through its events', async () => {
    const el = await withOptions();
    await el.updateComplete;
    const seen: string[] = [];
    el.addEventListener('onSelectOpen', () => seen.push('open'));
    el.addEventListener('onSelectClose', () => seen.push('close'));

    combobox(el).click();
    await el.updateComplete;
    expect(el.isActiveDropdown).toBe(true);

    combobox(el).click();
    await el.updateComplete;
    expect(el.isActiveDropdown).toBe(false);
    expect(seen).toEqual(['open', 'close']);
  });

  it('opens with Enter and with Space from the keyboard', async () => {
    for (const code of ['Enter', 'Space']) {
      const el = await withOptions();
      await el.updateComplete;
      combobox(el).dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, composed: true }));
      await el.updateComplete;
      expect(el.isActiveDropdown, code).toBe(true);
    }
  });

  it('closes the open panel on Escape', async () => {
    const el = await withOptions();
    el.toggleActive();
    await el.updateComplete;
    const panel = el.shadowRoot!.querySelector('.al-c-select__panel')!;
    panel.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.isActiveDropdown).toBe(false);
  });

  it('closes when the user clicks outside it', async () => {
    const el = await withOptions();
    el.toggleActive();
    await el.updateComplete;
    document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.isActiveDropdown).toBe(false);
  });

  it('adopts the chosen option as its value and marks only that one active', async () => {
    // Options are picked through the bubbling `select` event an
    // <al-list-item> fires (select.ts handleOnSelect); value-less options
    // contribute their text.
    const el = await withOptions();
    await el.updateComplete;
    await tick();
    el.toggleActive();
    await el.updateComplete;

    const [apple, banana] = [...el.querySelectorAll('al-list-item')] as any[];
    (banana.shadowRoot.querySelector('.al-c-list-item__link') as HTMLElement).click();
    await el.updateComplete;

    expect(el.value).toBe('Banana');
    expect(banana.isActive).toBe(true);
    expect(apple.isActive).toBeFalsy();
  });

  it('holds the chosen option\'s VALUE and shows its text', async () => {
    // value used to be set to the option's textContent, while the bubbling
    // `select` event carried its value attribute — two different answers.
    const el = await withValues();
    await el.updateComplete;
    el.toggleActive();
    await el.updateComplete;
    await tick();
    (option(el, 'rno').shadowRoot!.querySelector('.al-c-list-item__link') as HTMLElement).click();
    await el.updateComplete;

    expect(el.value).toBe('rno');
    expect(el.selectedLabel).toBe('Reno');
    expect(field(el).value, 'the field displays the text, not the value').toBe('Reno');
  });

  it('preselects from a value attribute and displays that option\'s text', async () => {
    const el = await withValues('cmh');
    await el.updateComplete;
    await tick();
    expect(el.selectedLabel).toBe('Columbus');
    expect(field(el).value).toBe('Columbus');
    expect((option(el, 'cmh') as any).isActive).toBe(true);
    expect((option(el, 'aus') as any).isActive).toBeFalsy();
  });

  it('still accepts a legacy text value and normalises it to the option value', async () => {
    const el = await withValues('Austin');
    await el.updateComplete;
    await tick();
    await el.updateComplete;
    expect(el.value).toBe('aus');
    expect(field(el).value).toBe('Austin');
  });

  it('fires onSelectChange with the value and label when the user picks a different option', async () => {
    const el = await withValues('aus');
    await el.updateComplete;
    const seen: unknown[] = [];
    el.addEventListener('onSelectChange', (e) => seen.push((e as CustomEvent).detail));

    el.value = 'rno'; // programmatic: no event
    await el.updateComplete;
    expect(seen).toEqual([]);

    el.toggleActive();
    await el.updateComplete;
    await tick();
    (option(el, 'cmh').shadowRoot!.querySelector('.al-c-list-item__link') as HTMLElement).click();
    await el.updateComplete;
    expect(seen).toEqual([{ value: 'cmh', label: 'Columbus' }]);

    el.toggleActive();
    await el.updateComplete;
    await tick();
    (option(el, 'cmh').shadowRoot!.querySelector('.al-c-list-item__link') as HTMLElement).click();
    await el.updateComplete;
    expect(seen, 're-picking the same option is not a change').toHaveLength(1);
  });

  it('closes after a pick and returns focus to the field', async () => {
    const el = await withValues();
    el.toggleActive();
    await el.updateComplete;
    await tick();
    (option(el, 'aus').shadowRoot!.querySelector('.al-c-list-item__link') as HTMLElement).click();
    await el.updateComplete;
    await tick();
    expect(el.isActiveDropdown).toBe(false);
    expect(el.shadowRoot!.activeElement, 'focus lands back on the field').toBe(fieldHost(el));
  });

  it('returns focus to the field when Escape closes the panel', async () => {
    // The focused option is removed with the panel, so without this focus
    // fell back to <body> and a keyboard user lost their place.
    const el = await withValues();
    el.toggleActive();
    await el.updateComplete;
    await tick();
    const link = option(el, 'aus').shadowRoot!.querySelector('.al-c-list-item__link') as HTMLElement;
    link.focus();
    link.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, composed: true }));
    await el.updateComplete;
    await tick();
    expect(el.isActiveDropdown).toBe(false);
    expect(el.shadowRoot!.activeElement).toBe(fieldHost(el));
  });

  it('works for options added after the first render', async () => {
    // Click handlers used to be attached once, 1ms after firstUpdated.
    const el = await fixture<ALSelect>(html`<al-select label="Fruit"><al-list></al-list></al-select>`);
    await el.updateComplete;
    await tick();
    const late = document.createElement('al-list-item') as any;
    late.setAttribute('value', 'kiwi');
    late.textContent = 'Kiwi';
    el.querySelector('al-list')!.appendChild(late);
    await tick();
    el.toggleActive();
    await el.updateComplete;
    await tick();
    (late.shadowRoot.querySelector('.al-c-list-item__link') as HTMLElement).click();
    await el.updateComplete;
    expect(el.value).toBe('kiwi');
  });

  it('does not open while disabled', async () => {
    const el = await fixture<ALSelect>(html`<al-select label="Fruit" isDisabled><al-list-item>Apple</al-list-item></al-select>`);
    await el.updateComplete;
    el.toggleActive();
    await el.updateComplete;
    expect(el.isActiveDropdown).toBeFalsy();
  });

  it('filters the options from the hasSearch box', async () => {
    const el = await fixture<ALSelect>(html`
      <al-select label="Supplier" hasSearch>
        <al-list>
          <al-list-item value="acme">Acme Supply</al-list-item>
          <al-list-item value="nw">Northwind</al-list-item>
          <al-list-item value="glx">Globex</al-list-item>
        </al-list>
      </al-select>
    `);
    el.toggleActive();
    await el.updateComplete;
    await tick();
    const search = el.shadowRoot!.querySelector('.al-c-select__search')!;
    search.dispatchEvent(new CustomEvent('onSearchChange', { detail: { value: 'NOR' }, bubbles: true, composed: true }));
    await el.updateComplete;
    const shown = [...el.querySelectorAll('al-list-item')].filter((i) => (i as HTMLElement).style.display !== 'none');
    expect(shown.map((i) => i.textContent!.trim())).toEqual(['Northwind']);

    el.toggleActive(); // closing clears the filter
    await el.updateComplete;
    expect([...el.querySelectorAll('al-list-item')].every((i) => (i as HTMLElement).style.display !== 'none')).toBe(true);
  });

  it('picks the first remaining option on Enter in the filter box, without leaking search events', async () => {
    const el = await fixture<ALSelect>(html`
      <al-select label="Supplier" hasSearch>
        <al-list>
          <al-list-item value="acme">Acme Supply</al-list-item>
          <al-list-item value="nw">Northwind</al-list-item>
        </al-list>
      </al-select>
    `);
    const leaked: string[] = [];
    for (const name of ['onSearchChange', 'onSearchSubmit', 'onSearchSelect']) {
      el.addEventListener(name, () => leaked.push(name));
    }
    el.toggleActive();
    await el.updateComplete;
    await tick();
    const search = el.shadowRoot!.querySelector('.al-c-select__search') as any;
    await search.updateComplete;
    const input = search.shadowRoot.querySelector('.al-c-search__input').shadowRoot.querySelector('input') as HTMLInputElement;
    expect(search.shadowRoot.activeElement ?? null, 'opening a hasSearch select focuses its filter box').not.toBeNull();
    input.value = 'north';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await el.updateComplete;
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.value).toBe('nw');
    expect(el.isActiveDropdown).toBe(false);
    expect(leaked).toEqual([]);
  });

  it('moves between options with the arrow keys and wraps', async () => {
    const el = await withValues();
    el.toggleActive();
    await el.updateComplete;
    await tick();
    const links = ['aus', 'rno', 'cmh'].map(
      (v) => option(el, v).shadowRoot!.querySelector('.al-c-list-item__link') as HTMLElement
    );
    const active = () => (el.querySelector('al-list-item:focus-within') as HTMLElement | null)?.getAttribute('value');
    expect(active(), 'opening focuses the first option').toBe('aus');
    links[0].dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp', bubbles: true, composed: true }));
    expect(active()).toBe('cmh');
    links[2].dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', key: 'ArrowDown', bubbles: true, composed: true }));
    expect(active()).toBe('aus');
  });

  it('submits its value with a surrounding form', async () => {
    const form = await fixture<HTMLFormElement>(html`
      <form>
        <al-select label="Warehouse" name="warehouse" value="rno">
          <al-list-item value="aus">Austin</al-list-item>
          <al-list-item value="rno">Reno</al-list-item>
        </al-select>
      </form>
    `);
    const el = form.querySelector('al-select') as ALSelect;
    await el.updateComplete;
    expect(new FormData(form).get('warehouse')).toBe('rno');
  });

  it('submits under a name set as a property, as @lit/react sets it (review 2026-11-29)', async () => {
    const form = await fixture<HTMLFormElement>(html`
      <form>
        <al-select label="Warehouse" value="rno">
          <al-list-item value="aus">Austin</al-list-item>
          <al-list-item value="rno">Reno</al-list-item>
        </al-select>
      </form>
    `);
    const el = form.querySelector('al-select') as ALSelect;
    el.name = 'warehouse';
    await el.updateComplete;
    expect(el.getAttribute('name')).toBe('warehouse');
    expect([...new FormData(form)]).toEqual([['warehouse', 'rno']]);
  });

  it('submits nothing while disabled, and its value again once enabled', async () => {
    const form = await fixture<HTMLFormElement>(html`
      <form>
        <al-select label="Warehouse" name="warehouse" value="rno" isDisabled>
          <al-list-item value="aus">Austin</al-list-item>
          <al-list-item value="rno">Reno</al-list-item>
        </al-select>
      </form>
    `);
    const el = form.querySelector('al-select') as ALSelect;
    await el.updateComplete;
    expect([...new FormData(form)], 'disabled in markup').toEqual([]);
    el.isDisabled = false;
    await el.updateComplete;
    expect([...new FormData(form)]).toEqual([['warehouse', 'rno']]);
    el.isDisabled = true;
    await el.updateComplete;
    expect([...new FormData(form)], 'disabled later').toEqual([]);
  });

  it('leaves the native title attribute alone', async () => {
    // A `title` Lit property used to shadow HTMLElement.title and was never
    // rendered, so `el.title = "…"` set no tooltip.
    const el = await withOptions();
    el.title = 'Pick a fruit';
    expect(el.getAttribute('title')).toBe('Pick a fruit');
  });

  it('does not stamp role="option" onto the consumer-supplied list items', async () => {
    // Deliberate: the options render their own <button>, so an `option` role
    // would nest an interactive control inside an interactive role.
    // select.ts panelId records the decision; this keeps it from drifting back.
    const el = await withOptions();
    el.toggleActive();
    await el.updateComplete;
    for (const item of el.querySelectorAll('al-list-item')) {
      expect(item.getAttribute('role')).toBeNull();
    }
  });
});

/**
 * The open panel renders in the top layer (controllers/top-layer.ts): dashboards gap
 * floating-clipped measured an open select in an al-card cut off at the card's bottom edge, with
 * the page underneath taking the clicks meant for the lower options.
 */
describe('al-select in the top layer', () => {
  afterEach(() => overrideTopLayerSupport({}));

  const container = (el: ALSelect) => el.shadowRoot!.querySelector('.al-c-select__container')!.getBoundingClientRect();
  const panel = (el: ALSelect) => el.shadowRoot!.querySelector('.al-c-select__panel') as HTMLElement | null;
  const paintedAt = (el: Element, x: number, y: number) => {
    const hit = document.elementFromPoint(x, y);
    return !!hit && (hit === el || el.contains(hit));
  };
  const inClipBox = () =>
    fixture<HTMLDivElement>(html`
      <div style="overflow: hidden; height: 96px; width: 320px; padding: 8px">
        <al-select label="Order type">
          <al-list>
            <al-list-item value="market">Market</al-list-item>
            <al-list-item value="limit">Limit</al-list-item>
            <al-list-item value="stop">Stop</al-list-item>
            <al-list-item value="stop-limit">Stop limit</al-list-item>
          </al-list>
        </al-select>
      </div>
    `);

  for (const mode of ['anchor positioning', 'measured fallback'] as const) {
    it(`escapes an overflow: hidden ancestor and sits under the field, as wide as it (${mode})`, async () => {
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      const box = await inClipBox();
      const el = box.querySelector('al-select') as ALSelect;
      await el.updateComplete;
      el.toggleActive();
      await el.updateComplete;
      await tick();

      const p = panel(el)!.getBoundingClientRect();
      const field = container(el);
      const clip = box.getBoundingClientRect();
      expect(panel(el)!.matches(':popover-open')).toBe(true);
      expect(Math.round(p.left)).toBe(Math.round(field.left));
      expect(Math.round(p.width)).toBe(Math.round(field.width));
      expect(p.top - field.bottom, 'the xxxs gap under the field').toBeGreaterThanOrEqual(0);
      expect(p.top - field.bottom).toBeLessThan(8);
      expect(p.bottom, 'the four options reach past the clipping box').toBeGreaterThan(clip.bottom + 40);
      expect(paintedAt(el, p.left + 20, p.bottom - 10), 'the last option is painted, not the page under it').toBe(true);
    });
  }

  it('is clipped without the Popover API, which is what the top layer fixes', async () => {
    overrideTopLayerSupport({ popover: false });
    const box = await inClipBox();
    const el = box.querySelector('al-select') as ALSelect;
    await el.updateComplete;
    el.toggleActive();
    await el.updateComplete;
    await tick();
    const p = panel(el)!.getBoundingClientRect();
    expect(panel(el)!.hasAttribute('popover')).toBe(false);
    expect(paintedAt(el, p.left + 20, p.bottom - 10)).toBe(false);
  });

  it('opens above the field with align="top"', async () => {
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="padding-top: 320px">
        <al-select label="Order type" align="top">
          <al-list-item value="market">Market</al-list-item>
          <al-list-item value="limit">Limit</al-list-item>
        </al-select>
      </div>
    `);
    const el = wrap.querySelector('al-select') as ALSelect;
    await el.updateComplete;
    el.toggleActive();
    await el.updateComplete;
    const gap = container(el).top - panel(el)!.getBoundingClientRect().bottom;
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(16);
  });

  it('anchors each select to its own field', async () => {
    // Anchor names are per instance: if two selects shared one, both panels would sit under the
    // last field.
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="display: flex; gap: 40px">
        <al-select label="From"><al-list-item>Austin</al-list-item></al-select>
        <al-select label="To"><al-list-item>Reno</al-list-item></al-select>
      </div>
    `);
    const [a, b] = [...wrap.querySelectorAll('al-select')] as ALSelect[];
    a.isActiveDropdown = true;
    b.isActiveDropdown = true;
    await a.updateComplete;
    await b.updateComplete;
    expect(Math.round(panel(a)!.getBoundingClientRect().left)).toBe(Math.round(container(a).left));
    expect(Math.round(panel(b)!.getBoundingClientRect().left)).toBe(Math.round(container(b).left));
    expect(container(a).left).not.toBe(container(b).left);
  });

  it('keeps the keyboard path: ArrowDown focuses an option in the panel, Escape returns to the field', async () => {
    const box = await inClipBox();
    const el = box.querySelector('al-select') as ALSelect;
    await el.updateComplete;
    field(el).focus();
    field(el).dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true, composed: true, cancelable: true }));
    await el.updateComplete;
    await tick();
    expect(panel(el)!.matches(':popover-open')).toBe(true);
    const focused = el.querySelector('al-list-item[value="market"]')!.shadowRoot!.activeElement;
    expect(focused, 'the first option has focus inside the top-layer panel').not.toBeNull();

    (focused as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, composed: true, cancelable: true }));
    await el.updateComplete;
    expect(panel(el)).toBeNull();
    expect(fieldHost(el).shadowRoot!.activeElement).toBe(field(el));
  });
});
