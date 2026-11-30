import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../field-note/field-note';
import '../icon/icon';
import { paperclip, question, smiley, warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './textarea';

registerIcons({ paperclip, question, smiley, 'warning-circle': warningCircle });

export default {
  title: 'Atoms/Form/Textarea',
  component: 'al-textarea',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onTextareaChange']
    },
  },
  argTypes: {
    rows: {
      control: 'number',
    },
    cols: {
      control: 'number',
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
    minLength: {
      control: 'number',
    },
    maxLength: {
      control: 'number',
    },
  },
  args: {
    label: 'Product description',
    placeholder: 'What should a shopper know before buying?',
    name: 'description',
    fieldNote: 'Shown on the product page.',
    rows: '4',
  },
};

const Template = (args) => html`<al-textarea ${spread(args)} data-testid="textarea"></al-textarea>`;

export const Default = Template.bind({});
Default.args = {};

export const Filled = Template.bind({});
Filled.args = {
  value: 'Insulated stainless-steel bottle that keeps drinks cold for 24 hours and hot for 12.'
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  errorNote: 'Add a description before publishing.',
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
  <al-textarea ${spread(args)}>
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>Shown on the product page.</al-field-note>
  </al-textarea>`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {
};

const TemplateSlottedErrorNote = (args) => html`
  <al-textarea ${spread(args)}>
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Add a description before publishing.</al-field-note>
  </al-textarea>`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  fieldNote: false,
};

const TemplateIconBefore = (args) => html`
  <al-textarea ${spread(args)}>
    <al-icon name="smiley" slot="before"></al-icon>
  </al-textarea>
`;
export const WithIconBefore = TemplateIconBefore.bind({});
WithIconBefore.args = {};

const TemplateIconAfter= (args) => html`
  <al-textarea ${spread(args)}>
    <al-icon name="paperclip" slot="after"></al-icon>
  </al-textarea>
`;
export const WithIconAfter = TemplateIconAfter.bind({});
WithIconAfter.args = {};

const TemplateIconBeforeAfter= (args) => html`
  <al-textarea ${spread(args)}>
    <al-icon name="smiley" slot="before"></al-icon>
    <span slot="after">EN</span>
    <al-icon name="paperclip" slot="after"></al-icon>
  </al-textarea>
`;
export const WithIconBeforeAfter = TemplateIconBeforeAfter.bind({});
WithIconBeforeAfter.args = {};

export const WithMaxLength = Template.bind({});
WithMaxLength.args = {
  value: 'Insulated stainless-steel bottle that keeps drinks cold for 24 hours and hot for 12.',
  minLength: '15',
  maxLength: '250',
  cols: '30',
};

export const WithAutoFocus = Template.bind({});
WithAutoFocus.args = {
  isFocused: true,
};
