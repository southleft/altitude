import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../button/button';
import './badge';

export default {
  title: 'Atoms/Badge',
  component: 'al-badge',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered'
  },
  argTypes: {
    isDot: {
      control: 'boolean'
    },
    variant: {
      control: 'radio',
      options: ['neutral', 'info', 'success', 'warning', 'danger']
    },
    position: {
      control: 'radio',
      options: ['top-left', 'top-right', 'bottom-left', 'bottom-right']
    }
  }
};

const Template = ({ text, ...args }) => html`<al-badge ${spread(args)}>${text ?? 'Draft'}</al-badge>`;

export const Default = Template.bind({});
Default.args = {};

export const DefaultNeutral = Template.bind({});
DefaultNeutral.args = {
  variant: 'neutral',
  text: 'Archived'
};

export const DefaultInfo = Template.bind({});
DefaultInfo.args = {
  variant: 'info',
  text: 'v2.0'
};

export const DefaultSuccess = Template.bind({});
DefaultSuccess.args = {
  variant: 'success',
  text: 'Active'
};

export const DefaultWarning = Template.bind({});
DefaultWarning.args = {
  variant: 'warning',
  text: 'Pending'
};

export const DefaultDanger = Template.bind({});
DefaultDanger.args = {
  variant: 'danger',
  text: 'Overdue'
};

/*
 * A dot keeps its text for screen readers (it is only visually hidden), so
 * each dot story carries the label a reader would hear.
 */
export const Dot = Template.bind({});
Dot.args = {
  isDot: true,
  text: 'Offline'
};

export const DotInfo = Template.bind({});
DotInfo.args = {
  isDot: true,
  variant: 'info',
  text: 'New'
};

export const DotSuccess = Template.bind({});
DotSuccess.args = {
  isDot: true,
  variant: 'success',
  text: 'Online'
};

export const DotWarning = Template.bind({});
DotWarning.args = {
  isDot: true,
  variant: 'warning',
  text: 'Away'
};

export const DotDanger = Template.bind({});
DotDanger.args = {
  isDot: true,
  variant: 'danger',
  text: 'Busy'
};

/*
 * `position` pins the badge to a corner of its PARENT element (the badge sets
 * position: relative on it), so the badge and the control it marks share a
 * parent that hugs the control. A full-width block parent would put the dot
 * at the far edge of the row instead.
 */
const TemplatePosition = (args) => html`
  <span style="display: inline-flex">
    <al-button variant="tertiary">Inbox</al-button>
    <al-badge ${spread(args)}>3 unread</al-badge>
  </span>
`;

export const PositionTopLeft = TemplatePosition.bind({});
PositionTopLeft.args = {
  isDot: true,
  variant: 'success',
  position: 'top-left'
};

export const PositionTopRight = TemplatePosition.bind({});
PositionTopRight.args = {
  isDot: true,
  variant: 'success',
  position: 'top-right'
};

export const PositionBottomLeft = TemplatePosition.bind({});
PositionBottomLeft.args = {
  isDot: true,
  variant: 'success',
  position: 'bottom-left'
};

export const PositionBottomRight = TemplatePosition.bind({});
PositionBottomRight.args = {
  isDot: true,
  variant: 'success',
  position: 'bottom-right'
};
