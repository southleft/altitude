import { html } from 'lit';
import { spread } from '../../directives/spread';
import './calendar';

export default {
  title: 'Atoms/Form/Calendar',
  component: 'al-calendar',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onCalendarChange']
    }
  },
  argTypes: {
    dateFormat: {
      control: 'select',
      options: ['MMM dd, yyyy', 'MM/dd/yyyy', 'dd/MM/yyyy', 'yyyy/MM/dd', 'MMM dd yyyy', 'dd MMM yyyy']
    },
    disabledMinDate: { control: 'text' },
    disabledMaxDate: { control: 'text' },
    multiYear: { control: 'number' },
    isDayShortHand: { control: 'boolean' },
    startOnMonday: { control: 'boolean' },
    disabled: { control: 'boolean' },
    previousButtonText: { control: 'text' },
    nextButtonText: { control: 'text' },
    monthSelectorLabel: { control: 'text' }
  }
};

export const Default = (args) => html` <al-calendar ${spread(args)}></al-calendar> `;

export const DisabledMinMaxDate = () => html` <al-calendar disabledMinDate="2023/10/03" disabledMaxDate="2023/12/30"></al-calendar> `;

export const MultiYear = () => html` <al-calendar multiyear="30"></al-calendar> `;

export const StartOnMonday = () => html` <al-calendar ?startOnMonday=${true} ?isDayShortHand=${true}></al-calendar> `;

/**
 * `dateFormat` shapes only `detail.value` of `onCalendarChange`; the grid looks the same.
 */
export const DateFormatIso = () => html` <al-calendar dateFormat="yyyy/MM/dd"></al-calendar> `;

/**
 * A preselected day: `selectedDate` takes a Date (or a `yyyy-mm-dd` string) and is highlighted.
 */
export const Preselected = () => html` <al-calendar .currentDate=${new Date(2026, 2, 1)} .selectedDate=${new Date(2026, 2, 18)}></al-calendar> `;

export const Disabled = () => html` <al-calendar disabled></al-calendar> `;
