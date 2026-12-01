import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../button/button';
import './toast';

export default {
  title: 'Atoms/Toast',
  component: 'al-toast',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onToastOpen', 'onToastClose']
    }
  },
  argTypes: {
    variant: {
      control: { type: 'radio' },
      // Unset = no status icon. There is no 'default' value.
      options: ['info', 'success', 'warning', 'danger'],
    },
    description: {
      control: 'text'
    },
    isActive: {
      control: 'boolean',
    },
    isDismissible: {
      control: 'boolean',
    },
    autoClose: {
      control: 'boolean'
    },
    autoCloseDelay: {
      control: 'number'
    },
    showProgress: {
      control: 'boolean',
    },
  },
  args: {
    description: 'The spring catalog is live on the storefront.'
  },
};

/**
 * `isActive` is bound explicitly (and defaults to shown here) because a toast
 * renders nothing until it is active; every story shows one that is.
 */
const Template = ({ isActive = true, ...args }) => html`
  <al-toast ${spread(args)} ?isActive=${isActive} data-testid="toast">Changes saved</al-toast>
`;

export const Default = Template.bind({});
Default.args = {};

export const Info = Template.bind({});
Info.args = {
  variant: 'info'
};

export const Success = Template.bind({});
Success.args = {
  variant: 'success'
};

export const Warning = Template.bind({});
Warning.args = {
  variant: 'warning'
};

export const Danger = Template.bind({});
Danger.args = {
  variant: 'danger'
};

export const WithoutDescription = Template.bind({});
WithoutDescription.args = {
  description: false
};

const TemplateWithActions = ({ isActive = true, ...args }) => html`
  <al-toast ${spread(args)} ?isActive=${isActive} data-testid="toast">
    3 products archived
    <al-button slot="actions" size="sm" variant="tertiary">Undo</al-button>
    <al-button slot="actions" size="sm">View archive</al-button>
  </al-toast>
`;

export const WithActions = TemplateWithActions.bind({});
WithActions.args = {
  description: false
};

export const WithDismissible = TemplateWithActions.bind({});
WithDismissible.args = {
  description: false,
  isDismissible: true,
};

export const WithAutoClose = Template.bind({});
WithAutoClose.args = {
  autoClose: true
};

export const WithAutoCloseWithProgress = TemplateWithActions.bind({});
WithAutoCloseWithProgress.args = {
  description: false,
  autoClose: true,
  autoCloseDelay: '6',
  showProgress: true,
  variant: 'info'
};
