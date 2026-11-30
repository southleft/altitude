import { html } from 'lit';
import { spread } from '../../directives/spread';
import './accordion-panel';

export default {
  title: 'Atoms/Accordion Panel',
  component: 'al-accordion-panel',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onAccordionPanelOpen', 'onAccordionPanelClose']
    },
  },
  argTypes: {
    isActive: { control: 'boolean' },
    isDisabled: { control: 'boolean' },
    isLast: { control: 'boolean' },
  },
};

/*
 * A standalone panel: one show/hide disclosure. In an <al-accordion> the
 * accordion sets isLast on its last panel itself.
 */
const Template = (args) => html`
  <al-accordion-panel ${spread(args)}>
    <span slot="header">Shipping and returns</span>
    <p>Orders ship within two business days. Unused items can be returned within 30 days for a full refund.</p>
  </al-accordion-panel>
`;

export const Default = Template.bind({});
Default.args = {}

export const Open = Template.bind({});
Open.args = {
  isActive: true,
}

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true,
}

export const Last = Template.bind({});
Last.args = {
  isLast: true,
}
