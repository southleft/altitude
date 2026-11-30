/**
 * DATA for the Product Inventory Dashboard pattern (`inventory-dashboard.stories.ts`).
 *
 * Shaped the way an inventory API returns it: flat records, with the text people read
 * ("1,184", "$512.00", "+4.1% vs last month") next to the raw numbers a component computes from.
 * The split is the library's own rule (AGENTS.md "Display numerics"):
 *
 * - DISPLAY text is formatted here, never by a component: `al-stat` `value` / `delta`, the table's
 *   `text` and `numeric` cells, `al-meter` `valueText`.
 * - RAW numbers feed what draws: `al-meter` `value` / thresholds, `al-sparkline` `values`, the
 *   charts' `data`, which format their own axes, readouts and summaries through `valueFormat`.
 *
 * Plain data on purpose: no DOM, no side effects, and no imports but types (erased). The docs
 * site evaluates this module in Node to serialise the pattern to static markup
 * (`apps/docs/src/lib/examples.mjs` keeps a pattern's own `*.data.ts` import), and every value
 * below ends up as an attribute, most of them JSON.
 *
 * The figures agree with each other: the category bars add up to the inventory value, the table's
 * stock values are on hand x unit cost, and each row's status is the rule its meter draws.
 */
import type { ALChartRow, ALChartSeries } from '../components/chart/chart.model';
import type { ALTableColumn, ALTableRow } from '../components/table/table.model';

/* ------------------------------------------------------------------ KPI band */

export interface InventoryKpi {
  label: string;
  /** Display text: the tile never formats. */
  value: string;
  trend: 'up' | 'down' | 'none';
  /** Display text, signed, with the period it compares against. */
  delta: string;
  /** Lower is better (low-stock and out-of-stock counts): a rise is drawn as bad. */
  isPolarityInverted?: boolean;
  /** Phosphor glyph name, registered by the story. */
  icon: string;
  /** Raw history, oldest first, ending at `value`. */
  history: number[];
  /** What the sparkline shows, over what period. The summary of the values follows it. */
  historyLabel: string;
  /** How the sparkline's spoken summary writes the history (Intl.NumberFormat options). */
  historyFormat: Intl.NumberFormatOptions;
}

export const KPIS: InventoryKpi[] = [
  {
    label: 'Inventory value',
    value: '$2.48M',
    trend: 'up',
    delta: '+4.1% vs last month',
    icon: 'currency-dollar',
    history: [2_310_000, 2_350_000, 2_330_000, 2_380_000, 2_410_000, 2_440_000, 2_480_000],
    historyLabel: 'Inventory value, last 7 weeks',
    historyFormat: { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }
  },
  {
    label: 'Units on hand',
    value: '186,420',
    trend: 'up',
    delta: '+2.3% vs last month',
    icon: 'package',
    history: [181_200, 182_900, 182_100, 184_300, 185_100, 185_900, 186_420],
    historyLabel: 'Units on hand, last 7 weeks',
    historyFormat: { notation: 'compact', maximumFractionDigits: 1 }
  },
  {
    label: 'Low-stock products',
    value: '42',
    trend: 'up',
    delta: '+6 since Monday',
    isPolarityInverted: true,
    icon: 'warning-circle',
    history: [31, 33, 36, 35, 38, 40, 42],
    historyLabel: 'Low-stock products, last 7 days',
    historyFormat: { maximumFractionDigits: 0 }
  },
  {
    label: 'Out of stock',
    value: '7',
    trend: 'down',
    delta: '−3 since Monday',
    isPolarityInverted: true,
    icon: 'x-circle',
    history: [12, 11, 10, 10, 9, 8, 7],
    historyLabel: 'Out-of-stock products, last 7 days',
    historyFormat: { maximumFractionDigits: 0 }
  }
];

/* ------------------------------------------------------------ Stock movement */

/** Units received and shipped per week, all warehouses: `al-line-chart`, x is time. */
export const MOVEMENT_SERIES: ALChartSeries[] = [
  { key: 'received', label: 'Received' },
  { key: 'shipped', label: 'Shipped' }
];

export const MOVEMENT: ALChartRow[] = [
  { week: '2026-09-07', received: 2140, shipped: 1982 },
  { week: '2026-09-14', received: 1875, shipped: 2231 },
  { week: '2026-09-21', received: 2402, shipped: 2118 },
  { week: '2026-09-28', received: 1960, shipped: 2305 },
  { week: '2026-10-05', received: 2215, shipped: 2264 },
  { week: '2026-10-12', received: 2530, shipped: 2410 },
  { week: '2026-10-19', received: 2318, shipped: 2502 },
  { week: '2026-10-26', received: 2694, shipped: 2388 },
  { week: '2026-11-02', received: 2205, shipped: 2620 },
  { week: '2026-11-09', received: 2780, shipped: 2577 },
  { week: '2026-11-16', received: 2412, shipped: 2710 },
  { week: '2026-11-23', received: 2105, shipped: 2864 }
];

/** The chart's range picker: pressed buttons in the chart's `actions` slot. */
export const MOVEMENT_RANGES = [
  { label: '1 month', isPressed: false },
  { label: '3 months', isPressed: true },
  { label: '6 months', isPressed: false }
];

/* ------------------------------------------------------ Stock value by category */

/** Stock value at cost per category: ranked `al-bar-chart` bars. Adds up to the $2.48M KPI. */
export const CATEGORY_VALUE: ALChartRow[] = [
  { category: 'Electronics', value: 942_000 },
  { category: 'Home and garden', value: 720_000 },
  { category: 'Apparel', value: 611_000 },
  { category: 'Sports and outdoors', value: 148_000 },
  { category: 'Other', value: 59_000 }
];

export const CATEGORY_SERIES: ALChartSeries[] = [{ key: 'value', label: 'Stock value' }];

/* --------------------------------------------------------- Warehouse capacity */

/**
 * How full each warehouse is, in percent. One threshold set for all four meters (lower is better:
 * `optimum` 0): under 75% success, 75% to 90% warning, over 90% danger.
 */
export const CAPACITY_THRESHOLDS = { max: 100, low: 75, high: 90, optimum: 0 };

export const WAREHOUSES = [
  { name: 'Austin', used: 93, valueText: '93% full, over the 90% limit' },
  { name: 'Reno', used: 82, valueText: '82% full' },
  { name: 'Columbus', used: 61, valueText: '61% full' },
  { name: 'Newark', used: 48, valueText: '48% full' }
];

/* ------------------------------------------------------- Open purchase orders */

export const PURCHASE_ORDERS: {
  id: string;
  supplier: string;
  status: string;
  variant: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
}[] = [
  { id: 'PO-1046', supplier: 'Acme Supply Co.', status: 'In transit', variant: 'info' },
  { id: 'PO-1045', supplier: 'Northwind Traders', status: 'Delayed', variant: 'warning' },
  { id: 'PO-1044', supplier: 'Globex', status: 'Confirmed', variant: 'success' },
  { id: 'PO-1043', supplier: 'Initech Components', status: 'Awaiting approval', variant: 'neutral' }
];

/* -------------------------------------------------------------- Stock levels */

/** Filter options for the table's selects. `value` is what `al-select` reports. */
export const CATEGORIES = [
  { value: 'electronics', label: 'Electronics' },
  { value: 'home-garden', label: 'Home and garden' },
  { value: 'apparel', label: 'Apparel' },
  { value: 'sports-outdoors', label: 'Sports and outdoors' },
  { value: 'other', label: 'Other' }
];

export const STOCK_STATUSES = [
  { value: 'in', label: 'In stock' },
  { value: 'low', label: 'Low stock' },
  { value: 'out', label: 'Out of stock' }
];

export const WAREHOUSE_OPTIONS = [
  { value: 'all', label: 'All warehouses' },
  { value: 'austin', label: 'Austin' },
  { value: 'reno', label: 'Reno' },
  { value: 'columbus', label: 'Columbus' },
  { value: 'newark', label: 'Newark' }
];

/**
 * The stock table's columns. The stock-level meter's thresholds ARE the status rule, so the
 * bar and the badge can never disagree: nothing on hand is below `low` (danger, "Out of stock"),
 * 1 up to the row's reorder point is between `low` and `high` (warning, "Low stock"), and above
 * the reorder point is the optimum region towards `capacity` (success, "In stock").
 */
export const STOCK_COLUMNS: ALTableColumn[] = [
  { key: 'product', label: 'Product', isSortable: true, cellType: 'link', hrefKey: 'url' },
  { key: 'statusText', label: 'Status', cellType: 'badge', statusKey: 'status' },
  { key: 'onHandText', label: 'On hand', isSortable: true, cellType: 'numeric' },
  {
    key: 'onHand',
    label: 'Stock level',
    cellType: 'meter',
    low: 1,
    highKey: 'reorderPoint',
    maxKey: 'capacity',
    optimumKey: 'capacity',
    valueTextKey: 'levelText',
    /* Two of the largest space step (128px), so the meter column scales with the spacing scale. */
    width: 'calc(2 * var(--al-theme-space-super))'
  },
  { key: 'reorderPointText', label: 'Reorder at', cellType: 'numeric' },
  { key: 'value', label: 'Stock value', isSortable: true, cellType: 'numeric' },
  { key: 'warehouse', label: 'Warehouse' },
  { key: 'sku', label: 'SKU' }
];

/** One warehouse's stock of one product, as the API returns it (unit cost kept for the value). */
interface StockRecord {
  sku: string;
  product: string;
  warehouse: string;
  onHand: number;
  reorderPoint: number;
  capacity: number;
  unitCost: number;
}

const RECORDS: StockRecord[] = [
  { sku: 'EL-2318', product: '27-inch 4K monitor', warehouse: 'Reno', onHand: 0, reorderPoint: 25, capacity: 120, unitCost: 289 },
  { sku: 'EL-1964', product: 'Aluminum laptop stand', warehouse: 'Reno', onHand: 0, reorderPoint: 20, capacity: 150, unitCost: 33 },
  { sku: 'EL-1042', product: 'USB-C dock, 7-in-1', warehouse: 'Austin', onHand: 8, reorderPoint: 40, capacity: 240, unitCost: 64 },
  { sku: 'EL-0921', product: 'Bluetooth speaker', warehouse: 'Newark', onHand: 17, reorderPoint: 35, capacity: 220, unitCost: 39.9 },
  { sku: 'EL-0654', product: 'Wireless mouse', warehouse: 'Columbus', onHand: 31, reorderPoint: 80, capacity: 600, unitCost: 21.4 },
  { sku: 'EL-2046', product: 'Portable SSD, 1 TB', warehouse: 'Newark', onHand: 58, reorderPoint: 30, capacity: 200, unitCost: 84 },
  { sku: 'EL-1733', product: '1080p webcam', warehouse: 'Reno', onHand: 96, reorderPoint: 40, capacity: 250, unitCost: 46 },
  { sku: 'EL-1190', product: 'Mechanical keyboard', warehouse: 'Columbus', onHand: 146, reorderPoint: 50, capacity: 400, unitCost: 78.5 },
  { sku: 'EL-0877', product: 'Noise-cancelling headphones', warehouse: 'Austin', onHand: 212, reorderPoint: 60, capacity: 300, unitCost: 112 },
  { sku: 'EL-1508', product: 'Smart plug, 4-pack', warehouse: 'Austin', onHand: 342, reorderPoint: 100, capacity: 500, unitCost: 27.5 }
];

const count = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const STATUS = {
  out: { statusText: 'Out of stock', status: 'danger' },
  low: { statusText: 'Low stock', status: 'warning' },
  in: { statusText: 'In stock', status: 'success' }
} as const;

/** The same rule the stock-level meter draws (see `STOCK_COLUMNS`). */
const statusOf = ({ onHand, reorderPoint }: StockRecord) =>
  onHand === 0 ? STATUS.out : onHand <= reorderPoint ? STATUS.low : STATUS.in;

/**
 * The first page of Electronics, lowest stock first (`sortKey="onHandText"`,
 * `sortDirection="ascending"`), as the table receives it: display text for the text and numeric
 * cells, raw numbers for the meter.
 */
export const STOCK_ROWS: ALTableRow[] = RECORDS.map((record) => ({
  sku: record.sku,
  product: record.product,
  url: `#products/${record.sku}`,
  warehouse: record.warehouse,
  onHand: record.onHand,
  onHandText: count.format(record.onHand),
  reorderPoint: record.reorderPoint,
  reorderPointText: count.format(record.reorderPoint),
  capacity: record.capacity,
  levelText: `${count.format(record.onHand)} of ${count.format(record.capacity)}, reorder at ${count.format(record.reorderPoint)}`,
  value: usd.format(record.onHand * record.unitCost),
  ...statusOf(record)
}));

/** Every Electronics row the filters match, for the pager: this page is the first 10. */
export const STOCK_TOTAL = 1204;
