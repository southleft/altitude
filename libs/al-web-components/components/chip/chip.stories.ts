import { html } from 'lit';
import { spread } from '../../directives/spread';
import './chip';
import '../icon/icon';
import '../layout/layout';
import { warning } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';

registerIcons({ warning });

export default {
  title: 'Atoms/Chip',
  component: 'al-chip',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['click', 'onChipClose']
    }
  },
  argTypes: {
    variant: {
      control: { type: 'radio' },
      options: ['neutral', 'bare', 'primary', 'secondary', 'tertiary']
    },
    type: {
      control: { type: 'radio' },
      options: ['squared']
    },
    isDismissible: {
      control: 'boolean'
    }
  }
};

const Template = ({ text, ...args }) => html`<al-chip ${spread(args)}>${text ?? 'Design'}</al-chip>`;

export const Default = Template.bind({});
Default.args = {};

export const Secondary = Template.bind({});
Secondary.args = {
  variant: 'secondary',
  text: 'Engineering'
};

export const Primary = Template.bind({});
Primary.args = {
  variant: 'primary',
  text: 'Research'
};

export const Tertiary = Template.bind({});
Tertiary.args = {
  variant: 'tertiary',
  text: 'Stable'
};

export const Neutral = Template.bind({});
Neutral.args = {
  variant: 'neutral'
};

export const Bare = Template.bind({});
Bare.args = {
  variant: 'bare'
};

const TemplateIcon = (args) => html`<al-chip ${spread(args)}><al-icon name="warning"></al-icon>Low stock</al-chip>`;

export const WithIcon = TemplateIcon.bind({});
WithIcon.args = {};

export const WithIconDismissible = TemplateIcon.bind({});
WithIconDismissible.args = {
  isDismissible: true
};

export const WithDismissible = Template.bind({});
WithDismissible.args = {
  isDismissible: true,
  text: 'Category: Electronics'
};

export const Squared = Template.bind({});
Squared.args = {
  type: 'squared'
};

/**
 * Applied filters above a data table. Chips sit in a wrapping row `<al-layout>`;
 * each removes itself and fires `onChipClose`.
 */
export const FilterRow = () => html`
  <al-layout direction="row" gap="xs" wrap>
    <al-chip ?isDismissible=${true}>Category: Electronics</al-chip>
    <al-chip ?isDismissible=${true}>Warehouse: Austin</al-chip>
    <al-chip ?isDismissible=${true}>Stock: Low</al-chip>
  </al-layout>
`;
