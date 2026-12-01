import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../icon/icon';
import { truck } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import '../stepper/stepper';
import './stepper-item';

registerIcons({ truck });

/*
 * <al-stepper-item> belongs inside <al-stepper>, which numbers the steps,
 * flags the last one and sets the orientation. The Default story shows that;
 * the other stories render one item on its own purely to preview its states
 * (stepNumber / isLast are only set by hand here because there is no parent).
 */
export default {
  title: 'Atoms/Navigation/Stepper Item',
  component: 'al-stepper-item',
  tags: [ 'autodocs' ],
  parameters: {
    status: {
      type: 'beta'
    },
    layout: 'centered'
  },
  argTypes: {
    // `variant` has one value; leaving it unset is the row layout.
    variant: {
      control: { type: 'select' },
      options: [undefined, 'vertical']
    },
    isActive: {
      control: 'boolean'
    },
    isComplete: {
      control: 'boolean'
    },
    isLast: {
      control: 'boolean'
    }
  }
};

export const Default = () => html`
  <al-stepper>
    <al-stepper-item ?isComplete=${true}>Account<span slot="description">Email and password</span></al-stepper-item>
    <al-stepper-item ?isActive=${true}>Profile<span slot="description">Name and photo</span></al-stepper-item>
    <al-stepper-item>Invite team<span slot="description">Optional</span></al-stepper-item>
  </al-stepper>
`;

const Template = (args) => html`
  <al-stepper-item ${spread(args)}>
    <al-icon slot="icon" name="truck"></al-icon>Shipping
    <span slot="description">Address and delivery</span>
  </al-stepper-item>
`;

export const Upcoming = Template.bind({});
Upcoming.args = {};

export const Active = Template.bind({});
Active.args = {
  isActive: true
};

export const Completed = Template.bind({});
Completed.args = {
  isComplete: true
};

export const Last = Template.bind({});
Last.args = {
  isLast: true
};

export const Vertical = Template.bind({});
Vertical.args = {
  variant: 'vertical'
};

export const VerticalActive = Template.bind({});
VerticalActive.args = {
  variant: 'vertical',
  isActive: true
};

export const VerticalCompleted = Template.bind({});
VerticalCompleted.args = {
  variant: 'vertical',
  isComplete: true
};

export const VerticalLast = Template.bind({});
VerticalLast.args = {
  variant: 'vertical',
  isLast: true
};
