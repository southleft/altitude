import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../badge/badge';
import '../icon/icon';
import { chartLine, gear, listChecks } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import '../tab-panel/tab-panel';
import '../tab/tab';
import './tabs';

registerIcons({ 'chart-line': chartLine, gear, 'list-checks': listChecks });

export default {
  title: 'Molecules/Navigation/Tabs',
  component: 'al-tabs',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onTabsChange']
    }
  },
  argTypes: {
    // `variant` has one value; leaving it unset is the default layout.
    variant: {
      control: { type: 'select' },
      options: [undefined, 'stretch']
    },
    activeIndex: {
      control: 'number'
    }
  }
};

/*
 * A portfolio's three peer views. Tabs and panels pair up by ORDER: the first
 * <al-tab> shows the first <al-tab-panel slot="panel">.
 */
const Template = (args) => html`
  <al-tabs ${spread(args)}>
    <al-tab>Positions</al-tab>
    <al-tab>Open orders<al-badge variant="info">3</al-badge></al-tab>
    <al-tab>History</al-tab>
    <al-tab-panel slot="panel">Four open positions worth $48,210.55 in total.</al-tab-panel>
    <al-tab-panel slot="panel">Three limit orders are waiting to fill.</al-tab-panel>
    <al-tab-panel slot="panel">No trades in the last 30 days.</al-tab-panel>
  </al-tabs>
`;

export const Default = Template.bind({});
Default.args = {};

export const Stretch = Template.bind({});
Stretch.args = {
  variant: 'stretch'
};

export const WithActiveIndex = Template.bind({});
WithActiveIndex.args = {
  activeIndex: '2'
};

const TemplateWithIcons = (args) => html`
  <al-tabs ${spread(args)}>
    <al-tab><al-icon name="chart-line"></al-icon>Performance</al-tab>
    <al-tab><al-icon name="list-checks"></al-icon>Tasks</al-tab>
    <al-tab><al-icon name="gear"></al-icon><span class="al-u-is-vishidden">Settings</span></al-tab>
    <al-tab ?isDisabled=${true}>Billing</al-tab>
    <al-tab-panel slot="panel">Performance over the selected period.</al-tab-panel>
    <al-tab-panel slot="panel">Tasks assigned to you.</al-tab-panel>
    <al-tab-panel slot="panel">Workspace settings.</al-tab-panel>
    <al-tab-panel slot="panel">Billing is available to account owners only.</al-tab-panel>
  </al-tabs>
`;

/** Icons sit before the label; an icon-only tab keeps a visually hidden label. A disabled tab is skipped by the arrow keys. */
export const WithIconsAndDisabledTab = TemplateWithIcons.bind({});
WithIconsAndDisabledTab.args = {};

const TemplateWithScroll = (args) => html`
  <div style="max-width: 530px;">
    <al-tabs ${spread(args)}>
      ${['Overview', 'Usage', 'Accessibility', 'Tokens', 'Patterns', 'Anatomy', 'Behavior', 'Theming', 'Migration'].map(
        (label) => html`<al-tab>${label}</al-tab>`
      )}
      <al-tab ?isDisabled=${true}>Changelog</al-tab>
      ${['Overview', 'Usage', 'Accessibility', 'Tokens', 'Patterns', 'Anatomy', 'Behavior', 'Theming', 'Migration', 'Changelog'].map(
        (label) => html`<al-tab-panel slot="panel">${label} content.</al-tab-panel>`
      )}
    </al-tabs>
  </div>
`;

/** More tabs than fit: Previous / Next scroll buttons appear at the ends of the row. */
export const WithScroll = TemplateWithScroll.bind({});
WithScroll.args = {};
