import { html } from 'lit';
import { spread } from '../../directives/spread';
import './progress';

export default {
  title: 'Atoms/Progress',
  component: 'al-progress',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onProgressChange' ]
    },
  },
  argTypes: {
    isCircle: {
      control: 'boolean'
    },
    circleSize: {
      options: ['sm', 'md', 'lg', 'xl'],
      control: { type: 'radio' }
    },
    showLabel: {
      control: 'boolean'
    },
    labelType: {
      options: ['ratio'],
      control: { type: 'radio' }
    },
    duration: {
      control: 'number'
    },
    currentProgress: {
      control: 'number'
    },
    endProgress: {
      control: 'number'
    },
    labelAria: {
      control: 'text'
    }
  },
  args: {
    labelAria: 'Import progress'
  }
};

const Template = (args) => html`
  <al-progress ${spread(args)}></al-progress>
`;

/* An import job 45% done, with its percentage shown. Always name the bar with `labelAria`. */
export const Default = (args) => html`
  <al-progress ${spread(args)} ?showLabel=${true}></al-progress>
`;
Default.args = {
  currentProgress: '45'
};

export const Empty = Template.bind({});
Empty.args = {};

export const DefaultReversed = Template.bind({});
DefaultReversed.args = {
  currentProgress: '100',
  endProgress: '0'
};

export const DefaultDuration = Template.bind({});
DefaultDuration.args = {
  duration: '3',
};

export const DefaultDurationReversed = Template.bind({});
DefaultDurationReversed.args = {
  ...DefaultReversed.args,
  duration: '3'
};

export const DefaultShowLabel = Template.bind({});
DefaultShowLabel.args = {
  showLabel: true
};

export const DefaultShowLabelRatio = Template.bind({});
DefaultShowLabelRatio.args = {
  ...DefaultShowLabel.args,
  labelType: 'ratio',
  endProgress: '1000'
};

export const DefaultReversedShowLabel = Template.bind({});
DefaultReversedShowLabel.args = {
  ...DefaultReversed.args,
  showLabel: true
};

export const DefaultReversedShowLabelRatio = Template.bind({});
DefaultReversedShowLabelRatio.args = {
  ...DefaultReversedShowLabel.args,
  labelType: 'ratio'
};

export const DefaultDurationShowLabel = Template.bind({});
DefaultDurationShowLabel.args = {
  ...DefaultDuration.args,
  showLabel: true
};

export const DefaultDurationReversedShowLabel = Template.bind({});
DefaultDurationReversedShowLabel.args = {
  ...DefaultDurationReversed.args,
  showLabel: true
};

export const Circle = Template.bind({});
Circle.args = {
  isCircle: true
};

export const CircleReversed = Template.bind({});
CircleReversed.args = {
  ...Circle.args,
  currentProgress: '100',
  endProgress: '0'
};

export const CircleDuration = Template.bind({});
CircleDuration.args = {
  ...Circle.args,
  duration: '3'
};

export const CircleDurationReversed = Template.bind({});
CircleDurationReversed.args = {
  ...CircleReversed.args,
  duration: '3'
};

export const CircleShowLabel = Template.bind({});
CircleShowLabel.args = {
  ...Circle.args,
  showLabel: true
};

export const CircleShowLabelRatio = Template.bind({});
CircleShowLabelRatio.args = {
  ...CircleShowLabel.args,
  labelType: 'ratio',
  endProgress: '1000'
};

export const CircleMd = Template.bind({});
CircleMd.args = {
  ...Circle.args,
  circleSize: 'md'
};

export const CircleMdReversed = Template.bind({});
CircleMdReversed.args = {
  ...CircleReversed.args,
  circleSize: 'md'
};

export const CircleMdDuration = Template.bind({});
CircleMdDuration.args = {
  ...CircleDuration.args,
  circleSize: 'md'
};

export const CircleMdDurationReversed = Template.bind({});
CircleMdDurationReversed.args = {
  ...CircleDurationReversed.args,
  circleSize: 'md'
};

export const CircleMdShowLabel = Template.bind({});
CircleMdShowLabel.args = {
  ...CircleShowLabel.args,
  circleSize: 'md'
};

export const CircleMdShowLabelRatio = Template.bind({});
CircleMdShowLabelRatio.args = {
  ...CircleShowLabelRatio.args,
  circleSize: 'md'
};

export const CircleLg = Template.bind({});
CircleLg.args = {
  ...Circle.args,
  circleSize: 'lg'
};

export const CircleLgReversed = Template.bind({});
CircleLgReversed.args = {
  ...CircleReversed.args,
  circleSize: 'lg'
};

export const CircleLgDuration = Template.bind({});
CircleLgDuration.args = {
  ...CircleDuration.args,
  circleSize: 'lg'
};

export const CircleLgDurationReversed = Template.bind({});
CircleLgDurationReversed.args = {
  ...CircleDurationReversed.args,
  circleSize: 'lg'
};

export const CircleLgShowLabel = Template.bind({});
CircleLgShowLabel.args = {
  ...CircleShowLabel.args,
  circleSize: 'lg'
};

export const CircleLgShowLabelRatio = Template.bind({});
CircleLgShowLabelRatio.args = {
  ...CircleShowLabelRatio.args,
  circleSize: 'lg'
};

export const CircleXl = Template.bind({});
CircleXl.args = {
  ...Circle.args,
  circleSize: 'xl'
};

export const CircleXlReversed = Template.bind({});
CircleXlReversed.args = {
  ...CircleReversed.args,
  circleSize: 'xl'
};

export const CircleXlDuration = Template.bind({});
CircleXlDuration.args = {
  ...CircleDuration.args,
  circleSize: 'xl'
};

export const CircleXlDurationReversed = Template.bind({});
CircleXlDurationReversed.args = {
  ...CircleDurationReversed.args,
  circleSize: 'xl'
};

export const CircleXlShowLabel = Template.bind({});
CircleXlShowLabel.args = {
  ...CircleShowLabel.args,
  circleSize: 'xl'
};

export const CircleXlShowLabelRatio = Template.bind({});
CircleXlShowLabelRatio.args = {
  ...CircleShowLabelRatio.args,
  circleSize: 'xl'
};
