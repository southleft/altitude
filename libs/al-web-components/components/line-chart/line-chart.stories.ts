import { html } from 'lit';
import '../button/button';
import '../card/card';
import '../layout/layout';
import './line-chart';

/*
 * Data and series are bound as JSON attributes (`data=${JSON.stringify(…)}`), not as
 * `.data=${…}` properties: the docs site serialises the Default story to static markup, and
 * only attribute bindings survive that. Both forms set the same property.
 */

/** Units received and shipped per week, all warehouses. */
const STOCK_MOVEMENT = [
  { week: '2026-10-05', inbound: 2140, outbound: 1982 },
  { week: '2026-10-12', inbound: 1875, outbound: 2231 },
  { week: '2026-10-19', inbound: 2402, outbound: 2118 },
  { week: '2026-10-26', inbound: 1960, outbound: 2305 },
  { week: '2026-11-02', inbound: 2210, outbound: 2088 },
  { week: '2026-11-09', inbound: 2050, outbound: 2174 },
  { week: '2026-11-16', inbound: 2330, outbound: 1996 },
  { week: '2026-11-23', inbound: 2185, outbound: 2290 }
];
const STOCK_SERIES = [
  { key: 'inbound', label: 'Received' },
  { key: 'outbound', label: 'Shipped' }
];

/** Portfolio value at each half hour of one trading day (instants in UTC). */
const PORTFOLIO_TODAY = [
  ['14:30', 245097.49],
  ['15:00', 245911.2],
  ['15:30', 245302.75],
  ['16:00', 246188.04],
  ['16:30', 246802.31],
  ['17:00', 246210.9],
  ['17:30', 246955.12],
  ['18:00', 247530.66],
  ['18:30', 247204.18],
  ['19:00', 247866.4],
  ['19:30', 248410.93],
  ['20:00', 248133.57],
  ['20:30', 248761.02],
  ['21:00', 248312.04]
].map(([time, value]) => ({ t: `2026-11-27T${time}:00Z`, value }));

/** Realized P/L per trading day: a measure that is a gain or a loss. */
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

/** Monthly revenue against plan. */
const REVENUE = [
  ['Jan', 1.82, 1.9],
  ['Feb', 1.76, 1.9],
  ['Mar', 2.04, 2.0],
  ['Apr', 2.11, 2.0],
  ['May', 2.32, 2.1],
  ['Jun', 2.28, 2.2],
  ['Jul', 2.19, 2.2],
  ['Aug', 2.41, 2.3],
  ['Sep', 2.56, 2.4],
  ['Oct', 2.48, 2.5],
  ['Nov', 2.71, 2.6]
].map(([month, revenue, plan]) => ({ month, revenue: (revenue as number) * 1e6, plan: (plan as number) * 1e6 }));

/** Units on hand per warehouse, weekly. */
const WAREHOUSES = ['Austin', 'Reno', 'Columbus', 'Savannah', 'Tacoma'];
const ON_HAND = [
  ['2026-10-05', 9120, 6410, 4880, 3920, 2610],
  ['2026-10-12', 8840, 6620, 5010, 3790, 2840],
  ['2026-10-19', 9310, 6180, 5240, 4105, 2770],
  ['2026-10-26', 9575, 6050, 4960, 4280, 3010],
  ['2026-11-02', 9205, 6390, 4720, 4410, 3190],
  ['2026-11-09', 8910, 6710, 4590, 4350, 3420],
  ['2026-11-16', 9480, 6930, 4810, 4520, 3380],
  ['2026-11-23', 9760, 7120, 5030, 4690, 3560]
].map(([week, ...units]) => Object.fromEntries([['week', week], ...WAREHOUSES.map((w, i) => [w.toLowerCase(), units[i]])]));

/** p50 and p95 latency at increasing load: a linear x axis. */
const LATENCY = [
  [100, 42, 88],
  [200, 44, 92],
  [400, 47, 101],
  [800, 55, 128],
  [1600, 71, 196],
  [2400, 96, 288],
  [3200, 138, 455]
].map(([rps, p50, p95]) => ({ rps, p50, p95 }));

/** Quarterly net promoter score: few points, so each is marked. */
const NPS = [
  { quarter: 'Q1 2025', score: 31 },
  { quarter: 'Q2 2025', score: 34 },
  { quarter: 'Q3 2025', score: 29 },
  { quarter: 'Q4 2025', score: 38 },
  { quarter: 'Q1 2026', score: 41 },
  { quarter: 'Q2 2026', score: 39 },
  { quarter: 'Q3 2026', score: 44 }
];

/** Hourly cold-room temperature with a sensor outage (null) from 02:00 to 04:00. */
const COLD_ROOM = [3.1, 3.0, null, null, null, 3.6, 3.4, 3.2, 3.3, 3.5, 3.9, 4.2, 4.0].map((celsius, hour) => ({
  t: `2026-11-27T${String(hour).padStart(2, '0')}:00:00`,
  celsius
}));

const meta = {
  title: 'Molecules/Line Chart',
  component: 'al-line-chart',
  parameters: { status: { type: 'beta' } },
  tags: ['autodocs'],
  argTypes: {
    size: { control: 'radio', options: ['sm', 'md', 'lg'] },
    xType: { control: 'radio', options: ['category', 'time', 'linear'] },
    hasArea: { control: 'boolean' },
    hasMarkers: { control: 'boolean' },
    isTableVisible: { control: 'boolean' }
  },
  args: {
    heading: 'Stock movement',
    description: 'Units received and shipped per week, all warehouses',
    xKey: 'week',
    xType: 'time',
    xLabel: 'Week of',
    size: 'md',
    hasArea: false,
    hasMarkers: false,
    isTableVisible: false
  },
  render: (args) => html`
    <al-line-chart
      heading=${args.heading}
      description=${args.description}
      xKey=${args.xKey}
      xType=${args.xType}
      xLabel=${args.xLabel}
      size=${args.size}
      ?hasArea=${args.hasArea}
      ?hasMarkers=${args.hasMarkers}
      ?isTableVisible=${args.isTableVisible}
      xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      series=${JSON.stringify(STOCK_SERIES)}
      data=${JSON.stringify(STOCK_MOVEMENT)}
    ></al-line-chart>
  `
};
export default meta;

/** Two series on a time axis: the legend names them and so do the labels at the line ends. */
export const Default = {};

/**
 * One series with `hasArea`: no legend (the heading names it) and the latest value at the line
 * end. An area normally starts the value axis at zero; `valueMin` and `valueMax` override that
 * for an intraday value, where a zero baseline would flatten the day into a straight line.
 */
export const AreaSingleSeries = {
  render: () => html`
    <al-line-chart
      heading="Portfolio value"
      description="Today, at each half hour, Eastern Time"
      xKey="t"
      xType="time"
      xLabel="Time"
      hasArea
      valueMin="244000"
      valueMax="249000"
      xFormat=${JSON.stringify({ hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD' })}
      series=${JSON.stringify([{ key: 'value', label: 'Portfolio value' }])}
      data=${JSON.stringify(PORTFOLIO_TODAY)}
    ></al-line-chart>
  `
};

/**
 * A signed series (`isSigned`): gains in the positive colour above the zero line, losses in the
 * negative colour below it, meeting exactly on zero. Position carries the sign as well as hue.
 */
export const SignedAroundZero = {
  render: () => html`
    <al-line-chart
      heading="Realized P/L"
      description="Per trading day, November"
      xKey="day"
      xType="time"
      xLabel="Day"
      hasArea
      xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', signDisplay: 'exceptZero', maximumFractionDigits: 0 })}
      series=${JSON.stringify([{ key: 'pl', label: 'Realized P/L', isSigned: true }])}
      data=${JSON.stringify(DAILY_PL)}
    ></al-line-chart>
  `
};

/**
 * Categories in their own order, and a muted comparison series (`isMuted`) for the plan, so the
 * actual figure stays the one in colour. The axis reaches millions, so its labels go compact.
 */
export const CategoryWithMutedComparison = {
  render: () => html`
    <al-line-chart
      heading="Revenue against plan"
      description="Per month, this year"
      xKey="month"
      xLabel="Month"
      hasMarkers
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
      series=${JSON.stringify([
        { key: 'revenue', label: 'Revenue' },
        { key: 'plan', label: 'Plan', isMuted: true }
      ])}
      data=${JSON.stringify(REVENUE)}
    ></al-line-chart>
  `
};

/**
 * Five series: slots 1 to 5 in order, legend only. Past four series the end labels would crowd
 * each other, so the legend and the readout carry the names.
 */
export const FiveSeries = {
  render: () => html`
    <al-line-chart
      heading="Units on hand by warehouse"
      description="Weekly count"
      xKey="week"
      xType="time"
      xLabel="Week of"
      size="lg"
      xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
      series=${JSON.stringify(WAREHOUSES.map((w) => ({ key: w.toLowerCase(), label: w })))}
      data=${JSON.stringify(ON_HAND)}
    ></al-line-chart>
  `
};

/**
 * Two warehouses after a filter. `colorSlot` pins each to the slot it had in the full chart
 * (Columbus 3, Tacoma 5), so a reader who learned the colours is not misled.
 */
export const PinnedColours = {
  render: () => html`
    <al-line-chart
      heading="Units on hand, filtered"
      description="Columbus and Tacoma keep their colours from the full chart"
      xKey="week"
      xType="time"
      xLabel="Week of"
      xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
      series=${JSON.stringify([
        { key: 'columbus', label: 'Columbus', colorSlot: 3 },
        { key: 'tacoma', label: 'Tacoma', colorSlot: 5 }
      ])}
      data=${JSON.stringify(ON_HAND)}
    ></al-line-chart>
  `
};

/** A linear x axis: points spaced by their value, with clean ticks between them. */
export const LinearX = {
  render: () => html`
    <al-line-chart
      heading="Latency under load"
      description="Checkout API, by requests per second"
      xKey="rps"
      xType="linear"
      xLabel="Requests per second"
      hasMarkers
      xFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      valueFormat=${JSON.stringify({ style: 'unit', unit: 'millisecond', maximumFractionDigits: 0 })}
      series=${JSON.stringify([
        { key: 'p50', label: 'p50' },
        { key: 'p95', label: 'p95' }
      ])}
      data=${JSON.stringify(LATENCY)}
    ></al-line-chart>
  `
};

/** Few points, so `hasMarkers` shows which were measured. */
export const Markers = {
  render: () => html`
    <al-line-chart
      heading="Net promoter score"
      description="Quarterly survey"
      xKey="quarter"
      xLabel="Quarter"
      size="sm"
      hasMarkers
      series=${JSON.stringify([{ key: 'score', label: 'NPS' }])}
      data=${JSON.stringify(NPS)}
    ></al-line-chart>
  `
};

/** `null` values are gaps, never zeros: the line breaks where the sensor was offline. */
export const Gaps = {
  render: () => html`
    <al-line-chart
      heading="Cold room temperature"
      description="Hourly, overnight; the sensor was offline from 02:00 to 04:00"
      xKey="t"
      xType="time"
      xLabel="Time"
      size="sm"
      valueMin="0"
      xFormat=${JSON.stringify({ hour: 'numeric' })}
      valueFormat=${JSON.stringify({ style: 'unit', unit: 'celsius', maximumFractionDigits: 1 })}
      series=${JSON.stringify([{ key: 'celsius', label: 'Temperature' }])}
      data=${JSON.stringify(COLD_ROOM)}
    ></al-line-chart>
  `
};

/** sm (160px), md (240px) and lg (360px) plots; the caption and legend sit outside that height. */
export const Sizes = {
  render: () => html`
    <al-layout gap="xl">
      ${(['sm', 'md', 'lg'] as const).map(
        (size) => html`
          <al-line-chart
            heading="Shipped, size ${size}"
            xKey="week"
            xType="time"
            size=${size}
            xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
            series=${JSON.stringify([{ key: 'outbound', label: 'Shipped' }])}
            data=${JSON.stringify(STOCK_MOVEMENT)}
          ></al-line-chart>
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
    <al-line-chart
      heading="Portfolio value"
      headingTagName="h2"
      xKey="t"
      xType="time"
      xLabel="Time"
      hasArea
      valueMin="244000"
      valueMax="249000"
      xFormat=${JSON.stringify({ hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
      series=${JSON.stringify([{ key: 'value', label: 'Portfolio value' }])}
      data=${JSON.stringify(PORTFOLIO_TODAY)}
    >
      <al-layout slot="actions" direction="row" gap="xs" role="group" aria-label="Range">
        <al-button size="sm" variant="tertiary" isPressed="true">1D</al-button>
        <al-button size="sm" variant="tertiary" isPressed="false">1W</al-button>
        <al-button size="sm" variant="tertiary" isPressed="false">1M</al-button>
      </al-layout>
    </al-line-chart>
  `
};

/** In a card on a dashboard: the card frames it, the chart's own caption names it. */
export const InCard = {
  render: () => html`
    <al-card>
      <al-line-chart
        heading="Stock movement"
        headingTagName="h2"
        description="Units received and shipped per week, all warehouses"
        xKey="week"
        xType="time"
        xLabel="Week of"
        xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
        series=${JSON.stringify(STOCK_SERIES)}
        data=${JSON.stringify(STOCK_MOVEMENT)}
      ></al-line-chart>
    </al-card>
  `
};

/** Nothing to plot: the `empty` slot replaces the plot, and the table toggle is hidden. */
export const Empty = {
  render: () => html`
    <al-line-chart heading="Returns" description="Units returned per week" xKey="week" xType="time" series=${JSON.stringify([{ key: 'units', label: 'Returned' }])} data="[]">
      <span slot="empty">No returns recorded this period.</span>
    </al-line-chart>
  `
};
