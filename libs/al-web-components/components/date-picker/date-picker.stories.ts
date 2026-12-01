import { html } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { spread } from '../../directives/spread';
import '../card/card';
import '../field-note/field-note';
import '../heading/heading';
import '../icon/icon';
import '../layout/layout';
import '../text-block/text-block';
import { question, warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './date-picker';

registerIcons({ question, 'warning-circle': warningCircle });

export default {
  title: 'Atoms/Form/Date Picker',
  component: 'al-date-picker',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onDatePickerOpen', 'onDatePickerClose', 'onDatePickerChange']
    }
  },
  argTypes: {
    dateFormat: {
      control: 'select',
      options: ['MMM dd, yyyy', 'MM/dd/yyyy', 'dd/MM/yyyy', 'yyyy/MM/dd', 'MMM dd yyyy', 'dd MMM yyyy']
    }
  },
  args: {
    label: 'Ship date',
    name: 'shipDate',
    fieldNote: 'Orders placed before 2 pm ship the same day.',
    placeholder: 'Select a date'
  }
};

const Template = (args) => html`<al-date-picker ${spread(args)}></al-date-picker>`;

export const Default = Template.bind({});
Default.args = {};

/** `value` fills the field; `setActiveDate` also highlights that day in the calendar. */
export const Filled = Template.bind({});
Filled.args = {
  value: 'Dec 04, 2026',
  setActiveDate: '2026/12/04'
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  errorNote: 'Choose a ship date on a weekday.'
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
  <al-date-picker ${spread(args)}>
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>Orders placed before 2 pm ship the same day.</al-field-note>
  </al-date-picker>
`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {};

const TemplateSlottedErrorNote = (args) => html`
  <al-date-picker ${spread(args)}>
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Choose a ship date on a weekday.</al-field-note>
  </al-date-picker>
`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  fieldNote: false
};

/** `dateFormat` controls the field text, `value` and the change event; the bounds disable days outside them. */
export const WithCustomDateFormat = Template.bind({});
WithCustomDateFormat.args = {
  dateFormat: 'MM/dd/yyyy',
  disabledMinDate: '2026/01/01',
  disabledMaxDate: '2026/12/31'
};

export const DayMonthYearFormat = Template.bind({});
DayMonthYearFormat.args = {
  dateFormat: 'dd MMM yyyy',
  startOnMonday: true
};

/** A picker near the bottom of the page opens its calendar above the field. */
const TemplateWithDynamicPlacement = (args) => html`
  <al-layout style="--al-layout-padding: 70vh 0 0">
    <al-date-picker ${spread(args)}></al-date-picker>
  </al-layout>
`;

export const WithDynamicPlacement = TemplateWithDynamicPlacement.bind({});
WithDynamicPlacement.args = {};

/*
 * A ship date in a card. al-card clips its overflow, and the open calendar still shows in full: it
 * renders in the top layer, anchored to the field, so it extends past the card's edge and above
 * the next card. The calendar's open state is internal (no attribute), so the story opens it with
 * a click once the picker has rendered.
 */
const openAfterRender = (picker?: Element) => {
  if (picker) requestAnimationFrame(() => picker.shadowRoot?.querySelector<HTMLElement>('.al-c-date-picker__input')?.click());
};

const TemplateInsideACard = (args) => html`
  <al-layout variant="constrained" size="sm">
    <al-layout gap="md">
      <al-card>
        <al-heading slot="header" tagName="h2" variant="sm">Schedule shipment</al-heading>
        <al-date-picker ${spread(args)} ${ref(openAfterRender)}></al-date-picker>
      </al-card>
      <al-card>
        <al-text-block><p>3 orders are waiting to ship from Austin.</p></al-text-block>
      </al-card>
    </al-layout>
  </al-layout>
`;

export const InsideACard = TemplateInsideACard.bind({});
InsideACard.args = {
  fieldNote: false
};
