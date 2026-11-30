import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../badge/badge';
import '../icon/icon';
import { checkCircle, clockCounterClockwise } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import '../tab-panel/tab-panel';
import '../tabs/tabs';
import './tab';

registerIcons({ 'check-circle': checkCircle, 'clock-counter-clockwise': clockCounterClockwise });

/*
 * <al-tab> is only meaningful inside <al-tabs>, which owns selection, keyboard
 * and the tablist role. The Default story shows it in that context; the other
 * stories render one tab on its own purely to preview its visual states.
 */
export default {
  title: 'Atoms/Navigation/Tab',
  component: 'al-tab',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onTabSelect']
    }
  },
  argTypes: {
    isActive: {
      control: 'boolean',
    },
    isDisabled: {
      control: 'boolean',
    },
  },
};

/** What a tab label can hold: text, an icon before it, a badge count after it. */
export const Default = () => html`
  <al-tabs>
    <al-tab>Positions</al-tab>
    <al-tab>Open orders<al-badge variant="info">2</al-badge></al-tab>
    <al-tab><al-icon name="clock-counter-clockwise"></al-icon>History</al-tab>
    <al-tab-panel slot="panel">Four open positions.</al-tab-panel>
    <al-tab-panel slot="panel">Two limit orders are waiting to fill.</al-tab-panel>
    <al-tab-panel slot="panel">No trades in the last 30 days.</al-tab-panel>
  </al-tabs>
`;

const Template = (args) => html`<al-tab ${spread(args)}><al-icon name="check-circle"></al-icon>Open orders<al-badge variant="info">2</al-badge></al-tab>`;

export const Unselected = Template.bind({});
Unselected.args = {};

export const Selected = Template.bind({});
Selected.args = {
  isActive: true,
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true,
};

export const DisabledSelected = Template.bind({});
DisabledSelected.args = {
  isActive: true,
  isDisabled: true,
};

const TemplateWithIconOnly = (args) => html`<al-tab ${spread(args)}><al-icon name="check-circle"></al-icon><span class="al-u-is-vishidden">Completed</span></al-tab>`;

/** Icon-only: keep a visually hidden text label inside the slot. */
export const WithIconOnly = TemplateWithIconOnly.bind({});
WithIconOnly.args = {
};
