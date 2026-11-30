import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../field-note/field-note';
import '../icon/icon';
import { question, warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './input-stepper';

registerIcons({ question, 'warning-circle': warningCircle });

export default {
  title: 'Molecules/Form/Input Stepper',
  component: 'al-input-stepper',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onInputStepperChange']
    }
  },
  args: {
    value: '1',
    min: '1',
    max: '10',
    label: 'Quantity',
    fieldNote: 'Up to 10 per order.',
    name: 'quantity',
  }
};

const Template = (args) => html`<al-input-stepper ${spread(args)}></al-input-stepper>`;

/**
 * A quantity field: `value` is what shows and what `onInputStepperChange`
 * reports, and presses are clamped to `min` / `max`. At a bound, that button
 * renders disabled.
 */
export const Default = Template.bind({});
Default.args = {};

/** At `min`, the decrease button is disabled; at `max`, the increase button. */
export const AtMinimum = Template.bind({});
AtMinimum.args = {
  value: '1',
};

/** `step` moves the value by more than one, and also drives the Up/Down arrow keys. */
export const WithStep = Template.bind({});
WithStep.args = {
  label: 'Shares',
  value: '100',
  min: '0',
  max: '1000',
  step: '25',
  fieldNote: 'Sold in lots of 25.',
  name: 'shares',
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  errorNote: 'Only 4 left in stock.',
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true,
};

/** Read-only: the value shows, the field cannot be edited and both buttons are disabled. */
export const Readonly = Template.bind({});
Readonly.args = {
  isReadonly: true,
};

export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true,
};

/**
 * The canvas's denser alternative, meant for table rows: the value takes the
 * full width and the two steppers stack at the trailing edge. Note it is TALLER
 * than the default (50px vs 40px) so each stacked button clears the 24x24
 * minimum in WCAG 2.2 SC 2.5.8 — see input-stepper.scss.
 */
export const Trailing = Template.bind({});
Trailing.args = {
  variant: 'trailing',
};

const TemplateSlottedFieldNote = (args) => html`
  <al-input-stepper ${spread(args)}>
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>Up to 10 per order.</al-field-note>
  </al-input-stepper>`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {
  fieldNote: undefined,
};

const TemplateSlottedErrorNote = (args) => html`
  <al-input-stepper ${spread(args)}>
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Only 4 left in stock.</al-field-note>
  </al-input-stepper>`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  fieldNote: undefined,
};
