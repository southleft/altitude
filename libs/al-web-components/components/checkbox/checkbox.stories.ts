import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../field-note/field-note';
import '../icon/icon';
import { question, warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './checkbox';

registerIcons({ question, 'warning-circle': warningCircle });

export default {
  title: 'Atoms/Form/Checkbox',
  component: 'al-checkbox',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onCheckboxChange']
    }
  },
  argTypes: {
    isChecked: {
      control: 'boolean'
    },
    isIndeterminate: {
      control: 'boolean'
    },
    isError: {
      control: 'boolean'
    },
    isDisabled: {
      control: 'boolean'
    },
    isRequired: {
      control: 'boolean'
    },
    hideLabel: {
      control: 'boolean'
    },
    name: {
      control: 'text'
    },
    value: {
      control: 'text'
    },
    errorNote: {
      control: 'text'
    },
    fieldNote: {
      control: 'text'
    },
    fieldId: {
      control: 'text'
    }
  },
  args: {
    name: 'updates',
    value: 'product-updates',
    fieldNote: 'At most one email a month. Unsubscribe at any time.'
  }
};

const Template = ({ text, ...args }) => html` <al-checkbox ${spread(args)}>${text ?? 'Email me about product updates'}</al-checkbox>`;

export const Default = Template.bind({});
Default.args = {};

export const Checked = Template.bind({});
Checked.args = {
  isChecked: true
};

/** The mixed state of a "select all" checkbox whose children are only partly checked. */
export const Indeterminate = Template.bind({});
Indeterminate.args = {
  isIndeterminate: true,
  text: 'Select all products',
  fieldNote: '3 of 12 selected'
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  isRequired: true,
  name: 'terms',
  value: 'accepted',
  text: 'I accept the terms of service',
  fieldNote: false,
  errorNote: 'You must accept the terms to continue.'
};

/**
 * Checked and still in error: validation can reject a box the user did check, and the danger
 * edge stays on while it is checked.
 */
export const CheckedError = Template.bind({});
CheckedError.args = {
  isChecked: true,
  isError: true,
  name: 'po-box',
  value: 'yes',
  text: 'Ship to a P.O. box',
  fieldNote: false,
  errorNote: 'Express shipping cannot deliver to a P.O. box. Choose Standard or use a street address.'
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

export const DisabledIndeterminate = Template.bind({});
DisabledIndeterminate.args = {
  isDisabled: true,
  isIndeterminate: true,
  text: 'Select all products',
  fieldNote: false
};

export const DisabledError = Template.bind({});
DisabledError.args = {
  isError: true,
  isDisabled: true,
  isRequired: true,
  text: 'I accept the terms of service',
  fieldNote: false,
  errorNote: 'You must accept the terms to continue.'
};

/** A visually hidden label still names the checkbox, as in a table's row-selection column. */
export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true,
  text: 'Select USB-C dock',
  fieldNote: false
};

const TemplateSlottedFieldNote = (args) => html`
  <al-checkbox ${spread(args)}>
    Email me about product updates
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>At most one email a month.</al-field-note>
  </al-checkbox>
`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {};

const TemplateSlottedErrorNote = (args) => html`
  <al-checkbox ${spread(args)}>
    I accept the terms of service
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>You must accept the terms to continue.</al-field-note>
  </al-checkbox>
`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  fieldNote: false
};
