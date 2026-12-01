import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../field-note/field-note';
import '../icon/icon';
import { envelopeSimple, packageIcon, paperclip, question, warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './input';

registerIcons({
  'envelope-simple': envelopeSimple,
  package: packageIcon,
  paperclip,
  question,
  'warning-circle': warningCircle
});

export default {
  title: 'Atoms/Form/Input',
  component: 'al-input',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onInputChange']
    },
  },
  argTypes: {
    type: {
      control: { type: 'radio' },
      options: ['text', 'email', 'number', 'password', 'url', 'hidden', 'tel'],
    },
    isReadonly: {
      control: 'boolean',
    },
    isError: {
      control: 'boolean',
    },
    isDisabled: {
      control: 'boolean',
    },
    isRequired: {
      control: 'boolean',
    },
    isOptional: {
      control: 'boolean',
    },
    isFocused: {
      control: 'boolean'
    },
    hideLabel: {
      control: 'boolean',
    },
    label: {
      control: 'text',
    },
    placeholder: {
      control: 'text',
    },
    name: {
      control: 'text',
    },
    value: {
      control: 'text',
    },
    errorNote: {
      control: 'text',
    },
    fieldNote: {
      control: 'text',
    },
    fieldId: {
      control: 'text',
    },
    ariaDescribedBy: {
      control: 'text',
    },
    minLength: {
      control: 'number',
    },
    maxLength: {
      control: 'number',
    },
    min: {
      control: 'number',
    },
    max: {
      control: 'number',
    },
    autoComplete: {
      control: 'text',
      description: '`on`, `off`, or an autofill token such as `email`, `name`, `tel`.',
    },
  },
  args: {
    label: 'Email address',
    placeholder: 'you@example.com',
    name: 'email',
    type: 'email',
    autoComplete: 'email',
    fieldNote: 'We send the receipt here.',
  },
};

const Template = (args) => html`<al-input ${spread(args)}></al-input>`;

/**
 * An email field as a form ships it: a real label, the native `type` and an
 * autofill token, a field note, and a `name` so the value reaches the form.
 */
export const Default = Template.bind({});
Default.args = {};

export const Filled = Template.bind({});
Filled.args = {
  value: 'dana@example.com'
};

/** Set `isError` and `errorNote` together: the note renders only while `isError` is on. */
export const Error = Template.bind({});
Error.args = {
  value: 'dana@',
  isError: true,
  errorNote: 'Enter an email address like name@example.com.',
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

/**
 * The v2 replacement for the floating label: the label sits inside the field's
 * top padding, above the value. Unlike the floating label it is STATIC — it
 * renders identically in every state, so there is no jump on focus and no
 * background patch punched through the field's border.
 */
export const InsetLabel = Template.bind({});
InsetLabel.args = {
  labelPosition: 'inset',
  label: 'Company',
  value: 'Southleft',
};

export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true
};

const TemplateSlottedFieldNote = (args) => html`
  <al-input ${spread(args)}>
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>We send the receipt here.</al-field-note>
  </al-input>`;

/** Slotted notes can carry an icon, but cannot be referenced by `aria-describedby`; prefer `fieldNote` for plain text. */
export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {
  fieldNote: undefined,
};

const TemplateSlottedErrorNote = (args) => html`
  <al-input ${spread(args)}>
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Enter an email address like name@example.com.</al-field-note>
  </al-input>`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  fieldNote: undefined,
};

const TemplateIconBefore = (args) => html`
  <al-input ${spread(args)}>
    <al-icon slot="before" name="envelope-simple"></al-icon>
  </al-input>
`;
export const WithIconBefore = TemplateIconBefore.bind({});
WithIconBefore.args = {};

const TemplateIconAfter= (args) => html`
  <al-input ${spread(args)}>
    <al-icon slot="after" name="paperclip"></al-icon>
  </al-input>
`;

export const WithIconAfter = TemplateIconAfter.bind({});
WithIconAfter.args = {
  label: 'Attachment name',
  type: 'text',
  autoComplete: 'off',
  name: 'attachment',
  placeholder: 'invoice-0425.pdf',
  fieldNote: undefined,
};

const TemplateIconBeforeAfter= (args) => html`
  <al-input ${spread(args)}>
    <al-icon slot="before" name="package"></al-icon>
    <span slot="after">kg</span>
  </al-input>
`;
const weightArgs = {
  label: 'Shipping weight',
  type: 'number',
  autoComplete: 'off',
  name: 'weight',
  placeholder: '0.0',
  fieldNote: undefined,
};

export const WithIconBeforeAfter = TemplateIconBeforeAfter.bind({});
WithIconBeforeAfter.args = { ...weightArgs };

export const WithIconBeforeAfterDisabled = TemplateIconBeforeAfter.bind({});
WithIconBeforeAfterDisabled.args = {
  ...weightArgs,
  isDisabled: true,
};

/** `maxLength` sets the native limit and renders a live `n/max` counter. */
export const WithMaxLength = Template.bind({});
WithMaxLength.args = {
  label: 'Display name',
  type: 'text',
  autoComplete: 'nickname',
  name: 'displayName',
  placeholder: '',
  value: 'Dana',
  maxLength: '40',
  fieldNote: undefined,
};

/** `isFocused` is autofocus: it focuses the field once on first render. It is not a focus state. */
export const WithAutoFocus = Template.bind({});
WithAutoFocus.args = {
  isFocused: true,
};

export const Password = Template.bind({});
Password.args = {
  label: 'Password',
  type: 'password',
  autoComplete: 'current-password',
  name: 'password',
  placeholder: '',
  fieldNote: 'Use 8 or more characters.',
};

/*------------------------------------*\
  #STORYBOOK TESTS
\*------------------------------------*/

