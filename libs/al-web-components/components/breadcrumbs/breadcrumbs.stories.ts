import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../breadcrumbs-item/breadcrumbs-item';
import '../icon/icon';
import { registerIcons } from '../icon/registry';
import { house } from '../icon/glyphs';
import './breadcrumbs';

registerIcons({ house });

export default {
  title: 'Molecules/Navigation/Breadcrumbs',
  component: 'al-breadcrumbs',
  subcomponents: { ALBreadcrumbsItem: 'al-breadcrumbs-item' },
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
  },
  argTypes: {
    label: {
      control: 'text'
    },
    isTruncated: {
      control: 'boolean'
    },
    itemsBeforeCollapse: {
      control: 'number'
    },
    itemsAfterCollapse: {
      control: 'number'
    },
    overflowLabel: {
      control: 'text'
    },
  }
};

/*
 * Every ancestor carries an href; the last item is the current page and has
 * none. al-breadcrumbs marks it current and adds the separators itself.
 */
const Template = (args) => html`
  <al-breadcrumbs ${spread(args)}>
    <al-breadcrumbs-item href="/">
      <al-icon name="house"></al-icon>
      Home
    </al-breadcrumbs-item>
    <al-breadcrumbs-item href="/inventory">Inventory</al-breadcrumbs-item>
    <al-breadcrumbs-item href="/inventory/warehouses">Warehouses</al-breadcrumbs-item>
    <al-breadcrumbs-item>Austin</al-breadcrumbs-item>
  </al-breadcrumbs>
`;

export const Default = Template.bind({});
Default.args = {};

const TemplateTruncated = (args) => html`
  <al-breadcrumbs ${spread(args)}>
    <al-breadcrumbs-item href="/">Home</al-breadcrumbs-item>
    <al-breadcrumbs-item href="/components">Components</al-breadcrumbs-item>
    <al-breadcrumbs-item href="/components/forms">Forms</al-breadcrumbs-item>
    <al-breadcrumbs-item href="/components/forms/input">Input</al-breadcrumbs-item>
    <al-breadcrumbs-item href="/components/forms/input/anatomy">Anatomy</al-breadcrumbs-item>
    <al-breadcrumbs-item href="/components/forms/input/states">States</al-breadcrumbs-item>
    <al-breadcrumbs-item href="/components/forms/input/validation">Validation</al-breadcrumbs-item>
    <al-breadcrumbs-item>Error message</al-breadcrumbs-item>
  </al-breadcrumbs>
`;

export const Truncated = TemplateTruncated.bind({});
Truncated.args = {
  isTruncated: true
};

export const TruncatedWithBeforeCollapse = TemplateTruncated.bind({});
TruncatedWithBeforeCollapse.args = {
  isTruncated: true,
  itemsBeforeCollapse: '3',
};

export const TruncatedWithAfterCollapse = TemplateTruncated.bind({});
TruncatedWithAfterCollapse.args = {
  isTruncated: true,
  itemsAfterCollapse: '2'
};
