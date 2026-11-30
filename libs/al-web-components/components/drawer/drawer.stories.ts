import { html } from 'lit';
import { spread } from '../../directives/spread';
import './drawer';
import '../button/button';
import '../checkbox/checkbox';
import '../checkbox-group/checkbox-group';
import '../heading/heading';
import '../icon/icon';
import '../layout/layout';
import { list } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';

registerIcons({ list });

export default {
  title: 'Molecules/Drawer',
  component: 'al-drawer',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onDrawerOpen', 'onDrawerClose', 'onDrawerCloseButton']
    }
  },
  argTypes: {
    position: {
      control: 'radio',
      options: ['left', 'right']
    }
  }
};

/**
 * A filter panel for a product table. The icon-only trigger toggles it; the
 * header names it and carries the close (×) button; the footer holds the actions.
 */
const Template = (args) => html`
  <al-drawer ${spread(args)}>
    <al-button slot="trigger" variant="bare" ?hideText=${true} label="Open filters">
      <al-icon name="list" slot="before"></al-icon>
    </al-button>
    <al-heading slot="header" tagName="h2" variant="sm">Filters</al-heading>
    <al-checkbox-group label="Warehouse">
      <al-checkbox name="warehouse" value="austin">Austin, TX</al-checkbox>
      <al-checkbox name="warehouse" value="chicago">Chicago, IL</al-checkbox>
      <al-checkbox name="warehouse" value="portland">Portland, OR</al-checkbox>
    </al-checkbox-group>
    <al-layout slot="footer" direction="row" justify="end" gap="sm">
      <al-button variant="tertiary">Reset</al-button>
      <al-button>Apply filters</al-button>
    </al-layout>
  </al-drawer>
`;

export const Default = Template.bind({});
Default.args = {};

export const PositionRight = Template.bind({});
PositionRight.args = {
  position: 'right'
};

/** `hasBackdrop` makes the drawer modal: the page is dimmed and inert, and focus is trapped inside. */
export const WithBackdrop = Template.bind({});
WithBackdrop.args = {
  hasBackdrop: true
};

export const WithWidth = Template.bind({});
WithWidth.args = {
  width: '400'
};
