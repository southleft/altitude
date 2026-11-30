import { html } from 'lit';
import { spread } from '../../directives/spread';
import { registerIcons } from '../icon/registry';
import question from '../icon/phosphor/question';
import warningCircle from '../icon/phosphor/warning-circle';
import '../field-note/field-note';
import '../icon/icon';
import '../radio-group/radio-group';
import './radio';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({ question, 'warning-circle': warningCircle });

export default {
  title: 'Atoms/Form/Radio',
  component: 'al-radio',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onRadioChange']
    },
  },
  argTypes: {
    isChecked: {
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
    },
    ariaDescribedBy: {
      control: 'text'
    },
  },
  args: {
    name: 'shipping',
    value: 'standard',
    fieldNote: 'Arrives in 3 to 5 business days.',
  },
};

/*
 * A radio is one option of a question, so it is shown in its al-radio-group (which supplies the
 * legend, one tab stop and arrow keys). The story's args apply to the first radio.
 */
const Template = (args) => html`
  <al-radio-group label="Shipping speed">
    <al-radio ${spread(args)}>Standard</al-radio>
    <al-radio name="shipping" value="express" fieldNote="Arrives in 1 to 2 business days.">Express</al-radio>
  </al-radio-group>`;

export const Default = Template.bind({});
Default.args = {};

export const Checked = Template.bind({});
Checked.args = {
  isChecked: true,
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  isRequired: true,
  fieldNote: false,
  errorNote: 'Choose a shipping speed.',
};

/**
 * Chosen but rejected: the radio stays checked and keeps the danger edge until the user picks
 * another option.
 */
export const CheckedError = Template.bind({});
CheckedError.args = {
  isChecked: true,
  isError: true,
  fieldNote: false,
  errorNote: 'Standard shipping is not available to this address.',
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true,
};

export const DisabledChecked = Template.bind({});
DisabledChecked.args = {
  isDisabled: true,
  isChecked: true,
};

export const DisabledError = Template.bind({});
DisabledError.args = {
  isError: true,
  isDisabled: true,
  isRequired: true,
  fieldNote: false,
  errorNote: 'Choose a shipping speed.',
};

export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true,
  fieldNote: false,
};

const TemplateSlottedFieldNote = (args) => html`
  <al-radio-group label="Shipping speed">
    <al-radio ${spread(args)}>
      Standard
      <al-field-note slot="field-note"><al-icon name="question"></al-icon>Arrives in 3 to 5 business days.</al-field-note>
    </al-radio>
  </al-radio-group>`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {};

const TemplateSlottedErrorNote = (args) => html`
  <al-radio-group label="Shipping speed">
    <al-radio ${spread(args)}>
      Standard
      <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Choose a shipping speed.</al-field-note>
    </al-radio>
  </al-radio-group>`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  isRequired: true,
  fieldNote: false,
};
