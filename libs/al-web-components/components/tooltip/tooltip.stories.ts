import { html } from 'lit';
import { spread } from '../../directives/spread';
import './tooltip';
import '../button/button';
import '../card/card';
import '../heading/heading';
import '../layout/layout';
import '../text-block/text-block';

export default {
  title: 'Atoms/Tooltip',
  component: 'al-tooltip',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onTooltipOpen', 'onTooltipClose']
    },
    controls: {
      exclude: ['ariaDescribedBy']
    },
  },
  argTypes: {
    hasArrow: {
      type: 'boolean'
    },
    position: {
      options: ['top', 'bottom', 'left', 'right'],
      control: { type: 'radio' }
    },
    isActive: {
      type: 'boolean'
    },
    isDynamic: {
      type: 'boolean'
    },
    isInteractive: {
      type: 'boolean'
    },
  },
};

/**
 * The documented usage: a non-focusable `<span>` trigger, which the tooltip
 * gives a tab stop and describes with `aria-describedby`.
 */
const Template = (args) => html`
  <al-tooltip ${spread(args)} data-testid="tooltip">
    <span slot="trigger">Reorder point</span>
    Stock level that triggers a new purchase order
  </al-tooltip>
`;

export const Default = Template.bind({});
Default.args = {};

export const PositionBottom = Template.bind({});
PositionBottom.args = {
  position: 'bottom'
};

export const PositionLeft = Template.bind({});
PositionLeft.args = {
  position: 'left'
};

export const PositionRight = Template.bind({});
PositionRight.args = {
  position: 'right'
};

const TemplatePositionDynamic = (args) => html`
  <al-layout direction="column" gap="md" justify="between" ?fullHeight=${true}>
    <al-layout direction="row" justify="center">
      <al-tooltip ${spread(args)} position="top" data-testid="tooltip-01">
        <span slot="trigger">Reorder point</span>
        Stock level that triggers a new purchase order
      </al-tooltip>
    </al-layout>
    <al-layout direction="row" justify="between">
      <al-tooltip ${spread(args)} position="left" data-testid="tooltip-02">
        <span slot="trigger">Lead time</span>
        Days between ordering and receiving stock
      </al-tooltip>
      <al-tooltip ${spread(args)} position="right" data-testid="tooltip-03">
        <span slot="trigger">Safety stock</span>
        Units kept in reserve for demand spikes
      </al-tooltip>
    </al-layout>
    <al-layout direction="row" justify="center">
      <al-tooltip ${spread(args)} position="bottom" data-testid="tooltip-04">
        <span slot="trigger">Sell-through</span>
        Units sold as a share of units received
      </al-tooltip>
    </al-layout>
  </al-layout>
`;

export const PositionDynamic = TemplatePositionDynamic.bind({});
PositionDynamic.args = {
  isDynamic: true,
};
PositionDynamic.parameters = {
  layout: 'fullscreen'
}

export const HideArrow = Template.bind({});
HideArrow.args = {
  hasArrow: false
};

/** The `prefix` slot carries a keyboard shortcut ahead of the text. */
export const WithShortcut = (args) => html`
  <al-tooltip ${spread(args)} data-testid="tooltip">
    <al-button slot="trigger" variant="tertiary" size="sm">Copy SKU</al-button>
    <span slot="prefix">⌘ C</span>
    Copy to the clipboard
  </al-tooltip>
`;
WithShortcut.args = {};

const TemplateVisibleOnClick = (args) => html`
  <al-tooltip ${spread(args)} data-testid="tooltip">
    <span slot="trigger">Allocation</span>
    Units reserved for open orders, by warehouse
  </al-tooltip>
`;
export const VisibleOnClick = TemplateVisibleOnClick.bind({});
VisibleOnClick.args = {
  isInteractive: true,
};

const TemplateWithLongText = (args) => html`
  <al-tooltip ${spread(args)} data-testid="tooltip">
    <span slot="trigger">Available to promise</span>
    On-hand stock minus units already allocated to open orders, plus purchase orders due within the lead time
  </al-tooltip>
`;
export const WithLongText = TemplateWithLongText.bind({});
WithLongText.args = {};

/*
 * A term in a card header with the default `top` tooltip. al-card clips its overflow, and the
 * tooltip still shows in full above the card's top edge: it renders in the top layer, anchored to
 * the trigger.
 */
const TemplateInsideACard = (args) => html`
  <al-layout variant="constrained" size="sm" style="--al-layout-padding: 96px 0 0">
    <al-card>
      <al-layout slot="header" direction="row" gap="sm" align="center">
        <al-heading tagName="h2" variant="sm">Low stock</al-heading>
        <al-tooltip ${spread(args)}>
          <span slot="trigger">What counts?</span>
          Products at or below their reorder point in any warehouse, refreshed hourly
        </al-tooltip>
      </al-layout>
      <al-text-block><p>42 products</p></al-text-block>
    </al-card>
  </al-layout>
`;
export const InsideACard = TemplateInsideACard.bind({});
InsideACard.args = {
  isActive: true
};
InsideACard.parameters = {
  layout: 'fullscreen'
};
