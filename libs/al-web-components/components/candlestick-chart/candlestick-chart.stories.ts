import { html } from 'lit';
import '../button/button';
import '../card/card';
import '../layout/layout';
import './candlestick-chart';

/*
 * Data and series are bound as JSON attributes (`data=${JSON.stringify(…)}`), not as
 * `.data=${…}` properties: the docs site serialises the Default story to static markup, and
 * only attribute bindings survive that. Both forms set the same property.
 */

/** AAPL, 30-minute bars through one session (instants in UTC; the market opens 14:30Z). */
const INTRADAY = [
  ['14:30', 187.11, 187.16, 186.48, 186.83, 6100000],
  ['15:00', 186.83, 187.06, 186.49, 186.51, 2763000],
  ['15:30', 186.51, 187.03, 185.45, 186.05, 3818000],
  ['16:00', 186.05, 186.51, 185.53, 186.12, 3151000],
  ['16:30', 186.12, 186.2, 185.05, 185.62, 4004000],
  ['17:00', 185.62, 186.57, 185.51, 186.24, 3030000],
  ['17:30', 186.24, 186.81, 185.48, 185.97, 2004000],
  ['18:00', 185.97, 186.78, 185.93, 186.5, 1658000],
  ['18:30', 186.5, 187.12, 185.99, 186.62, 3370000],
  ['19:00', 186.62, 186.97, 186.1, 186.52, 3450000],
  ['19:30', 186.52, 187.49, 186.25, 186.9, 1855000],
  ['20:00', 186.9, 187.17, 186.46, 186.54, 3599000],
  ['20:30', 186.54, 187.22, 186.31, 186.74, 5200000]
].map(([time, o, h, l, c, v]) => ({ t: `2026-11-30T${time}:00Z`, o, h, l, c, v }));

/** AAPL, daily bars for November, with a 5-day moving average of the close (no value for the first four days). */
const DAILY = [
  ['2026-11-02', 167.96, 167.99, 166.9, 167.34, 48020000, null],
  ['2026-11-03', 167.8, 170.36, 166.41, 170.05, 55470000, null],
  ['2026-11-04', 169.85, 170.06, 167.84, 169.41, 41090000, null],
  ['2026-11-05', 169.92, 172.23, 168.78, 171.54, 47200000, null],
  ['2026-11-06', 171.08, 171.64, 170.69, 171.45, 56120000, 169.96],
  ['2026-11-09', 171.69, 172.33, 171.33, 171.99, 58830000, 170.89],
  ['2026-11-10', 172.45, 175.24, 171.11, 174.12, 50050000, 171.7],
  ['2026-11-11', 173.7, 174.56, 171.43, 172.47, 67630000, 172.31],
  ['2026-11-12', 172.38, 174.44, 172.31, 173.75, 40320000, 172.76],
  ['2026-11-13', 174.14, 177.77, 173.87, 176.49, 49600000, 173.76],
  ['2026-11-16', 176.23, 177.87, 174.77, 176.52, 43930000, 174.67],
  ['2026-11-17', 176.3, 177.18, 175.65, 176.76, 38370000, 175.2],
  ['2026-11-18', 176.94, 177.7, 176.31, 176.72, 55800000, 176.05],
  ['2026-11-19', 176.96, 178.49, 176.59, 177.52, 49390000, 176.8],
  ['2026-11-20', 177.42, 179.97, 175.95, 179.59, 66500000, 177.42],
  ['2026-11-23', 179.68, 181.84, 179.27, 181.8, 54230000, 178.48],
  ['2026-11-24', 181.8, 185.61, 180.67, 184.04, 62480000, 179.93],
  ['2026-11-25', 183.81, 185.51, 183.73, 184.41, 48180000, 181.47],
  ['2026-11-27', 185.57, 187.59, 184.82, 186.52, 45640000, 183.27],
  ['2026-11-30', 187.11, 187.49, 185.05, 186.74, 44002000, 184.7]
].map(([date, open, high, low, close, volume, sma5]) => ({ date, open, high, low, close, volume, sma5 }));

const INTRADAY_FORMAT = { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' };

const meta = {
  title: 'Molecules/Candlestick Chart',
  component: 'al-candlestick-chart',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    size: { control: 'radio', options: ['sm', 'md', 'lg'] },
    hasVolume: { control: 'boolean' },
    isTableVisible: { control: 'boolean' }
  },
  args: {
    heading: 'AAPL · Apple Inc.',
    description: '30-minute bars, Nov 30, Eastern Time',
    size: 'lg',
    hasVolume: true,
    isTableVisible: false
  },
  render: (args) => html`
    <al-candlestick-chart
      heading=${args.heading}
      description=${args.description}
      size=${args.size}
      ?hasVolume=${args.hasVolume}
      ?isTableVisible=${args.isTableVisible}
      xKey="t"
      xLabel="Time"
      openKey="o"
      highKey="h"
      lowKey="l"
      closeKey="c"
      volumeKey="v"
      xFormat=${JSON.stringify(INTRADAY_FORMAT)}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD' })}
      volumeFormat=${JSON.stringify({ notation: 'compact', maximumFractionDigits: 2 })}
      data=${JSON.stringify(INTRADAY)}
    ></al-candlestick-chart>
  `
};
export default meta;

/**
 * One session in 30-minute bars with the volume pane below, as on the trader dashboard. Up
 * periods are hollow in the positive colour, down periods filled in the negative colour; the
 * volume has its own axis, never a second one on the prices.
 */
export const Default = {};

/**
 * Daily bars with a line drawn over the candles (`series`): a 5-day moving average of the
 * close, which has no value for the first four days. The legend names the line and the volume
 * pane.
 */
export const DailyWithMovingAverage = {
  render: () => html`
    <al-candlestick-chart
      heading="AAPL · Apple Inc."
      description="Daily, November"
      size="lg"
      hasVolume
      xKey="date"
      xLabel="Date"
      xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD' })}
      volumeFormat=${JSON.stringify({ notation: 'compact', maximumFractionDigits: 1 })}
      series=${JSON.stringify([{ key: 'sma5', label: '5-day average' }])}
      data=${JSON.stringify(DAILY)}
    ></al-candlestick-chart>
  `
};

/** Prices only, without `hasVolume`: the price pane takes the whole plot. */
export const PricesOnly = {
  render: () => html`
    <al-candlestick-chart
      heading="AAPL · Apple Inc."
      description="Daily, November"
      xKey="date"
      xLabel="Date"
      xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD' })}
      data=${JSON.stringify(DAILY)}
    ></al-candlestick-chart>
  `
};

/** sm (160px), md (240px) and lg (360px) plots, axes and volume pane included. */
export const Sizes = {
  render: () => html`
    <al-layout gap="xl">
      ${(['sm', 'md', 'lg'] as const).map(
        (size) => html`
          <al-candlestick-chart
            heading="AAPL, size ${size}"
            size=${size}
            hasVolume
            xKey="date"
            xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
            valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD' })}
            volumeFormat=${JSON.stringify({ notation: 'compact' })}
            data=${JSON.stringify(DAILY)}
          ></al-candlestick-chart>
        `
      )}
    </al-layout>
  `
};

/** Opened in its table view: time, open, high, low, close, change and volume for every period. */
export const TableView = {
  args: { isTableVisible: true }
};

/**
 * A range picker in the `actions` slot: pressed buttons in an `al-layout` row, grouped and named
 * for assistive technology. The page swaps `data` when the range changes; the table toggle
 * follows the picker.
 */
export const WithActions = {
  render: () => html`
    <al-candlestick-chart
      heading="AAPL · Apple Inc."
      headingTagName="h2"
      description="30-minute bars, Nov 30, Eastern Time"
      size="lg"
      hasVolume
      xKey="t"
      xLabel="Time"
      openKey="o"
      highKey="h"
      lowKey="l"
      closeKey="c"
      volumeKey="v"
      xFormat=${JSON.stringify(INTRADAY_FORMAT)}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD' })}
      volumeFormat=${JSON.stringify({ notation: 'compact', maximumFractionDigits: 2 })}
      data=${JSON.stringify(INTRADAY)}
    >
      <al-layout slot="actions" direction="row" gap="xs" role="group" aria-label="Chart range">
        <al-button size="sm" variant="tertiary" isPressed="true">1D</al-button>
        <al-button size="sm" variant="tertiary" isPressed="false">1W</al-button>
        <al-button size="sm" variant="tertiary" isPressed="false">1M</al-button>
      </al-layout>
    </al-candlestick-chart>
  `
};

/** In a card on a dashboard: the card frames it, the chart's own caption names it. */
export const InCard = {
  render: () => html`
    <al-card>
      <al-candlestick-chart
        heading="AAPL · Apple Inc."
        headingTagName="h2"
        description="Daily, November"
        hasVolume
        xKey="date"
        xLabel="Date"
        xFormat=${JSON.stringify({ month: 'short', day: 'numeric' })}
        valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD' })}
        volumeFormat=${JSON.stringify({ notation: 'compact' })}
        data=${JSON.stringify(DAILY)}
      ></al-candlestick-chart>
    </al-card>
  `
};

/** Nothing to draw: the `empty` slot replaces the plot, and the table toggle is hidden. */
export const Empty = {
  render: () => html`
    <al-candlestick-chart heading="AAPL · Apple Inc." description="30-minute bars, today" data="[]">
      <span slot="empty">The market has not opened yet.</span>
    </al-candlestick-chart>
  `
};
