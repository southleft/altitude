import { html } from 'lit';
import '../card/card';
import '../layout/layout';
import './segmented-bar';

/*
 * Data is bound as a JSON attribute (`data=${JSON.stringify(…)}`), not as a `.data=${…}`
 * property: the docs site serialises the Default story to static markup, and only attribute
 * bindings survive that. Both forms set the same property.
 */

/** Stock value by warehouse, at cost: amounts, so each share is computed. */
const STOCK_BY_WAREHOUSE = [
  { label: 'Austin', value: 942000 },
  { label: 'Reno', value: 720000 },
  { label: 'Columbus', value: 611000 },
  { label: 'Savannah', value: 207000 }
];

/** Portfolio allocation by sector: shares already, adding up to 1. */
const ALLOCATION = [
  { label: 'Technology', value: 0.48 },
  { label: 'Health care', value: 0.18 },
  { label: 'Financials', value: 0.15 },
  { label: 'Cash and other', value: 0.19 }
];

/** Orders by channel this month, the smallest folded into "Other". */
const ORDERS_BY_CHANNEL = [
  { label: 'Web', value: 2410 },
  { label: 'Retail', value: 1265 },
  { label: 'Wholesale', value: 560 },
  { label: 'Marketplace', value: 318 },
  { label: 'Other', value: 141, isMuted: true }
];

/** Returns by reason: one part too small for its share to fit in its block. */
const RETURNS_BY_REASON = [
  { label: 'Damaged in transit', value: 412 },
  { label: 'Wrong size', value: 268 },
  { label: 'Not as described', value: 131 },
  { label: 'Arrived late', value: 18 }
];

const meta = {
  title: 'Molecules/Segmented Bar',
  component: 'al-segmented-bar',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    isTall: { control: 'boolean' },
    isTableVisible: { control: 'boolean' }
  },
  args: {
    heading: 'Stock value by warehouse',
    description: 'At cost, all categories',
    partLabel: 'Warehouse',
    valueLabel: 'Stock value',
    isTall: false,
    isTableVisible: false
  },
  render: (args) => html`
    <al-segmented-bar
      heading=${args.heading}
      description=${args.description}
      partLabel=${args.partLabel}
      valueLabel=${args.valueLabel}
      ?isTall=${args.isTall}
      ?isTableVisible=${args.isTableVisible}
      valueFormat=${JSON.stringify({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
      data=${JSON.stringify(STOCK_BY_WAREHOUSE)}
    ></al-segmented-bar>
  `
};
export default meta;

/**
 * The thin form: an 8px bar with rounded ends and no text. The legend under it names each part
 * and gives its share; the readout and the table give the amounts.
 */
export const Default = {};

/**
 * The tall form (`isTall`), as on the trader dashboard: separate blocks, each share printed
 * inside its block in whichever ink contrasts with it. The values are shares already, so the
 * readout and the table give each one once.
 */
export const Tall = {
  render: () => html`
    <al-segmented-bar
      heading="Allocation by sector"
      description="Share of portfolio value"
      partLabel="Sector"
      valueLabel="Weight"
      isTall
      valueFormat=${JSON.stringify({ style: 'percent' })}
      data=${JSON.stringify(ALLOCATION)}
    ></al-segmented-bar>
  `
};

/**
 * A tall bar of amounts with a part too narrow for its share: that share moves to the legend,
 * the others stay in their blocks.
 */
export const TallWithNarrowPart = {
  render: () => html`
    <al-segmented-bar
      heading="Returns by reason"
      description="Units returned this month"
      partLabel="Reason"
      valueLabel="Units"
      isTall
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      data=${JSON.stringify(RETURNS_BY_REASON)}
    ></al-segmented-bar>
  `
};

/** The tail folded into one "Other" part, drawn muted (`isMuted`) so it never reads as a category of its own. */
export const WithOther = {
  render: () => html`
    <al-segmented-bar
      heading="Orders by channel"
      description="November"
      partLabel="Channel"
      valueLabel="Orders"
      isTall
      valueFormat=${JSON.stringify({ maximumFractionDigits: 0 })}
      data=${JSON.stringify(ORDERS_BY_CHANNEL)}
    ></al-segmented-bar>
  `
};

/** The thin and the tall form of the same whole. */
export const ThinAndTall = {
  render: () => html`
    <al-layout gap="xl">
      <al-segmented-bar
        heading="Allocation by sector, thin"
        valueFormat=${JSON.stringify({ style: 'percent' })}
        data=${JSON.stringify(ALLOCATION)}
      ></al-segmented-bar>
      <al-segmented-bar
        heading="Allocation by sector, tall"
        isTall
        valueFormat=${JSON.stringify({ style: 'percent' })}
        data=${JSON.stringify(ALLOCATION)}
      ></al-segmented-bar>
    </al-layout>
  `
};

/** Opened in its table view: every part's value and share. */
export const TableView = {
  args: { isTableVisible: true }
};

/** In a card on a dashboard: the card frames it, the bar's own caption names it. */
export const InCard = {
  render: () => html`
    <al-card>
      <al-segmented-bar
        heading="Allocation by sector"
        headingTagName="h2"
        partLabel="Sector"
        valueLabel="Weight"
        isTall
        valueFormat=${JSON.stringify({ style: 'percent' })}
        data=${JSON.stringify(ALLOCATION)}
      ></al-segmented-bar>
    </al-card>
  `
};

/** Nothing to draw: the `empty` slot replaces the bar, and the table toggle is hidden. */
export const Empty = {
  render: () => html`
    <al-segmented-bar heading="Allocation by sector" data="[]">
      <span slot="empty">No positions yet.</span>
    </al-segmented-bar>
  `
};
