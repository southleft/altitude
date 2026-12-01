import { html } from 'lit';
import { spread } from '../../directives/spread';
import { registerIcons } from '../icon/registry';
import caretLeft from '../icon/phosphor/caret-left';
import '../icon/icon';
import './pagination-item';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({ 'caret-left': caretLeft });

/*
 * al-pagination renders these items itself; compose them directly only for a custom pager.
 */
export default {
  title: 'Atoms/Navigation/Pagination Item',
  component: 'al-pagination-item',
  tags: [ 'autodocs' ],
  parameters: { status: { type: 'beta' } },
};

const Template = (args) => html`<al-pagination-item ${spread(args)}>1</al-pagination-item>`;

export const Default = Template.bind({});
Default.args = {};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};

export const Selected = Template.bind({});
Selected.args = {
  isSelected: true
};

/* An icon-only arrow needs `ariaLabel` for its accessible name. */
export const Previous = () => html`
  <al-pagination-item ariaLabel="Previous">
    <al-icon name="caret-left"></al-icon>
  </al-pagination-item>
`;
