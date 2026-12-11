import { html } from 'lit';
import '../card/card';
import '../delta/delta';
import '../layout/layout';
import '../stat/stat';
import '../table/table';
import './sparkline';

/*
 * `values` is bound as a JSON attribute (`values=${JSON.stringify(…)}`) and the booleans with
 * `?`: the docs site serialises the Default story to static markup, and only attribute
 * bindings survive that. A sparkline takes the width of its container, so each story places it
 * where it is used: a grid column, a KPI card, a table cell.
 */

/** Inventory value at each week's close, last 12 weeks. */
const INVENTORY_VALUE = [2.31, 2.35, 2.33, 2.38, 2.41, 2.37, 2.44, 2.46, 2.43, 2.47, 2.45, 2.48].map((v) => v * 1e6);
const COMPACT_USD = JSON.stringify({ style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });

/** Low-stock items at each day's close, last 14 days. Lower is better. */
const LOW_STOCK = [31, 33, 32, 36, 35, 38, 37, 40, 39, 41, 40, 43, 41, 42];

/** Portfolio value through today, thousands of dollars. */
const PORTFOLIO_TODAY = [245.1, 245.9, 245.3, 246.2, 246.8, 246.2, 247.0, 247.5, 247.2, 247.9, 248.4, 248.1, 248.8, 248.3];

/** Return rate per week, a measure that fell. */
const RETURN_RATE = [0.061, 0.058, 0.06, 0.055, 0.052, 0.054, 0.049, 0.047, 0.05, 0.046, 0.044, 0.043];

const meta = {
  title: 'Atoms/Sparkline',
  component: 'al-sparkline',
  parameters: { status: { type: 'beta' } },
  tags: ['autodocs'],
  argTypes: {
    trend: { control: 'radio', options: ['none', 'up', 'down'] },
    size: { control: 'radio', options: ['sm', 'md'] },
    hasArea: { control: 'boolean' },
    isPolarityInverted: { control: 'boolean' }
  },
  args: { label: 'Inventory value, last 12 weeks', trend: 'none', size: 'sm', hasArea: false, isPolarityInverted: false },
  render: (args) => html`
    <al-layout variant="grid" columns="3" gap="lg">
      <al-sparkline
        label=${args.label}
        trend=${args.trend}
        size=${args.size}
        ?hasArea=${args.hasArea}
        ?isPolarityInverted=${args.isPolarityInverted}
        valueFormat=${COMPACT_USD}
        values=${JSON.stringify(INVENTORY_VALUE)}
      ></al-sparkline>
    </al-layout>
  `
};
export default meta;

/** No trend: the muted line with the latest point in the accent colour, supporting the figure beside it. */
export const Default = {};

/**
 * `trend` colours the line: up in the positive colour, down in the negative one. It is set,
 * never inferred, because "up" depends on the reference point you compare with.
 */
export const Trends = {
  render: () => html`
    <al-layout variant="grid" columns="3" gap="lg">
      <al-layout gap="xs">
        <span class="al-u-recipe-typography-body-xs">Inventory value (up)</span>
        <al-sparkline label="Inventory value, last 12 weeks" trend="up" valueFormat=${COMPACT_USD} values=${JSON.stringify(INVENTORY_VALUE)}></al-sparkline>
      </al-layout>
      <al-layout gap="xs">
        <span class="al-u-recipe-typography-body-xs">Return rate (down)</span>
        <al-sparkline
          label="Return rate, last 12 weeks"
          trend="down"
          valueFormat=${JSON.stringify({ style: 'percent', maximumFractionDigits: 1 })}
          values=${JSON.stringify(RETURN_RATE)}
        ></al-sparkline>
      </al-layout>
      <al-layout gap="xs">
        <span class="al-u-recipe-typography-body-xs">Inventory value (none)</span>
        <al-sparkline label="Inventory value, last 12 weeks" valueFormat=${COMPACT_USD} values=${JSON.stringify(INVENTORY_VALUE)}></al-sparkline>
      </al-layout>
    </al-layout>
  `
};

/**
 * Lower is better: low-stock items rose, so `isPolarityInverted` draws the rise in the negative
 * colour, and a falling return rate in the positive one. The summary still says what happened.
 */
export const PolarityInverted = {
  render: () => html`
    <al-layout variant="grid" columns="3" gap="lg">
      <al-layout gap="xs">
        <span class="al-u-recipe-typography-body-xs">Low-stock items (up, worse)</span>
        <al-sparkline label="Low-stock items, last 14 days" trend="up" isPolarityInverted values=${JSON.stringify(LOW_STOCK)}></al-sparkline>
      </al-layout>
      <al-layout gap="xs">
        <span class="al-u-recipe-typography-body-xs">Return rate (down, better)</span>
        <al-sparkline
          label="Return rate, last 12 weeks"
          trend="down"
          isPolarityInverted
          valueFormat=${JSON.stringify({ style: 'percent', maximumFractionDigits: 1 })}
          values=${JSON.stringify(RETURN_RATE)}
        ></al-sparkline>
      </al-layout>
    </al-layout>
  `
};

/**
 * Under a KPI: `size="md"` with `hasArea`, directly below the stat it explains. The stat carries
 * the number and the change; the sparkline carries the shape of the day.
 */
export const WithStat = {
  render: () => html`
    <al-layout variant="grid" columns="2" gap="lg">
      <al-layout gap="sm">
        <al-stat label="Portfolio value" value="$248,312.04" trend="up" delta="+$3,214.55 (+1.31%) today"></al-stat>
        <al-sparkline
          label="Portfolio value today"
          size="md"
          trend="up"
          hasArea
          valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
          values=${JSON.stringify(PORTFOLIO_TODAY.map((v) => v * 1000))}
        ></al-sparkline>
      </al-layout>
    </al-layout>
  `
};

/** sm (24px) beside text and in table rows; md (40px) under a KPI value. */
export const Sizes = {
  render: () => html`
    <al-layout variant="grid" columns="3" gap="lg">
      <al-sparkline label="Inventory value, last 12 weeks, small" size="sm" valueFormat=${COMPACT_USD} values=${JSON.stringify(INVENTORY_VALUE)}></al-sparkline>
      <al-sparkline label="Inventory value, last 12 weeks, medium" size="md" valueFormat=${COMPACT_USD} values=${JSON.stringify(INVENTORY_VALUE)}></al-sparkline>
    </al-layout>
  `
};

/** `null` is a gap, never a zero: two missing weeks break the line. */
export const Gaps = {
  render: () => html`
    <al-layout variant="grid" columns="3" gap="lg">
      <al-sparkline
        label="Inventory value, last 12 weeks, two weeks not counted"
        valueFormat=${COMPACT_USD}
        values=${JSON.stringify([2.31e6, 2.35e6, null, null, 2.41e6, 2.37e6, 2.44e6, 2.46e6, 2.43e6, 2.47e6, 2.45e6, 2.48e6])}
      ></al-sparkline>
    </al-layout>
  `
};

const WATCHLIST = [
  { symbol: 'AAPL', price: '$188.60', change: '+0.92%', trend: 'up', closes: [181.2, 182.4, 181.9, 183.6, 184.1, 183.3, 185.7, 186.2, 185.4, 187.0, 186.6, 188.6] },
  { symbol: 'MSFT', price: '$412.35', change: '+0.41%', trend: 'up', closes: [398.1, 401.5, 403.2, 400.8, 404.9, 406.3, 405.1, 408.7, 410.2, 409.4, 410.7, 412.35] },
  { symbol: 'NVDA', price: '$139.18', change: '−1.74%', trend: 'down', closes: [146.2, 144.8, 145.9, 143.1, 142.6, 143.9, 141.7, 142.3, 140.8, 141.6, 141.6, 139.18] },
  { symbol: 'JNJ', price: '$155.21', change: '−0.22%', trend: 'down', closes: [158.9, 158.2, 157.6, 158.1, 157.3, 156.8, 157.1, 156.2, 155.9, 156.4, 155.55, 155.21] }
];

/**
 * A watchlist: a "Last 12 days" column of small sparklines beside the price and an `al-delta`
 * for the day's change. Each sparkline is named for its row, because the column header is not
 * part of its accessible name.
 */
export const InTable = {
  render: () => {
    const data = WATCHLIST.map((row) => {
      const spark = document.createElement('al-sparkline');
      spark.setAttribute('label', `${row.symbol}, last 12 days`);
      spark.setAttribute('trend', row.trend);
      spark.setAttribute('valueFormat', JSON.stringify({ style: 'currency', currency: 'USD' }));
      spark.setAttribute('values', JSON.stringify(row.closes));
      const delta = document.createElement('al-delta');
      delta.setAttribute('value', row.change);
      delta.setAttribute('trend', row.trend);
      return { symbol: row.symbol, price: row.price, change: delta, trend: spark };
    });
    return html`
      <al-table
        caption="Watchlist"
        rowKey="symbol"
        .columns=${[
          { key: 'symbol', label: 'Symbol' },
          { key: 'price', label: 'Price', align: 'end' },
          { key: 'change', label: 'Day', align: 'end' },
          { key: 'trend', label: 'Last 12 days', width: '9rem' }
        ]}
        .data=${data}
      ></al-table>
    `;
  }
};
