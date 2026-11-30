import { html } from 'lit';
import { spread } from '../../directives/spread';
import './toggle-button';
import '../avatar/avatar';
import '../icon/icon';
import '../layout/layout';
import '../popover/popover';
import '../tooltip/tooltip';
import { caretDown, rows, squaresFour } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import { placeholderImages } from '../../fixtures';

registerIcons({ 'caret-down': caretDown, rows, 'squares-four': squaresFour });

export default {
  title: 'Atoms/Form/Toggle Button',
  component: 'al-toggle-button',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onToggleButtonDeselect', 'onToggleButtonSelect', 'onPopoverCloseButton']
    },
    controls: {
      exclude: ['isSmall', 'slottedEls', 'toggleButton', 'toggleButtonContent']
    }
  },
  argTypes: {
    variant: {
      control: 'radio',
      // Unset = transparent. There is no 'default' value.
      options: ['background']
    },
    isSelected: {
      control: 'boolean'
    },
    hasToggle: {
      control: 'boolean'
    }
  },
};

const Template = (args) => html`
  <al-toggle-button ${spread(args)} data-testid="toggle-button">
    In stock only
  </al-toggle-button>
`;

/**
 * A filter that stays on until it is switched off again: `hasToggle` makes a
 * second activation deselect it (without it, activation only ever selects).
 */
export const Default = (args) => html`
  <al-toggle-button hasToggle ${spread(args)} data-testid="toggle-button">
    In stock only
  </al-toggle-button>
`;
Default.args = {};

/** Icon-only: `label` is the accessible name. */
const TemplateIcon = (args) => html`
  <al-toggle-button label="Grid view" ${spread(args)} data-testid="toggle-button">
    <al-icon name="squares-four" size="lg"></al-icon>
  </al-toggle-button>
`;
export const DefaultIcon = TemplateIcon.bind({});
DefaultIcon.args = {};

const TemplatePrefixIcon = (args) => html`
  <al-toggle-button ${spread(args)} data-testid="toggle-button">
    <al-icon name="squares-four" size="lg"></al-icon>
    Grid view
  </al-toggle-button>
`;
export const DefaultPrefixIcon = TemplatePrefixIcon.bind({});
DefaultPrefixIcon.args = {};

const TemplateAvatar = (args) => html`
  <al-toggle-button label="Jane Doe, online" ${spread(args)} data-testid="toggle-button">
    <al-avatar variant="sm" ?hasBadge=${true} badgeVariant="success">
      <img src=${placeholderImages.thumbnail} alt="" />
    </al-avatar>
  </al-toggle-button>
`;
export const DefaultAvatar = TemplateAvatar.bind({});
DefaultAvatar.args = {};

/** Hosting a popover: the button opens it, and deselects when it closes. */
const TemplateWithDropdown = (args) => html`
  <al-toggle-button ${spread(args)} data-testid="toggle-button">
    <al-popover heading="Stock levels" ?isDismissible=${true}>
      <span slot="trigger">Stock levels</span>
      <al-icon name="caret-down" size="lg" slot="trigger"></al-icon>
      Stock refreshes from every warehouse every five minutes.
    </al-popover>
  </al-toggle-button>
`;
export const DefaultWithDropdown = TemplateWithDropdown.bind({});
DefaultWithDropdown.args = {};

const TemplateWithDropdownIcon = (args) => html`
  <al-toggle-button label="Change view" ${spread(args)} data-testid="toggle-button">
    <al-popover>
      <al-icon name="rows" slot="trigger" size="lg" iconTitle="Change view"></al-icon>
      <al-icon name="caret-down" size="lg" slot="trigger"></al-icon>
      Rows show one product per line, with stock and price columns.
    </al-popover>
  </al-toggle-button>
`;
export const DefaultWithDropdownIcon = TemplateWithDropdownIcon.bind({});
DefaultWithDropdownIcon.args = {};

const TemplateWithDropdownPrefixIcon = (args) => html`
  <al-toggle-button ${spread(args)} data-testid="toggle-button">
    <al-popover>
      <al-icon name="rows" slot="trigger" size="lg"></al-icon>
      <span slot="trigger">View</span>
      <al-icon name="caret-down" size="lg" slot="trigger"></al-icon>
      Rows show one product per line, with stock and price columns.
    </al-popover>
  </al-toggle-button>
`;
export const DefaultWithDropdownPrefixIcon = TemplateWithDropdownPrefixIcon.bind({});
DefaultWithDropdownPrefixIcon.args = {};

const TemplateWithTooltip = (args) => html`
  <al-tooltip>
    <al-toggle-button ${spread(args)} slot="trigger" data-testid="toggle-button">In stock only</al-toggle-button>
    Hide products with no stock in any warehouse
  </al-tooltip>
`;
export const DefaultWithTooltip = TemplateWithTooltip.bind({});
DefaultWithTooltip.args = {};

const TemplateWithTooltipAndDropdown = (args) => html`
  <al-tooltip>
    <al-toggle-button ${spread(args)} data-testid="toggle-button" slot="trigger">
      <al-popover>
        <al-icon name="rows" slot="trigger" size="lg"></al-icon>
        <span slot="trigger">View</span>
        <al-icon name="caret-down" size="lg" slot="trigger"></al-icon>
        Rows show one product per line, with stock and price columns.
      </al-popover>
    </al-toggle-button>
    Change how products are listed
  </al-tooltip>
`;
export const DefaultWithTooltipAndDropdown = TemplateWithTooltipAndDropdown.bind({});
DefaultWithTooltipAndDropdown.args = {};

export const Background = Template.bind({});
Background.args = {
  variant: 'background'
};

export const BackgroundIcon = TemplateIcon.bind({});
BackgroundIcon.args = {
  ...Background.args
};

export const BackgroundPrefixIcon = TemplatePrefixIcon.bind({});
BackgroundPrefixIcon.args = {
  ...Background.args
};

export const BackgroundAvatar = TemplateAvatar.bind({});
BackgroundAvatar.args = {
  ...Background.args
};

export const BackgroundWithDropdown = TemplateWithDropdown.bind({});
BackgroundWithDropdown.args = {
  ...Background.args,
};

export const BackgroundWithDropdownIcon = TemplateWithDropdownIcon.bind({});
BackgroundWithDropdownIcon.args = {
  ...Background.args,
};

export const BackgroundWithDropdownPrefixIcon = TemplateWithDropdownPrefixIcon.bind({});
BackgroundWithDropdownPrefixIcon.args = {
  ...Background.args,
};

export const BackgroundWithTooltip = TemplateWithTooltip.bind({});
BackgroundWithTooltip.args = {
  ...Background.args
};

export const BackgroundWithTooltipAndDropdown = TemplateWithTooltipAndDropdown.bind({});
BackgroundWithTooltipAndDropdown.args = {};

/**
 * The segmented-control recipe: single selection, held until the user picks
 * another segment. The PAGE owns the selection — this handler deselects the
 * siblings by setting `isSelected` (not by calling `deselectToggleButton()`,
 * which would also move focus). Plain toggle buttons do not clear on an
 * outside click or Escape, so the range persists.
 */
const selectOnly = (e: CustomEvent) => {
  const group = e.currentTarget as HTMLElement;
  for (const button of group.querySelectorAll('al-toggle-button')) {
    (button as HTMLElement & { isSelected: boolean }).isSelected = button === e.detail.item;
  }
};

export const Segmented = () => html`
  <div role="group" aria-label="Chart range" @onToggleButtonSelect=${selectOnly}>
    <al-layout direction="row" gap="none">
      <al-toggle-button variant="background" ?isSelected=${true}>1D</al-toggle-button>
      <al-toggle-button variant="background">1W</al-toggle-button>
      <al-toggle-button variant="background">1M</al-toggle-button>
      <al-toggle-button variant="background">1Y</al-toggle-button>
      <al-toggle-button variant="background">All</al-toggle-button>
    </al-layout>
  </div>
`;
