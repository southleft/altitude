import { html } from 'lit';
import { spread } from '../../directives/spread';
import './range';

export default {
  title: 'Atoms/Form/Range',
  component: 'al-range',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onRangeDrag', 'onRangeOutputValueChange']
    }
  },
  argTypes: {
    behavior: {
      options: ['range'],
      control: { type: 'radio' }
    }
  },
  args: {
    label: 'Low-stock threshold',
    fieldNote: 'Products at or below this many units are flagged as low stock.'
  }
};

const Template = (args) => html`<al-range ${spread(args)}></al-range>`;

/* A single value: read it from `onRangeDrag` (`e.detail.value`), which fires once dragging settles. */
export const Default = Template.bind({});
Default.args = {
  value: '20'
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  errorNote: 'Set a threshold above zero.',
  value: '0'
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true,
  value: '20'
};

export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true,
  value: '20'
};

export const WithTooltip = Template.bind({});
WithTooltip.args = {
  hasTooltip: true,
  handleLabelUnit: ' units',
  value: '20'
};

export const WithOutput = Template.bind({});
WithOutput.args = {
  hasOutput: true,
  value: '20'
};

export const WithStep = Template.bind({});
WithStep.args = {
  step: '10',
  value: '20'
};

/*
 * Dual thumbs: `onRangeDrag` reports `minValue`/`maxValue`; `minSelected`/`maxSelected` would set a
 * starting span. The story starts at the full span because a narrower one trips axe's target-size
 * rule on the overlapping inputs (see the component's known limitation).
 */
export const Range = Template.bind({});
Range.args = {
  behavior: 'range',
  label: 'Price range',
  fieldNote: 'Shows products priced between the two values.'
};

export const RangeWithOutput = Template.bind({});
RangeWithOutput.args = {
  ...Range.args,
  hasOutput: true
};
