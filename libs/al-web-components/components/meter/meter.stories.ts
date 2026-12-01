import { html } from 'lit';
import '../card/card';
import '../heading/heading';
import '../layout/layout';
import '../table/table';
import './meter';

/*
 * Numbers are bound as attributes (`value=${…}`) rather than through
 * `spread(args)`, which drops numbers: the docs site serialises the Default
 * story to static markup, and attribute bindings survive that.
 */
const meta = {
  title: 'Atoms/Meter',
  component: 'al-meter',
  parameters: { status: { type: 'beta' } },
  tags: ['autodocs'],
  argTypes: {
    status: { control: 'radio', options: ['info', 'success', 'warning', 'danger'] },
    size: { control: 'radio', options: ['sm', 'md'] },
    isLabelHidden: { control: 'boolean' }
  },
  args: { label: 'Storage used', value: 64, max: 100, valueText: '64 GB of 100 GB', size: 'md', isLabelHidden: false },
  render: (args) => html`
    <al-meter
      label=${args.label}
      value=${args.value}
      max=${args.max}
      valueText=${args.valueText}
      size=${args.size}
      ?isLabelHidden=${args.isLabelHidden}
    ></al-meter>
  `
};
export default meta;

/** No thresholds, no judgement: the info fill. */
export const Default = {};

/**
 * Lower is better (`optimum` below `low`): under 85% is fine, 85–95% is a
 * warning, over 95% is danger. One meter per region.
 */
export const WarehouseCapacity = {
  render: () => html`
    <al-card>
      <al-heading slot="header" tagName="h2" variant="sm">Warehouse capacity</al-heading>
      <al-layout gap="sm">
        <al-meter label="Austin" value="97" max="100" low="85" high="95" optimum="0" valueText="97% full, over the 95% limit"></al-meter>
        <al-meter label="Reno" value="91" max="100" low="85" high="95" optimum="0" valueText="91% full"></al-meter>
        <al-meter label="Columbus" value="48" max="100" low="85" high="95" optimum="0" valueText="48% full"></al-meter>
      </al-layout>
    </al-card>
  `
};

/**
 * Higher is better (`optimum` above `high`): above the reorder point is
 * healthy, between the safety stock and the reorder point is a warning, below
 * the safety stock is danger.
 */
export const StockLevel = {
  render: () => html`
    <al-layout gap="sm">
      <al-meter label="USB-C dock" value="320" max="400" low="40" high="100" optimum="400" valueText="320 of 400 on hand"></al-meter>
      <al-meter label="27-inch monitor" value="64" max="400" low="40" high="100" optimum="400" valueText="64 of 400, below reorder point"></al-meter>
      <al-meter label="Laptop stand" value="12" max="400" low="40" high="100" optimum="400" valueText="12 of 400, below safety stock"></al-meter>
    </al-layout>
  `
};

/** Optimum in the middle: the band between low and high is good, either side is a warning. */
export const MiddleBand = {
  render: () => html`
    <al-layout gap="sm">
      <al-meter label="Humidity, server room" value="45" max="100" low="40" high="60" optimum="50" valueText="45% relative humidity"></al-meter>
      <al-meter label="Humidity, loading dock" value="72" max="100" low="40" high="60" optimum="50" valueText="72%, above the 60% band"></al-meter>
    </al-layout>
  `
};

/** `status` sets the colour directly, whatever the thresholds would say. */
export const Statuses = {
  render: () => html`
    <al-layout gap="sm">
      <al-meter status="info" label="Quota used" value="0.42" valueText="42%"></al-meter>
      <al-meter status="success" label="Orders shipped on time" value="0.97" valueText="97%"></al-meter>
      <al-meter status="warning" label="Returns pending inspection" value="0.58" valueText="58%"></al-meter>
      <al-meter status="danger" label="Discontinued stock remaining" value="0.81" valueText="81%"></al-meter>
    </al-layout>
  `
};

/** md (an 8px bar, 14px text) and sm (a 4px bar, 12px text). */
export const Sizes = {
  render: () => html`
    <al-layout gap="md">
      <al-meter size="md" label="Margin used" value="6400" max="25000" high="18000" optimum="0" valueText="$6,400 of $25,000"></al-meter>
      <al-meter size="sm" label="Margin used" value="6400" max="25000" high="18000" optimum="0" valueText="$6,400 of $25,000"></al-meter>
    </al-layout>
  `
};

/**
 * The label row hidden: the bar alone, still named "Margin used" and read as
 * "$6,400 of $25,000" by a screen reader.
 */
export const LabelHidden = {
  args: {
    label: 'Margin used',
    value: 6400,
    max: 25000,
    valueText: '$6,400 of $25,000 margin used',
    size: 'sm',
    isLabelHidden: true
  }
};

const STOCK = [
  { sku: 'DCK-01', product: 'USB-C dock', onHand: 320, capacity: 400 },
  { sku: 'MON-27', product: '27-inch monitor', onHand: 64, capacity: 400 },
  { sku: 'STD-02', product: 'Laptop stand', onHand: 12, capacity: 400 },
  { sku: 'KBD-11', product: 'Wireless keyboard', onHand: 188, capacity: 250 }
];

/**
 * A stock-level column: one small meter per row with its label hidden, since
 * the row already names the product. Each meter is still announced on its own
 * ("USB-C dock stock level, 320 of 400").
 */
export const InTable = {
  render: () => {
    const data = STOCK.map((row) => {
      const meter = document.createElement('al-meter');
      meter.setAttribute('size', 'sm');
      meter.setAttribute('islabelhidden', '');
      meter.setAttribute('label', `${row.product} stock level`);
      meter.setAttribute('value', String(row.onHand));
      meter.setAttribute('max', String(row.capacity));
      meter.setAttribute('low', String(row.capacity * 0.1));
      meter.setAttribute('high', String(row.capacity * 0.25));
      meter.setAttribute('optimum', String(row.capacity));
      meter.setAttribute('valueText', `${row.onHand} of ${row.capacity}`);
      return { ...row, onHand: String(row.onHand), level: meter };
    });
    return html`
      <al-table
        caption="Stock levels"
        rowKey="sku"
        .columns=${[
          { key: 'product', label: 'Product' },
          { key: 'onHand', label: 'On hand', align: 'end' },
          { key: 'level', label: 'Stock level', width: '10rem' }
        ]}
        .data=${data}
      ></al-table>
    `;
  }
};
