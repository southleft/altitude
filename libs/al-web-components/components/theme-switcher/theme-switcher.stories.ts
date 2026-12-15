import { html } from 'lit';
import './theme-switcher';
import '../theme/theme';
import '../card/card';
import '../layout/layout';
import '../button/button';

export default {
  title: 'Molecules/Theme Switcher',
  component: 'al-theme-switcher',
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onThemeSwitcherChange']
    },
    layout: 'centered',
  },
};

/**
 * The gear button. Activating it opens a drawer of selects for the colour
 * scheme, density, text size, contrast, motion and shape; each choice is set on
 * the `<al-theme>` that encloses the switcher.
 */
export const Default = {
  args: { label: 'Display settings' },
  render: (args) => html`
    <al-theme color-scheme="light">
      <al-theme-switcher label=${args.label} data-testid="theme-switcher"></al-theme-switcher>
    </al-theme>
  `,
};

/**
 * Scoped to one region: the switcher sets the `<al-theme>` around this card
 * only, so the preview changes and the rest of the page does not.
 */
export const ScopedToARegion = {
  render: () => html`
    <al-theme color-scheme="light">
      <al-card>
        <al-layout direction="column" gap="md">
          <al-layout direction="row" align="center" justify="between" gap="md">
            <span>Preview settings</span>
            <al-theme-switcher label="Preview settings"></al-theme-switcher>
          </al-layout>
          <al-layout direction="row" gap="sm">
            <al-button variant="primary">Save</al-button>
            <al-button>Cancel</al-button>
          </al-layout>
        </al-layout>
      </al-card>
    </al-theme>
  `,
};

/**
 * Remembered across page loads: with `storageKey`, choices are saved in
 * `localStorage` and restored when the switcher connects. "Reset to defaults"
 * clears them.
 */
export const Remembered = {
  render: () => html`
    <al-theme color-scheme="light">
      <al-theme-switcher storageKey="al-theme-switcher-story"></al-theme-switcher>
    </al-theme>
  `,
};
