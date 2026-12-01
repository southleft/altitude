import { html } from 'lit';
import '../button/button';
import '../card/card';
import '../layout/layout';
import './bar-chart';

/*
 * Data and series are bound as JSON attributes (`data=${JSON.stringify(…)}`), not as
 * `.data=${…}` properties: the docs site serialises the Default story to static markup, and
 * only attribute bindings survive that. Both forms set the same property.
 */

/** Units shipped per month, all warehouses. */
const SHIPPED = [
  ['Jan', 8120],
  ['Feb', 7640],
  ['Mar', 9210],
  ['Apr', 9480],
  ['May', 10120],
  ['Jun', 9870],
  ['Jul', 9350],
  ['Aug', 10440],
  ['Sep', 11020],
  ['Oct', 10760],
  ['Nov', 11630]
].map(([month, units]) => ({ month, units }));

/** Stock value by category: the inventory dashboard's ranked bars. */
const STOCK_VALUE = [
  { category: 'Electronics', value: 942000 },
  { category: 'Home and garden', value: 720000 },
  { category: 'Apparel', value: 611000 },
  { category: 'Other', value: 207000 }
];

/** Unrealized P/L by position: the trader dashboard's signed bars. */
const POSITION_PL = [
  { symbol: 'AAPL', pl: 4586.4 },
  { symbol: 'MSFT', pl: 5335.2 },
  { symbol: 'NVDA', pl: 3850.2 },
  { symbol: 'AMZN', pl: -1240.75 },
  { symbol: 'JNJ', pl: -985.5 }
];

/** Units received and shipped per warehouse, this month. */
const WAREHOUSE_FLOW = [
  { warehouse: 'Austin', received: 2140, shipped: 2382 },
  { warehouse: 'Reno', received: 1875, shipped: 1631 },
  { warehouse: 'Columbus', received: 1402, shipped: 1518 },
  { warehouse: 'Savannah', received: 1160, shipped: 1205 },
  { warehouse: 'Tacoma', received: 980, shipped: 874 }
];

/** Orders per month by sales channel: parts of a monthly total. */
const ORDERS_BY_CHANNEL = [
  ['Jun', 1820, 960, 410],
  ['Jul', 1760, 1010, 380],
  ['Aug', 1990, 1080, 455],
  ['Sep', 2140, 1120, 470],
  ['Oct', 2085, 1190, 520],
  ['Nov', 2410, 1265, 560]
].map(([month, web, retail, wholesale]) => ({ month, web, retail, wholesale }));
const CHANNELS = [
  { key: 'web', label: 'Web' },
  { key: 'retail', label: 'Retail' },
  { key: 'wholesale', label: 'Wholesale' }
];

/** Realized P/L per trading day: bars either side of zero on a time axis. */
const DAILY_PL = [
  ['2026-11-02', 1240],
  ['2026-11-03', -380],
  ['2026-11-04', 2210],
  ['2026-11-05', 560],
  ['2026-11-06', -1890],
  ['2026-11-09', -640],
  ['2026-11-10', 320],
  ['2026-11-11', 1475],
  ['2026-11-12', -220],
  ['2026-11-13', 980],
  ['2026-11-16', -2310],
  ['2026-11-17', -760],
  ['2026-11-18', 410],
  ['2026-11-19', 1830],
  ['2026-11-20', 2290],
  ['2026-11-23', -150],
  ['2026-11-24', -980],
  ['2026-11-25', 640],
  ['2026-11-26', 1120],
  ['2026-11-27', 3214.55]
].map(([day, pl]) => ({ day, pl }));

/** Revenue per quarter against the same quarter last year. */
const QUARTERLY_REVENUE = [
  { quarter: 'Q1', thisYear: 5.62e6, lastYear: 5.1e6 },
  { quarter: 'Q2', thisYear: 6.71e6, lastYear: 5.94e6 },
  { quarter: 'Q3', thisYear: 7.16e6, lastYear: 6.58e6 },
  { quarter: 'Q4', thisYear: 2.71e6, lastYear: 7.42e6 }
];

/** Best sellers with full product names, longer than a label column should be. */
const TOP_PRODUCTS = [
  { product: 'USB-C docking station with dual 4K HDMI output', units: 1284 },
  { product: 'Noise-cancelling wireless headphones', units: 1106 },
  { product: 'Mechanical keyboard, tenkeyless', units: 941 },
  { product: '27-inch monitor arm', units: 702 },
  { product: 'Laptop stand', units: 655 }
];

const meta = {
  title: 'Molecules/Bar Chart',
  component: 'al-bar-chart',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    orientation: { control: 'radio', options: ['vertical', 'horizontal'] },
    size: { control: 'radio', options: ['sm', 'md', 'lg'] },
    isStacked: { control: 'boolean' },
    hasValueLabels: { control: 'boolean' },
    isTableVisible: { control: 'boolean' }
  },
  args: {
    heading: 'Units shipped',
    description: 'Per month this year, all warehouses',
    xKey: 'month',
    xLabel: 'Month',
    orientation: 'vertical',
    size: 'md',
    isStacked: false,
    hasValueLabels: false,
    isTableVisible: false
  },
  render: (args) => html`
    <al-bar-chart
      heading=${args.heading}
      description=${args.description}
      xKey=${args.xKey}
      xLabel=${args.xLabel}
      orientation=${args.orientation}
      size=${args.size}
      ?isStacked=${args.isStacked}
      ?hasValueLabels=${args.hasValueLabels}
      ?isTableVisible=${args.isTableVisible}
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      series=${JSON.stringify([{ key: 'units', label: 'Units shipped' }])}
      data=${JSON.stringify(SHIPPED)}
    ></al-bar-chart>
  `
};
export default meta;

/** One series of columns over months: no legend (the heading names it), the axis compact past 10,000. */
export const Default = {};

/**
 * Ranked horizontal bars with their values at the tips, as on the inventory dashboard. Every bar
 * is labelled, so the value axis is left out; the names run down the left.
 */
export const HorizontalWithValueLabels = {
  render: () => html`
    <al-bar-chart
      heading="Stock value by category"
      description="At cost, all warehouses"
      orientation="horizontal"
      size="sm"
      xKey="category"
      xLabel="Category"
      hasValueLabels
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', notation: 'compact' })}
      series=${JSON.stringify([{ key: 'value', label: 'Stock value' }])}
      data=${JSON.stringify(STOCK_VALUE)}
    ></al-bar-chart>
  `
};

/**
 * A signed series (`isSigned`): gains in the positive colour to the right of zero, losses in the
 * negative colour to the left, each value written with its sign. Direction and sign carry the
 * polarity as well as hue.
 */
export const SignedAroundZero = {
  render: () => html`
    <al-bar-chart
      heading="Unrealized P/L by position"
      description="Open positions, at today's close"
      orientation="horizontal"
      xKey="symbol"
      xLabel="Symbol"
      hasValueLabels
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD' })}
      series=${JSON.stringify([{ key: 'pl', label: 'Unrealized P/L', isSigned: true }])}
      data=${JSON.stringify(POSITION_PL)}
    ></al-bar-chart>
  `
};

/** Two series side by side in each group, slots 1 and 2, named by the legend. */
export const Grouped = {
  render: () => html`
    <al-bar-chart
      heading="Stock movement by warehouse"
      description="Units received and shipped, November"
      xKey="warehouse"
      xLabel="Warehouse"
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      series=${JSON.stringify([
        { key: 'received', label: 'Received' },
        { key: 'shipped', label: 'Shipped' }
      ])}
      data=${JSON.stringify(WAREHOUSE_FLOW)}
    ></al-bar-chart>
  `
};

/**
 * Three channels stacked into each month's total (`isStacked`), the segments kept apart by a
 * surface gap and only the outermost rounded. With `hasValueLabels` each stack carries its total.
 */
export const Stacked = {
  render: () => html`
    <al-bar-chart
      heading="Orders by channel"
      description="Per month, last six months"
      xKey="month"
      xLabel="Month"
      isStacked
      hasValueLabels
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      series=${JSON.stringify(CHANNELS)}
      data=${JSON.stringify(ORDERS_BY_CHANNEL)}
    ></al-bar-chart>
  `
};

/** The same stacks laid out horizontally. */
export const StackedHorizontal = {
  render: () => html`
    <al-bar-chart
      heading="Orders by channel"
      description="Per month, last six months"
      orientation="horizontal"
      xKey="month"
      xLabel="Month"
      isStacked
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      series=${JSON.stringify(CHANNELS)}
      data=${JSON.stringify(ORDERS_BY_CHANNEL)}
    ></al-bar-chart>
  `
};

/**
 * Daily bars on a time axis, signed: each trading day takes one band, so weekends leave no gap,
 * and the day labels are thinned so none overlap.
 */
export const DailyOnTimeAxis = {
  render: () => html`
    <al-bar-chart
      heading="Realized P/L"
      description="Per trading day, November"
      xKey="day"
      xType="time"
      xLabel="Day"
      xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
      series=${JSON.stringify([{ key: 'pl', label: 'Realized P/L', isSigned: true }])}
      data=${JSON.stringify(DAILY_PL)}
    ></al-bar-chart>
  `
};

/**
 * A muted comparison series (`isMuted`) beside the actual figure, so this year stays the one in
 * colour. The axis reaches millions, so its labels go compact.
 */
export const MutedComparison = {
  render: () => html`
    <al-bar-chart
      heading="Revenue by quarter"
      description="This year against last year; Q4 to date"
      xKey="quarter"
      xLabel="Quarter"
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
      series=${JSON.stringify([
        { key: 'thisYear', label: 'This year' },
        { key: 'lastYear', label: 'Last year', isMuted: true }
      ])}
      data=${JSON.stringify(QUARTERLY_REVENUE)}
    ></al-bar-chart>
  `
};

/**
 * Category names longer than the label column (at most 40% of the chart's width) are shortened
 * with an ellipsis; the readout and the table view carry the full names.
 */
export const LongCategoryNames = {
  render: () => html`
    <al-bar-chart
      heading="Best sellers"
      description="Units sold, last 30 days"
      orientation="horizontal"
      xKey="product"
      xLabel="Product"
      hasValueLabels
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      series=${JSON.stringify([{ key: 'units', label: 'Units sold' }])}
      data=${JSON.stringify(TOP_PRODUCTS)}
    ></al-bar-chart>
  `
};

/** sm (160px), md (240px) and lg (360px) plots; the caption and legend sit outside that height. */
export const Sizes = {
  render: () => html`
    <al-layout gap="xl">
      ${(['sm', 'md', 'lg'] as const).map(
        (size) => html`
          <al-bar-chart
            heading="Units shipped, size ${size}"
            xKey="month"
            size=${size}
            valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
            series=${JSON.stringify([{ key: 'units', label: 'Units shipped' }])}
            data=${JSON.stringify(SHIPPED)}
          ></al-bar-chart>
        `
      )}
    </al-layout>
  `
};

/** Opened in its table view: every value, formatted as in the readout. */
export const TableView = {
  args: { isTableVisible: true }
};

/**
 * Controls in the `actions` slot: a range picker of pressed buttons in an `al-layout` row,
 * grouped and named for assistive technology. The table toggle follows them.
 */
export const WithActions = {
  render: () => html`
    <al-bar-chart
      heading="Orders by channel"
      headingTagName="h2"
      xKey="month"
      xLabel="Month"
      isStacked
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      series=${JSON.stringify(CHANNELS)}
      data=${JSON.stringify(ORDERS_BY_CHANNEL)}
    >
      <al-layout slot="actions" direction="row" gap="xs" role="group" aria-label="Range">
        <al-button size="sm" variant="tertiary" isPressed="false">3M</al-button>
        <al-button size="sm" variant="tertiary" isPressed="true">6M</al-button>
        <al-button size="sm" variant="tertiary" isPressed="false">1Y</al-button>
      </al-layout>
    </al-bar-chart>
  `
};

/** In a card on a dashboard: the card frames it, the chart's own caption names it. */
export const InCard = {
  render: () => html`
    <al-card>
      <al-bar-chart
        heading="Unrealized P/L by position"
        headingTagName="h2"
        orientation="horizontal"
        xKey="symbol"
        xLabel="Symbol"
        hasValueLabels
        valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', signDisplay: 'exceptZero' })}
        series=${JSON.stringify([{ key: 'pl', label: 'Unrealized P/L', isSigned: true }])}
        data=${JSON.stringify(POSITION_PL.slice(0, 4))}
      ></al-bar-chart>
    </al-card>
  `
};

/** Nothing to draw: the `empty` slot replaces the plot, and the table toggle is hidden. */
export const Empty = {
  render: () => html`
    <al-bar-chart heading="Returns by reason" description="Units returned this month" xKey="reason" series=${JSON.stringify([{ key: 'units', label: 'Returned' }])} data="[]">
      <span slot="empty">No returns recorded this month.</span>
    </al-bar-chart>
  `
};
