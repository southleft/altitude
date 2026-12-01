import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../layout/layout';
import './skeleton';

export default {
  title: 'Atoms/Skeleton',
  component: 'al-skeleton',
  // HIDDEN FROM THE SIDEBAR. `'!autodocs'` opts this meta out of the global
  // `tags: ['autodocs']` in `.storybook/preview.ts`, and with `docs.docsMode` on
  // in `main.ts` the individual stories are already hidden — so dropping the docs
  // entry removes the component from the sidebar entirely. The component itself
  // is untouched and still exported from `bundle.ts`.
  tags: [ '!autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
  },
  argTypes: {
    // Unset is the text-line bar; `variant` only adds the two 1:1 shapes.
    variant: {
      control: { type: 'select' },
      options: [undefined, 'circle', 'square']
    }
  }
};

/*
 * A loading list row: an avatar circle beside two text lines. al-layout owns
 * the arrangement; the skeletons only stand in for the content. Put
 * aria-busy="true" on the region that is loading.
 */
export const Default = () => html`
  <al-layout direction="row" gap="md" align="center" aria-busy="true">
    <al-skeleton variant="circle" width="40"></al-skeleton>
    <al-layout gap="xs">
      <al-skeleton width="240"></al-skeleton>
      <al-skeleton width="160"></al-skeleton>
    </al-layout>
  </al-layout>
`;

const Template = (args) => html`<al-skeleton ${spread(args)}></al-skeleton>`;

export const Bar = Template.bind({});
Bar.args = {
  width: '200',
};

export const Circle = Template.bind({});
Circle.args = {
  variant: 'circle',
  width: '100',
  height: '100',
};

export const Square = Template.bind({});
Square.args = {
  variant: 'square',
  width: '100',
};
