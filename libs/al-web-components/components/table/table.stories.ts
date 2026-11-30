import { html } from 'lit';
import './table';
import type { ALTableColumn, ALTableRow } from './table.model';

/*
 * Content is 1:1 with the v2 canvas data table — the library documenting
 * itself. `updated` is right-aligned because the canvas sets it in the mono
 * metadata face, where a ragged left edge reads as noise.
 */
const columns = [
  { key: 'component', label: 'Component', isSortable: true },
  { key: 'owner', label: 'Owner', isSortable: true },
  { key: 'status', label: 'Status' },
  { key: 'updated', label: 'Updated', align: 'end' as const }
];

const data = [
  { id: 'al-button', component: 'al-button', owner: 'T. Chen', status: 'Stable', updated: '2d ago' },
  { id: 'al-input', component: 'al-input', owner: 'M. Kim', status: 'In review', updated: '4h ago' },
  { id: 'al-input-stepper', component: 'al-input-stepper', owner: 'J. Ruiz', status: 'Redesign', updated: 'now' }
];

const manyColumns = [
  ...columns,
  { key: 'tier', label: 'Tier' },
  { key: 'a11y', label: 'Accessibility' },
  { key: 'figma', label: 'Figma parity' },
  { key: 'version', label: 'Version' }
];

/*
 * The product inventory of the dashboards audit, as an API would return it:
 * flat records with raw facts (capacity, reorder point) next to the text
 * people read ("1,184", "$21,548.80"). The columns say how to read them.
 */
const inventoryColumns: ALTableColumn[] = [
  { key: 'product', label: 'Product', isSortable: true, cellType: 'link', hrefKey: 'url' },
  { key: 'sku', label: 'SKU' },
  { key: 'onHandText', label: 'On hand', isSortable: true, cellType: 'numeric' },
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
  { sku: 'EL-1042', product: 'USB-C dock', url: '/products/EL-1042', onHand: 8, onHandText: '8', capacity: 40, reorderPoint: 10, target: 20, levelText: '8 of 40', statusText: 'Low stock', status: 'warning', value: '$512.00' },
  { sku: 'AP-2210', product: 'Rain shell, M', url: '/products/AP-2210', onHand: 0, onHandText: '0', capacity: 25, reorderPoint: 5, target: 10, levelText: '0 of 25', statusText: 'Out of stock', status: 'danger', value: '$0.00' },
  { sku: 'HG-1190', product: 'Linen duvet, queen', url: '/products/HG-1190', onHand: 31, onHandText: '31', capacity: 120, reorderPoint: 30, target: 60, levelText: '31 of 120', statusText: 'Low stock', status: 'warning', value: '$1,798.00' },
  { sku: 'EL-0877', product: 'Noise-cancelling headphones', url: '/products/EL-0877', onHand: 212, onHandText: '212', capacity: 300, reorderPoint: 60, target: 120, levelText: '212 of 300', statusText: 'In stock', status: 'success', value: '$23,744.00' },
  { sku: 'HG-0311', product: 'Cast-iron skillet', url: '/products/HG-0311', onHand: 1184, onHandText: '1,184', capacity: 1290, reorderPoint: 150, target: 300, levelText: '1,184 of 1,290', statusText: 'In stock', status: 'success', value: '$21,548.80' }
];

/*
 * The positions of the trader dashboard: P/L as signed changes with an
 * explicit trend, a 30-day sparkline drawn from raw closes.
 */
const positionColumns: ALTableColumn[] = [
  { key: 'symbol', label: 'Symbol', isSortable: true, cellType: 'link', hrefKey: 'url' },
  { key: 'qty', label: 'Qty', cellType: 'numeric' },
  { key: 'last', label: 'Last', cellType: 'numeric' },
  { key: 'marketValue', label: 'Market value', isSortable: true, cellType: 'numeric' },
  { key: 'dayPl', label: 'Day P/L', cellType: 'delta', trendKey: 'dayTrend' },
  { key: 'closes', label: '30 days', cellType: 'sparkline', trendKey: 'monthTrend', width: '7rem' }
];

// Ordered by market value, highest first: the order `Positions` declares with sortKey/sortDirection.
const positionRows: ALTableRow[] = [
  { symbol: 'MSFT', url: '/symbols/MSFT', qty: '60', last: '$411.07', marketValue: '$24,664.20', dayPl: '−$67.20', dayTrend: 'down', monthTrend: 'up', closes: [398.2, 401.5, 399.8, 404.1, 406.3, 405.2, 408.9, 410.4, 412.3, 411.07] },
  { symbol: 'JNJ', url: '/symbols/JNJ', qty: '150', last: '$152.33', marketValue: '$22,849.50', dayPl: '−$66.00', dayTrend: 'down', monthTrend: 'down', closes: [158.9, 157.6, 157.9, 156.4, 155.8, 154.9, 155.1, 153.7, 152.8, 152.33] },
  { symbol: 'AAPL', url: '/symbols/AAPL', qty: '120', last: '$189.42', marketValue: '$22,730.40', dayPl: '+$277.20', dayTrend: 'up', monthTrend: 'up', closes: [181.2, 182.9, 182.1, 184.6, 185.3, 186.8, 186.1, 187.4, 188.2, 189.42] },
  { symbol: 'NVDA', url: '/symbols/NVDA', qty: '90', last: '$141.18', marketValue: '$12,706.20', dayPl: '+$274.50', dayTrend: 'up', monthTrend: 'up', closes: [128.4, 130.2, 129.6, 133.1, 135.7, 134.2, 137.9, 139.4, 138.8, 141.18] }
];

const meta = {
  title: 'Molecules/Table',
  component: 'al-table',
  parameters: {
    status: { type: 'beta' },
    actions: { handles: ['onTableSort', 'onTableRowSelect', 'onTableSelectAll'] }
  }
};

export default meta;

export const Default = {
  render: () => html`
    <al-table caption="Component roster" columns=${JSON.stringify(columns)} data=${JSON.stringify(data)}></al-table>
  `
};

/**
 * Numeric columns: `isNumeric` (or `cellType: 'numeric'`) end-aligns the
 * header and cells and sets tabular figures, so the digits line up down the
 * column. A sortable numeric header puts its caret before the label so the
 * label ends where the digits do. The table never formats numbers: the rows
 * carry the text people read.
 */
export const NumericColumns = {
  render: () => html`
    <al-table
      caption="Units received and shipped per week"
      columns=${JSON.stringify([
        { key: 'week', label: 'Week of' },
        { key: 'inbound', label: 'Received', isSortable: true, isNumeric: true },
        { key: 'outbound', label: 'Shipped', isSortable: true, isNumeric: true },
        { key: 'net', label: 'Net change', isNumeric: true }
      ])}
      data=${JSON.stringify([
        { id: 'w1', week: 'Oct 27', inbound: '2,140', outbound: '1,982', net: '+158' },
        { id: 'w2', week: 'Nov 3', inbound: '1,875', outbound: '2,231', net: '−356' },
        { id: 'w3', week: 'Nov 10', inbound: '2,402', outbound: '2,118', net: '+284' },
        { id: 'w4', week: 'Nov 17', inbound: '11,960', outbound: '12,305', net: '−345' }
      ])}
    ></al-table>
  `
};

/**
 * Rich cells from JSON alone: a link, a meter and a status badge, with no
 * script and no DOM nodes, so the same markup works in static HTML and in
 * server-rendered pages. The stock-level meter reads its range per row
 * (`maxKey`, `lowKey`, `highKey`, `optimumKey`) and is named for the row
 * (`rowLabelKey`), and the HTML meter rule colours it: under the reorder
 * point is danger, under the target a warning.
 */
export const RichCells = {
  render: () => html`
    <al-table
      caption="Stock levels"
      rowKey="sku"
      rowLabelKey="product"
      columns=${JSON.stringify(inventoryColumns)}
      data=${JSON.stringify(inventoryRows)}
    ></al-table>
  `
};

/**
 * Positions: signed changes as `delta` cells and a 30-day `sparkline`, each
 * with its direction set in the row (`trendKey`), never inferred from the
 * value. Market value arrives sorted, so `sortKey` and `sortDirection` show
 * it.
 */
export const Positions = {
  render: () => html`
    <al-table
      caption="Positions"
      rowKey="symbol"
      rowLabelKey="symbol"
      sortKey="marketValue"
      sortDirection="descending"
      columns=${JSON.stringify(positionColumns)}
      data=${JSON.stringify(positionRows)}
    ></al-table>
  `
};

/**
 * Rows that arrive sorted. `al-table` never reorders `data`; `sortKey` and
 * `sortDirection` only say how it is ordered, through the caret and
 * `aria-sort`.
 */
export const PreSorted = {
  render: () => html`
    <al-table
      caption="Component roster, Z to A"
      sortKey="component"
      sortDirection="descending"
      columns=${JSON.stringify(columns)}
      data=${JSON.stringify([...data].sort((a, b) => b.component.localeCompare(a.component)))}
    ></al-table>
  `
};

export const Sortable = {
  render: () => {
    const handleSort = (e: CustomEvent) => {
      const { key, direction } = e.detail as { key?: string; direction: string };
      const target = e.currentTarget as any;
      if (!key || direction === 'none') {
        target.data = data;
        return;
      }
      const sorted = [...data].sort((a, b) => {
        const av = String(a[key as keyof typeof a]);
        const bv = String(b[key as keyof typeof b]);
        return direction === 'ascending' ? av.localeCompare(bv) : bv.localeCompare(av);
      });
      target.data = sorted;
    };
    return html`
      <al-table caption="Component roster (click a sortable column)" .columns=${columns} .data=${data} @onTableSort=${handleSort}></al-table>
    `;
  }
};

/**
 * `rowLabelKey` names each checkbox for its row ("Select al-button"), and that
 * column's cells become row headers.
 */
export const Selectable = {
  render: () => html`
    <al-table
      caption="Component roster"
      rowLabelKey="component"
      isSelectable
      columns=${JSON.stringify(columns)}
      data=${JSON.stringify(data)}
    ></al-table>
  `
};

/**
 * `--al-table-max-block-size` caps the table's height: the rows scroll under
 * a pinned header row. Without it the table is as tall as its rows and the
 * header scrolls away with the page.
 */
export const StickyHeader = {
  render: () => html`
    <al-table
      caption="Stock levels"
      style="--al-table-max-block-size: 16rem"
      rowKey="sku"
      rowLabelKey="product"
      isSelectable
      columns=${JSON.stringify(inventoryColumns)}
      data=${JSON.stringify([...inventoryRows, ...inventoryRows.map((row) => ({ ...row, sku: `${row.sku}-B`, product: `${row.product} (Reno)` }))])}
    ></al-table>
  `
};

export const ResponsiveOverflow = {
  render: () =>
    html`
      <div style="max-width: 480px;">
        <al-table
          caption="Component roster (scrolls horizontally inside the component)"
          rowLabelKey="component"
          isSelectable
          columns=${JSON.stringify(manyColumns)}
          data=${JSON.stringify(data)}
        ></al-table>
      </div>
    `
};

/**
 * Slotted markup: your own `<table>` in the default slot, rendered only while
 * `columns` or `data` is missing.
 *
 * WHAT YOU GIVE UP: the component's cell styling. `al-table` paints the table
 * it renders ITSELF via BEM classes inside its shadow root; a slotted
 * `<table>` stays in the light DOM, where `::slotted()` can reach the
 * `<table>` element but none of its `<tr>`/`<th>`/`<td>` descendants. So
 * these rows arrive unstyled and the surrounding page owns their appearance.
 *
 * Prefer `columns`/`data`: every cell type, links, badges, deltas, meters and
 * sparklines included, renders from the JSON alone (see `RichCells`).
 */
export const SlottedMarkup = {
  render: () =>
    html`
      <al-table caption="Custom markup">
        <table style="width:100%; border-collapse: collapse;">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Role</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Ada Lovelace</td>
              <td>Engineer</td>
            </tr>
            <tr>
              <td>Grace Hopper</td>
              <td>Engineer</td>
            </tr>
          </tbody>
        </table>
      </al-table>
    `
};
