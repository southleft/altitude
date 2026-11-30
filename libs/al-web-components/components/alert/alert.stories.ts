import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../button/button';
import '../text-block/text-block';
import './alert';

export default {
  title: 'Atoms/Alert',
  component: 'al-alert',
  tags: [ 'autodocs' ],
  parameters: {
    status: 'beta',
    actions: {
      handles: ['open', 'close']
    }
  },
  argTypes: {
    variant: {
      options: ['info', 'success', 'warning', 'danger'],
      control: { type: 'radio' }
    },
    heading: {
      control: 'text'
    },
    isActive: {
      control: 'boolean'
    },
    autoClose: {
      control: 'boolean'
    },
    autoCloseDelay: {
      control: 'number'
    },
    isDismissible: {
      control: 'boolean'
    },
    closeLabel: {
      control: 'text'
    }
  }
};

function closeAlert() {
  const alert = document.querySelector<any>('al-alert');
  if (alert) {
    alert.close();
  }
}

function openAlert() {
  const alert = document.querySelector<any>('al-alert');
  if (alert) {
    alert.open();
  }
}

const DEFAULT_BODY = 'Tokens v2 ships next week. Review the migration notes before you upgrade.';

/*
 * No isActive binding here: an alert with isActive unset is shown, and
 * spread() hands a boolean arg (isActive: false) to the PROPERTY, which is
 * how a story keeps one hidden.
 */
const Template = ({ body, ...args }) =>
  html`<al-alert ${spread(args)}>
    <al-text-block>${body ?? DEFAULT_BODY}</al-text-block>
  </al-alert>`;

const TemplateWithAction = ({ body, ...args }) =>
html`<al-alert ${spread(args)}>
  <al-text-block>${body ?? DEFAULT_BODY}</al-text-block>
  <al-button slot="action" variant="tertiary" size="sm">View changes</al-button>
</al-alert>`;

export const Default = Template.bind({});
Default.args = {
  heading: 'Heads up.'
};

export const Success = Template.bind({});
Success.args = {
  variant: 'success',
  heading: 'Published.',
  body: '42 components synced.'
};

export const Warning = Template.bind({});
Warning.args = {
  variant: 'warning',
  heading: 'Low stock.',
  body: '3 products are below their reorder point.'
};

export const Danger = Template.bind({});
Danger.args = {
  variant: 'danger',
  heading: 'Build failed.',
  body: '3 token references unresolved.'
};

export const DefaultDismissible = Template.bind({});
DefaultDismissible.args = {
  isDismissible: true
};

export const WithAction = TemplateWithAction.bind({});

export const WithActionDismissible = TemplateWithAction.bind({});
WithActionDismissible.args = {
  isDismissible: true
};

export const WithTitle = Template.bind({});
WithTitle.args = {
  heading: 'Heads up.'
};

export const WithTitleAndAction = TemplateWithAction.bind({});
WithTitleAndAction.args = {
  heading: 'Heads up.'
};

export const WithTitleAndActionDismissible = TemplateWithAction.bind({});
WithTitleAndActionDismissible.args = {
  heading: 'Migration available.',
  isDismissible: true
};

/**
 * Hidden until opened: `isActive` is set to false (here through the property)
 * and the button calls `open()`.
 */
const TemplateOpenAlert = (args) => html`
  <div>
    <al-button @click=${openAlert}>Show alert</al-button>
    <al-alert ${spread(args)} heading="Saved.">
      <al-text-block>
        Your changes were saved. They will be visible to your team in a few seconds.
      </al-text-block>
      <al-button slot="action" variant="tertiary" size="sm" @click=${closeAlert}>Undo</al-button>
    </al-alert>
  </div>
`;
export const WithOpenButton = TemplateOpenAlert.bind({});
WithOpenButton.args = {
  isActive: false,
  isDismissible: true
};

export const WithAutoClose = Template.bind({});
WithAutoClose.args = {
  autoClose: true
};
