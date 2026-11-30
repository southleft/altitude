import { html } from 'lit';
import { spread } from '../../directives/spread';
import './field-note';
import '../icon/icon';
import { warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';

registerIcons({ 'warning-circle': warningCircle });

export default {
  title: 'Atoms/Form/Field Note',
  component: 'al-field-note',
  tags: [ 'autodocs' ],
  parameters: { status: { type: 'beta' } },
  argTypes: {
    isError: {
      control: 'boolean',
    },
    isDisabled: {
      control: 'boolean',
    },
  },
};

const Template = (args) => html`<al-field-note ${spread(args)}>Use 8 or more characters.</al-field-note>`;

/**
 * Helper text, as a form component renders it under its control. Standalone
 * like this, it is the note for a custom control: give it an `id` and point
 * the control's `aria-describedby` at it.
 */
export const Default = Template.bind({});
Default.args = {};

export const Error = (args) => html`
  <al-field-note ${spread(args)}>Enter a valid email address.</al-field-note>
`;
Error.args = {
  isError: true,
};

/** A leading icon is decorative; the text carries the message. */
export const ErrorWithIcon = (args) => html`
  <al-field-note ${spread(args)}>
    <al-icon name="warning-circle"></al-icon>
    Enter a valid email address.
  </al-field-note>
`;
ErrorWithIcon.args = {
  isError: true,
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true,
};
