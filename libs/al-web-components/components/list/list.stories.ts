import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../list-item/list-item';
import './list';

export default {
  title: 'Molecules/List',
  component: 'al-list',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['select']
    }
  },
  argTypes: {
    direction: {
      options: ['row'],
      control: { type: 'radio' }
    },
    behavior: {
      options: ['overflow'],
      control: { type: 'radio' }
    }
  }
};

const SECTIONS = ['Overview', 'Products', 'Orders', 'Suppliers', 'Reports'];

/* Navigation rows for a product-inventory app; the first row is the current page. */
const Template = (args) => html`
  <al-list ${spread(args)}>
    ${SECTIONS.map(
      (section, i) => html`<al-list-item href="#${section.toLowerCase()}" ?isCurrent=${i === 0}>${section}</al-list-item>`
    )}
  </al-list>
`;

export const Default = Template.bind({});
Default.args = {};

/* Rows without an href render buttons and fire the bubbling `select` event with their `value`. */
export const WithButtons = () => html`
  <al-list>
    <al-list-item value="in-stock">In stock</al-list-item>
    <al-list-item value="low-stock">Low stock</al-list-item>
    <al-list-item value="backordered">Backordered</al-list-item>
    <al-list-item value="discontinued" ?isDisabled=${true}>Discontinued</al-list-item>
  </al-list>
`;

export const WithLinks = () => html`
  <al-list>
    <al-list-item href="#overview">Overview</al-list-item>
    <al-list-item href="#products" ?isCurrent=${true}>Products</al-list-item>
    <al-list-item href="#orders">Orders</al-list-item>
    <al-list-item href="#returns" ?isError=${true}>Returns (3 failed)</al-list-item>
    <al-list-item href="#archive" ?isDisabled=${true}>Archive</al-list-item>
  </al-list>
`;

/* `variant="static"` rows are not interactive: the owning listbox (al-combobox) drives selection. */
export const WithStatic = () => html`
  <al-list>
    <al-list-item variant="static">Wireless keyboard</al-list-item>
    <al-list-item variant="static">Wireless mouse</al-list-item>
    <al-list-item variant="static">USB-C hub</al-list-item>
    <al-list-item variant="static" ?isError=${true}>Monitor arm (recalled)</al-list-item>
    <al-list-item variant="static" ?isDisabled=${true}>Docking station</al-list-item>
  </al-list>
`;

export const WithFlyoutMenu = () => html`
  <al-dropdown-panel style="display: block; max-width: 12rem">
    <al-list>
      <al-list-item behavior="flyout">
        Electronics
        <al-list slot="items">
          <al-list-item behavior="flyout">
            Computers
            <al-list slot="items">
              <al-list-item>Laptops</al-list-item>
              <al-list-item>Desktops</al-list-item>
              <al-list-item>Monitors</al-list-item>
            </al-list>
          </al-list-item>
          <al-list-item>Phones</al-list-item>
          <al-list-item>Audio</al-list-item>
        </al-list>
      </al-list-item>
      <al-list-item>Apparel</al-list-item>
      <al-list-item>Home and garden</al-list-item>
      <al-list-item ?isDisabled=${true}>Seasonal</al-list-item>
    </al-list>
  </al-dropdown-panel>
`;

export const WithExpandableList = () => html`
  <al-list>
    <al-list-item ?isActive=${true}>
      Warehouses
      <al-list slot="items">
        <al-list-item>
          North America
          <al-list slot="items">
            <al-list-item>Chicago</al-list-item>
            <al-list-item>Dallas</al-list-item>
            <al-list-item>Toronto</al-list-item>
          </al-list>
        </al-list-item>
        <al-list-item>Europe</al-list-item>
        <al-list-item>Asia Pacific</al-list-item>
      </al-list>
    </al-list-item>
    <al-list-item>Carriers</al-list-item>
    <al-list-item ?isDisabled=${true}>Returns centres</al-list-item>
  </al-list>
`;

export const Horizontal = Template.bind({});
Horizontal.args = {
  direction: 'row'
};

const CATEGORIES = [
  'All products',
  'Electronics',
  'Apparel',
  'Home and garden',
  'Toys',
  'Sports',
  'Books',
  'Beauty',
  'Automotive',
  'Grocery',
  'Office',
  'Pet supplies',
  'Garden tools',
  'Kitchen',
  'Outdoor',
  'Baby',
  'Health',
  'Jewellery'
];

/* One line that scrolls sideways once the categories outgrow the available width. */
export const HorizontalOverflow = () => html`
  <al-list direction="row" behavior="overflow">
    ${CATEGORIES.map((category, i) => html`<al-list-item ?isCurrent=${i === 0}>${category}</al-list-item>`)}
  </al-list>
`;
