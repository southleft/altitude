import { html } from 'lit';
import '../layout/layout';
import '../table/table';
import './delta';

/*
 * Every binding below is an explicit attribute (`value=${…}`) or boolean
 * (`?isPolarityInverted=${…}`) rather than `spread(args)`: the docs site
 * serialises the Default story to static markup, and both forms survive that.
 */
const meta = {
  title: 'Atoms/Delta',
  component: 'al-delta',
  parameters: { status: { type: 'beta' } },
  tags: ['autodocs'],
  argTypes: {
    trend: { control: 'radio', options: ['none', 'up', 'down'] },
    size: { control: 'radio', options: ['sm', 'md', 'lg'] },
    isPolarityInverted: { control: 'boolean' }
  },
  args: { value: '+0.42%', trend: 'up', size: 'md', isPolarityInverted: false },
  render: (args) => html`
    <al-delta
      value=${args.value}
      trend=${args.trend}
      size=${args.size}
      ?isPolarityInverted=${args.isPolarityInverted}
    ></al-delta>
  `
};
export default meta;

/** A gain: up caret, success ink. */
export const Default = {};

/** A loss: down caret, danger ink. The value carries its own sign (a true minus, U+2212). */
export const Down = { args: { value: '−0.18%', trend: 'down' } };

/** No change: no caret, neutral ink, nothing extra announced. */
export const Unchanged = { args: { value: '0.00%', trend: 'none' } };

/**
 * Lower is better. Latency went up, so the up caret is drawn in danger ink;
 * the caret and the announced "Up" still say what literally happened.
 */
export const PolarityInverted = {
  render: () => html`
    <al-layout direction="row" gap="lg" align="center">
      <al-delta value="+38 ms" trend="up" isPolarityInverted></al-delta>
      <al-delta value="−12 ms" trend="down" isPolarityInverted></al-delta>
    </al-layout>
  `
};

/** sm, md and lg beside type of the same size. */
export const Sizes = {
  render: () => html`
    <al-layout gap="md">
      <al-layout direction="row" gap="xs" align="center">
        <span class="al-u-recipe-typography-body-xs">Day change</span>
        <al-delta size="sm" value="+$3,214.55" trend="up"></al-delta>
      </al-layout>
      <al-layout direction="row" gap="xs" align="center">
        <span class="al-u-recipe-typography-body-sm">Day change</span>
        <al-delta size="md" value="+$3,214.55" trend="up"></al-delta>
      </al-layout>
      <al-layout direction="row" gap="xs" align="center">
        <span class="al-u-recipe-typography-body-md">Day change</span>
        <al-delta size="lg" value="+$3,214.55" trend="up"></al-delta>
      </al-layout>
    </al-layout>
  `
};

/** An index strip: name, level, move. Each move reads "Up +0.42%" to a screen reader. */
export const TickerStrip = {
  render: () => html`
    <al-layout direction="row" wrap gap="lg" align="center">
      <al-layout direction="row" gap="xs" align="center">
        <span class="al-u-recipe-typography-body-sm-bold">S&amp;P 500</span>
        <span class="al-u-recipe-typography-body-sm al-u-tabular-nums">5,912.17</span>
        <al-delta value="+0.42%" trend="up"></al-delta>
      </al-layout>
      <al-layout direction="row" gap="xs" align="center">
        <span class="al-u-recipe-typography-body-sm-bold">Nasdaq</span>
        <span class="al-u-recipe-typography-body-sm al-u-tabular-nums">19,003.65</span>
        <al-delta value="−0.18%" trend="down"></al-delta>
      </al-layout>
      <al-layout direction="row" gap="xs" align="center">
        <span class="al-u-recipe-typography-body-sm-bold">Dow Jones</span>
        <span class="al-u-recipe-typography-body-sm al-u-tabular-nums">44,736.57</span>
        <al-delta value="0.00%" trend="none"></al-delta>
      </al-layout>
    </al-layout>
  `
};

const POSITIONS = [
  { symbol: 'AAPL', qty: '120', marketValue: '$22,632.00', pl: 4586.4 },
  { symbol: 'MSFT', qty: '60', marketValue: '$25,431.60', pl: 5335.2 },
  { symbol: 'NVDA', qty: '150', marketValue: '$20,880.00', pl: 3850.2 },
  { symbol: 'JNJ', qty: '90', marketValue: '$13,968.90', pl: -985.5 },
  { symbol: 'KO', qty: '200', marketValue: '$12,450.00', pl: 0 }
];

const signedUsd = (n: number) =>
  n === 0 ? '$0.00' : `${n > 0 ? '+' : '−'}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

/**
 * A P/L column. The cell is an `al-delta` node passed through `al-table`'s
 * `data`; the consumer decides the trend from the number and formats the text.
 * Tabular figures keep the right-aligned digits on their decimal places.
 */
export const InTable = {
  render: () => {
    const data = POSITIONS.map((row) => {
      const delta = document.createElement('al-delta');
      delta.setAttribute('value', signedUsd(row.pl));
      delta.setAttribute('trend', row.pl > 0 ? 'up' : row.pl < 0 ? 'down' : 'none');
      return { ...row, pl: delta };
    });
    return html`
      <al-table
        caption="Positions"
        rowKey="symbol"
        .columns=${[
          { key: 'symbol', label: 'Symbol' },
          { key: 'qty', label: 'Qty', align: 'end' },
          { key: 'marketValue', label: 'Market value', align: 'end' },
          { key: 'pl', label: 'Unrealized P/L', align: 'end' }
        ]}
        .data=${data}
      ></al-table>
    `;
  }
};
