import { html } from 'lit';
import { spread } from '../../directives/spread';
import './divider';
import '../layout/layout';
import '../text-block/text-block';

export default {
  title: 'Atoms/Divider',
  component: 'al-divider',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered'
  },
  argTypes: {
    orientation: {
      control: 'radio',
      options: ['horizontal', 'vertical']
    }
  }
};

/** A horizontal rule between two blocks of related text. Horizontal is the default orientation. */
export const Default = {
  render: (args) => html`
    <al-layout direction="column" gap="md">
      <al-text-block>Tokens are grouped into three tiers.</al-text-block>
      <al-divider ${spread(args)}></al-divider>
      <al-text-block>Tier-3 is where a brand overrides a role.</al-text-block>
    </al-layout>
  `,
  args: {}
};

/**
 * A vertical rule between items in a row. It stretches to the height of the row
 * `<al-layout>` it sits in and is announced with `aria-orientation="vertical"`.
 */
export const Vertical = {
  render: (args) => html`
    <al-layout direction="row" gap="md">
      <al-text-block>Components</al-text-block>
      <al-divider ${spread(args)}></al-divider>
      <al-text-block>Tokens</al-text-block>
    </al-layout>
  `,
  args: {
    orientation: 'vertical'
  }
};
