import { html } from 'lit';
import { spread } from '../../directives/spread';
import './time-selector-list';

export default {
  title: 'Atoms/Form/Time Selector List',
  component: 'al-time-selector-list',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onTimeSelectorListChange']
    }
  },
  argTypes: {
    direction: {
      control: 'radio',
      options: ['column', 'row'],
    },
  },
};

/** The slots are generated; the element takes no children. */
const Template = (args) => html`<al-time-selector-list ${spread(args)} data-testid="time-selector-list"></al-time-selector-list>`;

/** A whole day in 30-minute slots — the defaults. */
export const Default = Template.bind({});
Default.args = {};

export const Horizontal = Template.bind({});
Horizontal.args = {
  direction: 'row'
};

/**
 * A delivery window: 9:00 to 17:00 in 30-minute slots, with 9:30 preselected
 * and everything after 4 PM unavailable.
 */
export const BusinessHours = Template.bind({});
BusinessHours.args = {
  timeSelectorLabel: 'Delivery time',
  timeStart: '9',
  timeEnd: '17',
  activeTime: '09:30',
  disabledMaxTime: '16:00',
};

/** A 24-hour clock, in quarter hours. */
export const TwentyFourHour = (args) => html`
  <al-time-selector-list ${spread(args)} ?is24HourFormat=${true} timeIncrements="15" timeStart="6" timeEnd="12"></al-time-selector-list>
`;
TwentyFourHour.args = {};
