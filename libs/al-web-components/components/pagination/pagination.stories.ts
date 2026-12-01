import { html } from 'lit';
import { spread } from '../../directives/spread';
import './pagination';

export default {
  title: 'Molecules/Navigation/Pagination',
  component: 'al-pagination',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onPaginationChange']
    },
    layout: 'centered'
  },
  argTypes: {
    variant: {
      options: ['small'],
      control: { type: 'radio' }
    }
  },
  args: {
    totalRecords: '200',
    pageSize: '20'
  }
};

/*
 * Under a product table: 200 records, 20 per page. `pageSizeOptions` is a JSON array attribute
 * and should include `pageSize`. Render the rows for `e.detail.pageNumber` on `onPaginationChange`.
 */
const Template = (args) => html`<al-pagination ariaLabel="Product pages" pageSizeOptions="[10, 20, 50]" ${spread(args)}></al-pagination>`;

export const Default = Template.bind({});
Default.args = {};

/* Opens on page 5: `currentItem` is kept on the first render. */
export const StartingPage = Template.bind({});
StartingPage.args = {
  currentItem: '5'
};

export const Small = Template.bind({});
Small.args = {
  variant: 'small'
};
