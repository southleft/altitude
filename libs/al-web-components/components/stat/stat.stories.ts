import { html, nothing } from 'lit';
import '../icon/icon';
import '../layout/layout';
import '../meter/meter';
import '../sparkline/sparkline';
import './stat';
import { registerIcons } from '../icon/registry';
import { currencyDollar, packageIcon, warningCircle, xCircle } from '../icon/glyphs';

registerIcons({ 'currency-dollar': currencyDollar, package: packageIcon, 'warning-circle': warningCircle, 'x-circle': xCircle });

const meta = {
  title: 'Molecules/Stat',
  component: 'al-stat',
  parameters: {
    status: { type: 'beta' }
  },
  argTypes: {
    trend: {
      control: 'radio',
      options: ['none', 'up', 'down']
    },
    size: {
      control: 'radio',
      options: ['md', 'lg']
    },
    isPolarityInverted: {
      control: 'boolean'
    }
  }
};

export default meta;

interface StatArgs {
  value?: string;
  label?: string;
  trend?: 'up' | 'down' | 'none';
  delta?: string;
  description?: string;
  size?: 'md' | 'lg';
  isPolarityInverted?: boolean;
}

const render = (args: StatArgs) => html`
  <al-stat
    value=${args.value ?? nothing}
    label=${args.label ?? nothing}
    trend=${args.trend ?? nothing}
    delta=${args.delta ?? nothing}
    description=${args.description ?? nothing}
    size=${args.size ?? nothing}
    ?isPolarityInverted=${args.isPolarityInverted}
  ></al-stat>
`;

export const Default = {
  args: { value: '64', label: 'Components' },
  render
};

export const TrendingUp = {
  args: { value: '87%', label: 'Adoption', trend: 'up', delta: '+12 pts' },
  render
};

/**
 * Fewer open issues is good news, so the down caret is drawn in success ink:
 * `isPolarityInverted` swaps only the colours. The caret and the announced
 * "Trending down" still follow `trend`.
 */
export const TrendingDown = {
  args: { value: '17', label: 'Open issues', trend: 'down', delta: '−4 this week', isPolarityInverted: true },
  render
};

export const WithDescription = {
  args: {
    value: '99.9%',
    label: 'Uptime',
    trend: 'up',
    delta: '+0.1%',
    description: 'Trailing 90-day average across all regions.'
  },
  render
};

/**
 * `slot="chart"` takes a word-sized chart under the change line. A sparkline
 * shows the value's recent shape; give it the same `trend` (and
 * `isPolarityInverted`) as the tile, and a `label` that says what it shows.
 */
export const WithSparkline = {
  render: () => html`
    <al-stat label="Inventory value" value="$2.48M" trend="up" delta="+4.1% vs last month">
      <al-icon slot="icon" name="currency-dollar"></al-icon>
      <al-sparkline
        slot="chart"
        size="md"
        trend="up"
        values="[2.31,2.35,2.33,2.38,2.41,2.44,2.48]"
        valueFormat='{"style":"currency","currency":"USD","notation":"compact","maximumFractionDigits":2}'
        label="Inventory value, last 7 weeks"
      ></al-sparkline>
    </al-stat>
  `
};

/**
 * An `al-meter` in the chart slot shows the value against a limit. With no
 * change line the chart takes the change line's offset below the label.
 */
export const WithMeter = {
  render: () => html`
    <al-stat label="Buying power" value="$18,450.00">
      <al-meter
        slot="chart"
        size="sm"
        label="Margin used"
        isLabelHidden
        value="6400"
        max="25000"
        high="18000"
        optimum="0"
        valueText="$6,400 of $25,000 margin used"
      ></al-meter>
    </al-stat>
  `
};

/**
 * `size="lg"` is the hero figure: the one number the page is about. Use it
 * once per dashboard, beside `md` tiles.
 */
export const Hero = {
  render: () => html`
    <al-stat
      size="lg"
      label="Portfolio value"
      value="$248,312.04"
      trend="up"
      delta="+$3,214.55 (+1.31%) today"
      description="As of 3:59:58 PM ET"
    >
      <al-sparkline
        slot="chart"
        size="md"
        hasArea
        trend="up"
        values="[244.1,244.9,245.3,246.8,246.2,247.5,248.3]"
        valueFormat='{"style":"currency","currency":"USD","notation":"compact"}'
        label="Portfolio value today"
        summary="up 1.31% since the open"
      ></al-sparkline>
    </al-stat>
  `
};

/**
 * A KPI band is an `al-layout` grid with span classes on each tile: one column
 * on phones, two from `md`, four from `xl`. No page CSS, no wrapper elements.
 * Low-stock and out-of-stock counts are lower-is-better, so their up and down
 * colours are inverted.
 */
export const KPIBand = {
  render: () => html`
    <al-layout variant="grid" columns="12" gap="md">
      <al-stat class="al-u-grid__item col:12 col:6@md col:3@xl" label="Total SKUs" value="4,812" trend="up" delta="+38 vs last month">
        <al-icon slot="icon" name="package"></al-icon>
      </al-stat>
      <al-stat class="al-u-grid__item col:12 col:6@md col:3@xl" label="Inventory value" value="$2.48M" trend="up" delta="+4.1% vs last month">
        <al-icon slot="icon" name="currency-dollar"></al-icon>
        <al-sparkline slot="chart" trend="up" values="[2.31,2.35,2.33,2.38,2.41,2.44,2.48]" label="Inventory value, last 7 weeks"></al-sparkline>
      </al-stat>
      <al-stat
        class="al-u-grid__item col:12 col:6@md col:3@xl"
        label="Low-stock items"
        value="42"
        trend="up"
        delta="+6 since Monday"
        isPolarityInverted
      >
        <al-icon slot="icon" name="warning-circle"></al-icon>
        <al-sparkline slot="chart" trend="up" isPolarityInverted values="[31,33,36,35,38,40,42]" label="Low-stock items, last 7 days"></al-sparkline>
      </al-stat>
      <al-stat
        class="al-u-grid__item col:12 col:6@md col:3@xl"
        label="Out of stock"
        value="7"
        trend="down"
        delta="−3 since Monday"
        isPolarityInverted
      >
        <al-icon slot="icon" name="x-circle"></al-icon>
      </al-stat>
    </al-layout>
  `
};
