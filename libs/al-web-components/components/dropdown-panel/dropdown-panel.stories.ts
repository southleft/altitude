import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../icon/icon';
import { checkCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import '../list-item/list-item';
import '../list/list';
import '../search/search';
import './dropdown-panel';

registerIcons({ 'check-circle': checkCircle });

export default {
  title: 'Atoms/Dropdown Panel',
  component: 'al-dropdown-panel',
  tags: ['autodocs'],
  parameters: { status: { type: 'beta' } }
};

/**
 * The static surface on its own. In product UI it is the popup body of a
 * composite (al-combobox, al-search); it does not open, close or position itself.
 */
export const Default = {
  render: (args) => html`
    <al-dropdown-panel ${spread(args)}>
      <al-list>
        <al-list-item>Newest first</al-list-item>
        <al-list-item>Oldest first</al-list-item>
        <al-list-item>Price: low to high</al-list-item>
        <al-list-item>Price: high to low</al-list-item>
        <al-list-item>Best selling</al-list-item>
      </al-list>
    </al-dropdown-panel>
  `,
  args: {}
};

/** `hasScroll` caps the body at 160px and scrolls the rest. */
export const WithScroll = {
  render: () => html`
    <al-dropdown-panel ?hasScroll=${true}>
      <al-list>
        <al-list-item>Austin, TX</al-list-item>
        <al-list-item>Boston, MA</al-list-item>
        <al-list-item>Chicago, IL</al-list-item>
        <al-list-item>Denver, CO</al-list-item>
        <al-list-item>Miami, FL</al-list-item>
        <al-list-item>Portland, OR</al-list-item>
        <al-list-item>Seattle, WA</al-list-item>
        <al-list-item>Toronto, ON</al-list-item>
      </al-list>
    </al-dropdown-panel>
  `
};

export const WithIconList = {
  render: () => html`
    <al-dropdown-panel>
      <al-list>
        <al-list-item><al-icon name="check-circle" slot="before"></al-icon>In stock</al-list-item>
        <al-list-item><al-icon name="check-circle" slot="before"></al-icon>Ships in 2 days</al-list-item>
        <al-list-item><al-icon name="check-circle" slot="before"></al-icon>Free returns</al-list-item>
      </al-list>
    </al-dropdown-panel>
  `
};

/** A slotted `header` gets the bordered header row automatically; no flag is needed. */
export const WithSearch = {
  render: () => html`
    <al-dropdown-panel ?hasScroll=${true}>
      <al-search slot="header" label="Filter warehouses" ?hideLabel=${true} placeholder="Filter warehouses"></al-search>
      <al-list>
        <al-list-item>Austin, TX</al-list-item>
        <al-list-item>Boston, MA</al-list-item>
        <al-list-item>Chicago, IL</al-list-item>
        <al-list-item>Denver, CO</al-list-item>
        <al-list-item>Miami, FL</al-list-item>
        <al-list-item>Portland, OR</al-list-item>
      </al-list>
    </al-dropdown-panel>
  `
};
