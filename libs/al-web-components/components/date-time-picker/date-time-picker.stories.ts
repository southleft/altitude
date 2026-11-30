import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../field-note/field-note';
import '../icon/icon';
import '../layout/layout';
import { question, warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './date-time-picker';

registerIcons({ question, 'warning-circle': warningCircle });

export default {
  title: 'Atoms/Form/Date & Time Picker',
  component: 'al-date-time-picker',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onDateTimePickerOpen', 'onDateTimePickerClose', 'onDateTimePickerDateChange', 'onDateTimePickerTimeChange']
    }
  },
  argTypes: {
    dateFormat: {
      control: 'select',
      options: ['MMM dd, yyyy', 'MM/dd/yyyy', 'dd/MM/yyyy', 'yyyy/MM/dd', 'MMM dd yyyy', 'dd MMM yyyy']
    }
  },
  args: {
    label: 'Delivery window',
    name: 'delivery',
    fieldNote: 'Deliveries arrive within 30 minutes of the time you pick.',
    placeholder: 'Select a date and time'
  }
};

const Template = (args) => html`<al-date-time-picker ${spread(args)}></al-date-time-picker>`;

export const Default = Template.bind({});
Default.args = {};

export const Filled = Template.bind({});
Filled.args = {
  value: 'Dec 04, 2026 10:30 AM',
  setActiveDate: '2026/12/04',
  setActiveTime: '10:30'
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  errorNote: 'That window is fully booked. Choose another time.'
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};

export const Required = Template.bind({});
Required.args = {
  isRequired: true
};

export const RequiredHiddenLabel = Template.bind({});
RequiredHiddenLabel.args = {
  hideLabel: true,
  isRequired: true
};

export const Optional = Template.bind({});
Optional.args = {
  isOptional: true
};

export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true
};

const TemplateSlottedFieldNote = (args) => html`
  <al-date-time-picker ${spread(args)}>
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>Deliveries arrive within 30 minutes of the time you pick.</al-field-note>
  </al-date-time-picker>
`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {};

const TemplateSlottedErrorNote = (args) => html`
  <al-date-time-picker ${spread(args)}>
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>That window is fully booked. Choose another time.</al-field-note>
  </al-date-time-picker>
`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  fieldNote: false
};

export const WithCustomDateFormat = Template.bind({});
WithCustomDateFormat.args = {
  dateFormat: 'MM/dd/yyyy',
  disabledMinDate: '2026/01/01',
  disabledMaxDate: '2026/12/31'
};

/** Business hours only, every 15 minutes, in 24-hour form. */
export const BusinessHours = Template.bind({});
BusinessHours.args = {
  timeStart: '9',
  timeEnd: '17',
  timeIncrements: '15',
  is24HourFormat: true
};

/** A picker near the bottom of the page opens its popup above the field. */
const TemplateWithDynamicPlacement = (args) => html`
  <al-layout style="--al-layout-padding: 70vh 0 0">
    <al-date-time-picker ${spread(args)}></al-date-time-picker>
  </al-layout>
`;

export const WithDynamicPlacement = TemplateWithDynamicPlacement.bind({});
WithDynamicPlacement.args = {};
