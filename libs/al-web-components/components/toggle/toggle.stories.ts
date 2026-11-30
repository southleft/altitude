import { html } from 'lit';
import { spread } from '../../directives/spread';
import './toggle';
import '../layout/layout';

export default {
  title: 'Atoms/Form/Toggle',
  component: 'al-toggle',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onToggleChange']
    }
  },
  argTypes: {
    label: {
      control: 'text'
    },
    name: {
      control: 'text'
    },
    isChecked: {
      control: 'boolean'
    },
    isDisabled: {
      control: 'boolean'
    },
    fieldId: {
      control: 'text'
    }
  },
  args: {
    label: 'Email notifications',
    name: 'notifications'
  },
};

const Template = (args) => html`<al-toggle data-testid="al-toggle" ${spread(args)}></al-toggle> `;

export const Default = Template.bind({});
Default.args = {};

export const Checked = Template.bind({});
Checked.args = {
  isChecked: true
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};

export const DisabledChecked = Template.bind({});
DisabledChecked.args = {
  isDisabled: true,
  isChecked: true
};

/**
 * The label is always visually hidden, so the visible text sits beside the
 * switch. It repeats `label` and is `aria-hidden`, so a screen reader hears
 * the name once, from the switch itself.
 */
export const WithVisibleText = (args) => html`
  <al-layout direction="row" align="center" gap="sm">
    <al-toggle ${spread(args)}></al-toggle>
    <span aria-hidden="true">Email notifications</span>
  </al-layout>
`;
WithVisibleText.args = {};
