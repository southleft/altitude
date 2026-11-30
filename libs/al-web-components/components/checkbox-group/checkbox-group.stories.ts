import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../checkbox/checkbox';
import '../field-note/field-note';
import '../icon/icon';
import { question, warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './checkbox-group';

registerIcons({ question, 'warning-circle': warningCircle });

export default {
  title: 'Molecules/Form/Checkbox Group',
  component: 'al-checkbox-group',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onCheckboxGroupChange']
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
    direction: {
      control: 'radio',
      options: ['column', 'row']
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
    }
  },
  args: {
    label: 'Warehouses',
    fieldNote: 'Stock levels are summed across the warehouses you select.'
  }
};

const Template = (args) =>
  html` <al-checkbox-group ${spread(args)}>
    <al-checkbox name="warehouse" value="austin">Austin, TX</al-checkbox>
    <al-checkbox name="warehouse" value="chicago">Chicago, IL</al-checkbox>
    <al-checkbox name="warehouse" value="portland">Portland, OR</al-checkbox>
    <al-checkbox name="warehouse" value="toronto" ?isDisabled=${true}>Toronto, ON (offline)</al-checkbox>
  </al-checkbox-group>`;

export const Default = Template.bind({});
Default.args = {};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  isRequired: true,
  fieldNote: false,
  errorNote: 'Select at least one warehouse.'
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};

export const HiddenLegend = Template.bind({});
HiddenLegend.args = {
  hideLegend: true
};

/** `direction="row"` lays the checkboxes out inline, wrapping when they run out of room. */
export const Horizontal = Template.bind({});
Horizontal.args = {
  direction: 'row'
};

const TemplateSlottedFieldNote = (args) =>
  html` <al-checkbox-group ${spread(args)}>
    <al-checkbox name="warehouse" value="austin">Austin, TX</al-checkbox>
    <al-checkbox name="warehouse" value="chicago">Chicago, IL</al-checkbox>
    <al-checkbox name="warehouse" value="portland">Portland, OR</al-checkbox>
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>Stock levels are summed across the warehouses you select.</al-field-note>
  </al-checkbox-group>`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {
  fieldNote: false
};

const TemplateSlottedErrorNote = (args) =>
  html` <al-checkbox-group ${spread(args)}>
    <al-checkbox name="warehouse" value="austin">Austin, TX</al-checkbox>
    <al-checkbox name="warehouse" value="chicago">Chicago, IL</al-checkbox>
    <al-checkbox name="warehouse" value="portland">Portland, OR</al-checkbox>
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Select at least one warehouse.</al-field-note>
  </al-checkbox-group>`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  isRequired: true,
  fieldNote: false
};
