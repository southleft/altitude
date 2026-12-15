import { html } from 'lit';
import { spread } from '../../directives/spread';
import { registerIcons } from '../icon/registry';
import dotsThreeVertical from '../icon/phosphor/dots-three-vertical';
import pencilSimple from '../icon/phosphor/pencil-simple';
import archive from '../icon/phosphor/archive';
import question from '../icon/phosphor/question';
import './popover';
import '../layout/layout';
import '../button/button';
import '../card/card';
import '../heading/heading';
import '../icon/icon';
import '../menu-item/menu-item';
import '../menu/menu';
import '../tab-panel/tab-panel';
import '../tab/tab';
import '../tabs/tabs';
import '../text-block/text-block';
import '../toggle-button/toggle-button';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({ 'dots-three-vertical': dotsThreeVertical, 'pencil-simple': pencilSimple, archive, question });

export default {
  title: 'Molecules/Popover',
  component: 'al-popover',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onPopoverOpen', 'onPopoverClose', 'onPopoverCloseButton', 'onMenuItemSelect', 'onMenuItemExpand']
    },
    controls: {
      exclude: ['ariaLabelledBy', 'popoverTrigger', 'popoverTriggerButton', 'handleOnClickOutside', 'transitionDelay']
    }
  },
  argTypes: {
    variant: {
      options: ['menu'],
      control: { type: 'radio' },
    },
    heading: {
      type: 'text'
    },
    position: {
      options: ['bottom-left', 'bottom-center', 'bottom-right', 'top-left', 'top-center', 'top-right', 'left', 'left-top', 'right', 'right-top'],
      control: { type: 'radio' }
    },
    isActive: {
      type: 'boolean'
    },
    isDismissible: {
      type: 'boolean'
    }
  }
};

function closePopover() {
  const popover = document.querySelector<any>('al-popover');
  if (popover) {
    popover.close();
  }
}

/* Contextual help next to a field label: a titled panel of explanatory copy. */
const Template = (args) => html`
  <al-popover heading="Reorder point" ${spread(args)}>
    <al-button slot="trigger" variant="secondary">What is a reorder point?</al-button>
    <al-text-block>
      <p>When stock on hand falls to the reorder point, the product is flagged as low stock and a purchase order is suggested.</p>
    </al-text-block>
  </al-popover>
`;

export const Default = Template.bind({});
Default.args = {};

export const PositionBottomCenter = Template.bind({});
PositionBottomCenter.args = {
  position: 'bottom-center'
};

export const PositionBottomRight = Template.bind({});
PositionBottomRight.args = {
  position: 'bottom-right'
};

export const PositionTopLeft = Template.bind({});
PositionTopLeft.args = {
  position: 'top-left'
};

export const PositionTopCenter = Template.bind({});
PositionTopCenter.args = {
  position: 'top-center'
};

export const PositionTopRight = Template.bind({});
PositionTopRight.args = {
  position: 'top-right'
};

export const PositionLeft = Template.bind({});
PositionLeft.args = {
  position: 'left'
};

export const PositionLeftTop = Template.bind({});
PositionLeftTop.args = {
  position: 'left-top'
};

export const PositionRight = Template.bind({});
PositionRight.args = {
  position: 'right'
};

export const PositionRightTop = Template.bind({});
PositionRightTop.args = {
  position: 'right-top'
};

export const WithDismissible = Template.bind({});
WithDismissible.args = {
  isDismissible: true
};

/*
 * A kebab menu for a table row: `variant="menu"` drops the padding so the menu sits flush, and
 * selecting an item closes the popover. Open it inward: `bottom-right` from a trigger at the start
 * of its row (as here), `bottom-left` from one at the row's end.
 */
const TemplateWithMenu = (args) => html`
  <al-popover ${spread(args)}>
    <al-button slot="trigger" variant="tertiary" ?hideText=${true} label="Row actions">
      <al-icon name="dots-three-vertical" slot="before"></al-icon>
    </al-button>
    <al-menu label="Row actions">
      <al-menu-item value="edit">
        <al-icon name="pencil-simple" slot="before"></al-icon>
        Edit product
      </al-menu-item>
      <al-menu-item value="duplicate">Duplicate</al-menu-item>
      <al-menu-item value="adjust-stock">Adjust stock</al-menu-item>
      <al-menu-item value="archive">
        <al-icon name="archive" slot="before"></al-icon>
        Archive
      </al-menu-item>
      <al-menu-item value="delete" ?isDisabled=${true}>Delete</al-menu-item>
    </al-menu>
  </al-popover>`
;

export const WithMenu = TemplateWithMenu.bind({});
WithMenu.args = {
  variant: 'menu',
  position: 'bottom-right'
};
WithMenu.parameters = {
  layout: 'fullscreen'
};

const TemplateMenuWithGroups = (args) => html`
  <al-popover ${spread(args)}>
    <al-button slot="trigger" variant="tertiary" ?hideText=${true} label="Row actions">
      <al-icon name="dots-three-vertical" slot="before"></al-icon>
    </al-button>
    <al-menu label="Row actions">
      <al-menu-item ?isHeader=${true} ?isExpanded=${true} groupId="stock">Stock</al-menu-item>
      <al-menu-item value="adjust-stock">Adjust stock</al-menu-item>
      <al-menu-item value="transfer">Transfer</al-menu-item>
      <al-menu-item ?isHeader=${true} ?isExpanded=${true} groupId="product">Product</al-menu-item>
      <al-menu-item value="edit">Edit product</al-menu-item>
      <al-menu-item value="duplicate">Duplicate</al-menu-item>
      <al-menu-item value="archive">Archive</al-menu-item>
    </al-menu>
  </al-popover>`;

export const WithMenuWithGroups = TemplateMenuWithGroups.bind({});
WithMenuWithGroups.args = {
  ...WithMenu.args
};
WithMenuWithGroups.parameters = {
  layout: 'fullscreen'
};

const TemplateWithContent = (args) => html`
  <div style="position: fixed; inset-block-end: var(--al-semantic-space); inset-inline-end: var(--al-semantic-space); z-index: var(--al-semantic-z-index-dropdown);">
    <al-popover ${spread(args)}>
      <al-toggle-button label="Help" slot="trigger" variant="background"><al-icon name="question" size="lg"></al-icon></al-toggle-button>
      <al-tabs variant="stretch">
        <al-tab>Getting started</al-tab>
        <al-tab>Stock levels</al-tab>
        <al-tab>Purchase orders</al-tab>
        <al-tab-panel slot="panel">
          <al-text-block>
            <p>Add your products, then set a reorder point for each one.</p>
            <p>Import a spreadsheet to add many products at once.</p>
          </al-text-block>
        </al-tab-panel>
        <al-tab-panel slot="panel">
          <al-text-block>
            <p>Low stock is anything at or below its reorder point.</p>
            <p>Out of stock items are hidden from the storefront automatically.</p>
          </al-text-block>
        </al-tab-panel>
        <al-tab-panel slot="panel">
          <al-text-block>
            <p>Suggested purchase orders group low-stock items by supplier.</p>
            <p>Review a suggestion, then send it to the supplier.</p>
          </al-text-block>
        </al-tab-panel>
      </al-tabs>
      <al-button slot="footer" variant="bare" @click=${closePopover}>Close</al-button>
      <al-layout slot="footer" direction="row" justify="end" grow>
        <al-button variant="tertiary">Open guide</al-button>
        <al-button>Contact support</al-button>
      </al-layout>
    </al-popover>
  </div>
`;
export const WithContent = TemplateWithContent.bind({});
WithContent.args = {
  position: 'top-left',
  heading: 'Help',
  isDismissible: true
};

WithContent.parameters = {
  layout: 'fullscreen'
};

/*
 * A card's actions menu. al-card clips its overflow, and the open menu still shows in full: it
 * renders in the top layer, anchored to the trigger, so it extends past the card's edge and above
 * the next card. `bottom-left` opens inward from the card's top-right corner.
 */
const TemplateInsideACard = (args) => html`
  <al-layout variant="constrained" size="sm">
    <al-layout gap="md">
      <al-card>
        <al-heading slot="header" tagName="h2" variant="sm">Inventory value</al-heading>
        <al-popover slot="action-right" ${spread(args)}>
          <al-button slot="trigger" variant="tertiary" ?hideText=${true} label="Inventory value actions">
            <al-icon name="dots-three-vertical" slot="before"></al-icon>
          </al-button>
          <al-menu label="Inventory value actions">
            <al-menu-item value="export">Export CSV</al-menu-item>
            <al-menu-item value="refresh">Refresh</al-menu-item>
            <al-menu-item value="configure">Configure</al-menu-item>
            <al-menu-item value="remove">Remove from dashboard</al-menu-item>
          </al-menu>
        </al-popover>
        <al-text-block><p>$1.2M on hand across 4 warehouses.</p></al-text-block>
      </al-card>
      <al-card>
        <al-text-block><p>42 products are below their reorder point.</p></al-text-block>
      </al-card>
    </al-layout>
  </al-layout>
`;

export const InsideACard = TemplateInsideACard.bind({});
InsideACard.args = {
  variant: 'menu',
  position: 'bottom-left',
  isActive: true
};
InsideACard.parameters = {
  layout: 'fullscreen'
};
