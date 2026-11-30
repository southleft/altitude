import { html } from 'lit';
import { spread } from '../../directives/spread';
import { registerIcons } from '../icon/registry';
import fileText from '../icon/phosphor/file-text';
import package_ from '../icon/phosphor/package';
import chartBar from '../icon/phosphor/chart-bar';
import '../icon/icon';
import '../menu-item/menu-item';
import './menu';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({ 'file-text': fileText, package: package_, 'chart-bar': chartBar });

export default {
  title: 'Molecules/Navigation/Menu',
  component: 'al-menu',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onMenuItemExpand', 'onMenuItemSelect'],
    },
    controls: {
      exclude: [
        'menuItems',
        'menuList',
        'focusedItem',
        'selectedItem',
        'validItemCount',
        'hasOverflow',
      ]
    }
  },
  argTypes: {
    variant: {
      type: 'radio',
      options: ['simple']
    },
    width: {
      control: 'number'
    },
    height: {
      control: 'number'
    },
    label: {
      control: 'text'
    },
  },
  args: {
    width: '280',
  },
};

/* An inventory navigation menu: a header, four destinations, one unavailable. */
const Template = (args) => html`
  <al-menu label="Inventory" ${spread(args)}>
    <al-menu-item ?isHeader=${true}>
      <al-icon name="package" slot="before"></al-icon>
      Inventory
    </al-menu-item>
    <al-menu-item value="all-products">All products</al-menu-item>
    <al-menu-item value="low-stock">Low stock</al-menu-item>
    <al-menu-item value="purchase-orders">Purchase orders</al-menu-item>
    <al-menu-item value="transfers" ?isDisabled=${true}>Transfers</al-menu-item>
    <al-menu-item value="suppliers">Suppliers</al-menu-item>
  </al-menu>
`;

/*
 * Collapsible groups: a header with a `groupId` owns the items after it, up to the next header.
 * `isExpanded` opens the group; the header renders the expand/collapse control.
 */
const TemplateWithGroups = (args) => html`
  <al-menu label="Workspace" ${spread(args)}>
    <al-menu-item ?isHeader=${true}>
      <al-icon name="file-text" slot="before"></al-icon>
      Overview
    </al-menu-item>
    <al-menu-item ?isHeader=${true} ?isExpanded=${true} groupId="inventory">
      <al-icon name="package" slot="before"></al-icon>
      Inventory
    </al-menu-item>
    <al-menu-item value="all-products">All products</al-menu-item>
    <al-menu-item value="low-stock">Low stock</al-menu-item>
    <al-menu-item ?isHeader=${true} ?isExpanded=${true} groupId="reports">
      <al-icon name="chart-bar" slot="before"></al-icon>
      Reports
    </al-menu-item>
    <al-menu-item value="sales">Sales</al-menu-item>
    <al-menu-item value="stock-value">Stock value</al-menu-item>
    <al-menu-item value="turnover">Turnover</al-menu-item>
  </al-menu>
`;

const TemplateWithGroupIndentation = (args) => html`
  <al-menu label="Inventory" ${spread(args)} ?indentGroupItems=${true}>
    <al-menu-item ?isHeader=${true} ?isExpanded=${true} groupId="inventory">
      <al-icon name="package" slot="before"></al-icon>
      Inventory
    </al-menu-item>
    <al-menu-item value="all-products">All products</al-menu-item>
    <al-menu-item value="low-stock">Low stock</al-menu-item>
    <al-menu-item value="purchase-orders">Purchase orders</al-menu-item>
  </al-menu>
`;

const TemplateWithHrefs = (args) => html`
  <al-menu label="Help" ${spread(args)}>
    <al-menu-item href="#docs" ?isHeader=${true}>
      <al-icon name="file-text" slot="before"></al-icon>
      Documentation
    </al-menu-item>
    <al-menu-item href="#getting-started">Getting started</al-menu-item>
    <al-menu-item href="#importing-stock">Importing stock</al-menu-item>
    <al-menu-item href="#api" target="_blank" linkTitle="Opens in a new tab">API reference</al-menu-item>
  </al-menu>
`;

export const Default = Template.bind({});
Default.args = {
};

export const DefaultWithScroll = Template.bind({});
DefaultWithScroll.args = {
  height: '160'
};

export const WithGroups = TemplateWithGroups.bind({});
WithGroups.args = {};

export const WithGroupsWithScroll = TemplateWithGroups.bind({});
WithGroupsWithScroll.args = {
  height: '160'
};

export const WithGroupIndentation = TemplateWithGroupIndentation.bind({});
WithGroupIndentation.args = {};

export const WithHrefs = TemplateWithHrefs.bind({});
WithHrefs.args = {};

export const Simple = Template.bind({});
Simple.args = {
  variant: 'simple',
};
Simple.parameters= {
  layout: 'fullscreen'
};

export const SimpleWithGroups = TemplateWithGroups.bind({});
SimpleWithGroups.args = {
  ...Simple.args
};
SimpleWithGroups.parameters= {
  layout: 'fullscreen'
};
