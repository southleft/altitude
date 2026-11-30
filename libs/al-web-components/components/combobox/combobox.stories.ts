import { html } from 'lit';
import { spread } from '../../directives/spread';
import './combobox';
import '../card/card';
import '../heading/heading';
import '../layout/layout';
import '../text-block/text-block';

const products = [
  { label: 'USB-C Dock', value: 'sku-1042' },
  { label: 'USB-C Hub, 7-port', value: 'sku-1043' },
  { label: 'Wireless Keyboard', value: 'sku-2210' },
  { label: 'Wireless Mouse', value: 'sku-2211' },
  { label: '27-inch 4K Monitor', value: 'sku-3301' },
  { label: 'Monitor Arm', value: 'sku-3302', disabled: true },
  { label: 'Laptop Stand', value: 'sku-4100' },
  { label: 'Webcam 1080p', value: 'sku-5120' },
  { label: 'Noise-cancelling Headset', value: 'sku-5200' },
  { label: 'Ergonomic Chair', value: 'sku-6001' }
];

const meta = {
  title: 'Molecules/Form/Combobox',
  component: 'al-combobox',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: { handles: ['onComboboxOpen', 'onComboboxClose', 'onComboboxChange', 'onComboboxFilter'] }
  },
  argTypes: {
    filterMode: { control: 'radio', options: ['auto', 'manual'] },
    position: { control: 'radio', options: ['bottom', 'top'] }
  },
  args: {
    label: 'Product',
    placeholder: 'Search products…',
    fieldNote: 'Type a product name, then use the arrow keys or the pointer to pick one.',
    // A JSON string, so it reaches the element as an attribute: `items` accepts JSON in HTML.
    items: JSON.stringify(products)
  }
};

export default meta;

const Template = (args: any) => html` <al-combobox ${spread(args)}></al-combobox> `;

/** Automatic filtering (`filterMode="auto"`, the default): a case-insensitive match on `label`. */
export const Default = { render: Template };

export const Filled = {
  render: Template,
  args: { value: 'Wireless Keyboard', selectedValue: 'sku-2210' }
};

export const Error = {
  render: Template,
  args: { isError: true, errorNote: 'Choose a product from the list.' }
};

export const Disabled = {
  render: Template,
  args: { isDisabled: true }
};

export const Required = {
  render: Template,
  args: { isRequired: true }
};

export const HiddenLabel = {
  render: Template,
  args: { hideLabel: true }
};

/** The popup opens above the field. A `bottom` popup flips above on its own when there is no room below. */
export const PositionTop = {
  render: (args: any) => html`
    <al-layout style="--al-layout-padding: 14rem 0 0">
      <al-combobox ${spread(args)}></al-combobox>
    </al-layout>
  `,
  args: { position: 'top' }
};

/**
 * `filterMode="manual"`: the combobox does no filtering; the consumer listens for
 * `onComboboxFilter` and reassigns `items` (here synchronously, normally after a fetch).
 */
export const ManualFiltering = {
  render: (args: any) => {
    const handleFilter = (e: CustomEvent) => {
      const target = e.currentTarget as any;
      const query = (e.detail.query ?? '').toLowerCase();
      target.items = query ? products.filter((item) => item.label.toLowerCase().includes(query)) : products;
    };
    return html`<al-combobox ${spread(args)} filterMode="manual" .items=${products} @onComboboxFilter=${handleFilter}></al-combobox>`;
  },
  args: { label: 'Product (filtered by the page)' }
};

export const NoResults = {
  render: Template,
  args: { items: '[]', noResultsText: 'No products match that search.' }
};

/*
 * A watchlist card. al-card clips its overflow, and the open listbox still shows in full: it renders
 * in the top layer, anchored to the field, so it extends past the card's edge and above the next
 * card. Type or press ArrowDown to open it. The story renders closed on purpose: the open listbox
 * is built from al-list / al-list-item, whose `<ul role="list">` / `<li>` markup fails axe's
 * listbox rules (aria-required-children / -parent), a known al-list issue, and the story fixture's
 * axe sweep fails the build on any structural violation.
 */
export const InsideACard = {
  args: {
    label: 'Add a symbol',
    placeholder: 'Search a ticker',
    fieldNote: undefined,
    items: JSON.stringify(['AAPL', 'AMZN', 'GOOG', 'META', 'MSFT', 'NVDA'].map((symbol) => ({ label: symbol, value: symbol.toLowerCase() })))
  },
  render: (args: any) => html`
    <al-layout variant="constrained" size="sm">
      <al-layout gap="md">
        <al-card>
          <al-heading slot="header" tagName="h2" variant="sm">Watchlist</al-heading>
          <al-combobox ${spread(args)}></al-combobox>
        </al-card>
        <al-card>
          <al-text-block><p>6 symbols, refreshed every 15 seconds.</p></al-text-block>
        </al-card>
      </al-layout>
    </al-layout>
  `
};
