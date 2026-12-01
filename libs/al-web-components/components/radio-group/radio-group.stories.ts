import { html } from 'lit';
import { spread } from '../../directives/spread';
import { registerIcons } from '../icon/registry';
import question from '../icon/phosphor/question';
import warningCircle from '../icon/phosphor/warning-circle';
import '../field-note/field-note';
import '../icon/icon';
import '../radio/radio';
import './radio-group';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({ question, 'warning-circle': warningCircle });

export default {
  title: 'Molecules/Form/Radio Group',
  component: 'al-radio-group',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onRadioGroupChange']
    }
  },
  argTypes: {
    isError: {
      control: 'boolean'
    },
    isDisabled: {
      control: 'boolean'
    },
    isRequired: {
      control: 'boolean'
    },
    hideLegend: {
      control: 'boolean'
    },
    label: {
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
    direction: {
      options: ['column', 'row'],
      control: { type: 'radio' }
    }
  },
  args: {
    label: 'Shipping speed',
    fieldNote: 'Delivery estimates start when the order ships.'
  }
};

/* One question, four answers; one is unavailable. Read the answer from onRadioGroupChange. */
const Template = (args) => html`
  <al-radio-group ${spread(args)}>
    <al-radio name="shipping" value="standard" ?isChecked=${!args.isError}>Standard (3 to 5 days)</al-radio>
    <al-radio name="shipping" value="express">Express (1 to 2 days)</al-radio>
    <al-radio name="shipping" value="overnight">Overnight</al-radio>
    <al-radio name="shipping" value="same-day" ?isDisabled=${true}>Same day</al-radio>
  </al-radio-group>`;

export const Default = Template.bind({});
Default.args = {};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  isRequired: true,
  fieldNote: false,
  errorNote: 'Choose a shipping speed.'
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};

export const HiddenLegend = Template.bind({});
HiddenLegend.args = {
  hideLegend: true
};

/**
 * A row is the group's `direction="row"`, which parameterises the al-layout the group already
 * renders around its radios. Do not wrap the radios in a layout of your own.
 */
const TemplateHorizontal = (args) =>
  html` <al-radio-group ${spread(args)} direction="row">
    <al-radio name="side" value="buy" ?isChecked=${true}>Buy</al-radio>
    <al-radio name="side" value="sell">Sell</al-radio>
    <al-radio name="side" value="short">Sell short</al-radio>
  </al-radio-group>`;

export const Horizontal = TemplateHorizontal.bind({});
Horizontal.args = {
  label: 'Order side',
  fieldNote: false
};

const TemplateSlottedFieldNote = (args) =>
  html` <al-radio-group ${spread(args)}>
    <al-radio name="shipping" value="standard">Standard (3 to 5 days)</al-radio>
    <al-radio name="shipping" value="express">Express (1 to 2 days)</al-radio>
    <al-radio name="shipping" value="overnight">Overnight</al-radio>
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>Delivery estimates start when the order ships.</al-field-note>
  </al-radio-group>`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {};

const TemplateSlottedErrorNote = (args) =>
  html` <al-radio-group ${spread(args)}>
    <al-radio name="shipping" value="standard">Standard (3 to 5 days)</al-radio>
    <al-radio name="shipping" value="express">Express (1 to 2 days)</al-radio>
    <al-radio name="shipping" value="overnight">Overnight</al-radio>
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Choose a shipping speed.</al-field-note>
  </al-radio-group>`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  isRequired: true,
  fieldNote: false
};
