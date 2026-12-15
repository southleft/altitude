import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../badge/badge';
import './table';
import type { ALTable } from './table';
import type { ALTableColumn, ALTableRow } from './table.model';

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'status', label: 'Status' }
];

/** The inventory table of the dashboards audit, expressed as JSON only (no DOM nodes, no script). */
// Stock level: higher is better (optimum = capacity, above `high`), so under the reorder point
// (`low`) is danger, between it and the target (`high`) a warning, above the target success.
const inventoryColumns: ALTableColumn[] = [
  { key: 'product', label: 'Product', isSortable: true, cellType: 'link', hrefKey: 'url' },
  { key: 'onHand', label: 'On hand', isSortable: true, isNumeric: true },
  {
    key: 'onHand',
    label: 'Stock level',
    cellType: 'meter',
    maxKey: 'capacity',
    lowKey: 'reorderPoint',
    highKey: 'target',
    optimumKey: 'capacity',
    valueTextKey: 'levelText',
    width: '9rem'
  },
  { key: 'statusText', label: 'Status', cellType: 'badge', statusKey: 'status' },
  { key: 'value', label: 'Stock value', isSortable: true, cellType: 'numeric' }
];

const inventoryRows: ALTableRow[] = [
  { sku: 'EL-1042', product: 'USB-C dock', url: '/products/EL-1042', onHand: 8, capacity: 40, reorderPoint: 10, target: 20, levelText: '8 of 40', statusText: 'Low stock', status: 'warning', value: '$512.00' },
  { sku: 'HG-1190', product: 'Linen duvet, queen', url: '/products/HG-1190', onHand: 31, capacity: 120, reorderPoint: 30, target: 60, levelText: '31 of 120', statusText: 'Low stock', status: 'warning', value: '$1,798.00' },
  { sku: 'HG-0311', product: 'Cast-iron skillet', url: '/products/HG-0311', onHand: 1184, capacity: 1290, reorderPoint: 150, target: 300, levelText: '1,184 of 1,290', statusText: 'In stock', status: 'success', value: '$21,548.80' }
];

/** The positions table: P/L as al-delta, a 30-day sparkline. */
const positionColumns: ALTableColumn[] = [
  { key: 'symbol', label: 'Symbol', cellType: 'link', hrefKey: 'url' },
  { key: 'qty', label: 'Qty', cellType: 'numeric' },
  { key: 'dayPl', label: 'Day P/L', cellType: 'delta', trendKey: 'dayTrend' },
  { key: 'closes', label: '30 days', cellType: 'sparkline', trendKey: 'dayTrend', width: '7rem' }
];

const positionRows: ALTableRow[] = [
  { symbol: 'AAPL', url: '/symbols/AAPL', qty: '120', dayPl: '+$277.20', dayTrend: 'up', closes: [186.1, 187.4, 188.2, 189.42] },
  { symbol: 'MSFT', url: '/symbols/MSFT', qty: '60', dayPl: '−$67.20', dayTrend: 'down', closes: [415.2, 413.9, 412.3, 411.07] }
];

const shadow = (el: Element) => el.shadowRoot!;
const headers = (el: ALTable) => [...shadow(el).querySelectorAll('thead th')] as HTMLTableCellElement[];
const bodyRows = (el: ALTable) => [...shadow(el).querySelectorAll('tbody tr')] as HTMLTableRowElement[];
/** Every cell of a body row, data cells and row headers alike, in order. */
const cellsOf = (row: HTMLTableRowElement) => [...row.children] as HTMLTableCellElement[];

/** Let the cell components (badge, delta, meter, sparkline, link, checkbox) finish rendering. */
async function settle(el: ALTable) {
  await el.updateComplete;
  const nested = [...shadow(el).querySelectorAll('*')].filter((n) => (n as any).updateComplete) as any[];
  await Promise.all(nested.map((n) => n.updateComplete));
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

async function axeViolations(el: Element) {
  const results = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
  });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** The accessible text a checkbox exposes: its slotted label. */
const checkboxNames = (el: ALTable) =>
  [...shadow(el).querySelectorAll('[class*="select-cell"] > *')].map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim());

afterEach(() => {
  vi.restoreAllMocks();
});

describe('al-table (data-driven mode)', () => {
  it('pads header cells with the same inline/block padding as body cells', async () => {
    // Header cells used to declare `padding: 0` (the sort button carries its
    // own padding), so a NON-sortable header label sat flush against the cell
    // edge while the body cells beneath it were inset.
    const el = await fixture<ALTable>(html`
      <al-table caption="People" .columns=${columns} .data=${[{ id: '1', name: 'Ada', status: 'Active' }]}></al-table>
    `);
    await el.updateComplete;

    const th = el.shadowRoot!.querySelector('th')!;
    const td = el.shadowRoot!.querySelector('td')!;
    const thCs = getComputedStyle(th);
    const tdCs = getComputedStyle(td);

    expect(parseFloat(tdCs.paddingInlineStart)).toBeGreaterThan(0);
    expect(thCs.paddingInlineStart).toBe(tdCs.paddingInlineStart);
    expect(thCs.paddingInlineEnd).toBe(tdCs.paddingInlineEnd);
    expect(thCs.paddingBlockStart).toBe(tdCs.paddingBlockStart);
    expect(thCs.paddingBlockEnd).toBe(tdCs.paddingBlockEnd);
  });

  it('aligns a sortable header label with the body cells (padding lives on the button)', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="People"
        .columns=${[{ key: 'name', label: 'Name', isSortable: true }]}
        .data=${[{ id: '1', name: 'Ada' }]}
      ></al-table>
    `);
    await el.updateComplete;

    const th = el.shadowRoot!.querySelector('th')!;
    const button = th.querySelector('button')!;
    const td = el.shadowRoot!.querySelector('td')!;

    // The button fills the cell so the whole header is the click target; the
    // label's inset therefore comes from the button, not the cell.
    expect(getComputedStyle(th).paddingInlineStart).toBe('0px');
    expect(getComputedStyle(button).paddingInlineStart).toBe(getComputedStyle(td).paddingInlineStart);
    expect(button.getBoundingClientRect().left).toBe(th.getBoundingClientRect().left);
  });

  it('renders a DOM node supplied as a cell value', async () => {
    // Lets a consumer put a badge (or any element) in a cell without dropping
    // to the unstyled slotted mode.
    const badge = document.createElement('al-badge');
    badge.textContent = 'Active';

    const el = await fixture<ALTable>(html`
      <al-table caption="People" .columns=${columns} .data=${[{ id: '1', name: 'Ada', status: badge }]}></al-table>
    `);
    await el.updateComplete;

    const cells = el.shadowRoot!.querySelectorAll('tbody td');
    expect(cells[0].textContent!.trim()).toBe('Ada');
    expect(cells[1].querySelector('al-badge')).toBe(badge);
    expect(cells[1].textContent).not.toContain('[object');
  });
});

describe('al-table numeric columns', () => {
  it('wraps the cells of an isWrapping column and keeps every other column on one line', async () => {
    const description = 'A long description that must wrap onto several lines rather than widen the table past its container.';
    const el = await fixture<ALTable>(html`
      <div style="inline-size: 320px">
        <al-table
          caption="Props"
          .columns=${[
            { key: 'name', label: 'Prop' },
            { key: 'description', label: 'Description', isWrapping: true }
          ]}
          .data=${[{ id: 'a', name: 'isDisabled', description }]}
        ></al-table>
      </div>
    `).then((wrap) => wrap.querySelector('al-table') as ALTable);
    await settle(el);

    const [name, prose] = cellsOf(bodyRows(el)[0]);
    expect(getComputedStyle(prose).whiteSpace).toBe('normal');
    expect(getComputedStyle(name).whiteSpace).toBe('nowrap');
    // Wrapped, measured: the prose cell is taller than one line of its own text.
    expect(prose.getBoundingClientRect().height).toBeGreaterThan(parseFloat(getComputedStyle(prose).lineHeight) * 2);
  });

  it('end-aligns the header and cells of an isNumeric column and sets tabular figures', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Stock"
        .columns=${[
          { key: 'product', label: 'Product' },
          { key: 'onHand', label: 'On hand', isNumeric: true }
        ]}
        .data=${[
          { id: 'a', product: 'Dock', onHand: '111,111' },
          { id: 'b', product: 'Skillet', onHand: '000,000' }
        ]}
      ></al-table>
    `);
    await settle(el);

    const [productHead, numericHead] = headers(el);
    const [first, second] = bodyRows(el).map((row) => cellsOf(row)[1]);
    expect(getComputedStyle(numericHead).textAlign).toBe('end');
    expect(getComputedStyle(first).textAlign).toBe('end');
    expect(getComputedStyle(first).fontVariantNumeric).toBe('tabular-nums');
    expect(getComputedStyle(productHead).textAlign).toBe('start');
    expect(getComputedStyle(cellsOf(bodyRows(el)[0])[0]).fontVariantNumeric).toBe('normal');

    // Tabular figures, measured: "111,111" and "000,000" are the same width, so the digits
    // line up down the column (proportional 1s are much narrower than 0s). Measured in the
    // brand face, which loads asynchronously: before it arrives the fallback face is measured.
    await document.fonts.load('400 14px "Public Sans"');
    await document.fonts.ready;
    const widthOf = (cell: HTMLElement) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return range.getBoundingClientRect().width;
    };
    expect(Math.abs(widthOf(first) - widthOf(second))).toBeLessThan(0.5);
    // The control: the same two strings in proportional figures differ visibly.
    first.style.fontVariantNumeric = 'normal';
    second.style.fontVariantNumeric = 'normal';
    expect(Math.abs(widthOf(first) - widthOf(second))).toBeGreaterThan(2);
    first.style.fontVariantNumeric = '';
    second.style.fontVariantNumeric = '';
    // ...and both end at the same x.
    const endOf = (cell: HTMLElement) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return range.getBoundingClientRect().right;
    };
    expect(Math.abs(endOf(first) - endOf(second))).toBeLessThan(0.5);
  });

  it('puts a sortable numeric header label flush with the digits below it, caret first', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Stock"
        .columns=${[{ key: 'onHand', label: 'On hand', isSortable: true, isNumeric: true }]}
        .data=${[{ id: 'a', onHand: '1,184' }]}
      ></al-table>
    `);
    await settle(el);

    const button = headers(el)[0].querySelector('button')!;
    const label = button.querySelector('span')!;
    const icon = button.querySelector('.al-c-table__sort-icon')!;
    const cell = cellsOf(bodyRows(el)[0])[0];
    const range = document.createRange();
    range.selectNodeContents(cell);

    expect(getComputedStyle(button).flexDirection).toBe('row-reverse');
    // The label ends where the cell's digits end (both inside the same end padding).
    expect(Math.abs(label.getBoundingClientRect().right - range.getBoundingClientRect().right)).toBeLessThan(1);
    // The caret sits before the label.
    expect(icon.getBoundingClientRect().right).toBeLessThanOrEqual(label.getBoundingClientRect().left + 0.5);
  });

  it('defaults numeric and delta cells to numeric presentation, and lets isNumeric or align override it', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Mixed"
        .columns=${[
          { key: 'a', label: 'A', cellType: 'numeric' },
          { key: 'b', label: 'B', cellType: 'delta', trendKey: 't' },
          { key: 'c', label: 'C', cellType: 'delta', isNumeric: false },
          { key: 'd', label: 'D', isNumeric: true, align: 'center' }
        ]}
        .data=${[{ id: '1', a: '12', b: '+1.0%', t: 'up', c: '+2.0%', d: '7' }]}
      ></al-table>
    `);
    await settle(el);

    const [a, b, c, d] = cellsOf(bodyRows(el)[0]).map((cell) => getComputedStyle(cell));
    expect([a.textAlign, a.fontVariantNumeric]).toEqual(['end', 'tabular-nums']);
    expect([b.textAlign, b.fontVariantNumeric]).toEqual(['end', 'tabular-nums']);
    expect([c.textAlign, c.fontVariantNumeric]).toEqual(['start', 'normal']);
    expect([d.textAlign, d.fontVariantNumeric]).toEqual(['center', 'tabular-nums']);
  });
});

describe('al-table cell types', () => {
  it('renders the inventory table — link, numeric, meter, badge — from JSON attributes alone', async () => {
    // Static markup, as SSR, a plain page, an agent or Code Connect would write it: no
    // property bindings, no DOM nodes, no script.
    const host = await fixture<HTMLDivElement>(html`<div style="inline-size: 900px"></div>`);
    host.innerHTML = `<al-table caption="Stock levels" rowKey="sku" rowLabelKey="product" isSelectable
      columns='${JSON.stringify(inventoryColumns)}' data='${JSON.stringify(inventoryRows)}'></al-table>`;
    const el = host.querySelector('al-table') as ALTable;
    await settle(el);

    const [dock] = bodyRows(el);
    const [, productCell, onHandCell, levelCell, statusCell, valueCell] = cellsOf(dock);

    // link: an al-link to row[hrefKey], text = the value
    const link = productCell.querySelector('al-link') as HTMLElement & { href: string };
    expect(link).toBeTruthy();
    expect(link.href).toBe('/products/EL-1042');
    expect(link.shadowRoot!.querySelector('a')!.getAttribute('href')).toBe('/products/EL-1042');
    expect(link.textContent!.trim()).toBe('USB-C dock');

    expect(onHandCell.textContent!.trim()).toBe('8');

    // meter: value from the cell, max/low/optimum from the row, named for the row
    const meter = levelCell.querySelector('al-meter')!;
    const gauge = meter.shadowRoot!.querySelector('[role="meter"]')!;
    expect(gauge.getAttribute('aria-valuenow')).toBe('8');
    expect(gauge.getAttribute('aria-valuemax')).toBe('40');
    expect(gauge.getAttribute('aria-valuetext')).toBe('8 of 40');
    expect(meter.getAttribute('label')).toBe('USB-C dock, Stock level');
    // 8 is under the reorder point (low 10) and the optimum (40) sits above high (20): danger.
    expect(gauge.classList.contains('al-c-meter--danger')).toBe(true);

    // badge: coloured by row[statusKey]
    const badge = statusCell.querySelector('al-badge') as HTMLElement & { variant: string };
    expect(badge.variant).toBe('warning');
    expect(badge.textContent!.trim()).toBe('Low stock');

    // numeric cell type: written as-is, end-aligned
    expect(valueCell.textContent!.trim()).toBe('$512.00');
    expect(getComputedStyle(valueCell).textAlign).toBe('end');

    // The duvet (31, between reorder point and target) is a warning, the skillet success.
    const levelOf = (row: HTMLTableRowElement) => cellsOf(row)[3].querySelector('al-meter')!.shadowRoot!.querySelector('[role="meter"]')!;
    expect(levelOf(bodyRows(el)[1]).classList.contains('al-c-meter--warning')).toBe(true);
    expect(levelOf(bodyRows(el)[2]).classList.contains('al-c-meter--success')).toBe(true);
  });

  it('renders the positions table — delta and sparkline — with the trend read from trendKey, never inferred', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Positions"
        rowKey="symbol"
        rowLabelKey="symbol"
        columns=${JSON.stringify(positionColumns)}
        data=${JSON.stringify(positionRows)}
      ></al-table>
    `);
    await settle(el);

    const [aapl, msft] = bodyRows(el);
    const deltaOf = (row: HTMLTableRowElement) => cellsOf(row)[2].querySelector('al-delta') as HTMLElement & { trend: string; value: string };
    expect(deltaOf(aapl).value).toBe('+$277.20');
    expect(deltaOf(aapl).trend).toBe('up');
    expect(deltaOf(msft).trend).toBe('down');
    // The direction is announced as a word, not carried by colour alone.
    expect(deltaOf(aapl).shadowRoot!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Up +$277.20');

    const sparkline = cellsOf(aapl)[3].querySelector('al-sparkline')!;
    const img = sparkline.shadowRoot!.querySelector('[role="img"]')!;
    expect(img.getAttribute('aria-label')).toMatch(/^AAPL, 30 days: from 186\.1 to 189\.42/);
    expect(img.classList.contains('al-c-sparkline--positive')).toBe(true);
    expect(cellsOf(msft)[3].querySelector('al-sparkline')!.shadowRoot!.querySelector('.al-c-sparkline--negative')).toBeTruthy();

    // A delta value with no trendKey stays neutral even though it starts with "+".
    el.columns = [{ key: 'dayPl', label: 'Day P/L', cellType: 'delta' }];
    await settle(el);
    expect((cellsOf(bodyRows(el)[0])[0].querySelector('al-delta') as any).trend).toBe('none');
  });

  it('inverts delta and sparkline colours for isPolarityInverted, keeping the direction', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Costs"
        rowLabelKey="name"
        .columns=${[
          { key: 'name', label: 'Cost' },
          { key: 'change', label: 'Change', cellType: 'delta', trendKey: 'trend', isPolarityInverted: true },
          { key: 'history', label: 'History', cellType: 'sparkline', trendKey: 'trend', isPolarityInverted: true }
        ]}
        .data=${[{ id: '1', name: 'Shipping', change: '+4%', trend: 'up', history: [1, 2, 3] }]}
      ></al-table>
    `);
    await settle(el);

    const [, changeCell, historyCell] = cellsOf(bodyRows(el)[0]);
    const delta = changeCell.querySelector('al-delta')!;
    expect(delta.shadowRoot!.querySelector('.al-c-delta--negative')).toBeTruthy();
    expect(delta.shadowRoot!.textContent).toContain('Up');
    expect(historyCell.querySelector('al-sparkline')!.shadowRoot!.querySelector('.al-c-sparkline--negative')).toBeTruthy();
  });

  it('falls back to text for a link without a URL, and never renders a javascript: URL as a link', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Links"
        .columns=${[{ key: 'name', label: 'Name', cellType: 'link', hrefKey: 'url' }]}
        .data=${[
          { id: '1', name: 'Plain' },
          { id: '2', name: 'Script', url: 'javascript:alert(1)' }
        ]}
      ></al-table>
    `);
    await settle(el);

    const [plain, script] = bodyRows(el).map((row) => cellsOf(row)[0]);
    expect(plain.querySelector('al-link')).toBeNull();
    expect(plain.textContent!.trim()).toBe('Plain');
    expect(script.querySelector('al-link')).toBeNull();
    expect(script.textContent!.trim()).toBe('Script');
    expect(warn.mock.calls.flat().join(' ')).toContain('javascript: URL');
  });

  it('keeps a numeric cell value exactly as written: the table never formats numbers', async () => {
    const el = await fixture<ALTable>(html`
      <al-table caption="Raw" .columns=${[{ key: 'n', label: 'N', cellType: 'numeric' }]} .data=${[{ id: '1', n: 1184 }]}></al-table>
    `);
    await settle(el);
    expect(cellsOf(bodyRows(el)[0])[0].textContent!.trim()).toBe('1184');
  });
});

describe('al-table selection and row names', () => {
  it('names each row checkbox from rowLabelKey and makes that column the row header', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Stock levels"
        isSelectable
        rowKey="sku"
        rowLabelKey="product"
        .columns=${[
          { key: 'product', label: 'Product' },
          { key: 'onHand', label: 'On hand', isNumeric: true }
        ]}
        .data=${inventoryRows}
      ></al-table>
    `);
    await settle(el);

    expect(checkboxNames(el)).toEqual(['Select all rows', 'Select USB-C dock', 'Select Linen duvet, queen', 'Select Cast-iron skillet']);

    const rowHeader = cellsOf(bodyRows(el)[0])[1];
    expect(rowHeader.tagName).toBe('TH');
    expect(rowHeader.getAttribute('scope')).toBe('row');
    // A row header looks exactly like a body cell: no bold, no centring.
    const dataCell = cellsOf(bodyRows(el)[0])[2];
    expect(getComputedStyle(rowHeader).fontWeight).toBe(getComputedStyle(dataCell).fontWeight);
    expect(getComputedStyle(rowHeader).textAlign).toBe('start');
    expect(getComputedStyle(rowHeader).backgroundColor).toBe(getComputedStyle(dataCell).backgroundColor);

    expect(await axeViolations(el)).toEqual([]);
  });

  it('numbers the checkboxes when there is no rowLabelKey, and says so once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<ALTable>(html`
      <al-table caption="People" isSelectable .columns=${columns} .data=${[{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Grace' }]}></al-table>
    `);
    await settle(el);

    expect(checkboxNames(el)).toEqual(['Select all rows', 'Select row 1', 'Select row 2']);
    expect(warn.mock.calls.filter((call) => String(call[0]).includes('rowLabelKey'))).toHaveLength(1);
    expect(shadow(el).querySelector('tbody th')).toBeNull();
  });

  it('fires typed selection events and counts only rows that exist when deciding "all selected"', async () => {
    const el = await fixture<ALTable>(html`
      <al-table caption="People" isSelectable rowLabelKey="name" .columns=${columns} .data=${[{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Grace' }]}></al-table>
    `);
    // A stale key from an earlier data set must not make two of three look like "all".
    el.selectedRowKeys = ['a', 'gone'];
    await settle(el);

    const selectAll = shadow(el).querySelector('thead al-checkbox') as HTMLElement & { isIndeterminate: boolean; isChecked: boolean };
    expect(selectAll.isIndeterminate).toBe(true);
    expect(selectAll.isChecked).toBeFalsy();

    const events: CustomEvent[] = [];
    el.addEventListener('onTableSelectAll', (e) => events.push(e as CustomEvent));
    el.addEventListener('onTableRowSelect', (e) => events.push(e as CustomEvent));
    selectAll.dispatchEvent(new CustomEvent('onCheckboxChange', { bubbles: true, composed: true }));
    await settle(el);
    expect(events[0].detail).toEqual({ isSelected: true, selectedRowKeys: ['a', 'b'] });

    const rowBox = shadow(el).querySelector('tbody al-checkbox')!;
    rowBox.dispatchEvent(new CustomEvent('onCheckboxChange', { bubbles: true, composed: true }));
    await settle(el);
    expect(events[1].detail).toEqual({ rowKey: 'a', isSelected: false, selectedRowKeys: ['b'] });
  });

  it('identifies rows without a rowKey by position instead of selecting them all at once', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<ALTable>(html`
      <al-table caption="People" isSelectable rowLabelKey="name" .columns=${columns} .data=${[{ name: 'Ada' }, { name: 'Grace' }]}></al-table>
    `);
    await settle(el);
    expect(bodyRows(el).map((row) => row.dataset.rowKey)).toEqual(['0', '1']);
  });
});

describe('al-table sort state', () => {
  it('shows rows that arrive sorted with the matching aria-sort and caret', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Positions"
        sortKey="value"
        sortDirection="descending"
        .columns=${[
          { key: 'symbol', label: 'Symbol', isSortable: true },
          { key: 'value', label: 'Market value', isSortable: true, isNumeric: true }
        ]}
        .data=${[{ id: '1', symbol: 'MSFT', value: '$24,664.20' }, { id: '2', symbol: 'AAPL', value: '$22,730.40' }]}
      ></al-table>
    `);
    await settle(el);

    const [symbol, value] = headers(el);
    expect(symbol.getAttribute('aria-sort')).toBe('none');
    expect(value.getAttribute('aria-sort')).toBe('descending');
    expect(value.querySelector('.al-c-table__sort-icon')!.getAttribute('name')).toBe('caret-down');

    const events: CustomEvent[] = [];
    el.addEventListener('onTableSort', (e) => events.push(e as CustomEvent));
    value.querySelector('button')!.click();
    await settle(el);
    expect(events[0].detail).toEqual({ key: undefined, direction: 'none' });
    expect(headers(el)[1].getAttribute('aria-sort')).toBe('none');
  });
});

describe('al-table scrolling and caption', () => {
  it('scrolls the rows under a pinned header when --al-table-max-block-size caps the height', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: String(i), name: `Row ${i}`, status: 'Active' }));
    const el = await fixture<ALTable>(html`
      <al-table caption="Long" style="--al-table-max-block-size: 200px" .columns=${columns} .data=${rows}></al-table>
    `);
    await settle(el);

    const box = shadow(el).querySelector('.al-c-table__scroll') as HTMLElement;
    expect(box.clientHeight).toBeLessThanOrEqual(200);
    expect(box.scrollHeight).toBeGreaterThan(box.clientHeight);

    box.scrollTop = 400;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const header = headers(el)[0].getBoundingClientRect();
    const boxTop = box.getBoundingClientRect().top + box.clientTop;
    expect(Math.abs(header.top - boxTop)).toBeLessThan(1);
  });

  it('keeps visually hidden cell content inside its scroll box, so a wide table never widens the page', async () => {
    // A meter cell's label row is visually hidden (position: absolute). Before the scroll box
    // was its containing block, it escaped the box's clip and widened the page to its own x.
    // The meter column goes LAST so that x lies beyond the runner's frame.
    const meterLast = [...inventoryColumns.filter((c) => c.cellType !== 'meter'), ...inventoryColumns.filter((c) => c.cellType === 'meter')];
    const host = await fixture<HTMLDivElement>(html`<div style="inline-size: 240px"></div>`);
    host.innerHTML = `<al-table caption="Stock levels" rowKey="sku" rowLabelKey="product"
      columns='${JSON.stringify(meterLast)}' data='${JSON.stringify(inventoryRows)}'></al-table>`;
    const el = host.querySelector('al-table') as ALTable;
    await settle(el);

    const box = shadow(el).querySelector('.al-c-table__scroll') as HTMLElement;
    expect(box.scrollWidth).toBeGreaterThan(box.clientWidth);
    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  });

  it('is as tall as its rows when the hook is unset', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: String(i), name: `Row ${i}`, status: 'Active' }));
    const el = await fixture<ALTable>(html`<al-table caption="Long" .columns=${columns} .data=${rows}></al-table>`);
    await settle(el);
    const box = shadow(el).querySelector('.al-c-table__scroll') as HTMLElement;
    expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight + 1);
  });

  it('hides the caption visually with isCaptionHidden, and still honours the deprecated hideCaption', async () => {
    for (const attribute of ['isCaptionHidden', 'hideCaption']) {
      const host = await fixture<HTMLDivElement>(html`<div></div>`);
      host.innerHTML = `<al-table caption="Stock levels" ${attribute} columns='[{"key":"a","label":"A"}]' data='[{"id":"1","a":"x"}]'></al-table>`;
      const el = host.querySelector('al-table') as ALTable;
      await settle(el);
      const caption = shadow(el).querySelector('caption')!;
      expect(caption.classList.contains('al-u-is-vishidden'), attribute).toBe(true);
      expect(caption.textContent).toBe('Stock levels');
    }
  });
});

describe('al-table reports input it cannot honour', () => {
  it('names misspelled column fields and maps left/right onto start/end', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<ALTable>(html`
      <al-table caption="Agent JSON" columns='[{"key":"n","label":"N","align":"right","numeric":true,"sortable":true}]' data='[{"id":"1","n":"5"}]'></al-table>
    `);
    await settle(el);

    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages.some((m) => m.includes('"numeric"') && m.includes('isNumeric'))).toBe(true);
    expect(messages.some((m) => m.includes('"sortable"') && m.includes('isSortable'))).toBe(true);
    expect(messages.some((m) => m.includes('align "right"') && m.includes('"end"'))).toBe(true);
    // The intent still renders: "right" is drawn end-aligned, as the old inline style did.
    expect(getComputedStyle(cellsOf(bodyRows(el)[0])[0]).textAlign).toBe('end');
  });

  it('reports a companion field set on the wrong cell type, an unknown cellType and a meter without max', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Wrong"
        rowLabelKey="a"
        .columns=${[
          { key: 'a', label: 'A', hrefKey: 'url' },
          { key: 'b', label: 'B', cellType: 'chip' },
          { key: 'c', label: 'C', cellType: 'meter' }
        ]}
        .data=${[{ id: '1', a: 'x', b: 'y', c: 3 }]}
      ></al-table>
    `);
    await settle(el);

    const messages = warn.mock.calls.map((call) => String(call[0])).join('\n');
    expect(messages).toContain('sets hrefKey, which applies only to cellType "link"');
    expect(messages).toContain('cellType "chip"');
    expect(messages).toContain('neither max nor maxKey');
    expect(cellsOf(bodyRows(el)[0])[1].textContent!.trim()).toBe('y');
  });

  it('reports a data attribute that is not JSON and renders the slot instead of an empty table', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = await fixture<HTMLDivElement>(html`<div></div>`);
    host.innerHTML = `<al-table caption="Broken" columns='[{"key":"a","label":"A"}]' data='not json at all'></al-table>`;
    const el = host.querySelector('al-table') as ALTable;
    await settle(el);

    expect(shadow(el).querySelector('table')).toBeNull();
    expect(shadow(el).querySelector('slot')).toBeTruthy();
    expect(warn.mock.calls.map((call) => String(call[0])).join('\n')).toContain('The data attribute is not valid JSON');
  });
});

describe('al-table accessibility', () => {
  it('passes axe (WCAG 2.1 A/AA) with every cell type, selection and a hidden caption', async () => {
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Stock levels"
        isCaptionHidden
        isSelectable
        rowKey="sku"
        rowLabelKey="product"
        columns=${JSON.stringify(inventoryColumns)}
        data=${JSON.stringify(inventoryRows)}
      ></al-table>
    `);
    await settle(el);
    expect(await axeViolations(el)).toEqual([]);

    const positions = await fixture<ALTable>(html`
      <al-table caption="Positions" rowKey="symbol" rowLabelKey="symbol" .columns=${positionColumns} .data=${positionRows}></al-table>
    `);
    await settle(positions);
    expect(await axeViolations(positions)).toEqual([]);
  });
});

describe('al-table link URLs are judged as the browser parses them', () => {
  it('never renders a disguised javascript: URL as a link (tab, newline, CR, C0 controls), nor data: or vbscript:', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const unsafe = [
      'java\tscript:alert(1)',
      'java\nscript:alert(1)',
      'java\rscript:alert(1)',
      '\u0001javascript:alert(1)',
      '\u0000javascript:alert(1)',
      ' JavaScript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)'
    ];
    const safe = ['/products/1', 'https://example.com/a', 'mailto:ops@example.com', 'tel:+15550100', 'details/2', '#row-3'];
    const rows = [...unsafe, ...safe].map((url, i) => ({ id: String(i), name: `Item ${i}`, url }));
    // The JSON attribute path, as server-rendered markup sends it.
    const host = await fixture<HTMLDivElement>(html`<div></div>`);
    host.innerHTML = `<al-table caption="Links"></al-table>`;
    const el = host.querySelector('al-table') as ALTable;
    el.setAttribute('columns', JSON.stringify([{ key: 'name', label: 'Name', cellType: 'link', hrefKey: 'url' }]));
    el.setAttribute('data', JSON.stringify(rows));
    await settle(el);

    const cells = bodyRows(el).map((row) => cellsOf(row)[0]);
    const links = cells.map((cell) => cell.querySelector('al-link'));
    unsafe.forEach((url, i) => {
      expect(links[i], JSON.stringify(url)).toBeNull();
      expect(cells[i].textContent!.trim()).toBe(`Item ${i}`);
    });
    for (let i = unsafe.length; i < rows.length; i += 1) {
      const anchor = links[i]?.shadowRoot?.querySelector('a');
      expect(anchor, rows[i].url).toBeTruthy();
      expect(['http:', 'https:', 'mailto:', 'tel:']).toContain(anchor!.protocol);
    }
    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages.filter((m) => m.includes('a javascript: URL'))).toHaveLength(1);
    expect(messages.some((m) => m.includes('a data: URL'))).toBe(true);
    expect(messages.some((m) => m.includes('a vbscript: URL'))).toBe(true);
  });
});

describe('al-table row keys', () => {
  it('never gives a keyless row the key of a keyed row', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Orders"
        isSelectable
        rowLabelKey="name"
        .columns=${columns}
        .data=${[{ id: 1, name: 'Order 1' }, { id: 2, name: 'Order 2' }, { name: 'Draft' }]}
      ></al-table>
    `);
    await settle(el);
    const keys = bodyRows(el).map((row) => row.dataset.rowKey);
    expect(new Set(keys).size).toBe(3);
    expect(keys.slice(0, 2)).toEqual(['1', '2']);
    expect(warn.mock.calls.map((call) => String(call[0])).some((m) => m.includes(`so it is keyed "${keys[2]}" instead`))).toBe(true);

    const events: CustomEvent[] = [];
    el.addEventListener('onTableRowSelect', (e) => events.push(e as CustomEvent));
    const draftBox = shadow(el).querySelectorAll('tbody al-checkbox')[2];
    draftBox.dispatchEvent(new CustomEvent('onCheckboxChange', { bubbles: true, composed: true }));
    await settle(el);
    expect(events[0].detail.rowKey).toBe(keys[2]);
    expect(el.selectedRowKeys).toEqual([keys[2]]);
    const drawn = bodyRows(el)
      .filter((row) => row.classList.contains('al-is-selected'))
      .map((row) => row.querySelector('th[scope="row"]')!.textContent!.trim());
    expect(drawn).toEqual(['Draft']);
  });

  it('reports rows that share a rowKey value, once, and select-all lists each key once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<ALTable>(html`
      <al-table caption="Orders" isSelectable rowLabelKey="name" .columns=${columns}
        .data=${[{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 2, name: 'C' }]}></al-table>
    `);
    await settle(el);
    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages.filter((m) => m.includes('share the id (rowKey) "2"'))).toHaveLength(1);

    const selectAll = shadow(el).querySelector('thead al-checkbox')!;
    selectAll.dispatchEvent(new CustomEvent('onCheckboxChange', { bubbles: true, composed: true }));
    await settle(el);
    expect(el.selectedRowKeys).toEqual(['1', '2']);
  });
});

describe('al-table meter range numbers', () => {
  const meterTable = async (column: Record<string, unknown>, rows: ALTableRow[]) => {
    const host = await fixture<HTMLDivElement>(html`<div></div>`);
    host.innerHTML = `<al-table caption="Stock" rowLabelKey="name"
      columns='${JSON.stringify([{ key: 'name', label: 'Bin' }, { key: 'onHand', label: 'Stock level', cellType: 'meter', ...column }])}'
      data='${JSON.stringify(rows)}'></al-table>`;
    const el = host.querySelector('al-table') as ALTable;
    await settle(el);
    return [...shadow(el).querySelectorAll('al-meter')].map((m) => (m as unknown as { max: number }).max);
  };

  it('reads a column number written as a JSON string', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await meterTable({ max: '40' }, [{ id: '1', name: 'A1', onHand: 8 }])).toEqual([40]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('reports a column number, a row number and a missing row number it cannot read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await meterTable({ max: 'forty' }, [{ id: '1', name: 'A1', onHand: 8 }]);
    await meterTable({ maxKey: 'capacity' }, [
      { id: '1', name: 'A1', onHand: 1184, capacity: '1,290' },
      { id: '2', name: 'A2', onHand: 10 }
    ]);
    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages.some((m) => m.includes('max "forty" is not a number'))).toBe(true);
    expect(messages.some((m) => m.includes('capacity (maxKey) must hold a number; "1,290"'))).toBe(true);
    expect(messages.some((m) => m.includes('some rows have no capacity (maxKey)'))).toBe(true);
  });

  it('falls back silently to the column number when a row has no value of its own', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await meterTable({ max: 40, maxKey: 'capacity' }, [{ id: '1', name: 'A1', onHand: 8 }, { id: '2', name: 'A2', onHand: 8, capacity: 80 }])).toEqual([40, 80]);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('al-table per-value warnings', () => {
  it('reports each column problem once, however many distinct bad values arrive', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = await fixture<ALTable>(html`
      <al-table
        caption="Live"
        rowLabelKey="name"
        .columns=${[
          { key: 'name', label: 'Name' },
          { key: 'fill', label: 'Fill', cellType: 'meter', max: 100, statusKey: 'fillStatus' },
          { key: 'chg', label: 'Change', cellType: 'delta', trendKey: 'dir' },
          { key: 'stock', label: 'Stock', cellType: 'badge', statusKey: 'stockStatus' }
        ]}
        .data=${[]}
      ></al-table>
    `);
    for (let t = 1; t <= 20; t += 1) {
      el.data = [
        { id: 'a', name: 'A', fill: `${t}%`, chg: '+1', dir: `+${t}`, stock: 'x', stockStatus: `ships in ${t} days` },
        { id: 'b', name: 'B', fill: t, fillStatus: `${t}% of capacity` }
      ];
      await el.updateComplete;
    }
    expect(warn).toHaveBeenCalledTimes(4);
  });
});

describe('al-table pinned header', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: `Row ${i}`, url: `/rows/${i}` }));
  const linkColumns = [
    { key: 'name', label: 'Name', cellType: 'link', hrefKey: 'url' },
    { key: 'id', label: 'Id' }
  ];

  it('keeps the select-all checkbox on top of every row scrolled under the header', async () => {
    const el = await fixture<ALTable>(html`
      <al-table caption="Long" isSelectable rowLabelKey="name" style="--al-table-max-block-size: 240px" .columns=${linkColumns} .data=${rows}></al-table>
    `);
    await settle(el);
    const box = shadow(el).querySelector('.al-c-table__scroll') as HTMLElement;
    const selectAll = shadow(el).querySelector('thead al-checkbox') as HTMLElement;
    const stolen: number[] = [];
    for (let top = 0; top <= 400; top += 4) {
      box.scrollTop = top;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const r = selectAll.getBoundingClientRect();
      const hit = shadow(el).elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit?.closest('thead')) stolen.push(top);
    }
    expect(stolen).toEqual([]);
  });

  it('scrolls focus to below the pinned header, never under it', async () => {
    const el = await fixture<ALTable>(html`
      <al-table caption="Long" rowLabelKey="name" style="--al-table-max-block-size: 240px" .columns=${linkColumns} .data=${rows}></al-table>
    `);
    await settle(el);
    const box = shadow(el).querySelector('.al-c-table__scroll') as HTMLElement;
    const thead = shadow(el).querySelector('thead') as HTMLElement;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(parseFloat(getComputedStyle(box).scrollPaddingBlockStart)).toBeCloseTo(thead.getBoundingClientRect().height, 0);

    const link5 = bodyRows(el)[5].querySelector('al-link')!;
    const anchor = link5.shadowRoot!.querySelector('a')!;
    // Put row 5 just under the header band, then move focus to it as Shift+Tab would.
    const rowTop = bodyRows(el)[5].offsetTop;
    box.scrollTop = rowTop - 10;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    anchor.focus();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const headerBottom = thead.getBoundingClientRect().bottom;
    expect(anchor.getBoundingClientRect().top).toBeGreaterThanOrEqual(headerBottom - 1);
  });
});
