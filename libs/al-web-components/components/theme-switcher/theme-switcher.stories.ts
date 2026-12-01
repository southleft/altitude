import { html } from 'lit';
import { spread } from '../../directives/spread';
import './theme-switcher';
import '../theme/theme';
import '../card/card';
import '../layout/layout';

export default {
  title: 'Molecules/Theme Switcher',
  component: 'al-theme-switcher',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onThemeSwitcherChange']
    },
    layout: 'centered',
  },
};

/**
 * The switcher on its own. Wherever it renders inside an `<al-theme>`, a
 * choice sets that host's `mode`; it takes no attributes of its own.
 */
const Template = (args) => html`<al-theme-switcher ${spread(args)} data-testid="theme-switcher"></al-theme-switcher>`;

export const Default = Template.bind({});
Default.args = {};

/**
 * Scoped to one region: the switcher changes the `mode` of the `<al-theme>`
 * that encloses it, so only this card's subtree switches.
 */
export const ScopedToARegion = () => html`
  <al-theme mode="light">
    <al-card>
      <al-layout direction="row" align="center" justify="between" gap="md">
        <span>Preview colour mode</span>
        <al-theme-switcher></al-theme-switcher>
      </al-layout>
    </al-card>
  </al-theme>
`;
