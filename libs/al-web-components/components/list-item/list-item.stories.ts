import { html } from 'lit';
import { spread } from '../../directives/spread';
import { registerIcons } from '../icon/registry';
import package_ from '../icon/phosphor/package';
import '../badge/badge';
import '../checkbox/checkbox';
import '../icon/icon';
import '../list/list';
import './list-item';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({ package: package_ });

export default {
  title: 'Atoms/Text/List Item',
  component: 'al-list-item',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['select']
    }
  },
  argTypes: {
    variant: {
      options: ['static'],
      control: { type: 'radio' }
    },
    behavior: {
      options: ['flyout'],
      control: { type: 'radio' }
    },
    flyoutPosition: {
      options: ['left', 'bottom', 'top'],
      control: { type: 'radio' }
    },
    target: {
      options: ['_blank', '_self', '_parent', '_top'],
      control: { type: 'radio' }
    }
  }
};

/*
 * Rows live in an <al-list>. A row without `href` is a button that fires `select` with its
 * `value`. The story's args apply to the first row.
 */
const Template = (args) => html`
  <al-list>
    <al-list-item value="in-stock" ${spread(args)}>In stock</al-list-item>
    <al-list-item value="low-stock">Low stock</al-list-item>
  </al-list>
`;

export const Default = Template.bind({});
Default.args = {};

export const Error = Template.bind({});
Error.args = {
  isError: true,
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};

export const Current = Template.bind({});
Current.args = {
  isCurrent: true
};

export const WithStatic = Template.bind({});
WithStatic.args = {
  variant: 'static'
};

/* A link row: `href` renders a link, and `isCurrent` adds aria-current="page". */
export const WithLink = () => html`
  <al-list>
    <al-list-item href="#products" ?isCurrent=${true}>Products</al-list-item>
    <al-list-item href="#help" target="_blank">Help centre</al-list-item>
  </al-list>
`;

/* Leading and trailing content in the `before` and `after` slots. */
export const WithBeforeAndAfter = () => html`
  <al-list>
    <al-list-item value="low-stock">
      <al-icon name="package" slot="before"></al-icon>
      Low stock
      <al-badge slot="after" variant="warning">12</al-badge>
    </al-list-item>
  </al-list>
`;

/* A slotted control owns the interaction; the row renders a plain wrapper around it. */
export const WithCheckbox = () => html`
  <al-list>
    <al-list-item>
      <al-checkbox>Show discontinued products</al-checkbox>
    </al-list-item>
  </al-list>
`;

export const WithFlyout = () => html`
  <al-list direction="row">
    <al-list-item behavior="flyout">
      Categories
      <al-list slot="items">
        <al-list-item>Electronics</al-list-item>
        <al-list-item>Apparel</al-list-item>
        <al-list-item>Home and garden</al-list-item>
      </al-list>
    </al-list-item>
  </al-list>
`;
