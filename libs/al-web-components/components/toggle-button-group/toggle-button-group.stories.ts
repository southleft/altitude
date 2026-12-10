import { html } from 'lit';
import './toggle-button-group';
import '../toggle-button/toggle-button';
import '../layout/layout';

export default {
  title: 'Molecules/Toggle Button Group',
  component: 'al-toggle-button-group',
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onToggleButtonGroupChange']
    },
    layout: 'centered',
  },
};

/**
 * A segmented control: joined segments, one selected. Tab reaches the
 * selected segment; the arrow keys move between segments.
 */
export const Default = {
  args: { label: 'Chart range', value: '1W' },
  render: (args) => html`
    <al-toggle-button-group label=${args.label} value=${args.value}>
      <al-layout direction="row" gap="none">
        <al-toggle-button variant="background" value="1D">1D</al-toggle-button>
        <al-toggle-button variant="background" value="1W">1W</al-toggle-button>
        <al-toggle-button variant="background" value="1M">1M</al-toggle-button>
        <al-toggle-button variant="background" value="1Y">1Y</al-toggle-button>
      </al-layout>
    </al-toggle-button-group>
  `,
};

/**
 * Filter chips: a wrapping row where one filter applies at a time. The
 * arrangement is the nested `<al-layout>`; the group only owns the selection.
 */
export const FilterChips = {
  render: () => html`
    <al-toggle-button-group label="Filter by status" value="all">
      <al-layout direction="row" wrap gap="xs">
        <al-toggle-button variant="background" value="all">All</al-toggle-button>
        <al-toggle-button variant="background" value="stable">Stable</al-toggle-button>
        <al-toggle-button variant="background" value="beta">Beta</al-toggle-button>
        <al-toggle-button variant="background" value="deprecated">Deprecated</al-toggle-button>
      </al-layout>
    </al-toggle-button-group>
  `,
};
